// core/types.js — the TYPE REGISTRY: everything that can be on a map, one entry each. An entry says how its kind of
// object is validated, bounded, moved, hit and drawn; nothing else in the library or the editor branches on a type.
// A new kind of thing is a new entry.
//   word                         what to call one
//   title(obj, env)              what to call THIS one when it has no name of its own ("Forest", "Road")
//   layerOf(obj, env)            the layer a new one goes on
//   validate(obj, env)           throws MapError on anything that could not be drawn or acted on
//   bounds(obj, env)             [x0, y0, x1, y1] in metres. It may depend on env.ppm only by GROWING as the zoom falls
//                                (a mark of a size on screen): core/spatial.js indexes it by that
//   loose                        optional: true — its bounds are read from MANY other things (a group: its parts), so
//                                the index never keeps it: it is handed to whoever asks, and tested as ever
//   gathers                      optional: true — it is nothing but its parts (a group): a click on one of them picks
//                                it (core/group.js: gatheredOf), and removed in the editor its parts go with it
//   boxReads(obj)                optional: the id of ANOTHER thing its bounds are read from (a name label: its whole),
//                                or undefined — it is indexed afresh when that thing changes
//   translate(geometry, dx, dy)  a NEW geometry (geometry objects are never mutated)
//   scaled(obj, sx, sy, ax, ay)  the changes (as a `set` takes them) that SCALE it about the point (ax, ay), sx across
//                                and sy down: where it is, and the size that is its own (an icon's, a label's)
//   turned(obj, deg, ax, ay)     the changes that TURN it deg degrees clockwise about the point (ax, ay)
//   rides(obj, before, after)    optional: the changes that keep it where it belongs when the thing it is PART OF is
//                                reshaped (its geometry `set`): before, after — that thing as it was and as it is. A door
//                                stays in its wall. null: nothing to do. Not asked when the whole is moved or scaled:
//                                its parts are moved and scaled themselves
//   frame(obj, env)              the box that scaling maps exactly: its outline — not its border, nor its handle
//   stretch                      optional: true — it can be scaled more one way than the other (a shape of points)
//   hit(obj, x, y, tol, env)     is this point on it
//   centre(obj, env)             [x, y]: the one point to say it is AT (an area's middle, halfway along a line)
//   covers(obj, x, y, env)       optional: what of it LIES ON this point, as [{ part, kind, what, word, order }] —
//                                an area's fill inside its outline, its border outside; a line across its width; an
//                                icon over its body. kind/what/word are the table entry's; order: where it lies in
//                                the stack (−Infinity: beneath everything). Exact: no tolerance, no handle.
//   handle(obj, env)             optional: its HANDLE at env's zoom (core/handle.js) — { at: [x, y], reach } in metres —
//                                or null when it has none, or env says no zoom
//   holds(obj)                   optional: what stands in it, in words ("about 35 buildings"), or null
//   handles(obj) / withHandle / edge / withPoint / withoutPoint / path   optional: a shape of points (types/points.js)
//   length(obj) / lengthWord     optional: how long it is in metres along its drawn path (round it, when it is closed),
//                                and what that is called ("Length", "Outline"). Live: worked out, never stored
//   way(obj)                     optional: is it a way to TRAVEL along (core/roads.js) — { path, width (metres), pace
//                                (its share of a road's speed), drawnAt (metres per sheet unit it was drawn at) } — or null
//   regions(obj)                 optional: where its live fill stands (core/fill.js)
//   mask(obj)                    optional: what it clears beneath it, or null — { owner, order, overwrites: [kinds],
//                                bbox, test(x, y, cx, cy, size) }; ring: its outline, when a wash can be cut along
//                                it; sheet: true — on the sheet it clears only while it is itself drawn there
//   marker(obj)                  optional: the kind of marker it is (MARKERS), or null (core/markers.js)
//   nameAs(obj, env)             optional: how its name is written on the sheet — { style (LABELS), x, y, above } —
//                                the spot, and whether the name stands above that spot or on it (core/names.js).
//                                A type without it is not a thing that is named (a label).
//   bound(obj) / apart(obj, env) optional: is it nothing without the whole it is part of (a name label) — it is then
//                                removed with its whole; and what it is when taken from it (copied alone), or null
//   states: { state: how }       what has happened to it and how that is DRAWN (STATES, core/states.js): how — the
//                                type's own words for its draw functions (a wash, an alpha, struck through) — or
//                                null for a state its things are offered and that is not drawn
//   takes(obj)                   optional: the states THIS one is offered, when not all of `states` (a marker's kind says)
//   draw: { pass: fn(obj, g) }   what it paints in each pass (PASSES), on a painter g (view/painter.js)
// env: { icons, doc?, ppm? } — doc: the document the object is in; a type that reads another object needs it (a
// name label reads the name of its whole). Whoever has the document hands it on (inDoc).
import { area } from "./types/area.js";
import { stamp } from "./types/stamp.js";
import { line } from "./types/line.js";
import { label } from "./types/label.js";
import { region } from "./types/region.js";
import { group } from "./types/group.js";
import { lookFrom } from "./states.js";
import { must } from "./errors.js";

export const TYPES = { area, line, stamp, label, region, group };
// env, with the document the objects asked about are in
export const inDoc = (env, doc) => env && env.doc === doc ? env : { ...env, doc };

// The passes of one frame, back to front. An object paints in the passes its entry names; within a pass objects go
// in `order`. So a wash never covers a stamp and a name is never under a tree, whatever order things were made in.
// Areas and lines share the base pass: one stack, in which a thing raised above another covers it and clears it.
// `under` is beneath every stack (an ocean round an island: BORDERS): nothing is stacked by what it paints there.
// `carve` is the subterranean rock-rim & Dyson crosshatch pass beneath `base`: nothing is stacked by what it paints there.
// `lore` is the story laid over the country (a region's tint): over the stamps, under the names.
export const PASSES = ["under", "carve", "base", "stamp", "lore", "label"];
// the pass a type's things are stacked in: the first they paint in, `under` and `carve` aside
export const stackOf = type => Math.min(...Object.keys(TYPES[type].draw).filter(p => p !== "under" && p !== "carve").map(p => PASSES.indexOf(p)));

export function typeOf(obj) {
  must(obj && Object.hasOwn(TYPES, obj.type), "unknown object type", { type: obj && obj.type, known: Object.keys(TYPES) });
  return TYPES[obj.type];
}

// how long a thing is, in metres, along the path it is drawn on — or null: it is not a shape of points (an icon, a label)
export const lengthOf = obj => { const e = typeOf(obj); return e.length ? e.length(obj) : null; };

// the states a thing is offered (what can happen to one of its kind), in the order they are offered
export const statesOf = obj => { const e = typeOf(obj); return e.takes ? e.takes(obj) : Object.keys(e.states); };
// how it looks for what has happened to it (core/states.js: lookFrom), or null: it looks as it is
export const lookOf = obj => lookFrom(typeOf(obj).states, obj.state);
