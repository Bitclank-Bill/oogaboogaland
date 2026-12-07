// Characters read from a contributor's own repository (character-repos.js), against the migrations' own SQL in memory
// and a GitHub stood in for: finding <login>/ooga-characters by itself, publishing, the conditional read, keeping the
// last good revision, ownership, withdrawal.
import { memoryD1 } from "./cloudflare-host.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const { syncRepository, syncOnVisit, handleCharacterRepos } = await import("../src/character-repos.js");
const BAKED = readFileSync(new URL("../../src/characters-baked/w-s-bitcoin.json", import.meta.url), "utf8");
const CANONICAL = JSON.stringify(JSON.parse(BAKED)), DIGEST = createHash("sha256").update(CANONICAL).digest("hex");
const SHA = (n) => String(n).repeat(40).slice(0, 40);

globalThis.caches = { default: { match: async () => undefined, put: async () => {}, delete: async () => false } };

const setup = (t) => {
  const DB = memoryD1(new URL("../migrations/", import.meta.url)), told = [];
  DB.raw.prepare("INSERT INTO players (id, login, created_at, last_login_at) VALUES (100, 'w-s-bitcoin', 0, 0), (200, 'someone', 0, 0)").run();
  const gh = { exists: true, owner: 100, login: "w-s-bitcoin", head: SHA(1), etag: '"e1"', manifest: '{"standard":1,"characters":["w-s-bitcoin"]}', files: { [SHA(1)]: CANONICAL }, calls: [] };
  const saved = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    gh.calls.push(String(url));
    const u = new URL(url), headers = init.headers || {};
    if (u.host === "api.github.com") {
      if ((u.pathname === "/repositories/555" || u.pathname === "/repos/w-s-bitcoin/ooga-characters") && !gh.exists) return new Response("{}", { status: 404 });
      if (u.pathname === "/repositories/555" || u.pathname === "/repos/w-s-bitcoin/ooga-characters") {
        if (headers["if-none-match"] === gh.etag) return new Response(null, { status: 304 });
        return Response.json({ id: 555, full_name: "w-s-bitcoin/ooga-characters", private: false, visibility: "public", default_branch: "main",
          owner: { type: "User", id: gh.owner, login: gh.login } }, { headers: { etag: gh.etag } });
      }
      if (u.pathname === "/repos/w-s-bitcoin/ooga-characters/commits/main") return Response.json({ sha: gh.head });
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
  const result = await syncRepository(env, me, true);
  assert.equal(result.error, null);
  assert.deepEqual(told, [{ handle: "w-s-bitcoin", digest: DIGEST }]);
  const row = DB.raw.prepare("SELECT digest, commit_sha, body, data FROM character_published WHERE handle = 'W-S-BITCOIN'").get();
  assert.equal(row.digest, DIGEST); assert.equal(row.commit_sha, SHA(1)); assert.equal(row.body, "hero-1");
  assert.equal(gunzipSync(row.data).toString(), CANONICAL);
  // The page's built copy carries the same digest (scripts/characters.mjs), so a page built from this file fetches nothing.
  const gen = readFileSync(new URL("../../src/js/characters.gen.js", import.meta.url), "utf8");
  assert.ok(gen.includes(`"${DIGEST}"`), "the build names the digest the Worker publishes");

  assert.equal(DB.raw.prepare("SELECT repo_id FROM character_repos").get().repo_id, 555);
  // Unchanged: one conditional request by its id, a 304, nothing else read or told.
  gh.calls.length = 0; told.length = 0;
  await syncRepository(env, me);
  assert.deepEqual(gh.calls, ["https://api.github.com/repositories/555"]);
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
  await syncRepository(env, me, true);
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
  assert.match((await syncRepository(env, me, true)).error, /must be public and belong to your own account/);
  assert.equal(DB.raw.prepare("SELECT COUNT(*) AS n FROM character_published").get().n, 0);
  // A repository whose owner is not the character's login.
  Object.assign(gh, { owner: 100, login: "someone-else" });
  assert.match((await syncRepository(env, me, true)).error, /belongs to w-s-bitcoin, not someone-else/);
  // A handle another account has already published.
  gh.login = "w-s-bitcoin";
  DB.raw.prepare("INSERT INTO character_published (handle, player_id, digest, body, commit_sha, data, published_at) VALUES ('w-s-bitcoin', 200, ?, 'hero-1', ?, x'00', 0)").run("0".repeat(64), SHA(9));
  assert.match((await syncRepository(env, me, true)).error, /published by another account/);
  // A manifest past the standard.
  DB.raw.prepare("DELETE FROM character_published").run();
  gh.manifest = '{"standard":1,"characters":["a","b","c","d","e"]}';
  assert.match((await syncRepository(env, me, true)).error, /ooga\.json must be/);
});

test("character repos: a character the manifest stops naming is withdrawn", async (t) => {
  const { DB, env, gh, told, me } = setup(t);
  await syncRepository(env, me, true);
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
  await syncRepository(env, me, true);
  assert.deepEqual(told, [{ handle: "w-s-bitcoin", digest: null }]);
  assert.equal(DB.raw.prepare("SELECT COUNT(*) AS n FROM character_published").get().n, 0);
  assert.equal(DB.raw.prepare("SELECT repo_id FROM character_repos").get().repo_id, null);
});
