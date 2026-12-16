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

## 5a. Browser icon and share card (D-42)

- `public/favicon.svg`: the brand mark (lime tile, court glyph in ink, stroke 1.75).
- `public/favicon.ico`: 16, 32, 48 px; the 16 px bitmap keeps the outline, the net and the centre line only.
- `public/apple-touch-icon.png`: 180 px, full-bleed lime.
- `public/share.jpg`: 1200 × 630 Open Graph card — the landing hero photograph under the ink gradient
  and the 48 px grid, the brand, "Sân cầu lông đặt online theo giờ" and the three facts as chips.
- `index.html` and `app.html` link all three icons and carry the same Open Graph tags.
- Penpot page 01 holds the board "Brand mark & app icon (D-42)".

Frames added for D-40 and D-41: pages 04 ("SCR-02 – Đăng nhập – 1440" and "SCR-01 – Đăng ký – 1440",
redrawn centred) and 05 ("SCR-04 – Thanh chọn (Nhân viên, Quản trị) – 1440").

## 6. Landing page for a signed-in visitor

Penpot page 02, frames "Landing – Đã đăng nhập – 1440 / 390".

- On load the landing page asks GET `/auth/me`. A guest (401) or a failed request leaves the page as shipped.
- For a user:
  - "Đăng nhập" and "Đăng ký" in the bar are replaced by the account chip: lime avatar with the initials, then the name and a chevron (below 640 px the avatar alone);
  - the chip opens a menu: name and email, the role's screens, "Đăng xuất". Escape and a click outside close it;
  - the closing links to `/login` and `/register` point to the role's screens;
  - the whole "Cần tài khoản để đặt sân…" line leaves the steps band, button and sentence together, as
    "Landing – Đã đăng nhập – 1440" draws it: the band is 753 px and the page 1964 px tall there.
- The role's screens are the first items of its app navigation:

  | Role | Screens |
  |---|---|
  | Player | Lịch đặt của tôi `/my-bookings`, Tài khoản `/account` |
  | Staff | Lịch trong ngày `/front-desk`, Tạo booking tại quầy `/front-desk/walk-in` |
  | Admin | Quản lý sân `/admin/courts`, Lịch trong ngày `/front-desk` |

- "Đăng xuất" calls POST `/auth/logout`, then reloads the page as a guest.
- The name and email are written as text, never as markup.

## 6a. Every screen against its Penpot frame

Requested by the team on 15/12/2026 ("Các trang đang không giống với thiết kế trên penpot"). Each screen
is matched to its Penpot frame by position and size, measured in the browser at the frame's width:

| Penpot page | Frames | Screens |
|---|---|---|
| 02 Landing | 1440, 390, signed in 1440 / 390 | landing page. The closing band was redrawn in Penpot from the code (the team preferred the coded one). On 16/12/2026 the page itself was redrawn from the two frames — copy, blocks and measurements (D-43) |
| 03 / 04 Player | SCR-01 – SCR-07 at 1440, 768 and 390, dialogs and sheets | sign-in, registration, catalog, availability, confirmation, My Bookings, account |
| 05 Staff | SCR-08 1440 and 768, check-in and cancel states; SCR-09 | daily schedule, walk-in |
| 06 Admin | SCR-10 with edit, hours and deactivate dialogs; SCR-11 with the rate dialog; SCR-12 both tabs and the deletion dialog; SCR-13 with the comparison dialog | courts, prices and holidays, users, policies |
| 07 States | 403, 404, SCR-06 empty, SCR-04 loading, SCR-03 error, SCR-08 empty and error | status pages, empty tickets, skeletons, retry |

Screen behaviour that the frames add, recorded in D-39:

- SCR-04: the selection bar keeps one height in every state (96 px wide, 88 px below 1024 px). While the grid loads, skeletons stand for the slots, and for the title and days until the policy arrives.
- SCR-06: the quota card is left out when the tab is empty and nothing is used.
- SCR-08: the row a staff action changed is highlighted; the date's "today" control is a calendar icon.
- SCR-10: a refused deactivation stays in its dialog with the reason and the bookings; the opening hours have an inline preview.
- SCR-11: rates are typed and shown with thousands dots ("120.000").
- Load errors: "Thử lại" sits below the banner, not inside it.

The landing page (D-43), 16/12/2026:

- "Landing – 1440": the hero h1 in three lines, the lead without a price, the lime action with an arrow beside a text button; the price card "Giá theo giờ, VND" over three band rows and a 37 px grouped amount; the frame's three steps with the heading in the right column; the three figures under a 2 px rule; the sentence "Cần tài khoản để đặt sân…" with an outlined "Tạo tài khoản". The steps photograph is a 520 px rounded square (20 px) at the top of its column, not the 600 × 708 portrait first drawn: the band keeps the five-to-seven columns and the 64 px gutter of the earlier page, so the heading and the steps start at x = 648 (D-43). The page is 2056 px tall, as the frame is.
- "Landing – 390": the dark band is 640 px and ends under the two actions, the price card stands on the paper below it with "VND/giờ" on each row instead of a title, and the heading "Đặt sân trong 3 bước" sits above the photograph. The figures and the account line are kept although the frame omits them (D-43).
- Gutters: 64 px from 1280 px up, 16 px below 640 px. The 1440 frame's closing band (58 px) and its steps button (right edge 1364 px) were corrected in Penpot, not in the code.

## 7. Acceptance criteria

| ID | Criterion | Source |
|---|---|---|
| S22-1 | Every screen of specs 15 – 17 and the landing page use §2 – §4; screenshots at 1440 and 390 px are read against the Penpot frames | §2 – §4 |
| S22-2 | No photograph is stretched: each `<img>` in a frame has `object-fit: cover` | §5 |
| S22-3 | For a user, the bar shows the chip with the initials and no sign-in links; the menu opens and closes (chip, Escape, click outside); "Đăng xuất" runs the logout; the closing links point to the role's screens; the "Cần tài khoản…" line leaves the steps band; a name with markup stays text | §6 |
| S22-4 | `accountLinks` gives each role the screens of the §6 table | §6 |
| S22-5 | GET `/auth/me` with a user shows the chip; a guest keeps the shipped page | §6 |
| S22-6 | The tests of specs 14 – 17 and 20 pass; where only the markup moved, the queries follow it | — |
| S22-7 | At each frame's width, the boxes of §6a's screens are within 2 px of the frame (the deactivate dialog is placed 8 px higher in Penpot and is not counted) | §6a |
| S22-8 | The SCR-04 selection bar has the same height before and after a range is chosen, with a hint and with an error | §6a |
| S22-9 | The closing band in the four landing frames matches the coded footer (pixel difference ≈ 1 %, anti-aliasing) | §6a |
| S22-10 | At 1440 px the landing page's hero, h1, lead, actions, price card, steps photograph, heading, figures and closing band are each within 2 px of "Landing – 1440", and the page is 2056 px tall; at 390 px the same blocks match "Landing – 390" and nothing overflows the viewport | §6a, D-43 |
| S22-11 | At 1440 × 900 the sign-in and the registration form are both 480 px wide and centred in the 820 px paper column (gutters 170 px each side) | D-40 |

S22-3 – S22-5 are tested by `src/web/tests/landing-session.test.ts`. S22-1, S22-2 and S22-7 – S22-11 are
checked with screenshots and measurements, and S22-6 by the web test suite.
