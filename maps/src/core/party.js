// core/party.js — "THE PARTY IS HERE" (TODO row 15): the operations that move the party's marker to a place and say
// so in the session log. The party is the map's party marker (core/markers.js). No DOM.
import { TYPES, inDoc } from "./types.js";
import { markersOf } from "./markers.js";
import { spotOf } from "./where.js";
import { environmentAt } from "./environment.js";
import { revealLosOps } from "./los.js";
import { nameThen } from "./log.js";
import { must } from "./errors.js";

// → the operations, to apply as ONE batch (one undo takes the arrival back):
//   the party's marker is moved to the spot (what is part of it — its name — goes with it);
//   the log is told where it is: "is at Ashfall" for a thing that was asked for, "is in Greywood" for a bare point
//   inside a named place (the innermost), "has moved on" for a point that is in none;
//   and that place, if the party was never there, is now `visited` (which the log is told too).
// where: a place's name, a thing's id, or a point { x, y } (core/where.js).
// The party goes to the SHEET of the place it goes to (core/levels.js) — for a bare point, the sheet opts.level
// names (null: the surface), or, not said, the one the party is on.
// opts.party: the id of the party marker — needed only when the map has more than one.
export function partyHere(doc, env, where, opts = {}) {
  env = inDoc(env, doc);
  const parties = markersOf(doc, env, { kind: "party" }).map(m => m.id);
  must(parties.length > 0, "there is no party on this map: place a party marker first");
  must(opts.party !== undefined || parties.length === 1, "there is more than one party on this map: say which one is meant", { parties });
  const id = opts.party === undefined ? parties[0] : opts.party;
  must(parties.includes(id), "this is not a party marker", { id, parties });
  const party = doc.objects[id], spot = spotOf(doc, env, where), [x, y] = TYPES[party.type].centre(party);
  let place = spot.id === null || spot.id === id ? null : doc.objects[spot.id], note = place ? "is at " + nameThen(doc, env, place) : "has moved on";
  const now = party.level === undefined ? null : party.level, level = place ? (place.level === undefined ? null : place.level) : opts.level === undefined ? now : opts.level;
  if (!place && spot.id === null) {
    const within = environmentAt(doc, env, { x: spot.x, y: spot.y }, { level }).within.filter(p => p.id !== id);
    if (within.length) { place = doc.objects[within[0].id]; note = "is in " + within[0].name; }
  }
  const fogOps = opts.revealLos
    ? revealLosOps(doc, env, [spot.x, spot.y], { level, radius: opts.sightRadius }).ops
    : [];
  return [
    ...(level === now ? [] : [{ op: "shift", id, level }]),
    { op: "move", id, dx: spot.x - x, dy: spot.y - y },
    { op: "say", id, note },
    ...(place && !place.state.visited ? [{ op: "set", id: place.id, changes: { "state.visited": true } }] : []),
    ...fogOps
  ];
}
