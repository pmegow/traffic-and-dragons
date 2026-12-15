// editor/tools/room.js — ROOM: drag from one corner of a room to the opposite one (core/plan.js: roomObject). A room
// is a floor with its walls round it, as thick as walls are; with "Walls" off it is floor only, for a room laid on a
// Building, whose ink is then its walls. The corners keep to a grid, so two rooms meet along one wall. A room of any
// other shape is an Area flooded with Room. What it lays is any FLOOR (core/plan.js: FLOORS): a room, or a flight of
// Stairs — drawn with its treads across its long way.
import { roomObject, isSubterranean, PLAN, FLOORS, MapError } from "../../core/index.js";
import { h, metres } from "../dom.js";
import { make } from "../names.js";

let from = null;   // where the drag began, [x, y] in metres
const GRIDS = { 0: { word: "Free" }, 0.25: { word: "¼ m" }, 0.5: { word: "½ m" }, 1: { word: "1 m" } };
const activeFill = app => app.opts.roomFill === "floor" && !app.opts.roomFillPicked && app.sheet && isSubterranean(app.sheet) ? "flagstone" : app.opts.roomFill;
const optsOf = app => ({ grid: app.opts.roomGrid || undefined, walls: app.opts.roomWalls, fill: activeFill(app) });
// the room a drag to `to` would make, or null while it has no size
function shaped(app, to) {
  try { return roomObject(from, to, optsOf(app)); } catch (e) { if (e instanceof MapError) return null; throw e; }
}
const sizeOf = room => { const p = room.geometry.pts; return metres(p[1][0] - p[0][0]) + " × " + metres(p[2][1] - p[1][1]); };

export const room = {
  id: "room", name: "Room", hotkey: "o", section: "interior",   // offered in the side panel's Interior section (editor/interior.js)
  hint: "Drag from one corner of a room to the opposite one. It is a floor with walls " + metres(PLAN.wall) + " thick round it; its corners keep to the grid, so the next room shares its wall. Doors go in with the Door tool; furniture is picked in the Interior section, by the kind of building. For a room that is not a rectangle, use Area with Room.",
  down(app, ev) { from = [ev.x, ev.y]; },
  move(app) { if (from) app.redraw(); },
  up(app, ev) {
    if (!from) return;
    const made = shaped(app, [ev.x, ev.y]);
    from = null;
    if (!made) { app.status("A room needs a size: drag from one corner to the opposite one" + (app.opts.roomGrid ? " (at this zoom the grid of " + GRIDS[app.opts.roomGrid].word + " may be too coarse to see: zoom in)." : ".")); app.redraw(); return; }
    const id = make(app, made);
    app.select(id);
    app.status(made.props.fill === "floor" ? "A room of " + sizeOf(made) + ". Name it on its card; put a door in a wall with the Door tool (D)."
      : FLOORS[made.props.fill].word + ", " + sizeOf(made) + (FLOORS[made.props.fill].treads ? ": the flight runs its long way. Turn round, on its card, makes it go up the other way." : "."));
  },
  key(app, e) {
    if (e.key === "Escape" && from) { from = null; app.redraw(); return true; }
    return false;
  },
  leave() { from = null; },
  options: app => [
    h("div", { class: "chips" }, Object.entries(FLOORS).map(([k, v]) => h("button", { class: k === activeFill(app) ? "on" : "", onclick: () => { app.opts.roomFill = k; app.opts.roomFillPicked = true; app.refresh(); } }, v.word))),
    h("p", { class: "quiet" }, "Corners keep to:"),
    h("div", { class: "chips" }, Object.entries(GRIDS).map(([k, v]) => h("button", { class: +k === app.opts.roomGrid ? "on" : "", onclick: () => { app.opts.roomGrid = +k; app.refresh(); } }, v.word))),
    h("label", { class: "layer", title: "Off: the room is floor only — for a room laid on a Building (an Area flooded with Building), whose ink is then its walls" },
      h("input", { type: "checkbox", checked: app.opts.roomWalls, onchange: e => { app.opts.roomWalls = e.target.checked; } }), "Walls round it")
  ],
  overlay(app, o) {
    if (!from || !app.pointer) return;
    const made = shaped(app, [app.pointer.x, app.pointer.y]);
    if (!made) return;
    const c = o.ctx, p = made.geometry.pts, a = app.toScreen(p[0][0], p[0][1]), b = app.toScreen(p[2][0], p[2][1]);
    c.strokeStyle = o.mark; c.lineWidth = 1.5; c.setLineDash([]);
    c.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
    c.fillStyle = o.mark; c.font = "12px Georgia, serif"; c.textAlign = "center"; c.textBaseline = "bottom";
    c.fillText(sizeOf(made), (a[0] + b[0]) / 2, a[1] - 4);
  }
};
