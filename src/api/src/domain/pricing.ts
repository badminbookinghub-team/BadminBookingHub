import type { BookingPolicy } from './booking-policy.js';
import { RuleViolationError, type RuleViolation } from './errors.js';
import { MSG } from './messages.js';
import { Money } from './money.js';
import { localDateOf, localDayOfWeek, minutesOfLocalDay } from './time.js';
import type { TimeRange } from './time-range.js';

export const PRICE_BANDS = ['NORMAL', 'PEAK', 'WEEKEND'] as const;
export type PriceBand = (typeof PRICE_BANDS)[number];

export type Rates = Readonly<Record<PriceBand, Money>>;

/** Largest even value of the INTEGER column hourly_rate_vnd (D-23). */
export const MAX_RATE_VND = 2_147_483_646;

/** BR-16 default hourly rates. */
export const DEFAULT_RATES: Rates = {
  NORMAL: Money.of(80_000),
  PEAK: Money.of(120_000),
  WEEKEND: Money.of(120_000),
};

/** Hourly rates of one court (PA3 PriceList). */
export class PriceList {
  constructor(
    readonly courtId: string,
    readonly rates: Rates,
  ) {}

  static defaultFor(courtId: string): PriceList {
    return new PriceList(courtId, DEFAULT_RATES);
  }

  rateOf(band: PriceBand): Money {
    return this.rates[band];
  }
}

/** Raw Admin input for the three rates (UC-20 step 3). */
export interface RatesInput {
  readonly normal: unknown;
  readonly peak: unknown;
  readonly weekend: unknown;
}

const FIELD_OF: Readonly<Record<PriceBand, keyof RatesInput>> = {
  NORMAL: 'normal',
  PEAK: 'peak',
  WEEKEND: 'weekend',
};

/** UC-20 step 4, PA3 §8, EP-28: a positive even whole number of VND; all fields reported at once. */
export function validateRates(input: RatesInput): Rates {
  const violations: RuleViolation[] = [];
  const rates: Partial<Record<PriceBand, Money>> = {};
  for (const band of PRICE_BANDS) {
    const field = FIELD_OF[band];
    const raw = input[field];
    if (typeof raw !== 'number' || !Number.isFinite(raw)) {
      violations.push({ code: 'NUMBER_REQUIRED', message: MSG.numberRequired, field });
    } else if (!Number.isInteger(raw) || raw < 2 || raw > MAX_RATE_VND || raw % 2 !== 0) {
      violations.push({ code: 'RATE_INVALID', message: MSG.rateInvalid, field });
    } else {
      rates[band] = Money.of(raw);
    }
  }
  const { NORMAL, PEAK, WEEKEND } = rates;
  if (
    violations.length > 0 ||
    NORMAL === undefined ||
    PEAK === undefined ||
    WEEKEND === undefined
  ) {
    throw new RuleViolationError(violations);
  }
  return { NORMAL, PEAK, WEEKEND };
}

/** UC-07 step 5 / DT-4: Weekend (Sat, Sun, holiday) → Peak (peak period) → Normal. */
export function priceBandOf(
  blockStart: Date,
  holidays: ReadonlySet<string>,
  policy: BookingPolicy,
): PriceBand {
  const day = localDayOfWeek(blockStart);
  if (day === 0 || day === 6 || holidays.has(localDateOf(blockStart))) {
    return 'WEEKEND';
  }
  const minute = minutesOfLocalDay(blockStart);
  if (minute >= policy.peakStart.minutes && minute < policy.peakEnd.minutes) {
    return 'PEAK';
  }
  return 'NORMAL';
}

/** UC-07 steps 4 – 7, BR-17: sum of half the hourly rate of every 30-minute block. */
export function calculatePrice(
  range: TimeRange,
  priceList: PriceList,
  holidays: ReadonlySet<string>,
  policy: BookingPolicy,
): Money {
  return range
    .split(policy.slotMinutes)
    .reduce(
      (total, block) =>
        total.plus(
          Money.of(
            (priceList.rateOf(priceBandOf(block.start, holidays, policy)).vnd *
              policy.slotMinutes) /
              60,
          ),
        ),
      Money.ZERO,
    );
}

/** One row of the grouped price breakdown (PA3 SCR-05 row 3). */
export interface PriceLine {
  readonly band: PriceBand;
  readonly start: Date;
  readonly end: Date;
  readonly blocks: number;
  readonly hourlyRate: Money;
  readonly amount: Money;
}

/** Consecutive blocks of the same band grouped into one line; the amounts sum to `calculatePrice`. */
export function priceBreakdown(
  range: TimeRange,
  priceList: PriceList,
  holidays: ReadonlySet<string>,
  policy: BookingPolicy,
): PriceLine[] {
  const lines: PriceLine[] = [];
  for (const block of range.split(policy.slotMinutes)) {
    const band = priceBandOf(block.start, holidays, policy);
    const rate = priceList.rateOf(band);
    const amount = Money.of((rate.vnd * policy.slotMinutes) / 60);
    const last = lines.at(-1);
    if (last?.band === band && last.end.getTime() === block.start.getTime()) {
      lines[lines.length - 1] = {
        ...last,
        end: block.end,
        blocks: last.blocks + 1,
        amount: last.amount.plus(amount),
      };
    } else {
      lines.push({ band, start: block.start, end: block.end, blocks: 1, hourlyRate: rate, amount });
    }
  }
  return lines;
}
