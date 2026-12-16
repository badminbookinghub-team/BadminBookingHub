/** Spec 01 S01-1, S01-2, S01-15: the migration runner contract (DECISIONS D-18). */
import { mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { listMigrations, runMigrations } from '../../src/adapters/pg/migrate.js';
import { createTestPool, resetSchema } from './support/db.js';

let pool: pg.Pool;

beforeAll(() => {
  pool = createTestPool();
});

beforeEach(async () => {
  await resetSchema(pool);
});

afterAll(async () => {
  await pool.end();
});

describe('runMigrations', () => {
  it('S01-1 applies the real migrations in version order on an empty database', async () => {
    const files = await listMigrations();
    expect(files[0]).toBe('001_initial.sql');
    const result = await runMigrations(pool);
    expect(result.applied).toEqual(files.map((f) => f.replace(/\.sql$/, '')));
    expect(result.skipped).toEqual([]);
  });

  it('S01-2 is a no-op when run a second time', async () => {
    await runMigrations(pool);
    const again = await runMigrations(pool);
    expect(again.applied).toEqual([]);
    expect(again.skipped.length).toBeGreaterThan(0);
  });

  it('serialises concurrent runners so that each migration is applied once', async () => {
    const results = await Promise.all([runMigrations(pool), runMigrations(pool)]);
    const appliedCounts = results.map((r) => r.applied.length).sort();
    expect(appliedCounts[0]).toBe(0);
    const { rows } = await pool.query<{ n: string }>('SELECT count(*) AS n FROM schema_migrations');
    expect(Number(rows[0]?.n)).toBe((await listMigrations()).length);
  });

  it('S01-15 rolls back a failing migration completely and stops', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'bbh-migrations-'));
    await writeFile(path.join(dir, '001_ok.sql'), 'CREATE TABLE ok_table (id INT);');
    await writeFile(
      path.join(dir, '002_broken.sql'),
      'CREATE TABLE half_table (id INT); SELECT * FROM table_that_does_not_exist;',
    );
    await writeFile(path.join(dir, '003_after.sql'), 'CREATE TABLE after_table (id INT);');
    await writeFile(path.join(dir, 'README.txt'), 'not a migration');

    await expect(runMigrations(pool, dir)).rejects.toMatchObject({ code: '42P01' });

    const { rows } = await pool.query<{ version: string }>(
      'SELECT version FROM schema_migrations ORDER BY version',
    );
    expect(rows.map((r) => r.version)).toEqual(['001_ok']);
    const tables = await pool.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name IN ('ok_table','half_table','after_table')`,
    );
    expect(tables.rows.map((r) => r.table_name)).toEqual(['ok_table']);
  });
});
