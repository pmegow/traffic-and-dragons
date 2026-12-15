// core/assistant.js — AI MAP ASSISTANT (TODO rows 74, 77, 85, modeled on TnD's designer-assistant.js): pure, zero-DOM
// prompt context builder, resilient JSON parser/repairer (including truncated-response salvage), symbolic $ref
// resolver for multi-level builds, architectural macro ops (`room`, `stairs`), detached dry-run validator, and
// staged multi-pass build orchestrator (`runAssistantBuild`) with self-healing per-step retry.
// Every AI-proposed change is validated on a detached clone (`createStore`) before the user ever sees an "Apply"
// button; invalid ops are refused loudly and never touch the live map.
import { TYPES, inDoc } from "./types.js";
import { createStore } from "./ops.js";
import { FILLS, LINES, BORDERS, LABELS, LORE, MARKERS, INTERIORS, WAYS, STATES } from "./tables.js";
import { levelsOf, levelOf, isSubterranean, LEVEL_LIMITS } from "./levels.js";
import { SUBTERRANEAN_PRESETS, generateSubterranean } from "./subterranean.js";
import { isNonNarrative } from "./list.js";
import { META_LIMITS } from "./doc.js";
import { outlineOf } from "./outline.js";
import { wholeTurn } from "./geom.js";
import { roomObject, wallSpot, wallObject, OPENINGS, PLAN, FLOORS } from "./plan.js";
import { dressOps } from "./dress.js";
import { MapError } from "./errors.js";

const r3 = n => Math.round(n * 1000) / 1000;
const roundPts = pts => pts.map(([x, y]) => [r3(x), r3(y)]);
const roundGeom = g => g.pts ? { ...g, pts: roundPts(g.pts) } : { ...g, x: r3(g.x), y: r3(g.y) };

// Find the matching closing brace/bracket starting at index `start` (respecting strings & escapes). Returns -1 if unclosed.
function findBalancedEnd(text, start, openCh = "{", closeCh = "}") {
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (esc) { esc = false; continue; }
    if (ch === "\\" && inStr) { esc = true; continue; }
    if (ch === '"') { inStr = !inStr; continue; }
    if (inStr) continue;
    if (ch === openCh) depth++;
    else if (ch === closeCh) { depth--; if (depth === 0) return i; }
  }
  return -1;
}

function tryParseObject(slice) {
  try {
    const parsed = JSON.parse(slice);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    try {
      const cleaned = slice.replace(/,\s*([}\]])/g, "$1");
      const parsed = JSON.parse(cleaned);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
    } catch { return null; }
  }
}

// Salvage a truncated JSON response (e.g. model hit MAX_TOKENS mid-"ops" array): recovers `reply` and every
// complete top-level operation object inside `"ops": [ ...` before the cut-off point.
function salvageTruncatedJson(text) {
  let reply = "";
  const replyKey = /"reply"\s*:\s*"/.exec(text);
  if (replyKey) {
    const start = replyKey.index + replyKey[0].length - 1;
    let esc = false, end = -1;
    for (let i = start + 1; i < text.length; i++) {
      const ch = text[i];
      if (esc) { esc = false; continue; }
      if (ch === "\\") { esc = true; continue; }
      if (ch === '"') { end = i; break; }
    }
    if (end > start) {
      try { reply = JSON.parse(text.slice(start, end + 1)); } catch { reply = text.slice(start + 1, end); }
    }
  }

  const ops = [];
  const opsKey = /"ops"\s*:\s*\[/.exec(text);
  if (opsKey) {
    let i = opsKey.index + opsKey[0].length;
    while (i < text.length) {
      while (i < text.length && /[\s,]/.test(text[i])) i++;
      if (i >= text.length || text[i] === "]") break;
      if (text[i] !== "{") break;
      const end = findBalancedEnd(text, i, "{", "}");
      if (end < 0) break; // truncated inside this op — stop cleanly before it
      const parsed = tryParseObject(text.slice(i, end + 1));
      if (!parsed) break;
      ops.push(parsed);
      i = end + 1;
    }
  }

  if (!ops.length && !reply) return null;
  return {
    reply: reply || `Response was cut short by the model's token limit; salvaged ${ops.length} complete operations.`,
    ops,
    _salvaged: true
  };
}

// Extract and parse a JSON object from raw LLM text (handles markdown fences, leading/trailing prose with stray
// braces, trailing commas, and truncated mid-array responses). Throws an actionable Error if unrecoverable.
export function repairJson(raw, { truncated = false } = {}) {
  if (typeof raw !== "string" || !raw.trim()) {
    throw new Error(truncated
      ? "The AI hit its output token limit while thinking and returned no JSON. Try a shorter request or a different model."
      : "Empty response from AI.");
  }
  let text = raw.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) text = fence[1].trim();
  else if (text.startsWith("```")) text = text.replace(/^```(?:json)?\s*/i, "").trim();

  // Scan candidate `{` starts so a stray `{` in non-JSON preamble cannot derail a valid JSON object after it
  let sawStart = false, sawUnclosed = false;
  for (let pos = text.indexOf("{"); pos >= 0; pos = text.indexOf("{", pos + 1)) {
    sawStart = true;
    const end = findBalancedEnd(text, pos, "{", "}");
    if (end < 0) { sawUnclosed = true; break; }
    const parsed = tryParseObject(text.slice(pos, end + 1));
    if (parsed && (Object.hasOwn(parsed, "ops") || Object.hasOwn(parsed, "reply"))) return parsed;
    if (parsed && pos === text.indexOf("{")) return parsed;
  }

  // If truncated or unclosed, attempt safe salvage of every complete op before the cut-off point
  if (sawUnclosed || truncated) {
    const salvaged = salvageTruncatedJson(text);
    if (salvaged) return salvaged;
    throw new Error("The AI hit its output length limit before finishing the JSON response. Try asking for one floor or section at a time (you can build multi-level complexes step-by-step in follow-up prompts).");
  }
  if (!sawStart) throw new Error("AI response did not contain a JSON object.");
  throw new Error("Could not parse AI JSON response.");
}

// Oriented local frame of a polygon area (dominant longest edge = local +u axis) so an LLM can place
// doors, windows, and furniture accurately even inside rotated buildings.
function polygonFrame(pts) {
  if (!Array.isArray(pts) || pts.length < 3) return null;
  let best = 0, u = [1, 0];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len > best) { best = len; u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]; }
  }
  const v = [-u[1], u[0]];
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const [x, y] of pts) {
    const pu = x * u[0] + y * u[1], pv = x * v[0] + y * v[1];
    if (pu < u0) u0 = pu; if (pu > u1) u1 = pu;
    if (pv < v0) v0 = pv; if (pv > v1) v1 = pv;
  }
  const uc = (u0 + u1) / 2, vc = (v0 + v1) / 2;
  const cx = uc * u[0] + vc * v[0], cy = uc * u[1] + vc * v[1];
  const angleDeg = wholeTurn(Math.atan2(u[1], u[0]) * 180 / Math.PI);
  const walls = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.3) continue;
    const turn = wholeTurn(Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI);
    walls.push({
      edge: i,
      from: [r3(a[0]), r3(a[1])],
      to: [r3(b[0]), r3(b[1])],
      mid: [r3((a[0] + b[0]) / 2), r3((a[1] + b[1]) / 2)],
      length: r3(len),
      wallTurnDeg: turn
    });
  }
  return {
    centre: [r3(cx), r3(cy)],
    width: r3(u1 - u0),
    depth: r3(v1 - v0),
    angleDeg,
    u: [r3(u[0]), r3(u[1])],
    v: [r3(v[0]), r3(v[1])],
    walls
  };
}

function summarizeObject(o, env, full = false) {
  const e = TYPES[o.type];
  const [cx, cy] = e.centre ? e.centre(o, env) : [0, 0];
  const base = {
    id: o.id,
    type: o.type,
    layer: o.layer,
    ...(o.parent !== undefined ? { parent: o.parent } : {}),
    ...(o.level !== undefined ? { level: o.level } : {}),
    ...(o.meta.name ? { name: o.meta.name } : {}),
    centre: [r3(cx), r3(cy)]
  };
  if (!full) {
    const kind = o.props.fill || o.props.style || o.props.icon || o.props.kind || undefined;
    return { ...base, ...(kind ? { kind } : {}), ...(o.props.size ? { size: r3(o.props.size) } : {}) };
  }
  const out = {
    ...base,
    ...(o.scale !== undefined ? { scale: r3(o.scale) } : {}),
    geometry: roundGeom(o.geometry),
    props: o.props,
    ...(Object.keys(o.state).length ? { state: o.state } : {}),
    ...(Object.keys(o.meta).length ? { meta: o.meta } : {})
  };
  if (o.geometry && Array.isArray(o.geometry.pts) && o.geometry.pts.length >= 3) {
    out.localFrame = polygonFrame(outlineOf(o.geometry).pts);
  }
  return out;
}

// Build a compact icon catalog (with real metre sizes where defined) for groups relevant to map authoring & set-dressing.
function iconCatalog(icons) {
  const groups = ["furniture", "plan", "dungeon", "feature", "marker", "pictogram", "terrain"];
  const byGroup = {};
  for (const g of groups) {
    const items = icons.inGroup(g);
    if (!items.length) continue;
    byGroup[g] = items.map(ic => ic.trueSize ? `${ic.id}(${r3(ic.trueSize)}m)` : ic.id);
  }
  return byGroup;
}

// Build compact structured context about the current map, active sheet, selection, children, nearby things,
// levels, and valid tables/icons for the AI prompt.
export function buildContext(doc, env, { selection = [], level = null, buildingKind = null } = {}) {
  const envDoc = inDoc(env, doc);
  const sheetObjs = Object.values(doc.objects).filter(o => levelOf(o) === level);
  const selIds = new Set(selection.filter(id => doc.objects[id] && levelOf(doc.objects[id]) === level));
  const selected = [...selIds].map(id => doc.objects[id]);

  // Existing children or things lying inside selected objects (so AI does not collide with them)
  const childIds = new Set();
  for (const o of sheetObjs) {
    if (selIds.has(o.id) || isNonNarrative(o)) continue;
    if (o.parent !== undefined && selIds.has(o.parent)) { childIds.add(o.id); continue; }
    const oe = TYPES[o.type];
    if (!oe.centre) continue;
    const [cx, cy] = oe.centre(o, envDoc);
    for (const s of selected) {
      const se = TYPES[s.type];
      if (se.covers && se.covers(s, cx, cy, envDoc).length) { childIds.add(o.id); break; }
    }
  }
  const children = [...childIds].map(id => summarizeObject(doc.objects[id], envDoc, true));

  // Nearby objects on the same sheet (up to 24)
  let focus = [0, 0];
  if (selected.length) {
    const cs = selected.map(s => TYPES[s.type].centre ? TYPES[s.type].centre(s, envDoc) : [0, 0]);
    focus = [cs.reduce((a, c) => a + c[0], 0) / cs.length, cs.reduce((a, c) => a + c[1], 0) / cs.length];
  }
  const nearby = sheetObjs
    .filter(o => !selIds.has(o.id) && !childIds.has(o.id) && !isNonNarrative(o))
    .map(o => {
      const c = TYPES[o.type].centre ? TYPES[o.type].centre(o, envDoc) : [0, 0];
      return { o, d: Math.hypot(c[0] - focus[0], c[1] - focus[1]) };
    })
    .sort((a, b) => a.d - b.d)
    .slice(0, 24)
    .map(({ o }) => summarizeObject(o, envDoc, false));

  const lvlInfo = level === null
    ? { id: null, name: "Surface", floor: 0, subterranean: isSubterranean(doc, null) }
    : { id: level, ...doc.levels[level], subterranean: isSubterranean(doc, level) };
  return {
    campaign: doc.name,
    nextId: doc.nextId,
    sheet: lvlInfo,
    ...(buildingKind && Object.hasOwn(INTERIORS, buildingKind) ? { buildingKind, recommendedIcons: INTERIORS[buildingKind].things } : {}),
    selection: selected.map(o => summarizeObject(o, envDoc, true)),
    contents: children,
    nearby,
    levels: levelsOf(doc),
    tables: {
      fills: Object.keys(FILLS),
      lines: Object.keys(LINES),
      borders: Object.keys(BORDERS),
      labels: Object.keys(LABELS),
      lore: Object.keys(LORE),
      markers: Object.keys(MARKERS),
      ways: Object.keys(WAYS),
      subterraneanPresets: Object.keys(SUBTERRANEAN_PRESETS),
      interiors: Object.fromEntries(Object.entries(INTERIORS).map(([k, v]) => [k, v.things]))
    },
    icons: iconCatalog(env.icons)
  };
}

// Build the system prompt for the AI Map Assistant (strict JSON contract, architectural macros, multi-step builds).
export function buildSystemPrompt(context, { allowSteps = true } = {}) {
  const dressKinds = Object.keys(INTERIORS).join("|");
  return [
    "You are an expert tabletop RPG cartographer and interior set-dressing assistant inside TnD Maps 2.",
    "Respond with a SINGLE COMPACT JSON object ONLY — minified or minimal whitespace, NO markdown fences, NO prose outside the JSON:",
    allowSteps
      ? '{"reply":"Concise explanation.","ops":[...],"steps"?:[{"title":"Floor name","level":null|"$lvlRef","task":"What to build on this pass"}]}'
      : '{"reply":"Concise explanation.","ops":[...]}',
    "",
    "COORDINATES & ORIENTATION:",
    "- All coordinates and sizes are in WORLD METRES. +x is East, +y is South.",
    "- Stamp `turn` is degrees clockwise (0 = back faces North, 90 = East, 180 = South, 270 = West).",
    "- IMPORTANT: `props.turn` MUST be strictly > 0 and < 360, or OMITTED for 0°. Never emit turn: 0.",
    "- If a selected building has `localFrame`, its `walls` give exact wall segment endpoints, midpoints, and `wallTurnDeg` for snapping `plan.door` and `plan.window` stamps directly onto walls.",
    "",
    "SYMBOLIC REFS FOR NEW OBJECTS & MULTI-LEVEL BUILDS:",
    '- Any `add`, `level`, `room`, `stairs`, or `subterranean` op may include `"ref": "myName"` (e.g. `"ref": "keep"`, `"ref": "upper"`, `"ref": "dungeon"`, `"ref": "undercroft"`).',
    '- Later ops (and subsequent build steps!) may reference `"$myName"` in `parent`, `level`, `of`, `from`, `to`, `levels`, or `id`, and it resolves to the real allocated ID!',
    "",
    "HIGH-LEVEL ARCHITECTURAL MACROS (PREFERRED — compact, exact wall snapping, auto-linked stairs, procedural dungeons/caverns):",
    `A. Room macro: { "op": "room", "ref"?: "tag", "x": n, "y": n, "w": n, "h": n, "name"?: "Throne Room", "notes"?: "...", "fill"?: "floor"|"flagstone"|"cobbles", "parent"?: "<id|$ref>", "level"?: "<levelId|$ref>", "wall"?: 0.25, "walls"?: true, "doors"?: [{"wall":"north"|"south"|"east"|"west","at"?:0.5|[0.25,0.75],"state"?:"open"|"locked"|"barred"|"secret","name"?: "...","ref"?: "..."}], "windows"?: [{"wall":"...","at"?:0.5|[0.25,0.75]}], "dress"?: "${dressKinds}" }`,
    '   - Automatically creates the walled floor polygon (defaults to `flagstone` on subterranean sheets, `floor` otherwise), snaps every door & window cleanly onto the exact wall with proper turn & parent, and when `dress` is set, procedurally furnishes the room clear of doorways! You can still add custom bespoke stamps (throne dais, kitchen ovens/cauldrons, torture gear, NPCs) with `add` ops afterward.',
    'B. Multi-level stair stack: { "op": "stairs", "ref"?: "main_stair", "x": n, "y": n, "w": n, "h": n, "name"?: "Keep Stairs", "across"?: false, "parent"?: "<surfaceId|$ref>", "levels": ["$dungeon", null, "$upper", "$battlements"] }',
    '   - Places aligned stair areas at the exact same world coordinates on every listed floor (`null` = surface ground floor) with explicit `goes: "up"|"down"` directional arrows and automatically creates all cross-level `leads up to` / `leads down to` links!',
    'C. Subterranean complex macro: { "op": "subterranean", "ref"?: "undercroft", "preset"?: "hybrid"|"dungeon"|"cavern"|"flooded", "center"?: [x, y], "width"?: 48, "height"?: 52, "dungeonShare"?: 0..1, "river"?: true, "pools"?: 0..1, "furnish"?: true, "seed"?: n, "name"?: "The Undercroft", "level"?: null|"$lvlRef" }',
    '   - Generates a complete, editable subterranean complex (worked flagstone rooms, masonry corridors, wall-snapped doors, organic caverns, winding cave tunnels, underground river with breached walls, rocky islands & plank bridges, murky/magma/chasm pockets, explicit up/down stairs, and dungeon props) grouped under one named container (`ref` binds to the group ID so you can add bespoke NPCs, treasures, or lore regions inside afterward). Auto-enables subterranean rock mode and anchors onto any existing arrival stair on that sheet!',
    "",
    "PRIMITIVE OPERATIONS (`ops` array — leave `ops: []` if giving advice only):",
    '1. Add object: { "op": "add", "ref"?: "tag", "object": { "type": "stamp"|"area"|"line"|"label"|"region", "parent"?: "<id|$ref>", "level"?: "<levelId|$ref>", "layer"?: "<layerId>", "geometry": ..., "scale"?: <number>, "props": ..., "state"?: {"locked"?:true,"secret"?:true,"open"?:true,"barred"?:true}, "meta"?: { "name"?: "...", "notes"?: "...", "publicNotes"?: "...", "tags"?: [...] } } }',
    '   - stamp: geometry { "x": n, "y": n }, props { "icon": "<valid icon id>", "variant": 0, "size": <metres>, "turn"?: <1..359>, "kind"?: "party"|"npc"|"note"|"thing" }',
    '   - area: geometry { "pts": [[x,y], ...], "straight": true }, props { "fill": "<valid fill>", "border"?: { "style": "<valid border>", "width": <metres> }, "goes"?: "up"|"down", "across"?: true }  (always set `goes: "up"` or `"down"` on `fill: "stairs"` so up/down direction arrows render!)',
    '   - line: geometry { "pts": [[x,y], ...], "straight": true }, scale: 0.05, props { "style": "<valid line>", "width"?: <metres> }',
    '   - label: geometry { "x": n, "y": n }, scale: 0.04, props { "style": "plank"|"banner"|"slip"|"italic", "text": "..." }',
    '2. Add stacked level (of a surface place): { "op": "level", "ref"?: "lvlTag", "level": { "name": "Upper Keep", "of": "<surfaceId|$ref>", "floor": 1, "subterranean"?: true } }  (floor is integer != 0: 1, 2 for upper; -1, -2 for dungeon/cellar; `floor < 0` defaults `subterranean: true` unless set `false`).',
    '   - IMPORTANT: objects on a level (`level: "$lvlTag"`) MUST NOT set `parent` to a surface object — omit `parent` or parent only to an object on that SAME level!',
    '3. Update object: { "op": "set", "id": "<id|$ref>", "changes": { "props.fill": "floor", "props.border": { "style": "masonry", "width": 0.2 }, "meta.name": "...", "geometry": ... } } (null deletes a key).',
    '4. Remove object: { "op": "remove", "id": "<id>", "parts"?: true }',
    '5. Move / Turn / Scale: { "op": "move", "id": "<id>", "dx": n, "dy": n, "alone"?: true } | { "op": "turn", "id": "<id>", "by": deg, "x": cx, "y": cy }',
    '6. Link two objects (including across levels): { "op": "link", "link": { "from": "<id|$ref>", "to": "<id|$ref>", "label": "leads up to", "back": "leads down to" } }',
    '7. Toggle subterranean bedrock & Dyson crosshatching on Surface sheet: { "op": "sheet", "subterranean": true | null } (for standalone dungeons/Underdark maps; subterranean fills: `flagstone`, `cavern`, `pool`, `magma`, `chasm`; subterranean lines: `corridor`, `tunnel`, `ledge`, `bridge`, `river`).',
    ...(allowSteps ? [
      "",
      "STAGED MULTI-PASS BUILDS (USE FOR LARGE / MULTI-LEVEL REQUESTS):",
      '- For multi-level buildings (e.g. a 3+ level Keep, castle, tower, or large multi-wing dungeon), DO NOT dump every room and prop of every floor in one giant turn!',
      '- Instead, in this FIRST response: put the foundation in `ops` (outer keep footprint on surface with `"ref": "keep"`, all `"level"` ops with refs like `"$dungeon"`, `"$upper"`, `"$top"`, and any `"stairs"` stack connecting them), AND return `"steps": [...]` with 2–6 focused build steps (one per floor or wing, each setting `"level"` to `null` for surface or `"$lvlRef"`).',
      '- The editor will automatically execute each step in sequence with live progress and merge every pass into ONE undoable proposal. For small single-room / set-dress / advice requests, omit `"steps"` and finish in this single turn.'
    ] : [
      "",
      "CURRENT BUILD STEP RULE:",
      '- You are executing ONE step of an active multi-step build. Do NOT emit `"steps"`. Emit ONLY compact `{"reply":"...","ops":[...]}` for this single step, using `room` macros + bespoke `add` stamps.'
    ]),
    "",
    "SET-DRESSING & DESIGN RULES:",
    "- When set-dressing an area whose fill is `building`, first `set` its `props.fill` to `\"floor\"` and `props.border` to `{ \"style\": \"masonry\", \"width\": 0.2 }`.",
    "- Set `parent` on surface interior rooms, doors, windows, partitions, stairs, and furniture to the building's `id` (same sheet only!).",
    "- ONLY use icon IDs listed in `icons` below! Match their real-world metre sizes (e.g. `plan.door` 0.9–1.2m, `plan.window` 0.9–1.2m, `furniture.*` at their listed size).",
    "- Keep ALL interior furniture wholly INSIDE its room polygon with clearance from walls, doorways, and existing `contents`.",
    "- Align furniture `turn` to `localFrame.angleDeg` so items sit flush even in rotated buildings.",
    "",
    "CURRENT MAP CONTEXT (JSON):",
    JSON.stringify(context)
  ].join("\n");
}

function resolveRefValue(v, refs, opIdx) {
  if (typeof v !== "string" || !v.startsWith("$")) return v;
  const key = v.slice(1);
  if (!refs.has(key)) throw new Error(`Unknown reference "${v}" at op #${opIdx + 1} (no earlier op defined ref "${key}").`);
  return refs.get(key);
}

// Parse rectangular bounds from { x, y, w, h }, { from: [x0, y0], to: [x1, y1] }, or { pts: [[x, y], ...] }.
function rectBounds(op, opIdx) {
  let x0, y0, x1, y1;
  if (Array.isArray(op.from) && op.from.length >= 2 && Array.isArray(op.to) && op.to.length >= 2) {
    x0 = Math.min(Number(op.from[0]), Number(op.to[0]));
    x1 = Math.max(Number(op.from[0]), Number(op.to[0]));
    y0 = Math.min(Number(op.from[1]), Number(op.to[1]));
    y1 = Math.max(Number(op.from[1]), Number(op.to[1]));
  } else if (Array.isArray(op.pts) && op.pts.length >= 2) {
    const xs = op.pts.map(p => Number(p && p[0])), ys = op.pts.map(p => Number(p && p[1]));
    x0 = Math.min(...xs); x1 = Math.max(...xs);
    y0 = Math.min(...ys); y1 = Math.max(...ys);
  } else {
    const x = Number(op.x), y = Number(op.y), w = Number(op.w), h = Number(op.h);
    x0 = Math.min(x, x + w); x1 = Math.max(x, x + w);
    y0 = Math.min(y, y + h); y1 = Math.max(y, y + h);
  }
  if (![x0, y0, x1, y1].every(Number.isFinite) || x1 <= x0 || y1 <= y0) {
    throw new Error(`Invalid rectangle dimensions at op #${opIdx + 1} (${op.op}): need finite x, y, w > 0, h > 0 (or from/to).`);
  }
  return { x0: r3(x0), y0: r3(y0), x1: r3(x1), y1: r3(y1), w: r3(x1 - x0), h: r3(y1 - y0) };
}

// Resolve a macro `level` field (null / "" / "surface" / 0 -> null; "$ref" or level id -> real level id).
function resolveMacroLevel(rawLevel, doc, fallbackLevel, refs, opIdx) {
  if (rawLevel === undefined) return fallbackLevel;
  if (rawLevel === null || rawLevel === "" || rawLevel === 0 || (typeof rawLevel === "string" && rawLevel.toLowerCase() === "surface")) return null;
  const resolved = resolveRefValue(rawLevel, refs, opIdx);
  if (typeof resolved !== "string" || !Object.hasOwn(doc.levels, resolved)) {
    throw new Error(`Unknown level "${rawLevel}" at op #${opIdx + 1}.`);
  }
  return resolved;
}

function cleanMeta(src) {
  const m = {};
  const srcMeta = src.meta && typeof src.meta === "object" ? src.meta : {};
  const name = typeof src.name === "string" ? src.name : srcMeta.name;
  const notes = typeof src.notes === "string" ? src.notes : srcMeta.notes;
  const publicNotes = typeof src.publicNotes === "string" ? src.publicNotes : srcMeta.publicNotes;
  const tags = Array.isArray(src.tags) ? src.tags : srcMeta.tags;
  if (typeof name === "string" && name.trim()) m.name = name.trim().slice(0, META_LIMITS.name);
  if (typeof notes === "string" && notes.trim()) m.notes = notes.trim();
  if (typeof publicNotes === "string" && publicNotes.trim()) m.publicNotes = publicNotes.trim();
  if (Array.isArray(tags) && tags.length) m.tags = tags.filter(t => typeof t === "string" && t.trim()).map(t => t.trim());
  return Object.keys(m).length ? m : null;
}

function cleanState(rawState) {
  if (!rawState) return null;
  const out = {};
  if (typeof rawState === "string") {
    const k = rawState.trim().toLowerCase();
    if (Object.hasOwn(STATES, k)) out[k] = true;
  } else if (Array.isArray(rawState)) {
    for (const s of rawState) {
      if (typeof s === "string" && Object.hasOwn(STATES, s.trim().toLowerCase())) out[s.trim().toLowerCase()] = true;
    }
  } else if (typeof rawState === "object") {
    for (const [k, v] of Object.entries(rawState)) {
      if (v === true && Object.hasOwn(STATES, k)) out[k] = true;
    }
  }
  return Object.keys(out).length ? out : null;
}

const WALL_SIDE = { n: "north", north: "north", s: "south", south: "south", e: "east", east: "east", w: "west", west: "west" };
function wallEdgePoint(b, rawWall, t) {
  const side = WALL_SIDE[String(rawWall || "").trim().toLowerCase()];
  if (!side) return null;
  const frac = Math.max(0.08, Math.min(0.92, Number.isFinite(Number(t)) ? Number(t) : 0.5));
  if (side === "north") return [b.x0 + b.w * frac, b.y0];
  if (side === "south") return [b.x0 + b.w * frac, b.y1];
  if (side === "west") return [b.x0, b.y0 + b.h * frac];
  return [b.x1, b.y0 + b.h * frac];
}

// Forgiving synonyms for `room.dress` -> canonical INTERIORS keys (deterministic, no guessing on ambiguous rooms).
const DRESS_ALIASES = {
  prison: "jail", dungeon: "jail", cells: "jail",
  bedroom: "home", bedchamber: "home", quarters: "home",
  chapel: "church", shrine: "church",
  study: "library", vault: "bank", treasury: "bank",
  undercroft: "undercroft",
  cave: "cavern", caverns: "cavern", grotto: "cavern",
  tomb: "crypt", catacomb: "crypt", catacombs: "crypt",
  mines: "mine", shaft: "mine"
};
function resolveDressKind(raw) {
  if (typeof raw !== "string" || !raw.trim()) return null;
  const key = raw.trim().toLowerCase().replace(/[\s_-]+/g, "");
  if (Object.hasOwn(INTERIORS, key)) return key;
  const rawLower = raw.trim().toLowerCase();
  if (Object.hasOwn(DRESS_ALIASES, rawLower)) return DRESS_ALIASES[rawLower];
  return null;
}

// Macro expander: `room` -> walled floor area + wall-snapped doors & windows + optional procedural interior furnishing.
function expandRoomMacro(rawOp, { sim, env, level, refs, opIdx, emit }) {
  const b = rectBounds(rawOp, opIdx);
  const ref = typeof rawOp.ref === "string" && rawOp.ref.trim() ? rawOp.ref.trim().replace(/^\$/, "") : null;
  const targetLevel = resolveMacroLevel(rawOp.level, sim.doc, level, refs, opIdx);
  let parent = rawOp.parent !== undefined && rawOp.parent !== null && rawOp.parent !== ""
    ? resolveRefValue(rawOp.parent, refs, opIdx) : undefined;
  if (parent !== undefined && sim.doc.objects[parent] && levelOf(sim.doc.objects[parent]) !== targetLevel) {
    parent = undefined;
  }

  const wall = Number.isFinite(Number(rawOp.wall)) && Number(rawOp.wall) > 0 ? Number(rawOp.wall) : 0.25;
  const defaultFill = isSubterranean(sim.doc, targetLevel) ? "flagstone" : "floor";
  const fill = typeof rawOp.fill === "string" && Object.hasOwn(FLOORS, rawOp.fill) ? rawOp.fill : defaultFill;
  const roomObj = roomObject([b.x0, b.y0], [b.x1, b.y1], { wall, walls: rawOp.walls !== false, fill });
  if (parent !== undefined) roomObj.parent = parent;
  if (targetLevel !== null) roomObj.level = targetLevel;
  else if (level !== null) roomObj.level = null;
  const meta = cleanMeta(rawOp);
  if (meta) roomObj.meta = meta;

  const roomId = emit({ op: "add", object: roomObj }, ref);
  const createdRoom = sim.doc.objects[roomId];
  // Strip `level` on a one-object doc copy so `wallSpot` inspects THIS room's walls regardless of sheet
  const roomForSnap = { ...createdRoom };
  delete roomForSnap.level;
  const snapDoc = { levels: {}, objects: { [roomId]: roomForSnap } };

  const placeOpenings = (list, iconId) => {
    if (!Array.isArray(list)) return;
    const icon = env.icons.get(iconId);
    const size = (icon && icon.trueSize) || 0.9;
    for (const item of list) {
      const spec = typeof item === "string" ? { wall: item } : (item && typeof item === "object" ? item : null);
      if (!spec || !spec.wall) continue;
      const fracs = Array.isArray(spec.at) ? spec.at : [spec.at !== undefined ? spec.at : 0.5];
      for (let fi = 0; fi < fracs.length; fi++) {
        const pt = wallEdgePoint(b, spec.wall, fracs[fi]);
        if (!pt) continue;
        const spot = wallSpot(snapDoc, pt[0], pt[1], 0.6, size, env);
        if (!spot || spot.wall !== roomId) continue;
        const opening = wallObject(spot, env, iconId);
        if (targetLevel !== null) opening.level = targetLevel;
        const oMeta = cleanMeta(spec);
        if (oMeta) opening.meta = oMeta;
        const oState = cleanState(spec.state);
        if (oState) opening.state = oState;
        const oRef = fi === 0 && typeof spec.ref === "string" && spec.ref.trim() ? spec.ref.trim().replace(/^\$/, "") : null;
        emit({ op: "add", object: opening }, oRef);
      }
    }
  };

  placeOpenings(rawOp.doors, OPENINGS.door.icon);
  placeOpenings(rawOp.windows, OPENINGS.window.icon);

  const dressKind = resolveDressKind(rawOp.dress);
  if (dressKind) {
    const seed = Number.isInteger(rawOp.seed) ? rawOp.seed : opIdx;
    const res = dressOps(sim.doc, env, roomId, dressKind, seed, { openings: false });
    if (res && res.ops.length) {
      for (const dop of res.ops) emit(dop, null);
    }
  }
}

// Macro expander: `stairs` -> aligned stair areas across multiple floors + automatic cross-level links.
function expandStairsMacro(rawOp, { sim, level, refs, opIdx, emit }) {
  const b = rectBounds(rawOp, opIdx);
  const ref = typeof rawOp.ref === "string" && rawOp.ref.trim() ? rawOp.ref.trim().replace(/^\$/, "") : null;
  let surfaceParent = rawOp.parent !== undefined && rawOp.parent !== null && rawOp.parent !== ""
    ? resolveRefValue(rawOp.parent, refs, opIdx) : undefined;
  if (surfaceParent !== undefined && sim.doc.objects[surfaceParent] && levelOf(sim.doc.objects[surfaceParent]) !== null) {
    surfaceParent = undefined;
  }

  const rawLevels = Array.isArray(rawOp.levels) && rawOp.levels.length ? rawOp.levels : [level];
  const byFloor = new Map();
  for (const entry of rawLevels) {
    const lvlId = resolveMacroLevel(entry, sim.doc, null, refs, opIdx);
    const floor = lvlId === null ? 0 : sim.doc.levels[lvlId].floor;
    if (!byFloor.has(floor)) byFloor.set(floor, { levelId: lvlId, floor });
  }
  const floors = [...byFloor.values()].sort((a, z) => a.floor - z.floor);
  if (!floors.length) throw new Error(`Stairs macro at op #${opIdx + 1} needs at least one valid floor in \`levels\`.`);

  const wall = Number.isFinite(Number(rawOp.wall)) && Number(rawOp.wall) > 0 ? Number(rawOp.wall) : PLAN.wall;
  const meta = cleanMeta(rawOp);
  const ids = [];

  for (let i = 0; i < floors.length; i++) {
    const { levelId, floor } = floors[i];
    const goes = floors.length === 1
      ? (rawOp.goes === "down" ? "down" : "up")
      : (i === floors.length - 1 ? "down" : "up");
    const stairObj = roomObject([b.x0, b.y0], [b.x1, b.y1], { fill: "stairs", wall, walls: rawOp.walls !== false });
    stairObj.props.goes = goes;
    if (rawOp.across === true) stairObj.props.across = true;
    if (levelId !== null) stairObj.level = levelId;
    else if (surfaceParent !== undefined) stairObj.parent = surfaceParent;
    if (meta) stairObj.meta = structuredClone(meta);
    const floorRef = ref ? `${ref}_${floor}` : null;
    const stairId = emit({ op: "add", object: stairObj }, floorRef);
    if (ref && (floor === 0 || !refs.has(ref))) refs.set(ref, stairId);
    ids.push(stairId);
  }

  for (let i = 0; i + 1 < ids.length; i++) {
    emit({ op: "link", link: { from: ids[i], to: ids[i + 1], label: "leads up to", back: "leads down to" } }, null);
  }
}

// Macro expander: `subterranean` -> full editable procedural dungeon/cavern/river complex stamped via core/subterranean.js.
function expandSubterraneanMacro(rawOp, { sim, env, level, refs, opIdx, emit }) {
  const ref = typeof rawOp.ref === "string" && rawOp.ref.trim() ? rawOp.ref.trim().replace(/^\$/, "") : null;
  const targetLevel = resolveMacroLevel(rawOp.level, sim.doc, level, refs, opIdx);
  const rawPreset = typeof rawOp.preset === "string" ? rawOp.preset.trim().toLowerCase() : "";
  const preset = Object.hasOwn(SUBTERRANEAN_PRESETS, rawPreset) ? rawPreset : "hybrid";
  const opts = { level: targetLevel, preset };
  if (Array.isArray(rawOp.center) && rawOp.center.length >= 2 && Number.isFinite(Number(rawOp.center[0])) && Number.isFinite(Number(rawOp.center[1]))) {
    opts.center = [Number(rawOp.center[0]), Number(rawOp.center[1])];
  } else if (Number.isFinite(Number(rawOp.x)) && Number.isFinite(Number(rawOp.y))) {
    opts.center = [Number(rawOp.x), Number(rawOp.y)];
  }
  const w = Number(rawOp.width !== undefined ? rawOp.width : rawOp.w);
  const h = Number(rawOp.height !== undefined ? rawOp.height : rawOp.h);
  if (Number.isFinite(w) && w > 0) opts.width = w;
  if (Number.isFinite(h) && h > 0) opts.height = h;
  if (rawOp.dungeonShare !== undefined && Number.isFinite(Number(rawOp.dungeonShare))) opts.dungeonShare = Number(rawOp.dungeonShare);
  if (rawOp.river !== undefined) opts.river = Boolean(rawOp.river);
  if (rawOp.pools !== undefined && Number.isFinite(Number(rawOp.pools))) opts.pools = Number(rawOp.pools);
  if (rawOp.furnish !== undefined) opts.furnish = Boolean(rawOp.furnish);
  if (rawOp.maze !== undefined) opts.maze = Boolean(rawOp.maze);
  if (rawOp.anchor !== undefined) opts.anchor = Boolean(rawOp.anchor);
  if (rawOp.seed !== undefined && Number.isFinite(Number(rawOp.seed))) opts.seed = Math.floor(Number(rawOp.seed));
  else opts.seed = (opIdx + 1) * 17 + 7;
  if (typeof rawOp.name === "string" && rawOp.name.trim()) opts.name = rawOp.name.trim();

  const gen = generateSubterranean(sim.doc, inDoc(env, sim.doc), opts);
  for (const gop of gen.ops) {
    const candidate = gop.op === "add" && targetLevel === null && level !== null && gop.object && gop.object.level === undefined
      ? { ...gop, object: { ...gop.object, level: null } }
      : gop;
    const isGroup = ref && gop.op === "add" && gop.object && gop.object.type === "group";
    emit(candidate, isGroup ? ref : null);
  }
}

// Table-dispatched architectural macros (no format bump: expand cleanly into standard Maps2 primitives).
const MACROS = {
  room: expandRoomMacro,
  stairs: expandStairsMacro,
  subterranean: expandSubterraneanMacro
};

// What is put right in an op before it is validated, by the kind of op: NORMALIZE[op.op](copy, context). A kind that
// is not here is validated as it came.
const NORMALIZE = {
  sheet(copy) {
    if (copy.subterranean === false) copy.subterranean = null;
  },
  level(copy, { doc, env, level, refs, opIdx }) {
    if (!(copy.level && typeof copy.level === "object")) return;
    if (copy.level.of !== undefined) copy.level.of = resolveRefValue(copy.level.of, refs, opIdx);
    if (typeof copy.level.name === "string") copy.level.name = copy.level.name.trim().slice(0, LEVEL_LIMITS.name);
    if (copy.level.subterranean === false || copy.level.subterranean === null) delete copy.level.subterranean;
    else if (copy.level.subterranean === undefined && Number.isInteger(copy.level.floor) && copy.level.floor < 0) copy.level.subterranean = true;
  },
  relevel(copy, { refs, opIdx }) {
    if (!(copy.changes && typeof copy.changes === "object")) return;
    if (typeof copy.changes.of === "string") copy.changes.of = resolveRefValue(copy.changes.of, refs, opIdx);
    if (copy.changes.subterranean === false) copy.changes.subterranean = null;
  },
  link(copy, { doc, env, level, refs, opIdx }) {
    if (!(copy.link && typeof copy.link === "object")) return;
    if (copy.link.from !== undefined) copy.link.from = resolveRefValue(copy.link.from, refs, opIdx);
    if (copy.link.to !== undefined) copy.link.to = resolveRefValue(copy.link.to, refs, opIdx);
    if (typeof copy.link.label === "string") copy.link.label = copy.link.label.trim().slice(0, 60);
    if (copy.link.back === null || copy.link.back === "") delete copy.link.back;
    else if (typeof copy.link.back === "string") copy.link.back = copy.link.back.trim().slice(0, 60);
  },
  shift(copy, { doc, env, level, refs, opIdx }) {
    if (!(copy.level !== undefined && copy.level !== null)) return;
    copy.level = resolveRefValue(copy.level, refs, opIdx);
  },
  add(copy, { doc, env, level, refs, opIdx }) {
    if (!(copy.object && typeof copy.object === "object")) return;
    const o = copy.object;
    if (o.parent === null || o.parent === "") delete o.parent;
    else if (o.parent !== undefined) o.parent = resolveRefValue(o.parent, refs, opIdx);
    const explicitSurface = o.level === null || o.level === "" || (typeof o.level === "string" && o.level.toLowerCase() === "surface");
    if (explicitSurface) delete o.level;
    else if (o.level !== undefined) o.level = resolveRefValue(o.level, refs, opIdx);

    // If an object explicitly specifies `level`, drop a cross-sheet `parent` (e.g. surface keep) so validation succeeds
    if (o.level !== undefined && o.parent !== undefined) {
      const whole = doc.objects[o.parent];
      if (whole && levelOf(whole) !== o.level) delete o.parent;
    }
    // Inherit active sheet level if omitted (matching editor/levels.js: onSheet)
    if (o.level === undefined && !explicitSurface && level !== null) {
      const whole = o.parent !== undefined ? doc.objects[o.parent] : null;
      const target = whole ? levelOf(whole) : level;
      if (target !== null) o.level = target;
    }

    if (o.geometry && typeof o.geometry === "object" && o.geometry.straight === false) delete o.geometry.straight;
    if (o.props && typeof o.props === "object") {
      if (o.props.turn !== undefined && typeof o.props.turn === "number" && Number.isFinite(o.props.turn)) {
        const t = wholeTurn(o.props.turn);
        if (t === 0) delete o.props.turn; else o.props.turn = t;
      }
      if (o.props.icon !== undefined) {
        if (o.props.variant === undefined) o.props.variant = 0;
        if (o.props.size === undefined && env && env.icons && env.icons.has(o.props.icon)) {
          o.props.size = env.icons.get(o.props.icon).trueSize || 1.5;
        }
      }
      if (o.props.across === false) delete o.props.across;
      if (o.props.goes === "" || o.props.goes === null) delete o.props.goes;
      if (o.props.border === null || (o.props.border && (o.props.border.style === "none" || !(o.props.border.width > 0)))) {
        delete o.props.border;
      }
    }
    if (o.scale === undefined && (o.props && (o.props.style !== undefined && (o.geometry && o.geometry.pts || o.props.text !== undefined)))) {
      o.scale = 0.05;
    }
    if (o.state !== undefined) {
      const cleaned = cleanState(o.state);
      if (cleaned) o.state = cleaned; else delete o.state;
    }
    if (o.meta && typeof o.meta === "object") {
      if (typeof o.meta.name === "string") {
        const trimmed = o.meta.name.trim().slice(0, META_LIMITS.name);
        if (trimmed) o.meta.name = trimmed; else delete o.meta.name;
      }
      if (o.meta.notes === "" || o.meta.notes === null) delete o.meta.notes;
      if (o.meta.publicNotes === "" || o.meta.publicNotes === null) delete o.meta.publicNotes;
    }
  },
  set(copy, { doc, env, level, refs, opIdx }) {
    if (!(copy.changes && typeof copy.changes === "object")) return;
    if (Object.hasOwn(copy.changes, "parent") && typeof copy.changes.parent === "string") {
      copy.changes.parent = resolveRefValue(copy.changes.parent, refs, opIdx);
    }
    if (Object.hasOwn(copy.changes, "props.turn") && typeof copy.changes["props.turn"] === "number" && Number.isFinite(copy.changes["props.turn"])) {
      const t = wholeTurn(copy.changes["props.turn"]);
      copy.changes["props.turn"] = t === 0 ? null : t;
    }
    if (Object.hasOwn(copy.changes, "props.across") && copy.changes["props.across"] === false) {
      copy.changes["props.across"] = null;
    }
    }
};

// Normalize minor LLM quirks & resolve symbolic "$ref" IDs before strict validation so valid creative intent
// isn't rejected over harmless defaults (turn: 0, straight: false, missing scale/variant/size, cross-sheet parent).
function normalizeOp(op, doc, env, level, refs, opIdx) {
  if (!op || typeof op !== "object" || Array.isArray(op)) return { op, ref: null };
  const copy = structuredClone(op);
  const ref = typeof copy.ref === "string" && copy.ref.trim() ? copy.ref.trim().replace(/^\$/, "") : null;
  delete copy.ref;

  if (copy.id !== undefined) copy.id = resolveRefValue(copy.id, refs, opIdx);

  if (Object.hasOwn(NORMALIZE, copy.op)) NORMALIZE[copy.op](copy, { doc, env, level, refs, opIdx });
  return { op: copy, ref };
}

const DESCRIBE = {
  stamp: (o, label) => `${label} [${o.props.icon}, ${r3(o.props.size)} m${o.props.turn ? ", " + o.props.turn + "°" : ""}] at (${r3(o.geometry.x)}, ${r3(o.geometry.y)})`,
  area: (o, label) => `${label} [fill: ${o.props.fill}${o.props.border ? ", border: " + o.props.border.style : ""}]`,
  line: (o, label) => `${label} [style: ${o.props.style}, ${o.geometry.pts.length} pts]`,
  label: (o, label) => `${label} “${o.props.text}”`
};

function describeObject(o, env) {
  if (!o) return "(none)";
  const title = TYPES[o.type] ? TYPES[o.type].title(o, env) : o.type;
  const label = o.meta && o.meta.name ? `“${o.meta.name}” (${title})` : title;
  return DESCRIBE[o.type] ? DESCRIBE[o.type](o, label) : label;
}

// What an op of each kind is called in the list of proposed changes: DESCRIBE_OP[op.op](…) → { op, label, before, after }.
const DESCRIBE_OP = {
  add(op, beforeDoc, afterDoc, id, env) {
    const o = afterDoc.objects[id];
    const onLvl = o && o.level && afterDoc.levels[o.level] ? ` on ${afterDoc.levels[o.level].name}` : "";
    return { op: "add", label: `Add ${id}${onLvl}: ${describeObject(o, env)}`, before: "—", after: describeObject(o, env) };
  },
  set(op, beforeDoc, afterDoc, id, env) {
    const before = beforeDoc.objects[op.id], after = afterDoc.objects[op.id];
    const keys = Object.keys(op.changes || {}).join(", ");
    return { op: "set", label: `Update ${op.id} (${keys})`, before: describeObject(before, env), after: describeObject(after, env) };
  },
  remove(op, beforeDoc, afterDoc, id, env) {
    const before = beforeDoc.objects[op.id];
    return { op: "remove", label: `Remove ${op.id}${op.parts ? " (+ parts)" : ""}`, before: describeObject(before, env), after: "(removed)" };
  },
  move(op, beforeDoc, afterDoc, id, env) {
    const before = beforeDoc.objects[op.id];
    return { op: "move", label: `Move ${op.id} by (${r3(op.dx)}, ${r3(op.dy)}) m`, before: describeObject(before, env), after: describeObject(afterDoc.objects[op.id], env) };
  },
  turn(op, beforeDoc, afterDoc, id, env) {
    const before = beforeDoc.objects[op.id];
    return { op: "turn", label: `Turn ${op.id} by ${r3(op.by)}°`, before: describeObject(before, env), after: describeObject(afterDoc.objects[op.id], env) };
  },
  scale(op, beforeDoc, afterDoc, id, env) {
    const before = beforeDoc.objects[op.id];
    return { op: "scale", label: `Scale ${op.id} (×${r3(op.sx)}, ×${r3(op.sy)})`, before: describeObject(before, env), after: describeObject(afterDoc.objects[op.id], env) };
  },
  link(op, beforeDoc, afterDoc, id, env) {
    const l = op.link;
    return { op: "link", label: `Link ${l.from} → ${l.to} (“${l.label}”)`, before: "—", after: `${l.from} ${l.label} ${l.to}` };
  },
  level(op, beforeDoc, afterDoc, id, env) {
    const l = op.level;
    return { op: "level", label: `Add level “${l.name}” (floor ${l.floor > 0 ? "+" + l.floor : l.floor}${l.subterranean ? ", subterranean" : ""})`, before: "—", after: `${id}: ${l.name}` };
  },
  relevel(op, beforeDoc, afterDoc) {
    const after = afterDoc.levels[op.id];
    const keys = Object.keys(op.changes || {}).join(", ");
    return { op: "relevel", label: `Update level ${op.id} (${keys})`, before: "—", after: after ? after.name : op.id };
  },
  sheet(op) {
    return { op: "sheet", label: op.subterranean ? "Enable subterranean rock on Surface" : "Disable subterranean rock on Surface", before: "—", after: op.subterranean ? "subterranean" : "surface" };
  }
};

function describeOp(op, beforeDoc, afterDoc, id, env) {
  if (Object.hasOwn(DESCRIBE_OP, op.op)) return DESCRIBE_OP[op.op](op, beforeDoc, afterDoc, id, env);
  return { op: op.op, label: `${op.op} ${op.id || ""}`.trim(), before: "—", after: "applied" };
}

// Expand macros, normalize quirks, resolve $refs, and dry-run every primitive op onto `sim`.
function applyBatchToSim(sim, env, rawOps, { level = null, refs = new Map(), maxOps = 600 } = {}) {
  if (!Array.isArray(rawOps)) throw new Error("AI response field `ops` must be an array.");
  if (rawOps.length > maxOps) throw new Error(`AI proposed ${rawOps.length} operations, exceeding the safety limit of ${maxOps}.`);

  const ops = [];
  const changes = [];
  const counts = {};

  for (let i = 0; i < rawOps.length; i++) {
    const rawOp = rawOps[i];
    const emit = (candidate, explicitRef = null) => {
      if (ops.length >= maxOps) {
        throw new Error(`Expanded operations exceeded the safety limit of ${maxOps}.`);
      }
      const { op, ref } = normalizeOp(candidate, sim.doc, env, level, refs, i);
      const beforeSnap = { objects: { ...sim.doc.objects } };
      let ids;
      try {
        ids = sim.apply(op);
      } catch (e) {
        const reason = e instanceof MapError ? e.reason : e.message;
        throw new Error(`Proposal rejected at op #${i + 1} (${op && op.op || "unknown"}): ${reason}`);
      }
      const id = ids && ids[0];
      const tag = explicitRef || ref;
      if (tag && id) refs.set(tag, id);
      ops.push(op);
      counts[op.op] = (counts[op.op] || 0) + 1;
      changes.push(describeOp(op, beforeSnap, sim.doc, id, inDoc(env, sim.doc)));
      return id;
    };

    if (rawOp && typeof rawOp === "object" && !Array.isArray(rawOp) && Object.hasOwn(MACROS, rawOp.op)) {
      MACROS[rawOp.op](rawOp, { sim, env, level, refs, opIdx: i, emit });
    } else {
      emit(rawOp);
    }
  }

  return { ops, changes, counts };
}

// Dry-run and validate an AI proposal against a detached copy of `doc`.
// Expands architectural macros (`room`, `stairs`) and resolves symbolic `ref` / `"$ref"` placeholders deterministically.
// Throws on any invalid op without mutating `doc`. → { reply, ops, changes, counts, salvaged }
export function prepareProposal(doc, env, parsed, { maxOps = 600, level = null } = {}) {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("AI response must be a JSON object with `reply` and `ops`.");
  }
  const reply = typeof parsed.reply === "string" && parsed.reply.trim() ? parsed.reply.trim() : "Ready to apply the proposed changes.";
  const rawOps = parsed.ops === undefined ? [] : parsed.ops;
  const simDoc = structuredClone(doc);
  const sim = createStore(simDoc, { ...env, doc: simDoc });
  const { ops, changes, counts } = applyBatchToSim(sim, env, rawOps, { level, refs: new Map(), maxOps });
  return { reply, ops, changes, counts, salvaged: !!parsed._salvaged };
}

// Summarize all named $refs created so far (objects with footprints/levels + stacked levels) for multi-step prompts.
function buildRefLedger(doc, refs) {
  const out = {};
  for (const [key, id] of refs.entries()) {
    if (doc.levels[id]) {
      const l = doc.levels[id];
      out["$" + key] = `${id} (level "${l.name}", floor ${l.floor > 0 ? "+" + l.floor : l.floor}, of ${l.of})`;
    } else if (doc.objects[id]) {
      const o = doc.objects[id];
      const name = o.meta && o.meta.name ? `"${o.meta.name}"` : o.type;
      const sheet = o.level && doc.levels[o.level] ? doc.levels[o.level].name : "Surface";
      let geom = "";
      if (o.geometry && Array.isArray(o.geometry.pts) && o.geometry.pts.length >= 3) {
        const bb = outlineOf(o.geometry).bbox;
        geom = `, bounds [${r3(bb[0])},${r3(bb[1])}]..[${r3(bb[2])},${r3(bb[3])}]`;
      } else if (o.geometry && Number.isFinite(o.geometry.x)) {
        geom = `, at (${r3(o.geometry.x)},${r3(o.geometry.y)})`;
      }
      out["$" + key] = `${id} (${name}, ${sheet}${geom})`;
    }
  }
  return out;
}

function resolveStepLevel(rawLevel, doc, refs) {
  if (rawLevel === undefined || rawLevel === null || rawLevel === "" || rawLevel === 0 || String(rawLevel).toLowerCase() === "surface") return null;
  let candidate = rawLevel;
  if (typeof candidate === "string" && candidate.startsWith("$") && refs.has(candidate.slice(1))) {
    candidate = refs.get(candidate.slice(1));
  }
  return typeof candidate === "string" && Object.hasOwn(doc.levels, candidate) ? candidate : null;
}

function normalizeBuildSteps(rawSteps, maxSteps) {
  if (!Array.isArray(rawSteps) || !rawSteps.length) return [];
  const out = [];
  for (let i = 0; i < Math.min(rawSteps.length, maxSteps); i++) {
    const s = rawSteps[i];
    if (typeof s === "string" && s.trim()) {
      out.push({ title: s.trim().slice(0, 48), task: s.trim(), rawLevel: null });
    } else if (s && typeof s === "object") {
      const task = String(s.task || s.prompt || s.description || s.title || "").trim();
      if (!task) continue;
      const title = String(s.title || task.slice(0, 48)).trim();
      out.push({ title, task, rawLevel: s.level });
    }
  }
  return out;
}

function mergeUsage(acc, u) {
  if (!u) return acc;
  return {
    input: (acc ? acc.input : 0) + (u.input || 0),
    output: (acc ? acc.output : 0) + (u.output || 0),
    thoughts: (acc ? acc.thoughts : 0) + (u.thoughts || 0)
  };
}

// Staged multi-pass build orchestrator (TODO row 85):
// Runs Pass 0 (plan + optional foundation ops). If the model returns `steps: [...]`, automatically executes each
// step in sequence against the detached `simDoc`, preserving `$ref` IDs across passes, retrying a failed pass once
// with its exact validation error message, honoring `signal` cancellation, and preserving completed passes on partial failure.
// Always returns ONE combined, validated proposal ready for single-undo application.
export async function runAssistantBuild(doc, env, {
  prompt,
  previous = null,
  selection = [],
  level = null,
  buildingKind = null,
  callModel,
  onProgress = null,
  signal = null,
  maxOps = 800,
  maxSteps = 8
}) {
  let simDoc = structuredClone(doc);
  let sim = createStore(simDoc, { ...env, doc: simDoc });
  let refs = new Map();
  const allOps = [];
  const allChanges = [];
  const allCounts = {};
  const replies = [];
  const warnings = [];
  let totalUsage = null;
  let anySalvaged = false;
  let anyTruncated = false;
  let stepsCompleted = 0;

  const commitBatch = (rawOps, stepLevel) => {
    const snapDoc = structuredClone(sim.doc);
    const snapRefs = new Map(refs);
    try {
      const remaining = maxOps - allOps.length;
      return applyBatchToSim(sim, env, rawOps, { level: stepLevel, refs, maxOps: remaining });
    } catch (err) {
      // Roll back detached sim & refs cleanly so a retry (or partial return) never sees half-applied ops
      simDoc = snapDoc;
      sim = createStore(simDoc, { ...env, doc: simDoc });
      refs = snapRefs;
      throw err;
    }
  };

  const recordBatch = (res) => {
    allOps.push(...res.ops);
    allChanges.push(...res.changes);
    for (const [k, v] of Object.entries(res.counts)) allCounts[k] = (allCounts[k] || 0) + v;
  };

  // ── Pass 0: initial request (complete single-shot OR foundation + multi-step plan), with 1 validation retry ──
  const ctx0 = buildContext(sim.doc, env, { selection, level, buildingKind });
  const sys0 = buildSystemPrompt(ctx0, { allowSteps: true });
  const basePrompt0 = previous
    ? `Previous exchange:\nUser: ${previous.prompt}\nAssistant (${previous.applied ? "applied" : "not applied"}): ${previous.reply}\n\nFollow-up request:\n${prompt}`
    : prompt;

  let parsed0 = null;
  let reply0 = "Ready to apply the proposed changes.";
  let err0 = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (onProgress) onProgress({ phase: attempt === 0 ? "plan" : "retry", step: 0, total: 1, title: "Planning" });
    const p0 = err0
      ? `${basePrompt0}\n\nPREVIOUS ATTEMPT FAILED WITH ERROR: ${err0}\nFix that exact issue and return valid compact JSON.`
      : basePrompt0;
    const res0 = await callModel({ system: sys0, prompt: p0, stepIndex: 0, totalSteps: 1, title: "Planning", signal });
    totalUsage = mergeUsage(totalUsage, res0.usage);
    if (res0.truncated) anyTruncated = true;
    try {
      const p = repairJson(res0.text, { truncated: !!res0.truncated });
      if (p._salvaged) anySalvaged = true;
      const batch0 = commitBatch(p.ops === undefined ? [] : p.ops, level);
      recordBatch(batch0);
      parsed0 = p;
      if (typeof p.reply === "string" && p.reply.trim()) reply0 = p.reply.trim();
      err0 = null;
      break;
    } catch (err) {
      if ((signal && signal.aborted) || (err && err.name === "AbortError") || attempt === 1) throw err;
      err0 = err && err.message ? err.message : String(err);
    }
  }
  replies.push(reply0);

  const steps = normalizeBuildSteps(parsed0.steps, maxSteps);
  if (!steps.length) {
    return {
      reply: reply0,
      ops: allOps,
      changes: allChanges,
      counts: allCounts,
      salvaged: anySalvaged,
      truncated: anyTruncated,
      usage: totalUsage,
      stepsTotal: 0,
      stepsCompleted: 0,
      warnings,
      cancelled: false
    };
  }

  // ── Passes 1..N: execute each planned floor/wing step with 1 automatic self-healing retry ──
  let cancelled = false;
  for (let s = 0; s < steps.length; s++) {
    if (signal && signal.aborted) { cancelled = true; break; }
    const step = steps[s];
    const stepNum = s + 1;
    // The build's operations are used up: nothing a further step proposes could be kept, so no model is asked (and
    // paid) for one. What was built stands; what was left out is said.
    if (allOps.length >= maxOps) {
      warnings.push(`${stepNum === steps.length ? "Step " + stepNum + " was" : "Steps " + stepNum + "–" + steps.length + " were"} not run: the build reached its limit of ${maxOps} operations. Apply this, then ask for the rest in a follow-up.`);
      break;
    }
    let lastErr = null;
    let succeeded = false;

    for (let attempt = 0; attempt < 2; attempt++) {
      if (signal && signal.aborted) { cancelled = true; break; }
      if (onProgress) {
        onProgress({
          phase: attempt === 0 ? "step" : "retry",
          step: stepNum,
          total: steps.length,
          title: step.title
        });
      }
      const stepLevel = resolveStepLevel(step.rawLevel, sim.doc, refs);
      const stepCtx = buildContext(sim.doc, env, { selection: [], level: stepLevel, buildingKind });
      const stepSys = buildSystemPrompt(stepCtx, { allowSteps: false });
      const ledger = buildRefLedger(sim.doc, refs);
      const stepPromptLines = [
        `ORIGINAL USER REQUEST:\n${prompt}`,
        "",
        `BUILD PROGRESS: Executing step ${stepNum} of ${steps.length}: ${step.title}`,
        `CREATED REFS SO FAR (use these exact "$ref" tags or IDs):\n${JSON.stringify(ledger)}`,
        ...(replies.length ? [`COMPLETED PASSES:\n- ${replies.join("\n- ")}`] : []),
        "",
        `YOUR TASK FOR THIS STEP ONLY:\n${step.task}`,
        ...(stepLevel !== null && sim.doc.levels[stepLevel]
          ? [`TARGET SHEET: Level "${sim.doc.levels[stepLevel].name}" (${stepLevel}, floor ${sim.doc.levels[stepLevel].floor}). Set "level": "${stepLevel}" (or its $ref) on objects and DO NOT set "parent" to a surface object.`]
          : ["TARGET SHEET: Surface (ground floor)."]),
        ...(lastErr ? ["", `PREVIOUS ATTEMPT FAILED WITH ERROR: ${lastErr}\nFix that exact issue and return valid compact JSON for this step only.`] : [])
      ];

      try {
        const res = await callModel({
          system: stepSys,
          prompt: stepPromptLines.join("\n"),
          stepIndex: stepNum,
          totalSteps: steps.length,
          title: step.title,
          signal
        });
        totalUsage = mergeUsage(totalUsage, res.usage);
        if (res.truncated) anyTruncated = true;
        const parsed = repairJson(res.text, { truncated: !!res.truncated });
        if (parsed._salvaged) anySalvaged = true;
        const batch = commitBatch(parsed.ops === undefined ? [] : parsed.ops, stepLevel);
        recordBatch(batch);
        const stepReply = typeof parsed.reply === "string" && parsed.reply.trim() ? parsed.reply.trim() : `Completed ${step.title}.`;
        replies.push(`${step.title}: ${stepReply}`);
        stepsCompleted++;
        succeeded = true;
        break;
      } catch (err) {
        if ((signal && signal.aborted) || (err && err.name === "AbortError")) {
          cancelled = true;
          break;
        }
        lastErr = err && err.message ? err.message : String(err);
      }
    }

    if (cancelled) break;
    if (!succeeded) warnings.push(`Step ${stepNum} (${step.title}) skipped: ${lastErr}`);
  }

  return {
    reply: replies.join("\n"),
    ops: allOps,
    changes: allChanges,
    counts: allCounts,
    salvaged: anySalvaged,
    truncated: anyTruncated,
    usage: totalUsage,
    stepsTotal: steps.length,
    stepsCompleted,
    warnings,
    cancelled
  };
}

// Build a helpful default set-dressing prompt for a selected building & chosen INTERIORS kind.
export function setDressPrompt(doc, env, sel, buildingKind) {
  const kindWord = buildingKind && INTERIORS[buildingKind] ? INTERIORS[buildingKind].word : "building";
  if (!sel) {
    return `Set-dress a ${kindWord.toLowerCase()} interior on this sheet. Explain any assumptions if nothing is selected.`;
  }
  const title = sel.meta.name ? `“${sel.meta.name}” (${sel.id})` : `${TYPES[sel.type].title(sel, env)} ${sel.id}`;
  return `Set-dress the selected ${title} as a ${kindWord}. Convert it into a walled room floor if needed, snap an entrance door and well-placed windows along its exterior walls, and thoughtfully furnish the interior (aligned to its walls, clear of doorways, with realistic spacing and focal points).`;
}
