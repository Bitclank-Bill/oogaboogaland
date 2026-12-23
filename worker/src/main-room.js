// Personal room decor only. The island owns the door, floor plan, lighting
// budget, collision, beds and every anchor. No locations or assets in JSON.
import { contributorRows, oogatron, readContributorSnapshot } from "./contributor-policy.js";

export const MAIN_ROOM_PATH = "main-room/room.json", MAIN_ROOM_BYTES = 2048;
const invalid = detail => Object.assign(new Error(MAIN_ROOM_PATH + ": " + detail), { refusal: true });
const choices = {
  palette: ["cedar", "lagoon", "midnight"],
  lighting: ["amber", "ice", "off"],
  furniture: ["writing-desk", "console", "none"],
  art: ["orchard", "mountains", "none"],
  rug: ["diamond", "stripe", "none"]
};
const shelf = ["books", "apple", "plant", "none"];
export const parseMainRoom = text => {
  if (typeof text !== "string" || new TextEncoder().encode(text).length > MAIN_ROOM_BYTES) throw invalid("expected up to 2 KiB of JSON");
  let room;
  try { room = JSON.parse(text); } catch { throw invalid("invalid JSON"); }
  if (room?.format === 1 && roomKeys.includes(room.room) && Object.keys(room).length === 2) return room;
  if (!room || room.format !== 1 || !roomKeys.includes(room.room) || Object.keys(room).length !== 9) throw invalid("expected format 1, an eligible room key and only the supported settings");
  for (const [slot, allowed] of Object.entries(choices))
    if (!allowed.includes(room[slot])) throw invalid("check " + slot);
  if (!Array.isArray(room.shelf) || room.shelf.length !== 3 || room.shelf.some(piece => !shelf.includes(piece)))
    throw invalid("choose three shelf items");
  if (typeof room.welcome !== "string" || !/^[A-Za-z0-9 .!'-]{1,32}$/.test(room.welcome) || room.welcome.trim() !== room.welcome)
    throw invalid("use 1 to 32 plain characters for the welcome sign");
  return room;
};

// Permanent terrain keys, excluding the Den, Office and the HQ 4 project.
// Only these doors can participate, regardless of what a client submits.
// Keep each key beside its bearing in terrain.js order. Legacy coordinates name doors.
const bedrooms = new Map();
const tier = (zone, floor, radius, doors) => {
  for (const [key, bearing] of doors) {
    const a = bearing * Math.PI / 180;
    bedrooms.set(key, { zone, floor, radius, sin: Math.sin(a), cos: Math.cos(a) });
  }
};
tier("hq", -12.5, 33, [
  ["10.915214,-7,20.528532", 90.97], ["5.624684,-7,22.559376", 163.25], ["-10.915214,-7,20.528532", -163.25],
  ["-16.371673,-7,-14.043533", -41.35], ["16.371673,-7,-14.043533", 41.35], ["HQ-11", -90.97],
  ["HQ-12", 8.27], ["HQ-13", -8.27], ["HQ-14", 24.81], ["HQ-15", -24.81],
  ["HQ-18", 57.89], ["HQ-19", -57.89], ["HQ-20", 74.43], ["HQ-21", -74.43]
]);
tier("hq", -7, 36.75, [
  ["HQ-22", 23.04], ["HQ-23", -23.04], ["HQ-24", 37.68], ["HQ-25", -37.68], ["HQ-28", 52.32], ["HQ-29", -52.32],
  ["HQ-30", 66.96], ["HQ-31", -66.96], ["HQ-32", 164.5], ["HQ-33", -164.5], ["HQ-34", 180]
]);
tier("hq-basement", -18, 28, [
  ["-13.7888,-12.5,-11.570177", -52.25], ["-9,-12.5,-15.588457", -31.25], ["-3.125667,-12.5,-17.72654", -10.25],
  ["3.125667,-12.5,-17.72654", 10.25], ["9,-12.5,-15.588457", 31.25], ["13.7888,-12.5,-11.570177", 52.25]
]);
tier("hq-basement", -23.5, 21, [
  ["3.434562,-12.5,17.669289", 90], ["-10.065472,-12.5,14.922676", -90],
  ["B1-10", 14.25], ["B1-11", -14.25], ["B1-12", 42.75], ["B1-13", -42.75]
]);
tier("hq-basement", -18, 28, [["B1-16", 169.95], ["B1-17", -169.95]]);
export const roomKeys = [...bedrooms.keys()];
// A bed reservation or the corridor outside the door grants no room presence.
export const insideBedroom = (key, p) => {
  const room = bedrooms.get(key);
  return !!room && p.zone === room.zone && p.y >= room.floor && p.y < room.floor + 4.25
    && Math.abs(p.x * room.sin - p.z * room.cos - room.radius) < 4.5
    && Math.abs(p.x * room.cos + p.z * room.sin) < 3.75;
};
const day = 86400, inactive = 30 * day;
const keys = JSON.stringify(roomKeys);
const full = "(SELECT count(*) FROM main_room_claims WHERE room_key IN (SELECT value FROM json_each('" + keys + "'))) = " + roomKeys.length;
// A file-only owner may never sign in. Start their inactivity clock at
// first publication until a visit or team contribution is more recent.
const latest = "max(coalesce(nullif(p.last_login_at, 0), p.created_at), coalesce(p.last_seen_at, 0))";

// Only at capacity. Use a fresh organization-wide snapshot, including
// contributors who have no bundled Ooga. Unknown activity protects the room.
const snapshots = new WeakMap();
const activity = async (env, writing) => {
  const cached = snapshots.get(env);
  if (!writing && cached?.until > Date.now()) return cached.seen;
  const via = oogatron(env);
  if (!via) return null;
  try {
    const snapshot = await readContributorSnapshot(via);
    const rows = contributorRows(snapshot);
    if (!snapshot.contributors.length || !rows.length || Date.now() - Date.parse(snapshot.meta.generated_at) > 3600000) return null;
    const seen = new Map(rows.map(row => [row.handle, row.lastCommit]));
    const normalized = globalThis.BL.contributorIdentities.normalizeStats(snapshot);
    for (const scope of [normalized, ...(normalized.repos || [])]) for (const row of scope.contributors || []) {
      const login = row.login.toLowerCase(), stamp = Date.parse(row.last_seen_at);
      if (!Number.isFinite(stamp)) return null;
      seen.set(login, Math.max(seen.get(login) || 0, stamp / 1000));
    }
    snapshots.set(env, { seen, until: Date.now() + 60000 });
    return seen;
  } catch { return null; }
};

export const inactiveRooms = async (env, key = null, actor = null) => {
  const now = Math.floor(Date.now() / 1000);
  const { results } = await env.DB.prepare(`SELECT m.room_key, p.id, p.login, ${latest} AS seen
    FROM main_room_claims m JOIN players p ON p.id = m.player_id
    WHERE (?1 IS NULL OR m.room_key = ?1) AND p.id <> ?2 AND p.banned_at IS NULL
      AND ${latest} > 0 AND ${latest} < ?3 AND ${full}
      AND NOT EXISTS (SELECT 1 FROM main_room_holds WHERE room_key = m.room_key AND expires_at > unixepoch())`)
    .bind(key, actor || -1, now - inactive).all();
  const available = new Map();
  if (!results.length) return available;
  const seen = await activity(env, !!key);
  if (!seen) return available;
  for (const row of results) {
    const login = row.login.toLowerCase(), former = globalThis.BL.contributorIdentities.formerOf(login);
    const last = Math.max(row.seen, seen.get(login) || 0, seen.get(former?.toLowerCase()) || 0);
    if (now - last > inactive) available.set(row.room_key, { id: row.id, days: Math.floor((now - last) / day) });
  }
  return available;
};

// Recheck the still-current occupant, capacity and local activity inside
// the same write that grants exclusive rights, after the external read.
const mayReplace = (id) => `(${full} AND EXISTS (SELECT 1 FROM players p
  WHERE p.id = ${id} AND p.banned_at IS NULL AND ${latest} < unixepoch() - ${inactive}))`;
const expire = db => db.prepare("DELETE FROM main_room_holds WHERE expires_at <= unixepoch()");

// The same delete trigger as expiry settles the first valid backup atomically. Match the
// deadline shown on the card so an old tab cannot release a later hour at the same door.
export const releaseRoom = async (db, id, key, expiresAt) => {
  const result = await db.prepare(`DELETE FROM main_room_holds
    WHERE room_key = ? AND player_id = ? AND expires_at = ? AND expires_at > unixepoch()`)
    .bind(key, id, expiresAt).run();
  return !!result.meta.changes;
};

// One transaction settles expired holds before anyone can reuse either
// unique key. Repeated clicks never extend an existing deadline.
export const reserveRoom = async (db, id, key, custom, replaces = null) => {
  if (!roomKeys.includes(key)) return false;
  const [, result] = await db.batch([expire(db), db.prepare(`INSERT OR IGNORE INTO main_room_holds
    SELECT ?1, ?2, unixepoch() + 3600, ?4
    WHERE (?3 OR EXISTS (SELECT 1 FROM character_published WHERE player_id = ?2))
      AND NOT EXISTS (SELECT 1 FROM main_room_claims WHERE player_id = ?2)
      AND (NOT EXISTS (SELECT 1 FROM main_room_claims WHERE room_key = ?1)
        OR (EXISTS (SELECT 1 FROM main_room_claims WHERE room_key = ?1 AND player_id = ?4) AND ${mayReplace("?4")}))
      AND NOT EXISTS (SELECT 1 FROM main_room_backups WHERE player_id = ?2)
      AND NOT EXISTS (SELECT 1 FROM character_blocks WHERE player_id = ?2)`).bind(key, id, custom ? 1 : 0, replaces)]);
  return !!result.meta.changes;
};

// Called in the transaction writing the verified repository link. A file
// supplies only a target door. It never supplies the player or repository.
export const publishRoom = (db, id, repo, layout, replaces = null, generation = null) => {
  const live = (id, token) => `(${token} IS NULL OR EXISTS
    (SELECT 1 FROM character_repos WHERE player_id = ${id} AND sync_id = ${token}))`;
  if (layout === null) return [expire(db),
    db.prepare(`DELETE FROM main_room_backups WHERE player_id = ?1 AND ${live("?1", "?2")}`).bind(id, generation),
    db.prepare(`UPDATE main_room_claims SET layout = NULL WHERE player_id = ?1 AND repo_id = ?2 AND ${live("?1", "?3")}`).bind(id, repo, generation)];
  const key = layout.room, data = JSON.stringify(layout);
  const eligible = `${live("?2", "?5")} AND EXISTS (SELECT 1 FROM character_repos WHERE player_id = ?2 AND repo_id = ?3)
    AND NOT EXISTS (SELECT 1 FROM character_blocks WHERE player_id = ?2)
    AND NOT EXISTS (SELECT 1 FROM players WHERE id = ?2 AND banned_at IS NOT NULL)
    AND NOT EXISTS (SELECT 1 FROM main_room_holds WHERE player_id = ?2 AND room_key <> ?1)
    AND NOT EXISTS (SELECT 1 FROM main_room_backups WHERE player_id = ?2 AND room_key <> ?1)`;
  return [expire(db),
    db.prepare(`INSERT INTO main_room_claims (room_key, player_id, repo_id, layout)
      SELECT ?1, ?2, ?3, ?4 WHERE ${eligible}
        AND NOT EXISTS (SELECT 1 FROM main_room_holds WHERE room_key = ?1 AND player_id <> ?2)
        AND NOT EXISTS (SELECT 1 FROM main_room_claims WHERE player_id = ?2 AND room_key <> ?1)
      ON CONFLICT(room_key) DO UPDATE SET layout = excluded.layout, player_id = excluded.player_id, repo_id = excluded.repo_id
        WHERE player_id = excluded.player_id
          OR (player_id = ?6 AND ${mayReplace("?6")})
          OR EXISTS (SELECT 1 FROM main_room_holds h WHERE h.room_key = ?1 AND h.player_id = ?2
            AND h.replaces = main_room_claims.player_id)`).bind(key, id, repo, data, generation, replaces),
    db.prepare(`DELETE FROM main_room_holds WHERE room_key = ?1 AND player_id = ?2 AND ${live("?2", "?3")}
      AND EXISTS (SELECT 1 FROM main_room_claims WHERE room_key = ?1 AND player_id = ?2)`).bind(key, id, generation),
    db.prepare(`INSERT INTO main_room_backups (room_key, player_id, repo_id, layout)
      SELECT ?1, ?2, ?3, ?4 WHERE ${eligible}
        AND EXISTS (SELECT 1 FROM main_room_holds WHERE room_key = ?1 AND player_id <> ?2)
        AND NOT EXISTS (SELECT 1 FROM main_room_claims WHERE player_id = ?2)
      ON CONFLICT(room_key) DO UPDATE SET layout = excluded.layout
        WHERE player_id = excluded.player_id AND repo_id = excluded.repo_id`).bind(key, id, repo, data, generation)];
};

// Avoid a write on every visitor poll. Never show an expired door as free
// before the first valid backup has received it.
export const roomRows = async db => {
  const query = db.prepare(`SELECT m.room_key, m.layout, p.login, r.player_id AS id,
      (SELECT token FROM appearance_owners WHERE player_id = m.player_id) AS token,
      CASE WHEN p.last_login_at = 0 AND w.installation_id IS NOT NULL THEN NULL ELSE r.checked_at END AS checked_at, NULL AS expires_at, 0 AS waiting, NULL AS occupant
    FROM main_room_claims m LEFT JOIN character_repos r USING(player_id, repo_id)
    LEFT JOIN character_installations w ON w.player_id = r.player_id
    LEFT JOIN players p ON p.id = r.player_id AND p.banned_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM character_blocks b WHERE b.player_id = r.player_id)
    WHERE NOT EXISTS (SELECT 1 FROM main_room_holds WHERE room_key = m.room_key)
    UNION ALL SELECT h.room_key, CASE WHEN old.login IS NOT NULL THEN m.layout END,
      p.login, h.player_id, (SELECT token FROM appearance_owners WHERE player_id = m.player_id), r.checked_at, h.expires_at, b.player_id IS NOT NULL, old.login
    FROM main_room_holds h JOIN players p ON p.id = h.player_id LEFT JOIN character_repos r USING(player_id)
    LEFT JOIN main_room_backups b ON b.room_key = h.room_key
    LEFT JOIN main_room_claims m ON m.room_key = h.room_key AND m.player_id = h.replaces
    LEFT JOIN players old ON old.id = m.player_id AND m.repo_id IS NOT NULL AND old.banned_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM character_blocks WHERE player_id = old.id)
    ORDER BY checked_at LIMIT 50`);
  const { results } = await query.all();
  if (results.every(row => !row.expires_at || row.expires_at > Math.floor(Date.now() / 1000))) return results;
  return (await db.batch([expire(db), query]))[1].results;
};
