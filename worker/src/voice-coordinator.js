// Internal cross-Room voice authority (#1484). No route, binding or automatic publication. The host supplies
// authenticated movement assignments, explicit access policy, confirmed SFU sessions and the island's consent
// store. Never accept these inputs from a page. Pages can ask for another account by id alone.
import { VOICE_TRACK, voicePeers } from "./protocol.js";
import { STUDIO_ZONE, studioCanSpeak } from "./studio-policy.js";
import { voiceConsent } from "./voice-consent.js";

const MAX_SESSIONS = 2048, MAX_TRACKS = 64;
const positive = (n) => Number.isSafeInteger(n) && n > 0;
const token = (s) => typeof s === "string" && s.length > 0 && s.length <= 256;
const matches = (key, p) => !!p && key.id === p.id && key.session === p.session && key.generation === p.generation
  && key.owner === p.owner && key.zone === p.zone;

// committed(id) is a local read of leased, committed membership. A pending move never replaces it. The
// caller must notify changed(id) on commit or revocation and run sweep() at lease deadlines and on retries.
// media.pull(receiver, {session, track}) returns one confirmed mid. close and retire must be idempotent,
// throwing on failure. retire must reclaim unknown allocations after a lost provider response too.
export async function createVoiceCoordinator({ storage, committed, canLink, canHear, studio, media, now = Date.now }) {
  const sessions = new Map(), resources = new Set();

  function current(id) {
    if (!positive(id)) return null;
    let p;
    try { p = committed(id); } catch { return null; }
    return p && p.id === id && token(p.session) && positive(p.generation) && positive(p.owner) && token(p.zone)
      && Number.isSafeInteger(p.expiresAt) && p.expiresAt > now() && p.eligible === true && !p.held && !p.stage ? p : null;
  }
  const mayLink = (a, b) => canLink(a, b) === true;
  const consent = await voiceConsent(storage, current, mayLink, now);
  function speaker(p) {
    if (p.canPublish !== true) return false;
    if (p.zone !== STUDIO_ZONE) return true;
    try { return studioCanSpeak(studio(), p); } catch { return false; }
  }

  // The voice session follows the same authenticated session through owner and generation changes.
  // A second device must retire the first before binding, even if cleanup needs another attempt.
  function bind(key, { receiver, publication = null, version = 0, passive = false }) {
    const p = current(key.id);
    if (!matches(key, p) || !token(receiver) || resources.has(receiver) || sessions.has(p.id) || sessions.size >= MAX_SESSIONS) return false;
    if (publication !== null && (!speaker(p) || !token(publication) || publication === receiver || resources.has(publication)
      || !positive(version) || passive)) return false;
    const entry = { id: p.id, session: p.session, receiver, publication, version, passive,
      tracks: new Map(), listeners: new Set(), busy: false, recheck: false, retiring: false, revision: 0 };
    sessions.set(p.id, entry);
    resources.add(receiver);
    if (publication) resources.add(publication);
    return true;
  }

  function member(entry) {
    if (!entry || entry.retiring || sessions.get(entry.id) !== entry) return null;
    const p = current(entry.id);
    return p && p.session === entry.session && (!entry.publication || speaker(p)) ? p : null;
  }

  function allowed(listener, source) {
    if (listener === source || !source?.publication) return false;
    const a = member(listener), b = member(source);
    if (!a || !b) return false;
    let policy;
    try {
      if (consent.linked(a.id, b.id) && mayLink(a, b)) return true;
      if (canHear(a, b) !== true) return false;
      policy = studio();
    } catch { return false; }
    // Reuse the island's actual asymmetric crossing, rail, table, suite and Studio policy for this pair.
    // The host additionally enforces venue admission, hearing settings and other private thresholds.
    const p = { ...a, voice: { sub: true, passive: listener.passive, pub: listener.publication, track: listener.publication } };
    const q = { ...b, voice: { track: VOICE_TRACK } };
    return voicePeers([p, q], policy).get(a.id).includes(b.id);
  }

  // Invalidate first. No further pulls can use a retiring publication or a slot awaiting cleanup.
  function retire(entry) {
    entry.retiring = true;
    for (const listener of entry.listeners) listener.tracks.get(entry.id).closing = true;
  }

  // Only the receiver owns its mutations. A failure leaves the exact work in place for the next sweep.
  async function clean(entry) {
    if (sessions.get(entry.id) !== entry) return;
    if (entry.busy) { entry.recheck = true; return; }
    entry.busy = true;
    entry.recheck = false;
    try {
      for (const [id, slot] of entry.tracks) {
        if (!slot.closing && allowed(entry, slot.source)) continue;
        slot.closing = true;
        if (!entry.retiring) {
          try { await media.close(entry.receiver, slot.mid); }
          catch { continue; } // Keep this slot for retry without blocking another revoked track.
        }
        slot.source.listeners.delete(entry);
        entry.tracks.delete(id);
      }
      if (entry.retiring) {
        await media.retire(entry.receiver, entry.publication);
        sessions.delete(entry.id);
        resources.delete(entry.receiver);
        if (entry.publication) resources.delete(entry.publication);
      }
    } catch { /* A failed retirement still owns the account. */ }
    finally { entry.busy = false; }
    // A policy change during close may affect an earlier slot. Coalesce such changes into one more pass.
    if (entry.recheck) await clean(entry);
  }

  async function changed(id) {
    const entry = sessions.get(id);
    if (!entry) return;
    entry.revision++;
    if (!member(entry)) retire(entry);
    const work = [clean(entry)];
    for (const listener of entry.listeners) work.push(clean(listener));
    await Promise.all(work);
  }

  async function pull(key, id) {
    const listener = sessions.get(key.id), source = sessions.get(id);
    if (!matches(key, member(listener)) || !allowed(listener, source)) return null;
    if (listener.busy || listener.tracks.has(id) || listener.tracks.size >= MAX_TRACKS) return null;
    const before = member(source), revision = listener.revision, pubRevision = source.revision;
    if (!before) return null;
    const sourceKey = { id, session: source.session, owner: before.owner, generation: before.generation, zone: before.zone };
    listener.busy = true;
    let slot;
    try {
      const mid = await media.pull(listener.receiver, { session: source.publication, track: VOICE_TRACK });
      if (!token(mid)) throw new Error("unconfirmed subscription");
      for (const other of listener.tracks.values()) if (other.mid === mid) throw new Error("duplicate receiver mid");
      slot = { mid, source, closing: false };
      listener.tracks.set(id, slot);
      source.listeners.add(listener);
    } catch {
      // An SFU timeout can mean a successful but unacknowledged allocation. Abandon the receiver before retry.
      retire(listener);
    } finally { listener.busy = false; }
    if (!slot) { await changed(listener.id); return null; }
    const valid = () => !slot.closing && revision === listener.revision && pubRevision === source.revision
      && matches(key, member(listener)) && matches(sourceKey, member(source)) && allowed(listener, source);
    if (!valid()) slot.closing = true;
    await clean(listener);
    if (valid()) return { id, mid: slot.mid, version: source.version };
    if (listener.tracks.get(id) === slot) { slot.closing = true; await clean(listener); }
    return null;
  }

  async function link(key, msg) {
    const p = current(key.id);
    if (!matches(key, p)) return { refused: "unavailable" };
    let cutoff;
    try {
      const reply = await consent.change(p, msg, () => { cutoff = changed(p.id); });
      await cutoff;
      return matches(key, current(key.id)) ? reply : { refused: "unavailable" };
    } catch (error) {
      // Consent becomes unavailable for every account after an ambiguous storage error.
      await sweep();
      throw error;
    }
  }

  async function revoke(id) {
    const entry = sessions.get(id);
    if (entry) retire(entry);
    await changed(id);
  }

  async function sweep() {
    for (const entry of sessions.values()) {
      if (!member(entry)) retire(entry);
      await clean(entry);
    }
  }

  return { bind, pull, link, changed, revoke, sweep,
    view: (key) => matches(key, current(key.id)) ? consent.view(key.id) : null,
    async forget(id) { await revoke(id); await consent.forget(id); },
  };
}
