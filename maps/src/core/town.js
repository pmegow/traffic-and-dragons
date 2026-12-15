// core/town.js — THE TOWN GENERATOR (TODO row 19): the PLAN of a settlement — blocks with streets between them,
// lots in the blocks, a building on each lot, a square at the middle — fitted to the polygon that was drawn,
// whatever its shape. A building is ONE size, its own, at every zoom (the owner, 2026-12-08: "cobblestones work
// great with the zoom. Let's do the same thing with the settlement buildings."): the plan comes up as soon as a
// building is a few pixels, and from further off the settlement is its solid ground and its marker — no huts the
// size of a sign stand in for it. The plan is DERIVED and never
// stored: it is dealt from the area's id (and its seed), its outline and its density, so the same campaign shows
// the same town, and "Seed" on its card deals another.
// HOW: the town's own frame is laid along its long axis, at its middle — so a town that is moved or turned is the
// same town. The box round it in that frame is cut in two across its length, each half again, with a street's width
// left at every cut (the first cuts are the main streets), until a piece is a BLOCK of a handful of lots; a block is
// cut on in the same way, with no gap, into LOTS; a building stands on its lot, a little in from its edges. Every
// piece is convex, so every cut is exact. A building is kept when all of it is inside the outline. What is drawn
// ACROSS the town — a road, a river, a lake — clears the buildings it covers, as it clears trees (standingOf).
// A building has a KEY (the cuts that led to it: "0110.01"), the same as long as the town's outline, seed and
// density are.
// A building of the plan is not a thing: it has no id, and cannot be named, linked or marked. One that matters is
// PROMOTED (partOf): an ordinary area, part of the town, with the building's footprint for its own. Being drawn
// over the town, it clears the plan beneath it like anything else — so the plan steps round it, however the town
// is dealt or reshaped afterwards. No DOM.
import { FILLS } from "./tables.js";
import { outlineOf } from "./outline.js";
import { cellOf, maskersOf, dealOf } from "./fill.js";
import { pointInPoly, polyArea, polyCentre, bboxOf, boxesMeet, rng } from "./geom.js";
import { must } from "./errors.js";
import { spotsOf } from "./spotty.js";
import { keptShape } from "./shape.js";

// ── convex polygons ──
// the part of a convex polygon where nx·x + ny·y ≤ c
function clipHalf(poly, nx, ny, c) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], da = a[0] * nx + a[1] * ny - c, db = b[0] * nx + b[1] * ny - c;
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}
// cut along the line nx·x + ny·y = c, leaving `gap` metres between the two pieces
const cut = (poly, nx, ny, c, gap) => [clipHalf(poly, nx, ny, c - gap / 2), clipHalf(poly, -nx, -ny, -c - gap / 2)];
// every edge moved inward by d (nothing is left of a piece narrower than 2d)
function inset(poly, d) {
  let twice = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) twice += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1];
  const way = twice >= 0 ? 1 : -1;
  let out = poly;
  for (let i = 0; i < poly.length && out.length >= 3; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!len) continue;
    const nx = way * (b[1] - a[1]) / len, ny = -way * (b[0] - a[0]) / len;   // outward
    out = clipHalf(out, nx, ny, nx * a[0] + ny * a[1] - d);
  }
  return out.length >= 3 ? out : [];
}
// its long axis — along its longest edge, or square to it when it is longer that way: { ux, uy, lo, along, mid, across }
// lo: where it begins along the axis; mid: its middle across it
function axisOf(poly) {
  let best = 0, ux = 1, uy = 0;
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len > best) { best = len; ux = (b[0] - a[0]) / len; uy = (b[1] - a[1]) / len; } }
  const span = (x, y) => { let lo = Infinity, hi = -Infinity; for (const p of poly) { const d = p[0] * x + p[1] * y; if (d < lo) lo = d; if (d > hi) hi = d; } return [lo, hi]; };
  let [lo, hi] = span(ux, uy), [lo2, hi2] = span(-uy, ux);
  if (hi2 - lo2 > hi - lo) { [ux, uy] = [-uy, ux]; [lo, hi, lo2, hi2] = [lo2, hi2, -hi, -lo]; }
  return { ux, uy, lo, along: hi - lo, mid: (lo2 + hi2) / 2, across: hi2 - lo2 };
}
// cut a piece across its length, at a share t of it, the cut turned by `skew` radians
function across(poly, t, skew, gap) {
  const ax = axisOf(poly), at = ax.lo + ax.along * t, px = ax.ux * at - ax.uy * ax.mid, py = ax.uy * at + ax.ux * ax.mid;
  const cos = Math.cos(skew), sin = Math.sin(skew), nx = ax.ux * cos - ax.uy * sin, ny = ax.ux * sin + ax.uy * cos;
  return cut(poly, nx, ny, nx * px + ny * py, gap);
}

// do the edges of two rings cross anywhere
function crossing(a, b) {
  const side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  for (let i = 0; i < a.length; i++) {
    const p = a[i], q = a[(i + 1) % a.length];
    for (let j = 0; j < b.length; j++) {
      const r = b[j], s = b[(j + 1) % b.length];
      if (Math.max(p[0], q[0]) < Math.min(r[0], s[0]) || Math.max(r[0], s[0]) < Math.min(p[0], q[0]) || Math.max(p[1], q[1]) < Math.min(r[1], s[1]) || Math.max(r[1], s[1]) < Math.min(p[1], q[1])) continue;
      if (side(p, q, r) * side(p, q, s) < 0 && side(r, s, p) * side(r, s, q) < 0) return true;
    }
  }
  return false;
}
// a convex piece drawn in toward a point of it, to a share k of its size
const drawnIn = (poly, at, k) => poly.map(p => [at[0] + (p[0] - at[0]) * k, at[1] + (p[1] - at[1]) * k]);

const MOST = 20000;   // buildings: a settlement drawn larger than this is not planned (it stays its scatter of huts)

// The plan of a town. → { buildings: [{ key, pts, x, y, size, box }], plaza: pts | null, bbox }
//   pts: its footprint, a convex outline in metres; x, y: its middle; size: its longest side; box: its bounding box
function town(o, f) {
  const ol = outlineOf(o.geometry), rule = f.stamps, P = f.plan, m = rule.min, cell = cellOf(rule, o.props.density, m), lotArea = P.lot * cell * cell;
  const ground = polyArea(ol.pts), holds = ground / (cell * cell);
  if (holds > MOST) { console.warn("town: too large to plan, it stays a scatter of huts", { id: o.id, buildings: Math.round(holds), most: MOST }); return null; }
  const deal = dealOf({ id: o.id, seed: o.props.seed }), r = rng(deal);
  // the town's own frame: at its middle, along its long axis (a round town has none: it lies as the sheet does)
  const [cx, cy] = polyCentre(ol.pts);
  let sxx = 0, sxy = 0, syy = 0;
  for (const p of ol.pts) { const dx = p[0] - cx, dy = p[1] - cy; sxx += dx * dx; sxy += dx * dy; syy += dy * dy; }
  const round = Math.abs(sxx - syy) < 1e-6 * (sxx + syy) && Math.abs(sxy) < 1e-6 * (sxx + syy), turn = round ? 0 : 0.5 * Math.atan2(2 * sxy, sxx - syy), cos = Math.cos(turn), sin = Math.sin(turn);
  const local = p => [(p[0] - cx) * cos + (p[1] - cy) * sin, -(p[0] - cx) * sin + (p[1] - cy) * cos], world = q => [cx + q[0] * cos - q[1] * sin, cy + q[0] * sin + q[1] * cos];
  const ring = ol.pts.map(local), box = bboxOf(ring), inside = p => pointInPoly(ring, p[0], p[1]);
  const touches = poly => poly.some(inside) || ring.some(p => pointInPoly(poly, p[0], p[1])) || crossing(poly, ring);
  const within = poly => poly.every(inside) && !crossing(poly, ring);

  // BLOCKS: the box round the town, cut and cut again, a street at every cut
  const blocks = [];
  (function split(poly, depth, key) {
    if (poly.length < 3 || polyArea(poly) < 1 || !touches(poly)) return;
    if (polyArea(poly) <= lotArea * (P.block[0] + r() * (P.block[1] - P.block[0])) || depth >= 16) { blocks.push({ poly, key }); return; }
    const [one, two] = across(poly, 0.38 + 0.24 * r(), (r() - 0.5) * 2 * P.skew, (depth < P.mains ? P.main : P.street) * m);
    split(one, depth + 1, key + "0"); split(two, depth + 1, key + "1");
  })([[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]], 0, "");

  // THE SQUARE: of a town big enough to have one, the piece at its middle — cut from its block until it is the size
  // of a few lots; what is cut away from it is blocks again
  let plaza = null;
  if (holds >= P.plaza.from) {
    const middle = blocks.filter(b => inside(polyCentre(b.poly))).sort((a, b) => Math.hypot(...polyCentre(a.poly)) - Math.hypot(...polyCentre(b.poly)))[0];
    if (middle) {
      const want = lotArea * Math.max(P.plaza.lots[0], Math.min(P.plaza.lots[1], holds / P.plaza.per));
      let piece = middle.poly, key = middle.key;
      blocks.splice(blocks.indexOf(middle), 1);
      while (polyArea(piece) > want) {
        const [one, two] = across(piece, 0.5, 0, P.street * m), near = Math.hypot(...polyCentre(one)) <= Math.hypot(...polyCentre(two));
        blocks.push({ poly: near ? two : one, key: key + (near ? "1" : "0") });
        piece = near ? one : two; key += near ? "0" : "1";
      }
      plaza = piece;
    }
  }

  // LOTS, and the building on each — also keep each built block's polygon for zoomed-out city-block rendering (row 62)
  const stands = spotsOf(deal, Math.sqrt(ground), rule, o.props.spottiness, o.props.spotScale), buildings = [], keptBlocks = [];
  for (const block of blocks.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))) {
    const start = buildings.length;
    (function lots(poly, key) {
      const area = poly.length < 3 ? 0 : polyArea(poly);
      if (area < lotArea * P.least) return;   // a sliver: nobody's
      const ax = axisOf(poly), enough = area <= lotArea * (0.75 + 0.6 * r());
      if (!enough && ax.along >= 2 * P.side * m) {
        const [one, two] = across(poly, 0.4 + 0.2 * r(), (r() - 0.5) * 0.1, 0);
        lots(one, key + "0"); lots(two, key + "1");
        return;
      }
      const yard = r() < P.yards, room = inset(poly, P.gap * m * (0.6 + 0.8 * r())), patch = r(), lean = [r(), r()];
      if (yard || room.length < 3) return;
      // the building: its lot, a little in from the edges — no larger than a building is (it stands at a corner of
      // a lot that is), and, at the town's edge, as much of it as is inside the town
      const big = polyArea(room) / (P.most * m * m), mid = polyCentre(room);
      const corner = room[Math.min(room.length - 1, Math.floor(lean[0] * room.length))], toward = [mid[0] + (corner[0] - mid[0]) * 0.8 * lean[1], mid[1] + (corner[1] - mid[1]) * 0.8 * lean[1]];
      let body = big > 1 ? drawnIn(room, toward, 1 / Math.sqrt(big)) : room;
      for (const k of [0.8, 0.62]) if (!within(body)) body = drawnIn(body, polyCentre(body), k);
      const at = polyCentre(body), size = axisOf(body);
      if (size.across < P.side * m || !within(body)) return;
      const pts = body.map(world), [x, y] = world(at);
      if (stands && !stands(x, y, patch)) return;
      buildings.push({ key: block.key + "." + key, pts, x, y, size: size.along, box: bboxOf(pts) });
    })(block.poly, "");
    if (buildings.length > start) {
      const pts = block.poly.map(world), [x, y] = world(polyCentre(block.poly));
      keptBlocks.push({ key: block.key, pts, x, y, box: bboxOf(pts), buildings: buildings.slice(start) });
    }
  }
  return { blocks: keptBlocks, buildings, plaza: plaza && plaza.map(world), bbox: ol.bbox };
}

// The plans a fill may have (FILLS: plan.make), by name.
const MAKERS = { town };
// where a building is asked "does anything drawn over the town cover you": its corners, along its edges every
// couple of metres, and across its floor
const PROBES = new WeakMap(), STEP = 2.5;
function probesOf(b) {
  let out = PROBES.get(b);
  if (out) return out;
  out = [[b.x, b.y]];
  for (let i = 0; i < b.pts.length; i++) {
    const p = b.pts[i], q = b.pts[(i + 1) % b.pts.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / STEP));
    for (let k = 0; k < n; k++) out.push([p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n]);
    out.push([(p[0] + b.x) / 2, (p[1] + b.y) / 2]);
  }
  PROBES.set(b, out);
  return out;
}

// A RUN of buildings: RUN of them that follow one another in the plan — which is in the order of its cuts, so they
// stand together. What a plan is asked and painted by (TODO row 24): what stands of a run is worked out once, and is
// one kept shape (core/shape.js) — never a path a building every frame (48 ms for a screen of them), and never one
// path of the whole town (a path's cost grows much faster than its size).
export const RUN = 32;
function runsOf(items) {
  const runs = [];
  for (let i = 0; i < items.length; i += RUN) {
    const list = items.slice(i, i + RUN), box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const b of list) { box[0] = Math.min(box[0], b.box[0]); box[1] = Math.min(box[1], b.box[1]); box[2] = Math.max(box[2], b.box[2]); box[3] = Math.max(box[3], b.box[3]); }
    runs.push({ buildings: list, box });
  }
  return runs;
}

// The PLAN of an area whose fill has one (a settlement), or null — worked out once for the area as it is (its
// outline, seed, density and patches), and kept until that changes.
const PLANS = new WeakMap();   // geometry → Map of what it was made from → plan
export function planOf(o) {
  const f = FILLS[o.props.fill];
  if (!f || !f.plan) return null;
  const from = [o.id, o.props.fill, o.props.seed, o.props.density, o.props.spottiness, o.props.spotScale].join("/");
  let known = PLANS.get(o.geometry);
  if (!known) PLANS.set(o.geometry, known = new Map());
  if (!known.has(from)) {
    must(Object.hasOwn(MAKERS, f.plan.make), "unknown plan", { fill: o.props.fill, make: f.plan.make, known: Object.keys(MAKERS) });
    const plan = MAKERS[f.plan.make](o, f);
    if (plan) { plan.runs = runsOf(plan.buildings); plan.blockRuns = runsOf(plan.blocks || []); }
    known.set(from, plan);
  }
  return known.get(from);
}

// does a mask cover any of a building: one of its probes — or, of a mask that has an outline (`ring`: an area's),
// exactly: their edges cross, or the whole of it lies inside the building
const covers = (mask, b) => boxesMeet(mask.bbox, b.box) && (probesOf(b).some(p => mask.test(p[0], p[1], p[0], p[1], 0))
  || (!!mask.ring && (crossing(b.pts, mask.ring) || pointInPoly(b.pts, mask.ring[0][0], mask.ring[0][1]))));
// What STANDS of a run under the masks that clear the town (maskers): { maskers, standing, shape } — known until a
// mask that could reach the run is ANOTHER (a thing that is changed has a new mask: core/spatial.js keeps a thing's
// mask as long as the thing), so a frame of a town nothing has happened to asks no building anything.
const STANDING = new WeakMap();   // a run → what stands of it, and under which masks
function standingIn(run, maskers) {
  const mine = maskers.filter(m => boxesMeet(m.bbox, run.box));
  let known = STANDING.get(run);
  if (!known || known.maskers.length !== mine.length || known.maskers.some((m, i) => m !== mine[i])) {
    STANDING.set(run, known = { maskers: mine, standing: run.buildings.filter(b => !mine.some(mask => covers(mask, b))), shape: undefined });
  }
  return known;
}
// A block stands at mid-zoom while at least one of its buildings is uncovered (with no maskers touching the run, all stand at once).
const BLOCK_STANDING = new WeakMap();
function blocksStandingIn(run, maskers) {
  const mine = maskers.filter(m => boxesMeet(m.bbox, run.box));
  let known = BLOCK_STANDING.get(run);
  if (!known || known.maskers.length !== mine.length || known.maskers.some((m, i) => m !== mine[i])) {
    const standing = mine.length ? run.buildings.filter(blk => blk.buildings.some(b => !mine.some(mask => covers(mask, b)))) : run.buildings;
    BLOCK_STANDING.set(run, known = { maskers: mine, standing, shape: undefined });
  }
  return known;
}
const maskersOver = (o, plan, masks) => maskersOf({ owner: o.id, order: o.order, kind: FILLS[o.props.fill].kind, bbox: plan.bbox }, masks);
// The buildings of an area's plan that STAND: those nothing drawn over the town clears — a road, a river, a lake, a
// promoted building above it (masks: core/query.js masksOf). view: only those that meet this box. → the plan's own
// building records, in the plan's order.
export function standingOf(o, masks, view) {
  const plan = planOf(o);
  if (!plan) return [];
  const maskers = maskersOver(o, plan, masks), out = [];
  for (const run of plan.runs) if (!view || boxesMeet(run.box, view)) for (const b of standingIn(run, maskers).standing) if (!view || boxesMeet(b.box, view)) out.push(b);
  return out;
}
// The standing building at a spot, or null (a street, a yard, the square, a building that was cleared).
export function buildingAt(o, masks, x, y) {
  return standingOf(o, masks, [x, y, x, y]).find(b => pointInPoly(b.pts, x, y)) || null;
}
// The building of the plan at a spot, as a THING to add: an area that is part of the town, its footprint the
// building's (to the centimetre), its fill and its walls the table's (plan.promoted). null where there is no building — or where,
// at this zoom (ppm), the plan is not what is on screen.
export function partOf(o, x, y, { masks, ppm }) {
  if (planShownAt(o, ppm) < 0.5) return null;
  const b = buildingAt(o, masks, x, y), cm = v => Math.round(v * 100) / 100;
  return b && { type: "area", parent: o.id, geometry: { pts: b.pts.map(p => [cm(p[0]), cm(p[1])]), straight: true }, props: structuredClone(FILLS[o.props.fill].plan.promoted) };
}

// RAZING (the owner, 2026-12-09: "We need a way to delete buildings"). The plan is derived: take a building of it
// away and it is built again at once. So a building that is deleted LEAVES ITS LOT: the same thing, part of its
// town, with the fill the table says (plan.razed: an empty lot — no ink, no walls), still clearing the plan beneath
// it. A lot is a thing like any other: it can be stretched over the houses beside it to take them too, and deleting
// IT gives the ground back to the plan.
// → the changes (an op `set`'s) that make `o` the lot it stood on — or null when o is not a building standing on a
// plan: it is no area, it is part of no planned town (a room inside a building is part of the building), it does
// not clear the plan, or it is a lot already. Those are deleted as anything is.
export function razed(doc, o) {
  const whole = o.parent === undefined ? null : doc.objects[o.parent], f = whole && whole.type === "area" ? FILLS[whole.props.fill] : null;
  if (!f || !f.plan || !f.plan.razed || o.type !== "area" || o.props.fill === f.plan.razed.fill) return null;
  if (!(o.props.overwrites || FILLS[o.props.fill].overwrites).includes(f.kind)) return null;
  return { "props.fill": f.plan.razed.fill, "props.border": null };
}

// How much of its plan an area shows at a zoom (ppm), 0 to 1: nothing until a building is a few pixels (it is then
// its blocks at mid-zoom, or solid ground further out), all of it soon after.
export function planShownAt(o, ppm) {
  const f = FILLS[o.props.fill];
  if (!f.plan || !planOf(o)) return 0;
  const px = f.stamps.min * ppm, [from, full] = f.plan.show;
  return Math.max(0, Math.min(1, (px - from) / (full - from)));
}
// How much of its mid-zoom city-block silhouette an area shows at a zoom (ppm), 0 to 1 (row 62): fades in once blocks
// are legible (~0.8–2 px per building) and fades smoothly out as individual buildings emerge.
export function blocksShownAt(o, ppm) {
  const f = FILLS[o.props.fill];
  if (!f.plan || !f.plan.blocks || !planOf(o)) return 0;
  const px = f.stamps.min * ppm, [from, full] = f.plan.blocks.show;
  const up = Math.max(0, Math.min(1, (px - from) / (full - from)));
  return up * (1 - planShownAt(o, ppm));
}
const planShown = (o, g) => planShownAt(o, g.ppm);
// Paint an area's plan on a painter g: mid-zoom city blocks (row 62), and closer in its square and standing buildings.
// strength: a share (a burned town is faint).
export function paintPlan(o, g, strength = 1) {
  const bldAlpha = planShown(o, g) * strength;
  const blkAlpha = blocksShownAt(o, g.ppm) * strength;
  if (bldAlpha <= 0.01 && blkAlpha <= 0.01) return;
  const P = FILLS[o.props.fill].plan, plan = planOf(o);
  const maskers = maskersOver(o, plan, g.masks);
  if (blkAlpha > 0.01 && P.blocks && plan.blockRuns.length) {
    const paintBlocks = () => {
      for (const run of plan.blockRuns) {
        if (!boxesMeet(run.box, g.view)) continue;
        const known = blocksStandingIn(run, maskers);
        if (known.shape === undefined) known.shape = known.standing.length ? keptShape([run.box[0], run.box[1]], known.standing.map(b => b.pts)) : null;
        if (known.shape) g.kept(known.shape, { fill: P.blocks.fill, fillAlpha: blkAlpha * P.blocks.wash, ...(P.blocks.stroke ? { stroke: P.blocks.stroke, width: P.blocks.width, alpha: blkAlpha * P.blocks.alpha, join: "miter" } : {}) });
      }
      if (plan.plaza && P.square && bldAlpha <= 0.01) { g.path(plan.plaza, true); g.paint({ fill: P.square.fill, fillAlpha: blkAlpha * P.square.wash * 0.7 }); }
    };
    if (g.inside) g.inside(outlineOf(o.geometry).pts, paintBlocks); else paintBlocks();
  }
  if (bldAlpha <= 0.01) return;
  if (plan.plaza && P.square) { g.path(plan.plaza, true); g.paint({ fill: P.square.fill, fillAlpha: bldAlpha * P.square.wash }); }
  for (const run of plan.runs) {
    if (!boxesMeet(run.box, g.view)) continue;
    const known = standingIn(run, maskers);
    if (known.shape === undefined) known.shape = known.standing.length ? keptShape([run.box[0], run.box[1]], known.standing.map(b => b.pts)) : null;
    if (known.shape) g.kept(known.shape, { fill: P.fill, stroke: P.stroke, width: P.width, alpha: bldAlpha, join: "miter" });
  }
}
