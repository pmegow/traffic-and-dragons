// core/types/region.js — a LORE REGION (TODO row 12): a polygon that says what a stretch of country IS for the story —
// a kingdom's territory, an encounter zone, a hazard, a plot, a safe zone (LORE). It lies OVER the country: it changes
// nothing of the land, the woods or the roads under it.
//   geometry { pts: [[x, y] …], straight? } in metres
//   props { kind (LORE), faction?, colour? (TINTS), encounters?: [{ what, weight }], overwrites?: [lore kinds] }
// Its name and the GM's notes on it are every thing's (meta). Regions overlap and blend; one that OVERWRITES a kind
// clears that kind from the regions beneath it — a chapel that is safe from the haunted wood round it (core/lore.js).
// It is drawn as a tint of its colour, highly transparent, cut out where a region above it clears it. Data only: an
// encounter is words and a weight; nothing here rolls dice.
import { LORE, TINTS } from "../tables.js";
import { must, isNum } from "../errors.js";
import { pointInPoly, boxHas, boxesMeet, polyCentre } from "../geom.js";
import { outlineOf, nearPath } from "../outline.js";
import { points, validPoints } from "./points.js";

export const MAX_WORDS = 80, MAX_ENCOUNTERS = 60;
const WASH = 0.11;                                    // how strong the tint is: the country shows through it
const EDGE = { width: 1.3, dash: [7, 4], alpha: 0.8 };   // its outline, in its colour, screen pixels

export const regionOverwrites = o => o.props.overwrites || LORE[o.props.kind].overwrites;
const centre = o => { const ol = outlineOf(o.geometry); return ol.centre || (ol.centre = polyCentre(ol.pts)); };
const inside = (ol, x, y) => boxHas(ol.bbox, x, y) && pointInPoly(ol.pts, x, y);
const words = v => typeof v === "string" && v.trim().length > 0 && v.length <= MAX_WORDS;
const isEncounter = e => e !== null && typeof e === "object" && !Array.isArray(e) && Object.keys(e).every(k => k === "what" || k === "weight") && words(e.what) && isNum(e.weight) && e.weight > 0;

export const region = {
  word: "region",
  states: {},
  shape: { geometry: ["pts", "straight"], props: ["kind", "faction", "colour", "encounters", "overwrites"] },
  title: o => LORE[o.props.kind].word,
  layerOf: () => "lore",
  validate(o) {
    validPoints(o, 3, "a region needs at least three points");
    const p = o.props;
    must(Object.hasOwn(LORE, p.kind), "unknown kind of region", { id: o.id, kind: p.kind, known: Object.keys(LORE) });
    must(p.colour === undefined || Object.hasOwn(TINTS, p.colour), "unknown colour for a region", { id: o.id, colour: p.colour, known: Object.keys(TINTS) });
    must(p.faction === undefined || words(p.faction), "a region's faction is 1 to " + MAX_WORDS + " characters", { id: o.id, faction: p.faction });
    must(p.encounters === undefined || (Array.isArray(p.encounters) && p.encounters.length > 0 && p.encounters.length <= MAX_ENCOUNTERS && p.encounters.every(isEncounter)),
      "a region's encounters are a list of { what, weight } and nothing else: what it is in 1 to " + MAX_WORDS + " characters, and a weight above zero (no list at all when there are none)", { id: o.id, encounters: p.encounters });
    must(p.overwrites === undefined || (Array.isArray(p.overwrites) && p.overwrites.every(k => Object.hasOwn(LORE, k))), "a region overwrites a list of lore kinds", { id: o.id, overwrites: p.overwrites, known: Object.keys(LORE) });
  },
  bounds: o => outlineOf(o.geometry).bbox,
  centre,
  ...points(3, true),
  // It is picked by its EDGE: it lies over a whole country, and a click inside it is a click on what is there.
  hit: (o, x, y, tol) => nearPath(outlineOf(o.geometry), x, y, tol),
  nameAs(o) { const [x, y] = centre(o); return { style: "italic", x, y, above: false }; },
  covers(o, x, y) {
    return inside(outlineOf(o.geometry), x, y) ? [{ part: "region", kind: o.props.kind, what: o.props.kind, word: LORE[o.props.kind].word, order: o.order }] : [];
  },
  // what it clears beneath it: lore kinds, inside its outline. `ring`: that outline, for whatever cuts a tint along
  // it; `sheet`: it clears on the sheet only while it is itself drawn there (a hole in a tint, cut by something
  // that is not shown, would give that thing away).
  mask(o) {
    const over = regionOverwrites(o);
    if (!over.length) return null;
    const ol = outlineOf(o.geometry);
    return { owner: o.id, order: o.order, overwrites: over, bbox: ol.bbox, ring: ol.pts, sheet: true, test: (x, y) => inside(ol, x, y) };
  },
  draw: {
    lore(o, g) {
      const ol = outlineOf(o.geometry), b = ol.bbox, alpha = g.band(Math.hypot(b[2] - b[0], b[3] - b[1]) * g.ppm, 6, 16, Infinity, Infinity);
      if (alpha <= 0) return;
      const tint = o.props.colour || LORE[o.props.kind].colour;
      const wash = () => { g.path(ol.pts, true); g.paint({ fill: tint, fillAlpha: alpha * WASH }); };
      // its tint is kept only outside every region above it that clears its kind
      const cutters = g.masks.filter(m => m.ring && m.owner !== o.id && m.order > o.order && m.overwrites.includes(o.props.kind) && boxesMeet(m.bbox, b));
      cutters.reduce((draw, m) => () => g.outside(m.ring, draw), wash)();
      g.path(ol.pts, true); g.paint({ stroke: tint, width: EDGE.width, dash: EDGE.dash, alpha: alpha * EDGE.alpha });
    }
  }
};
