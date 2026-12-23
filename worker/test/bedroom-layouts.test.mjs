// Exercise the same D1 batches used by owner edits and repository updates.
import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryD1 } from "./cloudflare-host.mjs";
import { editLayout, ownerLayouts, publication } from "../src/bedroom-layouts.js";
import { changeRoom, publishRoom } from "../src/main-room.js";

test("contract: placements follow the account through moves and stale-key updates, and stay private after replacement", async () => {
  const DB = memoryD1(new URL("../migrations/", import.meta.url));
  DB.raw.exec(`INSERT INTO players(id,login,created_at,last_login_at) VALUES(1,'One',1,1),(2,'Two',1,1);
    INSERT INTO character_repos(player_id,repo_id,checked_at) VALUES(1,101,1),(2,202,1)`);
  const base = { format: 1, room: "HQ-22", palette: "lagoon", lighting: "amber", furniture: "console",
    art: "orchard", rug: "diamond", shelf: ["books", "apple", "plant"], welcome: "Home" };
  await DB.batch(publishRoom(DB, 1, 101, base));
  const edit = (state, action, fields) => editLayout(DB, 1, { room: state.room, version: state.version, index: 0, action, ...fields });
  const initial = await ownerLayouts(DB, 1);
  const position = { x: -2, z: 3.25, yaw: 90 };
  const moved = await edit(initial, "place", { item: "worktop", position });
  assert.equal(await edit(initial, "restore"), null);
  assert.equal(await edit(moved, "place", { item: "worktop", position: { ...position, x: 0 } }), null);
  assert.equal(await editLayout(DB, 2, { ...moved, index: 0, action: "restore" }), null);
  const saved = await edit(moved, "duplicate", { name: "Study" });
  const full = await edit(saved, "duplicate", { name: "Evening" });
  assert.equal(await edit(full, "duplicate", { name: "Extra" }), null);
  assert.ok(await changeRoom({ DB }, 1, { action: "move", source: base.room, room: "B1-10" }));
  await DB.batch(publishRoom(DB, 2, 202, { format: 1, room: base.room }));
  await DB.batch(await publication(DB, 1, 101, "B1-10", { ...base, palette: "cedar" }, null));
  const read = id => JSON.parse(DB.raw.prepare("SELECT layout FROM main_room_claims WHERE player_id = ?").get(id).layout);
  assert.deepEqual(read(2), { format: 1, room: base.room });
  assert.deepEqual(read(1), { ...base, room: "B1-10", palette: "cedar", placements: { worktop: position } });
  const active = await ownerLayouts(DB, 1);
  assert.equal(active.slots[1].base.palette, "lagoon");
  const conflict = { x: -2, z: 1.5, yaw: 180 };
  await edit(active, "place", { item: "worktop", position: conflict });
  await DB.batch(await publication(DB, 1, 101, "B1-10", { ...base, furniture: "writing-desk" }, null));
  const waiting = await ownerLayouts(DB, 1);
  assert.equal(waiting.conflict.item, "worktop");
  assert.equal(read(1).furniture, "console");
  await edit(waiting, "resolve", { item: "worktop", position });
  assert.equal(read(1).furniture, "writing-desk");
  DB.raw.exec("DELETE FROM main_room_claims WHERE player_id = 1");
  assert.equal(await ownerLayouts(DB, 1), null);
  await DB.batch(publishRoom(DB, 1, 101, { format: 1, room: "HQ-23" }));
  const retained = await ownerLayouts(DB, 1);
  assert.ok(retained.retained);
  assert.equal(retained.slots.length, 3);
  await edit(retained, "select", { index: 1 });
  assert.deepEqual(read(1).placements, { worktop: position });
  DB.raw.exec("DELETE FROM players WHERE id = 1");
  assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM bedroom_layouts").get().n, 0);
});

test("rule: only admitted occupants see physical motion and only affected occupants leave for precision placement", async () => {
  const { motion, commit } = await import("../src/bedroom-moves.js");
  const { parseClientMessage } = await import("../src/protocol.js");
  const DB = memoryD1(new URL("../migrations/", import.meta.url));
  DB.raw.exec(`INSERT INTO players(id, login, created_at, last_login_at) VALUES (1, 'Studio', 1, 1);
    INSERT INTO character_repos(player_id, repo_id, checked_at) VALUES (1, 101, 1)`);
  const room = "HQ-22", angle = 23.04 * Math.PI / 180;
  const frame = { owner: 1, sin: Math.sin(angle), cos: Math.cos(angle), radius: 36.75 };
  const player = (id, x, z) => [id, { id, ws: id, visible: true, inHub: true, body: "studio", zone: "hq", y: -7,
    x: frame.sin * (frame.radius + z) - x * frame.cos, z: -frame.cos * (frame.radius + z) - x * frame.sin }];
  const players = new Map([player(1, 0, 0), player(2, -2, 3.25), player(3, 0, -2)]);
  const sent = [], moved = [];
  const island = { players, env: { DB, BEDROOM_EDITOR: "1", SITE_ORIGIN: "http://localhost:8787" },
    send: (ws, packet) => sent.push([ws, packet]), bedrooms: {
      rooms: new Map([[room, frame]]), occupants: () => [1, 2], evacuate: (key, ids) => moved.push([key, ids]) } };
  await DB.batch(publishRoom(DB, 1, 101, { format: 1, room, palette: "lagoon", furniture: "writing-desk", rug: "diamond" }));
  const { version } = await ownerLayouts(DB, 1);
  const item = "worktop", position = { x: -2, z: 3.25, yaw: 90 };
  const msg = parseClientMessage(JSON.stringify({ t: "furniture", key: room, item, position, version, owner: 2 }));
  await motion(island, players.get(2), msg);
  assert.equal(sent.length, 0);
  await motion(island, players.get(1), msg);
  assert.deepEqual(sent, [[2, { t: "furniture", key: room, item, position }]]);
  const edit = { action: "layout", operation: "place", index: 0, room, item, position, version };
  assert.equal(await commit(island, 1, edit), null);
  players.get(2).interiorBusy = { key: room, i: 16 };
  assert.equal(await commit(island, 1, { ...edit, precision: true }), null);
  players.get(2).interiorBusy = null;
  assert.ok(await commit(island, 1, { ...edit, precision: true }));
  assert.equal(await commit(island, 1, { ...edit, precision: true }), null);
  assert.deepEqual(moved, [[room, [2]]]);
});
