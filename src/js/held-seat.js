// A held poker seat away from the Ember Den. A seat sitting out while its player walks (worker/src/games/poker.js `walk`)
// is kept its ten minutes whether or not a page is at the table, so it goes with them out of the den: scene-poker.js
// hands it over as it leaves (`hold`) and takes it back as it enters (`home`). Between, this card (#held-seat, the den's
// own Seat held card) shows the time left in every other place. Sit back takes them to the den, where the scene sits
// them in the chair (`home` answering true). Give up opens the table's own link (game-net.js) just long enough to stand
// them, as the den's Give up does. Run out, the card goes, as the server lets the seat go.
// `create({ go })` from director.js -> { hold, home }; one card for the page's life.
(() => {
  "use strict";
  const BL = window.BL = window.BL || {};
  const GIVE_UP_MS = 10000;
  const create = ({ go }) => {
    const card = document.getElementById("held-seat"), ring = card.querySelector(".poker-held-ring"), clock = ring.querySelector("b");
    const title = card.querySelector("strong"), back = card.querySelector('[data-held="back"]'), giveUp = card.querySelector('[data-held="give-up"]');
    // `held`: { venue, until (ms, this page's clock), full (s, the longest time left seen in the hold) }, null for none.
    let held = null, timer = 0, sitBack = false, link = null, linkTimer = 0;
    const clear = () => { held = null; clearInterval(timer); timer = 0; card.hidden = true; };
    const closeLink = () => { clearTimeout(linkTimer); linkTimer = 0; if (link) link.close(); link = null; giveUp.disabled = false; };
    const tick = () => {
      const left = Math.max(0, Math.ceil((held.until - Date.now()) / 1000));
      if (!left) { closeLink(); clear(); BL.hud.toast("Your held seat was let go. Your chips are back with you."); return; }
      clock.textContent = `${(left / 60) | 0}:${String(left % 60).padStart(2, "0")}`;
      ring.style.setProperty("--held", Math.min(1, left / held.full));
    };
    back.addEventListener("click", () => {
      if (!held) return;
      if (!go("poker")) { BL.hud.toast("Wait for the room to open and try again."); return; }
      sitBack = true;
    });
    giveUp.addEventListener("click", () => {
      if (!held || link) return;
      giveUp.disabled = true;
      let sent = false;
      // The first state says where the seat stands: still held, it is stood up from; already gone, there is nothing to do.
      link = BL.gameNet.open("poker", held.venue, { state: msg => {
        const you = msg.s && msg.s.you;
        if (!you || !link) return;
        if (you.seat < 0) { closeLink(); clear(); BL.hud.toast("Seat given up. Your chips are back with you."); return; }
        if (!sent) sent = link.send({ t: "stand" });
      } });
      linkTimer = setTimeout(() => { closeLink(); BL.hud.toast("The table did not answer. Try again."); }, GIVE_UP_MS);
    });
    return {
      /** The seat held at `venue` until `until` (ms, Date.now's clock), `full` s its longest time left, named `place`. */
      hold({ venue, until, full, place }) {
        closeLink(); clear();
        held = { venue, until, full: Math.max(1, full, (until - Date.now()) / 1000) };
        title.textContent = place; card.hidden = false;
        tick(); if (held) timer = setInterval(tick, 1000);
      },
      /** Back in the den, which shows its own card: this one goes. True when Sit back brought them, to sit them down. */
      home() { const want = sitBack; sitBack = false; closeLink(); clear(); return want; }
    };
  };
  BL.heldSeat = { create };
})();
