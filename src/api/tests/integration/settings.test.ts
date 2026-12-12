/** Spec 05 S05-1 … S05-6 over HTTP with PostgreSQL 16. */
import type pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ErrorBody } from '../../src/adapters/http/error-mapper.js';
import { seedAccounts } from '../../src/adapters/pg/seed.js';
import { BcryptPasswordHasher } from '../../src/adapters/system/bcrypt-password-hasher.js';
import { buildRuntime, type Runtime } from '../../src/composition-root.js';
import { loadConfig } from '../../src/config.js';
import { FakeClock } from '../support/fakes.js';
import { createTestPool, freshMigratedDatabase, testDatabaseUrl } from './support/db.js';

const ORIGIN = 'http://localhost:5173';
const clock = new FakeClock('2026-11-02T03:00:00Z');
let pool: pg.Pool;
let runtime: Runtime;
const cookies: Record<string, string> = {};

const loginCookie = async (email: string): Promise<string> => {
  const res = await request(runtime.app)
    .post('/api/v1/auth/login')
    .set('Origin', ORIGIN)
    .send({ email, password: 'abc12345' });
  const raw = (res.headers['set-cookie'] as unknown as string[] | undefined)?.[0] ?? '';
  return raw.split(';')[0] ?? '';
};

beforeAll(async () => {
  pool = createTestPool();
  await freshMigratedDatabase(pool);
  await seedAccounts(pool, new BcryptPasswordHasher(10), clock.now());
  runtime = buildRuntime(
    loadConfig({ DATABASE_URL: testDatabaseUrl(), APP_ORIGIN: ORIGIN, BCRYPT_COST: '10' }),
    {
      clock,
    },
  );
  for (const who of ['admin', 'staff01', 'player1']) {
    cookies[who] = await loginCookie(`${who}@example.com`);
  }
});

afterAll(async () => {
  await runtime.close();
  await pool.end();
});

const get = (cookie?: string) => {
  const r = request(runtime.app).get('/api/v1/admin/settings');
  return cookie === undefined ? r : r.set('Cookie', cookie);
};
const put = (body: object, cookie?: string) => {
  const r = request(runtime.app).put('/api/v1/admin/settings').set('Origin', ORIGIN);
  return (cookie === undefined ? r : r.set('Cookie', cookie)).send(body);
};

describe('booking policy settings (UC-23)', () => {
  it('S05-1 the fresh database holds the default policy', async () => {
    const policy = await runtime.settings.currentPolicy();
    expect(policy.values()).toMatchObject({
      advanceWindowDays: 14,
      quotaMinutes: 600,
      cancellationDeadlineMinutes: 360,
      leadTimeMinutes: 30,
      minDurationMinutes: 60,
      slotMinutes: 30,
      checkInOpensBeforeMinutes: 15,
      checkInClosesAfterMinutes: 25,
    });
    expect(policy.peakStart.toString()).toBe('17:00');
    expect(policy.peakEnd.toString()).toBe('21:00');
    const res = await get(cookies.admin);
    expect(res.status).toBe(200);
    expect((res.body as { settings: object }).settings).toMatchObject({
      advanceWindowDays: 14,
      quotaMinutes: 600,
      cancellationDeadlineMinutes: 360,
    });
  });

  it('S05-5 only the Admin may read or change the policy (FR-03, UC-23 E2)', async () => {
    for (const who of ['staff01', 'player1']) {
      expect((await get(cookies[who])).status).toBe(403);
      expect(
        (
          await put(
            { advanceWindowDays: 1, quotaMinutes: 60, cancellationDeadlineMinutes: 0 },
            cookies[who],
          )
        ).status,
      ).toBe(403);
    }
    expect((await get()).status).toBe(401);
    expect(
      (await put({ advanceWindowDays: 1, quotaMinutes: 60, cancellationDeadlineMinutes: 0 }))
        .status,
    ).toBe(401);
    expect((await runtime.settings.currentPolicy()).advanceWindowDays).toBe(14);
  });

  it('S05-3/S05-4 rejects invalid values with field messages and saves nothing', async () => {
    const res = await put(
      { advanceWindowDays: 0, quotaMinutes: 61, cancellationDeadlineMinutes: -1 },
      cookies.admin,
    );
    expect(res.status).toBe(400);
    expect((res.body as ErrorBody).error.fields).toEqual({
      advanceWindowDays: 'Khoảng đặt trước phải là số ngày nguyên, ít nhất 1 ngày',
      quotaMinutes: 'Hạn mức phải từ 60 phút trở lên và là bội số của 30 phút',
      cancellationDeadlineMinutes: 'Thời hạn hủy phải là số phút nguyên, không âm',
    });
    const big = await put(
      { advanceWindowDays: 32_768, quotaMinutes: 600, cancellationDeadlineMinutes: 360 },
      cookies.admin,
    );
    expect(big.status).toBe(400);
    expect((await runtime.settings.currentPolicy()).values()).toMatchObject({
      advanceWindowDays: 14,
      quotaMinutes: 600,
      cancellationDeadlineMinutes: 360,
    });
  });

  it('S05-2 / S05-6 the AC-06.10 change is saved, applies at once and touches nothing else', async () => {
    const before = await pool.query('SELECT * FROM booking_settings');
    clock.set('2026-11-02T03:05:00Z');
    const res = await put(
      { advanceWindowDays: 7, quotaMinutes: 480, cancellationDeadlineMinutes: 720 },
      cookies.admin,
    );
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      settings: {
        advanceWindowDays: 7,
        quotaMinutes: 480,
        cancellationDeadlineMinutes: 720,
        updatedAt: '2026-11-02T03:05:00.000Z',
      },
    });
    const policy = await runtime.settings.currentPolicy();
    expect([
      policy.advanceWindowDays,
      policy.quotaMinutes,
      policy.cancellationDeadlineMinutes,
    ]).toEqual([7, 480, 720]);

    const after = await pool.query('SELECT * FROM booking_settings');
    /** The row without the three Admin values and updated_at. */
    const unchanged = (row: Record<string, unknown>) =>
      Object.fromEntries(
        Object.entries(row).filter(
          ([k]) =>
            ![
              'advance_window_days',
              'quota_minutes',
              'cancellation_deadline_min',
              'updated_at',
            ].includes(k),
        ),
      );
    expect(unchanged(after.rows[0] as Record<string, unknown>)).toEqual(
      unchanged(before.rows[0] as Record<string, unknown>),
    );
    expect((await get(cookies.admin)).body).toEqual(res.body);
  });
});
