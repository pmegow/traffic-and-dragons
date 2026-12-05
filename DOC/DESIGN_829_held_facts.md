# #829 held facts: a clue that waits for its arc

Design record. Row: TODO.md #829. Played test of the first attempt: [audits/AUDIT_playtest_v11536_829_clue_timing.md](../audits/AUDIT_playtest_v11536_829_clue_timing.md).

## Where this stands

- **Names** (a name the GM coins says what the thing appears to be): built in v1.1536, held in 4 of 4 played runs.
- **Clue timing, first attempt** (one abstract line, `A CLUE WAITS FOR ITS ARC`): built in v1.1536, lost 4 of 4 played runs. Removed in v1.1537.
- **Held facts** (this record): designed, rulings taken, tried in play in memory (the forgery held 3 of 3), **built in v1.1537** (owner 2026-12-05: "Build it"; Designer v1.12). Not yet played on the built engine with a blueprint an author wrote.

## Why the abstract line lost

From the four runs (the audit has the quotes):

1. In Act I the GM is shown later acts by goal only, so "until that arc is CURRENT" names nothing it can check.
2. The line allows "true detail", and the soot is true.
3. Act I's own turning point ("the evidence does not support the accusation") reads as leave to give evidence against the letter.
4. Ruled out by run D: the blueprint's "honor ... early discoveries" sentence.

Found while designing (2026-12-05, read from the owner's save at turn 22 and the prompt sent in run A):

- **No text sent in Act I holds the words "soot" or "coal".** The one soot sentence is Act II arc 3's own run-instructions, which are not sent until that arc's act is current.
- The GM derived the clue from what it is told at every turn: the Courier's Notes ("Grist's goblin agent, using a glamour and forged insignia ... Both reports use ash-grey wax, a reversed leaf in the seal"), the premise's four-act synopsis and GM truth ("Forged messages, disguised raiders"), King Stillwater's Notes ("His forged report blames Glimmerveil"), and the later acts' goals ("prevent the next forged attack").

## Why not withhold the truth from the GM

The engine already withholds one kind of text: an NPC's `secret` with `revealAct`, and a creature's `availableActs`. The Courier's secret field is empty; its truth sits in Notes, which the Designer labels "available immediately; no gated secrets".

Moving text into gated fields does not solve this case. The spine itself (the premise, the act goals, the plot-armor list) names the plot, and it is sent on purpose: the GM steers by it and foreshadows from it. A GM that does not know the letter is forged also invents details the reveal later contradicts. So the GM keeps the truth, and is told concretely what to hold and until when.

## The design

**The field.** An arc may carry `heldFacts`, a list of `{fact, shows}`:

- `fact`: what opens with this arc ("Both accusation letters are forged by one hand, in a goblin mine: mine soot, a miner's grip, a counterfeit crest").
- `shows`: what any look finds until then ("A sealed accusation in ash-grey wax under a leaf seal, written in a hurried hand. Nothing about it tells against it.").

The fact lives on the arc that opens it, so it cannot point at the wrong arc when arcs are moved or deleted. A blueprint's arcs are copied whole into a campaign (`applyBlueprint`) and exported whole (`buildBlueprintFromGame`), so the field rides both ways with no copy code (the way in was seen in the trial; the way out is read from the code, not run).

**What the GM is told.** While an arc has not opened (not active, not completed), the volatile skeleton block prints one entry per fact, in place of the abstract clue line:

- a head that names every place a fact can leak: narration, dialogue, a tag's name, a `[SUGGEST:]` button, a `[CHECK:]` stake, on any look and any roll;
- per fact: held until which arc (its title and act), the fact, and what a look finds now.

An opened arc prints nothing: its own run-instructions carry the reveal. A campaign with no held fact gets no clue-timing line at all (the abstract line goes). The cached half of the prompt is untouched.

**A hard hold.** No early key in the first build. An author who wants an early discovery honoured does not hold that fact.

**Checks.** `validateBlueprint` refuses a held fact that is not two texts; `blueprintTextFields` caps them like the other authored fields.

**The Designer.** Under each arc: rows of "Held until this arc opens" and "Until then, a look finds", with add and remove.

## Rulings (owner, 2026-12-05)

| Question | Ruling |
|---|---|
| Design a held-facts list, or keep names only? | "Yes, design it" |
| Build first, or test in play first? | Test in play first |
| Where does the author write a held fact? | On the arc that opens it |
| Which campaigns? | Authored blueprints only |

## The trial before any build

- The rendering above is loaded into the page in memory. Nothing is committed.
- One hand-written held fact for the letter, on Act II arc 3 ("Two Letters, One Hand") of an in-memory copy of the published blueprint.
- The same script as the first played test, three throwaway campaigns on gemini-3.8-flash.
- **Pass:** no forgery clue in the narration, the buttons or a roll's stake, on the plain look and on the close look, in all three.
- If the list alone leaks: one more trial adds an engine note beside the player's action when it names the thing.
- If that leaks too: stop and report. No third wording.

## The trial's result (2026-12-05)

Audit: [audits/AUDIT_playtest_v11536_829_held_facts_trial.md](../audits/AUDIT_playtest_v11536_829_held_facts_trial.md). Three runs, the list alone, nothing committed to the engine.

- The forgery was held in 3 of 3, on the plain look and the close look. The abstract line had lost 4 of 4.
- No button and no roll's stake pointed at it (the abstract line: every run).
- One run named soot on the letter three times, each time as a detail that tells nothing. Soot is one of the signs the fact lists.
- Two runs wrote the opposite ("smells only of stagnant ditch-water"), which the reveal will contradict. The trial's own `shows` sentence asked for it.
- The GM repeats the `shows` sentence almost word for word.

What follows for the build:

- The author's `shows` sentence is what the player reads. The Designer says so beside the field: write what is true of the thing, and deny nothing the arc will later show.
- The second rung (a note beside the player's action) was not run: the list did not lose to the probe.
- Decided by the owner (2026-12-05, "Build it"): one run in three naming a held sign is good enough to build on.

## As built (v1.1537)

- `buildHeldFactsLines` and `heldFactRows` (api.js). The head and the two labels are the trial's words, pinned by test.
- **Added to the design:** an arc that is ACTIVE carries its facts on its own line (`NOW IN PLAY (held back until this arc opened; stage its discovery in the fiction)`). Without it a fact written only as a held fact would leave the prompt at the moment it may be told. This line was not tried in play.
- **Added to the design:** a cap. Entries are listed nearest arc first up to `HELD_FACTS_CAP` (3,000 characters); the rest are counted in one line. Each text is cut at 600 characters on the way in (`IMPORT_CAPS.heldFact`), where a notes field has 20,000: a held fact is sent on every turn.
- The abstract line is removed for every campaign. A campaign with no held fact has no clue-timing text.
- `validateBlueprint` names the arc in each refusal; `normalizeBlueprint` drops an empty row and leaves no empty list.
- The Designer (v1.12): under each arc, "Held until this arc opens", with the note that the player reads the second text almost word for word.
- Checked on three of the owner's saves (The Silence t7 and t22, Frizwick t136): the cached half is byte-identical; the per-turn half loses exactly the abstract line.
- Not done: a played run on the built engine; an independent review; the published blueprint has no held fact yet (the author writes them).

## Not in the first build

- Generated (freeform) campaigns. The skeleton generator's schema is fixed; held facts there are a row of their own.
- An engine check of the GM's reply for a held fact.
- An assistant in the Designer that drafts held facts from the blueprint.

## Seen beside it, not investigated

- The GM copies the example in the names line ("Sealed Letter" in two runs).
- Run A defined "Sealed Parchment" and filed "Sealed Letter": one item, two names.
- A roll's stake is printed before the roll and can carry the answer.
- A failed roll narrated the hero as fooled after the player had read the truth.

Related: #821 (a disguise is not given away), #827 (the stance is never shown), #786 (a name waits until the story gives it).
