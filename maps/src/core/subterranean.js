// core/subterranean.js — PROCEDURAL SUBTERRANEAN COMPLEX GENERATOR (TODO row 97):
// Generates rich, editable subterranean complexes — worked flagstone dungeons, winding cavern labyrinths,
// hybrid dungeon+cavern transitions with breached masonry walls, branching underground rivers with rocky islands,
// plank bridges & rapids, murky/magma/chasm pockets, explicit up/down stairs, and subterranean furnishing.
// Stamps real editable objects through a detached simulation store (row 94 pattern) as ONE atomic undoable batch.
// No DOM.
import { createStore } from "./ops.js";
import { TYPES } from "./types.js";
import { isSubterranean, levelOf } from "./levels.js";
import { conduitOf } from "./conduit.js";
import { roomObject, wallSpot, wallObject, OPENINGS } from "./plan.js";
import { rng, pointInPoly, distToPath, wholeTurn } from "./geom.js";
import { outlineOf, curveOf } from "./outline.js";
import { must } from "./errors.js";

export const SUBTERRANEAN_PRESETS = {
  hybrid: { word: "Hybrid Dungeon & Caverns", name: "The Undercroft", dungeonShare: 0.48, river: true, pools: 0.65, furnish: true, maze: true },
  dungeon: { word: "Worked Dungeon", name: "The Sunken Vaults", dungeonShare: 1.0, river: false, pools: 0.25, furnish: true, maze: false },
  cavern: { word: "Natural Caverns", name: "The Winding Depths", dungeonShare: 0.0, river: false, pools: 0.7, furnish: true, maze: true },
  flooded: { word: "Flooded River Caves", name: "The Drowned Grottos", dungeonShare: 0.34, river: true, pools: 0.85, furnish: true, maze: true }
};

const ROOM_NAMES = [
  "Entry Hall", "Guardroom", "Old Barracks", "Store Room", "Collapsed Vault",
  "Sunken Mess", "Cistern Chamber", "Watch Post", "Ancient Shrine", "Crypt Antechamber",
  "Armoury", "Warden's Quarters"
];
const CAVERN_NAMES = [
  "Echo Cavern", "Stalagmite Hall", "Fungal Grotto", "Deep Hollow",
  "Crystal Pocket", "Sunken Crossing", "Rift Chamber"
];

const r2 = n => Math.round(n * 100) / 100;
const snapHalf = n => Math.round(n * 2) / 2;
const snapGrid = (n, g = 1.5) => Math.round(n / g) * g;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Organic multi-vertex curved polygon blob
function blobPts(cx, cy, rx, ry, n, rand, rough = 0.26) {
  const phase = rand() * Math.PI * 2;
  return Array.from({ length: n }, (_, k) => {
    const a = (k / n) * Math.PI * 2;
    const lobe = 1 + rough * 0.6 * Math.sin(a * 2 + phase) + rough * 0.45 * Math.cos(a * 3 - phase * 0.7) + (rand() - 0.5) * rough * 0.7;
    return [r2(cx + Math.cos(a) * rx * lobe), r2(cy + Math.sin(a) * ry * lobe)];
  });
}

// Curved 3-point tunnel connecting a -> b with gentle organic sideways bend
function curvedTunnelPts(a, b, rand, bendScale = 0.22) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
  if (len < 1.5) return [[r2(a[0]), r2(a[1])], [r2(b[0]), r2(b[1])]];
  const nx = -dy / len, ny = dx / len;
  const bend = (rand() - 0.5) * 2 * Math.min(2.6, len * bendScale);
  const mx = (a[0] + b[0]) / 2 + nx * bend, my = (a[1] + b[1]) / 2 + ny * bend;
  return [[r2(a[0]), r2(a[1])], [r2(mx), r2(my)], [r2(b[0]), r2(b[1])]];
}

// Find an existing elevation conduit on `targetLevel` to anchor the entrance onto (prefers nearest to center;
// when `clipPoly` is set, only anchors to conduits inside that polygon).
function findAnchor(doc, env, targetLevel, center, clipPoly = null) {
  const candidates = [];
  for (const o of Object.values(doc.objects)) {
    if (levelOf(o) !== targetLevel) continue;
    if (conduitOf(o) === null) continue;
    const e = TYPES[o.type];
    if (!e || !e.centre) continue;
    const [cx, cy] = e.centre(o, env);
    if (clipPoly && !pointInPoly(clipPoly, cx, cy)) continue;
    candidates.push({ id: o.id, x: cx, y: cy, obj: o, dist: center ? Math.hypot(cx - center[0], cy - center[1]) : 0 });
  }
  if (!candidates.length) return null;
  candidates.sort((a, b) => a.dist - b.dist);
  return candidates[0];
}

// Normalize a polygon option (either [[x, y], ...] or an area/region geometry { pts, straight? }) into a closed point ring.
function resolveClipPoly(polygon) {
  if (!polygon) return null;
  if (Array.isArray(polygon)) {
    must(polygon.length >= 3, "a fill polygon needs at least 3 points");
    return polygon.map(p => [r2(p[0]), r2(p[1])]);
  }
  if (typeof polygon === "object" && Array.isArray(polygon.pts) && polygon.pts.length >= 3) {
    return outlineOf(polygon).pts.map(p => [r2(p[0]), r2(p[1])]);
  }
  must(false, "invalid polygon bounds for subterranean generator");
}

// Clip a polyline to the longest contiguous run inside `clipPoly` (with inset margin), simplified to control points.
function clipPolylineToPoly(rawPts, clipPoly, margin = 0.9) {
  const dense = curveOf({ pts: rawPts }).pts;
  if (dense.length < 2) return null;
  const sampled = [];
  for (let i = 0; i < dense.length - 1; i++) {
    const a = dense[i], b = dense[i + 1], seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.max(1, Math.ceil(seg / 1.5));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      sampled.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  sampled.push(dense[dense.length - 1]);

  let best = [], cur = [];
  const flush = () => { if (cur.length > best.length) best = cur; cur = []; };
  for (const p of sampled) {
    if (pointInPoly(clipPoly, p[0], p[1]) && distToPath(clipPoly, p[0], p[1], true) >= margin) cur.push(p);
    else flush();
  }
  flush();
  if (best.length < 4) return null;
  let len = 0;
  for (let i = 1; i < best.length; i++) len += Math.hypot(best[i][0] - best[i - 1][0], best[i][1] - best[i - 1][1]);
  if (len < 8) return null;
  // Downsample to 4..6 smooth control points
  const keep = clamp(Math.round(len / 8) + 1, 3, 6);
  const out = [];
  for (let k = 0; k < keep; k++) {
    const idx = Math.round((k / (keep - 1)) * (best.length - 1));
    out.push([r2(best[idx][0]), r2(best[idx][1])]);
  }
  return out;
}

// Compute the EXACT world-metre footprint rectangle (or polygon bounds) that `generateSubterranean` will fill.
// Shared by the live canvas preview overlay and the generator itself so preview and result match 1:1.
export function subterraneanBounds(doc, env, opts = {}) {
  const presetKey = Object.hasOwn(SUBTERRANEAN_PRESETS, opts.preset) ? opts.preset : "hybrid";
  const preset = SUBTERRANEAN_PRESETS[presetKey];
  const targetLevel = opts.level === undefined ? null : opts.level;
  must(targetLevel === null || Object.hasOwn(doc.levels, targetLevel), "no level with this id", { level: targetLevel });
  const dungeonShare = opts.dungeonShare !== undefined ? clamp(Number(opts.dungeonShare), 0, 1) : preset.dungeonShare;
  const clipPoly = resolveClipPoly(opts.polygon);

  if (clipPoly) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [px, py] of clipPoly) {
      if (px < x0) x0 = px;
      if (py < y0) y0 = py;
      if (px > x1) x1 = px;
      if (py > y1) y1 = py;
    }
    const W = r2(x1 - x0), H = r2(y1 - y0);
    must(W >= 8 && H >= 8, "selected shape is too small to fill with a dungeon (needs at least 8 × 8 m)", { width: W, height: H });
    const cx = r2((x0 + x1) / 2), cy = r2((y0 + y1) / 2);
    const anchor = opts.anchor === false ? null : findAnchor(doc, env, targetLevel, [cx, cy], clipPoly);
    return { x0: r2(x0), y0: r2(y0), x1: r2(x1), y1: r2(y1), cx, cy, width: W, height: H, splitY: r2(y0 + H * dungeonShare), anchor, polygon: clipPoly };
  }

  const W = clamp(Number(opts.width) || 58, 22, 140);
  const H = clamp(Number(opts.height) || 48, 22, 140);
  const explicitCenter = Array.isArray(opts.center) && opts.center.length === 2 ? opts.center : null;
  const anchor = opts.anchor === false ? null : findAnchor(doc, env, targetLevel, explicitCenter);
  let cx, cy;
  if (anchor) {
    cx = snapHalf(anchor.x + (dungeonShare >= 0.2 ? W * 0.14 : 0));
    cy = snapHalf(anchor.y + H * 0.30);
  } else if (explicitCenter) {
    cx = snapHalf(explicitCenter[0]);
    cy = snapHalf(explicitCenter[1]);
  } else {
    cx = 0; cy = 0;
  }
  const x0 = cx - W / 2, x1 = cx + W / 2, y0 = cy - H / 2, y1 = cy + H / 2;
  return { x0, y0, x1, y1, cx, cy, width: W, height: H, splitY: y0 + H * dungeonShare, anchor, polygon: null };
}

// Prim's MST + optional tactical loop edges over a set of nodes [{ cx, cy }]
function connectGraph(nodes, rand, extraShare = 0.3, maxLoopDist = 22) {
  const n = nodes.length;
  if (n < 2) return [];
  const inTree = new Set([0]), edges = [], keySet = new Set();
  const addEdge = (i, j) => {
    const k = i < j ? `${i}:${j}` : `${j}:${i}`;
    if (keySet.has(k)) return false;
    keySet.add(k);
    edges.push([i, j]);
    return true;
  };
  while (inTree.size < n) {
    let best = null;
    for (const i of inTree) {
      for (let j = 0; j < n; j++) {
        if (inTree.has(j)) continue;
        const d = Math.hypot(nodes[i].cx - nodes[j].cx, nodes[i].cy - nodes[j].cy);
        if (!best || d < best.d) best = { i, j, d };
      }
    }
    if (!best) break;
    inTree.add(best.j);
    addEdge(best.i, best.j);
  }
  // Add extra nearby edges for tactical loops
  const extras = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const k = `${i}:${j}`;
      if (keySet.has(k)) continue;
      const d = Math.hypot(nodes[i].cx - nodes[j].cx, nodes[i].cy - nodes[j].cy);
      if (d <= maxLoopDist) extras.push({ i, j, d });
    }
  }
  extras.sort((a, b) => a.d - b.d);
  const want = Math.max(1, Math.round(n * extraShare));
  let added = 0;
  for (const e of extras) {
    if (added >= want) break;
    if (rand() < 0.7) { addEdge(e.i, e.j); added++; }
  }
  return edges;
}

// Sample a point and tangent vector at fraction `t` (0..1) along a polyline
function sampleLine(pts, t) {
  const lens = [0];
  for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = lens[lens.length - 1] || 1, target = clamp(t, 0.02, 0.98) * total;
  let idx = 0;
  while (idx < lens.length - 2 && lens[idx + 1] < target) idx++;
  const segLen = (lens[idx + 1] - lens[idx]) || 1, u = (target - lens[idx]) / segLen;
  const a = pts[idx], b = pts[idx + 1];
  const ux = (b[0] - a[0]) / segLen, uy = (b[1] - a[1]) / segLen;
  return { x: a[0] + (b[0] - a[0]) * u, y: a[1] + (b[1] - a[1]) * u, ux, uy };
}

// Generate an editable subterranean complex as one atomic undoable batch of operations.
// opts: { preset, center, width, height, dungeonShare, river, pools, furnish, seed, name, level, anchor, polygon, removeShapeId }
// → { ops, groupId, summary, seed, preset, anchor, bounds }
export function generateSubterranean(doc, env, opts = {}) {
  const presetKey = Object.hasOwn(SUBTERRANEAN_PRESETS, opts.preset) ? opts.preset : "hybrid";
  const preset = SUBTERRANEAN_PRESETS[presetKey];
  const targetLevel = opts.level === undefined ? null : opts.level;
  must(targetLevel === null || Object.hasOwn(doc.levels, targetLevel), "no level with this id", { level: targetLevel });

  const dungeonShare = opts.dungeonShare !== undefined ? clamp(Number(opts.dungeonShare), 0, 1) : preset.dungeonShare;
  const hasRiver = opts.river !== undefined ? Boolean(opts.river) : preset.river;
  const poolsLevel = opts.pools !== undefined ? clamp(Number(opts.pools), 0, 1) : preset.pools;
  const doFurnish = opts.furnish !== undefined ? Boolean(opts.furnish) : preset.furnish;
  const hasMaze = opts.maze !== undefined ? Boolean(opts.maze) : preset.maze;
  const seed = Number.isInteger(opts.seed) ? (opts.seed >>> 0) : Math.floor((Number(opts.seed) || 1) >>> 0);
  const rand = rng((seed ^ 0x51B7E44) >>> 0);
  const complexName = (typeof opts.name === "string" && opts.name.trim()) ? opts.name.trim() : preset.name;

  const bounds = subterraneanBounds(doc, env, { ...opts, preset: presetKey, dungeonShare, level: targetLevel });
  const { x0, y0, x1, y1, cx, cy, width: W, height: H, splitY, anchor, polygon: clipPoly } = bounds;

  // Polygon clip helpers (all no-ops when filling a plain rectangle so existing seeds stay byte-identical!)
  const inClip = (px, py, margin = 0) => !clipPoly || (pointInPoly(clipPoly, px, py) && (margin <= 0 || distToPath(clipPoly, px, py, true) >= margin));
  const boxInClip = (bx0, by0, bx1, by1, margin = 0.3) => {
    if (!clipPoly) return true;
    const mx = (bx0 + bx1) / 2, my = (by0 + by1) / 2;
    for (const [px, py] of [[bx0, by0], [bx1, by0], [bx1, by1], [bx0, by1], [mx, my], [mx, by0], [mx, by1], [bx0, my], [bx1, my]]) {
      if (!inClip(px, py, margin)) return false;
    }
    return true;
  };
  const segInClip = (a, b, margin = 0.4) => {
    if (!clipPoly) return true;
    for (let s = 0; s <= 8; s++) {
      const t = s / 8;
      if (!inClip(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, margin)) return false;
    }
    return true;
  };
  const deepestInterior = (loY = y0, hiY = y1) => {
    let best = null;
    const step = Math.max(2, Math.min(W, H) / 14);
    for (let gy = loY + step * 0.5; gy < hiY; gy += step) {
      for (let gx = x0 + step * 0.5; gx < x1; gx += step) {
        if (!pointInPoly(clipPoly, gx, gy)) continue;
        const d = distToPath(clipPoly, gx, gy, true);
        if (!best || d > best.d) best = { x: gx, y: gy, d };
      }
    }
    return best;
  };

  // Run generation through a detached simulation store so all ids and wall-snapped doors are exact
  const copy = structuredClone(doc);
  const simEnv = { ...env, doc: copy };
  const sim = createStore(copy, simEnv);
  const ops = [];
  const run = op => { ops.push(op); return sim.apply(op)[0]; };
  const addObj = obj => run({ op: "add", object: targetLevel !== null ? { ...obj, level: targetLevel } : obj });

  // Auto-enable subterranean rock mode on the target sheet if not already set
  if (!isSubterranean(copy, targetLevel)) {
    if (targetLevel === null) run({ op: "sheet", subterranean: true });
    else run({ op: "relevel", id: targetLevel, changes: { subterranean: true } });
  }

  // Optionally remove the selected guide shape inside the SAME atomic batch so Reroll & Revert restore it cleanly
  if (opts.removeShapeId && copy.objects[opts.removeShapeId] && levelOf(copy.objects[opts.removeShapeId]) === targetLevel) {
    run({ op: "remove", id: opts.removeShapeId, parts: true });
  }

  // Named group container so the complex stays tidy in Outliner and moves as one
  const groupId = addObj({ type: "group", geometry: {}, props: {}, meta: { name: complexName } });

  const stats = { rooms: 0, corridors: 0, doors: 0, stairs: 0, caverns: 0, tunnels: 0, rivers: 0, bridges: 0, pools: 0, props: 0 };
  const placedRooms = [];   // { id, x0, y0, x1, y1, cx, cy, name }
  const placedCaverns = []; // { id, cx, cy, rx, ry, pts, name }
  const riverLines = [];    // [{ pts, width }]
  const scale = 0.12;       // clean tactical scale for lines

  // Pre-plan branching underground river path geometry BEFORE placing rooms/doors/pools so doors, stairs,
  // pools, and props never accidentally collide with the channel (river objects are still stamped in pass 3 at
  // higher order so water cleanly breaches masonry walls!).
  const plannedRivers = [];
  if (hasRiver) {
    const rxTop = cx - W * 0.09 + (rand() - 0.5) * W * 0.07;
    const forkX = cx + (rand() - 0.5) * W * 0.08;
    const forkY = y0 + H * (0.50 + (rand() - 0.5) * 0.05);
    const mainPts = [
      [r2(rxTop), r2(y0 - 1.5)],
      [r2(rxTop + (rand() - 0.5) * 3.0), r2(y0 + H * 0.18)],
      [r2((rxTop + forkX) / 2 + (rand() - 0.5) * 3.5), r2(y0 + H * 0.35)],
      [r2(forkX), r2(forkY)],
      [r2(forkX - W * 0.11 + (rand() - 0.5) * 2.5), r2(y0 + H * 0.74)],
      [r2(x0 + W * 0.28 + (rand() - 0.5) * 3.0), r2(y1 + 1.5)]
    ];
    const mainW = r2(3.4 + rand() * 0.6);
    const clippedMain = clipPoly ? clipPolylineToPoly(mainPts, clipPoly, 1.1) : mainPts;
    if (clippedMain) {
      plannedRivers.push({ pts: clippedMain, width: mainW, name: "Underground River" });
      riverLines.push({ pts: curveOf({ pts: clippedMain }).pts, width: mainW });
    }

    const branchPts = [
      [r2(forkX), r2(forkY)],
      [r2(forkX + W * 0.14 + (rand() - 0.5) * 2.5), r2(forkY + H * 0.12)],
      [r2(forkX + W * 0.22 + (rand() - 0.5) * 2.5), r2(y0 + H * 0.78)],
      [r2(x1 - W * 0.18 + (rand() - 0.5) * 3.0), r2(y1 + 1.5)]
    ];
    const branchW = r2(2.6 + rand() * 0.5);
    const clippedBranch = clipPoly ? clipPolylineToPoly(branchPts, clipPoly, 1.0) : branchPts;
    if (clippedBranch) {
      plannedRivers.push({ pts: clippedBranch, width: branchW, name: "East River Branch" });
      riverLines.push({ pts: curveOf({ pts: clippedBranch }).pts, width: branchW });
    }
  }

  // Helpers: test proximity to river channel or any worked dungeon room
  const inRiver = (x, y, pad = 0.8) => riverLines.some(r => distToPath(r.pts, x, y, false) <= r.width / 2 + pad);
  const riverAtY = y => {
    if (!riverLines.length) return null;
    let best = null;
    for (const p of riverLines[0].pts) {
      const dy = Math.abs(p[1] - y);
      if (!best || dy < best.dy) best = { x: p[0], y: p[1], dy };
    }
    return best;
  };
  const hitsAnyRoom = (x, y, pad = 2.0) => placedRooms.some(r => x >= r.x0 - pad && x <= r.x1 + pad && y >= r.y0 - pad && y <= r.y1 + pad);
  const segHitsRoom = (a, b, skipA, skipB, pad = 0.8) => {
    for (let k = 0; k < dungeonRoomsSpec.length; k++) {
      if (k === skipA || k === skipB) continue;
      const r = dungeonRoomsSpec[k];
      for (let s = 1; s < 8; s++) {
        const t = s / 8, px = a[0] + (b[0] - a[0]) * t, py = a[1] + (b[1] - a[1]) * t;
        if (px >= r.x0 - pad && px <= r.x1 + pad && py >= r.y0 - pad && py <= r.y1 + pad) return true;
      }
    }
    return false;
  };

  // ── 1. WORKED DUNGEON WING (upper zone) ──
  const dungeonRoomsSpec = [];
  if (dungeonShare >= 0.18) {
    const dy0 = y0 + 2.5, dy1 = Math.max(dy0 + 9, splitY - 1.5);
    const fitsRoom = (rx0, ry0, rx1, ry1, gap = 2.4, allowRiver = false) => {
      if (rx0 < x0 + 1.5 || rx1 > x1 - 1.5 || ry0 < dy0 || ry1 > dy1) return false;
      if (clipPoly && !boxInClip(rx0, ry0, rx1, ry1, 0.35)) return false;
      if (!allowRiver && hasRiver) {
        // Keep dry rooms cleanly clear of the river channel so no stray sliver pokes out the other bank
        for (const sx of [rx0, (rx0 + rx1) / 2, rx1]) {
          for (const sy of [ry0, (ry0 + ry1) / 2, ry1]) {
            if (inRiver(sx, sy, 1.3)) return false;
          }
        }
      }
      return !dungeonRoomsSpec.some(r => !(rx1 + gap <= r.x0 || rx0 >= r.x1 + gap || ry1 + gap <= r.y0 || ry0 >= r.y1 + gap));
    };

    // Anchored entry room first if an existing conduit sits on this sheet
    if (anchor) {
      const rw = 7.5, rh = 6.0;
      const ax0 = snapHalf(anchor.x - rw / 2), ay0 = snapHalf(anchor.y - rh / 2);
      if (!clipPoly || boxInClip(ax0, ay0, ax0 + rw, ay0 + rh, 0.15)) {
        dungeonRoomsSpec.push({ x0: ax0, y0: ay0, x1: ax0 + rw, y1: ay0 + rh, cx: ax0 + rw / 2, cy: ay0 + rh / 2, anchored: true });
      } else {
        const srw = 4.5, srh = 4.5, sx0 = snapHalf(anchor.x - srw / 2), sy0 = snapHalf(anchor.y - srh / 2);
        if (boxInClip(sx0, sy0, sx0 + srw, sy0 + srh, 0.05)) {
          dungeonRoomsSpec.push({ x0: sx0, y0: sy0, x1: sx0 + srw, y1: sy0 + srh, cx: sx0 + srw / 2, cy: sy0 + srh / 2, anchored: true });
        }
      }
    }

    // One intentional dramatic river-breached central chamber (wide enough for dry floor on both banks!)
    if (hasRiver && !anchor && W >= 40) {
      const midY = snapGrid(dy0 + (dy1 - dy0) * 0.52, 1.5);
      const riv = riverAtY(midY);
      if (riv) {
        const rw = 10.5, rh = 6.0;
        const bx0 = snapGrid(riv.x - rw / 2, 1.5), by0 = clamp(snapGrid(midY - rh / 2, 1.5), dy0, dy1 - rh);
        if (fitsRoom(bx0, by0, bx0 + rw, by0 + rh, 2.0, true)) {
          dungeonRoomsSpec.push({ x0: bx0, y0: by0, x1: bx0 + rw, y1: by0 + rh, cx: bx0 + rw / 2, cy: by0 + rh / 2, breached: true });
        }
      }
    }

    // Target room count proportional to dungeon area
    const dArea = W * (dy1 - dy0);
    const targetRooms = clamp(Math.round(dArea / 130), 5, 13);
    for (let attempt = 0; attempt < 280 && dungeonRoomsSpec.length < targetRooms; attempt++) {
      const rw = [4.5, 6.0, 6.0, 7.5, 9.0][Math.floor(rand() * 5)];
      const rh = [4.5, 4.5, 6.0, 6.0, 7.5][Math.floor(rand() * 5)];
      const rx0 = snapGrid(x0 + 2 + rand() * Math.max(1, W - rw - 4), 1.5);
      const ry0 = snapGrid(dy0 + rand() * Math.max(1, (dy1 - dy0) - rh), 1.5);
      if (fitsRoom(rx0, ry0, rx0 + rw, ry0 + rh, 2.4)) {
        dungeonRoomsSpec.push({ x0: rx0, y0: ry0, x1: rx0 + rw, y1: ry0 + rh, cx: rx0 + rw / 2, cy: ry0 + rh / 2 });
      }
    }
    // Guarantee at least 3 rooms in dungeon wing
    if (dungeonRoomsSpec.length < 3) {
      for (let k = 0; k < 3; k++) {
        const rx0 = snapGrid(x0 + 3 + k * ((W - 12) / 3), 1.5), ry0 = snapGrid(dy0 + 1, 1.5);
        if (fitsRoom(rx0, ry0, rx0 + 6, ry0 + 4.5, 1.8, true)) {
          dungeonRoomsSpec.push({ x0: rx0, y0: ry0, x1: rx0 + 6, y1: ry0 + 4.5, cx: rx0 + 3, cy: ry0 + 2.25 });
        }
      }
    }

    // Build room connectivity graph & lay CORRIDORS FIRST (lower order) so Room masonry walls cleanly close doorways for doors!
    const roomEdges = connectGraph(dungeonRoomsSpec, rand, 0.26, W * 0.44);
    const degree = new Array(dungeonRoomsSpec.length).fill(0);
    for (const [i, j] of roomEdges) { degree[i]++; degree[j]++; }
    const doorwayHints = []; // [{ roomIdx, pt }]
    for (const [i, j] of roomEdges) {
      const a = dungeonRoomsSpec[i], b = dungeonRoomsSpec[j];
      const cw = rand() < 0.35 ? 2.4 : 2.1;
      // Pick the L-bend corner that avoids grazing any third room
      let pts;
      if (Math.abs(a.cx - b.cx) < 1.5 || Math.abs(a.cy - b.cy) < 1.5) {
        pts = [[r2(a.cx), r2(a.cy)], [r2(b.cx), r2(b.cy)]];
      } else {
        const pH = [r2(b.cx), r2(a.cy)], pV = [r2(a.cx), r2(b.cy)];
        const hBlocked = segHitsRoom([a.cx, a.cy], pH, i, j) || segHitsRoom(pH, [b.cx, b.cy], i, j) || !segInClip([a.cx, a.cy], pH, 0.4) || !segInClip(pH, [b.cx, b.cy], 0.4);
        const vBlocked = segHitsRoom([a.cx, a.cy], pV, i, j) || segHitsRoom(pV, [b.cx, b.cy], i, j) || !segInClip([a.cx, a.cy], pV, 0.4) || !segInClip(pV, [b.cx, b.cy], 0.4);
        const useH = hBlocked && !vBlocked ? false : vBlocked && !hBlocked ? true : rand() < 0.5;
        const corner = useH ? pH : pV;
        pts = [[r2(a.cx), r2(a.cy)], corner, [r2(b.cx), r2(b.cy)]];
      }
      addObj({ type: "line", parent: groupId, geometry: { pts, straight: true }, scale, props: { style: "corridor", width: cw } });
      stats.corridors++;

      // Exact doorway intersection where each corridor exits room A and enters room B
      const hitWall = (r, p0, p1) => {
        const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
        if (Math.abs(dx) >= Math.abs(dy)) return [dx > 0 ? r.x1 : r.x0, clamp(p0[1], r.y0 + 0.9, r.y1 - 0.9)];
        return [clamp(p0[0], r.x0 + 0.9, r.x1 - 0.9), dy > 0 ? r.y1 : r.y0];
      };
      doorwayHints.push({ roomIdx: i, pt: hitWall(a, pts[0], pts[1]) });
      doorwayHints.push({ roomIdx: j, pt: hitWall(b, pts[pts.length - 1], pts[pts.length - 2]) });
    }

    // Now stamp FLAGSTONE ROOMS above the corridors so room walls frame doorways cleanly
    dungeonRoomsSpec.forEach((r, idx) => {
      const name = r.breached ? "Breached Hall" : ROOM_NAMES[idx % ROOM_NAMES.length];
      const room = roomObject([r.x0, r.y0], [r.x1, r.y1], { fill: "flagstone" });
      const id = addObj({ ...room, parent: groupId, meta: { name } });
      placedRooms.push({ ...r, id, name, degree: degree[idx] || 0 });
      stats.rooms++;
    });

    // Snap real plan.door stamps onto room doorways (strictly clear of the river; no secret glyphs on main passages!)
    const placedDoorPts = [];
    for (const h of doorwayHints) {
      const [dx, dy] = h.pt;
      if (inRiver(dx, dy, 0.95)) continue;
      if (placedDoorPts.some(p => Math.hypot(p[0] - dx, p[1] - dy) < 1.25)) continue;
      const room = placedRooms[h.roomIdx];
      const spot = wallSpot(sim.doc, dx, dy, 0.65, 0.9, simEnv);
      if (!spot || spot.wall !== room.id) continue;
      const roll = rand();
      const isLeaf = room.degree <= 1;
      const state = isLeaf && roll < 0.30 ? { locked: true } : roll < 0.28 ? { open: true } : {};
      const door = wallObject(spot, simEnv, OPENINGS.door.icon);
      addObj({ ...door, state });
      placedDoorPts.push([spot.x, spot.y]);
      stats.doors++;
    }

    // Add entrance stairs (explicit `goes: "up"` returning to surface!) on top dry rooms
    const dryRooms = placedRooms.filter(r => !r.breached && !inRiver(r.cx, r.y0 - 1.5, 1.5));
    const sortedTop = [...dryRooms].sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
    if (!anchor && sortedTop.length) {
      const leftTop = [...dryRooms].filter(r => r.cx < cx).sort((a, b) => a.y0 - b.y0)[0];
      const rightTop = [...dryRooms].filter(r => r.cx >= cx).sort((a, b) => a.y0 - b.y0)[0];
      const picks = leftTop && rightTop && leftTop.id !== rightTop.id ? [leftTop, rightTop] : [sortedTop[0]];
      const usedIds = new Set();
      for (const r of picks) {
        if (!r || usedIds.has(r.id)) continue;
        usedIds.add(r.id);
        const sw = 2.0, sh = 3.0;
        const sx0 = snapHalf(r.cx - sw / 2), sy1 = r.y0, sy0 = sy1 - sh;
        if (!clipPoly || boxInClip(sx0, sy0, sx0 + sw, sy1, 0.15)) {
          // Order pts so longest edge goes from south (sy1) toward north (sy0): walking north goes UP!
          addObj({
            type: "area", parent: groupId,
            geometry: { pts: [[sx0, sy1], [sx0, sy0], [sx0 + sw, sy0], [sx0 + sw, sy1]], straight: true },
            props: { fill: "stairs", border: { style: "masonry", width: 0.2 }, goes: "up" },
            meta: { name: "Entrance Stairs (Up)" }
          });
          const sp = wallSpot(sim.doc, sx0 + sw / 2, sy1, 0.5, 0.9, simEnv);
          if (sp) { addObj({ ...wallObject(sp, simEnv, OPENINGS.door.icon), state: { open: true } }); stats.doors++; }
        } else {
          // Tuck entrance stairs neatly inside the upper-left corner of the room so they stay inside the fill polygon
          const isw = 1.8, ish = 2.6, ix0 = snapHalf(r.x0 + 0.45), iy0 = snapHalf(r.y0 + 0.45);
          addObj({
            type: "area", parent: groupId,
            geometry: { pts: [[ix0, iy0 + ish], [ix0, iy0], [ix0 + isw, iy0], [ix0 + isw, iy0 + ish]], straight: true },
            props: { fill: "stairs", border: { style: "masonry", width: 0.2 }, goes: "up" },
            meta: { name: "Entrance Stairs (Up)" }
          });
          r.hasStairs = { x0: ix0 - 0.4, y0: iy0 - 0.4, x1: ix0 + isw + 0.4, y1: iy0 + ish + 0.4 };
        }
        stats.stairs++;
      }
    }
    // Always add a deeper descent stair (`goes: "down"`) in the eastern/deepest dry room when >= 4 rooms
    // so BOTH `↑` (Up) and `↓` (Down) directional stair arrows showcase clearly!
    if (dryRooms.length >= 3) {
      const deep = [...dryRooms].filter(r => !r.anchored).sort((a, b) => (b.y1 + b.cx * 0.2) - (a.y1 + a.cx * 0.2))[0];
      if (deep) {
        const sw = 1.8, sh = 2.8;
        const sx0 = snapHalf(deep.x1 - sw - 0.45), sy0 = snapHalf(deep.y0 + 0.45);
        addObj({
          type: "area", parent: groupId,
          geometry: { pts: [[sx0, sy0], [sx0, sy0 + sh], [sx0 + sw, sy0 + sh], [sx0 + sw, sy0]], straight: true },
          props: { fill: "stairs", border: { style: "masonry", width: 0.2 }, goes: "down" },
          meta: { name: "Stairs Down (Level -2)" }
        });
        deep.hasStairs = { x0: sx0 - 0.5, y0: sy0 - 0.5, x1: sx0 + sw + 0.5, y1: sy0 + sh + 0.5 };
        stats.stairs++;
      }
    }
  }

  // ── 2. NATURAL CAVERN WING & WINDING MAZE (lower zone) ──
  const mazeNodes = [];
  if (dungeonShare <= 0.85) {
    const cy0 = dungeonShare >= 0.18 ? splitY + 1.8 : y0 + 2.5;
    const cy1 = y1 - 2.2;
    const cH = Math.max(12, cy1 - cy0);

    // 2A. Iconic bottom-left SINUOUS ORGANIC cave labyrinth (curved wandering karst passages, NOT a waffle grid!)
    const mazeRight = hasMaze && W >= 32 ? x0 + W * 0.34 : x0;
    if (hasMaze && W >= 32 && cH >= 13) {
      const cols = W >= 48 ? 4 : 3, rows = cH >= 18 ? 4 : 3;
      const cellW = (mazeRight - (x0 + 2.0)) / cols, cellH = (cy1 - (cy0 + 1.2)) / rows;
      const grid = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          // Stagger alternate rows (hex-like organic offset) + strong jitter so loops wind naturally!
          const stagger = (r & 1) ? 0.24 * cellW : -0.14 * cellW;
          const nx = clamp(x0 + 2.0 + (c + 0.5 + (rand() - 0.5) * 0.56) * cellW + stagger, x0 + 2.2, mazeRight - 1.2);
          const ny = clamp(cy0 + 1.2 + (r + 0.5 + (rand() - 0.5) * 0.56) * cellH, cy0 + 1.5, cy1 - 1.5);
          const ok = inClip(nx, ny, 1.8);
          grid.push(ok ? { r, c, cx: nx, cy: ny } : null);
          if (ok) mazeNodes.push({ r, c, cx: nx, cy: ny });
        }
      }
      // Randomized DFS spanning tree + organic extra neighbor & diagonal loops
      const firstValid = grid.findIndex(Boolean);
      const visited = new Set(firstValid >= 0 ? [firstValid] : []), stack = firstValid >= 0 ? [firstValid] : [], adj = new Set(), links = [];
      const addLink = (a, b) => {
        const k = a < b ? `${a}:${b}` : `${b}:${a}`;
        if (adj.has(k)) return;
        if (clipPoly && !segInClip([grid[a].cx, grid[a].cy], [grid[b].cx, grid[b].cy], 0.9)) return;
        adj.add(k); links.push([a, b]);
      };
      const neighbors = idx => {
        if (!grid[idx]) return [];
        const { r, c } = grid[idx], out = [];
        for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, (r & 1) ? 1 : -1]]) {
          const nr = r + dr, nc = c + dc;
          if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && grid[nr * cols + nc]) out.push(nr * cols + nc);
        }
        return out;
      };
      while (stack.length) {
        const cur = stack[stack.length - 1];
        const unvis = neighbors(cur).filter(nb => !visited.has(nb));
        if (!unvis.length) { stack.pop(); continue; }
        const next = unvis[Math.floor(rand() * unvis.length)];
        visited.add(next); addLink(cur, next); stack.push(next);
      }
      for (let idx = 0; idx < grid.length; idx++) {
        if (!grid[idx]) continue;
        for (const nb of neighbors(idx)) {
          if (nb > idx && rand() < 0.36) addLink(idx, nb);
        }
      }
      for (const [i, j] of links) {
        const pts = curvedTunnelPts([grid[i].cx, grid[i].cy], [grid[j].cx, grid[j].cy], rand, 0.38);
        addObj({ type: "line", parent: groupId, geometry: { pts }, scale, props: { style: "tunnel", width: r2(1.75 + rand() * 0.55) } });
        stats.tunnels++;
      }
      // Two small irregular pocket swellings inside the maze for natural karst character
      for (const pick of [Math.floor(mazeNodes.length * 0.25), Math.floor(mazeNodes.length * 0.72)]) {
        const n = mazeNodes[pick];
        if (!n) continue;
        addObj({ type: "area", parent: groupId, geometry: { pts: blobPts(n.cx, n.cy, 2.0 + rand() * 0.6, 1.7 + rand() * 0.5, 9, rand, 0.26) }, props: { fill: "cavern" } });
        stats.caverns++;
      }
    }

    // 2B. Organic bulbous natural cavern chambers across the remaining cavern footprint
    const cavLeft = mazeNodes.length ? mazeRight + 3.0 : x0 + 3.0;
    const cavW = Math.max(12, (x1 - 3.0) - cavLeft);
    const cavSpecs = [];
    if (anchor && dungeonShare < 0.18) {
      cavSpecs.push({ cx: anchor.x, cy: anchor.y, rx: 4.6, ry: 4.0, anchored: true });
    }
    const cavFits = (gx, gy, rx, ry) => {
      if (!clipPoly) return true;
      if (!inClip(gx, gy, Math.min(rx, ry) * 0.55)) return false;
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        if (!inClip(gx + Math.cos(a) * rx * 0.85, gy + Math.sin(a) * ry * 0.85, 0.35)) return false;
      }
      return true;
    };
    const targetCaverns = clamp(Math.round((cavW * cH) / 135), 4, 7);
    for (let attempt = 0; attempt < 220 && cavSpecs.length < targetCaverns; attempt++) {
      const rx = 3.8 + rand() * 2.8, ry = 3.2 + rand() * 2.4;
      const gx = cavLeft + rx + rand() * Math.max(1, cavW - rx * 2);
      const gy = cy0 + ry + rand() * Math.max(1, cH - ry * 2);
      if (!cavFits(gx, gy, rx, ry)) continue;
      if (cavSpecs.some(c => Math.hypot(c.cx - gx, c.cy - gy) < (c.rx + rx) * 0.85 + 2.0)) continue;
      cavSpecs.push({ cx: gx, cy: gy, rx, ry });
    }
    if (!cavSpecs.length) {
      if (clipPoly) {
        const spot = deepestInterior(cy0, cy1) || deepestInterior(y0, y1);
        if (spot && spot.d >= 2.2) {
          const r = clamp(spot.d * 0.72, 2.2, 5.2);
          cavSpecs.push({ cx: r2(spot.x), cy: r2(spot.y), rx: r, ry: r2(r * 0.85) });
        }
      } else {
        cavSpecs.push({ cx: (cavLeft + x1 - 3) / 2, cy: (cy0 + cy1) / 2, rx: 5.2, ry: 4.2 });
      }
    }

    cavSpecs.forEach((c, idx) => {
      const pts = blobPts(c.cx, c.cy, c.rx, c.ry, 12, rand, 0.28);
      const name = CAVERN_NAMES[idx % CAVERN_NAMES.length];
      const id = addObj({ type: "area", parent: groupId, geometry: { pts }, props: { fill: "cavern" }, meta: { name } });
      placedCaverns.push({ ...c, id, pts, name });
      stats.caverns++;
    });

    // Connect caverns with organic winding cave tunnels
    const cavEdges = connectGraph(placedCaverns, rand, 0.42, W * 0.6);
    for (const [i, j] of cavEdges) {
      const a = placedCaverns[i], b = placedCaverns[j];
      const pts = curvedTunnelPts([a.cx, a.cy], [b.cx, b.cy], rand, 0.26);
      addObj({ type: "line", parent: groupId, geometry: { pts }, scale, props: { style: "tunnel", width: r2(2.2 + rand() * 0.7) } });
      stats.tunnels++;
    }

    // Link maze to nearest cavern!
    if (mazeNodes.length && placedCaverns.length) {
      const rightMostMaze = [...mazeNodes].sort((a, b) => b.cx - a.cx)[0];
      const nearestCav = [...placedCaverns].sort((a, b) => Math.hypot(a.cx - rightMostMaze.cx, a.cy - rightMostMaze.cy) - Math.hypot(b.cx - rightMostMaze.cx, b.cy - rightMostMaze.cy))[0];
      addObj({ type: "line", parent: groupId, geometry: { pts: curvedTunnelPts([rightMostMaze.cx, rightMostMaze.cy], [nearestCav.cx, nearestCav.cy], rand, 0.24) }, scale, props: { style: "tunnel", width: 2.3 } });
      stats.tunnels++;
    }

    // Pure cavern entrance stairs (explicit `goes: "up"`) if no dungeon wing and unanchored
    if (!placedRooms.length && !anchor && placedCaverns.length) {
      const entry = [...placedCaverns].sort((a, b) => a.cy - b.cy)[0];
      const sw = 2.0, sh = 3.0, sx0 = snapHalf(entry.cx - sw / 2), sy1 = snapHalf(entry.cy - entry.ry * 0.55), sy0 = sy1 - sh;
      addObj({
        type: "area", parent: groupId,
        geometry: { pts: [[sx0, sy1], [sx0, sy0], [sx0 + sw, sy0], [sx0 + sw, sy1]], straight: true },
        props: { fill: "stairs", border: { style: "masonry", width: 0.2 }, goes: "up" },
        meta: { name: "Cavern Entrance Stairs (Up)" }
      });
      stats.stairs++;
    }

    // 2C. Worked-to-Cavern Breaches: start cleanly RIGHT AT the south exterior wall framed by paired rubble (no pale cap intruding into room!)
    if (placedRooms.length && (placedCaverns.length || mazeNodes.length)) {
      const southRooms = placedRooms.filter(r => !r.breached && !inRiver(r.cx, r.y1, 1.2)).sort((a, b) => b.y1 - a.y1);
      const breachTargets = [];
      if (mazeNodes.length && southRooms.length) {
        const topMaze = [...mazeNodes].sort((a, b) => a.cy - b.cy)[0];
        const nearRoom = [...southRooms].sort((a, b) => Math.hypot(a.cx - topMaze.cx, a.y1 - topMaze.cy) - Math.hypot(b.cx - topMaze.cx, b.y1 - topMaze.cy))[0];
        breachTargets.push({ room: nearRoom, to: [topMaze.cx, topMaze.cy] });
      }
      if (placedCaverns.length && southRooms.length) {
        const topCav = [...placedCaverns].sort((a, b) => a.cy - b.cy)[0];
        const nearRoom = [...southRooms].sort((a, b) => Math.hypot(a.cx - topCav.cx, a.y1 - topCav.cy) - Math.hypot(b.cx - topCav.cx, b.y1 - topCav.cy))[0];
        if (nearRoom && !breachTargets.some(t => t.room.id === nearRoom.id)) breachTargets.push({ room: nearRoom, to: [topCav.cx, topCav.cy] });
      }
      for (const b of breachTargets) {
        const from = [b.room.cx, b.room.y1 + 0.08];
        const pts = curvedTunnelPts(from, b.to, rand, 0.2);
        addObj({ type: "line", parent: groupId, geometry: { pts }, scale, props: { style: "tunnel", width: 2.3 } });
        stats.tunnels++;
        // Crisp open threshold doorway + paired masonry rubble flanking the breach
        const sp = wallSpot(sim.doc, b.room.cx, b.room.y1, 0.5, 0.9, simEnv);
        if (sp && sp.wall === b.room.id) { addObj({ ...wallObject(sp, simEnv, OPENINGS.door.icon), state: { open: true } }); stats.doors++; }
        for (const sx of [-1.15, 1.15]) {
          addObj({ type: "stamp", parent: groupId, geometry: { x: r2(b.room.cx + sx), y: r2(b.room.y1 + 0.35) }, props: { icon: "dungeon.rubble", variant: Math.floor(rand() * 6), size: 1.25, turn: Math.floor(rand() * 360) || 1 } });
          stats.props++;
        }
      }
    }
  }

  // ── 3. BRANCHING UNDERGROUND RIVER SYSTEM (higher order: slices through breached hall & caverns!) ──
  if (plannedRivers.length) {
    for (const pr of plannedRivers) {
      addObj({ type: "line", parent: groupId, geometry: { pts: pr.pts }, scale, props: { style: "river", width: pr.width }, meta: { name: pr.name } });
      stats.rivers++;
    }

    // Crisp mid-stream rocky island near the confluence (`land` draws crisp ink shoreline ON TOP of the river!)
    if (riverLines.length) {
      const islPt = sampleLine(riverLines[0].pts, 0.50);
      if (inClip(islPt.x + 0.25, islPt.y - 0.3, 1.5)) {
        const islPts = blobPts(islPt.x + 0.25, islPt.y - 0.3, 1.55, 1.05, 9, rand, 0.22);
        addObj({ type: "area", parent: groupId, geometry: { pts: islPts }, props: { fill: "land", overwrites: ["terrain", "water"] }, meta: { name: "River Islet" } });
        addObj({ type: "stamp", parent: groupId, geometry: { x: r2(islPt.x + 0.25), y: r2(islPt.y - 0.3) }, props: { icon: "dungeon.boulder", variant: Math.floor(rand() * 6), size: 1.25 } });
        stats.props++;
      }
    }

    // Full-span wooden plank bridges anchoring firmly onto BOTH solid river banks!
    for (const [rIdx, frac] of [[0, 0.72], [1, 0.44]]) {
      const rl = riverLines[rIdx];
      if (!rl) continue;
      const sp = sampleLine(rl.pts, frac);
      if (!inClip(sp.x, sp.y, 1.8)) continue;
      const nx = -sp.uy, ny = sp.ux, halfSpan = rl.width * 0.55 + 1.85;
      addObj({
        type: "line", parent: groupId,
        geometry: { pts: [[r2(sp.x - nx * halfSpan), r2(sp.y - ny * halfSpan)], [r2(sp.x + nx * halfSpan), r2(sp.y + ny * halfSpan)]], straight: true },
        scale, props: { style: "bridge", width: 2.3 }
      });
      stats.bridges++;
    }

    // Swirling whitewater rapids aligned along flow direction
    for (const [rIdx, frac] of [[0, 0.28], [1, 0.72]]) {
      const rl = riverLines[rIdx];
      if (!rl) continue;
      const sp = sampleLine(rl.pts, frac);
      if (!inClip(sp.x, sp.y, 1.2)) continue;
      const deg = wholeTurn(Math.atan2(sp.uy, sp.ux) * 180 / Math.PI - 90);
      addObj({ type: "stamp", parent: groupId, geometry: { x: r2(sp.x), y: r2(sp.y) }, props: { icon: "dungeon.rapids", variant: Math.floor(rand() * 6), size: r2(rl.width * 0.72), ...(deg ? { turn: deg } : {}) } });
      stats.props++;
    }

    // Scatter masonry rubble neatly along the dry banks where the river breaches the central hall walls!
    for (const r of placedRooms) {
      if (!r.breached) continue;
      for (const by of [r.y0, r.y1]) {
        const riv = riverAtY(by);
        if (!riv) continue;
        const halfR = riverLines[0].width * 0.5 + 0.55;
        for (const side of [-1, 1]) {
          const rx = riv.x + side * halfR;
          if (rx > r.x0 + 0.4 && rx < r.x1 - 0.4) {
            addObj({ type: "stamp", parent: groupId, geometry: { x: r2(rx), y: r2(by + (by === r.y0 ? 0.35 : -0.35)) }, props: { icon: "dungeon.rubble", variant: Math.floor(rand() * 6), size: 1.4, turn: Math.floor(rand() * 360) || 1 } });
            stats.props++;
          }
        }
      }
    }
  }

  // ── 4. SUBTERRANEAN POOLS, MAGMA & CHASM HAZARDS (always connected, NEVER overlapping rooms!) ──
  if (poolsLevel > 0.05) {
    // Connected murky stagnant pool(s) tucked into quiet side alcoves strictly clear of all rooms & river
    const poolCandidates = [
      [x0 + W * 0.11, y0 + H * 0.45],
      [x1 - W * 0.11, y0 + H * 0.43],
      [x0 + W * 0.12, y0 + H * 0.34],
      [x1 - W * 0.12, y0 + H * 0.54]
    ];
    const poolWant = poolsLevel >= 0.5 ? 2 : 1;
    let placedPools = 0;
    for (const [px, py] of poolCandidates) {
      if (placedPools >= poolWant) break;
      if (!inClip(px, py, 2.8) || inRiver(px, py, 3.2) || hitsAnyRoom(px, py, 3.0)) continue;
      // Connect pool alcove to nearest room or cavern so no pool ever floats isolated in bedrock!
      const targets = [
        ...placedRooms.filter(r => !r.breached).map(r => ({ x: r.cx, y: r.cy, d: Math.hypot(r.cx - px, r.cy - py) })),
        ...placedCaverns.map(c => ({ x: c.cx, y: c.cy, d: Math.hypot(c.cx - px, c.cy - py) })),
        ...mazeNodes.map(m => ({ x: m.cx, y: m.cy, d: Math.hypot(m.cx - px, m.cy - py) }))
      ].sort((a, b) => a.d - b.d);
      if (targets.length && targets[0].d <= W * 0.32) {
        const t = targets[0];
        const dx = t.x - px, dy = t.y - py, len = Math.hypot(dx, dy) || 1;
        // Stop short of room interiors so tunnel meets edge cleanly
        const endPt = [px + dx * Math.min(0.72, (len - 1.8) / len), py + dy * Math.min(0.72, (len - 1.8) / len)];
        addObj({ type: "line", parent: groupId, geometry: { pts: curvedTunnelPts([px, py], endPt, rand, 0.2) }, scale, props: { style: "tunnel", width: 2.0 } });
        stats.tunnels++;
      }
      const pts = blobPts(px, py, 2.7 + rand() * 0.9, 2.2 + rand() * 0.7, 10, rand, 0.24);
      addObj({ type: "area", parent: groupId, geometry: { pts }, props: { fill: "pool" }, meta: { name: placedPools === 0 ? "Stagnant Pool" : "Dark Cistern Pool" } });
      stats.pools++;
      placedPools++;
    }

    // Dramatic contoured magma pocket tucked into the lower-center cavern zone (like the reference & mockup!)
    if (poolsLevel >= 0.35 && dungeonShare < 0.9) {
      let mx = cx + (rand() - 0.5) * W * 0.12, my = y1 - H * 0.14;
      if (inRiver(mx, my, 3.8)) mx = cx + W * 0.07;
      if (inRiver(mx, my, 3.8)) mx = cx - W * 0.04;
      if (clipPoly && !inClip(mx, my, 4.2)) {
        const alt = deepestInterior(splitY, y1);
        if (alt && alt.d >= 3.6 && !inRiver(alt.x, alt.y, 3.2) && !hitsAnyRoom(alt.x, alt.y, 3.2)) { mx = alt.x; my = alt.y; }
        else mx = null;
      }
      if (mx !== null) {
        const alcovePts = blobPts(mx, my, 4.7, 3.8, 11, rand, 0.22);
        addObj({ type: "area", parent: groupId, geometry: { pts: alcovePts }, props: { fill: "cavern" }, meta: { name: "Magma Hollow" } });
        const magmaPts = blobPts(mx, my, 2.55 + rand() * 0.55, 2.05 + rand() * 0.45, 10, rand, 0.2);
        addObj({ type: "area", parent: groupId, geometry: { pts: magmaPts }, props: { fill: "magma" }, meta: { name: "Magma Pool" } });
        if (placedCaverns.length) {
          const near = [...placedCaverns].sort((a, b) => Math.hypot(a.cx - mx, a.cy - my) - Math.hypot(b.cx - mx, b.cy - my))[0];
          addObj({ type: "line", parent: groupId, geometry: { pts: curvedTunnelPts([mx, my - 3.0], [near.cx, near.cy], rand, 0.2) }, scale, props: { style: "tunnel", width: 2.2 } });
          stats.tunnels++;
        }
        stats.pools++;
      }
    }

    // Chasm + interior ledge in high-hazard / flooded complexes
    if (poolsLevel >= 0.72 && placedCaverns.length >= 2) {
      const deep = placedCaverns[placedCaverns.length - 1];
      if (!inRiver(deep.cx, deep.cy, 2.6)) {
        const chPts = blobPts(deep.cx + 0.6, deep.cy + 0.4, 2.1, 1.5, 9, rand, 0.22);
        addObj({ type: "area", parent: groupId, geometry: { pts: chPts }, props: { fill: "chasm" }, meta: { name: "Abyssal Pit" } });
        addObj({ type: "line", parent: groupId, geometry: { pts: [[r2(deep.cx - 2.6), r2(deep.cy - 1.2)], [r2(deep.cx + 2.2), r2(deep.cy - 1.6)]] }, scale, props: { style: "ledge" } });
        stats.pools++;
      }
    }
  }

  // ── 5. SUBTERRANEAN FURNISHING & NATURAL CAVERN DRESSING ──
  if (doFurnish) {
    const putProp = (icon, x, y, turn = 0, room = null) => {
      if (inRiver(x, y, 1.15)) return;
      if (room && room.hasStairs && x >= room.hasStairs.x0 && x <= room.hasStairs.x1 && y >= room.hasStairs.y0 && y <= room.hasStairs.y1) return;
      const ic = env.icons.get(icon);
      const variant = ic.variants.length > 1 ? Math.floor(rand() * ic.variants.length) : 0;
      const t = wholeTurn(turn);
      addObj({ type: "stamp", parent: groupId, geometry: { x: r2(x), y: r2(y) }, props: { icon, variant, size: ic.trueSize || 1.2, ...(t ? { turn: t } : {}) } });
      stats.props++;
    };

    placedRooms.forEach((r, idx) => {
      const rw = r.x1 - r.x0, rh = r.y1 - r.y0;
      if (r.breached) {
        // Dry-bank furnishings on the flanks of the river-breached chamber
        putProp("furniture.crate", r.x0 + 1.0, r.y0 + 1.1, 12, r);
        putProp("furniture.barrel", r.x0 + 1.0, r.y1 - 1.0, 0, r);
        putProp("dungeon.campfire", r.x1 - 1.6, r.cy, 0, r);
        putProp("furniture.barrel", r.x1 - 0.9, r.y0 + 0.9, 0, r);
        return;
      }
      const theme = idx % 5;
      if (theme === 0) {
        putProp("dungeon.campfire", r.cx, r.cy, 0, r);
        putProp("furniture.barrel", r.x0 + 0.85, r.y0 + 0.85, 0, r);
        putProp("furniture.barrel", r.x0 + 1.7, r.y0 + 0.85, 0, r);
        putProp("furniture.crate", r.x1 - 0.95, r.y1 - 0.95, 15, r);
      } else if (theme === 1) {
        if (rw >= 6 && rh >= 4.5) {
          for (const px of [r.x0 + 1.5, r.x1 - 1.5]) for (const py of [r.y0 + 1.3, r.y1 - 1.3]) putProp("plan.pillar", px, py, 0, r);
        }
        putProp("dungeon.brazier", r.cx, r.cy, 0, r);
      } else if (theme === 2) {
        putProp("furniture.table", r.cx - (r.hasStairs ? 0.9 : 0), r.cy, 0, r);
        putProp("furniture.bench", r.cx - (r.hasStairs ? 0.9 : 0), r.cy - 1.0, 0, r);
        putProp("furniture.bench", r.cx - (r.hasStairs ? 0.9 : 0), r.cy + 1.0, 180, r);
        putProp("furniture.chest", r.x0 + 0.9, r.y0 + 0.85, 0, r);
      } else if (theme === 3) {
        putProp("dungeon.sarcophagus", r.cx, r.cy, rw >= rh ? 0 : 90, r);
        putProp("dungeon.brazier", r.x0 + 0.9, r.y0 + 0.9, 0, r);
        putProp("dungeon.brazier", r.x1 - 0.9, r.y0 + 0.9, 0, r);
      } else {
        putProp("dungeon.rubble", r.x0 + 1.2, r.y1 - 1.1, rand() * 360, r);
        putProp("furniture.barrel", r.x1 - 0.85, r.y0 + 0.85, 0, r);
        putProp("furniture.crate", r.x1 - 0.95, r.y0 + 1.9, 10, r);
        putProp("furniture.chest", r.x0 + 0.9, r.y0 + 0.85, 0, r);
      }
    });

    placedCaverns.forEach((c, idx) => {
      // Wall-hugging stalagmites, boulders, mushrooms & crystals
      const nProps = 3 + (idx % 3);
      const cavIcons = ["dungeon.stalagmite", "dungeon.boulder", "dungeon.mushrooms", "dungeon.crystals"];
      for (let k = 0; k < nProps; k++) {
        const a = (k / nProps) * Math.PI * 2 + rand() * 0.7;
        const dist = 0.52 + rand() * 0.24;
        const px = c.cx + Math.cos(a) * c.rx * dist, py = c.cy + Math.sin(a) * c.ry * dist;
        if (pointInPoly(c.pts, px, py)) putProp(cavIcons[(idx + k) % cavIcons.length], px, py, rand() * 360);
      }
    });
  }

  const summary = `${complexName} (${preset.word}, seed ${seed}): ${stats.rooms} rooms, ${stats.corridors} corridors, ${stats.doors} doors, ${stats.caverns} caverns, ${stats.tunnels} tunnels, ${stats.rivers} river branches, ${stats.bridges} bridges, ${stats.pools} pools/hazards, ${stats.stairs} stairs, ${stats.props} props.`;
  return { ops, groupId, summary, seed, preset: presetKey, anchor: anchor ? { id: anchor.id, x: anchor.x, y: anchor.y } : null, bounds, stats };
}
