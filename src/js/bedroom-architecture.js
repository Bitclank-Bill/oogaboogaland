// In the bedroom's frame +z points out through the cliff. The island supplies the actual aperture.
// A controller moves the two leaves together with their glazing and bars. Covers move independently.
(() => {
  "use strict";
  const BL = window.BL;
  const { createNode, addChild, removeChild } = BL.scene;
  const { box, merge, noShadow } = BL.models;
  const slab = (x, y, z, w, h, d, color, emissive = 0.08) =>
    box({ w, h, d, color, emissive, offset: { x, y, z } });
  const mesh = (parent, geometry, x = 0, y = 0, z = 0) => {
    const node = createNode({ geometry, position: { x, y, z } });
    addChild(parent, node);
    return node;
  };
  const glass = {
    clear: [0.09, "#d4f8ff"], tinted: [0.38, "#69c5dc"], stained: [0.52, "#87d7d0"], frosted: [0.84, "#d7e8ef"]
  };
  const frame = (parent, w, h, style) => {
    const wood = style.frame || "#633722", trim = style.trim || "#e7a24d", parts = [];
    const half = w / 2, top = h / 2;
    for (const s of [-1, 1]) {
      parts.push(slab(s * (half + 0.1), 0, 0, 0.32, h + 0.36, 0.36, wood),
        slab(s * (half + 0.015), 0, -0.19, 0.045, h + 0.2, 0.04, trim),
        slab(0, s * (top + 0.12), 0, w + 0.78, 0.24, 0.6, wood),
        slab(0, s * (top + 0.09), -0.31, w + 0.8, 0.047, 0.035, trim));
      for (const face of [-1, 1]) {
        parts.push(slab(s * (half + 0.14), face * (top + 0.11), -0.33, 0.25, 0.25, 0.07, trim),
          slab(s * (half + 0.14), face * (top + 0.11), -0.38, 0.13, 0.13, 0.045, wood));
      }
    }
    mesh(parent, merge(...parts));
    // The panel origin is its centre. Both panels share their immutable geometry.
    const [opacity, hue] = glass[style.material], tint = style.tint || hue;
    const stained = style.material === "stained", bars = [], panes = [];
    for (const s of [-1, 1]) {
      bars.push(slab(s * (half / 2 - 0.025), 0, 0, 0.05, h, 0.09, wood));
      if (stained) {
        bars.push(slab(0, s * (top - 0.24), 0, half, 0.04, 0.06, trim));
        for (let i = 0; i < 5; i++) {
          const x = (i - 2) * half / 5;
          panes.push(slab(x, s * (top - 0.12), 0, half / 5, 0.24, 0.025, i % 2 ? "#d86638" : "#ffc75b", 0.45));
          if (i) bars.push(slab(x - half / 10, s * (top - 0.12), 0, 0.03, 0.24, 0.05, wood));
        }
      }
    }
    panes.push(slab(0, 0, 0, half, h - (stained ? 0.48 : 0), 0.025, tint, 0.24));
    const pane = noShadow(merge(...panes)), rail = merge(...bars);
    pane.glassOpacity = opacity;
    pane.glassGrazing = 0.26;
    const leaves = [];
    for (const s of [-1, 1]) {
      const leaf = mesh(parent, rail, s * half / 2);
      mesh(leaf, pane);
      leaves.push(leaf);
    }
    return leaves;
  };
  const covering = (parent, w, h, kind, trim) => {
    if (!kind) return null;
    const parts = [];
    if (kind === "blinds") {
      for (let i = 0; i < 16; i++) parts.push(slab(0, (i - 7.5) * h / 16, 0, w, h / 16, 0.08, i % 2 ? "#c99466" : "#efc47f"));
      return [mesh(parent, merge(...parts), 0, 0, -0.24)];
    }
    const fabric = kind === "curtains", depth = fabric ? 0.12 : 0.06;
    const a = fabric ? "#166567" : "#69351e", b = fabric ? "#2a9791" : "#a26134";
    for (let i = 0; i < 12; i++) {
      const x = (i - 5.5) * w / 24, z = i % 2 * depth;
      parts.push(slab(x, -0.13, z, w / 24, h + 0.98, depth, i % 2 ? a : b),
        slab(x, -h / 2 - 0.45, z - depth / 2, w / 24, 0.065, 0.035, trim));
    }
    const geo = merge(...parts);
    mesh(parent, slab(0, 0, 0, w + 1.6, 0.09, 0.12, trim), 0, h / 2 + 0.41, -0.52);
    return [mesh(parent, geo, 0, 0, -0.55), mesh(parent, geo, 0, 0, -0.55)];
  };
  const create = (root, room, aperture, design) => {
    if (!BL.bedroomDesign.valid(design)) throw new Error("Invalid bedroom architecture");
    const style = design.window || { material: "clear" }, wall = style.material === "wall";
    const { x, y, z, width, height, angle } = aperture;
    const sx = Math.sin(angle), sz = -Math.cos(angle);
    const group = createNode({ position: { x, y, z }, rotation: { x: 0, y: Math.PI - angle, z: 0 } });
    if (wall) mesh(group, slab(0, 0, 0, width + 0.4, height + 0.4, 0.35, "#675449"));
    const leaves = wall ? null : frame(group, width, height, style);
    const covers = covering(group, width, height, style.cover, style.trim || "#e7a24d");
    const tint = wall ? 0 : parseInt((style.tint || glass[style.material][1]).slice(1), 16);
    const diffuse = style.material === "frosted";
    let transfer = 0, open = 0;
    const pose = (slide, drawn) => {
      if (wall) return;
      open = slide;
      leaves[0].position.x = -width * (0.25 + slide / 2);
      leaves[1].position.x = -leaves[0].position.x;
      if (covers) {
        if (covers.length === 1) {
          covers[0].scale.y = 0.06 + 0.94 * drawn;
          covers[0].position.y = (1 - covers[0].scale.y) * height / 2;
        } else for (let i = 0; i < 2; i++) {
          covers[i].scale.x = 0.28 + 0.72 * drawn;
          covers[i].position.x = (i ? 1 : -1) * (width / 4 + (1 - drawn) * (width / 4 + 0.3));
        }
      }
      transfer = (covers ? 1 - drawn : 1) * (1 - (1 - slide) * glass[style.material][0] * 0.75);
    };
    pose(0, 0);
    addChild(root, group);
    // Reserve only while the eye is nearby. The hub's normal lamp cache keys on the remaining budget.
    const wanted = eye => transfer && (eye.x - x) ** 2 + (eye.y - y) ** 2 + (eye.z - z) ** 2 < 15 ** 2 ? 1 : 0;
    const light = opts => {
      const sun = opts.sunDirection, facing = Math.max(0, sun.x * sx + sun.z * sz);
      const direct = opts.sunStrength * facing * (diffuse ? 0.2 + open * 0.8 : 1);
      const reach = 0.6 + direct * 1.6, side = (sun.x * sz - sun.z * sx) * direct;
      const lights = opts.lights, at = opts.lightCount++ * 8;
      lights[at] = x - sx * reach - sz * side;
      lights[at + 1] = y - Math.min(1.45, sun.y * direct * 2);
      lights[at + 2] = z - sz * reach + sx * side;
      lights[at + 3] = diffuse ? 5.5 : 4.6;
      for (let i = 0; i < 3; i++) {
        const hue = (tint >> (16 - 8 * i) & 255) / 255;
        lights[at + 4 + i] = transfer * (hue + open * (1 - hue)) *
          (opts.sky[i] * (0.08 + opts.day) + 3.2 * direct * opts.sun[i]);
      }
      lights[at + 7] = 1;
    };
    return { room, operable: !wall, leaves, pose, wanted, light, dispose: () => removeChild(root, group) };
  };
  BL.bedroomArchitecture = { create };
})();
