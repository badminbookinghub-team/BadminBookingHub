/** Enumerations of the domain (PA3 §4.2, §5.2 value tables). Values equal the database codes. */

export const BOOKING_STATUSES = [
  'PENDING_PAYMENT',
  'BOOKED',
  'CHECKED_IN',
  'COMPLETED',
  'CANCELLED',
  'NO_SHOW',
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/** Statuses that occupy the court (BR-03, excl_bookings_no_overlap). */
export const ACTIVE_STATUSES: readonly BookingStatus[] = [
  'PENDING_PAYMENT',
  'BOOKED',
  'CHECKED_IN',
];

/** Statuses with no outgoing transition (PA3 §4.5). */
export const TERMINAL_STATUSES: readonly BookingStatus[] = ['COMPLETED', 'CANCELLED', 'NO_SHOW'];

export type BookingChannel = 'ONLINE' | 'WALK_IN';

/** BR-28 reasons. DEPOSIT_NOT_PAID belongs to F08 and is only read from storage (D-09). */
export const CANCELLATION_REASONS = [
  'PLAYER_ONLINE',
  'CUSTOMER_REQUEST',
  'VENUE_PROBLEM',
  'DEPOSIT_NOT_PAID',
] as const;
export type CancellationReason = (typeof CANCELLATION_REASONS)[number];

export const ROLES = ['PLAYER', 'STAFF', 'ADMIN'] as const;
export type Role = (typeof ROLES)[number];
