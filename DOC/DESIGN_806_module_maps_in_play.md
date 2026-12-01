# A module's map in play (#806, the game side): design

Status: **steps 0 to 3 of 5 built on 2026-11-30, behind a switch that is off** (owner: "run steps 0,1,2", then "Start step 3"; game v1.1521, Designer v0.93, TnD Maps 0.30.0). Steps 4 and 5 are not built. Sections 17 and 19 say what was built and where it left this design; section 18 is step 3's review before code. The design itself was written the same day. The owner ruled its two questions the same day (section 16): a declared mine is shown room by room, and a place the party has only heard of is shown where it lies. The owner asked for it ("Write the design") after the Designer side was built, reviewed and run once on a real model. The Designer side is [DESIGN_806_module_maps.md](DESIGN_806_module_maps.md). The rulings this design follows are in [the pros and cons](Research/Pregenerated_Maps_Pros_Cons.html), section 10.

This is drift-surface work. It touches the GM's prompt, the map's write path, the place identity layer and the save format. So this document carries its own critical review (section 12) and the proof each step owes (section 13).

## In one paragraph

At Begin the game finds an approved map in the blueprint and copies it into the campaign. No model is called. The map lays out the region and every declared place before turn 1, and the player sees none of it yet. Each turn the GM is told what the map says about the place the party stands in: its ways out, its things, and where each lies. The GM narrates to that. A declared thing reaches the player's map when the story shows it, and it appears where the map has it. Anything the GM creates on its own is placed by today's rules, beside what the module declared.

## What is already ruled (owner, 2026-11-29)

1. **A blueprint with no approved map plays story-led, as today.** Begin never waits or fails on the map.
2. **The module carries its seed.** Every campaign of a module gets the drawing the author approved.
3. **Two stores, one door.** The module's map lives in its own store. The player's store stays "everything here is known". A declared thing crosses over only by a disclosure.
4. **Hidden until the story reveals it.** The layout gives no hint: an undisclosed hall is plain forest, or an ordinary nameless house.
5. **The GM is told the local layout only:** the place the party stands in and its ways out. Never the whole world.
6. **The map is the authority.** The GM narrates to it. A tag that contradicts it is a GM slip: one engine note on the next turn, capped per thing, and nothing on the map moves.
7. **Reveal by handle.** An exact name is the fallback, in this place only. A miss leaves one thing of the story's and one thing still hidden, never a wrong position.
8. **One record, one placing rule.** Once revealed, a declared thing is an ordinary record on the player's map. Declared things take their spots first, hidden ones included.
9. **An author's mark** ("seen on arrival", "commonly known") reveals without the GM. A drafted map never carries one.
10. **Say it, leave room, measure.** The GM is told the list is not everything that is here. Every sheet has room for what the story adds.
11. **New campaigns only.** A campaign already in play stays exactly as it is.

Ruled on this design, 2026-11-30:

12. **A declared mine or dungeon is shown room by room,** as the story shows it.
13. **A declared place the party has only heard of is shown on the region where it lies.** This settles a question open since 2026-11-16, for declared places. A place the story creates is still drawn only when visited: nobody knows where it lies before that.
14. **The GM is told where the other declared places lie** (owner: "Yes, allow it"). One line of names and directions, never their things. It goes one line beyond ruling 5, on purpose: without it, hearsay would point one way and the region another.

## Scope

**In this design**

- Begin: reading the map, and what is said when it is not used.
- The module's store in the campaign, and the save format.
- What the player sees: the region, the sheets, what is hidden.
- How a declared thing is revealed.
- What the GM is told, and what happens when the GM contradicts the map.
- Places the module puts inside other places.
- What the map library must add.
- The review, the tests and the order of the build.

**Not in this design**

- Freeform campaigns, the street form of a settlement, a keyed building.
- Adopting a campaign in play.
- The cached half of the prompt. The owner parked it; the local-only block stays in the half that is not cached.

## 1. Begin

**Where.** `applyBlueprint` (game.js) hands the blueprint to one new function before the public map is created. That function accepts the map or says why not.

**The map is accepted only when all of these hold**

- The format number is one this build knows.
- `ModuleMap.state(blueprint)` says `approved`: the stamp matches the facts, the seed, the starting place and the region's name, and the checker finds no problem.
- `ModuleMapLayout.plan(blueprint)` lays it out and the starting place is on it.

**When it is accepted**

- A detached copy of the facts goes into the campaign (section 2).
- The plan is computed once. The spot of every set world place is kept.
- What the module says is inside what is filed (section 7).
- The Console says one line: how many places are on the map, and which are not. Example: "This campaign uses the module's map. 9 of 10 places are on it. Not on it: The Willow Mother's Bower (it stays story-led)."

**When it is not accepted**

- No map at all: nothing is said. This is today's game.
- An unapproved or stale map, an unknown format, a layout that fails: the Console says which, in words, and the campaign plays story-led.
- Any error inside the function is caught, said, and leaves a story-led campaign. Begin cannot fail on the map.

**Cost.** No model request. One layout of the region (measured in step 1; expected well under a second).

**A campaign keeps the map it began with.** A blueprint republished with a new map changes nothing for a campaign in play.

## 2. The module's store

One new record in the campaign, `worldState.atlas.module`. Absent means story-led.

| Field | What it holds | Written |
|---|---|---|
| `v` | The store's format number | Begin |
| `map` | The facts as approved: places, ways, things, the region, the seed. Quotes included, so the stamp can be recomputed | Begin |
| `start`, `title` | Where the module starts, and the name on the region. Both move the drawing | Begin |
| `stamp` | The approval stamp of what was copied | Begin |
| `lib` | The map library's version at Begin | Begin |
| `spots` | Where the layout set each world place on the region, by the place's id | Begin |
| `slips` | How many times the GM was corrected about each thing, and a total | A correction |

**Rules of the store**

- **One file reads it.** A new file owns the record. No other file names the field. A test derived from the code fails when another does.
- **Two kinds of export.** The GM's lines, which may hold hidden names, have exactly one caller: the GM's block. Every other export is safe for the player: it never returns the name of a hidden thing. A test plants a secret name and scans the output of every safe export.
- **The facts never change after Begin.** Only `slips` is written in play.
- **Whether a declared thing is on the player's map is not stored here.** It is read from the player's record itself (section 4), so the two can never disagree.
- **Size.** The Silence Between Leaves adds about 6 KB to the campaign. It is bounded by the blueprint's own size limit and the checker's caps (8 things a place, 24 chambers a cave).
- **Not stored:** any drawing, any recipe, any position inside a sheet. They are derived at every read, as today.

**The load door.** The store joins the campaign's existing load check. A store whose stamp no longer matches its facts, or whose shape is wrong, is set aside with its reason and the campaign plays story-led from there.

## 3. What the player sees

The player's map keeps its three parts: the region, a sheet per visited place, and the cards. Every one of them still reads only the player's record. What changes is where a declared place or thing appears once it is known.

**The region**

- It is drawn from the module's seed and the module's ground (landmass, relief, moisture), and bears the module's name for it.
- A declared place appears at the spot the layout gave it, when the party first visits it or first hears of it (see "Places the party has only heard of" below). Not before.
- Every declared spot is reserved, shown or not. A place the story creates is never set on one.
- A place the story creates is set by today's rule: in the direction travelled, on fitting ground, beside the last place when no direction is stated.
- A way between two declared places has the direction the map has. It is drawn when the party has travelled it, as today.
- The fog is today's: the ground near visited places and travelled ways.

**A declared place's sheet**

- It is drawn as what the module says it is: its kind, its ground, its form. Nothing is asked of the story.
- Its exits: the ways the party has travelled, and the declared ways that are on the player's map (shown by the story, or marked as known by the author).
- Its things: only those on the player's map.
- **Nothing drawn ever moves.** Declared things are placed first, in the map's order, shown or hidden. The story's things come after, in the order disclosed. So a reveal changes no position, and a new thing of the story's never takes a reserved spot.
- A hidden thing leaves no mark and no label. In a building its room is an ordinary nameless room.
- A place the module puts inside open country (Reedglass Keep in the marsh) is a mark on the parent's sheet. It is hidden like any thing until the story shows it or the party enters it.

**A declared mine or dungeon** (a keyed cave) is shown room by room (ruled 2026-11-30). A chamber or entrance is drawn once it is on the player's map, and a passage once both its ends are. On first entry with nothing revealed the sheet is the title and blank paper.

**Places the party has only heard of** (ruled 2026-11-30: shown where it lies).

- **What makes a declared place heard of.** One of three things. The author marked a way to it, or a thing in it, as commonly known. Or a declared way to it is on the player's map. Or a record on the player's map bears its exact name: an innkeeper spoke of it, a signpost named it.
- **Nothing is stored for it.** Heard of is read at every draw from the facts, the player's record and the visits. It cannot fall out of step with them.
- **On the region:** its mark and its name at its real spot, drawn as heard of, on blank paper. The ground around it is not revealed. A declared way to it that is on the player's map is drawn as heard of too.
- **Its card** says it is heard of and not visited, and how the party came to hear of it. It has no sheet to open.
- **When the party goes there** it becomes a visited place at the same spot. Nothing moves.
- **Only places of the world.** A place the module puts inside another is a mark on its parent's sheet, shown like any thing.
- **Only declared places.** A place the story creates has no position until the party travels there.
- **Where the name is spoken from.** The record that names the place is filed where the party stands, with the direction the map has from there. So the sheet and the region agree.

**Cards, notes, the plaque, the place list.** Unchanged. None of them reads the module's store.

**What a player notices on turn 1, with no author's marks:** a region with the module's name and ground, and the starting place drawn as its declared kind. Nothing else.

## 4. How a declared thing is revealed

A declared thing, way, or place inside another reaches the player's map in one of three ways.

| Way | Who | Example |
|---|---|---|
| By handle | The GM | `[MAP_REVEAL:m19|the public court|NW|observed]` |
| By its exact name, in its own place | The GM's `new` disclosure, the reader of the narration, an `[EXIT:]` | `[MAP_REVEAL:new|public court|N|observed]` in The Ironwood Heart |
| By the author's mark | The engine | "Mossy stones" marked "seen on arrival": filed when the party first stands in the clearing |

**One step, before the one door.** All three pass through one new step, and then through the player's record's own writer (`MapKnowledge.prepare`), which is unchanged. Today three places call that writer: the turn's commit, the reader of the narration, and the direction ask. All three go through the step. A test derived from the code fails on a call that goes round it.

**What the step does with a disclosure that names a declared thing**

- **The position is the map's.** Whatever direction the disclosure states, the record is filed with the map's.
- **The name is the story's.** A hall may be revealed as "a hut" and named later. The module's name is not put on the player's map by the engine. The exception is an author's mark: the author said the thing is known, so its declared name is used.
- **The link is the record's own provenance.** The player's record already keeps, for every entry, a private note of who put it there. The step writes the declared thing's id into that note, and writes it again on every later change to the record. That note is never shown to the player. So there is no second table to fall out of step with the record, and a checkpoint or a failed save cannot separate them. Apart from that note the record is an ordinary one: its card, its note and its place on the sheet work as for any other.
- **The note cannot be forged.** A directive the GM writes cannot claim to be a declared thing: the step clears that field on everything it did not link itself.
- **The handle never changes.** The GM is always shown the declared handle (`m19`), before and after the reveal. The engine turns it into the record's own id at this step. The player's record keeps its present format, so no existing campaign's map store changes.

**This place only.** A handle or a name is looked up among the things of the place the tag stands in. Nothing is looked up beside or beneath it, and no match is remembered. A handle used in the wrong place is refused and said in the Console, as an unknown handle is today.

**Names are folded as the map's names already are:** case, a leading "the", "a" or "an", and punctuation. Nothing looser. "The king's court" is not "the public court": it becomes a thing of the story's, and the declared court stays hidden.

**The author's marks**

- **Seen on arrival:** filed as observed the first time the party stands in the thing's place. At Begin for the starting place.
- **Commonly known:** known from turn 1, as the mark says. A commonly known way puts both its ends on the region from turn 1, as heard of. A commonly known thing puts its place there the same way; the thing itself is on its place's sheet when the party first arrives. At the starting place a commonly known thing is filed at Begin.
- **A way seen on arrival** is shown as an exit when the party stands at either end. Its far end is then heard of.
- An engine-made reveal is marked as the module's in the record's private provenance, as the map's own direction ask is today. It writes no line into the story. The Console says what the map gained.

## 5. What the GM is told

**Where.** With the map block that already rides every turn of a public-map campaign, in the half of the prompt that is not cached. Table Talk never gets it: it reads the player's block, which is a different function.

**What.** Only the place the party stands in.

```
MODULE MAP (the map this module was published with). What it lists is fact, and so is where each thing lies.
You stand in The Boundary Clearing: open country, heath.
Ways out: m11 The Ironwood Heart, W. m12 The Twilight Marsh, E. m13 The Old Mine Road, N. m14 The Waystone Arch, S.
Here: m16 Mossy stones, NE (not on the player's map yet).
This is what the module declares, not everything that is here. You may still create places and things of your own.
```

In a mine it lists the ways in and what joins what:

```
You stand in The Down Below: a cave.
Ways in: m22 cart entrance (on the player's map). m23 marsh drainage culvert. m24 forest ventilation stair.
Inside: m25 central haulage chamber, joined to m22, m23, m24, m8 The Iron Cells, m9 The Counterfeit Workshop, m26 Grist's hall.
```

**Where the other declared places lie.** One more line, which follows from the ruling on heard-of places:

```
Elsewhere on this map, from here: The Down Below, NE.
```

It names the declared places of the world that are not a way out of this one, with the direction from here. Names and directions only, never their things. Without it an innkeeper could only guess where the marsh lies, and the region would then show it somewhere else. It is capped at the twelve nearest. This goes one line beyond "the place the party stands in and its ways out". The owner allowed it on 2026-11-30.

**One handle for one thing.** Today's block lists what the player knows, each with a handle. In a GM turn of a campaign with a module map, a record that is a declared thing is left out of that list and appears in the module's list, under its declared handle, marked as on the player's map. The lines about a direction still owed and about a crowded sheet count only the story's things.

**Every declared way has a direction for the GM.** Where the module's text states none, the GM is given the direction the layout drew. The owner ruled that positions the layout chose are fact once approved.

**The standing rule, in a campaign with a module map.** Today's rules open with "a generated layout never overrules the story". In a campaign with a module map that sentence is replaced:

```
THE MODULE'S MAP IS THE AUTHORITY for what it lists: narrate to it, and never state another direction for a listed thing or way. For everything else the story decides, as before.
A listed thing is not on the player's map until the story shows it. On the turn the party first sees it, or is first told of it, write [MAP_REVEAL:<its handle>|the name the party learns|<its direction>|observed], or reported for hearsay. Do not reveal what the party cannot yet know, and keep it out of the narration and the buttons until then.
```

**Size.** A cap in characters (1,600 to start), cut at a line, with the cut said in the block. The examples above are 400 to 600 characters. The rule is about 600. Both ride only campaigns that have a module map.

**What does not change**

- The cached half of the prompt. Byte for byte.
- Any prompt of a campaign without a module map. Byte for byte.
- The tag's grammar. `MAP_REVEAL` gains a second kind of handle and nothing else.

**A known limit: the turn of arrival.** The GM sees a place's layout from the turn after the party arrives. The arrival itself is narrated from the module's paragraph, as today. If the GM reveals a declared thing on that turn with its own direction, the record still takes the map's, and the GM is corrected once (section 6). The owner ruled local only; this is the first thing to measure in real play.

## 6. When the GM contradicts the map

**What counts as a slip.** A tag that states a direction for a declared thing or way, other than the map's. `unknown` is not a slip: the map fills it in. Prose with no tag is not policed.

**What happens**

- The record is filed with the map's direction. Nothing moves.
- On the next turn one engine note says so: "Map correction: you placed the public court to the north. This module's map has it to the northwest, and it stays there. Narrate to the map." It rides the channel the name-slip note uses today.
- At most two notes for one thing. After that the Console says the GM keeps placing it elsewhere, and no more notes are sent.
- Each slip is counted in the store. The count is how the ruling "measure" is kept: slips per campaign are read from real saves.

**The story's own things are untouched.** The GM is their author, and its first statement is the fact, as today.

## 7. Places the module puts inside other places

**Today** every blueprint location is filed as a place of the world. The Iron Cells are filed beside the Down Below, not inside it.

**With a module map,** Begin files what the map says: each place with an `inside` is moved under its parent, through the identity layer's own function for that (`locReparent`). That function already exists for the map repair tool; it records what it did.

**What follows from that, with today's code**

- The GM's geography lists the place under its parent.
- `[SUBLOCATION:The Iron Cells]` from the Down Below arrives at the declared place.
- `[LOCATION:The Iron Cells]` from the Down Below is refused as a twin, with today's note to the GM.

**What must be defined and tested first:** `[LOCATION:The Iron Cells]` from somewhere else. The intended rule: the party arrives at the parent with the inner place as its sub-location. Today's behaviour for a moved place named this way is not verified. The first task of step 1 is a failing test for each declared inner place, from each neighbour. If today's code does something else, that is a finding to rule on before anything is built on it.

**Finding the declared place the party stands in.** By name, through the identity layer, however the story filed it. Declared names are unique: the checker refuses a location named twice.

## 8. What stops being asked

| Request today | With a module map |
|---|---|
| The ground of the place the party stands in | Not asked for a declared place. Asked as today for a place the story creates |
| The direction of a thing the map can only list | Never owed for a declared thing: it has the map's. Asked as today for the story's things |
| Reading discoveries from the narration | Unchanged. It is also the second way a declared thing is revealed (section 4) |

A place the module declares but the layout could not set (no way back to the start) is story-led in every respect, as the checker's warning says.

## 9. The map library and the layout

**The library (TnD Maps, a small release).** One addition, the same on every sheet the story draws:

- **A thing may be hidden.** The caller lists ids. A hidden thing is placed like any other, so everything after it stands where it would. Then it is left out: no mark, no label, no track to a hidden exit, no entry in the document's lists. In a cave or a building its chamber stays as an ordinary nameless one.
- **What it must give:** the document with a hidden set is the full document minus those things. Nothing else differs. That is the library's own test.

- **A place on the region may be heard of.** It is drawn as heard of, and its mark and name show over the fog while the ground around it stays blank. So does a way to it.

The fog by rooms that a mine needs already exists (a list of room and passage ids).

**The layout (Designer side, before the game reads it)**

- **A way with no stated direction takes the direction the region drew** as its exit on both places' sheets. Today it takes a default edge, which can disagree with the region. This changes some approved drawings, so it comes first, and the owner approves the module's map again after it.
- **"The player, on arrival" in the Designer becomes the game's own function.** The author then sees what the player gets on turn 1, from the code the game runs.
- **The checker warns for an entrance that leads nowhere stated.** With `leads`, the entrance the party came by can be shown on arrival. Without it, the GM reveals the entrance.

**A library release that redraws a seed.** The open question of the first design. My answer:

- **A gate at vendoring time.** A fixture module's region and sheets are fingerprinted. A library release that redraws any of them fails the suite until the change is accepted on purpose, with a line that says what moved.
- **Places do not move.** The spots are kept at Begin, so a redrawn region keeps every place where it was.
- **It is said.** When a campaign's library version differs and the accepted table says that release redrew module sheets, the Console says so once. The Designer says the same on an approved map and asks the author to look again.

## 10. Saves and older builds

- **The save version goes from 14 to 15.** An older build must refuse a campaign with a module's store. If it opened one, it would run the story-led map over a module map, and the two would disagree for good. The refusal doors already exist and are tested for the last version change.
- **A version 14 campaign loads unchanged but for its stamp.** Nothing is migrated: no store means story-led. The load door stamps it 15, as it did at every earlier rise, so a device still on the older build then refuses it until it reloads (corrected 2026-12-01: this line said "unchanged"; the review's finding 14).
- **Every door a campaign comes through** gets the store's check: load, import, the cloud's pull and reconcile, a checkpoint restore.
- **The exported save holds the module's map,** as a blueprint file does. It is not a player surface. The author's secrets in a skeleton are in every save today.

## 11. Files

| File | Job | New? |
|---|---|---|
| `module-map-play.js` | The store: Begin's admission, the load check, the link, the step before the one door, the player-safe readers | New |
| `module-map-block.js` | The GM's lines, the standing rule, the correction note | New |
| `module-map.js`, `module-map-layout.js` | The checker and the layout. Loaded by the game from now on | Existing |
| `atlas-public-region.js`, `atlas-public-sheet.js`, `atlas-public.js` | Ask the store's player-safe readers for a declared place's spot, recipe and fog | Edited |
| `atlas-knowledge.js`, `atlas-knowledge-extract.js`, `atlas-directions.js` | Call the step before the writer | Edited |
| `game.js`, `state.js`, `identity.js` callers | Begin, the load door, filing what is inside what | Edited |
| `tndmaps.js` | The library release with hidden things | Re-vendored |

The test that lists which files may name the blueprint's map field gains the game's reader, on purpose.

## 12. The critical review: what could fail in silence

Each row is a way this could go wrong with no error on screen, and what catches it.

| # | Silent failure | Guard |
|---|---|---|
| 1 | A hidden name reaches the player: a sheet, a card, the place list, the plaque, a note, Table Talk, the Console, a suggestion button | One file reads the store. A leak test plants a secret place and a secret thing, then renders every player surface and captures every prompt except the GM's turn, and searches them all |
| 2 | The player's document holds a hidden thing even though it is not drawn | The player's recipe never carries a hidden name; the library drops hidden things from the document. The leak test searches the document too |
| 3 | The new block changes the GM's prose: it narrates like a surveyor | The block is short and local. The standing rule already says not to recite features or directions. A prompt diff on real saves, then a live run on Gemini read against the same module without a map |
| 4 | The cached half of the prompt moves and the cache dies | Byte identity of the cached half, with a module map and without |
| 5 | A campaign without a module map changes | The same world, memory and prompt bytes on real saves; the replay baselines |
| 6 | A reveal moves something already drawn | Every sheet case is drawn both ways: revealed early and revealed late. The drawings must match |
| 7 | One thing becomes two: the GM names a declared thing in its own words | By design it becomes a thing of the story's and the declared one stays hidden. Counted in saves: things of the story's in a place that still has hidden declared things |
| 8 | A place the module puts inside another is filed twice | A test per declared inner place, entered each way a tag can enter it |
| 9 | An older build opens the campaign | The save version, and the existing refusal tests moved up one version |
| 10 | The record and the link to its declared thing fall out of step | There is one copy: the link is the record's own private note. A test changes a linked record through each of the three writers and reads the link back. If a link were ever lost, the thing reads as hidden and the next reveal by handle finds the same record by its name |
| 11 | An engine-made reveal is taken for the GM's narration | It is marked as the module's in private provenance. A prose reroll lists the turn's reveals from the record, as today |
| 12 | The block or a hidden name enters the memory tiers | The block is in the prompt only. A test searches what the summarizer, the recap and the retrieval index are given |
| 13 | A library release redraws an approved map | The gate at vendoring time; the kept spots; the Console line |
| 14 | The author approved one picture and the player gets another | One layout function for both. The Designer's player view is the game's function. A test draws both from one blueprint |
| 15 | Begin slows down or fails | No model call. The layout is timed in step 1. Every failure is caught, said, and leaves a story-led campaign |
| 16 | The GM's buttons name a hidden thing | The rule says to keep it out of the buttons. Counted in the live run. Not enforced by the engine in this build |
| 17 | Hearsay contradicts the map: an innkeeper says the marsh lies north | The GM is told where the other declared places lie. A record that names a declared place takes the map's direction, and a stated direction that differs is a slip like any other |
| 18 | A heard-of place shows more than its name and where it lies | Its ground stays blank and it has no sheet. The leak test renders the region with a heard-of place that holds a secret thing |

**What I considered and did not choose**

- **Declared things in the player's record at Begin, with a hidden flag.** Every reader of that record would become a place a secret can leak. The record's rule today is "everything here is known".
- **Module ids inside the player's record.** It would change that record's format for every campaign. The link in the module's store does the same job and changes nothing that exists.
- **A full drawing with a mask over it in the pane.** The hidden names would sit in the page. The library drops them from the document instead.
- **Telling the GM the layout of the place it is about to enter.** It would close the arrival gap, at the price of several places' worth of lines every turn. The ruling is local only. Measure first.

**Things that accumulate.** The store's facts are fixed at Begin. `slips` is bounded by the number of declared things. The kept spots are bounded by the number of places. The block is bounded by its cap. One plan and one drawing are cached per session, as today. Nothing here grows with play time.

## 13. Tests and proof

- **Begin:** accepted, each refusal by name, an error inside, a blueprint with no map. No model request in any of them.
- **The store:** the stamp recomputes; a tampered store is set aside; every door a campaign comes through runs the check.
- **The readers:** derived from the code. One file names the store; the GM's lines have one caller.
- **The leak test** of row 1, across every surface and prompt.
- **Reveal:** by handle, by name, by each mark; in the wrong place; a second time; with a different name; with a different direction.
- **Nothing moves:** row 6, for open country, a scattered settlement, a building and a mine.
- **Heard of:** by each mark, by a way shown, by a name spoken; from a place with no way to it; then visited. A place the story creates is never drawn as heard of.
- **The mine, room by room:** nothing on entry; each reveal draws its chamber; a passage only when both ends are shown.
- **The GM's block:** each line from the fixture module; the cap and its cut; the cached half byte for byte.
- **No effect** on a campaign without a module map: prompt bytes on real saves, and the replay baselines.
- **Inside:** row 8.
- **Saves:** an older build refuses; version 14 loads unchanged.
- **Sabotage batteries** for each of the above, one subject each, every clause proven.
- **A prompt diff** on the owner's real saves, every hunk explained.
- **A live run** on Gemini: a scripted campaign of The Silence Between Leaves with its approved map. Read for: handles used, slips, things of the story's beside hidden declared ones, the prose against the same script without a map.
- **One independent review** of the whole batch before it is switched on, with the owner's go. It also reads the files the game now loads from the Designer side, which the #807 fixes changed and no second reviewer has read.

## 14. The order of the build

Everything is built behind a switch that is off. A blueprint's map is ignored by players' campaigns until step 5 turns the switch on. Each step ends with something the owner looks at.

| Step | What is built | What the owner looks at |
|---|---|---|
| 0 | The library's hidden things and heard-of places, vendored. The layout's change for ways with no stated direction. The Designer's player view from the game's own function. The entrance warning | The module's map in the Maps tab again. Approve it and save it; that blueprint becomes the fixture |
| 1 | Begin, the store, the save version, the load door, filing what is inside what | A short report, and the Console's lines for an accepted and a refused map |
| 2 | The player's region and sheets from the module, with everything hidden. The mine room by room | Pictures: turn 1, and after each place is visited, beside the full map |
| 3 | Reveal: by handle, by name, by the author's marks. The story's things beside declared ones. Places heard of | A scripted campaign: each reveal appears where the map has it, nothing moves, and a place spoken of appears on the region |
| 4 | The GM's block, the standing rule, the correction note. The prompt diff and the live run | The block's text on a real save. The live run's findings |
| 5 | The leak test over everything. The independent review. The switch turned on for new campaigns | A campaign of The Silence Between Leaves, played |

Steps 1, 3 and 4 are on the drift surface. Each gets its review before code and its full checks after, and is recorded in its commit.

## 15. Defaults I chose

Each is my reading. Say so if one is wrong.

1. The player's record keeps its format. A declared thing's record there says so in its own private note, and the GM always sees the declared handle.
2. The name on the player's map is the name the story gave. The module's name appears only by an author's mark, or when the GM uses it.
3. Two correction notes for one thing, then the Console.
4. A declared way with no stated direction is given to the GM with the direction the layout drew, and its exit is drawn there.
5. A place the layout could not set is story-led in every respect.
6. The block's cap starts at 1,600 characters.
7. The save version rises to 15.
8. A library release that redraws an approved map is caught at vendoring time, said in the Console and the Designer, and never moves a place.
9. The build is behind a switch until step 5.

## 16. For the owner

**Ruled 2026-11-30, by the question chips**

1. **A declared mine, when the party first enters:** room by room. This was my default.
2. **Places the party has only heard of:** shown where they lie. This was not my default; I had proposed leaving them off the map in this build. The design above now carries it: section 3 (what makes a place heard of, and how it is drawn), section 4 (the marks), section 5 (the line that tells the GM where the other places lie), section 9 (the library).

3. **The GM is told where the other declared places lie:** allowed ("Yes, allow it"). One line of names and directions (section 5). It is built in step 4.

Also owed, not a question: the look at the Maps tab that row #807 waits on.

## 17. As built: steps 0 to 2 (2026-11-30)

Everything is behind `MODULE_MAP_IN_PLAY` (globals.js), which is `false`. With it off, a blueprint that carries a map begins and draws exactly as one that carries none; tested on the world, the memory, the prompt, the region, the sheets and the ground ask.

**Step 0**

- **The map library, 0.30.0.** Not the one "hidden" option section 9 asked for. Reading the library showed why: on open country a way out is a track, and a track opens the wood along it and draws later tracks to itself. A hidden track would leave a clearing through the trees. So the library gained three smaller things. An exit may be given its place on the edge. A thing in a cave or a building may be nameless: it holds its chamber and bears no name. A place on the region may be heard of. The player's open-country sheet then simply leaves a hidden thing out, and gives each shown thing the point the whole layout gave it.
- **The layout.** A way with no stated direction leaves both sheets where the region drew it, still dotted. The way out of a place inside open country is where its parent's sheet set that place, turned round: the keep's door now faces the marsh.
- **The checker** warns when a way leads into a cave and no entrance leads back along it.
- **The Designer's "the player, on arrival"** is drawn by the game's own function.

**Step 1**

- **The store** is `worldState.atlas.module`: the facts, the stamp, the kept spots. It has no `slips` yet; that field belongs to step 4.
- **What lies inside what** is filed by moving the blueprint's seed under its parent's key ("The Down Below|The Iron Cells"), not by the identity layer's reparent, as section 7 proposed. The public map reads a place's parent from the shape of its key, and a reparented place keeps a key with no parent in it.
- **The open question of section 7 is answered and tested.** A place the map puts inside another arrives where the map has it, whichever tag names it and wherever the party stands. `[LOCATION:The Iron Cells]` from the mine road ends in the mine, in the cells. From the mine itself it is entered, where today's code refuses it.
- **The save version is not raised.** This is a decision made in the build, against section 10 and the step table. An older build can only meet a record once the switch is on, and raising the version now would move every player's save to a new version for a feature that is off. It should ride the commit that turns the switch on. Say so if it should go in sooner.

**Step 2**

- **`module-map-view.js`** is the player's copy: the plan and what the player knows in, what the library draws out. The Designer and the game both call it.
- **What the player knows is read off the campaign at every draw.** Nothing is stored for it.
- **A declared thing is recognised by its exact name, at the read.** Section 4's link in the record's private note is step 3. Until then the rule is ruling 7's fallback alone: a public record that bears a declared thing's name, in that place, is that thing.
- **The doors.** "One file reads the store" became a list. The record, its plan and what the player knows in full are the store file's own. Other files may call twelve functions, listed in the step 2 test; a derived test holds them to the list. One of them only says whether the campaign carries a record: the public map asks it before it does any work that only such a campaign needs, so a campaign with no module map does exactly the work it did.
- **The leak test found a leak on its first run.** The reader that hands the region its part returned a table of every declared place's filing key. It now answers for one place at a time, by a key the caller already has.
- **A chamber of a mine** has no sheet of its own. It shows the mine's sheet with the party in that chamber, and what the party finds there is listed on that view.

**Known limits after step 2** (the second and third were closed by step 3, section 19)

- The GM is told nothing of the module's map yet, so it states its own directions. The map's position wins on the sheet; nothing corrects the GM. This waits for step 4.
- ~~The line that asks the GM for a direction still owed may ask about a thing the module's map already places.~~ Closed by step 3.
- ~~A thing or a way shown by an author's mark alone is drawn, and has no card until step 3 files its record.~~ Closed by step 3.
- In a mine with nothing shown the party's marker stands at the sheet's middle, over blank paper.

**Proof.** Tests: `dev/tests-806-module-map-view.js` (11), `-play.js` (8), `-sheets.js` (8), three more in the layout suite and one in the checker's. Batteries: `dev/sabotage-806-module-map-ways.js`, `-view.js`, `-play.js`, `-sheets.js`. The library has 33 checks and a 30-clause battery of its own. To look: `node dev/draw-module-map-play.js <blueprint> <outDir>`.

## 18. Step 3: the review before code (2026-11-30)

Step 3 is on the drift surface: it sits in front of the one writer of the player's map record. This section is the review the decree asks for, written before the code.

**What is built**

- **The step** (`moduleMapStep`, in the store's file). Every caller of the record's writer hands its events to the step first. Without a module's map the step returns the very array it was given.
- **The link** is the declared id in the event's private field (`proposalKind`): `module:m21`, or `module:m21 mark` for an engine-made reveal. The record's format does not change.
- **The read** follows the link and nothing else. Step 2's rule "a record that bears the name is the thing" moves from the read to the write: the step links a record by its exact name when it is filed.
- **The author's marks** are filed as records after each committed turn and after the opening, for the place the party stands in. No model is called.
- **A record that names a declared place of the world** takes the direction the region has from where the party stands.

**The step's rules, for one event in one place**

1. The place is not a declared one: nothing is done, except rule 8.
2. **Which declared thing.** A module handle names it. Otherwise the record the event points at, if that record is linked. Otherwise the event's exact name, among this place's things, the places inside it and the places its ways lead to.
3. **A handle that names nothing in this place** is dropped and said. The rest of the turn's disclosures stand. (The design said "refused, as an unknown handle is today", which refuses every disclosure of the turn. Dropping one loses less; the Console line is the same.)
4. **Which record.** The record already linked to that thing in this place. If none, the record the event points at or would match by its label.
5. **The direction** is the record's when it has one, else the map's, else what the event states. A thing in a joined cave has no direction on the map: its chamber is its position.
6. **Never a wrong position.** An unlinked record that already has another direction is not linked. A handle reveal that would land on such a record is dropped and said; a reveal by name stays a thing of the story's. This is ruling 7.
7. **A record seen is never turned into hearsay:** the event takes `observed` when its record is.
8. **The private field cannot be forged.** Any event the step did not link itself has a `module:` field cleared.
9. **A second name for a linked thing renames its record.** The hall revealed as "a hut", then narrated by its declared name, is one record.

**What could fail in silence**

| # | Failure | Guard |
|---|---|---|
| 1 | A caller of the writer goes round the step | A test derived from the code: every call of the writer has the step before it in the same function |
| 2 | A campaign with no module's map changes | The step returns the same array object; the handle test and the owed test answer false before any work. The whole existing map suite runs unchanged; the replay baselines |
| 3 | The link is lost when a record changes | A test changes a linked record through each writer (the turn's commit, the reader of the narration, the direction ask) and reads the link back |
| 4 | Two records for one declared thing | Rules 4 and 9. Tested: reveal by handle twice, by handle then by name, by name then by handle |
| 5 | One record for two declared things | A record that is linked keeps its link whatever name it is given (rule 2's order). Tested |
| 6 | A record filed with a direction the map does not have | Rules 5 and 6. Tested with a disclosure that states the wrong direction, and with a story's thing of the same name elsewhere |
| 7 | A forged link shows a hidden thing | Rule 8 at the write. At the read a link counts only when it names a thing of the place the record stands in |
| 8 | The step's Console lines name a hidden thing | They carry the handle or the story's own label, never a declared name. The leak test reads them |
| 9 | An author's mark writes into the story | It is filed through the writer with its own evidence, as the direction ask is. The stored turn is not touched. Tested |
| 10 | A mark is filed every turn | It is filed only when no record is linked. Tested: the record's revision does not move on the second run |
| 11 | The map asks the story for the direction of a thing the module places | A linked record is never owed a direction: the GM's line and the paid ask both leave it out. Tested |
| 12 | A reveal moves something drawn | Drawn early against drawn late, in play |
| 13 | A whole turn's disclosures are refused because the prose contradicts the map | The reader of the narration no longer refuses on a direction that differs from a linked record's: the map's stands |
| 14 | The cached half of the prompt moves | Not touched. The one prompt change is the owed line, in the half that is not cached, and only in a campaign with a module's map |

**Things that accumulate.** Nothing new is stored. The link lives in the record's existing receipts. One small "said once" list per session, bounded by the number of declared things.

**Not in step 3.** The GM is still told nothing of the module's map, so handles are used only by tests until step 4. Slips are not counted or corrected until step 4.

## 19. As built: step 3 (2026-11-30)

Still behind `MODULE_MAP_IN_PLAY`, which is `false`. The review in section 18 was written before the code. What follows is where the build differs from it or adds to it.

**What was built**

- **The step** is `moduleMapStep(state, container, events)` in `module-map-play.js`. The writer has four callers: the turn's commit, the reader of the narration, the direction ask, and the author's marks. Each hands its events to the step. A test derived from the code fails on a caller that does not.
- **The link** is the source event's private field: `module:m21`, or `module:m21 mark` when the engine filed an author's mark.
- **The read follows the link only.** A link counts when it names a thing of the place the record stands in.
- **The author's marks** are filed by `moduleMapMarksSettle()`, after the turn's own asks and after the opening's. "Seen on arrival" is filed as seen. "Commonly known" is filed as hearsay when the party arrives.
- **A handle** is checked by the directive's reader as the disclosure it is. The step then says which record it means.
- **A record the map settles is never owed a direction.** The GM's line and the paid ask both leave it out.

**Where the build differs from the design**

1. **A handle that names nothing in this place drops that one disclosure.** The design said it is refused "as an unknown handle is today", which would refuse every map disclosure of the turn. The Console says it by the handle, never by a declared name.
2. **The step takes no commit token.** The review's idea of replaying a stored event was not needed: a record the event's own label finds is left for the writer to find, so the same commit run twice files the same event.
3. **A thing in a joined mine has no direction on its record.** Its chamber is its position. The record keeps what the story stated, or "unknown".
4. **Scenery.** A handle reveal under a word the map keeps off as scenery ("the rubble") is filed and drawn: the GM named a declared thing.
5. **When the module's map cannot be read during a turn,** the disclosures are filed as the story's own and the Console says why. A disclosure by handle is left out, since a handle means nothing without the map.

**Lines removed because no test could reach them.** A guard for a record filed under another name of its place; a "said once" list for marks; a second lookup of a way's direction. The writer refuses the first case loudly; the other two could not happen.

**Known limits after step 3**

- The GM is told nothing of the module's map, so in play only the exact name and the author's marks reveal a declared thing. Handles are used by tests and by the scripted pictures.
- The GM's own direction for a declared thing is not corrected or counted. That is step 4.
- For a chamber of a mine the Console says "position not established" when it is revealed, although the map draws it in its chamber. The wording is the story-led one.
- A chamber only spoken of is drawn like a chamber seen.
- The #671 test that pins the lines after a turn's commit has six characters of room left in its window. The next line added there must widen it on purpose.

**Proof.** Tests: `dev/tests-806-module-map-reveal.js` (14). Battery: `dev/sabotage-806-module-map-reveal.js` (56 clauses over five files, each proven alone). The sheets suite's doors test lists the four new doors, and the leak test reads each of them: a secret revealed by its handle under another name shows that name only. Re-anchored: seven clauses in five older batteries. Unchanged: the full engine suite (3,393), the four replay baselines, and both halves of the prompt on three real saves, byte for byte. To look: `node dev/draw-module-map-reveal.js <blueprint> <outDir> --map <map json>`.

## 20. Step 4: the review before code (2026-11-30)

The owner's go, relayed: "OK, fix play, then finish out the steps." Step 4 is what the GM is told (section 5), the correction (section 6), the prompt diff and the scripted campaign. It is on the drift surface: it adds text to the prompt and one engine note. This review was written before the code.

**What is touched**

| File | Change |
|---|---|
| `module-map-play.js` | `moduleMapGmView()`: the one reader that returns every name of the place the party stands in. A slip is noticed in the step and counted in the record after the turn's map commit is installed. The way back out of a place inside another reads the direction its sheet drew |
| `module-map-block.js` (new) | The GM's lines from that view, the standing rule, the text of the correction note. No state, no model |
| `atlas-knowledge.js` | The GM's prompt takes the module's lines and the module's rule in place of one sentence. The player's block is unchanged for every other caller |
| `api.js` | One note builder, `buildMapSlipNote`, in the registry beside the name correction |

**What could fail in silence, and what catches it**

| # | Failure | Guard |
|---|---|---|
| 1 | The cached half of the prompt moves | The lines ride `atlasKnowledgePrompt`, which is in the half that is not cached. Test: the cached half with a module's map equals the cached half without one, byte for byte |
| 2 | A campaign with no module's map changes | The player's block takes its new argument only from the GM's prompt of a campaign with a record. Prompt bytes on real saves, both halves; the replay baselines |
| 3 | Table Talk or another player surface gets the lines | Table Talk calls the player's block with no argument, as today. `moduleMapGmView` has one caller and `moduleMapGmLines` has one caller, both held by the derived doors test. The leak test reads Table Talk's prompt after the GM's lines were built |
| 4 | A record vanishes from the GM's view: left out of the player's list as "the module's", and cut from the module's list by the cap | The player's list leaves out only the records the module's lines printed that turn |
| 5 | The GM is offered a handle the step refuses | Test derived from the map: every handle the lines print for a place is one the step takes in that place. What has no usable handle there (the way back out with no way row; what a chamber is joined to) is listed by name with no handle |
| 6 | The direction the GM is told differs from the direction filed or drawn | One function gives the direction to the lines and to the step. Test: a reveal by each printed handle, stating `unknown`, files the printed direction. The way back out now reads what its sheet drew (a gap of step 3: the step had no direction for it) |
| 7 | A slip is counted for a turn whose declarations were refused, or twice | Slips wait under the commit's token and are counted only after the record is installed; another token's slips are dropped |
| 8 | The correction names a hidden thing | The note and the Console use the label the GM itself wrote in its tag, never the map's name |
| 9 | The correction repeats for ever, or dies with a failed call | At most two notes for one thing, then one Console line, then nothing; the count is bounded by the declared things. The latch is in the registry of latches, so a call that dies restores it |
| 10 | The lines grow without bound | A cap of 1,600 characters. Items are left out from the end (elsewhere first, then things) and the cut is said with a count |
| 11 | The lines cannot be built and the turn fails | Caught and said once. That turn the GM gets today's rule and no lines; the step still links by exact name |
| 12 | The GM narrates the module's own name for a thing the player knows by another | A thing on the player's map under another name is listed with that name |
| 13 | The count of slips breaks the record's check | The stamp covers the facts, the start and the names, not the count. The load door reads the count on its own: one it cannot read is dropped and said, and the map stays |
| 14 | The GM's prose turns into a survey of the place | The lines are short and local, and the standing rule already forbids reciting features. Only a live run can show it. I cannot make one (the key is the owner's): it is owed |

**Where this build will differ from section 5**

1. **The mark.** A listed thing that is on the player's map is marked; one that is not has no mark, and the closing line says so. Section 5's two examples marked opposite cases.
2. **The player's name.** `m18 Mossy stones, NE (on the player's map as "old stones")`.
3. **A place inside this one** is listed with the tag that enters it.
4. **A place the map does not declare, or does not draw:** one line says the story decides here. No "Elsewhere" line from a place the map does not declare, since it has no spot of the module's to measure from. Known limit: hearsay about a declared place, told in such a place, keeps the direction the GM stated.
5. **In a chamber** the GM is told what the chamber is joined to by name, with no handle: those are things of the mine, and a handle means a thing of the place the party stands in.
6. **Elsewhere** leaves out the ways out only when the party stands in the place of the world itself.
7. **The rule** adds one sentence: a place named under Elsewhere has no handle and is disclosed as new under its exact name.
8. **The note is silent in combat** and waits, like the register note.

**What a slip is, exactly.** A GM tag, in the turn's own commit, that ends linked to a declared thing or way whose direction the map has, and states one of the eight directions other than the map's. Also a GM tag that names another declared place of the world with a direction other than the region's. Not a slip: `unknown`; the narration reader; the paid direction ask; the author's marks; a thing in a joined mine (the map gives it a chamber, not a direction).

**Checks after**

- Tests for each line of the lines from the fixture module, the cap and its cut, the rule, the one-handle rule, rows 1 to 13 above.
- A sabotage battery, every clause proven alone.
- The full engine suite, every 806 suite, the four replay baselines, both halves of the prompt on three real saves.
- The lines' text on a real campaign of the sample module, printed for the owner.
- A scripted campaign the owner can run on a real model: `dev/live-806-module-map.js`. The live run itself is owed.

## 21. As built: step 4 (2026-12-01)

Still behind `MODULE_MAP_IN_PLAY`, which is `false`. The review in section 20 was written before the code; the eight differences it lists from section 5 are as built. What follows adds to it.

**What was built**

- **The lines** are `moduleMapGmLines()` in the new `module-map-block.js`. They are built from `moduleMapGmView()` in the store, the one function that returns hidden names. Each has one caller, held by a test derived from the code.
- **Where they ride:** `atlasKnowledgePrompt`, between the list of the player's map and the rules. Table Talk calls the player's block with no argument and gets neither the lines nor the rule.
- **One handle for one thing:** the GM's list of the player's map leaves out the records the lines printed that turn, and no others.
- **The rule** replaces one sentence. Its text is `MODULE_MAP_RULE`.
- **A slip** is noticed in the step, waits under the commit's token, and is counted in the record's `slips` once the turn's map record is installed. The first two slips of one thing arm `worldState.mapSlipPing`; `buildMapSlipNote` (api.js, in the registry beside the name correction) sends it on the next turn, and waits out a fight. The third is said once in the Console. After that it is only counted.
- **The way back out** of a place inside another now has the direction its own sheet drew, for the lines and for the step.
- **The load door** reads the count on its own: one it cannot read is dropped and said, and the map stays.

**Sizes on the sample module.** The lines are 520 to 1,190 characters (the mine, with everything shown, is the longest). The rule is 790. In the clearing the half that is not cached grows by 1,233 characters.

**The prompt diff**

- **Real saves:** five (three of the owner's campaigns, two that use the public map). Both halves are byte for byte the same before and after this build. No real save carries a module's map, so there is no hunk to explain.
- **The sample module, with its map and with the record taken away:** the cached half is the same (67,443 characters). The other half differs in three places, each meant: the record of a declared thing leaves the list of the player's map; the module's lines are added after that list; the rule's first sentence becomes the module's three.

**Lines removed because no test could reach them.** A check that a join points at a thing of this place (the map's own checker holds that); a check that a place under "Elsewhere" lies inside no other (only a place of the world has a spot); a type check on a count the floor test already refuses.

**Known limits after step 4**

- **No live run.** Whether the GM uses the handles, how often it slips, and whether the lines change its prose are not measured. The script is `dev/live-806-module-map.js`: it needs a key in the shell, runs a scripted campaign with the map or without (`--no-map`), and prints the counts section 13 asks for. Its `--dry` mode was run here; a real model was not.
- That script is not the whole turn: it does not run the reader of the narration, the paid asks or the page.
- Hearsay about a declared place, told in a place the map does not declare, keeps the direction the GM stated.
- In a chamber, what the chamber is joined to has no handle. If the GM reveals it from there by name, it becomes a thing of the story's.
- The GM's buttons are told to keep hidden things out. The engine does not enforce it.
- `CLAUDE.md` is 133 KB, 1.5 KB under the size the doc watch calls a problem.

**Proof.** Tests: `dev/tests-806-module-map-gm.js` (11). Battery: `dev/sabotage-806-module-map-gm.js` (84 clauses over six files, each proven alone). The doors test lists the two new doors and the lines' own functions; the leak test builds the GM's lines (the control: they hold the secrets), makes the GM slip on a secret, and reads the note, the latch and the Console. One clause of the reveal battery was re-anchored. Unchanged: the full engine suite (3,393), the four replay baselines. To look: `node dev/show-module-map-block.js`.

## 22. Step 5: the review before code (2026-12-01)

Step 5 is the leak test over everything, the one independent review, and the switch. The owner's go for it is the same sentence as for step 4. This review was written before the code.

**What is touched**

| File | Change |
|---|---|
| `dev/tests-806-module-map-leak.js` (new) | Every request the game sends a model that is not the GM's turn, what the memory tiers are given, the engine's notes and latches, and the GM's turn itself, searched for planted hidden names |
| Whatever the independent review finds | Each finding fixed with a test, or recorded with the reason it stands |
| `globals.js` | `SAVE_VER` 14 to 15, and `MODULE_MAP_IN_PLAY` to `true`, in one commit |
| The tests of the last version change | Moved up one version, as section 10 says |

**What the switch changes for a player.** A new campaign begun from a blueprint that carries an approved map takes it. Nothing else: a campaign already begun keeps what it has, and a blueprint with no map plays story-led, as today. No blueprint on the shelf carries a map yet, so on the day of the switch no player's campaign changes; the first is the owner's own.

**What could fail in silence, and what catches it**

| # | Failure | Guard |
|---|---|---|
| 1 | A hidden name in a request that is not the GM's turn | The new leak test keeps every request the game makes (the reader of the narration, the direction ask, the ground ask, the item filing, the summarizer, the story so far, Table Talk) and searches each. Its battery plants the GM's lines in each request in turn; the test must fail each time |
| 2 | A hidden name in memory, in a note or in a latch | The same suite reads long-term memory, retrieval, the basis of the story so far, the engine's notes and the latches |
| 3 | The GM is told the things of another place | The suite asserts the GM's prompt holds this place's hidden names and no other place's |
| 4 | With the switch on, a campaign with no map changes | The sheets suite's "no module's map" test and the play suite run with the switch on; prompt bytes on real saves again, with the switch on; the replay baselines |
| 5 | A test passed only because the switch defaulted to off | Every 806 suite sets the switch itself at Begin; the suites are run after the flip. A test that names "off" as the default is rewritten to set it |
| 6 | The save version rises and an older build opens a v15 campaign | The refusal doors are the existing ones; their tests are moved up one version and must still pass against a real older build's code where they use one |
| 7 | The save version rises and this build refuses or damages a v14 campaign | A v14 campaign loads unchanged apart from its stamp: tested on a real save |
| 8 | The review finds a fault I cannot close | Then the switch is not turned on, and the report says so |

**What the save version costs.** Every campaign this build saves is stamped 15, as every earlier rise did. A device still running the older build refuses such a campaign and says to reload; that is the gate working. The same holds for a character file written by this build.

**Order.** The leak test and its battery first. Then the review's findings. Then the switch and the save version, alone in the diff of `globals.js`, and the full checks with the switch on.

## 23. The independent review, and step 5 as built (2026-12-01)

One reviewer, read-only, before the switch, with the owner's go. It read the store, the GM's lines, the player's copy, the layout and the checker, and every call site, and it reproduced what it reported with scripts of its own. Its verdict: safe to turn the switch on once the two HIGH findings are fixed.

**What it found, and what was done**

| # | Severity | Finding | Done |
|---|---|---|---|
| 1 | HIGH | The ways row listed every hidden place inside the place the party stands in, and the GM's geography called them known sub-locations. Begin files those places under their parent, and every list of "the places within" read them | Fixed. `moduleMapNodeHidden` is asked by the ways row, the GM's sub-location list and the exits' siblings. Hidden: a declared place inside another, not entered, not shown under its own name |
| 2 | HIGH | A way revealed by its handle under the party's own name for it ("a boggy trail") put the far place's declared name on the sheet, the card and the region | Fixed. Such a way is on its sheet under the party's name, its card is the way's, and its far end is not heard of. Named, marked by the author, or travelled, it is as before. A building's door is called only what the party knows of the way behind it |
| 3 | MEDIUM | Renaming a thing of the story's to a far declared place's name refused every map disclosure of the turn | Fixed. A record that has a direction keeps it |
| 4 | MEDIUM | One failed read of the module's part of the region kept story-led spots for declared places, for good | Fixed. A declared place stands on the module's spot first; nothing is kept on a turn the read failed |
| 5 | MEDIUM | A bare `[SUBLOCATION:cellar]` moved the party across the world to a declared place of that name | Fixed, narrower than section 17 ruled: a sub-location tag reaches a declared place from its place of the world or from one declared way away. A location tag reaches it from anywhere, as ruled |
| 6 | MEDIUM | A declared place of the world written without its article became a second place | Fixed. `moduleMapWorldName` |
| 7 | MEDIUM | Hearsay told inside a place the story made within a declared one contradicted the region, with no correction | Fixed. The region's direction, the slip and the "Elsewhere" line are measured from the nearest declared place around the party |
| 8 | MEDIUM | Begin's Console line named places the party has not seen; a refusal printed the checker's line | Fixed. The screen gets counts and reasons. Names and the checker's line go to the developer's console |
| 9 | MEDIUM | The plan was laid out again whenever the live world was replaced by a copy (0.4 s; more for a large map) | Fixed. Kept by the stamp, the library and the spots |
| 10 | MEDIUM | In a large mine the cap cut the same chambers every turn, so the GM never learned their handles | Fixed. What the player has not been shown is listed first |
| 11 | LOW | A place the story makes inside a declared place is missing from that place's sheet | Stands. It is reached through the place list. Adding it must not move anything drawn; that needs its own look |
| 12 | LOW | A place the layout skips, inside open country, was said to be drawn and kept a pin sheet | Fixed |
| 13 | LOW | The checkpoint restore did not run the store's check | Fixed |
| 14 | LOW | The save version: every campaign this build loads is stamped 15, map or not; section 10 said "unchanged" | Section 10 corrected. The rise is as at every earlier one |
| 15 | LOW | Seven smaller items | One fixed (an author's mark the map cannot file was said every turn). Six stand, below |

Each fix has a test that is the reviewer's own scenario (`dev/tests-806-module-map-review.js`, 13) and a battery that takes the fix back out (`dev/sabotage-806-module-map-review.js`, 44 clauses).

**What stands, by decision**

- Finding 11, above.
- A step that throws after noting a slip still counts the slip. No test could reach the throw.
- `lib` in the record is written and only read for the plan's key. A library release that redraws a seed is caught when the library is vendored; nothing says it in play.
- When the public map or the record cannot be made at Begin, the places already filed under their parents stay filed.
- A linked record whose declared thing its sheet does not draw is shown nowhere.
- A way between two places inside the same place, with no stated direction, has no direction for the GM.
- After a record is set aside in mid-campaign, a handle the GM still writes refuses that turn's map disclosures.
- An inner place whose name is a bare room noun ("The Cellar") is still reached by a location tag from anywhere. A warning in the Designer's checker would help the author; it is not built.

**Step 5, the rest**

- **The leak test over everything** is `dev/tests-806-module-map-leak.js` (3 tests). It keeps every request the game sends a model that is not the GM's turn (the reader of the narration, the direction ask, the ground ask, the item filing, the summarizer, the story so far, Table Talk) and searches each for four planted secrets; it reads long-term memory, retrieval, the engine's notes and the latches; and it holds the GM's own turn to the place the party stands in. Its battery plants a leak in each place in turn (12 clauses).
- **The save version is 15.** A real version 14 build, run from git, refuses a campaign of this build at parse, load and import before any write. The tests of the two earlier rises follow the version. The four replay end states were re-set; each changed in its version number and in nothing else.
- **The switch is on.** `MODULE_MAP_IN_PLAY` is `true`.

**Checked with the switch on.** Every module-map suite; the engine suite (3,393); the four replays; every clause of the seven game-side batteries, run alone; both halves of the prompt on five real saves, byte for byte against the build before this one.

**Not checked: a real model.** Whether the GM uses the handles, how often it slips, and what it writes in the buttons is unmeasured. The owner's first campaign of a module with an approved map is that run. `dev/live-806-module-map.js` is the scripted one.
