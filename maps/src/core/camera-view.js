// core/camera-view.js — FIRST-PERSON CAMERA VIEWPOINT ANALYSIS (TODO row 79):
// Pure, zero-DOM spatial analyzer for a GM Camera marker (`MARKERS.camera` / `marker.camera`). Computes the camera's
// forward ray, what environment/room/level it stands in, masonry wall occlusion so hidden adjacent rooms stay hidden,
// visible objects in the 72° FOV cone bucketed by depth (foreground/midground/background) and screen position
// (left/center/right), and builds a crisp first-person eye-level image prompt for Nano Banana 3.
import { TYPES, inDoc } from "./types.js";
import { FILLS, LINES, STATES, MARKERS } from "./tables.js";
import { sheetOf, levelOf, isSubterranean } from "./levels.js";
import { secretsOf, isNonNarrative } from "./list.js";
import { hiddenOf } from "./query.js";
import { environmentAt } from "./environment.js";
import { loreAt } from "./lore.js";
import { segHit, wallGeometry, isOccluded, nearestWallDist } from "./los.js";
import { outlineOf, curveOf } from "./outline.js";
import { wholeTurn } from "./geom.js";

// The kinds of fill (core/tables.js: FILLS[…].kind) one stands INSIDE of: a room or a flight of stairs, a building.
const INDOOR_KINDS = new Set(["floor", "building"]);
const COMPASS_8 = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];
const r1 = n => Math.round(n * 10) / 10;

export const CAMERA_STYLES = {
  painterly: { word: "Fantasy RPG illustration", prompt: "rich painterly tabletop fantasy RPG concept art, warm atmospheric lighting, crisp architectural detail, hand-crafted brushwork" },
  ink: { word: "Ink & watercolor", prompt: "expressive pen-and-ink linework with layered translucent watercolor washes, classic fantasy storybook illustration" },
  oil: { word: "Dark atmospheric oil", prompt: "dramatic chiaroscuro oil painting, moody lantern and hearth shadows, rich weathered textures, old-master fantasy realism" },
  cinematic: { word: "Cinematic realism", prompt: "cinematic photorealistic live-action film still, 35mm wide-angle lens, natural volumetric lighting, grounded medieval materials" }
};

// True if `o` is a GM Camera viewpoint (either a Camera marker or a placed `marker.camera` icon).
export function isCamera(o) {
  if (!o) return false;
  const e = TYPES[o.type];
  if (e && e.marker && e.marker(o) === "camera") return true;
  return Boolean(o.props && o.props.icon === MARKERS.camera.icon);
}

// Forward & right unit vectors for camera `cam` (turn: 0 = North / -y, 90 = East / +x, 180 = South / +y, 270 = West / -x).
export function cameraRay(cam) {
  const turn = wholeTurn(cam && cam.props && cam.props.turn ? cam.props.turn : 0);
  const rad = turn * Math.PI / 180;
  const fx = Math.sin(rad), fy = -Math.cos(rad);
  const rx = Math.cos(rad), ry = Math.sin(rad);
  const compass = COMPASS_8[Math.round(turn / 45) % 8];
  const x = cam && cam.geometry ? cam.geometry.x : 0;
  const y = cam && cam.geometry ? cam.geometry.y : 0;
  return { x, y, turn, rad, fx, fy, rx, ry, compass };
}

function positionPhrase(angleDeg) {
  if (angleDeg < -22) return "far left";
  if (angleDeg < -9) return "left";
  if (angleDeg < -3) return "center-left";
  if (angleDeg <= 3) return "dead ahead";
  if (angleDeg <= 9) return "center-right";
  if (angleDeg <= 22) return "right";
  return "far right";
}

function spanPhrase(minAngle, maxAngle, nearestAngle) {
  if (maxAngle - minAngle >= 18) {
    const a = positionPhrase(minAngle), b = positionPhrase(maxAngle);
    return a === b ? a : `spanning ${a} to ${b}`;
  }
  return positionPhrase(nearestAngle);
}

const FILL_VISUAL = {
  settlement: "sprawling medieval city/town with densely packed stone-and-timber buildings, pitched roofs, and streets",
  forest: "dense forest treeline",
  mountain: "towering jagged mountain peaks",
  hills: "rolling hills",
  water: "open lake / expanse of water",
  swamp: "misty bog and marshland",
  desert: "arid sandy dunes",
  crater: "rocky sunken impact crater",
  burning: "smoldering charred ground with embers and smoke",
  tundra: "windswept snow-dusted tundra",
  flagstone: "worked dungeon chamber with worn stone flagstones",
  cavern: "rough-hewn natural underground cavern with damp limestone walls and rocky floor",
  pool: "dark murky subterranean pool of stagnant underground water",
  magma: "glowing subterranean pool of molten magma with crusted basalt ripples",
  chasm: "deep yawning subterranean chasm plunging into darkness"
};

const LINE_VISUAL = {
  road: "wide packed-earth road",
  cobblestone: "cobblestone road",
  track: "narrow dirt track",
  river: "wide flowing river",
  stream: "winding brook / stream",
  wall: "fortified stone city wall",
  cliff: "steep rocky cliff face",
  corridor: "worked stone dungeon corridor with masonry walls",
  tunnel: "winding natural cave tunnel carved through raw rock",
  ledge: "steep rocky interior drop-off ledge",
  bridge: "sturdy timber-and-stone underground bridge spanning the gap"
};

function describeVisibleThing(o, env) {
  const e = TYPES[o.type];
  const rawTitle = e.title(o, env);
  const name = o.meta && o.meta.name ? o.meta.name : null;
  const activeStates = Object.keys(STATES).filter(k => !STATES[k].gm && o.state && o.state[k] === true);
  let desc;
  if (o.props && o.props.icon && env.icons.has(o.props.icon)) {
    const ic = env.icons.get(o.props.icon);
    desc = name ? `${name} (${ic.word || ic.name})` : (ic.word || ic.name);
  } else if (o.props && o.props.fill && FILLS[o.props.fill] && FILLS[o.props.fill].treads) {
    const goes = o.props.goes ? ` going ${o.props.goes}` : "";
    desc = name ? `${name} (stairs${goes})` : `flight of stairs${goes}`;
  } else if (o.props && o.props.fill && FILL_VISUAL[o.props.fill]) {
    const walled = o.props.fill === "settlement" && o.props.border && o.props.border.style === "wall" ? "walled " : "";
    const vis = walled + FILL_VISUAL[o.props.fill];
    desc = name ? `${name} (${vis})` : vis;
  } else if (o.props && o.props.style && LINE_VISUAL[o.props.style]) {
    const vis = LINE_VISUAL[o.props.style];
    desc = name ? `${name} (${vis})` : vis;
  } else {
    desc = name ? `${name} (${rawTitle.toLowerCase()})` : rawTitle.toLowerCase();
  }
  if (activeStates.length) desc += ` [${activeStates.join(", ")}]`;
  return desc;
}

// Test whether an object (point, polygon area, or polyline path) intersects the camera's FOV cone.
// For areas and lines, casts a fan of 11 rays across [-halfFov, +halfFov] plus checks vertices inside the cone,
// so massive cities, forests, rivers, and roads whose centroids lie far outside range are detected accurately at their visible edge.
function locateInFov(o, e, envDoc, ray, halfFov, maxRange, wallGeo) {
  const hasPts = o.geometry && Array.isArray(o.geometry.pts) && o.geometry.pts.length >= 2;
  if (!hasPts) {
    const [ox, oy] = e.centre(o, envDoc);
    const dx = ox - ray.x, dy = oy - ray.y;
    const depth = dx * ray.fx + dy * ray.fy;
    if (depth < 0.15 || depth > maxRange) return null;
    const lateral = dx * ray.rx + dy * ray.ry;
    const angleDeg = Math.atan2(lateral, depth) * 180 / Math.PI;
    if (Math.abs(angleDeg) > halfFov) return null;
    if (wallGeo.segs.length && isOccluded(ray.x, ray.y, ox, oy, wallGeo)) return null;
    return { dist: Math.hypot(dx, dy), angleDeg: Math.round(angleDeg), where: positionPhrase(angleDeg) };
  }

  const closed = o.type === "area";
  const pts = closed ? outlineOf(o.geometry).pts : curveOf(o.geometry).pts;
  const segCount = closed ? pts.length : pts.length - 1;
  const hits = [];

  const recordIfVisible = (hx, hy) => {
    const dx = hx - ray.x, dy = hy - ray.y;
    const depth = dx * ray.fx + dy * ray.fy;
    if (depth < 0.15 || depth > maxRange) return;
    const lateral = dx * ray.rx + dy * ray.ry;
    const angleDeg = Math.atan2(lateral, depth) * 180 / Math.PI;
    if (Math.abs(angleDeg) > halfFov + 0.5) return;
    if (wallGeo.segs.length && isOccluded(ray.x, ray.y, hx, hy, wallGeo)) return;
    hits.push({ dist: Math.hypot(dx, dy), angleDeg });
  };

  // 1. Cast an 11-ray fan across the FOV cone against every segment of the polygon/polyline
  const RAYS = 11;
  for (let r = 0; r < RAYS; r++) {
    const frac = RAYS === 1 ? 0 : (r / (RAYS - 1)) * 2 - 1; // -1 .. +1
    const aRad = frac * (halfFov * Math.PI / 180);
    const c = Math.cos(aRad), s = Math.sin(aRad);
    const rfx = ray.fx * c - ray.fy * s;
    const rfy = ray.fx * s + ray.fy * c;
    const qx = ray.x + rfx * maxRange, qy = ray.y + rfy * maxRange;
    let bestHit = null;
    for (let i = 0; i < segCount; i++) {
      const p1 = pts[i], p2 = pts[(i + 1) % pts.length];
      const h = segHit(ray.x, ray.y, qx, qy, p1[0], p1[1], p2[0], p2[1]);
      if (h && (!bestHit || h.t < bestHit.t)) bestHit = h;
    }
    if (bestHit) recordIfVisible(bestHit.ix, bestHit.iy);
  }

  // 2. Also test vertices & centroid (catches small polygons/buildings sitting wholly between two rays)
  for (const p of pts) recordIfVisible(p[0], p[1]);
  const [cx, cy] = e.centre(o, envDoc);
  recordIfVisible(cx, cy);

  if (!hits.length) return null;
  let best = hits[0], minA = hits[0].angleDeg, maxA = hits[0].angleDeg;
  for (const h of hits) {
    if (h.dist < best.dist) best = h;
    if (h.angleDeg < minA) minA = h.angleDeg;
    if (h.angleDeg > maxA) maxA = h.angleDeg;
  }
  return {
    dist: best.dist,
    angleDeg: Math.round(best.angleDeg),
    where: spanPhrase(minA, maxA, best.angleDeg)
  };
}

// Compute the structured first-person camera scene description from `doc` at camera `cam`.
export function describeCameraView(doc, env, cam, { fovDeg = 72, range = 35 } = {}) {
  const ray = cameraRay(cam);
  const lvl = levelOf(cam);
  const sheet = sheetOf(doc, lvl);
  const envDoc = inDoc(env, sheet);
  const isSecret = secretsOf(sheet);
  const isHidden = hiddenOf(sheet);
  const untoldStates = Object.keys(STATES).filter(k => STATES[k].gm);

  const envHere = environmentAt(sheet, envDoc, { x: ray.x, y: ray.y }, { gm: false });
  const loreHere = loreAt(sheet, envDoc, { x: ray.x, y: ray.y }, { gm: false });
  const subterranean = isSubterranean(sheet);
  const onFloorLine = Boolean(envHere.terrain && Object.hasOwn(LINES, envHere.terrain.what) && INDOOR_KINDS.has(LINES[envHere.terrain.what].kind));
  const indoors = subterranean || onFloorLine || Boolean(envHere.terrain && Object.hasOwn(FILLS, envHere.terrain.what) && INDOOR_KINDS.has(FILLS[envHere.terrain.what].kind));
  const effectiveRange = indoors ? Math.min(range, 24) : Math.max(range, 180);
  const landscapeRange = indoors ? effectiveRange : Math.max(effectiveRange, 1200);
  const wallGeo = wallGeometry(sheet);
  const wallAheadDist = indoors ? nearestWallDist(ray, wallGeo, effectiveRange) : null;

  const halfFov = fovDeg / 2;
  const visible = [];
  for (const o of Object.values(sheet.objects)) {
    if (o.id === cam.id) continue;
    if (isNonNarrative(o) || isHidden(o) || isSecret(o)) continue;
    if (untoldStates.some(k => o.state && o.state[k] === true)) continue;
    const e = TYPES[o.type];
    if (!e.centre || e.gathers) continue;
    // Skip text labels (floating parchment signs don't exist in an in-world eye-level render)
    if (o.props && o.props.text !== undefined) continue;
    if (e.bound && e.bound(o)) continue;
    // Skip bare ground/land polygon (background landmass) and the floor/terrain we're currently standing inside
    if (o.type === "area" && o.props.fill === "land") continue;
    if (envHere.within.some(p => p.id === o.id)) continue;
    if (envHere.terrain && envHere.terrain.id === o.id) continue;
    if (envHere.ground && envHere.ground.id === o.id) continue;

    const maxR = (o.type === "area" || o.type === "line") ? landscapeRange : effectiveRange;
    const loc = locateInFov(o, e, envDoc, ray, halfFov, maxR, wallGeo);
    if (!loc) continue;

    const zone = indoors
      ? (loc.dist < 4 ? "foreground" : loc.dist < 12 ? "midground" : "background")
      : (loc.dist < 25 ? "foreground" : loc.dist < 150 ? "midground" : "background");
    visible.push({
      id: o.id,
      desc: describeVisibleThing(o, envDoc),
      dist: r1(loc.dist),
      angleDeg: loc.angleDeg,
      where: loc.where,
      zone
    });
  }
  visible.sort((a, b) => a.dist - b.dist);

  const levelInfo = lvl === null
    ? { id: null, name: "Ground / Surface", floor: 0 }
    : { id: lvl, name: doc.levels[lvl].name, floor: doc.levels[lvl].floor, ofName: (doc.objects[doc.levels[lvl].of] && doc.objects[doc.levels[lvl].of].meta.name) || null };

  return {
    camera: { id: cam.id, name: (cam.meta && cam.meta.name) || "Camera " + cam.id, ...ray },
    campaign: doc.name,
    level: levelInfo,
    indoors,
    subterranean,
    standing: envHere.text,
    places: envHere.within.map(p => p.name),
    lore: loreHere.map(r => r.name || r.word),
    wallAheadDist,
    fovDeg,
    range: landscapeRange,
    visible: visible.slice(0, 28)
  };
}

// Build the Nano Banana 3 first-person eye-level image generation prompt from `describeCameraView`.
// Uses concrete positive camera/composition language (1.6m camera height, ground in lower third, sky/ceiling above,
// horizontal 35mm lens) and avoids negative tokens ("top-down", "floorplan", "blueprint") that bias image models overhead.
export function buildCameraPrompt(view, { style = "painterly", aspectRatio = "", darkmode = false, extraNotes = "", hasMapRef = false } = {}) {
  const st = CAMERA_STYLES[style] || CAMERA_STYLES.painterly;
  const locParts = [];
  if (view.places.length) locParts.push(view.places.join(", inside "));
  if (view.level.floor !== 0) {
    const floorDesc = view.level.floor < 0 ? `underground level (${view.level.name})` : `upper floor (${view.level.name})`;
    locParts.push(floorDesc);
  }
  const setting = locParts.length ? locParts.join(" — ") : (view.standing || "a fantasy RPG setting");
  const hasMagma = view.visible.some(v => /magma|lava/i.test(v.desc));
  const lighting = view.subterranean
    ? (hasMagma
      ? "dramatic flickering warm torchlight mixed with deep orange-red underglow rising from molten magma against damp subterranean stone"
      : "flickering warm torchlight and iron sconces casting deep dramatic shadows across damp subterranean rock and dressed masonry")
    : view.indoors
      ? (view.level.floor < 0
        ? "flickering warm torchlight and iron sconces casting deep dramatic shadows across damp stone"
        : (darkmode ? "warm candle, lantern, and hearth firelight with rich evening shadows" : "warm daylight streaming through windows mixed with soft hearth and lantern glow"))
      : (darkmode ? "moonlit twilight atmosphere with crisp starlight and warm distant lantern glow" : "natural golden-hour daylight with rich atmospheric depth");

  const byZone = z => view.visible.filter(v => v.zone === z).map(v => `${v.desc} (${v.where}, ~${v.dist}m)`);
  const fg = byZone("foreground"), mg = byZone("midground"), bg = byZone("background");

  const cameraFraming = view.subterranean
    ? "First-person ground-level eye-level underground view from an explorer standing inside a subterranean chamber or cavern (camera 1.6m off the floor, horizontal 35mm wide-angle lens looking straight ahead at eye height). Rough stone or worn flagstones fill the lower third, carved masonry or raw limestone cave walls enclose the sides, vaulted stone or jagged cavern rock spans the ceiling overhead, and subterranean features stand in true human-scale one-point perspective."
    : view.indoors
      ? "First-person ground-level eye-level interior view from a person standing inside the room (camera 1.6m off the floor, horizontal 35mm wide-angle lens looking straight across at eye height). The floor stretches away in the lower third of the frame, walls rise vertically around the viewer, ceiling beams or vaulting span the top of the frame, and furniture stands upright in true human-scale one-point perspective."
      : "First-person ground-level eye-level landscape view from a traveler standing on the ground (camera 1.6m above the ground, horizontal 35mm wide-angle lens looking straight toward the horizon). Ground and terrain underfoot fill the lower third of the frame, the horizon cuts horizontally across the middle, open sky fills the upper third, and buildings, walls, trees, and landforms rise vertically upward against the sky in true human-scale perspective.";

  const lines = [
    cameraFraming,
    "",
    `Style: ${st.prompt}.`,
    `Location: Standing ${view.subterranean ? "underground" : view.indoors ? "indoors" : "outdoors"} at ${setting}, looking ${view.camera.compass}. Ground/floor directly beneath the viewer's feet: ${view.standing}.`,
    `Lighting & atmosphere: ${lighting}.`
  ];
  if (view.wallAheadDist !== null) {
    lines.push(view.subterranean
      ? `Chamber depth: A solid subterranean rock or stone wall rises approximately ${view.wallAheadDist} metres directly ahead, closing off the passage.`
      : `Room depth: An interior stone-and-timber wall stands upright approximately ${view.wallAheadDist} metres directly ahead, closing off the far end of the room.`);
  }
  const fgLbl = view.indoors ? "Foreground (close, <4m)" : "Foreground (close, <25m)";
  const mgLbl = view.indoors ? "Midground (4–12m)" : "Midground (25–150m)";
  const bgLbl = view.indoors ? "Background (>12m)" : "Background & horizon (>150m)";
  if (fg.length) lines.push(`${fgLbl}: ${fg.join("; ")}.`);
  if (mg.length) lines.push(`${mgLbl}: ${mg.join("; ")}.`);
  if (bg.length) lines.push(`${bgLbl}: ${bg.join("; ")}.`);
  if (!fg.length && !mg.length && !bg.length) {
    lines.push(`View ahead: An open vista of ${view.standing}, stretching horizontally toward the distant horizon under the sky.`);
  }
  if (extraNotes && extraNotes.trim()) {
    lines.push(`Additional details: ${extraNotes.trim()}`);
  }
  const frameTag = aspectRatio ? `${aspectRatio} ` : "";
  lines.push("");
  lines.push(`Composition: full-bleed ${frameTag}horizontal eye-level 35mm shot from standing human height (1.6m), grounded natural depth of field, lived-in medieval fantasy textures, clean artwork with no borders or text.`);
  if (hasMapRef) {
    lines.push("Layout reference note: Use the attached flat schematic ONLY to place objects left-to-right and near-to-far (the viewer stands at the red marker facing upward). Re-shoot the entire scene from inside at standing 1.6m human eye level looking horizontally forward with sky or ceiling overhead.");
  }
  return lines.join("\n");
}
