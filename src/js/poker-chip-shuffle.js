// The Ember Den's one-handed chip shuffle: a seated player riffles two short stacks of their own chips together under
// their palm, splits the pile and goes again, whenever they like while seated, until they stop it or stand up.
// It builds on the room's chips (poker-chips.js: their `geometry`, colours and `spread`), the table sounds
// (poker-hud.js `tableSound`) and the seated look's reach (poker-tells.js `peek`); it adds no message: a shuffle goes to
// the room as one bit of the pose (`BIT` of the visual flags, as a peek's `PEEK_BIT`), so everyone in the room, seated
// or walking the floor, sees and hears it at that chair, and a page from before it ignores the bit.
//
// The motion is a real one-handed shuffle's (LOOP 2.70 s, `D` its five phases): grip, lean (the stacks' inner edges are
// lifted, each tipping LEAN outward), riffle (one chip a STAGGER, about 0.059 s, from the bottom, finger side first and
// then each side in turn, each coming to rest level with its inner rim on the other side's last chip, so the two columns
// mesh upright), push (they slide into each other as one pile), split (the top half to the thumb side). No chip cuts another, and
// it is a real out-shuffle: the colours mix and come back. Sizes are the chip's own before CARD_K (`R`, `H`), scaled by it where they are placed. `solve(tau, L, Rr, out)`
// writes each merged slot's centre and tilt at `tau` of a loop into `out` (4 numbers a slot) and allocates nothing;
// `events(from, to, fn)` calls `fn(kind)` for each chip landing ("shuffle") or squaring tap ("square") in that stretch
// of a loop. Both load in Node with no other module.
//
// `create(opts)` is the room's: one state a chair (on, its time, its colours and order), a pool of SLOTS sets of 2N
// chip nodes for the chairs drawn (the visitor's own first), sound at the table the visitor hears, and the left hand palm
// down over the chips while they are drawn. `want(k, on, now)` starts or stops chair k, at most once every HOLD seconds
// whichever way, so a flapping bit or a key held down floods neither the room nor the sound; `drop(k)` stops it at once
// for a chair that changed hands; `yield(cave, k)` gives the fist back to an emote or a tell. Nothing allocates past
// `create`.
(() => {
  "use strict";
  const BL = window.BL;
  const N = 5, T = 2 * N, R = 0.17, H = 0.055, GAP = 0.012, LEAN = 0.3, INTER = 0.05;
  const D = Object.freeze([0.30, 0.35, 0.80, 0.55, 0.70]), B = Object.freeze([0, 0.30, 0.65, 1.45, 2.00, 2.70]), LOOP = B[5];
  const DUR = D[2] * 0.3, STAGGER = (D[2] * 0.96 - DUR) / (T - 1);
  // The pose's visual flags (crew.js `visualState` v[3]): 64 is the seated peek (scene-poker.js PEEK_BIT); 128 is free.
  const BIT = 128, HOLD = 0.6;
  // Each chip lands as its hop comes down (`LANDS`), the pile is tapped square twice (`TAPS`) and the top half is set
  // down at the split's end (`SET`).
  const LANDS = Float32Array.from({ length: T }, (_, k) => B[2] + k * STAGGER + DUR * 0.92);
  const TAPS = Float32Array.of(B[3] + 0.36, B[3] + 0.48), SET = B[4] + D[4] * 0.92;
  const clamp01 = x => x < 0 ? 0 : x > 1 ? 1 : x;
  const smooth = u => { u = clamp01(u); return u * u * (3 - 2 * u); };
  const sstep = (a, b, x) => smooth((x - a) / (b - a));
  // Scratch for `solve`: each chip's eased drop and its share of the held stack's slide down after it.
  const E = new Float32Array(T), SP = new Float32Array(T);
  // Every merged slot's centre (x across the stacks, the thumb side -x; y up from the felt; z) and tilt about z at `tau`
  // seconds into a loop, written into `out` (4 numbers a slot, bottom first). `L` and `Rr` are the thumb side's and the
  // finger side's chip ids, bottom first (N each); slot k is the finger side's chip k / 2 when k is even, the thumb side's when odd.
  const solve = (tau, L, Rr, out) => {
    let ph = 4;
    for (let i = 0; i < 5; i++) if (tau < B[i + 1]) { ph = i; break; }
    const u = clamp01((tau - B[ph]) / D[ph]);
    // The two stacks' lean, their inner edges lifted and their outer bottom edges on the felt.
    const th = ph < 1 ? 0 : ph === 1 ? LEAN * smooth(u) : LEAN, c = Math.cos(th), s = Math.sin(th), t3 = tau - B[2];
    for (let k = 0; k < T; k++) { const uk = clamp01((t3 - k * STAGGER) / DUR); E[k] = smooth(uk); SP[k] = sstep(0.35, 1, uk); }
    // How far from the middle each interlaced side stands: its rims INTER past it, then pushed all the way in.
    const side = (R - INTER) * (ph < 3 ? 1 : 1 - sstep(0, 0.72, u));
    const eh = ph === 4 ? smooth(u / 0.62) : 0, ed = ph === 4 ? Math.pow(sstep(0.5, 1, u), 1.6) : 0;
    const lift = ph === 4 ? 0.6 * H * Math.sin(Math.PI * clamp01(u / 0.7)) : 0;
    const xTop = -(R + GAP) * eh, xBot = (R + GAP) * eh, yTop = N * H * (1 - ed) + lift * (1 - ed);
    const tiltTop = ph === 4 ? 0.1 * Math.sin(Math.PI * clamp01(u / 0.8)) * (1 - ed) : 0;
    for (let k = 0; k < T; k++) {
      const sg = k % 2 === 0 ? 1 : -1, i = k >> 1;
      let x, y, rot = 0;
      if (ph < 3) {
        // Held: still in its leaning stack, which comes down as the chips under it drop.
        let below = 0;
        for (let q = k % 2; q < k; q += 2) below += SP[q];
        const v = (i - below + 0.5) * H, b = Math.min(i, below | 0), q0 = k % 2 + 2 * b, q1 = Math.min(q0 + 2, k);
        const edge = (q0 + (q1 - q0) * (below - b)) * H * th / LEAN;
        const hx = GAP + R * c + v * s, hy = edge + R * s + v * c;
        // Dropped: it lies level, its inner rim on the other side's last chip.
        const e = E[k];
        x = sg * (hx + (side - hx) * e); y = hy + ((k + 0.5) * H - hy) * e; rot = -sg * th * (1 - e);
      } else if (ph === 3) { x = sg * side; y = (k + 0.5) * H; }
      else if (k < N) { x = xBot; y = (k + 0.5) * H; }
      else { const v = (k - N + 0.5) * H; rot = tiltTop; x = xTop - v * Math.sin(rot); y = yTop + v * Math.cos(rot); }
      out[k * 4] = x; out[k * 4 + 1] = y; out[k * 4 + 2] = 0; out[k * 4 + 3] = rot;
    }
    return out;
  };
  // The loop's sounds in (from, to], both within one loop: a soft click for each chip landing, a tap for each squaring
  // tap and for the top half set down.
  const events = (from, to, fn) => {
    for (let k = 0; k < T; k++) if (LANDS[k] > from && LANDS[k] <= to) fn("shuffle");
    for (let k = 0; k < TAPS.length; k++) if (TAPS[k] > from && TAPS[k] <= to) fn("square");
    if (SET > from && SET <= to) fn("square");
  };
  // One loop's out-shuffle of chair c's order (`ord`, 2N ids a chair: thumb side then finger side, bottom first): the
  // merged pile (finger side's first chip at the bottom, then each side in turn) is cut, its bottom half the finger side.
  const MERGED = new Int8Array(T);
  const shuffleOnce = (ord, c) => {
    const o = c * T;
    for (let i = 0; i < N; i++) { MERGED[2 * i] = ord[o + N + i]; MERGED[2 * i + 1] = ord[o + i]; }
    for (let i = 0; i < N; i++) { ord[o + N + i] = MERGED[i]; ord[o + i] = MERGED[N + i]; }
  };

  // The room's shuffles. `tables`, the room's table views (their `root`, the table-local frame the chips hang in);
  // `lite`, Canvas 2D's chips; `sound(kind, level, pan)`, a click or tap at the visitor's table.
  // The hand is palm down over the chips, its middle HAND_UP over the pile's top, in palms (`cave.fist.palm`).
  const SLOTS = 4, HAND_UP = 1.6, FADE = 0.22;
  // The pile stands RAIL_IN in from the rail's middle line, on its inner half, so its own player sees it at the view's foot.
  const RAIL_IN = 0.04;
  // The chips' two colours by default (red 5s and green 25s), for a seat with no snapshot to read its stack from.
  const DEFAULT_A = 1, DEFAULT_B = 2;
  const create = ({ tables, lite, sound }) => {
    const S = BL.scene, P = BL.pokerModels, C = BL.pokerChips, K = P.CARD_K, chairs = tables.length * 9;
    const geos = lite ? C.geometry().lite : C.geometry().full;
    const on = new Uint8Array(chairs), t = new Float64Array(chairs), fade = new Float32Array(chairs), hold = new Float64Array(chairs);
    const colour = new Int8Array(chairs * 2), ord = new Int8Array(chairs * T), slotOf = new Int16Array(chairs).fill(-1), posed = new Uint8Array(chairs);
    const reset = c => { for (let i = 0; i < T; i++) ord[c * T + i] = i; };
    // Each chair's shuffle place, table-local (x, z, yaw): on the padded rail straight in from the sitter's left
    // shoulder, where a seated fist rests and can reach (the felt, and the seat's own stack on it, lie out of an Ooga's
    // reach), square to the rail. Placed from the chair until a figure sits there, then from its own shoulder (`pose`),
    // so a short and a tall Ooga each shuffle under their own hand. `top` is the pile's height over the rail now.
    const SPOT = new Float32Array(chairs * 3), top = new Float32Array(chairs).fill(N * H * K);
    const onRail = (k, x, z) => {
      const e = Math.hypot(x / P.RAIL_A, z / P.RAIL_B) || 1, px = x / e, pz = z / e;
      let nx = -px / (P.RAIL_A * P.RAIL_A), nz = -pz / (P.RAIL_B * P.RAIL_B); const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
      SPOT[k * 3] = px + nx * RAIL_IN; SPOT[k * 3 + 1] = pz + nz * RAIL_IN; SPOT[k * 3 + 2] = Math.atan2(nx, nz);
    };
    for (let k = 0; k < chairs; k++) { const st = P.SEATS[k % 9]; onRail(k, st.x, st.z); }
    const L = new Int8Array(N), Rr = new Int8Array(N), place = new Float32Array(T * 4), comp = new Int32Array(C.DENOMS.length);
    // The pool: SLOTS holders of 2N chips, each hung under the table of the chair it draws while it draws one.
    const slotChair = new Int16Array(SLOTS).fill(-1), holders = [], chips = [];
    for (let s = 0; s < SLOTS; s++) {
      const h = S.createNode(); h.visible = false; holders.push(h);
      for (let i = 0; i < T; i++) { const n = S.createNode({ geometry: geos[0] }); chips.push(n); S.addChild(h, n); }
    }
    const free = s => { const c = slotChair[s]; if (c >= 0) slotOf[c] = -1; slotChair[s] = -1; const h = holders[s]; h.visible = false; if (h.parent) S.removeChild(h.parent, h); };
    // A shuffle's two colours, from the seat's stack as the room's chips lay it (`spread`): the two it holds most of.
    const colours = (k, stack, step) => {
      let a = DEFAULT_A, b = DEFAULT_B;
      if (stack > 0) {
        C.spread(stack, comp, step || 1);
        let na = 0, nb = 0;
        for (let d = 0; d < comp.length; d++) {
          const n = comp[d];
          if (n > na) { b = a; nb = na; a = d; na = n; } else if (n > nb) { b = d; nb = n; }
        }
        if (!nb) b = a;
      }
      colour[k * 2] = a; colour[k * 2 + 1] = b;
    };
    // Start (`on`) or stop chair k at `now` (seconds), never more than once every HOLD seconds; answers whether it changed.
    const want = (k, wanted, now) => {
      if (!!wanted === !!on[k] || now < hold[k]) return false;
      hold[k] = now + HOLD; on[k] = wanted ? 1 : 0;
      if (wanted) { t[k] = 0; reset(k); }
      return true;
    };
    const stop = k => { on[k] = 0; };
    // A chair whose sitter changed: whatever shuffled there stops now, past the hold, so the new sitter starts clean.
    const drop = k => { on[k] = 0; fade[k] = 0; hold[k] = 0; posed[k] = 0; };
    // The fist given back while an emote's gesture or a tell has the arms: the reach let go, the arms as they set them.
    const yieldTo = (cave, k) => { if (posed[k]) { posed[k] = 0; BL.pokerTells.unreach(cave); turnHand(cave, 0); } };
    // A frame: every shuffle's clock, its sounds where the visitor listens (`listen(i)`, the level 0 to 1 of table i, 0
    // for none, and `panOf`), and its chips drawn where `drawn(i)` says table i is near enough and the tier allows
    // (`full`). `heroChair` gets a slot first.
    let level = 0, panNow = 0;
    const play = kind => sound(kind, level, panNow);
    const update = (dt, view) => {
      for (let k = 0; k < chairs; k++) {
        if (!on[k] && !fade[k]) continue;
        fade[k] = on[k] ? Math.min(1, fade[k] + dt / FADE) : Math.max(0, fade[k] - dt / FADE);
        if (on[k]) {
          const i = (k / 9) | 0, was = t[k], now = was + dt, loopWas = was % LOOP;
          t[k] = now;
          level = view.listen(i, k);
          if (level > 0) {
            panNow = view.panOf(k);
            const loopNow = now % LOOP;
            if (loopNow >= loopWas) events(loopWas, loopNow, play); else { events(loopWas, LOOP, play); events(-1, loopNow, play); }
          }
          // A loop finished mixes the colours for the next.
          if (Math.floor(now / LOOP) !== Math.floor(was / LOOP)) shuffleOnce(ord, k);
        }
      }
      // Slots: a chair that stopped drawing gives its slot back; the visitor's own chair takes one first, then any other.
      for (let s = 0; s < SLOTS; s++) { const c = slotChair[s]; if (c >= 0 && (!fade[c] || !view.full || !view.drawn((c / 9) | 0))) free(s); }
      if (view.full) for (let pass = 0; pass < 2; pass++) for (let k = pass ? 0 : view.heroChair, n = pass ? chairs : view.heroChair + 1; k >= 0 && k < n; k++) {
        if (!fade[k] || slotOf[k] >= 0 || !view.drawn((k / 9) | 0)) continue;
        let s = 0; while (s < SLOTS && slotChair[s] >= 0) s++;
        // The visitor's own shuffle always draws: with every slot taken by others, the longest-held one is given up.
        if (s === SLOTS) { if (pass) break; s = 0; free(s); }
        slotChair[s] = k; slotOf[k] = s;
        const i = (k / 9) | 0, h = holders[s];
        S.addChild(tables[i].root, h); h.visible = true;
      }
      for (let s = 0; s < SLOTS; s++) { const k = slotChair[s]; if (k >= 0) draw(s, k); }
    };
    // Slot s drawn for chair k: the holder slides up from the seat's stack on the felt to its place on the rail as the
    // shuffle fades in, and back as it fades out.
    const draw = (s, k) => {
      const from = P.ZONES.seats[k % 9].stack, e = smooth(fade[k]), h = holders[s];
      h.position.x = from.x + (SPOT[k * 3] - from.x) * e; h.position.z = from.z + (SPOT[k * 3 + 1] - from.z) * e;
      h.position.y = C.FELT + (P.RAIL_TOP - C.FELT) * e + C.GAP + Math.sin(Math.PI * e) * 4 * C.CHIP_H; h.rotation.y = SPOT[k * 3 + 2];
      for (let i = 0; i < N; i++) { L[i] = ord[k * T + i]; Rr[i] = ord[k * T + N + i]; }
      solve(t[k] % LOOP, L, Rr, place);
      let most = 0;
      for (let m = 0; m < T; m++) { const y = place[m * 4 + 1] + H / 2 + R * Math.abs(Math.sin(place[m * 4 + 3])); if (y > most) most = y; }
      top[k] = most * K;
      const base = s * T, a = colour[k * 2], b = colour[k * 2 + 1];
      for (let m = 0; m < T; m++) {
        const n = chips[base + m], i = m >> 1, id = m % 2 === 0 ? Rr[i] : L[i];
        n.geometry = geos[id < N ? a : b];
        n.position.x = place[m * 4] * K; n.position.y = (place[m * 4 + 1] - H / 2) * K; n.position.z = place[m * 4 + 2] * K;
        n.rotation.z = place[m * 4 + 3];
      }
    };
    // Chair k's figure (`cave`, at table i's seat j; `atTable` when it hangs under the table's node) over its sitting
    // pose this frame: the left fist hovers over the chips (the look's reach, poker-tells.js `peek`, with the right arm
    // given back to the sitting pose), and is let go when the shuffle has faded out. Call after the chair's own pose.
    const SIT_ARMS = -0.9, REST = -Math.PI / 2, DOWN = new Float64Array(3);
    // The left forearm rolled about its own length by `e`, the hand with it, from how it hangs (`REST`, the palm to the
    // body) to palm down.
    const turnHand = (cave, e) => {
      const arm = cave.parts.forearmL, q = cave.parts.armL && cave.parts.armL.quaternion;
      if (!arm) return;
      if (!e || !q) { arm.quaternion = null; return; }
      BACK[0] = -q[0]; BACK[1] = -q[1]; BACK[2] = -q[2]; BACK[3] = q[3];
      BL.math.quat.rotateVec(DOWN, BACK, 0, -1, 0);
      const f = arm.rotation.x, c = Math.cos(f), sn = Math.sin(f), to = Math.atan2(DOWN[0], DOWN[2] * c - DOWN[1] * sn) - REST;
      const r = Math.atan2(Math.sin(to), Math.cos(to)) * e / 2, o = cave.forearmRoll || (cave.forearmRoll = new Float64Array(4));
      o[0] = Math.sin(f / 2) * Math.cos(r); o[1] = Math.cos(f / 2) * Math.sin(r); o[2] = Math.sin(f / 2) * Math.sin(r); o[3] = Math.cos(f / 2) * Math.cos(r);
      arm.quaternion = o;
    };
    const BACK = new Float64Array(4);
    const pose = (cave, k, atTable) => {
      const e = smooth(fade[k]);
      // No fist over chips that are not drawn (under reduced motion, at a far table, past the SLOTS drawn): sound alone.
      if (!e || slotOf[k] < 0) { if (posed[k]) { posed[k] = 0; BL.pokerTells.settle(cave); turnHand(cave, 0); } return; }
      posed[k] = 1;
      const i = (k / 9) | 0, Tb = P.TABLES[i], r = cave.root, p = cave.parts, ox = atTable ? 0 : Tb.x, oz = atTable ? 0 : Tb.z;
      // The pile's place from this figure's own left shoulder (its world place as last drawn, in the table's frame).
      if (p.armL) { const w = p.armL.world; onRail(k, w[12] - Tb.x, w[14] - Tb.z); }
      const c = Math.cos(r.rotation.y), sn = Math.sin(r.rotation.y), sc = r.scale.y || 1, w = 0.05;
      // The hand rides the pile's top, dipping with each squaring tap.
      const tau = t[k] % LOOP, bob = tau >= B[3] && tau < B[4] ? 0.012 * Math.abs(Math.sin(Math.PI * 2 * (tau - B[3]) / D[3])) : 0;
      const x = ox + SPOT[k * 3] - r.position.x, wz = oz + SPOT[k * 3 + 1] - r.position.z;
      const y = P.RAIL_TOP + top[k] + HAND_UP * (cave.fist ? cave.fist.palm : 0.077) - bob - r.position.y;
      // In the figure's own frame (+x its left, +z ahead).
      const lx = (x * c - wz * sn) / sc, lz = (x * sn + wz * c) / sc;
      BL.pokerTells.peek(cave, e, lx - w / sc, y / sc, lz, w / sc, 0);
      turnHand(cave, e);
      const rr = cave.peekReach;
      if (rr && p.armR && rr.on && p.armR.quaternion === rr.r) { p.armR.quaternion = null; p.forearmR.rotation.x = rr.foreR; }
      if (p.armR) { p.armR.rotation.x = SIT_ARMS; p.armR.rotation.y = 0; }
    };
    const dispose = () => { for (let s = 0; s < SLOTS; s++) free(s); holders.length = chips.length = 0; };
    return { want, stop, drop, yield: yieldTo, colours, update, pose, dispose, spot: SPOT, on: k => !!on[k], shown: k => fade[k] > 0, slot: k => slotOf[k], time: k => t[k],
      get drawing() { let n = 0; for (let s = 0; s < SLOTS; s++) if (slotChair[s] >= 0) n++; return n; } };
  };
  BL.pokerChipShuffle = Object.freeze({ N, LOOP, D, B, LEAN, STAGGER, BIT, HOLD, SLOTS, LANDS, solve, events, create });
})();
