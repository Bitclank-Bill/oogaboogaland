(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  // The controller screen (`#pad-settings`): a diagram of the player's own controller that lights as it is pressed and
  // shows each stick against its dead zone, one tab per context with every action's buttons, remap by pressing, a
  // conflict question with Swap focused, Undo, the feel settings and, for a controller the browser doesn't know, a
  // guided setup that learns it. Opened from the controls panel, View in any menu, View and Menu together anywhere,
  // and on its own for an unknown controller. It works the gamepad's own tables (`bind`, `setFeel`, `learn`), which
  // save themselves; a frame loop runs only while the dialog is open.
  const G = BL.gamepad, B = G.BUTTON, P = G.PLACE;
  const S = 0, E = 1, W = 2, N = 3, LB = 4, RB = 5, LT = 6, RT = 7, VIEW = 8, MENU = 9, LS = 10, RS = 11, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15, HOME = 16, PAD = 17;
  // Front views in the same coordinate system as the live stick and button overlays.
  const SHELLS = {
    xbox: "M100 56 Q225 70 350 56 C398 56 426 136 434 230 Q439 275 407 274 C387 274 374 237 349 210 Q225 193 101 210 C76 237 63 274 43 274 Q11 275 16 230 C24 136 52 56 100 56 Z",
    playstation: "M92 54 Q225 43 358 54 C406 57 434 151 434 248 Q433 281 412 278 C384 273 362 218 336 188 Q297 223 261 203 L189 203 Q153 223 114 188 C88 218 66 273 38 278 Q17 281 16 248 C16 151 44 57 92 54 Z",
    nintendo: "M103 52 Q225 55 347 52 Q401 51 416 121 L432 219 Q438 260 410 268 Q386 278 362 241 L336 203 Q225 193 114 203 L88 241 Q64 278 40 268 Q12 260 18 219 L34 121 Q49 51 103 52 Z",
    stadia: "M93 55 Q225 57 357 55 C406 56 423 118 432 214 C439 287 384 295 361 245 L339 200 Q225 218 111 200 L89 245 C66 295 11 287 18 214 C27 118 44 56 93 55 Z",
    generic: "M100 56 H350 Q398 56 410 104 L430 218 Q438 262 394 262 L341 208 H109 L56 262 Q12 262 20 218 L40 104 Q52 56 100 56 Z"
  };
  const COLORS = { xbox: ["g-xa", "g-xb", "g-xx", "g-xy"], playstation: ["g-pcross", "g-pcircle", "g-psquare", "g-ptri"] };
  const CONTEXT_IDS = Object.keys(G.CONTEXTS);
  const STEPS = [[S, "the bottom face button"], [E, "the right face button"], [W, "the left face button"], [N, "the top face button"],
    [LB, "the left bumper"], [RB, "the right bumper"], [LT, "the left trigger"], [RT, "the right trigger"],
    [VIEW, "the small left middle button"], [MENU, "the small right middle button"], [LS, "the left stick: click it in"], [RS, "the right stick: click it in"],
    [UP, "d-pad up"], [DOWN, "d-pad down"], [LEFT, "d-pad left"], [RIGHT, "d-pad right"],
    [-1, "the left stick: push it right"], [-2, "the left stick: push it down"], [-3, "the right stick: push it right"], [-4, "the right stick: push it down"]];
  const NS = "http://www.w3.org/2000/svg";
  const create = ({ ready, current, hold }) => {
    const $ = (id) => document.getElementById(id);
    const dialog = $("pad-settings"), svg = $("pad-diagram"), tabs = $("pad-tabs"), list = $("pad-list"), hintEl = $("pad-hint");
    const actions = $("pad-actions"), tune = $("pad-tune"), assign = $("pad-assign"), adjust = $("pad-adjust");
    const reset = $("pad-reset"), pages = assign.parentElement;
    const toastEl = $("pad-toast"), toastText = $("pad-toast-text"), undoButton = $("pad-toast-undo");
    let tab = "foot", capture = null, setup = null, raf = 0, owner = null, undo = null, toastTimer = 0;
    const nodes = {};
    let sticks = [];
    const family = () => G.family;
    const name = i => G.glyph(i);
    const stickSide = e => G.feel.swap ? 1 - e.stick : e.stick;
    const stickLabel = side => side ? "Right stick" : "Left stick";
    const def = () => G.CONTEXTS[tab];
    const glyph = (i) => {
      const el = document.createElement("span");
      const colors = COLORS[family()];
      el.className = "pad-glyph" + (i < 4 && family() !== "generic" ? " round" : "") + (colors && i < 4 ? " " + colors[i] : "");
      el.textContent = (i === LS || i === RS ? "Press " : "") + name(i);
      return el;
    };
    const stickGlyph = (side) => {
      const el = document.createElement("span");
      el.className = "pad-glyph";
      el.textContent = stickLabel(side);
      return el;
    };
    const mk = (tag, attrs, parent) => {
      const n = document.createElementNS(NS, tag);
      for (const k in attrs) n.setAttribute(k, attrs[k]);
      (parent || svg).appendChild(n);
      return n;
    };
    // Keep the physical places fixed when swapping the sticks' jobs. Only the dots and action labels change.
    const draw = () => {
      svg.replaceChildren();
      for (const k in nodes) delete nodes[k];
      shown = -1;
      const layout = family(), ps = layout === "playstation", stadia = layout === "stadia", xbox = layout === "xbox";
      const symmetric = ps || stadia;
      svg.setAttribute("aria-label", `${G.FAMILIES[layout]} controller layout. ${symmetric ? "Both sticks below the D-pad and face buttons." : "Left stick above the D-pad, right stick below the face buttons."}`);
      const defs = mk("defs", {});
      const gradient = mk("linearGradient", { id: "pad-shell", x2: 0, y2: "100%" }, defs);
      const tones = symmetric ? ["#fff", "#dadde4", "#90969e"] : xbox ? ["#51565b", "#303438", "#171a1e"] : ["#50555c", "#292b32", "#111318"];
      tones.forEach((color, i) => mk("stop", { offset: i / 2, "stop-color": color }, gradient));
      const ctl = (i, x, y, w, h, label = name(i)) => {
        const g = mk("g", { class: "ctl", "data-i": i });
        mk("title", {}, g).textContent = i === LS || i === RS ? stickLabel(i === RS) : name(i);
        if (h) mk("rect", { class: "cap", x: x - w / 2, y: y - h / 2, width: w, height: h, rx: Math.min(8, h / 2) }, g);
        else mk("circle", { class: "cap", cx: x, cy: y, r: w }, g);
        if (label) {
          const t = mk("text", { x, y }, g);
          t.textContent = label;
          if (label.length > 2) t.classList.add("small");
          if (COLORS[layout] && i < 4) t.classList.add(COLORS[layout][i]);
        }
        nodes[i] = g;
        return g;
      };
      for (const x of [96, 354]) {
        ctl(x === 96 ? LT : RT, x, 16, 59, 24);
        ctl(x === 96 ? LB : RB, x, 44, 83, 24);
      }
      mk("path", { class: "body", d: SHELLS[layout] });
      if (ps) {
        mk("path", { fill: "#191d26", d: "M152 52 H298 L310 115 Q312 148 370 163 L415 268 Q364 185 333 197 Q297 223 261 203 H189 Q153 223 117 197 Q86 185 35 268 L80 163 Q138 148 140 115Z" });
        mk("path", { stroke: "#699aff", "stroke-width": 3, fill: "none", d: "M150 62 L160 113 M300 62 L290 113" });
        ctl(PAD, 225, 85, 126, 58);
        ctl(VIEW, 136, 74, 14, 24, "⁝"); ctl(MENU, 314, 74, 14, 24, "≡");
        ctl(HOME, 225, 158, 14);
        mk("rect", { x: 214, y: 181, width: 22, height: 5, rx: 2, fill: "#666b72" });
      } else if (layout === "nintendo") {
        mk("path", { fill: "#121318", d: "M34 132 Q79 170 112 202 L87 240 Q65 275 41 266 Q14 259 20 219Z M416 132 Q371 170 338 202 L363 240 Q385 275 409 266 Q436 259 430 219Z" });
        ctl(VIEW, 158, 86, 16); ctl(MENU, 292, 86, 16);
        ctl(PAD, 193, 117, 25, 25, "▣"); ctl(HOME, 257, 117, 14, 0, "⌂");
      } else if (stadia) {
        ctl(VIEW, 165, 89, 15, 0, "•••"); ctl(MENU, 285, 89, 15, 0, "≡");
        ctl(PAD, 193, 120, 13, 0, "●");
        mk("rect", { x: 246, y: 109, width: 22, height: 22, rx: 6, fill: "#585c61" });
        mk("circle", { cx: 257, cy: 120, r: 6, fill: "#fff" });
        ctl(HOME, 225, 160, 21);
      } else {
        ctl(HOME, 225, 87, 18);
        ctl(VIEW, 186, 117, 54, 23); ctl(MENU, 264, 117, 54, 23);
        if (xbox) ctl(PAD, 225, 150, 44, 20);
      }
      const dp = symmetric ? [92, 115] : [156, 176], ls = symmetric ? [156, 176] : [92, 115], rs = [294, 176];
      if (xbox) mk("path", { fill: "#16191d", stroke: "#64696b", d: "M141 140 H171 L192 161 V191 L171 212 H141 L120 191 V161Z" });
      if (!ps) mk("rect", { x: dp[0] - 11, y: dp[1] - 11, width: 22, height: 22, fill: "#222528" });
      ctl(UP, dp[0], dp[1] - 22, 21, 22); ctl(DOWN, dp[0], dp[1] + 22, 21, 22);
      ctl(LEFT, dp[0] - 22, dp[1], 22, 21); ctl(RIGHT, dp[0] + 22, dp[1], 22, 21);
      for (const [i, x, y] of [[N, 358, 83], [E, 390, 115], [W, 326, 115], [S, 358, 147]]) {
        ctl(i, x, y, 17, 0, layout === "generic" ? name(i)[0] : name(i));
      }
      sticks = [ls, rs].map(([x, y], side) => {
        mk("circle", { cx: x, cy: y, r: 32, fill: "#111317", stroke: stadia ? "#ff7744" : "#63686c", "stroke-width": 3 });
        const g = ctl(side ? RS : LS, x, y, 25, 0, "");
        const dead = mk("circle", { class: "dead", cx: x, cy: y, r: 0 }, g);
        const dot = mk("circle", { class: "stickdot", cx: x, cy: y, r: 5 }, g);
        mk("text", { x, y: y - 14, class: "small" }, g).textContent = name(side ? RS : LS);
        return { x, y, dead, dot };
      });
      paintDead();
      paintUse();
    };
    const paintDead = () => { for (const s of sticks) s.dead.setAttribute("r", (19 * G.feel.dead).toFixed(1)); };
    // Dash the caps that do nothing in this tab, so free buttons are easy to spot.
    const paintUse = () => {
      const used = new Set([LS, RS]);
      for (const e of def().entries) if (e.stick === undefined) for (const n of G.bindings(e.id, tab)) used.add(P.indexOf(n));
      for (const i in nodes) nodes[i].classList.toggle("unused", !used.has(+i) && !(G.BUTTON[P[i]] & G.RESERVED));
    };
    const hint = (text) => { hintEl.textContent = text; };
    const idle = () => hint(capture ? "Press a button or choose one on the diagram." : setup ? "" : !tune.hidden ?
      "Move each stick to check its range. The dotted ring shows the dead zone." :
      `${def().label} · Choose a button to see its actions. Dashed buttons are free.`);
    const usersOf = (i) => def().entries.filter(e => e.stick === undefined ? G.bindings(e.id, tab).includes(P[i]) : (i === LS || i === RS) && stickSide(e) === (i === RS ? 1 : 0));
    const hintFor = (i) => {
      for (const n of Object.values(nodes)) n.classList.remove("sel");
      for (const r of list.querySelectorAll(".pad-row.lit")) r.classList.remove("lit");
      if (nodes[i]) nodes[i].classList.add("sel");
      if (G.BUTTON[P[i]] & G.RESERVED) { hint(`${name(i)} is kept for your ${i === HOME ? "system" : "controller"}.`); return; }
      const users = usersOf(i);
      for (const e of users) { const row = list.querySelector(`.pad-row[data-action="${e.id}"]`); if (row) row.classList.add("lit"); }
      if (!actions.hidden) list.querySelector(".lit")?.scrollIntoView({ block: "nearest" });
      const what = i === LS || i === RS ? stickLabel(i === RS) : name(i);
      const role = e => e.stick === undefined && (i === LS || i === RS) ? "Press to " + e.label : e.label;
      hint(users.length ? `${def().label} · ${what} · ${users.map(role).join(" · ")}` : `${what} is free. Choose Change next to an action to assign it.`);
    };
    // ---- Tabs and rows ----
    for (const id of CONTEXT_IDS) {
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("role", "tab");
      b.textContent = G.CONTEXTS[id].label;
      b.dataset.tab = id;
      b.id = "pad-tab-" + id;
      b.setAttribute("aria-controls", "pad-list");
      b.addEventListener("click", () => {
        endCapture(); tab = id; render(); list.scrollTop = 0; idle();
      });
      tabs.appendChild(b);
    }
    tabs.addEventListener("keydown", e => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      const count = CONTEXT_IDS.length;
      const next = tabs.children[(CONTEXT_IDS.indexOf(tab) + (e.key === "ArrowLeft" ? -1 : 1) + count) % count];
      next.click(); next.focus();
    });
    const showPage = tuning => {
      endCapture();
      assign.setAttribute("aria-pressed", String(!tuning)); adjust.setAttribute("aria-pressed", String(tuning));
      tune.hidden = !tuning; actions.hidden = tuning; reset.hidden = tuning;
      idle();
    };
    assign.addEventListener("click", () => showPage(false));
    adjust.addEventListener("click", () => showPage(true));
    const highlight = (row, entry) => {
      if (capture || setup) return;
      const names = entry.stick === undefined ? G.bindings(entry.id, tab) : [stickSide(entry) ? "rs" : "ls"];
      for (const i in nodes) nodes[i].classList.toggle("sel", names.includes(P[i]));
      for (const r of list.children) r.classList.toggle("lit", r === row);
      const label = entry.stick === undefined ? names.map(n => G.glyph(n)).join(" / ") || "Unassigned" : stickLabel(stickSide(entry));
      hint(`${entry.label} · ${label}`);
    };
    const render = () => {
      const top = list.scrollTop;
      list.setAttribute("aria-labelledby", "pad-tab-" + tab);
      reset.textContent = `Reset · ${def().label}`;
      const shortcut = family() === "nintendo" ? "− and +" : `${name(VIEW)} + ${name(MENU)}`;
      $("pad-saved").textContent = `${shortcut} opens settings · Saved in this browser`;
      for (const i in nodes) nodes[i].classList.remove("sel");
      for (const b of tabs.children) {
        b.setAttribute("aria-selected", String(b.dataset.tab === tab));
        b.tabIndex = b.dataset.tab === tab ? 0 : -1;
      }
      list.replaceChildren();
      const d = def();
      if (d.note) { const p = document.createElement("p"); p.className = "pad-note"; p.textContent = d.note; list.appendChild(p); }
      for (const e of d.entries) {
        const row = document.createElement("div"), nm = document.createElement("div"), gl = document.createElement("div"), ch = document.createElement("button");
        row.className = "pad-row";
        row.dataset.action = e.id;
        nm.className = "pad-name";
        nm.textContent = e.label;
        if (e.note && !(e.id === "move" && (tab === "foot" || tab === "poker")) && !e.fixed) {
          const s = document.createElement("small"); s.textContent = e.note; nm.appendChild(s);
        }
        row.addEventListener("pointerenter", () => highlight(row, e));
        row.addEventListener("focusin", () => highlight(row, e));
        row.addEventListener("click", event => { if (!event.target.closest("button")) highlight(row, e); });
        gl.className = "pad-glyphs";
        if (e.stick !== undefined) gl.appendChild(stickGlyph(stickSide(e)));
        else for (const n of G.bindings(e.id, tab)) gl.appendChild(glyph(P.indexOf(n)));
        if (!gl.childElementCount) { const none = document.createElement("span"); none.className = "pad-none"; none.textContent = "None"; gl.appendChild(none); }
        ch.type = "button";
        ch.className = "pad-change";
        ch.textContent = e.fixed ? "Fixed" : e.stick !== undefined ? "Swap" : "Change";
        ch.disabled = !!e.fixed || !!capture;
        ch.setAttribute("aria-label", `${ch.textContent} ${e.label}`);
        ch.addEventListener("click", () => (e.stick !== undefined ? swapSticks(e.id) : startCapture(e.id)));
        row.append(nm, gl, ch);
        if (capture && capture.id === e.id) {
          row.classList.add("capture");
          const p = document.createElement("div");
          p.className = "pad-prompt";
          if (capture.conflict) {
            const other = d.entries.find(x => x.id === capture.conflict.with);
            p.append(`${name(capture.conflict.i)} already does ${other.label}. `);
            const swap = document.createElement("button"), keep = document.createElement("button");
            swap.type = keep.type = "button";
            swap.textContent = "Swap them";
            keep.textContent = "Keep it as it was";
            keep.className = "plain";
            swap.addEventListener("click", () => commit(capture.conflict.i, true));
            keep.addEventListener("click", endCapture);
            p.append(swap, keep);
          } else {
            const message = document.createElement("span"), cancel = document.createElement("button");
            message.id = "pad-capture-prompt"; message.textContent = promptText(e);
            cancel.type = "button"; cancel.textContent = "Cancel";
            cancel.addEventListener("click", endCapture);
            p.append(message, cancel);
          }
          row.appendChild(p);
        }
        list.appendChild(row);
      }
      list.scrollTop = top;
      if (capture) {
        const row = list.querySelector(".capture");
        row.querySelector(".pad-prompt button").focus({ preventScroll: true });
        row.scrollIntoView({ block: "nearest" });
      }
      for (const b of dialog.querySelectorAll("[data-family]")) {
        b.setAttribute("aria-pressed", String((b.dataset.family || null) === G.familyOverride));
        if (!b.dataset.family) b.title = G.state.connected ? `Detected ${G.FAMILIES[G.detectedFamily]}` : "Use the connected controller";
      }
      paintUse();
      device();
    };
    const promptText = (e) => `Press the button you want for ${e.label} · ${name(MENU)} or Escape to cancel · ${Math.max(0, Math.ceil((capture.until - performance.now()) / 1000))}`;
    const device = () => {
      const id = G.state.id, unknown = G.state.unknown;
      $("pad-device-dot").classList.toggle("live", G.state.connected);
      $("pad-device-name").textContent = G.state.connected ? G.nameOf(id) : unknown ? G.nameOf(unknown) : "No controller yet";
      const status = G.state.connected ? "Connected" : unknown ? "Setup needed" : "Press a button to connect";
      const auto = G.state.connected && G.familyOverride ? ` · Detected ${G.FAMILIES[G.detectedFamily]}` : "";
      $("pad-device-sub").textContent = `${status}${auto} · ${G.FAMILIES[family()]} layout`;
      const pad = G.raw();
      $("pad-setup-open").hidden = !!setup || !pad || pad.mapping === "standard";
      $("pad-setup-open").textContent = pad && G.profileOf(pad.id) ? "Set up this controller again" : "Set up this controller";
    };
    // ---- Remap ----
    const toast = (text, before) => {
      toastText.textContent = text;
      toastEl.hidden = false;
      undo = before;
      undoButton.hidden = !before;
      window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => { toastEl.hidden = true; undo = null; }, 5000);
    };
    undoButton.addEventListener("click", () => {
      endCapture();
      if (undo) G.restore(undo);
      undo = null;
      toastEl.hidden = true;
      syncFeel();
      render();
    });
    const startCapture = (id) => {
      endSetup();
      capture = { id, armed: false, seconds: -1, until: performance.now() + 6000, conflict: null };
      G.listen(onRaw);
      render();
      idle();
    };
    const endCapture = () => {
      if (!capture) return;
      const id = capture.id;
      capture = null;
      G.listen(null);
      render();
      list.querySelector(`[data-action="${id}"] .pad-change`).focus({ preventScroll: true });
      idle();
    };
    // A press while waiting: the same button again changes nothing; a button another action uses asks first.
    const offer = (i) => {
      const e = def().entries.find(x => x.id === capture.id), now = G.bindings(e.id, tab);
      if (G.BUTTON[P[i]] & G.RESERVED) { hint(`${name(i)} belongs to your ${i === HOME ? "system" : "controller"}, so the game leaves it alone.`); return; }
      if (i === MENU) { endCapture(); hint("Nothing changed."); return; }
      if (now.length === 1 && now[0] === P[i]) { endCapture(); return; }
      const other = def().entries.find(x => x.id !== e.id && x.stick === undefined && G.bindings(x.id, tab).includes(P[i]));
      if (other && other.fixed) { hint(`${name(i)} is fixed to ${other.label}.`); return; }
      if (other) { capture.conflict = { i, with: other.id }; G.listen(null); render(); return; }
      commit(i, false);
    };
    const commit = (i, swap) => {
      const before = G.snapshot(), e = def().entries.find(x => x.id === capture.id), was = G.bindings(e.id, tab);
      if (swap) {
        const other = capture.conflict.with, theirs = G.bindings(other, tab).filter(n => n !== P[i]);
        G.bind(other, was.length ? [...new Set([...theirs, was[0]])] : theirs, tab);
      }
      G.bind(e.id, [P[i]], tab);
      capture = null;
      G.listen(null);
      render();
      list.querySelector(`[data-action="${e.id}"] .pad-change`).focus({ preventScroll: true });
      idle();
      toast(`${def().label} · ${e.label} now uses ${name(i)}.`, before);
    };
    const swapSticks = id => {
      const before = G.snapshot();
      G.setFeel("swap", !G.feel.swap);
      syncFeel();
      render();
      list.querySelector(`[data-action="${id}"] .pad-change`).focus({ preventScroll: true });
      toast(G.feel.swap ? "Stick assignments swapped across games." : "Original stick assignments restored.", before);
    };
    // Raw presses from the gamepad while waiting for one.
    const onRaw = (mask) => {
      if (setup) return;
      if (!capture || capture.conflict || !capture.armed) { if (capture && mask & B.menu) endCapture(); return; }
      let i = 0;
      while (!(mask & 1 << i)) i++;
      offer(i);
    };
    svg.addEventListener("click", (e) => {
      const g = e.target.closest(".ctl");
      if (!g || setup) return;
      const i = +g.dataset.i;
      if (capture) { if (!capture.conflict) offer(i); return; }
      hintFor(i);
    });
    // ---- Feel ----
    const fields = {
      dead: [$("pad-dead"), (v) => `${Math.round(v * 100)}%`, 100],
      look: [$("pad-look"), (v) => `${v.toFixed(2)}×`, 100]
    };
    for (const k in fields) {
      const [input, fmt, scale] = fields[k];
      input.addEventListener("input", () => { G.setFeel(k, Number(input.value) / scale); $(`${input.id}-out`).textContent = fmt(G.feel[k]); if (k === "dead") paintDead(); });
    }
    const rumbleInput = $("pad-rumble");
    rumbleInput.addEventListener("input", () => { G.setStrength(Number(rumbleInput.value) / 100); $("pad-rumble-out").textContent = G.strength ? `${Math.round(G.strength * 100)}%` : "Off"; });
    for (const b of dialog.querySelectorAll("[data-feel]")) b.addEventListener("click", () => { G.setFeel(b.dataset.feel, b.dataset.value === "true"); syncFeel(); });
    for (const k of ["invertX", "invertY", "swap"]) $(`pad-${k}`).addEventListener("change", (e) => { G.setFeel(k, e.target.checked); if (k === "swap") render(); });
    const syncFeel = () => {
      for (const k in fields) { const [input, fmt, scale] = fields[k]; input.value = String(Math.round(G.feel[k] * scale)); $(`${input.id}-out`).textContent = fmt(G.feel[k]); }
      rumbleInput.value = String(Math.round(G.strength * 100));
      $("pad-rumble-out").textContent = G.strength ? `${Math.round(G.strength * 100)}%` : "Off";
      for (const b of dialog.querySelectorAll("[data-feel]")) b.setAttribute("aria-pressed", String(G.feel[b.dataset.feel] === (b.dataset.value === "true")));
      for (const k of ["invertX", "invertY", "swap"]) $(`pad-${k}`).checked = G.feel[k];
      paintDead();
    };
    $("pad-rumble-test").addEventListener("click", () => {
      if (!G.strength) { toast("Vibration is off.", null); return; }
      if (!G.rumble(0.7, 0.7, 260)) toast("This controller or browser doesn't vibrate.", null);
    });
    // Undo and an in-progress swap belong to the layout that started them.
    const changeLayout = () => {
      endCapture();
      undo = null; toastEl.hidden = true;
      draw(); render(); showStep();
    };
    for (const b of dialog.querySelectorAll("[data-family]")) b.addEventListener("click", () => {
      G.setFamily(b.dataset.family || null); changeLayout();
    });
    reset.addEventListener("click", () => {
      endCapture();
      const before = G.snapshot();
      G.resetBindings(tab);
      render();
      toast(`${def().label} is back to the defaults.`, before);
    });
    $("pad-done").addEventListener("click", () => close());
    $("pad-close").addEventListener("click", () => close());
    // ---- Guided setup for a controller the browser doesn't know ----
    const showStep = () => {
      for (const n of Object.values(nodes)) n.classList.remove("target");
      $("pad-setup").hidden = !setup;
      pages.hidden = !!setup;
      reset.hidden = actions.hidden = !!setup || !tune.hidden;
      device();
      if (!setup) { idle(); return; }
      if (setup.step >= STEPS.length) { finishSetup(); return; }
      const [i, what] = STEPS[setup.step];
      $("pad-setup-step").textContent = `Step ${setup.step + 1} of ${STEPS.length} · ${what}`;
      $("pad-setup-bar").style.width = `${100 * setup.step / STEPS.length}%`;
      const at = i >= 0 ? i : i > -3 ? LS : RS;
      if (nodes[at]) nodes[at].classList.add("target");
    };
    const startSetup = () => {
      const pad = G.raw();
      if (!pad) return;
      showPage(false);
      setup = { id: pad.id, step: 0, map: new Array(18).fill(null), axes: [null, null, null, null], base: null, wait: true };
      G.listen(() => {});
      showStep();
      $("pad-setup-skip").focus();
    };
    const endSetup = () => { if (!setup) return; setup = null; G.listen(null); showStep(); };
    const finishSetup = () => {
      const learned = setup.map.filter(Boolean).length + setup.axes.filter(Boolean).length;
      G.learn(setup.id, { map: setup.map, axes: setup.axes });
      setup = null;
      G.listen(null);
      showStep();
      render();
      toast(`Controller set up: ${learned} of ${STEPS.length} inputs learned.`, null);
    };
    const answer = (found) => {
      const [i] = STEPS[setup.step];
      if (i >= 0) setup.map[i] = found;
      else setup.axes[-i - 1] = { i: found.i, v: found.v };
      setup.step++;
      setup.wait = true;
      showStep();
    };
    // A snapshot at rest, then the first input that moves well away from it answers the step. Triggers resting at -1
    // and a d-pad reported as one hat axis (resting outside -1..1, stepping through eight values) both count as moved.
    // After an answer nothing is heard until every input is back at rest, so the trip back never answers the next one.
    const learnTick = () => {
      const pad = G.raw();
      if (!pad || pad.id !== setup.id) return;
      const b = pad.buttons, a = pad.axes;
      let calm = true;
      for (let k = 0; k < b.length; k++) if (b[k].value > 0.2) calm = false;
      if (!setup.base) { if (calm) setup.base = Array.from(a); return; }
      const base = setup.base;
      for (let k = 0; k < a.length; k++) if (Math.abs(a[k] - base[k]) > 0.25) calm = false;
      if (setup.wait) { if (calm) setup.wait = false; return; }
      const [i] = STEPS[setup.step];
      if (i >= 0) for (let k = 0; k < b.length; k++) if (b[k].value > 0.5) { answer({ k: "b", i: k }); return; }
      for (let k = 0; k < a.length; k++) {
        const hat = Math.abs(base[k]) > 1.05, d = a[k] - base[k];
        if (Math.abs(d) <= (hat ? 0.1 : 0.6)) continue;
        if (i < 0) { if (!hat) answer({ i: k, v: Math.sign(d) }); }
        else answer(hat ? { k: "h", i: k, at: a[k] } : { k: "a", i: k, v: Math.sign(d), rest: base[k] });
        return;
      }
    };
    $("pad-setup-open").addEventListener("click", startSetup);
    $("pad-setup-skip").addEventListener("click", () => { if (setup) { setup.step++; setup.wait = true; showStep(); } });
    $("pad-setup-cancel").addEventListener("click", endSetup);
    // ---- The live picture ----
    let shown = -1;
    const tick = () => {
      raf = window.requestAnimationFrame(tick);
      const st = G.state;
      if (setup) { learnTick(); return; }
      if (st.physical !== shown) {
        const fresh = st.physical & ~shown;
        shown = st.physical;
        for (const i in nodes) nodes[i].classList.toggle("on", !!(st.physical & 1 << i));
        if (fresh && !capture) for (let i = 0; i < 18; i++) if (fresh & 1 << i && i !== S && i !== E && i < UP) { hintFor(i); break; }
      }
      for (let s = 0; s < 2; s++) {
        const x = s ? st.rawRx : st.rawLx, y = s ? st.rawRy : st.rawLy, m = Math.hypot(x, y), stick = sticks[G.feel.swap ? 1 - s : s];
        stick.dot.setAttribute("cx", (stick.x + x * 19).toFixed(1));
        stick.dot.setAttribute("cy", (stick.y + y * 19).toFixed(1));
        stick.dot.classList.toggle("rest", m <= G.feel.dead);
      }
      if (capture && !capture.conflict) {
        if (!capture.armed && !st.physical) capture.armed = true;
        if (performance.now() > capture.until) { endCapture(); hint("Nothing pressed, so nothing changed."); return; }
        const seconds = Math.ceil((capture.until - performance.now()) / 1000);
        if (seconds !== capture.seconds) {
          capture.seconds = seconds;
          $("pad-capture-prompt").textContent = promptText(def().entries.find(x => x.id === capture.id));
        }
      }
    };
    // Escape cancels a wait or the setup before it closes the screen.
    dialog.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || !capture && !setup) return;
      e.preventDefault();
      e.stopPropagation();
      if (setup) endSetup(); else endCapture();
    });
    dialog.addEventListener("cancel", (e) => {
      e.preventDefault();
      if (capture || setup) { if (setup) endSetup(); else endCapture(); return; }
      close();
    });
    dialog.addEventListener("close", () => { if (!dialog.open) finish(); });
    const offDevice = G.subscribe((what) => {
      if (!dialog.open) return;
      if (what === "device" || what === "unknown" || what === "disconnected") changeLayout();
    });
    const open = (opts = {}) => {
      if (dialog.open) { if (opts.setup) startSetup(); return; }
      if (!ready()) return;
      const help = document.getElementById("controls-help");
      // Controls keeps its scene hold and scroll position beneath the settings dialog.
      if (document.querySelector("dialog:modal:not(#controls-help)")) return;
      if (!help.open) {
        owner = current();
        owner?.controlsHelpHold?.(true);
        hold(true);
      }
      if (document.pointerLockElement) document.exitPointerLock();
      tab = current().padContext || "foot";
      $("pad-done").textContent = help.open ? "Back to Controls" : "Done";
      showPage(false);
      list.scrollTop = tune.scrollTop = dialog.scrollTop = 0;
      shown = -1;
      draw();
      syncFeel();
      render();
      idle();
      dialog.showModal();
      assign.focus({ preventScroll: true });
      tabs.scrollLeft = Math.max(0, $("pad-tab-" + tab).offsetLeft - tabs.offsetLeft);
      raf = window.requestAnimationFrame(tick);
      if (opts.setup) startSetup();
    };
    const finish = () => {
      if (!raf) return;
      window.clearTimeout(toastTimer);
      window.cancelAnimationFrame(raf);
      raf = 0;
      capture = null;
      endSetup();
      G.listen(null);
      toastEl.hidden = true;
      if (owner) {
        owner.controlsHelpHold?.(false);
        owner = null;
        hold(false);
      }
      G.requireNeutral();
    };
    const close = () => { if (dialog.open) { dialog.close(); finish(); } };
    return { open, close, get isOpen() { return dialog.open; }, dispose() { close(); offDevice(); } };
  };
  BL.padSettings = { create, open: () => {}, close: () => {} };
  // The director creates the screen; until then `open` does nothing.
  BL.padSettings.install = (screen) => { BL.padSettings.open = screen.open; BL.padSettings.close = screen.close; return screen; };
})();
