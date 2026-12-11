/** Spec 04 S04-14: UserAccount lockout, password policy and Session lifetime. */
import { describe, expect, it } from 'vitest';
import { Email } from '../../../src/domain/email.js';
import { RuleViolationError } from '../../../src/domain/errors.js';
import { assertPasswordPolicy } from '../../../src/domain/password-policy.js';
import { PhoneNumber } from '../../../src/domain/phone-number.js';
import { Session } from '../../../src/domain/session.js';
import { UserAccount } from '../../../src/domain/user-account.js';

const T0 = Date.parse('2026-11-02T03:00:00Z'); // 10:00 venue time
const at = (seconds: number): Date => new Date(T0 + seconds * 1000);

const newAccount = (): UserAccount =>
  UserAccount.create({
    role: 'PLAYER',
    id: 'u1',
    fullName: 'Nguyễn Văn A',
    phone: PhoneNumber.of('0901234567'),
    email: Email.of(' User@Example.com '),
    passwordHash: 'h',
    now: at(0),
  });

describe('UserAccount.create (Player) (BR-33, BR-38)', () => {
  it('creates a Player with consent recorded and a normalised email', () => {
    const s = newAccount().toSnapshot();
    expect(s.role).toBe('PLAYER');
    expect(s.consentAt).toEqual(at(0));
    expect(s.email).toBe('user@example.com');
    expect(s.lockedUntil).toBeNull();
  });
});

describe('UserAccount login lockout (NFR-04, EP-06)', () => {
  it('9 failures do not lock; the 10th locks for 15 minutes from that failure', () => {
    const a = newAccount();
    for (let i = 0; i < 9; i++) a.recordFailedLogin(at(i * 60));
    expect(a.getLockedUntil()).toBeNull();
    a.recordFailedLogin(at(540));
    expect(a.getLockedUntil()).toEqual(at(540 + 900));
    expect(a.isLoginLocked(at(540 + 899))).toBe(true);
    expect(a.isLoginLocked(at(540 + 900))).toBe(false);
  });

  it('counts only failures inside the rolling 15-minute window', () => {
    const a = newAccount();
    a.recordFailedLogin(at(0));
    for (let i = 1; i <= 9; i++) a.recordFailedLogin(at(900 + i));
    expect(a.getLockedUntil()).toBeNull();
    expect(a.getFailedLogins()).toHaveLength(9);
    a.recordFailedLogin(at(910));
    expect(a.getLockedUntil()).toEqual(at(910 + 900));
  });

  it('a failure exactly 15 minutes old is still inside the window', () => {
    const a = newAccount();
    for (let i = 0; i < 9; i++) a.recordFailedLogin(at(0));
    a.recordFailedLogin(at(900));
    expect(a.getLockedUntil()).not.toBeNull();
  });

  it('releaseExpiredLock resets the counter only after the lock ends', () => {
    const a = newAccount();
    for (let i = 0; i < 10; i++) a.recordFailedLogin(at(i));
    expect(a.releaseExpiredLock(at(908))).toBe(false);
    expect(a.releaseExpiredLock(at(909))).toBe(true);
    expect(a.getLockedUntil()).toBeNull();
    expect(a.getFailedLogins()).toHaveLength(0);
    expect(a.releaseExpiredLock(at(1000))).toBe(false);
  });

  it('resetFailedLogins clears the history', () => {
    const a = newAccount();
    a.recordFailedLogin(at(0));
    a.resetFailedLogins();
    expect(a.getFailedLogins()).toHaveLength(0);
  });
});

describe('assertPasswordPolicy (BR-37, EP-03)', () => {
  const policyMessage = 'Mật khẩu phải có ít nhất 8 ký tự, gồm cả chữ và số';

  it.each(['abc12345', 'Mậtkhẩu1', 'a1b2c3d4e5'])('accepts %s', (p) => {
    expect(() => {
      assertPasswordPolicy(p);
    }).not.toThrow();
  });

  it.each(['abcdefgh', 'abc1234', '12345678', '        '])(
    'rejects %j with the AC-01.3/01.4 message',
    (p) => {
      try {
        assertPasswordPolicy(p);
        expect.unreachable();
      } catch (e) {
        expect(e).toBeInstanceOf(RuleViolationError);
        expect((e as RuleViolationError).violations).toEqual([
          { code: 'PASSWORD_POLICY', field: 'password', message: policyMessage },
        ]);
      }
    },
  );

  it('asks for a password when empty', () => {
    expect(() => {
      assertPasswordPolicy('');
    }).toThrow('Vui lòng nhập mật khẩu');
  });
});

describe('Session (NFR-16)', () => {
  it('is valid until 24 hours after login, exclusive', () => {
    const s = Session.start('s1', 'u1', at(0));
    expect(s.isValid(at(24 * 3600 - 1))).toBe(true);
    expect(s.isValid(at(24 * 3600))).toBe(false);
  });

  it('is invalid after logout, and ending twice keeps the first time', () => {
    const s = Session.start('s1', 'u1', at(0));
    s.end(at(10));
    s.end(at(20));
    expect(s.getEndedAt()).toEqual(at(10));
    expect(s.isValid(at(11))).toBe(false);
  });
});
