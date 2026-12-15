// core/environment.js — WHAT IS THE COUNTRY AT A POINT: the answer a GM reads off the map — "forest", "on the road
// through the forest", "open water" — not the list of everything whose outline the point happens to be inside.
// It is worked out by the rule the sheet is painted by (core/fill.js): a thing lying higher in the stack clears, of
// what lies beneath it, the kinds it overwrites — a lake the forest it was dug into, an islet the lake round it.
// One difference, on purpose: a WAY (a road, a river, a wall) clears only its own strip of the sheet. The country it
// runs through is still that country, so on a road through a forest the answer is the road AND the forest.
import { TYPES, inDoc } from "./types.js";
import { masksOf } from "./query.js";
import { placeOf, secretsOf, isNonNarrative } from "./list.js";
import { spotOf } from "./where.js";
import { sheetFor, isSubterranean } from "./levels.js";
import { near } from "./spatial.js";

// which part of the answer a kind of thing is (the kinds are the tables': FILLS, LINES, BORDERS)
const SLOT = { ground: "ground", water: "ground", hazard: "ground", chasm: "ground", terrain: "terrain", building: "terrain", floor: "terrain", way: "ways" };

// → { x, y, ground, terrain, ways, within, text }
//   ground:  what is underfoot — land, water, an ocean — { what, word, id, part } or null where nothing is drawn
//   terrain: what grows or stands on it — forest, mountains, a settlement — the same, or null on open ground
//   ways:    the roads, rivers and walls the point is on, the topmost first: [{ what, word, id, part, name }]
//            what: the key of the fill or style; word: what it is called; id: the thing it is of; part: "fill",
//            "border" (an area's border lies outside its outline) or "line"
//   within:  the named places the point is in (core/list.js), the innermost first — places of the country: the
//            lore regions over it are core/lore.js's to say
//   text:    all of it in a line, to read out
// at: a point { x, y }, or whatever core/where.js takes. opts.gm === false leaves out what is the GM's alone.
// opts.layers: a Set of layer ids to read (default: all) — the country as a sheet with only those layers shows it.
// It is ONE sheet that is read (core/levels.js): the sheet given; of a campaign, the level opts.level names (null:
// the surface) — or, not said, the sheet of the thing that was asked for, or the surface for a bare point.
export function environmentAt(doc, env, at, opts = {}) {
  const spot = spotOf(doc, env, at, opts), { x, y } = spot;
  doc = sheetFor(doc, spot, opts.level);
  const isSecret = secretsOf(doc), hidden = opts.gm === false ? isSecret : () => false;
  const seenEnv = inDoc(env, doc);
  const covers = [];   // everything that lies on the point
  for (const o of near(doc, [x, y, x, y], seenEnv)) {
    const entry = TYPES[o.type];
    if (!entry.covers || isNonNarrative(o) || hidden(o) || (opts.layers && !opts.layers.has(o.layer))) continue;
    for (const c of entry.covers(o, x, y, seenEnv)) covers.push({ ...c, id: o.id, name: o.meta.name || null, slot: SLOT[c.kind] });
  }
  // who clears what: the things with something other than a way on this point, by what they overwrite
  const clearers = new Set(covers.filter(c => c.slot !== "ways").map(c => c.id));
  const masks = masksOf(doc).filter(m => clearers.has(m.owner) && m.test(x, y, x, y, 0));
  const there = covers.filter(c => !masks.some(m => m.owner !== c.id && m.order > c.order && m.overwrites.includes(c.kind))).sort((a, b) => b.order - a.order);
  const say = c => c ? { what: c.what, word: c.word, id: c.id, part: c.part } : null;
  const ground = say(there.find(c => c.slot === "ground")), terrain = say(there.find(c => c.slot === "terrain"));
  const ways = there.filter(c => c.slot === "ways").map(c => ({ ...say(c), name: c.name }));
  // the places it is in: named things of the country whose own body (not a border, which lies outside) is on the
  // point. What is laid over the country and is no part of it — a lore region — is asked for on its own (core/lore.js).
  const on = new Set(covers.filter(c => c.slot && c.part !== "border").map(c => c.id)), size = p => (p.bounds[2] - p.bounds[0]) * (p.bounds[3] - p.bounds[1]);
  const within = [...on].map(id => doc.objects[id]).filter(o => o && o.meta.name && !(opts.gm === false && isSecret(o)) && (opts.tag === undefined || (o.meta.tags || []).includes(opts.tag))).map(o => placeOf(doc, o, seenEnv, isSecret)).sort((a, b) => size(a) - size(b));
  const what = [...ways.map(w => w.word), ...(terrain ? [terrain.word] : ground ? [ground.word] : [])];
  const text = what.length ? what.join(", ") + (within.length ? " — in " + within.map(p => p.name).join(", ") : "") : (isSubterranean(doc) ? "Solid rock" : "Nothing is drawn here");
  return { x, y, ground, terrain, ways, within, text };
}
