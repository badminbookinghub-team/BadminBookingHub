# Spec 20 — Landing page and UI redesign

Requested by the team on 14/12/2026, after the trial environment went live (D-34): the deployed
system had no landing page, and its screens looked bare beside the PA3 mockups. This module adds a
landing page for guests and restyles the existing screens. The screens, routes, roles, API calls and
business rules of specs 14 – 17 do not change. The PA3 wireframes remain the reference for what each
screen holds; this module changes only how they look. Built with the `design-taste-frontend` skill
(tasteskill 2.5); the decisions it needed are in D-35.

## 1. Routing: landing page and application

| Path | Serves | Where |
|---|---|---|
| `/` | `index.html`: the landing page (static HTML, plus one small script) | `src/web/index.html` (Vite entry `index`) |
| Every other route (`/courts`, `/availability`, `/login`, `/admin/...`, unknown paths) | `app.html`: the single-page application of specs 14 – 17, unchanged | `src/web/app.html` (Vite entry `app`) |
| `/app-assets/*` | Vite's hashed bundles | `Cache-Control: public, max-age=31536000, immutable` |
| `/assets/*` | The skill's kit (CSS, motion and moment scripts) and the landing page's photographs, unhashed | `src/web/public/assets`, `Cache-Control: public, max-age=86400` |
| `/favicon.svg`, `/share.jpg`, `/credits.html` | The icon (the dealt arc mark), the share image and the photograph credits | `src/web/public` |

Production does this in `deploy/web-nginx.conf` (`location = /` → `index.html`; `location /` →
`try_files $uri /app.html`). The Vite dev and preview servers do the same with the `bbh-landing-and-spa`
plugin in `vite.config.ts`. Both HTML files are `no-cache`.

## 2. The landing page (`/`)

- **Kind:** a place (people come to the venue to play). It is the skill's short page (three screens)
  because only six usable stand-in photographs exist; there is no photograph of the venue itself.
- **Screens:**
  1. Hero: an indoor hall photograph, the h1 "Sân cầu lông đặt online, mở 05:00–23:00", one line with the lowest rate and the advance window, and the button "Đặt sân" → `/availability`.
  2. Prices and rules: the three hourly rates (normal, peak, weekend and holiday), the booking rules (advance window, shortest booking, free-cancellation deadline), the opening hours, the peak window (Mon – Fri 17:00 – 21:00, BR-13) and how an account works (UC-01). Its photograph develops in (the dealt `picture-develops` moment).
  3. Closing band: "Đặt sân" again, the opening hours, links to `/courts`, `/login` and `/register`, and the credits line.
- **Facts.** Every number on the page is a fact of the system, marked `data-fact`:

  | `data-fact` | Shipped text (the system defaults) | From |
  |---|---|---|
  | `rate-from` | 80.000 VND | the lowest of all rates of all Active courts |
  | `rate-normal`, `rate-peak`, `rate-weekend` | 80.000 / 120.000 / 120.000 VND | the lowest rate of that band over the Active courts (GET `/courts`) |
  | `hours`, `open-time`, `close-time` | 05:00–23:00 | the earliest opening and the latest closing over the Active courts |
  | `advance-days` | 14 ngày | `advanceWindowDays` (GET `/booking-policy`) |
  | `min-duration` | 1 giờ | `minDurationMinutes` |
  | `cancel-deadline` | 6 giờ | `cancellationDeadlineMinutes` |

  The page ships the defaults (Court.create, PriceList.defaultFor, spec 05 policy defaults). On load,
  `src/landing/refresh.ts` reads the two public endpoints and replaces the shipped text with the
  venue's current values. Each request is applied on its own. A failed request, or a catalog with no
  Active court, leaves its facts as shipped. Money and time use the BR-36 formats (`formatVnd`,
  24-hour time, `formatDuration`).
- **Not on the page:** the venue's address, phone number, map, reviews or claims. The docs give none, and the skill invents none.
- **Photographs:** licensed Wikimedia Commons stand-ins, credited on `/credits.html`. The team should replace them with photographs of its own courts.

## 3. Restyling the application (`app.html`)

- One look across the landing page and the application:
  - the landing page's tokens: the `cool-white-slate` palette (ground `#f7f9fa`, ink `#1f3038`, accent and action teal `#0d7480`), the Nunito type and the soft radius;
  - square photograph frames;
  - one button pair: the solid primary, plus the secondary.
- Every screen of specs 15 – 17 keeps:
  - its route and role guard;
  - its fields and their order;
  - its texts (`vi.ts`), its validations and its API calls.
- Restyled:
  - the app shell: the nav with the arc mark, the role menu, and a link back to the landing page;
  - the catalog cards;
  - the availability grid (its colour legend: available, booked, closed and selected; the colour is never the only signal, NFR-08);
  - the booking confirmation with its price breakdown;
  - My Bookings and its status badges;
  - the account page;
  - the staff daily schedule and the walk-in form;
  - the admin tables, forms and dialogs;
  - the empty, loading and error states.
- Responsive at 320, 390, 768, 1024 and 1440 px (NFR-07). Tables become cards below 1024 px, as before.

## 4. Acceptance criteria

| ID | Criterion | Source |
|---|---|---|
| S20-1 | `/` answers the landing page. `/courts`, `/my-bookings` and `/admin/courts` answer `app.html` from the web image and from the Vite dev server. `/app-assets/*` is `immutable`, `/assets/*` is cached for a day, and both HTML files are `no-cache` | §1 |
| S20-2 | Every `data-fact` on the shipped page equals the text that the system defaults produce, and the page marks exactly the facts of §2. `courtFacts` takes the lowest rate per band and the widest hours. With no Active court it changes nothing. `policyFacts` formats the three policy values | §2 |
| S20-3 | On load, the landing page applies GET `/courts` and GET `/booking-policy`. A failed request leaves its facts as shipped and does not stop the other | §2 |
| S20-4 | Every booking action on the landing page links to `/availability`, and sign-in links to `/login` | §2 |
| S20-5 | The skill's gate passes on the built landing page (`GATE: PASS`): `copy-lint` 0 FAIL, `consistency.mjs` 0 FAIL at 1440 and 390, `check.mjs` without findings at the five sizes, and `perf.mjs` PASS | §2 |
| S20-6 | Every screen of specs 15 – 17 renders with the shared tokens at 390 and 1440 px, screenshots read against the PA3 wireframes, and the tests of specs 14 – 17 pass unchanged | §3 |

S20-1 – S20-5 are tested by `src/web/tests/landing.test.ts` (S20-2 – S20-4) and by checking the image
and the dev server (S20-1, S20-5). S20-6 is checked with screenshots and the existing web tests.

## 5. Superseded look

On 15/12/2026 the team replaced the look of §2 and §3 with its Penpot design (spec 22, D-38). The
routing of §1, the facts of §2 and S20-1 – S20-4 still hold. S20-5 applied to the tasteskill kit and
is retired with it; S20-6 is replaced by S22-1 and S22-2.
