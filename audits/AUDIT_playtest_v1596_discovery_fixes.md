# AUDIT: the fixes of rows 890, 891 and 892 on the real model, v1.1596 and v1.1597 (2026-12-15)

**Run.** Old and new wording compared on Gemini 3.8 Flash (the default GM) through the signed-in game page, with the candidate code put into the deployed page. Corpus: [`dev/corpus_playtest_v1596_discovery_fixes.json`](../dev/corpus_playtest_v1596_discovery_fixes.json). It follows the [live checks of v1.1595](AUDIT_playtest_v1595_live_checks.md), which found all three.

**Isolation.** Two tabs with storage in memory; the network let through the model calls and read-only account checks. Every save the throwaway campaign tried was refused. No campaign of the owner's was loaded.

**Verdict.** 890 and 891 are fixed and proven on real answers. 892's fault did not come back in either arm; the independent review then found its likely cause in the engine itself, which is fixed and proven offline. The review also found the first build of 890 and 891 (v1.1596) too strict and too loose in places; v1.1597 corrects that. **The model runs below were made with v1.1596's code.**

## Row 890: a figure of speech confirms no secret

Five replays of the 51 saved scenes, two with the old code and three with the new. Every request was answered and read (255 of 255).

| | Old (2) | New (3) |
|---|---|---|
| "Orris is dead" recorded from "not for a dead man's sluice" (R13) | 2 of 2 | **0 of 3** (a suspicion) |
| A second false confirmation, S8 (the sealed mine) | 2 of 2 | 0 of 3 |
| Real discoveries on record, of the key's 15 | 11 and 9 | 10, 10 and 10 |
| "Orris is dead" confirmed where the party finds the body | 0 of 2 (already recorded, wrongly) | 3 of 3 |

- In the third new run the model itself still answered "confirmed" at R13. The engine held it: the wording alone is not enough.
- One new run confirmed the death at R17, where the steward names Orris over the bloodied body, one scene before the pulse is checked. That is fair evidence.
- S12 (the green cloth) is confirmed in all five runs against the key. The narration there states the plot outright; the key is arguable.

## Row 891: a secret says whom it is about

Eight clauses from the two bundled stories, each with the note it stands in, asked four times. **All 32 answers name the right person.** 31 pass the engine's checks; one was refused because it split the clause in two and wrote 'paid' for 'paying', which counts as an added word. A refused record keeps its old text.

"His daughter is missing" → "King Stillwater's daughter is missing." "She wrote Threnna's warning" → "Mira wrote Threnna's warning."

## Row 892: a description is written as a description

**The likely cause is the engine, not the GM.** Where the GM writes a name the hero has not learned, the engine puts the description in its place (`nameMaskText`), and it put the bare record there: no article, no capital. Both cases in the v1.1595 corpus show it: the record's exact words, uncapitalised after a full stop. The corpus keeps no text from before the mask, so this is a reading and not a proof. The mask's fault itself is reproduced offline and fixed in v1.1597. The GM also read the bare words back, in its own block and in the story, and copied them into a roll's stake once.

| | Old | New |
|---|---|---|
| Opening of a fight and talk, replies | 8 | 8 |
| Middle of a fight, after a roll, replies | 16 | 16 |
| Description written bare, as if it were a name | 0 | 0 |

The same detector finds both cases in the v1.1595 corpus (2 of 10). So the fault is rarer than that run suggested, or needs a longer fight. With the new wording the GM also files its own descriptions with an article ("the hooded archer with one white eye"); every reader of the record accepts both forms.

## What the independent review changed (v1.1597)

- **890.** A fact about a person's thing was held back, and the reply refused, while that person was away: "Devrin's letter is forged" with the letter in hand. The thing now proves it; a death still needs the one who died. An alias or any telling word of the description counts as the person, and the request tells the model which description is whom.
- **891.** A claim had to add some word of the note, not a name: "The forest spy's daughter is missing" passed and "Old Tam's daughter is missing" did not. A claim must now open with a name of the note and add nothing else. A wrong name of the same note can still pass; the record keeps its old words.
- **891, denials.** Ordinary secrets were refused for "not only" or "none other than", and a real reversal passed when another claim held a denial. Each part of the record is now read on its own.
- **The saved answers again.** With the new code the false "Orris is dead" is still a suspicion in the v1.1595 answers, and 8 of the 9 distinct sets of claims pass, the ninth for the same word as before.

## Found on the way

- **The GM sometimes equips one item through two tags in one reply** (`[ITEM_OP:update|I1|hero|equipped|on]` and `[EQUIPPED:Korrag|Longsword|on]`): 4 of the 16 replies that open the fight. The engine calls it a duplicate and refuses the reply. Reproduced offline with `reviewCustody`. Row 893.

## Limits

- One model, one day. The judge is scored against a hand-written key.
- The candidate code ran inside the deployed v1.1595 page, not as a deployed build.
- The sentence of v1.1597 that tells the model who a description is was not run on the real model.
