import type { Booking } from '../../domain/booking.js';
import { NotFoundError, RuleViolationError } from '../../domain/errors.js';
import { MSG } from '../../domain/messages.js';
import { addDays, atLocal, isLocalDate, localDateOf } from '../../domain/time.js';
import { TimeRange } from '../../domain/time-range.js';
import type { BookingRepository } from '../../ports/booking-repository.js';
import type { Clock } from '../../ports/clock.js';
import type { CourtRepository } from '../../ports/court-repository.js';
import type { SettingsService } from '../settings/settings-service.js';
import {
  isBookingId,
  myBookingView,
  scheduleRowView,
  type MyBookingView,
  type ScheduleRowView,
} from './booking-view.js';

export interface QuotaUsage {
  readonly usedMinutes: number;
  readonly quotaMinutes: number;
}

export interface MyBookingsView {
  readonly upcoming: readonly MyBookingView[];
  readonly past: readonly MyBookingView[];
  readonly quota: QuotaUsage;
}

/** One active court on the daily schedule (SCR-08 rows 2 – 3). */
export interface ScheduleCourtView {
  readonly id: string;
  readonly name: string;
  readonly openTime: string;
  readonly closeTime: string;
  /** Only for today: IN_USE when a Checked-in booking covers now (UC-12 step 4, A1). */
  readonly currentStatus: 'IN_USE' | 'FREE' | null;
  readonly bookings: readonly ScheduleRowView[];
}

export interface ScheduleView {
  readonly date: string;
  readonly isToday: boolean;
  readonly courts: readonly ScheduleCourtView[];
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

  /** UC-12: bookings of every status on the date for each active court (spec 11 §1). */
  async schedule(date?: unknown): Promise<ScheduleView> {
    const now = this.clock.now();
    const today = localDateOf(now);
    const day = date === undefined || date === '' ? today : date;
    if (typeof day !== 'string' || !isLocalDate(day)) {
      throw RuleViolationError.single('DATE_INVALID', MSG.dateInvalid, 'date');
    }
    const isToday = day === today;
    const policy = await this.settings.currentPolicy();
    const [courts, rows] = await Promise.all([
      this.courts.listActive(),
      this.bookings.listOverlapping(
        new TimeRange(atLocal(day, '00:00'), atLocal(addDays(day, 1), '00:00')),
      ),
    ]);
    return {
      date: day,
      isToday,
      courts: courts.map((court) => {
        const own = rows.filter((r) => r.booking.courtId === court.id);
        const inUse = own.some(
          (r) =>
            r.booking.getStatus() === 'CHECKED_IN' &&
            r.booking.range.start <= now &&
            now < r.booking.range.end,
        );
        const hours = court.getOpeningHours();
        return {
          id: court.id,
          name: court.getDetails().name,
          openTime: hours.open.toString(),
          closeTime: hours.close.toString(),
          currentStatus: isToday ? (inUse ? 'IN_USE' : 'FREE') : null,
          bookings: own.map((r) => scheduleRowView(r, now, policy)),
        };
      }),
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
