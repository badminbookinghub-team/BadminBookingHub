/** Spec 04 S04-1 … S04-13, S04-15 over HTTP with PostgreSQL 16 and an injected clock (PA4 §2.5). */
import { Router } from 'express';
import type pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ErrorBody } from '../../src/adapters/http/error-mapper.js';
import { requireAuth, requireRole } from '../../src/adapters/http/auth-middleware.js';
import { seedAccounts, SEED_ACCOUNTS } from '../../src/adapters/pg/seed.js';
import { BcryptPasswordHasher } from '../../src/adapters/system/bcrypt-password-hasher.js';
import { createApp } from '../../src/app.js';
import { buildRuntime, type Runtime } from '../../src/composition-root.js';
import { loadConfig } from '../../src/config.js';
import type { PasswordHasher } from '../../src/ports/password-hasher.js';
import { FakeClock } from '../support/fakes.js';
import { createTestPool, freshMigratedDatabase, testDatabaseUrl } from './support/db.js';

const ORIGIN = 'http://localhost:5173';
const START = '2026-11-02T03:00:00Z'; // Monday 02/11/2026 10:00 venue time (TC-F01-09)

/** Real bcrypt, but the seed password is hashed once to keep the suite fast. */
class OnceHasher implements PasswordHasher {
  private readonly inner = new BcryptPasswordHasher(10);
  private cached: Promise<string> | null = null;
  hash(plain: string): Promise<string> {
    this.cached ??= this.inner.hash(plain);
    return this.cached;
  }
  verify(plain: string, hash: string): Promise<boolean> {
    return this.inner.verify(plain, hash);
  }
}

let pool: pg.Pool;
let runtime: Runtime;
const clock = new FakeClock(START);

beforeAll(async () => {
  pool = createTestPool();
  await freshMigratedDatabase(pool);
  await seedAccounts(pool, new OnceHasher(), new Date(START));
  runtime = buildRuntime(
    loadConfig({ DATABASE_URL: testDatabaseUrl(), APP_ORIGIN: ORIGIN, BCRYPT_COST: '12' }),
    { clock },
  );
});

afterAll(async () => {
  await runtime.close();
  await pool.end();
});

beforeEach(() => {
  clock.set(START);
});

const post = (path: string, body: object) =>
  request(runtime.app).post(`/api/v1${path}`).set('Origin', ORIGIN).send(body);

/** Typed error body of a failed response. */
const errorOf = (res: request.Response | undefined) => (res?.body as ErrorBody).error;

const login = (email: string, password = 'abc12345') => post('/auth/login', { email, password });

const cookieOf = (res: request.Response): string => {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  const c = raw?.find((v) => v.startsWith('bbh_sid='));
  if (c === undefined) throw new Error('no session cookie');
  return c.split(';')[0] ?? '';
};

const userRow = async (email: string) =>
  (
    await pool.query<{
      role: string;
      email: string;
      full_name: string;
      phone_number: string;
      consent_at: Date | null;
      password_hash: string;
      locked_until: Date | null;
    }>('SELECT * FROM users WHERE email = $1', [email])
  ).rows;

const registration = {
  fullName: 'Nguyễn Văn A',
  phone: '0901234567',
  email: 'user@example.com',
  password: 'abc12345',
  consent: true,
};

describe('S04-15 seed (PA4 Table 2.5-B)', () => {
  it('created every test account once and is idempotent', async () => {
    const again = await seedAccounts(pool, new OnceHasher(), new Date(START));
    expect(again.inserted).toBe(0);
    const { rows } = await pool.query<{ role: string; n: string }>(
      'SELECT role, count(*) AS n FROM users GROUP BY role ORDER BY role',
    );
    expect(rows).toEqual([
      { role: 'ADMIN', n: '1' },
      { role: 'PLAYER', n: '24' },
      { role: 'STAFF', n: '1' },
    ]);
    expect(SEED_ACCOUNTS).toHaveLength(26);
    expect(await userRow('user@example.com')).toHaveLength(0);
  });
});

describe('register (UC-01)', () => {
  it('S04-1 creates a Player with consent and a cost-12 bcrypt hash; no session (AC-01.1, TC-F01-01 step 7)', async () => {
    const res = await post('/auth/register', registration);
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      user: {
        id: expect.any(String) as string,
        fullName: 'Nguyễn Văn A',
        phone: '0901234567',
        email: 'user@example.com',
        role: 'PLAYER',
      },
    });
    expect(res.headers['set-cookie']).toBeUndefined();
    const rows = await userRow('user@example.com');
    expect(rows).toHaveLength(1);
    const row = rows[0];
    expect(row?.role).toBe('PLAYER');
    expect(row?.full_name).toBe('Nguyễn Văn A');
    expect(row?.phone_number).toBe('0901234567');
    expect(row?.consent_at).toEqual(new Date(START));
    expect(row?.password_hash).toHaveLength(60);
    expect(row?.password_hash.startsWith('$2b$12$')).toBe(true);
    expect(row?.password_hash).not.toBe('abc12345');
    expect((await login(' User@Example.com ')).status).toBe(200);
  });

  it('S04-2 refuses registration without consent (AC-01.2)', async () => {
    const res = await post('/auth/register', {
      ...registration,
      email: 'noconsent@example.com',
      consent: false,
    });
    expect(res.status).toBe(400);
    expect(errorOf(res).fields).toEqual({
      consent: 'Bạn cần đồng ý với chính sách dữ liệu cá nhân',
    });
    expect(await userRow('noconsent@example.com')).toHaveLength(0);
  });

  it.each(['abcdefgh', 'abc1234', '12345678'])(
    'S04-3 refuses password %s (AC-01.3, AC-01.4)',
    async (password) => {
      const res = await post('/auth/register', {
        ...registration,
        email: 'pw@example.com',
        password,
      });
      expect(res.status).toBe(400);
      expect(errorOf(res).fields).toEqual({
        password: 'Mật khẩu phải có ít nhất 8 ký tự, gồm cả chữ và số',
      });
      expect(await userRow('pw@example.com')).toHaveLength(0);
    },
  );

  it('S04-4 refuses a registered email in any case (AC-01.5, BR-38)', async () => {
    const res = await post('/auth/register', { ...registration, email: ' EXISTING@example.com ' });
    expect(res.status).toBe(400);
    expect(errorOf(res).fields).toEqual({ email: 'Email này đã được đăng ký' });
  });

  it('S04-4 two concurrent registrations with one email create exactly one account (UC-01 A3)', async () => {
    const body = { ...registration, email: 'race@example.com' };
    const results = await Promise.all([post('/auth/register', body), post('/auth/register', body)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 400]);
    const loser = results.find((r) => r.status === 400);
    expect(errorOf(loser).fields).toEqual({ email: 'Email này đã được đăng ký' });
    expect(await userRow('race@example.com')).toHaveLength(1);
  });

  it.each(['090123456', '1901234567'])(
    'S04-5 refuses phone %s and reports all fields (AC-01.10)',
    async (phone) => {
      const res = await post('/auth/register', { ...registration, email: '', phone });
      expect(res.status).toBe(400);
      expect(errorOf(res).fields).toEqual({
        phone: 'Số điện thoại phải gồm 10 chữ số, bắt đầu bằng 0',
        email: 'Vui lòng nhập email',
      });
    },
  );

  it('treats fields of the wrong type as missing (NFR-09)', async () => {
    const res = await post('/auth/register', {
      fullName: 5,
      phone: null,
      email: [],
      password: {},
      consent: 'yes',
    });
    expect(res.status).toBe(400);
    expect(Object.keys(errorOf(res).fields as object).sort()).toEqual([
      'consent',
      'email',
      'fullName',
      'password',
      'phone',
    ]);
  });
});

describe('login, me, logout (UC-02, UC-03)', () => {
  it('S04-6 sets an HttpOnly SameSite=Lax session cookie (AC-01.6, ADR-003)', async () => {
    const res = await login('player1@example.com');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      user: {
        id: expect.any(String) as string,
        fullName: 'Người Chơi Một',
        email: 'player1@example.com',
        phone: '0900000001',
        role: 'PLAYER',
      },
    });
    const raw = (res.headers['set-cookie'] as unknown as string[])[0] ?? '';
    expect(raw).toMatch(/^bbh_sid=[0-9a-f-]{36};/);
    expect(raw).toContain('HttpOnly');
    expect(raw).toContain('SameSite=Lax');
    expect(raw).toContain('Max-Age=86400');
    expect(raw).not.toContain('Secure');
  });

  it('S04-7 wrong password and unknown email get the same 401 and no cookie (AC-01.7)', async () => {
    for (const res of [
      await login('player2@example.com', 'wrongpass'),
      await login('nobody@example.com'),
    ]) {
      expect(res.status).toBe(401);
      expect(res.body).toEqual({
        error: { code: 'INVALID_CREDENTIALS', message: 'Email hoặc mật khẩu không đúng' },
      });
      expect(res.headers['set-cookie']).toBeUndefined();
    }
  });

  it('S04-8 empty fields → 400 with both messages (UC-02 A2)', async () => {
    const res = await post('/auth/login', { email: '', password: '' });
    expect(res.status).toBe(400);
    expect(errorOf(res).fields).toEqual({
      email: 'Vui lòng nhập email',
      password: 'Vui lòng nhập mật khẩu',
    });
  });

  it('S04-11 me works with the cookie and returns 401 after logout (AC-01.8, UC-03)', async () => {
    const cookie = cookieOf(await login('player2@example.com'));
    const me = await request(runtime.app).get('/api/v1/auth/me').set('Cookie', cookie);
    expect(me.status).toBe(200);
    expect((me.body as { user: { email: string } }).user.email).toBe('player2@example.com');

    const out = await request(runtime.app)
      .post('/api/v1/auth/logout')
      .set('Origin', ORIGIN)
      .set('Cookie', cookie);
    expect(out.status).toBe(204);
    expect((out.headers['set-cookie'] as unknown as string[])[0]).toMatch(/^bbh_sid=;/);
    const after = await request(runtime.app).get('/api/v1/auth/me').set('Cookie', cookie);
    expect(after.status).toBe(401);
    expect(errorOf(after).code).toBe('UNAUTHENTICATED');

    expect(
      (await request(runtime.app).post('/api/v1/auth/logout').set('Origin', ORIGIN)).status,
    ).toBe(204);
    const garbage = await request(runtime.app)
      .get('/api/v1/auth/me')
      .set('Cookie', 'bbh_sid=not-a-uuid');
    expect(garbage.status).toBe(401);
  });

  it('S04-12 a session expires exactly 24 h after login (NFR-16)', async () => {
    const cookie = cookieOf(await login('player3@example.com'));
    clock.set('2026-11-03T02:59:59Z');
    expect((await request(runtime.app).get('/api/v1/auth/me').set('Cookie', cookie)).status).toBe(
      200,
    );
    clock.set('2026-11-03T03:00:00Z');
    expect((await request(runtime.app).get('/api/v1/auth/me').set('Cookie', cookie)).status).toBe(
      401,
    );
  });
});

describe('S04-9 TC-F01-09 login lockout (NFR-04)', () => {
  const lockedUntil = async () => (await userRow('existing@example.com'))[0]?.locked_until ?? null;
  const failureCount = async () =>
    Number(
      (
        await pool.query<{ n: string }>(
          `SELECT count(*) AS n FROM login_attempts a JOIN users u USING (user_id) WHERE u.email = 'existing@example.com'`,
        )
      ).rows[0]?.n,
    );
  const reset = () =>
    pool.query(
      `DELETE FROM login_attempts WHERE user_id = (SELECT user_id FROM users WHERE email = 'existing@example.com');
       UPDATE users SET locked_until = NULL WHERE email = 'existing@example.com'`,
    );

  it('steps 1 – 6', async () => {
    await reset();
    for (let i = 0; i < 9; i++) {
      clock.set(`2026-11-02T03:0${String(i)}:00Z`);
      const res = await login('existing@example.com', 'wrongpass');
      expect(res.status).toBe(401);
      expect(errorOf(res).message).toBe('Email hoặc mật khẩu không đúng');
      expect(await lockedUntil()).toBeNull();
    }
    clock.set('2026-11-02T03:09:00Z');
    const tenth = await login('existing@example.com', 'wrongpass');
    expect(tenth.status).toBe(401);
    expect(await lockedUntil()).toEqual(new Date('2026-11-02T03:24:00Z'));

    clock.set('2026-11-02T03:09:30Z');
    const locked = await login('existing@example.com');
    expect(locked.status).toBe(429);
    expect(locked.body).toEqual({
      error: {
        code: 'LOGIN_LOCKED',
        message: 'Tài khoản tạm khóa đăng nhập 15 phút',
        lockedUntil: '2026-11-02T03:24:00.000Z',
      },
    });
    expect(locked.headers['set-cookie']).toBeUndefined();
    expect((await login('player1@example.com')).status).toBe(200);

    clock.set('2026-11-02T03:23:59Z');
    expect((await login('existing@example.com')).status).toBe(429);
    expect(await lockedUntil()).toEqual(new Date('2026-11-02T03:24:00Z'));

    clock.set('2026-11-02T03:24:00Z');
    expect((await login('existing@example.com')).status).toBe(200);
    expect(await lockedUntil()).toBeNull();
    expect((await login('existing@example.com', 'wrongpass')).status).toBe(401);
    expect(await failureCount()).toBe(1);
  });

  it('S04-10 step 7: rolling window', async () => {
    await reset();
    clock.set('2026-11-02T03:00:00Z');
    await login('existing@example.com', 'wrongpass');
    for (let s = 1; s <= 9; s++) {
      clock.set(`2026-11-02T03:15:0${String(s)}Z`);
      expect((await login('existing@example.com', 'wrongpass')).status).toBe(401);
    }
    expect(await lockedUntil()).toBeNull();
    clock.set('2026-11-02T03:15:10Z');
    await login('existing@example.com', 'wrongpass');
    expect(await lockedUntil()).toEqual(new Date('2026-11-02T03:30:10Z'));
    await reset();
  });

  it('counts concurrent failures exactly (row lock, D-20)', async () => {
    await reset();
    const results = await Promise.all(
      Array.from({ length: 10 }, () => login('existing@example.com', 'wrongpass')),
    );
    expect(results.every((r) => r.status === 401)).toBe(true);
    expect(await lockedUntil()).toEqual(new Date('2026-11-02T03:15:00Z'));
    await reset();
  });
});

describe('S04-13 RBAC middleware (FR-03, AC-01.9, AC-01.11, AC-06.9)', () => {
  const staffOnly = () => {
    const router = Router();
    router.get(
      '/probe/staff',
      requireAuth(runtime.auth),
      requireRole('STAFF', 'ADMIN'),
      (_req, res) => {
        res.json({ ok: true });
      },
    );
    return createApp({ appOrigin: ORIGIN, routers: [router] });
  };

  it('Player → 403, Staff and Admin → 200, Guest → 401', async () => {
    const app = staffOnly();
    const get = (cookie?: string) => {
      const r = request(app).get('/api/v1/probe/staff');
      return cookie === undefined ? r : r.set('Cookie', cookie);
    };
    const player = await get(cookieOf(await login('player1@example.com')));
    expect(player.status).toBe(403);
    expect(player.body).toEqual({
      error: { code: 'FORBIDDEN', message: 'Bạn không có quyền truy cập trang này' },
    });
    expect((await get(cookieOf(await login('staff01@example.com')))).status).toBe(200);
    expect((await get(cookieOf(await login('admin@example.com')))).status).toBe(200);
    expect((await get()).status).toBe(401);
  });

  it('applies a role change to the next request of an open session (AC-06.9)', async () => {
    const app = staffOnly();
    const cookie = cookieOf(await login('staff01@example.com'));
    expect((await request(app).get('/api/v1/probe/staff').set('Cookie', cookie)).status).toBe(200);
    await pool.query(`UPDATE users SET role = 'PLAYER' WHERE email = 'staff01@example.com'`);
    try {
      expect((await request(app).get('/api/v1/probe/staff').set('Cookie', cookie)).status).toBe(
        403,
      );
    } finally {
      await pool.query(`UPDATE users SET role = 'STAFF' WHERE email = 'staff01@example.com'`);
    }
  });
});
