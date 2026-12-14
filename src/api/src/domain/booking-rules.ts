import type { BookingPolicy } from './booking-policy.js';
import type { RuleViolation } from './errors.js';
import { MSG } from './messages.js';
import type { OpeningHours } from './opening-hours.js';
import { addDays, formatLocalTime, localDateOf } from './time.js';
import type { TimeRange } from './time-range.js';

/** Context of one booking check (UC-08 step 2: values in effect at this moment). */
export interface OnlineRuleContext {
  readonly range: TimeRange;
  readonly openingHours: OpeningHours;
  readonly policy: BookingPolicy;
  readonly now: Date;
  /** Minutes of the Player's upcoming online bookings (BR-07); 0 for walk-in. */
  readonly upcomingMinutes: number;
}

/** One rule of the booking-creation strategy set (PA3 BookingRule). */
export type BookingRule = (ctx: OnlineRuleContext) => RuleViolation | null;

const MINUTE = 60_000;

/** "1", "1,5": hours with the Vietnamese decimal comma (D-25). */
export function formatHours(minutes: number): string {
  const hours = minutes / 60;
  return Number.isInteger(hours) ? String(hours) : hours.toFixed(1).replace('.', ',');
}

/** First instant on the slot grid that is at least `leadMinutes` after `now` (UC-08 A5). */
export function earliestStart(now: Date, leadMinutes: number, slotMinutes: number): Date {
  const step = slotMinutes * MINUTE;
  return new Date(Math.ceil((now.getTime() + leadMinutes * MINUTE) / step) * step);
}

/** BR-01: the whole range inside the court's opening hours; ending at closing time is allowed. */
export const withinOpeningHours: BookingRule = ({ range, openingHours }) =>
  openingHours.contains(range)
    ? null
    : { code: 'OUTSIDE_OPENING_HOURS', message: MSG.outsideOpeningHours };

/** BR-02: the start is on the hour or half hour. */
export const startOnGrid: BookingRule = ({ range, policy }) =>
  range.start.getTime() % (policy.slotMinutes * MINUTE) === 0
    ? null
    : { code: 'START_NOT_ON_GRID', message: MSG.startNotOnGrid };

/** BR-02: at least the minimum duration, in steps of the slot length. */
export const durationAllowed: BookingRule = ({ range, policy }) => {
  const minutes = range.durationMinutes();
  return minutes >= policy.minDurationMinutes && minutes % policy.slotMinutes === 0
    ? null
    : { code: 'DURATION_INVALID', message: MSG.durationInvalid };
};

/** BR-05: the start is at least the lead time after now. */
export const leadTimeRespected: BookingRule = ({ range, policy, now }) => {
  if (range.start.getTime() - now.getTime() >= policy.leadTimeMinutes * MINUTE) return null;
  const earliest = earliestStart(now, policy.leadTimeMinutes, policy.slotMinutes);
  return {
    code: 'LEAD_TIME',
    message: MSG.leadTimeTooShort,
    details: { earliestStart: `${localDateOf(earliest)}T${formatLocalTime(earliest)}` },
  };
};

/** BR-05: the booking date is no later than today + N days (venue dates). */
export const withinAdvanceWindow: BookingRule = ({ range, policy, now }) =>
  localDateOf(range.start) <= addDays(localDateOf(now), policy.advanceWindowDays)
    ? null
    : { code: 'ADVANCE_WINDOW', message: MSG.beyondAdvanceWindow(policy.advanceWindowDays) };

/** BR-06, BR-07: upcoming + requested must stay within the quota. */
export const withinQuota: BookingRule = ({ range, policy, upcomingMinutes }) => {
  if (upcomingMinutes + range.durationMinutes() <= policy.quotaMinutes) return null;
  const remaining = policy.quotaMinutes - upcomingMinutes;
  return remaining > 0
    ? { code: 'QUOTA_EXCEEDED', message: MSG.quotaRemaining(formatHours(remaining)) }
    : { code: 'QUOTA_REACHED', message: MSG.quotaReached(formatHours(policy.quotaMinutes)) };
};

/** BR-11: a walk-in booking is for today only (venue date). */
export const walkInToday: BookingRule = ({ range, now }) =>
  localDateOf(range.start) === localDateOf(now)
    ? null
    : { code: 'WALK_IN_TODAY_ONLY', message: MSG.walkInTodayOnly };

/** BR-12: a walk-in booking does not start before now. */
export const startNotBeforeNow: BookingRule = ({ range, now }) =>
  range.start >= now ? null : { code: 'START_BEFORE_NOW', message: MSG.startBeforeNow };

/** The WALK_IN rule set in UC-15 A1 order; no lead time, window or quota (BR-11). */
export const WALK_IN_RULES: readonly BookingRule[] = [
  withinOpeningHours,
  startOnGrid,
  durationAllowed,
  walkInToday,
  startNotBeforeNow,
];

/** The ONLINE rule set in UC-08 order (steps 3 – 8). */
export const ONLINE_RULES: readonly BookingRule[] = [
  withinOpeningHours,
  startOnGrid,
  durationAllowed,
  leadTimeRespected,
  withinAdvanceWindow,
  withinQuota,
];

/** Returns the first violated rule, or null when all rules pass. */
export function firstViolation(
  rules: readonly BookingRule[],
  ctx: OnlineRuleContext,
): RuleViolation | null {
  for (const rule of rules) {
    const violation = rule(ctx);
    if (violation !== null) return violation;
  }
  return null;
}
