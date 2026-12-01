# A module's map, made in the Designer (#806): design

Status: **all five steps built 2026-11-29**, with the Designer's panes turned into tabs on the way (Designer v0.86, game v1.1514, TnD Maps 0.29.0). The owner approved the feature set ("Yes, write the design"), the seven defaults ("Yes, start step 1") and the rest ("Just keep going do the remaining steps") the same day. **Not built: the game reading the map.** Its design was written on 2026-11-30: [DESIGN_806_module_maps_in_play.md](DESIGN_806_module_maps_in_play.md). The owner ran the live draft on 2026-11-30 (Gemini 3.8 Flash, accepted). Owed by the owner: a look at the pictures.

Background, in order: [the pros and cons, with the owner's rulings](Research/Pregenerated_Maps_Pros_Cons.html) and [the pictures-only test](Research/Module_Map_Stage0_Pictures.html).

## In one paragraph

The author presses "Draft the map" in the Designer. One model request reads the module's own text and writes map facts, each with the words it came from. A checker with no model in it refuses a bad draft. The author reads the facts in a table, corrects them, looks at the drawing, and approves. The facts and the seed are saved in the blueprint and published with it. The game later reads them at Begin and calls no model for the map.

## What is already ruled (owner, 2026-11-29)

1. **The map is published with the module.** No draft is made at Begin. A blueprint with no approved map plays story-led, as today.
2. **The model drafts, a person approves.** Extraction only: each drafted fact carries its quote.
3. **A table, not a drawing tool.** The author edits facts. The library draws the result.
4. **The module carries its seed.** Every campaign of a module gets the drawing the author approved.
5. **The keyed site is built first.** A mine or dungeon with several ways in, whose chambers are joined as the text says.
6. **Scattered settlements first.** The street form comes later.
7. **An author may mark a thing "seen on arrival" or "commonly known".** A model-written draft never does.
8. **The map is the authority once it exists.** The GM narrates to it. So whatever the author approves becomes fact, including positions the layout chose.

## Scope

**In this design**

- The facts format, stored in the blueprint.
- The checker.
- The draft request and how its reply is read.
- The layout: facts and seed in, drawings out.
- What the keyed site must do. Its own design belongs to the map library.
- The Designer's Map section.
- The tests, and the order of the build.

**Not in this design**

- The game side: the module's store, hidden until revealed, the GM's map block, the correction note. That is the first build's second half, with the full drift review before it ships.
- Freeform campaigns, the street form, campaigns already in play.
- Places only heard of. Still open.

## 1. The facts format

One new field at the blueprint's root, `moduleMap`. Absent means no map. The locations keep their shape (`name`, `description`), so nothing that reads them today changes.

The field is not called `map`: in this codebase "the map" is already the location graph, `memory.map`.

```json
"moduleMap": {
  "v": 1,
  "seed": "silence-between-leaves-4c1",
  "next": 24,
  "approved": "2d3285236bec581d",
  "region": {"landmass": "inland", "relief": "low", "moisture": "high",
             "src": {"by": "draft", "quote": "sunlit grass and a narrow path where forest meets marsh"}},
  "places": [
    {"id": "m1", "name": "The Boundary Clearing", "inside": null, "kind": "country",
     "ground": "heath", "form": null,
     "src": {"by": "author"}}
  ],
  "ways": [
    {"id": "m11", "from": "m1", "to": "m2", "bearing": "W", "known": "arrival",
     "src": {"by": "draft", "quote": "Forest road west"}}
  ],
  "things": [
    {"id": "m17", "place": "m7", "name": "cart entrance", "bearing": null, "near": null,
     "entrance": true, "leads": "m6", "joins": ["m20"], "known": null,
     "src": {"by": "draft", "quote": "A cart entrance, marsh drainage culvert, and forest ventilation stair connect to a central haulage chamber"}}
  ]
}
```

**The rules of the format**

- **Ids.** Every place, way and thing has an id (`m1`, `m2`, ...). `next` is the counter. An id is never reused. The game will reveal a declared thing by this id (ruled on con 4), so it must not change when a row is edited.
- **A place is a location.** `place.name` equals one `locations[].name` exactly. Ways and things point at place ids, so renaming a location changes one string.
- **The draft speaks names; the stored map speaks ids.** A model handles names better. The apply step turns them into ids.
- **Source.** `src.by` is `draft` (with its quote) or `author` (no quote). When the author changes a value in a drafted row, the row becomes the author's and the quote is dropped.
- **No unknown fields.** A field the format does not list is a problem. The game will trust what it reads here, and the format number `v` is how the format grows.
- **Where an inner place lies.** A way between a place and the place it lies inside says where the inner place lies on the parent's sheet.
- **Kinds.** `country`, `settlement`, `cave`, `building`. A cave is anything underground, natural or dug.
- **Ground.** The library's six (`forest`, `marsh`, `mountain`, `hills`, `heath`, `desert`) or null. A place with no ground takes the ground the region shows where it stands.
- **Form.** For a settlement only: `streets` or `scattered`.
- **Bearing.** One of eight compass points, or null. Null means the layout chooses.
- **Known.** On a way or a thing only: `arrival` (seen when the party arrives at its place), `common` (known from turn 1), or null (hidden until the story reveals it). Never on a place, because "places only heard of" is still open.
- **Sites.** In a cave or a building, a thing may be an `entrance` (optionally `leads` to the outside place it opens onto) and may list what it `joins`. A join names another thing of the same place, or a declared place inside it. Joins have no direction.
- **Approval.** `approved` is a short key computed from the facts and the seed. Any edit changes the key, so an edited map is unapproved until the author approves again. The order of a row's fields and values that say nothing (null, false, an empty list) do not count. The order of rows does: the layout sets places in the order they are written.

**Editions.** `BlueprintEdition.key` already counts every root field as content, so a map edit advances the blueprint's revision. That is right: the game will behave differently. An absent field changes nothing for any existing blueprint, so the edition contract and the server's copy of it need no change.

## 2. The checker

One function with no model in it: `ModuleMap.check(blueprint)` gives `{ok, problems, warnings, stats}`. Each finding is `{id, text}` and names its row. It is the stage 0 checker promoted to a tested file. The Designer runs it on every edit. The game will run it again at Begin. `ModuleMap.state(blueprint)` gives the four states a host shows: none, unapproved, approved, stale.

**Problems (the map is not usable)**

- A place that is not a location, a location named twice, a place inside itself through any chain.
- A kind, ground, form, bearing or known mark outside its list. A form on something that is not a settlement.
- A way that does not join two places, joins a place to itself, or is stated twice.
- A thing with no place, a name over 40 characters, a name that is a character or a declared place, or the same thing twice in one place.
- A drafted fact whose quote is not in the module's text, character for character, or is over 200 characters.
- A drafted bearing whose quote holds no word of that compass axis.
- A join or a `leads` that points at nothing. An entrance or a join on a thing outside a cave or building.
- More things in a place than a sheet holds. The number is measured in step 3; it is 8 until then.

**Warnings (the map is usable, the author should look)**

- **A place of the world with no way back to the starting place.** It will not be set before play and stays story-led. Stage 0 found this the hard way: Gemini left three of seven.
- A starting location that is not a place on the map. The first place is set in the middle.
- A settlement with no form. A `streets` settlement, until that form exists: it stays story-led.
- A thing whose quote does not hold its name. A thing that names a character.
- A cave or building whose chambers are joined and which has no entrance. A plain building with rooms needs none: its door is the way in, as today.
- A way that joins places which share no sheet. It is not drawn.
- A location that is not a place.

**What the checker cannot do.** It proves a quote exists and holds a direction word. It cannot tell which end of a way the word belongs to, and it cannot tell "forest" from "grass" when the quote holds both. The author's reading is the check for those. The table puts the quote beside the value so the author can see it.

**Approved means two things at once:** the stored key matches the facts, and the checker finds no problem. If a location's text is edited after approval and a quote is gone, the checker reports it and the map is not usable until the author fixes the row or takes it as their own.

## 3. The draft

`moduleMapRequest(blueprint)` builds the request text. It is sent through `callGM` with no history, as the Designer's other requests are, on the Designer's chosen model.

**What it sends:** the campaign's name, the premise, each location's name and description, the list of declared places, and the names of the module's characters and creatures (which may never be things).

**What changes from the stage 0 request.** Stage 0 found five defects. All five are fixed in the wording:

1. The region's fields may be null. The layout then uses the generator's defaults.
2. Ground is asked for by description, with examples: trees are forest, grass is heath.
3. "Beside" and "beyond" may be said of a declared place, not only of a thing.
4. A way with no stated direction is still wanted, with a null bearing. Every place that the text gives a road, path or route to should have a way.
5. The text may name a way in other words than the declared place ("old mine track" for The Old Mine Road). Match them when the meaning is plain.

Two additions: `entrance` and `joins` for a cave or building, with the mine's paragraph as the pattern; and no `known` marks, ever.

**Reading the reply.** `moduleMapFromDraft(blueprint, replyText)` takes the outermost JSON object, turns names into ids, and runs the checker. A draft with one problem is refused whole, and the Designer lists the reasons. Nothing in the editor changes.

**Applying.** An accepted draft is shown as a count before it is applied: rows new, rows changed, rows gone, rows of the author's kept. The author's rows are never replaced by a draft. A drafted row that the new draft no longer states is removed. Applying always leaves the map unapproved.

**Size.** One request covers a module of up to 40 locations. Past that the Designer says so and drafts nothing; drafting in parts is not designed yet.

**Cost.** One request per press. Stage 0: about 9,400 characters in and 6,000 out, 11.6 seconds on Gemini 3.8 Flash.

## 4. The layout

`moduleMapLayout(map, blueprint)` turns facts and the seed into what the library draws: the region's parameters and one recipe per sheet. It has no model in it and no randomness of its own. **The Designer and the game call this one function.** Otherwise the author would approve a different picture than the player gets.

**The region**

- The starting location is set in the middle of the sheet.
- A place with a way that states a direction is set in that direction from its neighbour, on ground that fits it, through the library's `region.place`.
- A place with a way that states no direction is set beside its neighbour and joined by a dotted way. Once approved, that position is the map's.
- **A place with no way is not set.** It has no spot and no sheet before play.
- A place inside another has no spot of its own.

**The sheets**

- Open country and a scattered settlement: the place's ground, an exit at the edge for each way, each thing as a mark toward its bearing.
- A building: the engine's existing plans, chosen by the place's name as today.
- A cave or building with entrances and joins: the keyed site (section 5).
- A thing with no bearing is given a free one by the layout, beside its `near` thing when it has one.
- **One placing rule.** The layout calls the same sheet recipe the game uses for story-led places (`atlasSheetRecipe`), with the declared things first. That is the ruling on con 7.
- **Headroom** (con 9): spare nameless houses, rooms and chambers, and free directions on every sheet.

**A place inside another.** Inside open country it is a mark on the parent's sheet and has a sheet of its own (Reedglass Keep in the Marsh). Inside a cave or building it is a chamber or room of the parent and has no sheet of its own (the Iron Cells in the Down Below). This is my default; see the open questions.

**Ground that does not fit.** The library looks for fitting ground near a place. It does not draw ground to fit. In stage 0 the Waystone Arch went far to the south-east to find hills. The author sees that in the drawing and has three answers: press "New ground" for another seed, remove the ground from the place, or accept it. Drawing ground to fit is possible library work and is not required here.

## 5. The keyed site (map library)

Today's story cave has one mouth and places chambers by direction from the middle. The module's mine says: "A cart entrance, marsh drainage culvert, and forest ventilation stair connect to a central haulage chamber. From there, short passages reach the cells, counterfeit workshop, and Grist's hall." The workshop is "beside Grist's hall".

**What the library must take**

- Several entrances, each with a name, and optionally the direction it faces.
- Named chambers, with no stated direction needed.
- Joins between entrances and chambers and between chambers.
- Spare nameless chambers for headroom.

**What it must give**

- A drawing in which every stated join is a passage, and no two joined things are more than one passage apart.
- A chamber with the most joins near the middle.
- A stated direction honoured where one is given.
- The same drawing for the same seed and facts.
- The lists the story cave gives today: what was placed, what found no room.
- A refusal in words when the joins cannot be drawn.

**The acceptance picture:** the Down Below from the paragraph above. Three entrances reach the haulage chamber. The cells, the workshop and the hall are each one passage from it. The workshop is beside the hall.

The interface is the library's to design, in its own repository, and is vendored here as every release is.

## 6. The Designer's Map section

A new section under Seeded Locations. Its logic lives in files of its own, as the author assistant's does.

**The parts**

- **Head.** The map's state in words: no map, drafted and unapproved, approved, or approved but the text has changed. Buttons: Draft the map, New ground, Approve, Remove the map.
- **The table.** One block per place, in the locations' order. Each block has the place's row (kind, ground, form, inside), its ways, and its things. A cave or building also shows entrances and joins.
- **Each row** shows its values as pick-lists, its source (the quote, or "author"), and a delete button. Each block has "add a way" and "add a thing".
- **The checker panel.** Problems, then warnings, each naming its row. Clicking one opens the row. Approve is disabled while there is a problem.
- **The drawing.** The region and the sheet of the open place, redrawn after an edit. A switch shows the GM's copy or the player's copy on arrival. A sheet the library refuses shows the refusal in its place.

**What follows an edit elsewhere in the Designer**

- Renaming a location renames its place.
- Deleting a location removes its place, its ways and its things, and the status line says how many rows went.
- Editing a description reruns the checker. A quote that is gone becomes a problem on its row, with two buttons: "make it mine" and "delete".
- The Designer's own review, generate and prose tools leave the map alone.

**Waiting.** Draft the map rides the status line's ticker, as every model wait in the Designer does. A failed request says why and changes nothing.

**Saving.** The map is part of the working draft, so autosave and recovery cover it. An unapproved map is saved with the file. The game will ignore it.

**Publishing.** A blueprint may be published with no map or an unapproved one. The Designer says so before it publishes: "This module has no approved map and will play story-led."

## 7. Files

| File | Job | Loaded by |
|---|---|---|
| `module-map.js` | The format's lists, the checker, the approval key | Designer now, game later |
| `module-map-draft.js` | The request text, reading a reply, merging a draft | Designer |
| `module-map-layout.js` | Facts and seed to region parameters and sheet recipes | Designer now, game later |
| `designer-map.js` | The Map section: table, checker panel, drawing, buttons | Designer |

- The Designer also loads the map library and the engine's sheet and region files, as the game does. A test derived from the page checks it loads every file the layout calls.
- All ES5, no dependencies. Designer-only commits bump `BP_DESIGNER_VERSION`.
- None of these touch the prompt, the parser or a save. A commit that adds a file to `index.html` belongs to the game side.

## 8. Tests

- **The checker:** accepts the stage 0 answer key; refuses each planted error by name; warns for a place with no way; flags a quote that left the text.
- **The key:** the same facts give the same key in any field order; any edit changes it.
- **The request:** holds each rule; names every character; sends no `known` mark.
- **Reading a reply:** the three real replies saved by stage 0 are the fixtures. Sonnet's and Gemini's are accepted, Haiku's is read under the new null rule.
- **The layout:** the same facts and seed give the same recipes, in Node and in Chrome; a place with no way has no spot; the answer key's region puts each stated direction where the text has it.
- **No effect on the game:** a campaign started from a blueprint with a `moduleMap` field and one without gives the same world, memory and prompt bytes, until the game side is built.
- **The Designer, in a browser,** through its test seam with the model call intercepted: draft, refuse, apply, edit, approve, save, reload, rename a location, edit a description.
- **Sabotage batteries** for each of the above, one subject each.

## 9. The order of the build

Each step ends with something the owner looks at.

| Step | What is built | What the owner looks at |
|---|---|---|
| 1 | The format and the checker. The no-effect proof. A check that the catalog server keeps the new field. **Built 2026-11-29.** | A short report |
| 2 | The keyed site, in the map library, vendored here | The Down Below drawn from its paragraph |
| 3 | The layout | The region and every sheet of The Silence Between Leaves, from the answer key |
| 4 | The Designer's Map section: draft, table, checker panel | Drafting the module's map in the Designer and correcting it |
| 5 | The drawing, New ground, Approve, saving | An approved map in the blueprint file |

After step 5: the game side, with its own design and the drift review. Then maps for the other shelf blueprints, drafted and approved by the owner.

**Step 1, as built**

- `module-map.js` holds `ModuleMap`: the lists, `check`, `key`, `state`, `usable`, `empty`, `newId`. It names nothing outside itself and is loaded by no page yet.
- The stage 0 answer key, in the stored format, is the fixture (`dev/fixture-806-silence-map.json`): accepted, no warning, approved.
- 19 tests (`dev/tests-806-module-map.js`) and 96 sabotage clauses (`dev/sabotage-806-module-map.js`), all proven.
- **No effect on the game, tested.** With the field and without it, applying the blueprint gives the same world, the same memory and the same prompt. Normalizing keeps the map byte for byte. A map counts as content, so adding one advances the edition.
- **A tripwire for the game side.** One test lists the files that may name the field. Today that is `module-map.js` alone. The game reading the map must add itself to that list on purpose.
- **The catalog server keeps the field.** Both write paths store the blueprint whole as text, with no list of allowed fields (read at server 1.16.1). Its own check accepts The Silence Between Leaves with the map. The map adds 5,438 bytes to a 1 MiB budget.

## 10. Defaults I chose, and open questions

**Defaults.** Each is my reading. Say so if one is wrong.

1. A place inside a cave or building is a chamber of its parent and has no sheet of its own.
2. A `streets` settlement stays story-led until the street form exists. It is not drawn as scattered in the meantime.
3. The Designer's Generate does not draft a map. The author presses the button.
4. Publishing is not blocked by a missing or unapproved map. The Designer says what will happen.
5. An author's row is never replaced by a draft.
6. Changing the seed clears the approval.
7. `known` marks go on ways and things, never on places.

**Open**

- **Settled in step 1:** the catalog server keeps a field it does not know.
- How many things a sheet holds with headroom. Measured in step 3.
- A map library release that draws a seed differently would change an approved drawing. Answered in the game-side design, section 9: a gate at vendoring time, kept spots, and it is said.
- Places only heard of. **Ruled 2026-11-30:** a declared place is shown where it lies once heard of (the game-side design, section 3).

## 11. As built: steps 2 to 5, and what changed from this design

**The Designer's panes are tabs** (owner 2026-11-29, with a sketch; asked which names, the owner chose one tab per pane with short names). Main, Story, NPCs, Creatures, Locations, **Maps**, Custom Classes, Class Roster, World Ages, Rules, and Review when there is one. One pane shows at a time and only that one is built. So the map is a tab, not a section under Seeded Locations.

**Step 2, the keyed site.** TnD Maps 0.29.0, vendored: `site.keyed` on a cave takes entrances, chambers, joins, beside pairs and spare chambers. Every stated join is one passage, the most joined chamber is at the middle, each entrance is a way in under the map's own id. The Down Below draws as its paragraph describes it. **A keyed building is not built**; a building whose rooms are joined is drawn as a plain one, and the layout says so.

**Step 3, the layout** (`module-map-layout.js`). As designed, with three findings:

- **A sheet holds eight things.** Measured on a sheet of four ways and eight things: the library sets two things on one direction apart, and a thing may stand toward a way's direction. So a thing takes the least crowded direction, and the cap of eight stands.
- **What the joins do not reach is routed.** A thing no join reaches takes a spare chamber toward a direction; the layout asks the library where the spares fall and turns the thing until it has one. An entrance that joins nothing is listed and said. A cave with no joined entrance is today's one-mouth cave.
- **The sheet's seed follows the place's id,** so a renamed place keeps its drawing.

**Step 4, the draft** (`module-map-draft.js`) **and step 5, the Maps tab** (`designer-map.js`). As designed, with these differences:

- A draft is shown as a proposal with its counts and warnings, and applied or discarded whole. There is no row-by-row acceptance.
- A row keeps its id across drafts. A draft never removes a place: a place is a location, and the draft does not own the Locations tab.
- A name the draft points at that matches nothing (a near, a lead, a join) is left out and said. It does not refuse the draft.
- An unchanged redraft leaves an approval standing, because the key did not change. Any changed fact drops it.
- The pane starts clean for each document. A draft waiting to be applied does not follow the author into another blueprint; the first tests caught that it did.
- "The player, on arrival" shows the starting place with only what the author marked. It is a preview of the marks, drawn by the Designer; the game's own reveal is not built.
- The three `module-map` files are network-first in the service worker, so a Designer-only change is never served stale.

**The live check.** `dev/draft-module-map.js <blueprint> [model] --out <dir>` sends the Designer's request to a real model on a key held in the shell, reads the reply with the same reader, and draws the result. The first request was read against the three replies recorded in the pictures-only test. The request as #807 left it met one real model on 2026-11-30: Gemini 3.8 Flash, accepted, the mine's three entrances and six joins exact, five of the key's seven ways, thirteen of its sixteen things, one place left with no way. The record: [audits/module-map-live-2026-11-30](../audits/module-map-live-2026-11-30/README.md).

**Proof.** Tests: `dev/tests-806-module-map.js` (19), `-draft.js` (8), `-layout.js` (10), `tests-806-designer-tabs-browser.js` (6), `tests-806-designer-maps-browser.js` (8). Sabotage batteries, every clause proven: the checker 96, the draft 46, the layout 52, the tabs 26, the Maps tab 59. The map library has its own tests and a 31-clause battery.

## 12. The independent review (2026-11-29)

One reviewer read the whole batch and reported 25 findings, each reproduced. The four that saved wrong data, lost work or ran script from a file, and five more, are fixed in Designer v0.87, each with a test: no link from a location outlives its map; a Review fix that renames a location keeps its place; a waiting draft is read again when it is applied; a map whose rows are not of the format's shape builds no table; rows that go with a location are said wherever they went; a place that never had a location is left for the checker; the layout's notes and the library's unplaced list are shown under the drawing; a reference is a row's id as text. The other sixteen were fixed the same day in row #807 (Designer v0.88), on the owner's word: the approval is now a stamp that also covers the starting place and the region's name (`ModuleMap.stamp`); the layout asks the library where a building's rooms fall; it says every join, direction and thing it cannot draw; the draft reader counts what will be saved and leaves out, with a note, what the author's map cannot take. No second reviewer read those fixes. The record: [audits/AUDIT_2026-11-29_806_review.md](../audits/AUDIT_2026-11-29_806_review.md).

## The icon a thing wears (#809, 2026-11-30)

The owner found that renaming "Mossy stones" to "Mossy Stones" changed its mark, and asked for an icon library.

**Why the rename changed the mark.** Two rules: a thing wears the mark its name's last word says ("stones": a ring of standing stones), and a capitalised name was read as a proper name and got the plain mark.

**Ruled by the chips**

- On a module's map the last word decides, capitals or not. The story's own things keep the old rule: a capitalised name is a name.
- A new icon is a line drawing: a few strokes in a box of 100, drawn in the map's own ink. It matches the other marks and turns light on the dark map.
- A blueprint's icons are kept in the blueprint, in their own section of the picker, with import and export as SVG files.

**Built**

- `mark` on a thing: one of the map library's marks, `plain`, or the id of an icon. `icons` on the map: the blueprint's own. Both are in the approval key.
- The layout answers what a thing wears (`ModuleMapLayout.mark`), and the Designer's button shows that answer.
- The marks reach the sheet recipe by an argument of their own. A record never states its mark: the public map takes no classification from a record (#733). An existing test caught the first build, which read a `kind` off any record.
- An icon is drawn by a model from a few words, or read off an SVG file. Either is shown first and added only on the author's word.
- An SVG file is read as lines and nothing else: it is parsed in a document of its own, and a fresh element is made for each shape with only its geometry. Its scripts, styles, colours and text are not used.
- An exported icon reads back as the same icon.

**Limits**

- A chamber of a cave or a room of a building wears no mark; the checker says so if one is set.
- A blueprint holds 24 icons; an icon holds 24 strokes and 400 points.
- The icons are this blueprint's only. There is no shelf across blueprints; export and import carry one over.
