-- One private library per account, independent of the current door. Losing
-- a claim preserves the library. Account deletion removes it.
CREATE TABLE bedroom_layouts (
  player_id INTEGER PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  designs TEXT NOT NULL CHECK (json_valid(designs)
    AND json_array_length(designs, '$.slots') BETWEEN 1 AND 3
    AND json_extract(designs, '$.active') BETWEEN 0 AND json_array_length(designs, '$.slots') - 1)
);

-- Keep the saved designs out of a later claim until the owner explicitly
-- selects one. A swap's temporary deletion is inside main_room_transfer.
CREATE TRIGGER bedroom_layout_release AFTER DELETE ON main_room_claims
WHEN NOT EXISTS (SELECT 1 FROM main_room_transfers WHERE player_id = OLD.player_id)
BEGIN
  UPDATE bedroom_layouts SET version = lower(hex(randomblob(16))),
    designs = json_set(designs, '$.retained', 1) WHERE player_id = OLD.player_id;
END;
CREATE TRIGGER bedroom_layout_replace AFTER UPDATE OF player_id ON main_room_claims
WHEN OLD.player_id <> NEW.player_id
BEGIN
  UPDATE bedroom_layouts SET version = lower(hex(randomblob(16))),
    designs = json_set(designs, '$.retained', 1) WHERE player_id = OLD.player_id;
END;
