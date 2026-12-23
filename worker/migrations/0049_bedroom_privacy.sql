-- Private preferences follow the owner through a move. No visitor or chat log.
CREATE TABLE bedroom_privacy (
  player_id INTEGER PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  locked INTEGER NOT NULL DEFAULT 0 CHECK (locked IN (0,1)),
  dnd INTEGER NOT NULL DEFAULT 0 CHECK (dnd IN (0,1)),
  suspend INTEGER NOT NULL DEFAULT 0 CHECK (suspend IN (0,1)),
  away INTEGER NOT NULL DEFAULT 1 CHECK (away IN (0,1)),
  pane INTEGER NOT NULL DEFAULT 0 CHECK (pane IN (0,1))
);
CREATE TRIGGER privacy_withdraw AFTER DELETE ON main_room_claims
WHEN NOT EXISTS (SELECT 1 FROM main_room_transfers WHERE source = OLD.room_key AND player_id = OLD.player_id)
BEGIN DELETE FROM bedroom_privacy WHERE player_id = OLD.player_id; END;
CREATE TRIGGER privacy_replace AFTER UPDATE OF player_id ON main_room_claims
WHEN NEW.player_id <> OLD.player_id
BEGIN DELETE FROM bedroom_privacy WHERE player_id = OLD.player_id; END;
