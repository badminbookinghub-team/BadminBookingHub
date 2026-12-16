import { Email } from '../../domain/email.js';
import {
  InvalidCredentialsError,
  LoginLockedError,
  RuleViolationError,
  type RuleViolation,
} from '../../domain/errors.js';
import { MSG } from '../../domain/messages.js';
import { assertPasswordPolicy } from '../../domain/password-policy.js';
import { PhoneNumber } from '../../domain/phone-number.js';
import { Session } from '../../domain/session.js';
import type { Role } from '../../domain/types.js';
import {
  LOGIN_FAILURE_WINDOW_MS,
  UserAccount,
  type UserProfile,
} from '../../domain/user-account.js';
import type { Clock } from '../../ports/clock.js';
import type { IdGenerator } from '../../ports/id-generator.js';
import type { PasswordHasher } from '../../ports/password-hasher.js';
import type { SessionRepository } from '../../ports/session-repository.js';
import type { UnitOfWork } from '../../ports/unit-of-work.js';
import type { UserRepository } from '../../ports/user-repository.js';

export interface RegistrationInput {
  readonly fullName: string;
  readonly phone: string;
  readonly email: string;
  readonly password: string;
  readonly consent: boolean;
}

export interface AuthContext {
  readonly userId: string;
  readonly role: Role;
  readonly sessionId: string;
}

export interface LoginResult {
  readonly session: Session;
  readonly user: UserProfile;
}

/** Thrown by `authenticate` when there is no usable session (mapped to HTTP 401). */
export class SessionInvalidError extends Error {
  constructor() {
    super('Session is missing, ended or expired');
    this.name = 'SessionInvalidError';
  }
}

/**
 * Fixed bcrypt hash (cost 12) of a random value. Comparing an unknown email's password against it
 * keeps the response time independent of whether the email is registered (DECISIONS D-20).
 */
const DUMMY_HASH = '$2b$12$X6yka0lSieIkqgHTbXSwyOjKSGf.4AUmgaQYRwCObczg6KvMbTk7y';

type LoginOutcome =
  | { readonly kind: 'ok'; readonly result: LoginResult }
  | { readonly kind: 'invalid' }
  | { readonly kind: 'locked'; readonly until: Date };

/** Registration, login with lockout, logout and per-request authentication (PA3 C8, ADR-003). */
export class AuthService {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly users: UserRepository,
    private readonly sessions: SessionRepository,
    private readonly hasher: PasswordHasher,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
  ) {}

  /** UC-01: validates every field (NFR-09), checks uniqueness (BR-38) and creates a Player. */
  async register(input: RegistrationInput): Promise<UserProfile> {
    const violations: RuleViolation[] = [];
    const collect = <T>(fn: () => T): T | null => {
      try {
        return fn();
      } catch (error) {
        if (!(error instanceof RuleViolationError)) throw error;
        violations.push(...error.violations);
        return null;
      }
    };
    const fullName = input.fullName.trim();
    if (fullName === '') {
      violations.push({
        code: 'FULL_NAME_REQUIRED',
        message: MSG.fullNameRequired,
        field: 'fullName',
      });
    }
    const phone = collect(() => PhoneNumber.of(input.phone));
    const email = collect(() => Email.of(input.email));
    collect(() => {
      assertPasswordPolicy(input.password);
    });
    if (!input.consent) {
      violations.push({
        code: 'CONSENT_REQUIRED',
        message: MSG.playerConsentRequired,
        field: 'consent',
      });
    }
    if (email !== null && (await this.users.emailExists(email))) {
      violations.push({ code: 'EMAIL_TAKEN', message: MSG.emailTaken, field: 'email' });
    }
    if (violations.length > 0 || phone === null || email === null) {
      throw new RuleViolationError(violations);
    }

    const account = UserAccount.registerPlayer({
      id: this.ids.next(),
      fullName,
      phone,
      email,
      passwordHash: await this.hasher.hash(input.password),
      now: this.clock.now(),
    });
    await this.users.insert(account, this.clock.now());
    return account.getProfile();
  }

  /** UC-02 in the order A2 (empty) → A3 (locked) → A4 (credentials) (PA3 SCR-02 row 4). */
  async login(rawEmail: string, password: string): Promise<LoginResult> {
    const violations: RuleViolation[] = [];
    if (rawEmail.trim() === '') {
      violations.push({ code: 'EMAIL_REQUIRED', message: MSG.emailRequired, field: 'email' });
    }
    if (password === '') {
      violations.push({
        code: 'PASSWORD_REQUIRED',
        message: MSG.passwordRequired,
        field: 'password',
      });
    }
    if (violations.length > 0) {
      throw new RuleViolationError(violations);
    }
    let email: Email;
    try {
      email = Email.of(rawEmail);
    } catch {
      // A malformed address cannot belong to an account; same answer as UC-02 A4.
      await this.hasher.verify(password, DUMMY_HASH);
      throw new InvalidCredentialsError();
    }

    const outcome = await this.uow.run(async (): Promise<LoginOutcome> => {
      const now = this.clock.now();
      const account = await this.users.findByEmailForLogin(
        email,
        new Date(now.getTime() - LOGIN_FAILURE_WINDOW_MS),
      );
      if (account === null) {
        await this.hasher.verify(password, DUMMY_HASH);
        return { kind: 'invalid' };
      }
      if (account.releaseExpiredLock(now)) {
        await this.users.clearLoginFailures(account.id);
      }
      const lockedUntil = account.getLockedUntil();
      if (lockedUntil !== null && account.isLoginLocked(now)) {
        return { kind: 'locked', until: lockedUntil };
      }
      if (!(await this.hasher.verify(password, account.getPasswordHash()))) {
        account.recordFailedLogin(now);
        await this.users.recordLoginFailure(account.id, now, account.getLockedUntil());
        return { kind: 'invalid' };
      }
      account.resetFailedLogins();
      await this.users.clearLoginFailures(account.id);
      const session = Session.start(this.ids.next(), account.id, now);
      await this.sessions.insert(session);
      return { kind: 'ok', result: { session, user: account.getProfile() } };
    });

    switch (outcome.kind) {
      case 'ok':
        return outcome.result;
      case 'locked':
        throw new LoginLockedError(outcome.until);
      case 'invalid':
        throw new InvalidCredentialsError();
    }
  }

  /** UC-03: ends the session; an unknown or expired session counts as logged out (A1). */
  async logout(sessionId: string): Promise<void> {
    await this.sessions.end(sessionId, this.clock.now());
  }

  /** Every protected request: the session must be open and < 24 h old; the current role is read (AC-06.9). */
  async authenticate(sessionId: string): Promise<AuthContext> {
    const now = this.clock.now();
    const session = await this.sessions.findById(sessionId);
    if (session === null || !session.isValid(now)) {
      throw new SessionInvalidError();
    }
    const user = await this.users.findById(session.userId);
    if (user === null || user.isDeleted()) {
      throw new SessionInvalidError();
    }
    return { userId: user.id, role: user.getRole(), sessionId: session.id };
  }

  async profile(userId: string): Promise<UserProfile> {
    const user = await this.users.findById(userId);
    if (user === null || user.isDeleted()) {
      throw new SessionInvalidError();
    }
    return user.getProfile();
  }
}
