// Cached geometry for the one dressed sleeping room, basement room 6 (door sign 3D3C7381), in the room's own frame:
// origin on the floor at the room's centre, +z toward the window, +x toward the bed's wall (the left as you walk
// in), so the scene turns it by `PI - room.angle`. `fit(room)` comes first: it reads the room's width and corridor,
// so the set stands against the walls of any 5 or 5.5 m room and the curtain fills its corridor. `SWAP` -1 puts the
// poster, its tunnel and miner on the bed's wall and the tank and skeleton painting on the right (+1 the reverse);
// the desk and the family picture keep their sides, since the bed is always rear-left. `build()` returns the merged
// `solid` (desk, stools, tank stand, the rock round the poster's tunnel; `collisionGeometry` is its plain boxes),
// `deco` (every picture, frame, laptop, bowl and the plush, no collision), `glow` (the screens and the tunnel's sky),
// `glass` (the tank's panes and water), the moving parts' geometry (`turtle`, `turtleHead`, `poster`, `fan`, `led`,
// `screen`, `found`, `strands`), their anchors in `AT` and the poke spheres in `PICKS` (kind, variant, x, y, z,
// radius). `turtleAt(t, pose)` writes where the turtle is at clock `t` seconds along its route round the room: the
// same on every page. Pictures are pixel art painted in code; none copies a photograph or anyone's artwork.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const { box, merge, cached, noShadow } = BL.models;
  const { mulberry32, hexToRgb } = BL.math;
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

  // A box from its two corners, in the room's frame.
  const block = (x0, y0, z0, x1, y1, z1, color, emissive = 0) => box({ w: x1 - x0, h: y1 - y0, d: z1 - z0, color, emissive, offset: { x: out((x0 + x1) / 2), y: (y0 + y1) / 2, z: (z0 + z1) / 2 } });
  const swap = (x0, y0, z0, x1, y1, z1, color, emissive = 0) => block(Math.min(SWAP * x0, SWAP * x1), y0, z0, Math.max(SWAP * x0, SWAP * x1), y1, z1, color, emissive);
  // A moving part's own geometry, mirrored to face the room from the poster's wall (+x on the right wall).
  const facing = (x0, y0, z0, x1, y1, z1, color, emissive = 0) => box({ w: x1 - x0, h: y1 - y0, d: z1 - z0, color, emissive, offset: { x: SWAP * (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2 } });
  const WOOD = "#8a5a32", WOOD_LIGHT = "#a8703e", WOOD_DARK = "#5c3a1e", WALNUT = "#6b4a2b", IRON = "#2c2e33", PLASTIC = "#1c1d21";
  // The carved walls step on the island's quarter-metre grid: the left wall's face lies 2.39 to 2.64 out, the right
  // wall's 2.38 to 2.65, so what hangs on them stands on the nearest face and what stands against them clears it.
  const WALL_LEFT = 2.33;
  const DESK = { x0: -2.4, x1: -1.65, z0: 0.1, z1: 1.9, top: 0.74 };
  const MONITORS = [0.42, 1.0, 1.58];
  const LAPTOPS = [0.5, 1.5];
  const TANK = { x0: 1.45, x1: 2.25, z0: -1.95, z1: -1.45, stand: 0.55, tank: 0.42 };
  const HOLE = { z0: -1.35, z1: -0.65, y0: 0.925, y1: 1.775, front: -2.05, back: -2.37 };
  const SURROUND = { z0: -1.58, z1: -0.42, y0: 0, y1: 2.18 };

  const deskParts = () => {
    const solid = [], deco = [], glow = [];
    solid.push(block(DESK.x0, DESK.top - 0.06, DESK.z0, DESK.x1, DESK.top, DESK.z1, WALNUT));
    for (const x of [DESK.x0 + 0.04, DESK.x1 - 0.04]) for (const z of [DESK.z0 + 0.06, DESK.z1 - 0.06]) solid.push(block(x - 0.035, 0, z - 0.035, x + 0.035, DESK.top - 0.06, z + 0.035, WOOD_DARK));
    solid.push(block(DESK.x0 + 0.02, 0.18, DESK.z0 + 0.06, DESK.x0 + 0.05, DESK.top - 0.06, DESK.z1 - 0.06, WOOD));
    const wide = auroraPicture(156, 31, 0, 1);
    MONITORS.forEach((z, k) => {
      deco.push(block(-2.29, DESK.top, z - 0.09, -2.17, DESK.top + 0.015, z + 0.09, PLASTIC));
      deco.push(block(-2.26, DESK.top, z - 0.025, -2.23, 0.98, z + 0.025, IRON));
      deco.push(block(-2.27, 0.96, z - 0.28, -2.235, 1.31, z + 0.28, PLASTIC));
      const slice = picture(52, 31);
      for (let y = 0; y < 31; y++) for (let x = 0; x < 52; x++) slice.px[y * 52 + x] = wide.px[y * 156 + (2 - k) * 52 + x];
      slice.inks.push(...wide.inks.slice(1));
      glow.push(onRightWall(slice, -2.2345, 1.29, z + 0.26, 0.01, 1));
    });
    LAPTOPS.forEach((z, k) => {
      deco.push(block(-2.05, DESK.top, z - 0.16, -1.83, DESK.top + 0.02, z + 0.16, "#3a3d44"));
      deco.push(block(-2.04, DESK.top + 0.02, z - 0.13, -1.93, DESK.top + 0.024, z + 0.13, "#24262b"));
      deco.push(block(-2.07, DESK.top + 0.02, z - 0.16, -2.05, DESK.top + 0.22, z + 0.16, "#3a3d44"));
      glow.push(onRightWall(auroraPicture(30, 19, 0.6 - k * 0.35, 0.82 - k * 0.35), -2.0495, DESK.top + 0.205, z + 0.15, 0.01, 1));
    });
    for (const z of [0.5, 1.5]) {
      solid.push(block(-1.48, 0.43, z - 0.18, -1.12, 0.47, z + 0.18, WOOD_LIGHT));
      for (const dx of [-0.14, 0.14]) for (const dz of [-0.14, 0.14]) solid.push(block(-1.3 + dx - 0.025, 0, z + dz - 0.025, -1.3 + dx + 0.025, 0.43, z + dz + 0.025, WOOD_DARK));
    }
    return { solid, deco, glow };
  };
  // Bowls: a wooden one of spotted bananas, mangoes and avocados, a glass one heaped with sea-glass candies.
  const bowls = () => {
    const deco = [], rand = mulberry32(433);
    const bowl = (x, z, r, color, rim) => {
      deco.push(block(x - r * 0.6, DESK.top, z - r * 0.6, x + r * 0.6, DESK.top + 0.03, z + r * 0.6, color));
      deco.push(block(x - r, DESK.top + 0.03, z - r, x + r, DESK.top + 0.09, z + r, color));
      deco.push(block(x - r - 0.01, DESK.top + 0.09, z - r - 0.01, x + r + 0.01, DESK.top + 0.1, z + r + 0.01, rim));
    };
    bowl(-1.88, 1.0, 0.12, WOOD, WOOD_LIGHT);
    const top = DESK.top + 0.1;
    for (const [dx, dz, c] of [[-0.05, -0.05, "#e8452e"], [0.04, -0.06, "#f2a531"], [-0.05, 0.05, "#2e3b1e"], [0.05, 0.04, "#5f8f2a"], [0, 0, "#f0b23a"]]) {
      deco.push(block(-1.88 + dx - 0.04, top - 0.01, 1.0 + dz - 0.04, -1.88 + dx + 0.04, top + 0.06, 1.0 + dz + 0.04, c));
      deco.push(block(-1.88 + dx - 0.02, top + 0.06, 1.0 + dz - 0.02, -1.88 + dx + 0.02, top + 0.07, 1.0 + dz + 0.02, c === "#2e3b1e" || c === "#5f8f2a" ? "#24301a" : "#e8452e"));
    }
    for (let k = 0; k < 4; k++) {
      const z = 0.93 + k * 0.045;
      deco.push(block(-1.86, top + 0.06, z, -1.74, top + 0.09, z + 0.035, "#f5d142"));
      deco.push(block(-1.73, top + 0.07, z + 0.01, -1.71, top + 0.1, z + 0.025, "#5a3a1a"));
      deco.push(block(-1.82 + rand() * 0.06, top + 0.09, z + 0.01, -1.81 + rand() * 0.06, top + 0.091, z + 0.02, "#4a3216"));
    }
    bowl(-1.86, 0.2, 0.08, "#cfe8ec", "#e8f6f8");
    const CANDY = ["#2fc6c9", "#2a5fd6", "#ff6f61", "#9be04a", "#ffb83a", "#ff7fb6", "#9b6bd8", "#ffe14d", "#e8342e", "#5dd39e"];
    for (let k = 0; k < 18; k++) {
      const a = k * 2.4, r = 0.015 + (k % 6) * 0.01, y = top + (k < 6 ? 0 : k < 13 ? 0.025 : 0.045);
      const x = -1.86 + Math.cos(a) * r * (k < 13 ? 1 : 0.5), z = 0.2 + Math.sin(a) * r * (k < 13 ? 1 : 0.5);
      deco.push(block(x - 0.017, y - 0.012, z - 0.014, x + 0.017, y + 0.014, z + 0.014, CANDY[k % CANDY.length]));
    }
    return deco;
  };
  // The tank, empty: dark frame, gravel, a plant, a basking rock, water under glass. The turtle lives elsewhere.
  const tank = () => {
    const solid = [], deco = [], glass = [], { x0, x1, z0, z1, stand, tank: h } = TANK;
    solid.push(swap(x0, 0, z0, x1, stand, z1, WOOD_DARK));
    deco.push(swap(x0 - 0.01, stand - 0.03, z0 - 0.01, x1 + 0.01, stand, z1 + 0.01, WOOD_LIGHT));
    deco.push(swap(x0 + 0.04, 0.06, z0 - 0.002, (x0 + x1) / 2 - 0.01, stand - 0.06, z0 + 0.01, WOOD));
    deco.push(swap((x0 + x1) / 2 + 0.01, 0.06, z0 - 0.002, x1 - 0.04, stand - 0.06, z0 + 0.01, WOOD));
    const b = stand, ix0 = x0 + 0.02, ix1 = x1 - 0.02, iz0 = z0 + 0.02, iz1 = z1 - 0.02;
    for (const [ax, az] of [[ix0, iz0], [ix1, iz0], [ix0, iz1], [ix1, iz1]]) deco.push(swap(ax - 0.015, b, az - 0.015, ax + 0.015, b + h, az + 0.015, PLASTIC));
    deco.push(swap(ix0 - 0.015, b, iz0 - 0.015, ix1 + 0.015, b + 0.03, iz1 + 0.015, PLASTIC));
    for (const y of [b + h - 0.02]) {
      deco.push(swap(ix0 - 0.015, y, iz0 - 0.015, ix1 + 0.015, y + 0.02, iz0 + 0.015, PLASTIC));
      deco.push(swap(ix0 - 0.015, y, iz1 - 0.015, ix1 + 0.015, y + 0.02, iz1 + 0.015, PLASTIC));
      deco.push(swap(ix0 - 0.015, y, iz0 - 0.015, ix0 + 0.015, y + 0.02, iz1 + 0.015, PLASTIC));
      deco.push(swap(ix1 - 0.015, y, iz0 - 0.015, ix1 + 0.015, y + 0.02, iz1 + 0.015, PLASTIC));
    }
    const rand = mulberry32(73), GRAVEL = ["#c9b48a", "#a8936a", "#e0d2ae", "#8a7a5a"];
    for (let gx = 0; gx < 7; gx++) for (let gz = 0; gz < 4; gz++) {
      const x = ix0 + 0.03 + gx * 0.1, z = iz0 + 0.03 + gz * 0.1;
      deco.push(swap(x, b + 0.03, z, x + 0.1, b + 0.06 + rand() * 0.02, z + 0.1, GRAVEL[(gx + gz * 3) % GRAVEL.length]));
    }
    deco.push(swap(ix1 - 0.3, b + 0.06, iz0 + 0.05, ix1 - 0.05, b + 0.2, iz1 - 0.05, "#6d6a66"), swap(ix1 - 0.27, b + 0.2, iz0 + 0.08, ix1 - 0.09, b + 0.25, iz1 - 0.12, "#85817b"));
    for (const [px, pz, ph] of [[ix0 + 0.1, iz1 - 0.1, 0.3], [ix0 + 0.17, iz1 - 0.14, 0.22], [ix0 + 0.06, iz1 - 0.18, 0.18]]) {
      deco.push(swap(px - 0.012, b + 0.06, pz - 0.012, px + 0.012, b + 0.06 + ph, pz + 0.012, "#3a8a2c"));
      deco.push(swap(px - 0.04, b + ph - 0.02, pz - 0.01, px + 0.04, b + ph + 0.02, pz + 0.01, "#4fae3a"));
    }
    // A clamp lamp over the rock for basking nobody does.
    deco.push(swap(ix1 - 0.2, b + h, iz0 + 0.12, ix1 - 0.17, b + h + 0.22, iz0 + 0.15, IRON), swap(ix1 - 0.27, b + h + 0.14, iz0 + 0.07, ix1 - 0.1, b + h + 0.24, iz0 + 0.2, "#c79a3e"));
    glass.push(swap(ix0, b + 0.03, iz0, ix1, b + h - 0.02, iz1, "#d5ece8"));
    glass.push(swap(ix0 + 0.01, b + 0.06, iz0 + 0.01, ix1 - 0.01, b + h - 0.09, iz1 - 0.01, "#7fc4d8"));
    return { solid, deco, glass };
  };
  // Two framed pictures: the family at the festival over the bed, the dancing skeleton on the tank's wall by the door.
  // `side` +1 hangs one on the bed's wall, -1 on the right.
  const pictures = () => {
    const deco = [];
    const frame = (pic, top, zCenter, color, mat, side) => {
      const w = pic.w * PIXEL, h = pic.h * PIXEL, zr = zCenter + w / 2, zl = zCenter - w / 2, x = side * WALL_LEFT;
      const slab = (depth, y0, z0, y1, z1, c) => deco.push(block(Math.min(x, x - side * depth), y0, z0, Math.max(x, x - side * depth), y1, z1, c));
      slab(0.035, top - h - 0.05, zl - 0.05, top + 0.05, zl, color); slab(0.035, top - h - 0.05, zr, top + 0.05, zr + 0.05, color);
      slab(0.035, top, zl, top + 0.05, zr, color); slab(0.035, top - h - 0.05, zl, top - h, zr, color);
      slab(0.012, top - h, zl, top, zr, mat);
      deco.push(side > 0 ? onLeftWall(pic, x - 0.013, top, zl) : onRightWall(pic, x + 0.013, top, zr));
    };
    frame(familyPicture(), 2.3, 0.78, "#c79a3e", "#3a2a1a", 1);
    frame(skullPainting(), 2.45, -1.3, "#2b2b30", "#1a1218", SWAP);
    return deco;
  };
  // The wrestling buddy: a soft, muscly Ooga toy sat at the foot of the bed, bald, bearded, purple and teal.
  const plush = () => {
    const deco = [], cx = 1.66, cz = -0.38, y = 0.25, S = "#d9a47a", SUIT = "#7b3fbf", TRIM = "#1fbfae";
    deco.push(block(cx - 0.09, y, cz - 0.07, cx + 0.09, y + 0.05, cz + 0.07, SUIT));
    for (const s of [-1, 1]) {
      deco.push(block(cx + s * 0.03 - 0.035, y, cz - 0.16, cx + s * 0.03 + 0.035, y + 0.05, cz - 0.05, S));
      deco.push(block(cx + s * 0.03 - 0.04, y, cz - 0.2, cx + s * 0.03 + 0.04, y + 0.06, cz - 0.15, TRIM));
    }
    deco.push(block(cx - 0.1, y + 0.05, cz - 0.06, cx + 0.1, y + 0.22, cz + 0.07, SUIT));
    deco.push(block(cx - 0.101, y + 0.17, cz - 0.061, cx + 0.101, y + 0.19, cz + 0.071, TRIM));
    deco.push(block(cx - 0.06, y + 0.2, cz - 0.062, cx + 0.06, y + 0.24, cz + 0.05, S));
    for (const s of [-1, 1]) {
      deco.push(block(cx + s * 0.1, y + 0.1, cz - 0.04, cx + s * 0.17, y + 0.23, cz + 0.05, S));
      deco.push(block(cx + s * 0.105, y + 0.05, cz - 0.05, cx + s * 0.175, y + 0.1, cz + 0.06, S));
      deco.push(block(cx + s * 0.1, y + 0.12, cz - 0.045, cx + s * 0.175, y + 0.14, cz + 0.055, "#3fd06a"));
    }
    deco.push(block(cx - 0.075, y + 0.24, cz - 0.07, cx + 0.075, y + 0.39, cz + 0.07, S));
    deco.push(block(cx - 0.065, y + 0.24, cz - 0.075, cx + 0.065, y + 0.29, cz - 0.07, "#3a2416"));
    deco.push(block(cx - 0.06, y + 0.33, cz - 0.075, cx + 0.06, y + 0.34, cz - 0.07, "#6b4a30"));
    for (const s of [-1, 1]) deco.push(block(cx + s * 0.03 - 0.012, y + 0.31, cz - 0.076, cx + s * 0.03 + 0.012, y + 0.325, cz - 0.07, "#1d1b1a"));
    return deco;
  };
  // The coconut electric guitar, hung neck up on the right wall between the skeleton painting and the desk: a body of
  // two coconut-husk halves (the split showing a line of white meat), a palm-leaf pickguard, two pickups, a bamboo
  // neck, a half-shell headstock with coir-twine pegs, coir strings, on an iron peg.
  const GUITAR = { z: -0.4 };
  const guitar = () => {
    const deco = [], X = -WALL_LEFT + 0.008, Z = GUITAR.z, HUSK = "#7a4a24", HUSK_DARK = "#4e2e14", FIBRE = "#a8783e", MEAT = "#f3efe4";
    const slab = (d0, d1, y0, y1, z0, z1, c) => deco.push(block(X + d0, y0, Z + z0, X + d1, y1, Z + z1, c));
    const bout = (cy, ry, rz, depth) => {
      slab(0, 0.012, cy - ry * 0.9, cy + ry * 0.9, -rz * 0.92, rz * 0.92, HUSK_DARK);
      for (let k = -3; k <= 3; k++) {
        const y = cy + k * ry / 3.5, half = rz * Math.sqrt(Math.max(0.08, 1 - (k / 3.7) ** 2));
        slab(0.012, depth, y - ry / 7 - 0.002, y + ry / 7 + 0.002, -half, half, HUSK);
      }
      slab(depth, depth + 0.02, cy - ry * 0.6, cy + ry * 0.6, -rz * 0.62, rz * 0.62, HUSK);
      for (const fz of [-0.45, -0.12, 0.2, 0.5]) slab(depth + 0.02, depth + 0.023, cy - ry * 0.55, cy + ry * 0.5, rz * fz - 0.004, rz * fz + 0.004, FIBRE);
    };
    bout(1.08, 0.16, 0.18, 0.07);
    bout(1.33, 0.11, 0.14, 0.065);
    slab(0.07, 0.078, 1.218, 1.232, -0.1, 0.1, MEAT);
    // The palm-leaf pickguard, sweeping up from the lower edge, a dark midrib and lighter frond tips.
    for (let i = 0; i < 6; i++) {
      const y = 0.96 + i * 0.032, z = 0.13 - i * 0.032, len = 0.06 * (1 - i / 7.5);
      slab(0.09, 0.094, y - 0.016, y + 0.016, z - len, z + len, "#3f9a3a");
      slab(0.094, 0.097, y - 0.004, y + 0.004, z - len * 0.9, z + len * 0.9, "#2c6e2a");
      if (i % 2 === 0) slab(0.09, 0.094, y + 0.012, y + 0.022, z + len, z + len + 0.02, "#5fbf4a");
    }
    // Pickups, bridge and two coconut knobs.
    for (const y of [1.12, 1.2]) slab(0.09, 0.1, y - 0.014, y + 0.014, -0.06, 0.06, "#1d1b1a");
    slab(0.09, 0.105, 0.99, 1.01, -0.05, 0.05, WOOD_DARK);
    slab(0.07, 0.092, 0.95, 0.975, -0.135, -0.11, "#5a3a1a"); slab(0.07, 0.092, 1.0, 1.025, -0.16, -0.135, "#5a3a1a");
    // The bamboo neck with its node rings, the half-shell headstock and its pegs, the strings and the wall peg.
    slab(0.065, 0.095, 1.25, 2.02, -0.024, 0.024, "#cbb36a");
    for (let y = 1.5; y < 2.0; y += 0.15) slab(0.063, 0.098, y - 0.008, y + 0.008, -0.027, 0.027, "#9a8440");
    slab(0.03, 0.085, 2.02, 2.17, -0.05, 0.05, "#5c3a1e"); slab(0.03, 0.08, 2.17, 2.2, -0.035, 0.035, "#5c3a1e");
    slab(0.085, 0.09, 2.15, 2.17, -0.045, 0.045, MEAT);
    for (const y of [2.06, 2.12]) for (const s of [-1, 1]) slab(0.045, 0.07, y - 0.012, y + 0.012, s * 0.05, s * 0.07, "#b08a50");
    for (const z of [-0.015, -0.005, 0.005, 0.015]) slab(0.1, 0.102, 1.0, 2.04, z - 0.001, z + 0.001, "#e8d9b0");
    slab(-0.01, 0.03, 2.0, 2.025, -0.015, 0.015, IRON);
    return deco;
  };
  // The poster's secret: rough rock built out round a hole, rings stepping in to a patch of blue sky, the miner inside.
  const tunnel = () => {
    const solid = [], deco = [], glow = [], rand = mulberry32(2140), ROCK = ["#7d6f61", "#6a5e52", "#5e5449", "#877869"];
    const { z0, z1, y0, y1, front } = HOLE;
    const s = SURROUND;
    const rough = (bx0, by0, bz0, bx1, by1, bz1, k) => solid.push(swap(bx0, by0, bz0, bx1 - rand() * 0.03, by1, bz1, ROCK[k % ROCK.length]));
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
      deco.push(swap(xb, inner, cz - oz, xa, outer, cz + oz, RINGS[i]));
      deco.push(swap(xb, y0, cz - oz, xa, inner, cz - iz, RINGS[i]), swap(xb, y0, cz + iz, xa, inner, cz + oz, RINGS[i]));
      deco.push(swap(xb, y0 - 0.02, cz - iz, xa, y0, cz + iz, RINGS[Math.min(n - 1, i + 1)]));
    }
    const sz = w * (1 - n * STEP) / 2, top = y0 + h * (1 - n * STEP);
    glow.push(swap(HOLE.back - 0.005, y0, cz - sz, HOLE.back, top, cz + sz, "#6fc4ff", 1));
    glow.push(swap(HOLE.back + 0.001, y0 + (top - y0) * 0.55, cz - sz * 0.7, HOLE.back + 0.002, y0 + (top - y0) * 0.75, cz + sz * 0.1, "#f2fbff", 1));
    glow.push(swap(HOLE.back + 0.001, y0 + (top - y0) * 0.68, cz - sz * 0.45, HOLE.back + 0.002, y0 + (top - y0) * 0.85, cz - sz * 0.05, "#f2fbff", 1));
    // The lottery miner: a little board on the tunnel's floor, its fan, light and screen their own nodes.
    const lip = y0;
    deco.push(swap(-2.22, lip, -1.13, -2.08, lip + 0.012, -0.85, "#1f6f3a"));
    deco.push(swap(-2.2, lip + 0.012, -1.1, -2.16, lip + 0.08, -1.0, "#2c2e33"));
    deco.push(swap(-2.125, lip + 0.012, -0.98, -2.11, lip + 0.075, -0.84, "#2c2e33"));
    for (let c = 0; c < 4; c++) deco.push(swap(-2.15, lip + 0.012, -0.99 + c * 0.03, -2.14, lip + 0.02, -0.98 + c * 0.03, "#c79a3e"));
    // A peg for the poster's hinge.
    deco.push(swap(-2.6, 2.27, -1.05, -2.02, 2.31, -0.95, IRON));
    return { solid, deco, glow };
  };
  // Marigold pom-poms on a string, the curtain's one strand (variant flips the colour order), hung from its top.
  const strand = (v) => {
    const parts = [], length = AT.curtain.top - 0.45;
    parts.push(block(-0.004, -length, -0.004, 0.004, 0, 0.004, "#2f5a22"));
    for (let i = 0, y = -0.08; y > -length; i++, y -= 0.165) {
      const c = (i + v) % 3 === 0 ? "#ffb52e" : (i + v) % 7 === 3 ? "#e8402a" : "#f2861e";
      parts.push(block(-0.05, y - 0.04, -0.05, 0.05, y + 0.04, 0.05, c), block(-0.04, y - 0.05, -0.04, 0.04, y + 0.05, 0.04, c));
      if ((i + v) % 4 === 1) parts.push(block(0.03, y + 0.05, -0.012, 0.075, y + 0.065, 0.012, "#4fa04a"));
    }
    return noShadow(merge(...parts));
  };
  const strands = [cached(() => strand(0)), cached(() => strand(1))];
  // The rod over the doorway and its papel-picado bunting: cut-paper flags with their holes.
  const curtainRod = () => {
    const deco = [], z = AT.curtain.z, top = AT.curtain.top;
    const half = FIT.corridor / 2, flags = Math.floor((half * 2 - 0.12) / 0.26);
    deco.push(block(-half - 0.14, top, z - 0.02, half + 0.14, top + 0.04, z + 0.02, WOOD_DARK));
    const FLAGS = ["#ff4f9a", "#c56bff", "#3fd6a0", "#58a8ff", "#ffd23a", "#ff8a2a"];
    for (let k = 0; k < flags; k++) {
      const pic = picture(12, 14), x = -(flags * 0.26) / 2 + 0.04 + k * 0.26;
      pic.rect(0, 0, 11, 11, FLAGS[k % FLAGS.length]);
      for (let c = 0; c < 12; c += 2) pic.set(c, 12, FLAGS[k % FLAGS.length]);
      for (const [hx, hy] of [[2, 3], [5, 2], [9, 3], [3, 7], [6, 6], [8, 8], [5, 9]]) pic.px[hy * 12 + hx] = 0;
      deco.push(paint(pic, [x + 12 * 0.015, top + 0.005, z - 0.025], [-0.015, 0, 0], [0, -0.015, 0]));
      deco.push(paint(pic, [x, top + 0.005, z + 0.025], [0.015, 0, 0], [0, -0.015, 0]));
    }
    return deco;
  };
  // The turtle: a red-eared slider's high shell in two greens with yellow belly edges, olive legs; the head is its own node.
  const turtle = cached(() => {
    const parts = [], SHELL = "#3f6b2a", SHELL_LIGHT = "#5f8f3a", RIM = "#c9b04a", LEG = "#6b7a3a";
    for (const [x, z] of [[-0.09, -0.09], [0.09, -0.09], [-0.09, 0.08], [0.09, 0.08]]) parts.push(block(x - 0.03, 0, z - 0.03, x + 0.03, 0.04, z + 0.03, LEG));
    parts.push(block(-0.012, 0.015, -0.17, 0.012, 0.035, -0.13, LEG));
    parts.push(block(-0.11, 0.025, -0.14, 0.11, 0.05, 0.14, RIM));
    parts.push(block(-0.12, 0.05, -0.15, 0.12, 0.08, 0.15, SHELL));
    parts.push(block(-0.09, 0.08, -0.115, 0.09, 0.11, 0.115, SHELL));
    parts.push(block(-0.055, 0.11, -0.07, 0.055, 0.13, 0.07, SHELL));
    for (const [x, z] of [[0, -0.05], [0, 0.05], [-0.06, 0], [0.06, 0]]) parts.push(block(x - 0.022, 0.111, z - 0.022, x + 0.022, 0.116, z + 0.022, SHELL_LIGHT));
    parts.push(block(-0.02, 0.131, -0.02, 0.02, 0.135, 0.02, SHELL_LIGHT));
    return noShadow(merge(...parts));
  });
  const turtleHead = cached(() => noShadow(merge(
    block(-0.03, 0.02, 0, 0.03, 0.075, 0.075, "#6b7a3a"),
    block(-0.031, 0.045, 0.03, -0.029, 0.058, 0.055, "#d9342b"), block(0.029, 0.045, 0.03, 0.031, 0.058, 0.055, "#d9342b"),
    block(-0.032, 0.055, 0.055, -0.028, 0.065, 0.065, "#111010"), block(0.028, 0.055, 0.055, 0.032, 0.065, 0.065, "#111010"),
    block(-0.02, 0.025, 0.074, 0.02, 0.03, 0.076, "#4a5a2a")
  )));
  // The poster hangs from its top edge: the hinge is the origin, the art faces into the room (+x from the right wall).
  const poster = cached(() => {
    const art = posterArt(), w = POSTER.width, h = POSTER.height;
    // The backing has the hole's box cut out of it, so the light behind shows through.
    const za = SWAP * w / 2 - SWAP * POSTER_HOLE.x * w / 64, zb = SWAP * w / 2 - SWAP * (POSTER_HOLE.x + 6) * w / 64;
    const z0 = Math.min(za, zb), z1 = Math.max(za, zb), y1 = -POSTER_HOLE.y * h / 96, y0 = -(POSTER_HOLE.y + 6) * h / 96, PAPER = "#d8c8a4";
    const back = merge(facing(-0.006, -h, -w / 2, 0, y0, w / 2, PAPER), facing(-0.006, y1, -w / 2, 0, 0, w / 2, PAPER),
      facing(-0.006, y0, -w / 2, 0, y1, z0, PAPER), facing(-0.006, y0, z1, 0, y1, w / 2, PAPER));
    const front = paint(art, [SWAP * 0.001, 0, SWAP * w / 2], [0, 0, -SWAP * w / art.w], [0, -h / art.h, 0]);
    const tape = [facing(0, -0.04, -w / 2 + 0.03, 0.004, -0.005, -w / 2 + 0.09, "#e8e2c8"), facing(0, -0.04, w / 2 - 0.09, 0.004, -0.005, w / 2 - 0.03, "#e8e2c8")];
    return noShadow(merge(back, front, ...tape));
  });
  const fan = cached(() => noShadow(merge(
    facing(-0.004, -0.032, -0.032, 0, 0.032, 0.032, "#3d3d44"),
    facing(0, -0.028, -0.006, 0.004, 0.028, 0.006, "#9aa0a8"), facing(0, -0.006, -0.028, 0.004, 0.006, 0.028, "#9aa0a8"),
    facing(0.004, -0.008, -0.008, 0.007, 0.008, 0.008, "#c79a3e")
  )));
  const led = cached(() => noShadow(facing(0, -0.006, -0.006, 0.006, 0.006, 0.006, "#46ff72", 1)));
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
  const build = cached(() => {
    const d = deskParts(), t = tank(), tn = tunnel();
    const solidParts = [...d.solid, ...t.solid, ...tn.solid];
    const solid = merge(...solidParts);
    solid.collisionGeometry = merge(
      block(DESK.x0, 0, DESK.z0, DESK.x1, DESK.top, DESK.z1, WOOD),
      block(-1.48, 0, 0.32, -1.12, 0.47, 0.68, WOOD), block(-1.48, 0, 1.32, -1.12, 0.47, 1.68, WOOD),
      swap(TANK.x0, 0, TANK.z0, TANK.x1, TANK.stand + TANK.tank, TANK.z1, WOOD),
      swap(-2.6, 0, SURROUND.z0, HOLE.front, SURROUND.y1, SURROUND.z1, WOOD)
    );
    // Underground, out of the sun's reach: only the furniture's solid shell casts.
    const deco = noShadow(merge(...d.deco, ...bowls(), ...t.deco, ...pictures(), ...plush(), ...guitar(), ...tn.deco, ...curtainRod()));
    const glow = noShadow(merge(...d.glow, ...tn.glow));
    const glass = merge(...t.glass);
    glass.glassOpacity = 0.18;
    glass.castShadow = false;
    return { solid, deco, glow, glass };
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
  BL.headquartersDen = { SPOT, SWAP, FIT, AT, POSTER, HOLE, SURROUND, PICKS, fit, build, turtle, turtleHead, poster, fan, led, glint, glintBright, screen, found, strands, turtleAt };
})();
