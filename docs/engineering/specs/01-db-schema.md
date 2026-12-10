# Spec 01 — Database schema & migrations

**Sources:** PA3 §5.2 (Data Specification), §5.3.2 (BCNF), §5.3.4 (Indexes), §3.5 (deployment step 5: versioned SQL migrations in Git), ADR-001; PA2 BR-02, BR-03, BR-04, BR-31, BR-35, BR-36, BR-38; DECISIONS D-04, D-09, D-16, D-18.

## 1. Scope
**In scope**
- A versioned SQL migration runner.
- Migration `001_initial.sql`, which creates every Must-have table of PA3 §5.2 with the exact types, defaults, CHECKs, FKs, the exclusion constraint and the §5.3.4 indexes.
- The single default `booking_settings` row.

**Out of scope**
- `deposit_payments` and `deposit_refunds`: PA3 §5.2 marks them "not migrated yet" (F08/F09, D-09).
- The PA4 test accounts and courts (Table 2.5-B/C). Seeding them needs password hashing and the court defaults, so modules 04 and 06 add them.

## 2. Migration runner (D-18)
- Migration files: `src/api/migrations/NNN_<name>.sql`, applied in lexical order.
- Each applied migration is recorded in `schema_migrations(version TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())`.
- Each file runs in its own transaction, together with the insert of its `schema_migrations` row. A failing file rolls back completely and the runner stops with a non-zero exit code.
- Re-running is a no-op: files already applied are skipped.
- `pg_advisory_xact_lock` serialises concurrent runners, for example two containers starting together.
- CLI: `npm run db:migrate -w @bbh/api` uses `DATABASE_URL`.

## 3. Schema (PA3 §5.2, after BCNF per D-04)
Every table below is created exactly as specified in PA3 §5.2:
- `users`
- `sessions`
- `login_attempts`
- `courts`
- `price_lists`
- `public_holidays`
- `booking_settings`
- `bookings`
- `booking_cancellations`

Key points:
- **Extensions:** `btree_gist` (ADR-001). `gen_random_uuid()` is built into PG 13+.
- **`users`:**
  - The email is unique as `uq_users_email_active`.
  - `CHECK (email = lower(btrim(email)))`.
  - The phone regex `^0[0-9]{9}$`.
  - `chk_users_anonymized_pii`: name, phone and email are either all present (`deleted_at` IS NULL) or all NULL (`deleted_at` IS NOT NULL).
- **`sessions`:** there is no `expires_at` column (D-04). `ended_at >= created_at`.
- **`login_attempts`:** PK is `(user_id, attempted_at)`.
- **`courts`:**
  - `name` is unique and non-blank.
  - `close_time > open_time`.
  - Defaults are 05:00–23:00 and `ACTIVE`.
- **`price_lists`:**
  - PK is `(court_id, price_band)`.
  - FK to `courts` with `ON DELETE RESTRICT`.
  - Rate CHECK: `hourly_rate_vnd > 0 AND hourly_rate_vnd % 2 = 0` (D-05).
- **`booking_settings`:**
  - Single row: `CHECK (settings_id = 1)`.
  - All defaults and CHECKs as in §5.2.
  - Migration 001 inserts the default row.
- **`bookings`:**
  - `time_range TSTZRANGE` is the only interval storage (D-04).
  - `chk_bookings_channel_owner`, `chk_bookings_time_grid`, `chk_bookings_hold` and the status/channel CHECKs as in §5.2.
  - `excl_bookings_no_overlap EXCLUDE USING gist (court_id WITH =, time_range WITH &&) WHERE (status IN ('PENDING_PAYMENT','BOOKED','CHECKED_IN'))`.
- **`booking_cancellations`:**
  - PK and FK `booking_id` with `ON DELETE CASCADE`.
  - The reason CHECK.
  - `chk_cancellations_actor`: `cancelled_by` IS NULL ⇔ reason = `DEPOSIT_NOT_PAID`.

**Indexes (§5.3.4)**
- `idx_bookings_day`: GiST on `(time_range)`.
- `idx_bookings_player`: B-tree on `(player_id) INCLUDE (status, time_range) WHERE player_id IS NOT NULL`.
- `idx_bookings_due_complete`: on `(status) WHERE status = 'CHECKED_IN'`.
- `idx_bookings_pending_expiry`: on `(hold_expires_at) WHERE status = 'PENDING_PAYMENT'`.
- `idx_users_role_active`: on `(role) WHERE deleted_at IS NULL`.
- `idx_users_deletion_requests`: on `(deletion_requested_at) WHERE deletion_requested_at IS NOT NULL`.
- `idx_sessions_active_user`: on `(user_id) WHERE ended_at IS NULL`.

**Interpretation of `chk_bookings_time_grid` (BR-02)**
- The bounds are `[)`.
- The start lies on :00 or :30 with zero seconds.
- The duration is at least 60 minutes and a whole multiple of 30 minutes.

Because Asia/Ho_Chi_Minh is a whole-hour offset, minute and second checks give the same answer in UTC. The constraint therefore uses `EXTRACT(... AT TIME ZONE 'UTC')`, so it does not depend on the session `TimeZone`.

## 4. Acceptance criteria (verified by integration tests against PostgreSQL 16)
| ID | Criterion | Source |
|---|---|---|
| S01-1 | Running the migrations on an empty database creates all 9 tables, the `btree_gist` extension, `excl_bookings_no_overlap` and the 7 named indexes | §5.2, §5.3.4 |
| S01-2 | Running the migrations a second time applies nothing and does not fail | §3.5 step 5 |
| S01-3 | `booking_settings` holds exactly one row with the defaults 14 / 600 / 360 / 30 / 60 / 30 / 15 / 25 / 17:00 / 21:00 / 30 / 10. A second row (`settings_id = 2`) is rejected | §5.2, BR-05 – BR-08, BR-15, BR-29 |
| S01-4 | Two overlapping active bookings on the same court are rejected with SQLSTATE `23P01`, both partial (18:00–19:00 vs 18:30–19:30) and identical | BR-03, AC-03.3 |
| S01-5 | Adjacent bookings 18:00–19:00 and 19:00–20:00 on the same court are both accepted | BR-03, AC-03.4 |
| S01-6 | An overlapping interval on a *different* court is accepted | BR-03 |
| S01-7 | A `CANCELLED`, `NO_SHOW` or `COMPLETED` booking does not block a new active booking on the same interval. Changing a booking to `CANCELLED` frees its slot | BR-31, ADR-001 |
| S01-8 | The overlap rule covers both channels: a `WALK_IN` booking overlapping an `ONLINE` one is rejected | BR-04 |
| S01-9 | `chk_bookings_time_grid` rejects a start at :15, a duration of 30 min, a duration of 75 min, and a `(]` bound. It accepts 60 and 90 min starting at :30 | BR-02 |
| S01-10 | `chk_bookings_channel_owner` rejects: an ONLINE booking without `player_id`; an ONLINE booking with `created_by ≠ player_id`; an ONLINE booking with walk-in fields; a WALK_IN booking with `player_id`; a WALK_IN booking missing a walk-in field | §5.2, BR-33 |
| S01-11 | `users` CHECKs reject: a phone not matching `^0[0-9]{9}$`; an email not lower-case or not trimmed; a duplicate email; a deleted account with remaining PII; an active account missing PII. A deleted account with all PII NULL is accepted, and two such accounts do not clash | BR-35, BR-36, BR-38 |
| S01-12 | `price_lists` rejects an odd rate (80,001), 0 and a negative rate | D-05, BR-16 |
| S01-13 | `courts` rejects `close_time <= open_time`, `capacity <= 0`, a blank name and a duplicate name | §5.2 |
| S01-14 | `booking_cancellations` rejects reason `PLAYER_ONLINE` with `cancelled_by` NULL, and `DEPOSIT_NOT_PAID` with a `cancelled_by` | BR-28, §5.2 |
| S01-15 | A failing migration file leaves no partial schema and no `schema_migrations` row for itself | runner contract |

## 5. Test approach
- Integration tests use `TEST_DATABASE_URL`, the `db-test` service in `docker-compose.dev.yml` or the CI service container.
- Each test file starts from a clean database. The helper drops and recreates schema `public`, then runs the real migrations.
- Rows are inserted with raw SQL, so this module tests the database contract on its own. Later modules test the repositories.
