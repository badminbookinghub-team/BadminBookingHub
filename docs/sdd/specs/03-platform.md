# Spec 03 — Platform adapters & HTTP shell

**Sources:**
- PA3 §3.1 (rings, composition root), §4.2 Figure 4.2c (ports and adapters, PgUnitOfWork with AsyncLocalStorage), §4.6 (DI and composition root, LSP mapping of DB errors), ADR-001, ADR-003 (bcrypt cost 12, CSRF), §3.4 ErrorMapper, SCR-02 row 9 (403 text)
- PA2 NFR-06, NFR-09, NFR-10
- DECISIONS D-06, D-07, D-09, D-13, D-19

## 1. Scope
| Element | Ring | Notes |
|---|---|---|
| `ports/clock.ts`, `ports/id-generator.ts`, `ports/password-hasher.ts`, `ports/unit-of-work.ts` | ports | Interfaces only |
| `SystemClock` | adapters/system | `now()` = the current instant |
| `UuidGenerator` | adapters/system | RFC 4122 v4 via `crypto.randomUUID` |
| `BcryptPasswordHasher` | adapters/system | bcrypt with a configured cost ≥ 10 (NFR-06; default 12, ADR-003). Uses `bcryptjs`: same algorithm and `$2b$` format, no native build step |
| `PgUnitOfWork` | adapters/pg | Exposes `run(work)` and `db()` (details below) |
| `pgErrorToDomain` | adapters/pg | SQLSTATE `23P01` on `excl_bookings_no_overlap` → `SlotTakenError` (ADR-001). Any other error is returned unchanged |
| `ErrorMapper` | adapters/http | Maps errors to HTTP responses (table in §2) |
| HTTP errors `UnauthenticatedError`, `ForbiddenError` | adapters/http | Interface-ring errors (PA3 §3.4 Auth & RBAC Middleware) |
| `csrfGuard(appOrigin)` | adapters/http | D-07 |
| `loadConfig(env)` | root | Validated configuration (blueprint §8) |
| `buildApp(deps)` / `composition-root.ts` | root | Wires the adapters. The only file importing concrete adapters (PA3 §4.1) |

**`PgUnitOfWork` details**
- `run(work)` executes `work` inside one transaction (BEGIN / COMMIT, or ROLLBACK when `work` throws).
- A nested `run` joins the outer transaction.
- `db()` returns the transaction client when called inside `run`, and the pool otherwise. Context is tracked with AsyncLocalStorage.

**Moved to module 12:** `StatusScheduler`. It has no task until BookingMaintenanceService exists, and a scheduler without a task would be a stub.

## 2. ErrorMapper (D-06 error body)
Every error response has the body `{ "error": { "code", "message", "fields"? } }`.

| Error | HTTP | code | message |
|---|---|---|---|
| `RuleViolationError` | 400 | `RULE_VIOLATION` | First violation. `fields` = `{field: message}` from the violations that have a field, first one per field (NFR-09) |
| `InvalidTransitionError` | 400 | `INVALID_TRANSITION` | Error message |
| `InvalidCredentialsError` | 401 | `INVALID_CREDENTIALS` | Error message |
| `UnauthenticatedError` | 401 | `UNAUTHENTICATED` | "Vui lòng đăng nhập để tiếp tục" (D-19) |
| `ForbiddenError` | 403 | `FORBIDDEN` | "Bạn không có quyền truy cập trang này" (PA3 SCR-02) |
| `NotFoundError` | 404 | `NOT_FOUND` | Error message |
| `SlotTakenError` | 409 | `SLOT_TAKEN` | Error message |
| `PriceChangedError` | 409 | `PRICE_CHANGED` | Error message, plus `currentPriceVnd` |
| `LoginLockedError` | 429 | `LOGIN_LOCKED` | Error message, plus `lockedUntil` (ISO-8601) |
| Body is not valid JSON | 400 | `MALFORMED_REQUEST` | "Yêu cầu không hợp lệ" (D-19) |
| Body present, `Content-Type` not JSON | 415 | `UNSUPPORTED_MEDIA_TYPE` | "Yêu cầu không hợp lệ" (D-19) |
| Unknown `/api` route | 404 | `NOT_FOUND` | "Không tìm thấy dữ liệu yêu cầu" |
| Anything else | 500 | `INTERNAL_ERROR` | "Hệ thống đang gặp sự cố, vui lòng thử lại sau" (D-19) |

For a 500, the original error is logged on the server and never sent to the client: no stack trace and no SQL.

## 3. CSRF guard (D-07)
**Methods the guard checks:** state-changing methods (POST, PUT, PATCH, DELETE) under `/api`. GET, HEAD and OPTIONS always pass.

**Origin check:**
1. Take the `Origin` header. If it is missing, take the origin of `Referer`.
2. The value must equal `APP_ORIGIN` (scheme + host + port).
3. Neither header present, or a mismatch → `ForbiddenError` (403).

**Body check:** a request with a body (`Content-Length > 0` or `Transfer-Encoding`) must have `Content-Type: application/json` (charset allowed). Otherwise → 415.

## 4. Configuration (`loadConfig`)
Reads `process.env`-shaped input and returns a typed `AppConfig`. It throws `ConfigError` with a clear English message for operators; this text never reaches end users.

| Variable | Rule |
|---|---|
| `DATABASE_URL` | required |
| `PORT` | integer 1–65535; default 3000 |
| `HOST` | default `127.0.0.1` |
| `APP_ORIGIN` | required, a valid absolute http(s) origin |
| `SESSION_COOKIE_SECURE` | `true` / `false`; default `true` when `NODE_ENV=production`, else `false` |
| `BCRYPT_COST` | integer 10–15; default 12 |
| `DEPOSIT_ENABLED` | must be `false` or absent. `true` is refused, because F08 is not built (D-09) |
| `SCHEDULER_INTERVAL_MS` | integer ≥ 1000; default 60000 |

## 5. Acceptance criteria
| ID | Criterion | Source |
|---|---|---|
| S03-1 | `BcryptPasswordHasher(12)`: hash is 60 chars with prefix `$2b$12$`, never equals the plain text; two hashes of the same password differ; `verify` is true for the right password, false otherwise; cost < 10 is refused at construction | NFR-06, ADR-003 |
| S03-2 | `UuidGenerator` returns distinct v4 UUIDs | §4.2 |
| S03-3 | `SystemClock.now()` is within the test's wall-clock bounds | §4.2 |
| S03-4 | `PgUnitOfWork` (integration): (a) committed work is visible; (b) a throwing `work` leaves no row and re-throws; (c) a nested `run` shares one transaction, so an inner throw rolls back outer writes; (d) two concurrent `run`s use separate transactions; (e) `db()` outside `run` works on the pool | §4.2c, ADR-001 |
| S03-5 | `pgErrorToDomain`: `23P01` on `excl_bookings_no_overlap` → `SlotTakenError`; other errors are returned unchanged (integration: a real overlapping insert inside `run` yields `SlotTakenError`) | ADR-001 |
| S03-6 | ErrorMapper produces every row of §2 (status, code, message, `fields`, extras); a 500 body contains no internal detail | §3.4, NFR-09, NFR-10 |
| S03-7 | CSRF: POST with a matching `Origin` passes; with a foreign `Origin` → 403 FORBIDDEN; with no `Origin` but a matching `Referer` passes; with neither → 403; GET with no headers passes; POST with a body and `text/plain` → 415; POST with malformed JSON → 400 MALFORMED_REQUEST | D-07 |
| S03-8 | Unknown `/api/v1/...` route → 404 JSON `NOT_FOUND` | D-06 |
| S03-9 | `loadConfig`: defaults applied; missing `DATABASE_URL` or `APP_ORIGIN` → `ConfigError`; `BCRYPT_COST=9` → `ConfigError`; `DEPOSIT_ENABLED=true` → `ConfigError`; production defaults the cookie to secure | §4, D-09, NFR-06 |
