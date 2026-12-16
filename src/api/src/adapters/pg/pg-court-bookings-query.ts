import type { BookingStatus } from '../../domain/types.js';
import type { CourtBooking, CourtBookingsQuery } from '../../ports/court-bookings-query.js';
import type { PgUnitOfWork } from './pg-unit-of-work.js';

interface Row {
  booking_id: string;
  start_at: Date;
  end_at: Date;
  customer_name: string | null;
  status: BookingStatus;
}

const SELECT = `SELECT b.booking_id, lower(b.time_range) AS start_at, upper(b.time_range) AS end_at,
                       COALESCE(u.full_name, b.walk_in_full_name) AS customer_name, b.status
                  FROM bookings b LEFT JOIN users u ON u.user_id = b.player_id
                 WHERE b.court_id = $1 AND b.status IN ('PENDING_PAYMENT', 'BOOKED', 'CHECKED_IN')`;

const toBooking = (r: Row): CourtBooking => ({
  bookingId: r.booking_id,
  start: r.start_at,
  end: r.end_at,
  customerName: r.customer_name,
  status: r.status,
});

/** PostgreSQL reads of a court's active bookings (BR-14, UC-18). */
export class PgCourtBookingsQuery implements CourtBookingsQuery {
  constructor(private readonly uow: PgUnitOfWork) {}

  async activeNotEnded(courtId: string, now: Date): Promise<CourtBooking[]> {
    const { rows } = await this.uow
      .db()
      .query<Row>(`${SELECT} AND upper(b.time_range) > $2 ORDER BY lower(b.time_range)`, [
        courtId,
        now,
      ]);
    return rows.map(toBooking);
  }

  async activeStartingFrom(courtId: string, from: Date): Promise<CourtBooking[]> {
    const { rows } = await this.uow
      .db()
      .query<Row>(`${SELECT} AND lower(b.time_range) >= $2 ORDER BY lower(b.time_range)`, [
        courtId,
        from,
      ]);
    return rows.map(toBooking);
  }
}
