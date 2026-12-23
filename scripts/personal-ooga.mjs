// Local handoff from a reviewed cast file to its owner's standard 2 checkout.
// Never load a personal builder, update a checkout, reserve a door or push.
// Run npm run build:worker-data first for the Worker's current cast.
import { constants, closeSync, fstatSync, lstatSync, mkdirSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sourceOf } from "./character-bake.mjs";
import { checkCharacter } from "../worker/src/character-repos.js";
import { MANIFEST_BYTES, characterPath, parseManifest } from "../worker/src/ooga-manifest.js";
import { MAIN_ROOM_BYTES, MAIN_ROOM_PATH, parseMainRoom } from "../worker/src/main-room.js";
import { LOGIN } from "../worker/src/contributor-policy.js";

const cast = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "characters");
const json = value => JSON.stringify(value, null, 2) + "\n";
const read = (path, limit) => {
  if (!lstatSync(path).isFile()) throw new Error("Expected a regular file");
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > limit) throw new Error("Expected a bounded regular file");
    return readFileSync(fd, "utf8");
  } finally { closeSync(fd); }
};

// Only fixed paths and handles checked against the cast can reach here.
// Write the manifest last so a partial export is never a usable checkout.
const stage = (out, manifest, files) => {
  const text = json(manifest);
  if (Buffer.byteLength(text) > MANIFEST_BYTES) throw new Error("Manifest too large");
  parseManifest(text);
  mkdirSync(out);
  for (const [name, data] of files) {
    const path = join(out, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, data, { flag: "wx" });
  }
  writeFileSync(join(out, "ooga.json"), text, { flag: "wx" });
};

export const exportCast = (login, handle, bake, out) => {
  if (!LOGIN.test(login) || !LOGIN.test(handle)) throw new Error("Expected a GitHub login and cast handle");
  const source = read(join(cast, handle + ".js"), 1024 * 1024);
  const text = read(bake, globalThis.BL.characterBaked.LIMITS.bytes);
  const checked = checkCharacter(text, handle, login);
  const { made } = JSON.parse(checked.text);
  if (!made || made.source !== sourceOf(source) || Object.keys(made.worn).length)
    throw new Error("Use a fresh, unequipped bake of this exact cast file");
  const path = characterPath(2, handle);
  stage(out, { standard: 2, characters: [handle] }, [
    [path, checked.text], [join(dirname(path), "src", handle + ".js"), source]
  ]);
};

// A two-file overlay for a reviewed checkout. The owner's local code may
// produce the input JSON. Only OBL's fixed decor vocabulary can cross over.
export const stageRoom = (repo, layout, out) => {
  const manifest = parseManifest(read(join(repo, "ooga.json"), MANIFEST_BYTES));
  if (manifest.standard !== 2) throw new Error("Upgrade the repository to standard 2 first");
  const room = parseMainRoom(read(layout, MAIN_ROOM_BYTES));
  stage(out, { ...manifest, mainRoom: true }, [[MAIN_ROOM_PATH, json(room)]]);
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, ...args] = process.argv.slice(2);
  if (command === "export" && args.length === 4) exportCast(...args);
  else if (command === "room" && args.length === 3) stageRoom(...args);
  else throw new Error("Expected export <login> <handle> <bake.json> <new-dir> or room <checkout> <layout.json> <new-dir>");
}
