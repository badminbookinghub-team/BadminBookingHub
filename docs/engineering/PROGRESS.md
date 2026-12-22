# Progress Tracker

This file holds project state outside the chat, so work survives context compaction; CLAUDE.md §4 requires it. Modules are listed in dependency order.

**Per-module workflow:**
1. Branch from `main` once the modules it depends on are merged, named `feat/<F0x-BE|FE>-<name>`, open a pull request, and merge it back into `main` once a teammate has approved it.
2. Write the spec: `docs/engineering/specs/NN-<module>.md`.
3. Write the tests.
4. Write the code.
5. Pass the quality gate: `npm run typecheck && npm run lint && npm test && npm run test:integration`.
6. Mark the module `[x]` here, with notes, and commit.

**Scope** (D-09, D-12): F01 – F07 plus FR-04. F08 – F12 are deferred (see the bottom table).

**Legend:**
- `[ ]` todo
- `[~]` in progress
- `[x]` done
- **AC** = PA2 §5.4 acceptance criteria
- **TC** = PA4 §4 test cases
- **EP** = PA4 §3.1 equivalence partitions
- **DT** = PA4 §3.2 decision tables

---

## Modules

- [x] **00 — Scaffold & tooling** (branches `feat/project-setup`, `feat/ci`)
  - Covers:
    - NFR-13 setup: Vitest coverage config for the service layer
    - NFR-14 setup: CI workflow (lint, typecheck, test, build)
    - ADR-002 repository shape
    - D-01 source copies
  - Deliverables:
    - blueprint, DECISIONS, this file
    - `source/*.md` and the docx converter
    - npm workspaces (`@bbh/api`, `@bbh/web`): strict TS, ESLint + Prettier, Vitest + Supertest + RTL
    - dev Postgres compose, `.env.example`, `.github/workflows/ci.yml`
  - Tests: API `GET /api/v1/health` (Supertest); web smoke render (RTL).
  - Notes: see "Phase 0 results" below. Coverage gate: `npm run test:coverage -w @bbh/api` enforces ≥ 70 % statements on `src/application/**`. It is vacuous until module 02 adds code there.

- [x] **01 — Database schema & migrations** (branch `feat/project-setup`, spec `specs/01-db-schema.md`)
  - Covers: PA3 §5.2 and §5.3.4. BR-03, BR-04 (exclusion constraint), BR-36 (phone CHECK), BR-38 (lower-case email CHECK and unique), D-04, D-16.
  - Deliverables:
    - migration runner
    - `001_initial.sql`: all Must tables, CHECKs, `excl_bookings_no_overlap`, indexes
    - seed for `booking_settings` with the defaults
    - the PA4 Table 2.5-B/C test-data seed is added in modules 04 (accounts) and 06 (courts), because it needs password hashing and the court defaults
  - Tests (integration): every CHECK rejects invalid rows; the exclusion constraint rejects overlap but accepts `[)` adjacency (AC-03.4); CANCELLED and NO_SHOW rows do not block (BR-31).
  - Done: 66 integration tests against PostgreSQL 16 (`tests/integration/schema.test.ts`, `migrate.test.ts`) cover S01-1 – S01-15:
    - all 9 tables, `btree_gist`, `excl_bookings_no_overlap` and the 7 indexes
    - overlap (partial, identical, contained) → `23P01`; `[)` adjacency and a different court are accepted
    - `CANCELLED` / `NO_SHOW` / `COMPLETED` release the slot; `PENDING_PAYMENT` / `CHECKED_IN` block it
    - cross-channel overlap is rejected; every CHECK has a negative case
    - runner: idempotent, concurrency-safe, atomic on failure
  - The CLI `npm run db:migrate -w @bbh/api` was verified against the dev DB, from both src and dist.
  - Gate: format, lint, typecheck, unit (3), integration (66) and build all pass.

- [x] **02 — Domain core** (branch `feat/project-setup`, spec `specs/02-domain-core.md`)
  - Covers:
    - BR-02, BR-25, BR-26, BR-36
    - FR-31 (transition rules)
    - BR-08 – BR-10, BR-29, BR-30 (time guards inside `Booking`)
    - PA3 C1 Booking, C2 TimeRange, OpeningHours, Money, Email, PhoneNumber, BookingPolicy, WalkInCustomer, Cancellation, venue-time helpers, message catalog
    - Moved (spec 02 §1): C3 Court → 06; C4 UserAccount and Session → 04; PriceList and PublicHoliday → 07
    - DomainError and its 7 subclasses
  - AC (unit level): AC-07.2, AC-07.10b, AC-07.13, AC-05.8 – AC-05.10. TC: TC-F07-02, TC-F07-10 (domain part). EP-18, EP-23. DT-2, DT-3.
  - Done: 87 unit tests in `tests/unit/domain/` cover S02-1 – S02-17:
    - EP-18 check-in boundaries (17:44 / 17:45 / 18:25 / 18:26)
    - AC-07.13 no-show at 18:25 / 18:26
    - DT-2 R1 – R4, incl. the AC-06.10 M = 12 h rows
    - AC-07.10b, every terminal status × every operation
    - venue-time conversion, value objects, all 7 DomainErrors
  - Messages: the catalog is in `domain/messages.ts`; assumed strings are in D-19.
  - Gate: format, lint (incl. Dependency Rule), typecheck, unit (89 api + 1 web), integration (66) and build all pass.

- [x] **03 — Platform adapters & HTTP shell** (branch `feat/project-setup`, spec `specs/03-platform.md`)
  - Covers:
    - PgUnitOfWork (AsyncLocalStorage), SystemClock + FixedClock for tests, UuidGenerator, BcryptPasswordHasher (cost from env, ≥ 10)
    - ErrorMapper (domain error → HTTP + Vietnamese message), CSRF guard (D-07)
    - composition root and validated config. The StatusScheduler moves to module 12 (spec 03 §1)
  - Requirements: NFR-06, D-07, D-13, G8.
  - Tests: hash uniqueness and verification (NFR-06); ErrorMapper mapping table; CSRF accept/reject; UoW commit and rollback (integration).
  - Done: 44 new unit tests (`tests/unit/platform/`) and 8 integration tests (`pg-unit-of-work.test.ts`) cover S03-1 – S03-9:
    - bcrypt cost 12, `$2b$`, salt, verify; cost < 10 refused
    - every ErrorMapper row; CSRF Origin/Referer/415/400
    - JSON 404; no leak on 500
    - UoW commit, rollback, nested and concurrent runs; 23P01 → SlotTakenError
    - config validation, incl. refusing `DEPOSIT_ENABLED=true`
  - Smoke test: the built `dist/server.js` serves `/api/v1/health` and rejects a POST without an Origin (403).
  - Gate: format, lint, typecheck, unit (133 api + 1 web), integration (74) and build all pass.

- [x] **04 — Auth & RBAC** (UC-01 – UC-03) (branch `feat/F01-BE-auth`, spec `specs/04-auth.md`)
  - Covers: FR-01, FR-02, FR-03; NFR-04, NFR-06, NFR-09, NFR-16; BR-32, BR-33, BR-36, BR-37, BR-38.
  - AC: AC-01.1 – AC-01.11. TC: TC-F01-01, TC-F01-09. EP-01 – EP-06.
  - Done: domain `UserAccount` (NFR-04 rolling window), `Session` (24 h), password policy (BR-37); `AuthService`; PG user/session repositories; `/auth/register|login|logout|me`; `requireAuth` / `requireRole`; `npm run db:seed` (PA4 Table 2.5-B, refused in production).
  - Tests: 26 unit tests (`tests/unit/accounts/`) and 21 integration tests (`auth.test.ts`) cover S04-1 – S04-15, including TC-F01-09 steps 1 – 7, concurrent failures, a concurrent duplicate registration, 24 h expiry and an immediate role downgrade (AC-06.9).
  - Found by the tests: the PA3 key (user_id, attempted_at) collapsed failures that share a timestamp. Fixed by storing each failure at max(now, last + 1 µs) under the row lock (D-20).
  - Gate: format, lint, typecheck, unit (159 api + 1 web), integration (95), coverage (96 % lines) and build all pass.

- [x] **05 — Settings / booking policies** (UC-23) (branch `feat/F05-BE-booking-policy`, spec `specs/05-settings.md`)
  - Covers: FR-25, BR-13 (new values apply only to later requests).
  - AC: AC-06.10 (configuration part), AC-06.11. EP for policy values (PA4 §3.1).
  - Done: `SettingsService` (reads the row on every request, so BR-13 applies at once), `PgSettingsRepository`, Admin-only GET/PUT `/admin/settings`, EP-29 validation with all fields reported together (D-21).
  - Tests: 16 unit + 4 integration tests (S05-1 – S05-6), covering the EP-29 boundaries, 403/401 for non-Admins, and no change to the owner-managed columns.
  - Still open: the booking outcomes of AC-06.10 and AC-06.11 are verified in modules 09 and 10.
  - Gate: format, lint, typecheck, unit (175 api + 1 web), integration (99), coverage (97 % lines) and build all pass.

- [x] **06 — Courts & catalog** (UC-04, UC-17 – UC-19) (branch `feat/F02-BE-courts`, spec `specs/06-courts.md`)
  - Covers: FR-05, FR-19, FR-20, FR-21; BR-01, BR-13, BR-14.
  - AC: AC-02.1, AC-06.1 – AC-06.5, AC-06.12, AC-06.13. TC: TC-F02-01, TC-F06-03. DT-5.
  - Done:
    - `Court` entity (C3), `CourtService`, PG court repository and booking query
    - public `GET /courts`; Admin create, PATCH, opening hours with an impact preview, activate and deactivate (409 with the blocking bookings)
    - seed courts from PA4 Table 2.5-C
    - the decisions are recorded in D-22
  - Tests: 20 unit + 10 integration tests (S06-1 – S06-10), covering DT-5 R1 – R3, both TC-F06-03 variants, and a booking ending exactly now not blocking.
  - Trial environment live 14/12/2026 (D-34):
    - `https://badminbookinghub.duckdns.org`
    - EC2 `i-028aa6e217a2c0922` (c7i-flex.large, ap-southeast-1), Elastic IP 3.1.189.222
    - The first `main` push deployed through CI → `deploy.yml` (OIDC, ECR, SSM)
    - First Admin created
  - Still open:
    - The catalog's Normal / Peak / Weekend rates (rest of AC-02.1) are added in module 07.
    - Locking the court with `FOR SHARE` when a booking is created (the UC-19 step-5 race) is done in module 09.
  - Gate: format, lint, typecheck, unit (195 api + 1 web), integration (109), coverage (98 % lines) and build all pass.

- [x] **07 — Pricing & public holidays** (UC-07, UC-20, UC-21) (branch `feat/F06-BE-pricing-holidays`, spec `specs/07-pricing.md`)
  - Covers: FR-07, FR-22, FR-23; BR-15 – BR-18; D-05.
  - AC: AC-02.2, AC-03.2, AC-06.6, AC-06.7. TC: TC-F03-02. EP-24 – EP-27. DT-4.
  - Done:
    - domain pricing: band classification (DT-4), 30-minute block pricing (BR-17), rate validation (EP-28, even rates per D-05)
    - `PricingService` with quote, price list and holidays; PG price-list and holiday repositories
    - Admin price-list and holiday endpoints
    - default rates on court creation, in the same transaction; rates in the catalog (rest of AC-02.1)
    - seed rates; the decisions are recorded in D-23
  - Tests: 38 unit + 6 integration tests (S07-1 – S07-8), covering every AC-03.2 / EP-25 total, AC-06.6, AC-06.7, and AC-02.2 + AC-03.6 (the existing booking keeps 120 000).
  - Still open: the Player price preview endpoint (TC-F03-02 over HTTP) is built in module 09 on `PricingService.quote`.
  - Gate: format, lint, typecheck, unit (234 api + 1 web), integration (115), coverage (98.6 % lines) and build all pass.

- [x] **08 — Availability grid** (UC-05, UC-09 read side) (branch `feat/F03-BE-booking-engine`, spec `specs/08-availability.md`)
  - Covers: FR-13, FR-14; NFR-15; BR-31 (released slots show as Available).
  - AC: AC-04.1, AC-04.2. TC: TC-F04-01.
  - Done: `AvailabilityService` (shared 30-minute span, Closed / Booked / Available per UC-05 step 5, D-24), a PG occupancy query with no PII, and public `GET /availability` (no-store, for ADR-005 polling).
  - Tests: 9 unit + 10 integration tests (S08-1 – S08-8), covering TC-F04-01, every booking status (BR-31), the NFR-15 leak check for a Guest and another Player, and off-grid hours.
  - Still open: the end-to-end ≤ 5 s NFR-03 / AC-04.3 measurement is module 19.
  - Gate: format, lint, typecheck, unit (243 api + 1 web), integration (125), coverage (98.8 % lines) and build all pass.

- [x] **09 — Online booking** (UC-06, UC-08, UC-09) (branch `feat/F03-BE-booking-engine`, spec `specs/09-booking.md`)
  - Covers:
    - BookingRulesService + ONLINE rules; quote; createOnline with the quota row lock
    - FR-06, FR-08, FR-09, FR-10, FR-15, FR-16, FR-17
    - BR-01 – BR-07, BR-18, BR-26
    - NFR-12, local concurrency part (D-10)
  - AC: AC-03.1 – AC-03.6, AC-03.10, AC-05.1 – AC-05.7, AC-05.11, AC-05.13, AC-06.3 (new-booking part), AC-06.10 (booking rows).
  - TC: TC-F03-01, TC-F03-03, TC-F03-05, TC-F03-06, TC-F05-01, TC-F05-03, TC-F05-04. EP-11 – EP-16.
  - Done:
    - ONLINE rule set in UC-08 order (D-25), with `earliestStart` details for the lead-time rule
    - `BookingService.quote` (grouped breakdown) and `createOnline`: player lock → court lock → rules → price check (`PRICE_CHANGED`) → insert (23P01 → 409)
    - Player-only `POST /bookings/quote` and `POST /bookings`
  - Tests: 18 unit + 18 integration tests (S09-1 – S09-14), covering:
    - every AC-05.1 row over both endpoints
    - lead-time and window boundaries, quota incl. AC-05.7 (simultaneous requests), AC-06.10 rows
    - overlap, adjacent and Cancelled cases
    - 20 Players × 3 intervals simultaneously → exactly one booking each, with no overlaps in the database
    - price lock (AC-03.6)
  - Found by the tests: the exclusion-check deadlock (40P01) under 20 concurrent inserts. Fixed by locking the court row `FOR UPDATE` on creation (D-16 addendum, D-22 updated).
  - Gate: format, lint, typecheck, unit (261 api + 1 web), integration (143), coverage (98.7 % lines) and build all pass.

- [x] **10 — My Bookings & Player cancellation** (UC-10, UC-11) (branch `feat/F03-BE-booking-engine`, spec `specs/10-my-bookings.md`)
  - Covers: FR-11, FR-12, FR-18; BR-08 – BR-10, BR-28; NFR-15 (ownership → 404).
  - AC: AC-03.7, AC-03.8, AC-03.9, AC-05.8 – AC-05.10, AC-05.12, AC-06.10 (cancel rows), AC-06.11 (listing). TC: TC-F03-08, TC-F03-09. DT-2.
  - Done:
    - `Booking.onlineCancelOption` (DT-2 as `ALLOWED` / `CONTACT_VENUE` / `NONE`, for the SCR-06 button)
    - `BookingQueryService.listMine` (upcoming / past by end time, quota usage) and `getMine`; `BookingService.cancelByPlayer` (booking row `FOR UPDATE`, `PLAYER_ONLINE` record)
    - Player-only `GET /me/bookings`, `GET /me/bookings/:id`, `POST /me/bookings/:id/cancel`; decisions in D-26
  - Tests: 24 unit + 12 integration tests (S10-1 – S10-12), covering DT-2 R1/R3/R4 boundaries, M = 12 h, quota release, A4 statuses, no PII in the list, 404 for another Player's id, and two simultaneous cancels of one booking.
  - Gate: format, lint, typecheck, unit (285 api + 1 web), integration (155), coverage (99.1 % lines) and build all pass.

- [x] **11 — Front desk** (UC-12 – UC-16) (branch `feat/F07-BE-front-desk`, spec `specs/11-front-desk.md`)
  - Covers: FR-26 – FR-30; BR-11, BR-12, BR-28 – BR-31, BR-33; WALK_IN rule set.
  - AC: AC-07.1 – AC-07.9, AC-07.10b, AC-07.11 – AC-07.14. TC: TC-F07-02, TC-F07-04, TC-F07-10, TC-F07-11. EP-18 – EP-23. DT-3.
  - Done:
    - domain: WALK_IN rule set (`walkInToday`, `startNotBeforeNow`), `Booking.staffActions` (DT-3 flags for SCR-08)
    - `BookingQueryService.schedule` (active courts, every status, customer contact, `IN_USE` / `FREE` only for today)
    - `BookingService.quoteWalkIn` / `createWalkIn` (court lock, customer + rule report, price check), `checkIn`, `markNoShow`, `cancelByStaff` (booking row `FOR UPDATE`)
    - Staff/Admin-only `/front-desk/*` endpoints; decisions in D-27
  - Tests: 27 unit + 19 integration tests (S11-1 – S11-12), covering the AC-07.2 check-in table, No-show at 18:25 / 18:26 with slots released and reused by a walk-in, no automatic No-show, AC-07.5 quota unchanged, AC-07.6a/b, AC-07.12/14 messages, Staff and Admin reasons, terminal statuses, and Player 403 with no data.
  - Gate: format, lint, typecheck, unit (312 api + 1 web), integration (174), coverage (99.2 % lines) and build all pass.

- [x] **12 — StatusScheduler / maintenance** (branch `feat/F07-BE-front-desk`, spec `specs/12-status-scheduler.md`)
  - Covers: FR-31 (auto-complete), BR-27, BR-30 (never auto no-show), G10.
  - AC: AC-07.10a, AC-07.4.
  - Done: `BookingMaintenanceService.completeDue` (due Checked-in rows locked `FOR UPDATE`, `Booking.complete`); `StatusScheduler` in `adapters/scheduler/` (catch-up tick at start, `SCHEDULER_INTERVAL_MS`, no overlap, errors logged); started by `server.ts` only and stopped by `Runtime.close()`.
  - Tests: 4 unit + 3 integration tests (S12-1 – S12-4): Completed at exactly 19:00 and not at 18:59, Booked never changed, walk-ins and several due rows in one tick, interval/overlap/error handling with fake timers. Smoke test: the built server ticked every second against the dev database without errors.
  - Gate: format, lint, typecheck, unit (316 api + 1 web), integration (177), coverage (99.2 % lines) and build all pass.

- [x] **13 — Admin user accounts & account deletion** (UC-22, UC-24) (branch `feat/F06-BE-user-accounts`, spec `specs/13-user-admin.md`)
  - Covers: FR-24, FR-03 (immediate role change), FR-04; BR-34, BR-35, BR-37 – BR-39; D-12.
  - AC: AC-06.8, AC-06.9, AC-06.14. TC: TC-F06-07.
  - FR-04 tests are derived from FR-04 / BR-34 / BR-35 / UC-22 A2 (D-12).
  - Done:
    - domain `UserAccount.create` (any role), `changeRole` (BR-39), `requestDeletion` (BR-34), `anonymize` (BR-35)
    - shared `createAccount` validation for UC-01 and UC-22 (register refactored onto it)
    - `UserAdminService`: list, create, changeRole (all Admin rows locked before counting), deletion requests, approveDeletion (re-check under the Player row lock, anonymise, end sessions, close request), requestDeletion, bootstrapAdmin
    - `/admin/users*`, `/admin/deletion-requests*`, `/me/deletion-request`; operator CLI `npm run admin:create` (D-20 follow-up); decisions in D-28
  - Tests: 10 unit + 8 integration tests (S13-1 – S13-10): TC-F06-07 steps 1 – 9, AC-06.9 in an open session, two Admins demoting each other at once, the full deletion flow incl. a booking made after the request, old session → 401, email reusable after deletion.
  - Gate: format, lint, typecheck, unit (326 api + 1 web), integration (185), coverage (99.3 % lines) and build all pass.

- [x] **14 — Web foundation** (branch `feat/F01-FE-auth-shell`, spec `specs/14-web-foundation.md`)
  - Covers: router with role home screens (UC-02 step 8); API client with the CSRF-compatible fetch; session context; Vietnamese strings catalog; DD/MM/YYYY and VND formatting; responsive shell and sidebar; field-level error display.
  - Requirements: NFR-08, NFR-09, NFR-10; BR-36; PA3 §6.1, §6.3.
  - Done:
    - `api/client.ts` (`ApiError`, network errors, 401 → Guest), `api/auth.ts`; `app/session.tsx` (`/auth/me`, login, logout, role homes); `RequireRole`, `GuestOnly`, `HomeRedirect`; route table in `app/AppRoutes.tsx` (`react-router`)
    - `AppLayout` (skip link, Guest/Player top nav → bottom nav below 768 px, Staff/Admin sidebar → menu button below 1024 px), `TextField` / `PasswordField` / `CheckboxField` with `aria-describedby`, `focusFirstInvalid`, `Banner`, `Dialog` (native, Esc, focus return), `StatusBadge`, `usePageTitle`, `usePolling` (ADR-005), formatters, `i18n/vi.ts`, design tokens in `styles.css`
    - **SCR-02 Log in moved here from module 15** (the guards need it; D-29), plus the 403 and 404 pages
  - Tests: 27 web tests (S14-1 – S14-9) with a scripted fetch: client, formatting, guards for all three roles, SCR-02 A2 / A3 / A4 / E1 and success, shell navigation per role, field/dialog accessibility, polling with fake timers.
  - Visual check: the built SPA served by `vite preview` against the real API, screenshots of SCR-02 at 1440 and 390 px; the password toggle was moved inside the field after the first screenshots showed misaligned widths, and the invalid-password outline selector was fixed.
  - Gate: format, lint, typecheck, unit (326 api + 27 web), integration (185) and build all pass.

- [x] **15 — Web Player screens** (branches `feat/F01-FE-auth-shell`, `feat/F03-F04-FE-booking-screens`, `feat/F05-BE-public-policy`, spec `specs/15-web-player.md`)
  - SCR-01 Register, SCR-03 Catalog, SCR-04 Availability (2 s polling, ADR-005), SCR-05 Confirmation, SCR-06 My Bookings, SCR-07 My Account (incl. deletion request). SCR-02 was built in module 14.
  - API additions (D-30): public `GET /booking-policy` (policy values + venue clock) and the caller's `phone` on `/auth/me` and `/auth/login`; 2 integration tests.
  - Done: `api/player.ts`; screens in `screens/auth/RegisterScreen.tsx` and `screens/player/*`; venue clock from the server time; SCR-04 slot grid with keyboard arrows, range selection, live "Khung giờ này không còn trống" announcement, server quote for Players; SCR-05 price-change reconfirmation, rule banner with earliest start, SLOT_TAKEN back to SCR-04; SCR-06 tabs, quota bar, cancel dialog; SCR-07 deletion request and logout.
  - Tests: 16 web tests (S15-1 – S15-8) on a scripted API.
  - Visual check: Playwright (temporary, outside the repo) drove the built SPA against the real API at 1440 and 390 px through catalog → calendar → confirm → success → My Bookings → cancel → account. Fixed after review: calendar rows scrolled separately (now one shared scroll with sticky court names), "Đang chọn" wrapping, catalog summary separator, banner list indent. Test bookings were removed from the dev database afterwards.
  - Gate: format, lint, typecheck, unit (326 api + 43 web), integration (187), coverage (98.7 % lines) and build all pass.

- [x] **16 — Web Staff screens** (branch `feat/F07-FE-staff-screens`, spec `specs/16-web-staff.md`)
  - SCR-08 Daily Schedule (2 s polling), SCR-09 Walk-in Booking. Staff and Admin (the Admin sidebar opens both).
  - Done: `api/staff.ts`; `ScheduleScreen` (court status only for today, table → stacked cards below 1024 px, Check-in / No-show / Cancel enabled from the API `actions`, cancel dialog with a required reason radio group); `WalkInScreen` following UC-15 steps 5 – 12 ("Xem giá" validates customer + rules and shows the summary, then "Tạo booking tại quầy"; price-change reconfirmation; back to SCR-08 with a banner); new `DateField` (DD/MM/YYYY whatever the browser locale, BR-36), `SelectField`, `RadioGroup`; decisions in D-31.
  - Fixed on the way (module 14 code): `usePolling` waited up to 2 s after its loader changed (e.g. a new date) — it now restarts at once; the "Mở menu" button showed on desktop because a later button rule overrode `display: none`.
  - Re-check of the documents at the user's request: PA1 – PA4 name no CSS framework (PA3 G7 "standard HTML/CSS/TypeScript"); "Tailwind" appears only in AI chat logs. Plain CSS kept (D-29).
  - Tests: 11 web tests (S16-1 – S16-8) plus a polling restart test.
  - Visual check: Playwright as staff01 against the real API at 1440 and 390 px (walk-in errors, summary, schedule with rows); the native date input showed MM/DD under an English browser locale, replaced by `DateField`; card cells fixed. Test walk-ins were removed from the dev database.
  - Gate: format, lint, typecheck, unit (326 api + 54 web), integration (187) and build all pass.

- [x] **17 — Web Admin screens** (branches `feat/F06-FE-courts-prices`, `feat/F06-FE-users`, `feat/F06-FE-policies`, spec `specs/17-web-admin.md`)
  - SCR-10 Courts, SCR-11 Prices & Holidays, SCR-12 Users & Deletion Requests, SCR-13 Booking Policies. Admin only.
  - Done: `api/admin.ts`; `screens/admin/*` (`CourtsScreen`, `PricesScreen`, `UsersScreen`, `PoliciesScreen`); new `ConfirmDialog` (opens on "Quay lại", states the effect, old → new values for rates and policies); `Dialog` now takes a unique title id (`useId`) because the admin screens mount several dialogs at once and the fixed `dialog-title` id was duplicated; decisions in D-32.
    - SCR-10: table → cards below 1024 px, add/edit dialog with API field errors, opening-hours impact preview, deactivate refusal with the blocking bookings, activate.
    - SCR-11: per-court price list with confirmation, public holidays (DD/MM/YYYY checked locally, ISO to the API), add/remove with confirmation.
    - SCR-12: accounts tab (create, change role, last-Admin refusal) and deletion-requests tab (irreversible-action confirmation).
    - SCR-13: policies shown in hours, saved in minutes (D-21), current/new comparison.
  - Tests: 8 web tests (S17-1 – S17-8) on a scripted API.
  - Visual check: Playwright (temporary, outside the repo) as admin against the real API at 1440 and 390 px over every screen and dialog. Fixed after review: the closing-time field overflowed the opening-hours dialog at 1440 px, because `.two-columns` used `1fr` columns, which do not shrink below the input's own width. They now use `minmax(0, 1fr)`; the walk-in screen (SCR-09), which shares the class, was re-checked. Only cancelled dialogs and rejected inputs were used; the 6 login sessions were removed from the dev database afterwards.
  - Gate: format, lint, typecheck, unit (326 api + 62 web), integration (187), coverage (98.7 % lines) and build all pass.

- [~] **18 — Deployment & delivery** (branch `feat/deployment`, spec `specs/18-deployment.md`)
  - Status 14/12/2026: the deliverables are written; trial environment from `main` on DuckDNS (D-34).
  - 15/12/2026: the AWS resources are Terraform code in `deploy/terraform/` (`base` kept, `trial` started and stopped by `trial-up.sh` / `trial-down.sh`); the deploy job is skipped while the trial is off (D-37, spec 18 §5a).
  - Verified locally:
    - S18-1, S18-2 and S18-3 (self-signed certificate)
    - S18-4 (actionlint)
    - S18-5 (5,100 rows; a second run adds none)
    - S18-6 NFR-01
    - S18-8 (shellcheck and the gate)
  - Still open:
    - S18-6 NFR-02: the thresholds pass, but `quote 200` fails 97 % of the time (only 1 booking per VU). Not yet investigated
    - S18-7 NFR-12 not yet run
  - Deliverables:
    - Dockerfiles (api, web)
    - `deploy/docker-compose.prod.yml`
    - `deploy/nginx.conf` with the NFR-05 rules: HTTP pages → 301 to HTTPS; HTTP `/api` rejected
    - `.github/workflows/deploy.yml` (ECR + SSM, OIDC)
    - k6 scripts for NFR-01, NFR-02, NFR-12
  - Requirements: NFR-01, NFR-02, NFR-05, NFR-12, NFR-14; ADR-004. These are environment-bound (D-10).

- [x] **20 — Landing page & UI redesign** (branch `feat/ui-redesign`, spec `specs/20-ui-redesign.md`)
  - Requested by the team on 14/12/2026 after the trial went live; decisions in D-35.
  - Part 1 — landing page at `/`:
    - static `index.html` plus `src/landing/*` (facts from GET `/courts` and `/booking-policy`); the SPA moved to `app.html`; `deploy/web-nginx.conf` and the Vite plugin route `/` → landing and everything else → app.
    - Tests: 8 web tests (S20-2 – S20-4).
    - S20-1 checked on the web image (routes, cache headers) and on the Vite dev server.
    - S20-5: `GATE: PASS`. copy-lint 0/0; consistency 0 FAIL at 1440 and 390, 14 WARN kept:
      - the SPA routes are not in the static build;
      - Vietnamese words are one syllable each, so the h1 counts 10 "words";
      - the skip link is in Vietnamese;
      - the hero and the nav share "Đặt sân";
      - the API is not reachable from the checker.
    - check.mjs: no findings at the 5 sizes; perf.mjs PASS.
    - Deployed to the trial from `main`.
  - Part 2 — application restyle (S20-6):
    - `styles.css` tokens moved to the landing palette and Nunito.
    - White header with the arc mark; the brand links back to the landing page.
    - Dark slate sidebar for Staff and Admin.
    - White cards and tables on the pale ground; hatched booked slots; the selection panel on a card.
    - Buttons step on hover and press on click; destructive row actions are outlined (their dialogs keep the solid button).
    - Pill badges with a dot; sign-in and registration on a card.
    - No route, text, field or API call changed.
  - Visual check: temporary Playwright screenshots (outside the repo) of all 15 screens per role at 1440 and 390 against the seeded dev stack. Fixed after review:
    - the header's `backdrop-filter` made it the containing block of the fixed bottom nav at 390 px, so the nav covered the brand. The filter was removed;
    - the slots wrapped 3 per row instead of 4;
    - the price breakdown wrapped its amounts.
  - Gate: format, lint, typecheck, unit (326 api + 70 web), integration (187) and build all pass.
  - Its look is replaced by module 22 (D-38).

- [x] **21 — Trial starting configuration** (branch `feat/trial-config`, spec `specs/21-trial-config.md`)
  - Requested by the team on 14/12/2026; decisions in D-36 (PA4 accounts and courts in the public trial, accepted risk).
  - Done:
    - `src/tools/trial-config/` holds `config.ts` (PA4 2.5-B/C from `seed.ts`, default policy, 4 fixed-date holidays), `plan.ts` (pure, add-only, reports differences), `apply.ts` (Admin API client) and `cli.ts`.
    - `npm run trial:config -w @bbh/api -- [--dry-run]`.
  - Tests:
    - 7 unit tests (S21-1 – S21-4);
    - 5 integration tests against the HTTP API on a free port with PostgreSQL (S21-5, S21-6).
  - Gate: format, lint, typecheck, unit (333 api + 70 web), integration (192) and build all pass.
  - S21-7, 14/12/2026:
    - `--dry-run` on the trial listed 35 steps and 0 differences; the run applied the 35 steps; a second dry run listed 0 steps.
    - Checked on the trial:
      - the catalog lists Sân 01 – 03 at 05:00–23:00 and 80.000 / 120.000 / 120.000;
      - `player1@example.com` signs in;
      - 18:00–19:00 on Thursday 17/12 quotes 120.000 (PEAK) and on Saturday 19/12 120.000 (WEEKEND);
      - the landing page shows "Từ 80.000 VND" and 05:00–23:00.

- [x] **22 — The Penpot design in code** (branch `feat/ui-penpot-redesign`, spec `specs/22-penpot-ui.md`)
  - Requested by the team on 15/12/2026; decisions in D-38.
  - Done:
    - tokens, JetBrains Mono, the 48 px decorative grid and cropped Unsplash photographs, following the Penpot file "UI/UX";
    - `Icon` (paths in `icon-paths.ts`, shared with the landing page) and `AuthFrame`; app shell, catalog, availability, confirmation, My Bookings, sign-in and registration restyled; the landing page has its own `landing.css`;
    - the tasteskill kit and the Wikimedia photographs removed; `/credits.html` lists the Unsplash photographers;
    - the landing page for a signed-in visitor (spec 22 §6): `src/landing/session.ts` reads GET `/auth/me` and shows the account chip and menu.
  - Alignment, after the team's review of the Penpot file:
    - sidebar: the mark and the icons share one column (centre 32 px), every label starts at 56 px, and the current-item pill runs from 8 to 240 px, so "Tài khoản người dùng" no longer touches its edge. Fixed in all 17 sidebars in Penpot and in `styles.css`; the brand link had also taken the nav links' padding;
    - brand name centred on its mark in 26 Penpot logos;
    - landing steps: the heading is centred on its number. On desktop the number sits on the column edge; on mobile it is centred in its disc, and the text starts on the 64 px grid line;
    - landing bar: the actions end on the 64 px margin; on mobile, "Đặt sân" spans the column with "Xem danh sách sân" centred below;
    - admin tables: short cells and row actions stay on one line; "Đổi vai trò" and "Duyệt" use the row-action size.
  - New Penpot frames: "Landing – Đã đăng nhập – 1440" (menu open) and "– 390".
  - Tests: 8 web tests (S22-3 – S22-5).
  - Visual check (S22-1, S22-2): Playwright screenshots of every screen per role at 1440 and 390 against the seeded dev stack, and of the landing page as a guest and signed in; all 4 `<img>` frames use `object-fit: cover`.
  - Gate: format, lint, typecheck, unit (333 api + 78 web), integration (192) and build all pass.
  - Every screen against its Penpot frame (spec 22 §6a, D-39), requested by the team on 15/12/2026:
    - Player: auth, catalog, SCR-04 (peak band from `/booking-policy`, selection bar of one height), SCR-05, SCR-06 (cards, quota, cancel sheet), SCR-07;
    - Staff: SCR-08 (header tools, court cards, fixed table columns, 768 cards, dialogs), SCR-09 (form and lime price card);
    - Admin: SCR-10 – SCR-13 with their dialogs; the sidebar groups the Admin items under "Quản trị";
    - states: 403 / 404 on a half court, empty tickets, skeletons, retry below the banner;
    - Penpot: the landing closing band redrawn in the four landing frames from the coded footer.
  - API: GET `/booking-policy` adds `peakStart` / `peakEnd` (spec 15 §1).
  - Visual check: each screen measured in the browser against its frame (S22-7 – S22-9).
  - Gate: format, lint, typecheck, unit (333 api + 78 web), integration (192) and build pass. The first integration run failed once at file level in `settings.test.ts`; it passed alone and in two full runs after.

- [x] **23 — Team review fixes** (branch `feat/ui-review-fixes`, decisions D-40 – D-42)
  - Requested by the team on 16/12/2026 after reviewing the trial.
  - D-40: SCR-01 and SCR-02 — the form is centred down its column instead of hanging 120 px from the top
    (`.auth-main` is a flex column, the form takes `margin-block: auto`).
  - D-41: SCR-03 and SCR-04 for Staff and Admin — they read both screens but never book online. The
    sign-in prompt and the silent bounce to `/login` are gone; the selection goes to the front desk:
    today → SCR-09 prefilled with `?court=&start=&minutes=`, another day → SCR-08 on that date.
  - D-42: the browser icon and the share card are redrawn from the Penpot brand mark
    (`favicon.svg`, `favicon.ico` 16/32/48, `apple-touch-icon.png`, `share.jpg` 1200 × 630);
    `app.html` gains the description and Open Graph tags it never had.
  - Tests: web S15-10 (both roles on SCR-04) and S16-9 (the walk-in prefill, a stale start dropped).
  - Checked in a browser against the seeded dev stack: Admin 15:00–17:30 today → the walk-in form
    arrives with Sân 01 / 15:00 / 2 giờ 30 phút; Staff on 20/12 → `/front-desk?date=2026-12-20`.
  - Penpot (file "UI/UX"), done in the same pass:
    - page 04: "SCR-02 – Đăng nhập – 1440" and "SCR-01 – Đăng ký – 1440" — the title and the form
      moved down the right column so they are centred (gap 269/268 and 172/171), matching the code;
    - page 05: new frame "SCR-04 – Thanh chọn (Nhân viên, Quản trị) – 1440" with the two bars of
      D-41 (today → SCR-09 prefilled, another day → SCR-08 on that date);
    - page 01: new board "Brand mark & app icon (D-42)" with favicon.svg, the 16 px ICO variant and
      apple-touch-icon, and what share.jpg holds.
  - The 390 frames are unchanged: D-40 only moves the desktop column.

- [x] **24 — The landing page and the auth form against the Penpot frames** (branch `feat/ui-penpot-landing`, decisions D-40 addendum, D-43)
  - Requested by the team on 16/12/2026: the form was still left of centre in its column, and the
    landing page still read as the D-35 page in the new colours.
  - D-40 addendum: `.auth-main > .auth-form` takes `width: 100%` under its 480 px cap and `margin: auto`,
    so sign-in and registration are both 480 px wide and centred at x = 790 in the 820 px column.
    Measured at 1440 × 900: gutters 170 / 170 on both routes.
  - D-43: `index.html` and `landing.css` follow "Landing – 1440" and "Landing – 390" — hero copy and
    three-line h1, the "Giá theo giờ, VND" card, the frame's three steps, the heading above the
    photograph below 1024 px, the figures under a rule, the "Cần tài khoản…" line.
    `rate-from` is gone from `FactName`; `.band*`, `.btn-court` and `.btn-line` are gone from `landing.css`.
  - The steps photograph: the team preferred the rounded square of the earlier page to the 708 px
    portrait of the frame, so the band is back on its five-to-seven columns with a 64 px gutter and
    the photograph is 520 × 520 with a 20 px radius at the top of its column, with the heading and
    the steps from x = 648. All four landing frames in Penpot were changed to match (band 845 px,
    the 1440 frames 2056 px tall). The earlier page's 448 px floor under the photograph is not
    back: under `aspect-ratio: 1` a floor widens the box past its column, and between 1024 and
    1148 px it covered the heading and the step numbers.
  - Measured against the frames with Playwright at 1440 × 900: every block within 2 px
    (hero 0/860, h1 64/251, lead 64/599, card 1010/452/366/344, photo 64/956/520/520, steps h2 648/956,
    closing 0/1705/1440/351) and the page 2056 px tall, as the frame is. Re-measured at 1280, 1152,
    1100 and 1024: the photograph shrinks with its column (453, 405, 386, 357) and clears the text
    column at every width.
    At 390: h1 16/250/358/135, lead 16/438, actions 516 and 580, the dark band 640 px, the card 16/672/358,
    no horizontal overflow on the landing page, `/login` or `/register`.
  - Penpot (file "UI/UX"), in the same pass: page 04 — the two 1440 auth frames moved to x = 790;
    page 02 — the closing band's gutter corrected from 58 to 64 px (its right edge and the footer
    links with it) and the steps' secondary button moved to end at 1376 px.
  - For a signed-in visitor the whole "Cần tài khoản để đặt sân…" line leaves the steps band, not
    only its button, as "Landing – Đã đăng nhập – 1440" draws it. That frame was 845/2056 like the
    guest one and is now 753/1964; its decorative grid was re-cut rather than scaled with the band.
  - Gate: format, lint, typecheck, api unit (333) and web unit (82) all pass. The API integration
    suite was not re-run: nothing outside `src/web` and the docs changed, and CI runs it on the push.

- [ ] **19 — End-to-end suite**
  - Playwright on Chromium, Firefox and WebKit; viewports 320, 390, 1440 and 1920; axe-core.
  - All 20 PA4 test cases as E2E flows; NFR-03 observer test (30 changes, ≤ 5 s).
  - Requirements: NFR-03, NFR-07, NFR-08, NFR-09, NFR-10.
  - Done so far (#211, PA5 §3.5): `e2e/uc.spec.ts` automates UC-02 (login; lock after 10 failures) and
    UC-06 (booking; slot taken by another Player) on the three browsers: 12 of 12 pass, 22/12/2026.
    Each test starts its own server and database with the clock set to 02/11/2026 10:00.
    Run it with `npm run test:e2e`; it is not part of CI yet.

---

## Requirement → module map (every PA2 ID)

### Functional requirements
| FR | Module | FR | Module | FR | Module |
|---|---|---|---|---|---|
| FR-01 | 04, 15 | FR-15 | 09, 11 | FR-29 | 11, 16 |
| FR-02 | 04, 15 | FR-16 | 09 | FR-30 | 11, 16 |
| FR-03 | 04, 13 | FR-17 | 09 | FR-31 | 02, 12 |
| FR-04 | 13, 15, 17 | FR-18 | 10 | FR-32 | Deferred (F08) |
| FR-05 | 06, 15 | FR-19 | 06, 17 | FR-33 | Deferred (F08) |
| FR-06 | 09, 15 | FR-20 | 06, 17 | FR-34 | Deferred (F08) |
| FR-07 | 07 | FR-21 | 06, 17 | FR-35 | Deferred (F08) |
| FR-08 | 09, 15 | FR-22 | 07, 17 | FR-36 | Deferred (F09) |
| FR-09 | 01, 09 | FR-23 | 07, 17 | FR-37 | Deferred (F09) |
| FR-10 | 09 | FR-24 | 13, 17 | FR-38 | Deferred (F10) |
| FR-11 | 10, 15 | FR-25 | 05, 17 | FR-39 | Deferred (F10) |
| FR-12 | 10, 15 | FR-26 | 11, 16 | FR-40 | Deferred (F10) |
| FR-13 | 08, 15 | FR-27 | 11, 16 | FR-41 | Deferred (F11) |
| FR-14 | 08, 15 | FR-28 | 11, 16 | FR-42 | Deferred (F12) |

### Non-functional requirements
| NFR | Module | NFR | Module |
|---|---|---|---|
| NFR-01 | 18 (k6, EC2-bound, D-10) | NFR-09 | 04, 14 – 17, 19 |
| NFR-02 | 18 (k6, EC2-bound, D-10) | NFR-10 | 14 – 17, 19 |
| NFR-03 | 15, 16, 19 | NFR-11 | 19 (usability study protocol only; human study, D-10) |
| NFR-04 | 04 | NFR-12 | 09 (local), 18 (k6 on EC2) |
| NFR-05 | 18 (EC2-bound, D-10) | NFR-13 | 00 (config), every backend module |
| NFR-06 | 03, 04 | NFR-14 | 00 (CI), 18 (deploy) |
| NFR-07 | 19 | NFR-15 | 08, 10 |
| NFR-08 | 14, 19 | NFR-16 | 04 |

### Business rules
| BR | Module | BR | Module | BR | Module |
|---|---|---|---|---|---|
| BR-01 | 06, 09, 11 | BR-14 | 06 | BR-27 | 12 |
| BR-02 | 01, 02, 09, 11 | BR-15 | 07 | BR-28 | 10, 11 |
| BR-03 | 01, 09 | BR-16 | 07 | BR-29 | 02, 11 |
| BR-04 | 01, 09, 11 | BR-17 | 07 | BR-30 | 02, 11, 12 |
| BR-05 | 09 | BR-18 | 09 | BR-31 | 01, 08, 11 |
| BR-06 | 09 | BR-19 | Deferred (F08) | BR-32 | 04 |
| BR-07 | 09 | BR-20 | Deferred (F08) | BR-33 | 04, 11 |
| BR-08 | 02, 10 | BR-21 | Deferred (F08) | BR-34 | 13 |
| BR-09 | 02 (unreachable while F08 is off, D-09) | BR-22 | Deferred (F09) | BR-35 | 13 |
| BR-10 | 02, 10, 11 | BR-23 | Deferred (F09) | BR-36 | 01, 02, 14 |
| BR-11 | 11 | BR-24 | Deferred (F09) | BR-37 | 04, 13 |
| BR-12 | 11 | BR-25 | 02 | BR-38 | 01, 04, 13 |
| BR-13 | 05, 06, 07 | BR-26 | 09, 11 | BR-39 | 13 |

### Use cases
| UC | Module | UC | Module | UC | Module |
|---|---|---|---|---|---|
| UC-01 | 04, 15 | UC-11 | 10, 15 | UC-21 | 07, 17 |
| UC-02 | 04, 15 | UC-12 | 11, 16 | UC-22 | 13, 17 |
| UC-03 | 04, 15 | UC-13 | 11, 16 | UC-23 | 05, 17 |
| UC-04 | 06, 15 | UC-14 | 11, 16 | UC-24 | 13, 15 |
| UC-05 | 08, 15 | UC-15 | 11, 16 | UC-25 | Deferred (F08) |
| UC-06 | 09, 15 | UC-16 | 11, 16 | UC-26 | Deferred (F09) |
| UC-07 | 07, 09 | UC-17 | 06, 17 | UC-27 | Deferred (F09) |
| UC-08 | 09, 11 | UC-18 | 06, 17 | UC-28 | Deferred (F10) |
| UC-09 | 08, 09, 11 | UC-19 | 06, 17 | UC-29 | Deferred (F10) |
| UC-10 | 10, 15 | UC-20 | 07, 17 | UC-30 | Deferred (F10) |

## Deferred (not built in this scope)
| Feature | IDs | Why deferred |
|---|---|---|
| F08 Deposit payment | FR-32 – FR-35, BR-19 – BR-21, UC-25, SCR-14 | User scope decision (D-09). The e-wallet provider has not been chosen (PA3 §2.1); `DEPOSIT_ENABLED=false` |
| F09 History & refund | FR-36, FR-37, BR-22 – BR-24, UC-26, UC-27, SCR-15 | Not fully designed (PA3 §7.5.2); refund depends on F08 |
| F10 Email | FR-38 – FR-40, UC-28 – UC-30 | The email provider has not been chosen; the dispatch points are not designed (PA3 §7.5.2) |
| F11 Revenue report | FR-41 | Not designed (PA3 §7.5.2) |
| F12 Court reviews | FR-42 | Not designed (PA3 §7.5.2) |
| F13 Food & drink | — | Won't (PA1 §2.4) |

## Phase 0 results
- Source copies were generated from the 4 docx files; tables survive the conversion, diagrams do not (D-01).
- Decisions D-01 – D-17 were recorded. D-11 (Node version) is Open.
- Traceability check: a script confirmed that every FR-01 – 42, NFR-01 – 16, BR-01 – 39 and UC-01 – 30 appears in this file.
- Quality gate (10/12/2026, local Node 24, TypeScript 6.0):

  | Check | Result |
  |---|---|
  | `npm run format:check` | ✅ |
  | `npm run lint` | ✅ 0 warnings; the Dependency Rule `no-restricted-imports` was probe-tested |
  | `npm run typecheck` | ✅ api and web |
  | `npm test` | ✅ api 2/2, web 1/1 |
  | `npm run test:integration` | ✅ no tests yet; module 01 adds them |
  | `npm run build` | ✅ api `tsc`, web `vite build` |

- Dev PostgreSQL 16: `docker compose -f docker-compose.dev.yml up -d --wait` starts `db` (port 5432) and `db-test` (port 5433, tmpfs). `CREATE EXTENSION btree_gist` succeeds.
