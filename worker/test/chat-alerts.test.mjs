// Operations contracts for #1772. Fake clock, test policies and synthetic messages only.
import test from "node:test";
import assert from "node:assert/strict";
import { audit, cases, deployment, expectedSql, fresh, minute } from "../../scripts/chat-alerts/monitors.mjs";
import { copy, label, owned, start } from "../../scripts/chat-alerts/drill.mjs";
import { parseReceipt } from "../../scripts/chat-alerts/receipt.mjs";
import { tick } from "../../scripts/chat-alerts/schedule.mjs";
import { cloudflare } from "../../scripts/chat-alerts/cloudflare.mjs";

const account = "fixture", email = "test@example.invalid", epoch = Date.UTC(2026, 0, 1);
function policies() {
  return cases.map(({ env, kind }, i) => {
    const failure = kind === "failures";
    return {
      id: String(i).repeat(32), name: `Ooga Chat ${env} membership refresh ${kind}`, enabled: true,
      alert_type: "custom_analytics", alert_interval: "1h", mechanisms: { email: [{ id: email }] },
      filters: {
        source: ["sql_api"], alert_trigger_preferences: ["threshold"],
        alert_trigger_preferences_short_window: [failure ? "25m" : "22m"],
        alert_trigger_preferences_operator: [failure ? ">=" : "=="],
        alert_trigger_preferences_value: [failure ? "2" : "0"], execution_interval: [failure ? "5m" : "22m"],
        query: [expectedSql({ env, kind }, account)]
      }
    };
  });
}

test("contract: detect monitor drift and change only a disposable SQL copy", () => {
  const live = policies(), before = structuredClone(live);
  for (const rule of audit(live, account, email)) {
    const attempt = start(rule, epoch, epoch);
    const probe = { ...copy(rule, attempt), id: "e".repeat(32) };
    assert.match(probe.filters.query[0], rule.kind === "failures" ? /COUNT\(\*\) \+ 2/ : /toUnixTimestamp.*< \d+/);
    assert.ok(owned(probe, attempt));
    assert.ok(!owned(rule.policy, attempt));
    assert.ok(!owned(probe, { ...attempt, id: "a".repeat(32) }));
  }
  assert.deepEqual(live, before);
  for (const mutate of [
    p => p.pop(), p => p.push(p[0]), p => { p[1].enabled = false; },
    p => { p[2].mechanisms.email[0].id = "wrong"; },
    p => { p[3].filters.execution_interval = ["1m"]; },
    p => { p[3].filters.alert_trigger_preferences_value = ["1"]; },
    p => { p[0].filters.query[0] += " OR true"; }
  ]) {
    const changed = policies();
    mutate(changed);
    assert.throws(() => audit(changed, account, email));
  }
  assert.throws(() => deployment([], ""));
  assert.equal(fresh(epoch, epoch + 25 * minute), false);
  assert.equal(fresh(epoch + 1, epoch), false);
});

test("contract: only this drill's triggered inbox message supplies both timestamps", () => {
  const probe = start(cases[0], epoch, epoch);
  const mail = {
    labelIds: ["INBOX"], internalDate: String(epoch + minute),
    payload: { headers: [
      { name: "From", value: "Cloudflare <noreply@notify.cloudflare.com>" },
      { name: "Subject", value: "[Alert] Custom Alert '" + label(probe) + "' triggered" }
    ], parts: [{ mimeType: "text/plain", body: {
      data: Buffer.from("Alert started: 2026-01-01T00:00:00.000000000Z").toString("base64url")
    } }] }
  };
  assert.deepEqual(parseReceipt(probe, mail), { triggered: epoch, received: epoch + minute });
  assert.equal(parseReceipt(start(cases[0], epoch, epoch), mail), null);
  assert.equal(parseReceipt(probe, { ...mail, labelIds: ["SPAM"] }), null);
});

function host() {
  const state = {}, signals = [], reports = [], created = [], rules = audit(policies(), account, email);
  let now = epoch, active;
  const io = {
    now: () => now, mode: "both", revision: "1", save() {}, warn() {},
    record: result => reports.push(result), signal: (key, status) => signals.push(key + "-" + status),
    timestamps: () => Array(2).fill(Math.floor(now / (10 * minute)) * 10 * minute),
    inspect: () => rules,
    create(rule, probe) {
      assert.equal(active, undefined);
      assert.equal(state.run.active.nonce, probe.nonce);
      active = probe.nonce;
      created.push([rule.env, rule.kind]);
      return "c".repeat(32);
    },
    remove(probe) { assert.equal(probe.nonce, active); active = undefined; },
    receive(probe) {
      const triggered = probe.started + (probe.kind === "missing" ? 29 : 5) * minute;
      return now >= triggered + minute ? { triggered, received: triggered + minute } : null;
    }
  };
  async function step(minutes = 1) {
    now += minutes * minute;
    await tick(state, io);
  }
  return { io, step, state, created, signals, reports, active: () => active };
}

test("contract: serialize four cases, prove delivery and recovery, repeat on a change and next month", async () => {
  const h = host();
  await h.step(0);
  for (let i = 0; i < 130; i++) await h.step();
  assert.deepEqual(h.created, cases.map(c => [c.env, c.kind]));
  assert.equal(h.active(), undefined);
  assert.equal(h.reports.length, 1);
  assert.ok(h.reports[0].results.every(r => r.result === "passed" && r.remainingSeconds > 0 && r.delaySeconds === 60));
  assert.ok(h.signals.includes("drill-pass"));
  h.io.revision = "2";
  await h.step();
  assert.equal(h.created.length, 5);
  const next = host();
  await next.step(0);
  for (let i = 0; i < 130; i++) await next.step();
  await next.step(31 * 24 * 60);
  assert.equal(next.created.length, 5);
});

for (const fault of ["missed poll", "missing email", "late receipt", "lost POST", "drift", "pause"]) {
  test("rule: signal " + fault + " independently, clean up and block production", async () => {
    const h = host();
    if (fault === "lost POST") {
      const create = h.io.create;
      h.io.create = (...args) => { create(...args); throw new Error("unknown outcome"); };
    }
    await h.step(0);
    if (fault === "missed poll") await h.step(5);
    if (fault === "missing email") h.io.receive = () => null;
    if (fault === "late receipt") h.io.receive = () => h.io.now() < epoch + 60 * minute ? null :
      { triggered: epoch + minute, received: epoch + 60 * minute };
    if (fault === "drift") h.io.inspect()[0].version = "changed";
    if (fault === "pause") h.io.mode = "paused";
    for (let i = 0; i < 62 && h.state.run; i++) await h.step();
    assert.ok(h.signals.includes("drill-fail"));
    assert.equal(h.created.length, 1);
    assert.equal(h.active(), undefined);
    assert.equal(h.reports[0].results[0].result, "failed");
    assert.equal(h.reports[0].results[2].result, "skipped");
  });
}

test("rule: keep cleanup pending across outages and retry before another drill", async () => {
  const h = host();
  await h.step(0);
  const remove = h.io.remove;
  h.io.remove = () => { throw new Error("offline"); };
  await h.step(5);
  assert.ok(h.state.run.aborting);
  assert.ok(h.signals.includes("drill-fail"));
  h.io.remove = remove;
  await h.step();
  assert.equal(h.active(), undefined);
  assert.equal(h.created.length, 1);
  assert.equal(h.state.run, undefined);
});

test("contract: provider reads only timestamps and only deletes its own copy after a lost response", async t => {
  const log = [], live = policies(), original = structuredClone(live);
  const path = "/alerting/v3/policies", id = "e".repeat(32);
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const { method, headers, body } = options;
    const route = new URL(url).pathname.split("/accounts/")[1];
    const accountId = route.split("/")[0];
    const endpoint = route.slice(accountId.length);
    if (endpoint.includes("/d1/")) {
      assert.equal(headers.Authorization, "Bearer read");
      assert.equal(JSON.parse(body).sql, "SELECT checked_at FROM chat_host_roster WHERE singleton = 1");
      return Response.json({ success: true, result: [{ results: [{ checked_at: Date.now() }] }] });
    }
    const result = live.map(p => ({ ...p, filters: { ...p.filters, query: [
      p.filters.query[0].replace("'fixture'", "'" + accountId + "'")
    ] } }));
    if (method === "GET") {
      assert.equal(headers.Authorization, "Bearer read");
      return Response.json({ success: true, result: endpoint === path ? result : result.at(-1) });
    }
    assert.equal(headers.Authorization, "Bearer write");
    log.push([method, endpoint]);
    if (method === "POST") live.push({ id, ...JSON.parse(body) });
    if (method === "DELETE") live.pop();
    return Response.json({ success: true, result: { id } });
  });
  const cf = cloudflare({ CF_VERIFY_READ: "read", CF_VERIFY_WRITE: "write", ALERT_RECIPIENT: email });
  assert.equal((await cf.timestamps()).length, 2);
  const [rule] = await cf.inspect(null, false);
  const probe = start(rule, epoch, epoch);
  await cf.create(rule, probe);
  await cf.inspect(probe, false);
  await cf.remove(probe);
  assert.deepEqual(log, [["POST", path], ["DELETE", path + "/" + id]]);
  assert.deepEqual(live, original);
});
