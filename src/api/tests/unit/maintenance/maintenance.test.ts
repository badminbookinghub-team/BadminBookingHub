/** Spec 12 S12-1 … S12-4: BookingMaintenanceService and StatusScheduler. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StatusScheduler } from '../../../src/adapters/scheduler/status-scheduler.js';
import { BookingMaintenanceService } from '../../../src/application/booking/booking-maintenance-service.js';
import { Booking } from '../../../src/domain/booking.js';
import { Money } from '../../../src/domain/money.js';
import { TimeRange } from '../../../src/domain/time-range.js';
import { atLocal } from '../../../src/domain/time.js';
import type { BookingStatus } from '../../../src/domain/types.js';
import { DirectUnitOfWork, FakeClock, MemoryBookings } from '../../support/fakes.js';

let n = 0;
function booking(status: BookingStatus, from: string, to: string, date = '2026-11-02'): Booking {
  n += 1;
  const b = Booking.createOnline({
    id: `b-${String(n)}`,
    courtId: 'A',
    playerId: 'p1',
    range: new TimeRange(atLocal(date, from), atLocal(date, to)),
    price: Money.of(80_000),
    createdAt: atLocal('2026-11-01', '08:00'),
  });
  return Booking.reconstitute({ ...b.toSnapshot(), status });
}

describe('BookingMaintenanceService.completeDue (BR-27, BR-30)', () => {
  it('completes Checked-in bookings at their end only, never touches Booked', async () => {
    const repo = new MemoryBookings();
    const clock = new FakeClock('2026-11-02T11:59:00Z'); // 18:59
    const service = new BookingMaintenanceService(new DirectUnitOfWork(), repo, clock);
    const due = booking('CHECKED_IN', '18:00', '19:00');
    const earlier = booking('CHECKED_IN', '08:00', '09:00', '2026-11-01');
    const late = booking('BOOKED', '17:00', '18:00');
    const gone = booking('NO_SHOW', '16:00', '17:00');
    repo.bookings.push(due, earlier, late, gone);

    expect(await service.completeDue()).toBe(1);
    expect(repo.bookings.map((b) => b.getStatus())).toEqual([
      'CHECKED_IN',
      'COMPLETED',
      'BOOKED',
      'NO_SHOW',
    ]);
    clock.set('2026-11-02T12:00:00Z'); // 19:00
    expect(await service.completeDue()).toBe(1);
    expect(repo.bookings.map((b) => b.getStatus())).toEqual([
      'COMPLETED',
      'COMPLETED',
      'BOOKED',
      'NO_SHOW',
    ]);
    expect(await service.completeDue()).toBe(0);
  });
});

describe('StatusScheduler (G10)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('ticks at once and then every interval until stopped', async () => {
    vi.useFakeTimers();
    const task = vi.fn(() => Promise.resolve());
    const scheduler = new StatusScheduler([task], 60_000, () => undefined);
    scheduler.start();
    scheduler.start(); // idempotent
    await vi.advanceTimersByTimeAsync(0);
    expect(task).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(task).toHaveBeenCalledTimes(3);
    await scheduler.stop();
    await vi.advanceTimersByTimeAsync(600_000);
    expect(task).toHaveBeenCalledTimes(3);
  });

  it('never overlaps a running tick', async () => {
    let release: () => void = () => undefined;
    const task = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    const scheduler = new StatusScheduler([task], 60_000, () => undefined);
    const first = scheduler.tick();
    const second = scheduler.tick();
    expect(second).toBe(first);
    release();
    await first;
    expect(task).toHaveBeenCalledTimes(1);
    const third = scheduler.tick();
    release();
    await third;
    expect(task).toHaveBeenCalledTimes(2);
  });

  it('logs a failed task and still runs the others and later ticks', async () => {
    const errors: unknown[] = [];
    const boom = new Error('db down');
    const failing = vi.fn(() => Promise.reject(boom));
    const ok = vi.fn(() => Promise.resolve());
    const scheduler = new StatusScheduler([failing, ok], 60_000, (e) => errors.push(e));
    await scheduler.tick();
    await scheduler.tick();
    expect(errors).toEqual([boom, boom]);
    expect(ok).toHaveBeenCalledTimes(2);
    await scheduler.stop();
  });
});
