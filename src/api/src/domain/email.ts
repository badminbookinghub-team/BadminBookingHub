import { RuleViolationError } from './errors.js';
import { MSG } from './messages.js';

/** Practical address shape: no spaces, one @, a dot in the domain part. */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

/** Login email, stored trimmed and lower-case so comparisons are case-insensitive (BR-38). */
export class Email {
  private constructor(readonly value: string) {}

  static of(raw: string, field = 'email'): Email {
    const value = raw.trim().toLowerCase();
    if (value === '') {
      throw RuleViolationError.single('EMAIL_REQUIRED', MSG.emailRequired, field);
    }
    if (!EMAIL_PATTERN.test(value) || value.length > 255) {
      throw RuleViolationError.single('EMAIL_INVALID', MSG.emailInvalid, field);
    }
    return new Email(value);
  }

  equals(other: Email): boolean {
    return this.value === other.value;
  }
}
