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
  const valid = design => {
    if (!record(design, ["window", "lights", "master"])) return false;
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
  BL.bedroomDesign = { valid, mask, permitted, MAX_LIGHTS };
})();
