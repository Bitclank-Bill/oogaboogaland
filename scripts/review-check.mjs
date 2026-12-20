// "Watchtower review", the status rock can require: a PR touching a protected area (sign-in, saves, payments,
// workflows, production config) needs a clean Watchtower review of the change it merges. Every other PR passes at
// once. Run from rock alone by .github/workflows/review-check.yml with the character App's token; PR files are read
// as text through the API and never executed. See docs/review-check.md.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createGitHub } from "./character-github.mjs";
import { OPERATORS } from "./character-operators.mjs";

export const CONTEXT = "Watchtower review";
// Watchtower runs on one laptop. A ready PR it has not reviewed after this long stops waiting for it.
export const EXPIRES_HOURS = 4;
const WAITING = "Waiting for Watchtower", EXPIRED = `Expired: no Watchtower review in ${EXPIRES_HOURS} hours`;

const PROTECTED = [
  /^\.github\//,
  /^(worker\/)?package(-lock)?\.json$/,
  /^wrangler[^/]*$/,
  /(^|\/)_headers$/,
  /^worker\/(chat\/)?(src|migrations)\//,
  /^src\/js\/(donations|donation-popup|factory-kiosk[^/]*|qr)\.js$/,
  // What the workflows run with a write token or a deploy secret.
  /^scripts\/(review-check|character-(bundles|catalog[^/]*|github|operators|safety|submissions)|ci-priority|contributor-[^/]+|equipment-[^/]+|sync-characters)\.mjs$/,
];
// Generated data, with no code in it.
const GENERATED = [/^\.github\/character-bundles\/[^/]+\.json$/, /^worker\/src\/[^/]+\.gen\.json$/];
const ROUTES = "worker/src/rescue-routes.js";
const ROUTE_DATA = /^(export const RESCUE_ROUTE_(SOURCE|REVISION) = '[0-9a-f]{64}';|export const RESCUE_ROUTE_LIMITED = Object\.freeze\(\[[\d,]*\]\);|[\s[\]\d,-]*)$/;

const changedLines = (file) => (file.patch || "").split("\n").filter((line) => /^[+-]/.test(line));

// The first protected file a PR changes, or null. A rename counts by both its names.
export const protectedFile = (files) => {
  for (const file of files) {
    const lines = changedLines(file);
    if (file.filename === ROUTES && file.status === "modified" && lines.length && lines.every((line) => ROUTE_DATA.test(line.slice(1)))) continue;
    for (const path of [file.filename, file.previous_filename])
      if (path && PROTECTED.some((rule) => rule.test(path)) && !GENERATED.some((rule) => rule.test(path))) return path;
    // The page's content policy. GitHub leaves out a patch too large to show, which cannot be ruled out.
    if (file.filename === "src/index.html" && (!file.patch || lines.some((line) => line.includes("Content-Security-Policy")))) return file.filename;
  }
  return null;
};

// What a head changes against rock, without the context around it: the same before and after rock is merged in, or the
// branch is rebased, with nothing else done. Null when GitHub does not show all of it.
const ownChange = async (gh, sha) => {
  const { files } = await gh.api(`compare/rock...${sha}`);
  if (!files || files.length >= 300) return null;
  return JSON.stringify(files.map((file) => [file.filename, file.previous_filename || "", file.status, file.patch ? changedLines(file) : file.sha]).sort());
};

const overrideMark = (head) => `<!-- review-check:override=${head} -->`;

// The status a PR's head should carry. `statuses` are that head's, newest first.
export const decide = async (gh, pr, bot, statuses, now = Date.now()) => {
  const path = protectedFile(await gh.list(`pulls/${pr.number}/files`, 30));
  if (!path) return { state: "success", description: "Not needed: no protected files changed" };
  const head = pr.head.sha;
  const override = (await gh.list(`issues/${pr.number}/comments`)).find((row) => row.user?.login === bot && row.body?.startsWith(overrideMark(head)));
  if (override) return { state: "success", description: "Review requirement overridden by an admin; see the PR's comments" };

  const [watchtower] = OPERATORS;
  const report = (await gh.list(`pulls/${pr.number}/reviews`)).filter((review) => review.user?.id === watchtower.id && review.state === "COMMENTED"
    && review.body?.split(/\r?\n/).includes(`<!-- watchtower:reviewed=${review.commit_id} -->`)).at(-1);
  if (report) {
    const verdict = (report.body.match(/^\*\*Verdict:\*\*.*$/gm) || []).map((line) => line.slice(12).replace(/`/g, "").trim()).join("; ");
    const fixes = /^\d+ required fix(es)?$/.test(verdict), clean = verdict === "No required fixes";
    // A warning of malicious code, or a verdict that cannot be read, holds through later pushes and never expires.
    if (!clean && !fixes) return { state: "failure", description: "Watchtower's last verdict needs a maintainer" };
    let covered = report.commit_id === head;
    if (!covered) {
      const was = await ownChange(gh, report.commit_id);
      covered = was !== null && was === await ownChange(gh, head);
    }
    if (covered) return clean ? { state: "success", description: `Clean review of ${report.commit_id.slice(0, 7)}` }
      : { state: "failure", description: `Watchtower asked for ${verdict.replace("required ", "").replace(/^1 fixes$/, "1 fix")}` };
  }
  if (pr.draft) return { state: "pending", description: "Draft: Watchtower reviews it once it is ready" };

  // The wait is timed by this App's own statuses on this head, which a commit's date cannot change.
  const own = statuses.filter((row) => row.context === CONTEXT && row.creator?.login === bot);
  if (own[0]?.state === "success" && own[0].description === EXPIRED) return { state: "success", description: EXPIRED };
  let since = now;
  for (const row of own) {
    if (!row.description?.startsWith(WAITING)) break;
    since = Date.parse(row.created_at);
  }
  if (now - since >= EXPIRES_HOURS * 3600000) return { state: "success", description: EXPIRED };
  return { state: "pending", description: `${WAITING}: ${path}`.slice(0, 140) };
};

export const createCheck = (gh, bot, clock = Date.now) => {
  const post = (sha, result) => gh.api(`statuses/${sha}`, "POST", { context: CONTEXT, ...result });
  const statusesOf = (sha) => gh.list(`commits/${sha}/statuses`);
  const inspect = async (pr) => {
    if (pr.state !== "open" || pr.base.ref !== "rock") return null;
    const statuses = await statusesOf(pr.head.sha), result = await decide(gh, pr, bot, statuses, clock());
    const last = statuses.find((row) => row.context === CONTEXT && row.creator?.login === bot);
    if (last?.state !== result.state || last.description !== result.description) await post(pr.head.sha, result);
    return result;
  };
  // Every open PR still waiting, or not looked at yet. GitHub runs few of a workflow's scheduled events, so each event
  // sweeps. One PR that cannot be read does not stop the others.
  const sweep = async (head) => {
    const failed = [];
    for (const pr of await gh.list("pulls?state=open&base=rock")) {
      try {
        const last = (await statusesOf(pr.head.sha)).find((row) => row.context === CONTEXT && row.creator?.login === bot);
        if (!last || last.state === "pending" || pr.head.sha === head) await inspect(pr);
      } catch (error) { failed.push(`#${pr.number}: ${error.message}`); }
    }
    if (failed.length) throw new Error(`Could not check ${failed.join("; ")}`);
  };
  // rock's merge queue tests a commit of its own, which needs the status too. It is decided again here, so a review
  // asking for fixes or dismissed since then stops the merge.
  const queued = async (run) => {
    const number = Number(/^gh-readonly-queue\/rock\/pr-([1-9][0-9]{0,8})-[0-9a-f]{40}$/.exec(run.head_branch || "")?.[1]);
    if (!number || run.head_repository?.full_name !== gh.repo) throw new Error("Not a merge queue run on rock");
    const sha = run.head_sha, pr = await gh.api(`pulls/${number}`);
    const entry = (await gh.queue("rock"))?.find((row) => row.pullRequest.number === number);
    if (!entry || entry.headCommit?.oid !== sha || entry.pullRequest.headRefOid !== pr.head.sha) return console.log(`PR #${number} is no longer queued at ${sha}`);
    const commit = await gh.api(`commits/${sha}?per_page=1`);
    if (commit.parents.length !== 2 || commit.parents[1].sha !== pr.head.sha) return post(sha, { state: "failure", description: "The queued commit does not merge this PR's head" });
    const result = await decide(gh, pr, bot, await statusesOf(pr.head.sha), clock());
    // Nothing looks at this commit again, so one still waiting leaves the queue now instead of timing out.
    return post(sha, { ...result, state: result.state === "success" ? "success" : "failure" });
  };
  // An admin lets one head through. The comment is the record, and what decide reads: a later push needs its own.
  const override = async (number, reason, actors) => {
    for (const login of actors) {
      const access = await gh.api(`collaborators/${encodeURIComponent(login)}/permission`, "GET", undefined, true);
      if (access?.permission !== "admin") throw new Error("Only an admin may override the review requirement");
    }
    const why = reason.replace(/\s+/g, " ").replace(/[<>@`]/g, "").trim().slice(0, 300);
    if (!why) throw new Error("An override needs a reason");
    const pr = await gh.api(`pulls/${number}`);
    if (pr.state !== "open" || pr.base.ref !== "rock") throw new Error("Not an open PR on rock");
    await gh.api(`issues/${number}/comments`, "POST", { body: `${overrideMark(pr.head.sha)}\n**Watchtower review overridden** by ${actors[0]} for ${pr.head.sha.slice(0, 7)}: ${why}` });
    return inspect(pr);
  };
  return { inspect, sweep, queued, override };
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { env } = process, event = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, "utf8"));
  const gh = createGitHub(env.GITHUB_REPOSITORY, env.REVIEW_CHECK_TOKEN), check = createCheck(gh, `${env.REVIEW_CHECK_APP}[bot]`);
  const run = event.workflow_run, { pr, reason } = event.inputs || {};
  if (pr && !/^[1-9][0-9]{0,8}$/.test(pr)) throw new Error("pr must be a PR number");
  if (run?.event === "merge_group") await check.queued(run);
  else if (reason && !pr) throw new Error("An override needs a PR number");
  else if (reason) await check.override(Number(pr), reason, [env.GITHUB_ACTOR, env.GITHUB_TRIGGERING_ACTOR]);
  else if (pr) await check.inspect(await gh.api(`pulls/${pr}`));
  else {
    if (event.pull_request) await check.inspect(await gh.api(`pulls/${event.pull_request.number}`));
    await check.sweep(run?.head_sha);
  }
}
