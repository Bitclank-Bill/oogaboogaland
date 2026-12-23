// Read the two checked-in island configurations. Never log provider errors, scripts,
// account details or policy responses. D1 returns just the singleton timestamp.
import { readFileSync } from "node:fs";
import { audit, deployment, environments, fresh, requireCheck } from "./monitors.mjs";
import { copy, owned, prefix } from "./drill.mjs";

function island(env) {
  const source = readFileSync(new URL(`../../wrangler.${env}.jsonc`, import.meta.url), "utf8");
  const account = /"account_id":\s*"([a-f0-9]{32})"/.exec(source)?.[1];
  const database = /"binding":\s*"DB",\s*"database_name":\s*"([^"]+)",\s*"database_id":\s*"([a-f0-9-]+)"/.exec(source);
  requireCheck(account && database?.[1] === "oogaboogaland-" + env, "island binding changed");
  return { account, name: database[1], database: database[2] };
}

export async function request(url, options = {}) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(15000), redirect: "error" });
  requireCheck(response.ok, "provider request failed");
  return response;
}

export function cloudflare(config) {
  const islands = Object.fromEntries(environments.map(env => [env, island(env)]));
  const account = islands.staging.account;
  requireCheck(account === islands.production.account && config.CF_VERIFY_READ && config.ALERT_RECIPIENT,
    "missing verification settings");
  async function api(path, method = "GET", data, raw = false) {
    const token = path.startsWith("alerting/") && method !== "GET" ? config.CF_VERIFY_WRITE : config.CF_VERIFY_READ;
    requireCheck(token, "missing API token");
    const response = await request(`https://api.cloudflare.com/client/v4/accounts/${account}/${path}`, {
      method, headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: data && JSON.stringify(data)
    });
    if (raw) return response.text();
    const json = await response.json();
    requireCheck(json.success === true, "Cloudflare request failed");
    return json.result;
  }
  async function timestamps() {
    return Promise.all(environments.map(async env => {
      const [row] = await api(`d1/database/${islands[env].database}/query`, "POST", {
        sql: "SELECT checked_at FROM chat_host_roster WHERE singleton = 1"
      });
      const stamp = row?.results?.[0]?.checked_at;
      requireCheck(fresh(stamp, Date.now()), env + " roster stale or unavailable");
      return stamp;
    }));
  }
  const path = "alerting/v3/policies";
  async function inspect(active, checkSource = true) {
    const policies = await api(path);
    const tests = policies.filter(p => p.name.startsWith(prefix));
    requireCheck(active ? tests.length === 1 && owned(tests[0], active) && tests[0].enabled :
      !tests.length, "unexpected or missing test policy");
    const rules = audit(policies, account, config.ALERT_RECIPIENT);
    if (active) {
      const rule = rules.find(r => r.env === active.env && r.kind === active.kind);
      const expected = copy(rule, active), [test] = tests;
      requireCheck(test.alert_interval === expected.alert_interval &&
        JSON.stringify(Object.entries(test.filters).sort()) === JSON.stringify(Object.entries(expected.filters).sort()) &&
        test.mechanisms?.email?.length === 1 && test.mechanisms.email[0].id === config.ALERT_RECIPIENT,
      "test policy settings changed");
    }
    if (!checkSource) return rules;
    for (const { name } of Object.values(islands)) {
      const base = "workers/scripts/" + name;
      const { schedules } = await api(base + "/schedules");
      deployment(schedules, await api(base + "/content/v2", "GET", undefined, true));
    }
    return rules;
  }
  async function create(rule, test) {
    const result = await api(path, "POST", copy(rule, test));
    requireCheck(/^[a-f0-9]{32}$/i.test(result?.id) && result.id !== rule.policy.id, "invalid test ID");
    return result.id;
  }
  async function remove(test) {
    const matches = (await api(path)).filter(p => owned(p, test));
    requireCheck(matches.length <= 1, "ambiguous test ownership");
    if (matches.length) {
      const item = path + "/" + matches[0].id;
      requireCheck(owned(await api(item), test), "test identity changed");
      await api(item, "DELETE");
    }
    requireCheck(!(await api(path)).some(p => p.name.startsWith(prefix)), "test cleanup incomplete");
  }
  return { inspect, timestamps, create, remove };
}
