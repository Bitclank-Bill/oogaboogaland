// Stable target IDs across layouts. Drawers 0–5, cabinet 6–7, covers 8–9,
// fire 10–12, books 13–15, seats 16–19 and the two mattresses 20–21.
(() => {
  "use strict";
  const BL = window.BL, { box, merge, noShadow } = BL.models;
  const params = new URLSearchParams(location.search);
  const preview = params.has("debug") && params.get("net") === "0" && params.get("interiors") === "1" &&
    (location.protocol === "file:" || location.hostname === "localhost" || location.hostname === "127.0.0.1");
  const fixture = () => {
    const key = "HQ-12";
    // With the full local cast a second roster body can come home to
    // sleep. The solo fixture leaves both positions free.
    const other = BL.contributors.activeRoster.find(entry => entry.name.toLowerCase() !== params.get("character")?.toLowerCase());
    const owner = other ? BL.characters.ownerOf(other.name) : "sample";
    const layout = { format: 1, room: key,
      palette: "lagoon", welcome: "The reading room", furniture: "writing-desk", art: "orchard",
      rug: "diamond", shelf: ["plant", "books", "apple"], lighting: "amber" };
    if (params.get("bedrooms") === "1" && BL.bedroomArchitecture)
      layout.architecture = { window: { material: "stained", cover: "curtains" } };
    return { keys: [key], rooms: [{ key, owner, layout }] };
  };

  const create = (room, group, row, palette, panel, camera, size) => {
    const layout = row.layout;
    const [dark, wood, cloth, trim] = palette, items = [];
    const c = Math.cos(group.rotation.y), s = Math.sin(group.rotation.y);
    const at = (x, z) => ({ x: room.x + x * c + z * s, z: room.z - x * s + z * c });
    // Stage 5 owns the worktop. Its local placement moves the chair,
    // handles and exit with it, without moving the wall shelves.
    const side = room.width / 2 - .25;
    let desk = row.placements?.worktop || layout.placements?.worktop || { x: -side + .38, z: 1.5, yaw: 0 };
    let yaw = desk.yaw * Math.PI / 180, dc = Math.cos(yaw), ds = Math.sin(yaw);
    const deskParts = [];
    const deskAt = (x, z) => at(desk.x + dc * x + ds * z, desk.z - ds * x + dc * z);
    const node = (geometry, x, y, z) => {
      const part = BL.scene.createNode({ geometry, position: { x, y, z }, sightHidden: true });
      BL.scene.addChild(group, part);
      return part;
    };
    const slab = (x, y, z, w, h, d, color) => box({ w, h, d, color, offset: { x, y, z }, emissive: .14 });
    const register = (index, x, y, z, name, start, stop, pose, place = at) => {
      const item = { index, ...place(x, z), y: room.floor + y, on: false, t: 0, pose };
      const action = verb => ({ kind: "bedroom", label: verb.toUpperCase(), hint: verb + " " + name, use: crew => use(item, crew) });
      item.start = action(start);
      item.stop = stop && action(stop);
      if (place === deskAt) item.handle = { x, z };
      items.push(item);
      return item;
    };
    const deskPart = (geometry, x, y, z) => {
      const part = node(geometry, desk.x + dc * x + ds * z, y, desk.z - ds * x + dc * z);
      deskParts.push({ part, x, z });
      part.rotation.y = yaw;
      return part;
    };
    if (layout.furniture !== "none") {
      for (const end of [-1, 1]) {
        if (end < 0 && layout.furniture === "writing-desk") continue;
        const z = end * .73;
        const drawer = noShadow(merge(
          slab(0, -.09, 0, .66, .035, .54, wood), slab(.30, 0, 0, .06, .215, .54, cloth),
          slab(-.31, 0, 0, .04, .2, .54, dark), slab(.35, 0, 0, .06, .04, .17, trim),
          slab(0, 0, -.25, .6, .2, .04, wood), slab(0, 0, .25, .6, .2, .04, wood),
          slab(.09, -.05, 0, .27, .05, .36, "#ffe7aa")));
        for (let j = 0; j < 3; j++) {
          const y = .21 + j * .23, part = deskPart(drawer, 0, y, z);
          register((end < 0 ? 0 : 3) + j, .35, y, z, "drawer", "Open", "Close", k => {
            part.position.x = desk.x + ds * z + dc * .48 * k;
            part.position.z = desk.z + dc * z - ds * .48 * k;
          }, deskAt);
        }
      }
      if (layout.furniture === "writing-desk") {
        const x = 1.12, z = -.27, parts = [
          slab(0, .41, 0, .78, .12, .79, wood), slab(0, .51, 0, .76, .10, .76, cloth),
          slab(.35, .97, 0, .1, .6, .82, wood), slab(.28, .97, 0, .05, .45, .66, cloth),
          slab(.35, 1.29, 0, .14, .07, .84, trim)
        ];
        for (const a of [-1, 1]) for (const b of [-1, 1])
          parts.push(slab(a * .32, .20, b * .32, .10, .40, .10, dark));
        deskPart(noShadow(merge(...parts)), x, 0, z);
        const chair = register(16, x, .72, z, "at desk", "Sit", null, null, deskAt);
        chair.seat = { kind: "bench", ...deskAt(x, z), floor: room.floor, y: room.floor + .56,
          ry: group.rotation.y + yaw - Math.PI / 2, seatFront: .39, walkAt: deskAt(x + .93, z), sitter: null };
      }
    }
    for (let i = 0; i < layout.shelf.length; i++) {
      if (layout.shelf[i] !== "books") continue;
      const x = -side + .22, z = -1.55 + (i - 1) * .8;
      const book = node(noShadow(merge(slab(0, 0, 0, .27, .63, .11, "#b14133"),
        slab(.14, -.205, 0, .015, .035, .09, trim))), x, 1.555, z);
      // A single page stays legible on a narrow screen. Keep the
      // centre clear of the first-person reticle.
      const pages = node(panel(.8, .96, 400, 480, g => {
        g.fillStyle = "#a23b29"; g.fillRect(0, 0, 400, 480);
        g.fillStyle = "#ffefc7"; g.fillRect(14, 12, 372, 456);
        g.fillStyle = dark; g.font = "bold 42px serif";
        g.fillText("The ledger", 40, 63);
        g.font = "32px serif";
        g.fillText("Each new block", 40, 109); g.fillText("holds the previous", 40, 145);
        g.fillText("block’s hash.", 40, 181);
        g.fillText("The first block has", 40, 309); g.fillText("no parent. We call it", 40, 347);
        g.fillText("the genesis block.", 40, 385);
      }), x + .65, 1.55, z);
      pages.rotation.y = Math.PI / 2;
      pages.visible = false;
      const volume = register(13 + i, x, 1.55, z, "book", "Inspect", "Return", k => {
        book.position.x = x + .48 * k;
        pages.visible = k > .75;
        book.visible = !pages.visible;
      });
      volume.book = book;
      volume.pages = pages;
      volume.centre = at(pages.position.x, z);
    }

    // A book goes back when the reader leaves the shelf. Release only
    // this view's holds, even if another camera owner also hid the gear.
    let reading = null, reader = null;
    const gear = on => {
      const parts = reader.parts;
      if (parts.club) BL.scene.hideFromCamera(parts.club, reading, on);
      if (parts.gun) BL.scene.hideFromCamera(parts.gun, reading, on);
      if (parts.gunFlash) BL.scene.hideFromCamera(parts.gunFlash, reading, on);
    };
    const putBack = () => {
      gear(false);
      reading.on = false;
      reading = reader = null;
    };
    const fitPage = () => {
      const eye = camera.position, point = reading.centre;
      const span = 2 * Math.tan(camera.fov / 2) * Math.hypot(eye.x - point.x, eye.z - point.z);
      const scale = Math.min(1, span * .69, span * size.width / Math.max(1, size.height) * .92);
      reading.pages.scale.x = reading.pages.scale.y = scale;
    };

    // Keep the central path from the entrance to the ladder clear. Both
    // cushions are separate seats, with their own exits in front of them.
    const sofa = [
      slab(0, .26, 0, 2.04, .37, .96, dark), slab(0, .77, -.41, 2.14, 1.16, .17, wood)
    ];
    for (const sign of [-1, 1]) {
      sofa.push(slab(sign * .49, .47, .07, .95, .18, .83, cloth),
        slab(sign * .49, .96, -.25, .95, .76, .23, cloth),
        slab(sign * .49, 1.19, -.13, .95, .048, .04, trim),
        slab(sign * 1.02, .54, 0, .15, .7, 1, wood));
      const x = -2.42 + sign * .49;
      const cushion = register(sign < 0 ? 17 : 18, x, .75, -3.68, "on sofa", "Sit");
      cushion.seat = { kind: "bench", ...at(x, -3.68), floor: room.floor, y: room.floor + .56,
        ry: group.rotation.y, seatFront: .39, walkAt: at(x, -2.72), sitter: null };
    }
    node(noShadow(merge(...sofa)), -2.42, 0, -3.75);

    const rails = [slab(0, .43, 0, .93, .12, .84, wood), slab(0, .53, 0, .92, .1, .82, cloth),
      slab(0, 1.32, -.39, 1.06, .12, .16, wood)];
    for (let j = -2; j <= 2; j++) rails.push(slab(j * .19, .92, -.39, .09, .84, .1, wood));
    for (const sign of [-1, 1]) {
      rails.push(slab(sign * .46, .76, 0, .1, .1, .94, trim));
      for (const end of [-1, 1]) rails.push(slab(sign * .43, .43, end * .29, .09, .71, .1, wood));
      for (let j = -3; j <= 3; j++) rails.push(slab(sign * .43, .061 + .014 * j * j, j * .17, .11, .12, .18, wood));
    }
    const rocker = node(noShadow(merge(...rails)), 1.89, 0, -3.57);
    rocker.rotation.y = .36;
    const rock = register(19, 1.89, .78, -3.57, "in rocking chair", "Sit");
    rock.seat = { kind: "bench", ...at(1.89, -3.57), floor: room.floor, y: room.floor + .58,
      ry: group.rotation.y + rocker.rotation.y, seatFront: .42, walkAt: at(2.18, -2.59), sitter: null };
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let phase = 0;
    const sway = dt => {
      if ((rock.seat.sitter || session?.taken[19]) && !reduced.matches) {
        phase += dt * 2.55;
        if (phase >= Math.PI * 2) { phase -= Math.PI * 2; fire.cue(rock); }
      } else phase = 0;
      rocker.rotation.x = rock.seat.recline = .068 * Math.sin(phase);
    };

    // The lower cabinet doors swing about their outer stiles.
    const front = -side + .48;
    node(noShadow(merge(slab(0, .43, 0, .08, .85, 1.78, dark),
      slab(.2, .07, 0, .45, .12, 1.78, wood), slab(.2, .42, 0, .45, .06, 1.78, wood),
      slab(.2, .54, 0, .28, .18, .48, trim))), -side, 0, -1.55);
    for (const sign of [-1, 1]) {
      const door = node(noShadow(merge(slab(0, 0, -.43 * sign, .08, .66, .85, wood),
        slab(.05, 0, -.43 * sign, .04, .52, .70, cloth), slab(.09, 0, -.71 * sign, .08, .07, .08, trim))),
        front, .46, -1.55 + .87 * sign);
      register(sign < 0 ? 6 : 7, front, .46, -1.55 + .37 * sign, "cabinet", "Open", "Close", k => {
        door.rotation.y = -sign * k * 1.55;
      });
    }

    // An architectural window owns its own fabric or shutters. The
    // standalone preset illustrates both mechanisms without that module.
    const back = room.depth / 2 - .47, windowDesign = layout.architecture?.window;
    let architecture = null, cover = null;
    if (windowDesign) {
      if (windowDesign.cover && windowDesign.material !== "wall") {
        const blind = windowDesign.cover === "blinds";
        cover = register(blind ? 9 : 8, blind ? .65 : -1.52, blind ? 2.16 : 1.75, back,
          windowDesign.cover, "Close", "Open", k => architecture?.cover(k));
      }
    } else {
      const halves = [], slats = [];
      const pleats = [];
      for (let j = 0; j < 12; j++) pleats.push(slab((j - 5.5) / 12, 0, (j % 2) * .04,
        .085, 2.17, .08, j % 2 ? cloth : dark));
      const fabric = noShadow(merge(...pleats));
      const slat = noShadow(slab(0, 0, 0, 3.47, .135, .06, wood));
      for (const sign of [-1, 1]) halves.push(node(fabric, 1.68 * sign, 1.94, back));
      for (let i = 0; i < 16; i++) slats.push(node(slat, 0, 2.94, back + .14));
      const drape = k => {
        const width = .24 + 1.57 * k;
        for (let i = 0; i < halves.length; i++) {
          halves[i].scale.x = width;
          halves[i].position.x = (i ? 1 : -1) * (1.81 - width / 2);
        }
      };
      const blind = k => {
        for (let i = 0; i < slats.length; i++) {
          slats[i].position.y = 2.94 - i * .127 * k;
          slats[i].visible = k > 0;
        }
      };
      drape(0); blind(0);
      register(8, -1.52, 1.75, back, "curtains", "Close", "Open", drape);
      register(9, .65, 2.16, back, "blinds", "Close", "Open", blind);
    }

    const fire = BL.bedroomFire.create(room, camera, side, node, slab, register);
    const holds = (x, feet, z) => {
      const dx = x - room.x, dz = z - room.z;
      return feet >= room.floor - .5 && feet < room.ceiling &&
        Math.abs(c * dx - s * dz) <= room.width / 2 && Math.abs(s * dx + c * dz) <= room.depth / 2;
    };
    const inside = (p, feet) => holds(p.x, feet, p.z);
    // Canvas otherwise shades the entire island behind the stone before
    // painting the wall over it. Keep the room shell and both sight lines
    // even when the door or curtain is currently drawn.
    const half = room.width / 2, depth = room.depth / 2;
    const mouth = Math.hypot(room.entrance.x - room.x, room.entrance.z - room.z);
    const opening = room.corridorWidth / 2 + .5;
    let ex, ey, ez;
    const through = (x, y, distance, r, h, q, span, width, bottom, top) => {
      if (distance + q < span) return false;
      // Project the centre onto the opening without dividing by distance.
      // Expand each edge by the box's reach across and along the ray.
      const u = ex * distance + (x - ex) * span;
      if (Math.abs(u) > width * distance + r * span + q * (Math.abs(ex) + width)) return false;
      const v = ey * distance + (y - ey) * span;
      return v >= bottom * distance - h * span - q * Math.abs(ey - bottom) &&
        v <= top * distance + h * span + q * Math.abs(ey - top);
    };
    const cull = (w, b) => {
      const lo = b.min, hi = b.max;
      const a = (lo[0] + hi[0]) / 2, d = (lo[1] + hi[1]) / 2, e = (lo[2] + hi[2]) / 2;
      const dx = w[0] * a + w[4] * d + w[8] * e + w[12] - room.x;
      const dz = w[2] * a + w[6] * d + w[10] * e + w[14] - room.z;
      const x = dx * c - dz * s, z = dx * s + dz * c;
      const y = w[1] * a + w[5] * d + w[9] * e + w[13] - room.floor;
      const i = hi[0] - a, j = hi[1] - d, k = hi[2] - e;
      const h = Math.abs(w[1]) * i + Math.abs(w[5]) * j + Math.abs(w[9]) * k;
      const r = Math.abs(c * w[0] - s * w[2]) * i + Math.abs(c * w[4] - s * w[6]) * j + Math.abs(c * w[8] - s * w[10]) * k;
      const q = Math.abs(s * w[0] + c * w[2]) * i + Math.abs(s * w[4] + c * w[6]) * j + Math.abs(s * w[8] + c * w[10]) * k;
      if (Math.abs(x) <= half + r + .5 && Math.abs(z) <= depth + q + .5 && y + h >= -.5 && y - h <= room.height + .5) return false;
      if (through(x, y, z - ez, r, h, q, depth - ez, 2.25, .5, 3.5)) return false;
      // Beyond the tunnel a visible ray must pass both ends of it.
      if (!through(x, y, ez - z, r, h, q, depth + ez, opening, -.5, room.height + .5)) return true;
      return -z - q > mouth + .5 && !through(x, y, ez - z, r, h, q, mouth + ez, opening, -.5, room.height + .5);
    };
    const canvasCullAt = eye => {
      const dx = eye.x - room.x, dz = eye.z - room.z;
      ex = dx * c - dz * s;
      ez = dx * s + dz * c;
      ey = eye.y - room.floor;
      return Math.abs(ex) < half - .5 && Math.abs(ez) < depth - .5 && ey > .25 && ey < room.height - .25 ? cull : null;
    };
    // Keep the upper sleeper's orbit inside the furnished room. Leave space
    // for the shelves, window dressing and the lens above the guard posts.
    const orbitSide = room.width / 2 - 1.1, orbitBack = room.depth / 2 - .9;
    const clampUpperOrbit = (eye, orbit) => {
      // Don't accumulate a long zoom behind a wall that would surface on wake.
      orbit.tDist = Math.min(orbit.tDist, 2 * orbitSide);
      // The pillow sits in the +x,+z corner. Slide along a diagonal on
      // the open side of the bed so neither wall can pin the eye to the head.
      const dx = eye.x - orbit.tx, dz = eye.z - orbit.tz;
      const slide = Math.max(0, ((c + s) * dx + (c - s) * dz + 2 * Math.SQRT2) / 2);
      const rx = eye.x - room.x, rz = eye.z - room.z;
      const x = BL.math.clamp(c * rx - s * rz - slide, -orbitSide, orbitSide);
      const z = BL.math.clamp(s * rx + c * rz - slide, -orbitBack, orbitBack);
      eye.x = room.x + x * c + z * s;
      eye.z = room.z - x * s + z * c;
      eye.y = BL.math.clamp(eye.y, room.floor + BL.headquartersModels.BUNK.top + .1, room.ceiling - .5);
    };
    let seatedCrew = null, sleepingCrew = null, mattress = null;
    // A snapshot restores the scene silently. Only live actions animate.
    const apply = (bits, cue, taken, restore) => {
      if (restore) fire.restore(bits);
      for (const item of items) {
        if (restore && item.fire) continue;
        if (item.index < 13 && bits !== null) {
          item.on = !!(bits & (1 << item.index));
          if (restore && item.pose) {
            item.t = item.on ? 1 : 0;
            item.pose(item.t);
          }
        }
        if (item.pages && reading !== item) item.book.visible = !taken[item.index] || taken[item.index] === BL.net.state.selfId;
        if (!restore && cue === item.index) fire.cue(item);
      }
    };
    const revoke = () => {
      if (reading) putBack();
      if (sleepingCrew?.player?.bedroll === mattress && mattress) sleepingCrew.wakePlayer();
      if (seatedCrew) for (const item of items) if (item.seat?.sitter) seatedCrew.standPlayer(item.seat.sitter);
      seatedCrew = sleepingCrew = mattress = null;
    };
    const suspend = () => {
      fire.restore(0);
      architecture?.firelight(0);
      if (cover) {
        cover.on = true;
        cover.t = 1;
        cover.pose(1);
      }
    };
    const session = preview || row.privatePreview ? null : BL.bedroomUse.create(row, apply, revoke, suspend);
    if (session) suspend();
    const deskSeat = items.find(item => item.index === 16);
    const occupied = id => id === "worktop" && (!!deskSeat?.seat.sitter || !!session?.taken[16]);
    const placeWorktop = position => {
      if (occupied("worktop")) return false;
      desk = { ...position };
      yaw = desk.yaw * Math.PI / 180;
      dc = Math.cos(yaw);
      ds = Math.sin(yaw);
      for (const { part, x, z } of deskParts) {
        part.position.x = desk.x + dc * x + ds * z;
        part.position.z = desk.z - ds * x + dc * z;
        part.rotation.y = yaw;
      }
      for (const item of items) if (item.handle) {
        const { x, z } = item.handle;
        Object.assign(item, deskAt(x, z));
        if (item.seat) Object.assign(item.seat, deskAt(x, z),
          { ry: group.rotation.y + yaw - Math.PI / 2, walkAt: deskAt(x + .93, z) });
        else item.pose(item.t * item.t * (3 - 2 * item.t));
      }
      if (deskSeat) fire.cue(deskSeat);
      return true;
    };
    const canSleep = bed => !session || session.held === (bed.bunk ? 21 : 20) || session.allowed(bed.bunk ? 21 : 20);
    const occupies = (bed, id) => session?.taken[bed.bunk ? 21 : 20] === id;
    const sleep = (bed, crew) => {
      const player = crew.player;
      if (!session) return crew.sleepPlayer(bed);
      const p = player.root.position, x = p.x, z = p.z, y = p.y;
      session.request(bed.bunk ? 21 : 20, true, () => {
        if (player !== crew.player || Math.hypot(x - p.x, y - p.y, z - p.z) > .2 || !crew.sleepPlayer(bed)) return false;
        sleepingCrew = crew;
        mattress = bed;
        return true;
      });
    };
    function use(item, crew) {
      if (!session) return operate(item, crew);
      if (reading) {
        putBack();
        session.release();
        return;
      }
      const player = crew.player;
      session.request(item.index, !item.on, () => {
        if (crew.player !== player || !player) return false;
        const p = player.root.position;
        return inside(p, p.y - player.baseY) && Math.hypot(item.x - p.x, item.z - p.z) <= 2.3 && operate(item, crew);
      });
    }
    function operate(item, crew) {
      if (reading) {
        const same = reading === item;
        putBack();
        if (same) return;
      }
      if (item.pages) {
        reading = item;
        reader = crew.player;
        gear(true);
      }
      if (item.seat) {
        if (!crew.sitPlayer(item.seat)) return;
        seatedCrew = crew;
      } else item.on = !item.on;
      if (!session) fire.cue(item);
      return true;
    }

    // Score against the viewing ray from the player's eye, including pitch
    // so stacked drawers can be targeted independently from one spot.
    const nearby = (x, feet, z, reach) => {
      if (!group.visible || !holds(x, feet, z) || Math.abs(feet - room.floor) > .35) return null;
      const p = camera.position, t = camera.target;
      const fx = t.x - p.x, fy = t.y - p.y, fz = t.z - p.z;
      const length = Math.hypot(fx, fy, fz);
      let best = .52, choice = null;
      for (let i = 0; i < items.length; i++) {
        const item = items[i], dx = item.x - x, dy = item.y - feet - 1.45, dz = item.z - z;
        if (session && (!session.allowed(item.index) || reading && item !== reading) || item.seat?.sitter || dx * dx + dz * dz > reach * reach) continue;
        const score = (dx * fx + dy * fy + dz * fz) / (length * Math.hypot(dx, dy, dz));
        if (score > best) { choice = item; best = score; }
      }
      return choice && (choice.on ? choice.stop : choice.start);
    };
    const doorSource = { x: room.entrance.x, y: room.floor + 1.4, z: room.entrance.z };
    const paneSource = { ...at(0, back), y: room.floor + 1.7 };
    const listen = { x: 0, y: 0, z: 0 };
    let door = 0, pane = 0, inner = 0, sampled = false;
    const moving = (was, slide) => was !== slide && (was === 0 || was === 1);
    const step = (dt, p, feet, site) => {
      const active = group.visible && inside(p, feet);
      const dx = p.x - room.x, dz = p.z - room.z;
      const near = feet >= room.floor - .9 && feet < room.ceiling &&
        Math.abs(c * dx - s * dz) < 5 && Math.abs(s * dx + c * dz) < 15;
      if (session) {
        session.step(dt, near, active);
        if (session.held >= 0 && !reading && !(seatedCrew?.player?.camp.seat) &&
          !(mattress && sleepingCrew?.player?.bedroll === mattress)) {
          session.release();
          seatedCrew = sleepingCrew = mattress = null;
        }
      }
      if (reading) {
        if (!active || reader.root.position !== p || (reading.x - p.x) ** 2 + (reading.z - p.z) ** 2 > 5) putBack();
        else fitPage();
      }
      const gates = site.gates;
      const heard = near && (inside(p, feet) || gates) && (!session || session.ready);
      listen.x = p.x;
      listen.y = Math.max(room.floor, p.y);
      listen.z = p.z;
      fire.step(dt, heard ? listen : null, gates);
      if (!near) { sampled = false; return; }
      if (gates) {
        if (sampled) {
          if (moving(door, gates.doorSlide)) fire.cue(doorSource);
          if (moving(pane, gates.windowSlide)) fire.cue(paneSource);
          // The frame stays at the threshold while its leaf slides into the pocket.
          const partition = site.architecture?.partition;
          if (partition && moving(inner, gates.innerSlide)) fire.cue(partition.group.position);
        }
        door = gates.doorSlide;
        pane = gates.windowSlide;
        inner = gates.innerSlide;
        sampled = true;
      }
      if (architecture !== site.architecture) {
        architecture = site.architecture;
        if (cover) cover.pose(cover.t * cover.t * (3 - 2 * cover.t));
      }
      architecture?.firelight(fire.level());
      sway(dt);
      for (let i = 0; i < items.length; i++) {
        const item = items[i], goal = item.on ? 1 : 0;
        if (!item.pose || item.t === goal) continue;
        item.t = BL.math.clamp(item.t + (goal ? 4 : -4) * dt, 0, 1);
        item.pose(item.t * item.t * (3 - 2 * item.t));
      }
    };
    const dispose = () => {
      if (session) session.dispose();
      else revoke();
      fire.dispose();
    };
    // A pick on any drawer or the chair selects the whole desk in the cutaway.
    const worktopNodes = row.privatePreview ? deskParts.map(({ part }) => part) : null;
    return { nearby, step, cue: fire.cue, occupied, placeWorktop, worktopNodes,
      bunk: true, sleep, canSleep, occupies, clampUpperOrbit, fire, inside, canvasCullAt, dispose };
  };
  BL.bedroomInteriors = { preview, fixture, create };
})();
