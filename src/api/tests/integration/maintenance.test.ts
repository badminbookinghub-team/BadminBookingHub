/** Spec 12 S12-1 … S12-3 against PostgreSQL 16 with an injected clock. */
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildRuntime, type Runtime } from '../../src/composition-root.js';
import { loadConfig } from '../../src/config.js';
import { FakeClock } from '../support/fakes.js';
import { createTestPool, freshMigratedDatabase, testDatabaseUrl } from './support/db.js';
import {
  insertCourt,
  insertOnlineBooking,
  insertUser,
  insertWalkInBooking,
  range,
} from './support/fixtures.js';

const clock = new FakeClock('2026-11-02T11:00:00Z');
const setLocal = (time: string, date = '2026-11-02') => clock.set(`${date}T${time}:00+07:00`);
let pool: pg.Pool;
let runtime: Runtime;
let player: string;
let staff: string;
let courtA: string;
let courtB: string;

const statusOf = async (id: string) =>
  (
    await pool.query<{ status: string; updated_at: Date }>(
      'SELECT status, updated_at FROM bookings WHERE booking_id = $1',
      [id],
    )
  ).rows[0];

beforeAll(async () => {
  pool = createTestPool();
  await freshMigratedDatabase(pool);
  runtime = buildRuntime(
    loadConfig({
      DATABASE_URL: testDatabaseUrl(),
      APP_ORIGIN: 'http://localhost:5173',
      BCRYPT_COST: '10',
    }),
    { clock },
  );
  player = await insertUser(pool);
  staff = await insertUser(pool, 'STAFF');
  courtA = await insertCourt(pool);
  courtB = await insertCourt(pool);
});

afterAll(async () => {
  await runtime.close();
  await pool.end();
});

beforeEach(async () => {
  await pool.query('DELETE FROM bookings');
});

describe('BookingMaintenanceService on PostgreSQL', () => {
  it('S12-1 Checked-in 18:00 – 19:00 becomes Completed at 19:00, not before (AC-07.10a)', async () => {
    const id = await insertOnlineBooking(pool, {
      courtId: courtA,
      playerId: player,
      range: range('2026-11-02', '18:00', '19:00'),
      status: 'CHECKED_IN',
    });
    setLocal('18:59');
    expect(await runtime.maintenance.completeDue()).toBe(0);
    expect((await statusOf(id))?.status).toBe('CHECKED_IN');
    setLocal('19:00');
    expect(await runtime.maintenance.completeDue()).toBe(1);
    expect(await statusOf(id)).toEqual({ status: 'COMPLETED', updated_at: clock.now() });
    expect(await runtime.maintenance.completeDue()).toBe(0);
  });

  it('S12-2 a Booked booking never checked in stays Booked (AC-07.4, BR-30)', async () => {
    const id = await insertOnlineBooking(pool, {
      courtId: courtA,
      playerId: player,
      range: range('2026-11-02', '18:00', '19:00'),
    });
    for (const t of ['18:40', '19:00', '23:00']) {
      setLocal(t);
      await runtime.scheduler.tick();
      expect((await statusOf(id))?.status).toBe('BOOKED');
    }
  });

  it('S12-3 completes every due booking in one tick, walk-ins included (BR-25)', async () => {
    const a = await insertOnlineBooking(pool, {
      courtId: courtA,
      playerId: player,
      range: range('2026-11-01', '18:00', '19:00'),
      status: 'CHECKED_IN',
    });
    const w = await insertWalkInBooking(pool, {
      courtId: courtB,
      range: range('2026-11-02', '17:00', '18:00'),
      staffId: staff,
    });
    const running = await insertOnlineBooking(pool, {
      courtId: courtB,
      playerId: player,
      range: range('2026-11-02', '18:00', '20:00'),
      status: 'CHECKED_IN',
    });
    const cancelled = await insertOnlineBooking(pool, {
      courtId: courtA,
      playerId: player,
      range: range('2026-11-02', '10:00', '11:00'),
      status: 'CANCELLED',
    });
    setLocal('19:00');
    await runtime.scheduler.tick();
    expect((await statusOf(a))?.status).toBe('COMPLETED');
    expect((await statusOf(w))?.status).toBe('COMPLETED');
    expect((await statusOf(running))?.status).toBe('CHECKED_IN');
    expect((await statusOf(cancelled))?.status).toBe('CANCELLED');
  });
});
