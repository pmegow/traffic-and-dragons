// core/plan.js — FLOOR PLANS (TODO row 16), in the old ink: a ROOM is an area of floor (FILLS.floor), its WALLS are
// ink at their real width, a DOOR is a placed icon lying in a wall. Nothing here is a new kind of object: a room is
// an area, a wall is its border (or a line) of the solid `masonry` style, which lies ON the room's outline — or the ink of the building (FILLS.building)
// the room was laid on, "the walls are the ink between the floors" — and a door is a stamp, turned along its wall,
// that paints its own gap. This file is what MAKES them: a room from two corners, the spot in a wall a door goes.
// No DOM.
import { FILLS, BORDERS, LINES } from "./tables.js";
import { outlineOf, curveOf, besideOf } from "./outline.js";
import { strokeWidth } from "./stroke.js";
import { must, isPoint } from "./errors.js";
import { sheetOf } from "./levels.js";
import { near } from "./spatial.js";
import { boxHas, pointInPoly, wholeTurn } from "./geom.js";

// WHAT GOES IN A WALL: each is an icon that lays its own gap over the wall's ink, so no hole is cut for it. Another
// thing in a wall (an arrow slit, a grille) is another entry here and its icon.
// `clear(state)`: whether one sees through it as it stands — a door only when it is open (a door that is not open is
// shut: STATES.open), a window always. What looks along a wall's line (core/camera-view.js) asks this.
export const OPENINGS = {
  door: { word: "Door", icon: "plan.door", clear: state => state.open === true },
  window: { word: "Window", icon: "plan.window", clear: () => true }
};
// wall: how thick a new room's walls are, metres; door, window: the icons a new door and a new window are
export const PLAN = { wall: 0.2, door: OPENINGS.door.icon, window: OPENINGS.window.icon };

// the floors: what a room can be flooded with (excludes organic natural caverns, drawn with Area)
export const FLOORS = Object.fromEntries(Object.entries(FILLS).filter(([, f]) => f.kind === "floor" && f.room !== false));

// A room from two opposite corners: a floor with four straight edges and — unless opts.walls is false (it lies on a
// building, whose ink is its walls) — a wall round it, opts.wall metres thick. opts.grid: the corners are moved to
// the nearest whole step of this many metres. opts.fill: which floor it is (FILLS of kind "floor": a room, a flight of
// stairs); a room when not said. → the object, to `add`.
export function roomObject(a, b, opts = {}) {
  must(isPoint(a) && isPoint(b), "a room is drawn from one corner [x, y] to the opposite one", { from: a, to: b });
  const snap = v => opts.grid ? Math.round(v / opts.grid) * opts.grid : v;
  const x0 = Math.min(snap(a[0]), snap(b[0])), x1 = Math.max(snap(a[0]), snap(b[0])), y0 = Math.min(snap(a[1]), snap(b[1])), y1 = Math.max(snap(a[1]), snap(b[1]));
  must(x1 > x0 && y1 > y0, "a room of no size: drag from one corner to the opposite one", { from: [x0, y0], to: [x1, y1] });
  const border = opts.walls === false ? {} : { border: { style: "masonry", width: opts.wall || PLAN.wall } }, fill = opts.fill || "floor";
  must(Object.hasOwn(FLOORS, fill), "the Room tool lays a floor: a room, or a flight of stairs", { fill, floors: Object.keys(FLOORS) });
  return { type: "area", geometry: { pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], straight: true }, props: { fill, ...border } };
}

// THE ROOM a spot is in: the uppermost floor (a room, a flight of stairs) of this sheet that has the spot inside its
// outline → its id, or null. What is put down there is made part of it (the editor's Brush), so it goes where its
// room goes and is removed with it (the owner, 2026-12-09).
export function roomAt(doc, x, y, env) {
  let best = null;
  for (const o of near(doc, [x, y, x, y], env)) {
    if (o.type !== "area" || FILLS[o.props.fill].kind !== "floor" || (best && o.order < best.order)) continue;
    const ol = outlineOf(o.geometry);
    if (boxHas(ol.bbox, x, y) && pointInPoly(ol.pts, x, y)) best = o;
  }
  return best && best.id;
}

// The WALLS of a map, as the stretches a door can lie in: → [{ id, a, b, inward }]
//   a, b: the ends of the stretch along the wall's MIDDLE; inward: the unit vector from the wall into the room it is
//   the wall of — or null for a wall that stands free (a line of masonry): a door in it faces whoever puts it there.
// A room's wall is its border when that is solid — the room's outline is then the wall's middle — and otherwise the
// ink it lies in: half a wall out from its edge.
// Of one sheet (core/levels.js): a door goes in a wall of the floor it is on.
export function wallsOf(doc, box, env) {
  const list = box ? near(doc, box, env) : Object.values(sheetOf(doc).objects);
  return list.flatMap(wallsOfThing);
}
// the walls of ONE thing (none, when it is neither a masonry room, a masonry corridor, nor a line of masonry);
// `edge`: which of its edges each is
function wallsOfThing(o) {
  const out = [];
  if (o.type === "area" && FILLS[o.props.fill].kind === "floor" && FILLS[o.props.fill].carve !== "rock") {
    const pts = outlineOf(o.geometry).pts, b = o.props.border, half = b && BORDERS[b.style].solid ? 0 : PLAN.wall / 2;
    let twice = 0;
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; twice += p[0] * q[1] - q[0] * p[1]; }
    const turn = twice > 0 ? 1 : -1;   // which way round its corners go: the inside is to that hand of every edge
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (!len) continue;
      const inward = [-(q[1] - p[1]) / len * turn, (q[0] - p[0]) / len * turn];
      out.push({ id: o.id, edge: i, a: [p[0] - inward[0] * half, p[1] - inward[1] * half], b: [q[0] - inward[0] * half, q[1] - inward[1] * half], inward });
    }
  } else if (o.type === "line" && BORDERS[o.props.style].solid) {
    const pts = curveOf(o.geometry).pts;
    for (let i = 0; i + 1 < pts.length; i++) if (pts[i][0] !== pts[i + 1][0] || pts[i][1] !== pts[i + 1][1]) out.push({ id: o.id, edge: i, a: pts[i], b: pts[i + 1], inward: null });
  } else if (o.type === "line" && LINES[o.props.style] && LINES[o.props.style].carve === "masonry") {
    const path = curveOf(o.geometry), half = strokeWidth(o.props.style, o.scale, o.props.width) / 2 + PLAN.wall / 2;
    let edgeIdx = 0;
    for (const side of [1, -1]) {
      const pts = besideOf(path, side * half).pts;
      for (let i = 0; i + 1 < pts.length; i++) {
        const p = pts[i], q = pts[i + 1], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (!len) continue;
        // besideOf(+d) shifts to the left (-uy, ux); inward points back toward the centerline (+uy, -ux) for side=+1
        const inward = [side * (q[1] - p[1]) / len, -side * (q[0] - p[0]) / len];
        out.push({ id: o.id, edge: edgeIdx++, a: p, b: q, inward });
      }
    }
  }
  return out;
}
// where on a wall the point of it nearest to (x, y) is: { off: how far from (x, y), t: how far along, 0 to 1 }
function nearOn(w, x, y) {
  const dx = w.b[0] - w.a[0], dy = w.b[1] - w.a[1], t = Math.max(0, Math.min(1, ((x - w.a[0]) * dx + (y - w.a[1]) * dy) / (dx * dx + dy * dy)));
  return { t, off: Math.hypot(x - w.a[0] - dx * t, y - w.a[1] - dy * t) };
}
const nearest = (walls, x, y) => walls.reduce((best, w) => { const n = nearOn(w, x, y); return best && best.off <= n.off ? best : { ...n, wall: w }; }, null);
const degrees = w => Math.atan2(w.b[1] - w.a[1], w.b[0] - w.a[0]) * 180 / Math.PI;

// A WALL IS RESHAPED (the owner, 2026-12-09: "Attach windows and doors to the walls they're placed on so if the wall
// moves, so do they"): what is in it stays in it. `thing` — a stamp that goes in a wall (OPENINGS) — is part of
// `before`, which is now `after` (its points were moved, one was added or taken away). → the changes (a `set`'s)
// that keep the thing in its wall, or null when there is nothing to do: it goes in no wall, it lay in none of
// before's, or its wall did not change.
//   The same edges as before: it is as far along its wall as it was (a third of the way is a third of the way), and
//   is turned by as much as the wall was — so a door hung the other way round stays so.
//   An edge more or fewer: it goes to the nearest point of the nearest wall there now is.
const IN_WALL = 0.05;   // metres from a wall's middle and it is still "in" that wall
export function carried(thing, before, after) {
  if (!Object.values(OPENINGS).some(o => o.icon === thing.props.icon)) return null;
  const was = wallsOfThing(before), now = wallsOfThing(after), at = nearest(was, thing.geometry.x, thing.geometry.y);
  if (!at || at.off > IN_WALL || !now.length) return null;
  const same = was.length === now.length && now.find(w => w.edge === at.wall.edge), to = same ? { t: at.t, wall: same } : nearest(now, thing.geometry.x, thing.geometry.y);
  const w = to.wall, x = w.a[0] + (w.b[0] - w.a[0]) * to.t, y = w.a[1] + (w.b[1] - w.a[1]) * to.t;
  const turn = wholeTurn((thing.props.turn || 0) + degrees(w) - degrees(at.wall));
  if (Math.abs(x - thing.geometry.x) < 1e-12 && Math.abs(y - thing.geometry.y) < 1e-12 && turn === (thing.props.turn || 0)) return null;
  return { geometry: { ...thing.geometry, x, y }, "props.turn": turn || null };
}
// the turn (degrees clockwise, 0 to below 360) that points a door's inside — down the sheet, as its icon is drawn — this way
const turnTo = inward => { const deg = Math.round(Math.atan2(-inward[0], inward[1]) * 180 / Math.PI * 1e6) / 1e6; return ((deg % 360) + 360) % 360; };

// WHERE A DOOR GOES — or a window, or whatever goes in a wall — for a pointer at (x, y): in the wall nearest to it,
// no further than `reach` metres from the wall's middle. → { x, y, turn, wall } — the spot (on the wall's middle, moved along until a door of `size` metres
// fits on that stretch), the degrees that lay the door along the wall with its inside toward the room, and the id
// of the thing the wall is of — or null when no wall is that near. size: the door's width (default: the door icon's
// own, 0.9 m). The door to add there is doorObject's — on a level, with that level as its `level`.
export function wallSpot(doc, x, y, reach, size = 0.9, env) {
  const pad = reach + PLAN.wall;
  let best = null;
  for (const w of wallsOf(doc, [x - pad, y - pad, x + pad, y + pad], env)) {
    const dx = w.b[0] - w.a[0], dy = w.b[1] - w.a[1], len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
    const fits = len >= size, along = Math.max(fits ? size / 2 : len / 2, Math.min(fits ? len - size / 2 : len / 2, (x - w.a[0]) * ux + (y - w.a[1]) * uy));
    const px = w.a[0] + ux * along, py = w.a[1] + uy * along, off = Math.hypot(x - px, y - py);
    if (off > reach || (best && off >= best.off)) continue;
    const side = (x - px) * -uy + (y - py) * ux, inward = w.inward || (side >= 0 ? [-uy, ux] : [uy, -ux]);
    best = { off, x: px, y: py, turn: turnTo(inward), wall: w.id };
  }
  return best && { x: best.x, y: best.y, turn: best.turn, wall: best.wall };
}

// What to put at a spot wallSpot found: the icon of something that goes in a wall (OPENINGS; a door when not said) at
// its true size, turned along its wall — and PART OF the thing whose wall it is (the owner, 2026-12-09: "Attach
// windows and doors to the walls they're placed on so if the wall moves, so do they"). → the object.
export function wallObject(spot, env, iconId = PLAN.door) {
  must(Object.values(OPENINGS).some(o => o.icon === iconId), "this does not go in a wall: a door does, and a window", { icon: iconId, goes: Object.values(OPENINGS).map(o => o.icon) });
  const icon = env.icons.get(iconId);
  return { type: "stamp", ...(spot.wall ? { parent: spot.wall } : {}), geometry: { x: spot.x, y: spot.y }, props: { icon: icon.id, variant: 0, size: icon.trueSize, ...(spot.turn ? { turn: spot.turn } : {}) } };
}
// a door's, by the names they had before there were windows
export const doorSpot = wallSpot, doorObject = (spot, env) => wallObject(spot, env, PLAN.door);
