CREATE TABLE IF NOT EXISTS settings (
  name TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY,
  details_enc TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  consent_at INTEGER NOT NULL,
  consent_version TEXT NOT NULL,
  dedupe TEXT NOT NULL UNIQUE
);
CREATE INDEX IF NOT EXISTS leads_created ON leads(created_at DESC);
CREATE INDEX IF NOT EXISTS leads_dedupe ON leads(dedupe, created_at);
CREATE TABLE IF NOT EXISTS rate_limits (
  bucket TEXT PRIMARY KEY,
  hits INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS rate_expires ON rate_limits(expires);
