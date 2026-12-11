/** Spec 06 S06-1 … S06-9 over HTTP with PostgreSQL 16 (TC-F02-01, TC-F06-03, DT-5). */
import type pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ErrorBody } from '../../src/adapters/http/error-mapper.js';
import { seedAccounts, seedCourts } from '../../src/adapters/pg/seed.js';
import { BcryptPasswordHasher } from '../../src/adapters/system/bcrypt-password-hasher.js';
import { buildRuntime, type Runtime } from '../../src/composition-root.js';
import { loadConfig } from '../../src/config.js';
import { FakeClock } from '../support/fakes.js';
import { createTestPool, freshMigratedDatabase, testDatabaseUrl } from './support/db.js';
import { insertOnlineBooking, insertWalkInBooking, range } from './support/fixtures.js';

const ORIGIN = 'http://localhost:5173';
const START = '2026-11-02T03:00:00Z'; // Monday 02/11/2026 10:00 venue time
const clock = new FakeClock(START);
let pool: pg.Pool;
let runtime: Runtime;
const cookies: Record<string, string> = {};

interface CourtJson {
  id: string;
  name: string;
  location: string;
  capacity: number;
  surfaceType: string;
  openTime: string;
  closeTime: string;
  status?: string;
}

const login = async (email: string): Promise<string> => {
  const res = await request(runtime.app)
    .post('/api/v1/auth/login')
    .set('Origin', ORIGIN)
    .send({ email, password: 'abc12345' });
  return (
    ((res.headers['set-cookie'] as unknown as string[] | undefined)?.[0] ?? '').split(';')[0] ?? ''
  );
};

const idOf = async (email: string): Promise<string> =>
  (await pool.query<{ user_id: string }>('SELECT user_id FROM users WHERE email = $1', [email]))
    .rows[0]?.user_id ?? '';

const courtId = async (name: string): Promise<string> =>
  (await pool.query<{ court_id: string }>('SELECT court_id FROM courts WHERE name = $1', [name]))
    .rows[0]?.court_id ?? '';

const catalog = async (cookie?: string): Promise<CourtJson[]> => {
  const r = request(runtime.app).get('/api/v1/courts');
  const res = await (cookie === undefined ? r : r.set('Cookie', cookie));
  expect(res.status).toBe(200);
  return (res.body as { courts: CourtJson[] }).courts;
};

const admin = (method: 'get' | 'post' | 'patch' | 'put', path: string, cookie = cookies.admin) => {
  const r = request(runtime.app)[method](`/api/v1/admin/courts${path}`).set('Origin', ORIGIN);
  return cookie === undefined ? r : r.set('Cookie', cookie);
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
  for (const who of ['admin', 'staff01', 'player1'])
    cookies[who] = await login(`${who}@example.com`);
});

afterAll(async () => {
  await runtime.close();
  await pool.end();
});

beforeEach(async () => {
  clock.set(START);
  await pool.query('DELETE FROM bookings');
  await pool.query(`UPDATE courts SET status = 'ACTIVE', open_time = '05:00', close_time = '23:00'
                     WHERE name IN ('Sân 01', 'Sân 02', 'Sân 03')`);
});

describe('S06-1 catalog (AC-02.1, TC-F02-01)', () => {
  it('lists exactly the three active courts with every field, for Guest and Player alike', async () => {
    const guest = await catalog();
    expect(guest.map((c) => c.name)).toEqual(['Sân 01', 'Sân 02', 'Sân 03']);
    expect(guest[2]).toEqual({
      id: expect.any(String) as string,
      name: 'Sân 03',
      location: 'Khu A',
      capacity: 4,
      surfaceType: 'Gỗ thảm',
      openTime: '05:00',
      closeTime: '23:00',
      rates: { normal: 80_000, peak: 120_000, weekend: 120_000 },
    });
    expect(JSON.stringify(guest)).not.toContain('Sân Bảo Trì');
    expect(await catalog(cookies.player1)).toEqual(guest);
  });
});

describe('UC-17 create and update (AC-06.1, AC-06.2)', () => {
  it('S06-2/S06-3 creates Sân 04 as Active and updates its surface', async () => {
    const created = await admin('post', '').send({
      name: 'Sân 04',
      location: 'Khu B',
      capacity: 4,
      surfaceType: 'Thảm PVC',
    });
    expect(created.status).toBe(201);
    const court = (created.body as { court: CourtJson }).court;
    expect(court).toMatchObject({
      name: 'Sân 04',
      status: 'ACTIVE',
      openTime: '05:00',
      closeTime: '23:00',
    });
    expect((await catalog()).find((c) => c.name === 'Sân 04')).toMatchObject({
      location: 'Khu B',
      capacity: 4,
    });

    const patched = await admin('patch', `/${court.id}`).send({ surfaceType: 'Gỗ thảm' });
    expect(patched.status).toBe(200);
    expect((await catalog()).find((c) => c.name === 'Sân 04')).toMatchObject({
      surfaceType: 'Gỗ thảm',
      location: 'Khu B',
      capacity: 4,
    });
    const all = (await admin('get', '')).body as { courts: CourtJson[] };
    expect(all.courts.map((c) => [c.name, c.status])).toContainEqual(['Sân Bảo Trì', 'INACTIVE']);
  });

  it('S06-4 rejects invalid data and a duplicate name; nothing is saved', async () => {
    const before = await pool.query('SELECT count(*) FROM courts');
    const bad = await admin('post', '').send({
      name: '',
      location: ' ',
      capacity: '4',
      surfaceType: 'x'.repeat(81),
    });
    expect(bad.status).toBe(400);
    expect((bad.body as ErrorBody).error.fields).toEqual({
      name: 'Vui lòng nhập tên sân',
      location: 'Vui lòng nhập vị trí',
      capacity: 'Sức chứa phải là số nguyên lớn hơn 0',
      surfaceType: 'Mặt sân tối đa 80 ký tự',
    });
    const dup = await admin('post', '').send({
      name: 'Sân 01',
      location: 'Khu A',
      capacity: 4,
      surfaceType: 'Thảm PVC',
    });
    expect((dup.body as ErrorBody).error.fields).toEqual({ name: 'Tên sân đã tồn tại' });
    const rename = await admin('patch', `/${await courtId('Sân 02')}`).send({ name: 'Sân 01' });
    expect((rename.body as ErrorBody).error.fields).toEqual({ name: 'Tên sân đã tồn tại' });
    expect((await pool.query('SELECT count(*) FROM courts')).rows).toEqual(before.rows);
  });
});

describe('S06-5 opening hours (AC-06.3, UC-18)', () => {
  it('lists and keeps a booking outside the new hours', async () => {
    const a = await courtId('Sân 01');
    const booking = await insertOnlineBooking(pool, {
      courtId: a,
      playerId: await idOf('player1@example.com'),
      range: range('2026-11-12', '21:00', '22:00'),
    });
    const impact = await admin('get', `/${a}/opening-hours/impact?openTime=05:00&closeTime=21:00`);
    expect(impact.status).toBe(200);
    expect(impact.body).toEqual({
      bookings: [
        {
          bookingId: booking,
          date: '2026-11-12',
          startTime: '21:00',
          endTime: '22:00',
          customerName: 'Người Chơi Một',
          status: 'BOOKED',
        },
      ],
    });
    const saved = await admin('put', `/${a}/opening-hours`).send({
      openTime: '05:00',
      closeTime: '21:00',
    });
    expect(saved.status).toBe(200);
    expect((saved.body as { court: CourtJson }).court).toMatchObject({
      openTime: '05:00',
      closeTime: '21:00',
    });
    expect((saved.body as { keptBookings: unknown[] }).keptBookings).toHaveLength(1);
    const { rows } = await pool.query<{ status: string }>(
      'SELECT status FROM bookings WHERE booking_id = $1',
      [booking],
    );
    expect(rows[0]?.status).toBe('BOOKED');
    expect((await catalog()).find((c) => c.name === 'Sân 01')?.closeTime).toBe('21:00');
  });

  it('rejects close ≤ open and changes nothing', async () => {
    const a = await courtId('Sân 01');
    const res = await admin('put', `/${a}/opening-hours`).send({
      openTime: '21:00',
      closeTime: '20:30',
    });
    expect(res.status).toBe(400);
    expect((res.body as ErrorBody).error.fields).toEqual({
      closeTime: 'Giờ đóng cửa phải sau giờ mở cửa',
    });
    expect((await catalog()).find((c) => c.name === 'Sân 01')?.closeTime).toBe('23:00');
  });
});

describe('UC-19 deactivate / activate (DT-5)', () => {
  it('S06-6 R3 variant 1: a future Booked booking blocks (AC-06.4, TC-F06-03)', async () => {
    const b = await courtId('Sân 02');
    await insertOnlineBooking(pool, {
      courtId: b,
      playerId: await idOf('player1@example.com'),
      range: range('2026-11-09', '18:00', '19:00'),
    });
    const res = await admin('post', `/${b}/deactivate`);
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: {
        code: 'COURT_HAS_ACTIVE_BOOKINGS',
        message: 'Không thể ngừng hoạt động sân còn lịch đặt',
        bookings: [
          {
            bookingId: expect.any(String) as string,
            date: '2026-11-09',
            startTime: '18:00',
            endTime: '19:00',
            customerName: 'Người Chơi Một',
            status: 'BOOKED',
          },
        ],
      },
    });
    expect((await catalog()).map((c) => c.name)).toContain('Sân 02');
  });

  it('S06-6 R3 variant 2: a started Checked-in walk-in that has not ended blocks', async () => {
    const b = await courtId('Sân 02');
    await insertWalkInBooking(pool, {
      courtId: b,
      staffId: await idOf('staff01@example.com'),
      range: range('2026-11-02', '09:30', '10:30'),
    });
    const res = await admin('post', `/${b}/deactivate`);
    expect(res.status).toBe(409);
    expect((res.body as ErrorBody).error.bookings).toMatchObject([
      { startTime: '09:30', endTime: '10:30', customerName: 'Khách lẻ', status: 'CHECKED_IN' },
    ]);
  });

  it('S06-7 R2: ended or terminal bookings do not block; the court leaves the catalog (AC-06.5, AC-06.12)', async () => {
    const c = await courtId('Sân 03');
    const player = await idOf('player1@example.com');
    await insertOnlineBooking(pool, {
      courtId: c,
      playerId: player,
      range: range('2026-11-09', '18:00', '19:00'),
      status: 'CANCELLED',
    });
    await insertOnlineBooking(pool, {
      courtId: c,
      playerId: player,
      range: range('2026-11-01', '18:00', '19:00'),
      status: 'COMPLETED',
    });
    // Ends exactly now (10:00): end_time > now is false, so it does not block (BR-14).
    await insertOnlineBooking(pool, {
      courtId: c,
      playerId: player,
      range: range('2026-11-02', '09:00', '10:00'),
      status: 'CHECKED_IN',
    });
    const res = await admin('post', `/${c}/deactivate`);
    expect(res.status).toBe(200);
    expect((res.body as { court: CourtJson }).court.status).toBe('INACTIVE');
    expect((await catalog()).map((x) => x.name)).not.toContain('Sân 03');

    const again = await admin('post', `/${c}/activate`);
    expect(again.status).toBe(200);
    expect((await catalog()).find((x) => x.name === 'Sân 03')).toMatchObject({
      surfaceType: 'Gỗ thảm',
      openTime: '05:00',
    });
  });

  it('S06-8 R1: activating Sân Bảo Trì brings it back with its saved data (AC-06.13)', async () => {
    const m = await courtId('Sân Bảo Trì');
    expect((await admin('post', `/${m}/activate`)).status).toBe(200);
    expect((await catalog()).find((x) => x.name === 'Sân Bảo Trì')).toMatchObject({
      location: 'Khu B',
      capacity: 4,
    });
    await pool.query(`UPDATE courts SET status = 'INACTIVE' WHERE court_id = $1`, [m]);
  });
});

describe('S06-9 access and ids', () => {
  it('denies Staff and Player, requires a session, 404 for unknown ids', async () => {
    for (const who of ['staff01', 'player1']) {
      expect((await admin('get', '', cookies[who])).status).toBe(403);
      expect((await admin('post', '', cookies[who]).send({})).status).toBe(403);
    }
    expect((await request(runtime.app).get('/api/v1/admin/courts')).status).toBe(401);
    expect(
      (await admin('patch', '/00000000-0000-4000-8000-000000000000').send({ capacity: 6 })).status,
    ).toBe(404);
    expect((await admin('post', '/not-a-uuid/deactivate')).status).toBe(404);
  });
});
