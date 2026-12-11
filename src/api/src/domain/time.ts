/**
 * Venue time (BR-36, DECISIONS D-13): Asia/Ho_Chi_Minh is UTC+7 all year (no DST),
 * so local dates and times are derived with a fixed offset, independent of the process TZ.
 */
export const VENUE_TIME_ZONE = 'Asia/Ho_Chi_Minh';
const OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

const pad = (n: number): string => String(n).padStart(2, '0');

/** The instant shifted so that its UTC fields read as venue-local fields. */
const shifted = (instant: Date): Date => new Date(instant.getTime() + OFFSET_MS);

/** Venue-local calendar date, `YYYY-MM-DD`. */
export function localDateOf(instant: Date): string {
  const s = shifted(instant);
  return `${String(s.getUTCFullYear())}-${pad(s.getUTCMonth() + 1)}-${pad(s.getUTCDate())}`;
}

/** Minutes since venue-local midnight (may include fractions for non-whole minutes). */
export function minutesOfLocalDay(instant: Date): number {
  return (shifted(instant).getTime() % DAY_MS) / 60_000;
}

/** Venue-local day of week, 0 = Sunday … 6 = Saturday. */
export function localDayOfWeek(instant: Date): number {
  return shifted(instant).getUTCDay();
}

/** Venue-local time `HH:MM`. */
export function formatLocalTime(instant: Date): string {
  const s = shifted(instant);
  return `${pad(s.getUTCHours())}:${pad(s.getUTCMinutes())}`;
}

/** Validates a `YYYY-MM-DD` calendar date. */
export function isLocalDate(value: string): boolean {
  const m = DATE_PATTERN.exec(value);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return (
    d.getUTCFullYear() === Number(m[1]) &&
    d.getUTCMonth() === Number(m[2]) - 1 &&
    d.getUTCDate() === Number(m[3])
  );
}

/** Instant of venue-local midnight starting `date`. */
export function startOfLocalDay(date: string): Date {
  if (!isLocalDate(date)) {
    throw new RangeError(`Invalid local date: ${date}`);
  }
  return new Date(Date.parse(`${date}T00:00:00Z`) - OFFSET_MS);
}

/** Instant of `date` at venue-local `HH:MM`. */
export function atLocal(date: string, time: string): Date {
  const m = TIME_PATTERN.exec(time);
  if (!m) {
    throw new RangeError(`Invalid local time: ${time}`);
  }
  return new Date(startOfLocalDay(date).getTime() + (Number(m[1]) * 60 + Number(m[2])) * 60_000);
}

/** Adds whole calendar days to a `YYYY-MM-DD` date. */
export function addDays(date: string, days: number): string {
  return localDateOf(new Date(startOfLocalDay(date).getTime() + days * DAY_MS));
}

/** Adds minutes to an instant. */
export function addMinutes(instant: Date, minutes: number): Date {
  return new Date(instant.getTime() + minutes * 60_000);
}
