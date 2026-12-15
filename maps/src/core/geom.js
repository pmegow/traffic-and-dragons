// core/geom.js — plane geometry and the deterministic hashes the fills are dealt from. No DOM, no state.

// THE BOX OF NOTHING: it meets no box and lies in none; taken into a box round other things it changes nothing. What
// has no place on the sheet is there: a group with no parts, a name label with no name to say.
export const NOWHERE = Object.freeze([Infinity, Infinity, -Infinity, -Infinity]);
export function bboxOf(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
  return [x0, y0, x1, y1];
}
// The part of the segment a → b (as shares of it, 0 to 1) that lies in the box, or null.
export function segmentInBox(a, b, box) {
  let u0 = 0, u1 = 1;
  for (const [p, q] of [[a[0] - b[0], a[0] - box[0]], [b[0] - a[0], box[2] - a[0]], [a[1] - b[1], a[1] - box[1]], [b[1] - a[1], box[3] - a[1]]]) {
    if (p === 0) { if (q < 0) return null; continue; }
    const r = q / p;
    if (p < 0) { if (r > u1) return null; if (r > u0) u0 = r; } else { if (r < u0) return null; if (r < u1) u1 = r; }
  }
  return [u0, u1];
}
export function boxesMeet(a, b) { return a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1]; }
export function boxHas(b, x, y, pad = 0) { return x >= b[0] - pad && x <= b[2] + pad && y >= b[1] - pad && y <= b[3] + pad; }

export function pointInPoly(pts, x, y) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
// the area a closed ring of points encloses
export function polyArea(pts) {
  let twice = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) twice += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1]);
  return Math.abs(twice) / 2;
}
// the middle of the ground a closed ring of points encloses (its centre of area)
export function polyCentre(pts) {
  let twice = 0, cx = 0, cy = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const k = pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1]; twice += k; cx += (pts[j][0] + pts[i][0]) * k; cy += (pts[j][1] + pts[i][1]) * k; }
  if (Math.abs(twice) < 1e-12) { const b = bboxOf(pts); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; }
  return [cx / (3 * twice), cy / (3 * twice)];
}
export function distToSegment(x, y, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = dx * dx + dy * dy;
  const t = d ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / d)) : 0;
  return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
}
export function distToPath(pts, x, y, closed) {
  let best = Infinity;
  for (let i = closed ? 0 : 1; i < pts.length; i++) best = Math.min(best, distToSegment(x, y, pts[(i + pts.length - 1) % pts.length], pts[i]));
  return best;
}

// A Catmull-Rom curve through the points, as a polyline. The control points stay ON the curve, so what the author
// clicked is where the shape goes. Dense input (a freehand stroke) gets fewer steps per edge.
export function smoothPath(pts, closed) {
  const n = pts.length;
  if (n < 3) return pts.map(p => [p[0], p[1]]);
  const steps = Math.max(2, Math.min(8, Math.round(160 / n))), out = [];
  const at = i => closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))];
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    for (let s = 0; s < steps; s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t;
      out.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
      ]);
    }
  }
  if (!closed) out.push([pts[n - 1][0], pts[n - 1][1]]);
  return out;
}

// Ramer-Douglas-Peucker: drop the points of a freehand stroke that lie within tol of the line through their neighbours.
export function simplify(pts, tol) {
  if (pts.length < 3) return pts.slice();
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(); let worst = 0, at = -1;
    for (let i = a + 1; i < b; i++) { const d = distToSegment(pts[i][0], pts[i][1], pts[a], pts[b]); if (d > worst) { worst = d; at = i; } }
    if (worst > tol) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  return pts.filter((p, i) => keep[i]);
}

// ── deterministic randomness: the same area at the same level always grows the same trees ──
export function hashStr(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export function hash4(a, b, c, d) {
  let h = (a ^ Math.imul(b | 0, 0x9E3779B1) ^ Math.imul(c | 0, 0x85EBCA6B) ^ Math.imul(d | 0, 0xC2B2AE35)) >>> 0;
  h ^= h >>> 16; h = Math.imul(h, 0x7FEB352D); h ^= h >>> 15; h = Math.imul(h, 0x846CA68B); h ^= h >>> 16;
  return h >>> 0;
}
export function rng(seed) {   // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// A path cut into RUNS of eight segments with a box each, so "how far is this point from the path, if within r" looks
// only at the runs near the point. Segment i goes from pts[i] to pts[i + 1] (round to pts[0] when closed).
export function pathRuns(pts, closed) {
  const segs = closed ? pts.length : pts.length - 1, runs = [];
  for (let a = 0; a < segs; a += 8) {
    const b = Math.min(segs, a + 8), some = [];
    for (let i = a; i <= b; i++) some.push(pts[i % pts.length]);
    runs.push({ a, b, box: bboxOf(some) });
  }
  return runs;
}
// The distance from (x, y) to the path, or Infinity when it is more than r.
export function distWithin(pts, runs, x, y, r) {
  let best = Infinity;
  for (const run of runs) {
    if (!boxHas(run.box, x, y, r)) continue;
    for (let i = run.a; i < run.b; i++) { const d = distToSegment(x, y, pts[i], pts[(i + 1) % pts.length]); if (d < best) best = d; }
  }
  return best <= r ? best : Infinity;
}

// TURNING about a point: → (x, y) => where it is after `deg` degrees clockwise on the sheet (y is down) about (ax, ay).
// A quarter turn is a quarter turn to the last digit: the cosine of 90° is 0, not 6e-17.
export function turnAbout(deg, ax, ay) {
  const whole = v => Math.round(v * 1e12) / 1e12, r = deg * Math.PI / 180, c = whole(Math.cos(r)), s = whole(Math.sin(r));
  return (x, y) => [ax + (x - ax) * c - (y - ay) * s, ay + (x - ax) * s + (y - ay) * c];
}
// degrees as a TURN is said: 0 up to (not) 360, to a millionth of a degree — 350° and 20° more is 10°, not 370°
export function wholeTurn(deg) { const t = Math.round((((deg % 360) + 360) % 360) * 1e6) / 1e6; return t === 360 ? 0 : t; }
