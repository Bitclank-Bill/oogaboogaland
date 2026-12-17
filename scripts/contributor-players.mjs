// Who in the cast has only ever made a character (contributor-identities.js `PLAYERS`), and their promotion to
// contributor: a commit of theirs on the default branch of any OogaBoogaX repository that touches more than character
// files takes them off that list. The job after each merge into rock runs it (pages.yml); it asks GitHub only about
// players Oogatron has seen lately, so a usual run asks nothing. Work landed for somebody by a co-author trailer is not
// seen here: a maintainer removes that line by hand.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import "../src/js/contributor-identities.js";
import { readContributorSnapshot } from "../worker/src/contributor-policy.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const HOME = "oogaboogaland", LATELY_MS = 7 * 86400000;
const CHARACTER = /^(?:src\/characters\/|src\/characters-baked\/|\.github\/character-bundles\/)/;
export const characterOnly = (paths) => paths.every((path) => CHARACTER.test(path));

/** The players in `stats` with work beyond a character. `commits(repo, login)` gives their commits on the default branch,
 *  `files(repo, sha)` one's paths; only the island's own repository has character files, so anywhere else a commit is enough. */
export const promoted = async (players, stats, { commits, files }, now = Date.now()) => {
  const out = new Set();
  for (const repo of stats.repos || []) for (const row of repo.contributors || []) {
    const login = String(row.login).toLowerCase();
    if (!players.has(login) || out.has(login) || !(now - Date.parse(row.last_seen_at) < LATELY_MS)) continue;
    for (const commit of await commits(repo.name, login)) {
      // A merge brings in other people's files.
      if (commit.parents.length > 1) continue;
      if (repo.name.toLowerCase() === HOME && characterOnly(await files(repo.name, commit.sha))) continue;
      out.add(login);
      break;
    }
  }
  return [...out].sort();
};

/** `source` (contributor-identities.js) without those players' lines. */
export const withoutPlayers = (source, logins) => {
  const gone = new Set(logins);
  return source.replace(/(const PLAYERS = Object\.freeze\(new Set\(\[\n)([\s\S]*?)(\n {2}\]\)\);)/, (_, open, list, close) =>
    open + list.split("\n").filter((line) => !gone.has(JSON.parse(line.trim().replace(/,$/, "")))).map((line) => line.replace(/,$/, "")).join(",\n") + close);
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const api = async (path) => {
    const response = await fetch(`https://api.github.com/repos/OogaBoogaX/${path}`, { signal: AbortSignal.timeout(10000),
      headers: { accept: "application/vnd.github+json", ...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) } });
    if (!response.ok) throw new Error(`GitHub returned ${response.status}`);
    return response.json();
  };
  try {
    const logins = await promoted(globalThis.BL.contributorIdentities.PLAYERS, await readContributorSnapshot(), {
      commits: (repo, login) => api(`${encodeURIComponent(repo)}/commits?author=${encodeURIComponent(login)}&per_page=100`),
      files: async (repo, sha) => (await api(`${encodeURIComponent(repo)}/commits/${sha}`)).files.map((file) => file.filename) });
    const path = join(root, "src", "js", "contributor-identities.js");
    if (logins.length) writeFileSync(path, withoutPlayers(readFileSync(path, "utf8"), logins));
    console.log(logins.length ? `players: now contributors: ${logins.join(", ")}` : "players: nobody new contributed");
  } catch (error) {
    // Never worth the build: the next merge asks again, for a week.
    console.log(`players: not checked (${error.message})`);
  }
}
