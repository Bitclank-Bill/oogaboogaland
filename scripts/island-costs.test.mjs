// Published scenarios in #1490, plus the boundaries where allocating an allowance twice changes the decision.
import { test } from "node:test";
import assert from "node:assert/strict";
import { empty, monthly, production, quote, sum } from "./island-costs.mjs";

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
