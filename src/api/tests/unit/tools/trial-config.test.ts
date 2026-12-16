/** Spec 21 S21-1 – S21-4: planning the trial's starting configuration. */
import { describe, expect, it } from 'vitest';
import { SEED_ACCOUNTS, SEED_COURTS } from '../../../src/adapters/pg/seed.js';
import {
  COURT_CREATION_DEFAULTS,
  type DesiredCourt,
  TRIAL_CONFIG,
} from '../../../src/tools/trial-config/config.js';
import {
  type CurrentState,
  describeStep,
  planTrialConfig,
  type Step,
} from '../../../src/tools/trial-config/plan.js';

const empty: CurrentState = {
  courts: [],
  accounts: [],
  holidays: [],
  policy: TRIAL_CONFIG.policy,
};

/** The state the trial holds after every step of the plan ran. */
const applied: CurrentState = {
  courts: TRIAL_CONFIG.courts.map((c, i) => ({ ...c, id: `c${String(i)}` })),
  accounts: TRIAL_CONFIG.accounts.map((a) => ({ email: a.email, role: a.role })),
  holidays: TRIAL_CONFIG.holidays.map((h) => ({ date: h.date })),
  policy: TRIAL_CONFIG.policy,
};

const kinds = (steps: readonly Step[]): string[] => steps.map((s) => s.kind);

describe('the starting configuration (spec 21 §2)', () => {
  it('is the PA4 baseline: 4 courts with capacity 4, default hours and rates, and the 26 accounts', () => {
    expect(TRIAL_CONFIG.courts.map((c) => [c.name, c.status])).toEqual(
      SEED_COURTS.map((c) => [c.name, c.status]),
    );
    for (const court of TRIAL_CONFIG.courts) {
      expect(court).toMatchObject({ capacity: 4, openTime: '05:00', closeTime: '23:00' });
      expect(court.rates).toEqual({ normal: 80_000, peak: 120_000, weekend: 120_000 });
    }
    expect(TRIAL_CONFIG.accounts).toHaveLength(SEED_ACCOUNTS.length);
    expect(TRIAL_CONFIG.accounts.every((a) => a.password === 'abc12345')).toBe(true);
    expect(TRIAL_CONFIG.policy).toEqual({
      advanceWindowDays: 14,
      quotaMinutes: 600,
      cancellationDeadlineMinutes: 360,
    });
    expect(TRIAL_CONFIG.holidays.map((h) => h.date)).toEqual([
      '2027-01-01',
      '2027-04-30',
      '2027-05-01',
      '2027-09-02',
    ]);
  });
});

describe('planTrialConfig', () => {
  it('S21-1: on an empty state creates the courts, deactivates the maintenance court, then accounts and holidays', () => {
    const plan = planTrialConfig(TRIAL_CONFIG, empty, COURT_CREATION_DEFAULTS);
    expect(kinds(plan.steps)).toEqual([
      'create court',
      'create court',
      'create court',
      'create court',
      'deactivate',
      ...SEED_ACCOUNTS.map(() => 'create account'),
      'add holiday',
      'add holiday',
      'add holiday',
      'add holiday',
    ]);
    const deactivate = plan.steps.find((s) => s.kind === 'deactivate');
    expect(deactivate?.kind === 'deactivate' && deactivate.court.name).toBe('Sân Bảo Trì');
    expect(plan.differences).toEqual([]);
  });

  it('S21-2: has nothing to do on the state it produces', () => {
    expect(planTrialConfig(TRIAL_CONFIG, applied, COURT_CREATION_DEFAULTS)).toEqual({
      steps: [],
      differences: [],
    });
  });

  it('S21-3: reports what an Admin changed and leaves it, and ignores extra data', () => {
    const [first, ...others] = applied.courts;
    if (first === undefined) throw new Error('no court');
    const changed: CurrentState = {
      courts: [
        { ...first, openTime: '06:00', rates: { normal: 90_000, peak: 120_000, weekend: 120_000 } },
        ...others,
        { ...first, id: 'extra', name: 'Sân 09' },
      ],
      accounts: [
        ...applied.accounts.map((a) =>
          a.email === 'staff01@example.com' ? { ...a, role: 'PLAYER' } : a,
        ),
        { email: 'someone@example.com', role: 'PLAYER' },
        { email: null, role: 'PLAYER' },
      ],
      holidays: [...applied.holidays, { date: '2026-11-16' }],
      policy: { ...TRIAL_CONFIG.policy, advanceWindowDays: 7 },
    };
    const plan = planTrialConfig(TRIAL_CONFIG, changed, COURT_CREATION_DEFAULTS);
    expect(plan.steps).toEqual([]);
    expect(plan.differences).toEqual([
      'Sân "Sân 01": giờ mở cửa 06:00–23:00, cấu hình mẫu 05:00–23:00',
      'Sân "Sân 01": giá 90000/120000/120000, cấu hình mẫu 80000/120000/120000',
      'Tài khoản staff01@example.com: vai trò PLAYER, cấu hình mẫu STAFF',
      'Chính sách advanceWindowDays: 7, cấu hình mẫu 14',
    ]);
  });

  it('matches emails after trim and lower-case, like registration does (BR-38)', () => {
    const state: CurrentState = {
      ...applied,
      accounts: applied.accounts.map((a) => ({
        ...a,
        email: ` ${(a.email ?? '').toUpperCase()} `,
      })),
    };
    expect(planTrialConfig(TRIAL_CONFIG, state, COURT_CREATION_DEFAULTS).steps).toEqual([]);
  });

  it('S21-4: sets hours and prices after creating a court whose values differ from the defaults', () => {
    const court: DesiredCourt = {
      name: 'Sân 04',
      location: 'Khu B',
      capacity: 4,
      surfaceType: 'Gỗ thảm',
      openTime: '06:00',
      closeTime: '22:00',
      rates: { normal: 100_000, peak: 140_000, weekend: 140_000 },
      status: 'ACTIVE',
    };
    const plan = planTrialConfig(
      { ...TRIAL_CONFIG, courts: [court] },
      applied,
      COURT_CREATION_DEFAULTS,
    );
    expect(kinds(plan.steps)).toEqual(['create court', 'set opening hours', 'set prices']);
    expect(plan.steps.map(describeStep)).toEqual([
      'Tạo sân "Sân 04" (Khu B, Gỗ thảm)',
      'Đặt giờ mở cửa "Sân 04": 06:00–22:00',
      'Đặt giá "Sân 04": 100000/140000/140000 VND/giờ',
    ]);
  });

  it('describes every step without the password', () => {
    const lines = planTrialConfig(TRIAL_CONFIG, empty, COURT_CREATION_DEFAULTS).steps.map(
      describeStep,
    );
    expect(lines).toContain('Ngừng hoạt động "Sân Bảo Trì"');
    expect(lines).toContain('Tạo tài khoản admin@example.com (ADMIN)');
    expect(lines).toContain('Thêm ngày lễ 2027-09-02 Quốc khánh');
    expect(lines.join('\n')).not.toContain('abc12345');
  });
});
