import type { BookingPolicy } from '../../domain/booking-policy.js';
import { RuleViolationError, type RuleViolation } from '../../domain/errors.js';
import { MSG } from '../../domain/messages.js';
import { formatLocalTime, localDateOf } from '../../domain/time.js';
import type { Clock } from '../../ports/clock.js';
import type {
  AdminPolicyValues,
  SettingsRepository,
  StoredSettings,
} from '../../ports/settings-repository.js';

/** Largest value of the SMALLINT columns (D-21). */
const SMALLINT_MAX = 32_767;

export interface AdminSettingsView extends AdminPolicyValues {
  readonly updatedAt: string;
}

/** Raw request values: anything that is not a number is reported as missing. */
export interface AdminPolicyInput {
  readonly advanceWindowDays: unknown;
  readonly quotaMinutes: unknown;
  readonly cancellationDeadlineMinutes: unknown;
}

interface FieldRule {
  readonly field: keyof AdminPolicyValues;
  readonly code: string;
  readonly message: string;
  readonly valid: (n: number) => boolean;
}

/** EP-29 and the §5.2 CHECK constraints. */
const RULES: readonly FieldRule[] = [
  {
    field: 'advanceWindowDays',
    code: 'ADVANCE_WINDOW_INVALID',
    message: MSG.advanceWindowInvalid,
    valid: (n) => n >= 1,
  },
  {
    field: 'quotaMinutes',
    code: 'QUOTA_INVALID',
    message: MSG.quotaInvalid,
    valid: (n) => n >= 60 && n % 30 === 0,
  },
  {
    field: 'cancellationDeadlineMinutes',
    code: 'CANCELLATION_DEADLINE_INVALID',
    message: MSG.cancellationDeadlineInvalid,
    valid: (n) => n >= 0,
  },
];

const view = (s: StoredSettings): AdminSettingsView => ({
  advanceWindowDays: s.policy.advanceWindowDays,
  quotaMinutes: s.policy.quotaMinutes,
  cancellationDeadlineMinutes: s.policy.cancellationDeadlineMinutes,
  updatedAt: s.updatedAt.toISOString(),
});

/** Reads and updates the configurable policy thresholds (PA3 SettingsService; UC-23). */
/** Policy values the booking screens show or pre-check, plus the venue clock (D-30). */
export interface PublicPolicyView {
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
  /** Peak period, shown on SCR-04 as the peak band; prices still come from the quote (D-39). */
  readonly peakStart: string;
  readonly peakEnd: string;
}

export class SettingsService {
  constructor(
    private readonly settings: SettingsRepository,
    private readonly clock: Clock,
  ) {}

  /** SCR-04 / SCR-05 / SCR-09: values shown to users; the server still enforces them (D-30). */
  async publicView(): Promise<PublicPolicyView> {
    const p = await this.currentPolicy();
    const now = this.clock.now();
    return {
      now: now.toISOString(),
      today: localDateOf(now),
      currentTime: formatLocalTime(now),
      advanceWindowDays: p.advanceWindowDays,
      quotaMinutes: p.quotaMinutes,
      cancellationDeadlineMinutes: p.cancellationDeadlineMinutes,
      leadTimeMinutes: p.leadTimeMinutes,
      minDurationMinutes: p.minDurationMinutes,
      slotMinutes: p.slotMinutes,
      checkInOpensBeforeMinutes: p.checkInOpensBeforeMinutes,
      checkInClosesAfterMinutes: p.checkInClosesAfterMinutes,
      peakStart: p.peakStart.toString(),
      peakEnd: p.peakEnd.toString(),
    };
  }

  /** The policy in effect for this request; read every time so changes apply at once (BR-13). */
  async currentPolicy(): Promise<BookingPolicy> {
    return (await this.settings.load()).policy;
  }

  async adminView(): Promise<AdminSettingsView> {
    return view(await this.settings.load());
  }

  /** UC-23 steps 4 – 8: all three values are checked together; nothing is saved on any error. */
  async updateAdminPolicy(input: AdminPolicyInput): Promise<AdminSettingsView> {
    const violations: RuleViolation[] = [];
    const values: Partial<Record<keyof AdminPolicyValues, number>> = {};
    for (const rule of RULES) {
      const raw = input[rule.field];
      if (typeof raw !== 'number' || !Number.isFinite(raw)) {
        violations.push({
          code: 'NUMBER_REQUIRED',
          message: MSG.numberRequired,
          field: rule.field,
        });
      } else if (!Number.isInteger(raw) || raw > SMALLINT_MAX || !rule.valid(raw)) {
        violations.push({ code: rule.code, message: rule.message, field: rule.field });
      } else {
        values[rule.field] = raw;
      }
    }
    const { advanceWindowDays, quotaMinutes, cancellationDeadlineMinutes } = values;
    if (
      violations.length > 0 ||
      advanceWindowDays === undefined ||
      quotaMinutes === undefined ||
      cancellationDeadlineMinutes === undefined
    ) {
      throw new RuleViolationError(violations);
    }
    const saved = await this.settings.saveAdminValues(
      { advanceWindowDays, quotaMinutes, cancellationDeadlineMinutes },
      this.clock.now(),
    );
    return view(saved);
  }
}
