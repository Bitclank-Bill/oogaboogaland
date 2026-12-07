// The minimap: a round radar in a corner, turned with the view, over the current scene's own terrain. A visitor's
// choice, off until turned on (I, or the switch in Controls), kept in localStorage `ooga-minimap` with its zoom in
// `ooga-minimap-zoom`. It reads only what Map already reads: the scene's `navigationMap()` (its bounds, landmarks and
// `surfaceAt`/`isPath` samplers), the driven actor's place and Guide me's waypoint (`BL.destinationMap`), and the room's
// other players (`net.remotes`). Scenes with no map (interiors, games) show none. The terrain is surveyed once a map, a
// few rows a frame inside `BAKE_MS`, and a scan line sweeps down the radar as it fills in. Drawing allocates nothing.
(() => {
  "use strict";
  const BL = window.BL, TAU = Math.PI * 2;
  const KEY = "ooga-minimap", ZOOM_KEY = "ooga-minimap-zoom";
  // Metres from the middle to the rim, nearest first.
  const RANGES = [16, 28, 45, 70, 110], ZOOM_DEFAULT = 2;
  const BAKE = 256, BAKE_MS = 2.5, SWEEP_S = 3.6, RECHECK_MS = 1000, HIDE_CHECK_MS = 250, UNDER = 2.5;
  const INK = {
    deep: "#06222c", shallow: "#0f4b58", foam: "rgba(160, 240, 236, 0.9)", path: [214, 190, 132],
    rim: "#d9c28c", rimDark: "#3a2a18", tick: "rgba(243, 239, 228, 0.55)", north: "#ff9f2e", letter: "#f3efe4",
    me: "#fff3c4", meGlow: "#ffb347", player: "#5df58a", playerGlow: "rgba(93, 245, 138, 0.55)",
    poi: "rgba(14, 26, 28, 0.82)", poiInk: "#f3e3b5", way: "#ff8a1f", wayGlow: "rgba(255, 138, 31, 0.7)",
    ring: "rgba(160, 240, 236, 0.16)", scan: "rgba(160, 240, 236, 0.85)"
  };
  const COMPASS = [["N", 0, -1], ["E", 1, 0], ["S", 0, 1], ["W", -1, 0]];

  const create = ({ current, ready }) => {
    const $ = id => document.getElementById(id);
    const root = $("minimap"), canvas = $("minimap-canvas"), title = $("minimap-title"), scaleLabel = $("minimap-scale");
    const zoomIn = $("minimap-zoom-in"), zoomOut = $("minimap-zoom-out"), toggle = $("minimap-toggle");
    const g = canvas.getContext("2d");
    const icons = new Map();
    for (const [name, d] of Object.entries(BL.destinationAtlas?.ICONS || {})) icons.set(name, new Path2D(d));
    const pin = new Path2D("M12 2a7 7 0 0 1 7 7c0 5-7 13-7 13S5 14 5 9a7 7 0 0 1 7-7z");

    let on = false, zoomIndex = ZOOM_DEFAULT, range = RANGES[ZOOM_DEFAULT];
    try {
      on = localStorage.getItem(KEY) === "1";
      const saved = localStorage.getItem(ZOOM_KEY), z = saved === null ? NaN : Number(saved);
      if (Number.isInteger(z) && z >= 0 && z < RANGES.length) zoomIndex = z;
    } catch { /* The choice holds for this page without storage. */ }
    range = RANGES[zoomIndex];

    // The survey: heights a pixel, shaded into one picture two rows behind, so neighbours are known.
    const bake = document.createElement("canvas");
    bake.width = bake.height = BAKE;
    const bg = bake.getContext("2d");
    const image = bg.createImageData(BAKE, BAKE), px = image.data;
    const heights = new Float32Array(BAKE * BAKE), paths = new Uint8Array(BAKE * BAKE);
    let map = null, mapScene = null, mapKey = "", sampled = 0, shaded = 0, painted = 0;
    let minX = 0, minZ = 0, span = 1, recheckAt = 0, hideAt = 0, blocked = false;
    let size = 0, mid = 0, dpr = 1, sky = null, cone = null, sweep = null, rimGrad = null;
    let shown = false, wayText = "", wayMetres = -1;
    const at = { x: 0, y: 0, z: 0 }, way = { x: 0, y: 0, z: 0 }, out = { x: 0, y: 0, in: false };
    let cos = 1, sin = 0, scale = 1, cx = 0, cz = 0;

    const save = () => { try { localStorage.setItem(KEY, on ? "1" : "0"); localStorage.setItem(ZOOM_KEY, String(zoomIndex)); } catch { /* No persistence. */ } };
    const showToggle = () => { if (toggle) { toggle.setAttribute("aria-pressed", String(on)); toggle.textContent = on ? "Minimap: on" : "Minimap: off"; } };
    showToggle();

    const resize = () => {
      const w = canvas.clientWidth;
      if (!w) return;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      const next = Math.round(w * dpr);
      if (next === size) return;
      size = canvas.width = canvas.height = next; mid = size / 2;
      sky = g.createRadialGradient(mid, mid, 0, mid, mid, mid);
      sky.addColorStop(0, INK.shallow); sky.addColorStop(1, INK.deep);
      cone = g.createRadialGradient(mid, mid, 0, mid, mid, mid);
      cone.addColorStop(0, "rgba(255, 243, 196, 0.34)"); cone.addColorStop(1, "rgba(255, 243, 196, 0)");
      rimGrad = g.createLinearGradient(0, 0, 0, size);
      rimGrad.addColorStop(0, "#f2dca4"); rimGrad.addColorStop(0.5, INK.rim); rimGrad.addColorStop(1, "#8a6236");
      // The radar's sweep: a bright leading edge fading behind it, drawn turned by the context.
      sweep = g.createConicGradient ? g.createConicGradient(0, mid, mid) : null;
      if (sweep) {
        // The beam turns clockwise, so its trail lies at the angles just before it.
        sweep.addColorStop(0, "rgba(160, 240, 236, 0)");
        sweep.addColorStop(0.75, "rgba(160, 240, 236, 0)");
        sweep.addColorStop(0.95, "rgba(160, 240, 236, 0.16)");
        sweep.addColorStop(1, "rgba(160, 240, 236, 0.42)");
      }
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    // ---------- the survey ----------
    const hsl = (h, s, l, o) => {
      // h in degrees, s and l 0..1, into px[o..o+2].
      const c = (1 - Math.abs(2 * l - 1)) * s, hp = h / 60, x = c * (1 - Math.abs(hp % 2 - 1)), m = l - c / 2;
      let r = 0, gr = 0, b = 0;
      if (hp < 1) { r = c; gr = x; } else if (hp < 2) { r = x; gr = c; } else if (hp < 3) { gr = c; b = x; }
      else if (hp < 4) { gr = x; b = c; } else if (hp < 5) { r = x; b = c; } else { r = c; b = x; }
      px[o] = (r + m) * 255; px[o + 1] = (gr + m) * 255; px[o + 2] = (b + m) * 255; px[o + 3] = 255;
    };
    const shadeRow = y => {
      for (let x = 0; x < BAKE; x++) {
        const i = y * BAKE + x, o = i * 4, h = heights[i];
        if (!Number.isFinite(h)) {
          // Water: clear, its edge where it meets land lit as foam.
          const l = x > 0 && Number.isFinite(heights[i - 1]), r = x < BAKE - 1 && Number.isFinite(heights[i + 1]);
          const u = y > 0 && Number.isFinite(heights[i - BAKE]), d = y < BAKE - 1 && Number.isFinite(heights[i + BAKE]);
          if (l || r || u || d) { px[o] = 160; px[o + 1] = 240; px[o + 2] = 236; px[o + 3] = 230; }
          else px[o + 3] = 0;
          continue;
        }
        const hl = x > 0 && Number.isFinite(heights[i - 1]) ? heights[i - 1] : h;
        const hu = y > 0 && Number.isFinite(heights[i - BAKE]) ? heights[i - BAKE] : h;
        // Light from the north west, a pixel's slope against it.
        const slope = Math.max(-1, Math.min(1, ((hl - h) + (hu - h)) * 0.9));
        if (paths[i]) {
          const k = 1 + slope * 0.25;
          px[o] = INK.path[0] * k; px[o + 1] = INK.path[1] * k; px[o + 2] = INK.path[2] * k; px[o + 3] = 255;
          continue;
        }
        // Sand only along the shore: a pixel with water two pixels off.
        const rock = h > 11, sand = !Number.isFinite(heights[i - 2] ?? NaN) && x > 1 || !Number.isFinite(heights[i + 2] ?? NaN) && x < BAKE - 2
          || y > 1 && !Number.isFinite(heights[i - 2 * BAKE]) || y < BAKE - 2 && !Number.isFinite(heights[i + 2 * BAKE]);
        const hue = rock ? 38 : sand ? 46 : 112 - Math.min(40, h * 3);
        const sat = rock ? 0.12 : sand ? 0.42 : 0.38;
        const light = Math.max(0.14, Math.min(0.7, (rock ? 0.44 : sand ? 0.6 : 0.3 + h * 0.012) + slope * 0.16));
        hsl(hue, sat, light, o);
      }
    };
    const bakeStep = () => {
      if (!map || painted >= BAKE) return;
      const start = performance.now(), step = span / BAKE;
      while (sampled < BAKE && performance.now() - start < BAKE_MS) {
        const wz = minZ + (sampled + 0.5) * step, row = sampled * BAKE;
        for (let x = 0; x < BAKE; x++) {
          const wx = minX + (x + 0.5) * step, h = map.surfaceAt(wx, wz);
          heights[row + x] = h;
          paths[row + x] = Number.isFinite(h) && map.isPath?.(wx, wz) ? 1 : 0;
        }
        sampled++;
        // A row is shaded once the two under it are known (the shore looks two pixels off).
        while (shaded < sampled - 2) shadeRow(shaded++);
      }
      if (sampled === BAKE) while (shaded < BAKE) shadeRow(shaded++);
      if (shaded > painted) { bg.putImageData(image, 0, 0, 0, painted, BAKE, shaded - painted); painted = shaded; }
    };
    const adopt = (scene, data) => {
      map = data; mapScene = scene; sampled = shaded = painted = 0;
      const b = data.bounds;
      span = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) * 1.04;
      minX = (b.minX + b.maxX) / 2 - span / 2; minZ = (b.minZ + b.maxZ) / 2 - span / 2;
      heights.fill(NaN); paths.fill(0); px.fill(0);
      bg.clearRect(0, 0, BAKE, BAKE);
    };
    // The scene's map, asked again once a second: an interior's null hides the radar, and a scene's own outline is kept.
    const refresh = now => {
      const scene = current();
      if (now < recheckAt && scene === mapScene) return;
      recheckAt = now + RECHECK_MS;
      const data = scene?.navigationMap?.() || null;
      if (!data || !data.surfaceAt) { map = null; mapScene = scene; mapKey = ""; return; }
      const key = `${scene.id}|${data.title}|${data.bounds.minX}|${data.bounds.maxX}|${data.bounds.minZ}|${data.bounds.maxZ}`;
      if (key !== mapKey || !map) { mapKey = key; adopt(scene, data); }
      else map = data;
    };

    // ---------- drawing ----------
    // A world point onto the radar, `out.in` false past its rim (then held at the rim, for an arrow).
    const project = (x, z, rim) => {
      const dx = x - cx, dz = z - cz;
      let sx = (-cos * dx + sin * dz) * scale, sy = (-sin * dx - cos * dz) * scale;
      const r = Math.hypot(sx, sy);
      out.in = r <= rim;
      if (!out.in) { sx *= rim / r; sy *= rim / r; }
      out.x = mid + sx; out.y = mid + sy;
      return out;
    };
    const arrow = (x, y, angle, s, fill) => {
      g.save(); g.translate(x, y); g.rotate(angle);
      g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.75, s * 0.7); g.lineTo(0, s * 0.3); g.lineTo(-s * 0.75, s * 0.7); g.closePath();
      g.fillStyle = fill; g.fill(); g.restore();
    };
    const draw = now => {
      const t = now / 1000, k = size / 200, inner = mid - 4 * k;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, size, size);
      g.save();
      g.beginPath(); g.arc(mid, mid, inner, 0, TAU); g.clip();
      g.fillStyle = sky; g.fillRect(0, 0, size, size);
      // The terrain, turned so the view looks up the radar.
      const a = -cos * scale, b = -sin * scale, c = sin * scale, d = -cos * scale;
      g.setTransform(a, b, c, d, mid - (a * cx + c * cz), mid - (b * cx + d * cz));
      g.imageSmoothingEnabled = true;
      g.drawImage(bake, minX, minZ, span, span);
      if (painted < BAKE) {
        // The scan line still surveying, sweeping down the map in its own frame.
        const y = minZ + painted / BAKE * span;
        g.fillStyle = INK.scan;
        g.fillRect(minX, y - span / BAKE * 1.5, span, span / BAKE * 3);
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      // Range rings.
      g.lineWidth = 1 * k; g.strokeStyle = INK.ring;
      for (let i = 1; i <= 2; i++) { g.beginPath(); g.arc(mid, mid, inner * i / 3, 0, TAU); g.stroke(); }
      // The sweep.
      const sweepAngle = (t / SWEEP_S) % 1 * TAU;
      if (sweep) {
        g.save(); g.translate(mid, mid); g.rotate(sweepAngle); g.translate(-mid, -mid);
        g.fillStyle = sweep; g.fillRect(0, 0, size, size); g.restore();
      }
      // What the camera sees: a cone up from the middle.
      const view = current()?.camera;
      const aspect = window.innerWidth / Math.max(1, window.innerHeight);
      const half = view?.fov ? Math.min(1.4, Math.atan(Math.tan(view.fov / 2) * aspect)) : 0.7;
      g.beginPath(); g.moveTo(mid, mid); g.arc(mid, mid, inner, -Math.PI / 2 - half, -Math.PI / 2 + half); g.closePath();
      g.fillStyle = cone; g.fill();
      // Landmarks: the scene's own marks on dark discs, those past the rim left out.
      const r0 = 7 * k;
      for (let i = 0; i < map.points.length; i++) {
        const p = map.points[i];
        if (p.layer) continue;
        project(p.x, p.z, inner - r0);
        if (!out.in) continue;
        g.beginPath(); g.arc(out.x, out.y, r0, 0, TAU);
        g.fillStyle = INK.poi; g.fill();
        g.lineWidth = 1 * k; g.strokeStyle = INK.rim; g.stroke();
        const icon = icons.get(p.name) || pin, s = r0 * 1.3 / 24;
        g.save(); g.translate(out.x - 12 * s, out.y - 12 * s); g.scale(s, s);
        g.lineWidth = 2.2; g.strokeStyle = INK.poiInk; g.lineJoin = "round"; g.lineCap = "round"; g.stroke(icon); g.restore();
      }
      // Other players in the same coordinates: blips that flare as the sweep passes over them, arrows at the rim.
      const net = BL.net;
      blipMine = net?.state.self?.zone || net?.state.zone || "";
      if (net && blipMine) { blipK = k; blipRim = inner - 5 * k; blipSweep = sweepAngle; net.remotes.forEach(blip); }
      // Guide me's waypoint: a pulsing diamond and a dashed line to it, or an arrow on the rim with the metres.
      const label = BL.destinationMap.guiding?.(way) || "";
      if (label) {
        project(way.x, way.z, inner - 8 * k);
        const pulse = 0.5 + 0.5 * Math.sin(t * 5);
        g.setLineDash(DASH); g.lineDashOffset = -t * 12 * k;
        g.beginPath(); g.moveTo(mid, mid); g.lineTo(out.x, out.y);
        g.lineWidth = 2 * k; g.strokeStyle = INK.wayGlow; g.stroke(); g.setLineDash(NO_DASH);
        if (out.in) {
          g.save(); g.translate(out.x, out.y); g.rotate(Math.PI / 4);
          g.shadowColor = INK.way; g.shadowBlur = (6 + pulse * 8) * k;
          g.fillStyle = INK.way; g.fillRect(-4.5 * k, -4.5 * k, 9 * k, 9 * k); g.restore();
        } else arrow(out.x, out.y, Math.atan2(out.x - mid, mid - out.y), (6 + pulse) * k, INK.way);
        const metres = Math.round(Math.hypot(way.x - at.x, way.z - at.z));
        if (metres !== wayMetres) { wayMetres = metres; wayText = `${metres} m`; }
        g.font = FONT_SMALL(k); g.textAlign = "center"; g.textBaseline = "middle";
        g.fillStyle = INK.way; g.fillText(wayText, mid, mid + inner * 0.62);
      } else wayMetres = -1;
      // The visitor: a glowing arrow at the middle, pointing where they look.
      g.shadowColor = INK.meGlow; g.shadowBlur = 10 * k;
      arrow(mid, mid, 0, 8 * k, INK.me);
      g.shadowBlur = 0;
      g.restore();
      // The rim: a brass band with ticks every 15 degrees and the compass, turned with the view.
      g.beginPath(); g.arc(mid, mid, inner + 1.5 * k, 0, TAU);
      g.lineWidth = 5 * k; g.strokeStyle = rimGrad; g.stroke();
      g.beginPath(); g.arc(mid, mid, inner + 4.5 * k, 0, TAU);
      g.lineWidth = 1.5 * k; g.strokeStyle = INK.rimDark; g.stroke();
      const north = Math.atan2(cos, -sin);
      g.lineWidth = 1 * k; g.strokeStyle = INK.tick;
      for (let i = 0; i < 24; i++) {
        const angle = north + i * TAU / 24, long = i % 6 === 0, x = Math.cos(angle), y = Math.sin(angle);
        g.beginPath(); g.moveTo(mid + x * (inner - (long ? 7 : 4) * k), mid + y * (inner - (long ? 7 : 4) * k)); g.lineTo(mid + x * inner, mid + y * inner); g.stroke();
      }
      g.font = FONT(k); g.textAlign = "center"; g.textBaseline = "middle";
      const letterAt = inner - 13 * k;
      for (let i = 0; i < COMPASS.length; i++) {
        const p = COMPASS[i], ex = p[1], ez = p[2], sx = -ex * cos + ez * sin, sy = -(ex * sin + ez * cos);
        const x = mid + sx * letterAt, y = mid + sy * letterAt;
        if (!i) {
          g.beginPath(); g.arc(x, y, 7.5 * k, 0, TAU); g.fillStyle = "rgba(6, 22, 28, 0.75)"; g.fill();
          g.fillStyle = INK.north;
        } else g.fillStyle = INK.letter;
        g.shadowColor = "rgba(0, 0, 0, 0.8)"; g.shadowBlur = 3 * k;
        g.fillText(p[0], x, y);
        g.shadowBlur = 0;
      }
    };
    const DASH = [5, 5], NO_DASH = [];
    let blipMine = "", blipK = 1, blipRim = 0, blipSweep = 0;
    const blip = rec => {
      const Z = BL.zoneMap;
      if (!rec.body || rec.poseZone !== rec.zone) return;
      if (!(BL.voiceBlend?.sameFrame(rec.zone, blipMine) || Z.sharedFrame(rec.zone, blipMine))) return;
      const oa = Z.offsetOf(rec.zone), k = blipK;
      project(rec.x + oa.x, rec.z + oa.z, blipRim);
      if (!out.in) { arrow(out.x, out.y, Math.atan2(out.x - mid, mid - out.y), 4.5 * k, INK.player); return; }
      // How long since the sweep crossed this bearing, 0 to 1: a blip flares as the sweep passes and fades after.
      const bearing = (Math.atan2(out.y - mid, out.x - mid) + TAU) % TAU;
      const since = ((blipSweep - bearing) % TAU + TAU) % TAU / TAU, flare = Math.max(0, 1 - since * 4);
      g.beginPath(); g.arc(out.x, out.y, (4 + flare * 5) * k, 0, TAU);
      g.fillStyle = INK.playerGlow; g.globalAlpha = 0.25 + flare * 0.6; g.fill(); g.globalAlpha = 1;
      g.beginPath(); g.arc(out.x, out.y, 3 * k, 0, TAU);
      g.fillStyle = INK.player; g.fill();
    };
    const fonts = new Map(), smalls = new Map();
    const FONT = k => { let f = fonts.get(k); if (!f) { f = `700 ${Math.round(11 * k)}px sans-serif`; if (fonts.size > 8) fonts.clear(); fonts.set(k, f); } return f; };
    const FONT_SMALL = k => { let f = smalls.get(k); if (!f) { f = `700 ${Math.round(10 * k)}px sans-serif`; if (smalls.size > 8) smalls.clear(); smalls.set(k, f); } return f; };

    const show = visible => {
      if (visible === shown) return;
      shown = visible; root.hidden = !visible;
      if (visible) resize();
    };
    let captionMap = null, captionZoom = -1;
    const setCaption = () => {
      if (map === captionMap && zoomIndex === captionZoom) return;
      captionMap = map; captionZoom = zoomIndex;
      title.textContent = map?.title || "";
      scaleLabel.textContent = `${RANGES[zoomIndex]} m`;
    };
    const setZoom = (index, keep = true) => {
      zoomIndex = Math.max(0, Math.min(RANGES.length - 1, index));
      if (keep) save();
      zoomIn.disabled = zoomIndex === 0; zoomOut.disabled = zoomIndex === RANGES.length - 1;
    };
    setZoom(zoomIndex, false);

    const update = now => {
      if (!on) { show(false); return; }
      if (!ready()) { show(false); return; }
      refresh(now);
      if (now >= hideAt) {
        hideAt = now + HIDE_CHECK_MS;
        const body = document.body.classList;
        blocked = body.contains("game-mode") || body.contains("cloud-hopper-active") || !!document.querySelector("dialog:modal");
        // Under the ground (HQ, its basement, a chamber under a lake) the surface's map says nothing true.
        const p = BL.destinationMap.position?.();
        if (!blocked && p && map) { const top = map.surfaceAt(p.x, p.z); blocked = Number.isFinite(top) && p.y < top - UNDER; }
      }
      const scene = current();
      if (!map || blocked || !scene?.camera) { show(false); return; }
      show(true);
      if (!size) return;
      bakeStep();
      const p = BL.destinationMap.position?.() || scene.camera.target;
      at.x = p.x; at.y = p.y; at.z = p.z;
      cx = at.x; cz = at.z;
      const cam = scene.camera, yaw = Math.atan2(cam.target.x - cam.position.x, cam.target.z - cam.position.z);
      cos = Math.cos(yaw); sin = Math.sin(yaw);
      // The zoom eases toward its step.
      range += (RANGES[zoomIndex] - range) * 0.2;
      scale = (mid - 4 * (size / 200)) / range;
      setCaption();
      draw(now);
    };
    const setOn = next => {
      on = !!next; save(); showToggle();
      const touch = window.matchMedia?.("(pointer: coarse)").matches;
      BL.hud?.toast?.(touch ? (on ? "Minimap on · Controls turns it off" : "Minimap off") : on ? "Minimap on · I hides it" : "Minimap off · I shows it");
      if (!on) show(false);
    };

    const onWheel = e => { e.preventDefault(); setZoom(zoomIndex + (e.deltaY > 0 ? 1 : -1)); };
    const onMapClick = () => BL.destinationMap.open?.();
    const onIn = e => { e.stopPropagation(); setZoom(zoomIndex - 1); e.currentTarget.blur(); };
    const onOut = e => { e.stopPropagation(); setZoom(zoomIndex + 1); e.currentTarget.blur(); };
    const onToggle = e => { setOn(!on); e.currentTarget.blur(); };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("click", onMapClick);
    zoomIn.addEventListener("click", onIn); zoomOut.addEventListener("click", onOut);
    toggle?.addEventListener("click", onToggle);

    return {
      update, get on() { return on; }, toggle: () => setOn(!on), set: setOn,
      debug: { get baked() { return painted / BAKE; }, get shown() { return shown; }, get range() { return RANGES[zoomIndex]; }, zoom: setZoom },
      dispose() {
        observer.disconnect();
        canvas.removeEventListener("wheel", onWheel); canvas.removeEventListener("click", onMapClick);
        zoomIn.removeEventListener("click", onIn); zoomOut.removeEventListener("click", onOut);
        toggle?.removeEventListener("click", onToggle);
        map = mapScene = null; show(false);
      }
    };
  };
  BL.minimap = { create, RANGES };
})();
