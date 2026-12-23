// A writing-desk attachment. The editor moves the whole worktop, including
// the image surface. A detached preview only ever paints the idle picture.
(() => {
  "use strict";
  const BL = window.BL;
  const width = 1.024, height = .576;

  // Pixel sunset over the island. The same canvas takes decoded tab frames.
  const sunset = (g, w, h) => {
    g.save();
    g.scale(w / 160, h / 90);
    const rect = (color, x, y, a, b) => { g.fillStyle = color; g.fillRect(x, y, a, b); };
    const sky = g.createLinearGradient(0, 0, 0, 90);
    for (const [at, color] of [[0, "#302659"], [.28, "#b04887"], [.57, "#ff8055"],
      [.68, "#ffcd77"], [.69, "#f45869"], [1, "#2a2454"]]) sky.addColorStop(at, color);
    rect(sky, 0, 0, 160, 90);
    for (let i = 0; i < 38; i++) rect("#ffdfa3", (i * 71) % 160, (i * 37) % 28, 1, 1);
    for (let y = -18; y <= 16; y++) {
      const r = Math.round(Math.sqrt(324 - y * y));
      if (y < 6 || y % 4) rect("#fff0a6", 100 - r, 43 + y, 2 * r, 1);
    }
    for (let i = 0; i < 32; i++) rect("#ffbc75", 82 + (i * 17) % 29, 63 + i % 22, 2 + i % 9, 1);
    for (let x = 0; x < 160; x += 2) {
      const far = Math.floor(55 + 4 * Math.sin(x * .13) + 3 * Math.cos(x * .19));
      if (x < 78 || x > 121) rect("#903e78", x, far, 2, 63 - far);
      const coast = Math.min(89, Math.floor(65 + x * .29 - 11 * Math.sin(x * .055)));
      rect("#211b40", x, coast, 2, 90 - coast);
      if (x > 110) rect("#211b40", x, 91 - Math.floor((x - 110) * .67), 2, 34);
    }
    for (const [x, y] of [[37, 24], [135, 47]]) {
      for (let j = 0; j < 44; j++) rect("#161731", x - Math.floor(7 * Math.sin(j * .06)), y + j, 4, 1);
      for (const d of [-1, 1]) for (let i = 0; i < 23; i++) {
        rect("#161731", x + d * i, y + Math.floor(i * (i - 16) / 13), 3, 5);
        rect("#161731", x + d * i, y + Math.floor(i * (i - 31) / 18), 3, 4);
      }
    }
    g.restore();
  };

  const build = (parent, panel, picture) => {
    const parts = [], edge = "#90a6b1", body = "#414954", black = "#101824";
    const slab = (x, y, z, w, h, d, color, emissive = .12) =>
      parts.push(BL.models.box({ w, h, d, color, emissive, offset: { x, y, z } }));
    slab(.02, .931, 0, .69, .04, 1.14, body);
    slab(.02, .954, 0, .69, .012, 1.14, edge);
    slab(.23, .961, 0, .19, .004, .35, body);
    slab(.23, .964, 0, .18, .004, .34, "#758591");
    slab(-.078, .962, 0, .336, .005, .983, body);
    for (let r = 0; r < 5; r++) for (let k = 0; k < 14; k++) {
      if (r === 4 && k >= 4 && k <= 9) continue;
      slab(-.205 + r * .064, .97, (k - 6.5) * .069, .052, .013, .059, black);
    }
    slab(.051, .97, 0, .052, .013, .402, black);
    slab(.366, .934, -.46, .005, .011, .04, "#5bffcf", 1);
    slab(-.295, 1.301, 0, .043, .695, 1.14, body);
    slab(-.27, 1.303, 0, .011, .673, 1.122, black);
    slab(-.26, 1.623, 0, .006, .012, .012, edge);
    for (const d of [-1, 1]) slab(-.278, .976, .425 * d, .081, .046, .18, body);
    picture(BL.models.noShadow(BL.models.merge(...parts)), 0, 0, 0, 0, 0, parent);
    const geometry = panel(width, height, 960, 540, sunset);
    geometry.faces[0].emissive = 1;
    geometry.imageSurface.pixelScreen = true;
    return picture(geometry, -.262, 1.303, 0, Math.PI / 2, 0, parent);
  };
  BL.bedroomLaptop = { build, sunset, width, height };
})();
