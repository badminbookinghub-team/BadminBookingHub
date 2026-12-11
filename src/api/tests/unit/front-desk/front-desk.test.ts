/** Spec 11 S11-12: WALK_IN rules, staffActions (DT-3) and the front-desk services on in-memory ports. */
import { beforeEach, describe, expect, it } from 'vitest';
import { BookingQueryService } from '../../../src/application/booking/booking-query-service.js';
import { BookingService } from '../../../src/application/booking/booking-service.js';
import { PricingService } from '../../../src/application/pricing/pricing-service.js';
import { SettingsService } from '../../../src/application/settings/settings-service.js';
import { Booking } from '../../../src/domain/booking.js';
import { BookingPolicy } from '../../../src/domain/booking-policy.js';
import { firstViolation, WALK_IN_RULES } from '../../../src/domain/booking-rules.js';
import { Court } from '../../../src/domain/court.js';
import {
  InvalidTransitionError,
  NotFoundError,
  PriceChangedError,
  RuleViolationError,
  SlotTakenError,
} from '../../../src/domain/errors.js';
import { MSG } from '../../../src/domain/messages.js';
import { Money } from '../../../src/domain/money.js';
import { OpeningHours, LocalTime } from '../../../src/domain/opening-hours.js';
import { PriceList } from '../../../src/domain/pricing.js';
import { TimeRange } from '../../../src/domain/time-range.js';
import { atLocal } from '../../../src/domain/time.js';
import type { BookingStatus } from '../../../src/domain/types.js';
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

const DAY = '2026-11-02';
const at = (time: string, date = DAY) => atLocal(date, time);
const policy = BookingPolicy.DEFAULT;
let seq = 0;
const nextId = () => {
  seq += 1;
  return `00000000-0000-4000-a000-${String(seq).padStart(12, '0')}`;
};

function online(from: string, to: string, status: BookingStatus = 'BOOKED', date = DAY): Booking {
  const b = Booking.createOnline({
    id: nextId(),
    courtId: 'A',
    playerId: 'p1',
    range: new TimeRange(at(from, date), at(to, date)),
    price: Money.of(80_000),
    createdAt: at('08:00', '2026-11-01'),
  });
  return Booking.reconstitute({ ...b.toSnapshot(), status });
}

const customer = { fullName: 'Khách Lẻ', phone: '0901234567', consent: true };
const walkIn = (startTime: string, endTime: string, extra: object = {}, date = DAY) => ({
  courtId: 'A',
  date,
  startTime,
  endTime,
  customer,
  ...extra,
});

const clock = new FakeClock('2026-11-02T07:15:00Z'); // 14:15
let bookings: MemoryBookings;
let service: BookingService;
let queries: BookingQueryService;

beforeEach(async () => {
  clock.set('2026-11-02T07:15:00Z');
  bookings = new MemoryBookings();
  bookings.contacts.set('p1', { name: 'Người Chơi Một', phone: '0900000001' });
  const courts = new MemoryCourts();
  await courts.insert(
    Court.create('A', { name: 'Sân 01', location: 'Khu A', capacity: 4, surfaceType: 'Thảm PVC' }),
  );
  await courts.insert(
    Court.create('B', { name: 'Sân 02', location: 'Khu A', capacity: 4, surfaceType: 'Thảm PVC' }),
  );
  const off = Court.create('X', {
    name: 'Sân 09',
    location: 'Khu B',
    capacity: 4,
    surfaceType: 'PVC',
  });
  off.deactivate(0);
  await courts.insert(off);
  const priceLists = new MemoryPriceLists();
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
  queries = new BookingQueryService(bookings, courts, settings, clock);
});

describe('WALK_IN rule set (UC-15 A1, BR-11, BR-12)', () => {
  const hours = new OpeningHours(LocalTime.parse('05:00'), LocalTime.parse('23:00'));
  const check = (from: string, to: string, now: string, date = DAY) =>
    firstViolation(WALK_IN_RULES, {
      range: new TimeRange(at(from, date), at(to, date)),
      openingHours: hours,
      policy,
      now: at(now),
      upcomingMinutes: 999_999,
    })?.message ?? null;

  it.each([
    ['22:30', '23:30', '10:00', MSG.outsideOpeningHours],
    ['11:15', '12:15', '10:00', MSG.startNotOnGrid],
    ['11:00', '11:30', '10:00', MSG.durationInvalid],
    ['14:00', '15:00', '14:10', MSG.startBeforeNow],
    ['14:30', '15:30', '14:10', null],
    ['14:30', '15:30', '14:30', null],
    ['22:00', '23:00', '10:00', null],
  ])('%s–%s at %s → %s', (from, to, now, expected) => {
    expect(check(from, to, now)).toBe(expected);
  });

  it('only today; no lead time, window or quota (EP-20)', () => {
    expect(check('10:00', '11:00', '10:00', '2026-11-03')).toBe(MSG.walkInTodayOnly);
    expect(check('10:00', '11:00', '10:00', '2026-11-01')).toBe(MSG.walkInTodayOnly);
    expect(check('10:00', '11:00', '10:00')).toBeNull();
  });
});

describe('Booking.staffActions (DT-3, AC-07.10b)', () => {
  const b = online('18:00', '19:00');
  it.each([
    ['17:44', { checkIn: false, noShow: false, cancel: true }],
    ['17:45', { checkIn: true, noShow: false, cancel: true }],
    ['18:00', { checkIn: true, noShow: false, cancel: false }],
    ['18:25', { checkIn: true, noShow: false, cancel: false }],
    ['18:26', { checkIn: false, noShow: true, cancel: false }],
  ])('Booked 18:00 at %s', (time, expected) => {
    expect(b.staffActions(at(time), policy)).toEqual(expected);
  });

  it.each<BookingStatus>(['CHECKED_IN', 'COMPLETED', 'CANCELLED', 'NO_SHOW'])(
    '%s → nothing allowed',
    (status) => {
      expect(online('18:00', '19:00', status).staffActions(at('18:10'), policy)).toEqual({
        checkIn: false,
        noShow: false,
        cancel: false,
      });
    },
  );

  it('Pending payment can be cancelled before start only', () => {
    const p = online('18:00', '19:00', 'PENDING_PAYMENT');
    expect(p.staffActions(at('17:00'), policy).cancel).toBe(true);
    expect(p.staffActions(at('18:00'), policy).cancel).toBe(false);
  });
});

describe('walk-in (UC-15)', () => {
  it('quotes and creates a Checked-in walk-in with the Staff as creator (AC-07.5)', async () => {
    const quote = await service.quoteWalkIn(walkIn('14:30', '15:30'));
    expect(quote.totalPriceVnd).toBe(80_000);
    const row = await service.createWalkIn('staff', walkIn('14:30', '15:30'), 80_000);
    expect(row).toMatchObject({
      channel: 'WALK_IN',
      status: 'CHECKED_IN',
      customerName: 'Khách Lẻ',
      customerPhone: '0901234567',
      totalPriceVnd: 80_000,
      actions: { checkIn: false, noShow: false, cancel: false },
    });
    const stored = bookings.bookings[0]?.toSnapshot();
    expect(stored?.createdBy).toBe('staff');
    expect(stored?.playerId).toBeNull();
    expect(stored?.walkInCustomer?.consentAt).toEqual(clock.now());
  });

  it('reports customer errors first, together with the time rule (D-27)', async () => {
    const err = await service
      .quoteWalkIn(
        walkIn('14:00', '15:00', { customer: { fullName: ' ', phone: '123', consent: false } }),
      )
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(RuleViolationError);
    expect((err as RuleViolationError).violations.map((v) => [v.field, v.message])).toEqual([
      ['fullName', MSG.fullNameRequired],
      ['phone', MSG.phoneInvalid],
      ['consent', MSG.walkInConsentRequired],
      [undefined, MSG.startBeforeNow],
    ]);
  });

  it('consent alone gives the AC-07.6a message; nothing is created', async () => {
    const attempt = service.createWalkIn(
      'staff',
      walkIn('14:30', '15:30', { customer: { ...customer, consent: 'yes' } }),
      80_000,
    );
    await expect(attempt).rejects.toThrow(MSG.walkInConsentRequired);
    expect(bookings.bookings).toHaveLength(0);
  });

  it('rejects a taken slot, a stale price, an inactive court and a missing price', async () => {
    bookings.bookings.push(online('18:00', '19:00'));
    await expect(service.quoteWalkIn(walkIn('18:30', '19:30'))).rejects.toBeInstanceOf(
      SlotTakenError,
    );
    await expect(
      service.createWalkIn('staff', walkIn('18:30', '19:30'), 120_000),
    ).rejects.toBeInstanceOf(SlotTakenError);
    await expect(service.createWalkIn('staff', walkIn('14:30', '15:30'), 1)).rejects.toBeInstanceOf(
      PriceChangedError,
    );
    await expect(
      service.quoteWalkIn({ ...walkIn('14:30', '15:30'), courtId: 'X' }),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(
      service.createWalkIn('staff', walkIn('14:30', '15:30'), undefined),
    ).rejects.toThrow(MSG.numberRequired);
  });
});

describe('check-in, No-show and Staff cancel (UC-13, UC-14, UC-16)', () => {
  it('checks in inside the window and keeps Booked outside it (AC-07.2)', async () => {
    const b = online('18:00', '19:00');
    bookings.bookings.push(b);
    clock.set('2026-11-02T10:44:00Z'); // 17:44
    await expect(service.checkIn(b.id)).rejects.toThrow('Check-in chỉ mở từ 17:45 (trước 15 phút)');
    clock.set('2026-11-02T10:45:00Z'); // 17:45
    const row = await service.checkIn(b.id);
    expect(row).toMatchObject({
      status: 'CHECKED_IN',
      customerName: 'Người Chơi Một',
      customerPhone: '0900000001',
    });
    expect(bookings.locked).toEqual([b.id, b.id]);
    expect(bookings.bookings[0]?.getStatus()).toBe('CHECKED_IN');
  });

  it('marks No-show strictly after start + 25 min (AC-07.13, AC-07.3)', async () => {
    const b = online('18:00', '20:00');
    bookings.bookings.push(b);
    clock.set('2026-11-02T11:25:00Z');
    await expect(service.markNoShow(b.id)).rejects.toThrow(
      'Chỉ có thể đánh dấu vắng mặt sau 18:25',
    );
    clock.set('2026-11-02T11:26:00Z');
    expect((await service.markNoShow(b.id)).status).toBe('NO_SHOW');
    expect(bookings.bookings[0]?.isActive()).toBe(false);
  });

  it('cancels with the actor and reason; the reason is required (AC-07.8, AC-07.11)', async () => {
    const b = online('17:15', '18:15');
    bookings.bookings.push(b);
    for (const reason of [undefined, '', 'PLAYER_ONLINE', 'DEPOSIT_NOT_PAID']) {
      const err = await service.cancelByStaff('staff', b.id, reason).catch((e: unknown) => e);
      expect((err as RuleViolationError).violations).toEqual([
        { code: 'REASON_REQUIRED', message: MSG.cancellationReasonRequired, field: 'reason' },
      ]);
    }
    const row = await service.cancelByStaff('staff', b.id, 'CUSTOMER_REQUEST');
    expect(row.status).toBe('CANCELLED');
    expect(bookings.bookings[0]?.getCancellation()).toEqual({
      cancelledBy: 'staff',
      reason: 'CUSTOMER_REQUEST',
      cancelledAt: clock.now(),
    });
  });

  it('rejects after the start, terminal statuses and unknown ids (AC-07.9, AC-07.10b)', async () => {
    const started = online('14:00', '15:00');
    const done = online('08:00', '09:00', 'COMPLETED');
    bookings.bookings.push(started, done);
    await expect(service.cancelByStaff('staff', started.id, 'VENUE_PROBLEM')).rejects.toThrow(
      MSG.bookingStarted,
    );
    for (const op of [
      () => service.checkIn(done.id),
      () => service.markNoShow(done.id),
      () => service.cancelByStaff('staff', done.id, 'CUSTOMER_REQUEST'),
    ]) {
      await expect(op()).rejects.toBeInstanceOf(InvalidTransitionError);
    }
    await expect(service.checkIn(nextId())).rejects.toBeInstanceOf(NotFoundError);
    await expect(service.markNoShow('nope')).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe('daily schedule (UC-12)', () => {
  it('lists active courts with bookings of every status and the current status (AC-07.1)', async () => {
    clock.set('2026-11-02T11:30:00Z'); // 18:30
    const inUse = online('18:00', '19:00', 'CHECKED_IN');
    const later = Booking.reconstitute({ ...online('19:00', '20:00').toSnapshot(), courtId: 'B' });
    const cancelled = online('08:00', '09:00', 'CANCELLED');
    const tomorrow = online('08:00', '09:00', 'BOOKED', '2026-11-03');
    bookings.bookings.push(inUse, later, cancelled, tomorrow);

    const view = await queries.schedule();
    expect(view.date).toBe(DAY);
    expect(view.isToday).toBe(true);
    expect(view.courts.map((c) => [c.name, c.currentStatus, c.bookings.map((b) => b.id)])).toEqual([
      ['Sân 01', 'IN_USE', [cancelled.id, inUse.id]],
      ['Sân 02', 'FREE', [later.id]],
    ]);
    expect(view.courts[1]?.bookings[0]).toMatchObject({
      startTime: '19:00',
      endTime: '20:00',
      channel: 'ONLINE',
      customerName: 'Người Chơi Một',
      customerPhone: '0900000001',
      status: 'BOOKED',
    });

    const other = await queries.schedule('2026-11-03');
    expect(other.isToday).toBe(false);
    expect(other.courts.map((c) => [c.currentStatus, c.bookings.length])).toEqual([
      [null, 1],
      [null, 0],
    ]);
    await expect(queries.schedule('03/11/2026')).rejects.toThrow(MSG.dateInvalid);
  });
});
