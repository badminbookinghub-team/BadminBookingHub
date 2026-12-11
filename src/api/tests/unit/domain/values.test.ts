/** Spec 02 S02-1 … S02-7: value objects and venue time. */
import { describe, expect, it } from 'vitest';
import { Email } from '../../../src/domain/email.js';
import { RuleViolationError } from '../../../src/domain/errors.js';
import { Money } from '../../../src/domain/money.js';
import { LocalTime, OpeningHours } from '../../../src/domain/opening-hours.js';
import { PhoneNumber } from '../../../src/domain/phone-number.js';
import { TimeRange } from '../../../src/domain/time-range.js';
import {
  addDays,
  atLocal,
  formatLocalTime,
  localDateOf,
  localDayOfWeek,
  minutesOfLocalDay,
} from '../../../src/domain/time.js';
import { WalkInCustomer } from '../../../src/domain/walk-in-customer.js';

const at = (date: string, time: string) => atLocal(date, time);
const r = (date: string, from: string, to: string) => new TimeRange(at(date, from), at(date, to));

function violations(fn: () => unknown) {
  try {
    fn();
  } catch (e) {
    if (e instanceof RuleViolationError) return e.violations;
    throw e;
  }
  throw new Error('expected RuleViolationError');
}

describe('S02-4 venue time (UTC+7)', () => {
  it('maps UTC instants to the venue date and time', () => {
    const d = new Date('2026-11-02T03:00:00Z');
    expect(localDateOf(d)).toBe('2026-11-02');
    expect(formatLocalTime(d)).toBe('10:00');
    expect(minutesOfLocalDay(d)).toBe(600);
    expect(localDayOfWeek(d)).toBe(1);
  });

  it('handles the local date change before UTC midnight', () => {
    const d = new Date('2026-11-01T17:30:00Z');
    expect(localDateOf(d)).toBe('2026-11-02');
    expect(formatLocalTime(d)).toBe('00:30');
  });

  it('builds instants from local date and time and adds days', () => {
    expect(atLocal('2026-11-09', '18:00').toISOString()).toBe('2026-11-09T11:00:00.000Z');
    expect(addDays('2026-11-02', 14)).toBe('2026-11-16');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('S02-1 / S02-2 TimeRange (C2)', () => {
  it('treats ranges as half-open (AC-03.4)', () => {
    expect(r('2026-11-09', '18:00', '19:00').overlaps(r('2026-11-09', '19:00', '20:00'))).toBe(
      false,
    );
    expect(r('2026-11-09', '18:00', '19:00').overlaps(r('2026-11-09', '18:30', '19:30'))).toBe(
      true,
    );
    expect(r('2026-11-09', '17:00', '20:00').overlaps(r('2026-11-09', '18:00', '19:00'))).toBe(
      true,
    );
  });

  it('computes duration and splits into 30-minute blocks', () => {
    const range = r('2026-11-02', '16:00', '18:00');
    expect(range.durationMinutes()).toBe(120);
    const blocks = range.split(30);
    expect(blocks.map((b) => formatLocalTime(b.start))).toEqual([
      '16:00',
      '16:30',
      '17:00',
      '17:30',
    ]);
    expect(blocks.every((b) => b.durationMinutes() === 30)).toBe(true);
  });

  it('builds a range from a start and a duration', () => {
    const range = TimeRange.of(at('2026-11-02', '14:30'), 60);
    expect(range.equals(r('2026-11-02', '14:30', '15:30'))).toBe(true);
  });

  it('rejects an empty or inverted range', () => {
    const t = at('2026-11-02', '10:00');
    expect(() => new TimeRange(t, t)).toThrow(RangeError);
    expect(() => TimeRange.of(t, 0)).toThrow(RangeError);
  });

  it('checks alignment to the 30-minute grid (BR-02)', () => {
    expect(r('2026-11-09', '10:30', '11:30').isAlignedTo(30)).toBe(true);
    expect(r('2026-11-09', '18:15', '19:15').isAlignedTo(30)).toBe(false);
    const withSeconds = new TimeRange(
      new Date('2026-11-09T03:00:30Z'),
      new Date('2026-11-09T04:00:30Z'),
    );
    expect(withSeconds.isAlignedTo(30)).toBe(false);
  });
});

describe('S02-3 OpeningHours (BR-01)', () => {
  const hours = new OpeningHours(LocalTime.parse('05:00'), LocalTime.parse('23:00'));

  it('accepts a booking ending exactly at closing time (AC-05.11)', () => {
    expect(hours.contains(r('2026-11-09', '22:00', '23:00'))).toBe(true);
    expect(hours.contains(r('2026-11-09', '05:00', '06:00'))).toBe(true);
  });

  it.each([
    ['22:00', '23:30'],
    ['04:30', '05:30'],
    ['22:30', '23:30'],
  ])('rejects %s–%s (AC-05.1, AC-07.12)', (from, to) => {
    expect(hours.contains(r('2026-11-09', from, to))).toBe(false);
  });

  it('rejects a range that crosses midnight', () => {
    const late = new OpeningHours(LocalTime.parse('05:00'), LocalTime.parse('23:59'));
    const range = new TimeRange(at('2026-11-09', '23:30'), at('2026-11-10', '00:30'));
    expect(late.contains(range)).toBe(false);
  });

  it('requires close after open and valid HH:MM values', () => {
    expect(() => new OpeningHours(LocalTime.parse('22:00'), LocalTime.parse('22:00'))).toThrow(
      RangeError,
    );
    expect(() => LocalTime.parse('24:00')).toThrow(RangeError);
    expect(() => LocalTime.parse('7:00')).toThrow(RangeError);
    expect(LocalTime.parse('17:30').minutes).toBe(1050);
    expect(LocalTime.parse('05:00').toString()).toBe('05:00');
  });
});

describe('Money (BR-36)', () => {
  it('holds whole non-negative VND', () => {
    expect(Money.of(80_000).plus(Money.of(40_000)).vnd).toBe(120_000);
    expect(Money.of(0).equals(Money.ZERO)).toBe(true);
    expect(() => Money.of(-1)).toThrow(RangeError);
    expect(() => Money.of(1.5)).toThrow(RangeError);
  });
});

describe('S02-5 Email (BR-38)', () => {
  it('normalises whitespace and case', () => {
    expect(Email.of('  User@Example.com ').value).toBe('user@example.com');
  });

  it('reports an empty email', () => {
    expect(violations(() => Email.of('   '))).toEqual([
      { code: 'EMAIL_REQUIRED', field: 'email', message: 'Vui lòng nhập email' },
    ]);
  });

  it.each(['user', 'user@', '@example.com', 'user@example', 'a b@example.com'])(
    'reports malformed email %j',
    (raw) => {
      expect(violations(() => Email.of(raw))).toEqual([
        { code: 'EMAIL_INVALID', field: 'email', message: 'Email không đúng định dạng' },
      ]);
    },
  );
});

describe('S02-6 PhoneNumber (BR-36, AC-01.10)', () => {
  it('accepts 10 digits starting with 0', () => {
    expect(PhoneNumber.of(' 0901234567 ').value).toBe('0901234567');
  });

  it.each(['', '090123456', '1901234567', '09012345678', '09a1234567'])('rejects %j', (raw) => {
    expect(violations(() => PhoneNumber.of(raw))).toEqual([
      {
        code: 'PHONE_INVALID',
        field: 'phone',
        message: 'Số điện thoại phải gồm 10 chữ số, bắt đầu bằng 0',
      },
    ]);
  });
});

describe('S02-7 WalkInCustomer (BR-33, NFR-09)', () => {
  const now = at('2026-11-02', '14:15');

  it('records the consent time', () => {
    const c = WalkInCustomer.create(
      { fullName: ' Nguyễn Văn A ', phone: '0901234567', consent: true },
      now,
    );
    expect(c.fullName).toBe('Nguyễn Văn A');
    expect(c.phone.value).toBe('0901234567');
    expect(c.consentAt).toEqual(now);
  });

  it('rejects missing consent with the AC-07.6a message', () => {
    expect(
      violations(() =>
        WalkInCustomer.create(
          { fullName: 'Nguyễn Văn A', phone: '0901234567', consent: false },
          now,
        ),
      ),
    ).toEqual([
      {
        code: 'CONSENT_REQUIRED',
        field: 'consent',
        message: 'Cần xác nhận khách hàng đã đồng ý với chính sách dữ liệu cá nhân',
      },
    ]);
  });

  it('reports every invalid field at once', () => {
    const v = violations(() =>
      WalkInCustomer.create({ fullName: ' ', phone: '123', consent: false }, now),
    );
    expect(v.map((x) => x.field)).toEqual(['fullName', 'phone', 'consent']);
    expect(v[0]?.message).toBe('Vui lòng nhập họ và tên');
  });
});
