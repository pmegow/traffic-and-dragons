// core/tnd-import.js — EXTRACT A MAP FROM A TRAFFIC & DRAGONS CAMPAIGN OR BLUEPRINT (TODO row 32).
// Pure, zero-DOM, deterministic: reads a TnD campaign save (.tnd/.json with worldState.atlas.module or memory.map),
// a TnD blueprint (.blueprint with or without moduleMap), or a standalone moduleMap JSON, and builds a validated
// Format 16 tnd-maps2 campaign document with bearing-aware geography, settlements, terrain biomes, roads, landmarks,
// NPC/Party markers, visited states, and stacked subterranean cave levels with clickable cross-sheet portals.
import { APP, META_LIMITS, createDoc, validateDoc } from "./doc.js";
import { createStore } from "./ops.js";
import { FILLS, LINES, PLACES, MARKERS, ICON_PINS } from "./tables.js";
import { TYPES, inDoc } from "./types.js";
import { placeArea } from "./places.js";
import { nameLabel } from "./names.js";
import { LEVEL_LIMITS } from "./levels.js";
import { LINK_LIMITS } from "./links.js";
import { LOG_LIMITS } from "./log.js";
import { MapError, must } from "./errors.js";

// ── lookup tables (one entry per variant) ────────────────────────────────────

const COMPASS_VEC = {
  N:  [0, -1],
  NE: [Math.SQRT1_2, -Math.SQRT1_2],
  E:  [1, 0],
  SE: [Math.SQRT1_2, Math.SQRT1_2],
  S:  [0, 1],
  SW: [-Math.SQRT1_2, Math.SQRT1_2],
  W:  [-1, 0],
  NW: [-Math.SQRT1_2, -Math.SQRT1_2]
};
const COMPASS_ORDER = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const OPP_DIR = { N: "S", NE: "SW", E: "W", SE: "NW", S: "N", SW: "NE", W: "E", NW: "SE" };
const FREE_DIRS = ["NE", "SW", "NW", "SE", "N", "S", "E", "W"];

// TnD ground / inferred biome → tnd-maps2 FILLS key + default area radius (metres)
const GROUND_TO_FILL = {
  forest:   { fill: "forest",   radius: 320 },
  marsh:    { fill: "swamp",    radius: 320 },
  mountain: { fill: "mountain", radius: 440 },
  hills:    { fill: "hills",    radius: 360 },
  heath:    { fill: "clearing", radius: 220, border: { style: "dashed", width: 3 } },
  scrub:    { fill: "scrub",    radius: 250 },
  desert:   { fill: "desert",   radius: 340 },
  tundra:   { fill: "tundra",   radius: 340 },
  water:    { fill: "water",    radius: 280 },
  crater:   { fill: "crater",   radius: 260 }
};

// TnD settlement size → core/places.js PLACES key
const SIZE_TO_PLACE = {
  hamlet: "settlement", camp: "settlement", outpost: "settlement", settlement: "settlement",
  village: "village",
  town: "town",
  city: "city", capital: "city", metropolis: "city"
};

// TnD ModuleMap.MARKS (all 27) → verified icons/icons.json ids
const MARK_TO_ICON = {
  plain: "place.site",
  tree: "feature.greatTree",
  hut: "feature.hut",
  stones: "feature.stones",
  ruin: "feature.ruin",
  spring: "feature.spring",
  camp: "feature.camp",
  den: "feature.den",
  snag: "feature.snag",
  bones: "feature.bones",
  oasis: "terrain.palm",
  cairn: "feature.cairn",
  well: "feature.well",
  arch: "feature.arch",
  tarn: "feature.spring",
  shieling: "feature.hut",
  shrine: "feature.shrine",
  fall: "feature.fall",
  barrow: "feature.barrow",
  stone: "feature.stone",
  fold: "feature.fold",
  fort: "feature.fort",
  copse: "terrain.tree",
  pond: "feature.spring",
  milestone: "feature.milestone",
  gallows: "feature.gallows",
  barn: "feature.barn"
};

// Keyword → icon fallback for landmarks & things without an explicit `mark`
const THING_ICON_RULES = [
  [/\b(stair|stairs|steps|stairway)\b/i, "dungeon.stairs"],
  [/\b(culvert|drain|grate|sewer)\b/i, "dungeon.grate"],
  [/\b(shaft|pit|chasm|well)\b/i, "dungeon.shaft"],
  [/\b(cave|cavern|mine|tunnel|grotto|mouth|entrance)\b/i, "dungeon.cave"],
  [/\b(arch|waystone|gate|gateway|portal)\b/i, "feature.arch"],
  [/\b(stones|standing stone|monolith|obelisk|pact)\b/i, "feature.stones"],
  [/\b(cairn|mound|barrow|grave|tomb)\b/i, "feature.cairn"],
  [/\b(tree|bough|willow|oak|grove|elder)\b/i, "feature.greatTree"],
  [/\b(keep|castle|fort|citadel|bastion|watchtower|tower)\b/i, "feature.fort"],
  [/\b(temple|shrine|altar|chapel|sanctuary|idol|ward|anchor)\b/i, "feature.shrine"],
  [/\b(ruin|ruins|collapsed|rubble|broken)\b/i, "feature.ruin"],
  [/\b(spring|pool|pond|fountain|tarn|water)\b/i, "feature.spring"],
  [/\b(camp|tent|bivouac|campfire)\b/i, "feature.camp"],
  [/\b(village|villages|hut|house|cottage|hall|court|inn|tavern|shieling)\b/i, "feature.hut"],
  [/\b(prison|cell|cells|cage|bars)\b/i, "furniture.cell"],
  [/\b(workshop|forge|smithy|anvil)\b/i, "furniture.anvil"],
  [/\b(cart|carts|crate|crates|barrel|wagon|ore|goods)\b/i, "furniture.crate"],
  [/\b(bridge|causeway|walk|walks|pier|dock|boat)\b/i, "feature.milestone"],
  [/\b(well)\b/i, "feature.well"],
  [/\b(bones|skull|skeleton)\b/i, "feature.bones"]
];

const WAY_STYLE_RULES = [
  [/\b(river|canal|waterway|channel)\b/i, "river"],
  [/\b(stream|brook|creek)\b/i, "stream"],
  [/\b(cobble|paved|king'?s road|high road|avenue)\b/i, "cobblestone"],
  [/\b(track|trail|path|ruts|narrow|mine track|footpath|pathways?)\b/i, "track"],
  [/\b(road|causeway|way|highway|lane|bridge)\b/i, "road"]
];

const GROUND_PATTERNS = [
  ["marsh",    /\b(marsh|swamp|fen|bog|mire|wetland|reeds?|stillwater)\b/i],
  ["forest",   /\b(forest|wood|woods|woodland|grove|boughs?|timber|jungle|glade|ironwood|trees?)\b/i],
  ["mountain", /\b(mountain|mountains|peak|crag|crags|summit|alp|volcano|pass|cliff|cliffs|ridge)\b/i],
  ["hills",    /\b(hill|hills|highland|tor|knoll|downs|barrow)\b/i],
  ["desert",   /\b(desert|dune|dunes|badland|badlands|wastes?|sand|oasis|mesa)\b/i],
  ["tundra",   /\b(tundra|glacier|ice|snow|frost|frozen)\b/i],
  ["water",    /\b(sea|ocean|lake|bay|island|isle|coast|shore|harbor|harbour)\b/i],
  ["heath",    /\b(clearing|meadow|plain|plains|heath|moor|grass|field|crossroads|vale|valley|border)\b/i]
];

const UNDERGROUND_RE = /\b(cave|cavern|mine|mines|crypt|catacomb|catacombs|dungeon|tomb|grotto|lair|sewer|sewers|undercroft|down below|delve|warren|cellar|basement|vault|pit|chasm|depths|underdark|iron cells|subterranean|underground)\b/i;
const WORKED_CHAMBER_RE = /\b(cell|cells|prison|workshop|hall|chamber|room|rooms|vault|forge|smithy|shrine|temple|tomb|crypt|treasury|library|study|office|barracks|armory|kitchen|taproom|cellar|haulage|gallery|sanctum|store)\b/i;
const BUILDING_RE = /\b(keep|castle|tower|fort|fortress|citadel|inn|tavern|temple|shrine|abbey|monastery|manor|house|hall|palace|prison|jail|workshop|smithy|mill|chapel|cathedral|guild|registry|mortuary|sanctuary|lighthouse|terrace|anchor|dragon)\b/i;
const SETTLEMENT_RE = /\b(city|town|village|hamlet|settlement|port|camp|outpost|wards|hollow|rest|haven|burgh|borough|crossing|seat of|public court|capital|market|households|living halls)\b/i;
const BIG_BUILDING_RE = /\b(keep|castle|citadel|fortress|palace|cathedral|abbey|mortuary|temple|sanctuary|registry)\b/i;
const STOP_WORDS = new Set([
  "the", "and", "for", "from", "with", "into", "that", "this", "near", "over", "under", "old", "new",
  "great", "little", "upper", "lower", "north", "south", "east", "west", "road", "path", "way", "place",
  "hall", "house", "room", "rooms", "court", "king", "queen", "prince", "princess", "lord", "lady"
]);

const WORLD_STEP = 1400;   // metres between connected world locations
const WORLD_LABEL_SCALE = 6.2;
const CHILD_LABEL_SCALE = 3.2;
const THING_LABEL_SCALE = 2.4;
const SUB_LABEL_SCALE = 0.11;
const SUB_PROP_LABEL_SCALE = 0.075;

// ── small utilities ──────────────────────────────────────────────────────────

const isBag = v => v !== null && typeof v === "object" && !Array.isArray(v);
const cm = v => Math.round(v * 100) / 100;
const norm = s => String(s == null ? "" : s).replace(/\s+/g, " ").trim();
const fold = s => norm(s).toLowerCase().replace(/^the\s+/, "");
const clampStr = (s, max) => {
  const t = norm(s);
  return t.length <= max ? t : t.slice(0, max - 1).trimEnd() + "…";
};
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1;
}

function makeRng(seed) {
  let s = (typeof seed === "number" ? seed : hashSeed(String(seed))) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildMeta({ name, notes, publicNotes, tags, fields, gm } = {}) {
  const meta = {};
  if (typeof name === "string" && norm(name)) meta.name = norm(name);
  if (typeof notes === "string" && norm(notes)) meta.notes = norm(notes);
  if (typeof publicNotes === "string" && norm(publicNotes)) meta.publicNotes = norm(publicNotes);
  if (gm === true) meta.gm = true;
  if (Array.isArray(tags)) {
    const clean = [];
    const seen = new Set();
    for (const raw of tags) {
      const t = norm(String(raw).replace(/,/g, "")).slice(0, META_LIMITS.tag).trim();
      if (t && !seen.has(t)) { seen.add(t); clean.push(t); }
      if (clean.length >= META_LIMITS.tags) break;
    }
    if (clean.length) meta.tags = clean;
  }
  if (isBag(fields)) {
    const clean = {};
    let n = 0;
    for (const [rk, rv] of Object.entries(fields)) {
      const k = norm(rk).slice(0, META_LIMITS.key).trim();
      const v = clampStr(rv, META_LIMITS.value);
      if (k && v) { clean[k] = v; n++; }
      if (n >= META_LIMITS.fields) break;
    }
    if (n) meta.fields = clean;
  }
  return meta;
}

function isModuleMap(o) {
  return isBag(o) && Array.isArray(o.places) && Array.isArray(o.ways) && Array.isArray(o.things);
}

function parseInput(input) {
  if (typeof input === "string") {
    try { return JSON.parse(input); }
    catch (e) { throw new MapError("This file is not valid JSON: " + e.message); }
  }
  return input;
}

// ── source detection ─────────────────────────────────────────────────────────

export function detectTndSource(input) {
  let obj = input;
  if (typeof obj === "string") {
    try { obj = JSON.parse(obj); } catch { return null; }
  }
  if (!isBag(obj) || obj.app === APP) return null;

  // 1. Live TnD campaign save carrying an approved moduleMap
  if (isBag(obj.worldState) && isBag(obj.worldState.atlas) && isBag(obj.worldState.atlas.module) && isModuleMap(obj.worldState.atlas.module.map)) {
    const mod = obj.worldState.atlas.module;
    const title = norm(obj.worldState.campName || mod.name || mod.title) || "Imported TnD Campaign";
    return { kind: "save-module", title, subtitle: "TnD campaign save (with module map)" };
  }
  // 2. Live TnD campaign save carrying memory.map location graph (or worldState.world)
  if ((isBag(obj.memory) && isBag(obj.memory.map) && isBag(obj.memory.map.nodes)) || (isBag(obj.worldState) && isBag(obj.worldState.world))) {
    const title = norm((obj.worldState && (obj.worldState.campName || (obj.worldState.world && obj.worldState.world.region))) || obj.name) || "Imported TnD Campaign";
    return { kind: "save-graph", title, subtitle: "TnD campaign save (location graph)" };
  }
  // 3. Blueprint carrying a moduleMap
  if (isModuleMap(obj.moduleMap) && (Array.isArray(obj.locations) || typeof obj.name === "string")) {
    return { kind: "blueprint-module", title: norm(obj.name || obj.startingRegion) || "Imported TnD Blueprint", subtitle: "TnD blueprint (with module map)" };
  }
  // 4. Blueprint with prose locations (no moduleMap)
  if (Array.isArray(obj.locations) && (typeof obj.name === "string" || typeof obj.premise === "string" || typeof obj.startingLocation === "string" || obj.format === "tnd-blueprint")) {
    return { kind: "blueprint-prose", title: norm(obj.name || obj.startingRegion) || "Imported TnD Blueprint", subtitle: "TnD blueprint (prose locations)" };
  }
  // 5. Bare moduleMap JSON
  if (isModuleMap(obj)) {
    return { kind: "module-map", title: norm(obj.seed || "TnD Module Map"), subtitle: "TnD module map" };
  }
  return null;
}

// ── prose & heuristic classifiers ────────────────────────────────────────────

function firstSentence(text) {
  const s = norm(text);
  const m = /^[^.!?]+[.!?]?/.exec(s);
  return m ? m[0] : s;
}

function inferGround(name, desc = "") {
  const head = norm(name) + " " + firstSentence(desc);
  for (const [g, re] of GROUND_PATTERNS) if (re.test(head)) return g;
  const body = norm(desc);
  for (const [g, re] of GROUND_PATTERNS) if (re.test(body)) return g;
  return null;
}

function inferPlaceKind(name, desc = "", node = null) {
  const n = norm(name), first = firstSentence(desc), all = n + " " + first;
  if (node && typeof node.size === "string" && SIZE_TO_PLACE[node.size.toLowerCase()]) return "settlement";
  if (node && (node.shop || node.hall || node.keeper)) return "building";
  if (node && typeof node.kind === "string") {
    const k = node.kind.toLowerCase();
    if (["country", "settlement", "cave", "building"].includes(k)) return k;
    if (/town|village|city|hamlet/.test(k)) return "settlement";
    if (/cave|dungeon|mine|crypt/.test(k)) return "cave";
    if (/building|inn|tavern|keep|shop|temple/.test(k)) return "building";
  }
  const COUNTRY_NAME_RE = /\b(wood|woods|forest|marsh|swamp|fen|bog|ridge|mountain|mountains|hills?|clearing|road|track|trail|river|lake|grove|glade|plains?|desert|tundra|bower|arch|crossroads)\b/i;
  const OUTDOOR_WAY_NAME_RE = /\b(road|track|trail|path|causeway|bridge|highway|lane)\b/i;
  if (UNDERGROUND_RE.test(n) && !OUTDOOR_WAY_NAME_RE.test(n)) return "cave";
  if (BUILDING_RE.test(n)) return "building";
  if (SETTLEMENT_RE.test(n) && !COUNTRY_NAME_RE.test(n)) return "settlement";
  if (UNDERGROUND_RE.test(first) && !OUTDOOR_WAY_NAME_RE.test(n) && !COUNTRY_NAME_RE.test(n)) return "cave";
  if (BUILDING_RE.test(first) && !COUNTRY_NAME_RE.test(n)) return "building";
  if (SETTLEMENT_RE.test(all) && !COUNTRY_NAME_RE.test(n) && !/\b(mine|cells|workshop)\b/i.test(n)) return "settlement";
  return "country";
}

function inferSettlementSize(name, desc = "", node = null) {
  if (node && typeof node.size === "string" && SIZE_TO_PLACE[node.size.toLowerCase()]) return node.size.toLowerCase();
  const s = norm(name + " " + desc);
  if (/\b(capital|metropolis|city|port city|great city)\b/i.test(s)) return "city";
  if (/\b(town|seat of|court|wards|burgh)\b/i.test(s)) return "town";
  if (/\b(hamlet|camp|outpost|settlement)\b/i.test(s)) return "hamlet";
  return "village";
}

function inferWayStyle(text) {
  const s = norm(text);
  for (const [re, style] of WAY_STYLE_RULES) if (re.test(s)) return style;
  return "road";
}

function pickIcon(mark, name, env) {
  let id = mark && MARK_TO_ICON[mark] ? MARK_TO_ICON[mark] : null;
  if (!id) {
    const s = norm(name);
    for (const [re, candidate] of THING_ICON_RULES) {
      if (re.test(s)) { id = candidate; break; }
    }
  }
  if (!id) id = "place.site";
  try { env.icons.get(id); return id; } catch { return "place.site"; }
}

function extractCompass(text) {
  const s = norm(text);
  if (/\bnorth[-\s]?east(?:ern|ward)?\b/i.test(s)) return "NE";
  if (/\bnorth[-\s]?west(?:ern|ward)?\b/i.test(s)) return "NW";
  if (/\bsouth[-\s]?east(?:ern|ward)?\b/i.test(s)) return "SE";
  if (/\bsouth[-\s]?west(?:ern|ward)?\b/i.test(s)) return "SW";
  if (/\bnorth(?:ern|ward|erly)?\b/i.test(s)) return "N";
  if (/\bsouth(?:ern|ward|erly)?\b/i.test(s)) return "S";
  if (/\beast(?:ern|ward|erly)?\b/i.test(s)) return "E";
  if (/\bwest(?:ern|ward|erly)?\b/i.test(s)) return "W";
  return null;
}

function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

// Build match tokens for each place so prose cross-references find "clearing" -> "The Boundary Clearing"
function buildPlaceMatchers(places) {
  const wordCounts = new Map();
  const entries = places.map(p => {
    const clean = fold(p.name);
    const words = clean.split(/[^a-z0-9']+/).filter(w => w.length >= 4 && !STOP_WORDS.has(w));
    for (const w of new Set(words)) wordCounts.set(w, (wordCounts.get(w) || 0) + 1);
    return { p, clean, words };
  });
  return entries.map(({ p, clean, words }) => {
    const phrases = [clean];
    // Add distinctive single-word stems that uniquely belong to this place
    const uniqueWords = words.filter(w => wordCounts.get(w) === 1);
    for (const w of uniqueWords) phrases.push(w);
    // Also add 2-word suffix/prefix phrases if multi-word
    if (words.length >= 2) phrases.push(words.slice(-2).join(" "));
    const dedup = [...new Set(phrases)].filter(x => x.length >= 4).sort((a, b) => b.length - a.length);
    return {
      place: p,
      fullRe: new RegExp("\\b" + escapeRe(clean) + "\\b", "i"),
      anyRe: dedup.length ? new RegExp("\\b(?:" + dedup.map(escapeRe).join("|") + ")\\b", "i") : null
    };
  });
}

function detectProseContainment(places, startId) {
  const matchers = buildPlaceMatchers(places);
  const byId = new Map(places.map(p => [p.id, p]));
  const wouldCycle = (childId, parentId) => {
    let cur = parentId, hops = 0;
    while (cur && hops <= places.length) {
      if (cur === childId) return true;
      cur = byId.get(cur)?.inside || null;
      hops++;
    }
    return false;
  };
  for (const p of places) {
    if (p.inside || p.id === startId) continue;
    const lead = norm(p.description).split(/(?<=[.!?])\s+/).slice(0, 2).join(" ");
    if (!lead) continue;
    for (const m of matchers) {
      if (m.place.id === p.id) continue;
      const re = new RegExp("\\b(?:within|inside|in|beneath|under|deep in|deep within)\\s+(?:the\\s+)?" + escapeRe(fold(m.place.name)) + "\\b", "i");
      if (re.test(lead) && !wouldCycle(p.id, m.place.id)) {
        p.inside = m.place.id;
        break;
      }
    }
  }
}

function detectProseWays(places, existingWays = []) {
  const matchers = buildPlaceMatchers(places);
  const byId = new Map(places.map(p => [p.id, p]));
  const wayMap = new Map();
  const keyOf = (a, b) => a < b ? a + "|" + b : b + "|" + a;
  for (const w of existingWays) wayMap.set(keyOf(w.from, w.to), w);

  function recordWay(fromId, toId, bearing, quote) {
    if (!fromId || !toId || fromId === toId) return;
    // Don't create redundant world-level way if one directly contains the other unless helpful
    const k = keyOf(fromId, toId);
    const prev = wayMap.get(k);
    if (prev) {
      if (!prev.bearing && bearing) {
        prev.bearing = prev.from === fromId ? bearing : OPP_DIR[bearing];
        if (!prev.quote && quote) prev.quote = quote;
      }
      return;
    }
    const w = { id: "pw" + (wayMap.size + 1), from: fromId, to: toId, bearing: bearing || null, quote: clampStr(quote || "", 160), styleHint: inferWayStyle(quote || "") };
    wayMap.set(k, w);
  }

  const spatialPrepRe = /\b(?:beside|near|beyond|above|below|under|beneath|leads?\s+to|leading\s+to|from|toward|towards|into|between|to\s+the)\b/i;
  for (const p of places) {
    const desc = norm(p.description);
    if (!desc) continue;
    const clauses = desc.split(/[.;]+|\s*,\s*/).map(norm).filter(Boolean);
    for (const clause of clauses) {
      const dir = extractCompass(clause);
      const hasPrep = spatialPrepRe.test(clause);
      for (const m of matchers) {
        if (m.place.id === p.id) continue;
        const matched = m.fullRe.test(clause) || ((dir || hasPrep) && m.anyRe && m.anyRe.test(clause));
        if (!matched) continue;
        const other = m.place;
        // Skip linking siblings inside a cave via prose unless explicit
        if (p.inside && other.inside && p.inside === other.inside) continue;
        // Determine direction polarity:
        // "reached westward from <other>" or "east of <other>" or "south of <other>" => other -> p is `dir`
        const fromOtherRe = /\b(?:north|south|east|west|north-?east|north-?west|south-?east|south-?west)(?:ern|ward|erly)?\s+(?:of|from)\b/i;
        if (dir) {
          if (fromOtherRe.test(clause)) recordWay(other.id, p.id, dir, clause);
          else recordWay(p.id, other.id, dir, clause);
        } else if (m.fullRe.test(clause) || hasPrep) {
          // Undirected spatial mention of another place
          if (p.inside !== other.id && other.inside !== p.id) {
            recordWay(p.id, other.id, null, clause);
          }
        }
      }
    }
  }
  return [...wayMap.values()];
}

function matchNpcPlace(npc, places, startId) {
  const text = norm([npc.location, npc.notes, npc.agenda].filter(Boolean).join(" "));
  // Prefer deeper / more specific place names (longer names first, sub-places before parents)
  const ordered = [...places].sort((a, b) => (b.inside ? 1 : 0) - (a.inside ? 1 : 0) || b.name.length - a.name.length);
  if (text) {
    for (const p of ordered) {
      const re = new RegExp("\\b" + escapeRe(fold(p.name)) + "\\b", "i");
      if (re.test(text)) return p.id;
    }
  }
  // Check if any place's own name or description names this NPC: full name first, then title-stripped short name (descriptions before place titles so "Princess Willow" matches "Auden and Willow" in Iron Cells rather than "Willow Mother's Bower")
  const fullName = fold(npc.name);
  if (fullName.length >= 4) {
    const fullRe = new RegExp("\\b" + escapeRe(fullName) + "\\b", "i");
    for (const p of ordered) if (fullRe.test(p.name) || fullRe.test(p.description || "")) return p.id;
  }
  const shortName = fullName.replace(/^(?:prince|princess|king|queen|lord|lady|captain|elder|master|sister|brother|father|mother|old|young)\s+/i, "").trim();
  if (shortName && shortName !== fullName && shortName.length >= 4 && !STOP_WORDS.has(shortName)) {
    const shortRe = new RegExp("\\b" + escapeRe(shortName) + "\\b", "i");
    for (const p of ordered) if (shortRe.test(p.description || "")) return p.id;
    for (const p of ordered) if (shortRe.test(p.name)) return p.id;
  }
  return startId;
}

// ── source normalizers ───────────────────────────────────────────────────────

function resolveAlias(key, aliases) {
  if (!isBag(aliases)) return key;
  let cur = key, hops = 0;
  while (typeof aliases[cur] === "string" && hops < 20) { cur = aliases[cur]; hops++; }
  return cur;
}

function splitPathKey(rawKey) {
  const idx = rawKey.indexOf("|");
  if (idx < 0) return { world: norm(rawKey), leaf: norm(rawKey), isSub: false };
  const world = norm(rawKey.slice(0, idx));
  const tail = norm(rawKey.slice(idx + 1));
  const segs = tail.split(/\s+[—–-]\s+/).map(norm).filter(Boolean);
  return { world, leaf: segs.at(-1) || tail, isSub: true };
}

function normalizeModuleMap(mm, bp, sourceKind, spots) {
  const locByName = new Map();
  if (bp && Array.isArray(bp.locations)) {
    for (const l of bp.locations) if (l && typeof l.name === "string") locByName.set(fold(l.name), l);
  }
  const places = [];
  const byId = new Map();
  for (const p of mm.places || []) {
    if (!isBag(p) || typeof p.id !== "string" || typeof p.name !== "string" || !norm(p.name)) continue;
    const loc = locByName.get(fold(p.name));
    const desc = norm(loc && loc.description ? loc.description : "");
    const quote = norm(p.src && p.src.quote ? p.src.quote : "");
    const ground = p.ground || inferGround(p.name, desc || quote);
    const kind = ["country", "settlement", "cave", "building"].includes(p.kind) ? p.kind : inferPlaceKind(p.name, desc || quote);
    const row = {
      id: p.id,
      name: norm(p.name),
      inside: typeof p.inside === "string" ? p.inside : null,
      kind,
      ground,
      form: typeof p.form === "string" ? p.form : null,
      size: kind === "settlement" ? inferSettlementSize(p.name, desc || quote) : null,
      description: desc,
      quote,
      visited: false,
      fields: {},
      tags: ["tnd-import", kind]
    };
    if (ground) row.fields.Ground = ground;
    if (p.form) row.fields.Form = p.form;
    places.push(row);
    byId.set(row.id, row);
  }
  // Drop broken `inside` pointers cleanly
  for (const p of places) if (p.inside && !byId.has(p.inside)) p.inside = null;

  const ways = [];
  for (const w of mm.ways || []) {
    if (!isBag(w) || !byId.has(w.from) || !byId.has(w.to) || w.from === w.to) continue;
    const quote = norm(w.src && w.src.quote ? w.src.quote : "");
    ways.push({
      id: w.id || "w" + (ways.length + 1),
      from: w.from,
      to: w.to,
      bearing: COMPASS_VEC[w.bearing] ? w.bearing : null,
      quote,
      styleHint: inferWayStyle(quote + " " + byId.get(w.from).name + " " + byId.get(w.to).name)
    });
  }

  const things = [];
  for (const t of mm.things || []) {
    if (!isBag(t) || !byId.has(t.place) || typeof t.name !== "string" || !norm(t.name)) continue;
    things.push({
      id: t.id || "t" + (things.length + 1),
      placeId: t.place,
      name: norm(t.name),
      bearing: COMPASS_VEC[t.bearing] ? t.bearing : null,
      near: typeof t.near === "string" ? t.near : null,
      entrance: t.entrance === true,
      leads: typeof t.leads === "string" && byId.has(t.leads) ? t.leads : null,
      joins: Array.isArray(t.joins) ? t.joins.filter(x => typeof x === "string") : [],
      mark: typeof t.mark === "string" ? t.mark : null,
      known: typeof t.known === "string" ? t.known : null,
      quote: norm(t.src && t.src.quote ? t.src.quote : ""),
      reported: false,
      fields: {}
    });
  }

  // Starting place (walked out to outermost world ancestor)
  const startName = bp && typeof bp.startingLocation === "string" ? fold(bp.startingLocation) : "";
  let start = places.find(p => fold(p.name) === startName) || places.find(p => !p.inside) || places[0];
  let hops = 0;
  while (start && start.inside && byId.has(start.inside) && hops++ < places.length) start = byId.get(start.inside);

  // Blueprint NPCs matched to places
  const npcs = [];
  if (bp && Array.isArray(bp.npcs)) {
    for (const n of bp.npcs) {
      if (!isBag(n) || !norm(n.name)) continue;
      npcs.push({
        name: norm(n.name),
        placeId: matchNpcPlace(n, places, start ? start.id : null),
        role: norm(n.role || ""),
        attitude: norm(n.attitude || ""),
        agenda: norm(n.agenda || ""),
        notes: norm(n.notes || ""),
        dead: n.dead === true || n.status === "dead"
      });
    }
  }

  return {
    sourceKind,
    title: norm((bp && bp.name) || (bp && bp.startingRegion) || mm.seed || "TnD Map"),
    regionName: norm((bp && bp.startingRegion) || ""),
    seed: norm(mm.seed || (bp && bp.name) || "tnd-import"),
    turn: null,
    region: isBag(mm.region) ? mm.region : {},
    startId: start ? start.id : null,
    spots: isBag(spots) ? spots : null,
    places,
    ways,
    things,
    npcs,
    party: null,
    notes: []
  };
}

function overlaySaveState(model, raw) {
  const ws = isBag(raw.worldState) ? raw.worldState : {};
  const mem = isBag(raw.memory) ? raw.memory : {};
  const map = isBag(mem.map) ? mem.map : {};
  const aliases = isBag(map.aliases) ? map.aliases : null;
  if (typeof ws.turn === "number") model.turn = ws.turn;
  if (norm(ws.campName)) model.title = norm(ws.campName);

  const byFold = new Map(model.places.map(p => [fold(p.name), p]));
  const byId = new Map(model.places.map(p => [p.id, p]));
  let nextExtra = 1;

  // Overlay visits, descriptions, and any newly discovered nodes from memory.map.nodes
  if (isBag(map.nodes)) {
    const entries = Object.entries(map.nodes);
    // World nodes first, then sub-locations
    entries.sort((a, b) => (a[1] && a[1].parent ? 1 : 0) - (b[1] && b[1].parent ? 1 : 0));
    for (const [rawKey, nd] of entries) {
      if (!isBag(nd)) continue;
      const key = resolveAlias(rawKey, aliases);
      const { world, leaf, isSub } = splitPathKey(key);
      const name = isSub ? leaf : world;
      if (!name) continue;
      let existing = byFold.get(fold(name));
      if (existing) {
        if ((nd.visits || 0) > 0) existing.visited = true;
        if (!existing.description && typeof nd.description === "string") existing.description = norm(nd.description);
        if (nd.keeper) existing.fields.Keeper = norm(nd.keeper);
        if (nd.hours) existing.fields.Hours = norm(nd.hours);
      } else {
        const parentName = nd.parent ? splitPathKey(resolveAlias(nd.parent, aliases)).leaf : (isSub ? world : null);
        const parentPlace = parentName ? byFold.get(fold(parentName)) : null;
        const kind = inferPlaceKind(name, nd.description || "", nd);
        const ground = inferGround(name, nd.description || "");
        const p = {
          id: "ex" + (nextExtra++),
          name,
          inside: parentPlace ? parentPlace.id : null,
          kind,
          ground,
          form: null,
          size: kind === "settlement" ? inferSettlementSize(name, nd.description || "", nd) : null,
          description: norm(nd.description || ""),
          quote: "",
          visited: (nd.visits || 0) > 0,
          fields: {},
          tags: ["tnd-import", kind]
        };
        if (nd.keeper) p.fields.Keeper = norm(nd.keeper);
        if (nd.hours) p.fields.Hours = norm(nd.hours);
        if (nd.owner) p.fields.Owner = norm(nd.owner);
        if (nd.shop) p.tags.push("shop");
        model.places.push(p);
        byFold.set(fold(name), p);
        byId.set(p.id, p);
      }
    }
  }

  // Overlay edges from memory.map.edges
  if (Array.isArray(map.edges)) {
    const wayKeys = new Set(model.ways.map(w => w.from < w.to ? w.from + "|" + w.to : w.to + "|" + w.from));
    for (const e of map.edges) {
      if (!isBag(e) || !e.from || !e.to) continue;
      const a = byFold.get(fold(splitPathKey(resolveAlias(e.from, aliases)).leaf));
      const b = byFold.get(fold(splitPathKey(resolveAlias(e.to, aliases)).leaf));
      if (!a || !b || a.id === b.id) continue;
      const k = a.id < b.id ? a.id + "|" + b.id : b.id + "|" + a.id;
      if (!wayKeys.has(k)) {
        wayKeys.add(k);
        model.ways.push({ id: "me" + (model.ways.length + 1), from: a.id, to: b.id, bearing: null, quote: "", styleHint: "road" });
      }
    }
  }

  // Overlay MapKnowledge geographic disclosures (memory.map.geography.features)
  if (isBag(map.geography) && isBag(map.geography.features)) {
    const existingThings = new Set(model.things.map(t => t.placeId + "|" + fold(t.name)));
    for (const f of Object.values(map.geography.features)) {
      if (!isBag(f) || !norm(f.label) || !norm(f.container)) continue;
      const { leaf, world } = splitPathKey(resolveAlias(f.container, aliases));
      const place = byFold.get(fold(leaf)) || byFold.get(fold(world));
      if (!place) continue;
      const tk = place.id + "|" + fold(f.label);
      if (existingThings.has(tk)) continue;
      existingThings.add(tk);
      model.things.push({
        id: "gk_" + (f.id || (model.things.length + 1)),
        placeId: place.id,
        name: norm(f.label),
        bearing: COMPASS_VEC[f.bearing] ? f.bearing : null,
        near: null,
        entrance: false,
        leads: null,
        joins: [],
        mark: null,
        known: f.mode === "observed" ? "arrival" : null,
        quote: f.mode === "reported" ? "Reported (not yet visited in person)." : "",
        reported: f.mode === "reported",
        fields: f.mode ? { Knowledge: f.mode } : {}
      });
    }
  }

  // Live Party position from worldState.world
  if (isBag(ws.world) && norm(ws.world.location)) {
    const locKey = resolveAlias(ws.world.location, aliases);
    const locPlace = byFold.get(fold(splitPathKey(locKey).leaf));
    let subPlace = null;
    if (norm(ws.world.sublocation)) {
      const subLeaf = splitPathKey(resolveAlias(ws.world.sublocation, aliases)).leaf;
      subPlace = byFold.get(fold(subLeaf));
    }
    const target = subPlace || locPlace || byId.get(model.startId);
    if (target) {
      model.party = {
        name: norm((ws.character && ws.character.name) || "The Party"),
        placeId: target.id
      };
    }
  }

  // Live NPCs from worldState.npcs, memory.npcs, and node.npcs
  const npcByFold = new Map(model.npcs.map(n => [fold(n.name), n]));
  const nodePlaceForNpc = new Map();
  if (isBag(map.nodes)) {
    for (const [rk, nd] of Object.entries(map.nodes)) {
      if (!isBag(nd)) continue;
      const p = byFold.get(fold(splitPathKey(resolveAlias(rk, aliases)).leaf));
      if (!p) continue;
      for (const nm of (Array.isArray(nd.npcs) ? nd.npcs : [])) if (norm(nm)) nodePlaceForNpc.set(fold(nm), p.id);
      if (norm(nd.keeper)) nodePlaceForNpc.set(fold(nd.keeper), p.id);
      if (norm(nd.owner)) nodePlaceForNpc.set(fold(nd.owner), p.id);
    }
  }
  const addOrMergeNpc = n => {
    if (!isBag(n) || !norm(n.name)) return;
    const key = fold(n.name);
    const placeId = nodePlaceForNpc.get(key) || matchNpcPlace(n, model.places, model.startId);
    const prev = npcByFold.get(key);
    if (prev) {
      if (placeId) prev.placeId = placeId;
      if (n.dead === true || n.status === "dead") prev.dead = true;
      if (n.attitude && !prev.attitude) prev.attitude = norm(n.attitude);
      return;
    }
    const row = {
      name: norm(n.name),
      placeId,
      role: norm(n.role || ""),
      attitude: norm(n.attitude || ""),
      agenda: norm(n.agenda || ""),
      notes: norm(n.notes || ""),
      dead: n.dead === true || n.status === "dead"
    };
    model.npcs.push(row);
    npcByFold.set(key, row);
  };
  if (Array.isArray(ws.npcs)) ws.npcs.forEach(addOrMergeNpc);
  if (isBag(mem.npcs)) {
    for (const [nm, info] of Object.entries(mem.npcs)) {
      if (!isBag(info)) continue;
      const evNotes = Array.isArray(info.events) ? info.events.slice(-3).map(e => e && e.note).filter(Boolean).join(" ") : "";
      addOrMergeNpc({ name: nm, attitude: info.attitude, notes: evNotes, dead: info.dead === true });
    }
  }
}

function normalizeSaveGraph(raw) {
  const ws = isBag(raw.worldState) ? raw.worldState : {};
  const mem = isBag(raw.memory) ? raw.memory : {};
  const map = isBag(mem.map) ? mem.map : {};
  const title = norm(ws.campName || (ws.world && ws.world.region) || "TnD Campaign");
  const model = {
    sourceKind: "save-graph",
    title,
    regionName: norm((ws.world && ws.world.region) || ""),
    seed: title,
    turn: typeof ws.turn === "number" ? ws.turn : null,
    region: {},
    startId: null,
    spots: null,
    places: [],
    ways: [],
    things: [],
    npcs: [],
    party: null,
    notes: []
  };
  overlaySaveState(model, raw);

  // If worldState.world.location isn't in nodes yet, seed it so the campaign isn't empty
  if (!model.places.length && isBag(ws.world) && norm(ws.world.location)) {
    const loc = norm(ws.world.location);
    model.places.push({
      id: "ex1", name: loc, inside: null, kind: inferPlaceKind(loc, ""), ground: inferGround(loc, ""),
      form: null, size: null, description: "", quote: "", visited: true, fields: {}, tags: ["tnd-import"]
    });
  }
  must(model.places.length > 0, "This Traffic & Dragons save contains no locations to extract.");

  // Pick startId: first world place visited earliest (or worldState.world.location)
  const worldPlaces = model.places.filter(p => !p.inside);
  const activeLoc = ws.world && ws.world.location ? fold(splitPathKey(ws.world.location).leaf) : "";
  const activeWorld = worldPlaces.find(p => fold(p.name) === activeLoc);
  model.startId = (activeWorld || worldPlaces[0] || model.places[0]).id;

  // Enrich edges with prose compass bearings from node descriptions!
  model.ways = detectProseWays(model.places, model.ways);
  if (model.party && !model.party.placeId) model.party.placeId = model.startId;
  return model;
}

function normalizeBlueprintProse(bp) {
  const locs = Array.isArray(bp.locations) ? bp.locations.filter(l => isBag(l) && norm(l.name)) : [];
  must(locs.length > 0, "This Traffic & Dragons blueprint contains no locations to extract.");

  const places = locs.map((l, idx) => {
    const name = norm(l.name), desc = norm(l.description || "");
    const kind = inferPlaceKind(name, desc);
    const ground = inferGround(name, desc);
    const row = {
      id: "b" + (idx + 1),
      name,
      inside: null,
      kind,
      ground,
      form: null,
      size: kind === "settlement" ? inferSettlementSize(name, desc) : null,
      description: desc,
      quote: "",
      visited: false,
      fields: {},
      tags: ["tnd-import", kind]
    };
    if (ground) row.fields.Ground = ground;
    return row;
  });

  const startFold = fold(bp.startingLocation || "");
  const startPlace = places.find(p => fold(p.name) === startFold) || places[0];

  detectProseContainment(places, startPlace.id);
  const byId = new Map(places.map(p => [p.id, p]));
  let startRoot = startPlace, hops = 0;
  while (startRoot.inside && byId.has(startRoot.inside) && hops++ < places.length) startRoot = byId.get(startRoot.inside);

  const ways = detectProseWays(places, []);
  const npcs = [];
  if (Array.isArray(bp.npcs)) {
    for (const n of bp.npcs) {
      if (!isBag(n) || !norm(n.name)) continue;
      npcs.push({
        name: norm(n.name),
        placeId: matchNpcPlace(n, places, startRoot.id),
        role: norm(n.role || ""),
        attitude: norm(n.attitude || ""),
        agenda: norm(n.agenda || ""),
        notes: norm(n.notes || ""),
        dead: false
      });
    }
  }

  return {
    sourceKind: "blueprint-prose",
    title: norm(bp.name || bp.startingRegion || "TnD Blueprint"),
    regionName: norm(bp.startingRegion || ""),
    seed: norm(bp.name || "tnd-blueprint"),
    turn: null,
    region: {},
    startId: startRoot.id,
    spots: null,
    places,
    ways,
    things: [],
    npcs,
    party: null,
    notes: []
  };
}

// ── spatial layout engines ───────────────────────────────────────────────────

function layoutWorldPlaces(model, worldPlaces, rng) {
  const worldIds = new Set(worldPlaces.map(p => p.id));
  const pos = new Map();
  const bearingEdges = [];
  const adj = new Map(worldPlaces.map(p => [p.id, []]));

  // Map every way to outermost world endpoints for world-level topology
  const byId = new Map(model.places.map(p => [p.id, p]));
  const rootOf = id => {
    let c = id, hops = 0;
    while (byId.get(c)?.inside && byId.has(byId.get(c).inside) && hops++ < model.places.length) c = byId.get(c).inside;
    return c;
  };
  const seenPairs = new Set();
  for (const w of model.ways) {
    const a = rootOf(w.from), b = rootOf(w.to);
    if (a === b || !worldIds.has(a) || !worldIds.has(b)) continue;
    const pk = a < b ? a + "|" + b : b + "|" + a;
    if (seenPairs.has(pk)) continue;
    seenPairs.add(pk);
    const dirAB = w.from === a ? w.bearing : (w.bearing ? OPP_DIR[w.bearing] : null);
    const dirBA = dirAB ? OPP_DIR[dirAB] : null;
    adj.get(a).push({ to: b, bearing: dirAB });
    adj.get(b).push({ to: a, bearing: dirBA });
    if (dirAB) bearingEdges.push({ from: a, to: b, bearing: dirAB });
  }

  // Case A: authored spots from worldState.atlas.module.spots
  const spotted = model.spots
    ? worldPlaces.filter(p => Array.isArray(model.spots[p.id]) && model.spots[p.id].length === 2 && Number.isFinite(model.spots[p.id][0]) && Number.isFinite(model.spots[p.id][1]))
    : [];
  if (spotted.length >= 2) {
    const nnDists = [];
    for (let i = 0; i < spotted.length; i++) {
      let best = Infinity;
      for (let j = 0; j < spotted.length; j++) if (i !== j) best = Math.min(best, dist(model.spots[spotted[i].id], model.spots[spotted[j].id]));
      if (isFinite(best) && best > 1) nnDists.push(best);
    }
    nnDists.sort((a, b) => a - b);
    const med = nnDists.length ? nnDists[Math.floor(nnDists.length / 2)] : 350;
    const scale = Math.max(2.2, Math.min(5.5, WORLD_STEP / med));
    const anchor = model.spots[model.startId] || model.spots[spotted[0].id];
    for (const p of spotted) {
      const s = model.spots[p.id];
      pos.set(p.id, [cm((s[0] - anchor[0]) * scale), cm((s[1] - anchor[1]) * scale)]);
    }
  }

  const startId = (model.startId && worldIds.has(model.startId)) ? model.startId : worldPlaces[0].id;
  if (!pos.has(startId)) pos.set(startId, [0, 0]);

  const isFree = (pt, minGap = WORLD_STEP * 0.62) => {
    for (const other of pos.values()) if (dist(pt, other) < minGap) return false;
    return true;
  };

  // BFS placement from start (and any already-spotted seeds)
  const queue = [...pos.keys()];
  const queued = new Set(queue);
  while (queue.length) {
    const u = queue.shift();
    const uPos = pos.get(u);
    const nbrs = [...(adj.get(u) || [])].sort((a, b) => (b.bearing ? 1 : 0) - (a.bearing ? 1 : 0));
    for (const nb of nbrs) {
      if (pos.has(nb.to)) continue;
      let chosen = null;
      if (nb.bearing && COMPASS_VEC[nb.bearing]) {
        const [vx, vy] = COMPASS_VEC[nb.bearing];
        const baseAngle = Math.atan2(vy, vx);
        const candidates = [
          [uPos[0] + vx * WORLD_STEP, uPos[1] + vy * WORLD_STEP],
          [uPos[0] + vx * WORLD_STEP * 1.35, uPos[1] + vy * WORLD_STEP * 1.35]
        ];
        for (const deg of [22, -22, 42, -42]) {
          const a = baseAngle + deg * Math.PI / 180;
          candidates.push([uPos[0] + Math.cos(a) * WORLD_STEP, uPos[1] + Math.sin(a) * WORLD_STEP]);
        }
        chosen = candidates.find(c => isFree(c)) || candidates[0];
      } else {
        // Choose direction pointing outward from origin and maximally clear of placed nodes
        const outAngle = (uPos[0] !== 0 || uPos[1] !== 0) ? Math.atan2(uPos[1], uPos[0]) : null;
        let bestScore = -Infinity;
        for (const d of COMPASS_ORDER) {
          const [vx, vy] = COMPASS_VEC[d];
          const cand = [uPos[0] + vx * WORLD_STEP, uPos[1] + vy * WORLD_STEP];
          let minD = Infinity;
          for (const other of pos.values()) minD = Math.min(minD, dist(cand, other));
          const dirAngle = Math.atan2(vy, vx);
          const outBonus = outAngle !== null ? Math.cos(dirAngle - outAngle) * 280 : 0;
          const score = minD + outBonus;
          if (score > bestScore) { bestScore = score; chosen = cand; }
        }
      }
      pos.set(nb.to, [cm(chosen[0]), cm(chosen[1])]);
      if (!queued.has(nb.to)) { queued.add(nb.to); queue.push(nb.to); }
    }
  }

  // Place any unconnected world places on a clean outer arc so none stack on (0, 0)
  const unplaced = worldPlaces.filter(p => !pos.has(p.id));
  if (unplaced.length) {
    let maxR = WORLD_STEP * 0.9;
    for (const pt of pos.values()) maxR = Math.max(maxR, Math.hypot(pt[0], pt[1]));
    const ringR = maxR + WORLD_STEP * 0.95;
    const stepAngle = Math.max(0.55, (WORLD_STEP * 0.95) / ringR);
    unplaced.forEach((p, i) => {
      const a = Math.PI * 0.25 + i * stepAngle;
      pos.set(p.id, [cm(Math.cos(a) * ringR), cm(Math.sin(a) * ringR)]);
    });
    model.notes.push(unplaced.length + " place" + (unplaced.length === 1 ? " had" : "s had") + " no stated road connection and " + (unplaced.length === 1 ? "was" : "were") + " placed along the outer arc: " + unplaced.map(p => p.name).join(", ") + ".");
  }

  // Gentle deterministic relaxation (skip if authored spots drove the layout)
  if (spotted.length < 2 && worldPlaces.length > 1) {
    const ids = worldPlaces.map(p => p.id);
    const minGap = WORLD_STEP * 0.85;
    for (let iter = 0; iter < 45; iter++) {
      const force = new Map(ids.map(id => [id, [0, 0]]));
      // Pairwise repulsion prevents any overlapping world places
      for (let i = 0; i < ids.length; i++) {
        for (let j = i + 1; j < ids.length; j++) {
          const a = pos.get(ids[i]), b = pos.get(ids[j]);
          let dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy);
          if (d < 1) { dx = (rng() - 0.5) * 10; dy = (rng() - 0.5) * 10; d = Math.hypot(dx, dy) || 1; }
          if (d < minGap) {
            const push = (minGap - d) * 0.35;
            const ux = dx / d, uy = dy / d;
            force.get(ids[i])[0] -= ux * push; force.get(ids[i])[1] -= uy * push;
            force.get(ids[j])[0] += ux * push; force.get(ids[j])[1] += uy * push;
          }
        }
      }
      // Pull explicit bearing edges toward their compass vector
      for (const e of bearingEdges) {
        const a = pos.get(e.from), b = pos.get(e.to), [vx, vy] = COMPASS_VEC[e.bearing];
        const tx = a[0] + vx * WORLD_STEP, ty = a[1] + vy * WORLD_STEP;
        const dx = (tx - b[0]) * 0.16, dy = (ty - b[1]) * 0.16;
        if (e.to !== startId) { force.get(e.to)[0] += dx; force.get(e.to)[1] += dy; }
      }
      for (const id of ids) {
        if (id === startId) continue;
        const p = pos.get(id), f = force.get(id);
        p[0] = cm(p[0] + Math.max(-180, Math.min(180, f[0])));
        p[1] = cm(p[1] + Math.max(-180, Math.min(180, f[1])));
      }
    }
  }

  return { pos, unplaced: unplaced.map(p => p.name) };
}

function organicRing(cx, cy, rx, ry, n, rng) {
  const phase = rng() * Math.PI * 2;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + phase;
    const wobble = 1 + 0.11 * Math.sin(a * 3 + phase) + 0.07 * Math.cos(a * 5 - phase * 1.7) + (rng() - 0.5) * 0.06;
    pts.push([cm(cx + Math.cos(a) * rx * wobble), cm(cy + Math.sin(a) * ry * wobble)]);
  }
  return pts;
}

function rectPts(cx, cy, w, h) {
  const x0 = cm(cx - w / 2), y0 = cm(cy - h / 2), x1 = cm(cx + w / 2), y1 = cm(cy + h / 2);
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
}

function bowedPath(a, b, rng) {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
  const nx = -dy / d, ny = dx / d;
  const bow = (rng() - 0.5) * Math.min(220, d * 0.16);
  const mx = (a[0] + b[0]) / 2 + nx * bow, my = (a[1] + b[1]) / 2 + ny * bow;
  return [[cm(a[0]), cm(a[1])], [cm(mx), cm(my)], [cm(b[0]), cm(b[1])]];
}

// ── subterranean cave & cellar builder ───────────────────────────────────────

function buildSubterraneanLevel(store, doc, env, opts) {
  const { surfaceObjId, place, cx, cy, subPlaces, subThings, nestedThingsByPlace, surfaceObjByPlaceId, rng, levelName } = opts;

  const lvlId = "v" + doc.nextId;
  store.apply([{
    op: "level",
    level: { name: clampStr(levelName || place.name, LEVEL_LIMITS.name), of: surfaceObjId, floor: -1, subterranean: true }
  }]);

  // Assemble chamber & entrance nodes
  const nodes = [];
  const nodeBySrcId = new Map();
  const addNode = n => { nodes.push(n); nodeBySrcId.set(n.srcId, n); };

  for (const t of subThings) {
    const isStair = /\b(stair|stairs|steps|stairway)\b/i.test(t.name);
    const isGrate = /\b(culvert|drain|grate|sewer)\b/i.test(t.name);
    addNode({
      srcId: t.id,
      name: t.name,
      entrance: t.entrance === true,
      stair: isStair,
      grate: isGrate,
      worked: WORKED_CHAMBER_RE.test(t.name),
      bearing: t.bearing,
      near: t.near,
      leads: t.leads,
      joins: t.joins || [],
      notes: t.quote || "",
      visited: false,
      nested: []
    });
  }
  for (const sp of subPlaces) {
    addNode({
      srcId: sp.id,
      name: sp.name,
      entrance: false,
      stair: false,
      grate: false,
      worked: WORKED_CHAMBER_RE.test(sp.name + " " + sp.description),
      bearing: null,
      near: null,
      leads: null,
      joins: [],
      notes: [sp.description, sp.quote].filter(Boolean).join("\n\n"),
      visited: sp.visited,
      nested: nestedThingsByPlace.get(sp.id) || []
    });
  }

  // Ensure at least one arrival entrance exists
  if (!nodes.some(n => n.entrance)) {
    addNode({
      srcId: "_entry_" + place.id,
      name: place.kind === "cave" ? "Entrance" : "Stairs up",
      entrance: true,
      stair: true,
      grate: false,
      worked: true,
      bearing: "S",
      near: null,
      leads: null,
      joins: nodes.length ? [nodes[0].srcId] : [],
      notes: "Entry from the surface.",
      visited: place.visited,
      nested: []
    });
  }

  // Build undirected passage pairs from declared `joins`, adding an MST fallback so every chamber is reachable
  const pairSet = new Set();
  const pairs = [];
  const adj = new Map(nodes.map(n => [n.srcId, []]));
  const linkNodes = (a, b) => {
    if (!a || !b || a === b || !nodeBySrcId.has(a) || !nodeBySrcId.has(b)) return;
    const k = a < b ? a + "|" + b : b + "|" + a;
    if (pairSet.has(k)) return;
    pairSet.add(k);
    pairs.push([a, b]);
    adj.get(a).push(b);
    adj.get(b).push(a);
  };
  for (const n of nodes) for (const j of n.joins) linkNodes(n.srcId, j);

  // Connect any unjoined chambers/entrances to the hub (highest-degree non-entrance or first entrance)
  const hub = [...nodes].sort((a, b) => (a.entrance ? 1 : 0) - (b.entrance ? 1 : 0) || (adj.get(b.srcId).length - adj.get(a.srcId).length))[0];
  if (hub && nodes.length > 1) {
    const reach = new Set([hub.srcId]);
    const q = [hub.srcId];
    while (q.length) {
      const u = q.shift();
      for (const v of adj.get(u)) if (!reach.has(v)) { reach.add(v); q.push(v); }
    }
    for (const n of nodes) {
      if (!reach.has(n.srcId)) {
        const anchor = (n.near && reach.has(n.near)) ? n.near : hub.srcId;
        linkNodes(anchor, n.srcId);
        reach.add(n.srcId);
      }
    }
  }

  // Tactical 1.5 m grid layout around (cx, cy)
  const SUB_STEP = 15;
  const snap = v => cm(Math.round(v / 1.5) * 1.5);
  const subPos = new Map();
  if (hub) subPos.set(hub.srcId, [snap(cx), snap(cy)]);
  const freeSlot = (origin, preferredBearing) => {
    const dirs = preferredBearing && COMPASS_VEC[preferredBearing]
      ? [preferredBearing, ...FREE_DIRS.filter(d => d !== preferredBearing)]
      : FREE_DIRS;
    for (const mult of [1, 1.35, 1.75]) {
      for (const d of dirs) {
        const [vx, vy] = COMPASS_VEC[d];
        const cand = [snap(origin[0] + vx * SUB_STEP * mult), snap(origin[1] + vy * SUB_STEP * mult)];
        let ok = true;
        for (const p of subPos.values()) if (dist(cand, p) < SUB_STEP * 0.78) { ok = false; break; }
        if (ok) return cand;
      }
    }
    return [snap(origin[0] + SUB_STEP), snap(origin[1])];
  };

  if (hub) {
    const q = [hub.srcId];
    const seen = new Set(q);
    while (q.length) {
      const u = q.shift();
      const uPos = subPos.get(u);
      const nbrs = [...adj.get(u)].sort((a, b) => (nodeBySrcId.get(a).entrance ? -1 : 1) - (nodeBySrcId.get(b).entrance ? -1 : 1));
      for (const v of nbrs) {
        if (subPos.has(v)) continue;
        const vn = nodeBySrcId.get(v);
        const dir = vn.bearing || (vn.near && subPos.has(vn.near) ? null : null);
        const origin = (vn.near && subPos.has(vn.near)) ? subPos.get(vn.near) : uPos;
        subPos.set(v, freeSlot(origin, dir));
        if (!seen.has(v)) { seen.add(v); q.push(v); }
      }
    }
  }

  // Emit rooms / caverns / stairs first
  const objBySrcId = new Map();
  const entranceObjs = [];
  for (const n of nodes) {
    const [nx, ny] = subPos.get(n.srcId) || [snap(cx), snap(cy)];
    const meta = buildMeta({ name: n.name, notes: n.notes, tags: ["tnd-import", n.entrance ? "entrance" : "chamber"] });
    const state = n.visited ? { visited: true } : {};
    let objId;
    if (n.entrance && n.stair) {
      objId = "o" + doc.nextId;
      store.apply([{
        op: "add",
        object: {
          type: "area",
          level: lvlId,
          geometry: { pts: rectPts(nx, ny, 4.5, 3), straight: true },
          props: { fill: "stairs", goes: "up", border: { style: "masonry", width: 0.25 } },
          state,
          meta
        }
      }]);
    } else if (n.worked) {
      objId = "o" + doc.nextId;
      const w = n.srcId === hub.srcId ? 10.5 : 7.5;
      const h = n.srcId === hub.srcId ? 9 : 6;
      store.apply([{
        op: "add",
        object: {
          type: "area",
          level: lvlId,
          geometry: { pts: rectPts(nx, ny, w, h), straight: true },
          props: { fill: "flagstone", border: { style: "masonry", width: 0.3 } },
          state,
          meta
        }
      }]);
    } else {
      objId = "o" + doc.nextId;
      const r = n.entrance ? 4.2 : (n.srcId === hub.srcId ? 6.2 : 4.8);
      store.apply([{
        op: "add",
        object: {
          type: "area",
          level: lvlId,
          geometry: { pts: organicRing(nx, ny, r, r * 0.86, 10, rng) },
          props: { fill: "cavern" },
          state,
          meta
        }
      }]);
    }
    const subLbl = nameLabel(doc, inDoc(env, doc), objId, SUB_LABEL_SCALE);
    if (n.entrance) subLbl.geometry.y = cm(ny + 3.4);
    store.apply([{ op: "add", object: subLbl }]);
    objBySrcId.set(n.srcId, objId);

    // Non-stair entrances get a crisp conduit stamp (cave mouth or drainage grate) inside their alcove
    let portalTargetId = objId;
    if (n.entrance && !n.stair) {
      const iconId = n.grate ? "dungeon.grate" : "dungeon.cave";
      const stampId = "o" + doc.nextId;
      store.apply([{
        op: "add",
        object: {
          type: "stamp",
          level: lvlId,
          parent: objId,
          geometry: { x: nx, y: ny },
          props: { icon: iconId, variant: 0, size: n.grate ? 2.2 : 4.5 },
          meta: buildMeta({ name: n.name, notes: n.notes, tags: ["conduit"] })
        }
      }]);
      portalTargetId = stampId;
    }
    if (n.entrance) entranceObjs.push({ node: n, id: portalTargetId, roomId: objId });

    // Nested items inside a chamber (e.g. drain, iron ward anchors in The Iron Cells)
    n.nested.forEach((item, idx) => {
      const ang = (idx / Math.max(1, n.nested.length)) * Math.PI * 2 + 0.5;
      const ix = cm(nx + Math.cos(ang) * 1.7), iy = cm(ny + Math.sin(ang) * 1.15);
      const icon = pickIcon(item.mark, item.name, env);
      const isThingMarker = !/^dungeon\./.test(icon);
      const itemId = "o" + doc.nextId;
      store.apply([{
        op: "add",
        object: {
          type: "stamp",
          level: lvlId,
          parent: objId,
          geometry: { x: ix, y: iy },
          props: isThingMarker
            ? { icon: MARKERS.thing.icon, variant: 0, size: 1.4, kind: "thing" }
            : { icon, variant: 0, size: 1.5 },
          meta: buildMeta({ name: item.name, notes: item.quote, tags: ["tnd-import"] })
        }
      }]);
      store.apply([{ op: "add", object: nameLabel(doc, inDoc(env, doc), itemId, SUB_PROP_LABEL_SCALE) }]);
    });
  }

  // Emit carved corridors / tunnels AFTER chambers so passages cleanly breach room masonry walls
  for (const [aId, bId] of pairs) {
    const aPos = subPos.get(aId), bPos = subPos.get(bId);
    if (!aPos || !bPos) continue;
    const na = nodeBySrcId.get(aId), nb = nodeBySrcId.get(bId);
    const style = (na.worked && nb.worked) ? "corridor" : "tunnel";
    let pts;
    if (style === "corridor") {
      if (Math.abs(aPos[0] - bPos[0]) < 1.5 || Math.abs(aPos[1] - bPos[1]) < 1.5) {
        pts = [[aPos[0], aPos[1]], [bPos[0], bPos[1]]];
      } else {
        // Choose whichever orthogonal L-elbow stays clearest of all other chambers
        const e1 = [bPos[0], aPos[1]], e2 = [aPos[0], bPos[1]];
        const clearance = elbow => {
          let best = Infinity;
          for (const [oid, op] of subPos.entries()) {
            if (oid === aId || oid === bId) continue;
            best = Math.min(best, dist(elbow, op));
          }
          return best;
        };
        const elbow = clearance(e1) >= clearance(e2) ? e1 : e2;
        pts = [[aPos[0], aPos[1]], [cm(elbow[0]), cm(elbow[1])], [bPos[0], bPos[1]]];
      }
    } else {
      pts = bowedPath(aPos, bPos, rng);
    }
    store.apply([{
      op: "add",
      object: {
        type: "line",
        level: lvlId,
        geometry: { pts, ...(style === "corridor" ? { straight: true } : {}) },
        scale: 0.12,
        props: { style }
      }
    }]);
  }

  // Wire bidirectional cross-sheet portal links (surface <-> subterranean)
  let portalsCreated = 0;
  const primaryEntry = entranceObjs.find(e => e.node.leads) || entranceObjs[0];
  if (primaryEntry) {
    store.apply([{
      op: "link",
      link: { from: surfaceObjId, to: primaryEntry.id, label: "leads down to", back: "leads up to" }
    }]);
    portalsCreated++;
  }
  // Secondary entrances with explicit `leads` to another surface place
  for (const ent of entranceObjs) {
    if (ent === primaryEntry || !ent.node.leads) continue;
    const farSurfaceId = surfaceObjByPlaceId.get(ent.node.leads);
    if (farSurfaceId && farSurfaceId !== surfaceObjId) {
      store.apply([{
        op: "link",
        link: { from: farSurfaceId, to: ent.id, label: "leads down to", back: "leads up to" }
      }]);
      portalsCreated++;
    }
  }

  return { lvlId, objBySrcId, portalsCreated };
}

// ── main document builder ────────────────────────────────────────────────────

export function extractTndMap(input, env, opts = {}) {
  must(env && env.icons, "extractTndMap requires env.icons");
  const raw = parseInput(input);
  if (isBag(raw) && raw.app === APP) {
    throw new MapError("This file is already a TnD Maps 2 campaign — open it with File → I/O → Open.");
  }
  const detected = detectTndSource(raw);
  if (!detected) {
    throw new MapError("Could not recognize a Traffic & Dragons campaign save (.tnd/.json) or blueprint (.blueprint) in this file.");
  }

  let model;
  if (detected.kind === "save-module") {
    const mod = raw.worldState.atlas.module;
    const pseudoBp = { name: raw.worldState.campName || mod.name, startingRegion: mod.title, startingLocation: mod.start };
    model = normalizeModuleMap(mod.map, pseudoBp, "save-module", mod.spots);
    overlaySaveState(model, raw);
  } else if (detected.kind === "save-graph") {
    model = normalizeSaveGraph(raw);
  } else if (detected.kind === "blueprint-module") {
    model = normalizeModuleMap(raw.moduleMap, raw, "blueprint-module", null);
  } else if (detected.kind === "blueprint-prose") {
    model = normalizeBlueprintProse(raw);
  } else {
    model = normalizeModuleMap(raw, null, "module-map", null);
  }

  must(model.places.length > 0, "This Traffic & Dragons file has no locations to extract.");

  const rng = makeRng(model.seed + "|" + model.title);
  const doc = createDoc(model.title);
  const storeEnv = { ...env, ...(opts.now ? { now: opts.now } : {}) };
  const store = createStore(doc, storeEnv);

  const byId = new Map(model.places.map(p => [p.id, p]));
  const childrenByParent = new Map();
  for (const p of model.places) {
    if (p.inside && byId.has(p.inside)) {
      if (!childrenByParent.has(p.inside)) childrenByParent.set(p.inside, []);
      childrenByParent.get(p.inside).push(p);
    }
  }
  const thingsByPlace = new Map();
  for (const t of model.things) {
    if (!thingsByPlace.has(t.placeId)) thingsByPlace.set(t.placeId, []);
    thingsByPlace.get(t.placeId).push(t);
  }

  // Classify places into: world places, outdoor child places, and subterranean child places
  const worldPlaces = model.places.filter(p => !p.inside);
  const { pos: worldPos, unplaced } = layoutWorldPlaces(model, worldPlaces, rng);

  // Track created map objects by normalized placeId
  const objByPlaceId = new Map();
  const levelByPlaceId = new Map();
  const posByPlaceId = new Map();
  const radiusByPlaceId = new Map();
  let levelsCount = 0, portalsCount = 0, waysCount = 0, thingsCount = 0, npcsCount = 0;

  // Compute target position & radius for every surface place (world + outdoor children)
  for (const p of worldPlaces) {
    const pt = worldPos.get(p.id);
    posByPlaceId.set(p.id, pt);
    const kids = (childrenByParent.get(p.id) || []).filter(k => p.kind !== "cave" && !UNDERGROUND_RE.test(k.name));
    const gRule = GROUND_TO_FILL[p.ground] || GROUND_TO_FILL.heath;
    const baseR = p.kind === "country" ? (kids.length ? Math.max(380, gRule.radius + 120) : gRule.radius) : (p.kind === "settlement" ? 180 : 120);
    radiusByPlaceId.set(p.id, baseR);
  }

  // Helper: create a terrain area for a `country` place
  function emitCountry(p, pt, parentObjId, isChild) {
    const gRule = GROUND_TO_FILL[p.ground] || GROUND_TO_FILL.heath;
    const r = isChild ? 120 : (radiusByPlaceId.get(p.id) || gRule.radius);
    const id = "o" + doc.nextId;
    const notes = [p.description, p.quote && p.quote !== p.description ? "Source: " + p.quote : ""].filter(Boolean).join("\n\n");
    store.apply([{
      op: "add",
      object: {
        type: "area",
        ...(parentObjId ? { parent: parentObjId } : {}),
        geometry: { pts: organicRing(pt[0], pt[1], r, r * 0.86, 10, rng) },
        props: {
          fill: gRule.fill,
          ...(gRule.border ? { border: gRule.border } : {}),
          handle: true
        },
        state: p.visited ? { visited: true } : {},
        meta: buildMeta({ name: p.name, notes, tags: p.tags, fields: p.fields })
      }
    }]);
    const caveLbl = nameLabel(doc, inDoc(env, doc), id, isChild ? CHILD_LABEL_SCALE : WORLD_LABEL_SCALE);
    caveLbl.geometry.y = cm(pt[1] + (isChild ? 95 : 155));
    store.apply([{ op: "add", object: caveLbl }]);
    return id;
  }

  // Pass 1 — Emit world `country` terrain areas first so roads draw cleanly over them
  for (const p of worldPlaces) {
    if (p.kind !== "country") continue;
    const id = emitCountry(p, posByPlaceId.get(p.id), null, false);
    objByPlaceId.set(p.id, id);
  }

  // Pass 2 — Emit surface ways (roads/tracks/rivers) between world places (above country terrain, below settlements/buildings/caves)
  const rootOf = id => {
    let c = id, hops = 0;
    while (byId.get(c)?.inside && byId.has(byId.get(c).inside) && hops++ < model.places.length) c = byId.get(c).inside;
    return c;
  };
  const drawnWorldWays = new Set();
  for (const w of model.ways) {
    const a = rootOf(w.from), b = rootOf(w.to);
    if (a === b || !posByPlaceId.has(a) || !posByPlaceId.has(b)) continue;
    const pk = a < b ? a + "|" + b : b + "|" + a;
    if (drawnWorldWays.has(pk)) continue;
    drawnWorldWays.add(pk);
    const style = LINES[w.styleHint] ? w.styleHint : "road";
    const meta = buildMeta({
      notes: w.quote || (byId.get(a).name + " to " + byId.get(b).name),
      tags: ["tnd-import"],
      fields: w.bearing ? { Bearing: w.bearing } : undefined
    });
    store.apply([{
      op: "add",
      object: {
        type: "line",
        geometry: { pts: bowedPath(posByPlaceId.get(a), posByPlaceId.get(b), rng) },
        scale: 6,
        props: { style },
        meta
      }
    }]);
    waysCount++;
  }

  // Pass 3 — Emit world `settlement`, `building`, and `cave` places (sitting cleanly atop road endpoints)
  function emitSurfacePlace(p, pt, parentObjId, isChild) {
    const notes = [p.description, p.quote && p.quote !== p.description ? "Source: " + p.quote : ""].filter(Boolean).join("\n\n");
    const meta = buildMeta({ name: p.name, notes, tags: p.tags, fields: p.fields });
    const state = p.visited ? { visited: true } : {};

    if (p.kind === "country") return emitCountry(p, pt, parentObjId, isChild);

    if (p.kind === "settlement") {
      const placeKey = SIZE_TO_PLACE[p.size] || "village";
      const areaObj = placeArea(doc, env, placeKey, pt[0], pt[1]);
      const id = "o" + doc.nextId;
      store.apply([{
        op: "add",
        object: {
          ...areaObj,
          ...(parentObjId ? { parent: parentObjId } : {}),
          state,
          meta
        }
      }]);
      // Optional surrounding biome backdrop (forest/marsh/hills) placed cleanly beneath the settlement
      if (!isChild && p.ground && GROUND_TO_FILL[p.ground] && p.ground !== "heath") {
        const gRule = GROUND_TO_FILL[p.ground];
        const bgId = "o" + doc.nextId;
        const sOrder = doc.objects[id].order;
        store.apply([{
          op: "add",
          object: {
            type: "area",
            parent: id,
            geometry: { pts: organicRing(pt[0], pt[1], gRule.radius, gRule.radius * 0.88, 10, rng) },
            props: { fill: gRule.fill },
            meta: buildMeta({ tags: ["tnd-import", "backdrop"] })
          }
        }]);
        const bgOrder = doc.objects[bgId].order;
        // Swap integer orders so the terrain backdrop sits beneath the settlement while moving with it
        store.apply([
          { op: "set", id: bgId, changes: { order: sOrder } },
          { op: "set", id, changes: { order: bgOrder } }
        ]);
      }
      store.apply([{ op: "add", object: nameLabel(doc, inDoc(env, doc), id, isChild ? CHILD_LABEL_SCALE : WORLD_LABEL_SCALE) }]);
      return id;
    }

    if (p.kind === "building") {
      const big = BIG_BUILDING_RE.test(p.name + " " + p.description);
      const w = big ? 36 : 22, h = big ? 28 : 16;
      const id = "o" + doc.nextId;
      store.apply([{
        op: "add",
        object: {
          type: "area",
          ...(parentObjId ? { parent: parentObjId } : {}),
          geometry: { pts: rectPts(pt[0], pt[1], w, h), straight: true },
          props: { fill: "building", handle: true },
          state,
          meta
        }
      }]);
      store.apply([{ op: "add", object: nameLabel(doc, inDoc(env, doc), id, isChild ? CHILD_LABEL_SCALE : WORLD_LABEL_SCALE) }]);

      // Lay out interior rooms inside the building footprint if it has declared things
      const bThings = thingsByPlace.get(p.id) || [];
      if (bThings.length) {
        const cols = Math.min(2, bThings.length), rows = Math.ceil(bThings.length / cols);
        const pad = 2.5, rw = (w - pad * 2) / cols, rh = (h - pad * 2) / rows;
        bThings.forEach((bt, idx) => {
          const c = idx % cols, r = Math.floor(idx / cols);
          const rx = cm(pt[0] - w / 2 + pad + rw * (c + 0.5));
          const ry = cm(pt[1] - h / 2 + pad + rh * (r + 0.5));
          const rid = "o" + doc.nextId;
          store.apply([{
            op: "add",
            object: {
              type: "area",
              parent: id,
              geometry: { pts: rectPts(rx, ry, Math.max(4, rw - 0.6), Math.max(4, rh - 0.6)), straight: true },
              props: { fill: "floor", border: { style: "masonry", width: 0.25 } },
              meta: buildMeta({ name: bt.name, notes: bt.quote, tags: ["tnd-import", "room"] })
            }
          }]);
          store.apply([{ op: "add", object: nameLabel(doc, inDoc(env, doc), rid, 0.14) }]);
          thingsCount++;
        });
      }
      return id;
    }

    // `cave`: persistent ICON_PINS place.cave mouth on the surface
    const id = "o" + doc.nextId;
    store.apply([{
      op: "add",
      object: {
        type: "stamp",
        ...(parentObjId ? { parent: parentObjId } : {}),
        geometry: { x: pt[0], y: pt[1] },
        props: { icon: "place.cave", variant: 0, size: ICON_PINS["place.cave"].size },
        state,
        meta
      }
    }]);
    const caveLbl = nameLabel(doc, inDoc(env, doc), id, isChild ? CHILD_LABEL_SCALE : WORLD_LABEL_SCALE);
    caveLbl.geometry.y = cm(pt[1] + (isChild ? 95 : 155));
    store.apply([{ op: "add", object: caveLbl }]);
    return id;
  }

  for (const p of worldPlaces) {
    if (objByPlaceId.has(p.id)) continue;
    const id = emitSurfacePlace(p, posByPlaceId.get(p.id), null, false);
    objByPlaceId.set(p.id, id);
  }

  // Pass 4 — Emit outdoor child places inside their surface parent (e.g. Reedglass Keep inside Twilight Marsh)
  for (const parent of worldPlaces) {
    if (parent.kind === "cave") continue;
    const kids = (childrenByParent.get(parent.id) || []).filter(k => k.kind !== "cave" && !UNDERGROUND_RE.test(k.name));
    if (!kids.length) continue;
    const pPos = posByPlaceId.get(parent.id);
    const pObjId = objByPlaceId.get(parent.id);
    const pR = radiusByPlaceId.get(parent.id) || 260;
    const childDist = parent.kind === "settlement" ? 95 : pR * 0.46;

    kids.forEach((child, idx) => {
      // Check if a way states a bearing from parent -> child
      const way = model.ways.find(w => (w.from === parent.id && w.to === child.id) || (w.to === parent.id && w.from === child.id));
      const b = way && way.bearing ? (way.from === parent.id ? way.bearing : OPP_DIR[way.bearing]) : null;
      let cx, cy;
      if (b && COMPASS_VEC[b]) {
        cx = cm(pPos[0] + COMPASS_VEC[b][0] * childDist);
        cy = cm(pPos[1] + COMPASS_VEC[b][1] * childDist);
      } else {
        const a = (idx / kids.length) * Math.PI * 2 - Math.PI * 0.35;
        cx = cm(pPos[0] + Math.cos(a) * childDist);
        cy = cm(pPos[1] + Math.sin(a) * childDist);
      }
      posByPlaceId.set(child.id, [cx, cy]);
      const cid = emitSurfacePlace(child, [cx, cy], pObjId, true);
      objByPlaceId.set(child.id, cid);
      if (way) {
        store.apply([{
          op: "add",
          object: {
            type: "line",
            geometry: { pts: bowedPath(pPos, [cx, cy], rng) },
            scale: 4,
            props: { style: LINES[way.styleHint] ? way.styleHint : "track" },
            meta: buildMeta({ notes: way.quote, tags: ["tnd-import"] })
          }
        }]);
        waysCount++;
      }
    });
  }

  // Pass 5 — Build stacked subterranean levels for caves AND underground sub-locations (e.g. cellars/crypts beneath a town)
  for (const p of model.places) {
    const surfaceObjId = objByPlaceId.get(p.id);
    const pt = posByPlaceId.get(p.id);
    if (!surfaceObjId || !pt || levelByPlaceId.has(p.id)) continue;
    if (p.kind === "cave") {
      const subPlaces = childrenByParent.get(p.id) || [];
      const subThings = thingsByPlace.get(p.id) || [];
      const res = buildSubterraneanLevel(store, doc, env, {
        surfaceObjId, place: p, cx: pt[0], cy: pt[1],
        subPlaces, subThings, nestedThingsByPlace: thingsByPlace,
        surfaceObjByPlaceId: objByPlaceId, rng, levelName: p.name
      });
      levelsCount++;
      portalsCount += res.portalsCreated;
      for (const sp of subPlaces) {
        const oid = res.objBySrcId.get(sp.id);
        if (oid) { objByPlaceId.set(sp.id, oid); levelByPlaceId.set(sp.id, res.lvlId); }
      }
    } else {
      const underKids = (childrenByParent.get(p.id) || []).filter(k => !objByPlaceId.has(k.id) && (k.kind === "cave" || UNDERGROUND_RE.test(k.name)));
      if (underKids.length) {
        const res = buildSubterraneanLevel(store, doc, env, {
          surfaceObjId, place: p, cx: pt[0], cy: pt[1],
          subPlaces: underKids, subThings: [], nestedThingsByPlace: thingsByPlace,
          surfaceObjByPlaceId: objByPlaceId, rng,
          levelName: underKids.length === 1 ? underKids[0].name : p.name + " — Below"
        });
        levelsCount++;
        portalsCount += res.portalsCreated;
        for (const sp of underKids) {
          const oid = res.objBySrcId.get(sp.id);
          if (oid) { objByPlaceId.set(sp.id, oid); levelByPlaceId.set(sp.id, res.lvlId); }
        }
      }
    }
  }

  // Pass 6 — Outdoor landmarks & things on `country` / `settlement` places
  for (const p of model.places) {
    if (p.kind === "cave" || p.kind === "building") continue;
    const pObjId = objByPlaceId.get(p.id);
    const pPos = posByPlaceId.get(p.id);
    if (!pObjId || !pPos) continue;
    const list = thingsByPlace.get(p.id) || [];
    if (!list.length) continue;

    const ringR = p.kind === "settlement" ? 130 : Math.min(180, (radiusByPlaceId.get(p.id) || 220) * 0.55);
    const usedDirCount = new Map();
    list.forEach((t, idx) => {
      let dir = t.bearing;
      if (!dir) {
        dir = FREE_DIRS[idx % FREE_DIRS.length];
      }
      const slot = usedDirCount.get(dir) || 0;
      usedDirCount.set(dir, slot + 1);
      const [vx, vy] = COMPASS_VEC[dir];
      const baseAngle = Math.atan2(vy, vx) + slot * 0.38;
      const r = ringR * (0.85 + slot * 0.25);
      const tx = cm(pPos[0] + Math.cos(baseAngle) * r), ty = cm(pPos[1] + Math.sin(baseAngle) * r);
      const icon = pickIcon(t.mark, t.name, env);
      const tags = ["tnd-import", ...(t.reported ? ["reported"] : []), ...(t.known ? [t.known] : [])];
      const tid = "o" + doc.nextId;
      store.apply([{
        op: "add",
        object: {
          type: "stamp",
          parent: pObjId,
          geometry: { x: tx, y: ty },
          props: { icon, variant: 0, size: 42 },
          meta: buildMeta({ name: t.name, notes: t.quote, tags, fields: t.fields })
        }
      }]);
      store.apply([{ op: "add", object: nameLabel(doc, inDoc(env, doc), tid, THING_LABEL_SCALE) }]);
      thingsCount++;
    });
  }

  // Pass 7 — NPC markers (placed on exact sheet/level of their home place)
  const npcCountAt = new Map();
  for (const n of model.npcs) {
    const pid = n.placeId || model.startId;
    const targetObjId = objByPlaceId.get(pid);
    if (!targetObjId || !doc.objects[targetObjId]) continue;
    const target = doc.objects[targetObjId];
    const [cx, cy] = TYPES[target.type].centre(target, inDoc(env, doc));
    const idx = npcCountAt.get(targetObjId) || 0;
    npcCountAt.set(targetObjId, idx + 1);
    const onSub = target.level !== undefined;
    const spread = onSub ? 1.8 : 90;
    const a = idx * 1.15 + 0.4;
    const nx = cm(cx + Math.cos(a) * spread), ny = cm(cy + Math.sin(a) * spread);
    const fields = {};
    if (n.role) fields.Role = n.role;
    if (n.attitude) fields.Attitude = n.attitude;
    if (n.agenda) fields.Agenda = n.agenda;
    const nid = "o" + doc.nextId;
    store.apply([{
      op: "add",
      object: {
        type: "stamp",
        ...(onSub ? { level: target.level } : {}),
        parent: targetObjId,
        geometry: { x: nx, y: ny },
        props: { icon: MARKERS.npc.icon, variant: 0, size: MARKERS.npc.size, kind: "npc" },
        state: n.dead ? { dead: true } : {},
        meta: buildMeta({ name: n.name, notes: n.notes, tags: ["tnd-import", "npc"], fields })
      }
    }]);
    store.apply([{ op: "add", object: nameLabel(doc, inDoc(env, doc), nid, onSub ? SUB_PROP_LABEL_SCALE : THING_LABEL_SCALE) }]);
    npcsCount++;
  }

  // Pass 8 — Party marker (for campaign saves with worldState.world.location)
  let partyPlaced = null;
  if (model.party) {
    const targetObjId = objByPlaceId.get(model.party.placeId) || objByPlaceId.get(model.startId);
    if (targetObjId && doc.objects[targetObjId]) {
      const target = doc.objects[targetObjId];
      const [cx, cy] = TYPES[target.type].centre(target, inDoc(env, doc));
      const onSub = target.level !== undefined;
      const offset = onSub ? 1.2 : 36;
      const pid = "o" + doc.nextId;
      store.apply([{
        op: "add",
        object: {
          type: "stamp",
          ...(onSub ? { level: target.level } : {}),
          geometry: { x: cm(cx - offset), y: cm(cy + offset) },
          props: { icon: MARKERS.party.icon, variant: 0, size: MARKERS.party.size, kind: "party" },
          meta: buildMeta({ name: model.party.name, tags: ["tnd-import"] })
        }
      }]);
      store.apply([{ op: "add", object: nameLabel(doc, inDoc(env, doc), pid, onSub ? SUB_PROP_LABEL_SCALE : THING_LABEL_SCALE) }]);
      partyPlaced = model.party.name;
    }
  }

  // Pass 9 — Session log provenance note
  const turnText = model.turn !== null ? " (turn " + model.turn + ")" : "";
  const logNote = clampStr(
    "Extracted from Traffic & Dragons " + detected.subtitle + " \"" + model.title + "\"" + turnText + ": " +
    model.places.length + " places, " + waysCount + " ways" +
    (levelsCount ? ", " + levelsCount + " subterranean level" + (levelsCount === 1 ? "" : "s") : "") + ".",
    LOG_LIMITS.note
  );
  store.apply([{ op: "say", note: logNote }]);

  validateDoc(doc, env);
  return {
    doc,
    report: {
      source: model.sourceKind,
      subtitle: detected.subtitle,
      title: model.title,
      places: model.places.length,
      ways: waysCount,
      things: thingsCount,
      npcs: npcsCount,
      levels: levelsCount,
      portals: portalsCount,
      party: partyPlaced,
      unplaced,
      notes: model.notes
    }
  };
}
