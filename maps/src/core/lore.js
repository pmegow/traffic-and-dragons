// core/lore.js — WHICH LORE APPLIES HERE (TODO row 12): the lore regions a point is in, as the GM reads them off the
// map — "the Kingdom of Vale; St Aldric's Chapel, a safe zone" — after the rule every stack on the sheet follows: a
// region lying higher clears, from the regions beneath it, the kinds it overwrites. So in a chapel that overwrites
// "encounter", the haunted wood round it does not apply. Data only: an encounter list is given with each entry's
// share of the weights; nothing is rolled. No DOM.
import { TYPES, inDoc } from "./types.js";
import { LORE } from "./tables.js";
import { masksOf } from "./query.js";
import { secretsOf } from "./list.js";
import { spotOf } from "./where.js";
import { sheetFor } from "./levels.js";
import { near } from "./spatial.js";

// → the regions that apply, the topmost first:
//   [{ id, name, kind, word, colour, faction, notes, encounters: [{ what, weight, share }], gm }]
//   kind: the LORE key; word: what that is called; colour: the TINTS key it is tinted with; share: the encounter's part of the list's weights, 0 to 1;
//   gm: it is the GM's alone (core/list.js). name, faction and notes are null where none was given.
// at: a point { x, y }, or whatever core/where.js takes (a place's name, a thing's id).
// opts.gm === false: what is the GM's alone is left out, and clears nothing — the answer is the one the players
// would work out from what they are shown. opts.layers: a Set of layer ids to read (default: all).
// One sheet is read, as by environmentAt (opts.level; core/levels.js).
export function loreAt(doc, env, at, opts = {}) {
  const spot = spotOf(doc, env, at, opts), { x, y } = spot;
  doc = sheetFor(doc, spot, opts.level);
  const secret = secretsOf(doc), seenEnv = inDoc(env, doc);
  const here = [];
  for (const o of near(doc, [x, y, x, y], seenEnv)) {
    const entry = TYPES[o.type];
    if (!entry.covers || (opts.gm === false && secret(o)) || (opts.layers && !opts.layers.has(o.layer))) continue;
    for (const c of entry.covers(o, x, y, seenEnv)) if (Object.hasOwn(LORE, c.kind)) here.push({ c, o });
  }
  const read = new Set(here.map(h => h.o.id));
  const masks = masksOf(doc).filter(m => read.has(m.owner) && m.test(x, y, x, y, 0));
  return here
    .filter(({ c, o }) => !masks.some(m => m.owner !== o.id && m.order > c.order && m.overwrites.includes(c.kind)))
    .sort((a, b) => b.c.order - a.c.order)
    .map(({ c, o }) => {
      const list = o.props.encounters || [], total = list.reduce((sum, e) => sum + e.weight, 0);
      return { id: o.id, name: o.meta.name || null, kind: c.kind, word: c.word, colour: o.props.colour || LORE[c.kind].colour, faction: o.props.faction || null, notes: o.meta.notes || null, encounters: list.map(e => ({ what: e.what, weight: e.weight, share: e.weight / total })), gm: secret(o) };
    });
}
