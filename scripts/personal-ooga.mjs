// Local handoff from a reviewed cast file to its owner's standard 2 checkout.
// Never load a personal builder, update a checkout, reserve a door or push.
// Run npm run build:worker-data first for the Worker's current cast.
import { constants, closeSync, fstatSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { sourceOf } from "./character-bake.mjs";
import { expandHelpers, personalSource, sharedHelpers } from "./character-helpers.mjs";
import { checkCharacter } from "../worker/src/character-repos.js";
import { MANIFEST_BYTES, characterPath, parseManifest } from "../worker/src/ooga-manifest.js";
import { MAIN_ROOM_BYTES, MAIN_ROOM_PATH, parseMainRoom } from "../worker/src/main-room.js";
import { LOGIN } from "../worker/src/contributor-policy.js";
import rows from "../worker/src/characters.gen.json" with { type: "json" };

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

const castSource = handle => read(join(cast, handle + ".js"), 1024 * 1024);
const castHelpers = () => sharedHelpers(readdirSync(cast).filter(f => f.endsWith(".js")).map(f => castSource(f.slice(0, -3))));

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

const checkout = repo => {
  const manifest = parseManifest(read(join(repo, "ooga.json"), MANIFEST_BYTES));
  if (manifest.standard !== 2) throw new Error("Upgrade the repository to standard 2 first");
  return manifest;
};

// An existing body, even under a former handle or in an undeclared folder,
// belongs to the owner. Never supply a replacement from the island snapshot.
const addition = (repo, out, login, handle) => {
  const parent = relative(realpathSync(repo), realpathSync(dirname(out)));
  if (parent !== ".." && !parent.startsWith(".." + sep)) throw new Error("Stage outside the personal checkout");
  const manifest = checkout(repo);
  const names = [handle, login, globalThis.BL.contributorIdentities.formerOf(login)].filter(Boolean).map(h => h.toLowerCase());
  const taken = h => names.includes(h.toLowerCase());
  const dir = join(repo, "character");
  const stat = lstatSync(dir, { throwIfNoEntry: false });
  if (stat && !stat.isDirectory()) throw new Error("Expected a character directory");
  if (manifest.characters.some(taken) || (stat && readdirSync(dir).some(taken)))
    throw new Error("Preserve the existing character and compare the owner's version separately");
  if (manifest.movements) {
    const moves = join(repo, "movements");
    if (!lstatSync(moves).isDirectory() || !globalThis.BL.characterMovements.valid(JSON.parse(read(join(moves, handle + ".json"), 2048))))
      throw new Error("Expected valid personal movements for " + handle);
  }
  return { ...manifest, characters: [...manifest.characters, handle] };
};

export const exportCast = (login, handle, bake, out, repo) => {
  if (!LOGIN.test(login) || !LOGIN.test(handle)) throw new Error("Expected a GitHub login and cast handle");
  const row = rows.find(c => c.handle === handle);
  if (!row?.custom_character || !(row.has_look_code || Object.keys(row.look).length))
    throw new Error("No custom cast appearance to export for " + handle);
  const source = castSource(handle);
  const text = read(bake, globalThis.BL.characterBaked.LIMITS.bytes);
  const checked = checkCharacter(text, handle, login);
  const { made } = JSON.parse(checked.text);
  if (!made || made.source !== sourceOf(source) || Object.keys(made.worn).length)
    throw new Error("Use a fresh, unequipped bake of this exact cast file");
  const path = characterPath(2, handle);
  const manifest = repo ? addition(repo, out, login, handle) : { standard: 2, characters: [handle] };
  const builder = personalSource(source, castHelpers());
  if (expandHelpers(builder, source) !== source) throw new Error("Shared helpers changed the reviewed source");
  stage(out, manifest, [
    [path, checked.text], [join(dirname(path), "src", handle + ".js"), builder]
  ]);
};

// A two-file overlay for a reviewed checkout. The owner's local code may
// produce the input JSON. Only OBL's fixed decor vocabulary can cross over.
export const stageRoom = (repo, layout, out) => {
  const manifest = checkout(repo);
  const room = parseMainRoom(read(layout, MAIN_ROOM_BYTES));
  stage(out, { ...manifest, mainRoom: true }, [[MAIN_ROOM_PATH, json(room)]]);
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, ...args] = process.argv.slice(2);
  if (command === "export" && args.length === 4) exportCast(...args);
  else if (command === "add" && args.length === 5 && args[3]) exportCast(args[0], args[1], args[2], args[4], args[3]);
  else if (command === "room" && args.length === 3) stageRoom(...args);
  else throw new Error("Expected export <login> <handle> <bake.json> <new-dir>, add <login> <handle> <bake.json> <checkout> <new-dir> or room <checkout> <layout.json> <new-dir>");
}
