// NFR-01 (PA4 Table 2.3-B): 20 concurrent users for 5 minutes on the search and availability
// APIs; per API p95 < 2 s and error rate < 1 %. Spec 18 §7.
//   docker run --rm -i --network host -e BASE_URL=https://<domain> -v "$PWD/load:/load" \
//     grafana/k6 run /load/nfr01-search-availability.js
import http from 'k6/http';
import { check, sleep } from 'k6';
import { API, addDays, venueToday } from './lib.js';

const DAYS = 14;

export const options = {
  scenarios: {
    nfr01: {
      executor: 'constant-vus',
      vus: Number(__ENV.VUS || 20),
      duration: __ENV.DURATION || '5m',
    },
  },
  thresholds: {
    'http_req_duration{api:courts}': ['p(95)<2000'],
    'http_req_duration{api:availability}': ['p(95)<2000'],
    'http_req_failed{api:courts}': ['rate<0.01'],
    'http_req_failed{api:availability}': ['rate<0.01'],
  },
};

export function setup() {
  return { today: venueToday() };
}

export default function (data) {
  const courts = http.get(`${API}/courts`, { tags: { api: 'courts' } });
  check(courts, { 'courts 200': (r) => r.status === 200 });

  const date = addDays(data.today, Math.floor(Math.random() * DAYS));
  const availability = http.get(`${API}/availability?date=${date}`, {
    tags: { api: 'availability' },
  });
  check(availability, {
    'availability 200': (r) => r.status === 200,
    'availability lists courts': (r) => r.status === 200 && r.json('courts').length > 0,
  });
  sleep(1);
}
