// The camera follows the reader’s shoulder to the actual desktop display.
(() => {
  "use strict";
  const BL = window.BL, columns = 38;
  // Read the builders already running here. Restore line breaks in the
  // hosted bundle, keeping loop headers together and the art bytes out.
  const listing = () => {
    const lines = [];
    for (const name of ["hq21Model", "hq21Door", "hq21Pass"]) {
      const source = "window.BL." + name + " = " + BL[name].toString() + ";";
      const code = source.replace(/^\s*\/\/.*$/gm,"")
        .replace(/,(?=\S)/g,", ")
        .replace(/for\s*\([^)]*\)\s*\{?|;|[)>]\s*\{|}(?=[a-z])/g,
          part => part.startsWith("for") && !part.endsWith("{") ? part : part + "\n");
      let depth = 0;
      for (const raw of code.split("\n")) {
        let line = raw.trim();
        if (!line) continue;
        const level = Math.max(0,depth - (line.startsWith("}") ? 1 : 0));
        let indent = "  ".repeat(Math.min(level,4));
        for (const ch of line) {
          if (ch === "{") depth++;
          if (ch === "}") depth--;
        }
        while (indent.length + line.length > columns) {
          const width = columns - indent.length;
          const space = line.lastIndexOf(" ",width), split = space > 0 ? space : width;
          lines.push(indent + line.slice(0,split));
          line = line.slice(split).trimStart();
          indent = "  ".repeat(Math.min(level+1,4));
        }
        lines.push(indent + line);
      }
    }
    // Index one loop in milliseconds. A key's time relative to its line
    // fits in 16 bits, even for a full line of the slowest punctuation.
    const starts = new Uint32Array(lines.length+1), keys = new Uint16Array(lines.length*columns);
    const random = BL.math.mulberry32(210);
    for (let i=0; i<lines.length; i++) {
      const line = lines[i];
      let ms = i && (lines[i-1].endsWith("}") || lines[i-1].endsWith("{")) ? 1050 : 320;
      let col = 0;
      while (line[col] === " ") col++;
      for (; col<line.length; col++) {
        keys[i*columns+col] = ms;
        ms += 85 + Math.floor(random()*160);
        if (line[col] === ";") ms += 380;
        if (line[col] === "," && random() < .22) ms += 290;
      }
      starts[i+1] = starts[i]+ms;
    }
    return {lines, starts, keys};
  };
  // Reuse the index on a cold return. No canvas, GPU resources or timer
  // need to stay alive with it.
  let program, bookmark;
  BL.hq21Terminal = (reduced, model) => {
    // Keep only a page of glyphs on the GPU. The shader reveals each key
    // and blinks the cursor without uploading another texture.
    const atlas = document.createElement("canvas"), page = 32;
    atlas.width = 460; atlas.height = page * 20;
    const g = atlas.getContext("2d");
    const {lines, starts, keys} = program ??= listing();
    const duration = starts[lines.length];
    let first = 0, revision = 0;
    const paint = () => {
      g.fillStyle = "#071512"; g.fillRect(0,0,atlas.width,atlas.height);
      g.font = "bold 16px monospace";
      for (let row = 0; row < page; row++) {
        const line = lines[(first+row) % lines.length];
        for (const token of line.matchAll(/"[^"]*"|\b(?:const|let|function|return|for|if|else|while|new)\b|./g)) {
          g.fillStyle = token[0].length > 1 ? "#ffc37e" : "#a2f7c6";
          for (let i=0; i<token[0].length; i++) g.fillText(token[0][i], (token.index+i)*10, row*20+16);
        }
      }
      revision++;
    };
    let elapsed = 0, next = 0;
    let blink = 0, reading = false, pan = 0, fromX = 0, fromZ = 0;
    const cursor = new Float32Array(4);
    const type = dt => {
      elapsed += dt*1000;
      if (elapsed < next) return;
      // Skip whole loops, then search the line starts. Even after days
      // away only the current line needs a character scan.
      const phase = elapsed % duration;
      let lo = 0, hi = lines.length;
      while (lo+1 < hi) {
        const mid = (lo+hi) >>> 1;
        if (starts[mid] <= phase) lo = mid;
        else hi = mid;
      }
      const row = Math.floor(elapsed/duration)*lines.length+lo;
      const offset = lo*columns, length = lines[lo].length;
      let col = 0;
      while (col < length && keys[offset+col] <= phase-starts[lo]) col++;
      next = elapsed-phase + (col < length ? starts[lo]+keys[offset+col] : starts[lo+1]);
      if (!revision || row >= first+page) {
        first = Math.max(0,row-10);
        paint();
      }
      cursor[0] = col;
      cursor[1] = row-first;
      cursor[2] = Math.max(0,row-first-10);
    };
    const resume = () => {
      elapsed = bookmark ? bookmark.elapsed + performance.now()-bookmark.time : 30000;
      type(0);
    };
    const setReading = on => {
      if (reading === on) return;
      reading = on;
      document.body.classList.toggle("hq21-reading",on);
    };
    // Distinct actions let the HUD replace WATCH with BACK on a touch screen.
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
      type(dt);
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
    const pause = () => {
      bookmark = {elapsed, time:performance.now()};
      pan = 0;
      frame(null);
      setReading(false);
    };
    return {atlas, cursor, step, view, pause, resume, get revision() { return revision; }, get action() { return reading ? back : read; }};
  };
})();
