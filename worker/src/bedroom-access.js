// Private bedroom permissions. No client-supplied owner, role or door can
// authorize a change. A standing grant alone never changes a door or voice.
import { allowed, fromSite, json, readBody, serviceSession } from "./http.js";

import { bedroomNotice, pushNoticeToRoom, retainNoticeStatements, RETAIN } from "./review-notices.js";

const LIMIT = 64;
const active = `p.banned_at IS NULL AND p.last_login_at > 0
  AND NOT EXISTS (SELECT 1 FROM character_blocks WHERE player_id = p.id)`;
const homes = `SELECT b.room_key, b.player_id, p.login, p.display
  FROM bedroom_owners b JOIN players p ON p.id = b.player_id WHERE ${active}`;
export const bedroomOf = (db, id) => db.prepare(`${homes} AND b.player_id = ?`).bind(id).first();

// The common server-side read for doors, interiors and editing. Never send
// other guests along with the requesting player's relation to a room.
export const bedroomAccess = (db, key, id) => db.prepare(`SELECT h.player_id AS owner,
    EXISTS (SELECT 1 FROM bedroom_guests g JOIN players p ON p.id = g.guest
      WHERE g.owner = h.player_id AND g.guest = ?2 AND ${active}) AS guest
  FROM (${homes}) h WHERE h.room_key = ?1`).bind(key, id).first();

const accounts = `SELECT p.id, p.login, p.display, g.owner IS NOT NULL AS granted
  FROM players p LEFT JOIN bedroom_guests g ON g.guest = p.id AND g.owner = ?1
  WHERE p.id <> ?1 AND EXISTS (SELECT 1 FROM (${homes}) WHERE player_id = ?1)`;

const profile = async (db, id, body) => {
  const home = await bedroomOf(db, id);
  if (!home) return json({ room: null });
  if (body.login !== undefined) {
    if (typeof body.login !== "string" || !/^[a-z0-9-]{1,39}$/i.test(body.login)) return json({}, 400);
    const target = await db.prepare(`${accounts} AND ${active} AND p.login = ?2 COLLATE NOCASE`)
      .bind(id, body.login).first();
    return json({ room: home.room_key, target });
  }
  const query = body.search;
  if (query !== undefined && (typeof query !== "string" || !query.trim() || query.length > 50)) return json({}, 400);
  const rows = query === undefined
    ? db.prepare(`${accounts} AND g.owner = ?1 ORDER BY p.login COLLATE NOCASE LIMIT ${LIMIT}`).bind(id)
    : db.prepare(`${accounts} AND ${active}
        AND (instr(lower(p.login), lower(?2)) OR instr(lower(p.display), lower(?2)))
        ORDER BY lower(p.login) = lower(?2) DESC, p.login COLLATE NOCASE LIMIT 10`).bind(id, query.trim());
  return json({ room: home.room_key, guests: (await rows.all()).results });
};

export const changeGuest = async (db, id, guest, grant) => {
  const statement = grant
    ? db.prepare(`INSERT OR IGNORE INTO bedroom_guests(owner, guest)
        SELECT ?1, p.id FROM players p WHERE p.id = ?2 AND p.id <> ?1 AND ${active}
          AND EXISTS (SELECT 1 FROM (${homes}) WHERE player_id = ?1)
          AND (SELECT count(*) FROM bedroom_guests WHERE owner = ?1) < ${LIMIT}`)
    : db.prepare(`DELETE FROM bedroom_guests WHERE owner = ?1 AND guest = ?2
        AND EXISTS (SELECT 1 FROM (${homes}) WHERE player_id = ?1)`);
  const write = statement.bind(id, guest);
  if (!grant) return !!(await write.run()).meta.changes;
  const [result] = await db.batch([write, ...retainNoticeStatements(db, guest, Math.floor(Date.now() / 1000))]);
  return !!result.meta.changes;
};

export const handleBedroom = async (request, env, ctx) => {
  if (env.BEDROOM_ACCESS !== "1" || !env.DB) return json({}, 404);
  if (request.method !== "POST") return json({}, 405, { allow: "POST" });
  if (!fromSite(request, env.SITE_ORIGIN)) return json({}, 403);
  const found = await serviceSession(request, env);
  if (found instanceof Response) return found;
  if (!found) return json({}, 401);
  const id = found.player.id;
  if (!await allowed(env.EQUIPMENT_LIMITER, id + ":bedroom")) return json({}, 429);
  const raw = await readBody(request, 512);
  if (raw === null) return json({}, 413);
  let body;
  try { body = JSON.parse(raw); } catch { return json({}, 400); }
  // Reject a stale tab after a different player signs in.
  if (body?.account !== id) return json({}, 403);
  try {
    if (body.action === "home") return json({ room: (await bedroomOf(env.DB, id))?.room_key || null });
    if (body.action === "locate" && Number.isSafeInteger(body.notice) && body.notice < -(2 ** 52)) {
      const row = await env.DB.prepare(`SELECT h.room_key AS room FROM bedroom_notices n
        JOIN (${homes}) h ON h.player_id = n.owner WHERE n.id = ?1 AND n.player_id = ?2 AND n.created_at >= ?3`)
        .bind(-(2 ** 52) - body.notice, id, Math.floor(Date.now() / 1000) - RETAIN).first();
      return json({ room: row?.room || null });
    }
    if (body.action === "profile") return await profile(env.DB, id, body);
    if ((body.action === "grant" || body.action === "remove") && Number.isSafeInteger(body.guest) && body.guest > 0) {
      const changed = await changeGuest(env.DB, id, body.guest, body.action === "grant");
      if (changed && body.action === "grant" && env.ROOM) {
        ctx.waitUntil(bedroomNotice(env.DB, body.guest, id)
          .then(n => n && pushNoticeToRoom(env, body.guest, n)).catch(() => {}));
      }
      return json({ changed }, changed ? 200 : 409);
    }
    return json({}, 400);
  } catch { return json({}, 503); }
};
