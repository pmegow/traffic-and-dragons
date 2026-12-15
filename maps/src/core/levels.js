// core/levels.js — STACKED LEVELS (TODO row 18): a level is another SHEET at the same world coordinates, attached to
// a place — a mine's lower levels, an inn's upper floor.
//   doc.levels: { "v7": { name: "Cellar", of: "o3", floor: -1 } }
//   of: the place it is a level of — a thing on the surface; floor: how many floors above (+) or below (−) the
//   surface it is: a whole number, never 0 (floor 0 of a place is the surface itself), one level to a floor.
// A thing is on ONE sheet: the surface, or the level its `level` names; what is part of it is on the same sheet.
// A level's id is dealt from the same counter as a thing's ("v" + nextId), so it is never reused.
// SHEETS DO NOT SEE EACH OTHER: whatever asks what is where — what is at a point, what clears what, what is drawn —
// asks it of ONE sheet (sheetOf); asked of the whole campaign, it is the surface that answers.
// Changed by operations only (core/ops.js: level, unlevel, relevel, shift). No DOM.
import { must } from "./errors.js";

export const LEVEL_LIMITS = { name: 60, floor: 99 };
export const LEVEL_KEYS = ["name", "of", "floor", "subterranean"];   // a level's fields, in the order they are written
const isBag = v => v !== null && typeof v === "object" && !Array.isArray(v);
export const levelNumber = id => { const n = /^v(\d+)$/.exec(id); return n ? +n[1] : Infinity; };
const thingNumber = id => { const n = /^o(\d+)$/.exec(id); return n ? +n[1] : Infinity; };
// the level a thing is on: its id, or null for the surface
export const levelOf = o => o.level === undefined ? null : o.level;

// Loud on a level nothing could act on. Its id is "v" and a number the id counter has passed.
export function validateLevel(doc, id, level) {
  must(typeof id === "string" && /^v\d+$/.test(id), "a level's id is \"v\" and a number", { id });
  must(levelNumber(id) < doc.nextId, "a level's id is ahead of the id counter", { id, nextId: doc.nextId });
  must(isBag(level), "a level is { name, of, floor, subterranean? }", { id, level });
  const extra = Object.keys(level).filter(k => !LEVEL_KEYS.includes(k));
  must(!extra.length, "the format does not know this of a level", { id, fields: extra, known: LEVEL_KEYS });
  must(typeof level.name === "string" && level.name.length > 0 && level.name.length <= LEVEL_LIMITS.name && level.name === level.name.trim(), "a level's name is 1 to " + LEVEL_LIMITS.name + " characters with no space at its ends", { id, name: level.name });
  const place = typeof level.of === "string" ? doc.objects[level.of] : undefined;
  must(place, "no object with this id", { id: level.of, levelOf: id });
  must(place.level === undefined, "a level is of a place on the surface: this one is itself on a level", { id, of: level.of, level: place.level });
  must(Number.isInteger(level.floor) && level.floor !== 0 && Math.abs(level.floor) <= LEVEL_LIMITS.floor, "a level's floor is a whole number of floors above (1, 2 …) or below (-1, -2 …) the surface, to " + LEVEL_LIMITS.floor + " at most, and never 0", { id, floor: level.floor });
  must(level.subterranean === undefined || level.subterranean === true, "subterranean is true, or not there", { id, subterranean: level.subterranean });
  const twin = Object.keys(doc.levels).find(k => k !== id && doc.levels[k].of === level.of && doc.levels[k].floor === level.floor);
  must(!twin, "this place already has a level on this floor", { id, already: twin, of: level.of, floor: level.floor });
  return level;
}

// ONE SHEET of a campaign: the campaign with only the things that are on it — `level`: a level's id, or null (or
// not said) for the surface. It is to READ: everything else of it (layers, links, levels, the log) is the
// campaign's own. A sheet asked for its sheet is itself; a campaign with no levels is its own surface.
const SHEETS = new WeakMap();   // a sheet → { campaign, level }: whose it is
export function sheetOf(doc, level) {
  if (SHEETS.has(doc)) { must(level === undefined, "a sheet is one sheet: ask the campaign for another", { level }); return doc; }
  const at = level === undefined ? null : level;
  must(at === null || (typeof at === "string" && Object.hasOwn(doc.levels, at)), "no level with this id", { level: at, known: Object.keys(doc.levels) });
  if (at === null && !Object.keys(doc.levels).length) return doc;
  const objects = {};
  for (const [id, o] of Object.entries(doc.objects)) if (levelOf(o) === at) objects[id] = o;
  const sheet = { ...doc, objects };
  SHEETS.set(sheet, { campaign: doc, level: at });
  return sheet;
}
// Whose sheet this is: { campaign, level } — a campaign that is its own surface is itself, level null. (What is kept
// per sheet from one change to the next is kept by this: a sheet is made afresh each time it is asked for.)
export const sheetKey = sheet => SHEETS.get(sheet) || { campaign: sheet, level: null };
// Is this sheet (or a specific level of a campaign) drawn as subterranean rock? Works on either a sheetOf() view or a full campaign.
export function isSubterranean(doc, level) {
  if (!doc) return false;
  const key = sheetKey(doc), at = level !== undefined ? level : key.level;
  if (at === null || at === undefined) return key.campaign.subterranean === true;
  const l = key.campaign.levels && key.campaign.levels[at];
  return Boolean(l && l.subterranean === true);
}
// The sheet to read for a question about a spot: the sheet itself when a sheet was asked; of a campaign, the level
// that is said — or, not said, the sheet of the thing the spot is (core/where.js: spotOf), or the surface.
export function sheetFor(doc, spot, level) {
  if (SHEETS.has(doc)) return doc;
  return sheetOf(doc, level !== undefined ? level : spot && spot.id && doc.objects[spot.id] ? levelOf(doc.objects[spot.id]) : null);
}

// The levels of a campaign — or of one place (`of`) — the highest floor first, a place's together:
//   → [{ id, name, of, floor, count }]   count: how many things are on it
export function levelsOf(doc, of) {
  const count = new Map();
  for (const o of Object.values(doc.objects)) if (o.level !== undefined) count.set(o.level, (count.get(o.level) || 0) + 1);
  return Object.entries(doc.levels)
    .filter(([, l]) => of === undefined || l.of === of)
    .map(([id, l]) => ({ id, name: l.name, of: l.of, floor: l.floor, count: count.get(id) || 0 }))
    .sort((a, b) => thingNumber(a.of) - thingNumber(b.of) || b.floor - a.floor);
}

// THE SHEET BESIDE a level: one floor up (dir 1) or down (-1) in the same place → a level's id, null for the
// surface, or undefined when there is none. The surface is of no one place: from it, `of` says into which place.
export function neighbourOf(doc, level, dir, of) {
  must(dir === 1 || dir === -1, "the sheet beside a level is 1 or -1 floors from it", { dir });
  const from = level === null || level === undefined ? null : doc.levels[level];
  must(from !== undefined, "no level with this id", { level });
  const place = from ? from.of : of, floor = (from ? from.floor : 0) + dir;
  if (place === undefined) return undefined;
  if (floor === 0) return null;
  return Object.keys(doc.levels).find(k => doc.levels[k].of === place && doc.levels[k].floor === floor);
}

// The operations that remove a level and everything on it: apply them as ONE batch (one undo brings it all back).
export function levelRemovalOps(doc, id) {
  must(Object.hasOwn(doc.levels, id), "no level with this id", { id });
  const roots = Object.values(doc.objects).filter(o => o.level === id && o.parent === undefined);
  const ops = roots.map(o => ({ op: "remove", id: o.id, parts: true }));
  if (doc.fog && doc.fog.revealed.some(s => s.level === id)) {
    ops.push({ op: "fog", fog: { enabled: doc.fog.enabled, revealed: doc.fog.revealed.filter(s => s.level !== id) } });
  }
  ops.push({ op: "unlevel", id });
  return ops;
}
