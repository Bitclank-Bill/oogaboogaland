// The Worker grants the controls. A desk, a login or an editor preview
// alone never opens the source picker. One nearby pilot room per island.
(() => {
  "use strict";
  const BL = window.BL;
  let send = null, visit = null;
  const mount = site => {
    const stage = document.getElementById("stage"), screen = site.group.laptop;
    const surface = screen.geometry.imageSurface, canvas = surface.canvas, projector = site.group.projector;
    const write = (op, extra) => send?.(JSON.stringify({ t: "laptop", key: site.key, op, ...extra }));
    const element = (parent, tag, text) => {
      const node = document.createElement(tag);
      if (text) node.textContent = text;
      parent.append(node);
      return node;
    };
    const button = (parent, title, click) => {
      const node = element(parent, "button", title);
      node.type = "button"; node.onclick = click;
      return node;
    };
    const panel = element(stage, "aside");
    panel.className = "bedroom-media";
    panel.setAttribute("aria-label", "Bedroom laptop");
    panel.hidden = true;
    const header = element(panel, "header"), body = element(panel, "section");
    body.hidden = true;
    const toggle = button(header, "Laptop", () => {
      body.hidden = !body.hidden;
      toggle.setAttribute("aria-expanded", String(!body.hidden));
      if (!body.hidden && controls && !media) link.focus();
    });
    toggle.setAttribute("aria-expanded", "false");
    const summary = element(header, "small");
    const status = element(body, "p");
    status.setAttribute("role", "status");
    const note = text => { status.textContent = text; };
    let controls, link, end, project, seek, stream, tab, youtube, media, at, level, owner = false;
    let picking = 0, disposed = false, nearby = false, closeTimer, responseAt = Date.now();
    const sound = element(body, "section"), row = element(sound, "div");
    sound.className = "bedroom-volume";
    const levelText = element(row, "span");
    button(row, "Enable audio", () => tab?.listen().catch(() => note("Chrome could not resume laptop audio.")));
    const volume = element(sound, "input");
    volume.type = "range"; volume.min = 0; volume.max = 100; volume.value = 70;
    volume.setAttribute("aria-label", "Laptop volume");
    volume.oninput = () => {
      levelText.textContent = "Volume " + volume.value + "%";
      tab?.volume(volume.valueAsNumber / 100);
    };
    volume.oninput();
    // The owner frames the picture sent to both room displays and guests.
    // Fullscreen fit below is a local choice and never changes that picture.
    const framing = element(body, "section");
    const framingRow = element(framing, "div");
    let fill = true;
    const sizing = button(framingRow, "Fit entire tab", () => {
      fill = !fill;
      sizePicture();
    });
    const zoomText = element(framingRow, "span");
    const zoom = element(framing, "input");
    zoom.type = "range"; zoom.min = 100; zoom.max = 200; zoom.value = 100;
    zoom.setAttribute("aria-label", "Extra zoom on room screens");
    const sizePicture = () => {
      sizing.textContent = fill ? "Fit entire tab" : "Fill video";
      zoom.hidden = zoomText.hidden = !fill;
      zoomText.textContent = "Zoom " + zoom.value + "%";
      tab.crop.set(fill, fill ? zoom.valueAsNumber / 100 : 1);
    };
    zoom.oninput = sizePicture;
    // The host can show the source directly, without baking the desk's
    // 16:9 padding into fullscreen. The video stays muted in both views.
    const viewer = element(stage, "div");
    viewer.className = "bedroom-screen";
    viewer.append(canvas);
    const bar = element(viewer, "div");
    const fit = button(bar, "Fit picture", () => {
      const fitted = viewer.classList.toggle("fitted");
      fit.textContent = fitted ? "Fill screen" : "Fit picture";
    });
    const exit = () => {
      if (document.fullscreenElement === viewer) document.exitFullscreen().catch(() => {});
    };
    button(bar, "Exit fullscreen", exit);
    const full = button(body, "Fullscreen", () => {
      viewer.classList.remove("fitted");
      fit.textContent = "Fit picture";
      if (tab?.video && !tab.video.isConnected) viewer.insertBefore(tab.video, bar);
      viewer.requestFullscreen().catch(() => note("Fullscreen unavailable in this browser."));
    });
    const rejoin = button(body, "Sync to room", () => youtube?.join());
    const release = () => {
      clearTimeout(closeTimer);
      if (stream) for (const track of stream.getTracks()) { track.onended = null; track.stop(); }
      stream = null;
    };
    const clearPicture = () => {
      exit();
      BL.bedroomLaptop.sunset(canvas.getContext("2d"), canvas.width, canvas.height);
      surface.version++;
    };
    const reset = () => {
      tab?.dispose(); youtube?.dispose();
      tab = youtube = media = null;
      if (projector) projector.nativePlayer = false;
      clearPicture();
    };
    const stop = () => {
      picking++;
      write("stop");
      release(); reset();
      note("Playback stopped.");
      render();
    };
    const choose = async () => {
      const token = ++picking;
      note("Choose a Chrome tab and enable tab audio.");
      try {
        const selected = await BL.bedroomTab.select();
        if (disposed || !owner || token !== picking || media) {
          for (const track of selected.getTracks()) track.stop();
          return;
        }
        stream = selected;
        const track = stream.getVideoTracks()[0];
        track.onended = () => { if (stream === selected) stop(); };
        if (track.readyState !== "live") { stop(); return; }
        write("tab", { audio: !!stream.getAudioTracks().length });
        closeTimer = setTimeout(() => { stop(); note("No confirmation from the room. Try again."); }, 6000);
        render();
      } catch (error) {
        if (!disposed && owner && token === picking) note(error.name === "NotAllowedError" ? "Sharing cancelled." : error.message);
      }
    };
    const ownerControls = () => {
      if (projector) project = button(body, "", () => write("project", { on: !projector.on }));
      controls = element(body, "section");
      const form = element(controls, "form");
      link = element(form, "input");
      link.placeholder = "Paste a YouTube link";
      link.setAttribute("aria-label", link.placeholder);
      link.autocomplete = "off"; link.maxLength = 2048;
      element(form, "button", "Play");
      form.onsubmit = event => {
        event.preventDefault();
        const value = BL.bedroomYoutube.parse(link.value.trim());
        if (!value) { note("Paste a YouTube video link, including the video ID."); return; }
        picking++;
        write("youtube", value);
        link.value = "";
        link.blur();
      };
      button(controls, "Share browser tab", choose);
      element(controls, "small", "People in this room can watch. Nearby players may hear tab audio through an open door or window. Share only what you intend everyone here to see.");
      seek = element(body, "form");
      const time = element(seek, "input");
      time.type = "number"; time.min = 0; time.max = 604800; time.required = true;
      time.placeholder = "Seconds"; time.setAttribute("aria-label", "Seek everyone to time in seconds");
      element(seek, "button", "Seek everyone");
      seek.onsubmit = event => {
        event.preventDefault();
        if (youtube) write("youtube", { id: media.id, start: time.valueAsNumber });
      };
      end = button(header, "Stop", stop);
    };
    const render = () => {
      panel.hidden = !media && !stream && !(owner && (nearby || projector?.on));
      if (project) {
        project.textContent = projector.on ? "Turn projector off" : "Turn projector on";
        project.setAttribute("aria-pressed", String(projector.on));
      }
      toggle.textContent = media ? youtube ? "YouTube" : level === 1 ? "Laptop audio" : "Live tab" : "Laptop";
      if (controls) {
        controls.hidden = !!(media || stream);
        end.hidden = !media && !stream;
        seek.hidden = !youtube;
      }
      framing.hidden = !owner || !tab?.crop;
      full.hidden = !tab || level !== 2 || !viewer.requestFullscreen;
      sound.hidden = !tab || !media.audio;
      rejoin.hidden = !youtube;
    };
    const receive = msg => {
      if (msg.key !== site.key || disposed) return;
      responseAt = Date.now();
      if (msg.error) { release(); note("The room could not confirm your desk. Try again."); render(); return; }
      if (projector) projector.on = !!msg.projecting;
      if (msg.owner !== owner) {
        owner = msg.owner;
        if (owner) ownerControls();
        else {
          picking++; release();
          controls.remove(); end.remove(); seek.remove(); project?.remove();
          controls = link = end = seek = project = null;
          body.hidden = true;
          toggle.setAttribute("aria-expanded", "false");
        }
      }
      summary.textContent = owner && msg.media ? msg.viewers + " watching · " + msg.listeners + " outside" : "";
      // Crossing an open threshold changes picture access. Keep the same
      // listener and its playback permission while the audio remains live.
      if (tab && !stream && at === msg.at && msg.media?.op === "tab" && level !== msg.level) {
        level = msg.level;
        if (level === 1) { tab.discardPicture(); clearPicture(); }
      } else if (at !== msg.at || level !== msg.level || !!msg.media !== !!media) {
        if (media) reset();
        at = msg.at; level = msg.level; media = msg.media;
        note("");
        if (media?.op === "tab") {
          clearTimeout(closeTimer);
          if (owner && !stream) { stop(); return; }
          tab = BL.bedroomTab.create(site, surface, stream, send, stop, note);
          if (tab.crop) {
            fill = true;
            zoom.value = 100;
            sizePicture();
          }
          tab.volume(volume.value / 100);
          if (media.audio) tab.startAudio();
          note(media.audio ? "Audio follows open doors and windows." : "No audio track. Share again with tab audio enabled.");
        } else if (media?.op === "youtube") {
          youtube = BL.bedroomYoutube.create(stage, media, at);
          if (projector) projector.nativePlayer = true;
          note(owner ? "Use Seek everyone for shared changes. Share a tab for mirrored video and spatial audio." :
            "Player controls are local. Sync to room rejoins the shared timeline.");
        }
      }
      render();
    };
    const step = (camera, p, feet) => {
      const close = Math.hypot(screen.world[12] - p.x, screen.world[14] - p.z) < (projector ? 4.5 : 3.5);
      if (nearby !== close) {
        nearby = close;
        render();
      }
      if (tab) tab.update(camera, p, feet, screen.world);
      if (youtube) youtube.update(camera, projector?.image.visible ? projector.image.world : screen.world);
    };
    const dispose = () => {
      disposed = true;
      if (projector) projector.on = false;
      clearInterval(refresh);
      window.removeEventListener("pagehide", leave);
      write("leave");
      release(); reset();
      panel.remove(); viewer.remove(); canvas.remove();
    };
    const refresh = setInterval(() => {
      if (Date.now() - responseAt > 12000) { leave(); return; }
      write("watch");
    }, 3000);
    window.addEventListener("pagehide", leave);
    write("watch");
    return { site, receive, step, dispose, packet: (data, magic) => {
      if (level === 2 || magic === 0x31414c42) tab?.packet(data, magic);
    } };
  };
  const leave = () => { visit?.dispose(); visit = null; };
  const step = (site, camera, p, feet) => {
    if (!send) return;
    // The longest approach is 11.63 m from the centre, plus 8 m of hall audio.
    if (!site || feet < site.room.floor - .2 || feet > site.room.ceiling ||
        Math.hypot(p.x - site.room.x, p.z - site.room.z) > 20) { leave(); return; }
    if (visit?.site !== site) { leave(); visit = mount(site); }
    visit.step(camera, p, feet);
  };
  BL.bedroomMedia = { step, leave, connect: fn => { leave(); send = fn; },
    receive: msg => visit?.receive(msg), packet: (data, magic) => visit?.packet(data, magic) };
})();
