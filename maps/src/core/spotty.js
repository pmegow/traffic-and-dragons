// core/spotty.js — SPOTTINESS: organic patches of emptiness in a fill of stamps — glades in a wood, open ground in a
// town — from a fractal used as a map of where stamps stand. Density says how close together the stamps are;
// spottiness says how much of the ground has none.
//
// The field is a few octaves of smooth noise FIXED TO THE GROUND, and the same at every zoom: a glade is a place.
// Zooming in on it shows the same glade, larger. (Each level of a fill once had patches of its own, a few of its own
// stamps across: at every change of level the glades were somewhere else — "the spottiness seems to jump around
// rather than being zoomed into", the owner, 2026-12-07.)
//
// How wide the patches are comes from how far across the region is (its `extent`): about ACROSS of them fit across
// it, so a copse and a forest the size of a country each have a handful of glades. The width is rounded to a power
// of two, so reshaping the region leaves the patches where they are until it is about half again as large or small;
// the density does not move them at all. A SPOT SIZE (`scale`) makes every patch that many times as wide.
// Seen from so far that a stamp is wider than a patch, the patches are below what the map can show: the stamps then
// stand or not one by one, and the fill is only thinner.
import { hash4 } from "./geom.js";
import { must } from "./errors.js";

const WEIGHTS = [1, 0.75, 0.5];   // the finest octave, and the two above it
const WAVE = 6;                   // the unit the octaves are counted in: this many gaps between the fill's real things
const ACROSS = 8;                 // about how many of the finest patches fit across a region
export const SPOT_SCALE = { min: 0.25, max: 4 };   // how far a spot size may go: below, the patches are single stamps
const EMPTY = 0.85;               // the share of the ground left empty at full spottiness: islands of stamps remain
const FEATHER = 0.05;             // how ragged a patch's edge is, in units of the field
const SALT = 0x51ED270B, TURN = [[1, 0], [0.8, 0.6], [0.28, 0.96]];   // each octave is turned, so their grids do not line up

const unit = (seed, n, i, j) => hash4(seed ^ SALT, n, i, j) / 4294967296;
// smooth noise, 0 to 1, one unit to a lattice cell
function noise(seed, n, x, y) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = unit(seed, n, i, j), b = unit(seed, n, i + 1, j), c = unit(seed, n, i, j + 1), d = unit(seed, n, i + 1, j + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
const TOTAL = WEIGHTS.reduce((a, b) => a + b, 0);
// the field at (x, y) whose finest octave is number k, of wavelength `wave` × 2^k metres: 0 to 1, mostly near the middle
function field(seed, k, wave, x, y) {
  let f = 0;
  for (let o = 0; o < WEIGHTS.length; o++) {
    const w = wave * Math.pow(2, k + o), t = TURN[o];
    f += WEIGHTS[o] * noise(seed, k + o, (x * t[0] - y * t[1]) / w, (x * t[1] + y * t[0]) / w);
  }
  return f / TOTAL;
}

// What the field's values ARE, measured once: QUANTILES[i] is the value a share i / (N − 1) of the ground lies below.
// With it a spottiness empties the share of the ground it says, whatever the weights above are.
let QUANTILES = null;
function quantiles() {
  if (QUANTILES) return QUANTILES;
  const n = 4096, v = new Float64Array(n);
  for (let i = 0; i < n; i++) v[i] = field(i >>> 6, 0, 1, (i % 64) * 7.31 + 0.37, Math.floor(i / 64) * 5.17 + 0.61);
  return (QUANTILES = v.sort());
}

// the share of a fill's stamps that still stand at a spottiness
export const isSpotScale = v => typeof v === "number" && v >= SPOT_SCALE.min && v <= SPOT_SCALE.max;
export const standing = spottiness => 1 - EMPTY * (spottiness || 0);

// For the fill `rule` in a region `extent` metres across, dealt from `seed`: stands(x, y, u) — does a stamp at (x, y)
// stand? u is a random number of that stamp's own, 0 to 1 (it makes a patch's edge ragged). `scale` is the spot size
// (1 when not said). null when there is no spottiness. Nothing here knows the zoom.
export function spotsOf(seed, extent, rule, spottiness, scale = 1) {
  if (!(spottiness > 0)) return null;
  must(extent > 0, "a spotty region says how far across it is", { extent });
  const q = quantiles(), below = q[Math.min(q.length - 1, Math.floor(EMPTY * spottiness * (q.length - 1)))], wave = rule.min * rule.spacing * WAVE;
  const k = Math.round(Math.log2(extent / ACROSS / wave));   // the octave whose patches are that share of the region
  return (x, y, u) => field(seed, k, wave * scale, x, y) + (u - 0.5) * FEATHER > below;
}
