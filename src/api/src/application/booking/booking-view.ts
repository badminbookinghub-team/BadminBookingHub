import type { Booking, OnlineCancelOption } from '../../domain/booking.js';
import type { BookingPolicy } from '../../domain/booking-policy.js';
import { formatLocalTime, localDateOf } from '../../domain/time.js';
import type { BookingStatus } from '../../domain/types.js';

export interface BookingView {
  readonly id: string;
  readonly code: string;
  readonly courtId: string;
  readonly courtName: string;
  readonly date: string;
  readonly startTime: string;
  readonly endTime: string;
  readonly durationMinutes: number;
  readonly totalPriceVnd: number;
  readonly status: BookingStatus;
}

/** Display code "BK-XXXXXXXX" derived from the id (SCR-05 row 9, D-25). */
export const bookingCode = (id: string): string =>
  `BK-${id.replace(/-/g, '').slice(0, 8).toUpperCase()}`;

export function bookingView(booking: Booking, courtName: string): BookingView {
  const s = booking.toSnapshot();
  return {
    id: s.id,
    code: bookingCode(s.id),
    courtId: s.courtId,
    courtName,
    date: localDateOf(s.range.start),
    startTime: formatLocalTime(s.range.start),
    endTime: formatLocalTime(s.range.end),
    durationMinutes: s.range.durationMinutes(),
    totalPriceVnd: s.price.vnd,
    status: s.status,
  };
}

/** A booking as its Player sees it on SCR-06 (spec 10 §1). */
export interface MyBookingView extends BookingView {
  readonly onlineCancel: OnlineCancelOption;
}

export function myBookingView(
  booking: Booking,
  courtName: string,
  now: Date,
  policy: BookingPolicy,
): MyBookingView {
  return {
    ...bookingView(booking, courtName),
    onlineCancel: booking.onlineCancelOption(now, policy),
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A booking id the database can look up; anything else is treated as not found (D-26). */
export const isBookingId = (value: string): boolean => UUID.test(value);
