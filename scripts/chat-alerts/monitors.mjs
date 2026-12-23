// The four island policies in docs/ooga-chat-operations.md. Preserve the SQL string's
// location in the returned filters when making a copy. Never update an existing policy.
import { createHash } from "node:crypto";

export const minute = 60_000;
export const environments = ["staging", "production"];
export const cases = environments.flatMap(env => ["failures", "missing"].map(kind => ({ env, kind })));
const cron = "3,13,23,33,43,53 * * * *";
const message = "Chat host roster refresh failed";

export function requireCheck(ok, reason) {
  if (!ok) throw new VerificationError(reason);
}
export class VerificationError extends Error {}

export function fresh(checked, now) {
  return Number.isSafeInteger(checked) && checked <= now && now - checked < 25 * minute;
}

export function deployment(schedules, source) {
  requireCheck(schedules.some(s => s.cron === cron) && source.includes(cron) &&
    source.includes(message), "deployed schedule or exception changed");
}

export function expectedSql({ env, kind }, account) {
  const worker = "oogaboogaland-" + env;
  if (kind === "failures") return `SELECT (COUNT(*) * 5) AS "value" FROM "logs"."workersLogs"
    WHERE (("attributes"['$workers.scriptName'] = '${worker}') AND ("message" LIKE '%${message}%'))`;
  return `SELECT SUM(IF(toMinute(timestamp) % 10 = 3, 1, 0)) AS value
    FROM events.workersInvocations WHERE accountTag = '${account}' AND scriptName = '${worker}'
    AND isPreview = 0 AND invocationType = 'cron' AND status = 'success'`;
}

// Only formatting may vary. Preserve literals, identifiers, operators and grouping.
const compact = sql => sql.match(/'[^']*'|"[^"]*"|[\w$]+|[^\s]/g)?.join(" ");
function sqlField(filters, expected) {
  const keys = Object.keys(filters).filter(k => {
    const values = filters[k];
    return Array.isArray(values) && values.length === 1 && typeof values[0] === "string" &&
      compact(values[0]) === compact(expected);
  });
  requireCheck(keys.length === 1, "monitor SQL changed or unavailable");
  return keys[0];
}

const duration = value => {
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(value);
  return match && Number(match[1] || 0) * 3600 + Number(match[2] || 0) * 60 + Number(match[3] || 0);
};

export function audit(policies, account, recipient) {
  return cases.map(test => {
    const { env, kind } = test, failure = kind === "failures";
    const name = `Ooga Chat ${env} membership refresh ${kind}`;
    const matches = policies.filter(p => p.name === name);
    requireCheck(matches.length === 1, env + " " + kind + " missing or duplicate");
    const [p] = matches, f = p.filters;
    const one = key => Array.isArray(f?.[key]) && f[key].length === 1 ? f[key][0] : null;
    const destinations = p.mechanisms;
    requireCheck(p.id && p.enabled === true && p.alert_type === "custom_analytics" &&
      duration(p.alert_interval) === 3600 && one("source") === "sql_api" &&
      one("alert_trigger_preferences") === "threshold" &&
      one("alert_trigger_preferences_operator") === (failure ? ">=" : "==") &&
      one("alert_trigger_preferences_value") === (failure ? "2" : "0") &&
      duration(one("alert_trigger_preferences_short_window")) === (failure ? 25 : 22) * 60 &&
      duration(one("execution_interval")) === (failure ? 5 : 22) * 60 &&
      destinations?.email?.length === 1 && destinations.email[0].id === recipient &&
      !destinations.webhooks?.length && !destinations.pagerduty?.length,
    env + " " + kind + " settings changed");
    const sql = expectedSql(test, account);
    const key = sqlField(f, sql);
    const version = createHash("sha256").update(JSON.stringify([p.id, p.modified, p.alert_interval,
      Object.entries(f).sort(), recipient])).digest("hex");
    return { ...test, version, key, sql, policy: p };
  });
}
