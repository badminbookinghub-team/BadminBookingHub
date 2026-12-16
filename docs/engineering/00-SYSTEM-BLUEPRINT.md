# 00 — System Blueprint: BadminBookingHub

This is the technical map for implementation work. It sums up the Waterfall deliverables listed below. Where it disagrees with them, the deliverables win, except where an entry in `DECISIONS.md` (`D-xx` in this document) says otherwise.

| Deliverable | Content | Readable copy |
|---|---|---|
| PA1 | Vision, scope F01 – F13, tech stack, plan | `source/PA1.md` |
| PA2 | SRS: FR-01 – 42, NFR-01 – 16, BR-01 – 39, AC-01.x – AC-07.x, UC-01 – 30 | `source/PA2.md` |
| PA3 | Design: architecture, ADR-001 – 005, classes C1 – C8, data design, screens SCR-01 – 15 | `source/PA3.md` |
| PA4 | Test plan: test cases TC-Fxx-yy, EP/BVA, decision tables, test data | `source/PA4.md` |

## 1. Product in one paragraph
A responsive web application for booking badminton courts at **one venue** (PA1 §2, PA3 §2.1 "Scope").
- **Guests** browse the court catalog and the 30-minute availability calendar.
- **Players** register, book courts online and cancel their own bookings. Booking rules apply: opening hours, a 30-minute grid with at least 60 minutes, a 30-minute lead time, a 14-day advance window, a 600-minute quota of upcoming bookings, and a 6-hour online cancellation deadline. The price is computed from Normal, Peak and Weekend 30-minute blocks.
- **Staff** run the front desk: the daily schedule, check-in, no-show, walk-in bookings, and cancelling on a customer's behalf.
- **Admins** do everything Staff can, and also manage courts, opening hours, prices, public holidays, user accounts and roles, and booking policies.
- **Core guarantee:** a court never has two overlapping active bookings, even under concurrent requests (G1).

**Scope of this build** (D-09, D-12):
- F01 – F07 (Must).
- FR-04 / UC-24, account deletion (Should).
- Deferred: F08 deposit, F09 history and refund, F10 email, F11 report, F12 rating.

## 2. Tech stack (PA1 §3.2, PA3 §3, ADR-002/004)
| Layer | Technology | Notes |
|---|---|---|
| Language | TypeScript (strict) on both sides | |
| Front end | React + Vite single-page app | Responsive from 320 to 1920 px. Polls every 2 s on SCR-04 and SCR-08 (ADR-005) |
| Back end | Node.js + Express | Modular monolith using ports and adapters (ADR-002). Node 22 LTS in CI and Docker (D-11) |
| Database | PostgreSQL 16 + `btree_gist` | Partial GiST exclusion constraint for no-overlap (ADR-001) |
| Authentication | Server-side sessions in PostgreSQL, sent as an HttpOnly cookie | bcrypt with cost 12 (ADR-003, NFR-06). CSRF protection per D-07 |
| Scheduling | `StatusScheduler` inside the API process, every 60 s | Auto-completes Checked-in bookings (BR-27) |
| Tests | Vitest, Supertest, React Testing Library, Playwright (Chromium, Firefox, WebKit), axe-core, k6 | PA1 §3.2, PA4 §2.8 |
| Quality | ESLint (flat config, typescript-eslint), Prettier, `tsc --noEmit`, coverage ≥ 70 % on the service layer | NFR-13 |
| Deployment | Docker Compose (web, api, db) behind NGINX + Certbot on EC2 t3.medium | Images in ECR; deploy through SSM; CI/CD on GitHub Actions (NFR-05, NFR-14) |

## 3. Repository layout (D-14)
```
src/
  api/                         @bbh/api — Express API (PA3 §3.1 rings)
    src/
      domain/                  entities, value objects, enums, DomainError hierarchy (no framework imports)
      application/
        accounts/              AuthService, UserAdminService
        courts/                CourtService, PricingService
        availability/          AvailabilityService
        booking/               BookingService, BookingQueryService, BookingMaintenanceService,
                               BookingRulesService + rules/*
        settings/              SettingsService
      ports/                   repository/system ports (BookingRepository, UnitOfWork, Clock, …)
      adapters/
        http/                  controllers, AuthMiddleware, CSRF guard, ErrorMapper, routes
        pg/                    Pg* repositories, PgUnitOfWork (AsyncLocalStorage), migrations runner
        system/                SystemClock, UuidGenerator, BcryptPasswordHasher
        scheduler/             StatusScheduler
      composition-root.ts      sole place that knows concrete adapters
      server.ts                process entry
    migrations/                versioned SQL (NNN_name.sql)
    tests/unit, tests/integration
  web/                         @bbh/web — React SPA
    src/{app,api,i18n,components,screens/{player,staff,admin}}
e2e/                           Playwright (PA4 test cases, NFR-03/07/08)
load/                          k6 scripts (NFR-01/02/12)
deploy/                        nginx.conf, docker-compose.prod.yml, Dockerfiles
docs/engineering/              blueprint, PROGRESS, DECISIONS, specs/, source/, tools/
```
**Dependency rule:** `domain` imports nothing from outside it. `application` imports only `domain` and `ports`. Only `adapters` and the composition root import Express, `pg` and `bcrypt`. A lint rule (`no-restricted-imports`) enforces this.

## 4. Backend modules (PA3 §3.1, §3.4)
| Module | Application services | Inbound interface | Use cases |
|---|---|---|---|
| Accounts & access | AuthService, UserAdminService | AuthController, AdminController (users), PlayerController (deletion request), AuthMiddleware | UC-01–03, UC-22, UC-24 |
| Court management | CourtService, PricingService | AdminController (courts, prices, holidays), PlayerController (catalog) | UC-04, UC-07, UC-17–21 |
| Availability | AvailabilityService | PlayerController (public) | UC-05, UC-09 |
| Booking | BookingService, BookingQueryService, BookingMaintenanceService, BookingRulesService | PlayerController, StatusScheduler | UC-06, UC-08, UC-10, UC-11 |
| Settings | SettingsService | AdminController (policies) | UC-23 |
| Front desk | (no rules of its own; calls BookingService with the `WALK_IN` channel and BookingQueryService) | FrontDeskController | UC-12–16 |

Modules call each other only through application services; no module uses another module's repository port.

**Rule sets** (PA3 C6). Each is a list of BookingRule strategies:
- `ONLINE`: WithinOpeningHours, SlotGrid, LeadTime, AdvanceWindow, BookingQuota.
- `WALK_IN`: WithinOpeningHours, SlotGrid, WalkInSameDay.

**Domain errors** (PA3 §4.2) and how ErrorMapper maps them to HTTP:

| Error | HTTP status |
|---|---|
| RuleViolationError | 400 (includes per-field messages, NFR-09) |
| InvalidTransitionError | 400 (AC-07.10b) |
| InvalidCredentialsError | 401 |
| Missing or expired session | 401 (NFR-16) |
| Role not permitted | 403 (FR-03) |
| NotFoundError | 404, also returned for another Player's booking (AC-03.9) |
| SlotTakenError | 409 |
| PriceChangedError | 409 |
| LoginLockedError | 429 (NFR-04) |

## 5. Key data flows
**Online booking** (UC-06; PA3 §4.4.1, ADR-001):
1. The SPA calls `POST /bookings/quote` with court, start and end. `BookingService.quote` validates the rules (BookingRulesService, ONLINE set), does an early availability check, and gets the price per 30-minute block from PricingService. Nothing is persisted.
2. The Player confirms. The SPA calls `POST /bookings` with the shown price.
3. Inside `UnitOfWork.run()` (one PG transaction):
   1. `users.lockForUpdate(playerId)` serialises the quota check for that Player.
   2. The rules are checked again against the current policy.
   3. The price is recomputed. If it differs from the shown price → `PriceChangedError`.
   4. `Booking.createOnline` creates the booking with status BOOKED (`depositEnabled = false`).
   5. `INSERT`. The exclusion constraint rejects any overlap: `23P01` → `SlotTakenError` → 409.
4. Commit. Other users' calendars show the change on their next 2-second poll (NFR-03).

**Status lifecycle** (BR-25, BR-26, PA3 §4.5). The Booking entity alone decides transitions and their time guards:

| From | To | Condition |
|---|---|---|
| (new online booking) | BOOKED | — |
| (new walk-in booking) | CHECKED_IN | — |
| BOOKED | CHECKED_IN | from start − 15 min to start + 25 min (BR-29) |
| BOOKED | NO_SHOW | now > start + 25 min, marked manually only (BR-30) |
| BOOKED | CANCELLED | before start (BR-10). A Player cancelling online also needs start − now ≥ deadline (BR-08) |
| CHECKED_IN | COMPLETED | at end, done by the scheduler (BR-27) |

All other transitions → `InvalidTransitionError`.

**Session lifecycle** (ADR-003, NFR-04, NFR-16):
- **Login:**
  1. If `locked_until` is later than now → 429.
  2. Verify the bcrypt hash.
  3. On failure, insert a `login_attempts` row. If there are now 10 failures within 15 minutes, set `locked_until = now + 15 min`.
  4. On success, clear the attempts and insert a `sessions` row.
- **Every request:** `AuthMiddleware` loads the session. It must exist, have `ended_at` null and be less than 24 h old. It also loads the user's current role.
- **Logout:** sets `ended_at`.

## 6. REST API contract, derived (D-06)
Base path `/api/v1`. Auth levels:
- **public:** no session needed.
- **P:** Player.
- **S:** Staff or Admin.
- **A:** Admin.

Module specs fix the request and response schemas.

| Method & path | Auth | Purpose | Source | Module |
|---|---|---|---|---|
| GET `/health` | public | Liveness check | infra | 00 |
| POST `/auth/register` | public | Register a Player | UC-01, FR-01 | 04 |
| POST `/auth/login` | public | Log in and set the session cookie | UC-02, NFR-04 | 04 |
| POST `/auth/logout` | any session | End the session | UC-03, NFR-16 | 04 |
| GET `/auth/me` | any session | Current user and role (for the SPA) | UC-02 step 8 | 04 |
| GET `/courts` | public | Catalog of active courts with price lists | UC-04, FR-05 | 06/07 |
| GET `/availability?date=YYYY-MM-DD` | public | 30-min slot grid per active court, no PII | UC-05, FR-13/14, NFR-15 | 08 |
| POST `/bookings/quote` | P | Validate rules and get a price preview | UC-06–09, FR-08 | 09 |
| POST `/bookings` | P | Create an online booking | UC-06, FR-06, FR-09 | 09 |
| GET `/me/bookings` | P | Upcoming and past bookings, plus quota usage | UC-10, FR-11 | 10 |
| GET `/me/bookings/:id` | P | Booking detail (404 if not owned) | UC-10, AC-03.9 | 10 |
| POST `/me/bookings/:id/cancel` | P | Cancel online | UC-11, FR-18 | 10 |
| POST `/me/deletion-request` | P | Request account deletion | UC-24, FR-04 | 13 |
| GET `/front-desk/schedule?date=` | S | Daily schedule and court status | UC-12, FR-26 | 11 |
| POST `/front-desk/bookings/:id/check-in` | S | Check in | UC-13, FR-27 | 11 |
| POST `/front-desk/bookings/:id/no-show` | S | Mark no-show | UC-14, FR-28 | 11 |
| POST `/front-desk/bookings/:id/cancel` | S | Cancel on a customer's behalf, with a reason | UC-16, FR-30 | 11 |
| POST `/front-desk/walk-ins/quote` | S | Walk-in validation and price | UC-15 | 11 |
| POST `/front-desk/walk-ins` | S | Create a walk-in booking (CHECKED_IN) | UC-15, FR-29 | 11 |
| GET / POST `/admin/courts` | A | List all courts / create a court | UC-17, FR-19 | 06 |
| PATCH `/admin/courts/:id` | A | Update court information | UC-17 | 06 |
| PUT `/admin/courts/:id/opening-hours` | A | Configure opening hours | UC-18, FR-20 | 06 |
| GET `/admin/courts/:id/opening-hours/impact?openTime=&closeTime=` | A | Active bookings outside proposed hours (preview, D-22) | UC-18 | 06 |
| POST `/admin/courts/:id/activate` \| `/deactivate` | A | Change court status (deactivate refused while active bookings exist) | UC-19, FR-21 | 06 |
| GET / PUT `/admin/courts/:id/price-list` | A | Normal / Peak / Weekend rates | UC-20, FR-22 | 07 |
| GET / POST `/admin/public-holidays`, DELETE `/admin/public-holidays/:date` | A | Public holidays | UC-21, FR-23 | 07 |
| GET / PUT `/admin/settings` | A | Booking policies | UC-23, FR-25 | 05 |
| GET / POST `/admin/users`, PATCH `/admin/users/:id/role` | A | Accounts and roles (protects the last Admin) | UC-22, FR-24 | 13 |
| GET `/admin/deletion-requests`, POST `/admin/deletion-requests/:userId/approve` | A | List open requests; approve = recheck no active bookings, anonymise, end sessions, close the request (UC-22 A2.5–A2.7). There is no separate reject operation in UC-22, so none is built | UC-22 A2, UC-24, FR-04 | 13 |

## 7. Data model (PA3 §5.2, after BCNF per D-04)
**Tables built:**
- `users`
- `sessions`
- `login_attempts`
- `courts`
- `price_lists`
- `public_holidays`
- `booking_settings` (single row, id 1)
- `bookings`
- `booking_cancellations`

**Deferred:** `deposit_payments` and `deposit_refunds` (F08 and F09), which PA3 marks "not migrated yet".

**Constraints and indexes:** all CHECKs, the exclusion constraint and the indexes of PA3 §5.2 and §5.3.4 are reproduced exactly in migration `001`. The details go in module spec 01.

## 8. Configuration (`.env.example`)
| Variable | Default (dev) | Purpose |
|---|---|---|
| `NODE_ENV` | `development` | |
| `PORT` | `3000` | API port (PA3 §3.5: bound to 127.0.0.1:3000 behind NGINX) |
| `DATABASE_URL` | `postgres://bbh:bbh@localhost:5432/bbh` | Dev database (docker-compose.dev.yml) |
| `TEST_DATABASE_URL` | `postgres://bbh:bbh@localhost:5433/bbh_test` | Integration-test database |
| `APP_ORIGIN` | `http://localhost:5173` | Allowed Origin for the CSRF check (D-07) |
| `SESSION_COOKIE_SECURE` | `false` in dev, `true` in prod | Secure flag on the cookie (ADR-003) |
| `BCRYPT_COST` | `12` | NFR-06 (≥ 10), ADR-003 (12) |
| `TZ` | `Asia/Ho_Chi_Minh` | BR-36 (logic does not rely on it; D-13) |
| `DEPOSIT_ENABLED` | `false` | PA3 G9 deployment flag; F08 is not built, so it must stay false |
| `SCHEDULER_INTERVAL_MS` | `60000` | StatusScheduler tick (PA3 §3.1) |

No secrets are committed. Production values are supplied on EC2 through the environment (ADR-004).

## 9. External integrations
| System | Status |
|---|---|
| E-wallet payment service (F08/F09) | Deferred. PaymentGateway port not bound (D-09) |
| Email delivery service (F10) | Deferred. NotificationSender port not bound (D-09) |
| Let's Encrypt / Certbot | Config in `deploy/` (module 18) |
| AWS ECR / SSM / EC2 | Workflow in `.github/workflows/deploy.yml` (module 18). Running it needs AWS credentials, which are not in scope locally |

## 10. Resolved ambiguities
See `DECISIONS.md`:
- D-01 – D-17 cover document location, authentication, quota, schema shape, the even-rate rule, the API contract, CSRF, the UC list, scope, environment-bound NFRs, Node version, FR-04, time handling, layout, messages, concurrency and the TypeScript pin.
- D-11 (Node version) is **Open**.
