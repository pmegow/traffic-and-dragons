// editor/names.js — NAMES in the editor (core/names.js): a thing that is made here is given its name label, a thing
// that is named here has its name written on the map. A name is the size it looks at the zoom it is first written at.
import { TYPES, nameLabel, nameLabelsOf, renameOps } from "../core/index.js";

const scaleOf = app => 1 / app.cam.ppm;

// Add a thing, and with it its name label (which says nothing until the thing has a name). The two undo as one;
// `group`: a token to undo them together with something else. Returns the thing's id.
export function make(app, object, group = {}) {
  const [id] = app.store.apply({ op: "add", object }, { group });
  label(app, id, group);
  return id;
}
// the name label of a thing that has none (a type that is not named, or a thing that has one: nothing is done)
export function label(app, id, group) {
  const doc = app.store.doc, o = doc.objects[id];
  if (!TYPES[o.type].nameAs || nameLabelsOf(doc, id).length) return;
  app.store.apply({ op: "add", object: nameLabel(doc, app.env, id, scaleOf(app)) }, group === undefined ? {} : { group });
}
// can its name be written on the map and is it not: it has a name and no name label (a thing of an older map)
export const unwritten = (app, o) => !!o.meta.name && !!TYPES[o.type].nameAs && !nameLabelsOf(app.store.doc, o.id).length;
// name a thing ("" or null: no name). Asked of a name label, it is its thing that is named.
export function rename(app, o, name) {
  app.store.apply(renameOps(app.store.doc, app.env, o.id, name, scaleOf(app)));
}
// the thing whose name this is about: a name label's thing, anything else itself
export function named(app, o) {
  const e = TYPES[o.type];
  return e.bound && e.bound(o) ? app.store.doc.objects[o.parent] : o;
}
