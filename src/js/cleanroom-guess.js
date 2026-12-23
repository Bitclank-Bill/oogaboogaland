// Beat the Gorilla, a one-minute game at the front of the EntropyLab hall's bay 01: the gorilla who works there bets it
// can guess a visitor's next coin flip. Round one, the visitor makes up forty flips and tries to be random. Round two,
// a coin makes forty, and there is nothing to go on. Then a card says which habit showed.
//
// It never cheats: a guess is made from the flips before it (`guess`) and kept before the next one is chosen, and the
// card says how. It can lose, and a fair coin beats it about as often as not, so the card is about the habit and not the
// score, and never says that whoever beat it is random.
//
// Nothing is saved, sent or counted toward anything, the flips are gone once the dialog closes, and they are never made
// into a key or a phrase.
//
// `create({ root, hud, input, targets, fx, sound, host, flipper })` is a visit's: `near(x, z, feet)` the stand when it can
// be worked from there (as a station's `near`), `open()`, `update(dt, ear)`, `dispose()`. `host()` is the gorilla,
// `flipper` the bay's coin flipper. `blocks()` is what the stand keeps walkers off.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const { models } = BL, { cached } = models, { createNode, addChild } = BL.scene;
  const { LAYOUT, INK } = BL.cleanroomModels, { TONE, bag, piece, close } = BL.cleanroomKit, { SANS, INK: UI } = BL.cleanroomLessons;
  const FLIPS = 40, HEADS = 1, SIDE = ["TAILS", "HEADS"];
  // How near an Ooga stands to play and how near the gorilla calls out, once they are through the air shower, whose
  // walls would hide it; the seconds between the coin's flips, and how long the button after round one waits, so a
  // last quick press is not taken for it.
  const REACH = 1.4, HAIL = 5, FLIP_S = 0.09, HOLD_S = 0.7;

  // ---- the gorilla's guess ------------------------------------------------------------------------------------------
  /** Its guess at what follows `flips` (1 heads, 0 tails): whether the visitor has tended to switch sides or stay, over
      all, after their last move and after their last two, starting from a lean toward switching, as people do. */
  const guess = (flips) => {
    const n = flips.length;
    if (!n) return HEADS;
    let lean = 0;
    for (let back = 0; back < 3 && back < n; back++) {
      let switched = 2, seen = 3;
      for (let i = back + 1; i < n; i++) {
        let same = true;
        for (let k = 1; k <= back; k++) if ((flips[i - k] === flips[i - k - 1]) !== (flips[n - k] === flips[n - k - 1])) same = false;
        if (same) { seen++; if (flips[i] !== flips[i - 1]) switched++; }
      }
      lean += switched / seen - 0.5;
    }
    return lean >= 0 ? 1 - flips[n - 1] : flips[n - 1];
  };
  /** What `flips` show: `switches` between sides, the longest `run` of one, and `tell`, the clearest habit in words (""
      for none at all). `clear` is whether it stands out from chance: about one fair coin in six looks as if it does. */
  const habits = (flips) => {
    const odd = [];
    // (`a` times out of `of`, where a coin would do it half the time)
    const found = (a, of, more, less) => { const far = Math.abs(2 * a - of) / Math.sqrt(of || 1); if (of >= 6 && far >= 1) odd.push([far, 2 * a > of ? more(a, of) : less(of - a, of)]); };
    let switches = 0, run = 0, now = 0, heads = 0;
    const after = { [HEADS]: [0, 0], 0: [0, 0], again: [0, 0] };
    flips.forEach((side, i) => {
      const moved = i > 0 && side !== flips[i - 1];
      heads += side; now = moved || !i ? 1 : now + 1; run = Math.max(run, now);
      if (moved) switches++;
      if (i < 2) return;
      const row = after[flips[i - 1] === flips[i - 2] ? flips[i - 1] : "again"];
      row[1]++; if (moved) row[0]++;
    });
    found(switches, flips.length - 1, (a, of) => `You switched sides ${a} times out of ${of}. A coin does that about half the time.`, (a, of) => `You stayed on the same side ${a} times out of ${of}. A coin does that about half the time.`);
    found(heads, flips.length, (a, of) => `You chose heads ${a} times out of ${of}.`, (a, of) => `You chose tails ${a} times out of ${of}.`);
    for (const side of [HEADS, 0]) found(...after[side], (a, of) => `After two ${SIDE[side].toLowerCase()} in a row, you switched ${a} times out of ${of}.`, (a, of) => `After two ${SIDE[side].toLowerCase()} in a row, you stayed ${a} times out of ${of}.`);
    found(...after.again, (a, of) => `Right after switching sides, you switched again ${a} times out of ${of}.`, (a, of) => `Right after switching sides, you stayed ${a} times out of ${of}.`);
    const [far, tell] = odd.sort((a, b) => b[0] - a[0])[0] || [0, ""];
    return { switches, run, tell, clear: far >= 2 };
  };

  // ---- the stand ----------------------------------------------------------------------------------------------------
  // Beside bay 01's own number, facing whoever comes from the air shower: a desk with a button a side, and its sign over
  // their Ooga's head, which would stand before it.
  const BAY = LAYOUT.BAYS.find((b) => b.id === "entropy"), AT = (({ x, z }) => ({ x: x - 2, z: z + 4.9 }))(BL.cleanroomStations.frameOf(BAY));
  const SIGN = { w: 1.3, h: 0.86, y: 2.3 }, FOOT = { hw: 0.52, hd: 0.26 };
  const STAND = cached(() => {
    const B = bag(), P = piece(B);
    P.box(0.9, 0.04, 0.5, TONE.graphite, 0, 0, 0).box(0.66, 0.8, 0.26, TONE.white, 0, 0.04, -0.04).box(0.92, 0.07, 0.44, TONE.graphite, 0, 0.84, 0)
      .box(0.06, SIGN.y - SIGN.h / 2 - 0.9, 0.05, TONE.steel, -0.3, 0.9, -0.16).box(0.06, SIGN.y - SIGN.h / 2 - 0.9, 0.05, TONE.steel, 0.3, 0.9, -0.16).box(SIGN.w + 0.08, SIGN.h + 0.08, 0.05, TONE.graphite, 0, SIGN.y - SIGN.h / 2 - 0.04, -0.16).box(SIGN.w + 0.08, 0.035, 0.07, INK.orange, 0, SIGN.y + SIGN.h / 2 + 0.04, -0.16);
    for (const [x, color] of [[-0.24, INK.orange], [0.24, INK.blue]]) P.cyl(0.13, 0.025, TONE.steel, x, 0.91, 0.04, 16).cyl(0.105, 0.06, color, x, 0.92, 0.04, 16);
    return close(B).body;
  });
  const FACE = cached(() => BL.labDoors.picture(SIGN.w, SIGN.h, 900, (g, W, H) => {
    const line = (words, y, size, color) => { let px = H * size; g.font = `800 ${px}px ${SANS}`; const wide = g.measureText(words).width; if (wide > W * 0.9) g.font = `800 ${px *= W * 0.9 / wide}px ${SANS}`; g.fillStyle = color; g.fillText(words, W / 2, H * y); };
    g.fillStyle = UI.bg; g.fillRect(0, 0, W, H); g.textAlign = "center"; g.textBaseline = "middle";
    line("BEAT THE GORILLA", 0.17, 0.16, UI.orange);
    for (const [x, letter, color] of [[0.36, "H", "#ffb23e"], [0.64, "T", "#5db0ff"]]) {
      g.fillStyle = color; g.beginPath(); g.arc(W * x, H * 0.5, H * 0.17, 0, Math.PI * 2); g.fill();
      g.fillStyle = UI.bg; g.font = `800 ${H * 0.21}px ${SANS}`; g.fillText(letter, W * x, H * 0.515);
    }
    line("Can he guess your next flip?", 0.84, 0.1, UI.fg);
  }, 0.9));
  const blocks = () => [[AT.x - FOOT.hw, AT.x + FOOT.hw, AT.z - FOOT.hd, AT.z + FOOT.hd, -1, SIGN.y + SIGN.h / 2]];

  const el = (tag, cls, ...children) => { const node = document.createElement(tag); if (cls) node.className = cls; node.append(...children); return node; };
  const button = (cls, words, press) => { const node = el("button", cls, words); node.type = "button"; node.addEventListener("click", press); return node; };

  /** A visit's stand. */
  const create = ({ root, hud, input, targets, fx, sound, host, flipper }) => {
    // The game on the dialog now: its two rounds, which one is on (null between them), the clock of what runs by
    // itself, and what is on show. Null with the dialog shut.
    let game = null, calling = false, hailed = false;
    const sheet = () => el("section", "vault-reader sweep-reader guess-reader");
    const newRound = () => ({ flips: [], right: 0, kept: guess([]) });

    // A flip, judged by the guess kept before it; the next guess is made and kept at once.
    const flip = (round, side) => {
      const was = round.kept, right = was === side;
      round.flips.push(side); if (right) round.right++;
      round.kept = guess(round.flips);
      return { was, right };
    };
    const scoreOf = (round) => `Right ${round.right} of ${round.flips.length}`;

    const intro = () => {
      const go = button("sweep-go", "Start", () => play());
      game.body.replaceChildren(el("h3", "", "“Bet I can guess your next flip.”"),
        el("p", "", `Press heads or tails ${FLIPS} times and try to be random. The gorilla decides each guess before you press.`),
        el("p", "", "Then a coin does the same, and you see the difference."),
        el("p", "vr-muted", "Nothing to win or lose. Nothing is saved or sent."), go);
      go.focus();
    };
    // What a round shows: the last guess, how often it was right against an even half, and every flip so far.
    const table = (title, words) => {
      const said = el("p", "sweep-said", words), score = el("strong", "", "Right 0 of 0"), count = el("span", "vr-muted", `0 of ${FLIPS}`), fill = el("i"), row = el("ol", "guess-row");
      row.setAttribute("aria-hidden", "true");
      const bar = el("div", "guess-bar", fill); bar.setAttribute("aria-hidden", "true");
      game.body.replaceChildren(el("div", "guess-top", el("h3", "", title), count), said, el("div", "guess-top", score, el("span", "vr-muted", "Orange: he guessed it")), bar, row);
      return (round, { was, right }, words) => {
        const side = round.flips.at(-1), n = round.flips.length;
        said.textContent = words(SIDE[was], right); said.dataset.right = right ? "0" : "1";
        score.textContent = scoreOf(round); count.textContent = `${n} of ${FLIPS}`; fill.style.width = `${100 * round.right / n}%`;
        row.append(el("li", right ? "guess-right" : "", SIDE[side][0]));
      };
    };
    const play = () => {
      const round = game.on = game.you = newRound(), show = table("Round 1 · You", "His first guess is in. Your turn.");
      game.coin = null;
      game.pick = (side) => {
        if (game.on !== round) return;
        show(round, flip(round, side), (was, right) => `He guessed ${was}. ${right ? "Right." : "Wrong."}`);
        sound("tick", AT.x, 1, AT.z, 0.5);
        if (round.flips.length === FLIPS) between();
      };
      const picks = [HEADS, 0].map((side) => button(side ? "guess-heads" : "guess-tails", el("span", "", SIDE[side], Object.assign(el("kbd", "", SIDE[side][0]), { ariaHidden: "true" })), () => game.pick(side)));
      game.picks = el("div", "guess-picks", ...picks);
      game.body.append(game.picks); picks[0].focus();
    };
    const between = () => {
      game.on = null; game.clock = 0;
      const go = button("sweep-go", "Now flip the coin", () => { if (game.clock >= HOLD_S) toss(); });
      game.picks.replaceWith(go); go.focus();
    };
    // Round two runs by itself (`update`), on a coin that is fair by the browser's own secure numbers.
    const toss = () => {
      const round = game.on = game.coin = newRound(), show = table("Round 2 · The coin", "Now he has nothing to go on.");
      game.clock = 0;
      game.toss = () => { show(round, flip(round, BL.math.randomInt(2)), (was, right) => `He guessed ${was}. ${right ? "Right." : "Wrong."}`); flipper.press(true); if (round.flips.length === FLIPS) card(); };
      // (the keys still have somewhere to land while it runs)
      game.body.tabIndex = -1; game.body.focus();
    };
    const card = () => {
      const you = habits(game.you.flips), coin = habits(game.coin.flips), ahead = game.you.right * 2 > FLIPS;
      game.on = null;
      const row = (label, mine, its) => el("tr", "", Object.assign(el("th", "", label), { scope: "row" }), el("td", "", String(mine)), el("td", "", String(its)));
      const head = el("tr", "", el("td"), ...["You", "The coin"].map((words) => Object.assign(el("th", "", words), { scope: "col" })));
      const again = button("sweep-go", "Play again", play);
      game.body.replaceChildren(el("h3", "", !you.tell ? "No habit showed this time" : you.clear && ahead ? "What gave you away" : "Your clearest habit"),
        el("p", "guess-tell", you.tell || "Forty flips are too few to show every habit, so this isn't proof that you were random."),
        you.tell && !you.clear ? el("p", "vr-muted", "Only a small lean: a coin can look like this too.") : "",
        el("p", "", `He counts what you tend to do next and bets you'll do it again. ${ahead ? "It worked: he was right more than half the time." : "You held him to half or less this time, but luck alone can do that."}`),
        el("table", "guess-table", el("thead", "", head), el("tbody", "", row("He guessed right", `${game.you.right} of ${FLIPS}`, `${game.coin.right} of ${FLIPS}`), row("Switched sides", `${you.switches} of ${FLIPS - 1}`, `${coin.switches} of ${FLIPS - 1}`), row("Longest run", you.run, coin.run))),
        el("p", "vr-muted", "Against a coin he can only be lucky or unlucky. A good score, yours or the coin's, doesn't show that flips are secure."),
        el("p", "guess-rule", el("strong", "", "Never make up the randomness for a seed phrase or key, and never use flips from this game. "), "Flip a real coin, roll real dice or shuffle real cards. This coin is only a demonstration."), again);
      again.focus({ preventScroll: true }); game.body.parentElement.scrollTop = 0;
      sound("pass", AT.x, 1, AT.z, 0.6);
    };
    const open = () => {
      const body = sheet(), mine = { body, you: null, coin: null, on: null, clock: 0, pick: null, picks: null, toss: null };
      hud.openBoard({ reader: body, title: "Beat the Gorilla", help: "", version: 1, count: 1, index: 0, go() {}, onClose() { if (game === mine) game = null; },
        key: (k) => { const i = ["t", "h"].indexOf(k.toLowerCase()); if (i < 0 || !mine.on || mine.on !== mine.you) return false; mine.pick(i); return true; } });
      game = mine; intro();
      return true;
    };

    // ---- the visit ----
    const stand = createNode({ geometry: STAND(), position: { x: AT.x, y: 0, z: AT.z } }), face = createNode({ geometry: FACE(), position: { x: 0, y: SIGN.y, z: -0.13 }, sightHidden: true });
    addChild(stand, face); addChild(root, stand);
    for (const n of [stand, face]) { input.add(n, { kind: "guess" }, { radius: 0.6 }); targets.push(n); }
    const place = { x: AT.x, z: AT.z, label: "PLAY", tip: "play Beat the Gorilla", press: open };
    const near = (x, z, feet) => Math.abs(feet) < 0.4 && Math.hypot(AT.x - x, AT.z - z) < REACH ? place : null;
    const update = (dt, ear) => {
      if (game) {
        game.clock += dt;
        while (game && game.on && game.on === game.coin && game.clock >= FLIP_S) { game.clock -= FLIP_S; game.toss(); }
      } else if (!hailed && ear.y < LAYOUT.DECK.y - 1 && ear.z < LAYOUT.LOCK.z0 - 0.3 && Math.hypot(AT.x - ear.x, AT.z - ear.z) < HAIL) {
        // (again, if he was out of view the whole time he said it)
        const line = calling && fx.speech(host());
        if (!line) { calling = true; fx.say(host(), "Bet I can guess your next flip.", 4); } else if (line.placed) hailed = true;
      }
    };
    const dispose = () => { game = null; };
    const liveGeometry = (set) => { set.add(STAND()).add(FACE()); };
    return { near, open, update, dispose, liveGeometry, get game() { return game; } };
  };
  BL.cleanroomGuess = { create, guess, habits, blocks, AT, FLIPS };
})();
