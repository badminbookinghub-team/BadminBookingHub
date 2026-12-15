import type { Role } from './auth';
import { apiRequest } from './client';
import type { BookingStatus } from '../components/StatusBadge';

/** GET /admin/courts entry (spec 06). */
export interface AdminCourt {
  readonly id: string;
  readonly name: string;
  readonly location: string;
  readonly capacity: number;
  readonly surfaceType: string;
  readonly openTime: string;
  readonly closeTime: string;
  readonly status: 'ACTIVE' | 'INACTIVE';
}

export interface CourtInput {
  readonly name: string;
  readonly location: string;
  readonly capacity: number | string;
  readonly surfaceType: string;
}

/** A booking that blocks deactivation or lies outside new hours (UC-18, UC-19). */
export interface CourtBooking {
  readonly bookingId: string;
  readonly date: string;
  readonly startTime: string;
  readonly endTime: string;
  readonly customerName: string | null;
  readonly status: BookingStatus;
}

export interface PriceList {
  readonly courtId: string;
  readonly normal: number;
  readonly peak: number;
  readonly weekend: number;
  readonly peakStart: string;
  readonly peakEnd: string;
}

export interface Holiday {
  readonly date: string;
  readonly name: string | null;
}

export interface Account {
  readonly id: string;
  readonly fullName: string | null;
  readonly phone: string | null;
  readonly email: string | null;
  readonly role: Role;
  readonly deletionRequestedAt: string | null;
}

export interface DeletionRequest {
  readonly userId: string;
  readonly fullName: string | null;
  readonly phone: string | null;
  readonly email: string | null;
  readonly requestedAt: string;
  readonly activeBookings: number;
}

export interface NewAccount {
  readonly fullName: string;
  readonly phone: string;
  readonly email: string;
  readonly password: string;
  readonly role: Role;
  readonly consent: boolean;
}

export interface PolicySettings {
  readonly advanceWindowDays: number;
  readonly quotaMinutes: number;
  readonly cancellationDeadlineMinutes: number;
}

const court = (id: string) => `/admin/courts/${encodeURIComponent(id)}`;

export const adminApi = {
  courts: () => apiRequest<{ courts: AdminCourt[] }>('GET', '/admin/courts'),
  createCourt: (input: CourtInput) =>
    apiRequest<{ court: AdminCourt }>('POST', '/admin/courts', input),
  updateCourt: (id: string, input: CourtInput) =>
    apiRequest<{ court: AdminCourt }>('PATCH', court(id), input),
  hoursImpact: (id: string, openTime: string, closeTime: string) =>
    apiRequest<{ bookings: CourtBooking[] }>(
      'GET',
      `${court(id)}/opening-hours/impact?openTime=${encodeURIComponent(openTime)}&closeTime=${encodeURIComponent(closeTime)}`,
    ),
  changeHours: (id: string, openTime: string, closeTime: string) =>
    apiRequest<{ court: AdminCourt; keptBookings: CourtBooking[] }>(
      'PUT',
      `${court(id)}/opening-hours`,
      { openTime, closeTime },
    ),
  activate: (id: string) => apiRequest<{ court: AdminCourt }>('POST', `${court(id)}/activate`),
  deactivate: (id: string) => apiRequest<{ court: AdminCourt }>('POST', `${court(id)}/deactivate`),
  priceList: (id: string) => apiRequest<{ priceList: PriceList }>('GET', `${court(id)}/price-list`),
  savePriceList: (id: string, rates: { normal: unknown; peak: unknown; weekend: unknown }) =>
    apiRequest<{ priceList: PriceList }>('PUT', `${court(id)}/price-list`, rates),
  holidays: () => apiRequest<{ holidays: Holiday[] }>('GET', '/admin/public-holidays'),
  addHoliday: (date: string, name: string) =>
    apiRequest<{ holiday: Holiday }>('POST', '/admin/public-holidays', {
      date,
      ...(name.trim() === '' ? {} : { name: name.trim() }),
    }),
  removeHoliday: (date: string) =>
    apiRequest<undefined>('DELETE', `/admin/public-holidays/${encodeURIComponent(date)}`),
  users: () => apiRequest<{ users: Account[] }>('GET', '/admin/users'),
  createUser: (input: NewAccount) => apiRequest<{ user: Account }>('POST', '/admin/users', input),
  changeRole: (id: string, role: Role) =>
    apiRequest<{ user: Account }>('PATCH', `/admin/users/${encodeURIComponent(id)}/role`, { role }),
  deletionRequests: () =>
    apiRequest<{ requests: DeletionRequest[] }>('GET', '/admin/deletion-requests'),
  approveDeletion: (userId: string) =>
    apiRequest<{ user: Account }>(
      'POST',
      `/admin/deletion-requests/${encodeURIComponent(userId)}/approve`,
    ),
  settings: () => apiRequest<{ settings: PolicySettings }>('GET', '/admin/settings'),
  saveSettings: (values: { [K in keyof PolicySettings]: unknown }) =>
    apiRequest<{ settings: PolicySettings }>('PUT', '/admin/settings', values),
};
