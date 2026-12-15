-- NFR-12 / AC-03.5 database check after load/nfr12-concurrency.js (spec 18 §7).
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -v first_date=YYYY-MM-DD -f load/verify-nfr12.sql
-- first_date: the first NFR-12 date the k6 run printed (today + 2 days).

-- 1. Overlapping active bookings on any court: must be 0.
SELECT count(*) AS overlapping_active_pairs
  FROM bookings a
  JOIN bookings b
    ON a.court_id = b.court_id AND a.booking_id < b.booking_id AND a.time_range && b.time_range
 WHERE a.status IN ('PENDING_PAYMENT', 'BOOKED', 'CHECKED_IN')
   AND b.status IN ('PENDING_PAYMENT', 'BOOKED', 'CHECKED_IN');

-- 2. Active bookings per NFR-12 interval on "Sân 01": every row must show exactly 1.
WITH intervals AS (
  SELECT k,
         tstzrange(
           ((:'first_date')::date + (k / 14) + make_time(8 + k % 14, 0, 0)) AT TIME ZONE 'Asia/Ho_Chi_Minh',
           ((:'first_date')::date + (k / 14) + make_time(9 + k % 14, 0, 0)) AT TIME ZONE 'Asia/Ho_Chi_Minh',
           '[)') AS r
    FROM generate_series(0, 29) AS k
)
SELECT i.k AS interval_no,
       lower(i.r) AT TIME ZONE 'Asia/Ho_Chi_Minh' AS starts_at,
       count(b.booking_id) AS active_bookings
  FROM intervals i
  JOIN courts c ON c.name = 'Sân 01'
  LEFT JOIN bookings b
    ON b.court_id = c.court_id AND b.time_range = i.r
   AND b.status IN ('PENDING_PAYMENT', 'BOOKED', 'CHECKED_IN')
 GROUP BY i.k, i.r
 ORDER BY i.k;

-- 3. Summary: intervals whose count is not exactly 1 (must be 0).
WITH intervals AS (
  SELECT tstzrange(
           ((:'first_date')::date + (k / 14) + make_time(8 + k % 14, 0, 0)) AT TIME ZONE 'Asia/Ho_Chi_Minh',
           ((:'first_date')::date + (k / 14) + make_time(9 + k % 14, 0, 0)) AT TIME ZONE 'Asia/Ho_Chi_Minh',
           '[)') AS r
    FROM generate_series(0, 29) AS k
)
SELECT count(*) AS intervals_not_exactly_one
  FROM (
    SELECT i.r, count(b.booking_id) AS n
      FROM intervals i
      JOIN courts c ON c.name = 'Sân 01'
      LEFT JOIN bookings b
        ON b.court_id = c.court_id AND b.time_range = i.r
       AND b.status IN ('PENDING_PAYMENT', 'BOOKED', 'CHECKED_IN')
     GROUP BY i.r
  ) t
 WHERE n <> 1;
