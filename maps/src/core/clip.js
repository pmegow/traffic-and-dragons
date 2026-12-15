// core/clip.js — COPY and PASTE. A CLIP is a copy of some things and of everything that is part of them, cut loose
// from the document they were in:
//   { doc, at: [x, y], things: [{ was, root, object }], links: [{ from, to, label, back? }] }
// `at` is the middle of them all; a thing's `object` is the thing without its id, `was` the id it had (by which its
// copied parts name it), `root` true for a thing that was asked for and not brought along as a part. Parents come
// before their parts. `links`: the links between two of the copied things, by the ids they had — a link to a thing that
// was not copied is not (the copy of a switch does not open the first door). A clip is not changed by anything that happens afterwards, so it pastes as often as asked.
// Pasting is ordinary operations (pasteOps → `add`s), so it validates, undoes and saves as any other change.
import { typeOf, inDoc } from "./types.js";
import { rootsOf, descendantsOf } from "./query.js";
import { linkNumber } from "./links.js";

// A clip of the things `ids` name and all their parts — a thing named together with the whole it is part of is
// taken once — or null when there is nothing to copy.
// What is nothing without its whole (a name label) and is asked for alone is taken as what it is apart from it — a
// label of its own with the words it showed — or not at all when it showed none.
export function clipOf(doc, ids, env) {
  env = inDoc(env, doc);
  const alone = o => { const e = typeOf(o); return e.bound && e.bound(o) ? e.apart(o, env) : o; };
  const roots = rootsOf(doc, ids).filter(o => alone(o));
  if (!roots.length) return null;
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const o of roots) { const b = typeOf(o).bounds(o, env); box[0] = Math.min(box[0], b[0]); box[1] = Math.min(box[1], b[1]); box[2] = Math.max(box[2], b[2]); box[3] = Math.max(box[3], b[3]); }
  const take = (o, root) => { const { id, ...object } = structuredClone(o); return { was: id, root, object }; };
  const things = roots.flatMap(o => [take(alone(o), true), ...descendantsOf(doc, o.id).map(p => take(p, false))]), taken = new Set(things.map(t => t.was));
  const links = Object.keys(doc.links).sort((a, b) => linkNumber(a) - linkNumber(b)).map(k => doc.links[k]).filter(l => taken.has(l.from) && taken.has(l.to)).map(l => ({ ...l }));
  return { doc, at: [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2], things, links };
}

// The operations that add a clip's things to `doc` with their middle at `at` ([x, y] metres; where they were copied
// from when it is not given): apply them as ONE batch — the ids they will be dealt are counted on (a copied part
// names its copied whole). The copies lie on top of everything, in the order they lay among themselves. A thing
// stays part of what the original is part of, when that is still there in this document. After the things come the
// links between them (`link` operations): the first clip.things.length ids a store returns are the things'.
// level: the sheet they are pasted onto (core/levels.js) — a level's id; null or not said: the surface. A copy stays
// part of its original's whole only when that whole is on this sheet.
export function pasteOps(doc, clip, at, level) {
  if (!clip) return [];
  const dx = at ? at[0] - clip.at[0] : 0, dy = at ? at[1] - clip.at[1] : 0;
  const ids = new Map(clip.things.map((t, i) => [t.was, "o" + (doc.nextId + i)]));
  const rank = new Map([...clip.things].sort((a, b) => a.object.order - b.object.order).map((t, i) => [t.was, i]));
  const layers = new Set(doc.layers.map(l => l.id));
  const things = clip.things.map(t => {
    const o = structuredClone(t.object);
    o.geometry = typeOf(o).translate(o.geometry, dx, dy);
    o.order = doc.nextOrder + rank.get(t.was);
    if (level === null || level === undefined) delete o.level; else o.level = level;
    if (ids.has(o.parent)) o.parent = ids.get(o.parent);
    else if (o.parent !== undefined && !(clip.doc === doc && doc.objects[o.parent] && doc.objects[o.parent].level === o.level)) delete o.parent;   // another map, another sheet, or its whole is gone
    if (!layers.has(o.layer)) delete o.layer;   // a layer this map does not have: the one a thing of its type goes on
    return { op: "add", object: o };
  });
  return [...things, ...clip.links.map(l => ({ op: "link", link: { ...l, from: ids.get(l.from), to: ids.get(l.to) } }))];
}
