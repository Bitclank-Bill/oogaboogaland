import assert from "node:assert/strict";
import { test } from "node:test";
import { CONTEXT, EXPIRES_HOURS, createCheck, protectedFile } from "../../scripts/review-check.mjs";
import { OPERATORS } from "../../scripts/character-operators.mjs";

const BOT = "private-app[bot]", HEAD = "a".repeat(40), OLD = "b".repeat(40), BASE = "c".repeat(40), QUEUED = "d".repeat(40);
const file = (filename, lines = ["+x"], more = {}) => ({ filename, status: "modified", sha: "1", patch: ["@@ -1 +1 @@", " context", ...lines].join("\n"), ...more });
const review = (verdict, commit = HEAD, more = {}) => ({ user: { id: OPERATORS[0].id, login: OPERATORS[0].login }, state: "COMMENTED", commit_id: commit,
  body: `**Verdict:** \`${verdict}\`\n<!-- watchtower:reviewed=${commit} -->`, ...more });

// One PR in a fake repository. `time` is its clock, in hours.
const world = (files = [file("worker/src/auth.js")]) => {
  const f = { files, reviews: [], comments: [], rows: [], time: 0, permission: { boss: "admin", helper: "maintain" }, changes: {},
    pr: { number: 7, state: "open", draft: false, base: { ref: "rock" }, head: { sha: HEAD } },
    entries: [{ headCommit: { oid: QUEUED }, pullRequest: { number: 7, headRefOid: HEAD } }], parents: [BASE, HEAD] };
  const gh = { repo: "example/land", queue: async () => f.entries,
    list: async (url) => {
      if (url === "pulls?state=open&base=rock") return [f.pr];
      if (url === "pulls/7/files") return f.files;
      if (url === "pulls/7/reviews") return f.reviews;
      if (url === "issues/7/comments") return f.comments;
      const sha = /^commits\/(\w+)\/statuses$/.exec(url)?.[1];
      return sha ? f.rows.filter((row) => row.sha === sha).reverse() : assert.fail(url);
    },
    api: async (url, method = "GET", data) => {
      if (url === "pulls/7") return f.pr;
      if (url === "issues/7/comments") return f.comments.push({ user: { login: BOT }, body: data.body });
      if (url === `commits/${QUEUED}?per_page=1`) return { parents: f.parents.map((sha) => ({ sha })) };
      if (url.startsWith("compare/rock...")) return { files: f.changes[url.slice(15)] ?? f.files };
      if (url.startsWith("collaborators/")) return { permission: f.permission[url.split("/")[1]] || "read" };
      if (url.startsWith("statuses/") && method === "POST") return f.rows.push({ sha: url.slice(9), creator: { login: BOT }, created_at: new Date(f.time * 3600000).toISOString(), ...data });
      return assert.fail(url);
    } };
  f.check = createCheck(gh, BOT, () => f.time * 3600000);
  f.look = async (time = f.time) => { f.time = time; return (await f.check.inspect(f.pr)).state; };
  return f;
};

test("only protected files need a review", () => {
  const needs = (...files) => protectedFile(files);
  for (const path of [".github/workflows/tests.yml", "worker/src/auth.js", "worker/src/games/keep.js", "worker/chat/migrations/0001.sql", "wrangler.production.jsonc", "worker/_headers",
    "package.json", "worker/package-lock.json", "src/js/donations.js", "src/js/factory-kiosk-model.js", "scripts/review-check.mjs"]) assert.equal(needs(file("README.md"), file(path)), path);
  assert.equal(needs(file("src/js/hud.js"), file("worker/test/auth.test.mjs"), file(".github/character-bundles/daily.json"), file("worker/src/equipment-hat-data.gen.json")), null);
  assert.equal(needs(file("docs/old.js", [], { status: "renamed", previous_filename: "worker/src/auth.js" })), "worker/src/auth.js", "moving a protected file out");
  const routes = (...lines) => needs(file("worker/src/rescue-routes.js", lines));
  assert.equal(routes(`-export const RESCUE_ROUTE_SOURCE = '${"1".repeat(64)}';`, `+export const RESCUE_ROUTE_SOURCE = '${"2".repeat(64)}';`, "+  [[-108,397,5431],[-236,388,5469]],"), null, "regenerated data");
  assert.equal(routes("+fetch('https://example.com');"), "worker/src/rescue-routes.js", "code in the generated file");
  assert.equal(needs(file("src/index.html", ["+<script src=\"js/new.js\"></script>"])), null);
  assert.equal(needs(file("src/index.html", ["+<meta http-equiv=\"Content-Security-Policy\">"])), "src/index.html");
  assert.equal(needs(file("src/index.html", [], { patch: undefined })), "src/index.html", "a patch GitHub does not show");
});

test("a protected PR passes on Watchtower's clean review of its change, and on nothing else", async () => {
  const f = world();
  assert.equal(await f.look(), "pending");
  f.reviews = [review("No required fixes", HEAD, { user: { id: 1, login: "someone" } })];
  assert.equal(await f.look(), "pending", "someone else's review");
  f.reviews = [review("2 required fixes")];
  assert.equal(await f.look(), "failure");
  f.reviews.push(review("No required fixes"));
  assert.equal(await f.look(), "success");
  f.pr.user = { id: OPERATORS[0].id, login: OPERATORS[0].login };
  assert.equal(await f.look(), "success", "Watchtower posts from a maintainer's account, and its reviews of that maintainer's own PRs count too");
  const posted = f.rows.length;
  await f.look();
  assert.equal(f.rows.length, posted, "the same result is not posted again");
  f.reviews.at(-1).state = "DISMISSED";
  assert.equal(await f.look(), "failure", "a dismissed review no longer counts");
  assert.equal(await world([file("src/js/hud.js")]).look(), "success", "nothing protected");
});

test("a clean review still covers the PR when only rock was merged in", async () => {
  const f = world();
  f.reviews = [review("No required fixes", OLD)];
  f.changes[OLD] = [file("worker/src/auth.js", ["+x"], { patch: "@@ -9 +9 @@\n other context\n+x" })];
  assert.equal(await f.look(), "success");
  f.files = [file("worker/src/auth.js", ["+y"])];
  assert.equal(await f.look(), "pending", "a change of its own since the review");
  f.files = f.changes[OLD] = Array.from({ length: 300 }, (_, i) => file(`worker/src/${i}.js`));
  assert.equal(await f.look(), "pending", "more files than GitHub lists");
});

test("with Watchtower offline the requirement expires, by the App's own clock", async () => {
  const f = world();
  f.pr.draft = true;
  assert.equal(await f.look(0), "pending");
  f.pr.draft = false;
  assert.equal(await f.look(50), "pending", "time spent as a draft does not count");
  assert.equal(await f.look(50 + EXPIRES_HOURS - 0.1), "pending");
  f.rows.unshift({ sha: HEAD, context: CONTEXT, state: "pending", description: "Waiting for Watchtower", creator: { login: "someone" }, created_at: new Date(0).toISOString() });
  assert.equal(await f.look(), "pending", "another account's status does not start the clock");
  f.time = 50 + EXPIRES_HOURS;
  await f.check.sweep();
  assert.equal(f.rows.at(-1).state, "success");
  assert.match(f.rows.at(-1).description, /^Expired/);
  assert.equal(await f.look(90), "success", "it stays expired");
  f.reviews = [review("1 required fix")];
  assert.equal(await f.look(), "failure", "a review that arrives before the merge counts again");
  assert.equal(await f.look(900), "failure", "fixes asked never expire");
  assert.equal(f.rows.at(-1).description, "Watchtower asked for 1 fix");
  f.reviews = [review("Possible malicious code", OLD)];
  f.changes[OLD] = [file("worker/src/auth.js", ["+evil"])];
  assert.equal(await f.look(1900), "failure", "nor does a warning of malicious code, whatever is pushed after it");
});

test("a queued commit is decided again, and only for the PR the queue holds", async () => {
  const f = world(), run = { head_branch: `gh-readonly-queue/rock/pr-7-${BASE}`, head_sha: QUEUED, head_repository: { full_name: "example/land" } };
  const queued = async () => { await f.check.queued(run); return f.rows.filter((row) => row.sha === QUEUED).at(-1)?.state; };
  assert.equal(await queued(), "failure", "still waiting");
  f.reviews = [review("No required fixes")];
  assert.equal(await queued(), "success");
  f.parents = [BASE, OLD];
  assert.equal(await queued(), "failure", "a commit that merges something else");
  f.entries = [];
  const posted = f.rows.length;
  await queued();
  assert.equal(f.rows.length, posted, "no longer queued");
  await assert.rejects(f.check.queued({ ...run, head_branch: "gh-readonly-queue/main/pr-7-x" }), /Not a merge queue run/);
});

test("an admin's override is recorded on the PR and covers one head", async () => {
  const f = world();
  await assert.rejects(f.check.override(7, "urgent", ["helper", "helper"]), /Only an admin/);
  await assert.rejects(f.check.override(7, "urgent", ["boss", "helper"]), /Only an admin/, "a re-run by someone else");
  await assert.rejects(f.check.override(7, " <> ", ["boss", "boss"]), /needs a reason/);
  assert.equal((await f.check.override(7, "Site is down @everyone", ["boss", "boss"])).state, "success");
  assert.match(f.comments[0].body, /overridden\*\* by boss for aaaaaaa: Site is down everyone$/);
  f.pr.head.sha = OLD;
  assert.equal(await f.look(), "pending", "a later push needs its own");
  f.comments = [{ user: { login: "someone" }, body: `<!-- review-check:override=${OLD} -->` }];
  assert.equal(await f.look(), "pending", "someone else's comment");
});
