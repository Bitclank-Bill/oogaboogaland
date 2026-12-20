// What a deploy takes from the job that built the site and ran the Worker's tests. That job runs the page's own code and
// the tests; the one with the deploy secret starts from a fresh checkout and takes only this from it, all of it data:
// the static files, the generated JSON the Worker imports, and the activity snapshot, checked to be nothing but JSON.
//   node scripts/deploy-inputs.mjs <what the build job uploaded> <static files' folder> [checkout]
import { cpSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DATA = ["worker/src/characters.gen.json", "worker/src/tess-facts.gen.json"], SNAPSHOT = "src/js/jumbotron-data.js";
const START = "BL.jumbotronData = ", END = ";\n})();\n";

export const takeInputs = (from, assets, to) => {
  if (!["_site", "untracked/ooga-chat"].includes(assets)) throw new Error("Unknown static files folder");
  const read = (dir, path) => readFileSync(join(dir, path), "utf8");
  const data = DATA.map((path) => [path, JSON.stringify(JSON.parse(read(from, path)))]);
  // The snapshot is a script, so its code is this checkout's own and only the JSON inside it is taken. Ooga Chat has none.
  if (assets === "_site") {
    const own = read(to, SNAPSHOT), built = read(from, SNAPSHOT), head = own.slice(0, own.indexOf(START) + START.length);
    if (!own.includes(START) || !built.startsWith(head) || !built.endsWith(END)) throw new Error("The activity snapshot is not in its usual form");
    data.push([SNAPSHOT, head + JSON.stringify(JSON.parse(built.slice(head.length, -END.length))) + END]);
  }
  for (const name of ["index.html", "_headers"]) if (!statSync(join(from, assets, name)).isFile()) throw new Error(`Missing ${name}`);
  for (const [path, text] of data) writeFileSync(join(to, path), text);
  cpSync(join(from, assets), join(to, assets), { recursive: true });
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [from, assets, to = "."] = process.argv.slice(2);
  takeInputs(resolve(from), assets, resolve(to));
  console.log(`deploy: took ${assets} and the generated data`);
}
