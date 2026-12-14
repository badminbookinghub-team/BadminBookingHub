/** Spec 10 S10-1 … S10-11 over HTTP with PostgreSQL 16 and an injected clock. */
import type pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { AvailabilityView } from '../../src/application/availability/availability-service.js';
import type { MyBookingsView } from '../../src/application/booking/booking-query-service.js';
import type { MyBookingView } from '../../src/application/booking/booking-view.js';
import type { QuoteView } from '../../src/application/booking/booking-service.js';
import type { ErrorBody } from '../../src/adapters/http/error-mapper.js';
import { seedAccounts, seedCourts } from '../../src/adapters/pg/seed.js';
import { BcryptPasswordHasher } from '../../src/adapters/system/bcrypt-password-hasher.js';
import { buildRuntime, type Runtime } from '../../src/composition-root.js';
import { loadConfig } from '../../src/config.js';
import { MSG } from '../../src/domain/messages.js';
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

const get = (path: string, who: string | null) => {
  const r = request(runtime.app).get(`/api/v1${path}`);
  const cookie = who === null ? undefined : cookies.get(who);
  return cookie === undefined ? r : r.set('Cookie', cookie);
};
const post = (path: string, who: string | null, payload: object = {}) => {
  const r = request(runtime.app).post(`/api/v1${path}`).set('Origin', ORIGIN);
  const cookie = who === null ? undefined : cookies.get(who);
  return (cookie === undefined ? r : r.set('Cookie', cookie)).send(payload);
};
const cancel = (who: string, id: string) => post(`/me/bookings/${id}/cancel`, who);
const listOf = async (who: string) => (await get('/me/bookings', who)).body as MyBookingsView;
const errorOf = (res: request.Response) => (res.body as ErrorBody).error;

/** An ONLINE booking of `who` on `courtName` (local date and HH:MM bounds). */
const own = (
  who: string,
  date: string,
  from: string,
  to: string,
  status = 'BOOKED',
  c = 'Sân 01',
) =>
  insertOnlineBooking(pool, {
    courtId: court.get(c) ?? '',
    playerId: ids.get(`${who}@example.com`) ?? '',
    range: range(date, from, to),
    status,
  });

const statusOf = async (id: string) =>
  (await pool.query<{ status: string }>('SELECT status FROM bookings WHERE booking_id = $1', [id]))
    .rows[0]?.status;
const cancellationOf = async (id: string) =>
  (
    await pool.query<{ cancelled_by: string; reason: string; cancelled_at: Date }>(
      'SELECT cancelled_by, reason, cancelled_at FROM booking_cancellations WHERE booking_id = $1',
      [id],
    )
  ).rows;

beforeAll(async () => {
  pool = createTestPool();
  await freshMigratedDatabase(pool);
  await seedAccounts(pool, new BcryptPasswordHasher(10), clock.now());
  await seedCourts(pool, clock.now());
  runtime = buildRuntime(
    loadConfig({ DATABASE_URL: testDatabaseUrl(), APP_ORIGIN: ORIGIN, BCRYPT_COST: '10' }),
    { clock },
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
  for (const e of ['player1', 'player2', 'player3', 'quota', 'staff01', 'admin']) {
    cookies.set(e, await login(`${e}@example.com`));
  }
});

afterAll(async () => {
  await runtime.close();
  await pool.end();
});

beforeEach(async () => {
  clock.set(START);
  await pool.query('DELETE FROM bookings');
  await pool.query(
    `UPDATE booking_settings SET advance_window_days = 14, quota_minutes = 600,
                                 cancellation_deadline_min = 360`,
  );
  await pool.query(`UPDATE courts SET open_time = '05:00', close_time = '23:00', status = 'ACTIVE'
                     WHERE name IN ('Sân 01', 'Sân 02', 'Sân 03')`);
});

describe('UC-10 My Bookings', () => {
  it('S10-1 lists exactly the own bookings with their details and no PII (AC-03.7, NFR-15)', async () => {
    const a = await own('player1', '2026-11-03', '16:00', '18:00');
    const b = await own('player1', '2026-11-05', '18:00', '19:00');
    const theirs = await own('player2', '2026-11-04', '18:00', '19:00');
    const res = await get('/me/bookings', 'player1');
    expect(res.status).toBe(200);
    const view = res.body as MyBookingsView;
    expect([...view.upcoming, ...view.past].map((x) => x.id)).toEqual([a, b]);
    expect(view.upcoming[0]).toEqual({
      id: a,
      code: `BK-${a.replace(/-/g, '').slice(0, 8).toUpperCase()}`,
      courtId: court.get('Sân 01'),
      courtName: 'Sân 01',
      date: '2026-11-03',
      startTime: '16:00',
      endTime: '18:00',
      durationMinutes: 120,
      totalPriceVnd: 80_000,
      status: 'BOOKED',
      onlineCancel: 'ALLOWED',
    });
    const text = JSON.stringify(res.body);
    expect(text).not.toContain(theirs);
    expect(text).not.toMatch(/Người Chơi|@example\.com|09000000/);
  });

  it('S10-2 another Player cannot view or cancel a booking by its id (AC-03.9, TC-F03-08)', async () => {
    await own('player1', '2026-11-03', '16:00', '18:00');
    const theirs = await own('player2', '2026-11-04', '18:00', '19:00');
    for (const res of [
      await get(`/me/bookings/${theirs}`, 'player1'),
      await cancel('player1', theirs),
    ]) {
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: MSG.notFound } });
    }
    expect(await statusOf(theirs)).toBe('BOOKED');
    expect(await cancellationOf(theirs)).toEqual([]);
    const ownerView = await get(`/me/bookings/${theirs}`, 'player2');
    expect(ownerView.status).toBe(200);
    expect((ownerView.body as { booking: MyBookingView }).booking.status).toBe('BOOKED');
    expect((await listOf('player2')).upcoming.map((x) => x.id)).toEqual([theirs]);
  });

  it('S10-10 splits by end time, hides walk-ins, and is empty for a new Player (UC-10 A1, D-26)', async () => {
    const done = await own('player1', '2026-11-01', '18:00', '19:00', 'COMPLETED');
    const older = await own('player1', '2026-10-30', '18:00', '19:00', 'CANCELLED');
    const running = await own('player1', '2026-11-02', '09:30', '10:30', 'CHECKED_IN');
    const next = await own('player1', '2026-11-03', '18:00', '19:00', 'CANCELLED');
    await insertWalkInBooking(pool, {
      courtId: court.get('Sân 02') ?? '',
      range: range('2026-11-02', '11:00', '12:00'),
      staffId: ids.get('staff01@example.com') ?? '',
    });
    const view = await listOf('player1');
    expect(view.upcoming.map((x) => [x.id, x.onlineCancel])).toEqual([
      [running, 'NONE'],
      [next, 'NONE'],
    ]);
    expect(view.past.map((x) => x.id)).toEqual([done, older]);
    expect(await listOf('player3')).toEqual({
      upcoming: [],
      past: [],
      quota: { usedMinutes: 0, quotaMinutes: 600 },
    });
    expect((await get('/me/bookings/not-a-uuid', 'player1')).status).toBe(404);
  });

  it('S10-8 a booking made under N = 14 stays listed after N = 7 (AC-06.11)', async () => {
    const res = await post('/bookings/quote', 'player1', {
      courtId: court.get('Sân 01'),
      date: '2026-11-12',
      startTime: '18:00',
      endTime: '19:00',
    });
    const price = (res.body as { quote: QuoteView }).quote.totalPriceVnd;
    const created = await post('/bookings', 'player1', {
      courtId: court.get('Sân 01'),
      date: '2026-11-12',
      startTime: '18:00',
      endTime: '19:00',
      expectedPriceVnd: price,
    });
    expect(created.status).toBe(201);
    await pool.query('UPDATE booking_settings SET advance_window_days = 7');
    const view = await listOf('player1');
    expect(view.upcoming).toHaveLength(1);
    expect(view.upcoming[0]).toMatchObject({ date: '2026-11-12', status: 'BOOKED' });
  });
});

describe('UC-11 Cancel My Booking', () => {
  it('S10-3 cancels 30 h ahead, records the Player, frees the slots, keeps the row (AC-03.8, TC-F03-09)', async () => {
    const id = await own('player1', '2026-11-03', '16:00', '18:00');
    const res = await cancel('player1', id);
    expect(res.status).toBe(200);
    expect((res.body as { booking: MyBookingView }).booking).toMatchObject({
      id,
      status: 'CANCELLED',
      totalPriceVnd: 80_000,
      onlineCancel: 'NONE',
    });
    expect(await statusOf(id)).toBe('CANCELLED');
    expect(await cancellationOf(id)).toEqual([
      {
        cancelled_by: ids.get('player1@example.com'),
        reason: 'PLAYER_ONLINE',
        cancelled_at: clock.now(),
      },
    ]);
    const grid = (await request(runtime.app).get('/api/v1/availability?date=2026-11-03'))
      .body as AvailabilityView;
    const row = grid.courts.find((c) => c.id === court.get('Sân 01'));
    const slots = row?.slots.filter((s) => s.start >= '16:00' && s.start < '18:00');
    expect(slots?.map((s) => s.status)).toEqual([
      'AVAILABLE',
      'AVAILABLE',
      'AVAILABLE',
      'AVAILABLE',
    ]);
    expect((await get(`/me/bookings/${id}`, 'player1')).body).toMatchObject({
      booking: { status: 'CANCELLED' },
    });
  });

  it('S10-4 exactly 6 h is allowed, 5 h 59 min is not (AC-05.8, AC-05.9)', async () => {
    const id = await own('player1', '2026-11-02', '18:00', '19:00');
    clock.set('2026-11-02T05:01:00Z'); // 12:01
    expect((await listOf('player1')).upcoming[0]?.onlineCancel).toBe('CONTACT_VENUE');
    const late = await cancel('player1', id);
    expect(late.status).toBe(400);
    expect(errorOf(late)).toMatchObject({
      code: 'RULE_VIOLATION',
      message: 'Đã quá hạn hủy trực tuyến, vui lòng liên hệ sân',
    });
    expect(await statusOf(id)).toBe('BOOKED');
    clock.set('2026-11-02T05:00:00Z'); // 12:00
    expect((await listOf('player1')).upcoming[0]?.onlineCancel).toBe('ALLOWED');
    expect((await cancel('player1', id)).status).toBe(200);
    expect(await statusOf(id)).toBe('CANCELLED');
  });

  it('S10-5 a started booking shows no button and the API returns 400 (AC-05.10, BR-10)', async () => {
    const id = await own('player1', '2026-11-02', '18:00', '19:00');
    for (const now of ['2026-11-02T11:00:00Z', '2026-11-02T11:20:00Z']) {
      clock.set(now);
      expect((await listOf('player1')).upcoming[0]?.onlineCancel).toBe('NONE');
      const res = await cancel('player1', id);
      expect(res.status).toBe(400);
      expect(errorOf(res).message).toBe(MSG.bookingStarted);
    }
    expect(await statusOf(id)).toBe('BOOKED');
  });

  it('S10-6 cancelling releases quota for a new 2 h booking (AC-05.12)', async () => {
    const big = await own('quota', '2026-11-09', '18:00', '20:00');
    for (let d = 3; d <= 10; d++) {
      await own(
        'quota',
        `2026-11-${String(d).padStart(2, '0')}`,
        '06:00',
        '07:00',
        'BOOKED',
        'Sân 03',
      );
    }
    expect((await listOf('quota')).quota).toEqual({ usedMinutes: 600, quotaMinutes: 600 });
    expect((await cancel('quota', big)).status).toBe(200);
    expect((await listOf('quota')).quota.usedMinutes).toBe(480);
    const req = {
      courtId: court.get('Sân 02'),
      date: '2026-11-10',
      startTime: '18:00',
      endTime: '20:00',
    };
    const q = await post('/bookings/quote', 'quota', req);
    expect(q.status).toBe(200);
    const created = await post('/bookings', 'quota', {
      ...req,
      expectedPriceVnd: (q.body as { quote: QuoteView }).quote.totalPriceVnd,
    });
    expect(created.status).toBe(201);
  });

  it('S10-7 M = 12 h: 10 h away rejected, exactly 12 h accepted (AC-06.10)', async () => {
    await pool.query('UPDATE booking_settings SET cancellation_deadline_min = 720');
    const near = await own('player1', '2026-11-02', '20:00', '21:00');
    const exact = await own('player1', '2026-11-02', '22:00', '23:00');
    const rejected = await cancel('player1', near);
    expect(rejected.status).toBe(400);
    expect(errorOf(rejected).message).toBe('Đã quá hạn hủy trực tuyến, vui lòng liên hệ sân');
    expect(await statusOf(near)).toBe('BOOKED');
    expect((await cancel('player1', exact)).status).toBe(200);
    expect(await statusOf(exact)).toBe('CANCELLED');
  });

  it('S10-9 terminal and Checked-in bookings cannot be cancelled (UC-11 A4, BR-25)', async () => {
    for (const status of ['CANCELLED', 'COMPLETED', 'NO_SHOW']) {
      const id = await own('player1', '2026-11-01', '18:00', '19:00', status, 'Sân 02');
      const res = await cancel('player1', id);
      expect(res.status).toBe(400);
      expect(errorOf(res)).toEqual({ code: 'INVALID_TRANSITION', message: MSG.bookingFinished });
      expect(await statusOf(id)).toBe(status);
      await pool.query('DELETE FROM bookings WHERE booking_id = $1', [id]);
    }
    const checkedIn = await own('player1', '2026-11-03', '18:00', '19:00', 'CHECKED_IN');
    const res = await cancel('player1', checkedIn);
    expect(res.status).toBe(400);
    expect(errorOf(res).message).toBe(MSG.transitionNotAllowed);
    expect(await statusOf(checkedIn)).toBe('CHECKED_IN');
  });

  it('two simultaneous cancels of one booking: one succeeds, one record (UC-11 step 5)', async () => {
    const id = await own('player1', '2026-11-03', '16:00', '18:00');
    const results = await Promise.all([cancel('player1', id), cancel('player1', id)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
    expect(await cancellationOf(id)).toHaveLength(1);
  });
});

describe('S10-11 access control', () => {
  it('Guest → 401; Staff and Admin → 403', async () => {
    const id = await own('player1', '2026-11-03', '16:00', '18:00');
    expect((await get('/me/bookings', null)).status).toBe(401);
    expect((await post(`/me/bookings/${id}/cancel`, null)).status).toBe(401);
    for (const who of ['staff01', 'admin']) {
      expect((await get('/me/bookings', who)).status).toBe(403);
      expect((await get(`/me/bookings/${id}`, who)).status).toBe(403);
      expect((await cancel(who, id)).status).toBe(403);
    }
    expect(await statusOf(id)).toBe('BOOKED');
  });
});
