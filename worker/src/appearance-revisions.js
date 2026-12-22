// One appearance names everything a viewer can report together. A room and
// its occupant have independent revisions. Never take an owner from a client.
const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
export const revisionOf = async row => {
  const parts = [row.kind, row.subject.toLowerCase(), row.token];
  if (row.kind === "room") parts.push(row.layout);
  else parts.push(row.digest, row.movements, row.pets);
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(parts))));
};

const previous = (db, kind, subject) => db.prepare(`SELECT h.kind, h.subject, h.player_id, h.digest, h.body, h.movements, h.pets, h.layout, o.token FROM appearance_previous h JOIN appearance_owners o USING(player_id)
  WHERE kind = ? AND subject = ? AND expires > unixepoch()`).bind(kind, subject).first();

// A report can arrive just after a replacement. Only attribute it when
// we can still verify the exact revision and the same owner holds the slot.
export const appearances = async (db, kind, subject) => {
  const current = kind === "room"
    ? db.prepare(`SELECT 'room' AS kind, room_key AS subject, player_id, layout, token
        FROM main_room_claims JOIN appearance_owners USING(player_id) WHERE room_key = ? AND layout IS NOT NULL`)
    : db.prepare(`SELECT 'character' AS kind, handle AS subject, player_id, digest, body, movements, pets, token
        FROM character_published JOIN appearance_owners USING(player_id) WHERE handle = ?`);
  const [live, prior] = await Promise.all([current.bind(subject).first(), previous(db, kind, subject)]);
  if (!live) return [];
  const rows = prior && live.player_id === prior.player_id ? [live, prior] : [live];
  for (const row of rows) row.revision = await revisionOf(row);
  return rows;
};
