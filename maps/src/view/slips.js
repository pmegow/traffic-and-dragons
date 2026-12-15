// view/slips.js — the SLIP under a name: a plank nailed to the map, a plain slip of parchment, or a ribbon banner. Ported from TnD_Maps
// (70-scene SLIPS). Everything is in EMS (multiples of the letter height), the origin at the middle of the baseline,
// y down — so a slip is the same shape at every zoom and only has to be scaled.
//   slipOf(shape, width, seed) → { body: [polygon …], folds: [polygon …], nails: [[x, y, r] …] }
// `body` polygons are drawn in order (a banner's tails, then its band); each casts the shadow.
import { hashStr, rng } from "../core/geom.js";

const SLIP = { padX: 0.5, top: 0.92, bot: 0.34, tail: 0.75, tailDrop: 0.2, notch: 0.3, nail: 0.07, nailInset: 0.24, wobble: 0.045 };
// the shadow: `steps` copies of the body, the k-th moved k × `by` down and to the right, each this faint
export const SHADOW = { by: 0.085, steps: 4, alpha: 0.085 };

// hand-drawn edges: each edge sampled about once a letter height, every inner point nudged across the edge
function wobbly(poly, r) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1, n = Math.max(1, Math.round(len / 0.9));
    for (let k = 0; k < n; k++) { const t = k / n, j = k === 0 ? 0 : (r() * 2 - 1) * SLIP.wobble; out.push([a[0] + dx * t - dy / len * j, a[1] + dy * t + dx / len * j]); }
  }
  return out;
}

const SHAPES = {
  plank(w, r) {
    const L = -w / 2 - SLIP.padX, R = w / 2 + SLIP.padX, T = -SLIP.top, B = SLIP.bot, i = SLIP.nailInset;
    return { body: [wobbly([[L, T], [R, T], [R, B], [L, B]], r)], folds: [], nails: [[L + i, T + i], [R - i, T + i], [R - i, B - i], [L + i, B - i]].map(p => [p[0], p[1], SLIP.nail]) };
  },
  // a plain slip of parchment: the plank's sheet, not nailed down
  slip(w, r) { return { ...SHAPES.plank(w, r), nails: [] }; },
  // a ribbon: the band, two swallow-tailed ends hanging behind it a little lower, and the folds where it turns
  banner(w, r) {
    const L = -w / 2 - SLIP.padX, R = w / 2 + SLIP.padX, T = -SLIP.top, B = SLIP.bot, d = SLIP.tailDrop, tl = SLIP.tail, notch = SLIP.notch, mid = (T + B) / 2 + d;
    return {
      body: [
        wobbly([[L + d, T + d], [L - tl + d, T + d], [L - tl + notch + d, mid], [L - tl + d, B + d], [L + d, B + d]], r),
        wobbly([[R - d, T + d], [R + tl - d, T + d], [R + tl - notch - d, mid], [R + tl - d, B + d], [R - d, B + d]], r),
        wobbly([[L, T], [R, T], [R, B], [L, B]], r)
      ],
      folds: [[[L, B], [L + d, B + d], [L + d * 1.7, B]], [[R, B], [R - d, B + d], [R - d * 1.7, B]]],
      nails: []
    };
  }
};
// how far a shape reaches past the text on each side, in ems (for a hit box that needs no canvas)
export const slipReach = shape => SLIP.padX + (shape === "banner" ? SLIP.tail : 0);

const CACHE = new Map();   // the same name on the same slip is the same wobble, every frame
export function slipOf(shape, width, seed) {
  if (!SHAPES[shape]) throw new Error("unknown slip shape: " + shape + " (known: " + Object.keys(SHAPES).join(", ") + ")");
  const key = shape + "|" + width.toFixed(2) + "|" + seed;
  let s = CACHE.get(key);
  if (!s) { if (CACHE.size > 2000) CACHE.clear(); s = SHAPES[shape](width, rng(hashStr("slip:" + shape + ":" + seed))); CACHE.set(key, s); }
  return s;
}
