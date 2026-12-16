// NFR-02 (PA4 Table 2.3-B): 20 concurrent users for 5 minutes on the booking API, verifying the
// booking result; p95 < 3 s and error rate < 1 %. Spec 18 §7, D-33.
// VU n logs in as player<n>. Each iteration quotes, books (201, BOOKED) and cancels its own
// (court, date, 06:00 – 07:00) slot 2 – 8 days ahead: slots never conflict, the start is past
// the 6-hour cancellation deadline and the quota never fills.
import http from 'k6/http';
import { check, fail, sleep } from 'k6';
import exec from 'k6/execution';
import { API, activeCourts, addDays, jsonParams, login, venueToday } from './lib.js';

const VUS = Number(__ENV.VUS || 20);

export const options = {
  scenarios: {
    nfr02: { executor: 'constant-vus', vus: VUS, duration: __ENV.DURATION || '5m' },
  },
  thresholds: {
    'http_req_duration{api:booking}': ['p(95)<3000'],
    'http_req_failed{api:booking}': ['rate<0.01'],
    'checks{step:booking}': ['rate>0.99'],
  },
};

export function setup() {
  const courts = activeCourts().slice(0, 3);
  if (courts.length * 7 < VUS)
    fail(`need ${VUS} distinct slots; only ${courts.length} active courts`);
  return { today: venueToday(), courtIds: courts.map((c) => c.id) };
}

let loggedIn = false;

export default function (data) {
  const n = exec.vu.idInTest; // 1 … VUS
  if (!loggedIn) {
    login(`player${n}@example.com`);
    loggedIn = true;
  }
  const i = n - 1;
  const slot = {
    courtId: data.courtIds[i % data.courtIds.length],
    date: addDays(data.today, 2 + Math.floor(i / data.courtIds.length)),
    startTime: '06:00',
    endTime: '07:00',
  };

  const quote = http.post(
    `${API}/bookings/quote`,
    JSON.stringify(slot),
    jsonParams({ api: 'quote' }),
  );
  if (!check(quote, { 'quote 200': (r) => r.status === 200 })) {
    sleep(1);
    return;
  }

  const booking = http.post(
    `${API}/bookings`,
    JSON.stringify({ ...slot, expectedPriceVnd: quote.json('quote.totalPriceVnd') }),
    jsonParams({ api: 'booking' }),
  );
  const booked = check(
    booking,
    {
      'booking 201': (r) => r.status === 201,
      'booking BOOKED': (r) => r.status === 201 && r.json('booking.status') === 'BOOKED',
    },
    { step: 'booking' },
  );
  if (booked) {
    const cancel = http.post(
      `${API}/me/bookings/${booking.json('booking.id')}/cancel`,
      null,
      jsonParams({ api: 'cancel' }),
    );
    check(cancel, {
      'cancel 200': (r) => r.status === 200 && r.json('booking.status') === 'CANCELLED',
    });
  }
  sleep(1);
}
