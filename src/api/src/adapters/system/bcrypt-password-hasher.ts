import bcrypt from 'bcryptjs';
import type { PasswordHasher } from '../../ports/password-hasher.js';

/** NFR-06: salted bcrypt with cost factor >= 10. */
export const MIN_BCRYPT_COST = 10;

/** bcrypt adapter (ADR-003: cost 12). bcryptjs produces standard `$2b$` hashes without a native build. */
export class BcryptPasswordHasher implements PasswordHasher {
  constructor(private readonly cost: number) {
    if (!Number.isInteger(cost) || cost < MIN_BCRYPT_COST || cost > 31) {
      throw new RangeError(
        `bcrypt cost must be an integer between ${String(MIN_BCRYPT_COST)} and 31`,
      );
    }
  }

  hash(plain: string): Promise<string> {
    return bcrypt.hash(plain, this.cost);
  }

  verify(plain: string, hash: string): Promise<boolean> {
    return bcrypt.compare(plain, hash);
  }
}
