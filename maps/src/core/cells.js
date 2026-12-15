// core/cells.js — A GROUND OF CELLS: stones set edge to edge (cobbles), drawn as a VORONOI pattern. (The owner,
// 2026-12-08, of cobbles laid as stamps: "aren't looking great. Let's try a voronoi pattern. Make the cells roughly
// the size of the stamps you're using now.")
// The sheet is cut into squares; each has one SEED, somewhere in it; a seed's cell is all the ground nearer to it than
// to any other seed. Nothing is stored: a seed is worked out from where its square is, so a place has the same stones
// every time, on every map — and two cobbled roads that meet, or a road and a square, share one pattern across the join.
// A stone is ONE size on the map, at every zoom (the owner: "let's lock the size of the cells, then when the line
// would go solid, just let the line be solid"): seen from so far that the stones would run together, they are not
// drawn, and the ground is its own solid colour.
//   rule (FILLS: cells): { size, jitter, shrink, gap?, tones, show: [from, full] }
//     size:    a cell is this many metres across, about
//     jitter:  how far a seed may be from the middle of its square, as a share of the square (1: anywhere in it)
//     shrink:  a stone is its cell drawn in toward its seed to this share: what is left between two is the joint
//     gap:     the colour of the joints — GROUT, one solid colour under all the stones. Not said: there is none,
//              and the ground the stones lie on shows between them
//     tones:   the colours a stone may be; each stone is one of them, by a number of its own
//     show:    the stones come up as a cell grows from the first of these to the second, in pixels on screen;
//              smaller than the first, the ground is solid
import { hash4, boxesMeet } from "./geom.js";
import { keptShape } from "./shape.js";

const SALT = 0x57a9e;
const RINGS = 2;   // how many squares away a seed may be and still bound a cell (enough while jitter is 1 or less)

const unit = (salt, i, j) => hash4(SALT, salt, i, j) / 4294967296;
const seedOf = (rule, i, j) => [(i + 0.5 + (unit(1, i, j) - 0.5) * rule.jitter) * rule.size, (j + 0.5 + (unit(2, i, j) - 0.5) * rule.jitter) * rule.size];

// what of a convex polygon is on the seed's side of the line through (mx, my) square to (nx, ny)
function cut(poly, mx, my, nx, ny) {
  const out = [];
  for (let a = 0; a < poly.length; a++) {
    const p = poly[a], q = poly[(a + 1) % poly.length], dp = (p[0] - mx) * nx + (p[1] - my) * ny, dq = (q[0] - mx) * nx + (q[1] - my) * ny;
    if (dp <= 0) out.push(p);
    if ((dp < 0 && dq > 0) || (dp > 0 && dq < 0)) { const t = dp / (dp - dq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  }
  return out;
}

// the cells of the seeds of the squares i0…i1 by j0…j1
function cellsOf(rule, i0, i1, j0, j1, near) {
  const size = rule.size, out = [], reach = RINGS * size;
  // every seed that is asked for is asked for by its 24 neighbours too: worked out once
  const wide = i1 - i0 + 1 + 2 * RINGS, seeds = new Array(wide * (j1 - j0 + 1 + 2 * RINGS));
  const seed = (i, j) => { const at = (j - j0 + RINGS) * wide + (i - i0 + RINGS); return seeds[at] || (seeds[at] = seedOf(rule, i, j)); };
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const s = seed(i, j);
    if (near && !near(s[0], s[1], reach)) continue;
    let pts = [[s[0] - reach, s[1] - reach], [s[0] + reach, s[1] - reach], [s[0] + reach, s[1] + reach], [s[0] - reach, s[1] + reach]];
    for (let dj = -RINGS; dj <= RINGS; dj++) for (let di = -RINGS; di <= RINGS; di++) {
      if (!di && !dj) continue;
      const n = seed(i + di, j + dj);
      pts = cut(pts, (s[0] + n[0]) / 2, (s[1] + n[1]) / 2, n[0] - s[0], n[1] - s[1]);
    }
    if (pts.length > 2) out.push({ seed: s, pts, tone: unit(3, i, j) });
  }
  return out;
}

// THE CELLS that may reach into `box`: [{ seed: [x, y], pts: [[x, y] …], tone }] — pts a convex polygon, in metres;
// tone: a number from 0 to 1 that is the cell's own, to tell it from its neighbours by (its colour).
// near(x, y, r): is the ground the pattern is for within r of the point — cells far from it are not worked out.
// There is no zoom in it: the cells are where they are.
export function cellsIn(rule, box, near) {
  const size = rule.size;
  return cellsOf(rule, Math.floor(box[0] / size) - 1, Math.floor(box[2] / size) + 1, Math.floor(box[1] / size) - 1, Math.floor(box[3] / size) + 1, near);
}

// THE STONES, KEPT (TODO row 24). The ground is cut into TILES of `side` squares by `side`, and a tile's stones are
// worked out ONCE: its cells, each drawn in toward its seed (`shrink`), sorted by tone, each tone one kept shape
// (core/shape.js) a painter makes one path of and keeps. A place has the same stones on every map, so a tile is good
// for ever — and is let go when `most` others have been looked at since (about 150 bytes a stone: 40 MB at the most).
// Why a tile at a time, and why kept: shape.js says what one great path cost.
export const TILES = { side: 16, most: 1024 };
const KEPT = new WeakMap();   // a rule → Map("i:j" → tile), the one looked at longest ago first
let turn = 0;                 // which asking this is: a tile of this one is never let go for another of it

// The tiles of stones that may reach into `box`: [{ stones: [a kept shape for each of the rule's tones, or null] }].
// near: as cellsIn's — but a tile is whole or not there: it is asked for when the ground is near any of it.
export function tilesIn(rule, box, near) {
  const size = rule.size, span = TILES.side * size, far = span * Math.SQRT1_2 + RINGS * size, out = [];
  let kept = KEPT.get(rule);
  if (!kept) KEPT.set(rule, kept = new Map());
  turn++;
  const tile = v => Math.floor(v / TILES.side);
  for (let tj = tile(Math.floor(box[1] / size) - 1); tj <= tile(Math.floor(box[3] / size) + 1); tj++) for (let ti = tile(Math.floor(box[0] / size) - 1); ti <= tile(Math.floor(box[2] / size) + 1); ti++) {
    if (near && !near((ti + 0.5) * span, (tj + 0.5) * span, far)) continue;
    const key = ti + ":" + tj;
    let t = kept.get(key);
    if (t) kept.delete(key);
    else {
      const lists = rule.tones.map(() => []), at = [ti * span, tj * span];
      for (const c of cellsOf(rule, ti * TILES.side, (ti + 1) * TILES.side - 1, tj * TILES.side, (tj + 1) * TILES.side - 1)) {
        lists[Math.floor(c.tone * lists.length)].push(c.pts.map(p => [c.seed[0] + (p[0] - c.seed[0]) * rule.shrink, c.seed[1] + (p[1] - c.seed[1]) * rule.shrink]));
      }
      t = { stones: lists.map(list => list.length ? keptShape(at, list) : null), turn: 0 };
    }
    t.turn = turn; kept.set(key, t);   // the last looked at is the last to go
    out.push(t);
  }
  for (const [key, t] of kept) { if (kept.size <= TILES.most || t.turn === turn) break; kept.delete(key); }
  return out;
}

// Draw the pattern on a ground. shape: { box, near(x, y, r), clip(draw) } — the ground's box; whether it is within r
// of a point; and clip: run draw() so that only what falls on the ground is kept. strength: how strongly the ground
// itself is drawn, 0 to 1.
function drawGrid(rule, g, shape, alpha, box) {
  const s = rule.size, i0 = Math.floor(box[0] / s), i1 = Math.floor(box[2] / s), j0 = Math.floor(box[1] / s), j1 = Math.floor(box[3] / s);
  if ((i1 - i0 + 1) * (j1 - j0 + 1) > 12000) return;
  const tones = rule.tones || [], lists = tones.map(() => []), segs = [];
  const jw = (rule.jitter || 0) * s;
  const corner = (i, j) => [i * s + (unit(11, i, j) - 0.5) * jw, j * s + (unit(12, i, j) - 0.5) * jw];
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    if (shape.near && !shape.near((i + 0.5) * s, (j + 0.5) * s, s)) continue;
    const p00 = corner(i, j), p10 = corner(i + 1, j), p11 = corner(i + 1, j + 1), p01 = corner(i, j + 1);
    if (tones.length) {
      const t = unit(13, i, j);
      if (t < 0.34) lists[Math.floor((t / 0.34) * tones.length) % tones.length].push([p00, p10, p11, p01]);
    }
    segs.push([p00, p10], [p00, p01]);
  }
  if (!segs.length) return;
  shape.clip(() => {
    const toneAlpha = alpha * (rule.toneAlpha === undefined ? 0.18 : rule.toneAlpha);
    for (let n = 0; n < lists.length; n++) if (lists[n].length) g.kept(keptShape([box[0], box[1]], lists[n]), { fill: tones[n], fillAlpha: toneAlpha });
    g.segments(segs);
    g.paint({ stroke: rule.stroke || "faint", width: rule.width || 0.7, alpha: alpha * (rule.strokeAlpha === undefined ? 0.42 : rule.strokeAlpha) });
  });
}

function drawGrit(rule, g, shape, alpha, box) {
  const s = rule.size, i0 = Math.floor(box[0] / s), i1 = Math.floor(box[2] / s), j0 = Math.floor(box[1] / s), j1 = Math.floor(box[3] / s);
  if ((i1 - i0 + 1) * (j1 - j0 + 1) > 10000) return;
  const dots = [], cracks = [];
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const cx = (i + 0.5) * s, cy = (j + 0.5) * s;
    if (shape.near && !shape.near(cx, cy, s)) continue;
    if (unit(21, i, j) > 0.42) {
      const px = (i + 0.15 + unit(22, i, j) * 0.7) * s, py = (j + 0.15 + unit(23, i, j) * 0.7) * s;
      dots.push({ x: px, y: py, r: Math.max(0.65, Math.min(1.6, (0.045 + unit(24, i, j) * 0.05) * g.ppm)) });
    }
    if (unit(25, i, j) > 0.76) {
      const px = (i + 0.2 + unit(26, i, j) * 0.6) * s, py = (j + 0.2 + unit(27, i, j) * 0.6) * s;
      const a = unit(28, i, j) * Math.PI, len = (0.12 + unit(29, i, j) * 0.16) * s;
      cracks.push([[px - Math.cos(a) * len * 0.5, py - Math.sin(a) * len * 0.5], [px + Math.cos(a) * len * 0.5, py + Math.sin(a) * len * 0.5]]);
    }
  }
  if (!dots.length && !cracks.length) return;
  shape.clip(() => {
    const a = alpha * (rule.strokeAlpha === undefined ? 0.36 : rule.strokeAlpha);
    if (dots.length) { g.dots(dots); g.paint({ fill: rule.stroke || "soft", fillAlpha: a }); }
    if (cracks.length) { g.segments(cracks); g.paint({ stroke: rule.stroke || "soft", width: 0.65, alpha: a * 0.8, round: true }); }
  });
}

export function drawCells(rule, g, shape, strength = 1) {
  const alpha = strength * g.band(rule.size * g.ppm, rule.show[0], rule.show[1], Infinity, Infinity);
  if (alpha <= 0.01 || !boxesMeet(shape.box, g.view)) return;   // too small to tell one stone from the next: the ground is solid
  const box = [Math.max(shape.box[0], g.view[0]), Math.max(shape.box[1], g.view[1]), Math.min(shape.box[2], g.view[2]), Math.min(shape.box[3], g.view[3])];
  if (rule.kind === "grid") return drawGrid(rule, g, shape, alpha, box);
  if (rule.kind === "grit") return drawGrit(rule, g, shape, alpha, box);
  const tiles = tilesIn(rule, box, shape.near);   // whole tiles: what of them lies off the ground is cut away by the clip
  if (!tiles.length) return;
  shape.clip(() => {
    // the grout of a rule that has it: all of the ground that is seen, in the joints' one colour — then the stones on it
    if (rule.gap) { g.path([[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]], true); g.paint({ fill: rule.gap, alpha }); }
    for (const t of tiles) t.stones.forEach((stones, n) => { if (stones) g.kept(stones, { fill: rule.tones[n], alpha }); });
  });
}
