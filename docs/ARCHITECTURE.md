# Architecture

BadminBookingHub is a two-tier web application — a React single-page application in front of an
Express HTTP API over PostgreSQL — whose server is organised as **Clean Architecture**. This
document explains the rule that shapes it, the four layers, and which directory belongs to which
layer.

The authoritative description lives in [`engineering/00-SYSTEM-BLUEPRINT.md`](engineering/00-SYSTEM-BLUEPRINT.md)
and PA3 §3; this file is the implementer's view of it.

## 1. The Dependency Rule

![Clean Architecture rings and the direction of dependencies](assets/clean-architecture.svg)

> Source code dependencies point **inward only**. Nothing in an inner ring knows the name of
> anything in an outer ring.

Concretely, in this repository:

| Layer | May import | May **not** import |
|---|---|---|
| `domain` | nothing but itself | `application`, `ports`, `adapters`, Express, `pg`, `bcryptjs` |
| `ports` | `domain` | `application`, `adapters`, any infrastructure package |
| `application` | `domain`, `ports` | `adapters`, Express, `pg`, `bcryptjs`, the composition root |
| `adapters` | everything | — |

This is not a convention that review has to police: `eslint.config.mjs` encodes it as
`no-restricted-imports` rules per directory, so a dependency pointing the wrong way fails
`npm run lint` and therefore fails CI.

The payoff is concrete. The booking rules are tested by 333 unit tests that start in
milliseconds and never open a socket, because nothing they touch knows what a database is. The
same rules are then exercised against real PostgreSQL by 192 integration tests, through the
adapters.

## 2. The four layers in this repository

### `src/api/src/domain/` — enterprise rules

Pure TypeScript with no dependency at all. Value objects (`money.ts`, `phone-number.ts`,
`email.ts`, `time-range.ts`), entities (`booking.ts`, `court.ts`, `user-account.ts`,
`walk-in-customer.ts`), and the rules that are true regardless of how the system is delivered
(`booking-rules.ts`, `booking-policy.ts`, `pricing.ts`, `opening-hours.ts`,
`password-policy.ts`). Errors are domain types (`errors.ts`), not HTTP status codes, and user
facing text lives in `messages.ts` so the same message can be rendered by any delivery mechanism.

A function here takes values and returns values. It never reads the clock, never generates an
id, and never performs I/O — those arrive as arguments.

### `src/api/src/ports/` — the interfaces the use cases need

One file per capability the application layer requires from the outside world:
`booking-repository.ts`, `court-repository.ts`, `user-repository.ts`, `session-repository.ts`,
`settings-repository.ts`, `price-list-repository.ts`, `holiday-repository.ts`,
`occupancy-query.ts`, `court-bookings-query.ts`, `unit-of-work.ts`, `clock.ts`,
`id-generator.ts`, `password-hasher.ts`.

These are interfaces only, declared by the inner layer that consumes them — which is what makes
the dependency point inward even though the data flows outward. `clock.ts` and `id-generator.ts`
exist precisely so that "now" and "a new UUID" become injected values and every use case stays
deterministic under test.

### `src/api/src/application/` — use cases

One directory per bounded area, each exposing a service that orchestrates domain objects through
ports:

| Directory | Use cases |
|---|---|
| `accounts/` | registration, sign-in, sign-out, profile, account deletion, administrative user management |
| `availability/` | composing opening hours, court status, holidays, prices and existing bookings into the availability grid |
| `booking/` | creating, querying, cancelling bookings; front-desk booking; the maintenance pass that completes and no-shows |
| `courts/` | court catalogue and status |
| `pricing/` | price rules, holiday calendar, price resolution for a slot |
| `settings/` | the booking policy, read by staff and published publicly |

Coverage on this directory is gated at 70 % statements, because this is where a regression is
most expensive.

### `src/api/src/adapters/` — the outside world

| Directory | Role |
|---|---|
| `http/` | Express controllers, authentication and CSRF middleware, request-body parsing, and `error-mapper.ts`, the single place that turns a domain error into a status code |
| `pg/` | One repository implementation per port, the migration runner, the seeders, and the admin CLI |
| `scheduler/` | `status-scheduler.ts`, the periodic pass that completes finished bookings and marks unpaid ones as no-show |
| `system/` | `system-clock.ts`, `uuid-generator.ts`, `bcrypt-password-hasher.ts` — the real implementations of the three "ambient" ports |

`composition-root.ts` is the only file in the whole server that knows every concrete class. It
wires adapters to ports and hands the result to `app.ts`; `server.ts` only listens. Swapping
PostgreSQL for something else is a change to `pg/` and one file.

### `src/web/` — the client

| Directory | Role |
|---|---|
| `api/` | The typed HTTP client; the only place that knows a URL |
| `app/` | Routing, session context, the application shell |
| `components/` | Shared form, table and feedback components |
| `i18n/` | Vietnamese copy and the date, time and money formatters |
| `screens/auth`, `screens/player`, `screens/staff`, `screens/admin`, `screens/common` | One directory per role, mirroring the use cases |
| `landing/` | The public landing page, built as a separate Vite entry point from the application bundle |

The client never re-implements a business rule. The booking policy it renders — opening hours,
slot length, booking horizon, cancellation window, deposit percentage — is fetched from the
public settings endpoint, so there is exactly one definition of each rule and the server remains
the one that enforces it.

## 3. Directory-to-layer map

```
BadminBookingHub/
├─ src/
│  ├─ api/                         @bbh/api — Express 5, TypeScript 6
│  │  ├─ migrations/               001_initial.sql: 9 tables, CHECKs, exclusion constraint, indexes
│  │  ├─ src/
│  │  │  ├─ domain/                ← innermost ring: entities, value objects, business rules
│  │  │  ├─ ports/                 ← interfaces the use cases require
│  │  │  ├─ application/           ← use cases, one directory per area
│  │  │  ├─ adapters/              ← outermost ring: http, pg, scheduler, system
│  │  │  ├─ tools/trial-config/    operator CLI for seeding a trial environment
│  │  │  ├─ composition-root.ts    the only file that knows every concrete implementation
│  │  │  ├─ app.ts  config.ts  server.ts
│  │  └─ tests/
│  │     ├─ unit/                  333 tests, no I/O, mirror the application directories
│  │     ├─ integration/           192 tests against PostgreSQL 16
│  │     └─ support/               fakes for the ports, shared builders
│  └─ web/                         @bbh/web — React 19, Vite
│     ├─ src/{api,app,components,i18n,screens,landing}/
│     ├─ public/assets/            landing-page photography and kit
│     └─ tests/                    82 tests, React Testing Library
├─ deploy/                         Dockerfiles, NGINX, production Compose, Terraform, release scripts
├─ load/                           k6 scenarios for NFR-01, NFR-02, NFR-12
├─ docs/                           the waterfall documents — see docs/README.md
└─ .github/workflows/              ci.yml (every PR) and deploy.yml (ECR → EC2 over SSM)
```

The test tree mirrors the source tree: a test for `application/booking/booking-service.ts` lives
at `tests/unit/booking/`, and it is a review finding if it does not.

## 4. The data the rules run on

![Entity relationship diagram: nine tables with their keys and relationships](assets/er-diagram.svg)

Nine tables, created by one idempotent migration. Three of its guarantees are worth naming,
because the application code relies on them rather than re-checking:

- `EXCLUDE USING gist (court_id, time_range) WHERE active` — two active bookings cannot overlap on
  one court. `time_range` is `[start, end)`, so a booking that begins exactly when another ends is
  accepted, and `CANCELLED`, `NO_SHOW` and `COMPLETED` rows release the slot.
- `CHECK (expires_at = created_at + 24h)` on `sessions` — a session cannot outlive its window
  because a bug set the wrong date.
- `CHECK (id = 1)` on `booking_settings` — the policy is a singleton; there is no "which row is
  the current policy" question to get wrong.

A booking then moves through the states below, and `booking-rules.ts` is a direct transcription of
this machine, which is why the diagram and the code can be checked against each other:

![Booking status state machine: the states and the transitions allowed between them](assets/booking-lifecycle.svg)

## 5. Runtime shape

![Deployment topology: browser, NGINX, API container, PostgreSQL on EC2](assets/deployment.svg)

One EC2 instance runs a Compose stack: NGINX terminates TLS and serves the built web bundle,
proxying `/api` to the API container, which talks to PostgreSQL 16. Images are built in CI,
pushed to Amazon ECR, and released by a Systems Manager command — GitHub authenticates to AWS
through OIDC, so no long-lived AWS key exists anywhere in this repository. DuckDNS provides the
hostname.

Seen from further out, the system and the people and services around it:

![System context diagram: players, staff, administrators and the external services](assets/system-context.svg)

## 6. Where decisions are recorded

Every point where the documents left room for interpretation is recorded in
[`engineering/DECISIONS.md`](engineering/DECISIONS.md) as `D-nn`, before the code that depends on
it. The ones that shaped this architecture most:

| Decision | Effect |
|---|---|
| ADR-002 | npm workspaces monorepo, API and web in one repository, one quality gate |
| D-04, D-16 | Overlap prevention belongs in the database as a `btree_gist` exclusion constraint on `[start, end)`, not in a read-then-write check |
| D-07 | CSRF is an `Origin`/`Referer` check, since the session is a cookie |
| D-20 | Failed sign-in counting locks the user row, so concurrent attempts cannot both slip past the threshold |
| D-44 | Single-trunk branching: short-lived task branches merge straight into `main` |
