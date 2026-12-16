# Load and concurrency tests (spec 18 §7, NFR-01, NFR-02, NFR-12, TR-02)

k6 runs from the `grafana/k6` image, so it needs no install. Every script takes `BASE_URL`, the
application origin (for example `https://badminbookinghub.duckdns.org` or `http://localhost:3000`).
The scripts use the PA4 Table 2.5-B seed accounts (`npm run db:seed`): Admin, and player1 to
player22 with password `abc12345`.

Do not run these on a database that holds real trial data: they need the seed accounts and change
the quota while NFR-12 runs.

## Run book (TR-02)
1. **Agree a window.** No merges to `main` during the run, so no deployment interrupts it.
2. **Back up the database:** `/opt/bbh/backup.sh` on EC2, or `pg_dump -Fc` locally.
3. **Seed the data** (≥ 5,000 past bookings, PA4 Table 2.5-C):
   `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f load/seed-load.sql`
4. **Run the scripts.** Each one ends with a non-zero exit code if a threshold fails.

   ```sh
   k6() { docker run --rm -i --network host -e BASE_URL="$BASE_URL" -e DURATION -v "$PWD/load:/load" grafana/k6 run "/load/$1"; }
   k6 nfr01-search-availability.js   # p95 < 2 s per API, errors < 1 %
   k6 nfr02-booking.js               # p95 < 3 s, errors < 1 %, every booking 201 BOOKED
   k6 nfr12-concurrency.js           # nfr12_created = 30, nfr12_conflicts = 570, nfr12_unexpected = 0
   ```

   `DURATION=30s` gives a short check run. The full runs use the default of 5 minutes.
5. **Check NFR-12 in the database.** Use the first date that the NFR-12 run printed:
   `psql "$DATABASE_URL" -v first_date=YYYY-MM-DD -f load/verify-nfr12.sql`
   The result must show 0 overlapping pairs and exactly 1 active booking per interval.
6. **Clean up.**
   - Delete the seeded bookings: `psql "$DATABASE_URL" -f load/seed-load-remove.sql`.
   - Or restore the backup from step 2.
