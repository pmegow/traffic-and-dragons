// tag_table.js — THE tag registry (UA1, session A). ⛨ DRIFT SURFACE.
// One ordered table drives what used to live in three hand-synced places: the applyMuts parsers,
// the cleanTxt strip regexes, and the STATE TAGS prompt docs. Divergence between those three was
// silent in both directions (the [ENEMY_SURRENDERS] phantom); here it is structurally impossible —
// coverage guards in dev/engine-tests.js fail the commit instead.
//
// SOLE PARSER since v1.261: applyMuts (api.js) is a thin veneer over applyMutsTable below. The
// legacy hand-written parser and the shadow/parity machinery that validated this table against
// it (shadow mode v1.241 → cutover v1.258 → reverse soak → deletion v1.261) are GONE. Retained
// tripwires: __tagUnknownScan (vocabulary gaps), __tagNoCombatWarns (UA27), and the engine-test
// coverage guards + frozen strip/doc hashes.
//
// ORDER IS LOAD-BEARING. TAG_TABLE array order = the exact current applyMuts execution order:
// LOCATION before LOCATION_DESC (travel edge needs the previous node), SUBLOCATION before
// DESC/SIZE (E9), NPC_ALIAS/NPC_MERGE before NPC (same-turn alias resolution),
// stampQuestCompletion LAST. Never reorder without a diff-mode soak.
//
// HANDLER CONTRACT: apply(text, R) where R is the per-response scratch:
//   R.muts   — mutation labels for the system line
//   R.turn   — worldState.turn frozen at entry
//   R.feGet()    — lazy first-encounter snippet (computed once per response)
//   R.combatStarts() — lazy [COMBAT_START:] position list (computed once per response; audit #8 —
//                  was recomputed by each of the 4 combat-attribute handlers)
//   R._xpMirror(n) — party XP mirror with the COMPANION_XP supersede scan
// Handlers reference worldState/memory/helpers as GLOBALS, exactly like the originals did —
// this is what let shadow mode run them against clones by swapping the globals during the
// UA1 validation era, and it remains the calling convention.

// ── Strip registry (derives cleanTxt's _CT_TAGS/_CT_BARE — order preserved from the originals) ──
// #300 — the post-handler seam of the downed state: every committed response after the one that downed
// the hero counts as an unresolved turn unless it carried the resolution tag; at DOWNED_MAX_TURNS the
// engine rules a true death itself (the GM was told, twice). Also parks a multiplayer PC companion whose
// HP reached 0 — death is personal, the party continues, they rejoin at the next camp (mpRejoinFallen).
function downedObserve(text,R){
  if(!worldState)return;
  var d=worldState.downed;
  if(d&&!worldState.deathPending&&!/\[DOWNED_RESOLVED:/i.test(text)&&d.since!==R.turn){
    d.turns=(d.turns||0)+1;
    if(d.turns>=DOWNED_MAX_TURNS){var here=(worldState.world&&worldState.world.location)||"";
      worldState.deathPending={turn:R.turn,cause:"bled out unresolved"+(here?" at "+here:"")+((typeof presentCompanions==="function"&&presentCompanions().length)?"":" with no one to intervene")};
      R.muts.push("☠ DEATH: downed for "+d.turns+" turns with no resolution");}
  }
  if(typeof mpFallPC==="function"&&worldState.npcs){var i;for(i=0;i<worldState.npcs.length;i++){var n=worldState.npcs[i];if(n&&n.partyMember&&n.isPC&&n.charSheet&&typeof n.charSheet.hp==="number"&&n.charSheet.hp<=0&&!npcIsDead(n))mpFallPC(n.name,"wounds");}}
}
// #302 — THE paymaster. Level is read BEFORE the award (a payout that lifts the level never
// re-prices itself); the shared mirror carries the milestone to every living companion exactly
// as a GM [XP:] would (R._xpMirror, #178). Returns the XP paid so a caller can name it.
function awardMilestoneXp(kind,label,R){
  var c=worldState&&worldState.character;
  if(!c||typeof MILESTONE_XP==="undefined"||!MILESTONE_XP[kind])return 0;
  /* audit 2026-09-18 A1: the kind's xp:"none" gated only the GM's [XP:] — the engine paymaster paid quests, bosses and
     acts in the village regardless, and mirrored the award to every companion. One gate, via the kind, on every payer. */
  if(typeof kindDef==="function"&&kindDef().xp==="none"){if(R&&R.muts)R.muts.push("⚠ XP refused — the village pays nothing ("+kind+" milestone: "+label+")");if(typeof console!=="undefined")console.warn("[tags] milestone XP refused in the village — the village pays nothing: "+kind+" "+label);return 0;}
  var n=MILESTONE_XP[kind]*Math.max(1,c.level||1);
  c.xp+=n;
  if(R&&R.muts)R.muts.push("+"+n+" XP ("+kind+" milestone: "+label+")");
  if(typeof checkLevelUp==="function")checkLevelUp();
  if(R&&typeof R._xpMirror==="function")R._xpMirror(n);
  if(typeof showToast==="function")showToast("\u2726 +"+n+" XP \u2014 "+(kind==="quest"?"quest completed":kind==="boss"?"boss defeated":"act completed")+": "+label);
  return n;
}
// #302 — pure over the CLOSING encounter: the slain foes that qualify as bosses. A foe still
// living (a post-close newcomer, #254) can never qualify — only the dead are counted.
function combatBossFoes(){
  var c=worldState&&worldState.character,cb=worldState&&worldState.combat;if(!c||!cb||!cb.foes)return [];
  var out=[],i,ratio=(typeof BOSS_HP_RATIO==="number")?BOSS_HP_RATIO:1.5,pm=Math.max(1,c.maxHp||1);
  for(i=0;i<cb.foes.length;i++){var f=cb.foes[i];if(f.down!=="slain")continue;
    var mh=f.maxHp||0,named=(typeof wsNpcByName==="function")&&!!wsNpcByName(f.name);
    if(mh>=ratio*pm||(named&&mh>=pm))out.push(f);}
  return out;
}
var TAG_STRIP_NAMES=["HP","GOLD","ITEM_GAINED","ITEM_LOST","ITEM_KEPT","ITEM_RENAMED","LOCATION","NPC","XP","QUEST_STEP","QUEST","DICE","COMBAT_START","COMBAT_END","COMBAT_ROUND","ENEMY_HP","ENEMY_SLAIN","ENEMY_SURRENDERS","ABILITY_GAINED","ALIGNMENT","LORE","DECISION","FUTURE_EVENT_RESOLVED","FUTURE_EVENT","NPC_NOTE","NPC_FORGET","NPC_SUPERSEDE","NPC_PRONOUN","NPC_NAMED","NPC_SEEN_AS","SPELL_USED","ABILITY_USED","COMPANION_ABILITY_USED","SPELL_DEF","ITEM_DEF","MANA","SKILL_SUCCESS","CONDITION","CONDITION_REMOVED","RELATIONSHIP","RELATIONSHIP_REMOVED","RELATIONSHIP_BOND","RELATIONSHIP_BOND_REMOVED","RELATIONSHIP_DYNAMIC","RELATIONSHIP_DYNAMIC_REMOVED","RELATIONSHIP_PAIR_REMOVED","SAVE_MOD","SAVE_MOD_REMOVED","LANGUAGE","STORY_BEAT","CORE_MEMORY","PARTY_MEMBER","PARTY_SPLIT","COMBAT_STATS","COMBAT_IMMUNE","COMBAT_RESIST","COMBAT_CREATURE","COMBAT_VULN","COMBAT_GROUP","FORM","LOCATION_DESC","LOCATION_SIZE","SUBLOCATION","TIME","TIME_CHECK","TIME_ADVANCE","SCHEDULE","SCHEDULE_RESOLVED","SCHEDULE_CANCEL","WEATHER","REST","LOCATION_ITEM","LOCATION_STATE","LOCATION_RESIDENT","WARES","WANTED","DOWNED_RESOLVED","DEATH_ANSWER","WHISPER","LOCATION_HOURS","SHOP_KEEPER","LAYOUT","EXIT","SUGGEST","CHECK","COMPANION_AGENDA","COMPANION_AGENDA_DONE","COMPANION_AGENDA_BEAT","NPC_ALIAS","NPC_MERGE","NPC_LINK","FACTION","NPC_FACTION","FACTION_REL","COMPANION_HP","COMPANION_ITEM_GAINED","COMPANION_ITEM_LOST","COMPANION_ITEM_KEPT","COMPANION_ITEM_RENAMED","COMPANION_SPELL_USED","COMPANION_MANA","COMPANION_XP","COMPANION_SKILL_SUCCESS","COMPANION_GROWTH","COMPANION_INITIATIVE","COMPANION_CONDITION","COMPANION_CONDITION_REMOVED","COMPANION_RELATIONSHIP","COMPANION_RELATIONSHIP_REMOVED","COMPANION_RELATIONSHIP_BOND","COMPANION_RELATIONSHIP_BOND_REMOVED","COMPANION_RELATIONSHIP_DYNAMIC","COMPANION_RELATIONSHIP_DYNAMIC_REMOVED","COMPANION_RELATIONSHIP_PAIR_REMOVED","COMPANION_ABILITY","COMPANION_ALIGNMENT","NO_CHANGE","ARC_COMPLETE","ARC_CONTINUE","ACT_COMPLETE","SAY","ACTIONS","RETCON","ALIAS","MERGE","SCENE_CAST","NPC_DEATH_REPORTED","WORN","EQUIPPED","OUTFIT","SOUNDSCAPE","MAP_PLACE","MAP_REVEAL"];/* #599 (d): EQUIPPED is the taught spelling, WORN its permanent alias — both stripped *//* #388: attire tags join the strip vocabulary. #168 W7: explicit relationship axes coexist with compatibility-only legacy tags; all remain invisible to prose. #194: SCENE_CAST + NPC_DEATH_REPORTED join the vocabulary. */
var TAG_STRIP_BARE=["ENEMY_SURRENDERS","ENEMY_SLAIN","SUBLOCATION_LEAVE","NO_CHANGE"];/* bare ENEMY_SLAIN is UNSUPPORTED (warn, no-op) but must still strip — an unstripped bare tag leaks to the story. #211: bare [NO_CHANGE] is the audit ack's minimal form */
// Stripped/known names that DELIBERATELY have no applyMuts handler — each with its reason.
// DICE: display-only, rendered by diceTxt. ACTIONS: legacy pre-v1.110 format, replay-only.
// RETCON: consumed at logTranscript time (RAG de-index), not a state mutation.
// SAY: dialogue attribution (#96) — consumed by deriveSpeakerMapFromTags (game.js) at narration
// time from the RAW response; display strips it, state never sees it.
// (ENEMY_SURRENDERS graduated OUT of this list at v1.264 — the UA2 phantom is now a real
// handler, implemented with multi-enemy combat per MULTI_ENEMY_COMBAT.md §3.)
/* Operator-only repair tag: deliberately absent from TAG_DOC_LINES so the GM cannot invent it.
   It must still share the parser's strip registry or the repair instruction would leak to prose. */
TAG_STRIP_NAMES.splice(7,0,"NPC_DEATH_RETRACTED");
TAG_STRIP_NAMES.push("ITEM_OP");
TAG_STRIP_NAMES.push("KNOW");/* Consumed before publication. Never a write through applyMuts. */
TAG_STRIP_NAMES=["SCENE_REF","SCENE_NOT","SCENE_REVEAL","SCENE_DEATH","CANON_TXN_BEGIN","CANON_TXN_END"].concat(TAG_STRIP_NAMES);
// SCENE_CAST (#194): parse-less ON PURPOSE — cast presence commits at the POST-HANDLER seam
// (derivePresenceFromResponse, identity.js) beside the guestbook arrival drain, because the
// attendance snapshot must see same-response [LOCATION:]/[PARTY_SPLIT:]/fold state SETTLED
// (amendment ③ — a positional handler would stamp against unsettled state). SAY's presence
// half (#194) commits at that same seam for the same reason; its TTS half stays at narration time.
/* #211: [NO_CHANGE] / [NO_CHANGE:context] — the audit-note acknowledgment channel (the B5/#60b
   class generalized, third instance: "Daeris is with the party, unchanged; nothing to correct
   there" opening live narrations). Deliberately parse-less: the tag EXISTS so the no-change
   decision has somewhere to go besides prose; it mutates nothing and is stripped everywhere.
   Taught ONLY in ENGINE_NOTES_PROTOCOL (api.js) — deliberately absent from TAG_DOC_LINES so the
   GM never emits it outside a note response (the NPC_DEATH_RETRACTED operator-only precedent). */
var TAG_NO_HANDLER=["ACTIONS","RETCON","SAY","CANON_TXN_BEGIN","CANON_TXN_END","SCENE_CAST","NO_CHANGE","WORN","KNOW"];/* #599 (d): WORN is the permanent ALIAS of EQUIPPED — the one handler parses both spellings indefinitely (decision 4); the doc teaches only [EQUIPPED:] */
function buildCtTags(){return new RegExp("\\[("+TAG_STRIP_NAMES.join("|")+"):[^\\]]*\\]","g");}/* audit A10: an EMPTY body ([HP:]) is stripped too — it used to fall through both nets for the two-letter names */
function buildCtBare(){return new RegExp("\\[("+TAG_STRIP_BARE.join("|")+")\\]","g");}
// ── #491 a canon envelope marker written WITHOUT its brackets (playtest v1.1078, gemini-3.7-flash, the first in 62) ──
// The GM wrote "CANON_TXN_BEGIN:id|npc-death|name|handle|quest" and "CANON_TXN_END:id" as bare lines. The envelope match
// (w2PrepareResponse) needs the brackets, so the death read as "outside a transaction", its loot was withheld, and both lines
// printed in the story. A marker LINE can never be prose, so its brackets are restored — for the parser (applyMuts) and the
// strip (cleanTxt) alike, through this ONE function, before either looks at the text. The transcript keeps what the GM wrote.
// What counts: the marker starts its line (indent allowed) and nothing follows it but spaces or another tag. BEGIN has exactly
// five fields, the last at most 100 characters (a longer tail is prose, and is left alone: it fails closed as before). END is
// one id. A marker inside a sentence is left alone.
var TAG_BARE_MARKER_RE=/^([ \t]*)(CANON_TXN_BEGIN:(?:[^|\[\]\r\n]+\|){4}[^|\[\]\r\n]{0,99}[^|\[\]\r\n \t]|CANON_TXN_END:[^\s|\[\]]+)(?=[ \t]*(?:\[|$))/gm;
function tagRestoreBareMarkers(text,quiet){
  if(typeof text!=="string"||text.indexOf("CANON_TXN_")<0)return text;/* anything without a marker passes through untouched, type and bytes */
  var n=0,out=text.replace(TAG_BARE_MARKER_RE,function(m,lead,marker){n++;return lead+"["+marker+"]";});
  if(n&&!quiet&&typeof console!=="undefined")console.warn("[tags] #491: "+n+" canon marker"+(n>1?"s":"")+" written without brackets — read as bracketed (the GM dropped the [ ] on its transaction envelope)");
  return out;
}

/* Audit 2026-11-19, P4 (and P1, and the class behind T2) — AN OPENER THAT IS NEVER CLOSED IS NOT A TAG.
   "[NPC:Bram|calm You walk on. [GOLD:+3]": the GM forgot a bracket. Every body pattern here is written [^\]]*, which
   runs on through the next "[" to the first "]" it finds, so the strip removed the prose in between from the story and
   the narrator (silently), the handler filed the prose and the next tag as its operand, and in a review call the
   whitelist kept the whole span under the first tag's name, carrying a forbidden tag past it. One rule, applied before
   the whitelist and the table (applyMuts) and before the strip (cleanTxt): an ALL-CAPS opener whose body reaches another
   "[" before any "]" loses its opener token. Nothing is parsed from it; the words after it stay in the story; the tag
   that follows is read on its own. An opener cut off at the END of a reply is #132's business (cleanTxt). 19,958 tags in
   the play corpora and the owner's saves hold no closed tag with a "[" in its body, so no real tag is refused by this. */
/* The independent review of 934e4d2b (2026-11-19), findings 2 and 3. (2) The first cut called ANY "[" in a body an
   opener, so a closed tag with a bracketed aside — [GOLD:-5 gp [for the room]] — lost its opener and was not applied.
   What makes a tag unclosed is another TAG opening inside it: "[NAME:" for any upper-case name, or a bare "[NAME]"
   that is a tag of this table. A prose bracket, or a prompt marker such as [COMPLETED], is left to the patterns as
   before. (3) One pass was not enough: dropping an opener can uncover another ("[QU[XX:EST:…" becomes "[QUEST:…"),
   so the rule runs until nothing more is dropped. */
var TAG_UNCLOSED_RE=/\[([A-Z][A-Z_]{1,}):(?=[^\]\[]*\[([A-Z][A-Z_]{1,})([:\]]))/g;
/* A bracketed ASIDE inside a tag body ("[GOLD:-5 gp [for the room]]", "[NPC_NOTE:Bram|He is [the Third] of the cult]") ends
   the tag at the aside's "]" for every pattern here, so the rest of the body — a GM-only note among them — printed in the
   story with a stray bracket. The aside is written as a parenthesis before anything parses or strips; an upper-case
   marker ([COMPLETED], or another tag) is not an aside and is left alone. */
var TAG_ASIDE_RE=/(\[[A-Z][A-Z_]{1,}:[^\]\[]*)\[([^\]\[]*)\]/g;
function tagProseAsides(text){
  var out=text,prev,guard=0;
  do{prev=out;out=prev.replace(TAG_ASIDE_RE,function(m,pre,inner){return /^[A-Z][A-Z_]*(?::|$)/.test(inner)?m:pre+"("+inner+")";});}while(out!==prev&&++guard<20);
  return out;
}
var _tagKnownBare=null;
function tagKnownBare(){if(!_tagKnownBare){var i;_tagKnownBare=keyedDict();for(i=0;i<TAG_STRIP_NAMES.length;i++)_tagKnownBare[TAG_STRIP_NAMES[i]]=1;for(i=0;i<TAG_STRIP_BARE.length;i++)_tagKnownBare[TAG_STRIP_BARE[i]]=1;}return _tagKnownBare;}
function tagDropUnclosed(text,quiet){
  tagDropUnclosed._last=[];
  if(typeof text!=="string"||text.indexOf("[")<0)return text;
  var names=[],out=tagProseAsides(text),prev,guard=0,known=tagKnownBare();
  do{prev=out;out=prev.replace(TAG_UNCLOSED_RE,function(m,name,inner,sep){if(sep!==":"&&!known[inner])return m;names.push(name);return "";});}while(out!==prev&&++guard<50);
  tagDropUnclosed._last=names;
  if(names.length&&!quiet&&typeof console!=="undefined")console.warn("[tags] "+names.length+" tag opener"+(names.length>1?"s":"")+" never closed — ignored, nothing changed: "+names.join(", ")+" (audit P4)");
  return out;
}

// ── Doc registry (derives the STATE TAGS block in buildSysPrompt's STABLE half) ─────────────────
// BYTE-IDENTITY IS THE CONTRACT: buildStateTagsDoc() must reproduce the battle-tested prompt text
// exactly (engine-tested against a frozen golden + a pre/post stable-half capture). Wording
// changes are their own deliberate, A/B-tested commits — never bundled with mechanics.
var TAG_DOC_LINES=[
"[MAP_REVEAL:new|public label|kind|bearing|observed] -- a PUBLIC narrated discovery receipt; only when the MAP block asks; reported for a report, f-number for an existing feature\n",
"[MAP_PLACE:story place|near Map Name] or [MAP_PLACE:story place|between A and B] or [MAP_PLACE:story place|at Map Name] -- where a place you named belongs on the drawn map; only when the MAP block asks\n",
"[SOUNDSCAPE:place|enclosure=open;setting=wilderness;biome=temperate;quiet=normal;allows=birds,insects,wind;forbid=none] -- cosmetic classification only when the engine asks; no hidden facts, URLs or file names\n",
"STATE TAGS (use in responses, never shown to player):\n",
"REFERENTIAL INTEGRITY: on first observing any story-significant person, emit [SCENE_REF:short_handle|canonical name] or [SCENE_REF:short_handle|?] when unknown. If the story explicitly establishes that handle is NOT a known NPC, emit [SCENE_NOT:handle|canonical name|explicit]; for an uncertain point-of-view guess use inference instead of explicit. A later on-screen identity reveal emits [SCENE_REVEAL:handle|canonical name]. Never infer that an anonymous actor is a known NPC merely because the player names that NPC.\n",
"IRREVERSIBLE CONSEQUENCES ARE TRANSACTIONS: a death and every quest/objective/reward consequence caused by it must be enclosed together as [CANON_TXN_BEGIN:stable_id|npc-death|canonical name or -|scene_handle|quest title or -] ... [CANON_TXN_END:stable_id]. Use [SCENE_DEATH:scene_handle] for the observed death. Reuse the SAME stable_id for delayed consequences; exact replay is ignored. Independent quest closure uses claim type quest-outcome, subject/handle '-' and its active quest title. Never place unrelated outcomes in one envelope. Inside the markers put ONLY the death and its quest/objective/reward tags; combat, time, and every other tag belongs OUTSIDE the markers (an out-of-place tag is applied normally, never canonized).\n",
"[HP:+/-X] [GOLD:+/-X gp|sp|cp -- the coin as narrated, in its own unit; 1 gp = 10 sp = 100 cp; no unit = gold] [ITEM_GAINED:name] [ITEM_LOST:name] [LOCATION:name] [XP:N] -- XP:N is FLAVOUR ONLY (a clever or non-violent solution, a discovery, a social win), at most 10x character level per response; quest completions, boss kills and act endings are PAID BY THE ENGINE automatically the moment their tags land -- never add your own [XP:] for those\n",
"DOWNED (#300): at 0 HP the player is DOWN, not dead -- the engine offers them only struggle or yield. Resolve it within two responses by capture, rescue, or a companion's intervention and mark the outcome [DOWNED_RESOLVED:captured|why] / [DOWNED_RESOLVED:rescued|why] / [DOWNED_RESOLVED:intervened|why], healing with [HP:+N] as the story allows (the engine files the scar as a Defining Moment). Only if the story truly kills them: [DOWNED_RESOLVED:dead|how]. Never narrate a downed hero as hale. Rest heals: [REST:long] restores the party to full and is a CAMP; [REST:short] restores one hit die.\n",
"ITEM TAG FORMAT: emit the tag once per item with the bare item name -- never bake quantities into the name (no 'Torch x3'); to grant three torches, emit [ITEM_GAINED:Torch] three times.\n",
"[EQUIPPED:Name|item|on] / [EQUIPPED:Name|item|off] -- a carried item is equipped or set aside (a blade drawn and held ready, armor buckled, a shield slung, a ring slipped on; armor stripped for the night, sent out for laundry). Name is the player or a party member; the item must already be in their inventory (an uncarried item is refused). [OUTFIT:Name|one line] -- what they wear beneath or instead of gear, ONLY when it changes (stripped for a bath, wrapped in a borrowed robe, back in road clothes); a dozen words, replaced each time. The engine serves both back on the sheet as Equipped: -- keep the prose consistent with it, or correct it with a new tag\n",/* #388; #599 (d): the taught spelling is EQUIPPED and the sense widens to weapons ([WORN:] stays parsed, never taught) */
"CONSUMABLES ARE SPENT: the moment a consumable is used -- a potion drunk, a charge detonated, ammunition fired, a scroll read -- emit [ITEM_LOST:name] in that SAME response; narrated consumption without the tag leaves a ghost item on the sheet forever\n",
"TAKING IS TAGGED: whenever the party gains possession of an item -- picked up, retrieved, looted, bought, gifted, handed over -- emit [ITEM_GAINED:name] in that SAME response; a narrated acquisition without the tag never reaches the sheet\n",
"AN ITEM IS A DISCRETE PORTABLE OBJECT: [ITEM_GAINED:] takes a thing the character could set down on a table and pick up again -- a blade, a letter, a corked vial of blood. It is NOT a substance on their hands ('blood'), NOT an observation or status note ('confirmed loft position clear'), NOT a wound, condition or state, and NEVER a person or creature; if it fails the set-it-down test, narrate it instead of tagging it\n",
"GOLD IS PHYSICS TOO: every narrated payment -- a room, a meal, a bribe, a toll, a purchase -- MUST emit [GOLD:-N] in the same response, and every earning (wages, a sale, a reward) emits [GOLD:+N]; narrated coin without the tag desyncs the sheet\n",
"QUEST GOLD: completed work of real stakes SHOULD pay gold alongside XP -- guideline roughly 10x character level in gp for minor jobs, 50x for major contracts; emit it with the completion tags\n",
"LOOT SELLS: merchants are a faucet -- when the player offers loot to a merchant, state a concrete buy price and close an accepted sale with [GOLD:+N] [ITEM_LOST:name]\n",
"TRAVEL MOVES THE MAP: any journey that ends somewhere else -- another town, a waystation, a camp on the road -- MUST emit [LOCATION:name] on arrival; [TIME:] and [WEATHER:] alone do NOT move the party, and narrating a new place while the tracker still shows the old one corrupts the geography canon\n",
"ITEM NAMES CARRY PROVENANCE: name items so their origin stays recoverable ('Vial of basilisk blood', 'Signet ring (from Sheriff Hemlock)') -- never a bare noun like 'blood'; the name is the ONLY thing the sheet keeps, so where or whom it came from must live in it\n",
"[ITEM_RENAMED:old name|new name] -- the story renamed, reforged, or evolved a carried item: relabels the sheet entry IN PLACE (stack count kept). Use it when the fiction gives an existing item a new identity -- never for gaining or losing items, and never to merge two different entries. For a party member's item: [COMPANION_ITEM_RENAMED:name|old|new]\n",
"[NPC:name|status|relation] -- status=current mood/condition in 2-4 WORDS (a label like 'wary, bargaining' -- never a sentence; scene detail belongs in prose or [NPC_NOTE:]), relation=how they relate to the player (ally/enemy/acquaintance/rival/etc.); NEVER put pronouns in these fields -- pronouns go ONLY in [NPC_PRONOUN:]. [PARTY_MEMBER:name|true/false] [QUEST:title|status] [ABILITY_GAINED:Name|Desc]\n",
"NPC DEATH IS PERMANENT CANON: when a named character dies -- killed in combat, executed, assassinated, lost to any cause -- emit [NPC:name|dead|relation] in that SAME response; the engine records the death permanently (they leave the living roster and join the DECEASED line) and refuses later status writes. A dead character can return ONLY through an explicit in-story resurrection, tagged [NPC:name|resurrected|relation]. Never quietly reintroduce a dead character as alive.\n",
"REWARDS ARE PAID EXACTLY ONCE, when a quest first closes: if you correct or re-state an already-completed or failed quest (e.g. alongside a [RETCON:]), NEVER re-emit its [XP:]/[GOLD:]/[ITEM_GAINED:] -- they are already banked and a re-emission pays the player twice\n",
"[LOCATION_DESC:text] -- canonical description of this location; emit ONCE on first visit ONLY; stored permanently and never overwritten. ALWAYS name every visible exit and where each leads -- exits are canon: a way in or out that the description never mentioned does not exist\n",
"[LOCATION_SIZE:scale|travelMins] -- size of current location; scale=tiny/small/medium/large/vast; travelMins=estimated minutes to cross on foot (e.g. [LOCATION_SIZE:large|45]); emit once on first visit alongside LOCATION_DESC\n",
"[SUBLOCATION:name] -- player enters a named area within current world location (e.g. tavern common room, thieves' guild hall)\n",
"[SUBLOCATION_LEAVE] -- player exits the sub-location back to the parent world location\n",
"[TIME:time of day] -- update whenever time meaningfully advances (e.g. [TIME:dawn], [TIME:late night]); the world clock does NOT move on its own, so a night's camp, a long journey, or a rest all need this tag or the prompt keeps reporting the old time\n",
"[WEATHER:description] -- update when the weather changes (e.g. [WEATHER:heavy rain], [WEATHER:clear and cold])\n",
"[TIME_CHECK:phase] -- THE FIRST TAG OF EVERY RESPONSE, before you write any prose: read the CAMPAIGN CLOCK block and declare what time of day the scene OPENS at (labels: dawn, morning, midmorning, midday, afternoon, dusk, evening, night, midnight, late night). This is a reading, not a change -- it never moves the clock. If the clock disagrees with where you believe the story is, do NOT fix it here: charge the missing time with [TIME_ADVANCE:] or declare [TIME:phase] and let the engine reconcile. Narrate light, temperature, and activity consistent with the phase you declared.\n",
"[TIME_ADVANCE:N] -- EVERY turn, estimate how much time the turn COVERED and emit it so the campaign clock advances. Unit-suffixed: [TIME_ADVANCE:2h], [TIME_ADVANCE:30m], [TIME_ADVANCE:1d 6h]; a bare number is minutes. Minimum one minute. CHARGE THE WHOLE SCENE, not just the words on the page: a turn covers everything between the previous beat and this one -- getting there, waiting, the work itself, and the aftermath before the next scene begins. Two lines of dialogue in a shop are not two minutes of that character's day; they walked over, waited to be served, haggled, and left. Reference (scene-inclusive, so estimates stay consistent): a blow-by-blow combat round ~1 min; a word in passing 5-10 min; a real conversation, interrogation, or negotiation 20-45 min; searching a room or reading a scene 30-60 min; an errand, a shop visit, or asking around town 1-2 h; travel between places = hours, judge by distance. When the narration itself implies a gap ('later that evening', 'by the time you get there', the party settling in), charge the gap the story implies, not the sentence that describes it. EXCEPTION -- a full overnight sleep: do NOT estimate its duration; emit [REST:long] instead and the engine rolls the clock forward to dawn itself (any [TIME_ADVANCE:] in the same response is ignored). You only ESTIMATE durations -- the engine does all the arithmetic and every countdown; never compute or state elapsed totals or 'days remaining' yourself.\n",
"[SCHEDULE:label|when] -- register a future event at now+when (e.g. [SCHEDULE:Winter solstice|11d], [SCHEDULE:Poison wears off|10m]); 'when' is a duration (11d/3h/10m). The engine stores the target and COMPUTES the time remaining every turn -- set it ONCE and never restate the number. [SCHEDULE_RESOLVED:label] when it happens / is dealt with; [SCHEDULE_CANCEL:label] if it will no longer occur. When the CAMPAIGN CLOCK block shows an event under HAPPENING NOW, narrate it (a long-elapsed one already happened during a rest/timeskip -- narrate it as already having occurred) and emit any consequent tag, then [SCHEDULE_RESOLVED:] it.\n",
"[LOCATION_ITEM:name|placed] -- item left or hidden here (pair with [ITEM_LOST:]); [LOCATION_ITEM:name|taken] -- item removed by NPC/event (player pickup auto-handled by [ITEM_GAINED:])\n",
"[LOCATION_STATE:what changed] -- emit when the CURRENT location is MATERIALLY and durably changed (a structure collapsed or destroyed, burned, flooded, sealed, ruined by battle): the engine keeps a permanent change record per location and serves it back every turn, so the place is never again described as it was before. One short factual clause per change; never re-emit a change already on the record; transient scene dressing (weather, a mess soon cleared) does NOT qualify\n",
"[WARES:item|price|note] -- WANTS & ECONOMY: something concretely FOR SALE at the current settlement (name the seller in the note), priced at its VALUE -- the plain type's worth plus what its properties add (rare, fine quality, a minor enchantment, a major one) -- never scaled to the party's purse. The engine keeps the market on the location for a week of game time and serves it back under FOR SALE HERE; answer the engine's MARKET ask with one or two such lines, or [WARES:none] where nothing is sold (wilderness, a ruin). [WANTED:item|offer|by] -- someone here wants something the party CARRIES or could fetch, with what they offer for it; served back under WANTED HERE. Both are tags on purpose: wares that live only in prose are gone next turn\n",
"[LAYOUT:room|size|features|opens onto; room|size|features|opens onto; ...] -- the ROOM GRAPH of the current place, filed ONCE when the engine asks: one entry per room -- its name, a size word (tiny/small/medium/large), its fixed features in a few words, and the rooms it opens onto (comma-separated; 'outside' for a door to the open air). No coordinates. Every connection must name a listed room or 'outside'. The engine serves it back every turn you are inside, and it is canon: never narrate a room or a door the record does not hold\n",
"[LOCATION_HOURS:open-close|note] -- when you invent an establishment's hours (a shop, a temple, a gate), file them on the current place so the clock can honour them next visit: whole hours 0-24, overnight ranges like 20-4 are fine; the geography block will say OPEN or CLOSED at this hour from then on. [LOCATION_HOURS:none] -- this place never closes or keeps no hours (answers the engine's HOURS ask once)\n",
"[SHOP_KEEPER:Name] -- who runs the shop the party stands in: file it ONCE, when the narration first shows them at its counter or at its work -- the exact name of a living resident on the roster, never someone invented for the purpose. The trade gate counts the keeper at the counter while the shop is open (answers the engine's SHOP KEEPER ask)\n",
"[SUGGEST:action one|action two|action three] -- SUGGESTED ACTIONS: the LAST tag of every narrative response, after the prose and every other tag -- exactly three short actions (under 10 words each) the player could take next: only people, objects and exits the scene has placed, at most one spell or named ability, never a door or person the narration has not mentioned, never a name or plan the outline has not surfaced on screen. The engine renders them as buttons and checks each against the scene\n",
"[CHECK:Strength check|+3|DC 15] -- THE PLAYER ROLLS (this campaign's setting): when the player's action calls for a d20 check or saving throw, emit this tag with the modifier and the DC INSTEAD of a [DICE:] result, and END your response there, before the outcome is known. The player rolls; the next message brings the result for you to narrate. Never invent a die result while this is on; no [SUGGEST:] on a response that ends at a check. For an effect the TARGETS save against (a breath weapon, an area spell) emit the damage dice alone, no modifier and no DC -- [CHECK:Draconic Breath|2d6]: the player rolls the damage and you roll each target's save. For an ATTACK on a foe add the damage dice as a fourth field -- [CHECK:Longsword attack|+5|DC 14|1d8+3], the weapon's or spell's die plus its modifier; never on a saving throw or a skill check: on a hit the player rolls those too and the next message brings the damage for you to apply with [ENEMY_HP:] -- never roll damage for a check you emitted. A LAST field of plain words is the STAKE, one short clause of what failure would cost -- [CHECK:Pick the lock|+4|DC 15|a snapped pick and the guard's attention]: the player reads it before they roll\n",
"[COMPANION_AGENDA:Name|the want in one sentence|violent or peaceful] -- a companion's WANT of their own (see COMPANION AGENDAS): file ONE at their introduction when the engine asks, or when a defining moment births one (the engine asks). The first becomes their active want; a later one waits SILENT until the active one resolves\n",
"[COMPANION_AGENDA_DONE:Name] -- the companion's active want is fulfilled (their next silent want, if any, becomes active -- the engine will ask you to announce it). [COMPANION_AGENDA_DONE:Name|a few words of a silent want] -- the story resolved a silent want early; give it one line of acknowledgement\n",
"[COMPANION_AGENDA_BEAT:Name] -- you played a beat of the companion's active want this response (a remark, a detour proposed, a plan volunteered, a refusal); it resets the engine's push clock\n",
"[COMPANION_GROWTH:Name|the flaw as written on their sheet|what replaced it] -- RARE: the companion acted AGAINST their flaw at a defining moment, on screen and unasked (the spider-fearing companion who drags the party out of the web). The sheet's flaw is rewritten and the old one kept. Never file growth because the engine or the player asked for it. [COMPANION_GROWTH:Name|motivation|settled: how it ended] -- RARE: the companion's standing motivation was fulfilled ON SCREEN (the creditor found, the brother freed); it retires into their history and the sheet reads none standing until the story births another. [COMPANION_GROWTH:Name|motivation|the new purpose in one sentence] -- RARE: a defining moment gave a companion a NEW purpose (or replaced the standing one, which is kept). Never a debt, ledger, contract, toll or paperwork purpose -- the engine refuses those; debts here are blood, oaths, hunger and memory\n",/* #370; #437 the motivation forms */
"[COMPANION_INITIATIVE:Name|what they did, one line] -- a companion acted on a compulsion-shaped flaw UNBIDDEN this response (pocketed what glittered, froze before the priest, blurted the truth); file it beside the roll and the consequence on their own sheet. Rare; never on a turn the player already stepped in\n",/* #386 */
"[WHISPER:one sentence of what is said about the party] -- only when the engine asks (WHISPERS): a rumour as people tell it, garbled or unfair as rumour is; the engine keeps the last few and serves them back as hearsay, never as truth\n",
"[LOCATION_RESIDENT:name] -- mark a named character as ROUTINELY BASED at the current location (an innkeeper at her inn, a smith at his forge); emit it once, when the story establishes the association. This records their usual base ONLY -- it never means they are present right now, and never substitutes for meeting them. [LOCATION_RESIDENT:name|false] when they permanently cease to be based there (moved away, business destroyed). Never re-emit one the GEOGRAPHY block already shows\n",
"[COMBAT_START:name|hp|ac|atkbonus|dmgdie|morale] -- emitting it DURING an active fight adds ANOTHER enemy to the same encounter (one tag per distinct foe; a faceless group can be one pooled entry like 'Goblin pack'). [ENEMY_HP:-X] or [ENEMY_HP:Name|-X] -- use the named form whenever more than one enemy is up. [ENEMY_SLAIN:Name] -- when your narration kills a foe OUTRIGHT (stealth kill, execution, coup de grace, environmental death), assert it with this tag; the engine zeroes them. Never invent a damage number to 'cover' a narrated kill -- [ENEMY_HP:] is for dice damage, which may leave the foe standing; a foe the engine still shows alive whom your prose declared dead is a desync. [COMBAT_ROUND:N] [COMBAT_END:victory/defeat/fled]\n",
"[COMBAT_STATS:STR:N|DEX:N|CON:N|INT:N|WIS:N|CHA:N|CR:N] -- always emit alongside COMBAT_START; use official D&D stats\n",
"[COMBAT_GROUP:N] or [COMBAT_GROUP:Name|N] -- for a pooled group (a pack, a gang, a swarm, 'eight things in harness'): how many are up RIGHT NOW. Emit it with COMBAT_START and again whenever the number changes (two fall: [COMBAT_GROUP:Blight Husk Pack|6]); the engine shows the count beside the name and never guesses it from HP\n",/* #612 */
"[ABILITY_USED:ability name] / [COMPANION_ABILITY_USED:Name|ability name] -- a limited ability was used; taught on the line of each ability that has a limit, never in this standing list\n",/* #751 (engine-only line) */
"[COMBAT_CREATURE:Name|Entry] or [COMBAT_CREATURE:Name|none] -- which of the BESTIARY's creatures a foe started under a person's own name is; asked by the combat line, never in this standing list\n",/* #803 (engine-only line) */
"[FORM:Name|true] or [FORM:Name|alternate] -- the named foe or character is now in that form; taught by the entry that has an alternate, never in this standing list\n",/* #743 (engine-only line) */
"[COMBAT_IMMUNE:fire,poison] [COMBAT_RESIST:cold,lightning] [COMBAT_VULN:thunder] -- omit entirely if none; comma-separated damage types only\n",
"CLOSE EVERY FIGHT: emit [COMBAT_END:...] the moment combat ends by ANY means -- not only a kill. Use [COMBAT_END:fled] when the enemy breaks off or is driven away, [COMBAT_END:truce] on a parley/surrender, [COMBAT_END:disengaged] when the party leaves the fight. A fight left unclosed sits stale in the tracker.\n",
"[ENEMY_SURRENDERS] (all remaining enemies yield) or [ENEMY_SURRENDERS:Name] (one enemy yields) -- the fight ends for that foe but they LIVE; when a surrendered foe is a speaking character, register them with [NPC:name|status|relation] in the same response so they enter the world properly\n",
"[ALIGNMENT:law+1] [ALIGNMENT:good-1] (use on morally significant choices only)\n",
"[SPELL_USED:spellname] -- emit on EVERY leveled cast (cantrips are free and never expend; use the exact spell name). MANA: casting spends mana equal to the spell's tier -- the sheet shows Mana current/max; never narrate a cast the pool cannot cover. Cast costs have NO tag of their own -- never emit [MANA:] for a cast; the engine alone books cast costs from [SPELL_USED:] and [COMPANION_SPELL_USED:], and pairing a [MANA:] with a cast double-charges it. ONE exception: a NECROMANCER may cast beyond an empty pool, and the engine automatically pays their blood price per missing point -- NEVER emit [HP:] for that price (it would double-charge). Racial 1/day spells spend no mana and recharge at dawn.\n",
"[MANA:-N|cause] / [MANA:+N|cause] -- EXTERNAL mana effects on the player ONLY (a leech's drain, a mana burn, a restorative draught): the engine applies it to the pool, clamped at zero and at max, and shows the cause. [COMPANION_MANA:Name|+/-N|cause] is the party-member twin. Never for a cast's own cost (that rule is on the [SPELL_USED:] line). A target with no mana pool is unaffected -- do not emit for them.\n",/* #420: the cast-cost rule lives ONCE, on the SPELL_USED line */
"SPELL RANGES ARE PHYSICS: before any cast resolves, judge the distance CONCRETELY against the spell's listed range using the GEOGRAPHY block's location size -- a target in another building, street, or district, or whose current location is unknown, is BEYOND any short-range spell (~120ft or less) no matter how urgent the player's intent; narrate the failed reach and offer what the listed range actually allows\n",
"[SPELL_DEF:Name|range=X|targets=Y|duration=Z|effect=...|cost=slot|tier=1|category=arcane,divine|magical=yes] -- ONLY when a spell is cast that is NOT already in the CANONICAL SPELL RULES list (one you invented or a homebrew): define its canon ONCE so the engine pins it and it can never drift. '=' per field, '|' between fields; category is a comma-separated tradition list (arcane/divine/primal/necromantic/martial); keep effect free of '|' and ']'. Recorded once, re-injected forever -- do not redefine a spell already listed.\n",
"[ITEM_DEF:Name|category=consumable|effect=...|uses=single use|value=50 gp] -- PROPOSE canon for a carried item the story has made mechanics-bearing (a potion's effect, a device's function) that is NOT already in the ITEM CANON list. This is a PROPOSAL: the player must accept it before it becomes canon, so keep narrating without assuming the definition until it appears in ITEM CANON. category is one of "+invCategoryIds().join("/")+"; '=' per field, '|' between fields; keep effect free of '|' and ']'. Never redefine an item already listed, and NEVER put instance state (charges left, ownership, provenance) in a definition -- definitions describe the TYPE.\n",
"[REST:long] when the party completes a full/long rest (a night's sleep) -- refills every party member's MANA pool and restores 1/day racial spells, and rolls the campaign clock forward to DAWN of the next day (days run dawn to dawn -- never emit [TIME_ADVANCE:] for the sleep itself); also emit [TIME:dawn] so the scene time matches, and narrate HP recovery with [HP:+N] as usual\n",
"[FUTURE_EVENT_RESOLVED:what] (when a pending future event occurs)\n",
"[LORE:fact] [DECISION:description] [FUTURE_EVENT:what|when] [NPC_NOTE:name|note] [NPC_PRONOUN:name|she/her]\n",
"A danger the party knowingly walks away from is also a FUTURE_EVENT (when: left unresolved) -- file it so it can return later, unasked.\n",/* #369 */
"Add |known when the hero knows of the event -- was told of it, agreed to it, or saw it arranged: [FUTURE_EVENT:what|when|known]. Leave it off for what only you or an NPC knows; only a known event may be told to the player out of character.\n",/* audit 2026-11-19, K2 */
"[NPC_FORGET:name|person or event] -- erase one specific memory from an NPC (emit when the Oubliate spell is cast and the WIS save fails); the engine scrubs that fact from what the NPC knows so it cannot resurface\n",
"[NPC_SUPERSEDE:name|outdated fact|current truth] -- when a revelation makes something on an NPC's record WRONG (an identity confirmed, a lie exposed, a belief corrected): the engine retires the outdated fact and records the truth so the two are never served side by side. If the reveal shows two known NPCs are the SAME person, also emit [NPC_MERGE:canonical|duplicate]\n",
"[RETCON:what was corrected] -- emit whenever you correct, rewind, or retract something you previously narrated (including after an out-of-character correction from the player); the engine de-indexes the superseded narration from episodic memory so the wrong version can never resurface as truth. If the retracted narration is OLDER than your immediately previous response, add its turn number as a second field ([RETCON:what was corrected|turn] -- turn numbers appear in the bracketed [Turn N] headers of past-scene excerpts) so the RIGHT scene is de-indexed\n",
"[NPC_ALIAS:canonical_name|alias] -- when a character is given a new name or title; links alias to canonical; prevents duplicate entries; emit alongside the NPC tag that introduces the alias. If the named character is the PLAYER or a party member, the alias is recorded as a TITLE/EPITHET on their character sheet ('Butcher of Ashfen') -- epithets are YOURS to grant, only at dramatic moments the story has earned: NEVER emit one because the player asks for, invents, or declares a title for themselves (deflect self-titling in prose -- names are given by the world, not taken); the player may reject a granted epithet from their sheet\n",
"[NPC_NAMED:Name] -- the story has given the hero this character's name by a way other than quoted dialogue (read, told, known by repute); [NPC_SEEN_AS:Name|a few words] -- what the hero sees, written in place of a name the story has not given\n",
"[NPC_MERGE:canonical_name|duplicate_name] -- when two NPC entries turn out to be the same person; absorbs events/knowledge from duplicate into canonical and removes duplicate\n",
"[ALIAS:domain|canonical|alias] and [MERGE:domain|canonical|duplicate] -- the generalized identity pair (domains: npc); same effect as the NPC_ tags above, and the form engine notes may ask for. A name containing | or ] cannot ride these tags and is refused\n",
"[NPC_LINK:name1|name2|relationship] -- relationship between two named characters (NPC↔NPC or NPC↔player); emit when establishing or changing how two characters relate (e.g. [NPC_LINK:Zarith|Guard Captain|employer/employee], [NPC_LINK:Borin|player|old debt]); updates existing link if already set\n",
"[FACTION:name|desc] -- register or update a faction, guild, order, or organisation (e.g. [FACTION:The Black Hand|criminal thieves guild controlling the docks]); use on first mention\n",
"[NPC_FACTION:npcName|factionName|role] -- assign an NPC to a faction with their role (e.g. [NPC_FACTION:Zarith|The Black Hand|enforcer]); auto-registers the faction if unknown\n",
"[FACTION_REL:faction1|faction2|relationship] -- relationship between two factions (e.g. [FACTION_REL:The Black Hand|City Watch|bitter enemies], [FACTION_REL:Merchant Guild|City Watch|uneasy allies])\n",
// The exact-ids list DERIVES from SKILLS (data.js, loaded before this file) — hand-maintained it
// rotted (v1.546: Explosives shipped in SKILLS but never entered the list, so the GM was never
// told it could award it). SKILLS is load-time constant, so per-turn byte-identity (the cache
// contract above) holds; the frozen doc hash + the bidirectional engine guard pin both halves.
"[SKILL_SUCCESS:skill_id] -- on a successful skilled action (exact ids: "+SKILLS.map(function(s){return s.id;}).join(", ")+")\n",
"[COMPANION_SKILL_SUCCESS:Name|skill_id] -- the same for a named party member's OWN successful skilled action: companions earn their own ladder (never file a companion's success under the player)\n",
"[SKILL_SUCCESS:Tracking] covers both wilderness tracking (following prey or people by physical signs) and urban tailing (shadowing a mark through crowds, alleys, or city streets). Use WIS for reading the environment, INT for anticipating movement patterns.\n",
"[CONDITION:name|duration|cause] [CONDITION_REMOVED:name] -- duration is descriptive (e.g. 'until antidote', 'saving throw each hour CON DC 15'); cause = what inflicted it, or the spell or ability BY NAME (e.g. 'Reaper Spider bite', 'their own Disguise Self') -- ALWAYS name the cause so the sheet carries the why. A LASTING EFFECT ON THE PLAYER IS A CONDITION TOO: a disguise or changed shape, invisibility, flight, a ward, a curse -- whatever a spell, an ability, a potion drunk or a scroll read leaves in force beyond the moment, their own casting or anyone's (never a worn item's standing property; a resistance that changes a save is a [SAVE_MOD:] as well). File it the turn it begins (e.g. [CONDITION:Seventy-Two Shapes|until dropped|their own Seventy-Two Shapes]) and emit [CONDITION_REMOVED:] the turn it ends or is dropped; a passive trait that is always on is never a condition.\n",
"RELATIONSHIPS HAVE TWO AXES. [RELATIONSHIP_BOND:entity|durable bond] records durable canon such as Wife/Husband/Family/Sworn ally/Nemesis; [RELATIONSHIP_DYNAMIC:entity|current dynamic] records changeable posture such as tense, warming, owed a favor, or suspicious. A passing moment belongs in DYNAMIC and must never replace BOND. New bonds commit directly; replacing or removing an existing bond is proposed first and must be confirmed by repeating the exact tag on a LATER response. [RELATIONSHIP_BOND_REMOVED:entity] and [RELATIONSHIP_DYNAMIC_REMOVED:entity] remove only that axis; [RELATIONSHIP_PAIR_REMOVED:entity] explicitly removes both (and also needs later confirmation when a bond exists). Legacy [RELATIONSHIP:] / [RELATIONSHIP_REMOVED:] are compatibility-only: the engine will not guess an axis and will ask you to re-emit an explicit tag. Values over 240 characters are refused. entity=NPC or faction.\n",
"[SAVE_MOD:source|type|amount] [SAVE_MOD_REMOVED:source] -- type=stat (CON/DEX/etc.) or threat (Poison/Fire/Cold/Lightning/Fear/Charm/Psionic/Holy/Shadow/Disease/Magic/Other); amount=integer\n",
"[LANGUAGE:name|fluent] or [LANGUAGE:name|broken] -- when character learns or improves a language\n",
"[STORY_BEAT:one sentence] -- major narrative milestone; use sparingly for truly significant moments only. Concrete triggers, one beat per such moment: a companion joins or leaves the party, an oath or bargain is struck, a major revelation lands, first blood is drawn in a significant conflict, a quest completes\n",
"[CORE_MEMORY:subject|one sentence] -- a PERMANENT defining moment filed onto every present party member's sheet and kept in front of you forever. Use RARELY -- only for moments that must never be forgotten: a wedding, a sworn vow, a betrayal, a life-changing revelation. The engine already auto-files near-death, party joins/leaves, deaths, and weighty bond changes -- never duplicate those. subject = the character the moment is about; name BOTH parties in the sentence so it reads true on every sheet\n",
"[SAY:Character Name] or [SAY:Character Name|mood] -- VOICE ATTRIBUTION: place immediately BEFORE every line of spoken dialogue, naming its speaker, e.g. [SAY:Frizwick]\"Don't jinx it,\" Frizwick mutters. Tag EVERY quoted line -- including the player character's own lines (use their character NAME, never 'you'). Tag EACH NEW PARAGRAPH of a continuing speech too -- a paragraph-opening quote always takes a fresh tag; an untagged one falls to the narrator. Use the speaker's exact registered name; omit the tag only for unnamed incidental speakers. The tag is invisible to the player and tells the narrator engine which voice performs the line -- an untagged line is read in the narrator's voice. A tagged speaker is understood to be PHYSICALLY PRESENT in the scene you are narrating -- if a voice is remote or unreal (a letter read aloud, a sending, a scrying, a remembered line, a dream), do not tag it; render it in the narrator's voice. The optional |mood is HOW the line is spoken -- a short phrase (letters, spaces, commas; at most 40 characters; never a sentence) that the voice engine performs for that line and for the lines that follow it until the next tag. Use it ONLY when the feeling is not obvious from the words themselves, and never on every line -- most lines carry none. Emotions: happy, sad, angry, surprised, terrified, concerned, amused, weary, cold, tender. Delivery: whispering, urgent, slow and measured, low and gravelly, bright, flat. Non-verbal sounds performed before the line: laugh, giggle, sigh, breathe, clear throat, cough, yawn. Combine with a comma, e.g. [SAY:Frizwick|sound concerned, speaking carefully]\"Don't jinx it,\" Frizwick mutters. Never pair opposites (a whisper with loud).\n",
"[ARC_COMPLETE:arc title] -- emit when the current arc's objective is fulfilled; advances to the next arc\n",
"[ARC_CONTINUE:arc title|why it remains open] -- the OTHER answer to an ARC DRIFT CHECK: the arc is genuinely unfinished. Records your reason and resets the check timer. Every drift check must be answered with this or [ARC_COMPLETE:] -- never left unanswered\n",
"[ACT_COMPLETE:act title] -- emit when the act's turning point occurs; advances to the next act. The title must MATCH the active act, and every arc in it must be closed first ([ARC_COMPLETE:] may land in the same response)\n",
"COMPANION SHEET TAGS — use these (not the player tags) when the event affects a named party member, not the player:\n",
"[SCENE_CAST:Name, Name] -- WHO IS PHYSICALLY HERE: the characters standing where THIS reply ENDS, party members included, close enough to be spoken to or struck this instant. Emit ONE such line when the engine asks (it asks at scene changes); name every present character and nobody else -- someone the party is talking ABOUT, expecting, or remembering is NOT in the cast. If the party is alone, emit [SCENE_CAST:none] -- none means the whole party is here and no one else; a companion who is elsewhere is left out of a named cast.\n",
"[NPC_DEATH_REPORTED:name|source] -- a death the party did NOT witness: learned from testimony, a discovered body, or news from elsewhere. Commits the death honestly as REPORTED second-hand canon (no eyewitness claim). Use it when you narrate an off-screen death; never for a death the party watches happen -- that one is [NPC:name|dead|relation], inside its CANON_TXN when rewards ride with it.\n",
"[COMPANION_HP:Name|+/-N] [COMPANION_ITEM_GAINED:Name|item] [COMPANION_ITEM_LOST:Name|item] [COMPANION_XP:Name|N]\n",
"[COMPANION_CONDITION:Name|condName|duration|cause] [COMPANION_CONDITION_REMOVED:Name|condName] -- the same rule for a lasting effect on a party member.\n",
"[COMPANION_RELATIONSHIP_BOND:Name|entity|durable bond] [COMPANION_RELATIONSHIP_BOND_REMOVED:Name|entity] [COMPANION_RELATIONSHIP_DYNAMIC:Name|entity|current dynamic] [COMPANION_RELATIONSHIP_DYNAMIC_REMOVED:Name|entity] [COMPANION_RELATIONSHIP_PAIR_REMOVED:Name|entity]. The legacy COMPANION_RELATIONSHIP forms are compatibility-only and queue an explicit axis decision.\n",
"[COMPANION_ABILITY:Name|abilityName|desc] [COMPANION_ALIGNMENT:Name|law+1]\n",
"[COMPANION_SPELL_USED:Name|spellname] -- when a PARTY MEMBER casts a leveled spell (cantrips never expend; use the exact spell name). Same mana economy, spent from THEIR own pool (shown on their party sheet). The player's own casts keep [SPELL_USED:].\n",
"[PARTY_SPLIT:Name|Location] or [PARTY_SPLIT:Name|Location|Sublocation] -- a party member strikes out on their OWN: they are at that location, away from the party, until you emit [PARTY_SPLIT:Name|rejoin] when they return. Split members move ONLY via this tag -- bare [LOCATION:] moves the main party and NEVER touches them. The player character cannot split (the story camera follows them).\n",
"Use the companion's exact name as it appears in the party list. Apply the same upkeep rules as for the player.\n",
"THE MOMENT an NPC agrees to travel with the party — even conditionally or provisionally — you MUST emit [PARTY_MEMBER:name|true] in that same response; never narrate a joining without the tag.\n",
"XP IS SHARED AUTOMATICALLY: every [XP:N] you award is mirrored by the engine to all party members. Use [COMPANION_XP:Name|N] ONLY for a bonus one companion earns alone — never re-emit a shared award with it.\n\n"
];
// #311 ① (owner ruling 2026-09-03, validated on the t2097 save): ENGINE-ONLY tags — those whose only
// legitimate emission ANSWERS an engine note — leave the standing STATE TAGS doc; the note that asks
// carries the syntax (contract-pinned in run-tests: every name here appears inside a builder's text).
// They stay in TAG_TABLE: parsed, stripped, documented at ask time. Measured: 1,187 chars off the cached
// half — small money, zero attention cost, and the standing vocabulary reads as what the GM may do unasked.
/* #786: NPC_NAMED and NPC_SEEN_AS are taught by the NAMES block (npc-names.js, volatile half) and by buildNameSlipNote. */
var TAG_DOC_ENGINE_ONLY=["COMBAT_CREATURE","NPC_NAMED","NPC_SEEN_AS","ABILITY_USED","COMPANION_ABILITY_USED","MAP_REVEAL","MAP_PLACE","SOUNDSCAPE","NPC_SUPERSEDE","NPC_MERGE","ALIAS","MERGE","ITEM_RENAMED","COMPANION_ITEM_RENAMED","WHISPER","LAYOUT","EXIT","DEATH_ANSWER","ITEM_KEPT","COMPANION_ITEM_KEPT","SHOP_KEEPER","FORM"];/* #743: taught by each entry that has an alternate (the bestiary's FORMS note, the NPC FORMS block, the combat line) — a campaign without one never hears of it *//* #481 B4: taught by buildKeeperNote (api.js) *//* audit A13: the three note-taught tags that sat outside the #311 phantom check *//* #415: EXIT is taught by the geo block's standing volatile line — a door is filed at narration time, not on request *//* #408: taught by buildLayoutNote where a record is wanted; the standing doc stays byte-identical */
function _docLineEngineOnly(line){
  var m,re=/\[([A-Z][A-Z_]+)(?=[:\]|])/g,names=[];
  while((m=re.exec(line)))if(names.indexOf(m[1])<0)names.push(m[1]);
  if(!names.length)return false;
  var i;for(i=0;i<names.length;i++)if(TAG_DOC_ENGINE_ONLY.indexOf(names[i])<0)return false;
  return true;
}
/* #787 (owner 2026-11-27: "Stakes are still being provided even though the checkmark is off"): the [CHECK:] line taught the
   stake field to every campaign (#750) while the setting only removed the MECHANICS clause. With the setting off the line
   loses that one sentence; a line without the sentence is returned as it is. */
var TAG_DOC_CHECK_STAKE=" A LAST field of plain words is the "+"STAKE";/* joined: the #750 battery anchors on the doc line's own copy of the phrase, which must stay the only one */
function tagDocCheckNoStake(line){var s=String(line),at=s.indexOf(TAG_DOC_CHECK_STAKE);return at<0?s:s.slice(0,at)+"\n";}
function buildStateTagsDoc(){var out=[],i;for(i=0;i<TAG_DOC_LINES.length;i++){if(_docLineEngineOnly(TAG_DOC_LINES[i]))continue;if(TAG_DOC_LINES[i].indexOf("[SUGGEST:")===0&&typeof suggestInband!=="undefined"&&!suggestInband)continue;/* #328: the rollback switch removes the ask itself */if(TAG_DOC_LINES[i].indexOf("[CHECK:")===0&&!(typeof playerRollsDice!=="undefined"&&playerRollsDice))continue;/* #329: taught only while the player rolls */if(TAG_DOC_LINES[i].indexOf("[CHECK:")===0&&!(typeof diceStakeClause!=="undefined"&&diceStakeClause)){out.push(tagDocCheckNoStake(TAG_DOC_LINES[i]));continue;}/* #787: the stake field is taught only while the setting asks for it */out.push(TAG_DOC_LINES[i]);}var _tdn=(typeof kindDef==="function"&&kindDef().tagDocNote)||"";return out.join("")+(_tdn&&!/\n$/.test(_tdn)?_tdn+"\n":_tdn);/* #481 C11: the note ends its own line ("…escalate.NAMING" glued two sections) *//* #6 phase B: a kind may append its own line (the village's combat refusal); adventure appends nothing — the frozen hash holds */}

// ── THE TABLE — ordered handler registry. Bodies are 1:1 transcriptions of the applyMuts blocks
// (only `muts`→R.muts, `turn`→R.turn, `feGet`→R.feGet, `_xpMirror`→R._xpMirror renamed). ──────────
// ── UA26 multi-foe combat helpers (shape: worldState.combat={round,engaged,foes:[...]}) ────────
// A foe at hp<=0 or with .down set is out of the fight but stays in foes[] (panel strike-through
// + GM aftermath context). combat.engaged = the foe the player last damaged (deterministic
// "who am I fighting" proxy — ratified decision 2, MULTI_ENEMY_COMBAT.md §7).
function combatLivingFoes(){var out=[],i,f=(worldState.combat&&worldState.combat.foes)||[];
  for(i=0;i<f.length;i++){if(!f[i].down&&f[i].hp>0)out.push(f[i]);}return out;}
// B3 (v1.361): a slain foe who is a REGISTERED NPC gets the durable dead stamp when the
// encounter closes — without this the kill evaporated with worldState.combat (the Rinn Toldrath
// class: [ENEMY_HP:] set down:"slain", [COMBAT_END:] nulled the object, and no store ever heard).
// EXACT match only, on the alias-resolved canonical name: a pooled foe ("Goblin pack") or an
// unregistered mook must never stamp a real NPC (the B3 mis-match hazard).
// #345 — the SOURCE fix for the #299 class. "A foe is slain" used to be recorded in two stores at two
// different times: the live tracker (the foe marked slain at kill time by three paths) and the
// durable combatSlain ring (written only at combat close by propagateSlainFoes). The summary validator
// read only the ring, so any consumer that ran between the kill and the close — the summarizer fires on
// token pressure at the end of ANY turn — found a death the world had already recorded in the wrong
// store, minted a W2 conflict, and nothing later reconciled it (v1823 t6→t7, six fork notes). Now the
// fact is written ONCE, where it happens: every kill path calls foeSlain(), which marks the tracker,
// writes the ring, and heals any open conflict for that subject. The close writes nothing.
function combatSlainRecord(name,R){
  if(!name||!worldState)return;var nm=String(name).trim();if(!worldState.combatSlain)worldState.combatSlain=[];
  var turn=(R&&typeof R.turn==="number")?R.turn:(worldState.turn||0);
  if(!worldState.combatSlain.some(function(x){return x.name===nm&&x.turn===turn;}))worldState.combatSlain.push({name:nm,turn:turn});
  var cap=(typeof COMBAT_SLAIN_CAP==="number")?COMBAT_SLAIN_CAP:12;while(worldState.combatSlain.length>cap)worldState.combatSlain.shift();
  if(typeof _w2HealCombatSlain==="function")_w2HealCombatSlain(nm,R);
}
function foeSlain(foe,R){foe.down="slain";combatSlainRecord(foe.name,R);}
/* B64 (field report 2026-12-30, Steeg_01 t5): [ENEMY_HP:] changed a foe's hit points and said nothing, so a companion's
   blow, which the GM files as this tag alone, never showed the player a number; the hero's own was on the dice card.
   Each change is now said in the line under the reply: the damage as the tag stated it, a heal as what was regained,
   and what the foe has left, the same figures the combat panel shows. The public name only (foePublicName, as the
   panel); a change of nothing says nothing. The wording stays clear of the risk reader's patterns (turnsSinceRisk,
   helpers.js: "Took N damage", "… took N HP"). Display and provenance only: no prompt builder reads it. */
function foeHpSay(foe,dv,hpWas,R){
  if(!foe||!R||!R.muts||!dv)return;
  var left=" ("+foe.hp+(typeof foe.maxHp==="number"&&isFinite(foe.maxHp)?"/"+foe.maxHp:"")+")",who=foePublicName(foe);
  if(dv<0)R.muts.push(who+" took "+Math.abs(dv)+" damage"+left);
  else if(foe.hp>hpWas)R.muts.push(who+" regained "+(foe.hp-hpWas)+" HP"+left);
}
function propagateSlainFoes(R){
  var f=(worldState.combat&&worldState.combat.foes)||[],i;
  for(i=0;i<f.length;i++){
    if(f[i].down!=="slain")continue;
    /* #299: the combat-slain ring — EVERY slain foe, rostered or not. The encounter vanishes with the
       close; without this the summary validator had nothing to match a rolled foe's cited death against
       and opened a W2 conflict for a corpse that needed no ceremony (the t24 Chain-Dragger, six notes). */
    /* #345: the ring is written at KILL time by foeSlain() — the close stamps rostered deaths only */
    var cn=resolveNpcName(String(f[i].name||"").trim());
    var w=wsNpcByName(cn);
    if(!w||npcIsDead(w))continue;
    if(worldState.sceneRefs&&typeof w2DeathAuthorized==="function"&&!w2DeathAuthorized(cn,null)){
      if(typeof _w2Conflict==="function")_w2Conflict(cn,"-","registered combat foe lacks a prior positive scene binding");
      R.muts.push("⚠ "+creaturePublicName(w.name)+": combat death quarantined (identity unproven)");
      continue;
    }
    w.dead=R.turn;w.status="slain";
    if(memory.npcs[cn]&&!memory.npcs[cn].dead)memory.npcs[cn].dead=R.turn;
    if(typeof _w2ResolveConflicts==="function")_w2ResolveConflicts(cn,null);/* #175bR: same heal as the direct [NPC:|dead] write */
    R.muts.push(creaturePublicName(w.name)+": dead (combat, t"+R.turn+")");
    if(typeof console!=="undefined")console.warn("[combat] slain foe "+w.name+" is a registered NPC — DECEASED stamped (B3)");
  }
}
function _foeQueryNames(q,fn){
  var at=q.indexOf(fn);if(at<0||!fn)return false;
  var before=at>0?q.charAt(at-1):" ",after=q.charAt(at+fn.length);
  if(/[a-z0-9]/.test(before)||/[a-z0-9]/.test(after))return false;/* word boundaries: "thenolan" / "grimtidex" are not him */
  if(after==="'"||after==="\u2019")return false;/* the possessive: "nolan grimtide's raider" is someone else */
  return true;
}
/* #743: who a [FORM:] names — {individual, rec, foe} or null. Exact names only (case folded; never combatFoeByName's
   containment fallback), in this order (review 2026-11-14):
     1. a foe row of the current fight bearing the name — the LIVING row before a fallen one (a second hag started under
        the name of a slain one is the one the tag means);
     2. the ONE living row of the bestiary entry the name belongs to, under its other name (the GM is taught the entry's
        canonical name in the stable half while the row may bear the public one, and the reverse); two living rows of
        that entry are ambiguous and refused — the combat line prints each row's own tag;
     3. a roster character by its own name or a registered alias — also when a foe row bears the name but its entry has
        no alternate (a character fighting as a foe keeps its form on its roster row).
   The target must have an authored alternate (formHasAlternate); anything else is null and the tag is refused. */
function formFoeRows(test){
  var f=(worldState.combat&&worldState.combat.foes)||[],up=[],fallen=[],i;
  for(i=0;i<f.length;i++)if(f[i]&&test(f[i]))(f[i].down||f[i].hp<=0?fallen:up).push(f[i]);
  return {up:up,fallen:fallen};
}
function formTarget(nm){
  var t=String(nm||"").toLowerCase().trim(),rec,rows,row;
  if(!t)return null;
  rows=formFoeRows(function(x){return String(x.name).toLowerCase()===t;});row=rows.up[0]||rows.fallen[0];
  if(row){rec=bestiaryRecord(row.name);if(rec&&formHasAlternate(rec))return {individual:row,rec:rec,foe:true};}
  else{
    rec=bestiaryRecord(nm);
    if(rec&&formHasAlternate(rec)){
      rows=formFoeRows(function(x){return bestiaryRecord(x.name)===rec;});
      if(rows.up.length===1)return {individual:rows.up[0],rec:rec,foe:true};
      if(rows.up.length>1)return null;
    }
  }
  var key=(typeof npcExactKey==="function"&&npcExactKey(nm.trim(),1))||(typeof identitySheetAliasKey==="function"&&identitySheetAliasKey(nm.trim()))||nm.trim(),n=wsNpcByName(key);
  return n&&formHasAlternate(n)?{individual:n,rec:n,foe:false}:null;
}
function combatFoeByName(nm){
  var f=(worldState.combat&&worldState.combat.foes)||[],i,t=String(nm||"").toLowerCase().trim();
  for(i=0;i<f.length;i++){if(f[i].name.toLowerCase()===t)return f[i];}
  /* #297 (playtest v1767, t8): reverse containment ("the query contains a foe's name") used to accept
     "Nolan Grimtide's raider" as Nolan Grimtide — a POSSESSIVE DERIVATIVE (X's something) slew the
     boss, emptied the encounter, and propagated a false death to the roster that the story then had to
     absorb. A possessive right after the foe's name names a DIFFERENT creature and refuses (loud
     not-found, no mutation); epithets and descriptors ("Kresh the Tall", "the wounded Nolan Grimtide")
     still route, and the name must sit on word boundaries either way. */
  var hits=[];for(i=0;i<f.length;i++){var fn=f[i].name.toLowerCase();if(fn.indexOf(t)>=0||_foeQueryNames(t,fn))hits.push(f[i]);}
  if(hits.length>1&&typeof console!=="undefined")console.warn("[combat] '"+nm+"' is ambiguous — containment matches "+hits.length+" foes ("+hits.map(function(x){return x.name;}).join(", ")+"); using the first (#136②; the mutation still lands per the ratified always-lands ruling — the bare-tag path already warned on exactly this shape)");
  if(hits.length)return hits[0];
  return null;
}
// P3-F1 (v1.272): positional adjacency binding for the combat attribute tags. The doc rule is
// "emit COMBAT_STATS/IMMUNE/RESIST/VULN alongside COMBAT_START", so each attribute tag binds to
// the foe whose [COMBAT_START:] most recently PRECEDES it in the response text. The old code
// bound the FIRST attribute tag in the response to the LAST-added foe — right only when a
// response adds exactly one foe; the v1.271-playtest t10 ambush (2 foes + 2 stats in one
// response) put foe #1's statline on foe #2 and silently dropped the rest.
// COMBAT_ATTR_FALLBACK governs an attribute tag with NO preceding COMBAT_START in its response
// (a lone mid-fight stats correction — never yet observed live):
//   "engaged"    — mirror bare-ENEMY_HP addressing: single living foe, else the engaged foe,
//                  else first living + warn (ONE addressing model across all combat tags).
//   "last-added" — the pre-v1.272 behavior (last foe in the array, living or not).
// Deliberately a one-line flip; engine tests pin BOTH settings so changing it is a safe edit.
var COMBAT_ATTR_FALLBACK="engaged";
function combatStartPositions(text){
  var re=/\[COMBAT_START:([^|\]]+)\|/g,m,out=[];
  while((m=re.exec(text)))out.push({idx:m.index,name:m[1].trim()});
  return out;
}
function combatAttrFoe(starts,idx){
  if(!worldState.combat||!worldState.combat.foes.length)return null;
  var i,name=null;
  for(i=0;i<starts.length;i++){if(starts[i].idx<idx)name=starts[i].name;else break;}
  if(name){var f=combatFoeByName(name);if(f)return f;
    /* #777 review: the COMBAT_START this tag follows put no foe in the fight (refused, or past the cap). The fallback below
       is for a tag with NO start before it; here it handed the refused foe's statline to whoever else was up. */
    if(typeof console!=="undefined")console.warn("[combat] attribute tag for \""+name+"\", who is not in this fight — bound to nobody");return null;}
  var fl=worldState.combat.foes;
  if(COMBAT_ATTR_FALLBACK==="engaged"){
    var living=combatLivingFoes();
    if(living.length===1)return living[0];
    var eng=worldState.combat.engaged?combatFoeByName(worldState.combat.engaged):null;
    if(eng&&!eng.down&&eng.hp>0)return eng;
    if(living.length){console.warn("[combat] ambiguous combat-attribute tag with "+living.length+" foes up and none engaged — routed to "+living[0].name);return living[0];}
  }
  return fl[fl.length-1];
}
function combatDmgList(s){return s.split(",").map(function(x){return x.trim();}).filter(function(x){return x&&x.toLowerCase()!=="none";});}
// Audit #8 (AUDIT_FABLE_07_16_2026): the IMMUNE/RESIST/VULN handler bodies were byte-identical
// ×3 copy-paste except tag name + target field — ONE factory now generates all three table
// entries (the table's own "adding a tag = one entry" philosophy). Behavior is 1:1 with the
// hand-written bodies it replaces: same nc flag, same no-combat guard, same g-loop regex shape
// ("\\["+tagName+":([^\\]]+)\\]" ≡ the old literals), same P3-F1 positional-adjacency binding
// via combatAttrFoe over R.combatStarts() (the per-response lazy cache of combatStartPositions
// — see applyMutsTable), same COMBAT_ATTR_FALLBACK routing and warn paths inside combatAttrFoe.
function combatAttrEntry(tagName,field){
  return {t:tagName,nc:1,apply:function(text,R){
    if(!worldState.combat||!worldState.combat.foes.length)return;
    var starts=R.combatStarts();
    var re=new RegExp("\\["+tagName+":([^\\]]+)\\]","g"),m;
    while((m=re.exec(text))){var foe=combatAttrFoe(starts,m.index);if(!foe)continue;foe[field]=combatDmgList(m[1]);}}};
}
/* #110 (v1.508): casting is a MANA spend, not a slot flip. manaPayCast is the ONE payment
   routine for player and companion casts: racial 1/day spells keep the hard used gate and
   never touch the pool; everything else pays its tier from the caster's pool (used survives
   as informational "cast since last rest"). An unpayable cast floors at 0 and WARNS —
   except a NECROMANCER, who overdraws in blood: MANA_BLOOD_HP per missing point, deducted
   HERE by the engine (the doc forbids the GM re-emitting [HP:] for it — the XP-mirror
   precedent, or the price would double-count). */
// #644 (owner 2026-10-18): the player's own lasting SELF-targeted spell files itself as a condition off the cast the engine
// already books (capabilityLastingSelf, helpers.js) — unless a [CONDITION:] in the same response names the spell, in which
// case the GM's wording stands and the engine never doubles it; a re-cast of something already on the sheet files nothing.
// Abilities have no use tag, so the CONDITION doc line carries those (Seventy-Two Shapes, held until dropped, was the case;
// #648 asks for the tag the turn such an ability is named).
// #649 (owner 2026-10-19): ONE filer for both sheets — a companion's cast off [COMPANION_SPELL_USED:] rides in with their
// sheet and name. The same-response skip reads only THAT sheet's tags ([CONDITION:] for the hero; [COMPANION_CONDITION:Name|…]
// resolved through findCompanionChar for a companion), so the hero's tag or another companion's never suppresses a filing.
function spellSelfConditionFile(sheet,sp,text,R,who){
  var entry=(typeof capabilityLookup==="function")?capabilityLookup(sp.nm):null,dur=(typeof capabilityLastingSelf==="function")?capabilityLastingSelf(entry):null;
  if(!dur)return;
  var name=String(sp.nm).replace(/\s*\(.*\)/,"").trim(),low=name.toLowerCase(),tags=[],all,i;
  if(who){all=text.match(/\[COMPANION_CONDITION:[^\]]*\]/g)||[];for(i=0;i<all.length;i++){var _tw=all[i].match(/\[COMPANION_CONDITION:([^|\]]+)\|/);if(_tw&&findCompanionChar(_tw[1])===sheet)tags.push(all[i]);}}
  else tags=text.match(/\[CONDITION:[^\]]*\]/g)||[];
  for(i=0;i<tags.length;i++)if(conditionMentionsSpell(tags[i],name)){if(typeof console!=="undefined")console.debug("[tags] #644 "+(who?who+"'s ":"")+name+" not filed by the engine — the GM's own "+tags[i]+" names it");return;}/* review 2026-10-19: a decision on the player's behalf leaves a trace */
  var c=sheet;if(!c.conditions)c.conditions=[];
  for(i=0;i<c.conditions.length;i++){var _cd=c.conditions[i];if(String(_cd.name).toLowerCase()===low||String(_cd.cause||"").toLowerCase().indexOf(low)>=0)return;}/* a re-cast of an effect already standing — the engine's or the GM's own entry whose cause names the spell */
  c.conditions.push({name:name,duration:dur,cause:OWN_SPELL_CAUSE+name,turn:R.turn});
  R.muts.push((who?who+": condition ":"Condition: ")+name+" ("+dur+" — "+(who?"their":"your")+" own spell)");
}
// #649: the later-turn MERGE, one implementation for both sheets — a GM entry whose cause names an engine-filed spell takes
// over that entry's name and duration instead of standing beside it (the full spell name is the key, never a stem, so a
// wound's "blood loss" can never fold into Blood Armor). Returns the name it replaced, or null when nothing merged.
function conditionOwnSpellMerge(list,cnm,cdur,ccause){
  if(!ccause)return null;var j;for(j=0;j<list.length;j++){var _own=list[j],_ownCause=String(_own.cause||"");
    if(_ownCause.indexOf(OWN_SPELL_CAUSE)===0&&ccause.toLowerCase().indexOf(_ownCause.slice(OWN_SPELL_CAUSE.length).toLowerCase())>=0){var _was=_own.name;_own.name=cnm;_own.duration=cdur;return _was;}}
  return null;
}
/* #751: ONE filer for both sheets (the hero's who is ""). */
function abilityUseFile(sheet,nm,who,R){
  var pc=(!who&&worldState.pendingCheck&&worldState.pendingCheck.turn===R.turn)?worldState.pendingCheck:null,lead=who?who+": ":"";
  if(pc&&abilityFind(sheet,nm)&&abilityNamedByCheck(sheet,pc.label)===abilityFind(sheet,nm)){R.muts.push(abilityParts(abilityFind(sheet,nm)).nm+" \u2014 spent when you roll");return;}
  var r=abilityMarkUsed(sheet,nm,R.turn);
  if(r.status==="unknown"){R.muts.push("\u26a0 "+(who?"[COMPANION_ABILITY_USED:] "+who+" has":"[ABILITY_USED:] you have")+" no ability named "+nm);if(typeof console!=="undefined")console.warn("[tags] "+(who?"COMPANION_":"")+"ABILITY_USED: '"+nm+"' is not on "+(who||"the hero")+"'s sheet \u2014 nothing spent (#751)");return;}
  if(r.status==="free"){if(typeof console!=="undefined")console.debug("[tags] #751 "+lead+nm+" is never spent \u2014 the use tag changes nothing");return;}
  var shown=abilityParts(r.ab).nm.replace(/^\s*\[racial\]\s*/i,"");
  if(r.status==="already"){R.muts.push("\u26a0 "+lead+shown+" was already spent"+(r.row.until?" "+r.row.until:"")+" \u2014 the GM narrated a use the sheet could not pay");if(typeof console!=="undefined")console.warn("[tags] "+(who?"COMPANION_":"")+"ABILITY_USED: "+lead+shown+" was already spent (#751)");return;}
  R.muts.push(lead+"used: "+shown+(r.row.back?" (ready again "+r.row.back+")":" (it does not come back)"));
}
function manaPayCast(caster,sp,who,R){
  if(sp.racial){sp.used=true;R.muts.push(who+"cast: "+sp.nm+" (1/day)");return;}
  sp.used=true;
  var cost=manaSpellCost(sp),max=manaMax(caster),cur=manaCur(caster);
  if(cost<=cur){caster.mana=cur-cost;R.muts.push(who+"cast: "+sp.nm+" (−"+cost+" mana, "+caster.mana+"/"+max+")");return;}
  var deficit=cost-cur;caster.mana=0;
  if(caster.cls==="Necromancer"){
    var blood=deficit*MANA_BLOOD_HP;
    caster.hp=Math.max(0,(typeof caster.hp==="number"?caster.hp:0)-blood);
    R.muts.push(who+"BLOOD MAGIC: "+sp.nm+" (−"+cur+" mana, −"+blood+" HP for "+deficit+" missing point"+(deficit>1?"s":"")+")");
    if(typeof showToast==="function")showToast("🩸 Blood magic: −"+blood+" HP");
  }else{
    R.muts.push(who+"cast: "+sp.nm+" (pool SHORT "+deficit+" — paid "+cur+", floored at 0)");
    console.warn("[tags] SPELL_USED: "+(who||"player ")+sp.nm+" costs "+cost+" but only "+cur+" mana remained — the GM narrated a cast the pool cannot pay (only a Necromancer may overdraw)");
  }
}
/* #266 (Fable f53, joint review 2026-08-27): THE near-miss detector. Six handlers shared one
   shape — a loose outer match (or a strict outer that simply never fired) with a strict inner
   match — and an operand missing the exact expected form fell between them with ZERO warn:
   parsed as a known tag name (so __tagUnknownScan is blind), mutating nothing, telling no one.
   [SCENE_NOT:] is the sharp case: a dropped W2 NEGATIVE quietly weakens the death gate. ONE
   helper, called at each handler's head with the tag's strict shape: every occurrence of the
   name that fails the strict form warns AND pushes a ⚠ muts line naming the expected shape.
   Well-formed tags never match here — the pin test holds all six silent on correct input. */
/* #272 D5 (f44, ruling R3 2026-08-28): the merge pre-image replaces portrait bytes with an
   honest {portraitOmitted:true,bytes:N} marker — a portrait-bearing merge used to embed the
   whole base64 image (~20-60KB) into memory.archive.identityMerges FOREVER, in the one blob
   with no LZ boundary (the t308 mobile-quota class). THE STATED TRADEOFF: when canonical and
   duplicate both carry DISTINCT portraits, the duplicate's image is not copied forward (the
   handler keeps the canonical's own), so an un-merge now restores every fact, alias, event,
   and relationship but that duplicate's IMAGE is gone for good — accepted: portraits are
   regenerable art, not canon. Small strings (non-payload values) pass through untouched.
   Existing archived pre-images are left as written (the #257 no-migration precedent). */
function _mgPreImageWs(n){
  if(!n)return null;
  var c=JSON.parse(JSON.stringify(n));
  if(typeof c.portrait==="string"&&c.portrait.length>256)c.portrait={portraitOmitted:true,bytes:c.portrait.length};
  if(c.charSheet&&typeof c.charSheet.portrait==="string"&&c.charSheet.portrait.length>256)c.charSheet.portrait={portraitOmitted:true,bytes:c.charSheet.portrait.length};
  return c;
}
/* #6 phase B — THE PEACE OF PAX (owner, 2026-09-12): the no-danger rule is symmetric — it protects the residents from the
   player as much as the player from the world. ONE helper; the three harm handlers that a loose tag can reach (HP loss,
   companion HP loss, a reported NPC death) call it first; a scene DEATH always travels in a canon envelope, and the
   envelope is refused at the W2 gate in identity.js (w2PrepareResponse) before evidence — a loose [SCENE_DEATH:] is
   already dropped by that pre-pass, so no handler gate is needed there. Loud: the mutation log names the goddess for the player, the console warns,
   and the tag doc (tagDocNote) tells the GM the tags are refused. Healing is not harm and always lands. */
function __villageHarmRefused(R,label,sample){if(typeof kindDef!=="function"||!kindDef().noHarm)return false;R.muts.push("⚠ Harm refused — "+kindDef().harmRefusal);if(typeof console!=="undefined")console.warn("[tags] "+label+" refused in the village (Pax): "+sample);return true;}
/* audit 2026-11-19, T6: `bareToo` — for a tag that must carry an operand, the bare [NAME] form is a near-miss as well
   ([REST], [COMBAT_END]); without it only the colon forms were looked at. */
function __tagNearMiss(text,R,name,strictSrc,shape,bareToo){
  var all=String(text||"").match(new RegExp("\\["+name+(bareToo?"(?::[^\\]]*)?":":[^\\]]*")+"\\]","g"))||[],i,strict=new RegExp(strictSrc);
  for(i=0;i<all.length;i++){
    if(strict.test(all[i]))continue;
    if(typeof console!=="undefined")console.warn("[tags] "+name+" operand near-miss — dropped, nothing mutated: "+all[i]+" (expected "+shape+") (#266)");
    R.muts.push("⚠ ["+name+":] malformed — dropped (expected "+shape+")");
  }
}
/* #357: THE skill-success applier — one increment path for the hero and every companion. Resolves a
   lowercased id (E29), initialises a missing map, bumps the counter, and announces a ladder step
   (mut + toast). `who` is null for the hero, the companion's name otherwise (prefixes the mut/toast). */
function skillSuccessApply(sheet,rawId,R,who,tagName){
  if(!sheet)return false;var id=String(rawId||"").trim();if(!sheet.skills)sheet.skills=initSkills();
  if(typeof sheet.skills[id]!=="number"){var _l=id.toLowerCase(),_i;for(_i=0;_i<SKILLS.length;_i++){if(SKILLS[_i].id.toLowerCase()===_l){id=SKILLS[_i].id;break;}}}
  if(typeof sheet.skills[id]!=="number"){if(typeof console!=="undefined")console.warn("[tags] "+(tagName||"SKILL_SUCCESS")+": unknown skill id '"+id+"' — no increment (#136③)");return false;}
  var pfx=who?who+" — ":"",prev=skillLevel(sheet.skills[id]);sheet.skills[id]++;var now=skillLevel(sheet.skills[id]);
  if(now>prev){R.muts.push(pfx+id+": "+SKILL_LEVELS[now]);showToast(pfx+id+": "+SKILL_LEVELS[now]);}else R.muts.push(pfx+id+" +1");
  return true;
}
var TAG_TABLE=[
{t:"HP",apply:function(text,R){var hpTags=text.match(/\[HP:\s*([+-]?\d+)[^\]]*\]/g)||[];if(!hpTags.length)return;
  hpTags=hpTags.filter(function(h){var d=parseInt((h.match(/\[HP:\s*([+-]?\d+)/)||[])[1],10);return !(d<0&&__villageHarmRefused(R,"HP",h));});if(!hpTags.length)return;/* Pax: a loss is refused, a heal lands */
  // UA8: a save that escaped migration can carry non-finite hp/maxHp — the clamp math below
  // would then poison hp to NaN permanently. Heal with migrateWorldState's exact semantics
  // (maxHp FIRST — audit E71), loudly.
  var hpc=worldState.character;
  if(typeof hpc.maxHp!=="number"||!isFinite(hpc.maxHp)){console.warn("[tags] non-finite maxHp ("+hpc.maxHp+") healed before [HP:] apply (UA8)");hpc.maxHp=(typeof hpc.hp==="number"&&isFinite(hpc.hp)&&hpc.hp>0)?hpc.hp:8;}
  if(typeof hpc.hp!=="number"||!isFinite(hpc.hp)){console.warn("[tags] non-finite hp ("+hpc.hp+") healed before [HP:] apply (UA8)");hpc.hp=hpc.maxHp||8;}
  var hpi;for(hpi=0;hpi<hpTags.length;hpi++){var hpm=hpTags[hpi].match(/\[HP:\s*([+-]?\d+)[^\]]*\]/);if(!hpm)continue;var dv=parseInt(hpm[1]);worldState.character.hp=Math.min(worldState.character.maxHp,Math.max(0,worldState.character.hp+dv));if(worldState.character.hp<=0)R.downedThisReply=true;/* #777 review: dropped and healed again in ONE reply never sets the downed flag below — DOWNED_RESOLVED reads this */R.muts.push(dv>0?"Healed "+dv+" HP":"Took "+Math.abs(dv)+" damage");}
  /* #300: 0 HP is DOWNED, not dead. The engine arms the state here (the one HP write site); the downed
     note takes the wheel, the seam counts unresolved turns, DOWNED_RESOLVED or a heal above 0 ends it. */
  var _hc=worldState.character;
  if(_hc.hp<=0){if(!worldState.downed){worldState.downed={since:R.turn,turns:0};R.muts.push("DOWNED — at death's door");if(typeof showToast==="function")showToast("☠ "+(_hc.name||"You")+" is DOWN — struggle, or yield");if(typeof carNotify==="function")carNotify("info","You are down. Struggle, or yield?");/* audit 2026-11-19, V9: "downed" is no kind the loop knows */}}
  else if(worldState.downed){delete worldState.downed;R.muts.push("Back on your feet");}}},
/* #301: Death's answer — engine-only vocabulary (the DEATH QUESTION note teaches it). Records the gift on the
   scene; the gift becomes canon only when the player walks BACK (deathSceneChoose), on the restored world. */
{t:"DEATH_ANSWER",apply:function(text,R){var _da=text.match(/\[DEATH_ANSWER:([^\]]*)\]/);if(!_da)return;var ds=worldState.deathScene;if(!ds){if(typeof console!=="undefined")console.warn("[death] [DEATH_ANSWER:] outside the escort scene — ignored (#301)");return;}var _ans=_da[1].trim();if(!_ans||/^none$/i.test(_ans)){ds.answer=null;R.muts.push("Death declines the question");}else{ds.answer=_ans.slice(0,400);R.muts.push("Death answers: "+ds.answer.slice(0,80));}ds.stage="choose";}},
/* #329: the player's roll — filed for THIS turn while the setting is on. A response that emits the check and
   rolls it anyway is the GM forgetting the contract: treated as engine-rolled, loudly, never a stuck die. */
{t:"CHECK",apply:function(text,R){var _chkOn=(R&&typeof R.allowCheck==="boolean")?R.allowCheck:(typeof playerRollsDice!=="undefined"&&playerRollsDice);if(!_chkOn)return;var m=text.match(/\[CHECK:([^\]]+)\]/);if(!m)return;var chk=parseCheckTag(m[1]);if(!chk)return;
  if(/\[DICE:/.test(text)){if(typeof console!=="undefined")console.warn("[dice] #329 the GM emitted [CHECK:"+chk.label+"] and rolled it anyway \u2014 treated as engine-rolled this turn");R.muts.push("The GM rolled "+chk.label+" itself this time");return;}
  if(!(typeof diceStakeClause!=="undefined"&&diceStakeClause))delete chk.stake;/* #787: "Name the stake before a roll" is off - a stake the GM wrote anyway is not shown, spoken or logged */
  chk.turn=R.turn;worldState.pendingCheck=chk;R.muts.push("Roll: "+chk.label+" ("+(chk.dmgOnly?chk.dmg.text+" damage"/* #754 */:"d20"+(chk.mod?(chk.mod>0?"+":"")+chk.mod:"")+(chk.dc!=null?" vs DC "+chk.dc:"")+(chk.dmg?", "+chk.dmg.text+" on a hit":""))+")"+(chk.stake?" \u2014 at stake: "+chk.stake:"")/* #750 */+" \u2014 yours to roll");}},/* #654: the damage dice ride the check */
/* #330 companions with agendas — the three writes. Placement is the ENGINE's (first want active, later ones silent),
   completion promotes and arms the announce note, a beat resets the push clock. Companion sheets only. */
{t:"COMPANION_AGENDA",apply:function(text,R){var ts=text.match(/\[COMPANION_AGENDA:([^|\]]+)\|([^|\]]+)(?:\|([^\]]*))?\]/g)||[],i;for(i=0;i<ts.length;i++){var m=ts[i].match(/\[COMPANION_AGENDA:([^|\]]+)\|([^|\]]+)(?:\|([^\]]*))?\]/);if(!m)continue;var nm=resolveNpcName(m[1].trim()),cs=findCompanionChar(nm);
  if(!cs){if(typeof console!=="undefined")console.warn("[agenda] [COMPANION_AGENDA:"+m[1].trim()+"] — no companion sheet by that name; ignored (#330)");continue;}
  var placed=agendaFile(cs,m[2].trim(),m[3],"gm",R.turn);if(placed==="active")R.muts.push(nm+" wants: "+m[2].trim());else if(placed==="silent")R.muts.push(nm+" (later, silent): "+m[2].trim());else if(placed==="known")R.muts.push(nm+": that want is already on file — nothing added");else if(placed==="full")R.muts.push("⚠ "+nm+": "+AGENDA_QUEUE_MAX+" wants are already waiting — \""+m[2].trim().slice(0,60)+"\" was not added");/* audit 2026-11-19, M7 */
  /* #347 (owner 2026-09-05): a want landing is a visible event, like a level-up — the sheet's Wants section fills in
     silently otherwise, and three manufactured wants went unnoticed for days. One toast per filing. */
  /* review of d15eac92: "known" and "full" are truthy — a want that was NOT queued was toasted as queued */
  if((placed==="active"||placed==="silent")&&typeof showToast==="function")showToast((placed==="active"?"\u2605 "+nm+" wants: ":"\u2605 "+nm+" (later): ")+m[2].trim());
  else if(placed==="full"&&typeof showToast==="function")showToast("\u26a0 "+nm+": "+AGENDA_QUEUE_MAX+" wants are already waiting — not added");
  if(worldState.agendaBirth&&worldState.agendaBirth.name===nm)delete worldState.agendaBirth;}}},
/* #370 growth: a flaw outgrown ON SCREEN — the sheet's flaw is rewritten, the old one kept in growth[], a defining
   moment filed, one toast (#347's every-filing-toasts rule). Refused when the companion is not named in the prose of the
   same response or attributed a SAY line, when the stated flaw is not the sheet's, or when nothing changes. The engine never asks for it. */
{t:"COMPANION_GROWTH",apply:function(text,R){var gs=text.match(/\[COMPANION_GROWTH:([^|\]]+)\|([^|\]]+)\|([^\]]+)\]/g)||[],gi;for(gi=0;gi<gs.length;gi++){var gm=gs[gi].match(/\[COMPANION_GROWTH:([^|\]]+)\|([^|\]]+)\|([^\]]+)\]/);if(!gm)continue;var gnm=resolveNpcName(gm[1].trim()),gnpc=findCompanionNpc(gnm),gcs=gnpc?gnpc.charSheet:null;
  if(!gcs){if(typeof console!=="undefined")console.warn("[growth] [COMPANION_GROWTH:"+gm[1].trim()+"] — no companion sheet by that name; ignored (#370)");R.muts.push("⚠ [COMPANION_GROWTH:] "+gm[1].trim()+" — no companion sheet by that name (ignored)");continue;}
  var gname=gcs.name||gnm;
  if(npcIsDead(gnpc)||(memory.npcs&&memory.npcs[gnm]&&memory.npcs[gnm].dead)){if(typeof console!=="undefined")console.warn("[growth] refused — "+gname+" is dead");R.muts.push("⚠ "+gname+": growth refused — companion is dead");continue;}
  if(!companionGrowthOnScreen(text,gcs)){if(typeof console!=="undefined")console.warn("[growth] refused — "+gname+" is not on screen in this response (#370)");R.muts.push("⚠ "+gname+": growth refused — not on screen in this response");continue;}
  if(/^motivation$/i.test(gm[2].trim())){/* #437: the motivation axis — settle or birth; the flaw path below is untouched */
    var mv=gm[3].trim(),mCamp=worldState.campName||"";
    if(MOTIVATION_SETTLED_RE.test(mv)){var mHow=mv.replace(MOTIVATION_SETTLED_RE,"").trim()||"settled";var ms=motivationSettle(gcs,mHow,R.turn,mCamp);
      if(!ms){if(typeof console!=="undefined")console.warn("[growth] "+gname+" has nothing standing to settle — the motivation is already empty (#437)");R.muts.push("⚠ "+gname+": nothing standing to settle");continue;}
      R.muts.push(gname+": purpose settled — "+ms.how);if(typeof fileCoreMemory==="function")fileCoreMemory("growth",gname,gname+"'s purpose was settled: "+ms.how);
      if(typeof showToast==="function")showToast("★ "+gname+" — purpose settled: "+ms.how);continue;}
    var mb=motivationBirth(gcs,mv,R.turn,mCamp);
    if(mb&&mb.refused){if(typeof console!=="undefined")console.warn("[growth] "+gname+"'s new purpose refused — paperwork words ("+mb.refused.join(", ")+"); this world keeps no books (#437)");R.muts.push("⚠ "+gname+"'s new purpose refused — a paperwork purpose ("+mb.refused.join(", ")+")");continue;}
    if(!mb){if(typeof console!=="undefined")console.warn("[growth] "+gname+"'s purpose unchanged — empty or the same text (#437)");R.muts.push("⚠ "+gname+": purpose unchanged — empty or the same text");continue;}
    R.muts.push(gname+" now seeks: "+mb.now+(mb.replaced?" (replacing: "+mb.replaced+")":""));if(typeof fileCoreMemory==="function")fileCoreMemory("growth",gname,gname+" now seeks: "+mb.now);
    if(typeof showToast==="function")showToast("★ "+gname+" now seeks: "+mb.now);continue;}
  var gres=companionGrow(gcs,gm[2],gm[3],R.turn);if(!gres){if(typeof console!=="undefined")console.warn("[growth] refused — '"+gm[2].trim()+"' is not "+gname+"'s flaw as written, or nothing changed (#370)");R.muts.push("⚠ "+gname+": growth refused — the stated flaw does not match the sheet, or nothing changed");continue;}
  R.muts.push(gname+" outgrows a flaw: "+gres.old+" \u2192 "+gres.now);if(typeof fileCoreMemory==="function")fileCoreMemory("growth",gname,gname+" outgrew \""+gres.old+"\": "+gres.now);
  if(typeof showToast==="function")showToast("\u2605 "+gname+" outgrows a flaw: "+gres.now);}}},
{t:"COMPANION_AGENDA_DONE",apply:function(text,R){var ts=text.match(/\[COMPANION_AGENDA_DONE:([^|\]]+)(?:\|([^\]]*))?\]/g)||[],i;for(i=0;i<ts.length;i++){var m=ts[i].match(/\[COMPANION_AGENDA_DONE:([^|\]]+)(?:\|([^\]]*))?\]/);if(!m)continue;var nm=resolveNpcName(m[1].trim()),cs=findCompanionChar(nm);if(!cs){if(typeof console!=="undefined")console.warn("[agenda] [COMPANION_AGENDA_DONE:"+nm+"] — no companion sheet by that name; ignored (#136③)");R.muts.push("⚠ [COMPANION_AGENDA_DONE:] "+nm+" — no companion by that name (dropped)");continue;}
  var res=agendaComplete(cs,m[2],R.turn,m[2]?"resolved before its turn":"fulfilled");if(!res){if(typeof console!=="undefined")console.warn("[agenda] [COMPANION_AGENDA_DONE:"+nm+"] — nothing to complete (#330)");continue;}
  R.muts.push(nm+": want fulfilled — "+res.done+(res.early?" (before its turn)":""));if(res.promoted){worldState.agendaAnnounce={name:nm,want:res.promoted,turn:R.turn};R.muts.push(nm+" now wants: "+res.promoted);}}}},
/* #386 companion initiative — the record of a flaw acting on its own. The roll and the consequence ride their own
   tags ([DICE:], [COMPANION_ITEM_GAINED:], [COMPANION_CONDITION:], an NPC attitude); this one stamps the sheet, fills the
   ring the prompt reads for its cadence, and toasts (#347: every filing is a visible event). Unknown companion: loud, ignored. */
{t:"COMPANION_INITIATIVE",apply:function(text,R){var ci=text.match(/\[COMPANION_INITIATIVE:([^|\]]+)\|([^\]]+)\]/g)||[],cii;for(cii=0;cii<ci.length;cii++){var cim=ci[cii].match(/\[COMPANION_INITIATIVE:([^|\]]+)\|([^\]]+)\]/);if(!cim)continue;var cin=resolveNpcName(cim[1].trim()),cics=findCompanionChar(cin);
  if(!cics){if(typeof console!=="undefined")console.warn("[initiative] [COMPANION_INITIATIVE:"+cim[1].trim()+"] — no companion sheet by that name; ignored (#386)");continue;}
  var cir=companionInitiativeFile(cics,cim[2],R.turn);if(!cir)continue;R.muts.push(cir.name+" acts on their own: "+cir.what);if(typeof showToast==="function")showToast("\u2605 "+cir.name+" acts on their own: "+cir.what);}}},
{t:"COMPANION_AGENDA_BEAT",apply:function(text,R){var ts=text.match(/\[COMPANION_AGENDA_BEAT:([^\]]+)\]/g)||[],i;for(i=0;i<ts.length;i++){var m=ts[i].match(/\[COMPANION_AGENDA_BEAT:([^\]]+)\]/);if(!m)continue;var cs=findCompanionChar(resolveNpcName(m[1].trim()));if(cs&&cs.agenda){cs.agenda.lastBeat=(typeof clockNow==="function")?clockNow():0;cs.agenda.beats=(cs.agenda.beats||0)+1;}else{if(typeof console!=="undefined")console.warn("[agenda] [COMPANION_AGENDA_BEAT:"+m[1].trim()+"] — "+(cs?"no want on record":"no companion sheet by that name")+"; ignored (#136③)");R.muts.push("⚠ [COMPANION_AGENDA_BEAT:] "+m[1].trim()+" — "+(cs?"no want on record":"no companion by that name")+" (dropped)");}}}},
/* #328: the GM's own suggestion buttons — filed for THIS turn; generateActions consumes them (or falls
   through to the separate call when the tag is missing or short). No state beyond the one-turn record. */
{t:"SUGGEST",apply:function(text,R){var m=text.match(/\[SUGGEST:([^\]]+)\]/);if(!m)return;var acts=parseSuggestTag(m[1]);if(acts.length)worldState.suggestInband={turn:R.turn,acts:acts};}},
/* #317: a rumour about the party — engine-asked (the WHISPERS note), filed on a ring, served as hearsay. */
{t:"WHISPER",apply:function(text,R){var wt=text.match(/\[WHISPER:([^\]]*)\]/g)||[];var wi;for(wi=0;wi<wt.length;wi++){var t=wt[wi].slice(9,-1).trim();if(!t)continue;if(!worldState.whispers)worldState.whispers=[];var at=(worldState.world&&(worldState.world.location||""))||"";worldState.whispers.push({text:t.slice(0,240),turn:R.turn,at:at});var cap=(typeof WHISPERS_CAP==="number")?WHISPERS_CAP:12;if(worldState.whispers.length>cap)worldState.whispers=worldState.whispers.slice(worldState.whispers.length-cap);R.muts.push("Whisper: "+t.slice(0,60));}}},
/* #207 ②: hours on the CURRENT node (sublocation-aware). Overnight ranges (20-4) are legal; the geo block
   decides OPEN/CLOSED from the clock. A range that does not parse refuses loudly and files nothing. */
{t:"LOCATION_HOURS",apply:function(text,R){var lh=text.match(/\[LOCATION_HOURS:([^\]]*)\]/);if(!lh)return;
  if(/^\s*none\s*$/i.test(lh[1])){/* #207 ③: the honest no — this place keeps no hours; the ask never repeats here */var nk=rPlaceAt(R,lh.index).key;/* #481 A4: where the tag happened */ensureMapNode(nk,R.turn,(nk.indexOf("|")>=0?nk.split("|")[0]:null)).hoursNone={t:R.turn};R.muts.push("Hours: none kept here");return;}
  var parts=lh[1].split("|"),m=String(parts[0]||"").trim().match(/^(\d{1,2})\s*[-–]\s*(\d{1,2})$/);if(!m||+m[1]>24||+m[2]>24){if(typeof console!=="undefined")console.warn("[hours] [LOCATION_HOURS:"+lh[1]+"] refused — the form is [LOCATION_HOURS:open-close|note] with whole hours 0-24 (#207)");return;}var key=rPlaceAt(R,lh.index).key;/* #481 A4: the hours belong where the tag happened (arrive-then-hours files on the shop) */ensureMapNode(key,R.turn,(key.indexOf("|")>=0?key.split("|")[0]:null)).hours={open:+m[1],close:+m[2],note:String(parts.slice(1).join("|")||"").trim().slice(0,80)};R.muts.push("Hours: "+m[1]+"-"+m[2]);}},
/* #481 B4 (owner ruling 2026-09-29: "a shop's owner counts as present while the shop is open"; built 2026-09-30): the
   keeper of record — who runs THIS shop — filed on the shop where the tag happens (the place timeline). Refused loudly,
   filing nothing, unless the place is a shop and the name resolves to a living, non-party NPC on the roster. The trade gate
   counts the keeper at the counter while the shop is open (villageTradeContext); buildKeeperNote asks once per keeperless
   shop. A re-filing that names someone else replaces the keeper and says who it was. */
{t:"SHOP_KEEPER",apply:function(text,R){var re=/\[SHOP_KEEPER:([^\]]*)\]/g,m;
  while((m=re.exec(text))){var entry={raw:String(m[1]||"").split("|")[0].trim(),off:m.index};
    if(!applyShopKeeper(entry,text,R,false)){if(!R.pendingShopKeepers)R.pendingShopKeepers=[];R.pendingShopKeepers.push(entry);}}
}},
/* #300: the GM's resolution of a downed hero — captured / rescued / intervened end it (stabilised at 1 HP if
   no heal came, the scar filed as a Defining Moment by the engine); dead arms the true-death path. */
{t:"DOWNED_RESOLVED",apply:function(text,R){var _dm=text.match(/\[DOWNED_RESOLVED:([^|\]]+)(?:\|([^\]]*))?\]/);if(!_dm)return;var _out=_dm[1].trim().toLowerCase(),_why=(_dm[2]||"").trim(),_dc=worldState.character;
  /* audit 2026-11-19, T1: this tag resolves a hero AT 0 HP and nothing else. It never asked whether the hero was down, so a
     GM who wrote it for a fallen foe or companion killed a hale hero (a respawn spent; the fourth ends the campaign), and
     the rescued form filed "was left for dead … and lived" on a hero who never fell. A death written in the same reply
     that drops the hero is still a death: the [HP:] handler runs first and arms worldState.downed. In a no-harm kind the
     HP loss is refused, so the hero is never down and this route is closed with it. */
  /* review of 934e4d2b, finding 1: the taught form heals in the SAME reply ("[HP:+5] [DOWNED_RESOLVED:rescued|why]") — the HP handler runs first and stands the hero up, so "down right now" alone refused it. The hero counts as down when they are down now, were down when the reply began, were dropped by this reply, or stand at 0 HP. */var _wasDown=!!worldState.downed||!!R.wasDowned||!!R.downedThisReply||!(_dc.hp>0);if(!_wasDown){if(typeof console!=="undefined")console.warn("[downed] [DOWNED_RESOLVED:"+_out+"] refused — the hero is not down (audit T1): the tag resolves a hero at 0 HP only");R.muts.push("⚠ [DOWNED_RESOLVED:"+_out+"] refused — the hero is not down (it resolves a hero at 0 HP only; a companion or a foe has its own tags)");return;}
  if(_out==="dead"||_out==="death"||_out==="killed"||_out==="slain"){worldState.deathPending={turn:R.turn,cause:_why||"slain"};R.muts.push("☠ DEATH: "+(_why||"slain"));return;}
  if(["captured","rescued","intervened","spared","saved"].indexOf(_out)<0){if(typeof console!=="undefined")console.warn("[downed] [DOWNED_RESOLVED:"+_out+"] refused — outcomes are captured|rescued|intervened|dead (#300)");return;}
  delete worldState.downed;if(_dc.hp<1){_dc.hp=1;R.muts.push("Stabilised at 1 HP");}
  R.muts.push("Downed resolved: "+_out+(_why?" — "+_why:""));
  if(typeof fileCoreMemory==="function")fileCoreMemory("downed",_dc.name,_dc.name+" was left for dead"+(worldState.world&&worldState.world.location?" at "+worldState.world.location:"")+" and lived — "+(_why||_out)+".");}},
{t:"GOLD",apply:function(text,R){__tagNearMiss(text,R,"GOLD","^\\[GOLD:\\s*[+-]?\\d+[^\\]]*\\]$","[GOLD:+N] or [GOLD:-N] — an amount in figures");/* T6: [GOLD:a few coppers] never reached the refusal below, which reads only tags that already carry a number */var goldTags=text.match(/\[GOLD:\s*([+-]?\d+)[^\]]*\]/g)||[];var gli,goldOff=tagOffsets(text,/\[GOLD:\s*([+-]?\d+)[^\]]*\]/);/* #517 (d): a spend is remembered by its block */
  /* #6 F5: THE trade gate (owner, 2026-09-12: buy/sell only in a shop, with a named counterparty). In a tradeOnlyInShops kind
     coin moves only while the hero stands in a shop with the keeper present; otherwise every [GOLD:] in the response is refused
     by name and the items riding with it (ITEM_GAINED/ITEM_LOST below, ordered after) are refused with it. One gate, via the kind. */
  if(goldTags.length&&typeof kindDef==="function"&&kindDef().tradeOnlyInShops&&typeof villageTradeContext==="function"){var _vtc=villageTradeContext(text,R);/* #481 A4: the one timeline */if(!_vtc.ok){R.villageTradeRefused=_vtc.reason;worldState.tradeRefusedPing={turn:R.turn,reason:_vtc.reason,items:/\[ITEM_(GAINED|LOST):/.test(text)};/* #6 F9: the channel */R.muts.push("⚠ Trade refused — "+_vtc.reason+" (kind: village): coin changes hands only in a shop, with the keeper named");if(typeof console!=="undefined")console.warn("[tags] GOLD refused in the village — "+_vtc.reason+" (no shop or no counterparty): "+goldTags.join(" "));return;}}
  /* #598 (owner ruling 2026-10-03): the purse holds COPPER and the GM writes the coin it narrated — [GOLD:-5 sp], [GOLD:-3
     coppers], [GOLD:+2] (gold) all land exactly; the #481 D5 unit refusal is gone with the whole-gold rule. The receipt is in the
     player's words (fmtCoin); an overspend receipt states what MOVED. */
  var _gtp=goldTags.map(goldTagParse);
  for(gli=0;gli<_gtp.length;gli++){var _g=_gtp[gli];
    if(!_g.ok){R.muts.push("⚠ Gold refused — "+_g.raw+" carries no amount (nothing moved)");if(typeof console!=="undefined")console.warn("[tags] GOLD refused (no amount): "+_g.raw);continue;}
    if(!isFinite(_g.cp)||Math.abs(_g.cp)>GOLD_TAG_MAX_CP){R.muts.push("⚠ Gold refused — the amount is not one a purse can hold (nothing moved)");if(typeof console!=="undefined")console.warn("[tags] GOLD refused (amount out of range, audit T10): "+String(_g.raw).slice(0,80));continue;}/* audit 2026-11-19, T10: a figure of about 307 digits parsed to Infinity, the purse became Infinity, and it saved as null */
    var dg=_g.cp,_gb=Number(worldState.character.coin)||0,_ga,_gm;if(R.itemPlan&&gli)_gb=R.itemBalance;_ga=Math.max(0,_gb+dg);_gm=_ga-_gb;if(R.itemPlan)R.itemBalance=_ga;else worldState.character.coin=_ga;if(_gm>0){R.goldIn=(R.goldIn||0)+_gm;if(!R.goldInAt)R.goldInAt=keyedDict();var _gIBlk=rBlockAt(R,text,goldOff[gli]);R.goldInAt[_gIBlk]=(R.goldInAt[_gIBlk]||0)+_gm;}/* #481 A2: the sale half (copper), for the pair check in ITEM_LOST; #591: and what each tag BLOCK was paid — a want is met only by a payment in its loss's own block (wantedSaleSettle) */if(_gm<0){if(!R.spendAt)R.spendAt=keyedDict();var _gBlk=rBlockAt(R,text,goldOff[gli]);R.spendAt[_gBlk]=(R.spendAt[_gBlk]||0)-_gm;}/* #517 (d): what this block paid */
    if(_gm!==0||dg===0)R.muts.push((_gm>0?"+":_gm<0?"-":"")+fmtCoin(Math.abs(_gm)));
    if(dg<0&&_gm!==dg)R.muts.push("⚠ Overspend — "+_g.raw+" asked "+fmtCoin(-dg)+"; the purse held "+fmtCoin(_gb)+" (floored at 0)");}}},
{t:"ITEM_OP",apply:function(text,R){
  if(R.itemPlan){itemLandStory(worldState,text,R);return;}
  if(text.indexOf("[ITEM_OP:")<0)return;
  var changes=itemOpsFromText(worldState,text,true,R);
  for(var oi=0;oi<changes.length;oi++)R.muts.push("Inventory: "+changes[oi]);
}},
{t:"ITEM_GAINED",apply:function(text,R){var igTags=text.match(/\[ITEM_GAINED:([^\]]+)\]/g)||[],igCounts=keyedDict(),igi,igOff=tagOffsets(text,/\[ITEM_GAINED:([^\]]+)\]/);
  if(R.villageTradeRefused&&igTags.length){R.muts.push("⚠ Trade refused — nothing gained ("+igTags.length+" item tag"+(igTags.length>1?"s":"")+" rode with the refused coin)");if(typeof console!=="undefined")console.warn("[tags] ITEM_GAINED refused with the village trade: "+igTags.join(" "));return;}/* #6 F5 */
  /* #518 ⑰ (acceptance 2026-10-12): a gain that a same-block TAKE pair covers came from the companion's hands, not from where it
     lies — the mirror of the gift at home (#518 ②, COMPANION_ITEM_GAINED's skipped auto-take). The table runs ITEM_GAINED before
     COMPANION_ITEM_LOST, so the gain cannot see the take's result: every unit a block's [COMPANION_ITEM_LOST:] names (a party
     member with a sheet — the take handler's own condition) is noted once as cover, and each landed unit that meets a note skips
     the auto-take. A total or short take takes those units back itself (#481 A2 b, #518 ②), so the chest or the floor keeps its
     unit either way; Bram handing the hero his potion while the chest held one used to take the chest's too (2 in, 1 out). */
  var _tcT=text.match(/\[COMPANION_ITEM_LOST:([^|\]]+)\|([^\]]+)\]/g)||[],_tcO=tagOffsets(text,/\[COMPANION_ITEM_LOST:([^|\]]+)\|([^\]]+)\]/),_tci,_tcj;
  for(_tci=0;_tci<_tcT.length;_tci++){var _tcm=_tcT[_tci].match(/\[COMPANION_ITEM_LOST:([^|\]]+)\|([^\]]+)\]/),_tcC=_tcm?findCompanionChar(_tcm[1]):null;if(!_tcC||!_tcC.inventory)continue;var _tcq=_qtyParse(_tcm[2]),_tcB=rBlockAt(R,text,_tcO[_tci]);for(_tcj=0;_tcj<_tcq.n;_tcj++)itemPairNote(R,"tlCover",_tcq.base,_tcq.base,_tcB);}
  for(igi=0;igi<igTags.length;igi++){var ig0=igTags[igi].match(/\[ITEM_GAINED:([^\]]+)\]/);if(ig0){var iq0=_qtyParse(ig0[1]),ik0=itemBaseName(iq0.base);igCounts[ik0]=(igCounts[ik0]||0)+iq0.n;}}for(igi=0;igi<igTags.length;igi++){var igm=igTags[igi].match(/\[ITEM_GAINED:([^\]]+)\]/);if(!igm)continue;var igq=_qtyParse(igm[1]),igqi,_igB=rBlockAt(R,text,igOff[igi]);/* #518: the pair notes are this tag's block's */duplicateItemGrantWarning(worldState.character.inventory,igq.base,igCounts[itemBaseName(igq.base)],null,R,text);var _igL=0;for(igqi=0;igqi<igq.n;igqi++){if(!addInventoryItem(worldState.character.inventory,igq.base))break;_igL++;itemPairNote(R,"igHits",igq.base,igq.base,_igB);/* #481 A2: the take half */}if(!_igL){R.muts.push("⚠ Nothing gained — '"+igq.base+"': "+(addInventoryItem.lastRefusal||"the pack refused it"));itemPairMiss(R,"igMiss",igq.base,addInventoryItem.lastRefusal||"refused",_igB);if(typeof console!=="undefined")console.warn("[tags] ITEM_GAINED refused by the pack: '"+igq.base+"' — "+addInventoryItem.lastRefusal+" (#599 c2)");continue;}/* #599 (c2), review 2: a refused unit lands no receipt and no pair hit; the take pair reads igMiss */R.muts.push("+"+igq.base+(_igL>1?" x"+_igL:"")+(igq.clamped?" (⚠ count clamped to "+QTY_MAX+")":""));/* #481 D3 */if(_igL<igq.n)R.muts.push("⚠ "+(igq.n-_igL)+" of '"+igq.base+"' refused — "+addInventoryItem.lastRefusal);/* a partial landing says the rest, on its own ⚠ line (#481 A7) */var _igC=0;while(_igC<_igL&&itemPairTake(R,"tlCover",igq.base,_igB))_igC++;/* #518 ⑰: the units a same-block take covers */var _at=(_igL>_igC)?autoTakeLocationItem(igq.base,null,_igL-_igC,rPlaceAtBlock(R,text,igOff[igi]).key):null;/* #481 A4: taken from where the gain happened */if(_igC){var _igLie=locationItemLying(igq.base,rPlaceAtBlock(R,text,igOff[igi]).key);if(_igLie)R.muts.push("Left where it lies: "+_igLie+" — this block's [COMPANION_ITEM_LOST:] is where the hero's "+igq.base+" came from (#518)");}/* #518 ⑰: the skip is said when a unit lies there *//* #481 D2: a take moves n units */if(_at&&_at.taken)stashMoveRecord(R,{name:_at.name,units:_at.n||1,action:"taken",key:_at.key,by:worldState.character.name,pack:{name:igq.base,units:_at.n||1}});/* #481 D9/D1 */if(_at&&_at.taken&&_at.n)R.muts.push("From the stash: "+_at.name+(_at.n>1?" ×"+_at.n:""));/* #481 D2 (c): the receipt names n */if(_at&&_at.kept){R.muts.push("⚠ Stash kept — "+_at.name+" stays in "+_at.owner+"'s house (only its owner takes from a house)");if(typeof console!=="undefined")console.warn("[tags] auto-take gated in the village: "+_at.name+" belongs to "+_at.owner+"'s house (#6 E5)");}_itemDefCandidate(igq.base,R);}}},
{t:"ITEM_LOST",apply:function(text,R){var ilTags=text.match(/\[ITEM_LOST:([^\]]+)\]/g)||[];var ili,ilOff=tagOffsets(text,/\[ITEM_LOST:([^\]]+)\]/),_wLoss=[];/* #591: every landed loss, for wantedSaleSettle after the loop */
  /* #481 A2 (e): a rider refused with the coin is a MISS for pairing — its placement or gift must not land either */
  if(R.villageTradeRefused&&ilTags.length){R.muts.push("⚠ Trade refused — nothing lost ("+ilTags.length+" item tag"+(ilTags.length>1?"s":"")+" rode with the refused coin)");if(typeof console!=="undefined")console.warn("[tags] ITEM_LOST refused with the village trade: "+ilTags.join(" "));ilTags.forEach(function(t0,i0){var m0=t0.match(/\[ITEM_LOST:([^\]]+)\]/);if(m0)itemPairMiss(R,"ilMiss",m0[1],m0[1].trim(),rBlockAt(R,text,ilOff[i0]));});return;}/* #6 F5 */
  /* #510: where trade is gated a SALE (coin in) is checked whole against a copy of the pack BEFORE anything leaves it. The miss
     used to surface mid-loop: earlier tags had already taken their items (a short count took every unit it found), the coin went
     back, and the GM was told the pack was unchanged. One miss now refuses every [ITEM_LOST:] of the reply — nothing leaves the
     pack, each tag is a miss for pairing (its stow or gift does not land), the coin returns, the GM is asked. */
  if(R.goldIn>0&&typeof kindDef==="function"&&kindDef().tradeOnlyInShops){var _sSim=invSnapshot(worldState.character.inventory),_sMiss=null,_sWhy="",_si,_sj;/* #599 (c): a DETACHED copy — a .slice() of rows shares them, and the check below removes from the copy (gate 14) */
    for(_si=0;_si<ilTags.length&&!_sMiss;_si++){var _sm=ilTags[_si].match(/\[ITEM_LOST:([^\]]+)\]/);if(!_sm)continue;var _sq=_qtyParse(_sm[1]);for(_sj=0;_sj<_sq.n;_sj++){if(!removeInventoryItem(_sSim,_sq.base)){_sMiss=_sq.base;_sWhy=_sj?"'"+_sm[1].trim()+"' is more than the sheet holds":"'"+_sq.base+"' is not on the sheet";break;}}}
    if(_sMiss){worldState.character.coin=Math.max(0,(Number(worldState.character.coin)||0)-R.goldIn);
      if(_invLastMiss&&_invLastMiss.why==="ambiguous"){R.muts.push("⚠ Nothing lost — '"+_sMiss+"' is ambiguous: the sheet has "+_invLastMiss.names.join(" and ")+" (which one?)");}
      R.muts.push("⚠ Sale withheld — "+_sWhy+"; nothing leaves the pack and no coin changes hands (-"+fmtCoin(R.goldIn)+" returned)");
      worldState.tradeRefusedPing={turn:R.turn,reason:_sWhy.replace("the sheet","the hero's sheet"),items:true};R.goldIn=0;
      ilTags.forEach(function(t0,i0){var m0=t0.match(/\[ITEM_LOST:([^\]]+)\]/);if(m0)itemPairMiss(R,"ilMiss",m0[1],m0[1].trim(),rBlockAt(R,text,ilOff[i0]));});
      if(typeof console!=="undefined")console.warn("[tags] ITEM_LOST: the village sale is withheld whole — "+_sWhy+"; nothing removed (#510)");return;}}
  for(ili=0;ili<ilTags.length;ili++){var ilm=ilTags[ili].match(/\[ITEM_LOST:([^\]]+)\]/);if(!ilm)continue;var ilq=_qtyParse(ilm[1]),ilqi,ilHit=0,_ilB=rBlockAt(R,text,ilOff[ili]),_ilSheet=[];/* #518: the pair notes are this tag's block's; #591 (acceptance 2026-10-12, probe 29): _ilSheet = the sheet name each unit was taken from */for(ilqi=0;ilqi<ilq.n;ilqi++){if(removeInventoryItem(worldState.character.inventory,ilq.base)){ilHit++;_ilSheet.push(removeInventoryItem.last);itemPairNote(R,"ilHits",ilq.base,removeInventoryItem.last,_ilB);/* #481 A2: the loss half, with the exact sheet name */itemPairNote(R,"ilFrags",ilq.base,removeInventoryItem.lastRow,_ilB);/* #599 (c2), review 4: the unit's FRAGMENT (its unknown fields) rides the pair to the gift or the stow (I5) */}}if(ilHit){R.muts.push("-"+ilq.base+(ilHit>1?" x"+ilHit:"")+(ilq.clamped?" (⚠ count clamped to "+QTY_MAX+")":""));/* #481 D3 */wantedLossRecords(_wLoss,_ilB,ilOff[ili],_ilSheet,R.muts.length);/* #481 D4 / #591: whether this loss MET a want is settled after the loop, per tag block — only a payment beside it that equals the offer retires (wantedSaleSettle); "Want met" or the ⚠ keep line lands right here, after its receipt, at the post-handler seam (wantedSaleLand; the counter retires through ledgerApply). #591 acceptance 2026-10-12 (probe 29): recorded under the SHEET names the units came from */_clearConsumablePending(null,ilq.base);/* cleanup 1: the lost row took its flag with it (wornPrune retired) *//* #388: nothing is worn that is not carried */}else{
    itemPairMiss(R,"ilMiss",ilq.base,ilq.base,_ilB);
    /* #481 A2 (a): an ambiguous name is refused LOUDLY — two sheet entries share its base name */
    if(_invLastMiss&&_invLastMiss.why==="ambiguous")R.muts.push("⚠ Nothing lost — '"+ilq.base+"' is ambiguous: the sheet has "+_invLastMiss.names.join(" and ")+" (which one?)");
    /* #481 A2 (c): the SALE pair. Where trade is gated (the village) a sale whose item is not on the sheet moves no coin. In an
       adventure the coin is KEPT (a reward and an unrelated miss share a reply) and the GM is asked; never a silent mint. */
    /* #510: where trade is gated the sale was checked whole above, so a miss with coin in is an adventure's: the coin is kept */
    if(R.goldIn>0){R.muts.push("⚠ '"+ilq.base+"' is not on the sheet — coin kept");worldState.itemNotHeldPing={turn:R.turn,item:ilq.base};}
    if(typeof console!=="undefined")console.warn("[tags] ITEM_LOST: no inventory entry matches '"+ilq.base+"' — nothing removed, no receipt minted (#136⑤, the live t1530 -none class)");}}
  if(_wLoss.length)R.wantSettle=wantedSaleSettle(R,text,_wLoss);/* #591 (acceptance 2026-10-12, probe 30): settled here — the retirements land now, as before — and LANDED at the post-handler seam (wantedSaleLand), which settles again if a later handler put a unit back */}},
// #60b: the CONSUMABLE CHECK's negative answer. Not a sheet mutation — it records that the GM
// confirmed "not spent" at the item's current count, so the check stops re-asking (see
// _stampItemKept, api.js, for the feedback loop this closes). Ordered AFTER ITEM_LOST so the
// latched count reflects any spend applied in the same response. No R.muts push: nothing changed
// on the sheet, and a "kept" line in the mutation summary would be noise.
// #176: relabel a carried item in place (renameInventoryItem, api.js — count kept, position
// kept, unknown/collision refuse LOUDLY). Ordered AFTER ITEM_GAINED/ITEM_LOST so a same-response
// undo-the-stack correction settles before the relabel.
{t:"ITEM_RENAMED",apply:function(text,R){var irTags=text.match(/\[ITEM_RENAMED:([^|\]]+)\|([^\]]+)\]/g)||[];var iri;for(iri=0;iri<irTags.length;iri++){var irm=irTags[iri].match(/\[ITEM_RENAMED:([^|\]]+)\|([^\]]+)\]/);if(!irm)continue;renameInventoryItem(worldState.character.inventory,irm[1].trim(),irm[2].trim(),R,null);/* a rename keeps the row and its flag — nothing to move (cleanup 1: wornRename retired) */}}},
{t:"ITEM_KEPT",apply:function(text,R){var ikTags=text.match(/\[ITEM_KEPT:([^\]]+)\]/g)||[];var iki;for(iki=0;iki<ikTags.length;iki++){var ikm=ikTags[iki].match(/\[ITEM_KEPT:([^\]]+)\]/);if(!ikm)continue;_stampItemKept(null,worldState.character.inventory,ikm[1].trim());}}},
/* #481 A4: the three movement rows apply through ONE walker, applyPlaceTimeline (defined below the table) */
{t:"LOCATION",apply:function(text,R){applyPlaceTimeline(text,R);}},
{t:"SUBLOCATION",apply:function(){/* #481 A4: applied, in text order, by the LOCATION row's walker (applyPlaceTimeline) */}},
{t:"SUBLOCATION_LEAVE",apply:function(text,R){__tagNearMiss(text,R,"SUBLOCATION_LEAVE","^$","[SUBLOCATION_LEAVE] — it takes no operand");/* T6: [SUBLOCATION_LEAVE:x] is no leave *//* #481 A4: applied, in text order, by the LOCATION row's walker (applyPlaceTimeline) */}},
/* You are here (owner rulings 2026-11-06): the GM says where a place it names belongs on the drawn map — "near A", "between A and B",
   or "at A" (the story's place IS the map's A). RECORDED here as worldState.placeDecls for the turn's map follow (game.js, after
   the parser), which reads, acts and clears them; the parser never touches the map. ENGINE-ONLY tier: taught by the MAP block. */
{t:"MAP_REVEAL",apply:function(text,R){if(typeof atlasKnowledgeActive==="function"&&atlasKnowledgeActive())R.mapReveals=atlasKnowledgeRead(text,R);}},
{t:"MAP_PLACE",apply:function(text,R){var mpTags=text.match(/\[MAP_PLACE:([^|\]]+)\|([^\]]+)\]/g)||[],mpi,mpm;if(!mpTags.length)return;worldState.placeDecls=[];
  for(mpi=0;mpi<mpTags.length;mpi++){mpm=mpTags[mpi].match(/\[MAP_PLACE:([^|\]]+)\|([^\]]+)\]/);if(!mpm)continue;worldState.placeDecls.push({name:mpm[1].trim(),where:mpm[2].trim(),turn:R.turn});R.muts.push("Map place: "+mpm[1].trim()+" — "+mpm[2].trim());}}},
{t:"SCENE_REF",apply:function(text,R){var ts=text.match(/\[SCENE_REF:([^|\]]+)\|([^\]]+)\]/g)||[],i;for(i=0;i<ts.length;i++){var m=ts[i].match(/\[SCENE_REF:([^|\]]+)\|([^\]]+)\]/);if(m)sceneRefBind(m[1].trim(),m[2].trim(),R);}}},
{t:"SCENE_NOT",apply:function(text,R){__tagNearMiss(text,R,"SCENE_NOT","^\\[SCENE_NOT:[^|\\]]+\\|[^|\\]]+\\|(explicit|inference)\\]$","[SCENE_NOT:handle|Entity|explicit-or-inference] — a dropped negative weakens the death gate");var ts=text.match(/\[SCENE_NOT:([^|\]]+)\|([^|\]]+)\|(explicit|inference)\]/g)||[],i;for(i=0;i<ts.length;i++){var m=ts[i].match(/\[SCENE_NOT:([^|\]]+)\|([^|\]]+)\|(explicit|inference)\]/);if(m)sceneRefExclude(m[1].trim(),m[2].trim(),m[3].trim(),R);}}},
{t:"SCENE_REVEAL",apply:function(text,R){var ts=text.match(/\[SCENE_REVEAL:([^|\]]+)\|([^\]]+)\]/g)||[],i;for(i=0;i<ts.length;i++){var m=ts[i].match(/\[SCENE_REVEAL:([^|\]]+)\|([^\]]+)\]/);if(m)sceneRefReveal(m[1].trim(),m[2].trim(),R);}}},
{t:"SCENE_DEATH",apply:function(text,R){var ts=text.match(/\[SCENE_DEATH:([^\]]+)\]/g)||[],i;for(i=0;i<ts.length;i++){var m=ts[i].match(/\[SCENE_DEATH:([^\]]+)\]/);if(m)sceneRefDeath(m[1].trim(),R);}}},
/* #216: read-only — compares, never moves. MUST precede TIME/TIME_ADVANCE/REST in table order:
   the declaration describes the scene's OPENING, i.e. the clock the GM read in its prompt,
   so it is judged before any of this response's own advances land. */
{t:"TIME_CHECK",apply:function(text,R){/* NOT nc — shipped with nc:1 by mistake (v1.700), which made the every-response declaration trip the UA27 no-combat warn on every peaceful turn */var tcTag=text.match(/\[TIME_CHECK:([^\]]+)\]/);if(tcTag&&typeof clockCheckDeclared==="function")clockCheckDeclared(tcTag[1].trim());}},
{t:"TIME",apply:function(text,R){/* audit 2026-11-19, T5: the LAST [TIME:] of the reply — the state the reply ends in, and the tag clockNamedWake reads (#389). Reading the first, a reply that opened at dusk and woke at dawn after a rest was reconciled against dusk: a false "reconcile skipped" and a stale time of day. */var _timeAll=text.match(/\[TIME:([^\]]+)\]/g)||[],timeTag=_timeAll.length?_timeAll[_timeAll.length-1].match(/\[TIME:([^\]]+)\]/):null;if(timeTag){worldState.world.time=timeTag[1].trim();R.timeText=timeTag[1].trim();/* #131: the tail reconciles the clock to this AFTER TIME_ADVANCE/REST land */R.muts.push("Time: "+timeTag[1].trim());}}},
{t:"SOUNDSCAPE",apply:function(text,R){R.audioCandidates=(text.match(/\[SOUNDSCAPE:([^\]]*)\]/g)||[]).map(function(x){return x.slice(12,-1);});
  /* #481 E5: a lone classification that parses with invented content words files WITHOUT them (audioParseProfile); the parser tail
     says which on the summary line, and the console hears it here, once. Two candidates are refused whole at filing — nothing to say. */
  if(R.audioCandidates.length===1&&typeof audioParseProfile==="function"){var _sv=audioParseProfile(R.audioCandidates[0]);
    if(_sv.ok&&_sv.dropped){R.audioDropped=_sv.dropped;if(typeof console!=="undefined")console.info("[audio] soundscape words left out (not in AUDIO_CONTENTS): "+_sv.dropped.join(", "));}}}},
{t:"WEATHER",apply:function(text,R){var wxTag=text.match(/\[WEATHER:([^\]]+)\]/);if(wxTag){worldState.world.weather=wxTag[1].trim();R.muts.push("Weather: "+wxTag[1].trim());}}},
// ── #73 campaign clock ──────────────────────────────────────────────────────────────────────
// [TIME_ADVANCE:N] advances the elapsed-minutes clock. The GM emits a natural-unit ESTIMATE
// (2h / 30m / 1d 6h / bare=minutes); clockAdvance does the arithmetic, clamps >=1, monotonic.
// Multiple occurrences in one response sum (a travel turn may tag legs). A jump here is exactly
// what scheduleDue()'s threshold check is built to survive (rest 6h past a 1h deadline).
{t:"TIME_ADVANCE",apply:function(text,R){var ts=text.match(/\[TIME_ADVANCE:([^\]]+)\]/g)||[],i;if(!ts.length)return;
  // #89 (v1.433): a [REST:long] in the same response OWNS the clock — restSpells rolls it to the
  // next dawn (see the REST entry below), and summing the GM's own sleep-duration estimate on top
  // would overshoot the boundary (advance 8h, then roll to the NEXT dawn = the 28h-sleep class).
  // Absorb them LOUDLY — an under-advance is bounded (<1 day, self-correcting next turn); the
  // alternative over-advance is not.
  if(/\[REST:\s*[Ll][Oo][Nn][Gg]\b[^\]]*\]/.test(text)){R.muts.push("Time tags absorbed by the rest (the clock rolls to dawn instead)");return;}
  var want=0;for(i=0;i<ts.length;i++){var m=ts[i].match(/\[TIME_ADVANCE:([^\]]+)\]/);if(m){var _d=parseDuration(m[1]);want+=(_d<1?1:_d);if(!durationReadable(m[1])){R.muts.push("⚠ [TIME_ADVANCE:"+m[1].trim()+"] is not a duration the clock reads — one minute passed; write minutes, hours, days or weeks (2h, 3 days)");if(typeof console!=="undefined")console.warn("[clock] TIME_ADVANCE operand not read as a duration: "+m[1]+" (audit T4)");}}}/* per-tag minimum 1, as clockAdvance always enforced */
  // #89 review verdict (todo_checkWithFable #3): cap a single response's advance LOUDLY — a
  // legitimate "three weeks pass" fits; "9999d" (27 years) is a malformed tag, and applying it
  // silently was the flagged no-silent-failures class.
  var capped=false;
  if(want>CLOCK_MAX_RESPONSE_ADVANCE){console.warn("[clock] TIME_ADVANCE of "+want+"m exceeds the per-response cap ("+CLOCK_MAX_RESPONSE_ADVANCE+"m / 30 days) — clamped. Malformed tag?");capped=true;want=CLOCK_MAX_RESPONSE_ADVANCE;}
  var added=clockAdvance(want);
  if(added>0)R.muts.push("Time +"+added+"m ("+clockFmt()+")"+(capped?" ⚠ clamped to 30d — check the tag":""));}},
// [SCHEDULE:label|when] stores an ABSOLUTE due-time (now+when); the countdown is COMPUTED every
// turn by buildClockBlock, never stored — the anti-hallucination heart of #73.
{t:"SCHEDULE",apply:function(text,R){__tagNearMiss(text,R,"SCHEDULE","^\\[SCHEDULE:[^|\\]]+\\|[^\\]]+\\]$","[SCHEDULE:what|when] — a deadline needs its when half");var ss=text.match(/\[SCHEDULE:([^\]]+)\]/g)||[],i;for(i=0;i<ss.length;i++){var m=ss[i].match(/\[SCHEDULE:([^|\]]+)\|([^\]]+)\]/);if(!m)continue;/* audit 2026-11-19, T4: a when the clock cannot read ("10 months", "after the feast") used to be scheduled ONE MINUTE out and reported to the GM as imminent. It is kept as a pending event with no clock time, and said. */if(!durationReadable(m[2])){var _sfe=(typeof fileFutureEvent==="function")?fileFutureEvent(m[2].trim(),"",m[1].trim(),R.turn):null;/* #777 review: a when written in words ("in two days") IS read by the pending store's stricter reader and scheduled there — say what happened, never "not put on the clock" for an entry that is on it */if(_sfe&&typeof _sfe.dueMin==="number"){R.muts.push("Scheduled: "+_sfe.label+" ("+fmtGap(_sfe.dueMin-clockNow())+")");continue;}R.muts.push("⚠ [SCHEDULE:"+m[1].trim().slice(0,60)+"] not put on the clock — \""+m[2].trim().slice(0,60)+"\" is not a duration it reads (minutes, hours, days, weeks); kept as a pending event");if(typeof console!=="undefined")console.warn("[clock] SCHEDULE when-half not read as a duration: "+ss[i]+" (audit T4)");continue;}var ev=scheduleAdd(m[1],m[2]);/* T7 */if(!ev&&scheduleAdd._lastRefusal){R.muts.push("⚠ Not scheduled: "+m[1].trim().slice(0,60)+" — "+scheduleAdd._lastRefusal);continue;}if(ev&&scheduleAdd._lastCut)R.muts.push("⚠ Schedule label cut to "+SCHEDULE_LABEL_MAX+" characters");if(ev){var _sf=scheduleAdd._lastFold;if(_sf&&_sf.from&&String(_sf.from).toLowerCase()!==String(ev.label).toLowerCase())R.muts.push("Schedule folded: \""+_sf.from+"\" is the existing deadline \""+ev.label+"\" ("+fmtGap(ev.dueMin-clockNow())+")");/* #235: the old line paired the KEPT label with the NEW countdown and hid the fold entirely */else R.muts.push("Scheduled: "+ev.label+" ("+fmtGap(ev.dueMin-clockNow())+")");}}}},
{t:"SCHEDULE_RESOLVED",apply:function(text,R){var ss=text.match(/\[SCHEDULE_RESOLVED:([^\]]+)\]/g)||[],i;for(i=0;i<ss.length;i++){var m=ss[i].match(/\[SCHEDULE_RESOLVED:([^\]]+)\]/);if(!m)continue;var _srN=scheduleRemove(m[1]);if(_srN===1)R.muts.push("Event resolved: "+m[1].trim());else if(_srN>1){var _srL=scheduleRemove._lastRemoved||[];R.muts.push("Event resolved: '"+m[1].trim()+"' matched "+_srN+" deadlines — all retired: "+_srL.join("; "));if(typeof console!=="undefined")console.warn("[clock] SCHEDULE_RESOLVED '"+m[1].trim()+"' retired "+_srN+" deadlines by substring — "+_srL.join("; ")+" (#270/f66: matching is deliberate; the count is now honest)");}}}},
{t:"SCHEDULE_CANCEL",apply:function(text,R){var ss=text.match(/\[SCHEDULE_CANCEL:([^\]]+)\]/g)||[],i;for(i=0;i<ss.length;i++){var m=ss[i].match(/\[SCHEDULE_CANCEL:([^\]]+)\]/);if(!m)continue;var _scN=scheduleRemove(m[1]);if(_scN===1)R.muts.push("Event cancelled: "+m[1].trim());else if(_scN>1){var _scL=scheduleRemove._lastRemoved||[];R.muts.push("Event cancelled: '"+m[1].trim()+"' matched "+_scN+" deadlines — all retired: "+_scL.join("; "));if(typeof console!=="undefined")console.warn("[clock] SCHEDULE_CANCEL '"+m[1].trim()+"' retired "+_scN+" deadlines by substring — "+_scL.join("; ")+" (#270/f66)");}}}},
/* #512: a description files on the place where the TAG happened (rPlaceAt, #481 A4) — the GM answers the engine's "describe this
   place" ask and moves on in the same reply, so a town description written before [SUBLOCATION:] is the town's, never the
   venue's (Magnimar's words were permanent canon on the Silk and Steam Bathhouse at t2477). */
{t:"LOCATION_DESC",apply:function(text,R){var ldesc=text.match(/\[LOCATION_DESC:([^\]]+)\]/);if(ldesc)fileLocationDesc(ldesc[1],rPlaceAt(R,ldesc.index));}},
{t:"LOCATION_SIZE",apply:function(text,R){var lsize=text.match(/\[LOCATION_SIZE:([^|\]]+)\|([^\]]+)\]/);if(lsize){var lsKey=currentNodeKey();/* UA9 */if(memory.map&&memory.map.nodes[lsKey]){memory.map.nodes[lsKey].size=lsize[1].trim();memory.map.nodes[lsKey].travelMins=parseInt(lsize[2])||null;}}}},
/* #6 phase E: a third operand names the place the item files to ([LOCATION_ITEM:name|placed|Frizwick's house]); every
   refusal (missing node, `taken` in a kind whose stash has no actor) is LOUD — mutation log + console — never a silent
   drop; the last move is recorded for Car Mode's spoken undo (undoLastItemMove, game.js). */
/* #408 ①: the room graph — [LAYOUT:room|size|features|to; room|…] files a place's rooms and how they connect on the
   CURRENT node (ordered after LOCATION/SUBLOCATION so it lands on the new node). ENGINE-ONLY tier: the standing doc never
   carries it; the #408 ② ask note teaches it where a record is wanted. Every refusal is loud and files nothing. */
{t:"LAYOUT",apply:function(text,R){var lts=text.match(/\[LAYOUT:([^\]]*)\]/g)||[],li;for(li=0;li<lts.length;li++){var lb=lts[li].slice(8,-1);var lr=(typeof fileLayout==="function")?fileLayout(lb,R.turn,"gm",(typeof lastAction==="string")?lastAction:""):{ok:false,reason:"fileLayout missing"};/* #408 ③: the player's own last action is the voice gate's evidence */
  if(!lr.ok){R.muts.push("⚠ [LAYOUT:] refused — "+lr.reason);if(typeof console!=="undefined")console.warn("[tags] LAYOUT refused at "+(lr.key||"the current node")+": "+lr.reason+" — nothing filed (#408)");continue;}
  R.muts.push((lr.voiced?"Layout changed at the player's word: ":"Layout: ")+lr.rooms+" room"+(lr.rooms>1?"s":"")+" on record");}}},
/* #415: the narrated door — [EXIT:name|note] files a way the GM described that has no place on record, write-once on the
   CURRENT node (after LOCATION/SUBLOCATION so it lands on the new node). ENGINE-ONLY tier: the geo block's UNEXPLORED WAYS
   line teaches it every turn. Every refusal is loud and files nothing; a duplicate is a benign skip; the note is display only. */
{t:"EXIT",apply:function(text,R){if(typeof atlasKnowledgeActive==="function"&&atlasKnowledgeActive()){atlasKnowledgeExitApply(text,R);return;}var exs=text.match(/\[EXIT:([^\]]*)\]/g)||[],xi;for(xi=0;xi<exs.length;xi++){var xb=exs[xi].slice(6,-1),xp=xb.indexOf("|"),xn=xp<0?xb:xb.slice(0,xp),xt=(xp<0?"":xb.slice(xp+1)).trim();
  var xr=(typeof fileExit==="function")?fileExit(xn,xt,R.turn):{ok:false,reason:"fileExit missing"};
  if(!xr.ok){R.muts.push("⚠ [EXIT:] refused — "+xr.reason);if(typeof console!=="undefined")console.warn("[tags] EXIT refused at "+(xr.key||"the current node")+": "+xr.reason+" — nothing filed (#415)");continue;}
  if(xr.dup){if(typeof console!=="undefined"&&console.debug)console.debug("[tags] EXIT '"+xr.name+"' already on record at "+xr.key+" — skipped (#415)");continue;}
  R.muts.push("Exit: "+xr.name+(xt?" ("+xt+")":"")+" — "+xr.open+" of "+EXIT_CAP+" open ways here");}}},
/* #408 ④: a fourth operand pins the placed row to a room ([LOCATION_ITEM:name|placed|<place>|<room, spot>]) — additive, never a rename. */
{t:"LOCATION_ITEM",apply:function(text,R){__tagNearMiss(text,R,"LOCATION_ITEM","^\\[LOCATION_ITEM:[^|\\]]+\\|(placed|taken)(\\|[^|\\]]+)?(\\|[^|\\]]+)?\\]$","[LOCATION_ITEM:name|placed-or-taken]");var locItms=text.match(/\[LOCATION_ITEM:([^|\]]+)\|(placed|taken)(?:\|([^|\]]+))?(?:\|([^|\]]+))?\]/g)||[];var lii,liOff=tagOffsets(text,/\[LOCATION_ITEM:([^|\]]+)\|(placed|taken)(?:\|([^|\]]+))?(?:\|([^|\]]+))?\]/);for(lii=0;lii<locItms.length;lii++){var lip=locItms[lii].match(/\[LOCATION_ITEM:([^|\]]+)\|(placed|taken)(?:\|([^|\]]+))?(?:\|([^|\]]+))?\]/);if(!lip)continue;var _lnm=lip[1].trim(),_lact=lip[2],_lplace=lip[3]?lip[3].trim():null,_lroom=(lip[4]&&_lact==="placed")?lip[4].trim():null,_liB=rBlockAt(R,text,liOff[lii]);/* #518: the pair notes are this tag's block's */
  if(_lact==="taken"&&typeof kindDef==="function"&&kindDef().stashQuantities){R.muts.push("⚠ Stash refused — [LOCATION_ITEM:"+_lnm+"|taken] names no actor; nothing leaves a stash but by its owner's hand (kind: village)");if(typeof console!=="undefined")console.warn("[tags] LOCATION_ITEM taken refused in the village (no actor): "+_lnm);worldState.stashRefusedPing={turn:R.turn,item:_lnm,action:"taken",reason:"a stash take names no actor"};/* #481 A3: the GM is told */continue;}
  /* #481 A2 (b): the stow pair — a placement whose [ITEM_LOST:] half matched nothing places nothing (the item never left the pack) */
  if(_lact==="placed"&&itemPairMissed(R,_lnm,_liB)){R.muts.push("⚠ Nothing placed — '"+_lnm+"' is not on the hero's sheet (its [ITEM_LOST:] matched nothing)");if(typeof console!=="undefined")console.warn("[tags] LOCATION_ITEM placed withheld for '"+_lnm+"': the paired ITEM_LOST missed (#481 A2)");continue;}
  /* #518 ⑮ ⑯ (acceptance 2026-10-12): the stow shares the gift's rule. A placement was refused only through itemPairMissed (a loss
     that MISSED), so one torch lost and two placements of it filed two, and [ITEM_LOST:Torch x3][LOCATION_ITEM:Torch x3|placed] with
     one torch held filed three — the tag's count, never the units that left the pack. Now the units still standing in the block
     bound the placement: none left refuses (said), fewer than the tag names cuts the placement (said), and the move record below
     consumes the units placed, so a loss unit is placed ONCE. A placement with no loss in its block (null) is untouched. */
  if(_lact==="placed"){var _lHits=itemPairCount(R,"ilHits",_lnm,_liB),_lq=_qtyParse(_lnm);
    if(_lHits===0){R.muts.push("⚠ Nothing placed — '"+_lq.base+"': every unit this block's [ITEM_LOST:] took is already given, placed or back in the pack (#518)");if(typeof console!=="undefined")console.warn("[tags] LOCATION_ITEM placed withheld for '"+_lnm+"': the block's loss units are all paired (#518)");continue;}
    if(_lHits!==null&&_lHits<_lq.n){R.muts.push("⚠ Placement of "+_lq.base+" x"+_lq.n+" cut to "+(_lHits>1?"x"+_lHits:"one")+" — "+_lHits+" of this block's lost unit"+(_lHits>1?"s":"")+" left to place (#518)");_lnm=_lq.base+(_lHits>1?" x"+_lHits:"");}}
  if(_lact==="placed"&&invFragsHaveFields(itemPairList(R,"ilFrags",_lnm,_liB))){var _lfb=0,_lfx;while((_lfx=itemPairTake(R,"ilFrags",_lnm,_liB))){itemPairTake(R,"ilHits",_lnm,_liB);wantedLossVoid(R,_liB,_lfx.name);/* #591 (acceptance 2026-10-12, probe 30): the unit goes back — its loss sold nothing */if(addInventoryItem(worldState.character.inventory,_lfx.name,_lfx))_lfb++;}R.muts.push("⚠ '"+_lnm+"'"+(_lfb>1?" x"+_lfb:"")+" stays in the pack — it carries fields the chest cannot hold");if(typeof console!=="undefined")console.warn("[tags] LOCATION_ITEM placed refused for '"+_lnm+"': the row carries unknown fields the chest cannot hold — every unit back in the pack with them (#599 c2, I5)");continue;}/* #599 (c2), review 4c: the chest row is name and count — a fragment with fields never downgrades */
  var _liAt=rPlaceAtBlock(R,text,liOff[lii]);/* #481 A4: filed where the tag happened (place-then-leave files in the house); #511 ②: at its block's arrival */
  /* #693 (requirement 6): a NAMED place operand in a block that moves to another building is read where the block began, and said —
     "[LOCATION_ITEM:Ladle|placed|Kitchen][SUBLOCATION_LEAVE][SUBLOCATION:The Ashen Hare]" written in The Old Ram's kitchen leaves the
     ladle in the Old Ram's. The two readings agree in every campaign without a map and inside one building, so #511 ② is untouched there. */
  if(_lplace&&typeof resolvePlaceName==="function"&&typeof placeResolvedByMap==="function"){var _liA0=rPlaceAt(R,liOff[lii]);
    if(_liA0.key!==_liAt.key){var _liR0=resolvePlaceName(_lplace,_liA0.world,_liA0),_liR1=resolvePlaceName(_lplace,_liAt.world,_liAt);
      /* only where the map answered (a room keyed under its building): every campaign without a map keeps #511 ②'s reading to the byte */
      if(_liR0&&(placeResolvedByMap(_liR0)||placeResolvedByMap(_liR1))&&(!_liR1||_liR0.key!==_liR1.key)){_liAt=_liA0;var _liLf=(typeof locDisplayLeaf==="function")?locDisplayLeaf:function(k){return k;};R.muts.push("'"+_lnm+"' — '"+_lplace+"' read where the block began ("+_liLf(_liR0.key)+"), not where it ends ("+(_liR1?_liLf(_liR1.key):"a place the map does not know")+")");}}}
  var _lst=fileLocationItem(_lnm,_lact,R.turn,_lplace,_lroom,_liAt);
  if(!_lst||!_lst.ok){var _lwhy=(_lst&&_lst.reason)||"unknown";R.muts.push("⚠ Stash refused — "+_lnm+" ("+(_lplace||"here")+"): "+_lwhy);if(typeof console!=="undefined")console.warn("[tags] LOCATION_ITEM "+_lact+" refused for '"+_lnm+"' at "+(_lplace||"the current node")+": "+_lwhy+" — nothing mutated");
    /* #481 A2 (d): the stow pair's other half — a refused placement puts back the unit THIS reply's [ITEM_LOST:] removed (Village t216: the core left the pack and landed nowhere) */
    if(_lact==="placed"){var _lpb=null,_lpn=(typeof _qtyParse==="function")?_qtyParse(_lnm).n:1,_lpu=0,_lpi;for(_lpi=0;_lpi<_lpn;_lpi++){var _lpx=itemPairTake(R,"ilHits",_lnm,_liB);if(!_lpx)break;_lpb=_lpx;wantedLossVoid(R,_liB,_lpx);/* #591 (acceptance 2026-10-12, probe 30): the refused placement voids the loss — no sale */addInventoryItem(worldState.character.inventory,_lpx,itemPairTake(R,"ilFrags",_lnm,_liB));_lpu++;}/* #599 (c2): the unit returns with its fragment */if(_lpb){R.muts.push("⚠ '"+_lpb+"'"+(_lpu>1?" x"+_lpu:"")+" stays in the pack — the placement was refused");}}/* #481 D2: a counted placement puts back every unit */
    worldState.stashRefusedPing={turn:R.turn,item:_lnm,action:_lact,place:_lplace||null,reason:_lwhy};/* #481 A3: the GM is told, once */
    continue;}
  if(_lst.roomRefused)R.muts.push("⚠ room refused for "+_lnm+" — "+_lst.roomRefused);/* #408 ④ */
  if(!_lst.noop){/* #481 D9/D1: the move record — what actually moved: the row's units, and the pack half this reply's paired tag landed */
    var _mqm=!!(typeof kindDef==="function"&&kindDef().stashQuantities),_mq=_qtyParse(_lnm),_mu=_mqm?(_lact==="taken"?(_lst.n||1):_mq.n):1,_mpn=null,_mpu=0,_mpi;
    for(_mpi=0;_mpi<_mu;_mpi++){var _mpx=itemPairTake(R,_lact==="placed"?"ilHits":"igHits",_lnm,_liB);if(!_mpx)break;_mpn=_mpx;_mpu++;if(worldState.itemRegistry&&_lact==="placed")R.itemFragment=itemPairTake(R,"ilFrags",_lnm,_liB);}
    stashMoveRecord(R,{name:_mqm?_mq.base:_lnm,units:_mu,action:_lact,key:_lst.key,by:_mpu?worldState.character.name:null,pack:_mpu?{name:_mpn,units:_mpu}:null});}
  R.muts.push((_lact==="placed"?"Left: ":"Taken: ")+_lnm+(_lst.qty>1?" ×"+_lst.qty:"")+(_lplace?" — at "+_lplace:"")+((_lroom&&!_lst.roomRefused)?" — "+_lroom:""));}}},
// #105 (B17): the durable state-change record — a place the party materially changed must never
// again be served as intact. Append-only via fileLocationState (memory.js; the write-once
// description is untouched); read back by buildGeoBlock (current node, beside the frozen
// description) and buildChangedLocationsBlock (the always-present remote roll-up, api.js).
// Ordered AFTER LOCATION so a move + a state note in one response land on the NEW node.
{t:"LOCATION_STATE",apply:function(text,R){var lsTags=text.match(/\[LOCATION_STATE:([^\]]+)\]/g)||[];var lsi,lsOff=tagOffsets(text,/\[LOCATION_STATE:([^\]]+)\]/);for(lsi=0;lsi<lsTags.length;lsi++){var lsm=lsTags[lsi].match(/\[LOCATION_STATE:([^\]]+)\]/);if(!lsm)continue;
  /* #481 A5 (audit 2026-09-29, Fable-approved): an optional |place operand (ENGINE-ONLY — the standing doc does not teach
     it; the GM writes it unasked, t191/t195). It is resolved by the ONE place resolver, or names the world node itself;
     an unresolvable place, an empty half or a second pipe is refused LOUDLY and the text is never stored as the note. */
  var lsAt=rPlaceAt(R,lsOff[lsi]),lsBar=lsm[1].split("|"),lsNote=lsBar[0].trim(),lsWhere="";
  if(lsBar.length>2||!lsNote||(lsBar.length===2&&!lsBar[1].trim())){R.muts.push("⚠ [LOCATION_STATE:] refused — write one note and at most one place: [LOCATION_STATE:note|place] (nothing stored)");if(typeof console!=="undefined")console.warn("[tags] LOCATION_STATE malformed: "+lsTags[lsi].slice(0,120));continue;}
  if(lsBar.length===2){var lsPl=lsBar[1].trim(),lsW=(lsAt&&lsAt.world)?lsAt.world:((typeof locResolve==="function")?locResolve(worldState.world.location):worldState.world.location);
    var lsRp=(typeof resolvePlaceName==="function")?resolvePlaceName(lsPl,lsW,lsAt):null,lsKey=lsRp?lsRp.key:((lsPl.toLowerCase()===String(lsW).toLowerCase()||(typeof locSame==="function"&&locSame(lsPl,lsW)))?lsW:null);/* #693: the place operand is read where the tag stands */
    if(!lsKey){R.muts.push("⚠ [LOCATION_STATE:] refused — '"+lsPl+"' names no place under "+lsW+"; the note was not stored");if(typeof console!=="undefined")console.warn("[tags] LOCATION_STATE place unresolvable: '"+lsPl+"' under "+lsW);continue;}
    if(lsRp&&lsRp.via==="house"&&!memory.map.nodes[lsKey]&&typeof villageHouseEnsure==="function")villageHouseEnsure(lsRp.owner,lsW);/* the arrival's house mint, same path */
    lsAt={key:lsKey,world:lsW};lsWhere=" — at "+((typeof locDisplayLeaf==="function")?locDisplayLeaf(lsKey):lsKey);}
  if(fileLocationState(lsNote,R.turn,lsAt))R.muts.push("Location changed: "+(lsWhere?lsNote.slice(0,60).replace(/\s+$/,""):lsNote.slice(0,60))+lsWhere);}}},
/* #303 WANTS & ECONOMY — [WARES:item|price|note] files a ware on the WORLD node (fileWare: size-capped, clock-expiring, re-statement refreshes); [WARES:none] records an honest empty market; a price outside WARES_PRICE_BAND× of the bible value warns and receipts the canon beside it — the narrated price is never rewritten. [WANTED:item|offer|by] files what someone here wants from the party. */
{t:"WARES",apply:function(text,R){var _wraw=text.match(/\[WARES:[^\]]*\](?:\|[^\[\]\n]*\])*/g)||[],wt=[],_wri,_wrOff=tagOffsets(text,/\[WARES:[^\]]*\](?:\|[^\[\]\n]*\])*/),wtOff=[];
  /* #6 F11 (owner screenshot 2026-09-16, t54 at the trading post): the GM chained several wares into one tag — "[WARES:a|1 gp|n]|b|1 gp|m]|c|1 gp|k]" — so the parser filed one and cleanTxt left "|b|1 gp|m]|c…]" in the prose. Every chained ware files; the contract stays one [WARES:item|price|note] per ware and the warn says so. */
  for(_wri=0;_wri<_wraw.length;_wri++){var _wseg=_wraw[_wri].slice(7,-1).split("]|"),_wsi;if(_wseg.length>1&&typeof console!=="undefined")console.warn("[wares] chained WARES form accepted ("+_wseg.length+" wares in one tag) — the contract is one [WARES:item|price|note] per ware");for(_wsi=0;_wsi<_wseg.length;_wsi++){wt.push("[WARES:"+_wseg[_wsi]+"]");wtOff.push(_wrOff[_wri]);}}
  var wi;for(wi=0;wi<wt.length;wi++){var body=wt[wi].slice(7,-1).trim(),_wat=rPlaceAtBlock(R,text,wtOff[wi]);/* #481 A4; #511 ② the block's arrival */if(/^none$/i.test(body)){if(fileWaresNone(R.turn,_wat))R.muts.push("Market: nothing for sale here");continue;}var parts=body.split("|");if(parts.length<2||!parts[0].trim()||!parts[1].trim()){if(typeof console!=="undefined")console.warn("[wares] [WARES:"+body+"] refused — the form is [WARES:item|price|note] or [WARES:none] (#303)");continue;}
  if(typeof kindDef==="function"&&kindDef().waresPerShop&&!waresNodeFor(R.turn,_wat)){R.muts.push("⚠ Wares refused — "+parts[0].trim()+": not in a shop (kind: village); wares file only from inside the shop that sells them");if(typeof console!=="undefined")console.warn("[wares] [WARES:"+body+"] refused in the village — the hero is not in a shop sub-location (#6 F2)");continue;}
  var _wout={},row=fileWare(parts[0],parts[1],parts.slice(2).join("|"),R.turn,_wout,_wat);if(!row)continue;var rec="For sale: "+row.item+" — "+row.price;
  if(_wout.pinned)rec+=" (pinned to canon; quoted "+_wout.pinned.from+")";else if(_wout.anchored)rec+=" (first quote kept; re-quoted "+_wout.anchored.quoted+")";
  if(_wout.evicted&&_wout.evicted.length)R.muts.push("Shelf full — dropped: "+_wout.evicted.join(", ")+" (this shop holds "+WARES_CAP_SHOP+")");var canon=(typeof itemLookup==="function")?itemLookup(row.item):null;var cg=(typeof itemValueCp==="function")?itemValueCp(canon):null;var pg=row.cp!=null?Math.round(row.cp/(row.per||1)):null;var band=(typeof WARES_PRICE_BAND==="number")?WARES_PRICE_BAND:3;if(cg&&pg&&(pg>cg*band||pg<cg/band)){if(typeof console!=="undefined")console.warn("[wares] "+row.item+" priced "+row.price+" against a bible value of "+fmtCoin(cg)+" — outside the "+band+"× band; the narrated price stands, canon shown beside it (#303)");rec+=" (canon "+((canon&&canon.value)?String(canon.value).trim():fmtCoin(cg))+")";/* #481 D5; #598 copper */}R.muts.push(rec);}}},
{t:"WANTED",apply:function(text,R){var wt=text.match(/\[WANTED:([^\]]*)\]/g)||[];var wi,wdOff=tagOffsets(text,/\[WANTED:([^\]]*)\]/);for(wi=0;wi<wt.length;wi++){var parts=wt[wi].slice(8,-1).split("|");if(parts.length<2||!parts[0].trim()){if(typeof console!=="undefined")console.warn("[wanted] "+wt[wi]+" refused — the form is [WANTED:item|offer|by] (#303)");continue;}var row=fileWanted(parts[0],parts[1],parts[2],R.turn,rPlaceAtBlock(R,text,wdOff[wi]));if(row)R.muts.push("Wanted here: "+row.item+(row.by?" (by "+row.by+")":""));if(row&&fileWanted.lastEvicted&&fileWanted.lastEvicted.length)R.muts.push("Wanted evicted (cap "+((typeof WANTED_CAP!=="undefined")?WANTED_CAP:4)+"): "+fileWanted.lastEvicted.join(", "));/* audit C8 */}}},
{t:"NPC_ALIAS",apply:function(text,R){var npcAliasTags=text.match(/\[NPC_ALIAS:([^|\]]+)\|([^\]]+)\]/g)||[];var alii;for(alii=0;alii<npcAliasTags.length;alii++){var alp=npcAliasTags[alii].match(/\[NPC_ALIAS:([^|\]]+)\|([^\]]+)\]/);if(!alp)continue;var alCanon=alp[1].trim(),alAlias=alp[2].trim();
  /* #504: the canonical operand names a record EXACTLY — its key or a registered alias (never consolidation). The raw operand used to
     create a second record under a name that was already someone's alias ("The Ferrywoman" beside Isolde Marsh, who is known by it:
     the fuzzer's alias-shadow class), and a name aliased to itself made a record its own alias. */
  var _alRef=npcAliasOperand(alCanon),_alHero=_alRef.kind==="hero",_alOwn=_alRef.key;/* #604: a 'hero' answer names the hero — an alias on her retired memory record (a hero swap keeps it) used to leave the raw operand here, and the NPC upsert below minted a record under the hero's own alias (the fuzzer's ALIAS-SHADOW class at v1.1191) */
  var _alShape=npcAliasWriteIssue(_alRef);if(_alShape){identityAdmissionWarn(_alShape,R);continue;}
  if(_alRef.kind==="ambiguous"){identityAdmissionWarn("ambiguous NPC alias owner '"+alCanon+"'",R);continue;}if(_alOwn)alCanon=_alOwn;
  /* a ° key is a filing key, not a name: never an alias of anyone, and as a canonical only while it is a live record (a folded one reads as where it went, above) */
  if(/ °t\d+$/.test(alAlias)||(/ °t\d+$/.test(alCanon)&&!memory.npcs[alCanon])){if(typeof console!=="undefined")console.warn("[identity] [NPC_ALIAS:"+alCanon+"|"+alAlias+"] refused — a ° filing key is not a name (#504)");R.muts.push("⚠ NPC alias refused: '"+(/ °t\d+$/.test(alAlias)?alAlias:alCanon)+"' is a filing key, not a name");continue;}
  if(alCanon===alAlias){if(typeof console!=="undefined")console.warn("[identity] [NPC_ALIAS:"+alCanon+"|"+alAlias+"] ignored — a record is never its own alias (#504)");R.muts.push("⚠ NPC alias ignored: '"+alAlias+"' is the record's own name");continue;}
  /* an alias that is another record's own key, or already another record's alias, is a MERGE claim in alias clothing: refused with the tag that says it (one alias on two records resolves to whichever is scanned first — a silent coin toss). The hero too: a live record's name is never her epithet (that is a swap, not an alias). */
  var _alDest=npcAliasOperand(alAlias),_alHas=_alDest.kind==="known"?_alDest.key:null;
  _alShape=npcAliasWriteIssue(_alDest);if(_alShape){identityAdmissionWarn(_alShape,R);continue;}
  if(_alDest.kind==="ambiguous"){identityAdmissionWarn("ambiguous NPC alias name '"+alAlias+"'",R);continue;}
  if(_alHas&&_alHas!==alCanon){
    if(memoryNpcIsPlayer(alCanon)||memoryNpcIsPlayer(alAlias)){identityAdmissionWarn("the player cannot enter an NPC merge proposal; '"+alAlias+"' is already "+_alHas+"'s name",R);continue;}
    if(_alRef.kind==="new"&&!_alOwn){var _alLater=identityDeferredAliasMatch(R,alCanon,_alHas);if(_alLater){_alLater.attempted=true;continue;}identityAdmissionWarn("canonical '"+alCanon+"' is not on file; register it first. '"+alAlias+"' is already "+_alHas+"'s name",R);continue;}
    var _alMergeIssue=identityAliasIssue(alCanon,alAlias,R.aliasClaims,identityNpcOwner(_alHas));
    if(_alMergeIssue){identityAdmissionWarn(_alMergeIssue,R);continue;}
    if(w2MergePropose(alCanon,_alHas,"NPC_MERGE",R))R.muts.push("⚠ NPC alias merge proposed, not applied: '"+_alHas+"' into "+alCanon+" needs exact confirmation; '"+alAlias+"' is already "+_alHas+"'s name");continue;
  }
  // #47 (v1.268): a player-name (or literal "player") match is an EPITHET — character schema,
  // NOT NPC memory. Must short-circuit BEFORE the memory.npcs upsert below: the legacy path
  // would otherwise create a memory.npcs entry FOR THE PLAYER (the identity leak the design
  // rejected). Known accepted edge: an NPC who genuinely shares the player's exact name gets
  // their aliases routed here — the campaign can't distinguish them in prose either.
  var _plNm=(worldState.character&&worldState.character.name)||"";
  if(typeof memoryNpcIsPlayer==="function"&&memoryNpcIsPlayer(alAlias)&&!memoryNpcIsPlayer(alCanon)){if(typeof console!=="undefined")console.warn("[identity] [NPC_ALIAS:"+alCanon+"|"+alAlias+"] refused — '"+alAlias+"' is the player's own name (#504)");R.muts.push("⚠ NPC alias refused: '"+alAlias+"' is the player's own name");continue;}
  var _alIssue=identityAliasIssue(alCanon,alAlias,R.aliasClaims);if(_alIssue){identityAdmissionWarn(_alIssue,R);continue;}
  if(/^player$/i.test(alCanon)||(_plNm&&alCanon.toLowerCase()===_plNm.toLowerCase())||(typeof memoryNpcIsPlayer==="function"&&memoryNpcIsPlayer(alCanon))){/* #504: the hero's registered epithets route here too */
    if(!worldState.character.aliases)worldState.character.aliases=[];
    if(worldState.character.aliases.indexOf(alAlias)<0){
      worldState.character.aliases.push(alAlias);
      relationshipRekeyEntity(_plNm,alAlias);/* #168 W7: player epithets cannot leave a second directed edge or unreachable staged decision. */
      R.muts.push("Epithet: "+alAlias);
      if(typeof showToast==="function")showToast("✦ Epithet earned: "+alAlias);
    }
    continue;
  }
  // A party member's epithet lands on the SHEET (display) *and* falls through to the normal
  // memory alias (resolution) — the two alias layers stay distinct but a companion has both.
  // (PC↔NPC swap symmetry: _switchPlayerCharacter promotes charSheet→character wholesale, so
  // aliases[] rides automatically — no swap-path code needed.)
  var _alCs=findCompanionChar(alCanon);
  if(_alCs){if(!_alCs.aliases)_alCs.aliases=[];if(_alCs.aliases.indexOf(alAlias)<0)_alCs.aliases.push(alAlias);}
  if(!memory.npcs[alCanon])memory.npcs[alCanon]={attitude:"unknown",knowledge:[],events:[],aliases:[]};if(!memory.npcs[alCanon].aliases)memory.npcs[alCanon].aliases=[];if(memory.npcs[alCanon].aliases.indexOf(alAlias)<0)memory.npcs[alCanon].aliases.push(alAlias);var _alWs=wsNpcByName(alCanon);if(_alWs){if(!_alWs.aliases)_alWs.aliases=[];if(_alWs.aliases.indexOf(alAlias)<0)_alWs.aliases.push(alAlias);}relationshipRekeyEntity(alCanon,alAlias);if(typeof guestbookRekeyName==="function")guestbookRekeyName(alCanon,alAlias);/* #173 amendment ④: a record filed while the alias was the working name folds under the canonical */R.muts.push("Alias: "+alAlias+" -> "+alCanon);}}},
{t:"NPC_MERGE",apply:function(text,R){var npcMergeTags=text.match(/\[NPC_MERGE:([^|\]]+)\|([^\]]+)\]/g)||[];var mgii;for(mgii=0;mgii<npcMergeTags.length;mgii++){var mgp=npcMergeTags[mgii].match(/\[NPC_MERGE:([^|\]]+)\|([^\]]+)\]/);if(!mgp)continue;var mgCanon=mgp[1].trim(),mgDupe=mgp[2].trim();
  /* #504: ONE reading of the operands, shared with the W2 gate (npcMergeAnswer, identity.js). An answer to the name-collision note lands
     (same / new / keep) or is refused loudly here, with or without scene refs; a plain merge keeps its raw operands and the rules below. */
  var _mgTag=R.viaTag||"NPC_MERGE",_mgAns=(typeof npcMergeAnswer==="function")?npcMergeAnswer(_mgTag,mgCanon,mgDupe):{kind:"plain",canon:mgCanon,dupe:mgDupe};
  if(_mgAns.kind==="refused"){npcMergeRefuse(_mgTag,mgCanon,mgDupe,_mgAns,R);continue;}
  if(_mgAns.kind==="keep"){delete memory.npcs[_mgAns.dupe].provisional;memory.npcs[_mgAns.dupe].titleSettled=R.turn;R.muts.push(_mgAns.dupe+": another person — keeps the name");if(typeof console!=="undefined")console.warn("[identity] '"+_mgAns.dupe+"' is another person and keeps the name (#504)");continue;}
  if(mgCanon!==mgDupe&&_mgAns.canon===_mgAns.dupe&&memory.npcs[_mgAns.canon]){if(typeof console!=="undefined")console.info("[identity] [NPC_MERGE:"+mgCanon+"|"+mgDupe+"] names one record ('"+_mgAns.canon+"') twice — nothing to do (a repeated answer prints one receipt, #504)");continue;}
  mgCanon=_mgAns.canon;mgDupe=_mgAns.dupe;/* the operands as the reader resolved them: exact key, registered alias, case, a folded ° key's destination; a name on no record stays as written */
  /* the gate read this tag BEFORE the table; an earlier tag of the same reply can change what it names (an answer folds the provisional, and a
     second tag's operand now resolves to the established person). A plain merge under scene refs is re-judged HERE, on the state it will act on:
     unconfirmed, it is proposed and refused, never folded (the fuzzer's UNCONFIRMED class). */
  if(identityDeferredAliasMatch(R,mgCanon,mgDupe)&&!w2MergeArmed(mgCanon,mgDupe)){R.muts.push("⚠ NPC merge deferred: a same-response alias proposal cannot confirm itself");continue;}
  if((_mgAns.kind==="plain"||_mgAns.kind==="other")&&typeof w2MergeAllowed==="function"&&!w2MergeAllowed(mgCanon,mgDupe,_mgTag)){if(w2MergePropose(mgCanon,mgDupe,_mgTag,R))R.muts.push("⚠ NPC merge proposed, not applied: '"+mgDupe+"' into "+mgCanon+" needs the exact confirmation (the pair changed in this reply)");continue;}
  if(mgCanon===mgDupe){/* #537: a person merged into themselves is nothing to do. The fold below iterated the duplicate's events while pushing onto the SAME array (it ended in "Invalid array length" after a hundred million entries), and its tail deleted the record. With scene refs the gate drops the tag as an unconfirmable proposal; without them it reached here. */if(typeof console!=="undefined")console.warn("[identity] [NPC_MERGE:"+mgCanon+"|"+mgDupe+"] ignored — both operands are one name (#537)");R.muts.push("⚠ NPC merge ignored: '"+mgDupe+"' into itself");continue;}var _imWs=wsNpcByName(mgDupe);if(!memory.npcs[mgDupe]&&!_imWs){/* #504: a duplicate on no record (a mistyped key, a name nobody holds) used to print "Merged:" for nothing */if(typeof console!=="undefined")console.warn("[identity] [NPC_MERGE:"+mgCanon+"|"+mgDupe+"] — '"+mgDupe+"' is on no record; nothing merged (#504)");R.muts.push("⚠ NPC merge: '"+mgDupe+"' is not on file — nothing merged");continue;}if(memory.npcs[mgDupe]||_imWs){/* #156: complete pre-image BEFORE any mutation — every identity merge is reversible by construction (P12); rides the .tnd import whitelist. #272 D5 (f44b): hoisted ABOVE the memory branch — a worldState-only duplicate used to fold with NO pre-image at all; portraits ride as honest markers via _mgPreImageWs. */memArchive().identityMerges.push({domain:"npc",canonical:mgCanon,duplicate:mgDupe,turn:R.turn,records:{mem:memory.npcs[mgDupe]?JSON.parse(JSON.stringify(memory.npcs[mgDupe])):null,ws:_mgPreImageWs(_imWs)}});}/* Both admitted record shapes keep the called name only AFTER the immutable preimage. */if(!memory.npcs[mgCanon])memory.npcs[mgCanon]={attitude:"unknown",knowledge:[],events:[],aliases:[]};if(!memory.npcs[mgCanon].aliases)memory.npcs[mgCanon].aliases=[];/* #531 (acceptance 2026-10-12): the fold carries the duplicate's death (B3 below) — and a merge is a death path too (#319). A death report by a title killed the unarmored provisional; the SAME answer then carried that death onto the armored person it named, which the same report naming her would have refused. Decided ONCE, before either store moves, with the canonical's memory record ensured (the resolver reads its key exactly): an armored living survivor refuses the carried death through plotArmorRefuse — the escape spent, the GM told next turn, said in the summary — and the duplicate's death stays in the merge archive's pre-image. */var _mgCanR0=wsNpcByName(mgCanon),_mgArmorHold=!!(((memory.npcs[mgDupe]&&memory.npcs[mgDupe].dead)||(_imWs&&_imWs.dead))&&!memory.npcs[mgCanon].dead&&!(_mgCanR0&&_mgCanR0.dead)&&typeof plotArmor==="function"&&plotArmor(mgCanon));if(_mgArmorHold)plotArmorRefuse(mgCanon,R,"a merge carried a death");var _mgCalled=!!(memory.npcs[mgDupe]&&memory.npcs[mgDupe].provisional&&memory.npcs[mgDupe].provisional.called);if((!npcIsProvisional(mgDupe)||_mgCalled)&&memory.npcs[mgCanon].aliases.indexOf(mgDupe)<0)memory.npcs[mgCanon].aliases.push(mgDupe);/* Provisional filing keys stay internal; an actual called title remains an alias. */if(memory.npcs[mgDupe]){var mgevs=memory.npcs[mgDupe].events||[],mgevi;for(mgevi=0;mgevi<mgevs.length;mgevi++)memory.npcs[mgCanon].events.push(mgevs[mgevi]);var _mgAuth=memory.npcs[mgDupe].authored||[],_mgAi;for(_mgAi=0;_mgAi<_mgAuth.length;_mgAi++)fileNpcAuthored(memory.npcs[mgCanon],_mgAuth[_mgAi].text,_mgAuth[_mgAi].field);var _mgSecrets=memory.npcs[mgDupe].secrets||[],_mgSi;for(_mgSi=0;_mgSi<_mgSecrets.length;_mgSi++){var _mgS=_mgSecrets[_mgSi];if(_mgS)fileNpcSecret(memory.npcs[mgCanon],_mgS.text,_mgS.revealAct);}var mgkns=memory.npcs[mgDupe].knowledge||[],mgkni;for(mgkni=0;mgkni<mgkns.length;mgkni++){if(memory.npcs[mgCanon].knowledge.indexOf(mgkns[mgkni])<0)memory.npcs[mgCanon].knowledge.push(mgkns[mgkni]);}if(memory.npcs[mgCanon].knowledge.length>12){var mgOv=memory.npcs[mgCanon].knowledge.splice(0,memory.npcs[mgCanon].knowledge.length-12),mgOvi;for(mgOvi=0;mgOvi<mgOv.length;mgOvi++)memArchive().npcKnowledge.push({npc:mgCanon,fact:mgOv[mgOvi],turn:worldState.turn});if(typeof console!=="undefined")console.warn("[memory] #144A: merge truncated "+mgOv.length+" older facts on "+mgCanon+" — archived, not destroyed (the t1265→t1549 Morwen class: ~36 facts across 3 keys silently cut to 12)");R.muts.push("Merge: "+mgOv.length+" older facts on "+mgCanon+" archived");}/* re-slice to the write-site cap after a merge concat (E50 parallel) — pre-#144A this slice DESTROYED the overflow at exactly the moment two half-histories finally united */if(memory.npcs[mgDupe].aliases){var mgals=memory.npcs[mgDupe].aliases,mgali;for(mgali=0;mgali<mgals.length;mgali++){if(mgals[mgali]!==mgCanon&&memory.npcs[mgCanon].aliases.indexOf(mgals[mgali])<0)memory.npcs[mgCanon].aliases.push(mgals[mgali]);}}/* #504: the canonical's own name is never carried in as its alias */if(!memory.npcs[mgCanon].firstEncounter&&memory.npcs[mgDupe].firstEncounter)memory.npcs[mgCanon].firstEncounter=memory.npcs[mgDupe].firstEncounter;if(memory.npcs[mgDupe].dead&&!memory.npcs[mgCanon].dead&&!_mgArmorHold)memory.npcs[mgCanon].dead=memory.npcs[mgDupe].dead;/* B3: a merge must not lose the dupe's death — unless plot armor refused it (#531, above) */if(memory.npcs[mgDupe].titleSettled&&!memory.npcs[mgCanon].titleSettled)memory.npcs[mgCanon].titleSettled=memory.npcs[mgDupe].titleSettled;/* #534 (acceptance 2026-10-12, the fuzzer's STALE at seed 60606): an answered identity stays answered through a later plain merge — the new canonical key used to be stamped a title question of the person the GM had already said she is not */
  /* audit 2026-09-18 C9: the presence stamps and the memory-side pronouns/attitude were the fields the fold forgot — the
     W2 "recorded at the party's current location" limb and the witnessed presence tier lost the sighting the duplicate key
     held. Newer sighting wins; pronouns/attitude: canonical wins, the dupe's fills a blank. */
  (function(_mc,_md){var _mdT=(typeof _md.lastSeenTurn==="number")?_md.lastSeenTurn:-1,_mcT=(typeof _mc.lastSeenTurn==="number")?_mc.lastSeenTurn:-1;
    if(_mdT>_mcT){_mc.lastSeenTurn=_md.lastSeenTurn;if(_md.lastSeenAt!==undefined)_mc.lastSeenAt=_md.lastSeenAt;if(_md.lastSeenSrc!==undefined)_mc.lastSeenSrc=_md.lastSeenSrc;}
    if(typeof _md.lastMentioned==="number"&&!(typeof _mc.lastMentioned==="number"&&_mc.lastMentioned>=_md.lastMentioned))_mc.lastMentioned=_md.lastMentioned;
    if(!_mc.pronouns&&_md.pronouns)_mc.pronouns=_md.pronouns;if(!_mc.attitude&&_md.attitude)_mc.attitude=_md.attitude;})(memory.npcs[mgCanon],memory.npcs[mgDupe]);
  delete memory.npcs[mgDupe];}
  var _mgDupN=wsNpcByName(mgDupe),_mgCanN=wsNpcByName(mgCanon);/* #7: shared lookup (degenerate X|X merge still nets to entry removed, same as the old single-pass else-if) */
  if(_mgDupN){
    if(!_mgCanN){_mgCanN={name:mgCanon,status:_mgDupN.status||"unknown",rel:_mgDupN.rel||"unknown",met:_mgDupN.met||R.turn,partyMember:false,portrait:null,aliases:[]};worldState.npcs.push(_mgCanN);}
    var _mgPortrait=npcPortrait(_mgCanN)||npcPortrait(_mgDupN),_mgPortraitFrom=npcPortrait(_mgCanN)?_mgCanN:_mgDupN;
    var _mgPortraitOffset=_mgPortraitFrom.portraitOffset||(_mgPortraitFrom.charSheet&&_mgPortraitFrom.charSheet.portraitOffset)||null;/* A face and its framing travel together before any sheet adoption. */
    var _mgVoiceRow=_mgCanN.charSheet?null:_mgCanN;/* a pre-existing sheet owns even its cleared fields */
    if(_mgDupN.partyMember)_mgCanN.partyMember=true;
    if(_mgDupN.charSheet&&_mgCanN.charSheet)relationshipMergeSheets(_mgCanN.charSheet,_mgDupN.charSheet,mgCanon,mgDupe);else if(_mgDupN.charSheet&&!_mgCanN.charSheet){_mgCanN.charSheet=_mgDupN.charSheet;_mgCanN.charSheet.name=mgCanon;}
    if(_mgDupN.charSheet&&_mgCanN.charSheet===_mgDupN.charSheet&&_mgDupN.libraryAt!==undefined)_mgCanN.libraryAt=_mgDupN.libraryAt;/* #614: the library stamp names the copy a sheet came from (partyUploadAhead; the hero swap's heroLibraryAt, #427), so it rides with the sheet the survivor ADOPTED (the same object); a survivor keeping its own sheet keeps its own stamp */
    /* #614 (owner ruling 2026-10-12): the Village RESIDENT mark is the OR of both records, as the guestbook's fold ORs residency (guestbookFoldRecords). The fold
       copied party membership, the sheet, the portrait and the standing but never the mark, so a resident merged into a visitor's record or renamed
       by [MERGE:npc|new|old] became a visitor: #593's guard (residentRelWrite keys on the mark) let a colder word land on the neighbour at once. */
    if(_mgDupN.resident&&!_mgCanN.resident){_mgCanN.resident=true;R.muts.push("Resident carried: "+mgDupe+" -> "+mgCanon);}
    if(_mgPortrait&&npcPortraitWrite(_mgCanN,_mgPortrait,"accepted NPC merge "+mgCanon)){
      _mgCanN.portraitOffset=_mgPortraitOffset;
      if(_mgCanN.charSheet)_mgCanN.charSheet.portraitOffset=_mgPortraitOffset?JSON.parse(JSON.stringify(_mgPortraitOffset)):null;
    }else if(!_mgPortrait&&_mgDupN.portraitOffset&&!_mgCanN.portraitOffset)_mgCanN.portraitOffset=_mgDupN.portraitOffset;
    if(_mgDupN.pronouns&&!_mgCanN.pronouns)_mgCanN.pronouns=_mgDupN.pronouns;
    ["form"].concat(NPC_FORM_FIELDS).forEach(function(k){if(_mgCanN[k]===undefined&&_mgDupN[k]!==undefined)_mgCanN[k]=_mgDupN[k];});/* #743 (review 2026-11-14): the form in play and the authored alternate travel with the true portrait the merge already carries — without them the survivor showed the true face of a disguised character; the survivor's own values win */
    /* Only an accepted identity merge transfers pins. A pending hint may describe two different people. */
    var _mgVo=_mgCanN.charSheet||_mgCanN,_mgVn=voicePinsFill(_mgVo,[_mgVoiceRow,_mgDupN.charSheet||_mgDupN],voicePinFitsGender(speakerSubjectOfRow(_mgCanN,mgCanon).char.gender));
    if(_mgCanN.charSheet)releaseRowVoicePins(_mgCanN);
    if(_mgVn&&typeof console!=="undefined")console.info("[speakers] "+mgCanon+" keeps "+_mgVn+" voice setting(s) from the accepted merge");
    if(_mgDupN.dead&&!_mgCanN.dead&&!_mgArmorHold)_mgCanN.dead=_mgDupN.dead;/* B3: a merge must not lose the dupe's death — unless plot armor refused it (#531) */
    if((!_mgCanN.status||_mgCanN.status==="unknown")&&_mgDupN.status&&!(_mgArmorHold&&npcDeadStatus(_mgDupN.status)))_mgCanN.status=_mgDupN.status;
    if((!_mgCanN.rel||_mgCanN.rel==="unknown")&&_mgDupN.rel)_mgCanN.rel=_mgDupN.rel;
    if(typeof _mgDupN.met==="number"&&(typeof _mgCanN.met!=="number"||_mgDupN.met<_mgCanN.met))_mgCanN.met=_mgDupN.met;
  }
  worldState.npcs=worldState.npcs.filter(function(n){return n.name!==mgDupe;});
  if(memory.npcGraph){var _mge=memory.npcGraph.edges||[],_mgei;for(_mgei=0;_mgei<_mge.length;_mgei++){if(_mge[_mgei].a===mgDupe)_mge[_mgei].a=mgCanon;if(_mge[_mgei].b===mgDupe)_mge[_mgei].b=mgCanon;}/* #534 (acceptance 2026-10-12): a link the GM wrote BETWEEN the two operands now points at one person — a self-edge the NPC GRAPH block rendered as "X ↔ X(mother)" (#538: nobody links to themself; npcLinkUpsert refuses one only at write time). Dropped here, each one said in the summary and the console. */for(_mgei=_mge.length-1;_mgei>=0;_mgei--){var _mgSe=_mge[_mgei];if(!_mgSe||_mgSe.a!==_mgSe.b)continue;_mge.splice(_mgei,1);R.muts.push("Link dropped: "+_mgSe.a+" ↔ "+_mgSe.b+(_mgSe.rel?" ("+_mgSe.rel+")":"")+" — the merge made both ends one person");if(typeof console!=="undefined")console.warn("[identity] the merge of '"+mgDupe+"' into '"+mgCanon+"' made a self-link ("+(_mgSe.rel||"")+", t"+_mgSe.turn+") — dropped (#534)");}var _mgnf=memory.npcGraph.npcFactions;if(_mgnf&&_mgnf[mgDupe]){if(!_mgnf[mgCanon])_mgnf[mgCanon]=_mgnf[mgDupe];else _mgnf[mgCanon]=_mgnf[mgCanon].concat(_mgnf[mgDupe]);delete _mgnf[mgDupe];}}relationshipRekeyEntity(mgCanon,mgDupe);residentRelRekey(mgCanon,mgDupe,R);/* #614: a resident's waiting standing proposal is keyed by name; the duplicate's name dies here, so the proposal follows the person (helpers.js) — it used to wait under the dead key until it expired *//* #168 W7: re-resolve rows and pending decisions on player AND companion sheets through one adapter. */if(typeof guestbookRekeyName==="function")guestbookRekeyName(mgCanon,mgDupe);/* #173 amendment ④: a merge must not orphan the duplicate's visit provenance — fold every node's dup-keyed record under the canonical */var _mgSr=(typeof sceneRefsRekeyEntity==="function")?sceneRefsRekeyEntity(mgCanon,mgDupe):0;if(_mgSr)R.muts.push("Scene ref: "+_mgSr+" binding(s) of "+mgDupe+" -> "+mgCanon);/* #530 (acceptance 2026-10-12): the scene handles bound to the duplicate's key follow the person (identity.js) */if(_mgAns.kind!=="plain"&&memory.npcs[mgCanon])memory.npcs[mgCanon].titleSettled=R.turn;/* #504: the answered name is never asked about again (the seam skips a settled record). #534 (acceptance 2026-10-12): every answer that lands settles its survivor — same, other and new (keep settles above); it was set for new alone */R.muts.push("Merged: "+mgDupe+" -> "+mgCanon);}}},
/* #156 Phase A: the generalized identity pair — parse core in identity.js (_identityActionTag:
   3-segment split, pipe/unknown-domain/uncapable-domain refusals all LOUD and mutation-free);
   npc operands route into the two legacy handlers above, so the vocabularies cannot diverge.
   EARLY position beside NPC_ALIAS/NPC_MERGE for the same reason they are early: later tags in
   the SAME response must resolve through a just-registered alias or just-merged key. */
{t:"ALIAS",apply:function(text,R){_identityActionTag("ALIAS",text,R);}},
{t:"MERGE",apply:function(text,R){_identityActionTag("MERGE",text,R);}},
// MOOD/RELATION SEPARATION (v1.372): the status and relation slots accept EMPTY (`*` not `+`) so
// the GM can update one field without restating the other — `[NPC:Name||ally]` sets the relation
// and leaves the mood alone. Before this, an empty slot failed the whole regex and the tag was
// dropped SILENTLY (both fields lost, no warn) — so the format's only options were "invent a value
// for every slot" or "lose the write", and inventing is what put relation words like "acquaintance"
// into mood fields. The write path below ALREADY had the right semantics (`if(npStatus)` = leave
// unchanged); only the parse couldn't express it.
{t:"NPC",apply:function(text,R){/* audit 2026-11-19, T6: [NPC:Name] alone, or four fields, was stripped from the prose, changed nothing and was reported nowhere */__tagNearMiss(text,R,"NPC","^\\[NPC:[^|\\]]+\\|[^|\\]]*(?:\\|[^|\\]]*)?\\]$","[NPC:name|status|relationship]");var npcs=text.match(/\[NPC:([^|\]]+)\|([^|\]]*)(?:\|([^|\]]*))?\]/g)||[];var ni;for(ni=0;ni<npcs.length;ni++){var np=npcs[ni].match(/\[NPC:([^|\]]+)\|([^|\]]*)(?:\|([^|\]]*))?\]/);if(!np)continue;var _npRaw=np[1].trim(),_npResolved=resolveNpcName(_npRaw);if(typeof memoryNpcIsPlayer==="function"&&memoryNpcIsPlayer(_npResolved)){if(typeof console!=="undefined")console.warn("[tags] NPC write for player '"+_npRaw+"' refused — player identity belongs to the character sheet");R.muts.push("⚠ NPC write refused (player): "+_npRaw);continue;}var npName=npcUpsertTarget(_npRaw,(np[3]||"").trim(),R);var _npApart=(typeof npcApartLine==="function")?npcApartLine(npName):"";if(_npApart){R.muts.push("⚠ "+_npApart);if(typeof console!=="undefined")console.warn("[identity] "+_npApart+" (#503)");}/* #503: a name the record CONTRADICTS is a new person — said in the summary, so the provenance ring keeps it *//* #156: THE collision boundary — returns the resolved canonical or a provisional identity when the write is a collision suspect. */
  var npStatus=clampNpcMood((np[2]||"").trim()),npRel=clampNpcMood((np[3]||"").trim()),npPron="";
  if(isPronounStr(npRel)){npPron=npRel;npRel="";}
  if(isPronounStr(npStatus)){if(!npPron)npPron=npStatus;npStatus="";}
  var _npN=wsNpcByName(npName);/* #7: shared lookup */
  // B3 (v1.361): death is FIRST-CLASS canon. A death-status write stamps npc.dead=turn on BOTH
  // stores; once stamped, a NON-death status write is REFUSED (loud warn + toast + a GM-decides
  // nudge next turn) — the resurrection-by-overwrite leg: one momentum-driven [NPC:name|scheming|
  // enemy] used to silently re-animate a corpse (the Rinn Toldrath class). The GM keeps the
  // fiction: an explicit resurrection status ([NPC:name|resurrected|...]) clears the stamp —
  // same nudge-not-block shape as the quest archived-resurrection guard above.
  var _npWasDead=npcIsDead(_npN);
  if(_npN&&npStatus&&_npWasDead){
    if(NPC_RESURRECT_RE.test(npStatus)){
      delete _npN.dead;if(memory.npcs[npName])delete memory.npcs[npName].dead;_npWasDead=false;
      _npN.status=npStatus;_npN.statusTurn=R.turn;R.muts.push(npName+" RESURRECTED");
      if(typeof console!=="undefined")console.warn("[npc] "+npName+" resurrected — DECEASED stamp cleared (explicit in-story resurrection)");
    }else if(npcDeadStatus(npStatus)){_npN.status=npStatus;_npN.statusTurn=R.turn;/* re-stating the death is harmless */}
    else{
      if(typeof console!=="undefined")console.warn("[npc] status write \""+npStatus+"\" REFUSED — "+npName+" is recorded dead"+(typeof _npN.dead==="number"?" (t"+_npN.dead+")":"")+"; only an explicit resurrection status revives (B3)");
      if(typeof showToast==="function")showToast("⚠ "+npName+" is dead — status change refused");
      R.muts.push("⚠ "+npName+": status refused (dead)");
      if(!worldState.deadStatusConflicts)worldState.deadStatusConflicts=[];
      var _dcDup=false,_dci;for(_dci=0;_dci<worldState.deadStatusConflicts.length;_dci++){if(worldState.deadStatusConflicts[_dci].name===npName){_dcDup=true;break;}}
      if(!_dcDup)worldState.deadStatusConflicts.push({name:npName,status:npStatus,turn:R.turn});
      npStatus="";/* refused — the memory-side writes below must not re-animate either */
    }
  /* v1.381: stamp the turn a MOOD was written, so staleness is measurable per character rather
     than guessed. Only on an actual mood write — a relation-only update ([NPC:Name||ally]) must
     NOT refresh the mood's age, or the audit would be fooled into thinking a stale mood is fresh. */
  }else if(_npN){if(npStatus){
    /* #460 ① (owner 2026-09-25): a sheeted resident's mood is what they are DOING — the sheet plays their disposition, so the
       GM's own adjectives ("pleasant", "cheerful") are dropped here, loudly (mutation line + console), before they can feed the
       roster back to the GM next turn. Party members keep their moods (their block is their own); an unsheeted NPC is unchanged. */
    /* #505: a death is canon (B3), never a mood — this trim ran before the death stamp below and wiped "dead", so a sheeted NPC could not die by the standing tag */
    if(!npcDeadStatus(npStatus)&&!_npN.partyMember&&_npN.charSheet&&typeof _npN.charSheet.trait==="string"&&_npN.charSheet.trait.trim()&&typeof moodDoingOnly==="function"){var _mdo=moodDoingOnly(npStatus,!!(typeof kindDef==="function"&&kindDef().moodConditions));/* #506: conditions survive where the kind says so */
      if(_mdo!==npStatus){R.muts.push("⚠ "+npName+": mood kept to what they are doing"+(_mdo?" — "+_mdo:" (nothing doing; the sheet plays them)"));if(typeof console!=="undefined")console.warn("[npc] #460 "+npName+": disposition words dropped from the mood — \""+npStatus+"\" -> \""+_mdo+"\" (plays as: "+String(_npN.charSheet.trait).slice(0,60)+")");npStatus=_mdo;}}
    _npN.status=npStatus;_npN.statusTurn=R.turn;}}
  /* v1.372: a new NPC's MOOD seeds EMPTY, not "unknown" — "unknown" is not a mood, and the field
     is now allowed to be honestly blank (the roster render skips empty parts). `rel` keeps
     "unknown" because that IS a legitimate category for a relationship we haven't established. */
  else{worldState.npcs.push({name:npName,status:npStatus||"",statusTurn:npStatus?R.turn:0,rel:npRel||"unknown",pronouns:npPron||null,met:R.turn,partyMember:false,portrait:null,aliases:[]});_npN=worldState.npcs[worldState.npcs.length-1];if(typeof checkLegacyCharacter==="function")checkLegacyCharacter();}
  if(_npN){if(npRel&&residentRelWrite(_npN,npRel,R))_npN.rel=npRel;/* #593: a resident's colder standing is staged until written again (residentRelWrite, helpers.js); everyone else lands */if(npPron)_npN.pronouns=npPron;
    /* npcDeadStatus internally rejects resurrection phrasing ("raised from the dead" contains a
       death word) — so this stamp can never re-kill what the resurrection branch just cleared */
    /* audit 2026-09-18 A4: the Pax gate covered HP, COMPANION_HP and the reported death, but not the bare [NPC:name|dead|…]
       the standing doc teaches — the common emission path was the ungated one. Refuse the death (the NPC stays registered
       and alive; the dead phrase never lands as a status either), name the goddess in the log. */
    if(npStatus&&!_npN.dead&&npcDeadStatus(npStatus)&&__villageHarmRefused(R,"NPC death",npName+"|"+npStatus)){npStatus="";if(_npN.status&&npcDeadStatus(_npN.status)){_npN.status="";_npN.statusTurn=0;}}
    if(npStatus&&!_npN.dead&&npcDeadStatus(npStatus)&&typeof plotArmor==="function"&&plotArmor(npName)){plotArmorRefuse(npName,R,"status tag");_npN.status="escaped";_npN.statusTurn=R.turn;}/* #319: the death write becomes an exit */
    else if(npStatus&&!_npN.dead&&npcDeadStatus(npStatus)){_npN.dead=R.turn;R.muts.push(npName+": dead (t"+R.turn+")");
      /* #175bR: an AUTHORIZED death answers the very question its standing conflict asked — without
         this heal the record survived its own resolution and re-toasted every 18 turns forever
         (only _w2StampDead and the committed-envelope site healed; this direct write did not). */
      if(typeof _w2ResolveConflicts==="function")_w2ResolveConflicts(npName,null);}}
  /* v1.372 — THE contamination fix. This line used to read:
         if(npRel)memory.npcs[npName].attitude=npRel;
     i.e. EVERY [NPC:] tag carrying a relation overwrote memory.npcs[].attitude with the RELATION.
     But the summarize extractor is spec'd to write a "2-4 word mood" into that same field, so one
     field had two authors writing two different CATEGORIES of data, last-write-wins. Since the GM
     re-tags anyone it interacts with, the extractor's mood was routinely destroyed within a turn or
     two — measured live: summarizer wrote "weary, grieving", the next tag restating an UNCHANGED
     relation reset it to "ally". Characters whose attitude still held a real mood (Frizwick
     "easy, approving") kept it only because nobody had re-tagged them in ~50 turns.
     attitude is now SUMMARIZER-OWNED: the tag writes mood to npc.status and relation to npc.rel,
     and touches attitude never. Seeds empty, not from npRel (same reason). */
  if(!memory.npcs[npName])memory.npcs[npName]={attitude:"",knowledge:[],events:[],aliases:[]};if(_npN&&_npN.dead&&!memory.npcs[npName].dead)memory.npcs[npName].dead=_npN.dead;/* B3: mirror the stamp */if(!memory.npcs[npName].firstEncounter)memory.npcs[npName].firstEncounter=R.feGet();if(npPron)memory.npcs[npName].pronouns=npPron;if(!_npWasDead)npcRegisterMention(npName);/* #194: REGISTRATION ONLY — a mention can never teleport a character. Presence is derived at the post-handler seam from [SAY:]/combat/arrival/[SCENE_CAST:] writers (derivePresenceFromResponse). B3 gate kept: the dead aren't even display-associated by a re-mention */R.muts.push("NPC: "+npName);}}},
/* #173: explicit residency — the guestbook's second, independent axis. resident:true means
   "routinely based here" (an innkeeper at their inn), NEVER "physically present now"; the
   record carries NO fabricated visit turn (the owner rejected any turn-sentinel encoding).
   Current-node scoped, same grain as LOCATION_ITEM/LOCATION_STATE. Ordered AFTER the NPC
   handler so a same-response introduction + residency mark resolves the just-registered name. */
{t:"LOCATION_RESIDENT",apply:function(text,R){var lrTags=text.match(/\[LOCATION_RESIDENT:([^|\]]+)(?:\|([^\]]+))?\]/g)||[];var lri;for(lri=0;lri<lrTags.length;lri++){var lrm=lrTags[lri].match(/\[LOCATION_RESIDENT:([^|\]]+)(?:\|([^\]]+))?\]/);if(!lrm)continue;
  var lrName=lrm[1].trim(),lrOn=!(lrm[2]&&/^false$/i.test(lrm[2].trim()));
  var lrKey=currentNodeKey();
  if(!lrKey){if(typeof console!=="undefined")console.warn("[guestbook] LOCATION_RESIDENT:"+lrName+" dropped — no current location");continue;}
  if(typeof guestbookSetResident==="function"&&guestbookSetResident(lrKey,lrName,lrOn))R.muts.push(lrOn?("Resident here: "+lrName):("No longer based here: "+lrName));
  else if(typeof console!=="undefined")console.warn("[guestbook] LOCATION_RESIDENT:"+lrName+" not applied at '"+lrKey+"' — node unfiled or no such record");
}}},
/* #194 L3 (owner ruling ② 2026-08-17): the HONEST OFF-SCREEN DEATH. W2's structured-evidence
   gate is right to refuse an unwitnessed on-screen death claim — but the t1903 incident proved
   the refusal loop's cost (divergent canon, nine conflict records, an 18-turn toast loop,
   stranded rewards) exceeds a wrongly-accepted off-screen death's. This tag is the exit the loop
   never had: it commits the death AS REPORTED — second-hand canon, npc.deathReported stamped, no
   eyewitness claim — so refusal terminates in a decision instead of forever. Deliberately exempt
   from scene-evidence gating (that gate proves EYEWITNESS claims; this tag makes none). Creates
   a never-registered victim (the t1837 Vess class had no path to record its own murder victim).
   Emit OUTSIDE canon envelopes; owed rewards ride a NEW envelope afterwards via the
   dead-in-canon closing-bookkeeping path. */
{t:"NPC_DEATH_REPORTED",apply:function(text,R){var rdTags=text.match(/\[NPC_DEATH_REPORTED:([^|\]]+)(?:\|([^\]]*))?\]/g)||[],rdi;if(rdTags.length&&__villageHarmRefused(R,"NPC_DEATH_REPORTED",rdTags[0]))return;/* Pax */for(rdi=0;rdi<rdTags.length;rdi++){
  var rdm=rdTags[rdi].match(/\[NPC_DEATH_REPORTED:([^|\]]+)(?:\|([^\]]*))?\]/);if(!rdm)continue;
  var rdRaw=rdm[1].trim(),rdSrc=(rdm[2]||"").trim()||"unspecified report";
  var rdName=resolveNpcName(rdRaw);
  if(typeof memoryNpcIsPlayer==="function"&&memoryNpcIsPlayer(rdName)){if(typeof console!=="undefined")console.warn("[tags] NPC_DEATH_REPORTED for the PLAYER refused — player death is not roster canon");R.muts.push("⚠ Reported death refused (player): "+rdRaw);continue;}
  var rdN=wsNpcByName(rdName);
  if(!rdN){worldState.npcs.push({name:rdName,status:"",statusTurn:0,rel:"unknown",pronouns:null,met:R.turn,partyMember:false,portrait:null,aliases:[]});rdN=worldState.npcs[worldState.npcs.length-1];R.muts.push("Registered from death report: "+rdName);/* status seeds EMPTY so the stamp branch below runs — a "dead" seed reads as already-canon to npcIsDead's legacy-status fallback and the dead FLAG never lands */}
  if(!npcIsDead(rdN)&&typeof plotArmor==="function"&&plotArmor(rdName)){plotArmorRefuse(rdName,R,"death report");rdN.status="escaped (the report was wrong)";rdN.statusTurn=R.turn;}/* #319 */
  else if(npcIsDead(rdN)){if(!rdN.deathReported)rdN.deathReported={turn:R.turn,source:rdSrc};R.muts.push(rdName+": death already canon (report noted)");}
  else{
    rdN.dead=R.turn;if(!npcDeadStatus(rdN.status))rdN.status="dead";rdN.statusTurn=R.turn;
    rdN.deathReported={turn:R.turn,source:rdSrc};
    if(typeof _w2ResolveConflicts==="function")_w2ResolveConflicts(rdName,null);/* #324: a reported death answers the standing dispute — the strip on the quest its receipt named lifts (the #175 heal, at the third death path) */
    R.muts.push(rdName+": dead AS REPORTED (t"+R.turn+" — "+rdSrc+")");
    if(typeof showToast==="function")showToast("† "+rdName+" — death recorded as reported (not witnessed)");
  }
  if(!memory.npcs[rdName])memory.npcs[rdName]={attitude:"",knowledge:[],events:[],aliases:[]};
  if(!memory.npcs[rdName].dead)memory.npcs[rdName].dead=rdN.dead;
  if(!memory.npcs[rdName].firstEncounter)memory.npcs[rdName].firstEncounter=R.feGet();
  if(typeof fileNpcEvent==="function")fileNpcEvent(rdName,"Death reported, not witnessed: "+rdSrc,R.turn);
  if(typeof _w2ResolveConflicts==="function")_w2ResolveConflicts(rdName,null);/* the report answers the very question the dispute asked */
  if(worldState.deathEvidencePing&&worldState.deathEvidencePing.name===rdName)delete worldState.deathEvidencePing;
}}},
/* Owner-operated canon repair, intentionally NOT prompt-documented. Death permanence remains the
   default: a first pass accepts only an already-filed corpse, an already-filed NPC memory, a
   non-empty reason, and an already-existing remote map node. A completion pass for an older
   handler is allowed only when its archived receipt and unchanged repaired-node membership both
   match. The complete pre-image of every changed field is archived before mutation. */
{t:"NPC_DEATH_RETRACTED",apply:function(text,R){var drTags=text.match(/\[NPC_DEATH_RETRACTED:([^|\]]+)\|([^|\]]+)\|([^|\]]+)\]/g)||[],dri;for(dri=0;dri<drTags.length;dri++){
  var dr=drTags[dri].match(/\[NPC_DEATH_RETRACTED:([^|\]]+)\|([^|\]]+)\|([^|\]]+)\]/);if(!dr)continue;
  var drRaw=dr[1].trim(),drName=resolveNpcName(drRaw),drReason=dr[2].trim(),drLoc=locResolve(normalizeEndpointPair(dr[3].trim()));
  var drWorld=wsNpcByName(drName),drMemory=memory.npcs&&memory.npcs[drName],drNode=memory.map&&memory.map.nodes&&memory.map.nodes[drLoc];
  var drDeathClaim=function(v){var s=String(v&&v.note!==undefined?v.note:v);return /^\s*(?:(?:(?:the|his|her|their)\s+)?(?:body|corpse)|(?:the|his|her|their)\s+remains)\b/i.test(s)||/^\s*(?:(?:(?:is|was|has been|had been)\s+)(?:slain|killed|dead|deceased|died|perished)|(?:slain|killed)\s+by|(?:dead|deceased|died|perished)\b)/i.test(s)||new RegExp("^\\s*(?:"+drName.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"|he|she|they)\\b[^.!?]{0,60}?\\b(?:slain|killed|dead|deceased|died|perished)\\b","i").test(s);/* P4b (#169): a NAME-led or pronoun-led death claim ("Mokmurian was slain by…") is a claim about THIS NPC and must not survive the retraction */};
  var drDeathAttitude=!!(drMemory&&/^\s*(?:dead|deceased|slain|killed|perished)\s*$/i.test(String(drMemory.attitude||""))),drNeedsCleanup=drDeathAttitude,drHasCorrection=false,drScan,drs;
  if(drMemory){drScan=drMemory.knowledge||[];for(drs=0;drs<drScan.length;drs++){if(String(drScan[drs]).indexOf("Death attribution corrected:")===0)drHasCorrection=true;if(drDeathClaim(drScan[drs]))drNeedsCleanup=true;}drScan=drMemory.events||[];for(drs=0;drs<drScan.length;drs++){if(drDeathClaim(drScan[drs]))drNeedsCleanup=true;}if(!drHasCorrection)drNeedsCleanup=true;}
  var drPriorRows=memory.archive&&memory.archive.npcDeathCorrections||[],drPrior=false,drPriorRow,drp,drAtTarget=false;
  for(drp=0;drp<drPriorRows.length;drp++){drPriorRow=drPriorRows[drp];if(drPriorRow&&drPriorRow.name===drName&&drPriorRow.location&&locSame(locResolve(drPriorRow.location),drLoc)){drPrior=true;break;}}
  if(drMemory&&drMemory.lastSeenAt&&drNode&&locSame(locResolve(drMemory.lastSeenAt),drLoc)){var drTargetNpcs=drNode.npcs||[];for(drp=0;drp<drTargetNpcs.length;drp++){if(drTargetNpcs[drp]===drName){drAtTarget=true;break;}}}
  var drRecordedDead=!!(drWorld&&drMemory&&(npcIsDead(drWorld)||drMemory.dead)),drCompletionReplay=!drRecordedDead&&drPrior&&drAtTarget&&drNeedsCleanup,drRefuse="";
  if(typeof memoryNpcIsPlayer==="function"&&memoryNpcIsPlayer(drName))drRefuse="the player identity is not an NPC";
  else if(!drWorld||!drMemory)drRefuse="the NPC must already exist in both canon stores";
  else if(!drRecordedDead&&!drCompletionReplay)drRefuse="the NPC is not recorded dead and has no matching unfinished correction at this node";
  else if(!drReason)drRefuse="a correction reason is required";
  else if(!drNode)drRefuse="the destination must be an existing map node";
  else if(locSame(drLoc,locResolve(currentNodeKey())))drRefuse="the destination must be remote from the party's current node";
  if(drRefuse){if(typeof console!=="undefined")console.warn("[npc] NPC_DEATH_RETRACTED for '"+drRaw+"' REFUSED - "+drRefuse);R.muts.push("⚠ Death retraction REFUSED for "+drRaw+": "+drRefuse);/* P4b (#169): refusals ride the provenance ring, not just the console */continue;}
  var drNodes=memory.map.nodes,drMemberships=[],drNodePre=[],drKey,drList,drj,drHad;
  var drDeathTurn=typeof drWorld.dead==="number"?drWorld.dead:(typeof drMemory.dead==="number"?drMemory.dead:0);
  for(drKey in drNodes){drList=drNodes[drKey].npcs||[];drHad=false;for(drj=0;drj<drList.length;drj++){if(drList[drj]===drName){drHad=true;break;}}if(drHad)drMemberships.push(drKey);if(drHad||drKey===drLoc)drNodePre.push({node:drKey,npcs:drNodes[drKey].npcs?drNodes[drKey].npcs.slice():null});}
  var drArchive=memArchive();if(!drArchive.npcDeathCorrections)drArchive.npcDeathCorrections=[];
  drArchive.npcDeathCorrections.push({turn:R.turn,name:drName,reason:drReason,location:drLoc,completionReplay:drCompletionReplay,before:{
    world:{deadSet:Object.prototype.hasOwnProperty.call(drWorld,"dead"),dead:drWorld.dead,status:drWorld.status,statusTurn:drWorld.statusTurn},
    memory:{deadSet:Object.prototype.hasOwnProperty.call(drMemory,"dead"),dead:drMemory.dead,lastSeenAt:drMemory.lastSeenAt,attitude:drMemory.attitude,knowledge:JSON.parse(JSON.stringify(drMemory.knowledge||[])),events:JSON.parse(JSON.stringify(drMemory.events||[]))},
    map:{memberships:drMemberships,nodes:drNodePre}
  }});
  delete drWorld.dead;delete drMemory.dead;
  if(npcDeadStatus(drWorld.status)){drWorld.status="";drWorld.statusTurn=0;}
  if(drDeathAttitude)drMemory.attitude="";
  var drKnowledge=drMemory.knowledge||[],drKeptKnowledge=[];
  for(drj=0;drj<drKnowledge.length;drj++){if(!drDeathClaim(drKnowledge[drj]))drKeptKnowledge.push(drKnowledge[drj]);}
  drMemory.knowledge=drKeptKnowledge;
  var drEvents=drMemory.events||[],drKeptEvents=[],drEvent;
  for(drj=0;drj<drEvents.length;drj++){drEvent=drEvents[drj];if(!drDeathClaim(drEvent)||drDeathTurn&&typeof drEvent.turn==="number"&&drEvent.turn<drDeathTurn)drKeptEvents.push(drEvent);}
  drMemory.events=drKeptEvents;
  for(drKey in drNodes){drList=drNodes[drKey].npcs;if(!drList)continue;for(drj=drList.length-1;drj>=0;drj--){if(drList[drj]===drName)drList.splice(drj,1);}}
  if(!drNode.npcs)drNode.npcs=[];drNode.npcs.push(drName);drMemory.lastSeenAt=drLoc;drMemory.lastSeenTurn=R.turn;/* #175bR */
  var drCorrection="Death attribution corrected: "+drReason+". "+drName+" remains alive at "+drLoc+".";
  if(drMemory.knowledge.indexOf(drCorrection)<0){drMemory.knowledge.push(drCorrection);while(drMemory.knowledge.length>12)drArchive.npcKnowledge.push({npc:drName,fact:drMemory.knowledge.shift(),turn:R.turn});}
  fileLore("Death correction - "+drName+": "+drReason+". Last known at "+drLoc+".");
  if(!drCompletionReplay)fileDecision(R.turn,"Canon correction: "+drName+" was not the slain figure; "+drReason+".");
  R.muts.push((drCompletionReplay?"Death correction completed: ":"Death retracted: ")+drName+" - "+drReason+" (at "+drLoc+")");
  if(typeof console!=="undefined")console.warn("[npc] death attribution "+(drCompletionReplay?"cleanup resumed":"retracted")+" for "+drName+" - pre-image archived; alive at "+drLoc);
}}},
{t:"DICE",apply:function(text,R){/* #350: the GM's [DICE:label|total|outcome] is FILED, never applied — still stripped from the prose. A face is kept only when the tag states one ("d20 = 14" / "d20: 14"); a tag that echoes the player's own roll this turn or the next (same label and total — #660: the continuation's record is applied a turn after the click filed it) is skipped. */
  var ds=text.match(/\[DICE:([^\]]+)\]/g)||[],i;for(i=0;i<ds.length;i++){var m=ds[i].match(/\[DICE:([^\]]+)\]/);if(!m)continue;var p=m[1].split("|"),label=(p[0]||"").trim(),total=diceTotalOf(p[1]),outcome=(p[2]||"").trim().toLowerCase();/* #660: the stated form's total after its last "=" */
    var fm=m[1].match(/d20\s*[=:]\s*(\d{1,2})/i),face=fm?parseInt(fm[1],10):null,dm=m[1].match(/DC\s*(\d{1,2})/i),dc=dm?parseInt(dm[1],10):null;
    var log=worldState.diceLog||[],last=log.length?log[log.length-1]:null;
    if(last&&last.by==="player"&&R.turn-last.t>=0&&R.turn-last.t<=1&&String(last.label).toLowerCase()===label.toLowerCase()&&(isNaN(total)||last.total===total))continue;/* the GM repeating the player's roll back — #660: the continuation carries the record and is applied a turn after the click filed it, so one turn's tolerance; the label's case is the model's */
    if(typeof diceLogFile==="function")diceLogFile({by:"gm",label:label,face:face,dc:dc,total:isNaN(total)?null:total,outcome:outcome,t:R.turn});}}},
{t:"XP",apply:function(text,R){__tagNearMiss(text,R,"XP","^\\[XP:\\s*\\+?\\d+[^\\]]*\\]$","[XP:N] — a positive number");/* T6: [XP:-50] *//* #302: the GM's [XP:] is FLAVOUR — summed per response and clamped to GM_XP_CAP_PER_LEVEL × level; quests, bosses and acts are paid by awardMilestoneXp at their own seams. The clamp is loud on both channels, never silent. */var xpTags=text.match(/\[XP:\s*\+?(\d+)[^\]]*\]/g)||[];var xpi,_xpSum=0;
  if(xpTags.length&&typeof kindDef==="function"&&kindDef().xp==="none"){R.muts.push("⚠ XP refused — the village pays nothing (kind: village)");if(typeof console!=="undefined")console.warn("[tags] XP refused in the village — the village pays nothing: "+xpTags.join(" "));return;}/* #6 H1 */for(xpi=0;xpi<xpTags.length;xpi++){var xpm=xpTags[xpi].match(/\[XP:\s*\+?(\d+)[^\]]*\]/);if(!xpm)continue;_xpSum+=parseInt(xpm[1]);}if(!_xpSum)return;var _xpCap=(typeof GM_XP_CAP_PER_LEVEL==="number"?GM_XP_CAP_PER_LEVEL:10)*Math.max(1,worldState.character.level||1);if(_xpSum>_xpCap){if(typeof console!=="undefined")console.warn("[xp] GM award "+_xpSum+" XP clamped to "+_xpCap+" ("+GM_XP_CAP_PER_LEVEL+"× level; quests, bosses and acts are engine-paid — #302)");R.muts.push("+"+_xpCap+" XP (GM award "+_xpSum+" clamped to "+_xpCap+")");_xpSum=_xpCap;}else R.muts.push("+"+_xpSum+" XP");worldState.character.xp+=_xpSum;checkLevelUp();R._xpMirror(_xpSum);}},
{t:"QUEST",apply:function(text,R){__tagNearMiss(text,R,"QUEST","^\\[QUEST:[^|\\]]+\\|[^|\\]]+(?:\\|[^\\]]*)?\\]$","[QUEST:title|status|description] — a quest needs its status");/* T6 *//* #175 side-find: the optional desc group required 1+ chars, so [QUEST:title|completed|] — trailing pipe, empty desc, a natural model shape — silently no-opped: no warn, no mutation, quest left active forever */var quests=text.match(/\[QUEST:([^|\]]+)\|([^|\]]+)(?:\|([^\]]*))?\]/g)||[];var qi;for(qi=0;qi<quests.length;qi++){var qp=quests[qi].match(/\[QUEST:([^|\]]+)\|([^|\]]+)(?:\|([^\]]*))?\]/);if(!qp)continue;var qTitle=qp[1].trim(),qStat=qp[2].trim().toLowerCase(),qDesc=qp[3]?qp[3].trim():"";if(qStat==="complete"||qStat==="done"||qStat==="finished")qStat="completed";else if(qStat==="abandoned"||qStat==="dropped")qStat="failed";else if(qStat==="accepted")qStat="active";
  /* #259 (JP0-3b, owner ruling 2026-08-28): |declined is the PLAYER's journal decision, not GM
     vocabulary — the pre-#229 normalization silently filed it as FAILED (wrong archive class,
     wrong History label, and it let the GM close a quest the player never touched). */
  if(qStat==="declined"){
    if(typeof console!=="undefined")console.warn("[quest] [QUEST:"+qTitle+"|declined] refused — declining is the player's call (the quest journal's Decline button); the GM narrates, the player decides (#259)");
    R.muts.push("⚠ Quest '"+qTitle+"': |declined is the player's journal decision — status not applied");
    continue;}
  /* #259: the status WHITELIST. An improvised status ("paused", "ongoing") used to enter the live
     store raw and become a ZOMBIE row — invisible to every active/offered prompt reader, the #191
     staleness tooth, the completion tooth, and the #17 indicator, forever. Sol's runtime repro. */
  if(qStat!=="offered"&&qStat!=="active"&&qStat!=="completed"&&qStat!=="failed"){
    if(typeof console!=="undefined")console.warn("[quest] [QUEST:"+qTitle+"|"+qStat+"] refused — unknown status; the vocabulary is offered/active/completed/failed (#259)");
    R.muts.push("⚠ Quest '"+qTitle+"': unknown status '"+qStat+"' not applied — use offered/active/completed/failed");
    continue;}
  var _qReoffer=false,qIdx=-1,qj;for(qj=0;qj<worldState.questLog.length;qj++){if(worldState.questLog[qj].title.toLowerCase()===qTitle.toLowerCase()){qIdx=qj;break;}}
  // UA42/F3: a title already ARCHIVED as completed/failed must not silently resurrect via a
  // bare upsert (Playtest 2: 'Chapel in the Mud' completed t7, re-created by [QUEST:x|active]
  // at t9 and t60 — archived AND live at once, rewards payable twice). Loud skip — a genuine
  // follow-up quest needs a NEW title. Case-insensitive scan mirrors the live-log matching
  // above (memory.quests is keyed by original-case title — no direct key hit).
  if(qIdx<0&&memory.quests){var _ak=Object.keys(memory.quests),_ai,_arch=null;
    for(_ai=0;_ai<_ak.length;_ai++){if(_ak[_ai].toLowerCase()===qTitle.toLowerCase()){_arch=memory.quests[_ak[_ai]];break;}}
    /* #229: an ABANDONED title is blocked from re-creation in any non-offered status — the
       "active crises ARE quests" channel would otherwise force-reactivate the very goal the
       player just dropped. |offered stays legal: the world may re-raise it, the player decides. */
    if(_arch&&(_arch.status==="abandoned"||_arch.status==="declined")&&qStat!=="offered"){/* #259 (ruling 2026-08-28): a DECLINED title joins the guard — the player said no; only a fresh |offered may re-raise it */
      /* #235: the refusal must name the ACTUAL author. This wording hardcoded "the player dropped
         it" for BOTH authors — a false statement of player agency for every wall sweep, carried
         into the console, the provenance ring, the turn's system message and the #229 decisions
         modal. questArchiveWording (helpers.js) is the one renderer; a legacy record with no
         `by` reads neutrally rather than inventing an author it never recorded. */
      var _aw=questArchiveWording(_arch);
      console.warn("[quest] blocked re-creation of abandoned quest '"+qTitle+"' as "+qStat+" — it "+_aw.phrase+"; only a fresh |offered may bring it back");
      R.muts.push("⚠ Quest '"+qTitle+"' "+_aw.phrase+" — not re-registered");
      continue;}
    if(_arch&&(_arch.status==="abandoned"||_arch.status==="declined")&&qStat==="offered")_qReoffer=true;/* #259: the legal return path — stamped so a same-response |active cannot ride it */
    if(_arch&&(_arch.status==="completed"||_arch.status==="failed")){
      console.warn("[quest] blocked re-creation of archived quest '"+qTitle+"' ("+_arch.status+") — a follow-up needs a NEW title");
      R.muts.push("⚠ Quest '"+qTitle+"' already "+_arch.status+" — not reopened");
      // P3-F2 backstop (v1.273): the guard swallows the quest tag, but XP/GOLD ride separate
      // handlers that already RAN (table order) — a re-completion's rewards apply twice (live
      // t16, Playtest 3). Primary defense is the REWARDS-ARE-PAID-EXACTLY-ONCE doc line; this
      // detection fires only when that fails: same-response rewards MATCHING the archived paid
      // record = near-certain double pay. Loud (toast + warn), deliberately never a mutation —
      // reversal would fight table order and the XP mirror/level-up side effects.
      // v1.277 widening (live t10 evasion, Playtest 5): the GM re-completed with a DIFFERENT
      // XP value than the paid record — value-matching alone let it through silently. ANY
      // same-response reward on a blocked completed-re-emission now warns; matching amounts
      // keep the stronger paid-TWICE wording. Still warn-only by design.
      if(_arch.paid){var _dx=text.match(/\[XP:\s*\+?(\d+)/),_dg=goldRewardIn(text),_hits=[],_any=[];/* #481 D5: the purse's own reading */
        if(_dx){_any.push("+"+_dx[1]+" XP");if(_arch.paid.xp&&parseInt(_dx[1])===_arch.paid.xp)_hits.push("+"+_arch.paid.xp+" XP");}
        var _pdc=_paidCoin(_arch.paid);if(_dg){_any.push("+"+fmtCoin(_dg));if(_pdc&&_dg===_pdc)_hits.push("+"+fmtCoin(_pdc));}
        if(_hits.length){
          console.warn("[quest] blocked re-completion of '"+qTitle+"' re-emitted its paid rewards ("+_hits.join(", ")+") — possible double payment");
          if(typeof showToast==="function")showToast("⚠ "+qTitle+": "+_hits.join(", ")+" may have been paid TWICE (rewards re-emitted with a blocked re-completion) — the Sync modal can correct");}
        else if(_any.length){
          var _orig=[];if(_arch.paid.xp)_orig.push("+"+_arch.paid.xp+" XP");if(_pdc)_orig.push("+"+fmtCoin(_pdc));
          console.warn("[quest] blocked re-creation of '"+qTitle+"' arrived with rewards ("+_any.join(", ")+"; original close paid "+(_orig.join(", ")||"nothing")+") — possible re-pay with different amounts");
          if(typeof showToast==="function")showToast("⚠ "+qTitle+": "+_any.join(", ")+" arrived with a blocked re-completion (original close paid "+(_orig.join(", ")||"nothing")+") — check the sheet; Sync can correct");}}
      continue;}}
  if(qIdx>=0){worldState.questLog[qIdx].lastTouch=R.turn;delete worldState.questLog[qIdx].staleNudged;
    /* #259: the reopen guard's TEETH. The guard blocks re-CREATION only; once a permitted |offered
       re-created the row, a second tag in the SAME response hit the ordinary upsert and flipped it
       live — a two-tag [QUEST:x|offered][QUEST:x|active] pair defeated the player gate in one
       response (Fable f17, verifier-confirmed). Same-response activation of a re-offered dropped
       title is definitionally not player consent; the next response's |active stays legal. */
    if(qStat==="active"&&worldState.questLog[qIdx].reofferedTurn===R.turn){
      if(typeof console!=="undefined")console.warn("[quest] [QUEST:"+qTitle+"|active] refused — this title was re-offered THIS response after the player dropped it; activation needs the player's accept (a later response) (#259)");
      R.muts.push("⚠ Quest '"+qTitle+"' re-offered just now — activation waits for the player");
      continue;}}/* #191ⓑ: any QUEST tag naming a live row is a touch — resets the staleness clock and re-arms the review latch (re-emitting [QUEST:title|active] is the documented zero-vocabulary ack) */
  if(qIdx<0){var _qNew={title:qTitle,status:qStat,desc:qDesc,objectives:[],started:R.turn,lastTouch:R.turn};(R.questsBorn=R.questsBorn||{})[String(qTitle).toLowerCase()]=true;/* #867: born in THIS reply — same-reply completed steps may land on archive *//* #231 the arc wall: the bornArc stamp is DEFERRED to the post-handler seam (#265① — QUEST runs before ARC_COMPLETE in table order, so an inline stamp bound a same-response newborn to the DYING arc and the wall archived it at birth; the seam stamps after every arc transition settles, and the wall's own sweep runs before the seam, so an unstamped newborn is immune to THIS response's sweep by construction). EMERGENT quests only; ambiguity stays unstamped — immune, never guessed. */if(typeof questIsEmergent==="function"&&questIsEmergent(qTitle)){if(!R._newQuests)R._newQuests=[];R._newQuests.push(qTitle);}if(_qReoffer){_qNew.reofferedTurn=R.turn;/* #259 */
    /* #265③ (Fable f11): a guard-permitted return of an archived abandoned/declined thread starts
       from its OWN checklist, not a blank one — the archive held the objectives (done-flags and
       all) while the live row restarted from narrative memory, the exact drift class the
       authoritative quest block exists to prevent. The GM's fresh desc wins; the archived desc
       only fills a blank. */
    if(_arch&&(_arch.objectives||[]).length){var _rhi;_qNew.objectives=[];for(_rhi=0;_rhi<_arch.objectives.length;_rhi++){var _rho=_arch.objectives[_rhi],_rhc={text:_rho.text,done:!!_rho.done};if(_rho.optional)_rhc.optional=true;_qNew.objectives.push(_rhc);}R.muts.push("Quest '"+qTitle+"' returns with its checklist ("+_qNew.objectives.length+" objectives restored)");}
    if(!qDesc&&_arch&&_arch.desc)_qNew.desc=_arch.desc;}
  worldState.questLog.push(_qNew);if(qStat==="offered"){if(typeof Sound!=="undefined")Sound.play("click_glass");/* TODO #7: side-effect only — never touches parse/mutation flow. BEFORE the toast so it claims the playIfQuiet window and the toast-level poke steps aside */if(typeof showToast==="function")showToast("⚑ Quest opportunity: "+qTitle);R.muts.push("Quest offered: "+qTitle);}else R.muts.push("Quest: "+qTitle+" ("+qStat+")");}else{var qq=worldState.questLog[qIdx];qq.status=qStat;if(qDesc)qq.desc=qDesc;R.muts.push("Quest "+qTitle+": "+qStat);}
  if(qStat==="completed"||qStat==="failed"){
    // UA42: player-visible closure — the toast names the same-response rewards so a close never
    // again passes in silence (two Playtest-2 completions had ZERO feedback). Positive gold only:
    // a same-response deduction is not a reward.
    var _rw=[],_ms=(qStat==="completed")?awardMilestoneXp("quest",qTitle,R):0;if(_ms)_rw.push("+"+_ms+" XP");/* #302: the engine pays the completion, level-scaled, before the toast names it */
    var _rx=text.match(/\[XP:\s*\+?(\d+)/);if(_rx)_rw.push("+"+Math.min(parseInt(_rx[1]),(typeof GM_XP_CAP_PER_LEVEL==="number"?GM_XP_CAP_PER_LEVEL:10)*Math.max(1,worldState.character.level||1))+" XP (GM)");
    var _rg=goldRewardIn(text);if(_rg)_rw.push("+"+fmtCoin(_rg));/* #481 D5: deductions are never rewards; #598 copper */
    var _ri=(text.match(/\[ITEM_GAINED:[^\]]+\]/g)||[]).length;if(_ri)_rw.push(_ri+" item"+(_ri>1?"s":""));
    if(typeof showToast==="function")showToast((qStat==="completed"?"✓ Quest completed: ":"✗ Quest failed: ")+qTitle+(_rw.length?" — "+_rw.join(", "):""));
    (R.questsClosed=R.questsClosed||{})[String(qTitle).toLowerCase()]=true;/* #481 C3: closed in THIS reply — a same-reply final tick may still land */
    archiveQuest(qTitle,qStat);
    // P3-F2: record what this close paid (reusing the UA42 parse above) so the reopen guard
    // can recognize a reward re-emission later. Case-insensitive key scan mirrors the guard's.
    if(_rx||_rg){var _pk=Object.keys(memory.quests||{}),_pi;for(_pi=0;_pi<_pk.length;_pi++){
      if(_pk[_pi].toLowerCase()===qTitle.toLowerCase()){memory.quests[_pk[_pi]].paid={xp:_rx?parseInt(_rx[1]):0,coin:_rg||0};/* #598: copper; `gold` on an old record is read ×100 by _paidCoin */break;}}}}}}},
{t:"QUEST_STEP",apply:function(text,R){var qsteps=text.match(/\[QUEST_STEP:([^|\]]+)\|([^|\]]+)\|?([^\]]*)\]/g)||[];var qsi;for(qsi=0;qsi<qsteps.length;qsi++){var qsp=qsteps[qsi].match(/\[QUEST_STEP:([^|\]]+)\|([^|\]]+)\|?([^\]]*)\]/);if(!qsp)continue;var qsTitle=qsp[1].trim(),qsObj=qsp[2].trim();/* #205b: the tail is a token list — done vocab and an optional/required flag may ride the third
   and fourth fields in either order ([...|optional], [...|true|optional], [...|false|required]).
   A flagless re-emission leaves optionality alone (checking a box must not strip the flag). */
   var qsToks=(qsp[3]||"").split("|"),qsDone=false,qsOpt=null,qti;for(qti=0;qti<qsToks.length;qti++){var qtv=qsToks[qti].trim();if(/^(true|done|1|yes|x)$/i.test(qtv))qsDone=true;else if(/^optional$/i.test(qtv))qsOpt=true;else if(/^required$/i.test(qtv))qsOpt=false;}var qsq=null,qk;for(qk=0;qk<worldState.questLog.length;qk++){if(worldState.questLog[qk].title.toLowerCase()===qsTitle.toLowerCase()){qsq=worldState.questLog[qk];break;}}if(!qsq){var _qsArch=(memory&&memory.quests)?memory.quests[qsTitle]:null;if(!_qsArch&&memory&&memory.quests){var _qsk;for(_qsk in memory.quests){if(_qsk.toLowerCase()===qsTitle.toLowerCase()){_qsArch=memory.quests[_qsk];break;}}}
   /* #481 C3 (audit 2026-09-29, Fable-approved): the GM ticks the final objective and completes the quest in ONE reply; QUEST runs first
      and archives, so the tick used to be refused and the Journal kept the "how" unticked (16 of 17 completions this fortnight). A TICK
      of an EXISTING objective on a quest closed in THIS reply (R.questsClosed) lands on the archived record with the ordinary
      receipt; a new objective on a quest born AND closed in THIS reply (#867) also lands; any step on a quest closed earlier stays refused (#265②). */
   if(_qsArch&&qsDone&&R.questsClosed&&R.questsClosed[qsTitle.toLowerCase()]){var _qso=null,_qsi;for(_qsi=0;_qsi<(_qsArch.objectives||[]).length;_qsi++)if(String(_qsArch.objectives[_qsi].text).toLowerCase()===qsObj.toLowerCase()){_qso=_qsArch.objectives[_qsi];break;}
     if(_qso){_qso.done=true;R.muts.push(qsTitle+" ✓ "+qsObj);continue;}}
   if(_qsArch&&qsDone&&R.questsBorn&&R.questsBorn[qsTitle.toLowerCase()]&&R.questsClosed&&R.questsClosed[qsTitle.toLowerCase()]){if(!_qsArch.objectives)_qsArch.objectives=[];var _qsb={text:qsObj,done:true};if(qsOpt===true)_qsb.optional=true;_qsArch.objectives.push(_qsb);R.muts.push(qsTitle+" ✓ "+qsObj);continue;}
   if(_qsArch){if(typeof console!=="undefined")console.warn("[quest] QUEST_STEP on archived quest '"+qsTitle+"' ("+_qsArch.status+") — objective '"+qsObj+"' not recorded; closed quests do not gain objectives (#265②)");R.muts.push("⚠ '"+qsTitle+"' is already "+_qsArch.status+" — objective not recorded");}
   else{if(typeof console!=="undefined")console.warn("[quest] QUEST_STEP names no known quest: '"+qsTitle+"' — objective '"+qsObj+"' dropped (mis-title? the ACTIVE block's titles are authoritative) (#265②)");R.muts.push("⚠ Objective dropped — no quest titled '"+qsTitle+"'");}
   continue;}/* #265② (Fable f52): the silent fall-through starved the checklist the completion machinery reads; the adjacent offered-skip below stays a SILENT deliberate gate (pinned, v1.144) */qsq.lastTouch=R.turn;delete qsq.staleNudged;/* #191ⓑ: objective activity is a touch */if(qsq.status==="offered")continue;if(!qsq.objectives)qsq.objectives=[];var ofound=false,oj2;for(oj2=0;oj2<qsq.objectives.length;oj2++){if(qsq.objectives[oj2].text.toLowerCase()===qsObj.toLowerCase()){qsq.objectives[oj2].done=qsDone;if(qsOpt===true)qsq.objectives[oj2].optional=true;else if(qsOpt===false)delete qsq.objectives[oj2].optional;ofound=true;break;}}if(!ofound){var qsNew={text:qsObj,done:qsDone};if(qsOpt===true)qsNew.optional=true;qsq.objectives.push(qsNew);}R.muts.push(qsTitle+(qsDone?" ✓ ":" + ")+qsObj+(qsOpt===true?" (optional)":""));}}},
// UA26: multi-match g-loop (legacy matched only the FIRST tag — the H2 class: 18/150 Haiku turns
// emitted a second COMBAT_START during a fight and it was silently lost). No combat → start the
// encounter; combat active → ADD a foe; duplicate living name → re-emission, ignored + warn;
// 9th foe → runaway-model guard (cap 8, ratified decision 4).
{t:"COMBAT_START",apply:function(text,R){
  /* #6 phase B: a kind with no dangers refuses combat LOUDLY — the mutation log names it for the player, the console
     warns, and the STATE TAGS doc (tagDocNote) tells the GM what the village permits instead. One gate, via the kind. */
  if(typeof kindDef==="function"&&kindDef().noCombat){var _vcs=text.match(/\[COMBAT_START:[^\]]*\]/g)||[];if(_vcs.length){R.muts.push("⚠ Combat refused — "+kindDef().combatRefusal);if(typeof console!=="undefined")console.warn("[tags] COMBAT_START refused in the village (no dangers): "+_vcs[0]);}return;}
  /* audit A6: the highest-stakes strict shape in the table was not enrolled in the near-miss tripwire — a malformed start
     opened no fight and said nothing, and every later [ENEMY_HP:] then no-oped. */
  __tagNearMiss(text,R,"COMBAT_START","^\\[COMBAT_START:[^|\\]]+\\|\\d+\\|\\d+\\|[+-]?\\d+\\|[^|\\]]+\\|[^\\]]+\\]$","[COMBAT_START:name|hp|ac|atk|dmg|morale] — hp, ac and atk are plain integers");
  var csTags=text.match(/\[COMBAT_START:([^|\]]+)\|(\d+)\|(\d+)\|([+-]?\d+)\|([^|\]]+)\|([^\]]+)\]/g)||[];var csi,csOff=tagOffsets(text,/\[COMBAT_START:([^|\]]+)\|(\d+)\|(\d+)\|([+-]?\d+)\|([^|\]]+)\|([^\]]+)\]/);
  for(csi=0;csi<csTags.length;csi++){
    var cs2=csTags[csi].match(/\[COMBAT_START:([^|\]]+)\|(\d+)\|(\d+)\|([+-]?\d+)\|([^|\]]+)\|([^\]]+)\]/);if(!cs2)continue;
    if(!(parseInt(cs2[2])>=1)||!(parseInt(cs2[2])<=COMBAT_HP_TAG_MAX)){R.muts.push("⚠ [COMBAT_START:"+cs2[1].trim().slice(0,60)+"] refused — a foe needs between 1 and "+COMBAT_HP_TAG_MAX+" HP");/* #777 review: a figure of 300 digits parsed to Infinity and saved as null */if(typeof console!=="undefined")console.warn("[tags] COMBAT_START refused (hp "+cs2[2]+", audit T10): "+csTags[csi]);continue;}/* audit 2026-11-19, T10: hp 0 opened the fight and closed it in the same breath */
    var foe={name:cs2[1].trim(),hp:parseInt(cs2[2]),maxHp:parseInt(cs2[2]),ac:parseInt(cs2[3]),atk:parseInt(cs2[4]),dmg:cs2[5].trim(),morale:cs2[6].trim()};
    var _fRec=(typeof bestiaryRecord==="function")?bestiaryRecord(foe.name):null;if(_fRec&&String(_fRec.name).toLowerCase()!==foe.name.toLowerCase())foe.form="alternate";/* #743: a foe started under its entry's PUBLIC name is that entry in its alternate form */
    /* #266 (Fable f30): a living PARTY MEMBER entering the ENEMY tracker is the moment ordinary
       damage tags become able to stamp a companion durably dead against a healthy sheet — and it
       was silent. Warn-only by design: a betrayal scene is legal fiction; the anomaly just may
       not pass unremarked. */
    var _pmFoe=(typeof findCompanionChar==="function")?findCompanionChar(foe.name):null;
    if(_pmFoe||(worldState.character&&worldState.character.name&&foe.name.toLowerCase()===worldState.character.name.toLowerCase())){
      if(typeof console!=="undefined")console.warn("[combat] COMBAT_START names a living PARTY MEMBER: '"+foe.name+"' is entering the ENEMY tracker — damage tags can now kill them on the roster (betrayal scene, or ally/enemy confusion?) (#266)");
      R.muts.push("⚠ "+foe.name+" — a party member — has entered the ENEMY tracker");
      if(typeof showToast==="function")showToast("⚠ "+foe.name+" (party member) entered the enemy tracker");
    }
    if(!worldState.combat){var _abBack=abilitiesRestoreParty("fight");if(_abBack.length)R.muts.push("Ready again: "+_abBack.join(", "));/* #751: a new fight opens with its once-per-fight uses back */worldState.combat={round:1,engaged:null,foes:[foe],node:rPlaceAt(R,csOff[csi]).key};/* #481 A4: the place where the tag happened, not where the reply ends; #149: where the fight STARTED — the aftermath nudge anchors here, so a close+move response can never file battlefield damage onto the destination (the mis-anchor hazard); #156B: anchored canonical */R.muts.push("Combat: "+creaturePublicName(foe.name));continue;}
    var dup=null,di,fl=worldState.combat.foes;
    for(di=0;di<fl.length;di++){if(fl[di].name.toLowerCase()===foe.name.toLowerCase()&&!fl[di].down&&fl[di].hp>0){dup=fl[di];break;}}
    if(dup){console.warn("[combat] duplicate COMBAT_START for living foe '"+foe.name+"' ignored (re-emission)");continue;}
    if(fl.length>=8){console.warn("[combat] foe cap (8) reached — COMBAT_START '"+foe.name+"' ignored (runaway-model guard)");continue;}
    fl.push(foe);R.muts.push("Combat +foe: "+creaturePublicName(foe.name));
  }}},
// COMBAT_STATS / IMMUNE / RESIST / VULN bind by POSITIONAL ADJACENCY — each occurrence goes to
// the foe whose COMBAT_START precedes it in the text (P3-F1 fix, v1.272; see combatAttrFoe for
// the no-preceding-start fallback policy). g-loops: every occurrence lands (MULTI_ENEMY_COMBAT §3).
{t:"COMBAT_STATS",nc:1,apply:function(text,R){
  if(!worldState.combat||!worldState.combat.foes.length)return;
  var starts=R.combatStarts();
  var re=/\[COMBAT_STATS:STR:(\d+)\|DEX:(\d+)\|CON:(\d+)\|INT:(\d+)\|WIS:(\d+)\|CHA:(\d+)\|CR:([0-9.\/]+)\]/g,m;
  while((m=re.exec(text))){var foe=combatAttrFoe(starts,m.index);if(!foe)continue;
    foe.stats={STR:+m[1],DEX:+m[2],CON:+m[3],INT:+m[4],WIS:+m[5],CHA:+m[6],CR:m[7]};}}},
// The IMMUNE/RESIST/VULN triplet is factory-generated (audit #8, see combatAttrEntry above) —
// same entries, same positions, same "COMBAT_IMMUNE"/"COMBAT_RESIST"/"COMBAT_VULN" t-names
// (coverage guards + strip registry key on them).
combatAttrEntry("COMBAT_IMMUNE","immune"),
combatAttrEntry("COMBAT_RESIST","resist"),
combatAttrEntry("COMBAT_VULN","vuln"),
/* #612 (owner 2026-10-12: "when we declare a pack or any grouping of enemies, we need to specify that in the combat UI … the
   text should be 'Blight Husk Pack (8)'"): a pooled group's CURRENT headcount, authored by the GM and never inferred from HP.
   [COMBAT_GROUP:N] binds like the other attribute tags (the preceding COMBAT_START, else the fallback); [COMBAT_GROUP:Name|N]
   addresses a foe by name any time (two husks fall → 6). N is an integer 1..999; anything else is refused LOUDLY and moves
   nothing. foe.count is read by foeLabel (helpers.js) — the tracker row, the prompt's combat line and the enemy card. */
{t:"COMBAT_GROUP",nc:1,apply:function(text,R){
  if(!worldState.combat||!worldState.combat.foes.length)return;
  var starts=R.combatStarts(),re=/\[COMBAT_GROUP:([^\]]+)\]/g,m;
  while((m=re.exec(text))){
    var body=m[1],bar=body.lastIndexOf("|"),nm=bar>=0?body.slice(0,bar).trim():null,ns=(bar>=0?body.slice(bar+1):body).trim();
    if(!/^\d{1,3}$/.test(ns)||parseInt(ns,10)<1){R.muts.push("\u26a0 COMBAT_GROUP refused \u2014 the headcount must be a whole number from 1 to 999, got \""+ns+"\"");continue;}
    var foe=nm?combatFoeByName(nm):combatAttrFoe(starts,m.index);
    if(!foe){R.muts.push("\u26a0 COMBAT_GROUP refused \u2014 no foe named \""+creaturePublicName(nm)+"\" in this fight");continue;}
    foe.count=parseInt(ns,10);R.muts.push("Group: "+creaturePublicName(foe.name)+" \u00d7"+foe.count);}}},
/* #803 (owner 2026-11-28): a foe started under a PERSON's name ([COMBAT_START:Edric Moorcroft|...]) has no bestiary entry
   under that name, so its card had no portrait and no description. [COMBAT_CREATURE:Name|Entry] says which listed creature
   the foe is; [COMBAT_CREATURE:Name|none] says it is none (the ask stops). The foe is found by its row's EXACT name, the
   entry by bestiaryRecord. Refused LOUDLY, moving nothing: a missing field, an unknown foe, an unknown entry, and a foe
   whose own name already is an entry (its record is never overridden). foe.creature is read by foeCardRecord (the enemy
   card) and foeCreatureUnstated (the ask) only: no route, no HP, no name and no identity reads it. */
{t:"COMBAT_CREATURE",nc:1,apply:function(text,R){
  if(!worldState.combat||!worldState.combat.foes.length)return;
  var re=/\[COMBAT_CREATURE:([^\]]*)\]/g,m,foes=worldState.combat.foes;
  while((m=re.exec(text))){
    var body=m[1],bar=body.lastIndexOf("|"),nm=(bar>=0?body.slice(0,bar):"").trim(),raw=(bar>=0?body.slice(bar+1):"").trim(),foe=null,i;
    if(!nm||!raw){R.muts.push("\u26a0 COMBAT_CREATURE refused \u2014 it needs the foe's name and a creature (or none), got \""+body+"\"");continue;}
    for(i=0;i<foes.length;i++)if(String(foes[i].name).toLowerCase()===nm.toLowerCase()){foe=foes[i];if(!(foe.down||foe.hp<=0))break;}
    if(!foe){R.muts.push("\u26a0 COMBAT_CREATURE refused \u2014 no foe named \""+creaturePublicName(nm)+"\" in this fight");continue;}
    if(bestiaryRecord(foe.name)){R.muts.push("\u26a0 COMBAT_CREATURE refused \u2014 "+creaturePublicName(foe.name)+" is a listed creature under its own name");continue;}
    if(/^none$/i.test(raw)){foe.creature=false;continue;}
    var rec=bestiaryRecord(raw);
    if(!rec){R.muts.push("\u26a0 COMBAT_CREATURE refused \u2014 the bestiary lists no creature named \""+raw+"\"");continue;}
    foe.creature=String(rec.name);R.muts.push("Creature: "+creaturePublicName(foe.name)+" \u2014 "+foePublicName({name:rec.name}));}}},
/* #743 TWO FORMS (design: DOC/DESIGN_743_forms.md, R5/R6/R10): [FORM:Name|true] and [FORM:Name|alternate] set the form of ONE
   individual in play — a foe of the current fight by its row's own tag name, else a character by its own name or registered
   alias (formTarget: EXACT names only — a form is never filed on a look-alike). The target must have an authored alternate.
   An unknown form, an unknown target and a target with no alternate are refused LOUDLY and move nothing; a form already
   showing says nothing, and neither does the FIRST statement of an unstated form (the player has seen no other form: "Woman →
   alternate" would say the woman is a mask). The row's identity never changes: only what the player is shown (formView) and the label
   (foePublicName). Runs after COMBAT_START in the table, so a foe started and formed in one reply is found. Not nc: a
   character changes form outside a fight. */
{t:"FORM",apply:function(text,R){
  var re=/\[FORM:([^\]]*)\]/g,m;
  while((m=re.exec(text))){
    var body=m[1],bar=body.lastIndexOf("|"),nm=(bar>=0?body.slice(0,bar):body).trim(),raw=bar>=0?body.slice(bar+1).trim():"",want=raw.toLowerCase();
    if(want!=="true"&&want!=="alternate"){R.muts.push("\u26a0 FORM refused \u2014 the form is true or alternate, got \""+raw+"\"");continue;}
    var target=formTarget(nm);
    if(!target){R.muts.push("\u26a0 FORM refused \u2014 \""+creaturePublicName(nm)+"\" is not a foe in this fight or a character that can take the tag (exact names only)");continue;}
    var was=formOf(target.individual,target.rec);target.individual.form=want;
    if(was&&was!==want)R.muts.push("Form: "+(target.foe?foePublicName(target.individual):target.individual.name)+" \u2192 "+want);
  }}},
// UA26: g-loop + named addressing (legacy matched only the first bare tag; the 12 named
// [ENEMY_HP:Kresh|-6] forms in the Haiku window were silently DROPPED). Bare form routes to the
// single living foe, else the ENGAGED foe, else first-living + warn — the mutation always lands
// (narrated damage must not vanish; ratified decision 2). Any damage sets combat.engaged.
{t:"ENEMY_HP",nc:1,apply:function(text,R){
  var eTags=text.match(/\[ENEMY_HP:[^\]]+\]/g)||[];var ei;
  for(ei=0;ei<eTags.length;ei++){
    if(!worldState.combat)break;
    var named=eTags[ei].match(/\[ENEMY_HP:([^|\]]+)\|\s*([+-]?\d+)[^\]]*\]/);
    var bare=named?null:eTags[ei].match(/\[ENEMY_HP:\s*([+-]?\d+)[^\]]*\]/);
    var foe=null,dv=0;
    if(named){dv=parseInt(named[2]);foe=combatFoeByName(named[1]);
      if(!foe){console.warn("[combat] named ENEMY_HP target not found: "+named[1].trim()+" — no mutation");continue;}}
    else if(bare){dv=parseInt(bare[1]);
      var living=combatLivingFoes();if(!living.length)continue;
      if(living.length===1)foe=living[0];
      else{var eng=worldState.combat.engaged?combatFoeByName(worldState.combat.engaged):null;
        if(eng&&!eng.down&&eng.hp>0)foe=eng;
        else{foe=living[0];console.warn("[combat] ambiguous bare ENEMY_HP with "+living.length+" foes up — routed to "+foe.name+"; use [ENEMY_HP:Name|-X]");}}}
    else continue;
    var hpWas=foe.hp;
    foe.hp=Math.max(0,foe.hp+dv);if(typeof foe.maxHp==="number"&&isFinite(foe.maxHp)&&foe.hp>foe.maxHp)foe.hp=foe.maxHp;/* audit 2026-11-19, T10: a heal took a foe above its own maximum */
    foeHpSay(foe,dv,hpWas,R);
    worldState.combat.engaged=foe.name;
    if(foe.hp<=0){if(typeof plotArmor==="function"&&plotArmor(foe.name)){foe.hp=1;foe.down="fled";plotArmorRefuse(foe.name,R,"combat");R.muts.push(creaturePublicName(foe.name)+" breaks and flees");}else foeSlain(foe,R);/* #345 */worldState.combat.engaged=null;}/* #319 */
  }}},
// v1.463 (t1188 trafficker ambush): the GM's only way to kill a foe was a damage NUMBER, so a
// narrated stealth execution emitted honest dice damage (-8 vs 18 hp) and the foe stayed up —
// prose said one living, tracker said four. ENEMY_SLAIN is the missing OUTCOME word: the GM
// asserts the death, the engine does the arithmetic (the clock's no-arithmetic philosophy;
// ENEMY_SURRENDERS' outcome-tag shape). NAMED ONLY by design — a malformed bare tag must never
// wipe an encounter, so bare warns + no-ops (it IS stripped, via TAG_STRIP_BARE, so it can't
// leak to the story either). Placed before COMBAT_END so an all-slain response auto-closes.
{t:"ENEMY_SLAIN",nc:1,apply:function(text,R){
  if(!worldState.combat)return;
  var kT=text.match(/\[ENEMY_SLAIN:([^\]]+)\]/g)||[];var ki;
  for(ki=0;ki<kT.length;ki++){var km=kT[ki].match(/\[ENEMY_SLAIN:([^\]]+)\]/);if(!km)continue;
    var kfoe=combatFoeByName(km[1]);
    if(!kfoe){console.warn("[combat] ENEMY_SLAIN target not found: "+km[1].trim()+" — no mutation");continue;}
    if(kfoe.down||kfoe.hp<=0)continue;/* already down — re-emission, quiet no-op */
    if(typeof plotArmor==="function"&&plotArmor(kfoe.name)){kfoe.hp=Math.max(1,kfoe.hp);kfoe.down="fled";plotArmorRefuse(kfoe.name,R,"combat");R.muts.push(creaturePublicName(kfoe.name)+" breaks and flees");}/* #319: a load-bearing foe leaves the fight alive */
    else{kfoe.hp=0;foeSlain(kfoe,R);/* #345: the ring at kill time */R.muts.push(creaturePublicName(kfoe.name)+" slain");}
    if(worldState.combat.engaged===kfoe.name)worldState.combat.engaged=null;}
  if(/\[ENEMY_SLAIN\]/.test(text))console.warn("[combat] bare ENEMY_SLAIN unsupported — name the foe ([ENEMY_SLAIN:Name]); no mutation");}},
// UA2 resolved as IMPLEMENT (user call 2026-07-10): the former phantom becomes a real beat.
// Sits between ENEMY_HP and COMBAT_ROUND so COMBAT_END's all-down close sees surrender state
// emitted in the same response. Named form yields one foe; bare form yields all living.
{t:"ENEMY_SURRENDERS",nc:1,apply:function(text,R){
  if(!worldState.combat)return;
  var nT=text.match(/\[ENEMY_SURRENDERS:([^\]]+)\]/g)||[];var si;
  for(si=0;si<nT.length;si++){var sm=nT[si].match(/\[ENEMY_SURRENDERS:([^\]]+)\]/);if(!sm)continue;
    var sfoe=combatFoeByName(sm[1]);
    if(!sfoe){console.warn("[combat] ENEMY_SURRENDERS target not found: "+sm[1].trim());continue;}
    if(!sfoe.down&&sfoe.hp>0){sfoe.down="surrendered";R.muts.push(creaturePublicName(sfoe.name)+" surrenders");
      if(worldState.combat.engaged===sfoe.name)worldState.combat.engaged=null;}}
  if(/\[ENEMY_SURRENDERS\]/.test(text)){var lv=combatLivingFoes(),li;
    for(li=0;li<lv.length;li++){lv[li].down="surrendered";R.muts.push(creaturePublicName(lv[li].name)+" surrenders");}
    worldState.combat.engaged=null;}}},
{t:"COMBAT_ROUND",nc:1,apply:function(text,R){var cr=text.match(/\[COMBAT_ROUND:(\d+)\]/);if(cr&&worldState.combat)worldState.combat.round=parseInt(cr[1]);}},
// Explicit COMBAT_END closes the WHOLE encounter regardless of foe states. Without the tag, the
// single-foe kill safety net generalizes: ALL foes down auto-closes — any surrendered foe among
// them closes as "surrender" (≡ truce), otherwise victory (MULTI_ENEMY_COMBAT §2).
{t:"COMBAT_END",nc:1,apply:function(text,R){
  __tagNearMiss(text,R,"COMBAT_END","^\\[COMBAT_END:[^\\]]+\\]$","[COMBAT_END:outcome] — victory, fled, truce …",true);/* audit 2026-11-19, T6: a bare [COMBAT_END] left the fight open and said nothing */
  var ce=text.match(/\[COMBAT_END:([^\]]+)\]/);
  if(ce&&!worldState.combat){
    /* #225 (field t2231, the Bronze Bell Warden): a COMBAT_END over a null tracker used to push
       "Combat: victory" into muts and arm the #149 aftermath nudge — a false outcome recorded
       over a fight that was never open (the ghost close at the end of four orphaned turns). The
       tag is absorbed (stripped like everything else); the UA27 warn + the #225 orphan channel
       below carry the loudness. Same-response rewards ([XP:] beside the close) still land —
       they are their own handlers. */
    return;}
  if(ce){
    /* #214① (field 2026-08-22, the Grey-Hided Skulker): the outcome word is a STRUCTURED
       assertion that the fight is over. A victory-shaped close that leaves foes standing in
       the tracker is the narration/stat desync — the prose said "the last of them goes down"
       while Skulker C sat at 8/32. Resolve the survivors HERE, before propagateSlainFoes, so
       a rostered foe’s death still routes through the same scene-evidence gate as any other
       named death; a generic rolled foe simply zeroes. Non-victory outcomes resolve NOTHING —
       fled/truce/disengaged/defeat mean the foe stopped fighting, not that it died. */
    /* #254 (JP0-6, Fable f26; joint review 2026-08-27) — WHICH foes is this close about?
       Handlers run in TABLE order, so COMBAT_START has ALREADY appended any same-response
       newcomer to the DYING encounter before this handler runs; handler order therefore cannot
       answer the question, and #214① below read the whole living list. The answer is POSITIONAL —
       the identical mechanism the COMBAT_STATS/IMMUNE/RESIST/VULN tags already bind by
       (combatStartPositions → combatAttrFoe): a foe whose [COMBAT_START:] sits at a GREATER
       string index than the [COMBAT_END:] arrived after the fight closed and is not part of it.
       "You cut down the last bandit — suddenly the bodyguard draws steel" used to stamp the
       bodyguard slain, and on a save whose sceneRefs ledger was never activated w2DeathAuthorized
       authorizes unconditionally — so a rostered character died with no blow landed. Those foes
       are exempt from the victory resolution AND they CARRY THE TRACKER below: the loss of the
       fresh fight used to be unconditional, happening even when the death gate refused.
       HONEST LIMIT (f26 verifier): a newcomer whose COMBAT_START textually PRECEDES the close is
       NOT protected — that order is ambiguous with the legitimate start-slay-close emission.
       Known narrow gap: a duplicate COMBAT_START after the close naming an ALREADY-living foe
       exempts that foe; the emission is already anomalous (the dup guard warns) and the outcome
       is the conservative one — no invented death. */
    var _ceKeep=[],_ceRest=[];
    if(worldState.combat){
      var _ceIdx=text.indexOf(ce[0]),_ceStarts=R.combatStarts(),_ceAfter={},_cq;
      for(_cq=0;_cq<_ceStarts.length;_cq++){if(_ceStarts[_cq].idx>_ceIdx)_ceAfter[String(_ceStarts[_cq].name||"").toLowerCase()]=1;}
      var _ceStanding=combatLivingFoes(),_cs2;
      for(_cs2=0;_cs2<_ceStanding.length;_cs2++){
        if(_ceAfter[String(_ceStanding[_cs2].name||"").toLowerCase()])_ceKeep.push(_ceStanding[_cs2]);
        else _ceRest.push(_ceStanding[_cs2]);
      }
    }
    /* #268 (Fable f27): recognition is DEFEAT-EXCLUSION FIRST, victory-markers-ANYWHERE second.
       The old anchored /^(victor|won|...)/ missed every decorated form — "pyrrhic victory",
       "decisive victory", "the battle is won" — silently reproducing the pre-#214 discard. The
       exclusion runs first so a mixed outcome ("defeat — the warden kills the party") can never
       read as a win off its fatal verb; a genuinely unrecognized word over LIVING foes is LOUD
       (the else-branch below) instead of a silent discard — it can under-resolve, never falsely kill. */
    var _ceOut=ce[1].trim();
    /* Queue entry 29 probe 4 (2026-09-03): with NO fight open before this response, COMBAT_START (table order)
       has already minted the tracker by the time this handler runs, so the #225 null-tracker absorb above
       cannot fire and "Combat: victory" was recorded over a fight that never was. If EVERY foe in the tracker
       started after the close, the close refers to nothing: absorb it — no outcome line, no milestone, no
       aftermath arm — and let the fresh encounter carry exactly as #254 intends. */
    var _ceGhost=!!(worldState.combat&&!_ceRest.length&&_ceKeep.length&&_ceKeep.length===worldState.combat.foes.length);
    if(_ceGhost){if(typeof console!=="undefined")console.warn("[combat] COMBAT_END:"+_ceOut+" before any fight — every foe in the tracker was introduced after the close; absorbed, the new encounter carries (#225/#254)");R.muts.push("\u26a0 COMBAT_END before any fight \u2014 absorbed; the encounter that opened this response carries on");}
    var _ceDefeatLed=/(defeat|\blost\b|\bloss\b|the party (falls|fell|dies|died|is slain|was slain|is wiped|breaks)|you (die|died|fall|fell|are slain|were slain)|tpk|fled|flee|escape|retreat|withdraw|disengag|truce|parley|stand-?off|spared|surrender|captur)/i.test(_ceOut);
    var _ceVictory=!_ceDefeatLed&&/(victor|triumph|\bw[oi]n\b|\bwins\b|rout|slain|slaughter|kill|\bdead\b|destroy|crush|annihilat|vanquish|put down)/i.test(_ceOut);
    if(worldState.combat&&!_ceVictory&&!_ceDefeatLed&&_ceRest.length){
      /* the unrecognized-outcome fork: foes are DISCARDED (pre-#214 semantics, never falsely
         killed) but no longer silently — both channels hear it, the recovery vocabulary taught. */
      var _ceUn=[],_cu;for(_cu=0;_cu<_ceRest.length;_cu++)_ceUn.push(creaturePublicName(_ceRest[_cu].name));
      if(typeof console!=="undefined")console.warn("[combat] COMBAT_END outcome '"+_ceOut+"' not recognized as victory or defeat — "+_ceUn.join(", ")+" discarded UNresolved (if they died, re-assert with [ENEMY_SLAIN:name] before the close) (#268)");
      R.muts.push("⚠ outcome '"+_ceOut+"' not recognized — "+_ceUn.join(", ")+" left the fight unresolved (not slain)");
      if(typeof showToast==="function")showToast("⚠ Combat closed on an unrecognized outcome ('"+_ceOut+"') with "+_ceUn.length+" foe(s) unresolved");
    }
    if(worldState.combat&&_ceVictory){
      var _ceLive=_ceRest,_cl;
      for(_cl=0;_cl<_ceLive.length;_cl++){_ceLive[_cl].hp=0;foeSlain(_ceLive[_cl],R);/* #345 */
        R.muts.push(creaturePublicName(_ceLive[_cl].name)+" slain (still standing at victory — resolved to the narration)");}
      if(_ceLive.length){
        if(typeof console!=="undefined")console.warn("[combat] COMBAT_END:"+ce[1].trim()+" closed with "+_ceLive.length+" foe(s) still standing \u2014 resolved as slain; the narration outranks an untagged hp bar (#214)");
        if(typeof showToast==="function")showToast("\u2694 "+(_ceLive.length===1?creaturePublicName(_ceLive[0].name)+" was":_ceLive.length+" foes were")+" still standing at victory \u2014 resolved as slain");
      }
    }
    if(worldState.combat&&_ceVictory&&!_ceGhost){var _bf=combatBossFoes();if(_bf.length)awardMilestoneXp("boss",_bf.map(function(f){return creaturePublicName(f.name);}).join(", "),R);}/* #302: one boss payday per victory close, however many bosses fell */
    if(!_ceGhost){propagateSlainFoes(R);/* B3: stamp registered-NPC kills BEFORE the tracker vanishes */if(!/\[LOCATION_STATE:/i.test(text))worldState.pendingLocState={node:(worldState.combat&&worldState.combat.node)||(typeof currentNodeKey==="function"?locResolve(currentNodeKey()):null),turn:worldState.turn};/* #149: arm the aftermath nudge at the fight's OWN node; a response that already filed a [LOCATION_STATE:] used the channel itself */
    R.muts.push("Combat: "+ce[1].trim());}
    if(_ceKeep.length){
      /* #254: the closed fight is over and its corpses go with it; the post-close arrivals become
         a NEW encounter at the node the party stands on now. The #149 aftermath anchor above
         still points at the OLD fight's node — that is deliberate, the damage happened there. */
      var _ceNm=[],_cn;for(_cn=0;_cn<_ceKeep.length;_cn++)_ceNm.push(creaturePublicName(_ceKeep[_cn].name));
      worldState.combat={round:1,engaged:null,foes:_ceKeep,node:(typeof currentNodeKey==="function"?locResolve(currentNodeKey()):null)};
      R.muts.push("Combat continues: "+_ceNm.join(", ")+" (entered after the close — not part of it)");
      if(typeof console!=="undefined")console.warn("[combat] COMBAT_END:"+ce[1].trim()+" closed the old fight, but "+_ceNm.join(", ")+" entered AFTER the close tag — exempt from its resolution and carried into a new encounter (#254)");
    }else worldState.combat=null;
    return;}
  if(!worldState.combat)return;
  var f=worldState.combat.foes,i,anyUp=false,surr=false,names=[];
  for(i=0;i<f.length;i++){if(!f[i].down&&f[i].hp>0){anyUp=true;break;}
    if(f[i].down==="surrendered")surr=true;names.push(creaturePublicName(f[i].name));}
  if(anyUp||!f.length)return;
  propagateSlainFoes(R);/* B3: auto-close path — same stamp */
  if(!/\[LOCATION_STATE:/i.test(text))worldState.pendingLocState={node:(worldState.combat&&worldState.combat.node)||(typeof currentNodeKey==="function"?locResolve(currentNodeKey()):null),turn:worldState.turn};/* #149: auto-close arms the same aftermath nudge; #156B: canonical anchor */
  worldState.combat=null;
  R.muts.push(surr?"Combat: surrender ("+names.join(", ")+")":"Combat: victory ("+names.join(", ")+")");}},
{t:"ABILITY_GAINED",apply:function(text,R){var abs=text.match(/\[ABILITY_GAINED:([^|\]]+)\|([^\]]+)\]/g)||[];var abi;for(abi=0;abi<abs.length;abi++){var abp=abs[abi].match(/\[ABILITY_GAINED:([^|\]]+)\|([^\]]+)\]/);if(!abp)continue;if(!worldState.character.abilities)worldState.character.abilities=[];
  /* #490: a description that opens with a party member's name and never addresses the hero is
     THAT companion's ability (the t2045 Blindsense). It goes to their sheet — or, already held
     there, nowhere — and the summary line says so either way. */
  var abWho=abilityTagSubject(abp[2],worldState.character.name,(typeof partyCompanionsWithSheets==="function"?partyCompanionsWithSheets(true):[]).map(function(n){return n.name;})),abCs=abWho?findCompanionChar(abWho):null;
  if(abCs){
    var abNm=abp[1].trim();
    if(abilityHeldAs(abCs,abNm))R.muts.push(abNm+" is "+abWho+"'s — already on their sheet");
    else{if(!abCs.abilities)abCs.abilities=[];abCs.abilities.push({nm:abNm,ds:abp[2].trim(),gained:R.turn});R.muts.push(abWho+": ability "+abNm+" (the tag named the hero; the description is theirs)");}
    if(typeof console!=="undefined")console.warn("[tags] [ABILITY_GAINED:"+abNm+"] describes "+abWho+", a party member — filed on their sheet, not the hero's (#490)");
    continue;
  }
  if(!abilityHeldAs(worldState.character,abp[1])){worldState.character.abilities.push({nm:abp[1],ds:abp[2],gained:R.turn});R.muts.push("Ability: "+abp[1]);}}}},
{t:"ALIGNMENT",apply:function(text,R){__tagNearMiss(text,R,"ALIGNMENT","^\\[ALIGNMENT:(?:[Ll][Aa][Ww]|[Gg][Oo][Oo][Dd])[+-]\\d+\\]$","[ALIGNMENT:law-or-good|+N/-N]");/* audit A6 */var alms=text.match(/\[ALIGNMENT:([Ll][Aa][Ww]|[Gg][Oo][Oo][Dd])([+-]\d+)\]/g)||[];var ali;for(ali=0;ali<alms.length;ali++){var ap=alms[ali].match(/\[ALIGNMENT:([Ll][Aa][Ww]|[Gg][Oo][Oo][Dd])([+-]\d+)\]/);/* P3 */if(ap){if(!worldState.character.alignLaw)worldState.character.alignLaw=0;if(!worldState.character.alignGood)worldState.character.alignGood=0;if(ap[1].toLowerCase()==="law")worldState.character.alignLaw=Math.max(-3,Math.min(3,worldState.character.alignLaw+parseInt(ap[2])));else worldState.character.alignGood=Math.max(-3,Math.min(3,worldState.character.alignGood+parseInt(ap[2])));var newAl=alignLabel(worldState.character.alignLaw,worldState.character.alignGood);if(newAl!==worldState.character.actualAlignment){R.muts.push("Align: "+newAl);worldState.character.actualAlignment=newAl;}}}}},
{t:"SPELL_USED",apply:function(text,R){var spellUsed=text.match(/\[SPELL_USED:([^\]]+)\]/g)||[];var sui;for(sui=0;sui<spellUsed.length;sui++){var sup=spellUsed[sui].match(/\[SPELL_USED:([^\]]+)\]/);if(sup&&worldState.character.spells){var spNm=sup[1].toLowerCase().trim(),spj,spHit=false;for(spj=0;spj<worldState.character.spells.length;spj++){var sp=worldState.character.spells[spj];if(sp.lvl===0)continue;
var spBase=sp.nm.replace(/\s*\(.*\)/,"").toLowerCase().trim();if(spBase===spNm||sp.nm.toLowerCase()===spNm){manaPayCast(worldState.character,sp,"",R);spellSelfConditionFile(worldState.character,sp,text,R,"");/* #644 */spHit=true;break;}}if(!spHit&&typeof console!=="undefined")console.warn("[tags] SPELL_USED: '"+sup[1].trim()+"' is not on the player's sheet — no cast booked (#136③)");}}}},
// UA25: the companion twin of SPELL_USED — inserted HERE (not in the companion cluster) so a
// same-response cast-then-rest resolves rest-last for companions exactly as it does for the
// player (SPELL_USED runs before REST in table order). Misses warn: a companion cast the
// engine can't book is the free-casting drift this tag exists to close (no-silent-failures).
/* #751 ABILITY USES: [ABILITY_USED:name] spends a limited ability on the hero's sheet, [COMPANION_ABILITY_USED:Name|name] on a
   party member's (abilityMarkUsed, helpers.js \u2014 the one writer; exact names, the "(1/day)" and "[racial]" dressing aside).
   An ability not on the sheet is refused loudly; one that is never spent (passive, at-will) is accepted in silence; one
   already spent is said \u2014 the GM narrated a use the sheet could not pay, as a short mana pool is said. A use that waits on
   the player's own roll is NOT spent here: the [CHECK:] of this reply names it, and the roll spends it (rollPendingCheck) \u2014
   a player who holds back has used nothing. */
{t:"ABILITY_USED",apply:function(text,R){var re=/\[ABILITY_USED:([^\]]+)\]/g,m;while((m=re.exec(text))){var nm=m[1].trim();if(!nm||!worldState.character)continue;
  abilityUseFile(worldState.character,nm,"",R);}}},
{t:"COMPANION_ABILITY_USED",apply:function(text,R){__tagNearMiss(text,R,"COMPANION_ABILITY_USED","^\\[COMPANION_ABILITY_USED:[^|\\]]+\\|[^\\]]+\\]$","[COMPANION_ABILITY_USED:Name|ability name]");var re=/\[COMPANION_ABILITY_USED:([^|\]]+)\|([^\]]+)\]/g,m;while((m=re.exec(text))){var who=m[1].trim(),cs=findCompanionChar(who);
  if(!cs){R.muts.push("\u26a0 [COMPANION_ABILITY_USED:] "+who+" \u2014 no party member with a sheet by that name");if(typeof console!=="undefined")console.warn("[tags] COMPANION_ABILITY_USED: no party member matches '"+who+"' \u2014 use not booked (#751)");continue;}
  abilityUseFile(cs,m[2].trim(),who,R);}}},
{t:"COMPANION_SPELL_USED",apply:function(text,R){var csuTags=text.match(/\[COMPANION_SPELL_USED:([^|\]]+)\|([^\]]+)\]/g)||[];var csui;
  for(csui=0;csui<csuTags.length;csui++){var csum=csuTags[csui].match(/\[COMPANION_SPELL_USED:([^|\]]+)\|([^\]]+)\]/);if(!csum)continue;
  var csuCs=findCompanionChar(csum[1]);
  if(!csuCs||!csuCs.spells){console.warn("[tags] COMPANION_SPELL_USED: no party member matches '"+csum[1].trim()+"' — cast not booked");continue;}
  var csuNm=csum[2].toLowerCase().trim(),csuj,csuHit=false;
  for(csuj=0;csuj<csuCs.spells.length;csuj++){var csp=csuCs.spells[csuj];
    var cspBase=csp.nm.replace(/\s*\(.*\)/,"").toLowerCase().trim();
    if(cspBase===csuNm||csp.nm.toLowerCase()===csuNm){csuHit=true;
      if(csp.lvl===0)break;/* cantrips never expend — same rule as the player; matched, so no warn */
      manaPayCast(csuCs,csp,csum[1].trim()+" ",R);spellSelfConditionFile(csuCs,csp,text,R,csum[1].trim());/* #649: their lasting self-spell lands on their sheet, as the hero's does */break;}}/* #110: same payment routine, the COMPANION's own pool */
  if(!csuHit)console.warn("[tags] COMPANION_SPELL_USED: "+csum[1].trim()+" knows no spell matching '"+csum[2].trim()+"' — cast not booked");}}},
/* #138: EXTERNAL mana effects (a leech's drain, a mana burn, a restorative draught) — the GM
   asserts the effect, the engine does ALL arithmetic, clamped 0..manaMax. Deliberately NOT for
   cast costs: manaPayCast above owns those (doc-forbidden pairing — a [MANA:] beside the same
   cast double-charges). A manaless target is a LOUD no-op — draining a Warrior is a GM misfire
   worth surfacing, never a minted pool. Placed directly after the cast twins so a same-response
   cast-then-drain resolves in emission order. */
{t:"MANA",apply:function(text,R){var mnTags=text.match(/\[MANA:\s*([+-]?\d+)(?:\|([^\]]*))?\]/g)||[];var mni;
  for(mni=0;mni<mnTags.length;mni++){var mnm=mnTags[mni].match(/\[MANA:\s*([+-]?\d+)(?:\|([^\]]*))?\]/);if(!mnm)continue;
  var mnC=worldState.character,mnMax=manaMax(mnC);
  if(!mnMax){console.warn("[tags] MANA: "+(mnC.name||"the player")+" has no mana pool — external mana effect ignored");continue;}
  var mnD=parseInt(mnm[1],10)||0;
  mnC.mana=Math.max(0,Math.min(mnMax,manaCur(mnC)+mnD));
  R.muts.push("Mana "+(mnD>=0?"+":"")+mnD+(mnm[2]?" ("+mnm[2].trim()+")":"")+" → "+mnC.mana+"/"+mnMax);}}},
{t:"COMPANION_MANA",apply:function(text,R){var cmnTags=text.match(/\[COMPANION_MANA:([^|\]]+)\|\s*([+-]?\d+)(?:\|([^\]]*))?\]/g)||[];var cmni;
  for(cmni=0;cmni<cmnTags.length;cmni++){var cmnm=cmnTags[cmni].match(/\[COMPANION_MANA:([^|\]]+)\|\s*([+-]?\d+)(?:\|([^\]]*))?\]/);if(!cmnm)continue;
  var cmnCs=findCompanionChar(cmnm[1]);
  if(!cmnCs){console.warn("[tags] COMPANION_MANA: no party member matches '"+cmnm[1].trim()+"' — effect not booked");continue;}
  var cmnMax=manaMax(cmnCs);
  if(!cmnMax){console.warn("[tags] COMPANION_MANA: "+cmnm[1].trim()+" has no mana pool — external mana effect ignored");continue;}
  var cmnD=parseInt(cmnm[2],10)||0;
  cmnCs.mana=Math.max(0,Math.min(cmnMax,manaCur(cmnCs)+cmnD));
  R.muts.push(cmnm[1].trim()+": mana "+(cmnD>=0?"+":"")+cmnD+(cmnm[3]?" ("+cmnm[3].trim()+")":"")+" → "+cmnCs.mana+"/"+cmnMax);}}},
{t:"SPELL_DEF",apply:function(text,R){var spellDefs=text.match(/\[SPELL_DEF:([^\]]+)\]/g)||[];var sdi;for(sdi=0;sdi<spellDefs.length;sdi++){
  var sdm=spellDefs[sdi].match(/\[SPELL_DEF:([^\]]+)\]/);if(!sdm)continue;
  var sdParts=sdm[1].split("|"),sdName=(sdParts[0]||"").trim();if(!sdName||typeof capBaseName!=="function")continue;
  var sdKey=capBaseName(sdName);if(!worldState.capabilityBible)worldState.capabilityBible=keyedDict();
  if(worldState.capabilityBible[sdKey]){if(typeof console!=="undefined")console.warn("[tags] SPELL_DEF: '"+sdName+"' already defined — write-once, redefinition ignored (#136③)");continue;}
  /* #253 (JP0-8, Fable f51; owner ruling 2026-08-28): a name the STATIC bible already carries is
     not a correction, it is a permanent SHADOW. capabilityLookup gives the overlay precedence, so
     one hallucinated [SPELL_DEF:Fireball|tier=1|…] rewrote the injected canon, the card, the
     viewer AND the mana price (manaSpellCost→manaMax) forever, behind a muts line that read like
     an ordinary definition. The doc line already forbade it and canonizeCompanionSpellDefs
     (game.js) already refused on-catalog names at its one call site — only the handler disagreed.
     Emergent (off-catalog) spells keep the overlay-wins write-once flow untouched; pre-existing
     shadows are left as written (no migration — historical canon stands). */
  if(typeof capIsBaseCatalog==="function"&&capIsBaseCatalog(sdName)){
    if(typeof console!=="undefined")console.warn("[tags] SPELL_DEF: '"+sdName+"' is already curated in the capability bible — REFUSED, curated canon is not redefinable in play (#253); invent a distinct name for a genuinely new working");
    R.muts.push("⚠ Spell canon NOT redefined: "+sdName+" is already curated — the official entry stands");
    continue;}
  var sdEntry={kind:"spell",tier:0,cost:"at-will",isMagical:true,category:[],range:"",targets:"",duration:"",effect:""},sdp;
  var SD_KEYS={range:1,targets:1,target:1,duration:1,effect:1,cost:1,tier:1,save:1,dice:1,category:1,magical:1};
  for(sdp=1;sdp<sdParts.length;sdp++){var sdf=defFieldRead(sdParts[sdp],SD_KEYS);/* #436: the ONE field reader — "range:30 ft" is keyed too, not dropped */if(!sdf.keyed){if(typeof console!=="undefined")console.warn("[tags] SPELL_DEF: positional field '"+sdf.val+"' on "+sdName+" ignored — the form is key=value (range=|targets=|duration=|effect=|cost=|tier=) (audit A2)");continue;}var kk=sdf.key,vv=sdf.val;
    if(kk==="range")sdEntry.range=vv;else if(kk==="targets"||kk==="target")sdEntry.targets=vv;else if(kk==="duration")sdEntry.duration=vv;else if(kk==="effect")sdEntry.effect=vv;else if(kk==="cost")sdEntry.cost=vv;else if(kk==="tier"){var _sdT=parseInt(vv);if(isNaN(_sdT)&&typeof console!=="undefined")console.warn("[tags] SPELL_DEF: unparseable tier '"+vv+"' on "+sdName+" — defaulting to 0 (#136③)");sdEntry.tier=isNaN(_sdT)?0:_sdT;}else if(kk==="save")sdEntry.save=vv;else if(kk==="dice")sdEntry.dice=vv;else if(kk==="category")sdEntry.category=vv.split(",").map(function(x){return x.trim().toLowerCase();}).filter(Boolean);else if(kk==="magical")sdEntry.isMagical=/^\s*(y|t|1|true)/i.test(vv);}
  /* audit A2: never file an EMPTY canon — write-once means an empty definition served forever and priced casts off tier 0
     (the #298 ITEM_DEF class, worse because there is no confirmation step). A def with no range/targets/duration/effect is
     refused loud; the GM re-emits it in key=value form next turn. */
  if(!sdEntry.range&&!sdEntry.targets&&!sdEntry.duration&&!sdEntry.effect){if(typeof console!=="undefined")console.warn("[tags] SPELL_DEF: '"+sdName+"' carried no key=value fields (positional form is not read) — REFUSED, nothing filed (audit A2)");R.muts.push("⚠ Spell canon NOT defined: "+sdName+" — no key=value fields (write range=…|targets=…|duration=…|effect=…)");continue;}
  /* audit 2026-11-19, T3: the tier was stored as written, and manaSpellCost prices a cast off it while manaMax sums those
     costs — so a model-written tier=999999 made the caster's mana pool a million, and tier=-50 made it negative, for good
     (the definition is write-once). A tier outside the bible's own range is refused whole; the GM re-emits it in range. */
  if(sdEntry.tier<0||sdEntry.tier>capTierMax()){if(typeof console!=="undefined")console.warn("[tags] SPELL_DEF: '"+sdName+"' REFUSED — tier "+sdEntry.tier+" is outside the capability bible's range 0–"+capTierMax()+"; nothing filed (audit T3)");R.muts.push("⚠ [SPELL_DEF:"+sdName+"] refused — tier "+sdEntry.tier+" is outside 0–"+capTierMax()+"; re-emit it with a tier in range");continue;}
  worldState.capabilityBible[sdKey]=sdEntry;R.muts.push("Spell canon defined: "+sdName);
}}},
/* #81: [ITEM_DEF:] is a PROPOSAL, never a write — the ruled difference from SPELL_DEF's
   write-once-direct. The engine queues it on worldState.pendingItemDefs; the player accepts or
   declines (itemDefAccept/itemDefDecline, helpers.js) and only acceptance writes the overlay
   (model-authored write-once was rejected: the first hallucination becomes permanent canon). */
{t:"ITEM_DEF",apply:function(text,R){var itemDefs=text.match(/\[ITEM_DEF:([^\]]+)\]/g)||[];var idi;for(idi=0;idi<itemDefs.length;idi++){
  var idm=itemDefs[idi].match(/\[ITEM_DEF:([^\]]+)\]/);if(!idm)continue;
  var idParts=idm[1].split("|"),idName=(idParts[0]||"").trim();if(!idName||typeof itemBaseName!=="function")continue;
  var idKey=itemBaseName(idName);if(!idKey)continue;
  if(typeof itemDefOverlayReplaceable==="function"?!itemDefOverlayReplaceable(idKey):(worldState.itemBible&&worldState.itemBible[idKey])){if(typeof console!=="undefined")console.warn("[tags] ITEM_DEF: '"+idName+"' already in the accepted overlay — write-once, redefinition ignored (#81)");continue;}
  if(!worldState.pendingItemDefs)worldState.pendingItemDefs=[];
  var idDup=false,idq;for(idq=0;idq<worldState.pendingItemDefs.length;idq++){if(worldState.pendingItemDefs[idq].key===idKey){idDup=true;break;}}
  if(idDup){if(typeof console!=="undefined")console.warn("[tags] ITEM_DEF: '"+idName+"' already awaiting player confirmation — duplicate proposal dropped (#81)");continue;}
  if(worldState.pendingItemDefs.length>=5){if(typeof console!=="undefined")console.warn("[tags] ITEM_DEF: proposal queue full (5) — '"+idName+"' dropped (runaway-model guard, #81)");R.muts.push("⚠ Item canon proposal dropped — '"+idName+"': five proposals already await your confirmation (accept or decline them first)");if(worldState.itemDefAsked)delete worldState.itemDefAsked[idKey];/* #481 D8: said in the summary line, and the item's ask is not consumed */continue;}
  var idEntry={category:"tool",effect:"N/A",uses:"N/A",value:"N/A"},idp;
  var ID_CATS={},_idci,_idcs=invCategoryIds();for(_idci=0;_idci<_idcs.length;_idci++)ID_CATS[_idcs[_idci]]=1;/* #607: derived from the ONE registry (helpers.js) — a new category is one registry entry */
  /* #298 (playtest v1767): the engine note taught the POSITIONAL form [ITEM_DEF:name|category|effect|uses|value]
     while this parser read only key=value pairs — every positional part was skipped SILENTLY and the player
     was asked to accept an empty "tool / N/A" definition (three were accepted as canon in the run). Both
     grammars are legal: a bare part is read by position (category, effect, uses, value).
     #436 (The Necrotic Dungeon t11): a KEYED part is '=' or a known key with a colon (defFieldRead, helpers.js —
     "uses:at-will|value:800 gp" used to be read by position, and the price overwrote the drain effect the GM had
     written); keyed parts are collected FIRST, and bare parts then fill only the slots no keyed part claimed, in
     order — a keyed field is never overwritten by position, whichever order the GM wrote them in. */
  var idFields=[],idBare=[],idSet=keyedDict();
  for(idp=1;idp<idParts.length;idp++){var idf=defFieldRead(idParts[idp],ITEM_DEF_KEYS);
    if(!idf.keyed){idBare.push(idf.val);continue;}
    if(ownValue(ITEM_DEF_KEYS,idf.key)){idSet[idf.key]=1;idFields.push(idf);}
    else if(typeof console!=="undefined")console.warn("[tags] ITEM_DEF: field '"+idf.key+"' on '"+idName+"' ignored — instance state never enters a TYPE definition (#81)");}
  var idPos=["category","effect","uses","value"],idSlot=0,idb;
  for(idb=0;idb<idBare.length;idb++){while(idSlot<idPos.length&&idSet[idPos[idSlot]])idSlot++;
    if(idSlot>=idPos.length){if(typeof console!=="undefined")console.warn("[tags] ITEM_DEF: extra positional field '"+idBare[idb]+"' on '"+idName+"' ignored (#298)");continue;}
    idFields.push({key:idPos[idSlot++],val:idBare[idb]});}
  for(idp=0;idp<idFields.length;idp++){var idk=idFields[idp].key,idv=idFields[idp].val;
    if(idk==="category"){var idc=idv.toLowerCase();if(ownValue(ID_CATS,idc))idEntry.category=idc;else if(typeof console!=="undefined")console.warn("[tags] ITEM_DEF: unknown category '"+idv+"' on '"+idName+"' — kept as "+idEntry.category+" (#81)");}
    else if(idk==="magical"||idk==="weight"){
      if(idk==="magical"&&/^(true|false)$/i.test(idv))idEntry.magical=idv.toLowerCase()==="true";
      else if(idk==="weight"&&/^\d+(?:\.\d+)?$/.test(idv)&&isFinite(+idv))idEntry.weight=+idv;
      else if(idv&&idv!=="N/A"){
        R.muts.push("⚠ Ignored invalid "+idk+" for "+idName);
        if(typeof console!=="undefined")console.warn("[items] invalid "+idk+" on "+idName);
      }
    }
    else if(idv)idEntry[idk]=idv;}
  /* #436: the fingerprint can also arrive INSIDE a keyed effect ("effect=value:20 gp") — one predicate, every boundary */
  var idHeal=(typeof itemDefHeal==="function")?itemDefHeal(idEntry):"";
  if(idHeal&&typeof console!=="undefined")console.warn("[tags] ITEM_DEF: the effect on '"+idName+"' was only a "+idHeal+" label — moved into "+idHeal+", effect left undefined (#436)");
  worldState.pendingItemDefs.push({key:idKey,name:idName,entry:idEntry,turn:R.turn});
  R.muts.push("Item canon proposed: "+idName+" (awaiting your confirmation)");
}}},
{t:"REST",apply:function(text,R){__tagNearMiss(text,R,"REST","^\\[REST:\\s*(?:[Ll][Oo][Nn][Gg]|[Ss][Hh][Oo][Rr][Tt])\\b[^\\]]*\\]$","[REST:long] or [REST:short]",true);/* T6: [REST] and [REST:full] rested nobody and said nothing *//* audit 2026-11-19, P3: ONE RULE FOR CASE — a tag's NAME is upper case; its operand may be written in any case. REST, ALIGNMENT and COMPANION_ALIGNMENT matched the whole tag without case, so [rest:long] rested the party while the review whitelist, the strip, the unknown-tag scan and the provenance ring (all upper-case only) never saw it: it ran through a whitelisted review call and stayed in the story, read aloud. */if(/\[REST:\s*[Ll][Oo][Nn][Gg]\b[^\]]*\]/.test(text)&&typeof restSpells==="function"){var _wake=(typeof clockNamedWake==="function")?clockNamedWake(text):null;if(_wake)worldState.restWake=_wake;/* #389: the GM named the wake — transient, deleted below */var _sleepMode=(typeof clockSleepMode==="function")?clockSleepMode():"dawn";/* #346: read before the roll */var _faded=(typeof restClearPartyOwnSpellConditions==="function")?restClearPartyOwnSpellConditions():[];/* #649: party-wide */if(_faded.length)R.muts.push("Faded over the rest: "+_faded.join(", "));/* #644: the engine's own self-spell conditions end with a night's sleep */var _slept;try{_slept=restSpells(true);}finally{delete worldState.restWake;}/* #89: restSpells owns the dawn roll — one site, both paths (button + tag); #300: it heals to full and, from the tag path, QUEUES the camp (taken at commit, never mid-parse) */R.muts.push("Rest: healed to full, spell slots restored"+(_slept?"; "+(_sleepMode==="fixed"?"slept eight hours":_sleepMode==="named"?"slept until "+_wake.label+" (named)":"slept until dawn")+" (+"+_slept+"m, "+clockFmt()+")":""));worldState.checkpointDue="rest";}
  else if(/\[REST:\s*[Ss][Hh][Oo][Rr][Tt]\b[^\]]*\]/.test(text)&&typeof restShortHeal==="function"){var _sh=restShortHeal();if(_sh)R.muts.push("Short rest: +"+_sh+" HP");var _shAb=abilitiesRestoreParty("short");if(_shAb.length)R.muts.push("Ready again: "+_shAb.join(", "));/* #751 */}}},
{t:"LORE",apply:function(text,R){var lores=text.match(/\[LORE:([^\]]+)\]/g)||[];for(var li=0;li<lores.length;li++){var lp=lores[li].match(/\[LORE:([^\]]+)\]/);if(lp)fileLore(lp[1]);}}},
{t:"DECISION",apply:function(text,R){var decs=text.match(/\[DECISION:([^\]]+)\]/g)||[];for(var di=0;di<decs.length;di++){var dp=decs[di].match(/\[DECISION:([^\]]+)\]/);if(dp)fileDecision(R.turn,dp[1]);}}},
{t:"FUTURE_EVENT",apply:function(text,R){__tagNearMiss(text,R,"FUTURE_EVENT","^\\[FUTURE_EVENT:[^|\\]]+\\|[^\\]]+\\]$","[FUTURE_EVENT:what|when]");var fes=text.match(/\[FUTURE_EVENT:([^|\]]+)\|([^\]]+)\]/g)||[];for(var fi=0;fi<fes.length;fi++){var fp=fes[fi].match(/\[FUTURE_EVENT:([^|\]]+)\|([^\]]+)\]/);if(fp){var _fw=fp[2],_fk=false;/* audit K2 (owner ruling): a trailing |known says the hero knows of it; alone in the when seat it is the marker, never the when */var _fp=String(_fw).split("|"),_fj;/* review: only the exact word marks; any other third field (|unknown, |secret, |known: yes) marks nothing and is still cut from the when, which used to keep it and miss the clock */if(_fp.length===1){if(/^\s*known\s*$/i.test(_fw)){_fk=true;_fw="soon";}}else{_fw=_fp[0];for(_fj=1;_fj<_fp.length;_fj++)if(/^\s*known\s*$/i.test(_fp[_fj]))_fk=true;}fileFutureEvent(_fw,"",fp[1],R.turn,_fk);if(fileFutureEvent._lastRefusal)R.muts.push("⚠ Not put on the clock: "+fp[1].trim().slice(0,60)+" — "+fileFutureEvent._lastRefusal+"; kept as a pending event with no clock time");/* #777 review: the schedule's refusal reached the console only */}}}},
{t:"FUTURE_EVENT_RESOLVED",apply:function(text,R){var fres=text.match(/\[FUTURE_EVENT_RESOLVED:([^\]]+)\]/g)||[];var fri;for(fri=0;fri<fres.length;fri++){var frp=fres[fri].match(/\[FUTURE_EVENT_RESOLVED:([^\]]+)\]/);if(frp)resolveFutureEvent(frp[1]);}}},
{t:"NPC_NOTE",apply:function(text,R){__tagNearMiss(text,R,"NPC_NOTE","^\\[NPC_NOTE:[^|\\]]+\\|[^\\]]+\\]$","[NPC_NOTE:name|note]");var nns=text.match(/\[NPC_NOTE:([^|\]]+)\|([^\]]+)\]/g)||[];for(var nni=0;nni<nns.length;nni++){var nnp=nns[nni].match(/\[NPC_NOTE:([^|\]]+)\|([^\]]+)\]/);if(nnp)fileNpcEvent(nnp[1],nnp[2],R.turn);}}},
{t:"NPC_FORGET",apply:function(text,R){var forgets=text.match(/\[NPC_FORGET:([^|\]]+)\|([^\]]+)\]/g)||[];var fgi;for(fgi=0;fgi<forgets.length;fgi++){var fgp=forgets[fgi].match(/\[NPC_FORGET:([^|\]]+)\|([^\]]+)\]/);if(!fgp)continue;var fgName=resolveNpcName(fgp[1].trim()),fgWhat=fgp[2].trim().toLowerCase();var fgNpc=memory.npcs[fgName];if(!fgNpc){/* audit A8: the Oubliate spell was spent and the tag vanished in silence */if(typeof console!=="undefined")console.warn("[tags] NPC_FORGET: no memory record for '"+fgName+"' — nothing to forget (#136③)");R.muts.push("⚠ [NPC_FORGET:] "+fgName+" — no memory record (nothing forgotten)");continue;}var fgRem=0;if(fgNpc.knowledge){var fgkb=fgNpc.knowledge.length;fgNpc.knowledge=fgNpc.knowledge.filter(function(k){if(String(k).toLowerCase().indexOf(fgWhat)<0)return true;memArchive().npcForgotten.push({npc:fgName,fact:String(k),turn:worldState.turn,cause:fgp[2].trim()});return false;});fgRem+=fgkb-fgNpc.knowledge.length;}if(fgNpc.events){var fgeb=fgNpc.events.length;fgNpc.events=fgNpc.events.filter(function(e){var _fgN=String(e&&e.note!==undefined?e.note:e);if(_fgN.toLowerCase().indexOf(fgWhat)<0)return true;memArchive().npcForgotten.push({npc:fgName,fact:_fgN,turn:worldState.turn,cause:fgp[2].trim()});return false;});fgRem+=fgeb-fgNpc.events.length;}/* #136④ RULING: Oubliate keeps its BREADTH (everything matching is the spell's contract — narrowing would change a shipped ability); the fix is the tombstone. npcForgotten is never injected anywhere, so the fiction still forgets; the operator can recover. */R.muts.push(fgName+" forgets: "+fgp[2].trim()+(fgRem?" ("+fgRem+")":""));}}},
// #57 leg B: turn-time supersession — commits a reveal THE TURN it lands instead of waiting for
// the next summarize window. knowledge[] ONLY (events are turn-stamped history, true at their
// time — scrubbing history is NPC_FORGET/Oubliate's domain); retired lines ARCHIVE, never vanish
// (the P12 discipline). The new fact records even when nothing matched — the reveal is canon
// whether or not the hedge ever made it to file (a no-match scrub warns for attribution).
{t:"NPC_SUPERSEDE",apply:function(text,R){__tagNearMiss(text,R,"NPC_SUPERSEDE","^\\[NPC_SUPERSEDE:[^|\\]]*\\S[^|\\]]*\\|[^|\\]]*\\S[^|\\]]*\\|[^|\\]]*\\S[^|\\]]*\\]$","[NPC_SUPERSEDE:name|outdated|truth] — three non-blank fields");var sups=text.match(/\[NPC_SUPERSEDE:([^|\]]+)\|([^|\]]+)\|([^\]]+)\]/g)||[];var spi;for(spi=0;spi<sups.length;spi++){var spp=sups[spi].match(/\[NPC_SUPERSEDE:([^|\]]+)\|([^|\]]+)\|([^\]]+)\]/);if(!spp)continue;var spName=resolveNpcName(spp[1].trim()),spOld=spp[2].trim(),spNew=spp[3].trim();if(!spOld||!spNew)continue;
  if(!memory.npcs[spName])memory.npcs[spName]={attitude:"unknown",knowledge:[],events:[],aliases:[]};
  var spNpc=memory.npcs[spName],spLow=spOld.toLowerCase(),spRet=[];if(authoredSupersede(spNpc,spOld)){fileNpcKnowledge(spName,spNew,R.turn,true);console.warn("[tags] authored dossier retained for "+spName+"; play fact filed alongside");R.muts.push(spName+": authored dossier retained; learned "+spNew);continue;}
  if(spNpc.knowledge){spNpc.knowledge=spNpc.knowledge.filter(function(k){if(String(k).toLowerCase().indexOf(spLow)>=0){spRet.push(k);return false;}return true;});}
  if(spRet.length){var spA=memArchive(),spj;for(spj=0;spj<spRet.length;spj++)spA.superseded.push({npc:spName,fact:spRet[spj],turn:R.turn,replacedBy:spNew});}
  else if(typeof console!=="undefined")console.warn("[tags] NPC_SUPERSEDE: no on-file fact on "+spName+" matched \""+spOld+"\" — recording the new fact anyway");
  fileNpcKnowledge(spName,spNew,R.turn,true);/* #269①: preferNew supersession mode — and this site's old cap shift went to the VOID (the one knowledge write outside #144A); the helper archives it */
  R.muts.push(spName+": superseded"+(spRet.length?" ("+spRet.length+")":"")+" — "+spNew);}}},
{t:"NPC_PRONOUN",apply:function(text,R){var nprons=text.match(/\[NPC_PRONOUN:([^|\]]+)\|([^\]]+)\]/g)||[];for(var pni=0;pni<nprons.length;pni++){var pnp=nprons[pni].match(/\[NPC_PRONOUN:([^|\]]+)\|([^\]]+)\]/);if(pnp){var pname=resolveNpcName(pnp[1]),ppron=pnp[2],_pnApart=(typeof npcApartLine==="function")?npcApartLine(pname):"",_pnN=wsNpcByName(pname);if(typeof memoryNpcIsPlayer==="function"&&memoryNpcIsPlayer(pname)){if(typeof console!=="undefined")console.warn("[tags] NPC_PRONOUN for the player '"+pnp[1].trim()+"' refused — player identity belongs to the character sheet (#538)");R.muts.push("⚠ Pronoun write refused (player): "+pnp[1].trim());continue;}if(_pnApart){R.muts.push("⚠ "+_pnApart);if(typeof console!=="undefined")console.warn("[identity] "+_pnApart+" (#503)");}/* #503: a pronoun tag never flips another person's record *//* #7: shared lookup */if(_pnN)_pnN.pronouns=ppron;else worldState.npcs.push({name:pname,status:"unknown",rel:"unknown",pronouns:ppron,met:R.turn,partyMember:false,portrait:null,aliases:[]});if(memory.npcs[pname])memory.npcs[pname].pronouns=ppron;else memory.npcs[pname]={attitude:"unknown",knowledge:[],events:[],aliases:[],pronouns:ppron};R.muts.push("Pronouns: "+pname+" ("+ppron+")");}}}},
/* #786: the two name tags (npc-names.js). Ordered after NPC so a same-response registration resolves. Neither ever
   registers a character: an unknown one is refused loudly. The description is refused when it carries the name. */
{t:"NPC_SEEN_AS",apply:function(text,R){var sa=text.match(/\[NPC_SEEN_AS:([^|\]]+)\|([^\]]+)\]/g)||[],i;for(i=0;i<sa.length;i++){var m=sa[i].match(/\[NPC_SEEN_AS:([^|\]]+)\|([^\]]+)\]/);if(!m)continue;var nm=resolveNpcName(m[1]),n=wsNpcByName(nm),d=(typeof nameSeenAsClean==="function")?nameSeenAsClean(m[2]):"";if(!n||n.partyMember||(typeof memoryNpcIsPlayer==="function"&&memoryNpcIsPlayer(nm))){if(typeof console!=="undefined")console.warn("[tags] NPC_SEEN_AS for '"+m[1].trim()+"' refused — no such non-party character on record; register with [NPC:] first (#786)");R.muts.push("⚠ Description refused (no such character): "+m[1].trim());continue;}if(!d||(typeof nameHit==="function"&&nameHit(d,n.name))){if(typeof console!=="undefined")console.warn("[tags] NPC_SEEN_AS for '"+nm+"' refused — the description is empty or carries the name (#786)");R.muts.push("⚠ Description refused (empty, or it carries the name): "+nm);continue;}n.seenAs=d;R.muts.push("Seen as: "+nm+" ("+d+")");}}},
{t:"NPC_NAMED",apply:function(text,R){var nn=text.match(/\[NPC_NAMED:([^|\]]+)\]/g)||[],i;for(i=0;i<nn.length;i++){var m=nn[i].match(/\[NPC_NAMED:([^|\]]+)\]/);if(!m)continue;var nm=resolveNpcName(m[1]),n=wsNpcByName(nm);if(!n){if(typeof console!=="undefined")console.warn("[tags] NPC_NAMED for '"+m[1].trim()+"' refused — no such character on record (#786)");R.muts.push("⚠ Name-given refused (no such character): "+m[1].trim());continue;}if(!n.nameGiven){n.nameGiven=R.turn||1;R.muts.push("Name given: "+nm);}}}},
{t:"NPC_LINK",apply:function(text,R){var npcLinks=text.match(/\[NPC_LINK:([^|\]]+)\|([^|\]]+)\|([^\]]+)\]/g)||[];var nli;for(nli=0;nli<npcLinks.length;nli++){var nlp=npcLinks[nli].match(/\[NPC_LINK:([^|\]]+)\|([^|\]]+)\|([^\]]+)\]/);if(!nlp)continue;var nlRel=nlp[3].trim(),link=npcLinkUpsert(nlp[1].trim(),nlp[2].trim(),nlRel,R);if(link)R.muts.push("Link: "+link.a+" ↔ "+link.b+" ("+nlRel+")");}}},
{t:"FACTION",apply:function(text,R){var facTags=text.match(/\[FACTION:([^|\]]+)\|([^\]]+)\]/g)||[];var fti;for(fti=0;fti<facTags.length;fti++){var ftp=facTags[fti].match(/\[FACTION:([^|\]]+)\|([^\]]+)\]/);if(!ftp)continue;factionUpsert(ftp[1].trim(),ftp[2].trim());R.muts.push("Faction: "+ftp[1].trim());}}},
{t:"NPC_FACTION",apply:function(text,R){var nfTags=text.match(/\[NPC_FACTION:([^|\]]+)\|([^|\]]+)\|([^\]]+)\]/g)||[];var nfti;for(nfti=0;nfti<nfTags.length;nfti++){var nfp=nfTags[nfti].match(/\[NPC_FACTION:([^|\]]+)\|([^|\]]+)\|([^\]]+)\]/);if(!nfp)continue;if(npcFactionSet(nfp[1].trim(),nfp[2].trim(),nfp[3].trim(),R))R.muts.push(nfp[1].trim()+": "+nfp[2].trim()+" ["+nfp[3].trim()+"]");}}},
{t:"FACTION_REL",apply:function(text,R){var frTags=text.match(/\[FACTION_REL:([^|\]]+)\|([^|\]]+)\|([^\]]+)\]/g)||[];var frti;for(frti=0;frti<frTags.length;frti++){var frp2=frTags[frti].match(/\[FACTION_REL:([^|\]]+)\|([^|\]]+)\|([^\]]+)\]/);if(!frp2)continue;factionLinkUpsert(frp2[1].trim(),frp2[2].trim(),frp2[3].trim());R.muts.push("FactionRel: "+frp2[1].trim()+" ↔ "+frp2[2].trim()+" ("+frp2[3].trim()+")");}}},
{t:"PARTY_MEMBER",apply:function(text,R){var pmTags=text.match(/\[PARTY_MEMBER:([^|\]]+)\|([^\]]+)\]/g)||[];var pmi;for(pmi=0;pmi<pmTags.length;pmi++){var pmp=pmTags[pmi].match(/\[PARTY_MEMBER:([^|\]]+)\|([^\]]+)\]/);if(!pmp)continue;var pmName=resolveNpcName(pmp[1].trim()),pmVal=pmp[2].trim().toLowerCase()==="true",pmN=wsNpcByName(pmName);/* #7: shared lookup (object ref replaces the old index) */
  if(pmVal&&!(pmN&&pmN.partyMember)&&partyCompanionCount()>=partyCompanionCap()){
    if(!pmN){worldState.npcs.push({name:pmName,status:"",statusTurn:0,rel:"ally",met:R.turn,partyMember:false,portrait:null,aliases:[]});}/* v1.439 (F4): empty mood seed, matching [NPC:] — "unknown" is not a mood and the heal clears it */
    else pmN.partyMember=false;
    if(!memory.npcs[pmName])memory.npcs[pmName]={attitude:"",knowledge:[],events:[],aliases:[],partyMember:false};
    if(typeof showToast==="function")showToast("Party full (max "+PARTY_MAX+") — "+pmName+" can't join until someone leaves.");
    R.muts.push("⚠ Party full: "+pmName+" not added");continue;
  }
  if(pmN){pmN.partyMember=pmVal;}else{pmN={name:pmName,status:"",statusTurn:0,rel:"unknown",met:R.turn,partyMember:pmVal,portrait:null,aliases:[]};worldState.npcs.push(pmN);}/* v1.439 (F4): empty mood seed */
  if(pmVal&&!pmN.charSheet)pmN.sheetPending=true;
  else if(!pmVal)delete pmN.sheetPending;
  if(memory.npcs[pmName])memory.npcs[pmName].partyMember=pmVal;else memory.npcs[pmName]={attitude:"",knowledge:[],events:[],aliases:[],partyMember:pmVal};if(pmVal&&!memory.npcs[pmName].firstEncounter)memory.npcs[pmName].firstEncounter=R.feGet();R.muts.push(pmVal?"Party: +"+pmName:"Party: -"+pmName);}}},
{t:"SKILL_SUCCESS",apply:function(text,R){var skSuccs=text.match(/\[SKILL_SUCCESS:([^\]]+)\]/g)||[];var sski;for(sski=0;sski<skSuccs.length;sski++){var sskp=skSuccs[sski].match(/\[SKILL_SUCCESS:([^\]]+)\]/);if(!sskp)continue;skillSuccessApply(worldState.character,sskp[1],R,null,"SKILL_SUCCESS");}}},
/* #357: the companion twin — companions earn their OWN ladder (the audits' clearest partial implementation:
   SKILL_SUCCESS wrote only the hero's map, so a party member the player hopped control to never gained a
   bonus). Same applier, name-routed via findCompanionChar like every other COMPANION_* mirror. */
{t:"COMPANION_SKILL_SUCCESS",apply:function(text,R){var cSk=text.match(/\[COMPANION_SKILL_SUCCESS:([^|\]]+)\|([^\]]+)\]/g)||[];var cSki;for(cSki=0;cSki<cSk.length;cSki++){var cSkm=cSk[cSki].match(/\[COMPANION_SKILL_SUCCESS:([^|\]]+)\|([^\]]+)\]/);if(!cSkm)continue;var cSkCs=findCompanionChar(cSkm[1]);if(!cSkCs){if(typeof console!=="undefined")console.warn("[tags] no party member matches '"+cSkm[1].trim()+"' — companion tag dropped (#136③)");continue;}skillSuccessApply(cSkCs,cSkm[2],R,cSkCs.name||cSkm[1].trim(),"COMPANION_SKILL_SUCCESS");}}},
// #46 Phase B (v1.267): 3rd arg = cause (provenance). The duration group narrows [^\]]+ →
// [^|\]]+ so the optional cause splits at the pipe — no known duration uses one, and a
// pipe-bearing duration now lands its tail in cause (visible on the sheet, not lost).
{t:"CONDITION",apply:function(text,R){var condTags=text.match(/\[CONDITION:([^|\]]+)\|([^|\]]+)(?:\|([^\]]+))?\]/g)||[];var condi;for(condi=0;condi<condTags.length;condi++){var condp=condTags[condi].match(/\[CONDITION:([^|\]]+)\|([^|\]]+)(?:\|([^\]]+))?\]/);if(!condp)continue;if(!worldState.character.conditions)worldState.character.conditions=[];var cnm=condp[1].trim(),cdur=condp[2].trim(),ccause=condp[3]?condp[3].trim():"",calready=false,condj;
  for(condj=0;condj<worldState.character.conditions.length;condj++){if(worldState.character.conditions[condj].name.toLowerCase()===cnm.toLowerCase()){
    worldState.character.conditions[condj].duration=cdur;
    // cause is PROVENANCE — the affliction's origin. First writer wins (same spirit as the
    // onset turn-stamp surviving duration updates); a re-emission never rewrites history.
    if(ccause&&!worldState.character.conditions[condj].cause)worldState.character.conditions[condj].cause=ccause;
    calready=true;break;}}
  /* #644 (review 2026-10-19): the GM names an effect the engine already filed under its spell ("Blurred|a minute|her Blur spell" after
     the engine's "Blur") — the GM's name and duration take over that entry instead of standing beside it; the full spell name in the
     GM's cause is the key (the doc asks for it), never a stem, so a wound's "blood loss" can never fold into Blood Armor */
  if(!calready&&ccause){var _was=conditionOwnSpellMerge(worldState.character.conditions,cnm,cdur,ccause);if(_was!==null){R.muts.push("Condition: "+cnm+" (was "+_was+" \u2014 your own spell)");calready=true;}}/* #649: the one merge, both sheets */
  if(!calready){var newCond={name:cnm,duration:cdur};if(ccause)newCond.cause=ccause;worldState.character.conditions.push(newCond);R.muts.push("Condition: "+cnm);}}}},
{t:"CONDITION_REMOVED",apply:function(text,R){var condRems=text.match(/\[CONDITION_REMOVED:([^\]]+)\]/g)||[];var cri2;for(cri2=0;cri2<condRems.length;cri2++){var crp2=condRems[cri2].match(/\[CONDITION_REMOVED:([^\]]+)\]/);if(!crp2)continue;if(!worldState.character.conditions)continue;var cbef=worldState.character.conditions.length,_crn=crp2[1].trim().toLowerCase();worldState.character.conditions=worldState.character.conditions.filter(function(x){return x.name.toLowerCase()!==_crn;});if(worldState.character.conditions.length<cbef)R.muts.push("Cured: "+crp2[1].trim());else if(typeof console!=="undefined")console.warn("[tags] CONDITION_REMOVED: '"+crp2[1].trim()+"' is not on the sheet — nothing cured (#136⑤)");}}},
{t:"RELATIONSHIP",apply:function(text,R){var tags=text.match(/\[RELATIONSHIP:([^|\]]+)\|([^\]]+)\]/g)||[],i;for(i=0;i<tags.length;i++){var m=tags[i].match(/\[RELATIONSHIP:([^|\]]+)\|([^\]]+)\]/);if(m)relationshipLegacyProposal(null,m[1].trim(),m[2].trim(),"legacy-write",R);}}},
{t:"RELATIONSHIP_REMOVED",apply:function(text,R){var tags=text.match(/\[RELATIONSHIP_REMOVED:([^\]]+)\]/g)||[],i;for(i=0;i<tags.length;i++){var m=tags[i].match(/\[RELATIONSHIP_REMOVED:([^\]]+)\]/);if(m)relationshipLegacyProposal(null,m[1].trim(),"","legacy-remove",R);}}},
{t:"RELATIONSHIP_BOND",apply:function(text,R){var tags=text.match(/\[RELATIONSHIP_BOND:([^|\]]+)\|([^\]]+)\]/g)||[],i;for(i=0;i<tags.length;i++){var m=tags[i].match(/\[RELATIONSHIP_BOND:([^|\]]+)\|([^\]]+)\]/);if(m)relationshipWrite(null,m[1].trim(),"bond",m[2].trim(),R);}}},
{t:"RELATIONSHIP_BOND_REMOVED",apply:function(text,R){var tags=text.match(/\[RELATIONSHIP_BOND_REMOVED:([^\]]+)\]/g)||[],i;for(i=0;i<tags.length;i++){var m=tags[i].match(/\[RELATIONSHIP_BOND_REMOVED:([^\]]+)\]/);if(m)relationshipWrite(null,m[1].trim(),"bond","",R);}}},
{t:"RELATIONSHIP_DYNAMIC",apply:function(text,R){var tags=text.match(/\[RELATIONSHIP_DYNAMIC:([^|\]]+)\|([^\]]+)\]/g)||[],i;for(i=0;i<tags.length;i++){var m=tags[i].match(/\[RELATIONSHIP_DYNAMIC:([^|\]]+)\|([^\]]+)\]/);if(m)relationshipWrite(null,m[1].trim(),"dynamic",m[2].trim(),R);}}},
{t:"RELATIONSHIP_DYNAMIC_REMOVED",apply:function(text,R){var tags=text.match(/\[RELATIONSHIP_DYNAMIC_REMOVED:([^\]]+)\]/g)||[],i;for(i=0;i<tags.length;i++){var m=tags[i].match(/\[RELATIONSHIP_DYNAMIC_REMOVED:([^\]]+)\]/);if(m)relationshipWrite(null,m[1].trim(),"dynamic","",R);}}},
{t:"RELATIONSHIP_PAIR_REMOVED",apply:function(text,R){var tags=text.match(/\[RELATIONSHIP_PAIR_REMOVED:([^\]]+)\]/g)||[],i;for(i=0;i<tags.length;i++){var m=tags[i].match(/\[RELATIONSHIP_PAIR_REMOVED:([^\]]+)\]/);if(m)relationshipWrite(null,m[1].trim(),"pair","",R);}}},
{t:"SAVE_MOD",apply:function(text,R){__tagNearMiss(text,R,"SAVE_MOD","^\\[SAVE_MOD:[^|\\]]+\\|[^|\\]]+\\|\\s*[+-]?\\d+\\s*\\]$","[SAVE_MOD:source|threat|+N/-N] — the modifier is a plain integer");/* audit A6 */var saveTags=text.match(/\[SAVE_MOD:([^|\]]+)\|([^|\]]+)\|([^\]]+)\]/g)||[];var smi2;for(smi2=0;smi2<saveTags.length;smi2++){var smp2=saveTags[smi2].match(/\[SAVE_MOD:([^|\]]+)\|([^|\]]+)\|([^\]]+)\]/);if(!smp2)continue;if(!worldState.character.saveModifiers)worldState.character.saveModifiers=[];var ssrc=smp2[1].trim(),stype=smp2[2].trim(),sval=parseInt(smp2[3]);if(isNaN(sval))continue;var sfound=false,smj;for(smj=0;smj<worldState.character.saveModifiers.length;smj++){if(worldState.character.saveModifiers[smj].source===ssrc){worldState.character.saveModifiers[smj].type=stype;worldState.character.saveModifiers[smj].amount=sval;sfound=true;break;}}if(!sfound)worldState.character.saveModifiers.push({source:ssrc,type:stype,amount:sval});var svalStr=sval>=0?"+"+sval:""+sval;R.muts.push("Save "+svalStr+" vs "+stype+" ["+ssrc+"]");}}},
{t:"SAVE_MOD_REMOVED",apply:function(text,R){var saveRemTags=text.match(/\[SAVE_MOD_REMOVED:([^\]]+)\]/g)||[];var smri2;for(smri2=0;smri2<saveRemTags.length;smri2++){var smrp2=saveRemTags[smri2].match(/\[SAVE_MOD_REMOVED:([^\]]+)\]/);if(!smrp2)continue;if(!worldState.character.saveModifiers)continue;var _srn=smrp2[1].trim().toLowerCase(),_srB=worldState.character.saveModifiers.length;worldState.character.saveModifiers=worldState.character.saveModifiers.filter(function(x){return x.source.toLowerCase()!==_srn;});if(worldState.character.saveModifiers.length===_srB&&typeof console!=="undefined")console.warn("[tags] SAVE_MOD_REMOVED: no modifier from '"+smrp2[1].trim()+"' on file (#136③)");}}},
{t:"LANGUAGE",apply:function(text,R){var langTags=text.match(/\[LANGUAGE:([^|\]]+)\|([^\]]+)\]/g)||[];var lni2;for(lni2=0;lni2<langTags.length;lni2++){var lnp2=langTags[lni2].match(/\[LANGUAGE:([^|\]]+)\|([^\]]+)\]/);if(!lnp2)continue;if(!worldState.character.languages)worldState.character.languages=[];var lname=lnp2[1].trim(),lbroken=lnp2[2].trim().toLowerCase()==="broken",lfound=false,lj2;for(lj2=0;lj2<worldState.character.languages.length;lj2++){if(worldState.character.languages[lj2].name.toLowerCase()===lname.toLowerCase()){worldState.character.languages[lj2].broken=lbroken;lfound=true;break;}}if(!lfound){worldState.character.languages.push({name:lname,broken:lbroken});R.muts.push((lbroken?"Broken ":"")+"Language: "+lname);}}}},
{t:"STORY_BEAT",apply:function(text,R){var beatTags=text.match(/\[STORY_BEAT:([^\]]+)\]/g)||[];var bti2;for(bti2=0;bti2<beatTags.length;bti2++){var btp2=beatTags[bti2].match(/\[STORY_BEAT:([^\]]+)\]/);if(!btp2)continue;if(!worldState.character.storyBeats)worldState.character.storyBeats=[];worldState.character.storyBeats.push(campStampOn({text:btp2[1],turn:R.turn}));/* #130: campaign stamp (the fileCoreMemory pattern) — beats ride imports, and a foreign beat's turn number is meaningless here; #481 C8: name AND id */fileDecision(R.turn,"[Story Beat] "+btp2[1]);}}},
// #40 GM tag (deferred at v1.243, built v1.307): the enrichment layer on top of the engine
// triggers — moments the engine CANNOT detect (revelations, weddings, vows; the #57/UA40 class).
// ONE write path: routes through game.js fileCoreMemory (witnessed-by-all fan-out, per-sheet
// cap+archive, toast) — nothing re-implemented here. The (turn,kind,who) dedupe inside
// fileCoreMemory doubles as spam control: one GM moment per subject per turn. Text is clamped
// to one-sentence length LOUDLY (entries cost prompt tokens every turn, forever).
{t:"CORE_MEMORY",apply:function(text,R){var cmTags=text.match(/\[CORE_MEMORY:([^|\]]+)\|([^\]]+)\]/g)||[];var cmi;for(cmi=0;cmi<cmTags.length;cmi++){var cmp=cmTags[cmi].match(/\[CORE_MEMORY:([^|\]]+)\|([^\]]+)\]/);if(!cmp)continue;
  if(typeof fileCoreMemory!=="function")continue;/* satellite/partial-load contexts */
  var cmWho=resolveNpcName(cmp[1].trim()),cmTxt=cmp[2].trim();if(!cmTxt)continue;
  if(cmTxt.length>200){var cmCut=cmTxt.lastIndexOf(" ",199);if(cmCut<80)cmCut=199;var cmFull=cmTxt;cmTxt=cmTxt.slice(0,cmCut).replace(/[,;:\s]+$/,"")+"…";if(typeof console!=="undefined")console.warn("[core-memory] GM moment clamped to one-sentence length: \""+cmFull.slice(0,60)+"…\"");}
  if(fileCoreMemory("gm",cmWho,cmTxt))R.muts.push("★ Defining moment ("+cmWho+")");
  else if(typeof console!=="undefined")console.warn("[core-memory] GM moment for "+cmWho+" not filed (duplicate this turn, or no character loaded)");}}},
{t:"ARC_COMPLETE",apply:function(text,R){var arcTags=text.match(/\[ARC_COMPLETE:([^\]]+)\]/g)||[];
  if(arcTags.length&&worldState.skeleton){
    var _sk=worldState.skeleton,_si,_sj,_ti;
    /* #233: snapshot the arcs ACTIVE before ANY close in this response. A title outside this set is
       either a #136① miss (never active) or a CHAIN-close — naming the arc an earlier tag in this
       same response just activated — and both refuse loudly. Distinct titles that WERE live all
       close (the old first-match parse silently swallowed a parallel act's second sweep). */
    var _pre={};
    for(_si=0;_si<_sk.acts.length;_si++){if(_sk.acts[_si].status!=="active")continue;var _pa=_sk.acts[_si].arcs||[];for(_sj=0;_sj<_pa.length;_sj++){if(_pa[_sj].status==="active"&&_pa[_sj].title)_pre[skeletonTitleKey(_pa[_sj].title)]=1;}}/* #481 C4 */
    var _seen=keyedDict();
    for(_ti=0;_ti<arcTags.length;_ti++){
    var _atm=arcTags[_ti].match(/\[ARC_COMPLETE:([^\]]+)\]/);if(!_atm)continue;
    var _ad=_atm[1].trim(),_adk=skeletonTitleKey(_ad),_any=false;/* #481 C4: the display numbering is not the title */
    if(_seen[_adk])continue;/* #233: a duplicated title closes once — no double sweep, no double advance */
    _seen[_adk]=1;
    if(!_pre[_adk]){
      var _nowLive=false;
      for(_si=0;_si<_sk.acts.length;_si++){if(_sk.acts[_si].status!=="active")continue;var _ca=_sk.acts[_si].arcs||[];for(_sj=0;_sj<_ca.length;_sj++){if(_ca[_sj].status==="active"&&_ca[_sj].title&&skeletonTitleKey(_ca[_sj].title)===_adk)_nowLive=true;}}
      if(typeof console!=="undefined")console.warn(_nowLive
        ?"[tags] ARC_COMPLETE: \""+_ad+"\" was activated by an earlier tag in this SAME response — chain-close refused (#233); close it in a later response if its story is truly done"
        :"[tags] ARC_COMPLETE: \""+_ad+"\" matches no ACTIVE arc — ignored, nothing closed (#136①)");
      if(!_nowLive)skelTitleMiss(R,"arc",_ad);/* #481 C4: a real mismatch is said, and asked once */
      continue;}
    for(_si=0;_si<_sk.acts.length;_si++){
      if(_sk.acts[_si].status!=="active")continue;
      var _act=_sk.acts[_si],_matched=false;
      for(_sj=0;_sj<_act.arcs.length;_sj++){
        if(_act.arcs[_sj].status!=="active")continue;
        if(skeletonTitleKey(_act.arcs[_sj].title)!==_adk)continue;/* #481 C4 *//* #136① RULING (oversight, not design): the title is validated for SEQUENTIAL acts too — the old parallel-only guard let a hallucinated/misspelled title close the running arc silently (Sol's probe closed "True Arc" via "Totally Wrong"), while the strict sibling ARC_CONTINUE proves the intended discipline. The #127 escalation machinery re-demands the fork if the arc is genuinely finished under another name. */
        _act.arcs[_sj].status="completed";_act.arcs[_sj].completedTurn=worldState.turn;/* #671: the journal's by-act receipt reads it — the act's #148 stamp, for arcs */_matched=true;
        R.muts.push("Arc complete: "+_act.arcs[_sj].title);
        /* #231 THE ARC WALL (owner ruling 2026-08-24, hard wall — no promotion path). Field
           evidence: the closed-eye thread reached 18 quests (1.8x the entire 10-arc spine) and
           spanned 63% of the campaign because it outlived its parent arc by ~1000 turns across
           ~8 arc boundaries, unnoticed. An emergent thread now dies with the arc that bore it:
           live progeny archive as "abandoned" — the #229 status, so the reopen guard blocks a
           force-reactivation while a fresh [QUEST:|offered] may still bring it back if the story
           genuinely re-raises it. Only STAMPED EMERGENT quests are ever touched. */
        var _wallArc=_act.arcs[_sj].title,_wk,_walled=[];
        for(_wk=worldState.questLog.length-1;_wk>=0;_wk--){
          var _wq=worldState.questLog[_wk];
          if(!_wq.bornArc||String(_wq.bornArc).toLowerCase()!==String(_wallArc).toLowerCase())continue;
          if(_wq.status!=="active"&&_wq.status!=="offered")continue;
          if(!memory.quests)memory.quests=keyedDict();
          /* #235: by:"wall" — the wall is the author, not the player. wasOffered marks the third
             semantic that used to hide under the same label: a hook the player never accepted,
             which lapsed rather than being dropped. Read by questArchiveWording (helpers.js). */
          memory.quests[_wq.title]={title:_wq.title,desc:_wq.desc||"",objectives:_wq.objectives||[],status:"abandoned",turn:R.turn,by:"wall",wasOffered:_wq.status==="offered"};questKeepFiledAs(_wq);
          worldState.questLog.splice(_wk,1);
          _walled.push(_wq.title);
        }
        if(_walled.length){
          _walled.reverse();
          if(!worldState.recentWallSweep)worldState.recentWallSweep=[];/* #234: arm the post-sweep channel — the crisis line otherwise demands re-registration of the very threads the wall just closed, and the blocked |active re-creation is silent to the GM */
          worldState.recentWallSweep.push({arc:_wallArc,titles:_walled.slice(0,8),turn:R.turn});
          R.muts.push("Arc wall: "+_walled.length+" side thread"+(_walled.length>1?"s":"")+" closed with the arc — "+_walled.join(", "));
          if(typeof showToast==="function")showToast("⧉ "+_walled.length+" side thread"+(_walled.length>1?"s":"")+" closed with the arc");
          if(typeof addMsg==="function")addMsg("system","Closed with the arc: "+_walled.join(", ")+" — side threads do not outlive the arc that began them.");
          if(typeof console!=="undefined")console.warn("[quest] #231 arc wall — \""+_wallArc+"\" closed, sweeping its emergent progeny: "+_walled.join(", "));
        }
        if(!_act.parallel){for(var _nk=_sj+1;_nk<_act.arcs.length;_nk++){if(_act.arcs[_nk].status!=="pending")continue;/* #233: only a PENDING arc activates — the old unconditional _sj+1 write RESURRECTED an already-completed arc, which now also wedges the act door */_act.arcs[_nk].status="active";_act.arcs[_nk].startTurn=worldState.turn;/* #23 per-arc pacing clock starts now */R.muts.push("New arc: "+_act.arcs[_nk].title);break;}}
        break;
      }
      if(_matched){_any=true;break;}
    }
    if(!_any&&typeof console!=="undefined")console.warn("[tags] ARC_COMPLETE: \""+_ad+"\" matches no ACTIVE arc — ignored, nothing closed (#136①)");
    }
  }}},
{t:"ARC_CONTINUE",apply:function(text,R){var arcCont=text.match(/\[ARC_CONTINUE:([^\]|]+)(?:\|([^\]]*))?\]/);
  // #127: the GM's explicit "this arc is legitimately still open" answer to an ARC DRIFT CHECK.
  // Resets that arc's drift clock AND count (the escalation starts over), records the stated
  // reason on the arc (informational — the GM's own justification, re-readable later). ACTIVE
  // arcs only: confirming a pending/completed arc "open" is a no-op with a loud warn.
  if(arcCont&&worldState.skeleton){
    var _ct=arcCont[1].trim(),_cr=(arcCont[2]||"").trim(),_ci,_cj,_ck,_cfound=false;
    for(_ci=0;_ci<worldState.skeleton.acts.length&&!_cfound;_ci++){
      var _carcs=worldState.skeleton.acts[_ci].arcs||[];
      for(_cj=0;_cj<_carcs.length;_cj++){
        if(_carcs[_cj].status!=="active"||skeletonTitleKey(_carcs[_cj].title)!==skeletonTitleKey(_ct))continue;/* #481 C4 */
        _cfound=true;
        if(_cr)_carcs[_cj].continueReason=_cr;
        if(worldState.arcDriftNudged){for(_ck in worldState.arcDriftNudged){if(_ck.toLowerCase().indexOf(_carcs[_cj].title.toLowerCase()+"|")===0)worldState.arcDriftNudged[_ck]={t:worldState.turn,n:0};}}
        R.muts.push("Arc continues: "+_carcs[_cj].title);
        break;
      }
    }
    if(!_cfound){console.warn("[tags] ARC_CONTINUE: no ACTIVE arc titled '"+_ct+"' — no-op (typo, or the arc already completed?)");skelTitleMiss(R,"arc",_ct,"continue");}
  }}},
{t:"ACT_COMPLETE",apply:function(text,R){var actDone=text.match(/\[ACT_COMPLETE:([^\]]+)\]/);
  if(actDone&&worldState.skeleton){
    var _sk2=worldState.skeleton,_si2,_at=actDone[1].trim();
    for(_si2=0;_si2<_sk2.acts.length;_si2++){
      if(_sk2.acts[_si2].status!=="active")continue;
      var _cAct=_sk2.acts[_si2];
      /* #233 ① the operand is VALIDATED (#136① parity): this handler used to ignore its title
         entirely, so a hallucinated act name closed the running act silently (Sol's joint-review
         probe: "[ACT_COMPLETE:Totally Wrong]"). A titled act demands a case-insensitive match; a
         title-less act (malformed skeleton) closes with a warn rather than wedging progression. */
      if(_cAct.title&&skeletonTitleKey(_cAct.title)!==skeletonTitleKey(_at)){/* #481 C4 */
        if(typeof console!=="undefined")console.warn("[tags] ACT_COMPLETE: \""+_at+"\" does not match the ACTIVE act \""+_cAct.title+"\" — ignored, nothing closed (#233)");
        skelTitleMiss(R,"act",_at);
        break;}
      if(!_cAct.title&&typeof console!=="undefined")console.warn("[tags] ACT_COMPLETE: the active act has no title — closing on \""+_at+"\" unverified (#233 fail-open)");
      /* #233 ② no completed act may ever contain a live arc — the open door that orphaned #231
         progeny (ARC_COMPLETE searches ACTIVE acts only, so a stranded arc could never sweep and
         its stamped side threads became permanently immune — the exact sprawl the wall kills).
         The close REFUSES until every arc resolves; [ARC_COMPLETE:] runs BEFORE this handler in
         table order, so the valid same-response arc-then-act close (battery D) still lands. */
      var _live=[],_lj,_larcs=_cAct.arcs||[];
      for(_lj=0;_lj<_larcs.length;_lj++){if(_larcs[_lj].status==="active")_live.push(_larcs[_lj].title);}
      if(_live.length){
        R.muts.push("⚠ Act close refused: \""+(_cAct.title||_at)+"\" still has "+(_live.length>1?"live arcs":"a live arc")+" — "+_live.join(", ")+". Close each with [ARC_COMPLETE:title] first; if an arc is legitimately still running, the act has not reached its turning point yet ([ARC_CONTINUE:title]).");
        if(typeof showToast==="function")showToast("⚠ Act close refused — live arc: "+_live.join(", "));
        if(typeof console!=="undefined")console.warn("[tags] ACT_COMPLETE refused over live arc(s): "+_live.join(", ")+" (#233)");
        break;}
      _cAct.status="completed";
      _cAct.completedTurn=worldState.turn;/* #148 Phase 2: era boundaries prefer act completions — additive stamp, nothing else reads it before eraNextSources */
      R.muts.push("Act complete: "+_cAct.title);
      awardMilestoneXp("act",_cAct.title,R);/* #302 */
      worldState.checkpointDue="act: "+(_cAct.title||"");/* #300: an act close is a camp */
      if(_si2+1<_sk2.acts.length){
        _sk2.acts[_si2+1].status="active";
        worldState.actStartTurn=worldState.turn;
        var _fa=_sk2.acts[_si2+1].arcs,_isP=!!_sk2.acts[_si2+1].parallel;
        if(_fa&&_fa.length){for(var _fj=0;_fj<_fa.length;_fj++){if(_isP||_fj===0){_fa[_fj].status="active";_fa[_fj].startTurn=worldState.turn;/* #23 per-arc pacing clock starts now */}}}
        R.muts.push("New act: "+_sk2.acts[_si2+1].title);
      }else{R.muts.push("Campaign complete!");worldState.spineComplete={turn:worldState.turn,act:_cAct.title||""};/* #325: the authored tale is told — the ENDING is offered on the fourth button, never forced */if(typeof showToast==="function")showToast("\u2605 The tale is told \u2014 the ending is yours to call, whenever you like",8000);}
      break;
    }
  }}},
/* TODO #1 P5 (D11, F1–F4 ratified 2026-07-18): hard splits. A party member (companion OR
   non-hero PC) gains their own thread via charSheet.splitLoc; |rejoin folds them back. The
   HERO can never split (the hero IS the primary thread — bare [LOCATION:] is their move).
   Map bookkeeping is ADDITIVE only: destination node filed, edge from their previous
   effective location, lastSeenAt stamped — lastArrivalFrom and primary visits are camera
   instruments and stay untouched (F2). Dead/unknown/non-party names are loud no-ops. */
{t:"PARTY_SPLIT",apply:function(text,R){var psTags=text.match(/\[PARTY_SPLIT:([^|\]]+)\|([^|\]]+)(?:\|([^\]]+))?\]/g)||[];var psi,psOff=tagOffsets(text,/\[PARTY_SPLIT:([^|\]]+)\|([^|\]]+)(?:\|([^\]]+))?\]/);for(psi=0;psi<psTags.length;psi++){var psm=psTags[psi].match(/\[PARTY_SPLIT:([^|\]]+)\|([^|\]]+)(?:\|([^\]]+))?\]/);if(!psm)continue;
  var psName=resolveNpcName(psm[1].trim()),psArg=locResolve(normalizeEndpointPair(psm[2].trim())),psSub=psm[3]?psm[3].trim():null;/* #156: split destinations get the same route-name canonicalization as [LOCATION:]; #156B: and identity resolution */
  /* #693: in a mapped campaign a room is filed under its building, so the split's room is stored as the ONE resolver names it from where the tag stands ("The Old Ram — Kitchen") — the #133b co-location fold compares effective nodes. Every other campaign stores the raw name, as before. */
  if(psSub&&typeof resolvePlaceName==="function"&&typeof placeResolvedByMap==="function"){var psAt=rPlaceAt(R,psOff[psi]),psRp=resolvePlaceName(psSub,psArg,(psAt&&psAt.world&&locSame(psAt.world,psArg))?{sub:psAt.sub}:undefined);if(placeResolvedByMap(psRp))psSub=placeKeyLeaf(psRp.key);}
  /* #189ⓒ (t2095-2097, the camera-omission split): the GM writes interiors PARENTHETICALLY into
     the location field — "Magnimar (Wyla Ashvane's shop)" — which reads as a distinct name-born
     key, so buildSplitAudit's same-world waiver never saw the target IS the party's own city and
     the misuse aged out unaudited. Normalize at the write boundary when the OUTER name resolves
     to a KNOWN WORLD node and no explicit sublocation was given — an identity split, not a timer
     (the 2026-08-09 lesson). Unknown outers stay untouched: never guess. */
  if(!psSub){var psPar=psArg.match(/^(.+?)\s*\(([^()]+)\)\s*$/);if(psPar){var psOuter=locResolve(normalizeEndpointPair(psPar[1].trim()));var psONode=(typeof memory!=="undefined"&&memory.map&&memory.map.nodes)?memory.map.nodes[psOuter]:null;if(psONode&&!psONode.parent){if(typeof console!=="undefined")console.info("[multiplayer] split target '"+psm[2].trim()+"' normalized to "+psOuter+" | "+psPar[2].trim()+" (#189c)");psArg=psOuter;psSub=psPar[2].trim();}}}
  if(worldState.character&&psName===worldState.character.name){if(typeof console!=="undefined")console.warn("[multiplayer] [PARTY_SPLIT:"+psName+"] ignored — the hero IS the primary thread (bare [LOCATION:] moves them)");continue;}
  var psN=wsNpcByName(psName);
  if(!psN||!psN.partyMember||!psN.charSheet){if(typeof console!=="undefined")console.warn("[multiplayer] [PARTY_SPLIT:"+psName+"] ignored — not a party member with a character sheet");continue;}
  if(npcIsDead(psN)){if(typeof console!=="undefined")console.warn("[multiplayer] [PARTY_SPLIT:"+psName+"] ignored — they are dead");continue;}/* B3: flag, not status regex */
  if(/^rejoin$/i.test(psArg)){
    if(psN.charSheet.splitLoc){delete psN.charSheet.splitLoc;if(memory.npcs[psName]){memory.npcs[psName].lastSeenAt=currentNodeKey();memory.npcs[psName].lastSeenTurn=R.turn;memory.npcs[psName].lastSeenSrc="arrive";/* #175bR: every lastSeenAt write is turn-stamped; #194: and sourced */}if(typeof guestbookStamp==="function")guestbookStamp(currentNodeKey(),psName,R.turn,"arrive");/* #173: rejoining IS arriving where the party stands (#194: sourced) */R.muts.push(psName+" rejoins the party");if(typeof showToast==="function")showToast("⇠ "+psName+" rejoins the party");/* #189: transitions are LOUD — the muts line alone was invisible at the moment it mattered */}
    else if(typeof console!=="undefined")console.warn("[multiplayer] [PARTY_SPLIT:"+psName+"|rejoin] ignored — they are not split");
    continue;}
  var psPrev=pcEffectiveLoc(psN.charSheet).location;
  var psWas=psN.charSheet.splitLoc;/* #189b transition gate: the GM legally RE-AFFIRMS a split every turn (refreshing the audit clock) — only the not-split→split edge or a changed away-location is toast-worthy news (t1835-1837 field: a toast per re-affirm) */
  /* #271② (f34): sameness is NORMALIZED, never raw-string — the w2HandleKey discipline (#201) at
     this boundary. locResolve is exact-string/case-sensitive, so "rusty dragon" vs "The Rusty
     Dragon" (or "the docks" vs "The Docks" on the LOCATION operand) used to defeat the #228
     no-op and re-take the full write path: split record re-minted (audit due again next turn),
     phantom #194 witnessed-grade arrival evidence, phantom guestbook stamps — on EVERY wording
     flip. The stored display stays as-emitted at the first real write. */
  var psNameKey=function(v){return String(v==null?"":v).toLowerCase().replace(/[-_\s]+/g," ").trim().replace(/^(?:the|a|an)\s+/,"");};
  var psToastWorthy=!psWas||psNameKey(psWas.location)!==psNameKey(psArg)||psNameKey(psWas.sublocation)!==psNameKey(psSub);
  /* #228 (t2320-t2324, the live re-affirm loop; owner ruling 2026-08-24 ⓒ): an identical
     re-affirm of an ALREADY-STAMPED split is a NO-OP. buildSplitAudit's same-world waiver makes
     a split inside the party's OWN world node due every turn; its note asks the GM to re-affirm;
     the re-mint below destroyed .audited, so the audit fired again next turn — a closed loop with
     the engine on BOTH ends. Each pass also stamped a phantom guestbook "arrival" at a place
     nobody moved to (filling GB_TURN_CAP with re-affirm noise and folding real visits into the
     agg) and re-witnessed #194 presence evidence for characters standing still.
     Only the re-STAMPS are suppressed — _freshSplits is still granted, because a same-node split
     is LEGITIMATE (owner ruling ⓑ: "you three stay here, I'll scout ahead" must not be dissolved
     by the #133b fold on the very next response). An UNSTAMPED legacy record deliberately falls
     through and gets stamped: refusing it would leave the #133 legacy shape auditing forever
     with no way to become fresh. A changed location OR sublocation is a real move and also falls
     through — the audit note explicitly asks the GM to ADD a sublocation it previously omitted. */
  if(psWas&&psWas.turn!=null&&!psToastWorthy){
    if(!R._freshSplits)R._freshSplits=keyedDict();
    R._freshSplits[psName]=1;/* ruling B: the stay-behind keeps its #133b grace */
    if(typeof console!=="undefined")console.info("[multiplayer] [PARTY_SPLIT:"+psName+"] re-affirmed unchanged at "+psArg+(psSub?" ("+psSub+")":"")+" — no-op (#228): split turn "+psWas.turn+" and the audit cooldown stand");
    continue;
  }
  /* #133: stamp the split's turn at write — buildSplitAudit ages from it. #228 (f32 comment
     repair 2026-08-29): only a CHANGED or legacy-unstamped split reaches this line — the
     identical re-affirm no-ops above, preserving turn + .audited ("the reset IS the write" was
     the superseded pre-#228 contract). Legacy splits without .turn read as infinitely old, so
     stale pre-#133 splits audit immediately and their first re-affirm heals the stamp here. */
  psN.charSheet.splitLoc={location:psArg,sublocation:psSub,turn:R.turn};
  /* #135: mark the split as written THIS response — the #133b co-location sweep grants it one
     response of grace. The natural stay-behind order is "Daeris stays at the inn" now, the
     party departs NEXT response; an age-blind sweep deleted that record in this very pass
     (died at birth). Per-RESPONSE scratch, not a turn stamp — turn does not advance between
     applyMuts calls, so a turn gate would also spare genuinely stale same-turn records. */
  if(!R._freshSplits)R._freshSplits=keyedDict();
  R._freshSplits[psName]=1;
  if(!memory.map)memory.map={nodes:keyedDict(),edges:[],lastArrivalFrom:null};
  if(!memory.map.nodes[psArg])memory.map.nodes[psArg]=newMapNode(R.turn,null);/* audit C3: the one factory */
  if(psPrev&&psPrev!==psArg)mapEdgeAdd(psPrev,psArg,R.turn);/* #777 review: the one edge writer (memory.js) — this copy compared raw strings */
  if(memory.map.nodes[psArg].npcs.indexOf(psName)<0)memory.map.nodes[psArg].npcs.push(psName);
  if(memory.npcs[psName]){memory.npcs[psName].lastSeenAt=(psSub?psArg+"|"+psSub:psArg);memory.npcs[psName].lastSeenTurn=R.turn;memory.npcs[psName].lastSeenSrc="arrive";/* #175bR; #194 sourced */}
  /* #173: the split member's own arrival is recorded evidence — this handler is the ONE writer
     with settled knowledge of where they went (brief A). World node always (just ensured above);
     the child only if it already exists — a split does not mint child nodes. */
  if(typeof guestbookStamp==="function"){
    guestbookStamp(psArg,psName,R.turn,"arrive");
    if(psSub){var _gbSk=psArg+"|"+psSub;if(memory.map.nodes[typeof locResolve==="function"?locResolve(_gbSk):_gbSk])guestbookStamp(_gbSk,psName,R.turn,"arrive");}
  }
  R.muts.push(psName+" splits off to "+psArg+(psSub?" ("+psSub+")":""));
  if(psToastWorthy&&typeof showToast==="function")showToast("⇢ "+psName+" splits from the party — "+psArg+(psSub?" · "+psSub:""));/* #189 — transition-gated */
}}},
{t:"COMPANION_HP",apply:function(text,R){var cHpTags=text.match(/\[COMPANION_HP:([^|\]]+)\|\s*([+-]?\d+)[^\]]*\]/g)||[];var cHpi;for(cHpi=0;cHpi<cHpTags.length;cHpi++){var cHpm=cHpTags[cHpi].match(/\[COMPANION_HP:([^|\]]+)\|\s*([+-]?\d+)[^\]]*\]/);if(!cHpm)continue;if(parseInt(cHpm[2],10)<0&&__villageHarmRefused(R,"COMPANION_HP",cHpTags[cHpi]))continue;/* Pax */var cHpCs=findCompanionChar(cHpm[1]);if(!cHpCs){if(typeof console!=="undefined")console.warn("[tags] no party member matches '"+cHpm[1].trim()+"' — companion tag dropped (#136③)");continue;}var cHpdv=parseInt(cHpm[2]);cHpCs.hp=Math.min(cHpCs.maxHp||cHpCs.hp,Math.max(0,cHpCs.hp+cHpdv));R.muts.push(cHpm[1].trim()+(cHpdv>0?" healed ":" took ")+Math.abs(cHpdv)+" HP");}}},
{t:"COMPANION_ITEM_GAINED",apply:function(text,R){var cIgTags=text.match(/\[COMPANION_ITEM_GAINED:([^|\]]+)\|([^\]]+)\]/g)||[],cIgCounts=keyedDict(),cIgi,cIgOff=tagOffsets(text,/\[COMPANION_ITEM_GAINED:([^|\]]+)\|([^\]]+)\]/);
  /* audit A5: the companion twins rode straight through a refused village trade — the gate is one gate for ALL items */
  if(R.villageTradeRefused&&cIgTags.length){R.muts.push("⚠ Trade refused — nothing gained by companions ("+cIgTags.length+" companion item tag"+(cIgTags.length>1?"s":"")+" rode with the refused coin)");if(typeof console!=="undefined")console.warn("[tags] COMPANION_ITEM_GAINED refused with the village trade: "+cIgTags.join(" "));return;}for(cIgi=0;cIgi<cIgTags.length;cIgi++){var c0=cIgTags[cIgi].match(/\[COMPANION_ITEM_GAINED:([^|\]]+)\|([^\]]+)\]/);if(c0){var cq0=_qtyParse(c0[2]),ck0=c0[1].trim()+"|"+itemBaseName(cq0.base);cIgCounts[ck0]=(cIgCounts[ck0]||0)+cq0.n;/* #481 D3: n per base */}}for(cIgi=0;cIgi<cIgTags.length;cIgi++){var cIgm=cIgTags[cIgi].match(/\[COMPANION_ITEM_GAINED:([^|\]]+)\|([^\]]+)\]/);if(!cIgm)continue;var cOwner=cIgm[1].trim(),cIgCs=findCompanionChar(cOwner),_cgBlk=rBlockAt(R,text,cIgOff[cIgi]);/* #518: the pair notes are this tag's block's */
    /* #481 A2 (b): the give pair — a gift whose [ITEM_LOST:] half matched nothing gives nothing; a gift to someone who is not a party member puts the unit back in the hero's pack (the vanishing bottle) */
    if(itemPairMissed(R,cIgm[2],_cgBlk)){R.muts.push("⚠ Nothing given — '"+cIgm[2].trim()+"' is not on the hero's sheet (its [ITEM_LOST:] matched nothing)");continue;}
    /* #518 (Astra's acceptance 2026-10-10): a COUNTED gift to a missing recipient put back ONE unit — [ITEM_LOST:Torch x3]
       [COMPANION_ITEM_GAINED:Absent|Torch x3] left the hero one torch of three. Every unit the gift names that its block's loss
       took goes back, each with its fragment (I5), and the receipt says how many. */
    if(!cIgCs){if(typeof console!=="undefined")console.warn("[tags] no party member matches '"+cOwner+"' — companion tag dropped (#136③)");var _gpi,_gpx,_gpb=null,_gpu=0,_gpW=null;for(_gpi=0;;_gpi++){/* #518 (owner ruling 2026-10-11): a gift to NOBODY voids its block's loss — every unit still standing goes back, whatever count the gift names */_gpx=itemPairTake(R,"ilHits",cIgm[2],_cgBlk);if(!_gpx)break;_gpb=_gpx;wantedLossVoid(R,_cgBlk,_gpx);/* #591 (acceptance 2026-10-12, probe 30): a gift to nobody voids the loss — no sale */if(addInventoryItem(worldState.character.inventory,_gpx,itemPairTake(R,"ilFrags",cIgm[2],_cgBlk)))_gpu++;else _gpW=addInventoryItem.lastRefusal||"the pack refused it";}if(_gpu)R.muts.push("⚠ '"+_gpb+"'"+(_gpu>1?" x"+_gpu:"")+" stays in the pack — no party member '"+cOwner+"' to give it to");if(_gpW){R.muts.push("⚠ '"+_gpb+"' could not go back in the pack — "+_gpW);if(typeof console!=="undefined")console.warn("[tags] COMPANION_ITEM_GAINED to a missing recipient: '"+_gpb+"' could not go back in the pack — "+_gpW+" (#518)");}continue;}if(!cIgCs.inventory)cIgCs.inventory=[];var cIq=_qtyParse(cIgm[2]),cIqi;/* #481 D3: the companion twin reads the count */
    /* #518 (Astra's fixture 2026-10-02): the loss half took what the pack HELD (one torch of the three asked) and the gift half gave
       what the tag ASKED (three) — two torches from nowhere. When the loss was short, the gift is bounded by the units that
       actually left the pack, and the cut is said. A gift with no loss half (found, bought, handed by an NPC) is untouched. */
    var _gHits=itemPairCount(R,"ilHits",cIq.base,_cgBlk);/* a loss of this item was attempted in this block: its hits are the bound (#518: a loss in another block is not this gift's) */
    /* #518 (Astra's acceptance 2026-10-10): the hits still standing are the units no earlier partner in the block has paired —
       each gift consumes one per unit it gives (the loop below), so a loss unit is given ONCE: one torch lost and two gifts of
       it used to give two. A block whose loss units are all given or placed has none for this gift, and that is said. */
    if(_gHits===0){R.muts.push("⚠ Nothing given — '"+cIq.base+"': every unit this block's [ITEM_LOST:] took is already given or placed (#518)");if(typeof console!=="undefined")console.warn("[tags] COMPANION_ITEM_GAINED withheld for "+cOwner+": '"+cIq.base+"' — the block's loss units are all paired (#518)");continue;}
    if(_gHits!==null&&_gHits<cIq.n){R.muts.push("⚠ Gift of "+cIq.base+" x"+cIq.n+" cut to "+(_gHits>1?"x"+_gHits:"one")+" — the pack held "+_gHits+" (#518)");cIq.n=_gHits;}duplicateItemGrantWarning(cIgCs.inventory,cIq.base,cIgCounts[cOwner+"|"+itemBaseName(cIq.base)],cOwner,R,text);var _cgL=0,_cgB=0,_cgF,_cgW=null;for(cIqi=0;cIqi<cIq.n;cIqi++){_cgF=itemPairTake(R,"ilFrags",cIq.base,_cgBlk);if(_gHits!==null)itemPairTake(R,"ilHits",cIq.base,_cgBlk);/* #518: the gift consumes the loss unit it pairs — given or put back, it is never paired again */if(addInventoryItem(cIgCs.inventory,cIq.base,_cgF)){_cgL++;continue;}_cgW=addInventoryItem.lastRefusal||"the pack refused it";if(_gHits!==null)wantedLossVoid(R,_cgBlk,_cgF?_cgF.name:cIq.base);/* #591 (acceptance 2026-10-12, probe 30): every unit the companion's pack refused goes back — its loss sold nothing */if(_gHits!==null){if(addInventoryItem(worldState.character.inventory,_cgF?_cgF.name:cIq.base,_cgF))_cgB++;while((_cgF=itemPairTake(R,"ilFrags",cIq.base,_cgBlk))){itemPairTake(R,"ilHits",cIq.base,_cgBlk);wantedLossVoid(R,_cgBlk,_cgF.name);if(addInventoryItem(worldState.character.inventory,_cgF.name,_cgF))_cgB++;}}break;}/* #599 (c2), reviews 2 and 4a: a refused unit lands no receipt; a GIFT's refused units go back to the hero WITH their fragments (I5) */if(_cgL)R.muts.push(cOwner+": +"+cIq.base+(_cgL>1?" x"+_cgL:"")+(cIq.clamped?" (⚠ count clamped to "+QTY_MAX+")":""));if(_cgW){R.muts.push("⚠ "+(_cgB?"'"+cIq.base+"'"+(_cgB>1?" x"+_cgB:"")+" stays in the pack":"Nothing gained — "+cOwner+": '"+cIq.base+"'")+" — "+_cgW);if(typeof console!=="undefined")console.warn("[tags] COMPANION_ITEM_GAINED refused for "+cOwner+": '"+cIq.base+"' — "+_cgW+" (#599 c2)");}if(!_cgL)continue;
    /* #481 A3 (owner ruling: the household counts): a companion's gain takes the item from where it lies, as the hero's does —
       the hero's own chest releases it to a companion who lives there; another resident's house keeps it (said) */
    /* #518 ②: a gift whose loss half left the pack this reply came FROM the pack — the auto-take (a gain takes from where it lies)
       would take a second copy from the chest when the same item lies there too (the potion at home, destroyed with no word). */
    var _cAt=(_gHits!==null)?null:autoTakeLocationItem(cIq.base,cIgCs.name||cOwner,cIq.n,rPlaceAtBlock(R,text,cIgOff[cIgi]).key);if(_cAt&&_cAt.taken)stashMoveRecord(R,{name:_cAt.name,units:_cAt.n||1,action:"taken",key:_cAt.key,by:cIgCs.name||cOwner,pack:{name:cIq.base,units:_cAt.n||1}});/* #481 D9/D1 */if(_cAt&&_cAt.taken&&_cAt.n)R.muts.push("From the stash: "+_cAt.name+(_cAt.n>1?" ×"+_cAt.n:"")+" ("+(cIgCs.name||cOwner)+")");/* #481 D2 (c) */if(_cAt&&_cAt.kept){R.muts.push("⚠ Stash kept — "+_cAt.name+" stays in "+_cAt.owner+"'s house (only its owner's household takes from a house)");if(typeof console!=="undefined")console.warn("[tags] companion auto-take gated in the village: "+_cAt.name+" belongs to "+_cAt.owner+"'s house (#481 A3)");}}}},
{t:"COMPANION_ITEM_LOST",apply:function(text,R){var cIlTags=text.match(/\[COMPANION_ITEM_LOST:([^|\]]+)\|([^\]]+)\]/g)||[];var cIli,cIlOff=tagOffsets(text,/\[COMPANION_ITEM_LOST:([^|\]]+)\|([^\]]+)\]/);/* #518: each tag's block scopes its pair */
  if(R.villageTradeRefused&&cIlTags.length){R.muts.push("⚠ Trade refused — nothing lost by companions ("+cIlTags.length+" companion item tag"+(cIlTags.length>1?"s":"")+" rode with the refused coin)");if(typeof console!=="undefined")console.warn("[tags] COMPANION_ITEM_LOST refused with the village trade: "+cIlTags.join(" "));return;}/* audit A5 */for(cIli=0;cIli<cIlTags.length;cIli++){var cIlm=cIlTags[cIli].match(/\[COMPANION_ITEM_LOST:([^|\]]+)\|([^\]]+)\]/);if(!cIlm)continue;var cIlCs=findCompanionChar(cIlm[1]);if(!cIlCs||!cIlCs.inventory){if(typeof console!=="undefined")console.warn("[tags] no party member (with inventory) matches '"+cIlm[1].trim()+"' — companion tag dropped (#136③)");continue;}var cIlq=_qtyParse(cIlm[2]),cIlqi,cIlHit=0,_tlF=[],_tlB=rBlockAt(R,text,cIlOff[cIli]),_tlMiss=itemPairMissWhy(R,"igMiss",cIlq.base,_tlB);if(_tlMiss){R.muts.push("⚠ Nothing moved — '"+cIlm[2].trim()+"' stays with "+cIlm[1].trim()+": the hero's pack refused it ("+_tlMiss+")");if(typeof console!=="undefined")console.warn("[tags] COMPANION_ITEM_LOST withheld for '"+cIlm[2].trim()+"': the hero's same-reply gain was refused (#599 c2)");continue;}/* #599 (c2), review 2: the take pair hands nothing over when the hero's pack refused the gain */for(cIlqi=0;cIlqi<cIlq.n;cIlqi++){if(removeInventoryItem(cIlCs.inventory,cIlq.base)){cIlHit++;_tlF.push(removeInventoryItem.lastRow);}else break;}/* #481 D3: the companion twin reads the count */var _tlG=itemPairCount(R,"igHits",cIlq.base,_tlB)||0,_tlP=Math.min(cIlHit,_tlG);/* #613: _tlP = the gain units THIS take pairs — one per unit the companion actually handed over; the rest of the block's gain is the shortfall's or another take's */
    /* #518 ⑭ (acceptance 2026-10-12): the short take's shortfall comes back FIRST. It used to run after the I5 carry below, so a
       short take of a row with fields (Bram's one blessed torch, "Torch x3") met a hero's row of three, the carry refused, the
       restore took back one and `continue`d past the shortfall — two plain torches from nowhere under a "Nothing moved" receipt.
       Now the fields land on a row of exactly the units that moved. #613: the shortfall never reaches the units this take pairs
       (gain x1 against a take of x3 from Bram's one used to take back Bram's torch too). */
    var _tsb=0,_tsx,_tsh=(cIlHit&&cIlHit<cIlq.n)?Math.min(cIlq.n-cIlHit,_tlG-_tlP):0;while(_tsh>0&&(_tsx=itemPairTake(R,"igHits",cIlm[2],_tlB))){removeInventoryItem(worldState.character.inventory,_tsx);_tsb++;_tsh--;}
    if(_tlP>0&&invFragsHaveFields(_tlF)){var _tlC=invCarryFields(worldState.character.inventory,cIlq.base,_tlF[0],_tlP);if(!_tlC.ok){var _tlx,_tlr,_tlN=_tlP;while(_tlN>0&&(_tlx=itemPairTake(R,"igHits",cIlq.base,_tlB))){removeInventoryItem(worldState.character.inventory,_tlx);_tlN--;}for(_tlr=0;_tlr<_tlF.length;_tlr++)addInventoryItem(cIlCs.inventory,_tlF[_tlr].name,_tlF[_tlr]);R.muts.push("⚠ Nothing moved — '"+cIlm[2].trim()+"' carries fields "+(worldState.character.name||"the hero")+"'s pack cannot take ("+_tlC.reason+")");if(typeof console!=="undefined")console.warn("[tags] COMPANION_ITEM_LOST restored for '"+cIlm[2].trim()+"': "+_tlC.reason+" — both sides as they were (#599 c2, I5)");continue;}}/* #599 (c2), review 4b: a TAKE's fragment puts its fields on the hero's fresh row, or the whole move is restored */if(cIlHit){R.muts.push(cIlm[1].trim()+": -"+cIlq.base+(cIlHit>1?" x"+cIlHit:""));_clearConsumablePending(cIlm[1].trim(),cIlq.base);/* cleanup 1: the flag left with the row *//* #388 */for(_tlN=0;_tlN<_tlP;_tlN++)itemPairTake(R,"igHits",cIlq.base,_tlB);/* #613: the take consumes the gain units it pairs, as a gift consumes its loss units — two take pairs in one block with Bram holding one used to end hero 0, Bram 0: the second take's miss took back every gain unit, the first pair's included */}else{if(typeof console!=="undefined")console.warn("[tags] COMPANION_ITEM_LOST: '"+cIlm[2].trim()+"' not in "+cIlm[1].trim()+"'s inventory — no receipt (#136⑤)");

    /* #481 A2 (b): the take pair — the companion never held it, so the hero's same-reply [ITEM_GAINED:] of it is taken back (no copy from nowhere) */
    var _tpb=itemPairTake(R,"igHits",cIlm[2],_tlB),_tpn=0;while(_tpb){removeInventoryItem(worldState.character.inventory,_tpb);_tpn++;_tpb=itemPairTake(R,"igHits",cIlm[2],_tlB);}/* #518 ②: every unit of the gain, not one */if(_tpn){R.muts.push("⚠ Nothing moved — '"+cIlm[2].trim()+"' is not on "+cIlm[1].trim()+"'s sheet");/* #517 (d) (Astra's fixture 2026-10-03): [GOLD:-2][COMPANION_ITEM_LOST:Bram|Torch][ITEM_GAINED:Torch] with Bram holding none said "Nothing moved" and kept the 2 gp spent. The coin a block paid comes back when that block's only item tags are the take that moved nothing; a block with other item tags keeps its coin (whose it was is not knowable). */var _tpRef=rBlockSpend(R,text,_tlB,["ITEM_GAINED","COMPANION_ITEM_LOST"],cIlq.base);if(_tpRef>0){worldState.character.coin=(Number(worldState.character.coin)||0)+_tpRef;R.muts.push("⚠ "+fmtCoin(_tpRef)+" returned — the coin in that block paid for the take that moved nothing (#517)");}}}
    /* #518 ②: the take is bounded by what the companion HELD — the hero's same-reply gain of the shortfall is taken back, unit by
       unit (above, before the I5 carry — #518 ⑭), and the cut is said here, after the receipt ("Torch x3" onto one torch: the hero
       gains one, not three). A total miss is the A2 (b) line above. */
    if(_tsb)R.muts.push("⚠ Take of "+cIlq.base+" x"+cIlq.n+" cut to "+(cIlHit>1?"x"+cIlHit:"one")+" — "+cIlm[1].trim()+" held "+cIlHit+" (#518)");}}},
// #60b: companion form of ITEM_KEPT — same confirmed-negative latch, keyed by owner.
/* #176: the companion twin of ITEM_RENAMED — same relabel semantics on the named member's sheet. */
{t:"COMPANION_ITEM_RENAMED",apply:function(text,R){var crTags=text.match(/\[COMPANION_ITEM_RENAMED:([^|\]]+)\|([^|\]]+)\|([^\]]+)\]/g)||[];var cri;for(cri=0;cri<crTags.length;cri++){var crm=crTags[cri].match(/\[COMPANION_ITEM_RENAMED:([^|\]]+)\|([^|\]]+)\|([^\]]+)\]/);if(!crm)continue;var crOwner=crm[1].trim(),crCs=findCompanionChar(crOwner);if(!crCs){if(typeof console!=="undefined")console.warn("[tags] no party member matches '"+crOwner+"' — companion tag dropped (#136③)");continue;}if(!crCs.inventory)crCs.inventory=[];renameInventoryItem(crCs.inventory,crm[2].trim(),crm[3].trim(),R,crOwner);/* a rename keeps the row and its flag (cleanup 1) */}}},
/* #388: ATTIRE — name-addressed (the player by name, or a party member), ordered AFTER every ITEM_* handler so a
   same-response gain-then-wear lands. Nothing is worn that is not carried (wornSet refuses loudly, api.js). */
/* #599 (d): [EQUIPPED:Name|item|on/off] is the taught spelling and [WORN:] its permanent alias (decision 4) — ONE handler, the tag name
   captured so a warning names the spelling the GM used. On-words gain equipped/equip, off-words unequipped/unequip (exact match).
   The receipts share no stem with each other (the opposing-values rule; tests and the provenance ring read them): "equips" / "takes off". */
{t:"EQUIPPED",apply:function(text,R){__tagNearMiss(text,R,"EQUIPPED","^\\[EQUIPPED:[^|\\]]+\\|[^|\\]]+\\|[^\\]]+\\]$","[EQUIPPED:Name|item|on/off]");__tagNearMiss(text,R,"WORN","^\\[WORN:[^|\\]]+\\|[^|\\]]+\\|[^\\]]+\\]$","[EQUIPPED:Name|item|on/off]");/* #599 (d2), review 6: a two-field or one-field attire tag used to vanish — stripped, known to the scan, never landed */
  var wt=text.match(/\[(?:WORN|EQUIPPED):([^|\]]+)\|([^|\]]+)\|([^\]]+)\]/g)||[],wi;for(wi=0;wi<wt.length;wi++){var wm=wt[wi].match(/\[(WORN|EQUIPPED):([^|\]]+)\|([^|\]]+)\|([^\]]+)\]/);if(!wm)continue;var wTag=wm[1],wWho=wm[2].trim(),wCs=attireSheet(wWho);
  if(!wCs){if(typeof console!=="undefined")console.warn("[attire] ["+wTag+":"+wWho+"] — no party member by that name; ignored (#388)");R.muts.push("⚠ ["+wTag+":] "+wWho+" — no party member by that name (dropped)");continue;}
  var wOn=/^(on|donned|worn|wear|equipped|equip|true|yes)$/i.test(wm[4].trim()),wOff=/^(off|doffed|removed|remove|unequipped|unequip|false|no)$/i.test(wm[4].trim());
  if(!wOn&&!wOff){if(typeof console!=="undefined")console.warn("[attire] ["+wTag+":"+wWho+"|"+wm[3].trim()+"|"+wm[4].trim()+"] — the third field must be on or off; ignored (#388)");R.muts.push("⚠ ["+wTag+":] "+wWho+"|"+wm[3].trim()+" — the third field must be on or off, not '"+wm[4].trim()+"' (dropped)");continue;}
  var wr=wornSet(wCs,wm[3].trim(),wOn,wWho,wTag);if(!wr.ok){if(wr.reason==="not carried")R.muts.push("⚠ "+wWho+" has no '"+wm[3].trim()+"' to equip — emit [ITEM_GAINED:] first");else if(wr.reason!=="already worn"&&wr.reason!=="not worn")R.muts.push("⚠ ["+wTag+":] "+wWho+"|"+wm[3].trim()+" refused — "+wr.reason);continue;}/* (d2) review 6: every refusal that loses an intent leaves a ⚠ line; a re-equip or an off of a thing not on is a benign no-op (#388) */R.muts.push(wWho+(wOn?" equips ":" takes off ")+wr.item);}}},
{t:"OUTFIT",apply:function(text,R){var ot=text.match(/\[OUTFIT:([^|\]]+)\|([^\]]+)\]/g)||[],oi;for(oi=0;oi<ot.length;oi++){var om=ot[oi].match(/\[OUTFIT:([^|\]]+)\|([^\]]+)\]/);if(!om)continue;var oWho=om[1].trim(),oCs=attireSheet(oWho);
  if(!oCs){if(typeof console!=="undefined")console.warn("[attire] [OUTFIT:"+oWho+"] — no party member by that name; ignored (#388)");continue;}
  var oo=outfitSet(oCs,om[2],R.turn);if(oo)R.muts.push(oWho+" outfit: "+oo.text);}}},
{t:"COMPANION_ITEM_KEPT",apply:function(text,R){var cIkTags=text.match(/\[COMPANION_ITEM_KEPT:([^|\]]+)\|([^\]]+)\]/g)||[];var cIki;for(cIki=0;cIki<cIkTags.length;cIki++){var cIkm=cIkTags[cIki].match(/\[COMPANION_ITEM_KEPT:([^|\]]+)\|([^\]]+)\]/);if(!cIkm)continue;var cIkCs=findCompanionChar(cIkm[1]);if(!cIkCs){console.warn("[COMPANION_ITEM_KEPT] no party member named '"+cIkm[1].trim()+"' — latch not written");continue;}_stampItemKept(cIkm[1].trim(),cIkCs.inventory,cIkm[2].trim());}}},
{t:"COMPANION_XP",apply:function(text,R){var cXpTags=text.match(/\[COMPANION_XP:([^|\]]+)\|\s*\+?(\d+)[^\]]*\]/g)||[];var cXpi;for(cXpi=0;cXpi<cXpTags.length;cXpi++){var cXpm=cXpTags[cXpi].match(/\[COMPANION_XP:([^|\]]+)\|\s*\+?(\d+)[^\]]*\]/);if(!cXpm)continue;/* audit A1: the kind's xp:none gates the companion payer too */if(typeof kindDef==="function"&&kindDef().xp==="none"){R.muts.push("⚠ XP refused — the village pays nothing ("+cXpm[1].trim()+")");if(typeof console!=="undefined")console.warn("[tags] COMPANION_XP refused in the village — the village pays nothing: "+cXpTags[cXpi]);continue;}
  var cXpNpc=findCompanionNpc(cXpm[1]);if(!cXpNpc||!cXpNpc.charSheet){/* audit A7: a miss is loud (the #136③ house style every other COMPANION_* handler follows) */if(typeof console!=="undefined")console.warn("[tags] COMPANION_XP: no companion sheet named '"+cXpm[1].trim()+"' — award dropped (#136③)");R.muts.push("⚠ [COMPANION_XP:] "+cXpm[1].trim()+" — no companion by that name (dropped)");continue;}
  /* user ruling 2026-07-16 (AUDIT_FABLE_07_16 #6): dead companions get NOTHING — an individual XP
     award at a dead companion is refused loudly (findCompanionNpc still routes OTHER companion tags
     to dead sheets on purpose: the death turn's own [COMPANION_HP:]/[COMPANION_CONDITION:] land
     after the [NPC:|dead] status in table order and must not be dropped) */
  if(npcIsDead(cXpNpc)){if(typeof console!=="undefined")console.warn("[tags] COMPANION_XP at DEAD companion "+cXpNpc.name+" — refused (dead companions get nothing)");R.muts.push("⚠ "+cXpNpc.name+": XP refused (dead)");continue;}/* B3: flag, not status regex */
  /* audit 2026-11-19, T9 (owner ruling 2026-11-19: the same clamp as the hero's): a companion's award is cut to
     GM_XP_CAP_PER_LEVEL × that companion's level, and the cut is said. It was unbounded while the hero's [XP:] was clamped. */
  var cXpCs=cXpNpc.charSheet;if(typeof cXpCs.xp!=="number")cXpCs.xp=0;
  var cXpGot=parseInt(cXpm[2]),cXpCap=(typeof GM_XP_CAP_PER_LEVEL==="number"?GM_XP_CAP_PER_LEVEL:10)*Math.max(1,cXpCs.level||1);
  if(cXpGot>cXpCap){if(typeof console!=="undefined")console.warn("[xp] GM award of "+cXpGot+" XP to "+cXpNpc.name+" clamped to "+cXpCap+" ("+(typeof GM_XP_CAP_PER_LEVEL==="number"?GM_XP_CAP_PER_LEVEL:10)+"× level — audit T9)");R.muts.push(cXpm[1].trim()+": +"+cXpCap+" XP (GM award "+cXpGot+" clamped to "+cXpCap+")");cXpGot=cXpCap;}
  else R.muts.push(cXpm[1].trim()+": +"+cXpGot+" XP");
  cXpCs.xp+=cXpGot;checkCompanionLevelUp(cXpCs);}}},
// #46 Phase B: 4th arg = cause, mirror of the player handler (same first-writer-wins upsert).
{t:"COMPANION_CONDITION",apply:function(text,R){var cCondTags=text.match(/\[COMPANION_CONDITION:([^|\]]+)\|([^|\]]+)\|([^|\]]+)(?:\|([^\]]+))?\]/g)||[];var cCondi;for(cCondi=0;cCondi<cCondTags.length;cCondi++){var cCondp=cCondTags[cCondi].match(/\[COMPANION_CONDITION:([^|\]]+)\|([^|\]]+)\|([^|\]]+)(?:\|([^\]]+))?\]/);if(!cCondp)continue;var cCondCs=findCompanionChar(cCondp[1]);if(!cCondCs){if(typeof console!=="undefined")console.warn("[tags] no party member matches '"+cCondp[1].trim()+"' — companion tag dropped (#136③)");continue;}if(!cCondCs.conditions)cCondCs.conditions=[];var cCnm=cCondp[2].trim(),cCdur=cCondp[3].trim(),cCcause=cCondp[4]?cCondp[4].trim():"",cCalready=false,cCondj;
  /* audit 2026-11-19, T8: the hero's condition tags compare names without case; these three compared them exactly, so
     "Poisoned" and "poisoned" piled up as two conditions and a cure written in another case removed neither */
  for(cCondj=0;cCondj<cCondCs.conditions.length;cCondj++){if(String(cCondCs.conditions[cCondj].name||"").toLowerCase()===cCnm.toLowerCase()){
    cCondCs.conditions[cCondj].duration=cCdur;
    if(cCcause&&!cCondCs.conditions[cCondj].cause)cCondCs.conditions[cCondj].cause=cCcause;
    cCalready=true;break;}}
  if(!cCalready&&cCcause){var _cwas=conditionOwnSpellMerge(cCondCs.conditions,cCnm,cCdur,cCcause);if(_cwas!==null){R.muts.push(cCondp[1].trim()+": "+cCnm+" (was "+_cwas+" — their own spell)");cCalready=true;}}/* #649: a later GM entry naming the engine-filed spell takes it over, as on the hero */
  if(!cCalready){var cNewCond={name:cCnm,duration:cCdur};if(cCcause)cNewCond.cause=cCcause;cCondCs.conditions.push(cNewCond);R.muts.push(cCondp[1].trim()+": "+cCnm);}}}},
{t:"COMPANION_CONDITION_REMOVED",apply:function(text,R){var cCrTags=text.match(/\[COMPANION_CONDITION_REMOVED:([^|\]]+)\|([^\]]+)\]/g)||[];var cCri;for(cCri=0;cCri<cCrTags.length;cCri++){var cCrp=cCrTags[cCri].match(/\[COMPANION_CONDITION_REMOVED:([^|\]]+)\|([^\]]+)\]/);if(!cCrp)continue;var cCrCs=findCompanionChar(cCrp[1]);if(!cCrCs||!cCrCs.conditions){if(typeof console!=="undefined")console.warn("[tags] no party member (with conditions) matches '"+cCrp[1].trim()+"' — companion tag dropped (#136③)");continue;}var cCrB=cCrCs.conditions.length;cCrCs.conditions=cCrCs.conditions.filter(function(x){return String((x&&x.name)||"").toLowerCase()!==cCrp[2].trim().toLowerCase();});/* T8 */if(cCrCs.conditions.length<cCrB)R.muts.push(cCrp[1].trim()+": cured "+cCrp[2].trim());else if(typeof console!=="undefined")console.warn("[tags] COMPANION_CONDITION_REMOVED: '"+cCrp[2].trim()+"' not on "+cCrp[1].trim()+" (#136⑤)");}}},
{t:"COMPANION_RELATIONSHIP",apply:function(text,R){var tags=text.match(/\[COMPANION_RELATIONSHIP:([^|\]]+)\|([^|\]]+)\|([^\]]+)\]/g)||[],i;for(i=0;i<tags.length;i++){var m=tags[i].match(/\[COMPANION_RELATIONSHIP:([^|\]]+)\|([^|\]]+)\|([^\]]+)\]/);if(m)relationshipLegacyProposal(m[1].trim(),m[2].trim(),m[3].trim(),"legacy-write",R);}}},
{t:"COMPANION_RELATIONSHIP_REMOVED",apply:function(text,R){var tags=text.match(/\[COMPANION_RELATIONSHIP_REMOVED:([^|\]]+)\|([^\]]+)\]/g)||[],i;for(i=0;i<tags.length;i++){var m=tags[i].match(/\[COMPANION_RELATIONSHIP_REMOVED:([^|\]]+)\|([^\]]+)\]/);if(m)relationshipLegacyProposal(m[1].trim(),m[2].trim(),"","legacy-remove",R);}}},
{t:"COMPANION_RELATIONSHIP_BOND",apply:function(text,R){var tags=text.match(/\[COMPANION_RELATIONSHIP_BOND:([^|\]]+)\|([^|\]]+)\|([^\]]+)\]/g)||[],i;for(i=0;i<tags.length;i++){var m=tags[i].match(/\[COMPANION_RELATIONSHIP_BOND:([^|\]]+)\|([^|\]]+)\|([^\]]+)\]/);if(m)relationshipWrite(m[1].trim(),m[2].trim(),"bond",m[3].trim(),R);}}},
{t:"COMPANION_RELATIONSHIP_BOND_REMOVED",apply:function(text,R){var tags=text.match(/\[COMPANION_RELATIONSHIP_BOND_REMOVED:([^|\]]+)\|([^\]]+)\]/g)||[],i;for(i=0;i<tags.length;i++){var m=tags[i].match(/\[COMPANION_RELATIONSHIP_BOND_REMOVED:([^|\]]+)\|([^\]]+)\]/);if(m)relationshipWrite(m[1].trim(),m[2].trim(),"bond","",R);}}},
{t:"COMPANION_RELATIONSHIP_DYNAMIC",apply:function(text,R){var tags=text.match(/\[COMPANION_RELATIONSHIP_DYNAMIC:([^|\]]+)\|([^|\]]+)\|([^\]]+)\]/g)||[],i;for(i=0;i<tags.length;i++){var m=tags[i].match(/\[COMPANION_RELATIONSHIP_DYNAMIC:([^|\]]+)\|([^|\]]+)\|([^\]]+)\]/);if(m)relationshipWrite(m[1].trim(),m[2].trim(),"dynamic",m[3].trim(),R);}}},
{t:"COMPANION_RELATIONSHIP_DYNAMIC_REMOVED",apply:function(text,R){var tags=text.match(/\[COMPANION_RELATIONSHIP_DYNAMIC_REMOVED:([^|\]]+)\|([^\]]+)\]/g)||[],i;for(i=0;i<tags.length;i++){var m=tags[i].match(/\[COMPANION_RELATIONSHIP_DYNAMIC_REMOVED:([^|\]]+)\|([^\]]+)\]/);if(m)relationshipWrite(m[1].trim(),m[2].trim(),"dynamic","",R);}}},
{t:"COMPANION_RELATIONSHIP_PAIR_REMOVED",apply:function(text,R){var tags=text.match(/\[COMPANION_RELATIONSHIP_PAIR_REMOVED:([^|\]]+)\|([^\]]+)\]/g)||[],i;for(i=0;i<tags.length;i++){var m=tags[i].match(/\[COMPANION_RELATIONSHIP_PAIR_REMOVED:([^|\]]+)\|([^\]]+)\]/);if(m)relationshipWrite(m[1].trim(),m[2].trim(),"pair","",R);}}},
{t:"COMPANION_ABILITY",apply:function(text,R){var cAbTags=text.match(/\[COMPANION_ABILITY:([^|\]]+)\|([^|\]]+)\|([^\]]+)\]/g)||[];var cAbi;for(cAbi=0;cAbi<cAbTags.length;cAbi++){var cAbp=cAbTags[cAbi].match(/\[COMPANION_ABILITY:([^|\]]+)\|([^|\]]+)\|([^\]]+)\]/);if(!cAbp)continue;var cAbCs=findCompanionChar(cAbp[1]);if(!cAbCs){if(typeof console!=="undefined")console.warn("[tags] no party member matches '"+cAbp[1].trim()+"' — companion tag dropped (#136③)");continue;}if(!cAbCs.abilities)cAbCs.abilities=[];var cAnm=cAbp[2].trim(),cAalready=false,cAbj;for(cAbj=0;cAbj<cAbCs.abilities.length;cAbj++){if(String(cAbCs.abilities[cAbj].nm||"").toLowerCase()===cAnm.toLowerCase()){cAalready=true;break;}/* T8 */}if(!cAalready){cAbCs.abilities.push({nm:cAnm,ds:cAbp[3].trim(),gained:R.turn});R.muts.push(cAbp[1].trim()+": ability "+cAnm);}}}},
{t:"COMPANION_ALIGNMENT",apply:function(text,R){var cAlTags=text.match(/\[COMPANION_ALIGNMENT:([^|\]]+)\|([Ll][Aa][Ww]|[Gg][Oo][Oo][Dd])([+-]\d+)\]/g)||[];var cAli;for(cAli=0;cAli<cAlTags.length;cAli++){var cAlp=cAlTags[cAli].match(/\[COMPANION_ALIGNMENT:([^|\]]+)\|([Ll][Aa][Ww]|[Gg][Oo][Oo][Dd])([+-]\d+)\]/);/* P3 */if(!cAlp)continue;var cAlCs=findCompanionChar(cAlp[1]);if(!cAlCs){if(typeof console!=="undefined")console.warn("[tags] no party member matches '"+cAlp[1].trim()+"' — companion tag dropped (#136③)");continue;}if(!cAlCs.alignLaw)cAlCs.alignLaw=0;if(!cAlCs.alignGood)cAlCs.alignGood=0;if(cAlp[2].toLowerCase()==="law")cAlCs.alignLaw=Math.max(-3,Math.min(3,cAlCs.alignLaw+parseInt(cAlp[3])));else cAlCs.alignGood=Math.max(-3,Math.min(3,cAlCs.alignGood+parseInt(cAlp[3])));var cNewAl=alignLabel(cAlCs.alignLaw,cAlCs.alignGood);if(cNewAl!==cAlCs.actualAlignment){R.muts.push(cAlp[1].trim()+": align "+cNewAl);cAlCs.actualAlignment=cNewAl;}}}}
];

/* #431 (owner 2026-09-21): the ONE writer of the turn's summary line — the "Time +5m | Present: … | Here: …" system
   chunk under the player's action. Both commit paths call it (the direct applyMutsTable commit below, and commitGmTurn
   in api.js after the W2 pass) — they used to be two byte-identical joins. It appends the HERE readout (hereItemsLine,
   helpers.js — what lies at the current node, every kind) to the DISPLAYED line only: R.muts stays what the tags did,
   so the provenance ring and every caller see the mutations alone. UI only — never the transcript, never the prompt. */
/* #495 (owner 2026-09-30, the Village t241: "we need to use crossbow bolt (x24) here rather than listing them all out"): the
   GM granted two dozen bolts as 24 separate [ITEM_GAINED:] tags, and the line printed "+CROSSBOW BOLT" 24 times. The DISPLAY
   says a repeated label once, with its count, where the first one stood. Pure: the input list is untouched, so R.muts and the
   provenance ring keep every label. A label that carries its own quantity keeps it ("+Arrow x12 (x2)"). */
function mutsCollapseRepeats(lines){
  var out=[],at=keyedDict(),i;
  for(i=0;i<(lines||[]).length;i++){
    var s=String(lines[i]);
    if(Object.prototype.hasOwnProperty.call(at,s)){out[at[s]].n++;continue;}
    at[s]=out.length;out.push({s:s,n:1});
  }
  return out.map(function(o){return o.n>1?o.s+" (x"+o.n+")":o.s;});
}
/* #840 (owner ruling 2026-12-11): internal bookkeeping lines move to Console instead of printing raw bars in the story feed. */
var MUT_CONSOLE_RE=/^(?:Sub:|Sub \(|Left sub-location|Exit:|Pronouns:|Seen as:|Epithet:|Alias:|Form:|Link:|Link dropped:|Map place:|Scene ref:|Name given:|Location re-stated|Faction:|FactionRel:|Keeper of |Market:|Wanted here:|Creature:|Group:|Whisper:|Clock reconciled|Time tags absorbed|Schedule folded:|Scheduled:)/i;
function mutLineIsConsole(line){return MUT_CONSOLE_RE.test(String(line||""));}
function mutsSummaryEmit(R){
  var lines=mutsCollapseRepeats((R&&R.muts)?R.muts:[]),here=(typeof hereItemsLine==="function")?hereItemsLine():"";
  if(typeof nameMaskText==="function")lines=lines.map(function(l){return nameMaskText(l);});/* #786: the line the player reads never prints a name the story has not given; R.muts and the provenance ring keep the names */
  var kept=[],con=[],i;
  for(i=0;i<lines.length;i++){if(mutLineIsConsole(lines[i]))con.push(lines[i]);else kept.push(lines[i]);}
  if(con.length&&typeof consolePush==="function"){consolePush(con.join(" | "),"notice",false);if(typeof consoleDotPaint==="function")consoleDotPaint();}
  lines=kept;
  if(here)lines.push(here);
  if(lines.length&&typeof addMsg==="function")addMsg("system",(typeof summaryLineHTML==="function")?summaryLineHTML(lines):escHtml(lines.join(" | ")),{html:true});/* H1: this caller hands HTML (the links) and says so *//* #452: Present names link to their sheets (helpers.js) */
}
/* #597: applyMuts has ONE source — the GM's reply. The player's own hand (the counter, the chest, the undo) writes the sheet
   directly through ledgerApply / undoLastItemMove (game.js), so the #481 D6 source-policy table (gm / ledger / undo) is gone
   with its readers: a grant always raises the duplicate alarm and the define ask, a gain always takes from where it lies,
   a [LOCATION_ITEM:…|taken] never takes from a stash, every move is recorded. */
/* #481 C4: an act/arc close whose title matches nothing active is SAID (⚠ line) and asked ONCE (skelTitlePing → buildSkeletonTitleNote),
   quoting the exact active titles — it used to be a console line only (the Necrotic act closed 8 turns late). */
function skelTitleMiss(R,kind,given,operation){var sk=worldState&&worldState.skeleton,t=[],i,j;if(!sk)return;
  for(i=0;i<(sk.acts||[]).length;i++){var a=sk.acts[i];if(!a||a.status!=="active")continue;if(kind==="act"){if(a.title)t.push(a.title);}else{for(j=0;j<(a.arcs||[]).length;j++)if(a.arcs[j].status==="active"&&a.arcs[j].title)t.push(a.arcs[j].title);}}
  R.muts.push("⚠ "+(kind==="act"?"Act":"Arc")+(operation==="continue"?" continuation":" close")+" ignored — '"+given+"' matches no active "+kind+(t.length?" ("+t.join("; ")+")":""));
  worldState.skelTitlePing={turn:R.turn,kind:kind,operation:operation||"complete",given:String(given).slice(0,120),titles:t.slice(0,6)};}
/* #481 A4: a tag's occurrences WITH their text offsets (same regex, same order as a /g match), and the reply's place at an
   offset — R.placeAt when the table built a timeline, else the live pointer (a handler called outside applyMutsTable). */
function tagHits(text,re){var out=[],m,g=new RegExp(re.source,"g"),t=String(text==null?"":text);while((m=g.exec(t))!==null){out.push({m:m,off:m.index});if(m[0]==="")g.lastIndex++;}return out;}
function tagOffsets(text,re){return tagHits(text,re).map(function(h){return h.off;});}
/* #518: the block (tagBlockSpans, helpers.js) a tag at `off` sits in — computed once per parse; the item-pair notes are scoped to it */
function rBlockAt(R,text,off){if(!R._blocks||R._blocksText!==text){R._blocks=tagBlockSpans(text);R._blocksText=text;}return tagBlockIndex(R._blocks,off);}
/* #517 (d): the coin block `blk` spent (R.spendAt, the GOLD handler), handed back ONCE — only when every item tag in the block is one of
   `tags` naming `name` (the pair that moved nothing); any other item tag there may be what the coin bought, so it stays spent. */
function rBlockSpend(R,text,blk,tags,name){if(blk==null||blk<0||!R.spendAt||!(R.spendAt[blk]>0)||!R._blocks||!R._blocks[blk])return 0;var sp=R._blocks[blk],seg=String(text).slice(sp[0],sp[1]),re=/\[((?:COMPANION_)?ITEM_(?:GAINED|LOST)):([^\]]*)\]/g,m,k=itemPairKey(name);while((m=re.exec(seg))){var body=m[2].split("|");if(tags.indexOf(m[1])<0||itemPairKey(body[body.length-1])!==k)return 0;}var cp=R.spendAt[blk];R.spendAt[blk]=0;return cp;}
function rPlaceAt(R,off){var st=(R&&R.placeAt)?R.placeAt(off):null;if(st&&st.key)return st;var w=(typeof worldState!=="undefined"&&worldState)?worldState.world:null,k=currentNodeKey();
  return {key:k?locResolve(k):null,world:(w&&w.location)?locResolve(w.location):null,sub:w?(w.sublocation||null):null};}
/* #511 ②: the TRADE tags — wares, wants, the keeper, coin and its riders, a placed item — are judged at their BLOCK's arrival. A
   GM that opens a reply with a run of tags ("[WARES:…][WANTED:…][SUBLOCATION:The Iron Cauldron]") means them as one instant,
   so a ware written three tags before the move belongs to the shop being entered, not the street being left (15 of 137 moves
   in the corpus). Prose between the tags breaks the block. A description keeps its own rule (#512: it describes the place
   being left — the engine asked for it there). tagBlockEnd (helpers.js) finds the block's last movement tag. */
function rPlaceAtBlock(R,text,off){return rPlaceAt(R,(typeof tagBlockEnd==="function")?tagBlockEnd(text,off):off);}
/* #591 (Astra's verification 2026-10-03, reproduced 2026-10-04): on the GM's path a want retires only from an IDENTIFIED sale — the
   want the lost item meets (wantedFor, memory.js, at the place of the loss), the units that left, and a payment IN THE LOSS'S OWN
   TAG BLOCK (R.goldInAt, the GOLD handler) that equals the offer for those units (wantedPayCp; the wanted losses of one block are
   summed, so one coin tag may pay for two). The old test, R.goldIn>0, read any coin in the reply as this item's price: "[GOLD:+1 cp]
   [ITEM_LOST:Warded ring]" (change handed back, the ring thrown away) printed "Want met" and the 40 gp offer was gone. A want the
   tags cannot prove is KEPT, and when coin did come in a ⚠ line says why (no silent outcome); with no coin at all the loss is
   plainly no sale and nothing more is said. An offer in words names no amount, so no payment proves it — it waits for its clock.
   `losses` = [{blk,off,name,n,pos}] from ITEM_LOST (wantedLossRecords; the first settle adds at/node/live); each verdict lands
   right after its loss's receipt (pos), where "Want met" stood.
   Acceptance 2026-10-12 (#577 #591) — the settle now:
   · reads the SHEET's item (probe 29): a loss is recorded under the name removeInventoryItem took, so "[GOLD:+60 gp][ITEM_LOST:
     Warded ring]" that took the only (silver) ring meets the silver want — the tag's words met no want and the keep was silent;
   · settles the tag blocks IN TEXT ORDER (probe 28): a block's losses meet the wants still standing after the blocks before it
     retired theirs, so a second silver ring sold for 40 gp in a later block meets the plain want, as it does a reply later — it
     used to be matched to the silver want the first block had just retired, priced at 60 gp, and dropped without a line;
   · prices each want ONCE per block (probe 31): the units of the block's losses that meet one want are summed and priced by
     wantedPayCp, so three "[ITEM_LOST:Arrow]" pay a "1 gp per 3" offer exactly, as one "[ITEM_LOST:Arrow x3]" does (each tag
     was rounded alone: 3 × 33 cp);
   · counts only the units that LEFT the pack (probe 30): L.void, see wantedLossVoid.
   It retires as it decides and returns {losses, retired, out, voided}; wantedSaleLand inserts the lines at the post-handler seam. */
function wantedLossRecords(list,blk,off,sheetNames,pos){
  var seen=keyedDict(),i,s;
  for(i=0;i<sheetNames.length;i++){s=sheetNames[i];if(!seen[s]){seen[s]={blk:blk,off:off,name:s,n:0,pos:pos};list.push(seen[s]);}seen[s].n++;}
}
function wantedSaleAvail(live,gone){var o=[],i;for(i=0;i<(live||[]).length;i++)if(gone.indexOf(live[i])<0)o.push(live[i]);return o;}
function wantedSaleSettle(R,text,losses){
  var S={losses:losses||[],retired:[],out:[],voided:false},i,j,L,pc,wi,gone=[],blks=[],byBlk=keyedDict(),said=keyedDict();
  for(i=0;i<S.losses.length;i++){L=S.losses[i];if(!byBlk[L.blk]){byBlk[L.blk]=[];blks.push(L.blk);}byBlk[L.blk].push(L);
    if(!L.live){L.at=rPlaceAtBlock(R,text,L.off);L.node=wantedNodeAt(L.at);L.live=L.node?nodeWantedLive(L.node).slice():[];}}/* the place, node and live wants the loss SAW, read once at the first settle (the end of ITEM_LOST) — a resettle at the seam reads these, never what later handlers moved */
  for(j=0;j<blks.length;j++){var B=byBlk[blks[j]],ws=[],us=[],due=0,words=false,cnt=0;
    for(i=0;i<B.length;i++){L=B[i];L.left=L.n-Math.min(L.n,L.void|0);L.w=wantedFor(wantedSaleAvail(L.live,gone),L.name);if(!L.w||!L.left)continue;/* the wants an earlier block retired are gone for this one */
      cnt++;wi=ws.indexOf(L.w);if(wi<0){wi=ws.length;ws.push(L.w);us.push(0);}us[wi]+=L.left;}
    for(i=0;i<ws.length;i++){pc=wantedPayCp(ws[i],us[i]);if(pc==null)words=true;else due+=pc;}/* one price per want per block */
    var paid=(R.goldInAt&&R.goldInAt[blks[j]])||0;
    for(i=0;i<B.length;i++){L=B[i];if(!L.w)continue;var who=L.w.item+(L.w.by?" ("+L.w.by+")":""),sk=wantedKey(L.w)+"|"+L.blk;
      if(L.left&&!words&&paid>0&&paid===due){if(gone.indexOf(L.w)<0){gone.push(L.w);S.retired.push({node:L.node,row:L.w,ix:retireWantedRow(L.node,L.w)});S.out.push({pos:L.pos,line:"Want met: "+who});}continue;}
      if(!(R.goldIn>0)||said[sk])continue;said[sk]=1;/* no coin: no sale to doubt; one line per want per block */
      S.out.push({pos:L.pos,line:"⚠ Want kept — "+who+": "+(!L.left?"the loss was voided (it went back in the pack)":words?"the offer is in words (“"+L.w.offer+"”), so no payment can be matched to it":!paid?"no coin was paid in the same tag block as the item":fmtCoin(paid)+" came in beside it, "+(cnt>1?"the offers come to ":"the offer is ")+fmtCoin(due))+" — not read as its sale"});}}
  return S;
}
/* #591 (acceptance 2026-10-12, probe 30): a VOIDED loss is no sale. The settle runs inside ITEM_LOST, but a handler later in the
   table can put the unit BACK in the pack: a gift to nobody (COMPANION_ITEM_GAINED's missing recipient, #518), a gift the
   companion's pack refused, a placement refused or carrying fields the chest cannot hold (LOCATION_ITEM). Each put-back calls
   wantedLossVoid with the sheet name it took from the pair notes. At the post-handler seam wantedSaleLand undoes a settle that
   saw a voided unit — every row it retired goes back where it stood (restoreWantedRow; a same-reply re-statement stands) — and
   settles again from the same snapshot counting only the units that left, then inserts the lines. A reply with no void lands
   its first settle unchanged, so the retirement still happens before a same-reply [WANTED:] files (its refresh and its cap see
   what they always saw). The ring given to nobody beside +40 gp used to print "Want met" and retire the 40 gp offer while the
   ring sat in the pack; now the want stays and, with coin in, a ⚠ line says the loss was voided. */
function wantedLossVoid(R,blk,name){
  var S=R&&R.wantSettle,i,L,k=itemKey(name);if(!S)return false;
  for(i=0;i<S.losses.length;i++){L=S.losses[i];if(L.blk===blk&&itemKey(L.name)===k&&(L.void|0)<L.n){L.void=(L.void|0)+1;S.voided=true;return true;}}
  return false;
}
function wantedSaleLand(R,text){
  var S=R.wantSettle,i;if(!S)return;R.wantSettle=null;
  if(S.voided){for(i=S.retired.length-1;i>=0;i--)restoreWantedRow(S.retired[i].node,S.retired[i].row,S.retired[i].ix);S=wantedSaleSettle(R,text,S.losses);}
  for(i=0;i<S.out.length;i++)S.out[i].k=i;S.out.sort(function(a,b){return (a.pos-b.pos)||(a.k-b.k);});
  for(i=S.out.length-1;i>=0;i--)R.muts.splice(S.out[i].pos,0,S.out[i].line);
}
/* #481 A4 (audit 2026-09-29, Fable-approved): THE movement walker. [LOCATION:], [SUBLOCATION:] and [SUBLOCATION_LEAVE] are ONE
   sequence in TEXT order — the place timeline (placeTimeline, identity.js) built once at the top of applyMutsTable — so a
   sub-location named before a world move belongs to the OLD world and two world moves end at the second. Per move: the W5
   twin check (decided in the timeline), the file (fileLocation from the move's own origin, so edges chain; fileSubLocation
   under the move's own world; each queues its guestbook arrival) and the #260 combat clear-or-defer. Earlier places file as
   passed through. worldState.world is written ONCE, at the end, and only for what the reply moved. SUBLOCATION and
   SUBLOCATION_LEAVE keep their table rows (the strip, the doc) and apply nothing of their own — this walker is their apply.
   #6F8 (leave-then-arrive ends at the arrival) and audit A3 (the last arrival is the place) are special cases of the walk. */
function placeCombatLeave(text,R,to,from){
  // F2 (v1.216) generalized for multi-foe (v1.264): a WORLD-location change means the whole
  // encounter is over — the party traveled away. The old exemption relied on COMBAT_START
  // OVERWRITING; under add-a-foe semantics skipping the clear would leak the old location's
  // foes into the new fight, so the clear now runs UNCONDITIONALLY on a real move — silently
  // (no stale-warn, no muts line) when the same response opens a fresh fight, since the new
  // COMBAT_START immediately rebuilds the tracker (preserves v1.216's observable behavior).
  if(!worldState.combat||to===from)return;
  /* #260 (JP0-7, Fable f50 verified ×2): handlers run in TABLE order and [LOCATION:] precedes
     every combat handler — so this clear used to wipe the tracker BEFORE a same-response
     killing blow or victory close was read: the kill fell on a null tracker (UA27 orphan),
     never propagated, and the #225 nudge then asked the GM to RE-OPEN the finished fight.
     When the response carries OUTCOME tags for the open fight, the clear DEFERS to the
     post-handler seam: the tags apply first; if no close landed, the seam clears with the
     same loud message, sparing foes a same-response [COMBAT_START:] introduced (#258's
     pattern). A response with no outcome tags keeps the original immediate clear. A second move in the reply
     only moves the deferral's destination (#481 A4). */
  if(/\[(COMBAT_END:|ENEMY_HP[:\]]|ENEMY_SLAIN[:\]]|ENEMY_SURRENDERS[:\]])/.test(text)){R._deferCombatClear={to:to};return;}
  var _freshFight=/\[COMBAT_START:/.test(text);
  var _staleFoe=(worldState.combat.foes||[]).map(function(f){return f.name;}).join(", ")||"?";
  propagateSlainFoes(R);/* B3: foes already slain before the party moved on still get their durable stamp */
  worldState.combat=null;
  if(!_freshFight){R.muts.push("Combat ended (left the area)");if(typeof console!=="undefined")console.warn("[combat] auto-cleared stale combat ("+_staleFoe+") on move to "+to+" — GM emitted no [COMBAT_END:]");}
}
function applyPlaceTimeline(text,R){
  var tl=R.places||((typeof placeTimeline==="function")?placeTimeline(text):null);if(!tl||!tl.events.length)return;
  var ev=tl.events,i,lastWorld=-1,lastSub=-1,lastLeave=-1,endWorld=null,subTouched=false;
  for(i=0;i<ev.length;i++){if(ev[i].kind==="world"&&!ev[i].twin&&!ev[i].restate)lastWorld=i;else if(ev[i].kind==="sub")lastSub=i;else if(ev[i].kind==="leave")lastLeave=i;}
  for(i=0;i<ev.length;i++){var e=ev[i];
    if(e.kind==="world"){
      if(e.restate){R.muts.push("Location re-stated (no move): "+e.name);continue;}/* #511 */
      /* #156: route names canonicalize on an UNORDERED endpoint pair at the write boundary — a reversed "(Sandpoint–Magnimar)" must land on the same node as "(Magnimar–Sandpoint)" (the #153 two-roads-one-key class, Sol §7); #156B: then RESOLVE through the identity table, so a merged alias re-anchors the canonical name in the pointer AND the prompt header (anti-drift feedback) — both done in the timeline */
      if(e.twin){if(!worldState.locationTwinConflicts)worldState.locationTwinConflicts=[];if(worldState.locationTwinConflicts.length<4)worldState.locationTwinConflicts.push(e.twin);R.muts.push("⚠ Location move REFUSED: '"+e.name+"' is already a sub-location of "+e.twin.parent);if(typeof console!=="undefined")console.warn("[location] [LOCATION:"+e.name+"] refused — existing child "+e.twin.child+" would be twinned as a world node");continue;}
      fileLocation(e.name,"",R.turn,e.fromWorld);endWorld=e.name;subTouched=true;
      R.muts.push("-> "+e.name+(i<lastWorld?" (passed through)":""));
      placeCombatLeave(text,R,e.name,e.fromWorld);
    }else if(e.kind==="sub"){subTouched=true;
      if(i<lastSub||i<lastWorld){if(e.raw){var ptN=(typeof placeResolvedByMap==="function"&&placeResolvedByMap(e.rp))?e.name:e.raw;fileSubLocation(ptN,R.turn,e.world);R.muts.push("Sub (passed through): "+ptN);}continue;}/* audit A3: an earlier arrival is a passed-through place; #693: a room the party walked through is filed under its building, as the timeline named it — one node with the room it stands in (every other campaign files the raw name, as before) */
      /* #481 A1: ONE place resolver (resolvePlaceName, run in the timeline): the kind's canonicalisers, then a case/article-
         insensitive match among the world's children. A case- or article-only canonicalisation prints no arrow. */
      if(e.rp&&e.rp.via==="house"&&typeof villageHouseEnsure==="function")villageHouseEnsure(e.rp.owner,e.world);
      /* #481 A7: ONE "Sub:" line per arrival — the arrow form when the resolver changed more than case or article */
      fileSubLocation(e.name,R.turn,e.world);
      R.muts.push((e.rp&&e.name!==e.raw&&placeNameNorm(e.name)!==placeNameNorm(e.raw))?"Sub: "+e.raw+" → "+e.name+(e.rp.via==="hall"?" (the Hall)":""):"Sub: "+e.name);
    }else subTouched=true;
  }
  var end=tl.states[tl.states.length-1];
  if(endWorld!==null)worldState.world.location=endWorld;
  if(subTouched)worldState.world.sublocation=end.sub;
  if(lastLeave>lastSub)R.muts.push("Left sub-location");/* a leave with no later arrival (#6F8: a leave BEFORE an arrival is no departure from it) */
}
// ── The table-driven parser — THE sole applyMuts body since the v1.261 cutover close ───────────
/* Existing subjects file before trade checks; missing subjects wait for the reply's roster and party commits. */
function applyShopKeeper(entry,text,R,settled){
  var raw=entry.raw,at=rPlaceAtBlock(R,text,entry.off),key=(at&&at.key)?((typeof locResolve==="function")?locResolve(at.key):at.key):null;
    var node=(key&&memory.map&&memory.map.nodes)?memory.map.nodes[key]:null,leaf=key?((typeof locDisplayLeaf==="function")?locDisplayLeaf(key):key):"this place";
    var canon=raw?((typeof resolveNpcName==="function")?resolveNpcName(raw):raw):"",npc=canon?wsNpcByName(canon):null,why=null;
    if(!settled&&raw&&(!node||!npc))return false;
    if(!raw)why="no name given";
    else if(!node||typeof isShopNode!=="function"||!isShopNode(key,node))why=leaf+" is not a shop";
    else if(!npc)why="\""+raw+"\" is not on the roster (name them with [NPC:] first)";
    else if(npcIsDead(npc))why=npc.name+" is dead";
    else if(npc.partyMember)why=npc.name+" travels with the party";
    if(why){R.muts.push("⚠ Keeper refused — "+why);if(typeof console!=="undefined")console.warn("[keeper] [SHOP_KEEPER:"+raw+"] refused — "+why+" (#481 B4)");return true;}
    var written=R.shopKeeperWrites||(R.shopKeeperWrites=keyedDict()),wk;
    for(wk in written)if(locResolve(wk)===key&&written[wk]>entry.off)return true;
    written[key]=entry.off;
    if(node.keeper===npc.name)return true;
    var prev=node.keeper;node.keeper=npc.name;R.muts.push("Keeper of "+leaf+": "+npc.name+(prev?" (was "+prev+")":""));return true;
}
function applyMutsTable(text,opts){
  var R={muts:[],turn:worldState.turn};/* audit A15: R.text had no consumer anywhere */
  if(opts&&typeof opts.allowCheck==="boolean")R.allowCheck=opts.allowCheck;/* #839: honor the playerRollsDice state captured at request send */
  R.mapSource=opts&&opts.mapSource!=null?opts.mapSource:text;/* Public exit authority is checked before its known-way write. */
  R.aliasClaims=identityResponseClaims(text);R.aliasDeferred=identityDeferredAliasPlan(R.aliasClaims);
  R.departKey=(typeof currentNodeKey==="function")?currentNodeKey():null;/* #415: where the party stood BEFORE any handler moves it — the doors live there */
  R.places=(typeof placeTimeline==="function"&&worldState.world)?placeTimeline(text):null;/* #481 A4: ONE place timeline per call — its first state is departKey's place */
  R.placeAt=function(off){return R.places?placeStateAt(R.places,off):null;};
  R.itemPlan=itemStoryPlan(worldState,text);
  if(R.itemPlan)itemBatch(worldState,R.itemPlan.ops,false,{itemPayments:R.itemPlan.payments});
  R.castSet=(typeof sceneCastSet==="function")?sceneCastSet(text):null;/* #481 B1: a non-none [SCENE_CAST:] is the reply's authority on who stands where it ENDS */
  if(typeof exitBeginResponse==="function")exitBeginResponse();
  _sheetlessWarned=keyedDict();
  if(typeof guestbookBeginResponse==="function")guestbookBeginResponse();/* #173: arrivals QUEUE during the parse; the attendance snapshot commits at the post-handler seam below (amendment ③) */
  var feSnip=null;
  R.feGet=function(){if(feSnip===null){var ft=cleanTxt(text).replace(/\*You could[\s\S]*$/,"").trim();feSnip=(typeof snippetAtSentence==="function")?snippetAtSentence(ft,280):ft.slice(0,280);/* #481 C11: a sentence, never a cut word */}return feSnip;};
  // Audit #8: combatStartPositions(text) is pure over the fixed response text, but was
  // recomputed by each of the 4 combat-attribute handlers — lazy-cache it once per response,
  // the exact R.feGet pattern above.
  var csPos=null;
  R.combatStarts=function(){if(csPos===null)csPos=combatStartPositions(text);return csPos;};
  R._xpMirror=function(n){
    // #178 (owner ruling 2026-08-13): the shared [XP:] mirror is ADDITIVE with [COMPANION_XP:].
    // Every living companion receives every shared award; an individual bonus lands ON TOP.
    // The old _xpSkip supersede scan silently cost a doc-obeying GM's companion the shared
    // award (the STATE TAGS doc always said "bonus one companion earns alone" — Frizwick's
    // 14,600 XP gap was this conflict). The double-count guard is the doc's bonus-only clause,
    // not an engine skip.
    var _pi2,_shared=0,_xmParty=livingPartyCompanions();/* user ruling 2026-07-16 (AUDIT_FABLE_07_16 #6): dead companions get NOTHING — the shared [XP:] mirror skips them */
    for(_pi2=0;_pi2<_xmParty.length;_pi2++){var _pn2=_xmParty[_pi2];
      if(typeof _pn2.charSheet.xp!=="number")_pn2.charSheet.xp=0;
      _pn2.charSheet.xp+=n;_shared++;checkCompanionLevelUp(_pn2.charSheet);
    }
    if(_shared)R.muts.push("party +"+n+" XP");
  };
  R.errors=[];
  R.wasDowned=!!(worldState&&worldState.downed);/* #777 review: DOWNED_RESOLVED reads it — a heal earlier in the same reply clears the live flag */
  for(var i=0;i<TAG_TABLE.length;i++){
    if(R.itemPlan&&TAG_TABLE[i].t!=="ITEM_OP"&&ITEM_WRITER.test(TAG_TABLE[i].t))continue;
    try{
      // UA27 (v1.259): a combat-dependent tag arriving with NO active combat silently no-ops —
      // the v1.224 C1 class (premature COMBAT_END, then dropped follow-up tags). Warn loudly,
      // never block (the entry still runs — its own guards keep it a no-op). Checked per entry
      // IN ORDER, so a same-response COMBAT_START has already opened the fight by the time its
      // companion tags are checked.
      if(TAG_TABLE[i].nc&&!worldState.combat&&(text.indexOf("["+TAG_TABLE[i].t+":")>=0||text.indexOf("["+TAG_TABLE[i].t+"]")>=0)){/* #266/f55: bare forms ([ENEMY_SURRENDERS] — the GM-taught mass surrender) used to slip both tripwires */__tagNoCombatWarns++;if(!R._orphanNc)R._orphanNc=[];if(R._orphanNc.indexOf(TAG_TABLE[i].t)<0)R._orphanNc.push(TAG_TABLE[i].t);/* #225: collected per response, settled at the post-handler seam */console.warn("[tags] "+TAG_TABLE[i].t+" arrived with NO active combat — no-op (premature [COMBAT_END:] earlier? the v1.224 C1 class / UA27)");}
      var _prevCW=(typeof _companionWriteWarn==="boolean")?_companionWriteWarn:false;
      _companionWriteWarn=/^COMPANION_/.test(TAG_TABLE[i].t);
      try{TAG_TABLE[i].apply(text,R);}finally{_companionWriteWarn=_prevCW;}
    }
    catch(e){R.errors.push(TAG_TABLE[i].t+": "+(e&&e.message));console.warn("[tags] table handler "+TAG_TABLE[i].t+" threw:",e&&e.message);}
  }
  /* #591 (acceptance 2026-10-12, probe 30): the GM path's want verdicts land once every handler that can put a lost unit back has run */
  if(R.wantSettle){try{wantedSaleLand(R,text);}catch(e){R.errors.push("ITEM_LOST want settle: "+(e&&e.message));console.warn("[tags] the want settle threw:",e&&e.message);}}
  if(R.pendingShopKeepers)for(var ki=0;ki<R.pendingShopKeepers.length;ki++){
    try{applyShopKeeper(R.pendingShopKeepers[ki],text,R,true);}
    catch(e){R.errors.push("SHOP_KEEPER: "+(e&&e.message));console.warn("[tags] deferred SHOP_KEEPER threw:",e&&e.message);}
  }
  if(worldState.itemRegistry)itemRegistryAdmit(worldState);
  stampQuestCompletion();
  // #131: reconcile the clock to the GM's declared time-of-day AFTER every tag handler has run —
  // a same-response [TIME_ADVANCE:]/[REST:long] lands first, so a consistent pair no-ops via the
  // phase band and only a genuine desync gets topped up (forward-only; see clockReconcilePhase).
  if(R.timeText&&typeof clockReconcilePhase==="function"){
    var _trAdd=clockReconcilePhase(R.timeText);
    if(_trAdd>0)R.muts.push("Clock reconciled to '"+R.timeText+"' +"+_trAdd+"m → "+((typeof clockStamp==="function")?clockStamp():""));
    else if(worldState.reconcileSkip&&worldState.reconcileSkip.turn===R.turn)R.muts.push("⚠ Clock reconcile SKIPPED — '"+R.timeText+"' is "+Math.round(worldState.reconcileSkip.delta/60)+"h ahead "+(worldState.reconcileSkip.sameDay?"on the same day":"across dawn")+"; mislabel presumed, heal note queued (#142/#368)");
  }
  // #133b (the church scenario): a split member whose recorded splitLoc IS the party's current
  // node is a contradiction in terms — "split off at the place you are". Fold them back
  // deterministically and LOUDLY, after all tags land (so a same-response [LOCATION:] arrival
  // counts). Exact loc+subloc match ONLY — a world-only match is a granularity gap and goes to
  // buildSplitAudit's waived age gate instead (GM decides, never the record).
  if(typeof partySplitMembers==="function"){
    var _crj=partySplitMembers(),_crji;
    for(_crji=0;_crji<_crj.length;_crji++){
      var _crm=_crj[_crji],_crl=_crm.charSheet.splitLoc;
      /* #135: a split WRITTEN this response is a stay-behind ahead of the party's departure —
         one response of grace. If the party genuinely goes nowhere, the NEXT response's sweep
         folds them back (deterministic, no GM judgment). The church class (a record written on
         an EARLIER response) still folds right here on arrival. */
      if(R._freshSplits&&R._freshSplits[_crm.name])continue;
      var _crEff=_crl.sublocation?_crl.location+"|"+_crl.sublocation:_crl.location;/* #156B: compare EFFECTIVE nodes through the identity table — a split recorded at the current node's merged alias is the same place (the #133b co-location contract survives repairs) */
      if(locSame(_crEff,currentNodeKey())){
        /* #164 (the Frizwick t1658 class): bare==bare at a node with KNOWN interiors is a
           granularity gap, not co-location — "somewhere in Sandpoint" is not "with the party"
           when the town has a Rusty Dragon to be inside. No fold; buildSplitAudit's waived
           age gate fires the same turn and the GM decides. Interior-less nodes (a camp, the
           church) and exact Loc|Sub matches still fold — genuinely the same place. */
        if(!_crl.sublocation&&!worldState.world.sublocation&&typeof locHasInteriors==="function"&&locHasInteriors(worldState.world.location)){
          if(typeof console!=="undefined")console.info("[multiplayer] "+_crm.name+" is split at the party's own node but the node has interiors — granularity gap, audit (not auto-rejoin) decides (#164)");
          continue;
        }
        delete _crm.charSheet.splitLoc;
        if(memory.npcs[_crm.name]){memory.npcs[_crm.name].lastSeenAt=currentNodeKey();memory.npcs[_crm.name].lastSeenTurn=R.turn;memory.npcs[_crm.name].lastSeenSrc="arrive";/* #175bR; #194 sourced */}
        /* #164: the fold's NARRATIVE half — stamp the reunion so buildReunionNote demands the
           story acknowledge it next turn (the silent-materialize class). One stamp per response;
           multiple folds append names. */
        if(!worldState.pendingReunion||worldState.pendingReunion.turn!==R.turn)worldState.pendingReunion={names:[],node:currentNodeKey(),turn:R.turn};
        if(worldState.pendingReunion.names.indexOf(_crm.name)<0)worldState.pendingReunion.names.push(_crm.name);
        R.muts.push(_crm.name+" rejoins the party (the split record pointed at the party's own location)");
        if(typeof showToast==="function")showToast("⇠ "+_crm.name+" rejoins the party");/* #189: the auto-fold is the transition most likely to pass unnoticed */
        if(typeof console!=="undefined")console.warn("[multiplayer] auto-rejoined "+_crm.name+" — splitLoc matched the party's current node exactly (#133b co-location)");
        if(typeof guestbookStamp==="function")guestbookStamp(currentNodeKey(),_crm.name,R.turn,"arrive");/* #173: the fold IS an arrival — they are physically here now (#194: sourced) */
      }
    }
  }
  // #260: the DEFERRED location combat-clear settles. The [LOCATION:] handler held its clear so
  // this response's outcome tags could reach the fight they describe (table order made that
  // impossible in-handler). If a close already landed (COMBAT_END, or all-foes-down auto-close),
  // there is nothing left to do; otherwise the fight ends the way the original clear ended it —
  // loudly — sparing any foe a same-response [COMBAT_START:] introduced (they are the NEW fight,
  // the #258 pattern; their tracker survives the old fight's teardown).
  if(R._deferCombatClear&&worldState.combat){
    var _dcStarts=R.combatStarts(),_dcNew={},_dcq;
    for(_dcq=0;_dcq<_dcStarts.length;_dcq++)_dcNew[String(_dcStarts[_dcq].name||"").toLowerCase()]=1;
    var _dcKeep=[],_dcRest=[],_dcf,_dcFoes=worldState.combat.foes||[];
    for(_dcf=0;_dcf<_dcFoes.length;_dcf++){
      if(_dcNew[String(_dcFoes[_dcf].name||"").toLowerCase()])_dcKeep.push(_dcFoes[_dcf]);
      else _dcRest.push(_dcFoes[_dcf]);
    }
    var _dcStale=_dcRest.map(function(f){return f.name;}).join(", ")||"?";
    worldState.combat.foes=_dcRest;
    propagateSlainFoes(R);/* B3: the old fight's slain still get their durable stamp */
    if(_dcKeep.length){
      worldState.combat={round:1,engaged:null,foes:_dcKeep,node:(typeof currentNodeKey==="function"?locResolve(currentNodeKey()):null)};
    }else{
      worldState.combat=null;
      R.muts.push("Combat ended (left the area)");
      if(typeof console!=="undefined")console.warn("[combat] auto-cleared stale combat ("+_dcStale+") on move to "+R._deferCombatClear.to+" — GM emitted no [COMBAT_END:] (#260 deferred)");
    }
  }
  // #265① (Fable f1): the DEFERRED bornArc stamp — after every ARC_COMPLETE/ACT_COMPLETE has
  // settled, a quest born this response is stamped with the arc that NOW stands. Same-response
  // "close the arc, offer the sequel" — a natural transition beat — used to bind the sequel to
  // the corpse. Re-checked emergent here (cheap, and the spine set is transition-independent);
  // ambiguity (parallel act, act boundary with no successor) stays unstamped = immune.
  if(R._newQuests&&R._newQuests.length&&typeof questIsEmergent==="function"&&typeof currentArcTitle==="function"){
    var _nqArc=currentArcTitle(),_nqi,_nqj;
    if(_nqArc)for(_nqi=0;_nqi<R._newQuests.length;_nqi++){
      for(_nqj=0;_nqj<worldState.questLog.length;_nqj++){
        var _nqRow=worldState.questLog[_nqj];
        if(_nqRow.title===R._newQuests[_nqi]&&!_nqRow.bornArc){_nqRow.bornArc=_nqArc;break;}/* the emergent gate lives at QUEUE time — one gate, not two half-gates a mutation can slip between */
      }
    }
  }
  // #173: the guestbook arrival commit — THE post-handler attendance seam (pinned amendment ③).
  // [LOCATION:] runs before [PARTY_SPLIT:] in TABLE order regardless of textual order, so "who
  // was actually along" can only be read after every split/rejoin (including the #133b auto-fold
  // above) has settled. fileLocation/fileSubLocation only QUEUE arrivals; this drain stamps the
  // hero + every living UNSPLIT party member at each queued node. Split members' own arrivals
  // are stamped directly by the PARTY_SPLIT handler — the one writer with settled knowledge.
  /* #481 B2: the cast's left-out companions get no arrival stamp (loud), and ONE ask for [PARTY_SPLIT:] — no re-arm for the same
     set within PRESENCE_AUDIT_TURNS (castOmitLast). The GM decides; the engine never splits. */
  var _omit=(typeof castOmittedCompanions==="function")?castOmittedCompanions(R):null;
  var _held=(typeof guestbookCommitArrivals==="function")?guestbookCommitArrivals(_omit?_omit.set:null):[];
  if(_held&&_held.length)R.muts.push("⚠ Cast omits "+_held.join(", ")+" — arrival not stamped");
  if(_omit){var _ok=_omit.names.slice().sort().join("|"),_ol=worldState.castOmitLast;
    if(!_ol||_ol.key!==_ok||R.turn-_ol.turn>=PRESENCE_AUDIT_TURNS){worldState.castOmitPing={turn:R.turn,names:_omit.names.slice(0,6)};worldState.castOmitLast={key:_ok,turn:R.turn};}}
  /* #415: the narrated doors resolve here, after every arrival has settled — the resolver reads the DEPARTURE node
     (R.departKey) because the SUBLOCATION/LOCATION handlers overwrote the party's position before their filers ran. */
  if(typeof resolveExitsAfterMove==="function")resolveExitsAfterMove(R);
  /* audit A9: a CHAINED tag tail ("[NAME:a|b]|c|d]") is parsed only by WARES (#6 F11); every other family lost the tail
     while cleanTxt's warn claimed "the parser filed it". The display strip stays; the mutation log now records what was
     ignored, so the loss is attributable on the player's channel too. */
  var _tails=text.match(/\[([A-Z][A-Z_]+):[^\]]*\]\|[^\[\]\n|]{1,120}\|[^\[\]\n]{0,240}\]/g)||[],_ti;
  for(_ti=0;_ti<_tails.length;_ti++){var _tn=(_tails[_ti].match(/^\[([A-Z][A-Z_]+):/)||[])[1];if(_tn==="WARES")continue;var _tt=_tails[_ti].slice(_tails[_ti].indexOf("]")+1);
    R.muts.push("⚠ chained ["+_tn+":] tail ignored — one body per tag: "+_tt.slice(0,60));if(typeof console!=="undefined")console.warn("[tags] chained "+_tn+" tail NOT parsed (only [WARES:] chains are filed): "+_tt.slice(0,80));}
  // #194: the DERIVED-PRESENCE pass — same amendment-③ discipline as the arrival drain above:
  // [SAY:] speakers, combat-named rostered NPCs, and [SCENE_CAST:] members commit presence only
  // after every split/rejoin/fold has settled, so the #137 guard reads settled records and each
  // observation lands at the effective node. Tags only, never prose; refuse-and-warn, never
  // create. This is the recall floor that replaced the [NPC:] mention stamp.
  if(typeof derivePresenceFromResponse==="function")derivePresenceFromResponse(text,R);
  downedObserve(text,R);/* #300: unresolved downed turns count here; the engine rules the death at DOWNED_MAX_TURNS; fallen MP companions park */
  // #225: the orphan-combat settle. Combat-scoped tags no-opped against a null tracker this
  // response (collected at the UA27 warn site above) and combat is STILL closed after every
  // handler ran — a same-response [COMBAT_START:] would have opened it before its companions
  // were checked (table order) and nothing would be collected. The field shape (t2228-2231,
  // the Bronze Bell Warden): [COMBAT_END:fled], then FOUR turns of ghost fight, every blow a
  // console-only no-op while the GM narrated an hp bar that existed nowhere. One toast per gap
  // (not per response — a stubborn model re-orphans every turn), and the note builder delivers
  // the recovery next turn.
  if(R._orphanNc&&R._orphanNc.length&&!worldState.combat){
    var _ocPrior=worldState.orphanCombat;
    if(_ocPrior&&!_ocPrior.delivered){var _oi;for(_oi=0;_oi<R._orphanNc.length;_oi++)if(_ocPrior.tags.indexOf(R._orphanNc[_oi])<0)_ocPrior.tags.push(R._orphanNc[_oi]);_ocPrior.turn=R.turn;}
    else{
      worldState.orphanCombat={turn:R.turn,tags:R._orphanNc.slice()};
      if(typeof showToast==="function")showToast("\u2694 The story kept fighting after the tracker closed \u2014 those blows were not recorded. Asking the GM to re-open the encounter.",8000);
    }
    R.muts.push("\u26a0 combat tags with no open encounter: "+R._orphanNc.join(", "));
  }
  // #214②: stamp combat-tag ACTIVITY on the open encounter. One place, measuring exactly what
  // buildCombatStaleNudge asks about — did the GM tag this fight at all — rather than a prose
  // scan for "the fight is over", which is the non-deterministic instrument #175b rejected.
  if(worldState.combat&&/\[(?:COMBAT_START|COMBAT_ROUND|COMBAT_STATS|COMBAT_IMMUNE|COMBAT_RESIST|COMBAT_VULN|ENEMY_HP|ENEMY_SLAIN|ENEMY_SURRENDERS):/.test(text))worldState.combat.lastTouch=R.turn;
  // #129: deterministic expiry for schedule entries the GM never resolved — runs on every real
  // turn so a rest/TIME_ADVANCE that jumps past SCHEDULE_EXPIRE_MIN retires the entry that same
  // response. Loudness (warn/toast/archive) lives in the sweep; the muts line makes it visible
  // in the system message like every other state change.
  var _swExp=scheduleSweepExpired(),_swi;
  for(_swi=0;_swi<_swExp.length;_swi++)R.muts.push("Event expired unresolved: "+_swExp[_swi].label);
  /* #481 E5: the words a lone [SOUNDSCAPE:] lost (the SOUNDSCAPE handler above) — said here, after every handler, so the line never
     displaces an earlier label from the provenance ring's first ten. Four words at most, each cut at 24 characters. */
  if(R.audioDropped&&R.audioDropped.length){var _adw=R.audioDropped.slice(0,4).map(function(x){return String(x).slice(0,24);});
    R.muts.push("⚠ Ambience: left out "+_adw.join(", ")+(R.audioDropped.length>4?" +"+(R.audioDropped.length-4)+" more":"")+" — not "+(R.audioDropped.length>1?"sound words":"a sound word")+" the engine knows");}
  identityFinishAliasProposals(R);
  if(!(opts&&opts.deferCommit)){
    mutsSummaryEmit(R);
    syncUI();saveAll();
  }
  delete R.mapSource;/* Original source is parser-private; mutation results expose public labels only. */
  return R;
}
// (v1.261: the shadow/parity machinery that lived here — __tagCloneWS, __tagShadowRun,
// __tagDeepDiff, __tagShadowDiff and their counters — was deleted with the legacy parser.
// The two surviving counters/tripwires below are independent of it.)
var __tagNoCombatWarns=0; // UA27: count of combat-tag-without-combat warns (testable, page-inspectable)
// Unknown-tag detector: any [NAME:...] whose NAME isn't in the strip registry is either a GM
// invention or a vocabulary gap — both worth a loud line (the phantom-tag class, inverted).
var __TAG_KNOWN=null;
function __tagUnknownScan(text){
  if(!__TAG_KNOWN){__TAG_KNOWN={};var i;for(i=0;i<TAG_STRIP_NAMES.length;i++)__TAG_KNOWN[TAG_STRIP_NAMES[i]]=1;for(i=0;i<TAG_STRIP_BARE.length;i++)__TAG_KNOWN[TAG_STRIP_BARE[i]]=1;}
  var ms=text.match(/\[([A-Z][A-Z_]{1,}):/g)||[],seen=keyedDict(),i;
  for(i=0;i<ms.length;i++){var nm=ms[i].slice(1,-1);if(__TAG_KNOWN[nm]||seen[nm])continue;seen[nm]=1;
    console.warn("[tags] UNKNOWN tag ["+nm+":…] in GM response — not parsed, not stripped (vocabulary gap or GM invention)");}
}
