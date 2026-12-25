-- The same tables functions/_lib/store.ts creates on first use. Only needed if
-- you'd rather set the database up by hand in the Cloudflare D1 console.
CREATE TABLE IF NOT EXISTS subscribers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  first_name TEXT,
  city TEXT,
  consent_text TEXT NOT NULL,
  consent_version TEXT NOT NULL,
  source TEXT,
  unsubscribe_token TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
  );

CREATE TABLE IF NOT EXISTS shop_applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shop_name TEXT NOT NULL,
  website TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  email TEXT NOT NULL,
  city TEXT NOT NULL,
  sells TEXT NOT NULL,
  instagram TEXT,
  on_shopify TEXT,
  price_range TEXT,
  sizes TEXT,
  physical_shop TEXT,
  notes TEXT,
  listing_consent_text TEXT NOT NULL,
  contact_consent_text TEXT NOT NULL,
  consent_version TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
  );

CREATE TABLE IF NOT EXISTS submission_log (
  key TEXT NOT NULL,
  created_at INTEGER NOT NULL
  );

CREATE INDEX IF NOT EXISTS submission_log_key ON submission_log (key, created_at);

CREATE TABLE IF NOT EXISTS survey_answers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  question_id TEXT NOT NULL,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  page TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS account_data (
  user_id TEXT NOT NULL,
  store TEXT NOT NULL,
  rev INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (user_id, store)
);

-- Shroo's own sign-in (functions/_lib/auth.ts).
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  created_at INTEGER NOT NULL,
  last_sign_in INTEGER,
  source TEXT NOT NULL DEFAULT 'shroo'
);
-- Added later (store.ts MIGRATIONS): 0 = signed in with just an email, 1 = proved it with a code.
ALTER TABLE users ADD COLUMN verified INTEGER NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS sign_in_codes (
  email TEXT PRIMARY KEY COLLATE NOCASE,
  code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  sent_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id);
CREATE TABLE IF NOT EXISTS shop_emails_sent (
  shop_id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  sent_at INTEGER NOT NULL
);

-- Anonymous daily counters for /api/admin/stats (functions/_lib/stats.ts).
CREATE TABLE IF NOT EXISTS stats_daily (
  day TEXT NOT NULL,
  kind TEXT NOT NULL,
  shop TEXT NOT NULL DEFAULT '',
  n INTEGER NOT NULL DEFAULT 0,
  items INTEGER NOT NULL DEFAULT 0,
  value_minor INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, kind, shop)
);

CREATE TABLE IF NOT EXISTS stats_searches (
  day TEXT NOT NULL,
  term TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, term)
);

-- Only for browsers that said yes to the counting cookie (functions/_lib/stats.ts).
CREATE TABLE IF NOT EXISTS stats_browsers (
  id TEXT PRIMARY KEY,
  first_day TEXT NOT NULL,
  last_day TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS stats_journeys (
  day TEXT NOT NULL,
  id TEXT NOT NULL,
  visits INTEGER NOT NULL DEFAULT 0,
  searched INTEGER NOT NULL DEFAULT 0,
  viewed INTEGER NOT NULL DEFAULT 0,
  saved INTEGER NOT NULL DEFAULT 0,
  clicked INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, id)
);
