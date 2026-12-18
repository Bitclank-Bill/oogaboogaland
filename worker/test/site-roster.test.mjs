// Browser contract for the site roster. No Worker, room, account or map connection is needed.
import { test } from "node:test";
import assert from "node:assert/strict";
import "../../src/js/site-roster.js";

const bea = { id: 2, generation: 1, display: "Bea", zone: "emberden" };
const fixture = () => {
  const events = [];
  const roster = globalThis.BL.siteRoster.create(1, () => events.push("resync"), (row, joined) => events.push([row.id, joined]));
  const send = (revision, changes, full = false) => roster.apply({ revision, changes, full });
  return { roster, send, events };
};

test("contract: a lift, a replacement tab and a rename keep one entry and never ring the bell", () => {
  const { roster, send, events } = fixture();
  send(1, [{ ...bea, id: 1 }, { ...bea, x: 23, voice: true, token: "private" }], true);
  assert.deepEqual([...roster.rows.values()], [bea]);
  const downstairs = { ...bea, zone: "emberden-aquarium", generation: 2 };
  send(2, [downstairs]);
  send(3, [{ id: 2, generation: 1, left: true }]);
  assert.deepEqual([...roster.rows.values()], [downstairs]);
  send(4, [{ ...downstairs, display: "Bee" }]);
  assert.equal(roster.rows.get(2).display, "Bee");
  assert.deepEqual(events, []);
  send(5, [{ id: 2, generation: 2, left: true }]);
  send(6, [downstairs]);
  assert.equal(roster.rows.size, 0);
  send(7, [{ ...bea, generation: 3 }]);
  assert.deepEqual(events, [[2, false], [2, true]]);
});

test("contract: replay, gaps and malformed batches cannot publish partial membership", () => {
  const { roster, send, events } = fixture();
  send(6, [bea], true);
  assert.equal(send(6, [], true), false);
  assert.equal(roster.rows.size, 1);
  send(8, []);
  send(9, [bea]);
  send(7, [], true);
  assert.equal(roster.rows, null);
  assert.deepEqual(events, ["resync"]);
  send(9, [bea], true);
  assert.equal(roster.rows.size, 1);
  send(10, [{ ...bea, id: 3 }, { ...bea, zone: {} }]);
  assert.equal(roster.rows, null);
  assert.deepEqual(events, ["resync", "resync"]);
});
