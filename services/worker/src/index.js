
const { createClient } = require('redis');
const { Pool } = require('pg');
const { nextStatus, estimateEta } = require('./process');

// Database configuration from environment variables
if (!process.env.DB_PASSWORD) {
  throw new Error('DB_PASSWORD environment variable is required');
}

const pool = new Pool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USER || 'beacon_admin',
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'beacon',
});

// Redis configuration
const redis = createClient({
  url: process.env.REDIS_URL || 'redis://localhost:6379'
});

redis.on('error', (e) => {
  console.error('Redis error:', e);
});

// Process one order event
async function handle(evt) {
  if (!evt?.eventId || !evt?.id) {
    throw new Error('Invalid event: missing eventId or order id');
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Register this event only once
    const inserted = await client.query(
      `INSERT INTO processed_events (event_id, order_id)
       VALUES ($1, $2)
       ON CONFLICT (event_id) DO NOTHING
       RETURNING event_id`,
      [evt.eventId, evt.id]
    );

    // Event was already processed
    if (inserted.rowCount === 0) {
      await client.query('COMMIT');
      console.log('Duplicate event ignored:', evt.eventId);
      return;
    }

    // Lock the order while processing it
    const result = await client.query(
      'SELECT status FROM orders WHERE id = $1 FOR UPDATE',
      [evt.id]
    );

    if (result.rows.length === 0) {
      throw new Error('Order not found: ' + evt.id);
    }

    const updatedStatus = nextStatus(result.rows[0].status);
    const eta = estimateEta(evt.distanceKm || 2);

    await client.query(
      'UPDATE orders SET status = $1, eta_minutes = $2 WHERE id = $3',
      [updatedStatus, eta, evt.id]
    );

    await client.query('COMMIT');

    console.log(
      'Handled order:',
      evt.id,
      'new status:',
      updatedStatus
    );
} catch (error) {
  try {
    await client.query('ROLLBACK');
  } catch (rollbackError) {
    console.error('Rollback failed:', rollbackError);
  }

  throw error;
} finally {
    client.release();
  }
}
// Start worker
async function main() {
  await redis.connect();

  console.log('Worker started');

  const pendingQueue = 'order_events';
  const processingQueue = 'processing_events';

  // Recover events left in processing queue after a restart
  while (true) {
    const recovered = await redis.lMove(
      processingQueue,
      pendingQueue,
      'RIGHT',
      'LEFT'
    );

    if (!recovered) {
      break;
    }

    console.log('Recovered unfinished event');
  }

  console.log('Recovery completed');

  while (true) {
    try {
      // Move an event atomically into the processing queue
      const rawEvent = await redis.brPopLPush(
        pendingQueue,
        processingQueue,
        5
      );

      if (!rawEvent) {
        continue;
      }

      try {
        await handle(JSON.parse(rawEvent));

        // Acknowledge only after successful database processing
        await redis.lRem(processingQueue, 1, rawEvent);

      } catch (error) {
        console.error('Event processing failed:', error.message);

        // These fail every time, so retrying is pointless
        const badEvent =
          error instanceof SyntaxError ||
          /^(22|23)/.test(error.code || '') ||
          /^(Invalid event|Order not found|unknown status)/.test(error.message);

        // Anything else (database down, etc.): restart and retry
        if (!badEvent) throw error;

        await redis
          .multi()
          .lPush('failed_events', rawEvent)
          .lRem(processingQueue, 1, rawEvent)
          .exec();
        console.log('Moved bad event to failed_events');
      }
} catch (error) {
  console.error('Worker error:', error);
  process.exit(1);
}

  }
}
main().catch((e) => {
  console.error('Worker failed to start:', e);
  process.exit(1);
});
