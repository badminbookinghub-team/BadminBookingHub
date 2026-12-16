# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

Nothing yet.

## [1.0.0] — 2026-12-16

First complete release: the whole system described by PA1–PA4 is implemented, tested and
deployed. Twenty-two task branches were merged into `main`, each through its own reviewed pull
request.

### Added

#### Platform and tooling

- npm workspaces monorepo with two packages, `@bbh/api` (Express 5, TypeScript 6) and `@bbh/web`
  (React 19, Vite), under strict TypeScript, ESLint and Prettier (#195)
- Clean Architecture layout — `domain`, `ports`, `application`, `adapters` — with the Dependency
  Rule enforced by ESLint import boundaries, so a violation fails the build rather than a review
  (#195)
- PostgreSQL 16 schema in a single idempotent migration: nine tables, every business CHECK, the
  `btree_gist` exclusion constraint that makes double booking impossible at the database level,
  and seven indexes (#195)
- Domain core: value objects for money, phone number, email and time slot, plus the booking
  status machine (#195)
- GitHub Actions CI running format, lint, typecheck, unit tests, integration tests against a real
  PostgreSQL service and the production build on every pull request (#196)

#### Accounts and access

- Registration, sign-in and sign-out with bcrypt (cost 12), HttpOnly session cookies, a 15-minute
  lock after 10 failed attempts, and `Origin`/`Referer` CSRF checks (#197)
- Role-based authorisation re-read from the database on every request, so a demotion takes effect
  immediately (#197)
- Player profile management and the anonymising account-deletion request that preserves booking
  history (#203)
- Administrator user management: list, filter, change role, lock and unlock (#203, #205)

#### Courts, prices and policies

- Court catalogue with status management, and the rule that a court in maintenance disappears
  from availability without touching bookings already made (#199, #204)
- Price rules by day type and time band, holiday calendar, and the resolver that picks exactly
  one price for any slot (#203, #204)
- Booking policy settings — opening hours, slot length, booking horizon, cancellation window,
  deposit percentage — editable by an administrator and published to the public API, so the
  player screens follow the same rules the server enforces (#202, #206)

#### Booking

- Availability search that composes opening hours, court status, holidays, price rules and
  existing bookings into the grid the player sees, refreshed every two seconds while the screen
  is open (#200)
- Booking creation guarded by a row lock and the exclusion constraint, so two concurrent requests
  for the same slot cannot both succeed (#200)
- Player booking history with cancellation inside the configured window, and the deposit and
  refund amounts computed from the policy in force at the time of booking (#200)
- Front-desk booking on behalf of a walk-in customer, check-in, no-show marking and the daily
  schedule view (#207, #208)
- Scheduler that completes finished bookings and marks unpaid ones as no-show, idempotent under
  restart (#207)

#### Web application

- React 19 single-page application with routing, Vietnamese localisation, shared form and table
  components, and a consistent error surface for every API failure (#198)
- Player screens: availability search, booking confirmation, my bookings (#201)
- Staff screens: front desk, today's schedule, check-in (#208)
- Administrator screens: courts, prices, holidays, users, policies (#204, #205, #206)
- Public landing page with the product's own type scale, photography and sectioning, served as a
  separate entry point from the application bundle

#### Deployment

- Docker images for the API and the web bundle, an NGINX reverse proxy, and a production Compose
  stack (#212)
- Deployment pipeline that builds, pushes to Amazon ECR and releases to EC2 through Systems
  Manager, authenticating with GitHub OIDC so no AWS key is ever stored in the repository (#212)
- Terraform stacks for the base infrastructure and the trial environment, with scripts to bring
  the trial up and down (#212)
- Trial configuration CLI that seeds a demonstrable dataset into a fresh environment (#212)
- k6 load tests for the non-functional requirements on availability search, booking throughput
  and booking concurrency (#212)

#### Documentation

- `README.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, this changelog, issue and
  pull-request templates, `CODEOWNERS` and Dependabot configuration (#215)
- `docs/ARCHITECTURE.md` mapping every directory to its architectural layer, and `docs/README.md`
  indexing the waterfall documents (#215)
- Twenty-one micro-specs under `docs/engineering/specs/`, each with numbered acceptance criteria
  that the tests are derived from

### Fixed

- Two tests went red at random and were tracked as defects before the release. Neither touched
  product code; both described valid behaviour too narrowly (#259, #260)
  - `document.title` was asserted the moment the heading appeared, while `usePageTitle` sets it
    from a `useEffect` that React runs after it commits the DOM. One run in ten was red; after
    wrapping the assertion in `waitFor`, fifteen runs in a row were green
  - the concurrent-demotion test pinned the pair of responses to `[200, 400]`, but the loser of
    the race is turned away at either the last-Admin rule (400) or the role guard, if its own
    demotion commits first (403). Both leave exactly one Admin, which is what BR-39 asks for

### Changed

- The team moved from a long-lived `dev` integration branch to a single-trunk model: short-lived
  task branches merge straight into `main` through a reviewed pull request. CI, the deployment
  workflow and the engineering documents were updated accordingly (D-44).

### Security

- bcrypt cost 12 with a hard floor of 10 enforced at startup (NFR-06)
- Account lock after repeated failed sign-ins (NFR-04)
- CSRF origin checking on every state-changing request (D-07)
- Parameterised queries only; no SQL is assembled by string concatenation

### Dependencies

- `actions/checkout` 4 → 7, `actions/setup-node` 4 → 7 and
  `aws-actions/configure-aws-credentials` 4 → 5; the last one is exercised only by a real
  deployment, so it was merged immediately before one (#254, #255, #256)
- `eslint` 10.16 → 10.17, `jsdom` 31.1 → 31.3, `tsx` 4.23.15 → 4.23.16 (#263)
- Major updates of `typescript` are held back in `dependabot.yml` until `typescript-eslint`
  accepts 7.x, because the group bump made `npm ci` fail with `ERESOLVE` and blocked every other
  development dependency with it (#262)
- `.mailmap` maps each contributor's workstation address and the address GitHub writes on a merge
  commit to one identity, so contribution counts name four people rather than six (#253, #258)

[unreleased]: https://github.com/badminbookinghub-team/BadminBookingHub/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/badminbookinghub-team/BadminBookingHub/releases/tag/v1.0.0
