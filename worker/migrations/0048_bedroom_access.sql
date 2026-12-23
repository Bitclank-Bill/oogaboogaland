-- GitHub user IDs verified for the built-in rooms in scene-hub.js. Keep the
-- assignment across a rename. A prior repository claim takes precedence.
CREATE TABLE bedroom_legacy (
  player_id INTEGER PRIMARY KEY,
  room_key TEXT NOT NULL UNIQUE
);
INSERT INTO bedroom_legacy VALUES
  (289396684, '0,-7,23.25'),              -- HQ 4
  (185141343, '10.065472,-12.5,14.922676'), -- B1 6
  (85768073, '-3.434562,-12.5,17.669289');  -- B1 8

CREATE VIEW bedroom_owners AS
  SELECT m.player_id, m.room_key FROM main_room_claims m
    WHERE NOT EXISTS (SELECT 1 FROM main_room_holds WHERE room_key = m.room_key)
  UNION ALL
  SELECT l.player_id, l.room_key FROM bedroom_legacy l
    WHERE NOT EXISTS (SELECT 1 FROM main_room_claims WHERE player_id = l.player_id);

-- A move can delete and reinsert a claim in one statement. The grant
-- belongs to the two accounts, independent of either current door.
CREATE TABLE bedroom_guests (
  owner INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  guest INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  PRIMARY KEY(owner, guest),
  CHECK (owner <> guest)
);
CREATE INDEX bedroom_guest ON bedroom_guests(guest);
