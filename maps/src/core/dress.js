// core/dress.js — PROCEDURAL "AUTO SET-DRESS" (TODO row 71):
// Pure deterministic interior layout for any selected building/room polygon (zero LLM calls, zero DOM).
// Given a building polygon and an INTERIORS kind (home, tavern, church, smithy, shop, stable), computes the
// building's oriented local frame, opens solid `building` fills into a walled `floor`, adds an entrance door and
// side windows if none exist, and arranges real-size furniture flush with the walls and collision-checked to stay
// cleanly inside the polygon. Returns ordinary `add`/`set` ops so one Undo takes the entire set-dress back.
import { INTERIORS } from "./tables.js";
import { outlineOf } from "./outline.js";
import { pointInPoly, polyCentre, wholeTurn, rng } from "./geom.js";
import { childrenOf } from "./query.js";
import { wallSpot, wallObject, OPENINGS, PLAN } from "./plan.js";

// Build a local oriented frame for `pts`:
//   v (local +Y, "South", toward entrance) runs along the shorter or longer axis depending on `longDepth`:
//   by default, long axis is along local Y (depth: entrance at South +D/2, focal feature at North -D/2),
//   matching chapels, halls, stables, shops, and houses cleanly.
function frameOf(pts) {
  let best = 0, ux = 1, uy = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len > best) { best = len; ux = (b[0] - a[0]) / len; uy = (b[1] - a[1]) / len; }
  }
  // Make v = long axis (pointing generally south: uy >= 0) and u = right-handed perpendicular (east)
  let vx = ux, vy = uy;
  if (vy < -1e-6 || (Math.abs(vy) <= 1e-6 && vx < 0)) { vx = -vx; vy = -vy; }
  const ex = vy, ey = -vx;   // east (+X) so cross(east, south) = ex*vy - ey*vx = vy^2 + vx^2 = +1
  const [cx, cy] = polyCentre(pts);
  const toLocal = p => [(p[0] - cx) * ex + (p[1] - cy) * ey, (p[0] - cx) * vx + (p[1] - cy) * vy];
  const toWorld = (lx, ly) => [cx + lx * ex + ly * vx, cy + lx * ey + ly * vy];
  const localPts = pts.map(toLocal);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of localPts) {
    if (x < x0) x0 = x; if (x > x1) x1 = x;
    if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  const deg = Math.atan2(ey, ex) * 180 / Math.PI;
  return { cx, cy, ex, ey, vx, vy, deg, x0, x1, y0, y1, W: x1 - x0, D: y1 - y0, localPts, toLocal, toWorld };
}

// Compute the real metric width & height of an icon when placed at its `trueSize` (in its own unrotated frame).
function dimsOf(icons, id) {
  const ic = icons.get(id);
  const size = ic.trueSize || 1;
  const k = size / ic.extent;
  return { size, w: (ic.bbox[2] - ic.bbox[0]) * k, h: (ic.bbox[3] - ic.bbox[1]) * k };
}

// Check if a rectangle centred at (lx, ly) with half-extents (hx, hy) is fully inside `localPts` (with wall inset)
// and clear of all already-placed boxes `taken`.
function boxFits(localPts, taken, lx, ly, hx, hy, wallInset) {
  const padX = hx + wallInset, padY = hy + wallInset;
  const corners = [
    [lx - padX, ly - padY], [lx + padX, ly - padY],
    [lx + padX, ly + padY], [lx - padX, ly + padY],
    [lx, ly]
  ];
  if (!corners.every(([x, y]) => pointInPoly(localPts, x, y))) return false;
  for (const b of taken) {
    if (lx - hx < b[2] && lx + hx > b[0] && ly - hy < b[3] && ly + hy > b[1]) return false;
  }
  return true;
}

// Find the closest point on the polygon's boundary along a local ray from centre toward (dx, dy)
// (used to place entrance doors & side windows on the true wall even for non-rectangular rooms).
function wallPointToward(pts, toLocal, toWorld, targetX, targetY) {
  let best = null, bestD = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const a = toLocal(pts[i]), b = toLocal(pts[(i + 1) % pts.length]);
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 1.3) continue;
    const d = Math.hypot(mx - targetX, my - targetY);
    if (d < bestD) { bestD = d; best = toWorld(mx, my); }
  }
  return best;
}

// Create a placement context for one building interior.
function makePlacer(o, env, frame, seed) {
  const { icons } = env;
  const wall = o.props.border ? o.props.border.width : PLAN.wall;
  const wallInset = wall / 2 + 0.12;
  const taken = [];   // occupied [lx0, ly0, lx1, ly1] boxes in local coords
  const placed = [];  // stamp objects ready for `add` ops
  const rand = rng((seed + 1) * 2654435761 ^ o.id.split("").reduce((a, c) => ((a << 5) - a + c.charCodeAt(0)) | 0, 0));

  function reserve(lx, ly, hx, hy) {
    taken.push([lx - hx, ly - hy, lx + hx, ly + hy]);
  }

  // Place an icon at local (lx, ly) with `localTurn` (0 = back to North, 90 = East, 180 = South, 270 = West).
  function put(iconId, lx, ly, localTurn = 0, pad = 0.08) {
    if (!icons.has(iconId)) return false;
    const { size, w, h } = dimsOf(icons, iconId);
    const quarter = ((Math.round(localTurn / 90) % 4) + 4) % 4;
    const hx = (quarter % 2 === 0 ? w : h) / 2 + pad;
    const hy = (quarter % 2 === 0 ? h : w) / 2 + pad;
    if (!boxFits(frame.localPts, taken, lx, ly, hx, hy, wallInset)) return false;
    const [wx, wy] = frame.toWorld(lx, ly);
    const turn = wholeTurn(frame.deg + localTurn);
    const ic = icons.get(iconId);
    const variant = ic.variants.length > 1 ? Math.floor(rand() * ic.variants.length) : 0;
    taken.push([lx - hx, ly - hy, lx + hx, ly + hy]);
    placed.push({
      type: "stamp",
      parent: o.id,
      ...(o.level !== undefined ? { level: o.level } : {}),
      geometry: { x: Math.round(wx * 1000) / 1000, y: Math.round(wy * 1000) / 1000 },
      props: { icon: iconId, variant, size, ...(turn ? { turn } : {}) }
    });
    return true;
  }

  // Convenience: place flush against North (y0), South (y1), West (x0), or East (x1) wall
  const flushN = (id, lx, extra = 0) => { const d = dimsOf(icons, id); return put(id, lx, frame.y0 + wallInset + d.h / 2 + 0.12 + extra, 0); };
  const flushS = (id, lx, extra = 0) => { const d = dimsOf(icons, id); return put(id, lx, frame.y1 - wallInset - d.h / 2 - 0.12 - extra, 180); };
  const flushW = (id, ly, extra = 0) => { const d = dimsOf(icons, id); return put(id, frame.x0 + wallInset + d.h / 2 + 0.12 + extra, ly, 270); };
  const flushE = (id, ly, extra = 0) => { const d = dimsOf(icons, id); return put(id, frame.x1 - wallInset - d.h / 2 - 0.12 - extra, ly, 90); };

  return { put, flushN, flushS, flushW, flushE, reserve, placed, wallInset, dims: id => dimsOf(icons, id), rand };
}

// ── Building-type architectural dressers (keyed by INTERIORS entries) ──
const DRESSERS = {
  church(f, p) {
    const mx = (f.x0 + f.x1) / 2, my = (f.y0 + f.y1) / 2;
    // Focal altar at North apse + lectern & vestry storage in corners
    p.flushN("furniture.altar", mx, 0.35);
    p.flushN("furniture.desk", f.x0 + Math.min(2.0, f.W * 0.25), 0.2);
    p.flushN("furniture.chest", f.x1 - Math.min(1.5, f.W * 0.2), 0.15);
    p.flushE("furniture.shelf", f.y0 + Math.min(2.2, f.D * 0.22));
    // Twin nave colonnade for wide/long chapels
    if (f.W >= 6.4 && f.D >= 7.0) {
      const colInset = 1.15, yStart = f.y0 + 2.4, yEnd = f.y1 - 1.8;
      const count = Math.max(2, Math.floor((yEnd - yStart) / 2.6) + 1);
      const step = count > 1 ? (yEnd - yStart) / (count - 1) : 0;
      for (let i = 0; i < count; i++) {
        const y = yStart + i * step;
        p.put("plan.pillar", f.x0 + p.wallInset + colInset, y, 0, 0.06);
        p.put("plan.pillar", f.x1 - p.wallInset - colInset, y, 0, 0.06);
      }
    }
    // Flanking rows of pews facing North toward the altar (backrest to South -> turn 180)
    const aisle = f.W >= 5.6 ? 0.85 : 0;
    const pewY0 = f.y0 + 2.5, pewY1 = f.y1 - 1.9;
    for (let y = pewY0; y <= pewY1; y += 1.25) {
      if (aisle > 0) {
        const pw = p.dims("furniture.pew").w;
        const leftX = mx - aisle - pw / 2, rightX = mx + aisle + pw / 2;
        p.put("furniture.pew", leftX, y, 180, 0.08);
        p.put("furniture.pew", rightX, y, 180, 0.08);
      } else {
        p.put("furniture.pew", mx, y, 180, 0.08);
      }
    }
    // Small shrine fallback for tiny chapels
    if (!p.placed.length) p.put("furniture.altar", mx, my, 0);
  },

  tavern(f, p) {
    const mx = (f.x0 + f.x1) / 2, my = (f.y0 + f.y1) / 2;
    const flip = p.rand() > 0.5 ? 1 : -1;
    // Bar counter set 1.15 m off the North wall so the barkeep has room behind it + casks/shelves behind
    const barX = mx + flip * Math.min(1.2, f.W * 0.16);
    const barY = f.y0 + p.wallInset + 1.35;
    if (p.put("furniture.counter", barX, barY, 0, 0.08)) {
      p.flushN("furniture.barrel", barX - 1.0);
      p.flushN("furniture.barrel", barX);
      p.flushN("furniture.barrel", barX + 1.0);
      // Stools in front of the bar
      for (const dx of [-1.1, -0.35, 0.35, 1.1]) p.put("furniture.stool", barX + dx, barY + 0.72, 0, 0.05);
    } else {
      p.flushN("furniture.counter", mx);
      p.flushE("furniture.barrel", f.y0 + 1.4);
    }
    // Hearth + cauldron on side wall opposite the bar
    if (flip > 0) {
      p.flushW("furniture.hearth", my - 0.6);
      p.flushW("furniture.cauldron", my + 0.8);
      p.flushE("furniture.shelf", my);
    } else {
      p.flushE("furniture.hearth", my - 0.6);
      p.flushE("furniture.cauldron", my + 0.8);
      p.flushW("furniture.shelf", my);
    }
    // Drinking tables across the taproom floor
    const yStart = Math.max(f.y0 + 3.4, barY + 1.8), yEnd = f.y1 - 1.8;
    const xStart = f.x0 + 1.9, xEnd = f.x1 - 1.9;
    let tIdx = 0;
    for (let y = yStart; y <= yEnd; y += 2.75) {
      for (let x = xStart; x <= xEnd; x += 2.85) {
        const icon = (tIdx++ % 3 === 1) ? "furniture.table" : "furniture.table-round";
        p.put(icon, x, y, 0, 0.12);
      }
    }
    // Corner bench & spare barrel near door
    p.flushS("furniture.bench", f.x0 + 1.6);
    p.flushS("furniture.barrel", f.x1 - 1.1);
    if (!p.placed.length) p.put("furniture.table-round", mx, my, 0);
  },

  home(f, p) {
    const mx = (f.x0 + f.x1) / 2, my = (f.y0 + f.y1) / 2;
    const flip = p.rand() > 0.5 ? 1 : -1;
    // Bed + foot chest in North-East (or North-West) corner
    const bedX = flip > 0 ? f.x1 - p.wallInset - 1.15 : f.x0 + p.wallInset + 1.15;
    p.flushN("furniture.bed", bedX, 0.05);
    p.put("furniture.chest", bedX, f.y0 + p.wallInset + 1.95, 0, 0.08);
    // Hearth / oven + cauldron on opposite side
    const heatIcon = p.rand() > 0.45 ? "furniture.hearth" : "furniture.oven";
    if (flip > 0) {
      p.flushW(heatIcon, f.y0 + Math.min(2.2, f.D * 0.35));
      p.flushW("furniture.cauldron", f.y0 + Math.min(3.5, f.D * 0.55));
      p.flushE("furniture.shelf", my + 0.5);
    } else {
      p.flushE(heatIcon, f.y0 + Math.min(2.2, f.D * 0.35));
      p.flushE("furniture.cauldron", f.y0 + Math.min(3.5, f.D * 0.55));
      p.flushW("furniture.shelf", my + 0.5);
    }
    // Dining table & benches in the living middle
    if (p.put("furniture.table", mx, my + 0.35, 0, 0.12)) {
      p.put("furniture.stool", mx - 1.15, my + 0.35, 0, 0.05);
      p.put("furniture.stool", mx + 1.15, my + 0.35, 0, 0.05);
    }
    // Larger home extras: second cot & wash tub
    if (f.W * f.D >= 36) {
      p.flushN("furniture.cot", flip > 0 ? f.x0 + p.wallInset + 1.4 : f.x1 - p.wallInset - 1.4, 0.05);
      p.flushS("furniture.tub", flip > 0 ? f.x0 + p.wallInset + 1.5 : f.x1 - p.wallInset - 1.5, 0.05);
    }
    p.flushS("furniture.bench", flip > 0 ? f.x1 - p.wallInset - 1.5 : f.x0 + p.wallInset + 1.5, 0.05);
    if (!p.placed.length) p.put("furniture.bed", mx, my, 0);
  },

  smithy(f, p) {
    const mx = (f.x0 + f.x1) / 2, my = (f.y0 + f.y1) / 2;
    // Forge at North wall, anvil centered in front, quench tub beside it
    p.flushN("furniture.forge", mx, 0.05);
    p.put("furniture.anvil", mx, Math.min(my, f.y0 + p.wallInset + 2.15), 0, 0.12);
    p.put("furniture.tub", mx + 1.55, Math.min(my + 0.4, f.y0 + p.wallInset + 2.2), 90, 0.1);
    // Workbenches & weapon/tool racks along side walls
    p.flushW("furniture.workbench", my);
    p.flushE("furniture.rack", my - 0.5);
    p.flushE("furniture.rack", my + 1.5);
    // Coal barrels & iron chest near front corners
    p.flushS("furniture.barrel", f.x0 + 1.1);
    p.flushS("furniture.barrel", f.x0 + 2.1);
    p.flushS("furniture.chest", f.x1 - 1.2);
    if (!p.placed.length) p.put("furniture.anvil", mx, my, 0);
  },

  shop(f, p) {
    const mx = (f.x0 + f.x1) / 2, my = (f.y0 + f.y1) / 2;
    // Sales counter across the upper third with clerk desk/stool/chest behind it
    const counterY = f.y0 + p.wallInset + Math.min(2.1, f.D * 0.32);
    p.put("furniture.counter", mx, counterY, 0, 0.1);
    p.flushN("furniture.desk", mx - 0.8, 0.05);
    p.flushN("furniture.chest", mx + 1.2, 0.05);
    p.put("furniture.stool", mx, counterY - 0.72, 0, 0.05);
    // Shelving lined along both West and East walls
    for (let y = f.y0 + 1.5; y <= f.y1 - 1.5; y += 2.25) {
      p.flushW("furniture.shelf", y);
      p.flushE("furniture.shelf", y);
    }
    // Display table(s) in the customer floor
    for (let y = counterY + 1.9; y <= f.y1 - 1.9; y += 2.4) p.put("furniture.table", mx, y, 0, 0.12);
    // Stock barrels near back corners
    p.flushS("furniture.barrel", f.x0 + 1.1);
    p.flushS("furniture.barrel", f.x1 - 1.1);
    if (!p.placed.length) p.put("furniture.counter", mx, my, 0);
  },

  stable(f, p) {
    const mx = (f.x0 + f.x1) / 2, my = (f.y0 + f.y1) / 2;
    // Rows of horse stalls along West wall (and East wall if wide enough for a central corridor)
    const stallH = p.dims("furniture.stall").w; // rotated 90/270 -> width along wall is 1.7 m, depth is 2.2 m
    const yStart = f.y0 + p.wallInset + 1.3, yEnd = f.y1 - p.wallInset - 1.5;
    for (let y = yStart; y <= yEnd; y += stallH + 0.25) {
      p.flushW("furniture.stall", y, 0.02);
      if (f.W >= 6.4) p.flushE("furniture.stall", y, 0.02);
    }
    // Tack rack, barrels, chest & groom's cot in remaining space
    if (f.W < 6.4) {
      p.flushE("furniture.rack", my - 0.9);
      p.flushE("furniture.barrel", my + 0.6);
      p.flushE("furniture.chest", my + 1.6);
    }
    p.flushN("furniture.cot", mx, 0.05);
    p.flushS("furniture.barrel", f.x0 + 1.1);
    p.flushS("furniture.bench", f.x1 - 1.5);
    if (!p.placed.length) p.put("furniture.stall", mx, my, 0);
  },

  jail(f, p) {
    const mx = (f.x0 + f.x1) / 2, my = (f.y0 + f.y1) / 2;
    const cellW = p.dims("furniture.cell").w, cellH = p.dims("furniture.cell").h;
    // Tight row of holding cells along the North wall facing South into the central corridor
    const cols = Math.max(1, Math.floor((f.W - 2 * p.wallInset - 0.16) / (cellW + 0.08)));
    const rowSpan = cols * cellW + (cols - 1) * 0.08;
    const xStart = mx - rowSpan / 2 + cellW / 2;
    for (let i = 0; i < cols; i++) {
      p.put("furniture.cell", xStart + i * (cellW + 0.08), f.y0 + p.wallInset + cellH / 2 + 0.08, 0, 0.02);
    }
    // Cellblock security grille dividing the cell corridor from the guard room
    const grilleY = f.y0 + p.wallInset + cellH + 1.35;
    if (f.D >= 8.5) {
      p.put("furniture.bars", mx - 1.5, grilleY, 0, 0.04);
      p.put("furniture.bars", mx + 1.5, grilleY, 0, 0.04);
    }
    // Warden's guard station in the South hall: desk, stool, weapons rack, evidence chest & holding bench
    const guardY = f.y1 - p.wallInset - 2.3;
    if (p.put("furniture.desk", f.x1 - p.wallInset - 1.6, guardY, 180, 0.08)) {
      p.put("furniture.stool", f.x1 - p.wallInset - 1.6, guardY + 0.95, 0, 0.05);
    }
    p.put("furniture.table", f.x0 + p.wallInset + 2.0, guardY, 0, 0.1);
    p.flushE("furniture.rack", f.y1 - 2.2);
    p.flushW("furniture.chest", f.y1 - 2.2);
    p.flushS("furniture.bench", f.x0 + 1.5);
    if (!p.placed.length) p.put("furniture.cell", mx, my, 0);
  },

  townhall(f, p) {
    const mx = (f.x0 + f.x1) / 2, my = (f.y0 + f.y1) / 2;
    // Magistrate's dais/podium centered at the North focal end, flanked by archives & town chest
    p.flushN("furniture.podium", mx, 0.2);
    p.flushN("furniture.bookcase", f.x0 + p.wallInset + 1.4, 0.05);
    p.flushN("furniture.chest", f.x1 - p.wallInset - 1.1, 0.1);
    p.flushW("furniture.bookcase", f.y0 + Math.min(3.2, f.D * 0.3));
    p.flushE("furniture.desk", f.y0 + Math.min(3.2, f.D * 0.3));
    // Grand council table in the chamber middle
    const tableY = Math.max(f.y0 + 3.4, my - 0.6);
    p.put("furniture.council", mx, tableY, 0, 0.12);
    // Flanking colonnade pillars in large halls
    if (f.W >= 7.2 && f.D >= 8.5) {
      for (const py of [f.y0 + 2.8, f.y1 - 2.6]) {
        p.put("plan.pillar", f.x0 + p.wallInset + 0.95, py, 0, 0.06);
        p.put("plan.pillar", f.x1 - p.wallInset - 0.95, py, 0, 0.06);
      }
    }
    // Public gallery pews facing North toward the dais
    const galY0 = tableY + 2.1, galY1 = f.y1 - 1.9;
    const pw = p.dims("furniture.pew").w;
    for (let y = galY0; y <= galY1; y += 1.25) {
      if (f.W >= 6.0) {
        p.put("furniture.pew", mx - 0.8 - pw / 2, y, 180, 0.08);
        p.put("furniture.pew", mx + 0.8 + pw / 2, y, 180, 0.08);
      } else {
        p.put("furniture.pew", mx, y, 180, 0.08);
      }
    }
    if (!p.placed.length) p.put("furniture.podium", mx, my, 0);
  },

  barracks(f, p) {
    const mx = (f.x0 + f.x1) / 2, my = (f.y0 + f.y1) / 2;
    // Armory racks + footlocker chests across the North wall
    p.flushN("furniture.rack", mx - 1.2, 0.05);
    p.flushN("furniture.rack", mx + 1.2, 0.05);
    p.flushN("furniture.chest", f.x0 + p.wallInset + 0.9, 0.05);
    p.flushN("furniture.chest", f.x1 - p.wallInset - 0.9, 0.05);
    // Rows of bunks lined cleanly along the West and East walls (clearing side windows naturally)
    const bunkStep = p.dims("furniture.bunk").w + 0.25;
    for (let y = f.y0 + p.wallInset + 2.0; y <= f.y1 - p.wallInset - 2.0; y += bunkStep) {
      p.flushW("furniture.bunk", y, 0.04);
      p.flushE("furniture.bunk", y, 0.04);
    }
    // Central mess table + benches
    if (f.W >= 6.2) {
      p.put("furniture.table", mx, my, 0, 0.12);
      p.put("furniture.bench", mx, my - 1.35, 0, 0.08);
      p.put("furniture.bench", mx, my + 1.35, 180, 0.08);
    }
    // Sergeant's desk & supply barrel near the entrance
    p.flushS("furniture.desk", f.x1 - p.wallInset - 1.3, 0.05);
    p.flushS("furniture.barrel", f.x0 + p.wallInset + 1.0, 0.05);
    if (!p.placed.length) p.put("furniture.bunk", mx, my, 0);
  },

  warehouse(f, p) {
    const mx = (f.x0 + f.x1) / 2, my = (f.y0 + f.y1) / 2;
    // Cargo pallet bays flanking a clear central loading aisle from the South entrance
    const leftX = f.x0 + p.wallInset + 1.55, rightX = f.x1 - p.wallInset - 1.55;
    const wide = f.W >= 6.4;
    for (let y = f.y0 + p.wallInset + 1.4; y <= f.y1 - p.wallInset - 2.4; y += 2.35) {
      if (wide) {
        p.put("furniture.pallet", leftX, y, 0, 0.12);
        p.put("furniture.pallet", rightX, y, 180, 0.12);
      } else {
        p.put("furniture.crate", leftX, y, 0, 0.1);
        p.put("furniture.crate", rightX, y, 0, 0.1);
      }
    }
    // Extra crates & barrels stacked along the North loading wall
    p.flushN("furniture.crate", mx - 0.7, 0.05);
    p.flushN("furniture.crate", mx + 0.7, 0.05);
    p.flushN("furniture.barrel", mx - 1.9, 0.05);
    p.flushN("furniture.barrel", mx + 1.9, 0.05);
    // Foreman's ledger desk + lockbox near the South entrance
    p.flushS("furniture.desk", f.x1 - p.wallInset - 1.35, 0.05);
    p.flushS("furniture.chest", f.x0 + p.wallInset + 1.15, 0.05);
    if (!p.placed.length) p.put("furniture.pallet", mx, my, 0);
  },

  library(f, p) {
    const mx = (f.x0 + f.x1) / 2, my = (f.y0 + f.y1) / 2;
    // Wall-lined bookcases along North, West, and East walls
    const bcW = p.dims("furniture.bookcase").w;
    for (let x = f.x0 + p.wallInset + bcW / 2 + 0.2; x <= f.x1 - p.wallInset - bcW / 2 - 0.2; x += bcW + 0.2) {
      p.flushN("furniture.bookcase", x, 0.02);
    }
    for (let y = f.y0 + p.wallInset + 2.2; y <= f.y1 - p.wallInset - 2.2; y += bcW + 0.25) {
      p.flushW("furniture.bookcase", y, 0.02);
      p.flushE("furniture.bookcase", y, 0.02);
    }
    // Parallel freestanding stack aisles in the upper half + study lecterns in the reading area
    const stackY = f.y0 + p.wallInset + 2.4;
    if (f.D >= 8.0) {
      p.put("furniture.bookcase", mx - (f.W >= 7.0 ? 1.5 : 0), stackY, 0, 0.1);
      if (f.W >= 7.0) p.put("furniture.bookcase", mx + 1.5, stackY, 0, 0.1);
    }
    // Reading lecterns centered down the reading bay
    const readY0 = Math.max(stackY + 1.9, my - 0.7), readY1 = f.y1 - 2.5;
    for (let y = readY0; y <= readY1; y += 2.2) {
      p.put("furniture.lectern", mx, y, 0, 0.12);
    }
    // Librarian's circulation desk near the South entrance
    p.flushS("furniture.desk", f.x1 - p.wallInset - 1.4, 0.05);
    p.flushS("furniture.bench", f.x0 + p.wallInset + 1.5, 0.05);
    if (!p.placed.length) p.put("furniture.bookcase", mx, my, 0);
  },

  bank(f, p) {
    const mx = (f.x0 + f.x1) / 2, my = (f.y0 + f.y1) / 2;
    // Strongroom / vault zone at the North end: iron safes + treasure chests behind continuous security grille & vault door
    p.flushN("furniture.safe", mx, 0.1);
    p.flushN("furniture.chest", mx - 1.6, 0.1);
    p.flushN("furniture.chest", mx + 1.6, 0.1);
    const vaultLineY = f.y0 + p.wallInset + 2.1;
    p.put("plan.vault", mx, vaultLineY, 0, 0.02);
    p.put("furniture.bars", mx - 2.15, vaultLineY, 0, 0.02);
    p.put("furniture.bars", mx + 2.15, vaultLineY, 0, 0.02);
    // Barred teller counter separating clerks from the customer lobby
    const tellerY = Math.max(vaultLineY + 2.2, my);
    if (p.put("furniture.teller", mx, tellerY, 0, 0.1)) {
      p.put("furniture.stool", mx - 0.75, tellerY - 0.85, 0, 0.05);
      p.put("furniture.stool", mx + 0.75, tellerY - 0.85, 0, 0.05);
    } else {
      p.put("furniture.counter", mx, tellerY, 0, 0.1);
    }
    // Symmetric lobby pillars + manager's desk & customer waiting benches
    if (f.W >= 6.8 && f.D >= 8.5) {
      p.put("plan.pillar", f.x0 + p.wallInset + 1.0, tellerY + 1.75, 0, 0.06);
      p.put("plan.pillar", f.x1 - p.wallInset - 1.0, tellerY + 1.75, 0, 0.06);
    }
    p.flushW("furniture.desk", f.y1 - 2.5);
    p.flushS("furniture.bench", f.x0 + p.wallInset + 1.5, 0.05);
    p.flushS("furniture.bench", f.x1 - p.wallInset - 1.5, 0.05);
    if (!p.placed.length) p.put("furniture.safe", mx, my, 0);
  },

  undercroft(f, p) {
    const mx = (f.x0 + f.x1) / 2, my = (f.y0 + f.y1) / 2;
    // Central campfire or guard table with barrels/crates and iron braziers in corners
    if (f.W >= 5.5 && f.D >= 5.5) {
      p.put("plan.pillar", f.x0 + p.wallInset + 1.1, f.y0 + p.wallInset + 1.1, 0, 0.06);
      p.put("plan.pillar", f.x1 - p.wallInset - 1.1, f.y0 + p.wallInset + 1.1, 0, 0.06);
      p.put("plan.pillar", f.x0 + p.wallInset + 1.1, f.y1 - p.wallInset - 1.1, 0, 0.06);
      p.put("plan.pillar", f.x1 - p.wallInset - 1.1, f.y1 - p.wallInset - 1.1, 0, 0.06);
    }
    p.put("dungeon.campfire", mx, my, 0, 0.08);
    p.flushN("furniture.rack", mx - 1.2);
    p.flushN("furniture.chest", mx + 1.4);
    p.flushW("furniture.barrel", my - 0.8);
    p.flushW("furniture.barrel", my + 0.4);
    p.flushE("furniture.crate", my - 0.6);
    p.put("dungeon.brazier", f.x0 + p.wallInset + 0.7, f.y0 + p.wallInset + 0.7, 0, 0.05);
    p.put("dungeon.rubble", f.x1 - p.wallInset - 0.9, f.y1 - p.wallInset - 0.9, 25, 0.05);
    if (!p.placed.length) p.put("dungeon.brazier", mx, my, 0);
  },

  cavern(f, p) {
    const mx = (f.x0 + f.x1) / 2, my = (f.y0 + f.y1) / 2;
    // Wall-hugging stalagmites, boulders, mushroom cluster, and crystals
    p.put("dungeon.stalagmite", f.x0 + p.wallInset + 1.0, f.y0 + p.wallInset + 1.0, 15, 0.08);
    p.put("dungeon.boulder", f.x1 - p.wallInset - 1.1, f.y0 + p.wallInset + 1.1, 60, 0.08);
    p.put("dungeon.mushrooms", f.x0 + p.wallInset + 1.2, f.y1 - p.wallInset - 1.1, 30, 0.08);
    p.put("dungeon.crystals", f.x1 - p.wallInset - 1.0, f.y1 - p.wallInset - 1.0, -20, 0.08);
    if (f.W >= 6 && f.D >= 6) p.put("dungeon.stalagmite", mx + 0.9, my - 0.6, 110, 0.1);
    if (!p.placed.length) p.put("dungeon.boulder", mx, my, 0);
  },

  crypt(f, p) {
    const mx = (f.x0 + f.x1) / 2, my = (f.y0 + f.y1) / 2;
    p.flushN("furniture.altar", mx);
    p.put("dungeon.brazier", mx - 1.6, f.y0 + p.wallInset + 1.0, 0, 0.05);
    p.put("dungeon.brazier", mx + 1.6, f.y0 + p.wallInset + 1.0, 0, 0.05);
    p.put("dungeon.sarcophagus", mx, my + 0.3, 0, 0.08);
    if (f.W >= 6.5) {
      p.put("dungeon.sarcophagus", f.x0 + p.wallInset + 1.5, my, 90, 0.08);
      p.put("dungeon.sarcophagus", f.x1 - p.wallInset - 1.5, my, 270, 0.08);
    }
    p.flushW("furniture.chest", f.y1 - 1.4);
    if (!p.placed.length) p.put("dungeon.sarcophagus", mx, my, 0);
  },

  mine(f, p) {
    const mx = (f.x0 + f.x1) / 2, my = (f.y0 + f.y1) / 2;
    p.put("plan.pillar", f.x0 + p.wallInset + 1.0, f.y0 + p.wallInset + 1.0, 0, 0.06);
    p.put("plan.pillar", f.x1 - p.wallInset - 1.0, f.y0 + p.wallInset + 1.0, 0, 0.06);
    p.flushN("furniture.workbench", mx);
    p.flushW("furniture.crate", my - 0.7);
    p.flushW("furniture.barrel", my + 0.6);
    p.flushE("furniture.anvil", my - 0.5);
    p.put("dungeon.rubble", f.x1 - p.wallInset - 1.0, f.y1 - p.wallInset - 1.0, 40, 0.06);
    p.put("dungeon.brazier", mx, my + 0.4, 0, 0.06);
    if (!p.placed.length) p.put("furniture.crate", mx, my, 0);
  }
};

// Build the list of undoable operations to procedurally set-dress building/room `id` as `kind` (INTERIORS key).
// `openings: false` skips adding a default south door & side windows (used when rooms already declare explicit doors).
// Returns { ops, count, kind } or null if `id` is not an area.
export function dressOps(doc, env, id, kind = "home", seed = 0, { openings = true } = {}) {
  const o = doc.objects[id];
  if (!o || o.type !== "area") return null;
  const spec = Object.hasOwn(INTERIORS, kind) ? kind : Object.keys(INTERIORS)[0];
  const ops = [];

  // If still a solid ink building silhouette, convert to walled room floor first
  if (o.props.fill === "building") {
    const changes = { "props.fill": "floor" };
    if (!o.props.border) changes["props.border"] = { style: "masonry", width: PLAN.wall };
    ops.push({ op: "set", id: o.id, changes });
  }

  const ol = outlineOf(o.geometry);
  const frame = frameOf(ol.pts);
  const placer = makePlacer(o, env, frame, seed);

  // Reserve existing child stamps so we never stack on top of them, and detect if a door already exists
  const kids = childrenOf(doc, o.id);
  let hasDoor = false;
  for (const k of kids) {
    if (k.type !== "stamp") continue;
    const isDoor = k.props.icon === "plan.door";
    if (isDoor) hasDoor = true;
    const [lx, ly] = frame.toLocal([k.geometry.x, k.geometry.y]);
    const r = Math.max(isDoor ? 0.85 : 0.4, k.props.size * (isDoor ? 0.95 : 0.55));
    placer.reserve(lx, ly, r, r);
  }

  // Add an entrance door on the South wall (and side windows if wide/long enough) using real wall snapping
  const doorTarget = wallPointToward(ol.pts, frame.toLocal, frame.toWorld, (frame.x0 + frame.x1) / 2, frame.y1);
  if (openings && !hasDoor && doorTarget) {
    const simRoom = o.props.fill === "building"
      ? { ...o, props: { ...o.props, fill: "floor", border: o.props.border || { style: "masonry", width: PLAN.wall } } }
      : o;
    const simDoc = { levels: doc.levels || {}, objects: { [o.id]: simRoom } };
    const spot = wallSpot(simDoc, doorTarget[0], doorTarget[1], 1.0, 0.9, env);
    if (spot && spot.wall === o.id) {
      const door = wallObject(spot, env, OPENINGS.door.icon);
      if (o.level !== undefined) door.level = o.level;
      ops.push({ op: "add", object: door });
      const [dlx, dly] = frame.toLocal([door.geometry.x, door.geometry.y]);
      placer.reserve(dlx, dly - 0.75, 0.85, 0.85);   // keep doorway entry swing clear
    } else {
      placer.reserve((frame.x0 + frame.x1) / 2, frame.y1 - placer.wallInset - 0.6, 0.8, 0.7);
    }
    // Side windows on larger surface buildings (not subterranean rooms)
    const undergroundKind = spec === "undercroft" || spec === "cavern" || spec === "crypt" || spec === "mine";
    if (frame.D >= 5.5 && !undergroundKind) {
      for (const sideX of [frame.x0, frame.x1]) {
        const winTarget = wallPointToward(ol.pts, frame.toLocal, frame.toWorld, sideX, (frame.y0 + frame.y1) / 2);
        const wsp = winTarget && wallSpot(simDoc, winTarget[0], winTarget[1], 0.8, 0.9, env);
        if (wsp && wsp.wall === o.id) {
          const win = wallObject(wsp, env, OPENINGS.window.icon);
          if (o.level !== undefined) win.level = o.level;
          ops.push({ op: "add", object: win });
          const [wlx, wly] = frame.toLocal([win.geometry.x, win.geometry.y]);
          placer.reserve(wlx + (sideX === frame.x0 ? 0.55 : -0.55), wly, 0.7, 0.75);
        }
      }
    }
  } else if (openings) {
    placer.reserve((frame.x0 + frame.x1) / 2, frame.y1 - placer.wallInset - 0.6, 0.8, 0.7);
  }

  DRESSERS[spec](frame, placer);
  for (const obj of placer.placed) ops.push({ op: "add", object: obj });
  return { ops, count: placer.placed.length, kind: spec };
}
