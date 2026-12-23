// The real room publication and parser with three local sockets and a moving door.
import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryD1 } from "./cloudflare-host.mjs";
import { publishRoom } from "../src/main-room.js";
import { BedroomLaptop, parseLaptop, VIDEO, AUDIO } from "../src/bedroom-laptop.js";

test("contract: a guest cannot publish and the hall receives only open-door audio", async t => {
  const DB = memoryD1(new URL("../migrations/", import.meta.url));
  DB.raw.exec(`INSERT INTO players(id,login,created_at,last_login_at) VALUES(1,'One',1,1);
    INSERT INTO character_repos(player_id,repo_id,checked_at) VALUES(1,101,1)`);
  const key = "HQ-22", angle = 23.04 * Math.PI / 180;
  await DB.batch(publishRoom(DB, 1, 101, { format: 1, room: key, palette: "cedar", lighting: "amber",
    furniture: "writing-desk", art: "none", rug: "none", shelf: ["none", "none", "none"], welcome: "Home" }));
  const gate = { key, owner: 1, zone: "hq", floor: -7, door: 25.12, radius: 36.75,
    sin: Math.sin(angle), cos: Math.cos(angle), audible: 1 };
  const player = (id, distance, bedroom) => ({ id, bedroom, zone: "hq", body: "One", login: "One", ws: id,
    x: gate.sin * distance, z: -gate.cos * distance, y: -7, inHub: true, bedroomPose: true });
  const owner = player(1, gate.radius, gate), guest = player(2, gate.radius, gate), hall = player(3, 24, null);
  const players = new Map([[1, owner], [2, guest], [3, hall]]), sent = [];
  const laptop = new BedroomLaptop({ players, env: { DB, BEDROOM_EDITOR: "1", ENVIRONMENT: "local",
    SITE_ORIGIN: "http://localhost:8787", BEDROOM_LAPTOP_OWNER: "1" },
    bedrooms: { rooms: new Map([[key, gate]]) }, send: (ws, msg) => sent.push({ ws, msg }) });
  t.after(() => laptop.stop());
  const command = (p, op, args) => laptop.command(p, parseLaptop({ key, op, ...args }));
  for (const p of players.values()) command(p, "watch");
  assert.deepEqual(sent.filter(row => row.msg.owner).map(row => row.ws), [1]);
  assert.equal(parseLaptop({ key, op: "youtube", id: "https://example.com", start: 0 }), null);
  await command(guest, "tab", { audio: true });
  assert.equal(laptop.source, null);
  await command(owner, "tab", { audio: true });
  command(guest, "stop");
  const picture = new ArrayBuffer(240), sound = new ArrayBuffer(4100);
  sent.length = 0;
  laptop.frame(guest, picture, VIDEO);
  laptop.frame(owner, picture, VIDEO);
  assert.deepEqual(sent.map(row => row.ws), [2]);
  sent.length = 0;
  laptop.frame(owner, sound, AUDIO);
  assert.deepEqual(sent.map(row => row.ws), [2, 3]);
  gate.audible = 0;
  laptop.sync();
  assert.ok(sent.some(row => row.ws === 3 && row.msg.level === 0 && !row.msg.media));
  owner.bedroom = null;
  laptop.sync();
  assert.equal(laptop.source, null);
  assert.ok(sent.some(row => row.ws === 2 && row.msg.level === 0 && !row.msg.media));
});
