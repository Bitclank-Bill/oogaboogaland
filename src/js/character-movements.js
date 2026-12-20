// Visual loops shared by the repository reader and the game. Each key is
// [right shoulder, right elbow, left shoulder, left elbow] in degrees from
// the normal pose. Legs, tools, timing of steps and root motion stay in OBL.
(() => {
  "use strict";
  const scope = typeof window === "undefined" ? globalThis : window;
  const BL = scope.BL = scope.BL || {};
  const clips = ["idle", "walk", "run"];
  const valid = data => {
    if (!data || data.format !== 1 || !Number.isFinite(data.idleSeconds) || data.idleSeconds < 3 || data.idleSeconds > 12
      || Object.keys(data).length !== 5) return false;
    for (const name of clips) {
      const keys = data[name];
      if (!Array.isArray(keys) || keys.length < 4 || keys.length > 12) return false;
      let prior = keys[keys.length - 1];
      for (const key of keys) {
        if (!Array.isArray(key) || key.length !== 4 || !Array.isArray(prior)) return false;
        for (let i = 0; i < 4; i++) {
          const angle = key[i];
          if (!Number.isInteger(angle) || !Number.isInteger(prior[i]) || (i % 2 ? angle < 0 || angle > 16 : Math.abs(angle) > 10)
            || Math.abs(angle - prior[i]) * keys.length > 64) return false;
        }
        prior = key;
      }
    }
    return true;
  };
  // Smoothly close the loop without overshooting the authored keys.
  const sample = (keys, cycle, channel) => {
    const time = (cycle - Math.floor(cycle)) * keys.length;
    const i = Math.floor(time) % keys.length, t = time - Math.floor(time);
    const a = keys[i][channel], b = keys[(i + 1) % keys.length][channel];
    return (a + (b - a) * t * t * (3 - 2 * t)) * (Math.PI / 180);
  };
  BL.characterMovements = Object.freeze({ valid, sample });
})();
