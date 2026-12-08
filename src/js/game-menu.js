// The new layout (`ui=next`, docs/hud-layout.md): the banner's title, zone line, clock, block height, controls and sound
// buttons give way to a rail of icons at the top right. In order: Sign in while signed out, the bell
// (notification-bell.js), People (the panels' drawer, sheet.js `toggle`), Map (the equipment row's own Map button,
// pressed for it) and the menu. The menu says where the visitor is and when, and holds Map, People, Controls, Sound,
// the account and the way out, each pressing the control it stands for, so every scene's own wiring is unchanged.
// `create()` once a page from the director; it does nothing unless the page runs the new layout.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const KEY = "ooga-ui";
  // The layout this page runs: `ui=next` or `ui=classic` in the address chooses and is remembered in this browser.
  const choose = (params) => {
    const asked = params.get("ui");
    try {
      if (asked === "next") localStorage.setItem(KEY, "next");
      else if (asked === "classic") localStorage.removeItem(KEY);
      return asked === "next" || asked !== "classic" && localStorage.getItem(KEY) === "next" ? "next" : "classic";
    } catch {
      return asked === "next" ? "next" : "classic";
    }
  };

  const create = () => {
    const off = { close() {}, dispose() {}, open() {}, active: false };
    if (document.body.dataset.ui !== "next") return off;
    const $ = (id) => document.getElementById(id);
    const rail = $("rail"), people = $("rail-people"), map = $("rail-map"), button = $("rail-menu");
    const panel = $("game-menu"), place = $("game-menu-place"), time = $("game-menu-time");
    const account = $("game-menu-account"), accountLabel = $("game-menu-account-label");
    const accountName = $("game-menu-account-name"), accountButton = $("game-menu-account-button");
    const leaveItem = $("game-menu-leave"), mapItem = $("game-menu-map");
    const destination = $("destination-hud"), leave = $("leave-hud"), sheetNode = $("sheet");
    const signIn = $("account-top"), bell = $("notification-bell");
    // The bell and Sign in join the rail, left of People, for as long as the page lives.
    rail.prepend(signIn, bell);
    rail.hidden = false;
    const listeners = [];
    const on = (node, type, fn, options) => { node.addEventListener(type, fn, options); listeners.push(() => node.removeEventListener(type, fn, options)); };

    // People shows whether the drawer is open; Map is there only where the place has one.
    const showRail = () => {
      const open = String(BL.sheet.opened());
      if (people.getAttribute("aria-pressed") !== open) people.setAttribute("aria-pressed", open);
      if (map.hidden !== destination.hidden) map.hidden = destination.hidden;
    };
    const watch = new MutationObserver(showRail);
    watch.observe(sheetNode, { attributes: true, attributeFilter: ["data-open", "hidden"] });
    watch.observe(destination, { attributes: true, attributeFilter: ["hidden"] });
    showRail();

    // The menu's facts, read from the banner's own text as the menu opens.
    const visibleText = (selector) => {
      for (const node of document.querySelectorAll(selector)) if (!node.hidden && node.textContent.trim()) return node.textContent.trim();
      return "";
    };
    const render = () => {
      const scene = document.body.dataset.activeScene || "";
      place.textContent = visibleText(`.brand > p[data-scene="${scene}"]`) || "Ooga Booga Land";
      // The clock is drawn in sign letters; its words are on its picture's label ("Local time 9:21 AM EST").
      const clock = ($("world-clock").querySelector("svg")?.getAttribute("aria-label") || "").replace(/^.*time /, "");
      const block = $("world-block-height").textContent.trim();
      time.textContent = [clock, /\d/.test(block) ? `Block ${block}` : ""].filter(Boolean).join(" · ");
      mapItem.hidden = destination.hidden;
      leaveItem.hidden = leave.hidden;
      if (!leave.hidden) leaveItem.textContent = leave.getAttribute("aria-label") || "Leave";
      const net = BL.net && BL.net.state, me = net && net.me;
      account.hidden = !net || !net.backend;
      accountLabel.textContent = me ? "Signed in as" : "Not signed in";
      accountName.textContent = me ? me.display : "Sign in to play your own Ooga";
      accountButton.textContent = me ? "Sign out" : "Sign in with GitHub";
      accountButton.dataset.primary = String(!me);
    };
    const offNet = BL.net ? BL.net.subscribe(() => { if (!panel.hidden) render(); }) : null;

    // Under the menu button, its right edge on the button's, inside the window.
    const fit = () => {
      const r = button.getBoundingClientRect(), width = Math.min(320, window.innerWidth - 16);
      panel.style.setProperty("--game-menu-top", `${Math.round(r.bottom + 8)}px`);
      panel.style.setProperty("--game-menu-right", `${Math.round(Math.max(8, Math.min(window.innerWidth - r.right, window.innerWidth - width - 8)))}px`);
    };
    const onOutside = (e) => { if (!panel.contains(e.target) && !button.contains(e.target)) close(); };
    const open = () => {
      if (!panel.hidden) return;
      render(); fit();
      panel.hidden = false;
      button.setAttribute("aria-expanded", "true");
      window.addEventListener("resize", fit);
      document.addEventListener("pointerdown", onOutside, true);
      panel.focus({ preventScroll: true });
    };
    const close = () => {
      if (panel.hidden) return;
      if (panel.contains(document.activeElement)) button.focus({ preventScroll: true });
      panel.hidden = true;
      button.setAttribute("aria-expanded", "false");
      window.removeEventListener("resize", fit);
      document.removeEventListener("pointerdown", onOutside, true);
    };
    // Each item presses what it stands for, once the menu is out of the way.
    const press = (id) => { const node = $(id); if (node) node.click(); };
    const items = {
      map: () => press("destination-hud"),
      people: () => BL.sheet.toggle(),
      controls: () => press("controls-help-button"),
      sound: () => press("environment-sound"),
      leave: () => press("leave-hud"),
    };
    on(button, "click", () => { button.blur(); if (panel.hidden) open(); else close(); });
    on(people, "click", () => { people.blur(); BL.sheet.toggle(); });
    on(map, "click", () => { map.blur(); press("destination-hud"); });
    on($("game-menu-close"), "click", close);
    on(accountButton, "click", () => { close(); press("account-top"); });
    on(panel, "click", (e) => {
      const item = e.target.closest("[data-menu]");
      if (!item || !items[item.dataset.menu]) return;
      close();
      items[item.dataset.menu]();
    });
    // Escape closes the menu alone; the scene never hears it.
    on(panel, "keydown", (e) => {
      if (e.key !== "Escape") return;
      e.preventDefault(); e.stopPropagation();
      close();
    });
    return {
      active: true,
      open, close,
      dispose() {
        close();
        watch.disconnect();
        if (offNet) offNet();
        for (const off of listeners) off();
        listeners.length = 0;
      },
    };
  };

  BL.gameMenu = { create, choose };
})();
