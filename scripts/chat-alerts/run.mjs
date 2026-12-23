// Installed on one operator host under the exclusive lock in the service unit.
// With no arguments this is a read-only preflight, with no inbox or watchdog traffic.
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cloudflare, request } from "./cloudflare.mjs";
import { receipt } from "./receipt.mjs";
import { requireCheck, VerificationError } from "./monitors.mjs";
import { tick } from "./schedule.mjs";

const env = process.env;
function write(path, data) {
  writeFileSync(path + ".tmp", JSON.stringify(data, null, 2) + "\n", { mode: 0o600, flush: true });
  renameSync(path + ".tmp", path);
}

async function main() {
  const cf = cloudflare(env);
  if (process.argv.length === 2) {
    await cf.timestamps();
    await cf.inspect();
    console.log("Both roster timestamps, deployments and all four policies passed.");
    return;
  }
  const mode = env.VERIFY_MODE;
  requireCheck(process.argv[2] === "--tick" && env.STATE_DIRECTORY &&
    ["paused", "staging", "both"].includes(mode), "invalid service configuration");
  const path = join(env.STATE_DIRECTORY, "state.json");
  const state = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {};
  const checks = { fresh: env.FRESH_PING, audit: env.AUDIT_PING, drill: env.DRILL_PING };
  requireCheck(new Set(Object.values(checks)).size === 3 &&
    Object.values(checks).every(url => /^https:\/\/hc-ping\.com\/[0-9a-f-]{36}$/.test(url)),
  "configure three separate Healthchecks endpoints");
  await tick(state, {
    ...cf, mode, revision: env.VERIFY_REVISION || "1", now: Date.now,
    save: () => write(path, state),
    record: result => {
      const name = result.startedUTC.replace(/[:.]/g, "-") + ".json";
      write(join(env.STATE_DIRECTORY, name), result);
      console.log(JSON.stringify(result));
    },
    warn: message => { console.error(message); process.exitCode = 1; },
    receive: test => receipt(env, test),
    signal: async (check, status) => {
      await request(checks[check] + (status === "fail" ? "/fail" : ""), { method: "POST" });
    }
  });
}

main().catch(error => {
  console.error(error instanceof VerificationError ? error.message : "verification unavailable");
  process.exitCode = 1;
});
