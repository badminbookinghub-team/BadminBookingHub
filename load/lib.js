// Shared helpers for the k6 scripts (spec 18 §7). Runs inside k6, not Node.
import http from 'k6/http';

export const BASE_URL = (__ENV.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
export const API = `${BASE_URL}/api/v1`;
/** PA4 Table 2.5-B: password of every seed account (test environments only). */
export const SEED_PASSWORD = __ENV.SEED_PASSWORD || 'abc12345';
export const ADMIN_EMAIL = __ENV.ADMIN_EMAIL || 'admin@example.com';
export const ADMIN_PASSWORD = __ENV.ADMIN_PASSWORD || SEED_PASSWORD;

/** State-changing requests must carry the application Origin (CSRF guard, D-07). */
export function jsonParams(tags) {
  return {
    headers: { 'Content-Type': 'application/json', Origin: BASE_URL },
    tags: tags || {},
  };
}

/** Logs in; k6 keeps the session cookie in the VU's cookie jar. Throws on failure. */
export function login(email, password) {
  const res = http.post(
    `${API}/auth/login`,
    JSON.stringify({ email, password: password || SEED_PASSWORD }),
    jsonParams({ api: 'login' }),
  );
  if (res.status !== 200) {
    throw new Error(`login ${email} failed: ${res.status} ${res.body}`);
  }
  return res;
}

/** Venue date (YYYY-MM-DD) plus n days; dates are plain calendar arithmetic in UTC. */
export function addDays(isoDate, n) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const hhmm = (hour) => `${String(hour).padStart(2, '0')}:00`;

/** Today in the venue time zone, from the public policy endpoint (D-30). */
export function venueToday() {
  const res = http.get(`${API}/booking-policy`, { tags: { api: 'setup' } });
  if (res.status !== 200) throw new Error(`booking-policy failed: ${res.status}`);
  return res.json('policy.today');
}

/** Active seed courts by name order (GET /courts is public). */
export function activeCourts() {
  const res = http.get(`${API}/courts`, { tags: { api: 'setup' } });
  if (res.status !== 200) throw new Error(`courts failed: ${res.status}`);
  return res
    .json('courts')
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name));
}
