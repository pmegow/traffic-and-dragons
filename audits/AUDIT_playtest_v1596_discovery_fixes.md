# AUDIT: the fixes of rows 890, 891 and 892 on the real model, v1.1596 and v1.1598 (2026-12-15)

**Run.** Old and new wording compared on Gemini 3.8 Flash (the default GM) through the signed-in game page, with the candidate code put into the deployed page. Corpus: [`dev/corpus_playtest_v1596_discovery_fixes.json`](../dev/corpus_playtest_v1596_discovery_fixes.json). It follows the [live checks of v1.1595](AUDIT_playtest_v1595_live_checks.md), which found all three.

**Isolation.** Two tabs with storage in memory; the network let through the model calls and read-only account checks. Every save the throwaway campaign tried was refused. No campaign of the owner's was loaded.

**Verdict.** 890 and 891 are fixed and proven on real answers. 892's fault did not come back in either arm; the independent review then found its likely cause in the engine itself, which is fixed and proven offline. The review also found the first build of 890 and 891 (v1.1596) too strict and too loose in places; v1.1598 corrects that. **The model runs below were made with v1.1596's code.**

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

**The likely cause is the engine, not the GM.** Where the GM writes a name the hero has not learned, the engine puts the description in its place (`nameMaskText`), and it put the bare record there: no article, no capital. Both cases in the v1.1595 corpus show it: the record's exact words, uncapitalised after a full stop. The corpus keeps no text from before the mask, so this is a reading and not a proof. The mask's fault itself is reproduced offline and fixed in v1.1598. The GM also read the bare words back, in its own block and in the story, and copied them into a roll's stake once.

| | Old | New |
|---|---|---|
| Opening of a fight and talk, replies | 8 | 8 |
| Middle of a fight, after a roll, replies | 16 | 16 |
| Description written bare, as if it were a name | 0 | 0 |

The same detector finds both cases in the v1.1595 corpus (2 of 10). So the fault is rarer than that run suggested, or needs a longer fight. With the new wording the GM also files its own descriptions with an article ("the hooded archer with one white eye"); every reader of the record accepts both forms.

## What two independent reviews changed (v1.1598)

- **890, the rule is narrower now.** The first build asked for the person whatever the fact was about, and so refused replies that proved "Devrin's letter is forged" with the letter in hand and Devrin away. A second, looser build let the original field case through again where names are hidden. The rule now covers a **death** alone, the one kind of fact whose words are also figures of speech, and asks for the one who died: by name or alias, in the prose or a tag, or by the description. With the names hidden as in a real campaign, the real R13 scene is a suspicion.
- **891, the name.** A claim had to add some word of the note, not a name: "The forest spy's daughter is missing" passed and "Old Tam's daughter is missing" did not. A claim must now open with a name of the note and add nothing else.
- **891, denials.** "Nobody poisoned the king" could become "Devrin poisoned the king". Every way a record denies is now read, part by part; ordinary secrets with "not only" are no longer refused.
- **892.** The mask's capitals follow the sentence: none after an ellipsis, after "Mr." or before "snarls".
- **The saved answers again.** The false "Orris is dead" is still a suspicion in the v1.1595 answers, and 8 of the 9 distinct sets of real claims pass, the ninth refused for the same word as before.

## Found on the way

- **The GM sometimes equips one item through two tags in one reply** (`[ITEM_OP:update|I1|hero|equipped|on]` and `[EQUIPPED:Korrag|Longsword|on]`): 4 of the 16 replies that open the fight. The engine calls it a duplicate and refuses the reply. Reproduced offline with `reviewCustody`. Row 893.

## Limits

- One model, one day. The judge is scored against a hand-written key.
- The candidate code ran inside the deployed v1.1595 page, not as a deployed build.
- v1.1598 changes no request: the model is sent what it was sent in these runs, except that a fact's `about` comes only from the character whose secret it is.
- A wrong name of the same note can still pass; the record keeps its old words. A person known only by a role or a title ("The Steward is dead") is judged as before. Where the named version of a pronoun secret is already on record, the pronoun record stays.
- The request does not tell the model which description belongs to which hidden name, so a death in such a scene may go unrecorded until the story gives the name.
