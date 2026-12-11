import { RuleViolationError, type RuleViolation } from './errors.js';
import { MSG } from './messages.js';
import { LocalTime, OpeningHours } from './opening-hours.js';

export const COURT_STATUSES = ['ACTIVE', 'INACTIVE'] as const;
export type CourtStatus = (typeof COURT_STATUSES)[number];

/** Descriptive court data entered by the Admin (UC-17). */
export interface CourtData {
  readonly name: string;
  readonly location: string;
  readonly capacity: number;
  readonly surfaceType: string;
}

/** Raw input: values of the wrong type are reported with the field's message (NFR-09). */
export interface CourtDataInput {
  readonly name: unknown;
  readonly location: unknown;
  readonly capacity: unknown;
  readonly surfaceType: unknown;
}

export interface CourtSnapshot extends CourtData {
  readonly id: string;
  readonly status: CourtStatus;
  readonly openingHours: OpeningHours;
}

const SMALLINT_MAX = 32_767;

function text(
  raw: unknown,
  field: string,
  max: number,
  required: string,
  tooLong: string,
  out: RuleViolation[],
): string {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (value === '') {
    out.push({ code: 'REQUIRED', message: required, field });
  } else if (Array.from(value).length > max) {
    // VARCHAR(n) in PostgreSQL counts code points.
    out.push({ code: 'TOO_LONG', message: tooLong, field });
  }
  return value;
}

/** Validates court data, reporting every invalid field at once (UC-17 A2, PA3 §5.2 limits). */
export function validateCourtData(input: CourtDataInput): CourtData {
  const violations: RuleViolation[] = [];
  const name = text(
    input.name,
    'name',
    100,
    MSG.courtNameRequired,
    MSG.courtNameTooLong,
    violations,
  );
  const location = text(
    input.location,
    'location',
    150,
    MSG.courtLocationRequired,
    MSG.courtLocationTooLong,
    violations,
  );
  const capacity = input.capacity;
  const capacityOk =
    typeof capacity === 'number' &&
    Number.isInteger(capacity) &&
    capacity >= 1 &&
    capacity <= SMALLINT_MAX;
  if (!capacityOk) {
    violations.push({
      code: 'CAPACITY_INVALID',
      message: MSG.courtCapacityInvalid,
      field: 'capacity',
    });
  }
  const surfaceType = text(
    input.surfaceType,
    'surfaceType',
    80,
    MSG.courtSurfaceRequired,
    MSG.courtSurfaceTooLong,
    violations,
  );
  if (violations.length > 0 || typeof capacity !== 'number') {
    throw new RuleViolationError(violations);
  }
  return { name, location, capacity, surfaceType };
}

/** Parses Admin-entered opening hours (UC-18 step 4). */
export function parseOpeningHours(openTime: unknown, closeTime: unknown): OpeningHours {
  const violations: RuleViolation[] = [];
  const open =
    typeof openTime === 'string' && LocalTime.isValid(openTime) ? LocalTime.parse(openTime) : null;
  const close =
    typeof closeTime === 'string' && LocalTime.isValid(closeTime)
      ? LocalTime.parse(closeTime)
      : null;
  if (open === null)
    violations.push({ code: 'TIME_INVALID', message: MSG.timeInvalid, field: 'openTime' });
  if (close === null)
    violations.push({ code: 'TIME_INVALID', message: MSG.timeInvalid, field: 'closeTime' });
  if (open === null || close === null) throw new RuleViolationError(violations);
  if (close.minutes <= open.minutes) {
    throw RuleViolationError.single('CLOSE_BEFORE_OPEN', MSG.closeBeforeOpen, 'closeTime');
  }
  return new OpeningHours(open, close);
}

/** A badminton court with status and daily opening hours (PA3 C3). */
export class Court {
  private constructor(private state: CourtSnapshot) {}

  /** UC-17: a new court is Active with the default hours 05:00 – 23:00 (BR-01). */
  static create(id: string, input: CourtDataInput): Court {
    return new Court({
      id,
      ...validateCourtData(input),
      status: 'ACTIVE',
      openingHours: OpeningHours.DEFAULT,
    });
  }

  static reconstitute(snapshot: CourtSnapshot): Court {
    return new Court(snapshot);
  }

  get id(): string {
    return this.state.id;
  }

  getDetails(): CourtData {
    const { name, location, capacity, surfaceType } = this.state;
    return { name, location, capacity, surfaceType };
  }

  getStatus(): CourtStatus {
    return this.state.status;
  }

  getOpeningHours(): OpeningHours {
    return this.state.openingHours;
  }

  isBookable(): boolean {
    return this.state.status === 'ACTIVE';
  }

  updateDetails(input: CourtDataInput): void {
    this.state = { ...this.state, ...validateCourtData(input) };
  }

  /** UC-18: existing bookings keep their times (BR-13). */
  changeOpeningHours(hours: OpeningHours): void {
    this.state = { ...this.state, openingHours: hours };
  }

  activate(): void {
    this.state = { ...this.state, status: 'ACTIVE' };
  }

  /** BR-14: refused while any booking that has not ended is Pending payment, Booked or Checked-in. */
  deactivate(activeBookingCount: number): void {
    if (activeBookingCount > 0) {
      throw RuleViolationError.single('COURT_HAS_ACTIVE_BOOKINGS', MSG.courtHasActiveBookings);
    }
    this.state = { ...this.state, status: 'INACTIVE' };
  }

  toSnapshot(): CourtSnapshot {
    return this.state;
  }
}
