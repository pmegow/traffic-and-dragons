// core/query.js — READING a map: what is where. No DOM.
import { TYPES, PASSES, stackOf, inDoc } from "./types.js";
import { boxHas, boxesMeet } from "./geom.js";
import { sheetOf, sheetKey, levelOf } from "./levels.js";
import { changesOf, treeChangesOf } from "./changes.js";
import { near, masksKept } from "./spatial.js";
import { onHandle } from "./handle.js";

const STAMP_PASS = PASSES.indexOf("stamp");
// Is (x, y) on an object's active handle at env's zoom?
const onActiveHandle = (o, x, y, tol, env) => {
  const fn = TYPES[o.type].handle, h = fn ? fn(o, env) : null;
  return !!h && onHandle(h.at, h.reach, x, y, tol);
};
// How high up the frame an object sits for hit-testing (back to front, matching view/render.js & view/painter.js):
// its stack pass (base < stamp < lore < label) — not its highest pass, since areas and lines also queue fill stamps
// beneath placed icons — promoted when drawn `top: true` over other stamps: an active handle on the point, or a
// marker pin (party, NPC, note, thing, camera).
function hitRank(o, x, y, tol, env) {
  const entry = TYPES[o.type];
  if (entry.marker && entry.marker(o)) return STAMP_PASS + 0.5;
  if (x !== undefined && onActiveHandle(o, x, y, tol, env)) return STAMP_PASS + 0.25;
  return stackOf(o.type);
}

// Is a thing HIDDEN from the sheet: it says so (visible: false), or it is part of a thing that is. → a function of an object.
export function hiddenOf(doc) {
  const known = new Map();
  const hidden = o => {
    if (!known.has(o.id)) known.set(o.id, o.visible === false || (o.parent !== undefined && !!doc.objects[o.parent] && hidden(doc.objects[o.parent])));
    return known.get(o.id);
  };
  return hidden;
}

// The objects at a point, topmost first (the order a click should try them in). tol is metres. Of ONE sheet
// (core/levels.js: sheetOf) — asked of a campaign, of its surface.
// opts.layers: a Set of layer ids to look in (default: all). opts.shown: only what is on the sheet — a hidden thing
// is still at the point (it is found unless this is asked), but it is not there to click.
export function objectsAt(doc, x, y, tol, env, opts = {}) {
  doc = sheetOf(doc);
  const hits = [], hidden = opts.shown ? hiddenOf(doc) : () => false;
  env = inDoc(env, doc);
  for (const o of near(doc, [x - tol, y - tol, x + tol, y + tol], env)) {   // the things about the point (core/spatial.js), not every thing
    if ((opts.layers && !opts.layers.has(o.layer)) || hidden(o)) continue;
    const entry = TYPES[o.type];
    if (boxHas(entry.bounds(o, env), x, y, tol) && entry.hit(o, x, y, tol, env)) hits.push([o, hitRank(o, x, y, tol, env)]);
  }
  return hits.sort((a, b) => b[1] - a[1] || b[0].order - a[0].order).map(h => h[0]);
}

// The thing whose HANDLE is at a point (core/handle.js: its mark, the same size on screen at every zoom — so env
// must say the zoom, ppm), the topmost first; or null. Its mark only: a town is clicked anywhere on it, but a point
// on its ground, clear of the mark, has no handle under it. opts as objectsAt's.
export function handleAt(doc, x, y, tol, env, opts = {}) {
  const seen = inDoc(env, sheetOf(doc));
  return objectsAt(doc, x, y, tol, env, opts).find(o => onActiveHandle(o, x, y, tol, seen)) || null;
}

// The objects that lie WHOLLY inside a box [x0, y0, x1, y1] (either corner first) — what a dragged box selects: the
// island a village stands on is not caught by a box drawn round the village. A thing is where its FRAME is (a type's
// `frame`: its outline, not its border or its handle). Of one sheet; opts as objectsAt's.
export function objectsIn(doc, box, env, opts = {}) {
  doc = sheetOf(doc);
  const x0 = Math.min(box[0], box[2]), y0 = Math.min(box[1], box[3]), x1 = Math.max(box[0], box[2]), y1 = Math.max(box[1], box[3]);
  const hidden = opts.shown ? hiddenOf(doc) : () => false;
  env = inDoc(env, doc);
  return near(doc, [x0, y0, x1, y1], env).filter(o => {
    if ((opts.layers && !opts.layers.has(o.layer)) || hidden(o)) return false;
    const f = TYPES[o.type].frame(o, env);
    return f[0] <= f[2] && f[1] <= f[3] && f[0] >= x0 && f[1] >= y0 && f[2] <= x1 && f[3] <= y1;   // a thing with no box at all (a group with no parts) lies in none
  }).sort((a, b) => hitRank(b) - hitRank(a) || b.order - a.order);
}

// The tree (`parent`): a thing's own parts, and all of them down the tree, parents before their parts.
// Indexed by parent → [childId, …] and cached until tree topology changes (row 64), so move/scale/turn drags on a
// 30,000-object campaign walk only the dragged subtree instead of scanning every object.
const idNumber = id => { const n = /^o([0-9]+)$/.exec(id); return n ? +n[1] : Infinity; };
const TREES = new WeakMap(), PARTS = new WeakMap();
function treeOf(doc) {
  const { campaign } = sheetKey(doc), at = treeChangesOf(campaign);
  let entry = TREES.get(doc);
  if (!entry || entry.at !== at) {
    const kids = new Map();
    for (const o of Object.values(doc.objects)) {
      let list = kids.get(o.parent);
      if (!list) kids.set(o.parent, list = []);
      list.push(o.id);
    }
    for (const list of kids.values()) list.sort((a, b) => idNumber(a) - idNumber(b));
    TREES.set(doc, entry = { at, kids });
  }
  return entry.kids;
}
export function childrenOf(doc, id) {
  const list = treeOf(doc).get(id);
  return list ? list.map(cid => doc.objects[cid]).filter(Boolean) : [];
}
// every thing's own parts, by the id of their whole (undefined: the things that are part of nothing), in the order made
export function partsBy(doc) {
  const { campaign } = sheetKey(doc), at = changesOf(campaign);
  let entry = PARTS.get(doc);
  if (!entry || entry.at !== at) {
    const kids = new Map();
    for (const [p, list] of treeOf(doc)) kids.set(p, list.map(cid => doc.objects[cid]).filter(Boolean));
    PARTS.set(doc, entry = { at, kids });
  }
  return entry.kids;
}
export function descendantsOf(doc, id) {
  const kids = treeOf(doc), out = [], walk = at => {
    const list = kids.get(at);
    if (!list) return;
    for (const cid of list) { const o = doc.objects[cid]; if (o) { out.push(o); walk(cid); } }
  };
  walk(id);
  return out;
}
// Of several things (ids), those that are not part of another of them, in the order given: what to move, so that a
// thing selected together with the whole it is part of is not moved twice. An id with no object is left out.
export function rootsOf(doc, ids) {
  const among = new Set(ids);
  const under = o => { for (let p = o.parent; p !== undefined; p = doc.objects[p] && doc.objects[p].parent) if (among.has(p)) return true; return false; };
  return ids.map(id => doc.objects[id]).filter(o => o && !under(o));
}

// Everything that clears something beneath it, as masks (core/fill.js) — of one sheet: a cellar clears nothing of
// the wood over it.
export const masksOf = doc => masksKept(doc) || Object.values(sheetOf(doc).objects).map(o => TYPES[o.type].mask ? TYPES[o.type].mask(o) : null).filter(Boolean);

// The things an object is stacked among: those of the same stack (types.js: areas and lines are one).
const firstPass = stackOf;
// The order that takes `obj` one step up (dir 1) or down (−1): just past the nearest thing of its stack that it
// touches — things elsewhere on the map are not steps, nor are things on another sheet. null when there is nothing to pass.
export function stepOrder(doc, obj, dir, env) {
  doc = sheetOf(doc, levelOf(obj));
  env = inDoc(env, doc);
  const box = TYPES[obj.type].bounds(obj, env), pass = firstPass(obj.type);
  const stack = Object.values(doc.objects).filter(o => firstPass(o.type) === pass).sort((a, b) => a.order - b.order);
  const beyond = stack.filter(o => o !== obj && (o.order - obj.order) * dir > 0);
  const next = (dir > 0 ? beyond : beyond.reverse()).find(o => boxesMeet(TYPES[o.type].bounds(o, env), box));
  if (!next) return null;
  const after = stack[stack.indexOf(next) + dir];   // what lies beyond the one being passed
  return after && after !== obj ? (next.order + after.order) / 2 : next.order + dir * 0.5;
}
