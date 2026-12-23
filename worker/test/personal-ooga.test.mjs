// Offline only. A source stamp detects stale local inputs, never ownership.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { exportCast, stageRoom } from "../../scripts/personal-ooga.mjs";
import { sourceOf } from "../../scripts/character-bake.mjs";
import { parseMainRoom } from "../src/main-room.js";

const scratch = t => {
  const root = mkdtempSync(join(tmpdir(), "personal-ooga-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
};
const text = path => readFileSync(path, "utf8");

test("contract: a personal export requires a matching owner, source and empty destination", t => {
  const root = scratch(t), file = join(root, "bake.json"), out = join(root, "out");
  const handle = "w-s-bitcoin", source = text(new URL("../../src/characters/w-s-bitcoin.js", import.meta.url));
  const fixture = JSON.parse(text(new URL("../../src/characters-baked/w-s-bitcoin.json", import.meta.url)));
  fixture.made = { source: "0".repeat(64), worn: {} };
  writeFileSync(file, JSON.stringify(fixture));
  assert.throws(() => exportCast(handle, handle, file, out), /fresh/);
  assert.throws(() => exportCast("somebody-else", handle, file, out), /belongs/);
  assert.throws(() => exportCast(handle, "../outside", file, out), /handle/);
  assert.ok(!existsSync(out));
  fixture.made.source = sourceOf(source);
  writeFileSync(file, JSON.stringify(fixture));
  exportCast(handle, handle, file, out);
  assert.deepEqual(JSON.parse(text(join(out, "ooga.json"))), { standard: 2, characters: [handle] });
  assert.equal(text(join(out, "character", handle, "character.json")), text(file));
  assert.equal(text(join(out, "character", handle, "src", handle + ".js")), source);
  assert.throws(() => exportCast(handle, handle, file, out), { code: "EEXIST" });
});

test("rule: a room overlay preserves the personal manifest, leaves the checkout alone and accepts only approved decor", t => {
  const root = scratch(t), path = join(root, "ooga.json"), layout = join(root, "layout.json"), out = join(root, "out");
  const original = { standard: 2, characters: ["w-s-bitcoin"], wardrobe: true, pets: true };
  writeFileSync(path, JSON.stringify(original));
  writeFileSync(layout, JSON.stringify({ format: 1, room: "HQ-13", script: "owner.js" }));
  assert.throws(() => stageRoom(root, layout, out), /format 1/);
  symlinkSync(layout, join(root, "link"));
  assert.throws(() => stageRoom(root, join(root, "link"), out), /regular file/);
  assert.ok(!existsSync(out));
  const room = { format: 1, room: "HQ-13", palette: "cedar", lighting: "amber", art: "orchard", rug: "diamond",
    furniture: "writing-desk", shelf: ["apple", "books", "plant"], welcome: "Welcome!" };
  writeFileSync(layout, JSON.stringify(room));
  stageRoom(root, layout, out);
  assert.deepEqual(parseMainRoom(text(join(out, "main-room", "room.json"))), room);
  assert.deepEqual(JSON.parse(text(join(out, "ooga.json"))), { ...original, mainRoom: true });
  assert.equal(text(path), JSON.stringify(original));
  assert.ok(!existsSync(join(root, "main-room")));
});
