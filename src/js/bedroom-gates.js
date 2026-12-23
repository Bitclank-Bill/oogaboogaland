// Sliding entrances for the current claim. Local and displayed remote bodies
// can trigger the same unlocked panel. A moving panel never grants admission.
(() => {
  "use strict";
  const BL = window.BL;
  const { createNode, addChild, removeChild } = BL.scene;
  const { box, merge, noShadow, cached } = BL.models;
  const mount = { x: 0, y: 1.85, z: -0.085, radius: 0.43, halfDepth: 0.19, relief: 0.17 };
  const glass = cached(() => {
    const pane = noShadow(box({ w: 1, h: 1, d: 0.035, color: "#89d7ed", emissive: 0.36 }));
    pane.glassOpacity = 0.14;
    pane.glassGrazing = 0.58;
    return pane;
  });
  const frame = cached(() => {
    const parts = [];
    for (const side of [-1, 1]) {
      parts.push(box({ w: 1, h: 0.035, d: 0.11, offset: { y: side * 0.485 }, color: "#603924" }),
        box({ w: 0.032, h: 1, d: 0.09, offset: { x: side * 0.485 }, color: "#91532a" }),
        box({ w: 0.044, h: 0.19, d: 0.13, offset: { x: side * 0.477 }, color: "#db9942", emissive: 0.25 }));
    }
    return noShadow(merge(...parts));
  });
  const windowBlock = cached(() => box({ w: 1, h: 1, d: 0.14, color: "#89d7ed" }));
  const slidingWindow = (root, solids, bay) => {
    const { x, y, z, angle, width, height } = bay;
    const position = { x, y, z }, rotation = { x: 0, y: -angle, z: 0 };
    const group = createNode({ position, rotation });
    const block = createNode({ position, rotation, scale: { x: width, y: height, z: 1 }, geometry: windowBlock() });
    for (const side of [-1, 1]) {
      const leaf = createNode({ position: { x: side * width / 4, y: 0, z: 0 }, scale: { x: width / 2, y: height, z: 1 },
        geometry: frame(), sightHidden: true });
      addChild(leaf, createNode({ geometry: glass(), sightHidden: true }));
      addChild(group, leaf);
    }
    addChild(root, group);
    solids.add(block);
    let progress = 0;
    return {
      get open() { return progress > 0; },
      move(dt, open) {
        const next = BL.math.clamp(progress + dt * (open ? 2.7 : -1.9), 0, 1);
        if (next === progress) return;
        progress = next;
        const offset = width * (0.25 + 0.5 * progress * progress * (3 - 2 * progress));
        group.children[0].position.x = -offset;
        group.children[1].position.x = offset;
        group.visible = progress < 1;
        block.visible = progress < 0.95;
      },
      dispose() { solids.remove(block); removeChild(root, group); }
    };
  };
  const create = (root, hq, site) => {
    const { room } = site, solids = hq.solids.props;
    const door = BL.hq21Door(root, room, solids, true);
    const bay = !site.interior && hq.windows.find(w => w.kind === "room" && w.basement === room.basement && w.roomIndex === room.index);
    const pane = bay ? slidingWindow(root, solids, bay) : null;
    const s = Math.sin(room.angle), c = Math.cos(room.angle);
    const doorAt = room.radius - door.z, windowAt = bay && Math.hypot(bay.x, bay.z);
    let stone = null;
    const near = (p, feet, at, width, open) => {
      if (feet < room.floor - 0.5 || feet >= room.ceiling) return false;
      return Math.abs(p.x * s - p.z * c - at) < (open ? 3.25 : 2.46)
        && Math.abs(p.x * c + p.z * s) < width + (open ? 0.85 : 0.3);
    };
    const passage = (gate, at, width, p, feet, eye, actors) => {
      if (near(p, feet, at, width, gate.open)) return true;
      if (gate.open && near(eye, eye.y, at, width, true)) return true;
      if (actors) for (let i = 0; i < actors.length; i++) {
        const a = actors[i];
        if (near(a, a.y, at, width, gate.open)) return true;
      }
      return false;
    };
    return {
      step(dt, p, feet, eye, actors) {
        const d2 = (eye.x - room.entrance.x) ** 2 + (eye.y - room.floor - 2) ** 2 + (eye.z - room.entrance.z) ** 2;
        if (!stone && d2 < 18 * 18) {
          const pattern = BL.lifehash.make("obl/stone/v1/character:github:" + site.owner.toLowerCase());
          stone = BL.headquartersModels.roomStone(door.panel, pattern, mount);
        } else if (stone && d2 > 24 * 24) {
          removeChild(door.panel, stone);
          stone = null;
        }
        door.move(dt, passage(door, doorAt, room.corridorWidth / 2, p, feet, eye, actors));
        if (pane) pane.move(dt, passage(pane, windowAt, bay.width / 2, p, feet, eye, actors));
      },
      dispose() { door.dispose(); pane?.dispose(); }
    };
  };
  BL.bedroomGates = { create };
})();
