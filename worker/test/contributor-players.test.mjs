// Who in the cast is a player and not a contributor, and how one becomes one (scripts/contributor-players.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { characterOnly, promoted, withoutPlayers } from "../../scripts/contributor-players.mjs";
import { castRows } from "../src/chat-public.js";
import CAST_ROWS from "../src/characters.gen.json" with { type: "json" };

const { PLAYERS, INVITED, invited } = globalThis.BL.contributorIdentities;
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

test("a promotion takes out that line alone and leaves a file that still runs", () => {
  const source = readFileSync(new URL("../../src/js/contributor-identities.js", import.meta.url), "utf8"), list = [...PLAYERS];
  for (const gone of [[list[0]], [list.at(-1)], [list[1], list[2]], list]) {
    const window = {};
    new Function("window", "globalThis", withoutPlayers(source, gone))(window, { window });
    assert.deepEqual([...window.BL.contributorIdentities.PLAYERS], list.filter((login) => !gone.includes(login)));
    assert.equal(window.BL.contributorIdentities.INVITED.size, INVITED.size);
  }
  assert.equal(withoutPlayers(source, []), source);
});
