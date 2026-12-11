/** Spec 06 S06-10: Court entity (PA3 C3). */
import { describe, expect, it } from 'vitest';
import { Court, parseOpeningHours, validateCourtData } from '../../../src/domain/court.js';
import { RuleViolationError } from '../../../src/domain/errors.js';

const data = { name: ' Sân 04 ', location: 'Khu B', capacity: 4, surfaceType: 'Thảm PVC' };

const fieldsOf = (fn: () => unknown): Record<string, string> => {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(RuleViolationError);
    return Object.fromEntries(
      (e as RuleViolationError).violations.map((v) => [v.field ?? '', v.message]),
    );
  }
  throw new Error('expected a RuleViolationError');
};

describe('Court', () => {
  it('create: Active, default hours 05:00 – 23:00, trimmed fields (UC-17, BR-01)', () => {
    const c = Court.create('c1', data);
    expect(c.getStatus()).toBe('ACTIVE');
    expect(c.isBookable()).toBe(true);
    expect(c.getDetails()).toEqual({
      name: 'Sân 04',
      location: 'Khu B',
      capacity: 4,
      surfaceType: 'Thảm PVC',
    });
    expect(c.getOpeningHours().open.toString()).toBe('05:00');
    expect(c.getOpeningHours().close.toString()).toBe('23:00');
  });

  it('reports every invalid field (UC-17 A2)', () => {
    expect(
      fieldsOf(() => validateCourtData({ name: ' ', location: null, capacity: 0, surfaceType: 5 })),
    ).toEqual({
      name: 'Vui lòng nhập tên sân',
      location: 'Vui lòng nhập vị trí',
      capacity: 'Sức chứa phải là số nguyên lớn hơn 0',
      surfaceType: 'Vui lòng nhập mặt sân',
    });
  });

  it.each([1.5, '4', -1, 32_768, Number.NaN])('rejects capacity %s', (capacity) => {
    expect(fieldsOf(() => validateCourtData({ ...data, capacity }))).toEqual({
      capacity: 'Sức chứa phải là số nguyên lớn hơn 0',
    });
  });

  it('limits text lengths to the column sizes (code points)', () => {
    expect(() => validateCourtData({ ...data, name: 'a'.repeat(100) })).not.toThrow();
    expect(
      fieldsOf(() =>
        validateCourtData({
          ...data,
          name: 'a'.repeat(101),
          location: 'b'.repeat(151),
          surfaceType: 'c'.repeat(81),
        }),
      ),
    ).toEqual({
      name: 'Tên sân tối đa 100 ký tự',
      location: 'Vị trí tối đa 150 ký tự',
      surfaceType: 'Mặt sân tối đa 80 ký tự',
    });
  });

  it('updateDetails validates and replaces the details', () => {
    const c = Court.create('c1', data);
    c.updateDetails({ ...data, surfaceType: 'Gỗ thảm' });
    expect(c.getDetails().surfaceType).toBe('Gỗ thảm');
    expect(() => {
      c.updateDetails({ ...data, name: '' });
    }).toThrow(RuleViolationError);
    expect(c.getDetails().name).toBe('Sân 04');
  });

  it('deactivate is refused while bookings remain (BR-14); activate restores', () => {
    const c = Court.create('c1', data);
    expect(() => {
      c.deactivate(1);
    }).toThrow('Không thể ngừng hoạt động sân còn lịch đặt');
    expect(c.getStatus()).toBe('ACTIVE');
    c.deactivate(0);
    expect(c.isBookable()).toBe(false);
    c.activate();
    expect(c.getStatus()).toBe('ACTIVE');
  });

  it('changeOpeningHours replaces the hours', () => {
    const c = Court.create('c1', data);
    c.changeOpeningHours(parseOpeningHours('06:00', '22:00'));
    expect(c.getOpeningHours().open.toString()).toBe('06:00');
  });
});

describe('parseOpeningHours (UC-18 step 4)', () => {
  it('requires close later than open', () => {
    expect(fieldsOf(() => parseOpeningHours('21:00', '21:00'))).toEqual({
      closeTime: 'Giờ đóng cửa phải sau giờ mở cửa',
    });
    expect(fieldsOf(() => parseOpeningHours('22:00', '06:00'))).toEqual({
      closeTime: 'Giờ đóng cửa phải sau giờ mở cửa',
    });
  });

  it('rejects malformed times', () => {
    expect(fieldsOf(() => parseOpeningHours('5:00', 24))).toEqual({
      openTime: 'Giờ không hợp lệ',
      closeTime: 'Giờ không hợp lệ',
    });
  });
});
