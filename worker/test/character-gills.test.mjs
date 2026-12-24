// `parts.gills` (src/js/character-aura.js): an axolotl's gills sway slowly and now and then softly flick, and what the
// baked format (src/js/character-baked.js) lets the list be.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import "../../src/js/character-baked.js";

const baked = globalThis.BL.characterBaked;
const script = name => readFileSync(new URL(`../../src/js/${name}.js`, import.meta.url), "utf8");
const FRAME = 1 / 60;

const load = (media = { matches: false }) => {
  const BL = { models: { particleGeometry: () => ({}), noShadow: (g) => g, lathe: () => ({}) } };
  for (const name of ["math", "scene", "character-aura"]) vm.runInNewContext(script(name), { window: { BL, matchMedia: () => media } });
  const gills = [-0.2, 0.2].map((x) => BL.scene.createNode({ position: { x, y: 0.06, z: -0.06 } }));
  const cave = { traits: { height: 1 }, root: BL.scene.createNode(), parts: { gills }, hop: 0 };
  // Each frame's turn back (from where it was built, whichever side it is) and lift of one side's gills.
  const run = (from, seconds, side = 0) => {
    const seen = [];
    for (let t = from; t < from + seconds; t += FRAME) {
      BL.characterAura.update(cave, null, FRAME, t, false);
      const { y, z } = gills[side].rotation;
      seen.push({ t, back: side ? y : -y, lift: Math.abs(z) });
    }
    return seen;
  };
  return { BL, cave, gills, run };
};

test("rule: gills sway slowly back, never forward of where they were built, and never flap", () => {
  const { BL, run } = load(), { GILLS } = BL.characterAura;
  for (const side of [0, 1]) {
    const seen = run(0, 600, side), fastest = Math.max(...seen.slice(1).map((s, i) => Math.abs(s.back - seen[i].back) / FRAME));
    assert.ok(seen.every((s) => s.back >= -1e-9), "never curled forward");
    assert.ok(seen.every((s) => s.back <= GILLS.back + GILLS.flick + 1e-9 && s.lift <= GILLS.lift + 1e-9));
    // A flick is the only quick move: one in each spell, and most of the time there is none.
    const quick = seen.slice(1).map((s, i) => (s.back - seen[i].back) / FRAME > 0.25), starts = seen.slice(1).filter((s, i) => quick[i] && !quick[i - 1]);
    assert.ok(starts.length >= 600 / GILLS.every - 2 && starts.length <= 600 / GILLS.every + 1, String(starts.length));
    assert.ok(quick.filter(Boolean).length / seen.length < 0.05);
    assert.ok(fastest < 1.2, String(fastest));
    const gaps = starts.slice(1).map((s, i) => s.t - starts[i].t);
    assert.ok(Math.min(...gaps) > 1.5 && Math.max(...gaps) - Math.min(...gaps) > 4, "at no set moment");
  }
});

test("rule: reduced motion holds them still where they were built, also when it is turned on part way", () => {
  const media = { matches: false }, { gills, run } = load(media);
  run(0, 3);
  assert.ok(gills.every((g) => g.rotation.y));
  media.matches = true;
  assert.ok(run(3, 20).every((s) => s.back === 0 && s.lift === 0));
});

test("rule: the sway dies away as the body lies down, is still in bed and comes back on waking", () => {
  const { cave, gills, run } = load(), bed = cave.bedTravel = { mode: "walk", phase: 7 };
  const most = (seen) => Math.max(...seen.map((s) => s.back));
  assert.ok(most(run(0, 20)) > 0.1, "still walking to it");
  Object.assign(bed, { mode: "lie", phase: 0.9 });
  assert.ok(most(run(20, 20)) < 0.04);
  bed.mode = "rest";
  assert.ok(run(40, 20).every((s) => s.back === 0 && s.lift === 0));
  bed.mode = "";
  assert.ok(most(run(60, 20)) > 0.1);
  assert.ok(gills.every((g) => g.rotation.y));
});

test("rule: a character without the list is not touched, and gills alone keep no record", () => {
  const { BL, cave, run } = load(), head = BL.scene.createNode(), plain = { traits: { height: 1 }, root: BL.scene.createNode(), parts: { head }, hop: 0 }, was = JSON.stringify(head);
  for (let t = 0; t < 20; t += FRAME) BL.characterAura.update(plain, null, FRAME, t, true);
  assert.equal(JSON.stringify(head), was);
  run(0, 1);
  assert.equal(plain.aura, undefined);
  assert.equal(cave.aura, undefined);
});

test("rule: gills is a list of nodes of its own", () => {
  const sample = () => {
    const data = JSON.parse(readFileSync(new URL("../../src/characters-baked/w-s-bitcoin.json", import.meta.url), "utf8")), P = data.parts;
    data.nodes.push({ ...data.nodes[P.snack], parent: P.head }, { ...data.nodes[P.snack], parent: P.head });
    return { data, at: data.nodes.length - 2 };
  };
  const check = (value) => { const { data, at } = sample(); data.parts.gills = value(at, data.parts); return baked.validate(data); };
  assert.equal(check((at) => [at, at + 1]), null);
  for (const [name, value] of Object.entries({ "one node": (at) => at, "a node twice": (at) => [at, at], "another part's node": (at, P) => [P.head],
    "the root": () => [0], "no such node": () => [9999] })) assert.match(String(check(value)), /^character: /, name);
});
