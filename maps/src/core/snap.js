// core/snap.js — SNAPPING: the spot on what is already drawn that a point near it is brought to, so that a wall ends
// ON the wall it meets and a room's corner is ON the corner beside it (the owner, 2026-12-10: "wall snapping would be
// very useful … to both lines and areas"). What is snapped to is every SHAPE OF POINTS (a type with `handles` and
// `path`: a line, an area, a region): to one of its POINTS when one is within reach — a corner is where walls are
// meant to meet, though the edge beside it is nearer — else to the nearest spot on its EDGE, as it is drawn (the
// curve, not the chords). A point that lies ON a thing's line or border (a type's `covers`) is within its reach
// however wide that is drawn: a wall is thirty pixels thick when a plan is zoomed in on. A border is laid along the
// outline, as wide on either side of it, and within the outline `covers` says the fill: so the point as far across
// the line is asked too. Of one sheet. No DOM.
import { TYPES, inDoc } from "./types.js";
import { sheetOf } from "./levels.js";
import { near } from "./spatial.js";
import { hiddenOf } from "./query.js";
import { boxHas } from "./geom.js";

// the spot on the segment a → b nearest (x, y). On a wall that runs straight across or straight down the sheet — most
// walls of a plan — it is the point's own place along it, to the last digit (not 43.00000000000001).
const between = (v, p, q) => Math.max(Math.min(p, q), Math.min(Math.max(p, q), v));
function onSegment(x, y, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = dx * dx + dy * dy;
  if (!dy && dx) return [between(x, a[0], b[0]), a[1]];
  if (!dx && dy) return [a[0], between(y, a[1], b[1])];
  const t = d ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / d)) : 0;
  return [a[0] + dx * t, a[1] + dy * t];
}

const ALONG = new Set(["line", "border"]);   // the parts of a shape that are laid along its path (a type's `covers`: part)
const nearest = (list, x, y) => { let best = null; for (const p of list) { const d = Math.hypot(p[0] - x, p[1] - y); if (!best || d < best.d) best = { x: p[0], y: p[1], d }; } return best; };

// The spot (x, y) snaps to, within `reach` metres: { x, y, to: "point" | "edge", id: the thing it is on } — or null
// when nothing is within reach.
//   opts.layers: a Set of layer ids to look in (default: all). opts.shown: only what is on the sheet (not a hidden
//   thing). opts.except: the id of a thing that is not snapped to (the one being shaped).
export function snapTo(doc, x, y, reach, env, opts = {}) {
  doc = sheetOf(doc);
  env = inDoc(env, doc);
  const hidden = opts.shown ? hiddenOf(doc) : () => false;
  let point = null, edge = null;   // the nearest of each: { x, y, d, id }
  for (const o of near(doc, [x - reach, y - reach, x + reach, y + reach], env)) {
    const entry = TYPES[o.type];
    if (!entry.handles || !entry.path || o.id === opts.except || (opts.layers && !opts.layers.has(o.layer)) || hidden(o)) continue;
    if (!boxHas(entry.bounds(o, env), x, y, reach)) continue;   // its bounds take in its width
    const path = entry.path(o), pts = path.pts, segs = path.closed ? pts.length : pts.length - 1, spots = [];
    for (let j = 0; j < segs; j++) spots.push(onSegment(x, y, pts[j], pts[(j + 1) % pts.length]));
    const e = nearest(spots, x, y);
    const laid = (px, py) => !!entry.covers && entry.covers(o, px, py, env).some(c => ALONG.has(c.part));
    const on = !!e && e.d > reach && (laid(x, y) || laid(2 * e.x - x, 2 * e.y - y));   // beyond reach of its line, yet on its line or border
    const within = e && (on || e.d <= reach);
    if (within && (!edge || e.d < edge.d)) edge = { ...e, id: o.id };
    // its point: one within reach of the pointer — or, on a wide wall, within reach of the spot on its line
    const p = nearest(entry.handles(o), x, y), q = on && e ? nearest(entry.handles(o), e.x, e.y) : null;
    const corner = p && p.d <= reach ? p : q && q.d <= reach ? { x: q.x, y: q.y, d: Math.hypot(q.x - x, q.y - y) } : null;
    if (corner && (!point || corner.d < point.d)) point = { ...corner, id: o.id };
  }
  const best = point || edge;
  return best ? { x: best.x, y: best.y, to: point ? "point" : "edge", id: best.id } : null;
}
