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
