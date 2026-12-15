// core/outline.js — the drawn PATH of a shape's points: the smooth curve through them, or the points themselves when
// the geometry says `straight`. ONE path serves the drawing, the hit test, the fill and the border, so a tree is never
// planted outside the line the author sees. Cached on the geometry object, which is never mutated (an operation
// replaces it). A path is { pts, closed, bbox, runs }.
import { bboxOf, smoothPath, pathRuns, distWithin, distToSegment } from "./geom.js";

const PATHS = new WeakMap();   // geometry → { open, closed }
function pathOf(geometry, closed) {
  let c = PATHS.get(geometry);
  if (!c) PATHS.set(geometry, c = {});
  const key = closed ? "closed" : "open";
  if (!c[key]) {
    const pts = geometry.straight ? geometry.pts.map(p => [p[0], p[1]]) : smoothPath(geometry.pts, closed);
    c[key] = { pts, closed, bbox: bboxOf(pts), runs: pathRuns(pts, closed) };
  }
  return c[key];
}
export const outlineOf = geometry => pathOf(geometry, true);    // a polygon's outline
export const curveOf = geometry => pathOf(geometry, false);     // a line

// is (x, y) within r of the path
export const nearPath = (path, x, y, r) => distWithin(path.pts, path.runs, x, y, r) <= r;
// how far along the path each of its points is: lens[i] metres to pts[i] (one more entry than segments)
export function lengthsOf(path) {
  if (!path.lens) {
    const pts = path.pts, segs = path.closed ? pts.length : pts.length - 1, lens = [0];
    for (let i = 0; i < segs; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; lens.push(lens[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    path.lens = lens;
  }
  return path.lens;
}
// the point d metres along the path (its end, when the path is shorter)
export function alongPath(path, d) {
  const pts = path.pts, lens = lengthsOf(path);
  let lo = 0, hi = lens.length - 2;   // the piece of the path d metres along it
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (lens[mid] <= d) lo = mid; else hi = mid - 1; }
  const a = pts[lo], b = pts[(lo + 1) % pts.length], len = lens[lo + 1] - lens[lo], t = len ? Math.min(1, Math.max(0, (d - lens[lo]) / len)) : 0;
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}
export const grown = (b, r) => [b[0] - r, b[1] - r, b[2] + r, b[3] + r];

// The EDGE of the shape nearest (x, y): { i, d } — a point added there becomes point i; d is how far the path is.
// The curve is searched, not the chords between the points, so the edge is the one the author sees under the cursor.
export function edgeNear(geometry, closed, x, y) {
  const path = pathOf(geometry, closed), pts = path.pts, segs = closed ? pts.length : pts.length - 1;
  const edges = closed ? geometry.pts.length : geometry.pts.length - 1, per = segs / edges;   // path segments per edge
  let best = Infinity, at = 0;
  for (let j = 0; j < segs; j++) { const d = distToSegment(x, y, pts[j], pts[(j + 1) % pts.length]); if (d < best) { best = d; at = j; } }
  return { i: Math.floor(at / per) + 1, d: best };
}

// A closed path pushed OUTWARD by d metres: the line a border's stamps are laid along, half the border's width out.
// A corner that sticks out is taken round in an arc (every point d from the corner); one that goes in is met where
// the two pushed edges cross (no further than three d, where the corner is a needle). Where a bay is narrower than
// 2d the pushed line crosses itself and the land beyond: whoever lays things along it asks where each one lands.
const OUTSETS = new WeakMap();   // path → Map of d → path
const ARC = Math.PI / 9;         // a corner is rounded in pieces of at most this turn
export function outsetOf(path, d) {
  let c = OUTSETS.get(path);
  if (!c) OUTSETS.set(path, c = new Map());
  if (!c.has(d)) c.set(d, outset(path.pts, d));
  return c.get(d);
}
function outset(ring, d) {
  const pts = ring.filter((p, i) => { const q = ring[(i + ring.length - 1) % ring.length]; return p[0] !== q[0] || p[1] !== q[1]; }), n = pts.length;
  let twice = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) twice += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
  const out = pushed(pts, true, twice >= 0 ? 1 : -1, d);   // which way round the ring was drawn says which side of an edge is outside
  return { pts: out, closed: true, bbox: bboxOf(out), runs: pathRuns(out, true) };
}
// The points of a path (no two alike in a row) pushed d metres to ONE side: way 1 — the left of the way it runs — or
// -1, its right. An open path's two ends are pushed square to its first and last edge.
function pushed(pts, closed, way, d) {
  const n = pts.length, out = [];
  const normal = i => { const a = pts[i], b = pts[(i + 1) % n], len = Math.hypot(b[0] - a[0], b[1] - a[1]); return [way * (b[1] - a[1]) / len, -way * (b[0] - a[0]) / len]; };
  for (let i = 0; i < n; i++) {
    const v = pts[i];
    if (!closed && (i === 0 || i === n - 1)) { const e = normal(i ? n - 2 : 0); out.push([v[0] + d * e[0], v[1] + d * e[1]]); continue; }
    const a = normal((i + n - 1) % n), b = normal(i);
    const turn = Math.atan2((a[0] * b[1] - a[1] * b[0]) * way, a[0] * b[0] + a[1] * b[1]);   // above 0: the corner sticks out
    if (turn > ARC) {
      const steps = Math.ceil(turn / ARC);
      for (let k = 0; k <= steps; k++) { const t = k / steps * turn * way, cos = Math.cos(t), sin = Math.sin(t); out.push([v[0] + d * (a[0] * cos - a[1] * sin), v[1] + d * (a[0] * sin + a[1] * cos)]); }
    } else {
      const mx = a[0] + b[0], my = a[1] + b[1], len = Math.hypot(mx, my) || 1, far = d / Math.max(1 / 3, (mx * a[0] + my * a[1]) / len);
      out.push([v[0] + mx / len * far, v[1] + my / len * far]);
    }
  }
  return out;
}

// An OPEN path pushed d metres to its LEFT (the left of the way it runs; d below zero: to its right): the line a
// border of a line is laid along, on each of its sides. On the inside of a bend tighter than d the pushed line crosses
// itself and runs back over the path: whatever of it is nearer the path than it was pushed is left out, so there is
// no line where there is no room for one (it may have no points at all).
const BESIDES = new WeakMap();   // path → Map of d → path
const ROOM = 0.98;               // a point this share of d from the path is as far as it was pushed (a sum of roundings is not)
export function besideOf(path, d) {
  let c = BESIDES.get(path);
  if (!c) BESIDES.set(path, c = new Map());
  if (!c.has(d)) {
    const line = path.pts.filter((p, i) => !i || p[0] !== path.pts[i - 1][0] || p[1] !== path.pts[i - 1][1]), far = Math.abs(d);
    const pts = line.length < 2 ? [] : pushed(line, false, d >= 0 ? 1 : -1, far).filter(p => !nearPath(path, p[0], p[1], far * ROOM));
    c.set(d, { pts, closed: false, bbox: bboxOf(pts), runs: pathRuns(pts, false) });
  }
  return c.get(d);
}
