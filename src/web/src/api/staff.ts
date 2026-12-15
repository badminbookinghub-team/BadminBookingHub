import { apiRequest } from './client';
import type { BookingRequest, Quote } from './player';
import type { BookingStatus } from '../components/StatusBadge';

/** One booking row of the daily schedule (spec 11 §1). Contains customer contact. */
export interface ScheduleRow {
  readonly id: string;
  readonly code: string;
  readonly startTime: string;
  readonly endTime: string;
  readonly durationMinutes: number;
  readonly channel: 'ONLINE' | 'WALK_IN';
  readonly customerName: string | null;
  readonly customerPhone: string | null;
  readonly status: BookingStatus;
  readonly totalPriceVnd: number;
  readonly actions: {
    readonly checkIn: boolean;
    readonly noShow: boolean;
    readonly cancel: boolean;
  };
}

export interface ScheduleView {
  readonly date: string;
  readonly isToday: boolean;
  readonly courts: readonly {
    readonly id: string;
    readonly name: string;
    readonly openTime: string;
    readonly closeTime: string;
    readonly currentStatus: 'IN_USE' | 'FREE' | null;
    readonly bookings: readonly ScheduleRow[];
  }[];
}

export type StaffCancelReason = 'CUSTOMER_REQUEST' | 'VENUE_PROBLEM';

export interface WalkInRequest extends BookingRequest {
  readonly customer: {
    readonly fullName: string;
    readonly phone: string;
    readonly consent: boolean;
  };
}

const bookingPath = (id: string, action: string) =>
  `/front-desk/bookings/${encodeURIComponent(id)}/${action}`;

export const staffApi = {
  schedule: (date: string) =>
    apiRequest<ScheduleView>('GET', `/front-desk/schedule?date=${encodeURIComponent(date)}`),
  checkIn: (id: string) =>
    apiRequest<{ booking: ScheduleRow }>('POST', bookingPath(id, 'check-in')),
  noShow: (id: string) => apiRequest<{ booking: ScheduleRow }>('POST', bookingPath(id, 'no-show')),
  cancel: (id: string, reason: StaffCancelReason) =>
    apiRequest<{ booking: ScheduleRow }>('POST', bookingPath(id, 'cancel'), { reason }),
  quoteWalkIn: (req: WalkInRequest) =>
    apiRequest<{ quote: Quote }>('POST', '/front-desk/walk-ins/quote', req),
  createWalkIn: (req: WalkInRequest, expectedPriceVnd: number) =>
    apiRequest<{ booking: ScheduleRow }>('POST', '/front-desk/walk-ins', {
      ...req,
      expectedPriceVnd,
    }),
};
