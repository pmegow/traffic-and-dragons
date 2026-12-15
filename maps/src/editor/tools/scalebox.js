// editor/tools/scalebox.js — THE BOX round what is selected, and the GRIPS on it that are pulled to scale it (TODO row
// 36). A corner scales it keeping its proportions; the middle of a side stretches it one way (offered when every
// thing selected is a shape of points: an icon or a label cannot be stretched). The side or corner opposite stays
// where it is — or, with Alt held as the grip is taken, the middle does. Used by the Select tool; no DOM.
// The box is each thing's FRAME (a type's `frame`: the box that scaling maps exactly — its outline, not its border
// or its handle), so the corner that is pulled stays under the pointer.
import { TYPES, rootsOf, descendantsOf } from "../../core/index.js";

export const PAD = 10;   // pixels the grips stand outside the box: clear of a shape's own corner points
const GRAB = 7, SMALLEST = 3;   // pixels: how near a grip counts as on it; the least a box may be scaled down to

// what is scaled together: the things selected (each once, a part with its whole) and everything that is part of them
const membersOf = app => rootsOf(app.store.doc, app.selection).flatMap(o => [o, ...descendantsOf(app.store.doc, o.id)]).filter(o => app.sheet.objects[o.id]);

// the box, in metres — or null when there is nothing to pull (nothing selected, or a single point)
export function frameOf(app) {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const o of membersOf(app)) { const f = TYPES[o.type].frame(o, app.env); box[0] = Math.min(box[0], f[0]); box[1] = Math.min(box[1], f[1]); box[2] = Math.max(box[2], f[2]); box[3] = Math.max(box[3], f[3]); }
  return box[2] > box[0] || box[3] > box[1] ? box : null;
}

// the grips: { hx, hy } — −1, 0 or 1 each way: which side or corner — with where each is on screen and its cursor
const CURSORS = { "-1,-1": "nwse-resize", "1,1": "nwse-resize", "1,-1": "nesw-resize", "-1,1": "nesw-resize", "0,-1": "ns-resize", "0,1": "ns-resize", "-1,0": "ew-resize", "1,0": "ew-resize" };
export function gripsOf(app) {
  const box = frameOf(app);
  if (!box) return [];
  const stretch = rootsOf(app.store.doc, app.selection).every(o => TYPES[o.type].stretch), p = app.toScreen(box[0], box[1]), q = app.toScreen(box[2], box[3]);
  const out = [];
  for (const hy of [-1, 0, 1]) for (const hx of [-1, 0, 1]) {
    if ((!hx && !hy) || ((!hx || !hy) && !stretch)) continue;
    if ((hx && box[2] === box[0]) || (hy && box[3] === box[1])) continue;   // a box with no width is not pulled wider
    out.push({ hx, hy, sx: hx < 0 ? p[0] - PAD : hx > 0 ? q[0] + PAD : (p[0] + q[0]) / 2, sy: hy < 0 ? p[1] - PAD : hy > 0 ? q[1] + PAD : (p[1] + q[1]) / 2, cursor: CURSORS[hx + "," + hy] });
  }
  return out;
}
export const gripAt = (app, ev) => gripsOf(app).find(g => Math.abs(g.sx - ev.sx) <= GRAB && Math.abs(g.sy - ev.sy) <= GRAB) || null;

// A PULL begun at a grip: what stays where it is, and the corner that follows the pointer.
export function pull(app, grip, ev) {
  const box = frameOf(app), side = (h, lo, hi) => h < 0 ? lo : h > 0 ? hi : (lo + hi) / 2;
  const corner = [side(grip.hx, box[0], box[2]), side(grip.hy, box[1], box[3])];
  const anchor = ev.alt ? [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2] : [side(-grip.hx, box[0], box[2]), side(-grip.hy, box[1], box[3])];
  return { grip, box, corner, anchor, from: [ev.x, ev.y], done: [1, 1] };
}
// how much the pull has scaled it by now, each way: [sx, sy] of what it was when the grip was taken
export function pulled(app, p, ev) {
  const to = [p.corner[0] + ev.x - p.from[0], p.corner[1] + ev.y - p.from[1]], dx = p.corner[0] - p.anchor[0], dy = p.corner[1] - p.anchor[1];
  const least = Math.min(1, SMALLEST / app.cam.ppm / Math.max(p.box[2] - p.box[0], p.box[3] - p.box[1]));
  const hold = k => Math.max(least, k);
  if (p.grip.hx && p.grip.hy) {   // a corner: the same both ways, as far as the pointer has gone along the box's diagonal
    const k = hold(((to[0] - p.anchor[0]) * dx + (to[1] - p.anchor[1]) * dy) / (dx * dx + dy * dy));
    return [k, k];
  }
  return [p.grip.hx ? hold((to[0] - p.anchor[0]) / dx) : 1, p.grip.hy ? hold((to[1] - p.anchor[1]) / dy) : 1];
}
// the operations that take it from what the pull has done to [sx, sy]: one for each thing selected (its parts go with it)
export function pullOps(app, p, [sx, sy]) {
  const ops = rootsOf(app.store.doc, app.selection).map(o => ({ op: "scale", id: o.id, sx: sx / p.done[0], sy: sy / p.done[1], x: p.anchor[0], y: p.anchor[1] }));
  return sx === p.done[0] && sy === p.done[1] ? [] : ops;
}

export function drawGrips(app, o) {
  const c = o.ctx;
  c.lineWidth = 1.2; c.strokeStyle = o.paper; c.fillStyle = o.mark;   // solid, edged in the paper's colour: told apart from a shape's own points (white, edged in ink)
  for (const g of gripsOf(app)) { c.fillRect(g.sx - 4, g.sy - 4, 8, 8); c.strokeRect(g.sx - 4, g.sy - 4, 8, 8); }
}
