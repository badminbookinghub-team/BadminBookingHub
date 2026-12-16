/**
 * Spec 21 §3: compares the starting configuration with what the trial already holds. It only adds
 * what is missing; anything that exists and differs is reported, never changed.
 */
import type {
  DesiredAccount,
  DesiredCourt,
  DesiredHoliday,
  DesiredPolicy,
  DesiredRates,
  TrialConfig,
} from './config.js';

/** A court as GET /admin/courts lists it, with its rates from GET .../price-list. */
export interface CurrentCourt {
  readonly id: string;
  readonly name: string;
  readonly location: string;
  readonly capacity: number;
  readonly surfaceType: string;
  readonly openTime: string;
  readonly closeTime: string;
  readonly status: 'ACTIVE' | 'INACTIVE';
  readonly rates: DesiredRates;
}

export interface CurrentAccount {
  readonly email: string | null;
  readonly role: string;
}

export interface CurrentState {
  readonly courts: readonly CurrentCourt[];
  readonly accounts: readonly CurrentAccount[];
  readonly policy: DesiredPolicy;
  readonly holidays: readonly { readonly date: string }[];
}

/**
 * One write. The court steps after `create court` name the court, because its id only exists once it
 * has been created.
 */
export type Step =
  | { readonly kind: 'create court'; readonly court: DesiredCourt }
  | { readonly kind: 'set opening hours'; readonly court: DesiredCourt }
  | { readonly kind: 'set prices'; readonly court: DesiredCourt }
  | { readonly kind: 'deactivate'; readonly court: DesiredCourt }
  | { readonly kind: 'create account'; readonly account: DesiredAccount }
  | { readonly kind: 'add holiday'; readonly holiday: DesiredHoliday };

export interface Plan {
  readonly steps: readonly Step[];
  /** Existing values that differ from the starting configuration; left as they are. */
  readonly differences: readonly string[];
}

/** The defaults a court is created with (Court.create, PriceList.defaultFor). */
export interface CreationDefaults {
  readonly openTime: string;
  readonly closeTime: string;
  readonly rates: DesiredRates;
}

const sameRates = (a: DesiredRates, b: DesiredRates): boolean =>
  a.normal === b.normal && a.peak === b.peak && a.weekend === b.weekend;

const rates = (r: DesiredRates): string =>
  `${String(r.normal)}/${String(r.peak)}/${String(r.weekend)}`;

const normalisedEmail = (email: string): string => email.trim().toLowerCase();

function courtDifferences(want: DesiredCourt, have: CurrentCourt): string[] {
  const out: string[] = [];
  const at = `Sân "${want.name}"`;
  const fields = ['location', 'capacity', 'surfaceType', 'status'] as const;
  for (const field of fields) {
    if (want[field] !== have[field]) {
      out.push(`${at}: ${field} là ${String(have[field])}, cấu hình mẫu là ${String(want[field])}`);
    }
  }
  if (want.openTime !== have.openTime || want.closeTime !== have.closeTime) {
    out.push(
      `${at}: giờ mở cửa ${have.openTime}–${have.closeTime}, cấu hình mẫu ${want.openTime}–${want.closeTime}`,
    );
  }
  if (!sameRates(want.rates, have.rates)) {
    out.push(`${at}: giá ${rates(have.rates)}, cấu hình mẫu ${rates(want.rates)}`);
  }
  return out;
}

function planCourts(
  desired: readonly DesiredCourt[],
  current: readonly CurrentCourt[],
  defaults: CreationDefaults,
): Plan {
  const steps: Step[] = [];
  const differences: string[] = [];
  const byName = new Map(current.map((c) => [c.name, c]));
  for (const court of desired) {
    const have = byName.get(court.name);
    if (have !== undefined) {
      differences.push(...courtDifferences(court, have));
      continue;
    }
    steps.push({ kind: 'create court', court });
    if (court.openTime !== defaults.openTime || court.closeTime !== defaults.closeTime) {
      steps.push({ kind: 'set opening hours', court });
    }
    if (!sameRates(court.rates, defaults.rates)) steps.push({ kind: 'set prices', court });
    if (court.status === 'INACTIVE') steps.push({ kind: 'deactivate', court });
  }
  return { steps, differences };
}

function planAccounts(
  desired: readonly DesiredAccount[],
  current: readonly CurrentAccount[],
): Plan {
  const steps: Step[] = [];
  const differences: string[] = [];
  const byEmail = new Map(
    current.flatMap((a) => (a.email === null ? [] : [[normalisedEmail(a.email), a] as const])),
  );
  for (const account of desired) {
    const have = byEmail.get(normalisedEmail(account.email));
    if (have === undefined) {
      steps.push({ kind: 'create account', account });
    } else if (have.role !== account.role) {
      differences.push(
        `Tài khoản ${account.email}: vai trò ${have.role}, cấu hình mẫu ${account.role}`,
      );
    }
  }
  return { steps, differences };
}

function policyDifferences(want: DesiredPolicy, have: DesiredPolicy): string[] {
  const fields = ['advanceWindowDays', 'quotaMinutes', 'cancellationDeadlineMinutes'] as const;
  return fields
    .filter((field) => want[field] !== have[field])
    .map(
      (field) => `Chính sách ${field}: ${String(have[field])}, cấu hình mẫu ${String(want[field])}`,
    );
}

export function planTrialConfig(
  desired: TrialConfig,
  current: CurrentState,
  defaults: CreationDefaults,
): Plan {
  const courts = planCourts(desired.courts, current.courts, defaults);
  const accounts = planAccounts(desired.accounts, current.accounts);
  const known = new Set(current.holidays.map((h) => h.date));
  const holidaySteps: Step[] = desired.holidays
    .filter((h) => !known.has(h.date))
    .map((holiday) => ({ kind: 'add holiday', holiday }));
  return {
    steps: [...courts.steps, ...accounts.steps, ...holidaySteps],
    differences: [
      ...courts.differences,
      ...accounts.differences,
      ...policyDifferences(desired.policy, current.policy),
    ],
  };
}

/** One line for the operator; never shows a password. */
export function describeStep(step: Step): string {
  switch (step.kind) {
    case 'create court':
      return `Tạo sân "${step.court.name}" (${step.court.location}, ${step.court.surfaceType})`;
    case 'set opening hours':
      return `Đặt giờ mở cửa "${step.court.name}": ${step.court.openTime}–${step.court.closeTime}`;
    case 'set prices':
      return `Đặt giá "${step.court.name}": ${rates(step.court.rates)} VND/giờ`;
    case 'deactivate':
      return `Ngừng hoạt động "${step.court.name}"`;
    case 'create account':
      return `Tạo tài khoản ${step.account.email} (${step.account.role})`;
    case 'add holiday':
      return `Thêm ngày lễ ${step.holiday.date} ${step.holiday.name}`;
  }
}
