# Design record 874: what the GM is told of the story it has not reached

Row 874 of [TODO.md](../TODO.md). Owner question, 2026-12-14: "do we even give the GM the whole narrative, or just the parts the player is currently experiencing? It can't spoil act 3 if it only knows about act 1 and 2." And the second thought: "or is the worry that it would invent something that doesn't work with the next act?"

No code was changed for this record. Every number below was measured on 2026-12-14 at v1.1579, on the 13 newest saves (one per campaign folder) and the 13 sample blueprints.

## The answer in short

1. **The GM is already fed nearly arc by arc.** Row 874's own summary ("the GM is sent the whole campaign skeleton every turn") is wrong. Of a later act the GM gets the title and one goal sentence, and nothing else.
2. **The leaks in the field review did not come from later acts.** Of the eight leaks the review names, none needed text the engine withholds. Five trace to the premise, two to the text of the arc in play, one to the knowledge registry.
3. **The premise is the carrier.** In three sample campaigns the premise holds the complete solution, sent whole from turn 1. The authors put it there on purpose, for the reason in the owner's second thought: a GM that does not know who did it will invent who did it.
4. **The knowledge registry leaks what the skeleton block withholds.** The private brief prints a locked fact's text. In the one save that has locked facts, it hands the GM three verdicts whose source sentences are not in the prompt anywhere else.

**Recommendation:** do not build an arc-by-arc feed, because it exists. Fix the registry's leak now (small). Keep the solution with the GM and guard it claim by claim. Treat an act-by-act synopsis inside a premise as an authoring fault. Test, before building, whether later acts' goals can go.

## 1. What the GM is sent today

From `buildSkeletonBlock` (api.js) and the blocks beside it, checked against the prompt each save produces.

| Text of the campaign | Sent to the GM | Measured (present in the prompt / exist in the 13 saves) |
|---|---|---|
| Premise | whole, every turn | 11 / 11 campaigns that have a skeleton |
| Current act: goal, turning point, reward | yes | turning point 4 / 4 |
| Current act, arc in play: objective, how-to-run hint, reward | yes | |
| Current act, arcs not yet opened: title and objective | yes | 2 / 2 |
| Current act, arcs not yet opened: hint, reward | no | 0 / 2, 0 / 2 |
| Later acts: title and goal | yes | 5 / 5 |
| Later acts: turning point, reward | no | 0 / 5, 0 / 3 |
| Later acts: every arc (objective, hint, reward) | no | 0 / 15, 0 / 15, 0 / 11 |
| A character's secret of a later act | no (gated by its act) | 0 / 2 |
| A creature of a later act (#722) | no | not measured here |
| An authored held fact of an unopened arc (#829) | yes, as a "HELD until" line with what to show instead | none exist: no save and no sample uses the field |
| A registry fact that is locked, read out of the text | **yes, by the private brief** | **3 / 3** |
| A registry fact that is locked, a character's secret | no | 0 / 2 |

Three more facts that bear on the design:

- **The skeleton block rides the volatile half of the prompt.** On a real save the cached half holds no skeleton text. Changing what is sent of the story costs nothing in cache.
- **A constraint without its reason already exists.** "LOAD-BEARING CHARACTERS: they cannot die before Act N opens" is derived by the engine from the whole skeleton, later acts included, and the engine refuses the death itself (`plotArmor`, identity.js). The GM is told who is protected and until when, never why.
- **The engine reads ahead without the GM.** The arc wall note (`buildArcWallNudge`) names only the arc in play and the side quests born in it.

## 2. Where the field review's leaks came from

The review of 2026-12-13 names eight moments where the player was told something early. For each, the table shows where the leaked words stand in the campaign's own text and when that text is sent. This locates a possible carrier. It does not prove which sentence the model used.

| Leak | Where the words stand | A later act's withheld text needed? |
|---|---|---|
| Riverlight, the journal opens "The Murder in the Library" before anyone checks the body | the premise ("stabbed Orris at 20:50; Orris is already dead at the opening"); the current act's second arc | no |
| Riverlight, a choice offers the owl mask fifteen turns early | the objective of the arc in play | no |
| Riverlight, a suggestion names "the commission" before the packet | the premise; the goal of act 2 | no |
| Riverlight, the annex is called false before Mira speaks | the premise ("to counterfeit a treaty annex"); the goal of act 2 | no |
| Riverlight, the alibi is called false before Devrin speaks | the word stands only in an act 3 objective, which was not sent; the premise states Devrin's guilt | no |
| Silence, the trail is called fabricated before the Insight roll | the registry's brief ("The prison report is fabricated.", from a reward line the skeleton block withholds); the premise ("Forged messages") | no |
| Silence, the narrator asserts "no monarch took the heirs" | the premise ("GM truth: Grist is the kidnapper; neither father ordered an abduction") | no |
| Silence, a suggestion offers seals and anchors the hero never saw | the hint of an act 3 arc, sent only while that arc is in play; not checked turn by turn | no |

**Count:** the premise can carry five of the eight, the arc in play two, the registry's brief one. Withholding every later act entirely would have stopped none of them.

## 3. The premise

The premise is the one text sent whole from the first turn, and it is where authors put what the GM must never get wrong.

| | Premise length | Names later acts | Says "GM truth" |
|---|---|---|---|
| 7 generated campaigns (saves) | 511 to 916 characters | no | no |
| 10 of the 13 samples | 475 to 1,484 characters | no | no |
| The Riverlight Masquerade | 2,485 | no | yes: the culprit, the method, the time, the victim |
| The Road to Cinderwing | 1,700 | no | yes |
| The Silence Between Leaves | 2,117 | yes: a synopsis of acts I to IV | yes: the kidnapper |

Riverlight's premise ends its truth with an instruction: "Fix these facts before play; never move guilt to match a player's accusation." That is the owner's second thought, written by the author. A mystery cannot be run by a GM that does not know the answer: asked who did it, the GM would invent a culprit, the player would believe it, and the next act would contradict it.

So there are two different things in a premise, and they deserve different treatment:

- **The solution** (who did it, what is real). The GM needs it from the start. It must be known and not told.
- **The plan** (a synopsis of what happens in later acts). The GM does not need it in act 1. The acts already carry it, and the engine already withholds it there. Only The Silence Between Leaves has one in its premise, and it is what puts "Goblin King Grist has imprisoned both heirs" in front of the GM on turn 1.

## 4. Why not a blind GM with a list of constraints

This was the first answer given to the owner on 2026-12-14. The measurements change it.

- **It is mostly built.** Later acts are already withheld except for a title and a goal. What remains to remove is small: five goal sentences, 516 characters, across 13 saves.
- **The part that would matter cannot be removed.** The solution has to stay, for the reason above.
- **The constraint form exists where it works.** Plot armor protects the characters a later act needs, and the engine enforces it. A constraint for a fact ("leave who killed Orris unanswered") is weaker than the truth: it stops the GM answering, and it cannot make a later clue consistent with the answer.
- **Invention is the worse failure of the two for a mystery.** A leak is caught by a check. A wrong culprit that the player believes is not caught by anything.

## 5. Recommendations

Each is separate. None is built.

| | Change | Size | Why | Risk |
|---|---|---|---|---|
| R1 | The private brief stops printing a locked fact's text, as it already does for a character's locked secret. | Small. One line of `knowledgeBrief`, in the volatile half. | It is the only place a later arc's withheld text reaches the GM. Measured: 3 facts in one save. | The GM no longer knows what to avoid. With the text unknown to it, only a chance invention can match, which spoils nothing. |
| R2 | With R1, a locked fact read out of withheld text refuses flat statements only, not questions, hedges or denials. This is the ruling left open in the review of step 2. | Small. | Today "Is there a hidden path?" is refused in acts 1 and 2 of two sample campaigns. Once the GM is not told the fact, such a sentence cannot be a tell. | A hint the GM builds from the premise would pass. The premise is the next recommendation. |
| R3 | A premise must not hold an act-by-act synopsis. The Designer warns when a premise names later acts, and The Silence Between Leaves moves its synopsis out. | Small. One Designer check, one sample edited. | The acts carry the plan and the engine withholds it there; a copy in the premise defeats that. | None for play. An author who wants the synopsis for themselves loses the place for it; the Designer could keep a notes field that is never sent. |
| R4 | The solution stays with the GM, and at Begin each claim of it becomes a record in the knowledge registry (step 3's split, applied to the premise). The discovery check then guards "Devrin stabbed Orris" as its own claim. | Medium. Builds on step 3. | Today the premise's truth is guarded by three word families and whatever the one-time review picks. This is the actual remedy for "knows, must not tell". | More records, so more refusals until step 7 measures both directions. Not before step 7. |
| R5 | Later acts: title only, no goal. | Small. | The goal of a later act can name the villain ("expose King Grist's scheme"). | The one place where the owner's second thought applies: the GM loses its sense of where the story is going. **Test first** (section 6). |

Not recommended: a per-arc feed of the current act (hiding the titles and objectives of its unopened arcs). The GM stages the next arc from them, and the two leaks traced to arc text came from the arc in play, which would still be sent.

## 6. The test R5 needs

Run the standard model-test campaign twice on the same model, same hero, same scripted actions: once as today, once with later acts' goals withheld. Read both for two counts.

- **Leaks:** a later act's content named in narration, a suggestion or a quest before that act opens.
- **Collisions:** something established in play that the next act's text contradicts when it opens (a needed character removed, a question answered otherwise, a way shut).

If the blind run shows no more collisions than the baseline, R5 is safe. I have not run it: it needs a model key, and I have not estimated its cost.

## 7. What the owner is asked to rule

1. R1 and R2 together: stop printing locked facts in the brief, and let questions and denials about them through.
2. R3: the premise carries no act synopsis; fix the one sample.
3. R4: after step 7, or not at all.
4. R5: run the test, or leave later acts' goals as they are.

## 8. What was built

The owner ruled on 2026-12-14: "Build R1-R5".

**R1 and R2.** One finding changed both. The objective of an unopened arc of the act in play IS sent to the GM, so a fact read out of it is locked and yet known to the GM. "Hide it and soften the lock" therefore applies only to a fact whose own text the prompt withholds. One predicate answers that, `skeletonTextSent` (api.js), and a derived test holds it to the skeleton block field by field. `knowledgeUnsent` (knowledge.js) is a locked fact read out of withheld text: the private note does not print it, and only a flat statement of it is refused, in prose and on a button. A locked fact the GM holds stays strict. Tests `dev/tests-874-story-feed.js`; battery `dev/sabotage-874-story-feed.js`.

**R5.** An act the story has not reached is sent by its title alone. The act in play and a finished act keep their goal. One switch, `LATER_ACT_GOALS` in globals.js, sends every goal again. The block asks the predicate, so a fact read out of a later act's goal is one the GM was never sent (R1 and R2 then apply to it). **The test of section 6 has not been run.** A cheaper first reading exists as a script, `dev/live-874-later-acts.js`: it puts a fixed list of player actions to the real GM under both settings, from a save's own state, and has a second request count leaks and contradictions against the later acts' text. It needs a model key. It is not the two-run campaign: one reply cannot show a contradiction that takes ten turns to build.

**R4.** Reading the code corrected the record's own account: the one-time private review already picks secrets out of the premise, and step 3 of #869 already restates a long one as claims. What was missing is coverage. The review reads every text of the campaign in one request, so the premise's solution competes with every act and arc, and a review that fails is never retried. Now, for a new registry of a campaign that has not begun, the story is asked once for the secrets of the premise alone. Each clause is verified mechanically: the premise's own words, whole words, one flat statement, naming its subject, and standing after the author's own "GM truth" mark when the premise has one. A clause that fails is set aside alone. The rest are filed as open records of the premise, so the private note lists each as not yet discovered and the discovery check tracks each one. A failed request is tried again, three times in all. A campaign already in play is never asked: what the player has learned could not be told apart from what is still hidden. `KNOWLEDGE_PREMISE=false` (knowledge.js) switches it off.

Two limits. The local check still matches a secret by its own words, so a paraphrase of it passes (an open item of #869). And nothing mechanical can tell a secret from a public fact inside a premise that has no "GM truth" mark: there the request's own choice stands. A public fact filed as a secret would refuse a reply that repeats its exact words. This has never run on a real model.

**The independent review (v1.1586, TODO #882).** Two defects in this build were found and fixed. R2 decided "a flat statement" on the whole sentence and the whole tag, so one everyday word beside the statement excused it ("There is no doubt about it: the seal is forged."), and a `[CHECK:]` tag excused itself by its name. The statement is now judged in the part of the sentence, or the field of the tag, that holds the fact; a sentence that opens as a condition or a guess is still hedged as a whole. R4 accepted any clause inside a sentence that does not hedge: a bare name, a fragment, and "X sold the charter" cut out of "It is a lie that X sold the charter". Only one whole sentence of the premise (or one whole part between semicolons) is filed now, and the request asks for that. By the owner's ruling the premise pass also runs beside authored held facts. Record: [the review](../audits/REVIEW_874_869_independent_2026-12-15.md).

**R3** (Designer v1.15). `DesignerActs.premiseActs(premise, acts)` (designer-acts.js) finds a later act a premise names: by its number (Act 2, Act II, act two, the second act) or by its own title set as a heading. The first act is never reported. Under the premise field the Designer says which acts are named and why it matters, while the author types, and refuses nothing. The first rule matched a title anywhere in the premise, and a second bundled original failed it: The Road to Cinderwing's public premise says two champions "never came back from the Thornlight Weald", and its third act is named for that forest. An act is often named for a place, so a title counts only as a heading. A derived test now holds every bundled original to the rule.

The Silence Between Leaves is edition 1.03. Its premise lost the four act paragraphs (2,117 characters to 931); every fact in them already stood in the acts' own fields or in the records of King Grist and the two heirs. "GM truth: Grist is the kidnapper" stays, because the GM must know the culprit from the start. One clause of the author's text was reworded: "his part is revealed in Act III" became "he keeps his part to himself until he chooses to admit it". Ebonfeather's own record still holds his secret for the third act.

**The Designer's helpers (v1.16, owner 2026-12-15).** The Review, the fix writer and the AI assistant each carried a rule that #874 made false: never put a hidden truth in the premise, and a later act's goal is visible early. `designer-guidance.js` now holds one rule for all three: the premise, after "GM truth:", is the home of what the GM must know from the start, one plain sentence a secret; a truth the GM must not use before an act is that character's secret with its act; no act plan stands in the premise. The same file holds the author's Tips, shown in the assistant dialog.
