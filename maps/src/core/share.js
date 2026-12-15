// core/share.js — THE PLAYERS' COPY (TODO row 20): a campaign with everything that is the GM's TAKEN OUT of it, to
// be put where the players can open it. Not a view that hides things: what is not for the players is not in the file.
// What is published cannot be taken back, so the rule is the careful one — the players get THE MAP, and nothing that
// is said about it but its names:
//   LEFT OUT   a thing that is the GM's alone (core/list.js: marked so, on a GM layer, part of one that is); a thing
//              that is not shown (core/query.js: hiddenOf); a thing in a state the players are not to know of
//              (STATES: gm — a door that is secret); every part of such a thing, and everything on its levels
//              of every thing that stays: its notes, tags and fields (meta: all but its name)
//              the GM's layers; every link; the session log; a level with nothing left on it
//   KEPT       the things that are on the map for all to see, as they were drawn, with their names and what has
//              happened to them (a burned town is burned); their levels; the campaign's name
// The copy is a campaign file like any other (it opens in the editor), and it is known for what it is by what is in
// it — isPlayerCopy — not by a mark that could be put on the wrong file. No DOM.
import { STATES } from "./tables.js";
import { secretsOf } from "./list.js";
import { hiddenOf } from "./query.js";
import { validateDoc, serialize } from "./doc.js";

// → a new campaign: `doc` is not touched, and nothing of it is shared with the copy.
export function playerCopy(doc, env) {
  const secret = secretsOf(doc), hidden = hiddenOf(doc), untold = Object.keys(STATES).filter(k => STATES[k].gm), known = new Map();
  const out = o => {
    if (!known.has(o.id)) known.set(o.id, secret(o) || hidden(o) || untold.some(k => o.state[k])
      || (o.parent !== undefined && out(doc.objects[o.parent])) || (o.level !== undefined && out(doc.objects[doc.levels[o.level].of])));
    return known.get(o.id);
  };
  const objects = {}, used = new Set();
  for (const o of Object.values(doc.objects)) {
    if (out(o)) continue;
    const { visible, meta, ...rest } = JSON.parse(JSON.stringify(o));
    const keptMeta = {};
    if (meta.name !== undefined) keptMeta.name = meta.name;
    if (meta.publicNotes !== undefined) keptMeta.publicNotes = meta.publicNotes;
    if (Array.isArray(meta.images)) {
      const handouts = meta.images.filter(im => im.public === true);
      if (handouts.length) keptMeta.images = handouts;
    }
    objects[o.id] = { ...rest, meta: keptMeta };
    if (o.level !== undefined) used.add(o.level);
  }
  const levels = Object.fromEntries(Object.entries(doc.levels).filter(([id]) => used.has(id)).map(([id, l]) => [id, { ...l }]));
  // Preserve ONLY non-secret cross-level entrance/portal links between two kept objects on DIFFERENT sheets,
  // normalized strictly to neutral directional wording so no GM plot notes or secret labels can ever leak.
  const floorOf = id => {
    const o = objects[id];
    return !o || o.level === undefined ? 0 : levels[o.level].floor;
  };
  const links = {}, seenLink = new Set();
  for (const [id, l] of Object.entries(doc.links)) {
    const a = objects[l.from], b = objects[l.to];
    if (!a || !b || a.level === b.level) continue;
    const df = floorOf(l.to) - floorOf(l.from);
    const label = df > 0 ? "leads up to" : df < 0 ? "leads down to" : "leads to";
    const back = df > 0 ? "leads down to" : df < 0 ? "leads up to" : "leads to";
    const sig = `${l.from}|${l.to}|${label}`;
    if (seenLink.has(sig)) continue;
    seenLink.add(sig);
    links[id] = { from: l.from, to: l.to, label, back };
  }
  const fog = doc.fog === undefined ? undefined : { enabled: doc.fog.enabled, revealed: JSON.parse(JSON.stringify(doc.fog.revealed.filter(s => s.level === undefined || used.has(s.level)))) };
  const next = { ...doc, layers: doc.layers.filter(l => !l.gm).map(l => ({ ...l })), objects, links, levels, log: [] };
  if (fog !== undefined) next.fog = fog; else delete next.fog;
  return validateDoc(next, env);
}

// Is this campaign a players' copy: is there nothing in it that playerCopy would take out?
export const isPlayerCopy = (doc, env) => serialize(playerCopy(doc, env)) === serialize(doc);

// What a players' copy leaves out of a campaign, counted — for saying so: { things, of, links, log, levels }
export function leftOut(doc, env) {
  const copy = playerCopy(doc, env), n = bag => Object.keys(bag).length;
  return { things: n(doc.objects) - n(copy.objects), of: n(doc.objects), links: n(doc.links) - n(copy.links), log: doc.log.length, levels: n(doc.levels) - n(copy.levels) };
}
