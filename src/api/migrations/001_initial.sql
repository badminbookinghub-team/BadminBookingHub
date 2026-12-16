-- 001_initial: Must-have schema of PA3 §5.2 after the BCNF decomposition of §5.3.2 (DECISIONS D-04),
-- with the indexes of §5.3.4. deposit_payments / deposit_refunds (F08/F09) are not migrated (D-09).

CREATE EXTENSION IF NOT EXISTS btree_gist; -- ADR-001: exclusion constraint on (court_id, time_range)

-- users: accounts of Players, Staff and Admins (FR-01 – FR-04, FR-24, BR-32 – BR-39)
CREATE TABLE users (
  user_id               UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name             VARCHAR(120) NULL CHECK (full_name IS NULL OR btrim(full_name) <> ''),
  phone_number          VARCHAR(10)  NULL CHECK (phone_number ~ '^0[0-9]{9}$'),
  email                 VARCHAR(255) NULL CHECK (email = lower(btrim(email))),
  password_hash         CHAR(60)     NOT NULL,
  role                  VARCHAR(16)  NOT NULL DEFAULT 'PLAYER' CHECK (role IN ('PLAYER', 'STAFF', 'ADMIN')),
  consent_at            TIMESTAMPTZ  NULL,
  locked_until          TIMESTAMPTZ  NULL,
  deletion_requested_at TIMESTAMPTZ  NULL,
  deleted_at            TIMESTAMPTZ  NULL,
  created_at            TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CONSTRAINT uq_users_email_active UNIQUE (email),
  CONSTRAINT chk_users_anonymized_pii CHECK (
    (deleted_at IS NULL AND full_name IS NOT NULL AND phone_number IS NOT NULL AND email IS NOT NULL)
    OR (deleted_at IS NOT NULL AND full_name IS NULL AND phone_number IS NULL AND email IS NULL)
  )
);

-- sessions: server-side login sessions (ADR-003); expires_at = created_at + 24 h is derived (NFR-16)
CREATE TABLE sessions (
  session_id UUID        PRIMARY KEY,
  user_id    UUID        NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at   TIMESTAMPTZ NULL CHECK (ended_at IS NULL OR ended_at >= created_at)
);

-- login_attempts: failed logins for the 10-in-15-minutes lock (NFR-04)
CREATE TABLE login_attempts (
  user_id      UUID        NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, attempted_at)
);

-- courts: badminton courts and their opening hours (FR-05, FR-19 – FR-21, BR-01, BR-14)
CREATE TABLE courts (
  court_id     UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  name         VARCHAR(100) NOT NULL UNIQUE CHECK (btrim(name) <> ''),
  location     VARCHAR(150) NOT NULL CHECK (btrim(location) <> ''),
  capacity     SMALLINT     NOT NULL CHECK (capacity > 0),
  surface_type VARCHAR(80)  NOT NULL CHECK (btrim(surface_type) <> ''),
  status       VARCHAR(16)  NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
  open_time    TIME         NOT NULL DEFAULT '05:00',
  close_time   TIME         NOT NULL DEFAULT '23:00',
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CHECK (close_time > open_time)
);

-- price_lists: hourly rate per court and price band (FR-22, BR-15 – BR-17); even rates per PA3 §8 (D-05)
CREATE TABLE price_lists (
  court_id        UUID        NOT NULL REFERENCES courts (court_id) ON DELETE RESTRICT,
  price_band      VARCHAR(16) NOT NULL CHECK (price_band IN ('NORMAL', 'PEAK', 'WEEKEND')),
  hourly_rate_vnd INTEGER     NOT NULL CHECK (hourly_rate_vnd > 0 AND hourly_rate_vnd % 2 = 0),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (court_id, price_band)
);

-- public_holidays: dates charged at the Weekend rate (FR-23, BR-15)
CREATE TABLE public_holidays (
  holiday_date DATE         PRIMARY KEY,
  name         VARCHAR(120) NULL,
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- booking_settings: one row with every booking-policy value (G2, FR-25, FR-32)
CREATE TABLE booking_settings (
  settings_id               SMALLINT    PRIMARY KEY DEFAULT 1 CHECK (settings_id = 1),
  advance_window_days       SMALLINT    NOT NULL DEFAULT 14  CHECK (advance_window_days >= 1),
  quota_minutes             SMALLINT    NOT NULL DEFAULT 600 CHECK (quota_minutes >= 60 AND quota_minutes % 30 = 0),
  cancellation_deadline_min SMALLINT    NOT NULL DEFAULT 360 CHECK (cancellation_deadline_min >= 0),
  lead_time_minutes         SMALLINT    NOT NULL DEFAULT 30  CHECK (lead_time_minutes >= 0),
  min_duration_minutes      SMALLINT    NOT NULL DEFAULT 60  CHECK (min_duration_minutes >= 30 AND min_duration_minutes % 30 = 0),
  slot_minutes              SMALLINT    NOT NULL DEFAULT 30  CHECK (slot_minutes = 30),
  check_in_opens_before_min SMALLINT    NOT NULL DEFAULT 15  CHECK (check_in_opens_before_min >= 0),
  check_in_closes_after_min SMALLINT    NOT NULL DEFAULT 25  CHECK (check_in_closes_after_min >= 0),
  peak_start                TIME        NOT NULL DEFAULT '17:00',
  peak_end                  TIME        NOT NULL DEFAULT '21:00',
  deposit_rate_percent      SMALLINT    NOT NULL DEFAULT 30  CHECK (deposit_rate_percent BETWEEN 1 AND 100),
  holding_minutes           SMALLINT    NOT NULL DEFAULT 10  CHECK (holding_minutes >= 1),
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (peak_end > peak_start)
);

INSERT INTO booking_settings (settings_id) VALUES (1);

-- bookings: online and walk-in bookings in one table, told apart by channel (PA3 §5.2, BR-04)
CREATE TABLE bookings (
  booking_id         UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  court_id           UUID         NOT NULL REFERENCES courts (court_id) ON DELETE RESTRICT,
  channel            VARCHAR(16)  NOT NULL CHECK (channel IN ('ONLINE', 'WALK_IN')),
  player_id          UUID         NULL REFERENCES users (user_id) ON DELETE RESTRICT,
  created_by         UUID         NOT NULL REFERENCES users (user_id) ON DELETE RESTRICT,
  time_range         TSTZRANGE    NOT NULL,
  total_price_vnd    INTEGER      NOT NULL CHECK (total_price_vnd >= 0),
  status             VARCHAR(20)  NOT NULL CHECK (
    status IN ('PENDING_PAYMENT', 'BOOKED', 'CHECKED_IN', 'COMPLETED', 'CANCELLED', 'NO_SHOW')
  ),
  hold_expires_at    TIMESTAMPTZ  NULL,
  walk_in_full_name  VARCHAR(120) NULL,
  walk_in_phone      VARCHAR(10)  NULL CHECK (walk_in_phone ~ '^0[0-9]{9}$'),
  walk_in_consent_at TIMESTAMPTZ  NULL,
  created_at         TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CONSTRAINT chk_bookings_channel_owner CHECK (
    (channel = 'ONLINE' AND player_id IS NOT NULL AND created_by = player_id
      AND walk_in_full_name IS NULL AND walk_in_phone IS NULL AND walk_in_consent_at IS NULL)
    OR (channel = 'WALK_IN' AND player_id IS NULL
      AND walk_in_full_name IS NOT NULL AND walk_in_phone IS NOT NULL AND walk_in_consent_at IS NOT NULL)
  ),
  -- BR-02: half-open, starts on :00/:30, at least 60 minutes, multiple of 30 minutes.
  -- UTC is used for the minute/second test; Asia/Ho_Chi_Minh is a whole-hour offset (spec 01 §3).
  CONSTRAINT chk_bookings_time_grid CHECK (
    lower_inc(time_range) AND NOT upper_inc(time_range)
    AND NOT lower_inf(time_range) AND NOT upper_inf(time_range)
    AND EXTRACT(MINUTE FROM lower(time_range) AT TIME ZONE 'UTC') IN (0, 30)
    AND EXTRACT(SECOND FROM lower(time_range) AT TIME ZONE 'UTC') = 0
    AND upper(time_range) - lower(time_range) >= INTERVAL '60 minutes'
    AND EXTRACT(EPOCH FROM upper(time_range) - lower(time_range))::BIGINT % 1800 = 0
  ),
  CONSTRAINT chk_bookings_hold CHECK (
    hold_expires_at IS NULL OR (channel = 'ONLINE' AND hold_expires_at > created_at)
  ),
  -- ADR-001, BR-03, BR-04, NFR-12: no two active bookings of one court overlap.
  CONSTRAINT excl_bookings_no_overlap EXCLUDE USING gist (court_id WITH =, time_range WITH &&)
    WHERE (status IN ('PENDING_PAYMENT', 'BOOKED', 'CHECKED_IN'))
);

-- booking_cancellations: who cancelled, when and why (BR-28)
CREATE TABLE booking_cancellations (
  booking_id   UUID        PRIMARY KEY REFERENCES bookings (booking_id) ON DELETE CASCADE,
  cancelled_by UUID        NULL REFERENCES users (user_id) ON DELETE RESTRICT,
  reason       VARCHAR(24) NOT NULL CHECK (
    reason IN ('PLAYER_ONLINE', 'CUSTOMER_REQUEST', 'VENUE_PROBLEM', 'DEPOSIT_NOT_PAID')
  ),
  cancelled_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_cancellations_actor CHECK ((cancelled_by IS NULL) = (reason = 'DEPOSIT_NOT_PAID'))
);

-- Indexes of PA3 §5.3.4
CREATE INDEX idx_bookings_day ON bookings USING gist (time_range);
CREATE INDEX idx_bookings_player ON bookings (player_id) INCLUDE (status, time_range)
  WHERE player_id IS NOT NULL;
CREATE INDEX idx_bookings_due_complete ON bookings (status) WHERE status = 'CHECKED_IN';
CREATE INDEX idx_bookings_pending_expiry ON bookings (hold_expires_at) WHERE status = 'PENDING_PAYMENT';
CREATE INDEX idx_users_role_active ON users (role) WHERE deleted_at IS NULL;
CREATE INDEX idx_users_deletion_requests ON users (deletion_requested_at)
  WHERE deletion_requested_at IS NOT NULL;
CREATE INDEX idx_sessions_active_user ON sessions (user_id) WHERE ended_at IS NULL;
