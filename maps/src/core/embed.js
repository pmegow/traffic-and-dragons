// core/embed.js — EMBEDDING A STANDALONE MAP AS A STACKED LEVEL (TODO row 103):
// Takes any standalone map (such as a subterranean dungeon/cavern `.json` file) and embeds its sheet into a target
// campaign as a new stacked level beneath (or above) a chosen place/entrance, translating every coordinate so the
// embedded map's primary entrance lines up with the outside entrance, preserving stacking order, parent hierarchy,
// internal links, and subterranean mode, and creating the bidirectional cross-level entrance link in ONE atomic
// undoable batch. No DOM.
import { TYPES, typeOf, inDoc } from "./types.js";
import { createDoc, validateDoc } from "./doc.js";
import { createStore } from "./ops.js";
import { levelsOf, levelOf, isSubterranean, LEVEL_LIMITS } from "./levels.js";
import { conduitOf } from "./conduit.js";
import { linksOf, linkNumber } from "./links.js";
import { hiddenOf } from "./query.js";
import { secretsOf } from "./list.js";
import { fogForSheet } from "./fog.js";
import { flipped } from "./pen.js";
import { ICON_PINS, STATES } from "./tables.js";
import { must } from "./errors.js";

// Find the primary entrance on `level` of `doc` for alignment when embedding:
// 1) stairs area going "up", 2) any stairs area, 3) any elevation conduit (cave mouth, shaft, well, grate, tagged),
// 4) fallback to the bounding-box centre of the sheet (`id: null`). → { id, x, y }
export function findEntranceOf(doc, env, level = null) {
  const envDoc = inDoc(env, doc);
  const sheetObjs = Object.values(doc.objects)
    .filter(o => levelOf(o) === level)
    .sort((a, b) => a.order - b.order);
  const centreOf = o => {
    const e = TYPES[o.type];
    return e && e.centre ? e.centre(o, envDoc) : [0, 0];
  };
  const isStairs = o => o.type === "area" && o.props.fill === "stairs";
  const pick =
    sheetObjs.find(o => isStairs(o) && o.props.goes === "up") ||
    sheetObjs.find(o => isStairs(o)) ||
    sheetObjs.find(o => !(TYPES[o.type].bound && TYPES[o.type].bound(o)) && conduitOf(o) !== null);
  if (pick) {
    const [x, y] = centreOf(pick);
    return { id: pick.id, x, y };
  }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const o of sheetObjs) {
    const e = TYPES[o.type];
    if (!e || e.gathers || !e.bounds) continue;
    const b = e.bounds(o, envDoc);
    if (b[0] <= b[2] && b[1] <= b[3]) {
      x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]);
      x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]);
    }
  }
  return { id: null, x: x0 <= x1 ? (x0 + x1) / 2 : 0, y: y0 <= y1 ? (y0 + y1) / 2 : 0 };
}

// Topologically order sheet objects so every parent is added before its children, breaking ties by original `order`.
function topoSort(objs) {
  const byId = new Map(objs.map(o => [o.id, o]));
  const depth = new Map();
  const depthOf = id => {
    if (depth.has(id)) return depth.get(id);
    const o = byId.get(id);
    const d = o && o.parent !== undefined && byId.has(o.parent) ? depthOf(o.parent) + 1 : 0;
    depth.set(id, d);
    return d;
  };
  return [...objs].sort((a, b) => depthOf(a.id) - depthOf(b.id) || a.order - b.order);
}

// Build ONE atomic undoable batch of ops to embed `sourceDoc` (its `sourceLevel`, default Surface) into `targetDoc`
// as a new stacked level of surface place `of` in direction `dir` (-1 below, +1 above), aligned to `anchorId` (or `of`)
// and linked bidirectionally at both entrances.
//   → { ops, levelId, floor, name, count, entranceId, surfaceId, linkId, shifted: [dx, dy] }
export function embedAsLevelOps(targetDoc, sourceDoc, env, {
  of,
  dir = -1,
  name,
  anchorId,
  anchor,
  sourceLevel = null,
  subterranean
} = {}) {
  must(dir === 1 || dir === -1, "embed direction must be 1 (above) or -1 (below)", { dir });
  const place = typeof of === "string" ? targetDoc.objects[of] : undefined;
  must(place, "no object with this id", { id: of });
  must(place.level === undefined, "a level is of a place on the surface: this one is itself on a level", { of, level: place.level });

  const surfaceId = anchorId !== undefined && anchorId !== null ? anchorId : of;
  const anchorObj = targetDoc.objects[surfaceId];
  must(anchorObj, "no object with this id", { id: surfaceId });

  const srcObjs = Object.values(sourceDoc.objects).filter(o => levelOf(o) === sourceLevel);
  must(srcObjs.length > 0, "the map to embed has no objects on that sheet", { sourceLevel });

  const tgtEnv = inDoc(env, targetDoc);
  const srcEnv = inDoc(env, sourceDoc);

  // Determine floor number (next available above or below `of`)
  const floors = levelsOf(targetDoc, of).map(l => l.floor).filter(f => f * dir > 0);
  const floor = floors.length ? (dir > 0 ? Math.max(...floors) : Math.min(...floors)) + dir : dir;

  const rawName = (name !== undefined && String(name).trim())
    ? String(name).trim()
    : (sourceLevel !== null && sourceDoc.levels[sourceLevel] ? sourceDoc.levels[sourceLevel].name : sourceDoc.name) || (dir > 0 ? "Upper level " : "Lower level ") + Math.abs(floor);
  const levelName = rawName.slice(0, LEVEL_LIMITS.name).trim() || ((dir > 0 ? "Upper level " : "Lower level ") + Math.abs(floor));
  const sub = subterranean !== undefined ? Boolean(subterranean) : (isSubterranean(sourceDoc, sourceLevel) || floor < 0);

  // Align the embedded map's primary entrance onto the anchor point
  const [ax, ay] = Array.isArray(anchor) && anchor.length === 2
    ? anchor
    : (TYPES[anchorObj.type].centre ? TYPES[anchorObj.type].centre(anchorObj, tgtEnv) : [0, 0]);
  const srcEnt = findEntranceOf(sourceDoc, srcEnv, sourceLevel);
  const dx = ax - srcEnt.x, dy = ay - srcEnt.y;

  // Preserve original relative stacking order across all embedded objects
  const byOrder = [...srcObjs].sort((a, b) => a.order - b.order);
  const rank = new Map(byOrder.map((o, i) => [o.id, i]));
  const ordered = topoSort(srcObjs);
  const layers = new Set(targetDoc.layers.map(l => l.id));

  // Simulate on a detached copy so every allocated id, parent, and link is exact (row 94 pattern)
  const copy = structuredClone(targetDoc);
  const sim = createStore(copy, { ...env, doc: copy });
  const ops = [];
  const run = op => { ops.push(op); return sim.apply(op)[0]; };

  const levelId = run({ op: "level", level: { name: levelName, of, floor, ...(sub ? { subterranean: true } : {}) } });
  const baseOrder = sim.doc.nextOrder;
  const idMap = new Map();

  for (const src of ordered) {
    const { id: wasId, ...clone } = structuredClone(src);
    clone.level = levelId;
    clone.geometry = typeOf(clone).translate(clone.geometry, dx, dy);
    clone.order = baseOrder + rank.get(wasId);
    if (clone.parent !== undefined) {
      if (idMap.has(clone.parent)) clone.parent = idMap.get(clone.parent);
      else delete clone.parent;
    }
    if (!layers.has(clone.layer)) delete clone.layer;
    const newId = run({ op: "add", object: clone });
    idMap.set(wasId, newId);
  }

  // Remap all internal links whose endpoints were both embedded
  const srcLinks = Object.keys(sourceDoc.links || {})
    .sort((a, b) => linkNumber(a) - linkNumber(b))
    .map(k => sourceDoc.links[k]);
  for (const l of srcLinks) {
    if (!idMap.has(l.from) || !idMap.has(l.to)) continue;
    run({ op: "link", link: { ...l, from: idMap.get(l.from), to: idMap.get(l.to) } });
  }

  // Ensure an explicit entrance object exists on the embedded sheet and link outside <-> embedded entrance
  let entranceId = srcEnt.id && idMap.has(srcEnt.id) ? idMap.get(srcEnt.id) : null;
  if (!entranceId) {
    const caveIc = env.icons.has("dungeon.cave") ? "dungeon.cave" : "dungeon.stairs";
    const size = env.icons.get(caveIc).trueSize || 2.0;
    entranceId = run({
      op: "add",
      object: {
        type: "stamp",
        level: levelId,
        geometry: { x: ax, y: ay },
        props: { icon: caveIc, variant: 0, size },
        meta: { name: "Entrance" }
      }
    });
  }

  const label = dir < 0 ? "leads down to" : "leads up to";
  const back = dir < 0 ? "leads up to" : "leads down to";
  const linkId = run({ op: "link", link: { from: surfaceId, to: entranceId, label, back } });

  return { ops, levelId, floor, name: levelName, count: srcObjs.length, entranceId, surfaceId, linkId, shifted: [dx, dy] };
}

// List visible cross-sheet portals on `level` (null = Surface) so both the editor and play.html can render
// clickable entrance badges (`▼ Undercroft`, `▲ Surface`) and jump straight through them (row 108).
//   → [{ id, x, y, dir: "down" | "up" | "both", label, targets: [{ id, level, floor, name, linkId }] }]
export function portalsOf(doc, env, level = null, { gm = true, layers } = {}) {
  const envDoc = inDoc(env, doc);
  const gone = hiddenOf(doc), isSecret = secretsOf(doc);
  const untold = Object.keys(STATES).filter(k => STATES[k].gm);
  const floorOf = lvl => lvl === null ? 0 : (doc.levels[lvl] ? doc.levels[lvl].floor : 0);
  const sheetTitle = lvl => lvl === null ? "Surface" : (doc.levels[lvl] ? doc.levels[lvl].name : lvl);
  const hereFloor = floorOf(level);
  const allowed = o => {
    if (!o || gone(o)) return false;
    if (!gm && (isSecret(o) || untold.some(k => o.state && o.state[k]))) return false;
    return true;
  };
  const out = [];
  for (const o of Object.values(doc.objects)) {
    if (levelOf(o) !== level || !allowed(o)) continue;
    if (layers && !layers.has(o.layer)) continue;
    const e = TYPES[o.type];
    if (!e || e.gathers || !e.centre || (e.bound && e.bound(o))) continue;
    const targets = [];
    const seenOther = new Set();
    for (const l of linksOf(doc, envDoc, o.id, { gm })) {
      const other = doc.objects[l.other];
      if (!allowed(other)) continue;
      const tLvl = levelOf(other);
      if (tLvl === level || seenOther.has(other.id)) continue;
      seenOther.add(other.id);
      targets.push({ id: other.id, level: tLvl, floor: floorOf(tLvl), name: sheetTitle(tLvl), linkId: l.id });
    }
    if (!targets.length) continue;
    targets.sort((a, b) => Math.abs(a.floor - hereFloor) - Math.abs(b.floor - hereFloor) || a.floor - b.floor);
    const hasDown = targets.some(t => t.floor < hereFloor);
    const hasUp = targets.some(t => t.floor > hereFloor);
    const dir = hasDown && hasUp ? "both" : hasDown ? "down" : hasUp ? "up" : "both";
    const [x, y] = e.centre(o, envDoc);
    out.push({ id: o.id, x, y, dir, label: targets[0].name, targets });
  }
  return out;
}

// Inverse of embedAsLevelOps (row 108): export a stacked level `levelId` as a clean standalone campaign document
// on its Surface sheet, preserving subterranean mode, hierarchy, stacking order, internal links, and level fog.
//   → { doc, count, shifted: [dx, dy] }
export function extractLevelDoc(doc, env, levelId, { name, recenter = true } = {}) {
  must(typeof levelId === "string" && Object.hasOwn(doc.levels, levelId), "no level with this id", { levelId });
  const lvl = doc.levels[levelId];
  const srcObjs = Object.values(doc.objects).filter(o => levelOf(o) === levelId);
  must(srcObjs.length > 0, "this level has nothing on it to export", { levelId });

  const envDoc = inDoc(env, doc);
  const title = (name !== undefined && String(name).trim()) ? String(name).trim() : lvl.name;
  const outDoc = createDoc(title);
  outDoc.layers = doc.layers.map(l => ({ ...l }));
  const sim = createStore(outDoc, { ...env, doc: outDoc });

  if (isSubterranean(doc, levelId)) sim.apply({ op: "sheet", subterranean: true });

  let dx = 0, dy = 0;
  if (recenter) {
    const ent = findEntranceOf(doc, envDoc, levelId);
    dx = -ent.x; dy = -ent.y;
  }

  const byOrder = [...srcObjs].sort((a, b) => a.order - b.order);
  const rank = new Map(byOrder.map((o, i) => [o.id, i]));
  const ordered = topoSort(srcObjs);
  const idMap = new Map();

  for (const src of ordered) {
    const { id: wasId, level: _lvl, ...clone } = structuredClone(src);
    clone.geometry = typeOf(clone).translate(clone.geometry, dx, dy);
    clone.order = 1 + rank.get(wasId);
    if (clone.parent !== undefined) {
      if (idMap.has(clone.parent)) clone.parent = idMap.get(clone.parent);
      else delete clone.parent;
    }
    const [newId] = sim.apply({ op: "add", object: clone });
    idMap.set(wasId, newId);
  }

  const srcLinks = Object.keys(doc.links || {})
    .sort((a, b) => linkNumber(a) - linkNumber(b))
    .map(k => doc.links[k]);
  for (const l of srcLinks) {
    if (!idMap.has(l.from) || !idMap.has(l.to)) continue;
    sim.apply({ op: "link", link: { ...l, from: idMap.get(l.from), to: idMap.get(l.to) } });
  }

  if (doc.fog) {
    const shapes = fogForSheet(doc.fog, levelId).map(s => {
      const { level: _l, ...rest } = structuredClone(s);
      if (rest.pts) rest.pts = rest.pts.map(([px, py]) => [px + dx, py + dy]);
      else { rest.x += dx; rest.y += dy; }
      return rest;
    });
    if (shapes.length) sim.apply({ op: "fog", fog: { enabled: doc.fog.enabled, revealed: shapes } });
  }

  return { doc: validateDoc(sim.doc, env), count: srcObjs.length, shifted: [dx, dy] };
}

// Multi-exit / second-exit workflow (row 108): given an object `fromId` on sheet A, create a matching complementary
// exit on `targetLevel` (null = Surface, or another level id) at the exact same world coordinates and link both
// ways in ONE atomic undoable batch.
//   → { ops, exitId, linkId, targetLevel }
export function addExitOps(doc, env, { fromId, targetLevel = null, name } = {}) {
  const from = typeof fromId === "string" ? doc.objects[fromId] : undefined;
  must(from, "no object with this id", { id: fromId });
  const here = levelOf(from);
  const target = targetLevel === undefined ? null : targetLevel;
  must(target === null || Object.hasOwn(doc.levels, target), "no level with this id", { targetLevel: target });
  must(target !== here, "the exit must be placed on a different sheet than the selected object", { targetLevel: target });

  const envDoc = inDoc(env, doc);
  const [x, y] = TYPES[from.type].centre ? TYPES[from.type].centre(from, envDoc) : [0, 0];
  const fromFloor = here === null ? 0 : doc.levels[here].floor;
  const toFloor = target === null ? 0 : doc.levels[target].floor;
  const df = toFloor - fromFloor;

  const copy = structuredClone(doc);
  const sim = createStore(copy, { ...env, doc: copy });
  const ops = [];
  const run = op => { ops.push(op); return sim.apply(op)[0]; };

  const exitName = (name !== undefined && String(name).trim())
    ? String(name).trim()
    : (from.meta && from.meta.name ? from.meta.name + (df > 0 ? " (surface exit)" : " (entry)") : (df > 0 ? "Surface exit" : "Entrance"));

  let exitObj;
  if (from.type === "area" && from.props.fill === "stairs" && target !== null) {
    const goes = from.props.goes === "up" ? "down" : from.props.goes === "down" ? "up" : (df > 0 ? "down" : "up");
    exitObj = {
      type: "area",
      level: target,
      layer: from.layer,
      geometry: flipped(from.geometry),
      props: { ...structuredClone(from.props), goes },
      meta: { name: exitName }
    };
  } else {
    const targetSub = isSubterranean(doc, target);
    const fromSub = isSubterranean(doc, here);
    let icon = "dungeon.stairs";
    if (target === null && fromSub && env.icons.has("place.cave")) icon = "place.cave";
    else if (targetSub && env.icons.has("dungeon.cave")) icon = "dungeon.cave";
    else if (from.type === "stamp" && from.props.icon && env.icons.has(from.props.icon)) icon = from.props.icon;
    const pin = ICON_PINS[icon];
    const size = (pin && pin.real) || env.icons.get(icon).trueSize || 2.0;
    exitObj = {
      type: "stamp",
      ...(target !== null ? { level: target } : {}),
      geometry: { x, y },
      props: { icon, variant: 0, size },
      meta: { name: exitName }
    };
  }

  const exitId = run({ op: "add", object: exitObj });
  const label = df < 0 ? "leads down to" : df > 0 ? "leads up to" : "leads to";
  const back = df < 0 ? "leads up to" : df > 0 ? "leads down to" : "leads to";
  const linkId = run({ op: "link", link: { from: fromId, to: exitId, label, back } });

  return { ops, exitId, linkId, targetLevel: target };
}
