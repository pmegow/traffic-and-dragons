// core/tables.js — the TABLES a map is painted from: what a polygon can be flooded with, how a line is drawn, how a
// name is written. Adding a fill, a line style or a label style is adding an entry here; nothing else branches on them.
//
// Sizes: a fill's `min` is the real size of one of its things in METRES (a tree, a mountain). A line's and a label's
// numbers are SHEET UNITS: the object carries `scale` (metres per sheet unit, set from the zoom it was made at), so a
// road drawn on a region and a road drawn in a town are each the right weight for their own scale.

// kind: what the area IS, for `overwrites` (an area suppresses the kinds it lists, beneath it).
// base: the wash under the stamps — { fill, wash, stroke, width, dash, alpha } in palette colour names and screen
//       pixels. wash: how strong the fill is, 0 to 1 (1 when not said: a tint of a strong colour is a low wash);
//       alpha: how strong the outline is.
// marker: { icon, px } — an icon at the area's middle, ALWAYS px pixels on screen whatever the zoom, so the area can
//         be found and picked when it is too small to see (a hamlet on a map of a kingdom).
// shore: the ripples drawn in it along its edge (core/shore.js) — { stroke, width, step, lines: [{ at, alpha, every,
//        gap }], lap }, in screen pixels: at is how far in from the edge, every the run of line to each gap, gap its
//        share. lap: how they move on an animated map (core/shore.js).
// line: false — it is not offered as a line style (a line of water is a river).
// label: the LABELS style the name of such an area is written in when nothing else is chosen ("italic" when not
//        said, as a line's is).
// things: what one of its stamps is, in words, when it is counted ("about 12 buildings").
// stamps: { icon, min, px, spacing } — the icon the area refills itself with, its real size, its size on screen
//         at every zoom further out than that (core/fill.js: the steady fill; with no `px` it is its real size at
//         every zoom, and not drawn when that is too small to see), the gap as a share of its size (at the
//         density of a wood; an area's `density` widens or closes it, core/fill.js). inset: its stamps keep this
//         many of their own sizes from the area's edge (waves stay off the shore, where the ripples are).
// joins: when it is the BODY of a line (a river is water, a road is paved ground), lines whose bodies say the same
//        word OPEN INTO each other where they meet: a street's edges do not run across the street it crosses, a
//        stream's banks do not run across the river it joins (core/stroke.js). A road over a river does not say the
//        river's word: its edges cross the water — a bridge.
// treads: it is a flight of stairs (core/stairs.js) — { step, head, stroke, width }: how deep a tread is and how long
//         the arrow's head, in METRES; the ink and its width in screen pixels. mark: how the way it goes is written
//         (WAYS) — its letters `tall` metres high, that share of the flight's length `along` it from the arrow's foot.
// falls: what falls on it when the map is animated — a FALLS entry (snow on tundra).
// WHICH WAY A FLIGHT OF STAIRS GOES, for whoever walks it the way its arrow points (an area's `goes`): up, or down —
// drawn as a bold up/down arrow at the flight's foot (core/stairs.js). Not said: the flight arrow alone.
export const WAYS = { up: { word: "Up", mark: "↑", dir: -1 }, down: { word: "Down", mark: "↓", dir: 1 } };

// CONDUIT ICONS (row 73): placed icons that represent an elevation conduit between floors (stairs, shafts, grates,
// wells, holes). Any object of ANY type tagged "conduit" also acts as a floor conduit (e.g. a fireman pole, hatch,
// sewer entry, portal) — see core/conduit.js.
export const CONDUIT_ICONS = new Set([
  "dungeon.stairs", "pictogram.stairs",
  "dungeon.shaft", "dungeon.grate", "feature.well",
  "pictogram.well", "pictogram.grate", "pictogram.hole",
  "place.cave", "dungeon.cave", "pictogram.cave"
]);

// ICON PINS (TODO row 104): entrance/cave icons that stay visible and clickable at every zoom from continental
// overworld to tactical dungeon. Dropped at their real-world `size` (metres), never drawn smaller than `px` pixels
// far out, and if an oversized copy was dropped from world zoom it cross-fades to its crisp `px` pin instead of
// vanishing past 420–900 px on screen.
export const ICON_PINS = {
  "place.cave": { px: 24, size: 6 },
  "dungeon.cave": { px: 24, size: 6.4 },
  "pictogram.cave": { px: 24, size: 6 }
};

// THE HANDLE: the mark a thing is found and picked by when it is too small to see — a settlement's marker, and what a
// placed icon shows when its `handle` is on (core/handle.js). px: its size on screen. gives: it GIVES WAY to the
// thing itself — it thins out as the thing's own size on screen grows from the first of these to the second, pixels.
export const HANDLE = { icon: "place.city", px: 22, gives: [44, 88] };

// SUBTERRANEAN BEDROCK GROUND (TODO row 97): the uncarved earth background on a subterranean sheet, one subtle step
// darker than carved `paper` floors on BOTH sheets (ward on ink; backdrop on night, where ward is lighter than paper).
export const SUBTERRANEAN_GROUND = { ink: "ward", night: "backdrop" };

export const FILLS = {
  // land clears the water beneath it: an island in a lake has no waves on it
  land: { word: "Land", layer: "ground", kind: "ground", overwrites: ["water"], label: "banner", base: { fill: "land", stroke: "ink", width: 1.6 } },
  // water is told from a wood's floor (their washes are near the same) by its waves and its shore ripples
  water: { word: "Water", layer: "ground", kind: "water", overwrites: ["terrain"], label: "italic", carve: "rock", base: { fill: "sea", stroke: "ink", width: 1.1 }, line: false, joins: "water",
    shore: { stroke: "ink", width: 0.8, step: 5, lines: [{ at: 5, alpha: 0.6, every: 96, gap: 0.1 }, { at: 11, alpha: 0.45, every: 64, gap: 0.24 }, { at: 18, alpha: 0.32, every: 40, gap: 0.42 }], lap: { px: 1.3, every: 4.5, lag: 0.22 } },
    stamps: { icon: "terrain.wave", min: 5, px: 21, spacing: 3.2, inset: 1.7 } },
  // bare ground that is walked on. They are what a road and a track ARE when seen close (LINES: body) — and a
  // square, a yard or a quay when an area is flooded with one. `joins`: see below.
  paved: { word: "Paved ground", layer: "ground", kind: "ground", overwrites: ["terrain"], label: "italic", base: { fill: "paper", stroke: "ink", width: 1 }, joins: "way" },
  dirt: { word: "Trodden earth", layer: "ground", kind: "ground", overwrites: ["terrain"], label: "italic", base: { fill: "land", stroke: "soft", width: 0.8, dash: [5, 4] }, joins: "way" },
  // SET STONES: what a cobbled road is when seen close (LINES: cobblestone) — and a cobbled square or yard, as an
  // area. Bare ground as paving is, with its stones drawn on it as CELLS — a Voronoi pattern (core/cells.js, which
  // says what the numbers are). They are part of its ground, drawn with it: whatever is laid over it is painted over
  // them, so a plain road across a cobbled one is bare and a house on a cobbled square has none under it.
  // (v0.68.0 laid them as stamps, patches of five stones — the icon terrain.cobble, which stays in the library.
  // The owner: "cobblestones aren't looking great. Let's try a voronoi pattern.")
  // It has NO GROUT (the owner: "is it possible to not draw the grout and let the bg color come through?"): its
  // rule names no `gap`, so between its stones its own ground shows — the colour of the land the road runs over,
  // which is none of the stones' tones.
  cobbles: { word: "Cobbles", layer: "ground", kind: "ground", overwrites: ["terrain"], label: "italic", base: { fill: "land", stroke: "ink", width: 1 }, joins: "way",
    cells: { size: 1, jitter: 0.8, shrink: 0.86, tones: ["rock", "stone", "house", "ward"], show: [4, 8] } },
  forest: { word: "Forest", layer: "terrain", kind: "terrain", overwrites: ["terrain"], base: { fill: "wood", stroke: "ink", width: 0.6, dash: [1.5, 2.5], alpha: 0.55 }, things: "trees", stamps: { icon: "terrain.tree", min: 9, px: 23, spacing: 0.8 } },
  mountain: { word: "Mountains", layer: "terrain", kind: "terrain", overwrites: ["terrain"], stamps: { icon: "terrain.mtn", min: 600, px: 39, spacing: 0.7 } },
  hills: { word: "Hills", layer: "terrain", kind: "terrain", overwrites: ["terrain"], stamps: { icon: "terrain.hill", min: 150, px: 31, spacing: 0.95 } },
  swamp: { word: "Swamp", layer: "terrain", kind: "terrain", overwrites: ["terrain"], base: { fill: "pond", alpha: 0.5 }, stamps: { icon: "terrain.reed", min: 2.5, px: 16, spacing: 1.5 } },
  desert: { word: "Desert", layer: "terrain", kind: "terrain", overwrites: ["terrain"], stamps: { icon: "terrain.dune", min: 40, px: 26, spacing: 1.3 } },
  scrub: { word: "Scrub", layer: "terrain", kind: "terrain", overwrites: ["terrain"], stamps: { icon: "terrain.scrub", min: 3, px: 13, spacing: 2.0 } },
  // ground that is on fire, or was: a red tint, and flames (tnd_maps2's own icon, tools/own-icons.js)
  burning: { word: "Burning lands", layer: "terrain", kind: "terrain", overwrites: ["terrain"], base: { fill: "red", wash: 0.16, stroke: "red", width: 0.8, dash: [1.5, 2.5], alpha: 0.6 }, stamps: { icon: "terrain.flame", min: 3, px: 20, spacing: 1.7 } },
  // cold open ground: a pale wash with the dotted edge TnD_Maps gave snow, and sparse tufts of grass (own icon)
  tundra: { word: "Tundra", layer: "terrain", kind: "terrain", overwrites: ["terrain"], base: { fill: "snow", wash: 0.7, stroke: "ink", width: 0.5, dash: [1, 2.4], alpha: 0.6 }, stamps: { icon: "terrain.tuft", min: 1.2, px: 13, spacing: 2.3 }, falls: "snow" },
  crater: { word: "Crater", layer: "terrain", kind: "terrain", overwrites: ["terrain"], base: { fill: "rock", stroke: "ink", width: 1.1 }, stamps: { icon: "terrain.rock", min: 4, px: 12, spacing: 2.6 } },
  // a settlement is its PLAN (core/town.js; TODO row 19), its buildings ONE size — their own — from as far off as
  // one can be seen; further off it is its solid ground and its marker (the owner, 2026-12-08: "cobblestones work
  // great with the zoom. Let's do the same thing with the settlement buildings."). Its `stamps` are the measure
  // of a building (min), its density and patches — and the huts of one too large to plan, and of a LINE or a BORDER
  // of it. They name no `px`: a hut is a building, one size at every zoom, never a sign that stands for several
  // (the owner, of those rows of huts: "yes, drop them please"):
  //   plan: make — which generator (core/town.js: MAKERS). Lengths are multiples of a building (stamps.min), areas of
  //     the ground one building has to itself (fill.js: cellOf, squared):
  //     lot — a lot's area; block — a block is this many lots, [fewest, most]; street, main — the width of a street
  //     and of a main street; mains — how many of the first cuts are main streets; skew — how far a cut may turn
  //     from square, radians; gap — how far a building stands in from the edge of its lot; side — the least a
  //     building is across; most — the most ground a building covers (in a thin village the lots are large, the
  //     houses are not); least — a piece smaller than this share of a lot is nobody's; yards — the share of lots
  //     left unbuilt; plaza — from how many buildings a town has a square, of how many lots [fewest, most], one
  //     more for every `per` buildings; show — the plan comes up between these sizes of a building on screen,
  //     pixels (as a cobble's `show`); fill, stroke, width — a footprint; square — the square's wash; promoted — the
  //     props of a building made a thing of its own (core/town.js: partOf): a room's floor with a building's wall
  //     round it, to be worked on inside (the owner, 2026-12-09: "make the fill 'room', and the borders 'wall' with
  //     a thickness of .2" — it had been a Building, a mass of ink: "the whole interior goes dark"); razed — what
  //     such a building becomes when it is deleted (core/town.js: razed)
  settlement: { word: "Settlement", layer: "terrain", kind: "terrain", overwrites: ["terrain"], label: "plank", base: { fill: "ward", stroke: "ink", width: 0.8 }, marker: HANDLE, things: "buildings", stamps: { icon: "feature.hut", min: 9, spacing: 1.5 },
    plan: { make: "town", lot: 0.9, block: [6, 11], street: 0.45, main: 0.8, mains: 2, skew: 0.12, gap: 0.08, side: 0.4, most: 1.7, least: 0.3, yards: 0.06, plaza: { from: 14, lots: [2, 8], per: 40 }, show: [6.5, 9.5], blocks: { show: [0.8, 2.0], fill: "stone", wash: 0.58 }, fill: "house", stroke: "ink", width: 1, square: { fill: "paper", wash: 0.55 }, promoted: { fill: "floor", border: { style: "masonry", width: 0.2 } }, razed: { fill: "lot" } } },
  // AN EMPTY LOT: ground in a town that nothing is built on. It has no ground of its own — the town's shows — only
  // a faint dotted edge, so that it can be seen and picked up again; and it clears the plan beneath it: what a building of a town leaves when it is deleted (core/town.js: razed), and
  // an area that can be drawn or stretched over a row of houses to take them away.
  lot: { word: "Empty lot", layer: "places", kind: "terrain", overwrites: ["terrain"], label: "italic", base: { stroke: "soft", width: 0.7, dash: [1.5, 3], alpha: 0.7 } },
  clearing: { word: "Clearing", layer: "terrain", kind: "terrain", overwrites: ["terrain"], base: { fill: "land" } },
  // FLOOR PLANS, in the old ink (core/plan.js): a building is a mass of ink, and a room is floor — laid on a building,
  // the ink left between the floors is the walls; drawn alone, it has a wall for its border (BORDERS.masonry)
  building: { word: "Building", layer: "places", kind: "building", overwrites: ["terrain"], label: "plank", base: { fill: "ink", stroke: "ink", width: 1 } },
  floor: { word: "Room", layer: "places", kind: "floor", overwrites: ["terrain"], label: "italic", carve: "masonry", base: { fill: "paper" } },
  // SUBTERRANEAN FLOORS & HAZARDS (TODO row 97): carved spaces that frame themselves with Dyson crosshatching on
  // subterranean sheets, and weld seamlessly where natural caverns/tunnels/corridors meet.
  flagstone: { word: "Flagstone floor", layer: "places", kind: "floor", overwrites: ["terrain", "water"], label: "italic", carve: "masonry", base: { fill: "paper" },
    cells: { kind: "grid", size: 1.5, jitter: 0.035, stroke: "faint", width: 0.65, strokeAlpha: 0.44, tones: ["land", "ward"], toneAlpha: 0.18, show: [7, 14] } },
  cavern: { word: "Natural cavern", layer: "places", kind: "floor", overwrites: ["terrain", "water"], label: "italic", carve: "rock", subterranean: true, room: false, base: { fill: "land" },
    cells: { kind: "grit", size: 1.8, stroke: "soft", strokeAlpha: 0.38, show: [6, 12] } },
  pool: { word: "Murky pool", layer: "ground", kind: "water", overwrites: ["terrain", "water"], label: "italic", carve: "rock", subterranean: true, line: false, base: { fill: "pond", stroke: "ink", width: 1.2 },
    shore: { stroke: "ink", width: 0.75, step: 4, lines: [{ at: 3.5, alpha: 0.58, every: 96, gap: 0.08 }, { at: 8, alpha: 0.42, every: 72, gap: 0.16 }, { at: 13.5, alpha: 0.28, every: 52, gap: 0.24 }], lap: { px: 0.7, every: 5.5, lag: 0.25 } } },
  magma: { word: "Magma pool", layer: "ground", kind: "hazard", overwrites: ["terrain", "water"], label: "italic", carve: "rock", subterranean: true, line: false, base: { fill: "red", wash: 0.72, under: "paper", stroke: "ink", width: 1.25 },
    shore: { stroke: "ink", width: 0.8, step: 4, lines: [{ at: 3.5, alpha: 0.58, every: 110, gap: 0.05 }, { at: 8, alpha: 0.46, every: 90, gap: 0.08 }, { at: 13, alpha: 0.36, every: 72, gap: 0.12 }, { at: 18.5, alpha: 0.26, every: 56, gap: 0.18 }], lap: { px: 0.6, every: 6.5, lag: 0.3 } } },
  chasm: { word: "Chasm / pit", layer: "ground", kind: "chasm", overwrites: ["terrain", "water"], label: "italic", carve: "rock", subterranean: true, line: false, base: { fill: "shade", wash: 0.54, under: "paper", stroke: "ink", width: 1.3 },
    inwardTicks: { every: 1.35, long: 1.25 } },
  // a flight of stairs (core/stairs.js): a floor with its treads across its long way and an arrow up it
  stairs: { word: "Stairs", layer: "places", kind: "floor", overwrites: ["terrain"], label: "italic", carve: "masonry", base: { fill: "paper" }, treads: { step: 0.3, head: 0.6, stroke: "ink", width: 0.8, mark: { tall: 0.42, along: 0.3, style: { size: 10, weight: "bold", spacing: 0.8, fill: "ink", halo: "paper" } } } }
};

// WHAT FALLS on a fill when the map is animated (core/fall.js). Making something fall on a fill is naming an entry in
// its `falls`; another thing that falls (ash, rain) is another entry here. Everything is SCREEN pixels, at every zoom:
//   layers: [{ gap, r: [least, most], speed, sway, alpha }] — a flake to every gap × gap of screen, its radius, how
//           far it falls a second, how far it wavers to either side, how strong it is. The near flakes are large,
//           few and quick; the far ones small, many and slow.
//   wind:   how far it goes along (to the right) for what it falls.
//   look:   what a flake is drawn in, FOR EVERY SHEET (icons/icons.json: palettes): { fill, stroke, width, edge } —
//           colours of that sheet; edge is how strong its outline is. Snow is white: on the pale sheet it needs an
//           edge of ink to be seen on snow, on the night sheet it is the sheet's light ink and needs none.
export const FALLS = {
  snow: { wind: 0.3, layers: [{ gap: 44, r: [1.5, 2.3], speed: 26, sway: 5, alpha: 0.95 }, { gap: 30, r: [0.8, 1.3], speed: 15, sway: 3, alpha: 0.8 }],
    look: { ink: { fill: "snow", stroke: "ink", width: 0.6, edge: 0.55 }, night: { fill: "ink" } } }
};

// INTERIORS: what stands in a building of a kind — the furniture the editor offers while one is being furnished (its
// Interior section; the owner, 2026-12-09: "'Church' would have an altar and pews etc. A 'Tavern' would have casks, a
// hearth, tables and barstools etc. 'Home' would have table kitchen etc.."). An entry is a kind of building; its
// `things` are icons, each dropped at its real size. Another kind of building is another entry. Nothing of it is
// in a map: a bed is a bed in whatever house it stands.
export const INTERIORS = {
  home: { word: "Home", things: ["furniture.table", "furniture.bench", "furniture.stool", "furniture.bed", "furniture.cot", "furniture.hearth", "furniture.oven", "furniture.cauldron", "furniture.shelf", "furniture.chest", "furniture.tub"] },
  tavern: { word: "Tavern", things: ["furniture.barrel", "furniture.hearth", "furniture.table", "furniture.table-round", "furniture.stool", "furniture.bench", "furniture.counter", "furniture.shelf", "furniture.cauldron", "furniture.bed"] },
  church: { word: "Church", things: ["furniture.altar", "furniture.pew", "furniture.bench", "furniture.desk", "furniture.shelf", "furniture.chest", "plan.pillar"] },
  smithy: { word: "Smithy", things: ["furniture.forge", "furniture.anvil", "furniture.workbench", "furniture.rack", "furniture.tub", "furniture.barrel", "furniture.chest"] },
  shop: { word: "Shop", things: ["furniture.counter", "furniture.shelf", "furniture.table", "furniture.stool", "furniture.desk", "furniture.chest", "furniture.barrel"] },
  stable: { word: "Stable", things: ["furniture.stall", "furniture.rack", "furniture.barrel", "furniture.bench", "furniture.chest", "furniture.cot"] },
  jail: { word: "Jail", things: ["furniture.cell", "furniture.bars", "furniture.cot", "furniture.desk", "furniture.rack", "furniture.bench", "furniture.chest", "furniture.stool", "furniture.table", "plan.door"] },
  townhall: { word: "Town hall", things: ["furniture.podium", "furniture.council", "furniture.pew", "furniture.bench", "furniture.desk", "furniture.bookcase", "furniture.chest", "plan.pillar"] },
  barracks: { word: "Barracks", things: ["furniture.bunk", "furniture.cot", "furniture.rack", "furniture.chest", "furniture.table", "furniture.bench", "furniture.hearth", "furniture.barrel", "furniture.desk"] },
  warehouse: { word: "Warehouse", things: ["furniture.pallet", "furniture.crate", "furniture.barrel", "furniture.shelf", "furniture.chest", "furniture.desk", "furniture.workbench", "plan.pillar"] },
  library: { word: "Library", things: ["furniture.bookcase", "furniture.lectern", "furniture.desk", "furniture.table", "furniture.stool", "furniture.bench", "furniture.shelf", "plan.pillar"] },
  bank: { word: "Bank", things: ["furniture.teller", "furniture.safe", "plan.vault", "furniture.bars", "furniture.counter", "furniture.desk", "furniture.chest", "furniture.bench", "plan.pillar"] },
  undercroft: { word: "Undercroft", things: ["dungeon.rubble", "dungeon.brazier", "dungeon.campfire", "dungeon.sarcophagus", "plan.pillar", "furniture.barrel", "furniture.crate", "furniture.chest", "furniture.table", "furniture.rack", "dungeon.grate"] },
  cavern: { word: "Cavern", things: ["dungeon.stalagmite", "dungeon.boulder", "dungeon.rubble", "dungeon.mushrooms", "dungeon.crystals", "dungeon.campfire", "dungeon.rapids"] },
  crypt: { word: "Crypt", things: ["dungeon.sarcophagus", "furniture.altar", "dungeon.brazier", "plan.pillar", "plan.loculus", "furniture.chest", "dungeon.rubble"] },
  mine: { word: "Mine", things: ["plan.pillar", "furniture.crate", "furniture.barrel", "dungeon.rubble", "dungeon.boulder", "furniture.workbench", "furniture.anvil", "dungeon.brazier", "dungeon.shaft", "dungeon.campfire"] }
};

// PLACES: a settlement dropped ready-made, at the footprint its number of buildings needs (core/places.js) — so a
// village is not drawn the size of a metropolis by mistake. It is only where the polygon starts: reshape it after.
//   buildings: how many it is dropped with; range: what the name allows; points: the corners of its outline.
export const PLACES = {
  settlement: { word: "Settlement", note: "5 buildings", fill: "settlement", buildings: 5, range: [4, 6], points: 6 },
  village: { word: "Village", note: "5–20 buildings", fill: "settlement", buildings: 12, range: [5, 20], points: 8 },
  town: { word: "Town", note: "20–50 buildings", fill: "settlement", buildings: 35, range: [20, 50], points: 10 },
  city: { word: "City", note: "50–100 buildings", fill: "settlement", buildings: 75, range: [50, 100], points: 12 }
};

// solid: it is not a SIGN for the thing but the thing itself, in plan: drawn at its real width at every zoom, with
//        square corners (a building's wall). real: the width one is given, in metres, whatever zoom it is drawn at.
// straight: a new one is laid straight from point to point unless its author chooses otherwise (editor/edges.js): a
//        building's wall. Without it a style runs as the author last chose.
// pace:  it is a way to TRAVEL along (core/roads.js), at this share of a road's speed. A line without one (a river, a
//        wall) is not travelled.
// real:  its REAL width in metres, whatever zoom it was drawn at (a road is a cart road, a building's wall a wall):
//        what it is when its author has not said a width. Without one a style is as wide as its ink looked at the
//        zoom it was drawn at (width × scale: a pen's line, a row of trees).
// sign:  with `real` — far out, where the real thing would be nothing, it is a SIGN: its line of ink at the weight
//        of the zoom it was drawn at, and closer never wider than this many pixels, until the thing itself is wider
//        (the owner, 2026-12-08: "The closer we get to something the more accurate it should be. It's ok if it
//        looks crazy thick at the world level, at that point it's just an indication.")
// A line's style. Ink: { stroke, width, dash } in sheet units. Every line has a kind and the kinds it clears beneath it,
// as an area has: a road raised above a forest clears the trees along itself, and a bridge the waves under it.
// body: the FILLS entry the line IS when it is seen close enough to have a width (a river is water, a road is paved
//       ground, a wall is a mass of ink): it is then drawn as that fill is — its wash as wide as the line, its edge,
//       its ripples, its stamps (core/stroke.js). Without one a line is a SIGN only, and fades out seen close.
// TRAVEL (core/roads.js): how a party gets about. modes: how fast each goes on a ROAD, in kilometres an hour, and how
// many hours of going make a day. rough: the share of that speed across country, off every way. join: how near, in
// sheet units of the zoom a way was drawn at, its end must be drawn to another way to be joined to it. hops: from the
// end of a way that stops short of the others, how many of the nearest of them a party may walk across to.
export const TRAVEL = {
  rough: 0.5, join: 6, hops: 3,
  modes: { foot: { word: "on foot", kmh: 4.8, day: 8 }, horse: { word: "on horseback", kmh: 8, day: 8 } }
};
export const LINES = {
  // water has a real width too (the owner, 2026-12-08: "give rivers and streams a real width too"): a river you
  // would need a bridge or a ferry for, a stream you could wade — Claude's numbers; the card's Width says another
  river: { word: "River", layer: "ways", kind: "way", overwrites: ["terrain", "water"], stroke: "faint", width: 2.4, body: "water", real: 25, sign: 3 },
  stream: { word: "Stream", layer: "ways", kind: "way", overwrites: ["terrain", "water"], stroke: "faint", width: 1.1, body: "water", real: 3, sign: 1.6 },
  road: { word: "Road", layer: "ways", kind: "way", overwrites: ["terrain", "water"], stroke: "ink", width: 1.1, dash: [4, 3], pace: 1, body: "paved", real: 6, sign: 3 },
  // a road set with stones (the owner, 2026-12-08): a road in everything — its width, its pace, its sign — but its
  // ground, which is cobbles, and its line of ink far out, whose dashes are long: a made road
  cobblestone: { word: "Cobbled road", layer: "ways", kind: "way", overwrites: ["terrain", "water"], stroke: "ink", width: 1.1, dash: [9, 2.5], pace: 1, body: "cobbles", real: 6, sign: 3 },
  track: { word: "Track", layer: "ways", kind: "way", overwrites: ["terrain", "water"], stroke: "ink", width: 0.8, dash: [1.5, 3], pace: 0.75, body: "dirt", real: 2, sign: 2.2 },
  wall: { word: "Wall", layer: "ways", kind: "way", overwrites: ["terrain", "water"], stroke: "ink", width: 2.6, body: "building", real: 2.5, sign: 2.6 },
  masonry: { word: "Masonry (a building's wall)", layer: "places", kind: "way", overwrites: ["terrain", "water"], stroke: "ink", width: 2.6, solid: true, real: 0.2, straight: true },
  // PENS (TODO row 17): plain ink, for whatever the stamps do not cover — a cliff, a border, a crack in the ice. A
  // pen clears nothing: it is drawn ON the country. Its kind, "ink", is no part of what the country is at a point
  // (core/environment.js) — but a cliff is a thing of the country, as a wall is.
  //   ticks: { every, long } — hachures off one side of it (the left of the way it was drawn; round an area, the
  //   outside), every so many sheet units, so long
  pen: { word: "Pen", layer: "ways", kind: "ink", overwrites: [], stroke: "ink", width: 1.1, pen: true },
  penFine: { word: "Fine pen", layer: "ways", kind: "ink", overwrites: [], stroke: "ink", width: 0.6, pen: true },
  penBold: { word: "Bold pen", layer: "ways", kind: "ink", overwrites: [], stroke: "ink", width: 2.2, pen: true },
  dashed: { word: "Dashed line", layer: "ways", kind: "ink", overwrites: [], stroke: "ink", width: 1.1, dash: [5, 3.5], pen: true },
  dotted: { word: "Dotted line (a border)", layer: "ways", kind: "ink", overwrites: [], stroke: "ink", width: 1.7, dash: [0.01, 3.6], pen: true },
  cliff: { word: "Cliff", layer: "ways", kind: "way", overwrites: [], stroke: "ink", width: 1.2, ticks: { every: 2.6, long: 3.6 }, pen: true },
  // SUBTERRANEAN PASSAGES, LEDGES & BRIDGES (TODO row 97): carved passages paint their outer walls in `carve` and
  // their floor in `base`, so crossing tunnels, corridors, and caverns weld seamlessly with zero blocking walls.
  corridor: { word: "Masonry corridor", layer: "places", kind: "floor", overwrites: ["terrain", "water"], stroke: "ink", width: 2.2, body: "flagstone", carve: "masonry", subterranean: true, real: 3, straight: true, sign: 2.6 },
  tunnel: { word: "Cave tunnel", layer: "places", kind: "floor", overwrites: ["terrain", "water"], stroke: "ink", width: 2.0, body: "cavern", carve: "rock", subterranean: true, real: 2.2, sign: 2.2 },
  ledge: { word: "Rock ledge", layer: "ways", kind: "way", overwrites: [], stroke: "ink", width: 1.2, real: 0.4, ticks: { every: 1.4, long: 1.3 } },
  bridge: { word: "Underground bridge", layer: "ways", kind: "way", overwrites: ["water"], stroke: "ink", width: 2.2, real: 2.4, sign: 2.4, pace: 1, bridge: true },
  // ROWS (TODO row 23): an icon of a real size laid evenly along the line and turned with it — the two rows of
  // pillars down a hall, the niches along a crypt's wall. Not a scatter (a line of trees is that): every one is in
  // its place.
  //   row: { icon, every, ends } — the icon; metres from one to the next, about (the line is cut into whole
  //        stretches); ends: one stands at each end of the line and the rest between (pillars) — else one stands
  //        in the middle of every stretch, clear of the ends (niches). Turned with the line, the icon's +y (its
  //        inside) is to the RIGHT of the way the line was drawn: Flip, on its card, turns it over.
  //   real: how wide the line is when its icons are their true size, in metres. Made wider, the row is scaled as
  //        one: larger pillars, further apart.
  pillars: { word: "Pillars (a row)", layer: "places", kind: "ink", overwrites: [], width: 2.6, real: 0.6, row: { icon: "plan.pillar", every: 3, ends: true } },
  loculi: { word: "Loculi (burial niches along a wall)", layer: "places", kind: "ink", overwrites: [], width: 2.6, real: 3.2, row: { icon: "plan.loculus", every: 3 } }
};
// the pens: what the Pen tool draws with
export const PENS = Object.fromEntries(Object.entries(LINES).filter(([, style]) => style.pen));
// Anything an area is flooded with can be laid along a line: a line of trees, a ridge of mountains. It blends with
// what is beneath it. { fill } names the FILLS entry whose stamps it uses; width is the band, in sheet units.
for (const [id, f] of Object.entries(FILLS)) if (f.stamps && f.line !== false) LINES[id] = { word: f.word, layer: f.layer, kind: f.kind, overwrites: [], fill: id, width: 26 };

// What a BORDER may be — an area's, round the outside of its outline; a line's, along both its sides: any line style,
// and those that are only ever a border.
//   none:  a border of NOTHING (the owner, 2026-12-08: a river's bank — "though I'd just call it 'none'"). It has a
//          width and draws nothing: the ground is kept clear that far out — of whatever its area or line clears
//          beneath itself (the houses of a town, the trees of a wood).
//   open:  its far side is open — no bank there, no ripples, its wash thins out, its stamps need not keep off it
//   under: it lies beneath everything on the map (drawn before any area; whatever clears its kind clears its stamps,
//          in any order) — an ocean round one island does not flood the next
//   width: what a new one is given, in pixels at the zoom it is made at
export const BORDERS = {
  none: { word: "None", layer: "ways", kind: "ink", overwrites: [], width: 12 },
  ...LINES,
  ocean: { word: "Ocean", layer: "ground", kind: "water", overwrites: ["terrain"], body: "water", open: true, under: true, width: 70 }
};

// A name's STYLE: its letters, and its back — the parchment under it: "plank" (nailed to the map at its corners),
// "slip" (the same parchment, not nailed) or "banner" (a ribbon with swallow tails), all from TnD_Maps; none: the name is written on the ground with a halo.
// A style is called by its LOOK, not by one use of it: a plank names a town, a tavern or a tomb.
// FOUR, since format 12 (the owner, 2026-12-09: "We don't need the various sizes for the label styles, we can just scale
// up the object (or down) — reduce choices down to plank, banner, slip of parchment, Italic"). How large a label is, is
// its own `scale`: pull a grip of its box. What the styles before were, and what each became: core/doc.js, LABELS_WERE.
export const LABELS = {
  plank: { word: "Plank", size: 12.5, spacing: 1, fill: "ink", back: "plank" },
  banner: { word: "Banner", size: 12.5, spacing: 0.6, fill: "ink", back: "banner" },
  slip: { word: "Slip of parchment", size: 12.5, spacing: 0.6, fill: "ink", back: "slip" },
  italic: { word: "Italic", size: 12, italic: true, spacing: 1, fill: "ink", halo: "paper" }
};
// What a plank or a banner WEARS, by palette: it is parchment laid ON the map, so it has colours of its own. On the
// night sheet a slip is light with dark letters. { fill: the parchment, ink: letters, outline and nails, soft: quiet
// letters and a ribbon's folds } — palette colour names.
export const SLIP_WEAR = {
  ink: { fill: "snow", ink: "ink", soft: "soft" },
  night: { fill: "ink", ink: "paper", soft: "stone" }
};

// The toggleable groups. "Layer" means only this; how areas stack is their `order`.
export const LAYERS = [
  { id: "ground", name: "Land & water" },
  { id: "terrain", name: "Terrain" },
  { id: "ways", name: "Rivers & roads" },
  { id: "places", name: "Places & icons" },
  { id: "labels", name: "Labels" },
  { id: "lore", name: "Lore regions", gm: true },
  { id: "notes", name: "GM notes", gm: true }
];

// LORE (TODO row 12): what a REGION is for the story. A region lies over the country and says what applies there.
//   word: what it is called; colour: the TINTS entry it is tinted with when nothing else is chosen;
//   overwrites: the lore kinds it clears from the regions BENEATH it when nothing else is said (regions blend unless
//   one says otherwise: a safe zone in a haunted wood is safe from the wood's encounters).
export const LORE = {
  territory: { word: "Territory", colour: "blue", overwrites: [] },
  encounter: { word: "Encounter zone", colour: "crimson", overwrites: [] },
  hazard: { word: "Hazard", colour: "amber", overwrites: [] },
  plot: { word: "Plot", colour: "violet", overwrites: [] },
  safe: { word: "Safe zone", colour: "green", overwrites: ["encounter"] }
};
// The colours a region may be tinted. They are not the sheet's inks (the palettes in icons/icons.json): each is said
// for every sheet here — { word, ink, night } — and is always laid on highly transparent.
export const TINTS = {
  crimson: { word: "Crimson", ink: "#a3271c", night: "#e5735f" },
  amber: { word: "Amber", ink: "#b9770e", night: "#e2ab4f" },
  green: { word: "Green", ink: "#3f7d3a", night: "#7fc27a" },
  teal: { word: "Teal", ink: "#1f7f7a", night: "#5fc4bd" },
  blue: { word: "Blue", ink: "#2f5fa8", night: "#7ba6e8" },
  violet: { word: "Violet", ink: "#6d3fa0", night: "#b08ae0" },
  grey: { word: "Grey", ink: "#5c5c5c", night: "#a8a8a8" }
};

// MARKERS (TODO row 13): what a placed icon is FOR when it is more than a picture — the party, an NPC, a note, a thing
// (a chest, a lever, a trap). A marker is a PIN: it is never drawn smaller than `px` pixels on screen, so it is found
// on a map of a kingdom; close in it is its real size.
//   word: what one is called; icon: what a new one shows; px: its pin, the least it is on screen;
//   size: a new one's real size, its longest side in metres; layer: the layer a new one goes on;
//   states: the STATES one is offered (what can happen to it).
export const MARKERS = {
  party: { word: "The party", icon: "marker.party", px: 30, size: 2, layer: "places", states: [] },
  npc: { word: "NPC", icon: "marker.person", px: 24, size: 2, layer: "places", states: ["dead"] },
  note: { word: "Note", icon: "marker.note", px: 22, size: 2, layer: "notes", states: [] },
  thing: { word: "Thing", icon: "marker.chest", px: 22, size: 1.5, layer: "places", states: ["open", "locked", "burned"] },
  // GM-only scene viewpoint (row 79): establishes position & orientation for Nano Banana 3 renders; never shown to players or fed into narrative.
  camera: { word: "Camera", icon: "marker.camera", px: 24, size: 1.5, layer: "notes", states: [], nonNarrative: true }
};

// STATES (TODO row 15): what can have HAPPENED to a thing in the game (core/states.js). A thing's `state` holds the
// ones that are so. Which of them a type's things are offered, and how a thing in one is drawn, is the type's row.
//   word: what it is called; done: what the session log says of a thing when it comes ("Old Marta is dead."),
//   undone: when it goes.
export const STATES = {
  visited: { word: "Visited", done: "has been visited", undone: "is no longer marked as visited" },
  burned: { word: "Burned", done: "has burned", undone: "is no longer burned" },
  dead: { word: "Dead", done: "is dead", undone: "is not dead after all" },
  open: { word: "Open", done: "is open", undone: "is shut" },
  locked: { word: "Locked", done: "is locked", undone: "is unlocked" },
  barred: { word: "Barred", done: "is barred", undone: "is no longer barred" },
  secret: { word: "Secret", done: "is hidden", undone: "has been found", gm: true }   // gm: a thing in this state is not in the players' copy (core/share.js)
};

// ICON LOOKS: the icon a placed icon is DRAWN as when something has happened to it — a door that is open, locked,
// barred or secret (TODO row 16). icon → { state: the icon it is then drawn as }, the first state it is in, in the
// order written here. It is drawn at the scale of its own icon, so a door stays the door's size. A placed icon of
// such an icon is offered these states.
export const ICON_LOOKS = {
  "plan.door": { secret: "plan.door-secret", barred: "plan.door-barred", locked: "plan.door-locked", open: "plan.door-open" }
};

// LINK WORDS (TODO row 14): the words a link is OFFERED with — the way there (`word`: what is written on the thing it
// is from) and the way back (`back`: on the thing it is to). A link stores its own words (core/links.js), so these
// are a list to pick from and not part of the format: any words may be typed, and an entry may change.
export const LINK_WORDS = {
  opens: { word: "opens", back: "opened by" },
  locks: { word: "locks", back: "locked by" },
  key: { word: "is the key to", back: "unlocked with" },
  leads: { word: "leads to", back: "reached from" },
  triggers: { word: "triggers", back: "triggered by" },
  holds: { word: "holds", back: "held in" },
  guards: { word: "guards", back: "guarded by" },
  owns: { word: "owns", back: "owned by" },
  serves: { word: "serves", back: "served by" },
  knows: { word: "knows", back: "known to" },
  seeks: { word: "is looking for", back: "sought by" }
};
