// editor/places.js — dropping a PLACE (PLACES) on the map: the settlement at its true footprint. Its marker (the
// bullseye every settlement wears at its middle) is what shows when the footprint is too small to see.
import { PLACES, FILLS, placeArea, outlineOf, cellOf, TYPES } from "../core/index.js";
import { metres } from "./dom.js";
import { make } from "./names.js";

const SEEN_PX = 48;   // a footprint narrower than this on screen is said to be too small to shape from here

// the radius of a place's footprint in metres, before it is dropped (for the ghost under the pointer)
export function radiusOf(key) {
  const p = PLACES[key], rule = FILLS[p.fill].stamps;
  return Math.sqrt(p.buildings * cellOf(rule, undefined, rule.min) ** 2 / Math.PI);
}

export function dropPlace(app, key, x, y) {
  const p = PLACES[key];
  const id = make(app, placeArea(app.store.doc, app.env, key, x, y));
  const o = app.store.doc.objects[id], b = outlineOf(o.geometry).bbox, across = Math.max(b[2] - b[0], b[3] - b[1]);
  const small = across * app.cam.ppm < SEEN_PX;
  app.pick(id);
  app.status(p.word + ": about " + TYPES.area.count(o) + " buildings, " + metres(across) + " across." + (small ? " Too small to see from here: its bullseye marks it. Press F to zoom to it." : " Drag its points to shape it."));
}
