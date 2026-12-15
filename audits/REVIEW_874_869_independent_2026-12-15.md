# Independent review of #874 and the lock change (#869), 2026-12-15

**Reviewed:** `3e644fda` (#874 R1, R2, R5), `c4360449` (#874 R4), `46567421` (v1.1584, a discovery shown ahead of its arc), and lightly the Designer commits `86c5ee7a` and `dbffccb7`.
**How:** one reviewer agent read the commits cold in a read-only checkout at `46567421`, with no model call and no battery, and ran nine probe scripts. The author then reproduced every defect and weakness below with a separate script before recording it. The owner authorized the review ("Yes, review"); no fix is built.
**Tracker row:** TODO #882. **Status 2026-12-15:** the owner said "Yes, fix them"; D1, D2 and W1 to W3 are fixed in v1.1586 (each status below). W4, W5 and the nits were TODO #884, fixed or decided in v1.1587 (each status below).

## Verdict

Two defects, one in each of the first two commits. The third commit kept its main promise under a probe built to break it, but its safeguard against a wrong judge is weaker than its comment says. Nothing here has been seen in play; D2 and W1 depend on what a real model answers, which is unmeasured.

## Defects

### D1. A locked fact the GM was never sent can be stated flatly if its sentence holds an everyday word (`3e644fda`, R2)

- **Where:** `knowledge.js`, `knowledgePublicEvidence`: `named` and `told` test `knowledgeUncertain` on the whole sentence and the whole tag.
- **Mechanism:** R2 softened the check for a fact the GM was never sent to "a flat statement only". "Flat" is decided by `knowledgeUncertain`, whose list holds everyday words (no, not, never, if, would, thinks, check, asks). One such word anywhere in the sentence makes the whole sentence "uncertain". A tag is tested with its name, so `[CHECK:` always matches `check`; a `[SUGGEST:]` is tested whole, so one "Check the door" option excuses the option beside it.
- **Reproduced** (fixture: act 2 pending, turning point "The seal is forged."). Refused: "The seal is forged." Not refused: "There is no doubt about it: the seal is forged." · "You check the wax against the lamp, and the seal is forged." · "The seal is forged, which is why the king never answered." · `[SUGGEST:Tell the court the seal is forged|Check the door]` · `[CHECK:Insight|+2|DC 12|The clerk hides that the seal is forged]` · `[QUEST:Prove the seal is forged before the king asks|active]`. The same sentences about a locked fact the GM does hold are all refused.
- **Reach:** the GM has to improvise a later act's twist it was never sent. Frequency unmeasured.
- **Proposed remedy:** test the clause that holds the fact, not the sentence; drop the tag's name before testing a label; test each `[SUGGEST:]` option alone. The questions and hedges R2 set free must stay free.
- **Status:** fixed in v1.1586. `knowledgeStatedFlat` cuts the sentence into its parts and judges the smallest run that holds the fact; `knowledgeLabelFlat` reads a tag field by field. All six inputs are refused; the hedges, questions and denials of R2's own tests still pass. One departure from the remedy: a sentence that OPENS as a condition or a guess ("If ...", "Perhaps ...") counts as hedged as a whole, because the saved field scene R13 reads "If the packet carries the draft ..., the false annex is pinned to his chest" and the clause rule alone refused it. Known limit: "If you doubt it, look: the seal is forged." passes. The same sentence-wide test still applies to a fact the story has reached (TODO #884).

### D2. The premise pass files things that are not one flat statement naming its subject (`c4360449`, R4)

- **Where:** `knowledge.js`, `knowledgePremiseClause`.
- **Mechanism:** the clause must be the premise's own words on whole-word bounds, inside one part of one sentence that does not hedge. Nothing requires it to be a statement, and the denial test uses the same word list, which has "lied" but not "lie", "false" or "sure".
- **Reproduced.** All pass: "Captain Halvard Dorn" (a bare name) · "to counterfeit a treaty annex" · "Fix these facts before play" · "Captain Halvard Dorn poisoned the wine", cut from "The whole hall is sure that Captain Halvard Dorn poisoned the wine, which is exactly what Devrin wants." · "Lady Threnna sold the river charter", cut from "It is a lie that Lady Threnna sold the river charter."
- **Consequence (reviewer's end-to-end run, stubbed answer):** the bare name is filed as a fact, so an ordinary scene that names the captain is refused as a spoiler until a judge "confirms" it; the falsehood is printed in the GM's private note as an eligible fact, that is, as canon.
- **Reach:** a real model has to return such a clause. R4 has never run on a real model. All 13 bundled blueprints owe the pass and 10 carry no "GM truth" mark.
- **Proposed remedy:** accept only a whole part of a sentence (from one boundary to the next), never a cut; add the missing denial words. A whole-part rule refuses all five cases above.
- **Status:** fixed in v1.1586. A clause is filed only when it is one whole sentence of the private part, or one whole part between semicolons. That refuses four of the five; "Fix these facts before play" is a whole sentence, so an instruction to the storyteller is refused by its opening word, a sentence with no lowercase word (a name, a heading) states nothing, and a belief or a denial frame ("is sure", "a lie", "untrue") is set aside. The request now asks for whole sentences. The private review of every text (`knowledgeExtract`) still accepts a cut clause (TODO #884).

## Weaknesses

### W1. The word tie lets a wrong judge confirm a locked fact from an unrelated sentence (`46567421`)

- **Where:** `knowledge.js`, `knowledgeShownAnchor` and its use in `knowledgeJudgedApply`.
- **Reproduced.** A two-word name is enough: "Captain Dorn killed Orris." is confirmed by "Captain Dorn nods to you from behind the desk." A two-word fact needs one word: "The seal is forged." is confirmed by "A seal barks on the rocks below the quay.", after which "The seal is forged." passes the spoiler check. The words are counted across a quote of up to four sentences. A row with no shared word is not dropped but filed as a suspicion.
- **Measured by the reviewer** on the 51 saved scenes: a judge that answers "confirmed" for every locked fact from any single sentence the tie accepts gets 8 locked facts confirmed; by the hand-written key 3 were never learned, 4 were learned only later, 1 was only suspected there. (The author's own worst case, each scene's first sentence only, had found 2.)
- **Proposed remedy:** confirm a locked fact only when one sentence of the quote states it by the engine's own test (`knowledgeMatch`); drop, not demote, a row that shares no word. Measure the cost on the replay before shipping. Until then `KNOWLEDGE_SHOWN_LOCKED=false` restores the old rule.
- **Status:** fixed in v1.1586, measured first. `knowledgeShownAnchor` is now: one sentence of the quote states the fact by `knowledgeMatch` and holds no hedge. On the 51 scenes the reviewer's judge confirmed 8 locked facts under the word rule and confirms 0 now; a judge that confirms from the first sentence leaves 13 suspicions and no confirmation. Cost with the key as the judge: 14 of 15 discoveries are still on record and no scene is refused, but the 3 early confirmations the word rule kept are suspicions (10 of 15 in the key's state, was 13). The honest quotes share one or two words with their facts and the wrong ones up to four, so no count of words separates them. In practice a locked fact is now confirmed ahead of its arc almost never: a sentence the engine reads as stating it is refused before it is shown. **Not adopted:** dropping a row that shares no word. 3 of the 8 real early discoveries are such paraphrases, and a suspicion permits nothing.

### W2. After a held fact is confirmed ahead of its arc the prompt gives two opposite orders

- **Reproduced:** the prompt holds both `F1 CONFIRMED | The trail is fabricated.` and `HELD until "Later" opens (Act 1, arc 2): The trail is fabricated.` `buildHeldFactsLines` (api.js) never reads the registry.
- **Proposed remedy:** the held-facts block leaves out, or marks as already learned, a fact the hero has confirmed.
- **Status:** fixed in v1.1586. `heldFactLearned` (api.js): a held row is left out of the block once every record filed from it is confirmed for the hero; a suspicion lifts nothing; a campaign without a registry is unchanged.

### W3. One authored held fact cancels the premise pass, and the Designer's Tips promise otherwise

- **Reproduced:** the same campaign with no held fact: `premiseOwed` true; with one `heldFacts` row anywhere: false. The Tips and the `secrets` rule (`designer-guidance.js`) say the game files each "GM truth" secret, with no condition. An author who follows both tips gets no premise pass.
- **Proposed remedy:** an owner's choice: correct the text, or let the premise pass run beside authored held facts.
- **Status:** fixed in v1.1586 by the owner's ruling of 2026-12-15, "Run both": the premise pass is owed beside authored held facts; they still cancel the private review of every text.

### W4. Rows carried from the first door are settled without a campaign check (low)

- `knowledgeSettle` takes no campaign mark when it is handed rows; refs are generic ("F1"). Reproduced at function level only. Every door that swaps the world refuses while `busy`, so no reachable path was found.
- **Proposed remedy:** take the mark with the rows.
- **Status:** fixed in v1.1587. The first door's rows bear its campaign mark (not one of the rows: a copy or a comparison sees the rows alone) and `knowledgeSettle` drops them, said, when another campaign is open.

### W5. The judge after the commit reads the reply, not the text shown (low, read only)

- `atlasKnowledgeUnsaid` cuts a "You see …" sentence the player then does not read as prose; a row quoting it would record it.
- **Status:** fixed in v1.1587, at both doors and the commit. `atlasKnowledgeOwnReceipts` reads, by the map's own scanner, which lines the commit takes out; `knowledgeJudgeRow` sets aside a row that quotes one. When the map refuses the reply's directives the line stays in the story and the row is still set aside: a missed record, never a wrong one.

## Nits

- `dev/replay-869-field.js` runs the door after the commit before arc progress; the engine applies progress first. The replay is the stricter of the two.
- `dev/tests-869-field-replay.js` computes `tied` with `knowledgeShownAnchor` itself; the pinned lists still constrain it.
- Older code, not from these commits: `buildSkeletonBlock` throws on an active act with no `arcs` key and on a null act; a fact with no `source` makes `knowledgeBrief` throw; `knowledgeFailedRoll` matches its words anywhere in a `[DICE:]` tag.
- `DesignerActs.premiseActs` (a warning only): a title matches inside a longer word ("postwar:" for Act 2 "War"); "Act 7" is reported in a three-act blueprint; "act iii" and "Part Two" are not seen.

**Status of the nits (v1.1587, TODO #884).** Fixed: `knowledgeFailedRoll` reads the record's fields after the label; a record with no `source` reads as a plain fact (`knowledgeKind`); a title inside a longer word names no act (Designer v1.18). Left alone: `buildSkeletonBlock` cannot meet an act without `arcs` (every door that installs a skeleton gives each act its arcs); "Act 7" in a three-act blueprint and capitals-only roman numerals are decisions earlier tests hold; "Part Two" is ordinary prose; the replay stays the stricter of the two orders. Two gaps of the kind D1 and D2 named were closed with them: the private review of every text, and prose that states a fact the story has reached.

## What held under a probe built to break it

- **No spoiler from judged rows before a commit:** 5,939 row sets against texts stating four locked facts in nine frames. Not one refused reply became permitted, in prose or after the label hold; no commit draft changed for a locked fact.
- **Withheld text:** 21,504 comparisons over act statuses, arc patterns and `LATER_ACT_GOALS`; `skeletonTextSent` agreed with the built prompt every time, and nothing withheld appeared in the engine notes or the Table Talk prompt.
- The GM's note does not print a locked fact that is unsent or an NPC secret, also after it was confirmed ahead.
- Prototype names as ref, observer or state are set aside with a reason; nothing throws.
- A fact with no content words can never be confirmed while locked.
- The premise pass asks once, keeps its facts through a failed review, and stops after three said failures.
- A reroll and Table Talk ask nothing and file nothing.

## Not covered

No Designer browser run; no real model; no battery.
