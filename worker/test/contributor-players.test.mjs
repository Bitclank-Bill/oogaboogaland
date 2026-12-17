// Who in the cast is a player and not a contributor, and how one becomes one (scripts/contributor-players.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { characterOnly, promoted, reporters, withList } from "../../scripts/contributor-players.mjs";
import { contributorRows } from "../src/contributor-policy.js";
import { castRows } from "../src/chat-public.js";
import CAST_ROWS from "../src/characters.gen.json" with { type: "json" };

const { PLAYERS, CREDITED, INVITED, invited } = globalThis.BL.contributorIdentities;
const now = Date.parse("2026-12-17T12:00:00Z"), seen = new Date(now - 3600000).toISOString();

test("every player owns an Ooga in the cast and is in no list of contributors", () => {
  const owners = new Set(CAST_ROWS.map((row) => String(row.github_login || row.handle).toLowerCase()));
  for (const login of PLAYERS) {
    assert.equal(login, login.toLowerCase());
    assert.ok(owners.has(login) && !INVITED.has(login) && invited(login), login);
  }
  assert.ok(!castRows(CAST_ROWS).some((row) => PLAYERS.has(row.github.toLowerCase())));
  assert.equal(castRows(CAST_ROWS).length, CAST_ROWS.length - PLAYERS.size - INVITED.size);
});

test("work in any repository makes a player a contributor; a character alone does not", async () => {
  const row = (login, at = seen) => ({ login, last_seen_at: at });
  const stats = { repos: [
    { name: "oogaboogaland", contributors: [row("Looks"), row("builder"), row("merger"), row("crew")] },
    { name: "entropylab", contributors: [row("elsewhere"), row("commenter"), row("long-ago", "2026-11-01T00:00:00Z")] }] };
  const commit = (sha, parents = 1) => ({ sha, parents: Array(parents).fill({}) });
  const history = { looks: [commit("look")], builder: [commit("look"), commit("code")], merger: [commit("code", 2)], elsewhere: [commit("any")], commenter: [], "long-ago": [commit("any")], crew: [commit("code")] };
  const asked = [];
  const github = { commits: async (repo, login) => { asked.push(login); return history[login]; },
    files: async (_, sha) => sha === "look" ? ["src/characters/Looks.js", "src/characters-baked/looks.json"] : ["src/characters/builder.js", "src/js/crew.js"] };
  const players = new Set(["looks", "builder", "merger", "elsewhere", "commenter", "long-ago"]);
  assert.deepEqual(await promoted(players, stats, github, now), ["builder", "elsewhere"]);
  assert.ok(!asked.includes("crew") && !asked.includes("long-ago"), "only players seen lately are asked about");
  assert.ok(!characterOnly(["src/js/characters.js"]), "the registry is code");
});

test("an issue a merged pull request closed credits its reporter, whoever wrote the fix", () => {
  const issue = (login, merged, __typename = "User") => ({ author: login && { login, __typename }, closedByPullRequestsReferences: { nodes: merged.map((m) => ({ merged: m })) } });
  assert.deepEqual(reporters([issue("Finder", [false, true]), issue("finder", [true]), issue("asker", []), issue("unlucky", [false]),
    issue("dependabot", [true]), issue("helper", [true], "Bot"), issue(null, [true])]), ["finder"]);
  const [reporter] = CREDITED, person = (login, commits) => ({ login, first_seen_at: seen, last_seen_at: seen, counts: { commits } });
  const stats = { meta: { org: "OogaBoogaX", schema_version: 3, generated_at: seen }, contributors: [person(reporter, 0), person("commenter", 0), person("coder", 1)] };
  assert.deepEqual(contributorRows(stats, now).map((row) => row.handle), [reporter, "coder"].sort());
  for (const login of CREDITED) assert.ok(login === login.toLowerCase() && !invited(login), login);
});

test("either list can be rewritten alone, and the file still runs", () => {
  const source = readFileSync(new URL("../../src/js/contributor-identities.js", import.meta.url), "utf8");
  const read = (text) => { const window = {}; new Function("window", "globalThis", text)(window, { window }); return window.BL.contributorIdentities; };
  assert.equal(withList(withList(source, "PLAYERS", [...PLAYERS]), "CREDITED", [...CREDITED]), source);
  for (const players of [[], [...PLAYERS].slice(1), [...PLAYERS].slice(0, -2)]) {
    const lists = read(withList(withList(source, "PLAYERS", players), "CREDITED", [...CREDITED, "a-finder"]));
    assert.deepEqual([...lists.PLAYERS], players);
    assert.deepEqual([...lists.CREDITED].sort(), [...CREDITED, "a-finder"].sort());
    assert.equal(lists.INVITED.size, INVITED.size);
  }
});
