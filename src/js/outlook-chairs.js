// The island room and solo play use the same outlook floor bounds and tow geometry.
// Angles of bays run clockwise from north. A chair's local front is +Z.
(() => {
  "use strict";
  const BL = globalThis.BL = globalThis.BL || {};
  const homes = [];
  const pair = (floor, angle, inner, outer, halfAngle, side, offset) => {
    const radius = outer - 2.35, center = angle * Math.PI / 180;
    for (const along of [offset, offset + 2.35]) {
      const a = center + side * along / radius;
      const x = radius * Math.sin(a), z = -radius * Math.cos(a);
      homes.push({ x, z, ry: Math.atan2(x, z), floor, center, inner, outer, half: halfAngle * Math.PI / 180 });
    }
  };
  // The lower HQ bays narrow at radius 33 where the ramps turn.
  pair(-7, 0, 26, 39, 16.875, -1, 5);
  for (const side of [-1, 1]) pair(-12.5, side * 139.5, 33, 37.5, 13.5, -side, 3.4);
  for (const side of [-1, 1]) pair(-23.5, side * 128.5, 16, 24.5, 25.5, -side, 4.6);

  const create = () => homes.map(({ x, z, ry }, i) => ({ i, x, z, ry, owner: 0, mode: "", grip: 0, length: 0 }));
  const take = (s, owner, mode, x, y, z, all) => {
    const d = Math.hypot(x - s.x, z - s.z);
    if (s.owner || Math.abs(y - homes[s.i].floor) > 0.15 || d > 1.55) return false;
    if (mode === "drag") {
      // Present the nearer armrest and keep that side facing the puller through turns.
      // From an end, either side can work if the first turn would block the exit.
      const bearing = Math.atan2(x - s.x, z - s.z) - s.ry;
      const side = Math.sin(bearing);
      s.grip = (Math.abs(side) < 0.1 ? Math.cos(bearing) : side) < 0 ? -Math.PI / 2 : Math.PI / 2;
      s.length = Math.max(1.24, d);
      if (!tow(s, all, x, y, z)) {
        s.grip = -s.grip;
        if (Math.abs(side) > 0.4 || !tow(s, all, x, y, z)) {
          s.grip = s.length = 0;
          return false;
        }
      }
    }
    s.owner = owner;
    s.mode = mode;
    return true;
  };
  const release = s => { s.owner = 0; s.mode = ""; s.grip = s.length = 0; };
  // Leave enough space for the back corners, the sitter and the 1.1 m stand-up point.
  const clear = (home, x, z, margin) => {
    const r = Math.hypot(x, z);
    return r >= home.inner + margin && r <= home.outer - margin &&
      Math.abs(Math.atan2(x, -z) - home.center) + Math.asin(margin / r) <= home.half;
  };
  const tow = (s, all, x, y, z, out = s) => {
    const home = homes[s.i], dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz);
    if (Math.abs(y - home.floor) > 0.22 || d > s.length + 1.25 || d < 0.55) return false;
    const angle = Math.atan2(dx, dz), ry = angle - s.grip;
    const nx = x - dx * s.length / d, nz = z - dz * s.length / d;
    const ex = nx + 1.1 * Math.sin(ry), ez = nz + 1.1 * Math.cos(ry);
    const other = all[s.i ^ 1];
    if (!clear(home, nx, nz, 1.17) || !clear(home, ex, ez, 0.54) ||
        Math.hypot(nx - other.x, nz - other.z) < 2.05 ||
        Math.hypot(ex - other.x, ez - other.z) < 1.4 ||
        Math.hypot(nx - other.x - 1.1 * Math.sin(other.ry), nz - other.z - 1.1 * Math.cos(other.ry)) < 1.4) return false;
    out.x = nx; out.z = nz; out.ry = Math.atan2(Math.sin(ry), Math.cos(ry));
    return true;
  };
  BL.outlookChairs = { homes, create, take, release, tow };
})();
