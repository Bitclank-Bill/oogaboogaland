// A hosted table's presentation on the server's clock (#955, #962): what every page's dealer shows, in the order the
// rules did it, each event stamped with when it starts and ends, so a decision's clock opens only once its cards are
// down, every page agrees on the moment shown, and a page that comes late starts there. An event is
// `[hand, n, kind, a, b, at, until]`: its id is the hand and its place `n` in it, `a` a seat (HOLE, FOLD, REVEAL), a
// board slot (BOARD) or 1 at a contested showdown (RESULT), `b` a hole card's round. No event carries a card: faces
// come from each page's own state. The kinds are numbered as the page's presentation sequence numbers them
// (poker-rules.js `PLAY`, #955; its 7 is a refunded sealed hand's, which a hosted table never has), then the collect and
// the shuffle the dealer's hands do after a result.
export const PLAY = Object.freeze({ HOLE: 1, BURN: 2, BOARD: 3, FOLD: 4, REVEAL: 5, RESULT: 6, COLLECT: 8, SHUFFLE: 9 });
// The dealer's timings, ms, the page's own (poker-deal.js, #955): the reach to the deck and the beat after a card leaves
// it, a flight's time and more a metre, the fold and reveal beats, a hand turned over, the showdown's hold (or a fold
// win's), the collect's beat a card and last flight, and the shuffle (gather, two rounds, cut, home). No card flies past
// FLY_REACH metres, the felt's far edge from the deck.
const TAKE = 120, BEAT_HOLE = 120, BEAT_BURN = 220, BEAT_BOARD = 160, FLY = 200, FLY_M = 100, FLY_REACH = 3.6;
const BEAT_FOLD = 120, BEAT_REVEAL = 220, SHOW = 2200, FOLD_WIN = 1100, PICK = 45, BACK = 400;
const SHUFFLE = 350 + 2 * (220 + 450 + 320 + 200) + 600 + 300;
export const CARD_MS = Object.freeze({ [PLAY.HOLE]: TAKE + BEAT_HOLE, [PLAY.BURN]: TAKE + BEAT_BURN, [PLAY.BOARD]: TAKE + BEAT_BOARD });
/** From a card event's start until its card lies on the felt, at most. */
export const LAND_MS = TAKE + FLY + FLY_M * FLY_REACH;

export const createPlay = () => {
  // `last`: the table as last read ({ hand, folded, board, over }). `next`: when the dealer is free for another event;
  // `down`: when the last hole or board card lies on the felt.
  let events = [], next = 0, down = 0, n = 0, last = { hand: 0, folded: [], board: 0, over: true };
  const push = (hand, kind, a, b, ms, at) => {
    // As the page's dealer, a fold, a reveal and the collect wait for the cards before them to land.
    const from = Math.max(at, next, kind > PLAY.BOARD ? down : 0);
    next = from + ms;
    if (kind <= PLAY.BOARD) down = from + LAND_MS;
    events.push([hand, n++, kind, a, b, from, next]);
  };
  return {
    /** Adds what moved since the last read, from the rules' public snapshot `s`, queued behind what still plays. */
    read(s, at) {
      const playing = s.phase !== "waiting" && s.phase !== "showdown";
      if (s.hand !== last.hand) {
        // The last hand's events go once shown; those still playing (its collect and shuffle) stay until the next deal.
        events = events.filter((e) => e[6] > at);
        n = 0;
        const order = [];
        for (let k = 1; k <= s.seats.length; k++) { const j = (s.dealer + k) % s.seats.length; if (s.seats[j] && s.seats[j].inHand) order.push(j); }
        for (let round = 0; round < 2; round++) for (const j of order) push(s.hand, PLAY.HOLE, j, round, CARD_MS[PLAY.HOLE], at);
        last = { hand: s.hand, folded: s.seats.map(() => false), board: 0, over: false };
      }
      if (last.over) return;
      s.seats.forEach((x, j) => {
        if (!x || !x.inHand || !x.folded || last.folded[j]) return;
        last.folded[j] = true;
        push(s.hand, PLAY.FOLD, j, 0, BEAT_FOLD, at);
      });
      while (last.board < s.board.length) {
        push(s.hand, PLAY.BURN, 0, 0, CARD_MS[PLAY.BURN], at);
        for (let k = last.board ? 1 : 3; k > 0; k--) push(s.hand, PLAY.BOARD, last.board++, 0, CARD_MS[PLAY.BOARD], at);
      }
      if (playing) return;
      last.over = true;
      const dealt = s.seats.filter((x) => x && x.inHand).length, shown = !!s.result && s.result.revealed;
      if (shown) for (let k = 1; k <= s.seats.length; k++) { const j = (s.dealer + k) % s.seats.length, x = s.seats[j]; if (x && x.inHand && !x.folded) push(s.hand, PLAY.REVEAL, j, 0, BEAT_REVEAL, at); }
      push(s.hand, PLAY.RESULT, shown ? 1 : 0, 0, shown ? SHOW : FOLD_WIN, at);
      // The board, its burns and every hand, back into the deck.
      const cards = 2 * dealt + s.board.length + Math.max(0, s.board.length - 2);
      push(s.hand, PLAY.COLLECT, 0, 0, (cards - 1) * PICK + BACK, at);
      push(s.hand, PLAY.SHUFFLE, 0, 0, SHUFFLE, at);
    },
    /** When the last card dealt lies on the felt: a decision's clock opens no sooner. */
    get down() { return down; },
    get events() { return events; },
    /** Moves everything on by d ms (a table that slept mid-hand). */
    shift(d) { next += d; down += d; for (const e of events) { e[5] += d; e[6] += d; } },
    dump: () => structuredClone({ events, next, down, n, last }),
    load(d) { ({ events, next, down, n, last } = structuredClone(d)); }
  };
};
