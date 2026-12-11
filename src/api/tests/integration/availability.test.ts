/** Spec 08 S08-1 … S08-7 over HTTP with PostgreSQL 16 (TC-F04-01, NFR-15). */
import type pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { AvailabilityView } from '../../src/application/availability/availability-service.js';
import { seedAccounts, seedCourts } from '../../src/adapters/pg/seed.js';
import { BcryptPasswordHasher } from '../../src/adapters/system/bcrypt-password-hasher.js';
import { buildRuntime, type Runtime } from '../../src/composition-root.js';
import { loadConfig } from '../../src/config.js';
import type { BookingStatus } from '../../src/domain/types.js';
import { FakeClock } from '../support/fakes.js';
import { createTestPool, freshMigratedDatabase, testDatabaseUrl } from './support/db.js';
import { insertOnlineBooking, range } from './support/fixtures.js';

const ORIGIN = 'http://localhost:5173';
const clock = new FakeClock('2026-11-02T03:00:00Z');
let pool: pg.Pool;
let runtime: Runtime;
let courtA = '';
let player = '';

const get = async (date: string, cookie?: string) => {
  const r = request(runtime.app).get(`/api/v1/availability?date=${date}`);
  return cookie === undefined ? r : r.set('Cookie', cookie);
};
const status = (view: AvailabilityView, court: string, start: string) =>
  view.courts.find((c) => c.name === court)?.slots.find((s) => s.start === start)?.status;

beforeAll(async () => {
  pool = createTestPool();
  await freshMigratedDatabase(pool);
  await seedAccounts(pool, new BcryptPasswordHasher(10), clock.now());
  await seedCourts(pool, clock.now());
  runtime = buildRuntime(
    loadConfig({ DATABASE_URL: testDatabaseUrl(), APP_ORIGIN: ORIGIN, BCRYPT_COST: '10' }),
    {
      clock,
    },
  );
  courtA =
    (await pool.query<{ court_id: string }>(`SELECT court_id FROM courts WHERE name = 'Sân 01'`))
      .rows[0]?.court_id ?? '';
  player =
    (
      await pool.query<{ user_id: string }>(
        `SELECT user_id FROM users WHERE email = 'player1@example.com'`,
      )
    ).rows[0]?.user_id ?? '';
  await pool.query(
    `UPDATE courts SET open_time = '06:00', close_time = '22:00' WHERE court_id = $1`,
    [courtA],
  );
});

afterAll(async () => {
  await runtime.close();
  await pool.end();
});

beforeEach(async () => {
  await pool.query('DELETE FROM bookings');
});

describe('GET /availability (UC-05)', () => {
  it('S08-1/S08-2/S08-3 TC-F04-01 on 02/11 and 03/11', async () => {
    await insertOnlineBooking(pool, {
      courtId: courtA,
      playerId: player,
      range: range('2026-11-02', '18:00', '19:00'),
    });
    const res = await get('2026-11-02');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    const view = res.body as AvailabilityView;
    expect(view.courts.map((c) => c.name)).toEqual(['Sân 01', 'Sân 02', 'Sân 03']);
    expect(status(view, 'Sân 01', '05:30')).toBe('CLOSED');
    expect(status(view, 'Sân 01', '22:00')).toBe('CLOSED');
    expect(status(view, 'Sân 01', '17:30')).toBe('AVAILABLE');
    expect(status(view, 'Sân 01', '18:00')).toBe('BOOKED');
    expect(status(view, 'Sân 01', '18:30')).toBe('BOOKED');
    expect(status(view, 'Sân 01', '19:00')).toBe('AVAILABLE');
    const b = view.courts.find((c) => c.name === 'Sân 02');
    expect(b?.slots).toHaveLength(36);
    expect(b?.slots.every((s) => s.status === 'AVAILABLE')).toBe(true);

    const next = (await get('2026-11-03')).body as AvailabilityView;
    expect(status(next, 'Sân 01', '18:00')).toBe('AVAILABLE');
    expect(status(next, 'Sân 01', '18:30')).toBe('AVAILABLE');
  });

  it.each([
    ['PENDING_PAYMENT', 'BOOKED'],
    ['BOOKED', 'BOOKED'],
    ['CHECKED_IN', 'BOOKED'],
    ['CANCELLED', 'AVAILABLE'],
    ['COMPLETED', 'AVAILABLE'],
    ['NO_SHOW', 'AVAILABLE'],
  ] as const)(
    'S08-4 a %s booking shows the slot as %s (BR-31)',
    async (bookingStatus: BookingStatus, expected) => {
      const id = await insertOnlineBooking(pool, {
        courtId: courtA,
        playerId: player,
        range: range('2026-11-09', '10:00', '11:00'),
        status: bookingStatus === 'PENDING_PAYMENT' ? 'BOOKED' : bookingStatus,
      });
      if (bookingStatus === 'PENDING_PAYMENT') {
        // chk_bookings_hold: a Pending-payment row carries its holding expiry (F08 data, read-only here).
        await pool.query(
          `UPDATE bookings SET status = 'PENDING_PAYMENT', hold_expires_at = created_at + interval '10 minutes'
            WHERE booking_id = $1`,
          [id],
        );
      }
      expect(status((await get('2026-11-09')).body as AvailabilityView, 'Sân 01', '10:30')).toBe(
        expected,
      );
    },
  );

  it('S08-5 exposes no personal or booking data to a Guest or another Player (NFR-15)', async () => {
    await insertOnlineBooking(pool, {
      courtId: courtA,
      playerId: player,
      range: range('2026-11-09', '18:00', '19:00'),
    });
    const login = await request(runtime.app)
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .send({ email: 'player2@example.com', password: 'abc12345' });
    const cookie =
      ((login.headers['set-cookie'] as unknown as string[])[0] ?? '').split(';')[0] ?? '';
    for (const res of [await get('2026-11-09'), await get('2026-11-09', cookie)]) {
      const text = JSON.stringify(res.body);
      for (const secret of [
        'Người Chơi Một',
        'player1@example.com',
        '0900000001',
        player,
        'booking',
      ]) {
        expect(text).not.toContain(secret);
      }
    }
  });

  it('S08-6 rejects invalid dates', async () => {
    for (const date of ['2026-02-30', '05/11/2026', '']) {
      const res = await get(date);
      expect(res.status).toBe(400);
      expect((res.body as { error: { fields: object } }).error.fields).toEqual({
        date: 'Ngày không hợp lệ',
      });
    }
  });

  it('S08-7 a committed booking appears on the next request (AC-04.3 server side)', async () => {
    expect(status((await get('2026-11-05')).body as AvailabilityView, 'Sân 01', '18:00')).toBe(
      'AVAILABLE',
    );
    await insertOnlineBooking(pool, {
      courtId: courtA,
      playerId: player,
      range: range('2026-11-05', '18:00', '19:00'),
    });
    expect(status((await get('2026-11-05')).body as AvailabilityView, 'Sân 01', '18:00')).toBe(
      'BOOKED',
    );
  });
});
