// One directory for all movement owners. Membership changes dirty a source, never a position, pose or voice frame.
// A single pass reads only dirty owners and writes a single ordered batch per populated Room. A wake reads all
// registered sources again. The host supplies a fresh range of revisions at wake. No player data goes to storage.
import { SOURCES } from "./room-roster.js";

const MAX_ROWS = 1024, MAX_SAMPLE_MS = 60000;
export class Directory {
  constructor(rooms, base, sources = SOURCES) {
    this.rooms = rooms;
    this.sources = sources;
    this.revision = base;
    this.views = new Map();
    this.rows = new Map();
    this.chatOnline = 0;
    this.lastBatch = null;
    this.dirty = new Set(sources);
  }

  invalidate(name) {
    if (!this.sources.includes(name)) return false;
    this.dirty.add(name);
    return true;
  }

  // Private operator counts only. Keep the last *completed* batch while a read or relay is in flight.
  // The public roster never gets owner names, held flags or transfer markers.
  summary(now = Date.now()) {
    const batch = this.lastBatch;
    if (!batch) return { status: "warming" };
    const old = batch.owners.some(o => (o.connected || o.held || o.pending) && now - o.sampled >= MAX_SAMPLE_MS);
    return { ...batch, status: old ? "stale" : "ready" };
  }

  async flush() {
    // A last disconnect can lose its dirty signal. Recheck old nonempty samples on the next ordinary sweep,
    // even if the old owner has no sockets left to trigger a sweep of its own.
    const at = Date.now(), cold = !this.views.size;
    for (const [name, view] of this.views) {
      if ((view.rows.length || view.chats) && at - view.at >= MAX_SAMPLE_MS) this.dirty.add(name);
    }
    const dirty = [...this.dirty];
    this.dirty.clear();
    const samples = await Promise.all(dirty.map(name => this.rooms.getByName(name).rosterView()));
    for (let i = 0; i < dirty.length; i++) this.views.set(dirty[i], { ...samples[i], at });
    const now = Date.now(), owners = new Map(), targets = [];
    for (const [name, view] of this.views) {
      if (view.active) targets.push(name);
      for (const p of view.rows) {
        const old = this.rows.get(p.id);
        // A pending transfer can extend only its own row. It cannot reintroduce a departed destination.
        if (p.until && (p.until <= now || !cold && (old?.source !== name || old.since !== p.since))) continue;
        const was = owners.get(p.id);
        if (was && !was.until && p.until) continue;
        if (was && !!was.until === !!p.until && was.since >= p.since) continue;
        owners.set(p.id, { ...p, source: name });
      }
    }
    if (owners.size > MAX_ROWS) throw new Error("Roster capacity exceeded");
    // A chat identity may appear in several hosted chats. Only the island sees that list, and returns a count.
    const chatOnline = targets.length && this.views.get("island")?.chats ?
      await this.rooms.getByName("island").rosterChatCount([...owners.keys()]) : 0;
    const changes = [], next = new Map(), pending = [], totals = new Map();
    for (const [name, view] of this.views) {
      totals.set(name, { name, sampled: view.at, connected: 0, held: 0, pending: 0 });
      // Destination arrived first. A subsequent disconnect there must not resurrect the old
      // Room's cached copy while we wait for that Room's delayed departure signal.
      if (view.rows.some(p => owners.get(p.id)?.source !== name)) {
        view.rows = view.rows.filter(p => owners.get(p.id)?.source === name);
      }
    }
    for (const [id, p] of owners) {
      const old = this.rows.get(id);
      const same = old && old.source === p.source && old.since === p.since;
      if (p.until) pending.push(id);
      const total = totals.get(p.source);
      if (p.until) total.pending++;
      else if (p.held) total.held++;
      else total.connected++;
      const generation = same ? old.row.generation : this.revision + 1;
      const row = { id, display: p.display, zone: p.zone, generation };
      if (!same || old.row.display !== row.display || old.row.zone !== row.zone) changes.push(row);
      next.set(id, { source: p.source, since: p.since, row });
    }
    for (const [id, old] of this.rows) if (!next.has(id)) changes.push({ id, generation: old.row.generation, left: true });
    const changed = changes.length || chatOnline !== this.chatOnline;
    this.rows = next;
    this.chatOnline = chatOnline;
    if (changed) this.revision++;
    const revision = this.revision, delta = { revision, chatOnline, pending, changes };
    let snapshot;
    const full = () => snapshot ||= { ...delta, full: true, changes: [...next.values()].map(p => p.row) };
    // One slow or resetting relay cannot prevent the others receiving this batch. A missing base takes a snapshot.
    const delivery = await Promise.allSettled(targets.map(async name => {
      const view = this.views.get(name);
      if (view.revision === revision) return;
      const room = this.rooms.getByName(name);
      const incremental = changed && changes.length <= MAX_ROWS && view.revision === revision - 1;
      if (!incremental || !await room.rosterUpdate(delta)) {
        if (!await room.rosterUpdate(full())) throw new Error("Roster relay declined snapshot");
      }
      view.revision = revision;
    }));
    this.lastBatch = { revision, at: Date.now(), accounts: next.size, chatOnline, owners: [...totals.values()] };
    return targets.filter((name, i) => delivery[i].status === "rejected");
  }
}
