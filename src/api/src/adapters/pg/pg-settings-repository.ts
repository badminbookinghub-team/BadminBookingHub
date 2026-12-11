import { BookingPolicy } from '../../domain/booking-policy.js';
import { LocalTime } from '../../domain/opening-hours.js';
import type {
  AdminPolicyValues,
  SettingsRepository,
  StoredSettings,
} from '../../ports/settings-repository.js';
import type { PgUnitOfWork } from './pg-unit-of-work.js';

interface SettingsRow {
  advance_window_days: number;
  quota_minutes: number;
  cancellation_deadline_min: number;
  lead_time_minutes: number;
  min_duration_minutes: number;
  slot_minutes: number;
  check_in_opens_before_min: number;
  check_in_closes_after_min: number;
  peak_start: string;
  peak_end: string;
  deposit_rate_percent: number;
  holding_minutes: number;
  updated_at: Date;
}

const COLUMNS = `advance_window_days, quota_minutes, cancellation_deadline_min, lead_time_minutes,
  min_duration_minutes, slot_minutes, check_in_opens_before_min, check_in_closes_after_min,
  to_char(peak_start, 'HH24:MI') AS peak_start, to_char(peak_end, 'HH24:MI') AS peak_end,
  deposit_rate_percent, holding_minutes, updated_at`;

function toStored(row: SettingsRow | undefined): StoredSettings {
  if (row === undefined) {
    // Migration 001 inserts the row; its absence is a deployment fault, not a user error.
    throw new Error('booking_settings row 1 is missing');
  }
  return {
    policy: BookingPolicy.create({
      advanceWindowDays: row.advance_window_days,
      quotaMinutes: row.quota_minutes,
      cancellationDeadlineMinutes: row.cancellation_deadline_min,
      leadTimeMinutes: row.lead_time_minutes,
      minDurationMinutes: row.min_duration_minutes,
      slotMinutes: row.slot_minutes,
      checkInOpensBeforeMinutes: row.check_in_opens_before_min,
      checkInClosesAfterMinutes: row.check_in_closes_after_min,
      peakStart: LocalTime.parse(row.peak_start),
      peakEnd: LocalTime.parse(row.peak_end),
      depositRatePercent: row.deposit_rate_percent,
      holdingMinutes: row.holding_minutes,
    }),
    updatedAt: row.updated_at,
  };
}

/** PostgreSQL implementation of SettingsRepository. */
export class PgSettingsRepository implements SettingsRepository {
  constructor(private readonly uow: PgUnitOfWork) {}

  async load(): Promise<StoredSettings> {
    const { rows } = await this.uow
      .db()
      .query<SettingsRow>(`SELECT ${COLUMNS} FROM booking_settings WHERE settings_id = 1`);
    return toStored(rows[0]);
  }

  async saveAdminValues(values: AdminPolicyValues, now: Date): Promise<StoredSettings> {
    const { rows } = await this.uow.db().query<SettingsRow>(
      `UPDATE booking_settings
          SET advance_window_days = $1, quota_minutes = $2, cancellation_deadline_min = $3, updated_at = $4
        WHERE settings_id = 1
        RETURNING ${COLUMNS}`,
      [values.advanceWindowDays, values.quotaMinutes, values.cancellationDeadlineMinutes, now],
    );
    return toStored(rows[0]);
  }
}
