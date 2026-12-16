# Decision Log

This log records the ambiguities and conflicts found while turning the Waterfall deliverables into code. CLAUDE.md §1 requires an entry here before any code depends on an assumption.

**Source keys**
- PA1 = `pa/PA1/PA1 - 08.docx`
- PA2 = `pa/PA2/PA2 - 08.docx`
- PA3 = `pa/PA3/T08 - PA3.docx`
- PA4 = `pa/PA4/T08 - PA4.docx`

Readable Markdown copies are in `docs/engineering/source/`.

**Precedence when documents disagree:** later approved deliverables win over earlier ones (PA3 > PA2 > PA1), unless an entry below says otherwise. PA4 is the test plan; it never changes behaviour, only how behaviour is verified.

| Status | Meaning |
|---|---|
| Resolved | Settled by the documents themselves (one doc explicitly supersedes another) |
| Assumed | Not settled by the documents; the decision is the implementer's and may be revisited by the team |
| Open | Needs a team decision before the module that depends on it |

---

## D-01 Location of the Waterfall documents — Resolved
- **Conflict:** CLAUDE.md expects the documents in `./docs/`. In the repo, `docs/requirements` and `docs/design` hold only `.gitkeep`, and the deliverables are the four `.docx` files in `pa/`.
- **Decision:** the `.docx` files in `pa/` are the source of truth. `docs/engineering/tools/docx2md.py` generates read-only Markdown copies in `docs/engineering/source/`, and module specs cite PA sections from those copies.
- **Limitation:** diagrams (ERD, C4, UML, the Penpot prototype) are images in the `.docx` and are not in the copies. Where a diagram matters, its accompanying tables and text in PA3 are authoritative.
- **Regenerate the copies:** `python3 -I docs/engineering/tools/docx2md.py "<docx>" docs/engineering/source/PAn.md "<label>"`

## D-02 Authentication mechanism — Resolved (PA3 ADR-003)
- **Conflict:** PA1 §4.3 (WP 5.2.1) plans JWT.
- **Decision:** follow PA3 ADR-003 and §3.1. Sessions are server-side rows in PostgreSQL. The session id is opaque and travels in a `Secure; HttpOnly; SameSite=Lax` cookie.
- On every request, the session and the user's **current** role are reloaded. This satisfies NFR-16 and AC-06.9.
- No JWT is used.

## D-03 Booking limit — Resolved (PA2 BR-06/BR-07)
- **Conflict:** PA1 F05 has a weekly hour limit per player.
- **Decision:** follow PA2. The limit is a configurable quota on upcoming online bookings, 600 minutes by default.
- Only bookings with status Booked, or Pending payment when F08 is on, and with `start_time > now` count toward it.
- Walk-in bookings never count.

## D-04 `bookings.start_time/end_time` and `sessions.expires_at` — Resolved (PA3 §5.3.2, §5.2)
- **Conflict:** the PA3 §5.1.2 relational schema lists these columns, but §5.3.2 (BCNF decomposition) and the §5.2 data specification remove them.
- **Decision:** follow §5.2.
  - Bookings store only `time_range tstzrange` with `[)` bounds. Start and end are read as `lower()` / `upper()`.
  - Session expiry is computed as `created_at + 24 h` (NFR-16).

## D-05 Hourly rate validation — Resolved (PA3 §8)
- **Conflict:** PA2 UC-20 requires a positive whole number of VND.
- **Decision:** follow PA3 §8, approved 25/11/2026. The rate must be a **positive even** whole number of VND, so that each 30-minute block costs a whole number of VND.
- Enforced in `PricingService.updatePriceList` and by the `price_lists.hourly_rate_vnd` CHECK.

## D-06 No API contract document — Assumed
- **Conflict:** there is no OpenAPI/Swagger document. The only concrete path in the documents is `POST /api/v1/bookings` (PA2 AC-03.5, PA4 TC-F03-05).
- **Decision:** derive the REST contract from three sources:
  - the PA3 §3.4 controllers and their use cases
  - the PA3 §4.3 service operations
  - the PA2 acceptance criteria that name HTTP codes: 400, 401, 403, 404, 429
- The derived table is in `00-SYSTEM-BLUEPRINT.md` §6. Each module spec copies and refines its own rows (request and response JSON). That module spec is the contract for its endpoints.
- **Conventions:**
  - JSON bodies; base path `/api/v1`.
  - Times are sent as ISO-8601 with offset `+07:00`; money as an integer number of VND.
  - Error body: `{ "error": { "code": "<DomainErrorCode>", "message": "<Vietnamese text>", "fields"?: { "<field>": "<message>" } } }`.

## D-07 CSRF protection — Assumed
- **Gap:** PA3 ADR-003 says state-changing requests "need CSRF protection besides SameSite=Lax" but does not name a mechanism.
- **Decision:** two checks, both enforced for every non-GET/HEAD/OPTIONS request under `/api`:
  - **Origin check.** The `Origin` header, or else `Referer`, must match the configured `APP_ORIGIN`. A request that has neither header is rejected with 403.
  - **Content-type check.** The request must have `Content-Type: application/json`, unless it has no body.
- These two checks need no token round-trip and work with the SPA on the same origin behind NGINX.
- Implemented in module 03, with tests.

## D-08 Use cases UC-24 – UC-30 — Resolved
- **Finding:** PA2 §6.3 lists UC-01 – UC-30, but §7 gives full specifications only for UC-01 – UC-23. UC-24 – UC-30 are Should-have and have no specification.
- **Decision:**
  - UC-24 (Request Account Deletion) is in scope with FR-04 (see D-12). Its behaviour comes from FR-04, BR-34/35, PA3 §3.4 (UserAdminService), §5.2 (`users.deletion_requested_at`) and SCR-07/SCR-12.
  - UC-25 – UC-30 are deferred with F08 – F10.

## D-09 Deferred requirements — Resolved (user scope decision, 10/12/2026)
- **Scope:** F01 – F07 plus FR-04.
- **Deferred, with nothing built:**
  - F08 (FR-32 – FR-35; BR-19 – BR-21; UC-25; SCR-14; tables `deposit_payments` and `deposit_refunds`)
  - F09 (FR-36, FR-37; BR-22 – BR-24; UC-26, UC-27; SCR-15)
  - F10 (FR-38 – FR-40; UC-28 – UC-30)
  - F11 (FR-41)
  - F12 (FR-42)
- **Why this fits the design:**
  - PA3 G9 already provides for this. The deployment flag `depositEnabled` is false, so online bookings start as Booked (BR-26), and the PaymentGateway and NotificationSender ports stay unbound.
  - PA3 §7.5.2 confirms that FR-36 – FR-42 are not fully designed. FR-41 and FR-42 are not in the PA2 RTM at all.
- **What still applies with F08 off:**
  - The `bookings.hold_expires_at` column and the `PENDING_PAYMENT` status value are kept in the schema, because PA3 §5.2 defines them.
  - BR-09 (cancelling a Pending payment booking) is unreachable while F08 is off.

## D-10 NFRs that can only be verified outside the local environment — Resolved (PA4 §2.5)
- **Code and config are delivered for:**
  - NFR-01 / NFR-02: k6 scripts.
  - NFR-05: NGINX config.
  - NFR-12: k6 script. In addition, NFR-12 is checked locally by a Supertest concurrency integration test against real PostgreSQL.
  - NFR-14: GitHub Actions workflows.
- **What cannot be measured locally:**
  - The k6 runs on EC2 (NFR-01, NFR-02, NFR-12) and the TLS certificate checks (NFR-05) can only be measured on the EC2 demo (PA4 Table 2.5-A).
  - NFR-11 needs a usability study with ≥ 5 people.
  - NFR-14 branch protection is a GitHub setting.
- **Reporting:** `FINAL-AUDIT-REPORT.md` reports these as "verifiable only in target environment", with the command to run. They are not reported as passed.

## D-11 Node.js version — Open
- **Conflict:** PA4 Table 2.5-A specifies Node.js 20 LTS. Node 20 reached end of life on 30/04/2026. The local machine runs Node 24.
- **Assumption until the team decides:**
  - `engines: ">=20"`
  - CI and Docker images use **Node 22 LTS**, which is maintained and stays compatible with code written for Node 20.
- **For the team:** confirm Node 22, or require Node 20 to match PA4.

## D-12 FR-04 (account deletion) in scope — Resolved (user decision)
- **Conflict:** PA4 §2.1 / Table 2.5-A list FR-04 as disabled in the PA4 test baseline.
- **Decision:** the user included FR-04 in scope for implementation. It has no PA2 acceptance criteria (PA3 §7.5.2 #5), so module 13 derives its tests from FR-04, BR-34 and BR-35, and the PA3 §5.2 `users` columns and UserAdminService description.

## D-13 Time representation — Resolved (BR-36, PA3 §4.2 conventions)
- **Storage:** every instant is stored as `timestamptz` / `tstzrange`.
- **Business logic** runs in `Asia/Ho_Chi_Minh` (UTC+7, no DST). This covers "today", the advance window in calendar days, opening hours, the peak period, weekends and holidays.
- **Clock:** the current time always comes from the injectable `Clock` port, never from `Date.now()` in domain or application code (PA4 §2.5 test clock).
- **API output:** ISO-8601 with `+07:00`. The UI shows DD/MM/YYYY and 24-hour time.

## D-14 Repository layout — Assumed
- **Gap:** the documents do not fix a folder structure.
- **Decision:** npm workspaces under the existing `src/` folder.
  - `src/api` — Express API, laid out in the PA3 §3.1 rings.
  - `src/web` — React SPA.
- Top-level folders:
  - `e2e/` — Playwright
  - `deploy/` — NGINX and production compose
  - `load/` — k6

## D-15 User-facing messages — Resolved (NFR-10, PA2 §5.4)
- All UI and API error texts are Vietnamese.
- Where a PA2 acceptance criterion quotes a message, that exact string is canonical, for example "Khung giờ này không còn trống" (AC-07.7) and "Chỉ được đặt sân trước tối đa 7 ngày" (AC-06.10). Tests assert those exact strings.
- Messages not quoted in PA2 are taken from the PA3 §6.2 screen specifications. Where a message appears in neither, the module spec states it and marks it as assumed.

## D-16 Concurrency strategy — Resolved (PA3 ADR-001)
- **Overlaps** are prevented by the partial GiST exclusion constraint `excl_bookings_no_overlap`, which needs `btree_gist`. PostgreSQL error `23P01` is mapped to `SlotTakenError`, returned as HTTP 409 with "Khung giờ này không còn trống".
- **Quota races:** online creation takes `SELECT … FOR UPDATE` on the Player's `users` row inside the same transaction, so a Player's concurrent requests are serialised.
- **Tests:** in-memory fakes cannot reproduce this behaviour, so integration tests run against real PostgreSQL 16 (Docker locally, a service container in CI).

## D-17 TypeScript version — Assumed
- **Conflict:** TypeScript 7 (the native compiler) is the current release, but `typescript-eslint` 8.75 supports only `typescript >=4.8.4 <6.1.0`. PA1 §3.2 requires both TypeScript and ESLint.
- **Decision:** pin `typescript@~6.0.3` in all workspaces. Revisit once typescript-eslint supports TypeScript 7.

## D-18 Migration tool — Assumed
- **Gap:** PA3 §3.5 asks for "versioned SQL migrations stored in Git" without naming a tool.
- **Decision:** a small in-house runner (`src/api/src/adapters/pg/migrate.ts`) applies plain `.sql` files in lexical order.
  - Each file runs in its own transaction, under a PostgreSQL advisory lock.
  - Applied files are recorded in `schema_migrations`.
- **Why no library:** the migrations stay plain SQL, which is the language PA3 writes the exclusion constraint in.
- Full contract: spec 01 §2.

## D-19 Messages not quoted in PA2/PA3 — Assumed
- **Gap:** D-15 makes the quoted PA2/PA3 strings canonical. These cases have specified behaviour but no quoted text:

| Case | Message used | Basis |
|---|---|---|
| Cancellation after the start (BR-10, AC-05.10, AC-07.9 give only "rejected" / HTTP 400) | "Đặt sân đã bắt đầu, không thể hủy" | BR-10 wording |
| A non-terminal transition not in `ALLOWED`, e.g. check-in of a `CHECKED_IN` booking (BR-25) | "Trạng thái đặt sân hiện tại không cho phép thao tác này" | BR-25 "no other change is allowed" |
| `Booking.complete()` before the end. Internal guard; the scheduler never triggers it | "Chưa đến giờ kết thúc đặt sân" | BR-27 |
| `NotFoundError` (PA3 maps it to 404; no text given) | "Không tìm thấy dữ liệu yêu cầu" | AC-03.9 |
| Walk-in customer name missing (no message given for SCR-09) | "Vui lòng nhập họ và tên" | Reuses the SCR-01 full-name message |
| 401 for a missing or expired session (UC-02 A1 only says "redirect to login") | "Vui lòng đăng nhập để tiếp tục" | NFR-16 |
| Malformed JSON, or a request body that is not JSON (spec 03) | "Yêu cầu không hợp lệ" | D-07 |
| Unexpected server error, 500 (PA3 gives screen-specific "… lúc này, vui lòng thử lại sau" texts only) | "Hệ thống đang gặp sự cố, vui lòng thử lại sau" | PA3 SCR-01/02 wording pattern |

- **Where the messages live:** `src/api/src/domain/messages.ts`, which marks each assumed string with `D-19`.
- **Follow-up:** the team can replace any of them without changing behaviour.

## D-20 Authentication details not fixed by PA3 — Assumed
| Item | PA3 says | Decision |
|---|---|---|
| Session cookie name | Not named (ADR-003) | `bbh_sid` |
| Session id | An opaque random value of type UUID (§5.2) | `crypto.randomUUID()`, which has 122 random bits |
| Unknown email on login | Not addressed | Run one bcrypt comparison against a fixed dummy hash, so response timing does not reveal which emails are registered. UC-02 A4 already requires the same message for both cases |
| Failure counting for unknown emails | "counted for the account" (UC-02 A4.2) | Only existing accounts have failures counted. `login_attempts` references `users` |
| Serialising concurrent logins | Not addressed | The account row is locked (`FOR UPDATE`) during login, so concurrent failures are counted exactly, as the NFR-04 10th-attempt boundary requires |
| Failures at the same instant | The key of `login_attempts` is (user_id, attempted_at) (§5.2), so two failures with the same timestamp would collapse into one row and be undercounted | While the account row is locked, each failure is stored at max(now, last failure + 1 µs). Every failure is counted, and the stored time differs from the clock by microseconds at most |
| Test accounts | Listed in PA4 Table 2.5-B | Created by `npm run db:seed`, which is refused when `NODE_ENV=production` |
| First Admin in production | Not specified | BR-39 assumes an Admin already exists. Handled in module 13 with an operator CLI |

## D-21 Booking-policy settings API — Assumed
| Item | Docs | Decision |
|---|---|---|
| Units on the API | UC-23 shows N in days and the quota and M in hours. The table and EP-29 store and bound them in minutes | The API carries `quotaMinutes` and `cancellationDeadlineMinutes`, so the EP-29 boundaries (60, 61, 90; −1, 0) are exact. The web form converts hours to minutes |
| Upper bounds | None given | The column type's maximum (SMALLINT 32767), so a large value is a validation error, not a 500 |
| Messages | SCR-13 is only an image | Proposed: "Vui lòng nhập một số", "Khoảng đặt trước phải là số ngày nguyên, ít nhất 1 ngày", "Hạn mức phải từ 60 phút trở lên và là bội số của 30 phút", "Thời hạn hủy phải là số phút nguyên, không âm" |
| Partial update | "changes one or more values and submits" | The form submits all three values, and PUT requires all three |
| Other policy values | Changed only at the owner's request (PA2 §5.3) | Not editable through the API |

## D-22 Court management details — Assumed
| Item | Docs | Decision |
|---|---|---|
| Validation messages | Only the BR-14 refusal text is given | Proposed: "Vui lòng nhập tên sân / vị trí / mặt sân", "… tối đa N ký tự", "Sức chứa phải là số nguyên lớn hơn 0", "Tên sân đã tồn tại", "Giờ không hợp lệ", "Giờ đóng cửa phải sau giờ mở cửa" |
| Opening-hours preview | UC-18 steps 5 – 6 list the affected bookings before the Admin confirms; blueprint §6 had no endpoint for that | Added `GET /admin/courts/:id/opening-hours/impact` (read-only) to the derived contract |
| Deactivation refusal | AC-06.4 asks for the message and a list of bookings; the error body (D-06) has no list | HTTP 409 with code `COURT_HAS_ACTIVE_BOOKINGS`, the AC-06.4 message and `bookings`. No new DomainError subclass: the service returns the refusal and the controller maps it |
| UC-19 step-5 re-check | "checks again … so that a booking created after step 2 is not missed" | Deactivation and booking creation (module 09) both lock the court row `FOR UPDATE`, so they serialise. Module 09 originally planned `FOR SHARE`; see D-16 for why it was changed |
| PATCH semantics | Blueprint `PATCH /admin/courts/:id` | Fields that are not given keep their values; given fields are fully validated |
| Opening-hours grid | Not specified | Any `HH:MM` value is accepted. Booking rules (module 09) still require bookings to lie inside the hours on the 30-minute grid |

## D-23 Pricing and holiday details — Assumed
| Item | Docs | Decision |
|---|---|---|
| Rate bounds | Positive (UC-20) and even (PA3 §8). INTEGER column | 2 ≤ rate ≤ 2 147 483 646, and even |
| Messages | UC-20 A1 and UC-21 A2/A3 give the meaning only | Proposed: "Giá phải là số nguyên dương, chẵn (VND)", "Ngày phải hợp lệ theo định dạng DD/MM/YYYY", "Ngày này đã có trong danh sách" |
| Date format on the API | UC-21 shows DD/MM/YYYY | The API uses ISO `YYYY-MM-DD` (venue dates). The web form shows and accepts DD/MM/YYYY |
| Peak period source | BR-15 says 17:00 – 21:00; `booking_settings.peak_start/peak_end` | Read from `booking_settings` (owner-managed, PA2 §5.3) |
| Price-list update shape | "changes one or more hourly rates" | PUT carries all three rates (the form shows all three) |
| Total price overflow | `total_price_vnd` is INTEGER | Module 09 rejects a booking whose total exceeds the INTEGER range instead of failing with a 500 |

## D-24 Availability grid span and date validation — Assumed
| Item | Docs | Decision |
|---|---|---|
| Grid span | UC-05 says "divides the day into 30-minute slots". AC-04.1 shows Court A (06:00 – 22:00) with 05:00 – 06:00 and 22:00 – 23:00 Closed next to Court B (05:00 – 23:00) | All courts share one span: the earliest opening time to the latest closing time of the active courts, rounded outward to the 30-minute grid. Slots outside a court's own hours, or only partly inside them, are Closed |
| Past slots on today's date | Not distinguished by UC-05 | Shown by occupancy (Available or Booked). The 30-minute lead time is enforced by the booking rules (module 09) and greyed out by the UI (SCR-04 row 2) |
| Invalid date | Not specified | HTTP 400 with field `date`: "Ngày không hợp lệ" (proposed) |

## D-25 Online booking details — Assumed
| Item | Docs | Decision |
|---|---|---|
| Rule order and reporting | UC-08 lists the checks in order; the ACs show one message each | Checked in UC-08 order. The first violated rule is reported |
| Earliest start (UC-08 A5, SCR-05 row 7) | "together with the earliest start" | The AC-05.4 message is returned unchanged, plus `error.details.earliestStart` (local `YYYY-MM-DDTHH:MM`) for the UI |
| Quota hours text | "{r} giờ" | Whole hours are printed as integers. Half hours use the Vietnamese decimal comma, e.g. "1,5 giờ" |
| Pending payment in the quota | BR-07 counts Pending; FR-17 counts it only with F08 | F08 is off (D-09), so only `BOOKED` counts |
| Inactive or unknown court | UC-06 step 2 offers only active courts | 404 "Không tìm thấy dữ liệu yêu cầu" |
| Who may book online | FR-06 "a Player" | Only the PLAYER role. Staff and Admin create walk-in bookings |
| Booking code (SCR-05 row 9 "BK-xxxx") | No column | Derived for display: "BK-" + the first 8 hex digits of the booking UUID, upper-case. Actions use the id |
| Price confirmation | UC-06 step 10 compares with the price shown | `POST /bookings` requires `expectedPriceVnd`. A mismatch → 409 `PRICE_CHANGED` |
| Total above INTEGER | Not addressed | 400 "Tổng tiền vượt quá giới hạn cho phép" (proposed) |

## D-26 My Bookings details — Assumed
| Item | Docs | Decision |
|---|---|---|
| Upcoming vs past (SCR-06 row 3) | "Sắp tới" / "Đã qua"; no rule given | Split by time only: upcoming = end > now, ascending by start; past = end ≤ now, descending. A Cancelled future booking stays in upcoming with its status badge, so the Player sees the result of a cancellation where it happened (SCR-06 mockup "after a cancellation") |
| Cancel-button state | SCR-06 rows 7 and 9 | Each item carries `onlineCancel`: `ALLOWED`, `CONTACT_VENUE` (Booked inside the deadline; show the AC-05.9 text) or `NONE`. It is computed with the policy in effect at the request (BR-13) |
| Not owned vs unknown | AC-03.9 allows 403 or 404 | 404 "Không tìm thấy dữ liệu yêu cầu" for both, also for a malformed id, so a Player cannot tell another Player's booking ids from unknown ones (PA3 C5 #4) |
| Who uses `/me/bookings` | UC-10, UC-11: Player | PLAYER role only; Staff and Admin get 403 and cancel through the front desk (module 11) |
| Concurrent cancel / check-in | UC-11 step 5 "latest booking status" | The booking row is locked `FOR UPDATE` while it is cancelled |

## D-27 Front-desk details — Assumed
| Item | Docs | Decision |
|---|---|---|
| Missing cancellation reason (UC-16 A1, AC-07.11) | "asks the user to select a reason"; no text | 400 field `reason` "Vui lòng chọn lý do hủy" (proposed). Only `CUSTOMER_REQUEST` and `VENUE_PROBLEM` are accepted from Staff/Admin |
| Walk-in validation report | NFR-09 field-level; UC-15 A1 / A3 / A4 | Customer field errors and the first violated time rule are returned together in one 400; the customer errors come first, so a missing consent alone gives the AC-07.6a message |
| Walk-in date in the request | AC-07.6b sends a date to the API | The request carries `date`; any date other than today fails BR-11 |
| Row actions on SCR-08 | Buttons enabled only when allowed (AC-07.10b) | Each schedule row carries `actions.checkIn / noShow / cancel`, computed by the same domain rules as the commands |
| Courts on the schedule | "courts whose status is Active" | Active courts only, ordered by name; a court with no booking is listed empty |
| Success texts | AC-07.2 "Check-in thành công" | Shown by the web screen (module 16); the API returns the updated row |

## D-28 Account administration details — Assumed
| Item | Docs | Decision |
|---|---|---|
| Messages | Only AC-06.14 is quoted | Proposed: "Vui lòng chọn vai trò"; "Cần xác nhận người dùng đã đồng ý với chính sách dữ liệu cá nhân" (UC-22 A5, Admin form); "Bạn còn lịch đặt chưa hoàn thành nên chưa thể yêu cầu xóa tài khoản" (SCR-07 row 6); "Người chơi vẫn còn lịch đặt chưa hoàn thành, không thể xóa tài khoản" (UC-22 A6) |
| Active bookings for FR-04 | "Pending payment, Booked or Checked-in" | Counted by status only, whatever the time, like UC-22 A2.2 |
| Player request when active bookings exist | SCR-07 row 3 "refused according to the account-deletion rule" | Refused at request time too, so the Admin list holds only requests that can be processed; the Admin re-checks on approval (A2.5) |
| Closing the request | UC-22 A2.7 "closes the deletion request" | `deletion_requested_at` is set to null when the account is anonymised; there is no reject operation (blueprint §6) |
| Approve / role change on an unknown, deleted or not-requested account | Not addressed | 404 "Không tìm thấy dữ liệu yêu cầu" |
| Account list | UC-22 step 2 | Accounts not deleted, ordered by email; anonymised accounts have no data to show |
| First Admin | D-20 follow-up | `npm run admin:create` with `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_FULL_NAME`, `ADMIN_PHONE`; refused when an Admin already exists |
| Serialising BR-39 | Not addressed | The role change locks every Admin row `FOR UPDATE` before counting |

## D-29 Web foundation details — Assumed
| Item | Docs | Decision |
|---|---|---|
| Router | Not named (PA3 "React, Vite") | `react-router` (declarative `Routes`), the de facto React router |
| SCR-02 in module 14 | PROGRESS lists SCR-02 in module 15 | Built in module 14: the guards need a real target (zero-stub rule) |
| Money format | BR-36 "VND without decimals"; ACs write "80,000 VND" (English text) | Shown as "80.000 VND": Vietnamese dot grouping, the "VND" code as in the ACs |
| Messages not quoted | SCR-02 rows 2, 3, 8, 9 marked "proposed" | Used as written there. Also proposed: "Không thể kết nối tới máy chủ, vui lòng thử lại sau" (network), "Không tìm thấy trang" (unknown path) |
| Breakpoints | §6.3 row 4: Player mobile 390 / desktop 1440; Staff/Admin collapse below 1024 px | Player bottom navigation below 768 px; Staff/Admin sidebar becomes a menu button below 1024 px |
| Styling | PA3 G7: "standard HTML/CSS/TypeScript"; design tokens in §6.3 row 1. PA1 – PA4 (all parts of the submitted .docx files) name no CSS framework. "Tailwind" appears only in AI chat logs (`docs/ai-usage/`: a draft WBS for PA1 and an AI suggestion in PA2), not in the submitted documents | Plain CSS with custom properties in `src/styles.css`; no UI library. Re-checked on 11/12/2026 at the user's request |
| Session expiry in the SPA | NFR-16, AC-01.8 | Any 401 outside login and `/auth/me` turns the client into a Guest, so guarded screens redirect to SCR-02 |

## D-30 Player screen details — Assumed
| Item | Docs | Decision |
|---|---|---|
| Policy values on the screens | SCR-04 row 2 (window N, lead time), SCR-05 row 5 (current deadline M) need them; only `/admin/settings` existed | Added public `GET /booking-policy` (no-store) with the Player-visible values and the venue clock (`now`, `today`, `currentTime`). Policy values are not personal data. The server keeps enforcing every rule |
| Phone on SCR-07 | Row 2 shows the phone; `/auth/me` had none | `/auth/me` and `/auth/login` return the caller's own `phone` |
| Estimated price for a Guest | SCR-04 row 8 shows "Tạm tính"; the quote API is Player-only (spec 09) and holiday prices are server data | Players see the server quote; a Guest sees "Đăng nhập để xem giá và đặt sân". No client-side price formula |
| Selection carried to SCR-05 | Not specified | URL query `?court=&date=&start=&end=`, so a reload keeps it; SCR-05 asks for a fresh quote |
| Browsing beyond the window | SCR-04 row 2: browsing is not limited, selection is | Dates outside today … today + N are shown with "Ngoài thời gian đặt" and their slots are not selectable |
| Messages | Not quoted in PA2 | Proposed: "Không thể đăng ký lúc này, vui lòng thử lại sau", "Không thể tải danh sách sân lúc này", "Khung giờ đã chọn có ô không trống", "Đăng nhập để xem giá và đặt sân", "Đã hủy đặt sân", "Bạn chưa có lịch đặt nào", "Đã gửi yêu cầu xóa tài khoản. Quản trị viên sẽ xử lý yêu cầu." |

## D-31 Staff screen details — Assumed
| Item | Docs | Decision |
|---|---|---|
| Court status wording | SCR-08 row 2 "Đang sử dụng / Còn trống"; AC-07.1 "Đang sử dụng" / "Trống" | The AC wording "Trống" (acceptance criteria are the tested baseline) |
| Start-time options on SCR-09 | BR-12, AC-07.14 | From max(opening time, now rounded up to :00/:30) to closing − 60 min, using the venue clock of `/booking-policy` |
| Messages | Not quoted | Proposed: "Đã đánh dấu vắng mặt", "Đã hủy đặt sân", "Đã tạo booking tại quầy", "Không có lịch đặt nào trong ngày này", "Không thể tải lịch trong ngày lúc này", "Tại quầy" (walk-in label), and the SCR-09 consent sentence |

## D-32 Admin screen details — Assumed
| Item | Docs | Decision |
|---|---|---|
| SCR-11 – SCR-13 layout | PA3 gives design images only | Built from UC-20 – UC-23 steps and the SCR-10 conventions (tables → cards below 1024 px, confirmation dialogs opening on "Quay lại") |
| Confirmations | UC-18 steps 5 – 6, UC-20 step 5, UC-21 step 7 / A1.2, UC-22 A2.3, UC-23 step 5 | A dialog states the effect (and old → new values for rates and policies) before each save |
| Role names | Not quoted in Vietnamese | "Người chơi", "Nhân viên", "Quản trị viên" |
| Policy units on SCR-13 | D-21: the API is in minutes, the form in hours | Hours with step 0,5 for the quota and the deadline; converted to minutes on save |
| Messages | Not quoted | Proposed: "Đã lưu thông tin sân", "Đã cập nhật giờ mở cửa", "Đã ngừng hoạt động sân", "Đã kích hoạt sân", "Đã cập nhật bảng giá", "Đã thêm ngày lễ", "Đã xóa ngày lễ", "Đã tạo tài khoản", "Đã cập nhật vai trò", "Đã xóa dữ liệu cá nhân của tài khoản", "Không có yêu cầu xóa tài khoản nào", "Đã cập nhật chính sách đặt sân", and the effect texts in spec 17 |

## D-33 Deployment details not fixed by PA3 — Assumed
| Item | Docs | Decision |
|---|---|---|
| Where NGINX runs | PA3 §3.5 node table: "NGINX — Reverse proxy (host)"; web, api and db are containers | NGINX and Certbot are installed on the EC2 host. Inside its container the API listens on `0.0.0.0:3000`. Compose publishes it only as `127.0.0.1:3000`, which keeps PA3's "bound to 127.0.0.1:3000". The web container is published as `127.0.0.1:8080` |
| HTTP `/api` rejection | NFR-05 "rejected"; PA3 §3.1 "without forwarding or redirecting"; no status given | `403`, returned by NGINX itself |
| Deployment trigger | NFR-14 "successful merges to main"; PA3 step 1 runs lint/tests first | `deploy.yml` is a reusable workflow. The `deploy` job of CI calls it after `verify` and `docker-images` pass on a push to `main` (D-34). It does not repeat the checks. `workflow_run` was rejected because it only fires for workflow files on the default branch |
| Delivering the Compose file | PA3 steps 3 – 6 do not say how EC2 gets the current Compose file | The SSM command carries `docker-compose.prod.yml` and `remote-deploy.sh` (base64), so EC2 needs neither repository access nor SSH |
| AWS identifiers | Not in the docs | GitHub repository variables `AWS_REGION`, `AWS_DEPLOY_ROLE_ARN`, `ECR_REGISTRY`, `EC2_INSTANCE_ID`, `APP_URL`; ECR repositories `bbh-api` and `bbh-web`; image tag = commit SHA |
| Production secrets | Blueprint §8: "supplied on EC2 through the environment" | `/opt/bbh/.env`, mode 600, written by the operator; template `deploy/.env.prod.example` |
| Backups | ADR-004: "daily EBS snapshot or nightly pg_dump" | Nightly `pg_dump -Fc` at 02:30 into `/var/backups/bbh`, keeping 7 days (no extra AWS service) |
| Load-test seed (PA4 Table 2.5-C) | "≥ 5,000 seeded booking records placed outside the non-conflicting test slots and the 30 intervals" | All 5,000+ seeded bookings are in the past 100 days (COMPLETED / NO_SHOW / CANCELLED). They therefore never conflict, never count towards a quota and are removable by a fixed `created_at` marker |
| NFR-02 "verify booking results" with a 10-hour quota | 20 VUs × 5 min would exceed BR-06 for every Player | Each iteration books and then cancels its own non-conflicting slot (≥ 2 days ahead, outside the cancellation deadline). The booking is verified as `201` / `BOOKED` and the quota stays free |
| NFR-12 "eligible Players" over 30 intervals | 30 one-hour wins can exceed one Player's 10-hour quota, which would turn a conflict into a quota refusal | The script's `setup` raises the quota to 1,800 minutes through `PUT /admin/settings`, and `teardown` restores it ("resetting test data as needed", NFR-12). Rounds start at fixed wall-clock instants to synchronise the 20 requests |
| k6 installation | PA4 names k6 only | Run through the `grafana/k6` Docker image |

## D-34 Trial environment on DuckDNS, deployed from main — Assumed (requested by the team, 14/12/2026)
| Item | Docs | Decision |
|---|---|---|
| Deploying branch | NFR-14 and PA3 deploy on merges to `main` | Every module branch is merged into `main` through a reviewed pull request, and each merge is deployed to the trial EC2, so the team uses the system at the same commit CI verified. CI runs on pushes and PRs for `main` only; its `deploy` job deploys after the checks pass. There is one instance (ADR-004) |
| Domain | PA3 needs a public HTTPS name and does not choose one | `badminbookinghub.duckdns.org` (free DuckDNS). The EC2 has an Elastic IP. `deploy/duckdns-update.sh` points the name at it at bootstrap and every 5 minutes after. `DUCKDNS_TOKEN` sits in `/opt/bbh/.env` |
| Instance type | PA3 §3.5: t3.medium (2 vCPU, 4 GiB) | The AWS account is on the Free plan, which refuses t3.medium. `c7i-flex.large` has the same 2 vCPU and 4 GiB, is Free Tier eligible, and is used instead |
| AWS resources | PA3 §3.5 names EC2, ECR, SSM, the EBS volume and OIDC | Region `ap-southeast-1`; ECR repositories `bbh-api` and `bbh-web` keep the last 10 images; IAM role `bbh-github-deploy`, trusted only for the GitHub environment `production` of this repository (the repository uses GitHub's immutable OIDC subject `repo:badminbookinghub-team@342774796/BadminBookingHub@1417216217:environment:production`; the classic form is also allowed), which allows deployments only from `main`; instance role `bbh-ec2` (SSM core + ECR read); security group with 80 and 443 only; IMDSv2 required; 30 GiB encrypted gp3 root volume |
| Trial data | `db:seed` is refused in production (module 13) | The trial starts empty except for the first Admin (`create-admin`). Its starting data is then loaded through the Admin API by `npm run trial:config` (D-36, spec 21) |

## D-35 Landing page and look of the application — Assumed (requested by the team, 14/12/2026)
| Item | Docs | Decision |
|---|---|---|
| Start page | PA3: SCR-03 (court catalog) is the guest's first screen; no landing page is specified | `/` is a static landing page (`src/web/index.html`); the application moves to `app.html` and serves every other route, so SCR-03 stays at `/courts` and every screen of specs 14 – 17 is unchanged (spec 20 §1). The SPA's own `/` route (HomeRedirect) is still reached by in-app navigation |
| Facts on the landing page | The SRS gives the rules but not the venue's own data (address, phone, photographs) | Only system facts appear: rates, opening hours, booking window, minimum duration, cancellation deadline and the peak window. They ship as the defaults and are refreshed from the public GET `/courts` and GET `/booking-policy` (spec 20 §2). No address, phone, map or review is shown until the team supplies them |
| Photographs | None supplied | Six licensed Wikimedia Commons photographs as stand-ins: an empty indoor hall, a racket with a shuttlecock, and a shuttlecock close-up. They are credited on `/credits.html` and are to be replaced with the venue's own photographs |
| Design system | PA3 mockups give layouts, not a visual system | `design-taste-frontend` (tasteskill 2.5): place kind, short page. Dealt: palette `cool-white-slate`, type Nunito, nav split, footer visit with a brand-colour band, solid buttons, arc mark, the `picture-develops` moment. The kit is copied as it is into `src/web/public/assets`, outside lint and format |
| Money format | Mockups write "80.000đ" | BR-36 / D-29 "80.000 VND" everywhere, landing page included |

## D-36 Starting configuration of the trial — Assumed (requested by the team, 14/12/2026)
| Item | Docs | Decision |
|---|---|---|
| Courts | PA4 Table 2.5-C baseline | Sân 01, Sân 02 (Thảm PVC), Sân 03 (Gỗ thảm) in Khu A, Active, and "Sân Bảo Trì" (Khu B, Thảm PVC) Inactive. All have capacity 4, hours 05:00 – 23:00 and the BR-16 default rates. The list is `SEED_COURTS`, shared with `db:seed`. The team chose this over courts invented for the trial |
| Accounts | PA4 Table 2.5-B: "all passwords are test values used only in test environments" | The team chose to load all 26 PA4 accounts into the public trial with `abc12345`, `admin@example.com` (Admin) included, so the PA4 test cases can be run there. **Accepted risk:** anyone who knows PA4 can sign in to the trial, also as Admin. The trial therefore holds no real personal data. Before any real use, these accounts are removed or their passwords changed. The operator's own Admin stays |
| Booking policy | PA4 Table 2.5-C default configuration | 14 days, 600 minutes, 360 minutes (`BookingPolicy.DEFAULT`). Only compared, never written |
| Public holidays | PA4: empty by default (test runs add 16/11/2026 themselves) | The solar-calendar holidays of the Labour Code for 2027: 01/01, 30/04, 01/05, 02/09. Tết, the Hùng Kings' day (10/3 lunar) and the extra National Day holiday are announced each year, so the Admin adds them |
| How it is loaded | `db:seed` is refused in production (D-20) | `npm run trial:config` signs in as an existing Admin and calls the Admin API, so every value passes the normal validation. It only adds what is missing. It never changes or removes existing data; a value that differs is reported. `--dry-run` shows the plan without writing |

## D-37 Trial infrastructure as code, switched on and off — Assumed (requested by the team, 15/12/2026)
| Item | Docs | Decision |
|---|---|---|
| Why | PA3 §3.5 names the AWS resources; D-34 created them by hand | The ECR repositories of the trial disappeared on 15/12/2026, so the deploy failed. The resources are now Terraform code in `deploy/terraform/`, so they can be recreated and removed on demand |
| Split | — | Two stacks. `base` (ECR `bbh-api` and `bbh-web`, the GitHub OIDC provider, the roles `bbh-github-deploy` and `bbh-ec2`) costs only image storage and stays. `trial` (security group `bbh-web`, the EC2 instance, the Elastic IP) is billed by the hour; `trial-up.sh` applies it and `trial-down.sh` destroys it |
| Deploy role | D-34: `ssm:SendCommand` on the instance | The instance is replaced on every run, so the role may send commands to any instance tagged `Project=bbh`, and only with `AWS-RunShellScript` |
| Host setup | Spec 18 §5: `ec2-bootstrap.sh` run once by hand | Cloud-init downloads `deploy/` of `main` from the public repository, writes `/opt/bbh/.env`, waits for the Elastic IP, points DuckDNS at it and runs `ec2-bootstrap.sh` |
| Secrets | — | The PostgreSQL password is generated by Terraform. The DuckDNS token is read from `deploy/terraform/trial/secrets.auto.tfvars`. Both state files and that file are git-ignored and stay on the operator's machine. The values also appear in the instance's user data, which only users of the AWS account can read |
| Trial data | D-36 | Destroying `trial` deletes the database with the instance. `trial-up.sh` creates the first Admin with the PA4 Table 2.5-B values (`admin@example.com`, `abc12345`, as D-36 does for every demo account) and runs `trial:config` again |
| Deploy when off | D-34: every push to `main` deploys | `trial-down.sh` removes `EC2_INSTANCE_ID`. The deploy job runs only when that variable is set, so a push to `main` while the trial is off is skipped instead of failing |
| Limits | — | Let's Encrypt issues at most 5 certificates for the same name per week, so the trial can be started about 5 times a week. Apply and destroy are run only when the team asks |

## D-38 The Penpot design replaces the D-35 look — Assumed (requested by the team, 15/12/2026)
| Item | Docs | Decision |
|---|---|---|
| Source of the look | PA3 mockups give layouts only; D-35 used the tasteskill kit | The team's Penpot file "UI/UX" (pages 00 – 07) is the visual reference. The PA3 wireframes still fix what each screen holds (spec 22) |
| Palette and type | — | Sporty and bright: paper, ink, court green for actions, lime only for the selection, clay for peak and sky for weekend. JetBrains Mono throughout, chosen by the team, loaded from Google Fonts like Nunito before it |
| Decoration | — | A 48 px decorative grid behind pages and full-width sections. It carries no meaning and is never the only signal (NFR-08) |
| Photographs | D-35: Wikimedia Commons stand-ins | Unsplash stand-ins under the Unsplash licence, credited on `/credits.html`. Which photographer took which photograph was not recorded while drawing the design, so the page lists the photographers together. The photographs are still to be replaced with the venue's own |
| tasteskill kit | D-35 | Removed from `public/assets`; the landing page has its own stylesheet (`src/landing/landing.css`). Spec 20 S20-5 is retired |
| Landing page when signed in | Not in the docs: the landing page itself is D-35 | Requested by the team on 15/12/2026: a signed-in visitor sees an account chip and a menu of the role's screens instead of "Đăng nhập" / "Đăng ký" (spec 22 §6). The page reads the session with the existing GET `/auth/me`; no endpoint is added |
| Money format | D-35 | Unchanged: BR-36 "80.000 VND" |

## D-39 Screen details taken from the Penpot frames — Assumed (requested by the team, 15/12/2026)
| Item | Docs | Decision |
|---|---|---|
| Peak band on SCR-04 | SCR-04 marks peak slots; the peak period (BR-29) was only in `/admin/settings` | Public GET `/booking-policy` also returns `peakStart` and `peakEnd` ("HH:MM"). They only colour the band; every price still comes from the quote. On a weekday public holiday the band still shows, because the screen does not know the holidays; the quote charges the holiday rate |
| Week on mobile SCR-04 | Penpot 390 frame | Arrows beside the title step a week; the days are one row of seven |
| Court facts | Penpot shows surface and photograph per court | Taken from GET `/courts` (catalog) when present; otherwise only the hours show |
| SCR-04 selection bar | — | One height in every state (96 px, 88 px below 1024 px), requested by the team on 15/12/2026. Below 1024 px a hint or error replaces the court · duration line and holds to two lines |
| Loading and empty states | Penpot page 07 | Skeletons replace "Đang tải…" alone on SCR-04; empty lists show a dashed "--:--" ticket; "Thử lại" sits below the error banner |
| SCR-06 quota card | — | Left out when the tab is empty and no quota is used, as in the Penpot empty frame |
| SCR-08 | — | The row that a check-in, no-show or cancel changed is highlighted until the date changes. "Hôm nay" is a calendar icon with that name |
| SCR-10 | AC-06.4 | A refused deactivation stays in its dialog with the reason and the bookings; the hours dialog previews the impact inline and confirms only after a preview |
| SCR-11 | BR-36 | Rate inputs take and show thousands dots ("120.000"); "120000" is also accepted |
| Penpot inconsistencies | — | Where frames disagree by a few pixels (the deactivate dialog 8 px higher, the 768 logo position), the code follows the frame of the same screen at 1440 |

### D-16 addendum (module 09): exclusion-constraint deadlock
Concurrent INSERTs that overlap under the GiST exclusion constraint can each wait for the other's in-progress tuple. PostgreSQL then reports `40P01 deadlock detected`, which the S09-10 test (20 simultaneous Players) reproduced as HTTP 500 after about 1 s per deadlock. Booking creation therefore locks the court row `FOR UPDATE` after the Player row, always in the order player → court. Creations on one court run one at a time, so the loser sees the committed row and gets `23P01` → `SlotTakenError` (409). The exclusion constraint remains the final guarantee (ADR-001). Walk-in creation (module 11) takes the same court lock.

## D-40 The sign-in and registration form is centred — Assumed (requested by the team, 16/12/2026)
| Item | Docs | Decision |
|---|---|---|
| Vertical position | Penpot frames "Đăng nhập / Đăng ký – 1440" place the form 120 px below the top of the right column | The frame is 1024 px tall, so on a taller window the form was left hanging at the top with a large gap below it. From now on the form is centred down the column; the frame's padding (96 px) is only its smallest gutter, so a short window still scrolls instead of clipping |
| Horizontal position | The frames place the 480 px form 140 px right of the photograph, so it sat left of centre in the 820 px paper column | Requested by the team on 16/12/2026: the form is centred across the column as well, at x = 620 + (820 − 480) ÷ 2 = 790. The 48 px padding is again only the smallest gutter |
| How | — | `.auth-main` is a flex column and the form takes `margin: auto`. Auto margins collapse to zero when there is no free space, so the form is never pushed out of view. The form also takes `width: 100%` under its 480 px cap, because an auto-margined flex item otherwise shrinks to its contents — which made sign-in 257 px wide and registration 480 px, so the two pages did not line up |
| Below 768 px | Penpot 390 frames | Unchanged: the photograph band (sign-in) or the title bar (registration) stays on top and the form follows it |
| Penpot | — | The two 1440 frames (page 04) were redrawn against this behaviour on 16/12/2026; the 390 frames are unchanged because the mobile form is full width |

## D-41 Staff and Admin on the public Player screens — Assumed (requested by the team, 16/12/2026)
| Item | Docs | Decision |
|---|---|---|
| The gap | PA3 §6.2 describes SCR-03 and SCR-04 for a Guest and a Player only; spec 15 keeps both routes public. What a Staff or an Admin sees there was never written | They keep reading both screens — the catalog and the grid answer a customer at the counter — but they never book online: UC-06 is the Player's, and `POST /bookings` and `POST /bookings/quote` stay `PLAYER`-only |
| What was wrong | — | A signed-in Staff or Admin was shown "Đăng nhập để xem giá và đặt sân" and "Tiếp tục" called `navigate('/login')`, which `GuestOnly` bounced to their home screen: a silent dead end that lost the selection |
| SCR-04 for these roles | — | No price and no sign-in prompt. The selection is carried to the front desk instead: for today, "Tạo booking tại quầy" opens SCR-09 with the court, the start and the duration filled in; for another day, "Mở lịch ngày DD/MM" opens SCR-08 on that date (it already takes `?date=`) |
| Why not today | BR-12, UC-15: a walk-in is for today, starting now or later | SCR-09 cannot hold another day, so the note "Quầy chỉ tạo được booking cho hôm nay" says so and the schedule is offered instead |
| A value that no longer fits | — | SCR-09 drops a prefilled court, start or duration that is no longer offered (the start has passed, the court changed) and leaves the field to be picked by hand. The customer's name, phone and consent are always typed in at the counter (BR-33) |
| SCR-03 | — | Unchanged for every role: the cards and "Xem lịch trống" |
| Navigation | Penpot pages 05 and 06 | The Staff and Admin sidebars do not gain catalog or availability items; the frames stay as drawn. These roles reach the screens by link or by URL |

## D-42 Browser icon and share card — Assumed (requested by the team, 16/12/2026)
| Item | Docs | Decision |
|---|---|---|
| The gap | D-35 shipped a favicon and a share image with the look it replaced; D-38 changed the look but not these two files | Both are redrawn from the Penpot design system: the mark is the court icon on the lime tile, exactly the brand mark of the header and the sidebar |
| `favicon.svg` | — | The brand mark at 32 units: lime `#D4F65B` tile, radius 8, the court glyph in ink, stroke 1.75, inset 4 — the same paths as `icon-paths.ts` `court` |
| `favicon.ico` | — | 16, 32 and 48 px. The 16 px bitmap is drawn pixel-aligned and keeps only the court outline, the net and the centre line: the five lines of the full glyph merge into a block at that size. An optical size, not a second mark |
| `apple-touch-icon.png` | — | 180 px, full-bleed lime (iOS masks the corners itself), the glyph at the same proportion |
| `share.jpg` (og:image) | — | 1200 × 630, built from the landing hero: the photograph under the ink gradient and the 48 px grid, the brand on top, "Sân cầu lông đặt online theo giờ" and the facts of the landing page as a lime chip and two outlined chips. It replaces a scaled screenshot of the landing page, which was unreadable at thumbnail size |
| Facts in the image | Spec 20: the landing page refreshes its facts from the API | The share card is a file, so its numbers (80.000 VND, 05:00–23:00, 14 ngày) are fixed at the PA4 baseline. It is redrawn when those change |
| `app.html` | — | The application shell had no description and no Open Graph tags; it now carries the same ones, so a link to any screen previews like the landing page |

## D-43 The landing page is drawn from the Penpot frames, not near them — Assumed (requested by the team, 16/12/2026)
| Item | Docs | Decision |
|---|---|---|
| The gap | Module 22 restyled the landing page with the D-38 tokens but kept the D-35 copy and composition, so it read as "the same look, a different page" beside Penpot page 02 | The two frames "Landing – 1440" and "Landing – 390" are now followed as drawn: the same words, the same blocks, the same measurements. The page is 2111 px tall at 1440 px, as the frame is |
| Hero | D-35: one line "Từ 80.000 VND một giờ…" | The h1 breaks in three lines; the lead drops the price and names the 30-minute step; the main action carries an arrow and the second is a text button |
| Price card | D-35: coloured band chips, "Giá một giờ", amounts with the unit | "Giá theo giờ, VND" over three rows of band + condition and a large grouped amount. The unit is in the title, so `rate-from` is gone from `FactName` with the sentence that held it, and the three figures are amounts alone (spec 20) |
| The unit below 640 px | — | The 390 frame has no card title and puts "VND/giờ" beside each figure. The title is kept in the markup and only hidden from sight there (it still labels the section for `aria-labelledby`), and the per-row unit is hidden above that width. Neither size loses the unit |
| Steps | D-35 copy | The three steps are the frame's: "Chọn ngày và sân", "Chọn giờ bắt đầu và kết thúc", "Xác nhận đặt sân". The heading moves out of the text column into the section, so it can stand above the photograph below 1024 px as the 390 frame draws it |
| The steps photograph | The 1440 frame drew a 600 × 708 portrait with square corners | The team looked at it on the trial on 16/12/2026 and preferred the rounded square the page had before module 24: the band is back on the five-to-seven columns with a 64 px gutter, so the photograph is a 520 px square at the top of its column with the 20 px radius of the earlier page, and the heading and the steps start at x = 648. The earlier page also held a 448 px floor under the photograph; a floor under a square grows the box wider than its column, and between 1024 and 1148 px it covered the heading and the step numbers, so the square shrinks with the column instead. Penpot was changed to match, in all four landing frames — the band is 845 px instead of 900 and the 1440 frames are 2056 px tall |
| Figures and the account line | D-35: three stats and two buttons | The three figures sit under a 2 px rule with the caption below each, and the second button becomes the sentence "Cần tài khoản để đặt sân…" with an outlined "Tạo tài khoản" |
| What the 390 frame leaves out | — | That frame shows no figures and no account line. Both are kept on the small screen: spec 20 requires `min-duration` and `cancel-deadline` on the page, and BR-33 makes the account note worth reading on a phone. The frames are to be extended, not the page cut |
| The steps band when signed in | Spec 22 §6 removed only the "Tạo tài khoản" button | "Landing – Đã đăng nhập – 1440" ends the band at the figures, and a sentence that reads "Cần tài khoản để đặt sân: họ tên, số điện thoại và email" has nothing to say to someone who is already signed in, so the whole line goes. The signed-in band is 753 px and that frame 1964 px tall; the 390 frames never drew the line |
| Gutters | — | The page gutter is 64 px from 1280 px up and 16 px below 640 px, both as drawn. The closing band of the 1440 frame used 58 px and the steps' secondary button ended at 1364 px; both were corrected in Penpot to the 64 px grid |
| Dead rules | §2 zero-stub | `.band*`, `.btn-court` and `.btn-line` had no user left in `index.html` and were removed from `landing.css` |

## D-44 One trunk, short-lived task branches — Assumed (requested by the team, 16/12/2026)
| Item | Docs | Decision |
|---|---|---|
| The gap | PA1 §3.4 and `workflow.md` described a long-lived `dev` integration branch that code merged into before reaching `main`, while the course requires every change to arrive on `main` through a reviewed pull request. Two integration targets meant the reviewed merge and the merge that actually shipped were different events | The team drops `dev` entirely. Every task branches from `main`, lives as long as one issue, and returns to `main` through one pull request with one approval from somebody else. The branch is deleted after the merge; the merge commit keeps its history |
| Branch naming | `workflow.md` §4: `<type>/<issue>-<slug>` | Kept, with the task key of the issue in place of a bare number: `feat/F03-BE-booking-engine`, `docs/project-structure`. One branch serves exactly one issue |
| Merge style | — | `Create a merge commit`, never squash. Squashing collapses each person's commits into one, which erases the per-member contribution history that the Git-usage assessment reads |
| Effect on CI | `ci.yml` triggered on `[main, dev]` | The triggers are `main` only, on both `push` and `pull_request`, so the gate runs once on the branch and once on the trunk |
| Effect on deployment | D-34 deployed the trial from `dev` | The trial and production both release from `main`. `deploy.yml`, `deploy/README.md`, the Terraform trial scripts and `load/README.md` were updated to say so |
| Where the process lives | `workflow.md` at the repository root, in Vietnamese, partly overlapping `CLAUDE.md` | Replaced by `CONTRIBUTING.md`, in English, at the root where contributors and graders look for it. Nothing was dropped: the five rules, the board lifecycle, branch naming, the commit convention, the reviewer checklist, the documentation workflow, the definition of done, the recovery table and the AI-usage rule all moved across, and the quality gate was added to it |
