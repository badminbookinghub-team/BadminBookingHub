import pg from 'pg';
import { runMigrations } from './migrate.js';

/** `npm run db:migrate -w @bbh/api`: applies pending migrations to DATABASE_URL (spec 01 §2). */
async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set');
  }
  const pool = new pg.Pool({ connectionString });
  try {
    const result = await runMigrations(pool);
    console.log(
      `Migrations applied: ${result.applied.join(', ') || 'none'}; already applied: ${String(result.skipped.length)}`,
    );
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
