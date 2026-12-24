// Local room review. Match by exact repository name even when alternatives
// change order. File names come only from the side and bounded slot index.
import { isDeepStrictEqual } from "node:util";
import { roomKeys } from "../worker/src/main-room.js";
import { outside, roomSource } from "./personal-ooga.mjs";

const load = (repo, out, prefix) => {
  outside(repo, out);
  const { designs: { primary, alternatives }, file } = roomSource(repo);
  const layouts = [{ name: "Home", base: primary }, ...alternatives].map(({ name, base }, i) => ({
    name, base, image: prefix + i + ".png", overrides: i ? file.layouts[i - 1] : null
  }));
  return { door: primary.room, layouts };
};

// A value pinned to today's Home setting can look identical now but change
// what the next Home edit will do. Include that change in the comparison.
const changes = (before, after) => {
  const fields = new Set([...Object.keys(before.base), ...Object.keys(after.base)]);
  fields.delete("format");
  fields.delete("room");
  const result = [];
  for (const field of fields) {
    const setting = entry => ({
      value: entry.base[field],
      inherited: entry.overrides !== null && !Object.hasOwn(entry.overrides, field)
    });
    const from = setting(before), to = setting(after);
    if (!isDeepStrictEqual(from, to)) result.push({ field, from, to });
  }
  return result;
};

export const previewPlan = (checkout, out, { compare, door } = {}) => {
  const proposed = load(checkout, out, "room-");
  const current = compare === undefined ? null : load(compare, out, "current-");
  if (door !== undefined && !roomKeys.includes(door)) throw new Error("Use an eligible HQ or B1 door key");
  if (current && current.door !== proposed.door && door === undefined)
    throw new Error("The room files name different doors. Confirm your current assignment and use --door=<key> for both previews");
  const key = door ?? proposed.door;
  const pictures = [...(current?.layouts || []), ...proposed.layouts].map(({ name, base, image }) =>
    ({ name, image, layout: { ...base, room: key } }));
  if (!current) return { pictures };
  const names = new Set([...proposed.layouts, ...current.layouts].map(entry => entry.name));
  const layouts = [];
  for (const name of names) {
    const a = current.layouts.find(entry => entry.name === name);
    const b = proposed.layouts.find(entry => entry.name === name);
    const edits = a && b ? changes(a, b) : [];
    const status = !a ? "Added" : !b ? "Removed" : edits.length ? "Changed" : "Unchanged";
    layouts.push({ name, status, current: a?.image, proposed: b?.image, edits });
  }
  return { pictures, comparison: { door: key, currentDoor: current.door, proposedDoor: proposed.door, layouts } };
};
