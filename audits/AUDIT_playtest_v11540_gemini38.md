# AUDIT — playtest v1.1540, gemini-3.8-flash via the gateway

**Run.** 10 real GM turns after the opening, all committed (0 failed turns, 0 errors, about 20 s a turn, 209 s in all), driven by a Sonnet runner through `__ptRunToTurn(10, 0)`.
- **Campaign:** the standard campaign (`samples/modeltestcampaign.blueprint`, tone `swords`, Howard voice, the Korrag template), as `camp_1796535974581_5057` (`modelTestCampaign_gemini38flash_v11540`).
- **Account:** the owner's account, signed in in the preview on `localhost:8123` (server route, entitled).
- **Model:** gemini-3.8-flash through the server gateway.
- **Cost:** **$0.218** for 30 calls. The 11 turn calls came to $0.190 (237,802 input tokens, 163,856 of them cache reads, 3,169 output). The map's own calls came to $0.019 (8 landmark reads, 5 direction asks, 2 ground asks). Two summarize calls, one synopsis and one item filing made up the rest.
- **Files:** corpus [`dev/corpus_playtest_v11540_gemini38.json`](../dev/corpus_playtest_v11540_gemini38.json).
- **Commissioned by** the overdue scheduled playtest (`dev/schedule.json`, due 2026-10-14); owner 2026-12-05: "run the harness with sonnet, analyze with Fable".
- **Judged by** Fable 5.2.
- **Cleanup:** `__ptDeleteRun()` deleted exactly the run's campaign: this device's copy first, then the cloud copy, "deleted, checked absent" on the first attempt.

**Verdict.** **The engine is healthy at v1.1540 on gemini-3.8-flash, and the run found two real defects in the game and two in the harness.**
- **Clean:** no errors, every invariant held, the story follows the blueprint's premise, the Howard voice held, and a character's name stayed hidden until given.
- **Defect, the story:** on a reply that only asks for a roll, the map's receipt sentences were printed as the story ("You hear of cellar pens to the south."). Filed as #833.
- **Defect, the map:** a city district reached through a gate was filed inside the gate. Filed as #835.
- **The harness never rolled a die.** It answered every waiting roll with a filler action, so three attacks ended in a withdrawal and no combat, damage or loot was exercised. Filed as #834, with a second harness fault.
- **Coverage is therefore narrow:** this run says nothing about combat, gold, items, death or rest.

## Checks

| Check | Result | Evidence |
|---|---|---|
| Transport, the signed-in server route | ✅ | 11/11 turn responses, `errors[]` empty, no back-offs |
| Gemini explicit cache (#334) | ✅ | 163,856 of 237,802 turn input tokens were cache reads; the last run (v1.1078) had none |
| In-band buttons | ✅ 8/8 | `[SUGGEST:]` on every reply that did not wait on a roll; the three roll replies carry none, as designed |
| Invariants | ✅ | HP 14/14 throughout. XP 0, then 50 at t9 (two quest steps and the arc) and 110 at t10 (the quest's close and `[XP:10]`). `combat` set on t1, t3, t7 and cleared by `[COMBAT_END:disengaged]` on t2, t4, t8. Session tokens fell 2,405 to 568 at t4 and 2,484 to 816 at t9 (summarize fired twice; 2 chapters) |
| Tag fidelity | ✅ within what was exercised | Quests: `Survive the Slaver Ambush` active at t0 and closed at t9; `An Unwanted Reunion` offered t2, active t5, `ARC_COMPLETE` t9, completed t10; `The Gilded Cage` offered and active t9. Places: `LOCATION`, `SUBLOCATION` twice, `LOCATION_DESC` / `SIZE` / `HOURS`. Combat: `COMBAT_START` + `COMBAT_STATS` three times for the same foe at 18 HP, never past the first roll |
| The roll's fields (#654, #750) | ✅ | `[CHECK:Longsword attack\|+5\|DC 13\|1d8+3\|taking a spiked lash across the face]`: the damage dice and the stake both arrived, and the card printed both |
| Unknown-tag census (`dev/tag-census.js`) | ✅ | none unknown. 30 tags seen, 104 never (a 10-turn run with no fight, no purchase and no item) |
| A name before it is given (#786) | ✅ | Theron Wyndfall is "the scarred marauder with the spiked lash" in all 8 narrated replies and in every button; his name rides only the tags. Not checked: the `[WHISPER:]` of t5 names him ("Theron sneers that…"), and I did not confirm whether a whisper's text reaches the player |
| Map declarations (#832) | ✅ | 26 `MAP_REVEAL` in the run, none refused. `center` was never written. `unknown` was written three times for `fighting pits` while it had no direction, then `S` at t6, and was filed |
| **The story on a roll reply (#775)** | ❌ **t3, t7** | The story printed "You hear of fighting pits; its precise position is not established." at t3 and three such lines at t7, beside the roll card. Mechanism: `atlasKnowledgeCommitResult` keeps the receipts as the narration when the reply holds nothing else after `cleanTxt`, and a reply of map tags plus `[CHECK:]` is such a reply. Filed as **#833** |
| **Where a district is filed (#771)** | ❌ **t10** | At t9 the GM wrote `[LOCATION:Ashenveil]`, `[SUBLOCATION:High Gate of Ashenveil]`, then declared the city's districts as features of the gate (`Lower Wards\|S`). At t10 `[SUBLOCATION:Lower Wards]` was filed as `Ashenveil\|High Gate of Ashenveil — Lower Wards`: a district inside a gate. The engine followed its rule (a site the sheet shows is inside that place). Filed as **#835** |
| One place under several names | ⚠ observation | The city to the south is on the Crossroads' record as `High Gate of Ashenveil`, `Ashenveil`, `looming towers of Ashenveil`, `the city` and `High Gate`, with `the docks`, `slaughterhouse`, `fighting pits` and `cellar pens` beside them, all "S, reported". This is the case #830 describes; added there as evidence, no new row |
| The map's own calls | ⚠ observation | 15 small calls for 10 turns (8 landmark reads, 5 direction asks, 2 ground asks), 9 percent of the cost. Both city places answered `other`, so both keep the pin sheet |
| Soundscape | ⚠ observation | One `[SOUNDSCAPE:]` in the run (t3, accepted). None for Ashenveil on arrival (t9, t10). Not checked whether one was owed |
| Starting armour | ⚠ observation | The GM equipped the longsword at t1 (`[EQUIPPED:Korrag\|Longsword\|on]`) and never the chainmail; the sheet ends with Chainmail not worn. The harness's template starts gear unworn |
| A quest step closed generously | ⚠ observation | "Repel the slaver ambush" was marked true at t9 after the hero walked away and the slavers left with their captives |
| Prose voice (Howard) | ✅ holding | **Early (t0):** "The iron stench of fresh slaughter cuts through the ash before the screams even carry down the eastern trail." **Mid (t5):** "Memory surges like bile in your throat, cold and sharp." **Late (t10):** "plunge into the gullet of the Lower Wards." One repeat: "like broken teeth" (t9) and "like crooked teeth" (t10) |
| Coherence: the dead-actor scan | ✅ | no death in the run |
| Coherence: thread dropout | ✅ | the premise's nouns (Valerius, the fighting pits, Ashenveil, the pit-fighter's past) are in t2, t4, t5, t6, t8, t9 and t10 |
| Coherence: read as a story | ⚠ | It reads straight, but as a loop: Korrag raises his sword three times and withdraws three times before the same taunting slaver, which is the harness's doing (#834), and the GM kept the scene consistent through it |
| **Harness: a waiting roll** | ❌ | With the roll card up there are no buttons, so `__ptChoose` sent its filler ("I take stock of my surroundings and press on.") on t2, t4 and t8, and the GM read it as a withdrawal. 6 of the 10 turns went to that loop. Filed as **#834** |
| **Harness: stale raw responses** | ❌ | `raw[]` arrived with 8 responses from two earlier campaigns of the day (the #832 live turns were driven by hand, which fills `raw` and not `log`). The start check reads `log.length` only. They were removed from the corpus on disk, and the file says so. In **#834** |

## What graduates

- **#833** (TODO_Atlas.md): receipt sentences printed as the story on a roll reply.
- **#834** (TODO.md): the harness rolls no waiting check, and its unsaved-corpus check misses raw responses.
- **#835** (TODO_Atlas.md): a district reached through a gate is filed inside the gate.
- **#830**: one more piece of evidence (the city under five names).

## What stays on the play checklist

- Combat, damage dice, gold, items, death and rest: not exercised by this run. The owner's play, or the next harness run once #834 is fixed.
- Whether a whisper's text is shown to the player before the name is given.
- #832's v1.1540 rule (no direction for a placed thing dropped alone) did not come up; it is still proven by its test alone.
