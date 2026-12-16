import { AsyncLocalStorage } from 'node:async_hooks';
import type { Pool, PoolClient } from 'pg';
import type { UnitOfWork } from '../../ports/unit-of-work.js';
import { pgErrorToDomain } from './pg-errors.js';

/** Anything that can run a query: the pool or the client of the current transaction. */
export type Queryable = Pick<Pool, 'query'> | Pick<PoolClient, 'query'>;

/**
 * Unit of Work over one PostgreSQL transaction (PA3 Figure 4.2c). Repositories call `db()` and
 * transparently join the transaction of the surrounding `run()` via AsyncLocalStorage.
 */
export class PgUnitOfWork implements UnitOfWork {
  private readonly context = new AsyncLocalStorage<PoolClient>();

  constructor(private readonly pool: Pool) {}

  /** The current transaction client, or the pool outside `run()`. */
  db(): Queryable {
    return this.context.getStore() ?? this.pool;
  }

  async run<T>(work: () => Promise<T>): Promise<T> {
    if (this.context.getStore() !== undefined) {
      return work();
    }
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await this.context.run(client, work);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw pgErrorToDomain(error);
    } finally {
      client.release();
    }
  }
}
