// A run owns at most one test copy. Persist its random identity before the POST
// so a lost response or a restart can still be reconciled without touching live rules.
import { randomUUID } from "node:crypto";
import { cases, minute, requireCheck } from "./monitors.mjs";

export const prefix = "TEST Ooga Chat ";
const description = test => "Temporary membership verification " + test.nonce;
export const label = test => prefix + test.env + " " + test.kind + " " + test.nonce;
export const versions = rules => rules.map(r => r.version).join(".");

export function start(rule, checked, now) {
  const { env, kind } = rule;
  return { env, kind, nonce: randomUUID(), checked, started: now, deadline: checked + 60 * minute };
}

export function copy(rule, test) {
  const { policy, key, sql } = rule;
  const cutoff = Math.floor(test.started / 1000);
  const synthetic = test.kind === "failures"
    ? sql.replace("COUNT(*)", "(COUNT(*) + 2)")
    : sql.replace("% 10 = 3", "% 10 = 3 AND toUnixTimestamp(timestamp) < " + cutoff);
  requireCheck(synthetic !== sql, "simulation did not change test SQL");
  return {
    name: label(test), description: description(test), enabled: true, alert_type: policy.alert_type,
    alert_interval: policy.alert_interval, mechanisms: { email: [{ id: policy.mechanisms.email[0].id }] },
    filters: { ...policy.filters, [key]: [synthetic] }
  };
}

export function owned(p, test) {
  return /^[0-9a-f]{32}$/i.test(p.id) && p.name === label(test) && p.description === description(test) &&
    p.alert_type === "custom_analytics" && (!test.id || p.id === test.id);
}

export function evidence(test, mail, now) {
  const { triggered, received } = mail;
  const earliest = test.started + (test.kind === "missing" ? 22 * minute : 0);
  requireCheck(Number.isSafeInteger(triggered) && Number.isSafeInteger(received) &&
    triggered >= earliest && triggered <= received && received <= now, "invalid trigger or receipt");
  return {
    triggerUTC: new Date(triggered).toISOString(), receiptUTC: new Date(received).toISOString(),
    delaySeconds: (received - triggered) / 1000, remainingSeconds: (test.deadline - received) / 1000
  };
}

export function report(run) {
  return cases.map(({ env, kind }, i) => ({
    env, kind, triggerUTC: null, receiptUTC: null, delaySeconds: null, remainingSeconds: null,
    result: "skipped", ...run.results[i]
  }));
}
