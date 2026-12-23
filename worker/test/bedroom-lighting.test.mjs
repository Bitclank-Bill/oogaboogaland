import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryD1 } from "./cloudflare-host.mjs";
import { command, readLighting, refresh, writeLighting } from "../src/bedroom-lighting.js";
import { revisionOf } from "../src/appearance-revisions.js";

const fixture = async () => {
  const db = memoryD1(new URL("../migrations/", import.meta.url));
  // The sibling access, privacy and editor migrations supply these relations when installed.
  db.raw.exec(`
    CREATE VIEW IF NOT EXISTS bedroom_owners AS SELECT player_id, room_key FROM main_room_claims;
    CREATE TABLE IF NOT EXISTS bedroom_guests(owner INTEGER, guest INTEGER);
    CREATE TABLE IF NOT EXISTS bedroom_privacy(player_id INTEGER PRIMARY KEY, dnd INTEGER, suspend INTEGER);
    CREATE TABLE IF NOT EXISTS bedroom_layouts(player_id INTEGER PRIMARY KEY, version TEXT, designs TEXT);
    INSERT INTO players(id,login,created_at,last_login_at) VALUES(1,'home',0,1),(2,'guest',0,1);
    INSERT INTO character_repos(player_id) VALUES(1);
    INSERT INTO main_room_claims(room_key,player_id) VALUES('B1-10',1);
    INSERT INTO bedroom_guests(owner,guest) VALUES(1,2);
    INSERT INTO bedroom_privacy(player_id,dnd,suspend) VALUES(1,0,1);`);
  const design = { master: "side", lights: [
    { kind: "wall", at: "window", switch: "window", color: "#ffb752", brightness: 1 }
  ] };
  const layout = JSON.stringify({ architecture: design });
  db.raw.prepare("UPDATE main_room_claims SET layout=? WHERE player_id=1").run(layout);
  const { token } = db.raw.prepare("SELECT token FROM appearance_owners WHERE player_id=1").get();
  const revision = await revisionOf({ kind: "room", subject: "B1-10", token, layout });
  return { db, room: { owner: 1, key: "B1-10", slot: 0, design, layout, token, revision, library: null } };
};

test("regression: a guest switch request in flight cannot outlive suspension, removal or a layout change", async () => {
  const { db, room } = await fixture();
  const write = (id, index, on, version) => writeLighting(db, room, { id, guest: id === 2 },
    index, { index, on, version });
  assert.equal(await write(2, 0, false, 0), null);
  assert.deepEqual(await write(2, 1, false, 0), { bits: 13, version: 1 });
  assert.equal(await write(1, 0, false, 0), null);
  db.raw.exec("UPDATE bedroom_privacy SET dnd=1");
  assert.equal(await write(2, 1, true, 1), null);
  assert.deepEqual(await write(1, 0, false, 1), { bits: 12, version: 2 });
  assert.deepEqual(await write(1, 0, true, 2), { bits: 13, version: 3 });
  db.raw.exec("UPDATE bedroom_privacy SET suspend=0");
  assert.deepEqual(await write(2, 1, true, 3), { bits: 15, version: 4 });
  db.raw.exec("DELETE FROM bedroom_guests WHERE owner=1");
  assert.equal(await write(2, 1, false, 4), null);
  // Duplicates may look identical and a restored slot can reuse version zero.
  db.raw.exec(`INSERT INTO bedroom_layouts(player_id,version,designs)
    VALUES(1,'first','{"active":0,"slots":[{},{}]}')`);
  assert.equal(await write(1, 1, false, 4), null);
  room.library = "first";
  db.raw.exec("UPDATE bedroom_layouts SET designs=json_set(designs,'$.active',1)");
  assert.equal(await write(1, 1, false, 4), null);
  db.raw.exec("UPDATE bedroom_layouts SET designs=json_set(designs,'$.active',0), version='second'");
  assert.equal(await write(1, 1, false, 4), null);
  room.library = "second";
  db.raw.exec("UPDATE main_room_claims SET layout='{}' WHERE player_id=1");
  assert.equal(await write(1, 1, false, 4), null);
  assert.deepEqual(await readLighting(db, 1, 0), { bits: 15, version: 4 });
});

test("contract: an admitted guest moves one reachable rocker for both sockets until the library changes", async () => {
  const { db, room } = await fixture();
  const { key, revision } = room;
  const gate = { owner: 1, sin: 0, cos: 1, floor: -23.5, radius: 21, zone: "hq-basement" };
  const player = id => ({ id, bedroom: gate, zone: gate.zone, bedroomPose: true, visible: true, inHub: true,
    x: 2.8, y: gate.floor, z: -24.5, body: "ooga", ws: [] });
  const owner = player(1), guest = player(2);
  const island = { env: { DB: db, ENVIRONMENT: "local", SITE_ORIGIN: "http://localhost",
    BEDROOM_ACCESS: "1", BEDROOM_PRIVACY: "1", BEDROOM_LIGHTING: "1", BEDROOM_EDITOR: "1" },
    bedrooms: { rooms: new Map([[key, gate]]) }, players: new Map([[1, owner], [2, guest]]),
    send: (socket, msg) => socket.push(msg) };
  await command(island, owner, { watch: 7, key, revision });
  await command(island, guest, { watch: 8, key, revision });
  assert.deepEqual(guest.ws.pop(), { t: "lighting", watch: 8, bits: 15, version: 0, master: false, operate: true });
  assert.equal(owner.ws.pop().master, true);
  const tap = { watch: 8, index: 1, version: 0, on: false };
  guest.x = 0;
  await command(island, guest, tap);
  assert.equal(guest.ws.pop().denied, true);
  guest.x = 2.8;
  guest.bedroom = null;
  await command(island, guest, tap);
  assert.equal(guest.ws.pop().denied, true);
  guest.bedroom = gate;
  await command(island, guest, tap);
  const update = { t: "lighting", index: 1, bits: 13, version: 1 };
  assert.deepEqual(owner.ws.pop(), { ...update, watch: 7 });
  assert.deepEqual(guest.ws.pop(), { ...update, watch: 8 });
  refresh(island);
  assert.equal(guest.ws.pop().reset, true);
  assert.equal(owner.lighting, null);
  await command(island, guest, { ...tap, version: 1, on: true });
  assert.equal(guest.ws.pop().denied, true);
  assert.deepEqual(await readLighting(db, 1, 0), { bits: 13, version: 1 });
});

test("regression: a waiting player at the second threshold cannot start it before the first closes", () => {
  const { targets, INNER, OUTER } = globalThis.BL.bedroomDesign;
  for (const first of [INNER, OUTER]) {
    const second = first === INNER ? OUTER : INNER;
    assert.equal(targets(true, false, second, first, second, false), 0);
    assert.equal(targets(true, false, second, 0, second, false), second);
    assert.equal(targets(true, false, second, first, first | second, false), first);
    assert.equal(targets(true, true, second, first, first, false), INNER | OUTER);
    assert.equal(targets(true, false, 0, first | second, first | second, false), INNER | OUTER);
  }
});
