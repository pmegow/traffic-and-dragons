// core/list.js — LIST PLACES: the named things of a campaign, for whatever reads a map without a screen (the game:
// "where can the party go", "what is this town part of"). No DOM.
// A PLACE is a thing that has been given a name (meta.name) — an island, a town, a tower, a road. A label is a name
// written on the map, not a place; a forest nobody named is not one either.
import { TYPES, inDoc } from "./types.js";
import { STATES, MARKERS } from "./tables.js";

const STATE_KEYS = Object.keys(STATES);

const idNumber = o => { const n = /^o([0-9]+)$/.exec(o.id); return n ? +n[1] : Infinity; };

// True for non-narrative GM tooling markers (e.g. Camera viewpoints, row 79): never shown to players, never feed narrative.
export function isNonNarrative(o) {
  if (!o) return false;
  const e = TYPES[o.type], k = e && e.marker ? e.marker(o) : null;
  return Boolean(k && MARKERS[k] && MARKERS[k].nonNarrative);
}

// Is a thing the GM's alone: marked so (meta.gm), non-narrative, on a GM layer, or part of a thing that is. → a function of an object.
export function secretsOf(doc) {
  const layers = new Set(doc.layers.filter(l => l.gm).map(l => l.id)), known = new Map();
  const isSecret = o => {
    if (!known.has(o.id)) known.set(o.id, isNonNarrative(o) || !!o.meta.gm || layers.has(o.layer) || (o.parent !== undefined && isSecret(doc.objects[o.parent])));
    return known.get(o.id);
  };
  return isSecret;
}

// → [{ id, name, type, what, x, y, bounds, length, within, layer, level, gm, tags, fields, states }], in the order the things were made.
//   length: how long it is along itself in metres — a road from end to end, an area round its outline — or null
//   level:  the id of the level it is on (core/levels.js), or null on the surface
//   what:   what kind of thing it is, in a word ("Settlement", "Road", an icon's name)
//   x, y:   the one point it is at (TYPES: centre), metres; bounds: [x0, y0, x1, y1]
//   within: the id of the place it is part of — the nearest thing up the tree that has a name — or null
//   gm:     it is the GM's alone: marked so (meta.gm), on a GM layer, or part of a thing that is
//   tags:   its tags ([] when it has none); fields: its free fields ({} when it has none)
//   states: what has happened to it (core/states.js): ["visited", "burned"], [] when nothing has
// opts.gm === false leaves out what is the GM's alone: a list that is safe to show the players.
// opts.tag: only the places that have this tag.
export function placeOf(doc, o, env, isSecret = secretsOf(doc)) {
  const within = x => { for (let p = doc.objects[x.parent]; p; p = doc.objects[p.parent]) if (p.meta.name) return p.id; return null; };
  const entry = TYPES[o.type], [x, y] = entry.centre(o, env);
  return { id: o.id, name: o.meta.name, type: o.type, what: entry.title(o, env), x, y, bounds: entry.bounds(o, env), length: entry.length ? entry.length(o) : null, within: within(o), layer: o.layer, level: o.level === undefined ? null : o.level, gm: isSecret(o), tags: [...(o.meta.tags || [])], fields: { ...(o.meta.fields || {}) }, states: STATE_KEYS.filter(k => o.state[k] === true) };
}

export function listPlaces(doc, env, opts = {}) {
  const isSecret = secretsOf(doc);
  env = inDoc(env, doc);
  return Object.values(doc.objects)
    .filter(o => !isNonNarrative(o) && o.meta.name && !(opts.gm === false && isSecret(o)) && (opts.tag === undefined || (o.meta.tags || []).includes(opts.tag)))
    .sort((a, b) => idNumber(a) - idNumber(b))
    .map(o => placeOf(doc, o, env, isSecret));
}
