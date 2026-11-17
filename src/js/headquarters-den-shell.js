// The den's room itself, in the manner of a modernista entry hall: walls of square glazed tiles floor to cornice
// (a teal ground with round flowers, marigold in the dado and cream above), a coral stepped cornice, diagonal coral
// pilasters over the rock's rounded corners, a coral coffered ceiling of scalloped shells between ribbed beams, the
// doorway's stepped arch with corbels and a pair of studded wooden doors folded back in the corridor, the window's
// pale stone sill, stepped head and wrought-iron grille, and an iron lantern. All original, drawn in code.
//
// Same frame as `headquarters-den.js` (read after its `fit`). The tiles are four flat panels, one a wall direction,
// each built in its own plane (local x along the wall, y up, facing local +z) and drawn from one small canvas painted
// once from a 24-pixel tile: the panel's other faces in that direction (the poster pilaster's front and sides, the
// cornice's tier fronts, the window grille) share the plane's canvas, so a direction is one draw. `build()` returns
// `walls` (four `{ geometry, rotation }`, turned into place by a node's yaw), `ceiling` (one, pitched to face down),
// `trim` (every coral, stone, wood and iron part, merged, no collision) and `lantern` (its own node).
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const { box, merge, cached, noShadow, turnedY, moved } = BL.models;
  const { hexToRgb } = BL.math;
  // Pixels a metre on the walls (24 a quarter-metre tile) and on the ceiling.
  const PX = 96, CEIL_PX = 50;
  const HEIGHT = 4.25, TILE = 0.25;
  // The zones by height: marigold dado to the sill, a coral border, cream flowers to the cornice's fringe, then the
  // cornice's three rounded tiers and the fascia over them to the ceiling.
  const ZONE = { dado: 1.0, border: 1.0625, fringe: 3.42, cornice: 3.5, fascia: 3.85 };
  const TIERS = [[3.5, 3.6, 0.05], [3.6, 3.7, 0.1], [3.7, 3.85, 0.16]];
  const TEAL = "#167a6b", TEAL_DARK = "#0d5249", GROUT = "#e9e2c9";
  const CORAL = "#c94a32", CORAL_LIGHT = "#e2694b", CORAL_DARK = "#9a3424", CORAL_SHADOW = "#6e2519";
  const STONE = "#e6dcc6", STONE_SHADE = "#cbbfa4", IRON = "#17181b", WOOD = "#a0582a", WOOD_DARK = "#6e3a1a", BOSS = "#c08a3e";
  // A tile's two flower inks: petals, petal edges, the heart and its seeds.
  const CREAM = { petal: "#f3e2a0", edge: "#c9a64e", heart: "#e0902a", seed: "#7a3b12" };
  const MARIGOLD = { petal: "#f28a1e", edge: "#b8520e", heart: "#ffd24a", seed: "#8a3a10" };

  const canvasOf = (w, h) => {
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    return canvas;
  };
  // One tile: a round flower of eight rounded petals in a thin ring, dark teal diamonds where four tiles meet, grout
  // along its top and left edge so the tiles grid up when repeated.
  const tile = (ink) => {
    const n = 24, canvas = canvasOf(n, n), ctx = canvas.getContext("2d"), image = ctx.createImageData(n, n);
    const rgb = (hex) => hexToRgb(hex);
    const C = { teal: rgb(TEAL), dark: rgb(TEAL_DARK), grout: rgb(GROUT), petal: rgb(ink.petal), edge: rgb(ink.edge), heart: rgb(ink.heart), seed: rgb(ink.seed) };
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const dx = x - 11.5, dy = y - 11.5, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      const lobe = Math.abs(Math.cos(4 * a)), petals = 8.6 * (0.74 + 0.26 * lobe);
      const corner = Math.min(x + y, n - 1 - x + y, x + n - 1 - y, 2 * n - 2 - x - y);
      let c = C.teal;
      if (x === 0 || y === 0) c = C.grout;
      else if (corner < 3) c = C.grout;
      else if (corner < 6) c = C.dark;
      else if (d > 10 && d < 10.9) c = C.dark;
      else if (d < petals) {
        if (d < 2.4) c = Math.abs(dx) < 1 && Math.abs(dy) < 1 ? C.seed : C.heart;
        else if (d < 3.4) c = (Math.round(a * 4 / Math.PI) & 1) ? C.seed : C.heart;
        else if (d > petals - 1.3 || lobe < 0.16) c = C.edge;
        else c = C.petal;
      }
      const at = (y * n + x) * 4;
      image.data[at] = c[0]; image.data[at + 1] = c[1]; image.data[at + 2] = c[2]; image.data[at + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    return canvas;
  };
  const tiles = cached(() => ({ cream: tile(CREAM), marigold: tile(MARIGOLD) }));

  // A wall's canvas, `width` metres along it: every zone painted by height, then `extra(paint)` for what is the
  // wall's own (the arch's and the tunnel's trim, the grille). `paint.rect` takes metres along the wall from its
  // middle and up from the floor.
  const wallCanvas = (width, extra) => {
    const w = Math.round(width * PX), h = Math.round(HEIGHT * PX), canvas = canvasOf(w, h), ctx = canvas.getContext("2d");
    const row = (y) => Math.round((HEIGHT - y) * PX), col = (x) => Math.round((x + width / 2) * PX);
    const band = (y0, y1, fill) => { ctx.fillStyle = fill; ctx.fillRect(0, row(y1), w, row(y0) - row(y1)); };
    const { cream, marigold } = tiles();
    band(0, ZONE.dado, ctx.createPattern(marigold, "repeat"));
    band(ZONE.dado, ZONE.cornice, ctx.createPattern(cream, "repeat"));
    // The border over the dado: coral with cream studs every half tile.
    band(ZONE.dado, ZONE.border, CORAL);
    ctx.fillStyle = GROUT;
    for (let x = 6; x < w; x += 12) ctx.fillRect(x - 1, row(ZONE.border) + 2, 2, 2);
    // The fringe under the cornice: coral scallops hanging off its lowest tier.
    ctx.fillStyle = CORAL;
    for (let x = 0; x < w; x += 12) { ctx.beginPath(); ctx.arc(x + 6, row(ZONE.cornice), 6, 0, Math.PI); ctx.fill(); }
    // Each tier's front: a row of rounded tile ends, light on top, a dark joint between them.
    TIERS.forEach(([y0, y1], k) => {
      band(y0, y1, k === 1 ? CORAL_LIGHT : CORAL);
      const top = row(y1), bottom = row(y0), step = k === 1 ? 12 : 16, shift = k === 1 ? 6 : 0;
      for (let x = shift; x < w; x += step) {
        ctx.fillStyle = CORAL_SHADOW; ctx.fillRect(x, top, 1, bottom - top);
        ctx.fillStyle = k === 1 ? "#f08a6a" : CORAL_LIGHT; ctx.fillRect(x + 2, top + 1, step - 4, 2);
        ctx.fillStyle = CORAL_DARK; ctx.fillRect(x + 1, bottom - 2, step - 2, 2);
      }
    });
    // The fascia over the cornice: dark coral, a row of small teal diamonds.
    band(ZONE.fascia, HEIGHT, CORAL_DARK);
    ctx.fillStyle = TEAL;
    const mid = Math.round((row(ZONE.fascia) + row(HEIGHT)) / 2);
    for (let x = 12; x < w; x += 24) for (let k = 0; k < 4; k++) ctx.fillRect(x - k, mid - 3 + k, 2 * k + 1, 1), ctx.fillRect(x - k, mid + 3 - k, 2 * k + 1, 1);
    const paint = {
      ctx, col, row,
      rect: (x0, y0, x1, y1, fill) => { ctx.fillStyle = fill; ctx.fillRect(col(x0), row(y1), col(x1) - col(x0), row(y0) - row(y1)); },
      clear: (x0, y0, x1, y1) => ctx.clearRect(col(x0), row(y1), col(x1) - col(x0), row(y0) - row(y1))
    };
    if (extra) extra(paint);
    return canvas;
  };
  // A trim's coral frame painted round an opening, `wide` metres, with a light inner edge.
  const frameRound = (paint, x0, y0, x1, y1, wide, openBottom) => {
    paint.rect(x0 - wide, y1, x1 + wide, y1 + wide, CORAL);
    paint.rect(x0 - wide, openBottom ? y0 : y0 - wide, x0, y1 + wide, CORAL);
    paint.rect(x1, openBottom ? y0 : y0 - wide, x1 + wide, y1 + wide, CORAL);
    if (!openBottom) paint.rect(x0 - wide, y0 - wide, x1 + wide, y0, CORAL);
    paint.rect(x0 - 0.015, y0, x0, y1 + 0.015, CORAL_LIGHT); paint.rect(x1, y0, x1 + 0.015, y1 + 0.015, CORAL_LIGHT);
    paint.rect(x0 - 0.015, y1, x1 + 0.015, y1 + 0.015, CORAL_LIGHT);
  };

  // A panel in its plane: quads facing local +z, `d` metres out from the wall's plane at `-p`.
  const plane = (p, width, extra) => {
    const geo = { verts: [], faces: [], lines: [], castShadow: false };
    const quad = (x0, y0, x1, y1, d = 0) => {
      if (x1 <= x0 || y1 <= y0) return;
      const i = geo.verts.length / 3, z = -p + d;
      geo.verts.push(x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z);
      geo.faces.push({ i: [i, i + 1, i + 2, i + 3], color: [255, 255, 255], emissive: 0 });
    };
    return { geo, quad, finish: () => {
      geo.imageSurface = { canvas: wallCanvas(width, extra), version: 1, rect: [-width / 2, 0, width, HEIGHT], background: null, tessellated: false };
      return geo;
    } };
  };

  const build = cached(() => {
    const D = BL.headquartersDen, { FIT, SWAP, HOLE, SURROUND } = D, dw = FIT.dw, half = FIT.corridor / 2 - 0.05;
    // Where the panels stand, measured off the carved rock: the side walls' nearest faces, the back and the door's.
    const SIDE = 2.375 + dw, BACK = 2.4, FRONT = 2.395;
    // The rock rounds every corner off; a pilaster's face runs across it on this line, |x| - dw + |z| = CHAMFER.
    const CHAMFER = 4.2, sideSpan = CHAMFER - 2.375 + 0.075, endSpan = dw + CHAMFER - BACK + 0.075;
    const WINDOW = { x: 1.72, sill: 0.97, head: 3.05, grille: 1.7 };
    // The doorway's stepped arch: half-width and the opening's top in steps from the shoulder to the apex.
    const ARCH = [[half, 2.85], [1.0, 3.0], [0.75, 3.15], [0.5, 3.3], [0.25, 3.42]];
    const surroundSide = -SWAP, front = 2.045 + dw;

    // The tunnel's mouth through the pilaster, in its wall's own along-the-wall metres.
    const mouth = surroundSide > 0 ? [HOLE.z0, HOLE.z1] : [-HOLE.z1, -HOLE.z0];
    const mouthTrim = (paint) => {
      frameRound(paint, mouth[0], HOLE.y0, mouth[1], HOLE.y1, 0.06, false);
      // The stepped corners at the top of the mouth.
      for (const [x0, x1, y0] of [[mouth[0], mouth[0] + 0.15, HOLE.y1 - 0.15], [mouth[0], mouth[0] + 0.08, HOLE.y1 - 0.27], [mouth[1] - 0.15, mouth[1], HOLE.y1 - 0.15], [mouth[1] - 0.08, mouth[1], HOLE.y1 - 0.27]])
        paint.rect(x0, y0, x1, HOLE.y1, CORAL);
    };
    // One side wall: the tiles between the pilasters, the cornice's tier fronts, and on the poster's side the
    // pilaster's tiled front with the mouth cut out and its stepped corners.
    const sideWall = (sign) => {
      const hasMouth = sign === surroundSide, p = plane(SIDE, 5, hasMouth ? mouthTrim : null);
      p.quad(-sideSpan, 0, sideSpan, HEIGHT);
      for (const [y0, y1, d] of TIERS) p.quad(-2.0, y0, 2.0, y1, d);
      if (hasMouth) {
        const [m0, m1] = mouth, s0 = surroundSide > 0 ? SURROUND.z0 : -SURROUND.z1, s1 = surroundSide > 0 ? SURROUND.z1 : -SURROUND.z0, d = SIDE - front;
        p.quad(s0, 0, s1, HOLE.y0, d); p.quad(s0, HOLE.y1, s1, SURROUND.y1, d);
        p.quad(s0, HOLE.y0, m0, HOLE.y1, d); p.quad(m1, HOLE.y0, s1, HOLE.y1, d);
        for (const [x0, x1, y0] of [[m0, m0 + 0.15, HOLE.y1 - 0.15], [m0, m0 + 0.08, HOLE.y1 - 0.27], [m1 - 0.15, m1, HOLE.y1 - 0.15], [m1 - 0.08, m1, HOLE.y1 - 0.27]])
          p.quad(x0, y0, x1, HOLE.y1, d + 0.001);
      }
      return p;
    };
    // The back wall: tiles under the sill and over the head, the cornice, the window's grille in its recess.
    const backWall = () => {
      const width = 2 * (dw + 2.5), p = plane(BACK, width, (paint) => {
        paint.clear(-WINDOW.x, WINDOW.sill, WINDOW.x, WINDOW.head);
        frameRound(paint, -WINDOW.x, WINDOW.sill, WINDOW.x, WINDOW.head, 0.07, true);
        paint.clear(-WINDOW.x, WINDOW.sill, WINDOW.x, WINDOW.head);
        grille(paint, -WINDOW.x, WINDOW.sill, WINDOW.x, WINDOW.grille);
      });
      p.quad(-endSpan, 0, endSpan, WINDOW.sill);
      p.quad(-endSpan, WINDOW.sill, -WINDOW.x, WINDOW.head); p.quad(WINDOW.x, WINDOW.sill, endSpan, WINDOW.head);
      p.quad(-endSpan, WINDOW.head, endSpan, HEIGHT);
      for (const [y0, y1, d] of TIERS) p.quad(-dw - 2.0, y0, dw + 2.0, y1, d);
      p.quad(-WINDOW.x, WINDOW.sill, WINDOW.x, WINDOW.grille, BACK - 2.62);
      // The poster pilaster's door-side face looks this way too.
      const x0 = surroundSide > 0 ? -(SIDE) : front, x1 = surroundSide > 0 ? -front : SIDE;
      p.quad(x0, 0, x1, SURROUND.y1, BACK - SURROUND.z0);
      return p;
    };
    // The door's wall: tiles either side of the doorway and over its stepped arch, coral trim round the opening.
    const frontWall = () => {
      const width = 2 * (dw + 2.5), p = plane(FRONT, width, (paint) => {
        for (let k = 0; k < ARCH.length; k++) {
          const [x, y] = ARCH[k], inner = k + 1 < ARCH.length ? ARCH[k + 1][0] : 0;
          paint.rect(-x, y, -inner, y + 0.07, CORAL); paint.rect(inner, y, x, y + 0.07, CORAL);
          paint.rect(-x - 0.07, y - (k ? ARCH[k][1] - ARCH[k - 1][1] : y), -x, y + 0.07, CORAL);
          paint.rect(x, y - (k ? ARCH[k][1] - ARCH[k - 1][1] : y), x + 0.07, y + 0.07, CORAL);
        }
      });
      p.quad(-endSpan, 0, -half, HEIGHT); p.quad(half, 0, endSpan, HEIGHT);
      for (let k = 0; k < ARCH.length; k++) {
        const [x, y] = ARCH[k], inner = k + 1 < ARCH.length ? ARCH[k + 1][0] : 0;
        p.quad(-x, y, -inner, HEIGHT); p.quad(inner, y, x, HEIGHT);
      }
      for (const [y0, y1, d] of TIERS) p.quad(-dw - 2.0, y0, dw + 2.0, y1, d);
      // The poster pilaster's bed-side face.
      const x0 = surroundSide > 0 ? front : -SIDE, x1 = surroundSide > 0 ? SIDE : -front;
      p.quad(x0, 0, x1, SURROUND.y1, FRONT + SURROUND.z1);
      return p;
    };
    // A wrought-iron balconette: rails, uprights, and a pair of curls in every bay, drawn on the window's clear canvas.
    const grille = (paint, x0, y0, x1, y1) => {
      const { ctx, col, row } = paint;
      ctx.fillStyle = IRON;
      paint.rect(x0, y1 - 0.035, x1, y1, IRON); paint.rect(x0, y0, x1, y0 + 0.035, IRON);
      const bays = 10, step = (x1 - x0) / bays;
      for (let k = 0; k <= bays; k++) paint.rect(x0 + k * step - 0.012, y0, x0 + k * step + 0.012, y1, IRON);
      ctx.strokeStyle = IRON; ctx.lineWidth = 2.5; ctx.lineCap = "round";
      const curl = (cx, cy, r, turn) => {
        ctx.beginPath();
        for (let t = 0; t <= 1.0001; t += 0.04) {
          const a = turn * (t * Math.PI * 2.6) - Math.PI / 2, rr = r * (1 - t * 0.78);
          const x = col(cx) + Math.cos(a) * rr * PX, y = row(cy) - Math.sin(a) * rr * PX;
          if (t === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      };
      for (let k = 0; k < bays; k++) {
        const cx = x0 + (k + 0.5) * step, top = y1 - 0.035, low = y0 + 0.035, r = Math.min(step * 0.42, (top - low) / 4);
        curl(cx, top - r, r, k & 1 ? 1 : -1);
        curl(cx, low + r, r, k & 1 ? -1 : 1);
        paint.rect(cx - 0.01, (top + low) / 2 - 0.05, cx + 0.01, (top + low) / 2 + 0.05, IRON);
      }
    };

    const left = sideWall(1).finish(), right = sideWall(-1).finish(), back = backWall().finish(), door = frontWall().finish();
    // A plane's local +z faces into the room once the node yaws it: the bed's wall turns -90 degrees, the right +90,
    // the window's 180.
    const walls = [
      { geometry: left, rotation: { x: 0, y: -Math.PI / 2, z: 0 } },
      { geometry: right, rotation: { x: 0, y: Math.PI / 2, z: 0 } },
      { geometry: back, rotation: { x: 0, y: Math.PI, z: 0 } },
      { geometry: door, rotation: { x: 0, y: 0, z: 0 } }
    ];

    // The coffered ceiling: six bays across each way, a scalloped shell in each, drawn on one canvas.
    const cx = 2.4 + dw, cz = 2.4;
    const ceilingGeometry = (() => {
      const w = Math.round(2 * cx * CEIL_PX), h = Math.round(2 * cz * CEIL_PX), canvas = canvasOf(w, h), ctx = canvas.getContext("2d");
      const image = ctx.createImageData(w, h), ink = (hex) => hexToRgb(hex);
      const C = { dark: ink(CORAL_DARK), base: ink(CORAL), light: ink(CORAL_LIGHT), shadow: ink(CORAL_SHADOW), boss: ink("#f0d9a8"), gold: ink("#e8b04a") };
      const bw = w / 6, bh = h / 6;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const bx = (x % bw) - bw / 2 + 0.5, by = (y % bh) - bh / 2 + 0.5, R = Math.min(bw, bh) * 0.42;
        const d = Math.hypot(bx, by), a = Math.atan2(by, bx), edge = R * (0.86 + 0.14 * Math.abs(Math.cos(6 * a)));
        let c = C.dark;
        if (d < 2.6) c = C.boss;
        else if (d < 4) c = C.gold;
        else if (d < edge - 1) c = Math.abs(Math.sin(6 * a)) < 0.16 ? C.base : (d % 5 < 1 ? C.base : C.light);
        else if (d < edge + 0.6) c = C.shadow;
        const at = (y * w + x) * 4;
        image.data[at] = c[0]; image.data[at + 1] = c[1]; image.data[at + 2] = c[2]; image.data[at + 3] = 255;
      }
      ctx.putImageData(image, 0, 0);
      const geo = { verts: [-cx, -cz, -(HEIGHT - 0.005), cx, -cz, -(HEIGHT - 0.005), cx, cz, -(HEIGHT - 0.005), -cx, cz, -(HEIGHT - 0.005)],
        faces: [{ i: [0, 1, 2, 3], color: [255, 255, 255], emissive: 0 }], lines: [], castShadow: false };
      geo.imageSurface = { canvas, version: 1, rect: [-cx, -cz, 2 * cx, 2 * cz], background: null, tessellated: false };
      return geo;
    })();
    // Pitched a quarter turn about x, the plane faces down: its local y runs to the window (+z), local z down.
    const ceiling = { geometry: ceilingGeometry, rotation: { x: Math.PI / 2, y: 0, z: 0 } };

    // Everything else in the room's frame. `room` is a box from two corners.
    const parts = [];
    const room = (x0, y0, z0, x1, y1, z1, color, emissive = 0) => parts.push(box({ w: x1 - x0, h: y1 - y0, d: z1 - z0, color, emissive, offset: { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2 } }));
    // The cornice's tiers: coral bodies just behind the tiled fronts, so their undersides show, wall by wall.
    for (const [y0, y1, d] of TIERS) {
      room(SIDE - d + 0.003, y0, -2.0, SIDE, y1, 2.0, CORAL_DARK);
      room(-SIDE, y0, -2.0, -SIDE + d - 0.003, y1, 2.0, CORAL_DARK);
      room(-dw - 2.0, y0, BACK - d + 0.003, dw + 2.0, y1, BACK, CORAL_DARK);
      room(-dw - 2.0, y0, -FRONT, dw + 2.0, y1, -FRONT + d - 0.003, CORAL_DARK);
    }
    // The corner pilasters: a coral shaft across each rounded corner, rounded bands up it, a stepped corbel under the
    // cornice. `diagonal` builds a part `out` metres proud of the shaft's face, centred on the corner's line.
    const diagonal = (sx, sz, y0, y1, length, proud, depth, color) => {
      const g = box({ w: length, h: y1 - y0, d: depth, color, offset: { x: 0, y: (y0 + y1) / 2, z: 0 } });
      turnedY(g, Math.atan2(sx, sz));
      const along = (CHAMFER / 2) * Math.SQRT2 - proud + depth / 2, ux = sx / Math.SQRT2, uz = sz / Math.SQRT2;
      // The corner line's middle, |x| - dw = |z| = CHAMFER / 2, then out along the diagonal.
      moved(g, sx * dw + ux * along, 0, uz * along);
      parts.push(g);
    };
    for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      diagonal(sx, sz, 0, HEIGHT, 0.95, 0, 0.6, CORAL);
      for (const y of [0.0, ZONE.dado - 0.02, 2.2]) diagonal(sx, sz, y, y + 0.07, 0.95, 0.025, 0.6, CORAL_LIGHT);
      [[3.2, 3.3, 0.04], [3.3, 3.4, 0.08], [3.4, 3.5, 0.12]].forEach(([y0, y1, p], k) => diagonal(sx, sz, y0, y1, 0.95, p, 0.6, k === 1 ? CORAL_LIGHT : CORAL_DARK));
    }
    // The doorway: coral jambs over the carved reveal, coral backs to the arch's tiled steps, and stepped corbels
    // carrying it at the shoulders.
    for (const s of [-1, 1]) {
      room(s > 0 ? half - 0.05 : -half - 0.2, 0, -FRONT - 0.36, s > 0 ? half + 0.2 : -half + 0.05, ARCH[0][1], -FRONT + 0.01, CORAL);
      room(s > 0 ? half - 0.06 : -half - 0.2, ARCH[0][1] - 0.06, -FRONT - 0.36, s > 0 ? half + 0.2 : -half + 0.06, ARCH[0][1], -FRONT + 0.015, CORAL_LIGHT);
      [[2.55, 2.65, 0.06], [2.65, 2.75, 0.12], [2.75, 2.85, 0.18]].forEach(([y0, y1, p], k) => {
        const x0 = s > 0 ? half - 0.02 : -half - 0.28, x1 = s > 0 ? half + 0.28 : -half + 0.02;
        room(x0, y0, -FRONT, x1, y1, -FRONT + p, k === 1 ? CORAL_LIGHT : CORAL);
      });
    }
    for (let k = 0; k < ARCH.length; k++) {
      const [x, y] = ARCH[k], inner = k + 1 < ARCH.length ? ARCH[k + 1][0] : 0;
      room(-x, y, -FRONT - 0.07, -inner, HEIGHT, -FRONT - 0.004, CORAL);
      room(inner, y, -FRONT - 0.07, x, HEIGHT, -FRONT - 0.004, CORAL);
    }
    // The doors, folded back flat to the corridor's walls just past the jambs: warm planks, a square grid of
    // battens and a round boss where they cross.
    for (const s of [-1, 1]) {
      const face = s * (half - 0.03), back = face + s * 0.06, z0 = -FRONT - 1.35, z1 = -FRONT - 0.4, top = ARCH[0][1] - 0.02;
      room(Math.min(face, back), 0.02, z0, Math.max(face, back), top, z1, WOOD);
      const proud = (depth) => [Math.min(face, face - s * depth), Math.max(face, face - s * depth)];
      const [bx0, bx1] = proud(0.018), cols = [z0 + 0.06, (z0 + z1) / 2, z1 - 0.06], rows = 7;
      for (const z of cols) room(bx0, 0.02, z - 0.025, bx1, top, z + 0.025, WOOD_DARK);
      for (let r = 0; r < rows; r++) {
        const y = 0.12 + r * (top - 0.24) / (rows - 1);
        room(bx0, y - 0.025, z0, bx1, y + 0.025, z1, WOOD_DARK);
        const [sx0, sx1] = proud(0.04);
        for (const z of cols) {
          room(sx0, y - 0.03, z - 0.02, sx1, y + 0.03, z + 0.02, BOSS);
          room(sx0, y - 0.02, z - 0.03, sx1, y + 0.02, z + 0.03, BOSS);
        }
      }
    }
    // The window: coral jambs over the carved reveal, a coral lintel stepping down at its corners, and a pale stone
    // sill with a lip.
    for (const s of [-1, 1]) {
      room(s > 0 ? WINDOW.x : -WINDOW.x - 0.22, WINDOW.sill - 0.1, BACK - 0.02, s > 0 ? WINDOW.x + 0.22 : -WINDOW.x, WINDOW.head + 0.1, BACK + 0.45, CORAL);
      room(s > 0 ? WINDOW.x - 0.32 : -WINDOW.x, WINDOW.head - 0.16, BACK - 0.01, s > 0 ? WINDOW.x : -WINDOW.x + 0.32, WINDOW.head, BACK + 0.4, CORAL);
      room(s > 0 ? WINDOW.x - 0.16 : -WINDOW.x, WINDOW.head - 0.32, BACK - 0.01, s > 0 ? WINDOW.x : -WINDOW.x + 0.16, WINDOW.head - 0.16, BACK + 0.4, CORAL_LIGHT);
    }
    room(-WINDOW.x - 0.2, WINDOW.head, BACK - 0.02, WINDOW.x + 0.2, WINDOW.head + 0.12, BACK + 0.45, CORAL_DARK);
    room(-WINDOW.x - 0.16, WINDOW.sill - 0.1, BACK - 0.14, WINDOW.x + 0.16, WINDOW.sill, BACK + 0.4, STONE);
    room(-WINDOW.x - 0.18, WINDOW.sill - 0.13, BACK - 0.17, WINDOW.x + 0.18, WINDOW.sill - 0.08, BACK - 0.12, STONE_SHADE);
    // The poster pilaster's coral cap.
    const capX0 = surroundSide > 0 ? front - 0.02 : -SIDE, capX1 = surroundSide > 0 ? SIDE : -front + 0.02;
    room(capX0, SURROUND.y1, SURROUND.z0 - 0.02, capX1, SURROUND.y1 + 0.06, SURROUND.z1 + 0.02, CORAL);
    // The ceiling's ribbed beams over the bay lines: a deep middle, a stepped rib each side.
    for (let k = 1; k < 6; k++) {
      const x = -cx + k * (2 * cx / 6), z = -cz + k * (2 * cz / 6);
      room(x - 0.06, HEIGHT - 0.24, -cz, x + 0.06, HEIGHT, cz, CORAL);
      room(x - 0.1, HEIGHT - 0.12, -cz, x + 0.1, HEIGHT, cz, CORAL_DARK);
      room(-cx, HEIGHT - 0.24, z - 0.06, cx, HEIGHT, z + 0.06, CORAL);
      room(-cx, HEIGHT - 0.12, z - 0.1, cx, HEIGHT, z + 0.1, CORAL_DARK);
    }
    const trim = noShadow(merge(...parts));

    // The lantern, under the middle beams' crossing: a chain, an iron cage with curled arms and amber panes.
    const lit = [], L = { y: 3.3, h: 0.36, w: 0.13 };
    const iron = (x0, y0, z0, x1, y1, z1) => lit.push(box({ w: x1 - x0, h: y1 - y0, d: z1 - z0, color: IRON, offset: { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2 } }));
    for (let y = HEIGHT - 0.24; y > L.y + L.h + 0.06; y -= 0.07) iron(-0.012, y - 0.05, -0.006, 0.012, y, 0.006), iron(-0.006, y - 0.085, -0.012, 0.006, y - 0.035, 0.012);
    iron(-L.w - 0.02, L.y + L.h, -L.w - 0.02, L.w + 0.02, L.y + L.h + 0.03, L.w + 0.02);
    iron(-L.w * 0.6, L.y + L.h + 0.03, -L.w * 0.6, L.w * 0.6, L.y + L.h + 0.07, L.w * 0.6);
    iron(-L.w - 0.015, L.y - 0.02, -L.w - 0.015, L.w + 0.015, L.y + 0.01, L.w + 0.015);
    iron(-0.03, L.y - 0.09, -0.03, 0.03, L.y - 0.02, 0.03);
    for (const x of [-L.w, L.w]) for (const z of [-L.w, L.w]) iron(x - 0.012, L.y, z - 0.012, x + 0.012, L.y + L.h, z + 0.012);
    for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ex = ax * (L.w + 0.09), ez = az * (L.w + 0.09);
      iron(Math.min(ax * L.w, ex) - 0.008, L.y + L.h - 0.02, Math.min(az * L.w, ez) - 0.008, Math.max(ax * L.w, ex) + 0.008, L.y + L.h - 0.004, Math.max(az * L.w, ez) + 0.008);
      iron(ex - 0.02, L.y + L.h - 0.07, ez - 0.02, ex + 0.02, L.y + L.h - 0.02, ez + 0.02);
      iron(ex - ax * 0.04 - 0.008, L.y + L.h - 0.09, ez - az * 0.04 - 0.008, ex - ax * 0.04 + 0.008, L.y + L.h - 0.06, ez - az * 0.04 + 0.008);
    }
    lit.push(box({ w: 2 * L.w - 0.01, h: L.h - 0.02, d: 2 * L.w - 0.01, color: "#ffc867", emissive: 1, offset: { x: 0, y: L.y + L.h / 2, z: 0 } }));
    lit.push(box({ w: 0.05, h: 0.09, d: 0.05, color: "#fff2c0", emissive: 1, offset: { x: 0, y: L.y + 0.12, z: 0 } }));
    const lantern = noShadow(merge(...lit));
    return { walls, ceiling, trim, lantern };
  });
  BL.headquartersDenShell = { build, ZONE, TIERS };
})();
