// view/sprites.js — SPRITES: an icon drawn ONCE to a small canvas of its own, and that laid on the map wherever the
// icon stands (TODO row 24). Why: a frame of 8 000 trees is 4 ms of JavaScript and all the rest is the canvas filling
// and stroking 24 000 paths (measured 2026-12-08); laying down a small picture costs a fraction of drawing it.
// A sprite is one LOOK of an icon: its variant, its size on screen (in quarter pixels), the sheet's colours, faint or
// not. WHERE it stands is not part of its look: it is laid with its spot on the nearest whole pixel, so the picture
// is not blurred by lying between pixels.
// AN ICON THAT MOVES (core/motion.js) is the same picture laid down leaning, stretched or shifted — the canvas does
// that as it lays it (the painter) — so a wood swaying in the wind needs no more sprites than a still one. (Tried
// first, 2026-12-08: a sprite for every step of the lean. A forest's trees are of some 35 sizes, 6 variants and 30
// leans: thousands of small canvases made in a frame, a second a frame. Measured, and dropped.) Only an icon that is
// BENT (a flame's wave moves its every point) cannot be laid down: it is drawn as before.
// The store is handed how to make a canvas, so it runs and is tested without a browser; pageSprites() is the store
// of a page in one (the editor, the players' page).

const SIZES = 4;   // a size in pixels is told apart to the quarter pixel

// a size on screen, in device pixels, as sprites are kept: to the quarter pixel
export const sizeStep = px => Math.max(1, Math.round(px * SIZES)) / SIZES;

// The canvas an icon needs: bbox is the icon's box about its spot in its own units, k device pixels a unit.
// → { w, h, spot: [x, y] where the icon's spot is in it }, whole pixels, with `pad` of room for the pen's width.
export function spriteBox(bbox, k, pad) {
  const left = Math.floor(k * bbox[0]) - pad, top = Math.floor(k * bbox[1]) - pad;
  return { w: Math.ceil(k * bbox[2]) + pad - left, h: Math.ceil(k * bbox[3]) + pad - top, spot: [-left, -top] };
}

// makeCanvas(w, h) → a canvas. limit: how many sprites are kept — past it the store starts afresh (a zoom through a
// town makes a new size at every step; the old ones are of no more use). max: device pixels — an icon larger than
// this is drawn on the map itself (there are never many of them on a screen).
export function createSprites(makeCanvas, { limit = 4000, max = 160 } = {}) {
  const kept = new Map();
  const sheets = new WeakMap();
  let sheetCount = 0;
  return {
    max,
    count: () => kept.size,
    // a short name for a palette, by which of them it IS: two sheets never share a sprite
    sheet(pal) { if (!sheets.has(pal)) sheets.set(pal, ++sheetCount); return sheets.get(pal); },
    // the sprite kept as `key` (LRU: hits refresh recency; at `limit`, only the oldest entry is evicted)
    get(key, make) {
      let s = kept.get(key);
      if (s) { kept.delete(key); kept.set(key, s); return s; }
      const m = make();
      if (kept.size >= limit) kept.delete(kept.keys().next().value);
      s = makeCanvas(m.w, m.h);
      s.spot = m.spot;
      m.paint(s.getContext("2d"));
      kept.set(key, s);
      return s;
    }
  };
}

// the store of a page in a browser: its sprites are canvas elements
export const pageSprites = opts => createSprites((w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }, opts);
