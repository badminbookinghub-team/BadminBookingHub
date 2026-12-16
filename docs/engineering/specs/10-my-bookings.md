# Spec 10 — My Bookings & Player cancellation (UC-10, UC-11)

**Sources:**
- PA2 FR-11, FR-12, FR-18; BR-07, BR-08, BR-10, BR-13, BR-25, BR-28; NFR-15; UC-10 (A1, A2, E1, E2), UC-11 (A2 – A4, E1)
- AC-03.7, AC-03.8, AC-03.9, AC-05.8 – AC-05.10, AC-05.12, AC-06.10 (cancel rows), AC-06.11
- PA3 C1 `Booking.cancel` / `isOwnedBy`, C5 `BookingService.cancelByPlayer`, BookingQueryService, SCR-06 rows 3 – 9, §5.2 `booking_cancellations`
- PA4 TC-F03-08, TC-F03-09, DT-2, EP-17
- Blueprint §6 endpoints `GET /me/bookings`, `GET /me/bookings/:id`, `POST /me/bookings/:id/cancel`
- DECISIONS D-09, D-19, D-26

## 1. Booking item (read model)
Every endpoint returns bookings as the module 09 `BookingView` plus one field:

| Field | Meaning |
|---|---|
| `id, code, courtId, courtName, date, startTime, endTime, durationMinutes, totalPriceVnd, status` | As in spec 09 §3; `totalPriceVnd` is the price fixed at creation (SCR-06 row 5, BR-18) |
| `onlineCancel` | `ALLOWED`: the "Hủy đặt sân" button is shown. `CONTACT_VENUE`: Booked, not started, inside the deadline; the UI shows "Đã quá hạn hủy trực tuyến, vui lòng liên hệ sân" (SCR-06 rows 7, 9). `NONE`: no button (started, or a status that cannot be cancelled; AC-05.10) |

`onlineCancel` is derived from the current time and the policy in effect (BR-13), with the same rules as `Booking.cancel` (DT-2):
- status `BOOKED`, now < start, now ≤ start − M → `ALLOWED` (R3; exactly M is allowed, AC-05.8)
- status `BOOKED`, now < start, now > start − M → `CONTACT_VENUE` (R4)
- anything else → `NONE` (R1, A4). `PENDING_PAYMENT` (R2) cannot occur while F08 is off (D-09).

## 2. Application — `BookingQueryService` (PA3: reads of the booking module)
### `listMine(playerId)` — UC-10 steps 2 – 4
Returns `{upcoming, past, quota}`:
- Only bookings with `player_id = playerId` (NFR-15). Walk-in bookings have no Player and never appear.
- **upcoming** = bookings whose end > now, ordered by start ascending. **past** = end ≤ now, ordered by start descending (SCR-06 row 3, D-26). Every status appears in its tab, including Cancelled.
- **quota** = `{usedMinutes, quotaMinutes}`: `usedMinutes` = the Player's ONLINE `BOOKED` bookings with start > now (the module 09 quota rule, BR-07, AC-05.13); `quotaMinutes` from the current policy (SCR-06 row 6).
- No bookings → both lists empty (UC-10 A1).

### `getMine(playerId, bookingId)` — UC-10 A2
Returns one item. A booking that does not exist, is not owned by the Player (`Booking.isOwnedBy`) or has a malformed id → `NotFoundError` 404 with no booking data (UC-10 E2, AC-03.9, PA3 C5 #4).

## 3. Application — `BookingService.cancelByPlayer(playerId, bookingId)` — UC-11, one UnitOfWork
1. Load the booking **`FOR UPDATE`** (UC-11 step 5 "latest booking status": a concurrent check-in or cancel is serialised). Missing, not owned or malformed id → `NotFoundError` 404 (E1, AC-03.9).
2. `booking.cancel(playerId, 'PLAYER_ONLINE', now, currentPolicy)` (domain, module 02):
   - terminal status → `InvalidTransitionError` 400 "Đặt sân đã kết thúc, không thể thay đổi trạng thái"; `CHECKED_IN` → 400 "Trạng thái đặt sân hiện tại không cho phép thao tác này" (A4, BR-25)
   - now ≥ start → `RuleViolationError` 400 `BOOKING_STARTED` "Đặt sân đã bắt đầu, không thể hủy" (A3, BR-10, AC-05.10)
   - now > start − M → `RuleViolationError` 400 `CANCELLATION_DEADLINE_PASSED` "Đã quá hạn hủy trực tuyến, vui lòng liên hệ sân" (A2, BR-08, AC-05.9)
3. Save: `bookings.status = 'CANCELLED'`, `updated_at = now`, and insert `booking_cancellations (booking_id, cancelled_by = playerId, reason = 'PLAYER_ONLINE', cancelled_at = now)` (BR-28, FR-18). The booking row and price are kept (UC-11 post 4).
4. Return the item; the slot is no longer active, so availability shows it Available (BR-31) and the quota no longer counts it (AC-05.12).

## 4. HTTP (Player only, like module 09)
| Endpoint | Response |
|---|---|
| GET `/api/v1/me/bookings` | 200 `{upcoming, past, quota}` |
| GET `/api/v1/me/bookings/:id` | 200 `{booking}`; 404 not owned / unknown |
| POST `/api/v1/me/bookings/:id/cancel` | 200 `{booking}` (status `CANCELLED`); 400 started / deadline / status; 404 not owned / unknown |

Guest → 401 (UC-10 E1, UC-11 E3); Staff and Admin → 403 (these are Player functions; Staff cancel through module 11).

## 5. Acceptance criteria
| ID | Criterion | Source |
|---|---|---|
| S10-1 | P1 owns 2 bookings, P2 owns 1: P1's list holds exactly P1's 2 with court, date, time, price and status; P2's is absent; no other user's name, phone or email appears in the response | AC-03.7, NFR-15 |
| S10-2 | P1 GET and cancel of P2's Booked booking → 404 with no booking data; P2's booking stays Booked with no cancellation row; P2 still sees it | AC-03.9, TC-F03-08 |
| S10-3 | Now Mon 02/11 10:00, P1 cancels Tue 03/11 16:00 – 18:00 (30 h away) → 200 Cancelled; `booking_cancellations` row with P1 and `PLAYER_ONLINE`; the 4 slots are Available; the booking row and price remain | AC-03.8, TC-F03-09, DT-2 R3 |
| S10-4 | Now 12:00, start 18:00 the same day → accepted; now 12:01 → 400 "Đã quá hạn hủy trực tuyến, vui lòng liên hệ sân", stays Booked; the list shows `ALLOWED` at 12:00 and `CONTACT_VENUE` at 12:01 | AC-05.8, AC-05.9, EP-17, DT-2 R4 |
| S10-5 | now = start and now > start → list shows `NONE`; cancel → 400, stays Booked | AC-05.10, BR-10, DT-2 R1 |
| S10-6 | Holding 10 h incl. Mon 09/11 18:00 – 20:00: cancel it → Cancelled; `quota.usedMinutes` 600 → 480; a new 2 h booking then succeeds | AC-05.12 |
| S10-7 | With M = 12 h at 10:00: 20:00 the same day (10 h) → rejected, stays Booked; 22:00 (exactly 12 h) → Cancelled | AC-06.10 |
| S10-8 | Booking for 12/11 made under N = 14; after N = 7 it stays Booked and is listed under upcoming | AC-06.11 |
| S10-9 | Cancelling a Cancelled, Completed, No-show or Checked-in booking → 400 and unchanged | UC-11 A4, BR-25 |
| S10-10 | upcoming/past split and order; walk-in bookings never listed; empty lists for a Player with no bookings | UC-10 A1, D-26 |
| S10-11 | Guest → 401; Staff → 403 | UC-10 E1, FR-03 |
| S10-12 | Unit tests of `onlineCancel` boundaries and the services; ≥ 70 % coverage of `application/**` | NFR-13 |
