import type { TimeRange } from './time-range.js';
import { localDateOf, startOfLocalDay } from './time.js';

const PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Venue-local wall-clock time `HH:MM` (00:00 – 23:59). */
export class LocalTime {
  private constructor(readonly minutes: number) {}

  static parse(value: string): LocalTime {
    const m = PATTERN.exec(value);
    if (!m) {
      throw new RangeError(`Invalid time, expected HH:MM: ${value}`);
    }
    return new LocalTime(Number(m[1]) * 60 + Number(m[2]));
  }

  static isValid(value: string): boolean {
    return PATTERN.test(value);
  }

  toString(): string {
    const h = Math.floor(this.minutes / 60);
    return `${String(h).padStart(2, '0')}:${String(this.minutes % 60).padStart(2, '0')}`;
  }
}

/** Daily opening window [open, close] of a court (BR-01; default 05:00–23:00). */
export class OpeningHours {
  constructor(
    readonly open: LocalTime,
    readonly close: LocalTime,
  ) {
    if (close.minutes <= open.minutes) {
      throw new RangeError('Opening hours require close > open');
    }
  }

  static readonly DEFAULT = new OpeningHours(LocalTime.parse('05:00'), LocalTime.parse('23:00'));

  /** True iff the whole range lies on one local day between open and close; ending at close is allowed. */
  contains(range: TimeRange): boolean {
    const dayStart = startOfLocalDay(localDateOf(range.start)).getTime();
    const startMin = (range.start.getTime() - dayStart) / 60_000;
    const endMin = (range.end.getTime() - dayStart) / 60_000;
    return startMin >= this.open.minutes && endMin <= this.close.minutes;
  }
}
