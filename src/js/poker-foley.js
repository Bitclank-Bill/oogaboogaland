// The approved CC0 recordings. Hosted pages fetch same-origin hashed MP3s; the portable page carries the same bytes.
// Gain/pan voices are fixed at creation. Web Audio's one-shot sources alone are replaced on playback, bounded by
// the voice count and disconnected on end. Late loads never replay missed events, and disposal aborts every fetch.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const TABLE = ["riffle", "card", "chip", "bet", "check", "fold", "turn", "alert", "bank", "expired", "allin", "win", "pot"];
  const LEVEL = { riffle: .8, card: .8, chip: .65, bet: .8, check: .8, fold: .8, turn: .85,
    alert: .8, bank: .85, expired: .8, allin: .9, win: .9, pot: .8, room: 1 };
  const create = (ctx, destination, ambience = false) => {
    const buffers = Object.create(null), controllers = new Set(), voices = [];
    let disposed = false, loading = null;
    for (let i = 0; i < (ambience ? 1 : 10); i++) {
      const gain = ctx.createGain(), pan = ctx.createStereoPanner();
      gain.connect(pan); pan.connect(destination);
      voices.push({ gain, pan, source: null, key: "" });
    }
    const release = voice => {
      const source = voice.source;
      if (!source) return;
      voice.source = null; voice.key = ""; source.onended = null;
      try { source.stop(); } catch { /* already ended */ }
      source.disconnect();
    };
    const stop = () => { for (const voice of voices) release(voice); };
    const load = async key => {
      if (buffers[key] || disposed) return;
      const data = BL.pokerFoleyData, value = data.clips[key];
      let bytes;
      if (data.external) {
        const controller = new AbortController(); controllers.add(controller);
        const timer = setTimeout(() => controller.abort(), 15000);
        try {
          const response = await fetch(value, { signal: controller.signal, credentials: "omit" });
          if (!response.ok) throw new Error("Poker recording unavailable");
          bytes = await response.arrayBuffer();
        } finally { clearTimeout(timer); controllers.delete(controller); }
      } else {
        const raw = atob(value), array = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) array[i] = raw.charCodeAt(i);
        bytes = array.buffer;
      }
      if (disposed) return;
      const buffer = await ctx.decodeAudioData(bytes);
      if (!disposed) buffers[key] = buffer;
    };
    const prepare = () => {
      if (disposed) return Promise.resolve(false);
      if (!loading) loading = Promise.resolve().then(() => BL.deferred.load("poker-foley")).then(() => {
        if (!disposed) return Promise.all((ambience ? ["room"] : TABLE).map(load));
      }).then(() => !disposed).catch(error => { loading = null; throw error; });
      return loading;
    };
    // Reserve one voice for the clock and another for all-in/win, so neither can be swallowed by a busy pot.
    // A new clock stage stops the preceding tick/knock. No queue: a late card should remain silent.
    const play = (key, alert = false, pan = 0) => {
      if (disposed || ctx.state !== "running" || !buffers[key]) return false;
      const important = !ambience && (key === "allin" || key === "win");
      if (alert) release(voices[8]);
      if (important) release(voices[9]);
      const first = alert ? 8 : important ? 9 : 0, end = ambience ? 1 : alert ? 9 : important ? 10 : 8;
      for (let i = first; i < end; i++) {
        const voice = voices[i];
        if (voice.source) continue;
        const source = ctx.createBufferSource();
        source.buffer = buffers[key]; source.loop = ambience;
        voice.gain.gain.setValueAtTime(LEVEL[key], ctx.currentTime);
        voice.pan.pan.setValueAtTime(pan, ctx.currentTime);
        source.connect(voice.gain); voice.source = source; voice.key = key;
        source.onended = () => { if (voice.source === source) { voice.source = null; voice.key = ""; } source.disconnect(); };
        source.start();
        return true;
      }
      return false;
    };
    return { prepare, play, stop, stopAlerts(keepExpired = false) {
      if (!ambience && (!keepExpired || voices[8].key !== "expired")) release(voices[8]);
    }, dispose() {
      disposed = true;
      for (const controller of controllers) controller.abort();
      controllers.clear(); stop();
      for (const voice of voices) { voice.gain.disconnect(); voice.pan.disconnect(); }
      for (const key of Object.keys(buffers)) delete buffers[key];
    } };
  };
  BL.pokerFoley = { create };
})();
