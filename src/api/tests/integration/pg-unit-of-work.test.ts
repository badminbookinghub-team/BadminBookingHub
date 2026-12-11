/** Spec 03 S03-4, S03-5: PgUnitOfWork and pgErrorToDomain against PostgreSQL 16. */
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { pgErrorToDomain } from '../../src/adapters/pg/pg-errors.js';
import { PgUnitOfWork } from '../../src/adapters/pg/pg-unit-of-work.js';
import { SlotTakenError } from '../../src/domain/errors.js';
import { createTestPool, freshMigratedDatabase } from './support/db.js';
import { insertCourt, insertOnlineBooking, insertUser, range } from './support/fixtures.js';

let pool: pg.Pool;
let uow: PgUnitOfWork;

beforeAll(async () => {
  pool = createTestPool();
  await freshMigratedDatabase(pool);
  uow = new PgUnitOfWork(pool);
});

beforeEach(async () => {
  await pool.query('DROP TABLE IF EXISTS uow_probe; CREATE TABLE uow_probe (v INT)');
});

afterAll(async () => {
  await pool.end();
});

const count = async (): Promise<number> => {
  const { rows } = await pool.query<{ n: string }>('SELECT count(*) AS n FROM uow_probe');
  return Number(rows[0]?.n);
};

describe('S03-4 PgUnitOfWork', () => {
  it('(a) commits the work', async () => {
    const result = await uow.run(async () => {
      await uow.db().query('INSERT INTO uow_probe VALUES (1)');
      return 'done';
    });
    expect(result).toBe('done');
    expect(await count()).toBe(1);
  });

  it('(b) rolls back and re-throws when the work fails', async () => {
    const failure = new Error('stop');
    await expect(
      uow.run(async () => {
        await uow.db().query('INSERT INTO uow_probe VALUES (1)');
        throw failure;
      }),
    ).rejects.toBe(failure);
    expect(await count()).toBe(0);
  });

  it('(c) nested runs share one transaction', async () => {
    await expect(
      uow.run(async () => {
        await uow.db().query('INSERT INTO uow_probe VALUES (1)');
        await uow.run(async () => {
          await uow.db().query('INSERT INTO uow_probe VALUES (2)');
          throw new Error('inner');
        });
      }),
    ).rejects.toThrow('inner');
    expect(await count()).toBe(0);
  });

  it('(c) the inner run sees the outer uncommitted row', async () => {
    await uow.run(async () => {
      await uow.db().query('INSERT INTO uow_probe VALUES (7)');
      const seen = await uow.run(async () => {
        const { rowCount } = await uow.db().query('SELECT 1 FROM uow_probe WHERE v = 7');
        return rowCount;
      });
      expect(seen).toBe(1);
    });
  });

  it('(d) concurrent runs use separate transactions', async () => {
    let releaseFirst: () => void = () => undefined;
    const firstMayCommit = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    const first = uow.run(async () => {
      await uow.db().query('INSERT INTO uow_probe VALUES (1)');
      await firstMayCommit;
    });
    const visibleToSecond = await uow.run(async () => {
      const { rowCount } = await uow.db().query('SELECT 1 FROM uow_probe');
      return rowCount;
    });
    releaseFirst();
    await first;
    expect(visibleToSecond).toBe(0);
    expect(await count()).toBe(1);
  });

  it('(e) db() outside run uses the pool', async () => {
    await uow.db().query('INSERT INTO uow_probe VALUES (3)');
    expect(await count()).toBe(1);
  });
});

describe('S03-5 pgErrorToDomain (ADR-001)', () => {
  it('turns an overlap inside a unit of work into SlotTakenError', async () => {
    const player = await insertUser(pool);
    const court = await insertCourt(pool);
    await insertOnlineBooking(pool, {
      courtId: court,
      playerId: player,
      range: range('2026-11-09', '18:00', '19:00'),
    });
    await expect(
      uow.run(async () => {
        await uow.db().query(
          `INSERT INTO bookings (court_id, channel, player_id, created_by, time_range, total_price_vnd, status)
           VALUES ($1, 'ONLINE', $2, $2, $3::tstzrange, 0, 'BOOKED')`,
          [court, player, range('2026-11-09', '18:30', '19:30')],
        );
      }),
    ).rejects.toBeInstanceOf(SlotTakenError);
  });

  it('returns other errors unchanged', () => {
    const other = { code: '23505', constraint: 'uq_users_email_active' };
    expect(pgErrorToDomain(other)).toBe(other);
    const plain = new Error('x');
    expect(pgErrorToDomain(plain)).toBe(plain);
    expect(pgErrorToDomain({ code: '23P01', constraint: 'another_constraint' })).toEqual({
      code: '23P01',
      constraint: 'another_constraint',
    });
  });
});
