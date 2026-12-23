// Internal persistence boundary for the room controller. Never accept a room snapshot from the wire.
// The controller supplies the active layout, authenticated player and current reachable switch after
// checking admission, position and rate. Only the switch command comes from that player's socket.
import "../../src/js/bedroom-design.js";

const rules = globalThis.BL.bedroomDesign;
const all = rules.mask(rules.MAX_LIGHTS);

// A fresh layout starts with the supply and individual rockers on. The version is for this owner and
// slot alone. A new visit reads once. Broadcast the returned pair after a write, never guest identities.
export const readLighting = async (db, owner, slot) => await db.prepare(
  "SELECT bits, version FROM bedroom_lighting WHERE owner = ? AND slot = ?"
).bind(owner, slot).first() || { bits: all, version: 0 };

// Pin the room owner and guest grant again at the write. The Stage 1 view excludes held doors.
// A stale version, lost permission or changed room returns null. Refresh before another command.
export const writeLighting = async (db, room, actor, reachable, command) => {
  const { owner, key, slot, design } = room;
  const { id, guest } = actor;
  if (!rules.valid(design) || !design.lights || !Number.isInteger(slot) || slot < 0 || slot > 2
    || !command || command.index !== reachable || typeof command.on !== "boolean"
    || !Number.isSafeInteger(command.version) || command.version < 0
    || !rules.permitted(command.index, design.lights.length, id === owner, guest)) return null;
  const bit = 1 << command.index;
  const statement = db.prepare(`INSERT INTO bedroom_lighting (owner, slot, bits, version)
    SELECT b.player_id, ?2, (COALESCE(l.bits, ?3) & ~?4) | ?5, ?6 + 1
    FROM bedroom_owners b
    JOIN players p ON p.id = b.player_id
    JOIN players a ON a.id = ?7
    LEFT JOIN bedroom_lighting l ON l.owner = b.player_id AND l.slot = ?2
    WHERE b.player_id = ?1 AND b.room_key = ?8
      AND COALESCE(l.version, 0) = ?6
      AND p.last_login_at > 0 AND p.banned_at IS NULL AND a.last_login_at > 0 AND a.banned_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM character_blocks WHERE player_id IN (p.id, a.id))
      AND (a.id = b.player_id OR (?4 > 1
        AND EXISTS (SELECT 1 FROM bedroom_guests WHERE owner = b.player_id AND guest = a.id)
        AND NOT EXISTS (SELECT 1 FROM bedroom_privacy
          WHERE player_id = b.player_id AND dnd = 1 AND suspend = 1)))
    ON CONFLICT(owner, slot) DO UPDATE SET bits = excluded.bits, version = excluded.version
    RETURNING bits, version`);
  return statement.bind(owner, slot, all, bit, command.on ? bit : 0, command.version, id, key).first();
};
