// The Worker grants the controls. A desk, a login or an editor preview
// alone never opens the source picker. One nearby pilot room per island.
(() => {
  "use strict";
  const BL = window.BL;
  let send = null, visit = null;
  const mount = (site, showMedia) => {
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
    // The HQ room card owns the menu and keeps the live controls when folded.
    const panel = document.createElement("nav"), live = document.createElement("div");
    panel.className = "bedroom-media slab";
    panel.setAttribute("aria-label", "Room media");
    live.className = "bedroom-live";
    const menu = { panel, live, room: site.room };
    const summary = element(live, "small"), heading = element(panel, "strong", "Laptop");
    const body = element(panel, "div");
    body.className = "bedroom-playback";
    const status = element(body, "p");
    status.setAttribute("role", "status");
    const note = text => { status.textContent = text; };
    let controls, end, project, seek, stream, tab, youtube, media, at, level, owner = false;
    let picking = 0, disposed = false, closeTimer, responseAt = Date.now();
    const sound = element(body, "section"), row = element(sound, "div");
    sound.className = "bedroom-volume";
    const levelText = element(row, "span");
    button(row, "Enable audio", () => tab?.listen().catch(() => note("Could not resume shared audio.")));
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
    const sizing = button(framingRow, "Fit entire picture", () => {
      fill = !fill;
      sizePicture();
    });
    const zoomText = element(framingRow, "span");
    const zoom = element(framing, "input");
    zoom.type = "range"; zoom.min = 100; zoom.max = 200; zoom.value = 100;
    zoom.setAttribute("aria-label", "Extra zoom on room screens");
    const sizePicture = () => {
      sizing.textContent = fill ? "Fit entire picture" : "Fill video";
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
      const fitted = !tab.crop || !fill;
      viewer.classList.toggle("fitted", fitted);
      fit.textContent = fitted ? "Fill screen" : "Fit picture";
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
      note("Choose a tab, window or screen. Include audio if offered.");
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
        // All capture types use the same channel. No window titles or
        // display identifiers are sent to the room.
        const audio = stream.getAudioTracks()[0];
        write("tab", { audio: audio?.readyState === "live" });
        closeTimer = setTimeout(() => { stop(); note("No confirmation from the room. Try again."); }, 6000);
        render();
      } catch (error) {
        if (!disposed && owner && token === picking) note(error.name === "NotAllowedError" || error.name === "AbortError" ?
          "Sharing cancelled or permission denied." : error.message);
      }
    };
    const ownerControls = () => {
      if (projector) project = button(body, "", () => write("project", { on: !projector.on }));
      controls = element(body, "section");
      const form = element(controls, "form");
      const link = element(form, "input");
      link.placeholder = "Paste a YouTube link";
      link.setAttribute("aria-label", link.placeholder);
      link.autocomplete = "off"; link.maxLength = 2048;
      element(form, "button", "Play").className = "primary";
      form.onsubmit = event => {
        event.preventDefault();
        const value = BL.bedroomYoutube.parse(link.value.trim());
        if (!value) { note("Paste a YouTube video link, including the video ID."); return; }
        picking++;
        write("youtube", value);
        link.value = "";
        link.blur();
      };
      const share = button(controls, "Share screen", choose);
      share.disabled = !navigator.mediaDevices?.getDisplayMedia;
      element(controls, "small", share.disabled ? "Screen sharing is unavailable in this browser. You can still paste a YouTube link." :
        "Choose a tab, window or screen. Include audio if offered. Everyone in the room can watch. Nearby players can hear through open doors and windows. Check for notifications and sound from other apps.");
      seek = element(body, "form");
      const time = element(seek, "input");
      time.type = "number"; time.min = 0; time.max = 604800; time.required = true;
      time.placeholder = "Seconds"; time.setAttribute("aria-label", "Seek everyone to time in seconds");
      element(seek, "button", "Seek everyone");
      seek.onsubmit = event => {
        event.preventDefault();
        if (youtube) write("youtube", { id: media.id, start: time.valueAsNumber });
      };
      end = button(live, "Stop", stop);
    };
    const render = () => {
      live.hidden = !owner || !media && !stream;
      heading.textContent = media ? youtube ? "YouTube" : level === 1 ? "Laptop audio" : "Screen share" : "Laptop";
      if (project) {
        project.textContent = projector.on ? "Turn projector off" : "Turn projector on";
        project.setAttribute("aria-pressed", String(projector.on));
      }
      if (controls) {
        controls.hidden = !!(media || stream);
        seek.hidden = !youtube;
      }
      framing.hidden = !owner || !tab?.crop;
      full.hidden = !tab || level !== 2 || !viewer.requestFullscreen;
      sound.hidden = !tab || !media.audio;
      volume.hidden = levelText.hidden = !tab?.monitor;
      rejoin.hidden = !youtube;
      showMedia(owner || media ? menu : null);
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
          controls = end = seek = project = null;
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
            fill = tab.browser;
            zoom.value = 100;
            sizePicture();
          }
          tab.volume(volume.value / 100);
          if (media.audio) tab.startAudio();
          else note(owner ? "Sharing video only. To include sound, share again and enable audio if offered." : "The host is sharing video only.");
        } else if (media?.op === "youtube") {
          youtube = BL.bedroomYoutube.create(stage, media, at);
          if (projector) projector.nativePlayer = true;
          note(owner ? "Use Seek everyone for shared changes. Use Share screen for mirrored video and spatial audio." :
            "Player controls are local. Sync to room rejoins the shared timeline.");
        }
      }
      render();
    };
    const step = (camera, p, feet) => {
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
      showMedia(null); viewer.remove(); canvas.remove();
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
  const step = (site, camera, p, feet, showMedia) => {
    if (!send) return;
    // The longest approach is 11.63 m from the centre, plus 8 m of hall audio.
    if (!site || feet < site.room.floor - .2 || feet > site.room.ceiling ||
        Math.hypot(p.x - site.room.x, p.z - site.room.z) > 20) { leave(); return; }
    if (visit?.site !== site) { leave(); visit = mount(site, showMedia); }
    visit.step(camera, p, feet);
  };
  BL.bedroomMedia = { step, leave, connect: fn => { leave(); send = fn; },
    receive: msg => visit?.receive(msg), packet: (data, magic) => visit?.packet(data, magic) };
})();
