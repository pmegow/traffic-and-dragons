// core/hatch.js — DYSON LOGOS CROSSHATCHING & ORGANIC ROCK EDGES (TODO row 97):
// World-space deterministic hand-inked crosshatching hugging the outside of carved subterranean spaces, plus
// organic rock-edge perturbation for natural caverns, cave tunnels, and underground waterways.
// Everything is evaluated on a world-space lattice so panning and zooming never shimmer, overlapping rooms/tunnels
// share ONE unified hatch field with zero double-darkening, and output batches cleanly for both Canvas and SVG.
// No DOM.
import { hash4, boxesMeet, boxHas, pointInPoly, distToPath } from "./geom.js";
import { nearPath, grown } from "./outline.js";

const CELL = 0.78;       // metres per crosshatch cluster cell (tight Dyson Logos cadence even close in)
const MIN_REACH = 0.95;  // tightest outer halo distance (metres)
const MAX_REACH = 1.95;  // widest undulating outer halo distance (metres)
const PEBBLE_PAD = 0.68; // scattered rock specks reach a touch past the crosshatch fringe
const SALT = 0xD7504;

const u01 = (a, b, salt) => hash4(SALT, salt, a, b) / 4294967296;

// Organic rock-edge perturbation of a polyline or closed ring, cached per outline object.
// Subdivides segments longer than `step` metres and displaces each vertex deterministically from its world spot.
const ROUGH_CACHE = new WeakMap();
export function roughOutline(path, step = 1.1, amp = 0.14) {
  let cached = ROUGH_CACHE.get(path);
  if (cached && cached.step === step && cached.amp === amp) return cached.pts;
  const src = path.pts, closed = !!path.closed, out = [];
  if (src.length < 2) return src;
  const segs = closed ? src.length : src.length - 1;
  for (let i = 0; i < segs; i++) {
    const a = src[i], b = src[(i + 1) % src.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.round(len / step));
    const ux = len ? (b[0] - a[0]) / len : 1, uy = len ? (b[1] - a[1]) / len : 0;
    const nx = -uy, ny = ux;
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
      // Keep open line endpoints anchored so touching lines meet cleanly
      if (!closed && i === 0 && k === 0) { out.push([x, y]); continue; }
      const qx = Math.round(x * 8), qy = Math.round(y * 8);
      const off = (u01(qx, qy, 17) - 0.5) * 2 * amp;
      const tang = (u01(qx, qy, 29) - 0.5) * amp * 0.6;
      out.push([x + nx * off + ux * tang, y + ny * off + uy * tang]);
    }
  }
  if (!closed) out.push(src[src.length - 1]);
  ROUGH_CACHE.set(path, { step, amp, pts: out });
  return out;
}

// Is (x, y) inside a carved shape's interior (with optional inset margin `pad`)?
function inShape(s, x, y, pad = 0) {
  if (!boxHas(pad ? grown(s.bbox, pad) : s.bbox, x, y)) return false;
  if (s.closed) return pointInPoly(s.pts, x, y) || (pad > 0 && distToPath(s.pts, x, y, true) <= pad);
  return nearPath(s.path, x, y, s.width / 2 + pad);
}

// Outside distance from (x, y) to carved shape `s` (0 if inside, else metres outside its carved rim).
function distOutside(s, x, y, limit) {
  if (!boxHas(grown(s.bbox, limit), x, y)) return Infinity;
  if (s.closed) {
    if (pointInPoly(s.pts, x, y)) return 0;
    return distToPath(s.pts, x, y, true);
  }
  const d = distToPath(s.path.pts, x, y, s.path.closed) - s.width / 2;
  return d <= 0 ? 0 : d;
}

// Smoothly varying halo reach at world cell (ci, cj) so the outer crosshatch silhouette undulates naturally.
function haloReach(ci, cj) {
  const gx = Math.floor(ci / 2), gy = Math.floor(cj / 2);
  const fx = (ci - gx * 2) * 0.5, fy = (cj - gy * 2) * 0.5;
  const n00 = u01(gx, gy, 3), n10 = u01(gx + 1, gy, 3), n01 = u01(gx, gy + 1, 3), n11 = u01(gx + 1, gy + 1, 3);
  const smooth = (n00 * (1 - fx) + n10 * fx) * (1 - fy) + (n01 * (1 - fx) + n11 * fx) * fy;
  const fine = u01(ci, cj, 5);
  return MIN_REACH + (MAX_REACH - MIN_REACH) * (0.65 * smooth + 0.35 * fine);
}

// Compute the deterministic Dyson crosshatching strokes and outer rock pebbles for `shapes` within `view`.
// Each shape: { closed: true, pts, bbox } or { closed: false, path, width, bbox }.
// → { strokes: [[[x0, y0], [x1, y1]] …], pebbles: [{ x, y, r } …] } (all coordinates in metres).
export function hatchOf(shapes, view) {
  const strokes = [], outer = [], pebbles = [];
  if (!shapes || !shapes.length) return { strokes, outer, pebbles };
  const reachMax = MAX_REACH + PEBBLE_PAD;
  const active = shapes.filter(s => boxesMeet(grown(s.bbox, reachMax), view));
  if (!active.length) return { strokes, outer, pebbles };

  // Bounding union of active halo boxes clipped to view
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of active) {
    x0 = Math.min(x0, s.bbox[0] - reachMax); y0 = Math.min(y0, s.bbox[1] - reachMax);
    x1 = Math.max(x1, s.bbox[2] + reachMax); y1 = Math.max(y1, s.bbox[3] + reachMax);
  }
  x0 = Math.max(x0, view[0] - CELL); y0 = Math.max(y0, view[1] - CELL);
  x1 = Math.min(x1, view[2] + CELL); y1 = Math.min(y1, view[3] + CELL);
  if (x1 < x0 || y1 < y0) return { strokes, outer, pebbles };

  const i0 = Math.floor(x0 / CELL), i1 = Math.floor(x1 / CELL);
  const j0 = Math.floor(y0 / CELL), j1 = Math.floor(y1 / CELL);
  // Safety guard at extreme macro zoom (drawHatch already fades out before this)
  if ((i1 - i0 + 1) * (j1 - j0 + 1) > 40000) return { strokes, outer, pebbles };

  const insideAny = (x, y) => {
    for (let k = 0; k < active.length; k++) if (inShape(active[k], x, y, 0.03)) return true;
    return false;
  };
  const nearestDist = (x, y, limit) => {
    let best = Infinity;
    for (let k = 0; k < active.length; k++) {
      const d = distOutside(active[k], x, y, limit);
      if (d === 0) return 0;
      if (d < best) best = d;
    }
    return best;
  };
  // Trim an endpoint that poked inside a carved floor back right onto the outer wall rim (4 binary steps)
  const clipTip = (mx, my, tx, ty) => {
    let lo = 0, hi = 1;
    for (let s = 0; s < 4; s++) {
      const mid = (lo + hi) * 0.5;
      if (insideAny(mx + (tx - mx) * mid, my + (ty - my) * mid)) hi = mid; else lo = mid;
    }
    return [mx + (tx - mx) * lo, my + (ty - my) * lo];
  };

  for (let cj = j0; cj <= j1; cj++) {
    for (let ci = i0; ci <= i1; ci++) {
      const cx = (ci + 0.5 + (u01(ci, cj, 11) - 0.5) * 0.34) * CELL;
      const cy = (cj + 0.5 + (u01(ci, cj, 12) - 0.5) * 0.34) * CELL;
      const reach = haloReach(ci, cj);
      const d = nearestDist(cx, cy, reach + PEBBLE_PAD);
      if (d > reach + PEBBLE_PAD) continue;

      // Crosshatch cluster of 4-5 parallel hand-inked strokes, alternating ~90° with organic angle drift.
      // Even when a cell center sits just inside a wall, evaluate individual strokes so hatching hugs walls with zero gutter!
      if (d <= reach) {
        const parity = ((ci + cj) & 1) === 0 ? 0 : Math.PI / 2;
        const baseAng = 0.42 + parity + (u01(ci, cj, 13) - 0.5) * 0.52;
        const ux = Math.cos(baseAng), uy = Math.sin(baseAng);
        const vx = -uy, vy = ux;
        const fade = 1 - Math.max(0, (d - reach * 0.45) / (reach * 0.55));
        const count = fade > 0.38 ? 5 : 4;
        const gap = 0.165;
        const bucket = d <= reach * 0.58 ? strokes : outer;
        for (let k = 0; k < count; k++) {
          const offset = (k - (count - 1) / 2) * gap + (u01(ci * 7 + k, cj, 19) - 0.5) * 0.03;
          const halfLen = (0.30 + u01(ci, cj * 7 + k, 23) * 0.13) * (0.58 + 0.42 * fade);
          const tilt = (u01(ci + k * 3, cj - k, 27) - 0.5) * 0.09;
          const sx = ux - vy * tilt, sy = uy + vx * tilt;
          const mx = cx + vx * offset, my = cy + vy * offset;
          if (insideAny(mx, my)) continue;
          let a = [mx - sx * halfLen, my - sy * halfLen];
          let b = [mx + sx * halfLen, my + sy * halfLen];
          if (insideAny(a[0], a[1])) a = clipTip(mx, my, a[0], a[1]);
          if (insideAny(b[0], b[1])) b = clipTip(mx, my, b[0], b[1]);
          if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.12) continue;
          bucket.push([a, b]);
        }
      }

      // Sparse outer rock stipple dots hugging the crosshatch fringe
      if (d > 0.25 && d <= reach + PEBBLE_PAD && u01(ci, cj, 31) > 0.52) {
        const px = cx + (u01(ci, cj, 33) - 0.5) * CELL * 0.85;
        const py = cy + (u01(ci, cj, 37) - 0.5) * CELL * 0.85;
        if (!insideAny(px, py)) {
          pebbles.push({ x: px, y: py, r: 0.055 + u01(ci, cj, 41) * 0.065 });
        }
      }
    }
  }
  return { strokes, outer, pebbles };
}

// Paint the Dyson crosshatch halo for all visible carved shapes on painter `g`.
export function drawHatch(shapes, g) {
  if (!shapes || !shapes.length) return;
  const alpha = g.band(CELL * g.ppm, 2.0, 5.5, Infinity, Infinity);
  if (alpha <= 0.01) return;
  const { strokes, outer, pebbles } = hatchOf(shapes, g.view);
  const wInner = Math.max(0.65, Math.min(1.25, 0.072 * g.ppm));
  const wOuter = Math.max(0.55, Math.min(1.05, 0.062 * g.ppm));
  if (strokes.length) {
    g.segments(strokes);
    g.paint({ stroke: "ink", width: wInner, alpha: alpha * 0.72, round: true });
  }
  if (outer.length) {
    g.segments(outer);
    g.paint({ stroke: "soft", width: wOuter, alpha: alpha * 0.78, round: true });
  }
  if (pebbles.length) {
    const dots = pebbles.map(p => ({ x: p.x, y: p.y, r: Math.max(0.6, Math.min(1.75, p.r * g.ppm)) }));
    g.dots(dots);
    g.paint({ fill: "soft", fillAlpha: alpha * 0.65 });
  }
}
