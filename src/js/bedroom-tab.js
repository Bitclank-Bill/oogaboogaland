// Browser-selected tabs only. The host paints its native video straight to
// the laptop. Visitors receive independent 640x360 pictures, so joining does
// not depend on a previous keyframe. Audio uses a separate gated channel.
(() => {
  "use strict";
  const BL = window.BL;
  const select = async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) throw Error("Share a tab in desktop Chrome.");
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: { displaySurface: "browser", width: { ideal: 1280 }, frameRate: { max: 30 } },
      audio: { suppressLocalAudioPlayback: true }, selfBrowserSurface: "exclude",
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
    let ctx, transport, pcm, direct, gain, speaker, filter, source, sender, volume = 1;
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
          if (!encoding && now >= next) {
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
      if (stream) await Promise.all([ctx.resume(), transport.resume()]);
      else await ctx.resume();
      if (active && gain) status(stream && !signal ? "Audio ready. Waiting for sound from the tab." : "Audio follows open doors and windows.");
    };
    const startAudio = async () => {
      try {
        // Keep the host's original channels and device rate independent of
        // the mono 24 kHz relay. A visitor only needs the relay context.
        transport = new AudioContext({ sampleRate: 24000 });
        ctx = stream ? new AudioContext() : transport;
        listen().catch(() => { if (active) status("Use Enable audio to listen."); });
        await transport.audioWorklet.addModule("/bedroom-pcm.js");
        if (!active) return;
        pcm = new AudioWorkletNode(transport, "bedroom-pcm", {
          numberOfInputs: stream ? 1 : 0, numberOfOutputs: stream ? 0 : 1,
          channelCount: 1, channelCountMode: "explicit", processorOptions: { sender: !!stream } });
        if (stream) {
          source = ctx.createMediaStreamSource(stream);
          sender = transport.createMediaStreamSource(stream);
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
        filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.channelCount = 1;
        filter.channelCountMode = "explicit";
        speaker = ctx.createPanner();
        speaker.panningModel = "HRTF";
        speaker.rolloffFactor = 0;
        gain = ctx.createGain();
        gain.gain.value = 0;
        // Keep received media out of the island's outgoing soundscape mix.
        const input = source || pcm;
        direct = ctx.createGain();
        direct.gain.value = 0;
        input.connect(direct).connect(ctx.destination);
        input.connect(filter).connect(speaker).connect(gain).connect(ctx.destination);
        if (ctx.state !== "running" || transport.state !== "running") status("Use Enable audio to listen.");
        else if (stream && !signal) status("Audio ready. Waiting for sound from the tab.");
      } catch {
        if (active) status("Tab audio unavailable. Check the local site build and tab audio setting.");
      }
    };
    const point = { x: 0, y: 0, z: 0 }, ear = { x: 0, y: 0, z: 0 };
    const update = (camera, listener, feet, screen) => {
      if (!gain || ctx.state !== "running") return;
      point.x = screen[12]; point.y = screen[13]; point.z = screen[14];
      ear.x = listener.x; ear.y = feet + 1.45; ear.z = listener.z;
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
      const t = ctx.currentTime;
      speaker.positionX.setTargetAtTime((dz * fx - dx * fz) / norm, t, .035);
      speaker.positionZ.setTargetAtTime(-(dx * fx + dz * fz) / norm, t, .035);
      filter.frequency.setTargetAtTime(800 + 10500 * through, t, .035);
      const local = BL.sound.muted ? 0 : BL.sound.master * volume;
      // Keep most of the original stereo mix across the room. Bring out
      // direction outside and ease to silence before the relay cuts off.
      const spatial = .012 * beyond + .75 * outside;
      const fade = 1 - outside * outside * (3 - 2 * outside);
      const level = local * through * (1 - .01 * beyond) * fade;
      direct.gain.setTargetAtTime(level * (1 - spatial), t, .035);
      gain.gain.setTargetAtTime(level * spatial, t, .035);
    };
    let pictures = 0;
    const packet = async (data, magic) => {
      if (stream) return;
      if (magic === 0x31414c42) {
        if (pcm && ctx.state === "running") pcm.port.postMessage(data, [data]);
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
      if (video) { video.cancelVideoFrameCallback(frame); video.pause(); video.srcObject = null; }
      if (stream) for (const track of stream.getTracks()) { track.onended = null; track.stop(); }
      pcm?.port.close();
      source?.disconnect();
      sender?.disconnect();
      if (transport !== ctx) transport?.close();
      pcm?.disconnect();
      ctx?.close();
    };
    return { update, packet, dispose, startAudio, listen, discardPicture: () => { pictures++; }, volume: value => { volume = value; } };
  };
  BL.bedroomTab = { select, create };
})();
