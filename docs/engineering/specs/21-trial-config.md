# Spec 21 — Starting configuration of the trial environment

Requested by the team on 14/12/2026. The trial environment of D-34 started empty: no court, so the
landing page and the court catalog had nothing to show. This module adds an operator command that
gives the trial its starting data: the PA4 baseline, through the Admin API. Decisions are in D-36.

## 1. Sources
- PA4 §2.5, Table 2.5-B: the test accounts (password `abc12345`).
- PA4 §2.5, Table 2.5-C: the courts (3 Active + 1 Inactive, capacity 4, 05:00 – 23:00, default rates) and the default policies.
- Spec 05 (booking policy), spec 06 (courts, opening hours), spec 07 (price lists, public holidays) and spec 13 (accounts).
- D-36: the decision to load these values into the public trial; the fixed-date public holidays.

## 2. The starting configuration (`src/tools/trial-config/config.ts`)

| Part | Content | Source |
|---|---|---|
| Courts | `SEED_COURTS` of `adapters/pg/seed.ts`, capacity 4, opening hours `OpeningHours.DEFAULT`, rates `DEFAULT_RATES`; "Sân Bảo Trì" Inactive | PA4 Table 2.5-C |
| Accounts | `SEED_ACCOUNTS` of `adapters/pg/seed.ts` with `SEED_PASSWORD`; a Player is created with consent | PA4 Table 2.5-B |
| Booking policy | advance window, quota and cancellation deadline of `BookingPolicy.DEFAULT` (14 days, 600 min, 360 min) | PA4 Table 2.5-C |
| Public holidays | 01/01/2027, 30/04/2027, 01/05/2027 and 02/09/2027 | D-36 |

`seed.ts` stays the single list of the PA4 accounts and courts. `db:seed` and this command read the same list.

## 3. Behaviour

**`planTrialConfig(desired, current)`** is a pure function. It returns the steps to take and the
differences to report.
- **Courts:**
  - A court whose name is missing → `create court`.
  - It is followed by `set opening hours` and `set prices` when the values in the create answer differ from the desired ones.
  - If the court should be Inactive, `deactivate` follows.
- **Accounts:** an email that is missing (after trim and lower-case) → `create account`.
- **Public holidays:** a date that is missing → `add holiday`.
- **Values that already exist are never changed or removed:**
  - the fields, hours, rates and status of an existing court;
  - the role of an existing account;
  - the booking policy;
  - any extra court, account or holiday.

  Each value that differs from §2 is reported as a **difference**. The policy is only compared, because it always exists.

**`applyTrialConfig(client, options)`** — signs in as an Admin, then:
1. reads the current state through GET `/admin/courts`, `/admin/courts/:id/price-list`, `/admin/users`, `/admin/public-holidays` and `/admin/settings`;
2. plans;
3. with `dryRun`, prints the steps and the differences and changes nothing;
4. otherwise runs the steps in order through POST `/admin/courts`, PUT `.../opening-hours`, PUT `.../price-list`, POST `.../deactivate`, POST `/admin/users` and POST `/admin/public-holidays`, and stops at the first error. Running the command again continues from the state it reached.

**Client.**
- It uses `fetch` against `BBH_URL`. It sends `Origin: BBH_URL` (CSRF, D-07) and the session cookie from POST `/auth/login`.
- Any answer other than the expected status raises an error. The error names the step and holds the API's code and message.
- A password is never printed.

**CLI.** The command is `npm run trial:config -w @bbh/api -- [--dry-run]`.
- Environment: `BBH_URL` (e.g. `https://badminbookinghub.duckdns.org`), `BBH_ADMIN_EMAIL` and `BBH_ADMIN_PASSWORD` (the trial's existing Admin).
- Output: one line per step and per difference, then a summary.
- A missing variable or a failed step gives exit code 1.

## 4. Acceptance criteria

| ID | Criterion | Source |
|---|---|---|
| S21-1 | On an empty state, the plan creates the 4 courts (then deactivates "Sân Bảo Trì"), the 26 PA4 accounts and the 4 holidays, with no hours or price steps (the defaults already match) | §2, §3 |
| S21-2 | On the state the plan produces, it has no step and no difference | §3 |
| S21-3 | An existing court with other rates or hours, an existing account with another role, and a different policy produce no step but one difference each. Extra courts, accounts and holidays are left alone | §3 |
| S21-4 | A desired court whose hours or rates differ from the defaults gets `set opening hours` and `set prices` after `create court` | §3 |
| S21-5 | Against the real API and PostgreSQL with only one Admin: the command creates everything. "Sân Bảo Trì" is Inactive and missing from the catalog; `player1@example.com` / `abc12345` signs in; a second run makes no request that writes | §3 |
| S21-6 | `dryRun` writes nothing. A refused step stops the run and reports the step and the API's message | §3 |
| S21-7 | Applied to the trial environment: the catalog lists Sân 01 – 03, and the landing page's price card shows 80.000 / 120.000 / 120.000 and the hours 05:00–23:00 (the "Từ 80.000 VND" line it used to show was dropped with D-43) | D-36 |

S21-1 – S21-4 are unit tests (`tests/unit/tools/trial-config.test.ts`). S21-5 and S21-6 are integration
tests (`tests/integration/trial-config.test.ts`), with the app listening on a free local port.
S21-7 is checked after running the command against the trial.
