import { RuleViolationError, type RuleViolation } from '../../domain/errors.js';
import { MSG } from '../../domain/messages.js';
import { LocalTime } from '../../domain/opening-hours.js';
import { atLocal, isLocalDate } from '../../domain/time.js';
import { TimeRange } from '../../domain/time-range.js';

/** Raw booking request from the client: court, venue date and HH:MM times (D-13). */
export interface BookingRequestInput {
  readonly courtId: unknown;
  readonly date: unknown;
  readonly startTime: unknown;
  readonly endTime: unknown;
}

export interface BookingRequest {
  readonly courtId: string;
  readonly range: TimeRange;
}

/** Parses the request; a non-positive duration fails the BR-02 duration rule. */
export function parseBookingRequest(input: BookingRequestInput): BookingRequest {
  const violations: RuleViolation[] = [];
  const date = typeof input.date === 'string' && isLocalDate(input.date) ? input.date : null;
  if (date === null)
    violations.push({ code: 'DATE_INVALID', message: MSG.dateInvalid, field: 'date' });
  const time = (raw: unknown, field: string): string | null => {
    if (typeof raw === 'string' && LocalTime.isValid(raw)) return raw;
    violations.push({ code: 'TIME_INVALID', message: MSG.timeInvalid, field });
    return null;
  };
  const start = time(input.startTime, 'startTime');
  const end = time(input.endTime, 'endTime');
  if (date === null || start === null || end === null) throw new RuleViolationError(violations);
  const startAt = atLocal(date, start);
  const endAt = atLocal(date, end);
  if (endAt <= startAt) {
    throw RuleViolationError.single('DURATION_INVALID', MSG.durationInvalid);
  }
  return {
    courtId: typeof input.courtId === 'string' ? input.courtId : '',
    range: new TimeRange(startAt, endAt),
  };
}
