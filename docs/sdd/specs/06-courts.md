# Spec 06 — Courts & catalog (UC-04, UC-17 – UC-19)

**Sources:**
- PA2 FR-05, FR-19 – FR-21; BR-01, BR-13, BR-14; UC-04, UC-17, UC-18, UC-19; AC-02.1, AC-06.1 – AC-06.5, AC-06.12, AC-06.13
- PA3 C3 Court, CourtService, AdminController, CatalogController, table `courts`, SCR-03, SCR-10
- PA4 TC-F02-01, TC-F06-03, DT-5, Table 2.5-C
- DECISIONS D-06, D-22

## 1. Domain — `Court` (C3)
**Factories**
- `create(id, data)` validates the data, sets the status to `ACTIVE` and the hours to `OpeningHours.DEFAULT` 05:00 – 23:00 (UC-17 step 7).
- `reconstitute(snapshot)`.

**Data validation** — every violation is reported together (UC-17 A2, NFR-09). Text fields are trimmed.

| Field | Rule | Message (proposed, D-22) |
|---|---|---|
| `name` | required, ≤ 100 characters | "Vui lòng nhập tên sân" / "Tên sân tối đa 100 ký tự" |
| `location` | required, ≤ 150 characters | "Vui lòng nhập vị trí" / "Vị trí tối đa 150 ký tự" |
| `capacity` | integer 1 – 32767 | "Sức chứa phải là số nguyên lớn hơn 0" |
| `surfaceType` | required, ≤ 80 characters | "Vui lòng nhập mặt sân" / "Mặt sân tối đa 80 ký tự" |

**Operations**
- `updateDetails(data)`: the same validation.
- `changeOpeningHours(hours)`: replaces the hours. Existing bookings are not touched (BR-13).
- `activate()`.
- `deactivate(activeBookingCount)`: throws `RuleViolationError` "Không thể ngừng hoạt động sân còn lịch đặt" when the count is > 0 (BR-14).
- `isBookable()`.

**Opening-hours input**
- Each time must be `HH:MM`; otherwise "Giờ không hợp lệ" (proposed).
- If close ≤ open → field `closeTime`: "Giờ đóng cửa phải sau giờ mở cửa" (UC-18 A1; text proposed).

## 2. Application — `CourtService`
**Reads**
- `catalog()`: active courts ordered by name (UC-04). Each has `{id, name, location, capacity, surfaceType, openTime, closeTime}`. Module 07 adds the current Normal / Peak / Weekend rates.
- `listAll()`: all courts with their status (SCR-10 row 4).

**Writes**
- `create(data)`: a duplicate name → field `name`: "Tên sân đã tồn tại" (proposed; `courts.name` is UNIQUE). Module 07 adds the default price list in the same transaction.
- `update(id, partialData)` (PATCH): fields that are not given keep their value. An unknown id → 404.
- `openingHoursImpact(id, open, close)` (UC-18 steps 5 – 6): lists the active bookings (Pending payment, Booked, Checked-in) from today (venue date) onward that lie partly or fully outside the new hours. Nothing is saved.
- `changeOpeningHours(id, open, close)`: saves the hours and returns the court plus the same list (the bookings are kept).
- `activate(id)`: idempotent for a court that is already Active.
- `deactivate(id)` (UC-19):
  1. In one transaction, lock the court row `FOR UPDATE`.
  2. List the blocking bookings: status in (`PENDING_PAYMENT`, `BOOKED`, `CHECKED_IN`) and `upper(time_range) > now`.
  3. If there are none, set the court Inactive. Otherwise return them; the court stays Active (DT-5 R3).

  The row lock is the step-5 re-check. Module 09 takes `FOR SHARE` on the court when it creates a booking, so a booking cannot slip in between (D-22).

**Blocking-booking view** (UC-19 A2.1):
- `{bookingId, date: "YYYY-MM-DD", startTime: "HH:MM", endTime: "HH:MM", customerName, status}`, in venue time.
- The customer is the Player's full name or the walk-in name.

## 3. HTTP
| Endpoint | Auth | Response |
|---|---|---|
| GET `/api/v1/courts` | public | 200 `{courts: [...]}` (active only) |
| GET `/api/v1/admin/courts` | Admin | 200 `{courts: [... + status]}` |
| POST `/api/v1/admin/courts` | Admin | 201 `{court}`; 400 with `fields` |
| PATCH `/api/v1/admin/courts/:id` | Admin | 200 `{court}`; 400; 404 |
| GET `/api/v1/admin/courts/:id/opening-hours/impact?openTime=&closeTime=` | Admin | 200 `{bookings: [...]}` (D-22) |
| PUT `/api/v1/admin/courts/:id/opening-hours` `{openTime, closeTime}` | Admin | 200 `{court, keptBookings}` |
| POST `/api/v1/admin/courts/:id/activate` | Admin | 200 `{court}` |
| POST `/api/v1/admin/courts/:id/deactivate` | Admin | 200 `{court}`; **409** `{error: {code: "COURT_HAS_ACTIVE_BOOKINGS", message: "Không thể ngừng hoạt động sân còn lịch đặt", bookings: [...]}}` |

- A malformed id (not a UUID) → 404.
- Non-Admins → 403; Guests → 401 (UC-17 – UC-19 E2).

**Seed:** the PA4 Table 2.5-C courts are Sân 01, 02 and 03 (Khu A, 4) and Sân Bảo Trì (Khu B, 4, Inactive). Rates are added in module 07.

## 4. Acceptance criteria
| ID | Criterion | Source |
|---|---|---|
| S06-1 | Catalog: with the seed, exactly Sân 01 – 03 with every field and 05:00 – 23:00; Sân Bảo Trì is absent; same answer with and without a session; an empty catalog is `[]` | AC-02.1, TC-F02-01, UC-04 A1 |
| S06-2 | Admin creates Sân 04 / Khu B / 4 / Thảm PVC → 201, Active, 05:00 – 23:00, listed in the catalog | AC-06.1, UC-17 |
| S06-3 | PATCH surfaceType "Gỗ thảm" → the catalog shows it; the other fields are unchanged | AC-06.2 |
| S06-4 | Validation: empty fields, capacity 0 / 1.5 / "4", over-long text and a duplicate name → 400 with every field message; nothing is saved | UC-17 A2, §5.2 |
| S06-5 | Opening hours 05:00 – 21:00 with a Booked 21:00 – 22:00 booking → the impact lists it, PUT saves, the booking is unchanged; close ≤ open → 400 `closeTime` | AC-06.3, UC-18 |
| S06-6 | DT-5 R3: Booked future (variant 1) and Checked-in started-not-ended (variant 2) → 409 with the list (date, times, customer, status); the court stays Active and in the catalog | AC-06.4, TC-F06-03 |
| S06-7 | DT-5 R2: only Completed, Cancelled or ended bookings → deactivated, gone from the catalog; a booking ending exactly now does not block | AC-06.5, AC-06.12, BR-14 |
| S06-8 | DT-5 R1: activate an Inactive court → Active with its saved data and hours, back in the catalog | AC-06.13 |
| S06-9 | Non-Admin → 403, Guest → 401, unknown or malformed id → 404 | FR-03, E2 |
| S06-10 | Court domain unit tests: create defaults, validation, deactivate guard, opening hours | C3 |
