// The local hearth has its own fire state. It borrows point lights from the
// hub tier while viewed. Smoke and flames reuse their nodes across toggles.
(() => {
  "use strict";
  const BL = window.BL, { box, merge, noShadow } = BL.models;
  const smoke = BL.models.cached(() => noShadow(box({ w: .13, h: .10, d: .13, color: "#b0a596" })));
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

  // Two reusable voices, one for the coals and one for nearby mechanisms.
  // The preview stops at the room walls. The doors stage owns transmission
  // to listeners on the other side of an opening.
  const sound = camera => {
    let ctx, channel, coals, mechanism, listener = null, gate;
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
      source.connect(gain).connect(pan).connect(gate);
      source.start();
      return { gain: gain.gain, pan: pan.pan };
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
        gate = ctx.createGain();
        gate.connect(channel.node(ctx));
        coals = voice(false);
        mechanism = voice(true);
      }
    };
    const update = (ear, fire) => {
      listener = ear;
      if (!ctx && fire.on) open();
      if (!ctx) return;
      gate.gain.value = ear ? 1 : 0;
      coals.gain.value = ear && fire.on ? .25 * place(coals, fire) : 0;
    };
    const cue = item => {
      if (!ctx) open();
      if (!ctx || !listener) return;
      const gain = mechanism.gain, time = ctx.currentTime;
      gain.cancelScheduledValues(time);
      gain.setValueAtTime(.34 * place(mechanism, item), time);
      gain.exponentialRampToValueAtTime(.0001, time + (item.seat ? .19 : .4));
    };
    const dispose = () => {
      channel?.release();
      if (ctx) ctx.close().catch(() => {});
      ctx = listener = channel = coals = mechanism = gate = null;
    };
    return { update, cue, dispose };
  };

  const create = (room, camera, side, node, slab, register) => {
    const fires = [], audio = sound(camera), stone = "#604e4e", brass = "#edaf55";
    const z = -1.05, x = side - .38;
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
    node(noShadow(merge(...surround)), x, 0, z);
    node(noShadow(merge(slab(0, 0, 0, .22, .05, .22, brass),
      slab(0, .18, 0, .14, .34, .14, "#ffefa5"))), x - .28, 1.94, z + .88);
    node(noShadow(merge(slab(.12, -.26, 0, .35, .12, .17, stone),
      slab(0, -.27, 0, .13, .76, .13, "#824331"), slab(0, .04, 0, .25, .16, .25, brass))), x, 1.76, -3.26);

    const add = (name, x, y, z, scale, count, on) => {
      const flames = [], wisps = [];
      for (let i = 0; i < count; i++) {
        const flame = node(BL.blaze.smooth(), x, y, z + .24 * (i - (count - 1) / 2));
        flame.visible = on;
        flame.scale.y = scale;
        flame.scale.x = flame.scale.z = scale * .74;
        flames.push(flame);
      }
      for (let i = 0; i < 4; i++) {
        const puff = node(smoke(), x, y, z);
        puff.visible = false;
        wisps.push(puff);
      }
      const item = register(10 + fires.length, x, y + .2 * scale, z, name, "Light", "Extinguish", null);
      item.on = on;
      item.fire = { flames, wisps, scale, age: 2, burning: on, strength: 1, y: room.floor + y };
      fires.push(item);
      return item;
    };
    const hearth = add("fireplace", x - .25, .43, z, 1.65, 5, false);
    add("candle", x - .28, 2.29, z + .88, .38, 1, true);
    add("torch", x, 1.88, -3.26, .89, 1, true);
    let time = 0;
    const step = (dt, ear) => {
      audio.update(ear, hearth);
      if (!ear) return;
      if (!reduced.matches) time += dt;
      for (let i = 0; i < fires.length; i++) {
        const item = fires[i], f = item.fire;
        if (item.on !== f.burning) {
          f.burning = item.on;
          f.age = item.on ? 2 : 0;
          if (item.on) for (let j = 0; j < f.wisps.length; j++) f.wisps[j].visible = false;
          for (let j = 0; j < f.flames.length; j++) f.flames[j].visible = item.on;
        }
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
    return { step, wanted, light, cue: audio.cue, dispose: audio.dispose };
  };
  BL.bedroomFire = { create };
})();
