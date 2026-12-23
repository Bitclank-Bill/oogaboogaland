// Binding-only commits run on the island. The privacy controller owns the
// admitted set and the safe return to the hall. Never trust a client list.
import { changeRoom, insideBedroom } from "./main-room.js";
import { editing, editLayout, ownerLayouts } from "./bedroom-layouts.js";
import * as protocol from "./protocol.js";

const { interiors } = protocol;
const { obstruction, present } = globalThis.BL.roomPlacement;
const occupied = (room, key, item) => {
  if (interiors?.occupied(room, key, item)) return true;
  // A seat decision started before the input gate may still be awaiting D1.
  for (const p of room.players.values())
    if (p.interiorBusy?.key === key && item === "worktop" && p.interiorBusy.i === 16) return true;
  return false;
};
const admitted = (room, p, key) => p && p.body && p.inHub && !p.held && p.visible &&
  insideBedroom(key, p) && room.bedrooms?.rooms.get(key)?.owner === p.id && room.bedrooms.occupants(key).includes(p.id);

// Transient physical motion, never a precision preview. No per-frame D1
// lookup. Only the verified owner can start a short sequence for one item.
export const motion = async (room, p, msg) => {
  const { key, item, position, version } = msg;
  const now = Date.now();
  if (!editing(room.env) || now < p.furnitureNext || !admitted(room, p, key)) return;
  p.furnitureNext = now + 70;
  let current = p.furniture;
  if (current?.version !== version || current.key !== key || now >= current.until) {
    if (now < p.furnitureRead) return;
    p.furnitureRead = now + 1000;
    p.furniture = current = { key, version, until: now + 2000 };
    const state = await ownerLayouts(room.env.DB, p.id);
    if (p.furniture !== current || room.players.get(p.id) !== p || !admitted(room, p, key) ||
        !state || state.room !== key || state.version !== version || state.retained || state.conflict) return;
    current.layout = state.slots[state.active].base;
  }
  if (!present(current.layout, item) || obstruction(item, position, current.layout) || occupied(room, key, item)) return;
  const frame = { t: "furniture", key, item, position };
  for (const id of room.bedrooms.occupants(key)) if (id !== p.id) room.send(room.players.get(id).ws, frame);
};

const intersects = (r, p, position) => {
  const x = -p.x * r.cos - p.z * r.sin - position.x;
  const z = p.x * r.sin - p.z * r.cos - r.radius - position.z;
  const a = position.yaw * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const side = x * c - z * s, depth = x * s + z * c;
  return Math.abs(side) < .8 && Math.abs(depth) < 1.62 || Math.abs(side - 1.12) < .8 && Math.abs(depth + .27) < .8;
};
const clear = (room, key, ids) => {
  for (const p of room.players.values()) {
    if (ids && !ids.includes(p.id)) continue;
    if (p.interior?.key === key || p.interiorBusy?.key === key) interiors?.leave(room, p);
  }
  room.bedrooms?.evacuate(key, ids);
};
const changed = (room, key) => {
  for (const p of room.players.values()) {
    if (p.furniture?.key === key) p.furniture = null;
    if (!p.held && p.inHub && insideBedroom(key, p)) room.send(p.ws, { t: "furniture", key });
  }
  room.feeds?.delete("rooms");
};

// The input gate covers the occupancy decision, conditional D1 commit,
// relocation and admission refresh. A losing write never expels anyone.
export const commit = async (room, id, body) => {
  if (!editing(room.env)) return null;
  const { action, item, room: key, source, operation } = body;
  const gates = room.bedrooms;
  // The standalone loopback editor has no privacy or relocation service.
  // It can save in isolation, never while another player could be affected.
  if (!gates && room.players.size > (room.players.has(id) ? 1 : 0)) return null;
  if (action === "move" || action === "accept") {
    if (!await changeRoom(room.env, id, body)) return null;
    clear(room, source);
    clear(room, key);
    await gates?.refresh();
    changed(room, source);
    changed(room, key);
    return true;
  }
  if (action !== "layout") return null;
  const placing = operation === "place" || operation === "resolve";
  let affected;
  if (placing) {
    const p = room.players.get(id);
    if (gates && !admitted(room, p, key) || occupied(room, key, item)) return null;
    if (gates && item === "worktop" && body.position) {
      const r = gates.rooms.get(key);
      affected = gates.occupants(key).filter(actor => intersects(r, room.players.get(actor), body.position));
      if (affected.length && body.precision !== true) return null;
    }
  }
  const write = () => editLayout(room.env.DB, id, { ...body, action: operation });
  const state = placing && interiors ? await interiors.withLayoutEdit(room, key, item, write) : await write();
  if (!state) return null;
  if (operation === "select" || operation === "restore") {
    clear(room, key);
    await gates?.refresh();
  } else if (affected?.length && state.active === body.index) clear(room, key, affected);
  if (placing || operation === "select" || operation === "restore") changed(room, key);
  return state;
};
