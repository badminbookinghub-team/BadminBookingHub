import type { Email } from './email.js';
import { RuleViolationError } from './errors.js';
import { MSG } from './messages.js';
import type { PhoneNumber } from './phone-number.js';
import type { Role } from './types.js';

/** NFR-04: the 10th failure within a rolling 15-minute window locks login for 15 minutes. */
export const LOGIN_FAILURE_LIMIT = 10;
export const LOGIN_FAILURE_WINDOW_MS = 15 * 60 * 1000;
export const LOGIN_LOCK_MS = 15 * 60 * 1000;

export interface UserAccountSnapshot {
  readonly id: string;
  readonly fullName: string | null;
  readonly phone: string | null;
  readonly email: string | null;
  readonly passwordHash: string;
  readonly role: Role;
  readonly consentAt: Date | null;
  readonly lockedUntil: Date | null;
  readonly deletionRequestedAt: Date | null;
  readonly deletedAt: Date | null;
  /** Failed logins of the current rolling window, oldest first. */
  readonly failedLogins: readonly Date[];
}

export interface UserProfile {
  readonly id: string;
  readonly fullName: string | null;
  readonly phone: string | null;
  readonly email: string | null;
  readonly role: Role;
}

export interface CreateAccountInput {
  readonly id: string;
  readonly role: Role;
  readonly fullName: string;
  readonly phone: PhoneNumber;
  readonly email: Email;
  readonly passwordHash: string;
  readonly now: Date;
}

/** Registered Player, Staff or Admin (PA3 C4). The role is an attribute, read on every request. */
export class UserAccount {
  private constructor(private state: UserAccountSnapshot) {}

  /** UC-01 / UC-22: a new account; a Player's consent is recorded (BR-33). */
  static create(input: CreateAccountInput): UserAccount {
    return new UserAccount({
      id: input.id,
      fullName: input.fullName,
      phone: input.phone.value,
      email: input.email.value,
      passwordHash: input.passwordHash,
      role: input.role,
      consentAt: input.role === 'PLAYER' ? input.now : null,
      lockedUntil: null,
      deletionRequestedAt: null,
      deletedAt: null,
      failedLogins: [],
    });
  }

  static reconstitute(snapshot: UserAccountSnapshot): UserAccount {
    return new UserAccount(snapshot);
  }

  get id(): string {
    return this.state.id;
  }

  getRole(): Role {
    return this.state.role;
  }

  getPasswordHash(): string {
    return this.state.passwordHash;
  }

  getLockedUntil(): Date | null {
    return this.state.lockedUntil;
  }

  getFailedLogins(): readonly Date[] {
    return this.state.failedLogins;
  }

  getProfile(): UserProfile {
    return {
      id: this.state.id,
      fullName: this.state.fullName,
      phone: this.state.phone,
      email: this.state.email,
      role: this.state.role,
    };
  }

  /** Anonymised accounts can no longer log in (BR-35, UC-22 A2.6). */
  isDeleted(): boolean {
    return this.state.deletedAt !== null;
  }

  isLoginLocked(now: Date): boolean {
    return this.state.lockedUntil !== null && now < this.state.lockedUntil;
  }

  /** After the lock has expired the failure counter resets (NFR-04). Returns true if it changed. */
  releaseExpiredLock(now: Date): boolean {
    if (this.state.lockedUntil === null || now < this.state.lockedUntil) {
      return false;
    }
    this.state = { ...this.state, lockedUntil: null, failedLogins: [] };
    return true;
  }

  /** Counts a failure in the rolling window; the 10th starts a 15-minute lock (NFR-04). */
  recordFailedLogin(now: Date): void {
    const windowStart = now.getTime() - LOGIN_FAILURE_WINDOW_MS;
    const failures = [...this.state.failedLogins.filter((t) => t.getTime() >= windowStart), now];
    const lockedUntil =
      failures.length >= LOGIN_FAILURE_LIMIT ? new Date(now.getTime() + LOGIN_LOCK_MS) : null;
    this.state = { ...this.state, failedLogins: failures, lockedUntil };
  }

  resetFailedLogins(): void {
    this.state = { ...this.state, failedLogins: [], lockedUntil: null };
  }

  getDeletionRequestedAt(): Date | null {
    return this.state.deletionRequestedAt;
  }

  /** UC-22 A1: refuses to leave the system without an Admin (BR-39, AC-06.14). */
  changeRole(role: Role, adminCount: number): void {
    if (this.state.role === 'ADMIN' && role !== 'ADMIN' && adminCount <= 1) {
      throw RuleViolationError.single('LAST_ADMIN', MSG.lastAdmin, 'role');
    }
    this.state = { ...this.state, role };
  }

  /** UC-24: a Player asks for deletion; refused while bookings are active (BR-34). */
  requestDeletion(now: Date, activeBookings: number): void {
    if (activeBookings > 0) {
      throw RuleViolationError.single('HAS_ACTIVE_BOOKINGS', MSG.deletionRequestRefused);
    }
    if (this.state.deletionRequestedAt === null) {
      this.state = { ...this.state, deletionRequestedAt: now };
    }
  }

  /** UC-22 A2.6 – A2.7: removes the personal data and closes the request (BR-35). */
  anonymize(now: Date): void {
    this.state = {
      ...this.state,
      fullName: null,
      phone: null,
      email: null,
      deletedAt: now,
      deletionRequestedAt: null,
      lockedUntil: null,
      failedLogins: [],
    };
  }

  toSnapshot(): UserAccountSnapshot {
    return this.state;
  }
}
