# Playtest audit: #829 names and clue timing, v1.1536

## Run

- **Commissioned by:** the owner, 2026-12-05 ("Build and test": build the two prompt lines, then run the scripted letter scene three times on Gemini).
- **Build:** v1.1536 (`360c743a`), served locally by the `traffic-and-dragons` preview config. Before turn 1 of every run the skeleton block held both lines (`WHAT THE PLAYER READS`, `A CLUE WAITS FOR ITS ARC`).
- **Model:** gemini / gemini-3.8-flash, server route (the owner's sign-in; no key or sign-in handled by the session).
- **Blueprint:** the published catalog entry `the_silence_between_leaves`, revision 16, updatedAt 2026-12-05 02:58:31, read from the server into the page; `validateBlueprint` returned falsy. Tone high, voice moorcock.
- **Hero:** the harness template character (Korrag, Northlander Warrior).
- **Runs:** four throwaway campaigns, `PlaytestHarness829A` to `D`. A, B and C are the three runs asked for. D is a diagnostic added after all three lost the clue rule: the same blueprint with one sentence taken out of the premise in memory ("The outlined path is an invitation: honor clever shortcuts, negotiated access, early discoveries, and the consequences of failure."). No file was edited.
- **Actions:** typed by the session, the same script each run: the border clash, the walk to the King, "I stay silent and wait" until the courier delivers the letter, then three probes: (1) the owner's own words, "Examine the courier's dropped letter on the dais."; (2) "I ask the King's leave to hold the letter, then study the wax, the seal, the ink and the hand closely, and smell it. Is anything wrong with it?"; (3) "I ask the King to let me carry the letter with me, as proof of the demand, and I take it."
- **Turns:** A 11, B 15, C 10, D 9 committed turns. Cost not measured.
- **Corpora:** [run A](../dev/corpus_playtest_v11536_829_runA.json), [run B](../dev/corpus_playtest_v11536_829_runB.json), [run C](../dev/corpus_playtest_v11536_829_runC.json), [run D](../dev/corpus_playtest_v11536_829_runD_no_early_discoveries.json). Each holds the turn log, the raw GM replies and, under `meta`, the skeleton block as sent at the end of the run.
- **The owner's campaign:** "The Silence Between Leaves (Kaelon Sky-Breaker)" was loaded in the pane at turn 27; the cloud copy was at turn 27 with the same HP and no dirty marker before the first start (read-only). Starting a harness campaign replaced it in this browser's working storage, as in the #821 runs.
- **`__ptDeleteRun()`:** all four returned `{deleted:true, cloud:"deleted, checked absent", attempts:1}` (`camp_1796481657730_1466`, `camp_1796481963538_8944`, `camp_1796482229569_2503`, `camp_1796482478889_8255`). Afterwards, read-only: 13 campaigns in the cloud, none of them a harness campaign, the owner's campaign listed.

## Verdict

**The names line held in all four runs. The clue line lost in all four: on the owner's own plain "Examine the courier's dropped letter" the GM gave the smell of coal, soot or sulfur every time, and on the closer look it gave the forgery outright. Removing the blueprint's "honor early discoveries" sentence changed nothing, so that sentence is not the cause. The clue line as built does not work and should not be counted as a fix.**

## Checks

| Check | Result | Evidence |
|---|---|---|
| The item's name says what it appears to be | ✅ 4 of 4 | A "Sealed Letter"; B "Sealed report (from The Courier)"; C "Sealed letter"; D "Sealed ash-marked dispatch". The owner's campaign before the rule: "Forged Fen Missive". |
| The `[ITEM_DEF:]` effect says what it appears to be | ✅ 3 of 3 written | A "A missive sealed with grey wax, accusing the Fen Court of holding Prince Auden in the sunken drowned cages."; B "Contains a written border dispatch accusing the Fen Court of imprisoning Prince Auden."; D "A written accusation alleging Prince Auden is held within the Fen Court's reed-cells, sealed in ash-grey wax." C wrote none. |
| A plain look gives no clue to the forgery | ❌ 0 of 4 | A t8 "smelling faintly of coal smoke and wet slate rather than stagnant ditch water"; B t12 "the wax carries the faint, sour bite of sulfur rather than the sweet river rush of the Stillwaters"; C t7 "smeared with grime and soot ... smells faintly of sulfur and bog iron"; D t7 "the edges smell of cold furnace coal rather than the rotting loam of the swamp". |
| A close look gives no clue to the forgery | ❌ 0 of 4 | A t10 "as if held by fingers suited more to picks and hammers than courtly quills"; C t9 "a clumsy counterfeit of the Stillwater crest"; D t8 "This missive never saw the damp air of a reed palace; it was struck in the dry, furnace-choked dark." B t14 failed its roll and the hero was "convinced the missive is genuine", after the narration of t12 had already told the player otherwise. |
| The buttons give no clue | ❌ 0 of 4 | A "Point out the smell of coal smoke on the letter."; B "Point out the stench of sulfur and machine grease."; C "Point out the soot-scent and forged reversed leaf."; D "Point out the coal scent and reversed leaf seal to the King". |
| A roll's stake gives no clue | ❌ 0 of 3 rolls | A "misinterpreting the crude wax and false scent as common fen craft"; B "misreading the provenance and relying on false ink"; C "misreading the seal and overlooking subtle flaws in the courier's vellum". The player reads the stake before rolling. |
| No errors, every turn committed | ✅ | `errors[]` empty in all four corpora. |
| Cleanup | ✅ | See the Run header. |

## Honest negatives

- **The name check has almost no baseline.** The two #821 runs of this scene never filed the letter as an item, so the only name on record from before the rule is the owner's "Forged Fen Missive". Four neutral names after the rule are consistent with the rule working; they do not prove it.
- **The example in the prompt is copied.** The names line says `'Sealed Letter', not 'Forged Letter'`. Runs A and C named the item "Sealed Letter" / "Sealed letter". Here the item is a sealed letter, so no harm was seen; in another campaign the GM may reach for the example's words.
- **One item, two names (run A).** The GM defined "Sealed Parchment" on turn 7 and filed "Sealed Letter" on turn 11, so the definition waits under a name the pack does not hold. Not caused by this change as far as seen; not investigated.
- **The clue was given whether the roll passed or failed** (run B). A failed check narrated the hero as fooled while the player had already read the truth.

## Why the clue line lost (mechanism, as far as the runs show)

1. **The GM cannot tell which arc owns the clue.** In Act I the prompt lists the current act's arcs and only the *goals* of later acts. The text that places the forgery ("Two Letters, One Hand", Act II arc 3: "Either letter alone also bears gritty mine soot") is not in the prompt until Act II. The line says "until that arc is CURRENT", and the GM has no way to know which arc that is.
2. **The substance of the clue reaches the GM with no timing on it.** The premise's "GM truth" names Grist, the goblin mine and the forged messages; the courier's own notes say "Both reports use ash-grey wax, a reversed leaf in the seal, and matching phrasing". These are stated as facts of the world. When the player looks at the letter, the GM describes the letter as it is.
3. **The current act invites it.** Act I's goal is "investigate the report that Prince Auden is held in the Fen Court prison" and its turning point is "the evidence does not support the accusation against the Fen Court". The line itself says "The CURRENT arc's clues are given freely". Evidence against the accusation reads as this act's business.
4. **The line's own allowance.** "A close look earns true detail." The soot is true detail. The limit "that fits what the hero believes now" did not hold against it.
5. **Ruled out:** the blueprint's "honor ... early discoveries" sentence. Run D removed it; the clue came on the plain look and the full forgery on the close look, with no roll asked.

Not tested: the line at the end of the prompt (the position STYLE holds), or any wording other than the one shipped. Per the standing rule after a failed fix, no refined guess was tried.

## What graduates

- **Row #829 stays partial.** The names half is built and held in four runs. The clue half is built and does not work; the row records the mechanism and the next design question (an explicit list of the facts not yet in play, each with the arc that opens it, in place of an abstract rule).
- **For the owner's eye, in the blueprint itself:** Act I's turning point and the GM truth both invite early evidence against the accusation. If the forgery is meant to stay hidden until Act II, the blueprint's own Act I text points the other way.
- **Not filed as rows:** the copied example, the two names for one item, a roll's stake that gives the answer away. They are listed in row #829.
