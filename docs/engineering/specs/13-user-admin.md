# Spec 13 — Admin user accounts & account deletion (UC-22, UC-24)

**Sources:**
- PA2 FR-03, FR-04 (Should, in scope by D-12), FR-24; BR-32 – BR-39; UC-22 (main flow, A1 – A6, A9), UC-24 (use-case list; SCR-07)
- AC-06.8, AC-06.9, AC-06.14
- PA3 C4 `UserAccount.changeRole / anonymize`, UserAdminService, §5.2 `users` (`deletion_requested_at`, `deleted_at`, `chk_users_anonymized_pii`), §5.3.4 `idx_users_role_active`, `idx_users_deletion_requests`, SCR-07 rows 3 – 6, SCR-12
- PA4 TC-F06-07, EP-01 – EP-05
- Blueprint §6 `/admin/users*`, `/admin/deletion-requests*`, `/me/deletion-request`; DECISIONS D-12, D-20, D-28

## 1. Domain — `UserAccount` (C4)
- `UserAccount.create({id, fullName, phone, email, passwordHash, role, now})`: any role; `consentAt = now` for a Player, null otherwise (BR-33). `registerPlayer` becomes `create` with role PLAYER.
- `changeRole(role, adminCount)`: if the account is ADMIN, the new role is not ADMIN and `adminCount ≤ 1` → `RuleViolationError` `LAST_ADMIN` "Hệ thống phải còn ít nhất một tài khoản Admin" (BR-39, AC-06.14).
- `requestDeletion(now, activeBookings)`: only a Player; `activeBookings > 0` → `RuleViolationError` `HAS_ACTIVE_BOOKINGS` (BR-34). An open request keeps its first time.
- `anonymize(now)`: clears full name, phone and email, sets `deletedAt = now` and closes the request (`deletionRequestedAt = null`) (BR-35, UC-22 A2.6 – A2.7). The account can no longer log in or use a session (`isDeleted`, module 04).

## 2. Application — `UserAdminService`
| Operation | Behaviour |
|---|---|
| `list()` | Accounts not deleted, ordered by email: `{id, fullName, phone, email, role, deletionRequestedAt}` (UC-22 step 2) |
| `create(input)` | The UC-01 field rules, all reported together (NFR-09): full name, phone (BR-36), email format and uniqueness after trim + lower-case (BR-38), password policy (BR-37), role ∈ PLAYER/STAFF/ADMIN (field `role` "Vui lòng chọn vai trò"); for a Player, consent (field `consent` "Cần xác nhận người dùng đã đồng ý với chính sách dữ liệu cá nhân", UC-22 A5). Password stored only as a bcrypt hash (NFR-06). |
| `changeRole(userId, role)` | One UnitOfWork: lock all Admin rows `FOR UPDATE` and count them, so two Admins demoting each other at once cannot both succeed; load the target; `changeRole`; save. Unknown or deleted id → 404. Applies from the user's next request (AC-06.9: the role is read on every request, module 04). |
| `deletionRequests()` | Open requests ordered by request time: `{userId, fullName, phone, email, requestedAt, activeBookings}` (UC-22 A2.1 – A2.2) |
| `approveDeletion(userId)` | One UnitOfWork: lock the user row (booking creation locks the same row, so no booking can slip in, D-16); no open request → 404; count active bookings (PENDING_PAYMENT, BOOKED, CHECKED_IN) → > 0 → 400 "Người chơi vẫn còn lịch đặt chưa hoàn thành, không thể xóa tài khoản" (A6; the request stays open); else `anonymize`, save, end every open session (A2.5 – A2.7). Past bookings are kept; walk-in data is not touched. |
| `requestDeletion(playerId)` | UC-24: lock the Player row; active bookings > 0 → 400 "Bạn còn lịch đặt chưa hoàn thành nên chưa thể yêu cầu xóa tài khoản" (SCR-07 row 6); else store `deletion_requested_at`. Returns `{deletionRequestedAt}`. |
| `bootstrapAdmin(input)` | Operator CLI `npm run admin:create` (D-20): creates an Admin only when no Admin exists; otherwise refuses. |

## 3. HTTP
| Endpoint | Auth | Response |
|---|---|---|
| GET `/api/v1/admin/users` | Admin | 200 `{users}` |
| POST `/api/v1/admin/users` | Admin | 201 `{user}`; 400 fields |
| PATCH `/api/v1/admin/users/:id/role` `{role}` | Admin | 200 `{user}`; 400 `LAST_ADMIN` / role; 404 |
| GET `/api/v1/admin/deletion-requests` | Admin | 200 `{requests}` |
| POST `/api/v1/admin/deletion-requests/:userId/approve` | Admin | 200 `{user}` (anonymised view); 400 active bookings; 404 |
| POST `/api/v1/me/deletion-request` | Player | 200 `{deletionRequestedAt}`; 400 active bookings |

Staff and Players get 403 on `/admin/*` (AC-06.8); Staff and Admin get 403 on `/me/deletion-request`.

## 4. Acceptance criteria
| ID | Criterion | Source |
|---|---|---|
| S13-1 | Admin creates newstaff@example.com (Staff): listed with role Staff; the hash is bcrypt; newstaff can use `/front-desk/schedule` and gets 403 on `/admin/*` | AC-06.8, TC-F06-07 steps 1 – 2, NFR-06 |
| S13-2 | Invalid inputs → 400, nothing created: Player without consent (field `consent`); "Existing@Example.com " (field `email` "Email này đã được đăng ký"); password "abc1234" (field `password`); missing role | TC-F06-07 step 3, BR-37, BR-38, UC-22 A3 – A5 |
| S13-3 | staff01 logged in; Admin changes staff01 to Player; staff01's next `/front-desk/schedule` in the same session → 403 | AC-06.9, TC-F06-07 step 5 |
| S13-4 | The only Admin changes own role to Staff → 400 "Hệ thống phải còn ít nhất một tài khoản Admin", stays Admin; after creating admin2 the change succeeds and admin2 can restore it | AC-06.14, BR-39, TC-F06-07 steps 6 – 9 |
| S13-5 | Two Admins demote each other at the same moment → exactly one succeeds; one Admin remains | BR-39 (concurrency) |
| S13-6 | Player with a Booked booking requests deletion → 400, no request stored; after it is cancelled the request is stored and listed for the Admin with `activeBookings` 0 | FR-04, BR-34, SCR-07 |
| S13-7 | Approval while an active booking exists (created after the request) → 400 and the request stays open; after it completes, approval anonymises: name, phone, email null, `deleted_at` set, request closed, sessions ended (the old session → 401), login fails, past bookings kept with no PII; the email can be registered again | FR-04, BR-35, UC-22 A2, A6 |
| S13-8 | Approve without an open request, unknown user → 404; role change of an unknown user → 404 | D-28 |
| S13-9 | `bootstrapAdmin` creates the first Admin and refuses when one exists | D-20 |
| S13-10 | Unit tests of `changeRole`, `requestDeletion`, `anonymize` and the service; ≥ 70 % coverage of `application/**` | NFR-13 |
