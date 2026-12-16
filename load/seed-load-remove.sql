-- Removes exactly the rows of seed-load.sql (spec 18 §7): they carry created_at = 2000-01-01.
-- Their booking_cancellations rows go with them (ON DELETE CASCADE).
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f load/seed-load-remove.sql
DELETE FROM bookings WHERE created_at = TIMESTAMPTZ '2000-01-01 00:00:00+00';
