// core/places.js — a PLACE ready-made (PLACES): the area a settlement of so many buildings takes up.
// The footprint comes from the fill itself — the ground one building has to itself at its real size — so what is
// dropped shows the number of buildings it is named for when the map is zoomed in to them: in its PLAN (core/town.js)
// when its fill has one, else in its stamps.
import { PLACES, FILLS } from "./tables.js";
import { cellOf, fillStamps } from "./fill.js";
import { outlineOf } from "./outline.js";
import { polyArea, smoothPath } from "./geom.js";
import { area } from "./types/area.js";
import { planOf } from "./town.js";
import { must } from "./errors.js";

// a rough ring of n points round (x, y) whose drawn outline encloses `want` square metres
function ring(x, y, want, n, phase) {
  const raw = Array.from({ length: n }, (_, k) => {
    const a = k / n * Math.PI * 2 + phase, r = 1 + 0.09 * Math.sin(a * 3 + phase) + 0.06 * Math.cos(a * 5 - phase * 2);
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
  const k = Math.sqrt(want / polyArea(smoothPath(raw, true)));
  return raw.map(p => [Math.round((x + p[0] * k) * 100) / 100, Math.round((y + p[1] * k) * 100) / 100]);
}

// how many buildings an area shows close in: those of its plan, or its stamps at their real size
function shown(o, rule, env) {
  const plan = planOf(o);
  return plan ? plan.buildings.length : area.regions(o).reduce((sum, r) => sum + fillStamps(r, rule.min, outlineOf(o.geometry).bbox, [], env.icons).length, 0);
}
// The object to add for a place at (x, y): { type: "area", geometry, props }. Which buildings stand in an area is
// dealt from its id and its outline, so a few outlines are tried — turned, then a little larger or smaller — and the
// one that shows the wanted number is kept. (The id is the one the document deals next: add it first in its batch.)
export function placeArea(doc, env, key, x, y) {
  must(Object.hasOwn(PLACES, key), "unknown place", { place: key, known: Object.keys(PLACES) });
  const p = PLACES[key], rule = FILLS[p.fill].stamps, want = p.buildings * cellOf(rule, undefined, rule.min) ** 2;
  let best = null;
  for (let attempt = 0, size = 1; attempt < 32 && !(best && best.miss === 0); attempt++) {
    const geometry = { pts: ring(x, y, want * size, p.points, attempt * 1.3) };
    const o = { id: "o" + doc.nextId, type: "area", order: doc.nextOrder, geometry, props: { fill: p.fill }, state: {}, meta: {} };
    const n = shown(o, rule, env);
    if (!best || Math.abs(n - p.buildings) < best.miss) best = { miss: Math.abs(n - p.buildings), geometry };
    size *= Math.sqrt(p.buildings / Math.max(n, 1)) ** 0.5;   // too few: a little more ground next time
  }
  return { type: "area", geometry: best.geometry, props: { fill: p.fill } };
}
