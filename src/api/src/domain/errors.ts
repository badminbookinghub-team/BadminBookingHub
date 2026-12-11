import type { Money } from './money.js';
import { MSG } from './messages.js';
import type { BookingStatus } from './types.js';

/** Root of the typed domain errors that ErrorMapper translates to HTTP (PA3 §4.2). */
export abstract class DomainError extends Error {
  abstract readonly code: string;

  protected constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** One violated rule; `field` names the input it belongs to (NFR-09). */
export interface RuleViolation {
  readonly code: string;
  readonly message: string;
  readonly field?: string;
  /** Extra values the UI needs, e.g. the earliest valid start (UC-08 A5). */
  readonly details?: Readonly<Record<string, string>>;
}

/** One or more violated business or validation rules (HTTP 400). */
export class RuleViolationError extends DomainError {
  readonly code = 'RULE_VIOLATION';
  readonly violations: readonly RuleViolation[];

  constructor(violations: readonly RuleViolation[]) {
    const first = violations[0];
    if (first === undefined) {
      throw new RangeError('RuleViolationError needs at least one violation');
    }
    super(first.message);
    this.violations = violations;
  }

  static single(code: string, message: string, field?: string): RuleViolationError {
    return new RuleViolationError([
      field === undefined ? { code, message } : { code, message, field },
    ]);
  }
}

/** A status change not permitted by BR-25 (HTTP 400, AC-07.10b). */
export class InvalidTransitionError extends DomainError {
  readonly code = 'INVALID_TRANSITION';

  constructor(
    readonly from: BookingStatus,
    readonly to: BookingStatus,
    message: string,
  ) {
    super(message);
  }
}

/** The interval is taken by an active booking (BR-03; PostgreSQL 23P01, ADR-001). HTTP 409. */
export class SlotTakenError extends DomainError {
  readonly code = 'SLOT_TAKEN';

  constructor() {
    super(MSG.slotTaken);
  }
}

/** The price shown to the user differs from the current price (UC-06). HTTP 409. */
export class PriceChangedError extends DomainError {
  readonly code = 'PRICE_CHANGED';

  constructor(readonly currentPrice: Money) {
    super(MSG.priceChanged);
  }
}

/** Missing, or not visible to the caller (AC-03.9). HTTP 404. */
export class NotFoundError extends DomainError {
  readonly code = 'NOT_FOUND';

  constructor() {
    super(MSG.notFound);
  }
}

/** Wrong email or password (UC-02). HTTP 401. */
export class InvalidCredentialsError extends DomainError {
  readonly code = 'INVALID_CREDENTIALS';

  constructor() {
    super(MSG.invalidCredentials);
  }
}

/** Login restricted after 10 failures in 15 minutes (NFR-04). HTTP 429. */
export class LoginLockedError extends DomainError {
  readonly code = 'LOGIN_LOCKED';

  constructor(readonly lockedUntil: Date) {
    super(MSG.loginLocked);
  }
}
