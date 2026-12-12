# Spec 04 — Auth & RBAC (UC-01 – UC-03)

**Sources:**
- PA2 FR-01 – FR-03; NFR-04, NFR-06, NFR-09, NFR-16; BR-32, BR-33, BR-36 – BR-38; UC-01 – UC-03; AC-01.1 – AC-01.11
- PA3 ADR-003, C4 UserAccount, C8 AuthService, §3.4 AuthController / Auth & RBAC Middleware, §5.2 `users` / `sessions` / `login_attempts`, SCR-01, SCR-02
- PA4 TC-F01-01, TC-F01-09, EP-01 – EP-06, Table 2.5-B
- DECISIONS D-02, D-07, D-13, D-15, D-19, D-20

## 1. Domain
**`UserAccount` (C4)**
- Fields: `id`, `fullName`, `phone`, `email`, `passwordHash`, `role`, `consentAt`, `lockedUntil`, `deletedAt`, `failedLogins` (the failures loaded from the rolling window).
- `registerPlayer({id, fullName, phone, email, passwordHash, now})` creates a `PLAYER` with `consentAt = now` (BR-33).
- `isLoginLocked(now)`: `lockedUntil ≠ null && now < lockedUntil`.
- `releaseExpiredLock(now)`: if `lockedUntil ≤ now`, clears the lock **and** the failure history, then returns true. This implements NFR-04 "after expiry, the failure counter shall reset".
- `recordFailedLogin(now)`:
  1. Keep only the failures in `[now − 15 min, now]`.
  2. Append `now`.
  3. If the count is ≥ 10, set `lockedUntil = now + 15 min`.
  - Never called while the account is locked, so attempts during a lock do not extend it.
- `resetFailedLogins()` clears the history after a successful login.
- Constants (NFR-04): 10 attempts, a 15-minute window, a 15-minute lock.

**Password policy (BR-37)** — `assertPasswordPolicy(password)`:
- Empty → `password: "Vui lòng nhập mật khẩu"` (SCR-01, proposed).
- Fewer than 8 characters, no letter, or no digit → `password: "Mật khẩu phải có ít nhất 8 ký tự, gồm cả chữ và số"` (AC-01.3, AC-01.4).
- A "letter" is any Unicode letter (`\p{L}`); a "digit" is `0-9`.

**`Session`** — `{id, userId, createdAt, endedAt}`.
- `start(id, userId, now)`.
- `isValid(now)`: `endedAt = null && now < createdAt + 24 h` (NFR-16).
- `end(now)`.

## 2. Application — `AuthService` (C8)
### `register(input)` (UC-01)
1. **Validate every field and report all violations together** (NFR-09, UC-01 A1/A2):

   | Field | Rule | Message |
   |---|---|---|
   | `fullName` | trimmed, required | "Vui lòng nhập họ và tên" |
   | `phone` | `PhoneNumber` | AC-01.10 message |
   | `email` | `Email` | "Vui lòng nhập email" / "Email không đúng định dạng" |
   | `password` | BR-37 | see §1 |
   | `consent` | must be `true` | "Bạn cần đồng ý với chính sách dữ liệu cá nhân" (AC-01.2) |

2. If the email is already registered → `email: "Email này đã được đăng ký"` (AC-01.5). The same applies when another registration takes the email concurrently: the `uq_users_email_active` violation maps to that message (UC-01 A3).
3. Hash the password with `PasswordHasher` (NFR-06) and insert a `PLAYER` account with `consent_at = now`.
4. Return the profile `{id, fullName, phone, email, role}`. The caller is **not** logged in (post-condition 4).

### `login(email, password)` (UC-02)
Checks run in UC-02 order:
1. **A2 — empty fields.** Empty email → `email: "Vui lòng nhập email"`. Empty password → `password: "Vui lòng nhập mật khẩu"`. Both are reported together. The email format is not checked here (SCR-02).
2. **Normalise the email.** Trim and lower-case it (BR-38).
3. **Open a transaction** and load the account by email with a row lock (`FOR UPDATE`), plus its failures since now − 15 min.
4. **Unknown or anonymised account.** Run one dummy bcrypt comparison so the timing does not reveal whether the account exists, then fail with `InvalidCredentialsError` (A4).
5. **Expired lock.** `releaseExpiredLock(now)`: delete the stored failures and clear `locked_until`.
6. **A3 — locked.** `isLoginLocked(now)` → `LoginLockedError(lockedUntil)` → **HTTP 429**. This happens even with a correct password, and nothing is recorded.
7. **A4 — wrong password.**
   1. `recordFailedLogin(now)`.
   2. Persist the failure row (`attempted_at = now`) and `locked_until`.
   3. Commit.
   4. Throw `InvalidCredentialsError` → **HTTP 401**.

   The 10th failure itself returns 401; the next attempt returns 429 (TC-F01-09 steps 2 – 3).
8. **Success.**
   1. Clear the failures.
   2. Insert `sessions(session_id = new UUID, user_id, created_at = now)`.
   3. Return `{session, user profile}`.

Every "now" comes from the `Clock` (PA4 §2.5), never from the database `now()`.

### `logout(sessionId)` (UC-03)
- Sets `ended_at = now` on an open session.
- If the session is unknown, already ended or expired, it is treated as logged out (A1): no error.

### `authenticate(sessionId)`
Returns `{userId, role, sessionId}` when all of these hold:
- the session exists and `isValid(now)`
- the user exists and is not anonymised

Otherwise it throws `UnauthenticatedError` → 401. The role is read on every call, so role changes apply at once (AC-06.9).

## 3. HTTP (AuthController, middleware)
**Session cookie `bbh_sid`** (ADR-003):
- Value: the opaque session UUID.
- Flags: `HttpOnly; SameSite=Lax; Path=/`.
- `Secure` when `SESSION_COOKIE_SECURE=true`.
- `Max-Age=86400`. The server-side check is authoritative.

**Endpoints**

| Endpoint | Auth | Request | Response |
|---|---|---|---|
| POST `/api/v1/auth/register` | public | `{fullName, phone, email, password, consent}` | **201** `{user: {id, fullName, phone, email, role: "PLAYER"}}`; 400 with `fields` on validation errors |
| POST `/api/v1/auth/login` | public | `{email, password}` | **200** `{user: {id, fullName, email, role}}` + `Set-Cookie`; 400 (empty fields); 401 `INVALID_CREDENTIALS`; 429 `LOGIN_LOCKED` with `lockedUntil` |
| POST `/api/v1/auth/logout` | none required | — | **204** + cookie cleared, also for a missing or expired session |
| GET `/api/v1/auth/me` | session | — | **200** `{user: {id, fullName, email, role}}`; 401 |

Fields that are not strings, or a `consent` that is not boolean, are treated as empty or not given (NFR-09 messages).

**Middleware**
- `requireAuth` reads `bbh_sid` and calls `authenticate`. It sets `res.locals.auth` or throws 401 (NFR-16, AC-01.11).
- `requireRole(...roles)` throws 403 `FORBIDDEN` when the current role is not listed (FR-03, AC-01.9). Staff functions use `requireRole('STAFF', 'ADMIN')` (Admin specialises Staff, PA2 §6.2).

**Seed** (dev and test only, `npm run db:seed -w @bbh/api`; refused when `NODE_ENV=production`):
- Creates the PA4 Table 2.5-B accounts with password `abc12345`, hashed through `PasswordHasher`.
- The fictitious names and `09xxxxxxxx` phones follow PA4 Table 2.5-C ("only fictitious data").
- Module 06 extends the seed with courts.

## 4. Acceptance criteria
| ID | Criterion | Source |
|---|---|---|
| S04-1 | Register with valid data → 201, role `PLAYER`, `consent_at` set, `password_hash` is a 60-char `$2b$12$` hash and is not the password, email stored lower-case; the response carries no session cookie | AC-01.1, TC-F01-01 step 7, NFR-06 |
| S04-2 | No consent → 400 with `fields.consent` = AC-01.2 message; no row is created | AC-01.2, EP-04 |
| S04-3 | Passwords `abcdefgh`, `abc1234` and `12345678` → 400 with the AC-01.3/01.4 message on `password`; `abc12345` is accepted (8 chars, boundary) | AC-01.3, AC-01.4, EP-03 |
| S04-4 | Duplicate email (also with different case and spaces) → 400 with `fields.email` "Email này đã được đăng ký"; two concurrent registrations with the same email → exactly one 201 | AC-01.5, BR-38, UC-01 A3 |
| S04-5 | Phones `090123456` and `1901234567` → 400 with the AC-01.10 message on `phone`; several invalid fields are reported together | AC-01.10, NFR-09, EP-01 |
| S04-6 | Login with the right credentials → 200, `Set-Cookie bbh_sid` (HttpOnly, SameSite=Lax), role in the body; login with " User@Example.com " works | AC-01.6, TC-F01-01 step 5 |
| S04-7 | Wrong password or unknown email → 401 "Email hoặc mật khẩu không đúng", no cookie | AC-01.7, UC-02 A4 |
| S04-8 | Empty email and password → 400 with both field messages | UC-02 A2 |
| S04-9 | TC-F01-09: failures 1–9 (10:00–10:08) → 401 and `locked_until` NULL; the 10th at 10:09:00 → 401 and `locked_until` = 10:24:00; the correct password at 10:09:30 → 429; another account can log in at 10:09:30; 10:23:59 → 429 and `locked_until` is still 10:24:00; 10:24:00 → 200; one new failure then counts as 1 | NFR-04, TC-F01-09, EP-06 |
| S04-10 | Rolling window: a failure at 10:00:00 plus 9 failures at 10:15:01–10:15:09 → not locked; a failure at 10:15:10 → locked | TC-F01-09 step 7 |
| S04-11 | `GET /auth/me` with a valid cookie → 200; after logout → 401; logout is 204 also without a session | AC-01.8, NFR-16, UC-03 A1 |
| S04-12 | A session is valid at login + 23:59:59 and returns 401 at exactly login + 24 h (injected clock) | NFR-16 |
| S04-13 | `requireRole('STAFF','ADMIN')`: Player → 403 `FORBIDDEN`, Staff → 200, Admin → 200; no session → 401. A role changed in the database applies to the next request of an open session | FR-03, AC-01.9, AC-01.11, AC-06.9 |
| S04-14 | Domain unit tests: `recordFailedLogin` boundaries, `releaseExpiredLock`, the password policy (incl. Unicode letters), `Session.isValid` | C4, BR-37 |
| S04-15 | The seed creates the PA4 accounts and is idempotent | PA4 Table 2.5-B |
