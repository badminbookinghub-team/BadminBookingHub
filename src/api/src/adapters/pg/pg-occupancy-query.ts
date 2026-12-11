import type { Occupancy, OccupancyQuery } from '../../ports/occupancy-query.js';
import type { PgUnitOfWork } from './pg-unit-of-work.js';

/** PostgreSQL read of occupying bookings; selects no personal data (NFR-15). */
export class PgOccupancyQuery implements OccupancyQuery {
  constructor(private readonly uow: PgUnitOfWork) {}

  async between(from: Date, to: Date): Promise<Occupancy[]> {
    const { rows } = await this.uow.db().query<{ court_id: string; start_at: Date; end_at: Date }>(
      `SELECT court_id, lower(time_range) AS start_at, upper(time_range) AS end_at
         FROM bookings
        WHERE status IN ('PENDING_PAYMENT', 'BOOKED', 'CHECKED_IN')
          AND time_range && tstzrange($1, $2, '[)')`,
      [from, to],
    );
    return rows.map((r) => ({ courtId: r.court_id, start: r.start_at, end: r.end_at }));
  }
}
