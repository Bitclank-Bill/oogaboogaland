// One page-wide lane for hosted and live personal bodies. A read owns its slot
// through verification, including the JSON fallback. Only the current ticket
// for a handle may hand its result to the registry.
(() => {
  "use strict";
  const BL = window.BL;
  const memory = window.navigator?.deviceMemory;
  const small = memory > 0 ? memory < 8 : !!window.matchMedia?.("(pointer: coarse)").matches;
  const READS = small ? 1 : 2, MAX_WAITING = 384; // startup cast plus players met
  const waiting = [], jobs = new Map(), turns = [];
  let active = 0, frame = false;
  // A view is a short-lived hint, never a retained reference to a scene or a body.
  const views = new Map();
  const view = (handle, visible, position, eye) => {
    const item = views.get(handle);
    if (!item) return;
    item.until = visible ? Date.now() + 500 : 0;
    item.distance = eye ? Math.hypot(position.x - eye.x, position.z - eye.z) : 0;
  };
  const priority = (handle, now, own) => {
    if (handle === own) return -1;
    const item = views.get(handle);
    return item?.until > now ? item.distance : Infinity;
  };
  const next = queue => {
    const now = Date.now(), own = BL.net?.ownCharacter?.()?.handle;
    let best = 0, score = Infinity;
    for (let i = 0; i < queue.length; i++) {
      const p = priority(queue[i].handle, now, own);
      if (p < score) { best = i; score = p; }
    }
    return queue.splice(best, 1)[0];
  };

  // A burst of completed fetches must not unpack and rebuild the whole cast
  // in the same frame. Waiting for a turn also backpressures the downloads.
  const step = () => {
    frame = false;
    if (turns.length) next(turns).resume();
    if (turns.length) tick();
  };
  const tick = () => {
    if (!frame) { frame = true; window.requestAnimationFrame(step); }
  };
  const turn = job => {
    if (job.signal.aborted) throw job.signal.reason;
    if (!window.requestAnimationFrame) return;
    return new Promise(resolve => { job.resume = resolve; turns.push(job); tick(); });
  };
  const cancel = (handle, keep) => {
    const job = jobs.get(handle);
    if (!job || job.digest === keep) return;
    jobs.delete(handle);
    job.controller.abort();
    const i = waiting.indexOf(job), t = turns.indexOf(job);
    if (i >= 0) waiting.splice(i, 1);
    if (t >= 0) { turns.splice(t, 1); job.resume(); }
    job.resolve(null);
  };
  const run = async job => {
    active++;
    try {
      const data = await BL.characterBaked.read(job.pack, job.json, job.expected, job.digest, job);
      if (data && !job.signal.aborted) await turn(job);
      job.resolve(job.signal.aborted ? null : data);
    } catch (error) {
      if (!job.signal.aborted) job.reject(error);
    } finally {
      if (jobs.get(job.handle) === job) jobs.delete(job.handle);
      active--;
      pump();
    }
  };
  const pump = () => {
    while (active < READS && waiting.length) run(next(waiting));
  };
  const request = (pack, json, expected, digest) => {
    const handle = expected.handle;
    cancel(handle, digest);
    if (jobs.has(handle)) return jobs.get(handle).promise;
    if (waiting.length >= MAX_WAITING) return Promise.resolve(null);
    if (!views.has(handle)) views.set(handle, { until: 0, distance: 0 });
    const controller = new AbortController();
    const job = { handle, digest, pack, json, expected, controller, signal: controller.signal };
    job.promise = new Promise((resolve, reject) => { job.resolve = resolve; job.reject = reject; });
    jobs.set(handle, job);
    waiting.push(job);
    pump();
    return job.promise;
  };
  const forget = handle => { cancel(handle); views.delete(handle); };
  const stats = () => ({ active, waiting: waiting.length, turns: turns.length, reads: READS });
  BL.characterLoads = { request, cancel, turn, forget, view, stats };
})();
