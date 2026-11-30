// The EntropyLab hall's staff: gorillas in the clean-room suit the island's lab gorillas wear, one to a bay, each
// working its bay's equipment. A member of staff walks to a piece (cleanroom-stations.js's `items`, and the bay's
// consoles and posts), stands where that piece is worked from, turns to it, and works it: bent to a tank's hand
// wheel, a hand on a freezer's door, leaning over a microscope, typing at a console. A piece with a working part of
// its own answers as it would for a visitor, quietly (`press(true)`: the wheel turns and the level moves, the lid
// lifts, the cart rolls); a bay's own demonstration is the visitor's to run, so at its console or its machine a
// member of staff only works the controls. Nobody stands in a visitor's way: an Ooga walks through them.
//
// Each walks a lattice of its own bay's clear floor, laid once a visit (`CELL` m squares, each clear of everything
// for a body's breadth), by the shortest way round what stands in the bay, its corners cut wherever the straight line
// is clear. Nothing here allocates a frame: a walk is planned into the member's own arrays when it sets off.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const CM = BL.cleanroomModels, { BAYS } = CM.LAYOUT;
  const BODY = 0.5, CELL = 0.35, POINTS = 12, SPEAK_GAP = 7, NEAR = 10;
  // Who works where, and what each says of its bay's tool when a visitor taps it: the bay's lesson in a sentence
  // (cleanroom-lessons.js).
  const POSTS = [
    ["keys", "One seed gives many addresses. Keep what can spend apart from what is safe to share."],
    ["psbt", "Read a transaction before you sign it. The inspector never signs."],
    ["core", "This station checks a wallet file against itself. It runs no node."],
    ["bip85", "Same parent, same settings, same child. One backup covers many wallets."],
    ["vanity", "A vanity search makes no new key. It finds which passphrase gives your address."],
    ["entropy", "The lab makes nothing random for you. Bring dice, cards or coin flips."],
    ["multisig", "Two of three is the default. What this builds can watch and receive, never spend."],
    ["privacy", "One address to publish, and a fresh one on chain for every payment."]
  ];
  // How a piece is worked (the pose), how long for, and what its member of staff may say of it afterwards.
  const WORK = {
    tank: ["turn", 3.4, "Level steady."], bioreactor: ["tap", 5.5, "Thirty-seven degrees."], bottles: ["mid", 3.2, "All in date."], tubes: ["mid", 3.4, "Every tube in its place."],
    flask: ["mid", 3, "Clear."], balance: ["mid", 3.4, "Tared."], scope: ["look", 4.6, "Looks clean."], cabinet: ["mid", 4.2, "Airflow good."], freezer: ["tap", 3.4, "Minus eighty."],
    dewar: ["hold", 3.6, "Topped up."], incubator: ["tap", 3.4, "Five percent."], cart: ["push", 3.2, "Back on its marks."], drum: ["low", 2.8, "Sealed."], gases: ["tap", 3.2, "Plenty left."],
    shaker: ["mid", 5, "Shuffled."], safety: ["tap", 3, "Tested."], note: ["mid", 3.6, "Noted."], demo: ["type", 5, "Logged."]
  };
  const mix = (a, b, k) => a + (b - a) * k;
  // The pose a member of staff works in, as the Arcade's staff are posed: the chest's lean, the thighs' swing (the
  // hips sink to keep the feet down), each arm's raise from hanging and its swing out, and the head's nod and turn.
  const Z = { pitch: 0, legs: 0, lx: 0, lz: 0, rx: 0, rz: 0, hx: 0, hy: 0 };
  const posture = (kind, t) => {
    Z.pitch = 0.1; Z.legs = 0; Z.lx = Z.rx = 0.15; Z.lz = Z.rz = 0; Z.hx = 0.05; Z.hy = 0;
    switch (kind) {
      case "type": Z.pitch = 0.2; Z.lx = 1.3 + Math.sin(t * 9) * 0.08; Z.rx = 1.3 + Math.sin(t * 9 + 1.6) * 0.08; Z.lz = 0.1; Z.rz = -0.1; Z.hx = 0.3; break;
      case "mid": Z.pitch = 0.3; Z.lx = 1.35 + Math.sin(t * 5) * 0.1; Z.rx = 1.35 + Math.sin(t * 5 + 1.6) * 0.1; Z.lz = 0.1; Z.rz = -0.1; Z.hx = 0.35; break;
      case "tap": { const k = (t * 1.3) % 1; Z.pitch = 0.15; Z.rx = 1.45 + (k < 0.25 ? Math.sin(k / 0.25 * Math.PI) * 0.3 : 0); Z.lx = 0.3; Z.hx = 0.1; Z.hy = 0.2; break; }
      case "turn": Z.pitch = 0.5; Z.legs = -0.35; Z.rx = 1.0 + Math.sin(t * 5) * 0.25; Z.lx = 1.0 + Math.sin(t * 5 + Math.PI) * 0.25; Z.lz = 0.15; Z.rz = -0.15; Z.hx = 0.45; break;
      case "low": Z.pitch = 0.55; Z.legs = -0.4; Z.lx = 0.85 + Math.sin(t * 4) * 0.12; Z.rx = 0.85 + Math.sin(t * 4 + 2) * 0.12; Z.hx = 0.45; break;
      case "look": Z.pitch = 0.55; Z.legs = -0.12; Z.lx = 1.0; Z.rx = 1.05 + Math.sin(t * 2.2) * 0.06; Z.hx = 0.5; break;
      case "hold": Z.pitch = 0.25; Z.lx = Z.rx = 1.25 + Math.sin(t * 3) * 0.1; Z.lz = 0.12; Z.rz = -0.12; Z.hx = 0.35; break;
      case "push": Z.pitch = 0.35; Z.legs = -0.15; Z.lx = Z.rx = 1.2 + Math.sin(t * 2.6) * 0.12; Z.lz = 0.1; Z.rz = -0.1; Z.hx = 0.2; break;
    }
  };

  /** A visit's staff: `list` (each `{ agent, bay, phase, done }`), `update(dt, ear)`, `poke(i)`, `liveGeometry(set)`, `dispose()`. */
  const create = ({ root, stations, input, targets, lessons, fx }) => {
    const list = [];
    let quiet = 2;
    const hire = (id, line) => {
      const bay = BAYS.find((b) => b.id === id);
      if (!bay || !stations.furnished.includes(id)) return;
      // The bay's lattice: which squares are clear floor, and which of those can be walked to from before its console.
      const cols = Math.ceil(2 * bay.hw / CELL), rows = Math.ceil(2 * bay.hd / CELL), n = cols * rows, x0 = bay.x - bay.hw + CELL / 2, z0 = bay.z - bay.hd + CELL / 2;
      const G = { cols, rows, x0, z0, free: new Uint8Array(n), prev: new Int16Array(n), queue: new Int16Array(n), mark: new Uint16Array(n), stamp: 0 };
      const cx = (c) => x0 + (c % cols) * CELL, cz = (c) => z0 + Math.floor(c / cols) * CELL;
      for (let c = 0; c < n; c++) G.free[c] = stations.clear(cx(c), cz(c), BODY) ? 1 : 0;
      const cellAt = (x, z) => {
        const i = Math.round((x - x0) / CELL), j = Math.round((z - z0) / CELL);
        if (i >= 0 && j >= 0 && i < cols && j < rows && G.free[j * cols + i]) return j * cols + i;
        // Not on a clear square itself: the nearest clear one beside it.
        let best = -1, most = 1.2;
        for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
          const a = i + di, b = j + dj;
          if (a < 0 || b < 0 || a >= cols || b >= rows || !G.free[b * cols + a]) continue;
          const d = Math.hypot(x0 + a * CELL - x, z0 + b * CELL - z);
          if (d < most) { most = d; best = b * cols + a; }
        }
        return best;
      };
      // The squares that can be reached from `from`, each remembering the one it was reached by.
      const flood = (from, to) => {
        const Q = G.queue, stamp = ++G.stamp;
        let head = 0, tail = 0;
        Q[tail++] = from; G.mark[from] = stamp; G.prev[from] = -1;
        while (head < tail) {
          const c = Q[head++];
          if (c === to) return true;
          const i = c % cols, j = (c - i) / cols;
          for (let k = 0; k < 8; k++) {
            const di = k < 4 ? (k === 0) - (k === 1) : k < 6 ? 1 : -1, dj = k < 4 ? (k === 2) - (k === 3) : k % 2 ? 1 : -1, a = i + di, b = j + dj;
            if (a < 0 || b < 0 || a >= cols || b >= rows) continue;
            const o = b * cols + a;
            if (!G.free[o] || G.mark[o] === stamp) continue;
            // A corner is cut only between two clear squares.
            if (k >= 4 && !(G.free[j * cols + a] && G.free[b * cols + i])) continue;
            G.mark[o] = stamp; G.prev[o] = c; Q[tail++] = o;
          }
        }
        return to < 0;
      };
      const main = stations.mainOf(id, bay.x, bay.z), home = main ? cellAt(main.x, main.z) : -1;
      if (home < 0) return;
      flood(home, -1);
      // What it works: every piece of its bay it can walk to, and the bay's consoles and posts.
      const jobs = [], job = (s, x, z, kind, item) => { const c = cellAt(x, z); if (c >= 0 && G.mark[c] === G.stamp) jobs.push({ x, z, cell: c, face: s.face, y: s.y, kind, item }); };
      for (const s of stations.spots) if (s.id === id) job(s, s.x, s.z, "demo", null);
      for (const s of stations.items) if (s.id === id && s.stand && !s.seat) job(s, s.sx, s.sz, s.demo ? "demo" : s.kind, s.demo ? null : s);
      if (!jobs.length) return;
      const first = jobs[Math.floor(Math.random() * jobs.length)];
      const walkable = (fx0, fz0, nx, nz) => Math.abs(nx - bay.x) < bay.hw + 0.3 && Math.abs(nz - bay.z) < bay.hd + 0.3 && CM.supportAt(nx, nz, 0) === 0 && CM.clearAt(nx, nz, 0, BODY, fx0, fz0);
      const agent = BL.agent.create({ groundAt: () => 0, walkable, form: "ape", x: first.x, z: first.z, heading: first.face, scale: 0.86 });
      if (agent.wear.fitted) agent.wear.outfit("lab");
      BL.scene.addChild(root, agent.root);
      // One owner for every mesh of its body, so a tap anywhere on it is a tap on that member of staff.
      const owner = { kind: "staff", at: list.length, tip: `EntropyLab staff · ${lessons[id].name} · tap to ask` };
      const pickable = (node) => { if (node.geometry) { input.add(node, owner); targets.push(node); } for (const child of node.children) pickable(child); };
      if (agent.body) { for (const rig of agent.body.rigs) pickable(rig); agent.body.onRig = pickable; }
      else for (const name of ["torso", "head", "armR", "armL", "legR", "legL"]) pickable(agent.parts[name]);
      // A walk's waypoints: an array for each count of them, so a route is never made anew.
      const routes = [null];
      for (let k = 1; k <= POINTS; k++) { const r = []; for (let i = 0; i < k; i++) r.push({ x: 0, z: 0 }); routes.push(r); }
      list.push({ agent, bay, id, line, G, jobs, routes, cx, cz, cellAt, flood, path: new Int16Array(n), job: first, last: null, phase: "work", t: 0, dur: 2 + Math.random() * 3, pressed: true, blend: 0, done: 0, stuck: 0, ax: first.x, az: first.z, said: false });
    };
    for (const [id, line] of POSTS) hire(id, line);

    // Whether the straight line between two points is clear floor all the way, for a body's breadth.
    const straight = (ax, az, bx, bz) => {
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.18));
      for (let i = 1; i < steps; i++) if (!stations.clear(ax + (bx - ax) * i / steps, az + (bz - az) * i / steps, BODY)) return false;
      return true;
    };
    // Sets g walking to its job by the shortest way over its bay's lattice, corners cut where the line is clear.
    const route = (g) => {
      const p = g.agent.root.position, from = g.cellAt(p.x, p.z), to = g.job.cell;
      if (from < 0 || !g.flood(from, to)) return false;
      // The squares from the job back to where it stands, then pulled straight from this end.
      let count = 0;
      for (let c = to; c !== from && c >= 0; c = g.G.prev[c]) g.path[count++] = c;
      let n = 0, hx = p.x, hz = p.z, i = count - 1;
      const pts = g.routes[POINTS];
      while (i >= 0 && n < POINTS - 1) {
        // The furthest square along the way that can be walked straight to from here.
        let k = 0;
        while (k < i && !straight(hx, hz, g.cx(g.path[k]), g.cz(g.path[k]))) k++;
        hx = g.cx(g.path[k]); hz = g.cz(g.path[k]);
        pts[n].x = hx; pts[n].z = hz; n++;
        i = k - 1;
      }
      // The last step is onto the spot itself.
      pts[n].x = g.job.x; pts[n].z = g.job.z; n++;
      const out = g.routes[n];
      for (let k = 0; k < n; k++) { out[k].x = pts[k].x; out[k].z = pts[k].z; }
      g.agent.walk(out, false);
      // Upright all the way: a gallop's walk is never re-rolled, and the gait is set upright over it.
      g.agent.setGait("gallop"); g.agent.setGait("upright");
      return true;
    };
    const next = (g) => {
      g.last = g.job;
      for (let tries = 0; tries < 6; tries++) {
        const j = g.jobs[Math.floor(Math.random() * g.jobs.length)];
        if (j === g.last && g.jobs.length > 1 || j.item && j.item.busy()) continue;
        g.job = j;
        if (!route(g)) continue;
        g.phase = "walk"; g.t = 0; g.stuck = 0;
        return;
      }
      g.job = g.last; g.phase = "wait"; g.t = 0; g.dur = 1 + Math.random() * 1.5;
    };
    const arrive = (g) => {
      const p = g.agent.root.position, W = WORK[g.job.kind] || WORK.note;
      g.agent.place(p.x, p.z, g.agent.heading);
      g.phase = "work"; g.t = 0; g.dur = W[1] * (0.85 + Math.random() * 0.5); g.pressed = false; g.said = false;
    };

    const update = (dt, ear) => {
      quiet = Math.max(0, quiet - dt);
      for (let i = 0; i < list.length; i++) {
        const g = list[i], a = g.agent, p = a.root.position;
        g.t += dt;
        if (g.phase === "walk") { if (a.walking && !a.beating) a.setGait("upright"); }
        else if (!a.beating) {
          // Standing: turned to its work, and up on its feet.
          const turn = Math.atan2(Math.sin(g.job.face - a.heading), Math.cos(g.job.face - a.heading));
          if (Math.abs(turn) > 0.004) a.place(p.x, p.z, a.heading + turn * (1 - Math.exp(-7 * dt)));
          a.setGait(g.phase === "wait" ? "upright" : "beat");
        }
        a.update(dt);
        if (g.phase === "walk") {
          // Stuck is time since it last got 0.3 m on; a walk that ends short of its spot, or goes nowhere, is given up.
          if ((p.x - g.ax) * (p.x - g.ax) + (p.z - g.az) * (p.z - g.az) > 0.09) { g.ax = p.x; g.az = p.z; g.stuck = 0; } else g.stuck += dt;
          const off = Math.hypot(p.x - g.job.x, p.z - g.job.z);
          if (!a.beating && !a.walking) { if (off < 0.7) arrive(g); else next(g); }
          else if (g.stuck > 1.6) { if (off < 0.7) arrive(g); else next(g); }
        } else if (g.phase === "work") {
          const W = WORK[g.job.kind] || WORK.note;
          // Its hands are on the piece before the piece answers.
          if (!g.pressed && g.t > 0.7 && !a.beating) { g.pressed = true; if (g.job.item) g.job.item.press(true); }
          if (!g.said && g.t > g.dur - 0.4) {
            g.said = true;
            if (quiet <= 0 && ear && Math.random() < 0.4 && Math.hypot(p.x - ear.x, p.z - ear.z) < NEAR) { quiet = SPEAK_GAP; fx.sayAt(p.x, p.y + 2, p.z, W[2], 2.2); }
          }
          if (g.t >= g.dur) { g.done++; next(g); }
        } else if (g.t >= g.dur) next(g);
        // The working pose, laid over its own by how far into its work it is.
        const working = g.phase === "work" && !a.beating;
        g.blend += ((working ? 1 : 0) - g.blend) * Math.min(1, dt * 7);
        const P = a.parts, k = g.blend;
        if (k > 0.001) {
          posture((WORK[g.job.kind] || WORK.note)[0], g.t + i * 1.7);
          const pitch = a.chest.rotation.x = mix(a.chest.rotation.x, Z.pitch, k);
          P.legR.rotation.x = mix(P.legR.rotation.x, Z.legs, k); P.legL.rotation.x = mix(P.legL.rotation.x, Z.legs, k);
          a.hips.position.y -= a.hips.position.y * (1 - Math.cos(Z.legs)) * k;
          P.armR.rotation.x = mix(P.armR.rotation.x, -pitch - Z.lx, k); P.armL.rotation.x = mix(P.armL.rotation.x, -pitch - Z.rx, k);
          P.armR.rotation.z = mix(P.armR.rotation.z, Z.lz, k); P.armL.rotation.z = mix(P.armL.rotation.z, Z.rz, k);
          P.head.rotation.x = mix(P.head.rotation.x, -pitch + Z.hx, k);
        }
        P.head.rotation.y = k > 0.001 ? Z.hy * k : 0;
      }
    };
    // A tap on a member of staff: it beats its chest and says its bay's lesson in a sentence.
    const poke = (i) => { const g = list[i]; if (!g) return; g.agent.poke(); fx.say(g.agent, g.line, 4.6); };
    const liveGeometry = (set) => { for (const g of list) g.agent.liveGeometry(set); };
    const dispose = () => { for (const g of list) g.agent.dispose(); list.length = 0; };
    return { list, update, poke, liveGeometry, dispose };
  };
  BL.cleanroomStaff = { create, POSTS, BODY };
})();
