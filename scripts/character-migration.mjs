// Compare the reviewed cast with a fresh publication in a disposable local
// page. The browser never opens a personal repository or its author code.
import { launch, dispose } from "../test/browser.mjs";
import { bakeIn } from "./character-bake.mjs";
import { checkCharacter, digestOf } from "../worker/src/character-repos.js";

const preview = async (handle, text, digest) => {
  const { crew, characterEquipment, characterWardrobe, characters } = window.BL;
  const capture = () => {
    const cave = BL.models.caveman(BL.contributors.traitsFor(handle));
    crew.preparePresentation(cave);
    cave.baseY = cave.hip;
    cave.bodyHeight = crew.bodyHeightOf(cave.template);
    const views = {};
    const pose = [];
    const visit = node => {
      pose.push(node.position, node.rotation, node.scale, node.quaternion, node.visible);
      for (const child of node.children) visit(child);
    };
    const draw = name => {
      const canvas = document.createElement("canvas");
      if (name === "portrait") BL.hud.renderFaceIcon(canvas, cave, null, 128);
      else BL.hud.renderBodyIcon(canvas, cave, 180, 240);
      const blank = document.createElement("canvas");
      blank.width = canvas.width;
      blank.height = canvas.height;
      views[name] = canvas.toDataURL();
      if (views[name] === blank.toDataURL()) throw new Error(handle + " has an empty " + name + " preview");
      pose.length = 0;
      visit(cave.root);
      views[name + " pose"] = JSON.stringify(pose);
    };
    draw("portrait");
    crew.poseGait(cave, crew.GAIT.stand);
    crew.poseEquipment(cave, true, 0);
    draw("standing");
    crew.poseGait(cave, crew.GAIT.walk, 1.2, 0.4);
    crew.poseEquipment(cave, true, 0);
    draw("walking");
    crew.poseGroundSit(cave);
    draw("seated");
    views.hats = characterEquipment.supports(cave);
    views.wardrobe = JSON.stringify([...BL.equipmentWardrobe.SLOT.keys()].filter(id => characterWardrobe.supports(cave, id)));
    views.voice = JSON.stringify(characters.get(handle).voice);
    return views;
  };
  const before = capture(), fetch = window.fetch;
  try {
    // Return the JSON representation at the normal download boundary. The
    // loader still checks ownership and content and applies its visual rules.
    window.fetch = async (url, options) => String(url).endsWith("/" + digest)
      ? new Response(text, { headers: { "Content-Type": "application/json" } }) : fetch(url, options);
    await BL.characterLive.want(handle, digest);
    if (characters.get(handle).digest !== digest) throw new Error("The live reader did not apply this bake");
    const after = capture();
    return Object.keys(before).filter(key => before[key] !== after[key]);
  } finally {
    window.fetch = fetch;
    await BL.characterLive.want(handle, null);
  }
};

// A fresh bake rather than the source stamp establishes which bytes were
// compared. Keep the same page for a batch, releasing each body in turn.
export const compareCast = async (rows, report, exact = true) => {
  const page = await launch({ w: 800, h: 640 });
  try {
    const url = new URL("../oogaboogaland.html", import.meta.url);
    url.search = "debug=1&net=0&nosim=1&welcome=0&scene=lab&compactGeometry=0&hour=12&day=80";
    await page.open(url.href);
    const start = Date.now();
    while (!await page.evaluate("!!window.__ooga?.scene")) {
      if (Date.now() - start > 30000) throw new Error("Run npm run build before checking the cast");
      await page.sleep(100);
    }
    for (const { handle, github_login: login, source } of rows) {
      const name = JSON.stringify(handle);
      if (await page.evaluate(`!!BL.characters.get(${name})?.baked`)) {
        report(handle, null);
        continue;
      }
      const { text, hats, fixedMask } = JSON.parse(await page.evaluate(`(${bakeIn})(${name},${exact === true})`));
      const checked = checkCharacter(text, handle, login || handle);
      if (JSON.parse(checked.text).made?.source !== source)
        throw new Error(handle + " has changed. Run npm run build before comparing");
      if (!hats && !fixedMask) {
        report(handle, ["no shared hat fits"]);
        continue;
      }
      const digest = await digestOf(checked.text);
      const differences = await page.evaluate(`(${preview})(${name},${JSON.stringify(checked.text)},"${digest}")`);
      report(handle, differences, checked.text);
    }
  } finally {
    page.close();
    await dispose();
  }
};
