import type { Email } from '../domain/email.js';
import type { UserAccount } from '../domain/user-account.js';

/** Persistence of user accounts (PA3 §4.2 UserRepository). */
export interface UserRepository {
  findById(id: string): Promise<UserAccount | null>;
  /**
   * Loads an active (not anonymised) account by email with its failed logins since `failuresSince`,
   * locking the row until the end of the current unit of work (serialises NFR-04 counting).
   */
  findByEmailForLogin(email: Email, failuresSince: Date): Promise<UserAccount | null>;
  emailExists(email: Email): Promise<boolean>;
  /** Inserts a new account; a concurrent duplicate email is reported as the AC-01.5 violation. */
  insert(account: UserAccount, now: Date): Promise<void>;
  /** As findById, locking the row until the end of the unit of work (D-16, D-28). */
  findByIdForUpdate(id: string): Promise<UserAccount | null>;
  /** Accounts that are not deleted, ordered by email (UC-22 step 2). */
  listActive(): Promise<UserAccount[]>;
  /** Accounts with an open deletion request, oldest request first (UC-22 A2.1). */
  listDeletionRequests(): Promise<UserAccount[]>;
  /** Locks every Admin row and returns how many Admins exist (BR-39, D-28). */
  lockAndCountAdmins(): Promise<number>;
  /** Stores role, deletion request and anonymisation changes. */
  save(account: UserAccount, now: Date): Promise<void>;
  /** Stores one failed login and the resulting lock state (NFR-04). */
  recordLoginFailure(userId: string, at: Date, lockedUntil: Date | null): Promise<void>;
  /** Deletes the failed logins and clears the lock (successful login or expired lock). */
  clearLoginFailures(userId: string): Promise<void>;
}
