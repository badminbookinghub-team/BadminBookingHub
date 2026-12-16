import { LocalTime } from './opening-hours.js';
import { addMinutes } from './time.js';

/** The configurable values of the booking policy (PA3 §4.1 #7, table booking_settings). */
export interface BookingPolicyValues {
  readonly advanceWindowDays: number;
  readonly quotaMinutes: number;
  readonly cancellationDeadlineMinutes: number;
  readonly leadTimeMinutes: number;
  readonly minDurationMinutes: number;
  readonly slotMinutes: number;
  readonly checkInOpensBeforeMinutes: number;
  readonly checkInClosesAfterMinutes: number;
  readonly peakStart: LocalTime;
  readonly peakEnd: LocalTime;
  readonly depositRatePercent: number;
  readonly holdingMinutes: number;
}

/**
 * Immutable snapshot of the policy in effect for one request (BR-13). Validation of values that an
 * Admin enters belongs to SettingsService (module 05); this class derives the temporal bounds.
 */
export class BookingPolicy implements BookingPolicyValues {
  readonly advanceWindowDays: number;
  readonly quotaMinutes: number;
  readonly cancellationDeadlineMinutes: number;
  readonly leadTimeMinutes: number;
  readonly minDurationMinutes: number;
  readonly slotMinutes: number;
  readonly checkInOpensBeforeMinutes: number;
  readonly checkInClosesAfterMinutes: number;
  readonly peakStart: LocalTime;
  readonly peakEnd: LocalTime;
  readonly depositRatePercent: number;
  readonly holdingMinutes: number;

  private constructor(v: BookingPolicyValues) {
    this.advanceWindowDays = v.advanceWindowDays;
    this.quotaMinutes = v.quotaMinutes;
    this.cancellationDeadlineMinutes = v.cancellationDeadlineMinutes;
    this.leadTimeMinutes = v.leadTimeMinutes;
    this.minDurationMinutes = v.minDurationMinutes;
    this.slotMinutes = v.slotMinutes;
    this.checkInOpensBeforeMinutes = v.checkInOpensBeforeMinutes;
    this.checkInClosesAfterMinutes = v.checkInClosesAfterMinutes;
    this.peakStart = v.peakStart;
    this.peakEnd = v.peakEnd;
    this.depositRatePercent = v.depositRatePercent;
    this.holdingMinutes = v.holdingMinutes;
  }

  static create(values: BookingPolicyValues): BookingPolicy {
    return new BookingPolicy(values);
  }

  /** A copy with some values replaced, e.g. after an Admin policy change (FR-25). */
  with(changes: Partial<BookingPolicyValues>): BookingPolicy {
    return new BookingPolicy({ ...this.values(), ...changes });
  }

  values(): BookingPolicyValues {
    return {
      advanceWindowDays: this.advanceWindowDays,
      quotaMinutes: this.quotaMinutes,
      cancellationDeadlineMinutes: this.cancellationDeadlineMinutes,
      leadTimeMinutes: this.leadTimeMinutes,
      minDurationMinutes: this.minDurationMinutes,
      slotMinutes: this.slotMinutes,
      checkInOpensBeforeMinutes: this.checkInOpensBeforeMinutes,
      checkInClosesAfterMinutes: this.checkInClosesAfterMinutes,
      peakStart: this.peakStart,
      peakEnd: this.peakEnd,
      depositRatePercent: this.depositRatePercent,
      holdingMinutes: this.holdingMinutes,
    };
  }

  /** PA2 §5.3 defaults (BR-05 – BR-08, BR-15, BR-19, BR-21, BR-29). */
  static readonly DEFAULT = new BookingPolicy({
    advanceWindowDays: 14,
    quotaMinutes: 600,
    cancellationDeadlineMinutes: 360,
    leadTimeMinutes: 30,
    minDurationMinutes: 60,
    slotMinutes: 30,
    checkInOpensBeforeMinutes: 15,
    checkInClosesAfterMinutes: 25,
    peakStart: LocalTime.parse('17:00'),
    peakEnd: LocalTime.parse('21:00'),
    depositRatePercent: 30,
    holdingMinutes: 10,
  });

  /** First instant at which check-in is allowed (BR-29). */
  checkInOpensAt(start: Date): Date {
    return addMinutes(start, -this.checkInOpensBeforeMinutes);
  }

  /** Last instant at which check-in is allowed; No-show only strictly after it (BR-29, BR-30). */
  checkInClosesAt(start: Date): Date {
    return addMinutes(start, this.checkInClosesAfterMinutes);
  }

  /** Last instant at which a Player may cancel a Booked booking online (BR-08, inclusive). */
  cancellationDeadline(start: Date): Date {
    return addMinutes(start, -this.cancellationDeadlineMinutes);
  }
}
