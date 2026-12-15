// core/spatial.js — WHAT IS NEAR: an index of a sheet's things by where they are, so that a frame, a click or a
// dragged box looks at the things about it and not at every thing of the campaign (TODO row 25). Measured before it
// was built (30 000 things): a frame that shows NOTHING 16 ms, a click 11 ms — all of it walking the map.
// It is never stored and never asked for: near() keeps it, per sheet, and brings it up to date when the campaign has
// been changed since (core/changes.js counts the changes: one look) — then thing by thing: an operation REPLACES the
// object it changes, so a thing whose object is the one indexed has not changed. It only
// PRUNES — whoever asks still tests each thing it is handed, exactly as before — so the worst a mistake here could do
// is leave a thing out; test/spatial.test.js holds it against the walk of everything after every kind of change.
//
// HOW: a loose grid, level upon level. A thing goes in the level whose cells are just larger than it (8 m, 16 m, 32 m
// …), in the cell its middle is in — so it reaches at most half a cell out of its cell, and a question about a box
// looks at the cells the box touches when grown by half a cell. A continent and a chair are each one entry.
// What an index cannot hold is LOOSE and always handed over: a thing whose box GROWS as the zoom falls (a marker, a
// settlement's handle: a size on screen, so metres without end far out — a type's bounds may depend on env.ppm only
// so), one with no finite box, and one whose type says its box is read from many other things (`loose`: a group is
// where its parts are, and a part is moved without the group's own object being touched).
// A thing's box may be read from ANOTHER thing (a name label is as wide as the name of its whole): its type says so
// (`boxReads`), and it is indexed afresh when that thing changes too.
import { TYPES } from "./types.js";
import { boxesMeet } from "./geom.js";
import { sheetOf, sheetKey } from "./levels.js";
import { changesOf } from "./changes.js";

const BASE = 8;        // metres: the cells of the finest level
const FAR = 1e-9;      // pixels a metre: so far out that anything of a size on screen is larger than the world
const SPACES = new WeakMap();   // a campaign → Map(level → space)

// the sheet's index, brought up to date. icons: the icon set its boxes are worked out with — not said: the one it has
function spaceOf(sheet, icons) {
  const { campaign, level } = sheetKey(sheet), sp = kept(campaign, level), now = changesOf(campaign);
  if (icons === undefined) icons = sp.icons;
  if (icons && (sp.at !== now || sp.icons !== icons)) { sync(sp, sheet, icons); sp.at = now; }
  return sp;
}
function kept(campaign, level) {
  let per = SPACES.get(campaign);
  if (!per) SPACES.set(campaign, per = new Map());
  if (!per.has(level)) per.set(level, { icons: null, entries: new Map(), levels: new Map(), loose: new Set(), masks: null });
  return per.get(level);
}

function drop(sp, id, e) {
  sp.entries.delete(id);
  if (e.cell === null) { sp.loose.delete(e); return; }
  const lv = sp.levels.get(e.level), cell = lv.cells.get(e.cell);
  cell.delete(e);
  if (!cell.size) lv.cells.delete(e.cell);
  if (!lv.cells.size) sp.levels.delete(e.level);
}
function put(sp, id, o, sheet) {
  const type = TYPES[o.type], env = { icons: sp.icons, doc: sheet };
  if (type.loose) { const e = { o, box: null, reads: undefined, read: undefined, mask: type.mask ? type.mask(o) : null, level: null, cell: null }; sp.entries.set(id, e); sp.loose.add(e); return; }   // its box is not its own to keep
  const box = type.bounds(o, env), far = type.bounds(o, { ...env, ppm: FAR });
  const reads = type.boxReads ? type.boxReads(o) : undefined;
  const e = { o, box, reads, read: reads === undefined ? undefined : sheet.objects[reads], mask: type.mask ? type.mask(o) : null, level: null, cell: null };
  sp.entries.set(id, e);
  if (!box.every(Number.isFinite) || far.some((v, i) => v !== box[i])) { sp.loose.add(e); return; }
  const s = Math.max(box[2] - box[0], box[3] - box[1]), level = s <= BASE ? 0 : Math.ceil(Math.log2(s / BASE)), c = BASE * 2 ** level;
  e.level = level; e.cell = Math.floor((box[0] + box[2]) / 2 / c) + ":" + Math.floor((box[1] + box[3]) / 2 / c);
  if (!sp.levels.has(level)) sp.levels.set(level, { c, cells: new Map() });
  const lv = sp.levels.get(level);
  if (!lv.cells.has(e.cell)) lv.cells.set(e.cell, new Set());
  lv.cells.get(e.cell).add(e);
}
// bring the index up to the sheet as it is now
function sync(sp, sheet, icons) {
  if (sp.icons !== icons) { sp.icons = icons; sp.entries.clear(); sp.levels.clear(); sp.loose.clear(); sp.masks = null; }
  const objs = sheet.objects;
  let n = 0, changed = false;
  for (const id in objs) {
    n++;
    const o = objs[id], e = sp.entries.get(id);
    if (e && e.o === o && (e.reads === undefined || objs[e.reads] === e.read)) continue;
    if (e) drop(sp, id, e);
    put(sp, id, o, sheet);
    changed = true;
  }
  if (sp.entries.size !== n) for (const [id, e] of [...sp.entries]) if (!Object.hasOwn(objs, id)) { drop(sp, id, e); changed = true; }
  if (changed) sp.masks = null;
}

// The things of a sheet that MAY meet the box [x0, y0, x1, y1] (metres) — every one that does, and few that do not;
// in no order. env: { icons }. Whoever asks tests each as it did when it walked them all.
export function near(doc, box, env = {}) {
  const sheet = sheetOf(doc), sp = spaceOf(sheet, env && env.icons);
  if (!sp.icons) return Object.values(sheet.objects);
  const out = [];
  for (const e of sp.loose) out.push(e.o);
  for (const lv of sp.levels.values()) {
    const c = lv.c, x0 = Math.floor((box[0] - c / 2) / c), x1 = Math.floor((box[2] + c / 2) / c), y0 = Math.floor((box[1] - c / 2) / c), y1 = Math.floor((box[3] + c / 2) / c);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > lv.cells.size) {   // a box over more cells than there are: the cells there are
      for (const cell of lv.cells.values()) for (const e of cell) if (boxesMeet(e.box, box)) out.push(e.o);
      continue;
    }
    for (let ix = x0; ix <= x1; ix++) for (let iy = y0; iy <= y1; iy++) {
      const cell = lv.cells.get(ix + ":" + iy);
      if (cell) for (const e of cell) if (boxesMeet(e.box, box)) out.push(e.o);
    }
  }
  return out;
}

// What the sheet's things clear beneath them (a type's `mask`), in the order the things were made — kept with the
// index, so a frame does not ask every thing again. null when the sheet has no index yet (nobody has asked what is
// near): whoever wants them then walks the sheet.
export function masksKept(doc) {
  const sheet = sheetOf(doc), sp = spaceOf(sheet);
  if (!sp.icons) return null;
  if (!sp.masks) { sp.masks = []; for (const id in sheet.objects) { const m = sp.entries.get(id).mask; if (m) sp.masks.push(m); } }
  return sp.masks;
}
