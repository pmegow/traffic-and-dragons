// core/conduit.js — ELEVATION CONDUITS & NEW-LEVEL COMPLEMENTS (TODO row 73): when a new level is added above or
// below a place, every elevation conduit on the adjacent floor that gives access to it — stairs, shafts, grates,
// wells, holes, or ANY object tagged "conduit" (e.g. a sewer entry, trapdoor, fireman pole) — gets its arrival
// complement auto-created at the exact same world coordinates on the new level and auto-linked to the source.
// No DOM; dispatches through TYPES (`climb`, `complement`, `centre`, `covers`, `bound`) with zero type branching.
import { TYPES, inDoc } from "./types.js";
import { levelsOf, levelOf } from "./levels.js";
import { must } from "./errors.js";
import { createStore } from "./ops.js";

// Built-in elevation conduit direction: +1 up, -1 down, 0 either way, or null if not a built-in conduit.
export function builtInConduitOf(o) {
  if (!o) return null;
  const e = TYPES[o.type];
  const d = e && e.climb ? e.climb(o) : null;
  return d === null || d === undefined ? null : d;
}

// Effective elevation conduit direction: built-in conduit, OR any object tagged "conduit" (returns 0: either way).
export function conduitOf(o) {
  const built = builtInConduitOf(o);
  if (built !== null) return built;
  if (o && o.meta && Array.isArray(o.meta.tags) && o.meta.tags.includes("conduit")) return 0;
  return null;
}

// True if `o` is a descendant of `ancestorId` in the parent tree.
function isDescendantOf(doc, o, ancestorId) {
  for (let p = o.parent; p !== undefined; p = doc.objects[p] ? doc.objects[p].parent : undefined) {
    if (p === ancestorId) return true;
  }
  return false;
}

// Does surface object `o` belong to `place` (is the place itself, a descendant of it, or has its centre inside it)?
function belongsToPlace(doc, env, place, o) {
  if (o.id === place.id || isDescendantOf(doc, o, place.id)) return true;
  const pe = TYPES[place.type], oe = TYPES[o.type];
  if (!pe.covers || !oe.centre) return false;
  const [cx, cy] = oe.centre(o, env);
  return pe.covers(place, cx, cy, env).length > 0;
}

// Build the complement object for conduit `c` on the newly created level `levelId` in direction `dir` (+1 / -1).
function complementOf(c, levelId, dir) {
  const entry = TYPES[c.type];
  const override = entry.complement ? entry.complement(c, dir) : null;
  const meta = {};
  if (c.meta && c.meta.name !== undefined) meta.name = c.meta.name;
  if (c.meta && Array.isArray(c.meta.tags) && c.meta.tags.length) meta.tags = [...c.meta.tags];
  const obj = {
    type: c.type,
    level: levelId,
    layer: c.layer,
    geometry: structuredClone(override && override.geometry !== undefined ? override.geometry : c.geometry),
    props: structuredClone(override && override.props !== undefined ? override.props : c.props),
    meta
  };
  if (c.scale !== undefined) obj.scale = c.scale;
  return obj;
}

// Build ONE atomic batch of operations to add a new level above (`dir: 1`) or below (`dir: -1`) place `of`,
// auto-cloning the complement of every matching elevation conduit on the adjacent floor and linking both ends.
//   → { ops, levelId, floor, name, complements: [{ from, to }] }
export function levelAddOps(doc, env, { of, dir, name }) {
  must(dir === 1 || dir === -1, "level direction must be 1 (above) or -1 (below)", { dir });
  const place = typeof of === "string" ? doc.objects[of] : undefined;
  must(place, "no object with this id", { id: of });
  must(place.level === undefined, "a level is of a place on the surface: this one is itself on a level", { of, level: place.level });

  const floors = levelsOf(doc, of).map(l => l.floor).filter(f => f * dir > 0);
  const floor = floors.length ? (dir > 0 ? Math.max(...floors) : Math.min(...floors)) + dir : dir;
  const levelName = name !== undefined ? name : (dir > 0 ? "Upper level " : "Lower level ") + Math.abs(floor);

  const fromFloor = floor - dir;
  const fromLevel = fromFloor === 0
    ? null
    : Object.keys(doc.levels).find(k => doc.levels[k].of === of && doc.levels[k].floor === fromFloor) ?? null;

  const envDoc = inDoc(env, doc);
  const conduits = Object.values(doc.objects)
    .filter(o => {
      if (levelOf(o) !== fromLevel) return false;
      const e = TYPES[o.type];
      if (e.bound && e.bound(o)) return false;
      const cdir = conduitOf(o);
      if (cdir === null || (cdir !== 0 && cdir !== dir)) return false;
      return fromLevel !== null || belongsToPlace(doc, envDoc, place, o);
    })
    .sort((a, b) => a.order - b.order);

  // The ops name each other: a complement is ON the new level, and a link is TO the complement. The ids they will
  // be given are the store's to say, not this file's to guess (their letters, and how many numbers an op uses up, are
  // core/ops.js's own): so the batch is run on a copy of the document, and each op is written with the ids the
  // copy's store gave. Applied to `doc` as it stands, in this order, the same ids are given again.
  const copy = structuredClone(doc), sim = createStore(copy, { ...env, doc: copy });
  const ops = [], complements = [];
  const run = op => { ops.push(op); return sim.apply(op)[0]; };
  const levelId = run({ op: "level", level: { name: levelName, of, floor, ...(floor < 0 ? { subterranean: true } : {}) } });
  const label = dir > 0 ? "leads up to" : "leads down to";
  const back = dir > 0 ? "leads down to" : "leads up to";

  for (const c of conduits) {
    const compId = run({ op: "add", object: complementOf(c, levelId, dir) });
    run({ op: "link", link: { from: c.id, to: compId, label, back } });
    complements.push({ from: c.id, to: compId });
  }

  return { ops, levelId, floor, name: levelName, complements };
}
