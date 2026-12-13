# Pre-review overhaul checkpoint

The last tracked tree before the five review workstreams is `a62fddab77bca56b41fc06f5cb04c7ed33cc548e`.
The intended checkpoint tag is `pre-review_overhaul`. This note alone does not verify that Git created the tag.

The baseline is the tracked game, without local review reports, artwork or player saves.
Preserve free-form solutions, established character identity, player knowledge, item custody and complete turns across reloads.
The two reference routes are Noll's public seal comparison in Riverlight and Tamsin's flue rescue and return home in The Silence Between Leaves.
Record the implementation plan, drift review and verification status in the project tracker.

## Review before implementation

| Work | Failure to reproduce | Unsafe approach ruled out | Safer boundary |
|---|---|---|---|
| #861 | Both v1.1540 Gemini corpora close An Unwanted Reunion. One credits repelling the slavers on leaving, the other credits uncovering the enterprise on resting. In Silence a bypass left a live arc at the ending. | Closing everything on an epilogue request would abandon live threads and pay unearned rewards. Unwinding a bad close after parsing is too late for XP and the arc wall. | Review the proposed reply before map discovery and the normal commit. Keep strict active titles and one sequential transition per reply. Use ordinary advancement for resolved alternate paths. Refuse premature closure with a recoverable explanation. |
| #862 | A failed check named a forged parcel. A private continuation explanation disclosed the library. | Rewriting every mention of “forged” in storage destroys legitimate discoveries. A prompt instruction alone already failed. | Use the current unopened arc boundary. Reject protected disclosures before publication. Keep private continuation reasoning out of player receipts and retain it in the existing GM record. |
| #863 | A single gaoler candidate absorbed a merchant with the same physical descriptor. The raw sentry name alone did not reproduce the incident. | A location change cannot disprove identity. NPCs travel. A global key migration would touch every tier and violate #202. | Reject conflicting role-only matches in the existing containment check. Preserve exact keys, deliberate aliases and genuine abbreviated names. Verify speech, cast and first meeting independently. |
| #864 | Pointing at the button added it. The fitting appeared during a ledger inspection. | Removing an item after processing could consume a prior copy or corrupt a companion trade. Inferring a transfer from a definition also fails. | Check the proposed gain before any mutation. Keep matched transfers, explicit acquisitions and prior stacks intact. Review unsupported gains as a whole reply. |
| #865 | A failed session write left world and memory ahead of the conversation. | Three writes plus exception rollback cannot handle a killed tab. Moving to a new unrecognized storage key would orphan the map viewer and story compiler. | Preserve the legacy read contract or migrate all readers together. Publish a coherent turn, retain the prior state across failures and exercise reload before allowing play. |

## Drift checks

Compare stable and volatile prompt bytes on the same three existing saves. The stable SHA-256 prefixes at the checkpoint are `33f73bc69650` (Silence, turn 7), `beea521b42bf` (Runelords, turn 1903 repaired) and `b11d6a34c57d` (model test, turn 10). The volatile prefixes are `c9c5adf076f8`, `a65f4d36a849` and `36fd0f599014`. Use detached reads. The first capture emitted the existing atlas version warning.

Check real reply replays against the existing oracles. Keep tag docs, parser order, canonical transactions, transcript pairing, cache split and style position intact. Test the rejected path and a legitimate control for each change. Compare short-turn allocations with long saves, avoid per-turn history duplication and unbounded retry loops, and include device quota in the local save tests. No change here needs new audio or WASM resources.

## Evidence receipts after implementation

The checkpoint above remains the implementation baseline. The three completed read-only briefs supplied the observations below. Tool calls and elapsed times are the investigators' estimates. Token counts were unavailable. Earlier interrupted work is excluded from these estimates.

| Brief | Tool calls | Elapsed | Evidence used |
|---|---:|---:|---|
| Progression | ~18 | ~4 min | Both #836 runs, the arc wall, payment order, delegated want and local Silence ending |
| Disclosure and custody | ~22 | ~4 min | Check speech and display, continuation reasons, 38 corpora and the #829 transfer controls |
| NPC continuity | ~18 | ~3 min | Both lookup orders, role controls, party and cast effects, aliases and literal sentry control |

The briefs distinguished observed behavior from possible explanations, reported fixture errors and stayed within read-only scope. The full campaign operands were unavailable for the reported sentry reveal. A repeat investigation should capture the exact GM response and pre-turn snapshot with player consent. It should also request the expected outcome for every incident separately, including differently titled side quests. See the [implementation report](../ChatGPT_REVIEW/Implementation_Astra6.3.html) for verification and limits.
