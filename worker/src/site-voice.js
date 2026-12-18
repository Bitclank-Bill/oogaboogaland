// Private Room-to-Room microphone resolution. The roster never sees media references. Public
// outside listeners share an acoustic space. Other eligible pairs require the island's mutual link.
import { inVoice, voiceLinked } from "./protocol.js";
import { STUDIO_ZONE, studioCanSpeak, studioHostAllowed } from "./studio-policy.js";

const publicPlayer = p => p && !p.held && !p.travel && !p.suite && !p.suiteEntry && !p.roomLock;
const outside = p => p.zone === "outside" && !!p.body && !p.blendTo && !p.voice.passive;
const hears = (p, q, links) => !p.call && (outside(p) && q.outside || voiceLinked(links, p.id, q.id));
const bounded = async call => {
  let timer;
  try {
    const reply = Promise.resolve(call).then(value => {
      value?.[Symbol.dispose]?.();
      return value;
    });
    return await Promise.race([reply, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("Voice grant unavailable")), 2000);
    })]);
  } finally { clearTimeout(timer); }
};

export function siteVoice(room) {
  const name = room.ctx.id.name;
  const remote = key => room.env.ROOM.getByName(key);
  const island = () => name === "island" ? room : remote("island");
  const routes = () => room.roster.voices();
  const local = p => publicPlayer(p) && routes().get(p.id)?.source === name;
  const sourceGen = p => {
    if (!p.voice.pub || !p.voice.track || p.call) return 0;
    if (p.zone === STUDIO_ZONE && (!studioCanSpeak(room.studio, p) ||
        !studioHostAllowed(room.env, room.studio.hostId))) return 0;
    return p.voice.gen;
  };
  let timer, refreshing, ready = name === "island";

  // Lost revocation notifications must not leave an established remote subscription open.
  // Recheck only Rooms with outstanding subscriptions. Sender validation includes generation.
  function arm() {
    if (timer || !room.players.size || !routes().size) return;
    timer = setTimeout(() => {
      timer = null;
      room.background(verifyOpen());
    }, 5000);
  }
  async function verifyOpen() {
    // At most one liveness request per source Room, shared by all local listeners.
    const groups = new Map(), live = new Map();
    for (const p of room.players.values()) {
      for (const id of Object.values(p.voice.mids || {})) {
        const route = routes().get(id);
        if (!route?.gen || route.source === name || room.players.has(id)) continue;
        if (!groups.has(route.source)) groups.set(route.source, new Set());
        groups.get(route.source).add(id);
      }
    }
    if (!groups.size) return;
    const jobs = [...groups].map(async ([source, ids]) => {
      const versions = await bounded(remote(source).siteVersions());
      for (const row of versions) if (ids.has(row.id)) live.set(row.id, row);
    });
    await Promise.allSettled([...jobs, refresh()]);
    for (const p of room.players.values()) {
      const v = p.voice, closed = [];
      for (const [mid, id] of Object.entries(v.mids || {})) {
        const route = routes().get(id), verified = live.get(id);
        if (!groups.get(route?.source)?.has(id) || room.players.has(id)) continue;
        if (verified && route.gen === verified.gen && hears(p, verified, ready ? room.links : null)) continue;
        closed.push(mid);
        const counts = v.reopened ||= {};
        counts[id] = (counts[id] || 0) + 1;
        delete v.mids[mid];
      }
      if (!closed.length) continue;
      p.sent = null;
      room.receiverChanged?.(p);
      room.saveAttachment(p);
      room.background(room.queueClose(v.sub, closed));
    }
    room.updateVoice();
    arm();
  }

  function summary(p) {
    if (!publicPlayer(p)) return null;
    return { audio: 1 | (inVoice(p) ? 2 : 0) | (p.muted ? 4 : 0) | (p.call ? 8 : 0),
      listener: !!p.voice.sub && !p.call, gen: sourceGen(p), outside: !p.call && outside(p) };
  }
  function observe(p) {
    const v = summary(p);
    const tag = v && [v.audio, v.listener, v.gen, v.outside].join("/");
    if (tag !== p.siteVoiceTag) { p.siteVoiceTag = tag; room.roster.changed(); }
  }
  function plan(desired) {
    const sources = routes();
    for (const p of room.players.values()) {
      if (!p.voice.sub || !local(p)) continue;
      const peers = desired.get(p.id), seen = new Set(peers);
      for (const q of sources.values()) {
        if (!q.gen || q.source === name || room.players.has(q.id) || seen.has(q.id)) continue;
        if (hears(p, q, ready ? room.links : null)) peers.push(q.id);
      }
      peers.sort((a, b) => a - b);
    }
    return desired;
  }
  function listeners(p) {
    if (!local(p)) return 0;
    let count = 0;
    for (const q of routes().values()) if (q.source !== name && q.listener && hears(p, q, ready ? room.links : null)) count++;
    return count;
  }

  // Every receiving Room resolves its own requests, grouped by publishing Room. Only the
  // provider's publication session and track are returned, never its receive session.
  async function resolve(p, ids) {
    const results = new Map(), groups = new Map();
    if (!local(p) || !p.voice.sub) return results;
    const receiver = routes().get(p.id);
    for (const id of ids) {
      const route = routes().get(id);
      if (!route?.gen || route.source === name || room.players.has(id) || !hears(p, route, ready ? room.links : null)) continue;
      if (!groups.has(route.source)) groups.set(route.source, []);
      groups.get(route.source).push({ id, gen: route.gen });
    }
    await Promise.allSettled([...groups].map(async ([source, list]) => {
      const rows = await bounded(remote(source).sitePublications(p.id, name, list));
      if (room.players.get(p.id) !== p || routes().get(p.id) !== receiver || !local(p) || !p.voice.sub) return;
      for (const row of rows) {
        const route = routes().get(row.id);
        if (ids.has(row.id) && route?.source === source && route.gen === row.gen &&
            hears(p, route, ready ? room.links : null)) results.set(row.id, row);
      }
    }));
    if (results.size) arm();
    return results;
  }

  async function publications(listener, owner, requests) {
    const receiver = routes().get(listener);
    if (!receiver?.listener || receiver.source !== owner || owner === name ||
        !Array.isArray(requests) || !requests.length || requests.length > 64) return [];
    const linked = requests.filter(q => !receiver.outside || !routes().get(q.id)?.outside);
    const confirmed = linked.length ? await bounded(island().linkViewOf(listener)) : null;
    if (receiver !== routes().get(listener)) return [];
    const result = [];
    for (const q of requests) {
      const p = room.players.get(q.id);
      if (!local(p) || !q.gen || sourceGen(p) !== q.gen ||
          !(receiver.outside && outside(p) || confirmed?.linked.includes(q.id))) continue;
      const row = { id: q.id, gen: q.gen, session: p.voice.pub, track: p.voice.track };
      if (room.env.VOICE_VERIFY_ROOM === "1" && receiver.outside && outside(p)) {
        const lease = p.roomVoice;
        if (!lease || lease.version !== q.gen || lease.expiresAt <= Date.now()) continue;
        row.proof = { key: lease.key, epoch: lease.epoch, version: lease.version, expiresAt: lease.expiresAt };
      }
      result.push(row);
    }
    return result;
  }

  function versions() {
    const rows = [];
    for (const p of room.players.values()) if (local(p) && sourceGen(p)) {
      rows.push({ id: p.id, gen: sourceGen(p), outside: outside(p) });
    }
    return rows;
  }

  async function refresh() {
    if (name === "island" || !room.players.size) return;
    try { await bounded(room.refreshLinks()); ready = true; }
    catch { ready = false; room.links.clear(); }
    room.enforceStudio();
  }
  function invalidate() {
    // Also covers account deletion and withdrawals from another app, which can
    // affect distant subscribers even when the island has no players.
    const peers = new Set();
    for (const route of routes().values()) if (route.source !== name) peers.add(route.source);
    for (const key of peers) room.background(bounded(remote(key).siteLinkRefresh()).catch(() => {}));
  }
  function changed() {
    room.enforceStudio();
    arm();
    if (!ready && !refreshing && room.players.size) {
      refreshing = refresh().finally(() => { refreshing = null; });
      room.background(refreshing);
    }
  }
  async function link(p, msg) {
    if (!room.linkToken(p)) return;
    const peers = new Set(room.players.keys());
    if (local(p)) for (const id of routes().keys()) peers.add(id);
    const reply = await bounded(island().applyLink(p.id, msg, [...peers]));
    const names = new Set();
    for (const r of routes().values()) if (r.source !== name && r.source !== "island" &&
        (msg.t === "link-all" || r.id === msg.to)) names.add(r.source);
    for (const key of names) room.background(bounded(remote(key).siteLinkRefresh()).catch(() => {}));
    await refresh();
    if (reply && room.players.get(p.id) === p) room.sendLinks(p, reply.refused, reply.all, reply.n);
  }
  return { summary, observe, plan, listeners, resolve, publications, versions, changed, refresh, link, invalidate };
}
