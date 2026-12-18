// Offline multiplayer forecast (#1490). Aggregate one account-month before applying allowances.
// Workloads and prices are editable planning inputs. Nothing here issues grants or starts a run.
import { pathToFileURL } from "node:url";
import { egressGB, COST_PER_GB } from "./ooga-chat-capacity.mjs";

export const prices = {
  month: "2026-12", account: 5, objectMillion: 0.15, durationMillion: 12.50, workerMillion: 0.30,
  cpuMillion: 0.02, voiceGB: COST_PER_GB, vmHour: 0.25,
  included: { objectRequests: 1e6, durationGBs: 400000, workerRequests: 10e6, cpuMs: 30e6, voiceGB: 1000 }
};
export const voice = {
  light: { share: 0.2, tracks: 2, kbps: 16 },
  moderate: { share: 0.3, tracks: 4, kbps: 24 },
  heavy: { share: 0.4, tracks: 8, kbps: 32 }
};
export const empty = () => ({ playerHours: 0, objectRequests: 0, durationGBs: 0, workerRequests: 0,
  cpuMs: 0, voiceGB: 0, vmHours: 0, transferUsd: 0, otherUsd: 0 });
const fields = Object.keys(empty());
const nonnegative = (n, key) => {
  if (!Number.isFinite(n) || n < 0) throw new RangeError("Invalid " + key);
  return n;
};
const fraction = (n, key) => {
  if (nonnegative(n, key) > 1) throw new RangeError("Invalid " + key);
  return n;
};

export function sum(rows) {
  const total = empty();
  for (const row of rows) {
    for (const key of Object.keys(row)) if (!fields.includes(key)) throw new Error("Unknown meter " + key);
    for (const key of fields) total[key] = nonnegative(total[key] + nonnegative(row[key], key), key);
  }
  return total;
}

// DO overages start whole blocks. Workers requests and CPU use proportional excess.
function charges(units, rates) {
  const excess = key => Math.max(0, units[key] - rates.included[key]);
  return {
    objects: Math.ceil(excess("objectRequests") / 1e6) * rates.objectMillion,
    duration: Math.ceil(excess("durationGBs") / 1e6) * rates.durationMillion,
    worker: excess("workerRequests") * rates.workerMillion / 1e6,
    cpu: excess("cpuMs") * rates.cpuMillion / 1e6,
    media: excess("voiceGB") * rates.voiceGB,
    machines: units.vmHours * rates.vmHour, transfer: units.transferUsd, other: units.otherUsd
  };
}

// prior includes other environments, OC and earlier runs. Subtracting invoices also credits
// unused space in an already-open block. Include the plan fee once for a whole-account forecast.
export function quote(units, { prior = empty(), includePlan = false, rates = prices } = {}) {
  const combined = sum([prior, units]);
  const before = charges(prior, rates), after = charges(combined, rates);
  const breakdown = { account: includePlan ? rates.account : 0 };
  for (const key of Object.keys(after)) breakdown[key] = nonnegative(after[key] - before[key], key);
  const usd = nonnegative(Object.values(breakdown).reduce((a, b) => a + b), "cost");
  return { units, breakdown, usd, usdPerPlayerHour: units.playerHours ? usd / units.playerHours : null };
}

// Count one fan-out stream per partition. Only received WebSocket messages get the billing ratio.
export function production({ players, hours = 720, partitions = Math.ceil(players / 25), awake = partitions + 4,
  rpcShare = 1, moving = 0.5, hz = 10, otherHz = 0.5, relayHz = 20, audio = voice.moderate }) {
  for (const [key, value] of Object.entries({ players, hours, partitions, awake, hz, otherHz, relayHz, tracks: audio.tracks, kbps: audio.kbps }))
    nonnegative(value, key);
  fraction(rpcShare, "rpcShare");
  fraction(moving, "moving");
  fraction(audio.share, "share");
  if (!Number.isInteger(partitions) || !Number.isInteger(awake) || awake < partitions || players > partitions * 32)
    throw new RangeError("Invalid production occupancy");
  const seconds = hours * 3600, playerHours = players * hours;
  const relay = partitions * relayHz * seconds, input = players * (moving * hz + otherHz) * seconds;
  const workerRequests = playerHours * 120;
  return { ...empty(), playerHours, workerRequests, cpuMs: workerRequests * 5,
    objectRequests: (input + relay * (1 - rpcShare)) / 20 + relay * rpcShare + playerHours * 20,
    durationGBs: awake * seconds * 0.128,
    voiceGB: egressGB(players * audio.share, audio.tracks, audio.kbps * 1000, seconds) };
}

export function monthly() {
  const rows = [];
  for (const players of [100, 200, 500, 1000]) {
    for (const [mix, audio] of Object.entries(voice)) {
      for (const rpcShare of [1, 0.1, 0]) {
        const cost = quote(production({ players, audio, rpcShare }), { includePlan: true });
        rows.push({ players, mix, rpcShare, monthlyUsd: cost.usd, ...cost });
      }
    }
  }
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(monthly(), null, 2));
}
