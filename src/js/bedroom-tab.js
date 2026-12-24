// Browser-selected tabs only. The host paints its native video straight to
// the laptop. Visitors receive independent 640x360 pictures, so joining does
// not depend on a previous keyframe. Audio uses a separate gated channel.
(() => {
  "use strict";
  const BL = window.BL;
  const select = async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) throw Error("Share a tab in desktop Chrome.");
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: { displaySurface: "browser", width: { ideal: 1920 }, frameRate: { max: 30 } },
      audio: { suppressLocalAudioPlayback: true, channelCount: { ideal: 2 },
        echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      selfBrowserSurface: "exclude",
      surfaceSwitching: "exclude", monitorTypeSurfaces: "exclude", systemAudio: "exclude"
    });
    if (stream.getVideoTracks()[0]?.getSettings().displaySurface === "browser") return stream;
    for (const track of stream.getTracks()) track.stop();
    throw Error("Choose a browser tab. Window and desktop sharing are off.");
  };

  // A fullscreen player can put black bars inside the captured tab. Sample
  // on a slow timer, off the render path. Only accept paired, stable edges.
  const framing = (video, repaint) => {
    const w = 256, h = 144, sample = document.createElement("canvas");
    sample.width = w; sample.height = h;
    const g = sample.getContext("2d", { willReadFrequently: true });
    const cols = new Uint16Array(w), rows = new Uint16Array(h);
    let x = 0, y = 0, lastX = 0, lastY = 0, count = 0, zoom = 1, fill = true;
    const border = (lines, threshold) => {
      const n = lines.length, limit = Math.floor(n * .32);
      let a = 0, b = 0;
      while (a <= limit && lines[a] < threshold) a++;
      while (b <= limit && lines[n - 1 - b] < threshold) b++;
      // Ignore fades, dark backgrounds on one side and ambiguous cuts.
      if (a > limit || b > limit || Math.abs(a - b) > 2) return -1;
      return Math.min(a, b) < 2 ? 0 : Math.max(a, b) + 1;
    };
    const scale = (width, height) => Math.max(width / (video.videoWidth * (1 - 2 * x / w)),
      height / (video.videoHeight * (1 - 2 * y / h))) * zoom;
    const fullscreen = () => {
      const viewer = document.fullscreenElement;
      if (!viewer || viewer !== video.parentNode || !video.videoWidth) return;
      // object-fit: cover already fills the viewport with the untrimmed tab.
      const width = viewer.clientWidth, height = viewer.clientHeight;
      video.style.setProperty("--video-zoom", scale(width, height) / Math.max(width / video.videoWidth, height / video.videoHeight));
    };
    const refresh = () => {
      if (video.readyState >= 2) repaint();
      fullscreen();
    };
    const resize = () => {
      x = y = count = 0;
      refresh();
    };
    const measure = () => {
      if (video.readyState < 2 || document.hidden) return;
      g.drawImage(video, 0, 0, w, h);
      const pixels = g.getImageData(0, 0, w, h).data;
      cols.fill(0); rows.fill(0);
      let lit = 0;
      for (let j = 0, p = 0; j < h; j++) for (let i = 0; i < w; i++, p += 4) {
        if (pixels[p] < 20 && pixels[p + 1] < 20 && pixels[p + 2] < 20) continue;
        cols[i]++; rows[j]++; lit++;
      }
      if (lit < w * h * .04) { count = 0; return; }
      const horizontal = border(cols, h * .06), vertical = border(rows, w * .06);
      const a = horizontal < 0 ? x : horizontal, b = vertical < 0 ? y : vertical;
      if (Math.abs(a - x) <= 1 && Math.abs(b - y) <= 1) { count = 0; return; }
      if (!count || Math.abs(a - lastX) > 1 || Math.abs(b - lastY) > 1) {
        lastX = a; lastY = b; count = 1;
        return;
      }
      // Give transient player controls time to disappear before zooming out.
      if (++count < (a < x || b < y ? 12 : 3)) return;
      x = lastX; y = lastY; count = 0;
      refresh();
    };
    const timer = setInterval(measure, 450);
    video.onresize = resize;
    document.addEventListener("fullscreenchange", fullscreen);
    window.addEventListener("resize", fullscreen);
    return {
      scale: (width, height) => fill ? scale(width, height) : null,
      set(on, factor) { fill = on; zoom = factor; refresh(); },
      dispose() {
        clearInterval(timer);
        video.onresize = null;
        document.removeEventListener("fullscreenchange", fullscreen);
        window.removeEventListener("resize", fullscreen);
      }
    };
  };

  const create = (site, surface, stream, send, stop, status) => {
    const room = site.room, s = Math.sin(room.angle), c = Math.cos(room.angle);
    // The sliding panel sits 37 cm behind the entrance, as in hq21-door.
    const door = Math.hypot(room.entrance.x, room.entrance.z) + .37;
    const back = Math.hypot(room.back.x, room.back.z);
    const canvas = surface.canvas, g = canvas.getContext("2d");
    let active = true, video, frame, crop, encoding = false, decoding = false, next = 0;
    const projector = site.group.projector;
    let ctx, transport, pcm, laptop, left, right, source, sender, volume = 1;
    const paint = (image, w, h) => {
      const k = crop?.scale(canvas.width, canvas.height) ?? Math.min(canvas.width / w, canvas.height / h);
      g.fillStyle = "#050810";
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.drawImage(image, (canvas.width - w * k) / 2, (canvas.height - h * k) / 2, w * k, h * k);
      surface.version++;
    };
    let pending = 0;
    if (stream) {
      const mini = document.createElement("canvas");
      mini.width = 640; mini.height = 360;
      const small = mini.getContext("2d");
      const encode = async blob => {
        try {
          if (!active || !blob || blob.size > 49148) return;
          const message = new Uint8Array(blob.size + 4);
          new DataView(message.buffer).setUint32(0, 0x31564c42, true);
          message.set(new Uint8Array(await blob.arrayBuffer()), 4);
          if (active) send(message.buffer);
        } finally { encoding = false; }
      };
      // Crop once, before mirroring and relay. Framing changes also
      // repaint a paused tab, which may not deliver another video frame.
      const draw = now => {
        if (!active || !video.videoWidth || !video.videoHeight) return;
        paint(video, video.videoWidth, video.videoHeight);
        if (!BL.bedroomInteriors.preview && !encoding && now >= next) {
          next = now + 100;
          encoding = true;
          small.drawImage(canvas, 0, 0, 640, 360);
          mini.toBlob(encode, "image/jpeg", .62);
        }
      };
      const repaint = () => {
        draw(performance.now());
        clearTimeout(pending);
        if (!BL.bedroomInteriors.preview) pending = setTimeout(() => draw(performance.now()), 150);
      };
      const update = now => {
        if (!active) return;
        draw(now);
        frame = video.requestVideoFrameCallback(update);
      };
      video = document.createElement("video");
      video.muted = video.playsInline = true;
      crop = framing(video, repaint);
      video.srcObject = stream;
      frame = video.requestVideoFrameCallback(update);
      video.play().catch(() => { if (active) stop(); });
    }
    let signal = false;
    const listen = async () => {
      if (!ctx) return;
      if (ctx !== transport) await Promise.all([ctx.resume(), transport.resume()]);
      else await ctx.resume();
      if (active && laptop) status(stream && !signal ? "Audio ready. Waiting for sound from the tab." : "Audio follows open doors and windows.");
    };
    const startAudio = async () => {
      try {
        // Monitor the original capture locally. Only a host with a
        // different device rate needs a separate context for the relay.
        ctx = stream ? new AudioContext() : new AudioContext({ sampleRate: 48000 });
        transport = ctx.sampleRate === 48000 ? ctx : new AudioContext({ sampleRate: 48000 });
        listen().catch(() => { if (active) status("Use Enable audio to listen."); });
        await transport.audioWorklet.addModule("/bedroom-pcm.js");
        if (!active) return;
        pcm = new AudioWorkletNode(transport, "bedroom-pcm", {
          numberOfInputs: stream ? 1 : 0, numberOfOutputs: stream ? 0 : 1,
          outputChannelCount: stream ? [] : [2], channelCount: 2, channelCountMode: "explicit", processorOptions: { sender: !!stream } });
        if (stream) {
          source = ctx.createMediaStreamSource(stream);
          sender = transport === ctx ? source : transport.createMediaStreamSource(stream);
          sender.connect(pcm);
          pcm.port.onmessage = ({ data }) => {
            if (!active) return;
            if (!signal) {
              const samples = new Int16Array(data, 4);
              for (let i = 0; i < samples.length; i++) {
                if (Math.abs(samples[i]) < 32) continue;
                signal = true;
                status(ctx.state === "running" ? "Receiving tab audio. Sound follows open doors and windows." : "Use Enable audio to listen.");
                break;
              }
            }
            send(data);
            pcm.port.postMessage(data, [data]);
          };
        }
        // Keep the original stereo monitor intact on the laptop. Feed
        // one channel to each wall speaker after upmixing mono captures.
        const route = (input, channel) => {
          const speaker = ctx.createStereoPanner(), gain = ctx.createGain();
          gain.gain.value = 0;
          input.connect(speaker, channel);
          speaker.connect(gain).connect(ctx.destination);
          return { speaker, gain };
        };
        const monitor = source || pcm;
        laptop = route(monitor, 0);
        if (projector) {
          const stereo = ctx.createGain(), split = ctx.createChannelSplitter(2);
          stereo.channelCountMode = "explicit";
          stereo.channelCount = 2;
          monitor.connect(stereo).connect(split);
          left = route(split, 0);
          right = route(split, 1);
        }
        if (ctx.state !== "running" || transport.state !== "running") status("Use Enable audio to listen.");
        else if (stream && !signal) status("Audio ready. Waiting for sound from the tab.");
      } catch {
        if (active) status("Tab audio unavailable. Check the local site build and tab audio setting.");
      }
    };
    const point = { x: 0, y: 0, z: 0 }, ear = { x: 0, y: 0, z: 0 };
    const place = (output, world, camera, wall, t) => {
      point.x = world[12]; point.y = world[13]; point.z = world[14];
      const through = site.gates ? BL.mainRoom.transmission?.(point, ear) ?? 0 : 0;
      let dx = point.x - ear.x, dz = point.z - ear.z;
      let distance = Math.hypot(dx, dz);
      const beyond = Math.min(10, Math.max(0, distance - 2));
      // In the hall or beyond the glass the opening is the apparent source.
      // Measure the eight-metre listening radius from that same opening.
      let outside = 0;
      if (through && !site.gates.contains(ear)) {
        const opening = ear.x * s - ear.z * c >= back ? back : door;
        dx = opening * s - ear.x;
        dz = -opening * c - ear.z;
        distance = Math.hypot(dx, dz);
        outside = Math.min(1, distance / 8);
      }
      const fx = camera.target.x - camera.position.x, fz = camera.target.z - camera.position.z;
      const norm = Math.max(.001, distance * Math.hypot(fx, fz));
      const local = BL.sound.muted ? 0 : BL.sound.master * volume;
      const pan = BL.math.clamp((dz * fx - dx * fz) / norm, -1, 1);
      const spatial = wall ? 1 : .012 * beyond + .75 * outside;
      const fade = 1 - outside * outside * (3 - 2 * outside);
      output.speaker.pan.setTargetAtTime(pan * spatial, t, .035);
      const level = local * through * (1 - .01 * beyond) * fade;
      output.gain.gain.setTargetAtTime(wall ? level * Math.SQRT1_2 : level, t, .035);
    };
    let projecting = false;
    const update = (camera, listener, feet, screen) => {
      if (!laptop || ctx.state !== "running") return;
      const t = ctx.currentTime;
      ear.x = listener.x; ear.y = feet + 1.45; ear.z = listener.z;
      const on = !!projector?.on;
      if (projecting !== on) {
        projecting = on;
        if (projecting) laptop.gain.gain.setTargetAtTime(0, t, .035);
        else {
          left.gain.gain.setTargetAtTime(0, t, .035);
          right.gain.gain.setTargetAtTime(0, t, .035);
        }
      }
      if (projecting) {
        place(left, projector.left.world, camera, true, t);
        place(right, projector.right.world, camera, true, t);
      } else place(laptop, screen, camera, false, t);
    };
    let pictures = 0;
    const packet = async (data, magic) => {
      if (stream) return;
      if (magic === 0x31414c42) {
        if (data.byteLength === 16388 && pcm && ctx.state === "running") pcm.port.postMessage(data, [data]);
        return;
      }
      if (decoding) return;
      const generation = pictures;
      decoding = true;
      try {
        const image = await createImageBitmap(new Blob([new Uint8Array(data, 4)], { type: "image/jpeg" }));
        if (active && generation === pictures && image.width === 640 && image.height === 360) paint(image, 640, 360);
        image.close();
      } catch { /* The next frame is independently decodable. */ }
      finally { decoding = false; }
    };
    const dispose = () => {
      active = false;
      crop?.dispose(); clearTimeout(pending);
      if (video) { video.cancelVideoFrameCallback(frame); video.pause(); video.srcObject = null; video.remove(); }
      if (stream) for (const track of stream.getTracks()) { track.onended = null; track.stop(); }
      pcm?.port.close();
      source?.disconnect();
      if (sender !== source) sender?.disconnect();
      if (transport !== ctx) transport?.close();
      pcm?.disconnect();
      ctx?.close();
    };
    return { video, crop, update, packet, dispose, startAudio, listen, discardPicture: () => { pictures++; }, volume: value => { volume = value; } };
  };
  BL.bedroomTab = { select, create };
})();
