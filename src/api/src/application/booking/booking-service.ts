import { Booking } from '../../domain/booking.js';
import { firstViolation, ONLINE_RULES } from '../../domain/booking-rules.js';
import type { Court } from '../../domain/court.js';
import {
  NotFoundError,
  PriceChangedError,
  RuleViolationError,
  SlotTakenError,
} from '../../domain/errors.js';
import { MSG } from '../../domain/messages.js';
import type { Money } from '../../domain/money.js';
import type { PriceBand } from '../../domain/pricing.js';
import { formatLocalTime, localDateOf } from '../../domain/time.js';
import type { TimeRange } from '../../domain/time-range.js';
import type { BookingRepository } from '../../ports/booking-repository.js';
import type { Clock } from '../../ports/clock.js';
import type { CourtRepository } from '../../ports/court-repository.js';
import type { IdGenerator } from '../../ports/id-generator.js';
import type { UnitOfWork } from '../../ports/unit-of-work.js';
import type { PricingService } from '../pricing/pricing-service.js';
import type { SettingsService } from '../settings/settings-service.js';
import { parseBookingRequest, type BookingRequestInput } from './booking-request.js';
import {
  bookingView,
  isBookingId,
  myBookingView,
  type BookingView,
  type MyBookingView,
} from './booking-view.js';

export { bookingCode, bookingView, type BookingView } from './booking-view.js';

/** Largest value of bookings.total_price_vnd (INTEGER, D-23). */
const MAX_TOTAL_VND = 2_147_483_647;

export interface QuoteLine {
  readonly band: PriceBand;
  readonly startTime: string;
  readonly endTime: string;
  readonly blocks: number;
  readonly hourlyRateVnd: number;
  readonly amountVnd: number;
}

export interface QuoteView {
  readonly courtId: string;
  readonly courtName: string;
  readonly date: string;
  readonly startTime: string;
  readonly endTime: string;
  readonly durationMinutes: number;
  readonly totalPriceVnd: number;
  readonly breakdown: readonly QuoteLine[];
}

/** Online booking commands (PA3 BookingService; UC-06 with UC-07, UC-08, UC-09). */
export class BookingService {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly bookings: BookingRepository,
    private readonly courts: CourtRepository,
    private readonly pricing: PricingService,
    private readonly settings: SettingsService,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
  ) {}

  /** UC-06 steps 4 – 7: rules, early availability check and price; nothing is persisted. */
  async quote(playerId: string, input: BookingRequestInput): Promise<QuoteView> {
    const { courtId, range } = parseBookingRequest(input);
    const court = this.activeCourt(await this.courts.findById(courtId));
    await this.checkRules(court, playerId, range);
    if (!(await this.bookings.isFree(court.id, range))) throw new SlotTakenError();
    const { total, lines } = await this.pricing.quoteDetailed(court.id, range);
    return {
      courtId: court.id,
      courtName: court.getDetails().name,
      date: localDateOf(range.start),
      startTime: formatLocalTime(range.start),
      endTime: formatLocalTime(range.end),
      durationMinutes: range.durationMinutes(),
      totalPriceVnd: total.vnd,
      breakdown: lines.map((l) => ({
        band: l.band,
        startTime: formatLocalTime(l.start),
        endTime: formatLocalTime(l.end),
        blocks: l.blocks,
        hourlyRateVnd: l.hourlyRate.vnd,
        amountVnd: l.amount.vnd,
      })),
    };
  }

  /** UC-06 steps 9 – 11 in one transaction: locks, rules, price check, insert (ADR-001, D-16). */
  async createOnline(
    playerId: string,
    input: BookingRequestInput,
    expectedPriceVnd: unknown,
  ): Promise<BookingView> {
    const { courtId, range } = parseBookingRequest(input);
    if (typeof expectedPriceVnd !== 'number' || !Number.isSafeInteger(expectedPriceVnd)) {
      throw RuleViolationError.single('NUMBER_REQUIRED', MSG.numberRequired, 'expectedPriceVnd');
    }
    return this.uow.run(async () => {
      await this.bookings.lockPlayer(playerId);
      // Court row lock: serialises creations on one court (no exclusion-check deadlock, D-16) and
      // against deactivation (D-22). Lock order is always player → court.
      const court = this.activeCourt(await this.courts.findByIdForUpdate(courtId));
      await this.checkRules(court, playerId, range);
      const price = await this.pricing.quote(court.id, range);
      this.assertPrice(price, expectedPriceVnd);
      const booking = Booking.createOnline({
        id: this.ids.next(),
        courtId: court.id,
        playerId,
        range,
        price,
        createdAt: this.clock.now(),
      });
      await this.bookings.insert(booking);
      return bookingView(booking, court.getDetails().name);
    });
  }

  /**
   * UC-11 in one transaction: the row lock gives step 5 the latest status; `Booking.cancel` applies
   * BR-08, BR-10 and BR-25; the BR-28 record names the Player with reason Player online.
   */
  async cancelByPlayer(playerId: string, bookingId: string): Promise<MyBookingView> {
    return this.uow.run(async () => {
      const booking = isBookingId(bookingId)
        ? await this.bookings.findByIdForUpdate(bookingId)
        : null;
      if (booking === null || !booking.isOwnedBy(playerId)) throw new NotFoundError();
      const now = this.clock.now();
      const policy = await this.settings.currentPolicy();
      booking.cancel(playerId, 'PLAYER_ONLINE', now, policy);
      await this.bookings.saveCancellation(booking);
      const court = await this.courts.findById(booking.courtId);
      return myBookingView(booking, court?.getDetails().name ?? '', now, policy);
    });
  }

  private assertPrice(price: Money, expectedPriceVnd: number): void {
    if (price.vnd > MAX_TOTAL_VND) {
      throw RuleViolationError.single('TOTAL_TOO_LARGE', MSG.totalTooLarge);
    }
    if (price.vnd !== expectedPriceVnd) {
      throw new PriceChangedError(price);
    }
  }

  /** UC-08 online flow in order; the first violated rule is reported (D-25). */
  private async checkRules(court: Court, playerId: string, range: TimeRange): Promise<void> {
    const now = this.clock.now();
    const violation = firstViolation(ONLINE_RULES, {
      range,
      openingHours: court.getOpeningHours(),
      policy: await this.settings.currentPolicy(),
      now,
      upcomingMinutes: await this.bookings.upcomingOnlineMinutes(playerId, now),
    });
    if (violation !== null) throw new RuleViolationError([violation]);
  }

  private activeCourt(court: Court | null): Court {
    if (court === null || !court.isBookable()) throw new NotFoundError();
    return court;
  }
}
