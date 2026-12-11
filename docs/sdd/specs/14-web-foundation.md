# Spec 14 — Web foundation (and SCR-02 Log in)

**Sources:**
- PA3 §3.1 (SPA, ADR-005 polling), §6.1 screen list and flow note (role home screens, sidebar for Staff/Admin), §6.2 SCR-02 rows 1 – 9, §6.3 accessibility checklist rows 1 – 5
- PA2 UC-02 (A1 – A4, E1), UC-03, AC-01.6 – AC-01.9, AC-01.11; NFR-08, NFR-09, NFR-10, NFR-16; BR-36
- Blueprint §2 (front end), §5 (`web/src/{app,api,i18n,components,screens}`), §6 endpoints `/auth/*`
- DECISIONS D-07 (CSRF), D-19, D-29

SCR-02 is built here instead of module 15: the route guards of this module need a login screen to send a Guest to (UC-02 A1), and a guard without its target would be a stub (D-29).

## 1. API client (`src/api/`)
- `apiRequest(method, path, body?)` calls `/api/v1{path}` with `credentials: 'same-origin'` and `Content-Type: application/json` when a body is sent. The browser adds `Origin` to same-origin POST/PATCH/PUT/DELETE, which satisfies the CSRF guard (D-07).
- 2xx → the parsed JSON body (204 → `undefined`).
- Error → throws `ApiError {status, code, message, fields, details, currentPriceVnd, lockedUntil}` taken from the D-06 error body.
- No response or a body that is not JSON → `ApiError` status 0, code `NETWORK`, message "Không thể kết nối tới máy chủ, vui lòng thử lại sau" (proposed).
- A 401 from any call except `/auth/login` and `/auth/me` ends the client session (the session provider is told), so the next guarded screen sends the user to SCR-02 (NFR-16, AC-01.8).

## 2. Session (`src/app/session.tsx`)
- On start: `GET /auth/me` → user `{id, fullName, email, role}` or Guest (401). While it loads, a loading state is shown, not a guarded screen.
- `login(email, password)` → `POST /auth/login`; `logout()` → `POST /auth/logout`, then Guest and SCR-02 (UC-03).
- Role home (UC-02 step 8, AC-01.6): PLAYER → `/courts` (SCR-03), STAFF → `/front-desk` (SCR-08), ADMIN → `/admin/courts` (SCR-10).

## 3. Router and guards (`src/app/`)
- `RequireRole(roles)`: Guest → `/login` (UC-02 A1, AC-01.8); a role not in the list → the "Bạn không có quyền truy cập trang này" page with a button to the role home (SCR-02 row 9, AC-01.9).
- `/login`: a logged-in user is sent to the role home (SCR-02 row 1).
- `/` → the role home, or `/courts` for a Guest (SCR-03 is the Guest start screen).
- Unknown path → "Không tìm thấy trang" page (proposed) with a link home.
- Screens of later modules are added to the route table as they are built; no placeholder routes.

## 4. Shell and shared components (`src/components/`)
- **Skip link** "Bỏ qua đến nội dung chính" first in the tab order, visible only on focus; `<main id="main">`.
- **Layouts:** Guest/Player top navigation (Danh sách sân, Lịch trống, Lịch đặt của tôi, Tài khoản; Guest: Đăng nhập, Đăng ký); below 768 px it becomes a bottom navigation bar. Staff/Admin: sidebar (Staff: Lịch trong ngày, Tạo booking tại quầy; Admin also: Quản lý sân, Bảng giá & ngày lễ, Tài khoản người dùng, Chính sách đặt sân) and "Đăng xuất"; below 1024 px the sidebar collapses behind a menu button named "Mở menu" / "Đóng menu".
- **Page title:** `usePageTitle("Đăng nhập")` sets `"Đăng nhập – BadminBookingHub"` (§6.3 row 5).
- **TextField / CheckboxField:** visible label, `aria-invalid` and `aria-describedby` to the error text; the error appears next to the field (NFR-09). `focusFirstInvalid(form)` moves focus to the first invalid field after a failed submit.
- **Banner** with `role="alert"`, an icon and a title; kinds error / warning / info / success.
- **Dialog:** native `<dialog>` opened modal, Esc closes, focus starts on the safe button and returns to the opener.
- **StatusBadge:** booking statuses as text (Chờ thanh toán, Đã đặt, Đã check-in, Hoàn thành, Đã hủy, Vắng mặt) (§6.3 row 1).
- **usePolling(fn, 2000)** for SCR-04 and SCR-08 (ADR-005): runs at once and every 2 s while mounted, pauses while the tab is hidden, never overlaps.
- **Formatting (BR-36):** dates DD/MM/YYYY, times 24 h HH:MM, money "80.000 VND" (dot thousands, no decimals, D-29), phone shown as stored.
- **Strings:** every user-facing text in `src/i18n/vi.ts` (NFR-10); API messages are shown as returned.
- **Design tokens** in `src/styles.css` from §6.3 row 1: primary #1D4ED8, text #111827, secondary #6B7280, error #B91C1C / #FEE2E2, warning #92400E / #FEF3C7, info #1E3A8A / #DBEAFE; focus ring 3 px #111827 with 2 px offset on `:focus-visible`; sizes in rem; controls 44 px high below 768 px.

## 5. SCR-02 Log in (`src/screens/auth/LoginScreen.tsx`)
| Row | Behaviour |
|---|---|
| 2 – 3 | Email (`autocomplete="email"`) and Mật khẩu (`autocomplete="current-password"`) with a "Hiện mật khẩu" / "Ẩn mật khẩu" toggle. Empty fields → "Vui lòng nhập email" / "Vui lòng nhập mật khẩu" next to them, no request sent (UC-02 A2) |
| 4 | "Đăng nhập" submits; disabled with a loading text while the request runs; success → role home |
| 5 | 401 → error banner "Email hoặc mật khẩu không đúng" with "Kiểm tra lại rồi thử lần nữa.", password outlined red, email kept |
| 6 | 429 → warning banner "Tài khoản tạm khóa đăng nhập 15 phút" with "Bạn đã nhập sai 10 lần trong 15 phút. Vui lòng thử lại sau."; the button stays disabled until `lockedUntil` or until the email changes |
| 7 | Link "Chưa có tài khoản? Đăng ký" to `/register` (SCR-01, module 15) |
| 8 | Network / 5xx → "Không thể đăng nhập lúc này, vui lòng thử lại sau" |

## 6. Acceptance criteria
| ID | Criterion | Source |
|---|---|---|
| S14-1 | API client: JSON on success, 204 → undefined, error body → `ApiError` with fields/details, network failure → status 0 message; 401 elsewhere notifies the session | D-06, NFR-16 |
| S14-2 | Session start: `/auth/me` 200 → user, 401 → Guest; logout calls the API and becomes Guest | UC-02, UC-03 |
| S14-3 | Guards: Guest on a Player route → SCR-02; Player on a Staff/Admin route → the forbidden page with a button to `/courts`; `/` and `/login` send a logged-in user to the role home for each of the three roles | AC-01.6, AC-01.8, AC-01.9 |
| S14-4 | SCR-02: empty fields → both messages, no request; 401 → banner, email kept; 429 → warning and disabled button until the email changes; 500 → service banner; success → role home | UC-02 A2 – A4, E1, AC-01.7 |
| S14-5 | Shell: skip link is the first focusable element; page titles; Staff/Admin sidebar items per role; menu button toggles; nav labels for Guest vs Player | §6.3 rows 2, 5 |
| S14-6 | Components: field errors linked by `aria-describedby`, `aria-invalid`; focus goes to the first invalid field; dialog Esc closes and focus returns; StatusBadge texts | §6.3 rows 2 – 3, NFR-09 |
| S14-7 | Formatting: 2026-11-02 → 02/11/2026; 80000 → "80.000 VND"; 1200000 → "1.200.000 VND" | BR-36 |
| S14-8 | usePolling: immediate call, every 2 s, no overlap, stops on unmount, pauses while hidden | ADR-005 |
| S14-9 | Lint, typecheck, web tests and `vite build` pass | NFR-14 |
