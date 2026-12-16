import { NotFoundError, RuleViolationError } from '../../domain/errors.js';
import { MSG } from '../../domain/messages.js';
import { ROLES, type Role } from '../../domain/types.js';
import type { UserAccount } from '../../domain/user-account.js';
import type { BookingRepository } from '../../ports/booking-repository.js';
import type { Clock } from '../../ports/clock.js';
import type { IdGenerator } from '../../ports/id-generator.js';
import type { PasswordHasher } from '../../ports/password-hasher.js';
import type { SessionRepository } from '../../ports/session-repository.js';
import type { UnitOfWork } from '../../ports/unit-of-work.js';
import type { UserRepository } from '../../ports/user-repository.js';
import { isUuid } from '../uuid.js';
import { createAccount, type NewAccountInput } from './new-account.js';

/** One account on SCR-12 (UC-22 step 2). */
export interface AccountView {
  readonly id: string;
  readonly fullName: string | null;
  readonly phone: string | null;
  readonly email: string | null;
  readonly role: Role;
  readonly deletionRequestedAt: string | null;
  readonly deleted: boolean;
}

/** One open deletion request on SCR-12 (UC-22 A2.1 – A2.2). */
export interface DeletionRequestView {
  readonly userId: string;
  readonly fullName: string | null;
  readonly phone: string | null;
  readonly email: string | null;
  readonly requestedAt: string;
  readonly activeBookings: number;
}

function accountView(account: UserAccount): AccountView {
  const s = account.toSnapshot();
  return {
    id: s.id,
    fullName: s.fullName,
    phone: s.phone,
    email: s.email,
    role: s.role,
    deletionRequestedAt: s.deletionRequestedAt?.toISOString() ?? null,
    deleted: s.deletedAt !== null,
  };
}

/** UC-22 Manage User Accounts and UC-24 Request Account Deletion (PA3 UserAdminService). */
export class UserAdminService {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly users: UserRepository,
    private readonly sessions: SessionRepository,
    private readonly bookings: BookingRepository,
    private readonly hasher: PasswordHasher,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
  ) {}

  async list(): Promise<AccountView[]> {
    return (await this.users.listActive()).map(accountView);
  }

  /** UC-22 steps 5 – 8 with A3 – A5 (NFR-09, BR-33, BR-37, BR-38). */
  async create(input: NewAccountInput): Promise<AccountView> {
    return accountView(await createAccount(input, 'admin', this.deps()));
  }

  /** UC-22 A1 and A9: the new role applies from the next request (AC-06.9); BR-39 is serialised. */
  changeRole(userId: string, role: unknown): Promise<AccountView> {
    const next = ROLES.find((r): r is Role => r === role);
    if (next === undefined) {
      return Promise.reject(RuleViolationError.single('ROLE_REQUIRED', MSG.roleRequired, 'role'));
    }
    return this.uow.run(async () => {
      const admins = await this.users.lockAndCountAdmins();
      const account = await this.activeAccount(userId);
      account.changeRole(next, admins);
      await this.users.save(account, this.clock.now());
      return accountView(account);
    });
  }

  async deletionRequests(): Promise<DeletionRequestView[]> {
    const accounts = await this.users.listDeletionRequests();
    return Promise.all(
      accounts.map(async (a) => {
        const s = a.toSnapshot();
        return {
          userId: s.id,
          fullName: s.fullName,
          phone: s.phone,
          email: s.email,
          requestedAt: (s.deletionRequestedAt ?? new Date(0)).toISOString(),
          activeBookings: await this.bookings.countActiveOfPlayer(s.id),
        };
      }),
    );
  }

  /** UC-22 A2.4 – A2.7: re-check, anonymise, end sessions, close the request (BR-34, BR-35). */
  approveDeletion(userId: string): Promise<AccountView> {
    return this.uow.run(async () => {
      const account = await this.lockedAccount(userId);
      if (account.getDeletionRequestedAt() === null) throw new NotFoundError();
      if ((await this.bookings.countActiveOfPlayer(account.id)) > 0) {
        throw RuleViolationError.single('HAS_ACTIVE_BOOKINGS', MSG.deletionApprovalRefused);
      }
      const now = this.clock.now();
      account.anonymize(now);
      await this.users.save(account, now);
      await this.sessions.endAllForUser(account.id, now);
      return accountView(account);
    });
  }

  /** UC-24: the Player's request; refused while bookings are active (BR-34, D-28). */
  requestDeletion(playerId: string): Promise<{ deletionRequestedAt: string }> {
    return this.uow.run(async () => {
      const account = await this.lockedAccount(playerId);
      const now = this.clock.now();
      account.requestDeletion(now, await this.bookings.countActiveOfPlayer(account.id));
      await this.users.save(account, now);
      return { deletionRequestedAt: (account.getDeletionRequestedAt() ?? now).toISOString() };
    });
  }

  /** First Admin for a new installation (D-20, D-28); refused once any Admin exists. */
  bootstrapAdmin(input: Omit<NewAccountInput, 'role' | 'consent'>): Promise<AccountView> {
    return this.uow.run(async () => {
      if ((await this.users.lockAndCountAdmins()) > 0) {
        throw RuleViolationError.single('ADMIN_EXISTS', MSG.adminExists);
      }
      return accountView(
        await createAccount({ ...input, role: 'ADMIN', consent: false }, 'admin', this.deps()),
      );
    });
  }

  private async activeAccount(userId: string): Promise<UserAccount> {
    const account = isUuid(userId) ? await this.users.findById(userId) : null;
    if (account === null || account.isDeleted()) throw new NotFoundError();
    return account;
  }

  private async lockedAccount(userId: string): Promise<UserAccount> {
    const account = isUuid(userId) ? await this.users.findByIdForUpdate(userId) : null;
    if (account === null || account.isDeleted() || account.getRole() !== 'PLAYER') {
      throw new NotFoundError();
    }
    return account;
  }

  private deps() {
    return { users: this.users, hasher: this.hasher, clock: this.clock, ids: this.ids };
  }
}
