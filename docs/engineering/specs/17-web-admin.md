# Spec 17 — Web Admin screens (SCR-10 – SCR-13)

**Sources:**
- PA3 §6.2 SCR-10 rows 1 – 9; §6.2 "Other screens" (SCR-11, SCR-12, SCR-13 are given as design images only); §6.1 screen list rows 10 – 13; §6.3
- PA2 UC-17 – UC-23, UC-24; AC-06.1 – AC-06.14; FR-04, FR-19 – FR-25; BR-13, BR-14, BR-18, BR-39
- API: spec 05 (`/admin/settings`), spec 06 (`/admin/courts*`), spec 07 (`/admin/courts/:id/price-list`, `/admin/public-holidays*`), spec 13 (`/admin/users*`, `/admin/deletion-requests*`)
- DECISIONS D-21, D-22, D-23, D-28, D-29, D-32

All four screens are Admin only (Staff and Player → the forbidden page). Each change that UC-18, UC-20, UC-21, UC-22 A2 or UC-23 asks to confirm goes through a confirmation dialog that states the effect; the dialog opens on the safe button ("Quay lại"). Every API error message is shown as returned; field errors sit next to their fields.

## 1. SCR-10 Court Management (`/admin/courts`, UC-17 – UC-19)
- Note (row 2): "Sân mới hoạt động ngay với giờ mở cửa 05:00–23:00 và bảng giá mặc định. Sửa thông tin sân không thay đổi các lịch đặt đã có."
- Table (row 4) of all courts: Tên sân, Vị trí, Sức chứa, Mặt sân, Giờ mở cửa, Trạng thái (badge "Đang hoạt động" / "Ngừng hoạt động", row 5), Thao tác. Below 1024 px the table becomes cards (as SCR-08).
- "+ Thêm sân" / "Sửa" (rows 3, 6): one dialog with Tên sân, Vị trí, Sức chứa (number), Mặt sân; POST or PATCH; API field errors next to the fields, values kept; success closes the dialog, shows "Đã lưu thông tin sân" and reloads.
- "Giờ mở cửa" (row 7): dialog with Giờ mở cửa / Giờ đóng cửa (HH:MM). "Xem trước" calls the impact preview and lists the active bookings outside the new hours that will be kept ("Các lịch đặt sau nằm ngoài giờ mới và vẫn được giữ"), or "Không có lịch đặt nào bị ảnh hưởng". "Xác nhận" PUTs; success → "Đã cập nhật giờ mở cửa" (new hours apply to later bookings, BR-13).
- "Ngừng hoạt động" (row 8, Active courts): confirmation dialog; 409 → the AC-06.4 message "Không thể ngừng hoạt động sân còn lịch đặt" with the list of blocking bookings (date, time, customer, status); success → "Đã ngừng hoạt động sân".
- "Kích hoạt" (row 9, Inactive courts): confirmation; success → "Đã kích hoạt sân".

## 2. SCR-11 Price List & Public Holidays (`/admin/prices`, UC-20, UC-21)
- **Price list:** court selector (all courts); the three hourly rates Thường, Cao điểm, Cuối tuần, lễ as number fields with "VND/giờ"; the peak period "Cao điểm: 17:00–21:00" shown for reference only (UC-20 step 2). "Lưu bảng giá" → confirmation listing old → new for the changed rates and "Giá mới chỉ áp dụng cho lịch đặt tạo sau khi lưu; lịch đặt đã có giữ nguyên giá." (step 5) → PUT; field errors next to fields (A1); success "Đã cập nhật bảng giá".
- **Public holidays:** list sorted by date "01/01/2026 – Tết Dương lịch" with "Xóa ngày lễ 01/01/2026" buttons (§6.3 row 3 naming); add form "Ngày lễ" (DD/MM/YYYY text) and optional "Tên ngày lễ". Add → confirmation "Lịch đặt vào ngày này tạo sau khi lưu sẽ tính giá Cuối tuần, lễ; lịch đặt đã có giữ nguyên giá." (step 7) → POST with ISO date. A date that is not a real DD/MM/YYYY date → "Ngày phải hợp lệ theo định dạng DD/MM/YYYY" next to the field without a request (A2); duplicate → the API message next to the field (A3). Remove → confirmation (A1.2) → DELETE.

## 3. SCR-12 User Account Management (`/admin/users`, UC-22, UC-24)
- Tabs "Tài khoản" and "Yêu cầu xóa tài khoản".
- **Accounts:** table Họ và tên, Email, Số điện thoại, Vai trò (Người chơi / Nhân viên / Quản trị viên), Thao tác "Đổi vai trò". "+ Tạo tài khoản" dialog: Họ và tên, Số điện thoại, Email, Mật khẩu (hint as SCR-01), Vai trò (select), and for Người chơi the checkbox "Người dùng đã đồng ý với Chính sách dữ liệu cá nhân"; API field errors next to fields (UC-22 A3 – A5); success "Đã tạo tài khoản".
- "Đổi vai trò" dialog: current role and a role select; confirm → PATCH; the last-Admin refusal shows "Hệ thống phải còn ít nhất một tài khoản Admin" (AC-06.14); success "Đã cập nhật vai trò".
- **Deletion requests:** list with name, email, phone, request time (DD/MM/YYYY HH:MM), active bookings count; "Xóa tài khoản" → confirmation warning "Thao tác này không thể hoàn tác…" (UC-22 A2.3) → approve; refusal shows the API message (A6); success "Đã xóa dữ liệu cá nhân của tài khoản". Empty: "Không có yêu cầu xóa tài khoản nào".

## 4. SCR-13 Booking Policies (`/admin/policies`, UC-23)
- Fields: "Khoảng đặt trước (ngày)", "Hạn mức đặt sân (giờ)" (step 0,5), "Thời hạn hủy trực tuyến (giờ)" (step 0,5), loaded from `/admin/settings` (minutes converted to hours, D-21).
- "Lưu" → a dialog comparing current and new values per row (UC-23 step 5, SCR-13 image "confirm the new values") with "Giá trị mới chỉ áp dụng cho các yêu cầu sau khi lưu." → PUT in minutes; field errors next to fields (A2); success "Đã cập nhật chính sách đặt sân" and the saved values.
- A field left empty or not a number → "Vui lòng nhập một số" next to it, no request.

## 5. Acceptance criteria (web tests, scripted API)
| ID | Criterion | Source |
|---|---|---|
| S17-1 | SCR-10 lists Active and Inactive courts with badges; adding "Sân 04" posts the four fields and reloads; an API field error shows next to the field | AC-06.1, UC-17 |
| S17-2 | Opening hours: preview lists the kept booking; confirm PUTs the new hours | AC-06.3, UC-18 |
| S17-3 | Deactivate refused → AC-06.4 message and the blocking booking; activate succeeds | AC-06.4, AC-06.13 |
| S17-4 | SCR-11: change Normal 80 000 → 90 000 shows old → new in the confirmation and PUTs all three | AC-06.6, UC-20 |
| S17-5 | Holidays: invalid date message without a request; add 16/11/2026 posts "2026-11-16" after confirmation; remove deletes | AC-06.7, UC-21 |
| S17-6 | SCR-12: create a Staff account; role change refused with the AC-06.14 message; approve deletion after confirmation | AC-06.8, AC-06.14, UC-22 A2 |
| S17-7 | SCR-13: values shown in hours; change N to 7, Q to 8 h, M to 12 h → confirmation shows old/new → PUT `{7, 480, 720}` | AC-06.10, UC-23 |
| S17-8 | Staff opening `/admin/courts` → the forbidden page | AC-06.8 |
| S17-9 | Lint, typecheck, tests, build; screenshots at 1440 and 390 px reviewed | NFR-08 |
