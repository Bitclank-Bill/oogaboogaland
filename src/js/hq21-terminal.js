// The camera follows the reader’s shoulder to the actual desktop display.
(() => {
  "use strict";
  const BL = window.BL;
  const intro = "We used to have to write code like this, character by character and line by line.";
  const code = `function subsidy(block) {
  let sats = 5000000000;
  while (block >= 210000) {
    sats = Math.floor(sats / 2);
    block -= 210000;
  }
  return sats;
}`;
  const ending = [
    "We had to know that code intimately. What each line did. What would break if we changed it.",
    "That changed this year. Permanently.",
    "Now I can tell a machine what I want to build and watch it write the code for me.",
    "We started building this island right at the beginning of that shift, at a pivotal moment for Bitcoin.",
    "I think we’ll look back on this as a dividing line in human history. Technology was changing almost overnight. Systems we trusted kept getting hacked.",
    "Yet Bitcoin keeps weathering the storm. Seventeen years on, the rule for how much new bitcoin a block can create is still the same. I can check it for myself, right here at this desk.",
    "I still want to know what every line does."
  ].join("\n\n");
  // Mainnet block subsidy in satoshis, excluding fees. Only fixed heights run.
  function subsidy(block) {
    let sats = 5000000000;
    while (block >= 210000) {
      sats = Math.floor(sats / 2);
      block -= 210000;
    }
    return sats;
  }
  const example = block => "> subsidy(" + block + ") / 100000000\n" + subsidy(block)/100000000 + " BTC";
  const demo = code + "\n\n" + example(839999) + "\n" + example(840000);
  const story = intro + "\n\n" + demo + "\n\n" + ending;
  const start = intro.length + 2, end = start + demo.length;
  // Wrap once. Each row stores its offset in the original, unwrapped note.
  const rows = [0];
  for (let i = 0; i < story.length;) {
    const newline = story.indexOf("\n", i);
    const limit = newline < 0 ? story.length : newline;
    if (limit === story.length && limit - i <= 44) break;
    const space = story.lastIndexOf(" ", i + 44);
    i = limit - i <= 44 ? limit + 1 : space > i ? space + 1 : i + 44;
    rows.push(i);
  }
  BL.hq21Terminal = (reduced, model) => {
    // A fixed atlas lets the shader reveal the next character or blink the
    // cursor with one uniform. No canvas redraws or texture uploads per key.
    const atlas = document.createElement("canvas");
    atlas.width = 460; atlas.height = rows.length * 20;
    const g = atlas.getContext("2d");
    g.fillStyle = "#071512"; g.fillRect(0,0,atlas.width,atlas.height);
    g.font = "bold 16px monospace";
    rows.forEach((at, row) => {
      g.fillStyle = at >= start && at < end ? "#ffc37e" : "#a2f7c6";
      const line = story.slice(at, rows[row+1]).trimEnd();
      for (let i = 0; i < line.length; i++) g.fillText(line[i], i*10, row*20+16);
    });
    const random = BL.math.mulberry32(210);
    let pos = 0, row = 0, delay = 1.2, blink = 0;
    let reading = false, pan = 0, fromX = 0, fromZ = 0;
    const cursor = new Float32Array(4);
    const sync = () => {
      while (rows[row+1] <= pos) row++;
      cursor[0] = pos - rows[row];
      cursor[1] = row;
      cursor[2] = Math.max(0,row-10);
    };
    const setReading = on => {
      if (reading === on) return;
      reading = on;
      document.body.classList.toggle("hq21-reading",on);
      if (reading && pos === story.length) {
        pos = row = blink = 0;
        delay = 1.2;
        sync();
      }
    };
    // Distinct actions let the HUD replace READ with BACK on a touch screen.
    const read = {kind:"hq-terminal", reading:false, use:() => setReading(true)};
    const back = {kind:"hq-terminal", reading:true, use:() => setReading(false)};
    // Leave the body in view. A raised tool can cross the whole screen.
    const gear = (actor,on) => {
      const p = actor.parts;
      BL.scene.hideFromCamera(p.club,gear,on);
      BL.scene.hideFromCamera(p.gun,gear,on);
      BL.scene.hideFromCamera(p.gunFlash,gear,on);
    };
    const sx = Math.hypot(model[0],model[2]), sz = Math.hypot(model[8],model[10]);
    const facing = Math.atan2(-model[0],-model[2]);
    let reader = null, eyeX, eyeY, eyeZ, distance;
    const frame = actor => {
      if (reader === actor) return;
      if (reader) gear(reader,false);
      reader = actor;
      if (!reader) return;
      gear(reader,true);
      // Choose the inside shoulder and frame its outside edge once. Breathing
      // and idle arm motion should never move the camera along with the sleeve.
      const side = fromZ > 1.826 ? -1 : 1;
      const arm = side > 0 ? actor.parts.armL : actor.parts.armR;
      const bounds = BL.scene.boundsOf(arm.geometry);
      const width = Math.abs(arm.position.x) + (side > 0 ? bounds.max[0] : -bounds.min[0])*arm.scale.x;
      const depth = (fromX+2.431)*sx, offset = Math.abs(fromZ-1.826)*sz;
      // Extend the sightline from the bezel past the shoulder by 48 cm.
      // A centred reader needs extra clearance for the oblique view.
      const edge = .24 + .3*Math.max(0,.7-offset)/depth;
      eyeX = fromX + .48/sx;
      eyeY = actor.baseY + arm.position.y + bounds.max[1]*arm.scale.y + .032;
      eyeZ = fromZ + side*(width + (width+edge-offset)*.48/depth)/sz;
      distance = Math.hypot(depth+.48,(eyeZ-1.826)*sz);
    };
    const step = (dt, actor, x, z) => {
      if (!pan) { fromX = x; fromZ = z; }
      // The pilot keeps control. Moving off the spot also returns the view.
      if (!actor || (x-fromX)**2 + (z-fromZ)**2 > .0144) setReading(false);
      const goal = reading ? 1 : 0;
      pan = reduced.matches ? goal : BL.math.clamp(pan + (reading ? dt/1.45 : -dt/.78),0,1);
      frame(actor && pan > 0 ? actor : null);
      blink = (blink + dt) % 1.08;
      cursor[3] = reduced.matches || blink < .58 ? 1 : 0;
      if (!reading || pan < 1 || pos === story.length) return;
      delay -= dt;
      if (delay > 0) return;
      do {
        const ch = story[pos++];
        delay += .085 + random() * .16;
        if (ch === "\n") delay += .38;
        if (ch === ",") delay += .29;
        if (ch === ".") {
          if (story[pos] === "\n") delay += 1.45;
          else if (story[pos] === " ") delay += .57;
        }
        if (ch === " " && random() < .09) delay += .49;
      } while (delay <= 0 && pos < story.length);
      sync();
    };

    // Swing alongside the head and settle just behind the shoulder. Blend
    // against the live pilot view so backing out is reversible.
    const {lerp, ease} = BL.math;
    const place = (v,x,y,z,t) => {
      v.x = lerp(v.x,model[12]+x*model[0]+z*model[8],t);
      v.y = lerp(v.y,model[13]+y,t);
      v.z = lerp(v.z,model[14]+x*model[2]+z*model[10],t);
    };
    const view = (camera,size) => {
      if (!pan) return;
      const side = fromZ > 1.826 ? -1 : 1;
      const turn = ease.inOutQuad(Math.min(1,pan/.66));
      const push = ease.inOutQuad(Math.max(0,(pan-.28)/.72));
      if (reader && reading) {
        const rotation = reader.root.rotation, delta = facing - rotation.y;
        rotation.y += Math.atan2(Math.sin(delta),Math.cos(delta))*turn;
      }
      place(camera.position,fromX+.57,1.84,fromZ+side*.77,turn);
      place(camera.position,eyeX,eyeY,eyeZ,push);
      place(camera.target,-2.431,1.148,1.826-side*.056,turn);
      // Fit the whole glass on portrait and landscape screens.
      const half = Math.max(.25,.4*size.height/size.width);
      camera.fov = lerp(camera.fov,2*Math.atan(half/distance),push);
    };
    return {atlas, cursor, step, view, get action() { return reading ? back : read; }, dispose() { frame(null); setReading(false); }};
  };
})();
