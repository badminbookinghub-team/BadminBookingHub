/** Spec 09 §3: BookingService against in-memory ports. */
import { beforeEach, describe, expect, it } from 'vitest';
import { BookingService, bookingCode } from '../../../src/application/booking/booking-service.js';
import { PricingService } from '../../../src/application/pricing/pricing-service.js';
import { SettingsService } from '../../../src/application/settings/settings-service.js';
import { Court } from '../../../src/domain/court.js';
import type { RuleViolationError } from '../../../src/domain/errors.js';
import { NotFoundError, PriceChangedError, SlotTakenError } from '../../../src/domain/errors.js';
import { PriceList } from '../../../src/domain/pricing.js';
import {
  DirectUnitOfWork,
  FakeClock,
  MemoryBookings,
  MemoryCourts,
  MemoryHolidays,
  MemoryPriceLists,
  MemorySettings,
  SequenceIds,
} from '../../support/fakes.js';

let bookings: MemoryBookings;
let courts: MemoryCourts;
let service: BookingService;
const clock = new FakeClock('2026-11-02T03:00:00Z'); // Mon 02/11 10:00

const req = (date: string, startTime: string, endTime: string, courtId = 'A') => ({
  courtId,
  date,
  startTime,
  endTime,
});

beforeEach(async () => {
  clock.set('2026-11-02T03:00:00Z');
  bookings = new MemoryBookings();
  courts = new MemoryCourts();
  const priceLists = new MemoryPriceLists();
  await courts.insert(
    Court.create('A', { name: 'Sân 01', location: 'Khu A', capacity: 4, surfaceType: 'Thảm PVC' }),
  );
  const inactive = Court.create('X', {
    name: 'Sân Bảo Trì',
    location: 'Khu B',
    capacity: 4,
    surfaceType: 'Thảm PVC',
  });
  inactive.deactivate(0);
  await courts.insert(inactive);
  await priceLists.insert(PriceList.defaultFor('A'));
  const settings = new SettingsService(new MemorySettings(), clock);
  const pricing = new PricingService(priceLists, new MemoryHolidays(), courts, settings, clock);
  service = new BookingService(
    new DirectUnitOfWork(),
    bookings,
    courts,
    pricing,
    settings,
    clock,
    new SequenceIds(),
  );
});

describe('BookingService', () => {
  it('quote: rules, availability and grouped price (FR-08, SCR-05)', async () => {
    const quote = await service.quote('p1', req('2026-11-09', '16:30', '18:00'));
    expect(quote).toEqual({
      courtId: 'A',
      courtName: 'Sân 01',
      date: '2026-11-09',
      startTime: '16:30',
      endTime: '18:00',
      durationMinutes: 90,
      totalPriceVnd: 160_000,
      breakdown: [
        {
          band: 'NORMAL',
          startTime: '16:30',
          endTime: '17:00',
          blocks: 1,
          hourlyRateVnd: 80_000,
          amountVnd: 40_000,
        },
        {
          band: 'PEAK',
          startTime: '17:00',
          endTime: '18:00',
          blocks: 2,
          hourlyRateVnd: 120_000,
          amountVnd: 120_000,
        },
      ],
    });
    expect(bookings.bookings).toHaveLength(0);
  });

  it('createOnline: Booked, locked player, price fixed (AC-03.1)', async () => {
    const view = await service.createOnline('p1', req('2026-11-09', '18:00', '20:00'), 240_000);
    expect(view).toMatchObject({
      courtName: 'Sân 01',
      date: '2026-11-09',
      startTime: '18:00',
      endTime: '20:00',
      durationMinutes: 120,
      totalPriceVnd: 240_000,
      status: 'BOOKED',
    });
    expect(view.code).toBe(bookingCode(view.id));
    expect(view.code).toMatch(/^BK-[0-9A-F]{8}$/);
    expect(bookings.locked).toEqual(['p1']);
  });

  it('a stale price → PriceChangedError with the current price; nothing created (UC-06 A5)', async () => {
    const attempt = service.createOnline('p1', req('2026-11-09', '18:00', '19:00'), 100_000);
    await expect(attempt).rejects.toBeInstanceOf(PriceChangedError);
    await attempt.catch((e: unknown) => {
      expect((e as PriceChangedError).currentPrice.vnd).toBe(120_000);
    });
    expect(bookings.bookings).toHaveLength(0);
  });

  it('overlap → SlotTakenError in quote and create; adjacent is fine (AC-03.3, AC-03.4)', async () => {
    await service.createOnline('p1', req('2026-11-09', '18:00', '19:00'), 120_000);
    await expect(service.quote('p2', req('2026-11-09', '18:30', '19:30'))).rejects.toBeInstanceOf(
      SlotTakenError,
    );
    await expect(
      service.createOnline('p2', req('2026-11-09', '18:30', '19:30'), 120_000),
    ).rejects.toBeInstanceOf(SlotTakenError);
    await expect(
      service.createOnline('p2', req('2026-11-09', '19:00', '20:00'), 120_000),
    ).resolves.toBeDefined();
  });

  it('quota counts only upcoming Booked online bookings (AC-05.6, AC-05.13)', async () => {
    for (const [date, from, to, price] of [
      ['2026-11-03', '05:00', '08:00', 240_000],
      ['2026-11-04', '05:00', '08:00', 240_000],
      ['2026-11-05', '05:00', '07:00', 160_000],
      ['2026-11-06', '05:00', '07:00', 160_000],
    ] as const) {
      await service.createOnline('p1', req(date, from, to), price);
    }
    await expect(service.quote('p1', req('2026-11-07', '05:00', '06:00'))).rejects.toThrow(
      'Bạn đã đạt giới hạn 10 giờ đặt sân',
    );
    clock.set('2026-11-02T22:10:00Z'); // 03/11 05:10: the 3-hour booking has started
    await expect(service.quote('p1', req('2026-11-07', '05:00', '08:00'))).resolves.toBeDefined();
  });

  it('rules are reported as RuleViolationError; bad input as field errors', async () => {
    await expect(service.quote('p1', req('2026-11-09', '18:15', '19:15'))).rejects.toThrow(
      'Giờ bắt đầu phải là giờ chẵn hoặc giờ rưỡi',
    );
    await expect(service.quote('p1', req('2026-11-09', '19:00', '18:00'))).rejects.toThrow(
      'Thời lượng tối thiểu 60 phút, theo bước 30 phút',
    );
    try {
      await service.quote('p1', {
        courtId: 'A',
        date: '09/11/2026',
        startTime: '7:00',
        endTime: 5,
      });
      expect.unreachable();
    } catch (e) {
      expect((e as RuleViolationError).violations.map((v) => v.field)).toEqual([
        'date',
        'startTime',
        'endTime',
      ]);
    }
    await expect(
      service.createOnline('p1', req('2026-11-09', '18:00', '19:00'), '120000'),
    ).rejects.toThrow('Vui lòng nhập một số');
  });

  it('unknown or inactive court → NotFoundError (D-25)', async () => {
    await expect(
      service.quote('p1', req('2026-11-09', '18:00', '19:00', 'X')),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(
      service.createOnline('p1', req('2026-11-09', '18:00', '19:00', 'Z'), 1),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});
