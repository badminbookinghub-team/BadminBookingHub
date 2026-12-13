import type { Booking } from '../domain/booking.js';
import type { TimeRange } from '../domain/time-range.js';

/** Persistence of bookings (PA3 BookingRepository); the write side of UC-06. */
export interface BookingRepository {
  /** Inserts the booking; an overlap with an active booking raises SlotTakenError (ADR-001). */
  insert(booking: Booking): Promise<void>;
  /** Locks the Player's account row until the end of the unit of work (quota, D-16). */
  lockPlayer(playerId: string): Promise<void>;
  /** Minutes of the Player's ONLINE Booked bookings that start after `now` (BR-07, D-25). */
  upcomingOnlineMinutes(playerId: string, now: Date): Promise<number>;
  /** UC-09: true when no active booking of the court overlaps the range. */
  isFree(courtId: string, range: TimeRange): Promise<boolean>;
}
