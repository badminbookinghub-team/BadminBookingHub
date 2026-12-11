import type { Booking } from '../../domain/booking.js';
import { NotFoundError } from '../../domain/errors.js';
import type { BookingRepository } from '../../ports/booking-repository.js';
import type { Clock } from '../../ports/clock.js';
import type { CourtRepository } from '../../ports/court-repository.js';
import type { SettingsService } from '../settings/settings-service.js';
import { isBookingId, myBookingView, type MyBookingView } from './booking-view.js';

export interface QuotaUsage {
  readonly usedMinutes: number;
  readonly quotaMinutes: number;
}

export interface MyBookingsView {
  readonly upcoming: readonly MyBookingView[];
  readonly past: readonly MyBookingView[];
  readonly quota: QuotaUsage;
}

/** Read side of the booking module (PA3 BookingQueryService): My Bookings, UC-10. */
export class BookingQueryService {
  constructor(
    private readonly bookings: BookingRepository,
    private readonly courts: CourtRepository,
    private readonly settings: SettingsService,
    private readonly clock: Clock,
  ) {}

  /** UC-10 steps 2 – 4: only the Player's own bookings (NFR-15), split by time (D-26). */
  async listMine(playerId: string): Promise<MyBookingsView> {
    const now = this.clock.now();
    const policy = await this.settings.currentPolicy();
    const [own, courts, usedMinutes] = await Promise.all([
      this.bookings.listByPlayer(playerId),
      this.courts.listAll(),
      this.bookings.upcomingOnlineMinutes(playerId, now),
    ]);
    const names = new Map(courts.map((c) => [c.id, c.getDetails().name]));
    const view = (b: Booking) => myBookingView(b, names.get(b.courtId) ?? '', now, policy);
    const byStart = (a: Booking, b: Booking) => a.range.start.getTime() - b.range.start.getTime();
    return {
      upcoming: own
        .filter((b) => b.range.end > now)
        .sort(byStart)
        .map(view),
      past: own
        .filter((b) => b.range.end <= now)
        .sort((a, b) => byStart(b, a))
        .map(view),
      quota: { usedMinutes, quotaMinutes: policy.quotaMinutes },
    };
  }

  /** UC-10 A2: one booking of the Player; anything else is NotFound (E2, AC-03.9). */
  async getMine(playerId: string, bookingId: string): Promise<MyBookingView> {
    const booking = isBookingId(bookingId) ? await this.bookings.findById(bookingId) : null;
    if (booking === null || !booking.isOwnedBy(playerId)) throw new NotFoundError();
    const court = await this.courts.findById(booking.courtId);
    return myBookingView(
      booking,
      court?.getDetails().name ?? '',
      this.clock.now(),
      await this.settings.currentPolicy(),
    );
  }
}
