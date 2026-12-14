
const fs = require('fs');
const path = require('path');
const pool = require('./db');

async function run() {
  const dir = path.join(__dirname, '..', 'migrations');

  // Get all SQL migration files in sorted order
  const files = fs.readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  // Create migration tracking table
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);

  for (const file of files) {

    // Check whether migration was already applied
    const existing = await pool.query(
      'SELECT 1 FROM schema_migrations WHERE filename = $1',
      [file]
    );

    if (existing.rowCount > 0) {
      console.log('skipping', file);
      continue;
    }

    const sql = fs.readFileSync(
      path.join(dir, file),
      'utf8'
    );

    // Use one database connection for the transaction
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      await client.query(sql);

      await client.query(
        'INSERT INTO schema_migrations (filename) VALUES ($1)',
        [file]
      );

      await client.query('COMMIT');

      console.log('applied', file);

    } catch (error) {
      await client.query('ROLLBACK');
      throw error;

    } finally {
      client.release();
    }
  }

  console.log('migrations done');
}

run()
  .catch((error) => {
    console.error('migration failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
