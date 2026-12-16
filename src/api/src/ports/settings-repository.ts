import type { BookingPolicy } from '../domain/booking-policy.js';

/** The three values an Admin may change (FR-25). */
export interface AdminPolicyValues {
  readonly advanceWindowDays: number;
  readonly quotaMinutes: number;
  readonly cancellationDeadlineMinutes: number;
}

export interface StoredSettings {
  readonly policy: BookingPolicy;
  readonly updatedAt: Date;
}

/** The single booking_settings row (PA3 §5.2). */
export interface SettingsRepository {
  load(): Promise<StoredSettings>;
  saveAdminValues(values: AdminPolicyValues, now: Date): Promise<StoredSettings>;
}
