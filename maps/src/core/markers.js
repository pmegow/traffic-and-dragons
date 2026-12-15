// core/markers.js — WHO AND WHAT IS ON THE MAP (TODO row 13): the markers — the party, the NPCs, the notes, the things
// (a placed icon with a kind: core/types/stamp.js, MARKERS) — for whatever reads a map without a screen: "where is
// the party", "who is in Ashfall". An NPC is a marker of kind "npc": there is no other machinery for one. No DOM.
import { TYPES } from "./types.js";
import { MARKERS, STATES } from "./tables.js";
import { secretsOf, isNonNarrative } from "./list.js";
import { must } from "./errors.js";

const kindOf = o => TYPES[o.type].marker ? TYPES[o.type].marker(o) : null;   // a type that can be a marker says which
const idNumber = o => { const n = /^o([0-9]+)$/.exec(o.id); return n ? +n[1] : Infinity; };

// → [{ id, kind, word, name, icon, x, y, tags, notes, layer, level, gm, states }], in the order they were made.
//   level: the id of the level it is on (core/levels.js), or null on the surface;
//   kind: the MARKERS key; word: what that is called; name and notes: null where none was given; x, y: its spot;
//   gm: it is the GM's alone (core/list.js); states: what has happened to it (core/states.js) — ["dead"]
// opts.kind: only markers of this kind. opts.tag: only those with this tag. opts.gm === false: not the GM's own.
export function markersOf(doc, env, opts = {}) {
  must(opts.kind === undefined || Object.hasOwn(MARKERS, opts.kind), "unknown kind of marker", { kind: opts.kind, known: Object.keys(MARKERS) });
  const isSecret = secretsOf(doc);
  return Object.values(doc.objects)
    .filter(o => kindOf(o)
      && (opts.kind !== undefined ? kindOf(o) === opts.kind : !isNonNarrative(o))
      && !(opts.gm === false && isSecret(o)) && (opts.tag === undefined || (o.meta.tags || []).includes(opts.tag)))
    .sort((a, b) => idNumber(a) - idNumber(b))
    .map(o => {
      const [x, y] = TYPES[o.type].centre(o);
      return { id: o.id, kind: kindOf(o), word: MARKERS[kindOf(o)].word, name: o.meta.name || null, icon: o.props.icon, x, y, tags: [...(o.meta.tags || [])], notes: o.meta.notes || null, layer: o.layer, level: o.level === undefined ? null : o.level, gm: isSecret(o), states: Object.keys(STATES).filter(k => o.state[k] === true) };
    });
}
