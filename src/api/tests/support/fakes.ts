/** In-memory test doubles for the platform ports (tests only). */
import { BookingPolicy } from '../../src/domain/booking-policy.js';
import type { Email } from '../../src/domain/email.js';
import { RuleViolationError } from '../../src/domain/errors.js';
import { MSG } from '../../src/domain/messages.js';
import { Session } from '../../src/domain/session.js';
import { UserAccount } from '../../src/domain/user-account.js';
import type { Clock } from '../../src/ports/clock.js';
import type { IdGenerator } from '../../src/ports/id-generator.js';
import type { PasswordHasher } from '../../src/ports/password-hasher.js';
import type {
  AdminPolicyValues,
  SettingsRepository,
  StoredSettings,
} from '../../src/ports/settings-repository.js';
import type { SessionRepository } from '../../src/ports/session-repository.js';
import type { UnitOfWork } from '../../src/ports/unit-of-work.js';
import type { UserRepository } from '../../src/ports/user-repository.js';

export class FakeClock implements Clock {
  private t: number;

  constructor(iso: string) {
    this.t = Date.parse(iso);
  }

  now(): Date {
    return new Date(this.t);
  }

  set(iso: string): void {
    this.t = Date.parse(iso);
  }
}

export class SequenceIds implements IdGenerator {
  private n = 0;

  next(): string {
    this.n += 1;
    return `00000000-0000-4000-8000-${String(this.n).padStart(12, '0')}`;
  }
}

/** Reversible "hash" so tests can tell hashed from plain values without bcrypt cost. */
export class PlainHasher implements PasswordHasher {
  verifyCalls = 0;

  hash(plain: string): Promise<string> {
    return Promise.resolve(`hashed:${plain}`);
  }

  verify(plain: string, hash: string): Promise<boolean> {
    this.verifyCalls += 1;
    return Promise.resolve(hash === `hashed:${plain}`);
  }
}

export class DirectUnitOfWork implements UnitOfWork {
  run<T>(work: () => Promise<T>): Promise<T> {
    return work();
  }
}

export class MemoryUsers implements UserRepository {
  readonly accounts = new Map<string, UserAccount>();
  readonly failures = new Map<string, Date[]>();

  add(account: UserAccount): void {
    this.accounts.set(account.id, account);
  }

  findById(id: string): Promise<UserAccount | null> {
    const a = this.accounts.get(id);
    return Promise.resolve(a === undefined ? null : UserAccount.reconstitute(a.toSnapshot()));
  }

  findByEmailForLogin(email: Email, since: Date): Promise<UserAccount | null> {
    for (const a of this.accounts.values()) {
      const s = a.toSnapshot();
      if (s.email === email.value && s.deletedAt === null) {
        const failedLogins = (this.failures.get(s.id) ?? []).filter((t) => t >= since);
        return Promise.resolve(UserAccount.reconstitute({ ...s, failedLogins }));
      }
    }
    return Promise.resolve(null);
  }

  emailExists(email: Email): Promise<boolean> {
    return Promise.resolve(
      [...this.accounts.values()].some((a) => a.toSnapshot().email === email.value),
    );
  }

  insert(account: UserAccount): Promise<void> {
    const email = account.toSnapshot().email;
    if ([...this.accounts.values()].some((a) => a.toSnapshot().email === email)) {
      throw RuleViolationError.single('EMAIL_TAKEN', MSG.emailTaken, 'email');
    }
    this.add(account);
    return Promise.resolve();
  }

  recordLoginFailure(userId: string, at: Date, lockedUntil: Date | null): Promise<void> {
    this.failures.set(userId, [...(this.failures.get(userId) ?? []), at]);
    this.setLock(userId, lockedUntil);
    return Promise.resolve();
  }

  clearLoginFailures(userId: string): Promise<void> {
    this.failures.delete(userId);
    this.setLock(userId, null);
    return Promise.resolve();
  }

  private setLock(userId: string, lockedUntil: Date | null): void {
    const a = this.accounts.get(userId);
    if (a !== undefined) {
      this.accounts.set(userId, UserAccount.reconstitute({ ...a.toSnapshot(), lockedUntil }));
    }
  }
}

export class MemorySessions implements SessionRepository {
  readonly sessions = new Map<string, Session>();

  insert(session: Session): Promise<void> {
    this.sessions.set(session.id, session);
    return Promise.resolve();
  }

  findById(id: string): Promise<Session | null> {
    const s = this.sessions.get(id);
    return Promise.resolve(
      s === undefined
        ? null
        : Session.reconstitute({
            id: s.id,
            userId: s.userId,
            createdAt: s.createdAt,
            endedAt: s.getEndedAt(),
          }),
    );
  }

  end(id: string, at: Date): Promise<void> {
    this.sessions.get(id)?.end(at);
    return Promise.resolve();
  }
}

export class MemorySettings implements SettingsRepository {
  stored: StoredSettings = { policy: BookingPolicy.DEFAULT, updatedAt: new Date(0) };
  saves = 0;

  load(): Promise<StoredSettings> {
    return Promise.resolve(this.stored);
  }

  saveAdminValues(values: AdminPolicyValues, now: Date): Promise<StoredSettings> {
    this.saves += 1;
    this.stored = { policy: this.stored.policy.with(values), updatedAt: now };
    return Promise.resolve(this.stored);
  }
}
