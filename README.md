<div align="center">

# BadminBookingHub

**Badminton court booking and management — book by the half hour, run the front desk, set the prices.**

[![CI](https://github.com/badminbookinghub-team/BadminBookingHub/actions/workflows/ci.yml/badge.svg)](https://github.com/badminbookinghub-team/BadminBookingHub/actions/workflows/ci.yml)
[![Deploy](https://github.com/badminbookinghub-team/BadminBookingHub/actions/workflows/deploy.yml/badge.svg)](https://github.com/badminbookinghub-team/BadminBookingHub/actions/workflows/deploy.yml)
[![Release](https://img.shields.io/github/v/release/badminbookinghub-team/BadminBookingHub?display_name=tag)](https://github.com/badminbookinghub-team/BadminBookingHub/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%E2%89%A520-5FA04E?logo=node.js&logoColor=white)](https://nodejs.org)
[![PostgreSQL](https://img.shields.io/badge/postgres-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org)

[Live trial](https://badminbookinghub.duckdns.org) · [Documentation](docs/README.md) · [Architecture](docs/ARCHITECTURE.md) · [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md)

</div>

![The BadminBookingHub landing page](docs/assets/landing.jpg)

---

## What it does

A badminton venue sells court time in 30-minute slots. Players want to see what is free before they
travel; the front desk wants to take a walk-in without double-booking the court someone reserved
online an hour ago; the owner wants peak-hour prices and a holiday calendar without editing a
spreadsheet.

BadminBookingHub does all three against one database, where **overlap is impossible by
construction** — a PostgreSQL `btree_gist` exclusion constraint on `[start, end)` rejects the
second of two concurrent bookings, rather than a read-then-write check that both requests could
pass.

![The availability grid: every court, every 30 minutes, peak hours shaded](docs/assets/availability.jpg)

### For players

- See every court's free slots for any day inside the booking horizon, refreshed while the screen
  stays open
- Book a range of 30-minute slots on one court, with the price resolved from the band in force
- Cancel inside the cancellation window, with the refund the policy specifies
- Manage the profile, and request deletion — which anonymises it while booking history survives

### For the front desk

- Book for a walk-in customer by name and phone, with no account required
- Today's schedule across every court, with check-in and no-show in one screen
- Bookings that finish are completed automatically; unpaid ones are marked no-show by the scheduler

### For the owner

- Courts and their status, including maintenance that hides a court without touching bookings
  already made
- Price bands by day type and time window, plus a holiday calendar that overrides the day type
- The booking policy itself — opening hours, slot length, horizon, cancellation window, deposit
  percentage — which the player screens then follow, because they read it from the server
- User management: roles, locks, and the audit of who changed what

## Architecture

![C4 container diagram: browser, web application, API, PostgreSQL](docs/assets/architecture.svg)

A React single-page application talks to an Express API over JSON; the API owns every rule and
PostgreSQL owns the invariants that must hold no matter which request arrives first. The server is
organised as Clean Architecture, and the Dependency Rule is enforced by ESLint rather than by
review:

```
domain  ←  ports  ←  application  ←  adapters
   ↑                                    │
   └────────────── nothing points out ──┘
```

[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) explains each ring, maps every directory to its
layer, and shows the full class overview.

## Tech stack

| Layer | Choice |
|---|---|
| Runtime | Node.js 22 LTS in CI and the Docker images (`engines`: ≥ 20) |
| API | Express 5, TypeScript 6 (strict), `pg`, bcryptjs |
| Web | React 19, Vite, React Router, TypeScript 6 (strict) |
| Database | PostgreSQL 16 with `btree_gist` |
| Tests | Vitest, Supertest, React Testing Library, k6 for load |
| Quality | ESLint (flat config, architecture boundaries), Prettier |
| Delivery | Docker, NGINX, Amazon ECR + EC2, GitHub Actions with OIDC, Terraform |
| Design | Penpot (design system, screens and the diagrams in `docs/assets/`) |

## Quick start

**Prerequisites:** Node.js ≥ 20, npm ≥ 10, Docker (for PostgreSQL).

```bash
git clone https://github.com/badminbookinghub-team/BadminBookingHub.git
cd BadminBookingHub
npm install

# PostgreSQL 16 on 5432 (development) and 5433 (integration tests)
npm run db:up

export DATABASE_URL="postgres://bbh:bbh@127.0.0.1:5432/bbh"
export APP_ORIGIN="http://127.0.0.1:5173"

npm --workspace @bbh/api run db:migrate     # one idempotent migration
npm --workspace @bbh/api run db:seed        # sample courts, prices and test accounts, including an Admin

npm --workspace @bbh/api run dev            # API  → http://127.0.0.1:3000
npm --workspace @bbh/web run dev            # Web  → http://127.0.0.1:5173
```

The two `dev` commands keep running, so start each one in its own terminal, with the variables above
set in the API's terminal. The Vite dev server proxies `/api` to the API, so open only
`http://127.0.0.1:5173`.

**On Windows,** run these commands in a Bash shell such as Git Bash, set
`APP_ORIGIN="http://localhost:5173"` and open `http://localhost:5173`. The web client does not answer
on `127.0.0.1` there, and signing in fails when `APP_ORIGIN` differs from the address in the browser.

**Without the test data,** skip `db:seed`, set `ADMIN_FULL_NAME`, `ADMIN_PHONE`, `ADMIN_EMAIL` and
`ADMIN_PASSWORD`, and run `npm --workspace @bbh/api run admin:create` to create the first Admin. The
command is refused once an Admin exists, so do not run it after `db:seed`.

### Configuration

| Variable | Required | Default | Meaning |
|---|---|---|---|
| `DATABASE_URL` | yes | — | PostgreSQL connection string |
| `APP_ORIGIN` | yes | — | The origin the browser uses; also the CSRF origin check |
| `PORT` | no | `3000` | API port |
| `HOST` | no | `127.0.0.1` | API bind address |
| `BCRYPT_COST` | no | `12` | Refuses to start below 10 (NFR-06) |
| `SESSION_COOKIE_SECURE` | no | true in production | `Secure` flag on the session cookie |
| `SCHEDULER_INTERVAL_MS` | no | `60000` | How often the completion and no-show pass runs |

Never commit a file holding these values. See [SECURITY.md](SECURITY.md).

## Scripts

| Command | What it does |
|---|---|
| `npm run typecheck` | `tsc --noEmit` across both workspaces |
| `npm run lint` | ESLint with `--max-warnings=0`, including the architecture boundaries |
| `npm run format` / `format:check` | Prettier |
| `npm test` | Unit tests: 333 for the API, 82 for the web |
| `npm run test:integration` | 192 tests against a real PostgreSQL |
| `npm run test:e2e` | 4 Playwright system tests on Chromium, Firefox and WebKit; needs `npm run db:up` and, once, `npx playwright install` |
| `npm run build` | Production build of both workspaces |
| `npm run db:up` / `db:down` | Start or stop the development and test databases |
| `npm --workspace @bbh/api run test:coverage` | Coverage, gated at 70 % on `src/application/**` |
| `npm --workspace @bbh/api run trial:config` | Seed a trial environment with a demonstrable dataset |

## Testing

```bash
npm run format:check && npm run lint && npm run typecheck && npm test
npm run db:up && npm run test:integration
```

| Suite | Count | What it proves |
|---|---|---|
| API unit | 333 across 19 files | Every business rule, with no I/O — the domain and application rings in isolation |
| Web unit | 82 across 8 files | Screens render, forms validate, and errors surface |
| Integration | 192 across 15 files | The schema's CHECKs and the exclusion constraint, the repositories, and every endpoint end to end |
| System (Playwright, `e2e/`) | 4 on 3 browsers | UC-02 and UC-06, one main and one exception flow each, through the real web client, API and database |
| Load (k6, `load/`) | 3 scenarios | NFR-01 availability search, NFR-02 booking throughput, NFR-12 booking under concurrency |

Each test is derived from a numbered acceptance criterion in
[`docs/engineering/specs/`](docs/engineering/specs/), so a failing test names the requirement it
breaks.

## Deployment

![Deployment topology on AWS](docs/assets/deployment.svg)

A merge to `main` builds both images, pushes them to Amazon ECR, and releases them to the EC2
instance through AWS Systems Manager. GitHub authenticates to AWS with OIDC, so no AWS key is
stored anywhere in this repository. NGINX terminates TLS from Let's Encrypt and serves the built
web bundle, proxying `/api` to the API container.

Infrastructure is Terraform (`deploy/terraform/`), split into a base stack and a trial stack that
can be brought up and down on demand. Operating instructions are in
[`deploy/README.md`](deploy/README.md).

## Repository layout

```
src/api/      @bbh/api  — domain, ports, application, adapters, migrations, tests
src/web/      @bbh/web  — api client, app shell, components, i18n, screens, landing
deploy/       Dockerfiles, NGINX, production Compose, Terraform, release scripts
load/         k6 scenarios for the non-functional requirements
docs/         the waterfall documents, specs, decisions and diagrams
.github/      CI and deployment workflows, issue and PR templates, CODEOWNERS
```

[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) maps each of these to its architectural layer.

## Documentation

This project is built waterfall-first: no code exists that a document did not ask for.

| Start here | For |
|---|---|
| [`docs/README.md`](docs/README.md) | The index of everything below |
| [`docs/engineering/00-SYSTEM-BLUEPRINT.md`](docs/engineering/00-SYSTEM-BLUEPRINT.md) | The whole system in one document |
| [`docs/engineering/specs/`](docs/engineering/specs/) | Twenty-one micro-specs with numbered acceptance criteria |
| [`docs/engineering/DECISIONS.md`](docs/engineering/DECISIONS.md) | Every judgement call, and why |
| [`docs/engineering/PROGRESS.md`](docs/engineering/PROGRESS.md) | Module-by-module state, with the requirement map |

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) first: it covers branch naming, the commit convention, the
review rules and the quality gate every change must pass. In short — one issue, one branch, one
pull request, one approval from somebody else, and a green gate before merge.

- [Report a bug](.github/ISSUE_TEMPLATE/bug_report.yml)
- [Report a defect found in testing](.github/ISSUE_TEMPLATE/defect.yml)
- [Propose a capability](.github/ISSUE_TEMPLATE/feature_request.yml)
- [Report a vulnerability privately](https://github.com/badminbookinghub-team/BadminBookingHub/security/advisories/new)

By taking part you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).

## Team

| Member | GitHub | Role | Built |
|---|---|---|---|
| Nguyễn Đại Phúc | [@WonDeBuk](https://github.com/WonDeBuk) | Developer | Platform, domain core, authentication, the booking engine, CI and deployment |
| Lê Trọng Hiếu | [@LeTrHieu06](https://github.com/LeTrHieu06) | Project manager | Booking policy, pricing and holidays, user accounts, the web shell |
| Trần Duy Khang | [@Sumonnnnn1144](https://github.com/Sumonnnnn1144) | Designer | Courts, the player booking screens, the courts and prices admin screens, the landing page |
| Huỳnh Mạnh Tú | [@tu-huynhh](https://github.com/tu-huynhh) | Business analyst | The front desk, the staff screens, the policies admin screen, the load tests |
| Phan Phú Trọng | [@trong2108](https://github.com/trong2108) | Tester | Test plan, test cases and the defect log |

## License

[MIT](LICENSE) © 2026 BadminBookingHub team.
