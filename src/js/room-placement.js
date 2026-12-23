// Shared by the Worker and the private editor. All distances are in the
// bedroom frame, angles in degrees. Slot identity survives palette changes.
(() => {
  "use strict";
  const BL = globalThis.BL = globalThis.BL || {};
  const home = { worktop: { x: -3.12, z: 1.5, yaw: 0 }, rug: { x: 0, z: -1.38, yaw: 0 } };
  const present = (layout, id) => !!layout?.palette && (id === "worktop" ? layout.furniture !== "none" : id === "rug" && layout.rug !== "none");
  const place = (node, p) => {
    node.position.x = p.x;
    node.position.z = p.z;
    node.rotation.y = p.yaw * Math.PI / 180;
  };
  const position = (pieces, id, p) => {
    const node = pieces?.[id];
    if (!node) return;
    if (id === "worktop" && pieces.interiors?.placeWorktop?.(p) === false) return;
    place(node, p);
  };
  const same = (a, b) => a.x === b.x && a.z === b.z && a.yaw === b.yaw;
  // A conservative footprint includes the desk's front trim. Flat rugs can
  // lie under furnishings. Keep the whole approach to the bed and exit free.
  const obstruction = (id, p, layout) => {
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z) || !Number.isFinite(p.yaw) ||
        Math.abs(p.yaw) > 360) return "Invalid position";
    const rug = id === "rug", a = p.yaw * Math.PI / 180;
    const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
    const w = rug ? 1.48 : 0.42, d = rug ? 1.68 : 1.24;
    const dx = c * w + s * d, dz = c * d + s * w;
    if (Math.abs(p.x) + dx > 3.55 || Math.abs(p.z) + dz > 4.1) return "Too close to the wall";
    if (rug) return "";
    if (layout.furniture === "writing-desk") {
      // Stage 4 seats the writer on the +x side of the worktop, slightly
      // toward its open end. Reserve the seat and its standing point.
      const cos = Math.cos(a), sin = Math.sin(a);
      for (const dist of [1.12, 2.05]) {
        const x = p.x + dist * cos - 0.27 * sin, z = p.z - dist * sin - 0.27 * cos;
        if (Math.abs(x) > 3.1 || Math.abs(z) > 3.7 || x < -2.6 && z > -3.35 && z < 0.26 ||
            x > 1.1 && z > 0.9 || x > 2.05 && z > -2.8 && z < 0.85 || z < -2.25) return "Leave space for the chair";
      }
    }
    if (p.x - dx < -3.06 && p.z - dz < -0.21 && p.z + dz > -2.9) return "Blocked by the shelf";
    if (p.x + dx > 0.95 && p.z + dz > 1.12) return "Leave space beside the bed";
    if (Math.abs(p.x) < dx + 1.3 && p.z - dz < -2.6) return "Keep the doorway clear";
    if (p.z - dz < -2.25) return "Leave space for the seats";
    if (p.x + dx > 2.43 && p.z - dz < 0.34 && p.z + dz > -2.44) return "Blocked by the fireplace";
    if (Math.abs(p.x) < dx + 0.55) return "Keep a path to the window";
    return "";
  };
  BL.roomPlacement = { home, present, place, position, same, obstruction };
})();
