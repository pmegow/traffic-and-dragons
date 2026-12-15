// core/types/label.js — a LABEL: words written on the map. geometry { x, y } is the middle of its baseline;
// props { text?, style } (LABELS); scale is metres per sheet unit, so the words are a real size and fade by their band.
// A label with NO TEXT OF ITS OWN is a NAME LABEL: it is part of a thing and says what that thing is called
// (meta.name) — so a thing has one name, and the map cannot say another (core/names.js). It needs the document to be
// read (env.doc, or the painter's): a name label asked for its words without one refuses, it does not guess.
import { turnAbout, NOWHERE } from "../geom.js";
import { LABELS } from "../tables.js";
import { must, isNum } from "../errors.js";

export const MAX_TEXT = 80;
// is it the name of the thing it is part of
const bound = o => o.props.text === undefined;
// what it says: its own text, or the name of its whole — "" when that has none. src: an env or a painter ({ doc })
function said(o, src) {
  if (!bound(o)) return o.props.text;
  must(src && src.doc, "a name label is read with the document it is in (env.doc)", { id: o.id });
  const whole = src.doc.objects[o.parent];
  return (whole && whole.meta.name) || "";
}
// THE BAND of a label: its letters fade in between the first two heights in screen pixels and out between the last
// two — a region's name is not written across a town, nor a house's across the region.
const BAND = [4.5, 7.5, 110, 220];
const shown = said;   // as it is written: no style puts a name in capitals (format 12)
// a width without a canvas (the library runs in Node too): close enough for a hit box. A banner's tails count.
const TAIL = 0.75;
// A label that says NOTHING — the name label of a thing with no name — is nowhere: nothing is drawn for it, so no box
// is drawn round it, the box round a selection is not stretched to it and a dragged box does not catch it (the owner,
// 2026-12-10: "let's hide the name of an object until it has a name").
function box(o, env) {
  if (shown(o, env) === "") return NOWHERE;
  const st = LABELS[o.props.style], h = st.size * o.scale, w = (shown(o, env).length * (st.size * 0.56 + (st.spacing || 0)) + st.size * (st.back === "banner" ? 1 + TAIL * 2 : 1)) * o.scale;
  return [o.geometry.x - w / 2, o.geometry.y - h * 1.1, o.geometry.x + w / 2, o.geometry.y + h * 0.5];
}
export const label = {
  word: "label",
  states: {},
  shape: { geometry: ["x", "y"], props: ["text", "style"] },
  title: (o, env) => { const text = said(o, env); return text ? "“" + text + "”" : "(a name not yet given)"; },
  layerOf: () => "labels",
  validate(o) {
    must(o.geometry && isNum(o.geometry.x) && isNum(o.geometry.y), "a label needs a spot { x, y }", { id: o.id });
    if (bound(o)) must(o.parent !== undefined, "a label with no text of its own is the name of the thing it is part of: it must be part of one", { id: o.id });
    else must(typeof o.props.text === "string" && o.props.text.trim().length > 0 && o.props.text.length <= MAX_TEXT, "a label's text is 1 to " + MAX_TEXT + " characters", { id: o.id, text: o.props.text });
    must(Object.hasOwn(LABELS, o.props.style), "unknown label style", { id: o.id, style: o.props.style, known: Object.keys(LABELS) });
    must(isNum(o.scale) && o.scale > 0, "a label needs a scale (metres per sheet unit)", { id: o.id, scale: o.scale });
  },
  bounds: box,
  boxReads: o => bound(o) ? o.parent : undefined,   // a name label is as wide as the name of its whole
  centre: o => [o.geometry.x, o.geometry.y],
  translate: (g, dx, dy) => ({ x: g.x + dx, y: g.y + dy }),
  // SCALED: its spot goes, and its letters by as much as the AREA of the pull (words are not stretched)
  scaled: (o, sx, sy, ax, ay) => ({ geometry: { x: ax + (o.geometry.x - ax) * sx, y: ay + (o.geometry.y - ay) * sy }, scale: o.scale * Math.sqrt(sx * sy) }),
  // TURNED: its spot goes round; its words stay level (a name is read the way the sheet is held)
  turned(o, deg, ax, ay) { const [x, y] = turnAbout(deg, ax, ay)(o.geometry.x, o.geometry.y); return { geometry: { ...o.geometry, x, y } }; },
  frame: box,
  // a label that says nothing (the name label of a thing with no name) is not there to click — nor is one whose
  // letters are too small or too large to be drawn at the zoom of the click (env.ppm, when whoever asks has one)
  hit(o, x, y, tol, env) {
    const b = box(o, env), px = env && env.ppm ? LABELS[o.props.style].size * o.scale * env.ppm : null;
    if (said(o, env) === "" || (px !== null && (px <= BAND[0] || px >= BAND[3]))) return false;
    return x >= b[0] - tol && x <= b[2] + tol && y >= b[1] - tol && y <= b[3] + tol;
  },
  bound,
  said,
  // as it stands when taken from its whole (copied without it): a label of its own with the words it showed, or
  // null when it showed none
  apart(o, env) { const text = said(o, env); return text ? { ...o, props: { ...o.props, text } } : null; },
  draw: {
    label(o, g) {
      const st = LABELS[o.props.style], px = st.size * o.scale * g.ppm, alpha = g.band(px, ...BAND), text = shown(o, g);
      if (text && alpha > 0.01) g.text(text, o.geometry.x, o.geometry.y, px, st, alpha);
    }
  }
};
