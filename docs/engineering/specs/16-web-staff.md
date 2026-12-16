# Spec 16 — Web Staff screens (SCR-08, SCR-09)

**Sources:**
- PA3 §6.2 SCR-08 rows 1 – 8, SCR-09 rows 1 – 10, §6.1 (Staff home SCR-08; the Admin sidebar also opens SCR-08/SCR-09), §6.3 rows 1 – 5
- PA2 UC-12 – UC-16; AC-07.1 – AC-07.3, AC-07.5 – AC-07.9, AC-07.10b, AC-07.11 – AC-07.14; NFR-03, NFR-08 – NFR-10
- API: spec 11 (`/front-desk/*`), spec 06 (`GET /courts`), spec 15 §1 (`GET /booking-policy`); DECISIONS D-27, D-29, D-30, D-31

## 1. Routes (Staff and Admin)
| Path | Screen |
|---|---|
| `/front-desk?date=YYYY-MM-DD` | SCR-08 Daily Schedule (Staff home) |
| `/front-desk/walk-in` | SCR-09 Walk-in Booking |

A Player gets the forbidden page; a Guest goes to SCR-02 (module 14 guards).

## 2. SCR-08 Daily Schedule (UC-12 – UC-14, UC-16)
- **Row 1** "Ngày" date field (default today from `/booking-policy`); the heading shows DD/MM/YYYY. Changing it reloads the schedule.
- **Row 2** court status cards, only when `isToday`: "Sân 01: Đang sử dụng" / "Sân 01: Trống" (AC-07.1 wording).
- **Row 3** bookings ordered by court then start (from the API): court, time, customer name, phone, StatusBadge, "Tại quầy" for walk-ins. Desktop: a table; below 1024 px each row is a card (§6.3 row 4).
- **Rows 4 – 6** actions per row: "Check-in", "Đánh dấu vắng mặt", "Hủy đặt sân". Each button is enabled only when `actions.checkIn / noShow / cancel` is true (AC-07.10b) and is named with the booking, e.g. "Check-in Sân 01 18:00–19:00" (WCAG 2.5.3: visible word first).
  - Check-in success → banner "Check-in thành công" (AC-07.2); No-show success → "Đã đánh dấu vắng mặt"; cancel success → "Đã hủy đặt sân". Any refusal → the API message in an error banner (e.g. "Check-in chỉ mở từ 17:45 (trước 15 phút)", "Chỉ có thể đánh dấu vắng mặt sau 18:25").
  - The schedule reloads after every action.
- **Cancel dialog** (row 6): shows court, date, time, customer, price; reason radio group "Lý do hủy" with "Khách hàng yêu cầu" (`CUSTOMER_REQUEST`) and "Sân đóng cửa / Sự cố sân" (`VENUE_PROBLEM`) (AC-07.8, AC-07.11). Submitting without a reason shows "Vui lòng chọn lý do hủy" next to the group and sends nothing (UC-16 A1). "Quay lại" is focused first.
- **Row 7** "Tạo booking tại quầy" link to SCR-09.
- **Row 8** empty: "Không có lịch đặt nào trong ngày này"; load error: "Không thể tải lịch trong ngày lúc này" with "Thử lại", never shown as empty.
- Polls the schedule every 2 s (ADR-005, UC-12 A2); polling never moves focus.

## 3. SCR-09 Walk-in Booking (UC-15)
- **Prefill from SCR-04 (D-41):** `?court=&start=&minutes=` fills rows 2 – 4 once the courts and the
  policy have loaded. A value that the field no longer offers (the start has passed, an unknown court)
  is dropped and left to be picked by hand; the customer is always typed in here.
- **Row 1** date read-only: "Hôm nay, DD/MM/YYYY" (BR-11).
- **Row 2** "Sân": active courts from `GET /courts`.
- **Row 3** "Giờ bắt đầu": the court's :00/:30 times from max(open, now rounded up to the next half hour) to close − 60 min (BR-12, AC-07.14: at 14:10 the first is 14:30).
- **Row 4** "Thời lượng": 60, 90, … minutes while the end stays ≤ closing time (BR-01, BR-02).
- **Rows 5 – 7** "Họ và tên khách hàng", "Số điện thoại khách hàng" (`autocomplete="off"`, §6.3 row 5), checkbox "Khách hàng đã đồng ý cho BadminBookingHub dùng họ tên và số điện thoại để quản lý đặt sân, theo Chính sách dữ liệu cá nhân.".
- **Steps 5 – 9 (UC-15):** "Xem giá" submits the form to `POST /front-desk/walk-ins/quote`, which validates the customer and the WALK_IN rules together (spec 11 §3). A 400 shows field errors next to `fullName`, `phone`, `consent`, the time-rule message in a banner, focus to the first invalid field, values kept.
- **Row 8** "Thông tin giá" summary after a successful quote: court, date, time, duration, total, "Booking tại quầy không cần đặt cọc." Changing any field hides the summary again (row 8: recalculate on change).
- **Row 9, steps 10 – 12** "Tạo booking tại quầy" (shown with the summary) posts with `expectedPriceVnd` = the quoted total; disabled while running.
  - 409 `PRICE_CHANGED` → "Giá đã thay đổi, vui lòng xác nhận lại" and the summary shows the new total; the button then confirms it (A5).
  - 409 `SLOT_TAKEN` → "Khung giờ này không còn trống" and the summary is hidden.
  - 400 → as for "Xem giá".
  - Success → SCR-08 for today with the banner "Đã tạo booking tại quầy".
- **Row 10** "Quay lại" → SCR-08, nothing created.

## 4. Acceptance criteria (web tests, scripted API)
| ID | Criterion | Source |
|---|---|---|
| S16-1 | Schedule lists rows with name, phone, status; court cards "Đang sử dụng" / "Trống" only for today | AC-07.1, UC-12 A1 |
| S16-2 | Buttons follow `actions`; terminal rows have all three disabled | AC-07.10b |
| S16-3 | Check-in success shows "Check-in thành công" and reloads; a refusal shows the API message | AC-07.2 |
| S16-4 | No-show posts and reloads | AC-07.3 |
| S16-5 | Cancel dialog: no reason → message, no request; with "Khách hàng yêu cầu" → posts `CUSTOMER_REQUEST` | AC-07.8, AC-07.11, UC-16 A1 |
| S16-6 | Empty and error states | UC-12 E2 |
| S16-7 | Walk-in: start options begin at 14:30 at 14:10; duration options stop at closing time; "Xem giá" shows the quoted total | AC-07.14, BR-01 |
| S16-8 | Walk-in submit: consent error next to the checkbox; PRICE_CHANGED reconfirmation; success returns to SCR-08 with the banner and the posted body carries the customer and price | AC-07.5, AC-07.6a, UC-15 A5 |
| S16-9 | Walk-in opened from SCR-04 with `?court=&start=&minutes=` arrives with those three fields set; a value the field no longer offers is dropped | D-41 |
| S16-10 | Lint, typecheck, tests, build; screenshots at 1440 and 390 px reviewed | NFR-08 |
