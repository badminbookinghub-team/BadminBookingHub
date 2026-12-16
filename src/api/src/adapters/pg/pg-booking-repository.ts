import { Booking } from '../../domain/booking.js';
import { Money } from '../../domain/money.js';
import { TimeRange } from '../../domain/time-range.js';
import type { BookingChannel, BookingStatus, CancellationReason } from '../../domain/types.js';
import { WalkInCustomer } from '../../domain/walk-in-customer.js';
import type { BookingRepository, ScheduledBooking } from '../../ports/booking-repository.js';
import type { PgUnitOfWork } from './pg-unit-of-work.js';

interface BookingRow {
  booking_id: string;
  court_id: string;
  channel: BookingChannel;
  player_id: string | null;
  created_by: string;
  start_at: Date;
  end_at: Date;
  total_price_vnd: number;
  status: BookingStatus;
  hold_expires_at: Date | null;
  walk_in_full_name: string | null;
  walk_in_phone: string | null;
  walk_in_consent_at: Date | null;
  created_at: Date;
  cancelled_by: string | null;
  reason: CancellationReason | null;
  cancelled_at: Date | null;
}

const SELECT_BOOKING = `SELECT b.booking_id, b.court_id, b.channel, b.player_id, b.created_by,
                               lower(b.time_range) AS start_at, upper(b.time_range) AS end_at,
                               b.total_price_vnd, b.status, b.hold_expires_at, b.walk_in_full_name,
                               b.walk_in_phone, b.walk_in_consent_at, b.created_at,
                               c.cancelled_by, c.reason, c.cancelled_at
                          FROM bookings b
                          LEFT JOIN booking_cancellations c ON c.booking_id = b.booking_id`;

function toBooking(r: BookingRow): Booking {
  return Booking.reconstitute({
    id: r.booking_id,
    courtId: r.court_id,
    channel: r.channel,
    playerId: r.player_id,
    createdBy: r.created_by,
    walkInCustomer:
      r.walk_in_full_name !== null && r.walk_in_phone !== null && r.walk_in_consent_at !== null
        ? WalkInCustomer.reconstitute(r.walk_in_full_name, r.walk_in_phone, r.walk_in_consent_at)
        : null,
    range: new TimeRange(r.start_at, r.end_at),
    price: Money.of(r.total_price_vnd),
    status: r.status,
    cancellation:
      r.reason !== null && r.cancelled_at !== null
        ? { cancelledBy: r.cancelled_by, reason: r.reason, cancelledAt: r.cancelled_at }
        : null,
    holdExpiresAt: r.hold_expires_at,
    createdAt: r.created_at,
  });
}

/** PostgreSQL implementation of BookingRepository (PA3 PgBookingRepository, ADR-001). */
export class PgBookingRepository implements BookingRepository {
  constructor(private readonly uow: PgUnitOfWork) {}

  /** The GiST exclusion constraint rejects overlaps; PgUnitOfWork maps 23P01 to SlotTakenError. */
  async insert(booking: Booking): Promise<void> {
    const s = booking.toSnapshot();
    await this.uow.db().query(
      `INSERT INTO bookings (booking_id, court_id, channel, player_id, created_by, time_range, total_price_vnd,
                             status, hold_expires_at, walk_in_full_name, walk_in_phone, walk_in_consent_at,
                             created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, tstzrange($6, $7, '[)'), $8, $9, $10, $11, $12, $13, $14, $14)`,
      [
        s.id,
        s.courtId,
        s.channel,
        s.playerId,
        s.createdBy,
        s.range.start,
        s.range.end,
        s.price.vnd,
        s.status,
        s.holdExpiresAt,
        s.walkInCustomer?.fullName ?? null,
        s.walkInCustomer?.phone.value ?? null,
        s.walkInCustomer?.consentAt ?? null,
        s.createdAt,
      ],
    );
  }

  async findById(bookingId: string): Promise<Booking | null> {
    const { rows } = await this.uow
      .db()
      .query<BookingRow>(`${SELECT_BOOKING} WHERE b.booking_id = $1`, [bookingId]);
    return rows[0] === undefined ? null : toBooking(rows[0]);
  }

  async findByIdForUpdate(bookingId: string): Promise<Booking | null> {
    const { rows } = await this.uow
      .db()
      .query<BookingRow>(`${SELECT_BOOKING} WHERE b.booking_id = $1 FOR UPDATE OF b`, [bookingId]);
    return rows[0] === undefined ? null : toBooking(rows[0]);
  }

  async listByPlayer(playerId: string): Promise<Booking[]> {
    const { rows } = await this.uow
      .db()
      .query<BookingRow>(`${SELECT_BOOKING} WHERE b.player_id = $1 ORDER BY lower(b.time_range)`, [
        playerId,
      ]);
    return rows.map(toBooking);
  }

  async saveCancellation(booking: Booking): Promise<void> {
    const c = booking.getCancellation();
    if (c === null) throw new Error('saveCancellation needs a cancelled booking');
    const db = this.uow.db();
    await db.query('UPDATE bookings SET status = $2, updated_at = $3 WHERE booking_id = $1', [
      booking.id,
      booking.getStatus(),
      c.cancelledAt,
    ]);
    await db.query(
      `INSERT INTO booking_cancellations (booking_id, cancelled_by, reason, cancelled_at)
       VALUES ($1, $2, $3, $4)`,
      [booking.id, c.cancelledBy, c.reason, c.cancelledAt],
    );
  }

  async saveStatus(booking: Booking, at: Date): Promise<void> {
    await this.uow
      .db()
      .query('UPDATE bookings SET status = $2, updated_at = $3 WHERE booking_id = $1', [
        booking.id,
        booking.getStatus(),
        at,
      ]);
  }

  async listOverlapping(range: TimeRange): Promise<ScheduledBooking[]> {
    const { rows } = await this.uow
      .db()
      .query<BookingRow & { customer_name: string | null; customer_phone: string | null }>(
        `SELECT q.*, COALESCE(u.full_name, q.walk_in_full_name) AS customer_name,
              COALESCE(u.phone_number, q.walk_in_phone) AS customer_phone
         FROM (${SELECT_BOOKING} WHERE b.time_range && tstzrange($1, $2, '[)')) q
         LEFT JOIN users u ON u.user_id = q.player_id
        ORDER BY q.start_at`,
        [range.start, range.end],
      );
    return rows.map((r) => ({
      booking: toBooking(r),
      customerName: r.customer_name,
      customerPhone: r.customer_phone,
    }));
  }

  async listDueForCompletionForUpdate(now: Date): Promise<Booking[]> {
    const { rows } = await this.uow.db().query<BookingRow>(
      `${SELECT_BOOKING} WHERE b.status = 'CHECKED_IN' AND upper(b.time_range) <= $1
          ORDER BY b.booking_id FOR UPDATE OF b`,
      [now],
    );
    return rows.map(toBooking);
  }

  async countActiveOfPlayer(playerId: string): Promise<number> {
    const { rows } = await this.uow.db().query<{ n: string }>(
      `SELECT count(*) AS n FROM bookings
        WHERE player_id = $1 AND status IN ('PENDING_PAYMENT', 'BOOKED', 'CHECKED_IN')`,
      [playerId],
    );
    return Number(rows[0]?.n ?? 0);
  }

  async lockPlayer(playerId: string): Promise<void> {
    await this.uow.db().query('SELECT 1 FROM users WHERE user_id = $1 FOR UPDATE', [playerId]);
  }

  async upcomingOnlineMinutes(playerId: string, now: Date): Promise<number> {
    const { rows } = await this.uow.db().query<{ minutes: string | null }>(
      `SELECT sum(EXTRACT(EPOCH FROM upper(time_range) - lower(time_range)) / 60) AS minutes
         FROM bookings
        WHERE player_id = $1 AND channel = 'ONLINE' AND status = 'BOOKED' AND lower(time_range) > $2`,
      [playerId, now],
    );
    return Number(rows[0]?.minutes ?? 0);
  }

  async isFree(courtId: string, range: TimeRange): Promise<boolean> {
    const { rowCount } = await this.uow.db().query(
      `SELECT 1 FROM bookings
        WHERE court_id = $1 AND status IN ('PENDING_PAYMENT', 'BOOKED', 'CHECKED_IN')
          AND time_range && tstzrange($2, $3, '[)')
        LIMIT 1`,
      [courtId, range.start, range.end],
    );
    return (rowCount ?? 0) === 0;
  }
}
