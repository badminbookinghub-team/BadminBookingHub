# Spec 15 — Web Player screens (SCR-01, SCR-03 – SCR-07)

**Sources:**
- PA3 §6.2 SCR-01, SCR-03, SCR-04, SCR-05, SCR-06, SCR-07 (all rows), §6.3
- PA2 UC-01, UC-04 – UC-06, UC-10, UC-11, UC-24; AC-01.1 – AC-01.5, AC-01.10, AC-02.1, AC-03.1 – AC-03.10, AC-04.1 – AC-04.3, AC-05.1 – AC-05.12; NFR-03, NFR-08 – NFR-10
- API: specs 04, 06 – 10, 13; DECISIONS D-25, D-26, D-29, D-30

SCR-02 was built in module 14 (D-29).

## 1. API additions (D-30)
- `GET /api/v1/booking-policy` (public, `no-store`): `{policy: {now, today, currentTime, advanceWindowDays, quotaMinutes, cancellationDeadlineMinutes, leadTimeMinutes, minDurationMinutes, slotMinutes, checkInOpensBeforeMinutes, checkInClosesAfterMinutes, peakStart, peakEnd}}` in venue time (`peakStart`/`peakEnd` "HH:MM", added by D-39 for the peak band of SCR-04). SCR-04 uses it to disable dates outside the window and start slots inside the lead time; SCR-05 shows the cancellation deadline in force (row 5). The server still enforces every rule.
- `GET /auth/me` and `POST /auth/login` also return the caller's own `phone` (SCR-07 row 2).

## 2. Routes
| Path | Screen | Access |
|---|---|---|
| `/register` | SCR-01 Register | Guest only (a logged-in user → role home) |
| `/courts` | SCR-03 Court Catalog | public (Staff and Admin read it too, D-41) |
| `/availability?date=&court=` | SCR-04 Availability Calendar | public (Staff and Admin read it too, D-41) |
| `/book?court=&date=&start=&end=` | SCR-05 Booking Confirmation | Player |
| `/my-bookings` | SCR-06 My Bookings | Player |
| `/account` | SCR-07 My Account | Player |

## 3. Screens
**SCR-01 Register** (UC-01): Họ và tên, Số điện thoại (`inputmode="numeric"`), Email, Mật khẩu (hint "Ít nhất 8 ký tự, gồm cả chữ và số", replaced by the error), consent checkbox with the full sentence and a "Chính sách dữ liệu cá nhân" button opening the policy dialog. Client pre-checks only for empty fields ("Vui lòng nhập …" proposed); every rule message comes from the API `fields`, all shown at once, focus to the first invalid field, values kept. 5xx/network → "Không thể đăng ký lúc này, vui lòng thử lại sau". Success replaces the form: name, phone, email, "Dữ liệu cá nhân: Đã ghi nhận đồng ý", note "Bạn chưa đăng nhập…", buttons Đăng nhập and Xem danh sách sân.

**SCR-03 Court Catalog** (UC-04): heading, "{n} sân đang hoạt động", note "Giá tính theo từng 30 phút"; one card per court: name, surface badge, location, "{capacity} người", hours "05:00 – 23:00", rates Thường / Cao điểm / Cuối tuần, lễ as "80.000 VND/giờ", link "Xem lịch trống" to `/availability?court=…`. Empty: "Hiện chưa có sân nào hoạt động". Error: "Không thể tải danh sách sân lúc này" with "Thử lại"; never a partial list.

**SCR-04 Availability Calendar** (UC-05, UC-06 steps 1 – 6):
- Staff and Admin (D-41): the selection bar shows the court, the day and the duration but no price and
  no sign-in prompt. Its action is "Tạo booking tại quầy" → `/front-desk/walk-in?court=&start=&minutes=`
  when the day is today, otherwise "Mở lịch ngày DD/MM" → `/front-desk?date=`, with the note
  "Quầy chỉ tạo được booking cho hôm nay".
- Week strip (‹ ›, Mon–Sun, "T2 09"); default date today (from the policy). Any date can be browsed; dates outside today … today + N are marked "Ngoài thời gian đặt" and their slots cannot be selected.
- Legend Trống / Đã đặt / Đóng / Đang chọn. Desktop: one row per court; below 768 px court tabs. Each court shows "Sân 01 · 05:00–23:00". Slots are buttons named "Sân 01 18:00–18:30 Trống"; Booked slots are struck through; Closed and Booked are disabled; start slots before now + lead time are disabled.
- Selection: first slot = start; another slot on the same court = end (inclusive); a range with a non-Available slot → "Khung giờ đã chọn có ô không trống"; another court starts again. One slot → hint "Chọn thêm ít nhất 1 ô liền kề: thời lượng tối thiểu 60 phút, theo bước 30 phút". Summary: court, date, time, duration.
- Tạm tính: a Player gets `POST /bookings/quote` for the selection (total, or the rule message in a banner); a Guest sees "Đăng nhập để xem giá và đặt sân" (D-30).
- "Tiếp tục" enabled with ≥ 2 slots; Guest → `/login`; Player → `/book?…` only when the quote succeeded.
- Polls `GET /availability` every 2 s (ADR-005). If a selected slot becomes Booked: clear the selection and announce "Khung giờ này không còn trống" in an `aria-live="polite"` region (AC-04.3, row 12).
- Empty: "Hiện chưa có sân nào hoạt động"; error: "Không thể tải lịch trống lúc này", no partial grid.

**SCR-05 Booking Confirmation** (UC-06 steps 7 – 12): reads the selection from the URL and requests the quote; shows court, date, time, duration, grouped breakdown rows "17:00–18:00 · Cao điểm · 2 × 60.000 VND = 120.000 VND", Tổng cộng, policy panel ("Giá được chốt khi đặt", "Hủy trực tuyến khi còn ít nhất {M} giờ trước giờ chơi", "Thanh toán tại sân"). "Xác nhận đặt sân" posts with `expectedPriceVnd` and is disabled while running.
- 409 `PRICE_CHANGED` → warning "Giá đã thay đổi, vui lòng xác nhận lại" with old and new totals; the button confirms the new total.
- 409 `SLOT_TAKEN` → back to SCR-04 for the date with the message.
- 400 rule → error banner with the message (lead time adds "Giờ bắt đầu sớm nhất: HH:MM DD/MM/YYYY") and "Chọn giờ khác" → SCR-04.
- Other failure → "Không thể hoàn tất đặt sân lúc này".
- Success state: code, badge Đã đặt, court, date, time, total, reminder "Vui lòng check-in từ {start − 15} đến {start + 25}", links "Xem lịch đặt của tôi" and "Đặt thêm sân".

**SCR-06 My Bookings** (UC-10, UC-11): tabs Sắp tới / Đã qua (`role="tablist"`); quota panel "Đã dùng {used} / {Q} giờ" with a `<progress>`; cards: court, date, time, duration, code, StatusBadge, "Giá đã chốt: …". `onlineCancel`: ALLOWED → "Hủy đặt sân" opens the dialog (court, date, time, price; "Quay lại" focused, "Xác nhận hủy"); CONTACT_VENUE → "Đã quá hạn hủy trực tuyến, vui lòng liên hệ sân"; NONE → nothing. Cancel success → banner "Đã hủy đặt sân" and the list reloads; failure → the API message. Empty tab → "Bạn chưa có lịch đặt nào" with "Tìm sân" → SCR-04.

**SCR-07 My Account** (UC-03, UC-24): read-only name, phone, email; "Yêu cầu xóa tài khoản" opens a dialog ("Yêu cầu sẽ được gửi tới quản trị viên…", Quay lại / Gửi yêu cầu); success "Đã gửi yêu cầu xóa tài khoản. Quản trị viên sẽ xử lý yêu cầu." (distinct from deletion); refusal shows the API message; "Đăng xuất" → SCR-02.

## 4. Acceptance criteria (web tests with a scripted API)
| ID | Criterion | Source |
|---|---|---|
| S15-1 | SCR-01: empty submit shows all field messages without a request; API field errors are shown next to their fields and focus moves to the first; success shows the account and consent note; 500 → service banner | AC-01.1 – AC-01.5, AC-01.10, UC-01 E1 |
| S15-2 | SCR-03: cards with hours and rates "120.000 VND/giờ", count, link to SCR-04; empty and error states | AC-02.1, AC-02.2 |
| S15-3 | SCR-04: statuses as text, struck Booked, disabled Closed; selecting 18:00 and 19:30 selects 4 slots and shows 2 giờ; one slot shows the hint; a Booked slot in the range is refused; dates beyond N are not selectable | AC-04.1, BR-02, BR-05 |
| S15-4 | SCR-04: a poll that turns a selected slot Booked clears the selection and announces "Khung giờ này không còn trống" | AC-04.3, NFR-03 |
| S15-5 | SCR-04: Guest → "Đăng nhập để xem giá và đặt sân" and Tiếp tục goes to SCR-02; Player sees the quote total and Tiếp tục goes to SCR-05 | UC-06 A1 |
| S15-6 | SCR-05: breakdown and total; confirm → success state with code and reminder; PRICE_CHANGED → old/new totals then success on reconfirm; rule error → banner + Chọn giờ khác; SLOT_TAKEN → SCR-04 | AC-03.1, AC-03.3, AC-03.6, UC-06 A3, A5 |
| S15-7 | SCR-06: tabs, quota, ALLOWED / CONTACT_VENUE / NONE; cancel dialog focuses Quay lại, confirm cancels and reloads | AC-03.7, AC-03.8, AC-05.9, AC-05.10 |
| S15-8 | SCR-07: shows own data; deletion request success and refusal messages; logout | UC-24, UC-03 |
| S15-9 | Lint, typecheck, tests, build; screenshots at 390 and 1440 px reviewed | NFR-08 |
| S15-10 | SCR-04 as Staff or Admin (D-41): no price and no sign-in prompt; a selection on today opens SCR-09 with the court, start and duration filled in; a selection on another day opens SCR-08 on that date | D-41 |
