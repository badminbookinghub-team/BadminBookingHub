/** Spec 09 §2 / S09-14: ONLINE rule set boundaries (UC-08, EP-10 – EP-16). */
import { describe, expect, it } from 'vitest';
import { BookingPolicy } from '../../../src/domain/booking-policy.js';
import {
  earliestStart,
  firstViolation,
  formatHours,
  ONLINE_RULES,
  type OnlineRuleContext,
} from '../../../src/domain/booking-rules.js';
import { OpeningHours } from '../../../src/domain/opening-hours.js';
import { TimeRange } from '../../../src/domain/time-range.js';

const at = (local: string): Date => new Date(`${local}+07:00`);
const span = (date: string, from: string, to: string) =>
  new TimeRange(at(`${date}T${from}`), at(`${date}T${to}`));

const ctx = (range: TimeRange, over: Partial<OnlineRuleContext> = {}): OnlineRuleContext => ({
  range,
  openingHours: OpeningHours.DEFAULT,
  policy: BookingPolicy.DEFAULT,
  now: at('2026-11-02T10:00'),
  upcomingMinutes: 0,
  ...over,
});
const check = (range: TimeRange, over: Partial<OnlineRuleContext> = {}) =>
  firstViolation(ONLINE_RULES, ctx(range, over));

describe('ONLINE rules', () => {
  it.each([
    ['22:00', '23:30', 'Thời gian đặt nằm ngoài giờ mở cửa của sân'],
    ['04:30', '05:30', 'Thời gian đặt nằm ngoài giờ mở cửa của sân'],
    ['18:15', '19:15', 'Giờ bắt đầu phải là giờ chẵn hoặc giờ rưỡi'],
    ['18:00', '18:30', 'Thời lượng tối thiểu 60 phút, theo bước 30 phút'],
    ['18:00', '18:45', 'Thời lượng tối thiểu 60 phút, theo bước 30 phút'],
    ['18:00', '19:15', 'Thời lượng tối thiểu 60 phút, theo bước 30 phút'],
  ])('AC-05.1 %s – %s → %s', (from, to, message) => {
    expect(check(span('2026-11-09', from, to))?.message).toBe(message);
  });

  it('AC-05.11 ending exactly at closing time is accepted; 60 and 90 minutes are accepted', () => {
    expect(check(span('2026-11-09', '22:00', '23:00'))).toBeNull();
    expect(check(span('2026-11-09', '05:00', '06:30'))).toBeNull();
  });

  it('AC-05.3 / AC-05.4 lead time with the earliest start (EP-14)', () => {
    expect(check(span('2026-11-09', '17:30', '18:30'), { now: at('2026-11-09T17:00') })).toBeNull();
    expect(check(span('2026-11-09', '17:30', '18:30'), { now: at('2026-11-09T17:01') })).toEqual({
      code: 'LEAD_TIME',
      message: 'Phải đặt trước giờ chơi ít nhất 30 phút',
      details: { earliestStart: '2026-11-09T18:00' },
    });
    expect(check(span('2026-11-02', '08:00', '09:00'))?.code).toBe('LEAD_TIME');
  });

  it('AC-05.2a/b and AC-06.10 advance window (EP-10)', () => {
    expect(check(span('2026-11-16', '21:00', '22:00'))).toBeNull();
    expect(check(span('2026-11-17', '09:00', '10:00'))?.message).toBe(
      'Chỉ được đặt sân trước tối đa 14 ngày',
    );
    const seven = BookingPolicy.DEFAULT.with({ advanceWindowDays: 7 });
    expect(check(span('2026-11-09', '10:00', '11:00'), { policy: seven })).toBeNull();
    expect(check(span('2026-11-10', '10:00', '11:00'), { policy: seven })?.message).toBe(
      'Chỉ được đặt sân trước tối đa 7 ngày',
    );
  });

  it('AC-05.5 / AC-05.7 / AC-06.10 quota messages (EP-16)', () => {
    const r1 = span('2026-11-09', '10:00', '11:00');
    const r2 = span('2026-11-09', '10:00', '12:00');
    expect(check(r1, { upcomingMinutes: 540 })).toBeNull();
    expect(check(r2, { upcomingMinutes: 540 })?.message).toBe('Bạn chỉ có thể đặt thêm 1 giờ');
    expect(check(r1, { upcomingMinutes: 600 })?.message).toBe('Bạn đã đạt giới hạn 10 giờ đặt sân');
    expect(check(span('2026-11-09', '10:00', '11:30'), { upcomingMinutes: 540 })?.message).toBe(
      'Bạn chỉ có thể đặt thêm 1 giờ',
    );
    const eight = BookingPolicy.DEFAULT.with({ quotaMinutes: 480 });
    expect(check(r2, { upcomingMinutes: 420, policy: eight })?.message).toBe(
      'Bạn chỉ có thể đặt thêm 1 giờ',
    );
    expect(check(r1, { upcomingMinutes: 420, policy: eight })).toBeNull();
    expect(check(r2, { upcomingMinutes: 510 })?.message).toBe('Bạn chỉ có thể đặt thêm 1,5 giờ');
  });

  it('helpers', () => {
    expect(formatHours(60)).toBe('1');
    expect(formatHours(90)).toBe('1,5');
    expect(formatHours(600)).toBe('10');
    expect(earliestStart(at('2026-11-09T17:00'), 30, 30)).toEqual(at('2026-11-09T17:30'));
    expect(earliestStart(at('2026-11-09T17:01'), 30, 30)).toEqual(at('2026-11-09T18:00'));
  });
});
