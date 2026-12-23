import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryD1 } from "./cloudflare-host.mjs";
import { readLighting, writeLighting } from "../src/bedroom-lighting.js";

test("regression: a guest switch request in flight cannot outlive suspension or removal", async () => {
  const db = memoryD1(new URL("../migrations/", import.meta.url));
  // The sibling access and privacy migrations supply these relations when installed.
  db.raw.exec(`
    CREATE VIEW IF NOT EXISTS bedroom_owners AS SELECT player_id, room_key FROM main_room_claims;
    CREATE TABLE IF NOT EXISTS bedroom_guests(owner INTEGER, guest INTEGER);
    CREATE TABLE IF NOT EXISTS bedroom_privacy(player_id INTEGER PRIMARY KEY, dnd INTEGER, suspend INTEGER);
    INSERT INTO players(id,login,created_at,last_login_at) VALUES(1,'home',0,1),(2,'guest',0,1);
    INSERT INTO character_repos(player_id) VALUES(1);
    INSERT INTO main_room_claims(room_key,player_id) VALUES('B1-10',1);
    INSERT INTO bedroom_guests(owner,guest) VALUES(1,2);
    INSERT INTO bedroom_privacy(player_id,dnd,suspend) VALUES(1,0,1);`);
  const design = { master: "side", lights: [
    { kind: "wall", at: "window", switch: "window", color: "#ffb752", brightness: 1 }
  ] };
  const room = { owner: 1, key: "B1-10", slot: 0, design };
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
  assert.deepEqual(await readLighting(db, 1, 0), { bits: 15, version: 4 });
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
