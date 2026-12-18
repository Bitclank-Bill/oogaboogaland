// Published scenarios in #1490, plus the boundaries where allocating an allowance twice changes the decision.
import { test } from "node:test";
import assert from "node:assert/strict";
import { campaign, empty, monthly, production, quote, reconcile, sum, workloads } from "./island-costs.mjs";

test("contract: monthly totals reproduce the RPC, stream, hybrid and voice sensitivities", () => {
  const rows = monthly();
  const cost = (rpc, mix = "moderate") => rows.filter(r => r.rpcShare === rpc && r.mix === mix)
    .map(r => Math.round(r.monthlyUsd));
  assert.deepEqual(cost(1), [85, 186, 512, 1060]);
  assert.deepEqual(cost(0), [55, 127, 364, 765]);
  assert.equal(cost(0.1).at(-1), 794);
  assert.equal(cost(1, "light").at(-1), 697);
  assert.equal(cost(1, "heavy").at(-1), 2252);
  const [rpc, hybrid, streams] = rows.filter(r => r.mix === "moderate" && r.players === 1000);
  for (const r of [hybrid, streams]) {
    assert.equal(r.units.voiceGB, rpc.units.voiceGB);
    assert.equal(r.units.cpuMs, rpc.units.cpuMs);
    assert.equal(r.units.durationGBs, rpc.units.durationGBs);
  }
});

test("rule: combine buckets before charging, including shared voice and partly paid object blocks", () => {
  const half = production({ players: 200, hours: 360 });
  assert.deepEqual(sum([half, half]), production({ players: 200 }));
  assert.equal(quote(half).breakdown.media, 0);
  assert.equal(quote(half, { prior: half }).breakdown.media.toFixed(2), "43.31");
  const prior = { ...empty(), durationGBs: 400001, objectRequests: 1999999, voiceGB: 990 };
  const units = { ...empty(), durationGBs: 999999, objectRequests: 1, voiceGB: 20 };
  assert.equal(quote(units, { prior }).usd, 0.50);
  units.durationGBs++;
  units.objectRequests++;
  assert.equal(quote(units, { prior }).usd, 13.15);
  assert.equal(quote(empty(), { includePlan: true }).usd, 5);
});

test("rule: awake idle objects still cost money and incomplete meters never imply zero usage", () => {
  const idle = quote(production({ players: 0, awake: 10 }));
  assert.equal(idle.usd, 37.5);
  assert.equal(idle.usdPerPlayerHour, null);
  assert.throws(() => quote({ voiceGB: 0 }), /playerHours/);
  assert.throws(() => quote({ ...empty(), bytes: 1 }), /Unknown/);
  assert.throws(() => production({ players: 33, partitions: 1 }), /occupancy/);
  assert.throws(() => production({ players: 2, rpcShare: 1.1 }), /rpcShare/);
  assert.throws(() => production({ players: NaN }), /players/);
});

test("contract: the 12.5 hour illustration keeps its unsupported workloads and setup time visible", () => {
  const c = campaign();
  assert.equal(c.hours, 12.5);
  assert.equal(c.runs.length, 16);
  assert.equal(c.runs.at(-1).machines, 200);
  assert.equal(c.runs.at(-1).units.voiceGB, 143.28);
  assert.equal(c.runs.at(-1).exceedsTracks, true);
  assert.equal(c.runs.at(-1).review25, true);
  assert.equal(c.review150, false);
  const u = c.incremental.units;
  assert.equal(u.vmHours.toFixed(2), "173.33");
  assert.equal(u.objectRequests, 9421600);
  assert.equal(Math.round(u.durationGBs), 52992);
  assert.equal(Math.round(u.voiceGB), 263);
  assert.equal(c.incremental.usd.toFixed(2), "44.68");
  assert.equal(c.conservative.usd.toFixed(2), "70.47");
  const reduced = campaign({ jobs: workloads(16) });
  assert.equal(reduced.runs.at(-1).exceedsTracks, false);
  assert.equal(reduced.runs.at(-1).machines, 20);
  assert.equal(reduced.conservative.usd.toFixed(2), "48.88");
  const current = campaign({ jobs: workloads(199, true) });
  assert.equal(current.runs.some(r => r.exceedsSeats), false);
  assert.equal(current.runs.at(-1).exceedsTracks, true);
  assert.equal(current.incremental.units.objectRequests, 11257600);
  const smaller = campaign({ jobs: workloads(16, true) });
  assert.equal(smaller.runs.some(r => r.exceedsSeats || r.exceedsTracks), false);
  assert.equal(smaller.conservative.usd.toFixed(2), "49.18");
  assert.equal(campaign({ media: 1, kbps: 96 }).review150, true);
});

test("contract: reconcile the same run once against prior usage and retain actual player-hours", () => {
  const prior = { ...empty(), voiceGB: 999, objectRequests: 1000000 };
  const forecast = { runId: "fixture", startMs: 100, endMs: 3600100,
    units: { ...empty(), playerHours: 10, voiceGB: 1, vmHours: 2 } };
  const { objectRequests, ...otherUnits } = forecast.units;
  Object.assign(otherUnits, { playerHours: 8, vmHours: 3, voiceGB: 3, transferUsd: 2, otherUsd: 1 });
  const observed = { runId: "fixture", startMs: 100, endMs: 3600100,
    counters: { ordinary: 3, rpc: 7, received: 100, otherUnits } };
  const r = reconcile({ forecast, observed, prior });
  assert.equal(r.delta.objectRequests, 15);
  assert.equal(r.delta.playerHours, -2);
  assert.equal(r.deltaUsd, 3.50);
  assert.equal(r.actual.usdPerPlayerHour, 0.5);
  assert.throws(() => reconcile({ forecast, observed, prior, rates: {} }));
  assert.throws(() => reconcile({ forecast, observed, prior: null }), /baseline/);
  assert.throws(() => reconcile({ forecast, observed: { ...observed, endMs: 0 }, prior }), /window/);
  assert.throws(() => reconcile({ forecast, observed: { ...observed, runId: "different" }, prior }), /run/);
  otherUnits.objectRequests = objectRequests;
  assert.throws(() => reconcile({ forecast, observed, prior }), /disjoint/);
});
