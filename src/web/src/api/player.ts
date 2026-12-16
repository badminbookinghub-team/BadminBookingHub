import type { SessionUser } from './auth';
import { apiRequest } from './client';
import type { BookingStatus } from '../components/StatusBadge';

/** GET /courts (UC-04). */
export interface CatalogCourt {
  readonly id: string;
  readonly name: string;
  readonly location: string;
  readonly capacity: number;
  readonly surfaceType: string;
  readonly openTime: string;
  readonly closeTime: string;
  readonly rates: { readonly normal: number; readonly peak: number; readonly weekend: number };
}

export type SlotStatus = 'AVAILABLE' | 'BOOKED' | 'CLOSED';

/** GET /availability (UC-05). */
export interface AvailabilityView {
  readonly date: string;
  readonly courts: readonly {
    readonly id: string;
    readonly name: string;
    readonly openTime: string;
    readonly closeTime: string;
    readonly slots: readonly { start: string; end: string; status: SlotStatus }[];
  }[];
}

/** GET /booking-policy (D-30). */
export interface PublicPolicy {
  readonly now: string;
  readonly today: string;
  readonly currentTime: string;
  readonly advanceWindowDays: number;
  readonly quotaMinutes: number;
  readonly cancellationDeadlineMinutes: number;
  readonly leadTimeMinutes: number;
  readonly minDurationMinutes: number;
  readonly slotMinutes: number;
  readonly checkInOpensBeforeMinutes: number;
  readonly checkInClosesAfterMinutes: number;
  /** Peak period of the booking settings, drawn as the peak band on SCR-04 (D-39). */
  readonly peakStart: string;
  readonly peakEnd: string;
}

export interface BookingRequest {
  readonly courtId: string;
  readonly date: string;
  readonly startTime: string;
  readonly endTime: string;
}

export type PriceBand = 'NORMAL' | 'PEAK' | 'WEEKEND';

/** POST /bookings/quote (spec 09 §3). */
export interface Quote extends BookingRequest {
  readonly courtName: string;
  readonly durationMinutes: number;
  readonly totalPriceVnd: number;
  readonly breakdown: readonly {
    readonly band: PriceBand;
    readonly startTime: string;
    readonly endTime: string;
    readonly blocks: number;
    readonly hourlyRateVnd: number;
    readonly amountVnd: number;
  }[];
}

/** A booking of the caller (spec 09 §3, spec 10 §1). */
export interface MyBooking {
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
  readonly onlineCancel?: 'ALLOWED' | 'CONTACT_VENUE' | 'NONE';
}

export interface MyBookings {
  readonly upcoming: readonly MyBooking[];
  readonly past: readonly MyBooking[];
  readonly quota: { readonly usedMinutes: number; readonly quotaMinutes: number };
}

export interface RegistrationInput {
  readonly fullName: string;
  readonly phone: string;
  readonly email: string;
  readonly password: string;
  readonly consent: boolean;
}

export interface RegisteredUser {
  readonly fullName: string | null;
  readonly phone: string | null;
  readonly email: string | null;
}

export const playerApi = {
  register: (input: RegistrationInput) =>
    apiRequest<{ user: RegisteredUser }>('POST', '/auth/register', input),
  courts: () => apiRequest<{ courts: CatalogCourt[] }>('GET', '/courts'),
  availability: (date: string) =>
    apiRequest<AvailabilityView>('GET', `/availability?date=${encodeURIComponent(date)}`),
  policy: () => apiRequest<{ policy: PublicPolicy }>('GET', '/booking-policy'),
  quote: (req: BookingRequest) => apiRequest<{ quote: Quote }>('POST', '/bookings/quote', req),
  book: (req: BookingRequest, expectedPriceVnd: number) =>
    apiRequest<{ booking: MyBooking }>('POST', '/bookings', { ...req, expectedPriceVnd }),
  myBookings: () => apiRequest<MyBookings>('GET', '/me/bookings'),
  cancel: (id: string) =>
    apiRequest<{ booking: MyBooking }>('POST', `/me/bookings/${encodeURIComponent(id)}/cancel`),
  requestDeletion: () =>
    apiRequest<{ deletionRequestedAt: string }>('POST', '/me/deletion-request'),
};

export type { SessionUser };
