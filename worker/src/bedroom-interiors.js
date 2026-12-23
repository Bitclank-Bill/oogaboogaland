// The island serializes occupancy at the point of assignment. Only mechanism
// positions outlive a connection. Neither a pose nor a door key grants access.
import { bedroomFrame, insideBedroom, roomKeys } from "./main-room.js";
import { revisionOf } from "./appearance-revisions.js";

export const enabled = env => env?.BEDROOM_INTERIORS === "1" && env.BEDROOM_ACCESS === "1" &&
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(env.SITE_ORIGIN);

// Permanent lower rest IDs in main-room terrain order. Upper beds follow.
const lower = [1,3,8,10,12,32,34,36,38,40,46,48,50,52,54,56,58,60,66,68,70,72,74,76,78,
  14,16,18,20,22,24,27,30,82,84,86,88,94,96];
const bedId = key => lower[roomKeys.indexOf(key)];
const atHome = (room, key) => !!room.players.get(room.hostId)?.homeBeds?.includes(bedId(key));
const defaults = (1 << 11) | (1 << 12); // candle and torch
const privacy = env => env.BEDROOM_PRIVACY === "1" && env.ENVIRONMENT === "local";
const admitted = (room, p, key) => !privacy(room.env) ||
  !!room.bedrooms && p.bedroom?.key === key && room.bedrooms.rooms.get(key) === p.bedroom;
const chair = i => i >= 16 && i < 20;
const present = p => !p.cabinet && p.visible && p.inHub && !p.held && p.bedroomPose && p.body && !p.body.startsWith("gorilla:");
const nearby = (p, key) => {
  if (!present(p)) return false;
  const f = bedroomFrame(key);
  return f && f.zone === p.zone && p.y >= f.floor - .9 && p.y < f.floor + 4.25 &&
    Math.abs(p.x * f.cos + p.z * f.sin) < 5 &&
    Math.abs(p.x * f.sin - p.z * f.cos - f.radius) < 15;
};

// Match the room-local handles and desk placement. Only an upper mattress
// approach can reach the upper bunk. The lower is entered from the aisle.
const reachable = (p, key, layout, i) => {
  if (!present(p) || !insideBedroom(key, p)) return false;
  const f = bedroomFrame(key), y = p.y - f.floor;
  const x = -p.x * f.cos - p.z * f.sin, z = p.x * f.sin - p.z * f.cos - f.radius;
  if (i === 21) return Math.abs(y - 1.745) < .13 && Math.abs(x - 2.375) < .8 && Math.abs(z - 2.625) < 1.3;
  if (y > .35) return false;
  if (i === 20) return Math.hypot(x - 1.15, z - 2.625) < 1.1;
  if (i < 6 || i === 16) {
    const writing = layout.furniture === "writing-desk";
    if (layout.furniture === "none" || (i === 16 ? !writing : writing && i < 3)) return false;
    const desk = layout.placements?.worktop || { x: -3.12, z: 1.5, yaw: 0 };
    const a = desk.yaw * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    return Math.hypot((x - desk.x) * c - (z - desk.z) * s - (i === 16 ? 1.12 : .35),
      (x - desk.x) * s + (z - desk.z) * c - (i === 16 ? -.27 : i < 3 ? -.73 : .73)) <= 2.3;
  }
  if ((i === 8 || i === 9) && layout.architecture?.window) {
    const { material, cover } = layout.architecture.window;
    if (material === "wall" || !cover || (i === 9) !== (cover === "blinds")) return false;
  }
  if (i >= 13 && i <= 15 && layout.shelf[i - 13] !== "books") return false;
  const [tx, tz] = positions[i];
  return Math.hypot(tx - x, tz - z) <= 2.3;
};
const positions = {
  6: [-3.02,-1.92], 7: [-3.02,-1.18], 8: [-1.52,4.03], 9: [.65,4.03],
  10: [2.87,-1.05], 11: [2.84,-.17], 12: [3.12,-3.26],
  13: [-3.28,-2.35], 14: [-3.28,-1.55], 15: [-3.28,-.75],
  17: [-2.91,-3.68], 18: [-1.93,-3.68], 19: [1.89,-3.57]
};

// Pin the same live publication, grant, layout slot and moderation status
// again in the conditional write. Stage 1 excludes held rooms from its view.
const query = env => {
  const editor = env.BEDROOM_EDITOR === "1";
  const allowed = privacy(env) ? " AND NOT EXISTS (SELECT 1 FROM bedroom_privacy WHERE player_id = b.player_id AND dnd AND suspend)" : "";
  const slot = editor ? "coalesce(json_extract(d.designs, '$.active'), 0)" : "0";
  return `SELECT b.player_id AS owner, m.layout, o.token, ${slot} AS slot,
    a.id = b.player_id OR EXISTS (SELECT 1 FROM bedroom_guests WHERE owner = b.player_id AND guest = a.id${allowed}) AS operate,
    coalesce(s.bits, ${defaults}) AS bits, coalesce(s.version, 0) AS version
    FROM bedroom_owners b JOIN main_room_claims m USING(room_key, player_id)
    JOIN appearance_owners o USING(player_id)
    JOIN players h ON h.id = b.player_id JOIN players a ON a.id = ?1
    ${editor ? "LEFT JOIN bedroom_layouts d ON d.player_id = b.player_id" : ""}
    LEFT JOIN bedroom_interiors s ON s.owner = b.player_id AND s.slot = ${slot}
    WHERE b.room_key = ?2 AND m.layout IS NOT NULL
      AND a.banned_at IS NULL AND h.banned_at IS NULL AND a.last_login_at > 0
      AND NOT EXISTS (SELECT 1 FROM character_blocks WHERE player_id IN (a.id,h.id))
      AND NOT EXISTS (SELECT 1 FROM appearance_quarantine WHERE revision = ?3)`;
};
const write = (env, p, m, row) => env.DB.prepare(`INSERT INTO bedroom_interiors (owner,slot,bits,version)
  SELECT owner, slot, (bits & ~?4) | ?5, version + 1 FROM (${query(env)})
  WHERE operate AND version = ?6 AND slot = ?7 AND owner = ?8 AND token = ?9 AND layout = ?10
  ON CONFLICT(owner,slot) DO UPDATE SET bits = excluded.bits, version = excluded.version
  RETURNING bits, version`).bind(p.id, m.key, m.revision, 1 << m.i, m.on ? 1 << m.i : 0,
    m.version, m.slot, row.owner, row.token, row.layout).first();

const affected = (id, i) => !id || id === "worktop" && i === 16;
export const occupied = (room, key, id) => {
  for (const p of room.players.values()) {
    const seat = p.interior, pending = p.interiorBusy;
    if (seat?.key === key && seat.until > Date.now() && affected(id, seat.i)) return true;
    if (pending?.key === key && pending.i >= 13 && affected(id, pending.i)) return true;
  }
  return false;
};
// Stage 5 calls this inside the island, wrapping its owner-checked D1
// operation. A separate availability RPC followed by a write would race.
export const withLayoutEdit = async (room, key, id, write) => {
  if (!roomKeys.includes(key) || room.interiorEdits?.has(key) || occupied(room, key, id)) return null;
  room.interiorEdits ||= new Set();
  room.interiorEdits.add(key);
  try { return await write(); }
  finally { room.interiorEdits.delete(key); }
};
const occupancy = (room, key, revision) => {
  const taken = [];
  for (const peer of room.players.values()) {
    const seat = peer.interior;
    if (seat?.key === key && seat.revision === revision) taken.push([seat.i, peer.id]);
  }
  return taken;
};
const publish = (room, key, revision, changes) => {
  const frame = { t: "interior", key, revision, taken: occupancy(room, key, revision), ...changes };
  for (const p of room.players.values()) if (nearby(p, key)) {
    if (admitted(room, p, key)) room.send(p.ws, frame);
    else if (changes?.bits !== undefined) room.send(p.ws, { ...frame, taken: [] });
  }
};
export const leave = (room, p) => {
  if (p.interiorBusy) p.interiorBusy = null;
  const seat = p.interior;
  if (!seat) return;
  p.interior = null;
  if (seat.i >= 20) {
    p.r = 0;
    room.dirty = true;
    room.scheduleFlush();
  }
  if (p.ws.readyState === 1) room.saveAttachment(p);
  publish(room, seat.key, seat.revision);
};
// Stage 5 calls after commit, including after evacuation. Deleting a slot
// below the active one renumbers the same furniture under its occupants.
export const refreshLayout = (room, key, activeSlot) => {
  if (!enabled(room.env)) return;
  const frame = { t: "interior", key, refresh: true };
  for (const p of room.players.values()) {
    if (p.interiorBusy?.key === key) p.interiorBusy = null;
    if (p.interior?.key === key) {
      if (activeSlot === undefined) leave(room, p);
      else {
        p.interior.slot = activeSlot;
        room.saveAttachment(p);
      }
    }
    if (nearby(p, key)) room.send(p.ws, frame);
  }
};
export const pose = (room, p) => {
  const seat = p.interior;
  if (!seat) return;
  if (!admitted(room, p, seat.key) || !nearby(p, seat.key) || Math.hypot(p.x - seat.x, p.z - seat.z) > (seat.i >= 20 ? 2.3 : 2.4))
    leave(room, p);
  else if (p.r && p.r[0] !== seat.rest) p.r = 0;
};

export const command = async (room, p, m) => {
  if (!enabled(room.env) || room.players.get(p.id) !== p) return;
  if (m.npc) {
    if (room.hostId !== p.id || !p.visible || !p.inHub || p.held) return;
    // Only the elected simulator can report the roster's occupied home beds.
    // It cannot grant a player a place or evict anyone from an upper bunk.
    const previous = p.homeBeds;
    p.homeBeds = m.npc;
    // Puppets on other pages don't own a local bed reservation. Send only
    // the changed room's lower-bunk availability, including when it frees up.
    for (let j = 0; j < lower.length; j++) {
      const home = m.npc.includes(lower[j]);
      if (home === !!previous?.includes(lower[j])) continue;
      const key = roomKeys[j];
      for (const peer of room.players.values()) if (admitted(room, peer, key) && nearby(peer, key))
        room.send(peer.ws, { t: "interior", key, home });
    }
    for (const peer of room.players.values()) if (peer.interior?.i === 20 && m.npc.includes(peer.interior.rest)) leave(room, peer);
    return;
  }
  if (m.i === -2) {
    if (p.interiorBusy?.key === m.key) p.interiorBusy = null;
    if (p.interior?.key === m.key) leave(room, p);
    return;
  }
  const live = () => room.players.get(p.id) === p && nearby(p, m.key) && p.interiorBusy === m;
  if (p.interiorBusy || !nearby(p, m.key) || room.interiorEdits?.has(m.key) && m.i >= 0) return;
  for (const peer of room.players.values()) if (peer.interior?.until <= Date.now()) leave(room, peer);
  const reply = fields => room.send(p.ws, { t: "interior", key: m.key, revision: m.revision, seq: m.seq, ...fields });
  p.interiorBusy = m;
  try {
    const row = await room.env.DB.prepare(query(room.env)).bind(p.id, m.key, m.revision).first();
    const revision = row && await revisionOf({ ...row, subject: m.key, kind: "room" });
    if (!live()) return;
    const seat = p.interior;
    if (seat?.key === m.key && (!admitted(room, p, m.key) || seat.revision !== revision || seat.slot !== row?.slot || !chair(seat.i) && !row?.operate)) leave(room, p);
    if (revision !== m.revision) return reply({ denied: true });
    if (p.interior?.key === m.key) {
      seat.until = Date.now() + 20000;
      room.saveAttachment(p);
    }
    const i = m.i;
    const granted = i >= 0 && !room.interiorEdits?.has(m.key) && admitted(room, p, m.key) && !p.interior && row.slot === m.slot && (row.operate || chair(i)) &&
      reachable(p, m.key, JSON.parse(row.layout), i);
    let ok = false;
    if (granted && i < 13) {
      const result = await write(room.env, p, m, row);
      if (!live()) return;
      if (result) {
        Object.assign(row, result);
        publish(room, m.key, revision, { ...result, slot: row.slot, cue: i });
        ok = true;
      }
    } else if (granted) {
      const rest = i >= 20 ? bedId(m.key) + i - 20 : 0;
      const home = i === 20 && atHome(room, m.key);
      if (!home && !occupancy(room, m.key, revision).some(([index]) => index === i)) {
        // No await between the vacancy check and this socket's reservation.
        const f = bedroomFrame(m.key);
        const x = i >= 20 ? -2.375 * f.cos + (f.radius + 2.625) * f.sin : p.x;
        const z = i >= 20 ? -2.375 * f.sin - (f.radius + 2.625) * f.cos : p.z;
        p.interior = { key: m.key, revision, slot: row.slot, i, rest, x, z, until: Date.now() + 20000 };
        room.saveAttachment(p);
        publish(room, m.key, revision, { cue: i });
        ok = true;
      }
    }
    if (room.players.get(p.id) === p && nearby(p, m.key)) {
      const inside = admitted(room, p, m.key);
      reply({ ok, operate: inside && !!row.operate, bits: row.bits, version: row.version, slot: row.slot,
        home: inside && atHome(room, m.key), taken: inside ? occupancy(room, m.key, revision) : [] });
    }
  } catch {
    if (live()) reply({ denied: true });
  } finally { if (p.interiorBusy === m) p.interiorBusy = null; }
};
