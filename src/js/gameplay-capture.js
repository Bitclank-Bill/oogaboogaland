// The director hands over only its just-rendered scene. The overlay and the document never enter the encoder.
// Closing a privacy gate destroys the stream. A new stream requires another explicit host gesture.
(() => {
  "use strict";
  const BL = window.BL;
  let safe = false, current = null;
  const pause = () => {
    safe = false;
    if (current) current.pause();
  };
  const frame = (scene, canvas, drawn) => {
    const scope = BL.outdoorScope.state.scope;
    safe = !document.hidden && (BL.net.state.room === "live" || BL.chatCall.fixture) &&
      (scene.id === "hub" && scope === "main" || scene.id === "dsb" && scope === "dsb" ||
       scene.id === "poker" && scene.gameplayPublic === true);
    if (!current) return;
    if (!safe || !drawn) return pause();
    current.draw(canvas);
  };
  const open = (blocked) => {
    if (!safe || current) throw Error("Gameplay paused");
    const canvas = document.createElement("canvas"), context = canvas.getContext("2d", { alpha: false });
    const stream = canvas.captureStream(30), picture = stream.getVideoTracks()[0];
    if (!context || !picture) { picture?.stop(); throw Error("Capture unavailable"); }
    let sound;
    try { sound = BL.sound.soundscape(); }
    catch (error) { picture.stop(); throw error; }
    stream.addTrack(sound.track);
    let last = -Infinity, height = 720;
    const close = () => {
      if (current !== capture) return;
      current = null;
      picture.enabled = false;
      picture.stop();
      sound.close();
      canvas.width = canvas.height = 1;
    };
    const capture = {
      stream, close, pause() { close(); blocked(); },
      mute(on) { sound.track.enabled = !on; },
      lower() { height = 360; },
      draw(source) {
        const now = performance.now();
        if (now - last < 1000 / 30 - 1) return;
        last = now;
        const w = source.width, h = source.height;
        if (!w || !h) return pause();
        const scale = Math.min(1, height / Math.min(w, h), height * 16 / 9 / Math.max(w, h));
        const width = Math.max(2, Math.round(w * scale / 2) * 2), rows = Math.max(2, Math.round(h * scale / 2) * 2);
        if (canvas.width !== width || canvas.height !== rows) { canvas.width = width; canvas.height = rows; }
        try { context.drawImage(source, 0, 0, width, rows); } catch { pause(); }
      }
    };
    current = capture;
    return capture;
  };
  BL.gameplayCapture = { frame, open, pause, get safe() { return safe; } };
})();
