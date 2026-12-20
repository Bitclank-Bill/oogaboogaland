-- OBL assigns an existing door to a verified player and repository. A handoff
-- is a deletion and a new assignment, never a transfer of the old decoration.
CREATE TABLE main_room_claims (
  room_key TEXT PRIMARY KEY NOT NULL,
  player_id INTEGER NOT NULL UNIQUE REFERENCES character_repos(player_id) ON DELETE CASCADE,
  repo_id INTEGER NOT NULL UNIQUE,
  layout TEXT CHECK (layout IS NULL OR length(CAST(layout AS BLOB)) <= 2048)
);
