// editor/tree.js — the TREE as the editor handles it: what a thing is called, making things part of another, and the
// tree as the list of rows the outliner shows. Shared by the inspector's "Part of" and the outliner, so both say and
// refuse the same. No DOM here (the rows are tested without a browser).
import { TYPES, descendantsOf, rootsOf, partsBy, hiddenOf, adoptOps, unsaid } from "../core/index.js";

// THE EYE of a row: whether its things are on the map, and what a click on it does (the operations — one undo step).
//   state "shown"   every one is drawn: the click hides them all
//         "hidden"  one or more is hidden by its own switch: the click shows those (never half and half)
//         "with"    hidden only because the whole they are part of is (`by`: its id): nothing to do here — show that
export function eyeOf(doc, ids) {
  const objs = ids.map(id => doc.objects[id]).filter(Boolean), own = objs.filter(o => o.visible === false), hidden = hiddenOf(doc);
  if (own.length) return { state: "hidden", ops: own.map(o => ({ op: "set", id: o.id, changes: { visible: null } })) };
  if (objs.length && objs.every(hidden)) {
    let by = objs[0];
    while (by.visible !== false) by = doc.objects[by.parent];
    return { state: "with", ops: [], by: by.id };
  }
  return { state: "shown", ops: objs.map(o => ({ op: "set", id: o.id, changes: { visible: false } })) };
}

// LOOSE things: a type whose unnamed, partless things are shown as ONE row when more than `over` of them are parts of
// the same whole — a drag of the brush is dozens of stamps, which would bury everything else in the list. `is`: which
// of the type's things are loose at all (a marker is a thing in its own right: the party is not one of "9 icons").
export const LOOSE = { stamp: { over: 5, is: o => o.props.kind === undefined } };

// Search filter helper (row 67): matches space-separated query tokens against name, id, type/title, tags, fields, faction.
export function matchesQuery(o, env, tokens) {
  if (!tokens.length) return true;
  const parts = [o.id, o.type, TYPES[o.type].word];
  if (env) parts.push(TYPES[o.type].title(o, env));
  if (o.meta.name) parts.push(o.meta.name);
  if (o.meta.tags) parts.push(...o.meta.tags);
  if (o.meta.fields) for (const [k, v] of Object.entries(o.meta.fields)) parts.push(k, v);
  if (o.props && o.props.faction) parts.push(o.props.faction);
  const hay = parts.join(" ").toLowerCase();
  return tokens.every(tok => hay.includes(tok));
}

// The outliner's rows, top to bottom. fold: { closed: Set of thing ids folded shut, opened: Set of bunch keys opened }
// — a thing with parts is open until folded; a bunch is shut until opened.
//   filter?: { query: string, env } — when query is non-blank, only matching things and their ancestors are listed (expanded).
//   { key, kind: "thing", depth, ids: [id], o, has: it has parts, open, hidden: it is not drawn (core: hiddenOf) }
//   { key, kind: "bunch", depth, ids: every loose thing it stands for, type, has: true, open }
// A NAME LABEL (core/names.js) that says nothing yet — its thing has no name — is not listed: every thing is given
// one when it is made, and a list twice as long for it would bury the things.
export function treeRows(doc, fold, filter) {
  const mute = o => unsaid(doc, o);
  const tokens = filter && filter.query ? filter.query.trim().toLowerCase().split(/\s+/).filter(Boolean) : [];
  let kept = null;
  if (tokens.length) {
    kept = new Set();
    for (const o of Object.values(doc.objects)) {
      if (mute(o) || !matchesQuery(o, filter.env, tokens)) continue;
      for (let cur = o; cur && !kept.has(cur.id); cur = cur.parent ? doc.objects[cur.parent] : null) kept.add(cur.id);
    }
  }
  const by = new Map([...partsBy(doc)]
    .map(([whole, parts]) => [whole, parts.filter(o => !mute(o) && (!kept || kept.has(o.id)))])
    .filter(([, parts]) => parts.length)), rows = [], gone = hiddenOf(doc);
  const thing = (o, depth) => {
    const has = by.has(o.id), open = has && (tokens.length > 0 || !fold.closed.has(o.id));
    rows.push({ key: o.id, kind: "thing", depth, ids: [o.id], o, has, open, hidden: gone(o) });
    if (open) walk(o.id, depth + 1);
  };
  function walk(whole, depth) {
    const parts = by.get(whole) || [];
    if (tokens.length) { for (const o of parts) thing(o, depth); return; }
    const loose = {};
    const isLoose = o => !!LOOSE[o.type] && LOOSE[o.type].is(o) && !o.meta.name && !by.has(o.id);
    for (const o of parts) if (isLoose(o)) (loose[o.type] = loose[o.type] || []).push(o);
    const bunched = Object.keys(loose).filter(type => loose[type].length > LOOSE[type].over);
    for (const o of parts) if (!(isLoose(o) && bunched.includes(o.type))) thing(o, depth);
    for (const type of bunched) {
      const key = (whole || "") + "/" + type, open = fold.opened.has(key);
      rows.push({ key, kind: "bunch", depth, ids: loose[type].map(o => o.id), type, has: true, open });
      if (open) for (const o of loose[type]) thing(o, depth + 1);
    }
  }
  walk(undefined, 0);
  return rows;
}

// every thing from the row `a` to the row `b`, both included, top to bottom; with no row `a`, the row `b` alone
export function idsBetween(rows, a, b) {
  const j = rows.findIndex(r => r.key === b), found = rows.findIndex(r => r.key === a), i = found < 0 ? j : found;
  return [...new Set(rows.slice(Math.min(i, j), Math.max(i, j) + 1).flatMap(r => r.ids))];
}

// what to call a thing: its own name, or what it is
export const nameOf = (app, o) => o.meta.name || TYPES[o.type].title(o, app.env);

// the ids that cannot be the whole of these things: themselves and everything that is part of them
export function withinOf(doc, ids) {
  const out = new Set(ids);
  for (const o of rootsOf(doc, ids)) for (const d of descendantsOf(doc, o.id)) out.add(d.id);
  return out;
}

// Make these things part of `wholeId` (null: part of nothing). A thing picked together with the whole it is part of
// stays in that whole and goes with it. A label made part of a thing with no name becomes its name (core: adoptOps).
// Returns how many changed; a whole that is one of them, or part of one, is refused in words (it would be part of
// itself).
export function reparent(app, ids, wholeId) {
  const doc = app.store.doc, moved = rootsOf(doc, ids).filter(o => (o.parent === undefined ? null : o.parent) !== wholeId).length;
  if (wholeId !== null && withinOf(doc, ids).has(wholeId)) { app.status("A thing cannot be part of itself, or of one of its own parts."); return 0; }
  const ops = adoptOps(doc, ids, wholeId);
  if (ops.length) app.store.apply(ops);
  return moved;
}
