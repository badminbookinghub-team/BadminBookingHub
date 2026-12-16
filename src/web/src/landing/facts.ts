/**
 * Spec 20 §2: the landing page's facts come from the same public API the booking screens read
 * (GET /courts, GET /booking-policy). The page ships with the system's default values (D-35);
 * this module replaces them with the venue's current ones and leaves them in place when the
 * API has nothing to say (no Active court yet, or the request failed).
 */
import type { CatalogCourt, PublicPolicy } from '../api/player';
import { formatDuration, formatVnd, fromMinutes, toMinutes } from '../i18n/format';

/** The `data-fact` names the landing page marks; each maps to the text it shows. */
export type FactName =
  | 'rate-normal'
  | 'rate-peak'
  | 'rate-weekend'
  | 'hours'
  | 'open-time'
  | 'close-time'
  | 'advance-days'
  | 'min-duration'
  | 'cancel-deadline';

export type LandingFacts = Partial<Record<FactName, string>>;

const lowest = (values: readonly number[]): number => Math.min(...values);

/** 80000 → "80.000": `formatVnd` without the unit. */
const amount = (value: number): string => formatVnd(value).replace(' VND', '');

/** Facts from the Active courts: the lowest rate of each band and the widest opening hours. */
export function courtFacts(courts: readonly CatalogCourt[]): LandingFacts {
  if (courts.length === 0) return {};
  const normal = lowest(courts.map((c) => c.rates.normal));
  const peak = lowest(courts.map((c) => c.rates.peak));
  const weekend = lowest(courts.map((c) => c.rates.weekend));
  const open = fromMinutes(lowest(courts.map((c) => toMinutes(c.openTime))));
  const close = fromMinutes(Math.max(...courts.map((c) => toMinutes(c.closeTime))));
  return {
    // D-43: the rate card of the Penpot frame carries the unit in its title ("Giá theo giờ, VND"),
    // so the three figures under it are grouped amounts without it. The frame shows no "from" price,
    // so `rate-from` is gone with the sentence that held it.
    'rate-normal': amount(normal),
    'rate-peak': amount(peak),
    'rate-weekend': amount(weekend),
    hours: `${open}–${close}`,
    'open-time': open,
    'close-time': close,
  };
}

/** Facts from the booking policy (UC-23): how far ahead, the shortest booking, the free-cancellation deadline. */
export function policyFacts(policy: PublicPolicy): LandingFacts {
  return {
    'advance-days': `${String(policy.advanceWindowDays)} ngày`,
    'min-duration': formatDuration(policy.minDurationMinutes),
    'cancel-deadline': formatDuration(policy.cancellationDeadlineMinutes),
  };
}

/** Writes each known fact into every element marked with its `data-fact` name; unknown ones stay as shipped. */
export function applyFacts(root: ParentNode, facts: LandingFacts): void {
  for (const el of root.querySelectorAll<HTMLElement>('[data-fact]')) {
    const value = facts[el.dataset.fact as FactName];
    if (value !== undefined) el.textContent = value;
  }
}
