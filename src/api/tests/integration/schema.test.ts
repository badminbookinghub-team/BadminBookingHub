/**
 * Spec 01 acceptance criteria S01-1 … S01-14: the database contract of PA3 §5.2 / §5.3.4,
 * tested with raw SQL against real PostgreSQL 16 (ADR-001: fakes cannot test the exclusion rule).
 */
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestPool, freshMigratedDatabase } from './support/db.js';
import {
  DUMMY_HASH,
  insertCourt,
  insertOnlineBooking,
  insertUser,
  insertWalkInBooking,
  range,
} from './support/fixtures.js';

let pool: pg.Pool;

beforeAll(async () => {
  pool = createTestPool();
  await freshMigratedDatabase(pool);
});

afterAll(async () => {
  await pool.end();
});

/** Rejection with a given SQLSTATE (and optionally constraint name). */
async function expectPgError(
  promise: Promise<unknown>,
  code: string,
  constraint?: string,
): Promise<void> {
  const error = await promise.then(
    () => null,
    (e: unknown) => e as { code?: string; constraint?: string },
  );
  expect(error, 'expected the statement to be rejected').not.toBeNull();
  expect(error?.code).toBe(code);
  if (constraint !== undefined) {
    expect(error?.constraint).toBe(constraint);
  }
}

const CHECK_VIOLATION = '23514';
const UNIQUE_VIOLATION = '23505';
const EXCLUSION_VIOLATION = '23P01';
const DAY = '2026-11-09';

describe('S01-1 structure', () => {
  it('creates all Must-have tables', async () => {
    const { rows } = await pool.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name`,
    );
    expect(rows.map((r) => r.table_name)).toEqual([
      'booking_cancellations',
      'booking_settings',
      'bookings',
      'courts',
      'login_attempts',
      'price_lists',
      'public_holidays',
      'schema_migrations',
      'sessions',
      'users',
    ]);
  });

  it('does not create the deferred F08/F09 tables (D-09)', async () => {
    const { rowCount } = await pool.query(
      `SELECT 1 FROM information_schema.tables WHERE table_name IN ('deposit_payments','deposit_refunds')`,
    );
    expect(rowCount).toBe(0);
  });

  it('has no derived columns removed by the BCNF step (D-04)', async () => {
    const { rows } = await pool.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns
       WHERE (table_name = 'bookings' AND column_name IN ('start_time','end_time'))
          OR (table_name = 'sessions' AND column_name = 'expires_at')`,
    );
    expect(rows).toEqual([]);
  });

  it('installs btree_gist and the exclusion constraint', async () => {
    const ext = await pool.query(`SELECT 1 FROM pg_extension WHERE extname = 'btree_gist'`);
    expect(ext.rowCount).toBe(1);
    const con = await pool.query(
      `SELECT 1 FROM pg_constraint WHERE conname = 'excl_bookings_no_overlap' AND contype = 'x'`,
    );
    expect(con.rowCount).toBe(1);
  });

  it('creates the seven indexes of PA3 §5.3.4', async () => {
    const { rows } = await pool.query<{ indexname: string }>(
      `SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND indexname LIKE 'idx_%'
       ORDER BY indexname`,
    );
    expect(rows.map((r) => r.indexname)).toEqual([
      'idx_bookings_day',
      'idx_bookings_due_complete',
      'idx_bookings_pending_expiry',
      'idx_bookings_player',
      'idx_sessions_active_user',
      'idx_users_deletion_requests',
      'idx_users_role_active',
    ]);
  });
});

describe('S01-3 booking_settings', () => {
  it('holds exactly one row with the PA2/PA3 defaults', async () => {
    const { rows } = await pool.query(`SELECT * FROM booking_settings`);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      settings_id: 1,
      advance_window_days: 14,
      quota_minutes: 600,
      cancellation_deadline_min: 360,
      lead_time_minutes: 30,
      min_duration_minutes: 60,
      slot_minutes: 30,
      check_in_opens_before_min: 15,
      check_in_closes_after_min: 25,
      peak_start: '17:00:00',
      peak_end: '21:00:00',
      deposit_rate_percent: 30,
      holding_minutes: 10,
    });
  });

  it('rejects a second settings row', async () => {
    await expectPgError(
      pool.query(`INSERT INTO booking_settings (settings_id) VALUES (2)`),
      CHECK_VIOLATION,
    );
  });

  it('rejects a quota that is not a multiple of 30 minutes', async () => {
    await expectPgError(
      pool.query(`UPDATE booking_settings SET quota_minutes = 610`),
      CHECK_VIOLATION,
    );
  });
});

describe('S01-4 … S01-8 no-overlap rule (BR-03, BR-04, BR-31, ADR-001)', () => {
  let player: string;
  let staff: string;
  let court: string;

  beforeEach(async () => {
    player = await insertUser(pool, 'PLAYER');
    staff = await insertUser(pool, 'STAFF');
    court = await insertCourt(pool);
  });

  it('S01-4 rejects a partially overlapping active booking with 23P01', async () => {
    await insertOnlineBooking(pool, {
      courtId: court,
      playerId: player,
      range: range(DAY, '18:00', '19:00'),
    });
    await expectPgError(
      insertOnlineBooking(pool, {
        courtId: court,
        playerId: player,
        range: range(DAY, '18:30', '19:30'),
      }),
      EXCLUSION_VIOLATION,
      'excl_bookings_no_overlap',
    );
  });

  it('S01-4 rejects an identical active booking', async () => {
    await insertOnlineBooking(pool, {
      courtId: court,
      playerId: player,
      range: range(DAY, '18:00', '20:00'),
    });
    await expectPgError(
      insertOnlineBooking(pool, {
        courtId: court,
        playerId: player,
        range: range(DAY, '18:00', '20:00'),
      }),
      EXCLUSION_VIOLATION,
    );
  });

  it('S01-4 rejects a booking fully inside an active booking', async () => {
    await insertOnlineBooking(pool, {
      courtId: court,
      playerId: player,
      range: range(DAY, '17:00', '20:00'),
    });
    await expectPgError(
      insertOnlineBooking(pool, {
        courtId: court,
        playerId: player,
        range: range(DAY, '18:00', '19:00'),
      }),
      EXCLUSION_VIOLATION,
    );
  });

  it('S01-5 accepts adjacent half-open bookings (AC-03.4)', async () => {
    await insertOnlineBooking(pool, {
      courtId: court,
      playerId: player,
      range: range(DAY, '18:00', '19:00'),
    });
    await expect(
      insertOnlineBooking(pool, {
        courtId: court,
        playerId: player,
        range: range(DAY, '19:00', '20:00'),
      }),
    ).resolves.toBeTypeOf('string');
  });

  it('S01-6 accepts the same interval on a different court', async () => {
    const other = await insertCourt(pool);
    await insertOnlineBooking(pool, {
      courtId: court,
      playerId: player,
      range: range(DAY, '18:00', '19:00'),
    });
    await expect(
      insertOnlineBooking(pool, {
        courtId: other,
        playerId: player,
        range: range(DAY, '18:00', '19:00'),
      }),
    ).resolves.toBeTypeOf('string');
  });

  it.each(['CANCELLED', 'NO_SHOW', 'COMPLETED'])(
    'S01-7 a %s booking does not block the interval',
    async (status) => {
      await insertOnlineBooking(pool, {
        courtId: court,
        playerId: player,
        range: range(DAY, '18:00', '20:00'),
        status,
      });
      await expect(
        insertOnlineBooking(pool, {
          courtId: court,
          playerId: player,
          range: range(DAY, '18:30', '19:30'),
        }),
      ).resolves.toBeTypeOf('string');
    },
  );

  it('S01-7 cancelling an active booking frees its slot', async () => {
    const first = await insertOnlineBooking(pool, {
      courtId: court,
      playerId: player,
      range: range(DAY, '18:00', '19:00'),
    });
    await pool.query(`UPDATE bookings SET status = 'CANCELLED' WHERE booking_id = $1`, [first]);
    await expect(
      insertOnlineBooking(pool, {
        courtId: court,
        playerId: player,
        range: range(DAY, '18:00', '19:00'),
      }),
    ).resolves.toBeTypeOf('string');
  });

  it.each(['PENDING_PAYMENT', 'CHECKED_IN'])(
    'S01-7 a %s booking blocks the interval',
    async (status) => {
      await insertOnlineBooking(pool, {
        courtId: court,
        playerId: player,
        range: range(DAY, '18:00', '19:00'),
        status,
      });
      await expectPgError(
        insertOnlineBooking(pool, {
          courtId: court,
          playerId: player,
          range: range(DAY, '18:00', '19:00'),
        }),
        EXCLUSION_VIOLATION,
      );
    },
  );

  it('S01-8 a walk-in booking overlapping an online booking is rejected (BR-04)', async () => {
    await insertOnlineBooking(pool, {
      courtId: court,
      playerId: player,
      range: range(DAY, '18:00', '19:00'),
    });
    await expectPgError(
      insertWalkInBooking(pool, {
        courtId: court,
        staffId: staff,
        range: range(DAY, '18:30', '19:30'),
      }),
      EXCLUSION_VIOLATION,
    );
  });

  it('S01-8 an online booking overlapping a walk-in booking is rejected (BR-04)', async () => {
    await insertWalkInBooking(pool, {
      courtId: court,
      staffId: staff,
      range: range(DAY, '14:30', '15:30'),
    });
    await expectPgError(
      insertOnlineBooking(pool, {
        courtId: court,
        playerId: player,
        range: range(DAY, '15:00', '16:00'),
      }),
      EXCLUSION_VIOLATION,
    );
  });
});

describe('S01-9 time grid (BR-02)', () => {
  let player: string;
  let court: string;

  beforeEach(async () => {
    player = await insertUser(pool);
    court = await insertCourt(pool);
  });

  it.each([
    ['start at :15', range(DAY, '11:15', '12:15')],
    ['30-minute duration', range(DAY, '11:00', '11:30')],
    ['75-minute duration', range(DAY, '11:00', '12:15')],
    ['inclusive upper bound', range(DAY, '11:00', '12:00', '[]')],
    ['exclusive lower bound', range(DAY, '11:00', '12:00', '()')],
    ['non-zero seconds', `[${DAY} 11:00:30+07,${DAY} 12:00:30+07)`],
  ])('rejects %s', async (_label, r) => {
    await expectPgError(
      insertOnlineBooking(pool, { courtId: court, playerId: player, range: r }),
      CHECK_VIOLATION,
      'chk_bookings_time_grid',
    );
  });

  it.each([
    ['60 minutes from :30', range(DAY, '10:30', '11:30')],
    ['90 minutes from :00', range(DAY, '12:00', '13:30')],
  ])('accepts %s', async (_label, r) => {
    await expect(
      insertOnlineBooking(pool, { courtId: court, playerId: player, range: r }),
    ).resolves.toBeTypeOf('string');
  });
});

describe('S01-10 channel owner (PA3 §5.2 chk_bookings_channel_owner)', () => {
  let player: string;
  let staff: string;
  let court: string;

  beforeEach(async () => {
    player = await insertUser(pool, 'PLAYER');
    staff = await insertUser(pool, 'STAFF');
    court = await insertCourt(pool);
  });

  const insert = (cols: {
    channel: string;
    playerId: string | null;
    createdBy: string;
    name?: string | null;
    phone?: string | null;
    consent?: boolean;
  }) =>
    pool.query(
      `INSERT INTO bookings (court_id, channel, player_id, created_by, time_range, total_price_vnd,
                             status, walk_in_full_name, walk_in_phone, walk_in_consent_at)
       VALUES ($1, $2, $3, $4, $5::tstzrange, 80000, 'BOOKED', $6, $7, CASE WHEN $8 THEN now() END)`,
      [
        court,
        cols.channel,
        cols.playerId,
        cols.createdBy,
        range(DAY, '08:00', '09:00'),
        cols.name ?? null,
        cols.phone ?? null,
        cols.consent ?? false,
      ],
    );

  it('rejects an ONLINE booking without player_id', async () => {
    await expectPgError(
      insert({ channel: 'ONLINE', playerId: null, createdBy: player }),
      CHECK_VIOLATION,
      'chk_bookings_channel_owner',
    );
  });

  it('rejects an ONLINE booking created by someone else', async () => {
    await expectPgError(
      insert({ channel: 'ONLINE', playerId: player, createdBy: staff }),
      CHECK_VIOLATION,
      'chk_bookings_channel_owner',
    );
  });

  it('rejects an ONLINE booking with walk-in fields', async () => {
    await expectPgError(
      insert({
        channel: 'ONLINE',
        playerId: player,
        createdBy: player,
        name: 'A',
        phone: '0901234567',
        consent: true,
      }),
      CHECK_VIOLATION,
      'chk_bookings_channel_owner',
    );
  });

  it('rejects a WALK_IN booking with player_id', async () => {
    await expectPgError(
      insert({
        channel: 'WALK_IN',
        playerId: player,
        createdBy: staff,
        name: 'A',
        phone: '0901234567',
        consent: true,
      }),
      CHECK_VIOLATION,
      'chk_bookings_channel_owner',
    );
  });

  it.each([
    ['name', { name: null, phone: '0901234567', consent: true }],
    ['phone', { name: 'Khách', phone: null, consent: true }],
    ['consent', { name: 'Khách', phone: '0901234567', consent: false }],
  ])('rejects a WALK_IN booking missing the %s', async (_label, fields) => {
    await expectPgError(
      insert({ channel: 'WALK_IN', playerId: null, createdBy: staff, ...fields }),
      CHECK_VIOLATION,
      'chk_bookings_channel_owner',
    );
  });

  it('accepts a complete WALK_IN booking', async () => {
    await expect(
      insert({
        channel: 'WALK_IN',
        playerId: null,
        createdBy: staff,
        name: 'Khách',
        phone: '0901234567',
        consent: true,
      }),
    ).resolves.toBeDefined();
  });

  it('rejects an invalid walk-in phone (BR-36)', async () => {
    await expectPgError(
      insert({
        channel: 'WALK_IN',
        playerId: null,
        createdBy: staff,
        name: 'Khách',
        phone: '1901234567',
        consent: true,
      }),
      CHECK_VIOLATION,
    );
  });

  it('rejects hold_expires_at on a WALK_IN booking (chk_bookings_hold)', async () => {
    await expectPgError(
      pool.query(
        `INSERT INTO bookings (court_id, channel, player_id, created_by, time_range, total_price_vnd, status,
                               walk_in_full_name, walk_in_phone, walk_in_consent_at, hold_expires_at)
         VALUES ($1, 'WALK_IN', NULL, $2, $3::tstzrange, 0, 'CHECKED_IN', 'K', '0901234567', now(),
                 now() + interval '10 minutes')`,
        [court, staff, range(DAY, '09:00', '10:00')],
      ),
      CHECK_VIOLATION,
      'chk_bookings_hold',
    );
  });
});

describe('S01-11 users (BR-35, BR-36, BR-38)', () => {
  const insertUserRow = (values: {
    name: string | null;
    phone: string | null;
    email: string | null;
    deleted: boolean;
  }) =>
    pool.query(
      `INSERT INTO users (full_name, phone_number, email, password_hash, deleted_at)
       VALUES ($1, $2, $3, $4, CASE WHEN $5 THEN now() END)`,
      [values.name, values.phone, values.email, DUMMY_HASH, values.deleted],
    );

  it.each(['1901234567', '090123456', '09a1234567'])('rejects phone %s (CHECK)', async (phone) => {
    await expectPgError(
      insertUserRow({ name: 'A', phone, email: `p${phone}@example.com`, deleted: false }),
      CHECK_VIOLATION,
    );
  });

  it('rejects an 11-digit phone (VARCHAR(10) length, SQLSTATE 22001)', async () => {
    await expectPgError(
      insertUserRow({ name: 'A', phone: '09012345678', email: 'p11@example.com', deleted: false }),
      '22001',
    );
  });

  it.each(['User@Example.com', ' user@example.com', 'user@example.com '])(
    'rejects non-normalised email %j',
    async (email) => {
      await expectPgError(
        insertUserRow({ name: 'A', phone: '0901111111', email, deleted: false }),
        CHECK_VIOLATION,
      );
    },
  );

  it('rejects a duplicate email', async () => {
    await insertUserRow({
      name: 'A',
      phone: '0902222222',
      email: 'dup@example.com',
      deleted: false,
    });
    await expectPgError(
      insertUserRow({ name: 'B', phone: '0903333333', email: 'dup@example.com', deleted: false }),
      UNIQUE_VIOLATION,
      'uq_users_email_active',
    );
  });

  it('rejects a deleted account that keeps personal data', async () => {
    await expectPgError(
      insertUserRow({ name: 'A', phone: '0904444444', email: 'kept@example.com', deleted: true }),
      CHECK_VIOLATION,
      'chk_users_anonymized_pii',
    );
  });

  it('rejects an active account missing personal data', async () => {
    await expectPgError(
      insertUserRow({
        name: null,
        phone: '0905555555',
        email: 'noname@example.com',
        deleted: false,
      }),
      CHECK_VIOLATION,
      'chk_users_anonymized_pii',
    );
  });

  it('accepts several anonymised accounts without clashing', async () => {
    await insertUserRow({ name: null, phone: null, email: null, deleted: true });
    await expect(
      insertUserRow({ name: null, phone: null, email: null, deleted: true }),
    ).resolves.toBeDefined();
  });

  it('rejects an unknown role', async () => {
    await expectPgError(
      pool.query(
        `INSERT INTO users (full_name, phone_number, email, password_hash, role)
         VALUES ('A', '0906666666', 'role@example.com', $1, 'OWNER')`,
        [DUMMY_HASH],
      ),
      CHECK_VIOLATION,
    );
  });
});

describe('S01-12 price_lists (D-05, BR-16)', () => {
  it.each([80_001, 0, -80_000])('rejects hourly rate %d', async (rate) => {
    const court = await insertCourt(pool);
    await expectPgError(
      pool.query(
        `INSERT INTO price_lists (court_id, price_band, hourly_rate_vnd) VALUES ($1, 'NORMAL', $2)`,
        [court, rate],
      ),
      CHECK_VIOLATION,
    );
  });

  it('accepts an even positive rate and rejects an unknown band', async () => {
    const court = await insertCourt(pool);
    await pool.query(
      `INSERT INTO price_lists (court_id, price_band, hourly_rate_vnd) VALUES ($1, 'PEAK', 120000)`,
      [court],
    );
    await expectPgError(
      pool.query(
        `INSERT INTO price_lists (court_id, price_band, hourly_rate_vnd) VALUES ($1, 'NIGHT', 120000)`,
        [court],
      ),
      CHECK_VIOLATION,
    );
  });
});

describe('S01-13 courts', () => {
  const insertCourtRow = (name: string, capacity: number, open: string, close: string) =>
    pool.query(
      `INSERT INTO courts (name, location, capacity, surface_type, open_time, close_time)
       VALUES ($1, 'Khu A', $2, 'Thảm PVC', $3, $4)`,
      [name, capacity, open, close],
    );

  it('applies the default opening hours 05:00–23:00 and status ACTIVE', async () => {
    const { rows } = await pool.query<{ open_time: string; close_time: string; status: string }>(
      `INSERT INTO courts (name, location, capacity, surface_type)
       VALUES ('Sân Mặc Định', 'Khu A', 4, 'Thảm PVC') RETURNING open_time, close_time, status`,
    );
    expect(rows[0]).toEqual({ open_time: '05:00:00', close_time: '23:00:00', status: 'ACTIVE' });
  });

  it('rejects close_time not after open_time', async () => {
    await expectPgError(insertCourtRow('Sân X1', 4, '22:00', '22:00'), CHECK_VIOLATION);
  });

  it('rejects capacity 0', async () => {
    await expectPgError(insertCourtRow('Sân X2', 0, '05:00', '23:00'), CHECK_VIOLATION);
  });

  it('rejects a blank name', async () => {
    await expectPgError(insertCourtRow('   ', 4, '05:00', '23:00'), CHECK_VIOLATION);
  });

  it('rejects a duplicate name', async () => {
    await insertCourtRow('Sân Trùng', 4, '05:00', '23:00');
    await expectPgError(insertCourtRow('Sân Trùng', 4, '05:00', '23:00'), UNIQUE_VIOLATION);
  });
});

describe('S01-14 booking_cancellations (BR-28)', () => {
  it('requires an actor unless the deposit was not paid', async () => {
    const player = await insertUser(pool);
    const court = await insertCourt(pool);
    const booking = await insertOnlineBooking(pool, {
      courtId: court,
      playerId: player,
      range: range('2026-11-10', '08:00', '09:00'),
      status: 'CANCELLED',
    });
    await expectPgError(
      pool.query(
        `INSERT INTO booking_cancellations (booking_id, cancelled_by, reason) VALUES ($1, NULL, 'PLAYER_ONLINE')`,
        [booking],
      ),
      CHECK_VIOLATION,
      'chk_cancellations_actor',
    );
    await expectPgError(
      pool.query(
        `INSERT INTO booking_cancellations (booking_id, cancelled_by, reason) VALUES ($1, $2, 'DEPOSIT_NOT_PAID')`,
        [booking, player],
      ),
      CHECK_VIOLATION,
      'chk_cancellations_actor',
    );
    await expect(
      pool.query(
        `INSERT INTO booking_cancellations (booking_id, cancelled_by, reason) VALUES ($1, $2, 'PLAYER_ONLINE')`,
        [booking, player],
      ),
    ).resolves.toBeDefined();
  });

  it('rejects an unknown reason', async () => {
    const player = await insertUser(pool);
    const court = await insertCourt(pool);
    const booking = await insertOnlineBooking(pool, {
      courtId: court,
      playerId: player,
      range: range('2026-11-11', '08:00', '09:00'),
      status: 'CANCELLED',
    });
    await expectPgError(
      pool.query(
        `INSERT INTO booking_cancellations (booking_id, cancelled_by, reason) VALUES ($1, $2, 'WEATHER')`,
        [booking, player],
      ),
      CHECK_VIOLATION,
    );
  });
});
