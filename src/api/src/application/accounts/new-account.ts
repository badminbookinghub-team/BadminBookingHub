import { Email } from '../../domain/email.js';
import { RuleViolationError, type RuleViolation } from '../../domain/errors.js';
import { MSG } from '../../domain/messages.js';
import { assertPasswordPolicy } from '../../domain/password-policy.js';
import { PhoneNumber } from '../../domain/phone-number.js';
import { ROLES, type Role } from '../../domain/types.js';
import { UserAccount } from '../../domain/user-account.js';
import type { Clock } from '../../ports/clock.js';
import type { IdGenerator } from '../../ports/id-generator.js';
import type { PasswordHasher } from '../../ports/password-hasher.js';
import type { UserRepository } from '../../ports/user-repository.js';

/** Raw account fields from a form (SCR-01, SCR-12). */
export interface NewAccountInput {
  readonly fullName: string;
  readonly phone: string;
  readonly email: string;
  readonly password: string;
  readonly role: unknown;
  readonly consent: boolean;
}

/** Message shown next to the consent option: the user's own (UC-01) or the Admin's (UC-22 A5). */
export type ConsentWording = 'self' | 'admin';

/**
 * UC-01 steps 5 – 7 and UC-22 steps 6 – 8: validates every field together (NFR-09), checks email
 * uniqueness (BR-38), hashes the password (NFR-06) and inserts the account.
 */
export async function createAccount(
  input: NewAccountInput,
  wording: ConsentWording,
  deps: {
    users: UserRepository;
    hasher: PasswordHasher;
    clock: Clock;
    ids: IdGenerator;
  },
): Promise<UserAccount> {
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
  const role = ROLES.find((r): r is Role => r === input.role);
  if (role === undefined) {
    violations.push({ code: 'ROLE_REQUIRED', message: MSG.roleRequired, field: 'role' });
  }
  if (role === 'PLAYER' && !input.consent) {
    violations.push({
      code: 'CONSENT_REQUIRED',
      message: wording === 'self' ? MSG.playerConsentRequired : MSG.accountConsentRequired,
      field: 'consent',
    });
  }
  if (email !== null && (await deps.users.emailExists(email))) {
    violations.push({ code: 'EMAIL_TAKEN', message: MSG.emailTaken, field: 'email' });
  }
  if (violations.length > 0 || phone === null || email === null || role === undefined) {
    throw new RuleViolationError(violations);
  }
  const now = deps.clock.now();
  const account = UserAccount.create({
    id: deps.ids.next(),
    role,
    fullName,
    phone,
    email,
    passwordHash: await deps.hasher.hash(input.password),
    now,
  });
  await deps.users.insert(account, now);
  return account;
}
