import { createApp } from './app.js';
import { env } from './config/environment.js';
import { runMigrations } from './db/migrate.js';
import { pool } from './db/pool.js';

async function main() {
  await runMigrations();
  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`AI Learning Companion API listening on http://localhost:${env.port}`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch(async (err) => {
  console.error('Failed to start server:', err);
  await pool.end();
  process.exit(1);
});
