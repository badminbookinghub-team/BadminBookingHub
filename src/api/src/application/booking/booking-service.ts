import { Booking } from '../../domain/booking.js';
import {
  firstViolation,
  ONLINE_RULES,
  WALK_IN_RULES,
  type BookingRule,
} from '../../domain/booking-rules.js';
import type { BookingPolicy } from '../../domain/booking-policy.js';
import type { Court } from '../../domain/court.js';
import {
  NotFoundError,
  PriceChangedError,
  RuleViolationError,
  SlotTakenError,
  type RuleViolation,
} from '../../domain/errors.js';
import { MSG } from '../../domain/messages.js';
import type { Money } from '../../domain/money.js';
import type { PriceBand } from '../../domain/pricing.js';
import { formatLocalTime, localDateOf } from '../../domain/time.js';
import type { TimeRange } from '../../domain/time-range.js';
import type { CancellationReason } from '../../domain/types.js';
import type { WalkInCustomer } from '../../domain/walk-in-customer.js';
import type { BookingRepository } from '../../ports/booking-repository.js';
import type { Clock } from '../../ports/clock.js';
import type { CourtRepository } from '../../ports/court-repository.js';
import type { IdGenerator } from '../../ports/id-generator.js';
import type { UnitOfWork } from '../../ports/unit-of-work.js';
import type { PricingService } from '../pricing/pricing-service.js';
import type { SettingsService } from '../settings/settings-service.js';
import {
  parseBookingRequest,
  parseWalkInCustomer,
  type BookingRequestInput,
  type WalkInCustomerInput,
} from './booking-request.js';
import {
  bookingView,
  isBookingId,
  myBookingView,
  scheduleRowView,
  type BookingView,
  type MyBookingView,
  type ScheduleRowView,
} from './booking-view.js';

/** Reasons Staff and Admin may give (BR-28, UC-16 step 3). */
const STAFF_REASONS: readonly CancellationReason[] = ['CUSTOMER_REQUEST', 'VENUE_PROBLEM'];

/** A walk-in request: the booking request plus the customer (SCR-09). */
export interface WalkInRequestInput extends BookingRequestInput {
  readonly customer: WalkInCustomerInput;
}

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

/** `expectedPriceVnd` is required and whole (UC-06 step 10, UC-15 step 11). */
function expectedPrice(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    throw RuleViolationError.single('NUMBER_REQUIRED', MSG.numberRequired, 'expectedPriceVnd');
  }
  return value;
}

/** Booking commands (PA3 BookingService C5): online and walk-in creation, cancellations, check-in, No-show. */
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
    return this.quoteFree(court, range);
  }

  /** UC-15 steps 6 – 9: customer, WALK_IN rules, early availability check and price. */
  async quoteWalkIn(input: WalkInRequestInput): Promise<QuoteView> {
    const { courtId, range } = parseBookingRequest(input);
    const court = this.activeCourt(await this.courts.findById(courtId));
    await this.checkWalkIn(court, range, input.customer);
    return this.quoteFree(court, range);
  }

  private async quoteFree(court: Court, range: TimeRange): Promise<QuoteView> {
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
    const expected = expectedPrice(expectedPriceVnd);
    return this.uow.run(async () => {
      await this.bookings.lockPlayer(playerId);
      // Court row lock: serialises creations on one court (no exclusion-check deadlock, D-16) and
      // against deactivation (D-22). Lock order is always player → court.
      const court = this.activeCourt(await this.courts.findByIdForUpdate(courtId));
      await this.checkRules(court, playerId, range);
      const price = await this.pricing.quote(court.id, range);
      this.assertPrice(price, expected);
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

  /** UC-15 steps 11 – 12 in one transaction: court lock, checks again, price check, insert. */
  async createWalkIn(
    staffId: string,
    input: WalkInRequestInput,
    expectedPriceVnd: unknown,
  ): Promise<ScheduleRowView> {
    const { courtId, range } = parseBookingRequest(input);
    const expected = expectedPrice(expectedPriceVnd);
    return this.uow.run(async () => {
      const court = this.activeCourt(await this.courts.findByIdForUpdate(courtId));
      const customer = await this.checkWalkIn(court, range, input.customer);
      const price = await this.pricing.quote(court.id, range);
      this.assertPrice(price, expected);
      const booking = Booking.createWalkIn({
        id: this.ids.next(),
        courtId: court.id,
        staffId,
        customer,
        range,
        price,
        createdAt: this.clock.now(),
      });
      await this.bookings.insert(booking);
      return scheduleRowView(
        { booking, customerName: customer.fullName, customerPhone: customer.phone.value },
        this.clock.now(),
        await this.settings.currentPolicy(),
      );
    });
  }

  /** UC-13: Booked → Checked-in inside the BR-29 window. */
  checkIn(bookingId: string): Promise<ScheduleRowView> {
    return this.frontDesk(bookingId, async (booking, now, policy) => {
      booking.checkIn(now, policy);
      await this.bookings.saveStatus(booking, now);
    });
  }

  /** UC-14: Booked → No-show strictly after start + 25 min; never automatic (BR-30). */
  markNoShow(bookingId: string): Promise<ScheduleRowView> {
    return this.frontDesk(bookingId, async (booking, now, policy) => {
      booking.markNoShow(now, policy);
      await this.bookings.saveStatus(booking, now);
    });
  }

  /** UC-16: cancel before the start with a reason; the actor and reason are recorded (BR-28). */
  async cancelByStaff(
    actorId: string,
    bookingId: string,
    reason: unknown,
  ): Promise<ScheduleRowView> {
    const valid = STAFF_REASONS.find((r) => r === reason);
    if (valid === undefined) {
      throw RuleViolationError.single('REASON_REQUIRED', MSG.cancellationReasonRequired, 'reason');
    }
    return this.frontDesk(bookingId, async (booking, now, policy) => {
      booking.cancel(actorId, valid, now, policy);
      await this.bookings.saveCancellation(booking);
    });
  }

  /** Loads the booking under a row lock, applies the change and returns the schedule row. */
  private frontDesk(
    bookingId: string,
    change: (booking: Booking, now: Date, policy: BookingPolicy) => Promise<void>,
  ): Promise<ScheduleRowView> {
    return this.uow.run(async () => {
      const booking = isBookingId(bookingId)
        ? await this.bookings.findByIdForUpdate(bookingId)
        : null;
      if (booking === null) throw new NotFoundError();
      const now = this.clock.now();
      const policy = await this.settings.currentPolicy();
      await change(booking, now, policy);
      const row = (await this.bookings.listOverlapping(booking.range)).find(
        (r) => r.booking.id === booking.id,
      );
      return scheduleRowView(
        {
          booking,
          customerName: row?.customerName ?? null,
          customerPhone: row?.customerPhone ?? null,
        },
        now,
        policy,
      );
    });
  }

  /** Customer errors first, then the first WALK_IN rule violation, in one report (D-27). */
  private async checkWalkIn(
    court: Court,
    range: TimeRange,
    customerInput: WalkInCustomerInput,
  ): Promise<WalkInCustomer> {
    const now = this.clock.now();
    const { customer, violations } = parseWalkInCustomer(customerInput, now);
    const rule = await this.firstRuleViolation(WALK_IN_RULES, court, range, now, 0);
    const all: RuleViolation[] = [...violations, ...(rule === null ? [] : [rule])];
    if (all.length > 0 || customer === null) throw new RuleViolationError(all);
    return customer;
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
    const upcoming = await this.bookings.upcomingOnlineMinutes(playerId, now);
    const violation = await this.firstRuleViolation(ONLINE_RULES, court, range, now, upcoming);
    if (violation !== null) throw new RuleViolationError([violation]);
  }

  private async firstRuleViolation(
    rules: readonly BookingRule[],
    court: Court,
    range: TimeRange,
    now: Date,
    upcomingMinutes: number,
  ): Promise<RuleViolation | null> {
    return firstViolation(rules, {
      range,
      openingHours: court.getOpeningHours(),
      policy: await this.settings.currentPolicy(),
      now,
      upcomingMinutes,
    });
  }

  private activeCourt(court: Court | null): Court {
    if (court === null || !court.isBookable()) throw new NotFoundError();
    return court;
  }
}
