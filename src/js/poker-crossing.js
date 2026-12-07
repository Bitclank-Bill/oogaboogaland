// Ember Den's crossing: the bridge from the bar end's balustrade out over the water to the chapel's island, and the
// island itself. Every later part (the deck, the island's ground, the chapel on it, the walkers) reads this one layout,
// so what a visitor sees and what holds them up cannot disagree.
//
// Metres, in the room's frame: the bridge leaves the terrace through the balustrade at z = HEAD_Z, on the line of the
// bookcase door (x = X), and runs LENGTH out to the island's north edge at LAND_Z. The island is a rectangle round the
// chapel: a FORECOURT before its door and an APRON along its other three sides. `clear` is the walk rule out there; it
// leaves moves wholly inside the chapel to the lounge's walk and moves wholly on the terrace to the promenade's.
(() => {
  "use strict";
  const BL = window.BL, G = BL.pokerGlazing;
  const X = -G.BOOK_X, HEAD_Z = -G.RAIL.z, LENGTH = 45, LAND_Z = HEAD_Z - LENGTH, HALF = 2, DECK_Y = G.TERRACE.top;
  const FORECOURT = 5, APRON = 4, CHAPEL = Object.freeze({ w: 32.5, d: 35.2 });
  const FRONT_Z = LAND_Z - FORECOURT, CHAPEL_Z = FRONT_Z - CHAPEL.d / 2, BACK_Z = CHAPEL_Z - CHAPEL.d / 2, DOOR_HALF = G.BOOK_HALF;
  const ISLAND = Object.freeze({ x0: X - CHAPEL.w / 2 - APRON, x1: X + CHAPEL.w / 2 + APRON, z0: BACK_Z - APRON, z1: LAND_Z });
  const ZONE = Object.freeze({ HALL: 0, BRIDGE: 1, ISLAND: 2, CHAPEL: 3 });
  const CW = CHAPEL.w / 2;

  const progress = (z) => Math.min(1, Math.max(0, (HEAD_Z - z) / LENGTH));
  const inChapel = (x, z) => Math.abs(x - X) < CW && z > BACK_Z && z < FRONT_Z;
  const zoneAt = (x, z) => {
    if (inChapel(x, z)) return ZONE.CHAPEL;
    if (x >= ISLAND.x0 && x <= ISLAND.x1 && z >= ISLAND.z0 && z <= ISLAND.z1) return ZONE.ISLAND;
    if (Math.abs(x - X) <= HALF && z >= LAND_Z && z <= HEAD_Z) return ZONE.BRIDGE;
    return ZONE.HALL;
  };
  // The deck and the island's ground, each inset by the body's radius, meet on the line z = LAND_Z - r: the deck
  // reaches down to it and the island up to it, so a move between them splits there into two pieces, one in each.
  const onDeck = (x, z, r) => Math.abs(x - X) <= HALF - r && z >= LAND_Z - r && z <= HEAD_Z;
  const onIsland = (x, z, r) => x >= ISLAND.x0 + r && x <= ISLAND.x1 - r && z >= ISLAND.z0 + r && z <= LAND_Z - r;
  // Whether the segment a-b meets the box x0..x1 by z0..z1 (a slab test, closed at its faces).
  const meetsBox = (ax, az, bx, bz, x0, x1, z0, z1) => {
    let lo = 0, hi = 1;
    const dx = bx - ax, dz = bz - az;
    if (dx === 0) { if (ax < x0 || ax > x1) return false; }
    else { let t0 = (x0 - ax) / dx, t1 = (x1 - ax) / dx; if (t0 > t1) { const t = t0; t0 = t1; t1 = t; } lo = Math.max(lo, t0); hi = Math.min(hi, t1); }
    if (dz === 0) { if (az < z0 || az > z1) return false; }
    else { let t0 = (z0 - az) / dz, t1 = (z1 - az) / dz; if (t0 > t1) { const t = t0; t0 = t1; t1 = t; } lo = Math.max(lo, t0); hi = Math.min(hi, t1); }
    return lo <= hi;
  };
  // The chapel's front wall grown by r, either side of the door's slot (|x - X| <= DOOR_HALF - r), which stays open.
  const meetsFront = (ax, az, bx, bz, r) => {
    const open = DOOR_HALF - r;
    return meetsBox(ax, az, bx, bz, X - CW - r, X - open, FRONT_Z, FRONT_Z + r) || meetsBox(ax, az, bx, bz, X + open, X + CW + r, FRONT_Z, FRONT_Z + r);
  };
  // A radius over HALF or DOOR_HALF closes the deck or the door (walkers use about 0.4).
  const clear = (ax, az, bx, bz, r) => {
    const aHall = az > HEAD_Z, bHall = bz > HEAD_Z;
    if (aHall && bHall) return true; // the promenade's to judge
    if (aHall || bHall) {
      // Through the balustrade only where the deck meets it.
      return Math.abs(ax - X) <= HALF - r && Math.abs(bx - X) <= HALF - r && (aHall ? onDeck(bx, bz, r) : onDeck(ax, az, r));
    }
    // Inside here takes the sill's line itself, so a step to or from it is the door's to judge.
    const aIn = Math.abs(ax - X) < CW && az > BACK_Z && az <= FRONT_Z, bIn = Math.abs(bx - X) < CW && bz > BACK_Z && bz <= FRONT_Z;
    if (aIn && bIn) return true; // the lounge's to judge
    if (aIn || bIn) {
      // In or out only across the front wall within the door, to or from the island's ground before it.
      const ox = aIn ? bx : ax, oz = aIn ? bz : az, ix = aIn ? ax : bx, iz = aIn ? az : bz;
      if (oz <= FRONT_Z || !onIsland(ox, oz, r)) return false;
      const x = ix + (ox - ix) * (FRONT_Z - iz) / (oz - iz);
      return Math.abs(x - X) <= DOOR_HALF - r && !meetsFront(x, FRONT_Z, ox, oz, r);
    }
    const aDeck = onDeck(ax, az, r), bDeck = onDeck(bx, bz, r);
    if (aDeck && bDeck) return true;
    const aIsle = onIsland(ax, az, r), bIsle = onIsland(bx, bz, r);
    if (!(aDeck || aIsle) || !(bDeck || bIsle)) return false;
    if (!(aIsle && bIsle)) {
      // One end on the deck alone, the other on the island: the move crosses the join within the deck's width.
      const j = LAND_Z - r, x = ax + (bx - ax) * (j - az) / (bz - az);
      if (Math.abs(x - X) > HALF - r) return false;
    }
    // The chapel grown by r, up to its front wall's face, and the front wall's band either side of the door.
    return !meetsBox(ax, az, bx, bz, X - CW - r, X + CW + r, BACK_Z - r, FRONT_Z) && !meetsFront(ax, az, bx, bz, r);
  };

  // The fog bank: a box over the far bridge and the island, from 15 m out along the deck to 14 m past the island's back
  // edge, `top` m high. Out on the bridge the fog follows the walker's progress t (0 at the rail, 1 at the landing):
  // the hall's haze thickens to THICK by ENTER, where the hall drops from view; the chapel's set takes over unseen at
  // 0.5, under the thickest fog; from OPEN the bank thins to the chapel's own haze by the landing. `veil` is a pure
  // function of its arguments with no memory, so a walker turning round in the fog meets the fog they walked through.
  const BANK = Object.freeze({ x0: X - 34, x1: X + 34, z0: ISLAND.z0 - 14, z1: HEAD_Z - 15, top: 40 });
  const THICK = Object.freeze({ near: 2, far: 15 }), ENTER = 0.3, OPEN = 0.65, ZOOM_MAX = 14, SWAP = 0.5;
  const OPEN_NEAR = 32, OPEN_FAR = 152, BEAMS_OPEN = 0.25;
  const inBank = (x, z) => x >= BANK.x0 && x <= BANK.x1 && z >= BANK.z0 && z <= BANK.z1;
  // Smoothstep of t across a..b: 0 before, 1 after, monotonic between.
  const ease = (t, a, b) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
  // Writes into `out`: near and far (before the camera-distance offset), mix (0 the hall's fog colour, 1 the chapel's),
  // sky (the fog veil over the sky), sheets (the bank's near sheets' opacity), chapel (draw the chapel, the island and
  // the far bridge), hallShown, set (0 the hall's, 1 none, 2 the chapel's) and beams (0 to 1). An unready chapel never
  // passes the OPEN state, and is neither drawn nor lit.
  const veil = (t, ready, hall, out) => {
    if (!ready && t > OPEN) t = OPEN;
    const shut = ease(t, 0, ENTER), open = ease(t, OPEN, 1);
    out.near = t < OPEN ? hall.near + (THICK.near - hall.near) * shut : THICK.near + (OPEN_NEAR - THICK.near) * open;
    out.far = t < OPEN ? hall.far + (THICK.far - hall.far) * shut : THICK.far + (OPEN_FAR - THICK.far) * open;
    out.mix = shut;
    out.sky = t < OPEN ? shut : 1 - open;
    out.sheets = 1 - shut;
    out.chapel = ready && t >= SWAP;
    out.hallShown = t < ENTER;
    out.set = t < ENTER ? 0 : out.chapel ? 2 : 1;
    out.beams = 1 + (BEAMS_OPEN - 1) * open;
    return out;
  };

  BL.pokerCrossing = Object.freeze({ X, HEAD_Z, LENGTH, LAND_Z, HALF, DECK_Y, FORECOURT, APRON, CHAPEL, FRONT_Z, CHAPEL_Z, BACK_Z, DOOR_HALF,
    ISLAND, ZONE, progress, zoneAt, clear, BANK, THICK, ENTER, OPEN, ZOOM_MAX, inBank, veil });
})();
