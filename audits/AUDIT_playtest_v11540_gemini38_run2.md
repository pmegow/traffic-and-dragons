# AUDIT — playtest v1.1540, gemini-3.8-flash, run 2 (the harness rolls)

**Run.** 10 real GM turns after the opening, all committed (0 errors, 147 s of driving), driven by a Sonnet runner through `__ptRunToTurn(10, 0)` on the harness as fixed by #834.
- **Campaign:** the standard campaign (`samples/modeltestcampaign.blueprint`, tone `swords`, Howard voice, the Korrag template), as `camp_1796538644316_2624` (`modelTestCampaign_gemini38flash_v11540_run2`).
- **Account:** the owner's account, signed in in the preview on `localhost:8123` (server route).
- **Model:** gemini-3.8-flash through the server gateway.
- **Cost:** **$0.210** for 25 calls. The 11 turn calls came to $0.189 (239,307 input tokens, 163,856 of them cache reads). The map's own calls came to $0.015 (8 landmark reads, 3 direction asks).
- **Files:** corpus [`dev/corpus_playtest_v11540_gemini38_run2.json`](../dev/corpus_playtest_v11540_gemini38_run2.json). The first run of the day is [AUDIT_playtest_v11540_gemini38.md](AUDIT_playtest_v11540_gemini38.md).
- **Commissioned by** the owner, 2026-12-05: "Run it again", to cover the combat the first run could not reach.
- **Judged by** Fable 5.2.
- **Cleanup:** `__ptDeleteRun()` deleted exactly the run's campaign: this device's copy first, then the cloud copy, "deleted, checked absent" on the first attempt. The corpus in the page was then cleared.

**Verdict.** **Combat, the player's rolls, damage and rest all work at v1.1540, and the harness now reaches them. The run found one new defect and added evidence to three open rows.**
- **Clean:** four checks rolled, each answered by the right `[DICE:]` record and the right narration; hit points and the foe's hit points followed every tag; the long rest healed and moved the clock.
- **New defect, the quest:** the GM closed a quest step and the first arc after the hero fled the fight beaten, with nothing of the step's condition met. The first run did the same. Filed as #836.
- **More evidence:** receipt sentences beside the roll card (#833); the place filed as a thing in itself (#756); a name printed once before it was given (#786, corrected as designed).
- **Still not covered:** a kill, loot, gold, a purchase, death.

## Checks

| Check | Result | Evidence |
|---|---|---|
| The harness rolls (#834) | ✅ | turns 3, 5, 7 and 9 are kind `roll`; no filler action was typed; `errors[]` empty. Turn 10 is kind `rest` (4 of 14 HP) |
| The player's rolls | ✅ 4/4 | Longsword attack 11 + 5 = 16 against DC 13, hit, 1d8+3 = 4. Dodge 4 + 1 = 5 against 12, failed. Athletics 4 + 5 = 9 against 12, failed. Athletics 8 + 5 = 13 against 12, success. Each reply opens with the `[DICE:]` record the engine sent, and the prose matches the outcome every time |
| Damage dice (#654) | ✅ | the hit's `[DICE:…\|1d8+3 = 1 + 3 = 4]` was applied as `[ENEMY_HP:Kadrun Zethran\|-4]`: 18 to 14 |
| The stake (#750) | ✅ 4/4 | every check named its stake, and each failed check cost what it named (the gash across the shoulder, the dirk in the ribs) |
| Invariants | ✅ | HP 14, 12 (`[HP:-2]`), 7 (`-5`), 4 (`-3`), then 14 after `[REST:long]` and `[HP:+10]`. Combat set at t2 with three foes, rounds 1 to 4, cleared by `[COMBAT_END:disengaged]` at t9. The clock went to Day 2, 6:00 am on the rest. Summarize fired once |
| Tag fidelity | ✅ | three `COMBAT_START` + `COMBAT_STATS` in one reply, `CONDITION` and `CONDITION_REMOVED` for Shield Wall around the turn it covered, `SOUNDSCAPE` accepted, `SUBLOCATION` and `SUBLOCATION_LEAVE` for the overhang |
| Unknown-tag census | ✅ | none unknown; 32 tags seen |
| In-band buttons | ✅ 7/7 | on every reply that did not wait on a roll |
| **A quest step and the arc closed without their condition (#836)** | ❌ **t10** | The step is "Survive the caravan ambush and uncover Valerius's sorcerous enterprise". The hero wounded one slaver, lost 10 of 14 HP, fled north and slept. The GM then wrote the step true and `[ARC_COMPLETE:An Unwanted Reunion]`; the engine closed the arc, closed the quest with it and opened the next arc. Run 1 did the same at t9 after the hero walked away from the captives ("Repel the slaver ambush" marked true). Filed as **#836** |
| The quest's title | ⚠ observation | The GM opened the quest as "The Iron Collar", which is the act's name; the arc is "An Unwanted Reunion". The engine accepted it and closed it with the arc ("1 side thread closed with the arc") |
| **Receipt lines beside the roll card (#833)** | ❌ **t2** | "You see this road to the east. You hear of Ashenveil to the south." Both declarations carry handles the GM could not have written (f5, f6 for new things), so they are the map's own landmark reader's, added to the reply before the commit. Added to #833 |
| **The place filed as a thing in itself (#756)** | ❌ | The reader filed `this road` (E) and `crossroads` (no direction) as things at The Crossroads of Ashenveil, and `wasteland` and `cart tracks` at the overhang. #756 says a place is not a feature of itself. Added to #756 |
| A name before it is given (#786) | ⚠ one slip | t3 narration: "Kadrun grunts in fury", before the story gave the name. Every later reply says "the broad-shouldered slaver leader". The same reply's button named him and was shown with the description: "Drive broad-shouldered slaver leader with notched falchion hard into the broken wagon." (no article, since the description was filed without one) |
| Starting armour | ⚠ observation, 2 of 2 runs | Chainmail is not worn on the sheet at the end; the prose has blades "skimming harmlessly off linked rings". The GM equips the sword and not the mail |
| Prose voice (Howard) | ✅ holding | **t3:** "Steel clears the scabbard in a hiss of cold iron." **t7:** "Iron grates across bone, tearing skin and drawing a burst of hot red down your ribs." **t10:** "Your meat has knit, sore and stiff beneath the dented links of your mail, but your blood runs hot again." |
| Coherence | ✅ | one fight, told straight: a hit, two failures that cost what they named, a break-away, a camp. No death, so no dead-actor case. The premise (Valerius, the pit-fighter, Ashenveil) is in t1, t7, t9 and t10 |

## What graduates

- **#836** (TODO.md): a quest step and its arc closed without the step's condition met, 2 of 2 runs.
- **#833**: second and third sightings, and where the lines come from (the map's own reader).
- **#756**: the reader filed the place as a thing in itself.

## What stays on the play checklist

- A kill, loot, gold, a purchase and death: still not exercised. Ten turns of a three-on-one fight ended in a retreat.
- Whether worn armour counts for anything when the sheet says it is not worn.
