# Spec 18 — Deployment & delivery

**Sources:**
- PA3 §2.1 (budget), §3.5 deployment diagram, node table, communication paths, deployment steps 1 – 6, design notes; ADR-004; G6, G8
- PA2 NFR-01, NFR-02, NFR-05, NFR-12, NFR-14
- PA4 §2.3 (Table 2.3-B rows NFR-01, NFR-02, NFR-05, NFR-12), §2.5 (Tables 2.5-A, 2.5-B, 2.5-C), TR-02
- Blueprint §2, §3 (`deploy/`, `load/`), §8, §9
- DECISIONS D-10, D-11, D-33

## 1. Runtime topology (PA3 §3.5)
| Part | Where | Binding |
|---|---|---|
| NGINX + Certbot | EC2 host (Ubuntu 24.04), the only Internet-facing process | 80, 443 |
| `web` container | static SPA served by an unprivileged NGINX image | `127.0.0.1:8080` on the host |
| `api` container | `node dist/server.js` (Node 22, D-11), includes the StatusScheduler | `127.0.0.1:3000` on the host (the process listens on `0.0.0.0` inside its container) |
| `db` container | PostgreSQL 16 | not published; Compose network only |
| PostgreSQL data | bind mount on the encrypted EBS volume | `/var/lib/bbh/postgres` |

Only ports 80 and 443 are open in the security group; 22 is not needed (SSM).

## 2. Images (`deploy/api.Dockerfile`, `deploy/web.Dockerfile`)
- Both are multi-stage builds from the repository root with `npm ci`.
- **api:** the runtime stage holds the production dependencies, `dist/` and `migrations/` in the same relative layout as the repository, so `node dist/adapters/pg/migrate-cli.js` finds the migrations (spec 01). It runs as the non-root `node` user with `NODE_ENV=production`, `HOST=0.0.0.0`, `TZ=Asia/Ho_Chi_Minh`, and has a health check on `GET /api/v1/health`.
- **web:** `vite build` output served by `nginxinc/nginx-unprivileged` on 8080. Unknown paths fall back to `index.html` (client routes). `/assets/*` files are content-hashed and get a long `immutable` cache; `index.html` gets `no-cache`.

## 3. Compose (`deploy/docker-compose.prod.yml`)
- Images are `${ECR_REGISTRY}/bbh-api:${IMAGE_TAG}` and `${ECR_REGISTRY}/bbh-web:${IMAGE_TAG}`. The tag is the commit SHA.
- Secrets and settings come from `/opt/bbh/.env` (mode 600, never committed). `deploy/.env.prod.example` lists them.
- `api` waits for a healthy `db`. All services use `restart: unless-stopped`.
- `migrate` is a one-off service in the `tools` profile. It uses the api image and runs the migration CLI (PA3 step 5). `create-admin` creates the first Admin account in the same way (`admin:create:prod`, module 13).

## 4. NGINX on the host (`deploy/nginx.conf`, NFR-05)
`deploy/nginx.conf` is a template with `${BBH_DOMAIN}`, rendered with `envsubst`.

| Request | Result |
|---|---|
| `http://…/.well-known/acme-challenge/*` | served from `/var/www/html` (Certbot webroot) |
| `http://…/api` and `http://…/api/*` | **403**, not forwarded and not redirected (PA3 §3.1 "rejected without forwarding or redirecting") |
| any other `http://` request | **301** to `https://$host$request_uri` |
| `https://…/api/*` | proxied to `127.0.0.1:3000` with `Host`, `X-Forwarded-For` and `X-Forwarded-Proto` |
| any other `https://` request | proxied to `127.0.0.1:8080` |

- TLS 1.2 and 1.3 only, with the Let's Encrypt certificate from `/etc/letsencrypt/live/${BBH_DOMAIN}/`.
- Headers: `Strict-Transport-Security: max-age=31536000`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`.
- `client_max_body_size 1m`.

## 5. Host provisioning (`deploy/ec2-bootstrap.sh`, run once through SSM or a console shell)
1. Install Docker Engine with the Compose plugin, NGINX, Certbot and the AWS CLI.
2. Create `/opt/bbh` and `/var/lib/bbh/postgres`, and refuse to continue without `/opt/bbh/.env`.
3. Get the certificate with `certbot certonly --webroot -w /var/www/html`, served by the default NGINX site. Renewal is handled by the certbot systemd timer with `--deploy-hook "systemctl reload nginx"`.
4. Render `deploy/nginx.conf` to `/etc/nginx/sites-available/bbh`, disable the default site, then run `nginx -t` and reload.
5. Install the nightly backup: `deploy/backup.sh` via cron at 02:30. It runs `pg_dump -Fc` into `/var/backups/bbh` and keeps 7 days (ADR-004 consequence).

## 5a. Infrastructure as code (`deploy/terraform/`, D-37)
- `base/`: ECR repositories with the 10-image lifecycle rule, the GitHub OIDC provider, the deploy role (trusted only for the `production` environment; ECR push, `ssm:SendCommand` on instances tagged `Project=bbh` with `AWS-RunShellScript`, `ssm:GetCommandInvocation`) and the instance role and profile `bbh-ec2`. Applied once and kept.
- `trial/`: security group `bbh-web` (80 and 443 only), the Elastic IP, and the instance (Ubuntu 24.04, `c7i-flex.large`, 30 GiB encrypted gp3, IMDSv2 required). Its user data runs the steps of §5 without a shell on the host.
- `trial-up.sh`: applies `trial`, sets the repository variables of §6, waits for the bootstrap through SSM, runs the Deploy workflow on `main`, creates the first Admin and runs `trial:config` (spec 21).
- `trial-down.sh`: destroys `trial` and removes `EC2_INSTANCE_ID`; the deploy job is skipped while that variable is unset.

## 6. Delivery (`.github/workflows/deploy.yml`, NFR-14)
- Trigger: a reusable workflow (`workflow_call`). The `deploy` job of **CI** calls it on a push to `main` (D-34), after `verify` and `docker-images` pass. A manual `workflow_dispatch` is also possible. A failing CI run therefore never deploys. (`workflow_run` was not used: it only fires for workflow files on the default branch.)
- AWS access: OIDC with `aws-actions/configure-aws-credentials`. No static keys. Repository variables: `AWS_REGION`, `AWS_DEPLOY_ROLE_ARN`, `ECR_REGISTRY`, `EC2_INSTANCE_ID`, `APP_URL`.
- Steps:
  1. Build both images at the CI-tested SHA and push them to ECR (PA3 steps 1 – 2).
  2. `aws ssm send-command` (`AWS-RunShellScript`) writes the current `docker-compose.prod.yml` and `remote-deploy.sh` to `/opt/bbh` and runs `remote-deploy.sh <sha>` (step 3).
  3. On EC2, `remote-deploy.sh` logs in to ECR, pulls the images, runs `migrate`, then `up -d --remove-orphans`, waits for the api health check and prunes old images (steps 4 – 6).
  4. The workflow polls the command until it ends, prints its output and fails unless the status is `Success`. It then checks `${APP_URL}/api/v1/health` over HTTPS.
- `ci.yml` also builds both Docker images on every pull request, so a broken Dockerfile blocks the merge.
- Branch protection is a GitHub setting (D-10). The steps are documented in `deploy/README.md`.

## 7. Load and concurrency (`load/`, NFR-01, NFR-02, NFR-12)
All scripts take `BASE_URL`. They send `Origin: BASE_URL` (CSRF, D-07) and use the seed accounts from PA4 Table 2.5-B. k6 runs from the `grafana/k6` image, so no install is needed.

- **`seed-load.sql`:** inserts at least 5,000 bookings for the three active seed courts over the 100 days before today (05:00 – 22:00 starts, 60 min).
  - Statuses: COMPLETED, NO_SHOW, and CANCELLED with a `booking_cancellations` row.
  - Players: player1 – player22, rotated.
  - Prices: the default rates by band.
  - Everything lies in the past, so it never blocks the test slots, never counts towards a quota (BR-06) and stays out of NFR-12's intervals (PA4 Table 2.5-C).
  - Rows are tagged by `created_at = '2000-01-01'` so that `seed-load-remove.sql` can delete exactly them. Running it twice does not double the data.
- **`nfr01-search-availability.js`:** 20 VUs for 5 min alternate `GET /courts` and `GET /availability?date=<today … today+13>`.
  - Each request is tagged with its API.
  - Thresholds per API: `p(95) < 2000` ms and `http_req_failed < 1 %`.
- **`nfr02-booking.js`:** 20 VUs for 5 min; VU *n* logs in as a distinct Player.
  - Each iteration: quote, then `POST /bookings` with `expectedPriceVnd`, a check of `201` and status `BOOKED`, then `POST /me/bookings/:id/cancel`.
  - Each VU uses its own (court, date, 06:00 – 07:00) slot, 2 – 8 days ahead. The slots never conflict, the start is past the 6-hour cancellation deadline (M = 360), and the quota never fills (verifying the booking result, PA2 NFR-02).
  - Thresholds on the booking request: `p(95) < 3000` ms and error rate `< 1 %`.
- **`nfr12-concurrency.js`:** 20 VUs = player1 – player20, and 30 intervals (60 min each).
  - Intervals: two days ahead and onward, Court "Sân 01" (first active court), 08:00 – 22:00, not used by NFR-02.
  - Round *i* starts at the same wall-clock instant for all VUs (`setup` time + 10 s + *i* × 3 s), so the 20 requests are synchronized.
  - `setup()` (Admin) raises the quota to 1,800 min so that every Player stays eligible for all 30 intervals, and `teardown()` restores the previous settings.
  - Counters: `nfr12_created == 30`, `nfr12_conflicts == 570`, `nfr12_unexpected == 0`.
- **`verify-nfr12.sql`:** counts overlapping active bookings per court (must be 0) and active bookings per NFR-12 interval (must be exactly 1).
- **`load/README.md`:** the TR-02 run book: agree a window with no merges, `pg_dump` backup, seed, run, verify, restore.

## 8. Acceptance criteria (local; EC2-only parts per D-10)
| ID | Criterion | Source |
|---|---|---|
| S18-1 | Both images build from the root. The api image runs as a non-root user and contains `migrations/`. The web image answers `/` and a deep link such as `/my-bookings` with `index.html`, and `/assets/*` with an `immutable` cache header | §2 |
| S18-2 | The prod Compose stack starts locally. `migrate` applies 001. `api` becomes healthy. `db` has no published port. `api` and `web` listen only on 127.0.0.1 | PA3 §3.5, G6 |
| S18-3 | The rendered `nginx.conf` passes `nginx -t`. With a self-signed certificate: `http://` page → 301 to `https://` with the same path; `http://…/api/v1/health` → 403 and never reaches the API; `https://…/api/v1/health` → 200; `https://…/courts` → SPA; HSTS is present; a login through HTTPS sets the `Secure` cookie | NFR-05 |
| S18-4 | `deploy.yml` and `ci.yml` pass `actionlint`. Deploy runs only after a successful CI on `main` and uses OIDC (`id-token: write`, no AWS secrets) | NFR-14, PA3 G8 |
| S18-5 | `seed-load.sql` leaves ≥ 5,000 bookings. A second run adds none. `seed-load-remove.sql` deletes exactly them | NFR-01/02 data, TR-02 |
| S18-6 | A short local run (`DURATION=30s`) of NFR-01 and NFR-02 meets the thresholds. NFR-02 leaves no active booking behind | NFR-01, NFR-02 |
| S18-7 | A local NFR-12 run gives 30 created and 570 conflicts. `verify-nfr12.sql` finds 0 overlaps and exactly 1 active booking per interval. The quota is restored afterwards | NFR-12, AC-03.5 |
| S18-8 | `remote-deploy.sh` and `ec2-bootstrap.sh` pass `shellcheck`. Format, lint, typecheck, unit, integration and build pass | §3 gate |
| — | The k6 runs on EC2, the Let's Encrypt certificate, the SSM deployment and branch protection | Verifiable only on the target environment (D-10) |
