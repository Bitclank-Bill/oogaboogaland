-- A newer read supersedes all outstanding work for this account, including
-- delayed responses from a former installation. No repository content here.
ALTER TABLE character_repos ADD COLUMN sync_id TEXT;
ALTER TABLE character_repos ADD COLUMN check_day INTEGER NOT NULL DEFAULT 0;
ALTER TABLE character_repos ADD COLUMN check_count INTEGER NOT NULL DEFAULT 0;
