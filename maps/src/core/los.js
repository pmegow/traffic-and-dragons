// core/los.js — SHARED WALL OCCLUSION & 360° LINE-OF-SIGHT VISIBILITY POLYGONS (TODO rows 79, 99, 109):
// Pure, zero-DOM line-of-sight geometry shared by first-person Camera viewpoint analysis (core/camera-view.js)
// and LOS-driven Fog of War auto-reveal (revealLosOps / revealPartyLosOps / partyHere).
import { TYPES, inDoc } from "./types.js";
import { FILLS, LINES } from "./tables.js";
import { sheetOf, levelOf, isSubterranean } from "./levels.js";
import { markersOf } from "./markers.js";
import { wallsOf, OPENINGS } from "./plan.js";
import { besideOf, nearPath, grown } from "./outline.js";
import { boxHas, pointInPoly } from "./geom.js";
import { must } from "./errors.js";

const r1 = n => Math.round(n * 10) / 10;
const r3 = n => Math.round(n * 1000) / 1000;

// Segment-segment intersection parameter `t` along P->Q (0..1) and `u` along A->B (0..1), or null if disjoint.
export function segHit(px, py, qx, qy, ax, ay, bx, by) {
  const rdx = qx - px, rdy = qy - py, sdx = bx - ax, sdy = by - ay;
  const denom = rdx * sdy - rdy * sdx;
  if (Math.abs(denom) < 1e-9) return null;
  const t = ((ax - px) * sdy - (ay - py) * sdx) / denom;
  const u = ((ax - px) * rdy - (ay - py) * rdx) / denom;
  if (t > 1e-4 && t < 1 - 1e-4 && u >= 0 && u <= 1) return { t, u, ix: px + t * rdx, iy: py + t * rdy };
  return null;
}

// Collect solid masonry & subterranean rock wall segments on `sheet`, along with clear openings (`OPENINGS`: open
// door, window) and carved volumes so merged cavern/tunnel/corridor junctions and higher-order wall breaches open LOS.
const OPENING_OF = new Map(Object.values(OPENINGS).map(o => [o.icon, o]));

function inCarvedVolume(vol, x, y, pad = 0.15) {
  const s = vol.shape;
  if (!boxHas(grown(s.bbox, pad), x, y)) return false;
  if (s.closed) return pointInPoly(s.pts, x, y);
  return nearPath(s.path, x, y, s.width / 2 + pad);
}

export function wallGeometry(sheet) {
  const sub = isSubterranean(sheet);
  const segs = [];
  const carved = [];
  for (const o of Object.values(sheet.objects)) {
    const fn = TYPES[o.type] && TYPES[o.type].carveShape;
    const sh = fn ? fn(o) : null;
    if (sh && (sub || (o.props && ((o.props.fill && FILLS[o.props.fill].subterranean) || (o.props.style && LINES[o.props.style].subterranean))))) {
      carved.push({ id: o.id, order: o.order, shape: sh });
      // Natural rock boundaries (caverns, cave tunnels, subterranean rivers/streams) occlude outside their open merges
      if (sh.kind === "rock") {
        if (sh.closed) {
          for (let i = 0; i < sh.pts.length; i++) {
            const a = sh.pts[i], b = sh.pts[(i + 1) % sh.pts.length];
            segs.push({ ax: a[0], ay: a[1], bx: b[0], by: b[1], owner: o.id, order: o.order, merge: "any" });
          }
        } else {
          for (const side of [1, -1]) {
            const pts = besideOf(sh.path, side * sh.width / 2).pts;
            for (let i = 0; i + 1 < pts.length; i++) {
              segs.push({ ax: pts[i][0], ay: pts[i][1], bx: pts[i + 1][0], by: pts[i + 1][1], owner: o.id, order: o.order, merge: "any" });
            }
          }
        }
      }
    }
  }
  for (const w of wallsOf(sheet)) {
    const ownerObj = sheet.objects[w.id];
    const isCorridor = ownerObj && ownerObj.type === "line" && LINES[ownerObj.props.style] && LINES[ownerObj.props.style].carve === "masonry";
    segs.push({ ax: w.a[0], ay: w.a[1], bx: w.b[0], by: w.b[1], owner: w.id, order: ownerObj ? ownerObj.order : 0, merge: isCorridor ? "any" : "higher" });
  }
  const openings = Object.values(sheet.objects)
    .filter(o => o.props && OPENING_OF.has(o.props.icon) && !o.state.secret && OPENING_OF.get(o.props.icon).clear(o.state))
    .map(o => ({ x: o.geometry.x, y: o.geometry.y, r: Math.max(0.65, (o.props.size || 0.9) * 0.75) }));
  return { segs, openings, carved };
}

export function isPassableHit(seg, ix, iy, wallGeo) {
  if (wallGeo.openings.some(op => Math.hypot(ix - op.x, iy - op.y) <= op.r)) return true;
  if (!wallGeo.carved.length) return false;
  for (const v of wallGeo.carved) {
    if (v.id === seg.owner) continue;
    if (seg.merge === "higher" && v.order <= seg.order) continue;
    if (inCarvedVolume(v, ix, iy, seg.merge === "any" ? 0.2 : 0.05)) return true;
  }
  return false;
}

export function isOccluded(x0, y0, x1, y1, wallGeo) {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  if (dist < 0.2) return false;
  for (const seg of wallGeo.segs) {
    const hit = segHit(x0, y0, x1, y1, seg.ax, seg.ay, seg.bx, seg.by);
    if (!hit) continue;
    if (hit.t * dist > dist - 0.55) continue;
    if (hit.t * dist < 0.25) continue;
    if (isPassableHit(seg, hit.ix, hit.iy, wallGeo)) continue;
    return true;
  }
  return false;
}

export function nearestWallDist(ray, wallGeo, maxDist) {
  let best = null;
  const qx = ray.x + ray.fx * maxDist, qy = ray.y + ray.fy * maxDist;
  for (const seg of wallGeo.segs) {
    const hit = segHit(ray.x, ray.y, qx, qy, seg.ax, seg.ay, seg.bx, seg.by);
    if (!hit) continue;
    const d = hit.t * maxDist;
    if (d < 0.25) continue;
    if (isPassableHit(seg, hit.ix, hit.iy, wallGeo)) continue;
    if (best === null || d < best) best = d;
  }
  return best === null ? null : r1(best);
}

// Simplify nearly-collinear consecutive vertices of a closed visibility polygon so stored fog shapes stay compact.
function simplifyClosed(pts, tol = 0.03) {
  if (pts.length <= 6) return pts;
  const out = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const prev = out.length ? out[out.length - 1] : pts[n - 1];
    const cur = pts[i];
    const next = pts[(i + 1) % n];
    if (Math.hypot(cur[0] - prev[0], cur[1] - prev[1]) < tol) continue;
    const ax = cur[0] - prev[0], ay = cur[1] - prev[1];
    const bx = next[0] - prev[0], by = next[1] - prev[1];
    const len = Math.hypot(bx, by);
    if (len > 1e-6 && Math.abs(ax * by - ay * bx) / len < tol) continue;
    out.push(cur);
  }
  return out.length >= 3 ? out : pts;
}

// Compute a 360° line-of-sight visibility polygon from `origin` ([x, y] or { x, y }) on `level` up to `radius` metres.
// Casts rays across uniform circle steps + all nearby wall endpoints + open door/window jamb tangents for crisp corners.
//   → { pts: [[x, y], ...], origin: [x0, y0], radius, level }
export function visibilityPolygon(doc, env, origin, { level = null, radius = 18, rays = 72, wallPad = 0.16 } = {}) {
  const x0 = Array.isArray(origin) ? origin[0] : origin.x;
  const y0 = Array.isArray(origin) ? origin[1] : origin.y;
  const rad = Math.max(1, Number(radius) || 18);
  const sheet = sheetOf(doc, level);
  const fullGeo = wallGeometry(sheet);

  // Pre-filter wall segments to those whose bounding box meets the sight circle
  const minX = x0 - rad - 1, maxX = x0 + rad + 1, minY = y0 - rad - 1, maxY = y0 + rad + 1;
  const nearSegs = fullGeo.segs.filter(s =>
    Math.max(s.ax, s.bx) >= minX && Math.min(s.ax, s.bx) <= maxX &&
    Math.max(s.ay, s.by) >= minY && Math.min(s.ay, s.by) <= maxY
  );
  const nearGeo = { segs: nearSegs, openings: fullGeo.openings, carved: fullGeo.carved };

  const angles = [];
  const normAngle = a => {
    while (a <= -Math.PI) a += Math.PI * 2;
    while (a > Math.PI) a -= Math.PI * 2;
    return a;
  };
  const addCorner = a => {
    angles.push(normAngle(a - 0.0015), normAngle(a), normAngle(a + 0.0015));
  };

  // 1. Uniform circle ring for smooth open horizons
  const steps = Math.max(24, rays | 0);
  for (let i = 0; i < steps; i++) angles.push(-Math.PI + (i / steps) * Math.PI * 2);

  // 2. Nearby wall segment vertices (sharp room/corridor/cavern corners)
  const r2 = (rad + 1.5) * (rad + 1.5);
  for (const s of nearSegs) {
    if ((s.ax - x0) * (s.ax - x0) + (s.ay - y0) * (s.ay - y0) <= r2) addCorner(Math.atan2(s.ay - y0, s.ax - x0));
    if ((s.bx - x0) * (s.bx - x0) + (s.by - y0) * (s.by - y0) <= r2) addCorner(Math.atan2(s.by - y0, s.bx - x0));
  }

  // 3. Open door & window jamb tangents so light spills cleanly through doorways
  for (const op of fullGeo.openings) {
    const d = Math.hypot(op.x - x0, op.y - y0);
    if (d > rad + op.r || d < 0.05) continue;
    const base = Math.atan2(op.y - y0, op.x - x0);
    const spread = Math.asin(Math.min(0.98, op.r / d));
    addCorner(base - spread);
    addCorner(base);
    addCorner(base + spread);
  }

  angles.sort((a, b) => a - b);
  const unique = [];
  for (const a of angles) {
    if (!unique.length || a - unique[unique.length - 1] > 0.0004) unique.push(a);
  }

  const raw = [];
  for (const a of unique) {
    const dx = Math.cos(a), dy = Math.sin(a);
    const qx = x0 + dx * rad, qy = y0 + dy * rad;
    let best = null;
    for (const seg of nearSegs) {
      const hit = segHit(x0, y0, qx, qy, seg.ax, seg.ay, seg.bx, seg.by);
      if (!hit) continue;
      const d = hit.t * rad;
      if (d < 0.08) continue;
      if (isPassableHit(seg, hit.ix, hit.iy, nearGeo)) continue;
      if (best === null || d < best) best = d;
    }
    const dist = best === null ? rad : Math.min(rad, best + wallPad);
    raw.push([r3(x0 + dx * dist), r3(y0 + dy * dist)]);
  }

  const pts = simplifyClosed(raw, 0.03);
  return { pts, origin: [x0, y0], radius: rad, level };
}

// Build a single undoable `{ op: "fog", fog }` operation appending a LOS visibility polygon at `origin` on `level`.
export function revealLosOps(doc, env, origin, { level = null, radius = 18 } = {}) {
  const vis = visibilityPolygon(doc, env, origin, { level, radius });
  const prev = doc.fog && Array.isArray(doc.fog.revealed) ? doc.fog.revealed : [];
  const shape = { pts: vis.pts, ...(level !== null ? { level } : {}) };
  return {
    ops: [{ op: "fog", fog: { enabled: true, revealed: [...prev, shape] } }],
    ...vis
  };
}

// Build a single undoable `{ op: "fog", fog }` operation revealing 360° LOS around the Party marker (or specified party id).
export function revealPartyLosOps(doc, env, { party, radius } = {}) {
  const envDoc = inDoc(env, doc);
  const parties = markersOf(doc, envDoc, { kind: "party" }).map(m => m.id);
  must(parties.length > 0, "there is no party on this map: place a party marker first");
  const id = party !== undefined ? party : parties[0];
  must(parties.includes(id), "this is not a party marker", { id, parties });
  const o = doc.objects[id];
  const level = levelOf(o);
  const origin = TYPES[o.type].centre(o, envDoc);
  const defaultRad = isSubterranean(doc, level) || level !== null ? 18 : 24;
  const plan = revealLosOps(doc, envDoc, origin, { level, radius: radius !== undefined ? radius : defaultRad });
  return { ...plan, partyId: id };
}
