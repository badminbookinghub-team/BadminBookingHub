import { randomUUID } from 'node:crypto';
import type { Role } from '../../domain/types.js';
import type { PasswordHasher } from '../../ports/password-hasher.js';
import type { Queryable } from './pg-unit-of-work.js';

/** PA4 Table 2.5-B: password of every test account (test environments only). */
export const SEED_PASSWORD = 'abc12345';

export interface SeedAccount {
  readonly email: string;
  readonly fullName: string;
  readonly phone: string;
  readonly role: Role;
}

const player = (n: number, email: string, label: string): SeedAccount => ({
  email,
  fullName: label,
  phone: `09000000${String(n).padStart(2, '0')}`,
  role: 'PLAYER',
});

/** PA4 Table 2.5-B accounts with fictitious names and phone numbers (Table 2.5-C). */
export const SEED_ACCOUNTS: readonly SeedAccount[] = [
  player(1, 'player1@example.com', 'Người Chơi Một'),
  player(2, 'player2@example.com', 'Người Chơi Hai'),
  ...Array.from({ length: 20 }, (_, i) =>
    player(i + 3, `player${String(i + 3)}@example.com`, `Người Chơi ${String(i + 3)}`),
  ),
  player(23, 'quota@example.com', 'Người Chơi Hạn Mức'),
  player(24, 'existing@example.com', 'Người Chơi Đã Có'),
  { email: 'staff01@example.com', fullName: 'Nhân Viên Một', phone: '0900000025', role: 'STAFF' },
  { email: 'admin@example.com', fullName: 'Quản Trị Viên', phone: '0900000026', role: 'ADMIN' },
];

export interface SeedCourt {
  readonly name: string;
  readonly location: string;
  readonly surfaceType: string;
  readonly status: 'ACTIVE' | 'INACTIVE';
}

/** PA4 Table 2.5-C baseline courts: 3 active and 1 inactive, capacity 4, open 05:00 – 23:00, default rates. */
export const SEED_COURTS: readonly SeedCourt[] = [
  { name: 'Sân 01', location: 'Khu A', surfaceType: 'Thảm PVC', status: 'ACTIVE' },
  { name: 'Sân 02', location: 'Khu A', surfaceType: 'Thảm PVC', status: 'ACTIVE' },
  { name: 'Sân 03', location: 'Khu A', surfaceType: 'Gỗ thảm', status: 'ACTIVE' },
  { name: 'Sân Bảo Trì', location: 'Khu B', surfaceType: 'Thảm PVC', status: 'INACTIVE' },
];

/** Inserts the missing baseline courts by name (idempotent). */
export async function seedCourts(db: Queryable, now: Date): Promise<{ inserted: number }> {
  let inserted = 0;
  for (const c of SEED_COURTS) {
    const result = await db.query(
      `INSERT INTO courts (court_id, name, location, capacity, surface_type, status, created_at, updated_at)
       VALUES ($1, $2, $3, 4, $4, $5, $6, $6)
       ON CONFLICT (name) DO NOTHING`,
      [randomUUID(), c.name, c.location, c.surfaceType, c.status, now],
    );
    inserted += result.rowCount ?? 0;
  }
  // BR-16 default rates for every seed court that has none yet (UC-17 step 7).
  await db.query(
    `INSERT INTO price_lists (court_id, price_band, hourly_rate_vnd, updated_at)
     SELECT c.court_id, d.band, d.rate, $2
       FROM courts c CROSS JOIN (VALUES ('NORMAL', 80000), ('PEAK', 120000), ('WEEKEND', 120000)) AS d (band, rate)
      WHERE c.name = ANY($1::text[])
     ON CONFLICT (court_id, price_band) DO NOTHING`,
    [SEED_COURTS.map((c) => c.name), now],
  );
  return { inserted };
}

/** Inserts the missing test accounts; existing ones are left unchanged (idempotent). */
export async function seedAccounts(
  db: Queryable,
  hasher: PasswordHasher,
  now: Date,
): Promise<{ inserted: number }> {
  let inserted = 0;
  for (const a of SEED_ACCOUNTS) {
    const exists = await db.query('SELECT 1 FROM users WHERE email = $1', [a.email]);
    if ((exists.rowCount ?? 0) > 0) continue;
    const result = await db.query(
      `INSERT INTO users (user_id, full_name, phone_number, email, password_hash, role, consent_at,
                          created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $7, $7)
       ON CONFLICT (email) DO NOTHING`,
      [randomUUID(), a.fullName, a.phone, a.email, await hasher.hash(SEED_PASSWORD), a.role, now],
    );
    inserted += result.rowCount ?? 0;
  }
  return { inserted };
}
