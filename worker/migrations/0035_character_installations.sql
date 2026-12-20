-- One cursor for the App, one global budget for unsigned discovery nudges.
CREATE TABLE character_app_scan (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  page INTEGER NOT NULL DEFAULT 1,
  nudged_at INTEGER NOT NULL DEFAULT 0,
  scanned_at INTEGER NOT NULL DEFAULT 0
);
INSERT INTO character_app_scan (singleton) VALUES (1);

-- Only after GitHub verifies a public personal repository and its manifest.
-- Account erasure leaves just the installation number and check time so the
-- same grant cannot silently recreate an account. Uninstall removes it.
CREATE TABLE character_installations (
  installation_id INTEGER PRIMARY KEY,
  player_id INTEGER UNIQUE REFERENCES players(id) ON DELETE SET NULL,
  checked_at INTEGER NOT NULL
);
CREATE INDEX character_installations_checked ON character_installations(checked_at);
