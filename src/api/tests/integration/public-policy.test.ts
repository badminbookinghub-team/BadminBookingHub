/** Spec 15 §1 (D-30): the public booking-policy endpoint and the caller's phone on /auth/me. */
import type pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedAccounts } from '../../src/adapters/pg/seed.js';
import { BcryptPasswordHasher } from '../../src/adapters/system/bcrypt-password-hasher.js';
import { buildRuntime, type Runtime } from '../../src/composition-root.js';
import { loadConfig } from '../../src/config.js';
import { FakeClock } from '../support/fakes.js';
import { createTestPool, freshMigratedDatabase, testDatabaseUrl } from './support/db.js';

const ORIGIN = 'http://localhost:5173';
const clock = new FakeClock('2026-11-02T17:30:00Z'); // Tue 03/11 00:30 venue time
let pool: pg.Pool;
let runtime: Runtime;

beforeAll(async () => {
  pool = createTestPool();
  await freshMigratedDatabase(pool);
  await seedAccounts(pool, new BcryptPasswordHasher(10), clock.now());
  runtime = buildRuntime(
    loadConfig({ DATABASE_URL: testDatabaseUrl(), APP_ORIGIN: ORIGIN, BCRYPT_COST: '10' }),
    { clock },
  );
});

afterAll(async () => {
  await runtime.close();
  await pool.end();
});

describe('GET /booking-policy (D-30)', () => {
  it('is public, uncached, in venue time and follows Admin changes (BR-13)', async () => {
    const res = await request(runtime.app).get('/api/v1/booking-policy');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toEqual({
      policy: {
        now: '2026-11-02T17:30:00.000Z',
        today: '2026-11-03',
        currentTime: '00:30',
        advanceWindowDays: 14,
        quotaMinutes: 600,
        cancellationDeadlineMinutes: 360,
        leadTimeMinutes: 30,
        minDurationMinutes: 60,
        slotMinutes: 30,
        checkInOpensBeforeMinutes: 15,
        checkInClosesAfterMinutes: 25,
        peakStart: '17:00',
        peakEnd: '21:00',
      },
    });
    await pool.query('UPDATE booking_settings SET cancellation_deadline_min = 720');
    const after = await request(runtime.app).get('/api/v1/booking-policy');
    expect(
      (after.body as { policy: { cancellationDeadlineMinutes: number } }).policy
        .cancellationDeadlineMinutes,
    ).toBe(720);
  });
});

describe('GET /auth/me returns the own phone (SCR-07 row 2)', () => {
  it('includes phone for the logged-in user', async () => {
    const login = await request(runtime.app)
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .send({ email: 'player1@example.com', password: 'abc12345' });
    const cookie =
      ((login.headers['set-cookie'] as unknown as string[])[0] ?? '').split(';')[0] ?? '';
    const me = await request(runtime.app).get('/api/v1/auth/me').set('Cookie', cookie);
    expect(me.body).toMatchObject({
      user: {
        fullName: 'Người Chơi Một',
        email: 'player1@example.com',
        phone: '0900000001',
        role: 'PLAYER',
      },
    });
  });
});
