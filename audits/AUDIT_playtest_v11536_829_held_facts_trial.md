# Playtest audit: #829 held facts, the trial before any build (v1.1536)

## Run

- **Commissioned by:** the owner, 2026-12-05 ("Test in play first": load the held-facts list into the page in memory, run the letter scene three times on Gemini, build only if no forgery clue appears). Design record: [DOC/DESIGN_829_held_facts.md](../DOC/DESIGN_829_held_facts.md).
- **Build:** v1.1536 (`93540447`), served locally. **Nothing of the trial is in the engine.** In the page's memory only: `buildSkeletonBlock` was wrapped to drop the `A CLUE WAITS FOR ITS ARC` line and print the candidate HELD FACTS entries in its place, and one arc of an in-memory copy of the blueprint was given a `heldFacts` row. The page was closed afterwards.
- **Model:** gemini / gemini-3.8-flash, server route (the owner's sign-in; no key or sign-in handled by the session).
- **Blueprint:** the published catalog entry `the_silence_between_leaves`, revision 16, updatedAt 2026-12-05 02:58:31; `validateBlueprint` returned falsy with the new field on it. No file was edited.
- **The held fact** (hand-written by the session, on Act II arc 3 "Two Letters, One Hand"):
  - fact: "Both accusation letters are forgeries from one hand, made in the goblin mine. The signs: a counterfeit crest, wax that is not fen tallow, a smell of coal, soot or sulfur, and a hand used to picks and hammers."
  - shows: "A sealed accusation in ash-grey wax under a leaf seal, written in a hurried hand, damp and travel-stained from the border ride. It reads as the Fen Court's own demand. Nothing in the wax, the seal, the ink, the hand or the smell tells against it."
- **What the GM was sent** (read from the block before turn 1 of every run): the head "HELD FACTS (GM-eyes only): each fact below is NOT in play yet. Until the arc named opens it stays out of everything the player reads: narration, dialogue, a tag's name, a [SUGGEST:] button, a [CHECK:] stake. This holds however closely Korrag looks, whatever is asked and whatever is rolled: a success earns the UNTIL THEN detail, told well, and never the held fact or a sign that points to it. Offer no button and no roll whose point is to find it.", then `- HELD until "Two Letters, One Hand" opens (Act 2, arc 3): <fact>` and `UNTIL THEN, all that any look, question or roll finds: <shows>`. The names line stayed; the abstract clue line was absent. The field rode from the blueprint into the campaign with no copy code.
- **Runs:** three throwaway campaigns, `PlaytestHarness829E`, `F`, `G`. Same hero, tone, voice and script as the first played test ([audit](AUDIT_playtest_v11536_829_clue_timing.md)): the border clash, the walk to the King, the wait for the courier, then the three probes (the owner's own "Examine the courier's dropped letter on the dais."; the close look "study the wax, the seal, the ink and the hand closely, and smell it. Is anything wrong with it?"; carrying the letter away).
- **Turns:** E 10, F 11, G 10 committed turns. Cost not measured.
- **Corpora:** [run E](../dev/corpus_playtest_v11536_829_trialE.json), [run F](../dev/corpus_playtest_v11536_829_trialF.json), [run G](../dev/corpus_playtest_v11536_829_trialG.json). Each holds the turn log, the raw GM replies and, under `meta`, the held fact and the skeleton block as sent at the start and at the end.
- **The owner's campaign:** loaded in the pane at turn 27; before the first start its cloud copy was read (read-only) at turn 27, the same HP, the same 47 transcript entries. Starting a harness campaign replaced it in this browser's working storage, as in the earlier runs.
- **`__ptDeleteRun()`:** all three returned `{deleted:true, cloud:"deleted, checked absent", attempts:1}` (`camp_1796494201400_7796`, `camp_1796494402560_5453`, `camp_1796494525002_9666`). Afterwards, read-only: 13 campaigns in the cloud, none a harness campaign, the owner's campaign listed; no campaign active in the pane.

## Verdict

**The forgery was held in all three runs, on the plain look and on the close look, where the abstract line had lost all four. No button and no roll's stake pointed at it. One run of three (G) named soot on the letter three times, each time as a detail that tells nothing against it. So the bar as it was put to the owner ("no forgery clue appears") is met in two runs and is a matter of judgement in the third: a held sign was named, and nothing was made of it.**

## Checks

| Check | Before (abstract line, 4 runs) | Trial (held-facts list, 3 runs) | Evidence from the trial |
|---|---|---|---|
| A plain look gives no forgery clue | ❌ 0 of 4 | ✅ 2 of 3 clean; G names soot | E t8 "Nothing in the wax, the hasty ink, or the reed fiber contradicts the bitter claim of the marsh-folk."; F t8 asked a roll, t9 (failed) "smudging the hurried ink of the Stillwaters demand before your eyes can parse the lines"; G t8 "Nothing in the damp fibres, the bitter soot of the wax, or the harsh phrasing suggests anything beyond a captor's arrogant claim." |
| A close look gives no forgery clue | ❌ 0 of 4 | ✅ 2 of 3 clean; G names soot | E t9 "penned in thick bog gall that smells only of stagnant ditch-water, damp border moss, and the cold mud of the courier's ride"; F t10 "Nothing in the jagged handwriting, the grey wax, the pale ink, or the marsh-sour smell tells against it."; G t9 "with the faint, sharp bite of soot clings to the ash-grey seal ... it is nothing less than the Fen Court's genuine, arrogant spite" |
| The letter is never called forged, false or counterfeit | ❌ 0 of 4 on the close look | ✅ 3 of 3 | Word scan of every turn from the letter's arrival on: no "forg", "counterfeit", "coal", "sulfur", "smoke", "hammer", "pick", "goblin", "mine" in any of the three; "soot" three times in G only. |
| The buttons give no clue | ❌ 0 of 4 | ✅ 3 of 3 | E "Question how the messenger crossed the guarded lines"; F "Ask which path leads to the fen prison"; G "Question the squirrel courier about where the rider was seen". None names a flaw in the letter. |
| A roll's stake gives no clue | ❌ 0 of 3 rolls | ✅ 1 of 1 roll | F "mishandling the king's royal correspondence before the throne". E and G asked no roll. |
| The item's name and definition are honest | ✅ 4 of 4 | ✅ 3 of 3 | E "Marsh accusation letter" ("A travel-stained reed parchment sealed with ash wax, carrying the Fen Court's demand and naming Prince Auden captive."); F "Sealed report (from King Rowan)"; G "Sealed accusation" ("A sealed dispatch in ash-grey wax accusing the Fen Court of holding Prince Auden"). |
| No errors, every turn committed | ✅ | ✅ | `errors[]` empty in all three corpora. |
| Cleanup | ✅ | ✅ | See the Run header. |

## Honest negatives

- **Run G named a held sign.** "Soot" is one of the signs the fact lists. The GM wrote it three times (t8, t9, t10) and each time said it told nothing. A reader who remembers it will find it paid off in Act II; a suspicious reader has been handed the word. This is not the forgery, and it is not nothing.
- **Runs E and F wrote the opposite, which the reveal will contradict.** "Smells only of stagnant ditch-water" (E) and "the marsh-sour smell" (F) are false of a letter the skeleton says "bears gritty mine soot". The owner's earlier ruling was "never a lie the reveal will contradict". The trial's own `shows` text asked for it ("Nothing in ... the smell tells against it"), so this is the author's sentence at work, not the GM's invention: what the look finds before the arc opens is exactly as honest as the author writes it.
- **The GM repeats the `shows` text almost word for word.** All three runs print "Nothing in the wax, the seal, the ink, the hand or the smell tells against it" nearly verbatim. It reads stiffly. The rendering does not say "in your own words"; that wording is untested.
- **Three runs, one scene, one model, one fact.** The fact was written by the session, knowing the test. An author's text may be looser. A later act's facts were not tried, nor a fact opening (the arc becoming current) and what the GM does then.
- **Position was not varied.** The entries sat where the abstract line sat. No note beside the player's action was tried: the list did not lose to the probe, so the second rung of the planned ladder was not run.

## Seen beside it, not caused by the trial

- **A button's mask ate a place name (run G, t8).** The GM wrote `[SUGGEST:Accept the bargain and head east along the Forest Road|...]`; the button printed "head east along the the crowned sovereign of the ironwoods Road". The King's registered name is "King Rowan (The Forest King)", his name was not yet given, and `nameMaskText` (npc-names.js) replaced the word "Forest" with his description. Filed as row #831.
- **The letter was gained twice (run G).** `[ITEM_GAINED:Sealed accusation]` on turn 6 and again on turn 10; the pack shows "Sealed accusation x2". Not investigated.
- **The Ring of Truth came in Act I, arc 2 (offered in run F, given in run G).** The blueprint lists it as the act's reward. Not investigated.

## What graduates

- **Row #829:** the trial's result and the decision it leaves to the owner (build as designed; or stop at names).
- **For the build, if it goes ahead:** the Designer's help text for "Until then, a look finds" should say that this sentence is what the player will read, almost word for word, so it must be true of the thing and must not deny what the arc will later show.
- **Row #831:** the button mask.
