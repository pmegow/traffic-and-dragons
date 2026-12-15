// core/ops.js — OPERATIONS: the one way a document changes, from the editor or the API.
//   { op: "add", object, id? }          a new object (the id is dealt from the counter; `id` only to bring one back)
//   { op: "set", id, changes, at? }     changes: { "geometry": …, "order": 3, "props.fill": "forest", "state.burned": true }
//                                       roots: parent, layer, visible, order, scale, geometry, props.*, state.*, meta.*; null deletes a key.
//                                       A STATE that changes is said in the session log (core/log.js), at the time `at`
//                                       (not said: the clock's, env.now, or now)
//   { op: "move", id, dx, dy, alone? }  metres; its parts (everything down the tree from it) move with it unless
//                                       `alone` — and so does everything on the levels of any of them: a place
//                                       and its cellars are one thing
//   { op: "scale", id, sx, sy, x, y, alone? }   it is scaled about the point (x, y), sx across and sy down (both above
//                                       zero): a type's `scaled` says what of it changes. What moves with it is scaled with it
//   { op: "turn", id, by, x, y, alone? }   it is turned `by` degrees clockwise on the sheet about the point (x, y): a
//                                       type's `turned` says what of it changes. What moves with it turns with it
//   { op: "remove", id, parts? }        its parts are kept and become parts of what it was part of — or, with `parts`,
//                                       are removed with it. What is nothing without it (its name label: a type's
//                                       `bound`) goes with it either way
//   { op: "link", link, id? }           a new link between two things: { from, to, label, back? } (core/links.js; the id
//                                       is dealt from the same counter; `id` only to bring one back)
//   { op: "unlink", id }                the link goes (both things stay)
//   { op: "relink", id, changes }       changes: { label, back, from, to }; null deletes `back`
//   { op: "level", level, id? }         a new level of a place: { name, of, floor } (core/levels.js; its id is dealt
//                                       from the same counter)
//   { op: "unlevel", id }               the level goes — it must have nothing on it (levelRemovalOps empties it first)
//   { op: "relevel", id, changes }      changes: { name, floor, of }
//   { op: "shift", id, level }          the thing and all its parts go to another sheet: a level's id, or null for
//                                       the surface. (`set` cannot: it would leave the parts behind.)
//   { op: "say", note, id?, at? }       a note in the session log — of the thing `id`, or of nothing
//   { op: "unsay", entries, id?, changes? }   take back the log's LAST entries — a note; or, with the `changes` that
//                                       undo it, the state change that wrote them. It is what undoes a `say` and a
//                                       `set` of a state, and nothing else: the log cannot be rewound
// applyOp validates the result BEFORE it commits (a refused operation leaves the document as it was) and returns the
// operation — or the operations, in order — that undo it. Undo, autosave and — later — the session log and sync all hang on this.
import { typeOf } from "./types.js";
import { touch, touchTree } from "./changes.js";
import { validateObject } from "./doc.js";
import { validateLink, linkIdsOf, LINK_KEYS } from "./links.js";
import { validateLevel, LEVEL_KEYS } from "./levels.js";
import { validateFog } from "./fog.js";
import { timeOf, nameThen, validateEntry } from "./log.js";
import { STATES } from "./tables.js";
import { childrenOf, descendantsOf } from "./query.js";
import { must, isNum } from "./errors.js";

const ROOTS = { parent: 1, layer: 1, visible: 1, order: 1, scale: 1, geometry: 1 }, BAGS = { props: 1, state: 1, meta: 1 };

function need(doc, id) { const o = doc.objects[id]; must(o, "no object with this id", { id }); return o; }
function needLink(doc, id) { const l = doc.links[id]; must(l, "no link with this id", { id }); return l; }
function needLevel(doc, id) { const l = typeof id === "string" && Object.hasOwn(doc.levels, id) ? doc.levels[id] : undefined; must(l, "no level with this id", { id, known: Object.keys(doc.levels) }); return l; }
// the ids of the levels of a place
const levelsOfPlace = (doc, id) => Object.keys(doc.levels).filter(k => doc.levels[k].of === id);

// What goes with a thing when it is moved or scaled: its parts (everything down the tree from it) — and everything on
// the levels of any of them: a thing on a level is no part of a thing on the surface, so none is met twice.
function membersOf(doc, o, alone) {
  if (alone) return [o];
  const members = [o, ...descendantsOf(doc, o.id)], mine = new Set(members.flatMap(m => levelsOfPlace(doc, m.id)));
  if (mine.size) members.push(...Object.values(doc.objects).filter(x => mine.has(x.level)));
  return members;
}

// Change a thing: the `set` operation without what it says in the log. → { o: as it was, next: as it is, inverse }
function change(doc, op, env) {
  const o = need(doc, op.id), next = { ...o, props: { ...o.props }, state: { ...o.state }, meta: { ...o.meta } }, undo = {};
  must(op.changes && typeof op.changes === "object", "set needs changes", { id: op.id });
  for (const [path, value] of Object.entries(op.changes)) {
    const [root, key, more] = path.split(".");
    if (key === undefined && ROOTS[root]) { undo[path] = o[root] === undefined ? null : o[root]; if (value === null) delete next[root]; else next[root] = structuredClone(value); }
    else if (key !== undefined && more === undefined && BAGS[root]) { undo[path] = o[root][key] === undefined ? null : o[root][key]; if (value === null) delete next[root][key]; else next[root][key] = structuredClone(value); }
    else must(false, "set cannot change this", { id: op.id, path, roots: Object.keys(ROOTS).concat(Object.keys(BAGS).map(b => b + ".*")) });
  }
  validateObject(doc, next, env);
  doc.objects[op.id] = next;
  doc.nextOrder = Math.max(doc.nextOrder, next.order + 1);
  return { o, next, inverse: { op: "set", id: op.id, changes: undo } };
}

const OPS = {
  add(doc, op, env) {
    must(op.object && typeof op.object === "object", "add needs an object");
    const id = op.id === undefined ? "o" + doc.nextId : op.id;
    must(typeof id === "string" && !doc.objects[id], "an object with this id already exists", { id });
    const o = structuredClone(op.object);
    o.id = id; o.props = o.props || {}; o.state = o.state || {}; o.meta = o.meta || {};
    const entry = typeOf(o);
    entry.validate(o, env);   // before the defaults below, which read the props (a bad fill must be refused in words)
    if (o.layer === undefined) o.layer = entry.layerOf(o, env);
    if (o.order === undefined) o.order = doc.nextOrder;
    validateObject(doc, o, env);
    doc.objects[id] = o;
    if (op.id === undefined) doc.nextId++;
    doc.nextOrder = Math.max(doc.nextOrder, o.order + 1);
    return { id, inverse: { op: "remove", id } };
  },
  remove(doc, op, env) {
    const o = need(doc, op.id), object = structuredClone(o), inverse = [];
    must(!levelsOfPlace(doc, op.id).length, "this place has levels: they would be levels of nothing. Remove its levels first", { id: op.id, levels: levelsOfPlace(doc, op.id) });
    // with its parts: the deepest first, so each is removed with no parts of its own; undone parents first
    if (op.parts) for (const d of descendantsOf(doc, op.id).reverse()) inverse.unshift(...OPS.remove(doc, { op: "remove", id: d.id }, env).inverse);
    const bound = c => { const e = typeOf(c); return !!e.bound && e.bound(c); };
    if (!op.parts) for (const c of childrenOf(doc, op.id).filter(bound).reverse()) inverse.unshift(...OPS.remove(doc, { op: "remove", id: c.id }, env).inverse);
    const parts = childrenOf(doc, op.id);
    // a link goes with either of its ends — and is put back after the thing, when its other end is there again
    for (const k of linkIdsOf(doc, op.id)) inverse.push(OPS.unlink(doc, { op: "unlink", id: k }).inverse);
    delete object.id; delete doc.objects[op.id];
    inverse.unshift({ op: "add", id: op.id, object });
    for (const c of parts) inverse.push(OPS.set(doc, { op: "set", id: c.id, changes: { parent: o.parent === undefined ? null : o.parent } }, env).inverse);
    return { id: op.id, inverse };
  },
  move(doc, op, env) {
    const o = need(doc, op.id);
    must(isNum(op.dx) && isNum(op.dy), "move needs dx and dy in metres", { id: op.id, dx: op.dx, dy: op.dy });
    const inverse = [];
    for (const m of membersOf(doc, o, op.alone)) inverse.push(change(doc, { op: "set", id: m.id, changes: { geometry: typeOf(m).translate(m.geometry, op.dx, op.dy) } }, env).inverse);   // `change`, not `set`: every part is moved itself, none is carried besides
    return { id: op.id, inverse };
  },
  scale(doc, op, env) {
    const o = need(doc, op.id);
    must(isNum(op.sx) && isNum(op.sy) && op.sx > 0 && op.sy > 0 && isNum(op.x) && isNum(op.y), "scale needs sx and sy above zero, and the point (x, y) that stays where it is", { id: op.id, sx: op.sx, sy: op.sy, x: op.x, y: op.y });
    const inverse = [];
    for (const m of membersOf(doc, o, op.alone)) inverse.push(change(doc, { op: "set", id: m.id, changes: typeOf(m).scaled(m, op.sx, op.sy, op.x, op.y) }, env).inverse);
    return { id: op.id, inverse };
  },
  turn(doc, op, env) {
    const o = need(doc, op.id);
    must(isNum(op.by) && isNum(op.x) && isNum(op.y), "turn needs `by`, degrees clockwise, and the point (x, y) it goes round", { id: op.id, by: op.by, x: op.x, y: op.y });
    const inverse = [];
    for (const m of membersOf(doc, o, op.alone)) inverse.push(change(doc, { op: "set", id: m.id, changes: typeOf(m).turned(m, op.by, op.x, op.y) }, env).inverse);
    return { id: op.id, inverse };
  },
  set(doc, op, env) {
    // the time first: a time that cannot be read is refused before anything changes
    const at = Object.keys(op.changes || {}).some(k => k.startsWith("state.")) ? timeOf(op, env) : null;
    const { o, next, inverse: own } = change(doc, op, env);
    // RESHAPED: what is part of it and RIDES it (a door in its wall: a type's `rides`) is kept where it belongs. Undone,
    // the thing is put back first and then each rider exactly where it was.
    const riders = [];
    if (Object.hasOwn(op.changes, "geometry")) for (const c of childrenOf(doc, op.id)) {
      const entry = typeOf(c), changes = entry.rides ? entry.rides(c, o, next, env) : null;
      if (changes) riders.push(change(doc, { op: "set", id: c.id, changes }, env).inverse);
    }
    const inverse = riders.length ? [own, ...riders] : own;
    const told = Object.keys(STATES).filter(k => o.state[k] !== next.state[k]);   // what has happened: said in the log
    if (!told.length) return { id: op.id, inverse };
    const name = nameThen(doc, env, next);
    for (const state of told) doc.log.push({ at, id: op.id, name, state, value: next.state[state] === true });
    return { id: op.id, inverse: [{ op: "unsay", entries: told.length, id: op.id, changes: own.changes }, ...riders] };
  },
  say(doc, op, env) {
    const at = timeOf(op, env), o = op.id === undefined ? null : need(doc, op.id);
    doc.log.push(validateEntry({ at, ...(o ? { id: o.id, name: nameThen(doc, env, o) } : {}), note: op.note }, doc.log.length));
    return { id: o ? o.id : null, inverse: { op: "unsay", entries: 1 } };
  },
  unsay(doc, op, env) {
    must(Number.isInteger(op.entries) && op.entries >= 1 && op.entries <= doc.log.length, "unsay needs entries: how many of the log's last entries to take back", { entries: op.entries, log: doc.log.length });
    const last = doc.log.slice(-op.entries);
    if (op.changes === undefined) {
      must(op.entries === 1 && last[0].note !== undefined, "only a note is taken back without the change it was said of", { entry: last[0] });
      doc.log.pop();
      return { id: last[0].id === undefined ? null : last[0].id, inverse: { op: "say", note: last[0].note, at: last[0].at, ...(last[0].id === undefined ? {} : { id: last[0].id }) } };
    }
    // the change that wrote them, turned round: every state it touches is one of theirs, put back as it was
    const states = Object.keys(op.changes).filter(k => k.startsWith("state.")).map(k => k.slice(6));
    must(last.every(e => e.id === op.id && e.state !== undefined) && states.length === last.length && last.every(e => states.includes(e.state) && op.changes["state." + e.state] === (e.value ? null : true)),
      "only the last thing said can be taken back, and as it was said", { id: op.id, last: last.map(e => (e.id || "") + " " + (e.state || "note")) });
    const { inverse } = change(doc, { op: "set", id: op.id, changes: op.changes }, env);
    doc.log.length -= op.entries;
    return { id: op.id, inverse: { ...inverse, at: last[0].at } };
  },
  level(doc, op) {
    const id = op.id === undefined ? "v" + doc.nextId : op.id;
    must(typeof id === "string" && !Object.hasOwn(doc.levels, id), "a level with this id already exists", { id });
    if (op.id === undefined) doc.nextId++;
    try { doc.levels[id] = structuredClone(validateLevel(doc, id, op.level)); }
    catch (e) { if (op.id === undefined) doc.nextId--; throw e; }
    return { id, inverse: { op: "unlevel", id } };
  },
  unlevel(doc, op) {
    const level = needLevel(doc, op.id), on = Object.values(doc.objects).filter(o => o.level === op.id).length;
    must(!on, "this level has things on it: remove them, or move them to another sheet, first", { id: op.id, things: on });
    const fogOn = doc.fog ? doc.fog.revealed.filter(s => s.level === op.id).length : 0;
    must(!fogOn, "this level still has fog shapes on it: remove them first", { id: op.id, fog: fogOn });
    delete doc.levels[op.id];
    return { id: op.id, inverse: { op: "level", id: op.id, level } };
  },
  relevel(doc, op) {
    const was = needLevel(doc, op.id), next = { ...was }, undo = {};
    must(op.changes && typeof op.changes === "object", "relevel needs changes", { id: op.id });
    for (const [key, value] of Object.entries(op.changes)) {
      must(LEVEL_KEYS.includes(key), "relevel cannot change this", { id: op.id, key, known: LEVEL_KEYS });
      undo[key] = was[key] === undefined ? null : was[key];
      if (value === null) delete next[key]; else next[key] = value;
    }
    doc.levels[op.id] = validateLevel(doc, op.id, next);
    return { id: op.id, inverse: { op: "relevel", id: op.id, changes: undo } };
  },
  shift(doc, op, env) {
    const o = need(doc, op.id), was = o.level === undefined ? null : o.level;
    must(op.level === null || typeof op.level === "string", "shift needs a level: a level's id, or null for the surface", { id: op.id, level: op.level });
    if (op.level !== null) needLevel(doc, op.level);
    const members = [o, ...descendantsOf(doc, op.id)];
    const held = members.filter(m => levelsOfPlace(doc, m.id).length).map(m => m.id);
    must(!held.length, "a place that has levels stays on the surface", { id: op.id, places: held });
    for (const m of members) { const next = { ...m }; if (op.level === null) delete next.level; else next.level = op.level; doc.objects[m.id] = next; }
    try { for (const m of members) validateObject(doc, doc.objects[m.id], env); }
    catch (e) { for (const m of members) doc.objects[m.id] = m; throw e; }
    return { id: op.id, inverse: { op: "shift", id: op.id, level: was } };
  },
  link(doc, op) {
    const id = op.id === undefined ? "k" + doc.nextId : op.id;
    must(typeof id === "string" && !doc.links[id], "a link with this id already exists", { id });
    if (op.id === undefined) doc.nextId++;
    try { doc.links[id] = structuredClone(validateLink(doc, id, op.link)); }
    catch (e) { if (op.id === undefined) doc.nextId--; throw e; }
    return { id, inverse: { op: "unlink", id } };
  },
  unlink(doc, op) {
    const link = needLink(doc, op.id);
    delete doc.links[op.id];
    return { id: op.id, inverse: { op: "link", id: op.id, link } };
  },
  relink(doc, op) {
    const was = needLink(doc, op.id), next = { ...was }, undo = {};
    must(op.changes && typeof op.changes === "object", "relink needs changes", { id: op.id });
    for (const [key, value] of Object.entries(op.changes)) {
      must(LINK_KEYS.includes(key), "relink cannot change this", { id: op.id, key, known: LINK_KEYS });
      undo[key] = was[key] === undefined ? null : was[key];
      if (value === null) delete next[key]; else next[key] = value;
    }
    doc.links[op.id] = validateLink(doc, op.id, next);
    return { id: op.id, inverse: { op: "relink", id: op.id, changes: undo } };
  },
  fog(doc, op) {
    const prev = doc.fog === undefined ? null : structuredClone(doc.fog);
    if (op.fog === null || op.fog === undefined) {
      delete doc.fog;
    } else {
      const next = structuredClone(op.fog);
      validateFog(doc, next);
      doc.fog = next;
    }
    return { id: "fog", inverse: { op: "fog", fog: prev } };
  },
  sheet(doc, op) {
    must(op.subterranean === true || op.subterranean === null || op.subterranean === undefined, "subterranean is true, or null to turn it off", { subterranean: op.subterranean });
    const prev = doc.subterranean === true ? true : null;
    if (op.subterranean === true) doc.subterranean = true;
    else delete doc.subterranean;
    return { id: "sheet", inverse: { op: "sheet", subterranean: prev } };
  }
};

export function applyOp(doc, op, env) {
  must(op && Object.hasOwn(OPS, op.op), "unknown operation", { op: op && op.op, known: Object.keys(OPS) });
  touch(doc);   // counted BEFORE it runs: an operation refused half-way has still been here (core/changes.js)
  if (op.op === "add" || op.op === "remove" || op.op === "shift" || (op.op === "set" && op.changes && Object.hasOwn(op.changes, "parent"))) touchTree(doc);
  return OPS[op.op](doc, op, env);
}

// A STORE: a document, its operations, undo and redo, and listeners told of every change.
//   apply(ops, { group })   all or nothing; ops sharing a `group` token with the last change undo as one (a brush drag)
export function createStore(doc, env) {
  const listeners = new Set(), undone = [], done = [];
  let rev = 0;
  function run(ops) {
    const inverses = [], ids = [], nextId = doc.nextId, nextOrder = doc.nextOrder;
    try { for (const op of ops) { const r = applyOp(doc, op, env); inverses.unshift(...[].concat(r.inverse)); ids.push(r.id); } }
    catch (e) {   // all or nothing: a refused batch leaves no trace, its ids included (nobody was told them)
      for (const inv of inverses) applyOp(doc, inv, env);
      doc.nextId = nextId; doc.nextOrder = nextOrder;
      throw e;
    }
    return { inverses, ids };
  }
  function changed(why) { rev++; for (const fn of listeners) fn({ rev, why }); }
  return {
    get doc() { return doc; },
    get rev() { return rev; },
    env,
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    apply(ops, opts = {}) {
      ops = [].concat(ops);
      if (!ops.length) return [];
      const { inverses, ids } = run(ops), top = done[done.length - 1];
      if (opts.group !== undefined && top && top.group === opts.group) top.inverses = inverses.concat(top.inverses);
      else done.push({ group: opts.group, inverses });
      undone.length = 0;
      changed("apply");
      return ids;
    },
    canUndo: () => done.length > 0,
    canRedo: () => undone.length > 0,
    undo() { const step = done.pop(); if (!step) return false; undone.push({ group: step.group, inverses: run(step.inverses).inverses }); changed("undo"); return true; },
    redo() { const step = undone.pop(); if (!step) return false; done.push({ group: step.group, inverses: run(step.inverses).inverses }); changed("redo"); return true; }
  };
}
