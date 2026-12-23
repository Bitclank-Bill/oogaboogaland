// OBL merges only: materialize missing Oogatron contributors before the site build.
// Existing handles AND GitHub aliases always win, including a just-merged custom file.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { characterSource, generatedRow } from "./character-default.mjs";
export { characterSource };
import { readCharacters } from "./characters.mjs";
import { MAX_CHARACTERS, contributorRows, readContributorSnapshot } from "../worker/src/contributor-policy.js";
import { checkCharacterIdentities, mergedPull } from "./contributor-pr.mjs";
import { declaredIdentity } from "./character-identity.mjs";
import { CharacterRejection, parseSafeCharacter } from "./character-safety.mjs";
import { createGitHub } from "./character-github.mjs";
import { queuedCharacters } from "./character-submissions.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const missingCharacters = (rows, existing, pending = []) => {
  const taken = new Set();
  for (const row of [...existing, ...pending.map((entry) => entry.character)]) {
    taken.add(row.handle.toLowerCase());
    if (row.github) taken.add(row.github.toLowerCase());
  }
  return rows.filter((row) => !taken.has(row.handle.toLowerCase()));
};
// Recover a default created while a new custom character waited in a bundle.
// Existing-profile edits keep their base; only exact, untouched generator output
// for an identity reserved by a queued addition can be withdrawn automatically.
export const queuedDefaults = (pending, sourceFor) => {
  const retired = [];
  for (const entry of pending) {
    if (entry.base !== null) continue;
    const identity = entry.character;
    for (const name of new Set([identity.handle, identity.github].filter(Boolean).map((key) => key.toLowerCase()))) {
      const file = `${name}.js`, source = sourceFor(file);
      if (!source || retired.some((row) => row.file === file)) continue;
      let row;
      try { row = parseSafeCharacter(source); }
      catch (error) { if (!(error instanceof CharacterRejection)) throw error; continue; }
      if (source === characterSource(row) && row.handle.toLowerCase() === name) retired.push({ file, source });
    }
  }
  return retired;
};

// Only untouched generated aliases may retire, and only when their confirmed
// owner already has a character. A custom look/voice/source is never removed.
export const retiredCharacters = (existing, sourceFor) => {
  const retired = [];
  for (const row of existing) {
    const owner = globalThis.BL.contributorIdentities.ownerOf(row.handle);
    if (owner === row.handle || !existing.some((c) => c !== row && [c.handle, c.github].some((key) => key?.toLowerCase() === owner.toLowerCase()))) continue;
    const file = `${row.handle.toLowerCase()}.js`, source = sourceFor(file);
    if (source === characterSource(row)) retired.push({ file, source });
  }
  return retired;
};

// The build job can describe a change but cannot supply a program or
// pathname for the writer. Reproduce each addition using trusted inputs.
const fingerprint = source => createHash("sha256").update(source).digest("hex");
export const defaultAdditions = (hashes, eligible) => {
  if (!Array.isArray(hashes) || hashes.length > MAX_CHARACTERS || new Set(hashes).size !== hashes.length)
    throw new Error("Invalid character additions");
  // Activity can advance while the writer waits. Use its fresh dates.
  const allowed = new Map(eligible.map(row => [fingerprint(row.handle), row]));
  return hashes.map(hash => {
    if (!allowed.has(hash)) throw new Error("Contributor snapshot or reserved identities changed, rebuild the page");
    return allowed.get(hash);
  });
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = join(root, "untracked", "new-characters");
  const sourceFor = (file) => { const path = join(root, "src", "characters", file); return existsSync(path) ? readFileSync(path, "utf8") : null; };
  // Against the checked-out commit, so a merged override's superseded revision
  // cannot fail this build before the coordinator withdraws it from its bundle.
  const readQueued = () => queuedCharacters(createGitHub(process.env.GITHUB_REPOSITORY, process.env.GITHUB_TOKEN), process.env.CHARACTER_BOT_LOGIN, process.env.GITHUB_SHA);
  if (process.argv[2] === "--artifact") {
    const file = join(process.argv[3], "manifest.json");
    const plan = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { mappings: [], defaults: [], retired: [] };
    if (![plan.mappings, plan.defaults, plan.retired].every(list => Array.isArray(list) && list.length <= MAX_CHARACTERS &&
        list.every(hash => typeof hash === "string" && /^[a-f0-9]{64}$/.test(hash)) && new Set(list).size === list.length))
      throw new Error("Invalid character plan");
    if (plan.mappings.length) {
      const pr = await mergedPull();
      if (!pr) throw new Error("No merged PR for character mappings");
      const changed = await checkCharacterIdentities(pr, true);
      if (changed.length !== plan.mappings.length || changed.some(name => !plan.mappings.includes(fingerprint(sourceFor(name)))))
        throw new Error("Character identity mappings changed");
    }
    // Read declarations as text. Only the checked-out generator writes JS.
    const identities = readdirSync(join(root, "src", "characters")).filter(name => name.endsWith(".js")).map(name => {
      const source = sourceFor(name), identity = declaredIdentity(source);
      return generatedRow(source, identity.handle) || identity;
    });
    const pending = await readQueued(), queued = queuedDefaults(pending, sourceFor);
    const allowed = [...retiredCharacters(identities, sourceFor), ...queued];
    const gone = new Set(queued.map(row => row.file));
    for (const hash of plan.retired) {
      const old = allowed.find(row => fingerprint(row.source) === hash);
      if (!old) throw new Error("Retirement no longer matches an untouched alias or queued default");
      gone.add(old.file);
    }
    const eligible = plan.defaults.length ? missingCharacters(contributorRows(await readContributorSnapshot()), identities, pending) : [];
    const additions = defaultAdditions(plan.defaults, eligible);
    if (additions.length > Math.max(0, MAX_CHARACTERS - identities.length + gone.size)) throw new Error("Cast limit");
    for (const row of additions) writeFileSync(join(root, "src", "characters", row.handle + ".js"), characterSource(row), { flag: "wx" });
    for (const name of gone) rmSync(join(root, "src", "characters", name));
    process.exit(0);
  }
  let changed = [], pending = [];
  if (process.argv[2] === "--merge") {
    const pr = await mergedPull();
    if (!pr) { console.log("characters: not an OBL PR merge; no reconciliation"); process.exit(0); }
    changed = await checkCharacterIdentities(pr, true);
    pending = await readQueued();
  }
  // A saved raw snapshot is useful for a reproducible build; the baked jumbotron
  // is not an onboarding source.
  const stats = process.argv[2] && process.argv[2] !== "--merge" ? JSON.parse(readFileSync(process.argv[2], "utf8")) : await readContributorSnapshot();
  const existing = readCharacters(), missing = missingCharacters(contributorRows(stats), existing, pending);
  const retired = retiredCharacters(existing, sourceFor);
  for (const row of queuedDefaults(pending, sourceFor)) if (!retired.some((old) => old.file === row.file)) retired.push(row);
  // The cast is the crew that lives on the island, bounded by its frame and NPC budgets. A contributor past it, the
  // newest first, needs no file: they sign in with a default Ooga of their own all the same (worker/src/open-joining.js).
  const room = Math.max(0, MAX_CHARACTERS - (existing.length - retired.length));
  if (missing.length > room) {
    console.log(`characters: the cast is full at ${MAX_CHARACTERS}; ${missing.length - room} newer contributors stay out of it`);
    missing.sort((a, b) => a.joined - b.joined).length = room;
  }
  for (const row of missing) {
    // Exclusive creation is a second guard: never overwrite even an unregistered file.
    writeFileSync(join(root, "src", "characters", `${row.handle}.js`), characterSource(row), { flag: "wx" });
  }
  for (const row of retired) rmSync(join(root, "src", "characters", row.file));
  changed = changed.filter((file) => !retired.some((row) => row.file === file));
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "manifest.json"), JSON.stringify({
    mappings: changed.map(name => fingerprint(sourceFor(name))),
    defaults: missing.map(row => fingerprint(row.handle)),
    retired: retired.map(row => fingerprint(row.source))
  }) + "\n");
  console.log(`characters: added ${missing.length}, retired ${retired.length} untouched aliases or queued defaults, preserved custom profiles`);
}
