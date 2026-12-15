// editor/group.js — GROUP and UNGROUP in the editor (core/group.js makes the operations). Group makes what is
// selected one group and selects it; Ungroup takes the selected groups apart and selects what they held. Each is one
// undo step. What cannot be done is said in the status line, in the library's words.
import { groupOps, ungroupOps, childrenOf, TYPES, MapError } from "../core/index.js";

const count = (n, one, many) => n === 1 ? one : n + " " + many;
// what the library refuses is said, not thrown at the page
function said(app, fn) {
  try { return fn(); } catch (e) { if (!(e instanceof MapError)) throw e; app.status(e.message.charAt(0).toUpperCase() + e.message.slice(1) + "."); return null; }
}

export function group(app) {
  const ids = app.selectedAll().map(o => o.id);
  if (!ids.length) return app.status("Select the things that are to be one group, then Group (Ctrl+G).");
  const made = said(app, () => app.store.apply(groupOps(app.store.doc, ids)));
  if (!made) return;
  const doc = app.store.doc, g = doc.objects[made[0]], whole = g.parent === undefined ? null : doc.objects[g.parent];
  app.pick(g.id);
  app.status("Grouped " + count(childrenOf(doc, g.id).length, "1 thing", "things") + (whole ? ", in " + (whole.meta.name || "the " + TYPES[whole.type].title(whole, app.env).toLowerCase() + " they are part of") : "")
    + ": they move, scale, hide and copy as one. Click the group again to pick one of its parts; Ungroup (Ctrl+Shift+G) takes it apart.");
}

export function ungroup(app) {
  const doc = app.store.doc, ids = app.selectedAll().map(o => o.id);
  const parts = ids.filter(id => TYPES[doc.objects[id].type].gathers).flatMap(id => childrenOf(doc, id).map(o => o.id));
  const rest = ids.filter(id => !TYPES[doc.objects[id].type].gathers);
  if (!ids.length) return app.status("Select a group to take it apart.");
  if (!said(app, () => app.store.apply(ungroupOps(doc, ids)))) return;
  app.pick([...rest, ...parts].filter(id => app.sheet.objects[id]));
  app.status("Ungrouped: " + count(parts.length, "1 thing is", "things are") + " on " + (parts.length === 1 ? "its" : "their") + " own again. Ctrl+Z puts the group back.");
}
