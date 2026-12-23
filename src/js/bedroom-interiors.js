// Personal bedroom props share the preset's coordinate frame. The preview is
// local only. A missing multiplayer connection must never turn into permission.
(() => {
  "use strict";
  const BL = window.BL, { box, merge, noShadow } = BL.models;
  const params = new URLSearchParams(location.search);
  const preview = params.has("debug") && params.get("net") === "0" && params.get("interiors") === "1" &&
    (location.protocol === "file:" || location.hostname === "localhost" || location.hostname === "127.0.0.1");
  const fixture = () => {
    const key = "HQ-12";
    return { keys: [key], rooms: [{ key, owner: "sample", layout: { format: 1, room: key,
      palette: "lagoon", welcome: "The reading room", furniture: "writing-desk", art: "orchard",
      rug: "diamond", shelf: ["plant", "books", "apple"], lighting: "amber" } }] };
  };

  const create = (room, group, layout, palette, panel) => {
    const [dark, wood, cloth, trim] = palette, items = [];
    const c = Math.cos(group.rotation.y), s = Math.sin(group.rotation.y);
    const at = (x, z) => ({ x: room.x + x * c + z * s, z: room.z - x * s + z * c });
    const node = (geometry, x, y, z) => {
      const part = BL.scene.createNode({ geometry, position: { x, y, z }, sightHidden: true });
      BL.scene.addChild(group, part);
      return part;
    };
    const slab = (x, y, z, w, h, d, color) => box({ w, h, d, color, offset: { x, y, z }, emissive: .14 });
    const register = (x, y, z, name, start, stop, pose) => {
      const item = { ...at(x, z), y: room.floor + y, on: false, t: 0, pose };
      const action = verb => ({ kind: "bedroom", label: verb.toUpperCase(), hint: verb + " " + name, item });
      item.start = action(start);
      item.stop = stop && action(stop);
      items.push(item);
      return item;
    };
    const side = room.width / 2 - .25, desk = -side + .38;
    if (layout.furniture !== "none") {
      for (const end of [-1, 1]) {
        if (end < 0 && layout.furniture === "writing-desk") continue;
        const z = 1.5 + end * .73;
        const drawer = noShadow(merge(
          slab(0, -.09, 0, .66, .035, .54, wood), slab(.30, 0, 0, .06, .215, .54, cloth),
          slab(-.31, 0, 0, .04, .2, .54, dark), slab(.35, 0, 0, .06, .04, .17, trim),
          slab(0, 0, -.25, .6, .2, .04, wood), slab(0, 0, .25, .6, .2, .04, wood),
          slab(.09, -.05, 0, .27, .05, .36, "#ffe7aa")));
        for (let j = 0; j < 3; j++) {
          const y = .21 + j * .23, part = node(drawer, desk, y, z);
          register(desk + .35, y, z, "drawer", "Open", "Close", k => { part.position.x = desk + .48 * k; });
        }
      }
      if (layout.furniture === "writing-desk") {
        const x = desk + 1.12, z = 1.23, parts = [
          slab(0, .41, 0, .78, .12, .79, wood), slab(0, .51, 0, .76, .10, .76, cloth),
          slab(.35, .97, 0, .1, .6, .82, wood), slab(.28, .97, 0, .05, .45, .66, cloth),
          slab(.35, 1.29, 0, .14, .07, .84, trim)
        ];
        for (const a of [-1, 1]) for (const b of [-1, 1])
          parts.push(slab(a * .32, .20, b * .32, .10, .40, .10, dark));
        node(noShadow(merge(...parts)), x, 0, z);
        const chair = register(x, .72, z, "at desk", "Sit");
        chair.seat = { kind: "bench", ...at(x, z), floor: room.floor, y: room.floor + .56,
          ry: group.rotation.y - Math.PI / 2, seatFront: .39, walkAt: at(x + .93, z), sitter: null };
      }
    }
    for (let i = 0; i < layout.shelf.length; i++) {
      if (layout.shelf[i] !== "books") continue;
      const x = -side + .22, z = -1.55 + (i - 1) * .8;
      const book = node(noShadow(merge(slab(0, 0, 0, .27, .63, .11, "#b14133"),
        slab(.14, -.205, 0, .015, .035, .09, trim))), x, 1.555, z);
      const pages = node(panel(1.16, .76, 580, 380, g => {
        g.fillStyle = "#a23b29"; g.fillRect(0, 0, 580, 380);
        g.fillStyle = "#ffefc7";
        for (const left of [14, 294]) g.fillRect(left, 14, 272, 352);
        g.fillStyle = dark; g.font = "bold 33px serif";
        g.fillText("The ledger", 40, 75); g.fillText("Block one", 317, 75);
        g.font = "26px serif";
        g.fillText("Each block points", 40, 138); g.fillText("to the previous", 40, 178);
        g.fillText("block by its hash.", 40, 218);
        g.fillText("The first block", 317, 138); g.fillText("has no parent.", 317, 178);
        g.fillText("We call it genesis.", 317, 218);
      }), x + .65, 1.47, z);
      pages.rotation.y = Math.PI / 2;
      pages.visible = false;
      register(x, 1.55, z, "book", "Inspect", "Return", k => {
        book.position.x = x + .48 * k;
        pages.visible = k > .75;
        book.visible = !pages.visible;
      });
    }

    // Score against the viewing ray from the player's eye, including pitch
    // so stacked drawers can be targeted independently from one spot.
    const nearby = (x, feet, z, reach, camera) => {
      if (!group.visible || Math.abs(feet - room.floor) > .35) return null;
      const p = camera.position, t = camera.target;
      const fx = t.x - p.x, fy = t.y - p.y, fz = t.z - p.z;
      const length = Math.hypot(fx, fy, fz);
      let best = .52, choice = null;
      for (let i = 0; i < items.length; i++) {
        const item = items[i], dx = item.x - x, dy = item.y - feet - 1.45, dz = item.z - z;
        if (item.seat?.sitter || dx * dx + dz * dz > reach * reach) continue;
        const score = (dx * fx + dy * fy + dz * fz) / (length * Math.hypot(dx, dy, dz));
        if (score > best) { choice = item; best = score; }
      }
      return choice && (choice.on ? choice.stop : choice.start);
    };
    const step = dt => {
      for (let i = 0; i < items.length; i++) {
        const item = items[i], goal = item.on ? 1 : 0;
        if (item.t === goal) continue;
        item.t = BL.math.clamp(item.t + (goal ? 4 : -4) * dt, 0, 1);
        item.pose(item.t * item.t * (3 - 2 * item.t));
      }
    };
    return { nearby, step };
  };
  const use = (action, crew) => {
    const item = action.item;
    if (item.seat) crew.sitPlayer(item.seat);
    else item.on = !item.on;
  };
  BL.bedroomInteriors = { preview, fixture, create, use };
})();
