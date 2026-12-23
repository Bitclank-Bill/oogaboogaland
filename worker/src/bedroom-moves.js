// Binding-only commits run on the island. The privacy controller owns the
// admitted set and the safe return to the hall. Never trust a client list.
import { changeRoom, insideBedroom } from "./main-room.js";
import { editing, editLayout } from "./bedroom-layouts.js";
import * as protocol from "./protocol.js";

const { interiors } = protocol;
const occupied = (room, key, item) => {
  if (interiors?.occupied(room, key, item)) return true;
  // A seat decision started before the input gate may still be awaiting D1.
  for (const p of room.players.values())
    if (p.interiorBusy?.key === key && item === "worktop" && p.interiorBusy.i === 16) return true;
  return false;
};
const admitted = (room, p, key) => p && p.body && p.inHub && !p.held && p.visible &&
  insideBedroom(key, p) && room.bedrooms?.rooms.get(key)?.owner === p.id && room.bedrooms.occupants(key).includes(p.id);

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
  // Announce a committed change, never the editor's draft or slot names.
  for (const id of room.bedrooms?.occupants(key) || [])
    room.send(room.players.get(id).ws, { t: "bedroom-changed", key });
  room.feeds?.delete("rooms");
};
// A different design can have identical public decor. Refresh its circuits
// and mechanisms even after evacuation has emptied the admitted set.
const replaced = (room, key) => {
  room.refreshBedroomLighting?.(key, true);
  interiors?.refreshLayout?.(room, key);
  changed(room, key);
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
    // Already inside the island input gate. Stage 1's external caller
    // refreshes by RPC, but waiting on ourselves would stall this transfer.
    if (!await changeRoom(room.env, id, body, false)) return null;
    clear(room, source);
    clear(room, key);
    await gates?.refresh();
    replaced(room, source);
    replaced(room, key);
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
    }
  }
  const write = () => editLayout(room.env.DB, id, { ...body, action: operation });
  const state = placing && interiors ? await interiors.withLayoutEdit(room, key, item, write) : await write();
  if (!state) return null;
  const replacing = operation === "select" || operation === "restore" || operation === "resolve" && state.active === body.index;
  if (replacing) {
    clear(room, key);
    await gates?.refresh();
    replaced(room, key);
    return state;
  }
  if (affected?.length && state.active === body.index) clear(room, key, affected);
  // The circuit subscription is tied to the library version, even if only
  // an inactive slot was deleted and the visible design stayed the same.
  room.refreshBedroomLighting?.(key, false);
  // Only deleting a slot before the active design shifts its index. Keep
  // seats attached to that design without exposing its index in the feed.
  if (operation === "delete" && body.index <= state.active) interiors?.refreshLayout?.(room, key, state.active);
  if (placing && state.active === body.index) changed(room, key);
  return state;
};
