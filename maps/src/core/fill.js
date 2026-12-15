// core/fill.js — the LIVE FILL: what stands in a region, dealt from its id, never stored.
// THE STEADY FILL. A stamp is one size on screen at every zoom (its rule's `px`), until the zoom reaches the real
// thing (`min` metres: a tree is a tree) — from there it grows as the ground does. So the further out, the more
// ground a stamp stands for, and the fewer there are. And they are always THE SAME stamps: zooming in, every one
// stays where it is, as it is, and new ones come up between them; zooming out they go, one by one.
// How: the ground is cut into cells the size one real thing has to itself (level 0), and those into cells of twice
// the side, level upon level. Each cell of every level holds ONE stamp — the stamp of one of its children, its HEIR,
// and so in the end the stamp of one level-0 cell, which says where it stands and which it is. At a zoom whose
// stamps want cells between level K and K + 1, every cell of level K + 1 shows its heir, and the rest of its
// children come in one after another as the zoom goes on in, each fading up (FADE) so that none is suddenly there.
//
// Two shapes pass through here, and nothing in this file knows what made them (a type's entry does: `regions`, `mask`):
//   REGION  where stamps may stand   { id, owner, order, kind, bbox, extent, has(x, y, size), rule, density, spottiness?, spotScale?, seed?, lattice? }
//           extent: about how far across it is, in metres — what the width of its patches is taken from
//           id seeds the dealing — with `seed`, a whole number, when the author asked for another deal of the same
//           thing; owner is the object's id; rule is a fill's `stamps`. A region is dealt on the ground's own
//           cells and kept where has() says (size: the stamps' size at this zoom, for a rule that keeps them off its
//           edge) — unless it has cells of its own: lattice(c0), c0 the side of a level-0 cell (a stroke's run
//           along its path).
//           spottiness leaves patches of it empty (core/spotty.js)
//   LATTICE the cells of a region, level upon level; a cell of level k is (i, j), its children (2i + 0|1, 2j + 0|1)
//           one level down — or (2i + 0|1, j) where wide(k) is false: a level that only halves ALONG
//           { wide(k), real(k, i, j), cells(k, window, each(i, j)) → false when there are too many, at(i, j, u, v, size) → [x, y] | null }
//           real: is there such a cell (a path ends); at: where the stamp of a level-0 cell stands, u and v its own
//           two numbers from 0 to 1, or null where the region does not have it
//   MASK    what clears them         { owner, order, overwrites, bbox, test(x, y, cx, cy, size), ring? }
//           (x, y) is a stamp's foot, (cx, cy) its middle, size its longest side in metres
//           ring: the outline of what it clears, when that is one closed outline (an area's inside) — for what has
//           a shape of its own to be asked exactly (a town's buildings: core/town.js)
import { boxesMeet, boxHas, hashStr, hash4, rng } from "./geom.js";
import { spotsOf } from "./spotty.js";

const MAX_CELLS = 80000;          // per region per frame: a guard, said loudly when hit
const FADE = 0.3;                 // a stamp comes up over this share of the zoom between one more stamp a cell and the next
// How often a cell's heir is the child nearer the middle of the cell's own parent. At 0.5 (no preference) a stamp
// stands anywhere in its cell and neighbours clump: measured on a forest, 28% of stamps had another within half a
// cell. At 1 none has, but the stamps stand in a pattern; at 0.88 the eye still finds rows in it (seen on screen in
// a field of flames). At 0.8: about one in seven, and no rows.
const INWARD = 0.8;

// The size of a fill's stamps at a zoom, metres: `px` on screen, and never smaller than the real thing. A rule that
// names no `px` has stamps of ONE size, the real one (a settlement's huts are buildings): too small to see, they are
// not drawn (paintFill).
export const stampSize = (stamps, ppm) => stamps.px ? Math.max(stamps.min, stamps.px / ppm) : stamps.min;

// The gap between stamps, as a multiple of the fill's own spacing: 0 is a few lone trees, 0.5 a wood, 1 a thicket.
export const DENSITY = 0.5;
const packing = density => 0.15 + 1.45 * (density === undefined ? DENSITY : density);
// the side of the square of ground one stamp of `size` metres has to itself
export const cellOf = (rule, density, size) => size * rule.spacing / packing(density);

// The masks that clear `region` where they cover it: above it in order, and listing its kind in `overwrites`.
export function maskersOf(region, masks) {
  return masks.filter(m => m.owner !== region.owner && m.order > region.order && m.overwrites.includes(region.kind) && boxesMeet(m.bbox, region.bbox));
}

// what a region's stamps and patches are dealt from: its id alone, or its id and the seed it was given
export const dealOf = region => region.seed === undefined ? hashStr(region.id) : hash4(hashStr(region.id), region.seed, 0x5EED, 0);

// THE GROUND'S CELLS: squares of c0 metres and their doublings, the same for every region wherever it lies. A stamp
// stands somewhere in its cell, every other row half a cell along (so the real things do not stand in files).
function groundOf(region, c0) {
  const box = region.bbox;
  return {
    wide: () => true,
    real: () => true,
    cells(k, win, each) {
      const side = c0 * Math.pow(2, k), i0 = Math.floor((win[0] - c0) / side), i1 = Math.floor(win[2] / side), j0 = Math.floor(win[1] / side), j1 = Math.floor(win[3] / side);
      if ((i1 - i0 + 1) * (j1 - j0 + 1) > MAX_CELLS) return false;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) each(i, j);
      return true;
    },
    at(i, j, u, v, size) {
      const x = (i + 0.12 + 0.76 * u + (j & 1 ? 0.5 : 0)) * c0, y = (j + 0.12 + 0.76 * v) * c0;
      return boxHas(box, x, y) && region.has(x, y, size) ? [x, y] : null;
    }
  };
}

// 1 or 0: which half of a cell its heir is in, along one axis. `own` is the cell's own index along it — even, it is
// the first half of ITS parent, and its second half is the one nearer that parent's middle.
const half = (own, r) => (r < INWARD * 65536) === ((own & 1) === 0) ? 1 : 0;

// The stamps of a region inside `view` ([x0, y0, x1, y1], metres) when its stamps are `size` metres (stampSize):
// [{ x, y, icon, variant, size, alpha }], the furthest north first — as they are to be drawn, each over those
// behind it. alpha is under 1 for a stamp that is still coming up.
// A stamp stands where its FOOT is: it is kept when the foot is inside the region and no mask clears it, so a tree at
// the rim of a crater overhangs it rather than being cut along a line.
export function fillStamps(region, size, view, maskers, icons) {
  const rule = region.rule, box = region.bbox, icon = icons.get(rule.icon), nVar = icon.variants.length;
  const c0 = cellOf(rule, region.density, rule.min), pad = c0 * size / rule.min;   // pad: the ground a stamp of this size has
  const win = [Math.max(view[0], box[0]) - pad, Math.max(view[1], box[1]) - pad, Math.min(view[2], box[2]) + pad, Math.min(view[3], box[3]) + pad];
  if (win[0] > win[2] || win[1] > win[3]) return [];
  const seed = dealOf(region), lat = region.lattice ? region.lattice(c0) : groundOf(region, c0);
  const b = icon.bbox, mx = (b[0] + b[2]) / 2 / icon.extent, my = (b[1] + b[3]) / 2 / icon.extent, out = [];
  const stands = spotsOf(seed, region.extent, rule, region.spottiness, region.spotScale);   // the same at every zoom: a glade is a place

  // the stamp of the level-0 cell (i, j): everything about it is dealt from that cell, so it is the same at every zoom
  const stamp = (i, j, alpha) => {
    const r = rng(hash4(seed, 0, i, j)), p = lat.at(i, j, r(), r(), size);
    if (!p || p[0] < win[0] || p[0] > win[2] || p[1] < win[1] || p[1] > win[3]) return;
    const x = p[0], y = p[1], variant = Math.floor(r() * nVar), own = size * (0.82 + 0.36 * r());
    if (stands && !stands(x, y, r())) return;   // after the stamp's own numbers: the stamps that stand are as they were
    for (const m of maskers) if (m.test(x, y, x + mx * own, y + my * own, own)) return;
    out.push({ x, y, icon: rule.icon, variant, size: own, alpha });
  };
  // the stamp of the cell (i, j) of level k: its heir's, and that one's heir's, down to level 0
  const stampOf = (k, i, j, alpha) => {
    for (; k > 0; k--) {
      const h = hash4(seed, k, i, j), nj = lat.wide(k) ? 2 * j + half(j, h >>> 16) : j;
      let ni = 2 * i + half(i, h & 0xffff);
      if (!lat.real(k - 1, ni, nj)) ni = 2 * i;   // past the end of a path: the child before it
      i = ni; j = nj;
    }
    stamp(i, j, alpha);
  };

  // Stamps of `size` want cells 2^lam times the side of level 0's. Between level K and K + 1 a cell of level K + 1
  // shows n^f of its n children (f from 0 to 1): its heir always, the others in turn.
  const lam = Math.max(0, Math.log2(size / rule.min)), K = Math.floor(lam), top = K + 1, f = top - lam;
  const wide = lat.wide(top), n = wide ? 4 : 2, shown = Math.pow(n, f);
  const few = lat.cells(top, win, (i, j) => {
    const h = hash4(seed, top, i, j), r = rng(hash4(seed ^ 0x51DE, top, i, j)), swap = r() < 0.5 ? 1 : 0, late = [r(), r(), r()];
    const hy = wide ? half(j, h >>> 16) : 0;
    let hx = half(i, h & 0xffff);
    if (!lat.real(K, 2 * i + hx, wide ? 2 * j + hy : j)) hx = 0;
    for (let c = 0; c < n; c++) {
      const dx = (c & 1) ^ hx, dy = (c >> 1) ^ hy, ci = 2 * i + (c & 1), cj = wide ? 2 * j + (c >> 1) : j;
      // its turn: 0 the heir, 1 the child cornerwise from it (the furthest), then the two beside it in either order
      const turn = !wide ? dx : dx && dy ? 1 : !dx && !dy ? 0 : (dx ? 2 : 3) ^ swap;
      const alpha = turn ? Math.min(1, (shown - turn - late[turn - 1] * (1 - FADE)) / FADE) : 1;
      if (alpha > 0.01 && lat.real(K, ci, cj)) stampOf(K, ci, cj, alpha);
    }
  });
  if (!few) { console.warn("fill: too many cells in view, region not filled", { region: region.id, size }); return []; }
  return out.sort((p, q) => p.y - q.y || p.x - q.x);
}

// Paint a region on a painter g: its stamps at this zoom, each at its own strength, all faded by the scale band.
// strength: a share of that (a burned wood's trees are thin).
export function paintFill(region, g, strength = 1) {
  const size = stampSize(region.rule, g.ppm), fade = g.band(size * g.ppm, 2, 5, 420, 900) * strength;
  if (fade <= 0.01) return;
  const maskers = maskersOf(region, g.masks);
  if (g.tileFill && g.tileFill(region, size, fade, maskers)) return;
  for (const s of fillStamps(region, size, g.view, maskers, g.icons)) g.stamp(s.icon, s.variant, s.x, s.y, s.size, { alpha: fade * s.alpha, faint: true });
}
