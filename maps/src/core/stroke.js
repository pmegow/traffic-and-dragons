// core/stroke.js — a STROKE: a style (BORDERS: every line style, and the ocean) laid along a path. A line is one; an
// area's border is one. A style is ink (a road), ink with a body (a river: water), stamps (a line of trees, a
// ridge of mountains: anything an area is flooded with), or a row (pillars: one icon laid evenly along it).
//   spec: { id, owner, order, path, style, width, sign?, side?, density?, spottiness?, spotScale?, seed?, overwrites? }
//   path: core/outline.js; width: metres; sign: metres — how wide its sign is at the zoom it was drawn at (strokeSign; round an area, ringSign); side: "out" — it lies outside the closed path it runs round (zoneOf)
import { LINES, BORDERS as STYLES, FILLS } from "./tables.js";
import { nearPath, grown, lengthsOf, outsetOf, besideOf } from "./outline.js";
import { drawCells } from "./cells.js";
import { roughOutline } from "./hatch.js";
import { octave } from "./shore.js";
import { boxesMeet, pointInPoly, segmentInBox, bboxOf, pathRuns } from "./geom.js";

// metres: the width the author set, or the style's own at the scale the line was drawn at
// — or, for a style that is the thing itself in plan (solid: a building's wall), its real width
export const strokeWidth = (style, scale, width) => width || LINES[style].real || LINES[style].width * scale;
// metres: how wide the SIGN of a line is at the zoom it was drawn at (LINES: sign) — its line of ink, an indication
// that is wider than the thing — or 0 for a style that is only ever as wide as it is
export const strokeSign = (style, scale) => LINES[style].sign ? LINES[style].width * scale : 0;
// A border ROUND AN AREA has no zoom it was drawn at. The sign of one (a wall round a town, 2.5 m thick) is sized by
// what it runs round: at the most this share of the area's size across — a town that is a dot has no ring of ink
// heavier than itself — and, as every sign, never more than its style's few pixels.
const RING = 1 / 40;
export const ringSign = (style, path) => STYLES[style].sign ? Math.hypot(path.bbox[2] - path.bbox[0], path.bbox[3] - path.bbox[1]) * RING : 0;

const THIN = 0.012;   // a stroke thinner than this share of a stamp is not on screen at the zoom that stamp is drawn at
const REACH = 0.4;    // how far a stamp's body reaches from its middle, as a share of its size

const BODY_PX = 6;    // a line with a body is drawn as that body from this width on screen; narrower, it is its line of ink

// WHERE a stroke is. Laid along a line it is as wide as it is, half to each side. Round an area (side: "out") it lies
// OUTSIDE the outline, from the outline as far out as it is wide: a border takes none of the area's own ground.
//   reach: how far from the path it goes
//   has(x, y, keep, open): is the point on it, and at least `keep` metres from its edges — on an `open` stroke
//                          only from the path itself: its far side has no edge to keep off
function zoneOf(s) {
  const path = s.path, half = s.width / 2;
  if (!s.side) return { reach: half, has: (x, y, keep = 0) => half > keep && nearPath(path, x, y, half - keep) };
  return { reach: s.width, has: (x, y, keep = 0, open) => !pointInPoly(path.pts, x, y) && nearPath(path, x, y, open ? s.width : s.width - keep) && !(keep > 0 && nearPath(path, x, y, keep)) };
}
// What of a stroke lies on a point: [{ kind, what, word, order }] of its style, or nothing.
export function strokeCovers(s, x, y) {
  const st = STYLES[s.style];
  return zoneOf(s).has(x, y) ? [{ kind: st.kind, what: s.style, word: st.word, order: st.under ? -Infinity : s.order }] : [];
}
// how far from its path a stroke IS, metres — its hachures too
const reachOf = s => { const t = STYLES[s.style].ticks; return Math.max(zoneOf(s).reach, t ? t.long * s.width / STYLES[s.style].width : 0); };
// how far from its path anything of it may be DRAWN: that, or half its sign — which is never drawn wider than it was
// at the zoom the line was drawn at. (What a thing's box is grown by: a sign must not be cut off at the view's edge.)
export const strokeReach = s => Math.max(reachOf(s), (s.sign || 0) / 2);

// The HACHURES of a stroke (a style with `ticks`: a cliff): short strokes square to the path, one every `every`
// metres along it, `long` metres, off its LEFT as it was drawn (side 1) or its right (-1). → [[from, to]], those
// that begin in `view` only.
export function ticksOf(path, every, long, side, view) {
  const pts = path.pts, segs = path.closed ? pts.length : pts.length - 1, out = [];
  let next = every / 2, done = 0;
  for (let i = 0; i < segs; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!len) continue;
    const ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len;
    for (; next <= done + len; next += every) {
      const t = next - done, x = a[0] + ux * t, y = a[1] + uy * t;
      if (x >= view[0] - long && x <= view[2] + long && y >= view[1] - long && y <= view[3] + long) out.push([[x, y], [x + uy * long * side, y - ux * long * side]]);
    }
    done += len;
  }
  return out;
}
// which way round a closed path was drawn: 1 when its OUTSIDE is to the left of every edge, -1 when to the right
export function wayOf(pts) {
  let twice = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) twice += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
  return twice >= 0 ? 1 : -1;
}
// is it painted beneath everything (BORDERS: under)
export const strokeUnder = s => !!STYLES[s.style].under;

// THE ROW of a style with one (LINES: pillars, loculi) along a path: where each icon stands and how it is turned.
// row: { every, ends }; m: how much larger than life the row is (the line's width over the style's `real`).
// → [{ x, y, turn }] — turn in radians, clockwise: the way the path runs there.
export function rowOf(path, row, m) {
  const pts = path.pts, lens = lengthsOf(path), total = lens.at(-1), out = [];
  if (!(total > 0)) return out;
  const count = Math.max(1, Math.round(total / (row.every * m))), stretch = total / count;
  const at = d => {   // the point d metres along the path, and the way the path runs there
    let lo = 0, hi = lens.length - 2;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (lens[mid] <= d) lo = mid; else hi = mid - 1; }
    const a = pts[lo], b = pts[(lo + 1) % pts.length], len = lens[lo + 1] - lens[lo] || 1, ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len, t = d - lens[lo];
    return { x: a[0] + ux * t, y: a[1] + uy * t, turn: Math.atan2(uy, ux) };
  };
  // one at each end and between — round a closed path the two ends are one place; or one in the middle of every stretch
  if (row.ends) for (let k = 0; k <= count - (path.closed ? 1 : 0); k++) out.push(at(Math.min(k * stretch, total)));
  else for (let k = 0; k < count; k++) out.push(at((k + 0.5) * stretch));
  return out;
}
// a row is its icons, each a stamp of its real size (times the row's scale): queued with the map's other stamps
function drawRow(s, st, g) {
  const icon = g.icons.get(st.row.icon), m = s.width / st.real, size = icon.trueSize * m, alpha = g.band(size * g.ppm, 2, 5, Infinity, Infinity), v = g.view;
  if (alpha <= 0.01) return;   // from so far that a pillar is a speck there is no row
  for (const p of rowOf(s.path, st.row, m)) if (p.x >= v[0] - size && p.x <= v[2] + size && p.y >= v[1] - size && p.y <= v[3] + size) g.stamp(icon.id, 0, p.x, p.y, size, { alpha, turn: p.turn });
}

// Outer carved wall shell drawn in the `carve` pass beneath `base`: crisp masonry side walls for corridors,
// organic rough-inked rock rims for cave tunnels and subterranean rivers/streams.
export function drawCarveStroke(s, g) {
  const st = STYLES[s.style];
  const carve = st.carve || (g.subterranean && st.body && FILLS[st.body] && FILLS[st.body].carve);
  if (!carve || s.side) return;
  if (!g.subterranean && !st.subterranean) return;
  const real = s.width * g.ppm;
  if (real < BODY_PX) return;
  const wallM = carve === "masonry" ? 0.22 : 0.20;
  const rimPx = Math.max(real + 2.6, (s.width + wallM * 2) * g.ppm);
  const isWater = !st.carve && st.body && FILLS[st.body] && FILLS[st.body].kind === "water";
  const pts = carve === "rock" ? roughOutline(s.path, isWater ? 1.35 : 1.05, isWater ? 0.18 : 0.13) : s.path.pts;
  g.path(pts, s.path.closed);
  // Match end-cap & corner join to `drawBody` so corridors never leave rounded corner spandrels and rivers never show dark end-cap blobs!
  const styleOpts = carve === "masonry" ? { join: "miter" } : isWater ? { join: "round" } : { round: true };
  g.paint({ stroke: "ink", width: rimPx, ...styleOpts });
}

// An underground wooden/stone bridge: opaque plank deck, transverse plank lines, bold parallel parapet rails, and corner posts.
function drawBridge(s, st, g, px) {
  const pts = s.path.pts, closed = s.path.closed, half = s.width / 2;
  // Deck fill
  g.path(pts, closed);
  g.paint({ stroke: "house", width: px, join: "miter" });
  // Transverse wooden planks every 0.38 m
  const plankStep = 0.38;
  const fine = g.band(plankStep * g.ppm, 1.8, 4.5, Infinity, Infinity);
  if (fine > 0.01) {
    const segs = [], countSegs = closed ? pts.length : pts.length - 1;
    let next = plankStep * 0.5, done = 0;
    for (let i = 0; i < countSegs; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!len) continue;
      const ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len, nx = -uy * half, ny = ux * half;
      for (; next <= done + len; next += plankStep) {
        const t = next - done, x = a[0] + ux * t, y = a[1] + uy * t;
        segs.push([[x - nx, y - ny], [x + nx, y + ny]]);
      }
      done += len;
    }
    if (segs.length) { g.segments(segs); g.paint({ stroke: "ink", width: Math.max(0.65, Math.min(1.15, 0.055 * g.ppm)), alpha: fine * 0.72 }); }
  }
  // Parallel parapet rails + corner timber posts along both sides
  const railW = Math.max(2.0, Math.min(3.8, 0.15 * g.ppm));
  const posts = [];
  for (const side of [half, -half]) {
    const rail = besideOf(s.path, side);
    if (rail.pts.length > 1) {
      g.path(rail.pts, false); g.paint({ stroke: "ink", width: railW, round: true });
      posts.push(rail.pts[0], rail.pts[rail.pts.length - 1]);
    }
  }
  if (posts.length && !closed) {
    const r = Math.max(1.6, Math.min(3.4, 0.14 * g.ppm));
    g.dots(posts.map(([x, y]) => ({ x, y, r })));
    g.paint({ fill: "ink" });
  }
}

// the ink of an ink style, the body of one that has a body, or the row of one that is a row; `g` is a painter
export function drawStroke(s, g) {
  const st = STYLES[s.style];
  if (st.fill || !(st.row || st.stroke || st.body || st.bridge)) return;   // stamps are the stamp pass's; a border of nothing has nothing (BORDERS: none)
  if (st.row) return drawRow(s, st, g);
  const real = s.width * g.ppm, across = s.side ? 2 : 1;   // a stroke round an area is drawn twice as wide and cut along the outline
  // A SIGN (LINES: sign): the line of ink of a thing that has a real width, where that width would be nothing on
  // screen — as heavy as it was at the zoom it was drawn at, closer never more than the style's few pixels, and
  // from where the thing itself is wider than that, the thing. So zooming in it only ever grows, into what it is.
  const px = st.sign && s.sign ? Math.max(real, Math.min(s.sign * g.ppm, st.sign)) : real;
  const draw = () => {
    if (st.bridge && real >= BODY_PX) return drawBridge(s, st, g, real);
    if (st.body && (real >= BODY_PX || !st.stroke)) return drawBody(s, st, g, real, real * across);
    // A line of ink is a SIGN for a road or a wall, at the weight of the scale it was drawn at: seen so close that it
    // would be a band tens of pixels wide it fades out (a kingdom's road is not a town's street).
    // A SOLID style is the thing itself in plan (a building's wall): there however close, square at its corners.
    const unit = px / st.width, alpha = g.band(px, 0.12, 0.4, st.solid ? Infinity : 14, st.solid ? Infinity : 40);   // unit: screen pixels per sheet unit
    if (alpha <= 0.01) return;
    g.path(s.path.pts, s.path.closed);
    g.paint({ stroke: st.stroke, width: Math.max(px, 0.5) * across, dash: st.dash && st.dash.map(d => d * unit), alpha, ...(st.solid ? { join: "miter" } : { round: true }) });
    if (st.ticks) {   // its hachures, finer than its line; round an area they fall away from it
      const m = s.width / st.width, ticks = ticksOf(s.path, st.ticks.every * m, st.ticks.long * m, s.side ? wayOf(s.path.pts) : 1, g.view);
      if (ticks.length) { g.segments(ticks); g.paint({ stroke: st.stroke, width: Math.max(px * 0.6, 0.5), alpha, round: true }); }
    }
  };
  if (s.side) g.outside(s.path.pts, draw); else draw();
}

// The stretches of `path` that lie within d metres of the path `other`, inside `box`: [[[x, y] …] …]. Each is a
// step longer at both ends than what is strictly within d, so what it is drawn over is covered to its edge.
export function meetingOf(path, other, d, box) {
  const pts = path.pts, segs = path.closed ? pts.length : pts.length - 1, runs = [], step = d / 2;
  let run = null;
  const stop = () => { if (run && run.length > 1) runs.push(run); run = null; };
  for (let i = 0; i < segs; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]), seen = len ? segmentInBox(a, b, box) : null;
    if (!seen) { stop(); continue; }
    const from = seen[0] * len, to = seen[1] * len, count = Math.max(1, Math.ceil((to - from) / step));
    if (seen[0] > 0) stop();   // the path left the box and came back: not one stretch
    let last = null;
    for (let k = 0; k <= count; k++) {
      const t = (from + (to - from) * k / count) / len, p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      if (nearPath(other, p[0], p[1], d)) { if (!run) run = last ? [last] : []; run.push(p); }
      else if (run) { run.push(p); stop(); }
      last = p;
    }
    if (seen[1] < 1) stop();   // else a stretch that reaches this piece's end goes on into the next
  }
  stop();
  return runs;
}

// the wash of an OPEN body thins out toward its far side: [share of its width, strength], drawn one over the other
const THINNING = [[1, 0.34], [0.86, 0.5], [0.72, 1]];

// A line seen close enough to have a width, drawn as the fill it is (a river: water) — the fill's wash as wide as the
// line, its edge along both sides, and its shore's ripples inside each bank, by the same rule a lake's are drawn by.
// It is all strokes of the one path: a line a little wider than the water, in the edge's ink, with the water over it
// leaves the two banks; a ripple is the same trick further in. So it needs no outline of the band worked out, and a
// river that doubles back on itself is still right. (A river that fades in would show its own layers through each
// other, so it does not fade: it is a line of ink below BODY_PX and water from there.)
// px: how wide it is on screen; wide: how wide it is stroked (twice that, round an area: the painter keeps the
// outside half). Round an area there are ripples off the outline too — the coast — and on an `open` body only those.
function drawBody(s, st, g, px, wide) {
  const f = FILLS[st.body], b = f.base;
  const isWater = !st.carve && f.kind === "water";
  const rockCarve = (st.carve === "rock" && (g.subterranean || st.subterranean)) || (g.subterranean && isWater && f.carve === "rock" && !s.side);
  const drawnPts = rockCarve ? roughOutline(s.path, isWater ? 1.35 : 1.05, isWater ? 0.18 : 0.13) : s.path.pts;
  const bodyStyle = st.carve === "masonry" ? { join: "miter" } : st.carve === "rock" ? { round: true } : {};
  const line = (colour, width, more) => { g.path(drawnPts, s.path.closed); g.paint({ stroke: colour, width, ...bodyStyle, ...more }); };
  if (b.stroke && !st.open && !st.carve && !rockCarve) line(b.stroke, wide + 2 * (b.width || 1), b.dash && { dash: b.dash });
  // THE JUNCTION: its edges have just been laid across every body drawn before it that it meets. Where that body is
  // one it joins (FILLS: joins), the other's ground is laid again over them — only the stretch of it that is under
  // this one — and then its own ground over that: the two open into each other.
  if (f.joins && !s.side) {
    const d = s.width / 2 + ((b.width || 1) + 1) / g.ppm, box = grown(s.path.bbox, d), seen = grown(g.view, d);
    const win = [Math.max(box[0], seen[0]), Math.max(box[1], seen[1]), Math.min(box[2], seen[2]), Math.min(box[3], seen[3])];
    for (const e of g.bodies) {
      if (e.joins !== f.joins || !boxesMeet(e.path.bbox, win)) continue;
      for (const run of meetingOf(e.path, s.path, d, win)) {
        g.path(run, false); g.paint({ stroke: e.fill, width: e.px });
        // and what lies ON that ground (a cobbled street's stones): laid again with it, or the junction is a bare patch
        if (e.cells) drawCells(e.cells, g, groundOf({ path: { pts: run, closed: false, bbox: bboxOf(run), runs: pathRuns(run, false) }, width: e.width }, g));
      }
    }
    const bodyPath = rockCarve ? { ...s.path, pts: drawnPts, runs: pathRuns(drawnPts, s.path.closed) } : s.path;
    g.bodies.push({ joins: f.joins, path: bodyPath, fill: b.fill, px: wide, width: s.width, cells: f.cells });
  }
  if (st.open) for (const [share, alpha] of THINNING) line(b.fill, wide * share, { alpha });
  else line(b.fill, wide);
  // Hand-inked water current flow lines inside subterranean rivers/streams so water reads unmistakably against bedrock
  if (rockCarve && isWater && px >= 12) {
    const flowPath = { ...s.path, pts: drawnPts };
    const flowAlpha = g.band(px, 12, 22, Infinity, Infinity);
    if (flowAlpha > 0.01) {
      const flowW = Math.max(0.65, Math.min(1.05, 0.055 * g.ppm));
      for (const frac of [-0.31, 0.31, -0.11, 0.11]) {
        const off = besideOf(flowPath, s.width * frac);
        if (off.pts.length < 2) continue;
        const inner = Math.abs(frac) < 0.2;
        const dashPx = octave((inner ? 3.4 : 5.2)) * g.ppm;
        g.path(off.pts, false);
        g.paint({ stroke: "ink", width: flowW, alpha: flowAlpha * (inner ? 0.24 : 0.38), dash: [dashPx * (inner ? 0.55 : 0.72), dashPx * (inner ? 0.45 : 0.28)], round: true });
      }
    }
  }
  if (f.cells) drawCells(f.cells, g, groundOf(rockCarve ? { ...s, path: { ...s.path, pts: drawnPts } } : s, g));   // its stones/flagstones/grit, on its ground
  const rule = f.shore, lapping = rule && rule.lap && g.time !== null && g.time !== undefined;
  if (!rule) return;
  const rings = [];   // a ripple is the edge of a stroke this wide
  rule.lines.forEach((r, k) => {
    const at = r.at + (lapping ? rule.lap.px * Math.sin((g.time / rule.lap.every - (rule.lines.length - 1 - k) * rule.lap.lag) * Math.PI * 2) : 0);
    const alpha = r.alpha * g.band(px / r.at, 5, 8, Infinity, Infinity);   // a river too narrow for a ripple has none
    if (!st.open) rings.push({ width: wide - 2 * at, r, alpha });   // inside its far bank (a line's two banks)
    if (s.side) rings.push({ width: 2 * at, r, alpha });            // off the outline it runs round
  });
  for (const ring of rings.sort((p, q) => q.width - p.width)) {   // the widest first: each is drawn over the last one's water
    if (ring.alpha <= 0.01 || ring.width <= rule.width * 2) continue;
    if (lapping) g.moving++;
    const every = octave(ring.r.every / g.ppm) * g.ppm;   // a whole number of octaves of metres, so the breaks hold still as the zoom changes
    line(rule.stroke, ring.width + rule.width, { alpha: ring.alpha, dash: [every * (1 - ring.r.gap), every * ring.r.gap] });
    line(b.fill, ring.width - rule.width);
  }
}

// The ground of a stroke as a SHAPE a pattern is laid on (core/cells.js): where it is, and how to keep what is
// drawn to it. Along a line that is the ring of the line pushed out to both its edges; round an area, what lies
// between the outline and the outline pushed out by the stroke's width.
function groundOf(s, g) {
  if (s.side) {
    const far = outsetOf(s.path, s.width).pts;
    return { box: grown(s.path.bbox, s.width), near: (x, y, r) => nearPath(s.path, x, y, s.width + r), clip: draw => g.outside(s.path.pts, () => g.inside(far, draw)) };
  }
  const half = s.width / 2, ring = [...besideOf(s.path, half).pts, ...besideOf(s.path, -half).pts.slice().reverse()];
  return { box: grown(s.path.bbox, half), near: (x, y, r) => nearPath(s.path, x, y, half + r), clip: draw => { if (ring.length > 2) g.inside(ring, draw); } };
}

// THE CELLS OF A STROKE (core/fill.js: a LATTICE): they run ALONG its path, in as many rows as fit across its width —
// one at least, so a ridge of mountains is an unbroken line of them at every zoom, also where a mountain symbol is
// wider than the ridge. (The ground's cells cut to the band would leave a thin stroke in scattered pieces.) A cell
// of level 0 is `step` metres of the path in one of `rows` rows; a level up it is twice as long and two rows
// deep, until there is one row: from there a level only halves along the path.
function cellsAlong(path, width, c0) {
  const pts = path.pts, lens = lengthsOf(path), total = lens.at(-1), deep = Math.max(0, Math.round(Math.log2(width / c0))), rows = Math.pow(2, deep);
  const step = rows > 1 ? c0 * c0 * rows / width : c0;   // rows is a power of two: the step makes up for it, a stamp has c0 × c0 of ground
  return {
    wide: k => k <= deep,
    real: (k, i) => i * step * Math.pow(2, k) < total,
    cells(k, win, each) {
      const long = step * Math.pow(2, k), across = Math.pow(2, Math.max(0, deep - k)), reach = width / 2 + step;
      let next = 0;   // a cell that lies over the end of one run and the start of the next is given once
      for (const run of path.runs) {
        if (!boxesMeet(grown(run.box, reach), win)) continue;
        const to = Math.ceil(lens[run.b] / long);
        for (let i = Math.max(next, Math.floor(lens[run.a] / long)); i < to; i++) for (let j = 0; j < across; j++) each(i, j);
        next = Math.max(next, to);
      }
      return true;
    },
    at(i, j, u, v) {
      const d = i * step;
      if (d >= total) return null;
      let lo = 0, hi = lens.length - 2;   // the piece of the path d metres along it
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (lens[mid] <= d) lo = mid; else hi = mid - 1; }
      const a = pts[lo], b = pts[(lo + 1) % pts.length], len = lens[lo + 1] - lens[lo] || 1, ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len;
      const off = ((j + 0.2 + 0.6 * u) / rows - 0.5) * width, t = d - lens[lo] + (v - 0.5) * 0.5 * step;   // across the stroke, and along it
      return [a[0] + ux * t - uy * off, a[1] + uy * t + ux * off];
    }
  };
}

// Where a stroke's stamps stand: the band of a stamp style; for a style with a body, the body's stamps (a river's
// waves, off its banks); null for plain ink. Round an area the stamps are laid along the outline pushed half the
// stroke's width outward, and only where that is on the stroke (a narrow bay's far shore is not).
export function strokeRegion(s) {
  const st = STYLES[s.style], zone = zoneOf(s), length = lengthsOf(s.path).at(-1);
  const common = { id: s.id, owner: s.owner, order: st.under ? -Infinity : s.order, bbox: grown(s.path.bbox, zone.reach), extent: Math.sqrt(length * s.width), seed: s.seed };
  if (st.body) {
    const rule = FILLS[st.body].stamps;
    return rule ? { ...common, kind: FILLS[st.body].kind, rule, has: (x, y, size) => zone.has(x, y, (rule.inset || 0) * size, st.open) } : null;
  }
  if (!st.fill) return null;
  const lattice = s.side
    ? c0 => { const cells = cellsAlong(outsetOf(s.path, s.width / 2), s.width, c0); return { ...cells, at: (i, j, u, v) => { const p = cells.at(i, j, u, v); return p && zone.has(p[0], p[1]) ? p : null; } }; }
    : c0 => cellsAlong(s.path, s.width, c0);
  return { ...common, kind: st.kind, rule: FILLS[st.fill].stamps, density: s.density, spottiness: s.spottiness, spotScale: s.spotScale, has: (x, y) => zone.has(x, y), lattice };
}

// what the stroke clears beneath it, or null when it clears nothing. A stamp is cleared when its BODY would cover the
// stroke — not only when its foot is on it — or a road through a wood would be hidden by the trees on its south side.
export function strokeMask(s) {
  const over = s.overwrites || STYLES[s.style].overwrites, reach = reachOf(s), shown = Math.max(s.width, s.sign || 0);   // it is on screen as its sign, where that is wider
  if (!over.length) return null;
  return {
    owner: s.owner, order: s.order, overwrites: over, bbox: grown(s.path.bbox, reach),
    test: (x, y, cx, cy, size) => shown >= size * THIN && nearPath(s.path, cx, cy, reach + size * REACH)
  };
}
