// Presentation only. Centimetres in the same world frame as the avatar,
// centiradians, mount, support length, then six signed percentages for a pilot.
(() => {
  "use strict";
  const BL = globalThis.BL ||= {};
  const valid = a => {
    if (!Array.isArray(a) || a.length !== 7 && a.length !== 13) return false;
    for (let i=0;i<a.length;i++) if (!Number.isInteger(a[i]) || Math.abs(a[i]) >
        (i<3 ? 40000 : i===3 ? 315 : i===4 ? 158 : i===5 ? 4 : i===6 ? 210 : 100)) return false;
    return a[5]>=0 && a[6]>=0 && (a.length===7 || a[5]===0);
  };
  BL.broadcastWire = { valid };
})();
