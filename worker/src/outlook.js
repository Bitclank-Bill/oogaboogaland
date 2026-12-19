// Only the island room grants a chair. Its accepted player poses are the tow input,
// so a page can neither place furniture directly nor move another player's chair.
import "../../src/js/outlook-chairs.js";
const chairs = globalThis.BL.outlookChairs;

export const parse = ({ i, mode }) => Number.isInteger(i) && i >= 0 && i < chairs.homes.length &&
  (mode === "drag" || mode === "sit" || mode === "drop") ? { t: "outlook", i, mode } : null;

// One socket carries the layout across hibernation. Transfer it before that
// socket leaves. No database write, idle timer or copy per spectator.
export function restore(room) {
  if (room.copy || room.aquarium) return;
  for (const p of room.players.values()) if (p.outlook) {
    room.chairKeeper = p;
    room.chairs = p.outlook;
    for (const s of room.chairs) if (s.owner) {
      const owner = room.players.get(s.owner);
      if (owner) owner.chair = s;
      else chairs.release(s);
    }
    return;
  }
  room.chairs = chairs.create();
}
function publish(room, p, s) {
  if (!room.chairKeeper) {
    room.chairKeeper = p;
    p.outlook = room.chairs;
  }
  room.saveLater(room.chairKeeper);
  room.broadcast({ t: "outlook", seat: s });
}
export function leave(room, p, disconnect = false) {
  if (!room.chairs) return;
  if (p.chair) {
    const s = p.chair;
    p.chair = null;
    chairs.release(s);
    publish(room, p, s);
  }
  if (disconnect && room.chairKeeper === p) {
    room.chairKeeper = null;
    delete p.outlook;
    for (const next of room.players.values()) if (next !== p && !next.held) {
      next.outlook = room.chairs;
      room.chairKeeper = next;
      room.saveLater(next);
      break;
    }
  }
}
export function command(room, p, msg) {
  if (!room.chairs) return;
  const s = room.chairs[msg.i];
  if (msg.mode === "drop") {
    if (s.owner === p.id) leave(room, p);
    return;
  }
  if (p.cabinet || !p.inHub || !p.visible || !p.body || p.body.startsWith("gorilla:") || p.ko ||
      p.chair || p.seenAt < p.chairAfter ||
      !chairs.take(s, p.id, msg.mode, p.x, p.y, p.z, room.chairs)) {
    room.send(p.ws, { t: "outlook", refused: msg.i });
    return;
  }
  p.chair = s;
  p.chairAfter = p.seenAt + 150;
  publish(room, p, s);
}
export function pose(room, p) {
  const s = p.chair;
  if (!s) return;
  if (s.mode === "sit") {
    if (Math.abs(p.y - chairs.homes[s.i].floor) > 1.4 || Math.hypot(p.x - s.x, p.z - s.z) > 1.65) leave(room, p);
    return;
  }
  const x = s.x, z = s.z, ry = s.ry;
  if (!chairs.tow(s, room.chairs, p.x, p.y, p.z)) return leave(room, p);
  if (s.x !== x || s.z !== z || s.ry !== ry) publish(room, p, s);
}
