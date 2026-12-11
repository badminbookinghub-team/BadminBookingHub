import type { BookingRepository } from '../../ports/booking-repository.js';
import type { Clock } from '../../ports/clock.js';
import type { UnitOfWork } from '../../ports/unit-of-work.js';

/** Time-driven status changes (PA3 BookingMaintenanceService, G10). Never marks No-show (BR-30). */
export class BookingMaintenanceService {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly bookings: BookingRepository,
    private readonly clock: Clock,
  ) {}

  /** Checked-in → Completed for every booking whose end time is reached (BR-27, AC-07.10a). */
  completeDue(): Promise<number> {
    return this.uow.run(async () => {
      const now = this.clock.now();
      const due = await this.bookings.listDueForCompletionForUpdate(now);
      for (const booking of due) {
        booking.complete(now);
        await this.bookings.saveStatus(booking, now);
      }
      return due.length;
    });
  }
}
