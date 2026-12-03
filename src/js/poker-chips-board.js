// The chip leaderboard the banner's chips button opens in the Ember Den: the ten highest totals once each player's free
// top-ups are taken off (the Worker's /api/poker-chips), with the visitor's own chips under it. Read each time it opens.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const say = (n) => n.toLocaleString("en-US").replace("-", "−");
  const create = (hud) => {
    const dialog = document.querySelector('[data-poker="chips-board"]');
    const list = dialog.querySelector("ol"), status = dialog.querySelector('[role="status"]'), own = dialog.querySelector(".poker-chips-own");
    const cell = (tag, text) => { const n = document.createElement(tag); n.textContent = text; return n; };
    const show = (leaders) => {
      const me = BL.net.state.me?.login.toLowerCase();
      list.replaceChildren(...leaders.map((p, i) => {
        const row = document.createElement("li"), who = document.createElement("div");
        if (p.login.toLowerCase() === me) row.className = "yours";
        who.append(cell("b", p.name), cell("small", p.free ? `${say(p.free)} in free top-ups` : "No top-ups"));
        row.append(cell("span", String(i + 1)), who, cell("strong", say(p.balance)));
        if (p.balance < 0) row.lastChild.className = "below";
        return row;
      }));
      status.textContent = leaders.length ? "" : "Nobody has played yet.";
    };
    let request = null;
    const stop = () => { if (request) request.abort(); request = null; };
    const close = () => dialog.close();
    const closed = () => { stop(); document.activeElement?.blur(); };
    const pressed = (e) => { if (e.target.closest("button")) close(); };
    dialog.addEventListener("close", closed); dialog.addEventListener("click", pressed);
    hud.dismissOutside(dialog, close);
    return {
      async open(words) {
        own.textContent = words;
        if (!dialog.open) dialog.showModal();
        if (!BL.net.state.backend) { list.replaceChildren(); status.textContent = "The leaderboard can't be reached here."; return; }
        stop();
        const mine = request = new AbortController();
        if (!list.children.length) status.textContent = "Counting chips…";
        try {
          const r = await fetch("/api/poker-chips", { signal: mine.signal });
          if (!r.ok) throw new Error(String(r.status));
          const { leaders } = await r.json();
          if (request === mine) show(leaders);
        } catch { if (request === mine) { list.replaceChildren(); status.textContent = "The leaderboard can't be reached. Try again in a moment."; } }
      },
      dispose() { if (dialog.open) close(); stop(); dialog.removeEventListener("close", closed); dialog.removeEventListener("click", pressed); }
    };
  };
  BL.pokerChipsBoard = { create };
})();
