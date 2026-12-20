// Personal room decor only. The island owns the door, floor plan, lighting
// budget, collision, beds and every anchor. No locations or assets in JSON.
export const MAIN_ROOM_PATH = "main-room/room.json", MAIN_ROOM_BYTES = 2048;
const invalid = detail => Object.assign(new Error(MAIN_ROOM_PATH + ": " + detail), { refusal: true });
const choices = {
  palette: ["cedar", "lagoon", "midnight"],
  lighting: ["amber", "ice", "off"],
  furniture: ["writing-desk", "console", "none"],
  art: ["orchard", "mountains", "none"],
  rug: ["diamond", "stripe", "none"]
};
const shelf = ["books", "apple", "plant", "none"];
export const parseMainRoom = text => {
  if (typeof text !== "string" || new TextEncoder().encode(text).length > MAIN_ROOM_BYTES) throw invalid("expected up to 2 KiB of JSON");
  let room;
  try { room = JSON.parse(text); } catch { throw invalid("invalid JSON"); }
  if (!room || room.format !== 1 || Object.keys(room).length !== 8) throw invalid("expected format 1 and only the supported settings");
  for (const [slot, allowed] of Object.entries(choices))
    if (!allowed.includes(room[slot])) throw invalid("check " + slot);
  if (!Array.isArray(room.shelf) || room.shelf.length !== 3 || room.shelf.some(piece => !shelf.includes(piece)))
    throw invalid("choose three shelf items");
  if (typeof room.welcome !== "string" || !/^[A-Za-z0-9 .!'-]{1,32}$/.test(room.welcome) || room.welcome.trim() !== room.welcome)
    throw invalid("use 1 to 32 plain characters for the welcome sign");
  return room;
};
