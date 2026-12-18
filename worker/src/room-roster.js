// Site membership (#1483) on the Room side. Only authenticated player sockets hear the directory.
// The directory pulls the latest rows after a change. No queued diff from a previous Room incarnation can win.
import { zoneOf } from "./poker-suites.js";

export const ROSTER_FEATURE = "site-roster-v1", ROSTER_NAME = "site";
export const SOURCES = ["island", "emberden-aquarium"];
const TRANSFER_MS = 3000, MAX_PENDING = 32, RESYNC_MS = 2000;
const rowOf = p => ({ id: p.id, display: p.display || p.login, zone: zoneOf(p), since: p.joinedAt, held: !!p.held });

export function roomRoster(room) {
  const name = room.ctx?.id?.name;
  if (room.copy || room.env?.SITE_ROSTER_ENABLED !== "1" || !room.env.ROSTER || !SOURCES.includes(name)) return null;
  let revision = 0, scheduled = false, again = false, failures = 0, current = null, chatOnline = 0;
  const pending = new Map();
  const send = frame => {
    const text = JSON.stringify({ t: "site-roster", ...frame });
    for (const p of room.players.values()) if (!p.held) room.send(p.ws, text);
  };
  const unavailable = () => {
    current = null;
    send({ unavailable: true });
  };
  // Collapse all the local changes in a burst into one dirty signal. Failure never interrupts a room admission.
  const notify = async () => {
    try {
      await room.env.ROSTER.getByName(ROSTER_NAME).changed(name);
      failures = 0;
    } catch {
      unavailable();
      if (++failures <= 3) again = true;
    } finally {
      scheduled = false;
      if (again) changed();
    }
  };
  const changed = () => {
    if (scheduled) { again = true; return; }
    scheduled = true;
    setTimeout(() => {
      // Changes before dispatch share one signal. During the RPC they need one more pass, never
      // an overlapping call whose late failure could erase a newer successful synchronization.
      again = false;
      room.ctx.waitUntil(notify());
    }, failures ? 500 * (1 << Math.min(3, failures)) : 100);
  };
  const cancel = id => {
    const old = pending.get(id);
    if (old) { clearTimeout(old.timer); pending.delete(id); }
  };
  return {
    changed,
    depart(p, transfer) {
      cancel(p.id);
      if (transfer) {
        // The old heading covers only the socket switch. This holds no admission slot, body or audio.
        if (pending.size >= MAX_PENDING) cancel(pending.keys().next().value);
        const id = p.id, until = Date.now() + TRANSFER_MS;
        const timer = setTimeout(() => { pending.delete(id); changed(); }, TRANSFER_MS);
        pending.set(id, { row: { ...rowOf(p), until }, timer });
      }
      if (!room.players.size) current = null;
      changed();
    },
    view() {
      const rows = [];
      for (const p of room.players.values()) rows.push(rowOf(p));
      for (const { row } of pending.values()) if (row.until > Date.now() && !room.players.has(row.id)) rows.push(row);
      return { rows, active: room.players.size > 0, revision: current ? revision : 0 };
    },
    welcome(p) {
      cancel(p.id);
      changed();
      return current ? { full: true, revision, changes: [...current.values()], chatOnline } : { pending: true };
    },
    apply(frame) {
      if (!room.players.size) { current = null; return true; }
      if (frame.unavailable) { unavailable(); return true; }
      if (frame.revision < revision || current && frame.revision === revision) return true;
      if (!frame.full && (!current || frame.revision !== revision + 1)) return false;
      if (frame.full) current = new Map();
      for (const row of frame.changes) {
        if (row.left) current.delete(row.id);
        else {
          current.set(row.id, row);
          // A live owner has taken over. Never resurrect its predecessor on the next read.
          if (pending.has(row.id) && !frame.pending.includes(row.id)) cancel(row.id);
        }
      }
      revision = frame.revision;
      chatOnline = frame.chatOnline;
      send({ revision, full: frame.full, reconcile: frame.full, changes: frame.changes, chatOnline: frame.chatOnline });
      return true;
    },
    resync(p) {
      const now = Date.now();
      if (p.rosterAt && now - p.rosterAt < RESYNC_MS) return;
      p.rosterAt = now;
      if (!current) { changed(); return; }
      room.send(p.ws, { t: "site-roster", full: true, revision, changes: [...current.values()], chatOnline });
    },
  };
}
