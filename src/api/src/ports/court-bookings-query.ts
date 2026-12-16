import type { BookingStatus } from '../domain/types.js';

/** An active booking of a court as the Admin sees it (UC-18 step 6, UC-19 A2.1). */
export interface CourtBooking {
  readonly bookingId: string;
  readonly start: Date;
  readonly end: Date;
  readonly customerName: string | null;
  readonly status: BookingStatus;
}

/** Cross-module read of a court's bookings (PA3 BookingQueryService.countActiveOfCourt). */
export interface CourtBookingsQuery {
  /** Pending payment, Booked or Checked-in bookings whose end is after `now` (BR-14). */
  activeNotEnded(courtId: string, now: Date): Promise<CourtBooking[]>;
  /** Active bookings starting at or after `from`, ordered by start. */
  activeStartingFrom(courtId: string, from: Date): Promise<CourtBooking[]>;
}
