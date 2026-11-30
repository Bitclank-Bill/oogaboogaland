// Play-chip Hold'em. Local practice uses a private shuffled deck. The sealed
// variant deals public encrypted-deck positions and never receives a whole deck.
//
// Seats. Every seat in a snapshot carries `state`:
//   "playing"    dealt into the hand in play, or dealt into the next one;
//   "waiting"    sat down during a hand: not dealt in; when the hand ends it turns into "postBB" or "waitBB" by its plan;
//   "waitBB"     waiting for the big blind: dealt in, with no extra post, on the hand whose big blind falls to its seat;
//   "postBB"     posts a live big blind and plays the next hand, wherever it sits (a seat that would be the big blind
//                just posts its blind). The card-room button rule: a new seat between the button and the small blind
//                waits until the button has passed it;
//   "sittingOut" not dealt in until `back(id)` (two timeouts in a row sit a player out, as `sitOut(id)` does by choice).
// and `plan` ("post" | "wait"), the choice a waiting seat takes when its hand ends (`choose(id, plan)` changes it).
// `join(id, name, bot, index, plan)` seats anyone at any time but a bot mid-hand; while the table has no button yet or
// fewer than two funded players are playing, a new seat plays the next hand with no post. Computer opponents always
// play. A seat not in the hand in play may stand at any time.
//
// The clock (practice tables; the sealed variant has none, its host keeps the time). `tick(now)` hands the rules the
// page's table clock, in seconds, never decreasing (the scene's `session.clock`, which stands still while practice is
// paused). The snapshot's `clock` is null while no one is to act, else `{ seat, actEnd, bankEnd, bankLeft }` in that
// time base: `actEnd` when the action clock (ACT_TIME) runs out, `bankEnd` when the time bank would run out if drawn
// (equal to `actEnd` with no bank left) and `bankLeft` the bank before this turn. A decision past `actEnd` draws the
// bank down by the overrun; at `bankEnd` the player checks if they can, else folds, and the bank is spent; two
// timeouts in a row sit the player out. The bank starts at BANK_MAX, carries between hands and refills BANK_REFILL
// seconds every REFILL_HANDS hands a seat is dealt, up to BANK_MAX.
(() => {
  "use strict";
  // Loadable as a classic script on the page and in Node, and as a module import in a Worker (no `window` there): a
  // host for the tables, such as the Durable Object poker host, imports this file and reads `BL.pokerRules.TABLES`.
  const scope = typeof window === "undefined" ? globalThis : window;
  const BL = scope.BL = scope.BL || {};
  // TABLES is the one count of the Ember Den's poker tables: the room lays out that many (poker-models.js), the live
  // floor keeps that many snapshots (poker-live.js) and every host serves that many (server/poker, poker-match.js).
  const TABLES = 8, SEATS = 9, BUY_IN = 1000, SMALL = 5, BIG = 10;
  const ACT_TIME = 15, BANK_MAX = 30, BANK_REFILL = 5, REFILL_HANDS = 10, TIMEOUTS_OUT = 2;
  const PLANS = ["post", "wait"];
  const LABELS = ["High card", "Pair", "Two pair", "Three of a kind", "Straight", "Flush", "Full house", "Four of a kind", "Straight flush"];
  const word = new Uint32Array(1);
  const randomInt = (bound) => {
    if (!Number.isInteger(bound) || bound < 1 || bound > 0x100000000) throw new RangeError("Invalid random bound");
    if (!globalThis.crypto?.getRandomValues) throw new Error("Secure random is unavailable. No hand was dealt.");
    const limit = 0x100000000 - 0x100000000 % bound;
    do { globalThis.crypto.getRandomValues(word); } while (word[0] >= limit);
    return word[0] % bound;
  };
  const shuffledDeck = () => {
    const deck = Array.from({ length: 52 }, (_, i) => i);
    for (let i = 51; i > 0; i--) { const j = randomInt(i + 1), c = deck[i]; deck[i] = deck[j]; deck[j] = c; }
    return deck;
  };
  const rank = c => c % 13 + 2;
  const suit = c => Math.floor(c / 13);
  const cardName = c => "23456789TJQKA"[c % 13] + "♣♦♥♠"[suit(c)];
  const five = cards => {
    const rs = cards.map(rank).sort((a, b) => b - a), counts = new Map();
    for (const r of rs) counts.set(r, (counts.get(r) || 0) + 1);
    const groups = [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
    const flush = cards.every(c => suit(c) === suit(cards[0]));
    const unique = [...counts.keys()];
    const straight = unique.length === 5 && (rs[0] - rs[4] === 4 ? rs[0] : rs.join() === "14,5,4,3,2" ? 5 : 0);
    let category = 0, kickers = rs;
    if (straight && flush) { category = 8; kickers = [straight]; }
    else if (groups[0][1] === 4) { category = 7; kickers = groups.map(g => g[0]); }
    else if (groups[0][1] === 3 && groups[1][1] === 2) { category = 6; kickers = groups.map(g => g[0]); }
    else if (flush) category = 5;
    else if (straight) { category = 4; kickers = [straight]; }
    else if (groups[0][1] === 3) { category = 3; kickers = groups.map(g => g[0]); }
    else if (groups[0][1] === 2) { category = groups[1][1] === 2 ? 2 : 1; kickers = groups.map(g => g[0]); }
    let score = category;
    for (let i = 0; i < 5; i++) score = score * 15 + (kickers[i] || 0);
    return { score, category, name: LABELS[category] };
  };
  const evaluate = cards => {
    if (!Array.isArray(cards) || cards.length < 5 || cards.length > 7 || new Set(cards).size !== cards.length || cards.some(c => !Number.isInteger(c) || c < 0 || c > 51)) throw new Error("Expected five to seven distinct cards");
    let best = null;
    for (let a = 0; a < cards.length - 4; a++) for (let b = a + 1; b < cards.length - 3; b++)
      for (let c = b + 1; c < cards.length - 2; c++) for (let d = c + 1; d < cards.length - 1; d++)
        for (let e = d + 1; e < cards.length; e++) {
          const result = five([cards[a], cards[b], cards[c], cards[d], cards[e]]);
          if (!best || result.score > best.score) best = result;
        }
    return best;
  };
  // Pure settlement also permits independently specified fixtures. Folded chips stay in
  // their side pots; uncalled excess returns to its owner. Odd chips go left of the button.
  const settle = (seats, board, dealer) => {
    const awards = new Array(SEATS).fill(0), pots = [];
    const levels = [...new Set(seats.filter(Boolean).map(s => s.totalBet).filter(Boolean))].sort((a, b) => a - b);
    const scores = seats.map(s => s && s.inHand && !s.folded ? evaluate(s.cards.concat(board)).score : -1);
    let previous = 0;
    for (const level of levels) {
      const contributors = seats.map((s, i) => s && s.totalBet >= level ? i : -1).filter(i => i >= 0);
      const amount = (level - previous) * contributors.length;
      const eligible = contributors.filter(i => scores[i] >= 0);
      const best = Math.max(...eligible.map(i => scores[i]));
      const winners = contributors.length === 1 ? contributors : eligible.filter(i => scores[i] === best);
      if (!winners.length) throw new Error("Pot has no eligible player");
      winners.sort((a, b) => (a - dealer + SEATS - 1) % SEATS - (b - dealer + SEATS - 1) % SEATS);
      const share = Math.floor(amount / winners.length), remainder = amount % winners.length;
      winners.forEach((i, n) => { awards[i] += share + (n < remainder ? 1 : 0); });
      pots.push({ amount, winners: winners.slice(), refund: contributors.length === 1 });
      previous = level;
    }
    return { awards, pots };
  };
  const create = (sealed = false, initial = null) => {
    const seats = new Array(SEATS).fill(null);
    let deck = [], cursor = 0, board = [], phase = "waiting", turn = -1, dealer = -1;
    let currentBet = 0, lastRaise = BIG, hand = 0, version = 0, lastPot = 0, result = null, history = [], smallBlind = -1, bigBlind = -1;
    let known = new Map(), before = null, beforeDealer = -1;
    const clockOn = !sealed;
    let now = 0, actEnd = 0, bankEnd = 0, bankLeft = 0;
    const seatOf = (id, name, bot, stack, state, plan) => ({ id, name, bot, stack, cards: [], inHand: false, folded: false, roundBet: 0, totalBet: 0, acted: false, lastActedBet: 0, lastAction: "",
      state, plan, bank: BANK_MAX, timeouts: 0, hands: 0 });
    if (initial) {
      if (!sealed || !Array.isArray(initial.seats) || initial.seats.length !== SEATS || !Number.isInteger(initial.dealer) || initial.dealer < -1 || initial.dealer >= SEATS || !Number.isSafeInteger(initial.hand) || initial.hand < 0 || !Number.isSafeInteger(initial.version) || initial.version < 0) throw new Error("Invalid table checkpoint");
      const ids = new Set();
      initial.seats.forEach((s, i) => {
        if (!s) return;
        if (typeof s.id !== "string" || !s.id || ids.has(s.id) || typeof s.name !== "string" || s.name.length > 32 || !Number.isSafeInteger(s.stack) || s.stack < 0 || s.stack > 1000000000) throw new Error("Invalid checkpoint seat");
        ids.add(s.id); seats[i] = seatOf(s.id, s.name, false, s.stack, "playing", "post");
      });
      dealer = initial.dealer; hand = initial.hand; version = initial.version;
    }
    const playing = () => phase !== "waiting" && phase !== "showdown";
    const log = text => { history.push(text); if (history.length > 12) history.shift(); version++; };
    const pot = () => seats.reduce((n, s) => n + (s ? s.totalBet : 0), 0);
    const next = (from, predicate) => {
      for (let n = 1; n <= SEATS; n++) { const i = (from + n + SEATS) % SEATS; if (seats[i] && predicate(seats[i])) return i; }
      return -1;
    };
    const contenders = () => seats.filter(s => s && s.inHand && !s.folded);
    const planned = s => s.plan === "wait" ? "waitBB" : "postBB";
    const playingFunded = () => { let n = 0; for (const s of seats) if (s && s.state === "playing" && s.stack > 0) n++; return n; };
    // The turn's clock, stamped as the turn reaches a seat. A seat sitting out acts at once (its clock already out).
    const stamp = () => {
      if (!clockOn || turn < 0) return;
      const s = seats[turn];
      bankLeft = s.bank;
      if (s.state === "sittingOut") { actEnd = bankEnd = now; return; }
      actEnd = now + ACT_TIME; bankEnd = actEnd + bankLeft;
    };
    const pay = (s, amount) => { const paid = Math.min(s.stack, amount); s.stack -= paid; s.roundBet += paid; s.totalBet += paid; };
    const finish = () => {
      if (sealed && contenders().length > 1 && (board.some(c => !known.has(c)) || contenders().some(s => s.cards.some(c => !known.has(c))))) { phase = "reveal"; turn = -1; version++; return; }
      lastPot = pot();
      if (contenders().length === 1) {
        const winner = seats.indexOf(contenders()[0]), awards = new Array(SEATS).fill(0); awards[winner] = lastPot;
        result = { awards, pots: [{ amount: lastPot, winners: [winner], refund: false }], revealed: false };
      } else result = { ...settle(sealed ? seats.map(s => s && ({ ...s, cards: s.cards.map(c => known.get(c)) })) : seats, sealed ? board.map(c => known.get(c)) : board, dealer), revealed: true };
      result.names = seats.map(s => s?.name || null);
      result.awards.forEach((amount, i) => { if (seats[i]) seats[i].stack += amount; });
      for (const s of seats) if (s) { s.roundBet = s.totalBet = 0; if (s.state === "waiting") s.state = planned(s); }
      phase = "showdown"; turn = -1;
      log(result.awards.map((n, i) => n ? `${seats[i].name} +${n}` : "").filter(Boolean).join(" · "));
    };
    const street = () => {
      if (phase === "river") { finish(); return; }
      cursor++; // Burn one card on every street, including an all-in runout.
      const count = phase === "preflop" ? 3 : 1;
      for (let i = 0; i < count; i++) board.push(deck[cursor++]);
      phase = phase === "preflop" ? "flop" : phase === "flop" ? "turn" : "river";
      currentBet = 0; lastRaise = BIG;
      for (const s of seats) if (s) { s.roundBet = 0; s.acted = false; s.lastActedBet = 0; if (!s.folded && s.stack > 0) s.lastAction = ""; }
      log(phase[0].toUpperCase() + phase.slice(1));
    };
    const advance = from => {
      if (contenders().length === 1) { finish(); return; }
      const funded = contenders().filter(s => s.stack > 0);
      // With only one player who can still bet, do not demand chips into a dry
      // side pot (notably when the big blind is all in for less than its blind).
      if (funded.length === 1) currentBet = Math.min(currentBet, Math.max(...contenders().filter(s => s !== funded[0]).map(s => s.roundBet)));
      if (!funded.length || funded.length === 1 && funded[0].roundBet >= currentBet) {
        while (playing() && phase !== "reveal") street();
        return;
      }
      turn = next(from, s => s.inHand && !s.folded && s.stack > 0 && (!s.acted || s.roundBet < currentBet));
      if (turn < 0) { street(); if (playing() && phase !== "reveal") advance(dealer); }
      else stamp();
    };
    const join = (id, name, bot = false, index = -1, plan = "post") => {
      if ((bot || sealed) && playing()) throw new Error("Take a seat between hands");
      if (typeof id !== "string" || !id.length || seats.some(s => s && s.id === id)) throw new Error("Player already seated or invalid");
      if (!PLANS.includes(plan)) throw new Error("Choose to post or wait for the big blind");
      if (index === -1) index = seats.indexOf(null);
      if (!Number.isInteger(index) || index < 0 || index >= SEATS || seats[index]) throw new Error("No free seat");
      // A sealed table's checkpoint keeps no seat states, so there everyone plays the next hand.
      const state = bot || sealed ? "playing" : playing() ? "waiting" : dealer < 0 || playingFunded() < 2 ? "playing" : plan === "wait" ? "waitBB" : "postBB";
      seats[index] = seatOf(id, String(name).slice(0, 32), !!bot, BUY_IN, state, plan);
      log(`${seats[index].name} takes seat ${index + 1}`); return index;
    };
    const leave = id => {
      const i = seats.findIndex(s => s && s.id === id);
      if (i < 0) return;
      if (playing() && seats[i].inHand) throw new Error("Stand between hands; your committed chips stay in this hand");
      log(`${seats[i].name} stands`); seats[i] = null;
    };
    // A waiting seat's choice: post the big blind and play the next hand, or wait for the big blind to reach it.
    const choose = (id, plan) => {
      const s = seats.find(s => s && s.id === id);
      if (!s) throw new Error("Take a seat first");
      if (!PLANS.includes(plan)) throw new Error("Choose to post or wait for the big blind");
      if (s.plan === plan) return;
      s.plan = plan;
      if (s.state === "postBB" || s.state === "waitBB") s.state = planned(s);
      version++;
    };
    // Back from sitting out: into the hand still in play if the seat is in it, else by its plan.
    const back = id => {
      const s = seats.find(s => s && s.id === id);
      if (!s || s.state !== "sittingOut") return;
      s.timeouts = 0; s.state = playing() && s.inHand && !s.folded ? "playing" : planned(s);
      log(`${s.name} is back`);
    };
    // Sitting out by choice: not dealt in from the next hand; a hand the seat is in plays on, its turns checked or folded
    // at once, as a seat sat out by its timeouts.
    const sitOut = id => {
      const s = seats.find(s => s && s.id === id);
      if (!s || s.bot || sealed || s.state === "sittingOut") return;
      s.state = "sittingOut"; log(`${s.name} sits out`);
      if (turn >= 0 && seats[turn] === s) stamp();
    };
    const refill = id => {
      if (playing()) throw new Error("Refill between hands");
      const s = seats.find(s => s && s.id === id);
      if (!s || s.stack >= BUY_IN) return;
      s.stack = BUY_IN; log(`${s.name} refills free play chips`);
    };
    const start = () => {
      if (playing()) throw new Error("A hand is already running");
      if (seats.filter(s => s && s.stack > 0 && s.state !== "sittingOut").length < 2) throw new Error("At least two funded players are needed");
      const fresh = sealed ? Array.from({ length: 52 }, (_, i) => i) : shuffledDeck(); // Fail before mutating any hand or balance.
      before = seats.map(s => s?.stack ?? null); beforeDealer = dealer; known = new Map();
      deck = fresh; cursor = 0; board = []; result = null; lastPot = 0; hand++; phase = "preflop";
      currentBet = BIG; lastRaise = BIG;
      for (const s of seats) if (s) {
        s.cards = []; s.inHand = false; s.folded = false; s.roundBet = s.totalBet = 0; s.acted = false; s.lastActedBet = 0; s.lastAction = "";
        if (s.state === "waiting") s.state = planned(s);
      }
      // Fewer than two playing: the game is starting again, and everyone waiting plays with no post.
      if (playingFunded() < 2) for (const s of seats) if (s && s.stack > 0 && (s.state === "postBB" || s.state === "waitBB")) s.state = "playing";
      const regular = s => s.state === "playing" && s.stack > 0;
      dealer = next(dealer, regular);
      // The button rule: a seat posting in, between the button and the first player after it, waits for the button.
      const first = next(dealer, regular), span = (first - dealer + SEATS) % SEATS || SEATS;
      seats.forEach((s, i) => { if (s) s.inHand = regular(s) || s.state === "postBB" && s.stack > 0 && !((i - dealer + SEATS) % SEATS < span && i !== dealer); });
      let count = contenders().length;
      // Positions as at three or more; a seat waiting for the big blind is dealt in on the hand its seat is the big blind.
      let sb = next(dealer, s => s.inHand), bb = next(sb, s => s.inHand || s.state === "waitBB" && s.stack > 0);
      if (!seats[bb].inHand) { seats[bb].inHand = true; count++; }
      if (count === 2) { sb = dealer; bb = next(dealer, s => s.inHand); }
      let at = dealer;
      for (let round = 0; round < 2; round++) for (let n = 0; n < count; n++) { at = next(at, s => s.inHand); seats[at].cards.push(deck[cursor++]); }
      pay(seats[sb], SMALL); pay(seats[bb], BIG);
      smallBlind = sb; bigBlind = bb; seats[sb].lastAction = "Small blind"; seats[bb].lastAction = "Big blind";
      log(`Hand ${hand} · blinds ${SMALL}/${BIG}`);
      // A seat posting in out of the blinds posts a live big blind: it has the option when the action comes round.
      seats.forEach((s, i) => { if (s && s.inHand && s.state === "postBB" && i !== sb && i !== bb) { pay(s, BIG); s.lastAction = "Big blind"; log(`${s.name} posts the big blind`); } });
      for (const s of seats) if (s && s.inHand) {
        s.state = "playing"; s.hands++;
        if (s.hands % REFILL_HANDS === 0) s.bank = Math.min(BANK_MAX, s.bank + BANK_REFILL);
      }
      advance(bb);
    };
    const legal = id => {
      const s = seats[turn];
      if (!playing() || !s || s.id !== id) return null;
      const call = Math.min(s.stack, Math.max(0, currentBet - s.roundBet)), max = s.roundBet + s.stack;
      const rights = !s.acted || currentBet - s.lastActedBet >= lastRaise;
      const canRaise = rights && max > currentBet && contenders().some(o => o !== s && o.stack > 0);
      return { call, check: call === 0, canRaise, min: currentBet + lastRaise, max };
    };
    const play = (id, action, amount, timedOut) => {
      const l = legal(id); if (!l) throw new Error("Wait for your turn");
      const s = seats[turn], from = turn;
      if (action !== "fold" && action !== "check" && action !== "call" && action !== "raise") throw new Error("Unknown action");
      if (action === "check" && l.call) throw new Error("You must call or fold");
      if (action === "raise" && (!l.canRaise || !Number.isSafeInteger(amount) || amount <= currentBet || amount > l.max || amount < l.min && amount !== l.max)) throw new Error("Invalid raise; use the minimum or your all-in amount");
      if (clockOn && !timedOut) { if (now > actEnd) s.bank = Math.max(0, bankLeft - (now - actEnd)); s.timeouts = 0; }
      if (action === "fold") { s.folded = true; s.lastAction = "Fold"; log(`${s.name} folds`); }
      else if (action === "check" || action === "call") {
        pay(s, l.call); s.lastAction = s.stack === 0 ? "All in" : l.call ? "Call" : "Check"; log(`${s.name} ${l.call ? `calls ${l.call}` : "checks"}`);
      } else if (action === "raise") {
        const size = amount - currentBet, opening = currentBet === 0;
        pay(s, amount - s.roundBet); currentBet = amount;
        if (size >= lastRaise) lastRaise = size;
        s.lastAction = s.stack === 0 ? "All in" : opening ? "Bet" : "Raise";
        log(`${s.name} raises to ${amount}${s.stack === 0 ? " · all in" : ""}`);
      }
      s.acted = true; s.lastActedBet = currentBet; advance(from);
    };
    const act = (id, action, amount) => play(id, action, amount, false);
    // The table clock moves on to `t`; a turn past its time bank checks or folds. Returns whether the table changed.
    const tick = t => {
      if (typeof t !== "number" || !(t >= now)) throw new RangeError("Table time must be a number that never goes back");
      now = t;
      if (!clockOn || !playing() || turn < 0 || now < bankEnd) return false;
      const s = seats[turn], l = legal(s.id);
      if (s.state !== "sittingOut") {
        s.bank = 0; log(`${s.name}'s time runs out`);
        if (++s.timeouts >= TIMEOUTS_OUT) { s.state = "sittingOut"; log(`${s.name} sits out`); }
      }
      play(s.id, l.check ? "check" : "fold", undefined, true);
      return true;
    };
    const snapshot = (viewer = null) => ({
      phase, turn, dealer, smallBlind, bigBlind, currentBet, hand, version, pot: pot(), lastPot, board: sealed ? board.map(c => known.get(c) ?? null) : board.slice(), history: history.slice(),
      result: result ? { revealed: result.revealed, names: result.names.slice(), awards: result.awards.slice(), pots: result.pots.map(p => ({ ...p, winners: p.winners.slice() })) } : null,
      clock: clockOn && playing() && turn >= 0 ? { seat: turn, actEnd, bankEnd, bankLeft } : null,
      seats: seats.map(s => s ? { id: s.id, name: s.name, bot: s.bot, stack: s.stack, inHand: s.inHand, folded: s.folded, roundBet: s.roundBet, totalBet: s.totalBet, lastAction: s.lastAction, state: s.state, plan: s.plan,
        cards: s.id === viewer || phase === "showdown" && result?.revealed && s.inHand && !s.folded ? s.cards.map(c => sealed ? known.get(c) ?? null : c) : s.cards.map(() => null) } : null),
      legal: legal(viewer)
    });
    const api = { join, leave, choose, back, sitOut, refill, start, act, tick, snapshot, get version() { return version; }, get playing() { return playing(); } };
    if (sealed) Object.assign(api, {
      checkpoint: () => ({ seats: seats.map(s => s && ({ id: s.id, name: s.name, stack: s.stack })), dealer, hand, version }),
      plan: () => ({ holes: seats.map(s => s?.inHand ? { id: s.id, positions: s.cards.slice(), folded: s.folded } : null), board: board.slice(), reveal: phase === "reveal" }),
      open: entries => {
        const allowed = new Set(board); if (phase === "reveal") for (const s of contenders()) for (const c of s.cards) allowed.add(c);
        const copy = new Map(known);
        for (const entry of entries) {
          if (!Array.isArray(entry) || entry.length !== 2) throw new Error("Invalid opening");
          const [position, card] = entry;
          if (!allowed.has(position) || !Number.isInteger(card) || card < 0 || card > 51 || copy.has(position) && copy.get(position) !== card) throw new Error("Unauthorized card opening");
          copy.set(position, card);
        }
        if (new Set(copy.values()).size !== copy.size) throw new Error("Duplicate card opening");
        known = copy; version++;
      },
      resolve: () => { if (phase !== "reveal") throw new Error("Not at showdown"); finish(); },
      abort: () => {
        if (!playing() || !before) throw new Error("No hand to refund");
        seats.forEach((s, i) => { if (s) { s.stack = before[i]; s.roundBet = s.totalBet = 0; s.cards = []; s.inHand = false; s.folded = false; s.lastAction = ""; if (s.state === "waiting") s.state = planned(s); } });
        dealer = beforeDealer; phase = "waiting"; turn = -1; deck = []; board = []; known.clear(); result = null; lastPot = 0; smallBlind = bigBlind = -1; log("Hand canceled · all play chips refunded");
      }
    });
    return api;
  };
  // Bot receives precisely the same filtered view as a human, never the table's deck. `botDecide` makes the decision
  // ({ action, amount }, or null off turn) without acting, so a page can take its time over it (nothing at the table
  // moves while it is the bot's turn); `botAction` decides and acts at once.
  const botDecide = (table, id) => {
    const s = table.snapshot(id), l = s.legal; if (!l) return null;
    const own = s.seats[s.turn], rs = own.cards.map(rank), roll = randomInt(100);
    const strong = s.board.length >= 3 ? evaluate(own.cards.concat(s.board)).category >= 2 : rs[0] === rs[1] || Math.min(...rs) >= 10;
    if (l.canRaise && l.max >= l.min && roll < (strong ? 30 : 5)) return { action: "raise", amount: Math.min(l.max, l.min + BIG * (strong ? 2 : 0)) };
    if (l.call && !strong && roll < (l.call > own.stack / 3 ? 65 : 18)) return { action: "fold", amount: undefined };
    return { action: l.check ? "check" : "call", amount: undefined };
  };
  const botAction = (table, id) => { const d = botDecide(table, id); if (d) table.act(id, d.action, d.amount); };
  BL.pokerRules = { TABLES, SEATS, BUY_IN, SMALL, BIG, ACT_TIME, BANK_MAX, BANK_REFILL, REFILL_HANDS, TIMEOUTS_OUT, randomInt, shuffledDeck, evaluate, settle, create: () => create(), createSealed: initial => create(true, initial), botDecide, botAction, cardName };
})();
