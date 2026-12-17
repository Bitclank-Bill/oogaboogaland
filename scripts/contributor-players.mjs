// Who counts as a contributor beyond Oogatron's commits (contributor-identities.js). `PLAYERS` have only ever made a
// character; a commit of theirs on the default branch of any OogaBoogaX repository that touches more than character
// files takes them off that list, and so does an issue of theirs that a merged pull request closed. Anyone else whose
// issue was closed so, with no commit of their own, joins `CREDITED`. The job after each merge into rock runs it (pages.yml); it asks GitHub for the
// issues closed lately, and for the commits of players Oogatron has seen lately. Work landed for somebody by a co-author trailer is not
// seen here: a maintainer removes that line by hand.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import "../src/js/contributor-identities.js";
import { EXCLUDED, LOGIN, readContributorSnapshot } from "../worker/src/contributor-policy.js";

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

/** Who reported the `issues` (GitHub GraphQL nodes) that a merged pull request closed, in lower case. */
export const reporters = (issues) => [...new Set(issues.filter((issue) => issue.author?.__typename === "User"
  && LOGIN.test(issue.author.login) && !EXCLUDED.has(issue.author.login.toLowerCase())
  && issue.closedByPullRequestsReferences.nodes.some((pull) => pull.merged)).map((issue) => issue.author.login.toLowerCase()))].sort();

/** `source` (contributor-identities.js) with the list `name` holding `logins`. */
export const withList = (source, name, logins) => source.replace(new RegExp(`(const ${name} = Object\\.freeze\\(new Set\\(\\[\\n)[\\s\\S]*?( {2}\\]\\)\\);)`),
  (_, open, close) => open + [...logins].sort().map((login) => `    ${JSON.stringify(login)}`).join(",\n") + (logins.length ? "\n" : "") + close);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const ask = async (url, body) => {
    const response = await fetch(`https://api.github.com/${url}`, { signal: AbortSignal.timeout(10000), ...(body && { method: "POST", body: JSON.stringify(body) }),
      headers: { accept: "application/vnd.github+json", ...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) } });
    if (!response.ok) throw new Error(`GitHub returned ${response.status}`);
    return response.json();
  };
  const api = (path) => ask(`repos/OogaBoogaX/${path}`);
  const closedLately = async () => {
    const since = new Date(Date.now() - LATELY_MS).toISOString().slice(0, 10);
    const { data } = await ask("graphql", { query: `{ search(type: ISSUE, first: 100, query: "org:OogaBoogaX is:issue is:closed closed:>=${since} sort:updated-desc") {
      nodes { ... on Issue { author { __typename login } closedByPullRequestsReferences(first: 10, includeClosedPrs: true) { nodes { merged } } } } } }` });
    return data.search.nodes;
  };
  try {
    const { PLAYERS, CREDITED } = globalThis.BL.contributorIdentities, stats = await readContributorSnapshot();
    const reported = reporters(await closedLately());
    const landed = await promoted(PLAYERS, stats, {
      commits: (repo, login) => api(`${encodeURIComponent(repo)}/commits?author=${encodeURIComponent(login)}&per_page=100`),
      files: async (repo, sha) => (await api(`${encodeURIComponent(repo)}/commits/${sha}`)).files.map((file) => file.filename) });
    const path = join(root, "src", "js", "contributor-identities.js");
    const committed = new Set(stats.contributors.filter((row) => row.counts?.commits >= 1).map((row) => row.login.toLowerCase()));
    const now = [...new Set([...landed, ...reported])].filter((login) => PLAYERS.has(login));
    // Somebody with an Ooga is in the cast by their character file, not by this list.
    const added = reported.filter((login) => !PLAYERS.has(login) && !CREDITED.has(login) && !committed.has(login));
    if (now.length || added.length) {
      const source = withList(readFileSync(path, "utf8"), "PLAYERS", [...PLAYERS].filter((login) => !now.includes(login)));
      writeFileSync(path, withList(source, "CREDITED", [...CREDITED, ...added]));
    }
    console.log(now.length || added.length ? `players: now contributors: ${[...now, ...added].join(", ")}` : "players: nobody new contributed");
  } catch (error) {
    // Never worth the build: the next merge asks again, for a week.
    console.log(`players: not checked (${error.message})`);
  }
}
