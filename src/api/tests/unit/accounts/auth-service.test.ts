/** Spec 04 §2: AuthService against in-memory ports. */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  AuthService,
  SessionInvalidError,
  type RegistrationInput,
} from '../../../src/application/accounts/auth-service.js';
import { Email } from '../../../src/domain/email.js';
import {
  InvalidCredentialsError,
  LoginLockedError,
  RuleViolationError,
} from '../../../src/domain/errors.js';
import { PhoneNumber } from '../../../src/domain/phone-number.js';
import { UserAccount } from '../../../src/domain/user-account.js';
import {
  DirectUnitOfWork,
  FakeClock,
  MemorySessions,
  MemoryUsers,
  PlainHasher,
  SequenceIds,
} from '../../support/fakes.js';

const valid: RegistrationInput = {
  fullName: 'Nguyễn Văn A',
  phone: '0901234567',
  email: 'user@example.com',
  password: 'abc12345',
  consent: true,
};

let users: MemoryUsers;
let sessions: MemorySessions;
let hasher: PlainHasher;
let clock: FakeClock;
let auth: AuthService;

beforeEach(() => {
  users = new MemoryUsers();
  sessions = new MemorySessions();
  hasher = new PlainHasher();
  clock = new FakeClock('2026-11-02T03:00:00Z');
  auth = new AuthService(new DirectUnitOfWork(), users, sessions, hasher, clock, new SequenceIds());
});

const fieldsOf = async (p: Promise<unknown>): Promise<Record<string, string>> => {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(RuleViolationError);
    return Object.fromEntries(
      (e as RuleViolationError).violations.map((v) => [v.field ?? '', v.message]),
    );
  }
  throw new Error('expected a RuleViolationError');
};

describe('register (UC-01)', () => {
  it('creates a Player with a hashed password and consent (AC-01.1)', async () => {
    const profile = await auth.register(valid);
    expect(profile).toEqual({
      id: expect.any(String) as string,
      fullName: 'Nguyễn Văn A',
      phone: '0901234567',
      email: 'user@example.com',
      role: 'PLAYER',
    });
    const stored = (await users.findById(profile.id))?.toSnapshot();
    expect(stored?.passwordHash).toBe('hashed:abc12345');
    expect(stored?.consentAt).toEqual(clock.now());
    expect(sessions.sessions.size).toBe(0);
  });

  it('reports every invalid field at once (NFR-09)', async () => {
    const fields = await fieldsOf(
      auth.register({
        fullName: '  ',
        phone: '090123456',
        email: 'abc',
        password: 'abc1234',
        consent: false,
      }),
    );
    expect(fields).toEqual({
      fullName: 'Vui lòng nhập họ và tên',
      phone: 'Số điện thoại phải gồm 10 chữ số, bắt đầu bằng 0',
      email: 'Email không đúng định dạng',
      password: 'Mật khẩu phải có ít nhất 8 ký tự, gồm cả chữ và số',
      consent: 'Bạn cần đồng ý với chính sách dữ liệu cá nhân',
    });
    expect(users.accounts.size).toBe(0);
  });

  it('rejects a registered email regardless of case and spaces (AC-01.5, BR-38)', async () => {
    await auth.register(valid);
    const fields = await fieldsOf(auth.register({ ...valid, email: ' USER@example.COM ' }));
    expect(fields).toEqual({ email: 'Email này đã được đăng ký' });
  });
});

describe('login (UC-02)', () => {
  beforeEach(async () => {
    await auth.register({ ...valid, email: 'existing@example.com' });
  });

  it('opens a session (AC-01.6)', async () => {
    const { session, user } = await auth.login(' Existing@Example.com ', 'abc12345');
    expect(user.role).toBe('PLAYER');
    expect(sessions.sessions.has(session.id)).toBe(true);
  });

  it('reports empty fields (A2)', async () => {
    expect(await fieldsOf(auth.login(' ', ''))).toEqual({
      email: 'Vui lòng nhập email',
      password: 'Vui lòng nhập mật khẩu',
    });
  });

  it('gives the same answer for an unknown email, a malformed email and a wrong password (A4)', async () => {
    for (const [email, pw] of [
      ['nobody@example.com', 'abc12345'],
      ['not-an-email', 'abc12345'],
      ['existing@example.com', 'wrongpass'],
    ] as const) {
      await expect(auth.login(email, pw)).rejects.toBeInstanceOf(InvalidCredentialsError);
    }
    expect(hasher.verifyCalls).toBe(3);
  });

  it('locks after the 10th failure and rejects the right password while locked (A3)', async () => {
    for (let i = 0; i < 10; i++) {
      clock.set(new Date(Date.parse('2026-11-02T03:00:00Z') + i * 60_000).toISOString());
      await expect(auth.login('existing@example.com', 'wrongpass')).rejects.toBeInstanceOf(
        InvalidCredentialsError,
      );
    }
    clock.set('2026-11-02T03:09:30Z');
    const locked = auth.login('existing@example.com', 'abc12345');
    await expect(locked).rejects.toBeInstanceOf(LoginLockedError);
    await locked.catch((e: unknown) => {
      expect((e as LoginLockedError).lockedUntil).toEqual(new Date('2026-11-02T03:24:00Z'));
    });
    clock.set('2026-11-02T03:24:00Z');
    await expect(auth.login('existing@example.com', 'abc12345')).resolves.toBeDefined();
  });

  it('does not let a deleted account log in', async () => {
    const deleted = UserAccount.reconstitute({
      ...UserAccount.create({
        role: 'PLAYER',
        id: 'gone',
        fullName: 'x',
        phone: PhoneNumber.of('0901234568'),
        email: Email.of('gone@example.com'),
        passwordHash: 'hashed:abc12345',
        now: clock.now(),
      }).toSnapshot(),
      deletedAt: clock.now(),
    });
    users.add(deleted);
    await expect(auth.login('gone@example.com', 'abc12345')).rejects.toBeInstanceOf(
      InvalidCredentialsError,
    );
  });
});

describe('authenticate and logout (UC-03, NFR-16)', () => {
  it('accepts an open session and rejects it after logout or 24 h', async () => {
    await auth.register(valid);
    const { session } = await auth.login('user@example.com', 'abc12345');
    await expect(auth.authenticate(session.id)).resolves.toMatchObject({ role: 'PLAYER' });
    clock.set('2026-11-03T03:00:00Z');
    await expect(auth.authenticate(session.id)).rejects.toBeInstanceOf(SessionInvalidError);
    clock.set('2026-11-02T04:00:00Z');
    await auth.logout(session.id);
    await expect(auth.authenticate(session.id)).rejects.toBeInstanceOf(SessionInvalidError);
    await expect(auth.authenticate('unknown')).rejects.toBeInstanceOf(SessionInvalidError);
    await expect(auth.logout('unknown')).resolves.toBeUndefined();
  });

  it('profile of an unknown user is rejected', async () => {
    await expect(auth.profile('nobody')).rejects.toBeInstanceOf(SessionInvalidError);
  });
});
