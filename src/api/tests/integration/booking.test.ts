/** Spec 09 S09-1 … S09-13 over HTTP with PostgreSQL 16 and an injected clock. */
import type pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { AvailabilityView } from '../../src/application/availability/availability-service.js';
import type { BookingView, QuoteView } from '../../src/application/booking/booking-service.js';
import type { ErrorBody } from '../../src/adapters/http/error-mapper.js';
import { seedAccounts, seedCourts } from '../../src/adapters/pg/seed.js';
import { BcryptPasswordHasher } from '../../src/adapters/system/bcrypt-password-hasher.js';
import { buildRuntime, type Runtime } from '../../src/composition-root.js';
import { loadConfig } from '../../src/config.js';
import { FakeClock } from '../support/fakes.js';
import { createTestPool, freshMigratedDatabase, testDatabaseUrl } from './support/db.js';
import { insertOnlineBooking, insertWalkInBooking, range } from './support/fixtures.js';

const ORIGIN = 'http://localhost:5173';
const START = '2026-11-02T03:00:00Z'; // Mon 02/11/2026 10:00 venue time
const clock = new FakeClock(START);
let pool: pg.Pool;
let runtime: Runtime;
const cookies = new Map<string, string>();
const ids = new Map<string, string>();
const court = new Map<string, string>();

const login = async (email: string): Promise<string> => {
  const res = await request(runtime.app)
    .post('/api/v1/auth/login')
    .set('Origin', ORIGIN)
    .send({ email, password: 'abc12345' });
  return (
    ((res.headers['set-cookie'] as unknown as string[] | undefined)?.[0] ?? '').split(';')[0] ?? ''
  );
};

const body = (name: string, date: string, startTime: string, endTime: string) => ({
  courtId: court.get(name),
  date,
  startTime,
  endTime,
});

const post = (path: string, who: string | null, payload: object) => {
  const r = request(runtime.app).post(`/api/v1${path}`).set('Origin', ORIGIN);
  const cookie = who === null ? undefined : cookies.get(who);
  return (cookie === undefined ? r : r.set('Cookie', cookie)).send(payload);
};

/** Quote, then confirm with the quoted price (UC-06 steps 7 – 8). */
const book = async (who: string, name: string, date: string, from: string, to: string) => {
  const q = await post('/bookings/quote', who, body(name, date, from, to));
  if (q.status !== 200) return q;
  const price = (q.body as { quote: QuoteView }).quote.totalPriceVnd;
  return post('/bookings', who, { ...body(name, date, from, to), expectedPriceVnd: price });
};
const errorOf = (res: request.Response) => (res.body as ErrorBody).error;
const activeCount = async () =>
  Number(
    (await pool.query<{ n: string }>(`SELECT count(*) AS n FROM bookings WHERE status = 'BOOKED'`))
      .rows[0]?.n,
  );

/** `hours` of upcoming Booked online bookings for a Player, 1 hour per day from 03/11. */
const hold = async (email: string, hours: number) => {
  for (let i = 0; i < hours; i++) {
    const day = String(3 + i).padStart(2, '0');
    await insertOnlineBooking(pool, {
      courtId: court.get('Sân 03') ?? '',
      playerId: ids.get(email) ?? '',
      range: range(`2026-11-${day}`, '06:00', '07:00'),
    });
  }
};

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
  for (const r of (
    await pool.query<{ name: string; court_id: string }>('SELECT name, court_id FROM courts')
  ).rows) {
    court.set(r.name, r.court_id);
  }
  for (const r of (
    await pool.query<{ email: string; user_id: string }>('SELECT email, user_id FROM users')
  ).rows) {
    ids.set(r.email, r.user_id);
  }
  const emails = [
    'quota',
    'staff01',
    ...Array.from({ length: 22 }, (_, i) => `player${String(i + 1)}`),
  ];
  for (const e of emails) cookies.set(e, await login(`${e}@example.com`));
});

afterAll(async () => {
  await runtime.close();
  await pool.end();
});

beforeEach(async () => {
  clock.set(START);
  await pool.query('DELETE FROM bookings');
  await pool.query(`UPDATE booking_settings SET advance_window_days = 14, quota_minutes = 600`);
  await pool.query(`UPDATE courts SET open_time = '05:00', close_time = '23:00', status = 'ACTIVE'
                     WHERE name IN ('Sân 01', 'Sân 02', 'Sân 03')`);
  await pool.query(
    `UPDATE price_lists SET hourly_rate_vnd = CASE price_band WHEN 'NORMAL' THEN 80000 ELSE 120000 END`,
  );
});

describe('UC-06 online booking', () => {
  it('S09-1 creates a Booked booking at 240 000 and the calendar shows it (AC-03.1)', async () => {
    const res = await book('player1', 'Sân 01', '2026-11-09', '18:00', '20:00');
    expect(res.status).toBe(201);
    const booking = (res.body as { booking: BookingView }).booking;
    expect(booking).toMatchObject({
      status: 'BOOKED',
      totalPriceVnd: 240_000,
      startTime: '18:00',
      endTime: '20:00',
    });
    const { rows } = await pool.query<{
      status: string;
      total_price_vnd: number;
      created_by: string;
    }>('SELECT status, total_price_vnd, created_by FROM bookings WHERE booking_id = $1', [
      booking.id,
    ]);
    expect(rows).toEqual([
      { status: 'BOOKED', total_price_vnd: 240_000, created_by: ids.get('player1@example.com') },
    ]);
    const grid = (await request(runtime.app).get('/api/v1/availability?date=2026-11-09'))
      .body as AvailabilityView;
    const slots = grid.courts.find((c) => c.name === 'Sân 01')?.slots ?? [];
    expect(slots.filter((s) => s.status === 'BOOKED').map((s) => s.start)).toEqual([
      '18:00',
      '18:30',
      '19:00',
      '19:30',
    ]);
  });

  it.each([
    ['22:00', '23:30', 'Thời gian đặt nằm ngoài giờ mở cửa của sân'],
    ['04:30', '05:30', 'Thời gian đặt nằm ngoài giờ mở cửa của sân'],
    ['18:15', '19:15', 'Giờ bắt đầu phải là giờ chẵn hoặc giờ rưỡi'],
    ['18:00', '18:30', 'Thời lượng tối thiểu 60 phút, theo bước 30 phút'],
    ['18:00', '18:45', 'Thời lượng tối thiểu 60 phút, theo bước 30 phút'],
    ['18:00', '19:15', 'Thời lượng tối thiểu 60 phút, theo bước 30 phút'],
  ])('S09-2 AC-05.1 %s – %s → 400 %s', async (from, to, message) => {
    for (const path of ['/bookings/quote', '/bookings']) {
      const res = await post(path, 'player1', {
        ...body('Sân 01', '2026-11-09', from, to),
        expectedPriceVnd: 1,
      });
      expect(res.status).toBe(400);
      expect(errorOf(res).message).toBe(message);
    }
    expect(await activeCount()).toBe(0);
  });

  it('S09-3 22:00 – 23:00 is accepted (AC-05.11)', async () => {
    expect((await book('player1', 'Sân 01', '2026-11-09', '22:00', '23:00')).status).toBe(201);
  });

  it('S09-4 lead time: 17:00 → 17:30 accepted; 17:01 → rejected with earliest 18:00 (AC-05.3, AC-05.4)', async () => {
    clock.set('2026-11-09T10:01:00Z');
    // Sessions last 24 h (NFR-16): log in again at the new clock time.
    cookies.set('player1', await login('player1@example.com'));
    const late = await post(
      '/bookings/quote',
      'player1',
      body('Sân 01', '2026-11-09', '17:30', '18:30'),
    );
    expect(late.status).toBe(400);
    expect(errorOf(late)).toEqual({
      code: 'RULE_VIOLATION',
      message: 'Phải đặt trước giờ chơi ít nhất 30 phút',
      details: { earliestStart: '2026-11-09T18:00' },
    });
    clock.set('2026-11-09T10:00:00Z');
    expect((await book('player1', 'Sân 01', '2026-11-09', '17:30', '18:30')).status).toBe(201);
  });

  it('S09-5 advance window 14 and 7 days (AC-05.2a/b, AC-06.10)', async () => {
    expect((await book('player1', 'Sân 01', '2026-11-16', '21:00', '22:00')).status).toBe(201);
    const far = await book('player1', 'Sân 01', '2026-11-17', '09:00', '10:00');
    expect(errorOf(far).message).toBe('Chỉ được đặt sân trước tối đa 14 ngày');
    await pool.query('UPDATE booking_settings SET advance_window_days = 7');
    expect(errorOf(await book('player2', 'Sân 01', '2026-11-10', '10:00', '11:00')).message).toBe(
      'Chỉ được đặt sân trước tối đa 7 ngày',
    );
    expect((await book('player2', 'Sân 01', '2026-11-09', '10:00', '11:00')).status).toBe(201);
  });

  it('S09-6 quota: 9 h + 2 h rejected, + 1 h accepted; walk-ins, Cancelled and past do not count (AC-05.5, EP-16)', async () => {
    await hold('quota@example.com', 9);
    await insertWalkInBooking(pool, {
      courtId: court.get('Sân 02') ?? '',
      staffId: ids.get('staff01@example.com') ?? '',
      range: range('2026-11-04', '08:00', '12:00'),
    });
    await insertOnlineBooking(pool, {
      courtId: court.get('Sân 02') ?? '',
      playerId: ids.get('quota@example.com') ?? '',
      range: range('2026-11-05', '08:00', '12:00'),
      status: 'CANCELLED',
    });
    await insertOnlineBooking(pool, {
      courtId: court.get('Sân 02') ?? '',
      playerId: ids.get('quota@example.com') ?? '',
      range: range('2026-10-30', '08:00', '16:00'),
      status: 'COMPLETED',
    });
    expect(errorOf(await book('quota', 'Sân 01', '2026-11-09', '10:00', '12:00')).message).toBe(
      'Bạn chỉ có thể đặt thêm 1 giờ',
    );
    expect((await book('quota', 'Sân 01', '2026-11-09', '10:00', '11:00')).status).toBe(201);
  });

  it('S09-7 9 h held, two simultaneous 1 h requests → exactly one accepted (AC-05.7)', async () => {
    await hold('quota@example.com', 9);
    const results = await Promise.all([
      post('/bookings', 'quota', {
        ...body('Sân 01', '2026-11-09', '10:00', '11:00'),
        expectedPriceVnd: 80_000,
      }),
      post('/bookings', 'quota', {
        ...body('Sân 02', '2026-11-09', '10:00', '11:00'),
        expectedPriceVnd: 80_000,
      }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 400]);
    expect(errorOf(results.find((r) => r.status === 400) as request.Response).message).toBe(
      'Bạn đã đạt giới hạn 10 giờ đặt sân',
    );
    const { rows } = await pool.query<{ minutes: string }>(
      `SELECT sum(EXTRACT(EPOCH FROM upper(time_range) - lower(time_range)) / 60) AS minutes
         FROM bookings WHERE player_id = $1 AND status = 'BOOKED'`,
      [ids.get('quota@example.com')],
    );
    expect(Number(rows[0]?.minutes)).toBe(600);
  });

  it('S09-8 quota 8 h: 7 h + 2 h rejected, 7 h + 1 h accepted (AC-06.10)', async () => {
    await pool.query('UPDATE booking_settings SET quota_minutes = 480');
    await hold('quota@example.com', 7);
    expect(errorOf(await book('quota', 'Sân 01', '2026-11-09', '10:00', '12:00')).message).toBe(
      'Bạn chỉ có thể đặt thêm 1 giờ',
    );
    expect((await book('quota', 'Sân 01', '2026-11-09', '10:00', '11:00')).status).toBe(201);
  });

  it('S09-9 overlap rejected, adjacent accepted, Cancelled does not block (AC-03.3, AC-03.4, AC-03.10)', async () => {
    expect((await book('player1', 'Sân 01', '2026-11-09', '18:00', '19:00')).status).toBe(201);
    for (const path of ['/bookings/quote', '/bookings']) {
      const res = await post(path, 'player2', {
        ...body('Sân 01', '2026-11-09', '18:30', '19:30'),
        expectedPriceVnd: 120_000,
      });
      expect(res.status).toBe(409);
      expect(errorOf(res)).toEqual({
        code: 'SLOT_TAKEN',
        message: 'Khung giờ này không còn trống',
      });
    }
    expect((await book('player2', 'Sân 01', '2026-11-09', '19:00', '20:00')).status).toBe(201);
    await pool.query(`UPDATE bookings SET status = 'CANCELLED' WHERE time_range = $1::tstzrange`, [
      range('2026-11-09', '18:00', '19:00'),
    ]);
    expect((await book('player3', 'Sân 01', '2026-11-09', '18:00', '19:00')).status).toBe(201);
  });

  it('S09-10 20 Players, same interval, simultaneously → exactly one booking, repeated for 3 intervals (AC-03.5, NFR-12)', async () => {
    const players = Array.from({ length: 20 }, (_, i) => `player${String(i + 3)}`);
    for (const [name, from, to] of [
      ['Sân 01', '18:00', '19:00'],
      ['Sân 02', '10:00', '11:30'],
      ['Sân 03', '20:00', '21:00'],
    ] as const) {
      const price = 120_000; // 1 h Peak, or 1.5 h Normal on Sân 02
      const results = await Promise.all(
        players.map((p) =>
          post('/bookings', p, { ...body(name, '2026-11-09', from, to), expectedPriceVnd: price }),
        ),
      );
      expect(results.filter((r) => r.status === 201)).toHaveLength(1);
      const losers = results.filter((r) => r.status !== 201);
      expect(
        losers.every(
          (r) => r.status === 409 && errorOf(r).message === 'Khung giờ này không còn trống',
        ),
      ).toBe(true);
    }
    const { rows } = await pool.query<{ n: string }>(
      `SELECT count(*) AS n FROM bookings a JOIN bookings b
          ON a.court_id = b.court_id AND a.booking_id < b.booking_id AND a.time_range && b.time_range
       WHERE a.status IN ('BOOKED','CHECKED_IN','PENDING_PAYMENT') AND b.status IN ('BOOKED','CHECKED_IN','PENDING_PAYMENT')`,
    );
    expect(rows[0]?.n).toBe('0');
    expect(await activeCount()).toBe(3);
  });

  it('S09-11 price confirmation and locked price (UC-06 A5, AC-03.6)', async () => {
    const first = (await book('player1', 'Sân 01', '2026-11-09', '18:00', '19:00')).body as {
      booking: BookingView;
    };
    expect(first.booking.totalPriceVnd).toBe(120_000);
    await pool.query(
      `UPDATE price_lists SET hourly_rate_vnd = 150000 WHERE court_id = $1 AND price_band = 'PEAK'`,
      [court.get('Sân 01')],
    );
    const stale = await post('/bookings', 'player1', {
      ...body('Sân 01', '2026-11-10', '18:00', '19:00'),
      expectedPriceVnd: 120_000,
    });
    expect(stale.status).toBe(409);
    expect(errorOf(stale)).toEqual({
      code: 'PRICE_CHANGED',
      message: 'Giá đã thay đổi, vui lòng xác nhận lại',
      currentPriceVnd: 150_000,
    });
    expect(await activeCount()).toBe(1);
    const fresh = await book('player1', 'Sân 01', '2026-11-10', '18:00', '19:00');
    expect((fresh.body as { booking: BookingView }).booking.totalPriceVnd).toBe(150_000);
    const { rows } = await pool.query<{ total_price_vnd: number }>(
      'SELECT total_price_vnd FROM bookings WHERE booking_id = $1',
      [first.booking.id],
    );
    expect(rows[0]?.total_price_vnd).toBe(120_000);
  });

  it('S09-12 new opening hours apply; inactive or unknown court → 404 (AC-06.3)', async () => {
    await pool.query(`UPDATE courts SET close_time = '21:00' WHERE name = 'Sân 01'`);
    expect(errorOf(await book('player1', 'Sân 01', '2026-11-13', '21:00', '22:00')).message).toBe(
      'Thời gian đặt nằm ngoài giờ mở cửa của sân',
    );
    expect((await book('player1', 'Sân Bảo Trì', '2026-11-13', '10:00', '11:00')).status).toBe(404);
    const unknown = await post('/bookings/quote', 'player1', {
      courtId: '00000000-0000-4000-8000-000000000000',
      date: '2026-11-13',
      startTime: '10:00',
      endTime: '11:00',
    });
    expect(unknown.status).toBe(404);
  });

  it('S09-13 Guest → 401 and no booking; Staff → 403 (AC-01.11, FR-03)', async () => {
    const guest = await post('/bookings', null, {
      ...body('Sân 01', '2026-11-09', '18:00', '19:00'),
      expectedPriceVnd: 120_000,
    });
    expect(guest.status).toBe(401);
    expect(
      (await post('/bookings/quote', 'staff01', body('Sân 01', '2026-11-09', '18:00', '19:00')))
        .status,
    ).toBe(403);
    expect(await activeCount()).toBe(0);
  });
});
