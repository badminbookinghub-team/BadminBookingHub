import { RuleViolationError, type RuleViolation } from './errors.js';
import { MSG } from './messages.js';
import { PhoneNumber } from './phone-number.js';

export interface WalkInCustomerInput {
  readonly fullName: string;
  readonly phone: string;
  readonly consent: boolean;
}

/** Customer of a walk-in booking whose consent Staff recorded (BR-33, FR-29). */
export class WalkInCustomer {
  private constructor(
    readonly fullName: string,
    readonly phone: PhoneNumber,
    readonly consentAt: Date,
  ) {}

  /** Validates every field and reports all violations together (NFR-09). */
  static create(input: WalkInCustomerInput, now: Date): WalkInCustomer {
    const violations: RuleViolation[] = [];
    const fullName = input.fullName.trim();
    if (fullName === '') {
      violations.push({
        code: 'FULL_NAME_REQUIRED',
        message: MSG.fullNameRequired,
        field: 'fullName',
      });
    }
    let phone: PhoneNumber | null = null;
    try {
      phone = PhoneNumber.of(input.phone);
    } catch (error) {
      if (!(error instanceof RuleViolationError)) throw error;
      violations.push(...error.violations);
    }
    if (!input.consent) {
      violations.push({
        code: 'CONSENT_REQUIRED',
        message: MSG.walkInConsentRequired,
        field: 'consent',
      });
    }
    if (violations.length > 0 || phone === null) {
      throw new RuleViolationError(violations);
    }
    return new WalkInCustomer(fullName, phone, now);
  }

  static reconstitute(fullName: string, phone: string, consentAt: Date): WalkInCustomer {
    return new WalkInCustomer(fullName, PhoneNumber.of(phone), consentAt);
  }
}
