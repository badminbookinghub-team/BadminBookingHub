# Spec 09 — Online booking (UC-06, UC-08, UC-09)

**Sources:**
- PA2 FR-06, FR-08 – FR-10, FR-15 – FR-17; BR-01 – BR-07, BR-18, BR-26; NFR-12; UC-06 (A2, A3, A5, E2), UC-08 (online flow, A2 – A7), UC-09
- AC-03.1, AC-03.3 – AC-03.6, AC-03.10, AC-05.1 – AC-05.7, AC-05.11, AC-05.13, AC-06.3 (new-booking part), AC-06.10 (booking rows)
- PA3 BookingService, BookingRulesService, ADR-001, SCR-05
- PA4 TC-F03-01, TC-F03-03, TC-F03-05, TC-F03-06, TC-F05-01, TC-F05-03, TC-F05-04, EP-10 – EP-16
- DECISIONS D-16, D-22, D-23, D-25

## 1. Request
`{courtId, date: "YYYY-MM-DD", startTime: "HH:MM", endTime: "HH:MM"}`, all in venue time (D-13).
- A malformed date or time → field `date` / `startTime` / `endTime`: "Ngày không hợp lệ" / "Giờ không hợp lệ".
- `endTime` must be later than `startTime` on the same date; otherwise the duration message (BR-02).

## 2. Rules — `BookingRulesService` (ONLINE set, UC-08)
The rules run in UC-08 order. The **first** violated rule is reported as a `RuleViolationError` (HTTP 400) with the exact AC message:

| # | Rule | Message |
|---|---|---|
| 1 | Whole range inside the court's opening hours; ending at closing time is allowed (BR-01, AC-05.11) | "Thời gian đặt nằm ngoài giờ mở cửa của sân" |
| 2 | Start on :00 or :30 (BR-02) | "Giờ bắt đầu phải là giờ chẵn hoặc giờ rưỡi" |
| 3 | Duration ≥ 60 minutes, multiple of 30 (BR-02) | "Thời lượng tối thiểu 60 phút, theo bước 30 phút" |
| 4 | start ≥ now + lead time, 30 minutes (BR-05) | "Phải đặt trước giờ chơi ít nhất 30 phút", with `details.earliestStart` = the first :00/:30 instant ≥ now + 30 min, as local `YYYY-MM-DDTHH:MM` (UC-08 A5, D-25) |
| 5 | local date(start) ≤ today + N (BR-05) | "Chỉ được đặt sân trước tối đa {N} ngày" |
| 6 | upcoming + requested ≤ quota Q (BR-06, BR-07), where upcoming = the Player's ONLINE `BOOKED` bookings with start > now (FR-17: Pending counts only with F08) | remaining > 0: "Bạn chỉ có thể đặt thêm {r} giờ"; remaining ≤ 0: "Bạn đã đạt giới hạn {Q} giờ đặt sân". Hours use a decimal comma, e.g. "1,5" (D-25) |

- The policy values come from `SettingsService.currentPolicy()` at request time (BR-13).
- The court must exist and be Active. Otherwise → 404 (D-25).

## 3. Application — `BookingService`
### `quote(playerId, request)` — UC-06 steps 4 – 7
1. Run the rules, including the quota (no lock).
2. Do an early availability check (UC-09 on active bookings). Taken → `SlotTakenError` 409 "Khung giờ này không còn trống".
3. Price the request with `PricingService`.
4. Return `{courtId, courtName, date, startTime, endTime, durationMinutes, totalPriceVnd, breakdown: [{band, startTime, endTime, blocks, hourlyRateVnd, amountVnd}]}`. Consecutive blocks of one band are grouped (SCR-05 row 3).

Nothing is persisted.

### `createOnline(playerId, request, expectedPriceVnd)` — UC-06 steps 9 – 11, in one UnitOfWork
1. **Lock the Player row** `FOR UPDATE`. This serialises the quota for concurrent requests (AC-05.7, D-16).
2. **Lock the court row** `FOR UPDATE`. This serialises creations on one court, which avoids the exclusion-check deadlock (D-16), and serialises against deactivation (D-22). The court must still be Active.
3. **Run the rules again** against the current policy and quota (step 9).
4. **Recompute the price** (step 10).
   - If it differs from `expectedPriceVnd` → `PriceChangedError` 409 with `currentPriceVnd` (A5). Nothing is created.
   - A total above the INTEGER range → "Tổng tiền vượt quá giới hạn cho phép" (D-23, proposed).
5. **Create and insert.** `Booking.createOnline` gives status `BOOKED` (deposit is off, D-09). A GiST exclusion `23P01` becomes `SlotTakenError` 409 (A3, AC-03.5, NFR-12).
6. **Commit** and return the booking view `{id, code, courtId, courtName, date, startTime, endTime, durationMinutes, totalPriceVnd, status}`. `code` = "BK-" + the first 8 hex digits of the id, upper-case (SCR-05 row 9, D-25).

`expectedPriceVnd` is required: a missing or non-integer value → field `expectedPriceVnd`: "Vui lòng nhập một số".

## 4. HTTP
| Endpoint | Auth | Response |
|---|---|---|
| POST `/api/v1/bookings/quote` | Player | 200 quote; 400 rule; 404 court; 409 slot taken |
| POST `/api/v1/bookings` `{…request, expectedPriceVnd}` | Player | 201 `{booking}`; 400; 404; 409 `SLOT_TAKEN` / `PRICE_CHANGED` |

- A Guest gets 401 (AC-01.11); Staff and Admin get 403. Online booking is a Player function (FR-06); Staff use walk-in (module 11).
- `RuleViolation` gains an optional `details` map, which ErrorMapper returns as `error.details` (lead time only).

## 5. Acceptance criteria
| ID | Criterion | Source |
|---|---|---|
| S09-1 | Mon 09/11 18:00 – 20:00 on Court A → 201 BOOKED, 240 000; availability shows the 4 slots BOOKED | AC-03.1, TC-F03-01 |
| S09-2 | AC-05.1 table: each of the 6 ranges → 400 with its exact message; no row created | AC-05.1, TC-F05-01, EP-11 – EP-13 |
| S09-3 | 22:00 – 23:00 accepted (ends at closing time) | AC-05.11 |
| S09-4 | Lead time: now 17:00 → 17:30 accepted; now 17:01 → 17:30 rejected with `earliestStart` 18:00 | AC-05.3, AC-05.4, EP-14 |
| S09-5 | Window from Mon 02/11 10:00: 16/11 21:00 – 22:00 accepted; 17/11 09:00 – 10:00 rejected "…tối đa 14 ngày"; with N = 7: 10/11 rejected "…tối đa 7 ngày", 09/11 accepted | AC-05.2a/b, AC-06.10, EP-10 |
| S09-6 | Quota: 9 h + 2 h → "Bạn chỉ có thể đặt thêm 1 giờ"; 9 h + 1 h accepted; past Completed bookings do not count (3+3+2+2 accepted); a started Booked booking does not count; walk-ins and Cancelled do not count | AC-05.5, AC-05.6, AC-05.13, EP-16 |
| S09-7 | 9 h held, two simultaneous 1 h requests → exactly one 201, the other 400 "Bạn đã đạt giới hạn 10 giờ đặt sân" | AC-05.7 |
| S09-8 | With quota 8 h: 7 h + 2 h → "…thêm 1 giờ"; 7 h + 1 h accepted | AC-06.10 |
| S09-9 | Overlap 18:30 – 19:30 vs 18:00 – 19:00 → 409 "Khung giờ này không còn trống"; adjacent 19:00 – 20:00 accepted; a Cancelled 18:00 – 19:00 does not block | AC-03.3, AC-03.4, AC-03.10, TC-F03-03 |
| S09-10 | 20 distinct Players request the same interval simultaneously → exactly one booking, 19 × 409; repeated for several intervals; no overlapping active bookings in the database | AC-03.5, NFR-12 (local), TC-F03-05 |
| S09-11 | Price: the quote shows 160 000 with a 2-row breakdown for Mon 16:30 – 18:00; a stale `expectedPriceVnd` → 409 `PRICE_CHANGED` with `currentPriceVnd`, nothing created; after Peak → 150 000, the existing booking keeps 120 000 and a new Tue 10/11 18:00 – 19:00 costs 150 000 | FR-08, UC-06 A5, AC-03.6, TC-F03-06 |
| S09-12 | Court with close 21:00 rejects Fri 13/11 21:00 – 22:00; an inactive or unknown court → 404 | AC-06.3, D-25 |
| S09-13 | Guest → 401; Staff → 403 | AC-01.11, FR-03 |
| S09-14 | Rules unit tests with boundaries; ≥ 70 % coverage of `application/**` | NFR-13 |
