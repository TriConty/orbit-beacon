
const { Pool } = require('pg');
const { createClient } = require('redis');

const pool = new Pool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USER || 'beacon_admin',
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'beacon',
});

const redis = createClient({
  url: process.env.REDIS_URL || 'redis://localhost:6379',
});

redis.on('error', () => {});

async function main() {
  try {
    await redis.connect();

    await redis.ping();
    await pool.query('SELECT 1');

    console.log('Worker dependencies are healthy');
  } finally {
    if (redis.isOpen) {
      await redis.quit();
    }

    await pool.end();
  }
}

main().catch((error) => {
  console.error('Worker health check failed:', error.message);
  process.exitCode = 1;
});
