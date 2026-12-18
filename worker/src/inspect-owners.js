// Optional operator reads on staging. The allowlisted Inspector chooses the two RPCs and sends only
// counts and balancing decisions over its existing socket. No polling, caller-selected names, user ids or cached player rows.
export const canInspectOwners = env => env.ENVIRONMENT === "staging" &&
  !!(env.SITE_ROSTER_ENABLED === "1" && env.ROSTER || env.MOVEMENT_CONTROL);

const count = n => Number.isSafeInteger(n) && n >= 0;
const unavailable = { status: "unavailable" };
const disabled = { status: "disabled" };
const statuses = ["warming", "updating", "ready", "stale", "degraded", "disabled"];
const decisions = ["unknown", "stay", "prepare", "split", "divert", "merge"];

// Treat the optional pressure samples separately. Bad telemetry must never
// conceal the authoritative seats or reveal an arbitrary field from the peer.
function balancing(data, known) {
  if (!data || data.enabled === false) return disabled;
  const { limit, repairs, moves, overflows } = data;
  if (data.enabled !== true || ![limit, repairs, moves, overflows].every(count) || limit < known.size || limit > 32 ||
      !Array.isArray(data.owners) || data.owners.length > known.size) return unavailable;
  const seen = new Set(), owners = [];
  for (const sample of data.owners) {
    if (!sample) return unavailable;
    const { owner, at, peak, decision } = sample;
    if (!known.has(owner) || seen.has(owner) || !count(at) || at > Date.now() + 5000 ||
        !Number.isFinite(peak) || peak < 0 || !decisions.includes(decision)) return unavailable;
    seen.add(owner);
    owners.push({ owner, at, peak, decision });
  }
  return { status: "ready", limit, repairs, moves, overflows, owners };
}

async function roster(env) {
  if (env.SITE_ROSTER_ENABLED !== "1" || !env.ROSTER) return disabled;
  const r = await env.ROSTER.getByName("site").inspectorSummary();
  if (!statuses.includes(r.status)) return unavailable;
  if (!r.owners && r.status !== "ready") return { status: r.status };
  if (!Array.isArray(r.owners) || !r.owners.length || r.owners.length > 32 ||
      ![r.revision, r.at, r.accounts, r.chatOnline].every(count)) return unavailable;
  const seen = new Set(), owners = [];
  let total = 0;
  for (const { name, sampled, connected, held, pending } of r.owners) {
    if (typeof name !== "string" || !/^[a-z0-9-]{1,64}$/.test(name) || seen.has(name) ||
        ![sampled, connected, held, pending].every(count)) return unavailable;
    seen.add(name);
    total += connected + held + pending;
    owners.push({ name, sampled, connected, held, pending });
  }
  if (total !== r.accounts) return { status: "inconsistent" };
  return { status: r.status, at: r.at, revision: r.revision, accounts: total, chatOnline: r.chatOnline, owners };
}

async function movement(env) {
  if (!env.MOVEMENT_CONTROL) return disabled;
  const result = await env.MOVEMENT_CONTROL.command({ op: "counts" });
  if (result.ok !== true) return result.code === "disabled" ? disabled : unavailable;
  if (!Array.isArray(result.owners) || !result.owners.length || result.owners.length > 32) return unavailable;
  const seen = new Set(), owners = [];
  for (const { owner, active, held, returning, pending, seats } of result.owners) {
    if (![owner, active, held, returning, pending, seats].every(count) || !owner || owner > 32 || seen.has(owner)) return unavailable;
    if (active + held + returning + pending !== seats) return { status: "inconsistent" };
    seen.add(owner);
    owners.push({ owner, active, held, returning, pending, seats });
  }
  return { status: "ready", owners, balancing: balancing(result.balancing, seen) };
}

// Neither a stalled directory nor an owner restart can lock the shared read
// indefinitely. A late reply has no write path into the Inspector's cache.
async function read(call, timeout) {
  let timer;
  const deadline = new Promise(resolve => {
    timer = setTimeout(() => resolve({ status: "timed out" }), timeout);
  });
  try { return await Promise.race([call, deadline]); }
  catch { return unavailable; }
  finally { clearTimeout(timer); }
}

export async function inspectOwners(env, timeout = 3000) {
  if (!canInspectOwners(env)) return { roster: disabled, movement: disabled };
  const at = Date.now();
  const [directory, pool] = await Promise.all([read(roster(env), timeout), read(movement(env), timeout)]);
  return { at, roster: directory, movement: pool };
}
