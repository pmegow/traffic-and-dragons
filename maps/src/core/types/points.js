// core/types/points.js — what every shape made of POINTS can do (an area, a line): move, drag a point, gain a point
// on an edge, lose a point. Each returns a NEW geometry and keeps whatever else the geometry says (`straight`).
import { outlineOf, curveOf, edgeNear, lengthsOf } from "../outline.js";
import { must, isPoint } from "../errors.js";
import { turnAbout } from "../geom.js";

// min: the fewest points the shape can have; closed: its last point joins its first
export const points = (min, closed) => ({
  path: o => closed ? outlineOf(o.geometry) : curveOf(o.geometry),
  // how long it is in metres, along the path that is drawn: a line from end to end, a closed shape once round.
  // Worked out from its points whenever it is asked (cached on the path): it is never stored, so it is never stale.
  length: o => lengthsOf(closed ? outlineOf(o.geometry) : curveOf(o.geometry)).at(-1),
  lengthWord: closed ? "Outline" : "Length",
  translate: (g, dx, dy) => ({ ...g, pts: g.pts.map(p => [p[0] + dx, p[1] + dy]) }),
  // SCALED about (ax, ay), sx across and sy down: its points go, its widths stay (a road stretched is as wide as it was)
  scaled: (o, sx, sy, ax, ay) => ({ geometry: { ...o.geometry, pts: o.geometry.pts.map(p => [ax + (p[0] - ax) * sx, ay + (p[1] - ay) * sy]) } }),
  // TURNED about (ax, ay), deg degrees clockwise: its points go round
  turned: (o, deg, ax, ay) => { const to = turnAbout(deg, ax, ay); return { geometry: { ...o.geometry, pts: o.geometry.pts.map(p => to(p[0], p[1])) } }; },
  frame: o => (closed ? outlineOf(o.geometry) : curveOf(o.geometry)).bbox,
  stretch: true,   // it can be scaled more one way than the other
  handles: o => o.geometry.pts,
  withHandle: (g, i, x, y) => ({ ...g, pts: g.pts.map((p, k) => k === i ? [x, y] : p) }),
  edge: (o, x, y) => edgeNear(o.geometry, closed, x, y),
  withPoint: (g, i, x, y) => ({ ...g, pts: [...g.pts.slice(0, i), [x, y], ...g.pts.slice(i)] }),
  withoutPoint: (g, i) => g.pts.length > min ? { ...g, pts: g.pts.filter((_, k) => k !== i) } : null   // null: it cannot spare one
});

export function validPoints(o, min, what) {
  const g = o.geometry;
  must(g && Array.isArray(g.pts) && g.pts.length >= min && g.pts.every(isPoint), what, { id: o.id });
  must(g.straight === undefined || typeof g.straight === "boolean", "geometry.straight is true or false", { id: o.id, straight: g.straight });
}
