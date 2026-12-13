import type { Booking } from '../../domain/booking.js';
import type { TimeRange } from '../../domain/time-range.js';
import type { BookingRepository } from '../../ports/booking-repository.js';
import type { PgUnitOfWork } from './pg-unit-of-work.js';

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
