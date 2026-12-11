/** Spec 05 S05-2 … S05-4 against an in-memory repository. */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  SettingsService,
  type AdminPolicyInput,
} from '../../../src/application/settings/settings-service.js';
import { RuleViolationError } from '../../../src/domain/errors.js';
import { FakeClock, MemorySettings } from '../../support/fakes.js';

const MSG_NUMBER = 'Vui lòng nhập một số';
const MSG_N = 'Khoảng đặt trước phải là số ngày nguyên, ít nhất 1 ngày';
const MSG_QUOTA = 'Hạn mức phải từ 60 phút trở lên và là bội số của 30 phút';
const MSG_M = 'Thời hạn hủy phải là số phút nguyên, không âm';

const valid = { advanceWindowDays: 14, quotaMinutes: 600, cancellationDeadlineMinutes: 360 };

let repo: MemorySettings;
let clock: FakeClock;
let service: SettingsService;

beforeEach(() => {
  repo = new MemorySettings();
  clock = new FakeClock('2026-11-02T03:00:00Z');
  service = new SettingsService(repo, clock);
});

const fieldsOf = async (input: AdminPolicyInput): Promise<Record<string, string>> => {
  try {
    await service.updateAdminPolicy(input);
  } catch (e) {
    expect(e).toBeInstanceOf(RuleViolationError);
    return Object.fromEntries(
      (e as RuleViolationError).violations.map((v) => [v.field ?? '', v.message]),
    );
  }
  throw new Error('expected a RuleViolationError');
};

describe('SettingsService', () => {
  it('S05-2 saves the AC-06.10 values and the next read uses them (BR-13)', async () => {
    const saved = await service.updateAdminPolicy({
      advanceWindowDays: 7,
      quotaMinutes: 480,
      cancellationDeadlineMinutes: 720,
    });
    expect(saved).toEqual({
      advanceWindowDays: 7,
      quotaMinutes: 480,
      cancellationDeadlineMinutes: 720,
      updatedAt: '2026-11-02T03:00:00.000Z',
    });
    const policy = await service.currentPolicy();
    expect([
      policy.advanceWindowDays,
      policy.quotaMinutes,
      policy.cancellationDeadlineMinutes,
    ]).toEqual([7, 480, 720]);
    expect(policy.leadTimeMinutes).toBe(30);
  });

  it.each([
    ['advanceWindowDays', 1],
    ['quotaMinutes', 60],
    ['quotaMinutes', 90],
    ['cancellationDeadlineMinutes', 0],
    ['cancellationDeadlineMinutes', 1],
  ])('S05-3 accepts %s = %i (EP-29)', async (field, value) => {
    await expect(service.updateAdminPolicy({ ...valid, [field]: value })).resolves.toBeDefined();
  });

  it.each([
    ['advanceWindowDays', 0, MSG_N],
    ['advanceWindowDays', 1.5, MSG_N],
    ['advanceWindowDays', 32_768, MSG_N],
    ['quotaMinutes', 30, MSG_QUOTA],
    ['quotaMinutes', 61, MSG_QUOTA],
    ['cancellationDeadlineMinutes', -1, MSG_M],
    ['cancellationDeadlineMinutes', '7', MSG_NUMBER],
    ['quotaMinutes', undefined, MSG_NUMBER],
    ['advanceWindowDays', Number.NaN, MSG_NUMBER],
  ])('S05-3 rejects %s = %s (EP-29, UC-23 A2)', async (field, value, message) => {
    expect(await fieldsOf({ ...valid, [field]: value })).toEqual({ [field]: message });
    expect(repo.saves).toBe(0);
  });

  it('S05-4 reports every invalid field and saves nothing', async () => {
    expect(
      await fieldsOf({ advanceWindowDays: 0, quotaMinutes: 61, cancellationDeadlineMinutes: null }),
    ).toEqual({
      advanceWindowDays: MSG_N,
      quotaMinutes: MSG_QUOTA,
      cancellationDeadlineMinutes: MSG_NUMBER,
    });
    expect(repo.saves).toBe(0);
    expect(await service.adminView()).toMatchObject(valid);
  });
});
