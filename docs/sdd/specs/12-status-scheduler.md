# Spec 12 — StatusScheduler & booking maintenance

**Sources:**
- PA2 FR-28, FR-31; BR-25, BR-27, BR-30; AC-07.4, AC-07.10a
- PA3 G10, §3.1 "Time-driven changes in the same process", §3.4 StatusScheduler, BookingMaintenanceService, §4.5 transition 6, §5.3.4 `idx_bookings_due_complete`, ADR-004 (single instance)
- Blueprint §2 (scheduling), §7 `SCHEDULER_INTERVAL_MS`; spec 03 §1 (scheduler moved here)

## 1. `BookingMaintenanceService.completeDue()` — application
In one UnitOfWork:
1. Load every `CHECKED_IN` booking whose end ≤ now, locked `FOR UPDATE` (uses `idx_bookings_due_complete`).
2. For each: `booking.complete(now)` (domain guard BR-27) and save the status with `updated_at = now`.
3. Return the number completed.

- Only `CHECKED_IN` → `COMPLETED`. `BOOKED` bookings are never changed, however late: No-show is only marked by Staff or Admin (BR-30, AC-07.4).
- F08 hold expiry and F10 reminders are not built (D-09); they would be added here.
- Because the database holds the times, a tick missed during a restart is caught up by the next one (G10).

## 2. `StatusScheduler` — interface adapter (`adapters/scheduler/`)
- `start()`: runs one tick at once (catch-up), then every `SCHEDULER_INTERVAL_MS` (default 60 000, config from spec 03).
- A tick never overlaps the previous one: while a tick is running, the next interval is skipped.
- An error in a tick is logged and does not stop later ticks.
- `stop()`: clears the timer and waits for a running tick to finish.
- Started by `server.ts` only, so tests and CLIs that build the runtime do not run it; `Runtime.close()` stops it before closing the pool.
- One API process only (ADR-004).

## 3. Acceptance criteria
| ID | Criterion | Source |
|---|---|---|
| S12-1 | Checked-in 18:00 – 19:00: at 18:59 a tick leaves it Checked-in; at 19:00 it becomes Completed with `updated_at` 19:00, without any Staff action; the next tick changes nothing | AC-07.10a, BR-27 |
| S12-2 | A Booked 18:00 – 19:00 never checked in stays Booked at 18:40 and after 19:00 | AC-07.4, BR-30 |
| S12-3 | Several due bookings on different courts and days are all completed in one tick; walk-ins too; Cancelled / No-show untouched | BR-25 |
| S12-4 | Scheduler: immediate first tick, ticks at the interval, no overlap, errors logged and survived, `stop()` ends ticking | G10 |
| S12-5 | ≥ 70 % coverage of `application/**` | NFR-13 |
