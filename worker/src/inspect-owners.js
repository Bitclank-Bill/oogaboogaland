// Optional operator reads on staging. The allowlisted Inspector chooses the two RPCs and sends only
// counts over its existing socket. No polling, caller-selected names, user ids or cached player rows.
export const canInspectOwners = env => env.ENVIRONMENT === "staging" &&
  !!(env.SITE_ROSTER_ENABLED === "1" && env.ROSTER || env.MOVEMENT_CONTROL);

const count = n => Number.isSafeInteger(n) && n >= 0;
const unavailable = { status: "unavailable" };
const disabled = { status: "disabled" };
const statuses = ["warming", "updating", "ready", "stale", "degraded", "disabled"];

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
  return { status: "ready", owners };
}

export async function inspectOwners(env) {
  if (!canInspectOwners(env)) return { roster: disabled, movement: disabled };
  const at = Date.now();
  const [directory, pool] = await Promise.all([roster(env).catch(() => unavailable), movement(env).catch(() => unavailable)]);
  return { at, roster: directory, movement: pool };
}
