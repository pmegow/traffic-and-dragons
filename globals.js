var MDL="claude-sonnet-5-6"; // Anthropic's default model — Sonnet 5.6 since v1.1607 (#898, owner ruling 2026-12-21: it replaces Sonnet 5; same $2/$10, cache read halved); Sonnet 5 from 2026-08-15, 4.6 before
var SCENE_REF_ACTOR_CAP=10;     // #168 W2: accepted referents in one active scene. Overflow preserves them and makes irreversible identity writes fail closed.
var SCENE_REF_NEGATIVE_CAP=10;  // #168 W2: explicit/inference exclusions per active scene; same no-eviction rule as actors.
var SCENE_REF_SEALED_CAP=6;     // #168 W2: transitioned frames retained until a structured summary acknowledges them.
var CANON_TXN_CAP=24;           // #168 W2: bounded idempotency/quarantine receipts for death/quest/reward envelopes.
var CANON_TXN_RETIRE_TURNS=12;  // #168R3: committed receipts older than this retire on structured-summary success (quarantined receipts NEVER retire — poisoning is a contract); without retirement the cap permanently killed envelopes at receipt 24.
var IDENTITY_CONFLICT_CAP=8;    // #168 W2: unresolved referential conflicts surfaced back to the GM.
var IDENTITY_CONFLICT_STALE_ATTEMPTS=5;
var IDENTITY_CONFLICT_REARM_CAP=2;/* #190ⓓ: a shelved dispute re-arms at most this many times, and only on a NEW refusal reason — an identical retry is the loop itself */
var COMBAT_STALE_TURNS=2;      /* #214②: turns an OPEN encounter may go without a single combat tag before the
                                  engine asks for the missing outcome. Deliberately short — combat is high tempo,
                                  and the failure this catches (narration ends the fight, no tag follows) shows up
                                  on the very next turn. */
var REWARD_CLAIM_CAP=3;        /* #215: unanswered reward claims held at once. Small on purpose \u2014 a claim is a
                                  modal the player must answer, and a stack of them is its own immersion break. */
var W2_WITHHELD_CAP=12;        /* #213: reward tokens itemised on one conflict record. Bounded because a stubborn model re-refuses the same claim every turn — the ledger is a player-facing receipt of what a dispute cost, not an accumulating log. */
var PRESENCE_OBSERVED_CAP=16;   // #194: derived actors per scene frame (frame.observed[]). EVICTABLE — engine-derived and re-derivable from the tag stream, so LRU eviction is safe and it must NEVER arm the W2 overflow latch (auto-derivation in a busy tavern would otherwise freeze every irreversible identity write).
var SPEECH_EVIDENCE_TURNS=60;   // #194: how far back the death gate's speech limb reads transcript speaker maps (entry.sp), relative to the claim turn. Tuned on the live t1903 save: 60 reproduces the panel's witnessed census exactly (37 → 9 = party + Caul + the four characters actually in scene); the mention channel it replaces authorized ~1,000-turn-stale NPCs.
var DEATH_EVIDENCE_NOTES=2;     // #194 L3: fork-note deliveries per refused-death subject before the valve hands the dispute back to the standing conflict machinery (which shelves at IDENTITY_CONFLICT_STALE_ATTEMPTS).
var CAST_REFRESH_TURNS=12;      // #194 L4: turns at one node before the engine re-asks for a [SCENE_CAST:] (the 57-turn-tagless-dungeon case — location tags alone starve the ask trigger).
var CANON_CONTRA_COOLDOWN=25;
var COMMITMENT_PING_MAX_AGE=10;
var RECURRING_NAME_COOLDOWN=30;    // P7: turns between registration nudges for the same unregistered name
var RECURRING_NAME_MIN_TURNS=3;    // P7: distinct GM turns a name must recur in before the engine asks
var RECURRING_NAME_MAX_NUDGES=2;   // P7: ignored twice = the owner ruled it not-an-NPC; never ask again    // P4b/#169: a dated-commitment ping older than this is stale scene context, not a live gap      // P5①: turns between canon-contradiction notes for the same NPC (the deity-drift cadence) // #175: pointed deliveries before an unanswered conflict is shelved stale (the t1742 row fired 14 times unanswerable — a note N deliveries cannot clear will not clear on N+1)
var SUMMARY_IDENTITY_ROW_CAP=12;// #168 W6: compact identity authorities in one extractor call; priority is player, party, scene, then mentioned NPCs.
var SUMMARY_IDENTITY_CHAR_CAP=1600;// #168 W6: hard prompt bound for the uncached summary identity block.
var SUMMARY_IDENTITY_QUARANTINE_CAP=12;// #168 W6: non-injected exhausted-validation receipts retained for forensics.
var SUMMARIZE_AT=2400; // session-token threshold: summarize() gate, sendAction trigger, membar colors (amber at 80%).
// Counts only UNEXTRACTED session tokens (past worldState.sessKept — see sessKeptStart, memory.js).
// Raised 1200→2400 with #28: 1200 was tuned in the 2-3-sentence-cap era; prose-voice GM turns run
// 1,300-3,100 chars, so 1200 fired every ~2 exchanges in mature campaigns (the amnesia cliff).
var FUTURE_EXPIRE_TURNS=40; // #29: unresolved futureEvents older than this are swept at summarize time
var LATER_ACT_GOALS=false;  // #874 R5 (owner 2026-12-14): an act the story has not reached is sent to the GM by its TITLE alone; its goal can name the villain ("expose King Grist's scheme"). true = send every act's goal again (the rule before v1.1580). The two-run test for contradictions is dev/live-874-later-acts.js; it has not been run.
var ACT_TURN_BUDGET=100;    // #23/#43: soft per-act pacing target — buildSkeletonBlock nudges toward the act's turning point once the ACTIVE act has run longer than this (measured from worldState.actStartTurn)
var ARC_TURN_BUDGET=50;     // #23 (v1.296): soft per-ARC pacing target — a single active arc that outlives this (measured from arc.startTurn) gets a targeted "close THIS arc" nudge. Half the act budget: one arc eating >half an act's whole turn allowance is dragging (the t727 Skinsaw arc metastasized to ~220). Superseded by the act nudge only when >1 arc is active (parallel — can't attribute the overstay).
var ARC_DRIFT_RECHECK=50;   // #23 (v1.297): the inverse arc/quest desync (buildArcDriftNudge) — an arc still 'active' after its same-name quest already completed — RE-FIRES this often (per pair, from worldState.arcDriftNudged[key]=lastTurn) instead of latching once, so a "justify and forget" can't let the open arc go stale unwatched. Soft nudge only; never auto-closes (user's one worry is a premature close).
var SUMMARY_KEEP_EX=3;     // #28: max exchanges retained in sessionLog after a summarize
var SUMMARY_KEEP_TOK=1600; // #28: token cap on that retained tail (newest exchange always kept).
var QUEST_ESCALATE_TURNS=3; // P3: an active quest all-objectives-done for this many turns triggers the engine-note escalation in sendAction (see buildQuestEscalation, api.js)
var QUEST_STALE_TURNS=30; // #191ⓑ (owner-ruled 2026-08-14): an ACTIVE quest with no QUEST/QUEST_STEP tag activity for this many turns gets the outcomes-review engine note (buildQuestStaleNudge, api.js); also the re-fire cooldown and the #17 stalled-WATCH threshold. Legacy rows without lastTouch read infinitely old (the #133 ruling)
var QUEST_NUDGE_REFIRE_TURNS=5; // audit 2026-09-18 B1: the escalation and objective nudges latch per quest and re-fire only every N turns — an unlatched pair burned 1–2 of the 3 delivery slots forever and starved every builder below them
var AFTER_TURN_POLL_MS=60,AFTER_TURN_MAX_MS=300000; // audit 2026-11-19, U1: a step a commit schedules waits for the turn to let go (polled), and says so if it never does
var TOAST_LIFE_MAX_MS=5000,TOAST_MAX_VISIBLE=5,CAR_TOAST_MS=5000; // #838 (owner ruling 2026-12-11): info popups live at most 5s, max 5 visible (oldest evicted)
var CHECK_MOD_MAX=30;         // C3: a check's modifier is kept within ±this
var SUPERSEDE_NEEDLE_MIN=8;   // audit 2026-11-19, M3: a partial superseded-fact needle must be a whole phrase at least this long (a one-space needle retired a live fact)
var ERA_FAIL_PAUSE=3,ERA_FAIL_COOLDOWN_TURNS=60; // M5: an era compile failing this many times running waits this many turns before one more try
var AGENDA_QUEUE_MAX=6;       // M7: a companion's waiting wants (the queue rides the prompt and the portable sheet)
var ROSTER_RECENT_TURNS=40; // audit 2026-09-18 B2 (owner ruling 2026-09-16): an NPC unseen, unmentioned and not HERE for this many turns leaves the roster line and the KNOWN NPCs list (counted, never forgotten — the record returns on mention or on returning to where they were last seen)
var QUEST_OBJECTIVE_NUDGE_TURNS=3; // #129: an active quest with ZERO objectives for this many turns triggers the checklist engine note (see buildQuestObjectiveNudge, api.js)
var CORE_MEMORY_CAP=25;     // #40: defining-moments list cap, PER SHEET since #63 (v1.304) — generous, not infinite; overflow evicts to memory.archive with a loud warn (a full list means the triggers fire too easily, not that we need more storage)
var RENDER_PTR_CAP=60;      // #30: cap on worldState.renders — POINTERS only ({f,t,k} ≈ 40 bytes), never image bytes. A monotonic per-render list rides the sync blob, so it gets a bound like every other accumulator (standing audit dimension); oldest drop out first. 60 ≈ every render of a long campaign at a realistic render rate, ~2.4KB.
var CONDITION_AUDIT_TURNS=12;   // #46 audit teeth: a party condition this many turns old (or unstamped/legacy) makes buildConditionAudit fire
var MANA_BLOOD_HP=3;        // #110: NECROMANCER-ONLY overdraw price — HP paid per mana point cast beyond an empty pool (draft constant, flagged for the balance pass; the engine deducts it, the GM is told never to re-emit [HP:] for it)
var TT_HISTORY_MAX=6;       // #76: max Table Talk Q/A pairs fed back into the TT prompt (its OWN log — never sessionLog, so TT chatter can't reach story context). Stored list is capped at 2x this.
var TT_HISTORY_CHARS=3000;  // #76: char budget on that TT history (newest pair always survives)
var TT_CAP_MATCH_MAX=6;     // #76: max capability-bible entries expanded to full canon per question (the index of ALL names is always sent; only matches get the 6-row detail)
var CONDITION_AUDIT_COOLDOWN=12; // #46: at most one condition audit per this many turns — a kept condition gets re-audited next window, not nagged every turn
/* #168: token-bounded relationship canon. The old bare `wed` branch matched Owed/showed and
   therefore classified a passing favor descriptor as marriage-weighty in BOTH consumers
   (core-memory filing and downgrade detection). Spell out the intended morphology inside word
   boundaries: inflections remain weighty; unrelated words containing a short stem never are. */
var WEIGHTY_REL_RE=/\b(?:married|wed(?:s|ded|ding)?|w(?:ife|ives)|husbands?|spouses?|betroth(?:s|ed|ing|al)|lovers?|betray(?:s|ed|ing|al)|sworn|oaths?|blood[- ]?(?:bound|brothers?|sisters?)|nemes(?:is|es)|widow(?:s|ed|er)?|aveng(?:e|es|ed|ing))\b/i; // #40: relationship descriptors weighty enough to file as a defining moment. +wife/husband/spouse (v1.270, UA41): the t455 Morwen entries read literally "Wife" — the exact incident the reciprocity nudge exists to catch never matched the original list
// #167: once a bond downgrade is recognized, the check re-fires until the pair's descriptor is
// rewritten (resolution in stampRelationshipChanges). #168 established that t1666 never reached
// this persistence path: bare `wed` misclassified "Owed a favor" as weighty, so no check armed.
// The word-bounded matcher above closes that creation gap; delivery stays bounded on purpose.
var REL_DOWNGRADE_COOLDOWN=3;  // turns between deliveries of the same pending check
var REL_DOWNGRADE_MAX=3;       // total deliveries before the entry retires unanswered
var REL_DOWNGRADE_EXPIRE_TURNS=60; // #181: muted-but-unresolved entries archive out of live state this many turns after their last delivery (owner 2026-08-13: "60 sounds reasonable, adjust later if need be"); unmuted entries never expire
// #302 (owner ruling 2026-09-03): progression is ENGINE-PAID and level-scaled. The GM's own [XP:]
// is flavour, capped per response; the paymaster is awardMilestoneXp (tag_table.js), fired when
// the structured milestone lands — a quest close, a boss slain at a victory close, an act close.
// Expected pace on the crushed curve: two quests for L2, ~four for L4, ~eight for L6, ~thirteen
// for L10. The owner suspects it will run fast — tune these multipliers, never the curve's shape.
var MILESTONE_XP={quest:50,boss:100,act:200};   // × character level at the moment of the award
var LEVELS_LAND_AT_REST=true;                     // #349 (owner ruling 2026-09-05): a level LANDS at the next long rest — all owed levels, the whole party, HP and mana filled to the new maximums; XP accrues at once and the sheet says "rest to claim"
var COMBAT_HP_TAG_MAX=1000000;                     // #777 review: a [COMBAT_START:] hp beyond this is refused (a 300-digit figure became Infinity, saved as null)
var GOLD_TAG_MAX_CP=1e12;                         // audit 2026-11-19, T10: a single [GOLD:] beyond this many copper is refused (a 307-digit figure became Infinity)
var GM_XP_CAP_PER_LEVEL=10;                      // the GM's summed [XP:] per response is clamped to this × level (loud in muts)
var BOSS_HP_RATIO=1.5;                           // a slain foe whose maxHp ≥ this × the player's maxHp is a boss (a rostered NPC foe qualifies at 1.0×)
// #303 (owner ruling 2026-09-03): WANTS & ECONOMY. Wares are filed on the WORLD node by [WARES:]
// (a market belongs to the settlement, not the tavern the party stands in), capped by the node's
// LOCATION_SIZE tier — the GM's size vocabulary is physical scale (small/medium/large/vast), so
// the cap keys off that — and they EXPIRE after WARES_RESTOCK_DAYS of game time, when the market
// ask (buildMarketNote, api.js) fires again. Price = VALUE, never the party's purse: a [WARES:]
// price outside WARES_PRICE_BAND× of the bible value is warned about, never rewritten.
var WARES_RESTOCK_DAYS=7;
var WARES_CAP_BY_SIZE={small:2,medium:4,large:6,vast:10,unknown:2};
var WANTED_CAP=4;
var WARES_PRICE_BAND=3;
var WARES_CAP_SHOP=8;/* #558: a shop asks for at least WARES_MIN_SHOP and holds up to this (was 6) */
var WARES_MIN_SHOP=5;/* #558 (owner 2026-10-02: "at LEAST 5 items in the shop … not much of a shop at 2 or 3") */
var EXCHANGE_EVERY=8;/* #6 D2: turns between asks for an exchange between two residents the hero witnesses *//* #6 F2 (2026-09-12): in the village wares live on the SHOP sub-location, capped per shop with a loud eviction */
var MOOD_AUDIT_TURNS=12;    // v1.381: a party member's recorded MOOD older than this is due for a re-check (buildMoodAudit, api.js). Deliberately far shorter than REL_AUDIT_TURNS below: bonds shift on a ~100-turn scale, mood is scene-scale, and auditing a volatile field on a slow field's clock is what let "watchful, tense" sit pinned on Frizwick for an entire arc. ~12 turns ≈ one play session at the observed rate. An EMPTY mood is eligible immediately — no age wait — since a party member in every scene with no recorded mood is a gap now, not in 12 turns.
var MOOD_AUDIT_COOLDOWN=12; // v1.381: at most one mood audit per this many turns. Frequency is the real lever on churn — every audit invites re-emission, and re-emission is where vocabulary leaks enter, so a fast audit would keep rolling the corruption dice on characters that were fine.
var REL_AUDIT_TURNS=40;          // #61: at most one relationship audit per this many turns (buildRelationshipAudit, api.js) — bonds shift on a ~100-turn scale in the wild (t455/t472 Runelords), so 40 re-grounds without nagging; a party join/leave pulls the audit forward via worldState.relAuditDue
var CONSUMABLE_RE=/\b(potion|elixir|draught|tonic|salve|poultice|scroll|charge|bomb|grenade|flask|vial|phial|dose|ration|torch|dust|powder|oil)s?\b/i; // #60: item base-names that read as per-use consumables even without an " xN" stack (a counted stack qualifies regardless). Deliberately EXCLUDES arrow/bolt — ammo is caught by the xN path when stacked, and per-shot nagging of unstacked ammo would be noise
var ARC_WALL_WARN_LEAD=15;  // #231 (the closed-eye sprawl, owner ruling 2026-08-24 — HARD WALL): turns before an arc's ARC_TURN_BUDGET expires that buildArcWallNudge starts naming the emergent threads that will be closed with it. Runway, not a reprieve: the wall falls either way, but the GM gets told in time to land them in fiction. Doubles as the note's re-fire cooldown.
var SUMMARY_DEFER_TURNS=10;  // #263 (JP0-13): how long a deferred summary failure may skip extraction attempts while its owning tag-lane conflict stays live. The cap guarantees the 3-strike terminal ladder can never be disabled — past it, attempts (and strikes) resume even under an unresolved dispute.
var REVIEW_CALL_TAGS=["QUEST","QUEST_STEP","ITEM_DEF","XP","GOLD","ITEM_GAINED"];  // #264 (owner ruling 2026-08-28): the ONLY tags a review-call response (Suggest-completion, Define-item) may mutate through — quest/item/reward class; everything else strips loudly in applyMuts. syncCharSheet deliberately keeps the full vocabulary.
var SPLIT_AUDIT_TURNS=10;   // #133 (t1431/B21 stale-split finding): a charSheet.splitLoc older than this (or LEGACY-unstamped — infinitely old, the #46 precedent) gets the buildSplitAudit neutral-fork note (rejoin or re-affirm); doubles as the per-member re-fire cooldown. Only [PARTY_SPLIT:] tags resolve it — the record never commands the story
var PRESENCE_AUDIT_TURNS=12; // #137 (t1467 phantom-presence finding): every N turns the PRESENCE CHECK note asks the GM to confirm each WITH-party member is physically in the scene or emit [PARTY_SPLIT:] — the inverse of buildSplitAudit (which can only police records that EXIST). Deterministic: catches the Morwen class the stay-behind verb-watcher cannot
// #227 the deep-time age ladder — the campaign's world-history rungs, oldest first, and the
// answer to the antiquity ratchet (the GM signalling that a new scene matters by making it
// OLDER than the last, forever). Age is the one dial in the fiction with no stop on it, so the
// ladder turns it into a CLOSED ENUM: a thing IS of a rung, it never gets to be "older".
// NAMED deepTime, NEVER "eras" — memory.eras (#148) is the compiled PLAYED story, a different
// concept entirely, and the collision would be permanent.
// These caps are load-bearing twice over: a 20-rung ladder is not a ladder, and this text is
// CACHED prompt (stable half) fed from a semi-trusted campaign file, so its size must be bounded.
var DEEP_TIME_RUNGS_CAP=6;
var DEEP_TIME_NAME_MAX=60;
var DEEP_TIME_WHEN_MAX=90;
var DEEP_TIME_NOTE_MAX=160;
var TAG_LOG_CAP=40;
var NOTE_LOG_CAP=40;
var NOTE_DELIVERY_CAP=3;
var NOTE_CHAR_BUDGET=2500;
var ABILITY_ASK_COOLDOWN=3;      // #648: one LASTING ABILITY ask per character+ability per this many turns — a re-use after it asks again
var LASTING_ABILITY_NOTE_CAP=3;  // #648: at most this many ability lines ride one note
var LASTING_ABILITY_TOKEN_MIN=8; // #648: a lone word of an ability's name triggers the ask only at this length (or hyphenated) — "shield", "spirit", "walking" never do
// #300 (owner rulings 2026-09-02): CONSEQUENCE. 0 HP is DOWNED, not dead — the engine takes the wheel
// (struggle or yield), the GM resolves by capture, rescue or a companion's intervention within
// DOWNED_MAX_TURNS committed turns, or the engine rules a true death. A true death RESPAWNS AT THE LAST
// CAMP — ONE checkpoint (the Rest button, [REST:long], an act close, the campaign start): snapshot on the
// server + IndexedDB (never localStorage); the turn counter never rewinds; the dead branch stays in the
// transcript marked db and RAG never serves it. RESPAWNS_PER_CAMPAIGN deaths are survivable; the next
// ends the campaign (#301 writes its denouement).
var SPELL_CANON_WINDOW=30;  // #311 ②: canonical spell rules inject only for spells cast (tag-log labels) or named (clean transcript) within this many turns; a campaign younger than the window injects all (measured on t2097: player+companion canon 8.6k → 1.8k chars)
// #315 (review C5): every untrusted string that reaches the GM prompt is capped at import. The fence RULE
// lives in DEFAULT_RULES; these sizes are shared by authoring, runtime imports and the prompt rule block.
// Backstory is a separate character-import bound, outside the Blueprint Designer field registry.
var IMPORT_CAPS={premise:62500,backstory:2500,field:20000,rule:30000,environment:2000,heldFact:600};/* #829: a held fact rides every turn of the prompt */
// #317 (review B11, owner taste: whispers over ledgers): reputation as RUMOUR. At a sized settlement the
// engine asks, every WHISPERS_EVERY turns, for one line of what is said about the party — authored by the
// GM from the recent decisions and finished quests — filed by [WHISPER:] on a ring and served back as
// hearsay, never as truth.
var WHISPERS_EVERY=30;/* #450 (owner 2026-09-24): half as often — 15 read as a running commentary */
// #386 (owner 2026-09-08): a companion may act on a compulsion-shaped flaw UNBIDDEN — pocketing what glitters,
// freezing before authority — resolved in the open with a filed roll and a consequence on their own sheet. This
// many turns after one such act the prompt says "not again this soon"; the record is worldState.companionInitiatives.
var COMPANION_INITIATIVE_EVERY=12;
var WHISPERS_CAP=12;
// #375 (owner ruling 2026-09-08): money at stake — every MONEY_EVERY turns at a sized settlement with coin to lose, the
// engine lets the fiction put gold at risk (a bribe, a fine, a shakedown, a ruined item), settled through [GOLD:-N];
// never a tax, upkeep or ledger. Whispers-order cooldown; latch worldState.moneyAsk={node,turn}.
var MONEY_EVERY=24;
// #373 (owner ruling 2026-09-07): in a coda, a companion's want may be OFFERED as a quest — only when a defining moment
// or story beat within this many turns names the companion or the want's subject. Never from left field.
var AGENDA_OFFER_ANCHOR_TURNS=40;
// #393: inside a sub-location, this many consecutive narrations that read as LEAVING it (an exit cue or a sibling
// sub-location named) arm the one-shot SUB-LOCATION LEFT nudge. Two, not one — a step onto the balcony is still the suite.
var SUBLEAVE_TURNS=2;
// #319 plot armor (owner ruling 2026-09-03): a load-bearing NPC gets this many refused deaths (staged
// escapes) before the armor is spent and the author's fallback carries the story.
var PLOT_ARMOR_ESCAPES=2;
// #330 companions with agendas (owner sketch 2026-09-04): an active want pushes once per AGENDA_PUSH_DAYS on the
// clock (outside combat); a defining moment births a new, SILENT want for a present companion with
// probability AGENDA_BIRTH_CHANCE (one per moment). _agendaRoll is the injectable die for tests.
var AGENDA_PUSH_DAYS=3,AGENDA_BIRTH_CHANCE=0.25;
var _agendaRoll=function(){return Math.random();};
// #325: after "play on", the offered ending stays off the fourth button this many turns before it is offered again.
var ENDING_REOFFER_TURNS=15;
// #328 (owner ruling 2026-09-03): the suggestion buttons ride the GM's own turn as a [SUGGEST:] tag
// instead of a second full-prompt call ($2.40 of the $5.42 Iron Meridian run). Was ONE switch, ON by
// default: off = the doc line leaves the prompt and generateActions runs the v1.288 un-starved call
// exactly as before (the rollback). The switch is RETIRED (owner 2026-10-30, "we've proven that
// works"): no checkbox, loadSuggestInband (ui-modals.js) forces ON and clears a stored "0". The flag
// stays for the engine's OFF path — the floor when a turn arrives without [SUGGEST:] — and the tests.
var SUGGEST_INBAND_K="tnd_suggest_inband_v1";/* retired key: read once at load to clear it, never written */
var suggestInband=true;
// #329 (owner design 2026-09-03): the player rolls their own d20. OFF by default. On: the GM emits
// [CHECK:label|mod|DC n] and stops; the chip reads "d20 · click to roll"; the click rolls client-side
// and a silent continuation carries the result. Off: today's [DICE:] contract, byte-for-byte.
var PLAYER_DICE_K="tnd_player_dice_v1";
// #371 (owner 2026-09-07: try it, make it easy to roll back): the stake clause — say what failure would cost before a roll,
// and do not roll when nothing is at risk. File ▸ Settings checkbox; OFF restores the byte-identical MECHANICS line.
var DICE_STAKE_K="tnd_dice_stake_v1";var diceStakeClause=true;
var playerRollsDice=false;
var COMBAT_SLAIN_CAP=12;    // #299: the combat-slain ring — every foe slain at a combat close (rostered or not), so a chapter summary citing a rolled foe's death validates as combat canon instead of opening a W2 conflict
var MONTAGE_AFTER_TURNS=6;  // #308: this many committed turns at one place with no fight and no move → the fourth button offers a MONTAGE (one paragraph, hours advance, land at the next decision)
var PREVIOUSLY_AFTER_MS=2*60*60*1000; // #308: Car Mode speaks a "previously on" recap when the last turn is older than this
var WILDCARD_EVERY=7;      // #305: every Nth turn the fourth button is the wildcard ("Do something reckless") and the GM is told to reward it
var DOWNED_MAX_TURNS=3;
var RESPAWNS_PER_CAMPAIGN=3;
var CHECKPOINT_VER=1;
/* #599 (a) — the shapes this build reads and writes: the world save (`worldState.ver`, written by startGame and the .char
   envelope) and a portable character sheet (`sheetVer`, stamped by portableSheet). A door that meets a FINITE number above
   either refuses before any write (helpers.js worldVersionIssue / sheetVersionIssue). Release (c) of the inventory-rows plan
   raised both to 11 (v1.1202): a v11 sheet carries ROWS {name, qty, equipped} and no worn list; the load heals a v10 save
   into v11 (state.js inventoryAdmitWorld) and a v10 build refuses a v11 save before any write (DOC/DESIGN_599_inventory_rows.md
   §5.4, §12). #806 raised the world to 15 (v1.1526) with the switch below: a campaign may now carry a module's map, and a
   build that does not know one must refuse it (it would draw the story-led map over the module's). The sheet did not move. */
var SAVE_VER=15,SHEET_VER=11;
/* #806, the game side (DOC/DESIGN_806_module_maps_in_play.md): does a NEW campaign take the map its blueprint carries?
   ON since v1.1526 (step 5: the leak test over everything, one independent review and its fixes; owner 2026-11-30:
   "finish out the steps"). It switches admission only: a campaign that has a module's map keeps it, a campaign begun
   without one never gains one, and a blueprint with no approved map plays story-led. Turning it off stops new
   campaigns from taking a map and changes nothing else. */
var MODULE_MAP_IN_PLAY=true;
// #301 (owner design 2026-09-02): DEATH AS A CHARACTER. On a true death Death arrives, states the terms in
// voice, and walks the player back to the last camp or onward. ONE question per death — the first
// player turn in the scene IS the question, whatever it says; Death answers from what the world already
// contains (never an unrevealed turning point, never an NPC's secret before its reveal, fate gets the
// gentle no), and the answer is MANDATORY CANON carried back through the dead branch. Onward ends the
// campaign; the fourth death ends it without a walk — the GM writes the DENOUEMENT.
var DEATH_VOICE="Death is present as a character: courteous, unhurried, exact. Speaks little and plainly; never lies, never mocks, never bargains; has all the time there is. Not the prose voice's narrator — a second presence the narration makes room for.";    // #309: the engine-notes ring beside tagLog — {t, n:[builder names], c:chars} per DELIVERED gameplay turn, so an audit can say which notes the engine fired and when
var HEALTH_LOG_CAP=40; // #17 drift-health ring (worldState.healthLog): ONE observational {t,in,cr,rag,prov[,rt][,gw]} per gameplay-turn call, written only by recordUsage, read only by healthIndicators (helpers.js) — never by any prompt or parser path
var RETCON_PIN_SHELF=15;    // #147 (drift pass order 4): turns a CORRECTION IN FORCE pin survives un-filed before it archives LOUDLY — bounded so a stuck pin can never become permanent prompt noise (the one-shot-shelf discipline); a completed summarize extraction archives it earlier
var DEITY_DRIFT_COOLDOWN=25;
var HP_ZERO_NOTE_TURNS=3;    /* #196: turns the player must sit at exactly 0 HP before the observer fires (combat excluded from firing, not from counting) */
var HP_ZERO_NOTE_COOLDOWN=5; /* #196: turns between re-fires while the zero persists — one note per ask, pressure without spam (the PROVISIONAL_NUDGE_COOLDOWN rhythm) */
var NODE_MENTION_CAP=8;      /* #194 L6: names a node's rumor mill retains — LRU at write time (a re-mention moves to newest); bounded per the standing monotonic-resources rule */
var NODE_MENTION_WINDOW=120; /* #194 L6: turns a heard name stays CURRENT rumor at render time — older mentions keep their record but stop injecting */
var PRESENCE_FRESH_TURNS=12; /* #194 L6: last-placed age band — within this many turns projects as "recently" */
var PRESENCE_AGED_TURNS=60;  /* #194 L6: within this = "a while back"; beyond = "long ago" */
var PRINCIPAL_STAGE_TURNS=25;    /* #199: campaign turns before never-staged authored principals draw the off-stage note (the GPT-ladder finding: 100 combined turns, Valerius never named, the seeded bench replaced by inventions) */
var PRINCIPAL_NUDGE_COOLDOWN=30; /* #199: turns between re-asks (the RECURRING_NAME cadence) */
var PRINCIPAL_NUDGE_MAX=2;       /* #199: asks per principal, then the silence stands as a ruling — never ask again (the P7 pattern) */
var RECONCILE_SKIP_MIN=360; var RECONCILE_GRACE_MIN=90; // #270 (f64): a [TIME:] naming a phase that ended within this many minutes is narrative slop — kept as color, no roll, no cross-dawn demand (whose first taught fix is a full night's sleep). The pinned #142 skip case sits 130m past band close, outside the grace.
// #142: a clock reconcile that crosses DAWN and exceeds this is presumed a mislabel (skip-and-demand), never a timeskip — one word cost 19h at t1524 // #140③: at most one deity-drift nudge per character per this many turns — a god's displeasure is an arc, not a nag          // #137 provenance ring: recent per-response tag names + mutation labels kept ON THE SAVE (worldState.tagLog) so the next field forensics can decide emitted-then-purged vs never-emitted — the fork the t1467 investigation could not close
var LOC_DESC_NUDGE_COOLDOWN=10; // #134 (t1431 multiplying-beds): while the party's current node has NO [LOCATION_DESC:] on file, buildLocationDescNudge re-demands one this often — re-fire, not one-shot (the #29 rot lesson); a filed description ends it permanently
var PROVISIONAL_CAP=4;          // #156 Phase A: max OUTSTANDING provisional npc records (the create-distinct collision outcome). Beyond it a suspect write degrades LOUDLY to today's direct-write behavior — the guard may never be worse than the status quo it replaces (runaway-model bound, the pendingItemDefs precedent)
var PROVISIONAL_NUDGE_COOLDOWN=5; // #156 Phase A: buildProvisionalNudge re-fires per unresolved provisional this often — re-fire, not one-shot (an unresolved provisional is live fragmentation; the #29/#134 rot lesson), latch on worldState.provisionalNudged
var NPC_INTRO_REL_RE=/(unknown|stranger|unfamiliar|just met|newly met|not yet met|new arrival)/i; // #156 Phase A: an [NPC:] relation slot that reads as an INTRODUCTION — into a history-rich record, that is the Savah collision signature (t1530: "unknown, not yet met" written into the armorer's file). Tested against the RAW rel operand only
var PHASE_MISMATCH_MIN=240;
var PHASE_CHECK_GRACE_MIN=60;   // #387: a [TIME_CHECK:] outside its own band by more than this arms the reconcile nudge (the 240 above is the fuzzy PROSE recogniser's tolerance)  // #158: minutes of BAND distance between a narrated phase assertion and the clock before the GM-decides reconcile nudge arms (clockPhaseDetect, clock.js). 4h swallows honest estimation slop and adjacent-phase wording; the t1605 class (dusk narrated at 11:10 am = 7h+) clears it with room
var LOC_STATE_CAP=3;        // #105 (B17): max durable state-change notes per map node — the record COMPRESSES (newest state is the truest state); overflow evicts the oldest loudly. Small on purpose: every note rides the volatile prompt every turn via the geo block or the changed-locations roll-up
var GB_TURN_CAP=8;          // #173: max EXACT visit turns kept per character per node in the location guestbook (the cap is per CHARACTER — pinned amendment ①); older turns fold into the {first,last,count} aggregate, never the void
var GB_PROJ_MAX=14;         // #173: max visitor entries the GEO attendance line renders for one node (most-recent first); overflow renders a visible "+N more" note, never silent truncation
var CHANGED_LOC_MAX=10;     // #105: max locations shown in the always-present CHANGED LOCATIONS roll-up (most-recent-first); overflow renders a visible "+N more" line, never silent truncation
var CONSUMABLE_NUDGE_COOLDOWN=6; // #60: after a consumable check fires for an item, don't re-queue that same item for this many turns — one ignored nudge means the GM decided it wasn't spent; re-nagging every mention would railroad a false decrement (the C2 lesson in reverse)
// 1600 retains 2-3 exchanges at observed mature-campaign prose sizes (t198: GM turns 1,300-3,100
// chars ≈ 330-780 tok/exchange); 900 kept only 1, under the 2-3 the #28 spec calls for.
// ── LLM provider adapters ─────────────────────────────────────────────────────
// Each provider is a self-contained object: callGM() picks the active one and
// calls headers/buildBody/parseResponse. NO if(provider===...) branches anywhere
// else. This same shape becomes the server-side routing table under subscription.
// Shared tag-discipline reinforcement for every non-Claude provider. Claude honors the
// tag contract from the base prompt; other models treat the tags as optional and narrate
// changes without emitting them, silently desyncing the sheet. callGM() appends this for
// gameplay turns only (not summarize). Per-provider tuning the abstraction exists for.
var TAG_REINFORCE="\n\n=== MANDATORY TAG DISCIPLINE — the engine reads these brackets, NOT your prose ===\nEvery mechanical change you narrate MUST include its state tag in the SAME response, or the engine will not apply it and the player's sheet silently desyncs. If the prose says it happened, the tag MUST be present.\n- Money changes hands -> [GOLD:-5] or [GOLD:+10] (signed integer only)\n- Damage or healing -> [HP:-8] or [HP:+5]\n- Item bought / found / given / taken / lost -> [ITEM_GAINED:name] or [ITEM_LOST:name]\n- A named NPC appears or is interacted with -> [NPC:name|status|relation]\n- Travel to a new place -> [LOCATION:name]\n- XP earned -> [XP:25]\n- Quest offered / accepted / advanced / finished -> [QUEST:title|offered|desc] / [QUEST:title|active] / [QUEST_STEP:title|objective|true] / [QUEST:title|completed]\n- An NPC joins / leaves the party -> [PARTY_MEMBER:name|true] / [PARTY_MEMBER:name|false]\n- Campaign arc completed -> [ARC_COMPLETE:arc title]; act's turning point reached -> [ACT_COMPLETE:act title]\n- A character speaks -> [SAY:Name] before the quoted line; when the engine asks who is physically present -> answer with one [SCENE_CAST:Name, Name] line ([SCENE_CAST:none] if the party is alone)\n- Do NOT end your response with suggested actions, a 'You could...' line, or an [ACTIONS:] tag — action suggestions are generated separately by the engine.\nExample: paying 5 gold for a room MUST contain [GOLD:-5]. Never narrate spending or earning gold without the matching [GOLD:] tag. Tags are invisible to the player; emit them inline, never announce them.\n";
// UA28: weak-model (Haiku) nudges. Haiku HONORS the tag contract (0 turn errors across the
// 150-turn AUDIT_HAIKU window) — its failure is UNDER-EMISSION of exactly two tag families:
// HP recovery (H1 — the sheet sat at 0 HP for 31% of turns after healing was narrated) and
// location changes (H3). So this block targets those two and nothing else: it is deliberately
// NOT the full TAG_REINFORCE (that block cures narrate-without-tagging, which Haiku doesn't
// have, and attention is the scarce resource on the free tier). Appended to the STABLE half
// by callGM — constant per model id, so cache-safe; resolveReinforce (api.js) returns "" for
// Sonnet/Opus, keeping their prompt BYTE-IDENTICAL to today (zero cache invalidation).
/* audit 2026-09-18 B8: ANTHROPIC_HAIKU_REINFORCE deleted — no provider lists a Haiku id, the picker builds from models[] only, and the block was appended to the CACHED stable half for a model nothing could select. MODEL_PRICING keeps its Haiku row for legacy stored overrides. */
// Shared usage extractor for OpenAI-compatible providers (openai/grok/ollama).
// UA13 (v1.280): normalized to ANTHROPIC unit semantics — `in` is UNCACHED input only.
// OpenAI's raw prompt_tokens INCLUDES cached tokens, so we subtract cached_tokens here;
// cross-provider totals in worldState.usage are now the same unit (in + cacheRead = full prompt).
var OPENAI_USAGE=function(data){var u=data.usage;if(!u)return null;var _cached=(u.prompt_tokens_details&&u.prompt_tokens_details.cached_tokens)||0;return {in:Math.max(0,(u.prompt_tokens||0)-_cached),out:u.completion_tokens||0,cacheRead:_cached,cacheWrite:0};};
// #132: length-cap detection, shared by the OpenAI-shaped adapters. Returns the finish reason
// string ONLY when the response was cut at the output-token cap, else null — callGM warns loudly
// on truthy (a cut response may have lost a state tag mid-emission; the B21 [SCH case).
var OPENAI_FINISH=function(data){var c=data.choices&&data.choices[0];return (c&&c.finish_reason==="length")?"length":null;};
/* B43 (the Frizwick skeleton, 2026-10-12): HOW the provider's answer ended, classified. {reason, cap, cut}: cap = the output-token
   ceiling (parseFinish, #132); cut = any finish that is not the provider's normal stop — the cap, or a RECITATION / SAFETY /
   OTHER stop that hands back a PARTIAL candidate parseResponse would accept as success. An absent or unknown reason is not a
   cut. Each provider names its readers (finishRaw, finishNormal); callGM hands the result back on opts.finish. Pure. */
function finishInfo(prov,data){var reason=null,cap=false;try{reason=(prov&&prov.finishRaw)?prov.finishRaw(data):null;}catch(e){reason=null;}try{cap=!!(prov&&prov.parseFinish&&prov.parseFinish(data));}catch(e2){cap=false;}var normal=(prov&&prov.finishNormal)||[];return {reason:reason,cap:cap,cut:cap||!!(reason&&normal.indexOf(reason)<0)};}
// $/MTok — used by usageCost() (api.js) for the Dev Mode running-cost estimate (TODO #21).
// Anthropic rates verified 2026-07-02; cache write = 1.25x input (5min TTL), cache read = 0.1x input.
// Keyed by model-ID prefix so dated IDs (claude-haiku-4-5-20251001) still match.
var MODEL_PRICING={
  "claude-opus-4-8":  {in:5.00, out:25.00, cacheWrite:6.25, cacheRead:0.50},
  // Sonnet 5's launch pricing ($2/$10) is PERMANENT (owner-confirmed 2026-08-15; the planned
  // Sep 1 rise to $3/$15 was cancelled) — which is why it became the default GM model. Its
  // tokenizer bills ~30% more tokens for the same text, so real per-TURN cost ≈ 0.87× of 4.6,
  // not the full 33% the rate card suggests (see TODO #30 row).
  // #898: Sonnet 5.6 (rates read 2026-12-21, platform.claude.com/docs/en/models/sonnet-5-6/overview). usageCost takes the
  // FIRST key a model id begins with, so this row must stay ABOVE "claude-sonnet-5" (engine-tested).
  "claude-sonnet-5-6":{in:2.00, out:10.00, cacheWrite:2.50, cacheRead:0.10},
  "claude-sonnet-5":  {in:2.00, out:10.00, cacheWrite:2.50, cacheRead:0.20},
  "claude-sonnet-4-6":{in:3.00, out:15.00, cacheWrite:3.75, cacheRead:0.30},
  "claude-haiku-4-5": {in:1.00, out:5.00,  cacheWrite:1.25, cacheRead:0.10},
  // Gemini rates verified 2026-08-18 (ai.google.dev/gemini-api/docs/pricing): $0.75/$3.75
  // holds through Dec 31 2026, then DOUBLES to $1.50/$7.50 on Jan 1 2027 — revisit then.
  // Both flash models are identically priced (which is why the #29b fallback rung is
  // cost-neutral). ⚠ cacheRead is the FULL input rate (#872): every adapter reports `in` as the
  // UNCACHED input (in + cacheRead = the whole prompt), so a cache read priced at 0 would be free.
  // The real cached rate is lower; the full rate is a documented UPPER bound, never an undercount
  // (the #30 failure class), and it is what these rows billed before, when Gemini's `in` still
  // held the cached tokens. `out` already includes thinking tokens (parseUsage folds
  // thoughtsTokenCount into out, matching Google's billing).
  "gemini-3.8-flash": {in:0.75, out:3.75, cacheWrite:0, cacheRead:0.75}, // 2026-10-09: 3.7-flash deprecated by Google (auto-redirects to 3.8); rates assumed EQUAL to 3.7 until the first invoice says otherwise
  "gemini-3.7-flash": {in:0.75, out:3.75, cacheWrite:0, cacheRead:0.75}, // kept: the usage history prices old records by their model string
  "gemini-3.6-flash": {in:0.75, out:3.75, cacheWrite:0, cacheRead:0.75},
  // OpenAI rates verified 2026-08-18 (post the July 30 2026 adjustment: sol standard $5/$30;
  // luna cut 80% to $0.20/$1.20). Same caveat as the Gemini entries: cacheRead is the full input
  // rate, a documented UPPER bound. #872: these rows read cacheRead:0 from the day the table was
  // written for an inclusive `in`; OPENAI_USAGE has subtracted the cached tokens since UA13
  // (v1.280), so a cached GPT prompt was priced at $0 — the #30 undercount the note promised against.
  "gpt-5.6-sol":  {in:5.00, out:30.00, cacheWrite:0, cacheRead:5.00},
  "gpt-5.6-luna": {in:0.20, out:1.20,  cacheWrite:0, cacheRead:0.20}
};
// buildSysPrompt returns {stable, volatile} for gameplay turns (TODO #11 prompt caching);
// sysOverride callers pass a plain string. Non-Anthropic adapters flatten via sysJoin;
// the Anthropic adapter keeps the halves separate to place a cache_control breakpoint.
function sysJoin(sys){return typeof sys==="string"?sys:sys.stable+sys.volatile+(sys.extra||"");}/* #304 C: a third, uncached `extra` block (the suggestion mode block) flattens last for non-Anthropic providers */
// #898: HOW EACH CLAUDE FAMILY IS TOLD TO THINK — one row per family, the FIRST row whose `re` matches the model id wins, so a
// narrower id sits above the family it begins with. `off`: the request turns thinking off (the 2026-08-16 opus-5 lesson: a
// Claude 5 model thinks when the field is omitted, bills the thought as output and spends it from max_tokens). `effort`: a
// model that ALWAYS thinks (Sonnet 5.6 and Opus 5.6 answer thinking:"disabled" with HTTP 400, probed live 2026-12-21) gets no
// thinking field, output_config.effort at its lowest, and CLAUDE_THINK_ROOM more tokens, because the thought is spent from
// max_tokens and a reply can otherwise stop before any text. A model no row matches is sent as before. buildBody and the
// vision builder both go through claudeThinkingApply; a new family is a row.
var CLAUDE_THINK_ROOM=2048;
var CLAUDE_THINKING=[
  {re:/^claude-(sonnet|opus)-5-6/,effort:"low",room:CLAUDE_THINK_ROOM},
  {re:/^claude-(sonnet|opus)-5/,off:true}
];
function claudeThinkingApply(body,model){
  var i,r;
  for(i=0;i<CLAUDE_THINKING.length;i++){
    r=CLAUDE_THINKING[i];
    if(!r.re.test(String(model)))continue;
    if(r.off)body.thinking={type:"disabled"};
    else{body.output_config={effort:r.effort};body.max_tokens=(body.max_tokens||0)+r.room;}
    break;
  }
  return body;
}
var PROVIDERS={
  anthropic:{
    id:"anthropic", label:"Claude (Anthropic)", keyHint:"sk-ant-...",
    endpoint:"https://api.anthropic.com/v1/messages",
    defaultModel:MDL,
    upgradeModel:"claude-sonnet-5-6", // escalation target must never sit below (or cost more than) the default — moved with MDL (2026-08-15, then #898)
    models:["claude-sonnet-5-6"], // #898 (owner 2026-12-21): Sonnet 5.6 replaces Sonnet 5; a device that stored "claude-sonnet-5" keeps working (the server still lists it) until the player picks again. Before: the >=Sonnet-5 menu (owner rulings 2026-08-16). claude-opus-5 was benchmarked (money turn: stellar — deepest structure of the #22 study) and then UNLISTED the same day on economics: ~$8-9/50 turns ≈ 3x sonnet-5 at unverified opus-4-8 rates ("doesn't make economic sense at the moment"). Restoring it is this one line; the Claude-5 thinking guard below already covers it.
    headers:function(key){return {"Content-Type":"application/json","x-api-key":key,"anthropic-version":"2023-06-01","anthropic-dangerous-direct-browser-access":"true"};},
    // {stable, volatile} → two system blocks with a cache_control breakpoint after the stable
    // one: the stable prefix re-reads at 0.1x input price on every turn (writes at 1.25x, 5min
    // TTL — warm during active play). Plain-string sys (summarize/actions/skeleton overrides)
    // stays a single uncached block. Min cacheable prefix on Sonnet 4.6 is 2048 tokens — the
    // stable block clears it (enforced by an engine test); verify live via usage.cache_read_input_tokens.
    buildBody:function(msgs,sys,maxTok,model){
      var body={model:model,max_tokens:maxTok,messages:msgs};
      // Claude 5 models run ADAPTIVE THINKING when `thinking` is omitted (4.6 ran thinking-off) —
      // unguarded, every GM turn bills thinking as output tokens AND eats into maxTok=1000; on
      // opus-5 the FIRST content block is then a thinking block and parseResponse saw "Empty
      // response" (found live 2026-08-16, the opus-5 money turn). Explicit disabled preserves the
      // 4.6-equivalent turn shape; opus-5 accepting {type:"disabled"} was probe-verified live.
      claudeThinkingApply(body,model);/* #898: the table above decides — off for Claude 5, effort low and more room for 5.6 */
      if(typeof sys==="string")body.system=sys;
      else{
        /* #304 C (owner ruling 2026-09-02): the VOLATILE block carries a second breakpoint. The turn
           WRITES it (1.25×); the suggestion call seconds later sends the captured turn volatile
           byte-for-byte and READS it at 0.1× instead of paying full price — the pair costs ≈1.35× the
           volatile instead of 2×. Anthropic allows up to four breakpoints; the mode block rides as a
           third, uncached `extra` block so the prefix match ends exactly at the volatile boundary. */
        /* #481 C10 (audit 2026-09-29, Fable-approved; amends #304 C): the volatile breakpoint pays only when the separate
           suggestion call reads it — with in-band buttons ON (#328, the default) that call runs about once in 40 turns, so
           every turn paid the 1.25× write for a reader that rarely came. The breakpoint rides the SETTING: present when OFF,
           absent when ON. The stable breakpoint and buildSuggestionSys are unchanged. */
        var _volC=(typeof suggestInband==="undefined"||!suggestInband);
        body.system=[{type:"text",text:sys.stable,cache_control:{type:"ephemeral"}},_volC?{type:"text",text:sys.volatile,cache_control:{type:"ephemeral"}}:{type:"text",text:sys.volatile}];
        if(sys.extra)body.system.push({type:"text",text:sys.extra});
      }
      return body;
    },
    // #621: the ONE multimodal request shape for this vendor — a system prompt, one user text and one
    // base64 image (describePortraitImage). Lives beside buildBody so the vendor's image grammar stays
    // with its adapter; buildBody itself is byte-untouched (sweep-pinned). An adapter without a
    // `vision` builder is simply not a portrait route (PORTRAIT_VISION_ORDER, api.js).
    vision:function(sys,text,mime,b64,maxTok,model){
      var body={model:model,max_tokens:maxTok,system:sys,messages:[{role:"user",content:[{type:"text",text:text},{type:"image",source:{type:"base64",media_type:mime,data:b64}}]}]};
      claudeThinkingApply(body,model);/* the same thinking rule as buildBody (#898) */
      return body;
    },
    parseResponse:function(data){var i;if(data.content)for(i=0;i<data.content.length;i++){if(data.content[i]&&data.content[i].type!=="thinking"&&typeof data.content[i].text==="string"&&data.content[i].text.trim())return data.content[i].text;}throw new Error("Empty response");}, // tolerant of thinking-bearing responses: first NON-EMPTY non-thinking text block wins (the opus-5 lesson; #198 adds the trim — ""/whitespace blocks fall through to the loud throw instead of committing an empty turn)
    parseFinish:function(data){return data.stop_reason==="max_tokens"?"max_tokens":null;},
    finishRaw:function(data){return (data&&data.stop_reason)||null;},finishNormal:["end_turn","stop_sequence","tool_use"],/* B43 */
    // Anthropic: input_tokens EXCLUDES cached tokens (a turn's real input = in + cacheRead).
    // Prompt caching is LIVE (#11, v1.151) — healthy play shows cacheRead >> in on turn calls.
    parseUsage:function(data){var u=data.usage;if(!u)return null;return {in:u.input_tokens||0,out:u.output_tokens||0,cacheRead:u.cache_read_input_tokens||0,cacheWrite:u.cache_creation_input_tokens||0};},
    // UA28: model-CONDITIONAL reinforce — the only function-shaped one (others are string
    // constants). Haiku gets the two-tag under-emission block; every other Claude gets ""
    // (byte-identical prompt — Sonnet needs no reinforcement, validated at v1.32 and re-money-
    // tested at v1.238). Pure function of the model id, so the stable half stays constant
    // within a campaign; a mid-campaign model switch is an expected one-time UA5 purity warn.
    reinforce:null/* audit B8: no model-conditional reinforce for anthropic since the Haiku block was retired */
  },
  openai:{
    id:"openai", label:"ChatGPT (OpenAI)", keyHint:"sk-...",
    endpoint:"https://api.openai.com/v1/chat/completions",
    defaultModel:"gpt-5.6-sol",
    upgradeModel:"gpt-5.6-sol",
    models:["gpt-5.6-sol","gpt-5.6-luna"], // pruned to the >=Sonnet-5 menu (owner ruling 2026-08-16): gpt-4o/4o-mini/4.1 removed — gpt-4o FAILED the sweep contract (15/50 zero-tag, frozen sheet); gpt-5.6-sol held it (round-2 arm 2). LUNA LISTED by owner ruling 2026-08-20 — amends the ≥Sonnet-5-only bar and the v1667 re-run report's seat-unchanged conclusion: the budget tier at $0.20/$1.20 (25x under sol), measured UP across the board under the current engine (SWEEP_luna_rerun_v1667.html: 44 distinct tags vs 37, a third more prose, 375 XP/L2, five quests archived, first LEGAL death envelope, deepest budget-tier skeleton progression). Known blemish, documented not hidden: the false-death habit on collective NPCs persists — contained by the W2 gate (quarantines, zero canon damage, but re-attempt toasts). Also remains sol's #29b storm rung; luna selected simply has no rung below it.
    // OpenAI carries the system prompt as the first message, uses Bearer auth,
    // and returns choices[0].message.content. max_tokens works for gpt-4o; gpt-5.x REJECTS it
    // with HTTP 400 and demands max_completion_tokens (found live 2026-08-15, the gpt-5.6-sol
    // bring-up) — model-conditional so the validated gpt-4o path stays byte-identical.
    // #198 reasoning_effort "low" on every gpt-5.x call (owner ruling 2026-08-20, live probe on
    // the real 33k-token t2004 prompt): gpt-5.x reasoning bills against max_completion_tokens —
    // at the implicit medium a combat turn spent 1034 tokens reasoning (variance 218–1034 on ONE
    // prompt; the field's empty t2002 narration is the high-side draw under the old 1500 cap),
    // and the 200-token suggestion call returned EMPTY with all 200 tokens reasoning, every call.
    // 'low' (probe: ~131 tokens) held every tag discipline and answered the [SCENE_CAST:] ask
    // medium ignored — the engine already does the bookkeeping thinking, and medium's most
    // ambitious product was a same-response-evidence death envelope the W2 gate refuses.
    // ⚠ 'minimal' is NOT legal here — gpt-5.6 rejects it with HTTP 400 (menu: none…max);
    // chat-completions acceptance of "low" probe-verified live 2026-08-20. The #29b luna rung
    // inherits the pin through this same conditional. Certification: owner-settled 2026-08-20 —
    // the v1662 GPT-ladder sweep stands for the family; a dedicated sol-at-low re-run is waived
    // (#17's zero-tag indicator is the field watch).
    headers:function(key){return {"Content-Type":"application/json","Authorization":"Bearer "+key};},
    buildBody:function(msgs,sys,maxTok,model){var b={model:model,messages:[{role:"system",content:sysJoin(sys)}].concat(msgs)};if(/^gpt-5/.test(model)){b.max_completion_tokens=maxTok;b.reasoning_effort="low";}else b.max_tokens=maxTok;return b;},
    tokScale:4, // #198: reasoning shares the completion budget, so the runaway-insurance cap needs headroom (turns 6000, actions 800, summarize 8000) — the gemini E89 pattern; gpt bills only what it uses
    // #29b OpenAI storm rung (owner ruling 2026-08-18, after the ladder sweep): a sol storm
    // re-attempts ONCE on luna — per-call, never sticky, loud, attributed (see the gemini entry's
    // rung comment; identical machinery). Unlike Gemini, the model rides IN THE BODY here, so the
    // rung's generic rebuild path re-serializes the payload with the fallback id (battery-pinned).
    // Sweep evidence for the seat: SWEEP_luna_arm_v1661 (engine-guarded canon — acceptable at the
    // rung bar, a fallback turn beats a dead one) + SWEEP_gpt_ladder_v1662 (the family scoreboard).
    // Since 2026-08-20 luna is ALSO a listing (see models[] above) — the rung survives unchanged
    // for sol players; a player who SELECTS luna has no rung below it (model===fallbackModel).
    fallbackModel:"gpt-5.6-luna",
    parseResponse:function(data){if(!data.choices||!data.choices[0]||!data.choices[0].message||typeof data.choices[0].message.content!=="string"||!data.choices[0].message.content.trim())throw new Error("Empty response");return data.choices[0].message.content;}, // #198: ""/whitespace THROWS — reasoning exhausting the budget returned content:"" and the turn committed EMPTY (field t2002); loud beats silent
    parseUsage:OPENAI_USAGE,
    parseFinish:OPENAI_FINISH,
    finishRaw:function(data){var c=data&&data.choices&&data.choices[0];return (c&&c.finish_reason)||null;},finishNormal:["stop","tool_calls","function_call"],/* B43 */
    reinforce:TAG_REINFORCE
  },
  gemini:{
    gatewayCapability:"geminiStableCacheV1",
    gatewayHeaders:function(sys,kind){return kind==="turn"&&sys&&typeof sys==="object"&&typeof sys.stable==="string"&&sys.stable.length&&typeof sys.volatile==="string"?{"X-TND-Cache":"v1:"+sys.stable.length}:{};},
    // Google's schema differs: system in systemInstruction, messages in contents[]
    // (role "model" not "assistant"), reply at candidates[0].content.parts[0].text,
    // and the MODEL NAME is in the URL — so endpoint is a function(model).
    id:"gemini", label:"Gemini (Google)", keyHint:"AIza...",
    endpoint:function(model){return "https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent";},
    defaultModel:"gemini-3.8-flash", // 2026-10-09 (owner): Google deprecated gemini-3.7-flash — it auto-redirects to 3.8-flash, so the endpoints name 3.8 outright. Pruned to the >=Sonnet-5 menu (owner ruling 2026-08-16): 3.7-flash held the sweep contract (round-2 arm 1, index ~56); 3.5-flash FAILED story coherence and the 2.5 line sits below the tier floor
    upgradeModel:"gemini-3.8-flash",
    models:["gemini-3.8-flash"],
    // #29b in-family overload rung (owner ruling 2026-08-18, the 503 storms): when the primary
    // exhausts its transient retries, the SAME call re-attempts ONCE on this model. PER-CALL
    // only, never sticky — the next call starts back on the chosen model, because voice
    // continuity outranks recovery speed (owner ruling 2026-08-17). Deliberately NOT in models[]:
    // the picker menu stays sweep-validated (>=Sonnet-5 ruling 2026-08-16); this is emergency
    // degrade, one LOUD visible turn at a time (toast + the #45 m: transcript stamp), not a
    // listing. Sweep-CERTIFIED 2026-08-18 (audits/SWEEP_fallback_rung_v1660.html): both contract
    // halves hold over the 50-turn standard campaign — degradations are texture (leaner prose,
    // thinner quest bookkeeping, grammar slips), never canon damage; identical per-token price.
    fallbackModel:"gemini-3.6-flash",
    headers:function(key){return {"Content-Type":"application/json","x-goog-api-key":key};},
    // thinkingLevel "low" on EVERY call kind (owner ruling 2026-08-16, #22): 3.7-flash thinks
    // MANDATORILY and bills it as output. The 50-turn low arm (corpus v1644, standard Korrag
    // campaign) held BOTH contract halves — 0/50 zero-tag turns, dead-actor scan clean, all 4
    // death tags same-turn as the prose kill (the thinking-ON sibling had the premature-tag
    // blemish, not this one) — while a paired A/B on one identical 17,305-token gameplay prompt
    // measured 0 thought tokens vs a median 275/call, ~35% less billable output, ~2x faster,
    // and MORE narration (thinking-on spends its budget deliberating instead of writing).
    // ⚠ "minimal" is NOT a legal tightening — this model rejects it with HTTP 400.
    // #780 (owner 2026-11-24, "I want to see what the difference in play is"): the level is a CHOICE in
    // the Language Model chooser, low by default — so nothing changes until the owner picks another.
    // thinkingLevels is what 3.8-flash accepts (Google's thinking page, read 2026-11-24: low, medium,
    // high; its own default is medium; minimal refused; 3.6-flash, the fallback rung, accepts all
    // three too). thinkingKinds names the call kinds that TAKE the choice: the story turn alone. Every
    // other kind keeps defaultThinking — the small no-history asks run on caps of a few hundred
    // tokens that thinking shares (the #198 starvation class), and they are not the narration being
    // compared. A caller that states no kind (the Blueprint Designer) gets the default.
    thinkingLevels:["low","medium","high"],defaultThinking:"low",thinkingKinds:["turn"],
    // #784: thought tokens are spent from maxOutputTokens. The cap (tokScale) was sized for low; at high a turn
    // spent its 6,000 on thinking and was cut after its tags, before any story text. A higher level multiplies
    // the cap of the calls that take it: 12,000 at medium, 24,000 at high (the model's limit is 65,536).
    thinkingTokScale:{medium:2,high:4},
    buildBody:function(msgs,sys,maxTok,model,kind){var contents=[],i;for(i=0;i<msgs.length;i++){contents.push({role:msgs[i].role==="assistant"?"model":"user",parts:[{text:msgs[i].content}]});}var gc={thinkingConfig:{thinkingLevel:thinkingLevelFor(PROVIDERS.gemini,kind)}};if(maxTok)gc.maxOutputTokens=maxTok;return {systemInstruction:{parts:[{text:sysJoin(sys)}]},contents:contents,generationConfig:gc};},
    // #621 (owner ruling 2026-10-12, "just use Gemini for this"): the vendor's image grammar is an inlineData
    // part beside the text part; the system prompt rides systemInstruction exactly as buildBody sends it, and
    // thinking stays low (the mandatory-thinking cost lesson above). buildBody is byte-untouched.
    vision:function(sys,text,mime,b64,maxTok,model){var gc={thinkingConfig:{thinkingLevel:"low"}};if(maxTok)gc.maxOutputTokens=maxTok;return {systemInstruction:{parts:[{text:sys}]},contents:[{role:"user",parts:[{text:text},{inlineData:{mimeType:mime,data:b64}}]}],generationConfig:gc};},
    // #198: ""/whitespace THROWS. #335 (the t189 tub, 2026-09-04): three "EMPTY RESPONSE" in a row told the
    // player nothing — the old guard read parts[0] only and discarded the reason. Now EVERY text part is
    // joined (thought parts skipped — gemini 3 may lead with a signature or an empty part), and an empty
    // turn names WHY: the prompt block reason, the candidate's finish reason plus any blocked safety
    // category, or "no candidates". e.modelRefusal marks it for sendAction's narrate-the-beat retry (#323):
    // an empty STOP candidate is the model choosing silence over a refusal sentence, so it counts too.
    parseResponse:function(data){var c=data.candidates&&data.candidates[0],pf=data.promptFeedback,parts=(c&&c.content&&c.content.parts)||[],txt="",i;
      for(i=0;i<parts.length;i++){if(parts[i]&&!parts[i].thought&&typeof parts[i].text==="string")txt+=parts[i].text;}
      if(txt.trim())return txt;
      var why=(pf&&pf.blockReason)?"prompt blocked: "+pf.blockReason:!c?"no candidates":"finish: "+(c.finishReason||"?"),cats=[],rs=(c&&c.safetyRatings)||(pf&&pf.safetyRatings)||[];
      for(i=0;i<rs.length;i++){if(rs[i]&&rs[i].blocked)cats.push(String(rs[i].category||"").replace(/^HARM_CATEGORY_/,""));}
      var e=new Error("Empty response \u2014 gemini "+why+(cats.length?" ["+cats.join(", ")+"]":""));e.finish=c?c.finishReason:(pf&&pf.blockReason);
      /* the reason decides the retry shape (the t189 probe, 2026-09-04: six replays of the "empty" request all narrated -
         the empties were a STOP-with-no-parts blip, not a block): a NAMED block is a refusal and gets the narrate-the-beat
         note; an empty STOP/OTHER/no-candidates is transient and gets one plain resend, so a blip never tames the scene */
      e.modelRefusal=!!(pf&&pf.blockReason)||/SAFETY|PROHIBITED|BLOCKLIST|SPII|RECITATION|IMAGE_SAFETY/.test(String(e.finish||""))||cats.length>0;
      e.emptyTransient=!e.modelRefusal;throw e;}, // (#198: the empty-turn commit class, field t2002)
    parseUsage:function(data){var u=data.usageMetadata;if(!u)return null;var _cached=u.cachedContentTokenCount||0;return {in:Math.max(0,(u.promptTokenCount||0)-_cached),out:(u.candidatesTokenCount||0)+(u.thoughtsTokenCount||0),cacheRead:_cached,cacheWrite:0};},/* #872: promptTokenCount INCLUDES the cached tokens; `in` is the uncached input, the one unit every adapter reports (see OPENAI_USAGE). Stored inclusive, the Usage modal counted cache reads twice in its total: 36.7% reuse read as 27% */ // thoughtsTokenCount folded into out (probe 2026-08-16: gemini-3.7-flash thinks MANDATORILY — 745 thought tokens per 51 output on a trivial call, billed as output, previously invisible to the meter)
    parseFinish:function(data){var c=data.candidates&&data.candidates[0];return (c&&c.finishReason==="MAX_TOKENS")?"MAX_TOKENS":null;},
    finishRaw:function(data){var c=data&&data.candidates&&data.candidates[0];return (c&&c.finishReason)||null;},finishNormal:["STOP"],/* B43 */
    reinforce:TAG_REINFORCE,
    tokScale:4 // generous ceiling (maxTok*4 ≈ 4k-8k), NOT sky-high: the old x1000 sent maxOutputTokens=1,000,000+, which Gemini rejects with HTTP 400 on models capped well below that (audit E89). The prose voice still controls actual length.
  }
};
var APP_VERSION="v1.1618";
// #290: the home page's one-shot blueprint handoff — home.html writes {bp,at} here and navigates to
// the game; initState (no save) / newGame consume it into _applyBlueprint. ONE name for both sides.
// #307: the home page's QUICK START handoff — a pre-made hero + a curated blueprint, consumed at boot by
// consumeHomeQuickStart (ui-browsers.js) which starts the campaign directly (the wizard is the custom path).
var HOME_PENDING_QS_K="tnd_pending_qs_v1";
var HOME_PENDING_BP_K="tnd_pending_bp_v1";
var BPD_INCOMING_K="bpd_incoming_v1";/* #439: Home → designer hands a blueprint through ITS OWN slot; the designer decides whether it replaces the working draft (never a silent overwrite of bpd_draft_v1) */
var activeProvider="gemini"; // id into PROVIDERS — the DEFAULT GM for a fresh install (#661, owner 2026-10-22: Gemini 3.8 Flash is "a bunch cheaper and equal in performance"; was anthropic/MDL). A stored choice (PROV_K) still wins at load.
var providerKeys={};            // {providerId: apiKey}
// ── Account-mode GM routing (SERVER_ARCHITECTURE §3, the subscription front end) ──
// gmRouting: "auto" (default — ride the operator's gateway whenever signed in AND entitled;
// BYOK otherwise) | "byok" (explicit opt-out: always call vendors directly on own keys).
// serverAccount is the cached GET /api/account readout ({entitled, tier, turnsUsed, ...}),
// written only by storageAdapter.fetchAccount — null means "not yet known this session".
// The routing decision itself is gmViaServer() (api.js); these are just its state.
var gmRouting="auto";
var serverAccount=null;
var providerModels={};          // {providerId: modelOverride} — falls back to defaultModel
// #780: the THINKING LEVEL a provider's story turns run at — {providerId: level}, per device
// (PTHINK_K, state.js), set in the Language Model chooser. A provider offers levels by DECLARING
// them (thinkingLevels, defaultThinking, thinkingKinds); one that declares none has none, and
// nothing here names a provider. The four functions below are the only readers.
var providerThinking={};
// The level a call of this kind is sent at: the player's choice when the provider offers it AND
// the kind takes it, else the provider's default. null for a provider without levels.
function thinkingLevelFor(prov,kind){
  if(!prov||!prov.thinkingLevels||!prov.thinkingLevels.length)return null;
  var chosen=providerThinking[prov.id];
  if((prov.thinkingKinds||[]).indexOf(kind)<0||prov.thinkingLevels.indexOf(chosen)<0)return prov.defaultThinking;
  return chosen;
}
// What the session bar says after the model's name: " (medium)", or "" without levels.
/* #784: how much more output room a call needs at the level it will be sent at - 1 for the default level, for a
   call kind that does not take the choice, and for a provider that declares no scale. */
function thinkingTokScaleFor(prov,kind){var l=thinkingLevelFor(prov,kind),s=prov&&prov.thinkingTokScale,v=(l&&s&&Object.prototype.hasOwnProperty.call(s,l))?Number(s[l]):1;return v>0?v:1;}
function thinkingLabelFor(prov){var l=thinkingLevelFor(prov,(prov&&prov.thinkingKinds||[])[0]);return l?" ("+l+")":"";}
// The chooser's rows: one per model, or one per model AND level where the provider offers levels.
// `value` is what the <select> carries; providerModelChoiceRead turns it back into its two halves.
function providerModelChoices(prov){
  var rows=[],L=(prov&&prov.thinkingLevels)||[],i,j;
  for(i=0;i<prov.models.length;i++){
    if(!L.length){rows.push({value:prov.models[i],label:prov.models[i],model:prov.models[i],level:null});continue;}
    for(j=0;j<L.length;j++)rows.push({value:prov.models[i]+"|"+L[j],label:prov.models[i]+" ("+L[j]+")",model:prov.models[i],level:L[j]});
  }
  return rows;
}
function providerModelChoiceRead(value){var s=String(value),at=s.indexOf("|");return at<0?{model:s,level:null}:{model:s.slice(0,at),level:s.slice(at+1)};}
// Per-turn model attribution (#45): the model id callGM resolved for the LAST GAMEPLAY call
// (sysOverride calls — summarize/actions/skeleton/TT — never touch it). logTranscript stamps it
// onto GM entries as the additive `m:` field so every narration is attributable to the model
// that wrote it (Haiku-vs-Sonnet quality analysis, incident forensics, future per-model billing).
var _lastTurnModel=null;
var customRules=[];
var apiKey="",falKey="",busy=false,lastAction=null,lastActionOpts=null;/* #329: a silent continuation (the player's roll) retries silently too */
var RENDER_MODELS=[
  // img2img.strength is the model's DEFAULT — the effective value goes through img2imgStrength()
  // (helpers.js, #42), which lets a per-model user override from Render Options win. Models whose
  // edit-style API has no strength knob (nano-banana) simply omit the field; the slider hides.
  // #208a (owner call 2026-08-21): BOTH Flux entries (flux/dev + the flux-lora "HQ" host) are
  // DROPPED — consistently sub-par: solo-portrait img2img collapsed every party scene to one
  // figure, and the five-way controlled test (DOC/Research/party_render_engines.html) confirmed
  // the class. The #163 A/B history and the entry shapes live in git (v1.689) if a FLUX.2-era
  // entry ever earns a seat. Stored prefs pointing at the departed ids fall back safely through
  // resolveRenderModel (helpers.js).
  {id:"fal-ai/nano-banana-2",  label:"Nano Banana 2",
   body:function(p){return {prompt:p,aspect_ratio:"4:3",resolution:"1K",num_images:1};},
   // Edit API composites MULTIPLE reference images — image_urls accepts the whole party portrait set
   // (player first) for a group render; a lone data-URL is wrapped so single-subject renders still work.
   // #165: multiSeed marks a compositor img2img — doRender gathers COMPANION portraits only for
   // entries that declare it (a table property, never an id check at the call site).
   // #208 ② → #911 (owner 2026-12-30): partyRefs marks an engine that composes a party from the
   // party's reference portraits; maxSeeds is the most reference images its fal page states
   // (read 2026-12-30; absent = the page states none). #208 gave the flag to this engine alone,
   // on the five-way test of 2026-08-21; #911 gives it to every engine whose edit takes several
   // images. The exact-count clause (#208 ①) and the legend (#166) came after that test and ride
   // every such render. An entry without the flag renders a party scene TEXT-ONLY
   // (collectRenderSeeds). Table data, never an id check. Nano Banana 2: 14 references.
   img2img:{endpoint:"fal-ai/nano-banana-2/edit",multiSeed:true,partyRefs:true,maxSeeds:14,
            body:function(p,imgUrl){return {prompt:p,image_urls:(Array.isArray(imgUrl)?imgUrl:[imgUrl]),aspect_ratio:"4:3",resolution:"1K",num_images:1};}}},
  /* Owner request 2026-12-14: Nano Banana 3. On fal it lives under google/ (the fal-ai/
     id answers 404; ids and schema read off fal's API pages 2026-12-14). Same body shape as
     Nano Banana 2: aspect_ratio takes 4:3 and the portrait override's 3:4, resolution "1K".
     Billed by tokens, about $0.04 an image at 1K; a higher resolution costs much more, so 1K is
     stated. Edit composites image_urls like its sibling, so multiSeed and (#911) partyRefs; its
     page calls it multi-reference and states no number, so no maxSeeds (a party is five at
     most). Not put through the five-way test. Not marked slow: its render time is unmeasured. */
  {id:"google/nano-banana-3",label:"Nano Banana 3",
   body:function(p){return {prompt:p,aspect_ratio:"4:3",resolution:"1K",num_images:1};},
   img2img:{endpoint:"google/nano-banana-3/edit",multiSeed:true,partyRefs:true,
            body:function(p,imgUrl){return {prompt:p,image_urls:(Array.isArray(imgUrl)?imgUrl:[imgUrl]),aspect_ratio:"4:3",resolution:"1K",num_images:1};}}},
  /* #210 (owner request 2026-08-21): GPT Image 2 — arena #1 on every image board; quality
     "medium" IS the config that tops the boards and runs ~4x cheaper than high (~$0.04-0.10 vs
     $0.15-0.40/img). t2i defaults to landscape_4_3; stated anyway so portraitRenderBody (which
     keys on the image_size FIELD) can flip portraits to portrait_4_3. Edit is an edit-style
     multiSeed compositor (image_urls, at most 16 by its page, no strength knob). 4/4 on the five-way
     with minor hair drift; slowest arm (~40s at medium). Schema probe-verified 2026-08-21.
     #911: partyRefs; the edit states image_size (its default is auto, which follows the 3:4
     portraits it is handed). */
  {id:"openai/gpt-image-2",   label:"GPT Image 2",
   body:function(p){return {prompt:p,image_size:"landscape_4_3",quality:"medium",num_images:1};},
   img2img:{endpoint:"openai/gpt-image-2/edit",multiSeed:true,partyRefs:true,maxSeeds:16,
            body:function(p,imgUrl){return {prompt:p,image_urls:(Array.isArray(imgUrl)?imgUrl:[imgUrl]),image_size:"landscape_4_3",quality:"medium",num_images:1};}}},
  // Sunburst's documented defaults match the owner's successful appearance-only render.
  // It can exceed the gateway's synchronous window, so every t2i caller must use the queue.
  // #911: each has an edit sibling that takes 16 images (pages read 2026-12-30; server 1.17.1 lists them). A seeded
  // render rides the queue like the text one (slow). No quality stated: the provider default, as the text entry.
  {id:"openai/gpt-image-2.5/flare/text-to-image",label:"GPT Image 2.5 Flare",slow:true,
   body:function(p){return {prompt:p,image_size:"landscape_4_3",num_images:1};},
   img2img:{endpoint:"openai/gpt-image-2.5/flare/edit",multiSeed:true,partyRefs:true,maxSeeds:16,
            body:function(p,imgUrl){return {prompt:p,image_urls:(Array.isArray(imgUrl)?imgUrl:[imgUrl]),image_size:"landscape_4_3",num_images:1};}}},
  {id:"openai/gpt-image-2.6/sunburst/text-to-image",label:"GPT Image 2.6 Sunburst",slow:true,
   body:function(p){return {prompt:p,image_size:"landscape_4_3",num_images:1};},
   img2img:{endpoint:"openai/gpt-image-2.6/sunburst/edit",multiSeed:true,partyRefs:true,maxSeeds:16,
            body:function(p,imgUrl){return {prompt:p,image_urls:(Array.isArray(imgUrl)?imgUrl:[imgUrl]),image_size:"landscape_4_3",num_images:1};}}},
  {id:"xai/grok-imagine-image",label:"Grok Imagine",
   // fal schema (verified 2026-08-10): lowercase "1k", aspect_ratio enum includes 4:3 AND the
   // portrait override's 3:4. Response is the standard fal images[].url shape.
   // #210 (2026-08-21): Grok Imagine 2.0 exists at the vendor (arena #3 T2I) but is NOT on fal —
   // both plausible ids 404-probed live — so v1 remains the latest fal-callable version.
   body:function(p){return {prompt:p,aspect_ratio:"4:3",resolution:"1k",num_images:1};},
   // Edit API composites reference images like Nano (image_urls, plural) but caps at THREE
   // references — PARTY_MAX is 4, so a full-party render seeds the player + first two
   // companions; unsliced it would 422 on every full-party scene. Edit-style: no strength
   // knob (the #42 slider hides). #165: multiSeed — doRender gathers the party for this entry
   // (it did NOT before v1.593: the seed collection was hardcoded isNano, so Grok's 3-ref
   // capability went unused despite the #162 body-slice tests).
   // #166: maxSeeds=3 is COLLECTION data (collectRenderSeeds caps there so the reference
   // legend matches what is actually sent); the body's slice stays as a defensive backstop.
   // ⚠ Field note 2026-08-11: the edit endpoint ACCEPTED aspect_ratio:"4:3" (no 422) but the
   // output followed the 3:4 reference portraits' ratio anyway — Grok edit treats the field
   // as soft when references dominate. Nano honors 4:3; use it when the frame matters.
   // #911: partyRefs. On the five-way test (before the exact-count clause) it painted seeded faces twice.
   img2img:{endpoint:"xai/grok-imagine-image/edit",multiSeed:true,partyRefs:true,maxSeeds:3,
            body:function(p,imgUrl){return {prompt:p,image_urls:(Array.isArray(imgUrl)?imgUrl.slice(0,3):[imgUrl]),aspect_ratio:"4:3",resolution:"1k",num_images:1};}}},
  /* #210: Seedream 5 Pro — the latest Seedream on fal (NOTE: the newest partner models drop the
     fal-ai/ prefix — the prefixed id 404s). $0.0675/img ≤1536², $0.135 to 2048²; edit takes up
     to 10 refs (first input free, +$0.0045/additional). Schema probe-verified 2026-08-21: both
     endpoints take image_size presets incl. landscape_4_3/portrait_4_3 (portrait-override
     compatible). Known five-way caveat rides its 4.5 sibling: mixing-heavy on group scenes —
     listed at the owner's request; the #209 levers + text-only party policy are the mitigations. */
  {id:"bytedance/seedream/v5/pro/text-to-image",label:"Seedream 5 Pro",
   slow:true, // #293: a 4-ref party edit ran >120s live (2026-08-31) — scene renders ride the fal QUEUE lane (falQueueRender) instead of the sync window
   body:function(p){return {prompt:p,image_size:"landscape_4_3",num_images:1};},
   // #911: partyRefs, 10 references by its page (past 10 it keeps the last 10, so the cap is here).
   img2img:{endpoint:"bytedance/seedream/v5/pro/edit",multiSeed:true,partyRefs:true,maxSeeds:10,
            body:function(p,imgUrl){return {prompt:p,image_urls:(Array.isArray(imgUrl)?imgUrl:[imgUrl]),image_size:"landscape_4_3",num_images:1};}}},
  {id:"fal-ai/qwen-image-2512",label:"Qwen Image 2512",
   body:function(p){return {prompt:p,image_size:"landscape_4_3",num_inference_steps:28,guidance_scale:4,num_images:1};},
   // #911: the several-image edit (page read 2026-12-30: image_urls, no number stated; steps 28 and guidance 4.5
   // are its defaults; a null image_size follows the portraits, so the frame is stated). It replaces the
   // single-image fal-ai/qwen-image-edit/image-to-image and its strength: no engine of the table has that knob now.
   img2img:{endpoint:"fal-ai/qwen-image-edit-2511",multiSeed:true,partyRefs:true,
            body:function(p,imgUrl){return {prompt:p,image_urls:(Array.isArray(imgUrl)?imgUrl:[imgUrl]),image_size:"landscape_4_3",num_inference_steps:28,guidance_scale:4.5,num_images:1};}}}
];
var renderModel="fal-ai/nano-banana-2";/* #208a: the five-way champion is the shipped default */
var renderStrength={}; // per-model img2img strength overrides {modelId:0.2-0.95} (#42); persisted under RENDER_STR_K
// (UA1 closed v1.261: TAG_SHADOW / TAG_AUTHORITY deleted with the legacy parser — the tag table
// is the only parser; rollback of the deletion itself is `git revert`, not a flag.)
var panelCol=false,secCol={quest:false,inv:false,ab:false,sp:false};
var _qaTapPointer="";/* owner 2026-12-14: the pointer that pressed the action button about to be clicked (the delegated pointerdown writes it, sendSuggestedAction reads it once) */
var _qaSuppressUntil=0; // brief window after a long-press fires, to swallow the trailing click on an action button
var activeChatTab="narrative";
// Blank wizard-state factory (audit #16): the SINGLE source for a fresh `cs`. The boot literal
// here and ui.js showChar()'s reset copy had already diverged (showChar's carried mark:"" +
// portraitOffset:null, this one didn't — so a fresh boot lacked both until the first showChar).
// Union shape is canonical; returns a NEW object each call (bs is fresh too — no shared refs).
function blankWizardState(){
  return {tone:null,author:null,name:"",gender:"M",age:"early twenties",appear:"",mark:"",backstory:"",ancestry:null,fp:[],subrace:null,heritageVariant:null,cls:null,statMode:"roll",bs:{STR:8,DEX:8,CON:8,INT:8,WIS:8,CHA:8},rolled:false,deityEdited:false,portrait:null,portraitOffset:null,step:1,reached:1};/* #705: reached = the furthest step the player has been on; the progress bar links ahead to it */
}
var cs=blankWizardState();
var rvGold=20;var rvGoldRolled=false;
var pendingChar=null,pendingTone="",pendingVoice="",pendingAuthor="",pendingLoc="",pendingBumps=0,currentBump=0;
// Perk-flow (creation level>=3) undo state (audit E2): a snapshot of the character taken when the
// archetype/bump flow is entered, so Back navigation can revert cleanly instead of double-applying.
var pendingPerkBase=null; // {stats:{...}, abilLen:N} captured before the first archetype pick
var _cbApplied=[];        // picks confirmed per creation stat-bump, so Back can revert the last one
var pendingSpellPool={};
var pendingCompanions=[];
var pendingImportChar=null;
// #788: an imported character raised above its own level at Review. pendingBumpFloor is the level it arrived at (its
// stat bumps up to there are already on the sheet; 0 for a character built in the wizard); pendingArchKept says it
// arrived with an archetype, so the archetype screen is skipped.
var pendingBumpFloor=0,pendingArchKept=false;
var pendingBlueprint=null; // loaded .campaign blueprint; consumed by startGame
var pendingRacialBonus={}; // {cantrips:N, "1":N, ...} — extra picks granted by racial spells
var adultMode=false;
var proseAuthor=""; // selected prose-style voice id ("" = house default); see AUTHORS in data.js
var PARTY_MAX=4;    // total party cap = players + companions. Companion cap = PARTY_MAX - playerCount (1 today; multiplayer #1 will subtract the real count)
var allowModelUpgrade=true;
var legacyCharsOn=false;
var legacyChancePct=5;
var legacyLibCache=null;   // cached Character Library list (legacy candidates); fetched async, rolled against synchronously
var legacyLibLoading=false;
var _sbPicks=[]; // stat-bump modal picks (was window._sbPicks — F-11)
