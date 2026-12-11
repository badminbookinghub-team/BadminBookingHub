# Spec 02 — Domain core

**Sources:**
- PA3 §4.2 (conventions), C1 Booking, C2 TimeRange, §4.5 State Machine, §4.6 (factory, value objects, table-driven state machine)
- PA2 BR-02, BR-08 – BR-10, BR-25, BR-26, BR-28 – BR-31, BR-33, BR-36; AC-05.8 – AC-05.10, AC-07.2, AC-07.6a, AC-07.10b, AC-07.13; AC-01.10 (phone message)
- PA4 EP-18, EP-23, DT-2, DT-3
- DECISIONS D-09, D-13, D-15, D-19

## 1. Scope
This module builds the domain ring shared by every booking flow. It has no framework, SQL or I/O imports; the ESLint Dependency Rule enforces that.

**In this module**
| Element | PA3 / PA2 |
|---|---|
| `time.ts`: venue-time helpers (UTC+7, D-13) | BR-36 |
| `LocalTime` ("HH:MM"), `OpeningHours` | BR-01, C3 attribute |
| `TimeRange` | C2 |
| `Money` (whole VND ≥ 0) | BR-36, C1 `price` |
| `Email`, `PhoneNumber` (factories with Vietnamese messages) | BR-36, BR-38, §4.6 Factory |
| `BookingPolicy` (policy values + temporal helpers) | C1 ops, §4.1 #7 |
| `WalkInCustomer`, `Cancellation`, enums (`BookingStatus`, `BookingChannel`, `CancellationReason`, `Role`) | §4.1, BR-28, BR-33 |
| `Booking` aggregate with the `ALLOWED` table | C1, BR-25 |
| `DomainError` + 7 subclasses, message catalog | §4.2, D-15, D-19 |

**Moved to the modules that own their use cases** (so each entity's validation messages are specified with its screen):
- `Court` → module 06
- `UserAccount` and `Session` → module 04
- `PriceList` and `PublicHoliday` → module 07

**Not built** (F08 deferred, D-09):
- `Booking.confirmDeposit()` and `Booking.expireUnpaid()`
- the `depositEnabled` branch of `createOnline` (it always creates `BOOKED`, BR-26 with F08 off)

The `PENDING_PAYMENT` rows of `ALLOWED` are still included, because BR-25 lists them and `reconstitute` must accept any stored status.

## 2. Venue time (D-13)
- All instants are JS `Date`s (UTC internally).
- The venue offset is a fixed +07:00. Asia/Ho_Chi_Minh has no DST.
- Helpers:
  - `localDateOf(d)` → `YYYY-MM-DD`
  - `minutesOfLocalDay(d)`
  - `localDayOfWeek(d)` (0 = Sunday)
  - `atLocal(date, "HH:MM")` → `Date`
  - `formatLocalTime(d)` → `HH:MM`
  - `addDays(date, n)`

## 3. Value objects
- **`TimeRange`** — `[start, end)`.
  - Constructing it with `end ≤ start` throws `RangeError` (a programming error).
  - Operations:
    - `of(start, minutes)`
    - `durationMinutes()`
    - `overlaps(o)`: `start < o.end && o.start < end`
    - `isAlignedTo(m)`: both endpoints are whole multiples of `m` minutes with zero seconds and milliseconds
    - `split(m)`: consecutive blocks
    - `equals`
- **`LocalTime`** — parses `HH:MM` (00:00 – 23:59); `minutes`, `toString`.
- **`OpeningHours(open, close)`** — requires `close > open`. `contains(range)` is true iff:
  - the range starts on a local date `D`, and
  - `start ≥ D open`, and
  - `end ≤ D close`.

  So a booking may end exactly at closing time (AC-05.11).
- **`Money.of(vnd)`** — integer ≥ 0, else `RangeError`. Operations: `plus`, `equals`, `vnd`.
- **`Email.of(raw)`** — trims and lower-cases.
  - Empty → `RuleViolationError{email: "Vui lòng nhập email"}`.
  - Not `local@domain.tld` → "Email không đúng định dạng" (PA3 SCR-01, BR-38).
- **`PhoneNumber.of(raw)`** — trims. Anything not matching `^0[0-9]{9}$` → `RuleViolationError{phone: "Số điện thoại phải gồm 10 chữ số, bắt đầu bằng 0"}` (AC-01.10, BR-36).
- **`WalkInCustomer.create({fullName, phone, consent}, now)`**
  - All violations are collected into one `RuleViolationError` (NFR-09).
  - Blank name → `fullName: "Vui lòng nhập họ và tên"`. This is the SCR-01 message, reused (D-19).
  - Invalid phone → the phone message.
  - `consent !== true` → `consent: "Cần xác nhận khách hàng đã đồng ý với chính sách dữ liệu cá nhân"` (AC-07.6a).
  - On success, `consentAt = now` (BR-33).
- **`BookingPolicy`** — an immutable record holding the `booking_settings` values: advance window, quota, cancellation deadline, lead time, minimum duration, slot length, the two check-in offsets, peak start/end, and the deposit fields.
  - `DEFAULT` = the PA2 defaults.
  - `checkInOpensAt(start)` = start − opensBefore
  - `checkInClosesAt(start)` = start + closesAfter
  - `cancellationDeadline(start)` = start − deadline

## 4. Booking aggregate (C1, BR-25)
`ALLOWED`:

| From | To |
|---|---|
| `PENDING_PAYMENT` | `BOOKED`, `CANCELLED` |
| `BOOKED` | `CHECKED_IN`, `CANCELLED`, `NO_SHOW` |
| `CHECKED_IN` | `COMPLETED` |
| `COMPLETED`, `CANCELLED`, `NO_SHOW` | — (terminal) |

**Factories**
- `createOnline({id, courtId, playerId, range, price, createdAt})` → `BOOKED`, with `createdBy = playerId` (BR-26).
- `createWalkIn({id, courtId, staffId, customer, range, price, createdAt})` → `CHECKED_IN`, with `createdBy = staffId` and `playerId = null` (BR-11, BR-26, BR-33).
- `reconstitute(snapshot)` → any status, no rules re-run.

**Status operations**
Every operation first runs the shared status guard:
- current status terminal → `InvalidTransitionError` "Đặt sân đã kết thúc, không thể thay đổi trạng thái" (AC-07.10b)
- target not in `ALLOWED[current]` → `InvalidTransitionError` "Trạng thái đặt sân hiện tại không cho phép thao tác này" (D-19)

| Operation | Guard after the status guard, in order | Result |
|---|---|---|
| `checkIn(now, p)` | `now < opensAt` → RuleViolation "Check-in chỉ mở từ {HH:MM of opensAt} (trước {opensBefore} phút)" (AC-07.2). `now > closesAt` → RuleViolation "Đã hết thời gian check-in" (AC-07.2). Both endpoints inclusive (BR-29, EP-18) | `CHECKED_IN` |
| `markNoShow(now, p)` | `now ≤ closesAt` → RuleViolation "Chỉ có thể đánh dấu vắng mặt sau {HH:MM of closesAt}" (AC-07.13). Strictly after (BR-30) | `NO_SHOW` |
| `cancel(by, reason, now, p)` | 1. `hasStarted(now)` → RuleViolation "Đặt sân đã bắt đầu, không thể hủy" (BR-10, AC-05.10, AC-07.9; message D-19).<br>2. If `reason = PLAYER_ONLINE` and status `BOOKED` and `now > cancellationDeadline(start)` → RuleViolation "Đã quá hạn hủy trực tuyến, vui lòng liên hệ sân" (BR-08, AC-05.8/AC-05.9: inclusive at exactly M).<br>3. `PENDING_PAYMENT` has no deadline (BR-09) | `CANCELLED` + `Cancellation{by, reason, now}` (BR-28) |
| `complete(now)` | `now < range.end` → RuleViolation "Chưa đến giờ kết thúc đặt sân" (internal guard for the scheduler, D-19) | `COMPLETED` (BR-27) |

**Queries**
- `isActive()`: true for `PENDING_PAYMENT`, `BOOKED` or `CHECKED_IN` (BR-03).
- `isOwnedBy(id)`
- `hasStarted(now)`: `now ≥ start`.
- `getStatus()`, `getCancellation()`, `toSnapshot()`

## 5. Errors (PA3 §4.2: 7 subclasses)
Each error has a stable `code` and a Vietnamese `message`.

| Class | code | message | HTTP (module 03) |
|---|---|---|---|
| `RuleViolationError` | `RULE_VIOLATION` | first violation's message; `violations[]` = `{code, message, field?}` | 400 |
| `InvalidTransitionError` | `INVALID_TRANSITION` | as above | 400 |
| `SlotTakenError` | `SLOT_TAKEN` | "Khung giờ này không còn trống" (AC-07.7) | 409 |
| `PriceChangedError` | `PRICE_CHANGED` | "Giá đã thay đổi, vui lòng xác nhận lại" (PA3 SCR-05); carries `currentPrice` | 409 |
| `NotFoundError` | `NOT_FOUND` | "Không tìm thấy dữ liệu yêu cầu" (D-19) | 404 |
| `InvalidCredentialsError` | `INVALID_CREDENTIALS` | "Email hoặc mật khẩu không đúng" (PA2 AC-01.7) | 401 |
| `LoginLockedError` | `LOGIN_LOCKED` | "Tài khoản tạm khóa đăng nhập 15 phút" (PA3 SCR-02); carries `lockedUntil` | 429 |

## 6. Acceptance criteria (unit tests)
| ID | Criterion | Source |
|---|---|---|
| S02-1 | `TimeRange`: 18:00–19:00 and 19:00–20:00 do not overlap; 18:00–19:00 and 18:30–19:30 do; `split(30)` of 16:00–18:00 gives 4 blocks; `durationMinutes` is right; `end ≤ start` throws | C2, BR-03, AC-03.4 |
| S02-2 | `isAlignedTo(30)` is true for 10:30 – 11:30 and false for 18:15 or a non-zero second | BR-02 |
| S02-3 | `OpeningHours(05:00, 23:00)`: 22:00–23:00 is contained (AC-05.11); 22:00–23:30, 04:30–05:30 and 22:30–23:30 are not; a range crossing midnight is not | BR-01, AC-05.1, AC-07.12 |
| S02-4 | Venue time: 2026-11-02 03:00Z is local 10:00 on 02/11/2026 (Monday); 2026-11-01 17:30Z is local 00:30 on 02/11/2026 | D-13, BR-36 |
| S02-5 | `Email.of(" User@Example.com ")` → `user@example.com`; empty and malformed inputs give the field messages | BR-38, SCR-01 |
| S02-6 | `PhoneNumber`: `0901234567` is accepted; `090123456`, `1901234567`, `09012345678` and `09a1234567` are rejected with the AC-01.10 message | BR-36, AC-01.10 |
| S02-7 | `WalkInCustomer`: no consent → AC-07.6a message on field `consent`; several invalid fields → all reported together | BR-33, NFR-09 |
| S02-8 | `createOnline` → `BOOKED` with `createdBy = playerId`; `createWalkIn` → `CHECKED_IN` with `playerId = null` and `createdBy = staffId` | BR-26, BR-11 |
| S02-9 | Check-in for an 18:00 start: 17:44 rejected with "Check-in chỉ mở từ 17:45 (trước 15 phút)"; 17:45 and 18:25 accepted; 18:26 rejected with "Đã hết thời gian check-in" | AC-07.2, EP-18, DT-3 |
| S02-10 | No-show for an 18:00 start: 18:25 rejected with "Chỉ có thể đánh dấu vắng mặt sau 18:25"; 18:26 accepted. No operation sets `NO_SHOW` other than `markNoShow` | AC-07.13, AC-07.3, BR-30 |
| S02-11 | Player online cancel of an 18:00 booking: at 12:00 (exactly 6 h) accepted; at 12:01 rejected with the deadline message and still `BOOKED`; after the start rejected (BR-10). With M = 12 h: start 22:00 at now 10:00 accepted; start 20:00 rejected | AC-05.8, AC-05.9, AC-05.10, AC-06.10, DT-2 |
| S02-12 | Staff cancel (`CUSTOMER_REQUEST`) 3 h before the start is accepted even inside M; the cancellation records the actor, reason and time | AC-07.8, BR-28 |
| S02-13 | A `PENDING_PAYMENT` booking (reconstituted) can be cancelled by its Player inside M | BR-09, DT-2 R2 |
| S02-14 | Terminal statuses `COMPLETED`, `CANCELLED` and `NO_SHOW` reject check-in, no-show and cancel with the AC-07.10b message, and the status does not change | AC-07.10b, EP-23 |
| S02-15 | `CHECKED_IN` rejects check-in, no-show and cancel with `InvalidTransitionError`; `complete` before the end is rejected, at the end is accepted (`COMPLETED`); `BOOKED` cannot be completed | BR-25, BR-27, AC-07.10a |
| S02-16 | `isActive` is true exactly for `PENDING_PAYMENT`, `BOOKED` and `CHECKED_IN`; `isOwnedBy` is false for another player and for a walk-in booking | BR-03, AC-03.9 |
| S02-17 | Each error subclass exposes the code and message of §5 and is `instanceof DomainError` | §4.2 |
