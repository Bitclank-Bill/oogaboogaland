// A published Ooga in ooga-characters needs only a repository rename, with no download or file changes.
// An Ooga still in the island's own code can move to a repository of its own
// (docs/review-notices.md, Moving your Ooga). It stays until the move is done: pinned first in the bell's list, counted
// on the bell, and on a desktop a card under the rail that × puts away for this visit alone (notification-bell.js holds
// both places; this makes the one node that goes between them). One button copies a message for the player's own agent
// and downloads their Ooga, baked here as they wear it; the agent makes the repository and pushes it. The page then
// looks for it until it is published, and the notice goes. Under that, the same by hand: make the repository, let the
// island's GitHub App save to it, and Save in the studio.
// `GET /api/characters/repo` is asked once an account a page, and again when the visitor's own Ooga is published.
(() => {
  "use strict";
  const BL = window.BL;
  const REPO = "ooga";
  const MAKE = `https://github.com/new?name=${REPO}&visibility=public&description=${encodeURIComponent("My Ooga for Ooga Booga Land")}`;
  const INSTALL = /^https:\/\/github\.com\/apps\/[A-Za-z0-9-]+\/installations\/new$/;
  // What `GET /api/characters/repo` says of an Ooga: whether it still has to move, and whether its repository was found.
  const read = (data, handle, canBake = true) => {
    const at = data && Array.isArray(data.characters) ? data.characters : null;
    const install = data && data.save && data.save.available === true && INSTALL.test(data.save.install) ? data.save.install : "";
    const published = at?.some((c) => c && typeof c.handle === "string" && c.handle.toLowerCase() === handle.toLowerCase());
    const rename = !!published && /^[a-z0-9-]+\/ooga-characters$/i.test(data.repository);
    return { rename, repositoryId: Number.isSafeInteger(data?.repositoryId) ? data.repositoryId : null, needed: rename || !!at && canBake && !published,
      install, repository: data && typeof data.repository === "string" ? data.repository : "", error: data && typeof data.error === "string" ? data.error : "" };
  };
  // How often, and for how long, the page looks for what the agent pushed (the Worker checks at most every 15 s).
  const LOOK_MS = 20000, LOOKS = 60;
  // When this account last copied the message, so a page loaded while its agent is still at work, or after, looks too:
  // the Worker by itself looks for a repository it has not found only once a day.
  const ASKED_MS = 2 * 86400000, askedKey = (id) => `oogaboogaland.move-asked.${id}`;
  const askedLately = (id) => { try { const ago = Date.now() - Number(localStorage.getItem(askedKey(id))); return ago >= 0 && ago < ASKED_MS; } catch { return false; } };
  const remember = (id, on) => { try { if (on) localStorage.setItem(askedKey(id), String(Date.now())); else localStorage.removeItem(askedKey(id)); } catch { /* This visit still looks. */ } };
  const WAITING = "Now paste it to your clanker. Your Ooga's file is in your downloads, and this goes away once it has moved.";
  const RENAMING = "Paste it to your clanker. This notice disappears when the island sees the new name.";
  const renamePrompt = (login, repositoryId) => `Please rename my GitHub repository ${login}/ooga-characters to ${login}/ooga. You have my permission to rename it. Verify you are signed in as ${login} and own it.${repositoryId ? ` Only rename repository ID ${repositoryId}. If it is already named ooga, just confirm that.` : ""} If ooga is taken or you are unsure, stop and tell me. Rename the existing repository in place, keeping its ID, history, settings, branches and every file unchanged. No rebaking or pushing. Verify the same repository ID and default branch commit after renaming. Update any local remote pointing to the old repository and tell me when it is done.`;
  const fileOf = (handle) => `${handle}-ooga.json`;
  // The whole job, for an agent that knows nothing of the island. It pushes plain data and runs none of our code.
  const promptOf = (handle, login, { repository, repositoryId } = {}) => `Please move my Ooga Booga Land character into a GitHub repository of my own. Do every step for me. You have my OK to ${repository ? "push to my linked repository" : "create this public repository and push to it"}.

1. Find "${fileOf(handle)}", which I just downloaded. It should be the newest file of that name in my Downloads folder. It is game data: don't open or change it.
2. Make sure the GitHub CLI (gh) is installed and signed in as ${login}. If it isn't, help me sign in.
3. ${repository ? `Use my linked repository ${repository}${repositoryId ? ` (GitHub repository ID ${repositoryId})` : ""}. Verify the ID, public visibility and my ownership. Stop if any check fails. Do not create another repository.` : `Create ${login}/${REPO} as a public personal repository on rock. If it exists, verify it is my Ooga repository. Stop if unrelated.`} Follow its default branch and preserve existing files.
4. If there is no ooga.json or existing character design, copy the downloaded file to character/${handle}/character.json and create ooga.json at the top level:
{ "standard": 2, "characters": ["${handle}"] }
5. If ooga.json already exists, preserve other entries, add my handle if missing and use character/${handle}/character.json for standard 2 or characters/${handle}/character.json for standard 1. Stop before overwriting an existing design.
6. Commit both files and push. For a first push, set rock as the default branch on GitHub. Verify that the default branch points to the commit you pushed.

When it's pushed, tell me to go back to the island. It picks up the change by itself.`;
  // The visitor's Ooga baked as they wear it, from this page's own code of it: what the studio's Save would send. The
  // hat, mask, pet and weapon stay with the account (character-wardrobe.js).
  const bakeOwn = async (handle) => {
    const equipment = BL.equipment, W = BL.characterWardrobe, body = BL.models.caveman(BL.contributors.traitsFor(handle));
    // The account's look as it is saved now: one that cannot be read is never left out without a word.
    if (BL.net.state.equipment && !await equipment.refresh()) throw new Error("look not read");
    const look = W.split(equipment.state.supported ? equipment.state.record.wardrobe : null, false);
    if (look && !equipment.wardrobeReady(look)) await equipment.loadWardrobe();
    const data = W.bake(body, look);
    if (!data || BL.characterBaked.validate(data)) throw new Error("not baked");
    return JSON.stringify(data);
  };

  // What the last step says when it cannot go on; "" when the studio can save there.
  const blocked = (found, login) => {
    if (/no commits/i.test(found.error)) return `${found.repository || REPO} is empty. Open it on GitHub, press “Add a README”, commit it, then try again.`;
    if (!found.repository) return found.error || `No public repository called ${REPO} on ${login}'s account yet. Do step 1, then try again.`;
    return "";
  };

  // `onChange` hears the notice come and go. `fixture` shows it with no account (?debug=1&reviews=fixture&move=1).
  const create = ({ onChange, fixture = false }) => {
    const net = BL.net;
    let account = 0, needed = false, found = null, disposed = false, asked = 0, node = null, status = null, go = null, first = null, ask = null, text = null, timer = 0, looks = 0;
    const own = () => fixture ? { handle: "Your-Ooga" } : net.ownCharacter();
    const element = (tag, className, text) => { const n = document.createElement(tag); if (className) n.className = className; if (text) n.textContent = text; return n; };
    const step = (label, href, help) => {
      const li = element("li"), act = element(href ? "a" : "button", "notification-move-go", label);
      if (href) { act.href = href; act.target = "_blank"; act.rel = "noopener noreferrer"; } else act.type = "button";
      li.append(act, element("span", "", help));
      return { li, act };
    };
    const build = () => {
      node = element("li", "notification-move");
      const away = element("button", "notification-pop-close", "×");
      away.type = "button"; away.setAttribute("aria-label", "Put this away for now. It stays under the bell.");
      ask = element("button", "notification-move-go notification-move-ask", "Copy message for my clanker");
      ask.type = "button"; ask.addEventListener("click", handOver);
      text = element("textarea", "notification-move-text");
      text.readOnly = true; text.hidden = true; text.setAttribute("aria-label", "The message for your clanker");
      status = element("p", "notification-move-status");
      status.setAttribute("role", "status");
      if (found.rename) {
        node.classList.add("notification-rename");
        node.append(element("b", "notification-move-title", "Rename your Ooga repo"),
          element("p", "", "Ask your clanker to rename ooga-characters to ooga. Your Ooga and files stay the same."), ask, text, status);
        first = null;
        go = element("button", "notification-move-go notification-rename-check", "Already renamed? ");
        go.append(element("strong", "", "Check now"));
        go.type = "button";
        go.addEventListener("click", move);
        node.append(go, away);
        return;
      }
      node.append(element("b", "notification-move-title", "Move your Ooga to your own GitHub"),
        element("p", "", "Copy this message and paste it to your clanker. It does the rest."), ask, text, status);
      first = go = null;
      if (found.install) {
        const steps = element("ol", "notification-move-steps"), hand = element("details", "notification-move-hand");
        first = found.repository ? step("Your repository", `https://github.com/${found.repository}`, "Already linked.") : step("Make your repository", MAKE, "Create the repo with a README, then add ooga.json containing {\"standard\":2,\"characters\":[]}.");
        const second = step("Let the island save to it", found.install, `Choose “Only select repositories”, pick ${found.repository || REPO}, then Install.`);
        const third = step("Move my Ooga", "", "Opens the studio. Press “Save my look” there and you're done.");
        go = third.act;
        go.addEventListener("click", move);
        steps.append(first.li, second.li, third.li);
        hand.append(element("summary", "", "No clanker? Do it yourself"), steps);
        node.append(hand);
      }
      node.append(away);
    };
    const paint = () => { if (!first) return; if (found.repository) first.li.dataset.done = "true"; else delete first.li.dataset.done; };
    const settle = (next) => {
      const changed = needed && next.needed && (found.rename !== next.rename || found.repository !== next.repository);
      if (changed) { node.remove(); node = null; }
      found = next;
      const was = needed;
      needed = next.needed;
      if (needed) { if (!node) build(); paint(); }
      if (was !== needed || changed) { if (!needed) { node = null; stopLooking(); remember(account, false); } onChange(); }
    };
    const request = async (path, init) => {
      const res = await fetch(path, { credentials: "same-origin", cache: "no-store", headers: { accept: "application/json" }, signal: AbortSignal.timeout(20000), ...init });
      return { status: res.status, data: await res.json().catch(() => null) };
    };
    const look = async () => {
      const who = own(), id = account, ticket = ++asked;
      if (!who) return;
      try {
        const reply = await request("/api/characters/repo");
        if (!disposed && id === account && ticket === asked && reply.status === 200) {
          settle(read(reply.data, who.handle, !!who.source));
          if (needed && !timer && askedLately(id)) { looks = LOOKS; lookAgain(0); }
        }
      } catch { /* Asked again on the next visit. */ }
    };
    // Looks for what the agent pushed, only while the tab shows, until it is published or LOOKS have gone by.
    const stopLooking = () => { window.clearTimeout(timer); timer = 0; looks = 0; };
    const lookAgain = (wait = LOOK_MS) => { window.clearTimeout(timer); timer = window.setTimeout(check, wait); };
    const check = async () => {
      const who = own(), id = account;
      if (disposed || !needed || !who) return;
      if (document.hidden) { lookAgain(); return; }
      if (looks-- <= 0) { stopLooking(); status.textContent = "Still not there. Once your clanker has pushed it, reload this page."; return; }
      try {
        const reply = await request("/api/characters/repo/sync", { method: "POST" });
        if (disposed || id !== account || !needed || !timer) return;
        if (reply.status === 200) {
          const next = read(reply.data, who.handle, !!who.source);
          const renaming = found.rename;
          settle(next);
          if (!next.needed) { BL.hud?.toast?.(renaming && next.repository?.toLowerCase().endsWith("/ooga") ? "Your Ooga repo has been renamed." : "Your Ooga now lives in your own GitHub.", "move"); return; }
          status.textContent = next.repository && next.error ? `Found your repository, but it isn't right yet. Tell your clanker: “${next.error}”` : next.rename ? RENAMING : WAITING;
        }
      } catch { /* Asked again below. */ }
      lookAgain();
    };
    async function handOver() {
      const who = own(), id = account, currentCard = node;
      if (!who) return;
      const login = fixture ? "your-login" : net.state.me.login;
      if (found.rename) {
        const message = renamePrompt(login, found.repositoryId), card = node;
        let copied = false;
        try { await navigator.clipboard.writeText(message); copied = true; } catch { /* Select the text below. */ }
        if (disposed || account !== id || card !== node) return;
        text.hidden = copied; text.value = copied ? "" : message;
        if (!copied) text.select();
        ask.textContent = copied ? "Copied. Copy again" : "Try copying again";
        status.textContent = copied ? RENAMING : "Copy the message above and paste it to your clanker.";
        remember(id, true);
        looks = LOOKS; lookAgain();
        return;
      }
      const message = promptOf(who.handle, login, found);
      // Copied before anything is waited on, while the press still allows it.
      let copied = false;
      const copying = Promise.resolve().then(() => navigator.clipboard.writeText(message)).then(() => { copied = true; }, () => {});
      ask.disabled = true; status.textContent = "Getting your Ooga ready…";
      let baked = "";
      try { await copying; baked = fixture ? "{}" : await bakeOwn(who.handle); } catch { /* Said below. */ }
      if (disposed || id !== account || currentCard !== node) return;
      ask.disabled = false;
      if (!baked) { status.textContent = found.install ? "Your Ooga's file could not be made here. Use the steps below instead." : "Your Ooga's file could not be made here. Reload and try again."; return; }
      const link = document.createElement("a"), url = URL.createObjectURL(new Blob([baked], { type: "application/json" }));
      link.href = url; link.download = fileOf(who.handle); link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      text.hidden = copied; text.value = copied ? "" : message;
      if (!copied) text.select();
      ask.textContent = copied ? "Copied. Copy again" : "Try copying again";
      status.textContent = copied ? WAITING : "Copy the message above and paste it to your clanker.";
      if (fixture) return;
      remember(id, true);
      looks = LOOKS; lookAgain();
    }
    async function move() {
      const who = own(), id = account;
      if (!who || fixture) return;
      // The page's own looking would spend the Worker's allowance for this press.
      const looking = !!timer;
      stopLooking();
      go.disabled = true; status.textContent = "Looking for your repository…";
      let words = "GitHub could not be reached. Try again in a moment.";
      try {
        let reply = await request("/api/characters/repo/sync", { method: "POST" });
        // Checked moments ago: what that check found is as good.
        const recent = reply.status === 429;
        if (recent) reply = await request("/api/characters/repo");
        if (disposed || id !== account || !node) return;
        if (recent && (reply.status !== 200 || blocked(read(reply.data, who.handle, !!who.source), net.state.me.login))) words = "Checked a moment ago. Try again in 15 seconds.";
        else if (reply.status === 200) {
          const next = read(reply.data, who.handle, !!who.source);
          words = next.needed ? blocked(next, net.state.me.login) : "";
          if (found.rename || next.rename) {
            words = next.rename ? "Still seeing ooga-characters. Try again in a moment." : "";
          } else if (!words && next.needed) { status.textContent = "Found it. Opening the studio…"; location.assign(`/?scene=studio&character=${encodeURIComponent(who.handle)}`); return; }
          settle(next);
        }
      } catch { /* `words` says so. */ }
      if (node) { status.textContent = words; if (go) go.disabled = false; if (looking) { looks = LOOKS; lookAgain(); } }
    }
    const onNet = () => {
      const me = net.state.me, id = me ? me.id : 0;
      if (id === account || fixture) return;
      account = id; asked++;
      if (needed) { needed = false; node = null; stopLooking(); onChange(); }
      // Repository-only players can rename without a source file in the island.
      if (id && net.state.characterRepos && own()) look();
      else if (id && !net.state.characterRepos) account = 0;
    };
    const offNet = net.subscribe(onNet);
    const offLive = BL.characterLive?.subscribe((handle) => { if (account && own()?.handle.toLowerCase() === handle.toLowerCase()) look(); });
    if (fixture) settle({ needed: true, install: "https://github.com/apps/obl-characters/installations/new", repository: "", error: "" });
    else onNet();
    return { get needed() { return needed; }, get rename() { return !!found?.rename; }, get node() { return node; },
      dispose: () => { disposed = true; stopLooking(); offNet(); offLive?.(); } };
  };
  BL.characterMove = { create, read, blocked, promptOf, renamePrompt, bakeOwn };
})();
