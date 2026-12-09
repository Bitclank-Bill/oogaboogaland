// The Ember Den's western Christmas tree, an ode to the Arizona Bitcoiners: a smaller tree in the far left
// corner, kept well under the room's main tree. Green tiers in a whiskey barrel, red bandanas knotted evenly
// round the branch tips, strings of white lights, western ornaments (hats, boots, guitars, stars, chaps,
// tumbleweeds, cacti, cowboys, cowgirls, horses, horseshoes, lassos) and a sheriff's star on top.
// Decoration only: cached geometry, built once, and one round footprint the floor's `walkable` keeps clear.
(() => {
  "use strict";
  const BL = window.BL, M = BL.models;
  // Far left corner, as seen walking in from the portal; the tree turns to face the room's centre.
  const POS = { x: -20.4, z: -32.3 }, RADIUS = 1.75;
  const YAW = Math.atan2(-POS.x, -POS.z);
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const b = (w, h, d, color, x = 0, y = 0, z = 0, emissive = 0) => M.box({ w, h, d, color, emissive, offset: { x, y, z } });
  // A flat five-point star, `depth` thick about z 0, facing +z; fanned from its centre so it stays one shape.
  const star = (outer, inner, depth, color, emissive = 0) => {
    const geo = M.geometry(), c = rgb(color), opts = { emissive }, pts = [];
    for (let i = 0; i < 10; i++) {
      const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? inner : outer;
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    const front = pts.map(([x, y]) => M.pushVert(geo, x, y, depth / 2)), back = pts.map(([x, y]) => M.pushVert(geo, x, y, -depth / 2));
    const cf = M.pushVert(geo, 0, 0, depth / 2 + depth * 0.4), cb = M.pushVert(geo, 0, 0, -depth / 2 - depth * 0.4);
    for (let i = 0; i < 10; i++) {
      const j = (i + 1) % 10;
      M.face(geo, [cf, front[i], front[j]], c, opts);
      M.face(geo, [cb, back[j], back[i]], c, opts);
      M.face(geo, [back[i], back[j], front[j], front[i]], c, opts);
    }
    return geo;
  };
  const ball = (r, color, emissive = 0) => M.lathe({ segments: 8, color, emissive,
    profile: [[0, -r], [r * 0.7, -r * 0.7], [r, 0], [r * 0.7, r * 0.7], [0, r]] });
  const at = (geo, x, y, z) => M.moved(geo, x, y, z);

  // Ornaments face +z and hang from y = 0, their bodies below it.
  const LEATHER = "#7a4a26", DARK_LEATHER = "#4e2c16", TAN = "#c9a66b", RED = "#b3202a", SILVER = "#d3d8de", GOLD = "#e3b04b";
  const SKIN = "#e0b48a", DENIM = "#3c5a8f";
  const ORNAMENTS = {
    hat: () => [b(0.36, 0.03, 0.24, LEATHER, 0, -0.17), b(0.05, 0.05, 0.22, LEATHER, -0.17, -0.145), b(0.05, 0.05, 0.22, LEATHER, 0.17, -0.145),
      b(0.19, 0.13, 0.15, LEATHER, 0, -0.095), b(0.195, 0.03, 0.155, RED, 0, -0.14), b(0.05, 0.03, 0.16, DARK_LEATHER, 0, -0.03)],
    boot: () => [b(0.1, 0.2, 0.1, LEATHER, -0.02, -0.12), b(0.2, 0.07, 0.1, LEATHER, 0.03, -0.255), b(0.06, 0.04, 0.1, DARK_LEATHER, -0.04, -0.3),
      b(0.105, 0.03, 0.105, DARK_LEATHER, -0.02, -0.03), b(0.02, 0.12, 0.01, GOLD, -0.02, -0.13, 0.052), b(0.04, 0.04, 0.03, SILVER, -0.09, -0.27)],
    guitar: () => [b(0.06, 0.07, 0.03, DARK_LEATHER, 0, -0.04), b(0.04, 0.17, 0.03, "#5b3a1e", 0, -0.15), b(0.15, 0.12, 0.05, "#c47a2c", 0, -0.27),
      b(0.21, 0.16, 0.05, "#c47a2c", 0, -0.4), b(0.055, 0.055, 0.01, "#2a1a0e", 0, -0.29, 0.028), b(0.08, 0.02, 0.01, "#2a1a0e", 0, -0.42, 0.028)],
    star: () => [at(star(0.14, 0.06, 0.04, SILVER, 0.2), 0, -0.15, 0)],
    chaps: () => [b(0.24, 0.045, 0.05, TAN, 0, -0.04), b(0.04, 0.035, 0.055, SILVER, 0, -0.04), b(0.09, 0.26, 0.04, DARK_LEATHER, -0.065, -0.19),
      b(0.09, 0.26, 0.04, DARK_LEATHER, 0.065, -0.19),
      ...[-1, 1].flatMap(s => [0, 1, 2, 3, 4].map(k => b(0.03, 0.035, 0.03, TAN, s * 0.122, -0.09 - k * 0.045)))],
    tumbleweed: () => [M.lathe({ segments: 7, color: "#b8955a", profile: [[0, -0.27], [0.08, -0.25], [0.12, -0.16], [0.08, -0.07], [0, -0.05]] }),
      M.turnedZ(b(0.27, 0.018, 0.018, "#8a6a3a"), 0.6), M.turnedZ(b(0.27, 0.018, 0.018, "#8a6a3a"), -0.7)].map((g, i) => i ? at(g, 0, -0.16, 0.1) : g),
    cactus: () => [b(0.075, 0.25, 0.07, "#3f7d3a", 0, -0.15), b(0.07, 0.04, 0.05, "#3f7d3a", -0.06, -0.17), b(0.04, 0.1, 0.05, "#3f7d3a", -0.08, -0.12),
      b(0.07, 0.04, 0.05, "#3f7d3a", 0.06, -0.13), b(0.04, 0.09, 0.05, "#3f7d3a", 0.08, -0.09), b(0.035, 0.03, 0.035, "#e86aa6", 0, -0.02),
      b(0.13, 0.07, 0.1, "#b5653a", 0, -0.3)],
    cowboy: () => [b(0.18, 0.02, 0.12, LEATHER, 0, -0.055), b(0.09, 0.06, 0.08, LEATHER, 0, -0.025), b(0.08, 0.08, 0.07, SKIN, 0, -0.105),
      b(0.12, 0.11, 0.07, "#3a6fb0", 0, -0.205), b(0.1, 0.03, 0.02, RED, 0, -0.155, 0.04), b(0.03, 0.1, 0.05, "#3a6fb0", -0.075, -0.2),
      b(0.03, 0.1, 0.05, "#3a6fb0", 0.075, -0.2), b(0.12, 0.02, 0.072, DARK_LEATHER, 0, -0.26), b(0.02, 0.02, 0.01, GOLD, 0, -0.26, 0.04),
      b(0.05, 0.11, 0.06, DENIM, -0.03, -0.32), b(0.05, 0.11, 0.06, DENIM, 0.03, -0.32), b(0.055, 0.04, 0.08, LEATHER, -0.03, -0.39), b(0.055, 0.04, 0.08, LEATHER, 0.03, -0.39)],
    cowgirl: () => [b(0.18, 0.02, 0.12, "#f1e3cf", 0, -0.055), b(0.09, 0.06, 0.08, "#f1e3cf", 0, -0.025), b(0.08, 0.08, 0.07, SKIN, 0, -0.105),
      b(0.025, 0.11, 0.03, "#c4612a", -0.055, -0.13), b(0.025, 0.11, 0.03, "#c4612a", 0.055, -0.13), b(0.11, 0.09, 0.07, RED, 0, -0.195),
      b(0.03, 0.09, 0.05, RED, -0.07, -0.19), b(0.03, 0.09, 0.05, RED, 0.07, -0.19), b(0.16, 0.09, 0.09, DENIM, 0, -0.28),
      ...[-0.06, -0.02, 0.02, 0.06].map(x => b(0.02, 0.035, 0.02, "#f1e3cf", x, -0.335, 0.04)),
      b(0.045, 0.09, 0.07, "#f1e3cf", -0.03, -0.375), b(0.045, 0.09, 0.07, "#f1e3cf", 0.03, -0.375)],
    horse: () => [b(0.09, 0.2, 0.07, LEATHER, -0.02, -0.18), b(0.17, 0.085, 0.075, LEATHER, 0.05, -0.08), b(0.07, 0.07, 0.07, "#5b3418", 0.12, -0.1),
      b(0.025, 0.04, 0.025, LEATHER, -0.02, -0.025), b(0.025, 0.04, 0.025, LEATHER, 0.01, -0.025), b(0.025, 0.22, 0.08, "#2b1a10", -0.07, -0.15),
      b(0.08, 0.015, 0.01, "#f3efe6", 0.06, -0.06, 0.04), b(0.015, 0.015, 0.01, "#111111", 0.0, -0.07, 0.04), b(0.012, 0.09, 0.08, RED, 0.08, -0.085)],
    horseshoe: () => [b(0.035, 0.15, 0.03, SILVER, -0.065, -0.13), b(0.035, 0.15, 0.03, SILVER, 0.065, -0.13), b(0.165, 0.035, 0.03, SILVER, 0, -0.205),
      ...[-0.065, 0.065].flatMap(x => [-0.09, -0.15].map(y => b(0.012, 0.012, 0.01, "#5c6066", x, y, 0.018)))],
    lasso: () => [at(M.turnedX(M.torus(0.1, 0.016, TAN, 0, 16, 6), Math.PI / 2), 0, -0.14, 0), b(0.02, 0.09, 0.02, TAN, 0.04, -0.27)]
  };
  const ORNAMENT_ORDER = ["hat", "boot", "guitar", "star", "cowboy", "cactus", "chaps", "horse", "tumbleweed", "cowgirl", "horseshoe", "lasso"];
  // Each ornament carries a little brass hanger at its hook.
  const ornament = (name, scale, x, y, z, yaw) => {
    const parts = M.merge(b(0.02, 0.05, 0.02, GOLD, 0, 0.015), ...ORNAMENTS[name]());
    for (let i = 0; i < parts.verts.length; i++) parts.verts[i] *= scale;
    return at(M.turnedY(parts, yaw), x, y, z);
  };
  // A red bandana knotted round a branch tip: a wrap, a knot and its folded triangle hanging, with white dots.
  const bandana = (scale, x, y, z, yaw) => {
    const tri = M.prism([[-0.16, 0], [0, -0.2], [0.16, 0]], 0.025, RED);
    const parts = M.merge(b(0.1, 0.06, 0.12, RED, 0, 0.0), b(0.06, 0.05, 0.05, "#8f1820", 0, -0.02, 0.05), at(tri, 0, -0.03, 0.06),
      ...[[-0.08, -0.06], [0, -0.07], [0.08, -0.06], [-0.04, -0.12], [0.04, -0.12], [0, -0.17]].map(([dx, dy]) => b(0.018, 0.018, 0.01, "#f6f1e7", dx, dy, 0.077)));
    for (let i = 0; i < parts.verts.length; i++) parts.verts[i] *= scale;
    return at(M.turnedY(parts, yaw), x, y, z);
  };

  // Tiers from the bottom: [base height, tip height, radius]. The tree stands about 4.6 m with its star.
  const TIERS = [[1.0, 2.25, 1.55], [1.6, 2.8, 1.3], [2.15, 3.3, 1.05], [2.7, 3.72, 0.8], [3.2, 4.1, 0.55]];
  const GREENS = ["#1f5a32", "#236238", "#1d5530", "#256a3c", "#21603a"];
  const SEG = 12, JAG = 0.8;
  let built = null;
  const geometry = () => {
    if (built) return built;
    const body = [], lights = [], deco = [];
    // A whiskey barrel for a stand, with iron hoops and a sand top, and a short trunk.
    body.push(M.lathe({ segments: 16, color: "#8a5a2e", profile: [[0, 0], [0.5, 0], [0.585, 0.37], [0.5, 0.74], [0, 0.74]] }));
    for (const y of [0.13, 0.6]) body.push(M.lathe({ segments: 16, color: "#3b3b3d", profile: [[0.52, y - 0.04], [0.56, y - 0.035], [0.56, y + 0.035], [0.52, y + 0.04]] }));
    body.push(M.lathe({ segments: 16, color: "#c9a878", profile: [[0.49, 0.735], [0.49, 0.76], [0, 0.76]] }));
    body.push(M.lathe({ segments: 8, color: "#4a2e18", profile: [[0.14, 0.74], [0.11, 1.2], [0, 1.2]] }));
    TIERS.forEach(([y0, y1, r], t) => {
      const tier = M.lathe({ segments: SEG, color: GREENS[t], profile: [[0.12, y0 + 0.14], [r, y0], [0, y1]] });
      // Alternate rim vertices in and out so the tier's edge reads as branch tips, not a cone; turned per tier.
      const twist = t * Math.PI / SEG;
      for (let i = 0; i < tier.verts.length; i += 3) {
        const x = tier.verts[i], z = tier.verts[i + 2], k = Math.round(Math.atan2(z, x) / (Math.PI * 2 / SEG));
        const jag = Math.hypot(x, z) > r * 0.9 && k % 2 ? JAG : 1, c = Math.cos(twist), s = Math.sin(twist);
        tier.verts[i] = (x * c - z * s) * jag; tier.verts[i + 2] = (x * s + z * c) * jag;
      }
      body.push(tier);
      const size = 0.65 + 0.35 * r / TIERS[0][2];
      for (let k = 0; k < SEG; k++) {
        const a = k * Math.PI * 2 / SEG + twist, tip = k % 2 ? r * JAG : r, ca = Math.cos(a), sa = Math.sin(a), out = Math.PI / 2 - a;
        // White lights strung round each tier in two rows, on every ridge and hollow.
        for (const f of [0.2, 0.55]) {
          const rr = tip * (1 - f) + 0.05, y = y0 + (y1 - y0) * f + 0.03;
          lights.push(b(0.045, 0.045, 0.045, "#fffbea", ca * rr, y, sa * rr, 1));
        }
        lights.push(b(0.04, 0.04, 0.04, "#fffbea", Math.cos(a + 0.26) * r * 0.86, y0 + 0.04, Math.sin(a + 0.26) * r * 0.86, 1));
        // Bandanas on every branch tip; ornaments hang in the hollows between them.
        if (k % 2 === 0) deco.push(bandana(size, ca * (tip + 0.02), y0 + 0.02, sa * (tip + 0.02), out));
        else {
          // Low on the tier, just inside the tips, so the tier above never hides them.
          const f = 0.12, rr = tip * (1 - f) + 0.16;
          deco.push(ornament(ORNAMENT_ORDER[(t * 6 + (k >> 1) * 5 + t) % ORNAMENT_ORDER.length], size * 1.3, ca * rr, y0 + (y1 - y0) * f + 0.06, sa * rr, out));
        }
      }
    });
    // A sheriff's star for a topper: gold, ball-tipped points, a darker inset star, on a short brass post.
    const topper = [b(0.05, 0.22, 0.05, GOLD, 0, 4.12), at(star(0.36, 0.17, 0.06, GOLD, 0.35), 0, 4.42, 0), at(star(0.17, 0.08, 0.075, "#b8862c", 0.25), 0, 4.42, 0)];
    for (let i = 0; i < 5; i++) {
      const a = Math.PI / 2 + i * Math.PI * 2 / 5;
      topper.push(at(ball(0.055, GOLD, 0.35), Math.cos(a) * 0.39, 4.42 + Math.sin(a) * 0.39, 0));
    }
    // A little plank sign out front: ARIZONA BITCOINERS.
    const plank = [b(1.5, 0.5, 0.07, "#8a5a2e", 0, 0.55, 1.95), b(0.08, 0.8, 0.08, "#5b3a1e", -0.6, 0.4, 1.9), b(0.08, 0.8, 0.08, "#5b3a1e", 0.6, 0.4, 1.9)];
    const line = (text, y) => { const c = BL.poolModels.carve(text, { cell: 0.032, color: "#f3d27a", emissive: 0.25 }); return at(c.geometry, -c.width / 2, y, 1.95); };
    const lettering = [line("ARIZONA", 0.72), line("BITCOINERS", 0.5)];
    const tree = M.merge(...body, ...deco, ...plank);
    const glow = M.merge(...lights, ...topper, ...lettering);
    glow.castShadow = false;
    built = { tree, glow };
    return built;
  };
  const build = () => {
    const g = geometry(), S = BL.scene;
    const root = S.createNode({ position: { x: POS.x, y: 0, z: POS.z }, rotation: { x: 0, y: YAW, z: 0 } });
    const glow = S.createNode({ geometry: g.glow }); glow.glow = 1;
    S.addChild(root, S.createNode({ geometry: g.tree }), glow);
    return root;
  };
  const blocks = (x, z, r) => (x - POS.x) ** 2 + (z - POS.z) ** 2 < (RADIUS + r) ** 2;
  BL.pokerWesternTree = { POS, RADIUS, geometry, build, blocks };
})();
