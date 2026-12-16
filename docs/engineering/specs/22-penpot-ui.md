# Spec 22 — The Penpot design in code

Requested by the team on 15/12/2026. The team redrew every screen in the Penpot file "UI/UX"
(pages 00 – 07) and asked for the code to follow it (D-38). This module replaces the look of spec 20
§2 and §3. The routing and landing facts of spec 20, and every screen's route, role guard, fields,
texts, validations and API calls (specs 14 – 17), do not change.

## 1. Penpot pages

| Page | Holds |
|---|---|
| 00 Moodboard | Direction: sporty and bright |
| 01 Design System | Colours, typographies, tokens, icons, components |
| 02 Landing | Landing 1440 and 390, guest and signed in (§6) |
| 03 / 04 Player Mobile / Desktop | SCR-01 – SCR-07 |
| 05 Staff, 06 Admin | SCR-08 – SCR-13 |
| 07 States | Empty, loading and error states |

## 2. Tokens, type and grid

- Colours (`src/web/src/styles.css`, `src/web/src/landing/landing.css`):
  - paper `#F4F5EE`, surface `#FFFFFF`, sunk `#E9EBE1`, line `#D5D9CC`; ink `#0F1F17`;
  - court green `#0F5C3A` for actions; lime `#D4F65B` only for the selection, the ticket and the avatar;
  - clay `#A23F16` for the peak band, sky `#1D5FA8` for weekends and holidays; error, warning and success keep their own pairs.
- Spacing 4 – 96 px; radii 6, 10, 16 and pill.
- Type: JetBrains Mono for everything, from Google Fonts. Display sizes 52 / 40 / 30 / 24 px, weight 700, letter-spacing −3 % at 32 px and above, line height at least 1.12.
- Decorative grid: 48 px cells of ink at 6 % behind the page (white at 7 % on dark and photo bands), offset 16 px so its lines meet the 16 px and 64 px margins. Cards and tables cover it. It carries no meaning (NFR-08).

## 3. Design-system pieces

- `Icon` (`components/Icon.tsx`, paths in `components/icon-paths.ts`): line icons on a 24-unit grid, stroke 1.75, `aria-hidden`; they replace the emoji in banners and badges.
- Status chips with an icon as well as a word; band chips (Thường grey, Cao điểm clay, Cuối tuần lễ sky).
- Buttons: court green primary, outlined secondary; destructive row actions are outlined, their dialogs keep the solid button.

## 4. Shell and alignment

- Player: top nav with a green underline on the current item and an initials chip; below 768 px a bottom nav with a lime pill.
- Staff and Admin: a dark ink sidebar 248 px wide. One column holds the brand mark and every icon, centred at 32 px; every label starts at 56 px. The current item is a lime pill from 8 to 240 px. The user block and its divider start at 16 px.
- Brand: the mark and the name are centred on one line, everywhere.
- Tables sit on one white card; the cells of short values (area, hours, status, actions) stay on one line, and row actions stay in one row.

## 5. Photographs

Five Unsplash stand-ins in `public/assets/img` (WebP, 1600 and 800 px wide), cropped to their frames
with `object-fit: cover`, never stretched. `/credits.html` names the photographers and the licence. The
tasteskill kit of spec 20 and the Wikimedia photographs are removed.

## 6. Landing page for a signed-in visitor

Penpot page 02, frames "Landing – Đã đăng nhập – 1440 / 390".

- On load the landing page asks GET `/auth/me`. A guest (401) or a failed request leaves the page as shipped.
- For a user:
  - "Đăng nhập" and "Đăng ký" in the bar are replaced by the account chip: lime avatar with the initials, then the name and a chevron (below 640 px the avatar alone);
  - the chip opens a menu: name and email, the role's screens, "Đăng xuất". Escape and a click outside close it;
  - the closing links to `/login` and `/register` point to the role's screens; "Tạo tài khoản" is removed.
- The role's screens are the first items of its app navigation:

  | Role | Screens |
  |---|---|
  | Player | Lịch đặt của tôi `/my-bookings`, Tài khoản `/account` |
  | Staff | Lịch trong ngày `/front-desk`, Tạo booking tại quầy `/front-desk/walk-in` |
  | Admin | Quản lý sân `/admin/courts`, Lịch trong ngày `/front-desk` |

- "Đăng xuất" calls POST `/auth/logout`, then reloads the page as a guest.
- The name and email are written as text, never as markup.

## 7. Acceptance criteria

| ID | Criterion | Source |
|---|---|---|
| S22-1 | Every screen of specs 15 – 17 and the landing page use §2 – §4; screenshots at 1440 and 390 px are read against the Penpot frames | §2 – §4 |
| S22-2 | No photograph is stretched: each `<img>` in a frame has `object-fit: cover` | §5 |
| S22-3 | For a user, the bar shows the chip with the initials and no sign-in links; the menu opens and closes (chip, Escape, click outside); "Đăng xuất" runs the logout; the closing links point to the role's screens; a name with markup stays text | §6 |
| S22-4 | `accountLinks` gives each role the screens of the §6 table | §6 |
| S22-5 | GET `/auth/me` with a user shows the chip; a guest keeps the shipped page | §6 |
| S22-6 | The tests of specs 14 – 17 and 20 pass unchanged | — |

S22-3 – S22-5 are tested by `src/web/tests/landing-session.test.ts`. S22-1 and S22-2 are checked with
screenshots, and S22-6 by the web test suite.
