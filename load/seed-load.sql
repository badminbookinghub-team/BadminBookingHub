-- Load-test data for NFR-01 / NFR-02 (spec 18 §7, PA4 Table 2.5-C, D-33).
-- Needs the PA4 seed accounts and courts (npm run db:seed). Run with:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f load/seed-load.sql
-- Inserts 100 days × 3 active seed courts × 17 one-hour slots (05:00 – 22:00 starts) = 5,100
-- bookings, all in the past, so they never block a test slot, never count towards a quota
-- (BR-06) and stay outside the NFR-12 intervals. Every row carries created_at = 2000-01-01,
-- the marker that seed-load-remove.sql deletes by. A second run inserts nothing.
BEGIN;

CREATE TEMP TABLE load_rows ON COMMIT DROP AS
WITH params AS (
  SELECT TIMESTAMPTZ '2000-01-01 00:00:00+00' AS marker,
         (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS today,
         s.peak_start, s.peak_end
    FROM booking_settings s
),
courts AS (
  SELECT court_id, row_number() OVER (ORDER BY name) AS court_no
    FROM courts
   WHERE name IN ('Sân 01', 'Sân 02', 'Sân 03') AND status = 'ACTIVE'
),
players AS (
  SELECT user_id, row_number() OVER (ORDER BY (substring(email FROM 'player(\d+)@'))::int) - 1 AS player_no
    FROM users
   WHERE email ~ '^player([1-9]|1[0-9]|2[0-2])@example\.com$' AND deleted_at IS NULL
),
slots AS (
  SELECT c.court_id, c.court_no, d AS day_back, h AS start_hour,
         (p.today - d) AS play_date,
         row_number() OVER (ORDER BY d, c.court_no, h) AS n
    FROM params p
   CROSS JOIN courts c
   CROSS JOIN generate_series(1, 100) AS d
   CROSS JOIN generate_series(5, 21) AS h
)
SELECT gen_random_uuid() AS booking_id,
       s.court_id,
       pl.user_id AS player_id,
       tstzrange(
         (s.play_date + make_time(s.start_hour, 0, 0)) AT TIME ZONE 'Asia/Ho_Chi_Minh',
         (s.play_date + make_time(s.start_hour + 1, 0, 0)) AT TIME ZONE 'Asia/Ho_Chi_Minh',
         '[)') AS time_range,
       pr.hourly_rate_vnd AS total_price_vnd,
       CASE WHEN s.n % 10 = 0 THEN 'CANCELLED' WHEN s.n % 10 = 5 THEN 'NO_SHOW' ELSE 'COMPLETED' END AS status,
       p.marker
  FROM slots s
 CROSS JOIN params p
  JOIN players pl ON pl.player_no = s.n % (SELECT count(*) FROM players)
  JOIN price_lists pr ON pr.court_id = s.court_id AND pr.price_band =
       CASE
         WHEN extract(isodow FROM s.play_date) IN (6, 7)
           OR EXISTS (SELECT 1 FROM public_holidays h WHERE h.holiday_date = s.play_date) THEN 'WEEKEND'
         WHEN make_time(s.start_hour, 0, 0) >= p.peak_start
          AND make_time(s.start_hour, 0, 0) < p.peak_end THEN 'PEAK'
         ELSE 'NORMAL'
       END
 WHERE NOT EXISTS (SELECT 1 FROM bookings b WHERE b.created_at = p.marker);

INSERT INTO bookings (booking_id, court_id, channel, player_id, created_by, time_range,
                      total_price_vnd, status, created_at, updated_at)
SELECT booking_id, court_id, 'ONLINE', player_id, player_id, time_range,
       total_price_vnd, status, marker, marker
  FROM load_rows;

INSERT INTO booking_cancellations (booking_id, cancelled_by, reason, cancelled_at)
SELECT booking_id, player_id, 'PLAYER_ONLINE', marker
  FROM load_rows
 WHERE status = 'CANCELLED';

SELECT count(*) AS load_bookings FROM bookings WHERE created_at = TIMESTAMPTZ '2000-01-01 00:00:00+00';

COMMIT;
