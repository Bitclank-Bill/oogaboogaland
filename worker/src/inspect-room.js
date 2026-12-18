// Room-only detail for a continuous Inspector watch, discarded on sleep or at the end of the lease. No timers,
// retained player or socket references, account IDs or message contents. Fixed names bound malformed traffic.
const TYPES = new Set(["pose", "here", "visible", "hub", "body", "zone", "back", "travel", "hp", "prop", "hand",
  "react", "chat", "pm", "link", "link-all", "call", "mute", "studio", "chalk", "gallery-lift", "suite",
  "binary", "community", "site-roster-resync", "rejected", "unknown"]);
const TICKS = 256;
const NON_ASCII = /[^\x00-\x7f]/;

// Count WebSocket payload bytes before compression, without allocating an encoded copy. An isolated surrogate
// becomes the three-byte replacement character, a pair a single four-byte code point.
export function payloadBytes(data) {
  if (typeof data !== "string") return data.byteLength;
  let bytes = data.length;
  if (!NON_ASCII.test(data)) return bytes;
  for (let i = 0; i < data.length; i++) {
    const c = data.codePointAt(i);
    if (c > 0xffff) { bytes += 2; i++; }
    else if (c >= 0x800) bytes += 2;
    else if (c >= 0x80) bytes++;
  }
  return bytes;
}

export function roomMetrics(from) {
  const late = new Float64Array(TICKS);
  let ticks = 0, lastTick = 0;
  const changed = new WeakMap();
  let pending = 0, oldest = 0;
  const messages = {}, bytes = {};
  const counts = { from, sends: 0, sentBytes: 0, failedSends: 0, snapshots: 0, snapshotBytes: 0, largest: 0,
    joins: 0, holds: 0, resumes: 0, leaves: 0, full: 0, sweeps: 0, accountReads: 0, readFailures: 0,
    coalesced: 0, refusedPoses: 0, highWater: 0, waited: 0 };
  return {
    payloadBytes,
    incoming(type, data) {
      const key = TYPES.has(type) ? type : "other";
      messages[key] = (messages[key] || 0) + 1;
      bytes[key] = (bytes[key] || 0) + payloadBytes(data);
    },
    sent(data, snapshot) {
      const n = payloadBytes(data);
      counts.sends++;
      counts.sentBytes += n;
      if (snapshot) {
        counts.snapshots++;
        counts.snapshotBytes += n;
        counts.largest = Math.max(counts.largest, n);
      }
    },
    failed() { counts.failedSends++; },
    event(kind) {
      if (kind === "join") counts.joins++;
      else if (kind === "hold") counts.holds++;
      else if (kind === "resume") counts.resumes++;
      else if (kind === "leave") counts.leaves++;
      else if (kind === "full") counts.full++;
    },
    sweep() { counts.sweeps++; },
    read() { counts.accountReads++; },
    readFailed() { counts.readFailures++; },
    refusedPose() { counts.refusedPoses++; },
    // The pose path overwrites a record in place. Measure changes per flush, never store the pose itself.
    pose(p, at) {
      if (changed.get(p) === ticks) { counts.coalesced++; return; }
      changed.set(p, ticks);
      if (!pending) oldest = at;
      counts.highWater = Math.max(counts.highWater, ++pending);
    },
    cancel() { oldest = pending = 0; },
    tick(at, due) {
      if (pending) counts.waited = Math.max(counts.waited, at - oldest);
      oldest = pending = 0;
      late[ticks++ % TICKS] = Math.max(0, at - due);
      lastTick = at;
    },
    // Nearest-rank lateness over the most recent flush timers. Copy on report only, leaving the ring intact.
    report() {
      const sorted = late.slice(0, Math.min(ticks, TICKS)).sort();
      const n = sorted.length;
      return { ...counts, messages: { ...messages }, bytes: { ...bytes }, ticks, lastTick, pending, oldest, samples: n,
        p50: sorted[Math.ceil(n * .5) - 1], p95: sorted[Math.ceil(n * .95) - 1], p99: sorted[Math.ceil(n * .99) - 1] };
    },
  };
}
