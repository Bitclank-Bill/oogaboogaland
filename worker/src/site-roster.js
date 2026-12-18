// Internal RPC only. No HTTP route and no player sockets. The only durable value is a revision range reservation.
// After a wake an old relay can therefore recognize a fresh full snapshot, even if it missed the last update.
import { DurableObject } from "cloudflare:workers";
import { Directory } from "./site-directory.js";
import { rosterSources } from "./room-roster.js";

const BATCH_MS = 500, RANGE = 100000000;
export class SiteRoster extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.busy = false;
    this.failures = 0;
    ctx.blockConcurrencyWhile(async () => {
      const base = (await ctx.storage.get("through")) || 1;
      await ctx.storage.put("through", base + RANGE);
      this.directory = new Directory(env.ROOM, base, rosterSources(env));
    });
  }

  privateRoute(q) {
    if (this.env.ENVIRONMENT !== "staging" || this.env.SITE_PM !== "1" ||
        this.env.SITE_ROSTER_ENABLED !== "1" || this.failures) return null;
    if (!this.directory.lastBatch) this.schedule();
    return this.directory.privateRoute(q);
  }

  changed(name) {
    if (this.env.SITE_ROSTER_ENABLED !== "1" || !this.directory.invalidate(name)) return;
    this.schedule();
  }

  // Called by the private Inspector only. A cold read never polls Rooms or opens a watch.
  inspectorSummary() {
    if (this.env.SITE_ROSTER_ENABLED !== "1") return { status: "disabled" };
    const summary = this.directory.summary();
    if (this.failures) summary.status = "degraded";
    else if (this.busy) summary.status = "updating";
    return summary;
  }

  schedule() {
    if (this.busy) return;
    this.busy = true;
    setTimeout(() => this.ctx.waitUntil(this.publish()), BATCH_MS * (1 << this.failures));
  }

  async publish() {
    let failed;
    try {
      failed = await this.directory.flush();
    } catch {
      // A missing sample is not an empty room. Drop to local-only mode and rebuild from all sources.
      failed = this.directory.sources;
    }
    if (failed.length) {
      await this.directory.degrade(failed);
      if (++this.failures <= 3) for (const name of failed) this.directory.invalidate(name);
    } else this.failures = 0;
    this.failures = Math.min(this.failures, 4);
    this.busy = false;
    if (this.directory.dirty.size) this.schedule();
  }
}
