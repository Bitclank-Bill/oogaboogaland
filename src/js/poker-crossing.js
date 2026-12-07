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

  BL.pokerCrossing = Object.freeze({ X, HEAD_Z, LENGTH, LAND_Z, HALF, DECK_Y, FORECOURT, APRON, CHAPEL, FRONT_Z, CHAPEL_Z, BACK_Z, DOOR_HALF,
    ISLAND, ZONE, progress, zoneAt, clear });
})();
