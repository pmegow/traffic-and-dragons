// core/stairs.js — A FLIGHT OF STAIRS (TODO rows 23, 69), as the old ink drew one: the treads across the walk way of
// the flight and an arrow up its middle. A fill that is a flight says so in its `treads` (core/tables.js: stairs).
//
// WHETHER THAT IS UP OR DOWN is the area's `goes` (core/tables.js: WAYS), drawn as a simple bold vertical arrow
// pointing up or down (replacing the old UP/DN text); not said, the flight arrow alone.
// WHICH WAY IT GOES: along its longest edge, from that edge's first corner to its second — or rotated 90° across the
// short way when `props.across` is true (e.g. wide entrance steps running the length of a chapel wall). Turning the
// polygon end for end (`flipped`) flips the walk direction 180° in either mode while keeping the treads in place.

import { WAYS } from "./tables.js";

// A crisp bold vertical arrow polygon centred at (cx, cy), height `h` in metres, pointing up (dir = -1) or down (dir = +1).
export function goesArrow(cx, cy, h, dir) {
  const half = h * 0.5, sw = h * 0.17, hw = h * 0.44, neck = cy + dir * (h * 0.04);
  const tip = cy + dir * half, tail = cy - dir * half;
  return [
    [cx, tip],
    [cx + hw, neck],
    [cx + sw, neck],
    [cx + sw, tail],
    [cx - sw, tail],
    [cx - sw, neck],
    [cx - hw, neck]
  ];
}

// The treads and the arrow of the flight whose corners are `pts`, in metres. rule: { step, head } — how deep a tread
// is, how long the arrow's head. across: when true, rotate the steps 90° so treads run parallel to the longest edge.
// → { treads: [[from, to]], shaft: [from, to], head: [barb, point, barb], mark, step, long, wide }
export function treadsOf(pts, rule, across = false) {
  let best = 0, u = [1, 0], mid = null;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    // of edges as long as each other, the upper one on the sheet (then the left one): WHERE it is, not which was drawn first
    const same = len > best * (1 - 1e-9) && len < best * (1 + 1e-9);
    if (len > 0 && (same ? m[1] < mid[1] || (m[1] === mid[1] && m[0] < mid[0]) : len > best)) { best = len; mid = m; u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]; }
  }
  if (across) u = [-u[1], u[0]];
  const along = p => p[0] * u[0] + p[1] * u[1], cross = p => p[1] * u[0] - p[0] * u[1];
  let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
  for (const p of pts) { a0 = Math.min(a0, along(p)); a1 = Math.max(a1, along(p)); b0 = Math.min(b0, cross(p)); b1 = Math.max(b1, cross(p)); }
  const at = (a, b) => [a * u[0] - b * u[1], a * u[1] + b * u[0]];   // the point `a` along the flight and `b` across it
  const long = a1 - a0, wide = b1 - b0, count = Math.max(1, Math.round(long / rule.step)), step = long / count, centre = (b0 + b1) / 2;
  const treads = [];
  for (let k = 1; k < count; k++) treads.push([at(a0 + k * step, b0), at(a0 + k * step, b1)]);
  const head = Math.min(rule.head, long * 0.35, wide * 0.6), tip = a1 - Math.min(rule.head * 0.5, long * 0.14), foot = a0 + Math.min(rule.head * 0.4, long * 0.14);
  // where the bold up/down arrow sits: beside the walk arrow on wide shallow flights (so they never collide),
  // or cleanly at the foot of the arrow on long narrow flights
  const shallow = long < wide * 0.65 && wide >= 2.2;
  const mark = rule.mark
    ? (shallow ? at(a0 + long * 0.5, centre + Math.min(wide * 0.22, Math.max(0.7, long * 0.55))) : at(a0 + long * 0.22, centre))
    : null;
  return { treads, mark, shallow, shaft: [at(foot, centre), at(tip, centre)], head: [at(tip - head, centre - head * 0.55), at(tip, centre), at(tip - head, centre + head * 0.55)], step, long, wide };
}

// Draw a flight's treads and arrow on a painter g, inside its outline `path` (a curved flight's treads stop at its
// curve). They are fine things: the treads go when they would be closer than a few pixels, the arrow a little later.
// goes: the way it goes (WAYS: up, down), drawn as a bold vertical arrow pointing up or down.
// across: when true, steps are rotated 90° so treads run along the longest edge.
export function drawTreads(pts, path, rule, g, alpha, goes, across = false) {
  const t = treadsOf(pts, rule, across), fine = alpha * g.band(t.step * g.ppm, 1.5, 3.5, Infinity, Infinity), bold = alpha * g.band(t.long * g.ppm, 10, 24, Infinity, Infinity);
  if (bold <= 0.01) return;
  g.inside(path.pts, () => {
    if (fine > 0.01 && t.treads.length) { g.segments(t.treads); g.paint({ stroke: rule.stroke, width: rule.width, alpha: fine }); }
    g.segments([t.shaft, [t.head[0], t.head[1]], [t.head[1], t.head[2]]]);
    g.paint({ stroke: rule.stroke, width: rule.width * 1.4, alpha: bold, round: true });
    if (goes && WAYS[goes] && t.mark) {
      const h = Math.min(rule.mark.tall * 1.45, t.long * 0.62, t.wide * 0.62);
      const px = h * g.ppm, said = alpha * g.band(px, 6, 10, Infinity, Infinity);
      if (said > 0.01) {
        g.path(goesArrow(t.mark[0], t.mark[1], h, WAYS[goes].dir), true);
        g.paint({ fill: rule.stroke, fillAlpha: said, stroke: "paper", width: 2.6, alpha: said, join: "round" });
      }
    }
  });
}
