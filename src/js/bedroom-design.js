// Shared by the page and the room importer. A design selects finishes, never island dimensions or access.
(() => {
  "use strict";
  const scope = typeof window === "undefined" ? globalThis : window;
  const BL = scope.BL = scope.BL || {};
  const record = (value, keys) => value && typeof value === "object" && !Array.isArray(value)
    && Object.keys(value).every(key => keys.includes(key));
  const color = value => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
  // The nearest bedroom may spend three lamp slots, one sky slot and one spill slot,
  // even on the six-light fallback. Anchor names stay valid through a move or swap.
  const MAX_LIGHTS = 3;
  const switches = ["window", "side", "entry", "near"];
  // Physical anchors in the standard room frame. The Worker checks the same
  // rocker the player can reach, including after moving to another floor.
  const anchors = (width, depth) => {
    const side = -width / 2 + 0.44;
    return {
      // Leave the monitor and the shelf clear. The near rocker fits in
      // the wall gap between the shelf and the default writing desk.
      window: [-2.95, depth / 2 - 0.46, Math.PI], side: [side, 2.48, Math.PI / 2],
      entry: [side, -3.26, Math.PI / 2], near: [side, 0, Math.PI / 2],
      centre: [0, 0, 0], front: [0, -2.55, 0], rear: [0, 2.55, 0]
    };
  };
  const door = d => record(d, ["material", "color", "trim", "pattern", "studs"])
    && ["timber", "stone", "bronze"].includes(d.material)
    && (d.color === undefined || color(d.color)) && (d.trim === undefined || color(d.trim))
    && (d.pattern === undefined || ["plain", "bands", "steps"].includes(d.pattern))
    && (d.studs === undefined || typeof d.studs === "boolean");
  const valid = design => {
    if (!record(design, ["window", "lights", "master", "door", "partition"])) return false;
    if (design.door !== undefined && !door(design.door)) return false;
    if (design.partition !== undefined) {
      const p = design.partition;
      if (!record(p, ["material", "door", "airlock"]) || !["timber", "stone", "bronze"].includes(p.material)
        || p.door !== undefined && !door(p.door)
        || p.airlock !== undefined && (typeof p.airlock !== "boolean" || !p.door)) return false;
    }
    if (design.lights !== undefined) {
      if (!Array.isArray(design.lights) || !design.lights.length || design.lights.length > MAX_LIGHTS
        || !switches.includes(design.master)) return false;
      const used = new Set([design.master]), places = new Set();
      for (const l of design.lights) {
        if (!record(l, ["kind", "at", "switch", "color", "brightness"])
          || !["ceiling", "wall", "lamp", "strip"].includes(l.kind)
          || !switches.includes(l.switch) || used.has(l.switch) || places.has(l.at)
          || !(l.kind === "ceiling" ? ["centre", "front", "rear"] : ["window", "side", "entry"]).includes(l.at)
          || !color(l.color) || !Number.isFinite(l.brightness) || l.brightness <= 0 || l.brightness > 1) return false;
        used.add(l.switch);
        places.add(l.at);
      }
    } else if (design.master !== undefined) return false;
    const w = design.window;
    if (w === undefined) return true;
    if (!record(w, ["material", "frame", "trim", "tint", "cover"])) return false;
    if (w.material === "wall") return Object.keys(w).length === 1;
    return ["clear", "tinted", "stained", "frosted"].includes(w.material)
      && [w.frame, w.trim, w.tint].every(value => value === undefined || color(value))
      && (w.cover === undefined || ["curtains", "blinds", "shutters"].includes(w.cover));
  };
  // Bit zero supplies power. Following bits store mechanical positions even with power cut.
  const mask = count => (2 << count) - 1;
  const permitted = (index, count, owner, guest) => Number.isInteger(index) && index >= 0 && index <= count
    && (owner || index > 0 && guest);
  // Short B1 corridors end almost at the outer door. Reserve standing room
  // between the two thresholds even there, using the island's panel inset.
  const partitionDepth = room => Math.min(room.depth / 2 - 0.48,
    room.radius - Math.hypot(room.entrance.x, room.entrance.z) - 0.37 - 2.8);
  // Constraints on the controller's already authorized requests. Never decide admission or motion here.
  // OUTER leads to the hall. A retreat from the vestibule wins over an arriving player.
  // A blocked threshold must remain clear, even if someone is also in the other threshold.
  const OUTER = 1, INNER = 2;
  const targets = (paired, heldOpen, requested, movingOrOpen, occupied, retreat) => {
    if (heldOpen) return OUTER | INNER;
    if (!paired) return requested | occupied;
    if (retreat) requested = OUTER;
    // The sensor reaches a little beyond a closed panel. Someone waiting
    // there must not start it while the opposite panel is still closing.
    // Keep an occupied moving panel clear, including on release from held open.
    if (occupied & movingOrOpen) return occupied & movingOrOpen;
    if (occupied) requested = occupied;
    if (requested === (OUTER | INNER)) requested = movingOrOpen === INNER ? INNER : OUTER;
    return movingOrOpen & ~requested ? 0 : requested;
  };
  BL.bedroomDesign = { valid, anchors, mask, permitted, partitionDepth, MAX_LIGHTS, OUTER, INNER, targets };
})();
