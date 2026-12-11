import type { Email } from '../../domain/email.js';
import { RuleViolationError } from '../../domain/errors.js';
import { MSG } from '../../domain/messages.js';
import type { Role } from '../../domain/types.js';
import { UserAccount } from '../../domain/user-account.js';
import type { UserRepository } from '../../ports/user-repository.js';
import type { PgUnitOfWork } from './pg-unit-of-work.js';

interface UserRow {
  user_id: string;
  full_name: string | null;
  phone_number: string | null;
  email: string | null;
  password_hash: string;
  role: Role;
  consent_at: Date | null;
  locked_until: Date | null;
  deletion_requested_at: Date | null;
  deleted_at: Date | null;
}

const COLUMNS = `user_id, full_name, phone_number, email, password_hash, role, consent_at,
                 locked_until, deletion_requested_at, deleted_at`;

function toAccount(row: UserRow, failedLogins: readonly Date[] = []): UserAccount {
  return UserAccount.reconstitute({
    id: row.user_id,
    fullName: row.full_name,
    phone: row.phone_number,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role,
    consentAt: row.consent_at,
    lockedUntil: row.locked_until,
    deletionRequestedAt: row.deletion_requested_at,
    deletedAt: row.deleted_at,
    failedLogins,
  });
}

const isUniqueEmailViolation = (e: unknown): boolean =>
  typeof e === 'object' &&
  e !== null &&
  (e as { code?: unknown }).code === '23505' &&
  (e as { constraint?: unknown }).constraint === 'uq_users_email_active';

/** PostgreSQL implementation of UserRepository (PA3 PgUserRepository). */
export class PgUserRepository implements UserRepository {
  constructor(private readonly uow: PgUnitOfWork) {}

  async findById(id: string): Promise<UserAccount | null> {
    const { rows } = await this.uow
      .db()
      .query<UserRow>(`SELECT ${COLUMNS} FROM users WHERE user_id = $1`, [id]);
    const row = rows[0];
    return row === undefined ? null : toAccount(row);
  }

  async findByEmailForLogin(email: Email, failuresSince: Date): Promise<UserAccount | null> {
    const { rows } = await this.uow
      .db()
      .query<UserRow>(
        `SELECT ${COLUMNS} FROM users WHERE email = $1 AND deleted_at IS NULL FOR UPDATE`,
        [email.value],
      );
    const row = rows[0];
    if (row === undefined) return null;
    const failures = await this.uow
      .db()
      .query<{ attempted_at: Date }>(
        `SELECT attempted_at FROM login_attempts WHERE user_id = $1 AND attempted_at >= $2 ORDER BY attempted_at`,
        [row.user_id, failuresSince],
      );
    return toAccount(
      row,
      failures.rows.map((r) => r.attempted_at),
    );
  }

  async findByIdForUpdate(id: string): Promise<UserAccount | null> {
    const { rows } = await this.uow
      .db()
      .query<UserRow>(`SELECT ${COLUMNS} FROM users WHERE user_id = $1 FOR UPDATE`, [id]);
    const row = rows[0];
    return row === undefined ? null : toAccount(row);
  }

  async listActive(): Promise<UserAccount[]> {
    const { rows } = await this.uow
      .db()
      .query<UserRow>(`SELECT ${COLUMNS} FROM users WHERE deleted_at IS NULL ORDER BY email`);
    return rows.map((r) => toAccount(r));
  }

  async listDeletionRequests(): Promise<UserAccount[]> {
    const { rows } = await this.uow.db().query<UserRow>(
      `SELECT ${COLUMNS} FROM users
          WHERE deletion_requested_at IS NOT NULL AND deleted_at IS NULL
          ORDER BY deletion_requested_at, user_id`,
    );
    return rows.map((r) => toAccount(r));
  }

  async lockAndCountAdmins(): Promise<number> {
    const { rowCount } = await this.uow
      .db()
      .query(`SELECT 1 FROM users WHERE role = 'ADMIN' AND deleted_at IS NULL FOR UPDATE`);
    return rowCount ?? 0;
  }

  async save(account: UserAccount, now: Date): Promise<void> {
    const s = account.toSnapshot();
    await this.uow.db().query(
      `UPDATE users SET full_name = $2, phone_number = $3, email = $4, role = $5,
                        deletion_requested_at = $6, deleted_at = $7, locked_until = $8, updated_at = $9
        WHERE user_id = $1`,
      [
        s.id,
        s.fullName,
        s.phone,
        s.email,
        s.role,
        s.deletionRequestedAt,
        s.deletedAt,
        s.lockedUntil,
        now,
      ],
    );
    if (s.deletedAt !== null) {
      await this.uow.db().query('DELETE FROM login_attempts WHERE user_id = $1', [s.id]);
    }
  }

  async emailExists(email: Email): Promise<boolean> {
    const { rowCount } = await this.uow
      .db()
      .query('SELECT 1 FROM users WHERE email = $1', [email.value]);
    return (rowCount ?? 0) > 0;
  }

  async insert(account: UserAccount, now: Date): Promise<void> {
    const s = account.toSnapshot();
    try {
      await this.uow.db().query(
        `INSERT INTO users (user_id, full_name, phone_number, email, password_hash, role, consent_at,
                            created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8)`,
        [s.id, s.fullName, s.phone, s.email, s.passwordHash, s.role, s.consentAt, now],
      );
    } catch (error) {
      if (isUniqueEmailViolation(error)) {
        throw RuleViolationError.single('EMAIL_TAKEN', MSG.emailTaken, 'email');
      }
      throw error;
    }
  }

  async recordLoginFailure(userId: string, at: Date, lockedUntil: Date | null): Promise<void> {
    // The key is (user_id, attempted_at) (PA3 §5.2). Two failures at the same instant would collide,
    // so under the account row lock each failure is stored at max(at, last failure + 1 µs) (D-20).
    await this.uow.db().query(
      `INSERT INTO login_attempts (user_id, attempted_at)
       SELECT $1, GREATEST($2::timestamptz, COALESCE(max(attempted_at) + interval '1 microsecond', $2::timestamptz))
       FROM login_attempts WHERE user_id = $1`,
      [userId, at],
    );
    // Old rows outside any future window are removed (PA3 §5.2 login_attempts).
    await this.uow
      .db()
      .query(
        `DELETE FROM login_attempts WHERE user_id = $1 AND attempted_at < $2::timestamptz - interval '15 minutes'`,
        [userId, at],
      );
    await this.uow
      .db()
      .query('UPDATE users SET locked_until = $2, updated_at = $3 WHERE user_id = $1', [
        userId,
        lockedUntil,
        at,
      ]);
  }

  async clearLoginFailures(userId: string): Promise<void> {
    await this.uow.db().query('DELETE FROM login_attempts WHERE user_id = $1', [userId]);
    await this.uow
      .db()
      .query(
        'UPDATE users SET locked_until = NULL WHERE user_id = $1 AND locked_until IS NOT NULL',
        [userId],
      );
  }
}
