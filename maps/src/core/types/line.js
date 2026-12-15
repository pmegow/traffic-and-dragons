// core/types/line.js — a LINE: a river, a road, a wall, or a line of trees — a stroke (core/stroke.js) along its points.
//   geometry { pts, straight? } in metres
//   props { style (LINES), width?, density?, spottiness?, spotScale?, seed?, overwrites?, border? }   seed: which deal of its stamps (core/fill.js)
//   border: { style (BORDERS), width (metres) } — as an area's: the style laid along BOTH sides of the line, outside
//   the line's own width, each side `width` wide. It clears what the line clears; the style `none` draws nothing — a
//   river's bank, kept clear of a town's houses.
//   scale: metres per sheet unit, set from the zoom the line was drawn at. Its width is props.width (metres) when its
//   author said one; else its style's REAL width (LINES: real — a road, a wall of a building); else the style's ink at
//   that scale (width × scale metres: a river). A style with a real width and a SIGN is drawn far out as its ink at
//   that scale (core/stroke.js).
// A line follows an area's rules: it has an order among the areas and lines, and clears the kinds it overwrites
// from what lies beneath it.
import { LINES, FILLS } from "../tables.js";
import { must, isNum, isShare, isSeed } from "../errors.js";
import { curveOf, besideOf, nearPath, grown, lengthsOf, alongPath } from "../outline.js";
import { paintFill } from "../fill.js";
import { isSpotScale, SPOT_SCALE } from "../spotty.js";
import { strokeWidth, strokeSign, drawStroke, drawCarveStroke, strokeRegion, strokeMask, strokeCovers, strokeReach } from "../stroke.js";
import { points, validPoints } from "./points.js";
import { validBorder } from "./border.js";

const widthOf = o => strokeWidth(o.props.style, o.scale, o.props.width);
const stroke = o => ({ id: o.id, owner: o.id, order: o.order, path: curveOf(o.geometry), style: o.props.style, width: widthOf(o), sign: strokeSign(o.props.style, o.scale), density: o.props.density, spottiness: o.props.spottiness, spotScale: o.props.spotScale, seed: o.props.seed, overwrites: o.props.overwrites });

// ITS BORDER (the owner, 2026-12-08: "we need to add 'border' to them same as polygons").
// how far from its path the line and its border go, metres
const reach = o => widthOf(o) / 2 + (o.props.border ? o.props.border.width : 0);
// the line and its border as ONE stroke along the line, of a style: where it is, by how far a point is from the path —
// what is clicked, what is cleared, what the country is there. (Right also where the line doubles back on itself.)
const band = (o, style) => ({ ...stroke(o), style, width: reach(o) * 2 });
// the border as it is DRAWN and where its stamps stand: a stroke along each side, down the middle of its band — the
// line pushed out to there (core/outline.js: besideOf). A side with no room for it (the inside of a hairpin) has none.
const sides = o => {
  const b = o.props.border;
  if (!b) return [];
  const path = curveOf(o.geometry), d = (widthOf(o) + b.width) / 2;
  return [["left", d], ["right", -d]].map(([word, by]) => ({ id: o.id + "/border/" + word, owner: o.id, order: o.order, path: besideOf(path, by), style: b.style, width: b.width, seed: o.props.seed })).filter(s => s.path.pts.length > 1);
};

export const line = {
  word: "line",
  states: {},
  shape: { geometry: ["pts", "straight"], props: ["style", "width", "density", "spottiness", "spotScale", "seed", "overwrites", "border"] },
  title: o => LINES[o.props.style].word,
  layerOf: o => LINES[o.props.style].layer,
  validate(o) {
    validPoints(o, 2, "a line needs at least two points");
    must(Object.hasOwn(LINES, o.props.style), "unknown line style", { id: o.id, style: o.props.style, known: Object.keys(LINES) });
    must(isNum(o.scale) && o.scale > 0, "a line needs a scale (metres per sheet unit)", { id: o.id, scale: o.scale });
    must(o.props.width === undefined || (isNum(o.props.width) && o.props.width > 0), "a line's width is a positive number of metres", { id: o.id, width: o.props.width });
    for (const key of ["density", "spottiness"]) must(o.props[key] === undefined || isShare(o.props[key]), key + " is a number from 0 to 1", { id: o.id, [key]: o.props[key] });
    must(o.props.spotScale === undefined || isSpotScale(o.props.spotScale), "a spot size is a number from " + SPOT_SCALE.min + " to " + SPOT_SCALE.max, { id: o.id, spotScale: o.props.spotScale });
    must(o.props.seed === undefined || isSeed(o.props.seed), "a seed is a whole number from 0", { id: o.id, seed: o.props.seed });
    must(o.props.overwrites === undefined || (Array.isArray(o.props.overwrites) && o.props.overwrites.every(k => typeof k === "string")), "overwrites is a list of kinds", { id: o.id });
    validBorder(o);
  },
  bounds: o => grown(curveOf(o.geometry).bbox, Math.max(strokeReach(stroke(o)), reach(o))),
  centre(o) { const path = curveOf(o.geometry); return alongPath(path, lengthsOf(path).at(-1) / 2); },
  ...points(2, false),
  hit(o, x, y, tol) { return nearPath(curveOf(o.geometry), x, y, tol + reach(o)); },
  nameAs(o) { const [x, y] = line.centre(o); return { style: LINES[o.props.style].label || "italic", x, y, above: true }; },
  // on the line it is the line; on its border, the border's style
  covers(o, x, y) {
    const own = strokeCovers(stroke(o), x, y).map(c => ({ part: "line", ...c })), b = o.props.border;
    return own.length || !b ? own : strokeCovers(band(o, b.style), x, y).map(c => ({ part: "border", ...c }));
  },
  width: widthOf,
  // a way to TRAVEL along (LINES: pace — a road, a track), as core/roads.js reads it; null: nobody travels a wall
  way: o => LINES[o.props.style].pace ? { path: curveOf(o.geometry), width: widthOf(o), pace: LINES[o.props.style].pace, drawnAt: o.scale } : null,
  regions: o => [stroke(o), ...sides(o)].map(strokeRegion).filter(Boolean),
  // Carved silhouette for subterranean Dyson crosshatching (core/hatch.js)
  carveShape(o) {
    const st = LINES[o.props.style];
    const kind = st.carve || (st.body && FILLS[st.body] && FILLS[st.body].carve);
    if (!kind) return null;
    const path = curveOf(o.geometry), width = widthOf(o);
    return { kind, closed: false, path, width, bbox: grown(path.bbox, width / 2) };
  },
  // what it clears beneath it: under itself, and under its border
  mask: o => strokeMask(band(o, o.props.style)),
  draw: {
    carve(o, g) { drawCarveStroke(stroke(o), g); },
    // its border first: the line lies over it (a river's water over the foot of its quay)
    base(o, g) { for (const s of sides(o)) drawStroke(s, g); drawStroke(stroke(o), g); },
    stamp(o, g) { for (const r of line.regions(o)) paintFill(r, g); }
  }
};
