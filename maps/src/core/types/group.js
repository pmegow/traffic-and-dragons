// core/types/group.js — A GROUP (TODO row 26): a thing with NO SHAPE OF ITS OWN. It is where its parts are: things made
// part of it move, scale, hide, copy and go with it, as the parts of any thing do (core/ops.js) — and that is all it
// is. It stores nothing: an empty geometry, no props; its name and notes are every thing's (meta).
//   geometry {}   props {}
// It paints in no pass and is never under a click: a click finds the part, and the editor picks the group that part
// is in (`gathers`; core/group.js: gatheredOf). Its box is the box of everything down the tree from it, read from the
// document each time it is asked — so nothing here can fall behind a part that was moved without it, and the index
// of what is near never keeps it (`loose`: core/spatial.js).
import { TYPES } from "../types.js";
import { must } from "../errors.js";
import { NOWHERE } from "../geom.js";
import { sheetKey } from "../levels.js";
import { changesOf } from "../changes.js";

// every thing's own parts, kept per sheet until the campaign is next changed: a frame asks every group for its box
const KEPT = new WeakMap();   // a campaign → Map(level → { at, kids })
function partsKept(doc) {
  const { campaign, level } = sheetKey(doc), now = changesOf(campaign);
  let per = KEPT.get(campaign);
  if (!per) KEPT.set(campaign, per = new Map());
  let k = per.get(level);
  if (!k || k.at !== now) {
    const kids = new Map();
    for (const o of Object.values(doc.objects)) if (o.parent !== undefined) { if (!kids.has(o.parent)) kids.set(o.parent, []); kids.get(o.parent).push(o.id); }
    per.set(level, k = { at: now, kids });
  }
  return k.kids;
}

// the box of everything down the tree from the group: each part's `bounds`, or its `frame`
function boxOf(o, env, what) {
  must(env && env.doc, "a group is where its parts are: asked where it is, it needs the document it is in", { id: o.id });
  const kids = partsKept(env.doc), box = [...NOWHERE];
  const walk = id => {
    for (const k of kids.get(id) || []) {
      const p = env.doc.objects[k];
      if (!p) continue;
      const entry = TYPES[p.type];
      if (entry.gathers) { walk(k); continue; }   // a group in a group is nothing but ITS parts: they are met here, once
      const b = entry[what](p, env);
      box[0] = Math.min(box[0], b[0]); box[1] = Math.min(box[1], b[1]); box[2] = Math.max(box[2], b[2]); box[3] = Math.max(box[3], b[3]);
      walk(k);
    }
  };
  walk(o.id);
  return box;
}

export const group = {
  word: "group",
  states: {},
  gathers: true,   // a click on one of its parts picks IT; removed, its parts go with it: it is nothing but them
  loose: true,     // its box is read from many other things: the index of what is near always hands it over
  shape: { geometry: [], props: [] },
  title: () => "Group",
  layerOf: () => "places",
  validate(o) {
    must(o.geometry !== null && typeof o.geometry === "object" && !Array.isArray(o.geometry), "a group's geometry is there and empty ({}): it is where its parts are", { id: o.id, geometry: o.geometry });
  },
  bounds: (o, env) => boxOf(o, env, "bounds"),
  frame: (o, env) => boxOf(o, env, "frame"),
  // the middle of its parts — of a group with none, the middle of the sheet: it has to be said to be somewhere
  centre(o, env) { const b = boxOf(o, env, "bounds"); return b[0] <= b[2] ? [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] : [0, 0]; },
  translate: g => g,          // its parts are moved (core/ops.js: what goes with a thing); it has nothing to move
  scaled: () => ({}),
  turned: () => ({}),
  hit: () => false,
  draw: {}
};
