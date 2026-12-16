# Security Policy

## Scope

This repository holds the source and documentation of BadminBookingHub, together with a public
trial deployment at `https://badminbookinghub.duckdns.org`. That environment carries seeded
demonstration data only — no real user data.

## Reporting a vulnerability

Do not open a public issue for a security problem. Report it privately through
[GitHub Security Advisories](https://github.com/badminbookinghub-team/BadminBookingHub/security/advisories/new).

We acknowledge a report within **3 working days** and agree a disclosure date with you once a fix
is available.

Please include: the affected screen or endpoint, the steps to reproduce, the impact as you
assess it, and the version (commit SHA or tag) you tested.

## What this codebase already does

| Surface | Measure |
|---|---|
| Passwords | bcrypt at cost 12; the API refuses to start below cost 10 (NFR-06) |
| Sessions | HttpOnly, SameSite=Lax cookies, Secure outside development, 24-hour expiry |
| Credential stuffing | 15-minute account lock after 10 failures in a sliding window (NFR-04) |
| CSRF | `Origin`/`Referer` checked on every state-changing request (D-07) |
| Authorisation | The role is re-read from the database on every request, so a demotion takes effect immediately (AC-06.9) |
| SQL | Parameterised `pg` queries only; SQL is never built by string concatenation |
| Secrets | No AWS keys in the repository; CI obtains short-lived credentials through GitHub OIDC |
| Personal data | An account-deletion request anonymises the profile while preserving booking history (FR-04) |

## Never commit

`.env`, `deploy/.env.prod`, `*.tfstate`, `secrets.auto.tfvars`, private keys, the DuckDNS token,
or screenshots containing a token. `.gitignore` blocks these paths. If one is committed anyway,
tell the repository owner at once so the credential can be rotated — removing it in a later
commit does not make it safe.
