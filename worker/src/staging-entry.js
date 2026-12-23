// Staging's entry: the island's Worker and an empty SiteRoster. A pilot of #1492 made that class on staging (migration
// v7), and Cloudflare takes no deploy whose config leaves out a tag the Worker already has. Nothing binds it here, and
// its stored data stays. When index.js exports the real SiteRoster, delete this file and point wrangler.staging.jsonc's
// `main` back at index.js: this export would hide that one.
import { DurableObject } from "cloudflare:workers";
export { default } from "./index.js";
export * from "./index.js";
export class SiteRoster extends DurableObject {}
