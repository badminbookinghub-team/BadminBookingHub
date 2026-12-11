import { RuleViolationError } from './errors.js';
import { MSG } from './messages.js';

/** BR-37 minimum length. */
export const MIN_PASSWORD_LENGTH = 8;

/** User-perceived characters, so a Vietnamese letter with diacritics counts once. */
const characterCount = (value: string): number =>
  Array.from(new Intl.Segmenter().segment(value)).length;

const LETTER = /\p{L}/u;
const DIGIT = /[0-9]/;

/** BR-37: at least 8 characters with at least one letter and one digit; for every account. */
export function assertPasswordPolicy(password: string, field = 'password'): void {
  if (password === '') {
    throw RuleViolationError.single('PASSWORD_REQUIRED', MSG.passwordRequired, field);
  }
  if (
    characterCount(password) < MIN_PASSWORD_LENGTH ||
    !LETTER.test(password) ||
    !DIGIT.test(password)
  ) {
    throw RuleViolationError.single('PASSWORD_POLICY', MSG.passwordPolicy, field);
  }
}
