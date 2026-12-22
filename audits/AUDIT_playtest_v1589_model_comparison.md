# Playtest audit: four GM models on The Silence Between Leaves (engine v1.1589)

**Played** 2026-12-21 and 22, signed in through the game server. **Reader's page:** [research/gemini_3.8_vs_helium.html](../research/gemini_3.8_vs_helium.html).

**Verdict.** Keep Gemini 3.8 Flash (low thinking) as the default GM. Gemini Helium at low thinking is the candidate to replace it in January if its prompt caching can be made to work. Helium at high thinking is not worth its cost or its wait. Claude Sonnet 5.6 wrote best and costs five times what Flash costs per turn.

## Setup

- Blueprint: the bundled *The Silence Between Leaves* (four acts, fifteen arcs, tone high, author voice Gaiman), as the owner asked; not the standard model-test campaign.
- Party: Ammut (Rogue 19) as hero; Frizwick, Morwen Zethran and Daeris as companions, from the owner's cloud library.
- Each turn was chosen by a player agent (Sonnet) that read only the player's view, through `dev/playtest-played.js`. Sittings of about 50 turns; notes handed on between sittings.
- Engine v1.1589 for the Gemini runs. The Sonnet run used v1.1589 plus the Sonnet 5.6 change (local label v1.1590; landed on master as v1.1607, #898).
- A first Flash run pressing random buttons was stopped at turn 35 on the owner's word and is not counted (`dev/corpus_playtest_v1589_silence_flash38_random_aborted.json`).

## Numbers (from `node dev/compare-sweeps.js <corpora>`)

| | Flash 3.8 low | Helium low | Helium high | Sonnet 5.6 low effort |
|---|---|---|---|---|
| Turns | 150 (cap) | 138 (ending) | 100 (owner's cap) | 128 (engine fault) |
| Acts / arcs completed | 2 / 9 | 4 / 15 | 1 / 7 | 1 / 6 |
| Act completions at turn | 71, 104 | 24, 42, 129, 138 | 82 | 33 |
| Prompt tokens | 8.98 M | 8.95 M | 8.56 M | 15.98 M |
| Output tokens | 175,530 | 380,458 | 900,696 | 431,922 |
| Prompt read from cache | 24.2% | 0.5% | 0.5% | 37.0% |
| Cost | $5.92 | $16.22 | $19.54 | $25.09 |
| Cost per turn (from 1 Jan 2027) | $0.039 ($0.079) | $0.118 | $0.195 | $0.196 |
| GM reply median / p90 / max | 5.9 / 8.5 / 22.9 s | 4.9 / 7.6 / 14.3 s | 18.8 / 32.8 / 73.6 s | 10.6 / 17.1 / 24.9 s |
| All calls of a turn, median | 17.3 s | 16.3 s | 40.6 s | 23.5 s |
| GM calls per turn | 1.16 | 1.26 | 1.67 | 1.55 |
| Output tokens per GM reply, median | 411 | 644 | 3,804 | 1,311 |
| Story words per story reply, median | 151 | 186 | 335 | 196 |
| `[CHECK:]` tags | 16 | 31 | 60 | 75 |
| Replies with no tags | 0 | 1 | 0 | 0 |
| Replies echoing the player's quoted line | 2 of 38 | 21 of 68 | 2 of 47 | 2 of 57 |

Every reply without `[SUGGEST:]` was a roll request (16/16, 31/32, 60/60, 75/76), which carries none by design. The script's `narrationWordsMedian` is misleading for the runs with many rolls (it counts the roll card as a narration); the story-word row above is computed from the raw replies over 60 words.

Total spend on the comparison: about $68 (the four runs plus the stopped one), against a $25 weekly allowance. The owner was told at $43 and capped Helium high at 100 turns; the Sonnet run was ordered after that.

## Findings by model (player reports, checked against the corpus where marked)

**Flash 3.8.** Sent the party home at turn 34 with act one incomplete, then returned to the same quarry at turn 68 and replayed the rescue (location tags: verified). Arc "The Empty Cell" completed at turn 70 (verified). Sent the party home again at turn 112. Duplicate rings of truth; a bound villain at large.

**Helium low.** Finished the module. Arcs closed within one or two actions in act one (arc turns 20, 23, 27, 30, 37, 41: verified). Sent the party home at turn 67 for about 45 turns, then returned without replaying. Epilogue contradicted the climax. Echoes the player's spoken line (21 of 68: verified).

**Helium high.** 60 rolls in 100 turns (verified). First act took 82 turns (verified). About fourteen refused actions reported. Turn 100 left unresolved by a refusal.

**Sonnet 5.6.** On the authored plot for all 128 turns; no early return home (location tags: verified). Narrated off-screen scenes for about 13 turns; two gender flips. Stopped by the consumable-check loop below.

## Engine findings (seen on v1.1589; check on master before work)

1. **The consumable check can lock a campaign (root cause read in code, present on master).** `detectGhostConsumables` queued `Frizwick | Radiant Cinder Flask` during combat, where `buildConsumableNudge` is silent. The flask was removed at turn 115. When combat ended the note fired and asked for `[COMPANION_ITEM_LOST:Frizwick|Radiant Cinder Flask]`; Sonnet complied; the item registry refused the whole reply ("missing Radiant Cinder Flask with Frizwick"); the refusal restored the queue, so the note fired again on every send. Four actions in a row were refused at turn 128. Two faults: the note does not check that the item is still held, and a removal of an item that is not there discards the reply. Row 899.
2. **One refused item change discards the whole reply**, including a won roll, under all four models. Messages seen: "no witnessed handoff", "no confirmed gift", "no confirmed sale or destruction", "ambiguous transfer", "duplicate operation", "exchange was left unapplied". Several followed the game's own suggestion. Row 900.
3. **The GM can send the party home with acts pending** (Flash twice, Helium low once), and arcs complete before their objective is met. Row 901.
4. **Helium's implicit cache does not hit** (0.5% of 8.9 M prompt tokens). Cause not found. The game's `MODEL_PRICING` has no Helium row and Flash's price changes on 2027-01-01. Row 902.
5. Name mask: named characters shown as "the stranger"; a hidden name in a roll's stake and the quest list; a description filed as a name. All four runs.
6. Spoiler guard refused ordinary questions: Helium low 2, Helium high 1, Sonnet 1.
7. Quests closed "with the arc" while live. All four runs.
8. Display: time-of-day chip fixed on "dusk"; place label lagging; "Location changed:" printing cut-off scenery; "Press on toward" the place just left; shop buttons mid-standoff.
9. Internal warnings shown to the player: COMBAT_GROUP refused, Cast omits, DUPLICATE ITEM, Clock reconcile SKIPPED, memory filing retries on a pronoun check.
10. Turn 1 changes line names "Sable Pallwick" and "Victor Marlow", who are in no scene (Flash and Sonnet runs). Not investigated.
11. `d20 · unrolled` cards for rolls "the GM rolled" that the story did not resolve (Sonnet turns 108, 122, 124).

Findings 5 to 11 are recorded here and have no row yet; several touch rows already open (#786, #862, #869). They were not checked against v1.1607.

## Kept

All four campaigns are in the owner's account: `modelTestCampaign_Silence_played_flash38`, `_helium_low`, `_helium_high`, `_sonnet56`. A memento of each is saved on the server (Home, My mementos). No character was exported. The stopped random campaign was deleted on the owner's word.

## Corpora

- `dev/corpus_playtest_v1589_silence_played_flash38.json`
- `dev/corpus_playtest_v1589_silence_played_helium_low.json`
- `dev/corpus_playtest_v1589_silence_played_helium_high.json`
- `dev/corpus_playtest_v1590_silence_played_sonnet56.json`
- `dev/corpus_playtest_v1589_silence_flash38_random_aborted.json`
