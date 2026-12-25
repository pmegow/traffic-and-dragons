# Playtest v1.1611: every refused item change of a played run, read case by case (row 905)

**Run:** 2026-12-24, campaign `modelTestCampaign_custody905` (deleted after the run), Gemini 3.8 Flash through the server, thinking low, blueprint *The Silence Between Leaves*, hero Ammut with Frizwick and Morwen Zethran. Played by a player agent told to work an item change into most moves and to write items casually. 40 turns, 49 typed actions, 6 rolls. 2.05 million prompt tokens (67% cached), 50 thousand out, 219 calls. Corpus with every refused draft: [dev/corpus_playtest_v1611_custody905.json](../dev/corpus_playtest_v1611_custody905.json) (`refusals`: the reason, the action, the draft, what every sheet held). Commissioned by the owner: "Start row 905".

**Verdict: the item checks refused 16 replies in 40 turns, and not one of them stopped something the player should not have been able to do.** Every refused draft told the story the player asked for. Nine were refused because the engine compares the PLAYER'S wording with fixed word lists or with a name the player has never been told. Seven were refused because the engine cannot file a plain thing (one item moved twice, a stack shared between two people, coin handed to a companion, two rows with one name). The second ask of row 900 rescued 5 of the 16; 11 became lost turns, 22% of what the player typed. In the same run the checks let through at least one change that was wrong.

## What the checks are

`itemReviewProposal` and `itemHandoffEvidence` (item-registry.js) run before a reply is filed. They hold two kinds of rule.

- **State rules:** the item exists, the named holder holds it, there are enough of them, a reference is not invented. The engine knows these for certain.
- **Wording rules:** the engine looks for words in the player's action and in the GM's prose. A destroyed item needs the item's own name and one of *destroy, discard, break, burn, sell, shatter, throw away* in the player's action. An item put down needs one of *give, pass, hand, leave, put, place, drop, set, stash …*. An item handed to a character needs that character's NAME in the player's action. A used item needs a word of its inventory name somewhere in the action or the prose.

## The 16 refused replies

"Rescued" means the second ask was filed and the turn was played.

| # | Turn | The player wrote | The GM filed | Refused as | Why, in fact | Outcome |
|---|---|---|---|---|---|---|
| 1 | 1 | toss a strip of my salt meat to the otter | destroy 1 of Travel rations x6 | no confirmed sale or destruction | Wording: "toss" is not on the list, and the player said "salt meat", not "travel ration". Second draft (use 1 of another ration row): "no action established", same cause. | Lost |
| 2 | 3 | hurl the grey-corded blade at the rider (rolled 27, success) | move the blade from the hero to the place | no placement or pickup requested | Wording: "hurl" is not on the list. Same draft, same refusal twice. | Lost, roll kept |
| 3 | 4 | snatch the fallen spear, hand it to Morwen | create the spear, then move it by a reference the GM guessed (I142) | unknown or unavailable item | Form: an item made in a reply has no reference yet, so it cannot be handed on in the same reply. | Rescued |
| 4 | 5 | share a bit of my salt meat and eat some | use 1 of Travel rations | no action established | Wording: neither "travel" nor "rations" appears in the action or the prose. Twice. | Lost |
| 5 | 10 | set two of the smoked fish on the stone as a gift | use 1 (then 2) of the rations | no action established | Wording, as above. The second draft said honestly that the hero had no fish and laid dried meat instead; refused all the same. | Lost |
| 6 | 18 | ask Morwen for her healing draught, drink it | move the hero's own vial hero to hero, then destroy it | duplicate operation | Form: one reference may appear once in a reply. Second draft (Morwen has none, you drink your own; destroy): refused by the word list, the player wrote "drink". | Lost |
| 7 | 20 | take the blossom back from Morwen, set it in the basket, give the basket to Morwen and the pole to Frizwick | blossom Morwen to hero, blossom hero to Morwen, basket and pole moved | duplicate operation | Form: the blossom moves twice, exactly as the player said. Twice. | Lost |
| 8 | 20 | search the cells | gain "Torn swatch of green silk" | the exchange was left unapplied | A found item is put to the player on a card; the first pass refused instead. Not read further. | Rescued |
| 9 | 25 | take a vial of salve back from Morwen, smear half | ITEM_LOST by name | ambiguous Vial of healing salve | State made by the engine: the hero held two separate rows with that one name. Second draft (use 1 of one row): "insufficient charges", the row is a single object, which cannot be "used". | Lost |
| 10 | 27 | give Frizwick five gold to keep for bribes | GOLD -5 and Frizwick gains "five gold pieces" | payment has no matching item in its block | Form: there is no way to file coin handed to a companion. | Rescued |
| 11 | 28 | use my vial of healing salve, toss the empty vial into the ditch | destroy the vial | no confirmed sale or destruction | Wording: "use" and "toss" are not on the list. Same draft, same refusal twice. | Lost |
| 12 | 28 | Use your Vial of healing salve. (the game's own suggestion) | ITEM_LOST by name | ambiguous Vial of healing salve | The two same-named rows again. | Rescued |
| 13 | 35 | slide the ring through the laths to him, add a strip of salt meat | ring from the hero to the place, use 1 ration | no placement or pickup requested | Wording: "slide" is not on the list. Second draft (move the ring to Tallow): "the handoff does not name Tallow". The player has never been told that name: the game itself hides it (row 786). | Lost |
| 14 | 35 | ask where Willow is held (no item) | ring to Tallow, carried over from the refused scene | the handoff does not name Tallow | The GM remembered its own refused draft. | Rescued |
| 15 | 37 | give one whistle to Morwen and one to Frizwick | move 1 of Whistle x2 to Morwen, move 1 to Frizwick | duplicate operation | Form: a stack cannot be shared between two people in one reply. Twice. | Lost |
| 16 | 40 | pass my healing salve through the bars to Willow and the prince, pick the lock (rolled 15, success) | move the vial to Princess Willow | the handoff does not name Princess Willow | The player did name Willow. The reply answered the roll, and the check seems to have read the roll's own text instead of the action that asked for it. To confirm in code. Twice. | Lost, roll kept |

**By cause:** the player's wording against a word list: 6 (rows 1, 2, 4, 5, 11, 13). A name the player was never told, or lost behind a roll: 2 (14, 16). A form the engine cannot file: 5 (3, 6, 7, 10, 15). Two rows with one name: 2 (9, 12). The player's yes could not be asked: 1 (8). A fair refusal: 0.

## What the checks let through in the same run

- **Turn 33, confirmed in the saved reply.** The player swapped a blade for one of Frizwick's throwing knives. The GM filed `move|I131|Morwen Zethran|hero`: Morwen's knives, not Frizwick's. Filed without question.
- **Reported by the player, not checked here:** at turn 15 a "cold iron ring" thrown away removed one of the warded rings; berries and fish given at turn 9 never entered the pack; a spindle left in a grate at turn 34 was never removed; a lantern lent at turn 28 was never recorded.

The wording rules do not protect the pack. They refuse replies by vocabulary and pass replies that name the wrong item.

## Row 900 on a real model

16 first refusals, 5 rescued by the second ask (31%), 11 lost. In 6 of the 11 the second draft was the same tag as the first: the note to the GM gives the reason in the engine's words ("no placement or pickup requested"), which tell the GM nothing it can act on, because its tag was right. The rule held every time: nothing of a refused draft was filed, and both kept rolls were kept.

## What graduates

- **Row 905:** this read, and the ruling it asks for: which rules stay when the GM files a change the player's action led to.
- **Row 900:** the second ask rescued 5 of 16; a rescued case has now been seen.
- **Not rows yet, for the ruling:** two rows with one name; coin to a companion (row 903 is its neighbour); the roll that hides the action.
- **Other observations of the player (not item custody), unverified:** "Sable Pallwick: dynamic Victor Marlow (beloved)" in a changes line, two names from no part of this story; the place header stayed "The Border Causeway" through three places; the time of day stayed "dusk" past 2 am; an arc closed the moment its quest was accepted (turn 9).
