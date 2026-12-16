// NFR-12 / AC-03.5 (PA4 Table 2.3-B): 20 Players request the same court interval at the same
// moment, over 30 intervals; each interval must end with exactly one booking. Spec 18 §7, D-33.
// VU n = player<n> (n = 1 … 20). Interval k (0 … 29) on "Sân 01": day today+2+floor(k/14),
// 08:00 + (k mod 14) for 60 minutes. Round k starts at the same wall-clock instant for every VU.
// setup() raises the quota to 1,800 minutes so every Player stays eligible for all 30
// intervals; teardown() restores the previous policy. Run verify-nfr12.sql afterwards.
import http from 'k6/http';
import { check, fail, sleep } from 'k6';
import exec from 'k6/execution';
import { Counter } from 'k6/metrics';
import {
  ADMIN_EMAIL,
  ADMIN_PASSWORD,
  API,
  activeCourts,
  addDays,
  hhmm,
  jsonParams,
  login,
  venueToday,
} from './lib.js';

const PLAYERS = 20;
const INTERVALS = 30;
const ROUND_SECONDS = Number(__ENV.ROUND_SECONDS || 3);
const START_DELAY_SECONDS = Number(__ENV.START_DELAY_SECONDS || 15);
const COURT_NAME = __ENV.COURT_NAME || 'Sân 01';
const NFR12_QUOTA_MINUTES = 1800;

const created = new Counter('nfr12_created');
const conflicts = new Counter('nfr12_conflicts');
const unexpected = new Counter('nfr12_unexpected');

export const options = {
  setupTimeout: '120s',
  scenarios: {
    nfr12: {
      executor: 'per-vu-iterations',
      vus: PLAYERS,
      iterations: 1,
      maxDuration: `${START_DELAY_SECONDS + INTERVALS * ROUND_SECONDS + 60}s`,
    },
  },
  thresholds: {
    nfr12_created: [`count==${INTERVALS}`],
    nfr12_conflicts: [`count==${INTERVALS * (PLAYERS - 1)}`],
    nfr12_unexpected: ['count==0'],
  },
};

function interval(firstDate, k) {
  const hour = 8 + (k % 14);
  return {
    date: addDays(firstDate, Math.floor(k / 14)),
    startTime: hhmm(hour),
    endTime: hhmm(hour + 1),
  };
}

function putSettings(values) {
  const res = http.put(
    `${API}/admin/settings`,
    JSON.stringify(values),
    jsonParams({ api: 'setup' }),
  );
  if (res.status !== 200) fail(`PUT /admin/settings failed: ${res.status} ${res.body}`);
}

export function setup() {
  const firstDate = addDays(venueToday(), 2);
  const court = activeCourts().find((c) => c.name === COURT_NAME);
  if (!court) fail(`court "${COURT_NAME}" is not active`);

  login(ADMIN_EMAIL, ADMIN_PASSWORD);
  const previous = http.get(`${API}/admin/settings`, { tags: { api: 'setup' } }).json('settings');
  putSettings({
    advanceWindowDays: previous.advanceWindowDays,
    quotaMinutes: NFR12_QUOTA_MINUTES,
    cancellationDeadlineMinutes: previous.cancellationDeadlineMinutes,
  });
  http.post(`${API}/auth/logout`, null, jsonParams({ api: 'setup' }));

  // Prices are quoted once beforehand (quotes have no side effects), so every request in a
  // round is a bare POST /bookings.
  login('player1@example.com');
  const slots = [];
  for (let k = 0; k < INTERVALS; k += 1) {
    const slot = { courtId: court.id, ...interval(firstDate, k) };
    const quote = http.post(
      `${API}/bookings/quote`,
      JSON.stringify(slot),
      jsonParams({ api: 'setup' }),
    );
    if (quote.status !== 200) fail(`interval ${k} is not free: ${quote.status} ${quote.body}`);
    slots.push({ ...slot, expectedPriceVnd: quote.json('quote.totalPriceVnd') });
  }
  http.post(`${API}/auth/logout`, null, jsonParams({ api: 'setup' }));

  console.log(`NFR-12 first_date=${firstDate} court=${court.name}`);
  return {
    previous: {
      advanceWindowDays: previous.advanceWindowDays,
      quotaMinutes: previous.quotaMinutes,
      cancellationDeadlineMinutes: previous.cancellationDeadlineMinutes,
    },
    slots,
    startAt: Date.now() + START_DELAY_SECONDS * 1000,
  };
}

export default function (data) {
  const n = exec.vu.idInTest;
  login(`player${n}@example.com`);
  for (let k = 0; k < data.slots.length; k += 1) {
    const wait = data.startAt + k * ROUND_SECONDS * 1000 - Date.now();
    if (wait > 0) sleep(wait / 1000);
    const res = http.post(`${API}/bookings`, JSON.stringify(data.slots[k]), {
      ...jsonParams({ api: 'nfr12' }),
      responseCallback: http.expectedStatuses(201, 409),
    });
    if (res.status === 201 && res.json('booking.status') === 'BOOKED') {
      created.add(1);
    } else if (res.status === 409 && res.json('error.code') === 'SLOT_TAKEN') {
      conflicts.add(1);
    } else {
      unexpected.add(1);
      console.error(`interval ${k} player${n}: ${res.status} ${res.body}`);
    }
    check(res, { '201 or SLOT_TAKEN': (r) => r.status === 201 || r.status === 409 });
  }
}

export function teardown(data) {
  login(ADMIN_EMAIL, ADMIN_PASSWORD);
  putSettings(data.previous);
  console.log(`quota restored to ${data.previous.quotaMinutes} minutes`);
}
