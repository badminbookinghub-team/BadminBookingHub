import { randomUUID } from 'node:crypto';
import type pg from 'pg';

/** A syntactically valid 60-character bcrypt hash (value irrelevant for schema tests). */
export const DUMMY_HASH = '$2b$12$' + 'a'.repeat(53);

let counter = 0;
const unique = (): number => ++counter;

export async function insertUser(
  pool: pg.Pool,
  role: 'PLAYER' | 'STAFF' | 'ADMIN' = 'PLAYER',
): Promise<string> {
  const n = unique();
  const id = randomUUID();
  await pool.query(
    `INSERT INTO users (user_id, full_name, phone_number, email, password_hash, role, consent_at)
     VALUES ($1, $2, $3, $4, $5, $6, now())`,
    [id, `User ${n}`, `09${String(n).padStart(8, '0')}`, `user${n}@example.com`, DUMMY_HASH, role],
  );
  return id;
}

export async function insertCourt(pool: pg.Pool): Promise<string> {
  const id = randomUUID();
  await pool.query(
    `INSERT INTO courts (court_id, name, location, capacity, surface_type)
     VALUES ($1, $2, 'Khu A', 4, 'Thảm PVC')`,
    [id, `Sân ${String(unique())}`],
  );
  return id;
}

export interface BookingRow {
  courtId: string;
  range: string;
  status?: string;
  playerId: string;
}

/** Inserts an ONLINE booking; `range` is a tstzrange literal, e.g. '[2026-11-09 18:00+07,2026-11-09 19:00+07)'. */
export async function insertOnlineBooking(pool: pg.Pool, row: BookingRow): Promise<string> {
  const id = randomUUID();
  await pool.query(
    `INSERT INTO bookings (booking_id, court_id, channel, player_id, created_by, time_range,
                           total_price_vnd, status)
     VALUES ($1, $2, 'ONLINE', $3, $3, $4::tstzrange, 80000, $5)`,
    [id, row.courtId, row.playerId, row.range, row.status ?? 'BOOKED'],
  );
  return id;
}

export async function insertWalkInBooking(
  pool: pg.Pool,
  row: { courtId: string; range: string; staffId: string },
): Promise<string> {
  const id = randomUUID();
  await pool.query(
    `INSERT INTO bookings (booking_id, court_id, channel, player_id, created_by, time_range,
                           total_price_vnd, status, walk_in_full_name, walk_in_phone, walk_in_consent_at)
     VALUES ($1, $2, 'WALK_IN', NULL, $3, $4::tstzrange, 80000, 'CHECKED_IN', 'Khách lẻ', '0901234567', now())`,
    [id, row.courtId, row.staffId, row.range],
  );
  return id;
}

/** tstzrange literal for a local (UTC+7) date and HH:MM bounds. */
export function range(date: string, start: string, end: string, bounds = '[)'): string {
  return `${bounds[0] ?? '['}${date} ${start}+07,${date} ${end}+07${bounds[1] ?? ')'}`;
}
