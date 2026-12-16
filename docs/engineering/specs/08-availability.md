# Spec 08 — Availability grid (UC-05)

**Sources:**
- PA2 FR-13, FR-14, NFR-03, NFR-15; BR-01, BR-03, BR-31; UC-05 (A2, A3, E1); AC-04.1, AC-04.2, AC-04.3
- PA3 AvailabilityService, AvailabilityController, ADR-005 (2-second polling), SCR-04
- PA4 TC-F04-01
- DECISIONS D-13, D-24

## 1. Application — `AvailabilityService.forDate(date)`
1. **Validate the date.** It must be a valid venue date `YYYY-MM-DD`; otherwise field `date`: "Ngày không hợp lệ" (proposed, D-24). Any date may be browsed; the BR-05 window limits only online booking (SCR-04 row 2).
2. **Load the active courts** (UC-05 step 3; AC-04.2). If there are none → `{date, courts: []}` (A3).
3. **Load the occupying bookings** on that venue date: status `PENDING_PAYMENT`, `BOOKED` or `CHECKED_IN` and a time range overlapping `[00:00, 24:00)` local (step 4). Cancelled, Completed and No-show bookings do not occupy (BR-31).
4. **Build the grid span** (D-24): from the earliest opening time to the latest closing time over the active courts, widened to the 30-minute grid. Every court shows the same slots, which gives AC-04.1's 36 slots for 05:00 – 23:00.
5. **Set each 30-minute slot `[s, s+30)`** of each court (step 5):
   1. `CLOSED` if the slot is not fully inside the court's opening hours.
   2. Otherwise `BOOKED` if any occupying booking of that court overlaps it (half-open).
   3. Otherwise `AVAILABLE`.
6. **Return the result.**
   - Shape: `{date, courts: [{id, name, openTime, closeTime, slots: [{start: "HH:MM", end: "HH:MM", status}]}]}`, with courts ordered by name.
   - The response holds no booking id, name, phone or email (NFR-15).

Data that cannot be loaded makes the whole request fail (E1: no partial calendar).

## 2. HTTP
| Endpoint | Auth | Response |
|---|---|---|
| GET `/api/v1/availability?date=YYYY-MM-DD` | public | 200 as above with `Cache-Control: no-store`; 400 with `fields.date` |

NFR-03 / AC-04.3 live updates use 2-second polling of this endpoint by the SPA (ADR-005, module 15). A committed change is visible on the next poll because the endpoint reads committed data without caching. The end-to-end ≤ 5 s measurement is module 19.

## 3. Acceptance criteria
| ID | Criterion | Source |
|---|---|---|
| S08-1 | AC-04.1 / TC-F04-01: Court A 06:00 – 22:00 with Booked 18:00 – 19:00 on Thu 05/11 → 05:00 – 06:00 and 22:00 – 23:00 CLOSED, 18:00 and 18:30 BOOKED, 17:30 and 19:00 AVAILABLE, everything else AVAILABLE; Court B: 36 slots, all AVAILABLE | AC-04.1, TC-F04-01 |
| S08-2 | Another date without bookings → Court A's 18:00 – 19:00 is AVAILABLE | TC-F04-01 |
| S08-3 | An inactive court is absent | AC-04.2 |
| S08-4 | Pending payment, Booked and Checked-in occupy the slots; Cancelled, Completed and No-show do not | UC-05 step 4, BR-31 |
| S08-5 | The response contains no booking id, player name, phone or email, for Guests and Players alike | NFR-15 |
| S08-6 | An invalid date (`2026-02-30`, `05/11/2026`, missing) → 400; no active courts → `courts: []` | UC-05 A3, D-24 |
| S08-7 | A booking inserted (committed) after one request shows as BOOKED on the next request | AC-04.3 (server side), ADR-005 |
| S08-8 | Courts whose hours are not on the 30-minute grid (e.g. 05:15 – 22:45): partly-open slots are CLOSED | D-24 |
