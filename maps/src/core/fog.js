// core/fog.js — FOG OF WAR (Format 13, TODO row 66): progressive exploration shroud stored in `doc.fog`
// (or passed dynamically at render time via `opts.fog`). No DOM.
//   doc.fog: { enabled: boolean, revealed: [shape, ...] }
//   shape:   { x, y, r, hide?, level? }         a circle in metres (r > 0)
//         or { pts: [[x, y], ...], hide?, level? }  a closed polygon (>= 3 points)
//   hide: true paints fog back over an earlier reveal; omitted means reveal.
//   level: the id of the level the shape belongs to; omitted means the surface.
import { must, isNum, isPoint } from "./errors.js";
import { pointInPoly } from "./geom.js";

export const FOG_KEYS = ["enabled", "revealed"];
export const FOG_CIRCLE_KEYS = ["x", "y", "r", "hide", "level"];
export const FOG_POLY_KEYS = ["pts", "hide", "level"];
const isBag = v => v !== null && typeof v === "object" && !Array.isArray(v);

export function validateFogShape(doc, s) {
  must(isBag(s), "a fog shape is a circle { x, y, r } or polygon { pts }", { shape: s });
  const isCircle = s.r !== undefined || s.x !== undefined || s.y !== undefined;
  const isPoly = s.pts !== undefined;
  must(isCircle !== isPoly, "a fog shape is either { x, y, r } or { pts }, not both", { shape: s });
  const known = isCircle ? FOG_CIRCLE_KEYS : FOG_POLY_KEYS;
  const extra = Object.keys(s).filter(k => !known.includes(k));
  must(!extra.length, "the format does not know this of a fog shape", { fields: extra, known });
  if (isCircle) {
    must(isNum(s.x) && isNum(s.y) && isNum(s.r) && s.r > 0, "a fog circle needs finite x, y and r > 0", { shape: s });
  } else {
    must(Array.isArray(s.pts) && s.pts.length >= 3 && s.pts.every(isPoint), "a fog polygon needs at least three [x, y] points", { shape: s });
  }
  must(s.hide === undefined || s.hide === true, "fog shape hide is true, or not there", { hide: s.hide });
  must(s.level === undefined || (typeof s.level === "string" && Object.hasOwn(doc.levels, s.level)), "no level with this id", { level: s.level, known: Object.keys(doc.levels) });
  return s;
}

export function validateFog(doc, fog) {
  must(isBag(fog), "fog is { enabled, revealed }", { fog });
  const extra = Object.keys(fog).filter(k => !FOG_KEYS.includes(k));
  must(!extra.length, "the format does not know this of fog", { fields: extra, known: FOG_KEYS });
  must(typeof fog.enabled === "boolean", "fog.enabled is a boolean", { enabled: fog.enabled });
  must(Array.isArray(fog.revealed), "fog.revealed is a list of shapes", { revealed: fog.revealed });
  for (const s of fog.revealed) validateFogShape(doc, s);
  return fog;
}

export function canonicalFog(fog) {
  return {
    enabled: fog.enabled,
    revealed: fog.revealed.map(s => {
      const keys = s.pts !== undefined ? FOG_POLY_KEYS : FOG_CIRCLE_KEYS, out = {};
      for (const k of keys) if (s[k] !== undefined) out[k] = s[k];
      return out;
    })
  };
}

// The fog shapes that belong to one sheet (`level`: a level id, or null for the surface).
export function fogForSheet(fog, level = null) {
  if (!fog || !Array.isArray(fog.revealed)) return [];
  const target = level === undefined ? null : level;
  return fog.revealed.filter(s => (s.level === undefined ? null : s.level) === target);
}

// Is world point (x, y) on `level` revealed through `fog`?
// When fog is absent or disabled, every point is revealed. Otherwise the last shape covering (x, y) wins.
export function isRevealed(fog, x, y, level = null) {
  if (!fog || !fog.enabled) return true;
  let open = false;
  for (const s of fogForSheet(fog, level)) {
    const inside = s.pts !== undefined
      ? pointInPoly(s.pts, x, y)
      : (x - s.x) * (x - s.x) + (y - s.y) * (y - s.y) <= s.r * s.r;
    if (inside) open = !s.hide;
  }
  return open;
}

// Helper for stripping fog shapes belonging to a level that is being removed.
export function fogWithoutLevel(fog, levelId) {
  if (!fog || !fog.revealed.some(s => s.level === levelId)) return null;
  return { enabled: fog.enabled, revealed: fog.revealed.filter(s => s.level !== levelId) };
}
