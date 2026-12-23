// One island socket, no local permission cache and no private outbox.
// The optional panel is mounted by the hub only in the bedroom preview.
(() => {
  "use strict";
  const BL = window.BL, gates = new Map();
  let state = null, panel = null, correction = null, offlineExit = null;
  const receive = msg => {
    if (msg.t === "bedroom-return") { correction = msg; return; }
    if (msg.t === "bedroom-away") {
      BL.hud?.toast?.("The owner left. Please leave the room within " + (msg.seconds === 300 ? "five minutes." : "one minute."));
      return;
    }
    if (msg.t === "bedroom-line") {
      if (state?.token && msg.token === state.token) panel?.line(msg.line);
      return;
    }
    if (state?.token !== msg.token) panel?.clear();
    offlineExit = null;
    const changed = !state || state.manual !== msg.manual || state.auto !== msg.auto || state.quiet !== msg.quiet;
    state = msg;
    gates.clear();
    for (const [key, mask, enter, pane, held] of msg.gates)
      gates.set(key, { mask, enter, pane, held, inside: msg.inside === key });
    if (changed) BL.players?.refresh();
    panel?.render();
    window.dispatchEvent(new Event("bedroom-privacy"));
  };
  const disconnect = solo => {
    if (solo) { gates.clear(); offlineExit = null; }
    else if (state) {
      offlineExit = state.inside;
      for (const [key, gate] of gates) {
        gate.mask = 0;
        gate.enter = gate.pane = gate.held = false;
        gate.inside = key === offlineExit;
      }
    }
    state = correction = null;
    panel?.clear();
    panel?.render();
    window.dispatchEvent(new Event("bedroom-privacy"));
  };
  const mount = () => {
    const root = document.createElement("details");
    root.className = "bedroom-preview";
    root.innerHTML = '<summary></summary><div class="bedroom-body"><section><h3>Access</h3></section>' +
      '<form><h3></h3><div role="log"></div><label>Message room<input maxlength="160" autocomplete="off"></label>' +
      '<button type="submit">Send</button></form></div>';
    const summary = root.querySelector("summary"), section = root.querySelector("section");
    const form = root.querySelector("form"), heading = form.querySelector("h3"), log = form.querySelector("div");
    const input = form.querySelector("input"), controls = new Map();
    for (const [op, title] of [["locked", "Lock bedroom"], ["held", "Leave door open"],
      ["pane", "Leave window open"], ["dnd", "Do Not Disturb"], ["suspend", "Suspend guests during DND"],
      ["away", "Allow guests while I’m away"]]) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = title;
      section.append(button);
      controls.set(op, button);
      button.onclick = () => {
        const own = state?.own;
        if (own) BL.net.bedroomCommand({ op, key: own.key, on: !own[op] });
      };
    }
    form.onsubmit = e => {
      e.preventDefault();
      const text = input.value.trim();
      if (state?.token && text) BL.net.bedroomCommand({ op: "say", token: state.token, text });
      input.value = "";
    };
    for (const type of ["pointerdown", "mousedown", "touchstart", "keydown", "keyup", "wheel"])
      root.addEventListener(type, e => {
        e.stopPropagation();
        if (e.key === "Escape") { root.open = false; summary.focus(); }
      });
    const render = () => {
      const own = !BL.bedroomAccess?.privacy && state?.own, chat = !!state?.token;
      root.hidden = !own && !chat;
      if (root.hidden) root.open = false;
      summary.textContent = own ? "My bedroom" : "Room chat";
      section.hidden = !own;
      if (own) for (const [op, button] of controls) {
        button.hidden = op === "pane" && !own.window || op === "suspend" && !own.dnd;
        button.disabled = own.dnd && (op === "locked" || op === "held" || op === "pane") || op === "held" && !own.inside;
        const pressed = own.dnd && op === "locked" || !(own.dnd && op === "pane") && own[op];
        button.setAttribute("aria-pressed", String(pressed));
      }
      form.hidden = !chat;
      heading.textContent = chat ? "🔒 " + state.name + " · Room" : "";
    };
    const line = message => {
      const p = document.createElement("p"), who = document.createElement("strong");
      who.textContent = message.name || message.login;
      p.append(who, "  ", message.text);
      if (log.childElementCount >= 40) log.firstChild.remove();
      log.append(p);
      log.scrollTop = log.scrollHeight;
    };
    const clear = () => { input.value = ""; log.replaceChildren(); };
    render();
    document.body.append(root);
    const view = panel = { render, line, clear };
    return () => { if (panel === view) panel = null; root.remove(); };
  };
  BL.bedroomSession = {
    receive, disconnect, mount, gates,
    paused(id) { return state && (state.quiet || state.paused?.includes(id)); },
    get manual() { return !!state?.manual; },
    get automatic() { return !!state?.auto; },
    get quiet() { return !!state?.quiet; },
    get own() { return state?.own || null; },
    get connected() { return !!state; },
    get correction() { return correction; },
    corrected() { correction = null; },
    exited(key) {
      if (offlineExit === key) { gates.get(key).inside = false; offlineExit = null; }
    }
  };
})();
