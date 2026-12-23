// Shared by the page and the room importer. A design selects finishes, never island dimensions or access.
(() => {
  "use strict";
  const scope = typeof window === "undefined" ? globalThis : window;
  const BL = scope.BL = scope.BL || {};
  const record = (value, keys) => value && typeof value === "object" && !Array.isArray(value)
    && Object.keys(value).every(key => keys.includes(key));
  const color = value => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
  const valid = design => {
    if (!record(design, ["window"])) return false;
    const w = design.window;
    if (w === undefined) return true;
    if (!record(w, ["material", "frame", "trim", "tint", "cover"])) return false;
    if (w.material === "wall") return Object.keys(w).length === 1;
    return ["clear", "tinted", "stained", "frosted"].includes(w.material)
      && [w.frame, w.trim, w.tint].every(value => value === undefined || color(value))
      && (w.cover === undefined || ["curtains", "blinds", "shutters"].includes(w.cover));
  };
  BL.bedroomDesign = { valid };
})();
