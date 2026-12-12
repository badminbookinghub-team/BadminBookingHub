# Spec 05 — Settings / booking policies (UC-23)

**Sources:**
- PA2 FR-25, BR-05, BR-06, BR-08, BR-13, UC-23 (incl. A2, E1, E2), AC-06.10, AC-06.11
- PA3 SettingsService, AdminController, table `booking_settings` (§5.2), SCR-13
- PA4 EP-29
- DECISIONS D-09, D-21

## 1. Scope
The Admin reads and changes three values:
- the advance window N (days)
- the upcoming booking quota (minutes)
- the online cancellation deadline M (minutes)

The other columns of `booking_settings` are changed only at the owner's request (PA2 §5.3) and are read-only here. The F08 deposit rate and holding period are not exposed (D-09).

## 2. Application — `SettingsService`
**`currentPolicy()`**
- Reads the single row on **every** call and returns a `BookingPolicy`.
- There is no cache, so a saved change applies to the next request (BR-13, FR-25).

**`adminView()`**
- Returns `{advanceWindowDays, quotaMinutes, cancellationDeadlineMinutes, updatedAt}`.

**`updateAdminPolicy(input)`**
1. Validates all three values and reports every invalid field at once (UC-23 A2, NFR-09). Nothing is saved when any value is invalid.

   | Field | Valid (EP-29, §5.2 CHECK, SMALLINT) | Message (proposed, D-21) |
   |---|---|---|
   | any | missing, or not a JSON number | "Vui lòng nhập một số" |
   | `advanceWindowDays` | integer 1 – 32767 | "Khoảng đặt trước phải là số ngày nguyên, ít nhất 1 ngày" |
   | `quotaMinutes` | integer 60 – 32767, multiple of 30 | "Hạn mức phải từ 60 phút trở lên và là bội số của 30 phút" |
   | `cancellationDeadlineMinutes` | integer 0 – 32767 | "Thời hạn hủy phải là số phút nguyên, không âm" |

   A value above 32767 (the column type's maximum) gets the same message as its field.
2. Saves the three values with `updated_at = now` (Clock) and returns the new admin view.

## 3. HTTP
Both routes are Admin only: `requireAuth` → `requireRole('ADMIN')`. A Staff or Player gets 403, a Guest 401, and nothing is changed (UC-23 E2).

| Endpoint | Body | Response |
|---|---|---|
| GET `/api/v1/admin/settings` | — | 200 `{settings: {advanceWindowDays, quotaMinutes, cancellationDeadlineMinutes, updatedAt}}` |
| PUT `/api/v1/admin/settings` | `{advanceWindowDays, quotaMinutes, cancellationDeadlineMinutes}` | 200 with the saved settings; 400 with `fields` |

The confirmation dialog comparing old and new values (UC-23 steps 5 – 6) is a web concern (module 17).

## 4. Acceptance criteria
| ID | Criterion | Source |
|---|---|---|
| S05-1 | A fresh database yields the defaults: N 14, quota 600, M 360, lead time 30, min duration 60, slot 30, check-in 15/25, peak 17:00 – 21:00 | §5.2, PA4 Table 2.5-C |
| S05-2 | Admin PUT N 7 / quota 480 / M 720 → 200; the next `currentPolicy()` returns them with no restart; `updated_at` = clock | AC-06.10 (configuration part), BR-13 |
| S05-3 | EP-29 boundaries: N 0 ✗ / 1 ✓; quota 30 ✗ / 60 ✓ / 61 ✗ / 90 ✓; M −1 ✗ / 0 ✓. Also ✗: 1.5 days, "7" as a string, a missing field, and 32768 | EP-29, UC-23 A2 |
| S05-4 | One invalid field means nothing is saved, and all invalid fields are reported together | UC-23 A2, NFR-09 |
| S05-5 | Staff → 403, Player → 403, Guest → 401 for GET and PUT; the values are unchanged | FR-03, UC-23 E2 |
| S05-6 | Values not managed here (lead time, check-in window, peak, deposit) are unchanged by a PUT | PA2 §5.3, D-09 |

AC-06.10 (booking outcomes under the new values) and AC-06.11 (existing bookings unaffected) are completed in modules 09 and 10, which read `currentPolicy()` on every request.
