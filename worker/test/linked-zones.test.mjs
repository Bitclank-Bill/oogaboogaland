// Two players on different numbered homes in the same land (#1993, finding 1). The real Rooms' message handling, homes'
// motion adapter, movement directory, owners, topology and motion nodes, over their own bindings in one process.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { setTimeout as wait } from "node:timers/promises";
import "./cloudflare-host.mjs";
import * as protocol from "../src/protocol.js";
import * as studio from "../src/studio-policy.js";
import { sha256Hex } from "../src/crypto.js";
import { sfuClient } from "../src/sfu.js";
import { islandMotion } from "../src/island-motion.js";
import { fenced, linkedZone, offsetOf } from "../src/linked-zones.js";
import { MOST } from "../src/partition-policy.js";
import { routeUpgrade, socketHome, splitIsland, venueName } from "../src/socket-home.js";
const { DatabaseSync } = await import("node:sqlite");
const { MovementControl, MovementDirectory, MovementOwner } = await import("../src/movement-directory.js");
const { MotionControl, MotionNode, MotionTopology } = await import("../motion/transport.js");

const code = readFileSync(new URL("../src/room.js", import.meta.url), "utf8").replace(/import\s+[\s\S]*?from\s+"[^"]+";/g, "")
  .replace("export class Room", "class Room") + "\nglobalThis.Room = Room;";

function disk() {
  const db = new DatabaseSync(":memory:"), saved = new Map();
  return {
    sql: { exec(text, ...args) {
      const rows = db.prepare(text).all(...args);
      return { [Symbol.iterator]: () => rows.values(), toArray: () => rows, one() { assert.equal(rows.length, 1); return rows[0]; } };
    } },
    transactionSync(fn) { db.exec("begin"); try { const a = fn(); db.exec("commit"); return a; } catch (e) { db.exec("rollback"); throw e; } },
    async get(k) { return saved.get(k); }, async delete(k) { saved.delete(k); },
    async put(k, v) { if (typeof k === "string") saved.set(k, v); else for (const n in k) saved.set(n, k[n]); },
    async getAlarm() { return saved.get("alarm") ?? null; }, async setAlarm(at) { saved.set("alarm", at); }
  };
}

function world(t, vars = {}) {
  const response = globalThis.Response, pair = globalThis.WebSocketPair;
  globalThis.Response = class extends response {
    constructor(body, options) {
      if (options?.status !== 101) return void super(body, options);
      super(null);
      Object.defineProperty(this, "status", { value: 101 });
      this.webSocket = options.webSocket;
    }
  };
  class Socket extends EventTarget {
    readyState = 1;
    accept() {}
    send(data) { queueMicrotask(() => this.peer.dispatchEvent(new MessageEvent("message", { data }))); }
    close() {
      if (this.readyState !== 1) return;
      this.readyState = this.peer.readyState = 3;
      this.dispatchEvent(new Event("close"));
      this.peer.dispatchEvent(new Event("close"));
    }
  }
  globalThis.WebSocketPair = class { constructor() { const a = new Socket(), b = new Socket(); a.peer = b; b.peer = a; return [a, b]; } };
  // One object per name, made on its first call and started before it answers.
  const namespace = Type => {
    const made = new Map();
    return { made, getByName(name) {
      if (!made.has(name)) {
        let ready = Promise.resolve();
        const object = new Type({ id: { name }, storage: disk(), waitUntil() {}, getWebSockets: () => [],
          blockConcurrencyWhile: fn => (ready = Promise.resolve(fn())) }, env);
        made.set(name, new Proxy(object, { get: (o, k) => typeof o[k] !== "function" ? undefined :
          async (...args) => { await ready; return o[k](...args); } }));
      }
      return made.get(name);
    } };
  };
  const env = { ENVIRONMENT: "staging", MOVEMENT_HOST: "partitioned", MOVEMENT_PILOT: "1", DENSITY_BALANCE: "1", MOTION_STREAMS: "1", ...vars };
  env.MOVEMENT = namespace(MovementDirectory);
  env.MOVEMENT_OWNERS = namespace(MovementOwner);
  env.MOTION = namespace(MotionNode);
  env.MOTION_TOPOLOGY = namespace(MotionTopology);
  env.MOVEMENT_CONTROL = new MovementControl({}, env);
  env.MOTION_CONTROL = new MotionControl({}, env);
  const homes = new Map(), rooms = [];
  const socket = () => ({ sent: [], store: null, send(text) { this.sent.push(JSON.parse(text)); }, close(...why) { this.closed = why; },
    serializeAttachment(v) { this.store = JSON.parse(JSON.stringify(v)); }, deserializeAttachment() { return this.store; } });
  const context = { ...protocol, ...studio, sfuClient, sha256Hex, CAST_ROWS: [], splitIsland, venueName, socketHome, islandMotion, fenced, MOST,
    multiplayerRuntime: () => true, DurableObject: class { constructor(ctx, env) { this.ctx = ctx; this.env = env; } },
    WebSocketPair: class { constructor() { this[0] = socket(); this[1] = socket(); } },
    Response: class { constructor(body, init = {}) { this.status = init.status; this.webSocket = init.webSocket; } },
    WebSocketRequestResponsePair: class {}, URL, crypto, Date, Map, Set, console,
    setTimeout: (fn, ms) => { const timer = setTimeout(fn, ms); timer.unref?.(); return timer; }, clearTimeout };
  runInNewContext(code, context);
  async function join(id) {
    const route = await routeUpgrade(env, { id, login: "player-" + id });
    let ready, { room, sockets } = homes.get(route.name) || { sockets: [] };
    if (!room) homes.set(route.name, { sockets, room: room = new context.Room({ id: { name: route.name }, setWebSocketAutoResponse() {}, blockConcurrencyWhile: fn => (ready = fn()),
      acceptWebSocket(ws) { sockets.push(ws); }, getWebSockets: () => sockets, getWebSocketAutoResponseTimestamp: () => null,
      waitUntil() {}, storage: disk() }, env) });
    await ready;
    if (!rooms.includes(room)) rooms.push(room);
    await room.fetch({ url: "https://island.invalid/room", headers: new Headers({ upgrade: "websocket", "x-player-id": String(id),
      "x-player-login": "player-" + id, "x-player-display": "Player " + id, "x-player-contributor": "1", ...route.headers }) });
    const ws = sockets.at(-1), p = room.players.get(id), seen = new Map();
    let read = 0;
    // Past the claim, which the cast decides and other checks cover.
    p.body = "fixture-" + id;
    room.motion.changed(p);
    const me = { id, room, ws, p, home: route.name,
      say: msg => room.handleMessage(ws, JSON.stringify(msg)),
      zone(name) { me.say({ t: "zone", name }); },
      pose(x, y, z) { me.say({ t: "pose", x, y, z, yaw: 0 }); },
      // The other homes' players as this page has them: what net.js keeps of each `outside` part of a frame.
      others() {
        for (; read < ws.sent.length; read++) {
          const m = ws.sent[read];
          if (!m.outside) continue;
          if (m.outside.reset) seen.clear();
          for (const other of m.outside.remove) seen.delete(other);
          for (const a of m.outside.add) seen.set(a.id, { zone: a.zone, x: a.x, y: a.y, z: a.z });
          for (let i = 0; i < m.ps.length; i += 5) if (seen.has(m.ps[i])) Object.assign(seen.get(m.ps[i]), { x: m.ps[i + 1], y: m.ps[i + 2], z: m.ps[i + 3] });
        }
        return seen;
      } };
    return me;
  }
  t.after(async () => {
    for (const room of rooms) room.players.clear();
    await wait(200);
    for (const node of env.MOTION.made.values()) { const s = await node.stats(); if (s.ok) await node.abort(s.epoch); }
    globalThis.Response = response;
    if (pair) globalThis.WebSocketPair = pair; else delete globalThis.WebSocketPair;
  });
  // The motion adapter's own timers run it while poses flow. A probe finds what a resting home missed.
  async function until(check, what) {
    for (let i = 0; i < 150; i++) {
      if (check()) return;
      if (i % 10 === 9) for (const room of rooms) room.motion.tick();
      await wait(20);
    }
    assert.fail(what + "\n" + JSON.stringify(rooms.map(r => r.motion.stats())));
  }
  return { join, until, env };
}
const spot = (a, x, y, z) => a && Math.hypot(a.x - x, a.y - y, a.z - z) < .01;

const LANDS = ["outside", "between", "rainforest", "rainforest-under", "bifrost", "repos", "disc", "mirror", "bifrost.chamber",
  "lab.hall", "lab.cleanroom", "factory.hall", "factory.hangar", "byzantine-keep", "byzantine-keep.y6r1", "byzantine-keep.halls",
  "byzantine-keep.hbeneath", "dsb-outside", "dsb-transit", "dsb-maxis", "dsb-farmer.shop", "dsb-farmer.ranch"];

test("regression: two homes show each other their players in every land, and nobody elsewhere (#1993)", async t => {
  const w = world(t), a = await w.join(1), b = await w.join(2), c = await w.join(3);
  assert.notEqual(a.home, b.home, "The first two arrivals have different homes");
  for (const p of [a, b, c]) { p.zone("outside"); p.pose(p.id, 0, 30); }
  await w.until(() => a.others().has(2) && b.others().has(1), "outside");
  let n = 0;
  for (const zone of LANDS) {
    if (zone === "outside") continue;
    n++;
    // The same numbers in every land: only the zone tells them apart.
    for (const p of [a, b]) { p.zone(zone); p.pose(10 * p.id, 0, 30 + n); }
    await w.until(() => spot(a.others().get(2), 20, 0, 30 + n) && spot(b.others().get(1), 10, 0, 30 + n), zone);
    assert.equal(a.others().get(2).zone, zone);
    // The one who stayed on the island sees them on the parts of it, and in no other land.
    const near = protocol.seenTogether(zone, "outside");
    await w.until(() => c.others().has(b.id) === (near && b.home !== c.home) && c.others().has(a.id) === (near && a.home !== c.home), zone + " from the island");
  }
});

test("rule: a player who leaves a land is gone from it at once, and arrives only where they next stand", async t => {
  const w = world(t), a = await w.join(1), b = await w.join(2);
  for (const p of [a, b]) { p.zone("outside"); p.pose(p.id, 0, 30); p.zone("byzantine-keep"); p.pose(p.id, 0, 40); }
  await w.until(() => a.others().get(2)?.zone === "byzantine-keep", "together");
  // No pose yet in the new land.
  b.zone("lab.hall");
  await w.until(() => !a.others().has(2), "left");
  a.zone("lab.hall"); a.pose(1, 0, 5);
  await wait(400);
  assert.ok(!a.others().has(2), "Not shown at the place they left");
  b.pose(2, 0, 6);
  await w.until(() => spot(a.others().get(2), 2, 0, 6), "arrived");
  // The next area of one land keeps them in view, and moves zone and position together.
  for (const p of [a, b]) { p.zone("byzantine-keep"); p.pose(140, 0, p.id); }
  await w.until(() => a.others().get(2)?.zone === "byzantine-keep", "back");
  a.ws.sent.length = 0;
  const before = b.p.motionSession, clear = m => m.outside && (m.outside.reset || m.outside.remove.length);
  // others() reads on from where it was.
  const frames = a.ws.sent;
  b.zone("byzantine-keep.y6r1");
  await wait(250);
  b.pose(-150, 0, 2);
  await w.until(() => frames.some(m => m.outside?.add.some(p => p.zone === "byzantine-keep.y6r1")), "crossed");
  assert.ok(!frames.some(clear));
  assert.deepEqual(frames.flatMap(m => m.outside?.add || []).map(p => [p.zone, p.x]), [["byzantine-keep.y6r1", -150]]);
  assert.equal(b.p.motionSession, before);
});

test("rule: a returning page's own position counts, and a land can be left out of the link", async t => {
  const w = world(t, { UNLINKED_LANDS: "dsb" }), a = await w.join(1), b = await w.join(2);
  // A reconnecting page sends its position, then its zone, and nothing more while it stands still.
  for (const p of [a, b]) { p.pose(p.id, 0, 40); p.zone("factory.hall"); }
  await w.until(() => spot(a.others().get(2), 2, 0, 40) && spot(b.others().get(1), 1, 0, 40), "resting");
  for (const p of [a, b]) { p.zone("dsb-outside"); p.pose(p.id, 0, 40); }
  await w.until(() => !a.others().has(2) && !b.others().has(1), "unlinked");
  await wait(400);
  assert.ok(!a.others().has(2));
  assert.equal(a.p.motionSession, null);
});

test("rule: HQ's rock is private in the island scene, and open ground in lands with coordinates of their own", () => {
  for (const zone of ["outside", "between", "rainforest", "disc", "mirror", "lab", "factory", "hq", "sphere-3", "unknown", "constructor"])
    assert.ok(fenced(zone, 0, -7, 0), zone);
  for (const zone of ["byzantine-keep", "byzantine-keep.hbeneath", "dsb-outside", "lab.hall", "bifrost.chamber"])
    assert.equal(fenced(zone, 0, -7, 0), false, zone);
  for (const zone of ["none", "hq", "hq-basement", "sphere", "sphere-3", "arcade.hall", "ghost-arena", "emberden", "emberden-aquarium", "dsb-studio", "scene-orbit"])
    assert.equal(linkedZone(zone), false, zone);
  assert.deepEqual({ ...offsetOf("outside") }, { x: 0, z: 0 });
});
