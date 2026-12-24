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

  const create = (site, surface, stream, send, stop, status) => {
    const room = site.room, s = Math.sin(room.angle), c = Math.cos(room.angle);
    // The sliding panel sits 37 cm behind the entrance, as in hq21-door.
    const door = Math.hypot(room.entrance.x, room.entrance.z) + .37;
    const back = Math.hypot(room.back.x, room.back.z);
    const canvas = surface.canvas, g = canvas.getContext("2d");
    let active = true, video, frame, encoding = false, decoding = false, next = 0;
    const projector = site.group.projector;
    let ctx, transport, pcm, laptop, left, right, source, sender, volume = 1;
    const paint = (image, w, h) => {
      const k = Math.min(canvas.width / w, canvas.height / h);
      g.fillStyle = "#050810";
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.drawImage(image, (canvas.width - w * k) / 2, (canvas.height - h * k) / 2, w * k, h * k);
      surface.version++;
    };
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
      const update = now => {
        if (!active) return;
        if (video.videoWidth && video.videoHeight) {
          paint(video, video.videoWidth, video.videoHeight);
          if (!BL.bedroomInteriors.preview && !encoding && now >= next) {
            next = now + 100;
            encoding = true;
            small.drawImage(canvas, 0, 0, 640, 360);
            mini.toBlob(encode, "image/jpeg", .62);
          }
        }
        frame = video.requestVideoFrameCallback(update);
      };
      video = document.createElement("video");
      video.muted = video.playsInline = true;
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
      if (video) { video.cancelVideoFrameCallback(frame); video.pause(); video.srcObject = null; video.remove(); }
      if (stream) for (const track of stream.getTracks()) { track.onended = null; track.stop(); }
      pcm?.port.close();
      source?.disconnect();
      if (sender !== source) sender?.disconnect();
      if (transport !== ctx) transport?.close();
      pcm?.disconnect();
      ctx?.close();
    };
    return { video, update, packet, dispose, startAudio, listen, discardPicture: () => { pictures++; }, volume: value => { volume = value; } };
  };
  BL.bedroomTab = { select, create };
})();
