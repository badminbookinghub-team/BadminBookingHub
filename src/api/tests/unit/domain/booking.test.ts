/** Spec 02 S02-8 … S02-17: Booking aggregate (PA3 C1, BR-25) and DomainError hierarchy. */
import { describe, expect, it } from 'vitest';
import { Booking, type BookingSnapshot } from '../../../src/domain/booking.js';
import { BookingPolicy } from '../../../src/domain/booking-policy.js';
import {
  DomainError,
  InvalidCredentialsError,
  InvalidTransitionError,
  LoginLockedError,
  NotFoundError,
  PriceChangedError,
  RuleViolationError,
  SlotTakenError,
} from '../../../src/domain/errors.js';
import { Money } from '../../../src/domain/money.js';
import { TimeRange } from '../../../src/domain/time-range.js';
import { atLocal } from '../../../src/domain/time.js';
import type { BookingStatus } from '../../../src/domain/types.js';
import { WalkInCustomer } from '../../../src/domain/walk-in-customer.js';

const DAY = '2026-11-02';
const at = (time: string, date = DAY) => atLocal(date, time);
const policy = BookingPolicy.DEFAULT;
const PLAYER = 'player-1';
const STAFF = 'staff-1';

function online(from = '18:00', to = '19:00', date = DAY): Booking {
  return Booking.createOnline({
    id: 'b-1',
    courtId: 'court-a',
    playerId: PLAYER,
    range: new TimeRange(at(from, date), at(to, date)),
    price: Money.of(120_000),
    createdAt: at('08:00'),
  });
}

function withStatus(status: BookingStatus, from = '18:00', to = '19:00'): Booking {
  const snapshot: BookingSnapshot = { ...online(from, to).toSnapshot(), status };
  return Booking.reconstitute(snapshot);
}

/** Error thrown by fn, asserting its class. */
function thrown<T extends Error>(fn: () => unknown, cls: new (...args: never[]) => T): T {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(cls);
    return e as T;
  }
  throw new Error('expected an error');
}

describe('S02-8 factories (BR-11, BR-26, BR-33)', () => {
  it('creates an online booking as BOOKED, owned and created by the Player', () => {
    const b = online();
    expect(b.getStatus()).toBe('BOOKED');
    expect(b.channel).toBe('ONLINE');
    expect(b.playerId).toBe(PLAYER);
    expect(b.createdBy).toBe(PLAYER);
    expect(b.walkInCustomer).toBeNull();
    expect(b.price.vnd).toBe(120_000);
    expect(b.getCancellation()).toBeNull();
  });

  it('creates a walk-in booking as CHECKED_IN, created by Staff, without a Player', () => {
    const customer = WalkInCustomer.create(
      { fullName: 'Khách lẻ', phone: '0901234567', consent: true },
      at('14:15'),
    );
    const b = Booking.createWalkIn({
      id: 'w-1',
      courtId: 'court-a',
      staffId: STAFF,
      customer,
      range: new TimeRange(at('14:30'), at('15:30')),
      price: Money.of(80_000),
      createdAt: at('14:15'),
    });
    expect(b.getStatus()).toBe('CHECKED_IN');
    expect(b.channel).toBe('WALK_IN');
    expect(b.playerId).toBeNull();
    expect(b.createdBy).toBe(STAFF);
    expect(b.walkInCustomer).toBe(customer);
  });

  it('round-trips through a snapshot', () => {
    const b = online();
    const copy = Booking.reconstitute(b.toSnapshot());
    expect(copy.toSnapshot()).toEqual(b.toSnapshot());
  });
});

describe('S02-9 check-in window for an 18:00 start (AC-07.2, EP-18, DT-3)', () => {
  it('rejects 17:44 with the opening-time message', () => {
    const b = online();
    const e = thrown(() => b.checkIn(at('17:44'), policy), RuleViolationError);
    expect(e.message).toBe('Check-in chỉ mở từ 17:45 (trước 15 phút)');
    expect(b.getStatus()).toBe('BOOKED');
  });

  it.each(['17:45', '18:00', '18:25'])('accepts %s', (time) => {
    const b = online();
    b.checkIn(at(time), policy);
    expect(b.getStatus()).toBe('CHECKED_IN');
  });

  it('rejects 18:26 as too late', () => {
    const b = online();
    const e = thrown(() => b.checkIn(at('18:26'), policy), RuleViolationError);
    expect(e.message).toBe('Đã hết thời gian check-in');
    expect(b.getStatus()).toBe('BOOKED');
  });

  it('uses the configured offsets in the message', () => {
    const custom = BookingPolicy.DEFAULT.with({ checkInOpensBeforeMinutes: 30 });
    const e = thrown(() => online().checkIn(at('17:29'), custom), RuleViolationError);
    expect(e.message).toBe('Check-in chỉ mở từ 17:30 (trước 30 phút)');
  });
});

describe('S02-10 no-show (AC-07.3, AC-07.13, BR-30)', () => {
  it('rejects marking at exactly start + 25 min', () => {
    const b = online('18:00', '20:00');
    const e = thrown(() => b.markNoShow(at('18:25'), policy), RuleViolationError);
    expect(e.message).toBe('Chỉ có thể đánh dấu vắng mặt sau 18:25');
    expect(b.getStatus()).toBe('BOOKED');
  });

  it('accepts marking strictly after start + 25 min and makes the booking inactive', () => {
    const b = online('18:00', '20:00');
    b.markNoShow(at('18:26'), policy);
    expect(b.getStatus()).toBe('NO_SHOW');
    expect(b.isActive()).toBe(false);
  });
});

describe('S02-11 Player online cancellation (BR-08 – BR-10, DT-2)', () => {
  it('accepts at exactly the 6-hour deadline (AC-05.8)', () => {
    const b = online('18:00', '19:00');
    b.cancel(PLAYER, 'PLAYER_ONLINE', at('12:00'), policy);
    expect(b.getStatus()).toBe('CANCELLED');
    expect(b.getCancellation()).toEqual({
      cancelledBy: PLAYER,
      reason: 'PLAYER_ONLINE',
      cancelledAt: at('12:00'),
    });
  });

  it('rejects one minute inside the deadline and keeps BOOKED (AC-05.9)', () => {
    const b = online('18:00', '19:00');
    const e = thrown(
      () => b.cancel(PLAYER, 'PLAYER_ONLINE', at('12:01'), policy),
      RuleViolationError,
    );
    expect(e.message).toBe('Đã quá hạn hủy trực tuyến, vui lòng liên hệ sân');
    expect(b.getStatus()).toBe('BOOKED');
    expect(b.getCancellation()).toBeNull();
  });

  it.each(['18:00', '18:30'])('rejects cancellation at %s, after the start (AC-05.10)', (time) => {
    const b = online('18:00', '19:00');
    const e = thrown(() => b.cancel(PLAYER, 'PLAYER_ONLINE', at(time), policy), RuleViolationError);
    expect(e.message).toBe('Đặt sân đã bắt đầu, không thể hủy');
    expect(b.getStatus()).toBe('BOOKED');
  });

  it('applies a changed deadline M = 12 h (AC-06.10)', () => {
    const m12 = BookingPolicy.DEFAULT.with({ cancellationDeadlineMinutes: 720 });
    const late = online('20:00', '21:00');
    expect(() => late.cancel(PLAYER, 'PLAYER_ONLINE', at('10:00'), m12)).toThrow(
      'Đã quá hạn hủy trực tuyến, vui lòng liên hệ sân',
    );
    const exact = online('22:00', '23:00');
    exact.cancel(PLAYER, 'PLAYER_ONLINE', at('10:00'), m12);
    expect(exact.getStatus()).toBe('CANCELLED');
  });
});

describe('S02-12 Staff / Admin cancellation (AC-07.8, AC-07.9, BR-28)', () => {
  it('ignores the online deadline and records the actor and reason', () => {
    const b = online('18:00', '19:00');
    b.cancel(STAFF, 'CUSTOMER_REQUEST', at('15:00'), policy);
    expect(b.getStatus()).toBe('CANCELLED');
    expect(b.getCancellation()).toEqual({
      cancelledBy: STAFF,
      reason: 'CUSTOMER_REQUEST',
      cancelledAt: at('15:00'),
    });
  });

  it('rejects cancellation after the start (AC-07.9)', () => {
    const b = online('18:00', '19:00');
    expect(() => b.cancel(STAFF, 'VENUE_PROBLEM', at('18:00'), policy)).toThrow(RuleViolationError);
    expect(b.getStatus()).toBe('BOOKED');
  });
});

describe('S02-13 Pending payment cancellation (BR-09, DT-2 R2)', () => {
  it('lets the Player cancel inside the deadline', () => {
    const b = withStatus('PENDING_PAYMENT');
    b.cancel(PLAYER, 'PLAYER_ONLINE', at('17:00'), policy);
    expect(b.getStatus()).toBe('CANCELLED');
  });

  it('still rejects after the start (BR-10)', () => {
    const b = withStatus('PENDING_PAYMENT');
    expect(() => b.cancel(PLAYER, 'PLAYER_ONLINE', at('18:00'), policy)).toThrow(
      'Đặt sân đã bắt đầu, không thể hủy',
    );
  });
});

describe('S02-14 terminal statuses (AC-07.10b, EP-23)', () => {
  const terminal: BookingStatus[] = ['COMPLETED', 'CANCELLED', 'NO_SHOW'];
  const operations: [string, (b: Booking) => void][] = [
    ['check-in', (b) => b.checkIn(at('18:00'), policy)],
    ['no-show', (b) => b.markNoShow(at('18:30'), policy)],
    ['cancel', (b) => b.cancel(STAFF, 'CUSTOMER_REQUEST', at('12:00'), policy)],
    ['complete', (b) => b.complete(at('19:00'))],
  ];

  for (const status of terminal) {
    it.each(operations)(`${status}: %s is rejected and the status is unchanged`, (_name, op) => {
      const b = withStatus(status);
      const e = thrown(() => op(b), InvalidTransitionError);
      expect(e.message).toBe('Đặt sân đã kết thúc, không thể thay đổi trạng thái');
      expect(b.getStatus()).toBe(status);
    });
  }
});

describe('S02-15 Checked-in transitions (BR-25, BR-27)', () => {
  it.each<[string, (b: Booking) => void]>([
    ['check-in', (b) => b.checkIn(at('18:00'), policy)],
    ['no-show', (b) => b.markNoShow(at('18:30'), policy)],
    ['cancel', (b) => b.cancel(STAFF, 'CUSTOMER_REQUEST', at('17:00'), policy)],
  ])('rejects %s on a CHECKED_IN booking', (_name, op) => {
    const b = withStatus('CHECKED_IN');
    const e = thrown(() => op(b), InvalidTransitionError);
    expect(e.message).toBe('Trạng thái đặt sân hiện tại không cho phép thao tác này');
    expect(b.getStatus()).toBe('CHECKED_IN');
  });

  it('completes only when the end time is reached (AC-07.10a)', () => {
    const b = withStatus('CHECKED_IN');
    expect(() => b.complete(at('18:59'))).toThrow(RuleViolationError);
    expect(b.getStatus()).toBe('CHECKED_IN');
    b.complete(at('19:00'));
    expect(b.getStatus()).toBe('COMPLETED');
  });

  it('does not complete a BOOKED booking', () => {
    const b = online();
    expect(() => b.complete(at('19:00'))).toThrow(InvalidTransitionError);
    expect(b.getStatus()).toBe('BOOKED');
  });

  it('does not check in a PENDING_PAYMENT booking', () => {
    const b = withStatus('PENDING_PAYMENT');
    expect(() => b.checkIn(at('18:00'), policy)).toThrow(InvalidTransitionError);
  });
});

describe('S02-16 isActive, isOwnedBy, hasStarted', () => {
  it.each<[BookingStatus, boolean]>([
    ['PENDING_PAYMENT', true],
    ['BOOKED', true],
    ['CHECKED_IN', true],
    ['COMPLETED', false],
    ['CANCELLED', false],
    ['NO_SHOW', false],
  ])('%s active = %s (BR-03)', (status, active) => {
    expect(withStatus(status).isActive()).toBe(active);
  });

  it('checks ownership (AC-03.9)', () => {
    expect(online().isOwnedBy(PLAYER)).toBe(true);
    expect(online().isOwnedBy('player-2')).toBe(false);
  });

  it('a walk-in booking is owned by no Player', () => {
    const b = Booking.createWalkIn({
      id: 'w-2',
      courtId: 'court-a',
      staffId: STAFF,
      customer: WalkInCustomer.create(
        { fullName: 'K', phone: '0901234567', consent: true },
        at('14:15'),
      ),
      range: new TimeRange(at('14:30'), at('15:30')),
      price: Money.of(80_000),
      createdAt: at('14:15'),
    });
    expect(b.isOwnedBy(STAFF)).toBe(false);
  });

  it('has started from the start instant on', () => {
    expect(online().hasStarted(at('17:59'))).toBe(false);
    expect(online().hasStarted(at('18:00'))).toBe(true);
  });
});

describe('BookingPolicy (§4.1 #7)', () => {
  it('has the PA2 defaults and derives the temporal bounds', () => {
    expect(BookingPolicy.DEFAULT).toMatchObject({
      advanceWindowDays: 14,
      quotaMinutes: 600,
      cancellationDeadlineMinutes: 360,
      leadTimeMinutes: 30,
      minDurationMinutes: 60,
      slotMinutes: 30,
      checkInOpensBeforeMinutes: 15,
      checkInClosesAfterMinutes: 25,
    });
    expect(BookingPolicy.DEFAULT.peakStart.toString()).toBe('17:00');
    expect(BookingPolicy.DEFAULT.peakEnd.toString()).toBe('21:00');
    const start = at('18:00');
    expect(policy.checkInOpensAt(start)).toEqual(at('17:45'));
    expect(policy.checkInClosesAt(start)).toEqual(at('18:25'));
    expect(policy.cancellationDeadline(start)).toEqual(at('12:00'));
  });
});

describe('S02-17 DomainError hierarchy (§4.2)', () => {
  it.each<[DomainError, string, string]>([
    [new SlotTakenError(), 'SLOT_TAKEN', 'Khung giờ này không còn trống'],
    [
      new PriceChangedError(Money.of(200_000)),
      'PRICE_CHANGED',
      'Giá đã thay đổi, vui lòng xác nhận lại',
    ],
    [new NotFoundError(), 'NOT_FOUND', 'Không tìm thấy dữ liệu yêu cầu'],
    [new InvalidCredentialsError(), 'INVALID_CREDENTIALS', 'Email hoặc mật khẩu không đúng'],
    [new LoginLockedError(at('10:24')), 'LOGIN_LOCKED', 'Tài khoản tạm khóa đăng nhập 15 phút'],
    [
      new RuleViolationError([
        { code: 'X', message: 'Thông báo A' },
        { code: 'Y', message: 'B' },
      ]),
      'RULE_VIOLATION',
      'Thông báo A',
    ],
    [
      new InvalidTransitionError('BOOKED', 'COMPLETED', 'Thông báo'),
      'INVALID_TRANSITION',
      'Thông báo',
    ],
  ])('%s', (error, code, message) => {
    expect(error).toBeInstanceOf(DomainError);
    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBe(code);
    expect(error.message).toBe(message);
  });

  it('carries extra data', () => {
    expect(new PriceChangedError(Money.of(200_000)).currentPrice.vnd).toBe(200_000);
    expect(new LoginLockedError(at('10:24')).lockedUntil).toEqual(at('10:24'));
    expect(() => new RuleViolationError([])).toThrow(RangeError);
  });
});
