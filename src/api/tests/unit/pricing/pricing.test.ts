/** Spec 07 S07-1 … S07-4, S07-6 at the domain and service level (DT-4, EP-24 – EP-28). */
import { beforeEach, describe, expect, it } from 'vitest';
import { PricingService } from '../../../src/application/pricing/pricing-service.js';
import { SettingsService } from '../../../src/application/settings/settings-service.js';
import { BookingPolicy } from '../../../src/domain/booking-policy.js';
import { Court } from '../../../src/domain/court.js';
import type { RuleViolationError } from '../../../src/domain/errors.js';
import { NotFoundError } from '../../../src/domain/errors.js';
import { LocalTime } from '../../../src/domain/opening-hours.js';
import {
  calculatePrice,
  priceBandOf,
  PriceList,
  validateRates,
} from '../../../src/domain/pricing.js';
import { TimeRange } from '../../../src/domain/time-range.js';
import {
  FakeClock,
  MemoryCourts,
  MemoryHolidays,
  MemoryPriceLists,
  MemorySettings,
} from '../../support/fakes.js';

const at = (local: string): Date => new Date(`${local}+07:00`);
const span = (date: string, from: string, to: string) =>
  new TimeRange(at(`${date}T${from}`), at(`${date}T${to}`));
const NONE = new Set<string>();
const policy = BookingPolicy.DEFAULT;

describe('S07-1 priceBandOf (DT-4, EP-24, BR-15)', () => {
  it.each([
    ['2026-11-09T16:30', 'NORMAL'],
    ['2026-11-09T17:00', 'PEAK'],
    ['2026-11-09T20:30', 'PEAK'],
    ['2026-11-09T21:00', 'NORMAL'],
    ['2026-11-07T18:00', 'WEEKEND'],
    ['2026-11-08T10:00', 'WEEKEND'],
  ])('%s → %s', (instant, band) => {
    expect(priceBandOf(at(instant), NONE, policy)).toBe(band);
  });

  it('a weekday public holiday is Weekend all day, including the peak period', () => {
    const holiday = new Set(['2026-11-16']);
    expect(priceBandOf(at('2026-11-16T10:00'), holiday, policy)).toBe('WEEKEND');
    expect(priceBandOf(at('2026-11-16T18:00'), holiday, policy)).toBe('WEEKEND');
  });

  it('follows the configured peak period (booking_settings, D-23)', () => {
    const shifted = policy.with({
      peakStart: LocalTime.parse('18:00'),
      peakEnd: LocalTime.parse('22:00'),
    });
    expect(priceBandOf(at('2026-11-09T17:30'), NONE, shifted)).toBe('NORMAL');
    expect(priceBandOf(at('2026-11-09T18:00'), NONE, shifted)).toBe('PEAK');
    expect(priceBandOf(at('2026-11-09T21:30'), NONE, shifted)).toBe('PEAK');
    expect(priceBandOf(at('2026-11-09T22:00'), NONE, shifted)).toBe('NORMAL');
  });
});

describe('S07-2 calculatePrice with default rates (EP-25, AC-03.2, BR-17)', () => {
  const list = PriceList.defaultFor('c');
  it.each([
    ['2026-11-09', '16:30', '17:30', 100_000],
    ['2026-11-09', '20:30', '21:30', 100_000],
    ['2026-11-09', '16:30', '18:00', 160_000],
    ['2026-11-09', '20:00', '22:00', 200_000],
    ['2026-11-09', '16:00', '18:00', 200_000],
    ['2026-11-06', '10:00', '11:00', 80_000],
    ['2026-11-07', '09:00', '10:30', 180_000],
    ['2026-11-07', '10:00', '11:00', 120_000],
    ['2026-11-08', '10:00', '11:00', 120_000],
    ['2026-11-09', '10:00', '11:00', 80_000],
  ])('%s %s – %s = %i VND', (date, from, to, vnd) => {
    expect(calculatePrice(span(date, from, to), list, NONE, policy).vnd).toBe(vnd);
  });

  it('holiday Mon 16/11 10:00 – 11:00 = 120 000 VND (EP-25, EP-27)', () => {
    expect(
      calculatePrice(span('2026-11-16', '10:00', '11:00'), list, new Set(['2026-11-16']), policy)
        .vnd,
    ).toBe(120_000);
  });
});

describe('S07-3 validateRates (EP-28, UC-20 A1, D-05)', () => {
  const ok = { normal: 80_000, peak: 120_000, weekend: 120_000 };
  it.each([2, 80_000, 120_000, 2_147_483_646])('accepts %i', (rate) => {
    expect(validateRates({ ...ok, normal: rate }).NORMAL.vnd).toBe(rate);
  });

  it.each([-2, 0, 1, 3, 2.5, 2_147_483_648])('rejects %s', (rate) => {
    expect(() => validateRates({ ...ok, peak: rate })).toThrow(
      'Giá phải là số nguyên dương, chẵn (VND)',
    );
  });

  it('reports every invalid field', () => {
    try {
      validateRates({ normal: '80000', peak: 1, weekend: undefined });
      expect.unreachable();
    } catch (e) {
      expect((e as RuleViolationError).violations.map((v) => [v.field, v.message])).toEqual([
        ['normal', 'Vui lòng nhập một số'],
        ['peak', 'Giá phải là số nguyên dương, chẵn (VND)'],
        ['weekend', 'Vui lòng nhập một số'],
      ]);
    }
  });
});

describe('PricingService', () => {
  let priceLists: MemoryPriceLists;
  let holidays: MemoryHolidays;
  let courts: MemoryCourts;
  let service: PricingService;
  const clock = new FakeClock('2026-11-02T03:00:00Z');

  beforeEach(async () => {
    priceLists = new MemoryPriceLists();
    holidays = new MemoryHolidays();
    courts = new MemoryCourts();
    await courts.insert(
      Court.create('A', {
        name: 'Sân 01',
        location: 'Khu A',
        capacity: 4,
        surfaceType: 'Thảm PVC',
      }),
    );
    await priceLists.insert(PriceList.defaultFor('A'));
    service = new PricingService(
      priceLists,
      holidays,
      courts,
      new SettingsService(new MemorySettings(), clock),
      clock,
    );
  });

  it('S07-4 Normal 90 000 → Thu 12/11 10:00 – 11:00 quotes 90 000 (AC-06.6)', async () => {
    const view = await service.updatePriceList('A', {
      normal: 90_000,
      peak: 120_000,
      weekend: 120_000,
    });
    expect(view).toEqual({
      courtId: 'A',
      normal: 90_000,
      peak: 120_000,
      weekend: 120_000,
      peakStart: '17:00',
      peakEnd: '21:00',
    });
    expect((await service.quote('A', span('2026-11-12', '10:00', '11:00'))).vnd).toBe(90_000);
  });

  it('S07-6 holiday add, quote, duplicate, remove (AC-06.7, UC-21)', async () => {
    const monday = span('2026-11-16', '10:00', '11:00');
    expect((await service.quote('A', monday)).vnd).toBe(80_000);
    expect(await service.addHoliday('2026-11-16', '  ')).toEqual({
      date: '2026-11-16',
      name: null,
    });
    expect((await service.quote('A', monday)).vnd).toBe(120_000);
    await expect(service.addHoliday('2026-11-16', 'x')).rejects.toThrow(
      'Ngày này đã có trong danh sách',
    );
    expect(await service.holidays()).toEqual([{ date: '2026-11-16', name: null }]);
    await service.removeHoliday('2026-11-16');
    expect((await service.quote('A', monday)).vnd).toBe(80_000);
    await expect(service.removeHoliday('2026-11-16')).rejects.toBeInstanceOf(NotFoundError);
    await expect(service.removeHoliday('16/11/2026')).rejects.toBeInstanceOf(NotFoundError);
  });

  it.each(['16/11/2026', '2026-02-30', '', 20261116])(
    'rejects holiday date %j (UC-21 A2)',
    async (date) => {
      await expect(service.addHoliday(date, null)).rejects.toThrow(
        'Ngày phải hợp lệ theo định dạng DD/MM/YYYY',
      );
    },
  );

  it('rejects a holiday name over 120 characters', async () => {
    await expect(service.addHoliday('2026-11-16', 'a'.repeat(121))).rejects.toThrow(
      'Tên ngày lễ tối đa 120 ký tự',
    );
  });

  it('unknown court → 404 for the price list; a missing price list gives no quote (UC-07 E1)', async () => {
    await expect(service.priceListView('B')).rejects.toBeInstanceOf(NotFoundError);
    await expect(
      service.updatePriceList('B', { normal: 2, peak: 2, weekend: 2 }),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(service.quote('B', span('2026-11-09', '10:00', '11:00'))).rejects.toThrow(
      'No price list',
    );
    expect(await service.priceListView('A')).toMatchObject({ normal: 80_000 });
  });
});
