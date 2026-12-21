// One timeline drives the desk screen and the close-up in the board dialog.
(() => {
  "use strict";
  const BL = window.BL;
  const intro = "We used to have to write code like this, character by character and line by line.";
  const code = `function subsidy(block) {
  let sats = 5000000000;
  while (block >= 210000) {
    sats = Math.floor(sats / 2);
    block -= 210000;
  }
  return sats;
}`;
  const ending = [
    "We had to know that code intimately. What each line did. What would break if we changed it.",
    "That changed this year. Permanently.",
    "Now I can tell a machine what I want to build and watch it write the code for me.",
    "We started building this island right at the beginning of that shift, at a pivotal moment for Bitcoin.",
    "I think we’ll look back on this as a dividing line in human history. Technology was changing almost overnight. Systems we trusted kept getting hacked.",
    "Yet Bitcoin keeps weathering the storm. Seventeen years on, the rule for how much new bitcoin a block can create is still the same. I can check it for myself, right here at this desk.",
    "I still want to know what every line does."
  ].join("\n\n");
  const story = intro + "\n\n" + code + "\n\n" + ending;
  const start = intro.length + 2, end = start + code.length;
  // Mainnet block subsidy in satoshis, excluding fees. Only fixed heights run.
  function subsidy(block) {
    let sats = 5000000000;
    while (block >= 210000) {
      sats = Math.floor(sats / 2);
      block -= 210000;
    }
    return sats;
  }
  // Wrap once. Each row stores its offset in the original, unwrapped note.
  const rows = [0];
  for (let i = 0; i < story.length;) {
    const newline = story.indexOf("\n", i);
    const limit = newline < 0 ? story.length : newline;
    if (limit === story.length && limit - i <= 44) break;
    const space = story.lastIndexOf(" ", i + 44);
    i = limit - i <= 44 ? limit + 1 : space > i ? space + 1 : i + 44;
    rows.push(i);
  }
  BL.hq21Terminal = (reduced) => {
    // A fixed atlas lets the shader reveal the next character or blink the
    // cursor with one uniform. No canvas redraws or texture uploads per key.
    const atlas = document.createElement("canvas");
    atlas.width = 460; atlas.height = rows.length * 20;
    const g = atlas.getContext("2d");
    g.fillStyle = "#071512"; g.fillRect(0,0,atlas.width,atlas.height);
    g.font = "bold 16px monospace";
    rows.forEach((at, row) => {
      g.fillStyle = at >= start && at < end ? "#ffc37e" : "#a2f7c6";
      const line = story.slice(at, rows[row+1]).trimEnd();
      for (let i = 0; i < line.length; i++) g.fillText(line[i], i*10, row*20+16);
    });
    const random = BL.math.mulberry32(210);
    let pos = reduced.matches ? story.length : 0, row = pos ? rows.length-1 : 0;
    let delay = 1.6, blink = 0, paused = false, reader;
    const cursor = new Float32Array(4);
    const sync = () => {
      while (rows[row+1] <= pos) row++;
      cursor[0] = pos - rows[row];
      cursor[1] = row;
      cursor[2] = Math.max(0,row-10);
      if (reader?.isConnected) paint();
    };
    const step = (dt, near) => {
      blink = (blink + dt) % 1.08;
      cursor[3] = reduced.matches || blink < .58 ? 1 : 0;
      if (!near || paused || pos === story.length) return;
      delay -= dt;
      if (delay > 0) return;
      do {
        const ch = story[pos++];
        delay += .085 + random() * .16;
        if (ch === "\n") delay += .38;
        if (ch === ",") delay += .29;
        if (ch === ".") {
          if (story[pos] === "\n") delay += 1.45;
          else if (story[pos] === " ") delay += .57;
        }
        if (ch === " " && random() < .09) delay += .49;
      } while (delay <= 0 && pos < story.length);
      sync();
    };

    let screen, before, sample, after, pause, all, run, output, example = 0;
    const paint = () => {
      before.textContent = story.slice(0, Math.min(pos,start));
      sample.textContent = story.slice(start, Math.min(pos,end));
      after.textContent = story.slice(end,pos);
      const done = pos === story.length;
      pause.textContent = paused ? "Resume" : "Pause";
      pause.disabled = all.disabled = done;
      run.disabled = pos < end;
      if (!paused && !done) screen.scrollTop = screen.scrollHeight;
    };
    const open = (hud) => {
      if (!reader) {
        const add = (parent, tag) => parent.appendChild(document.createElement(tag));
        reader = document.createElement("div");
        reader.className = "hq-terminal";
        screen = add(reader,"pre");
        screen.tabIndex = 0;
        before = add(screen,"span");
        sample = add(screen,"code");
        after = add(screen,"span");
        output = add(reader,"output");
        const controls = add(reader,"div");
        const button = (label, click) => {
          const b = add(controls,"button");
          b.type = "button"; b.textContent = label;
          b.onclick = click;
          return b;
        };
        pause = button("Pause", () => { paused = !paused; paint(); });
        all = button("Read all", () => {
          pos = story.length; paused = false; sync(); screen.scrollTop = 0;
        });
        button("Replay", () => {
          pos = row = blink = example = 0; delay = 1.6; paused = false;
          output.textContent = ""; run.textContent = "Run code"; sync();
        });
        run = button("Run code", () => {
          const height = [839999,840000][example];
          output.textContent = "Block " + height + " · subsidy " + subsidy(height)/100000000 + " BTC";
          example = 1-example;
          run.textContent = example ? "Next block" : "Run again";
        });
      }
      hud.openBoard({ title:"Line by line", reader, count:1, index:0, go() {} });
      paint();
    };
    sync();
    return { kind:"hq-terminal", atlas, cursor, open, step };
  };
})();
