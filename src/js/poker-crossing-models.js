// Ember Den's bridge to the chapel's island, laid out by `BL.pokerCrossing`. A white marble deck on the walkway's level
// leaves the bar end's terrace through its balustrade's gap and runs out over the pool to the island's edge; the
// walkway's own balustrade (`pokerGlazing.balustrade`) follows it out on darker kerbs either side, standing on the gap's
// newels' line, and marble piers carry it down to the pool's bed. Low lanterns stand at the newels' inner feet every
// SPAN: their flames are the only glowing faces, apart (one geometry), and light nothing, since the hall's point lights
// are all spoken for. Outdoors under the moon alone, like the walkway: moonlit, and no shadow.
(() => {
  "use strict";
  const BL = window.BL, M = BL.models, S = BL.scene, K = BL.pokerMarble, G = BL.pokerGlazing, C = BL.pokerCrossing;
  const SPAN = 5, SEGMENTS = Math.round(C.LENGTH / SPAN);
  // The balustrade's line, on the gap's newels; the walk keeps to the deck's HALF inside the kerbs.
  const EDGE = G.BOOK_HALF, KERB = EDGE + 0.1;
  // The first slab tucks its bevel under the walkway's gold nosing, so its top meets the nosing's outer face flush.
  const START = -(G.TERRACE.endOut - 0.015), UNDER = G.TERRACE.under, FLAME = "#ffd27a", BRONZE = "#5a4630";
  const box = (w, h, d, color, x, y, z, emissive = 0) => M.box({ w, h, d, color, emissive, offset: { x, y, z } });
  const cache = M.scopedMap();
  const once = (key, make) => { if (cache.has(key)) return cache.get(key); const g = make(); cache.set(key, g); return g; };
  // Where the lanterns stand: at every newel between the walkway's and the landing's, both sides; the landing's newels
  // stand in the edge wall's opening posts.
  const LANTERNS = Object.freeze(Array.from({ length: (SEGMENTS - 1) * 2 }, (_, i) => {
    const s = i & 1 ? 1 : -1, k = (i >> 1) + 1;
    return Object.freeze({ x: C.X + s * (EDGE - 0.16), z: C.HEAD_Z - k * SPAN });
  }));
  const body = lite => once("body:" + lite, () => {
    const parts = [], y = C.DECK_Y, h = y - UNDER;
    for (let k = 0; k < SEGMENTS; k++) {
      const z0 = k ? C.HEAD_Z - k * SPAN : START, z1 = C.HEAD_Z - (k + 1) * SPAN, d = z0 - z1, z = (z0 + z1) / 2;
      parts.push(K.slab({ w: 2 * C.HALF, h, d, seed: 83 + k, veins: 5, on: "top", offset: { x: C.X, y: y - h / 2, z } }));
      for (const s of [-1, 1]) parts.push(K.slab({ w: KERB - C.HALF, h, d, seed: 97 + k, color: K.SHADE, veins: 2, on: "top", offset: { x: C.X + s * (C.HALF + KERB) / 2, y: y - h / 2, z } }));
    }
    const len = START - C.LAND_Z, mid = (START + C.LAND_Z) / 2;
    for (const s of [-1, 1]) parts.push(box(0.05, 0.1, len, K.GOLD, C.X + s * (KERB + 0.02), y - 0.05, mid));
    // The walkway's newels stand at the head already: the first bay runs without, the rest with newels at both ends.
    for (const s of [-1, 1]) {
      G.balustrade(parts, lite, true, C.X + s * EDGE, C.HEAD_Z, C.HEAD_Z - SPAN, 1, false);
      G.balustrade(parts, lite, true, C.X + s * EDGE, C.HEAD_Z - SPAN, C.LAND_Z, SEGMENTS - 1, true);
    }
    // A bent every other span: two square piers under the kerbs from the pool's bed to a capping beam under the deck.
    const bed = BL.pokerAquarium.BED, tall = UNDER - 0.3 - bed;
    for (let k = 2; k < SEGMENTS; k += 2) {
      const z = C.HEAD_Z - k * SPAN;
      parts.push(box(2 * KERB + 0.4, 0.3, 0.8, K.SHADE, C.X, UNDER - 0.15, z));
      for (const s of [-1, 1]) parts.push(box(0.6, tall, 0.6, K.SHADE, C.X + s * (EDGE - 0.05), bed + tall / 2, z),
        box(0.7, 0.06, 0.7, K.GOLD, C.X + s * (EDGE - 0.05), UNDER - 0.33, z));
    }
    const stone = G.moonlit(M.merge(...parts));
    // The lanterns' cages: a bronze foot, four posts (two on the lite set) and a pointed cap. Not moonlit: the flame alone glows.
    const cages = [];
    for (const p of LANTERNS) {
      cages.push(box(0.16, 0.03, 0.16, BRONZE, p.x, y + 0.015, p.z));
      for (const [dx, dz] of lite ? [[-1, -1], [1, 1]] : [[-1, -1], [1, -1], [1, 1], [-1, 1]]) cages.push(box(0.014, 0.2, 0.014, BRONZE, p.x + dx * 0.065, y + 0.13, p.z + dz * 0.065));
      cages.push(M.moved(M.lathe({ segments: 4, color: BRONZE, profile: [[0, 0], [0.105, 0], [0.11, 0.02], [0, 0.11]] }), p.x, y + 0.23, p.z));
    }
    const g = M.merge(stone, ...cages);
    g.castShadow = false;
    return K.staticMesh(g);
  });
  const flame = () => once("flame", () => {
    const g = M.lathe({ segments: 6, color: FLAME, emissive: 1, profile: [[0, 0], [0.028, 0.035], [0, 0.1]] });
    g.fogPierce = 1; g.castShadow = false;
    return g;
  });
  // `root` holds the deck, rails, piers and cages as one node and a node a flame; `lanterns` are the flame nodes, in
  // LANTERNS' order, for a later dimming or flicker.
  // Canvas 2D sorts faces by their centres, and the pool's cells under the deck run 9 m deep: on the lite set the
  // bridge sorts LITE_BIAS nearer, so the water it stands over cannot paint across it.
  const LITE_BIAS = 3;
  const bridge = lite => {
    const root = S.createNode(), stone = S.createNode({ geometry: body(lite) }), lanterns = [], bias = lite ? -LITE_BIAS : 0;
    stone.glow = 1; stone.depthBias = bias; S.addChild(root, stone);
    for (const p of LANTERNS) {
      const n = S.createNode({ geometry: flame(), position: { x: p.x, y: C.DECK_Y + 0.06, z: p.z } });
      n.glow = 1; n.depthBias = bias; S.addChild(root, n); lanterns.push(n);
    }
    return { root, lanterns };
  };
  BL.pokerCrossingModels = Object.freeze({ SPAN, EDGE, LANTERNS, bridge });
})();
