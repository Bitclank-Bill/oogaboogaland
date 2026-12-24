// The deployed page records the cast it actually contains. Only the caller supplies its approved release identity;
// neither this build nor a browser infers that identity from the current Git branch.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { declaredIdentity } from "./character-identity.mjs";
import { CharacterRejection, parseSafeCharacter } from "./character-safety.mjs";

const hash = (source) => createHash("sha256").update(source).digest("hex");
export const catalogBaseline = (root) => readdirSync(join(root, "src/characters")).filter((name) => name.endsWith(".js")).sort().map((name) => {
  const source = readFileSync(join(root, "src/characters", name), "utf8");
  let row, kind = "data";
  try { row = parseSafeCharacter(source); }
  catch (error) { if (!(error instanceof CharacterRejection)) throw error; row = declaredIdentity(source); kind = "custom"; }
  return { path: `src/characters/${name}`, kind, hash: hash(source),
    blob: createHash("sha1").update(`blob ${Buffer.byteLength(source)}\0`).update(source).digest("hex"),
    identity: { handle: row.handle, github: row.github || row.handle } };
});
