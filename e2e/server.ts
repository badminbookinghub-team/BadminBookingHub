import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import express from 'express';
import pg from 'pg';
import { runMigrations } from '../src/api/src/adapters/pg/migrate.js';
import { seedAccounts, seedCourts } from '../src/api/src/adapters/pg/seed.js';
import { BcryptPasswordHasher } from '../src/api/src/adapters/system/bcrypt-password-hasher.js';
import { buildRuntime } from '../src/api/src/composition-root.js';
import { loadConfig } from '../src/api/src/config.js';

/**
 * The system under test: the real API and the built web client on one port, as NGINX serves them.
 * Only the clock is replaced (PA4 §2.5). `fixtures.ts` starts one process with an empty database
 * for each test.
 */
const { E2E_PORT, E2E_DATABASE_URL, E2E_NOW } = process.env;
if (E2E_PORT === undefined || E2E_DATABASE_URL === undefined || E2E_NOW === undefined) {
  throw new Error('E2E_PORT, E2E_DATABASE_URL and E2E_NOW are required');
}
const now = new Date(E2E_NOW);

const pool = new pg.Pool({ connectionString: E2E_DATABASE_URL });
await runMigrations(pool);
await seedAccounts(pool, new BcryptPasswordHasher(10), now);
await seedCourts(pool, now);
await pool.end();

const config = loadConfig({
  NODE_ENV: 'test',
  DATABASE_URL: E2E_DATABASE_URL,
  HOST: '127.0.0.1',
  PORT: E2E_PORT,
  APP_ORIGIN: `http://127.0.0.1:${E2E_PORT}`,
  SESSION_COOKIE_SECURE: 'false',
  BCRYPT_COST: '10',
});
const { app: api } = buildRuntime(config, { clock: { now: () => new Date(now) } });

const dist = resolve(import.meta.dirname, '../src/web/dist');
const landing = readFileSync(resolve(dist, 'index.html'), 'utf8');
const spa = readFileSync(resolve(dist, 'app.html'), 'utf8');

const app = express();
app.use((req, res, next) => {
  if (req.path.startsWith('/api')) api(req, res, next);
  else next();
});
app.get('/', (_req, res) => {
  res.type('html').send(landing);
});
app.use(express.static(dist, { index: false }));
app.use((_req, res) => {
  res.type('html').send(spa);
});
app.listen(Number(E2E_PORT), '127.0.0.1', () => {
  process.send?.('ready');
});
