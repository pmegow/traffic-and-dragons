// core/motion.js — MOTION: how an icon moves when the map is animated. Flames flicker, trees sway, waves roll.
// Nothing of it is stored in a map and no icon is drawn twice: an icon that moves is drawn in a POSE worked out from
// the time and from where it stands, so a map is animated or still by asking for a pose or not (the painter does).
//   MOTIONS  how a thing can move: name → pose(t, own, gust)
//   MOVES    which icon moves how: icon id → a MOTIONS name. Making an icon move is adding an entry here.
// A POSE is { dx, dy, lean, wide, tall } about the icon's SPOT (a tree's foot, a wave's middle):
//   dx, dy  how far it is from its place, as a share of its size on screen
//   lean    how far its top is pushed to the right, per unit of its height (the foot stays)
//   wide, tall  its width and height, 1 as drawn
//   bend    { amp, freq, turn } — a sine WAVE run through it from its foot to its top, pushing every point of it
//           sideways: amp is the push at the top as a share of its width (none at the foot, growing with the height),
//           freq how many waves fit in its height, turn how many have passed. A bent icon cannot be drawn by moving
//           the one drawing of it; bentPath() gives its outline at that moment.
// t is seconds. `own` is 0 to 1, the thing's own: no two of them move in step. `gust` is how far along the wind it
// stands, in turns of the wave that crosses the map — so a wood sways in gusts that travel, and a lake's waves roll
// in from one side.
import { hash4 } from "./geom.js";

const TAU = Math.PI * 2;
const wave = turns => Math.sin(turns * TAU);

// A flame's wave, as the owner dialled it in (2026-12-07): waves a second, the push at the tip as a share of the
// flame's width, waves in its height.
export const FLICKER = { speed: 0.6, amp: 0.21, freq: 1.65 };

export const MOTIONS = {
  // a tree in the wind: it leans from its foot, mostly with the gust passing over it and a little on its own
  sway: (t, own, gust) => ({ dx: 0, dy: 0, lean: 0.03 + 0.07 * wave(t / 3.4 - gust) + 0.045 * wave(t / 1.3 + own), wide: 1, tall: 1 }),
  // what is low and thin — reeds, tufts of grass, scrub: it shivers from its foot, quicker than a tree and less far,
  // with the same gusts that cross the wood beside it
  rustle: (t, own, gust) => ({ dx: 0, dy: 0, lean: 0.02 + 0.05 * wave(t / 3.4 - gust) + 0.035 * wave(t / 0.8 + own), wide: 1, tall: 1 }),
  // a flame: it stands where it is and a wave runs up it from the foot to the tip (FLICKER), every flame at its own
  // point of the wave. (It used to leap, thin and waver: "too frenetic" — the owner, 2026-12-07.)
  flicker: (t, own) => ({ dx: 0, dy: 0, lean: 0, wide: 1, tall: 1, bend: { amp: FLICKER.amp, freq: FLICKER.freq, turn: FLICKER.speed * t + own } }),
  // a wave: it goes round a small circle as water does, and stands higher at the top of it
  bob: (t, own, gust) => {
    const turn = t / 2.8 - gust + own * 0.35;
    return { dx: 0.07 * Math.cos(turn * TAU), dy: 0.05 * wave(turn), lean: 0, wide: 1, tall: 1 + 0.3 * wave(turn) };
  }
};

export const MOVES = {
  "terrain.tree": "sway",
  "terrain.palm": "sway",
  "terrain.reed": "rustle",
  "terrain.tuft": "rustle",
  "terrain.scrub": "rustle",
  "terrain.flame": "flicker",
  "terrain.wave": "bob",
  "dungeon.rapids": "bob"
};

// THE WIND: one wave of it is `px` pixels long on screen at any zoom, and it blows along `to`.
const WIND = { px: 260, to: [0.94, 0.34] };

// The pose of the icon standing at (x, y) metres at time t seconds, at `ppm` pixels a metre — or null when it does
// not move: its icon has no motion, or no time was given (the map is still).
export function poseOf(icon, t, x, y, ppm) {
  const how = MOVES[icon];
  if (!how || t === undefined || t === null) return null;
  const own = hash4(Math.round(x * 16), Math.round(y * 16), 0x5A1, 0) / 4294967296;
  return MOTIONS[how](t, own, (x * WIND.to[0] + y * WIND.to[1]) * ppm / WIND.px);
}

// ── a bend ──
// How far a bend pushes a point at height h (0 at the foot, 1 at the top), in widths of the icon. The wave climbs:
// as `turn` grows the same shape is found higher up.
export const bendOf = (bend, h) => bend.amp * h * Math.sin((bend.freq * h - bend.turn) * TAU);

// A bent outline is made of straight pieces, and DRAWING IT COSTS BY THE POINT (measured, TODO row 29: 2 640 flames
// take 30 ms as drawn with 19 points, 117 ms cut evenly into 121). So an edge is cut only as far as the eye needs:
// FINE is how far a piece may stray from the true wave, as a share of the icon's height (under half a pixel on the
// largest flame a map shows). Where the wave is slight — near the foot — an edge is hardly cut at all.
const FINE = 0.015;
// where a bend puts the point (x, y) of an icon whose box is [x0, y0, x1, y1], its foot at y = 0 and y going down
export function bentPoint(x, y, box, bend) {
  const h = Math.max(0, Math.min(1, -y / (-box[1] || 1)));
  return [x + bendOf(bend, h) * (box[2] - box[0]), y];
}
// A path of an icon, bent: its points and as many between them as the wave needs (FINE), each pushed sideways. The
// path is cut the same way whatever the moment, so two moments of it have the same points.
export function bentPath(pts, closed, box, bend) {
  const tall = -box[1] || 1, wide = box[2] - box[0], out = [], n = pts.length, last = closed ? n : n - 1;
  const heightOf = y => Math.max(0, Math.min(1, -y / tall));
  for (let i = 0; i < last; i++) {
    const a = pts[i], b = pts[(i + 1) % n], ha = heightOf(a[1]), hb = heightOf(b[1]), push = bend.amp * wide * Math.max(ha, hb);
    // a straight piece that spans dh of the height misses a wave of that push by about push × (π × freq × dh)² / 2
    const pieces = push > 0 ? Math.max(1, Math.ceil(Math.abs(hb - ha) * Math.PI * bend.freq / Math.sqrt(2 * FINE * tall / push))) : 1;
    for (let k = 0; k < pieces; k++) out.push(k ? bentPoint(a[0] + (b[0] - a[0]) * k / pieces, a[1] + (b[1] - a[1]) * k / pieces, box, bend) : bentPoint(a[0], a[1], box, bend));
  }
  if (!closed && n) out.push(bentPoint(pts[n - 1][0], pts[n - 1][1], box, bend));
  return out;
}
