# Spec 11 — Front desk (UC-12 – UC-16)

**Sources:**
- PA2 FR-26 – FR-30; BR-01, BR-02, BR-11, BR-12, BR-25, BR-28 – BR-31, BR-33; UC-12 (A1, A3, A4), UC-13 (A1 – A3), UC-14 (A1, A2), UC-15 (A1 – A5), UC-16 (A1, A3, A4)
- AC-07.1 – AC-07.9, AC-07.10b, AC-07.11 – AC-07.14
- PA3 C1 `Booking.checkIn / markNoShow / cancel / createWalkIn`, C5 `createWalkIn / cancelByStaff / checkIn / markNoShow`, C6 WalkIn rule set, SCR-08, SCR-09, ADR-001
- PA4 TC-F07-02, TC-F07-04, TC-F07-10, TC-F07-11, EP-18 – EP-23, DT-3
- Blueprint §6 `/front-desk/*`; DECISIONS D-16 (addendum), D-19, D-25, D-27

Every endpoint is for **Staff and Admin** (PA2 §4: the Admin can do every front-desk operation). A Player gets 403 and a Guest 401 (TC-F07-11, UC-12 – UC-16 E1).

## 1. Daily schedule — `FrontDeskService.schedule(date?)` (UC-12)
`GET /api/v1/front-desk/schedule?date=YYYY-MM-DD`; no date = today (venue time).
- Malformed date → 400 field `date` "Ngày không hợp lệ" (D-24).
- Active courts ordered by name; each court lists its bookings that overlap the day, in **any status**, ordered by start (UC-12 steps 2 – 5, A3). No active court → `courts: []` (A4).
- Booking row: `{id, code, startTime, endTime, durationMinutes, channel, customerName, customerPhone, status, totalPriceVnd, actions}`. Customer = the Player's account name and phone for ONLINE, the stored walk-in name and phone for WALK_IN.
- `actions` = `{checkIn, noShow, cancel}` booleans, from the same domain rules as the commands (SCR-08 rows 4 – 6, AC-07.10b disabled buttons):
  - `checkIn`: `BOOKED` and start − 15 min ≤ now ≤ start + 25 min (BR-29)
  - `noShow`: `BOOKED` and now > start + 25 min (BR-30)
  - `cancel`: `BOOKED` or `PENDING_PAYMENT`, and now < start (BR-10)
- Court `currentStatus`: only when the date is today — `IN_USE` ("Đang sử dụng") if a `CHECKED_IN` booking covers now, else `FREE` ("Trống"); `null` for other dates (UC-12 step 4, A1; SCR-08 row 2).

## 2. Status commands (in one UnitOfWork, booking row `FOR UPDATE`)
| Endpoint | Domain call | Errors |
|---|---|---|
| POST `/front-desk/bookings/:id/check-in` | `booking.checkIn(now, policy)` | before window → 400 "Check-in chỉ mở từ {HH:MM} (trước 15 phút)"; after → 400 "Đã hết thời gian check-in" |
| POST `/front-desk/bookings/:id/no-show` | `booking.markNoShow(now, policy)` | now ≤ start + 25 → 400 "Chỉ có thể đánh dấu vắng mặt sau {HH:MM}" |
| POST `/front-desk/bookings/:id/cancel` `{reason}` | `booking.cancel(actorId, reason, now, policy)` | started → 400 "Đặt sân đã bắt đầu, không thể hủy" |

- All three: terminal status → 400 "Đặt sân đã kết thúc, không thể thay đổi trạng thái" (AC-07.10b); other forbidden transitions (e.g. cancel or no-show of `CHECKED_IN`, check-in of `CHECKED_IN`) → 400 "Trạng thái đặt sân hiện tại không cho phép thao tác này" (UC-13 A3.2, UC-14 A2.2, UC-16 A4.2). Unknown or malformed id → 404.
- `reason` must be `CUSTOMER_REQUEST` or `VENUE_PROBLEM`; anything else (missing, `PLAYER_ONLINE`, `DEPOSIT_NOT_PAID`) → 400 field `reason` "Vui lòng chọn lý do hủy" (UC-16 A1, AC-07.11, D-27). The Staff/Admin deadline does not apply (only BR-10).
- Saving: check-in and no-show update `status` and `updated_at`; cancel also inserts `booking_cancellations` with the actor and reason (BR-28).
- Response 200 `{booking}` = the schedule row (§1). The success texts ("Check-in thành công", …) are shown by the web screen (module 16).
- No-show and cancellation make the booking inactive, so the slots become Available (BR-31, AC-07.3). Nothing is ever marked No-show automatically (AC-07.4).

## 3. Walk-in booking (UC-15)
Request: `{courtId, date, startTime, endTime, customer: {fullName, phone, consent}}`; create also takes `expectedPriceVnd`.

**Validation**, all reported in one 400 (NFR-09), customer fields first:
1. Customer (`WalkInCustomer.create`): field `fullName` "Vui lòng nhập họ và tên"; field `phone` "Số điện thoại phải gồm 10 chữ số, bắt đầu bằng 0"; field `consent` "Cần xác nhận khách hàng đã đồng ý với chính sách dữ liệu cá nhân" (AC-07.6a, UC-15 A3, A4).
2. WALK_IN rule set in UC-15 A1 order, first violation only (as D-25):
   | # | Rule | Message |
   |---|---|---|
   | 1 | Inside opening hours (BR-01) | "Thời gian đặt nằm ngoài giờ mở cửa của sân" |
   | 2 | Start on :00/:30 (BR-02) | "Giờ bắt đầu phải là giờ chẵn hoặc giờ rưỡi" |
   | 3 | ≥ 60 min, step 30 (BR-02) | "Thời lượng tối thiểu 60 phút, theo bước 30 phút" |
   | 4 | Date is today (BR-11) | "Chỉ được tạo đặt sân tại quầy cho ngày hôm nay" (AC-07.6b) |
   | 5 | start ≥ now (BR-12) | "Giờ bắt đầu không được sớm hơn thời điểm hiện tại" (AC-07.14) |
   The lead time, advance window and quota do **not** apply (BR-11).
- Inactive or unknown court → 404 (D-25).

`POST /front-desk/walk-ins/quote` → 200 `{quote}` (spec 09 quote shape); runs the validation and the early availability check (409 "Khung giờ này không còn trống").

`POST /front-desk/walk-ins` → 201 `{booking}`, in one UnitOfWork:
1. Lock the court row `FOR UPDATE` (D-16 addendum); the court must be Active.
2. Validate again (step 11); recompute the price; a mismatch with `expectedPriceVnd` → 409 `PRICE_CHANGED` (A5).
3. `Booking.createWalkIn` → `CHECKED_IN`, channel `WALK_IN`, `created_by` = the Staff/Admin id, customer name, phone and `walk_in_consent_at` = now (BR-11, BR-26, BR-33).
4. Insert; overlap → 409 "Khung giờ này không còn trống" (AC-07.7, A2).
A walk-in has no Player, so it never counts toward any quota (AC-07.5).

## 4. Acceptance criteria
| ID | Criterion | Source |
|---|---|---|
| S11-1 | 18:30 on 02/11: A has Checked-in 18:00 – 19:00, B Booked 19:00 – 20:00, C none → both bookings listed with name, phone, status; A `IN_USE`, B and C `FREE`; another date → `currentStatus` null | AC-07.1, UC-12 A1 |
| S11-2 | Check-in of an 18:00 booking at 17:44 / 17:45 / 18:25 / 18:26 → rejected, accepted, accepted, rejected with the AC messages; rejected ones stay Booked | AC-07.2, TC-F07-02, EP-18, DT-3 |
| S11-3 | No-show of 18:00 – 20:00 at 18:25 → 400 "Chỉ có thể đánh dấu vắng mặt sau 18:25", Booked; at 18:26 → No-show and 18:30 – 20:00 Available; at 18:40 with no action it is still Booked | AC-07.3, AC-07.4, AC-07.13, EP-19 |
| S11-4 | 14:15: walk-in A 14:30 – 15:30 for phone 0901234567 with consent → 201 Checked-in, 80 000, `WALK_IN`, creator = Staff; P1 with 10 h keeps 600 used minutes and is still refused online | AC-07.5, TC-F07-04 |
| S11-5 | Walk-in without consent → 400 with the consent message and field; for 03/11 → 400 "Chỉ được tạo đặt sân tại quầy cho ngày hôm nay"; nothing created | AC-07.6a, AC-07.6b, EP-20 |
| S11-6 | Walk-in 18:30 – 19:30 against an online 18:00 – 19:00 → 409 "Khung giờ này không còn trống" | AC-07.7 |
| S11-7 | 10:00: 22:30 – 23:30, 11:15 – 12:15, 11:00 – 11:30 → the three AC-07.12 messages; at 14:10 a 14:00 start → 400 "Giờ bắt đầu không được sớm hơn thời điểm hiện tại", 14:30 accepted | AC-07.12, AC-07.14, EP-21 |
| S11-8 | Staff cancels a Booked booking 3 h ahead with `CUSTOMER_REQUEST` → Cancelled, record with the Staff id, slots Available; Admin with `VENUE_PROBLEM` → recorded; without a reason → 400 and unchanged | AC-07.8, AC-07.11, EP-22 |
| S11-9 | Cancel at or after the start → 400, unchanged | AC-07.9 |
| S11-10 | Completed / Cancelled / No-show: check-in, no-show, cancel → each 400 "Đặt sân đã kết thúc, không thể thay đổi trạng thái", `actions` all false; cancelling a Checked-in booking → 400, stays Checked-in | AC-07.10b, TC-F07-10, EP-23 |
| S11-11 | Staff and Admin can run all five operations; Player → 403 on every endpoint and changes nothing; Guest → 401 | TC-F07-11 |
| S11-12 | Unit tests of the walk-in rules, `actions` and the service; ≥ 70 % coverage of `application/**` | NFR-13 |
