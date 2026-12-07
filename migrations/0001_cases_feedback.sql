-- Opt-in case storage and feedback (D1 / SQLite).
-- Nothing here identifies a student: no name, student ID, email, advisor, IP or raw PDF.
-- token_hash is SHA-256 of a random deletion token that only the student's browser holds.
-- Every row carries expires_at (ms since epoch); the Worker deletes expired rows on each write and daily (cron).

CREATE TABLE IF NOT EXISTS cases (
  id          TEXT PRIMARY KEY,
  token_hash  TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  expires_at  INTEGER NOT NULL,
  app_version TEXT NOT NULL,
  lang        TEXT,
  program_id  TEXT,
  goal        TEXT NOT NULL,
  context     TEXT NOT NULL,   -- JSON: the same minimized context sent to the AI (ContextPayload)
  strategies  TEXT NOT NULL,   -- JSON: CompactStrategy[]
  rating      INTEGER CHECK (rating IS NULL OR rating BETWEEN 1 AND 5)
);
CREATE INDEX IF NOT EXISTS cases_token ON cases (token_hash);
CREATE INDEX IF NOT EXISTS cases_expires ON cases (expires_at);
CREATE INDEX IF NOT EXISTS cases_created ON cases (created_at);

CREATE TABLE IF NOT EXISTS feedback (
  id          TEXT PRIMARY KEY,
  token_hash  TEXT,            -- lets the student delete their feedback with the same token
  created_at  INTEGER NOT NULL,
  expires_at  INTEGER NOT NULL,
  app_version TEXT NOT NULL,
  rating      INTEGER CHECK (rating IS NULL OR rating BETWEEN 1 AND 5),
  category    TEXT CHECK (category IS NULL OR category IN ('advice', 'bug', 'request')),
  text        TEXT NOT NULL DEFAULT '',
  major       TEXT,            -- coarse: program code such as "econ-ba", never free text
  step        TEXT,            -- coarse: landing/profile/goal/workspace
  case_id     TEXT             -- set only when the student also opted in to case storage
);
CREATE INDEX IF NOT EXISTS feedback_token ON feedback (token_hash);
CREATE INDEX IF NOT EXISTS feedback_expires ON feedback (expires_at);
CREATE INDEX IF NOT EXISTS feedback_created ON feedback (created_at);
