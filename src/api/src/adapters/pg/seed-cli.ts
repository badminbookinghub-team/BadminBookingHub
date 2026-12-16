import pg from 'pg';
import { BcryptPasswordHasher } from '../system/bcrypt-password-hasher.js';
import { seedAccounts, seedCourts } from './seed.js';

/** `npm run db:seed`: loads the PA4 test accounts into a development or test database. */
async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('db:seed loads test accounts and is refused when NODE_ENV=production');
  }
  const url = process.env.DATABASE_URL;
  if (url === undefined || url === '') {
    throw new Error('DATABASE_URL is required');
  }
  const pool = new pg.Pool({ connectionString: url });
  try {
    const cost = Number(process.env.BCRYPT_COST ?? '12');
    const now = new Date();
    const accounts = await seedAccounts(pool, new BcryptPasswordHasher(cost), now);
    const courts = await seedCourts(pool, now);
    console.log(
      `Seed: ${String(accounts.inserted)} account(s), ${String(courts.inserted)} court(s) inserted`,
    );
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
