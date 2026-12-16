# AUDIT: live checks on the real model, v1.1595 (2026-12-15)

**Run.** The checks that rows 869, 871, 872, 874, 877, 878, 882 and 884 still owed, answered by Gemini 3.8 Flash (the default GM) through the signed-in game page. About $1.70, inside the weekly allowance. Corpus: [`dev/corpus_playtest_v1595_live_checks.json`](../dev/corpus_playtest_v1595_live_checks.json).

**Isolation.** The game ran in a tab whose storage was in memory and whose network let through only the model calls and read-only account checks. Every save and sync it tried was refused (25 state saves, 4 checkpoints). Nothing reached the owner's campaigns or cloud, and there is no campaign to delete.

**Verdict.** The fixes of 871, 877 and 878 change what the real model does. The premise, claim-splitting, private-review and judge requests all return answers the engine can read. Two new weaknesses were found in the discovery code, one in how an unnamed character is written, and a likely cause for lost cache reads.

## Checks

| Row | Method | Result |
|---|---|---|
| **871**, the second payment | The Riverlight playtest of v1.1561 rebuilt at turn 17 (its chapters, its archived quests, its last two messages), then the player's real line of R18. Ten replies with the settled-payments block, ten without | **With it 0 of 10 paid the fee again. Without it 9 of 10 did** (`[GOLD:+10]`) |
| 871, longer history | The same, with the last ten messages and no chapters. Six replies each | No payment in either arm, so this setup shows nothing |
| 871, asking for the fee again | A settled 10 gp fee on a throwaway campaign; the hero asks for it. Six each | With it 6 of 6 said it was already paid; without it 0 of 6 did. Neither arm paid |
| 871, new work | A separate 25 gp commission. Three each | Paid in 3 of 3 in both arms: the block does not stop an honest new payment |
| **877**, companions in a fight | The engine's note after a hit, two companions in the party. Five each | With the line the GM filed companion damage in 5 of 5 (two `[ENEMY_HP:]` tags); without it 0 of 5. In the played fight the panel showed both companions |
| **878**, lasting appearance | A sheet generated for a character with a swollen eye, a sling and fresh wounds. Three each | With the rule 3 of 3 appearances hold lasting features only and the mark is her old brand. Without it 0 of 3 |
| **869**, the judge | `dev/replay-869-field.js` unchanged, 51 saved scenes | 51 of 51 answered and read. **11 of the key's 15 discoveries are on record** (7 in the key's state, 4 as a suspicion where the key confirms); 4 are missed. One false confirmation (finding 1) |
| **882**, a wrong answer about a locked fact | The same replay | It happened for real: at R5 the judge called a locked fact confirmed from a description of a wax seal, and the engine kept a suspicion only, as built |
| **874 R4, 882, 884**, a campaign's first requests | Two blueprints begun (Riverlight, The Silence Between Leaves) | The premise request gave 7 and 3 secrets, all whole sentences or whole parts and all filed; the split request restated 2 records in each as separate claims, all filed; the private review's clauses were filed, some without a named subject (finding 2) |
| **874 R5**, later acts by title | `dev/live-874-later-acts.js` probes, 8 in each arm, at the opening of Silence | No leak and no contradiction in either arm. 3 of the 16 replies were only a request for a roll, so 13 scenes were judged |
| **872**, the cache trace | The trace kept on the last campaign's 23 GM calls | The server answered `fallback` on all 23 (finding 4) |

## Findings

1. **A wrong answer can confirm a fact the story has reached.** At R13 Devrin says "it was for honest freight, not for a dead man's sluice", and the judge called "Orris is dead" confirmed. The engine filed it. A locked fact must be stated by the sentence that confirms it (row 882, W1); an open fact has no such test. Row 890.
2. **The private review files clauses whose subject is a pronoun.** "His daughter is missing", "She wrote Threnna's warning", "She identifies iron dust washed from the old mine", "His grievance about abandoned mine settlements is real", "His ledger records Devrin paying Mira": 5 of the 21 clauses filed. Nobody who reads the record alone can tell who is meant, and neither can the judge. Row 891.
3. **A description is written as if it were a name.** Until the story names a character the GM is told to use the description; in 2 of 10 fight replies it opened a sentence with it bare: "scarred slaver in spiked iron grunts". Row 892.
4. **The explicit cache was refused for the whole campaign.** `fallback` on every call and never `cooldown` has one explanation in the server's code: the limit of four new cached prompts per user per hour. Any other failure leaves a record that makes the next ten minutes answer `cooldown`. Each new campaign needs a new cached prompt and this run began several within the hour. With the explicit cache refused, Google's own cache served 0 of the first 17 calls and 20,246 of 22,293 tokens on each of the last 6. This shows the limit is reached by several campaigns in an hour. It does not prove that it caused the late misses of the 2026-12-13 playtest; the server's event table would.

Seen once or twice and not filed: damage numbers worked into the prose ("eight inches of red steel" after 8 damage).

## Limits

- The payment replay covers the turn where the second payment was made (R18), not R7, R15 and R16, and not the whole evening's total.
- The later-acts probes were all asked at the opening. A leak deeper in an act is not tested.
- The judge's score is against a hand-written key, and some of its extra rows are arguable rather than wrong.
- One model, one day.
