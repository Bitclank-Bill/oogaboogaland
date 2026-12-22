// Tess's round of a place: where she is, and where her scanning beams land, at any moment. It is a pure function of the
// room's clock (`net.serverNow`) and the place, so every live player sees her at the same stop at the same instant and
// nothing is sent between them. Her rig is `tess.js`; `hub-guide.js` flies it along this.
//
// Time is cut into slots of SLOT s, a stop each: she flies in, scans what stands there one of its ways, then looks up.
// The stops come round in an order drawn afresh from the round's number. `create({ stops, orbit })` returns `at(seconds,
// out)`, with `orbit` flying round the middle of the place (the island's pile) rather than across it; `pose()` makes the
// `out`. A stop is `{ x, y, z, right, place, scans }`: where she hovers, the way she sways, `place(u, v, out)` putting a
// scan's flat coordinates on the thing itself, and its scans, each `{ beams, at(k, beam, out) }` over k 0 to 1.
// `island(places)` builds the island's stops from where its things really stand, so a move of one moves her stop with
// it; `patches(works)` makes a small scan of each of a place's work spots.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const { clamp, lerp, mulberry32 } = BL.math;
  const TAU = Math.PI * 2;
  // A slot, s, and its last part when she looks up from her work; her pace in flight, m/s, and a flight's bounds, s; and
  // the beat between arriving and scanning.
  const SLOT = 20, LOOK = 2.6, PACE = 6, FLY = [2.5, 9], BEAT = 0.5, MAX_BEAMS = 4;

  // Scans. `along` runs a line through its points at an even speed.
  const along = (points) => {
    const ends = [0];
    for (let i = 1; i < points.length; i++) ends.push(ends[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    return (k, out) => {
      const d = k * ends[ends.length - 1];
      let i = 1;
      while (i < points.length - 1 && d > ends[i]) i++;
      const a = points[i - 1], b = points[i], n = clamp((d - ends[i - 1]) / (ends[i] - ends[i - 1]), 0, 1);
      out[0] = lerp(a[0], b[0], n); out[1] = lerp(a[1], b[1], n);
    };
  };
  const trace = (points) => { const line = along(points); return { beams: 1, at: (k, i, out) => line(k, out) }; };
  // Two beams, one each side, meeting in the middle.
  const mirrored = (points) => { const line = along(points); return { beams: 2, at: (k, i, out) => { line(k, out); if (i) out[0] = -out[0]; } }; };
  // Back and forth down it, `n` rows.
  const rows = (w, h, n) => {
    const points = [];
    for (let i = 0; i < n; i++) {
      const v = h - 2 * h * i / (n - 1), side = i % 2 ? 1 : -1;
      points.push([side * w, v], [-side * w, v]);
    }
    return trace(points);
  };
  // A column of beams swept across it and back.
  const fan = (w, h) => ({ beams: 4, at: (k, i, out) => { out[0] = -Math.cos(k * TAU * 1.5) * w; out[1] = h * (i * 2 / 3 - 1); } });
  // Two beams crossing over and under each other.
  const weave = (w, h) => ({ beams: 2, at: (k, i, out) => { out[0] = Math.sin(k * TAU * 2) * w; out[1] = Math.sin(k * TAU * 3 + i * Math.PI) * h; } });

  // Puts a scan on an upright face at (x, y, z), its front turned `ry` and `lift` metres clear of it.
  const upright = (x, y, z, ry, lift) => {
    const s = Math.sin(ry), c = Math.cos(ry);
    return (u, v, out) => { out.x = x + c * u + s * lift; out.y = y + v; out.z = z - s * u + c * lift; };
  };
  // A stop `off` metres in front of a face, `up` over its foot.
  const facing = (x, y, z, ry, off, up, lift, scans) => ({
    x: x + Math.sin(ry) * off, y: y + up, z: z + Math.cos(ry) * off, right: [Math.cos(ry), -Math.sin(ry)], place: upright(x, y, z, ry, lift), scans
  });

  // The open caves' signs and stone frames, the arch over the north pass, the Oogatron, the camp fires and the pile.
  // `mouths` are the terrain's, `sign` the height of a cave sign's middle; `gate` is the arch's node and its bounds,
  // `board` the Oogatron's node, `fires` the camps, and `pile` what `pile.js` shows now: `radius()`, `top()` and its mesh.
  const island = ({ mouths, sign, gate, bounds, board, fires, pile }) => {
    const stops = [];
    for (const m of mouths) {
      const hi = sign + 0.3, lo = sign - 0.3;
      stops.push(facing(m.x, m.floorY, m.z, m.ry, 7.5, 3.8, 0.75, [
        trace([[-1.7, hi], [1.7, hi], [1.7, lo], [-1.7, lo], [-2.75, 3.2], [-2.75, 0.1], [2.75, 0.1], [2.75, 3.2], [0, 3.25]]),
        mirrored([[2.75, 0.1], [2.75, 3.2], [0.15, 3.25], [0.15, lo], [1.7, lo], [1.7, hi], [0.15, hi]])
      ]));
    }
    {
      const p = gate.position, w = bounds.max[0] - 0.4, top = bounds.max[1] - 0.5;
      stops.push(facing(p.x, p.y, p.z, gate.rotation.y, Math.max(9, top * 1.4), top * 0.6, bounds.max[2], [
        trace([[-w, 0.3], [-w, top * 0.9], [0, top], [w, top * 0.9], [w, 0.3]]),
        mirrored([[w, 0.3], [w, top * 0.9], [0.1, top], [w, top * 0.9], [w, top * 0.4]])
      ]));
    }
    {
      const p = board.position;
      stops.push(facing(p.x, p.y, p.z, board.rotation.y, 10.5, -0.8, 0.4, [fan(4.2, 1.8), rows(4.2, 1.8, 4), weave(4.2, 1.8)]));
    }
    // A fire's ring of stones, round and round from beside it.
    for (const f of fires) {
      const r = Math.hypot(f.x, f.z), rx = -f.z / r, rz = f.x / r;
      stops.push({ x: f.x + rx * 3.4, y: 4.2, z: f.z + rz * 3.4, right: [rx, rz],
        place: (u, v, out) => { out.x = f.x + Math.sin(u) * 0.75; out.y = 0.3 + v; out.z = f.z + Math.cos(u) * 0.75; },
        scans: [{ beams: 1, at: (k, i, out) => { out[0] = k * TAU * 3; out[1] = 0; } }, { beams: 3, at: (k, i, out) => { out[0] = k * TAU * 1.5 + i * TAU / 3; out[1] = 0; } }] });
    }
    {
      // The heap's outline by height, from its own mesh: how far out it reaches in each band, as a share of its foot.
      const verts = pile.geometry.verts, BANDS = 12, shape = new Float32Array(BANDS + 1);
      let high = 0, wide = 0;
      for (let i = 0; i < verts.length; i += 3) { high = Math.max(high, verts[i + 1]); wide = Math.max(wide, Math.hypot(verts[i], verts[i + 2])); }
      for (let i = 0; i < verts.length; i += 3) {
        const band = Math.round(clamp(verts[i + 1] / high, 0, 1) * BANDS);
        shape[band] = Math.max(shape[band], Math.hypot(verts[i], verts[i + 2]) / wide);
      }
      for (let i = BANDS - 1; i >= 0; i--) shape[i] = Math.max(shape[i], shape[i + 1]);
      const side = Math.PI / 5;
      const stop = { x: 0, y: 0, z: 0, right: [Math.cos(side), -Math.sin(side)],
        place: (u, v, out) => {
          const b = clamp(v, 0, 1) * BANDS, i = Math.min(BANDS - 1, Math.floor(b)), r = lerp(shape[i], shape[i + 1], b - i) * pile.radius();
          out.x = Math.sin(side + u) * r; out.y = 0.2 + v * pile.top(); out.z = Math.cos(side + u) * r;
        },
        // It grows and shrinks, so her place by it does too.
        settle() { const r = Math.max(8, pile.radius() + 4.5); stop.x = Math.sin(side) * r; stop.z = Math.cos(side) * r; stop.y = Math.max(4, pile.top() * 0.7 + 2); },
        scans: [
          { beams: 1, at: (k, i, out) => { out[0] = Math.sin(k * TAU * 3) * 1.1; out[1] = k * 0.92; } },
          { beams: 3, at: (k, i, out) => { out[0] = (i - 1) * 0.6 + Math.sin(k * TAU) * 0.35; out[1] = 0.46 - Math.cos(k * TAU * 1.5) * 0.42; } }
        ] };
      stops.push(stop);
    }
    return stops;
  };

  const patches = (works) => works.map(({ at, aim }) => {
    const ry = Math.atan2(at[0] - aim[0], at[2] - aim[2]);
    return { x: at[0], y: at[1], z: at[2], right: [Math.cos(ry), -Math.sin(ry)], place: upright(aim[0], aim[1], aim[2], ry, 0),
      scans: [rows(0.8, 0.5, 4), fan(0.8, 0.45), weave(0.8, 0.5)] };
  });

  const point = () => ({ x: 0, y: 0, z: 0 });
  // `stage` is "fly", "scan" or "look" and `k` how far through it; `aim` is the middle of her beams, `aims` each of them
  // when there are several; `flip` marks a flight she turns over in.
  const pose = () => ({ x: 0, y: 0, z: 0, slot: 0, stop: 0, stage: "fly", k: 0, flip: false, aim: point(), aims: null });

  const create = ({ stops, orbit = false }) => {
    const n = stops.length, order = new Uint8Array(n), uv = [0, 0], beams = Array.from({ length: MAX_BEAMS }, point);
    const lists = beams.map((_, i) => beams.slice(0, i + 1));
    let round = NaN, before = 0;
    // A round's order, shuffled from its number. Its last stop is never the next round's first: that one swaps its first
    // two, which leaves its own last alone.
    const shuffle = (r) => {
      const rand = mulberry32(r | 0);
      for (let i = 0; i < n; i++) order[i] = i;
      for (let i = n - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)), o = order[i]; order[i] = order[j]; order[j] = o; }
    };
    const draw = (r) => {
      if (r === round) return;
      round = r;
      shuffle(r - 1); before = order[n - 1];
      shuffle(r);
      if (order[0] === before) { order[0] = order[1]; order[1] = before; }
    };
    // How a slot differs from the others: which scan, whether she flips on the way.
    const chance = (slot, salt) => (Math.imul(slot ^ salt, 0x9e3779b1) >>> 12) / 1048576;
    const at = (seconds, out) => {
      const slot = Math.floor(seconds / SLOT), t = seconds - slot * SLOT, r = Math.floor(slot / n), i = slot - r * n;
      draw(r);
      const from = stops[i ? order[i - 1] : before], to = stops[order[i]];
      if (from.settle) from.settle();
      if (to.settle) to.settle();
      // Round the middle, the short way, or straight there; over an arc either way.
      const r0 = Math.hypot(from.x, from.z), r1 = Math.hypot(to.x, to.z), a0 = Math.atan2(from.x, from.z);
      let turn = Math.atan2(to.x, to.z) - a0;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      const straight = Math.hypot(to.x - from.x, to.z - from.z), far = orbit ? Math.hypot(turn * (r0 + r1) / 2, r1 - r0) : straight;
      const fly = clamp(far / PACE, FLY[0], FLY[1]), scanFrom = fly + BEAT, scanTo = SLOT - LOOK;
      out.slot = slot; out.stop = order[i]; out.aims = null;
      out.flip = far > 12 && chance(slot, 0x5f3) < 0.4;
      if (t < fly) {
        const p = t / fly, k = p * p * (3 - 2 * p), arc = Math.sin(k * Math.PI);
        out.stage = "fly"; out.k = p;
        if (orbit) {
          const a = a0 + turn * k, reach = lerp(r0, r1, k) - Math.sin(k * TAU * 1.5) * Math.min(1.2, far * 0.03) * arc;
          out.x = Math.sin(a) * reach; out.z = Math.cos(a) * reach;
        } else { out.x = lerp(from.x, to.x, k); out.z = lerp(from.z, to.z, k); }
        // She levels out over the higher of the two, so the way there never dips between them.
        out.y = lerp(from.y, to.y, k) + arc * (Math.abs(to.y - from.y) / 2 + clamp(far * 0.16, 1, 5));
        return out;
      }
      // At the stop she drifts to and fro as she works, still at either end of it.
      const w = t - fly, ease = Math.min(1, w / 2) * Math.min(1, (SLOT - t) / 2), sway = Math.sin(w * 0.55) * 0.9 * ease;
      out.x = to.x + to.right[0] * sway; out.y = to.y + Math.sin(w * 0.8) * 0.3 * ease; out.z = to.z + to.right[1] * sway;
      const looking = t >= scanTo;
      out.stage = looking ? "look" : "scan";
      out.k = looking ? (t - scanTo) / LOOK : clamp((t - scanFrom) / (scanTo - scanFrom), 0, 1);
      const scan = to.scans[Math.floor(chance(slot, 0x2b7) * to.scans.length)], aim = out.aim;
      aim.x = aim.y = aim.z = 0;
      for (let b = 0; b < scan.beams; b++) {
        scan.at(looking ? 1 : out.k, b, uv);
        to.place(uv[0], uv[1], beams[b]);
        aim.x += beams[b].x / scan.beams; aim.y += beams[b].y / scan.beams; aim.z += beams[b].z / scan.beams;
      }
      if (scan.beams > 1) out.aims = lists[scan.beams - 1];
      return out;
    };
    return { at, stops };
  };
  BL.tessRound = { create, island, patches, pose, SLOT };
})();
