// Cached geometry for the one dressed sleeping room, basement room 6 (door sign 3D3C7381), in the room's own frame:
// origin on the floor at the room's centre, +z toward the window, +x toward the bed's wall (the left as you walk
// in), so the scene turns it by `PI - room.angle`. `fit(room)` comes first: it reads the room's width and corridor,
// so the set stands against the walls of any 5 or 5.5 m room and the curtain fills its corridor. `SWAP` -1 puts the
// poster, its tunnel and miner on the bed's wall and the tank and skeleton painting on the right (+1 the reverse);
// the desk and the family picture keep their sides, since the bed is always rear-left. Round things are turned on a
// lathe or drawn along a path and shaded smooth (`turned`, `ball`, the shared `tube` and `torus`); flat ones keep
// their facets. `build()` returns the merged `solid` (desk, stools, tank stand, the rock round the poster's tunnel;
// `collisionGeometry` is its plain boxes), `deco` (frames, screens' cases, laptops, the plush, the guitar, no
// collision), `fine` (the small things a room away cannot show: fruit, candy, keys, pebbles, strings, the miner's
// parts), `glow` (the screens and the tunnel's sky) and `glass` (both bowls, the tank's panes and water, and the
// light the bowls throw on the desk). The moving parts have their own geometry (`turtle`, `turtleHead`, `poster`,
// `fan`, `led`, `screen`, `found`, `strands`), `bunting()` is the cut-paper flags on one clear canvas, their anchors
// are in `AT` and the poke spheres in `PICKS` (kind, variant, x, y, z, radius). `turtleAt(t, pose)` writes where the
// turtle is at clock `t` seconds along its route round the room: the same on every page. Pictures are pixel art
// painted in code; none copies a photograph or anyone's artwork.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const { geometry, pushVert, face, box, bevelBox, tube, torus, prism, merge, moved, turnedX, turnedY, turnedZ, shaded, cached, noShadow } = BL.models;
  const { mulberry32, hexToRgb } = BL.math;
  const TAU = Math.PI * 2;
  const SPOT = { basement: true, index: 6 };
  const SWAP = -1;
  // Authored for a 5 m room; `out` moves anything more than 0.9 m off the centre line out by the room's extra
  // half-width, and `swap` mirrors the poster's and the tank's pieces to their side before that.
  const FIT = { dw: 0, corridor: 3.7, room: null };
  const out = (x) => x + (x > 0.9 ? FIT.dw : x < -0.9 ? -FIT.dw : 0);
  const AT = {
    poster: { x: 0, y: 2.3, z: -1 },
    fan: { x: 0, y: 0.971, z: -1.05 },
    led: { x: 0, y: 0.943, z: -1.11 },
    screen: { x: 0, y: 0.97, z: -0.91 },
    curtain: { z: -3.9, top: 3.58, xs: [] },
    bump: 0
  };
  const POSTER = { width: 1, height: 1.5, open: 1.9 };
  // A small hole worn through the poster's lower part, over the tunnel's mouth beside the miner, in the art's
  // pixels (64 x 96): the miner's light blinks through it while the poster is down. Its column is the one over
  // z -1.1 on whichever wall the poster hangs.
  const HOLE_ROWS = ["..##..", ".####.", "#####.", ".#####", ".####.", "..#..."];
  const POSTER_HOLE = { x: 0, y: 80, z: -1.1 };
  const PIXEL = 1 / 64;

  // A picture: one ink index a pixel, row 0 at the top.
  const picture = (w, h) => {
    const px = new Uint8Array(w * h), inks = [null];
    const ink = (hex) => {
      let i = inks.indexOf(hex);
      if (i < 0) { i = inks.length; inks.push(hex); }
      return i;
    };
    const pic = {
      w, h, px, inks,
      set: (x, y, hex) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < w && y < h) px[y * w + x] = ink(hex); },
      rect: (x0, y0, x1, y1, hex) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) pic.set(x, y, hex); },
      ellipse: (cx, cy, rx, ry, hex) => {
        for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
          const dx = (x - cx) / rx, dy = (y - cy) / ry;
          if (dx * dx + dy * dy <= 1) pic.set(x, y, hex);
        }
      },
      line: (x0, y0, x1, y1, hex, wide = 0) => {
        const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
        for (let k = 0; k <= n; k++) {
          const x = x0 + (x1 - x0) * k / n, y = y0 + (y1 - y0) * k / n;
          if (wide) pic.rect(Math.round(x - wide), Math.round(y - wide), Math.round(x + wide), Math.round(y + wide), hex);
          else pic.set(x, y, hex);
        }
      },
      text: (words, x, y, hex, scale = 1) => {
        const glyphs = BL.hubModels.SIGN_GLYPHS;
        for (const ch of words) {
          if (ch === " ") { x += 3 * scale; continue; }
          const g = glyphs[ch];
          if (!g) throw new Error(`No sign glyph for "${ch}"`);
          for (let r = 0; r < g.length; r++) for (let c = 0; c < g[r].length; c++) if (g[r][c] === "1") pic.rect(x + c * scale, y + r * scale, x + c * scale + scale - 1, y + r * scale + scale - 1, hex);
          x += (g[0].length + 1) * scale;
        }
        return x;
      },
      textWidth: (words, scale = 1) => {
        let x = 0;
        for (const ch of words) x += ch === " " ? 3 * scale : (BL.hubModels.SIGN_GLYPHS[ch][0].length + 1) * scale;
        return x - scale;
      }
    };
    return pic;
  };
  // Bake a picture on a plane as rectangles of one ink, each a run along its row; `grow` grows each run down while
  // the rows under it match, which suits flat art and loses to plain runs on noisy art, so `paint` keeps whichever
  // has fewer quads. `o` is its top-left corner, `r` one pixel to the right, `d` one pixel down.
  const rectangles = (pic, o, r, d, emissive, grow) => {
    const geo = { verts: [], faces: [], lines: [] }, colors = pic.inks.map((hex) => hex && hexToRgb(hex)), { w, h, px } = pic;
    const used = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w;) {
      const c = px[y * w + x];
      if (!c || used[y * w + x]) { x++; continue; }
      let x1 = x;
      while (x1 < w && px[y * w + x1] === c && !used[y * w + x1]) x1++;
      let y1 = y + 1;
      for (; grow && y1 < h; y1++) {
        let k = x;
        while (k < x1 && px[y1 * w + k] === c && !used[y1 * w + k]) k++;
        if (k < x1) break;
      }
      for (let yy = y; yy < y1; yy++) used.fill(1, yy * w + x, yy * w + x1);
      const i = geo.verts.length / 3;
      for (const [u, v] of [[x, y1], [x1, y1], [x1, y], [x, y]]) {
        geo.verts.push(o[0] + r[0] * u + d[0] * v, o[1] + r[1] * u + d[1] * v, o[2] + r[2] * u + d[2] * v);
      }
      geo.faces.push({ i: [i, i + 1, i + 2, i + 3], color: colors[c], emissive });
      x = x1;
    }
    return geo;
  };
  const paint = (pic, o, r, d, emissive = 0) => {
    const runs = rectangles(pic, o, r, d, emissive, false), grown = rectangles(pic, o, r, d, emissive, true);
    return noShadow(grown.faces.length < runs.faces.length ? grown : runs);
  };
  // A quad faces along right x up. Facing the room, a picture on the left wall (+x) reads toward +z from its low
  // edge, one on the right wall (-x) toward -z from its high edge.
  const onLeftWall = (pic, x, top, zStart, pixel = PIXEL, emissive = 0) => paint(pic, [out(x), top, zStart], [0, 0, pixel], [0, -pixel, 0], emissive);
  const onRightWall = (pic, x, top, zStart, pixel = PIXEL, emissive = 0) => paint(pic, [out(x), top, zStart], [0, 0, -pixel], [0, -pixel, 0], emissive);

  const SKIN = "#d9a47a", SKIN_DARK = "#b98058", BROW = "#7a4e30", EYE = "#fbf7ee", PUPIL = "#2a1a12", LIP = "#8c4a3a";
  const PAINT_PINK = "#ff5fa2", PAINT_RED = "#e2264d";
  // A stock Ooga face and long hair in the family picture's style: block head, brow ridge, round eyes, broad nose.
  const oogaHead = (pic, cx, top, hair, crown, wavy) => {
    pic.rect(cx - 9, top + 1, cx + 8, top + 26, hair);
    if (wavy) for (let y = top + 4; y <= top + 26; y += 2) { pic.set(cx - 10, y, hair); pic.set(cx + 9, y + 1, hair); }
    pic.rect(cx - 7, top + 2, cx + 6, top + 15, SKIN);
    pic.rect(cx - 7, top + 15, cx + 6, top + 15, SKIN_DARK);
    pic.rect(cx - 7, top, cx + 6, top + 3, hair);
    pic.rect(cx - 6, top + 5, cx + 5, top + 5, BROW);
    for (const ex of [cx - 5, cx + 2]) { pic.rect(ex, top + 6, ex + 2, top + 8, EYE); pic.set(ex + (ex < cx ? 2 : 0), top + 7, PUPIL); }
    pic.rect(cx - 1, top + 9, cx, top + 10, SKIN_DARK);
    pic.rect(cx - 3, top + 12, cx + 2, top + 12, LIP);
    pic.set(cx - 4, top + 11, LIP); pic.set(cx + 3, top + 11, LIP);
    pic.rect(cx - 1, top + 4, cx, top + 4, PAINT_RED);
    for (const [x, y] of [[cx - 6, top + 10], [cx + 5, top + 10], [cx - 7, top + 8], [cx + 6, top + 8], [cx - 6, top + 12], [cx + 5, top + 12]]) pic.set(x, y, PAINT_PINK);
    pic.set(cx - 2, top + 13, PAINT_RED); pic.set(cx + 1, top + 13, PAINT_RED);
    crown.forEach((hex, k) => {
      const size = crown.big ? 2 : 1;
      for (let x = cx - 9 + k * (size + 2); x <= cx + 8; x += crown.length * (size + 2)) {
        pic.rect(x, top - 1 - size + 1, x + size, top, hex);
        if (crown.big) pic.set(x + 1, top - 2, hex);
      }
    });
  };
  const arms = (pic, cx, y0, y1) => { pic.rect(cx - 9, y0, cx - 8, y1, SKIN); pic.rect(cx + 7, y0, cx + 8, y1, SKIN); pic.rect(cx - 9, y1 + 1, cx - 8, y1 + 2, SKIN_DARK); pic.rect(cx + 7, y1 + 1, cx + 8, y1 + 2, SKIN_DARK); };
  const familyPicture = cached(() => {
    const pic = picture(80, 56), rand = mulberry32(611);
    pic.rect(0, 0, 79, 55, "#2f6b34");
    const LEAVES = ["#3c8a3e", "#4fa04a", "#255a2b", "#62b356"];
    for (let k = 0; k < 120; k++) pic.ellipse(rand() * 80, rand() * 56, 2 + rand() * 3, 1 + rand() * 2, LEAVES[k % LEAVES.length]);
    for (let k = 0; k < 16; k++) {
      const x = Math.floor(rand() * 78) + 1, y = Math.floor(rand() * 40) + 1;
      pic.rect(x - 1, y, x + 1, y, "#ff7fb6"); pic.rect(x, y - 1, x, y + 1, "#ff7fb6"); pic.set(x, y, "#ffd34d");
    }
    // Left: long dark hair, a coral strapless top, a long white tiered skirt.
    {
      const cx = 17, top = 10;
      oogaHead(pic, cx, top, "#4a2c1d", ["#ff6fa8", "#ff8a2a", "#e23b3b"], false);
      pic.rect(cx - 2, top + 16, cx + 1, top + 17, SKIN);
      pic.rect(cx - 7, top + 18, cx + 6, top + 19, SKIN);
      pic.rect(cx - 7, top + 20, cx + 6, top + 25, "#ff6f61");
      pic.rect(cx - 7, top + 20, cx + 6, top + 20, "#ff8f84");
      arms(pic, cx, top + 18, top + 29);
      for (let y = top + 26; y <= 53; y++) {
        const flare = Math.floor((y - top - 26) / 6);
        pic.rect(cx - 7 - flare, y, cx + 6 + flare, y, (y - top - 26) % 6 === 5 ? "#d9d1c0" : "#f4f1ea");
      }
      pic.rect(cx - 4, 54, cx - 2, 55, SKIN_DARK); pic.rect(cx + 1, 54, cx + 3, 55, SKIN_DARK);
    }
    // Middle: long wavy blonde hair, an orange tie-front top and shorts, tall black boots, the biggest crown.
    {
      const cx = 40, top = 6, crown = ["#ff6fa8", "#ff8a2a", "#ffb48a"];
      crown.big = true;
      oogaHead(pic, cx, top, "#e2bd5e", crown, true);
      for (let y = top + 4; y <= top + 24; y += 3) pic.set(cx - 9, y, "#f3d98a");
      pic.rect(cx - 2, top + 16, cx + 1, top + 17, SKIN);
      pic.rect(cx - 7, top + 18, cx + 6, top + 25, "#f08a24");
      pic.rect(cx - 1, top + 24, cx, top + 26, "#c9661a"); pic.set(cx - 2, top + 27, "#c9661a"); pic.set(cx + 1, top + 27, "#c9661a");
      pic.rect(cx - 6, top + 26, cx + 5, top + 27, SKIN);
      pic.rect(cx - 7, top + 28, cx + 6, top + 32, "#e37a1c");
      pic.rect(cx, top + 30, cx - 1, top + 32, "#c9661a");
      arms(pic, cx, top + 18, top + 30);
      pic.rect(cx - 6, top + 33, cx - 2, top + 37, SKIN); pic.rect(cx + 1, top + 33, cx + 5, top + 37, SKIN);
      pic.rect(cx - 6, top + 38, cx - 2, 54, "#1d1b1a"); pic.rect(cx + 1, top + 38, cx + 5, 54, "#1d1b1a");
      pic.rect(cx - 7, 55, cx - 1, 55, "#111010"); pic.rect(cx, 55, cx + 6, 55, "#111010");
      pic.rect(cx - 6, top + 38, cx - 2, top + 38, "#3a3633"); pic.rect(cx + 1, top + 38, cx + 5, top + 38, "#3a3633");
    }
    // Right: long blonde hair, an orange-yellow tiered dress with puffed sleeves.
    {
      const cx = 63, top = 10;
      oogaHead(pic, cx, top, "#d9b45a", ["#ff6fa8", "#ffb48a", "#fff7f0", "#9be3c4"], false);
      pic.rect(cx - 2, top + 16, cx + 1, top + 17, SKIN);
      pic.rect(cx - 10, top + 18, cx - 7, top + 21, "#f6a623"); pic.rect(cx + 6, top + 18, cx + 9, top + 21, "#f6a623");
      pic.rect(cx - 9, top + 22, cx - 8, top + 29, SKIN); pic.rect(cx + 7, top + 22, cx + 8, top + 29, SKIN);
      for (let y = top + 18; y <= top + 36; y++) {
        const flare = Math.max(0, Math.floor((y - top - 26) / 4));
        pic.rect(cx - 7 - flare, y, cx + 6 + flare, y, y > top + 25 && (y - top - 26) % 4 === 3 ? "#d98a14" : "#f6a623");
      }
      pic.rect(cx - 2, top + 18, cx + 1, top + 19, SKIN);
      pic.rect(cx - 5, top + 37, cx - 2, 53, SKIN); pic.rect(cx + 1, top + 37, cx + 4, 53, SKIN);
      pic.rect(cx - 6, 54, cx - 2, 55, SKIN_DARK); pic.rect(cx + 1, 54, cx + 5, 55, SKIN_DARK);
    }
    return pic;
  });
  // An Ooga skeleton dancing with maracas under a festive night: papel picado, stars, candles, a marigold garland.
  const skullPainting = cached(() => {
    const pic = picture(48, 64), rand = mulberry32(907);
    for (let y = 0; y < 64; y++) pic.rect(0, y, 47, y, y < 22 ? "#24133f" : y < 44 ? "#331a55" : "#43206a");
    for (let k = 0; k < 26; k++) pic.set(rand() * 48, 9 + rand() * 30, k % 3 ? "#cfc3ff" : "#fff2a8");
    pic.line(0, 2, 47, 3, "#1a0d2c");
    const FLAGS = ["#ff4f9a", "#ffb02e", "#3fd6a0", "#58a8ff", "#c56bff"];
    for (let k = 0; k < 6; k++) {
      const x = 1 + k * 8;
      pic.rect(x, 3, x + 5, 8, FLAGS[k % FLAGS.length]);
      pic.set(x + 1, 5, "#24133f"); pic.set(x + 4, 5, "#24133f"); pic.set(x + 2, 7, "#24133f"); pic.set(x + 3, 7, "#24133f");
      pic.set(x, 8, "#24133f"); pic.set(x + 5, 8, "#24133f");
    }
    const BONE = "#efe9dc", SHADE = "#bdb4a3", HOLE = "#1b1026";
    // Skull with a marigold crown, tilted into the dance.
    pic.rect(19, 14, 29, 23, BONE); pic.rect(20, 24, 28, 26, BONE); pic.rect(19, 23, 29, 23, SHADE);
    pic.rect(20, 17, 22, 19, HOLE); pic.rect(26, 17, 28, 19, HOLE);
    pic.set(24, 21, HOLE); pic.set(23, 21, HOLE);
    for (let x = 21; x <= 27; x += 2) pic.set(x, 25, HOLE);
    for (let x = 18; x <= 30; x += 2) { pic.rect(x, 12, x + 1, 13, "#ff9a1f"); pic.set(x, 11, "#ffc23a"); }
    // Garland, ribs and spine.
    for (let x = 18; x <= 30; x += 2) pic.rect(x, 28 + (x % 4 ? 1 : 0), x + 1, 29 + (x % 4 ? 1 : 0), "#ff8a1a");
    pic.rect(23, 30, 25, 44, BONE);
    for (let y = 32; y <= 40; y += 2) pic.rect(19, y, 29, y, y % 4 ? BONE : SHADE);
    pic.rect(19, 42, 29, 44, BONE);
    // Arms: the left one up with a maraca, the right one out low with the other.
    pic.line(19, 31, 12, 24, BONE, 0.5); pic.line(12, 24, 9, 15, BONE, 0.5);
    pic.ellipse(8, 11, 3, 3.5, "#e8342e"); pic.rect(7, 9, 9, 9, "#ffd23a"); pic.line(8, 14, 9, 16, "#7a4a22");
    pic.line(29, 31, 36, 36, BONE, 0.5); pic.line(36, 36, 40, 33, BONE, 0.5);
    pic.ellipse(42, 30, 3, 3.5, "#2fbf6b"); pic.rect(41, 28, 43, 28, "#ff4f9a"); pic.line(41, 33, 40, 34, "#7a4a22");
    // Banana-leaf skirt, then legs: one planted, one kicked up in the step.
    for (let x = 18; x <= 30; x++) pic.rect(x, 45, x, 51 + (x % 3), x % 2 ? "#3aa845" : "#58c24f");
    pic.line(21, 52, 18, 60, BONE, 0.5); pic.rect(15, 61, 19, 62, BONE);
    pic.line(27, 52, 33, 55, BONE, 0.5); pic.line(33, 55, 34, 61, BONE, 0.5); pic.rect(34, 60, 37, 61, BONE);
    // Candles on the floor line.
    for (const x of [4, 42]) {
      pic.rect(x, 54, x + 2, 62, "#f3ead2"); pic.rect(x + 1, 51, x + 1, 53, "#ffcc33"); pic.set(x + 1, 50, "#fff3b0");
    }
    pic.rect(0, 63, 47, 63, "#1a0d2c");
    return pic;
  });
  // The poster's own adventure: an Ooga cave-girl in a fur dress on a cliff with her club, a sunset and a volcano.
  const posterArt = cached(() => {
    const pic = picture(64, 96);
    const SKY = ["#3b2160", "#5a2a6e", "#8a3570", "#c2416b", "#e8634a", "#f28c38", "#ffb453", "#ffd27a"];
    for (let y = 0; y < 66; y++) pic.rect(0, y, 63, y, SKY[Math.min(SKY.length - 1, Math.floor(y / 8.4))]);
    pic.ellipse(20, 64, 11, 9, "#ffe39a"); pic.ellipse(20, 64, 8, 6.5, "#fff2c4");
    // The volcano, far off: a dark cone, a glowing lip and a smoke column.
    for (let y = 44; y < 68; y++) { const half = 4 + (y - 44) * 0.9; pic.rect(Math.round(50 - half), y, Math.round(50 + half), y, "#4a2a4a"); }
    pic.rect(46, 44, 54, 45, "#ff6a1f"); pic.rect(48, 46, 49, 50, "#ff8a2a"); pic.rect(52, 46, 52, 49, "#ff8a2a");
    for (let k = 0; k < 6; k++) pic.ellipse(49 + k * 1.6, 40 - k * 5, 3 + k * 0.7, 2.4 + k * 0.4, k % 2 ? "#6a5470" : "#7d6683");
    // Far hills and the sea of jungle below.
    for (let x = 0; x < 64; x++) { const h = 64 + Math.round(2 * Math.sin(x * 0.35) + 1.5 * Math.sin(x * 0.9)); pic.rect(x, h, x, 72, "#2d1f3d"); }
    for (let x = 0; x < 64; x++) pic.rect(x, 72, x, 95, x % 3 ? "#1f3b2a" : "#264a32");
    // The cliff she stands on, rising from the lower left.
    for (let x = 0; x < 44; x++) { const top = Math.round(70 - Math.min(x, 26) * 0.35 + (x > 30 ? (x - 30) * 1.6 : 0)); pic.rect(x, top, x, 95, x % 4 === 1 ? "#5a3a26" : "#4a2e1e"); }
    for (let x = 0; x < 30; x += 3) pic.rect(x, 62 - Math.round(Math.min(x, 26) * 0.35) + 2, x + 1, 62 - Math.round(Math.min(x, 26) * 0.35) + 2, "#6b4a30");
    // The cave-girl, standing tall on the ledge: fur dress to the knee, wrapped fur boots, club up on her shoulder.
    const cx = 20, feet = 60, FUR = "#d9a441", SPOT = "#5a3a1a", HAIR = "#7a3a1e";
    pic.rect(cx - 5, feet - 34, cx + 4, feet - 22, HAIR);
    pic.rect(cx - 4, feet - 33, cx + 3, feet - 25, SKIN);
    pic.rect(cx - 4, feet - 34, cx + 3, feet - 32, HAIR);
    pic.rect(cx - 3, feet - 30, cx - 2, feet - 30, PUPIL); pic.rect(cx + 1, feet - 30, cx + 2, feet - 30, PUPIL);
    pic.rect(cx - 3, feet - 31, cx + 2, feet - 31, BROW);
    pic.rect(cx - 1, feet - 28, cx, feet - 28, SKIN_DARK); pic.rect(cx - 2, feet - 26, cx + 1, feet - 26, LIP);
    pic.rect(cx - 1, feet - 24, cx, feet - 23, SKIN);
    pic.rect(cx - 5, feet - 22, cx + 4, feet - 9, FUR);
    pic.rect(cx - 6, feet - 12, cx + 5, feet - 9, FUR);
    for (const [x, y] of [[-3, -20], [2, -19], [0, -16], [-4, -14], [3, -13], [-1, -11], [4, -10], [-5, -10]]) pic.set(cx + x, feet + y, SPOT);
    pic.rect(cx - 6, feet - 9, cx + 5, feet - 9, "#b8862e");
    pic.rect(cx - 7, feet - 21, cx - 6, feet - 12, SKIN); pic.rect(cx - 7, feet - 11, cx - 6, feet - 10, SKIN_DARK);
    pic.rect(cx - 4, feet - 8, cx - 2, feet - 4, SKIN); pic.rect(cx + 1, feet - 8, cx + 3, feet - 4, SKIN);
    pic.rect(cx - 5, feet - 3, cx - 2, feet, "#8a5a32"); pic.rect(cx + 1, feet - 3, cx + 4, feet, "#8a5a32");
    pic.rect(cx - 5, feet - 2, cx - 2, feet - 2, "#a8703e"); pic.rect(cx + 1, feet - 2, cx + 4, feet - 2, "#a8703e");
    pic.rect(cx + 5, feet - 21, cx + 6, feet - 15, SKIN); pic.rect(cx + 6, feet - 25, cx + 7, feet - 21, SKIN);
    pic.line(cx + 7, feet - 23, cx + 13, feet - 37, "#6b4426", 1);
    pic.ellipse(cx + 14, feet - 40, 2.6, 3.4, "#8a5a32"); pic.set(cx + 15, feet - 41, "#a8703e");
    // Title in the island's sign letters, with a dark edge, and a paper border.
    const title = (words, y) => {
      const x = Math.round((64 - pic.textWidth(words, 1)) / 2);
      for (const [dx, dy] of [[1, 1], [-1, 0], [1, 0], [0, -1], [0, 1]]) pic.text(words, x + dx, y + dy, "#2a1530");
      pic.text(words, x, y, "#fff1c9");
    };
    title("ONE MILLION", 4);
    title("SATS B.C.", 12);
    pic.rect(0, 0, 63, 0, "#efe0c0"); pic.rect(0, 95, 63, 95, "#efe0c0"); pic.rect(0, 0, 0, 95, "#efe0c0"); pic.rect(63, 0, 63, 95, "#efe0c0");
    // Worn through: torn pale paper round the edge, then nothing.
    const hx = POSTER_HOLE.x, hy = POSTER_HOLE.y;
    for (let r = 0; r < HOLE_ROWS.length; r++) for (let c = 0; c < 6; c++) if (HOLE_ROWS[r][c] === "#") {
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) if ((r + c + dx) % 3) pic.set(hx + c + dx, hy + r + dy, "#e8d8b0");
    }
    for (let r = 0; r < HOLE_ROWS.length; r++) for (let c = 0; c < 6; c++) if (HOLE_ROWS[r][c] === "#") pic.px[(hy + r) * 64 + hx + c] = 0;
    return pic;
  });
  // Green aurora over blocky dark peaks and a still lake: one panorama sampled across the screens.
  const AURORA = ["#06131c", "#0b2430", "#11414a", "#1d7a64", "#2fbf7e", "#5dff9e", "#c8ffe0", "#2b3d47", "#1c2a31", "#dcecf0"];
  const ridge = (u) => 0.5 - 0.15 * Math.max(0, 1 - Math.abs(u - 0.16) * 5) - 0.19 * Math.max(0, 1 - Math.abs(u - 0.84) * 4) - 0.08 * Math.max(0, 1 - Math.abs(u - 0.47) * 7)
    + 0.02 * ((Math.floor(u * 52) * 7) % 3);
  const auroraAt = (u, v) => {
    const shore = 0.7, below = v > shore, y = below ? shore - (v - shore) * 1.4 : v, peak = ridge(u);
    if (y >= peak) {
      const snow = y < peak + 0.05 && (Math.floor(u * 60) + Math.floor(y * 40)) % 3 !== 0;
      return below ? (Math.floor(v * 200) % 4 ? 7 : 8) : snow ? 9 : 7;
    }
    const ribbon = 0.24 + 0.08 * Math.sin(u * 7.1 + 0.6) + 0.03 * Math.sin(u * 23);
    const d = Math.abs(y - ribbon), streak = 0.5 + 0.5 * Math.sin(u * 61);
    let c = d < 0.022 ? 6 : d < 0.055 ? 5 : d < 0.1 + streak * 0.05 ? 4 : d < 0.17 ? 3 : y < 0.42 ? 2 : 1;
    if (y < ribbon && d > 0.03) c = Math.max(c - 1, 1);
    if (!below && c <= 2 && ((Math.floor(u * 997) * 31 + Math.floor(v * 613) * 17) % 89 === 0)) c = 6;
    if (below) { c = Math.max(1, c - 2); if (Math.floor(v * 300) % 6 === 0) c = Math.max(1, c - 1); }
    return c;
  };
  const auroraPicture = (w, h, from, to) => {
    const pic = picture(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) pic.set(x, y, AURORA[auroraAt(from + (to - from) * (x + 0.5) / w, (y + 0.5) / h)]);
    return pic;
  };
  const textPicture = (words, w, h, ink, back) => {
    const pic = picture(w, h);
    pic.rect(0, 0, w - 1, h - 1, back);
    pic.text(words, Math.round((w - pic.textWidth(words)) / 2), Math.round((h - 5) / 2), ink);
    return pic;
  };

  // ---------- forms ----------
  const rgb = (c) => typeof c === "string" ? hexToRgb(c) : c;
  // A colour `k` of the way from one to another, as a face takes it.
  const tint = (a, b, k) => { const p = rgb(a), q = rgb(b); return [Math.round(p[0] + (q[0] - p[0]) * k), Math.round(p[1] + (q[1] - p[1]) * k), Math.round(p[2] + (q[2] - p[2]) * k)]; };
  // The same odd number for the same two whole numbers, 0 to 1: a fleck's shade, a pebble's lean.
  const speck = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  // A part turned about y from a profile of [radius, height], read up its outside and down its inside. `ink(t, a)`
  // colours the band `t` of the way along the profile at angle `a` round it, so a fruit can blush on one side;
  // `warp(a, t)` scales the radius there, for what is not quite round (a husk, a rock, a marigold).
  const turned = (profile, segments, ink, { emissive = 0, warp = null } = {}) => {
    const geo = geometry(), n = profile.length - 1;
    const rings = profile.map(([r, y], p) => {
      const ring = [];
      for (let s = 0; s < segments; s++) {
        const a = s / segments * TAU, rr = warp ? r * warp(a, p / n) : r;
        ring.push(pushVert(geo, Math.cos(a) * rr, y, Math.sin(a) * rr));
      }
      return ring;
    });
    for (let p = 0; p < n; p++) for (let s = 0; s < segments; s++) {
      const s2 = (s + 1) % segments;
      face(geo, [rings[p][s], rings[p + 1][s], rings[p + 1][s2], rings[p][s2]], rgb(typeof ink === "function" ? ink((p + 0.5) / n, (s + 0.5) / segments * TAU) : ink), { emissive });
    }
    return geo;
  };
  // A ball, `squash` its height against its width.
  const ball = (r, ink, segments = 8, bands = 4, squash = 1, opts) =>
    turned(Array.from({ length: bands + 1 }, (_, k) => [Math.sin(k / bands * Math.PI) * r, -Math.cos(k / bands * Math.PI) * r * squash]), segments, ink, opts);
  const stretched = (geo, sx, sy, sz) => {
    const v = geo.verts;
    for (let i = 0; i < v.length; i += 3) { v[i] *= sx; v[i + 1] *= sy; v[i + 2] *= sz; }
    return geo;
  };
  // A part built round its own origin, tipped (`pitch` leans its top toward +z, `roll` toward -x), turned and stood
  // in the room.
  const set = (geo, x, y, z, yaw = 0, pitch = 0, roll = 0) => {
    if (pitch) turnedX(geo, pitch);
    if (roll) turnedZ(geo, roll);
    if (yaw) turnedY(geo, yaw);
    return moved(geo, out(x), y, z);
  };
  // A box from its two corners, in the room's frame; `slab` the same with its edges chamfered, like planed timber.
  const block = (x0, y0, z0, x1, y1, z1, color, emissive = 0) => box({ w: x1 - x0, h: y1 - y0, d: z1 - z0, color, emissive, offset: { x: out((x0 + x1) / 2), y: (y0 + y1) / 2, z: (z0 + z1) / 2 } });
  const slab = (x0, y0, z0, x1, y1, z1, color, bevel) => bevelBox({ w: x1 - x0, h: y1 - y0, d: z1 - z0, color, bevel, offset: { x: out((x0 + x1) / 2), y: (y0 + y1) / 2, z: (z0 + z1) / 2 } });
  const swap = (x0, y0, z0, x1, y1, z1, color, emissive = 0) => block(Math.min(SWAP * x0, SWAP * x1), y0, z0, Math.max(SWAP * x0, SWAP * x1), y1, z1, color, emissive);
  const swapSlab = (x0, y0, z0, x1, y1, z1, color, bevel) => slab(Math.min(SWAP * x0, SWAP * x1), y0, z0, Math.max(SWAP * x0, SWAP * x1), y1, z1, color, bevel);
  // A moving part's own geometry, mirrored to face the room from the poster's wall (+x on the right wall).
  const facing = (x0, y0, z0, x1, y1, z1, color, emissive = 0) => box({ w: x1 - x0, h: y1 - y0, d: z1 - z0, color, emissive, offset: { x: SWAP * (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2 } });
  // The lantern lights the room when the sun does not: every face keeps at least this much of its own colour in
  // the dark.
  const LAMP = 0.24;
  const lamplit = (geo) => {
    for (const f of geo.faces) if (f.emissive < LAMP) f.emissive = LAMP;
    return geo;
  };
  // What the room's builders fill: `solid` (collides, casts), `deco` and `fine` (the small things, shown only from
  // near), each with `round` parts shaded smooth and `flat` ones that keep their facets; `glow`, lit pictures; `glass`.
  const groups = () => ({ solid: { round: [], flat: [] }, deco: { round: [], flat: [] }, fine: { round: [], flat: [] }, glow: [], glass: { round: [], flat: [] } });
  const WOOD = "#8a5a32", WOOD_LIGHT = "#a8703e", WOOD_DARK = "#5c3a1e", WALNUT = "#6b4a2b", IRON = "#2c2e33", PLASTIC = "#1c1d21", BRASS = "#c79a3e";
  // The carved walls step on the island's quarter-metre grid: the left wall's face lies 2.39 to 2.64 out, the right
  // wall's 2.38 to 2.65, so what hangs on them stands on the nearest face and what stands against them clears it.
  const WALL_LEFT = 2.33;
  const DESK = { x0: -2.4, x1: -1.65, z0: 0.1, z1: 1.9, top: 0.74 };
  const MONITORS = [0.42, 1.0, 1.58];
  const LAPTOPS = [0.5, 1.5];
  const STOOLS = [0.5, 1.5];
  const FRUIT = { x: -1.88, z: 1.0 }, CANDY = { x: -1.86, z: 0.2 };
  const TANK = { x0: 1.45, x1: 2.25, z0: -1.95, z1: -1.45, stand: 0.55, tank: 0.42 };
  const HOLE = { z0: -1.35, z1: -0.65, y0: 0.925, y1: 1.775, front: -2.05, back: -2.37 };
  const SURROUND = { z0: -1.58, z1: -0.42, y0: 0, y1: 2.18 };

  // The desk: a top of five walnut planks on turned legs, a drawer with brass pulls, three screens on round feet (the
  // outer two toed in), two open laptops, a mug, and two round stools on splayed legs.
  const desk = (G) => {
    const { x0, x1, z0, z1, top } = DESK, planks = 5, wide = (x1 - x0) / planks, under = top - 0.045;
    for (let k = 0; k < planks; k++) G.solid.flat.push(slab(x0 + k * wide, under, z0, x0 + (k + 1) * wide, top, z1, k % 2 ? WALNUT : "#775334", 0.007));
    G.solid.flat.push(block(x0 + 0.05, top - 0.125, z0 + 0.05, x1 - 0.05, under, z0 + 0.075, WOOD_DARK), block(x0 + 0.05, top - 0.125, z1 - 0.075, x1 - 0.05, under, z1 - 0.05, WOOD_DARK),
      block(x0 + 0.05, top - 0.125, z0 + 0.075, x0 + 0.075, under, z1 - 0.075, WOOD_DARK), block(x1 - 0.075, top - 0.125, z0 + 0.075, x1 - 0.05, under, z1 - 0.075, WOOD_DARK),
      slab(x1 - 0.054, top - 0.118, 0.62, x1 - 0.04, top - 0.052, 1.38, WOOD, 0.004));
    for (const z of [0.84, 1.16]) G.deco.round.push(set(ball(0.012, BRASS), x1 - 0.034, top - 0.085, z));
    const LEG = [[0.017, 0], [0.021, 0.015], [0.019, 0.05], [0.024, 0.3], [0.031, 0.5], [0.029, 0.55], [0.036, 0.57], [0.036, 0.6], [0.03, 0.615], [0.034, under]];
    for (const x of [x0 + 0.065, x1 - 0.065]) for (const z of [z0 + 0.065, z1 - 0.065]) G.solid.round.push(set(turned(LEG, 8, (t) => t > 0.55 && t < 0.8 ? WOOD : WOOD_DARK), x, 0, z));
    const sky = auroraPicture(156, 31, 0, 1);
    MONITORS.forEach((z, k) => {
      const at = (geo) => set(geo, -2.25 + Math.abs(k - 1) * 0.04, 1.135, z, (k - 1) * 0.2);
      G.deco.flat.push(at(bevelBox({ w: 0.028, h: 0.35, d: 0.56, color: PLASTIC, bevel: 0.006 })), at(bevelBox({ w: 0.03, h: 0.2, d: 0.3, color: "#26282e", bevel: 0.01, offset: { x: -0.026 } })),
        at(box({ w: 0.03, h: 0.05, d: 0.05, color: IRON, offset: { x: -0.05, y: -0.06 } })));
      G.deco.round.push(at(moved(turned([[0.013, -0.395], [0.013, -0.05]], 8, IRON), -0.058, 0, 0)),
        at(moved(turned([[0, -0.395], [0.085, -0.395], [0.09, -0.391], [0.086, -0.386], [0.03, -0.379], [0.013, -0.375]], 14, (t) => t > 0.4 ? "#3a3d44" : IRON), -0.058, 0, 0)));
      const slice = picture(52, 31);
      for (let y = 0; y < 31; y++) for (let x = 0; x < 52; x++) slice.px[y * 52 + x] = sky.px[y * 156 + (2 - k) * 52 + x];
      slice.inks.push(...sky.inks.slice(1));
      G.glow.push(at(paint(slice, [0.0145, 0.155, 0.26], [0, 0, -0.01], [0, -0.01, 0], 1)), at(box({ w: 0.002, h: 0.005, d: 0.012, color: "#5dff9e", emissive: 1, offset: { x: 0.0145, y: -0.166, z: -0.245 } })));
    });
    // The keys of a laptop, and its pad: dark on the bare metal.
    const keys = picture(38, 26);
    for (let r = 0; r < 5; r++) for (let c = 0; c < 12; c++) if (r < 4 || c < 3 || c > 8) keys.rect(1 + c * 3, 2 + r * 2, 2 + c * 3, 2 + r * 2, "#2a2c31");
    keys.rect(10, 10, 26, 10, "#2a2c31");
    keys.rect(13, 14, 24, 22, "#9a9fa8");
    LAPTOPS.forEach((z, k) => {
      const at = (geo) => set(geo, -2.045, top, z, k ? -0.14 : 0.12), lid = (geo) => at(moved(turnedZ(geo, 0.24), 0, 0.012, 0));
      G.deco.flat.push(at(bevelBox({ w: 0.215, h: 0.012, d: 0.32, color: "#b4b9c2", bevel: 0.003, offset: { x: 0.1075, y: 0.006 } })),
        lid(bevelBox({ w: 0.008, h: 0.205, d: 0.32, color: "#b4b9c2", bevel: 0.003, offset: { y: 0.1025 } })), lid(box({ w: 0.001, h: 0.2, d: 0.314, color: "#101114", offset: { x: 0.0042, y: 0.103 } })));
      G.fine.flat.push(at(paint(keys, [0.004, 0.0125, 0.152], [0, 0, -0.008], [0.008, 0, 0])));
      G.glow.push(lid(paint(auroraPicture(30, 19, 0.6 - k * 0.35, 0.82 - k * 0.35), [0.005, 0.198, 0.15], [0, 0, -0.01], [0, -0.01, 0], 1)));
    });
    // A glazed mug of coffee by the far laptop, its handle to the room.
    const MUG = [[0, 0], [0.033, 0], [0.037, 0.004], [0.04, 0.03], [0.04, 0.046], [0.04, 0.088], [0.038, 0.092], [0.0345, 0.088], [0.0335, 0.074], [0, 0.074]];
    G.fine.round.push(set(turned(MUG, 12, (t) => t > 0.89 ? "#3a2416" : t > 0.6 ? "#f3ead2" : t > 0.34 && t < 0.44 ? "#f28a1e" : "#167a6b"), -1.76, top, 1.76),
      set(tube({ path: (t) => ({ x: 0.04 + 0.024 * Math.cos((t - 0.5) * Math.PI), y: 0.047 + 0.027 * Math.sin((t - 0.5) * Math.PI), z: 0 }), radius: () => 0.006, rings: 6, segments: 5, colorFn: () => "#167a6b" }), -1.76, top, 1.76, 0.5));
    const SEAT = [[0, 0.43], [0.15, 0.43], [0.178, 0.438], [0.186, 0.455], [0.18, 0.47], [0.15, 0.48], [0, 0.484]];
    for (const z of STOOLS) {
      G.solid.round.push(set(turned(SEAT, 14, (t) => t < 0.3 ? WOOD_DARK : t < 0.72 ? "#b8621e" : "#d98a2e"), -1.3, 0, z), set(torus(0.142, 0.007, WOOD_DARK, 0, 12, 4), -1.3, 0.17, z));
      for (let k = 0; k < 3; k++) {
        const a = k * TAU / 3 + z;
        G.solid.round.push(set(turned([[0.013, -0.435], [0.016, -0.41], [0.021, 0]], 6, WOOD_LIGHT), -1.3 + 0.09 * Math.cos(a), 0.435, z - 0.09 * Math.sin(a), a, 0, 0.2));
      }
    }
  };
  // The bowls, both blown glass: a wide one heaped with bananas, mangoes and avocados (one cut open on its stone),
  // and a footed dish of sea-glass candy. Glass has no bend to it here, so what it would do is drawn: a bright
  // rolled rim and foot, the candy's colours pooled in the dish's foot, and a patch of light thrown on the desk.
  const bowls = (G) => {
    const top = DESK.top, rand = mulberry32(433);
    const WIDE = [[0, 0], [0.06, 0], [0.066, 0.004], [0.064, 0.012], [0.052, 0.017], [0.082, 0.032], [0.12, 0.056], [0.143, 0.079], [0.15, 0.092], [0.147, 0.096],
      [0.142, 0.091], [0.133, 0.077], [0.108, 0.055], [0.072, 0.035], [0.038, 0.025], [0, 0.023]];
    G.glass.round.push(set(turned(WIDE, 24, (t) => t < 0.3 ? "#9fd8c8" : "#c8efe2"), FRUIT.x, top, FRUIT.z));
    G.fine.round.push(set(torus(0.1485, 0.003, "#e9fbf4", 0.5, 24, 4), FRUIT.x, top + 0.0945, FRUIT.z), set(torus(0.063, 0.003, "#d6f3ea", 0.4, 20, 4), FRUIT.x, top + 0.006, FRUIT.z));
    const fruit = (round, flat, dx, y, dz, yaw, pitch = Math.PI / 2, roll = 0) => {
      for (const g of round) G.fine.round.push(set(g, FRUIT.x + dx, top + y, FRUIT.z + dz, yaw, pitch, roll));
      for (const g of flat) G.fine.flat.push(set(g, FRUIT.x + dx, top + y, FRUIT.z + dz, yaw, pitch, roll));
    };
    // A mango, flattened a little, blushing red on the side `turn` and green at its stem.
    const MANGO = [[0, -0.052], [0.018, -0.046], [0.031, -0.03], [0.037, -0.008], [0.036, 0.014], [0.029, 0.034], [0.017, 0.047], [0, 0.052]];
    const mango = (turn) => [stretched(turned(MANGO, 10, (t, a) => tint(tint("#f6b23a", "#e8432e", Math.max(0, Math.min(1, 0.45 + 0.75 * Math.cos(a - turn))) * (0.3 + 0.7 * t)), "#93b03c", t > 0.8 ? 0.5 : 0)), 1, 1, 0.84),
      moved(ball(0.005, "#4a3216", 6, 3), 0, 0.052, 0)];
    const PEAR = [[0, -0.05], [0.02, -0.045], [0.034, -0.03], [0.039, -0.012], [0.036, 0.008], [0.027, 0.026], [0.019, 0.04], [0.012, 0.049], [0, 0.052]];
    const avocado = () => [turned(PEAR, 10, (t, a) => tint("#27351c", "#465c2c", speck(Math.round(a * 3), Math.round(t * 9))))];
    // Half an avocado: the turned pear with its near side drawn in to the axis, so the cut is flat, and the stone.
    const cut = () => turned(PEAR, 12, (t, a) => Math.cos(a) > 0.01 ? tint("#eef0a8", "#b4cc62", Math.min(1, Math.abs(t - 0.4) * 2)) : "#2f3f22", { warp: (a) => Math.cos(a) > 0.01 ? 0 : 1 });
    fruit(mango(0.5), [], -0.058, 0.066, -0.04, 0.5);
    fruit(mango(2.6), [], 0.05, 0.068, -0.058, -0.7);
    fruit(mango(4), [], 0.01, 0.066, 0.068, 1.5);
    fruit(avocado(), [], -0.08, 0.076, 0.045, 2.3);
    fruit(avocado(), [], 0.088, 0.08, 0.03, 0.2);
    fruit([moved(ball(0.017, (t) => tint("#6b3f1c", "#a06a34", t), 8, 4), 0.003, -0.012, 0)], [cut()], 0.07, 0.108, -0.005, 0, Math.PI / 2, 0.9);
    // A hand of four bananas over the top, green at the crown, a dark tip and a few brown flecks each.
    for (let k = 0; k < 4; k++) {
      const L = 0.172 + (k % 2) * 0.012, at = (t) => ({ x: L * t, y: 0.036 * Math.sin(Math.PI * t), z: 0.012 * Math.sin(Math.PI * t) * (k - 1.5) });
      const thick = (t) => 0.0165 * Math.max(0.3, Math.min(1, t / 0.14, (1 - t) / 0.1) ** 0.6), end = at(1), flecks = [];
      for (const t of [0.34, 0.52, 0.7]) { const p = at(t + speck(k, t * 10) * 0.08); flecks.push(box({ w: 0.007, h: 0.001, d: 0.005, color: "#5a3a1a", offset: { x: p.x, y: p.y + thick(t) * 0.99, z: p.z + (speck(t * 10, k) - 0.5) * 0.008 } })); }
      fruit([tube({ path: at, radius: thick, rings: 8, segments: 6, colorFn: (t) => t < 0.1 ? "#9fb04a" : t > 0.9 ? "#5a3a1a" : (Math.floor(t * 8) + k) % 3 ? "#f3cf3c" : "#eec132" }), moved(ball(0.006, "#3a2612", 6, 3), end.x, end.y, end.z)],
        flecks, -0.02, 0.118, -0.098, -Math.PI / 2 + (k - 1.5) * 0.21, 0, -0.16);
    }
    fruit([ball(0.014, "#6b4a22", 6, 3), moved(turned([[0.006, 0], [0.008, 0.02], [0, 0.022]], 6, "#4a3216"), 0, 0.008, 0)], [], -0.02, 0.118, -0.1, 0, -0.5);

    const DISH = [[0, 0], [0.044, 0], [0.048, 0.004], [0.046, 0.009], [0.02, 0.014], [0.011, 0.022], [0.01, 0.036], [0.016, 0.046], [0.034, 0.054], [0.062, 0.068], [0.079, 0.09], [0.085, 0.114], [0.083, 0.118],
      [0.0795, 0.113], [0.073, 0.091], [0.056, 0.073], [0.03, 0.062], [0, 0.06]];
    G.glass.round.push(set(turned(DISH, 20, (t) => t < 0.45 ? "#a9dfe6" : "#d2f1f1"), CANDY.x, top, CANDY.z));
    G.fine.round.push(set(torus(0.084, 0.0026, "#effcfb", 0.5, 20, 4), CANDY.x, top + 0.117, CANDY.z), set(torus(0.046, 0.0026, "#dff6f5", 0.4, 16, 4), CANDY.x, top + 0.006, CANDY.z),
      set(ball(0.007, "#f4fffd", 6, 3, 1.6, { emissive: 0.5 }), CANDY.x, top + 0.03, CANDY.z));
    const SEA = ["#9fe3d6", "#6fc7d9", "#3f8fd0", "#bfe8c4", "#f4f1e4", "#e9b872", "#7fd0b0", "#c9b6e6", "#f2a6b8", "#5fb6a0"];
    const candy = (k, x, y, z) => G.fine.round.push(set(stretched(ball(0.0105 + rand() * 0.004, (t) => tint(SEA[k % SEA.length], "#ffffff", t > 0.5 ? 0.38 : 0.08), 8, 4, 0.62, { emissive: 0.2 }), 1.25, 1, 1),
      x, y, z, rand() * TAU, (rand() - 0.5) * 0.9, (rand() - 0.5) * 0.9));
    for (let k = 0; k < 30; k++) {
      const layer = k < 8 ? 0 : k < 18 ? 1 : k < 26 ? 2 : 3, reach = [0.036, 0.054, 0.05, 0.022][layer] * Math.sqrt(0.12 + 0.88 * rand()), a = k * 2.399;
      candy(k, CANDY.x + Math.cos(a) * reach, top + [0.068, 0.08, 0.093, 0.105][layer], CANDY.z + Math.sin(a) * reach);
    }
    candy(2, CANDY.x + 0.115, top + 0.007, CANDY.z + 0.06); candy(5, CANDY.x + 0.13, top + 0.007, CANDY.z + 0.005); candy(8, CANDY.x + 0.095, top + 0.007, CANDY.z - 0.055);
    // The candy's colours, pooled and pale in the dish's foot, and the light both bowls throw on the desk.
    G.fine.round.push(set(turned([[0.043, 0.0012], [0, 0.0012]], 16, (t, a) => tint(SEA[Math.floor(a / TAU * 16) % SEA.length], "#ffffff", 0.55), { emissive: 0.3 }), CANDY.x, top, CANDY.z));
    for (const [c, r, dx, dz] of [[CANDY, 0.04, 0.07, 0.03], [FRUIT, 0.06, 0.1, 0.04]])
      G.glass.round.push(set(stretched(turned([[r, 0.0015], [r * 0.5, 0.0015], [0, 0.0015]], 12, (t) => t > 0.5 ? "#f0d49a" : "#d8b878", { emissive: 0.5 }), 1, 1, 0.55), c.x + dx, top, c.z + dz, 0.4));
  };
  // The tank, empty: a cabinet with two doors, a rimmed glass box of shallow water over sand and pebbles, a basking
  // rock under a clamp lamp, and water grass. The turtle lives elsewhere.
  const tank = (G) => {
    const { x0, x1, z0, z1, stand, tank: h } = TANK, cz = (z0 + z1) / 2, b = stand, rand = mulberry32(73);
    G.solid.flat.push(swap(x0 + 0.03, 0, z0 + 0.03, x1 - 0.03, 0.04, z1 - 0.03, "#2a1a0e"), swapSlab(x0, 0.04, z0, x1, stand - 0.03, z1, WOOD_DARK, 0.008), swapSlab(x0 - 0.015, stand - 0.03, z0 - 0.015, x1 + 0.015, stand, z1 + 0.015, WOOD_LIGHT, 0.008));
    const mid = (x0 + x1) / 2;
    for (const [xa, xb] of [[x0 + 0.03, mid - 0.008], [mid + 0.008, x1 - 0.03]]) G.deco.flat.push(swapSlab(xa, 0.09, z1 - 0.004, xb, stand - 0.07, z1 + 0.008, WOOD, 0.005));
    for (const x of [mid - 0.035, mid + 0.035]) G.deco.round.push(set(ball(0.011, BRASS), SWAP * x, 0.3, z1 + 0.014));
    const ix0 = x0 + 0.02, ix1 = x1 - 0.02, iz0 = z0 + 0.02, iz1 = z1 - 0.02, R = 0.011;
    for (const [y0, y1] of [[b, b + 0.028], [b + h - 0.018, b + h]])
      G.deco.flat.push(swap(ix0 - R, y0, iz0 - R, ix1 + R, y1, iz0 + R, PLASTIC), swap(ix0 - R, y0, iz1 - R, ix1 + R, y1, iz1 + R, PLASTIC), swap(ix0 - R, y0, iz0 + R, ix0 + R, y1, iz1 - R, PLASTIC), swap(ix1 - R, y0, iz0 + R, ix1 + R, y1, iz1 - R, PLASTIC));
    G.deco.flat.push(swap(ix0 + R, b, iz0 + R, ix1 - R, b + 0.045, iz1 - R, "#d8c79c"));
    const GRAVEL = ["#c9b48a", "#a8936a", "#e9dcb8", "#8a7a5a", "#b9a47c"];
    for (let k = 0; k < 22; k++) {
      const x = ix0 + 0.04 + rand() * (ix1 - ix0 - 0.34), z = iz0 + 0.04 + rand() * (iz1 - iz0 - 0.08);
      G.fine.round.push(set(ball(0.014 + rand() * 0.012, GRAVEL[k % GRAVEL.length], 6, 3, 0.6), SWAP * x, b + 0.047, z, rand() * TAU));
    }
    // The rock stands out of the water at the wall's end, its top warm from the lamp.
    const ROCK = [[0.13, 0], [0.128, 0.07], [0.105, 0.14], [0.065, 0.19], [0, 0.205]];
    G.deco.round.push(set(stretched(turned(ROCK, 9, (t, a) => tint(tint("#5f5c58", "#98938a", t), "#e6d2a2", t > 0.6 ? 0.3 : 0.05 * speck(Math.round(a * 2), 3)), { warp: (a) => 0.84 + 0.28 * speck(Math.round(a * 1.432), 7) }), 1, 1, 0.78),
      SWAP * (ix1 - 0.17), b + 0.04, cz));
    for (const [px, pz, ph, lean] of [[ix0 + 0.09, iz0 + 0.08, 0.3, 0.05], [ix0 + 0.13, iz0 + 0.11, 0.24, -0.06], [ix0 + 0.06, iz0 + 0.13, 0.2, 0.08], [ix0 + 0.16, iz0 + 0.07, 0.17, -0.04], [ix0 + 0.2, iz1 - 0.08, 0.22, 0.06]])
      G.fine.round.push(set(tube({ path: (t) => ({ x: lean * t * t, y: ph * t, z: 0 }), radius: (t) => 0.008 * (1 - 0.8 * t), rings: 5, segments: 4, colorFn: (t) => t > 0.5 ? "#5fbf4a" : "#2f7a2a" }), SWAP * px, b + 0.045, pz, ph * 17));
    // The lamp: a gooseneck clamped to the back rim, its brass shade over the rock.
    const lamp = (geo) => set(geo, SWAP * (ix1 - 0.17), b + h, iz0, -Math.PI / 2);
    G.deco.flat.push(lamp(box({ w: 0.03, h: 0.04, d: 0.03, color: IRON, offset: { y: -0.01 } })));
    G.deco.round.push(lamp(tube({ path: (t) => ({ x: t * t * 0.12, y: 2 * (1 - t) * t * 0.3 + t * t * 0.23, z: 0 }), radius: () => 0.006, rings: 8, segments: 5, colorFn: () => IRON })),
      lamp(moved(turnedZ(turned([[0.064, -0.075], [0.061, -0.048], [0.046, -0.02], [0.02, -0.005], [0, 0]], 12, (t) => t < 0.2 ? "#e0b85a" : BRASS), 0.35), 0.125, 0.235, 0)),
      lamp(moved(turnedZ(merge(turned([[0, -0.066], [0.06, -0.066]], 12, "#ffdf9a", { emissive: 1 }), moved(ball(0.02, "#fff6d0", 8, 4, 1, { emissive: 1 }), 0, -0.05, 0)), 0.35), 0.125, 0.235, 0)));
    G.glass.flat.push(swap(ix0, b + 0.028, iz0, ix1, b + h - 0.018, iz1, "#d5ece8"), swap(ix0 + 0.006, b + 0.03, iz0 + 0.006, ix1 - 0.006, b + 0.17, iz1 - 0.006, "#69bcd6"));
  };
  // Two framed pictures: the family at the festival over the bed, the dancing skeleton on the tank's wall by the door.
  // `side` +1 hangs one on the bed's wall, -1 on the right. Each frame is four chamfered bars round a dark slip.
  const HUNG = { family: { top: 2.3, z: 0.78 }, skull: { top: 2.45, z: -1.3 } };
  const pictures = (G) => {
    const frame = (pic, top, zCenter, color, slip, side) => {
      const w = pic.w * PIXEL, h = pic.h * PIXEL, zr = zCenter + w / 2, zl = zCenter - w / 2, x = side * WALL_LEFT, B = 0.06;
      const bar = (depth, y0, z0, y1, z1, c) => G.deco.flat.push(slab(Math.min(x, x - side * depth), y0, z0, Math.max(x, x - side * depth), y1, z1, c, 0.012));
      bar(0.04, top - h - B, zl - B, top + B, zl, color); bar(0.04, top - h - B, zr, top + B, zr + B, color);
      bar(0.04, top, zl, top + B, zr, color); bar(0.04, top - h - B, zl, top - h, zr, color);
      G.deco.flat.push(block(Math.min(x, x - side * 0.012), top - h, zl, Math.max(x, x - side * 0.012), top, zr, slip));
      G.deco.flat.push(side > 0 ? onLeftWall(pic, x - 0.013, top, zl) : onRightWall(pic, x + 0.013, top, zr));
    };
    frame(familyPicture(), HUNG.family.top, HUNG.family.z, BRASS, "#3a2a1a", 1);
    frame(skullPainting(), HUNG.skull.top, HUNG.skull.z, "#2b2b30", "#1a1218", SWAP);
  };
  // The wrestling buddy: a soft, muscly Ooga toy sat at the foot of the bed facing the door, bald, bearded, in a
  // purple singlet with a teal belt and boots. Every part of it is a stuffed ball.
  const plush = (G) => {
    const cx = 1.66, cz = -0.38, y = 0.25, S = "#d9a47a", SUIT = "#7b3fbf", TRIM = "#1fbfae";
    const puff = (r, color, dx, dy, dz, sx = 1, sy = 1, sz = 1) => G.deco.round.push(set(stretched(ball(r, color, r > 0.06 ? 12 : 8, r > 0.06 ? 6 : 4), sx, sy, sz), cx + dx, y + dy, cz + dz));
    puff(0.1, SUIT, 0, 0.14, 0, 1, 1.15, 0.8);
    G.deco.round.push(set(stretched(torus(0.093, 0.013, TRIM, 0, 12, 4), 1, 1, 0.82), cx, y + 0.085, cz));
    puff(0.018, BRASS, 0, 0.085, -0.082, 1.2, 1, 0.5);
    for (const s of [-1, 1]) {
      puff(0.046, S, s * 0.045, 0.046, -0.09, 1, 1, 1.6);
      puff(0.047, TRIM, s * 0.045, 0.05, -0.18, 1, 1.05, 1.2);
      puff(0.052, S, s * 0.108, 0.205, 0);
      puff(0.047, S, s * 0.145, 0.14, -0.012, 1, 1.15, 1);
      puff(0.04, S, s * 0.152, 0.075, -0.045, 1, 1, 1.2);
      puff(0.036, S, s * 0.14, 0.04, -0.085);
      puff(0.043, "#3fd06a", s * 0.15, 0.088, -0.04, 1, 0.35, 1.2);
      puff(0.036, S, s * 0.04, 0.2, -0.062, 1.1, 0.9, 0.6);
      puff(0.008, "#1d1b1a", s * 0.028, 0.325, -0.07);
    }
    puff(0.076, S, 0, 0.305, -0.004);
    puff(0.066, "#3a2416", 0, 0.277, -0.026, 1, 0.75, 0.9);
    puff(0.013, SKIN_DARK, 0, 0.305, -0.078);
    G.deco.flat.push(block(cx - 0.05, y + 0.338, cz - 0.074, cx + 0.05, y + 0.346, cz - 0.066, "#6b4a30"));
  };
  // The coconut electric guitar, hung neck up on the right wall between the skeleton painting and the desk: a body
  // of coconut, its sides rough husk and its face the cut (the dark shell's edge, a line of white meat, then a
  // polished top, split across the waist where the two halves meet), a palm-frond pickguard, two pickups, a bamboo
  // neck, a half-shell headstock with coir-twine pegs and strings, on an iron peg. Built facing +x from the wall.
  const GUITAR = { z: -0.4 };
  // The body's outline, a half-width at each height: the lower bout, the waist, the upper bout.
  const BODY = [[0.88, 0], [0.9, 0.09], [0.94, 0.155], [1.0, 0.186], [1.06, 0.19], [1.12, 0.176], [1.17, 0.152], [1.21, 0.137], [1.25, 0.142], [1.29, 0.152], [1.33, 0.146], [1.36, 0.122], [1.385, 0.07], [1.39, 0]];
  const guitar = (G) => {
    const X = -WALL_LEFT + 0.008, Z = GUITAR.z, HUSK = "#7a4a24", HUSK_DARK = "#4e2e14", MEAT = "#f3efe4", D = 0.072;
    const on = (geo, d, y, dz = 0) => moved(geo, out(X) + d, y, Z + dz);
    // A point of the body: `u` to the right as it is looked at, `d` out of the wall.
    const husk = geometry(), top = geometry(), pt = (g, u, y, d) => pushVert(g, out(X) + d, y, Z - u);
    const loop = [...BODY.map(([y, w]) => [w, y]), ...BODY.slice(1, -1).reverse().map(([y, w]) => [-w, y])];
    const rings = [[0.8, 0], [1, D * 0.45], [0.985, D]].map(([k, d]) => loop.map(([u, y]) => pt(husk, u * k, y, d)));
    for (let b = 0; b + 1 < rings.length; b++) for (let i = 0; i < loop.length; i++) {
      const j = (i + 1) % loop.length;
      face(husk, [rings[b][i], rings[b][j], rings[b + 1][j], rings[b + 1][i]], tint(HUSK, speck(i, b) > 0.5 ? "#a8783e" : HUSK_DARK, 0.15 + 0.45 * speck(i, 7)));
    }
    // The face, in strips up the body: from `e0` in from the edge to `e1` in (or to the middle).
    const lay = (e0, e1, ink) => {
      const inset = (w, e) => Math.max(0, w * 0.985 - e);
      for (let i = 0; i + 1 < BODY.length; i++) for (const s of [-1, 1]) {
        const [y0, w0] = BODY[i], [y1, w1] = BODY[i + 1], a0 = inset(w0, e0), a1 = inset(w1, e0), b0 = e1 === null ? 0 : inset(w0, e1), b1 = e1 === null ? 0 : inset(w1, e1);
        if (a0 + a1 - b0 - b1 < 1e-6) continue;
        const q = [pt(top, s * b0, y0, D), pt(top, s * a0, y0, D), pt(top, s * a1, y1, D), pt(top, s * b1, y1, D)];
        face(top, s > 0 ? q : q.reverse(), rgb(ink(i, s)));
      }
    };
    lay(0, 0.01, () => HUSK_DARK);
    lay(0.01, 0.022, () => MEAT);
    lay(0.022, null, (i, s) => tint("#8a5a32", "#a8703e", speck(i, s)));
    G.deco.round.push(husk);
    G.deco.flat.push(top);
    // Half a coconut `r` wide and `deep`, turned about the line out of the wall, for the headstock.
    const half = (r, deep, segments) => turnedZ(turned([[r * 0.34, 0], [r * 0.74, deep * 0.16], [r * 0.94, deep * 0.46], [r, deep * 0.8], [r * 0.985, deep], [r * 0.93, deep * 1.04],
      [r * 0.82, deep * 1.05], [r * 0.7, deep * 1.05], [r * 0.68, deep * 1.02], [0, deep * 1.02]], segments,
    (t, a) => t < 0.5 ? tint(HUSK, speck(Math.round(a * 9), 1) > 0.5 ? "#a8783e" : HUSK_DARK, 0.2 + 0.5 * speck(Math.round(a * 9), 2)) : t < 0.6 ? HUSK_DARK : t < 0.8 ? MEAT : tint("#8a5a32", "#b07a44", speck(Math.round(a * 4), 5))), -Math.PI / 2);
    G.deco.round.push(on(half(0.062, 0.05, 12), 0.012, 2.1));
    // The neck: bamboo, a ring at every node, flattened to the fingerboard.
    const NECK = [[0.02, 0]];
    for (let y = 0.11; y < 0.66; y += 0.155) NECK.push([0.019, y - 0.008], [0.0235, y], [0.019, y + 0.008]);
    NECK.push([0.02, 0.7]);
    G.deco.round.push(on(stretched(turned(NECK, 8, (t) => Math.floor(t * (NECK.length - 1)) % 3 ? "#9a8440" : "#cbb36a"), 0.8, 1, 1), 0.058, 1.36));
    const bar = (d0, d1, y0, y1, z0, z1, c, bucket = G.fine.flat) => bucket.push(block(X + d0, y0, Z + z0, X + d1, y1, Z + z1, c));
    bar(0.074, 0.081, 1.27, 2.05, -0.013, 0.013, "#3a2416", G.deco.flat);
    bar(D, D + 0.002, 1.207, 1.213, -0.105, 0.105, MEAT);
    for (let k = 0; k < 10; k++) bar(0.081, 0.083, 1.3 + k * 0.074 - 0.002, 1.3 + k * 0.074 + 0.002, -0.013, 0.013, "#d9c9a0");
    for (const z of [-0.009, -0.003, 0.003, 0.009]) bar(0.086, 0.0875, 0.975, 2.06, z - 0.0009, z + 0.0009, "#e8d9b0");
    bar(D, 0.09, 0.962, 0.98, -0.05, 0.05, "#cbb36a"); bar(0.083, 0.09, 2.045, 2.055, -0.019, 0.019, MEAT);
    for (const y of [1.07, 1.155]) {
      G.deco.flat.push(bevelBox({ w: 0.012, h: 0.03, d: 0.09, color: "#1d1b1a", bevel: 0.004, offset: { x: out(X) + D + 0.006, y, z: Z } }));
      for (let k = 0; k < 4; k++) bar(D + 0.012, D + 0.013, y - 0.003, y + 0.003, -0.015 + k * 0.008, -0.009 + k * 0.008, "#b9bec6");
    }
    for (const [y, dz] of [[0.95, 0.105], [1.0, 0.14]]) G.fine.round.push(on(turnedZ(turned([[0.014, 0], [0.013, 0.01], [0.008, 0.014], [0, 0.015]], 8, HUSK_DARK), -Math.PI / 2), D, y, dz));
    for (const y of [2.075, 2.125]) for (const s of [-1, 1])
      G.fine.round.push(on(turnedX(turned([[0.005, 0], [0.005, 0.016], [0.011, 0.02], [0.011, 0.03], [0, 0.032]], 6, "#b08a50"), s * Math.PI / 2), 0.04, y, s * 0.055));
    // The frond: a midrib up the lower bout's side and a leaflet either side of it at every step.
    for (let k = 0; k < 6; k++) {
      const t = k / 5, u = 0.125 - t * 0.05 - t * t * 0.03, y = 0.955 + t * 0.17, slope = Math.atan2(0.17, -0.05 - 0.06 * t), len = 0.056 * (1 - t * 0.45);
      for (const s of [-1, 1]) G.fine.flat.push(on(turnedY(turnedZ(prism([[0, 0], [len * 0.45, -0.009], [len, 0], [len * 0.45, 0.009]], 0.003, (k + (s > 0)) % 2 ? "#3f9a3a" : "#5fbf4a"), slope + s * 0.95), Math.PI / 2), D + 0.0015, y, -u));
    }
    G.fine.flat.push(on(turnedY(turnedZ(prism([[0, -0.003], [0.2, -0.0015], [0.2, 0.0015], [0, 0.003]], 0.004, "#2c6e2a"), Math.atan2(0.17, -0.08)), Math.PI / 2), D + 0.002, 0.945, -0.129));
    bar(-0.01, 0.05, 2.0, 2.022, -0.012, 0.012, IRON, G.deco.flat); bar(0.04, 0.05, 2.022, 2.045, -0.012, 0.012, IRON, G.deco.flat);
  };
  // The poster's secret: rough rock built out round a hole, rings stepping in to a patch of blue sky, the miner inside.
  const tunnel = (G) => {
    const rand = mulberry32(2140), ROCK = ["#7d6f61", "#6a5e52", "#5e5449", "#877869"];
    const { z0, z1, y0, y1, front } = HOLE;
    // The rock stands a finger inside the tiled faces the shell lays over its sides.
    const s = { z0: SURROUND.z0 + 0.006, z1: SURROUND.z1 - 0.006, y0: SURROUND.y0, y1: SURROUND.y1 };
    const rough = (bx0, by0, bz0, bx1, by1, bz1, k) => G.solid.flat.push(swap(bx0, by0, bz0, bx1 - rand() * 0.03, by1, bz1, ROCK[k % ROCK.length]));
    let k = 0;
    for (let y = s.y0; y < s.y1 - 0.01; y += 0.27) {
      const top = Math.min(s.y1, y + 0.27);
      if (top <= y0 || y >= y1) { for (let z = s.z0; z < s.z1 - 0.01; z += 0.29) rough(-2.6, y, z, front - rand() * 0.02, top, Math.min(s.z1, z + 0.29), k++); continue; }
      rough(-2.6, y, s.z0, front, top, z0, k++);
      rough(-2.6, y, z1, front, top, s.z1, k++);
      if (y < y0) rough(-2.6, y, z0, front, y0, z1, k++);
      if (top > y1) rough(-2.6, y1, z0, front, top, z1, k++);
    }
    // Rings step in from the top and sides over a flat floor, darkening as they go, to a patch of blue sky.
    const RINGS = ["#5a4e42", "#4a4037", "#3b332c", "#2e2823", "#24201c", "#1b1815", "#141210"];
    const n = RINGS.length, w = z1 - z0, h = y1 - y0, cz = (z0 + z1) / 2, depth = (front - HOLE.back) / n, STEP = 0.1;
    for (let i = 0; i < n; i++) {
      const xa = front - i * depth, xb = xa - depth, oz = w * (1 - i * STEP) / 2, iz = w * (1 - (i + 1) * STEP) / 2;
      const outer = y0 + h * (1 - i * STEP), inner = y0 + h * (1 - (i + 1) * STEP);
      G.deco.flat.push(swap(xb, inner, cz - oz, xa, outer, cz + oz, RINGS[i]));
      G.deco.flat.push(swap(xb, y0, cz - oz, xa, inner, cz - iz, RINGS[i]), swap(xb, y0, cz + iz, xa, inner, cz + oz, RINGS[i]));
      G.deco.flat.push(swap(xb, y0 - 0.02, cz - iz, xa, y0, cz + iz, RINGS[Math.min(n - 1, i + 1)]));
    }
    const sz = w * (1 - n * STEP) / 2, top = y0 + h * (1 - n * STEP);
    G.glow.push(swap(HOLE.back - 0.005, y0, cz - sz, HOLE.back, top, cz + sz, "#6fc4ff", 1));
    G.glow.push(swap(HOLE.back + 0.001, y0 + (top - y0) * 0.55, cz - sz * 0.7, HOLE.back + 0.002, y0 + (top - y0) * 0.75, cz + sz * 0.1, "#f2fbff", 1));
    G.glow.push(swap(HOLE.back + 0.001, y0 + (top - y0) * 0.68, cz - sz * 0.45, HOLE.back + 0.002, y0 + (top - y0) * 0.85, cz - sz * 0.05, "#f2fbff", 1));
    // The lottery miner on the tunnel's floor: a board with gold pins, a finned heat sink behind a round fan shroud,
    // three capacitors, a screen module with an aerial, and a cable off into the dark. Its fan, light and screen are
    // their own nodes.
    const lip = y0, small = G.fine;
    small.flat.push(swap(-2.22, lip, -1.13, -2.08, lip + 0.008, -0.85, "#1f6f3a"), swap(-2.21, lip + 0.008, -1.1, -2.165, lip + 0.084, -1.0, "#2c2e33"),
      swapSlab(-2.128, lip + 0.008, -0.985, -2.108, lip + 0.078, -0.835, "#2c2e33", 0.004));
    for (let c = 0; c < 6; c++) small.flat.push(swap(-2.2 + c * 0.006, lip + 0.084, -1.095, -2.197 + c * 0.006, lip + 0.096, -1.005, "#9aa0a8"));
    for (let c = 0; c < 8; c++) small.flat.push(swap(-2.085, lip + 0.008, -1.12 + c * 0.034, -2.08, lip + 0.011, -1.105 + c * 0.034, BRASS));
    small.round.push(set(turnedZ(torus(0.034, 0.004, "#3d3d44", 0, 14, 4), -Math.PI / 2), SWAP * -2.162, lip + 0.046, -1.05));
    for (let c = 0; c < 3; c++) small.round.push(set(turned([[0.006, 0], [0.006, 0.013], [0.004, 0.015], [0, 0.015]], 6, (t) => t > 0.5 ? "#c8ccd4" : "#2a5fd6"), SWAP * -2.1, lip + 0.008, -1.09 + c * 0.02));
    small.round.push(set(turned([[0.0018, 0], [0.0018, 0.085]], 5, "#9aa0a8"), SWAP * -2.118, lip + 0.078, -0.845), set(ball(0.005, BRASS, 6, 3), SWAP * -2.118, lip + 0.165, -0.845),
      tube({ path: (t) => ({ x: out(SWAP * (-2.2 - 0.16 * t)), y: lip + 0.012 - 0.008 * t + 0.02 * Math.sin(t * Math.PI), z: -1.115 - 0.12 * t * t }), radius: () => 0.004, rings: 6, segments: 5, colorFn: () => "#d9d9d9" }));
    // A peg for the poster's hinge.
    G.deco.flat.push(swap(-2.6, 2.27, -1.05, -2.02, 2.31, -0.95, IRON));
  };
  // Marigold pom-poms on a string, the curtain's one strand (variant flips the colour order), hung from its top: each
  // a ruffled ball, darker in the folds and underneath, a leaf by some.
  const strand = (v) => {
    const length = AT.curtain.top - 0.45, round = [], flat = [block(-0.003, -length, -0.003, 0.003, 0, 0.003, "#2f5a22")];
    for (let i = 0, y = -0.09; y > -length; i++, y -= 0.2) {
      const c = (i + v) % 3 === 0 ? "#ffb52e" : (i + v) % 7 === 3 ? "#e8402a" : "#f2861e";
      round.push(moved(ball(0.056, (t, a) => tint(c, "#7a2f0a", (Math.floor(a / TAU * 8) & 1 ? 0.14 : 0) + (t < 0.3 ? 0.22 : 0)), 8, 4, 0.86, { warp: (a, t) => 1 + 0.1 * Math.cos(a * 4 + i) * Math.sin(t * Math.PI) }), 0, y, 0));
      if ((i + v) % 4 === 1) flat.push(moved(turnedZ(prism([[0, 0], [0.03, -0.012], [0.06, 0], [0.03, 0.012]], 0.004, "#4fa04a"), 0.5), 0.03, y + 0.03, 0));
    }
    return lamplit(noShadow(shaded(round, flat)));
  };
  const strands = [cached(() => strand(0)), cached(() => strand(1))];
  // The pole over the doorway, a ball at each end, on two iron brackets.
  const curtainRod = (G) => {
    const z = AT.curtain.z, y = AT.curtain.top + 0.02, half = FIT.corridor / 2 + 0.14;
    G.deco.round.push(moved(turnedZ(turned([[0.022, -half], [0.022, half]], 8, WOOD_DARK), -Math.PI / 2), 0, y, z));
    for (const s of [-1, 1]) {
      G.deco.round.push(moved(ball(0.042, WOOD), s * half, y, z));
      G.deco.flat.push(box({ w: 0.02, h: 0.07, d: 0.05, color: IRON, offset: { x: s * (half - 0.12), y: y + 0.03, z } }));
    }
  };
  // The papel-picado bunting under the pole, on its own node at the curtain: cut-paper flags drawn once on a clear
  // canvas (flowers, suns and birds cut through them, a scalloped hem), one plane seen from both sides.
  const BUNTING = { drop: 0.3, px: 220 };
  const bunting = cached(() => {
    const half = FIT.corridor / 2, top = AT.curtain.top, px = BUNTING.px, canvas = document.createElement("canvas");
    canvas.width = Math.round(half * 2 * px); canvas.height = Math.round(BUNTING.drop * px);
    const ctx = canvas.getContext("2d"), FLAGS = ["#ff4f9a", "#c56bff", "#3fd6a0", "#58a8ff", "#ffd23a", "#ff8a2a"];
    const count = Math.max(1, Math.floor((half * 2 - 0.1) / 0.27)), w = 0.23 * px, h = 0.26 * px, gap = (canvas.width - count * w) / (count + 1);
    ctx.fillStyle = "#e8e2c8";
    ctx.fillRect(0, 0, canvas.width, 3);
    for (let k = 0; k < count; k++) {
      const x = gap + k * (w + gap);
      ctx.fillStyle = FLAGS[k % FLAGS.length];
      ctx.fillRect(x, 2, w, h * 0.86);
      for (let c = 0; c < 6; c++) { ctx.beginPath(); ctx.arc(x + (c + 0.5) * w / 6, 2 + h * 0.86, w / 12, 0, Math.PI); ctx.fill(); }
      // What is cut out of the paper: a row of slots, the flag's own motif, diamonds below, and pinholes in the hem.
      ctx.globalCompositeOperation = "destination-out";
      for (let c = 0; c < 5; c++) ctx.fillRect(x + w * (0.1 + c * 0.17), 2 + h * 0.07, w * 0.12, h * 0.035);
      const mx = x + w / 2, my = 2 + h * 0.4, r = w * 0.25;
      if (k % 3 === 0) {
        for (let p = 0; p < 8; p++) { ctx.beginPath(); ctx.ellipse(mx + Math.cos(p * Math.PI / 4) * r * 0.62, my + Math.sin(p * Math.PI / 4) * r * 0.62, r * 0.36, r * 0.15, p * Math.PI / 4, 0, TAU); ctx.fill(); }
        ctx.beginPath(); ctx.arc(mx, my, r * 0.17, 0, TAU); ctx.fill();
      } else if (k % 3 === 1) {
        ctx.beginPath(); ctx.arc(mx, my, r * 0.42, 0, TAU); ctx.fill();
        for (let p = 0; p < 12; p++) { ctx.beginPath(); ctx.moveTo(mx + Math.cos(p * Math.PI / 6 - 0.1) * r * 0.56, my + Math.sin(p * Math.PI / 6 - 0.1) * r * 0.56); ctx.lineTo(mx + Math.cos(p * Math.PI / 6) * r, my + Math.sin(p * Math.PI / 6) * r); ctx.lineTo(mx + Math.cos(p * Math.PI / 6 + 0.1) * r * 0.56, my + Math.sin(p * Math.PI / 6 + 0.1) * r * 0.56); ctx.fill(); }
      } else {
        ctx.beginPath(); ctx.ellipse(mx - r * 0.1, my + r * 0.1, r * 0.55, r * 0.3, -0.2, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(mx + r * 0.5, my - r * 0.22, r * 0.2, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.moveTo(mx + r * 0.68, my - r * 0.26); ctx.lineTo(mx + r * 0.98, my - r * 0.18); ctx.lineTo(mx + r * 0.66, my - r * 0.1); ctx.fill();
        ctx.beginPath(); ctx.moveTo(mx - r * 0.5, my + r * 0.05); ctx.lineTo(mx - r * 1.05, my - r * 0.3); ctx.lineTo(mx - r * 0.95, my + r * 0.35); ctx.fill();
        ctx.beginPath(); ctx.ellipse(mx - r * 0.05, my - r * 0.28, r * 0.42, r * 0.13, -0.5, 0, TAU); ctx.fill();
      }
      for (let c = 0; c < 4; c++) { const dx = x + w * (0.2 + c * 0.2), dy = 2 + h * 0.72; ctx.beginPath(); ctx.moveTo(dx, dy - h * 0.05); ctx.lineTo(dx + w * 0.05, dy); ctx.lineTo(dx, dy + h * 0.05); ctx.lineTo(dx - w * 0.05, dy); ctx.fill(); }
      for (let c = 0; c < 6; c++) { ctx.beginPath(); ctx.arc(x + (c + 0.5) * w / 6, 2 + h * 0.88, w / 40, 0, TAU); ctx.fill(); }
      ctx.globalCompositeOperation = "source-over";
    }
    const geo = geometry(), y0 = top - BUNTING.drop + 0.005, y1 = top + 0.005;
    for (const [z, order] of [[0.004, [0, 1, 2, 3]], [-0.004, [1, 0, 3, 2]]]) {
      const i = geo.verts.length / 3, corners = [[-half, y0], [half, y0], [half, y1], [-half, y1]];
      for (const c of order) geo.verts.push(corners[c][0], corners[c][1], z);
      face(geo, [i, i + 1, i + 2, i + 3], [255, 255, 255], { emissive: LAMP });
    }
    geo.imageSurface = { canvas, version: 1, rect: [-half, y0, half * 2, BUNTING.drop], background: null, tessellated: false };
    return noShadow(geo);
  });
  // The turtle: a red-eared slider, a domed shell of scutes in two greens over a yellow rim and belly, four olive
  // paddles and a tail; the head and neck are their own node, drawn in under the shell when he hides.
  const turtle = cached(() => {
    const SHELL = "#3f6b2a", LIGHT = "#5f8f3a", RIM = "#c9b04a", LEG = "#6b7a3a", wide = (geo) => stretched(geo, 0.92, 1, 1.18);
    const round = [wide(turned([[0.105, 0.03], [0.125, 0.04], [0.128, 0.052], [0.118, 0.075], [0.09, 0.105], [0.05, 0.126], [0, 0.134]], 12,
      (t, a) => t < 0.3 ? (Math.floor(a / TAU * 12) & 1 ? RIM : "#a8943c") : t > 0.85 ? LIGHT : (Math.floor(a / TAU * 12) + Math.floor(t * 6)) & 1 ? SHELL : LIGHT)),
    wide(turned([[0, 0.022], [0.1, 0.022], [0.105, 0.03]], 12, "#d9c46a")), moved(turnedX(turned([[0.012, 0], [0, 0.05]], 6, LEG), -Math.PI / 2), 0, 0.03, -0.145)];
    for (const [x, z] of [[-0.098, -0.1], [0.098, -0.1], [-0.1, 0.095], [0.1, 0.095]])
      round.push(moved(turnedY(stretched(ball(0.034, (t, a) => Math.floor(a / TAU * 8) % 4 === 1 ? "#b9b24a" : LEG), 1.35, 0.55, 0.9), Math.atan2(-z, x)), x, 0.02, z));
    return lamplit(noShadow(shaded(round)));
  });
  const turtleHead = cached(() => lamplit(noShadow(shaded([
    moved(turnedX(turned([[0.016, -0.03], [0.018, 0.02], [0.022, 0.04]], 8, "#6b7a3a"), Math.PI / 2), 0, 0.045, 0),
    moved(stretched(ball(0.026, (t, a) => Math.floor(a / TAU * 8) % 2 ? "#6b7a3a" : "#8a9a4a", 8, 5), 1, 0.85, 1.35), 0, 0.05, 0.05),
    moved(stretched(ball(0.009, "#d9342b", 6, 3), 0.4, 0.8, 1.3), -0.024, 0.056, 0.042), moved(stretched(ball(0.009, "#d9342b", 6, 3), 0.4, 0.8, 1.3), 0.024, 0.056, 0.042),
    moved(ball(0.0052, "#111010", 6, 3), -0.018, 0.062, 0.068), moved(ball(0.0052, "#111010", 6, 3), 0.018, 0.062, 0.068)
  ]))));
  // The poster hangs from its top edge: the hinge is the origin, the art faces into the room (+x from the right wall).
  // It is held between two wooden slats.
  const poster = cached(() => {
    const art = posterArt(), w = POSTER.width, h = POSTER.height;
    // The backing has the hole's box cut out of it, so the light behind shows through.
    const za = SWAP * w / 2 - SWAP * POSTER_HOLE.x * w / 64, zb = SWAP * w / 2 - SWAP * (POSTER_HOLE.x + 6) * w / 64;
    const z0 = Math.min(za, zb), z1 = Math.max(za, zb), y1 = -POSTER_HOLE.y * h / 96, y0 = -(POSTER_HOLE.y + 6) * h / 96, PAPER = "#d8c8a4";
    const back = merge(facing(-0.006, -h, -w / 2, 0, y0, w / 2, PAPER), facing(-0.006, y1, -w / 2, 0, 0, w / 2, PAPER),
      facing(-0.006, y0, -w / 2, 0, y1, z0, PAPER), facing(-0.006, y0, z1, 0, y1, w / 2, PAPER));
    const front = paint(art, [SWAP * 0.001, 0, SWAP * w / 2], [0, 0, -SWAP * w / art.w], [0, -h / art.h, 0]);
    const slat = (y) => bevelBox({ w: 0.022, h: 0.034, d: w + 0.05, color: WOOD_LIGHT, bevel: 0.006, offset: { x: SWAP * 0.002, y } });
    return lamplit(noShadow(merge(back, front, slat(-0.004), slat(-h + 0.004))));
  });
  // The miner's fan: a brass hub and five pitched blades, spun about the line out of the wall.
  const fan = cached(() => {
    const parts = [facing(0, -0.008, -0.008, 0.007, 0.008, 0.008, BRASS)];
    for (let k = 0; k < 5; k++) parts.push(turnedX(moved(turnedY(box({ w: 0.0015, h: 0.022, d: 0.012, color: "#9aa0a8", offset: { y: 0.018 } }), 0.45), SWAP * 0.003, 0, 0), k * TAU / 5));
    return noShadow(merge(...parts));
  });
  const led = cached(() => noShadow(shaded([moved(ball(0.006, "#46ff72", 6, 3, 1, { emissive: 1 }), SWAP * 0.003, 0, 0)])));
  // The light through the poster's hole: a soft green patch just behind it, and a brighter, wider one for a block.
  // Each fills the hole from behind; the poster hides the rest of it.
  const glint = cached(() => noShadow(merge(facing(-0.002, -0.055, -0.055, 0, 0.055, 0.055, "#1f7a3a", 1), facing(-0.001, -0.022, -0.022, 0.001, 0.022, 0.022, "#46ff72", 1))));
  const glintBright = cached(() => noShadow(merge(facing(-0.002, -0.055, -0.055, 0, 0.055, 0.055, "#7dffa0", 1), facing(-0.001, -0.03, -0.03, 0.001, 0.03, 0.03, "#f4fff6", 1))));
  const screenOf = (words) => () => {
    const pic = textPicture(words, 26, 9, "#7dff96", "#0b1a12");
    return paint(pic, [0, 0.0234, SWAP * 0.0676], [0, 0, -SWAP * 0.0052], [0, -0.0052, 0], 1);
  };
  const screen = cached(screenOf("12 TH"));
  const found = cached(screenOf("FOUND!"));
  // `build()`: the furniture's solid shell (round parts shaded smooth, its collision plain boxes), the room's `deco`,
  // the `fine` things only worth drawing from near (fruit, candy, keys, pebbles, strings), the lit `glow`, and the
  // `glass` (bowls, tank and the light they throw), drawn see-through with a brighter edge.
  const build = cached(() => {
    const G = groups();
    desk(G); bowls(G); tank(G); pictures(G); plush(G); guitar(G); tunnel(G); curtainRod(G);
    const solid = lamplit(shaded(G.solid.round, G.solid.flat));
    solid.collisionGeometry = merge(
      block(DESK.x0, 0, DESK.z0, DESK.x1, DESK.top, DESK.z1, WOOD),
      block(-1.48, 0, 0.32, -1.12, 0.47, 0.68, WOOD), block(-1.48, 0, 1.32, -1.12, 0.47, 1.68, WOOD),
      swap(TANK.x0, 0, TANK.z0, TANK.x1, TANK.stand + TANK.tank, TANK.z1, WOOD),
      swap(-2.6, 0, SURROUND.z0, HOLE.front, SURROUND.y1, SURROUND.z1, WOOD)
    );
    // Underground, out of the sun's reach: only the furniture's solid shell casts.
    const deco = lamplit(noShadow(shaded(G.deco.round, G.deco.flat))), fine = lamplit(noShadow(shaded(G.fine.round, G.fine.flat)));
    const glow = noShadow(merge(...G.glow));
    const glass = noShadow(shaded(G.glass.round, G.glass.flat));
    glass.glass = 0.2;
    return { solid, deco, fine, glow, glass };
  });
  // What stands at the walls and on the floor, for the shell to shade behind and under: `shade` [the wall's side
  // (+1 the bed's), z0, y0, z1, y1], `glow` [side, z, y, reach, "r,g,b"] and `floor` [x0, z0, x1, z1].
  const lights = () => ({
    shade: [[-1, DESK.z0, 0, DESK.z1, DESK.top], [SWAP, TANK.z0, 0, TANK.z1, TANK.stand + TANK.tank], [-1, GUITAR.z - 0.18, 0.89, GUITAR.z + 0.18, 1.38], [-1, GUITAR.z - 0.03, 1.38, GUITAR.z + 0.03, 2.16],
      [1, HUNG.family.z - 0.685, HUNG.family.top - 0.935, HUNG.family.z + 0.685, HUNG.family.top + 0.06], [SWAP, HUNG.skull.z - 0.435, HUNG.skull.top - 1.06, HUNG.skull.z + 0.435, HUNG.skull.top + 0.06]],
    glow: [[-1, 1.0, 1.15, 1.5, "90,255,180"]],
    floor: [[out(DESK.x0), DESK.z0, out(DESK.x1), DESK.z1], ...STOOLS.map((z) => [out(-1.47), z - 0.17, out(-1.13), z + 0.17]),
      [out(Math.min(SWAP * TANK.x0, SWAP * TANK.x1)), TANK.z0, out(Math.max(SWAP * TANK.x0, SWAP * TANK.x1)), TANK.z1]]
  });
  // Poke spheres, in the room's frame: kind, variant, x, y, z, radius; `fit` fills it.
  const PICKS = [];
  // The turtle's walk: a fixed route round the room's edge, away from the bed and the door's path, with a long
  // stop at each hiding place (under the desk, beside his tank, below the poster, behind the bed). It walks out
  // along the route and back again, so one lap is twice the route, a stop at each end and two at each middle hide.
  const ROUTES = {
    "1": [[-2.0, 1.0, 1], [-1.6, -0.1, 0], [-1.85, -1.75, 1], [-0.7, -2.05, 0], [1.25, -1.72, 1], [0.25, -0.3, 0], [0.2, 2.0, 0], [1.1, 2.15, 1]],
    "-1": [[-2.0, 1.0, 1], [-1.6, -0.1, 0], [-1.25, -1.72, 1], [0.6, -2.05, 0], [1.85, -1.75, 1], [0.3, -1.0, 0], [0.2, -0.3, 0], [0.2, 2.0, 0], [1.1, 2.15, 1]]
  };
  const SPEED = 0.06, STOP = 28;
  const legs = [];
  let lap = 0;
  const fit = (room) => {
    if (FIT.room) { if (FIT.room !== room.index + (room.basement ? 11 : 0)) throw new Error("The den is fitted to one room per page"); return; }
    FIT.room = room.index + (room.basement ? 11 : 0);
    FIT.dw = room.width / 2 - 2.5;
    FIT.corridor = room.corridorWidth ?? room.width - 1.3;
    const strands = Math.floor((FIT.corridor - 0.5) / 0.3) + 1;
    for (let i = 0; i < strands; i++) AT.curtain.xs.push(-(strands - 1) * 0.15 + i * 0.3);
    AT.poster.x = out(SWAP * -2.035); AT.fan.x = out(SWAP * -2.158); AT.led.x = out(SWAP * -2.09); AT.screen.x = out(SWAP * -2.104);
    AT.bump = out(SWAP * -1.65);
    POSTER_HOLE.x = Math.round((SWAP * (POSTER_HOLE.z - AT.poster.z) - POSTER.width / 2) * -64 / POSTER.width) - 3;
    AT.glint = { x: AT.poster.x - SWAP * 0.012, y: AT.poster.y - (POSTER_HOLE.y + 3) * POSTER.height / 96, z: POSTER_HOLE.z };
    PICKS.push(
      "denDesk", 0, out(-2.05), 1.05, 1.0, 0.7,
      "denFruit", 0, out(-1.86), 0.88, 1.0, 0.2,
      "denCandy", 0, out(-1.86), 0.86, 0.2, 0.16,
      "denTank", 0, out(SWAP * (TANK.x0 + TANK.x1) / 2), TANK.stand + 0.22, (TANK.z0 + TANK.z1) / 2, 0.45,
      "denFamily", 0, out(WALL_LEFT - 0.05), 1.86, 0.78, 0.6,
      "denSkull", 0, out(SWAP * (WALL_LEFT - 0.05)), 1.95, -1.3, 0.5,
      "denPlush", 0, out(1.66), 0.45, -0.38, 0.25,
      "denMiner", 0, out(SWAP * -2.15), 0.97, -1.0, 0.18,
      "denGuitar", 0, out(-WALL_LEFT + 0.08), 1.5, GUITAR.z, 0.4,
      "denCurtain", 0, 0, 2.2, AT.curtain.z, 0.9
    );
    const route = ROUTES[SWAP].map(([x, z, hide]) => [out(x), z, hide]);
    for (let i = 0; i < route.length; i++) {
      const [x, z, hide] = route[i];
      if (hide) { legs.push({ x0: x, z0: z, x1: x, z1: z, t: STOP, hide: true }); lap += STOP; }
      if (i + 1 < route.length) {
        const [nx, nz] = route[i + 1], t = Math.hypot(nx - x, nz - z) / SPEED;
        legs.push({ x0: x, z0: z, x1: nx, z1: nz, t, hide: false });
        lap += t;
      }
    }
  };
  const turtleAt = (t, pose) => {
    let left = ((t % (lap * 2)) + lap * 2) % (lap * 2);
    const back = left >= lap;
    if (back) left -= lap;
    for (let n = 0; n < legs.length; n++) {
      const leg = legs[back ? legs.length - 1 - n : n];
      if (left > leg.t) { left -= leg.t; continue; }
      const k = left / leg.t, ax = back ? leg.x1 : leg.x0, az = back ? leg.z1 : leg.z0, bx = back ? leg.x0 : leg.x1, bz = back ? leg.z0 : leg.z1;
      pose.x = ax + (bx - ax) * k;
      pose.z = az + (bz - az) * k;
      pose.hide = leg.hide;
      if (!leg.hide) pose.yaw = Math.atan2(bx - ax, bz - az);
      pose.step = leg.hide ? 0 : left;
      return pose;
    }
    return pose;
  };
  BL.headquartersDen = { SPOT, SWAP, FIT, AT, POSTER, HOLE, SURROUND, PICKS, LAMP, lamplit, fit, build, lights, bunting, turtle, turtleHead, poster, fan, led, glint, glintBright, screen, found, strands, turtleAt };
})();
