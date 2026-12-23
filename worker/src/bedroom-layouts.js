// Draft integration is limited to an explicitly enabled local island.
// The signed-in owner reads the library. Only the selected design (without
// slot names, conflicts or history) reaches the existing moderated room feed.
import "../../src/js/room-placement.js";
import { revisionOf } from "./appearance-revisions.js";

const { present, obstruction, home, same } = globalThis.BL.roomPlacement;
export const editing = env => env.BEDROOM_EDITOR === "1" && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(env.SITE_ORIGIN);
const split = layout => {
  const { room, placements = {}, ...base } = layout;
  return { base, placements };
};
const initial = layout => {
  const slot = split(layout);
  return { source: slot.base, active: 0, slots: [{ name: "Home", ...slot }] };
};
const displayed = (library, room) => {
  const { base, placements } = library.slots[library.active];
  return JSON.stringify({ ...base, room, ...(Object.keys(placements).length ? { placements } : {}) });
};
const read = async (db, id) => {
  const row = await db.prepare(`SELECT m.room_key, m.layout, m.repo_id, o.token, l.version, l.designs
    FROM main_room_claims m JOIN appearance_owners o USING(player_id)
    JOIN players p ON p.id = m.player_id LEFT JOIN bedroom_layouts l USING(player_id)
    WHERE m.player_id = ? AND p.banned_at IS NULL AND m.repo_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM main_room_holds WHERE room_key = m.room_key)
      AND NOT EXISTS (SELECT 1 FROM character_blocks WHERE player_id = m.player_id)`).bind(id).first();
  if (!row) return null;
  row.revision = row.layout && await revisionOf({ ...row, kind: "room", subject: row.room_key });
  row.library = row.designs ? JSON.parse(row.designs) : row.layout && initial(JSON.parse(row.layout));
  return row;
};
const privateView = row => ({ ...row.library, room: row.room_key, version: row.version || row.revision });
export const ownerLayouts = async (db, id) => {
  const row = await read(db, id);
  if (!row?.layout || await db.prepare("SELECT 1 FROM appearance_quarantine WHERE revision = ?").bind(row.revision).first()) return null;
  return privateView(row);
};

// Guard both writes with the same receipt, including the first edit from a
// newly opened tab. The second statement runs only for this batch's winner.
const writes = async (db, id, row, generation = null) => {
  const version = crypto.randomUUID();
  const layout = row.library.retained ? JSON.stringify({ ...row.library.source, room: row.room_key }) : displayed(row.library, row.room_key);
  const next = await revisionOf({ kind: "room", subject: row.room_key, token: row.token, layout });
  return [db.prepare(`INSERT INTO bedroom_layouts(player_id, version, designs)
    SELECT ?1, ?2, ?3 FROM main_room_claims m JOIN players p ON p.id = m.player_id
    JOIN character_repos r ON r.player_id = m.player_id AND r.repo_id = m.repo_id
    WHERE m.player_id = ?1 AND m.room_key = ?4 AND m.layout IS ?5 AND m.repo_id = ?6
      AND p.banned_at IS NULL AND (?7 IS NULL OR r.sync_id = ?7)
      AND (SELECT version FROM bedroom_layouts WHERE player_id = ?1) IS ?8
      AND NOT EXISTS (SELECT 1 FROM character_blocks WHERE player_id = ?1)
      AND NOT EXISTS (SELECT 1 FROM island_pauses WHERE name = 'publishing')
      AND NOT EXISTS (SELECT 1 FROM main_room_holds WHERE room_key = ?4)
      AND NOT EXISTS (SELECT 1 FROM appearance_quarantine WHERE revision IN (?9, ?10))
    ON CONFLICT(player_id) DO UPDATE SET version = excluded.version, designs = excluded.designs`)
    .bind(id, version, JSON.stringify(row.library), row.room_key, row.layout, row.repo_id, generation, row.version, row.revision, next),
    db.prepare(`UPDATE main_room_claims SET layout = ?3 WHERE player_id = ?1
      AND EXISTS (SELECT 1 FROM bedroom_layouts WHERE player_id = ?1 AND version = ?2)`).bind(id, version, layout)];
};

// Reconcile the repository-linked design by stable item ID. Duplicates are
// snapshots. A changed footprint never evicts an existing valid design.
export const publication = async (db, id, repo, key, layout, generation) => {
  const row = await read(db, id);
  if (!row || row.room_key !== key || row.repo_id !== repo) return null;
  const source = split(layout).base;
  const library = row.library ||= initial(layout);
  library.source = source;
  if (library.retained) return writes(db, id, row, generation);
  const slot = library.slots[0], placements = {};
  for (const [item, p] of Object.entries(slot.placements)) if (present(source, item)) placements[item] = p;
  const conflict = Object.keys(placements).find(item => obstruction(item, placements[item], source));
  if (conflict) library.conflict = { item: conflict, base: source, placements };
  else {
    delete library.conflict;
    Object.assign(slot, { base: source, placements });
  }
  return writes(db, id, row, generation);
};

const named = name => typeof name === "string" && name.trim() === name && name.length > 0 &&
  name.length <= 32 && !/[\u0000-\u001f\u007f]/.test(name);
export const editLayout = async (db, id, body) => {
  const row = await read(db, id);
  if (!row?.layout || row.room_key !== body.room || (row.version || row.revision) !== body.version) return null;
  const library = row.library, { slots } = library, { action, index, name, item, position } = body;
  if (!Number.isInteger(index) || !slots[index]) return null;
  if (library.retained && action !== "select") return null;
  const slot = slots[index];
  if (action === "duplicate" || action === "rename") {
    if (!named(name) || slots.some(entry => entry.name === name)) return null;
    if (action === "rename") slot.name = name;
    else {
      if (slots.length >= 3) return null;
      slots.push({ ...slot, name });
    }
  } else if (action === "delete") {
    if (index === library.active || slots.length === 1) return null;
    slots.splice(index, 1);
    if (index < library.active) library.active--;
    if (!index) delete library.conflict;
  } else if (action === "select") {
    if (library.retained) {
      library.source = split(JSON.parse(row.layout)).base;
      delete library.retained;
      delete library.conflict;
    }
    library.active = index;
  } else if (action === "restore") {
    if (index !== library.active) return null;
    Object.assign(slot, { base: library.source, placements: {} });
    if (!index) delete library.conflict;
  } else if (action === "place" || action === "resolve") {
    const resolving = action === "resolve", target = resolving ? library.conflict : slot;
    if (resolving ? index !== 0 || target?.item !== item : index !== library.active) return null;
    if (!resolving && !index && library.conflict) return null;
    if (!target || !present(target.base, item) || obstruction(item, position, target.base)) return null;
    const { x, z, yaw } = position;
    if (same(home[item], position)) delete target.placements[item];
    else target.placements[item] = { x, z, yaw };
    if (resolving) {
      Object.assign(slot, { base: target.base, placements: target.placements });
      delete library.conflict;
    }
  } else return null;
  const statements = await writes(db, id, row);
  const [result] = await db.batch(statements);
  if (!result.meta.changes) return null;
  return ownerLayouts(db, id);
};
