/** Spec 13 S13-1 … S13-9 over HTTP with PostgreSQL 16. */
import type pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type {
  AccountView,
  DeletionRequestView,
} from '../../src/application/accounts/user-admin-service.js';
import type { ErrorBody } from '../../src/adapters/http/error-mapper.js';
import { seedAccounts, seedCourts } from '../../src/adapters/pg/seed.js';
import { BcryptPasswordHasher } from '../../src/adapters/system/bcrypt-password-hasher.js';
import { buildRuntime, type Runtime } from '../../src/composition-root.js';
import { loadConfig } from '../../src/config.js';
import { MSG } from '../../src/domain/messages.js';
import { FakeClock } from '../support/fakes.js';
import { createTestPool, freshMigratedDatabase, testDatabaseUrl } from './support/db.js';
import { insertOnlineBooking, range } from './support/fixtures.js';

const ORIGIN = 'http://localhost:5173';
const clock = new FakeClock('2026-11-02T03:00:00Z');
let pool: pg.Pool;
let runtime: Runtime;
const ids = new Map<string, string>();
let courtA = '';

const login = async (email: string, password = 'abc12345') =>
  request(runtime.app).post('/api/v1/auth/login').set('Origin', ORIGIN).send({ email, password });
const cookieOf = (res: request.Response): string =>
  ((res.headers['set-cookie'] as unknown as string[] | undefined)?.[0] ?? '').split(';')[0] ?? '';
const as = (cookie: string) => ({
  get: (path: string) => request(runtime.app).get(`/api/v1${path}`).set('Cookie', cookie),
  post: (path: string, body: object = {}) =>
    request(runtime.app)
      .post(`/api/v1${path}`)
      .set('Origin', ORIGIN)
      .set('Cookie', cookie)
      .send(body),
  patch: (path: string, body: object = {}) =>
    request(runtime.app)
      .patch(`/api/v1${path}`)
      .set('Origin', ORIGIN)
      .set('Cookie', cookie)
      .send(body),
});
const session = async (email: string) => as(cookieOf(await login(email)));
const errorOf = (res: request.Response) => (res.body as ErrorBody).error;
const userRow = async (email: string) =>
  (await pool.query('SELECT * FROM users WHERE email = $1', [email])).rows[0] as
    Record<string, unknown> | undefined;

beforeAll(async () => {
  pool = createTestPool();
  await freshMigratedDatabase(pool);
  runtime = buildRuntime(
    loadConfig({ DATABASE_URL: testDatabaseUrl(), APP_ORIGIN: ORIGIN, BCRYPT_COST: '10' }),
    { clock },
  );
});

afterAll(async () => {
  await runtime.close();
  await pool.end();
});

beforeEach(async () => {
  await pool.query(
    'TRUNCATE bookings, booking_cancellations, sessions, login_attempts, courts, users CASCADE',
  );
  await seedAccounts(pool, new BcryptPasswordHasher(10), clock.now());
  await seedCourts(pool, clock.now());
  ids.clear();
  for (const r of (
    await pool.query<{ email: string; user_id: string }>('SELECT email, user_id FROM users')
  ).rows) {
    ids.set(r.email, r.user_id);
  }
  courtA =
    (await pool.query<{ court_id: string }>(`SELECT court_id FROM courts WHERE name = 'Sân 01'`))
      .rows[0]?.court_id ?? '';
});

const newStaff = {
  fullName: 'Nhân Viên Mới',
  phone: '0912345678',
  email: 'newstaff@example.com',
  password: 'abc12345',
  role: 'STAFF',
};

describe('UC-22 accounts and roles (TC-F06-07)', () => {
  it('S13-1 creates a Staff account that can use the front desk but not Admin pages (AC-06.8)', async () => {
    const admin = await session('admin@example.com');
    const res = await admin.post('/admin/users', newStaff);
    expect(res.status).toBe(201);
    expect((res.body as { user: AccountView }).user).toMatchObject({
      email: 'newstaff@example.com',
      role: 'STAFF',
    });
    const list = (await admin.get('/admin/users')).body as { users: AccountView[] };
    expect(list.users.find((u) => u.email === 'newstaff@example.com')?.role).toBe('STAFF');
    expect(String((await userRow('newstaff@example.com'))?.password_hash)).toMatch(/^\$2b\$10\$/);
    expect((await userRow('newstaff@example.com'))?.consent_at).toBeNull();

    const staff = await session('newstaff@example.com');
    expect((await staff.get('/front-desk/schedule')).status).toBe(200);
    for (const path of [
      '/admin/users',
      '/admin/deletion-requests',
      '/admin/settings',
      '/admin/courts',
    ]) {
      expect((await staff.get(path)).status).toBe(403);
    }
    const player = await session('player1@example.com');
    expect((await player.get('/admin/users')).status).toBe(403);
    expect((await request(runtime.app).get('/api/v1/admin/users')).status).toBe(401);
  });

  it('S13-2 rejects invalid inputs and creates nothing (UC-22 A3 – A5, BR-37, BR-38)', async () => {
    const admin = await session('admin@example.com');
    const before = (await pool.query('SELECT 1 FROM users')).rowCount;
    const cases: [object, Record<string, string>][] = [
      [{ ...newStaff, role: 'PLAYER' }, { consent: MSG.accountConsentRequired }],
      [{ ...newStaff, email: 'Existing@Example.com ' }, { email: 'Email này đã được đăng ký' }],
      [{ ...newStaff, password: 'abc1234' }, { password: MSG.passwordPolicy }],
      [{ ...newStaff, role: undefined }, { role: MSG.roleRequired }],
    ];
    for (const [body, fields] of cases) {
      const res = await admin.post('/admin/users', body);
      expect(res.status).toBe(400);
      expect(errorOf(res).fields).toEqual(fields);
    }
    expect((await pool.query('SELECT 1 FROM users')).rowCount).toBe(before);
    const player = await admin.post('/admin/users', {
      ...newStaff,
      email: 'newplayer@example.com',
      role: 'PLAYER',
      consent: true,
    });
    expect(player.status).toBe(201);
    expect((await userRow('newplayer@example.com'))?.consent_at).toEqual(clock.now());
  });

  it('S13-3 a downgrade applies to the next request in the open session (AC-06.9)', async () => {
    const staff = await session('staff01@example.com');
    expect((await staff.get('/front-desk/schedule')).status).toBe(200);
    const admin = await session('admin@example.com');
    const res = await admin.patch(`/admin/users/${ids.get('staff01@example.com') ?? ''}/role`, {
      role: 'PLAYER',
    });
    expect(res.status).toBe(200);
    expect((await staff.get('/front-desk/schedule')).status).toBe(403);
  });

  it('S13-4 the last Admin cannot be demoted; with admin2 it can (AC-06.14)', async () => {
    const admin = await session('admin@example.com');
    const me = ids.get('admin@example.com') ?? '';
    const refused = await admin.patch(`/admin/users/${me}/role`, { role: 'STAFF' });
    expect(refused.status).toBe(400);
    expect(errorOf(refused)).toMatchObject({
      code: 'RULE_VIOLATION',
      message: 'Hệ thống phải còn ít nhất một tài khoản Admin',
    });
    expect((await userRow('admin@example.com'))?.role).toBe('ADMIN');
    const created = await admin.post('/admin/users', {
      ...newStaff,
      email: 'admin2@example.com',
      phone: '0912345679',
      role: 'ADMIN',
    });
    expect(created.status).toBe(201);
    expect((await admin.patch(`/admin/users/${me}/role`, { role: 'STAFF' })).status).toBe(200);
    const admin2 = await session('admin2@example.com');
    expect((await admin2.patch(`/admin/users/${me}/role`, { role: 'ADMIN' })).status).toBe(200);
    expect((await userRow('admin@example.com'))?.role).toBe('ADMIN');
    expect((await admin.patch('/admin/users/not-an-id/role', { role: 'STAFF' })).status).toBe(404);
  });

  it('S13-5 two Admins demoting each other at once leave one Admin (BR-39)', async () => {
    const admin = await session('admin@example.com');
    await admin.post('/admin/users', {
      ...newStaff,
      email: 'admin2@example.com',
      phone: '0912345679',
      role: 'ADMIN',
    });
    const admin2 = await session('admin2@example.com');
    const results = await Promise.all([
      admin.patch(`/admin/users/${(await userRow('admin2@example.com'))?.user_id as string}/role`, {
        role: 'STAFF',
      }),
      admin2.patch(`/admin/users/${ids.get('admin@example.com') ?? ''}/role`, { role: 'STAFF' }),
    ]);
    // Người thắng đổi được vai trò.  Người thua bị chặn ở một trong hai cửa, tuỳ
    // thứ tự hai transaction: luật Admin cuối cùng (400), hoặc cửa kiểm quyền nếu
    // chính nó đã bị hạ xuống STAFF trước đó (403).  Cả hai đều giữ đúng BR-39.
    const [winner, loser] = results.map((r) => r.status).sort();
    expect(winner).toBe(200);
    expect([400, 403]).toContain(loser);
    const { rows } = await pool.query(`SELECT 1 FROM users WHERE role = 'ADMIN'`);
    expect(rows).toHaveLength(1);
  });
});

describe('FR-04 account deletion (UC-24, UC-22 A2)', () => {
  it('S13-6 / S13-7 request, refusal with active bookings, approval and anonymisation', async () => {
    const pid = ids.get('player1@example.com') ?? '';
    const booked = await insertOnlineBooking(pool, {
      courtId: courtA,
      playerId: pid,
      range: range('2026-11-03', '18:00', '19:00'),
    });
    const past = await insertOnlineBooking(pool, {
      courtId: courtA,
      playerId: pid,
      range: range('2026-11-01', '18:00', '19:00'),
      status: 'COMPLETED',
    });
    const player = await session('player1@example.com');
    const refused = await player.post('/me/deletion-request');
    expect(refused.status).toBe(400);
    expect(errorOf(refused).message).toBe(
      'Bạn còn lịch đặt chưa hoàn thành nên chưa thể yêu cầu xóa tài khoản',
    );
    expect((await userRow('player1@example.com'))?.deletion_requested_at).toBeNull();

    expect((await player.post(`/me/bookings/${booked}/cancel`)).status).toBe(200);
    const ok = await player.post('/me/deletion-request');
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ deletionRequestedAt: clock.now().toISOString() });

    const admin = await session('admin@example.com');
    const list = (await admin.get('/admin/deletion-requests')).body as {
      requests: DeletionRequestView[];
    };
    expect(list.requests).toEqual([
      {
        userId: pid,
        fullName: 'Người Chơi Một',
        phone: '0900000001',
        email: 'player1@example.com',
        requestedAt: clock.now().toISOString(),
        activeBookings: 0,
      },
    ]);

    // A booking made after the request blocks the approval (A2.5, A6).
    const later = await insertOnlineBooking(pool, {
      courtId: courtA,
      playerId: pid,
      range: range('2026-11-04', '18:00', '19:00'),
    });
    const blocked = await admin.post(`/admin/deletion-requests/${pid}/approve`);
    expect(blocked.status).toBe(400);
    expect(errorOf(blocked).message).toBe(MSG.deletionApprovalRefused);
    expect((await userRow('player1@example.com'))?.deletion_requested_at).not.toBeNull();
    await pool.query(`UPDATE bookings SET status = 'COMPLETED' WHERE booking_id = $1`, [later]);

    const approved = await admin.post(`/admin/deletion-requests/${pid}/approve`);
    expect(approved.status).toBe(200);
    const row = (await pool.query('SELECT * FROM users WHERE user_id = $1', [pid]))
      .rows[0] as Record<string, unknown>;
    expect(row).toMatchObject({
      full_name: null,
      phone_number: null,
      email: null,
      deletion_requested_at: null,
      deleted_at: clock.now(),
    });
    expect((await player.get('/me/bookings')).status).toBe(401);
    expect((await login('player1@example.com')).status).toBe(401);
    const kept = await pool.query(
      'SELECT booking_id FROM bookings WHERE player_id = $1 ORDER BY booking_id',
      [pid],
    );
    expect(kept.rows.map((r: { booking_id: string }) => r.booking_id).sort()).toEqual(
      [booked, past, later].sort(),
    );
    expect(
      ((await admin.get('/admin/deletion-requests')).body as { requests: unknown[] }).requests,
    ).toEqual([]);
    const again = await request(runtime.app)
      .post('/api/v1/auth/register')
      .set('Origin', ORIGIN)
      .send({
        fullName: 'Người Mới',
        phone: '0900000001',
        email: 'player1@example.com',
        password: 'abc12345',
        consent: true,
      });
    expect(again.status).toBe(201);
  });

  it('S13-8 approve without a request or for an unknown user → 404; Staff cannot request', async () => {
    const admin = await session('admin@example.com');
    const pid = ids.get('player2@example.com') ?? '';
    expect((await admin.post(`/admin/deletion-requests/${pid}/approve`)).status).toBe(404);
    expect((await admin.post('/admin/deletion-requests/xyz/approve')).status).toBe(404);
    expect((await (await session('staff01@example.com')).post('/me/deletion-request')).status).toBe(
      403,
    );
    expect((await userRow('player2@example.com'))?.deleted_at).toBeNull();
  });
});

describe('S13-9 operator bootstrap (D-28)', () => {
  it('creates the first Admin only when none exists', async () => {
    const input = {
      fullName: 'Chủ Sân',
      phone: '0911111111',
      email: 'Owner@Example.com',
      password: 'abc12345',
    };
    await expect(runtime.userAdmin.bootstrapAdmin(input)).rejects.toThrow(MSG.adminExists);
    await pool.query(`UPDATE users SET role = 'STAFF' WHERE role = 'ADMIN'`);
    const admin = await runtime.userAdmin.bootstrapAdmin(input);
    expect(admin).toMatchObject({ email: 'owner@example.com', role: 'ADMIN' });
    expect((await login('owner@example.com')).status).toBe(200);
  });
});
