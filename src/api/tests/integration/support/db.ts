import pg from 'pg';
import { runMigrations } from '../../../src/adapters/pg/migrate.js';

/** Connection string of the integration-test database (docker-compose.dev.yml db-test, or CI service). */
export function testDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL ?? 'postgres://bbh:bbh@localhost:5433/bbh_test';
  return url;
}

export function createTestPool(): pg.Pool {
  return new pg.Pool({ connectionString: testDatabaseUrl(), max: 30 });
}

/** Drops every object of schema public, leaving an empty database. */
export async function resetSchema(pool: pg.Pool): Promise<void> {
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
}

/** Empty database + all real migrations (spec 01 §5). */
export async function freshMigratedDatabase(pool: pg.Pool): Promise<void> {
  await resetSchema(pool);
  await runMigrations(pool);
}
