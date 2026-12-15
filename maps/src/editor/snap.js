// editor/snap.js — CTRL SNAPS A POINT to what is drawn (core/snap.js): a Ctrl+click of a tool that lays points (Line,
// Area, Region), a point dragged with Ctrl held (Select). What is asked, what is said of it, and the mark that shows
// where the point will go. The reach is a size on SCREEN: the same under the hand at every zoom.
import { snapTo, TYPES } from "../core/index.js";

const REACH = 12;   // pixels
const visible = app => new Set(app.store.doc.layers.map(l => l.id).filter(id => !app.hidden.has(id)));
const SNAPS = { point: "a point of", edge: "the edge of" };   // what a spot is, in words (core/snap.js: to)

// where this event's point goes when Ctrl is held: { x, y, to, id } — or null: Ctrl is not held, or nothing drawn is
// within reach. except: the id of the thing being shaped, which is not snapped to.
export function snapOf(app, ev, except) {
  if (!ev || !ev.ctrl) return null;
  return snapTo(app.sheet, ev.x, ev.y, REACH / app.cam.ppm, { ...app.env, ppm: app.cam.ppm }, { layers: visible(app), shown: true, except });
}
// what is said of a point put down with Ctrl held: what it is on — or that nothing was near (said, not passed over)
export function snapSays(app, spot) {
  if (!spot) return "Nothing to snap to here: the point is where you clicked. Ctrl snaps to a line or the edge of an area within " + REACH + " pixels.";
  const o = app.store.doc.objects[spot.id];
  return "Snapped to " + SNAPS[spot.to] + " " + (o.meta.name || TYPES[o.type].title(o, app.env).toLowerCase()) + ".";
}
// the mark where the point will go: a ring for an edge, a square for a point — edged in the paper's colour, so it is
// seen on a wall's own ink
export function drawSnap(app, o, spot) {
  const c = o.ctx, s = app.toScreen(spot.x, spot.y);
  c.setLineDash([]);
  c.beginPath();
  if (spot.to === "point") c.rect(s[0] - 6, s[1] - 6, 12, 12); else c.arc(s[0], s[1], 6, 0, Math.PI * 2);
  c.strokeStyle = o.paper; c.lineWidth = 4.5; c.stroke();
  c.strokeStyle = o.mark; c.lineWidth = 1.5; c.stroke();
}
