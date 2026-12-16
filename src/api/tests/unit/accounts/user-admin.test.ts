/** Spec 13 S13-10: UserAccount role/deletion rules and UserAdminService on in-memory ports. */
import { beforeEach, describe, expect, it } from 'vitest';
import { UserAdminService } from '../../../src/application/accounts/user-admin-service.js';
import { Booking } from '../../../src/domain/booking.js';
import { Email } from '../../../src/domain/email.js';
import { NotFoundError, RuleViolationError } from '../../../src/domain/errors.js';
import { MSG } from '../../../src/domain/messages.js';
import { Money } from '../../../src/domain/money.js';
import { PhoneNumber } from '../../../src/domain/phone-number.js';
import { Session } from '../../../src/domain/session.js';
import { TimeRange } from '../../../src/domain/time-range.js';
import type { BookingStatus, Role } from '../../../src/domain/types.js';
import { UserAccount } from '../../../src/domain/user-account.js';
import {
  DirectUnitOfWork,
  FakeClock,
  MemoryBookings,
  MemorySessions,
  MemoryUsers,
  PlainHasher,
  SequenceIds,
} from '../../support/fakes.js';

const NOW = new Date('2026-11-02T03:00:00Z');
let n = 0;
function account(role: Role, email = `u${String(++n)}@example.com`): UserAccount {
  return UserAccount.create({
    id: `00000000-0000-4000-b000-${String(++n).padStart(12, '0')}`,
    role,
    fullName: 'Người Dùng',
    phone: PhoneNumber.of('0912345678'),
    email: Email.of(email),
    passwordHash: 'hashed:abc12345',
    now: NOW,
  });
}

const violationOf = (fn: () => unknown): RuleViolationError => {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(RuleViolationError);
    return e as RuleViolationError;
  }
  throw new Error('expected a violation');
};

describe('UserAccount (C4)', () => {
  it('records consent only for a Player (BR-33)', () => {
    expect(account('PLAYER').toSnapshot().consentAt).toEqual(NOW);
    expect(account('STAFF').toSnapshot().consentAt).toBeNull();
  });

  it('protects the last Admin (BR-39, AC-06.14)', () => {
    const admin = account('ADMIN');
    expect(violationOf(() => admin.changeRole('STAFF', 1)).violations[0]).toMatchObject({
      code: 'LAST_ADMIN',
      message: 'Hệ thống phải còn ít nhất một tài khoản Admin',
    });
    expect(admin.getRole()).toBe('ADMIN');
    admin.changeRole('ADMIN', 1);
    admin.changeRole('STAFF', 2);
    expect(admin.getRole()).toBe('STAFF');
    const staff = account('STAFF');
    staff.changeRole('PLAYER', 0);
    expect(staff.getRole()).toBe('PLAYER');
  });

  it('refuses a deletion request with active bookings and keeps the first time (BR-34)', () => {
    const p = account('PLAYER');
    expect(violationOf(() => p.requestDeletion(NOW, 1)).message).toBe(MSG.deletionRequestRefused);
    expect(p.getDeletionRequestedAt()).toBeNull();
    p.requestDeletion(NOW, 0);
    p.requestDeletion(new Date(NOW.getTime() + 60_000), 0);
    expect(p.getDeletionRequestedAt()).toEqual(NOW);
  });

  it('anonymises the personal data and closes the request (BR-35)', () => {
    const p = account('PLAYER');
    p.requestDeletion(NOW, 0);
    p.anonymize(NOW);
    expect(p.toSnapshot()).toMatchObject({
      fullName: null,
      phone: null,
      email: null,
      deletedAt: NOW,
      deletionRequestedAt: null,
    });
    expect(p.isDeleted()).toBe(true);
  });
});

describe('UserAdminService (UC-22, UC-24)', () => {
  let users: MemoryUsers;
  let sessions: MemorySessions;
  let bookings: MemoryBookings;
  let service: UserAdminService;
  const clock = new FakeClock('2026-11-02T03:00:00Z');

  const valid = {
    fullName: 'Nhân Viên Mới',
    phone: '0912345678',
    email: 'newstaff@example.com',
    password: 'abc12345',
    role: 'STAFF',
    consent: false,
  };

  function activeBooking(playerId: string, status: BookingStatus = 'BOOKED'): void {
    const b = Booking.createOnline({
      id: `b-${String(++n)}`,
      courtId: 'A',
      playerId,
      range: new TimeRange(new Date('2026-11-03T11:00:00Z'), new Date('2026-11-03T12:00:00Z')),
      price: Money.of(80_000),
      createdAt: NOW,
    });
    bookings.bookings.push(Booking.reconstitute({ ...b.toSnapshot(), status }));
  }

  beforeEach(() => {
    users = new MemoryUsers();
    sessions = new MemorySessions();
    bookings = new MemoryBookings();
    service = new UserAdminService(
      new DirectUnitOfWork(),
      users,
      sessions,
      bookings,
      new PlainHasher(),
      clock,
      new SequenceIds(),
    );
  });

  it('creates an account with a hashed password (UC-22 steps 5 – 8, NFR-06)', async () => {
    const view = await service.create(valid);
    expect(view).toMatchObject({ email: 'newstaff@example.com', role: 'STAFF', deleted: false });
    expect(users.accounts.get(view.id)?.getPasswordHash()).toBe('hashed:abc12345');
    expect((await service.list()).map((u) => u.email)).toEqual(['newstaff@example.com']);
  });

  it('reports every invalid field together (UC-22 A3 – A5, BR-37, BR-38)', async () => {
    users.add(account('PLAYER', 'existing@example.com'));
    const err = await service
      .create({
        fullName: '',
        phone: '123',
        email: 'Existing@Example.com ',
        password: 'abc1234',
        role: 'PLAYER',
        consent: false,
      })
      .catch((e: unknown) => e);
    const fields = (err as RuleViolationError).violations.map((v) => [v.field, v.message]);
    expect(fields).toEqual([
      ['fullName', MSG.fullNameRequired],
      ['phone', MSG.phoneInvalid],
      ['password', MSG.passwordPolicy],
      ['consent', MSG.accountConsentRequired],
      ['email', MSG.emailTaken],
    ]);
    const noRole = await service.create({ ...valid, role: 'ROOT' }).catch((e: unknown) => e);
    expect((noRole as RuleViolationError).violations).toEqual([
      { code: 'ROLE_REQUIRED', message: MSG.roleRequired, field: 'role' },
    ]);
    expect(users.accounts.size).toBe(1);
  });

  it('changes roles but never removes the last Admin (AC-06.14)', async () => {
    const admin = account('ADMIN');
    const staff = account('STAFF');
    users.add(admin);
    users.add(staff);
    expect((await service.changeRole(staff.id, 'PLAYER')).role).toBe('PLAYER');
    await expect(service.changeRole(admin.id, 'STAFF')).rejects.toThrow(MSG.lastAdmin);
    await service.changeRole(staff.id, 'ADMIN');
    expect((await service.changeRole(admin.id, 'STAFF')).role).toBe('STAFF');
    await expect(service.changeRole(staff.id, 'GOD')).rejects.toThrow(MSG.roleRequired);
    await expect(service.changeRole('nope', 'STAFF')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('handles the whole deletion flow (FR-04, BR-34, BR-35, UC-22 A2, A6)', async () => {
    const p = account('PLAYER');
    users.add(p);
    await sessions.insert(Session.start('s-1', p.id, NOW));
    activeBooking(p.id);
    await expect(service.requestDeletion(p.id)).rejects.toThrow(MSG.deletionRequestRefused);
    expect(await service.deletionRequests()).toEqual([]);
    bookings.bookings.length = 0;
    activeBooking(p.id, 'COMPLETED');
    expect(await service.requestDeletion(p.id)).toEqual({
      deletionRequestedAt: NOW.toISOString(),
    });
    expect(await service.deletionRequests()).toEqual([
      {
        userId: p.id,
        fullName: 'Người Dùng',
        phone: '0912345678',
        email: p.toSnapshot().email,
        requestedAt: NOW.toISOString(),
        activeBookings: 0,
      },
    ]);
    activeBooking(p.id, 'CHECKED_IN');
    await expect(service.approveDeletion(p.id)).rejects.toThrow(MSG.deletionApprovalRefused);
    expect((await service.deletionRequests())[0]?.activeBookings).toBe(1);
    bookings.bookings.pop();

    const view = await service.approveDeletion(p.id);
    expect(view).toMatchObject({ fullName: null, phone: null, email: null, deleted: true });
    expect(sessions.sessions.get('s-1')?.getEndedAt()).toEqual(clock.now());
    expect(await service.deletionRequests()).toEqual([]);
    expect(await service.list()).toEqual([]);
    expect(bookings.bookings).toHaveLength(1);
    await expect(service.approveDeletion(p.id)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('404 for approval without a request, a non-Player or a bad id', async () => {
    const p = account('PLAYER');
    const s = account('STAFF');
    users.add(p);
    users.add(s);
    for (const id of [p.id, s.id, 'x']) {
      await expect(service.approveDeletion(id)).rejects.toBeInstanceOf(NotFoundError);
    }
    await expect(service.requestDeletion(s.id)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('bootstraps the first Admin only once (D-28)', async () => {
    const input = {
      fullName: 'Quản Trị',
      phone: '0911111111',
      email: 'root@example.com',
      password: 'abc12345',
    };
    expect((await service.bootstrapAdmin(input)).role).toBe('ADMIN');
    await expect(service.bootstrapAdmin({ ...input, email: 'other@example.com' })).rejects.toThrow(
      MSG.adminExists,
    );
  });
});
