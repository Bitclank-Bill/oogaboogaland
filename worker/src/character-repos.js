// Characters read from contributors' own repositories (docs/character-repos.md), on while CHARACTER_REPOS is "1".
// The repository is found by the standard's name alone: `<login>/ooga-characters`, public, on the player's own account.
// Nothing is linked by hand. Once found it is followed by GitHub's numeric id, so a rename keeps it and a transfer drops
// it. The Worker reads it at its default branch's head commit from a signed-in page's look at /api/me (a found one at
// most every READ_EVERY_S, one conditional request when nothing was pushed; an account with none looked for again at
// most every LOOK_EVERY_S) and on Check now. Each character the manifest names passes `character-baked.js`'s validator,
// the one the page and the bake tool run, and the ownership rule (its GitHub login is the repository owner's, and today
// it must already be in the island's cast as that login's), then is kept gzipped in D1 by the SHA-256 of its JSON.
// Nothing in a repository is run. A repository that goes away, turns private or changes hands withdraws everything it
// published. GET /api/characters/published lists what is published, GET /api/characters/published/<digest> serves one
// (immutable), and the island room tells every live page of a change, which swaps that Ooga in place (character-live.js).

import "../../src/js/character-baked.js";
import CAST_ROWS from "./characters.gen.json" with { type: "json" };
import { fromSite, getSessionFromRequest, json, readBody } from "./http.js";

const baked = globalThis.BL.characterBaked;
const NAME = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/, SHA = /^[a-f0-9]{40}$/, DIGEST = /^[a-f0-9]{64}$/;
export const REPO_NAME = "ooga-characters", MANIFEST_BYTES = 4096, CHARACTERS_PER_REPO = 4, READ_EVERY_S = 300, LOOK_EVERY_S = 86400, CHECK_EVERY_S = 15, FETCH_MS = 8000;
const LIST_KEY = "https://characters.invalid/published", LIST_S = 30;
const CAST = new Map(CAST_ROWS.map((row) => [row.handle.toLowerCase(), row]));

export const characterReposEnabled = (env) => !!env.DB && env.CHARACTER_REPOS === "1";

const refusal = (message) => Object.assign(new Error(message), { refusal: true });

const github = async (env, path, etag) => {
  const headers = { accept: "application/vnd.github+json", "user-agent": "oogaboogaland-character-repos", "x-github-api-version": "2022-11-28" };
  if (env.GITHUB_TOKEN) headers.authorization = `Bearer ${env.GITHUB_TOKEN}`;
  if (etag) headers["if-none-match"] = etag;
  const reply = await fetch(`https://api.github.com/${path}`, { headers, redirect: "error", signal: AbortSignal.timeout(FETCH_MS) });
  if (reply.status === 304) return { unchanged: true };
  if (reply.status === 404) return { missing: true };
  if (!reply.ok) throw new Error(`GitHub answered ${reply.status}`);
  return { body: await reply.json(), etag: reply.headers.get("etag") };
};

// A file at an exact commit from GitHub's raw host, read no further than `limit` bytes.
const file = async (full, sha, path, limit) => {
  const reply = await fetch(`https://raw.githubusercontent.com/${full}/${sha}/${path}`, { redirect: "error", signal: AbortSignal.timeout(FETCH_MS) });
  if (reply.status === 404) throw refusal(`${path} is missing`);
  if (!reply.ok) throw new Error(`${path}: GitHub answered ${reply.status}`);
  const text = await readBody(reply, limit);
  if (text === null) throw refusal(`${path} is larger than ${limit} bytes`);
  return text;
};

const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
export const digestOf = async (text) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
const gzip = async (text) => new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());

export const parseManifest = (text) => {
  let manifest;
  try { manifest = JSON.parse(text); } catch { manifest = null; }
  if (!manifest || manifest.standard !== 1 || !Array.isArray(manifest.characters) || !manifest.characters.length
    || manifest.characters.length > CHARACTERS_PER_REPO || Object.keys(manifest).some((k) => k !== "standard" && k !== "characters")
    || !manifest.characters.every((h) => typeof h === "string" && NAME.test(h))
    || new Set(manifest.characters.map((h) => h.toLowerCase())).size !== manifest.characters.length)
    throw refusal(`ooga.json must be { "standard": 1, "characters": [one to ${CHARACTERS_PER_REPO} handles] }`);
  return manifest.characters;
};

// One character's file, checked: the validator, then whose it is. Returns the canonical JSON or throws a refusal.
export const checkCharacter = (text, handle, login) => {
  if (new TextEncoder().encode(text).length > baked.LIMITS.bytes) throw refusal(`${handle}: larger than ${baked.LIMITS.bytes} bytes`);
  let data;
  try { data = JSON.parse(text); } catch { throw refusal(`${handle}: not JSON`); }
  const problem = baked.validate(data);
  if (problem) throw refusal(`${handle}: ${problem}`);
  const c = data.character;
  if (c.handle !== handle) throw refusal(`${handle}: its file names ${c.handle}`);
  if ((c.github || c.handle).toLowerCase() !== login.toLowerCase()) throw refusal(`${handle}: belongs to ${c.github || c.handle}, not ${login}`);
  const row = CAST.get(handle.toLowerCase());
  if (!row) throw refusal(`${handle}: not in the island's cast yet; a new Ooga still joins through the usual pull request`);
  if (row.handle !== handle || (row.github_login || row.handle).toLowerCase() !== login.toLowerCase()) throw refusal(`${handle}: the island's cast has it as someone else's`);
  return { text: JSON.stringify(data), body: data.body };
};

const tellRoom = (env, changes) => {
  if (!changes.length || !env.ROOM) return Promise.resolve();
  return Promise.resolve().then(() => env.ROOM.getByName("island").charactersPublished(changes)).catch(() => {});
};

// Every published character of an account back to the island's own copy (a repository gone, private or no longer theirs).
const withdrawAll = async (env, playerId) => {
  const { results } = await env.DB.prepare("SELECT handle FROM character_published WHERE player_id = ?").bind(playerId).all();
  if (results.length) await env.DB.prepare("DELETE FROM character_published WHERE player_id = ?").bind(playerId).run();
  return results.map(({ handle }) => ({ handle, digest: null }));
};

// Reads an account's repository, finding it first by the standard's name (`<login>/ooga-characters`) when none is known.
// `force` skips the conditional request (Check now). Never throws for GitHub's sake: what went wrong is kept in `error`.
export const syncRepository = async (env, player, force = false) => {
  const playerId = player.id, now = Math.floor(Date.now() / 1000);
  const link = await env.DB.prepare("SELECT repo_id, repo, head, etag, error FROM character_repos WHERE player_id = ?").bind(playerId).first() || {};
  let error = link.error ?? null, head = link.head ?? null, etag = link.etag ?? null, repo = link.repo ?? null, repoId = link.repo_id ?? null;
  const changes = [];
  try {
    const found = repoId ? await github(env, `repositories/${repoId}`, force ? null : etag) : await github(env, `repos/${player.login}/${REPO_NAME}`);
    if (found.missing) {
      // None by that name, or one that went away: nothing published from it any more.
      changes.push(...await withdrawAll(env, playerId));
      repoId = repo = head = etag = error = null;
    } else if (!found.unchanged) {
      const info = found.body;
      if (info.private || info.visibility !== "public" || info.owner?.type !== "User" || info.owner.id !== playerId) {
        changes.push(...await withdrawAll(env, playerId));
        repoId = repo = head = etag = null;
        error = `${info.full_name} must be public and belong to your own account`;
      } else {
        const taken = await env.DB.prepare("SELECT player_id FROM character_repos WHERE repo_id = ? AND player_id <> ?").bind(info.id, playerId).first();
        if (taken) throw refusal(`${info.full_name} is already read for another account`);
        if (info.id !== repoId) head = null;
        repoId = info.id; repo = info.full_name; etag = found.etag;
        const commit = (await github(env, `repos/${info.full_name}/commits/${encodeURIComponent(info.default_branch)}`)).body;
        if (!SHA.test(commit?.sha || "")) throw new Error("No head commit");
        if (force || commit.sha !== head) {
          const handles = parseManifest(await file(info.full_name, commit.sha, "ooga.json", MANIFEST_BYTES));
          const problems = [], kept = new Set();
          for (const handle of handles) {
            try {
              const { text, body } = checkCharacter(await file(info.full_name, commit.sha, `characters/${handle}/character.json`, baked.LIMITS.bytes), handle, info.owner.login);
              const digest = await digestOf(text);
              const old = await env.DB.prepare("SELECT player_id, digest FROM character_published WHERE handle = ?").bind(handle).first();
              if (old && old.player_id !== playerId) throw refusal(`${handle}: published by another account`);
              kept.add(handle.toLowerCase());
              if (old?.digest === digest) continue;
              await env.DB.prepare(`INSERT INTO character_published (handle, player_id, digest, body, commit_sha, data, published_at) VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(handle) DO UPDATE SET digest = excluded.digest, body = excluded.body, commit_sha = excluded.commit_sha, data = excluded.data, published_at = excluded.published_at`)
                .bind(handle, playerId, digest, body, commit.sha, await gzip(text), now).run();
              changes.push({ handle, digest });
            } catch (e) {
              if (!e.refusal) throw e;
              problems.push(e.message);
              // An invalid file changes nothing: its last good revision stays published.
              const old = await env.DB.prepare("SELECT player_id FROM character_published WHERE handle = ?").bind(handle).first();
              if (old?.player_id === playerId) kept.add(handle.toLowerCase());
            }
          }
          // A character the manifest no longer names goes back to the island's own copy.
          const { results } = await env.DB.prepare("SELECT handle FROM character_published WHERE player_id = ?").bind(playerId).all();
          for (const { handle } of results) if (!kept.has(handle.toLowerCase())) {
            await env.DB.prepare("DELETE FROM character_published WHERE handle = ? AND player_id = ?").bind(handle, playerId).run();
            changes.push({ handle, digest: null });
          }
          head = commit.sha;
          error = problems.length ? problems.join("; ").slice(0, 500) : null;
        }
      }
    }
  } catch (e) {
    error = e.refusal ? e.message.slice(0, 500) : "GitHub could not be read just now; trying again later";
    // Asked again in full next time.
    etag = null;
  }
  await env.DB.prepare(`INSERT INTO character_repos (player_id, repo_id, repo, head, etag, checked_at, error) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(player_id) DO UPDATE SET repo_id = excluded.repo_id, repo = excluded.repo, head = excluded.head, etag = excluded.etag,
    checked_at = excluded.checked_at, error = excluded.error`).bind(playerId, repoId, repo, head, etag, now, error).run();
  if (changes.length) await caches.default.delete(LIST_KEY).catch(() => false);
  await tellRoom(env, changes);
  return { repo, head, error, checkedAt: now, changes };
};

// From /api/me: a found repository is read again at most every READ_EVERY_S, and an account without one is looked for
// at most every LOOK_EVERY_S, so a player who never makes one costs one GitHub request a day.
export const syncOnVisit = async (env, player) => {
  if (!characterReposEnabled(env)) return;
  const now = Math.floor(Date.now() / 1000);
  const row = await env.DB.prepare("SELECT repo_id, checked_at FROM character_repos WHERE player_id = ?").bind(player.id).first();
  if (row && now - row.checked_at < (row.repo_id ? READ_EVERY_S : LOOK_EVERY_S)) return;
  // Claimed first, so two pages at once read it once.
  const claimed = await env.DB.prepare(`INSERT INTO character_repos (player_id, checked_at) VALUES (?, ?)
    ON CONFLICT(player_id) DO UPDATE SET checked_at = excluded.checked_at WHERE character_repos.checked_at = ?`).bind(player.id, now, row ? row.checked_at : -1).run();
  if (claimed.meta?.changes) await syncRepository(env, player);
};

const status = async (env, playerId) => {
  const link = await env.DB.prepare("SELECT repo, head, checked_at, error FROM character_repos WHERE player_id = ?").bind(playerId).first();
  const { results } = await env.DB.prepare("SELECT handle, digest, commit_sha, published_at FROM character_published WHERE player_id = ? ORDER BY handle").bind(playerId).all();
  return { repository: link?.repo || null, head: link?.head || null, checkedAt: link?.checked_at || null, error: link?.error || null,
    characters: results.map((r) => ({ handle: r.handle, digest: r.digest, commit: r.commit_sha, publishedAt: r.published_at })) };
};

// GET /api/characters/repo: what the island has read for the signed-in account. POST /api/characters/repo/sync: Check
// now, at most every CHECK_EVERY_S.
const handleRepo = async (request, env, url) => {
  let found;
  try { found = await getSessionFromRequest(request, env, true); }
  catch { return json({ error: "unavailable" }, 503, { "retry-after": "5" }); }
  if (!found) return json({ error: "unauthenticated" }, 401);
  const player = found.player;
  if (url.pathname === "/api/characters/repo") {
    if (request.method !== "GET") return json({ error: "method not allowed" }, 405, { allow: "GET" });
    return json(await status(env, player.id));
  }
  if (url.pathname !== "/api/characters/repo/sync") return json({ error: "not found" }, 404);
  if (request.method !== "POST") return json({ error: "method not allowed" }, 405, { allow: "POST" });
  if (!fromSite(request, env.SITE_ORIGIN)) return json({ error: "forbidden" }, 403);
  const now = Math.floor(Date.now() / 1000);
  const claimed = await env.DB.prepare(`INSERT INTO character_repos (player_id, checked_at) VALUES (?, ?)
    ON CONFLICT(player_id) DO UPDATE SET checked_at = excluded.checked_at WHERE character_repos.checked_at <= ?`).bind(player.id, now, now - CHECK_EVERY_S).run();
  if (!claimed.meta?.changes) return json({ error: "Checked a moment ago; try again shortly" }, 429, { "retry-after": String(CHECK_EVERY_S) });
  await syncRepository(env, player, true);
  return json(await status(env, player.id));
};

// Public: what is published, at the edge for LIST_S, and one published file by its digest, for good.
const handlePublished = async (request, env, url, ctx) => {
  if (request.method !== "GET" && request.method !== "HEAD") return json({ error: "method not allowed" }, 405, { allow: "GET, HEAD" });
  const digest = url.pathname.slice("/api/characters/published/".length);
  if (url.pathname === "/api/characters/published") {
    const hit = await caches.default.match(LIST_KEY);
    if (hit) return hit;
    const { results } = await env.DB.prepare("SELECT handle, digest, body FROM character_published ORDER BY handle").all();
    const reply = json({ standard: baked.STANDARD, characters: results }, 200, { "cache-control": `public, max-age=${LIST_S}` });
    ctx?.waitUntil(caches.default.put(LIST_KEY, reply.clone()).catch(() => {}));
    return reply;
  }
  if (!DIGEST.test(digest)) return json({ error: "not found" }, 404);
  const cache = new Request(`https://characters.invalid/published/${digest}`);
  const hit = await caches.default.match(cache);
  if (hit) return hit;
  const row = await env.DB.prepare("SELECT data FROM character_published WHERE digest = ? LIMIT 1").bind(digest).first();
  if (!row) return json({ error: "not found" }, 404);
  const reply = new Response(new Uint8Array(row.data), { encodeBody: "manual", headers: { "content-type": "application/json; charset=utf-8",
    "content-encoding": "gzip", "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" } });
  ctx?.waitUntil(caches.default.put(cache, reply.clone()).catch(() => {}));
  return reply;
};

export const handleCharacterRepos = (request, env, url, ctx) => {
  if (!characterReposEnabled(env)) return json({ error: "not found" }, 404);
  if (url.pathname === "/api/characters/published" || url.pathname.startsWith("/api/characters/published/")) return handlePublished(request, env, url, ctx);
  return handleRepo(request, env, url);
};
