// Ember Den's hosted tables (games/poker.js on game-host.js, #962): the server deals and each page hears only what its
// seat may see, the deal follows poker-rules.js's order, NPCs play a whole hand on their own clocks, a table nobody
// follows keeps no timer, and each account's chips outlive a reload, a restart and nothing past the account's deletion.
// Also the Worker's side: a signed-out page watches, the lobby's summaries are cached, and DELETE /api/me reaches every
// table.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import * as protocol from "../src/protocol.js";
import { poker, VENUES, TABLE_COUNT, ACTION_MS, BANK_MS, HAND_GAP_MS, FIRST_DEAL_MS, AWAY_MS } from "../src/games/poker.js";
import { ghostHunt } from "../src/games/ghost-hunt.js";
import { gameName } from "../src/games.js";
import { createGameSummaries, forgetGameAccounts } from "../src/game-summaries.js";
import { routeFixture } from "./routes.mjs";
import "../../src/js/game-wire.js";

const RULES = globalThis.BL.pokerRules, CARRY = globalThis.BL.pokerCarry;
const KINDS = new Map([[poker.id, poker], [ghostHunt.id, ghostHunt]]);
const TABLE = "poker:table-1:v1";

// The host in a context of its own, as game-host.test.mjs builds it, with storage, timers and sockets stood in for.
const harness = ({ stored = new Map(), puts = [], failing = { put: false }, now = 1.7e12 } = {}) => {
  const clock = { now };
  const timers = [], accepted = [];
  const socket = () => ({
    sent: [], closed: null, store: null,
    send(m) { if (typeof m === "string") this.sent.push(JSON.parse(m)); },
    close(code, reason) { this.closed = { code, reason }; },
    serializeAttachment(v) { this.store = v === null ? null : JSON.parse(JSON.stringify(v)); },
    deserializeAttachment() { return this.store; }
  });
  class WebSocketPair { constructor() { this[0] = socket(); this[1] = socket(); } }
  class Response { constructor(body, init = {}) { this.body = body; this.status = init.status; this.webSocket = init.webSocket; } }
  class Clock extends Date { constructor(...a) { super(...(a.length ? a : [clock.now])); } static now() { return clock.now; } }
  const kindOf = (name) => {
    const [kind, venue, version] = String(name).split(":"), k = KINDS.get(kind);
    return k && k.venues.includes(venue) && version === `v${k.version}` ? k : null;
  };
  const source = readFileSync(new URL("../src/game-host.js", import.meta.url), "utf8")
    .replace(/import\s+[\s\S]*?from\s+"[^"]+";/g, "").replace(/import\s+"[^"]+";/g, "")
    .replace("export class GameHost", "class GameHost") + "\nglobalThis.GameHost = GameHost;";
  const context = { ...protocol, kindOf, BL: globalThis.BL, WebSocketPair, Response, WebSocketRequestResponsePair: class {}, Date: Clock,
    DurableObject: class { constructor(ctx, env) { this.ctx = ctx; this.env = env; } },
    Map, Set, Object, JSON, Promise, ArrayBuffer, DataView, Math, String, Number,
    setTimeout: (fn, ms) => { timers.push({ fn, at: clock.now + ms }); return timers.length; }, clearTimeout: () => {} };
  runInNewContext(source, context);
  let ready = null;
  const alarm = { at: null };
  // A put of several keys lands whole or (with `failing.put`) not at all, as Durable Object storage's does; `puts` records each.
  const storage = { list: async ({ prefix }) => new Map([...stored].filter(([k]) => k.startsWith(prefix))), get: async (k) => structuredClone(stored.get(k)),
    put: async (k, v) => {
      const entries = typeof k === "string" ? { [k]: v } : k;
      puts.push(Object.keys(entries));
      if (failing.put) throw new Error("storage write failed");
      for (const [key, value] of Object.entries(entries)) stored.set(key, structuredClone(value));
    },
    delete: async (k) => { for (const key of [].concat(k)) stored.delete(key); }, getAlarm: async () => alarm.at, setAlarm: async (at) => { alarm.at = at; } };
  const ctx = { setWebSocketAutoResponse() {}, blockConcurrencyWhile: (fn) => (ready = fn()), acceptWebSocket: (ws) => accepted.push(ws),
    getWebSockets: () => accepted.filter((ws) => !ws.closed && ws.store), storage };
  const host = new context.GameHost(ctx, {});
  const connect = async (headers) => {
    await ready;
    const before = accepted.length;
    const res = await host.fetch({ headers: new Headers({ upgrade: "websocket", "x-game-name": TABLE, ...headers }) });
    return { res, ws: accepted[before] };
  };
  const player = (id, name = TABLE) => connect({ "x-player-id": String(id), "x-player-login": `p${id}`, "x-player-display": `Name${id}`, "x-player-contributor": "1", "x-game-name": name });
  const watcher = (name = TABLE) => connect({ "x-game-watcher": "1", "x-game-name": name });
  const send = (ws, m) => host.webSocketMessage(ws, JSON.stringify(m));
  // Runs every timer due by `ms` from now, in order, the clock moving to each; `each` after every one, stopping there
  // (the clock where that timer ran) if it returns true.
  const run = (ms, each = null) => {
    const until = clock.now + ms;
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      if (!timers.length || timers[0].at > until) break;
      const t = timers.shift();
      clock.now = t.at;
      t.fn();
      if (each && each() === true) return;
    }
    clock.now = until;
  };
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  // The alarm as the runtime fires it: at its time, cleared as it runs, until `ms` from now.
  const alarms = async (ms) => {
    const until = clock.now + ms;
    while (alarm.at !== null && alarm.at <= until) {
      clock.now = Math.max(clock.now, alarm.at);
      alarm.at = null;
      await host.alarm();
      await settle();
    }
    clock.now = until;
  };
  return { host, player, watcher, send, run, timers, stored, puts, failing, clock, alarm, alarms, settle, ready: () => ready };
};
const states = (ws) => ws.sent.filter((m) => m.t === "state").map((m) => m.s);
const last = (ws) => states(ws).at(-1);
// Plays a seat's turn the moment its page hears it is up: calls, or checks.
const autoplay = (h, sockets) => () => {
  for (const ws of sockets) {
    const s = last(ws);
    if (s && s.you && s.you.seat >= 0 && s.game.turn === s.you.seat && s.game.legal && ws.played !== `${s.game.hand}:${s.game.version}`) {
      ws.played = `${s.game.hand}:${s.game.version}`;
      h.send(ws, { t: "act", a: s.game.legal.check ? "check" : "call", h: s.game.hand, v: s.game.version });
    }
  }
};
const totalChips = (game) => game.seats.reduce((n, s) => n + (s ? s.stack + s.totalBet : 0), 0);

test("each table is its own instance at venues the practice list names, and signed-out pages may only watch", async () => {
  assert.equal(TABLE_COUNT, CARRY.npcSeats.length, "the count comes from the practice tables' list");
  assert.deepEqual(VENUES.slice(0, 2), ["table-1", "table-2"]);
  assert.equal(gameName("poker", "table-1"), TABLE);
  assert.equal(gameName("poker", `table-${TABLE_COUNT + 1}`), "", "no table past the floor's");
  const h = harness();
  const w = await h.watcher();
  assert.equal(w.res.status, 101);
  assert.ok(w.ws.sent[0].t === "welcome" && w.ws.sent[0].you < 0, "a watcher's id is never an account's");
  const s = last(w.ws);
  assert.equal(s.you, null);
  assert.equal(s.game.seats.filter(Boolean).length, CARRY.NPC_COUNTS[0], "the practice table's NPCs, where it seats them");
  await h.send(w.ws, { t: "sit" });
  assert.equal(last(w.ws).game.seats.filter((x) => x && !x.bot).length, 0, "a watcher cannot sit");
  const other = harness();
  await other.ready();
  const refused = await other.host.fetch({ headers: new Headers({ upgrade: "websocket", "x-game-name": "ghost-hunt:arena:v1", "x-game-watcher": "1" }) });
  assert.equal(refused.status, 403, "a kind with no watchers refuses one");
});

test("deal privacy: before a showdown no page holds another seat's hole card, and nothing is logged", async () => {
  const quiet = ["log", "info", "warn", "error", "debug"].map((k) => [k, console[k]]);
  const logged = [];
  for (const [k] of quiet) console[k] = (...a) => logged.push(a);
  try {
    const h = harness();
    const a = (await h.player(1)).ws, b = (await h.player(2)).ws, w = (await h.watcher()).ws, c = (await h.player(3)).ws;
    await h.send(a, { t: "sit", seat: 2 });
    await h.send(b, { t: "sit", seat: 7 });
    h.run(20 * 60000, autoplay(h, [a, b]));
    const sockets = [[a, "u1"], [b, "u2"], [w, null], [c, null]];
    let checked = 0, showdowns = 0, revealed = 0;
    for (const [ws, me] of sockets) for (const s of states(ws)) {
      const g = s.game, open = g.phase === "showdown" && g.result && g.result.revealed;
      if (g.phase === "showdown") showdowns++;
      assert.equal(g.board.length, { waiting: 0, preflop: 0, flop: 3, turn: 4, river: 5, showdown: g.board.length }[g.phase], "only the board dealt so far");
      g.seats.forEach((seat) => {
        if (!seat) return;
        const shown = seat.cards.some((x) => x !== null);
        if (seat.id === me) return;
        if (shown) { revealed++; assert.ok(open && seat.inHand && !seat.folded, `seat ${seat.id} shown to ${me} only at a showdown, a contender's`); }
        checked++;
      });
    }
    assert.ok(checked > 1000 && showdowns > 10 && revealed > 0, `many hands looked at (${checked} seats, ${showdowns} showdowns)`);
    for (const s of states(a)) if (s.game.phase !== "waiting" && s.game.seats[2].inHand) assert.ok(s.game.seats[2].cards.every((x) => Number.isInteger(x)), "a player always sees their own two cards");
    assert.ok(states(w).every((s) => s.you === null && s.game.legal === null), "a watcher is offered no move");
    assert.deepEqual(logged, [], "nothing logged");
  } finally {
    for (const [k, f] of quiet) console[k] = f;
  }
});

test("the deal follows poker-rules.js: two rounds from the dealer's left, then a burn before the flop, the turn and the river", async () => {
  // Fisher-Yates swaps card i with randomInt(i + 1): answering each draw with i leaves the deck in order, so every card
  // dealt is its own position in the deck. Every later draw (the NPCs' rolls) is 99: they check or call.
  let queue = [];
  globalThis.crypto.getRandomValues = (a) => { a[0] = queue.length ? queue.shift() : 99; return a; };
  try {
    const g = poker.create(1.7e12, {}, TABLE), rules = g.debug.rules, p1 = { id: 1, login: "p1", display: "One" }, p2 = { id: 2, login: "p2", display: "Two" };
    let now = 1.7e12;
    g.join(p1, now); g.join(p2, now);
    g.message(p1, { t: "sit", seat: 2 }, now);
    g.message(p2, { t: "sit", seat: 7 }, now);
    // Table 1's NPCs sit at 0 and 5 (poker-carry.js), so the dealer is seat 0 and the deal goes 2, 5, 7, 0, twice.
    assert.deepEqual(rules.snapshot(null).seats.map((s, i) => s ? i : -1).filter((i) => i >= 0), [0, 2, 5, 7]);
    queue = Array.from({ length: 51 }, (_, k) => 51 - k);
    now += FIRST_DEAL_MS;
    g.step(now);
    const hole = (id) => rules.snapshot(id).seats.find((s) => s && s.id === id).cards;
    assert.equal(rules.snapshot(null).dealer, 0);
    assert.deepEqual(hole("u1"), [0, 4]);
    assert.deepEqual(hole(CARRY.botId(0, 5)), [1, 5]);
    assert.deepEqual(hole("u2"), [2, 6]);
    assert.deepEqual(hole(CARRY.botId(0, 0)), [3, 7]);
    assert.deepEqual(g.stateFor(p1).game.seats[2].cards, [0, 4], "a page hears its own cards");
    assert.deepEqual(g.stateFor(p1).game.seats[7].cards, [null, null], "and nobody else's");
    for (let guard = 0; guard < 200 && rules.playing; guard++) {
      for (const p of [p1, p2]) {
        const s = g.stateFor(p).game;
        if (s.legal) g.message(p, { t: "act", a: s.legal.check ? "check" : "call", h: s.hand, v: s.version }, now);
      }
      now += 1000;
      g.step(now);
    }
    // Card 8 burnt, the flop 9 to 11, 12 burnt, the turn 13, 14 burnt, the river 15.
    assert.deepEqual(rules.snapshot(null).board, [9, 10, 11, 13, 15]);
  } finally {
    delete globalThis.crypto.getRandomValues;
  }
});

test("a whole hand with NPCs: they act on their own think times inside the clock, the hand settles, the next comes after the gap", async () => {
  const h = harness();
  const a = (await h.player(1)).ws, w = (await h.watcher()).ws;
  await h.send(a, { t: "sit", seat: 4 });
  const start = last(w).game, chips = totalChips(start);
  assert.equal(start.phase, "waiting");
  const moves = [];
  let seen = "";
  h.run(10 * 60000, () => {
    autoplay(h, [a])();
    const s = last(w);
    if (s.clock && `${s.game.hand}:${s.clock.startAt}` !== seen) { seen = `${s.game.hand}:${s.clock.startAt}`; moves.push({ seat: s.clock.seat, at: s.clock.startAt, until: s.clock.actionAt, hand: s.game.hand }); }
  });
  const all = states(w), hand1 = all.filter((s) => s.game.hand === 1), hand2 = all.find((s) => s.game.hand === 2);
  assert.ok(hand1.some((s) => s.game.phase === "showdown"), "hand 1 reached its end");
  const end = hand1.filter((s) => s.game.phase === "showdown").at(-1);
  assert.equal(totalChips(end.game), chips, "no chip made or lost");
  assert.ok(hand2, "and the next hand came");
  assert.ok(all.every((s) => !s.clock || s.clock.actionAt - s.clock.startAt === ACTION_MS), "every turn has its action clock");
  // An NPC's turn ends when the next opens: always after a think of a second or more, and inside its action clock.
  const npcs = new Set(start.seats.map((s, i) => s && s.bot ? i : -1).filter((i) => i >= 0));
  let thought = 0;
  for (let i = 0; i + 1 < moves.length; i++) if (npcs.has(moves[i].seat) && moves[i + 1].hand === moves[i].hand) {
    const took = moves[i + 1].at - moves[i].at;
    assert.ok(took >= 1000 && took <= ACTION_MS, `an NPC thought ${took} ms`);
    thought++;
  }
  assert.ok(thought > 5, "NPC turns were timed");
  // The gap: the showdown names when the next hand comes, HAND_GAP_MS on, and it comes then.
  const sent = w.sent.filter((m) => m.t === "state"), shown = sent.find((m) => m.s.game.hand === 1 && m.s.game.phase === "showdown");
  assert.equal(shown.s.nextHandAt - shown.now, HAND_GAP_MS);
  assert.ok(sent.find((m) => m.s.game.hand === 2).now >= shown.s.nextHandAt);
});

test("a seated player's clock runs out into their time bank, then checks or folds for them", async () => {
  const h = harness();
  const a = (await h.player(1)).ws;
  await h.send(a, { t: "sit", seat: 4 });
  let turnAt = 0;
  h.run(10 * 60000, () => { const s = last(a); if (!turnAt && s.game.turn === 4 && s.clock) turnAt = s.clock.startAt; });
  assert.ok(turnAt > 0, "the player's turn came");
  const s = states(a).find((x) => x.clock && x.clock.seat === 4);
  assert.equal(s.clock.bankAt - s.clock.actionAt, BANK_MS, "a connected player's bank stands behind the clock");
  const after = states(a).find((x) => x.game.seats[4] && x.game.seats[4].lastAction && x.game.seats[4].lastAction !== "Small blind" && x.game.seats[4].lastAction !== "Big blind");
  assert.ok(["Check", "Fold"].includes(after.game.seats[4].lastAction), "the clock checked or folded");
  assert.ok(last(a).you.bank < BANK_MS, "and spent the bank");
});

test("a table nobody follows keeps no timer and no alarm; it picks up where it stood when someone comes back", async () => {
  const h = harness();
  await h.ready();
  assert.ok((await h.host.summary(TABLE)).seats.some(Boolean), "a lobby read wakes it");
  assert.equal(h.timers.length, 0, "and starts nothing");
  const w = await h.watcher();
  assert.equal(h.timers.length, 1, "someone watching: the table plays");
  h.run(30000);
  const playing = last(w.ws).game;
  assert.ok(playing.hand >= 1);
  h.host.webSocketClose(w.ws, 1000, "", true);
  h.run(5000);
  assert.equal(h.timers.length, 0, "nobody left: no timer, so the object sleeps");
  assert.equal(h.alarm.at, null, "and no alarm");
  assert.equal(h.stored.has("game"), false, "and no game record");
  const frozen = h.host.game.state().game;
  h.clock.now += 60 * 60000;
  const back = await h.watcher();
  const resumed = last(back.ws);
  assert.equal(resumed.game.hand, frozen.hand, "the same hand");
  assert.equal(resumed.game.version, frozen.version, "where it stood");
  if (resumed.clock) assert.ok(resumed.clock.actionAt > h.clock.now, "its clock carried on from where it stood, not run out");
  assert.equal(h.timers.length, 1);
});

test("an account's chips are kept: a reload keeps the seat, a restart keeps the stack, and deleting the account drops both", async () => {
  const stored = new Map();
  const h = harness({ stored });
  let a = (await h.player(1)).ws;
  await h.send(a, { t: "sit", seat: 3 });
  await h.settle();
  assert.deepEqual(stored.get("account:1"), { stack: RULES.BUY_IN, at: h.clock.now }, "kept as the player sits, stamped for the sweep");
  h.run(5 * 60000, autoplay(h, [a]));
  // A reload: the newer socket replaces the older, and the seat stays.
  a = (await h.player(1)).ws;
  assert.equal(last(a).you.seat, 3, "a reload keeps the seat");
  h.run(60000, autoplay(h, [a]));
  await h.settle();
  const between = last(a);
  assert.ok(between.game.hand > 1);
  const kept = stored.get("account:1").stack;
  assert.ok(Number.isSafeInteger(kept));
  // A page gone past AWAY_MS stands at the next hand's start, its stack kept.
  h.host.webSocketClose(a, 1000, "", true);
  const w = (await h.watcher()).ws;
  h.run(AWAY_MS + 3 * 60000);
  await h.settle();
  assert.ok(last(w).game.seats.every((s) => !s || s.bot), "gone too long, the player stood");
  const stack = stored.get("account:1").stack;
  // A restart (a deploy): a fresh instance over the same storage seats the player with what was kept.
  const again = harness({ stored });
  const b = (await again.player(1)).ws;
  await again.send(b, { t: "sit", seat: 3 });
  assert.equal(last(b).game.seats[3].stack, stack > 0 ? stack : RULES.BUY_IN, "the stack outlived the instance");
  // DELETE /api/me: the socket is closed, the seat goes and so does the record.
  assert.equal(await again.host.forgetAccount(TABLE, 1), true);
  assert.deepEqual(b.sent.at(-1), { t: "kick", reason: "deleted" });
  assert.equal(stored.has("account:1"), false, "the record is gone");
  const watcherWs = (await again.watcher()).ws;
  assert.ok(last(watcherWs).game.seats.every((s) => !s || s.bot), "and the seat");
  again.run(60000);
  await again.settle();
  assert.equal(stored.has("account:1"), false, "and nothing writes it again");
});

test("watchers have their own cap, and a signed-in player arriving at a full table takes a watcher's place, never refused for them", async () => {
  const h = harness(), { sockets, watchers } = poker.limits;
  assert.ok(watchers > 0 && watchers < sockets, "watchers leave room for players");
  const seen = [];
  for (let i = 0; i < watchers; i++) seen.push((await h.watcher()).ws);
  const extra = (await h.watcher()).ws;
  assert.deepEqual(extra.sent, [{ t: "kick", reason: "full" }], "past their cap a watcher is refused");
  const players = [];
  for (let id = 1; id <= sockets; id++) {
    const { ws } = await h.player(id);
    assert.equal(ws.sent[0].t, "welcome", `player ${id} was let in`);
    players.push(ws);
  }
  assert.equal(h.host.sockets.size, sockets);
  assert.ok(seen.every((ws) => ws.sent.at(-1).t === "kick" && ws.sent.at(-1).reason === "full"), "every watcher made room");
  assert.ok(players.every((ws) => !ws.closed), "and no player was put out");
  assert.deepEqual((await h.player(sockets + 1)).ws.sent, [{ t: "kick", reason: "full" }], "only a table full of players refuses one");
  assert.deepEqual((await h.watcher()).ws.sent, [{ t: "kick", reason: "full" }]);
});

test("an account's record is swept 30 days after it was last written or joined with, so none outlives a deletion that never arrived", async () => {
  const DAY = 86400000, stored = new Map();
  const h = harness({ stored });
  const a = (await h.player(1)).ws, b = (await h.player(2)).ws;
  await h.send(a, { t: "sit", seat: 3 });
  await h.send(b, { t: "sit", seat: 6 });
  await h.settle();
  assert.ok(stored.has("account:1") && stored.has("account:2"));
  assert.ok(h.alarm.at !== null && h.alarm.at <= h.clock.now + 30 * DAY, "writing a record sets the sweep");
  h.host.webSocketClose(a, 1000, "", true);
  h.host.webSocketClose(b, 1000, "", true);
  await h.settle();
  h.clock.now += 20 * DAY;
  // Account 2 comes back: its record's sweep starts over. Account 1 never does (deleted, say, with its table unreachable).
  const back = (await h.player(2)).ws;
  h.host.webSocketClose(back, 1000, "", true);
  await h.settle();
  h.clock.now += 11 * DAY;
  await h.host.alarm();
  assert.equal(stored.has("account:1"), false, "a record nobody refreshed for 30 days goes");
  assert.ok(stored.has("account:2"), "one refreshed lately stays");
  assert.equal(h.alarm.at, stored.get("account:2").at + 30 * DAY, "and the next sweep is set for it");
});

test("a table that fails to let go of an account on deletion is asked again", async () => {
  const tries = new Map();
  const GAMES = { idFromName: (name) => ({ name }), get: (id) => ({ forgetAccount: async () => {
    const n = (tries.get(id.name) || 0) + 1;
    tries.set(id.name, n);
    if (id.name === TABLE && n === 1) throw new Error("overloaded");
    return true;
  } }) };
  assert.equal(await forgetGameAccounts({ GAMES }, 123, [0]), TABLE_COUNT, "every table confirmed in the end");
  assert.equal(tries.get(TABLE), 2);
  assert.equal(tries.get("poker:table-2:v1"), 1);
});

test("a sit takes back a stand asked for mid-hand, and the time bank is drawn on only by a page still connected", async () => {
  const h = harness();
  const a = (await h.player(1)).ws;
  await h.send(a, { t: "sit", seat: 3 });
  h.run(FIRST_DEAL_MS + 10);
  await h.send(a, { t: "stand" });
  assert.equal(last(a).you.standing, true);
  await h.send(a, { t: "sit" });
  assert.equal(last(a).you.standing, false, "taken back");
  h.run(HAND_GAP_MS + 5 * 60000, autoplay(h, [a]));
  assert.equal(last(a).you.seat, 3, "still seated hands later");
  // Gone when its action clock runs out, the player gets no bank: the clock checks or folds for them then.
  const g = poker.create(1.7e12, {}, TABLE), p = { id: 9, login: "p9", display: "Nine" };
  let now = 1.7e12;
  g.join(p, now);
  g.message(p, { t: "sit", seat: 3 }, now);
  for (let guard = 0; guard < 400 && !(g.stateFor(p).game.turn === 3 && g.stateFor(p).clock); guard++) { now += 250; g.step(now); }
  const clock = g.stateFor(p).clock;
  assert.equal(clock.seat, 3);
  g.leave(p, now);
  g.step(clock.actionAt - 1);
  assert.equal(g.stateFor(null).game.turn, 3, "the action clock still runs");
  g.step(clock.actionAt);
  const after = g.stateFor(null).clock;
  assert.ok(!after || after.startAt !== clock.startAt, "played when its action clock ran out, no bank");
});

test("a player who asks to stand mid-hand has their turns checked or folded, stands at the next hand, and keeps the chips", async () => {
  const stored = new Map();
  const h = harness({ stored });
  const a = (await h.player(1)).ws;
  await h.send(a, { t: "sit", seat: 3 });
  h.run(FIRST_DEAL_MS + 10);
  assert.ok(last(a).game.phase !== "waiting", "a hand is under way");
  await h.send(a, { t: "stand" });
  assert.equal(last(a).you.standing, true);
  h.run(3 * 60000);
  await h.settle();
  assert.equal(last(a).you.seat, -1, "stood");
  assert.equal(last(a).you.stack, stored.get("account:1").stack, "with the stack the record keeps");
});

test("a page's messages are read strictly and spend the POKER bucket", () => {
  assert.equal(poker.parse(null), false);
  assert.equal(poker.parse({ t: 1 }), false);
  assert.equal(poker.parse({ t: "dance" }), null);
  assert.deepEqual(poker.parse({ t: "sit", seat: 4 }), { t: "sit", seat: 4 });
  assert.deepEqual(poker.parse({ t: "sit", seat: 99 }), { t: "sit", seat: -1 });
  assert.equal(poker.parse({ t: "act", a: "shove", h: 1 }), null);
  assert.equal(poker.parse({ t: "act", a: "raise", h: 1, v: 2 }), null, "a raise names its amount");
  assert.equal(poker.parse({ t: "act", a: "fold", h: 1 }), null, "an act names the version it was chosen at");
  assert.deepEqual(poker.parse({ t: "act", a: "raise", n: 40, h: 3, v: 7, extra: "x" }), { t: "act", a: "raise", n: 40, h: 3, v: 7 });
  assert.deepEqual(poker.parse({ t: "act", a: "fold", n: 40, h: 3, v: 7 }), { t: "act", a: "fold", n: 0, h: 3, v: 7 });
  for (const t of ["sit", "stand", "refill", "act"]) assert.equal(poker.bucketOf(t), "poker");
  assert.ok(poker.buckets.poker.rate > 0 && poker.buckets.poker.burst > 0);
});

// ---------- the Worker's side ----------
const SITE = "https://obl.ruleswithoutrulers.com";
const FAR = Math.floor(Date.now() / 1000) + 86400;
const database = (login, id = 123) => {
  const player = { id, login, banned_at: null, created_at: 1, token_hash: "h", expires_at: FAR, last_used_at: FAR };
  return { prepare: (sql) => ({ bind: (...values) => ({ sql, values, first: async () => player, run: async () => ({}) }) }), batch: async () => [] };
};
const CAST = [{ handle: "new-ooga", github_login: "new-ooga", joined_at: "2026-09-01T00:00:00Z", last_commit_at: "2026-10-01T00:00:00Z" }];

test("a signed-out page reaches a table as a watcher, with no identity of its own, limited by its address", async () => {
  const { worker } = routeFixture({ cast: CAST });
  let forwarded = null, limitedBy = null;
  const GAMES = { idFromName: (name) => ({ name }), get: () => ({ fetch: async (request) => { forwarded = request; return new Response("accepted"); } }) };
  const env = { SITE_ORIGIN: SITE, DB: database("visitor"), GAMES, GAME_LIMITER: { limit: async ({ key }) => { limitedBy = key; return { success: true }; } } };
  const forged = { origin: SITE, upgrade: "websocket", "x-player-id": "999", "x-player-login": "victim", "x-player-contributor": "1", "x-game-name": "poker:table-2:v1", "cf-connecting-ip": "203.0.113.9" };
  assert.equal((await worker.fetch(new Request(`${SITE}/game/poker/table-1`, { headers: forged }), env)).status, 200);
  assert.equal(forwarded.headers.get("x-game-name"), TABLE);
  assert.equal(forwarded.headers.get("x-game-watcher"), "1");
  for (const k of ["x-player-id", "x-player-login", "x-player-contributor"]) assert.equal(forwarded.headers.get(k), null, k);
  assert.equal(limitedBy, "ip:203.0.113.9");
  forwarded = null;
  assert.equal((await worker.fetch(new Request(`${SITE}/game/ghost-hunt/arena`, { headers: forged }), env)).status, 401, "other games still need a sign-in");
  assert.equal(forwarded, null);
});

test("the lobby reads every table's public summary once, then serves it from the cache", async () => {
  const cached = new Map(), asked = [];
  const cache = { match: async (k) => cached.get(k.url)?.clone() || undefined, put: async (k, r) => { cached.set(k.url, r); } };
  const GAMES = { idFromName: (name) => ({ name }), get: (id) => ({ summary: async (name) => { asked.push(name); assert.equal(name, id.name); return { table: VENUES.indexOf(name.split(":")[1]) }; } }) };
  const handle = createGameSummaries(() => cache), waits = [], ctx = { waitUntil: (p) => waits.push(p) };
  const read = (path = "/api/games/poker") => handle(new Request(SITE + path), { GAMES }, new URL(SITE + path), ctx);
  const first = await read();
  await Promise.all(waits);
  assert.equal(first.status, 200);
  assert.match(first.headers.get("cache-control"), /public, max-age=\d+/);
  const body = await first.json();
  assert.deepEqual(Object.keys(body.venues), VENUES);
  assert.equal(body.venues["table-2"].table, 1);
  assert.equal(asked.length, TABLE_COUNT);
  assert.equal((await read()).status, 200);
  assert.equal(asked.length, TABLE_COUNT, "the second read came from the cache");
  assert.equal((await read("/api/games/ghost-hunt")).status, 404, "only a kind with a lobby");
  assert.equal((await read("/api/games/poker?x=1")).status, 404);
  // A table's own summary holds no card in anyone's hand.
  const g = poker.create(1.7e12, {}, TABLE);
  g.join({ id: 1, login: "p1", display: "One" }, 1.7e12);
  g.message({ id: 1 }, { t: "sit" }, 1.7e12);
  g.step(1.7e12 + FIRST_DEAL_MS);
  const summary = g.summary(1.7e12);
  assert.ok(summary.hand === 1 && summary.seats.every((s) => !s || !("cards" in s)));
});

test("deleting an account reaches every table that keeps chips", async () => {
  const forgotten = [];
  const GAMES = { idFromName: (name) => ({ name }), get: (id) => ({ forgetAccount: async (name, who) => { assert.equal(name, id.name); forgotten.push([name, who]); return true; } }) };
  assert.equal(await forgetGameAccounts({ GAMES }, 123), TABLE_COUNT);
  assert.deepEqual(forgotten.map(([name]) => name), VENUES.map((v) => gameName("poker", v)));
  assert.ok(forgotten.every(([, who]) => who === 123));
  const { worker } = routeFixture({ cast: CAST });
  forgotten.length = 0;
  const response = await worker.fetch(new Request(`${SITE}/api/me`, { method: "DELETE", headers: { origin: SITE, cookie: "__Host-obl_session=held" } }), { SITE_ORIGIN: SITE, DB: database("new-ooga"), GAMES });
  assert.equal(response.status, 204);
  assert.equal(forgotten.length, TABLE_COUNT, "DELETE /api/me asked every table");
});

// ---------- review findings (#967) ----------
// Runs the table until `until(state)` holds for the page's latest state, its seat calling or checking meanwhile unless
// `until` holds first. Returns that state.
const playUntil = (h, ws, until, ms = 10 * 60000) => {
  let hit = null;
  const play = autoplay(h, [ws]);
  h.run(ms, () => {
    const s = last(ws);
    if (s && until(s)) { hit = s; return true; }
    play();
    if (until(last(ws))) { hit = last(ws); return true; }
  });
  return hit;
};
const myTurn = (s) => s.you && s.you.seat >= 0 && s.game.turn === s.you.seat && !!s.game.legal;

test("a repeated or late act is refused once the table has moved on, even when its seat holds the next turn in the same hand", async () => {
  // NPCs check or call (every draw answers 99), so the same hand comes round to the player again on a later street.
  globalThis.crypto.getRandomValues = (a) => { a[0] = 99; return a; };
  try {
    const g = poker.create(1.7e12, {}, TABLE), p = { id: 1, login: "p1", display: "One" };
    let now = 1.7e12;
    g.join(p, now);
    g.message(p, { t: "sit", seat: 3 }, now);
    const until = (test) => { for (let guard = 0; guard < 2000 && !test(g.stateFor(p)); guard++) { now += 250; g.step(now); } return g.stateFor(p); };
    const first = until(myTurn);
    const tap = { t: "act", a: first.game.legal.check ? "check" : "call", h: first.game.hand, v: first.game.version };
    assert.equal(g.message(p, tap, now), true);
    const street = first.game.phase;
    const again = until((s) => myTurn(s) && s.game.phase !== street);
    assert.equal(again.game.hand, first.game.hand, "the same hand, the player's turn on a later street");
    // The second tap (or the first delivered twice) arrives now: refused, and the page hears so.
    const before = g.debug.rules.version;
    assert.equal(g.message(p, tap, now), true, "the page is answered");
    assert.equal(g.debug.rules.version, before, "nothing played");
    assert.equal(g.stateFor(p).you.ack, tap.v, "the refusal names the version it refused");
    assert.ok(g.stateFor(p).game.legal, "and the turn is still the player's to choose");
    // Chosen at the version now, it plays.
    assert.equal(g.message(p, { ...tap, a: again.game.legal.check ? "check" : "call", v: again.game.version }, now), true);
    assert.notEqual(g.debug.rules.version, before);
  } finally {
    delete globalThis.crypto.getRandomValues;
  }
});

test("a host recreated mid-flop resumes the same hand: the same cards, pot and clocks, and no decision replayed or lost", async () => {
  const stored = new Map();
  const h = harness({ stored });
  const a = (await h.player(1)).ws;
  await h.send(a, { t: "sit", seat: 3 });
  const flop = playUntil(h, a, (s) => s.game.phase === "flop" && myTurn(s));
  assert.ok(flop && flop.game.pot > 0, "the player's turn on the flop, chips in the pot");
  await h.settle();
  const saved = stored.get("game");
  assert.ok(saved && saved.data, "the hand is in storage");
  assert.equal(JSON.stringify(saved).includes("Name1") ? "kept" : "", "kept", "the record is the table's own (it is never sent)");
  // A deploy: a fresh object over the same storage, a moment later, and the page comes back.
  const again = harness({ stored, now: h.clock.now + 2000 });
  const b = (await again.player(1)).ws;
  const back = last(b);
  for (const k of ["hand", "phase", "version", "pot", "turn", "dealer"]) assert.deepEqual(back.game[k], flop.game[k], k);
  assert.deepEqual(back.game.board, flop.game.board, "the same flop");
  assert.deepEqual(back.game.seats[3].cards, flop.game.seats[3].cards, "the same hole cards");
  assert.deepEqual(back.clock, flop.clock, "the turn's clock where it stood");
  assert.equal(back.you.seat, 3);
  // The preflop decisions were taken once: replaying a preflop act is refused.
  const preflop = states(a).find((s) => s.game.hand === flop.game.hand && s.game.phase === "preflop" && myTurn(s));
  await again.send(b, { t: "act", a: "call", h: flop.game.hand, v: preflop.game.version });
  assert.equal(last(b).game.version, flop.game.version, "a stale act replays nothing");
  // And the hand plays on to its end on the new object, its chips all there.
  const chips = totalChips(flop.game);
  const end = playUntil(again, b, (s) => s.game.hand === flop.game.hand && s.game.phase === "showdown");
  assert.ok(end, "the same hand reached its showdown");
  assert.equal(totalChips(end.game), chips, "no chip made or lost across the restart");
});

test("a hand's settlement is written whole with the table's record, and a failed write leaves the hand to be settled again", async () => {
  const stored = new Map(), puts = [], failing = { put: false };
  const h = harness({ stored, puts, failing });
  const a = (await h.player(1)).ws;
  await h.send(a, { t: "sit", seat: 3 });
  await h.settle();
  const before = stored.get("account:1").stack;
  const river = playUntil(h, a, (s) => s.game.hand === 1 && s.game.phase === "river" && myTurn(s));
  assert.ok(river, "hand 1 at the player's river turn");
  await h.settle();
  const mid = structuredClone(stored.get("game"));
  // Storage fails as the hand settles: nothing of it lands, neither the stacks nor the table's record.
  failing.put = true;
  const end = playUntil(h, a, (s) => s.game.hand === 1 && s.game.phase === "showdown");
  assert.ok(end);
  await h.settle();
  assert.equal(stored.get("account:1").stack, before, "the failed settlement wrote no stack");
  assert.deepEqual(stored.get("game").data.rules.version, mid.data.rules.version, "nor the table past the last write");
  // The runtime resets an object whose confirmed write failed: the next comes up on the last record and settles it.
  failing.put = false;
  puts.length = 0;
  const again = harness({ stored, puts, now: h.clock.now + 1000 });
  const b = (await again.player(1)).ws;
  assert.equal(last(b).game.hand, 1);
  assert.equal(last(b).game.phase, "river", "the hand stands where storage last had it");
  const settled = playUntil(again, b, (s) => s.game.hand === 1 && s.game.phase === "showdown");
  await again.settle();
  assert.equal(stored.get("account:1").stack, settled.game.seats[3].stack, "settled once storage takes it");
  assert.ok(puts.some((keys) => keys.includes("account:1") && keys.includes("game")), "the stack and the table's record in one write");
});

test("everyone gone mid-hand: the clocks keep their absolute deadlines, an alarm plays the hand out, and nothing moves forward", async () => {
  const h = harness();
  const a = (await h.player(1)).ws;
  await h.send(a, { t: "sit", seat: 3 });
  const mine = playUntil(h, a, myTurn);
  assert.ok(mine);
  // Gone for ten seconds, inside the action clock: back, the deadlines are where they were.
  h.host.webSocketClose(a, 1000, "", true);
  assert.ok(h.alarm.at !== null && h.alarm.at <= mine.clock.actionAt, "an alarm for the turn's deadline");
  h.clock.now += 10000;
  let b = (await h.player(1)).ws;
  assert.deepEqual(last(b).clock, mine.clock, "neither the action clock nor the bank moved forward");
  // Gone for two minutes: the alarm checks or folds for them as the clock runs out, the NPCs act, and the hand ends.
  h.host.webSocketClose(b, 1000, "", true);
  await h.alarms(120000);
  b = (await h.player(1)).ws;
  const s = last(b);
  assert.ok(s.game.hand > mine.game.hand || s.game.phase === "showdown", "the hand played out while nobody was there");
  assert.ok(["Check", "Fold"].includes(s.game.seats[3].lastAction) || s.game.phase === "showdown", "the player's clock checked or folded");
  assert.ok(!s.clock || s.clock.startAt <= h.clock.now, "no clock pushed into the future");
});

test("watchers and the lobby see seat labels, never a signed-in player's name or account id", async () => {
  const h = harness();
  const a = (await h.player(1)).ws, b = (await h.player(2)).ws, w = (await h.watcher()).ws;
  await h.send(a, { t: "sit", seat: 3 });
  await h.send(b, { t: "sit", seat: 6 });
  playUntil(h, a, (s) => s.game.phase === "showdown", 3 * 60000);
  const leaks = (text) => /Name[12]|\bu[12]\b|"p[12]"/.test(text);
  for (const msg of w.sent) assert.ok(!leaks(JSON.stringify(msg)), `a watcher heard no name or id: ${JSON.stringify(msg).slice(0, 120)}`);
  const seen = last(w).game.seats;
  assert.equal(seen[3].name, "Player 4");
  assert.equal(seen[3].id, "seat-3");
  const summary = JSON.stringify(await h.host.summary(TABLE));
  assert.ok(!leaks(summary), "nor does the lobby");
  // A signed-in page sees the names, and only its own account id.
  const theirs = last(b).game.seats;
  assert.equal(theirs[3].name, "Name1");
  assert.equal(theirs[3].id, "seat-3");
  assert.equal(theirs[6].id, "u2");
  assert.ok(last(b).game.history.some((line) => line.includes("Name1")), "the history names them too");
});
