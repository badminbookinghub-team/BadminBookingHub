/** Spec 10 S10-12: onlineCancel (DT-2), BookingQueryService and cancelByPlayer against in-memory ports. */
import { beforeEach, describe, expect, it } from 'vitest';
import { BookingQueryService } from '../../../src/application/booking/booking-query-service.js';
import { BookingService } from '../../../src/application/booking/booking-service.js';
import { isBookingId } from '../../../src/application/booking/booking-view.js';
import { PricingService } from '../../../src/application/pricing/pricing-service.js';
import { SettingsService } from '../../../src/application/settings/settings-service.js';
import { Booking } from '../../../src/domain/booking.js';
import { BookingPolicy } from '../../../src/domain/booking-policy.js';
import { Court } from '../../../src/domain/court.js';
import {
  InvalidTransitionError,
  NotFoundError,
  RuleViolationError,
} from '../../../src/domain/errors.js';
import { MSG } from '../../../src/domain/messages.js';
import { Money } from '../../../src/domain/money.js';
import { TimeRange } from '../../../src/domain/time-range.js';
import { atLocal } from '../../../src/domain/time.js';
import type { BookingStatus } from '../../../src/domain/types.js';
import { WalkInCustomer } from '../../../src/domain/walk-in-customer.js';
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

const P1 = 'p1';
const P2 = 'p2';
let seq = 0;
const nextId = () => {
  seq += 1;
  return `00000000-0000-4000-9000-${String(seq).padStart(12, '0')}`;
};

function online(
  playerId: string,
  date: string,
  from: string,
  to: string,
  status: BookingStatus = 'BOOKED',
): Booking {
  const b = Booking.createOnline({
    id: nextId(),
    courtId: 'A',
    playerId,
    range: new TimeRange(atLocal(date, from), atLocal(date, to)),
    price: Money.of(120_000),
    createdAt: atLocal('2026-11-01', '08:00'),
  });
  return Booking.reconstitute({ ...b.toSnapshot(), status });
}

const clock = new FakeClock('2026-11-02T03:00:00Z'); // Mon 02/11 10:00
let bookings: MemoryBookings;
let settingsRepo: MemorySettings;
let queries: BookingQueryService;
let service: BookingService;

beforeEach(async () => {
  clock.set('2026-11-02T03:00:00Z');
  bookings = new MemoryBookings();
  settingsRepo = new MemorySettings();
  const courts = new MemoryCourts();
  await courts.insert(
    Court.create('A', { name: 'Sân 01', location: 'Khu A', capacity: 4, surfaceType: 'Thảm PVC' }),
  );
  const settings = new SettingsService(settingsRepo, clock);
  const pricing = new PricingService(
    new MemoryPriceLists(),
    new MemoryHolidays(),
    courts,
    settings,
    clock,
  );
  queries = new BookingQueryService(bookings, courts, settings, clock);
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

describe('Booking.onlineCancelOption (DT-2, SCR-06 rows 7 and 9)', () => {
  const policy = BookingPolicy.DEFAULT;
  const b = online(P1, '2026-11-02', '18:00', '19:00');

  it.each([
    ['11:59', 'ALLOWED'],
    ['12:00', 'ALLOWED'], // exactly M (AC-05.8)
    ['12:01', 'CONTACT_VENUE'], // AC-05.9
    ['17:59', 'CONTACT_VENUE'],
    ['18:00', 'NONE'], // started (AC-05.10)
    ['18:30', 'NONE'],
  ])('Booked 18:00 at %s → %s', (time, expected) => {
    expect(b.onlineCancelOption(atLocal('2026-11-02', time), policy)).toBe(expected);
  });

  it('uses the policy in effect: M = 12 h (AC-06.10)', () => {
    const m12 = policy.with({ cancellationDeadlineMinutes: 720 });
    const now = atLocal('2026-11-02', '10:00');
    expect(online(P1, '2026-11-02', '20:00', '21:00').onlineCancelOption(now, m12)).toBe(
      'CONTACT_VENUE',
    );
    expect(online(P1, '2026-11-02', '22:00', '23:00').onlineCancelOption(now, m12)).toBe('ALLOWED');
  });

  it.each<BookingStatus>(['CHECKED_IN', 'COMPLETED', 'CANCELLED', 'NO_SHOW'])(
    '%s → NONE (UC-11 A4)',
    (status) => {
      const s = online(P1, '2026-11-03', '18:00', '19:00', status);
      expect(s.onlineCancelOption(atLocal('2026-11-02', '10:00'), policy)).toBe('NONE');
    },
  );

  it('Pending payment has no deadline but not after the start (DT-2 R2, BR-09)', () => {
    const p = online(P1, '2026-11-02', '18:00', '19:00', 'PENDING_PAYMENT');
    expect(p.onlineCancelOption(atLocal('2026-11-02', '17:59'), policy)).toBe('ALLOWED');
    expect(p.onlineCancelOption(atLocal('2026-11-02', '18:00'), policy)).toBe('NONE');
  });
});

describe('BookingQueryService (UC-10)', () => {
  it('lists only own bookings, split by end time and ordered (S10-1, S10-10, D-26)', async () => {
    const past = online(P1, '2026-11-01', '18:00', '19:00', 'COMPLETED');
    const older = online(P1, '2026-10-30', '18:00', '19:00', 'CANCELLED');
    const later = online(P1, '2026-11-05', '18:00', '20:00');
    const sooner = online(P1, '2026-11-03', '16:00', '18:00');
    const running = online(P1, '2026-11-02', '09:30', '10:30', 'CHECKED_IN');
    const other = online(P2, '2026-11-04', '18:00', '19:00');
    for (const b of [past, older, later, sooner, running, other]) bookings.bookings.push(b);
    const walkIn = Booking.createWalkIn({
      id: nextId(),
      courtId: 'A',
      staffId: 's1',
      customer: WalkInCustomer.create(
        { fullName: 'Khách', phone: '0901234567', consent: true },
        clock.now(),
      ),
      range: new TimeRange(atLocal('2026-11-02', '11:00'), atLocal('2026-11-02', '12:00')),
      price: Money.of(80_000),
      createdAt: clock.now(),
    });
    bookings.bookings.push(walkIn);

    const view = await queries.listMine(P1);
    expect(view.upcoming.map((b) => b.id)).toEqual([running.id, sooner.id, later.id]);
    expect(view.past.map((b) => b.id)).toEqual([past.id, older.id]);
    expect(view.upcoming[1]).toMatchObject({
      courtName: 'Sân 01',
      date: '2026-11-03',
      startTime: '16:00',
      endTime: '18:00',
      totalPriceVnd: 120_000,
      status: 'BOOKED',
      onlineCancel: 'ALLOWED',
    });
    expect(view.upcoming[0]?.onlineCancel).toBe('NONE');
    expect(view.quota).toEqual({ usedMinutes: 240, quotaMinutes: 600 });
  });

  it('returns empty lists for a Player without bookings (UC-10 A1)', async () => {
    expect(await queries.listMine(P1)).toEqual({
      upcoming: [],
      past: [],
      quota: { usedMinutes: 0, quotaMinutes: 600 },
    });
  });

  it('getMine returns the own booking and hides every other one (AC-03.9)', async () => {
    const mine = online(P1, '2026-11-03', '16:00', '18:00');
    const theirs = online(P2, '2026-11-03', '18:00', '19:00');
    bookings.bookings.push(mine, theirs);
    expect((await queries.getMine(P1, mine.id)).id).toBe(mine.id);
    for (const id of [theirs.id, nextId(), 'not-a-uuid']) {
      await expect(queries.getMine(P1, id)).rejects.toBeInstanceOf(NotFoundError);
    }
  });
});

describe('BookingService.cancelByPlayer (UC-11)', () => {
  it('cancels with the Player and reason Player online, under a row lock (AC-03.8)', async () => {
    const b = online(P1, '2026-11-03', '16:00', '18:00');
    bookings.bookings.push(b);
    const view = await service.cancelByPlayer(P1, b.id);
    expect(view).toMatchObject({ id: b.id, status: 'CANCELLED', onlineCancel: 'NONE' });
    const stored = bookings.bookings[0];
    expect(stored?.getStatus()).toBe('CANCELLED');
    expect(stored?.getCancellation()).toEqual({
      cancelledBy: P1,
      reason: 'PLAYER_ONLINE',
      cancelledAt: clock.now(),
    });
    expect(bookings.locked).toEqual([b.id]);
    expect(await bookings.upcomingOnlineMinutes(P1, clock.now())).toBe(0);
  });

  it("rejects another Player's, unknown and malformed ids with NotFound (AC-03.9)", async () => {
    const theirs = online(P2, '2026-11-03', '16:00', '18:00');
    bookings.bookings.push(theirs);
    for (const id of [theirs.id, nextId(), '../x']) {
      await expect(service.cancelByPlayer(P1, id)).rejects.toBeInstanceOf(NotFoundError);
    }
    expect(bookings.bookings[0]?.getStatus()).toBe('BOOKED');
  });

  it('rejects inside the deadline and after the start (AC-05.9, AC-05.10)', async () => {
    const b = online(P1, '2026-11-02', '18:00', '19:00');
    bookings.bookings.push(b);
    clock.set('2026-11-02T05:01:00Z'); // 12:01
    await expect(service.cancelByPlayer(P1, b.id)).rejects.toThrow(MSG.cancellationDeadlinePassed);
    clock.set('2026-11-02T11:00:00Z'); // 18:00
    const err = await service.cancelByPlayer(P1, b.id).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(RuleViolationError);
    expect((err as RuleViolationError).violations[0]?.code).toBe('BOOKING_STARTED');
    expect(bookings.bookings[0]?.getStatus()).toBe('BOOKED');
  });

  it('reads the deadline from the current policy (BR-13, AC-06.10)', async () => {
    settingsRepo.stored = {
      policy: BookingPolicy.DEFAULT.with({ cancellationDeadlineMinutes: 720 }),
      updatedAt: clock.now(),
    };
    const near = online(P1, '2026-11-02', '20:00', '21:00');
    const exact = online(P1, '2026-11-02', '22:00', '23:00');
    bookings.bookings.push(near, exact);
    await expect(service.cancelByPlayer(P1, near.id)).rejects.toThrow(
      MSG.cancellationDeadlinePassed,
    );
    expect((await service.cancelByPlayer(P1, exact.id)).status).toBe('CANCELLED');
  });

  it.each<BookingStatus>(['CANCELLED', 'COMPLETED', 'NO_SHOW', 'CHECKED_IN'])(
    'rejects a %s booking unchanged (UC-11 A4)',
    async (status) => {
      const b = online(P1, '2026-11-03', '16:00', '18:00', status);
      bookings.bookings.push(b);
      await expect(service.cancelByPlayer(P1, b.id)).rejects.toBeInstanceOf(InvalidTransitionError);
      expect(bookings.bookings[0]?.getStatus()).toBe(status);
    },
  );

  it('accepts only uuid-shaped ids', () => {
    expect(isBookingId('00000000-0000-4000-9000-000000000001')).toBe(true);
    expect(isBookingId('BK-12345678')).toBe(false);
  });
});
