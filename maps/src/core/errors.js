// core/errors.js — one loud failure for everything the library refuses. The message says why; `context` says what.
export class MapError extends Error {
  constructor(message, context) { super(context ? message + " " + JSON.stringify(context) : message); this.name = "MapError"; this.reason = message; this.context = context || null; }
}
export function must(ok, message, context) { if (!ok) throw new MapError(message, context); }
export const isNum = v => typeof v === "number" && isFinite(v);
export const isShare = v => isNum(v) && v >= 0 && v <= 1;   // a share: density, spottiness
export const isSeed = v => Number.isInteger(v) && v >= 0 && v < 2 ** 31;   // a seed: which deal of its stamps a thing shows
export const isPoint = p => Array.isArray(p) && p.length === 2 && isNum(p[0]) && isNum(p[1]);
