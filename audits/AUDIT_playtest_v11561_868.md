# Playtest v1.1561 · Item custody and drift

## Run

Requested follow-up on #868 after UUIDs and charges. [Interactive review and both diaries](../ChatGPT_REVIEW/Riverlight_Silence_Custody_v1.1561.html). Deployed build b373a24a, Gemini 3.8 Flash Low, December 13, 2026. Times are Pacific, start through observed epilogue.

| Save | Catalog | Time | Turns | Story calls | Estimated cost |
|---|---|---|---:|---:|---:|
| [Riverlight - Mara Quill - 1561 custody](../dev/corpus_playtest_v11561_riverlight_868.json) | v1.04 | 3:55:59–4:06:44 pm | 19 | 22 | $0.6784 |
| [Silence - Ewan Reed - 1561 custody](../dev/corpus_playtest_v11561_silence_868.json) | v1.17 | 4:09:54–4:31:43 pm | 42 | 56 | $1.8933 |

**Verdict. Keep UUIDs and keep #868 open. The same stone survived a loan, companion handoffs, reload and conversion to a gift. The ring alone left. Four mixed-format refusals still interrupted play. The runs also exposed a duplicate payment and delayed progress. Neither can be attributed to the inventory change from these routes alone.**

## Checks

| Check | Result and evidence |
|---|---|
| Item identity | ✅ One Loop UUID in all 12 Silence saves. S24 gift left the count unchanged. S25 returned the ring alone. No duplicate carried UUIDs on the final sheets. Rowan's own inventory is unverified. |
| Charges | ✅ Split food survived S25. Restock after exhaustion allocated I23. Two purchased charges became three, then two after a gift. R6 ended 2 + 1. |
| Independent operations | ❌ S6, S25 twice and S29. On an S13 copy, a valid ration use failed when combined with equipping another item. A mixed S24 return also failed without changing the world. |
| Inspection and intent | ❌ R10 required a separate inspection and pickup. S12 retained the successful result but offered unwanted velvet. S23 suggested presenting evidence absent from the packs. |
| Economy | ❌ R7 and R18 paid 10 gp each for one contract. R19 player refund restored 35 gp. No negative balances observed. |
| Progress and XP | ❌ R11 abandoned the successor quest. R14 recovered it. S22–23 rescue and testimony earned act credit at S37. Final XP 800 and 1,920. All ten quests completed. |
| HP and combat | ✅ Final HP 8/8 and 25/25. S21 alarm led to S22 escape and cleared combat. No persistent encounter observed. |
| Facts and disclosure | ❌ R11 asserted a working wharf, contradicted at R12. R5 named the stranger, R8 anticipated the pulse check, S11 called the velvet planted before the tracking result. |
| Roster | ✅ No fused sheet seen. Both heirs joined after the escape. All three companions departed at S31. |
| Continuity | ❌ Farren switched from they/them to “his marsh-pole” in the epilogue. Bram's status still described a dispute already settled. |
| Voice | ✅ Riverlight moved from “wet silt and woodsmoke” to “the water flows on in peace.” Silence carried the ferryman from “crushed fern and peat” through “The watch is up!” to “home at last where the river belongs to men.” The late dispute stretched the ending. |
| Summaries and exposure | ✅ Six and fourteen summary calls. No UUID or raw ITEM_OP leaked into saved story. Twelve paired offline prompt builds isolated the item rules and live register. |
| Cache | ❌ Silence ended with 21 misses. The earlier version also lost reads. Removing the item additions left six stable prompt variants. The meter understated reuse in both runs. |

Evidence came from interactive play, exported stories, saved receipts and offline copies. Rejected raw tag bodies, a full per-turn debugger error log, every foe field and exact summary threshold transitions were unavailable. Controlled parser inputs are examples, not transcripts.

## Follow-up

- Tracker — #868 independent transactions and intent, #861 successor cleanup and act timing, #869 reveal boundaries, #871 settlement, #872 cache diagnostics.
- Play checklist — verify off-party receipt, same-name devices and recharge, the wharf's provenance, pronouns in endings and resolved NPC attitudes. Repeat the holder-name warning and check a declined transfer after a successful roll. Two ordinary reloads passed. Crash recovery was outside this run.
