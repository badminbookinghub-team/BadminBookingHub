/** Spec 07 S07-4 … S07-8 over HTTP with PostgreSQL 16. */
import type pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ErrorBody } from '../../src/adapters/http/error-mapper.js';
import { seedAccounts, seedCourts } from '../../src/adapters/pg/seed.js';
import { BcryptPasswordHasher } from '../../src/adapters/system/bcrypt-password-hasher.js';
import { buildRuntime, type Runtime } from '../../src/composition-root.js';
import { loadConfig } from '../../src/config.js';
import { TimeRange } from '../../src/domain/time-range.js';
import { FakeClock } from '../support/fakes.js';
import { createTestPool, freshMigratedDatabase, testDatabaseUrl } from './support/db.js';
import { insertOnlineBooking, range } from './support/fixtures.js';

const ORIGIN = 'http://localhost:5173';
const clock = new FakeClock('2026-11-02T03:00:00Z');
let pool: pg.Pool;
let runtime: Runtime;
let courtA = '';
const cookies: Record<string, string> = {};

const span = (date: string, from: string, to: string) =>
  new TimeRange(new Date(`${date}T${from}+07:00`), new Date(`${date}T${to}+07:00`));

const login = async (email: string): Promise<string> => {
  const res = await request(runtime.app)
    .post('/api/v1/auth/login')
    .set('Origin', ORIGIN)
    .send({ email, password: 'abc12345' });
  return (
    ((res.headers['set-cookie'] as unknown as string[] | undefined)?.[0] ?? '').split(';')[0] ?? ''
  );
};

/** `cookie` null sends no session (Guest); omitted means the Admin. */
const call = (
  method: 'get' | 'post' | 'put' | 'delete',
  path: string,
  cookie: string | null = cookies.admin ?? null,
) => {
  const r = request(runtime.app)[method](`/api/v1${path}`).set('Origin', ORIGIN);
  return cookie === null ? r : r.set('Cookie', cookie);
};

interface CatalogEntry {
  name: string;
  rates: { normal: number; peak: number; weekend: number };
}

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
  courtA =
    (await pool.query<{ court_id: string }>(`SELECT court_id FROM courts WHERE name = 'Sân 01'`))
      .rows[0]?.court_id ?? '';
});

afterAll(async () => {
  await runtime.close();
  await pool.end();
});

describe('price lists and holidays (UC-20, UC-21)', () => {
  it('S07-7 the catalog shows the default rates; a new court gets them', async () => {
    const catalog = (await call('get', '/courts', null)).body as { courts: CatalogEntry[] };
    expect(catalog.courts.map((c) => [c.name, c.rates])).toEqual([
      ['Sân 01', { normal: 80_000, peak: 120_000, weekend: 120_000 }],
      ['Sân 02', { normal: 80_000, peak: 120_000, weekend: 120_000 }],
      ['Sân 03', { normal: 80_000, peak: 120_000, weekend: 120_000 }],
    ]);
    const created = await call('post', '/admin/courts').send({
      name: 'Sân 04',
      location: 'Khu B',
      capacity: 4,
      surfaceType: 'Thảm PVC',
    });
    const id = (created.body as { court: { id: string } }).court.id;
    expect((await call('get', `/admin/courts/${id}/price-list`)).body).toEqual({
      priceList: {
        courtId: id,
        normal: 80_000,
        peak: 120_000,
        weekend: 120_000,
        peakStart: '17:00',
        peakEnd: '21:00',
      },
    });
  });

  it('S07-5 Peak 150 000: catalog updated, existing booking keeps its price, new quote uses it (AC-02.2, AC-03.6)', async () => {
    const player = (
      await pool.query<{ user_id: string }>(
        `SELECT user_id FROM users WHERE email = 'player1@example.com'`,
      )
    ).rows[0]?.user_id;
    const booking = await insertOnlineBooking(pool, {
      courtId: courtA,
      playerId: player ?? '',
      range: range('2026-11-09', '18:00', '19:00'),
    });
    await pool.query('UPDATE bookings SET total_price_vnd = 120000 WHERE booking_id = $1', [
      booking,
    ]);

    const res = await call('put', `/admin/courts/${courtA}/price-list`).send({
      normal: 80_000,
      peak: 150_000,
      weekend: 120_000,
    });
    expect(res.status).toBe(200);
    const catalog = (await call('get', '/courts', null)).body as { courts: CatalogEntry[] };
    expect(catalog.courts.find((c) => c.name === 'Sân 01')?.rates.peak).toBe(150_000);
    const { rows } = await pool.query<{ total_price_vnd: number }>(
      'SELECT total_price_vnd FROM bookings WHERE booking_id = $1',
      [booking],
    );
    expect(rows[0]?.total_price_vnd).toBe(120_000);
    expect((await runtime.pricing.quote(courtA, span('2026-11-10', '18:00', '19:00'))).vnd).toBe(
      150_000,
    );
  });

  it('S07-4 Normal 90 000 → Thu 12/11 10:00 – 11:00 = 90 000 (AC-06.6)', async () => {
    await call('put', `/admin/courts/${courtA}/price-list`).send({
      normal: 90_000,
      peak: 150_000,
      weekend: 120_000,
    });
    expect((await runtime.pricing.quote(courtA, span('2026-11-12', '10:00', '11:00'))).vnd).toBe(
      90_000,
    );
    await call('put', `/admin/courts/${courtA}/price-list`).send({
      normal: 80_000,
      peak: 120_000,
      weekend: 120_000,
    });
  });

  it('S07-3 invalid rates are rejected together and nothing is saved', async () => {
    const res = await call('put', `/admin/courts/${courtA}/price-list`).send({
      normal: 0,
      peak: 3,
      weekend: 120_000,
    });
    expect(res.status).toBe(400);
    expect((res.body as ErrorBody).error.fields).toEqual({
      normal: 'Giá phải là số nguyên dương, chẵn (VND)',
      peak: 'Giá phải là số nguyên dương, chẵn (VND)',
    });
    expect(
      (
        (await call('get', `/admin/courts/${courtA}/price-list`)).body as {
          priceList: { normal: number };
        }
      ).priceList.normal,
    ).toBe(80_000);
    expect(
      (
        await call('put', '/admin/courts/00000000-0000-4000-8000-000000000000/price-list').send({
          normal: 2,
          peak: 2,
          weekend: 2,
        })
      ).status,
    ).toBe(404);
  });

  it('S07-6 holiday Mon 16/11 is charged at the Weekend rate until removed (AC-06.7, EP-27)', async () => {
    const monday = span('2026-11-16', '10:00', '11:00');
    expect((await runtime.pricing.quote(courtA, monday)).vnd).toBe(80_000);
    const added = await call('post', '/admin/public-holidays').send({
      date: '2026-11-16',
      name: 'Ngày lễ thử nghiệm',
    });
    expect(added.status).toBe(201);
    expect((await runtime.pricing.quote(courtA, monday)).vnd).toBe(120_000);
    expect((await call('get', '/admin/public-holidays')).body).toEqual({
      holidays: [{ date: '2026-11-16', name: 'Ngày lễ thử nghiệm' }],
    });
    const dup = await call('post', '/admin/public-holidays').send({ date: '2026-11-16' });
    expect(dup.status).toBe(400);
    expect((dup.body as ErrorBody).error.fields).toEqual({
      date: 'Ngày này đã có trong danh sách',
    });
    const bad = await call('post', '/admin/public-holidays').send({ date: '30/02/2026' });
    expect((bad.body as ErrorBody).error.fields).toEqual({
      date: 'Ngày phải hợp lệ theo định dạng DD/MM/YYYY',
    });

    expect((await call('delete', '/admin/public-holidays/2026-11-16')).status).toBe(204);
    expect((await runtime.pricing.quote(courtA, monday)).vnd).toBe(80_000);
    expect((await call('delete', '/admin/public-holidays/2026-11-16')).status).toBe(404);
  });

  it('S07-8 only the Admin may manage prices and holidays', async () => {
    for (const who of ['staff01', 'player1']) {
      expect(
        (await call('get', `/admin/courts/${courtA}/price-list`, cookies[who] ?? null)).status,
      ).toBe(403);
      expect(
        (
          await call('post', '/admin/public-holidays', cookies[who] ?? null).send({
            date: '2026-12-25',
          })
        ).status,
      ).toBe(403);
    }
    expect((await call('get', '/admin/public-holidays', null)).status).toBe(401);
    expect((await call('get', '/admin/public-holidays')).body).toEqual({ holidays: [] });
  });
});
