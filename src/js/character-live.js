// Characters published from their owners' own repositories (docs/character-repos.md), on a page whose Worker reads them
// (`/api/me`'s `characterRepos`). Once a page life it reads the published list, and the island room tells it of each
// change after (`net.subscribeCharacters`). A revision the page lacks is fetched once by its digest, checked with the
// same validator the Worker runs, and takes its character's place in the registry; a withdrawn one gives the page's own
// back. Bodies already shown follow on their next equipment pass (equipment.js calls `refresh` for the visitor's own Ooga
// and every other player's): rebuilt in place where the two builds have the same shape, else at the next scene.
(() => {
  "use strict";
  const BL = window.BL;
  const LIST = "/api/characters/published", DIGEST = /^[a-f0-9]{64}$/, LIMIT = 2 * 1024 * 1024;
  const original = new Map(), wanted = new Map(), bases = new WeakMap(), refused = new WeakMap();
  let started = false;

  const fetchText = async (url, limit) => {
    const reply = await fetch(url, { credentials: "same-origin", headers: { accept: "application/json" }, signal: AbortSignal.timeout(15000) });
    if (!reply.ok) throw new Error(`${url}: ${reply.status}`);
    const text = await reply.text();
    if (text.length > limit) throw new Error(`${url}: too large`);
    return text;
  };

  // The registry back to the page's own character, or on to a published revision of it.
  const show = (handle, character) => {
    const current = BL.characters.get(handle);
    if (!current || current === character) return;
    if (!original.has(handle.toLowerCase())) original.set(handle.toLowerCase(), current);
    BL.characters.replace(character);
    BL.models.forgetBaked(character.handle);
  };

  const want = async (handle, digest) => {
    const key = String(handle).toLowerCase(), current = BL.characters.get(key);
    if (!current || (digest !== null && !DIGEST.test(digest))) return;
    wanted.set(key, digest);
    if (digest === null) { const own = original.get(key); if (own) show(current.handle, own); return; }
    if (current.digest === digest) return;
    const own = original.get(key);
    if (own && own.digest === digest) { show(current.handle, own); return; }
    let data;
    try {
      const text = await fetchText(`${LIST}/${digest}`, LIMIT);
      data = JSON.parse(text);
      const problem = BL.characterBaked.validate(data);
      if (problem) throw new Error(problem);
    } catch { return; }
    const c = data.character, base = own || current;
    // Only the newest word for a handle is shown, and only as the character it replaces: the same handle and owner.
    if (wanted.get(key) !== digest || c.handle !== base.handle || (c.github || c.handle).toLowerCase() !== (base.github || base.handle).toLowerCase()) return;
    show(c.handle, BL.characterBaked.entry(data, digest));
  };

  const read = async () => {
    try {
      const list = JSON.parse(await fetchText(LIST, 64 * 1024));
      if (list && Array.isArray(list.characters)) for (const row of list.characters.slice(0, 256)) if (row && typeof row.handle === "string") want(row.handle, row.digest);
    } catch { /* The page keeps what it was built with. */ }
  };

  // A shown body whose character has changed since it was built: rebuilt in place from the new revision. Cheap when
  // nothing changed (one lookup), so it runs on every equipment pass.
  const refresh = (cave) => {
    const traits = cave && cave.traits, name = traits && traits.name;
    if (!name || !started) return;
    const character = BL.characters.get(name);
    if (!character || (character.baked || null) === (traits.baked || null) || refused.get(cave) === character) return;
    if (BL.characterWardrobe?.wearing(cave)) { refused.set(cave, character); return; }
    const fresh = (BL.contributors || BL.characters).traitsFor(name), target = BL.models.templateFor(fresh);
    const base = bases.get(cave) || cave.template, hat = BL.characterEquipment?.detach(cave);
    const done = BL.characterWardrobe.rebuild(cave, base, target);
    if (hat) BL.characterEquipment.apply(cave, hat.selection, hat.size);
    if (!done) { refused.set(cave, character); return; }
    bases.set(cave, base);
    cave.traits = { ...fresh, display: traits.display };
    BL.crew?.refreshBody(cave);
  };

  const start = () => {
    if (started) return;
    started = true;
    read();
    BL.net.subscribeCharacters((list) => { for (const row of list.slice(0, 8)) if (row && typeof row.handle === "string") want(row.handle, row.digest); });
  };
  BL.net?.subscribe((net) => { if (net.characterRepos) start(); });
  BL.characterLive = { start, refresh, want, get started() { return started; } };
})();
