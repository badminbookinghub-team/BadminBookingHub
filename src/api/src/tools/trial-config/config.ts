/**
 * Spec 21 §2: the starting configuration of the trial environment (D-36). The PA4 accounts and courts
 * come from the same list as `db:seed`, so the two never drift apart.
 */
import { SEED_ACCOUNTS, SEED_COURTS, SEED_PASSWORD } from '../../adapters/pg/seed.js';
import { BookingPolicy } from '../../domain/booking-policy.js';
import { OpeningHours } from '../../domain/opening-hours.js';
import { DEFAULT_RATES } from '../../domain/pricing.js';
import type { Role } from '../../domain/types.js';

export interface DesiredRates {
  readonly normal: number;
  readonly peak: number;
  readonly weekend: number;
}

export interface DesiredCourt {
  readonly name: string;
  readonly location: string;
  readonly capacity: number;
  readonly surfaceType: string;
  readonly openTime: string;
  readonly closeTime: string;
  readonly rates: DesiredRates;
  readonly status: 'ACTIVE' | 'INACTIVE';
}

export interface DesiredAccount {
  readonly fullName: string;
  readonly phone: string;
  readonly email: string;
  readonly password: string;
  readonly role: Role;
}

export interface DesiredPolicy {
  readonly advanceWindowDays: number;
  readonly quotaMinutes: number;
  readonly cancellationDeadlineMinutes: number;
}

export interface DesiredHoliday {
  readonly date: string;
  readonly name: string;
}

export interface TrialConfig {
  readonly courts: readonly DesiredCourt[];
  readonly accounts: readonly DesiredAccount[];
  readonly policy: DesiredPolicy;
  readonly holidays: readonly DesiredHoliday[];
}

/** PA4 Table 2.5-C: every baseline court seats 4 players. */
const BASELINE_CAPACITY = 4;

/** What POST /admin/courts gives a new court (Court.create, PriceList.defaultFor). */
export const COURT_CREATION_DEFAULTS = {
  openTime: OpeningHours.DEFAULT.open.toString(),
  closeTime: OpeningHours.DEFAULT.close.toString(),
  rates: {
    normal: DEFAULT_RATES.NORMAL.vnd,
    peak: DEFAULT_RATES.PEAK.vnd,
    weekend: DEFAULT_RATES.WEEKEND.vnd,
  },
} as const satisfies Pick<DesiredCourt, 'openTime' | 'closeTime' | 'rates'>;

export const TRIAL_CONFIG: TrialConfig = {
  courts: SEED_COURTS.map((c) => ({
    name: c.name,
    location: c.location,
    capacity: BASELINE_CAPACITY,
    surfaceType: c.surfaceType,
    ...COURT_CREATION_DEFAULTS,
    status: c.status,
  })),
  accounts: SEED_ACCOUNTS.map((a) => ({
    fullName: a.fullName,
    phone: a.phone,
    email: a.email,
    password: SEED_PASSWORD,
    role: a.role,
  })),
  policy: {
    advanceWindowDays: BookingPolicy.DEFAULT.advanceWindowDays,
    quotaMinutes: BookingPolicy.DEFAULT.quotaMinutes,
    cancellationDeadlineMinutes: BookingPolicy.DEFAULT.cancellationDeadlineMinutes,
  },
  // D-36: only the public holidays fixed by the solar calendar; the lunar ones and the extra
  // National Day holiday are announced each year and added by the Admin.
  holidays: [
    { date: '2027-01-01', name: 'Tết Dương lịch' },
    { date: '2027-04-30', name: 'Ngày Giải phóng miền Nam, thống nhất đất nước' },
    { date: '2027-05-01', name: 'Ngày Quốc tế Lao động' },
    { date: '2027-09-02', name: 'Quốc khánh' },
  ],
};
