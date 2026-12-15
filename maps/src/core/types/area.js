// core/types/area.js — an AREA: a polygon flooded with a fill (FILLS). The map stores the polygon and the rule; what
// stands in it is dealt afresh by core/fill.js.
//   geometry { pts: [[x, y] …], straight? } in metres
//   props { fill, density?, spottiness?, overwrites?, border?, handle? }   density: how close its stamps stand; spottiness: how
//   much of it is left empty, in patches (core/spotty.js), and spotScale how many times the usual width those
//   patches are; seed: which deal of its stamps and patches, and its
//   border's (core/fill.js); border: { style (BORDERS), width (metres) } — a stroke round the OUTSIDE of the outline (a solid one, a room's wall, lies ON it)
import { FILLS, BORDERS, HANDLE, WAYS } from "../tables.js";
import { must, isShare, isSeed } from "../errors.js";
import { pointInPoly, boxHas, polyArea, polyCentre } from "../geom.js";
import { outlineOf, nearPath, grown } from "../outline.js";
import { paintFill, cellOf } from "../fill.js";
import { planOf, paintPlan, partOf } from "../town.js";
import { standing, isSpotScale, SPOT_SCALE } from "../spotty.js";
import { drawStroke, drawCarveStroke, strokeRegion, strokeMask, strokeReach, strokeUnder, strokeCovers, ringSign, ticksOf, wayOf } from "../stroke.js";
import { roughOutline } from "../hatch.js";
import { validBorder } from "./border.js";
import { drawShore } from "../shore.js";
import { drawFall } from "../fall.js";
import { drawTreads } from "../stairs.js";
import { drawCells } from "../cells.js";
import { handleReach, withHandle, onHandle, drawHandle, handleOn, isHandle } from "../handle.js";
import { points, validPoints } from "./points.js";
import { lookFrom } from "../states.js";
import { flipped } from "../pen.js";

export const areaKind = a => FILLS[a.props.fill].kind;
export const areaOverwrites = a => a.props.overwrites || FILLS[a.props.fill].overwrites;

// the border as a stroke: it lies OUTSIDE the outline (the inside is the fill's), has the area's order and clears
// what the area clears. A SOLID border (a room's wall: BORDERS) lies ON the outline instead, half to each side: the
// outline is the middle of the wall, so two rooms drawn edge to edge share one wall, whichever was drawn first.
// A border of a style with a real width (a town's wall) is a SIGN from afar, as a line of it is (core/stroke.js: ringSign).
const border = o => o.props.border && { id: o.id + "/border", owner: o.id, order: o.order, path: outlineOf(o.geometry), ...(BORDERS[o.props.border.style].solid ? {} : { side: "out" }), style: o.props.border.style, width: o.props.border.width, sign: ringSign(o.props.border.style, outlineOf(o.geometry)), seed: o.props.seed, overwrites: areaOverwrites(o) };
const reach = o => o.props.border ? strokeReach(border(o)) : 0;

// Its HANDLE (core/handle.js), at its middle: on when props.handle says so, or — when nothing is said — when its
// fill has a `marker` (a settlement). The mark is the fill's own, or the usual one.
const centre = o => { const ol = outlineOf(o.geometry); return ol.centre || (ol.centre = polyCentre(ol.pts)); };
const markOf = o => { const mk = FILLS[o.props.fill].marker; return handleOn(o.props.handle, mk) ? mk || HANDLE : null; };
const across = o => { const b = outlineOf(o.geometry).bbox; return Math.max(b[2] - b[0], b[3] - b[1]); };   // its own size: what its handle gives way to
const markerReach = (o, env) => handleReach(markOf(o), env, across(o));

export const area = {
  word: "area",
  // a BURNED area: its ground charred (a wash of ink over its own) and what stood on it thinned
  states: { visited: null, burned: { wash: { fill: "ink", alpha: 0.24 }, alpha: 0.5 } },
  shape: { geometry: ["pts", "straight"], props: ["fill", "density", "spottiness", "spotScale", "seed", "overwrites", "border", "handle", "goes", "across"] },
  title: o => FILLS[o.props.fill].word,
  layerOf: o => FILLS[o.props.fill].layer,
  validate(o) {
    validPoints(o, 3, "an area needs at least three points");
    must(Object.hasOwn(FILLS, o.props.fill), "unknown fill", { id: o.id, fill: o.props.fill, known: Object.keys(FILLS) });
    for (const key of ["density", "spottiness"]) must(o.props[key] === undefined || isShare(o.props[key]), key + " is a number from 0 to 1", { id: o.id, [key]: o.props[key] });
    must(o.props.spotScale === undefined || isSpotScale(o.props.spotScale), "a spot size is a number from " + SPOT_SCALE.min + " to " + SPOT_SCALE.max, { id: o.id, spotScale: o.props.spotScale });
    must(o.props.seed === undefined || isSeed(o.props.seed), "a seed is a whole number from 0", { id: o.id, seed: o.props.seed });
    must(o.props.overwrites === undefined || (Array.isArray(o.props.overwrites) && o.props.overwrites.every(k => typeof k === "string")), "overwrites is a list of kinds", { id: o.id });
    must(isHandle(o.props.handle), "a handle is on (true) or off (false)", { id: o.id, handle: o.props.handle });
    must(o.props.goes === undefined || Object.hasOwn(WAYS, o.props.goes), "the way a flight of stairs goes is one of the WAYS (not said: its arrow alone)", { id: o.id, goes: o.props.goes, known: Object.keys(WAYS) });
    must(o.props.across === undefined || o.props.across === true, "across is true, or not there", { id: o.id, across: o.props.across });
    validBorder(o);
  },
  bounds: (o, env) => withHandle(grown(outlineOf(o.geometry).bbox, reach(o)), centre(o), markerReach(o, env)),
  centre,
  ...points(3, true),
  hit(o, x, y, tol, env) {
    const ol = outlineOf(o.geometry);
    return pointInPoly(ol.pts, x, y) || nearPath(ol, x, y, tol + reach(o)) || onHandle(centre(o), markerReach(o, env), x, y, tol);
  },
  // a town's name stands over the town, clear of its bullseye; a wood's or a lake's lies across its middle
  nameAs(o) {
    const style = FILLS[o.props.fill].label || "italic", [x, y] = centre(o);
    return markOf(o) ? { style, x, y: outlineOf(o.geometry).bbox[1], above: true } : { style, x, y, above: false };
  },
  covers(o, x, y) {
    const f = FILLS[o.props.fill], ol = outlineOf(o.geometry), b = border(o);
    if (boxHas(ol.bbox, x, y) && pointInPoly(ol.pts, x, y)) return [{ part: "fill", kind: f.kind, what: o.props.fill, word: f.word, order: o.order }];
    return b ? strokeCovers(b, x, y).map(c => ({ part: "border", ...c })) : [];
  },
  // about how many of its things stand in it at their real size, or null when its fill has nothing standing in it.
  // A planned fill (a settlement): the buildings of its plan. Else from its area, so it is cheap for a forest the
  // size of a country.
  count(o) {
    const rule = FILLS[o.props.fill].stamps, plan = planOf(o);
    return plan ? plan.buildings.length : rule ? Math.round(polyArea(outlineOf(o.geometry).pts) / cellOf(rule, o.props.density, rule.min) ** 2 * standing(o.props.spottiness)) : null;
  },
  // …and that in words, for a card or a tip: "about 35 buildings"
  holds(o) { const n = area.count(o), things = FILLS[o.props.fill].things; return n !== null && things ? "about " + n.toLocaleString("en") + " " + things : null; },
  handle(o, env) { const r = markerReach(o, env); return r ? { at: centre(o), reach: r } : null; },
  // What stands in it at a spot, as a THING of its own to add (a building of a settlement's plan) — or null.
  // ctx: { masks, ppm } — what is drawn over it, and the zoom it is being looked at.
  partAt: (o, x, y, ctx) => FILLS[o.props.fill].plan ? partOf(o, x, y, ctx) : null,
  // a flight of stairs: +1 up, -1 down, 0 unspecified, null if not stairs (editor/levels.js: takeStairs)
  climb: o => !FILLS[o.props.fill].treads ? null : o.props.goes === "up" ? 1 : o.props.goes === "down" ? -1 : 0,
  // arrival complement of a flight of stairs on a newly added level in direction `dir` (+1 above, -1 below):
  // reverses walk arrow (`flipped`) and flips `goes` ("down" above, "up" below), preserving `across` (row 73)
  complement(o, dir) {
    if (!FILLS[o.props.fill].treads) return null;
    return { geometry: flipped(o.geometry), props: { ...o.props, goes: dir > 0 ? "down" : "up" } };
  },
  // where its stamps stand: inside the outline, right up to it unless its fill keeps them off its edge (`inset`);
  // and the border's own band
  regions(o) {
    const f = FILLS[o.props.fill], ol = outlineOf(o.geometry), b = border(o), rim = b && strokeRegion(b), out = [];
    if (f.stamps) out.push({ id: o.id, owner: o.id, order: o.order, kind: f.kind, bbox: ol.bbox, extent: Math.sqrt(polyArea(ol.pts)), has: (x, y, size) => pointInPoly(ol.pts, x, y) && !(f.stamps.inset && nearPath(ol, x, y, f.stamps.inset * size)), rule: f.stamps, density: o.props.density, spottiness: o.props.spottiness, spotScale: o.props.spotScale, seed: o.props.seed });
    if (rim) out.push(rim);
    return out;
  },
  // what it clears beneath it: its inside, and its border
  mask(o) {
    const over = areaOverwrites(o);
    if (!over.length) return null;
    const ol = outlineOf(o.geometry), b = border(o), rim = b && strokeMask(b);
    return { owner: o.id, order: o.order, overwrites: over, bbox: grown(ol.bbox, reach(o)), ring: ol.pts, test: (x, y, cx, cy, size) => (boxHas(ol.bbox, x, y) && pointInPoly(ol.pts, x, y)) || (rim ? rim.test(x, y, cx, cy, size) : false) };
  },
  // Carved silhouette for subterranean Dyson crosshatching (core/hatch.js)
  carveShape(o) {
    const f = FILLS[o.props.fill];
    if (!f.carve) return null;
    const ol = outlineOf(o.geometry);
    const pts = f.carve === "rock" && f.subterranean ? roughOutline(ol, 1.05, 0.14) : ol.pts;
    return { kind: f.carve, closed: true, pts, bbox: ol.bbox };
  },
  // what is in the air over it on an animated map: what its fill says falls on it (core/fall.js)
  air(o, g) { const f = FILLS[o.props.fill]; if (f.falls) drawFall(outlineOf(o.geometry), f.falls, g); },
  draw: {
    // a border that lies under everything (the ocean)
    under(o, g) { const b = border(o); if (b && strokeUnder(b)) drawStroke(b, g); },
    // outer organic rock rim for caverns, underground pools, magma, chasms, and subterranean lakes
    carve(o, g) {
      const f = FILLS[o.props.fill];
      if (f.carve !== "rock" || !(g.subterranean || f.subterranean)) return;
      const ol = outlineOf(o.geometry), b = ol.bbox, alpha = g.band(Math.hypot(b[2] - b[0], b[3] - b[1]) * g.ppm, 3, 8, Infinity, Infinity);
      if (alpha <= 0) return;
      const pts = roughOutline(ol, 1.05, 0.14);
      g.path(pts, true);
      g.paint({ stroke: "ink", width: Math.max(2.4, 0.34 * g.ppm), alpha, round: true });
    },
    base(o, g) {
      const f = FILLS[o.props.fill], rule = f.base, ol = outlineOf(o.geometry), b = ol.bbox, alpha = g.band(Math.hypot(b[2] - b[0], b[3] - b[1]) * g.ppm, 3, 8, Infinity, Infinity);
      if (alpha <= 0) return;
      const rockEdge = f.carve === "rock" && (g.subterranean || f.subterranean);
      const pts = rockEdge ? roughOutline(ol, 1.05, 0.14) : ol.pts;
      const drawOl = rockEdge ? { ...ol, pts } : ol;
      if (rule) {
        if (rule.under) { g.path(pts, true); g.paint({ fill: rule.under, fillAlpha: alpha }); }
        g.path(pts, true); g.paint({ fill: rule.fill, stroke: rule.stroke, width: rule.width, dash: rule.dash, alpha: alpha * (rule.alpha === undefined ? 1 : rule.alpha), fillAlpha: alpha * (rule.wash === undefined ? 1 : rule.wash) });
      }
      const look = lookFrom(area.states, o.state);
      if (look && look.wash) { g.path(pts, true); g.paint({ fill: look.wash.fill, fillAlpha: alpha * look.wash.alpha }); }
      if (f.shore) drawShore(drawOl, f.shore, g, alpha);   // over its own wash, under whatever is drawn after it (an island)
      if (f.inwardTicks) {
        const t = f.inwardTicks, ticks = ticksOf(drawOl, t.every, t.long, -wayOf(pts), g.view);
        const ta = alpha * g.band(t.every * g.ppm, 2.5, 6, Infinity, Infinity);
        if (ticks.length && ta > 0.01) { g.inside(pts, () => { g.segments(ticks); g.paint({ stroke: "ink", width: Math.max(0.7, Math.min(1.3, 0.07 * g.ppm)), alpha: ta * 0.85, round: true }); }); }
      }
      if (f.plan) paintPlan(o, g, look ? look.alpha : 1);
      if (f.treads) drawTreads(o.geometry.pts, drawOl, f.treads, g, alpha, o.props.goes, !!o.props.across);
      // its stones/flagstones/grit, on its ground and cut to its outline
      if (f.cells) drawCells(f.cells, g, { box: b, near: (x, y, r) => pointInPoly(pts, x, y) || nearPath(ol, x, y, r), clip: draw => g.inside(pts, draw) }, alpha);
      const edge = border(o);
      if (edge && !strokeUnder(edge)) drawStroke(edge, g);
    },
    stamp(o, g) {
      const look = lookFrom(area.states, o.state);
      // an area that has a PLAN shows its plan, not its own stamps (a settlement's buildings are one size: town.js);
      // its border's stay
      const planned = !!planOf(o);
      for (const r of area.regions(o)) if (!(planned && r.id === o.id)) paintFill(r, g, look ? look.alpha : 1);
      const mk = markOf(o);
      if (mk) drawHandle(mk, centre(o), g, across(o));
    }
  }
};
