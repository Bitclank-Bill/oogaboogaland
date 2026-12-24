// The local hearth has its own fire state. It borrows point lights from the
// hub tier while viewed. Smoke and flames reuse their nodes across toggles.
(() => {
  "use strict";
  const BL = window.BL, { box, merge, noShadow } = BL.models;
  const smoke = BL.models.cached(() => noShadow(box({ w: .13, h: .10, d: .13, color: "#b0a596" })));
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

  // A steady hearth and reusable transients. Evaluate transmission at
  // playback and again during each tail so a closing gate cuts it short.
  const sound = camera => {
    let ctx, channel, coals, mechanism, foot, listener = null, gates = null;
    const transmission = item => {
      if (!listener) return 0;
      if (!gates) return 1;
      return BL.mainRoom.transmission ? BL.mainRoom.transmission(item, listener) : gates.transmission(item, listener);
    };
    const voice = wood => {
      const source = ctx.createBufferSource(), gain = ctx.createGain(), pan = ctx.createStereoPanner();
      const buffer = ctx.createBuffer(1, 3 * ctx.sampleRate, ctx.sampleRate);
      const data = buffer.getChannelData(0), random = BL.math.mulberry32(1758);
      let low = 0, spark = 0;
      for (let i = 0; i < data.length; i++) {
        const n = random() * 2 - 1;
        low += .04 * (n - low);
        spark = random() < .00034 ? .82 : spark * .993;
        const t = i / ctx.sampleRate;
        data[i] = wood ? .5 * low + .09 * Math.sin(2 * Math.PI * 193 * t + 4 * Math.sin(2 * Math.PI * 9 * t)) : low + spark * n;
      }
      source.buffer = buffer;
      source.loop = true;
      gain.gain.value = 0;
      const gate = ctx.createGain();
      source.connect(gain).connect(pan).connect(gate).connect(channel.node(ctx));
      source.start();
      return { gain: gain.gain, pan: pan.pan, gate: gate.gain, x: 0, y: 0, z: 0, until: 0 };
    };
    const place = (output, item) => {
      const dx = item.x - listener.x, dz = item.z - listener.z;
      const fx = camera.target.x - camera.position.x, fz = camera.target.z - camera.position.z;
      const distance = Math.hypot(dx, dz);
      output.pan.value = BL.math.clamp((dz * fx - dx * fz) / Math.max(.01, distance * Math.hypot(fx, fz)), -1, 1);
      return 1 / (1 + .45 * distance * distance);
    };
    const open = () => {
      if (!ctx && listener && !BL.sound.muted && typeof AudioContext !== "undefined" && navigator.userActivation?.hasBeenActive) {
        ctx = new AudioContext();
        channel = BL.sound.channel("room");
        coals = voice(false);
        mechanism = voice(true);
        foot = voice(false);
      }
    };
    const tail = output => {
      if (!listener || output.until <= ctx.currentTime) { output.gate.value = 0; return; }
      output.gate.value = transmission(output) * place(output, output);
    };
    const update = (ear, fire, boundary) => {
      listener = ear;
      gates = boundary;
      if (!ear) {
        if (ctx) dispose();
        return;
      }
      const share = fire.on ? transmission(fire) : 0;
      if (!ctx && share) open();
      if (!ctx) return;
      coals.gain.value = share * .25 * place(coals, fire);
      tail(mechanism);
      tail(foot);
    };
    const cue = (item, kind) => {
      if (!transmission(item)) return;
      if (!ctx) open();
      if (!ctx) return;
      const step = kind === "foot", output = step ? foot : mechanism;
      const gain = output.gain, time = ctx.currentTime;
      output.x = item.x; output.y = item.y; output.z = item.z;
      output.until = time + (step ? .12 : kind === "switch" ? .06 : item.seat ? .19 : .4);
      tail(output);
      gain.cancelScheduledValues(time);
      gain.setValueAtTime(step ? .18 : .34, time);
      gain.exponentialRampToValueAtTime(.0001, output.until);
    };
    const dispose = () => {
      channel?.release();
      if (ctx) ctx.close().catch(() => {});
      ctx = listener = gates = channel = coals = mechanism = foot = null;
    };
    return { update, cue, dispose };
  };

  const create = (room, camera, side, node, slab, register, mantel, simple) => {
    const fires = [], audio = sound(camera), stone = "#604e4e", brass = "#edaf55";
    const surround = [
      slab(.28, 1, 0, .20, 1.86, 2.42, "#2a1b21"),
      slab(-.10, .12, 0, 1.08, .24, 2.68, stone),
      slab(-.12, 1.83, 0, 1.04, .18, 2.78, "#703629"),
      slab(-.12, 1.72, 0, .99, .06, 2.68, brass)
    ];
    for (const sign of [-1, 1]) {
      for (let j = 0; j < 5; j++)
        surround.push(slab(0, .38 + .29 * j, sign * 1.04, .91, .275, .44, j % 2 ? "#836658" : stone));
      surround.push(slab(sign * .16 - .18, .33, 0, .2, .19, 1.44, "#472822"));
    }
    for (let i = -2; i <= 2; i++)
      surround.push(slab(-.1, 1.55, i * .33, .8, .27, .316, i ? "#896b59" : brass));
    node(noShadow(merge(...surround)), 0, 0, 0, mantel);
    node(noShadow(merge(slab(0, 0, 0, .22, .05, .22, brass),
      slab(0, .18, 0, .14, .34, .14, "#ffefa5"))), -.28, 1.94, .88, mantel);
    if (!simple) node(noShadow(merge(slab(.12, -.26, 0, .35, .12, .17, stone),
      slab(0, -.27, 0, .13, .76, .13, "#824331"), slab(0, .04, 0, .25, .16, .25, brass))), side - .38, 1.76, -3.26);

    const add = (name, x, y, z, scale, count, on, frame) => {
      const flames = [], wisps = [];
      for (let i = 0; i < count; i++) {
        const flame = node(BL.blaze.smooth(), x, y, z + .24 * (i - (count - 1) / 2), frame);
        flame.visible = on;
        flame.scale.y = scale;
        flame.scale.x = flame.scale.z = scale * .74;
        flames.push(flame);
      }
      for (let i = 0; i < 4; i++) {
        const puff = node(smoke(), x, y, z, frame);
        puff.visible = false;
        wisps.push(puff);
      }
      const item = register(10 + fires.length, x, y + .2 * scale, z, name, "Light", "Extinguish", null, frame);
      item.on = on;
      item.fire = { flames, wisps, scale, age: 2, burning: on, strength: 1, y: room.floor + y };
      fires.push(item);
      return item;
    };
    const hearth = add("fireplace", -.25, .43, 0, 1.65, 5, false, mantel);
    add("candle", -.28, 2.29, .88, .38, 1, true, mantel);
    if (!simple) add("torch", side - .38, 1.88, -3.26, .89, 1, true);
    let time = 0;
    const setBurning = (item, smoke) => {
      const f = item.fire;
      f.burning = item.on;
      f.age = smoke ? 0 : 2;
      if (!smoke) for (const puff of f.wisps) puff.visible = false;
      for (const flame of f.flames) flame.visible = item.on;
    };
    const restore = bits => {
      for (const item of fires) {
        item.on = !!(bits & (1 << item.index));
        setBurning(item, false);
      }
    };
    const step = (dt, ear, gates, viewed) => {
      audio.update(ear, hearth, gates);
      // A corridor can have a clear view of a silent hearth.
      if (!viewed && !ear) return;
      if (!reduced.matches) time += dt;
      for (let i = 0; i < fires.length; i++) {
        const item = fires[i], f = item.fire;
        if (item.on !== f.burning) setBurning(item, !item.on);
        if (item.on) {
          f.strength = 1 + BL.blaze.flare(time, i);
          for (let j = 0; j < f.flames.length; j++) {
            const flame = f.flames[j];
            flame.scale.y = f.scale * (1 + 1.7 * BL.blaze.flare(time, i + j * 2));
            flame.rotation.z = .11 * Math.sin(time * 7 + j);
          }
        }
        if (f.age >= 1.5) continue;
        f.age += dt;
        for (let j = 0; j < f.wisps.length; j++) {
          const puff = f.wisps[j], k = f.age - j * .12;
          puff.visible = k > 0 && k < 1;
          if (!puff.visible) continue;
          puff.position.y = f.y - room.floor + k * .95;
          puff.position.z = f.flames[0].position.z + .09 * Math.sin(k * 6 + j);
          puff.scale.x = puff.scale.y = puff.scale.z = (.4 + k) * f.scale;
          puff.smokeOpacity = .52 * (1 - k);
        }
      }
    };
    const wanted = () => {
      let n = 0;
      for (let i = 0; i < fires.length; i++) if (fires[i].on) n++;
      return n;
    };
    const light = (opts, count) => {
      const lights = opts.lights;
      for (let i = 0; i < fires.length && count; i++) {
        const item = fires[i];
        if (!item.on) continue;
        const o = opts.lightCount++ * 8, f = item.fire, k = f.strength * f.scale;
        lights[o] = item.x; lights[o + 1] = item.y; lights[o + 2] = item.z;
        lights[o + 3] = 1 + 2.2 * f.scale;
        lights[o + 4] = 1.58 * k; lights[o + 5] = .60 * k; lights[o + 6] = .13 * k;
        lights[o + 7] = 1;
        count--;
      }
    };
    return { step, restore, wanted, light, level: () => hearth.on ? hearth.fire.strength : 0, cue: audio.cue, dispose: audio.dispose };
  };
  BL.bedroomFire = { create };
})();
