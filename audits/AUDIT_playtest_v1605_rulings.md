# AUDIT: the rulings on rows 861, 877 and 878 on the real model, v1.1605 (2026-12-15)

**Run.** Old and new wording compared on Gemini 3.8 Flash (the default GM) through the signed-in game page (v1.1599), with the candidate wording put into the request. 176 answers, $2.55. Corpus: [`dev/corpus_playtest_v1605_rulings.json`](../dev/corpus_playtest_v1605_rulings.json).

**Isolation.** Own tabs with storage in memory; the network let through the model calls and read-only account checks. Every save the throwaway campaigns tried was refused. No campaign of the owner's was loaded.

**Verdict.** The first pacing wording (v1.1602) had a fault no test could show: the GM closed the arc and left its quest open. The repaired wording ships in v1.1605. The starting health works. The line about orders does no harm and was not needed in these scenes.

## Row 861: the pacing note

Five scenes of one arc ("infiltrate the hidden arena and find the source of the fighters' strength"). Only the third shows the outcome.

| Scene | Replies that closed the arc: old | first new | shipped |
|---|---|---|---|
| A fifth slow turn in a tavern | 0 of 8 | 0 of 8 | 0 of 4 |
| An NPC promises to lead the way | 0 of 8 | 0 of 8 | 0 of 4 |
| **The outcome is shown** | 16 of 16 | 8 of 8 | 8 of 8 |
| The search is handed to somebody else | 0 of 8 | 0 of 8 | not run |
| The hero flees without the answer | 0 of 8 | 0 of 8 | 0 of 8 |

**The quest of the arc, closed in the same reply where the outcome is shown:**

| Old wording | First new wording (v1.1602) | Old first sentence, new rest | **Shipped (v1.1605)** |
|---|---|---|---|
| 13 of 16 | **1 of 8** | 2 of 8 | **8 of 8** |

- The shipped wording asks for it: "close its quest and emit [ARC_COMPLETE:title] in the same reply".
- The old wording closed no arc early in 32 replies. So the early closes of row 861 were not reproduced here, and the new wording is not proven to prevent them; it is proven to do no harm.
- In the slow scene both wordings bring in something new in every reply read (a stranger, a raid, a rumour).

## Row 878: the starting health

Four characters joining the party, four times each. All 16 answers are right: a bleeding thigh "wounded", a poisoned man with a failing pulse "dying", a wound the healer closed "healthy", an exhausted man with an old scar "healthy". No wound appears in any of the 16 appearances.

**Found while preparing this run:** the request for a joining companion's sheet had sent every recent event as the text "[object Object]" (game.js `buildCompanionSheetPrompt`), so the model never read what had happened to them. Fixed in v1.1605 with a test. The run used the repaired text.

## Row 877: an order wins

Three orders in a fight (drag a man clear and strike no one; shoot the archer; run and ring the bell), four rounds, with and without the line. The companion does what was ordered in 24 of 24.

## What the independent review changed (v1.1605)

One reviewer read v1.1600 to v1.1604 and reproduced six defects. All are fixed, each with a test:

- **861, the quest title (four).** Renaming a quest after the arc could get a good reply refused (the arc's title was itself a secret), write over a live quest, lose a new quest when the arc closed in the same reply, or pay twice (the later close came under the act's name). The rule now stands aside whenever there is doubt, and the quest keeps the name the story uses for it.
- **894 (two).** "The steward of House Vale lies dead" confirmed Orris Vale's death; the surname must now itself be the one who died. Short words no longer thin out what a secret denies.
- **Smaller:** an item taken off and destroyed in one reply is one change; a fee paid as an arc ends is not called a repeat payment.

A second reading, of those corrections, found a declined or finished quest could come back under its other name, the next arc's quest written over the old one, and more sentences that name Vale without his death. Fixed in v1.1606, each with a test and a proof; the newest of many recent events is no longer cut from the companion's request.

## Limits

- One model, one day, one campaign, scenes written by hand. The orders and the slow scene were read, not scored by a second reader.
- The step "Find where the hidden fights are held", true since an earlier turn, was ticked in 4 of 8 flights with the v1.1602 wording and in 4 of 8 with the shipped one, against 8 of 8 with the old. An open step is asked for again by the quest list on every turn.
- The candidate wording ran inside the deployed v1.1599 page, not as a deployed build.
