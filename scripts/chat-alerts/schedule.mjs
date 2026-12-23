// One short, serialized invocation per minute. No sleeping CI job or island cron.
import { cases, environments, minute, requireCheck, VerificationError } from "./monitors.mjs";
import { evidence, report, start, versions } from "./drill.mjs";

function finish(state, io, error) {
  const run = state.run;
  if (error) run.results[run.results.length] = { ...run.delivery, result: "failed", reason: error };
  io.record({ startedUTC: new Date(run.started).toISOString(), mode: run.mode, results: report(run) });
  state.pending.drill = error ? "fail" : "pass";
  delete state.run;
  io.save();
}

async function advance(state, io, now, stamps) {
  const run = state.run;
  requireCheck(run.mode === io.mode && run.revision === io.revision && !run.aborting, "drill interrupted");
  requireCheck(now - run.last < 4 * minute && now - run.started < 5 * 60 * minute, "missed drill poll");
  run.last = now;
  const index = run.results.length;
  const { env } = cases[index];
  const checked = stamps[environments.indexOf(env)];
  const test = run.active;
  if (!test) {
    // Start just after a real success. Its deadline stays fixed as live writes continue.
    if (now - checked > 4 * minute) return;
    const rules = await io.inspect();
    requireCheck(versions(rules) === run.versions, "live rules changed before test");
    run.active = start(rules[index], checked, io.now());
    io.save();
    run.active.id = await io.create(rules[index], run.active);
    io.save();
    return;
  }
  requireCheck(test.id, "interrupted test creation");
  if (!run.delivery) {
    const mail = await io.receive(test);
    if (mail) {
      run.delivery = evidence(test, mail, io.now());
      requireCheck(run.delivery.remainingSeconds > 0, "late email");
    }
  }
  requireCheck(now < test.deadline || run.delivery, "missing email");
  if (!run.delivery || checked <= test.checked) {
    requireCheck(now < test.deadline, "roster did not advance");
    return;
  }
  requireCheck(versions(await io.inspect(test, false)) === run.versions, "live monitors changed during drill");
  await io.remove(test);
  requireCheck(versions(await io.inspect()) === run.versions, "live monitors changed during drill");
  run.results.push({ ...run.delivery, result: "passed" });
  delete run.active;
  delete run.delivery;
  if (run.results.length === (run.mode === "both" ? 4 : 2)) finish(state, io);
}

function failure(error) {
  return error instanceof VerificationError ? error.message : "verification provider or storage error";
}

// Save signals before delivery. A transient outage must not turn a failed drill
// into a success or discard a pending notification.
async function flush(state, io) {
  for (const [check, status] of Object.entries(state.pending)) {
    try {
      await io.signal(check, status);
      delete state.pending[check];
    } catch {
      io.warn(check + " signal unavailable");
    }
  }
  io.save();
}

export async function tick(state, io) {
  const now = io.now(), utc = new Date(now).toISOString();
  const month = utc.slice(0, 7), day = utc.slice(0, 10);
  state.pending ??= {};
  if (Object.keys(state.pending).length) await flush(state, io);
  let lane = "fresh";
  try {
    const slot = Math.floor(now / (10 * minute));
    const due = slot !== state.fresh;
    const audit = day !== state.day || io.revision !== state.revision || io.mode !== state.mode;
    if (!due && !audit && !state.run && !state.retry) return;
    const stamps = await io.timestamps();
    if (due) {
      state.pending.fresh = "pass";
      state.fresh = slot;
    }
    lane = "audit";
    if (audit || state.retry || (due && !state.run)) {
      const rules = await io.inspect(state.run?.active, Boolean(audit || state.retry));
      const current = versions(rules);
      if (current !== state.versions || io.revision !== state.revision || io.mode !== state.mode || state.retry)
        state.changed = true;
      state.day = day;
      state.versions = current;
      state.mode = io.mode;
      state.revision = io.revision;
      if (audit || state.retry) state.pending.audit = "pass";
      delete state.retry;
    }
    lane = "drill";
    if (!state.run && io.mode !== "paused" && (state.month !== month || state.changed)) {
      requireCheck(!state.pending.drill, "previous drill notification pending");
      state.run = { mode: io.mode, revision: io.revision, versions: state.versions, results: [], started: now, last: now };
      state.month = month;
      delete state.changed;
      io.save();
    }
    if (state.run) await advance(state, io, now, stamps);
  } catch (error) {
    const reason = failure(error);
    io.warn(lane + ": " + reason);
    state.pending[lane] = "fail";
    if (lane === "audit") state.retry = true;
    if (state.run) {
      state.run.aborting = true;
      state.pending.drill = "fail";
      io.save();
      try {
        if (state.run.active) await io.remove(state.run.active);
        finish(state, io, reason);
      } catch {
        io.warn("cleanup or report pending");
      }
    }
  }
  io.save();
  await flush(state, io);
}
