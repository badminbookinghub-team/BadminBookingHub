import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Pool, PoolClient } from 'pg';

/** Folder with the versioned SQL migrations (PA3 §3.5 step 5). Same depth from src/ and dist/. */
export const MIGRATIONS_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../migrations',
);

/** Arbitrary constant key for pg_advisory_xact_lock so that concurrent runners serialise (spec 01 §2). */
const MIGRATION_LOCK_KEY = 4_206_202_601;

const MIGRATION_FILE = /^\d{3}_[a-z0-9_]+\.sql$/;

export interface MigrationResult {
  readonly applied: readonly string[];
  readonly skipped: readonly string[];
}

/** Lists migration files in lexical (= version) order. */
export async function listMigrations(dir: string = MIGRATIONS_DIR): Promise<string[]> {
  const entries = await readdir(dir);
  return entries.filter((name) => MIGRATION_FILE.test(name)).sort();
}

/**
 * Applies every migration that is not yet recorded in schema_migrations (DECISIONS D-18).
 * Each file runs in its own transaction together with its schema_migrations row, so a failing
 * file leaves no partial change; the error is re-thrown and later files are not attempted.
 */
export async function runMigrations(
  pool: Pool,
  dir: string = MIGRATIONS_DIR,
): Promise<MigrationResult> {
  await inLockedTransaction(pool, async (client) => {
    await client.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
         version    TEXT        PRIMARY KEY,
         applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
       )`,
    );
  });
  const applied: string[] = [];
  const skipped: string[] = [];
  for (const file of await listMigrations(dir)) {
    const version = file.replace(/\.sql$/, '');
    const sql = await readFile(path.join(dir, file), 'utf8');
    await inLockedTransaction(pool, async (client) => {
      const done = await client.query('SELECT 1 FROM schema_migrations WHERE version = $1', [
        version,
      ]);
      if (done.rowCount === 0) {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', [version]);
        applied.push(version);
      } else {
        skipped.push(version);
      }
    });
  }
  return { applied, skipped };
}

/** Runs `work` in one transaction holding the migration advisory lock; rolls back on error. */
async function inLockedTransaction(
  pool: Pool,
  work: (client: PoolClient) => Promise<void>,
): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [MIGRATION_LOCK_KEY]);
    await work(client);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
