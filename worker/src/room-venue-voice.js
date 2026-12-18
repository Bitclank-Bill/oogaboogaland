// Common public venue subscriptions. Never share another listener's links, a
// lease, a session reference or a private generation bump with the group.
import { audienceRoom, voiceAudible, voiceListener, voiceTogether } from "./protocol.js";
import { STUDIO_ZONE } from "./studio-policy.js";

// Exact same zone and uncomplicated permissions only. The regular planner
// remains authoritative for crossings, poker, private suites and calls.
export function venueAudience(room) {
  if (!(room.capacity > 32) || room.env?.ENVIRONMENT !== "staging" || room.copy) return;
  const now = Date.now(), speakers = new Map();
  let first, n = 0;
  for (const p of room.players.values()) {
    const v = p.voice;
    if (!v.sub && !v.track) continue;
    if (!v.sub || v.passive || p.held || p.travel || p.zone === "outside" || p.call || p.blendTo ||
        p.pokerVoice != null || p.pokerNear != null || p.suite || p.suiteEntry || p.roomLock ||
        p.outdoor?.state === "open" || !voiceListener(p, room.studio)) return;
    if (room.socketHome && !(p.seat?.until > now && p.seat.source === room.ctx.id.name)) return;
    first ||= p;
    if (p.zone !== first.zone || !voiceTogether(first, p)) return;
    n++;
    if (v.track) {
      if (!v.pub || !voiceAudible(p, room.studio)) return;
      speakers.set(p.id, v.gen || 0);
    }
  }
  if (!first) return;
  const bridge = room.siteBridge();
  // Every eligible local speaker is already present. Add chat and remote
  // sources independently, through the existing listener-specific checks.
  function extra(p) {
    if (!p.voice.sub || !room.links?.get(p.id)?.size) return [];
    const plan = new Map([[p.id, []]]);
    audienceRoom.addSources(room, plan, p);
    bridge?.plan(plan, p);
    return plan.get(p.id);
  }
  return { speakers, n, zone: first.zone, extra };
}

// The WebSocket orders changes. A wake, failed write, replacement socket,
// session restart or transition from an ordinary list requires a fresh base.
export function sendVenueAudience(room, { speakers, n, zone, extra }) {
  const old = room.commonVoices, version = {}, bridge = room.siteBridge();
  room.commonVoices = { speakers, version };
  const put = [], drop = [];
  for (const [id, gen] of speakers) if (old?.speakers.get(id) !== gen) put.push(id, gen);
  if (old) for (const id of old.speakers.keys()) if (!speakers.has(id)) drop.push(id);
  const same = !put.length && !drop.length;
  let full, delta;
  // Pre-encode the potentially large common part only once, then append each
  // socket's private additions and counts. The receiver excludes itself.
  const prefix = frame => JSON.stringify({ t: "voice-shared", ...frame }).slice(0, -1);
  for (const p of room.players.values()) {
    const v = p.voice;
    if (room.env.VOICE_ROOM_PILOT === "1") room.voiceMovement(p, room.motion?.assignment(p));
    bridge?.observe(p);
    if (!v.sub) {
      p.commonVoice = null;
      if (p.sent !== "" && room.send(p.ws, { t: "voice", peers: [], gens: [] })) p.sent = "";
      continue;
    }
    const others = audienceRoom.ears(room, p.id) + (bridge?.listeners(p) || 0);
    const listeners = zone === STUDIO_ZONE ? n - 1 + others : undefined;
    const ears = listeners === undefined ? (v.track ? n - speakers.size : 0) + others : 0;
    const more = [];
    for (const id of extra(p)) {
      const gen = room.voiceSource(id)?.gen || 0, bump = v.reopened?.[id] || 0;
      more.push([id, gen < 0 ? gen - bump : gen + bump]);
    }
    for (const key in v.reopened) {
      const id = Number(key);
      if (id !== p.id && speakers.has(id)) more.push([id, speakers.get(id) + v.reopened[id]]);
    }
    const fields = { ...(room.aquarium ? { zone } : {}), ...(listeners === undefined ? {} : { listeners }), ...(ears ? { ears } : {}) };
    const tail = JSON.stringify({ more, ...fields });
    const prior = p.commonVoice;
    const base = old && prior?.version === old.version && prior.socket === p.ws &&
      prior.sub === v.sub && prior.delta === v.delta && p.sent === "shared";
    if (base && same && tail === prior.tail) { prior.version = version; continue; }
    let text;
    if (!v.delta) {
      // Older clients still receive the ordinary list, with no self entry.
      const all = new Map(speakers);
      all.delete(p.id);
      for (const [id, gen] of more) all.set(id, gen);
      const peers = [...all.keys()].sort((a, b) => a - b);
      text = JSON.stringify({ t: "voice", peers, gens: peers.map(id => all.get(id)), ...fields });
    } else {
      if (!base && !full) {
        const rows = [];
        for (const [id, gen] of speakers) rows.push(id, gen);
        full = prefix({ reset: true, put: rows });
      }
      const head = base ? delta ||= prefix({ put, drop }) : full;
      text = head + "," + tail.slice(1);
    }
    if (room.send(p.ws, text)) {
      p.commonVoice = { version, socket: p.ws, sub: v.sub, delta: v.delta, tail };
      p.sent = "shared";
    }
  }
}
