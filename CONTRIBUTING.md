# Contributing to BadminBookingHub

This file is the single source of truth for how work moves through this repository. The
technical constraints that every change must satisfy live in [`CLAUDE.md`](CLAUDE.md); the
waterfall documents that every feature is derived from live in [`docs/`](docs/README.md).

## 1. Five rules that are never bent

1. **No direct pushes to `main`.** Every change — source, documentation, weekly report,
   README — arrives through a pull request. `main` is protected.
2. **No work without a task.** Every change answers a GitHub issue with an owner, a reviewer
   and a due date. If no issue exists, ask the PM to create one first.
3. **No merge without an approval from someone else.** Nobody approves their own PR.
4. **Conventional Commits, always.** See [§5](#5-commit-convention).
5. **No secrets in the repository.** No `.env`, API keys, passwords or connection strings
   containing a password. If one is committed by accident, see [§9](#9-when-something-goes-wrong).

## 2. Getting set up

```bash
git clone https://github.com/badminbookinghub-team/BadminBookingHub.git
cd BadminBookingHub

# Must match your GitHub account, otherwise your commits are not attributed to you
git config user.name  "<your GitHub name>"
git config user.email "<the email registered with GitHub>"

npm install                        # installs both workspaces (@bbh/api, @bbh/web)
npm run db:up                      # PostgreSQL 16 on 5432 (dev) and 5433 (integration tests)
npm --workspace @bbh/api run db:migrate
npm --workspace @bbh/api run db:seed
npm --workspace @bbh/api run dev   # API on http://127.0.0.1:3000
npm --workspace @bbh/web run dev   # Web on http://127.0.0.1:5173, /api proxied to the API
```

Requirements: Node.js ≥ 20, Docker (for PostgreSQL), and `DATABASE_URL` in your shell or in
`src/api/.env` — `postgres://bbh:bbh@127.0.0.1:5432/bbh` locally. `BCRYPT_COST` defaults to 12
and the API refuses to start below 10 (NFR-06).

## 3. The lifecycle of one change

```
Backlog ──► Todo ──► In Progress ──► In Review ──► Done
```

| Column | Meaning | Who moves the card |
|---|---|---|
| Backlog | Known, not yet scheduled | PM |
| Todo | Assigned, has a due date | PM |
| In Progress | Being worked on — at most **2 cards per person** | Owner |
| In Review | A PR is open and waiting | Owner |
| Done | PR merged into `main`, issue closed | Automatic |

**Step 1 — pick up the task.** Read the acceptance criteria on the issue. Anything unclear goes
in a comment on that issue, not in chat. Move the card to *In Progress*.

**Step 2 — branch off the latest `main`.**

```bash
git switch main && git pull origin main
git switch -c feat/F03-BE-booking-engine
```

Branch names are `<type>/<task-key>-<short-slug>`, one branch per task, never two tasks on one
branch:

| Type | Used for | Example |
|---|---|---|
| `feat/` | New capability | `feat/F03-BE-booking-engine` |
| `fix/` | Defect repair | `fix/F03-double-booking` |
| `docs/` | Documentation, PA deliverables, weekly reports | `docs/project-structure` |
| `test/` | Test cases, automation | `test/F09-booking-unit-tests` |
| `refactor/` | Structure only, no behaviour change | `refactor/F09-booking-service` |
| `chore/` / `ci/` | Config, dependencies, pipelines | `feat/ci` |

**Step 3 — write the micro-spec before the code.** Distil the relevant waterfall documents into
`docs/engineering/specs/<NN>-<module>.md` with numbered acceptance criteria. Code that no spec
asks for does not belong in this repository (CLAUDE.md §1–2).

**Step 4 — commit by layer.** Each commit carries one architectural layer together with its own
tests, so every commit type-checks and the history stays bisectable:

```
docs(spec)   → docs/engineering/specs/NN-*.md
feat(domain) → src/api/src/domain/**            + tests/unit/domain/**
feat(ports)  → src/api/src/ports/**
feat(<area>) → src/api/src/application/<area>/** + tests/unit/<area>/**
feat(api)    → src/api/src/adapters/http/**, composition-root.ts
feat(db)     → src/api/src/adapters/pg/**, migrations/**
test(integration) → src/api/tests/integration/**
docs(progress)    → docs/engineering/PROGRESS.md, DECISIONS.md
```

Front-end branches substitute the middle layers with `feat(i18n)` → one commit per screen →
`feat(web): wire the routes` → `test(web)`.

Push at least once per working day. Small, frequent commits; never one end-of-day commit holding
everything.

**Step 5 — open the pull request.** Merge the latest `main` into your branch first, then open the
PR using [the template](.github/PULL_REQUEST_TEMPLATE.md). The title follows Conventional Commits
and the body must contain `Closes #<issue>` — that line is what closes the issue and moves the
card to *Done*. Add the reviewer named on the issue. Move the card to *In Review*.

**Step 6 — review.** The reviewer responds within 24 hours, reads the whole *Files changed* tab,
and leaves **one or two comments that actually improve the code** on specific lines, then
Approve / Request changes / Comment. Reviewer checklist:

- [ ] Every acceptance criterion of the issue is met, and no more than that
- [ ] The Dependency Rule holds: `domain` imports nothing, `application` imports only `domain`
      and `ports`, only `adapters` touch Express, `pg` or the clock
- [ ] Tests cover the new logic, including the boundary cases named in the spec
- [ ] No stubs: no `TODO`, `pass`, `throw new Error('Not implemented')`, no debug `console.log`
- [ ] No secrets and no build output
- [ ] `PROGRESS.md` and, where a judgement call was made, `DECISIONS.md` are updated

The author answers every comment, pushes fixes to the same branch, resolves the conversations
and re-requests review.

**Step 7 — merge.** Only with an approval from somebody else, all conversations resolved, no
conflicts and green CI. The author merges, using **Create a merge commit** — never squash, since
squashing destroys each person's commit history. Delete the branch afterwards.

## 4. Quality gate

All of these must pass locally before a PR is opened, and CI runs the same set:

```bash
npm run format:check   # Prettier
npm run lint           # ESLint, --max-warnings=0, enforces the architecture boundaries
npm run typecheck      # tsc --noEmit in both workspaces
npm test               # 333 API unit tests (19 files) + 82 web tests (8 files)
npm run db:up && npm run test:integration   # 192 integration tests (15 files) against PostgreSQL
```

Coverage on `src/api/src/application/**` must stay at or above 70 %
(`npm --workspace @bbh/api run test:coverage`). Zero regressions: the tests of every earlier
module must still pass (CLAUDE.md §3).

## 5. Commit convention

```
<type>(<optional scope>): <short description, imperative, lower case>

<body: what and why>

Refs #<issue>
```

Types: `feat`, `fix`, `docs`, `test`, `refactor`, `style`, `chore`, `ci`, `perf`. A real example
from this repository's history:

```
feat(booking): reject overlapping slots with an exclusion constraint

The btree_gist exclusion constraint treats the slot as [start, end), so a
booking that starts exactly when another ends is accepted while any real
overlap is rejected by the database itself rather than by a read-then-write
check that two concurrent requests could both pass.

Refs #200
```

Never write `update`, `fix bug`, `final`, `final2`, `aaa`.

## 6. Documentation changes

Documentation travels through branches, PRs and review exactly like source.

| Kind | Location | Example branch |
|---|---|---|
| PA submissions | `pa/PA1` … `pa/PA5` | `docs/pa3-submission` |
| Requirements (SRS, use cases, mockups) | `docs/requirements/` | `docs/srs-fr-list` |
| Design (C4, UML, UI, ADR) | `docs/design/` | `docs/adr-database` |
| Tests (plan, cases, report) | `docs/test/` | `test/booking-test-cases` |
| Weekly reports | `docs/management/weekly/W<nn>/` | `docs/w05-status` |
| AI usage logs | `docs/ai-usage/` | ships with each PA's PR |

Weekly reports must be merged before the weekly deadline — the commit time is the proof of
on-time submission — and past weeks are never edited. Finish your part of a PA two days before
the Moodle deadline so there is room for review.

## 7. Definition of Done

1. Every acceptance criterion on the issue is satisfied.
2. The change is in `main` through an approved PR.
3. Tests ship with it and the full quality gate is green.
4. The issue is closed and the card is in *Done*.
5. If AI was used, the AI usage log records what for and how the output was verified.

## 8. Reporting a defect

Open an issue with the `defect` label using
[the defect form](.github/ISSUE_TEMPLATE/defect.yml) and give it: the affected screen or
endpoint, the exact reproduction steps, expected versus actual result, severity, and the commit
SHA or tag you observed it on. Attach the API response body and the relevant lines of the server
log; a screenshot alone is rarely enough to locate the cause.

## 9. When something goes wrong

| Situation | What to do |
|---|---|
| Committed on local `main` | `git switch -c <type>/<task>`, then `git switch main && git reset --hard origin/main`, push the new branch and open a PR |
| Committed a `.env` or a key | Tell the PM immediately and **rotate the key** — it is compromised. Remove the file and add it to `.gitignore`; deleting it in a later commit is not enough |
| Forgot `Closes #<issue>` | Edit the PR description. If it is already merged, close the issue by hand with a summary comment |
| No review after 24 hours | Remind the reviewer; after 48 hours ask the PM to reassign |
| The task is bigger than it looked | Comment on the issue so the PM can split it or move the due date. Never miss a deadline silently |

Never run `git push origin main` or `git push --force` on a shared branch. On your own branch,
use `git push --force-with-lease` if you must.

## 10. Using AI

AI assistants are allowed, but every use is declared in the AI usage log for that PA: who used
it, which tool, for what, and how the output was checked or corrected. You must be able to
explain everything you commit — anyone may be asked about any part of it. Never paste personal
or confidential data into an AI tool.
