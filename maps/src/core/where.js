// core/where.js — WHERE, the way a table says it: not in coordinates but from a place — "how far from Ashfall to
// Small Town", "a kilometre west of Ashfall". The map's metres (x east, y south) are what these are worked out in;
// nobody asking has to know them. No DOM.
// WHO is asked about: a place's name ("Ashfall", however it is typed), any thing's id ("o6"), or a point { x, y }.
import { TYPES, inDoc } from "./types.js";
import { listPlaces, secretsOf } from "./list.js";
import { must, isNum } from "./errors.js";

// The compass: sixteen points, clockwise from north, as they are written short. A bearing is degrees from north,
// clockwise (east 90, south 180, west 270); north is up the sheet.
export const COMPASS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
const WORDS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];   // the eight a person says
const turned = deg => ((deg % 360) + 360) % 360;
// a way to go, said as a number of degrees or as a compass point ("W", "west", "north-east", "NNE") → degrees
function bearingOf(toward) {
  if (isNum(toward)) return turned(toward);
  must(typeof toward === "string", "a direction is a compass point or a number of degrees from north", { toward });
  const short = toward.trim().toLowerCase().replace(/north/g, "n").replace(/south/g, "s").replace(/east/g, "e").replace(/west/g, "w").replace(/[\s-]/g, "").toUpperCase();
  const at = COMPASS.indexOf(short);
  must(at >= 0, "not a compass point", { toward, known: COMPASS });
  return at * 22.5;
}

// WHERE someone or something is: → { x, y, id, name } (id and name null for a bare point).
// opts.gm === false: what is the GM's alone cannot be asked for.
export function spotOf(doc, env, who, opts = {}) {
  if (who && typeof who === "object") {
    must(isNum(who.x) && isNum(who.y), "a point is { x, y } in metres", { point: who });
    return { x: who.x, y: who.y, id: null, name: null };
  }
  must(typeof who === "string" && who.trim(), "a place is asked for by its name, its id, or as a point { x, y }", { who });
  const hidden = opts.gm === false ? secretsOf(doc) : () => false;
  const at = o => { const [x, y] = TYPES[o.type].centre(o, inDoc(env, doc)); return { x, y, id: o.id, name: o.meta.name || null }; };
  const said = who.trim().toLowerCase(), named = listPlaces(doc, env, opts).filter(p => p.name.trim().toLowerCase() === said);
  if (named.length === 1) return at(doc.objects[named[0].id]);
  must(named.length < 2, "more than one place has this name: ask for one by its id", { name: who, ids: named.map(p => p.id) });
  if (Object.hasOwn(doc.objects, who) && !hidden(doc.objects[who])) return at(doc.objects[who]);
  const labels = Object.values(doc.objects).filter(o => o.type === "label" && !hidden(o) && typeof o.props.text === "string" && o.props.text.trim().toLowerCase() === said).map(o => o.id);
  must(!labels.length, "this is a label on the map, not a place: make the label part of the thing it names (drag it onto the thing in the outliner), or give the thing that name, and it can be asked for", { name: who, labels });
  must(false, "no place has this name", { name: who, places: listPlaces(doc, env, opts).map(p => p.name) });
}

// How far it is from one to the other, in a straight line, and which way: → { metres, bearing, toward, from, to }.
// A thing is at its centre (an area's middle), so two towns are measured middle to middle. bearing: degrees from
// north; toward: the nearest of the eight points, in words. Both null when the two are the same spot.
export function between(doc, env, from, to, opts = {}) {
  const a = spotOf(doc, env, from, opts), b = spotOf(doc, env, to, opts), dx = b.x - a.x, dy = b.y - a.y, metres = Math.hypot(dx, dy);
  const bearing = metres ? turned(Math.atan2(dx, -dy) * 180 / Math.PI) : null;
  return { metres, bearing, toward: metres ? WORDS[Math.round(bearing / 45) % 8] : null, from: a, to: b };
}

// The point `metres` from someone, `toward` a compass point or a bearing: → { x, y }.
export function pointFrom(doc, env, from, toward, metres, opts = {}) {
  const a = spotOf(doc, env, from, opts), turn = bearingOf(toward) * Math.PI / 180;
  must(isNum(metres) && metres >= 0, "a distance is a number of metres, not below zero", { metres });
  return { x: a.x + Math.sin(turn) * metres, y: a.y - Math.cos(turn) * metres };
}
