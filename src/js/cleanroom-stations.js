// The EntropyLab clean room's stations: each bay of the lab floor furnished for one of the app's tools from the kit
// (cleanroom-kit.js), with a console to work it by and screens that show what it is doing. A station stands for its
// tool the way a lab would: the entropy bay is a glove box you roll dice in, the seed phrase's is a store of 2,048
// vials, the Key Station's is a seed train that grows one culture into a line of filled vials, and the MS Station's is
// three co-signers' key posts on one valve. Pressing a console runs the station's own small demonstration; the bay's
// totem opens its lesson (cleanroom-lessons.js). Nothing here makes, shows or keeps a key: the demonstrations count,
// light lamps and draw pictures, and say so.
//
// A bay is laid out in its own frame, +z toward the aisle its visitors come by and x across it (`frameOf`): the wing
// bays 8.4 m across and 15.2 m deep, their last 1.6 m under the deck; the middle ones 10 m by 9.2 m. Its console
// stands at its front with an operator's mat before it, just inside the aisle's line, and whatever is on wheels has
// its place marked. `build()` makes every bay's meshes once a page, and throws if a bay stands anything in one of the
// floor's marked aisles; `create({ hud, steam, sound })` is a visit's stations: `nodes` for the scene's root (`floors`
// the ones that are paint on the floor), `blocks` for its floor, `spots` to stand at and press, `picks` to tap,
// `update(dt)` and `reset()`.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const { models, math } = BL, { cached, box, merge, moved, turnedX, noShadow } = models, { createNode, addChild } = BL.scene;
  const CM = BL.cleanroomModels, { LAYOUT, INK } = CM, { BAYS, DECK } = LAYOUT, { K, TONE, bag, sub, piece, close } = BL.cleanroomKit;
  const MONO = 'ui-monospace, "Cascadia Code", Menlo, Consolas, monospace', SANS = '"Segoe UI", system-ui, "Helvetica Neue", Arial, sans-serif', SERIF = '"Iowan Old Style", Palatino, Georgia, serif';
  const UI = { bg: "#06090d", panel: "#111820", fg: "#eeeeee", muted: "#9aa4ad", faint: "#4a545e", orange: "#ff9900", accent: "#d8892b", green: "#26b54c", red: "#ff4438", blue: "#3b9eff" };
  // A bay's frame: its origin `deep` back from its front edge (so what a station places from its front keeps its place
  // wherever the bay's back stands), which way its front faces (the middle bays toward the airlock, the wings toward
  // the middle of the hall), its half-width, and how far it goes back from the origin (`hd`) and forward (`front`).
  const frameOf = (b) => b.x === 0
    ? { x: 0, z: b.z + b.hd - b.deep, turn: 0, hw: b.hw, hd: 2 * b.hd - b.deep, front: b.deep }
    : { x: b.x - Math.sign(b.x) * (b.hw - b.deep), z: b.z, turn: b.x > 0 ? -Math.PI / 2 : Math.PI / 2, hw: b.hd, hd: 2 * b.hw - b.deep, front: b.deep };

  // A screen: a canvas on a quad `w` by `h`, which a station paints when what it shows changes.
  const screen = (w, h, px) => {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * px); canvas.height = Math.round(h * px);
    const geo = { verts: [-w / 2, -h / 2, 0, w / 2, -h / 2, 0, w / 2, h / 2, 0, -w / 2, h / 2, 0], faces: [{ i: [0, 1, 2, 3], color: [255, 255, 255], emissive: 0.8 }], lines: [], castShadow: false };
    geo.imageSurface = { canvas, version: 0, rect: [-w / 2, -h / 2, w, h], background: [6, 9, 13] };
    return { geo, canvas, g: canvas.getContext("2d"), W: canvas.width, H: canvas.height };
  };
  const head = (s, kicker, title) => {
    const { g, W, H } = s;
    g.fillStyle = UI.bg; g.fillRect(0, 0, W, H);
    g.fillStyle = UI.orange; g.fillRect(0, 0, W, Math.max(3, H * 0.014));
    g.textBaseline = "alphabetic"; g.textAlign = "left";
    g.fillStyle = UI.accent; fit(g, kicker, H * 0.058, SANS, W * 0.9, "700"); g.fillText(kicker, W * 0.05, H * 0.115);
    g.fillStyle = UI.fg; fit(g, title, H * 0.105, SERIF, W * 0.9, ""); g.fillText(title, W * 0.05, H * 0.24);
  };
  // Words set at `px`, or as much smaller as it takes for them to fit `room`: nothing on a screen is cut off.
  const fit = (g, text, px, font, room, weight = "600") => {
    g.font = `${weight} ${px}px ${font}`;
    const wide = g.measureText(text).width;
    if (wide > room) g.font = `${weight} ${px * room / wide}px ${font}`;
  };
  // Words broken into rows no wider than `room`, at the font set.
  const rowsOf = (g, text, room) => {
    const out = [];
    let row = "";
    for (const word of text.split(" ")) { const next = row ? `${row} ${word}` : word; if (row && g.measureText(next).width > room) { out.push(row); row = word; } else row = next; }
    if (row) out.push(row);
    return out;
  };
  const line = (s, text, y, size = 0.07, color = UI.fg, font = MONO, align = "left") => { const { g, W, H } = s; g.textAlign = align; g.fillStyle = color; fit(g, text, H * size, font, W * 0.9); g.fillText(text, align === "left" ? W * 0.05 : align === "right" ? W * 0.95 : W / 2, H * y); };
  const bar = (s, y, share, color = UI.orange, hgt = 0.05) => { const { g, W, H } = s; g.fillStyle = UI.faint; g.fillRect(W * 0.05, H * y, W * 0.9, H * hgt); g.fillStyle = color; g.fillRect(W * 0.05, H * y, W * 0.9 * Math.max(0, Math.min(1, share)), H * hgt); };

  // The console every station has, and the things most bays keep about them.
  // Where a console's screen hangs: on the face of its housing, which leans back 0.42 rad, 3 mm proud of it.
  const SCREEN_AT = [0, 1.28 + 0.048 * Math.sin(0.42), 0.048 * Math.cos(0.42)];
  const consoleAt = (B, x, z) => { const P = piece(B, x, z, 0); K.console(P); K.mat(P, 0, 0.66); P.block(0.3, 0.28, 1.5); return P; };
  const dress = (B, F, seed) => {
    const rand = math.mulberry32(seed);
    // The service drops hang from the roof to 2.5 m up, over the back corners: nothing of them stands on the floor.
    for (const sx of [-1, 1]) K.drop(piece(B, sx * (F.hw - 0.5), -F.hd + 0.6, 0));
    const P = piece(B, (rand() < 0.5 ? -1 : 1) * (F.hw - 0.9), F.front - 2.2, 0);
    K.drum(P, 0, 0, INK.yellow); K.drum(P, 0.56, 0.1, INK.blue); K.park(P, 0.66, 0.42, 0.28, 0.05); P.block(0.6, 0.35, 1, 0.28, 0);
    // The bay's safety station in its front corner, across from its totem, turned to face the bay.
    const side = B.turn < 0 ? -1 : 1, S = piece(B, side * (F.hw - 0.55), F.front - 0.95, -side * Math.PI / 2);
    K.safety(S); S.block(0.3, 0.3, 2.3);
  };

  // ---- 01 Bring your own entropy: a glove box to roll dice in, and the count of what was rolled -------------------
  const DIE = cached(() => {
    // A die a hand wide, its pips sunk dots: 1 up, 2 toward +z, 3 toward +x, their opposites adding to seven.
    const s = 0.16, pip = (x, y, z, ax) => box({ w: ax === 0 ? 0.008 : 0.032, h: ax === 1 ? 0.008 : 0.032, d: ax === 2 ? 0.008 : 0.032, color: "#1b2129", offset: { x, y, z } });
    const parts = [models.bevelBox({ w: s, h: s, d: s, color: "#f4f4ee", bevel: 0.022 })], f = s / 2 + 0.001, q = 0.045;
    const dots = { 1: [[0, 0]], 2: [[-q, -q], [q, q]], 3: [[-q, -q], [0, 0], [q, q]], 4: [[-q, -q], [q, -q], [-q, q], [q, q]], 5: [[-q, -q], [q, -q], [0, 0], [-q, q], [q, q]], 6: [[-q, -q], [q, -q], [-q, 0], [q, 0], [-q, q], [q, q]] };
    for (const [a, b] of dots[1]) parts.push(pip(a, f, b, 1));
    for (const [a, b] of dots[6]) parts.push(pip(a, -f, b, 1));
    for (const [a, b] of dots[2]) parts.push(pip(a, b, f, 2));
    for (const [a, b] of dots[5]) parts.push(pip(a, b, -f, 2));
    for (const [a, b] of dots[3]) parts.push(pip(f, a, b, 0));
    for (const [a, b] of dots[4]) parts.push(pip(-f, a, b, 0));
    return merge(...parts);
  });
  // The turn that brings each face of the die up: [x, z] in quarter turns.
  const FACE_UP = [null, [0, 0], [-1, 0], [0, 1], [0, -1], [1, 0], [2, 0]];
  const entropy = (B, F, A) => {
    const iso = piece(B, 0, -0.5, 0);
    K.isolator(iso, { w: 3 });
    iso.block(1.62, 0.52, 2.4).box(1.3, 0.025, 0.46, TONE.graphite, -0.2, 0.92, 0.02);
    // A dealt hand of cards and a stack of the deck beside the tray, and two dice at rest in it.
    for (let i = 0; i < 5; i++) iso.box(0.11, 0.004, 0.16, i % 2 ? "#f4f4ee" : "#ef7468", 0.72 + i * 0.07, 0.942 + i * 0.004, 0.04 - i * 0.012);
    iso.box(0.12, 0.05, 0.17, "#f4f4ee", 1.2, 0.92, -0.1);
    A.die = iso.point(-0.2, 1.03, 0.02, {});
    // The count behind it, on a frame.
    const wall = piece(B, 0, -F.hd + 0.7, 0);
    wall.box(0.14, 3.3, 0.14, TONE.steel, -1.95, 0, 0).box(0.14, 3.3, 0.14, TONE.steel, 1.95, 0, 0).bev(3.9, 2.2, 0.12, TONE.graphite, 0, 1.2, 0, 0.03).box(4.2, 0.08, 0.5, TONE.dark, 0, 0, 0).block(2.1, 0.3, 4);
    A.wall = wall.point(0, 2.3, 0.066, {});
    const left = piece(B, -F.hw + 0.75, -0.9, Math.PI / 2), right = piece(B, F.hw - 0.75, -0.9, -Math.PI / 2);
    K.bench(left, { w: 3 }); left.block(1.5, 0.42, 1.9);
    // An orbital shaker of flasks: shuffling, the lab's way.
    left.bev(0.9, 0.16, 0.56, TONE.white, -0.7, 0.93, 0, 0.03);
    const tray = piece(sub(B), -F.hw + 0.75, -0.9, Math.PI / 2);
    tray.box(0.84, 0.03, 0.5, TONE.steel, -0.7, 1.09, 0);
    for (let i = 0; i < 6; i++) K.bare.flask(tray, -1.0 + (i % 3) * 0.3, -0.12 + (i > 2 ? 0.24 : 0), 1.12, 0.8);
    tray.item("shaker", { at: [-0.7, 1.12, 0.28], led: [-0.36, 1.01, 0.2865] });
    K.bottles(left, 0.3, -0.1, 5); K.tubes(left, 0.9, 0.12);
    K.bench(right, { w: 3, sink: true }); right.block(1.5, 0.42, 1.9);
    K.balance(right, -0.9, 0); K.scope(right, -0.2, 0.02); K.tubes(right, 0.5, 0.1); K.bottles(right, -1.3, -0.22, 3);
    const cart = piece(sub(B), 3.0, 2.3, -0.5); K.cart(cart); cart.block(0.5, 0.4, 1.1);
    for (let i = 0; i < 6; i++) cart.box(0.12, 0.12, 0.12, i % 2 ? "#f4f4ee" : INK.orange, -0.28 + (i % 3) * 0.2, 0.88, -0.1 + (i > 2 ? 0.2 : 0));
    K.stool(piece(B, -1.1, 0.75), 0, 0); K.stool(piece(B, 1.2, 0.8), 0, 0);
    A.console = consoleAt(B, 0, 2.7).point(...SCREEN_AT, {});
    dress(B, F, 11);
  };

  // ---- 02 Seed phrase: the word list in a cold store, a phrase's vials in a carousel, and its fingerprint ---------
  const WORD_BANK = cached(() => {
    // All 2,048 vials of the list as one picture behind the store's glass: 64 across, 32 down, a few lit.
    const w = 7, h = 2.2;
    return BL.labDoors.picture(w, h, 150, (g, W, H) => {
      g.fillStyle = "#0a1017"; g.fillRect(0, 0, W, H);
      const cw = W / 64, ch = H / 32;
      for (let j = 0; j < 32; j++) for (let i = 0; i < 64; i++) {
        const n = j * 64 + i, lit = (n * 2654435761 >>> 0) % 89 === 0;
        g.fillStyle = "#1a2530"; g.fillRect(i * cw + cw * 0.14, j * ch + ch * 0.1, cw * 0.72, ch * 0.8);
        g.fillStyle = lit ? "#ff9900" : "#c9d6df"; g.fillRect(i * cw + cw * 0.3, j * ch + ch * 0.3, cw * 0.4, ch * 0.56);
        g.fillStyle = lit ? "#ffd27a" : "#3b9eff"; g.fillRect(i * cw + cw * 0.26, j * ch + ch * 0.16, cw * 0.48, ch * 0.18);
      }
    }, 0.85);
  });
  const seed = (B, F, A) => {
    // The store along the back, under the deck: a long glazed cabinet with its plate over it.
    const back = piece(B, 0, -F.hd + 0.55, 0);
    back.bev(7.4, 0.5, 0.8, TONE.light, 0, 0, 0, 0.04).box(7.4, 2.3, 0.1, TONE.graphite, 0, 0.5, -0.3).box(7.4, 0.36, 0.8, TONE.white, 0, 2.8, 0).glass(7.2, 2.26, 0.03, 0, 0.52, 0.34).block(3.7, 0.42, 3.4);
    for (let i = 0; i <= 4; i++) back.box(0.06, 2.3, 0.08, TONE.steel, -3.6 + i * 1.8, 0.5, 0.34);
    A.bank = back.point(0, 1.65, -0.22, {});
    back.item("note", { at: [0, 1.4, 0.36], lamp: [3.2, 2.98, 0.416], say: ["COUNT", "look over the word bank", "BIP39 word bank", "tick", "2,048 words, 11 bits each. Twenty-four make a phrase, and the last one carries the checksum."] });
    A.plate = back.point(0, 2.98, 0.405, {});
    // The carousel a phrase is picked into: twenty-four vials, the last one the checksum's.
    const tower = piece(B, 0, -2.4, 0);
    K.store(tower, { r: 0.95, h: 2.3, rings: 0 });
    tower.block(1.1, 1.1, 3.2);
    A.carousel = tower.point(0, 0, 0, {});
    // A shuttle on a beam from the store to the carousel.
    piece(B, 0, -4.6, 0).box(0.1, 0.1, 4.2, TONE.steel, 0, 3.05, 0).box(0.34, 0.2, 0.4, TONE.white, 0, 2.86, 0.6).box(0.06, 0.3, 0.06, TONE.dark, 0, 2.58, 0.6).box(0.2, 0.02, 0.02, INK.green, 0, 2.9, 0.81, 1);
    // The fingerprint's screen, turned toward whoever stands at the console.
    const print = piece(B, -2.7, 1.2, 0.45);
    print.box(0.12, 2.9, 0.12, TONE.steel, -1.05, 0, 0).box(0.12, 2.9, 0.12, TONE.steel, 1.05, 0, 0).bev(2.4, 1.5, 0.1, TONE.graphite, 0, 1.45, 0, 0.03).box(2.5, 0.07, 0.5, TONE.dark, 0, 0, 0).block(1.25, 0.28, 3);
    A.print = print.point(0, 2.2, 0.056, {});
    // The sequencers that read a phrase back, and a bench of racks.
    const right = piece(B, F.hw - 0.75, -1.2, -Math.PI / 2), left = piece(B, -F.hw + 0.75, -3.4, Math.PI / 2);
    K.bench(right, { w: 3.6 }); right.block(1.8, 0.42, 1.9);
    for (const x of [-1.1, 0.2]) {
      right.bev(0.8, 0.5, 0.56, TONE.white, x, 0.93, 0, 0.04).box(0.4, 0.2, 0.012, TONE.screen, x - 0.1, 1.12, 0.282).box(0.3, 0.12, 0.012, INK.teal, x - 0.1, 1.16, 0.29, 0.8).box(0.1, 0.04, 0.012, INK.green, x + 0.25, 1.3, 0.29, 1);
      right.item("note", { at: [x, 1.15, 0.28], led: [x + 0.25, 1.2, 0.2865], say: ["READ", "run the sequencer", "Sequencer", "beep", "Sequencer: it reads a phrase back a word at a time. One wrong word and the checksum fails."] });
    }
    K.tubes(right, 1.2, 0.1, 0.93, 12); K.tubes(right, 1.2, -0.14, 0.93, 12);
    K.bench(left, { w: 2.6 }); left.block(1.3, 0.42, 1.9);
    K.bottles(left, -0.9, -0.1, 4); K.balance(left, 0.6, 0);
    K.stool(piece(B, 2.5, -0.6), 0, 0);
    const cold = piece(B, 2.9, 3.6, -Math.PI / 2); K.freezer(cold); K.freezer(cold, { ox: 0.96 }); cold.block(0.95, 0.46, 2.2, 0.48, 0);
    A.console = consoleAt(B, 0, 6.2).point(...SCREEN_AT, {});
    dress(B, F, 22);
  };

  // ---- 04 Key Station: a seed train, and the line of addresses it fills -----------------------------------------
  const keys = (B, F, A) => {
    // The seed: a flask on the bench. Then each vessel larger than the last, piped on.
    const bench = piece(B, -F.hw + 0.75, 4.2, Math.PI / 2);
    K.bench(bench, { w: 2.6 }); bench.block(1.3, 0.42, 1.9);
    K.flask(bench, -0.7, 0, 0.93, 1.3); K.flask(bench, -0.3, -0.1, 0.93, 0.9); K.bottles(bench, 0.2, -0.12, 4); K.tubes(bench, 0.9, 0.12);
    const r1 = piece(B, -2.2, 2.2, 0.5), r2 = piece(B, -0.3, 0.4, 0.3);
    K.bioreactor(r1, { r: 0.34, h: 0.8, level: 0.7 }); r1.block(0.5, 0.5, 2, 0.25, 0);
    K.bioreactor(r2, { r: 0.52, h: 1.2, level: 0.62 }); r2.block(0.66, 0.66, 2.4, 0.3, 0);
    const t1 = piece(B, 1.7, -1.7, 0), t2 = piece(B, -0.6, -2.9, 0);
    K.tank(t1, { r: 0.78, h: 1.7, legs: 0.7, level: 0.55 }); t1.block(0.86, 0.86, 4);
    K.tank(t2, { r: 1.18, h: 2.5, legs: 0.85, level: 0.7 }); t2.block(1.26, 1.26, 5);
    // The transfer lines overhead, and a platform's worth of rail at the big tank.
    const run = piece(B, 0, 0, 0);
    K.pipe(run, [[-2.2, 1.6, 2.2], [-2.2, 3.3, 2.2], [-0.3, 3.3, 2.2], [-0.3, 3.3, 0.4], [-0.3, 2.1, 0.4]], 0.035, TONE.wfi);
    K.pipe(run, [[0.25, 2.0, 0.4], [0.25, 3.5, 0.4], [1.7, 3.5, 0.4], [1.7, 3.5, -1.7], [1.7, 3.2, -1.7]], 0.045, TONE.cip);
    K.pipe(run, [[1.7, 0.5, -2.6], [1.7, 0.5, -2.9], [0.7, 0.5, -2.9]], 0.06, TONE.steam);
    K.pipe(run, [[-0.6, 4.4, -2.9], [-0.6, 5.4, -2.9], [3.3, 5.4, -2.9], [3.3, 5.4, 2.6], [3.3, 1.6, 2.6]], 0.06, TONE.wfi);
    // The filling line down the bay's side: twenty vials, ten to receive and ten for change.
    const fill = piece(B, 3.3, 0.2, Math.PI / 2);
    K.conveyor(fill, { len: 6.4 }); fill.block(3.3, 0.36, 1.8);
    fill.bev(0.5, 0.7, 0.5, TONE.white, -2.9, 1.0, 0, 0.04).cyl(0.03, 0.08, TONE.steel, -2.9, 0.935, 0, 6);
    A.vials = [];
    for (let i = 0; i < 20; i++) A.vials.push(fill.point(2.7 - i * 0.215 - (i > 9 ? 0.35 : 0), 0.93, 0, {}));
    // The recovery material's safe (private) and the watch-only window (public), under the deck.
    const safe = piece(B, -3.2, -F.hd + 0.6, 0), watch = piece(B, 3.2, -F.hd + 0.6, 0);
    safe.bev(1.3, 1.9, 0.9, TONE.graphite, 0, 0.08, 0, 0.05).box(1.3, 0.1, 0.02, INK.red, 0, 1.7, 0.455, 0.6).cyl(0.16, 0.05, TONE.steel, 0, 1.0, 0.45, 12).box(0.5, 0.05, 0.05, TONE.steel, 0, 0.99, 0.5).block(0.7, 0.5, 2.2);
    A.safe = safe.point(0, 1.42, 0.458, {});
    safe.item("note", { at: [0, 1.0, 0.45], led: [0.45, 1.3, 0.4565], tone: "red", say: ["TRY", "try the safe", "Recovery material safe", "warn", "Locked. Recovery material stays private: the seed, an xprv, a WIF key."] });
    K.bare.cabinet(watch, { w: 1.6 }); watch.item("note", { at: [0, 1.3, 0.4], led: [0.5, 1.99, 0.4365], say: ["VIEW", "look at the watch-only exports", "Watch-only exports", "pass", "Watch-only: xpubs and addresses. They can watch and receive, and never spend."] }); watch.block(0.85, 0.45, 2.4).box(1.6, 0.08, 0.02, INK.green, 0, 2.24, 0.425, 0.6);
    A.watch = watch.point(0, 2.02, 0.44, {});
    K.stool(piece(B, -2.6, 3.6), 0, 0);
    A.console = consoleAt(B, 0, 6.2).point(...SCREEN_AT, {});
    dress(B, F, 44);
  };

  // ---- 05 MS Station: three co-signers' key posts on one valve ---------------------------------------------------
  const multisig = (B, F, A) => {
    A.posts = [];
    [-2.6, 0, 2.6].forEach((x, i) => {
      // A co-signer: a feed vessel, and a post in front of it with a key to turn.
      const feed = piece(B, x, -0.6, 0), post = piece(B, x, 3.0 + (i === 1 ? 0.5 : 0), 0);
      K.tank(feed, { r: 0.55, h: 1.25, legs: 0.6, level: 0.5 + i * 0.12, motor: false }); feed.block(0.62, 0.62, 3);
      post.bev(0.42, 0.06, 0.42, TONE.dark, 0, 0, 0, 0.02).box(0.16, 1.02, 0.14, TONE.steel, 0, 0.06, 0).bev(0.46, 0.34, 0.2, TONE.graphite, 0, 1.04, 0.02, 0.03).cyl(0.07, 0.03, TONE.steel, 0, 1.19, 0.13, 10).block(0.26, 0.24, 1.5);
      A.posts.push({ lamp: post.point(0.14, 1.3, 0.125, {}), key: post.point(0, 1.205, 0.165, {}), stand: post.point(0, 0, 0.9, {}), plate: post.point(-0.08, 1.1, 0.125, {}) });
      const run = piece(B, 0, 0, 0);
      K.pipe(run, [[x, 0.42, -0.6], [x, 0.42, -2.2]], 0.045, [TONE.wfi, TONE.cip, TONE.gas][i]);
    });
    // The manifold they feed, and the wallet's vessel past the valve.
    const run = piece(B, 0, 0, 0);
    K.pipe(run, [[-2.6, 0.42, -2.2], [2.6, 0.42, -2.2]], 0.06, TONE.steam);
    K.pipe(run, [[0, 0.42, -2.2], [0, 0.42, -3.0]], 0.07, TONE.steam);
    run.bev(0.5, 0.4, 0.4, TONE.dark, 0, 0.22, -2.75, 0.04).cyl(0.05, 0.3, TONE.steel, 0, 0.6, -2.75, 8);
    A.valve = run.point(0, 0.93, -2.75, {});
    const vault = piece(B, 0, -4.4, 0);
    K.tank(vault, { r: 1.05, h: 2.2, legs: 0.8, level: 0, demo: true }); vault.block(1.12, 1.12, 5);
    A.level = vault.point(0, 0.8 + 2.2 * 0.21, 1.085, {});
    A.vaultLamp = vault.point(-0.7, 3.9, 0, {});
    // The policy sheet's printer on a bench, and each co-signer's backup in a cabinet.
    const bench = piece(B, F.hw - 0.75, -3.6, -Math.PI / 2);
    K.bench(bench, { w: 2.8 }); bench.block(1.4, 0.42, 1.9);
    bench.bev(0.6, 0.3, 0.46, TONE.white, -0.7, 0.93, 0, 0.03).box(0.42, 0.01, 0.3, INK.paper, -0.7, 1.24, 0.1).box(0.2, 0.05, 0.012, INK.teal, -0.8, 1.05, 0.232, 0.8);
    bench.item("note", { at: [-0.7, 1.1, 0.23], led: [-0.52, 1.075, 0.2365], say: ["PRINT", "print the policy sheet", "Policy sheet printer", "tick", "Policy sheet: 2 of 3, with every co-signer's public key. The wallet cannot be restored without it."] });
    K.balance(bench, 0.3, 0); K.tubes(bench, 0.95, 0.1);
    const store = piece(B, -F.hw + 0.7, -3.4, Math.PI / 2);
    K.freezer(store); K.freezer(store, { ox: 0.96 }); K.freezer(store, { ox: -0.96 }); store.block(1.42, 0.46, 2.2);
    A.console = consoleAt(B, 0, 6.2).point(...SCREEN_AT, {});
    dress(B, F, 55);
  };

  // A screen on two posts, `w` across: where its picture hangs.
  const display = (B, x, z, w = 3.5, turnBy = 0, y = 1.2) => {
    const P = piece(B, x, z, turnBy), h = w * 0.55;
    P.box(0.14, y + h + 0.32, 0.14, TONE.steel, -w / 2 - 0.15, 0, 0).box(0.14, y + h + 0.32, 0.14, TONE.steel, w / 2 + 0.15, 0, 0).bev(w + 0.4, h + 0.3, 0.12, TONE.graphite, 0, y, 0, 0.03).box(w + 0.7, 0.08, 0.5, TONE.dark, 0, 0, 0).block(w / 2 + 0.3, 0.3, 4);
    return P.point(0, y + (h + 0.3) / 2, 0.066, {});
  };

  // ---- 03 Private key: one key under glass, the brain wallet behind its warning, and a scanner --------------------
  const privkey = (B, F, A) => {
    const hood = piece(B, 0.6, -2.4, 0);
    K.cabinet(hood, { w: 1.9, demo: true }); hood.block(1.0, 0.45, 2.4);
    hood.cyl(0.14, 0.04, TONE.graphite, 0, 0.93, 0.02, 12).cyl(0.02, 0.2, TONE.steel, 0, 0.97, 0.02, 6).geo("round", moved(turnedX(models.torus(0.07, 0.018, "#e8c15a", 0, 14, 6), Math.PI / 2), 0, 1.3, 0.02))
      .box(0.03, 0.16, 0.02, "#e8c15a", 0, 1.08, 0.02).box(0.06, 0.03, 0.02, "#e8c15a", 0.04, 1.1, 0.02).box(0.05, 0.03, 0.02, "#e8c15a", 0.035, 1.15, 0.02);
    // The brain wallet: under a bell jar on a red-topped plinth, its warning on a post behind.
    const jar = piece(B, -2.6, -2.4, 0);
    jar.bev(1.0, 0.95, 0.9, TONE.white, 0, 0, 0, 0.04).box(1.0, 0.07, 0.9, INK.red, 0, 0.95, 0).glassCyl(0.34, 0.6, 0, 1.02, 0, 14).cyl(0.36, 0.03, TONE.steel, 0, 1.02, 0, 14)
      .lathe([[0, 0], [0.16, 0.04], [0.21, 0.14], [0.19, 0.25], [0.1, 0.32], [0, 0.33]], "#e59aa6", 0, 1.08, 0, 10).box(0.06, 1.25, 0.06, TONE.steel, 0, 1.02, -0.4).block(0.55, 0.5, 2.6);
    A.warn = jar.point(0, 2.08, -0.36, {});
    jar.item("note", { at: [0, 1.2, 0.45], led: [0.38, 0.8, 0.4565], tone: "red", say: ["READ", "read the brain wallet's warning", "Brain wallet", "warn", "Brain wallet: a key from a phrase somebody made up. People are poor at random. Read the warning first."] });
    // The scanner: a camera on an arm over a card, a microscope beside it.
    const scan = piece(B, F.hw - 0.75, 0.2, -Math.PI / 2);
    K.bench(scan, { w: 2.6, shelf: false }); scan.block(1.3, 0.42, 1.6);
    scan.box(0.05, 0.6, 0.05, TONE.steel, -0.5, 0.93, -0.25).box(0.05, 0.05, 0.36, TONE.steel, -0.5, 1.5, -0.1).bev(0.16, 0.1, 0.16, TONE.graphite, -0.5, 1.4, 0.06, 0.02).box(0.04, 0.02, 0.04, INK.light, -0.5, 1.39, 0.06, 1);
    A.card = scan.point(-0.5, 0.936, 0.06, {});
    scan.item("note", { at: [-0.5, 1.1, 0.2], led: [-0.5, 1.45, 0.1465], say: ["SCAN", "scan the card", "QR scanner", "beep", "Scanned: a QR code comes in through the camera, never over a network."] });
    K.scope(scan, 0.5, 0); K.tubes(scan, 1.0, 0.1);
    const cold = piece(B, -1.4, -F.hd + 0.6, 0); K.freezer(cold); K.freezer(cold, { ox: 0.96 }); cold.block(0.95, 0.46, 2.2, 0.48, 0);
    const gas = piece(B, 1.6, -F.hd + 0.5, 0); K.gases(gas, { n: 3 }); gas.block(0.5, 0.22, 1.7);
    K.stool(piece(B, 2.2, 0.2), 0, 0);
    A.console = consoleAt(B, 0, 6.2).point(...SCREEN_AT, {});
    dress(B, F, 33);
  };

  // ---- 06 PSBT stations: a line that carries a transaction past the inspector, and the microscope for its nonces --
  const psbt = (B, F, A) => {
    const belt = piece(B, 0, 0.6, 0);
    K.conveyor(belt, { len: 5.2 }); belt.block(2.7, 0.36, 1.8);
    A.belt = [belt.point(-2.3, 0.93, 0, {}), belt.point(2.3, 0.93, 0, {})];
    A.wall = display(B, 0, -F.hd + 0.7, 3.6);
    const bench = piece(B, -F.hw + 0.75, -3.4, Math.PI / 2);
    K.bench(bench, { w: 2.8 }); bench.block(1.4, 0.42, 1.9);
    K.scope(bench, -0.6, 0); K.scope(bench, 0.1, 0.02); K.tubes(bench, 0.8, 0.1);
    const cart = piece(sub(B), 3.0, 3.4, 0.4); K.cart(cart); cart.block(0.5, 0.4, 1.1);
    for (let i = 0; i < 4; i++) cart.bev(0.3, 0.06, 0.2, i % 2 ? INK.paper : TONE.shade, -0.2 + (i % 2) * 0.36, 0.88 + (i >> 1) * 0.065, 0, 0.01);
    const cold = piece(B, F.hw - 0.6, -3.4, -Math.PI / 2); K.freezer(cold); K.freezer(cold, { ox: 0.96 }); cold.block(0.95, 0.46, 2.2, 0.48, 0);
    K.stool(piece(B, -2.6, -2.4), 0, 0);
    A.console = consoleAt(B, 0, 6.2).point(...SCREEN_AT, {});
    dress(B, F, 66);
  };

  // ---- 07 Lightning: an instrument that takes a sample apart, as Decode does an invoice ---------------------------
  const lightning = (B, F, A) => {
    const bench = piece(B, 0, -1.3, 0);
    K.bench(bench, { w: 4.6, shelf: false }); bench.block(2.3, 0.42, 2.2);
    for (let i = 0; i < 4; i++) bench.bev(0.5, 0.2, 0.52, i % 2 ? TONE.white : TONE.shade, -1.5, 0.93 + i * 0.21, 0, 0.02).box(0.14, 0.06, 0.012, INK.teal, -1.6, 1.0 + i * 0.21, 0.262, 0.8);
    K.bottles(bench, -1.72, 0, 3, 1.77);
    bench.bev(1.5, 0.75, 0.62, TONE.white, 0.2, 0.93, 0, 0.05).box(0.5, 0.3, 0.012, TONE.screen, 0.55, 1.2, 0.312).box(0.4, 0.2, 0.012, INK.orange, 0.55, 1.25, 0.318, 0.8).cyl(0.09, 0.5, TONE.steel, -0.35, 1.68, 0, 10);
    K.pipe(bench, [[-1.24, 1.3, 0.1], [-0.56, 1.3, 0.1]], 0.02, TONE.gas);
    bench.item("note", { at: [0.2, 1.3, 0.31], demo: true, say: ["DECODE", "decode an example invoice", "Analyser"] });
    bench.item("note", { at: [-1.5, 1.3, 0.26], led: [-1.33, 1.03, 0.2665], say: ["CHECK", "check the modules", "Instrument stack", "tick", "Modules ready: pump, column, lamp and tray. The sample comes apart a part at a time."] });
    K.tubes(bench, 1.5, 0.12, 0.93, 10); K.balance(bench, 1.95, -0.05);
    A.wall = display(B, 0, -F.hd + 0.7, 3.5);
    const cold = piece(B, -F.hw + 0.9, 0.3, 0); K.dewar(cold); K.dewar(cold, { ox: 0.8, oz: 0.3, r: 0.28, h: 0.8 }); K.park(cold, 0.92, 0.58, 0.4, 0.1); cold.block(0.85, 0.5, 1.4, 0.4, 0.1);
    const side = piece(B, F.hw - 0.75, -0.6, -Math.PI / 2); K.bench(side, { w: 2.4 }); side.block(1.2, 0.42, 1.9); K.bottles(side, -0.8, -0.1, 5); K.scope(side, 0.5, 0);
    K.stool(piece(B, 1.0, -0.2), 0, 0);
    A.console = consoleAt(B, 0, 2.7).point(...SCREEN_AT, {});
    dress(B, F, 77);
  };

  // ---- 08 Bitcoin Core: a wallet file's records in cold storage, each checked against the rest --------------------
  const core = (B, F, A) => {
    A.lamps = [];
    const unit = (x, z, turnBy, i) => { const P = piece(B, x, z, turnBy); K.freezer(P, { tone: i % 2 ? TONE.white : TONE.shade, demo: true }); P.block(0.47, 0.45, 2.2); A.lamps.push(P.point(0.3, 1.9, 0.447, {})); };
    [-3.5, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5, 3.5].forEach((x, i) => unit(x, -F.hd + 0.6, 0, i));
    [-2.9, -1.9, -0.9, 0.1].forEach((z, i) => unit(F.hw - 0.6, z, -Math.PI / 2, i));
    const cold = piece(B, 3.0, 2.2, 0); K.dewar(cold); K.dewar(cold, { ox: -0.8, oz: 0.2 }); K.dewar(cold, { ox: -0.3, oz: 0.8, r: 0.28, h: 0.8 }); K.park(cold, 0.98, 0.84, -0.35, 0.3); cold.block(0.9, 0.75, 1.5, -0.35, 0.3);
    const bench = piece(B, -F.hw + 0.75, 1.6, Math.PI / 2); K.bench(bench, { w: 2.8 }); bench.block(1.4, 0.42, 1.9); K.balance(bench, -0.7, 0); K.tubes(bench, 0.1, 0.1, 0.93, 10); K.bottles(bench, 0.8, -0.1, 3);
    const cart = piece(sub(B), -2.6, -2.6, 0.3); K.cart(cart); cart.block(0.5, 0.4, 1.1);
    A.console = consoleAt(B, 0, 6.2).point(...SCREEN_AT, {});
    dress(B, F, 88);
  };

  // ---- 09 BIP-85 Station: one parent's reservoir, and a robot that fills a well for each child ---------------------
  const bip85 = (B, F, A) => {
    const deck = piece(B, 0, -1.2, 0);
    K.handler(deck, { w: 3.4 }); deck.block(1.75, 0.5, 2.2);
    K.bare.flask(deck, -1.45, 0.3, 0.9, 1.5);
    deck.box(2.3, 0.03, 0.14, TONE.graphite, 0.25, 0.9, 0.36);
    A.wells = [];
    for (let i = 0; i < 10; i++) A.wells.push(deck.point(-0.78 + i * 0.23, 0.93, 0.36, {}));
    A.head = deck.point(-1.45, 1.55, 0.36, {});
    const grow = piece(B, 0, -F.hd + 0.6, 0);
    for (const x of [-2.6, -1.7, -0.8, 0.8, 1.7, 2.6]) K.incubator(grow, { ox: x });
    grow.block(3.1, 0.42, 2.2);
    const bench = piece(B, F.hw - 0.75, 1.2, -Math.PI / 2); K.bench(bench, { w: 3 }); bench.block(1.5, 0.42, 1.9); K.bottles(bench, -1.0, -0.1, 5); K.tubes(bench, 0.2, 0.1, 0.93, 12); K.flask(bench, 0.9, 0, 0.93, 1.1);
    A.print = display(B, -2.7, 1.8, 2.1, 0.45);
    K.stool(piece(B, 1.9, 0.6), 0, 0);
    A.console = consoleAt(B, 0, 6.2).point(...SCREEN_AT, {});
    dress(B, F, 99);
  };

  // ---- 10 Privacy stations: a partition with two hatches, and a fresh tote behind it for every payment -------------
  const privacy = (B, F, A) => {
    const wall = piece(B, -0.8, 0, 0);
    K.hatch(wall, { ox: -1.5, w: 2.9 }); K.hatch(wall, { ox: 1.5, w: 2.9 }); wall.block(3.0, 0.3, 2.6);
    A.hatch = wall.point(-1.5, 1.2, 0, {});
    A.plate = wall.point(1.5, 2.26, 0.058, {});
    const shelf = piece(B, -0.6, -3.6, 0);
    for (const y of [0.5, 1.2, 1.9]) shelf.box(5.6, 0.05, 0.6, TONE.steel, 0, y, 0);
    for (const x of [-2.8, -0.93, 0.93, 2.8]) shelf.box(0.06, 2.0, 0.6, TONE.steel, x, 0, 0);
    shelf.block(2.85, 0.34, 2.2);
    shelf.item("note", { at: [0, 1.3, 0.3], demo: true, say: ["SEND", "send a payment to the one address", "Tote shelf"] });
    A.totes = [];
    for (let i = 0; i < 12; i++) A.totes.push(shelf.point(-2.3 + (i % 6) * 0.92, i < 6 ? 1.25 : 0.55, 0, {}));
    const bench = piece(B, F.hw - 0.75, 3.2, -Math.PI / 2); K.bench(bench, { w: 2.6 }); bench.block(1.3, 0.42, 1.9); K.balance(bench, -0.6, 0); K.tubes(bench, 0.3, 0.1);
    bench.bev(0.5, 0.26, 0.4, TONE.white, 0.95, 0.93, 0, 0.03);
    bench.item("note", { at: [0.95, 1.1, 0.2], led: [1.1, 1.06, 0.2065], say: ["PRINT", "print a label", "Label printer", "tick", "A fresh label for every payment. No two parcels carry the same one."] });
    A.from = piece(B, -2.3, 2.2, 0).point(0, 1.2, 0, {});
    const cold = piece(B, 2.9, -F.hd + 0.6, 0); K.freezer(cold); cold.block(0.47, 0.46, 2.2);
    K.stool(piece(B, 2.4, 3.2), 0, 0);
    A.console = consoleAt(B, 0, 6.2).point(...SCREEN_AT, {});
    dress(B, F, 110);
  };

  // ---- 11 Vanity: a floor of grinders, one a Worker ----------------------------------------------------------------
  const vanity = (B, F, A) => {
    A.rotors = [];
    for (const z of [-0.4, -2.8]) for (const x of [-3, -1, 1, 3]) { const P = piece(B, x, z, 0); K.centrifuge(P); P.block(0.42, 0.44, 1.2); A.rotors.push(P.point(0, 1.012, -0.04, {})); }
    A.wall = display(B, 0, -5.0, 3.0);
    const bench = piece(B, F.hw - 0.75, 3.0, -Math.PI / 2); K.bench(bench, { w: 2.6 }); bench.block(1.3, 0.42, 1.9); K.tubes(bench, -0.6, 0.1, 0.93, 12); K.tubes(bench, -0.6, -0.14, 0.93, 12); K.balance(bench, 0.5, 0);
    const cart = piece(sub(B), -3.0, 3.0, 0.2); K.cart(cart); cart.block(0.5, 0.4, 1.1);
    const cold = piece(B, -3.3, -F.hd + 0.6, 0); K.freezer(cold); K.freezer(cold, { ox: 0.96 }); cold.block(0.95, 0.46, 2.2, 0.48, 0);
    const gas = piece(B, 2.75, -F.hd + 0.5, 0); K.gases(gas, { n: 4 }); gas.block(0.65, 0.22, 1.7);
    A.console = consoleAt(B, 0, 6.2).point(...SCREEN_AT, {});
    dress(B, F, 121);
  };

  // ---- 12 Entropy Journal: the notebook's desk, and the autoclave that is End Session ------------------------------
  const journal = (B, F, A) => {
    const clave = piece(B, 0.6, -3.6, 0);
    K.autoclave(clave, { vent: LAYOUT.HALL.h - 0.4 }); clave.block(1.0, 0.8, 3);
    A.steam = clave.point(-0.25, 1.9, 0.95, {});
    const desk = piece(B, -F.hw + 0.75, 1.4, Math.PI / 2); K.bench(desk, { w: 3.2 }); desk.block(1.6, 0.42, 1.9);
    desk.box(0.34, 0.02, 0.44, INK.paper, -0.7, 0.93, 0.02).box(0.34, 0.02, 0.44, INK.paper, -0.34, 0.93, 0.02).box(0.02, 0.025, 0.44, TONE.graphite, -0.52, 0.93, 0.02);
    for (let i = 0; i < 6; i++) desk.box(0.26, 0.004, 0.012, TONE.dark, -0.7, 0.951, -0.14 + i * 0.06);
    desk.bev(0.5, 0.24, 0.4, TONE.white, 0.5, 0.93, 0, 0.03).box(0.3, 0.01, 0.14, INK.paper, 0.5, 1.0, 0.22);
    desk.item("note", { at: [-0.52, 1.0, 0.24], chase: [-0.52, 0.93, 0.28], step: 0, count: 1, flat: true, say: ["WRITE", "write in the journal", "Lab notebook", "tick", "Journal: what was rolled, how many bits, and when. It lives in the page's memory until End Session."] });
    desk.item("note", { at: [0.5, 1.1, 0.2], led: [0.68, 1.1, 0.2065], say: ["PRINT", "print a backup sheet", "Sheet printer", "tick", "Printed. A paper copy is offline by nature: keep it somewhere dry, and out of sight."] });
    K.tubes(desk, 1.2, 0.1);
    const files = piece(B, F.hw - 0.6, 0.6, -Math.PI / 2); K.freezer(files, { tone: TONE.shade, h: 1.6 }); K.freezer(files, { ox: 0.96, tone: TONE.shade, h: 1.6 }); files.block(0.95, 0.46, 1.9, 0.48, 0);
    const bins = piece(B, 2.8, 3.6, 0); K.drum(bins, 0, 0, INK.red); K.drum(bins, 0.56, 0.1, INK.red); K.park(bins, 0.66, 0.42, 0.28, 0.05); bins.block(0.6, 0.35, 1, 0.28, 0);
    K.stool(piece(B, -2.6, 1.4), 0, 0);
    A.console = consoleAt(B, 0, 6.2).point(...SCREEN_AT, {});
    dress(B, F, 132);
  };

  const BUILD = { entropy, seed, privkey, keys, multisig, psbt, lightning, core, bip85, privacy, vanity, journal };
  /** Every furnished bay's meshes and anchors, made once a page. */
  const build = cached(() => {
    const out = {}, strays = [];
    for (const b of BAYS) {
      const make = BUILD[b.id];
      if (!make) continue;
      const F = frameOf(b), B = bag(F.x, F.z, F.turn), A = {};
      make(B, F, A);
      // Everything a station builds stands inside its own bay's outline, and so out of the floor's marked aisles and
      // in front of the deck's columns.
      const r = (v) => Math.round(v * 100) / 100;
      for (const k of B.blocks) {
        const out = k[0] < b.x - b.hw - 1e-6 || k[1] > b.x + b.hw + 1e-6 || k[2] < b.z - b.hd - 1e-6 || k[3] > b.z + b.hd + 1e-6;
        const aisle = CM.AISLES.some((a) => k[0] < a[1] - 1e-6 && k[1] > a[0] + 1e-6 && k[2] < a[3] - 1e-6 && k[3] > a[2] + 1e-6);
        if (out || aisle) strays.push(`${b.id} [${r(k[0])}, ${r(k[1])}] x [${r(k[2])}, ${r(k[3])}] ${aisle ? "in an aisle" : "outside its bay"}`);
      }
      out[b.id] = { ...close(B), A, F };
    }
    if (strays.length) throw new Error(`cleanroom-stations: ${strays.length} thing(s) stand outside their bays: ${strays.join("; ")}`);
    return out;
  });
  // Lamps a station lights: one small mesh in each colour, shared.
  const LAMP = models.variants((key) => noShadow(box({ w: 0.07, h: 0.07, d: 0.03, color: { green: INK.green, red: INK.red, amber: INK.amber, off: "#39414a" }[key], emissive: key === "off" ? 0 : 1 })));
  const CAP = models.variants((key) => noShadow(merge(box({ w: 0.07, h: 0.17, d: 0.07, color: "#dfe7ec", offset: { x: 0, y: 0.085, z: 0 } }), box({ w: 0.08, h: 0.05, d: 0.08, color: { off: "#59636d", receive: INK.green, change: INK.blue }[key], emissive: key === "off" ? 0 : 0.9, offset: { x: 0, y: 0.195, z: 0 } }))));
  const VIAL24 = models.variants((key) => noShadow(merge(box({ w: 0.08, h: 0.22, d: 0.08, color: "#dfe7ec", offset: { x: 0, y: 0.11, z: 0 } }), box({ w: 0.09, h: 0.06, d: 0.09, color: key === "sum" ? INK.green : INK.blue, emissive: 0.8, offset: { x: 0, y: 0.25, z: 0 } }))));
  const KEY = cached(() => merge(models.turnedX(models.turn([[0, 0], [0.05, 0], [0.05, 0.03], [0, 0.03]], 10, "#e8c15a"), Math.PI / 2), box({ w: 0.035, h: 0.11, d: 0.02, color: "#e8c15a", offset: { x: 0, y: 0.07, z: 0.02 } })));
  const WHEEL = cached(() => { const g = merge(models.torus(0.2, 0.025, INK.red, 0, 16, 6), ...[0, 1, 2].map((i) => models.turnedY(box({ w: 0.4, h: 0.03, d: 0.03, color: INK.red }), i * Math.PI / 3))); return g; });
  const LEVEL = cached(() => noShadow(box({ w: 0.055, h: 1, d: 0.02, color: TONE.media, emissive: 0.8, offset: { x: 0, y: 0.5, z: 0 } })));
  // What the other stations move or light: a tray of vials on the PSBT line, a grinder's rotor, the liquid handler's
  // head, a parcel and the tote it ends in, and a card with the app's address as a QR for the scanner.
  const TRAY = cached(() => merge(models.bevelBox({ w: 0.34, h: 0.05, d: 0.22, color: TONE.graphite, bevel: 0.01, offset: { x: 0, y: 0.025, z: 0 } }), ...[-0.1, 0, 0.1].map((x) => box({ w: 0.06, h: 0.16, d: 0.06, color: "#dfe7ec", offset: { x, y: 0.13, z: 0 } })),
    ...[-0.1, 0, 0.1].map((x) => box({ w: 0.07, h: 0.04, d: 0.07, color: INK.orange, emissive: 0.7, offset: { x, y: 0.23, z: 0 } }))));
  const ROTOR = cached(() => merge(models.turn([[0, 0], [0.24, 0], [0.24, 0.035], [0, 0.035]], 14, TONE.steel), box({ w: 0.4, h: 0.012, d: 0.05, color: INK.orange, emissive: 0.6, offset: { x: 0, y: 0.041, z: 0 } }), box({ w: 0.05, h: 0.012, d: 0.4, color: TONE.dark, offset: { x: 0, y: 0.044, z: 0 } })));
  const HEAD = cached(() => merge(models.bevelBox({ w: 0.3, h: 0.22, d: 0.2, color: TONE.white, bevel: 0.02 }), ...[-0.09, -0.03, 0.03, 0.09].map((x) => box({ w: 0.018, h: 0.2, d: 0.018, color: TONE.steel, offset: { x, y: -0.2, z: 0 } })),
    box({ w: 0.12, h: 0.03, d: 0.012, color: INK.teal, emissive: 0.9, offset: { x: 0, y: 0.04, z: 0.106 } })));
  const PARCEL = cached(() => merge(models.bevelBox({ w: 0.34, h: 0.22, d: 0.26, color: INK.orange, bevel: 0.02 }), box({ w: 0.2, h: 0.1, d: 0.012, color: INK.paper, offset: { x: 0, y: 0, z: 0.136 } })));
  const TOTE = models.variants((key) => merge(models.bevelBox({ w: 0.7, h: 0.4, d: 0.46, color: key === "on" ? "#f2b24c" : "#cfd6dc", bevel: 0.03, offset: { x: 0, y: 0.2, z: 0 } }),
    box({ w: 0.3, h: 0.14, d: 0.012, color: key === "on" ? INK.green : "#8b959e", emissive: key === "on" ? 0.9 : 0, offset: { x: 0, y: 0.2, z: 0.236 } })));
  const CARD = cached(() => BL.labDoors.picture(0.3, 0.3, 500, (g, W) => {
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, W, W);
    const q = BL.qr.encode("https://entropylab.online"), c = W / (q.size + 4);
    g.fillStyle = "#111111";
    for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (q.modules[y * q.size + x]) g.fillRect((x + 2) * c, (y + 2) * c, c + 0.5, c + 0.5);
  }, 0.9));
  const PLATE = models.variants((key) => BL.labDoors.picture(...{ bank: [5.2, 0.24], safe: [1.1, 0.16], watch: [1.3, 0.16], warn: [1.7, 0.26], sp: [2.5, 0.2] }[key], 300, (g, W, H) => {
    g.fillStyle = "#0f151c"; g.fillRect(0, 0, W, H); g.textAlign = "center"; g.textBaseline = "middle";
    g.fillStyle = key === "safe" || key === "warn" ? "#ff4438" : key === "watch" ? "#26b54c" : "#eef6f8";
    const words = { bank: "BIP39 WORD BANK  ·  2,048 WORDS  ·  11 BITS EACH", safe: "RECOVERY MATERIAL · PRIVATE", watch: "WATCH-ONLY EXPORTS · PUBLIC", warn: "BRAIN WALLET WARNING · READ BEFORE USE", sp: "ONE ADDRESS, PUBLISHED ONCE · sp1q…" }[key];
    g.font = `700 ${H * 0.52}px ${SANS}`;
    const rows = g.measureText(words).width > W * 0.94 * 1.3 ? words.split(" · ") : [words];
    rows.forEach((row, i) => { fit(g, row, H * (rows.length > 1 ? 0.36 : 0.52), SANS, W * 0.92, "700"); g.fillText(row, W / 2, H * (rows.length > 1 ? 0.31 + i * 0.42 : 0.54)); });
  }, 0.9));

  // What the other pieces work with, each made once: a tank's hand wheel on its stem, a bioreactor's drive, a drum's
  // lid in its colour, a dewar's plug, a balance's weight, and the small lights (a lamp on a face, a tile on a bench).
  const WHEELV = cached(() => merge(models.turnedX(WHEEL(), Math.PI / 2), moved(models.turnedX(models.turn([[0, 0], [0.035, 0], [0.035, 0.16], [0, 0.16]], 8, TONE.steel), Math.PI / 2), 0, 0, -0.16)));
  const SPINNER = cached(() => merge(models.turn([[0, 0], [0.05, 0], [0.05, 0.1], [0, 0.1]], 10, TONE.dark), box({ w: 0.3, h: 0.06, d: 0.022, color: INK.orange, offset: { x: 0, y: 0.06, z: 0 } }), box({ w: 0.022, h: 0.05, d: 0.3, color: TONE.steel, offset: { x: 0, y: 0.06, z: 0 } })));
  const LID = models.variants((key) => { const [r, color] = key.split("|"); return merge(models.turn([[0, 0], [+r, 0], [+r, 0.06], [0, 0.06]], 12, color), box({ w: 0.14, h: 0.03, d: 0.04, color: TONE.dark, offset: { x: 0, y: 0.075, z: 0 } })); });
  const PLUG = models.variants((r) => merge(models.turn([[0, 0], [+r, 0], [+r, 0.07], [0, 0.07]], 12, TONE.dark), models.turn([[0, 0.07], [0.03, 0.07], [0.03, 0.16], [0, 0.16]], 8, TONE.steel)));
  const WEIGHT = cached(() => merge(models.turn([[0, 0], [0.03, 0], [0.03, 0.04], [0.012, 0.045], [0.012, 0.06], [0, 0.06]], 10, "#e8c15a")));
  const TONES = { off: "#39414a", green: INK.green, amber: INK.amber, red: INK.red };
  const LED = models.variants((key) => noShadow(box({ w: 0.022, h: 0.022, d: 0.012, color: TONES[key], emissive: key === "off" ? 0 : 1 })));
  const TILE = models.variants((key) => noShadow(box({ w: 0.026, h: 0.012, d: 0.026, color: TONES[key], emissive: key === "off" ? 0 : 1, offset: { x: 0, y: 0.003, z: 0 } })));
  // A speck no eye finds: what a pointer picks a big machine by, where it has no working part of its own to pick.
  const SPECK = cached(() => noShadow({ verts: [0, 0, 0, 0.001, 0, 0, 0, 0, 0.001], faces: [{ i: [0, 2, 1], color: [20, 24, 28], emissive: 0 }], lines: [] }));
  // What working each kind of piece is called on the act button, what the hint says of it, and its name.
  const WORK = {
    tank: ["VALVE", "turn the tank's valve", "Process tank"], bioreactor: ["STIR", "start the bioreactor's agitator", "Bioreactor"], bottles: ["CHECK", "check the media bottles", "Media bottles"],
    tubes: ["SCAN", "scan the tube rack", "Tube rack"], flask: ["CHECK", "check the culture flask", "Culture flask"], balance: ["WEIGH", "weigh on the balance", "Balance"], scope: ["LOOK", "look down the microscope", "Microscope"],
    cabinet: ["AIRFLOW", "start the cabinet's airflow", "Biosafety cabinet"], freezer: ["CHECK", "check the freezer", "Freezer"], dewar: ["OPEN", "open the dewar", "Nitrogen dewar"],
    incubator: ["CHECK", "check the incubator", "Incubator"], cart: ["PUSH", "push the cart", "Lab cart"], drum: ["OPEN", "open the drum", "Waste drum"], stool: ["SIT", "sit down", "Lab stool"],
    gases: ["GAUGE", "read the gas gauge", "Gas cylinders"], safety: ["TEST", "test the eyewash", "Safety station"], shaker: ["SHAKE", "run the orbital shaker", "Orbital shaker"], isolator: ["USE", "work the glove box", "Glove-box isolator"], centrifuge: ["RUN", "run the grinders", "Grinder"],
    handler: ["RUN", "run the liquid handler", "Liquid handler"], conveyor: ["RUN", "run the line", "Inspection line"], autoclave: ["RUN", "run the autoclave", "Autoclave"], hatch: ["PASS", "use the pass-through", "Pass-through hatch"],
    store: ["PICK", "work the vial carousel", "Vial carousel"]
  };

  /** A visit's stations. */
  const create = ({ hud, steam = null, puff = null, sound = null, sit = null }) => {
    const made = build(), nodes = [], floors = [], blocks = [], spots = [], picks = [], screens = [], ticks = [], resets = [], peeks = {}, items = [], mains = {};
    const node = (geometry, at, turnBy = 0, tilt = 0) => { const n = createNode({ geometry, position: { x: at.x, y: at.y, z: at.z }, rotation: { x: tilt, y: at.turn + turnBy, z: 0 }, sightHidden: true }); nodes.push(n); return n; };
    // A station's screen: painted when `dirty`, one screen a frame.
    const show = (id, at, w, h, px, paint, tilt = 0) => { const s = screen(w, h, px); s.paint = paint; s.dirty = true; s.node = node(s.geo, at, 0, tilt); picks.push({ node: s.node, id, radius: Math.max(w, h) * 0.6 }); screens.push(s); return s; };
    // A place to stand and press: the act button's word for it, what the press does (`tip`, for the hint), and the press.
    const spot = (id, at, reach, label, tip, press, learn = false) => { const s = { id, x: at.x, y: 1.25, z: at.z, face: at.face === undefined ? at.turn + Math.PI : at.face, reach, label, tip, press, learn }; spots.push(s); (mains[id] = mains[id] || []).push(s); };
    // Each bay's meshes, and a group for each of its moving parts, which a piece slides or shakes as one.
    const groups = {};
    for (const id in made) {
      const m = made[id];
      for (const key of ["body", "glow", "liquid", "glass", "floor"]) if (m[key]) { const n = createNode({ geometry: m[key], sightHidden: key !== "body" }); nodes.push(n); if (key === "floor") floors.push(n); }
      for (const b of m.blocks) blocks.push(b);
      groups[id] = m.subs.map((part) => {
        const g = createNode({});
        for (const key of ["body", "glow", "liquid", "glass"]) if (part[key]) addChild(g, createNode({ geometry: part[key], sightHidden: key !== "body" }));
        nodes.push(g);
        return g;
      });
    }
    const front = (at, out = 0.85) => ({ x: at.x + Math.sin(at.turn) * out, z: at.z + Math.cos(at.turn) * out, face: at.turn + Math.PI });
    // A station's sound, where it happens (cleanroom-audio.js's cues).
    const say = (name, at, loud = 1) => { if (sound) sound(name, at.x, at.y === undefined ? 1 : at.y, at.z, loud); };
    let grindOf = null, grindAt = { x: 0, z: 0 };

    // 01: every press rolls a die. The console counts the rolls and their bits; the wall shows how the faces fell.
    if (made.entropy) {
      const A = made.entropy.A, S = { rolls: 0, faces: [0, 0, 0, 0, 0, 0], last: 0, t: 0 };
      const die = node(DIE(), A.die);
      const con = show("entropy", A.console, 0.86, 0.54, 620, (s) => {
        head(s, "BRING YOUR OWN ENTROPY", "Dice rolls");
        const bits = S.rolls * Math.log2(6), words = S.rolls >= 100 ? 24 : S.rolls >= 87 ? 21 : S.rolls >= 75 ? 18 : S.rolls >= 62 ? 15 : S.rolls >= 50 ? 12 : 0;
        line(s, `${S.rolls} of 100 recommended rolls`, 0.4, 0.078);
        bar(s, 0.45, S.rolls / 100);
        for (const [n, w] of [[50, 12], [62, 15], [75, 18], [87, 21], [100, 24]]) { s.g.fillStyle = S.rolls >= n ? UI.fg : UI.muted; s.g.font = `600 ${s.H * 0.05}px ${MONO}`; s.g.textAlign = "center"; s.g.fillText(`${w}`, s.W * (0.05 + 0.9 * n / 100) - (n === 100 ? s.W * 0.02 : 0), s.H * 0.58); }
        line(s, `${bits.toFixed(1)} bits estimated`, 0.72, 0.078, UI.orange);
        line(s, words ? `Enough for ${words} words.` : "Use only for testing until 50.", 0.84, 0.058, words ? UI.green : UI.muted, SANS);
        line(s, S.last ? `Last roll ${S.last}` : "Press to roll", 0.95, 0.058, UI.muted, SANS);
      }, -0.42);
      const wall = show("entropy", A.wall, 3.5, 1.9, 300, (s) => {
        head(s, "DIE DISTRIBUTION", "Fairness Analysis");
        const { g, W, H } = s, n = S.rolls, expect = n / 6, most = Math.max(4, ...S.faces, expect * 1.4), x0 = W * 0.06, bw = W * 0.88 / 6;
        // Pearson's chi-squared over the six faces, and where it falls (five degrees of freedom).
        let chi = 0;
        if (n) for (const f of S.faces) chi += (f - expect) * (f - expect) / expect;
        const erf = (x) => { const t = 1 / (1 + 0.3275911 * x), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return y; };
        const pct = n ? Math.max(0, erf(Math.sqrt(chi / 2)) - Math.sqrt(2 / Math.PI) * Math.exp(-chi / 2) * (Math.sqrt(chi) + Math.pow(chi, 1.5) / 3)) * 100 : 0;
        const tone = n < 30 ? UI.muted : pct < 80 ? UI.green : pct < 90 ? "#c9a44a" : UI.red;
        S.faces.forEach((f, i) => {
          const hgt = H * 0.37 * f / most, x = x0 + i * bw + bw * 0.16;
          g.fillStyle = UI.panel; g.fillRect(x, H * 0.375, bw * 0.68, H * 0.37); g.fillStyle = n < 30 ? UI.accent : tone; g.fillRect(x, H * 0.745 - hgt, bw * 0.68, hgt);
          g.fillStyle = UI.fg; g.font = `600 ${H * 0.055}px ${MONO}`; g.textAlign = "center"; g.fillText(`${i + 1}`, x + bw * 0.34, H * 0.82); g.fillStyle = UI.muted; g.fillText(`${f}`, x + bw * 0.34, H * 0.355);
        });
        if (n) { g.fillStyle = UI.fg; g.fillRect(x0, H * 0.745 - H * 0.37 * expect / most, W * 0.88, 2); }
        line(s, n < 30 ? `Needs 30 rolls to judge · ${n} so far` : pct < 80 ? "No frequency warning" : pct < 90 ? "Borderline frequency result" : "Frequency imbalance warning", 0.91, 0.05, tone, SANS);
        line(s, "Checks face counts only.", 0.97, 0.04, UI.muted, SANS);
      });
      spot("entropy", front(A.console), 1.25, "ROLL", "roll a die", () => {
        const face = BL.math.randomInt ? BL.math.randomInt(6) + 1 : 1 + Math.floor(Math.random() * 6);
        S.rolls++; S.faces[face - 1]++; S.last = face; S.t = 0.6; con.dirty = wall.dirty = true; say("roll", A.die);
        if (S.rolls === 50 || S.rolls === 100) hud.toast(S.rolls === 50 ? "50 rolls: about 129 bits, enough for 12 words." : "100 rolls: about 258 bits, enough for 24 words.");
        return true;
      });
      ticks.push((dt) => {
        if (S.t <= 0) return;
        S.t = Math.max(0, S.t - dt);
        const k = S.t / 0.6, to = FACE_UP[S.last];
        die.position.y = A.die.y + Math.sin(k * Math.PI) * 0.22;
        die.rotation.x = to[0] * Math.PI / 2 + k * 9; die.rotation.z = to[1] * Math.PI / 2 + k * 7; die.rotation.y = A.die.turn + k * 5;
      });
      resets.push(() => { S.rolls = S.last = 0; S.faces.fill(0); con.dirty = wall.dirty = true; });
      peeks.entropy = () => ({ rolls: S.rolls, faces: S.faces.slice(), last: S.last });
    }

    // 02: the phrase's twenty-four vials turn in their carousel; the console adds or drops a passphrase, and the
    // fingerprint's picture changes with it.
    if (made.seed) {
      const A = made.seed.A, S = { pass: false };
      node(WORD_BANK(), A.bank); node(PLATE("bank"), A.plate);
      const ring = createNode({ position: { x: A.carousel.x, y: 0, z: A.carousel.z }, sightHidden: true });
      nodes.push(ring);
      for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, r = 0.62; addChild(ring, createNode({ geometry: VIAL24(i === 23 ? "sum" : "word"), position: { x: Math.sin(a) * r, y: 1.25 + (i % 2) * 0.34, z: Math.cos(a) * r }, sightHidden: true })); }
      const hash = (text) => { const p = BL.lifehash ? BL.lifehash.make(text) : null; return p && p.colors ? p : null; };
      const marks = [hash("entropylab clean room · base seed"), hash("entropylab clean room · with passphrase")];
      const tile = (s, p, x, y, size) => {
        const { g } = s;
        if (!p) { g.fillStyle = UI.panel; g.fillRect(x, y, size, size); return; }
        const c = size / p.width;
        for (let j = 0; j < p.height; j++) for (let i = 0; i < p.width; i++) { const o = (j * p.width + i) * 3; g.fillStyle = `rgb(${p.colors[o]},${p.colors[o + 1]},${p.colors[o + 2]})`; g.fillRect(x + i * c, y + j * c, c + 0.6, c + 0.6); }
      };
      const con = show("seed", A.console, 0.86, 0.54, 620, (s) => {
        head(s, "SEED PHRASE", "Checksum valid");
        const { g, W, H } = s;
        for (let i = 0; i < 24; i++) { const x = W * 0.05 + (i % 12) * W * 0.075, y = H * (0.33 + Math.floor(i / 12) * 0.14); g.fillStyle = i === 23 ? UI.green : UI.panel; g.fillRect(x, y, W * 0.066, H * 0.1); g.fillStyle = i === 23 ? UI.bg : UI.muted; g.font = `600 ${H * 0.045}px ${MONO}`; g.textAlign = "center"; g.fillText(`${i + 1}`, x + W * 0.033, y + H * 0.068); }
        line(s, "24 words · the last carries the checksum", 0.7, 0.05, UI.muted, SANS);
        line(s, S.pass ? "Passphrase: set" : "Passphrase: none", 0.82, 0.075, S.pass ? UI.orange : UI.fg);
        line(s, S.pass ? "A different wallet." : "Press to add a passphrase", 0.94, 0.055, UI.muted, SANS);
      }, -0.42);
      const print = show("seed", A.print, 2.2, 1.3, 300, (s) => {
        head(s, "MASTER FINGERPRINT", S.pass ? "With passphrase" : "Base seed");
        const { W, H } = s, size = H * 0.5;
        tile(s, marks[0], W * 0.08, H * 0.36, size);
        s.g.globalAlpha = S.pass ? 1 : 0.18; tile(s, marks[1], W * 0.92 - size, H * 0.36, size); s.g.globalAlpha = 1;
        s.g.fillStyle = S.pass ? UI.orange : UI.faint; s.g.font = `700 ${H * 0.16}px ${MONO}`; s.g.textAlign = "center"; s.g.fillText("→", W / 2, H * 0.67);
        line(s, "Base seed", 0.95, 0.052, S.pass ? UI.muted : UI.fg, SANS);
        line(s, "With passphrase", 0.95, 0.052, S.pass ? UI.fg : UI.faint, SANS, "right");
      });
      spot("seed", front(A.console), 1.25, "PASSPHRASE", "add or clear a passphrase", () => { S.pass = !S.pass; con.dirty = print.dirty = true; say("beep", A.console); say("pass", A.print, 0.8); hud.toast(S.pass ? "A passphrase makes a different wallet: the fingerprint changed." : "Passphrase cleared: the base seed's fingerprint is back."); return true; });
      ticks.push((dt) => { ring.rotation.y += dt * 0.25; });
      resets.push(() => { S.pass = false; con.dirty = print.dirty = true; });
      peeks.seed = () => ({ pass: S.pass });
    }

    // 04: a press derives: the line's twenty vials light one at a time, ten to receive and ten for change, and the
    // next press takes the next script type.
    if (made.keys) {
      const A = made.keys.A, TYPES = [["Native SegWit", 84], ["Taproot", 86], ["Legacy", 44], ["Nested SegWit", 49]], S = { type: 0, lit: 20, t: 0 };
      const vials = A.vials.map((at) => node(CAP("off"), at));
      node(PLATE("safe"), A.safe); node(PLATE("watch"), A.watch);
      const light = () => vials.forEach((n, i) => { n.geometry = CAP(i < S.lit ? (i < 10 ? "receive" : "change") : "off"); });
      const con = show("keys", A.console, 0.86, 0.54, 620, (s) => {
        head(s, "KEY STATION", "Create. Derive. Verify.");
        const [name, purpose] = TYPES[S.type];
        line(s, name, 0.4, 0.07, UI.orange, SANS);
        line(s, `m/${purpose}'/0'/0'/{0-1}/{0-9}`, 0.53, 0.082);
        bar(s, 0.6, S.lit / 20, UI.green);
        line(s, `${Math.min(10, S.lit)} receive · ${Math.max(0, S.lit - 10)} change`, 0.76, 0.062, UI.fg, SANS);
        line(s, S.lit < 20 ? "Deriving…" : "Press Derive Key for the next script type", 0.9, 0.05, UI.muted, SANS);
      }, -0.42);
      light();
      spot("keys", front(A.console), 1.25, "DERIVE", "derive the next script type", () => { if (S.lit < 20) return true; S.type = (S.type + 1) % TYPES.length; S.lit = 0; S.t = 0; light(); con.dirty = true; say("beep", A.console); return true; });
      ticks.push((dt) => {
        if (S.lit >= 20) return;
        S.t += dt;
        const to = Math.min(20, Math.floor(S.t / 0.11));
        if (to !== S.lit) { S.lit = to; light(); con.dirty = true; say(to === 20 ? "pass" : "tick", A.vials[Math.min(19, to)]); if (to === 20) hud.toast(`${TYPES[S.type][0]}: 10 receive and 10 change addresses from one seed.`); }
      });
      resets.push(() => { S.type = 0; S.lit = 20; light(); con.dirty = true; });
      peeks.keys = () => ({ type: TYPES[S.type][1], lit: S.lit });
    }

    // 05: each co-signer's post has a key. With two of the three turned the valve opens and the wallet's vessel fills.
    if (made.multisig) {
      const A = made.multisig.A, S = { signed: [false, false, false], open: 0, level: 0 };
      const lamps = A.posts.map((p) => node(LAMP("red"), p.lamp)), keysN = A.posts.map((p) => node(KEY(), p.key));
      const wheel = node(WHEEL(), A.valve), level = node(LEVEL(), A.level), vault = node(LAMP("red"), A.vaultLamp);
      wheel.rotation.x = Math.PI / 2; level.scale.y = 0.001;
      const count = () => S.signed.filter(Boolean).length;
      const con = show("multisig", A.console, 0.86, 0.54, 620, (s) => {
        head(s, "MS STATION", "Quorum 2 of 3");
        const n = count(), { g, W, H } = s;
        S.signed.forEach((on, i) => { const x = W * (0.05 + i * 0.31); g.fillStyle = UI.panel; g.fillRect(x, H * 0.33, W * 0.28, H * 0.2); g.fillStyle = on ? UI.green : UI.faint; g.fillRect(x, H * 0.33, W * 0.28, H * 0.025); g.fillStyle = UI.fg; g.font = `600 ${H * 0.06}px ${MONO}`; g.textAlign = "center"; g.fillText(`key ${i + 1}`, x + W * 0.14, H * 0.43); g.fillStyle = on ? UI.green : UI.muted; g.font = `${H * 0.045}px ${SANS}`; g.fillText(on ? "signed" : "waiting", x + W * 0.14, H * 0.5); });
        line(s, "wsh(sortedmulti(2, …))", 0.67, 0.07);
        line(s, n >= 2 ? "Quorum met: the valve is open." : `${n} of 2 signatures. Turn a co-signer's key.`, 0.8, 0.055, n >= 2 ? UI.green : UI.muted, SANS);
        line(s, "This screen displays no private keys.", 0.93, 0.045, UI.faint, SANS);
      }, -0.42);
      A.posts.forEach((p, i) => spot("multisig", p.stand, 1.1, "TURN KEY", "turn this co-signer's key", () => {
        S.signed[i] = !S.signed[i];
        lamps[i].geometry = LAMP(S.signed[i] ? "green" : "red"); keysN[i].rotation.z = S.signed[i] ? Math.PI / 2 : 0; con.dirty = true;
        const n = count();
        vault.geometry = LAMP(n >= 2 ? "green" : "red");
        say("key", p.key); if (n === 2 && S.signed[i]) say("valve", A.valve);
        if (n === 2 && S.signed[i]) hud.toast("Two of three have signed: the wallet can spend. Any two would do.");
        return true;
      }));
      spot("multisig", front(A.console), 1.25, "LEARN", "open the lesson", () => false, true);
      ticks.push((dt) => {
        const want = count() >= 2 ? 1 : 0;
        S.open += (want - S.open) * Math.min(1, dt * 3);
        wheel.rotation.y = A.valve.turn + S.open * Math.PI * 1.5;
        S.level += ((want ? 0.6 : 0) - S.level) * Math.min(1, dt * (want ? 0.5 : 1.2));
        level.scale.y = Math.max(0.001, S.level * 2.2 * 0.58);
      });
      resets.push(() => { S.signed.fill(false); lamps.forEach((n) => { n.geometry = LAMP("red"); }); keysN.forEach((n) => { n.rotation.z = 0; }); vault.geometry = LAMP("red"); con.dirty = true; });
      peeks.multisig = () => ({ signed: S.signed.slice(), open: S.open, level: S.level });
    }

    // 03: the console turns Secure entry on and off, and says what that changes.
    if (made.privkey) {
      const A = made.privkey.A, S = { secure: false };
      node(PLATE("warn"), A.warn); node(CARD(), A.card, 0, -Math.PI / 2);
      const con = show("privkey", A.console, 0.86, 0.54, 620, (s) => {
        head(s, "PRIVATE KEY", S.secure ? "Secure entry: on" : "Secure entry");
        line(s, S.secure ? "•••• •••• •••• ••••" : "typed in an ordinary text box", 0.43, 0.075, S.secure ? UI.orange : UI.fg);
        line(s, S.secure ? "Words go in one at a time through a picker." : "The whole secret sits in the page's text.", 0.58, 0.052, UI.muted, SANS);
        line(s, "Limits copies of secrets during entry.", 0.72, 0.052, UI.fg, SANS);
        line(s, "Secrets still exist in memory.", 0.82, 0.052, UI.muted, SANS);
        line(s, "Off on every load. Never saved.", 0.94, 0.045, UI.faint, SANS);
      }, -0.42);
      spot("privkey", front(A.console), 1.25, "SECURE", "turn Secure entry on or off", () => { S.secure = !S.secure; con.dirty = true; say("beep", A.console); return true; });
      resets.push(() => { S.secure = false; con.dirty = true; });
      peeks.privkey = () => ({ secure: S.secure });
    }

    // 06: a press sends a transaction down the line: the checks tick as it passes, and every second one has had its
    // change address swapped.
    if (made.psbt) {
      const A = made.psbt.A, S = { t: -1, n: 0, bad: false, step: 0 }, CHECKS = ["Parse (BIP-174)", "Fee from the PSBT's claims", "Sighash policy", "Output ownership"];
      const tray = node(TRAY(), A.belt[0]);
      tray.visible = false;
      const done = () => S.t >= 0 ? Math.min(4, Math.floor(S.t / 0.8)) : S.n ? 4 : 0;
      const con = show("psbt", A.console, 0.86, 0.54, 620, (s) => {
        head(s, "PSBT INSPECTOR", S.t >= 0 ? "Inspecting…" : !S.n ? "Ready" : S.bad ? "ISSUES FOUND" : "CHECKS COMPLETE");
        CHECKS.forEach((c, i) => { const ok = i < done(), wrong = ok && S.bad && i === 3; line(s, c, 0.4 + i * 0.105, 0.05, ok ? UI.fg : UI.faint, SANS); line(s, !ok ? "…" : wrong ? "Problem found" : "Completed", 0.4 + i * 0.105, 0.05, !ok ? UI.faint : wrong ? UI.red : UI.green, SANS, "right"); });
        line(s, "It never signs.", 0.93, 0.05, UI.muted, SANS);
      }, -0.42);
      const wall = show("psbt", A.wall, 3.6, 1.98, 290, (s) => {
        head(s, "PSBT INSPECTOR", "See what's in a transaction");
        const { g, W, H } = s, card = (x, y, label, value, tone) => {
          g.fillStyle = UI.panel; g.fillRect(x, y, W * 0.26, H * 0.17); g.fillStyle = tone; g.fillRect(x, y, W * 0.008, H * 0.17);
          g.textAlign = "left"; g.fillStyle = UI.muted; fit(g, label, H * 0.045, SANS, W * 0.225, ""); g.fillText(label, x + W * 0.022, y + H * 0.062);
          g.fillStyle = UI.fg; g.font = `600 ${H * 0.068}px ${MONO}`; g.fillText(value, x + W * 0.022, y + H * 0.14);
        };
        if (S.n) {
          card(W * 0.05, H * 0.33, "input 0", "0.5000", UI.faint); card(W * 0.05, H * 0.53, "input 1", "0.2500", UI.faint);
          card(W * 0.38, H * 0.33, "payment", "0.6000", UI.accent); card(W * 0.38, H * 0.53, S.bad ? "change · not yours" : "change · yours", "0.1495", done() < 4 ? UI.faint : S.bad ? UI.red : UI.green);
          g.strokeStyle = UI.faint; g.lineWidth = 3;
          for (const y0 of [0.415, 0.615]) for (const y1 of [0.415, 0.615]) { g.beginPath(); g.moveTo(W * 0.31, H * y0); g.bezierCurveTo(W * 0.35, H * y0, W * 0.34, H * y1, W * 0.38, H * y1); g.stroke(); }
          line(s, "fee 0.0005", 0.8, 0.05, UI.muted);
          const over = S.t < 0 || done() === 4;
          if (over) {
            g.fillStyle = S.bad ? UI.red : UI.green; g.fillRect(W * 0.69, H * 0.33, W * 0.26, H * 0.37); g.fillStyle = UI.bg; g.textAlign = "center";
            (S.bad ? ["ISSUES", "FOUND"] : ["LISTED CHECKS", "COMPLETE"]).forEach((w, i) => { fit(g, w, H * 0.066, SANS, W * 0.23, "700"); g.fillText(w, W * 0.82, H * (0.5 + i * 0.09)); });
          }
          line(s, over ? S.bad ? "If you expected change, do not sign." : "Completed means only that the named check ran." : "Amounts are the PSBT's own claims.", 0.92, 0.05, over && S.bad ? UI.red : UI.muted, SANS);
        } else line(s, "Press Inspect at the console to send a transaction down the line.", 0.55, 0.055, UI.muted, SANS);
      });
      spot("psbt", front(A.console), 1.25, "INSPECT", "inspect a transaction", () => { if (S.t >= 0) return true; S.t = 0; S.n++; S.bad = S.n % 2 === 0; S.step = 0; tray.visible = true; con.dirty = wall.dirty = true; say("beep", A.console); return true; });
      ticks.push((dt) => {
        if (S.t < 0) return;
        S.t += dt;
        const k = Math.min(1, S.t / 3.4);
        tray.position.x = A.belt[0].x + (A.belt[1].x - A.belt[0].x) * k; tray.position.z = A.belt[0].z + (A.belt[1].z - A.belt[0].z) * k;
        if (done() !== S.step) { S.step = done(); con.dirty = wall.dirty = true; say("tick", A.wall); }
        if (S.t < 3.6) return;
        S.t = -1; tray.visible = false; con.dirty = wall.dirty = true; say(S.bad ? "warn" : "pass", A.wall);
        hud.toast(S.bad ? "ISSUES FOUND: the change goes to an address that is not yours. Do not sign." : "LISTED CHECKS COMPLETE. That means only that each check ran.");
      });
      resets.push(() => { S.t = -1; S.n = 0; S.bad = false; tray.visible = false; con.dirty = wall.dirty = true; });
      peeks.psbt = () => ({ runs: S.n, bad: S.bad, busy: S.t >= 0 });
    }

    // 07: a press decodes an example invoice: its fields come off the instrument one peak at a time.
    if (made.lightning) {
      const A = made.lightning.A, S = { t: -1, n: 0, step: 0 }, FIELDS = [["network", "lnbc · Bitcoin"], ["amount", "21,000 sats"], ["description", "bananas"], ["payment hash", "shown in full"], ["node", "recovered from the signature"], ["expiry", "1 hour"]];
      const shown = () => S.t >= 0 ? Math.min(6, Math.floor(S.t / 0.5)) : S.n ? 6 : 0;
      const con = show("lightning", A.console, 0.86, 0.54, 620, (s) => {
        head(s, "LIGHTNING", "Decode an invoice");
        line(s, S.t >= 0 ? "Decoding…" : S.n ? "Decoded" : "Paste or scan, then Decode", 0.42, 0.06, S.n ? UI.orange : UI.fg, SANS);
        line(s, `${shown()} of 6 fields read`, 0.56, 0.075);
        bar(s, 0.62, shown() / 6);
        line(s, "It never pays, creates or sends anything.", 0.82, 0.048, UI.muted, SANS);
        line(s, "An example invoice: not a real payment.", 0.93, 0.045, UI.faint, SANS);
      }, -0.42);
      const wall = show("lightning", A.wall, 3.5, 1.925, 290, (s) => {
        head(s, "DECODE", "What is in an invoice");
        const { g, W, H } = s, n = shown(), base = H * 0.76;
        g.strokeStyle = UI.faint; g.lineWidth = 2; g.beginPath(); g.moveTo(W * 0.05, base); g.lineTo(W * 0.95, base); g.stroke();
        FIELDS.forEach(([label, value], i) => {
          if (i >= n) return;
          const x = W * (0.12 + i * 0.152), hgt = H * (0.2 + ((i * 37) % 23) / 100);
          g.fillStyle = UI.orange; g.beginPath(); g.moveTo(x - W * 0.035, base); g.quadraticCurveTo(x, base - hgt * 2, x + W * 0.035, base); g.fill();
          g.textAlign = "center"; g.fillStyle = UI.fg; g.font = `700 ${H * 0.032}px ${SANS}`; g.fillText(label.toUpperCase(), x, base + H * 0.055);
          g.fillStyle = UI.muted; g.font = `${H * 0.032}px ${SANS}`; rowsOf(g, value, W * 0.135).forEach((row, k) => g.fillText(row, x, base + H * (0.103 + k * 0.042)));
        });
        if (!n) line(s, "Press Decode at the console.", 0.55, 0.055, UI.muted, SANS);
      });
      spot("lightning", front(A.console), 1.25, "DECODE", "decode an example invoice", () => { if (S.t >= 0) return true; S.t = 0; S.n++; S.step = 0; con.dirty = wall.dirty = true; say("beep", A.console); return true; });
      ticks.push((dt) => {
        if (S.t < 0) return;
        S.t += dt;
        if (shown() !== S.step) { S.step = shown(); con.dirty = wall.dirty = true; say("tick", A.wall); }
        if (S.t >= 3.2) { S.t = -1; con.dirty = wall.dirty = true; say("pass", A.wall); hud.toast("Decoded: who you would pay, how much, and until when. Nothing was paid."); }
      });
      resets.push(() => { S.t = -1; S.n = 0; con.dirty = wall.dirty = true; });
      peeks.lightning = () => ({ runs: S.n, busy: S.t >= 0 });
    }

    // 08: a press checks the wallet file: every freezer's lamp goes amber as its record is read, then green.
    if (made.core) {
      const A = made.core.A, S = { t: -1, n: 0, at: -1 }, CHECKS = ["Network", "Client version", "Wallet flags", "Descriptor checksums", "Ranges", "Private keys match public"];
      const lamps = A.lamps.map((at) => node(LAMP("off"), at)), light = () => lamps.forEach((n, i) => { n.geometry = LAMP(S.t < 0 ? S.n ? "green" : "off" : i < S.at ? "green" : i === S.at ? "amber" : "off"); });
      const con = show("core", A.console, 0.86, 0.54, 620, (s) => {
        head(s, "BITCOIN CORE", S.t >= 0 ? "Checking wallet.dat…" : S.n ? "ALL CHECKS PASSED" : "Check a wallet file");
        const n = S.t >= 0 ? Math.floor((S.at + 1) / 2) : S.n ? 6 : 0;
        CHECKS.forEach((c, i) => { line(s, c, 0.38 + i * 0.082, 0.045, i < n ? UI.fg : UI.faint, SANS); line(s, i < n ? "pass" : "…", 0.38 + i * 0.082, 0.045, i < n ? UI.green : UI.faint, SANS, "right"); });
        line(s, "Passed means the records agree with each other.", 0.95, 0.04, UI.muted, SANS);
      }, -0.42);
      spot("core", front(A.console), 1.25, "CHECK", "check the wallet file", () => { if (S.t >= 0) return true; S.t = 0; S.at = -1; S.n++; light(); con.dirty = true; say("beep", A.console); return true; });
      ticks.push((dt) => {
        if (S.t < 0) return;
        S.t += dt;
        const at = Math.min(lamps.length, Math.floor(S.t / 0.28));
        if (at !== S.at) { S.at = at; light(); con.dirty = true; if (at < lamps.length) say("tick", A.lamps[at]); }
        if (at >= lamps.length) { S.t = -1; light(); con.dirty = true; say("pass", A.console); hud.toast("ALL CHECKS PASSED. Passed means only that the file's records agree with each other."); }
      });
      resets.push(() => { S.t = -1; S.n = 0; S.at = -1; light(); con.dirty = true; });
      peeks.core = () => ({ runs: S.n, busy: S.t >= 0 });
    }

    // 09: a press derives the next child: the robot fills its well, and the screen shows the parent's picture beside
    // the child's. Ask for an index again and the same child comes back.
    if (made.bip85) {
      const A = made.bip85.A, S = { index: -1, t: 1, made: 0 }, wells = A.wells.map((at) => node(CAP("off"), at)), headN = node(HEAD(), A.head);
      const pic = (text) => { const p = BL.lifehash ? BL.lifehash.make(text) : null; return p && p.colors ? p : null; }, parent = pic("entropylab clean room · parent"), kids = [];
      const tile = (s, p, x, y, size) => { const { g } = s; if (!p) { g.fillStyle = UI.panel; g.fillRect(x, y, size, size); return; } const c = size / p.width; for (let j = 0; j < p.height; j++) for (let i = 0; i < p.width; i++) { const o = (j * p.width + i) * 3; g.fillStyle = `rgb(${p.colors[o]},${p.colors[o + 1]},${p.colors[o + 2]})`; g.fillRect(x + i * c, y + j * c, c + 0.6, c + 0.6); } };
      const con = show("bip85", A.console, 0.86, 0.54, 620, (s) => {
        head(s, "BIP-85 STATION", "Child seeds from a parent key");
        line(s, "Application 39 · 24 words", 0.42, 0.055, UI.muted, SANS);
        line(s, `m/83696968'/39'/0'/24'/${Math.max(0, S.index)}'`, 0.56, 0.07);
        line(s, S.index < 0 ? "Press to derive child 0" : `Child ${S.index}`, 0.72, 0.075, UI.orange);
        line(s, "Same parent, same index: the same child.", 0.88, 0.048, UI.muted, SANS);
      }, -0.42);
      const print = show("bip85", A.print, 2.1, 1.155, 320, (s) => {
        head(s, "ONE PARENT", S.index < 0 ? "Many children" : `Child ${S.index}`);
        const { W, H } = s, size = H * 0.48;
        tile(s, parent, W * 0.08, H * 0.36, size);
        if (S.index >= 0) { if (!kids[S.index]) kids[S.index] = pic(`entropylab clean room · child ${S.index}`); tile(s, kids[S.index], W * 0.92 - size, H * 0.36, size); }
        s.g.fillStyle = S.index < 0 ? UI.faint : UI.orange; s.g.font = `700 ${H * 0.16}px ${MONO}`; s.g.textAlign = "center"; s.g.fillText("→", W / 2, H * 0.66);
        line(s, "Parent", 0.95, 0.052, UI.fg, SANS); line(s, S.index < 0 ? "Child" : `Index ${S.index}`, 0.95, 0.052, S.index < 0 ? UI.faint : UI.fg, SANS, "right");
      });
      spot("bip85", front(A.console), 1.25, "DERIVE", "derive the next child", () => { if (S.t < 1) return true; S.index = (S.index + 1) % 10; S.t = 0; S.made++; con.dirty = print.dirty = true; say("beep", A.console); say("servo", A.head); if (S.made === 11) hud.toast("Child 0 again: the same parent and index always give the same child."); return true; });
      ticks.push((dt) => {
        if (S.t >= 1) return;
        S.t = Math.min(1, S.t + dt / 1.1);
        const to = A.wells[S.index], k = Math.min(1, S.t / 0.55), dip = S.t > 0.55 ? Math.sin((S.t - 0.55) / 0.45 * Math.PI) : 0;
        headN.position.x += (to.x - headN.position.x) * Math.min(1, k * 0.35 + 0.05); headN.position.z += (to.z - headN.position.z) * Math.min(1, k * 0.35 + 0.05); headN.position.y = A.head.y - dip * 0.34;
        if (S.t >= 0.8 && wells[S.index].geometry !== CAP("receive")) { wells[S.index].geometry = CAP("receive"); say("drop", A.wells[S.index]); }
      });
      resets.push(() => { S.index = -1; S.t = 1; S.made = 0; wells.forEach((n) => { n.geometry = CAP("off"); }); headN.position.x = A.head.x; headN.position.z = A.head.z; headN.position.y = A.head.y; con.dirty = print.dirty = true; });
      peeks.bip85 = () => ({ index: S.index, made: S.made });
    }

    // 10: a press sends a payment: a parcel goes through the hatch and lands in a tote of its own, never the same one.
    if (made.privacy) {
      const A = made.privacy.A, S = { n: 0, t: -1 }, totes = A.totes.map((at) => node(TOTE("off"), at)), parcel = node(PARCEL(), A.from);
      parcel.visible = false;
      node(PLATE("sp"), A.plate);
      const con = show("privacy", A.console, 0.86, 0.54, 620, (s) => {
        head(s, "SP STATION", "Silent Payments, offline");
        line(s, "One address, published once.", 0.42, 0.055, UI.muted, SANS);
        line(s, `${S.n} payment${S.n === 1 ? "" : "s"} sent`, 0.57, 0.075);
        line(s, `${Math.min(S.n, 12)} different address${S.n === 1 ? "" : "es"} on chain`, 0.7, 0.075, UI.orange);
        line(s, "No chain. No network.", 0.9, 0.05, UI.muted, SANS);
      }, -0.42);
      spot("privacy", front(A.console), 1.25, "SEND", "send a payment to the one address", () => { if (S.t >= 0) return true; S.t = 0; parcel.visible = true; say("beep", A.console); say("door", A.hatch, 0.6); return true; });
      ticks.push((dt) => {
        if (S.t < 0) return;
        S.t += dt;
        const to = A.totes[S.n % 12], k = Math.min(1, S.t / 0.8), j = Math.max(0, Math.min(1, (S.t - 0.8) / 0.9)), mx = A.from.x + (A.hatch.x - A.from.x) * k, mz = A.from.z + (A.hatch.z - A.from.z) * k;
        parcel.position.x = mx + (to.x - mx) * j; parcel.position.z = mz + (to.z - mz) * j; parcel.position.y = A.from.y + (A.hatch.y - A.from.y) * k + (to.y + 0.5 - A.hatch.y) * j;
        if (S.t < 1.7) return;
        say("drop", to); totes[S.n % 12].geometry = TOTE("on"); S.n++; S.t = -1; parcel.visible = false; con.dirty = true;
        if (S.n === 1) hud.toast("It landed on an address of its own. Send another: the address published is the same, the one on chain is new.");
      });
      resets.push(() => { S.n = 0; S.t = -1; parcel.visible = false; totes.forEach((n) => { n.geometry = TOTE("off"); }); con.dirty = true; });
      peeks.privacy = () => ({ sent: S.n, busy: S.t >= 0 });
    }

    // 11: a press starts the Workers grinding for a prefix, two characters then three by turns; the count climbs until
    // one of them finds it. A demonstration: nothing is hashed and no address is made.
    if (made.vanity) {
      const A = made.vanity.A, S = { on: false, tries: 0, need: 0, chars: 3, found: 0, spin: 0, shown: 0 }, rotors = A.rotors.map((at) => node(ROTOR(), at));
      const fmt = (n) => Math.floor(n).toLocaleString("en-US");
      const con = show("vanity", A.console, 0.86, 0.54, 620, (s) => {
        head(s, "VANITY", S.on ? "Grinding…" : S.found ? "Match found" : "Grind a vanity address");
        line(s, `bc1q + ${"oog".slice(0, S.chars)}`, 0.44, 0.08, UI.orange);
        line(s, `${fmt(S.on ? S.tries : S.found)} tries`, 0.6, 0.075);
        line(s, `About ${fmt(Math.pow(32, S.chars))} expected for ${S.chars} characters`, 0.74, 0.045, UI.muted, SANS);
        line(s, "Generates no new entropy.", 0.86, 0.048, UI.muted, SANS);
        line(s, "A demonstration: no address is made here.", 0.95, 0.04, UI.faint, SANS);
      }, -0.42);
      const wall = show("vanity", A.wall, 3.5, 1.925, 290, (s) => {
        head(s, "VANITY FORMULA", "Prefix + Custom chars = Vanity Prefix");
        const { g, W, H } = s, cell = (x, w, label, value, tone) => { g.fillStyle = UI.panel; g.fillRect(W * x, H * 0.34, W * w, H * 0.2); g.fillStyle = tone; g.fillRect(W * x, H * 0.34, W * w, H * 0.02); g.textAlign = "left"; g.fillStyle = UI.muted; g.font = `${H * 0.04}px ${SANS}`; g.fillText(label, W * (x + 0.02), H * 0.41); g.fillStyle = UI.fg; g.font = `600 ${H * 0.07}px ${MONO}`; g.fillText(value, W * (x + 0.02), H * 0.5); };
        cell(0.05, 0.22, "Prefix", "bc1q", UI.faint); cell(0.31, 0.22, "Custom chars", "oog".slice(0, S.chars), UI.orange); cell(0.57, 0.38, "Vanity Prefix", `bc1q${"oog".slice(0, S.chars)}…`, UI.green);
        line(s, `${fmt(S.on ? S.tries : S.found)} tries`, 0.7, 0.085, S.on ? UI.fg : S.found ? UI.green : UI.faint);
        line(s, "8 Workers · 2,048 rounds a try", 0.7, 0.05, UI.muted, SANS, "right");
        line(s, S.on ? "Each free character multiplies the work by about 32." : S.found ? "A match: write the passphrase down with the seed." : "Press Grind at the console.", 0.86, 0.05, UI.muted, SANS);
        line(s, "A demonstration: nothing is hashed and no address is made.", 0.95, 0.04, UI.faint, SANS);
      });
      spot("vanity", front(A.console), 1.25, "GRIND", "start the Workers grinding", () => {
        if (S.on) return true;
        S.chars = S.chars === 2 ? 3 : 2; S.tries = S.found = S.shown = 0;
        S.need = Math.max(1, Math.min(Math.pow(32, S.chars) * 4, Math.ceil(-Math.log(1 - Math.random()) * Math.pow(32, S.chars))));
        S.on = true; con.dirty = wall.dirty = true; say("beep", A.console);
        return true;
      });
      ticks.push((dt) => {
        S.spin += ((S.on ? 1 : 0) - S.spin) * Math.min(1, dt * 2.5);
        if (S.spin > 0.002) for (let i = 0; i < rotors.length; i++) rotors[i].rotation.y += dt * S.spin * (34 + i * 3);
        if (!S.on) return;
        S.tries += dt * (S.chars === 2 ? 420 : 11000);
        if (S.tries - S.shown > (S.chars === 2 ? 40 : 1000)) { S.shown = S.tries; con.dirty = wall.dirty = true; }
        if (S.tries < S.need) return;
        S.on = false; S.found = S.need; con.dirty = wall.dirty = true; say("pass", A.wall);
        hud.toast(`A match after ${fmt(S.need)} tries. Each extra character multiplies the work by about 32.`);
      });
      resets.push(() => { S.on = false; S.tries = S.found = 0; S.chars = 3; con.dirty = wall.dirty = true; });
      peeks.vanity = () => ({ on: S.on, tries: S.tries, found: S.found, chars: S.chars, need: S.need });
      grindOf = () => S.spin; grindAt = { x: made.vanity.F.x, z: made.vanity.F.z };
    }

    // 12: End Session. A press wipes every station in the lab back to how it began, and the autoclave lets off steam.
    if (made.journal) {
      const A = made.journal.A, S = { ended: 0, t: 0 };
      const con = show("journal", A.console, 0.86, 0.54, 620, (s) => {
        head(s, "ENTROPY JOURNAL", "Notes · Keys · Session");
        line(s, "Lives only in the page's memory.", 0.42, 0.055, UI.fg, SANS);
        line(s, "Nothing is saved unless you download it.", 0.54, 0.05, UI.muted, SANS);
        line(s, S.ended ? `Session ended ${S.ended} time${S.ended === 1 ? "" : "s"}` : "End Session", 0.72, 0.075, UI.orange);
        line(s, "Wipes with 0x55, 0xAA, 0xFF, then zero.", 0.86, 0.048, UI.muted, SANS);
        line(s, "Here it wipes every station in the lab.", 0.95, 0.042, UI.faint, SANS);
      }, -0.42);
      spot("journal", front(A.console), 1.25, "END SESSION", "end the session and wipe every station", () => {
        reset(); S.ended++; S.t = 1.4; con.dirty = true; say("seal", A.steam); say("steam", A.steam);
        hud.toast("End Session: every station in the lab is wiped. Nothing was saved.");
        return true;
      });
      ticks.push((dt) => { if (S.t <= 0) return; S.t -= dt; if (steam) steam(A.steam.x, A.steam.y, A.steam.z); });
      peeks.journal = () => ({ ended: S.ended });
    }

    // ---- every other piece of a station: what a visitor or a member of staff can work ---------------------------
    // Each answers with a part of its own (a valve wheel and the level it moves, a drive that spins, a lid, a tray
    // that shakes, a cart that rolls, a row of lights), a sound where it is, and a reading for the visitor who worked
    // it (`press(quiet)` leaves the reading out and plays the sound low, for the staff). A piece its bay runs as its
    // demonstration runs that. `sx, sz` is where to stand to work it, clear of everything for a body's breadth out
    // along its front, and `face` the way to face it from there; `pick` the node a pointer finds it by.
    const BODY = 0.5, tell = (text) => hud.toast(text), near1 = { x: 0, z: 0 };
    const bayOf = {};
    for (const b of BAYS) bayOf[b.id] = b;
    // Clear floor for a body `r` round: on the lab floor and touching nothing (come from nowhere, so a place inside
    // something is never taken for one already stood in).
    const clear = (x, z, r = BODY) => CM.supportAt(x, z, 0) === 0 && CM.clearAt(x, z, 0, r, 1e6, 1e6);
    const FRONT = [0];
    const standAt = (id, at, dirs, out) => {
      const b = bayOf[id];
      for (const dir of dirs) {
        const a = at.turn + dir, dx = Math.sin(a), dz = Math.cos(a);
        for (let d = 0.3; d <= 1.9; d += 0.05) {
          const x = at.x + dx * d, z = at.z + dz * d;
          if (Math.abs(x - b.x) > b.hw - 0.1 || Math.abs(z - b.z) > b.hd - 0.1) break;
          if (clear(x, z)) { out.x = x + dx * 0.05; out.z = z + dz * 0.05; return true; }
        }
      }
      return false;
    };
    // The nearest of a bay's own consoles and posts that does something (a console that only opens the lesson last).
    const mainOf = (id, x, z) => {
      const list = mains[id];
      if (!list) return null;
      let best = null, most = Infinity;
      for (let i = 0; i < list.length; i++) { const s = list[i], d = Math.hypot(s.x - x, s.z - z) + (s.learn ? 100 : 0); if (d < most) { most = d; best = s; } }
      return best;
    };
    // A row of lights: at rest only its middle one is in the graph, dark; run, they all show and light in turn.
    const chaseOf = (it, on) => {
      const out = [], geo = it.flat ? TILE : LED, c = Math.cos(it.chase.turn), sn = Math.sin(it.chase.turn), mid = it.count >> 1;
      for (let i = 0; i < it.count; i++) { const n = node(geo("off"), { x: it.chase.x + c * i * it.step, y: it.chase.y, z: it.chase.z - sn * i * it.step, turn: it.chase.turn }); n.visible = i === mid; out.push(n); }
      return { pick: out[mid], light: (n) => { for (let i = 0; i < out.length; i++) { out[i].geometry = geo(i < n ? on : "off"); out[i].visible = n > 0 || i === mid; } } };
    };
    const equip = (id, it) => {
      const W = it.say || WORK[it.kind];
      if (!W) return;
      const at = it.at, S = { t: -1, for: 0 }, stood = standAt(id, at, it.dirs || FRONT, near1);
      const item = { id, kind: it.kind, label: W[0], tip: W[1], name: W[2], x: at.x, y: at.y, z: at.z, sx: stood ? near1.x : at.x, sz: stood ? near1.z : at.z, stand: stood, reach: stood ? 0.9 : 1.35,
        face: 0, demo: !!it.demo, seat: null, pick: null, press: null, busy: () => S.t >= 0 };
      item.face = Math.atan2(at.x - item.sx, at.z - item.sz);
      if (!stood) item.face = at.turn + Math.PI;
      const begin = (seconds, cue, quiet, loud = 0.8) => { if (S.t >= 0) return false; S.t = 0; S.for = seconds; say(cue, at, quiet ? loud * 0.35 : loud); return true; };
      const ends = (fn) => { resets.push(() => { S.t = -1; fn(); }); };
      const mist = (p, n, vy, spread = 0.12) => { if (puff) for (let i = 0; i < n; i++) puff(p.x + (Math.random() - 0.5) * spread, p.y, p.z + (Math.random() - 0.5) * spread, (Math.random() - 0.5) * 0.3, vy * (0.6 + Math.random() * 0.8), (Math.random() - 0.5) * 0.3, 0.9 + Math.random() * 0.5); };
      if (it.demo) {
        item.press = (quiet) => { const main = mainOf(id, item.x, item.z); return quiet || !main ? true : main.press(); };
      } else if (it.kind === "tank") {
        // A hand wheel on the tank's front: a turn of it fills the tank or draws it down, and the sight glass follows.
        const wheel = node(WHEELV(), it.wheel), level = node(LEVEL(), it.level);
        wheel.scale.x = wheel.scale.y = wheel.scale.z = 0.65;
        S.fill = S.to = it.fill; level.scale.y = Math.max(0.001, it.span * S.fill); item.pick = wheel;
        item.press = (quiet) => {
          if (!begin(2.6, "valve", quiet, 1)) return true;
          S.to = S.to > 0.5 ? 0.2 + Math.random() * 0.14 : 0.62 + Math.random() * 0.26;
          if (!quiet) tell(`Valve open: ${S.to > S.fill ? "filling" : "drawing down"} to ${Math.round(S.to * 100)}%.`);
          return true;
        };
        ticks.push((dt) => {
          if (S.t < 0) return;
          S.t += dt;
          wheel.rotation.z += dt * 6 * Math.sin(Math.min(1, S.t / S.for) * Math.PI) * (S.to > S.fill ? 1 : -1);
          S.fill += (S.to - S.fill) * Math.min(1, dt * 1.6); level.scale.y = Math.max(0.001, it.span * S.fill);
          if (S.t >= S.for) S.t = -1;
        });
        ends(() => { S.fill = S.to = it.fill; level.scale.y = Math.max(0.001, it.span * S.fill); });
      } else if (it.kind === "bioreactor") {
        // Its agitator's drive on top spins up and winds down, and its exhaust filter breathes.
        const fan = node(SPINNER(), it.spinner);
        item.pick = fan;
        item.press = (quiet) => { if (!begin(5.5, "servo", quiet, 1)) return true; if (!quiet) tell(`Agitator on: ${90 + Math.floor(Math.random() * 60)} rpm, 37.0 °C, pH 7.1.`); return true; };
        ticks.push((dt) => { if (S.t < 0) return; S.t += dt; const k = Math.sin(Math.min(1, S.t / S.for) * Math.PI); fan.rotation.y += dt * 18 * k; if (Math.random() < dt * 5 * k) mist(it.vent, 1, 0.5, 0.2); if (S.t >= S.for) S.t = -1; });
        ends(() => {});
      } else if (it.kind === "dewar" || it.kind === "drum") {
        // The lid lifts and tips back, and is set down again; a dewar breathes cold air while it is open.
        const drum = it.kind === "drum", lid = node(drum ? LID(`${Math.round(it.size * 1000) / 1000}|${it.color}`) : PLUG(String(Math.round(it.size * 1000) / 1000)), it.lid), y0 = lid.position.y;
        const says = drum ? it.color === INK.red ? "Red drum: anything that touched a secret. It is destroyed, never binned." : it.color === INK.yellow ? "Yellow drum: chemical waste, sealed and logged." : "Blue drum: gloves, wipes and wrappers."
          : "Liquid nitrogen at −196 °C. The cloud is only cold air.";
        item.pick = lid;
        item.press = (quiet) => { if (!begin(drum ? 1.9 : 2.8, drum ? "drop" : "steam", quiet, drum ? 0.8 : 0.5)) return true; if (!quiet) tell(says); return true; };
        ticks.push((dt) => {
          if (S.t < 0) return;
          S.t += dt;
          const k = Math.min(1, S.t / 0.4) * Math.min(1, Math.max(0, (S.for - S.t) / 0.4)), e = k * k * (3 - 2 * k);
          lid.position.y = y0 + e * (drum ? 0.14 : 0.24); lid.rotation.x = -e * (drum ? 0.9 : 0.5);
          if (!drum && Math.random() < dt * 14 * e) mist(it.fog, 1, -0.25, 0.3);
          if (S.t >= S.for) { S.t = -1; lid.position.y = y0; lid.rotation.x = 0; }
        });
        ends(() => { lid.position.y = y0; lid.rotation.x = 0; });
      } else if (it.kind === "cart") {
        // It rolls out along its own length and back onto its marks.
        // (away from whoever pushes it)
        const g = groups[id][it.sub], ax = Math.cos(at.turn), az = -Math.sin(at.turn), from = (item.sx - at.x) * ax + (item.sz - at.z) * az < -0.2 ? 1 : -1, dx = ax * from, dz = az * from;
        const tag = node(SPECK(), at);
        item.pick = tag;
        item.press = (quiet) => { if (!g || !begin(2.4, "roll", quiet, 0.7)) return true; if (!quiet) tell("Rolled out, and back onto its marks."); return true; };
        ticks.push((dt) => { if (S.t < 0 || !g) return; S.t += dt; const k = Math.sin(Math.min(1, S.t / S.for) * Math.PI), e = k * k * (3 - 2 * k) * it.slide; g.position.x = dx * e; g.position.z = dz * e; if (S.t >= S.for) { S.t = -1; g.position.x = g.position.z = 0; } });
        ends(() => { if (g) g.position.x = g.position.z = 0; });
      } else if (it.kind === "shaker") {
        // Its tray, and the flasks on it, go round in a small circle.
        const g = groups[id][it.sub], lamp = node(LED("off"), it.led);
        item.pick = lamp;
        item.press = (quiet) => { if (!g || !begin(4.5, "servo", quiet, 0.7)) return true; lamp.geometry = LED("green"); if (!quiet) tell("Orbital shaker: 120 turns a minute. Shuffling, the lab's way."); return true; };
        ticks.push((dt) => { if (S.t < 0 || !g) return; S.t += dt; const k = Math.sin(Math.min(1, S.t / S.for) * Math.PI) * 0.014; g.position.x = Math.cos(S.t * 13) * k; g.position.z = Math.sin(S.t * 13) * k; if (S.t >= S.for) { S.t = -1; g.position.x = g.position.z = 0; lamp.geometry = LED("off"); } });
        ends(() => { if (g) g.position.x = g.position.z = 0; lamp.geometry = LED("off"); });
      } else if (it.kind === "safety") {
        // The eyewash runs from both nozzles for a moment.
        item.press = (quiet) => { if (!begin(1.9, "valve", quiet, 0.7)) return true; if (!quiet) tell("Eyewash tested: both nozzles run clear. It is tested every week, and never blocked."); return true; };
        ticks.push((dt) => {
          if (S.t < 0) return;
          S.t += dt;
          if (puff && S.t < 1.5 && Math.random() < dt * 40) { const s = Math.random() < 0.5 ? -1 : 1, c = Math.cos(at.turn), sn = Math.sin(at.turn); puff(it.spray.x + s * 0.07 * c, it.spray.y, it.spray.z - s * 0.07 * sn, -s * 0.25 * c, 1.1 + Math.random() * 0.4, s * 0.25 * sn, 0.45); }
          if (S.t >= S.for) S.t = -1;
        });
        ends(() => {});
      } else if (it.kind === "stool") {
        // A place to sit: the scene's crew seats the visitor's Ooga on it, and Space gets it up again. Which way it
        // faces, and where it gets up to, are settled once every piece of its bay is known.
        const seat = { x: it.seat.x, y: it.seat.y, z: it.seat.z, ry: at.turn, walkAt: { x: item.sx, z: item.sz }, floor: 0, sitter: null };
        item.seat = seat; item.pick = node(SPECK(), { x: at.x, y: at.y - 0.03, z: at.z, turn: at.turn }); item.sx = at.x; item.sz = at.z; item.reach = 0.8;
        item.press = (quiet) => { if (quiet || !sit) return true; if (sit(seat)) say("tick", at, 0.5); else tell("No room to sit down here."); return true; };
      } else {
        // The pieces that answer with their own small light, or a row of them lit one after another, and a reading.
        const chase = it.chase ? chaseOf(it, "green") : null, tone = it.tone || (it.kind === "scope" || it.kind === "cabinet" ? "amber" : "green");
        const lamp = it.lamp ? node(LAMP("off"), it.lamp) : it.led ? node(LED("off"), it.led) : null, lit = (on) => { if (lamp) lamp.geometry = (it.lamp ? LAMP : LED)(on ? tone : "off"); };
        const weight = it.weight ? node(WEIGHT(), it.weight) : null;
        if (weight) weight.visible = false;
        item.pick = lamp || (chase ? chase.pick : null);
        const n = it.count || 0, READ = it.say ? [W[3], () => W[4]] : {
          bottles: ["tick", () => `Media bottles: ${n} of ${n} labelled, capped and in date.`], tubes: ["tick", () => `Rack scanned: ${n * 2} tubes, each in its numbered place.`],
          flask: ["tick", () => "Culture flask: clear and even. Nothing growing that should not be."], balance: ["beep", () => `Balance: ${(8 + Math.random() * 40).toFixed(3)} g, tared with the shield down.`],
          scope: ["beep", () => "In focus. Look before you trust."], cabinet: ["valve", () => "Airflow on. The cabinet's air curtain keeps the work clean."],
          freezer: ["seal", () => `Freezer: −${(79.4 + Math.random() * 1.2).toFixed(1)} °C, door sealed.`], incubator: ["beep", () => `Incubator: ${(36.9 + Math.random() * 0.2).toFixed(1)} °C, 5.0% CO2.`],
          gases: ["valve", () => `Regulator: ${Math.round(120 + Math.random() * 60)} bar left in the cylinder.`]
        }[it.kind];
        const seconds = chase && n > 1 ? 0.5 + n * 0.16 : 2.6;
        item.press = (quiet) => { if (!begin(seconds, READ[0], quiet)) return true; lit(true); if (weight) weight.visible = true; if (!quiet) tell(READ[1]()); return true; };
        ticks.push((dt) => {
          if (S.t < 0) return;
          S.t += dt;
          if (chase) chase.light(n > 1 ? Math.floor(S.t / 0.16) + 1 : 1);
          if (it.fog && S.t < 1.3 && Math.random() < dt * 9) mist(it.fog, 1, 0.15, 0.6);
          if (it.air && Math.random() < dt * 12) mist(it.air, 1, -0.9, 0.9);
          if (S.t >= S.for) { S.t = -1; lit(false); if (chase) chase.light(0); if (weight) weight.visible = false; }
        });
        ends(() => { lit(false); if (chase) chase.light(0); if (weight) weight.visible = false; });
      }
      if (!item.pick) item.pick = node(SPECK(), { x: at.x - Math.sin(at.turn) * 0.2, y: at.y, z: at.z - Math.cos(at.turn) * 0.2, turn: at.turn });
      items.push(item);
    };
    for (const id in made) for (const it of made[id].items) equip(id, it);
    // A stool faces what it stands at, the nearest other piece of its bay, and its sitter gets up behind it or to
    // whichever side is clear.
    for (const it of items) {
      if (!it.seat) continue;
      let ry = it.seat.ry, most = 2.4;
      for (const o of items) { if (o.seat || o.id !== it.id) continue; const d = Math.hypot(o.x - it.x, o.z - it.z); if (d < most) { most = d; ry = Math.atan2(o.x - it.x, o.z - it.z); } }
      it.seat.ry = ry;
      for (const a of [Math.PI, Math.PI / 2, -Math.PI / 2, 0]) { const x = it.x + Math.sin(ry + a) * 0.62, z = it.z + Math.cos(ry + a) * 0.62; if (clear(x, z, 0.45)) { it.seat.walkAt.x = x; it.seat.walkAt.z = z; break; } }
    }

    // One screen is painted a frame, when what it shows has changed.
    let turnAt = 0;
    const update = (dt) => {
      for (let i = 0; i < ticks.length; i++) ticks[i](dt);
      for (let k = 0; k < screens.length; k++) {
        const s = screens[(turnAt + k) % screens.length];
        if (!s.dirty) continue;
        s.dirty = false; s.paint(s); s.geo.imageSurface.version++;
        turnAt = (turnAt + k + 1) % screens.length;
        break;
      }
    };
    // What a walker at (x, z) with its feet on the lab floor can work: the nearest console, post or piece within its
    // reach; and anywhere else inside a bay's lines that bay's own demonstration, so Space works wherever a visitor
    // stands in a station.
    const near = (x, z, feet) => {
      if (feet > 0.4) return null;
      let best = null, most = Infinity;
      for (let i = 0; i < spots.length; i++) { const s = spots[i], d = Math.hypot(s.x - x, s.z - z); if (d < s.reach && d < most) { most = d; best = s; } }
      for (let i = 0; i < items.length; i++) { const s = items[i], d = Math.hypot(s.sx - x, s.sz - z); if (d < s.reach && d < most) { most = d; best = s; } }
      if (best) return best;
      for (let i = 0; i < BAYS.length; i++) { const b = BAYS[i]; if (Math.abs(x - b.x) < b.hw && Math.abs(z - b.z) < b.hd) return mainOf(b.id, x, z); }
      return null;
    };
    const reset = () => { for (const fn of resets) fn(); };
    const liveGeometry = (set) => { for (const key of ["green", "red", "amber", "off"]) { set.add(LAMP(key)); set.add(LED(key)); set.add(TILE(key)); } for (const key of ["off", "receive", "change"]) set.add(CAP(key)); for (const key of ["off", "on"]) set.add(TOTE(key)); };
    // What each station's demonstration stands at, for a check.
    const state = () => { const out = {}; for (const id in peeks) out[id] = peeks[id](); return out; };
    return { nodes, floors, blocks, spots, picks, items, near, mainOf, clear, update, reset, state, liveGeometry, furnished: Object.keys(made), grindAt, get grind() { return grindOf ? grindOf() : 0; } };
  };
  /** Every station's boxes for the floor: what its equipment keeps walkers off. */
  const blocks = () => { const out = [], made = build(); for (const id in made) for (const b of made[id].blocks) out.push(b); return out; };
  BL.cleanroomStations = { build, blocks, create, frameOf };
})();
