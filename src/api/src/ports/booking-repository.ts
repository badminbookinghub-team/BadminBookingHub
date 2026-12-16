import type { Booking } from '../domain/booking.js';
import type { TimeRange } from '../domain/time-range.js';

/** A booking with the customer's contact for the front desk (UC-12; never shown to Players). */
export interface ScheduledBooking {
  readonly booking: Booking;
  readonly customerName: string | null;
  readonly customerPhone: string | null;
}

/** Persistence of bookings (PA3 BookingRepository); the write side of UC-06. */
export interface BookingRepository {
  /** Inserts the booking; an overlap with an active booking raises SlotTakenError (ADR-001). */
  insert(booking: Booking): Promise<void>;
  /** Locks the Player's account row until the end of the unit of work (quota, D-16). */
  lockPlayer(playerId: string): Promise<void>;
  /** Minutes of the Player's ONLINE Booked bookings that start after `now` (BR-07, D-25). */
  upcomingOnlineMinutes(playerId: string, now: Date): Promise<number>;
  /** The booking with its cancellation record, or null. */
  findById(bookingId: string): Promise<Booking | null>;
  /** As findById, and locks the booking row until the end of the unit of work (UC-11 step 5). */
  findByIdForUpdate(bookingId: string): Promise<Booking | null>;
  /** Every booking of the Player, any status (UC-10, NFR-15). */
  listByPlayer(playerId: string): Promise<Booking[]>;
  /** Stores a cancellation made by `Booking.cancel`: the new status and the BR-28 record. */
  saveCancellation(booking: Booking): Promise<void>;
  /** Stores a status change made by check-in or No-show (UC-13, UC-14). */
  saveStatus(booking: Booking, at: Date): Promise<void>;
  /** Bookings of any status overlapping the range, with the customer's contact (UC-12). */
  listOverlapping(range: TimeRange): Promise<ScheduledBooking[]>;
  /** Checked-in bookings whose end ≤ now, locked until the end of the unit of work (BR-27). */
  listDueForCompletionForUpdate(now: Date): Promise<Booking[]>;
  /** Bookings of the Player in Pending payment, Booked or Checked-in status (BR-34). */
  countActiveOfPlayer(playerId: string): Promise<number>;
  /** UC-09: true when no active booking of the court overlaps the range. */
  isFree(courtId: string, range: TimeRange): Promise<boolean>;
}
