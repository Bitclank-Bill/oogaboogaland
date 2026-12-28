-- Transfer grandfathered bedroom assignments into the same permanent claim
-- table used by every other owner. A legacy reservation whose account has
-- never been created stays protected until that identity first signs in.
-- Retain the empty legacy table during mixed Worker versions; it must no
-- longer own a signed-in account's room.
--
-- Do not use the former retirement trigger for this migration: a transfer of
-- the storage representation is not a withdrawal of ownership.
-- Fail closed even if a historical or interrupted write somehow violated
-- the preceding legacy invariants. No hold, backup or existing claim can be
-- consumed just to finish the migration.
CREATE TABLE bedroom_import_guard (ok INTEGER CHECK(ok = 1));
INSERT INTO bedroom_import_guard
SELECT CASE WHEN EXISTS (
  SELECT 1 FROM bedroom_legacy l
  WHERE EXISTS (SELECT 1 FROM main_room_claims c WHERE c.player_id = l.player_id OR c.room_key = l.room_key)
    OR EXISTS (SELECT 1 FROM main_room_holds h WHERE h.player_id = l.player_id OR h.room_key = l.room_key)
    OR EXISTS (SELECT 1 FROM main_room_backups b WHERE b.player_id = l.player_id OR b.room_key = l.room_key)
) THEN 0 ELSE 1 END;
DROP TABLE bedroom_import_guard;

DROP TRIGGER bedroom_retire;
DROP TRIGGER legacy_claim;
DROP TRIGGER legacy_replace;
DROP TRIGGER legacy_hold;
DROP TRIGGER legacy_backup;

-- A missing player is not permission to fabricate an account, a login,
-- or a repository connection. Existing accounts without a repository row
-- may keep their permanent door just like a detached standard claim.
INSERT INTO character_repos (player_id)
SELECT l.player_id FROM bedroom_legacy l JOIN players p ON p.id = l.player_id
WHERE NOT EXISTS (SELECT 1 FROM character_repos r WHERE r.player_id = l.player_id)
  AND NOT EXISTS (SELECT 1 FROM character_pending_erasure e WHERE e.player_id = l.player_id)
ON CONFLICT DO NOTHING;

-- Protect a built-in original as a private named choice, separate from
-- the repository's Home. A previous private library is never overwritten.
CREATE TRIGGER bedroom_import_original AFTER INSERT ON main_room_claims
WHEN EXISTS (SELECT 1 FROM bedroom_legacy l WHERE l.player_id = NEW.player_id AND l.room_key = NEW.room_key)
  AND json_extract(NEW.layout, '$.builtIn') IS NOT NULL
BEGIN
  INSERT OR IGNORE INTO bedroom_layouts(player_id, version, designs)
    VALUES (NEW.player_id, lower(hex(randomblob(16))),
      json_object('source',json_object('format',1,'room',NULL),'active',1,
        'slots',json_array(
          json_object('name','Home','repository','','base',json_object('format',1,'room',NULL),'placements',json('{}')),
          json_object('name',CASE json_extract(NEW.layout,'$.builtIn')
            WHEN 'den' THEN 'The Den' WHEN 'office' THEN 'The Office' ELSE 'Original bedroom' END,
            'base',json_set(NEW.layout,'$.room',NULL),'placements',json('{}')))));
END;

INSERT INTO main_room_claims (room_key, player_id, repo_id, layout)
SELECT l.room_key, l.player_id, r.repo_id, json_object('format',1,'room',l.room_key,'builtIn',
    CASE l.player_id WHEN 185141343 THEN 'den' WHEN 85768073 THEN 'office' WHEN 289396684 THEN 'bedroom' END)
FROM bedroom_legacy l JOIN character_repos r USING(player_id)
WHERE NOT EXISTS (SELECT 1 FROM character_pending_erasure e WHERE e.player_id = l.player_id);

-- The insert deliberately has no conflict suppression: inconsistent
-- ownership must fail the migration, not move or silently drop a room.
DELETE FROM bedroom_legacy
WHERE EXISTS (SELECT 1 FROM main_room_claims c
  WHERE c.player_id = bedroom_legacy.player_id AND c.room_key = bedroom_legacy.room_key);

-- In the rare case that a reserved identity has not signed in, atomically
-- move that reservation into the canonical claims table on real sign-in.
-- Pending historical rows do not support a different publishing path.
CREATE TRIGGER bedroom_import_after_signin AFTER INSERT ON players
WHEN NEW.last_login_at > 0
  AND EXISTS (SELECT 1 FROM bedroom_legacy WHERE player_id = NEW.id)
BEGIN
  INSERT OR IGNORE INTO character_repos (player_id) VALUES (NEW.id);
  INSERT INTO main_room_claims (room_key, player_id, repo_id, layout)
    SELECT l.room_key, l.player_id, r.repo_id, json_object('format',1,'room',l.room_key,'builtIn',
    CASE l.player_id WHEN 185141343 THEN 'den' WHEN 85768073 THEN 'office' WHEN 289396684 THEN 'bedroom' END)
    FROM bedroom_legacy l JOIN character_repos r USING(player_id)
    WHERE l.player_id = NEW.id;
  DELETE FROM bedroom_legacy WHERE player_id = NEW.id;
END;
CREATE TRIGGER bedroom_import_after_existing_signin AFTER UPDATE OF last_login_at ON players
WHEN NEW.last_login_at > 0
  AND EXISTS (SELECT 1 FROM bedroom_legacy WHERE player_id = NEW.id)
BEGIN
  INSERT OR IGNORE INTO character_repos (player_id) VALUES (NEW.id);
  INSERT INTO main_room_claims (room_key, player_id, repo_id, layout)
    SELECT l.room_key, l.player_id, r.repo_id, json_object('format',1,'room',l.room_key,'builtIn',
    CASE l.player_id WHEN 185141343 THEN 'den' WHEN 85768073 THEN 'office' WHEN 289396684 THEN 'bedroom' END)
    FROM bedroom_legacy l JOIN character_repos r USING(player_id)
    WHERE l.player_id = NEW.id;
  DELETE FROM bedroom_legacy WHERE player_id = NEW.id;
END;

-- Block a normal claim, hold or backup from using a not-yet-adopted legacy
-- identity or door, except for the exact transfer of its own reservation.
-- Re-create protections after imports; the own pair is the ordinary row.
CREATE TRIGGER legacy_claim BEFORE INSERT ON main_room_claims
WHEN EXISTS (SELECT 1 FROM bedroom_legacy
  WHERE (player_id = NEW.player_id OR room_key = NEW.room_key)
    AND (player_id <> NEW.player_id OR room_key <> NEW.room_key))
BEGIN SELECT RAISE(IGNORE); END;
CREATE TRIGGER legacy_replace BEFORE UPDATE OF player_id, room_key ON main_room_claims
WHEN EXISTS (SELECT 1 FROM bedroom_legacy WHERE player_id = NEW.player_id OR room_key = NEW.room_key)
BEGIN SELECT RAISE(ABORT, 'Conflicting bedroom assignment'); END;
CREATE TRIGGER legacy_hold BEFORE INSERT ON main_room_holds
WHEN EXISTS (SELECT 1 FROM bedroom_legacy WHERE player_id = NEW.player_id OR room_key = NEW.room_key)
BEGIN SELECT RAISE(IGNORE); END;
CREATE TRIGGER legacy_backup BEFORE INSERT ON main_room_backups
WHEN EXISTS (SELECT 1 FROM bedroom_legacy WHERE player_id = NEW.player_id OR room_key = NEW.room_key)
BEGIN SELECT RAISE(IGNORE); END;

-- A pending migration reservation is never a vacant move destination.
-- Abort the complete transfer before its old claim can be deleted.
CREATE TRIGGER bedroom_pending_transfer BEFORE INSERT ON main_room_transfers
WHEN EXISTS (SELECT 1 FROM bedroom_legacy WHERE room_key IN (NEW.source, NEW.target)
  OR player_id = NEW.player_id)
BEGIN SELECT RAISE(ABORT, 'Pending bedroom reservation'); END;
