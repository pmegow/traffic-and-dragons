// view/render.js — one FRAME: the document as the camera sees it, on a 2D canvas context.
// Only what meets the view is drawn. Passes back to front (PASSES); within a pass, objects in `order`.
// After the stamps, what is in the AIR over a thing (a type's `air`: snow falling on tundra) — not a pass: a thing is
// not stacked or clicked by what is in the air over it.
import { TYPES, PASSES } from "../core/types.js";
import { SUBTERRANEAN_GROUND } from "../core/tables.js";
import { masksOf, hiddenOf } from "../core/query.js";
import { secretsOf } from "../core/list.js";
import { boxesMeet } from "../core/geom.js";
import { sheetOf, sheetKey, isSubterranean } from "../core/levels.js";
import { drawHatch } from "../core/hatch.js";
import { fogForSheet } from "../core/fog.js";
import { near } from "../core/spatial.js";
import { createPainter } from "./painter.js";
import { viewBox } from "./camera.js";

// size: { w, h, dpr }; opts: { pal, icons, hidden: Set of layer ids not shown, gm: false hides all GM-only things and
// suppresses their masks, fog: override doc.fog ({ enabled, revealed }) or null to suppress, fogAlpha: opacity override
// (default 0.48 for GM preview, 0.96 for gm === false), time: seconds when the map is animated (core/motion.js), else
// it is still; over: it is drawn over what is on the canvas already — no paper is laid first (the ghost of the sheet
// beside a level); Path: the path class of a surface that is not a canvas (view/svg.js); sprites/tiles: canvas caches }.
// Returns { objects, stamps, moving }. ONE sheet is drawn (core/levels.js): the sheet given, or the surface.
export function render(ctx, doc, cam, size, opts) {
  doc = sheetOf(doc);
  const { level } = sheetKey(doc);
  const env = { icons: opts.icons, ppm: cam.ppm, doc }, hidden = opts.hidden || new Set(), gone = hiddenOf(doc), isGm = secretsOf(doc);
  // everything masks, shown or not: hiding the lakes (their layer, or a lake itself) must not grow trees in them —
  // but for what says it clears only while it is on the sheet itself (`sheet`: a lore region's cut in a tint)
  const shown = o => (opts.gm !== false || !isGm(o)) && !hidden.has(o.layer) && !gone(o);
  // — and for what is the GM's alone and not shown (a GM layer switched off, a hidden meta.gm thing, or opts.gm === false):
  // that must leave NOTHING of itself on the screen the players look at, not even a hole in the forest (TODO rows 9, 59)
  const secret = o => isGm(o) && !shown(o);
  const clears = m => { const owner = doc.objects[m.owner]; return !secret(owner) && (!m.sheet || shown(owner)); };
  const view = viewBox(cam, size), about = near(doc, view, env);   // the things about the view (core/spatial.js), not every thing
  const g = createPainter(ctx, cam, size, opts.pal, opts.icons, masksOf(doc).filter(clears), opts.time, opts.Path, opts.sprites, opts.tiles);
  const sub = isSubterranean(doc);
  g.doc = doc;   // a name label reads the name of its whole
  g.subterranean = sub;
  if (!opts.over) {
    const bg = sub ? (opts.pal[SUBTERRANEAN_GROUND[g.sheet] || "ward"] || opts.pal.paper) : opts.pal.paper;
    ctx.fillStyle = bg; ctx.fillRect(0, 0, size.w, size.h);
  }
  const seen = about
    .filter(o => shown(o) && boxesMeet(TYPES[o.type].bounds(o, env), g.view))
    .sort((a, b) => a.order - b.order);
  let stamps = 0;
  for (const pass of PASSES) {
    if (pass === "carve" && sub && !opts.over) {
      const shapes = [];
      for (const o of seen) { const fn = TYPES[o.type].carveShape; if (fn) { const sh = fn(o); if (sh) shapes.push(sh); } }
      if (shapes.length) drawHatch(shapes, g);
    }
    for (const o of seen) { const fn = TYPES[o.type].draw[pass]; if (fn) fn(o, g); }
    if (pass === "base" && !opts.over && opts.grid) g.grid(typeof opts.grid === "number" ? opts.grid : 1.5);
    if (pass === "stamp") {
      stamps = g.flushStamps();
      for (const o of seen) { const fn = TYPES[o.type].air; if (fn) fn(o, g); }   // what is in the AIR over a thing: over the stamps, under the names
    }
  }
  const fog = opts.fog !== undefined ? opts.fog : doc.fog;
  if (!opts.over && fog && fog.enabled) {
    const alpha = opts.fogAlpha !== undefined ? opts.fogAlpha : (opts.gm === false ? 0.96 : 0.48);
    g.fog(fogForSheet(fog, level), { fill: "shade", alpha });
  }
  return { objects: seen.length, stamps, moving: g.moving };
}
