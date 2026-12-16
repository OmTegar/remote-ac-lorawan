require('dotenv').config();
const path = require('node:path');
const { runner } = require('node-pg-migrate');

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL must be set in the environment or .env file.');

const direction = process.argv[2] || 'up';
if (!['up', 'down'].includes(direction)) throw new Error('Migration direction must be "up" or "down".');

runner({
  databaseUrl: process.env.DATABASE_URL,
  dir: path.resolve(__dirname, '../../migrations'),
  direction,
  migrationsTable: 'pgmigrations',
  count: direction === 'down' ? 1 : Infinity,
  checkOrder: true
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
