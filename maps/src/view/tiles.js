// view/tiles.js — WORLD-SPACE STAMP FILL TILE CACHE (TODO rows 24, 63): caches static fill stamps (such as an 8,000-tree
// forest) in 256×256 CSS-pixel world-aligned offscreen canvases so panning, editing elsewhere, or dragging a mask only
// paints a handful of tile blits instead of thousands of individual stamps per frame.
// Zero DOM in core: `makeCanvas(w, h)` is injected (like view/sprites.js), so this runs and is tested in Node.
// SVG exports pass no tile store and remain 100% vector. Animated moving icons bypass tiling cleanly.
import { boxesMeet } from "../core/geom.js";
import { fillStamps } from "../core/fill.js";
import { MOVES } from "../core/motion.js";
import { toScreen } from "./camera.js";

export const TILE_PX = 256;
const MAX_TILES_FRAME = 64;

export function createTiles(makeCanvas, { limit = 160, tilePx = TILE_PX } = {}) {
  const kept = new Map();
  const ids = new WeakMap();
  let nextId = 0;
  const idOf = obj => {
    if (!obj) return 0;
    let id = ids.get(obj);
    if (!id) { id = ++nextId; ids.set(obj, id); }
    return id;
  };
  return {
    count: () => kept.size,
    tilePx,
    // Paint `region` via world-space tiles onto `ctx`. Returns { stamps } if tiled, or null to fall back to per-stamp draw.
    paint(ctx, cam, size, doc, region, sizeM, fade, maskers, icons, pal, time, drawStamp) {
      if (time !== null && Object.hasOwn(MOVES, region.rule.icon)) return null;
      const worldTile = tilePx / cam.ppm;
      if (!(worldTile > 0) || !isFinite(worldTile)) return null;
      const b = region.bbox, pad = sizeM * 1.4;
      const vx0 = Math.max(cam.x - size.w / 2 / cam.ppm, b[0] - pad);
      const vy0 = Math.max(cam.y - size.h / 2 / cam.ppm, b[1] - pad);
      const vx1 = Math.min(cam.x + size.w / 2 / cam.ppm, b[2] + pad);
      const vy1 = Math.min(cam.y + size.h / 2 / cam.ppm, b[3] + pad);
      if (vx0 > vx1 || vy0 > vy1) return { stamps: 0 };
      const tx0 = Math.floor(vx0 / worldTile), tx1 = Math.floor(vx1 / worldTile);
      const ty0 = Math.floor(vy0 / worldTile), ty1 = Math.floor(vy1 / worldTile);
      if ((tx1 - tx0 + 1) * (ty1 - ty0 + 1) > MAX_TILES_FRAME) return null;

      const dpr = size.dpr, pxW = Math.round(tilePx * dpr), pxH = pxW;
      const ownerId = idOf(doc && doc.objects[region.owner]);
      const baseKey = idOf(pal) + "|" + dpr + "|" + cam.ppm.toPrecision(6) + "|" + region.id + "|" + ownerId + "|" + Math.round(fade * 1000);
      let total = 0;
      for (let ty = ty0; ty <= ty1; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          const x0 = tx * worldTile, y0 = ty * worldTile, x1 = x0 + worldTile, y1 = y0 + worldTile;
          const queryBox = [x0 - pad, y0 - pad, x1 + pad, y1 + pad];
          const local = maskers.filter(m => boxesMeet(m.bbox, queryBox));
          const maskKey = local.length ? local.map(idOf).join(",") : "";
          const key = baseKey + "|" + tx + "," + ty + "|" + maskKey;
          let entry = kept.get(key);
          if (entry) {
            kept.delete(key); kept.set(key, entry);   // LRU refresh
          } else {
            const list = fillStamps(region, sizeM, queryBox, local, icons);
            let insideCount = 0;
            for (const s of list) if (s.x >= x0 && s.x < x1 && s.y >= y0 && s.y < y1) insideCount++;
            if (!list.length) {
              entry = { canvas: null, stamps: 0 };
            } else {
              const canvas = makeCanvas(pxW, pxH), tctx = canvas.getContext("2d");
              for (const s of list) drawStamp(tctx, s, (s.x - x0) * cam.ppm, (s.y - y0) * cam.ppm, fade * s.alpha);
              entry = { canvas, stamps: insideCount };
            }
            if (kept.size >= limit) kept.delete(kept.keys().next().value);
            kept.set(key, entry);
          }
          total += entry.stamps;
          if (entry.canvas) {
            const p = toScreen(cam, size, x0, y0);
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.globalAlpha = 1;
            ctx.drawImage(entry.canvas, Math.round(p[0] * dpr), Math.round(p[1] * dpr));
          }
        }
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      return { stamps: total };
    }
  };
}

export const pageTiles = opts => createTiles((w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }, opts);
