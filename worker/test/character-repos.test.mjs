// Characters read from a contributor's own repository (character-repos.js), against the migrations' own SQL in memory
// and a GitHub stood in for: finding <login>/ooga-characters by itself, publishing, the conditional read, keeping the
// last good revision, ownership, withdrawal.
import { memoryD1 } from "./cloudflare-host.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const { syncRepository, syncOnVisit, sweepRepositories, handleCharacterRepos } = await import("../src/character-repos.js");
const BAKED = readFileSync(new URL("../../src/characters-baked/w-s-bitcoin.json", import.meta.url), "utf8");
const CANONICAL = JSON.stringify(JSON.parse(BAKED)), DIGEST = createHash("sha256").update(CANONICAL).digest("hex");
const SHA = (n) => String(n).repeat(40).slice(0, 40);

globalThis.caches = { default: { match: async () => undefined, put: async () => {}, delete: async () => false } };

const setup = (t) => {
  const DB = memoryD1(new URL("../migrations/", import.meta.url)), told = [];
  DB.raw.prepare("INSERT INTO players (id, login, created_at, last_login_at) VALUES (100, 'w-s-bitcoin', 0, 0), (200, 'someone', 0, 0)").run();
  const gh = { exists: true, owner: 100, login: "w-s-bitcoin", head: SHA(1), manifest: '{"standard":1,"characters":["w-s-bitcoin"]}', files: { [SHA(1)]: CANONICAL }, calls: [] };
  const saved = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    gh.calls.push(String(url));
    const u = new URL(url), headers = init.headers || {};
    if (u.host === "api.github.com") {
      if ((u.pathname === "/repositories/555" || u.pathname === "/repos/w-s-bitcoin/ooga-characters") && !gh.exists) return new Response("{}", { status: 404 });
      if (u.pathname === "/repositories/555" || u.pathname === "/repos/w-s-bitcoin/ooga-characters")
        return Response.json({ id: 555, full_name: "w-s-bitcoin/ooga-characters", private: false, visibility: "public", default_branch: "main",
          owner: { type: "User", id: gh.owner, login: gh.login } });
      if (u.pathname === "/repositories/555/commits/HEAD") {
        if (!gh.exists) return new Response("{}", { status: 404 });
        if (headers["if-none-match"] === `"${gh.head}"`) return new Response(null, { status: 304 });
        return new Response(gh.head);
      }
    }
    if (u.host === "raw.githubusercontent.com") {
      const [, , , sha, ...rest] = u.pathname.split("/"), path = rest.join("/");
      if (path === "ooga.json") return new Response(gh.manifest);
      if (path === "characters/w-s-bitcoin/character.json" && gh.files[sha]) return new Response(gh.files[sha]);
    }
    return new Response("missing", { status: 404 });
  };
  t.after(() => { globalThis.fetch = saved; });
  const env = { DB, CHARACTER_REPOS: "1", ROOM: { getByName: () => ({ charactersPublished: async (changes) => told.push(...changes) }) } };
  return { DB, env, gh, told, me: { id: 100, login: "w-s-bitcoin" } };
};

test("character repos: <login>/ooga-characters is found by itself and publishes its baked character by digest and tells the room", async (t) => {
  const { DB, env, gh, told, me } = setup(t);
  const result = await syncRepository(env, me, { force: true });
  assert.equal(result.error, null);
  assert.deepEqual(told, [{ handle: "w-s-bitcoin", digest: DIGEST }]);
  const row = DB.raw.prepare("SELECT digest, commit_sha, body, data FROM character_published WHERE handle = 'W-S-BITCOIN'").get();
  assert.equal(row.digest, DIGEST); assert.equal(row.commit_sha, SHA(1)); assert.equal(row.body, "hero-1");
  assert.equal(gunzipSync(row.data).toString(), CANONICAL);
  // The page's built copy carries the same digest (scripts/characters.mjs), so a page built from this file fetches nothing.
  const gen = readFileSync(new URL("../../src/js/characters.gen.js", import.meta.url), "utf8");
  assert.ok(gen.includes(`"${DIGEST}"`), "the build names the digest the Worker publishes");

  assert.equal(DB.raw.prepare("SELECT repo_id FROM character_repos").get().repo_id, 555);
  // Unchanged: one conditional request for its head commit by id, a 304, nothing else read or told.
  gh.calls.length = 0; told.length = 0;
  await syncRepository(env, me);
  assert.deepEqual(gh.calls, ["https://api.github.com/repositories/555/commits/HEAD"]);
  assert.deepEqual(told, []);
  // A page's look at /api/me just after asks GitHub nothing.
  await syncOnVisit(env, me);
  assert.equal(gh.calls.length, 1);

  const list = await (await handleCharacterRepos(new Request("https://site.test/api/characters/published"), env, new URL("https://site.test/api/characters/published"))).json();
  assert.deepEqual(list.characters, [{ handle: "w-s-bitcoin", digest: DIGEST, body: "hero-1" }]);
  const url = new URL(`https://site.test/api/characters/published/${DIGEST}`), file = await handleCharacterRepos(new Request(url), env, url);
  assert.equal(file.headers.get("content-encoding"), "gzip");
  assert.match(file.headers.get("cache-control"), /immutable/);
  assert.equal(gunzipSync(Buffer.from(await file.arrayBuffer())).toString(), CANONICAL);
  const off = await handleCharacterRepos(new Request(url), { ...env, CHARACTER_REPOS: "0" }, url);
  assert.equal(off.status, 404);
});

test("character repos: a broken revision keeps the last good one and says why", async (t) => {
  const { DB, env, gh, told, me } = setup(t);
  await syncRepository(env, me, { force: true });
  told.length = 0;
  const broken = JSON.parse(CANONICAL); broken.geometries[0].verts = "!!!";
  Object.assign(gh, { head: SHA(2), etag: '"e2"' }); gh.files[SHA(2)] = JSON.stringify(broken);
  const result = await syncRepository(env, me);
  assert.match(result.error, /^w-s-bitcoin: character: /);
  assert.deepEqual(told, []);
  assert.equal(DB.raw.prepare("SELECT digest FROM character_published").get().digest, DIGEST);
  assert.equal(DB.raw.prepare("SELECT head FROM character_repos").get().head, SHA(2));
});

test("character repos: only the owner's own characters, from a repository that is still theirs", async (t) => {
  const { DB, env, gh, me } = setup(t);
  gh.owner = 999;
  assert.match((await syncRepository(env, me, { force: true })).error, /must be public and belong to your own account/);
  assert.equal(DB.raw.prepare("SELECT COUNT(*) AS n FROM character_published").get().n, 0);
  // A repository whose owner is not the character's login.
  Object.assign(gh, { owner: 100, login: "someone-else" });
  assert.match((await syncRepository(env, me, { force: true })).error, /belongs to w-s-bitcoin, not someone-else/);
  // A handle another account has already published.
  gh.login = "w-s-bitcoin";
  DB.raw.prepare("INSERT INTO character_published (handle, player_id, digest, body, commit_sha, data, published_at) VALUES ('w-s-bitcoin', 200, ?, 'hero-1', ?, x'00', 0)").run("0".repeat(64), SHA(9));
  assert.match((await syncRepository(env, me, { force: true })).error, /published by another account/);
  // A manifest past the standard.
  DB.raw.prepare("DELETE FROM character_published").run();
  gh.manifest = '{"standard":1,"characters":["a","b","c","d","e"]}';
  assert.match((await syncRepository(env, me, { force: true })).error, /ooga\.json must be/);
});

test("character repos: a character the manifest stops naming is withdrawn", async (t) => {
  const { DB, env, gh, told, me } = setup(t);
  await syncRepository(env, me, { force: true });
  told.length = 0;
  Object.assign(gh, { head: SHA(3), etag: '"e3"', manifest: '{"standard":1,"characters":["kortik-ii"]}' });
  const result = await syncRepository(env, me);
  assert.match(result.error, /kortik-ii/);
  assert.deepEqual(told, [{ handle: "w-s-bitcoin", digest: null }]);
  assert.equal(DB.raw.prepare("SELECT COUNT(*) AS n FROM character_published").get().n, 0);
  // Deleting the account deletes its link and anything it published.
  DB.raw.prepare("DELETE FROM players WHERE id = 100").run();
  assert.equal(DB.raw.prepare("SELECT COUNT(*) AS n FROM character_repos").get().n, 0);
});

test("character repos: no repository costs one look a day, and one that goes away withdraws what it published", async (t) => {
  const { DB, env, gh, told, me } = setup(t);
  gh.exists = false;
  await syncOnVisit(env, me);
  assert.deepEqual(gh.calls, ["https://api.github.com/repos/w-s-bitcoin/ooga-characters"]);
  assert.deepEqual({ ...DB.raw.prepare("SELECT repo_id, error FROM character_repos").get() }, { repo_id: null, error: null });
  await syncOnVisit(env, me);
  assert.equal(gh.calls.length, 1, "looked for again only after a day");
  // Made since: found the next day.
  gh.exists = true;
  DB.raw.prepare("UPDATE character_repos SET checked_at = checked_at - 86400").run();
  await syncOnVisit(env, me);
  assert.deepEqual(told, [{ handle: "w-s-bitcoin", digest: DIGEST }]);
  // Deleted (or turned private): everything it published is withdrawn and it is looked for again by name.
  told.length = 0; gh.exists = false;
  await syncRepository(env, me, { force: true });
  assert.deepEqual(told, [{ handle: "w-s-bitcoin", digest: null }]);
  assert.equal(DB.raw.prepare("SELECT COUNT(*) AS n FROM character_published").get().n, 0);
  assert.equal(DB.raw.prepare("SELECT repo_id FROM character_repos").get().repo_id, null);
});

// A new revision at a new commit: the same Ooga with another display name.
const revise = (gh, n) => {
  const data = JSON.parse(CANONICAL); data.character.display = `Wicked ${n}`;
  const text = JSON.stringify(data);
  gh.head = SHA(n); gh.files[SHA(n)] = text;
  return createHash("sha256").update(text).digest("hex");
};
const push = (env, headers, body = "{}") => {
  const waits = [], url = new URL("https://site.test/api/characters/push");
  const reply = handleCharacterRepos(new Request(url, { method: "POST", headers: { "x-github-event": "push", ...headers }, body }), env, url, { waitUntil: (p) => waits.push(p) });
  return Promise.resolve(reply).then(async (r) => { await Promise.all(waits); return r; });
};

test("character repos: a push's webhook nudge reads the repository at once, believing nothing it says", async (t) => {
  const { DB, env, gh, told, me } = setup(t);
  // Pushed before the Worker had found it: the payload names a player's ooga-characters, and the Worker looks by name.
  const first = await push(env, { "x-github-hook-installation-target-id": "555" }, JSON.stringify({ repository: { id: 555, name: "ooga-characters", owner: { id: 100 } } }));
  assert.equal(first.status, 202);
  assert.deepEqual(told, [{ handle: "w-s-bitcoin", digest: DIGEST }]);
  // A later push, named by GitHub's header: read again from GitHub, by its head commit.
  DB.raw.prepare("UPDATE character_repos SET checked_at = checked_at - 11").run();
  told.length = 0;
  const digest = revise(gh, 4);
  await push(env, { "x-github-hook-installation-target-id": "555" });
  assert.deepEqual(told, [{ handle: "w-s-bitcoin", digest }]);
  // Nudges closer together than NUDGE_GAP_S ask GitHub nothing; one for a repository nobody has asks nothing either.
  gh.calls.length = 0;
  await push(env, { "x-github-hook-installation-target-id": "555" });
  await push(env, { "x-github-hook-installation-target-id": "777" }, JSON.stringify({ repository: { name: "other", owner: { id: 100 } } }));
  assert.deepEqual(gh.calls, []);
  assert.equal((await push(env, { "x-github-event": "ping" })).status, 200);
});

test("character repos: the room's minute sweep reads connected players' repositories, each at most once a minute", async (t) => {
  const { DB, env, gh, me } = setup(t);
  await syncRepository(env, me, { force: true });
  const heard = [], tell = (_env, changes) => heard.push(...changes);
  assert.equal(await sweepRepositories(env, [100, 200], tell), 0, "read just now");
  DB.raw.prepare("UPDATE character_repos SET checked_at = checked_at - 60").run();
  const digest = revise(gh, 5);
  assert.equal(await sweepRepositories(env, [100, 200], tell), 1);
  assert.deepEqual(heard, [{ handle: "w-s-bitcoin", digest }]);
  gh.calls.length = 0;
  assert.equal(await sweepRepositories(env, [100], tell), 0);
  assert.deepEqual(gh.calls, []);
});
