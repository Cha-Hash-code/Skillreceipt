-- SkillReceipt v37 member accounts (Cloudflare D1, binding name ACCOUNTS_DB).
-- Apply once:  npx wrangler d1 execute skillreceipt-accounts --remote --file=migrations/0001_accounts_v37.sql
-- No passwords are stored anywhere: sign-in is by one-time email link only.
-- Tokens and session ids are stored as SHA-256 hashes, never raw.

CREATE TABLE IF NOT EXISTS users (
  id                TEXT PRIMARY KEY,               -- random 16-byte hex
  email             TEXT NOT NULL UNIQUE,           -- lower-cased
  name              TEXT,
  age_band          TEXT CHECK (age_band IN ('13-17','18+') OR age_band IS NULL),
  terms_version     TEXT,
  terms_accepted_at INTEGER,
  terms_method      TEXT,
  email_opt_in      INTEGER NOT NULL DEFAULT 0,     -- ticked at sign-up; alerts still need double opt-in
  profile           TEXT NOT NULL DEFAULT '{}',     -- path / field / job picked in onboarding (JSON)
  created_at        INTEGER NOT NULL,
  updated_at        INTEGER NOT NULL,
  last_login_at     INTEGER
);

CREATE TABLE IF NOT EXISTS login_tokens (
  token_hash  TEXT PRIMARY KEY,
  email       TEXT NOT NULL,
  purpose     TEXT NOT NULL DEFAULT 'login',        -- 'login' | 'alerts_confirm'
  user_id     TEXT,
  meta        TEXT NOT NULL DEFAULT '{}',           -- sign-up fields captured before the link is opened
  created_at  INTEGER NOT NULL,
  expires_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS login_tokens_exp ON login_tokens (expires_at);

CREATE TABLE IF NOT EXISTS sessions (
  id_hash     TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at  INTEGER NOT NULL,
  expires_at  INTEGER NOT NULL,
  user_agent  TEXT
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id);

CREATE TABLE IF NOT EXISTS saved_roadmaps (
  user_id     TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  item_key    TEXT NOT NULL,                        -- O*NET code + optional variant / combo key
  code        TEXT NOT NULL,
  variant     TEXT,
  title       TEXT,
  data        TEXT NOT NULL DEFAULT '{}',
  created_at  INTEGER NOT NULL,
  PRIMARY KEY (user_id, item_key)
);

CREATE TABLE IF NOT EXISTS tracker_items (           -- application tracker (Plus)
  user_id     TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  id          TEXT NOT NULL,
  status      TEXT,
  data        TEXT NOT NULL DEFAULT '{}',           -- company, role, link, dates, notes
  updated_at  INTEGER NOT NULL,
  PRIMARY KEY (user_id, id)
);

CREATE TABLE IF NOT EXISTS reminders (               -- certification & license reminders (Plus)
  user_id     TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  id          TEXT NOT NULL,
  title       TEXT NOT NULL,
  due_date    TEXT,                                 -- YYYY-MM-DD
  data        TEXT NOT NULL DEFAULT '{}',           -- issuer, credential no. last 4 only, notes, lead days
  updated_at  INTEGER NOT NULL,
  PRIMARY KEY (user_id, id)
);
CREATE INDEX IF NOT EXISTS reminders_due ON reminders (due_date);

CREATE TABLE IF NOT EXISTS alert_subscriptions (     -- job alerts (data model; sender is a separate scheduled job)
  user_id       TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  roles         TEXT NOT NULL DEFAULT '[]',         -- [{c, v, t}]
  locations     TEXT NOT NULL DEFAULT '[]',         -- ["Columbus, OH", "remote"]
  freq          TEXT NOT NULL DEFAULT 'weekly' CHECK (freq IN ('daily','weekly')),
  interns       INTEGER NOT NULL DEFAULT 0,
  news          TEXT NOT NULL DEFAULT '{}',         -- field newsletters {topic: 'weekly'|'monthly'}
  status        TEXT NOT NULL DEFAULT 'off' CHECK (status IN ('off','pending','confirmed')),
  requested_at  INTEGER,
  confirmed_at  INTEGER,
  unsub_at      INTEGER,
  last_sent_at  INTEGER,
  updated_at    INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS alerts_due ON alert_subscriptions (status, freq, last_sent_at);

CREATE TABLE IF NOT EXISTS email_suppressions (      -- hard bounces, complaints, unsubscribe-all
  email       TEXT PRIMARY KEY,
  reason      TEXT NOT NULL,
  created_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS rate_limits (
  key         TEXT PRIMARY KEY,
  until       INTEGER NOT NULL
);
