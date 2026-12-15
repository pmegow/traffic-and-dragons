// core/group.js — GROUPING (TODO row 26): the operations that make things one group (core/types/group.js) and that
// take a group apart, and which group a click on a thing picks. Everything here is operations to apply. No DOM.
//   group    an `add` of the group and a `set` of each thing's parent: apply them as ONE batch — the id the group will
//            be dealt is counted on (as a paste counts on its ids: core/clip.js)
//   ungroup  the `remove` operation as it always was: a thing removed without its parts leaves them to what it was
//            part of (core/ops.js)
import { TYPES } from "./types.js";
import { rootsOf } from "./query.js";
import { levelOf } from "./levels.js";
import { must } from "./errors.js";

const isBound = o => { const e = TYPES[o.type]; return !!e.bound && e.bound(o); };

// The operations that make the things `ids` one group. A thing named together with the whole it is part of stays in
// that whole and goes with it. What is nothing without its whole (a name label) is not grouped by itself: it stays
// with its thing. The group is on its things' sheet, and is part of what they were ALL part of — the nearest such
// thing, or nothing: two houses of a town make a group of that town; a house of the town and a tree beside it, a
// group of the island both stand on. Things on different sheets are refused.
export function groupOps(doc, ids) {
  const roots = rootsOf(doc, ids).filter(o => !isBound(o));
  must(roots.length > 0, "nothing to group: select the things that are to be one", { ids });
  const levels = [...new Set(roots.map(levelOf))];
  must(levels.length === 1, "things on different sheets cannot be one group", { levels });
  const above = o => { const up = []; for (let p = o.parent; p !== undefined; p = doc.objects[p].parent) up.push(p); return up; };   // nearest first
  const whole = roots.map(above).reduce((a, b) => a.filter(id => b.includes(id)))[0];
  const id = "o" + doc.nextId;
  return [
    { op: "add", object: { type: "group", geometry: {}, props: {}, ...(whole === undefined ? {} : { parent: whole }), ...(levels[0] === null ? {} : { level: levels[0] }) } },
    ...roots.map(o => ({ op: "set", id: o.id, changes: { parent: id } }))
  ];
}

// The operations that take the groups among `ids` apart: each goes, and its parts become parts of what it was part
// of. Refused in words when none of them is a group.
export function ungroupOps(doc, ids) {
  const groups = [...new Set(ids)].map(id => doc.objects[id]).filter(o => o && TYPES[o.type].gathers);
  must(groups.length > 0, "none of these is a group: there is nothing to take apart", { ids });
  return groups.map(o => ({ op: "remove", id: o.id }));
}

// The thing a click on `o` PICKS: the outermost group it is in (a type that `gathers`) — or itself, in none.
export function gatheredOf(doc, o) {
  let top = o;
  for (let p = doc.objects[o.parent]; p; p = doc.objects[p.parent]) if (TYPES[p.type].gathers) top = p;
  return top;
}
