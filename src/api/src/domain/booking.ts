import type { BookingPolicy } from './booking-policy.js';
import { InvalidTransitionError, RuleViolationError } from './errors.js';
import { MSG } from './messages.js';
import type { Money } from './money.js';
import { formatLocalTime } from './time.js';
import type { TimeRange } from './time-range.js';
import {
  ACTIVE_STATUSES,
  TERMINAL_STATUSES,
  type BookingChannel,
  type BookingStatus,
  type CancellationReason,
} from './types.js';
import type { WalkInCustomer } from './walk-in-customer.js';

/** Who cancelled, why and when (BR-28). `cancelledBy` is null only for F08 hold expiry (BR-21). */
export interface Cancellation {
  readonly cancelledBy: string | null;
  readonly reason: CancellationReason;
  readonly cancelledAt: Date;
}

/** Complete stored state of a booking, used by repositories (PA3 C1 reconstitute). */
export interface BookingSnapshot {
  readonly id: string;
  readonly courtId: string;
  readonly channel: BookingChannel;
  readonly playerId: string | null;
  readonly createdBy: string;
  readonly walkInCustomer: WalkInCustomer | null;
  readonly range: TimeRange;
  readonly price: Money;
  readonly status: BookingStatus;
  readonly cancellation: Cancellation | null;
  readonly holdExpiresAt: Date | null;
  readonly createdAt: Date;
}

/** What a Player can do online with a booking (SCR-06 rows 7, 9; DT-2; D-26). */
export type OnlineCancelOption = 'ALLOWED' | 'CONTACT_VENUE' | 'NONE';

/** Front-desk actions allowed now (SCR-08 rows 4 – 6, AC-07.10b, D-27). */
export interface StaffActions {
  readonly checkIn: boolean;
  readonly noShow: boolean;
  readonly cancel: boolean;
}

export interface CreateOnlineInput {
  readonly id: string;
  readonly courtId: string;
  readonly playerId: string;
  readonly range: TimeRange;
  readonly price: Money;
  readonly createdAt: Date;
}

export interface CreateWalkInInput {
  readonly id: string;
  readonly courtId: string;
  readonly staffId: string;
  readonly customer: WalkInCustomer;
  readonly range: TimeRange;
  readonly price: Money;
  readonly createdAt: Date;
}

/**
 * One reservation of one court for a half-open range (PA3 C1). The only authority for status
 * transitions (BR-25) and their time guards (BR-08 – BR-10, BR-27, BR-29, BR-30).
 * Creation rules (BR-01 – BR-07, BR-11, BR-12) are checked by BookingRulesService beforehand.
 */
export class Booking {
  /** Permitted transitions of BR-25 (PA3 §4.5 table-driven state machine). */
  private static readonly ALLOWED: ReadonlyMap<BookingStatus, readonly BookingStatus[]> = new Map<
    BookingStatus,
    readonly BookingStatus[]
  >([
    ['PENDING_PAYMENT', ['BOOKED', 'CANCELLED']],
    ['BOOKED', ['CHECKED_IN', 'CANCELLED', 'NO_SHOW']],
    ['CHECKED_IN', ['COMPLETED']],
    ['COMPLETED', []],
    ['CANCELLED', []],
    ['NO_SHOW', []],
  ]);

  readonly id: string;
  readonly courtId: string;
  readonly channel: BookingChannel;
  readonly playerId: string | null;
  readonly createdBy: string;
  readonly walkInCustomer: WalkInCustomer | null;
  readonly range: TimeRange;
  readonly price: Money;
  readonly holdExpiresAt: Date | null;
  readonly createdAt: Date;
  private status: BookingStatus;
  private cancellation: Cancellation | null;

  private constructor(s: BookingSnapshot) {
    this.id = s.id;
    this.courtId = s.courtId;
    this.channel = s.channel;
    this.playerId = s.playerId;
    this.createdBy = s.createdBy;
    this.walkInCustomer = s.walkInCustomer;
    this.range = s.range;
    this.price = s.price;
    this.status = s.status;
    this.cancellation = s.cancellation;
    this.holdExpiresAt = s.holdExpiresAt;
    this.createdAt = s.createdAt;
  }

  /** Online booking; starts as BOOKED because F08 is not built (BR-26, DECISIONS D-09). */
  static createOnline(input: CreateOnlineInput): Booking {
    return new Booking({
      id: input.id,
      courtId: input.courtId,
      channel: 'ONLINE',
      playerId: input.playerId,
      createdBy: input.playerId,
      walkInCustomer: null,
      range: input.range,
      price: input.price,
      status: 'BOOKED',
      cancellation: null,
      holdExpiresAt: null,
      createdAt: input.createdAt,
    });
  }

  /** Walk-in booking created by Staff or Admin, directly Checked-in (BR-11, BR-26, BR-33). */
  static createWalkIn(input: CreateWalkInInput): Booking {
    return new Booking({
      id: input.id,
      courtId: input.courtId,
      channel: 'WALK_IN',
      playerId: null,
      createdBy: input.staffId,
      walkInCustomer: input.customer,
      range: input.range,
      price: input.price,
      status: 'CHECKED_IN',
      cancellation: null,
      holdExpiresAt: null,
      createdAt: input.createdAt,
    });
  }

  /** Rebuilds a stored booking in any status without re-running creation rules. */
  static reconstitute(snapshot: BookingSnapshot): Booking {
    return new Booking(snapshot);
  }

  getStatus(): BookingStatus {
    return this.status;
  }

  getCancellation(): Cancellation | null {
    return this.cancellation;
  }

  /** Booked → Checked-in from start − opensBefore to start + closesAfter, both inclusive (BR-29). */
  checkIn(now: Date, policy: BookingPolicy): void {
    this.assertTransition('CHECKED_IN');
    const opensAt = policy.checkInOpensAt(this.range.start);
    if (now < opensAt) {
      throw RuleViolationError.single(
        'CHECK_IN_NOT_OPEN',
        MSG.checkInNotOpen(formatLocalTime(opensAt), policy.checkInOpensBeforeMinutes),
      );
    }
    if (now > policy.checkInClosesAt(this.range.start)) {
      throw RuleViolationError.single('CHECK_IN_CLOSED', MSG.checkInClosed);
    }
    this.status = 'CHECKED_IN';
  }

  /** Booked → No-show, only strictly after start + closesAfter and only on request (BR-30, BR-31). */
  markNoShow(now: Date, policy: BookingPolicy): void {
    this.assertTransition('NO_SHOW');
    const closesAt = policy.checkInClosesAt(this.range.start);
    if (now <= closesAt) {
      throw RuleViolationError.single(
        'NO_SHOW_TOO_EARLY',
        MSG.noShowTooEarly(formatLocalTime(closesAt)),
      );
    }
    this.status = 'NO_SHOW';
  }

  /**
   * → Cancelled before the start (BR-10). A Player's online cancellation of a Booked booking must
   * happen no later than the cancellation deadline (BR-08); Pending payment has no deadline (BR-09).
   */
  cancel(by: string, reason: CancellationReason, now: Date, policy: BookingPolicy): void {
    this.assertTransition('CANCELLED');
    if (this.hasStarted(now)) {
      throw RuleViolationError.single('BOOKING_STARTED', MSG.bookingStarted);
    }
    if (
      reason === 'PLAYER_ONLINE' &&
      this.status === 'BOOKED' &&
      now > policy.cancellationDeadline(this.range.start)
    ) {
      throw RuleViolationError.single(
        'CANCELLATION_DEADLINE_PASSED',
        MSG.cancellationDeadlinePassed,
      );
    }
    this.cancellation = { cancelledBy: by, reason, cancelledAt: now };
    this.status = 'CANCELLED';
  }

  /**
   * The outcome `cancel(…, 'PLAYER_ONLINE', now, policy)` would have, without changing anything
   * (DT-2): R3 → ALLOWED, R4 → CONTACT_VENUE, R1 and non-cancellable statuses → NONE.
   */
  onlineCancelOption(now: Date, policy: BookingPolicy): OnlineCancelOption {
    if (this.status !== 'BOOKED' && this.status !== 'PENDING_PAYMENT') return 'NONE';
    if (this.hasStarted(now)) return 'NONE';
    if (this.status === 'BOOKED' && now > policy.cancellationDeadline(this.range.start)) {
      return 'CONTACT_VENUE';
    }
    return 'ALLOWED';
  }

  /** Which front-desk commands would succeed now, by the same rules as the commands (DT-3). */
  staffActions(now: Date, policy: BookingPolicy): StaffActions {
    const booked = this.status === 'BOOKED';
    return {
      checkIn:
        booked &&
        now >= policy.checkInOpensAt(this.range.start) &&
        now <= policy.checkInClosesAt(this.range.start),
      noShow: booked && now > policy.checkInClosesAt(this.range.start),
      cancel: (booked || this.status === 'PENDING_PAYMENT') && !this.hasStarted(now),
    };
  }

  /** Checked-in → Completed once the end time is reached (BR-27; called by the scheduler). */
  complete(now: Date): void {
    this.assertTransition('COMPLETED');
    if (now < this.range.end) {
      throw RuleViolationError.single('NOT_YET_ENDED', MSG.notYetEnded);
    }
    this.status = 'COMPLETED';
  }

  /** Pending payment, Booked or Checked-in: the booking occupies the court (BR-03). */
  isActive(): boolean {
    return ACTIVE_STATUSES.includes(this.status);
  }

  isOwnedBy(playerId: string): boolean {
    return this.playerId !== null && this.playerId === playerId;
  }

  hasStarted(now: Date): boolean {
    return now >= this.range.start;
  }

  toSnapshot(): BookingSnapshot {
    return {
      id: this.id,
      courtId: this.courtId,
      channel: this.channel,
      playerId: this.playerId,
      createdBy: this.createdBy,
      walkInCustomer: this.walkInCustomer,
      range: this.range,
      price: this.price,
      status: this.status,
      cancellation: this.cancellation,
      holdExpiresAt: this.holdExpiresAt,
      createdAt: this.createdAt,
    };
  }

  /** Throws unless BR-25 allows the change from the current status to `next`. */
  private assertTransition(next: BookingStatus): void {
    if (TERMINAL_STATUSES.includes(this.status)) {
      throw new InvalidTransitionError(this.status, next, MSG.bookingFinished);
    }
    if (!(Booking.ALLOWED.get(this.status) ?? []).includes(next)) {
      throw new InvalidTransitionError(this.status, next, MSG.transitionNotAllowed);
    }
  }
}
