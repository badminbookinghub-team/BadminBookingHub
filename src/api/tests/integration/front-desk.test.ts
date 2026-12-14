/** Spec 11 S11-1 … S11-11 over HTTP with PostgreSQL 16 and an injected clock. */
import type pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { AvailabilityView } from '../../src/application/availability/availability-service.js';
import type { ScheduleView } from '../../src/application/booking/booking-query-service.js';
import type { ScheduleRowView } from '../../src/application/booking/booking-view.js';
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
const DAY = '2026-11-02';
const clock = new FakeClock('2026-11-02T03:00:00Z');
/** Sets the test clock to a local (UTC+7) time on 02/11/2026. */
const setLocal = (time: string) => clock.set(`${DAY}T${time}:00+07:00`);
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
const errorOf = (res: request.Response) => (res.body as ErrorBody).error;
const rowOf = (res: request.Response) => (res.body as { booking: ScheduleRowView }).booking;

const own = (who: string, from: string, to: string, status = 'BOOKED', c = 'Sân 01', date = DAY) =>
  insertOnlineBooking(pool, {
    courtId: court.get(c) ?? '',
    playerId: ids.get(`${who}@example.com`) ?? '',
    range: range(date, from, to),
    status,
  });
const statusOf = async (id: string) =>
  (await pool.query<{ status: string }>('SELECT status FROM bookings WHERE booking_id = $1', [id]))
    .rows[0]?.status;
const slotStatuses = async (c: string, from: string, to: string) => {
  const grid = (await request(runtime.app).get(`/api/v1/availability?date=${DAY}`))
    .body as AvailabilityView;
  return grid.courts
    .find((x) => x.id === court.get(c))
    ?.slots.filter((s) => s.start >= from && s.start < to)
    .map((s) => s.status);
};
const walkIn = (startTime: string, endTime: string, extra: object = {}, date = DAY) => ({
  courtId: court.get('Sân 01'),
  date,
  startTime,
  endTime,
  customer: { fullName: 'Khách Lẻ', phone: '0901234567', consent: true },
  ...extra,
});
const createWalkIn = async (who: string, body: ReturnType<typeof walkIn>) => {
  const q = await post('/front-desk/walk-ins/quote', who, body);
  if (q.status !== 200) return q;
  return post('/front-desk/walk-ins', who, {
    ...body,
    expectedPriceVnd: (q.body as { quote: QuoteView }).quote.totalPriceVnd,
  });
};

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
  for (const e of ['player1', 'player2', 'staff01', 'admin']) {
    cookies.set(e, await login(`${e}@example.com`));
  }
});

afterAll(async () => {
  await runtime.close();
  await pool.end();
});

beforeEach(async () => {
  setLocal('10:00');
  await pool.query('DELETE FROM bookings');
  await pool.query(
    `UPDATE booking_settings SET advance_window_days = 14, quota_minutes = 600,
                                 cancellation_deadline_min = 360`,
  );
  await pool.query(`UPDATE courts SET status = 'ACTIVE'`);
  await pool.query(`UPDATE courts SET open_time = '05:00', close_time = '23:00'
                     WHERE name IN ('Sân 01', 'Sân 02', 'Sân 03')`);
  await pool.query(
    `UPDATE price_lists SET hourly_rate_vnd = CASE price_band WHEN 'NORMAL' THEN 80000 ELSE 120000 END`,
  );
});

describe('UC-12 daily schedule', () => {
  it('S11-1 lists bookings with contact and the current court status (AC-07.1)', async () => {
    setLocal('18:30');
    const a = await own('player1', '18:00', '19:00', 'CHECKED_IN', 'Sân 01');
    const b = await own('player2', '19:00', '20:00', 'BOOKED', 'Sân 02');
    const w = await insertWalkInBooking(pool, {
      courtId: court.get('Sân 02') ?? '',
      range: range(DAY, '06:00', '07:00'),
      staffId: ids.get('staff01@example.com') ?? '',
    });
    const res = await get('/front-desk/schedule', 'staff01');
    expect(res.status).toBe(200);
    const view = res.body as ScheduleView;
    expect(view).toMatchObject({ date: DAY, isToday: true });
    const byName = new Map(view.courts.map((c) => [c.name, c]));
    expect(byName.get('Sân 01')?.currentStatus).toBe('IN_USE');
    expect(byName.get('Sân 02')?.currentStatus).toBe('FREE');
    expect(byName.get('Sân 03')).toMatchObject({ currentStatus: 'FREE', bookings: [] });
    expect(byName.get('Sân 01')?.bookings).toEqual([
      expect.objectContaining({
        id: a,
        customerName: 'Người Chơi Một',
        customerPhone: '0900000001',
        status: 'CHECKED_IN',
      }),
    ]);
    expect(byName.get('Sân 02')?.bookings.map((x) => [x.id, x.customerName, x.channel])).toEqual([
      [w, 'Khách lẻ', 'WALK_IN'],
      [b, 'Người Chơi Hai', 'ONLINE'],
    ]);
    const other = (await get('/front-desk/schedule?date=2026-11-03', 'staff01'))
      .body as ScheduleView;
    expect(other.isToday).toBe(false);
    expect(other.courts.every((c) => c.currentStatus === null && c.bookings.length === 0)).toBe(
      true,
    );
    const bad = await get('/front-desk/schedule?date=2026-13-40', 'staff01');
    expect(bad.status).toBe(400);
    expect(errorOf(bad).fields).toEqual({ date: MSG.dateInvalid });
  });
});

describe('UC-13 check-in and UC-14 No-show', () => {
  it.each([
    ['17:44', 400, 'Check-in chỉ mở từ 17:45 (trước 15 phút)', 'BOOKED'],
    ['17:45', 200, null, 'CHECKED_IN'],
    ['18:25', 200, null, 'CHECKED_IN'],
    ['18:26', 400, 'Đã hết thời gian check-in', 'BOOKED'],
  ])('S11-2 check-in at %s (AC-07.2, TC-F07-02)', async (time, status, message, after) => {
    const id = await own('player1', '18:00', '19:00');
    setLocal(time);
    const res = await post(`/front-desk/bookings/${id}/check-in`, 'staff01');
    expect(res.status).toBe(status);
    if (message !== null) expect(errorOf(res).message).toBe(message);
    else expect(rowOf(res)).toMatchObject({ id, status: 'CHECKED_IN' });
    expect(await statusOf(id)).toBe(after);
  });

  it('S11-3 No-show only after 18:25, releases 18:30 – 20:00, never automatic (AC-07.3/4/13)', async () => {
    const id = await own('player1', '18:00', '20:00');
    setLocal('18:40');
    await get('/front-desk/schedule', 'staff01');
    expect(await statusOf(id)).toBe('BOOKED'); // AC-07.4: nothing automatic
    setLocal('18:25');
    const early = await post(`/front-desk/bookings/${id}/no-show`, 'staff01');
    expect(early.status).toBe(400);
    expect(errorOf(early).message).toBe('Chỉ có thể đánh dấu vắng mặt sau 18:25');
    expect(await statusOf(id)).toBe('BOOKED');
    setLocal('18:26');
    const ok = await post(`/front-desk/bookings/${id}/no-show`, 'staff01');
    expect(ok.status).toBe(200);
    expect(rowOf(ok).status).toBe('NO_SHOW');
    expect(await slotStatuses('Sân 01', '18:30', '20:00')).toEqual([
      'AVAILABLE',
      'AVAILABLE',
      'AVAILABLE',
    ]);
    // The released time can be given to a walk-in (BR-31).
    expect((await createWalkIn('staff01', walkIn('18:30', '20:00'))).status).toBe(201);
  });
});

describe('UC-15 walk-in', () => {
  it('S11-4 Checked-in walk-in at 80 000; P1 quota unchanged (AC-07.5, TC-F07-04)', async () => {
    setLocal('14:15');
    for (let d = 3; d <= 12; d++) {
      await own(
        'player1',
        '06:00',
        '07:00',
        'BOOKED',
        'Sân 03',
        `2026-11-${String(d).padStart(2, '0')}`,
      );
    }
    const res = await createWalkIn('staff01', walkIn('14:30', '15:30'));
    expect(res.status).toBe(201);
    expect(rowOf(res)).toMatchObject({
      channel: 'WALK_IN',
      status: 'CHECKED_IN',
      totalPriceVnd: 80_000,
      customerPhone: '0901234567',
    });
    const { rows } = await pool.query<{
      channel: string;
      player_id: string | null;
      created_by: string;
      walk_in_consent_at: Date;
    }>(
      `SELECT channel, player_id, created_by, walk_in_consent_at FROM bookings WHERE booking_id = $1`,
      [rowOf(res).id],
    );
    expect(rows).toEqual([
      {
        channel: 'WALK_IN',
        player_id: null,
        created_by: ids.get('staff01@example.com'),
        walk_in_consent_at: clock.now(),
      },
    ]);
    const mine = await get('/me/bookings', 'player1');
    expect((mine.body as { quota: { usedMinutes: number } }).quota.usedMinutes).toBe(600);
    const online = await post('/bookings/quote', 'player1', {
      courtId: court.get('Sân 02'),
      date: '2026-11-03',
      startTime: '18:00',
      endTime: '19:00',
    });
    expect(online.status).toBe(400);
    expect(errorOf(online).message).toBe('Bạn đã đạt giới hạn 10 giờ đặt sân');
  });

  it('S11-5 no consent or another date → 400, nothing created (AC-07.6a, AC-07.6b)', async () => {
    setLocal('14:15');
    const noConsent = walkIn('14:30', '15:30', {
      customer: { fullName: 'Khách Lẻ', phone: '0901234567', consent: false },
    });
    for (const path of ['/front-desk/walk-ins/quote', '/front-desk/walk-ins']) {
      const res = await post(path, 'staff01', { ...noConsent, expectedPriceVnd: 80_000 });
      expect(res.status).toBe(400);
      expect(errorOf(res)).toMatchObject({
        message: 'Cần xác nhận khách hàng đã đồng ý với chính sách dữ liệu cá nhân',
        fields: { consent: 'Cần xác nhận khách hàng đã đồng ý với chính sách dữ liệu cá nhân' },
      });
    }
    const tomorrow = await post('/front-desk/walk-ins', 'staff01', {
      ...walkIn('10:00', '11:00', {}, '2026-11-03'),
      expectedPriceVnd: 80_000,
    });
    expect(tomorrow.status).toBe(400);
    expect(errorOf(tomorrow).message).toBe('Chỉ được tạo đặt sân tại quầy cho ngày hôm nay');
    expect((await pool.query('SELECT 1 FROM bookings')).rowCount).toBe(0);
  });

  it('S11-6 overlap with an online booking → 409 (AC-07.7)', async () => {
    await own('player1', '18:00', '19:00');
    const res = await post('/front-desk/walk-ins', 'staff01', {
      ...walkIn('18:30', '19:30'),
      expectedPriceVnd: 120_000,
    });
    expect(res.status).toBe(409);
    expect(errorOf(res)).toEqual({ code: 'SLOT_TAKEN', message: 'Khung giờ này không còn trống' });
  });

  it.each([
    ['10:00', '22:30', '23:30', 'Thời gian đặt nằm ngoài giờ mở cửa của sân'],
    ['10:00', '11:15', '12:15', 'Giờ bắt đầu phải là giờ chẵn hoặc giờ rưỡi'],
    ['10:00', '11:00', '11:30', 'Thời lượng tối thiểu 60 phút, theo bước 30 phút'],
    ['14:10', '14:00', '15:00', 'Giờ bắt đầu không được sớm hơn thời điểm hiện tại'],
  ])('S11-7 at %s %s–%s → %s (AC-07.12, AC-07.14)', async (now, from, to, message) => {
    setLocal(now);
    const res = await post('/front-desk/walk-ins/quote', 'staff01', walkIn(from, to));
    expect(res.status).toBe(400);
    expect(errorOf(res).message).toBe(message);
  });

  it('S11-7 at 14:10 a 14:30 start is accepted (AC-07.14)', async () => {
    setLocal('14:10');
    expect((await createWalkIn('admin', walkIn('14:30', '15:30'))).status).toBe(201);
  });
});

describe('UC-16 cancel on behalf of the Player', () => {
  it('S11-8 Staff with customer request; Admin with venue problem; reason required (AC-07.8, AC-07.11)', async () => {
    setLocal('15:00');
    const a = await own('player1', '18:00', '19:00');
    const b = await own('player2', '19:00', '20:00', 'BOOKED', 'Sân 02');
    const none = await post(`/front-desk/bookings/${a}/cancel`, 'admin', {});
    expect(none.status).toBe(400);
    expect(errorOf(none).fields).toEqual({ reason: 'Vui lòng chọn lý do hủy' });
    expect(await statusOf(a)).toBe('BOOKED');

    const byStaff = await post(`/front-desk/bookings/${a}/cancel`, 'staff01', {
      reason: 'CUSTOMER_REQUEST',
    });
    expect(byStaff.status).toBe(200);
    expect(rowOf(byStaff).status).toBe('CANCELLED');
    const byAdmin = await post(`/front-desk/bookings/${b}/cancel`, 'admin', {
      reason: 'VENUE_PROBLEM',
    });
    expect(byAdmin.status).toBe(200);
    const { rows } = await pool.query<{ booking_id: string; cancelled_by: string; reason: string }>(
      'SELECT booking_id, cancelled_by, reason FROM booking_cancellations ORDER BY reason',
    );
    expect(rows).toEqual([
      { booking_id: a, cancelled_by: ids.get('staff01@example.com'), reason: 'CUSTOMER_REQUEST' },
      { booking_id: b, cancelled_by: ids.get('admin@example.com'), reason: 'VENUE_PROBLEM' },
    ]);
    expect(await slotStatuses('Sân 01', '18:00', '19:00')).toEqual(['AVAILABLE', 'AVAILABLE']);
  });

  it('S11-9 cancelling at or after the start → 400 (AC-07.9)', async () => {
    const id = await own('player1', '18:00', '19:00');
    for (const time of ['18:00', '18:10']) {
      setLocal(time);
      const res = await post(`/front-desk/bookings/${id}/cancel`, 'admin', {
        reason: 'VENUE_PROBLEM',
      });
      expect(res.status).toBe(400);
      expect(errorOf(res).message).toBe(MSG.bookingStarted);
    }
    expect(await statusOf(id)).toBe('BOOKED');
  });
});

describe('S11-10 terminal statuses (AC-07.10b, TC-F07-10)', () => {
  it('rejects every command with the finished message; actions all false', async () => {
    setLocal('18:10');
    for (const status of ['COMPLETED', 'CANCELLED', 'NO_SHOW']) {
      await pool.query('DELETE FROM bookings');
      const id = await own('player1', '18:00', '19:00', status);
      for (const [path, payload] of [
        ['check-in', {}],
        ['no-show', {}],
        ['cancel', { reason: 'CUSTOMER_REQUEST' }],
      ] as const) {
        const res = await post(`/front-desk/bookings/${id}/${path}`, 'staff01', payload);
        expect(res.status).toBe(400);
        expect(errorOf(res)).toEqual({
          code: 'INVALID_TRANSITION',
          message: 'Đặt sân đã kết thúc, không thể thay đổi trạng thái',
        });
      }
      expect(await statusOf(id)).toBe(status);
      const view = (await get('/front-desk/schedule', 'staff01')).body as ScheduleView;
      expect(view.courts.flatMap((c) => c.bookings).map((b) => b.actions)).toEqual([
        { checkIn: false, noShow: false, cancel: false },
      ]);
    }
    await pool.query('DELETE FROM bookings');
    setLocal('17:00');
    const checkedIn = await own('player1', '18:00', '19:00', 'CHECKED_IN');
    const res = await post(`/front-desk/bookings/${checkedIn}/cancel`, 'staff01', {
      reason: 'CUSTOMER_REQUEST',
    });
    expect(res.status).toBe(400);
    expect(errorOf(res).message).toBe(MSG.transitionNotAllowed);
    expect(await statusOf(checkedIn)).toBe('CHECKED_IN');
    expect((await post(`/front-desk/bookings/not-an-id/check-in`, 'staff01')).status).toBe(404);
  });
});

describe('S11-11 access (TC-F07-11)', () => {
  it('Staff and Admin run all five operations', async () => {
    for (const who of ['staff01', 'admin']) {
      await pool.query('DELETE FROM bookings');
      setLocal('10:00');
      expect((await get('/front-desk/schedule', who)).status).toBe(200);
      const a = await own('player1', '12:00', '13:00');
      const b = await own('player2', '12:00', '13:00', 'BOOKED', 'Sân 02');
      const c = await own('player1', '15:00', '16:00', 'BOOKED', 'Sân 03');
      expect(
        (await post(`/front-desk/bookings/${c}/cancel`, who, { reason: 'CUSTOMER_REQUEST' }))
          .status,
      ).toBe(200);
      setLocal('12:00');
      expect((await post(`/front-desk/bookings/${a}/check-in`, who)).status).toBe(200);
      setLocal('12:26');
      expect((await post(`/front-desk/bookings/${b}/no-show`, who)).status).toBe(200);
      expect((await createWalkIn(who, walkIn('13:00', '14:00'))).status).toBe(201);
    }
  });

  it('Player → 403 and nothing changes; Guest → 401', async () => {
    setLocal('12:00');
    const id = await own('player2', '12:00', '13:00');
    const calls = [
      () => get('/front-desk/schedule', 'player1'),
      () => post(`/front-desk/bookings/${id}/check-in`, 'player1'),
      () => post(`/front-desk/bookings/${id}/no-show`, 'player1'),
      () => post(`/front-desk/bookings/${id}/cancel`, 'player1', { reason: 'CUSTOMER_REQUEST' }),
      () => post('/front-desk/walk-ins/quote', 'player1', walkIn('13:00', '14:00')),
      () =>
        post('/front-desk/walk-ins', 'player1', {
          ...walkIn('13:00', '14:00'),
          expectedPriceVnd: 80_000,
        }),
    ];
    for (const call of calls) {
      const res = await call();
      expect(res.status).toBe(403);
      expect(JSON.stringify(res.body)).not.toMatch(/Người Chơi|0900000/);
    }
    expect((await get('/front-desk/schedule', null)).status).toBe(401);
    expect(await statusOf(id)).toBe('BOOKED');
    expect((await pool.query('SELECT 1 FROM bookings')).rowCount).toBe(1);
  });
});
