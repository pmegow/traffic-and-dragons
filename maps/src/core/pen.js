// core/pen.js — FREEHAND INK (TODO row 17): a stroke of the pen. Nothing new is stored: a stroke is a LINE in one of
// the PENS (core/tables.js) — plain ink that clears nothing beneath it. What the hand drew — a point every few
// pixels — is thinned to the few points that say it, and the line is curved through them. No DOM.
import { LINES } from "./tables.js";
import { simplify } from "./geom.js";
import { must, isPoint, isNum } from "./errors.js";

// how far, in pixels at the zoom it is drawn at, the kept line may lie from the hand's
export const PEN = { tolerance: 1.5 };

// The line a stroke of the pen is. pts: where the hand went, [x, y] in metres, in order.
//   opts.scale: metres per pixel at the zoom it was drawn at (the line is as wide as its pen looks there)
//   opts.style: a line style (default "pen"); opts.tol: how far the kept line may lie from the hand's, metres
//               (default: PEN.tolerance pixels at that zoom)
// → the object, to `add`. A click, or a stroke that went nowhere, is refused.
export function inkObject(pts, opts = {}) {
  const style = opts.style || "pen";
  must(Array.isArray(pts) && pts.every(isPoint), "a stroke is a list of points [x, y]", { pts });
  must(Object.hasOwn(LINES, style), "unknown line style", { style, known: Object.keys(LINES) });
  must(isNum(opts.scale) && opts.scale > 0, "a stroke needs the scale it was drawn at (metres per pixel)", { scale: opts.scale });
  const tol = opts.tol === undefined ? PEN.tolerance * opts.scale : opts.tol;
  must(isNum(tol) && tol >= 0, "a stroke's tolerance is a number of metres, 0 or more", { tol });
  const hand = pts.filter((p, i) => !i || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]).map(p => [p[0], p[1]]);
  const kept = simplify(hand, tol);
  must(kept.length >= 2 && kept.some(p => p[0] !== kept[0][0] || p[1] !== kept[0][1]), "no stroke: press and drag to draw one", { points: pts.length });
  return { type: "line", geometry: { pts: kept }, scale: opts.scale, props: { style } };
}

// A line's geometry with its points the other way round: the same line, its hachures (a cliff's) on its other side.
export const flipped = geometry => ({ ...geometry, pts: geometry.pts.map(p => [p[0], p[1]]).reverse() });
