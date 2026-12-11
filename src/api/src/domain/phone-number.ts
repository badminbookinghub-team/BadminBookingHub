import { RuleViolationError } from './errors.js';
import { MSG } from './messages.js';

const PHONE_PATTERN = /^0[0-9]{9}$/;

/** Vietnamese phone number: 10 digits starting with 0 (BR-36). */
export class PhoneNumber {
  private constructor(readonly value: string) {}

  static of(raw: string, field = 'phone'): PhoneNumber {
    const value = raw.trim();
    if (!PHONE_PATTERN.test(value)) {
      throw RuleViolationError.single('PHONE_INVALID', MSG.phoneInvalid, field);
    }
    return new PhoneNumber(value);
  }
}
