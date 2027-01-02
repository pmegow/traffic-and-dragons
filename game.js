/* #481 C11 (audit 2026-09-29, Fable-approved): the party STANDS at the start place, so it is visited from turn 0. A village
   or blueprint that minted the node first left visits 0, and every turn's prompt said "KNOWN OF (not yet visited): The
   Village" beside "Location: The Village". A missing node is minted as before (audit E15). */
function startNodeStamp(){
  if(!memory||!memory.map||!worldState||!worldState.world||!worldState.world.location)return;
  var k=worldState.world.location,n=memory.map.nodes[k];
  if(!n){memory.map.nodes[k]=newMapNode(0,null,{visits:1});return;}
  if(!(n.visits>0))n.visits=1;if(n.firstVisit==null)n.firstVisit=0;
}
function startGame(char,toneName,toneVoice,authorId){
  // Ensure all v10 character fields are initialised
  if(!char.gender)char.gender="M";
  if(typeof TTS!=="undefined"&&TTS.assignCharacterVoices)TTS.assignCharacterVoices(char);
  ensureV10Arrays(char);/* #428: ONE helper for the v10 arrays — shared with the library adopters (hoisted; defined beside them) */
  // Mint a campaign id if none is active (audit E13): the normal wizard path never called
  // setActiveCampId, so a first-ever campaign had campId null for its whole first session —
  // updateCampMeta/snapshotActiveCamp both no-op on a null id, so it was never listed or
  // snapshotted and "New Game" deleted it with no save. The import/campNew paths already mint one.
  var _aid=getActiveCampId();if(!_aid||campaignIdOccupied(_aid))setActiveCampId(newCampaignId());/* E13b: never inherit an OCCUPIED id — a new campaign is a new campaign */
  campaignEpochBump();/* audit X: a new game is another state, even when it takes the id that was active */
  worldState={ver:SAVE_VER,campId:getActiveCampId(),campName:char._campName||char.name,legacyCharsUsed:[],pendingLegacy:null,character:char,world:{location:char._startLoc||"The Crossroads of Ashenveil",region:"The Blighted Reach",time:"dusk",weather:"cold wind carrying ash",threat:"low",sublocation:null},tone:{name:toneName||"Sword and Sorcery",voice:toneVoice||""},npcs:[],questLog:[],eventHistory:[],combat:null,turn:0,transcript:[],actStartTurn:0,nameGate:1,clock:{min:12*MIN_PER_HOUR,schedule:[]}};/* #786: nameGate - a character is called by a description until the story gives the name *//* #73: new campaigns open at the declared dusk; rendered time derives from this scalar */
  /* #354: the preset carries the opening hour — the clock is engine-owned, so the preset sets it (never the GM) */
  if(typeof char._startHour==="number"){worldState.clock={min:startClockMin(char._startHour),schedule:[]};worldState.world.time=clockHourLabel(char._startHour);}
  delete worldState.character._startLoc;delete worldState.character._campName;delete worldState.character._startHour;
  sheetAdmit(char,{door:"new game hero",mode:"cross",detach:false,rel:null,typed:true});/* #599 (b): the hero's own admission in place; typed — the wizard's prose is the player's, never clamped (review (b) 1) — an imported hero's item canon travels in (#81b), the last campaign's scene stays there (#481 C5); a refusal cannot happen here (the preview and the wizard gated the sheet) and would only skip the heals */
  if(arguments.length>=4){worldState.proseAuthor=authorId||"";proseAuthor=authorId||"";store.set(PROSE_K,authorId||"");}
  sessionLog=[];memory=blankMemory();lastAction=null;// don't let the previous campaign's last action leak into this one's Retry (audit E83)
  // Add any companions selected during character creation
  var ci;for(ci=0;ci<pendingCompanions.length;ci++){
    var comp=pendingCompanions[ci];if(!sheetAdmit(comp,{door:"companion "+comp.name,mode:"cross",exclude:[],rel:comp.name,detach:false}).ok)continue;/* #599 (b): ONE admission in place (the wizard holds the object): version, identity, stores, the heals, the scene cross (#481 C5), the item canon */
    if(typeof TTS!=="undefined"&&TTS.assignCharacterVoices)TTS.assignCharacterVoices(comp);
    worldState.npcs.push({name:comp.name,status:"ally",rel:"companion",met:0,partyMember:true,pronouns:pronounsForGender(comp.gender),portrait:null,charSheet:comp}); // portrait rides on charSheet only (#3 dedupe)
    memory.npcs[comp.name]={attitude:"ally",knowledge:[],events:[],partyMember:true,pronouns:pronounsForGender(comp.gender)};
    npcLinkUpsert(char.name,comp.name,"companions");
  }
  pendingCompanions=[];
  relationshipMigrateWorld();/* #168 W7: imported player/companion sheets enter through the same lossless axis adapter. */
  // Apply blueprint if one was loaded (.blueprint file)
  var _moduleMap=null;/* #806: the map the module carries, read before the blueprint is consumed. No model is called and nothing here can fail Begin (module-map-play.js) */
  if(pendingBlueprint){
    if(typeof moduleMapAdmit==="function")_moduleMap=moduleMapAdmit(pendingBlueprint);
    applyBlueprint(pendingBlueprint);
    pendingBlueprint=null;
    if(_moduleMap&&_moduleMap.ok){try{moduleMapFileInside(_moduleMap.store);}catch(_mme){_moduleMap={ok:false,reason:"what lies inside what could not be filed ("+((_mme&&_mme.message)||_mme)+")"};}}/* before the start is stamped: the module may start inside another place */
  }
  // Seed a map node for the STARTING location (audit E15) — nodes are otherwise created only on
  // travel, so first-visit [LOCATION_DESC/SIZE/ITEM] and NPC last-seen stamps at the opening
  // location were silently dropped (fileLocationDesc/etc. early-return with no node).
  startNodeStamp();/* #481 C11: visited from turn 0 even when a village or blueprint minted the node first */
  itemRegistryAdmit(worldState,memory);
  /* Public geography exists before the first save and opening; private generated recipes never seed a new game. */
  try{atlasCreate(null,{knowledge:true});atlasFollow();}
  catch(_ae){delete worldState.atlas;atlasProblem("starting the public map",_ae);}
  if(typeof moduleMapInstall==="function")moduleMapInstall(_moduleMap);/* #806: the admitted map is attached to the public map just made. With none to attach to, or a map that was refused, it says so and the campaign plays story-led */
  seatRecordPeopleFromLibrary();/* #623: the hero's own people, from their library sheets, before the opening is written */
  if(typeof guestbookSeedStart==="function")guestbookSeedStart();/* #173: the creation-time party stands at the opening node — turn-0 provenance (runs even when a blueprint pre-seeded the node: the party is there either way) */
  if(typeof namesBegin==="function")namesBegin();/* #786: a backstory bond is someone the hero knows by name */
  saveAll();showGame();syncUI();initAbilities();initSpells();
  if(typeof takeCheckpoint==="function")takeCheckpoint("campaign start");/* #300: the campaign start is the first camp — a hero who dies before ever resting has somewhere to wake */
  addMsg("system",char.name+" the "+char.cls+" enters the world.");
  if(typeof initCampaignFolderForGame==="function")initCampaignFolderForGame();
  // Busy-gate the whole startup (audit E22): skeleton generation is async and the game screen is
  // already shown with a live input, so without this a typed action could interleave with the
  // skeleton call and beginAdventure. beginAdventure clears busy when the opening scene lands.
  busy=true;var _sbtn=document.getElementById("sendbtn");if(_sbtn)_sbtn.disabled=true;
  if(worldState.skeleton){
    // Blueprint provided a skeleton — skip generation, go straight to the adventure
    beginAdventure();
  }else if(!kindDef().skeleton){
    /* #6: a kind with no spine (the village) never forges one. If the kind populates from the library, the residents
       move in BEFORE the opening scene so the GM's first turn sees them; the shell is DOM (ui-browsers.js) and takes
       a continuation, so a signed-out player still gets the opening — with a loud toast that the village is empty. */
    if(kindDef().populateFromLibrary&&typeof populateVillageFromLibrary==="function")populateVillageFromLibrary(beginAdventure);else beginAdventure();
  }else{
    // Generate the campaign skeleton, then open the adventure. If skeleton generation fails
    // (network, parse, bad provider), log it and start anyway — the game works without one.
    /* #426 (owner ruling 2026-09-20): when the hero has no written backstory, ask the player for their stake first —
       a modal at Begin; blank means the generator decides under the #425 guards. A DOM-less host forges straight away. */
    var _forge=function(){
      var _skMsg=addMsg("thinking","Forging the campaign...");
      generateSkeleton(function(tx){try{setThinking(_skMsg,tx);}catch(_e){}}).then(function(){_skMsg.remove();beginAdventure();}).catch(function(e){_skMsg.remove();var reason=e&&e.message?e.message:"unknown error";showToast("Skeleton failed ("+reason+") — playing freeform",6000);if(typeof console!=="undefined")console.warn("[skeleton] "+reason);if(typeof reportError==="function")reportError("skeleton",reason,((e&&e.stack)||"")+(e&&e.skeletonEvidence?"\n--- B43 drafts ---\n"+skeletonEvidenceText(e.skeletonEvidence):""));/* B43: the drafts ride the report (#16c) */beginAdventure();});
    };
    if(typeof showStakeModal==="function"&&stakeAskWanted(worldState.character))showStakeModal(_forge);else _forge();
  }
}
/* #708 (owner 2026-11-07): THE START'S KIND IS ASKED OF THE STORY. Begin marked the start's kind pending (atlasStartMark);
   here, before the opening is written, ONE short call over the blueprint's description and the premise answers whether the
   start is a settlement (and its size), open country, or a place inside a named settlement — and the follow draws it so
   (atlas.js ▸ #708). Nothing to ask when the start is on the map by its own name (the mark is dropped) or nothing is
   pending. A failed or unreadable answer is written as unknown WITH its reason: the follow refuses the start with it and
   offers the tap — never a guessed village. Never throws; statusFn(text) says the wait, statusFn(null) ends it. */
async function atlasClassifyStart(statusFn){
  var A=(typeof atlasLive==="function")?atlasLive():null,p,key,hint,ask,text,parsed,why=null;
  if(!A||atlasKnowledgeActive())return null;
  p=atlasPointer();if(!p)return null;
  key=atlasWorldKey(p);hint=atlasKindHint(A,key);
  if(!hint||hint.kind!=="pending")return null;
  atlasFollow();
  if(!(A.off&&!A.off.within&&A.off.absent)){atlasKindDrop(A,key);return null;}/* on the map by its own name (or twice-borne): nothing to ask */
  try{
    if(statusFn)statusFn("The map asks the story what kind of place "+p.world+" is...");
    ask=atlasStartAsk(atlasStartContext());
    text=await callGM(ask.user,ask.system,ATLAS_START_MAX_TOKENS,null,{noHistory:true,kind:"atlas"});
    parsed=atlasStartParse(text);
    if(parsed){parsed.by="model";atlasKindSet(A,key,parsed);}
    else why="the model's answer could not be read ("+String(text==null?"":text).replace(/\s+/g," ").trim().slice(0,80)+")";
  }catch(e){why="asking the story failed ("+((e&&e.message)?e.message:String(e))+")";}
  finally{if(statusFn)statusFn(null);}
  if(why){atlasKindSet(A,key,{kind:"unknown",why:why,by:"model"});atlasSay("info","the start's kind: "+why);}
  A.ptr=null;atlasFollow();/* the follow now draws what the story said, or refuses with the reason */
  return atlasKindHint(A,key);
}
// Model escalation for engine utility calls (skeleton since v1.2xx, suggestions since v1.249):
// the "Allow model upgrade for complex tasks" toggle gates it; every provider declares its own
// upgradeModel. Null = use the session model.
function upgradeModelFor(){
  var prov=(typeof PROVIDERS!=="undefined"&&PROVIDERS[activeProvider])||null;
  return(prov&&typeof allowModelUpgrade!=="undefined"&&allowModelUpgrade&&prov.upgradeModel)?prov.upgradeModel:null;
}
// #912 (3B): per-provider fast model for Player-Eyes-Only suggestions (gemini-3.8-flash, gpt-5.6-luna;
// null on Anthropic so Claude stays on its active model — never Haiku).
function fastModelFor(){
  var prov=(typeof PROVIDERS!=="undefined"&&PROVIDERS[activeProvider])||null;
  return(prov&&typeof prov.fastModel==="string"&&prov.fastModel)?prov.fastModel:null;
}
// UA38 ②③ + UA39 ①: the suggestion call was scene-starved — head-sliced prose, no geography,
// spell NAMES without canon — so it invented a lockable exit (t333) and recommended a cross-town
// Message, a 120ft cantrip (t355). A tapped suggestion becomes player INTENT the GM then tends
// to oblige, so a hallucinating side model is a drift injection vector. Three pure, engine-tested
// helpers close the gaps: canon-annotated spell list, canonical location line, scene TAIL slice.
// ── Suggestion context (v1.288): the UN-STARVED call ──────────────────────────────────────────
// History: the buttons were split out of the narrative at v1.110 (#14) to protect prose voice and
// kill the [ACTIONS:] parsing pain — but the split STARVED the call: a 200-token hand-written
// prompt + a scene tail, no canon. Every fence since (v1.245 canon-annotated spell list + geo
// line + tail slice, v1.249 model escalation) hand-fed back a FRACTION of the lost context, and
// Sonnet still produced the t580 "Send a Message to someone who knows Thassilonian lore" button
// with Message's 120ft canon sitting in its prompt. Fix the cause, not the symptom: the call now
// reuses the main turn's FULL buildSysPrompt() — stable half BYTE-IDENTICAL so it rides the
// turn's still-warm prompt cache at the 0.1x read rate (a perturbed stable kills every cache hit
// SILENTLY; engine-tested), with a SUGGESTION MODE block appended to the VOLATILE half only
// (block 2 is never cached, and the JSON-output instruction must land AFTER the STYLE prose
// directive or the two formats fight). Runs on the ACTIVE gameplay model — caches are
// model-scoped, so the old upgradeModelFor() escalation would forfeit the cache read, and the
// v1.238 money test proves Sonnet-WITH-canon refuses exactly what Sonnet-starved suggested.
// ⚠ USER FLAG (2026-07-12): this must not affect narrative voice/content at all (the call is
// read-only — never writes sessionLog/transcript, never feeds the GM's prompt), but the user
// asked for a watch marker: if voice, cost, or cache health ever seems off, suspect THIS change
// first (Usage modal → actions In/call + prompt-cache health are the instruments).
var SUGGESTION_MODE_BLOCK="\n\n=== SUGGESTION MODE — THIS CALL ONLY ===\n"
 +"You are NOT narrating a turn. Based on the RECENT SCENES in the user message and everything above (the character sheet, canonical spell rules, geography, and NPC list), suggest exactly 3 short actions the player could take next.\n"
 +"Suggest only actions involving people, objects, and exits explicitly present in the scene or the location description — NEVER invent doors, exits, items, or people the narration has not mentioned.\n"
 +"Never suggest casting a spell or using an ability this character does not have, and never suggest a cast that exceeds a spell's canonical range or targets: a target in another building, street, or district — or anyone not present in the scene or whose current location is unknown — is OUT OF RANGE for a short-range spell.\n"
 +"A spell is a spice, not a default: at most ONE of the 3 suggestions may involve casting a spell or using a named ability — the other two must be mundane actions (move, hide, wait, talk, search, signal by hand).\n"
 +"Legal kinds you rarely offer and should when the scene supports them: buying or selling (when FOR SALE HERE / WANTED HERE lists something), resting or making camp, using a carried item from the inventory, and accepting an offered quest.\n"
 +"Suggest only people, places, and facts the story has already surfaced on screen. The campaign outline's unrevealed names and plans are SPOILERS — never put one in a suggestion, no matter what the background material says about them.\n"
 +"Ignore the STYLE directive for this call. FIRST take stock: list who and what is ACTUALLY present in the scene right now — the people, creatures, and objects the narration has placed there. Then write the 3 actions, each referencing ONLY entities from that list or plain surroundings. A person or thing the narration has not placed in the scene (a driver, a guard, a shopkeep) does not exist — never aim an action at one.\n"
 +"Output ONLY one valid JSON object, no prose, no markdown, no backticks: {\"present\":\"one line listing who and what is in the scene\",\"actions\":[\"...\",\"...\",\"...\"]} — exactly 3 actions, each under 10 words.";/* #141: the present field IS the checking space t833 proved the instant-JSON call lacks — the driverless-cart phantom (field 2026-08-07) */
// #283 (Sol brief 35②): the ask half of the suggestion call, ONE constant so the user message can
// never again fight the mode block over the output shape — it used to demand "a JSON array of 3
// strings" (the HIGHEST-authority channel) against the block's {present, actions} object, the
// tolerant parser hid the conflict, and the #141 forced checking space silently vanished.
var SUGGESTION_ASK="Suggest exactly 3 short actions the player could take next. FIRST take stock of who and what is actually present, then write the actions. Output ONLY one valid JSON object: {\"present\":\"one line listing who and what is in the scene\",\"actions\":[\"...\",\"...\",\"...\"]} — exactly 3 actions, each under 10 words, no prose, no markdown, no backticks.";
// t833 (2026-07-18) — the recurring Message-cantrip class (t355 cross-town range → t580 unlocated
// target → t833 casting while INVISIBLE + an invented back exit). The un-starve (v1.288) put every
// fact and fence in the prompt, and the reconstruction of the t833 call verified all of it present
// and ordered — yet the model, forced to emit instant JSON with no checking space, still lets the
// "clever rogue cantrip" prior win in every stealth scene; each incident just found the fence's
// next uncovered face. So stop enumerating sins and feed the checker what it never had:
// ① its own concealment state as explicit DATA with the consequence spelled out (the sheet said
//   "Conditions: Invisible" but the model had to INFER "casting ends it" — it never did), and
// ② the previous button set, so spell-fixation (2 of 3 buttons pushing Message) meets direct
//   counter-pressure instead of none.
// Both are VOLATILE-half appends in suggestion mode only — the stable half stays byte-identical
// (cache prefix) and gameplay turns are untouched.
function suggestionTacticalLine(){
  var c=(typeof activePlayer==="function"?activePlayer():null)||(worldState&&worldState.character)||null;
  var conds=(c&&c.conditions)||[],i;
  for(i=0;i<conds.length;i++){
    if(/invisib|hidden|conceal|disguis|stealth/i.test(conds[i].name||"")){
      return "\nCONCEALMENT CHECK: "+((c&&c.name)||"the player")+" is currently "+conds[i].name
        +(conds[i].duration?" ("+conds[i].duration+")":"")
        +". Casting ANY spell, attacking, or speaking reveals them and can end the effect. Do not suggest an action that breaks concealment unless its payoff is clearly worth being revealed, and make that trade explicit in the wording.";
    }
  }
  return "";
}
function suggestionVarietyLine(prev){
  if(!prev||!prev.length)return "";
  return "\nPREVIOUS SUGGESTIONS (do not repeat any of them, and do not lean on the same spell again): "+prev.join(" | ");
}
function buildSuggestionSys(prevActs){
  /* audit B4: buildSysPrompt is not pure (a second RAG pass, sceneRefsEnsure, a retcon-pin expiry) and its result was
     discarded on every ordinary turn since #304 — it is built ONLY on the no-capture fallback now (below). */
  var cap=(typeof lastTurnSys==="function")?lastTurnSys():null;
  var useCap=!!(cap&&cap.volatile&&Date.now()-cap.at<5*60*1000);
  var s=useCap?null:buildSysPrompt();
  // Mirror callGM's gameplay-turn reinforce append (same resolveReinforce, same inputs): the
  // cache is a PREFIX match, so the suggestion call's stable must be byte-identical to what the
  // main turn actually sent — which includes the model-conditional reinforce on weak models.
  var prov=PROVIDERS[activeProvider]||PROVIDERS.anthropic;
  var model=providerModels[activeProvider]||prov.defaultModel;
  var rf=resolveReinforce(prov,model);
  // TODO #1 P3 (D4): per-PC POV — in a multi-PC round the suggestions are for the sub-turn PC,
  // drawn from THEIR sheet. VOLATILE-only append (after the mode block, so the JSON-output
  // instruction still wins the format fight); the stable half must stay byte-identical to the
  // main turn's or every cache hit dies (engine-tested). Single-player: zero change.
  var mpPov="";
  if(typeof playerCount==="function"&&playerCount()>1){
    var _sp=activePlayer();
    if(_sp&&_sp.name){
      mpPov="\nMULTIPLAYER SUB-TURN: suggest actions for "+_sp.name+" SPECIFICALLY — the party member whose turn it is (their sheet is in the context above; if they are the main character sheet, use that). Only actions "+_sp.name+" can take with THEIR OWN abilities, spells, and items — never another party member's.";
      /* P5: a split PC's options must be scene-local to THEIR thread, not the party's */
      var _spLoc=pcEffectiveLoc(_sp);
      if(_spLoc.location)mpPov+=" "+_sp.name+" is currently at "+_spLoc.location+(_spLoc.sublocation?" ("+_spLoc.sublocation+")":"")+(_sp.splitLoc?" — SPLIT OFF from the party; suggest only actions available there.":".");
    }
  }
  /* #304 C: the suggestion call sends the TURN's volatile byte-for-byte (captured in callGM) so the
     second breakpoint reads at 0.1×; the mode block and its appends ride in `extra`, a third uncached
     block. The buttons still see the outcome — the GM's own last response is in the history pairs. */
  return {stable:useCap?cap.stable:s.stable+(rf||""),volatile:useCap?cap.volatile:s.volatile,extra:SUGGESTION_MODE_BLOCK+suggestionTacticalLine()+suggestionVarietyLine(prevActs)+mpPov};
}
// #305 ② / #912: the FOURTH button — engine-authored from state, no token. Priority: rest when wounded
// (never mid-fight) → use a carried consumable with defined canon → village rung → buy when a want is on
// the table and there is coin (never mid-fight) → the periodic wildcard. Null when nothing applies.
// #912 (owner 2027-01-01): the `accept` rung ("Accept the offer: <title>.") is RETIRED — offered quests live
// in the Quest Journal, and real in-scene offers are handled naturally by the Player-Eyes-Only suggestions.
function engineFourthAction(){
  if(!worldState||!worldState.character)return null;
  var c=worldState.character,i;
  /* #501 (owner ruling 2026-10-01): the counter is reached from the narration's own Shop button (syncShopButton), so this
     slot is the ladder's again in a shop. The #496 "Shop at <place>." rung is withdrawn: it was written once per turn and
     stored, so a reload repainted the old words. */
  if(!worldState.combat&&typeof c.hp==="number"&&typeof c.maxHp==="number"&&c.hp<c.maxHp/2)return {kind:"rest",text:"Rest and recover — you are badly hurt."};
  /* #364: the ending offer no longer rides this button — it lives in File ▸ Write the ending… (endingMenuVisible) and the journal; the beat slot is the ladder's again */
  /* #305c (owner field report 2026-09-11, Silas Morne t110): "Use your Vial of distilled panic" held the button for twenty-plus
     turns — the rung offered the FIRST consumable with any defined effect whenever the hero was hurt at all, a fear vial for a
     bruise, and outranked the quest, the buy, the montage and the wildcard while it did. The effect must ANSWER THE NEED —
     healing words when wounded, the named condition when afflicted — and matching candidates rotate by turn (pure over the
     turn number, no new state) so two potions take turns instead of the first always winning. */
  var wounded=typeof c.hp==="number"&&c.hp<c.maxHp,conds=c.conditions||[];
  if((wounded||conds.length>0)&&typeof itemLookup==="function"){var cands=[],_es=invEntries(c.inventory||[]);/* #599 (b4): read through the module */for(i=0;i<_es.length;i++){var it=_es[i].name,e=itemLookup(it);if(e&&e.category==="consumable"&&e.effect&&e.effect!=="N/A"&&consumableAnswersNeed(e.effect,wounded,conds))cands.push(it);}
    if(cands.length){var pick=cands[(worldState.turn||0)%cands.length];return {kind:"use",text:"Use your "+pick+"."};}}
  /* #6 D1: the village rung (a resident call or a commons look-in). It takes turns with nothing: the village's buy and sell
     rungs are retired (#496), their choices are inside the counter. */
  if(typeof kindDef==="function"&&kindDef().villageRung){
    if(typeof montageDue==="function"&&montageDue()&&!kindDef().montage&&typeof console!=="undefined")console.info("[village] montage would be due at t"+worldState.turn+" — off in v1 for the village kind, logged for the measure");/* #6 phase B: the measure survives the rung */
    var _vr=villageRung();if(_vr)return _vr;
  }
  /* The buy rung — a kind WITHOUT a counter only (the adventure), never during combat (#912). A tradeOnlyInShops kind trades through the counter: its
     "Buy the X (price) from Y." and "Sell your X to Y" rungs (#6 F6, #481 D4) were retired by #496, their choices are inside it. */
  var _tk=(typeof kindDef==="function")?kindDef():null;
  if(!worldState.combat&&!(_tk&&_tk.tradeOnlyInShops)&&(c.coin||0)>0&&memory&&memory.map&&worldState.world&&worldState.world.location){
    var key=worldState.world.location;if(typeof locResolve==="function")key=locResolve(key);var node=memory.map.nodes[key];var live=(node&&typeof waresOfferedHere==="function")?waresOfferedHere(node,buildSceneManifest().local):[];/* a seller or their shop must be IN the scene (2026-09-03); #392: the SCENE, not the town */var _ab=firstWareNotHeld(live,c.inventory);/* #492: never the item just bought */if(_ab)return {kind:"buy",text:"Buy the "+_ab.item+" ("+_ab.price+")."};}
  if(montageDue()){if(kindDef().montage)return {kind:"montage",text:"Skip ahead — a montage to the next real decision."};/* #308 */
    if(typeof console!=="undefined")console.info("[village] montage would be due at t"+worldState.turn+" — off in v1 for the village kind, logged for the measure");}/* #6 phase B: off but measured (Laws: do not mute on theory) */
  if(kindDef().wildcard&&typeof WILDCARD_EVERY==="number"&&WILDCARD_EVERY>0&&worldState.turn>0&&worldState.turn%WILDCARD_EVERY===0)return {kind:"wild",text:"Do something reckless."};
  return null;
}
// #305c: does a consumable's canon effect answer the hero's present need? Wounded → the effect restores or heals HP,
// closes wounds or stops bleeding. Afflicted → the effect names the condition's stem ("Poisoned" → poison, "Bleeding" →
// bleed, "Stunned" → stunn). Pure; a fear vial answers neither, so it never fills the slot for a bruise.
var HEALING_EFFECT=/\b(?:restores?|heals?|regains?|recovers?)\b[^.;]{0,40}\b(?:hp|hit points?|health|wounds?)\b|\bstops?\s+(?:the\s+)?bleeding\b|\bcloses?\s+(?:open\s+)?wounds?\b/i;
function consumableAnswersNeed(effect,wounded,conds){
  var ef=String(effect||"");if(wounded&&HEALING_EFFECT.test(ef))return true;
  var i,stem;for(i=0;i<(conds||[]).length;i++){stem=String((conds[i]&&conds[i].name)||conds[i]||"").toLowerCase().replace(/[^a-z ]/g,"").trim().replace(/(?:ed|ing|ness)$/,"");
    if(stem.length>=3&&ef.toLowerCase().indexOf(stem)>=0)return true;}
  return false;
}
// #631 (2026-10-14): the GAME's spoken Car Mode vocabulary — the portable base entries (car-commands.js) interleaved with
// the game's own kinds, in the order the regex chain had before the seam (first match wins; every entry is a whole-utterance
// anchor — THE FALSE-POSITIVE RULE in car-commands.js). The loop reads it through CAR_HOST.commands(); the executor for
// the game's kinds is CAR_HOST.onCommand (ui-carmode.js). Lives here, not helpers.js: the satellites load helpers.js and
// carry no car grammar. Pinned by dev/tests-631-car-seam.js (order, anchors, base-entry reuse).
var CAR_COMMANDS = [
  CAR_CMD_REPEAT_ALL,
  { kind: "roll", say: [ /^(?:i )?roll(?: (?:the )?(?:dice|die|d20))?$/ ] },/* #329 */
  /* #6 E9: a spoken undo scoped to the LAST item move (a placement or a take) — anchored, so "never mind the guard, I attack" stays an action */
  { kind: "undoItem", say: [ /^(?:never mind|nevermind|undo(?: that| it| the last one)?|put it back|scratch that)$/ ] },
  CAR_CMD_PAUSE,
  CAR_CMD_RESUME,
  /* #308 Car Mode bookends: "wrap up" lands the scene at a hook within two turns; "previously" speaks the recap. */
  { kind: "wrapUp", say: [ /^(?:lets |let us )?(?:wrap(?: it)?(?: up)?|stop here|find a stopping point|stopping point|end (?:it|here) for now)$/ ] },
  { kind: "recap", say: [ /^(?:previously|recap|catch me up|where were we|where was i|what happened(?: last time| before)?|remind me)$/ ] },
  CAR_CMD_REPEAT
];

// #308 ①: is a MONTAGE due? MONTAGE_AFTER_TURNS committed turns (the tag log) with no combat tag, no
// move tag, no open fight, no downed hero, no escort — the bellows-pumping stretch the review measured
// at twenty full-price turns. Pure over the tag log.
function montageDue(){
  if(!worldState||worldState.combat||worldState.downed||worldState.deathScene||typeof MONTAGE_AFTER_TURNS!=="number")return false;
  var tl=worldState.tagLog||[];if(tl.length<MONTAGE_AFTER_TURNS)return false;
  var i,j,bad=["COMBAT_START","ENEMY_HP","ENEMY_SLAIN","COMBAT_END","COMBAT_ROUND","LOCATION","SUBLOCATION","SUBLOCATION_LEAVE","REST","TIME_ADVANCE_LARGE"];
  for(i=tl.length-MONTAGE_AFTER_TURNS;i<tl.length;i++){var tags=(tl[i]&&tl[i].tags)||[];for(j=0;j<tags.length;j++)if(bad.indexOf(tags[j])>=0)return false;}
  return true;
}
function montageArmIfChosen(text){if(!worldState)return;if(/\bmontage\b|skip ahead/i.test(String(text||"")))worldState.montagePing={turn:worldState.turn};}
function recklessArmIfChosen(text){if(!worldState)return;if(/do something reckless/i.test(String(text||"")))worldState.recklessPing={turn:worldState.turn};}
// The last 3 player/GM exchanges (#304 B; was 5) as labeled pairs (the ragRetrieve excerpt convention), oldest
// first, GM halves tag-stripped, under a ~6k char budget — five lavish prose turns can't balloon
// the call; under pressure the window degrades 4→3→2 but the NEWEST pair always survives.
function suggestionHistoryPairs(){
  var out=[],chars=0,i;
  for(i=sessionLog.length-1;i>=0&&out.length<3;i--){/* #304 B (owner ruling 2026-09-02): five → three exchanges — the newest pair always survives below */
    if(sessionLog[i].role!=="assistant")continue;
    var gm=cleanTxt(sessionLog[i].content);
    var pl=(i>0&&sessionLog[i-1].role==="user")?sessionLog[i-1].content:"";
    var block=(pl?"Player: "+pl+"\n":"")+"GM: "+gm;
    if(out.length>0&&chars+block.length>6000)break;
    out.unshift(block);chars+=block.length;
  }
  return out.join("\n\n");
}
// Tolerant parse. #141: primary shape is now the scene-check OBJECT {present, actions} — the
// present line is the checking space the instant-JSON call lacked (t833 / the driverless-cart
// phantom, field 2026-08-07) and is logged as field telemetry. Every legacy tolerance survives:
// bare arrays, fenced/prose-wrapped payloads. An object without an actions array THROWS into
// generateActions' quiet-removal path — never a silent pass-through.
function parseSuggestionArray(resp){
  var txt=stripCodeFences(resp);
  function pick(v){
    if(v instanceof Array)return v;
    if(v&&typeof v==="object"&&v.actions instanceof Array){
      if(typeof v.present==="string"&&v.present&&typeof console!=="undefined")console.info("[actions] scene check (#141): "+v.present.slice(0,160));
      return v.actions;
    }
    return null;
  }
  var got=null;
  try{got=pick(JSON.parse(txt));}catch(e){}
  if(got)return got;
  var mo=txt.match(/\{[\s\S]*\}/);
  if(mo){try{got=pick(JSON.parse(mo[0]));}catch(e2){}}
  if(got)return got;
  var ma=txt.match(/\[[\s\S]*\]/);
  if(ma)return JSON.parse(ma[0]);
  throw new Error("no suggestion payload found in the response");
}
// ── #126: suggestion affordance gate ──────────────────────────────────────────────────────────
// The t355 cross-town-Message class RECURRED in the field (2026-08-02: "Send Message to Ameiko
// checking Sandpoint's quiet" offered on the Magnimar road) despite the un-starved context — the
// forensic showed the NPC GRAPH block explicitly said "NPCs elsewhere: Ameiko → Sandpoint" and
// the model built the button anyway. The prompt channel is exhausted for this class, so this is
// a new CHANNEL: a deterministic validator between model output and rendered buttons. The prompt
// and its cache split are UNTOUCHED (the v1.288 starvation lesson stands; roster/RAG remain
// narration context) — they just no longer AUTHORIZE a button target. Authorization is scene-
// local, derived from data the engine already holds (party, lastSeenAt map stamps, the newest
// narration, map edges, the bible's range canon). Rules are deliberately NARROW (the B3-refusal
// style): a tapped suggestion becomes player intent, so a false reject costs a legitimate
// creative option — the fuzzy off-scene-mention class LOGS but passes until field telemetry
// earns it a promotion.
var SUGGESTION_NAME_STOP=npcWordTable({the:1,old:1,young:1,lady:1,lord:1,sir:1,sheriff:1,father:1,mother:1,brother:1,sister:1,master:1,captain:1,guard:1});/* #533: word-keyed */
// Distinctive-token alternation for an NPC name: buttons say "Ameiko", the roster says "Ameiko
// Kaijitsu" — match any name token ≥4 chars that isn't a title/stop word.
function suggestionNameAlt(nm){
  var toks=String(nm||"").split(/\s+/).filter(function(t){return t.length>=4&&!SUGGESTION_NAME_STOP[t.toLowerCase()];});
  if(!toks.length)toks=[String(nm||"")];
  return "("+toks.map(function(t){return t.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");}).join("|")+")";
}
// A possessive names the owned thing; both unavailable-person rules share this target boundary.
function suggestionPersonNamePattern(nm){var alt=suggestionNameAlt(nm);return alt+"\\b(?!(?:\\s+"+alt+"\\b)*['\u2019])";}
// Remote-capable only when the canon SAYS so in distance words; self/touch/Nft/N-A are all
// scene-scale — they cannot reach someone who is not present.
function suggestionRangeLocal(rangeStr){
  return !/mile|unlimited|any distance|anywhere|same plane/i.test(String(rangeStr||""));
}
// Does the text INVOKE this capability (vs merely containing its words)? Generic English
// collides with short spell names ("send a message", "heal up"): a single-word name counts only
// when Capitalized mid-text (proper-noun signal) or within reach of a casting verb. Multi-word
// names are distinctive enough on their own. The sentence-initial "Message Ameiko…" ambiguity
// this rule can't resolve is closed by rule ④ (#12/B18): verb-adjacent absent-NPC address is
// rejected on adjacency alone, capitalization-independent.
function suggestionInvokesCap(text,capName){
  var esc=String(capName).replace(/[.*+?^${}()|[\]\\]/g,"\\$&").replace(/\s+/g,"\\s+");
  var m=String(text).match(new RegExp("\\b"+esc+"\\b","i"));
  if(!m)return false;
  if(String(capName).indexOf(" ")>=0)return true;
  var at=String(text).indexOf(m[0]);
  var midCap=at>0&&/[A-Z]/.test(m[0].charAt(0));
  var castVerb=/\b(cast|casts|casting|use|uses|using|invoke|invoking|channel)\b[\s\S]{0,24}$/i.test(String(text).slice(0,at));
  return midCap||castVerb;
}
// #413: THE WAYS FROM HERE — what the player's HUD shows as reachable, derived from the SAME map the geo
// block ("Known sub-locations" / "Connected to") and the suggestion validator (man.back / man.exits, B24)
// already read. Pure: no new state, no model, no prose — a door only the narration mentioned is not a way
// until someone files it (slice 2, the [EXIT:] tag). Order: the way out of a sub-location, the #408 rooms
// of the current node, the sibling sub-locations (entered first, never-entered marked unexplored), then
// the first-travel roads — roads never from inside a sub-location and never mid-combat (B24). Each way
// carries the exact sentence a tap PREFILLS into the input (owner ruling ②: prefill, never send).
function waysFromHere(ws,mem){
  var w=(ws&&ws.world)||{},loc=w.location||"",sub=w.sublocation||null,i,k;
  var map=(mem&&mem.map)||{},nodes=map.nodes||{},edges=map.edges||[];
  var R=function(key){return (typeof locResolve==="function")?locResolve(key):key;};
  var leaf=function(key){if(typeof locDisplayLeaf==="function")return locDisplayLeaf(key);var s=String(key),p=s.lastIndexOf("|");return p<0?s:s.slice(p+1);};
  var wKey=R(loc),subKey=sub?R(loc+"|"+sub):null,cur=nodes[subKey||wKey]||null;
  var here={world:loc,sub:sub,key:subKey||wKey},ways=[],combat=!!(ws&&ws.combat);
  if(!loc)return {here:here,ways:ways};
  if(sub)ways.push({kind:"out",label:"out to "+loc,target:loc,action:"Step back out to "+loc+".",unexplored:false});
  if(combat&&sub)return {here:here,ways:ways};/* B24: inside, mid-combat, the way out is the one honest move */
  if(cur&&cur.layout&&cur.layout.rooms)for(i=0;i<cur.layout.rooms.length;i++){var rm=cur.layout.rooms[i];if(!rm||!rm.name)continue;
    ways.push({kind:"room",label:rm.name,target:rm.name,action:"Go through to the "+rm.name+".",unexplored:false});}/* room presence is untracked — no explored claim */
  var subs=[];
  for(k in nodes){var n=nodes[k];if(!n||!n.parent)continue;if(R(n.parent)!==wKey)continue;var rk=R(k);if(rk!==k||rk===subKey)continue;/* an alias lists through its canonical twin; the current place is not a way */
    if(typeof moduleMapNodeHidden==="function"&&moduleMapNodeHidden(k))continue;/* #806, review 2026-12-01, finding 1: a place the module's map holds inside this one, not yet shown to the player, is no way yet */
    var nm=leaf(k);subs.push({kind:"sub",label:nm,target:nm,action:"Head to "+nm+".",unexplored:!(n.visits>0||n.lastVisit)});}
  subs.sort(function(a,b){if(a.unexplored!==b.unexplored)return a.unexplored?1:-1;return a.label<b.label?-1:a.label>b.label?1:0;});
  ways=ways.concat(subs);
  /* #415: the narrated doors on record here — after the sibling places, before the roads (owner ruling); always unexplored
     by definition (a door the party has taken has been resolved away); the note rides as the chip's title. */
  var exs=(cur&&cur.exits)||[];for(i=0;i<exs.length;i++){var ex=exs[i];if(!ex||!ex.name)continue;
    ways.push({kind:"exit",label:ex.name,target:ex.name,action:"Go through "+ex.name+".",unexplored:true,note:ex.note||""});}
  if(!sub&&!combat){var seen=keyedDict();for(i=0;i<edges.length;i++){var e=edges[i],ef=R(e.from),et=R(e.to);if(ef===et)continue;/* #156B: a merged pair's edge leads nowhere */
    var o=ef===wKey?et:(et===wKey?ef:null);if(!o||seen[o])continue;seen[o]=1;var on=leaf(o);
    ways.push({kind:"road",label:on,target:on,action:"Take the road to "+on+".",unexplored:false});}}
  return {here:here,ways:ways};
}
// #413 ⑦: the HUD shows at most WAYS_VISIBLE chips (owner ruling 2026-09-15 — a village hub with a dozen
// places spammed half a phone screen); the rest fold into a "+N more" menu in the SAME order. Pure.
var WAYS_VISIBLE=4;
function waysSplit(ways,cap){
  var list=ways||[],n=Math.max(0,cap|0);
  return {shown:list.slice(0,n),more:list.slice(n)};
}


/* #597 (owner ruling 2026-10-03, "Simplicity = strength"): THE ONE WRITER for the player's own hand on the sheet — the counter
   and the chest. A plan is a list of lines {kind: sell|buy|stow|take, name, qty} (+ netCp for the counter, #598). The player's
   click is not an unreliable narrator: it used to be turned into GM tags and re-judged by the trade gate, the #510 whole-sale
   precheck and the item pairing, so a fix on one side kept breaking the other. Now: every line is CHECKED against the live
   state first (the modal may be stale — the stock shrank, a GM turn moved the pack), then every line lands, or none does.
   What the tag path did for a move is kept here on purpose: the stack helpers, nothing worn leaves (wornPrune), a sale
   retires the keeper's want (#481 D4) and clears a pending consumable check, a stow or take writes the move record (#481
   D9/D1) and the undo pointer, and the provenance ring gets an entry with src "ledger". Nothing here reaches applyMuts. */
function ledgerLog(muts,src){
  if(!worldState)return;var m=muts.slice(0,10);if(muts.length>10)m.push("+"+(muts.length-10)+" more");
  if(!worldState.tagLog)worldState.tagLog=[];worldState.tagLog.push({t:worldState.turn,tags:[],m:m,src:src});
  if(worldState.tagLog.length>TAG_LOG_CAP)worldState.tagLog=worldState.tagLog.slice(worldState.tagLog.length-TAG_LOG_CAP);
}
function ledgerApply(plan,ctx){
  var c=worldState&&worldState.character;if(!c||!plan||!plan.lines||!plan.lines.length)return {ok:false,reason:"nothing marked",muts:[]};
  var key=ctx&&ctx.key,net=plan.netCp|0,lines=plan.lines,muts=[],i,j,q;
  if(worldState.itemRegistry)return itemLedger(worldState,plan,key);
  /* check: every removal against a copy of the pack, the coin against the purse, every take against the row */
  var sim=invSnapshot(c.inventory),node=key&&memory&&memory.map?memory.map.nodes[key]:null;/* #599 (c): DETACHED — the check removes from the copy, never from the live rows (gate 14) */
  for(i=0;i<lines.length;i++){var l=lines[i];
    if(l.kind==="sell"||l.kind==="stow"){for(j=0;j<l.qty;j++){if(!removeInventoryItem(sim,l.name))return {ok:false,reason:(j?"only "+j+" of "+l.name+" x"+l.qty+" is in the pack":l.name+" is no longer in the pack")+" — nothing moved",muts:[]};if(l.kind==="stow"&&invFragsHaveFields([removeInventoryItem.lastRow]))return {ok:false,reason:l.name+" carries fields the chest cannot hold — nothing moved",muts:[]};}}/* #599 (c2), review 4c: I5 — a chest row is name and count */
    if(l.kind==="buy"||l.kind==="take"){for(j=0;j<l.qty;j++)if(!addInventoryItem(sim,l.name))return {ok:false,reason:l.name+" cannot land in the pack ("+(addInventoryItem.lastRefusal||"refused")+") — nothing moved",muts:[]};}/* #599 (c2), review 2: a refused gain is found on the COPY, before the coin moves */
    if(l.kind==="stow"||l.kind==="take"){if(!node)return {ok:false,reason:"no place on record — nothing moved",muts:[]};}
    if(l.kind==="take"){var have=0,sk=stashKey(l.name);for(j=0;j<node.items.length;j++){var it=node.items[j];if(!it.taken&&stashKey(it.name)===sk)have+=(it.qty||1);}if(have<l.qty)return {ok:false,reason:(have?"only "+have+" of "+l.name+" x"+l.qty+" is in the chest":l.name+" is no longer in the chest")+" — nothing moved",muts:[]};}}
  if(net>0&&(Number(c.coin)||0)<net)return {ok:false,reason:"short "+fmtCoin(net-(Number(c.coin)||0))+" — nothing moved",muts:[]};/* #598: copper */
  /* land: the pack, the purse, the rows, the record */
  var R={turn:worldState.turn,moveGrp:null},moved=false;
  for(i=0;i<lines.length;i++){var ln=lines[i],n=ln.qty,qs=n>1?" x"+n:"";
    if(ln.kind==="sell"||ln.kind==="stow"){for(j=0;j<n;j++)removeInventoryItem(c.inventory,ln.name);muts.push("-"+ln.name+qs);}
    if(ln.kind==="buy"||ln.kind==="take"){for(j=0;j<n;j++)addInventoryItem(c.inventory,ln.name);muts.push("+"+ln.name+qs);}
    if(ln.kind==="sell"){var w=(ln.wantKey!=null&&typeof retireWantedAt==="function")?retireWantedAt({key:key},ln.name,ln.wantKey):null;/* #577: the want the line was PRICED at retires (exact identity, from shopTradePlan) — never the first same-base want by name; a line priced at no offer retires none (a stale plan must not retire an offer it never paid) */if(w)muts.push("Want met: "+w.item+(w.by?" ("+w.by+")":""));if(typeof _clearConsumablePending==="function")_clearConsumablePending(null,ln.name);}
    if(ln.kind==="stow"){var st=fileLocationItem(ln.name,"placed",R.turn,null,null,{key:key,units:n});/* #599 (c): the count is an argument, never " xN" baked into a name (§4) */muts.push("Left: "+ln.name+(st.qty>1?" ×"+st.qty:""));R.itemFragment=removeInventoryItem.lastRow;stashMoveRecord(R,{name:ln.name,units:n,action:"placed",key:st.key,by:c.name,pack:{name:ln.name,units:n}});moved=true;}
    if(ln.kind==="take"){var tk=fileLocationItem(ln.name,"taken",R.turn,null,null,{key:key,units:n});muts.push("Taken: "+ln.name+(n>1?" ×"+n:""));stashMoveRecord(R,{name:ln.name,units:tk.n||n,action:"taken",key:tk.key,by:c.name,pack:{name:ln.name,units:n}});moved=true;}}
  if(net){c.coin=(Number(c.coin)||0)-net;muts.push((net<0?"+":"-")+fmtCoin(Math.abs(net)));}
  invHealSheet(c);/* cleanup 1: the writer leaves a HEALED sheet — a leftover worn list folds into the rows' flags (what wornPrune did under its old name) */
  if(moved&&R.moveGrp)worldState.stashUndoGrp=R.moveGrp;else delete worldState.stashUndoGrp;/* #481 D1: a trade ends the chance to undo what came before */
  ledgerLog(muts,"ledger");
  return {ok:true,muts:muts,grp:R.moveGrp||null};
}
/* #6 E11: land a stash plan through ledgerApply. A refusal is reported, never hidden. One system line; no GM note — the geo
   block already serves the STASH line every turn. */
function stashTradeApply(marks){
  if(typeof busy!=="undefined"&&busy){if(typeof console!=="undefined")console.warn("[stash] move refused — a GM turn is in flight (audit E1: a second applyMuts would race the turn's own writes and its saveAll)");return {ok:false,reason:"wait for the turn to finish"};}/* audit E1: every other state-mutating entry point is busy-gated; this one was not */
  var cat=(typeof stashTradeCatalog==="function")?stashTradeCatalog():{ok:false,reason:"no catalog"};if(!cat.ok)return {ok:false,reason:cat.reason};
  var plan=stashTradePlan(cat,marks);if(!plan.ok)return {ok:false,reason:plan.reason,plan:plan};
  var R=ledgerApply(plan,{key:cat.key}),muts=R.muts,refused=R.ok?[]:[R.reason];/* #597 */
  if(refused.length){if(typeof console!=="undefined")console.warn("[stash] "+refused[0]);return {ok:false,reason:refused[0],muts:muts,plan:plan};}
  if(typeof saveAll==="function")saveAll();
  var i,st=[],tk=[];for(i=0;i<plan.lines.length;i++){var l=plan.lines[i];(l.kind==="stow"?st:tk).push(l.name+(l.qty>1?" x"+l.qty:""));}
  var line=cat.hero+(st.length?" stowed "+st.join(", "):"")+(st.length&&tk.length?" and":"")+(tk.length?" took "+tk.join(", "):"")+" at "+cat.house+".";
  if(typeof document!=="undefined"&&typeof addMsg==="function")addMsg("system",line);
  if(typeof syncUI==="function")syncUI();
  return {ok:true,reason:"",plan:plan,muts:muts,line:line};
}
/* #407: land a shop plan through ledgerApply (#597: the player's hand, never the GM's tag gates); a refusal is loud and
   nothing moves. Then the shelf: a bought ware leaves it, a sold item joins it (fileWare pins to canon; no canon = the price
   paid) so it can be bought back. One system line in the log names hero and keeper; tradePing arms the ONE in-character
   sentence for the next turn. */
function shopTradeApply(marks){
  if(typeof busy!=="undefined"&&busy){if(typeof console!=="undefined")console.warn("[shop] trade refused — a GM turn is in flight (audit E1: a second applyMuts would race the turn's own writes and overwrite the one-shot tradePing)");return {ok:false,reason:"wait for the turn to finish"};}/* audit E1 */
  var cat=(typeof shopTradeCatalog==="function")?shopTradeCatalog():{ok:false,reason:"no catalog"};if(!cat.ok){if(typeof console!=="undefined")console.warn("[shop] trade refused — "+cat.reason);return {ok:false,reason:cat.reason};}
  var plan=shopTradePlan(cat,marks);if(!plan.ok)return {ok:false,reason:plan.reason,plan:plan};
  var R=ledgerApply(plan,{key:cat.key}),muts=R.muts;/* #597 */
  if(!R.ok){if(typeof console!=="undefined")console.warn("[shop] "+R.reason);return {ok:false,reason:R.reason,muts:muts,plan:plan};}
  var i,node=cat.node,sold=[],bought=[],hero=(worldState.character&&worldState.character.name)||"the hero";
  for(i=0;i<plan.lines.length;i++){var l=plan.lines[i];
    if(l.kind==="buy"){bought.push(l.qty>1?l.name+" x"+l.qty+" ("+fmtCoin(l.cp)+")":l.name+" ("+l.price+")");/* #481 D5: a bundle buy names its count */var wi,_lw=(typeof nodeWaresLive==="function")?nodeWaresLive(node):(node.wares||[]);for(wi=0;wi<_lw.length;wi++)if(itemKey(_lw[wi].item)===itemKey(l.name)){var _wx=node.wares.indexOf(_lw[wi]);if(_wx>=0)node.wares.splice(_wx,1);break;}}/* #599 (b3): the bought ware leaves the shelf by the one item key — among the LIVE wares (review (b) 10: a key twin that expired must not take the live row's place) */
    else{sold.push(l.name+(l.qty>1?" x"+l.qty:"")+" ("+fmtCoin(l.cp)+")");if(typeof fileWare==="function"){var out={};fileWare(l.name,fmtCoin(l.unitCp),"sold by "+hero,worldState.turn,out);if(out.evicted&&out.evicted.length)muts.push("Shelf full — dropped: "+out.evicted.join(", "));}}}
  var line=hero+(sold.length?" sold "+sold.join(", "):"")+(sold.length&&bought.length?" and":"")+(bought.length?" bought "+bought.join(", "):"")+" — "+(plan.netCp>0?"-":plan.netCp<0?"+":"")+fmtCoin(Math.abs(plan.netCp))+", with "+cat.keeper+" at "+cat.shop+".";
  worldState.tradePing={turn:worldState.turn,keeper:cat.keeper,shop:cat.shop,hero:hero,sold:sold,bought:bought,netCp:plan.netCp};
  if(typeof saveAll==="function")saveAll();
  if(typeof document!=="undefined"&&typeof addMsg==="function")addMsg("system",line);
  if(typeof syncUI==="function")syncUI();
  return {ok:true,plan:plan,muts:muts,line:line};
}
// The scene-local manifest: who is PRESENT, where the exits lead, what the active character can
// actually use — pure derivation from existing state, no new bookkeeping, no model involvement.
function buildSceneManifest(){
  var man={npcs:[],local:[],seenHere:[],exits:[],doors:[],caps:[]},i,seen=keyedDict(),seenLocal=keyedDict(),seenHereK=keyedDict();
  function addNpc(nm){var k=String(nm).toLowerCase();if(!seen[k]){seen[k]=1;man.npcs.push(nm);}}
  /* #392: local = the SCENE, not the town. npcs keeps the #156B same-world rule (an NPC seen anywhere in this
     settlement may be addressed); local holds only those whose last-seen stamp IS this exact node/sub-location or
     who are OBSERVED in the active frame. The wares gate reads local: a seller a mile away is not a stall in front
     of the player (The Long Walk t105–t132 — smelling salts offered at the family gate for thirty turns). */
  /* #481 B4: ONE boundary — man.local is who is in the scene NOW (scenePresentNow, identity.js); man.seenHere keeps the
     stale-tolerant exact-spot list for the trade gate (a shop's keeper counts while the shop is open) and B3's note */
  function addSeenHere(nm){var k=String(nm).toLowerCase();if(!seenHereK[k]){seenHereK[k]=1;man.seenHere.push(nm);}}
  function addLocal(nm,exact){var k=String(nm).toLowerCase();if(!seenLocal[k]&&((typeof scenePresentNow==="function")?scenePresentNow(nm):exact)){seenLocal[k]=1;man.local.push(nm);}}/* the predicate is the ONLY authority for local; `exact` is the fallback where identity.js is not loaded */
  var loc=(worldState.world&&worldState.world.location)||"";
  var sub=(worldState.world&&worldState.world.sublocation)||null;
  var nodeKey=sub?loc+"|"+sub:loc;
  var npcs=worldState.npcs||[];
  for(i=0;i<npcs.length;i++){
    var n=npcs[i];
    if(n.dead)continue;
    /* #137: membership is not presence — a split member (charSheet.splitLoc set) is NOT an
       authorized local interaction target; with them excluded here, gate rule ④ rejects
       direct address of them exactly like any absent NPC (the t1467 Daeris class). */
    if(n.partyMember){if(!(n.charSheet&&n.charSheet.splitLoc&&n.charSheet.splitLoc.location))addNpc(n.name);continue;}
    var mn=(typeof memory!=="undefined"&&memory.npcs&&memory.npcs[n.name])||{};
    var ls=String(mn.lastSeenAt||"");
    /* #156B: presence resolves through the location identity table — a stamp under the current
       node's merged alias is HERE. Same-world test runs on the RESOLVED keys. */
    var rls=ls?locResolve(ls):"",rLoc=locResolve(loc),rNode=locResolve(nodeKey);
    if(rls&&(rls===rNode||rls===rLoc||rls.indexOf(rLoc+"|")===0))addNpc(n.name);
    if(rls&&rls===rNode)addSeenHere(n.name);/* #392: the exact spot only — the stale-tolerant list */
    addLocal(n.name,rls&&rls===rNode);/* #481 B4: present NOW — the predicate alone decides (it carries #392's exact-spot rule) */
  }
  // #283 (Sol brief 35①): presence by STRUCTURED observation only — the active scene frame's
  // observed[] list (#194: [SAY:] speakers, combat-named rostered NPCs, [SCENE_CAST:] members,
  // all split-guarded at the post-handler seam). The old pass scanned the last GM entry's PROSE
  // for living roster names with NO polarity judgment and no sourced-presence consultation, so
  // "Ameiko remains in Sandpoint, miles away" authorized Ameiko and disabled the local-cap and
  // absent-direct-address rules for that button set — the exact mention-to-presence inference
  // #194 made impossible in the canonical writers, alive in the UI authorization seam. The
  // frame-node guard keeps a stale frame (party moved this response, frame not yet rotated)
  // from authorizing the OLD scene's cast at the new node. Residual trade, accepted: a rostered
  // NPC narrated into the scene with zero tags is no longer authorized until they speak/fight/
  // are cast — rule ④ then rejects direct address, and the manifest fallback substitutes.
  var _frame=worldState.sceneRefs&&worldState.sceneRefs.active;
  if(_frame&&_frame.observed instanceof Array&&typeof locResolve==="function"
     &&_frame.node!=null&&locResolve(String(_frame.node))===locResolve(nodeKey)){
    for(i=0;i<_frame.observed.length;i++){
      var _ob=_frame.observed[i]&&_frame.observed[i].entity;if(!_ob)continue;
      var _obNm=(typeof resolveNpcName==="function")?resolveNpcName(_ob):_ob;
      for(var _oj=0;_oj<npcs.length;_oj++){if(npcs[_oj].name===_obNm&&!npcs[_oj].dead){addNpc(npcs[_oj].name);addSeenHere(npcs[_oj].name);addLocal(npcs[_oj].name,true);/* #392: observed = in the scene */break;}}
    }
  }
  // B24: world-map edges are connectivity at WORLD-NODE grain only. Inside a sub-location the
  // party must leave first (the t1459 button offered an overland road from a sealed chamber
  // under The Spire), and mid-combat nobody strolls off down a highway — in both states the
  // edges are NOT immediate affordances. Sublocated scenes get the one geographically honest
  // move instead: the way back out (man.back), which rule ⑤ passes by construction.
  var map=(typeof memory!=="undefined"&&memory.map)||{};
  if(sub){
    man.back=loc;
  }else if(!worldState.combat){
    (map.edges||[]).forEach(function(ed){
      if(ed.from===loc&&man.exits.indexOf(ed.to)<0)man.exits.push(ed.to);
      if(ed.to===loc&&man.exits.indexOf(ed.from)<0)man.exits.push(ed.from);
    });
  }
  /* #415: the narrated doors on record at the party's node — legal moves wherever they are filed, with their own verb.
     NEVER man.exits: that list is B24-empty inside a sub-location and its fallback phrase is overland travel. */
  var _dnode=(map.nodes||{})[(typeof locResolve==="function")?locResolve(nodeKey):nodeKey];
  if(_dnode&&_dnode.exits&&!(worldState.combat&&sub))for(i=0;i<_dnode.exits.length;i++)if(_dnode.exits[i]&&_dnode.exits[i].name)man.doors.push(_dnode.exits[i].name);
  var c=worldState.character||{};
  function addCap(nm){
    var e=(typeof capabilityLookup==="function")?capabilityLookup(nm):null;
    if(e)man.caps.push({name:capBaseName(nm),range:String(e.range||"")});
  }
  (c.spells||[]).forEach(function(s){addCap(s.nm);});
  (c.abilities||[]).forEach(function(a){addCap(a.nm);});
  /* #343: what each PRESENT companion can use, by base name — rule ⑧ reads it for delegated casting
     ("Have Daeris set a Binding Ward…"). Kept apart from man.caps, which stays the ACTIVE character's
     ownership (rule ② must still reject the player casting a companion's spell). */
  man.partyCaps=keyedDict();
  for(i=0;i<man.npcs.length;i++){var _pcs=(typeof findCompanionChar==="function")?findCompanionChar(man.npcs[i]):null;if(!_pcs)continue;var _pl=[];
    (_pcs.spells||[]).forEach(function(s){_pl.push(capBaseName(s.nm));});(_pcs.abilities||[]).forEach(function(a){_pl.push(capBaseName(a.nm));});
    man.partyCaps[man.npcs[i]]=_pl;}
  return man;
}
// null = passes; {rule,detail} = reject. Narrow, high-precision rules only.
/* This choice lives on the pending story line, never in saved state. A
   detached line, switched campaign or changed turn cannot approve a trade. */
function chooseStoryTransfer(plan,action){
  if(plan.lossOnly&&((typeof carMode!=="undefined"&&carMode)||typeof document==="undefined")){console.warn("[items] #905 no card can be shown here - filed as told: "+plan.ask.join("; "));return plan;}
  if((typeof carMode!=="undefined"&&carMode)||typeof document==="undefined")custodyRefuse(true);/* #900: an exchange that cannot be put to the player is not asked of the GM again - the note could say nothing */
  var ws=worldState,turn=ws.turn,hero=ws.character,raw=plan.text;
  var list=plan.ask.map(function(line){
    var gm=/^(.+?) \u2014 (.+)$/.exec(line);
    if(!gm)return line;
    return (gm[1]==="You"?"Receive":gm[1]+" receives")+" \u00b7 "+gm[2];
  }).join("\n");
  if(plan.changes.length)list+="\n"+plan.changes.join("\n").replace(/\[GOLD:/g,"Coin · ").replace(/\[ITEM_LOST:/g,"Give · ").replace(/\[COMPANION_ITEM_LOST:/g,"Party gives · ").replace(/\]/g,"").replace(/\|/g," · ");
  var prevTxt=typeof cleanTxt==="function"?cleanTxt(raw).trim():"";
  if(typeof withTurnSpokenNames==="function"){
    withTurnSpokenNames(prevTxt,function(){
      if(typeof nameMaskText==="function")list=nameMaskText(list);
      if(prevTxt&&typeof nameMaskText==="function")prevTxt=nameMaskText(prevTxt);
    });
  }else{
    if(typeof nameMaskText==="function")list=nameMaskText(list);
    if(prevTxt&&typeof nameMaskText==="function")prevTxt=nameMaskText(prevTxt);
  }
  var line=addMsg("system",""),story=line.parentNode;
  line.className="msg custody-choice";
  line.setAttribute("role","group");line.setAttribute("aria-label","Proposed exchange");
  line.style.cssText="align-self:stretch;border-left:3px solid var(--acc);background:var(--bg2);padding:12px 14px;font:14px/1.5 var(--font);color:var(--t0);overflow-wrap:anywhere";
  var title=document.createElement("strong"),preview=document.createElement("div"),details=document.createElement("div"),hint=document.createElement("div");
  title.textContent=plan.leave?"Take the offer?":"Accept this exchange?";title.style.color="var(--acc)";
  preview.className="custody-preview";
  preview.style.cssText="white-space:pre-wrap;margin:8px 0;padding:8px 10px;background:var(--bg1);border-left:2px solid var(--brd);font-size:13px;line-height:1.55;color:var(--t0)";
  preview.textContent=prevTxt;
  details.style.cssText="white-space:pre-wrap;margin:6px 0";details.textContent=list;
  hint.textContent=plan.leave?"Either way, the story continues.":"Revise to go back before the exchange and change your action.";hint.style.cssText="font-size:12px;color:var(--t1);margin-bottom:6px";
  line.appendChild(title);if(prevTxt)line.appendChild(preview);line.appendChild(details);line.appendChild(hint);
  if(activeChatTab==="tabletalk")showToast("A handoff needs your decision in Story.");
  return new Promise(function(resolve,reject){
    var done=false,observer;
    function finish(accept){
      if(done)return;
      done=true;
      if(observer)observer.disconnect();
      var current=worldState===ws&&ws.turn===turn&&ws.character===hero&&line.parentNode===story&&document.contains(line);
      line.remove();
      try{
        if(!current)custodyRefuse(true);
        if(!accept&&plan.leave){resolve(plan.leave);return;}
        if(!accept)custodyRefuse(true);
        plan.receipt=reviewCustody(raw,action,"story",function(){return true;});
        resolve(plan);
      }catch(e){reject(e);}
    }
    function button(label,accept){
      var b=document.createElement("button");b.type="button";b.className="qa";b.textContent=label;
      b.style.minHeight="40px";if(accept)b.style.borderColor="var(--acc)";
      b.onclick=function(){finish(accept);};line.appendChild(b);
    }
    button(plan.leave?"Take it":"Accept exchange",true);button(plan.leave?"Leave it":"Revise action",false);
    if(typeof MutationObserver!=="undefined"){
      observer=new MutationObserver(function(){if(!document.contains(line))finish(false);});
      observer.observe(story,{childList:true});
    }
    story.scrollTop=story.scrollHeight;
  });
}
function validateSuggestion(text,man){
  if(epilogueDecision(text)==="close")return {rule:"progress",detail:"campaign still open"};
  if(custodyRepeat(text))return {rule:"custody",detail:"already carried"};
  var i,j,t=String(text||""),npcs=worldState.npcs||[];
  var present=keyedDict();for(i=0;i<man.npcs.length;i++)present[String(man.npcs[i]).toLowerCase()]=1;
  // ① a scene-scale capability aimed at someone who is not here (THE field case)
  for(i=0;i<man.caps.length;i++){
    var cap=man.caps[i];
    if(!suggestionRangeLocal(cap.range))continue;
    if(!suggestionInvokesCap(t,cap.name))continue;
    for(j=0;j<npcs.length;j++){
      if(present[String(npcs[j].name).toLowerCase()])continue;
      if(new RegExp("\\b"+suggestionNameAlt(npcs[j].name)+"\\b","i").test(t))
        return {rule:"local-cap-remote-target",detail:cap.name+" ("+cap.range+") aimed at "+npcs[j].name+", who is not present"};
    }
  }
  // ② casting a bible spell the active character does not own
  if(/\b(cast|casts|casting)\b/i.test(t)&&typeof CAPABILITY_BIBLE!=="undefined"){
    /* #343: a DELEGATED cast ("Have Morwen cast Silence…") is judged against the named present
       companion's sheet (man.partyCaps), not the active character's — Morwen casting her own
       Silence is legal; the player casting Morwen's Silence still is not. */
    var owned=keyedDict(),_dlg=t.match(/^\s*have\s+([A-Z][\w' -]*?)\s+(?:cast|casts)\b/i),_dlgName=null;
    if(_dlg){for(var _dn in (man.partyCaps||{})){if(new RegExp("\\b"+suggestionNameAlt(_dn)+"\\b","i").test(_dlg[1])){_dlgName=_dn;break;}}}
    if(_dlgName){for(i=0;i<man.partyCaps[_dlgName].length;i++)owned[man.partyCaps[_dlgName][i]]=1;}
    else{for(i=0;i<man.caps.length;i++)owned[man.caps[i].name]=1;}
    for(var key in CAPABILITY_BIBLE){
      if(CAPABILITY_BIBLE[key].kind!=="spell"||owned[key])continue;
      if(suggestionInvokesCap(t,key))return {rule:"unowned-capability",detail:"casts "+key+", which is not on "+(_dlgName?_dlgName+"'s":"the active character's")+" sheet"};
    }
  }
  // ⑧ (#343, t2418 — "Cast an ambush ward and hide in the shadows."): a LEADING casting verb — the
  // player's own, or delegated ("Have Daeris set a Binding Ward on the grate.") — whose object is
  // spell-SHAPED (ward, sphere, bolt, glyph…) yet is no capability anyone present owns. Rule ② only
  // knows bible keys the active character lacks; an INVENTED name is not a bible key and slipped
  // through. Precision levers: the leading verb, the spell-word list ("cast about for tracks" and
  // "cast a glance" carry no spell-word and pass), and ownership resolved against the sheets —
  // delegated to a present companion who owns it passes (Daeris DID have Binding Ward; the GM's
  // narration that turn was grounded, only the button was invented).
  // audit E5 (2026-09-18): the spell-WORD list alone is necessary but NOT sufficient. Ordinary moves
  // whose object happens to carry one died as unknown-capability and applySuggestionGate swapped the
  // button silently — "Lay down your blade and surrender.", "Lay the blade on the table.", "Work the
  // circle of tents for rumours." (the collision class the #343 negatives never exercised, since their
  // objects carry no spell word). So a SECOND signal must also hold before the ownership question is
  // asked: a real CASTING verb (cast/invoke/channel/weave — set/lay/slap down/work are plain English),
  // or an object Title-Cased like a spell NAME ("Binding Ward", "Frost Lance"), or an object that IS a
  // bible key (in which case the branches below defer a known key to rule ②, exactly as before).
  var castM=t.match(/^\s*(?:have\s+([A-Z][\w' -]*?)\s+)?(cast|casts|set(?: down)?|lay(?: down)?|slap down|invoke|channel|work|weave)\s+(?:an?\s+|the\s+|your\s+|his\s+|her\s+|their\s+)?(.+)$/i);
  if(castM){
    var castObj=castM[3].replace(/[.!?]+\s*$/,"").split(/\s+(?:and|then|on|onto|over|near|at|across|around|before|while|so|to)\s+|,\s*/i)[0].trim(),castObjLc=castObj.toLowerCase();
    var _castingVerb=/^(cast|casts|invoke|channel|weave)$/i.test(String(castM[2]).trim());
    var _tcW=castObj?castObj.split(/\s+/):[],_tcNamed=_tcW.length>0&&/^[A-Z]/.test(_tcW[0]),_tcI;
    for(_tcI=0;_tcI<_tcW.length&&_tcNamed;_tcI++){if(/^(of|the|a|an|and|in|on|to|from)$/.test(_tcW[_tcI]))continue;if(!/^[A-Z]/.test(_tcW[_tcI]))_tcNamed=false;}/* the object is mid-sentence, so an initial capital is a NAME, not a sentence start */
    var _isBibleKey=!!(castObj&&typeof capabilityLookup==="function"&&capabilityLookup(castObj));
    if(castObj&&(_castingVerb||_tcNamed||_isBibleKey)&&/\b(ward|wards|sphere|bolt|shield|blast|charm|hex|curse|glamour|illusion|barrier|sigil|glyph|rune|invocation|ritual|enchantment|spell|cantrip|aura|zone|circle|wall|blade|flame|frost|cloud|fog|mist|binding|blessing|banishment|summoning)\b/i.test(castObj)){
      var ownsIn=function(list){var q;for(q=0;q<(list||[]).length;q++){if(String(list[q]).length>=3&&castObjLc.indexOf(String(list[q]).toLowerCase())>=0)return true;}return false;};
      var activeNames=man.caps.map(function(cp){return cp.name;}),pcAll=man.partyCaps||{},pn;
      if(castM[1]){/* delegated: the named present companion must own it */
        var tgt=null;for(pn in pcAll){if(new RegExp("\\b"+suggestionNameAlt(pn)+"\\b","i").test(castM[1])){tgt=pn;break;}}
        if(tgt&&!ownsIn(pcAll[tgt]))return {rule:(typeof capabilityLookup==="function"&&capabilityLookup(castObj))?"unowned-capability":"unknown-capability",detail:tgt+" has no \""+castObj+"\" on their sheet"};
      }else{/* the player's own cast: a bible key they lack is rule ②'s; an invented name is ours */
        var anyOwned=ownsIn(activeNames);for(pn in pcAll){if(ownsIn(pcAll[pn]))anyOwned=true;}
        if(!anyOwned&&!(typeof capabilityLookup==="function"&&capabilityLookup(castObj)))return {rule:"unknown-capability",detail:"\""+castObj+"\" is not a capability anyone present owns, nor a bible entry"};
      }
    }
  }
  // ③ direct interaction with the DECEASED (B3 stamp) — mere mention stays legal
  // #493 (playtest v1.1078): a POSSESSIVE names the thing, not its dead owner. "Show Aldric's arena token" was rejected as an
  // interaction with Aldric and replaced with a walk back the way the hero came. The name, or the rest of the full name, followed
  // by an apostrophe is skipped; "Show Aldric the token" and "Give Aldric's sword to Aldric" still match on the bare name.
  for(j=0;j<npcs.length;j++){
    if(!npcs[j].dead)continue;
    var _dnA=suggestionPersonNamePattern(npcs[j].name);
    if(new RegExp("\\b(talk (to|with)|speak (to|with)|ask|tell|question|confront|greet|approach|show|give)\\b[\\s\\S]{0,24}\\b"+_dnA,"i").test(t))
      return {rule:"dead-npc-interaction",detail:npcs[j].name+" is deceased (t"+npcs[j].dead+")"};
  }
  // ④ (#12/B18, promoted from the log-only class): a direct-address verb IMMEDIATELY aimed at
  // an absent NPC — "message Hemlock" from the Sea Cave tunnels (t1114). ADJACENCY is the
  // precision lever: the verb must sit right on the name (articles/prepositions only between),
  // so "Ask Morwen about Ameiko" binds to PRESENT Morwen and a trailing absent name never
  // false-positives, while "message Hemlock" / "Message to Ameiko" are caught regardless of
  // capitalization (this closes the sentence-initial leak rule ① documented).
  for(j=0;j<npcs.length;j++){
    if(npcs[j].dead)continue;/* ③ owns the dead — its message names the real reason */
    if(present[String(npcs[j].name).toLowerCase()])continue;
    if(new RegExp("\\b(talk (to|with)|speak (to|with)|ask|tell|question|confront|greet|approach|show|give|message|signal|hail|summon|contact|warn|alert|call out to)\\b[ '\"]{0,3}(to |with |the |a )?"+suggestionPersonNamePattern(npcs[j].name),"i").test(t))
      return {rule:"absent-npc-direct-address",detail:npcs[j].name+" is not present in the scene"};
  }
  // ⑦ (#342, t2418 — "Head back toward Sandpoint." while the HUD read Sandpoint): a LEADING travel
  // verb whose destination IS the current world location. You are already here. This supersedes
  // rule ⑤'s B24 back-out whitelist by owner report 2026-09-05: the way out of a sub-location is
  // phrased as leaving the sub ("Head back up to the taproom" names no world node and passes), never
  // as travelling to the town you are standing in. Same leading-verb precision lever as ⑤; the
  // destination matches the current location by name or through the location identity table
  // (a merged alias of HERE is still here, #156B).
  var tvm7=travelActionTarget(t);/* #481 B6: the one travel parse (helpers.js) */
  if(tvm7&&worldState.world&&worldState.world.location){
    var d7=tvm7.replace(/[.!?]+\s*$/,"").trim(),here=worldState.world.location,hereLc=String(here).toLowerCase(),d7Lc=d7.toLowerCase(),same7=(d7Lc===hereLc);
    if(!same7&&typeof locSame==="function"&&locSame(d7,here))same7=true;/* the identity table owns aliases and merges (#156B) */
    if(!same7&&typeof locResolve==="function"&&String(locResolve(d7)).toLowerCase()===String(locResolve(here)).toLowerCase())same7=true;
    if(!same7){var n7=(typeof memory!=="undefined"&&memory.map&&memory.map.nodes)||{};for(var k7 in n7){if(k7.toLowerCase()===d7Lc&&typeof locSame==="function"&&locSame(k7,here)){same7=true;break;}}}
    if(same7)return {rule:"already-here-travel",detail:"travels to "+here+", where the party already stands"+(worldState.world.sublocation?" ("+worldState.world.sublocation+" — leaving the sub-location is phrased as leaving it, not as travel to the town)":"")};
  }
  // ⑤ (B24, t1459): ASSERTED immediate overland travel while inside a sub-location — a LEADING
  // travel verb aimed at a known world node other than the current location. The leading verb
  // is the precision lever: it makes the travel BE the action, so "Press on toward Varisia -
  // North Road." from a sealed chamber rejects, while planning shapes ("Return to Sandpoint
  // tomorrow to report…") and mid-suggestion mentions stay legal and ride the tier-2 watch
  // line below (the #126 telemetry-before-promotion pattern). Heading back to the CURRENT
  // world location always passes — that is the legitimate way out.
  var wSub=worldState.world&&worldState.world.sublocation;
  if(wSub){
    var tvm=t.match(/^\s*(?:press on (?:toward|to)|head (?:to|for|toward|towards)|travel to|set out (?:for|toward|towards)|ride (?:to|toward|towards)|march (?:to|toward|towards)|journey (?:to|toward|towards)|make for)\s+(.+)$/i);
    if(tvm){
      var tvDest=tvm[1].replace(/[.!?]+\s*$/,"").trim().toLowerCase();
      var tvNodes=(typeof memory!=="undefined"&&memory.map&&memory.map.nodes)||{};
      for(var tvk in tvNodes){
        if(tvk.indexOf("|")>=0||locIsSub(tvk))continue;                    // world nodes only — #156B: world-ness derives from the parent relation, not key shape (a reparented ex-world node is a sub)
        if(tvk.toLowerCase()!==tvDest)continue;
        if(!locSame(tvk,worldState.world.location))                        // #156B: the current location's merged alias is HERE, not remote travel
          return {rule:"unreachable-travel",detail:"asserts immediate travel to "+tvk+" from inside "+worldState.world.location+" — "+wSub};
        break;
      }
    }
    // Tier-2 (LOG ONLY, watching): a remote world node named anywhere in a suggestion while
    // sublocated — legal fiction (plans, letters, talk of home) until the field says otherwise;
    // same telemetry-before-promotion arc as the off-scene-NPC line below.
    var tvN2=(typeof memory!=="undefined"&&memory.map&&memory.map.nodes)||{};
    for(var tk2 in tvN2){
      if(tk2.indexOf("|")>=0||locIsSub(tk2)||locSame(tk2,worldState.world.location))continue;/* #156B */
      var tkEsc=tk2.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
      if(new RegExp("\\b"+tkEsc+"\\b","i").test(t)){
        console.info("[actions] remote location named in a suggestion while sublocated (allowed, watching): \""+t+"\" → "+tk2);
        break;
      }
    }
  }
  // ⑥ (#143, the Mokmurian button): a suggestion naming an entity the story has NEVER
  // introduced. The axis is INTRODUCTION, not meeting (user ruling 2026-08-07: planning
  // against a heard-of General Zod is legitimate play — one on-screen mention, ever, makes a
  // name fair game forever). npc.introduced is a lazy stamp back-filled by a one-time
  // transcript scan (the RAG backfill pattern); blueprint-seeded dossiers (met:0, no
  // first-encounter, zero transcript presence) are exactly what this catches — their
  // GM-eyes-only knowledge must never surface in a player-facing button before the story
  // says the name. Present/party members short-circuit above via `present`.
  for(j=0;j<npcs.length;j++){
    var cbN=npcs[j];
    if(cbN.dead)continue;
    if(!new RegExp("\\b"+suggestionNameAlt(cbN.name)+"\\b","i").test(t))continue;
    if(cbN.introduced)continue;/* stamped fair game */
    // Record signals prove introduction without a scan: they only exist through lived play
    // (tag registration, a first-encounter snippet, a map sighting) — and PRESENCE is
    // introduction happening right now. Stamp durably in every case: narration-presence is
    // transient (drops out of the last-entry window) but introduction is forever.
    var cbMem=(typeof memory!=="undefined"&&memory.npcs&&memory.npcs[cbN.name])||{};
    if(present[String(cbN.name).toLowerCase()]||cbN.met>0||cbMem.firstEncounter||cbMem.lastSeenAt){
      cbN.introduced=worldState.turn||1;continue;
    }
    var cbFound=0,cbTr=worldState.transcript,cbNl=String(cbN.name).toLowerCase(),cbk;
    if(cbTr instanceof Array){
      for(cbk=0;cbk<cbTr.length;cbk++){
        var cbx=cbTr[cbk]&&cbTr[cbk].x;
        if(cbx&&String(cbx).toLowerCase().indexOf(cbNl)>=0){cbFound=cbTr[cbk].t||1;break;}
      }
    }
    if(cbFound){cbN.introduced=cbFound;continue;}/* lazy backfill — scan once, stamped forever */
    return {rule:"unintroduced-entity",detail:cbN.name+" has never been introduced in the story — outline material may not surface in a button before the narration says the name"};
  }
  // Fuzzy class: off-scene NPC named with no capability involved — legal fiction (letters,
  // asking a companion about them). LOG ONLY; telemetry decides if it ever graduates.
  for(j=0;j<npcs.length;j++){
    if(npcs[j].dead||present[String(npcs[j].name).toLowerCase()])continue;
    if(new RegExp("\\b"+suggestionNameAlt(npcs[j].name)+"\\b","i").test(t)){
      console.info("[actions] off-scene NPC named in a suggestion (allowed, watching): \""+t+"\" → "+npcs[j].name);
      break;
    }
  }
  /* #6 F7: in a tradeOnlyInShops kind a buy/sell/pay suggestion outside a shop with a keeper is rejected before the
     adventure's ⑦ rule runs — the button must never offer what the trade gate would refuse. */
  if(typeof kindDef==="function"&&kindDef().tradeOnlyInShops&&/^(buy|purchase|haggle for|pay for|pay|sell|offer to sell|trade|barter)\b/i.test(t)&&typeof villageTradeContext==="function"){var _vts=villageTradeContext();if(!_vts.ok)return {rule:"trade-outside-shop",detail:_vts.reason};}
  // ⑦ (2026-09-03, the High Spire lift terminal): a purchase of a recorded ware with neither the seller
  // nor their shop in the scene — the settlement's market record is not a stall in front of the player.
  if(/^(buy|purchase|haggle for|pay for)\b/i.test(t)&&typeof waresOfferedHere==="function"&&typeof memory!=="undefined"&&memory&&memory.map&&worldState.world&&worldState.world.location){
    var _bk=worldState.world.location;if(typeof locResolve==="function")_bk=locResolve(_bk);var _bn=memory.map.nodes[_bk],_bl=(_bn&&typeof nodeWaresLive==="function")?nodeWaresLive(_bn):[],_bo=_bn?waresOfferedHere(_bn,man.local||man.npcs):[],_bi;/* #392 */
    for(_bi=0;_bi<_bl.length;_bi++){var _bw=_bl[_bi];if(!new RegExp("\\b"+suggestionNameAlt(_bw.item)+"\\b","i").test(t))continue;
      if(_bo.some(function(o){return o.item===_bw.item;}))break;
      return {rule:"buy-without-seller",detail:_bw.item+" is on the settlement's record but neither its seller nor its shop is in the scene"};}
  }
  return null;
}
// Deterministic local fallback — engine-composed from the manifest AND still revalidated below.
// B24: the old "valid by construction" assumption WAS the bug (a rejected button got replaced
// with overland travel from inside a sealed sub-location) — construction keeps candidates
// scene-plausible, validateSuggestion is the belt, and the terminal generic is the axiomatic
// floor (names no entity, no capability, no destination), so the loop provably terminates.
function suggestionCombatCands(){
  var f=(worldState&&worldState.combat&&worldState.combat.foes)||[],out=[],i;
  for(i=0;i<f.length;i++){if(!f[i]||f[i].down||!(f[i].hp>0))continue;var nm=(typeof foePublicName==="function")?foePublicName(f[i]):f[i].name;if(nm)out.push("Press the attack on "+nm+".");}
  if(!out.length)return out;/* no living foe: the fight is over in all but the tag — the quiet list serves */
  out.push("Fall back and guard yourself.");out.push("Watch for an opening.");
  return out;
}
function suggestionFallback(man,taken){
  var cands=[],i,j;
  if(man.back)cands.push("Head back toward "+man.back+".");
  for(i=0;i<man.exits.length;i++)cands.push("Press on toward "+man.exits[i]+".");
  for(i=0;i<(man.doors||[]).length;i++)cands.push("Go through "+man.doors[i]+".");/* #415: the narrated doors, their own verb */
  /* #305 ③: flavour from STATE, not stock phrases — a wounded hero binds wounds,
     a market gets browsed. Still revalidated below. #804 (owner 2026-11-28: "remove 'Check on X' from those buttons
     completely"): the engine no longer offers to check on anyone. */
  var c=worldState&&worldState.character;
  if(c&&typeof c.hp==="number"&&c.hp<c.maxHp/2)cands.push("Bind your wounds and rest.");
  if(!worldState.combat&&worldState.pendingItemOffers&&worldState.pendingItemOffers.turn===worldState.turn&&worldState.pendingItemOffers.items instanceof Array){
    for(i=0;i<worldState.pendingItemOffers.items.length;i++){
      var _po=worldState.pendingItemOffers.items[i];
      if(!_po||!_po.item)continue;
      var _poNm=(typeof nameMaskText==="function")?nameMaskText(_po.item):_po.item;
      if(typeof disclosureRisk==="function"&&disclosureRisk("[SUGGEST:"+_poNm+"]"))continue;
      cands.push("Accept the "+_poNm+".");
    }
  }
  if(!worldState.combat&&c&&memory&&memory.map&&worldState.world&&worldState.world.location&&typeof waresOfferedHere==="function"){var _wk=worldState.world.location;if(typeof locResolve==="function")_wk=locResolve(_wk);var _wn=memory.map.nodes[_wk];if(_wn&&waresOfferedHere(_wn,man.local||[]).length)cands.push("Look over what's for sale here.");}
  /* #795 (owner 2026-11-28, a battle the opening only NARRATED: "This is almost never a good idea."): the coin line is gone.
     #753 kept it out of a tracked fight; a fight the engine has no tracker for still got it. No scene is served by it. */
  for(i=0;i<man.npcs.length;i++)cands.push("Talk things over with "+man.npcs[i]+".");
  cands.push("Rest and take stock of the situation.");
  cands.push("Study your surroundings carefully.");
  /* #753 (owner 2026-11-14, Kaelon, two fen lancers on the field: "one of the suggested actions is 'Count your coin and
     think'"): the list above was written for a quiet scene and never asked whether a fight was open. In a fight the
     candidates are the fight's own — each living foe by the name the player is shown, then two moves that name nothing. */
  var _fight=suggestionCombatCands();if(_fight.length)cands=_fight;
  for(i=0;i<cands.length;i++){
    var dup=false;
    for(j=0;j<taken.length;j++){if(String(taken[j]).toLowerCase()===cands[i].toLowerCase()){dup=true;break;}}
    if(dup)continue;
    if(validateSuggestion(cands[i],man)!==null)continue;
    return cands[i];
  }
  return "Take a moment to consider your next move.";
}
// Fail CLOSED: an invalid button is never shown — it is logged loudly (console + #16 crumb)
// and replaced by a manifest fallback. Valid buttons pass through byte-untouched.
function applySuggestionGate(acts){
  if(!acts||!acts.length)return acts;
  var man=buildSceneManifest(),out=[],i;
  for(i=0;i<acts.length&&i<3;i++){
    var t=String(acts[i]||"").trim();
    var hidden=disclosureRisk("[SUGGEST:"+t+"]");
    if(hidden)t="";
    var bad=hidden?{rule:"disclosure",detail:"undiscovered fact"}:t?validateSuggestion(t,man):{rule:"empty",detail:"blank suggestion"};
    if(!bad){out.push(t);continue;}
    var fb=suggestionFallback(man,out.concat(acts));
    console.warn("[actions] suggestion REJECTED ("+bad.rule+"): \""+t+"\" — "+bad.detail+"; replaced with \""+fb+"\"");
    if(typeof erCrumb==="function")erCrumb("suggestion-reject",{rule:bad.rule,txt:t.slice(0,80)});
    out.push((typeof nameMaskText==="function")?nameMaskText(fb):fb);/* #804: the engine's own stand-in is written from the roster's names AFTER the buttons were masked (generateActions), so it printed a name the story had not given ("Check on Ebonfeather."); it is masked here, where it is made */
  }
  return out;
}
// #914 / B61: live-state "Refresh suggestions" control — per-turn variety memory + cap (3/turn),
// never stored in worldState.lastActions and never carries .qa / data-action (Car Mode isolation).
var SUGGEST_REFRESH_MAX=3;
var _suggestRefreshBusy=false;
var _suggestTurnState={campId:null,turn:-1,shown:[],refreshes:0};
function suggestTurnBucket(){
  var cid=(worldState&&worldState.campId)||null,t=(worldState&&typeof worldState.turn==="number")?worldState.turn:-1;
  if(_suggestTurnState.campId!==cid||_suggestTurnState.turn!==t){
    _suggestTurnState={campId:cid,turn:t,shown:[],refreshes:0};
  }
  return _suggestTurnState;
}
function suggestRecordShown(acts){
  if(!acts||!acts.length)return;
  var b=suggestTurnBucket(),i,j;
  for(i=0;i<acts.length;i++){
    var s=String(acts[i]||"").trim();
    if(!s)continue;
    var sl=s.toLowerCase(),seen=false;
    for(j=0;j<b.shown.length;j++)if(b.shown[j].toLowerCase()===sl){seen=true;break;}
    if(!seen&&b.shown.length<24)b.shown.push(s);
  }
}
function suggestRefreshesLeft(){
  return Math.max(0,SUGGEST_REFRESH_MAX-suggestTurnBucket().refreshes);
}
function canRefreshSuggestions(){
  if(typeof worldState==="undefined"||!worldState||!worldState.character)return false;
  if(worldState.deathScene||worldState.pendingCheck||worldState.downed)return false;
  if(typeof unappliedRefusalNow==="function"&&unappliedRefusalNow())return false;
  if(typeof campaignEnded==="function"&&campaignEnded())return false;
  return true;
}
function createSuggestRefreshBtn(){
  var left=suggestRefreshesLeft();
  var rb=document.createElement("button");
  rb.type="button";
  rb.className="qa-refresh";
  rb.textContent="\u21bb";
  rb.setAttribute("aria-label","New suggested actions");
  rb.setAttribute("title",left>0?("Get different suggestions ("+left+" left this turn)"):"Suggestion refresh limit reached for this turn");
  rb.disabled=left<=0;
  rb.onclick=function(ev){if(ev&&ev.stopPropagation)ev.stopPropagation();refreshSuggestions();};
  return rb;
}
function _removeActionWraps(narEl){
  if(!narEl||!narEl.querySelectorAll)return;
  var wraps=narEl.querySelectorAll(".qa-wrap"),i;
  for(i=0;i<wraps.length;i++)if(wraps[i].parentNode)wraps[i].parentNode.removeChild(wraps[i]);
  var olds=narEl.querySelectorAll("button.qa");
  for(i=0;i<olds.length;i++){var w=olds[i].parentNode;if(w&&w!==narEl&&w.parentNode)w.parentNode.removeChild(w);else if(olds[i].parentNode)olds[i].parentNode.removeChild(olds[i]);}
}
function _appendActionButtons(msgEl,acts){
  if(!msgEl||!acts||!acts.length)return;
  var wrap=document.createElement("div");wrap.className="qa-wrap";
  var _mpPfx=(typeof playerCount==="function"&&playerCount()>1&&activePlayer()&&activePlayer().name)?activePlayer().name+": ":"";
  var i;
  for(i=0;i<acts.length;i++){
    var a=punctuateAction(String(acts[i]||"").trim());
    if(!a)continue;
    var b=document.createElement("button");b.className="qa";b.textContent=_mpPfx+a;
    b.setAttribute("data-action",a);b.setAttribute("title","Tap to edit · hold or Ctrl-click to send");
    b.setAttribute("onclick","sendSuggestedAction(this,event)");
    if(i===3)b.style.borderStyle="dashed";
    wrap.appendChild(b);
  }
  if(canRefreshSuggestions())wrap.appendChild(createSuggestRefreshBtn());
  msgEl.appendChild(wrap);
}
function refreshSuggestions(){
  if(typeof busy!=="undefined"&&busy){if(typeof showToast==="function")showToast("Wait for the turn to finish before refreshing suggestions.");return false;}
  if(_suggestRefreshBusy)return false;
  if(!canRefreshSuggestions())return false;
  if(suggestRefreshesLeft()<=0){if(typeof showToast==="function")showToast("Suggestion refresh limit reached for this turn.");return false;}
  var story=(typeof document!=="undefined"&&document.getElementById)?document.getElementById("story-narrative"):null;
  if(!story)return false;
  var nars=story.querySelectorAll(".msg.narrator");
  if(!nars.length)return false;
  var narEl=nars[nars.length-1];
  var backup=(worldState&&worldState.lastActions instanceof Array)?worldState.lastActions.slice():[];
  if(!backup.length){
    var curBtns=narEl.querySelectorAll("button.qa"),bi;
    for(bi=0;bi<curBtns.length;bi++){var da=curBtns[bi].getAttribute("data-action");if(da)backup.push(da);}
  }
  suggestRecordShown(backup.slice(0,3));
  _removeActionWraps(narEl);
  _suggestRefreshBusy=true;
  return _runSuggestRefresh(narEl,backup);
}
function _appendFourthAction(btnDiv,_mpPfx){
  var _fa=(typeof engineFourthAction==="function")?engineFourthAction():null;
  if(_fa&&_fa.text){
    var _fat=punctuateAction(typeof nameMaskText==="function"?nameMaskText(_fa.text):_fa.text);
    if(typeof disclosureRisk==="function"&&disclosureRisk("[SUGGEST:"+_fat+"]")){
      console.warn("[actions] #912 fourth button suppressed (disclosure risk): \""+_fat+"\"");
    }else{
      var _fb=document.createElement("button");_fb.className="qa";_fb.textContent=_mpPfx+_fat;_fb.setAttribute("data-action",_fat);_fb.setAttribute("title","Tap to edit · hold or Ctrl-click to send");_fb.setAttribute("onclick","sendSuggestedAction(this,event)");_fb.style.borderStyle="dashed";btnDiv.appendChild(_fb);worldState.lastActions.push(_fat);
    }
  }
}
async function _runSuggestRefresh(msgEl,restoreActs){
  var btnDiv=document.createElement("div");
  btnDiv.className="qa-wrap";
  var btns=[],i;
  for(i=0;i<3;i++){var b=document.createElement("button");b.className="qa";b.textContent="…";b.disabled=true;b.style.minWidth="80px";btnDiv.appendChild(b);btns.push(b);}
  msgEl.appendChild(btnDiv);
  var prevActs=suggestTurnBucket().shown.slice();
  var _rTurnAt=worldState.turn;
  var _rMark=campaignMark();
  function _cleanup(){for(var _c=0;_c<3;_c++){if(btns[_c].parentNode)btns[_c].parentNode.removeChild(btns[_c]);}if(btnDiv.parentNode)btnDiv.parentNode.removeChild(btnDiv);}
  try{
    var _rReq=buildPlayerSuggestionRequest({prevActs:prevActs});
    var _rTok=(typeof PLAYER_SUGGESTION_MAX_TOKENS==="number")?PLAYER_SUGGESTION_MAX_TOKENS:300;
    var _rResp=await callGM(_rReq.user,_rReq.system,_rTok,fastModelFor(),{noHistory:true,kind:"actions"});
    if(!campaignStill(_rMark,null)||worldState.turn!==_rTurnAt)throw new Error("stale");
    var rActs=parseSuggestionArray(_rResp);
    if(!rActs||!rActs.length)throw new Error("no fresh suggestions returned");
    if(typeof nameMaskText==="function")rActs=rActs.map(function(a){return nameMaskText(a);});
    rActs=applySuggestionGate(rActs);
    var _mpPfx=(typeof playerCount==="function"&&playerCount()>1&&activePlayer()&&activePlayer().name)?activePlayer().name+": ":"";
    for(i=0;i<3&&i<rActs.length;i++){var a=punctuateAction(rActs[i].trim());btns[i].textContent=_mpPfx+a;btns[i].setAttribute("data-action",a);btns[i].setAttribute("title","Tap to edit · hold or Ctrl-click to send");btns[i].setAttribute("onclick","sendSuggestedAction(this,event)");btns[i].disabled=false;}
    for(;i<3;i++){if(btns[i].parentNode)btns[i].parentNode.removeChild(btns[i]);}
    worldState.lastActions=rActs.slice(0,3);
    suggestTurnBucket().refreshes++;
    suggestRecordShown(rActs.slice(0,3));
    _appendFourthAction(btnDiv,_mpPfx);
    if(canRefreshSuggestions())btnDiv.appendChild(createSuggestRefreshBtn());
    saveAll();
  }catch(err){
    console.warn("[actions] refresh suggestions failed:",err.message);
    if(err.message!=="stale"&&typeof reportError==="function")reportError("actions",err.message,(err&&err.stack)||"");
    _cleanup();
    if(err.message!=="stale"&&campaignStill(_rMark,null)&&worldState.turn===_rTurnAt){
      worldState.lastActions=restoreActs&&restoreActs.length?restoreActs:null;
      if(restoreActs&&restoreActs.length)_appendActionButtons(msgEl,restoreActs);
      if(typeof showToast==="function")showToast("Could not refresh suggestions: "+err.message,5000);
    }
  }
  finally{_suggestRefreshBusy=false;}
}
async function generateActions(msgEl){
  /* #300: a downed hero gets the engine's two moves — no model call, no token, no invented rescue. */
  if(worldState&&worldState.deathScene&&worldState.deathScene.stage==="choose"&&typeof deathChoiceButtons==="function"){var _dcb=deathChoiceButtons();msgEl.insertAdjacentHTML("beforeend",buildActionButtons(_dcb,{noRefresh:true}));worldState.lastActions=_dcb;if(typeof saveAll==="function")saveAll();return;}/* #301 */
  if(worldState&&worldState.deathScene){worldState.lastActions=null;return;}/* #301: no suggestions while Death speaks — the next line is the question */
  if(worldState&&worldState.pendingCheck){worldState.lastActions=null;if(typeof showRollModal==="function")showRollModal();return;}/* #329: the die is the only button while a roll is pending — #677: and the die is a modal (ui-modals.js) */
  if(worldState&&worldState.downed&&typeof downedChoices==="function"){var _dc=downedChoices();msgEl.insertAdjacentHTML("beforeend",buildActionButtons(_dc,{noRefresh:true}));worldState.lastActions=_dc;if(typeof saveAll==="function")saveAll();return;}
  if(unappliedRefusalNow()){var _ra=[REFUSAL_AGAIN];msgEl.insertAdjacentHTML("beforeend",buildActionButtons(_ra));worldState.lastActions=_ra;if(typeof saveAll==="function")saveAll();return;}/* #777 U3: after a refusal the one thing to offer is the same turn again — no model call for suggestions over a refusal's text */
  var btnDiv=document.createElement("div");
  btnDiv.className="qa-wrap";
  var btns=[],i;
  for(i=0;i<3;i++){var b=document.createElement("button");b.className="qa";b.textContent="…";b.disabled=true;b.style.minWidth="80px";btnDiv.appendChild(b);btns.push(b);}
  msgEl.appendChild(btnDiv);
  // t833: keep the outgoing set for the anti-fixation line BEFORE the E26 clear below
  var prevActs=(worldState.lastActions&&worldState.lastActions.slice)?worldState.lastActions.slice(0,3):null;
  worldState.lastActions=null; // clear now (audit E26) — if this call fails, reload won't re-attach the PREVIOUS turn's buttons to the newest narration
  var turnAt=worldState.turn; // race guard: a fast next action can land while this call is in flight
  var _actMark=campaignMark();/* audit X4: the turn number alone matched another campaign at the same turn — its buttons were saved there */
  function _cleanup(){for(var _c=0;_c<3;_c++){if(btns[_c].parentNode)btns[_c].parentNode.removeChild(btns[_c]);}if(btnDiv.parentNode)btnDiv.parentNode.removeChild(btnDiv);}
  try{
    /* #912 (owner ruling 2027-01-01): Player-Eyes-Only suggestion call (suggestions.js) — structurally blind to
       every GM secret (outline, GM truth, dnaHint, held facts, hidden map rooms, ungiven names, unaccepted offers).
       Any stray [SUGGEST:] from the GM is discarded; runs on fastModelFor() (3B). */
    delete worldState.suggestInband;
    var _preq=buildPlayerSuggestionRequest({prevActs:prevActs});
    var _ptok=(typeof PLAYER_SUGGESTION_MAX_TOKENS==="number")?PLAYER_SUGGESTION_MAX_TOKENS:300;
    var resp=await callGM(_preq.user,_preq.system,_ptok,fastModelFor(),{noHistory:true,kind:"actions"});
    if(!campaignStill(_actMark,null)||worldState.turn!==turnAt)throw new Error("stale"); // a newer turn landed, or another campaign is open; discard quietly
    var acts=parseSuggestionArray(resp);
    if(!acts||!acts.length){_cleanup();return;}/* remove the "…" placeholders on an empty result too (audit E25) */
    if(typeof nameMaskText==="function")acts=acts.map(function(a){return nameMaskText(a);});/* #786: belt-and-suspenders mask */
    acts=applySuggestionGate(acts);/* #126 affordance gate — an impossible button is never rendered (fail closed, loud log) */
    /* TODO #1 P3 (D4): in a multi-PC round, label whose options these are. Display prefix ONLY —
       data-action stays the bare action (the queue line re-attaches the name at submit). */
    var _mpPfx=(typeof playerCount==="function"&&playerCount()>1&&activePlayer()&&activePlayer().name)?activePlayer().name+": ":"";
    for(i=0;i<3&&i<acts.length;i++){var a=punctuateAction(acts[i].trim());btns[i].textContent=_mpPfx+a;btns[i].setAttribute("data-action",a);btns[i].setAttribute("title","Tap to edit · hold or Ctrl-click to send");btns[i].setAttribute("onclick","sendSuggestedAction(this,event)");btns[i].disabled=false;}/* #88: punctuated so a tapped suggestion reads as a real sentence and gets a clean TTS pause boundary */
    for(;i<3;i++){if(btns[i].parentNode)btns[i].parentNode.removeChild(btns[i]);}
    worldState.lastActions=acts.slice(0,3);
    suggestRecordShown(acts.slice(0,3));
    /* #305 ② / #912: the fourth, engine-authored button — appended after the model's three, no token,
       masked and checked against disclosureRisk so it can never print an ungiven name or spoiler. */
    _appendFourthAction(btnDiv,_mpPfx);
    if(canRefreshSuggestions())btnDiv.appendChild(createSuggestRefreshBtn());
  }catch(e){console.warn("[actions] suggestion call failed — buttons removed (deliberately quiet in the UI; the turn itself succeeded):",e.message);if(e.message!=="stale"&&typeof reportError==="function")reportError("actions",e.message,(e&&e.stack)||"");/* #777 review: "stale" is the expected race (a newer turn, another campaign) — said on the console, never filed as an error report */_cleanup();}
  finally{saveAll();}/* #280b: the turn's ONE cloud sync — EVERY exit (fresh buttons, the empty result, the failure's honest E26 null, the stale race) converges the server to the truth. R4's local-only save here left the E26 null on the wire while the fresh buttons stayed stranded on this device (the JP0-11 cap skips the mature-save flush), so the other device rendered the newest narration buttonless — the 2026-08-29 field report. One POST per turn, unchanged: the commit no longer arms one. */
}
// ── #96: dialogue attribution via [SAY:] tags — deterministic, no second model call ──────────
// The GM names each line's speaker AT AUTHORING TIME with [SAY:Name] placed just before the
// quote (tag_table: stripped from display like every state tag; no state mutation). This
// replaced the #9 LLM post-pass at v1.447 — the GM knew who spoke while writing, and the
// post-pass paid a second model call to reconstruct that knowledge from the finished prose
// (field evidence 2026-07-26: it misbound lines WITH explicit attribution). Attribution now
// travels inside the response itself: no 400-token speakers call, no wait fuse, no unit cap,
// and muted turns keep their maps (derivation is free). Storage format is UNCHANGED
// ({n:<unitCount>, s:{unitIndex:name}}) — stampTranscriptSpeakers, speakerVoiceMap, the replay
// button, and the sp.n splitter fuse all behave exactly as before; only the map's PRODUCER
// moved from a model call to the pure function below.
//
// (#93 ②, v1.603: speakerSpans() — which grouped units into whole dialogue spans — is DELETED.
// The v1.451 segment-claiming deriver iterates UNITS and never grouped them, so its only caller
// had been its own engine test since that rework. Its surviving concern, that a multi-clause line
// stays one contiguous dialogue run with the attribution outside it, is asserted directly on the
// units in the B14b splitter test.)
// The producer (#96, reworked v1.451 on same-night field evidence). Pure: RAW response + CLEAN
// text in, {n,s} map or null out. The raw text is cut into SEGMENTS at the [SAY:] tags — each
// tag owns every character until the next tag — and each dialogue UNIT is located inside those
// segments with a forward-only cursor, taking its segment's speaker. Unit-level segment claiming
// (v1) matched only each tag's FIRST quote, which the field falsified within hours: real GM
// speeches are MULTI-SPAN ('"Steady," she says. "First time in days…"' — continuations narrated
// flat), and the #93 adjacent-paragraph span merge glued two speakers into ONE span, which both
// silenced the second speaker's tag AND broke opening-prefix matching. Segments fix all of it:
// continuations sit inside their tag's segment, and a merged span's units land in DIFFERENT
// segments and split correctly. Text before the first tag belongs to nobody (narrator), a unit
// not found in any segment is skipped (clean/raw divergence — narrator, never a guess), and
// unknown speaker names still pass through: speakerVoiceMap drops what it cannot resolve.
var SAY_TAG_RE=/\[SAY:([^\]|]+)(?:\|([^\]]*))?\]/g;   // [SAY:Name] or [SAY:Name|mood] — #458: the second field is the line's mood, gated by sayMoodShape (helpers.js)
function _sayNorm(s){return String(s||"").replace(/[“”"]/g,"").replace(/\s+/g," ").replace(/^\s+|\s+$/g,"").toLowerCase();}
// #93 ①b: _sayNorm strips quote marks, which made segment matching QUOTE-BLIND — narration sitting
// in speaker A's segment that happened to contain the text of speaker B's later tagged line captured
// B's line into A's voice, and the forward-only cursor then never reached B's segment at all (probe
// W1: "Frizwick will only say ten out of ten, as always." stole Frizwick's own "Ten out of ten,").
// So a segment is scanned into the same quote-stripped text as before PLUS a parallel mask marking
// which characters sit inside a quoted run, and a key must LAND inside one.
// Two properties the mask has to have, both load-bearing:
//   • quote state CARRIES across segment boundaries — a [SAY:] tag does not reset parity, and the GM
//     may write '"[SAY:X]Ten out of ten," he says.' with the opener in the PREVIOUS segment. Restart
//     it per segment and that correctly-authored shape narrates flat forever, while sayTagCoverage
//     reports it unmapped. (It does NOT also silence buildSayComplianceNudge on that shape —
//     measured: sayTagCoverage's paragraphGaps floor fires there regardless of the map. That
//     detector defect is separate and predates #93; it is recorded in the #93 row.)
//   • state RESETS at a blank-line paragraph break, mirroring splitSentences' per-paragraph _inQ,
//     so mask and unit labels stay coherent. normalizeForTTS turns newlines into spaces, so the
//     break has to be found BEFORE normalizing.
// The mask must see the text splitSentences sees. Two ways the RAW slice differs from the CLEAN
// text, both found by adversarial review of the first cut and both able to produce a WRONG
// CHARACTER VOICE — the exact harm #93 exists to remove:
//   • a quote glyph inside any stripped tag payload ([NPC_NOTE:… she keeps saying "ten out of ten])
//     toggled the mask, so every later key landed unmasked and the WHOLE map was thrown away;
//   • cleanTxt CREATES paragraph breaks the raw does not have, by removing a tag that sat alone on
//     its own line. splitSentences resets its quote state there and the mask did not, so the mask
//     inverted, the correct in-quote hit was rejected, and the forward-only cursor walked on into a
//     LATER speaker's segment and bound the line to them.
// Stripping fixes the first. The second needs more than stripping: when the tag that creates the
// break is the [SAY:] tag itself, its two slices end and begin with a lone newline each, so no
// per-slice split can see it — hence the `tail` seam carried on the shared state object.
// cleanTxt's own regexes are reused so the two cannot drift, but applied SILENTLY: cleanTxt's
// unknown-tag catch-all warns, and warning once per segment per turn would be permanent console noise.
function _sayStripTags(s){
  s=String(s||"");
  if(typeof _CT_TAGS!=="undefined")s=s.replace(_CT_TAGS,"");
  if(typeof _CT_BARE!=="undefined")s=s.replace(_CT_BARE,"");
  return s.replace(/\[[A-Z][A-Z_]{2,}(?::[^\]]*)?\]/g,"").replace(/\[[A-Z][A-Z_]{2,}(:[^\]]*)?\s*$/,"");
}
function _saySegScan(rawSlice,state){
  var _s=_sayStripTags(rawSlice);
  var _head=(_s.match(/^\s*/)||[""])[0];
  if(state.tail&&/\n\s*\n/.test(state.tail+_head))state.inQ=false;   // the break straddles the tag cut
  if(/\S/.test(_s))state.tail=(_s.match(/\s*$/)||[""])[0];else state.tail=(state.tail||"")+_s;
  var chunks=_s.split(/\n\s*\n/),text="",mask=[],para=[],ci,k,ch,norm;
  for(ci=0;ci<chunks.length;ci++){
    if(ci>0)state.inQ=false;                          // paragraph break — parity restarts
    norm=TTS._textPrep.normalizeForTTS(chunks[ci]);
    if(norm&&text){text+=" ";mask.push(false);para.push(true);}       // the break itself is one space, as _sayNorm would collapse it
    for(k=0;k<norm.length;k++){
      ch=norm.charAt(k);
      if(ch==='"'||ch==="“"||ch==="”"){state.inQ=!state.inQ;continue;}
      if(ch===" "&&(!text||text.charAt(text.length-1)===" "))continue;
      text+=ch.toLowerCase();mask.push(state.inQ);para.push(ci>0);/* P4a: continuation paragraphs of a segment own no voice */
    }
  }
  while(text.charAt(text.length-1)===" "){text=text.slice(0,-1);mask.pop();para.pop();}
  return {text:text,mask:mask,para:para};
}
/* #481 E1: a dropped mood is SAID — one toast per session with the count; every drop still warns in the console. */
var _sayMoodToasted=false;
function _sayMoodToastReset(){_sayMoodToasted=false;}
function deriveSpeakerMapFromTags(raw,clean){
  if(!raw||typeof TTS==="undefined"||!TTS._textPrep)return null;
  SAY_TAG_RE.lastIndex=0;
  // Segment text must pass through the SAME character rewrites the units underwent (splitSentences
  // runs normalizeForTTS: emphasis stripped, em/en-dash -> ", ", "..." -> "…") or a dash/markdown
  // inside a quoted line makes its 48-char key unfindable and the line narrates flat.
  var segs=[],m,prevEnd=0,prevName=null,prevMood="",sawTag=false,qs={inQ:false},moodDrops=0;
  while((m=SAY_TAG_RE.exec(raw))){
    sawTag=true;
    segs.push(_sayCarry({name:prevName,mood:prevMood},_saySegScan(raw.slice(prevEnd,m.index),qs)));
    var nm=String(m[1]).replace(/^\s+|\s+$/g,"");
    prevName=nm||null;                                // [SAY: ] with a blank name owns its segment as narrator
    /* #458: a mood rides ITS tag's segment only — the next tag without one carries none (Inworld's own carry-forward
       rule, made explicit per tag). A mood failing the shape is dropped LOUDLY; the speaker binding is untouched. */
    prevMood="";
    if(m[2]!==undefined&&/\S/.test(m[2])){prevMood=sayMoodShape(m[2]);if(!prevMood){moodDrops++;}if(!prevMood)console.warn("[speakers] mood dropped for "+(nm||"(narrator)")+" — not a short phrase (letters, spaces, commas, hyphens; up to "+SAY_MOOD_MAX+" characters): "+String(m[2]).slice(0,60));}
    prevEnd=SAY_TAG_RE.lastIndex;
  }
  if(moodDrops&&!_sayMoodToasted&&typeof showToast==="function"){_sayMoodToasted=true;showToast("⚠ "+moodDrops+" voice mood"+(moodDrops>1?"s":"")+" dropped — the GM wrote more than a short phrase (details in the console; shown once per session)");}
  if(!sawTag)return null;
  segs.push(_sayCarry({name:prevName,mood:prevMood},_saySegScan(raw.slice(prevEnd),qs)));
  var units=TTS._textPrep.splitSentences(clean,null,true);
  var out={},moods={},anyMood=false,kept=0,si=0,off=0,i;
  for(i=0;i<units.length;i++){
    var u=units[i];
    if(!u)continue;
    // A unit the splitter FLATTENED (#93 ①) is narration for voicing purposes but still holds real
    // quoted text in the raw, so it must consume the forward-only cursor: leaving it unconsumed let
    // its text stay claimable and capture a LATER speaker's identical tagged line into the wrong voice.
    var _isFlat=!!u.flat;
    if((u.spk===null||u.spk===undefined)&&!_isFlat)continue;   // narration keeps the narrator, always
    var key=_sayNorm(u.text).slice(0,48);
    if(!key)continue;
    var j=si,hit=-1;
    while(j<segs.length){
      var from=(j===si)?off:0;
      for(;;){
        hit=segs[j].text.indexOf(key,from);
        if(hit<0)break;
        if(segs[j].mask[hit])break;                   // the hit must START inside a quoted run
        from=hit+1;                                   // a narration echo of the line — keep looking
      }
      if(hit>=0)break;
      j++;
    }
    if(j>=segs.length)continue;                       // not in any segment — narrator, cursor unmoved
    si=j;off=hit+key.length;                          // forward-only: repeated identical lines bind in order
    if(_isFlat)continue;                              // cursor advanced, but a flattened unit takes no voice
    /* P4a (owner ruling 2026-08-13): ALL quotes must be tagged — including each new paragraph of a
       continuing speech. A hit in a CONTINUATION paragraph of the segment consumes the cursor (it
       is real quoted text, so later speakers cannot steal it) but takes NO voice: the narrator
       reads it flat and sayTagCoverage counts it missing, so the compliance channel demands the
       tag. This retired the inherited-voice guess and the parity-discriminator debate with it. */
    if(segs[j].name&&!(segs[j].para&&segs[j].para[hit])){out[i]=segs[j].name;kept++;if(segs[j].mood){moods[i]=segs[j].mood;anyMood=true;}}
  }
  if(!kept)return null;
  var map={n:units.length,s:out};if(anyMood)map.m=moods;/* #458: m beside s, only when a tag carried a mood — the storage shape of a moodless map is unchanged */
  return map;
}
function _sayCarry(seg,scan){seg.text=scan.text;seg.mask=scan.mask;seg.para=scan.para;return seg;}

/* #168: the SAY compliance detector reads the same dialogue units and ownership map as playback.
   Counts of quote glyphs are not evidence: a single tag can intentionally own multiple speech
   spans. Deterministic gaps are (a) dialogue units playback could not map and (b) a new dialogue
   paragraph whose first quote has no tag before it in that paragraph. */
function sayTagCoverage(raw,clean){
  raw=String(raw||"");clean=String(clean||"");
  if(typeof TTS==="undefined"||!TTS._textPrep)return null;
  var units=TTS._textPrep.splitSentences(clean,null,true),sp=deriveSpeakerMapFromTags(raw,clean),dialogue=0,mapped=0,i;
  for(i=0;i<units.length;i++){
    if(!units[i]||units[i].spk===null||units[i].spk===undefined)continue;
    /* P4a: a SHORT fully-enclosed quote carrying no punctuation at all ("the Whisper Gate", a song
       title, a nickname) is a scare/name quote, not speech — real dialogue fragments carry their
       comma or terminal mark inside the quotes. Exempt from COVERAGE only; playback already reads
       unmapped units in the narrator's voice, so there is nothing to mis-voice. */
    var _ut=String(units[i].text||"");
    if(/^["“][^"“”]{1,40}["”]$/.test(_ut)&&!/[.,!?;:…]/.test(_ut))continue;
    dialogue++;if(sp&&sp.s&&Object.prototype.hasOwnProperty.call(sp.s,i))mapped++;
  }
  var missing=Math.max(0,dialogue-mapped),paragraphGaps=0,paras=raw.replace(/\r\n/g,"\n").split(/\n\s*\n/);
  for(i=0;i<paras.length;i++){
    var p=paras[i],qm=p.search(/["“]/),plain=p.replace(/^\s*(?:\[[A-Z][A-Z_]{1,}(?::[^\]]*)?\]\s*)*/,"");
    if(qm<0||!(p.slice(qm+1).match(/["”]/)))continue;
    /* A paragraph-initial quote is a deterministic new spoken line. Attribution syntax is the
       second deterministic shape. Interior scare quotes in narration are not a speaker boundary. */
    var spoken=/^["“]/.test(plain)||/["”]\s*,?\s*(?:(?:[A-Z][A-Za-z'’-]*|he|she|they)\s+){0,4}(?:says?|said|asks?|asked|answers?|answered|whispers?|whispered|murmurs?|murmured)\b/.test(p);/* P4a: no /i — lowercase words matched the name slot and scare-quoted nouns in narration read as speech */
    if(spoken&&!/\[SAY:[^\]]+\]/.test(p))paragraphGaps++;/* P4a: a tag ANYWHERE in the paragraph is compliance — the old before-the-quote anchor nagged tag-inside-quote and tripped on quotes inside stripped payloads */
  }
  if(paragraphGaps>missing)missing=paragraphGaps;
  return {dialogue:dialogue,mapped:mapped,missing:missing,paragraphGaps:paragraphGaps};
}

// Stored NAMES -> live voice ids. Deliberately resolved at speak time, not at write time, so
// rebinding a character's voice retroactively re-voices every past turn they speak in.
// The `n` check is the splitter fuse — see the test for why it exists.
function speakerVoiceMap(sp,text){
  if(!sp||!sp.s||typeof TTS==="undefined"||!TTS._textPrep)return null;
  var units=TTS._textPrep.splitSentences(text,null,true);
  if(units.length!==sp.n){
    console.warn("[speakers] unit count moved ("+sp.n+" stored, "+units.length+" now) — dropping the speaker map for this passage; it will narrate in one voice");
    return null;
  }
  var out=null;
  Object.keys(sp.s).forEach(function(k){
    var ch=_speakerChar(sp.s[k]);
    if(!ch)return;
    var vid=TTS.characterVoiceId(ch);
    if(!vid)return;
    if(!out)out={};
    out[parseInt(k,10)]=vid;
    var _ix=parseInt(k,10),_sl=TTS.characterVoiceSlots?TTS.characterVoiceSlots():[],_si;/* #456: every cloud slot's pin rides under providers.<id>; the delivery direction under directions */
    for(_si=0;_si<_sl.length;_si++){var _s=_sl[_si];if(_s.speakerMap===false||!ch[_s.field])continue;if(!out.providers)out.providers={};if(!out.providers[_s.provider])out.providers[_s.provider]={};out.providers[_s.provider][_ix]=ch[_s.field];}
    if(ch.voiceDirection){if(!out.directions)out.directions={};out.directions[_ix]=ch.voiceDirection;}
    var _vr=Number(ch.voiceRate)||0;if(_vr){if(!out.rates)out.rates={};out.rates[_ix]=_vr;}/* #457: an assigned speed rides, 1.0 included; unassigned follows the provider rate */
    if(sp.m&&sp.m[_ix]){if(!out.moods)out.moods={};out.moods[_ix]=sp.m[_ix];}/* #458: the line's mood, persisted with the speaker; rides only with a resolved speaker, like directions and rates */
  });
  return out;
}
// Alias-tolerant lookup: the model may write "Belor" for the sheet filed as "Sheriff Belor Hemlock".
function _speakerVoiceSubject(name){
  var nm=(typeof resolveNpcName==="function")?resolveNpcName(name):name;
  var _spc=(typeof findCompanionChar==="function")?findCompanionChar(nm):null;if(_spc&&_spc.name)nm=_spc.name;/* #370: "Morwen" and "Morwen Zethran" are one speaker */
  if(!worldState)return null;
  var c=worldState.character;
  if(c&&c.name===nm)return {char:c,owner:c};
  var ns=worldState.npcs||[],i;
  for(i=0;i<ns.length;i++)if(ns[i]&&(ns[i].name===nm||(_spc&&ns[i].charSheet===_spc)))return speakerSubjectOfRow(ns[i],ns[i].name);
  return null;
}
function _speakerChar(name){var s=_speakerVoiceSubject(name);return s?s.char:null;}

// #96b/#174: PIN the auto-cast pick on first speech. The name-hash is stable turn to turn, but a
// bench edit re-deals every unpinned character. Sheetless roster NPCs keep the pin on their world
// record; a generated sheet inherits it. Assigned voices remain untouched and user-recastable.
function pinAutoCastVoices(sp){
  if(!sp||!sp.s||typeof TTS==="undefined"||!TTS.autoCastVoiceId)return false;
  var seen=keyedDict(),pinned=false,k,nm,sub,ch,v;
  for(k in sp.s){
    nm=sp.s[k];
    if(seen[nm])continue;
    seen[nm]=1;
    sub=_speakerVoiceSubject(nm);
    ch=sub&&sub.char;
    if(!sub||!ch)continue;
    /* Fable review 2026-09-11 (Brief A): the Speechify fill runs BEFORE the Piper guard — it used to sit below
       `continue`-on-voiceId, so a speaker who already had a Piper backup (every character of every pre-v1.905
       campaign) never received a Speechify pin, and two speakers sharing a backup collapsed onto one actor. */
    if(TTS.assignCharacterVoices&&TTS.characterVoiceSlots){var _vps=TTS.characterVoiceSlots(),_vpi;for(_vpi=0;_vpi<_vps.length;_vpi++){var _vp=_vps[_vpi];if(_vp.speakerMap===false||sub.owner[_vp.field])continue;var _vpChar={name:ch.name,gender:ch.gender,pronouns:ch.pronouns,voiceId:sub.owner.voiceId||""};TTS.assignCharacterVoices(_vpChar,null,_vp.provider);if(_vpChar[_vp.field]){sub.owner[_vp.field]=_vpChar[_vp.field];pinned=true;}}}/* #456: every cloud slot, not only Speechify */
    if(sub.owner.voiceId)continue;
    v=TTS.autoCastVoiceId(ch);
    if(!v)continue;
    sub.owner.voiceId=v;
    pinned=true;
    console.info("[speakers] pinned voice "+v+" to "+nm+" (auto-cast, now permanent — change it on their NPC card)");
  }
  return pinned;
}
// Attribution derives SYNCHRONOUSLY from the response's own [SAY:] tags (#96) — nothing waits on
// a network call, and derivation is free, so the map is stamped even while MUTED (the old
// post-pass skipped muted turns to save a model call, which left their replays voiceless
// forever). Every failure path is "narrate flat": a throw here must never cost the read itself.
// #272 D1 split the old narrateWithSpeakers in two: the SYNC half below does derivation + every
// worldState write (the .sp stamp, auto-cast voice pinning) with NO save and NO audio, so
// commitGmTurn can run it BEFORE its single commit save — the old post-save stamp invalidated
// the compression memo and forced a second full-transcript LZ pass on 88-95% of live turns (f70).
function deriveAndStampSpeakers(clean,raw,entry,trOwn){
  if(typeof TTS==="undefined")return null;
  var sp=null;
  try{sp=deriveSpeakerMapFromTags(raw,clean);}catch(e){console.warn("[speakers] tag derivation failed — narrating in one voice:",e&&e.message);}
  if(!sp)return null;
  stampTranscriptSpeakers(entry,sp,trOwn);/* #177: the OWNING array rides with the entry */
  try{pinAutoCastVoices(sp);}catch(e2){console.warn("[speakers] voice pinning failed (read unaffected):",e2&&e2.message);}
  return sp;
}
// #800 (owner 2026-11-28): the voices of a STORY passage. With Character voices off (Voice Settings) there is no map, so
// the narrator reads every line, moods and directions included. The auto-read and the replay button both ask here; a
// talk with a character (companion-talk.js) asks speakerVoiceMap itself and keeps the character's own voice.
function narrationVoiceMap(sp,text){
  if(typeof TTS!=="undefined"&&typeof TTS.characterVoicesOn==="function"&&!TTS.characterVoicesOn())return null;
  return speakerVoiceMap(sp,text);
}
// #272 D1: the AUDIO half — zero state writes.
function speakNarration(clean,sp){
  if(typeof TTS==="undefined")return;
  if(!TTS.isOn()&&!(typeof carMode!=="undefined"&&carMode))return;   // muted: map kept, no read
  var _stk=(typeof rollStakeSpeech==="function"&&typeof worldState!=="undefined"&&worldState)?rollStakeSpeech(worldState.pendingCheck):"";/* #750: the stake rides the tag, which the prose never carries — a listener hears it after the narration, in the narrator's voice (the speaker map is cut over `clean` alone) */
  if(!String(clean+_stk).trim())return;/* #767: a roll request with no prose and no stake has nothing to read */
  TTS.speakResponse(clean+_stk,sp?narrationVoiceMap(sp,clean):null);
}
// Narration entry point for a NON-commit caller (rerollLast) — derive+stamp, persist, speak.
// commitGmTurn no longer routes through here: it calls the halves itself around its single save.
function narrateWithSpeakers(clean,raw,narEl,entry,trOwn){
  var sp=deriveAndStampSpeakers(clean,raw,entry,trOwn);
  if(sp){
    if(narEl)narEl._sp=sp;   // the per-message replay button reads this at click time
    saveAll();
  }
  speakNarration(clean,sp);
}
function buildActionButtons(acts,opts){
  if(!acts||!acts.length)return"";
  var h='<div class="qa-wrap">',i;
  for(i=0;i<acts.length;i++){var _ea=escHtml(punctuateAction(acts[i]));h+='<button class="qa" title="Tap to edit · hold or Ctrl-click to send" onclick="sendSuggestedAction(this,event)" data-action="'+_ea+'">'+_ea+'</button>';}/* escape model-authored action text (audit E81); #88: punctuate here too, so reload/campLoad also covers pre-#88 stored worldState.lastActions */
  if(!(opts&&opts.noRefresh)&&canRefreshSuggestions()){
    var _rl=suggestRefreshesLeft(),_rt=_rl>0?("Get different suggestions ("+_rl+" left this turn)"):"Suggestion refresh limit reached for this turn";
    h+='<button type="button" class="qa-refresh" aria-label="New suggested actions" title="'+escHtml(_rt)+'" onclick="refreshSuggestions()"'+(_rl<=0?' disabled':'')+'>&#8635;</button>';
  }
  return h+"</div>";
}
// Fetch the Character Library once and cache it; legacy candidates are drawn from this (server-side)
// pool rather than from other campaigns. Async, so checkLegacyCharacter rolls against the cache.
function loadLegacyLibrary(){
  if(!legacyCharsOn||legacyLibLoading)return;
  if(typeof storageAdapter==="undefined"||!storageAdapter.listCharacterLibrary)return;
  legacyLibLoading=true;
  storageAdapter.listCharacterLibrary(function(err,list){
    legacyLibLoading=false;
    if(!err&&list&&typeof list.length==="number")legacyLibCache=list;
  });
}
function checkLegacyCharacter(){
  if(!legacyCharsOn||!worldState)return;
  if(!worldState.legacyCharsUsed)worldState.legacyCharsUsed=[];
  if(worldState.pendingLegacy)return;
  if(Math.random()*100>=legacyChancePct)return;
  // Draw from the Character Library (server-side). If not cached yet, kick off the fetch and skip this
  // roll — the next new-NPC roll will have data. Requires a server connection.
  if(!legacyLibCache){loadLegacyLibrary();return;}
  var lib=legacyLibCache,candidates=[],i;
  for(i=0;i<lib.length;i++){
    var ch=lib[i]&&lib[i].character?lib[i].character:lib[i];
    if(!ch||!ch.name)continue;
    if(worldState.legacyCharsUsed.indexOf(ch.name)>=0)continue;
    if(worldState.character&&ch.name===worldState.character.name)continue;
    if(wsNpcByName(ch.name))continue;/* already an NPC in this campaign (#7: shared lookup) */
    candidates.push(ch);
  }
  if(!candidates.length){if(legacyChancePct>=100&&typeof console!=="undefined")console.warn("[legacy] enabled and rolled, but no eligible character in the Character Library (need a saved library character that isn't the current PC or already met; requires server connection).");return;}
  var pick=candidates[Math.floor(Math.random()*candidates.length)];
  /* #599 (b5), review (b) 7: the legacy pick is a DOOR — the registry admits the library copy (the version gate (a), the name heals
     #100/#221, the clamp, the portable relationship adapter, the item canon) on a detached copy; pendingLegacy is built from the
     healed copy, never from the raw library sheet */
  var _ad=sheetAdmit(pick,{door:"legacy character "+(pick.name||""),mode:"cross",rel:"@legacy:"+pick.name,portable:true});
  if(!_ad.ok)return;pick=_ad.sheet;
  // Capture the FULL identity so the legacy NPC is portrayed consistently — same person, gender,
  // relationships and gear as in their own tale (fixes #18: Ammut forgot his wives + got mis-gendered).
  worldState.pendingLegacy={
    name:pick.name,gender:pick.gender||"",cls:pick.cls||"",ancestry:pick.subraceNm||pick.ancestry||"",
    level:pick.level||1,age:pick.age||"",appear:pick.appear||"",mark:pick.mark||"",
    backstory:pick.backstory||"",trait:pick.trait||"",flaw:pick.flaw||"",motivation:pick.motivation||"",
    alignment:pick.actualAlignment||pick.statedAlignment||"",deity:pick.deity||"",
    relationships:(pick.relationships||[]).slice(0,8),relationshipAxisProposals:(pick.relationshipAxisProposals||[]).slice(0,8),inventory:invSnapshot(pick.inventory).slice(0,12),/* #599 (c): the admitted copy's rows, detached (§4.2) */
    queuedAt:worldState.turn};
  saveCore();
  if(typeof showToast==="function")showToast("☠ A familiar face approaches...");
}
// audit E1: a single big [XP:] can cross several levels at once (an act reward, or a
// low-level char handed a large award). The old one-shot form granted HP once, only the
// TOP level's feature, and fired at most one modal — so a 1→10 jump skipped Lv2-9 features,
// most HP, and the archetype. Loop per level like checkCompanionLevelUp already does, then
// queue the modals owed across the whole span (archetype first, then each stat bump).
// #284 (Sol brief 36): owed level-up choices are SAVE STATE — worldState.levelUpOwed, keyed by the
// character they belong to: {"<name>":{bumps:N,spells:[{tier,count,pool,source}]}}. The old
// module-variable queues were page-lifetime: checkLevelUp committed the LEVEL durably, then a
// reload (or device handoff) before the forced modals completed cleared the queues, and the same
// XP could never rebuild them (newLvl <= c.level returns immediately) — earned archetype/stat/
// spell picks stranded forever. Keying by character also closes two latent leaks the module vars
// carried: a campaign switch and a mid-owe PC swap both offered one character's picks to another.
// Absent = nothing owed. HONEST LIMIT: pre-#284 stranded bumps/picks are NOT reconstructed — the
// schema has no creation-stat baseline and pre-C2 saves never got picks at all, so inventing owed
// records could double-grant; the archetype, which IS deterministic, self-heals via
// levelUpArchetypeDue. Drained by sbConfirm/spuConfirm in the creation-flow order
// (archetype modal → stat bumps → spell picks); re-surfaced by resurfaceLevelUpOwed at boot and
// by the sendAction guard before the next turn.
function _luOwed(){
  if(!worldState.levelUpOwed)worldState.levelUpOwed=keyedDict();
  var nm=(worldState.character&&worldState.character.name)||"?";
  if(!worldState.levelUpOwed[nm])worldState.levelUpOwed[nm]={bumps:0,spells:[]};
  return worldState.levelUpOwed[nm];
}
// #284: deterministic archetype reconstruction — a level-3+ player character with no committed
// archetype (and a class that HAS archetypes) is owed the milestone, whatever stranded it: the
// wizard forces the pick at creation for L3+ starts and checkLevelUp forces it at the 3-crossing,
// so a null archetype at L3+ is always a defect state. pickArchetype's catch-up grant (rows
// 3..current, deduped, + the archetype tier schedule) makes the late ask COMPLETE. #192
// archetype-less custom classes stay exempt (an empty wireClose:false modal would soft-lock).
function levelUpArchetypeDue(){
  var c=worldState&&worldState.character;
  return !!(c&&c.level>=3&&!c.archetype&&((classDef(c.cls)||{}).archetypes||[]).length);
}
// #284: the one re-surface seam — boot (ui-boot init, the #81 pendingItemDefs precedent) and the
// sendAction guard both call this. Creation-flow order; returns whether a milestone was opened.
// #302 (owner ruling 2026-09-03): NO XP migration. When the curve changes, a character whose
// banked XP now clears a higher gate simply levels on load — player through checkLevelUp (owed
// archetype/bump/spell picks queue exactly as in play and resurface right after), companions
// through their silent auto-level. Idempotent: a second call with no new XP changes nothing.
function relevelOnLoad(){
  if(!worldState||!worldState.character)return;
  var c=worldState.character;
  healAbilitySheets();/* #487: the sheets are whole before any level lands on them */
  healCoin();/* #598: every purse in copper, however the sheet arrived */
  if(typeof c.xp==="number"&&typeof getLvl==="function"&&getLvl(c.xp)>(c.level||1))checkLevelUp();
  var i,ns=worldState.npcs||[];
  for(i=0;i<ns.length;i++){var n=ns[i];if(!n||!n.partyMember||!n.charSheet)continue;if(typeof npcIsDead==="function"&&npcIsDead(n))continue;checkCompanionLevelUp(n.charSheet);}
}
function resurfaceLevelUpOwed(){
  if(typeof relevelOnLoad==="function")relevelOnLoad();/* #302: the curve applies before any owed pick is surfaced */
  if(typeof document==="undefined"||!worldState||!worldState.character)return false;
  if(levelUpArchetypeDue()){if(!document.getElementById("arch-modal"))showArchetypeModal();return true;}
  var lo=_luOwed();
  if(lo.bumps>0){if(!document.getElementById("sb-modal"))showStatBumpModal();return true;}
  if(lo.spells.length){maybeShowSpellUnlock();return true;}
  return false;
}
// #349 (owner ruling 2026-09-05): levels LAND AT CAMP. XP accrues the moment it is earned, but the
// level itself arrives at the next long rest — every owed level, for the whole party, together, and
// HP and mana fill to the NEW maximums after the levels apply (no camp → level → camp again). Three
// companions levelling on one page refresh (#340) was the symptom; a level is a world event and this
// gives it a place in world time. Every gate-crossing path still calls checkLevelUp /
// checkCompanionLevelUp; without {land:true} they only mark readiness (one toast per gate) and
// return. landOwedLevels() is the ONE landing site, called from restSpells before the heal.
function levelReadyMark(c,newLvl){
  if(c.levelReady===newLvl)return;c.levelReady=newLvl;
  if(typeof showToast==="function")showToast("\u2605 "+(c.name||"?")+" has the experience for Lv "+newLvl+" \u2014 rest to claim it");
}
function landOwedLevels(){
  if(!worldState||!worldState.character)return 0;var n=0,c=worldState.character;
  if(typeof c.xp==="number"&&getLvl(c.xp)>(c.level||1)){checkLevelUp({land:true});n++;}
  var party=(typeof livingPartyCompanions==="function")?livingPartyCompanions():[],i;
  for(i=0;i<party.length;i++){var cs=party[i].charSheet;if(cs&&typeof cs.xp==="number"&&getLvl(cs.xp)>(cs.level||1)){checkCompanionLevelUp(cs,{land:true});n++;}}
  return n;
}
function checkLevelUp(opts){
  if(!worldState)return;var c=worldState.character,newLvl=getLvl(c.xp);if(newLvl<=c.level){delete c.levelReady;return;}
  if(typeof LEVELS_LAND_AT_REST!=="undefined"&&LEVELS_LAND_AT_REST&&!(opts&&opts.land)){levelReadyMark(c,newLvl);return;}/* #349: mark, do not land */
  delete c.levelReady;
  var oldLvl=c.level,i,cls=classDef(c.cls);/* #72 C6 ①: THE class lookup */
  if(!c.abilities)c.abilities=[];
  var totalHp=0,bumpsOwed=0,newFeatures=[],newFeatNames=[];/* owner 2026-08-24: names feed the gain toasts */
  while(c.level<newLvl){
    c.level++;
    var conMod=c.stats&&typeof c.stats.CON==="number"?Math.floor((c.stats.CON-10)/2):0;
    var hpGain=cls?hpGainPerLevel(cls.hd,conMod):3;/* #11②: shared formula (unknown-class fallback 3 unchanged) */
    c.maxHp+=hpGain;c.hp+=hpGain;totalHp+=hpGain;
    // C6 ②: level rows come from the class bible — class rows (2/5/7/9/11/13/15/17) plus, once
    // an archetype is committed, its rows (6/10/14/18 + capstone 20). Features are NAMED
    // ({nm,ds}), not the legacy "Lv5" string blobs. Only the level being crossed RIGHT NOW is
    // read here; archetype rows a sheet missed are healAbilitySheets' job (#487 retired the C6
    // "no retroactive grants" rule for them). abilityGrant never pushes a name the sheet holds.
    var _lvFeats=classFeaturesAt(c.cls,c.level).concat(archFeaturesAt(c.cls,c.archetype,c.level)),_lf;
    for(_lf=0;_lf<_lvFeats.length;_lf++){if(!abilityGrant(c,_lvFeats[_lf],worldState.turn))continue;newFeatures.push(_lvFeats[_lf].nm+" — "+_lvFeats[_lf].ds);newFeatNames.push(_lvFeats[_lf].nm);}
    if(STAT_BUMP_LEVELS.indexOf(c.level)>=0)bumpsOwed++;
  }
  // #72 C2: queue the picks for every tier unlocked by this level change. A fill-phase blank
  // bench is skipped LOUDLY, never queued — an empty picker would be a dead modal.
  var _unl=spellUnlocksCrossed(c.cls,c.archetype,oldLvl,newLvl),_ui2;
  for(_ui2=0;_ui2<_unl.length;_ui2++){
    if(!_unl[_ui2].pool.length){console.info("[levelup] spell tier "+_unl[_ui2].tier+" unlocked at L"+_unl[_ui2].level+" but its bench is a fill-phase blank — no picks to offer (see class_bible)");continue;}
    _luOwed().spells.push({tier:_unl[_ui2].tier,count:SPELL_UNLOCK_PICKS[String(_unl[_ui2].tier)]||1,pool:_unl[_ui2].pool.slice(),source:_unl[_ui2].source});/* #284: durable */
    addMsg("system","✨ Spell tier "+_unl[_ui2].tier+" unlocked — choose "+(SPELL_UNLOCK_PICKS[String(_unl[_ui2].tier)]||1)+" new spell"+((SPELL_UNLOCK_PICKS[String(_unl[_ui2].tier)]||1)>1?"s":"")+".");
  }
  if(typeof Sound!=="undefined")Sound.play("click_glass");/* #7: the attention sound fires BEFORE the message so it claims the playIfQuiet window (the toast-level poke must not double up) */
  addMsg("system","Level up! "+oldLvl+" -> "+newLvl+" | HP +"+totalHp+" (now "+c.maxHp+")");
  for(i=0;i<newFeatures.length;i++)addMsg("narrator","<p><em>"+newFeatures[i]+"</em></p>");
  // Owner request 2026-08-24 ("I had to go into his sheet to see what changed"): the feed lines
  // above land BEFORE the GM's prose renders and scroll straight out of view — the toast is the
  // attention channel. Name the character and every gained ability; the feed keeps the full desc.
  showToast("⬆ "+c.name+" reached level "+newLvl+"!");
  if(newFeatNames.length)showToast("★ "+c.name+" gained "+(newFeatNames.length>1?"new abilities: ":"a new ability: ")+newFeatNames.join(", "));
  if(newFeatures.length)updateAbPanel(true);
  _luOwed().bumps+=bumpsOwed;/* #284: durable */
  if(oldLvl<3&&newLvl>=3&&!c.archetype&&((classDef(c.cls)||{}).archetypes||[]).length)showArchetypeModal(); // archetype first; pickArchetype then drains the bump queue. #192: an archetype-less custom class skips the milestone — an empty wireClose:false modal would soft-lock the game
  else maybeShowLevelBump();
}
// Show the next owed stat-bump modal, if any. Called after the archetype pick and after each
// bump confirm so a jump that crosses both level 4 and 8 presents both, one at a time.
function maybeShowLevelBump(){if(_luOwed().bumps>0){showStatBumpModal();return;}maybeShowSpellUnlock();/* #72 C2: spell picks after the bump queue drains */}
function maybeShowSpellUnlock(){
  var _lo=_luOwed();
  if(!_lo.spells.length)return;
  if(typeof document==="undefined")return;/* headless: the queue survives (in the SAVE, #284); the picker is a DOM surface */
  if(document.getElementById("spu-modal"))return;
  showSpellUnlockModal(_lo.spells[0]);
}
// #72 C2: the tier-unlock picker — the creation picker's rhythm (bench list + bible one-liners,
// pick exactly N) as a milestone modal in the stat-bump house style. Forced choice: no ×, no
// outside-close (same as the archetype/bump milestones); already-known spells are filtered by
// base name so a re-shown modal can never offer a duplicate.
// #340 (owner call 2026-09-05): three party members levelled in one refresh and the milestone modals
// never said WHOSE pick this was. ONE header for all three (archetype / stat bump / spell unlock):
// the character's name on top, the kicker beneath. escHtml — names are player text.
function _milestoneHead(c,kicker){
  return "<div id='ms-name' style='font-size:20px;font-weight:bold;color:var(--t0);margin-bottom:2px;'>"+escHtml((c&&c.name)||"?")+"</div>"
    +"<div style='font-size:10px;text-transform:uppercase;color:var(--acc);margin-bottom:6px;'>"+kicker+"</div>";
}
function showSpellUnlockModal(unl){
  var c=worldState.character,have=keyedDict(),i;
  for(i=0;i<(c.spells||[]).length;i++)have[capBaseName(c.spells[i].nm)]=1;
  var pool=[];for(i=0;i<unl.pool.length;i++){if(!have[capBaseName(unl.pool[i])])pool.push(unl.pool[i]);}
  if(!pool.length){/* everything on the bench already known (GM grants, prior picks) — nothing to offer */
    console.info("[levelup] tier "+unl.tier+" unlock: the whole bench is already known — pick skipped");
    _luOwed().spells.shift();saveAll();maybeShowSpellUnlock();return;
  }
  var need=Math.min(unl.count,pool.length);
  window._spuPicks=[];window._spuNeed=need;window._spuTier=unl.tier;
  var ch="";
  for(i=0;i<pool.length;i++){
    var ds=(typeof spellPickDesc==="function")?spellPickDesc(pool[i]):"";
    ch+="<div class='sc' id='spu-opt-"+i+"' onclick='spuToggle("+i+")' data-nm=\""+pool[i].replace(/"/g,"&quot;")+"\" style='text-align:left;padding:12px 14px;margin-bottom:8px;'><div class='nm' style='font-size:14px;'>"+pool[i]+"</div>"+(ds?"<div class='sb' style='font-size:11px;color:var(--t2);margin-top:3px;'>"+ds+"</div>":"")+"</div>";
  }
  modalShell("spu-modal",_milestoneHead(c,"Tier "+unl.tier+" Spells Unlocked")+"<div style='font-size:13px;color:var(--t1);margin-bottom:12px;'>Choose "+need+" — <span id='spu-count'>0</span>/"+need+" selected.</div><div id='spu-list' style='max-height:min(672px,60vh);overflow-y:auto;padding-right:4px;'>"+ch+"</div><div id='spu-warn' style='color:var(--red);font-size:12px;margin:6px 0;'></div><button id='spu-confirm' onclick='spuConfirm()' style='width:100%;padding:12px;margin-top:6px;'>Confirm</button>",
    {overlayExtra:"overflow-y:auto;",maxWidth:480,wireClose:false});
}
function spuToggle(i){
  var el=document.getElementById("spu-opt-"+i);if(!el)return;
  var nm=el.getAttribute("data-nm"),at=window._spuPicks.indexOf(nm);
  if(at>=0){window._spuPicks.splice(at,1);el.style.borderColor="var(--brd)";el.style.background="";}
  else{
    if(window._spuPicks.length>=window._spuNeed)return;/* full — deselect something first */
    window._spuPicks.push(nm);el.style.borderColor="var(--acc)";el.style.background="var(--bg2)";
  }
  var ce=document.getElementById("spu-count");if(ce)ce.textContent=String(window._spuPicks.length);
}
function spuConfirm(){
  var picks=window._spuPicks||[];
  if(picks.length!==window._spuNeed){var w=document.getElementById("spu-warn");if(w)w.textContent="Choose exactly "+window._spuNeed+".";return;}
  var c=worldState.character,i,_mxB=manaMax(c);/* #110b: the pool grows with the max */
  if(!c.spells)c.spells=[];
  for(i=0;i<picks.length;i++)c.spells.push({nm:picks[i],lvl:window._spuTier,used:false});
  manaGrowWithMax(c,_mxB);
  var m=document.getElementById("spu-modal");if(m)m.remove();
  addMsg("system","Learned: "+picks.join(", ")+" (tier "+window._spuTier+")");
  if(typeof Sound!=="undefined")Sound.play("chime");
  _luOwed().spells.shift();/* #284: the drain persists via the saveAll below */
  initSpells();syncUI();saveAll();
  maybeShowSpellUnlock();/* drain the next queued unlock (a multi-level jump can owe several) */
}
// #72 C2 companion twin, shared since #487: each unlock takes the first N bench spells the sheet
// does not already know (base-name dedupe). Returns the names learned. An empty fill-phase bench
// is skipped. Used by the level-up and by the archetype catch-up, so the two can never disagree.
function companionAutoPickSpells(cs,unlocks){
  var learned=[],u,p,h;
  for(u=0;u<unlocks.length;u++){
    if(!unlocks[u].pool.length)continue;
    var have=keyedDict();if(!cs.spells)cs.spells=[];
    for(h=0;h<cs.spells.length;h++)have[capBaseName(cs.spells[h].nm)]=1;
    for(h=0;h<(cs.abilities||[]).length;h++)have[capBaseName(abilityParts(cs.abilities[h]).nm)]=1;/* #527 (23): a bench spell the sheet holds as an ABILITY is not picked — the next of the tier is */
    var need=SPELL_UNLOCK_PICKS[String(unlocks[u].tier)]||1;
    for(p=0;p<unlocks[u].pool.length&&need>0;p++){
      var nm=unlocks[u].pool[p];
      if(have[capBaseName(nm)])continue;
      cs.spells.push({nm:nm,lvl:unlocks[u].tier,used:false});have[capBaseName(nm)]=1;learned.push(nm);need--;
    }
  }
  return learned;
}
// #487 (owner 2026-09-30, The Princess Is Not In Danger: three companions reached 18 and gained
// nothing): every class puts its 3/6/10/14/18/20 rows on the ARCHETYPE, and a companion sheet had
// a model-written archetype name but never a bible id — so those levels were silently empty for
// every companion, at every archetype level. This is the heal, for the hero and every sheet in
// the campaign: the engine picks a companion's archetype (owner ruling: option a), old "LvN"
// entries are renamed, doubles are removed, and the archetype rows a sheet missed are granted.
// The pure half is abilitySheetHeal (helpers.js). A companion whose archetype is picked here also
// gets the archetype's own spell bench and the tiers it has crossed, exactly as a level-up would
// have given them. Idempotent; runs from relevelOnLoad (boot + before every turn), so a companion
// who joins tomorrow is healed before their first level. Says what it did — never silent.
/* #598: the purse heal over the hero and every companion and resident sheet — one call, at boot and before every turn, so a
   sheet that arrived by any road (library, .char, companion import, a model-written stub) is in copper before it is read. */
function healCoin(){
  if(!worldState||!worldState.character||typeof coinHeal!=="function")return 0;
  var n=coinHeal(worldState.character)?1:0,ns=worldState.npcs||[],i;
  for(i=0;i<ns.length;i++)if(ns[i]&&ns[i].charSheet&&coinHeal(ns[i].charSheet))n++;
  return n;
}
function healAbilitySheets(){
  if(!worldState||!worldState.character||typeof abilitySheetHeal!=="function")return 0;
  var turn=worldState.turn||0,changed=0,i,ns=worldState.npcs||[];
  function one(cs,isCompanion){
    if(!cs)return;
    var mxB,rep=abilitySheetHeal(cs,{turn:turn,pickArchetype:isCompanion}),learned=[],who=cs.name||"Companion";
    if(rep.archetype){
      learned=archetypeSpellGrant(cs,rep.archetype.id);
      /* The base spell grant already funded its mana growth; only later tier picks remain. */
      mxB=manaMax(cs);
      var unl=spellUnlocksCrossed(cs.cls,rep.archetype.id,2,cs.level||1).filter(function(u){return u.source==="arch";});
      learned=learned.concat(companionAutoPickSpells(cs,unl));
      manaGrowWithMax(cs,mxB);
    }
    /* #527 (23): a companion's spell the sheet also holds as an ability gives its slot to the next same-tier bench spell (the hero's own picks are theirs) */
    var swaps=(isCompanion&&typeof spellAbilityOverlapHeal==="function")?spellAbilityOverlapHeal(cs):[],swapped=swaps.filter(function(s){return s.to;}),kept=swaps.filter(function(s){return !s.to;});
    if(kept.length&&typeof console!=="undefined")console.info("[#527 heal] "+who+": "+kept.map(function(s){return s.from;}).join(", ")+" held as ability and spell — the tier's bench has nothing left to put in the slot; both stay");
    if(!rep.archetype&&!rep.renamed.length&&!rep.removed.length&&!rep.granted.length&&!rep.empty.length&&!swapped.length)return;
    changed++;
    if(swapped.length)addMsg("system",who+": "+swapped.map(function(s){return s.from+" is an ability on the sheet — the spell slot becomes "+s.to;}).join("; ")+" (#527)");
    if(rep.empty.length){var reason=who+" — removed empty ability entries at slot"+(rep.empty.length===1?" ":"s ")+rep.empty.join(", ")+" (missing saved ability data).";addMsg("system",reason);if(typeof console!=="undefined")console.warn("[#527 heal] "+reason);}
    if(rep.archetype)addMsg("system",who+" — archetype: "+rep.archetype.nm+".");
    if(rep.granted.length){addMsg("system",who+" gains: "+rep.granted.join(", "));showToast("★ "+who+" gained "+(rep.granted.length>1?"abilities owed from earlier levels: ":"an ability owed from an earlier level: ")+rep.granted.join(", "));}
    if(learned.length)addMsg("system",who+" learns: "+learned.join(", "));
    if(rep.renamed.length||rep.removed.length)addMsg("system",who+"'s ability list tidied — "+rep.renamed.length+" old-format name"+(rep.renamed.length===1?"":"s")+" restored"+(rep.removed.length?", duplicate"+(rep.removed.length===1?"":"s")+" removed: "+rep.removed.join(", "):"")+".");
    if(typeof console!=="undefined")console.info("[#487 heal] "+who+" "+JSON.stringify(rep)+(learned.length?" spells "+JSON.stringify(learned):""));
  }
  one(worldState.character,false);
  for(i=0;i<ns.length;i++){if(ns[i]&&ns[i].charSheet)one(ns[i].charSheet,true);}
  if(changed){if(typeof updateAbPanel==="function"&&typeof document!=="undefined")updateAbPanel(true);if(typeof saveAll==="function")saveAll();}
  return changed;
}
function checkCompanionLevelUp(cs,opts){
  // Companion auto-level: HP + class features only. No archetype/stat-bump modals —
  // companions level silently; the GM narrates growth if it matters.
  if(!cs||typeof cs.xp!=="number")return;
  if(typeof cs.level!=="number"||cs.level<1)cs.level=1;
  var newLvl=getLvl(cs.xp);if(newLvl<=cs.level){delete cs.levelReady;return;}
  if(typeof LEVELS_LAND_AT_REST!=="undefined"&&LEVELS_LAND_AT_REST&&!(opts&&opts.land)){levelReadyMark(cs,newLvl);return;}/* #349: mark, do not land */
  delete cs.levelReady;
  var oldLvl=cs.level,cls=classDef(cs.cls),_cFeatNames=[];/* owner 2026-08-24: names feed the gain toast, companion twin of checkLevelUp's */
  while(cs.level<newLvl){
    cs.level++;
    var conMod=cs.stats&&typeof cs.stats.CON==="number"?Math.floor((cs.stats.CON-10)/2):0;
    var hpGain=cls?hpGainPerLevel(cls.hd,conMod):3;/* #11②: shared formula (unknown-class fallback 3 unchanged) */
    cs.maxHp=(cs.maxHp||0)+hpGain;cs.hp=(cs.hp||0)+hpGain;
    var _cFeats=classFeaturesAt(cs.cls,cs.level).concat(archFeaturesAt(cs.cls,cs.archetype,cs.level)),_cf;/* C6 ②: bible rows, companion twin of checkLevelUp */
    for(_cf=0;_cf<_cFeats.length;_cf++){if(abilityGrant(cs,_cFeats[_cf],worldState?worldState.turn:0))_cFeatNames.push(_cFeats[_cf].nm);}/* #487: never a second copy of a held name */
  }
  // #72 C2 companion twin: silent AUTO-PICK — companions level without modals, so each crossed
  // unlock takes the first N bench spells not already known (base-name dedupe). The bench is
  // canon (bible-authored), so an auto-pick can never introduce off-canon content; the mana
  // pool grows with the picks automatically (#110 derives it from the known bench).
  var _cMxB=manaMax(cs),_learned=companionAutoPickSpells(cs,spellUnlocksCrossed(cs.cls,cs.archetype,oldLvl,newLvl));/* #110b: the pool grows with the max */
  manaGrowWithMax(cs,_cMxB);/* #110b: the auto-picked spells arrive with their own mana */
  if(_learned.length)addMsg("system",(cs.name||"Companion")+" learns: "+_learned.join(", "));
  if(_cFeatNames.length)addMsg("system",(cs.name||"Companion")+" gains: "+_cFeatNames.join(", "));/* owner 2026-08-24: gained features had NO visible line at all */
  addMsg("system",(cs.name||"Companion")+" levels up! "+oldLvl+" -> "+newLvl);
  showToast((cs.name||"Companion")+" reached level "+newLvl+"!");
  if(_cFeatNames.length)showToast("★ "+(cs.name||"Companion")+" gained "+(_cFeatNames.length>1?"new abilities: ":"a new ability: ")+_cFeatNames.join(", "));
}
// ── Companion sheet generation (audit P2) ─────────────────────────────────────
// A narrative-path recruit ([PARTY_MEMBER:name|true] on a GM-invented NPC) used to join with NO
// charSheet: the PARTY MEMBER SHEETS block never rendered them, every COMPANION_* tag no-oped
// through findCompanionChar, and the [XP:] mirror skipped them. applyMuts flags such joins
// (npc.sheetPending); processPendingCompanionSheets — fired after the turn settles, same
// fire-after-render pattern as generateActions — asks the model for a sheet. The prompt build and
// the parse/attach are pure functions so the engine tests exercise them without network, and a
// deterministic stub guarantees a party member is NEVER left sheet-less (no-silent-failures).
function buildCompanionSheetPrompt(npcName){
  var npc=wsNpcByName(npcName)||{};/* #7: _compNpcByName retired — wsNpcByName (helpers.js) is the one exact-name lookup */
  var mem=(memory&&memory.npcs&&memory.npcs[npcName])||{};
  var c=worldState.character;
  var known="Status: "+(npc.status||mem.attitude||"unknown")+" | Relation to the player: "+(npc.rel||"unknown")+(npc.pronouns?" | Pronouns: "+npc.pronouns:"")+"\n";
  if(mem.firstEncounter)known+="First met: "+((typeof snippetAtSentence==="function")?snippetAtSentence(mem.firstEncounter):mem.firstEncounter)+"\n";/* #481 C11 */
  var kn=npcKnowledgeContext(mem);if(kn.length>3000)kn=kn.slice(0,3000)+"…";
  if(kn)known+="Known facts: "+kn+"\n";
  if(npcAuthoredText(mem,"abilities"))known+="Preserve the authored ability effects and limits when composing this sheet. They may be non-class abilities and take precedence over generic class suggestions; do not invent stronger effects.\n";
  var ev=(mem.events||[]).map(function(x){return typeof x==="string"?x:(x&&x.note)?(x.turn!=null?"Turn "+x.turn+": ":"")+x.note:"";}).filter(Boolean).slice(-8);/* an event is {turn,note}: joined as it stood, each one reached the model as "[object Object]" (#878) */
  while(ev.length>1&&ev.join("; ").length>1500)ev.shift();ev=ev.join("; ").slice(0,1500);/* too long: the oldest go, the newest say how the NPC is now */
  if(ev)known+="Recent events: "+ev+"\n";
  var clsIds=classDefs().map(function(cd){return cd.id;});/* #72 C6 ① */
  var msg="Create a character sheet for "+npcName+", an NPC who has just joined the party as a companion.\n\n"
    +"WHAT IS KNOWN ABOUT "+npcName+":\n"+known+"\n"
    +"The player character is "+c.name+", a level "+c.level+" "+c.cls+". "+npcName+"'s level MUST be exactly "+c.level+".\n"
    +"Pick cls from exactly this list: "+clsIds.join(", ")+" — whichever best fits who "+npcName+" is.\n"
    +SHEET_LASTING_RULE+"\n"/* #878 */
    +SHEET_HEALTH_RULE+"\n"
    +"Output ONLY a JSON object with exactly these fields (no extra fields, no prose, no markdown):\n"
    +'{"name":'+JSON.stringify(npcName)+',"gender":"M or F or NB","age":"apparent age","appear":"one-line lasting physical description","cls":"one class from the list","level":'+c.level+',"stats":{"STR":12,"DEX":12,"CON":12,"INT":12,"WIS":12,"CHA":12},"maxHp":12,"health":"healthy or wounded or critical or dying","gold":10,"inventory":["3-6 items fitting the class"],"abilities":[{"nm":"ability name","ds":"one-line description"}],"spells":[{"nm":"spell name","lvl":1,"def":{"tier":1,"cost":"1 slot or at-will","range":"60ft","targets":"1 creature","duration":"instant","save":"WIS negates or N/A","dice":"3d6 or N/A","effect":"one concise line"}}],"trait":"one line","flaw":"one line","motivation":"one line"}\n'
    +"Stats: 8-16, weighted toward the class's prime stat. maxHp: appropriate for the class hit die and level. spells: [] unless the class is a caster (Sorcerer, Cleric, Druid, Necromancer, Ranger, Paladin — cantrips are lvl 0). abilities: 1-3 signature class abilities. def is REQUIRED on every spell — it becomes the table's binding canon for that spell (fixed numbers, no vague wording).";
  return {msg:msg,sys:"You generate companion character sheets for a sword & sorcery RPG. Output ONLY one valid JSON object. No prose, no markdown, no backticks."};
}
// Deterministic class guess from what the story already established about the NPC (rel/status/knowledge).
function guessCompanionClass(text){
  var t=(text||"").toLowerCase();
  var map=[[/necromancer|death.?mage/,"Necromancer"],[/sorcer|wizard|mage|arcanist|witch|warlock/,"Sorcerer"],[/cleric|priest|healer|acolyte|chaplain/,"Cleric"],[/druid|shaman/,"Druid"],[/paladin|knight|templar/,"Paladin"],[/berserk|barbarian|primal/,"Primal"],[/ranger|hunter|tracker|scout|archer/,"Ranger"],[/rogue|thief|assassin|smuggler|spy|burglar|cutpurse/,"Rogue"]],i;
  for(i=0;i<map.length;i++){if(map[i][0].test(t))return map[i][1];}
  return "Warrior";
}
// Class-baseline HP: level 1 = hit die + CON mod, then the same per-level gain the level-up
// systems use (ceil(hd/2)+1+CON mod, min 1) — keeps generated companions on the engine's curve.
function companionBaselineHp(clsId,level,conMod){
  var cls=classDef(clsId);/* #72 C6 ①: THE class lookup */
  var hd=cls?cls.hd:10,hp=Math.max(1,hd+conMod),l;
  for(l=2;l<=level;l++)hp+=hpGainPerLevel(hd,conMod);/* #11②: shared formula */
  return hp;
}
// Minimal but fully valid v10 companion sheet — the fallback when generation fails, and the
// guaranteed-shape base that normalizeCompanionSheet overlays model output onto.
function buildCompanionSheetStub(npcName){
  var npc=wsNpcByName(npcName)||{};
  var mem=(memory&&memory.npcs&&memory.npcs[npcName])||{};
  var lvl=(worldState&&worldState.character&&worldState.character.level)||1;
  var cls=guessCompanionClass((npc.rel||"")+" "+(npc.status||"")+" "+npcKnowledgeContext(mem));
  var gender=npc.pronouns==="she/her"?"F":npc.pronouns==="they/them"?"NB":"M";
  var hp=companionBaselineHp(cls,lvl,0);
  return {name:npcName,gender:gender,age:"adult",appear:"",mark:"",backstory:"",ancestry:"Human",subrace:null,subraceNm:null,heritageVariant:null,
    cls:cls,stats:{STR:10,DEX:10,CON:10,INT:10,WIS:10,CHA:10},hp:hp,maxHp:hp,coin:0,inventory:[],level:lvl,xp:classXpLevels()[lvl-1]||0,
    abilities:[],spells:[],archetype:null,archetypeNm:null,statedAlignment:"True Neutral",actualAlignment:"True Neutral",alignLaw:0,alignGood:0,deity:null,
    trait:null,flaw:null,motivation:null,languages:[{name:"Common",broken:false}],skills:initSkills(),conditions:[],relationships:[],saveModifiers:[],
    portrait:null,storyBeats:[],coreMemories:[],partyMember:true};
}
// Overlay validated model fields onto the stub base. Level is engine-owned (always the player's
// current level, XP seeded at the band floor so the shared [XP:] mirror levels the companion in
// step from here). HP is accepted only within [half, double] of the class baseline — outside that
// band the number is confabulated and the baseline wins.
function normalizeCompanionSheet(raw,npcName){
  if(!raw||typeof raw!=="object")return null;
  var s=buildCompanionSheetStub(npcName),i;
  if(raw.gender==="M"||raw.gender==="F"||raw.gender==="NB")s.gender=raw.gender;
  var strF=["age","appear","trait","flaw","motivation"];
  for(i=0;i<strF.length;i++){if(typeof raw[strF[i]]==="string"&&raw[strF[i]])s[strF[i]]=raw[strF[i]];}
  if(typeof raw.cls==="string"){var cd=classDef(raw.cls);if(cd)s.cls=cd.id;}/* #72 C6 ①: classDef's CI+trim fallback = the old loop */
  if(raw.stats&&typeof raw.stats==="object"){var ks=["STR","DEX","CON","INT","WIS","CHA"];for(i=0;i<ks.length;i++){var v=parseInt(raw.stats[ks[i]]);if(!isNaN(v))s.stats[ks[i]]=Math.max(3,Math.min(20,v));}}
  if(typeof raw.gold==="number"&&raw.gold>=0)s.coin=Math.min(10000,Math.floor(raw.gold))*100;/* #598: the model writes gold; the sheet holds copper */
  if(raw.inventory&&raw.inventory.length)s.inventory=sanitizeModelInventory(raw.inventory,12);/* #50d: model arrays arrive verbatim — stack duplicates on arrival, never push raw */
  if(raw.abilities&&raw.abilities.length){s.abilities=[];for(i=0;i<raw.abilities.length&&s.abilities.length<6;i++){var ab=raw.abilities[i];if(ab&&typeof ab.nm==="string")s.abilities.push({nm:ab.nm,ds:typeof ab.ds==="string"?ab.ds:"",gained:worldState?worldState.turn:0});}}
  if(raw.spells&&raw.spells.length){s.spells=[];for(i=0;i<raw.spells.length&&s.spells.length<10;i++){var sp=raw.spells[i];if(sp&&typeof sp.nm==="string")s.spells.push({nm:sp.nm,lvl:parseInt(sp.lvl)||0,used:false});}}
  s.level=(worldState&&worldState.character&&worldState.character.level)||1;
  s.xp=classXpLevels()[s.level-1]||0;
  var conMod=Math.floor((s.stats.CON-10)/2);
  var base=companionBaselineHp(s.cls,s.level,conMod);
  var mhp=parseInt(raw.maxHp);
  s.maxHp=(!isNaN(mhp)&&mhp>=Math.ceil(base/2)&&mhp<=base*2)?mhp:base;
  s.hp=sheetHealthHp(raw.health,s.maxHp);/* #878 */
  return s;
}
function parseCompanionSheet(resp,npcName){
  try{return normalizeCompanionSheet(JSON.parse(repairModelJson(resp)),npcName);}
  catch(e){console.warn("[companion] sheet JSON unparseable for "+npcName+" — stub fallback will be used:",e.message);return null;}
}
// #48③ (v1.275): sheet generation self-defines its off-catalog picks. The generator must ship a
// `def` with every spell; any pick that doesn't already resolve through capabilityLookup gets its
// def converted to a [SPELL_DEF:] tag and routed through applyMuts — ONE writer (the handler's
// write-once overlay), never a second path into worldState.capabilityBible. Category derives from
// the class deterministically so a rolled enemy caster's tradition menu stays correct.
var COMPANION_CLS_TRADITION={"Cleric":"divine","Paladin":"divine","Druid":"primal","Ranger":"primal","Sorcerer":"arcane","Necromancer":"necromantic"};
function spellDefTag(sp,cls){
  if(!sp||typeof sp.nm!=="string"||!sp.def||typeof sp.def!=="object")return null;
  var d=sp.def,parts=["[SPELL_DEF:"+sp.nm];
  parts.push("tier="+(parseInt(d.tier)||parseInt(sp.lvl)||0));
  if(d.cost)parts.push("cost="+d.cost);
  if(d.range)parts.push("range="+d.range);
  if(d.targets)parts.push("targets="+d.targets);
  if(d.duration)parts.push("duration="+d.duration);
  if(d.save)parts.push("save="+d.save);
  if(d.dice)parts.push("dice="+d.dice);
  if(d.effect)parts.push("effect="+d.effect);
  var trad=COMPANION_CLS_TRADITION[cls];if(trad)parts.push("category="+trad);
  /* audit 2026-11-19, P2: "[" is stripped with "]". A model-written effect text holding "[LOCATION:Magnimar" used to ride
     into the full parser below and move the party. */
  return "[SPELL_DEF:"+parts.join("|").slice("[SPELL_DEF:".length).replace(/[\[\]]/g,"")+"]";/* strip stray brackets from model values so the tag can neither end early nor open another */
}
function canonizeCompanionSpellDefs(resp,cls,npcName){
  var raw;try{raw=JSON.parse(repairModelJson(resp));}catch(e){return 0;}
  if(!raw||!raw.spells||!raw.spells.length)return 0;
  var tags=[],i;
  for(i=0;i<raw.spells.length;i++){var sp=raw.spells[i];
    if(!sp||typeof sp.nm!=="string")continue;
    if(typeof capabilityLookup==="function"&&capabilityLookup(sp.nm))continue;/* on-catalog or already-overlaid — base canon wins. #253: the SPELL_DEF handler now reaches the SAME verdict itself (capIsBaseCatalog for the static half, its own write-once check for the overlay half), so this filter is a redundant-but-harmless second line: it saves building tags that would only be refused. Keep the two predicates in agreement — this one is deliberately the union, capIsBaseCatalog deliberately the static half. */
    var tg=spellDefTag(sp,cls);if(tg)tags.push(tg);}
  if(tags.length){applyMuts(tags.join(""),{allow:["SPELL_DEF"]});/* P2: this text is the model's, so it runs under the #264 whitelist — nothing but the definitions it is here to file */console.warn("[companion sheet] "+npcName+": canonized "+tags.length+" off-catalog spell def(s) via SPELL_DEF (#48③)");}
  return tags.length;
}
// Attach a generated/stub sheet to the named party member; makes findCompanionChar resolve them.
/* Fable review 2026-09-11 (Brief D, hop 19): ONE inheritance step for BOTH sheet-attach paths. The sheet becomes the
   pin owner the moment it is attached (_speakerVoiceSubject prefers charSheet), so a roster-level pin that is not
   carried onto the sheet is orphaned and the speaker re-deals — the manual generateNpcSheet inherited, the automatic
   attachCompanionSheet did not, and a hand-picked pair on a sheetless NPC was lost when its sheet auto-generated.
   Model-authored voice fields are discarded first: voices belong to the player, never the generated response. */
function inheritVoicePins(sheet,wsNpc,prior){
  if(!sheet)return sheet;
  voicePinFields([sheet,wsNpc,prior]).forEach(function(f){
    delete sheet[f];
    var pinned=prior?prior[f]:(wsNpc&&wsNpc[f]);/* a prior sheet owns cleared fields too */
    if(pinned)sheet[f]=pinned;
  });
  return sheet;
}
/* #6 THE VILLAGE — phase A: residents. Every library character moves in as a NON-party NPC with a full sheet (a COPY —
   the village never mutates the library object; the library is the source of truth and nothing is written back — #427), a
   memory.npcs entry, and a house node under the village keyed "<village>|<Name>'s house" that carries its owner. The
   hero and anyone already on the roster are skipped, so re-import is idempotent. The party cap is never consulted:
   residency is not membership (the panel's finding — "every saved character is a resident" and a four-slot party
   collide unless residents live outside the party). Pure over worldState/memory; the DOM shell is
   populateVillageFromLibrary (ui-browsers.js). */
function importVillageResidents(list){
  var added=0,skipped=[],i;if(!worldState||!(list instanceof Array))return {added:0,skipped:[]};
  if(!worldState.npcs)worldState.npcs=[];if(!memory.map)memory.map={nodes:keyedDict(),edges:[],lastArrivalFrom:null};if(!memory.npcs)memory.npcs=keyedDict();
  var here=(worldState.world&&worldState.world.location)||"The Village";
  if(!memory.map.nodes[here])memory.map.nodes[here]=newMapNode(null,null,{size:"small"});
  else if(!memory.map.nodes[here].size)memory.map.nodes[here].size="small";/* phase B: whispers, hours and wares all key on a SIZED settlement — the village is one */
  for(i=0;i<list.length;i++){var c=list[i],_libAt=null;if(c&&c.character&&typeof c.character==="object"){_libAt=(typeof c.updatedAt==="number")?c.updatedAt:null;c=c.character;}/* #6 E13: a library entry {character,updatedAt} or a bare sheet */if(!c||!c.name)continue;var nm=String(c.name).trim();
    if(worldState.character&&worldState.character.name===nm){if(typeof _libAt==="number")worldState.heroLibraryAt=_libAt;/* #427: the hero's own move-in stamp — "newer than this" is what a later refresh means */skipped.push(nm);continue;}
    if(wsNpcByName(nm)){skipped.push(nm);continue;}
    var _ad=sheetAdmit(c,{door:"village resident "+nm,mode:"cross",name:nm,exclude:identityAttachOwners(nm),rel:nm});if(!_ad.ok){skipped.push(nm);continue;}/* #599 (b): ONE admission — a copy from a newer build, a name that is someone else's, a non-image portrait never enter; the heals and the item canon ride the registry */
    var sheet=_ad.sheet,pr=pronounsForGender(sheet.gender);
    worldState.npcs.push({name:nm,status:"",statusTurn:0,rel:"resident",met:0,partyMember:false,resident:true,pronouns:pr,portrait:null,charSheet:sheet,libraryAt:_libAt});/* portrait rides on charSheet only (#3 dedupe); libraryAt = the library's updated time at move-in (#6 E13) */
    if(!memory.npcs[nm])memory.npcs[nm]={attitude:"",knowledge:[],events:[],pronouns:pr};
    villageHouseEnsure(nm,here);
    added++;
  }
  if(typeof villageCommonsSeed==="function")villageCommonsSeed();/* #6 E11 + G2: the commons and the Hall (mementos + the wall from the residents just added), idempotent, on day one and on every move-in */
  return {added:added,skipped:skipped};
}
/* #6 E13 (owner ruling 2026-09-13): REFRESH ON ENTRY — the library is the source of truth and it flows IN, never out. A
   resident whose library copy is newer than the snapshot they moved in with gets the library sheet (a copy, migrated,
   its travelling item canon adopted); the house, its stash and the Hall record live on the node, not the sheet, and
   survive. The hero and party members are never touched — an adventure's state reaches the library only by hand. Pure. */
/* #428: the v10 field guarantee, ONE helper — startGame's own list (hoisted, so its call site above resolves). */
function ensureV10Arrays(s){
  keyedStores(s,"sheet");
  if(!s)return s;
  if(!s.skills)s.skills=initSkills();if(!s.conditions)s.conditions=[];if(!s.relationships)s.relationships=[];if(!s.saveModifiers)s.saveModifiers=[];if(!s.languages)s.languages=[];
  if(s.portrait===undefined)s.portrait=null;if(!s.backstory)s.backstory="";if(!s.storyBeats)s.storyBeats=[];if(!s.coreMemories)s.coreMemories=[];if(!Array.isArray(s.voiceLines))s.voiceLines=[];if(typeof s.manner!=="string")s.manner="";/* #552 */
  return s;
}
/* #427/#428: ONE adopter per host for a library copy — the village's stamp-gated refresh and the sheet's explicit
   "Replace from library" both come here, so they can never disagree. Wholesale COPY, the local NAME kept (it is the
   identity key everywhere), relationships through the axis adapter, item canon adopted, v10 arrays ensured, framing
   kept when the copy has none, the stamp set (null when the entry is undated). #543 (owner ruling 2026-10-02): the voice
   settings are the one exception to wholesale — a voice field the copy carries replaces the live one, a field it lacks keeps
   the live value when it fits the copy's sex; the hero's empty slots are then cast. */
function adoptLibraryHero(c,at){
  /* #599 (b): ONE admission (admission.js) — the version and identity gates on the source, the heals on a detached copy, the
     item canon and the voice pins (#543, before the cast so only a slot still empty is cast) after every gate */
  var _ctx={door:"library hero",mode:"cross",name:worldState.character.name,exclude:["@player"],rel:null,prev:worldState.character},_ad=sheetAdmit(c,_ctx);
  if(!_ad.ok)return null;
  var hero=_ad.sheet,_stashMark=_ctx.stashMark;
  hero.portraitOffset=hero.portraitOffset||worldState.character.portraitOffset||{x:0.5,y:0.5,zoom:1};
  if(typeof TTS!=="undefined"&&TTS.assignCharacterVoices)TTS.assignCharacterVoices(hero);
  worldState.character=hero;worldState.heroLibraryAt=(typeof at==="number")?at:null;
  /* #481 D10: the OLD sheet's owed level-up choices and pending delete-marks go with it — the queue is keyed by the kept
     name, so it resurfaced on the next send offering a bump or pick the copy never earned; the marks index the old pack. */
  if(worldState.levelUpOwed)delete worldState.levelUpOwed[hero.name];
  if(typeof invDropMarksForget==="function")invDropMarksForget("");
  adoptLibraryHero.lastReplay=(typeof stashMovesReplay==="function")?stashMovesReplay(hero,_stashMark):null;/* #481 D9 */
  return hero;
}
function adoptLibraryCompanion(n,c,at){
  /* #599 (b): ONE admission (admission.js); the replaced sheet's voice pins fill the copy's empty slots (#543: a refused
     slot is cast at the next line, pinAutoCastVoices) */
  var _ctx={door:"library companion "+n.name,mode:"cross",name:n.name,exclude:[identityNpcOwner(n.name)],rel:n.name,prev:n.charSheet||null},_ad=sheetAdmit(c,_ctx);
  if(!_ad.ok)return null;
  var sheet=_ad.sheet,_stashMark=_ctx.stashMark;
  sheet.portraitOffset=sheet.portraitOffset||(n.charSheet&&n.charSheet.portraitOffset)||n.portraitOffset||null;
  n.charSheet=sheet;n.libraryAt=(typeof at==="number")?at:null;n.pronouns=pronounsForGender(sheet.gender);
  if(sheet.portraitOffset)n.portraitOffset=JSON.parse(JSON.stringify(sheet.portraitOffset));/* §19: the wrapper's copy is what display reads */
  adoptLibraryCompanion.lastReplay=(typeof stashMovesReplay==="function")?stashMovesReplay(sheet,_stashMark):null;/* #481 D9: the household's takes too */
  return sheet;
}
/* #428 (owner ask + rulings 2026-09-21): "Replace from library" — the explicit, confirmed WHOLE-sheet pull for the hero
   or a companion in every campaign kind (the identity-only #161 Update stays). The pure summary feeds the confirm; the
   apply routes to the host's adopter. Loud refusals, never a throw. */
function libReplaceSummary(cur,lib){
  var c=cur||{},l=lib||{};function row(label,a,b){return {label:label,from:a,to:b,changed:String(a)!==String(b)};}
  function hp(s){return (s.hp!=null?s.hp:"?")+"/"+(s.maxHp!=null?s.maxHp:"?");}
  return [row("Level",c.level||0,l.level||0),row("XP",c.xp||0,l.xp||0),row("HP",hp(c),hp(l)),row("Coin",fmtCoin(c.coin||0),fmtCoin(l.coin||0)),row("Items",(c.inventory||[]).length,(l.inventory||[]).length),row("Spells",(c.spells||[]).length,(l.spells||[]).length),row("Defining moments",(c.coreMemories||[]).length,(l.coreMemories||[]).length)];
}
function libReplaceApply(name,lib,at){
  if(!worldState)return {ok:false,reason:"no active campaign"};
  if(!lib||typeof lib!=="object"||!lib.name)return {ok:false,reason:"no library copy"};
  var _lvi=sheetVersionIssue(lib);if(_lvi)return {ok:false,reason:_lvi+VERSION_RELOAD_HINT};/* #599 (a), review R12: the real reason, not "conflicting names" */
  if(worldState.character&&worldState.character.name===name){if(!adoptLibraryHero(lib,at))return {ok:false,reason:"the library copy has conflicting character names"};return {ok:true,host:"hero"};}
  var n=(typeof wsNpcByName==="function")?wsNpcByName(name):null;if(!n||!n.charSheet)return {ok:false,reason:name+" has no character sheet in this campaign"};
  if(!adoptLibraryCompanion(n,lib,at))return {ok:false,reason:"the library copy has conflicting character names"};return {ok:true,host:n.partyMember?"companion":"resident"};
}
function villageRefreshFromLibrary(entries){
  var out={refreshed:[],kept:[],unknown:[]};if(!worldState||typeof kindDef!=="function"||!kindDef().populateFromLibrary||!(entries instanceof Array))return out;
  var i;for(i=0;i<entries.length;i++){var e=entries[i],c=e&&e.character;if(!c||!c.name)continue;var nm=String(c.name).trim(),at=(typeof e.updatedAt==="number")?e.updatedAt:null;
    if(worldState.character&&worldState.character.name===nm){
      /* #427 (owner ruling 2026-09-21): the hero you are playing refreshes too — the library is upstream, so the skip
         had no reason left. Same rule as a resident: a dated copy newer than the stamp replaces the sheet wholesale
         (level, gold, gear, memories) and re-stamps; older, equal or undated is kept. Village-only changes since the
         export are lost by design (village saves are disposable). The v10 arrays are ensured as startGame does. */
      if(at===null||(typeof worldState.heroLibraryAt==="number"&&at<=worldState.heroLibraryAt)){out.kept.push(nm);continue;}
      if(!adoptLibraryHero(c,at)){out.kept.push(nm);continue;}out.hero=nm;out.refreshed.push(nm);out.replay=adoptLibraryHero.lastReplay;continue;}/* #428: the one adopter the sheet's Replace uses too */
    var n=(typeof wsNpcByName==="function")?wsNpcByName(nm):null;if(!n){out.unknown.push(nm);continue;}
    if(!n.resident||n.partyMember){out.kept.push(nm);continue;}
    if(at===null||(typeof n.libraryAt==="number"&&at<=n.libraryAt)){out.kept.push(nm);continue;}
    if(adoptLibraryCompanion(n,c,at))out.refreshed.push(nm);else out.kept.push(nm);}
  if(out.refreshed.length&&typeof villageHallSeed==="function"&&kindDef().hall)villageHallSeed();
  return out;
}
/* #6 E6: ONE house-minting path — import and the swap's demotion both come here, so a resident always has a house with
   its owner on the node (the live check of 2026-09-12 found the swap had none). */
function villageHouseEnsure(name,here){
  if(!memory.map)memory.map={nodes:keyedDict(),edges:[],lastArrivalFrom:null};
  var parent=here||(worldState&&worldState.world&&worldState.world.location)||"The Village",hk=villageHouseKey(name,parent);
  if(!memory.map.nodes[hk])memory.map.nodes[hk]=newMapNode(null,parent,{size:"small",owner:name});
  else if(!memory.map.nodes[hk].owner)memory.map.nodes[hk].owner=name;
  return memory.map.nodes[hk];
}
/* #6 C1 (2026-09-13): the RETURN is observed once per absence. Village only; PREVIOUSLY_AFTER_MS of real time since the last
   turn arms returnPing with the time away, one fact from the hero's own record and one engine-chosen visible change;
   returnSeenAt pins the absence so the ping never re-arms for the same gap. Called before the notes build. */
function villageReturnObserve(now){
  if(!worldState||typeof kindDef!=="function"||!kindDef().returnGreeting)return null;
  var last=worldState.lastTurnAt;if(!last)return null;
  var ms=(typeof now==="number"?now:Date.now())-last,thr=(typeof PREVIOUSLY_AFTER_MS==="number")?PREVIOUSLY_AFTER_MS:7200000;
  if(ms<thr||worldState.returnSeenAt===last)return null;
  worldState.returnSeenAt=last;
  var ping={awayMs:ms,fact:villageReturnFact(),change:villageReturnChange(),turn:worldState.turn};worldState.returnPing=ping;return ping;
}
/* #481 C1 (audit 2026-09-29, Fable-approved; owner ruling): the fact comes from THIS campaign's own record only, and the
   filter is unconditional — never the held-past gate, which releases the past in the Hall and when the hero asks; the
   ruling admits neither. The old picker took the hero's LAST core memory verbatim, which since the Necrotic Dungeon was
   Daeris's "soul-tax lien" moment: it rode the note before all six recitals (t110, t126, t165, t178, t191, t212), while
   #469/#479 were closing every other channel. Candidates, newest first:
   - this campaign's moments (campIsCurrent — an unstamped moment is this campaign's), minus the party/bond filings;
   - then key decisions;
   - then the last chapter's first sentence.
   A candidate is skipped when the register scan hits it, when it echoes an earlier adventure's moment
   (momentEchoWords against heldPastParty().prior), or when its gist is already a motif key. null → the note omits the
   fact clause. */
function villageReturnFact(){
  var c=worldState.character,cm=(c&&c.coreMemories)||[],cands=[],i;
  for(i=cm.length-1;i>=0;i--){var m=cm[i];if(!m||!m.text||!campIsCurrent(m)||m.kind==="party"||m.kind==="bond")continue;cands.push(String(m.text));}
  var kd=(memory&&memory.keyDecisions)||[];for(i=kd.length-1;i>=0;i--)if(kd[i]&&kd[i].desc)cands.push(String(kd[i].desc));
  var ch=(memory&&memory.chapters)||[];if(ch.length){var s=String(ch[ch.length-1].summary||""),cut=s.search(/[.!?]\s/);if(s)cands.push(cut>0?s.slice(0,cut+1):s);}
  var held=(typeof heldPastParty==="function")?heldPastParty():null,prior=(held&&held.prior)||[],names=(held&&held.names)||[],nudged=worldState.motifNudged||{};
  var gistLen=(typeof MOTIF_GIST_CHARS==="number")?MOTIF_GIST_CHARS:60;
  for(i=0;i<cands.length;i++){var f=cands[i].slice(0,200);
    if(typeof registerScan==="function"&&registerScan(f).length)continue;
    if(prior.length&&typeof momentEchoWords==="function"&&momentEchoWords(f,prior,names))continue;
    if(Object.prototype.hasOwnProperty.call(nudged,f.slice(0,gistLen)))continue;
    return f;}
  return null;
}
/* the visible change, chosen from DATA: an expired shelf first (the clock moved while they were away), then a resident's
   whereabouts this hour, then the hour itself — never nothing. */
function villageReturnChange(){
  var k,now=(typeof clockNow==="function")?clockNow():0,win=WARES_RESTOCK_DAYS*MIN_PER_DAY,keys=Object.keys((memory&&memory.map&&memory.map.nodes)||{}).sort();
  for(k=0;k<keys.length;k++){var n=memory.map.nodes[keys[k]];if(!n||!n.parent||!n.wares||!n.wares.length)continue;var i;for(i=0;i<n.wares.length;i++){var w=n.wares[i];if(typeof w.min==="number"&&now-w.min>=win)return w.item+" is gone from "+locDisplayLeaf(keys[k])+"'s shelf (the week turned; something else may be there)";}}
  var npcs=worldState.npcs||[],j;for(j=0;j<npcs.length;j++){var r=npcs[j];if(!r.resident||npcIsDead(r))continue;var wh=(typeof residentWhereabouts==="function")?residentWhereabouts(r.name):null;if(wh&&!wh.home&&!(typeof scenePresentNow==="function"&&scenePresentNow(r.name)))return residentWhereText(r.name,wh)+" this hour";/* #481 B6 */}
  return "it is "+((worldState.world&&worldState.world.time)||"a new hour")+" now";
}
/* #6 D1: the village rung — a resident call (whoever is NOT in the scene, with their whereabouts) or a look-in at a commons
   other than the one the hero stands in; rotates by turn. Sits ABOVE buy so the ladder never falls through to commerce. */
function villageRung(){
  var man=buildSceneManifest(),local=(man.local||[]).map(function(x){return String(x).toLowerCase();}),res=[],i,npcs=worldState.npcs||[];
  for(i=0;i<npcs.length;i++){var n=npcs[i];if(!n.resident||npcIsDead(n)||local.indexOf(String(n.name).toLowerCase())>=0)continue;res.push(n);}
  var sub=String((worldState.world&&worldState.world.sublocation)||"").toLowerCase(),commons=villageCommons().filter(function(c){return c.toLowerCase()!==sub;});
  var opts=[],j;for(j=0;j<res.length;j++){var w=residentWhereabouts(res[j].name);opts.push("Call on "+res[j].name+(w?" \u2014 "+(w.home?"at home":w.place):"")+".");/* #481 B6: the {place, home} shape */}
  for(j=0;j<commons.length;j++)opts.push("Look in at "+commons[j]+".");
  if(!opts.length)return null;
  return {kind:"village",text:opts[(worldState.turn||0)%opts.length]};
}
/* #6 E11 (owner, 2026-09-13): the commons are PRE-MINTED when the village is created — every entry on the kind's list
   becomes a sub-location node under the village, the shops flagged shop:true (the square is a commons, not a shop), the
   Hall beside them. Idempotent; runs at blueprint time so a signed-out village has its geography too. */
function villageCommonsSeed(base){
  var def=(typeof kindDef==="function")?kindDef():null;if(!worldState||!def||!def.commons)return {minted:0};
  if(!memory.map)memory.map={nodes:keyedDict(),edges:[],lastArrivalFrom:null};
  var v=base||(worldState.world&&worldState.world.location)||"The Village",i,minted=0;
  if(!memory.map.nodes[v])memory.map.nodes[v]=newMapNode(null,null,{size:"small"});
  for(i=0;i<def.commons.length;i++){var leaf=def.commons[i],key=v+"|"+leaf;if(memory.map.nodes[key])continue;
    var isShop=!!(def.shopWords&&def.shopWords.test(leaf));
    memory.map.nodes[key]=newMapNode(null,v,{size:"small"});if(isShop)memory.map.nodes[key].shop=true;minted++;}
  if(worldState.character&&worldState.character.name&&typeof villageHouseEnsure==="function"){var _hh=v+"|"+worldState.character.name+"'s house";if(!memory.map.nodes[_hh]){villageHouseEnsure(worldState.character.name,v);minted++;}}/* #6 E12: the hero's own house exists from day one — YOUR HOUSE and the stash key on it */
  if(typeof villageHallSeed==="function"&&def.hall)villageHallSeed(v);
  return {minted:minted};
}
/* #6 G2: the Hall seeds from the library with a fate (an object from their sheet, the fate line,
   one unresolved thing, their own line if they wrote one) and a wall entry for every resident without one. Idempotent. */
function villageHallSeed(base){
  if(!worldState||typeof kindDef!=="function"||!kindDef().hall)return {mementos:0,wall:0};
  if(!memory.map)memory.map={nodes:keyedDict(),edges:[],lastArrivalFrom:null};
  var here=base||(worldState.world&&worldState.world.location)||"The Village",hk=villageHallKey(here),node=memory.map.nodes[hk];
  if(!node)node=memory.map.nodes[hk]=newMapNode(null,here,{size:"small",hall:true});
  node.hall=true;var prior=keyedDict(),i;(node.mementos||[]).forEach(function(m){prior[m.resident]=m;});
  var npcs=worldState.npcs||[],mem=[],wall=[];
  for(i=0;i<npcs.length;i++){var n=npcs[i];if(!n.resident||!n.charSheet)continue;var s=n.charSheet;
    if(s.fate){var _fe=invEntries(s.inventory||[]),obj=_fe.length?_fe[0].name:"a plain token";/* #599 (b4): the first readable entry, through the module */mem.push({resident:n.name,campaign:s.fate.campaign||"a finished tale",object:obj,fate:s.fate.line||s.fate.cause||"",unresolved:(s.fate.unresolved&&s.fate.unresolved[0])||"nothing the record names",line:villageHallLineOf(n.name)||(prior[n.name]&&prior[n.name].line)||null});}/* #427: the line reads from village state first */
    else wall.push({resident:n.name,campaign:s.originCampaign||s.campName||"an unfinished tale"});}
  node.mementos=mem;node.wall=wall;
  return {mementos:mem.length,wall:wall.length};
}
/* #6 G5: one player-authored line per resident — clamped, the memento refreshed. Loud refusals, never a throw.
   #427 (owner ruling 2026-09-21): the line lives in VILLAGE STATE (worldState.hallLines, by resident name), never on the
   sheet and never in the library — the library is upstream and a resident's sheet is replaced wholesale by a newer
   library copy, which would have erased a line kept on it. A legacy sheet.hallLine still reads when village state has none. */
function villageHallLineOf(name){
  var ws=(typeof worldState!=="undefined")?worldState:null;if(!ws)return "";
  var v=(ws.hallLines&&ws.hallLines[name])||"";if(v)return String(v);
  var n=(typeof wsNpcByName==="function")?wsNpcByName(name):null;return (n&&n.charSheet&&n.charSheet.hallLine)?String(n.charSheet.hallLine):"";
}
function villageHallLine(name,text){
  var n=(typeof wsNpcByName==="function")?wsNpcByName(name):null;if(!n||!n.resident||!n.charSheet)return {ok:false,reason:"no such resident"};
  var t=String(text||"").replace(/\s+/g," ").trim();if(!t)return {ok:false,reason:"an empty line"};
  if(t.length>200)t=t.slice(0,200);if(!worldState.hallLines)worldState.hallLines=keyedDict();worldState.hallLines[name]=t;
  villageHallSeed();
  return {ok:true,line:t};
}
/* #6 G4: close this campaign — the player deposits a stopped adventure: ended with cause \"closed by the player\", the
   denouement owed, the existing epilogue path writes it (and stamps the fates). Pure over state; the File-menu modal calls it. */
function closeCampaign(){
  if(!worldState)return {action:"refused",reason:"no campaign"};
  if(typeof kindDef!=="function"||!kindDef().closable)return {action:"refused",reason:"this kind of campaign never closes"};
  if(typeof campaignEnded==="function"&&campaignEnded())return {action:"refused",reason:"already ended"};
  worldState.ended={turn:worldState.turn,cause:"closed by the player",at:Date.now(),closed:true,deaths:(worldState.respawns||0)};
  worldState.denouementOwed=true;worldState.lastActions=null;
  if(typeof saveAll==="function")saveAll();
  if(typeof document!=="undefined"&&typeof campaignDenouement==="function")whenTurnSettles("the campaign's ending",campaignDenouement);
  return {action:"closed"};
}
/* #6 G1: fates are stamped at the ending — on the hero and every living party companion: the campaign, the cause, the
   denouement sentence that names them, the open quest titles. Rides the sheet into the library; the Hall reads it. A kind
   that never closes (the village) never stamps. */
function stampCampaignFates(text,record){
  if(!worldState||(typeof kindDef==="function"&&!kindDef().closable))return 0;
  var t=String(text||"").replace(/\s+/g," "),sent=t.match(/[^.!?]+[.!?]+/g)||[t],camp=worldState.campName||"",cause=(worldState.ended&&worldState.ended.cause)||"",turn=worldState.turn;
  var open=(worldState.questLog||[]).filter(function(q){return q&&q.title&&q.status!=="completed"&&q.status!=="failed";}).map(function(q){return q.title;});
  var people=endingPeople(worldState),hero=worldState.character&&worldState.character.name;
  function line(name){var i;for(i=0;i<sent.length;i++)if(textNamesPerson(sent[i],name,people))return endingMomentText(hero,sent[i].trim(),people);return name===hero?endingMomentText(hero,record||"",people):"";}
  var n=0;function stamp(sheet){if(!sheet||!sheet.name)return;sheet.fate={campaign:camp,turn:turn,cause:cause,line:line(sheet.name),unresolved:open.slice(0,3)};n++;}
  stamp(worldState.character);var comps=(typeof livingPartyCompanions==="function")?livingPartyCompanions():[],j;for(j=0;j<comps.length;j++)stamp(comps[j].charSheet||comps[j]);
  return n;
}
/* #6 E9 → #481 D1 → #597: Car Mode's spoken undo reverses the LAST group of item moves — the tail of the move record
   (stashMoves, memory.js) while the pointer stashUndoGrp still names it; a GM turn (applyMuts), a ledger move or the undo
   itself ends it. Each entry is checked first — the row still holds the units, the mover still holds the pack half, the
   mover is still the hero or a companion (#519) — and one refusal refuses the whole undo before anything moves. Then each
   entry is reversed on the rows and the mover's sheet directly (#597: no inverse tags, no parser). The engine says what
   happened in one sentence (`said`) so Car Mode never has to guess: a row the story placed without a pack half leaves the
   record and nobody is told it is "back with you" (Astra's #519 remainder). Busy-gated like every state-mutating entry. */
function _stashUndoCheck(e,curKey,curWorld){
  var nodes=(memory&&memory.map&&memory.map.nodes)||{},node=nodes[e.key];if(!node)return {ok:false,reason:e.key+" is no longer on the map"};
  var R2=function(k){return (typeof locResolve==="function")?locResolve(k):k;},leaf=String(e.key).split("|").pop();
  if(e.key!==curKey&&(!node.parent||R2(node.parent)!==curWorld))return {ok:false,reason:"you are no longer where "+e.name+" was moved"};
  var hero=worldState.character&&worldState.character.name;
  if(e.pack&&e.by&&e.by!==hero&&!(typeof findCompanionChar==="function"&&findCompanionChar(e.by)))return {ok:false,reason:e.by+" is no longer the hero or in the party — "+e.name+" stays "+(e.action==="placed"?"in "+leaf:"where it is")+" until "+e.by+" plays again"};
  var sk=stashKey(e.name),held=0,i;for(i=0;i<node.items.length;i++){var it=node.items[i];if(!it.taken&&stashKey(it.name)===sk)held+=(it.qty||1);}
  if(e.action==="placed"){if(held<e.units)return {ok:false,reason:e.name+" is no longer in "+leaf};}
  else if(e.pack){var sh=stashActorSheet(e.by||hero),inv=(sh&&sh.inventory)||[],have=0,pk=stashKey(e.pack.name),j;
    var _pe=invEntries(inv);for(j=0;j<_pe.length;j++)if(stashKey(_pe[j].name)===pk)have+=_pe[j].qty;/* #599 (b4) */
    if(have<e.pack.units)return {ok:false,reason:e.pack.name+" is no longer in "+((e.by&&e.by!==hero)?e.by+"'s":"your")+" pack"};}
  return {ok:true};
}
function _stashUndoApply(e,muts){
  if(worldState.itemRegistry)return itemUndo(worldState,[e],muts);
  var hero=worldState.character&&worldState.character.name,sh=e.pack?stashActorSheet(e.by||hero):null,j,qs=e.units>1?" x"+e.units:"";
  if(e.action==="placed"){fileLocationItem(e.name,"taken",worldState.turn,null,null,{key:e.key,units:e.units});/* #599 (c): the count rides as an argument */muts.push("Taken: "+e.name+(e.units>1?" ×"+e.units:""));
    if(sh){for(j=0;j<e.pack.units;j++)addInventoryItem(sh.inventory,e.pack.name);muts.push("+"+e.pack.name+(e.pack.units>1?" x"+e.pack.units:"")+((e.by&&e.by!==hero)?" ("+e.by+")":""));}}
  else{if(sh){for(j=0;j<e.pack.units;j++)removeInventoryItem(sh.inventory,e.pack.name);muts.push("-"+e.pack.name+(e.pack.units>1?" x"+e.pack.units:"")+((e.by&&e.by!==hero)?" ("+e.by+")":""));invHealSheet(sh);/* cleanup 1: the heal wornPrune was */}
    fileLocationItem(e.name,"placed",worldState.turn,null,null,{key:e.key,units:e.units});muts.push("Left: "+e.name+(e.units>1?" ×"+e.units:""));}
}
function _stashUndoSaid(e){
  var hero=worldState.character&&worldState.character.name,nm=e.name+(e.units>1?" x"+e.units:"");
  if(e.action!=="placed")return nm+" is back where it was.";
  if(!e.pack)return nm+" is off the record here — the story placed it; nobody's pack held it.";
  return nm+" is back with "+((e.by&&e.by!==hero)?e.by:"you")+".";
}
function undoLastItemMove(){
  if(typeof busy!=="undefined"&&busy)return {ok:false,reason:"wait for the turn to finish"};
  if(typeof worldState==="undefined"||!worldState)return {ok:false,reason:"no campaign"};
  var ring=worldState.stashMoves||[],g=worldState.stashUndoGrp,tail=ring[ring.length-1],i;
  if(g==null||!tail||tail.grp!==g)return {ok:false,reason:"nothing to undo"};
  var grp=[];for(i=ring.length-1;i>=0&&ring[i].grp===g;i--)grp.push(ring[i]);/* newest first — undone in reverse */
  var cur=currentNodeKey(),curKey=(typeof locResolve==="function")?locResolve(cur):cur,curWorld=(typeof locResolve==="function")?locResolve(worldState.world.location):worldState.world.location;
  for(i=0;i<grp.length;i++){var chk=_stashUndoCheck(grp[i],curKey,curWorld);if(!chk.ok){if(typeof console!=="undefined")console.warn("[stash] undo refused — "+chk.reason+"; nothing moved (#481 D1)");return {ok:false,reason:chk.reason};}}
  var muts=[];
  if(worldState.itemRegistry){
    try{itemUndo(worldState,grp,muts);}
    catch(err){if(!err.custody)throw err;console.warn("[stash] "+err.message);return {ok:false,reason:err.message};}
  }else for(i=0;i<grp.length;i++)_stashUndoApply(grp[i],muts);
  ring.splice(ring.length-grp.length,grp.length);delete worldState.stashUndoGrp;/* the undone moves leave the record — a refresh must not re-apply them */
  ledgerLog(muts,"undo");
  var said=grp.slice().reverse().map(_stashUndoSaid).join(" ");
  if(typeof syncUI==="function")syncUI();if(typeof saveAll==="function")saveAll();
  return {ok:true,name:grp.map(function(e){return e.name;}).reverse().join(", "),action:tail.action,key:tail.key,units:tail.units,pack:!!tail.pack,muts:muts,said:said};
}
function stashMovesReplay(sheet,copyMark){
  if(sheet&&typeof worldState!=="undefined"&&worldState&&worldState.itemRegistry)itemRegistryAdmit(worldState);
  var out={applied:0,missed:[],legacy:0};if(!sheet||typeof worldState==="undefined"||!worldState||typeof kindDef!=="function"||!kindDef().populateFromLibrary)return out;
  if(!sheet.inventory)sheet.inventory=[];
  var ring=worldState.stashMoves||[],since=(typeof copyMark==="number")?copyMark:null,latest=null,firstTurn=null,i,j;
  for(i=0;i<ring.length;i++){var e=ring[i];if(!e.at||e.by!==sheet.name)continue;if(firstTurn===null)firstTurn=e.turn;if(latest===null||e.at>latest)latest=e.at;
    if(!e.pack||(since!==null&&e.at<=since))continue;
    if(worldState.itemRegistry){
      try{itemReplayReceipt(worldState,sheet,e);out.applied+=e.pack.units;}
      catch(err){if(!err.custody)throw err;console.warn("[stash] replay refused: "+err.message);out.missed.push(e.pack.name);}
      continue;
    }
    if(e.action==="placed"){for(j=0;j<e.pack.units;j++){if(removeInventoryItem(sheet.inventory,e.pack.name))out.applied++;else{out.missed.push(e.pack.name);break;}}}
    else{for(j=0;j<e.pack.units;j++)addInventoryItem(sheet.inventory,e.pack.name);out.applied+=e.pack.units;}}
  if(latest!==null){if(!sheet.stashMarks)sheet.stashMarks=keyedDict();sheet.stashMarks[stashMarkKey()]=latest;}
  if(!worldState.stashLegacyCounted)worldState.stashLegacyCounted=keyedDict();
  if(!worldState.stashLegacyCounted[sheet.name]){worldState.stashLegacyCounted[sheet.name]=true;
    var nodes=(memory&&memory.map&&memory.map.nodes)||{},k;for(k in nodes){var its=nodes[k].items||[];for(j=0;j<its.length;j++){var it=its[j];
      if(it.by===sheet.name&&!it.taken&&it.qty!==0&&(firstTurn===null||(it.placed||0)<firstTurn))out.legacy+=(it.qty||1);}}
    if(out.legacy&&typeof console!=="undefined")console.warn("[stash] "+out.legacy+" item unit(s) "+sheet.name+" stowed before the move record existed were not re-applied to the refreshed sheet — the pack may hold copies of them (#481 D9)");}
  if(out.missed.length&&typeof console!=="undefined")console.warn("[stash] the refresh could not re-apply every stow — not on the library copy: "+out.missed.join(", ")+" (#481 D9)");
  return out;
}
/* #6 THE VILLAGE — phase A: the hero swap, PURE. Promotes a roster character with a sheet to the hero slot and demotes
   the old hero where the kind says (kindDef().swapDemotesTo): "party" = the adventure shape that shipped (a companion
   travelling with you, a GM handoff turn follows); "resident" = the village shape (a villager with their own house, never
   in the party, no GM turn — the encounter is narrated on the player's next turn through the kind's switch-POV block).
   ui-sheets.js _switchPlayerCharacter is the DOM shell: toast, panels, and the handoff turn when the kind wants one (the
   old library write-back for a demoted hero is gone — #427). Returns {ok,from,to,handoff,demotedTo} or {ok:false,reason}. */
function swapPlayerCharacter(name){
  if(!worldState)return {ok:false,reason:"No active campaign."};
  var npcIdx=-1,i;for(i=0;i<worldState.npcs.length;i++){if(worldState.npcs[i].name===name){npcIdx=i;break;}}
  if(npcIdx<0)return {ok:false,reason:name+" is not in this campaign."};
  var npc=worldState.npcs[npcIdx],newChar=npc.charSheet;
  if(!newChar)return {ok:false,reason:name+" has no character sheet. Generate one first."};
  var identityIssue=identitySheetIssue(newChar,newChar.name,[identityNpcOwner(npc.name)]);if(identityIssue){identityAdmissionWarn(identityIssue);return {ok:false,reason:identityIssue};}
  var def=kindDef(),toResident=def.swapDemotesTo==="resident",oldChar=worldState.character,pr=pronounsForGender(oldChar.gender);
  var oldNpc=toResident
    ?{name:oldChar.name,status:"",statusTurn:0,rel:"resident",met:worldState.turn,partyMember:false,resident:true,pronouns:pr,portrait:null,portraitOffset:oldChar.portraitOffset||null,charSheet:oldChar,libraryAt:(typeof worldState.heroLibraryAt==="number")?worldState.heroLibraryAt:null}/* #427: the stamp travels with the sheet */
    :{name:oldChar.name,status:"ally",rel:"companion",met:worldState.turn,partyMember:true,pronouns:pr,portrait:null,portraitOffset:oldChar.portraitOffset||null,charSheet:oldChar};/* portrait rides on charSheet only (#3 dedupe) */
  worldState.npcs.splice(npcIdx,1);worldState.npcs.push(oldNpc);
  worldState.heroLibraryAt=(typeof npc.libraryAt==="number")?npc.libraryAt:null;/* #427: and the promoted resident's stamp becomes the hero's */
  if(toResident){villageHouseEnsure(oldChar.name,null);/* #6 E6: the demoted hero gets a house, same path as import */if(typeof villageHallSeed==="function"&&def.hall)villageHallSeed();/* #6 G2: and a place in the Hall's record */}
  newChar.portraitOffset=newChar.portraitOffset||npc.portraitOffset||{x:0.5,y:0.5,zoom:1};/* UA22: adopt the npc-wrapper framing the NPC sheet was showing */
  worldState.character=newChar;
  relationshipMigrateSheet(worldState.character,null);relationshipMigrateSheet(oldChar,oldChar.name);relationshipSwapOwners(newChar.name,oldChar.name);
  delete worldState.activePC;/* TODO #1 P2: the heavy anchor swap resets the light display pointer — the new hero IS the spotlight */
  worldState.recentSwitch={to:newChar.name,from:oldChar.name,turn:worldState.turn,kind:campaignKind()};/* buildSysPrompt re-injects the switch-POV block for ~2 turns; the kind picks the wording */
  npcLinkUpsert(newChar.name,oldChar.name,toResident?"neighbours":"companions");
  if(memory&&memory.npcs&&memory.npcs[oldChar.name])memory.npcs[oldChar.name].partyMember=!toResident;
  return {ok:true,from:oldChar.name,to:newChar.name,handoff:!!def.swapHandoff,demotedTo:def.swapDemotesTo};
}
/* #6 THE VILLAGE — phase A's library write-back was DELETED in #427 (owner ruling 2026-09-21): the library is UPSTREAM of
   the village and the only roads into it are the player's manual saves (Export Character's two branches and Upload party
   members in ui-browsers.js; the character editor satellite). The write-back on a
   campaign switch could overwrite a level-18 export with the village's level-17 copy — last writer by name; the swap and
   Hall-line write-backs shared the hazard. Village changes stay in the village save unless the player exports. */
function attachCompanionSheet(npcName,sheet){
  var npc=wsNpcByName(npcName);
  if(!npc||npc.charSheet)return null;
  inheritVoicePins(sheet,npc,null);
  if(!sheetAdmit(sheet,{door:"generated sheet "+npcName,mode:"same",detach:false,rel:npcName,portraitFallback:npc.portrait}).ok)return null;/* #599 (b): the model faucet runs the registry — same-campaign data, healed in place, no cross-campaign entries */
  npc.charSheet=sheet;npc.portrait=null;delete npc.sheetPending;
  releaseRowVoicePins(npc);
  if(memory&&memory.npcs&&memory.npcs[npcName])memory.npcs[npcName].partyMember=true;
  if(typeof relationshipFlushPending==="function")relationshipFlushPending(npc.name);
  return npc;
}
var _sheetGenInFlight=keyedDict();
async function generateCompanionSheet(npcName){
  var npc=wsNpcByName(npcName);
  var _shKey=(worldState.campId||"")+"|"+npcName;/* #777 review: per campaign — a same-named companion in the campaign opened next was locked out until the first call came back */
  if(!npc||npc.charSheet||_sheetGenInFlight[_shKey])return;
  _sheetGenInFlight[_shKey]=1;
  var sheet=null,failReason=null,_shMark=campaignMark(),_shLeft=false;
  try{
    var p=buildCompanionSheetPrompt(npcName);
    var resp=await callGM(p.msg,p.sys,1000,null,{noHistory:true,kind:"other"});/* 600→1000 (v1.275): per-spell defs (#48③) need the headroom */
    /* audit X3: the sheet was asked for in the campaign that was open then. Checked BEFORE the spell definitions are
       filed — they used to land in whichever campaign was open, even one with no such companion — and before the attach
       below, which went by name alone. */
    if(!campaignStill(_shMark,"the sheet for "+npcName))_shLeft=true;
    else{
      sheet=parseCompanionSheet(resp,npcName);
      if(!sheet)failReason="model returned invalid JSON";
      if(sheet)canonizeCompanionSpellDefs(resp,sheet.cls,npcName);/* #48③: off-catalog picks self-define before first cast */
    }
  }catch(e){failReason=(e&&e.message)||"request failed";if(!campaignStill(_shMark,"the sheet for "+npcName+" (its request failed)"))_shLeft=true;}
  delete _sheetGenInFlight[_shKey];
  if(_shLeft)return;/* not even the stub: this campaign's own pending-sheet pass draws its companions */
  if(!sheet)sheet=buildCompanionSheetStub(npcName);// a party member must NEVER stay sheet-less
  if(!attachCompanionSheet(npcName,sheet))return;// npc vanished or got a sheet meanwhile
  saveAll();
  if(failReason){
    if(typeof console!=="undefined")console.warn("[companion sheet] "+npcName+": generation failed ("+failReason+") — deterministic stub used");
    if(typeof showToast==="function")showToast("⚠ "+npcName+"'s sheet generation failed ("+failReason+") — stub sheet used.",6000);
  }else if(typeof showToast==="function")showToast(npcName+"'s sheet drawn up.");
}
// Post-turn hook (called after the narration renders, like generateActions): kick generation for
// every flagged sheet-less party member. Fire-and-forget; attach + saveAll happen on completion.
function processPendingCompanionSheets(){
  if(!worldState||!worldState.npcs)return;
  var i;for(i=0;i<worldState.npcs.length;i++){
    var n=worldState.npcs[i];
    if(!(n.partyMember&&n.sheetPending&&!n.charSheet))continue;
    /* #623: a joiner with a library sheet TAKES it — a model-written sheet is for a stranger only (the owner's Daeris joined
       with an invented sheet while her own sat in the library). The cache is warm whenever the seat below has run.
       #637 (Thursday review 2026-10-15): ONLY one of the hero's own people (recordPersonBond: a bond on the hero's sheet) — a
       GM-invented joiner who merely shares a name with an unrelated library character is a stranger and is generated; the
       build read any namesake as the joiner and fused a tavern Bram with the owner's archmage Bram in silence. The adoption is
       said in a toast, not only on the console. */
    var e=(typeof libraryEntryFor==="function"&&recordPersonBond(worldState.character,n.name))?libraryEntryFor(legacyLibCache,n.name):null;
    if(e&&adoptLibraryCompanion(n,e.character,(typeof e.updatedAt==="number")?e.updatedAt:null)){delete n.sheetPending;if(typeof relationshipFlushPending==="function")relationshipFlushPending(n.name);if(typeof console!=="undefined")console.info("[party] #623 "+n.name+" joins with their library sheet");if(typeof showToast==="function")showToast(n.name+" joins with their library sheet \u2014 one of your own people, on record",5000);saveAll();continue;}
    generateCompanionSheet(n.name);
  }
}
/* #623: SEAT THE PEOPLE OF THE RECORD. Every bonded entity on the hero's sheet with a sheet in the Character Library gets a
   known-not-present roster entry carrying that sheet (admitted through the one door, adoptLibraryCompanion) — so the prompt
   describes them from the record before they ever appear, and a join promotes the entry instead of inventing a sheet. One
   without a library sheet is named on the console and left to the bond alone (nothing is guessed). Idempotent. */
function seatRecordPeople(list){
  var out={seated:[],missing:[],refused:[]};
  if(!worldState||!worldState.character||!(list instanceof Array))return out;
  if(!worldState.npcs)worldState.npcs=[];
  var cands=recordPeopleCandidates(worldState.character,worldState.npcs),i;
  for(i=0;i<cands.length;i++){var cd=cands[i],e=libraryEntryFor(list,cd.name);
    if(!e){out.missing.push(cd.name);continue;}
    var n={name:String(e.character.name),status:"",statusTurn:0,rel:bondRelWord(cd.bond),met:0,partyMember:false,portrait:null,aliases:[],recordPerson:true};/* #637: the bond's own word (wife, nemesis), never "ally" for everyone */
    worldState.npcs.push(n);
    if(!adoptLibraryCompanion(n,e.character,(typeof e.updatedAt==="number")?e.updatedAt:null)){worldState.npcs.pop();out.refused.push(cd.name);if(typeof console!=="undefined")console.warn("[record] #623 "+cd.name+" has a library sheet but it was refused at the door — not seated");continue;}
    if(!memory.npcs[n.name])memory.npcs[n.name]={attitude:"",knowledge:[],events:[],aliases:[],partyMember:false,pronouns:n.pronouns};
    out.seated.push(n.name);}
  if(out.seated.length){if(typeof console!=="undefined")console.info("[record] #623 seated "+out.seated.length+" of the hero's people from the library: "+out.seated.join(", "));if(typeof showToast==="function")showToast("On record: "+out.seated.join(", ")+" \u2014 their sheets travel with you",5000);}
  if(out.missing.length&&typeof console!=="undefined")console.info("[record] #623 no library sheet for "+out.missing.join(", ")+" \u2014 the GM has only the bond");
  return out;
}
var _recordSeatAsked=false;
function seatRecordPeopleFromLibrary(){
  if(!worldState||!worldState.character||(typeof busy!=="undefined"&&busy))return;
  try{_seatRecordPeopleFromLibrary();}catch(e){if(typeof console!=="undefined")console.warn("[record] #623 the seat failed ("+((e&&e.message)||e)+") — the campaign goes on without it");}
}
function _seatRecordPeopleFromLibrary(){
  if(typeof recordPeopleCandidates!=="function"||!recordPeopleCandidates(worldState.character,worldState.npcs||[]).length)return;/* nobody to seat: no call */
  if(legacyLibCache){if(seatRecordPeople(legacyLibCache).seated.length){saveAll();if(typeof syncUI==="function")syncUI();}return;}
  if(typeof storageAdapter==="undefined"||!storageAdapter.listCharacterLibrary||!storageAdapter.isServerMode||!storageAdapter.isServerMode()||_recordSeatAsked)return;
  _recordSeatAsked=true;
  storageAdapter.listCharacterLibrary(function(err,list){_recordSeatAsked=false;if(err||!(list instanceof Array)){if(typeof console!=="undefined")console.warn("[record] #623 the library could not be read ("+(err||"no list")+") \u2014 the hero's people stay unseated this session");return;}legacyLibCache=list;if(typeof busy!=="undefined"&&busy)return;if(seatRecordPeople(list).seated.length){saveAll();if(typeof syncUI==="function")syncUI();}});
}
// Lazy migration for existing saves (called from initState/_applyLoadedCampaign): flag any
// sheet-less living party member, then kick generation unless a turn is in flight — the flags
// persist, so the next turn's post-render hook picks them up.
function migratePendingCompanionSheets(){
  if(!worldState||!worldState.npcs)return;
  var found=false,i;
  for(i=0;i<worldState.npcs.length;i++){var n=worldState.npcs[i];
    /* v1.439 (F1): npcIsDead — the raw regex missed "slain"/"deceased"/"perished" AND the B3 dead
       flag, so a slain companion kept getting flagged for a sheet. (The AUDIT_FABLE #6 word-boundary
       fix lives on inside NPC_DEAD_RE — "undead" still reads alive.) */
    if(n.partyMember&&!n.charSheet&&!npcIsDead(n)){n.sheetPending=true;found=true;}}
  if(!found)return;
  if(typeof busy!=="undefined"&&busy)return;
  processPendingCompanionSheets();
}
function showArchetypeModal(){
  var c=worldState.character,archs=(classDef(c.cls)||{}).archetypes||[];/* C6 ② */
  var ch="",i;for(i=0;i<archs.length;i++){ch+="<div class='sc' onclick='pickArchetype("+i+")' style='text-align:left;padding:14px 16px;margin-bottom:10px;'><div class='nm' style='margin-bottom:5px;'>"+archs[i].nm+"</div><div style='font-size:12px;color:var(--t1);line-height:1.5;'>"+archs[i].desc+"</div></div>";}
  /* #14: modalShell (ui-shell.js) — wireClose:false, forced milestone choice (no × / no outside-close) */
  modalShell("arch-modal",_milestoneHead(c,"Level 3 Milestone")+"<div style='font-size:18px;color:var(--t0);margin-bottom:18px;'>Choose Archetype</div>"+ch,
    {overlayExtra:"overflow-y:auto;",maxWidth:480,wireClose:false});
}
// #320 (owner report 2026-09-03, the Iron Meridian Gazz): the archetype pick grants the archetype's OWN
// spell bench — third casters (ARCH_SPELLS: Eldritch Knight, Arcane Trickster) — and NOTHING for a
// class whose spells are chosen at creation and at the tier unlocks. The audit-E21 line read
// SPELLS[c.cls]||ARCH_SPELLS[...] so a Sorcerer at L3 had every class cantrip and L1 spell dumped on
// the sheet with no pick (Prestidigitation, Ray of Frost, Magic Missile, Shield appeared unchosen, and
// the suggestion gate — correctly — treated them as owned). Racial spells never block the grant (E21
// kept). Returns the names added; dedupe by base name via grantSpellsFromList (#101).
function archetypeSpellGrant(c,archId){
  var src=(typeof ARCH_SPELLS!=="undefined")?ARCH_SPELLS[archId]:null;if(!src||!c)return [];
  if(!c.spells)c.spells=[];var before=c.spells.length;
  grantSpellsFromList(c,src.cantrips,0);grantSpellsFromList(c,src[1],1);
  return c.spells.slice(before).map(function(s){return s.nm;});
}
function pickArchetype(idx){
  var c=worldState.character,archs=(classDef(c.cls)||{}).archetypes||[];if(idx>=archs.length)return;var arch=archs[idx];c.archetype=arch.id;c.archetypeNm=arch.nm;
  if(!c.abilities)c.abilities=[];c.abilities.push({nm:arch.nm,ds:arch.desc,gained:worldState.turn});
  // C6 ②: the archetype's level rows up to the CURRENT level land with the commitment — normally
  // just the L3 row, but a jump that crossed 3-6 before the pick catches up here. Dedupe by name
  // so a re-pick path can never double-grant.
  var _apLv,_apF,_apHave=keyedDict(),_api;for(_api=0;_api<c.abilities.length;_api++)_apHave[c.abilities[_api].nm]=1;
  for(_apLv=3;_apLv<=c.level;_apLv++){var _apRows=archFeaturesAt(c.cls,arch.id,_apLv);for(_apF=0;_apF<_apRows.length;_apF++){if(!_apHave[_apRows[_apF].nm]){c.abilities.push({nm:_apRows[_apF].nm,ds:_apRows[_apF].ds,gained:worldState.turn});_apHave[_apRows[_apF].nm]=1;}}}
  // Grant the archetype/class spell list even if the character already owns RACIAL spells (audit E21):
  // the old `!c.spells.length` guard skipped the whole grant for e.g. a Drow Rogue picking Arcane
  // Trickster, leaving them with no AT spells. Append what's missing (dedupe by name).
  var _apAdded=archetypeSpellGrant(c,arch.id);if(_apAdded.length)addMsg("system","Learned: "+_apAdded.join(", ")+" ("+arch.nm+")");/* #320: the archetype's OWN bench only */
  // #72 C2 (C7 third casters): the archetype's own tier schedule catches up at the pick —
  // normally just T1@3, but a jump that crossed 3-10 before the pick owes T2 as well. Queued
  // like any unlock; the maybeShowLevelBump below drains bumps first, then these.
  var _apUnl=spellUnlocksCrossed(c.cls,arch.id,2,c.level),_apu;
  for(_apu=0;_apu<_apUnl.length;_apu++){
    if(_apUnl[_apu].source!=="arch"||!_apUnl[_apu].pool.length)continue;
    _luOwed().spells.push({tier:_apUnl[_apu].tier,count:SPELL_UNLOCK_PICKS[String(_apUnl[_apu].tier)]||1,pool:_apUnl[_apu].pool.slice(),source:"arch"});/* #284: durable */
  }
  var m=document.getElementById("arch-modal");if(m)m.remove();addMsg("system","Archetype: "+arch.nm);updateAbPanel(true);initSpells();syncUI();saveAll();
  maybeShowLevelBump(); // a jump that crossed both 3 and 4/8 owes a stat bump next (E1)
}
function showStatBumpModal(){
  var c=worldState.character;
  var rh="",i;for(i=0;i<STATS.length;i++){var s=STATS[i];rh+="<div style='display:flex;align-items:center;gap:10px;margin-bottom:10px;'><span style='width:36px;font-weight:bold;color:var(--t1);'>"+s+"</span><span style='width:32px;font-size:16px;font-weight:bold;' id='sb-cur-"+s+"'>"+c.stats[s]+"</span><button onclick=\"sbPick('"+s+"',1,this)\" style='padding:5px 14px;border:1px solid var(--brd2);border-radius:4px;background:var(--bg2);color:var(--t0);cursor:pointer;font-family:var(--font);'>+1</button><button onclick=\"sbPick('"+s+"',2,this)\" style='padding:5px 14px;border:1px solid var(--brd2);border-radius:4px;background:var(--bg2);color:var(--t0);cursor:pointer;font-family:var(--font);'>+2</button></div>";}
  /* #14: modalShell (ui-shell.js) — wireClose:false, forced milestone choice (Back/Confirm only) */
  modalShell("sb-modal",_milestoneHead(c,"Stat Improvement")+"<div style='font-size:13px;color:var(--t2);margin-bottom:18px;'>+2 to one or +1 to two. Max 20.</div>"+rh+"<p id='sb-warn' style='font-size:12px;color:var(--red);min-height:16px;'></p><div style='display:flex;gap:10px;'><button onclick='sbBack()' style='padding:10px 18px;font-family:var(--font);border:1px solid var(--brd);border-radius:var(--r);background:var(--bg1);color:var(--t0);cursor:pointer;'>Back</button><button onclick='sbConfirm()' style='flex:1;padding:12px;font-size:14px;font-family:var(--font);background:var(--acc);color:var(--on-acc);border:none;border-radius:var(--r);cursor:pointer;font-weight:bold;'>Confirm</button></div>",
    {maxWidth:380,wireClose:false});
  _sbPicks=[];
}
function sbPick(s,v,btn){
  var c=worldState.character,picks=_sbPicks||[],pi;
  for(pi=0;pi<picks.length;pi++){if(picks[pi].s===s&&picks[pi].v===v){picks.splice(pi,1);_sbPicks=picks;btn.style.borderColor="#444";btn.style.color="var(--t0)";document.getElementById("sb-cur-"+s).textContent=c.stats[s];document.getElementById("sb-cur-"+s).style.color="var(--t0)";document.getElementById("sb-warn").textContent="";return;}}
  if(c.stats[s]+v>20){document.getElementById("sb-warn").textContent=s+" at max.";return;}
  var total=0;for(pi=0;pi<picks.length;pi++)total+=picks[pi].v;if(total+v>2){document.getElementById("sb-warn").textContent="Max +2.";return;}
  if(v===2&&picks.length>0){document.getElementById("sb-warn").textContent="+2 = one stat only.";return;}
  if(v===1){for(pi=0;pi<picks.length;pi++){if(picks[pi].v===2){document.getElementById("sb-warn").textContent="Can't mix.";return;}}}
  for(pi=0;pi<picks.length;pi++){if(picks[pi].s===s){document.getElementById("sb-warn").textContent=s+" already picked.";return;}}
  picks.push({s:s,v:v});_sbPicks=picks;document.getElementById("sb-warn").textContent="";btn.style.borderColor="var(--acc)";btn.style.color="var(--acc)";document.getElementById("sb-cur-"+s).textContent=c.stats[s]+v;document.getElementById("sb-cur-"+s).style.color="var(--acc)";
}
function sbBack(){var m=document.getElementById("sb-modal");if(m)m.remove();}
function sbConfirm(){var picks=_sbPicks||[];var total=0,pi;for(pi=0;pi<picks.length;pi++)total+=picks[pi].v;if(total!==2){document.getElementById("sb-warn").textContent="Must spend +2.";return;}var c=worldState.character,_mxB=manaMax(c);for(pi=0;pi<picks.length;pi++)c.stats[picks[pi].s]+=picks[pi].v;manaGrowWithMax(c,_mxB);/* #110b: a casting-stat bump lifts the pool with the max */var m=document.getElementById("sb-modal");if(m)m.remove();addMsg("system","Stats: "+picks.map(function(p){return p.s+"+"+p.v;}).join(", "));var _lo=_luOwed();if(_lo.bumps>0)_lo.bumps--;/* #284: the drain persists via the saveAll */syncUI();saveAll();maybeShowLevelBump();/* drain the multi-level bump queue (E1) */}
// A plain tap POPULATES the input (editable) so the player can tweak/combine before sending.
// Ctrl/Cmd-click (desktop) or a long-press (mobile, handled in wireButtons) EXECUTES immediately.
function sendSuggestedAction(btn,ev){
  var action=btn.getAttribute("data-action");if(!action)return;
  var _press=_qaTapPointer;_qaTapPointer="";/* read once: a later keyboard activation is not this press */
  if(Date.now()<_qaSuppressUntil){_qaSuppressUntil=0;return;} // a long-press already executed this; swallow the trailing click
  if(ev&&(ev.ctrlKey||ev.metaKey)){if(!busy)sendAction(toFirstPerson(action));return;}
  var inp=document.getElementById("action-input");if(!inp)return;
  // APPEND to whatever's already typed (#33) — the player may have started a partial thought
  // before tapping a suggestion; replacing would eat it. The × button clears in one tap.
  var fp=toFirstPerson(action),cur=inp.value;
  if(cur&&!/\s$/.test(cur))cur+=" ";
  inp.value=cur+fp;
  if(!suggestTapFocusesBox(_press,ev&&ev.pointerType)){try{inp.scrollLeft=inp.scrollWidth;}catch(e){}return;}/* a finger: the words land, their end in view, and no keyboard rises; a box already focused stays so */
  inp.focus();
  try{inp.setSelectionRange(inp.value.length,inp.value.length);}catch(e){}
}
// ── Core Memory (#40): permanent, always-injected defining moments ─────────────────────────
// ENGINE-DETECTED, never GM-judged: a snapshot-diff wrapped around applyMuts at the TURN call
// site (commitGmTurn — the unified sendAction/beginAdventure commit pipeline, audit 07-16 #5).
// Deliberately NOT inside applyMuts or tag_table:
//   • zero parser contact — nothing to implement twice pre-cutover, survives the UA1 cutover
//     unchanged, and invisible to the shadow diff (which clones state at applyMuts ENTRY);
//   • syncCharSheet's audit-prompt applyMuts is naturally excluded (a sheet CORRECTION
//     crossing the HP threshold is bookkeeping, not a story moment);
//   • rerollLast keeps mutations (it never re-runs applyMuts), so a moment filed from the
//     original response remains mechanically true even after the prose is re-rolled — no purge.
// #63 (v1.304, supersedes the party-shared v1): core memories live on the CHARACTER SCHEMA —
// character.coreMemories[]/charSheet.coreMemories[] — filed WITNESSED-BY-ALL (user ruling
// 2026-07-16): every present party member carries the moment on their own sheet, because a
// witnessed moment is part of each witness's history. The v1 worldState list violated PC↔
// companion interchangeability (export Morwen → new campaign → her defining moments stayed
// behind with the quest log); on the schema they ride .char exports, library imports, and
// _switchPlayerCharacter swaps for free — the same portability contract as relationships/
// conditions/storyBeats. Entries carry a camp stamp so an imported character's moments from an
// earlier adventure render attributed to that campaign, not as bogus turn numbers in the new
// one. The DEFINING MOMENTS block (api.js) is now a VIEW assembled from the party's sheets;
// worldState.coreMemories is migrated to sheets and DELETED (single source — the portrait
// lesson: dual-homing is the drift class). Empty sheets render nothing — byte-identical prompt.
function coreMemorySnapshot(){
  if(!worldState||!worldState.character)return null;
  var c=worldState.character,snap={hp:c.hp,maxHp:c.maxHp,align:c.actualAlignment||null,rels:{},party:{}},i;/* #140③: label pre-state for the flip moment */
  var rl=relationshipRows(c,null);for(i=0;i<rl.length;i++){if(rl[i]&&rl[i].entity)snap.rels[rl[i].entity]=rl[i].bond||"";}
  var ns=worldState.npcs||[];for(i=0;i<ns.length;i++){var n=ns[i];
    if(n&&n.partyMember)snap.party[n.name]={dead:npcIsDead(n),hp:n.charSheet?n.charSheet.hp:null,maxHp:n.charSheet?n.charSheet.maxHp:null,align:n.charSheet?(n.charSheet.actualAlignment||null):null};}/* v1.439 (F1): flag+all death words, not just "dead" */
  return snap;
}
function fileCoreMemory(kind,who,text){
  if(!worldState||!worldState.character)return;
  var cap=(typeof CORE_MEMORY_CAP!=="undefined")?CORE_MEMORY_CAP:25,filedAny=false,i;
  function fileTo(owner){
    if(!owner)return;
    if(!owner.coreMemories)owner.coreMemories=[];
    var cm=owner.coreMemories,j;
    for(j=0;j<cm.length;j++){if(cm[j].turn===worldState.turn&&cm[j].kind===kind&&cm[j].who===who)return;}// one moment per event per turn per witness
    cm.push(campStampOn({text:text,turn:worldState.turn,kind:kind,who:who}));/* #481 C8: name AND id */
    filedAny=true;
    if(cm.length>cap){
      // Evict the oldest near-death first (the repetitive class); preserve it in memory.archive
      // rather than deleting — "never forget" degrades to "cold storage", not to loss.
      var ev=-1;for(j=0;j<cm.length;j++){if(cm[j].kind==="near-death"){ev=j;break;}}
      if(ev<0)ev=0;
      var out=cm.splice(ev,1)[0];
      if(typeof memory!=="undefined"&&memory&&memory.archive){if(!memory.archive.coreMemories)memory.archive.coreMemories=[];memory.archive.coreMemories.push(out);}
      console.warn("[core-memory] "+(owner.name||"?")+" over cap ("+cap+") — evicted to archive: \""+out.text+"\". A chronically full list means the #40 triggers fire too easily.");
    }
  }
  // Witnesses: the player + every living party member with a sheet — plus the SUBJECT's sheet
  // even off-party/dead (a just-departed companion carries their own departure; a fallen one
  // carries their death — that history must travel if they're ever exported or return).
  fileTo(worldState.character);
  for(i=0;i<(worldState.npcs||[]).length;i++){var n=worldState.npcs[i];
    if(!n||!n.charSheet)continue;
    var isSubject=(n.name===who);
    if(!n.partyMember&&!isSubject)continue;
    if(npcIsDead(n)&&!isSubject)continue;/* v1.439 (F1): a slain witness is as dead as a "dead" one */
    fileTo(n.charSheet);
  }
  if(filedAny&&typeof agendaBirthMaybe==="function")agendaBirthMaybe(kind,who,text);/* #330: a defining moment may birth a companion's new want (1 in 4, one per moment) */
  if(filedAny&&typeof Sound!=="undefined")Sound.play("click_glass");/* #7: before the toast — claims the playIfQuiet window */
  if(filedAny&&typeof showToast==="function")showToast("★ Defining moment: "+text);
  return filedAny;/* #40 GM tag (v1.307): lets the CORE_MEMORY handler report honestly — no muts line for a deduped no-op */
}
function detectCoreMoments(pre){
  if(!pre||!worldState||!worldState.character)return;
  var c=worldState.character,w=worldState.world||{},i;
  var here=w.location?(" at "+(w.sublocation?w.sublocation+", "+w.location:w.location)):"";
  var foe="";/* UA26: foes[] shape — name the engaged foe, else the first tracked one */
  if(worldState.combat&&worldState.combat.foes&&worldState.combat.foes.length)foe=" fighting "+creaturePublicName(worldState.combat.engaged||worldState.combat.foes[0].name);
  function cross(preHp,preMax,postHp,postMax,who){
    if(typeof preHp!=="number"||typeof postHp!=="number")return;
    var mx=(typeof postMax==="number"&&postMax>0)?postMax:preMax;
    if(typeof mx!=="number"||mx<=0)return;
    var th=Math.max(1,Math.floor(mx*0.1));// crossing semantics = free hysteresis: hovering low files once
    if(preHp>th&&postHp<=th)fileCoreMemory("near-death",who,who+" was nearly slain"+foe+here+" ("+Math.max(0,postHp)+"/"+mx+" HP).");
  }
  cross(pre.hp,pre.maxHp,c.hp,c.maxHp,c.name);
  /* #140③ (user go 2026-08-07): a LABEL flip is a defining moment — the person they are
     changed on the record. Crossing semantics come free (labels only change at the ±2
     thresholds); axis moves inside a label file nothing. */
  function alignFlip(preAl,postAl,who){
    if(preAl&&postAl&&preAl!==postAl)fileCoreMemory("alignment",who,who+"'s compass turned: "+preAl+" → "+postAl+here+".");
  }
  alignFlip(pre.align,c.actualAlignment,c.name);
  var seen=keyedDict(),ns=worldState.npcs||[];
  for(i=0;i<ns.length;i++){var n=ns[i];if(!n||!n.partyMember)continue;seen[n.name]=1;
    var p=pre.party[n.name];
    if(!p){fileCoreMemory("party",n.name,n.name+" joined the party"+here+".");continue;}
    if(!p.dead&&npcIsDead(n)){fileCoreMemory("death",n.name,n.name+" died"+foe+here+".");continue;}/* v1.439 (F1): "slain" now fires the death moment */
    if(n.charSheet){cross(p.hp,p.maxHp,n.charSheet.hp,n.charSheet.maxHp,n.name);alignFlip(p.align,n.charSheet.actualAlignment,n.name);}
  }
  var preNames=Object.keys(pre.party);
  for(i=0;i<preNames.length;i++){if(!seen[preNames[i]])fileCoreMemory("party",preNames[i],preNames[i]+" parted ways with the party"+here+".");}
  var rl=relationshipRows(c,null);
  for(i=0;i<rl.length;i++){var r=rl[i];
    if(!r||!r.bond||!r.entity)continue;
    if(typeof WEIGHTY_REL_RE!=="undefined"&&WEIGHTY_REL_RE.test(r.bond)&&pre.rels[r.entity]!==r.bond)
      fileCoreMemory("bond",r.entity,"The bond between "+c.name+" and "+r.entity+" became \""+r.bond+"\".");/* #168 W7: only the durable axis can mint a permanent moment; current dynamics are categorically excluded. */
  }
}
// ── Condition turn-stamps (#46, Phase A) ────────────────────────────────────────────────────
// ── #107: report what actually reached the sheet ────────────────────────────────────────────
// FIELD REPORT (2026-07-30): the GM narrated the quartermaster "handing over what's left of the
// blasting supplies, a few coils of rope, nothing fancy" and the player had no way to know
// whether any of it became inventory. Narration and sheet are separate channels — the prose can
// describe an acquisition the tags never made — and until now the sheet changed in silence.
//
// Same snapshot-diff idiom as Core Memory / conditions / relationships below, and for the same
// reason: ZERO parser contact. Deliberately NOT a showToast inside the ITEM_GAINED handler,
// because syncCharSheet applies a batch of ITEM_GAINED tags during its audit and already owns a
// louder per-correction trail (#50a) — a handler toast would double-report there. Wired at the
// TURN call site only, so syncCharSheet is excluded for free (the #40 precedent).
//
// Absence is deliberately meaningful: a narrated pickup with NO toast means the tag never fired.
// That is the signal the player has been missing, so this must never toast speculatively.
function inventorySnapshot(){
  if(!worldState||!worldState.character)return null;
  /* #599 (b4): the module's tally — units per item KEY (two spellings of one item sum; the old per-entry write let the
     last spelling overwrite the count), an unreadable entry skipped LOUDLY by invEntries, never a throw before applyMuts */
  return invTally(worldState.character.inventory||[]);
}
// Diff against a pre-applyMuts snapshot and announce the net gain. Counts are compared per
// normalized key so a stack going 5→7 reports "x2" (what you just got), never "x7" (what you
// now hold) — the delta is the answer to "did that land?". Returns the list for testability;
// null when nothing was gained, so callers can tell "no gains" from "toast suppressed".
var INV_TOAST_MAX=6;
function toastInventoryGains(pre){
  if(!pre)return null;
  var post=inventorySnapshot();if(!post)return null;
  var gained=[],k;
  for(k in post){
    if(!Object.prototype.hasOwnProperty.call(post,k))continue;
    var was=pre[k]?pre[k].n:0,now=post[k].n;
    if(now>was)gained.push(post[k].label+((now-was)>1?" x"+(now-was):""));
  }
  if(!gained.length)return null;
  // A sync-style batch could name dozens; keep the toast readable but never claim it listed all.
  var shown=gained.slice(0,INV_TOAST_MAX).join(", ");
  if(gained.length>INV_TOAST_MAX)shown+=" +"+(gained.length-INV_TOAST_MAX)+" more";
  if(typeof showToast==="function")showToast("🎒 Collected: "+shown,undefined,{kind:"inventory"});/* #772: an inventory change still pops up */
  return gained;
}
/* #638 (Thursday review 2026-10-15): the toast side of coinNarrationCheck (helpers.js) — when the coin the GM narrated and
   the coin it tagged disagree, ONE toast and one console line per turn, nothing else: no coin moves, no prompt byte, no state.
   The #50a loud-trail shape. Returns the line, or null when the prose and the tags agree (or the prose names no coin). */
function coinNarrationToast(clean,raw){
  var hit=(typeof coinNarrationCheck==="function")?coinNarrationCheck(clean,raw):null;if(!hit)return null;
  if(typeof showToast==="function")showToast(hit.line,7000);
  if(typeof console!=="undefined")console.warn("[coin] #638 "+hit.line);
  return hit.line;
}

/* #871: the Console side of repeatPaymentCheck (api.js): one line, nothing else. */
function repeatPaymentToast(clean,raw){
  var line=repeatPaymentCheck(clean,raw);if(!line)return null;
  if(typeof showToast==="function")showToast(line,7000);
  if(typeof console!=="undefined")console.warn("[coin] #871 "+line);
  return line;
}

// Same snapshot-diff pattern as Core Memory above, same rationale: zero parser contact (the
// running tag-table soak stays pristine; the stamp moves into the handlers at cutover and this
// post-pass retires). A condition present after applyMuts but not before gets .turn stamped —
// duration updates keep the ORIGINAL stamp (the affliction's onset, not its latest mention).
// syncCharSheet is excluded on purpose: an audit-filed correction has no honest onset turn.
function conditionSnapshot(){
  if(!worldState||!worldState.character)return null;
  function names(list){var m=keyedDict(),i;for(i=0;i<(list||[]).length;i++)m[list[i].name]=1;return m;}
  var snap={player:names(worldState.character.conditions),party:{}},i;
  var _csParty=partyCompanionsWithSheets(true);/* DELIBERATE (user ruling 2026-07-16): read-side snapshot keeps dead companions so DEATH-TURN condition changes still stamp/toast (routing to dead sheets is deliberate — see findCompanionNpc) */
  for(i=0;i<_csParty.length;i++)snap.party[_csParty[i].name]=names(_csParty[i].charSheet.conditions);
  return snap;
}
function stampNewConditions(pre){
  if(!pre||!worldState||!worldState.character)return;
  // Stamps new conditions with their onset turn AND toasts every change in both directions —
  // condition add/removal previously had zero UI feedback (v1.256, from the Daeris audit test:
  // "yay that it's done... no toast"). Toasting HERE instead of inside the tag handlers keeps
  // both parsers untouched (no pre-cutover double-implementation, no shadow-soak noise).
  function names(list){var m=keyedDict(),i;for(i=0;i<(list||[]).length;i++)m[list[i].name]=1;return m;}
  function diff(who,list,had){
    var i,now=names(list);
    for(i=0;i<(list||[]).length;i++){if(!had[list[i].name]){
      if(!list[i].turn)list[i].turn=worldState.turn;
      // v1.257: a strict "N turns/rounds" duration schedules its own audit — the expiry lives ON
      // the condition (derive, don't duplicate: no side schedule to desync; an early removal takes
      // its appointment with it). Free-text durations (hours, "until awakened") don't parse and
      // fall to the 12-turn staleness rule; a misparse costs one early audit, never a mutation.
      if(!list[i].until&&list[i].duration){var _dm=String(list[i].duration).match(/(\d+)\s*(?:turn|round)s?\b/i);if(_dm)list[i].until=worldState.turn+parseInt(_dm[1],10);}
      if(typeof showToast==="function")showToast("⚠ Condition: "+who+" — "+list[i].name+(list[i].duration?" ("+list[i].duration+")":""));
    }}
    var hk=Object.keys(had);
    for(i=0;i<hk.length;i++){if(!now[hk[i]]&&typeof showToast==="function")showToast("✓ Condition lifted: "+who+" — "+hk[i]);}
  }
  diff(worldState.character.name,worldState.character.conditions,pre.player);
  var i,_scParty=partyCompanionsWithSheets(true);/* DELIBERATE (user ruling 2026-07-16): mirrors conditionSnapshot — death-turn stamps/toasts must land */
  for(i=0;i<_scParty.length;i++)diff(_scParty[i].name,_scParty[i].charSheet.conditions,pre.party[_scParty[i].name]||{});
}
// ── Relationship turn-stamps + downgrade/audit triggers (#61) ───────────────────────────────
// Same snapshot-diff post-pass pattern as Core Memory (#40) and condition stamps (#46) above,
// same rationale: ZERO parser contact — tag_table stays the untouched sole parser, and
// syncCharSheet's audit-prompt applyMuts is naturally excluded (a sheet correction has no honest
// onset turn and shouldn't trip the downgrade nudge the player just hand-drove). Three jobs:
//   1. stamp .turn on new/changed relationship entries (player + companions) — feeds the
//      "(since tN)" ages in buildRelationshipAudit; pre-#61 entries stay unstamped ("long-standing");
//   2. detect a WEIGHTY→non-weighty descriptor overwrite and queue it on worldState.relDowngrades
//      for buildRelationshipDowngradeNudge (api.js) — plus a loud toast, per the no-silent-failure
//      policy. An explicit [RELATIONSHIP_REMOVED:] (entity gone entirely) is deliberate, not a
//      downgrade, and is NOT flagged;
//   3. on party composition change (join/leave), set worldState.relAuditDue so the relationship
//      audit fires next turn instead of waiting out the 40-turn window.
function relationshipSnapshot(){
  if(!worldState||!worldState.character)return null;
  function relMap(sheet,who){var m=keyedDict(),rows=relationshipRows(sheet,who),i;for(i=0;i<rows.length;i++){if(rows[i]&&rows[i].entity)m[rows[i].entity]=rows[i].bond||"";}return m;}
  var snap={player:relMap(worldState.character,null),party:{},names:{}},i;
  for(i=0;i<(worldState.npcs||[]).length;i++){var n=worldState.npcs[i];
    if(n&&n.partyMember){snap.names[n.name]=1;if(n.charSheet)snap.party[n.name]=relMap(n.charSheet,n.name);}}
  return snap;
}
function stampRelationshipChanges(pre){
  if(!pre||!worldState||!worldState.character)return;
  function sweep(who,sheet,had){
    var rows=relationshipRows(sheet,who),i;for(i=0;i<rows.length;i++){var r=rows[i];if(!r||!r.entity)continue;
      var prev=had[r.entity];
      if(prev===undefined){if(r.bond&&!r.bondTurn)r.bondTurn=worldState.turn;continue;}/* new bond */
      if(prev===(r.bond||""))continue;/* unchanged */
      r.bondTurn=worldState.turn;/* changed durable bond starts now */
      var _rk=relationshipEdgeKey(who,r.entity),_rr=worldState.relBondReceipts&&worldState.relBondReceipts[_rk],_explicit=!!(_rr&&_rr.turn===worldState.turn&&_rr.prev===prev&&_rr.next===(r.bond||""));
      /* #167: ANY rewrite of this pair's descriptor RESOLVES its pending downgrade check —
         a weighty restore healed it, a consciously different truth re-stated it; either way
         the persistent nudge stops. Resolve BEFORE the arm below so a fresh weighty→non-weighty
         on the same pair re-arms cleanly. */
      if(worldState.relDowngrades){
        for(var _di=worldState.relDowngrades.length-1;_di>=0;_di--){var _de=worldState.relDowngrades[_di];if(_de.who===who&&_de.entity===r.entity)worldState.relDowngrades.splice(_di,1);}
        if(!worldState.relDowngrades.length)delete worldState.relDowngrades;
      }
      if(!_explicit&&typeof WEIGHTY_REL_RE!=="undefined"&&WEIGHTY_REL_RE.test(prev)&&!WEIGHTY_REL_RE.test(r.bond||"")){
        if(!worldState.relDowngrades)worldState.relDowngrades=[];
        worldState.relDowngrades.push({who:who,entity:r.entity,prev:prev,next:r.bond||"",turn:worldState.turn});
        if(worldState.relDowngrades.length>8)worldState.relDowngrades.shift();/* bounded; oldest drop is also the stalest */
        if(typeof showToast==="function")showToast("⚠ Bond downgraded outside the axis adapter: "+(who||worldState.character.name)+" → "+r.entity+" (\""+prev+"\" → \""+(r.bond||"")+"\") — the GM will be asked to confirm");
      }
    }
  }
  sweep(null,worldState.character,pre.player);
  var i,nowNames=keyedDict();
  for(i=0;i<(worldState.npcs||[]).length;i++){var n=worldState.npcs[i];
    if(!n||!n.partyMember)continue;nowNames[n.name]=1;
    if(n.charSheet)sweep(n.name,n.charSheet,pre.party[n.name]||{});}
  var pk=Object.keys(pre.names),joined=false,left=false;
  for(i=0;i<pk.length;i++){if(!nowNames[pk[i]])left=true;}
  var nk=Object.keys(nowNames);
  for(i=0;i<nk.length;i++){if(!pre.names[nk[i]])joined=true;}
  if(joined||left)worldState.relAuditDue=worldState.turn;
}
// ── Ghost-consumable detection (#60) ─────────────────────────────────────────────────────────
// The t582 class: a consumable is narrated as spent (charge thrown, potion drunk) but the GM
// never emits [ITEM_LOST:] — the sheet ghosts the unit forever. Strengthening the stable prompt
// rule is spent (it already names "a charge detonated" and was ignored), and every auto-writer
// design was rejected (#60 row: a second model mutating authoritative inventory is the drift
// surface firing constantly). This is the house pattern instead — the ENGINE detects
// deterministically, the GM DECIDES via an engine note (buildConsumableNudge, api.js), and the
// only write path remains the battle-tested tag through the sole parser.
// Detection: an inventory entry counts as a consumable if its base name matches CONSUMABLE_RE.
// v1.384 (#60b) DELETED the original "or it is a counted stack (' xN', N≥2)" leg. That leg was
// added for the t582 "Blasting charge x4" form, but it never earned its keep: "charge" is in
// CONSUMABLE_RE, so the motivating case was always caught by name alone. What the count leg
// actually did was assert "counted ⇒ consumable", which is false for a party that outfits itself
// — on the t881 corpus 20 of 23 counted stacks were durable gear (Saddles x3, Mountain gloves x3,
// Boot liners x3, Iron key x4), and they generated 35 of 109 candidate hits over 120 turns.
// It is flagged when
// its HEAD NOUN appears in this turn's player action or GM narration with no matching
// ITEM_LOST/COMPANION_ITEM_LOST in the same response. Head-noun matching is deliberate: the t582
// narration said "a charge is wedged", never "Blasting charge" — full-name matching misses the
// real case. The cost is a loose match ("Frizwick charges the door" flags the stack); the nudge
// wording carries the leave-alone escape for exactly that, and the cooldown latch keeps an
// ignored nudge from re-nagging (CONSUMABLE_NUDGE_COOLDOWN).
// Head noun: "X of Y" compounds head on the first segment's last word ("Greater Potion of
// Healing" → potion); plain compounds on the last word ("Blasting charge" → charge).
function consumableHeadNoun(base){
  var b=String(base||"").replace(/\s*\([^)]*\)\s*$/,"").trim();
  var ofm=b.match(/^(.+?)\s+of\s+/i);if(ofm)b=ofm[1].trim();
  var words=b.split(/\s+/);
  return words[words.length-1]||"";
}
var GENERIC_CONSUMABLE_HEAD_RE=/^(?:fire|oil|acid|dust|powder|water)$/i;
var CONSUMABLE_USE_RE=/\b(?:drink(?:s|ing)?|drank|quaff(?:s|ed|ing)?|swallow(?:s|ed|ing)?|apply|applies|applied|applying|smear(?:s|ed|ing)?|hurl(?:s|ed|ing)?|throw(?:s|ing)?|threw|toss(?:es|ed|ing)?|lob(?:s|bed|bing)?|ignite(?:s|d|ing)?|light(?:s|ed|ing)?|detonat(?:e|es|ed|ing)|use(?:s|d|ing)?|spend(?:s|ing)?|spent|consum(?:e|es|ed|ing)|uncork(?:s|ed|ing)?|empty|empties|emptied|pour(?:s|ed|ing)?|sprinkl(?:e|es|ed|ing)|scatter(?:s|ed|ing)?|activat(?:e|es|ed|ing)|wedg(?:e|es|ed|ing))\b/i;
function consumableUseEvidence(hay,base,head){
  if(!GENERIC_CONSUMABLE_HEAD_RE.test(head))return true;
  var h=String(hay||"").replace(/’/g,"'"),b=String(base||"").replace(/’/g,"'").replace(/\s*\([^)]*\)\s*$/,"").trim();
  var esc=b.replace(/[.*+?^$\{\}()|[\]\\]/g,"\\$&").replace(/\s+/g,"\\s+"),re;
  try{re=new RegExp("\\b"+esc+"\\b","ig");}catch(e){return false;}
  var m;while((m=re.exec(h))){var win=h.slice(Math.max(0,m.index-80),Math.min(h.length,re.lastIndex+80));if(CONSUMABLE_USE_RE.test(win))return true;}
  return false;
}
function detectGhostConsumables(playerTxt,raw){
  if(!worldState||!worldState.character)return;
  var hay=String(playerTxt||"")+"\n"+String(raw||"");
  // item-loss tags already in this response → those items are handled, not ghosts
  var lostNorm=keyedDict(),tags=String(raw||"").match(/\[(?:COMPANION_)?ITEM_LOST:[^\]]+\]/g)||[],ti;
  for(ti=0;ti<tags.length;ti++){
    var cm=tags[ti].match(/\[COMPANION_ITEM_LOST:([^|\]]+)\|([^\]]+)\]/),pm=tags[ti].match(/\[ITEM_LOST:([^\]]+)\]/);
    if(cm){var owner=(typeof resolveNpcName==="function")?resolveNpcName(cm[1].trim()):cm[1].trim();lostNorm[owner+"|"+invStoredKey(_qtyParse(cm[2]).base)]=1;}
    else if(pm)lostNorm["|"+invStoredKey(_qtyParse(pm[1]).base)]=1;
  }
  var liveKeys=keyedDict();/* #60b: every key the current party can legitimately hold a latch for */
  function sweep(who,inv){
    var j,_ge=invEntries(inv||[]);/* #599 (b4): read through the module (an unreadable entry is skipped loudly there) */for(j=0;j<_ge.length;j++){
      var base=_ge[j].name,norm=itemKey(base);
      var itemDef=(typeof itemLookup==="function")?itemLookup(base):null;
      if(itemDef?itemDef.category!=="consumable":!CONSUMABLE_RE.test(base))continue;
      var key=(who||"")+"|"+norm;
      liveKeys[key]=1;
      if(lostNorm[key])continue;
      // #60b: the GM already answered "not spent" for this item at this exact count. Stay silent
      // until the count actually moves — a spend or a fresh acquisition is new information, a
      // re-mention of the same unspent stack is not (that re-nagging is what produced the leak).
      var kept=worldState.consumableKept&&worldState.consumableKept[key];
      if(kept!=null){
        if(kept===_ge[j].qty)continue;
        delete worldState.consumableKept[key];/* count moved — the confirmation is stale, let the check speak again */
      }
      var head=consumableHeadNoun(base);if(head.length<3)head=base;
      if(!consumableUseEvidence(hay,base,head))continue;
      var re;try{re=new RegExp("\\b"+head.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"(s|es)?\\b","i");}catch(e){continue;}
      if(!re.test(hay))continue;
      var last=worldState.consumableNudged&&worldState.consumableNudged[key];
      if(last!=null&&(worldState.turn-last)<CONSUMABLE_NUDGE_COOLDOWN)continue;
      var pending=false,pi;for(pi=0;pi<((worldState.consumablePending)||[]).length;pi++){if(worldState.consumablePending[pi].key===key){pending=true;break;}}
      if(pending)continue;
      if(!worldState.consumableChecks)worldState.consumableChecks=[];
      var dup=false,k;for(k=0;k<worldState.consumableChecks.length;k++){if(worldState.consumableChecks[k].key===key){dup=true;break;}}
      if(dup)continue;
      worldState.consumableChecks.push({who:who,item:base,key:key});
      if(worldState.consumableChecks.length>6)worldState.consumableChecks.shift();/* bounded; oldest is stalest */
    }
  }
  sweep(null,worldState.character.inventory);
  var ni,_swParty=livingPartyCompanions();/* #6: shared party scan */
  for(ni=0;ni<_swParty.length;ni++)sweep(_swParty[ni].name,_swParty[ni].charSheet.inventory);
  // #60b: prune orphaned latches (item fully spent, sold, or its owner left the party). The
  // standing monotonic-resources rule — consumableKept is per-item-per-owner and would otherwise
  // accumulate for the life of the campaign. The sweep above just enumerated every legitimate
  // key, so anything else is dead weight. A returning companion simply gets checked again.
  if(worldState.consumableKept){
    var kk=Object.keys(worldState.consumableKept),kx;
    for(kx=0;kx<kk.length;kx++)if(!liveKeys[kk[kx]])delete worldState.consumableKept[kk[kx]];
    if(!Object.keys(worldState.consumableKept).length)delete worldState.consumableKept;
  }
  if(worldState.consumablePending){worldState.consumablePending=worldState.consumablePending.filter(function(x){return x&&liveKeys[x.key];});if(!worldState.consumablePending.length)delete worldState.consumablePending;}
  /* #899: the queue too. A check waiting out a fight is dropped here once its item has left the sheet. */
  if(worldState.consumableChecks){worldState.consumableChecks=worldState.consumableChecks.filter(function(x){return x&&liveKeys[x.key];});if(!worldState.consumableChecks.length)delete worldState.consumableChecks;}
}
// ── THE GM-turn commit pipeline (audit 07-16 #5) ─────────────────────────────────────────────
// One home for the formerly duplicated sendAction/beginAdventure commit sequences. sendAction's
// order is CANONICAL — it carries UA6 (persist history BEFORE any display step) and every later
// fix; beginAdventure now inherits it, which closes its display-first gap (a throw in the
// opening addMsg used to strand a saved state whose transcript/sessionLog lacked the opening
// scene — exactly the desync class UA6 fixed for normal turns). rerollLast is deliberately NOT
// unified: it never re-runs applyMuts, swaps sessionLog entries instead of appending, and
// replaces the last transcript entry in place — different semantics, forcing it in would lie.
// opts:
//   userMsg   — user-role content pushed to sessionLog. sendAction passes apiTxt so the API
//               history stays consistent with what the GM actually answered (P3 engine notes
//               included); beginAdventure passes the intro directive.
//   playerTxt — clean player action text for detectGhostConsumables (#60).
//   isOpening — beginAdventure's opening scene: skips turn++/nameIdx rotation (the opening is
//               not a numbered turn), the ghost-consumable check (no player action yet), and
//               transient-marker maintenance (pendingLegacy/recentSwitch/recentlyLeft are
//               mid-game constructs) — explicit per-caller differences, never behavior loss.
//   onMutated — called the moment applyMuts lands (sendAction latches _committed here for the
//               E82 no-double-apply Retry guard).
// Returns the narrator message element.
var LOCATION_FILING_TURNS=8,TRAVEL_PRICE_TURNS=12;
function _driftEsc(s){return String(s||"").replace(/[.*+?^$\{\}()|[\]\\]/g,"\\$&");}
/* P4b (#169): the filing cue is now SENTENCE-disciplined. Dialogue is stripped first (spoken
   intent is not movement), and the sentence carrying the trigger must (a) be free of negation/
   hypothetical/dream framing and (b) contain the party ("you/we/us/the party") — a courier
   entering a fortress on the horizon is scenery, not an unfiled party location. */
var _LOC_CUE_VETO=/\b(?:not|never|won't|will not|cannot|can't|refuse[sd]?|if|unless|would|could|might|hop(?:e|es|ed|ing)|plan(?:s|ned|ning)?|intend(?:s|ed|ing)?|dream(?:s|t|ed|ing)?|vision|imagin\w+|nightmare|memor(?:y|ies))\b/i;
var _LOC_CUE_PARTY=/\b(?:you|your|we|us|our|the party)\b/i;
function detectLocationFilingCue(clean){
  var s=String(clean||"").replace(/"[^"]*"/g," ").replace(/“[^”]*”/g," ");if(!s)return null;
  var sents=s.match(/[^.!?]+[.!?]*/g)||[s];
  var nodes=(memory&&memory.map&&memory.map.nodes)||{},ks=Object.keys(nodes),i,k,nm,esc,si,sent;
  for(i=0;i<ks.length;i++){
    k=ks[i];if(nodes[k]&&nodes[k].parent)continue;nm=(typeof locDisplayLeaf==="function")?locDisplayLeaf(k):k;esc=_driftEsc(nm);
    var hitRe=new RegExp("(?:\\b(?:enter(?:s|ed|ing)?|inside|within)\\b[^.!?]{0,70}\\b"+esc+"\\b|\\bthrough\\b[^.!?]{0,90}\\b"+esc+"\\b)","i");
    var refRe=new RegExp("\\b(?:toward|towards|remembering|recalling)\\s+(?:the\\s+)?"+esc+"\\b|\\b(?:map|drawing|sketch)\\s+of\\s+(?:the\\s+)?"+esc+"\\b","i");
    for(si=0;si<sents.length;si++){
      sent=sents[si];
      if(!hitRe.test(sent)||refRe.test(sent))continue;
      if(_LOC_CUE_VETO.test(sent)||!_LOC_CUE_PARTY.test(sent))continue;
      return nm;
    }
  }
  for(si=0;si<sents.length;si++){
    sent=sents[si];
    if(_LOC_CUE_VETO.test(sent)||!_LOC_CUE_PARTY.test(sent))continue;
    /* audit 2026-11-19, P12: this pattern carried the /i flag, so its [A-Z] matched any letter and "You step through the doorway
       into the great hall" offered the place "into the great hall" — which the note then asked the GM to file. No flag: the
       verbs and the type noun are written in both cases, the NAME is one to three capitalised words. */
    var g=sent.match(/\b(?:[Ee]nter(?:s|ed|ing)?|[Ss]tep(?:s|ped|ping)?\s+into|[Pp]ass(?:es|ed|ing)?\s+into|[Ii]nside|[Tt]hrough)\b[^.!?]{0,45}?\b((?:[A-Z][A-Za-z'’.-]*\s+){1,3}(?:[Cc]hamber|[Hh]all|[Tt]unnel|[Vv]ault|[Ff]ortress|[Cc]itadel|[Kk]eep))\b/);
    if(g)return g[1].replace(/^the\s+/i,"").trim();
    /* review of 2438cfd7: a place named TYPE-first ("the Hall of Kings", "Keep Dunmoor") — the type noun, then a capitalised name */
    g=sent.match(/\b(?:[Ee]nter(?:s|ed|ing)?|[Ss]tep(?:s|ped|ping)?\s+into|[Pp]ass(?:es|ed|ing)?\s+into|[Ii]nside|[Tt]hrough)\b[^.!?]{0,45}?\b((?:[Cc]hamber|[Hh]all|[Tt]unnel|[Vv]ault|[Ff]ortress|[Cc]itadel|[Kk]eep)\s+(?:of\s+(?:the\s+)?)?[A-Z][A-Za-z'’.-]*(?:\s+[A-Z][A-Za-z'’.-]*){0,2})/);
    if(g)return g[1].replace(/[.\s]+$/,"");
  }
  return null;
}
/* #393: "the prose left the room". Inside a sub-location, a party sentence (no veto, dialogue stripped) that either
   carries an EXIT cue (out past the doors, onto the avenue, across the causeway…) or NAMES a sibling sub-location of
   the current world node is a leave cue. Returns the matched snippet or null. Pure over the map. */
var _SUB_EXIT_RE=/\b(?:step(?:s|ped|ping)?\s+(?:out|outside|onto|off)|walk(?:s|ed|ing)?\s+(?:out|outside|onto)|head(?:s|ed|ing)?\s+(?:out|outside|down\s+to\s+the\s+(?:street|lobby|road))|leav(?:e|es|ing)\s+(?:the\s+)?(?:room|suite|inn|shop|house|hall|chamber|building|tavern|temple|penthouse)|out\s+(?:past|through)\s+the\s+[^.!?]{0,40}\bdoors?\b|(?:onto|along|across|down|up|cross(?:es|ed|ing)?)\s+the\s+(?:[a-z-]+\s+){0,2}(?:street|avenue|road|causeway|promenade|square|bridge|quay|highway|lane|alley|boulevard|courtyard|gate|gates)|out\s+into\s+the\s+(?:street|cold|night|rain|sleet|fog|open|courtyard|yard))\b/i;
function detectSubLeaveCue(clean){
  if(!worldState||!worldState.world||!worldState.world.sublocation)return null;
  var s=String(clean||"").replace(/"[^"]*"/g," ").replace(/\u201c[^\u201d]*\u201d/g," ");if(!s)return null;
  var sents=s.match(/[^.!?]+[^.!?]*[.!?]*/g)||[s],si,sent,sub=String(worldState.world.sublocation).toLowerCase();
  var nodes=(memory&&memory.map&&memory.map.nodes)||{},wkey=(typeof locResolve==="function")?locResolve(worldState.world.location):worldState.world.location,ks=Object.keys(nodes),sibs=[],i;
  for(i=0;i<ks.length;i++){var nd=nodes[ks[i]];if(nd&&nd.parent&&locResolve(nd.parent)===wkey){var leaf=(typeof locDisplayLeaf==="function")?locDisplayLeaf(ks[i]):ks[i];if(String(leaf).toLowerCase()!==sub)sibs.push(leaf);}}
  for(si=0;si<sents.length;si++){sent=sents[si];if(_LOC_CUE_VETO.test(sent)||!_LOC_CUE_PARTY.test(sent))continue;
    var m=sent.match(_SUB_EXIT_RE);if(m)return m[0].trim();
    for(i=0;i<sibs.length;i++){if(new RegExp("\\b"+_driftEsc(sibs[i])+"\\b","i").test(sent))return sibs[i];}}
  return null;
}
/* Known interiors need a filing question on the next turn: the world-location watcher
   deliberately ignores child nodes. Prose is evidence for a question, never a state mutation. */
function detectKnownInteriorArrival(clean){
  if(!worldState||!worldState.world)return null;
  var s=String(clean||"").replace(/"[^"]*"/g," ").replace(/“[^”]*”/g," ");
  var sents=s.match(/[^.!?]+[.!?]*/g)||[],nodes=(memory&&memory.map&&memory.map.nodes)||{};
  var world=locResolve(worldState.world.location),current=locResolve(currentNodeKey()),keys=Object.keys(nodes),hit=null;
  for(var si=0;si<sents.length;si++){
    var sent=sents[si];
    if(_LOC_CUE_VETO.test(sent)||/\b(?:will|shall|tomorrow|when|before|until|once|suppose|remember\w*|recall\w*)\b/i.test(sent))continue;
    /* A later departure makes an earlier arrival insufficient evidence of the CURRENT room. */
    if(_LOC_CUE_PARTY.test(sent)&&_SUB_EXIT_RE.test(sent))return null;
    for(var i=0;i<keys.length;i++){
      var key=keys[i],node=nodes[key];
      if(!node||node.mergedInto||!node.parent||locResolve(node.parent)!==world)continue;
      var leaf=locDisplayLeaf(key),name=_driftEsc(leaf);
      var arrival=new RegExp("\\b(?:you|we|the party)\\s+(?:enter(?:s|ed)?\\s+|(?:step(?:s|ped)?|walk(?:s|ed)?|pass(?:es|ed)?)\\s+(?:back\\s+)?(?:into\\s+|through\\s+(?:(?:the\\s+)?doors?\\s+of\\s+)?)|(?:are|is|stand(?:s)?)\\s+(?:inside|within)\\s+)"+name+"(?:\\s+doors?)?(?=\\s*(?:[,;:.!?]|$))","i");
      if(arrival.test(sent))hit={place:leaf,nodeKey:key};
    }
  }
  return hit&&locResolve(hit.nodeKey)!==current?hit:null;
}
function armKnownInteriorFiling(raw,clean){
  if(/\[(?:LOCATION|SUBLOCATION):[^\]]+\]|\[SUBLOCATION_LEAVE\]/i.test(String(raw||"")))return false;
  var q=detectKnownInteriorArrival(clean);if(!q)return false;
  worldState.locationFilingPing={place:q.place,nodeKey:q.nodeKey,interior:true,turn:worldState.turn||0};
  delete worldState.locationFilingWatch;return true;
}
/* Reload recovery uses only the most recent committed GM reply. Never replay an older
   arrival across a newer departure, or treat the player's requested move as an arrival. */
function prepareInteriorLocationFiling(){
  if(!worldState||worldState.locationFilingPing||!sessionLog)return;
  for(var i=sessionLog.length-1;i>=0;i--){
    var m=sessionLog[i];if(m.role!=="assistant")continue;
    var clean=cleanTxt(m.content||"");
    if(!m.bk&&!m.rf&&!detectModelRefusal(clean))armKnownInteriorFiling(m.content,clean);
    return;
  }
}
function _driftNumber(v){var s=String(v||"").toLowerCase();return /^\d+$/.test(s)?parseInt(s,10):((typeof FUTURE_NUMBER_WORDS!=="undefined"&&FUTURE_NUMBER_WORDS[s])||0);}
function detectTravelPrice(clean){
  var s=String(clean||"");if(/\b(?:teleport|portal|instant(?:ly)?|magical shortcut)\b/i.test(s))return null;
  var num="(\\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)",m;
  m=s.match(new RegExp("\\b([A-Z][A-Za-z'’.-]*(?:\\s+[A-Z][A-Za-z'’.-]*){0,3})\\s+(?:is\\s+)?still\\s+"+num+"\\s+days?\\s+(?:south|north|east|west|away)\\b"));
  if(m)return {destination:m[1].trim(),days:_driftNumber(m[2])};
  m=s.match(new RegExp("\\b"+num+"\\s+days?\\s+(?:to|until|before\\s+reaching)\\s+([A-Z][A-Za-z'’.-]*(?:\\s+[A-Z][A-Za-z'’.-]*){0,3})\\b","i"));
  return m?{destination:m[2].trim(),days:_driftNumber(m[1])}:null;
}
function detectDatedCommitment(clean){
  /* #369b (field 2026-09-11, Silas Morne t49): the detector took the WHOLE narration and refused anything over 900 chars —
     66 of 108 GM turns in the owner's campaign — so the observer was blind on most turns, and first-match proximity is
     meaningless across a long text anyway (the first "pay" and the first "in three days" can be paragraphs apart while a
     later pair sits together). Scan SENTENCE WINDOWS — each sentence with its successor, so a horizon and its cue may
     straddle a full stop — and the proximity check and the quoted snippet stay sentence-local. Length is not a fence. */
  var s=String(clean||"").replace(/\s+/g," ").trim();if(!s)return null;
  var sents=s.replace(/([.!?…]["”')]?)\s+/g,"$1\n").split("\n");/* whitespace is already collapsed, so the newline is a free separator */
  for(var i=0;i<sents.length;i++){var w=sents[i]+(i+1<sents.length?" "+sents[i+1]:"");var hit=_datedCommitmentWindow(w);if(hit)return hit;}
  return null;
}
function _datedCommitmentWindow(s){
  var money=/\b(?:gold|gp|silver|sp|copper|cp|pay|payment|owe|owed|deliver|delivery|ready)\b/i;
  var interval=/\b(?:call\s+it|in|within|after)\s+(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:minutes?|hours?|days?|weeks?)\b/i;
  var hypo=/\b(?:if|could|might|maybe|hypothetically)\b/i.test(s);
  var mm=s.match(money),im=s.match(interval);
  if(mm&&im&&Math.abs(mm.index-im.index)<=160&&!hypo){var at=im.index,start=Math.max(0,at-130),end=Math.min(s.length,at+130);return s.slice(start,end);}
  /* #369 (panel second pass, Harper 3): the second axis — a promise or a threat with a stated HORIZON ("before the new
     moon", "on the night of the low tide", "give me a day, maybe two") beside a commitment cue. Two live positives on the
     owner's campaign went unregistered and drove the back half anyway; the note asks, the GM decides. */
  var horizon=/\b(?:(?:before|by|until|till|after|on)\s+(?:the\s+)?(?:new\s+moon|full\s+moon|next\s+(?:tide|low\s+tide|high\s+tide|dawn|moon|market\s+day)|night\s+of\s+the\s+\w+(?:\s+\w+)?|dawn|dusk|nightfall|sunrise|sunset|morning|noon|midnight|tomorrow|first\s+light)|tonight|give\s+me\s+(?:a|an|one|two|three)\s+(?:day|days|hour|hours|night|nights)|within\s+the\s+(?:hour|day|night|week))\b/i;
  var cue=/\b(?:will|shall|must|arrive|arrives|arriving|come|comes|coming|due|deliver|delivered|report|reports|attack|strike|strikes|return|returns|expect|expected|have\s+a\s+name|be\s+here|be\s+there|move|moves|sail|sails|hang|hangs|burn|burns)\b|'ll\b/i;
  var hypoH=/\b(?:could|would|hypothetically)\b/i.test(s);/* "maybe two" is a hedged horizon, not a hypothetical. #369b: "if" is NOT a fence — "if Father Vane finishes binding the vault tonight, nothing will ever sleep again" is a deadline-shaped danger, the exact thing this axis exists to catch; hedged modals stay fenced and the GM keeps the only-talk exit */
  var hm=s.match(horizon),cm=s.match(cue);if(!hm||!cm||Math.abs(hm.index-cm.index)>160||hypoH)return null;
  var hat=hm.index,hs=Math.max(0,hat-130),he=Math.min(s.length,hat+130);return s.slice(hs,he);
}
// W4 observers store at most one candidate per axis. They detect gaps and arm GM-decides notes;
// no prose path mutates location, clock, quests, schedules, or future-event lifecycle.
function observeDriftAxes(raw,clean){
  if(!worldState)return;raw=String(raw||"");clean=String(clean||"");var turn=worldState.turn||0;
  var hasLoc=/\[(?:LOCATION|SUBLOCATION):[^\]]+\]|\[SUBLOCATION_LEAVE\]/i.test(raw),cue;
  if(hasLoc){delete worldState.locationFilingWatch;delete worldState.locationFilingPing;}
  else if(!armKnownInteriorFiling(raw,clean)){
    cue=detectLocationFilingCue(clean);
    if(cue&&((typeof locSame==="function"&&locSame(cue,worldState.world.location))||(worldState.world.sublocation&&String(cue).toLowerCase()===String(worldState.world.sublocation).toLowerCase())))cue=null;
    var lw=worldState.locationFilingWatch;
    if(cue&&(!lw||String(lw.place).toLowerCase()!==String(cue).toLowerCase()))lw=worldState.locationFilingWatch={place:cue,firstTurn:turn,lastTurn:turn,count:1};
    else if(lw){lw.lastTurn=turn;lw.count=(lw.count||1)+1;}/* P4b: counting related-but-unnamed turns is the FEATURE (the ratified fixture: an entry survives eight untagged turns) — weak cues are killed at the SOURCE by the sentence discipline above */
    if(lw&&lw.count>=LOCATION_FILING_TURNS){worldState.locationFilingPing={place:lw.place,firstTurn:lw.firstTurn,turn:turn};delete worldState.locationFilingWatch;}
  }
  /* #393: the sub-location axis — a location tag settles it; otherwise two consecutive leave cues arm the nudge */
  if(hasLoc||!worldState.world||!worldState.world.sublocation){delete worldState.subLeaveWatch;if(hasLoc)delete worldState.subLeavePing;}
  else{var sc=detectSubLeaveCue(clean),sw=worldState.subLeaveWatch;
    if(sc){if(!sw||sw.sub!==worldState.world.sublocation)sw=worldState.subLeaveWatch={sub:worldState.world.sublocation,cue:sc,firstTurn:turn,count:1};else{sw.count=(sw.count||1)+1;sw.cue=sc;sw.lastTurn=turn;}
      if(sw.count>=SUBLEAVE_TURNS){worldState.subLeavePing={sub:sw.sub,cue:sw.cue,turn:turn};delete worldState.subLeaveWatch;}}
    else if(sw)delete worldState.subLeaveWatch;/* a narration that stays put breaks the streak */}
  if(typeof registerFile==="function")registerFile(clean,turn);/* #355: clerical-register census on the CLEANED narration */
  if(typeof registerCensusFile==="function"){registerCensusFile("label",registerLabelScan(raw),turn);registerCensusFile("idiom",idiomScan(clean),turn);}/* #372 ③④: the plot channel (raw tag operands) and modern idiom (cleaned narration) — counted, never a note */
  var price=detectTravelPrice(clean);
  if(price&&price.days>0)worldState.travelPriceWatch={destination:price.destination,expected:price.days*MIN_PER_DAY,startMin:clockNow(),startTurn:turn};
  var tw=worldState.travelPriceWatch,lm=raw.match(/\[LOCATION:([^\]]+)\]/i);
  if(tw&&lm){
    var arrived=locResolve(normalizeEndpointPair(lm[1].trim())),same=(typeof locSame==="function")?locSame(arrived,tw.destination):String(arrived).toLowerCase()===String(tw.destination).toLowerCase();
    if(same){var elapsed=Math.max(0,clockNow()-tw.startMin),shortfall=Math.max(0,tw.expected-elapsed);
      if(turn-tw.startTurn<=TRAVEL_PRICE_TURNS&&shortfall>=MIN_PER_HOUR&&!/\b(?:teleport|portal|instant(?:ly)?|shortcut|abandon(?:ed)?\s+the\s+route)\b/i.test(clean))worldState.travelPricePing={destination:tw.destination,elapsed:elapsed,shortfall:shortfall,turn:turn};
      delete worldState.travelPriceWatch;
    }
  }
  if(tw&&turn-tw.startTurn>TRAVEL_PRICE_TURNS)delete worldState.travelPriceWatch;
  var hasLifecycle=/\[(?:SCHEDULE|FUTURE_EVENT|QUEST)(?::|_)/.test(raw);
  if(hasLifecycle)delete worldState.commitmentPing;
  else{var dc=detectDatedCommitment(clean);if(dc)worldState.commitmentPing={text:dc,turn:turn};}
  if(worldState.commitmentPing&&turn-worldState.commitmentPing.turn>COMMITMENT_PING_MAX_AGE)delete worldState.commitmentPing;/* P4b (#169): a commitment nobody could deliver a note for in 10 turns is stale context, not a live gap */
}
/* #785 (field 2026-11-25, owner ruling "refuse, offer Retry"): a reply CUT before its story text. At high thinking a turn
   spent its output cap on thought and came back as tags ending mid-tag: no prose, no buttons. isBookkeepingResponse cannot
   tell that from a complete tags-only answer to an engine note, so the turn committed in silence - the party moved, the
   clock ran two hours, a quest closed, and the story showed nothing. The finish reason can tell them apart: a reply that
   was cut (the cap, or any early stop) and shows neither prose nor a dice card is refused BEFORE the commit. A reply cut
   mid-prose still commits, as before (#132 says so). */
function replyCutBeforeProse(resp,fin){
  if(!fin||!fin.cut||!String(resp||"").trim())return false;
  return !String(cleanTxt(resp)||"").trim()&&!String(diceTxt(resp)||"").trim();
}
/* Throws for such a reply; the caller's failed-turn path does the rest (nothing applied, the action put back, Retry). */
function refuseCutReply(resp,fin){
  if(!replyCutBeforeProse(resp,fin))return;
  if(typeof console!=="undefined")console.warn("[truncation] #785 the reply was cut before any story text (finish: "+(fin.reason||"?")+") - refused, nothing applied");
  if(typeof erCrumb==="function")erCrumb("turn-cut-refused",String(fin.reason||"?").slice(0,24));
  var e=new Error("The GM's reply was cut off before any story text"+(fin.cap?" (it ran out of room)":(fin.reason?" ("+fin.reason+")":""))+". Nothing was applied. Retry to ask again.");e.cutReply=true;throw e;
}
function isBookkeepingResponse(raw,clean,dice){
  if(String(clean||"").trim()||String(dice||"").trim())return false;
  var s=String(raw||""),known=keyedDict(),i,m,ms;
  if(typeof TAG_STRIP_NAMES!=="undefined")for(i=0;i<TAG_STRIP_NAMES.length;i++)known[TAG_STRIP_NAMES[i]]=1;
  if(typeof TAG_STRIP_BARE!=="undefined")for(i=0;i<TAG_STRIP_BARE.length;i++)known[TAG_STRIP_BARE[i]]=1;
  ms=s.match(/\[([A-Z][A-Z_]{1,})(?::[^\]]*)?\]/g)||[];
  for(i=0;i<ms.length;i++){m=ms[i].match(/^\[([A-Z][A-Z_]{1,})/);if(m&&known[m[1]])return true;}
  return false;
}
/* audit 2026-11-19, U9: put back what a commit wrote before its tag pass began to write — the player's line (the ONE entry
   the commit appended), the turn count with the name window, and the refusal mark of the turn that is being un-counted. */
function commitUndoHead(u){
  var tr=worldState.transcript||[];   /* before the tags land the ONLY entry a commit appends is the player's line */
  if(tr.length===u.len+1){tr.pop();if(typeof invalidateTranscriptMemo==="function")invalidateTranscriptMemo();}
  else if(tr.length!==u.len&&typeof console!=="undefined")console.warn("[commit] a commit that threw left "+(tr.length-u.len)+" entry(ies) in the book that are not its player line — left in place (audit U9)");
  worldState.turn=u.turn;
  if(worldState.unappliedRefusal&&worldState.unappliedRefusal.turn>u.turn)delete worldState.unappliedRefusal;/* a mark for a turn that no longer exists */
  if(typeof u.idx==="number"&&typeof memory!=="undefined"&&memory)memory.nameIdx=u.idx;
  if(typeof console!=="undefined")console.warn("[commit] the turn threw before its tags landed — the player's line and the turn count were put back (turn "+u.turn+"; audit U9)");
}
function commitGmTurn(resp,opts){
  var proposal=knowledgeRead(resp);
  resp=proposal.text;
  reviewDisclosure(resp,false,opts&&opts.judged);
  var _mapExtraction=(typeof atlasDiscoveryAccept==="function")?atlasDiscoveryAccept(resp,opts&&opts.mapExtraction):null;
  audioCommitDepth++;
  try {
  var _audioMuts=null,_audioRespawns=worldState.respawns||0;
  var o=opts||{};
  reviewProgress(resp,o.playerTxt);
  reviewCustody(resp,o.playerTxt,"story",null,o.custody&&o.custody.receipt);
  var knowledgeDraft=knowledgePlan(worldState,resp,o.knowledge||proposal.ops,worldState.turn+(o.isOpening||o.replacesRefusal||o.rollContinuation?0:1),o.judged);
  if(typeof clearPendingAction==="function")clearPendingAction();/* #14: a committed turn supersedes any persisted failed action */
  /* #197: an IN-BAND model refusal ("I cannot continue generating content for this scene…" —
     field t1985) is judged on the CLEAN text before any mutation. A refusal turn still commits
     (the player saw it; re-roll needs the transcript pair) but as NON-CANON: no tag application,
     rf-marked for retrieval exclusion, delivered note latches restored, loudly toasted. */
  var _refusal=(typeof detectModelRefusal==="function")&&detectModelRefusal(cleanTxt(resp));
  /* #28 (v1.670): the player's line enters the PERMANENT record only when its answer commits —
     logged HERE, before turn++ so the pair keeps its historical stamps (player@N, gm@N+1). A
     failed call now leaves NO orphan (the gpt-4o 44×429 memento class: runs of unanswered player
     lines): the old pre-call write in sendAction and its same-text dedup guard are DELETED —
     in-flight recovery is #14 pending-action's job, never the story record's. Refusal turns
     still log the pair (#197: the player saw it; re-roll needs it). Silent sends and Table Talk
     never pass logPlayer, and the opening has no player half. */
  /* audit 2026-11-19, U3 (owner ruling: a refusal's replacement goes through the normal commit). o.replacesRefusal: this
     reply answers a turn whose first reply was a refusal that applied nothing — the refusal's own commit logged the
     player's line and counted the turn, so neither happens again; everything else is the ordinary commit. */
  if(o.replacesRefusal)o.logPlayer=false;
  /* audit 2026-11-19, U9: the player's line and the turn count are written BEFORE the tag pass. A throw between here and
     the point where the caller is told state landed (onMutated) left both behind, and the Retry the caller then offered
     logged the line and counted the turn a second time. The head is now undone when the commit throws before its tags
     land (commitUndoHead); once they HAVE landed nothing is undone and the caller is told, so it offers no re-applying
     Retry (the E82 rule). "Landed" is read from applyMutsLiveSeq (api.js): the tag pass writes live state handler by
     handler, so a throw from INSIDE it may come after some of them wrote (the review of this change reproduced a
     second application through Retry when "landed" meant "applyMuts returned"). */
  var _u9={len:(worldState.transcript||[]).length,turn:worldState.turn,idx:(typeof memory!=="undefined"&&memory)?memory.nameIdx:undefined,seq:(typeof applyMutsLiveSeq==="number")?applyMutsLiveSeq:0};
  try{
  if(o.logPlayer&&o.playerTxt!=null&&!o.isOpening)logTranscript("player",o.playerTxt);
  if(!o.isOpening&&!o.replacesRefusal&&!o.rollContinuation){
    worldState.turn++;
    if(typeof memory.nameIdx==="number")memory.nameIdx+=10; // rotate the AVAILABLE NAMES window once per narrative turn (buildSysPrompt only peeks — audit #12)
  }
  // Order is significant: applyMuts on raw text first, then cleanTxt strips tags.
  var _cmPre=coreMemorySnapshot();/* #40: pre-state for the defining-moments diff */
  var _cnPre=conditionSnapshot();/* #46: pre-state for condition turn-stamps */
  var _rlPre=relationshipSnapshot();/* #61: pre-state for relationship stamps + downgrade/audit triggers */
  var _clkPre=(typeof clockNow==="function")?clockNow():null;/* #105b: pre-state for the per-turn time receipt */
  var _invPre=inventorySnapshot();/* #107: pre-state for the "what did I actually collect" toast */
  if(_refusal){
    /* Owner ruling 2026-08-20: refused narration is not tag-accessible. The parser never runs;
       tagLogRefusal records the withheld tag names in the provenance ring so the zero-tag turn
       is attributable (#137 — absence must never be ambiguous). Delivered engine notes were
       never acted on, so their one-shot latches are un-burned (the #151 principle — same reason
       a dead provider call restores them; the snapshot rides in via sendAction's opts). */
    if(typeof tagLogRefusal==="function")tagLogRefusal(resp);
    /* U3: THE MARK. This turn's tags were never applied, and what was sent is kept so a re-roll can send it again as the
       turn it was. Set only here — never by the `rf` flag, which a real turn re-rolled INTO a refusal also carries. */
    if(o.resend&&typeof o.resend.txt==="string"&&o.resend.txt)worldState.unappliedRefusal={turn:worldState.turn,txt:o.resend.txt,silent:!!o.resend.silent,rollTag:o.resend.rollTag||null};else delete worldState.unappliedRefusal;
    if(o.latchSnap&&typeof restoreNoteLatches==="function")restoreNoteLatches(o.latchSnap);
    if(typeof noteLogDiscard==="function")noteLogDiscard();/* #309: a note the GM never acted on is not a note the engine fired */
    console.warn("[refusal] the model declined to narrate (turn "+worldState.turn+") — committed as NON-CANON: embedded tags withheld, retrieval-excluded (#197)");
    if(typeof showToast==="function")showToast("⚠ The model declined this scene — ask again or rephrase",6000);
    if(typeof erCrumb==="function")erCrumb("turn-refused",{t:worldState.turn,ch:String(resp||"").length});
  }else{
  _audioMuts=applyMuts(resp,{deferSave:true,allowCheck:o.allowCheck});delete worldState.unappliedRefusal;/* U3: tags have landed for this turn (or a later one) — the mark is spent HERE, so a failure in any step below can never let a re-roll apply them twice *//* #272 D1: the commit save below is THE turn's one save — applyMuts' trailing save was LZ pass 1 of three */if(o.progress&&typeof questFiledAs==="function")questFiledAs(o.progress);/* #861, before the save */
  if(knowledgeDraft&&!(_audioMuts.errors&&_audioMuts.errors.length))worldState.knowledge=knowledgeDraft;
  if(o.latchSnap&&typeof noteLogCommit==="function")noteLogCommit();else if(typeof noteLogDiscard==="function")noteLogDiscard();/* #309: the notes ring files only DELIVERED gameplay notes (latchSnap rides only on those turns) */
  /* #149: a FIRED aftermath nudge is consumed by the turn that commits — whether the GM filed
     a [LOCATION_STATE:] or stayed silent, the one shot is spent. A pending stamped by THIS
     response's own combat close has no .fired flag and survives to fire next turn; a failed
     provider call never reaches here, so the shot survives transport loss. */
  if(worldState.pendingLocState&&worldState.pendingLocState.fired)delete worldState.pendingLocState;
  }
  }catch(eHead){if(typeof applyMutsLiveSeq==="number"&&applyMutsLiveSeq!==_u9.seq){delete worldState.unappliedRefusal;/* its tags are in: the mark is spent, as on the line above */if(o.onMutated)o.onMutated();}else commitUndoHead(_u9);throw eHead;}/* U9 */
  if(o.onMutated)o.onMutated();/* state is now mutated — callers that offer Retry must latch here (E82) */
  if(!_refusal&&typeof atlasKnowledgeCommitResult==="function"){
    var _mapCommit=atlasKnowledgeCommitResult(resp,_audioMuts&&_audioMuts.mapReveals);/* Public discoveries and their narrated receipts must precede the camp snapshot. */
    resp=_mapCommit.text;
    if(typeof atlasDiscoveryCommit==="function")atlasDiscoveryCommit(_mapExtraction,_mapCommit);
  }
  if(typeof atlasFollow==="function")atlasFollow();/* #684: the atlas follows the committed location pointer — after the parser, never inside it; a no-op without an atlas, and it cannot throw */
  if(worldState.checkpointDue){var _cpr=worldState.checkpointDue;delete worldState.checkpointDue;if(typeof takeCheckpoint==="function")takeCheckpoint(_cpr);}/* #300: the camp queued by [REST:long] / an act close is taken here, after the response committed */
  if(worldState.deathPending&&typeof resolvePlayerDeath==="function")resolvePlayerDeath();/* #300: the death narration is in the book; now the consequence */
  if(worldState.deathScene&&typeof deathSceneAdvance==="function"){if(worldState.deathScene.stage==="arrive")deathSceneAdvance("arrive");else if(worldState.deathScene.stage==="answer")deathSceneAdvance("answer");}/* #301: the scene's turn boundary */
  detectCoreMoments(_cmPre);stampNewConditions(_cnPre);stampRelationshipChanges(_rlPre);/* #40/#46/#61: AFTER applyMuts */
  if(typeof agendaAdoptSeeds==="function")agendaAdoptSeeds();/* #330: a blueprint want adopts onto the sheet the turn it exists */
  toastInventoryGains(_invPre);/* #107: say what reached the sheet — silence means the tag never fired */
  if(!o.isOpening){
    // #137 stay-behind watcher (fast path; buildPresenceAudit is the deterministic sibling):
    // a narrated stay-behind with NO [PARTY_SPLIT:] in the same response arms a one-shot ping
    // for buildStayBehindNudge. Only non-split members are scanned — an already-recorded split
    // needs no nudge, and a response that carries ANY [PARTY_SPLIT:] is handling its own splits.
    if(!_refusal&&typeof detectStayBehind==="function"&&String(resp).indexOf("[PARTY_SPLIT:")<0){/* #197: a refusal is not narration — no presence inference from it */
      var _sbNames=livingPartyCompanions().filter(function(n){return !(n.charSheet&&n.charSheet.splitLoc);}).map(function(n){return n.name;});
      var _sbHit=detectStayBehind(resp,_sbNames);
      if(!_sbHit&&typeof detectPartyAbsenceCorrection==="function")_sbHit=detectPartyAbsenceCorrection(o.playerTxt,_sbNames);
      if(_sbHit)worldState.presencePing={name:_sbHit,turn:worldState.turn};
      /* #189ⓐ: the PLAYER-INPUT twin — a departure declared in the player's own words
         ("You two get some sleep") that neither the GM's tags nor its prose recorded. Its own
         ping/builder because the wording differs (player-declared vs narrated) and names may
         be absent (a nameless subgroup directive — the GM resolves who). */
      if(!_sbHit&&typeof detectPlayerStayBehind==="function"){
        var _psbHit=detectPlayerStayBehind(o.playerTxt,_sbNames);
        if(_psbHit)worldState.playerSplitPing={names:_psbHit.names||[],turn:worldState.turn};
      }
    }
    /* #469: a bystander retold a party member's defining moment in the record's words (the Village lien line, 21 of 135
       turns). Exempt = the hero + the living party — their own telling is theirs; a SAY-less segment is the narrator, not a
       bystander (the detector ignores it). Arms the one-shot ping for buildMotifNudge; the repeat count lives on its latch. */
    if(!_refusal&&typeof detectMomentRetelling==="function"){
      var _mmList=[],_mmEx=[worldState.character.name],_mmi;(worldState.character.coreMemories||[]).forEach(function(m){_mmList.push(m);});
      var _mmParty=livingPartyCompanions();for(_mmi=0;_mmi<_mmParty.length;_mmi++){_mmEx.push(_mmParty[_mmi].name);((_mmParty[_mmi].charSheet&&_mmParty[_mmi].charSheet.coreMemories)||[]).forEach(function(m){_mmList.push(m);});}
      var _mmHit=detectMomentRetelling(resp,_mmList,_mmEx);
      if(_mmHit){worldState.motifPing={speaker:_mmHit.speaker,who:_mmHit.who,gist:_mmHit.gist,camp:_mmHit.camp||null,turn:worldState.turn};/* #481 C9: the campaign rides the ping */console.info("[motif] "+_mmHit.speaker+" retold "+_mmHit.who+"'s defining moment ("+_mmHit.words+" shared words) — RETOLD MEMORY note armed (#469)");}
    }
    if(!_refusal)detectGhostConsumables(o.playerTxt,resp);/* #60: ghost-consumable check — queues for buildConsumableNudge; syncCharSheet naturally excluded (its audit already asks for missing tags); #197: refusals excluded too */
    if(worldState.pendingLegacy){var _lcn=worldState.pendingLegacy.name,_lp=worldState.pendingLegacy;
      if(_lp.introduced||resp.indexOf(_lcn)>=0){if(!_lp.introduced){if(!worldState.legacyCharsUsed)worldState.legacyCharsUsed=[];worldState.legacyCharsUsed.push(_lcn);_lp.introduced=true;}if(relationshipAdoptPortableProposals(_lp,_lcn))worldState.pendingLegacy=null;}// introduced relationship conflicts transfer losslessly before the transient cameo record retires
      else if((worldState.turn-_lp.queuedAt)>=5){worldState.pendingLegacy=null;}// expired unintroduced → un-queue WITHOUT burning them, so they can roll again later (audit E85)
    }
    if(worldState.recentSwitch&&(worldState.turn-worldState.recentSwitch.turn)>=2)worldState.recentSwitch=null; // POV reinforcement done; sessionLog now carries new-POV turns
    /* #172: the D12 exit clear is COMPLIANCE-boxed, not time-boxed. It used to fire once three turns
       had passed regardless of whether the GM ever switched back — miss that window and the campaign
       narrated in third person forever, with nothing left to correct it (the field report). The
       retirement now lives in personDriftDetect, which clears mpEnded the moment a response actually
       narrates in second person. A GM that complies on turn 1 retires it a turn EARLIER than the old
       counter did; one that never complies keeps being asked. */
    if(worldState.recentlyLeft){worldState.recentlyLeft=worldState.recentlyLeft.filter(function(x){return (worldState.turn-x.turn)<2;});if(!worldState.recentlyLeft.length)worldState.recentlyLeft=null;}
    if(worldState.recentAbandon){worldState.recentAbandon=worldState.recentAbandon.filter(function(x){return (worldState.turn-x.turn)<2;});if(!worldState.recentAbandon.length)worldState.recentAbandon=null;}/* #229: same 2-turn shelf as recentlyLeft */
    if(worldState.recentWallSweep){worldState.recentWallSweep=worldState.recentWallSweep.filter(function(x){return (worldState.turn-x.turn)<2;});if(!worldState.recentWallSweep.length)worldState.recentWallSweep=null;}/* #234: the wall's post-sweep note rides the same shelf */
  }
  if(typeof erCrumb==="function")erCrumb("turn","t"+worldState.turn+" "+String(resp||"").length+"ch");
  var clean=cleanTxt(resp),dice=diceTxt(resp),_bookkeeping=isBookkeepingResponse(resp,clean,dice);
  if(!o.isOpening&&!_refusal&&typeof observeDriftAxes==="function")observeDriftAxes(resp,clean);/* #197: refusal text is meta-voice, not narration — no drift-axis candidates from it */
  if(!_refusal&&typeof namesObserve==="function")namesObserve(resp,clean,worldState.turn);/* #786: a name said aloud is given; a name the narrator or a button used before that arms the note. The opening is read too */
  // UA6: persist HISTORY before any display step. applyMuts' trailing saveAll already
  // persisted the mutated state, so a throw in addMsg/TTS used to strand a saved state
  // whose sessionLog/transcript lacked this GM turn — next prompt desynced from state,
  // narration lost. With history+state saved first, a display throw leaves them
  // consistent and reload REPLAYS the missed narration from the transcript.
  /* #105b: the time receipt. Read the clock AFTER every mutation (TIME_ADVANCE, and the [REST:long]
     dawn roll that restSpells owns) so the stamp is what the clock ACTUALLY did this turn, not what
     the tag claimed. A zero here is real signal — it means the GM billed the turn no time at all. */
  if(!_refusal&&typeof personDriftDetect==="function")personDriftDetect(clean,_bookkeeping);/* #172: narrative-person watcher — CLEAN text (tag payloads carry no prose person), post-applyMuts, beside the phase watcher for the same reason: sheet-sync and Table Talk never reach commitGmTurn, so only real narration is judged; #197: a refusal is first-person meta by nature and must not count as drift */
  if(!_refusal&&typeof clockPhaseDetect==="function")clockPhaseDetect(clean);/* #158: phase-mismatch watcher — post-applyMuts (the parser tail already reconciled any [TIME:], so agreement self-silences by band math), CLEAN text only (raw would match the tags' own words). Openings included; sheet-sync and TT never pass through commitGmTurn, so non-story text is never scanned; #197: refusal text asserts no phase */
  /* #189ⓑ: item-owner binding watcher — CLEAN committed prose only, refusals excluded, one
     standing record (first wins until delivered, so a multi-turn scene can't re-arm mid-nudge). */
  if(!_refusal&&!worldState.itemMisPing&&typeof detectItemMisattribution==="function"){
    var _imHit=detectItemMisattribution(clean);
    if(_imHit)worldState.itemMisPing={wrong:_imHit.wrong,item:_imHit.item,owner:_imHit.owner,turn:worldState.turn};
  }
  /* #638: the coin the prose names against the coin the tags landed — CLEAN text beside the other prose watchers, the RAW reply
     for its [GOLD:] tags, refusals excluded; a detector must never cost a turn, so a throw is said and skipped. */
  if(!_refusal&&typeof repeatPaymentToast==="function"){try{repeatPaymentToast(clean,resp);}catch(_re){console.warn("[coin] #871 the repeat-payment check threw \u2014 skipped, the turn goes on: "+(_re&&_re.message));}}
  if(!_refusal&&typeof coinNarrationToast==="function"){try{coinNarrationToast(clean,resp);}catch(_ce){console.warn("[coin] #638 the narration check threw \u2014 skipped, the turn goes on: "+(_ce&&_ce.message));}}
  logTranscript("gm",clean,resp,(_clkPre===null?undefined:clockNow()-_clkPre),{bookkeeping:_bookkeeping,refusal:_refusal,replaceRefusal:!!o.replacesRefusal});
  worldState.lastTurnAt=Date.now();/* #308: Car Mode's "previously on" keys off how long ago the last turn landed */
  var _slUser={role:"user",content:o.userMsg},_slGm={role:"assistant",content:resp};
  if(_bookkeeping){_slUser.bk=1;_slGm.bk=1;}
  sessionLog.push(_slUser,_slGm);if(o.onLogged)o.onLogged();/* U3: the caller holding a set-aside exchange learns the new one is in */
  /* #272 D1: the speaker map derives and stamps BEFORE the single commit save, so the turn's
     state, history, AND .sp attribution persist atomically in ONE LZ pass — the old post-save
     stamp invalidated the compression memo and forced a third full-transcript pass (f70).
     Bookkeeping turns never stamped speakers (narrateWithSpeakers ran after their early return)
     and still don't. */
  var _spMap=_bookkeeping?null:deriveAndStampSpeakers(clean,resp,worldState.transcript[worldState.transcript.length-1],worldState.transcript);
  if(!_refusal&&_audioMuts&&_audioMuts.audioCandidates&&!( _audioMuts.errors&&_audioMuts.errors.length)&&(worldState.respawns||0)===_audioRespawns)audioFileCandidates(_audioMuts.audioCandidates,o.audioScope);
  if(_bookkeeping){
    var _audioSaved=saveAll();
    if(!_refusal&&_audioSaved!==false)audioScenePublish("turn",true);/* bookkeeping turns never reach generateActions — the commit is their one sync */
    processPendingCompanionSheets();
    if(worldState.pendingItemDefs&&worldState.pendingItemDefs.length&&typeof showItemDefConfirmModal==="function")showItemDefConfirmModal();if(worldState.pendingRewardClaims&&worldState.pendingRewardClaims.length&&typeof showRewardClaimModal==="function")showRewardClaimModal();/* #215: an unanswered claim survives the tab closing */
    return null;
  }
  /* #280b (field 2026-08-29): the narration commit persists LOCALLY; the turn's ONE cloud sync
     moves to generateActions' completion. The commit-time POST fired at +1.5s — inside the
     suggestion call's async window, AFTER its E26 lastActions clear — so the server blob carried
     null buttons, the JP0-11 size cap skips the page-hide flush on any mature save, and the
     second device rendered the newest narration buttonless. UA6 unchanged: state+history+speakers
     still persist here, before any display step. */
  var _held=!_refusal&&/\[CHECK:/.test(String(resp))&&checkHoldsProse(worldState.pendingCheck);/* #767: this reply asks for a roll the player's own action needs — its prose waits for the dice (computed before the persist: it displays nothing) */
  var _rollFor=_rollReply;_rollReply=null;
  var _rollUp=!!(_rollFor&&_rollReveal&&_rollReveal.tag===_rollFor&&_rollReveal.el&&typeof document!=="undefined"&&document.contains(_rollReveal.el));/* #793: the roll's own card already shows this result */
  if(_rollUp)dice=rollReplyDiceHtml(resp,_rollFor,true);/* the cards this reply is PAINTED with; `dice` has no reader after the paint. Kept off the paint line: suites anchor on it */
  if(!_refusal){
    if(o.custody&&o.custody.offers&&o.custody.offers.length){
      worldState.pendingItemOffers={turn:worldState.turn,items:o.custody.offers.slice()};
    }else if(worldState.pendingItemOffers&&worldState.turn>(worldState.pendingItemOffers.turn||0)){
      delete worldState.pendingItemOffers;
    }
  }
  var _audioSaved=saveLocal();
  var narEl=addMsg("narrator",(dice||"")+preRollProseHtml(clean,_held),{replayText:clean,turn:worldState.turn,ck:(typeof clockNow==="function"?clockNow():null)});/* escProse (in preRollProseHtml): escape model output before it hits the story DOM (audit E11) */
  preRollReveal(narEl);/* #767: prose an EARLIER roll held is shown once a new turn lands (a roll the player answered by typing has no dice to wait for); this turn's own stays held */
  if(!_refusal&&_audioSaved!==false)audioScenePublish("turn",true);
  if(_spMap&&narEl)narEl._sp=_spMap;   // the per-message replay button reads this at click time
  var _heldSpeech=_held&&!(typeof carMode!=="undefined"&&carMode);/* #767: held prose is not read out either; Car Mode has no page to hold it on and its loop waits on the narration, so a drive hears it as before */
  speakNarration(_heldSpeech?"":clean,_heldSpeech?null:_spMap);/* #96: map derived from the response's own [SAY:] tags; #177: entry + owning array were captured together at the stamp */
  if(!_refusal&&o.progress){if(o.progress.filed&&typeof showToast==="function")showToast(o.progress.filed);/* #861: a quest named after the act */if(o.progress.ping&&!worldState.skelTitlePing)worldState.skelTitlePing=o.progress.ping;if(o.progress.held&&o.progress.held.length&&typeof consolePush==="function"){consolePush("Progress held: "+o.progress.held.join("; "),"notice",false);if(typeof consoleDotPaint==="function")consoleDotPaint();}}
  if(!_refusal&&o.custody&&o.custody.notice)addMsg("system",o.custody.notice);
  if(!_refusal&&o.custody&&o.custody.deferred&&o.custody.deferred.length){
    console.info("[items] #915 unconfirmed gain held for player action: "+o.custody.deferred.join(", "));
    if(typeof consolePush==="function"){consolePush("Item held until accepted: "+o.custody.deferred.join(", "),"notice",false);if(typeof consoleDotPaint==="function")consoleDotPaint();}
  }
  generateActions(narEl);
  processPendingCompanionSheets();// draw up sheets for any narrative-path join this turn (audit P2)
  /* #81: [ITEM_DEF:] proposals queued by this turn go to the player NOW — the confirm modal is
     the only path from proposal to canon (accept writes the overlay; decline drops loudly). */
  if(worldState.pendingItemDefs&&worldState.pendingItemDefs.length&&typeof showItemDefConfirmModal==="function")showItemDefConfirmModal();if(worldState.pendingRewardClaims&&worldState.pendingRewardClaims.length&&typeof showRewardClaimModal==="function")showRewardClaimModal();/* #215: an unanswered claim survives the tab closing */
  return narEl;
  } finally { audioCommitDepth--; }
}
// TODO #1 P3 (D4): mid-round suggestion refresh — strip the previous sub-turn's buttons off the
// last narration and generate a fresh set for the (new) spotlight PC. DOM-side companion to the
// pure queue helpers in helpers.js.
function mpRefreshSuggestions(){
  var story=document.getElementById("story-narrative");if(!story)return;
  var nars=story.querySelectorAll(".msg.narrator");if(!nars.length)return;
  var narEl=nars[nars.length-1];
  _removeActionWraps(narEl);
  generateActions(narEl);
}
// B16: hand the player their words back after a FAILED turn. sendAction clears the box at submit,
// so until now a failure left the typed/spoken action reachable only through the Retry button —
// and a page killed before that tap (exactly what the reporting device's previous load did) lost
// it entirely. Worst in hands-free Car Mode, where "just retype it" is not an option.
// Refuses to clobber: STT auto-listen (or the player) can queue a NEW action while the turn is in
// flight, and that draft outranks a failed one. Returns true only when it actually restored.
// Takes the element rather than reading the DOM so the caller's existing reference is reused and
// the rule stays testable without a document.
function restoreFailedInput(inp,txt){
  if(!inp||!txt||String(inp.value||"").trim())return false;
  inp.value=txt;return true;
}
// #14 (B16 residual): restoreFailedInput only survives within the page load — a kill before
// the retry tap erased the action (exactly what the reporting device did). The pending action
// persists in its OWN key, written ONLY on the story-failure path, cleared by the next
// committed turn. Deliberately NOT lastAction (it feeds ragRetrieve — persisting it would
// change RAG's first-query-after-reload input) and deliberately NOT saveAll (a failure-path
// flush would also persist the orphan player transcript entry). Campaign-stamped so a switch
// never resurrects another campaign's draft — a foreign draft is left in place for its owner.
function savePendingAction(txt){
  txt=String(txt||"").trim();if(!txt)return;
  try{store.set(PENDING_ACT_K,JSON.stringify({camp:(worldState&&worldState.campId)||null,txt:txt}));}
  catch(e){console.warn("[pending] could not persist the failed action:",e&&e.message);}
}
function clearPendingAction(){try{store.del(PENDING_ACT_K);}catch(e){}}
/* audit 2026-11-19, U7: a ROLL whose send fails. The check is deleted and saved before the silent send (so a reload cannot
   roll it twice), and a silent send was never kept as a pending action — after a reload the roll was simply gone, with
   the limited ability it spent. The roll rides the SAME key as a failed action (one pending thing per device; a commit
   clears it; campaign-stamped), marked as a roll and stamped with its turn: it is never put into the story box
   (restorePendingAction refuses a roll record — its text is an engine note), and it is offered again only on the turn
   it was made, while no newer check waits. */
function savePendingRoll(txt,rollTag){
  txt=String(txt||"").trim();rollTag=String(rollTag||"");if(!txt||!rollTag||!worldState)return;
  var kept=JSON.stringify({camp:worldState.campId||null,txt:txt,roll:rollTag,turn:worldState.turn});
  try{ store.set(PENDING_ACT_K,kept); }
  catch(e){console.warn("[pending] could not persist the failed roll:",e&&e.message);}
}
function restorePendingRoll(){
  var raw=null;try{raw=store.get(PENDING_ACT_K);}catch(e){return null;}
  if(!raw||!worldState)return null;
  var rec=null;try{rec=JSON.parse(raw);}catch(e){return null;/* restorePendingAction heals a corrupt record */}
  if(!rec||!rec.roll||!rec.txt||!String(rec.txt).trim())return null;
  if(rec.camp!==(worldState.campId||null))return null;
  if(rec.turn!==worldState.turn||worldState.pendingCheck)return null;/* the story moved on, or the GM asked for a newer roll */
  return {txt:String(rec.txt),rollTag:String(rec.roll)};
}
/* The load's offer: one line in the story with the button that sends the roll as the silent continuation it was. */
function pendingRollOffer(){
  if(!restorePendingRoll())return false;
  addMsg("system","\uD83C\uDFB2 Your last roll was made, but it never reached the Game Master. <button class='qa' onclick='pendingRollSend(this)'>Send the roll</button>",{html:true});/* the engine's own markup: a system line is painted as text unless it says so (audit H1) — the review found the button printed as text */
  if(typeof showToast==="function")showToast("\u21A9 Unsent roll recovered");
  return true;
}
function pendingRollSend(btn){
  if(typeof busy!=="undefined"&&busy){if(typeof showToast==="function")showToast("Wait for the turn to finish",3000);return;}
  var pr=restorePendingRoll();
  if(!pr){if(typeof showToast==="function")showToast("That roll is no longer waiting.",3000);if(btn)btn.disabled=true;return;}
  if(btn)btn.disabled=true;
  sendAction(pr.txt,{mpBypass:true,silent:true,rollTag:pr.rollTag});
}
function restorePendingAction(){
  var raw=null;try{raw=store.get(PENDING_ACT_K);}catch(e){return null;}
  if(!raw)return null;
  var rec=null;try{rec=JSON.parse(raw);}catch(e){clearPendingAction();return null;/* corrupt record: self-heal, loudly pointless to keep */}
  if(!rec||!rec.txt||!String(rec.txt).trim())return null;
  if(rec.roll)return null;/* U7: a kept roll is an engine note, never the player's words — restorePendingRoll owns it */
  if(rec.camp!==((worldState&&worldState.campId)||null))return null;
  return rec.txt;
}
async function sendAction(override,opts){
  if(busy||!worldState)return;
  if(!(opts&&opts.silent)&&typeof turnSettleOwed==="function"&&turnSettleOwed()){if(typeof showToast==="function")showToast("One moment — the last turn is still settling.");return;}/* #777 review (finding 8) */
  var inp=document.getElementById("action-input");
  if(typeof atlasFollow==="function")atlasFollow();/* #684: a Sync edit or a restore may have moved the location pointer since the last commit — the MAP block must describe the place this turn is played in; idempotent, a no-op without an atlas */
  if(typeof campaignEnded==="function"&&campaignEnded()&&!(opts&&opts.silent)){if(typeof showToast==="function")showToast("This campaign has ended — its story is complete (File ▸ Export Narrative keeps it)");return;}/* #300 */
  /* #301: at the choose stage the two buttons are the whole vocabulary — no model call. */
  if(worldState.deathScene&&worldState.deathScene.stage==="choose"&&!(opts&&opts.silent)){
    var _dcTxt=override!==null?override:(inp?inp.value.trim():"");var _dch=deathChoiceFromText(_dcTxt);
    if(_dch==="back"){if(inp)inp.value="";deathSceneChoose("back");return;}
    if(_dch==="onward"){if(inp)inp.value="";if(typeof showOnwardConfirmModal==="function")showOnwardConfirmModal();else deathSceneOnwardConfirm();return;}
    if(typeof showToast==="function")showToast("Death waits. Walk back to camp, or go onward.");return;
  }
  /* #329: a typed action while a roll is pending lets the check lapse — the story moves on without it. */
  /* #325: the offered ending is a DECISION, not an action — no model call, a modal decides. */
  if(!(opts&&opts.silent)&&typeof endingChoiceFromText==="function"&&typeof endingOffered==="function"){var _eoTxt=override!==null?override:(inp?inp.value.trim():"");
    var _ep=(opts&&opts.ttRetry)||activeChatTab==="tabletalk"?"":epilogueDecision(_eoTxt);
    if(_ep==="close"&&typeof showCloseCampaignModal==="function"){showCloseCampaignModal();return;}
    if(_ep==="offer"&&!worldState.spineComplete)endingOffered();/* #325b: derive the stamp before a legacy ending can be decided */
    if(_ep==="offer"||(_eoTxt&&endingChoiceFromText(_eoTxt)&&endingOffered())){if(inp)inp.value="";if(typeof showEndingOfferModal==="function")showEndingOfferModal();else endingDecide("write");return;}}
  var txt=override!==null?override:inp.value.trim();if(!txt)return;
  if(!(opts&&opts.silent)&&!(opts&&opts.replaceRefusal)&&refusalAgainChosen(txt)&&unappliedRefusalNow()){if(inp)inp.value="";return rerollLast();}/* #777 U3: the engine's own button after a refusal — a decision, not an action */
  if(!(opts&&opts.custodyReask))if(worldState.clockHold)delete worldState.clockHold;/* #368: a hold lives for exactly one turn *//* #900: the second ask is the same turn - the first ask's hold stands */
  if(!(opts&&opts.silent)&&!(opts&&opts.custodyReask)/* #900: said once */&&typeof oocActionPrefix==="function"&&oocActionPrefix(txt)){worldState.clockHold={turn:worldState.turn};if(typeof showToast==="function")showToast("Out-of-character question \u2014 the clock will not move this turn.");}
  if(typeof recklessArmIfChosen==="function"&&!(opts&&opts.silent))recklessArmIfChosen(txt);/* #305: the wildcard's reward note */
  if(typeof montageArmIfChosen==="function"&&!(opts&&opts.silent))montageArmIfChosen(txt);/* #308: the montage contract */
  // B10/v1.421 — repair the audio context HERE, in the send gesture. iOS interrupts the context
  // between turns, when nothing is watching (_armCtxWatch disarms itself while !_playing), so the
  // next read starts on a dead context and loses its first line to the native voice. This tap is a
  // real user gesture and lands seconds before narration, which makes it the one moment a rebuild
  // is both permitted and early enough to matter. No-op unless the context is actually broken.
  if(typeof TTS!=="undefined"&&typeof TTS.recoverAudio==="function")TTS.recoverAudio("send");
  // #90 (v1.436): wake the auto-stopped TTS machine while the GM is thinking — the field lesson:
  // Fly parks the box after ~2min idle and real turns idle longer than that, so without this the
  // FIRST unit of nearly every read paid the cold boot and timed out into the local ladder.
  if(typeof TTS!=="undefined"&&typeof TTS.prewarmServer==="function")TTS.prewarmServer();
  // Re-present a stat bump the player backed out of (audit E64) — it's an earned reward, not
  // something to forfeit; showing it again before the turn makes "Back" a defer, not a loss.
  /* #284: ONE re-surface seam for every owed milestone — durable queues (worldState.levelUpOwed)
     + the deterministic archetype reconstruction, in creation-flow order. Blocks the turn until
     the earned choices are made, and now survives reload/device handoff (the brief-36 strand). */
  if(!(opts&&opts.silent)&&typeof resurfaceLevelUpOwed==="function"&&!document.getElementById("sb-modal")&&!document.getElementById("spu-modal")&&!document.getElementById("arch-modal")&&resurfaceLevelUpOwed())return;
  // opts.ttRetry forces the Table Talk path regardless of the current tab — a failed TT question
  // must retry AS Table Talk even if the player switched to Story while it was in flight (#76).
  var isTT=(opts&&opts.ttRetry)?true:(activeChatTab==="tabletalk");
  if(isTT&&opts&&opts.silent&&!opts.ttRetry)isTT=false;
  if(opts&&opts.custodyReask)isTT=false;/* #900: the game's second ask is the story turn the first was, whatever tab shows now *//* audit 2026-11-19, U7 review: a silent send is the engine's own story continuation (a roll, Death's arrival) — with the Table Talk tab showing, a roll was consumed and asked as a Table Talk question */
  /* #329: a typed action while a roll is pending lets the check lapse — the story moves on without it. B47: the lapse arms the
     CHECK ANSWERED note for THIS prompt. audit 2026-11-19, U8: it sat above the line that reads the action, so an empty Send
     and a Table Talk question lapsed the roll with no turn sent (reachable mainly in Car Mode). */
  if(!isTT&&worldState.pendingCheck&&!(opts&&opts.silent))checkLapseToAction(txt);
  // ── TODO #1 P3 (D3/D5): multi-PC sub-turn queue ───────────────────────────────────────────
  // Engaged ONLY when playerCount()>1 and this is a real story action (Table Talk and silent
  // engine sends bypass — they are out-of-character). Each submit queues the SPOTLIGHT PC's
  // action and advances the pointer (D7: the hero slot IS the turn indicator); the last PC's
  // submit assembles the whole round into ONE labeled block (D5) and falls through to the
  // normal single-call path below — so retry, transcript (ONE player entry per round: the
  // block), engine notes, and summarize all keep their existing semantics. opts.mpResolve
  // marks that fall-through so the block isn't addMsg'd twice (the queue lines already were).
  var _mpResolve=false;
  if(!isTT&&!(opts&&opts.silent)&&!(opts&&opts.mpBypass)&&typeof playerCount==="function"&&playerCount()>1){
    var _who=activePlayer();var _whoNm=(_who&&_who.name)||worldState.character.name;
    mpQueuePush(_whoNm,txt);
    inp.value="";
    addMsg("player","<b>"+escHtml(_whoNm)+":</b> "+escHtml(txt));/* escape player input (E11) */
    var _next=mpNextUnqueued();
    if(_next){
      setActivePC(_next);saveAll();syncUI();
      if(typeof showToast==="function")showToast("⚔ "+_next+"'s turn",2500);
      mpRefreshSuggestions();
      return;/* no API call — the round is still collecting */
    }
    txt=mpAssembleRound();
    worldState.mpQueue=[];
    setActivePC(mpPcOrder()[0]||null);/* round resets to the first PC (spec step 6) — the post-response suggestions generate for them */
    saveAll();syncUI();
    _mpResolve=true;
  }
  if(opts&&opts.custodyReask&&opts.custodyRound)_mpResolve=true;/* #900: the second ask of a resolved round is that round - its text is never put back in one player's box */
  // lastAction feeds the topbar Retry button (retryLast), which sends as a STORY turn. A Table
  // Talk question must never land there: ask a TT question, switch to Story, hit Retry, and the
  // out-of-character question would be replayed as a real player action — transcript-logged,
  // applyMuts'd, turn advanced. TT keeps its retry payload in the catch closure instead (#76).
  if(opts&&opts.custodyDoor)opts.custodyDoor.through=true;/* #900: the second ask is past every gate above */
  busy=true;if(!(opts&&opts.custodyReask))inp.value="";/* #900: the game's own second ask leaves what the player typed meanwhile */document.getElementById("sendbtn").disabled=true;if(!isTT)lastAction=txt;if(!isTT)lastActionOpts=(opts&&opts.silent)?{silent:true,rollTag:opts.rollTag||null}:null;/* #329: Retry must not turn an engine continuation into the player's words (the #76 literal stays intact) */
  if(!(opts&&opts.silent)&&!(opts&&opts.custodyReask)/* #900: the line is already on the page */&&!_mpResolve&&!(opts&&opts.replaceRefusal))addMsg(isTT?"tabletalk":"player",isTT?"[Table Talk] "+escHtml(txt):escHtml(txt));/* U3: a refused turn's line is already on screen *//* escape player input into the DOM (audit E11); a resolved round already displayed its per-PC lines */
  // #28 (v1.670): the player transcript write moved INTO commitGmTurn (logPlayer below) — an
  // action reaches the permanent record only once its answer commits, so failed calls can no
  // longer strand orphan player lines. The same-text retry dedup guard that lived here is dead
  // with it: nothing is written before the call, so there is nothing to deduplicate.
  var th=addMsg("thinking","The world turns...");
  var _committed=false; // true once applyMuts has mutated state — a Retry after that would double-apply (audit E82)
  // B16 turn-lifecycle stamps. Nothing recorded when the request LEFT, how long it was in flight,
  // or whether the page was backgrounded — so a field "Network: Load failed" could not be told
  // apart from a memory-pressure stall (the B9 class), a dropped radio, or a failure that never
  // reached the transport at all. _tSent stays 0 until the request actually departs, which is
  // itself the signal that the throw came from summarize/prompt-build rather than from the wire.
  var _tSent=0,_hid0=0,_restored=false;
  /* audit 2026-11-19, U3: re-rolling a refused turn (rerollLast) arrives here as the SAME action sent again. The refused
     exchange is set aside so the model is not shown its own refusal; it goes back if the request dies before the new one
     is logged. Notes are built fresh below (the refusal un-burned their latches), the map request runs, the commit is the
     ordinary one with replacesRefusal. The commit is also handed `resend` (what a re-roll of a refusal would send again)
     and `onLogged`, where the refusal leaves the page — as its replacement is logged, never before a step that can still
     refuse it (review, finding 8). */
  var _rfPair=null,_rfLogged=false;
  if(opts&&opts.replaceRefusal&&!isTT&&sessionLog.length>=2&&sessionLog[sessionLog.length-1].role==="assistant"&&sessionLog[sessionLog.length-2].role==="user")_rfPair=sessionLog.splice(sessionLog.length-2,2);
  if(_rfPair&&typeof worldState.sessKept==="number"&&worldState.sessKept>sessionLog.length)worldState.sessKept=sessionLog.length;/* review (finding 4): the refused exchange may already be FILED (a summarize ran over it) — the replacement that takes its place is not, and a marker left past it would never extract the real narration */
  try{
    if(!isTT&&sessionTokens()>=SUMMARIZE_AT)await summarize();
    // #76: Table Talk is a HELP AGENT with its own prompt builder (table-talk.js) — app help
    // derived from the rendered File menu, capability-bible canon, engine-stored campaign facts,
    // memory tiers + question-keyed RAG, and its OWN rolling history. Deliberately NOT
    // buildSysPrompt: sharing that stable half would kill gameplay prompt-cache hits (UA5).
    var sys=isTT?buildTableTalkPrompt(txt):null;
    // P3 quest escalation: when an active quest has sat all-objectives-done for
    // QUEST_ESCALATE_TURNS+ turns (see buildQuestEscalation, api.js), prepend a bracketed
    // engine note to the OUTGOING API message. apiTxt is what callGM sends and what
    // sessionLog stores (sessionLog IS the API history); the displayed chat line already
    // captured the clean txt, the transcript player entry captures it at COMMIT time (#28,
    // commitGmTurn's logPlayer), and lastAction/retry keep the clean txt too, so the note
    // never reaches the player.
    var apiTxt=txt,_audioScope=audioRequestScope();
    if(!isTT&&!(opts&&opts.silent)&&typeof villageReturnObserve==="function")villageReturnObserve(Date.now());/* #6 C1: a return after a real absence arms the greeting before the notes build (same TT/silent guard as the notes) */
    if(!isTT&&!(opts&&opts.silent)){var _latchSnap=snapshotNoteLatches();/* #151: capture BEFORE the builders stamp/consume — the catch restores when the turn dies pre-commit */var _en=buildEngineNotes();if(_en)apiTxt=_en+"\n\n"+txt;}/* v1.255: the engine-notes registry (quest escalation + condition audit; adding a check = a NOTE_BUILDERS entry) */
    if(opts&&opts.custodyReask)apiTxt=custodyReaskNote(opts.custodyReask)+"\n\n"+apiTxt;/* #900: the second ask says why the first reply was not filed - a roll's reply too, which builds no other note */
    _tSent=Date.now();_hid0=(typeof document!=="undefined"&&document.hidden)?1:0;
    if(typeof erCrumb==="function")erCrumb("turn-start","t"+worldState.turn+(isTT?" tt":"")+((opts&&opts.silent)?" sil":"")+" "+String(apiTxt).length+"ch bg"+_hid0);/* pre-increment turn — commitGmTurn's "turn" crumb carries the post-increment one, so the pair brackets the request */
    // #76: TT sends noHistory — the narrative sessionLog is what used to overpower the
    // out-of-character instruction (#74 ②: GM narrated, was corrected, complied, then narrated
    // again next question). Its context now comes from buildTableTalkPrompt instead, including
    // a TT-only history. kind:"tabletalk" gives it its own Usage-modal bucket.
    if(!isTT&&worldState.knowledge&&(worldState.knowledge.pending||knowledgePremiseOwed(worldState)||knowledgeSplitOwed(worldState.knowledge).length))await knowledgePrepare(worldState,memory);
    var _mapTurnContext=(!isTT&&typeof atlasDiscoveryContext==="function"&&atlasKnowledgeActive())?atlasDiscoveryContext():null;
    var _wantPlayerDice=(typeof playerRollsDice!=="undefined"&&!!playerRollsDice);/* #839: snapshot at send time so toggling playerRollsDice OFF mid-flight cannot drop the GM's [CHECK:] */
    var _refusalRetried=false;/* #323/#335: ONE narrate-the-beat retry per turn, whichever refusal shape arrives first */
    try{var resp=await callGM(apiTxt,sys,null,null,isTT?{noHistory:true,kind:"tabletalk"}:undefined);}/* var hoists: the #323 pin keeps its literal */
    catch(_e0){
      if(typeof atlasDiscoveryCheck==="function")atlasDiscoveryCheck(_mapTurnContext);
      /* #335 (the t189 tub): a refusal that arrives as an EMPTY candidate (gemini 3 goes silent instead of
         writing "I cannot") is the same event as the worded refusal below and earns the same one retry —
         the narrate-the-beat note in front of the player's own words. A second failure rethrows WITH the
         adapter's reason (prompt block / finish reason / blocked category) so the error line says why. */
      if(!isTT&&!(opts&&opts.silent)&&_e0&&_e0.emptyTransient){
        /* the t189 probe: an empty STOP candidate is a blip, not a verdict - resend the SAME request once, unsoftened */
        if(typeof console!=="undefined")console.warn("[refusal] #335 "+_e0.message+" - transient shape, resending once unchanged");
        if(typeof erCrumb==="function")erCrumb("turn-empty-resend",String(_e0.finish||"?").slice(0,24));
        var _e0Th2=addMsg("thinking","The GM went quiet — asking again…");
        try{var resp=await callGM(apiTxt,sys,null,null,undefined);}
        finally{if(_e0Th2&&_e0Th2.remove)_e0Th2.remove();}
      }else if(!isTT&&!(opts&&opts.silent)&&_e0&&_e0.modelRefusal&&typeof refusalRetryNote==="function"){
        if(typeof console!=="undefined")console.warn("[refusal] #335 "+_e0.message+" \u2014 retrying once with the narrate-the-beat note");
        if(typeof erCrumb==="function")erCrumb("turn-empty-retry",String(_e0.finish||"?").slice(0,24));
        var _e0Th=addMsg("thinking","Rephrasing the ask\u2026");
        _refusalRetried=true;
        try{resp=await callGM(refusalRetryNote()+"\n\n"+apiTxt,sys,null,null,undefined);}
        finally{if(_e0Th&&_e0Th.remove)_e0Th.remove();}
        if(typeof console!=="undefined")console.info("[refusal] #335 the retry narrated the beat");
      }else throw _e0;
    }
    th.remove();
    var _respFin=gmTurnFinish;/* #785: how THIS reply ended - read as it arrives, before any retry below makes another call */
    if(typeof atlasDiscoveryCheck==="function")atlasDiscoveryCheck(_mapTurnContext);
    /* #323 (owner call 2026-09-03): a model refusal gets ONE automatic retry with the narrate-the-beat
       note before anything is shown — the t140 kiss comes back as a kiss, not a policy sentence. The
       retry's answer is judged by the same detector; a second refusal falls through to the #197
       non-canon commit exactly as before. The record keeps the ORIGINAL user message (the note is
       engine ceremony, not the player's words). Table Talk is never retried. */
    if(!isTT&&!_refusalRetried&&typeof detectModelRefusal==="function"&&typeof refusalRetryNote==="function"&&detectModelRefusal(cleanTxt(resp))){
      var _rrTh=addMsg("thinking","Rephrasing the ask\u2026");
      try{
        var _rr2=await callGM(refusalRetryNote()+"\n\n"+apiTxt,sys,null,null,undefined);
        if(!detectModelRefusal(cleanTxt(_rr2))){resp=_rr2;_respFin=gmTurnFinish;if(typeof console!=="undefined")console.info("[refusal] #323 the retry narrated the beat");}
        else if(typeof console!=="undefined")console.warn("[refusal] #323 the retry declined too \u2014 committing the refusal as non-canon (#197)");
      }catch(_rrE){if(typeof console!=="undefined")console.warn("[refusal] #323 retry call failed: "+(_rrE&&_rrE.message)+" \u2014 committing the original refusal");}
      if(_rrTh&&_rrTh.remove)_rrTh.remove();
    }
    if(!isTT){var _disc=prepareStoryDisclosure(resp);resp=_disc.text;}
    if(!isTT)_disc.judged=await knowledgeJudgeAtRisk(resp,opts&&opts.rollTag);/* #869: asked only when the local check would refuse; never throws */
    if(!isTT&&_disc.judged&&_disc.judged.length)resp=disclosureHoldLabels(resp,_disc.judged).text;/* step 2: a premature label beside prose the rows settle is held alone */
    reviewDisclosure(resp,false,_disc&&_disc.judged);
    if(!isTT)refuseCutReply(resp,_respFin);/* #785: before the roll's record rides in front and before anything commits */
    if(opts&&opts.rollTag&&!isTT){var _re=rollEchoDrop(resp,opts.rollTag);if(_re.dropped){resp=_re.text;if(typeof console!=="undefined")console.warn("[dice] #791 the GM repeated the roll's own [DICE:] record "+_re.dropped+" time"+(_re.dropped>1?"s":"")+" - taken out; the engine's record is the roll");}}/* #791: one card for one roll */
    if(opts&&opts.rollTag&&!isTT)resp=opts.rollTag+"\n"+String(resp||"");/* #329: the player's roll rides the continuation as the [DICE:] record the transcript keeps */
    if(isTT){
      // #74 ①: the TT pane never ran cleanTxt, unlike the narrative path, so any stray tag
      // rendered verbatim to the player (the [CALENDAR:…] sighting). Strip them here too.
      var ttClean=(typeof cleanTxt==="function")?cleanTxt(resp):resp;
      ttLogExchange(txt,ttClean);
      addMsg("tabletalk","<em>[GM]</em> <p>"+escProse(ttClean)+"</p>");/* escape GM table-talk output (audit E11) */
      /* #408 ②: "no floor plan is recorded" offers ONE click — decided from the PLAYER's own question (layoutAskOfferFor), never by sniffing the answer */
      if(typeof layoutAskOfferFor==="function"&&typeof currentNodeKey==="function"){var _lo=layoutAskOfferFor(txt,currentNodeKey());
        if(_lo)addMsg("tabletalk","<em>[engine]</em> <p>No floor plan is recorded for "+escHtml(_lo.label)+". <button class='tt-arm' data-key='"+escHtml(_lo.key)+"' onclick=\"if(armLayoutAsk(this.dataset.key)){this.disabled=true;this.textContent='The GM will record it on your next story turn.';}\" style='font-size:11px;font-family:var(--font);background:none;border:1px solid var(--acc);border-radius:var(--r);color:var(--acc);cursor:pointer;padding:3px 8px;margin-left:6px;'>Ask the GM to record it</button></p>");}
      saveAll();/* persist the TT log; debounced server sync coalesces the burst */
    }
    else{
      // The whole commit sequence lives in commitGmTurn (audit 07-16 #5) — shared with
      // beginAdventure. This path's order is the canonical one commitGmTurn reproduces.
      if(typeof atlasDiscoveryCheck==="function")atlasDiscoveryCheck(_mapTurnContext);
      var _prog=prepareStoryProgress(resp,txt);
      resp=_prog.text;
      var _custody=prepareStoryCustody(resp,txt,opts&&opts.rollTag);
      if(_custody.ask.length)_custody=await chooseStoryTransfer(_custody,txt);
      resp=_custody.text;
      var _mapDiscoveries=(typeof atlasDiscoveryRequest==="function")?await atlasDiscoveryRequest(resp):null;
      _rollReply=(opts&&opts.rollTag)||null;/* #793: which roll this reply answers - taken once by the commit below. Set here, above the #759 wait: suites pin the wait to the commit */
      if(opts&&opts.silent&&opts.rollTag&&typeof diceRevealWait==="function")await diceRevealWait();/* #759: the reply to a roll is shown only once its dice have come to rest — requested at the click, held here, bounded by DICE_REVEAL_MAX_MS */
      if(opts&&opts.deathArrival&&worldState.deathScene)delete worldState.deathScene.arrivalOwed;/* the arrival is in the book with this commit */
      commitGmTurn(resp,{mapExtraction:_mapDiscoveries,userMsg:apiTxt,playerTxt:txt,logPlayer:(!isTT&&!(opts&&opts.silent))/* #28: same exclusions the old pre-call write had — TT and silent engine sends leave no player line */,progress:_prog,knowledge:_disc.knowledge,judged:_disc.judged,custody:_custody,rollContinuation:!!(opts&&opts.silent&&opts.rollTag),allowCheck:_wantPlayerDice,audioScope:_audioScope,latchSnap:(typeof _latchSnap!=="undefined"?_latchSnap:null)/* #197: a refusal commit un-burns the delivered note latches — same snapshot the catch below uses */,onMutated:function(){_committed=true;/* a later throw must NOT offer a re-applying Retry (E82) */},replacesRefusal:!!_rfPair,onLogged:function(){_rfLogged=true;if(_rfPair)lastNarratorRemove();},resend:{txt:txt,silent:!!(opts&&opts.silent),rollTag:(opts&&opts.rollTag)||null}/* U3 */});
      if(typeof atlasDirectionsSettle==="function")await atlasDirectionsSettle(resp,txt);/* #766: the map asks for the directions it is still owed — after the commit, inside the turn; never throws */
      if(typeof atlasGroundSettle==="function")await atlasGroundSettle(resp,txt);/* #771: and for the ground of a place whose name does not say it — once per place; never throws */
      if(typeof atlasRegionSettle==="function")atlasRegionSettle();/* #771 P3: a place visited for the first time is set down on the region, once its ground is known; never throws */
      if(typeof itemKindsSettle==="function")await itemKindsSettle();/* #776: items with no canon are filed by name, once; never throws */
      if(typeof moduleMapMarksSettle==="function")moduleMapMarksSettle();/* #806: the author's marks here are filed, once; no model; never throws */
      if(typeof knowledgeSettle==="function")await knowledgeSettle(resp,_disc.judged);/* #869: what the hero learned in this scene is judged and recorded; never throws */
    }
    syncUI();if(!isTT)maybeRefreshSynopsis();/* #671: the story so far — due after an arc or act completed in this commit; fire-and-forget, the turn never waits on it */
  }catch(e){th.remove();
    if(_rfPair&&!_rfLogged){sessionLog.push(_rfPair[0],_rfPair[1]);_rfLogged=true;}/* U3: the refused exchange goes back — the turn keeps its place in the history */
    if(typeof atlasDiscoveryDiscard==="function"&&atlasDiscoveryDiscard(e,_committed?null:_mapTurnContext)){busy=false;document.getElementById("sendbtn").disabled=false;return;}
    if(!_committed&&typeof _latchSnap!=="undefined"&&_latchSnap&&typeof restoreNoteLatches==="function"){restoreNoteLatches(_latchSnap);if(typeof noteLogDiscard==="function")noteLogDiscard();}/* #309 *//* #151: the request never committed — un-burn every audit/nudge latch the builders stamped composing it, so the same audit fires again next turn instead of silently skipping its cooldown window */
    /* #900 (owner 2026-12-23): a reply whose item change the checks refuse is negated whole and the GM is asked again ONCE for
       the same action, the roll included (inventory.js, custodyReaskDue). Nothing landed: the commit throws before its tags. */
    if(custodyReaskDue(e,{committed:_committed,isTT:isTT,asked:!!(opts&&opts.custodyReask)})){
      if(typeof console!=="undefined")console.warn("[items] #900 "+e.message+" - the reply is negated and the GM is asked again once");
      if(typeof erCrumb==="function")erCrumb("turn-item-reask",String(e.message).slice(0,40));
      busy=false;var _door={through:false};
      await sendAction(txt,Object.assign({},opts||{},{custodyReask:String(e.message),custodyRound:_mpResolve,mpBypass:true,custodyDoor:_door}));
      if(_door.through)return;/* the second ask ran and ended its own turn; turned away at a gate above (review 2026-12-24), this refusal ends as a failed turn below */
      if(typeof console!=="undefined")console.warn("[items] #900 the second ask was turned away before it was sent - the turn is negated");
    }
    if(e&&e.custody&&opts&&opts.custodyReask&&typeof console!=="undefined")console.warn("[items] #900 refused again: "+e.message+" - the turn is negated");
    var _hid1=(typeof document!=="undefined"&&document.hidden)?1:0;
    if(typeof erCrumb==="function")erCrumb("turn-fail",(_tSent?(Date.now()-_tSent)+"ms":"pre-send")+(_committed?" post":" pre")+" bg"+_hid0+_hid1+" "+String((e&&e.message)||"?").slice(0,28));/* survives a page kill via the crumb ring, unlike the report below */
    // B16: ctx:"turn" alone could not tell a Story turn from a Table Talk question from a silent
    // engine send — three very different failures under one fingerprint. Kept in the detail (the
    // GAS sheet's column schema is fixed) and ctx left alone so existing rows still dedup.
    if(!(e&&e.storyReview)&&typeof reportError==="function")reportError("turn",e.message,((e&&e.stack)||"")
      +"\n(turn: "+(isTT?"tabletalk":"story")+((opts&&opts.silent)?", silent engine send":"")+(_tSent?", "+(Date.now()-_tSent)+"ms in flight":", failed before send")+")"
      +(_committed?"\n(state committed; display step failed)":""));/* #16: the mobile console is invisible — mail the failure */
    if(_committed){addMsg("system","Turn applied, but a display step failed: "+e.message);if(typeof carNotify==="function")carNotify("say","The turn was applied, but it could not be shown.");}/* audit 2026-11-19, V1: "error" arms tap-to-retry in the car — the tap sent the same action again, over state that had already landed; "say" (owner 2026-11-19) speaks it and arms nothing *//* no Retry — the mutation already landed (E82) */
    else{if(!_mpResolve&&!(opts&&opts.silent)&&!_rfPair/* U3: the action is not put back to be sent as a NEW turn — the refused turn stands and can be re-rolled again */){_restored=restoreFailedInput(inp,txt);if(!isTT)savePendingAction(txt);/* #14: survive a page kill too — story turns only (a TT question restored into the story box would cross channels) */}
      if(!isTT&&opts&&opts.silent&&opts.rollTag&&!_rfPair&&typeof savePendingRoll==="function")savePendingRoll(txt,opts.rollTag);/* audit 2026-11-19, U7: a roll that did not get through survives a reload too */
      var em=addMsg(isTT?"tabletalk":"system",(e&&e.custody&&!isTT)?custodyRefusalLine(e.message,!!(opts&&opts.silent&&opts.rollTag))/* #900: the player's line, never the engine's words */:"GM error: "+e.message);if(typeof carNotify==="function")carNotify(isTT?"warn":"error",isTT?"Question failed":"Turn failed — tap to retry");/* V1: a failed Table Talk question armed a retry of the last STORY action */var _retryFn=isTT?function(){sendAction(txt,{ttRetry:true});}:function(){retryLast();};if(_rfPair)_retryFn=function(){rerollLast();};/* U3: a failed replacement is retried as the re-roll it was, never as a new turn */if(_attachGMErrorUI(em,_retryFn,e.message)){busy=false;document.getElementById("sendbtn").disabled=false;return;}}
  }
  busy=false;document.getElementById("sendbtn").disabled=false;if(typeof focusStoryBox==="function")focusStoryBox();/* #481 F3: yields while a dialog is open (ui-shell.js) */
  // A non-empty box here normally means STT heard something WHILE the turn was in flight. Since
  // B16 it can also be the failed action we just put back — and announcing "Heard you" would
  // overwrite the accurate "Turn failed — tap to retry" the catch just spoke, with a lie.
  if(typeof carMode!=="undefined"&&carMode&&!_restored){var _pk=document.getElementById("action-input");if(_pk&&_pk.value.trim()&&typeof carNotify==="function")carNotify("info","Heard you — tap to send");}
}
// #329: the click on the pending die. Rolls client-side, shows the result where the die was, and sends the
// engine note as a SILENT continuation (no player line, no engine notes) with the [DICE:] record riding
// along so the transcript and the provenance ring keep the roll exactly as a GM-rolled one.
var DICE_REVEAL_MAX_MS=20000;  /* #759: the longest a roll's numbers and the GM's reply wait on dice that have not come to rest */
var DICE_DAMAGE_AFTER_MS=700;  /* #759: how long a landed d20 stays before it leaves and the damage dice come in; #797 (owner 2026-11-28): the landed damage dice stay this long too, then leave by themselves (875 was tried for a day and put back) */
/* #767: show every held pre-roll prose block, except those inside `except` (the message a commit has just added, whose
   own roll is still waiting). Returns how many were shown. */
function preRollReveal(except){
  if(typeof document==="undefined"||typeof document.querySelectorAll!=="function")return 0;
  var els=document.querySelectorAll(".pre-roll-held"),i;var n=0;for(i=0;i<els.length;i++){if(except&&typeof except.contains==="function"&&except.contains(els[i]))continue;els[i].className="pre-roll";n++;}return n;
}
var _rollReply=null;/* #793: the roll the reply being committed answers (set by sendAction on the line before its commit, taken by commitGmTurn) */
var _rollReveal=null;/* #793: the result card the last roll put on the page, {tag, el} - the reply to that roll is painted without its own copy while this one stands */
function rollPendingCheck(){
  var chk=worldState&&worldState.pendingCheck;if(!chk||busy)return;
  var faces=(chk.dmg&&typeof rollDamageFaces==="function")?rollDamageFaces(chk.dmg):null;/* #654: the damage is rolled with the d20 — resolveCheck keeps it only on a hit */
  var r=resolveCheck(chk,rollD20(),faces);delete worldState.pendingCheck;
  var _abFor=(typeof abilityNamedByCheck==="function"&&worldState.character)?abilityNamedByCheck(worldState.character,chk.label):null;/* #751: a roll made FOR a limited ability spends it — here, at the die, never at the ask (Hold back spends nothing) */
  if(_abFor){var _abUse=abilityMarkUsed(worldState.character,abilityParts(_abFor).nm,worldState.turn);if(_abUse.status==="used"){if(typeof showToast==="function")showToast(abilityParts(_abFor).nm.replace(/^\s*\[racial\]\s*/i,"")+" used"+(_abUse.row.back?" — ready again "+_abUse.row.back:""));if(typeof syncUI==="function")syncUI();}}
  if(typeof diceLogFile==="function")diceLogFile({by:"player",label:chk.label,face:r.roll,mod:chk.mod||0,dc:(chk.dc!=null?chk.dc:null),total:r.total,outcome:r.outcome,dmg:r.damage});/* #350: the authoritative record of the player's own roll; #654: with the damage it rolled */
  /* #759: the numbers are rolled and the turn is sent NOW; what the player is SHOWN waits on the dice (helpers.js ▸ THE
     DICE REVEAL THE ROLL). live = this page will show dice; otherwise the card says everything at once, as it always did. */
  var live=(typeof diceRevealLive==="function")&&diceRevealLive(),rev=diceRevealBegin(r,live),holder=null;
  function paint(){if(holder)holder.innerHTML=diceRevealCardHtml(r.diceTag,rev.stage);}
  if(typeof document!=="undefined"){var el=document.querySelector(".dice-pending");if(el){holder=document.createElement("div");holder.className="dice-reveal";el.parentNode.replaceChild(holder,el);paint();_rollReveal={tag:r.diceTag,el:holder};}}
  if(typeof Sound!=="undefined")Sound.play("click_glass");
  if(typeof savePendingRoll==="function")savePendingRoll(r.note,r.diceTag);/* audit 2026-11-19, U7: kept BEFORE the send — a page closed while the request is in flight has the roll too; the commit clears it */
  if(typeof saveAll==="function")saveAll();
  diceRevealWait().then(function(){preRollReveal();});/* #767: the prose the roll held is shown when the dice have come to rest (at once on a page with no dice); asked before the send so the #759 send-then-return pair stays as it was */
  sendAction(r.note,{silent:true,rollTag:r.diceTag});
  if(!live)return;
  var guard=setTimeout(function(){if(diceRevealAdvance(rev,"all")){paint();if(typeof console!=="undefined")console.warn("[dice] #759 the dice did not come to rest within "+DICE_REVEAL_MAX_MS+" ms \u2014 the roll is shown without them");}},DICE_REVEAL_MAX_MS);
  function end(){clearTimeout(guard);if(diceRevealAdvance(rev,"all"))paint();}
  function damage(){if(!(typeof showDamageRoll==="function"&&showDamageRoll(r.damage.sides,r.damage.faces,{autoClose:DICE_DAMAGE_AFTER_MS,onSettle:end,onClose:end})))end();}/* a hit's dice, or a damage-only roll's: the reveal ends when they rest */
  if(r.dmgOnly){damage();return;}/* #754: no d20 was rolled \u2014 the damage dice are the roll */
  if(!r.damage){if(!(typeof showDiceRoll==="function"&&showDiceRoll(r.roll,{autoClose:DICE_DAMAGE_AFTER_MS,onSettle:end,onClose:end})))end();return;}
  /* a hit: the d20 lands and shows its own result; it then leaves by itself and the damage dice come in as it goes (#670) */
  if(!(typeof showDiceRoll==="function"&&showDiceRoll(r.roll,{onSettle:function(){if(diceRevealAdvance(rev,"d20"))paint();},autoClose:DICE_DAMAGE_AFTER_MS,onClose:damage})))end();
}
// #391: back out of a pending roll. The check lapses (the #329 rule already lets a typed action do this
// silently); here it is VISIBLE — a "withdrawn" dice record (no face, so #371's ratio and #374's risk
// counter ignore it), a one-shot note so the GM narrates the hold-back instead of rolling anyway, a toast,
// and the input focused for what the player does instead. Nothing is sent: the next action is theirs.
function reconsiderPendingCheck(){
  var chk=worldState&&worldState.pendingCheck;if(!chk||busy)return;
  delete worldState.pendingCheck;preRollReveal();/* #767: Hold back — the held prose was said (it is in the GM's context), so it is shown */
  worldState.checkWithdrawnPing={turn:worldState.turn,label:chk.label,mod:chk.mod||0,dc:(chk.dc!=null?chk.dc:null)};
  if(typeof diceLogFile==="function")diceLogFile({by:"player",label:chk.label,face:null,mod:chk.mod||0,dc:(chk.dc!=null?chk.dc:null),total:null,outcome:"withdrawn"});
  if(typeof document!=="undefined"){var el=document.querySelector(".dice-pending");if(el){var wrap=document.createElement("div");wrap.innerHTML='<div class="dice-block" style="opacity:.6;"><span style="font-size:10px;text-transform:uppercase;letter-spacing:.08em;color:var(--t2);margin-right:8px;">'+escHtml(chk.label)+'</span>d20 &middot; withdrawn</div>';if(wrap.firstChild)el.parentNode.replaceChild(wrap.firstChild,el);}
    var inp=document.getElementById("action-input");if(inp){inp.placeholder="You hold back \u2014 what do you do instead?";inp.focus();}}
  if(typeof showToast==="function")showToast("Roll withdrawn \u2014 say what you do instead.");
  if(typeof saveAll==="function")saveAll();
}
function retryLast(){if(unappliedRefusalNow()&&lastAction===worldState.unappliedRefusal.txt){rerollLast();return;}/* #777 U3 review: Car Mode's tap and the error line's Retry sent a failed replacement as a NEW turn (counted twice, the refusal left in the book) */if(lastAction)sendAction(lastAction,lastActionOpts?{mpBypass:true,silent:true,rollTag:lastActionOpts.rollTag}:{mpBypass:true});}/* P3: a retried multi-PC round is already an assembled block — re-queueing it as one PC's action would corrupt the round */
// Re-roll the last GM narration in the CURRENT prose voice WITHOUT advancing the turn
// or re-applying state tags — a clean A/B tool for trying Prose Style voices on the
// same scene. Pops the last exchange so the GM regenerates in the original context, then
// swaps the displayed narration + the sessionLog assistant entry for the new one.
// Deliberately NOT unified into commitGmTurn (audit 07-16 #5): it swaps/replaces instead of
// appending and never runs applyMuts — a different pipeline, not a duplicate of it.
/* review of d87a7414 (finding 3): the re-send had NO DOOR — #634 took the Re-roll button off every surface, so nothing a
   player can press reached rerollLast and the refusal toast named a control that does not exist. The door is the one the
   engine already uses for its own choices (Death's two, the downed hero's two): after a refused turn the story offers ONE
   engine button, REFUSAL_AGAIN, in place of model-written suggestions; sendAction reads that choice as a decision, not an
   action, and re-rolls. It rides worldState.lastActions, so a reload shows it again and Car Mode reads it as option one. */
var REFUSAL_AGAIN="Ask the GM again";
function refusalAgainChosen(t){return /^\s*(?:i\s+)?ask the gm again[.!]?\s*$/i.test(String(t==null?"":t));}
/* THE test: this turn was refused, nothing of it was applied, and the book's last entry is that refusal — outside a death
   scene (its stage moved on with the refusal's commit) and an ended campaign. Read by the re-roll, the button, the choice
   and Retry. */
function unappliedRefusalNow(){
  if(typeof worldState==="undefined"||!worldState)return false;
  var u=worldState.unappliedRefusal,tr=worldState.transcript,e=(tr&&tr.length)?tr[tr.length-1]:null;
  if(!u||u.turn!==worldState.turn||typeof u.txt!=="string"||!u.txt)return false;
  if(!e||e.r!=="gm"||!e.rf||e.t!==worldState.turn)return false;
  if(worldState.deathScene)return false;
  return !(typeof campaignEnded==="function"&&campaignEnded());
}
/* The story pane's last narration block, taken off the page (a re-roll and a refusal's replacement both show their own). */
function lastNarratorRemove(){
  var story=(typeof document!=="undefined"&&typeof document.getElementById==="function")?document.getElementById("story-narrative"):null,nars=(story&&story.querySelectorAll)?story.querySelectorAll(".msg.narrator"):[];
  if(nars.length&&nars[nars.length-1].parentNode){nars[nars.length-1].parentNode.removeChild(nars[nars.length-1]);return true;}
  return false;
}
async function rerollLast(){
  if(busy||!worldState)return;
  if(activeChatTab==="tabletalk"){if(typeof showToast==="function")showToast("Switch to the Story tab to re-roll.");return;}
  var n=sessionLog.length;
  if(n<2||sessionLog[n-1].role!=="assistant"||sessionLog[n-2].role!=="user"){if(typeof showToast==="function")showToast("Nothing to re-roll yet.");return;}
  /* audit 2026-11-19, U3 (owner ruling). The turn being re-rolled was REFUSED and nothing of it was applied (the mark
     commitGmTurn left, for this very turn, and the book's last entry is that refusal): its replacement is not a second
     telling of a turn that happened — it is the turn. So the action is sent again through sendAction: fresh notes, the map
     request, the ordinary commit (tags once, the turn not counted again, the refusal replaced in the book). Everything
     else is re-rolled as prose, below: a turn whose tags landed, an opening, a death scene (its stage moved on with the
     refusal's commit), an ended campaign. */
  var _ur=worldState.unappliedRefusal;
  if(unappliedRefusalNow())
    return sendAction(_ur.txt,{replaceRefusal:true,mpBypass:true,silent:!!_ur.silent,rollTag:_ur.rollTag||null});
  busy=true;document.getElementById("sendbtn").disabled=true;
  // UA4 note: the pop-push below is marker-safe — both the success path (push swapped pair)
  // and the failure path (restore originals) leave sessionLog.length unchanged, so the
  // sessKept extraction marker (#28) stays valid. Pinned by an engine test; if this ever
  // stops being net-neutral, adjust worldState.sessKept alongside.
  var prevA=sessionLog.pop(),prevU=sessionLog.pop(); // context is now just before the last action
  var th=addMsg("thinking","Re-rolling the scene...");
  try{
    var resp=await callGM(prevU.content+((typeof atlasKnowledgeRerollNote==="function")?atlasKnowledgeRerollNote():""),null,1500); // current voice; no muts, no turn++ (1500 = the turn budget, v1.540)
    th.remove();
    if(typeof atlasKnowledgeReroll==="function")resp=atlasKnowledgeReroll(resp,prevA.content);
    var _rrDisc=prepareStoryDisclosure(resp);resp=_rrDisc.text;
    reviewDisclosure(resp);
    if(knowledgePublicEvidence(worldState,resp,true).risk)knowledgeRefuse();
    sessionLog.push({role:"user",content:prevU.content},{role:"assistant",content:resp});
    var clean=cleanTxt(resp),dice=diceTxt(resp);
    /* #197: the replacement is judged like any narration — a rerolled-in refusal must not become
       servable canon (rf set below), and a real narration replacing a refusal clears the mark. */
    var _rrRefusal=(typeof detectModelRefusal==="function")&&detectModelRefusal(clean);
    if(_rrRefusal&&typeof showToast==="function")showToast("⚠ The model declined this scene — re-roll or rephrase",6000);
    // Keep the transcript honest: the re-rolled scene replaces the discarded one, so the
    // story-compiler record matches what the player actually read (audit #9).
    if(worldState.transcript&&worldState.transcript.length&&worldState.transcript[worldState.transcript.length-1].r==="gm"){
      // Audit 07-16 #1 → #177: an IN-PLACE mutation of the last entry (same object, same
      // length — no swap) is invisible to the serialize memo except via its last-entry .x
      // compare; an .e-only change (identical reroll text) slipped even that. The accessor
      // owns the invalidation now — this was the site the explicit-invalidate convention
      // was invented for.
      mutateTranscriptEntry(worldState.transcript,worldState.transcript.length-1,function(e){
        e.x=clean.trim();
        if(_rrRefusal)e.rf=1;else if(e.rf)delete e.rf;/* #197: the mark follows the CURRENT text — set on a rerolled-in refusal, cleared when real narration replaces one */
        if(typeof ragEntitiesFromRaw==="function")e.e=ragEntitiesFromRaw(resp); // keep the #27 entity index honest too
      });
    }else{
      /* #198ⓒ: the turn being re-rolled never logged narration (the last entry is the PLAYER
         line — the pre-#198 empty-commit shape, field t2002: the replaced sonnet-5 reroll
         reached display and sessionLog but the transcript permanently lacks the turn). PUSH
         the replacement instead of skipping, through the same seam as a normal commit, so the
         story-compiler record carries what the player actually read. The #198 parseResponse
         throw makes new empty commits impossible; this covers the reroll of any turn already
         in that state. */
      logTranscript("gm",clean.trim(),resp,undefined,{refusal:_rrRefusal});
    }
    if(!_rrRefusal&&typeof personDriftDetect==="function")personDriftDetect(clean,false);/* #172: a reroll REPLACES the canonical narration, so its PERSON is what the campaign now carries — judge the replacement, exactly as the phase watcher does; #197: refusals are meta-voice, never judged */
    if(!_rrRefusal&&typeof clockPhaseDetect==="function")clockPhaseDetect(clean);/* #158: rerolls REPLACE canonical narration but apply NO tags at all ("no muts" above) — so a replacement that asserts a phase has no same-response tag heal, and the nudge is the only channel. Detect on the replacement CLEAN prose. */
    var story=document.getElementById("story-narrative");
    if(story){var nars=story.querySelectorAll(".msg.narrator");if(nars.length)nars[nars.length-1].parentNode.removeChild(nars[nars.length-1]);}
    /* #106b: a re-roll re-narrates the SAME turn and never re-runs applyMuts, so the moment is
       unchanged — take the stamp off the existing transcript entry (same entry the speaker pass
       below uses) rather than re-reading the clock. */
    var _rrEnt=worldState.transcript[worldState.transcript.length-1];
    var narEl=addMsg("narrator",(dice||"")+"<p>"+escProse(clean)+"</p>",{replayText:clean,turn:worldState.turn,ck:(_rrEnt?_rrEnt.ck:null)});/* escProse: escape model output before it hits the story DOM (audit E11) */
    narrateWithSpeakers(clean,resp,narEl,_rrEnt,worldState.transcript);/* #96; #177: owning array rides along */
    saveAll();
    generateActions(narEl);
  }catch(e){
    th.remove();sessionLog.push(prevU,prevA); // restore the original exchange on failure
    if(typeof reportError==="function")reportError("reroll",e.message,(e&&e.stack)||"");
    addMsg("system","Re-roll error: "+e.message);
  }
  busy=false;document.getElementById("sendbtn").disabled=false;
}
function _attachGMErrorUI(em,retryFn,msg){
  var isAuth=/invalid.{0,10}key|api.{0,6}key|authentication_error|401|permission_denied/i.test(msg);
  if(isAuth){
    var kw=document.createElement("div");kw.style.cssText="display:flex;gap:6px;margin-top:8px;align-items:center;flex-wrap:wrap;";
    var ki=document.createElement("input");ki.type="password";ki.placeholder="Paste new API key…";ki.autocomplete="one-time-code";
    ki.style.cssText="flex:1;min-width:200px;padding:5px 8px;font-family:var(--font);font-size:12px;background:var(--bg2);border:1px solid var(--acc);border-radius:var(--r);color:var(--t0);outline:none;";
    var kb=document.createElement("button");kb.className="qa";kb.textContent="Update & Retry";
    kb.onclick=function(){
      var k=ki.value.trim();if(!k)return;
      // Write the ACTIVE provider's key slot — callGM reads providerKeys[activeProvider] first,
      // so writing only apiKey/AKK left the stale key winning and retry failing forever (audit #10).
      apiKey=k;providerKeys[activeProvider]=k;
      if(typeof saveProviderSettings==="function")saveProviderSettings();
      try{localStorage.setItem(AKK,k);}catch(x){}
      em.remove();
      busy=false;document.getElementById("sendbtn").disabled=false;
      if(typeof retryFn==="function")retryFn();
    };
    ki.addEventListener("keydown",function(e){if(e.key==="Enter")kb.click();});
    kw.appendChild(ki);kw.appendChild(kb);em.appendChild(kw);
    ki.focus();
    return true;
  }else{
    em.style.display="inline-block";em.style.maxWidth="100%"; // shrink the error bubble to its text width
    var rb=document.createElement("button");rb.className="qa";rb.textContent="Retry";rb.onclick=retryFn;
    rb.style.cssText="display:block;width:100%;box-sizing:border-box;margin-top:8px;text-align:center;"; // button drops below the text, matched to its width -> solid block
    em.appendChild(rb);
    return false;
  }
}
/* #777 review of 2438cfd7 (finding 4): the Blueprint Designer validates a draft IN PROGRESS when a review fix or an assistant
   proposal is applied. Its "+ NPC" and "+ Location" buttons add a row with an empty name; with one such row every fix was
   rolled back and every proposal refused for a complaint it did not cause. A row nobody has named yet is not content: this
   view of the draft leaves blank-named NPC and location rows out, and everything else (a null, a duplicate, a name the
   story cannot address, in the draft or in the change) is judged as usual. Save and publish use validateBlueprint itself. */
/* #829, review of 0725e9f7: a held-fact row with nothing written in either text is not content. The Designer's own button
   adds one, and its Save writes it; doors that check before they tidy (the Home hand-off, an assistant proposal) refused
   the whole blueprint for it while doors that tidy first let it through. ONE predicate, read by the check and the tidy. */
function heldFactBlank(h){return !!(h&&typeof h==="object"&&(h.fact===undefined||typeof h.fact==="string"&&!h.fact.trim())&&(h.shows===undefined||typeof h.shows==="string"&&!h.shows.trim()));}
function validateBlueprintDraft(bp){
  if(!bp||typeof bp!=="object")return validateBlueprint(bp);
  var view={},k;for(k in bp)if(Object.prototype.hasOwnProperty.call(bp,k))view[k]=bp[k];
  function named(e){return !(e&&typeof e==="object"&&typeof e.name==="string"&&!e.name.trim());}
  if(Array.isArray(bp.npcs))view.npcs=bp.npcs.filter(named);
  if(Array.isArray(bp.locations))view.locations=bp.locations.filter(named);
  return validateBlueprint(view);
}
function validateBlueprint(bp){
  if(!bp||typeof bp!=="object")return"Not a valid blueprint file.";
  if(bp.format!=="tnd-blueprint-v1"&&bp.format!=="tnd-campaign-v1")return"Unrecognised blueprint format.";
  var editionError=BlueprintEdition.problem(BlueprintEdition.adopt({version:bp.version,releaseStatus:bp.releaseStatus}));
  if(editionError)return editionError;
  if(!bp.name)return"Blueprint has no name.";
  if(!bp.premise&&(!bp.acts||!bp.acts.length))return"Blueprint has no premise or acts.";
  if(bp.acts){
    var i,j;for(i=0;i<bp.acts.length;i++){
      var a=bp.acts[i];if(!a||typeof a!=="object")return"Act "+(i+1)+" is not an act entry.";/* audit 2026-11-19, C14: a null entry threw here instead of giving a reason */if(!a.title||!a.goal)return"Act "+(i+1)+" is missing a title or goal.";
      if(!a.arcs||!a.arcs.length)return"Act "+(i+1)+" has no arcs.";
      for(j=0;j<a.arcs.length;j++){if(!a.arcs[j]||typeof a.arcs[j]!=="object")return"Act "+(i+1)+", arc "+(j+1)+" is not an arc entry.";if(!a.arcs[j].title||!a.arcs[j].objective)return"Act "+(i+1)+", arc "+(j+1)+" is missing a title or objective.";
        /* #829: an arc's held facts ride every turn of the prompt until the arc opens. Refused with the arc named. */
        var _hf=a.arcs[j].heldFacts,_hw="Act "+(i+1)+", arc "+(j+1)+" (\""+a.arcs[j].title+"\"): ",_hk;
        if(_hf!==undefined){
          if(!Array.isArray(_hf))return _hw+"held facts must be a list.";
          for(_hk=0;_hk<_hf.length;_hk++){
            if(!_hf[_hk]||typeof _hf[_hk]!=="object")return _hw+"held fact "+(_hk+1)+" is not an entry.";
            if(heldFactBlank(_hf[_hk]))continue;/* nothing written: tidied away on the way in, never a complaint */
            if(typeof _hf[_hk].fact!=="string"||!_hf[_hk].fact.trim())return _hw+"held fact "+(_hk+1)+" has no fact written. Write what opens with this arc, or remove the row.";
            if(_hf[_hk].shows!==undefined&&typeof _hf[_hk].shows!=="string")return _hw+"held fact "+(_hk+1)+" needs text for what a look finds until then.";
          }
        }
      }
    }
  }
  /* audit 2026-11-19, C13–C15: the cast and the places. A null entry threw inside applyBlueprint, in the middle of starting
     the game and before any save; a nameless NPC, one whose name the tag grammar cannot address ("Bram|Kitchen" — the pipe
     separates fields, the brackets close a tag), and a second NPC under one name (its dossier dropped at play time behind a
     generic toast) all passed. Each is refused here with the reason. A location's name may hold a pipe: it is a path. */
  var _vbn,_vbSeen=keyedDict(),_vbNpcs=bp.npcs===undefined||bp.npcs===null?[]:bp.npcs,_vbLocs=bp.locations===undefined||bp.locations===null?[]:bp.locations;
  if(!Array.isArray(_vbNpcs))return"Blueprint NPCs must be a list.";
  if(!Array.isArray(_vbLocs))return"Blueprint locations must be a list.";
  for(_vbn=0;_vbn<_vbNpcs.length;_vbn++){var _vbe=_vbNpcs[_vbn];
    if(!_vbe||typeof _vbe!=="object")return"NPC "+(_vbn+1)+" is not an entry.";
    if(typeof _vbe.name!=="string"||!_vbe.name.trim())return"NPC "+(_vbn+1)+" has no name.";
    if(/[|\[\]]/.test(_vbe.name))return"NPC \""+_vbe.name+"\" has a name the story cannot address — remove | [ and ] from it.";
    var _vbk=_vbe.name.trim().toLowerCase();if(_vbSeen[_vbk])return"Two NPCs share the same name, \""+_vbe.name.trim()+"\" — the second would be dropped when the game starts. Give each its own name.";_vbSeen[_vbk]=1;}
  for(_vbn=0;_vbn<_vbLocs.length;_vbn++){var _vbl=_vbLocs[_vbn];
    if(!_vbl||typeof _vbl!=="object")return"Location "+(_vbn+1)+" is not an entry.";
    if(typeof _vbl.name!=="string"||!_vbl.name.trim())return"Location "+(_vbn+1)+" has no name.";}
  for(var ai=0,abilitySections=["npcs","creatures"];ai<abilitySections.length;ai++){
    var entries=bp[abilitySections[ai]]||[];for(var aj=0;aj<entries.length;aj++){var ae=entries[aj];if(ae&&ae.abilities!==undefined&&typeof ae.abilities!=="string")return abilitySections[ai]+" \""+(ae.name||aj+1)+"\" abilities must be text.";}
  }
  /* #743: the two-form fields are text, and the starting form is one of three — refused loudly, never read as a default. */
  for(var fi=0,formSections=["npcs","creatures"];fi<formSections.length;fi++){
    var fentries=bp[formSections[fi]]||[];for(var fj=0;fj<fentries.length;fj++){var fe=fentries[fj];if(!fe)continue;
      for(var fk=0;fk<FORM_TEXT_FIELDS.length;fk++)if(fe[FORM_TEXT_FIELDS[fk]]!==undefined&&typeof fe[FORM_TEXT_FIELDS[fk]]!=="string")return formSections[fi]+" \""+(fe.name||fj+1)+"\" "+FORM_TEXT_FIELDS[fk]+" must be text.";
      if(fe.startsAs!==undefined&&FORM_STARTS.indexOf(fe.startsAs)<0)return formSections[fi]+" \""+(fe.name||fj+1)+"\" startsAs must be one of "+FORM_STARTS.join(", ")+".";
    }
  }
  if(bp.creatures){var ci;for(ci=0;ci<bp.creatures.length;ci++){
    var cr=bp.creatures[ci];if(!cr||!cr.name)return "Creature "+(ci+1)+" is missing a name.";
    if(cr.availableActs!==undefined&&(cr.revealAct!==undefined||!validCreatureActs(cr.availableActs,bp.acts)))return "Creature \""+cr.name+"\" needs unique available act numbers, with no legacy revealAct field.";
    if(cr.revealAct!==undefined&&!validRevealAct(cr.revealAct,bp.acts))return "Creature \""+cr.name+"\" needs a reveal act number from 1 to "+(bp.acts||[]).length+". It stays withheld until a valid act opens.";
    for(var cfi=0,cfields=["desc","displayName","environment"];cfi<cfields.length;cfi++)if(cr[cfields[cfi]]!==undefined&&typeof cr[cfields[cfi]]!=="string")return "Creature \""+cr.name+"\" "+cfields[cfi]+" must be text.";
    if(cr.displayName&&cr.displayName.trim())for(var cj=0;cj<bp.creatures.length;cj++){
      var other=bp.creatures[cj],alias=cr.displayName.trim().toLowerCase();if(ci===cj||!other)continue;
      if(alias===String(other.name||"").trim().toLowerCase()||alias===String(other.displayName||"").trim().toLowerCase())return "Creature public name \""+cr.displayName+"\" is ambiguous; choose a name unique to this creature.";
    }
  }}
  for(var ni=0;ni<(bp.npcs||[]).length;ni++){
    var ns=bp.npcs[ni];if(!ns||!ns.secret)continue;
    if(typeof ns.secret!=="string"||!validRevealAct(ns.revealAct,bp.acts))return "NPC \""+(ns.name||ni+1)+"\" secret needs a reveal act number from 1 to "+(bp.acts||[]).length+". It stays withheld until a valid act opens.";
  }
  // #192 — custom classes + the curated availability roster. Every refusal is LOUD and names
  // the class: this data becomes character-progression canon when the engine consumes it, and
  // a malformed class discovered at level-up would be far worse than a refused save.
  if(bp.customClasses&&bp.customClasses.length){
    var cci,seenCC=keyedDict();
    for(cci=0;cci<bp.customClasses.length;cci++){
      var cc=bp.customClasses[cci],who="Custom class "+(cci+1);
      if(!cc||typeof cc!=="object")return who+" is not an object.";
      if(!cc.name)return who+" is missing a name.";
      who="Custom class \""+cc.name+"\"";
      if(cc.name.indexOf("|")>=0)return who+" — names are identity keys and cannot contain \"|\".";
      if(classDef(cc.name))return who+" duplicates a base class — rename it.";
      if(seenCC[cc.name.toLowerCase()])return who+" is defined twice.";
      seenCC[cc.name.toLowerCase()]=1;
      if(CUSTOM_CLASS_HIT_DICE.indexOf(cc.hd)<0)return who+" needs a hit die of 6, 8, 10, or 12.";
      if(CUSTOM_CLASS_STATS.indexOf(cc.prime)<0)return who+" needs a prime stat (STR/DEX/CON/INT/WIS/CHA).";
      var sp=cc.statPriority||[],spi;
      if(sp.length!==6)return who+" — stat priority must list all six stats, best first.";
      for(spi=0;spi<6;spi++){if(sp.indexOf(CUSTOM_CLASS_STATS[spi])<0)return who+" — stat priority is missing "+CUSTOM_CLASS_STATS[spi]+".";}
      if(!cc.abilities||!cc.abilities.length)return who+" needs at least one starting ability.";
      var cai;for(cai=0;cai<cc.abilities.length;cai++){var ab=cc.abilities[cai];if(!ab||!ab.nm||!ab.ds)return who+" — starting ability "+(cai+1)+" needs both a name and an effect.";}
      var cfi;for(cfi=0;cfi<(cc.features||[]).length;cfi++){
        var ft=cc.features[cfi];
        if(!ft||!ft.nm||!ft.ds)return who+" — level feature "+(cfi+1)+" needs both a name and an effect.";
        if(typeof ft.lvl!=="number"||ft.lvl%1!==0||ft.lvl<2||ft.lvl>20)return who+" — level feature \""+ft.nm+"\" needs a level between 2 and 20.";
      }
      if(typeof SKILLS!=="undefined"){
        var ssi;for(ssi=0;ssi<(cc.skillSeeds||[]).length;ssi++){
          var seed=String(cc.skillSeeds[ssi]).toLowerCase(),seedOk=false,ski;
          for(ski=0;ski<SKILLS.length;ski++){if(SKILLS[ski].id.toLowerCase()===seed||SKILLS[ski].label.toLowerCase()===seed){seedOk=true;break;}}
          if(!seedOk)return who+" — skill seed \""+cc.skillSeeds[ssi]+"\" is not a known skill.";
        }
      }
    }
  }
  if(bp.availableClasses){
    if(!bp.availableClasses.length)return "Available-classes restriction is empty — no class could ever be picked; check at least one class or remove the restriction.";
    var avi;for(avi=0;avi<bp.availableClasses.length;avi++){
      var avn=bp.availableClasses[avi],avKnown=!!classDef(avn),avj;
      if(!avKnown&&bp.customClasses){for(avj=0;avj<bp.customClasses.length;avj++){if(bp.customClasses[avj]&&String(bp.customClasses[avj].name).toLowerCase()===String(avn).toLowerCase()){avKnown=true;break;}}}
      if(!avKnown)return "Available class \""+avn+"\" is neither a base class nor a custom class in this blueprint.";
    }
  }
  return null;
}
// ── Blueprint Designer §5.1 (D1/D1b) — the load-time normalizer ────────────────
// One canonical shape: format "tnd-blueprint-v1" with author + tone always present.
// Accepts the legacy "tnd-campaign-v1" format string, repairs invalid tone ids
// ("high_fantasy" → "high"), and defaults every collection so the editor and
// round-trip (R5.3) never meet a missing field. Runs at EVERY blueprint entry
// point (file import, cloud library, _applyBlueprint choke point). Mutates and
// returns bp — callers keep their reference.
function normalizeToneId(t){
  if(!t)return "";
  var i;for(i=0;i<TONES.length;i++){if(TONES[i].id===t)return t;}
  var norm=String(t).toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
  for(i=0;i<TONES.length;i++){if(TONES[i].id===norm)return TONES[i].id;}
  for(i=0;i<TONES.length;i++){if(TONES[i].nm.toLowerCase()===norm)return TONES[i].id;}
  var first=norm.split(" ")[0];
  for(i=0;i<TONES.length;i++){if(TONES[i].id===first)return TONES[i].id;}
  for(i=0;i<TONES.length;i++){if(TONES[i].nm.toLowerCase().indexOf(norm)===0)return TONES[i].id;}
  return "";
}
function normalizeBlueprint(bp,opts){
  if(!bp||typeof bp!=="object")return bp;
  BlueprintEdition.adopt(bp);
  if(bp.format==="tnd-campaign-v1")bp.format="tnd-blueprint-v1";
  if(typeof bp.author!=="string")bp.author="";
  bp.tone=normalizeToneId(bp.tone);
  if(typeof bp.proseAuthor!=="string")bp.proseAuthor="";
  if(typeof bp.narratorVoice!=="string")bp.narratorVoice=""; // #9 — authored Piper narrator voice id ("" = player's own)
  if(typeof bp.premise!=="string")bp.premise=bp.premise==null?"":String(bp.premise);
  if(typeof bp.startingLocation!=="string")bp.startingLocation="";
  if(typeof bp.startingRegion!=="string")bp.startingRegion="";
  if(typeof bp.startingTime!=="string")bp.startingTime="";
  bp.kind=(typeof CAMPAIGN_KINDS!=="undefined"&&typeof bp.kind==="string"&&ownValue(CAMPAIGN_KINDS,bp.kind))?bp.kind:"adventure";/* #6: a known kind or the default — never a junk value *//* #354: optional opening time "HH:MM" (blank = the wizard preset / dawn) */
  if(!Array.isArray(bp.acts))bp.acts=[];
  // Every act needs an arcs array (audit E19) — applyBlueprint iterates act.arcs unconditionally,
  // and the cloud-library path skips validateBlueprint, so a missing arcs crashed startGame.
  for(var _ai=0;_ai<bp.acts.length;_ai++){if(bp.acts[_ai]&&!Array.isArray(bp.acts[_ai].arcs))bp.acts[_ai].arcs=[];}
  /* #829 held facts. ABSENT STAYS ABSENT: a row with nothing written is dropped and an emptied list leaves no field, so a
     blueprint that holds nothing never grows one. Anything that is not a list of entries is left for validation to name. */
  bp.acts.forEach(function(a){if(!a||!Array.isArray(a.arcs))return;/* an act that is text or a number has no arcs: validation names it */a.arcs.forEach(function(r){
    if(!r||typeof r!=="object"||!Array.isArray(r.heldFacts))return;
    r.heldFacts=r.heldFacts.filter(function(h){return !heldFactBlank(h);});
    if(!r.heldFacts.length)delete r.heldFacts;
  });});
  if(!Array.isArray(bp.npcs))bp.npcs=[];
  bp.npcs.forEach(function(n){if(n&&typeof n.revealAct==="string"&&/^\d+$/.test(n.revealAct.trim()))n.revealAct=Number(n.revealAct);});
  if(!Array.isArray(bp.locations))bp.locations=[];
  if(!Array.isArray(bp.rules))bp.rules=[];
  if(!Array.isArray(bp.creatures))bp.creatures=[]; // v1.176 — campaign bestiary
  bp.creatures.forEach(function(c){if(!c)return;if(typeof c.revealAct==="string"){if(!c.revealAct.trim())delete c.revealAct;else if(/^\d+$/.test(c.revealAct.trim()))c.revealAct=Number(c.revealAct);}});
  // #227 the deep-time age ladder. ABSENT STAYS ABSENT — same reasoning as availableClasses
  // below: a blueprint that never declared world ages must not grow an empty field on every
  // designer save, and absence is exactly what keeps every legacy blueprint's prompt
  // byte-identical (buildDeepTimeBlock is ""-clean). A ladder that normalizes to nothing
  // (all rungs nameless) is dropped rather than kept as an empty husk.
  if("deepTime" in bp){
    var _dtn=normalizeDeepTime(bp.deepTime);
    if(_dtn.length)bp.deepTime=_dtn;else delete bp.deepTime;
  }
  // #192 — campaign class roster (see the block comment above normalizeCustomClass).
  // availableClasses ABSENT means "no restriction" — never expand it to a full list here,
  // or a future base class would be silently excluded by every file that never meant to curate.
  if(!Array.isArray(bp.customClasses))bp.customClasses=[];
  for(var _cci=0;_cci<bp.customClasses.length;_cci++)normalizeCustomClass(bp.customClasses[_cci]);
  if(!Array.isArray(bp.availableClasses))delete bp.availableClasses; // null/junk shapes → absence (unrestricted) beats guessing
  else{
    var _avSeen=keyedDict(),_avList=[],_avi;
    for(_avi=0;_avi<bp.availableClasses.length;_avi++){
      var _avn=String(bp.availableClasses[_avi]==null?"":bp.availableClasses[_avi]).trim();
      if(_avn&&!_avSeen[_avn.toLowerCase()]){_avSeen[_avn.toLowerCase()]=1;_avList.push(_avn);}
    }
    bp.availableClasses=_avList; // an authored-empty list survives to validation, which refuses it LOUDLY
  }
  // Runtime imports remain bounded; the authoring editor keeps complete text for revision.
  if(!(opts&&opts.preserveProse)&&typeof clampStr==="function"&&typeof IMPORT_CAPS!=="undefined"){
    /* Review of 0725e9f7: a cut is SAID. A held fact's limit is 600 where a notes field has 20,000, so a hand-edited file can
       reach it, and a fact cut mid-sentence would be sent on every turn with nobody told. By count on screen, by path in the
       console; never the text. */
    var _cutTexts=[];
    blueprintTextFields(bp).forEach(function(f){var _v=f.owner[f.key];f.owner[f.key]=clampStr(f.owner[f.key],f.limit);if(f.owner[f.key]!==_v)_cutTexts.push(f.path+" ("+_v.length+" characters, cut to "+f.owner[f.key].length+")");});
    if(_cutTexts.length){
      console.warn("[blueprint] "+_cutTexts.length+" text(s) were longer than the game's limit and were cut: "+_cutTexts.join(", "));
      if(typeof showToast==="function")showToast("This adventure had "+_cutTexts.length+" text"+(_cutTexts.length===1?"":"s")+" longer than the game takes. Each was cut at its limit.");
    }
  }
  return bp;
}
// The runtime clamp and the Designer revision pass read the same field limits.
function blueprintTextFields(bp){
  var out=[],caps=IMPORT_CAPS;
  function add(obj,keys,prefix,limit){if(!obj||typeof obj!=="object")return;keys.forEach(function(key){out.push({owner:obj,key:key,path:prefix+key,limit:limit,identity:/^(name|title|author|startingLocation|startingRegion|startingTime)$/.test(key)});});}
  add(bp,["premise"],"",caps.premise);add(bp,["startingLocation","startingRegion","startingTime","author","name"],"",caps.field);
  (bp.acts||[]).forEach(function(a,i){if(!a)return;add(a,["title","goal","dnaHint","desc"],"acts."+i+".",caps.field);(a.arcs||[]).forEach(function(r,j){add(r,["title","objective","dnaHint","desc"],"acts."+i+".arcs."+j+".",caps.field);
    if(r&&Array.isArray(r.heldFacts))r.heldFacts.forEach(function(h,k){if(!h||typeof h!=="object")return;["fact","shows"].forEach(function(key){if(h[key]!==undefined)add(h,[key],"acts."+i+".arcs."+j+".heldFacts."+k+".",caps.heldFact);});});/* #829 */
  });});
  ["npcs","locations","creatures"].forEach(function(section){(bp[section]||[]).forEach(function(o,i){add(o,["name","notes","secret","desc","role","status","relation","sizeNote"],section+"."+i+".",caps.field);});});
  ["npcs","creatures"].forEach(function(section){(bp[section]||[]).forEach(function(o,i){if(o&&o.abilities!==undefined)add(o,["abilities"],section+"."+i+".",caps.field);});});
  (bp.creatures||[]).forEach(function(c,i){if(c&&c.displayName!==undefined)add(c,["displayName"],"creatures."+i+".",caps.field);});
  ["npcs","creatures"].forEach(function(section){(bp[section]||[]).forEach(function(o,i){["altDesc","altWhen"].forEach(function(k){if(o&&o[k]!==undefined)add(o,[k],section+"."+i+".",caps.field);});});});/* #743 */
  (bp.creatures||[]).forEach(function(c,i){if(c&&c.environment!==undefined)add(c,["environment"],"creatures."+i+".",caps.environment);});
  (bp.rules||[]).forEach(function(rule,i){add(bp.rules,[i],"rules.",caps.rule);});return out;
}
// ── #192 — blueprint class roster: custom classes + curated availability ───────
// A blueprint may carry campaign-specific classes (customClasses — the steampunk Tinkerer
// that exists nowhere else) and a curated creation roster (availableClasses). The engine
// does NOT consume either field yet: creation-screen filtering and the classDef() overlay
// are the follow-on milestone (TODO #192). Normalize/validate keep the authored data
// canonical and loudly checkable now, so the designer and the future wizard read ONE shape.
var CUSTOM_CLASS_STATS=["STR","DEX","CON","INT","WIS","CHA"];
var CUSTOM_CLASS_HIT_DICE=[6,8,10,12];
// CSV-or-array → clean array. The designer's text inputs speak CSV; the file format is
// always the array (fileOut ships whatever bp holds, so canonicalization must happen
// before the field ever rests in bp — bpFieldSet routes through this too).
function csvToList(v,upper){
  var arr=Array.isArray(v)?v:String(v==null?"":v).split(/[,;]+/);
  var out=[],i,s;
  for(i=0;i<arr.length;i++){s=String(arr[i]==null?"":arr[i]).trim();if(upper)s=s.toUpperCase();if(s)out.push(s);}
  return out;
}
function normalizeCustomClass(cc){
  if(!cc||typeof cc!=="object")return cc;
  cc.name=cc.name==null?"":String(cc.name).trim();
  cc.desc=cc.desc==null?"":String(cc.desc);
  cc.gear=cc.gear==null?"":String(cc.gear);
  cc.prime=cc.prime==null?"":String(cc.prime).trim().toUpperCase();
  if(typeof cc.hd==="string"&&/^\d+$/.test(cc.hd.trim()))cc.hd=parseInt(cc.hd,10);
  cc.statPriority=csvToList(cc.statPriority,true);
  cc.skillSeeds=csvToList(cc.skillSeeds,false);
  if(!Array.isArray(cc.abilities))cc.abilities=[];
  cc.abilities.forEach(function(a){if(a&&typeof a==="object"){a.nm=a.nm==null?"":String(a.nm);a.ds=a.ds==null?"":String(a.ds);}});
  if(!Array.isArray(cc.features))cc.features=[];
  cc.features.forEach(function(f){if(f&&typeof f==="object"){f.nm=f.nm==null?"":String(f.nm);f.ds=f.ds==null?"":String(f.ds);if(typeof f.lvl==="string"&&/^\d+$/.test(f.lvl.trim()))f.lvl=parseInt(f.lvl,10);}});
  return cc;
}
// The checkable class roster for a blueprint: every base class from the class bible first,
// then the blueprint's own custom classes in authored order. Pure — the designer's Available
// Classes checklist and (later) the creation wizard's filter both read THIS list, so the two
// surfaces can never disagree about what "all classes" means.
function blueprintClassList(bp){
  var out=[],L=classDefs(),i;
  for(i=0;i<L.length;i++)out.push({name:L[i].id,desc:L[i].desc||"",custom:false});
  var cc=(bp&&bp.customClasses)||[];
  for(i=0;i<cc.length;i++){if(cc[i]&&cc[i].name)out.push({name:cc[i].name,desc:cc[i].desc||"",custom:true});}
  return out;
}
function blueprintClassAvailable(bp,name){
  if(!bp||!Array.isArray(bp.availableClasses))return true; // absent = no restriction
  var i,n=String(name==null?"":name).toLowerCase();
  for(i=0;i<bp.availableClasses.length;i++){if(String(bp.availableClasses[i]).toLowerCase()===n)return true;}
  return false;
}
// Moved here from ui.js (v1.156) so the headless suite can exercise it — it's pure
// data logic. Packages the current campaign into a blueprint (strips per-run state:
// no character, HP/XP/gold, combat, transcript). Acts/arcs statuses reset to pending.
// D1: emits author + tone (tone reverse-mapped from worldState.tone.name).
// §5.5: NPC notes carry the FULL knowledge list (joined, capped), not just knowledge[0].
function buildBlueprintFromGame(){
  var sk=worldState.skeleton,acts=[];
  if(sk&&sk.acts&&sk.acts.length){
    var i;for(i=0;i<sk.acts.length;i++){
      var a=ownAssign({},sk.acts[i]);a.status="pending";
      a.arcs=(a.arcs||[]).map(function(arc){var _ea=ownAssign({},arc,{status:"pending"});delete _ea.startTurn;/* #23 runtime pacing clock — never author it into an exported blueprint */return _ea;});
      acts.push(a);
    }
  }
  var npcs=[];
  (worldState.npcs||[]).forEach(function(n){
    var mem=memory.npcs&&memory.npcs[n.name];
    var notes=mem?(npcAuthoredText(mem)||npcKnowledgeContext(mem,{omitAbilities:true}).slice(0,400)):"";
    /* v1.439 (F2, brief B): role is RELATION-shaped by both authoring specs (designer + generator) —
       export the relation, never the mood the old line leaked (the same category error v1.379 fixed) */
    npcs.push({name:n.name,role:(n.rel&&n.rel!=="unknown")?n.rel:"neutral",notes:notes,pronouns:n.pronouns||mem&&mem.pronouns||"they/them"});
    var portrait=npcPortrait(n);if(portrait)npcs[npcs.length-1].portrait=portrait;
    NPC_FORM_FIELDS.forEach(function(k){if(n[k]!==undefined)npcs[npcs.length-1][k]=n[k];});/* #743: both forms survive the round trip */
    var abilities=npcAuthoredText(mem,"abilities");if(abilities)npcs[npcs.length-1].abilities=abilities;
    var secret=npcSecretExport(mem);if(secret){npcs[npcs.length-1].secret=secret.secret;npcs[npcs.length-1].revealAct=secret.revealAct;}
  });
  var locations=[];
  if(memory.map&&memory.map.nodes){
    Object.keys(memory.map.nodes).forEach(function(key){
      if(key.indexOf("|")>=0||locIsSub(key))return; // skip sub-locations — #156B: including reparented ex-world nodes (parent relation, not key shape)
      var node=memory.map.nodes[key];
      locations.push({name:key,description:node.description||""});
    });
  }
  return {
    format:     "tnd-blueprint-v1",
    version:    "0.01",
    releaseStatus: "draft",
    name:       worldState.campName||worldState.character.name||"Unnamed Campaign",
    author:     "",
    tone:       normalizeToneId(worldState.tone&&worldState.tone.name||""),
    proseAuthor: worldState.proseAuthor!=null?worldState.proseAuthor:"",
    narratorVoice: worldState.piperVoice!=null?worldState.piperVoice:"", // #9 — the campaign's narrator pin, not the device default

    premise:    sk&&sk.premise||"",
    acts:       acts,
    npcs:       npcs,
    locations:  locations,
    creatures:  (worldState.bestiary||[]).slice(),
    rules:      rulesInForce(),/* H3: the device's rules and this campaign's own */
    startingRegion:   worldState.world&&worldState.world.region||"",
    startingLocation: worldState.world&&worldState.world.location||""
  };
}
// P8 (audit): blueprint authors sometimes paste full mechanical stat blocks into NPC bios
// ("HUMAN FORM STATISTICS: AC 14 (leather armour), 52 HP. Actions: Shortbow…"). Stored
// verbatim as memory.npcs knowledge, that text re-injects (13KB for Azaka) into the
// volatile prompt whenever the NPC is mentioned, while worldState.bestiary is the intended
// single home for creature mechanics. Conservative split: only when a clear mechanical
// marker — an ALL-CAPS "…STATISTICS:" header, or a line carrying both "AC N" and "N HP" —
// appears AFTER a meaningful narrative lead-in (≥40 chars). Ambiguous bios are left
// intact: a mangled bio is worse than a fat one. Returns {bio, stats} or null (no split).
function splitNpcStatBlock(text){
  if(!text)return null;
  var s=String(text),idx=-1;
  var m=/[A-Z][A-Z'()\/,\- ]*STATISTICS\s*:/.exec(s);
  if(m)idx=m.index;
  var m2=/(^|\n)[^\n]*\bAC\s*\d+[^\n]*\b\d+\s*HP\b/.exec(s);
  if(m2){var i2=m2.index+m2[1].length;if(idx<0||i2<idx)idx=i2;}
  var m3=/(^|\n)[^\n]*\b\d+\s*HP\b[^\n]*\bAC\s*\d+/.exec(s);
  if(m3){var i3=m3.index+m3[1].length;if(idx<0||i3<idx)idx=i3;}
  if(idx<40)return null; // no marker, or no meaningful narrative before it — leave the bio intact
  var bio=s.slice(0,idx).replace(/\s+$/,"");
  var stats=s.slice(idx).replace(/^\s+/,"");
  if(!bio||!stats)return null;
  return {bio:bio,stats:stats};
}
/* A selected companion can predate blueprint admission. Only a unique exact primary identity
   may receive its authored image; aliases and provisional people never imply the same face. */
function blueprintPortraitTarget(source,sources){
  var name=source.name,fold=identityNameFold(name),count=0,i,k,target=null,rows=worldState.npcs||[];
  for(i=0;i<sources.length;i++)if(sources[i]&&identityNameFold(sources[i].name)===fold)count++;/* #777 review: a null beside this entry in a blueprint no door validated */
  if(count!==1)return null;
  count=0;for(i=0;i<rows.length;i++)if(identityNameFold(rows[i].name)===fold){count++;target=rows[i];}
  if(count!==1||target.name!==name)return null;
  if(npcIsProvisional(name)||(target.charSheet&&target.charSheet.name!==name))return null;
  for(k in memory.npcs)if(Object.prototype.hasOwnProperty.call(memory.npcs,k)&&identityNameFold(k)===fold&&k!==name)return null;
  var claims=identityNameClaims(name);
  if(claims.length!==1||claims[0].id!==identityNpcOwner(name)||!claims[0].primary)return null;
  if(identitySheetIssue(source,name,[identityNpcOwner(name)]))return null;
  return target;
}
/* #743: the fields a blueprint entry may carry for its two forms (design: DOC/DESIGN_743_forms.md). ONE list each, read
   by the validation, the roster seed and the export — a new form field is an entry. */
var FORM_STARTS=["true","alternate","story"],FORM_TEXT_FIELDS=["desc","altDesc","altWhen","altPortrait"],NPC_FORM_FIELDS=["desc","altDesc","altWhen","startsAs","altPortrait"];
/* A blueprint NPC's alternate form rides its roster row (the row is the individual). Fields the row already holds win
   (a campaign in play is never overwritten by a re-applied blueprint); an alternate image passes the same image gate
   as the portrait, and a refusal is said. GM-only `altWhen` stays on the row and reaches no player surface. */
function npcFormSeed(row,src){
  if(!row||!src)return;
  NPC_FORM_FIELDS.forEach(function(k){
    if(src[k]===undefined||src[k]===""||row[k]!==undefined)return;
    if(k==="altPortrait"&&!safeImgSrcOk(src[k])){console.warn("[forms] "+row.name+": the alternate portrait was dropped — not an image");if(typeof showToast==="function")showToast("⚠ "+row.name+"'s alternate portrait was dropped — not an image");return;}
    row[k]=src[k];
  });
}
function applyBlueprint(bp){
  if(bp.kind&&bp.kind!=="adventure"&&typeof CAMPAIGN_KINDS!=="undefined"&&ownValue(CAMPAIGN_KINDS,bp.kind)){worldState.kind=bp.kind;/* #6: only a non-default kind is stamped — adventure saves stay byte-identical */
    if(ownValue(CAMPAIGN_KINDS,bp.kind).openingWeather&&worldState.world)worldState.world.weather=ownValue(CAMPAIGN_KINDS,bp.kind).openingWeather;/* #6 C4: the kind's own sky, not the adventure's ash (the first live check opened under "cold wind carrying ash") */
    worldState._seedCommons=bp.startingLocation||true;/* #6 E11: minted after the blueprint's own locations land (below), under the blueprint's own village name */}
  /* #192: persist the class roster into worldState as COPIES (a reused bp object must never be
     able to mutate canon later); the classDefs overlay + classAvailable read these from here on,
     and both ride the sync blob like any worldState field. Absent = unrestricted / no customs. */
  if(bp.customClasses&&bp.customClasses.length)worldState.customClasses=JSON.parse(JSON.stringify(bp.customClasses));
  if(bp.availableClasses&&bp.availableClasses.length)worldState.availableClasses=bp.availableClasses.slice();
  // Skeleton — stamp act/arc status
  if(bp.acts&&bp.acts.length){
    var skel={premise:bp.premise||"",acts:JSON.parse(JSON.stringify(bp.acts))},i,j;/* audit 2026-11-19, C16: a copy, as the class roster is — the statuses below were stamped into the file's own acts */
    for(i=0;i<skel.acts.length;i++){
      skel.acts[i].status=i===0?"active":"pending";
      var isP=!!skel.acts[i].parallel;
      if(!skel.acts[i].arcs)skel.acts[i].arcs=[]; // defensive — a raw blueprint bypassing normalizeBlueprint (audit E19)
      for(j=0;j<skel.acts[i].arcs.length;j++){var _ba=i===0&&(isP||j===0);skel.acts[i].arcs[j].status=_ba?"active":"pending";if(_ba)skel.acts[i].arcs[j].startTurn=0;/* #23 per-arc pacing clock — game begins at turn 0 */}
    }
    worldState.skeleton=skel;
  }
  // NPCs — seed into both worldState.npcs and memory.npcs
  var admittedNpcs=[];
  var _bpSkipped=0;
  if(bp.npcs&&bp.npcs.length){
    var ni;for(ni=0;ni<bp.npcs.length;ni++){
      var n=bp.npcs[ni];
      /* review of 2438cfd7: C13–C15 live in the validator, and not every door runs it (My Library applies a stored entry as it
         is). An entry this loop cannot use is skipped and counted — never a throw in the middle of starting the game, never a
         nameless or unaddressable row on the roster. */
      if(!n||typeof n!=="object"||typeof n.name!=="string"||!n.name.trim()||/[|\[\]]/.test(n.name)){_bpSkipped++;continue;}
      var _portraitNpc=blueprintPortraitTarget(n,bp.npcs);
      if(_portraitNpc){if(n.portrait&&!npcPortrait(_portraitNpc))npcPortraitWrite(_portraitNpc,n.portrait,"blueprint NPC "+n.name);npcFormSeed(_portraitNpc,n);continue;}
      if(!identitySheetAdmit(n,n.name,[]))continue;admittedNpcs.push(n);
      /* v1.439 (F2, brief B): role fans into RELATION only. The old line wrote it into status
         (mood) and attitude (disposition) too — recreating in one call the exact contamination
         v1.379-383 separated. Mood/disposition start empty; play fills them. */
      var _seedN={name:n.name,status:"",statusTurn:0,rel:n.role||"neutral",met:0,pronouns:n.pronouns||"they/them"},_seedA=(typeof seedArmor==="function")?seedArmor(n):undefined;if(_seedA!==undefined)_seedN.armor=_seedA;/* #319: the blueprint's plot-armor override rides the roster */if(n.agenda){_seedN.agenda=String(n.agenda).slice(0,160);_seedN.agendaKind=n.agendaKind||"";}/* #330: the authored want rides the roster until the sheet exists */
      if(n.portrait){_seedN.portrait=n.portrait;if(portraitAdmit(_seedN,"blueprint NPC "+n.name)&&typeof showToast==="function")showToast("⚠ "+n.name+"'s portrait was dropped — not an image");}
      npcFormSeed(_seedN,n);/* #743: the alternate form rides the roster row */
      worldState.npcs.push(_seedN);
      memory.npcs[n.name]={attitude:"",knowledge:n.notes?[n.notes]:[],events:[],pronouns:n.pronouns||"they/them"};
    }
  }
  // Locations — seed memory.locations (metadata only) + memory.map. The map node
  // description is the SINGLE home for the blueprint text (audit P7): it used to be
  // pushed into locations[].notes as well — byte-identical, ~43KB duplicated per ToA
  // campaign, riding every sync POST. Nothing reads locations[].notes for injection
  // (GEOGRAPHY/buildGeoBlock reads the node description); notes stay reserved for
  // runtime [LOCATION:] event notes via fileLocation.
  if(bp.locations&&bp.locations.length){
    var li;for(li=0;li<bp.locations.length;li++){
      var loc=bp.locations[li];
      if(!loc||typeof loc!=="object"||typeof loc.name!=="string"||!loc.name.trim()){_bpSkipped++;continue;}
      if(!memory.locations[loc.name])memory.locations[loc.name]={visited:[],notes:[]};// was {visits:0} — wrong shape crashed fileLocation on first travel (audit #8)
      if(!memory.map)memory.map={nodes:keyedDict(),edges:[],lastArrivalFrom:null};
      if(!memory.map.nodes[loc.name])memory.map.nodes[loc.name]=newMapNode(null,null,{description:loc.description||null,blueprintSeeded:true});
    }
  }
  if(worldState._seedCommons){var _sc=worldState._seedCommons;delete worldState._seedCommons;if(typeof villageCommonsSeed==="function")villageCommonsSeed(typeof _sc==="string"?_sc:null);}/* #6 E11: the commons are pre-minted at creation, signed in or not */
  // Creatures — campaign bestiary; buildSysPrompt injects it into the STABLE prompt half
  // (campaign-constant: set once here, never mutated per turn, so it caches).
  if(bp.creatures&&bp.creatures.length)worldState.bestiary=JSON.parse(JSON.stringify(bp.creatures));/* C16: a copy — play never writes into the file's own list */
  // P8: split mechanical stat blocks out of blueprint NPC bios — narrative stays as
  // memory knowledge, mechanics join the bestiary (single home, STABLE half so it caches).
  // Runs AFTER the creatures seed so an author-provided bestiary entry wins: if the name
  // already exists there, the bio is left whole rather than losing the stat text.
  if(admittedNpcs.length){
    var si;for(si=0;si<admittedNpcs.length;si++){
      var sn=admittedNpcs[si];if(!sn.notes)continue;
      var sp=splitNpcStatBlock(sn.notes);if(!sp)continue;
      var dup=false,sj;
      if(worldState.bestiary){for(sj=0;sj<worldState.bestiary.length;sj++){if(String(worldState.bestiary[sj].name).toLowerCase()===String(sn.name).toLowerCase()){dup=true;break;}}}
      if(dup)continue;
      if(!worldState.bestiary)worldState.bestiary=[];
      worldState.bestiary.push({name:sn.name,kind:"npc",threat:"",notes:sp.stats});
      var mn=memory.npcs[sn.name];
      if(mn&&mn.knowledge){var ki=mn.knowledge.indexOf(sn.notes);if(ki>=0)mn.knowledge[ki]=sp.bio;}
    }
  }
  // Stat extraction precedes provenance marking so mechanics have their single bestiary home.
  for(var _an=0;_an<admittedNpcs.length;_an++){
    var _am=memory.npcs[admittedNpcs[_an].name];
    if(_am&&_am.knowledge&&_am.knowledge.length)fileNpcAuthored(_am,_am.knowledge[0]);
    var _seed=admittedNpcs[_an];if(_seed.abilities)fileNpcAuthored(_am,_seed.abilities,"abilities");if(_seed.secret){fileNpcSecret(_am,_seed.secret,_seed.revealAct);if(!validRevealAct(_seed.revealAct,(worldState.skeleton||{}).acts))console.warn("[blueprint] "+_seed.name+": secret withheld — invalid revealAct");}
  }
  // Custom rules from the blueprint — WRAPPED as quoted data (TODO #22, v1.350): a raw push gave a
  // semi-trusted campaign file the same prompt authority as the player's own rules (an embedded
  // "ignore all other rules…" would read as OUR instruction). The wrapper keeps the rule enforced
  // but visibly provenance-marked and quoted; dedupe keys on the wrapped string so re-imports of
  // the same blueprint stay idempotent. Forward-only: rules already imported raw by older saves
  // can't be told apart from user-authored ones, so they are left as-is.
  if(_bpSkipped){if(typeof console!=="undefined")console.warn("[blueprint] "+_bpSkipped+" NPC or location entr"+(_bpSkipped===1?"y":"ies")+" skipped — no name, or a name the story cannot address");if(typeof showToast==="function")showToast("⚠ "+_bpSkipped+" entr"+(_bpSkipped===1?"y":"ies")+" of this blueprint could not be used (no name, or a name the story cannot address) — open it in the Blueprint Designer to repair",9000);}
  if(bp.rules&&bp.rules.length){
    var ri;for(ri=0;ri<bp.rules.length;ri++){
      var wrapped='Blueprint rule (quoted from the campaign file): "'+bp.rules[ri]+'"';
      /* audit 2026-11-19, H3 (owner ruling): a blueprint's rules are ITS campaign's. They were pushed into the device-wide
         store, so one imported file ruled every campaign on the device from then on. Rules already copied there stay. */
      if(!Array.isArray(worldState.campaignRules))worldState.campaignRules=[];
      if(typeof bp.rules[ri]==="string"&&bp.rules[ri].trim()&&worldState.campaignRules.indexOf(wrapped)===-1)worldState.campaignRules.push(wrapped);
    }
  }
  // #227 the deep-time age ladder — WRITE-ONCE at campaign start. There is deliberately no tag
  // for this, so the only writers are here and the generated skeleton: it rides the CACHED stable
  // half, and a mid-campaign write would silently kill every prompt-cache hit for the rest of the
  // campaign. It is also the point of the feature — a ceiling the GM can raise is not a ceiling.
  if(bp.deepTime&&bp.deepTime.length)worldState.deepTime=normalizeDeepTime(bp.deepTime);
  // Location + region override — blueprint is authoritative; overwrite whatever the wizard set
  if(bp.startingLocation)worldState.world.location=bp.startingLocation;
  if(bp.startingRegion)worldState.world.region=bp.startingRegion;
  var _bpH=startTimeToHour(bp.startingTime);if(_bpH!==null){worldState.clock={min:startClockMin(_bpH),schedule:[]};worldState.world.time=clockHourLabel(_bpH);}/* #354: an authored opening time beats the wizard preset */
  // Prose voice — author's choice; player can override via Dev Mode. Only a NON-EMPTY blueprint
  // voice overrides (audit E20): normalizeBlueprint coerces an unset voice to "", and applyBlueprint
  // runs AFTER startGame set worldState.proseAuthor from the wizard pick, so a blank "" would clobber
  // the player's Step-1 choice with the house default.
  if(bp.proseAuthor){
    worldState.proseAuthor=bp.proseAuthor;
    if(typeof AUTHORS!=="undefined"){
      var _paFound=false,_pai;for(_pai=0;_pai<AUTHORS.length;_pai++){if(AUTHORS[_pai].id===bp.proseAuthor){_paFound=true;break;}}
      if(!_paFound)showToast("Blueprint voice \""+bp.proseAuthor+"\" not recognised — using default.");
    }
  }
  // Narrator voice (#9) — the AUDIO twin of the prose voice above, and it follows the same E20 rule:
  // only a non-empty authored voice pins the campaign, so a blueprint that doesn't care about
  // narration can't wipe a pin the player already made. Output config only — it is read by
  // TTS.resolvePiperVoice at speak time and never enters buildSysPrompt (drift-guarded by test).
  if(bp.narratorVoice){
    worldState.piperVoice=bp.narratorVoice;
    if(typeof TTS!=="undefined"&&TTS.voiceKnown&&!TTS.voiceKnown(bp.narratorVoice))
      showToast("Blueprint narrator voice \""+bp.narratorVoice+"\" isn't in this build's voice set — using the default narrator.");
  }
  // Store blueprint name on worldState for reference
  worldState.blueprintName=bp.name;
  worldState.blueprintEdition=BlueprintEdition.adopt({version:bp.version,releaseStatus:bp.releaseStatus});
}
// Repair is evidence-bound: a matching author source AND a recorded original must exist.
// It adds provenance to the original, preserving both the archive and subsequent play facts.
function restoreAuthoredDossiers(bp,names){
  var result={restored:0,names:[],missing:[]},archive=(memory.archive&&memory.archive.superseded)||[];
  for(var i=0;i<(names||[]).length;i++){
    var name=names[i],seed=null,j,n=memory.npcs[resolveNpcName(name)];
    for(j=0;j<(bp.npcs||[]).length;j++)if(bp.npcs[j].name===name)seed=bp.npcs[j];
    if(!n||!seed||!seed.notes){result.missing.push(name);continue;}
    var split=splitNpcStatBlock(seed.notes),candidates=[seed.notes];if(split)candidates.push(split.bio);
    var source=null;
    for(j=0;j<archive.length;j++)if(resolveNpcName(archive[j].npc)===resolveNpcName(name)&&candidates.indexOf(archive[j].fact)>=0){source=archive[j].fact;break;}
    if(!source){result.missing.push(name);continue;}
    if(fileNpcAuthored(n,source)){result.restored++;result.names.push(name);console.info("[memory] restored authored dossier for "+name+" from superseded archive");}
  }
  return result;
}
/* #425 (the_fae_crysalis t33, 2026-09-20): the character block the skeleton generator AND its reviewer read — one
   renderer, two consumers. A legacy hero's lived history (charRecordDigest, helpers.js) rides as THE RECORD. Before
   this the generator saw only class/trait/flaw/motivation and, told to make it "personal", invented a twin sibling in
   a chrysalis, a guardianship failed "centuries ago" and a stolen lineage for a level-17 hero with an empty backstory,
   three wives and a burned debt ledger — and the GM narrated "your lost twin" from turn 7 as a thing the player knew.
   Age is deliberately absent (the 2026-08-10 "age is cosmetic-only" ruling): the rules forbid DATING the hero's past
   instead of injecting years. */
function skeletonCharBlock(c,stake){
  var rec=(typeof charRecordDigest==="function")?charRecordDigest(c):"",st=String(stake||"").trim();
  return "CHARACTER: "+c.name+", "+(c.subraceNm?c.subraceNm+" ":"")+c.ancestry+" "+c.cls+(c.archetypeNm?" ["+c.archetypeNm+"]":"")+", Level "+c.level+"\n"
    +(c.trait||c.flaw||c.motivation?(c.trait?"Trait: "+c.trait:"")+(c.flaw?" | Flaw: "+c.flaw:"")+(c.motivation?" | Motivation: "+c.motivation:"")+"\n":"")
    +(c.deity?"Deity: "+c.deity+"\n":"")
    +(c.backstory?"Backstory: "+c.backstory+"\n":"")
    +(rec?"THE RECORD — this character's lived history from earlier adventures. The player LIVED these; they are canon:\n"+rec+"\n":"")
    /* #426: the player's own words at Begin — a HARD CONSTRAINT, after the record it builds on; ""-clean when skipped */
    +(st?"THE PLAYER'S OWN STAKE — the player wrote this at the start; it is a HARD CONSTRAINT: the premise must build on it, in these terms, and may not replace it:\n"+st+"\n":"");
}
// The freeform skeleton prompt, pure over its inputs (extracted from generateSkeleton for #425 so the engine suite pins it).
function buildSkeletonPrompt(c,w,t,dna,stake){
  var hasRecord=!!((typeof charRecordDigest==="function")&&charRecordDigest(c));
  return "Design a three-act campaign skeleton for this RPG character and setting. Output ONLY valid JSON, no markdown.\n\n"
    +skeletonCharBlock(c,stake)
    +"SETTING: "+w.location+", "+w.region+" | Tone: "+(t&&t.name?t.name:"Sword and Sorcery")+"\n\n"
    +(dna?"NARRATIVE DESIGN — shape the three acts and all arcs to reflect these story sensibilities (author's structural DNA, not prose style):\n"+dna+"\n\n":"")
    +"Generate a campaign with a central conflict that ties to the character's backstory and personality. The story should feel personal, not generic.\n\n"
    +"JSON format:\n"
    +'{"premise":"One paragraph: the central conflict driving the campaign",'
    // Schema + generic rules are shared fragments (campaign_generator.js, #59) — the designer's
    // ✨ Generate builds its acts on the SAME text (flaw/motivation lines splice between head and tail).
    +skelActsSchema(!!dna)
    +skelDeepTimeSchema()
    +"}\n\n"
    +"RULES:\n"
    +skelRulesHead(!!dna)
    +skelDeepTimeRule()
    +(c.flaw?"- The character's flaw should be a source of tension, not just flavor\n":"")
    +(c.motivation?"- Weave the motivation into the central conflict so pursuing the plot IS pursuing the motivation\n":"- Weave the character's backstory into the central conflict so pursuing the plot IS personal\n")
    /* #425: the three guards — the record rule only when a record exists; the other two always. */
    +(hasRecord?"- THE RECORD IS CANON: build the central conflict on it or beside it, and never invent a personal past the record does not contain — no lost sibling, no ancient failure, no stolen lineage, no secret debt this character never lived. The bonds in the record (spouses, family, sworn companions) are this character's people; a premise that forgets them is wrong"+(String(stake||"").trim()?" — UNLESS THE PLAYER'S OWN STAKE parts them: a player who wrote that they left, lost or fled their people is believed, and the stake decides where those people are":"")+".\n":"")/* owner 2026-10-12: the stake wins over the record's bonds; the carve-out rides only when a stake was written (#426: a stakeless prompt never mentions one) */
    +"- NEVER DATE THE CHARACTER'S OWN PAST: do not state how old they are, and do not place their own deeds or losses in a distant age ('centuries ago', 'a lifetime before'). Their years are the player's, not yours.\n"
    +"- THE PLAYER HAS NOT READ THIS PREMISE. Whatever personal stake it gives the character — what they guard, what they lost, why they are here — must be something the opening scene can state plainly on screen. Write it to be revealed, never assumed.\n"
    /* #437 (The Necrotic Dungeon, 2026-09-24): the generator built a soul-tax campaign on a companion's debt that THE RECORD says was paid */
    +"- THIS WORLD KEEPS NO BOOKS: never build the premise, an act or an arc on a debt, ledger, contract, tax, toll, tithe, creditor or paperwork of any kind — debts here are blood, oaths, hunger and memory."+(hasRecord?" A settled debt or a closed account in THE RECORD is closed history: never reopen it as the conflict.":"")+"\n"
    +skelRulesTail();
}
/* #426 (owner rulings 2026-09-20): the ✦ draft behind the stake modal — one or two sentences of personal stake in
   second person, drafted from the SAME character block the generator reads (the record, the written backstory,
   trait/flaw/motivation) under the #425 rules. Pure prompt; draftStake is the one call: noHistory, the skeleton bucket. */
var STAKE_DRAFT_SYS="You write one or two sentences of a player character's personal stake for a tabletop RPG. Output ONLY the sentences — no quotes, no preamble, no markdown.";
function buildStakeDraftPrompt(c,w,t){
  return "Write the personal stake that draws this character into a new adventure: ONE or TWO sentences in second person ('You…'), plain and concrete — what they guard, what they lost, or why they are here. Output ONLY the sentences.\n\n"
    +skeletonCharBlock(c)
    +"SETTING: "+w.location+", "+w.region+" | Tone: "+(t&&t.name?t.name:"Sword and Sorcery")+"\n\n"
    +"RULES:\n"
    +"- Build on the record and the written backstory when there is one; never invent a past they did not live (no lost sibling, no ancient failure, no secret debt).\n"
    +"- Never state how old they are, and never place their past in a distant age.\n"
    +"- Their people in the record (spouses, family, sworn companions) are with them unless the record says otherwise.\n"
    +"- Present tense. Name no villain and no place the character has not met.";
}
async function draftStake(){
  var c=worldState.character,w=worldState.world,t=worldState.tone;
  var raw=await callGM(buildStakeDraftPrompt(c,w,t),STAKE_DRAFT_SYS,300,upgradeModelFor(),{noHistory:true,kind:"skeleton"});
  return String(raw||"").trim().replace(/^["“]+|["”]+$/g,"").trim();
}
async function generateSkeleton(statusFn,_attempt){/* #459 ①: _attempt is the regeneration count (1 on entry) */
  var c=worldState.character,w=worldState.world,t=worldState.tone;
  var _skelDNA="",_skelPaId=(worldState&&worldState.proseAuthor!=null)?worldState.proseAuthor:(typeof proseAuthor!=="undefined"?proseAuthor:"");
  if(_skelPaId&&typeof AUTHORS!=="undefined"){for(var _spi=0;_spi<AUTHORS.length;_spi++){if(AUTHORS[_spi].id===_skelPaId&&AUTHORS[_spi].contentDNA){_skelDNA=AUTHORS[_spi].contentDNA;break;}}}
  var prompt=buildSkeletonPrompt(c,w,t,_skelDNA,worldState.stake);/* #425: one pure builder, engine-pinned; #426: the player's stake rides along */
  var _o={kind:"skeleton",noHistory:true},resp=await callGM(prompt,SKELETON_ARCHITECT_SYS,8192,upgradeModelFor(),_o);/* v1.249: shared escalation helper (was an inline twin); B43: noHistory like every sibling call, and the finish rides back */
  /* B43: the draft is parsed through the one helper (a cut candidate is unusable even when it parses); an unusable draft is sent
     back ONCE for the complete document; a second failure throws, named, with both drafts' evidence — never a client-side bracket
     repair. The throw sits outside the review catch: Begin toasts it and plays freeform, as before, but now with the evidence. */
  var _d=skeletonDraftParse(resp,_o.finish),skel=_d.skel;
  if(!skel){
    if(typeof console!=="undefined")console.warn("[skeleton] the first draft is unusable ("+_d.error+") — asking once for the complete document (B43)");
    if(typeof erCrumb==="function")erCrumb("skeleton-json-retry",{why:String(_d.error).slice(0,60)});
    if(statusFn)statusFn("The campaign draft came back incomplete — asking for the whole document...");
    var _o2={kind:"skeleton",noHistory:true},resp2=await callGM(buildSkeletonRetryPrompt(prompt,resp,_d.error),SKELETON_ARCHITECT_SYS,8192,upgradeModelFor(),_o2);
    var _d2=skeletonDraftParse(resp2,_o2.finish);
    if(!_d2.skel){var _e2=new Error("skeleton JSON unusable twice — first: "+_d.error+"; second: "+_d2.error);_e2.skeletonEvidence=[_d.evidence,_d2.evidence];throw _e2;}
    skel=_d2.skel;
  }
  skeletonPruneArcs(skel);validateSkeletonStructure(skel);/* review of 2438cfd7: one unusable arc in a FIRST draft is dropped, not the whole spine (the correction below stays strict) */
  // ONE review pass + auto-correction (#59, v1.290) — the Blueprint Designer's reviewer
  // discipline, scoped to the skeleton schema (campaign_generator.js). Both extra calls ride
  // the "skeleton" usage bucket. A review/correction failure NEVER blocks campaign start:
  // fall back to the valid first draft, loudly (toast + console — no silent failures).
  /* #459 ① (owner 2026-09-25): the deterministic REGISTER gate — premise, act goals, turning points and arc lines scanned
     with the widened word list BEFORE the model review; every hit is a HIGH finding that LEADS the correction, so the
     rewrite is demanded, never hoped for. The corrected skeleton is re-scanned after the review block. */
  var _gate=skeletonRegisterScan(skel);
  try{
    if(statusFn)statusFn("Reviewing the campaign...");
    var findings=_gate.concat(await reviewCampaignSkeleton(skel,upgradeModelFor(),"skeleton",skeletonCharBlock(c,worldState.stake)));/* #425: the reviewer sees the hero the premise was written for; #426: and the player's stake */
    if(findings.length){
      if(statusFn)statusFn("Refining the campaign ("+findings.length+" fix"+(findings.length===1?"":"es")+")...");
      skel=await correctCampaignSkeleton(skel,findings,upgradeModelFor(),"skeleton");
      if(typeof console!=="undefined")console.log("[skeleton review] applied "+findings.length+" fix(es)");
    }else if(typeof console!=="undefined")console.log("[skeleton review] clean — no findings");
  }catch(re){
    showToast("Campaign review failed ("+(re&&re.message?re.message:"unknown")+") — using the first draft",5000);
    if(typeof console!=="undefined")console.warn("[skeleton review] "+(re&&re.message?re.message:re));
  }
  /* #459 ①: a skeleton still in accountant's language after correction is regenerated ONCE, then REFUSED — the throw sits
     outside the review catch by design: the Begin path toasts the reason and plays freeform; a dirty skeleton never lands. */
  var _still=skeletonRegisterScan(skel);
  if(_still.length){
    var _stillWords=[],_swi,_swj;for(_swi=0;_swi<_still.length;_swi++)for(_swj=0;_swj<_still[_swi].words.length;_swj++)if(_stillWords.indexOf(_still[_swi].words[_swj])<0)_stillWords.push(_still[_swi].words[_swj]);
    if((_attempt||1)>=2)throw new Error("The campaign came back in accountant's language twice ("+_stillWords.join(", ")+") — the skeleton was refused");
    if(typeof console!=="undefined")console.warn("[skeleton] #459 still in accountant's language after correction ("+_stillWords.join(", ")+") — generating again");
    if(statusFn)statusFn("The campaign came back in accountant's language ("+_stillWords.join(", ")+") — generating it again...");
    return generateSkeleton(statusFn,(_attempt||1)+1);
  }
  stampSkeletonStatus(skel);
  // #227 — the freeform half of the age ladder (the #59 two-consumer pattern). A model that
  // omits or mangles it must NEVER block campaign start: absence is a loud warn and the
  // campaign simply plays with no ceiling, exactly as every campaign did before this shipped.
  // The ladder lives on worldState, never inside the story spine, so there is ONE home for it
  // and buildSkeletonBlock stays untouched.
  var _dtGen=normalizeDeepTime(skel.deepTime);
  if(_dtGen.length)worldState.deepTime=_dtGen;
  else if(typeof console!=="undefined")console.warn("[skeleton] no usable deepTime age ladder generated — campaign starts with no age ceiling (#227)");
  delete skel.deepTime;
  worldState.skeleton=skel;saveCore();
}
/* #6 C4 (owner, 2026-09-13): the opening's user message, kind-dispatched. The adventure branch is the shipped literal —
   byte-identical, pinned — and the kind's openingAsk (a homecoming: a person, a change, a cost; never a hook) replaces it
   wholesale. The residents' names ride the village ask so the GM opens among people, not on a siege. */
function buildOpeningIntro(c,w,compStr){
  var def=(typeof kindDef==="function")?kindDef():null;
  if(def&&typeof def.openingAsk==="function"){var res=(worldState.npcs||[]).filter(function(n){return n.resident&&!(typeof npcIsDead==="function"&&npcIsDead(n));}).map(function(n){return n.name;});return def.openingAsk(c,w,res);}
  return "Open the adventure at "+w.location+", "+w.region+", at "+worldTimeDisplay()+". "+c.name+" is a "+(c.subraceNm?c.subraceNm+" ":"")+c.ancestry+" "+c.cls+(c.archetypeNm?" ["+c.archetypeNm+"]":"")+"."+(c.trait?" Trait: "+c.trait+".":"")+(c.flaw?" Flaw: "+c.flaw+".":"")+(c.motivation?" Wants: "+c.motivation+".":"")+(c.backstory?" Backstory: "+c.backstory:"")+(compStr||"")+" Write a vivid 3-5 sentence opening. Give rich sensory detail. Plant an immediate hook. Do not end with suggested actions or a 'You could' line — action buttons are handled separately.";
}
async function beginAdventure(){
  busy=true;document.getElementById("sendbtn").disabled=true;var th=addMsg("thinking","The world stirs...");
  var _openingCommitted=false;/* E82 latch for the opening — set by commitGmTurn's onMutated below */
  try{
    var c=worldState.character,w=worldState.world;
    var compNpcs=(worldState.npcs||[]).filter(function(n){return n.partyMember;});
    var compStr="";if(compNpcs.length){var cds=compNpcs.map(function(n){var s=n.charSheet;return n.name+(s?" ("+pronounsForGender(s.gender)+", "+s.cls+(s.archetypeNm?" ["+s.archetypeNm+"]":"")+", Lv"+s.level+")":"");});compStr=" They travel with companions: "+cds.join(", ")+". Use each companion's stated pronouns; never reassign a companion's gender. Introduce the full party together in the opening scene.";}
    var intro=buildOpeningIntro(c,w,compStr);/* #6 C4: the opening ask is the kind's — the adventure literal, byte-identical, or the village's homecoming */
    var _openingAudioScope=audioRequestScope();
    if(typeof atlasClassifyStart==="function")await atlasClassifyStart(function(tx){setThinking(th,tx||"The world stirs...");});/* #708: the start's kind is asked of the story BEFORE the opening is written, so its MAP block shows the start as the story has it */
    var _openingMapContext=(typeof atlasDiscoveryContext==="function"&&atlasKnowledgeActive())?atlasDiscoveryContext():null;
    await knowledgePrepare(worldState,memory);
    var resp=await callGM(intro);th.remove();
    var _openDisc=prepareStoryDisclosure(resp);resp=_openDisc.text;
    _openDisc.judged=await knowledgeJudgeAtRisk(resp);/* #869 */
    if(_openDisc.judged&&_openDisc.judged.length)resp=disclosureHoldLabels(resp,_openDisc.judged).text;
    reviewDisclosure(resp,false,_openDisc.judged);
    refuseCutReply(resp,gmTurnFinish);/* #785: an opening cut before its prose is refused, never committed as a silent first scene */
    if(typeof atlasDiscoveryCheck==="function")atlasDiscoveryCheck(_openingMapContext);
    // Unified commit (audit 07-16 #5): inherits sendAction's canonical UA6 order — transcript/
    // sessionLog/state now persist BEFORE the opening scene renders, so a display throw can no
    // longer strand a saved state that lacks the opening narration. isOpening: no turn++.
    var _openingProg=prepareStoryProgress(resp,"");
    resp=_openingProg.text;
    var _openingCustody=prepareStoryCustody(resp,"");
    if(_openingCustody.ask.length)_openingCustody=await chooseStoryTransfer(_openingCustody,"");
    resp=_openingCustody.text;
    var _openingDiscoveries=(typeof atlasDiscoveryRequest==="function")?await atlasDiscoveryRequest(resp):null;
    commitGmTurn(resp,{mapExtraction:_openingDiscoveries,userMsg:intro,audioScope:_openingAudioScope,isOpening:true,progress:_openingProg,knowledge:_openDisc.knowledge,judged:_openDisc.judged,custody:_openingCustody,onMutated:function(){_openingCommitted=true;/* E82 latch for the opening (user ruling 2026-07-16) */}});
    if(typeof atlasDirectionsSettle==="function")await atlasDirectionsSettle(resp,"");/* #766: the opening's seen features too */
    if(typeof atlasGroundSettle==="function")await atlasGroundSettle(resp,"");/* #771: the opening place's ground too */
    if(typeof atlasRegionSettle==="function")atlasRegionSettle();/* #771 P3: the opening place is the region's first */
    if(typeof itemKindsSettle==="function")await itemKindsSettle();/* #776: the starting gear too */
    if(typeof moduleMapMarksSettle==="function")moduleMapMarksSettle();/* #806: the author's marks here are filed, once; no model; never throws */
    if(typeof knowledgeSettle==="function")await knowledgeSettle(resp,_openDisc.judged);/* #869: the opening scene too */
    if(typeof showFirstTurnOverlay==="function")showFirstTurnOverlay();/* #307: four sentences, once per device, after the first scene is on screen */
    syncUI();
    _promptCampaignFolder();
  }catch(e){th.remove();
    if(typeof atlasDiscoveryDiscard==="function"&&atlasDiscoveryDiscard(e,_openingCommitted?null:_openingMapContext)){busy=false;document.getElementById("sendbtn").disabled=false;return;}
    if(_openingCommitted){
      // E82 for the opening (user ruling 2026-07-16, surfaced by audit #5): the opening's tags
      // already landed and persisted (UA6 order) — a Retry would re-run the whole opening call
      // and double-apply them (double starting gold, duplicate NPCs). No Retry offered; the
      // persisted transcript replays the scene on reload.
      addMsg("system","Opening scene hit an error after your world was saved ("+e.message+") — reload to replay the scene. (Retry disabled: it would double-apply the opening.)");
      if(typeof carNotify==="function")carNotify("say","The opening could not be shown. Reload to continue.");/* #777 V1: committed — spoken, and a tap must not retry */
    }else{
      var em=addMsg("system","Failed to start: "+e.message);if(typeof carNotify==="function")carNotify("error","Failed to start — tap to retry");if(_attachGMErrorUI(em,beginAdventure,e.message)){busy=false;document.getElementById("sendbtn").disabled=false;return;}
    }}
  busy=false;document.getElementById("sendbtn").disabled=false;
}
function _promptCampaignFolder(){
  if(!window.showDirectoryPicker)return;  // browser doesn't support it
  if(typeof _campRootHandle!=="undefined"&&_campRootHandle)return;  // already set (#336: the ROOT is the one that persists)
  if(localStorage.getItem("tnd_folder_declined_v1"))return;  // user previously dismissed
  if(document.getElementById("folder-banner"))return;/* audit 2026-11-19, U12: a second banner carried the same button ids — its buttons were dead */
  var banner=document.createElement("div");banner.id="folder-banner";
  banner.style.cssText="position:fixed;bottom:70px;left:50%;transform:translateX(-50%);background:var(--bg1);border:1px solid var(--acc);border-radius:var(--r);padding:12px 16px;z-index:500;display:flex;align-items:center;gap:12px;font-size:13px;font-family:var(--font);color:var(--t1);box-shadow:0 4px 16px rgba(0,0,0,.5);max-width:420px;width:90%;";
  banner.innerHTML="<span>📁 Pick your Campaigns folder once? Each campaign gets its own folder inside it for saves, renders, and logs.</span>"
    +"<button id='folder-yes' style='padding:6px 14px;font-size:12px;font-family:var(--font);background:var(--acc);border:none;border-radius:var(--r);color:#000;cursor:pointer;white-space:nowrap;'>Set folder</button>"
    +"<button id='folder-no' style='padding:6px 10px;font-size:12px;font-family:var(--font);background:none;border:1px solid var(--brd);border-radius:var(--r);color:var(--t2);cursor:pointer;white-space:nowrap;'>Not now</button>";
  document.body.appendChild(banner);
  document.getElementById("folder-yes").addEventListener("click",function(){banner.remove();setCampaignFolder();});
  document.getElementById("folder-no").addEventListener("click",function(){banner.remove();localStorage.setItem("tnd_folder_declined_v1","1");});
}
var _rendering=false;
// #165: the scene-render REQUEST builder, extracted pure for engine tests. The field failure
// (2026-08-11): the old "3-4 sentences" party budget forced FIVE characters into triage — the
// writer compressed Daeris to "human cleric", dropping her gender, and Flux painted its default
// (male) cleric. Same mechanism as the retired STYLE sentence cap: hard counts make the model
// cram and drop. The party budget is now a PER-CHARACTER FLOOR (one full sentence each, scene
// after), and the spell-out line demands gender explicitly so compression can never shed it.
// ── #206: render any past frame, not just the current scene (owner request 2026-08-21; rulings 2026-09-09) ──
// The one correctness trap: the writer call normally rides the live sessionLog (that is how "the current scene"
// reaches it implicitly). A past frame must go with noHistory:true and its OWN prose, location and clock, or
// every button paints the CURRENT scene. Weather: omitted unless the frame's prose names it (stamped entries carry
// it). Party: the stamp when present; otherwise the current party filtered to members the prose names.
var WEATHER_WORDS=/\b(rain|rains|raining|drizzle|downpour|snow|snowing|sleet|hail|fog|mist|misty|storm|thunder|lightning|wind|gale|gust|overcast|cloud|clouds|cloudless|sunlight|sunshine|sunny|blazing sun|clear sky|starry|moonlit|frost|blizzard|humid|sweltering|heat haze)\b/i;
function weatherInProse(x){return WEATHER_WORDS.test(String(x||""));}
function renderContextForTurn(turn){
  if(!worldState||typeof turn!=="number")return null;var tr=worldState.transcript||[],i,e=null;
  for(i=tr.length-1;i>=0;i--){var q=tr[i];if(q&&q.r==="gm"&&q.t===turn&&!q.bk&&!q.rf){e=q;break;}}
  if(!e)return null;
  if(turn===worldState.turn)return {live:true,turn:turn};
  return {live:false,turn:turn,prose:String(e.x||""),ck:(typeof e.ck==="number"?e.ck:null),location:e.l||(worldState.world&&worldState.world.location)||"",sublocation:e.sl||null,weather:e.w||null,weatherInProse:weatherInProse(e.x),partyNames:(e.p instanceof Array)?e.p.slice():null};
}
function partyForRender(ctx){
  if(!ctx||ctx.live)return livingPartyCompanions();
  var all=(typeof partyCompanionsWithSheets==="function")?partyCompanionsWithSheets(true):livingPartyCompanions(),i,out=[];
  if(ctx.partyNames){for(i=0;i<all.length;i++)if(ctx.partyNames.indexOf(all[i].name)>=0)out.push(all[i]);return out;}
  var live=livingPartyCompanions(),low=String(ctx.prose||"").toLowerCase();
  for(i=0;i<live.length;i++){var nm=String(live[i].name||""),first=nm.split(/\s+/)[0];if(nm&&(low.indexOf(nm.toLowerCase())>=0||(first.length>2&&new RegExp("\\b"+first.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"\\b","i").test(low))))out.push(live[i]);}
  return out;
}
/* #819 (owner 2026-12-03, a render of Kaelon and Sable Kestrelwick: "Kaelon looks good, however Sable looks like a human
   that she isn't. Let's make sure that if a character is in a render that the gm checks their character sheet for a
   description, and if found includes it in the prompt").
   Cause: the request described the hero and the PARTY to the painter's writer and nobody else. Sable stood in the scene
   with a sheet of her own (stag antlers, birchbark skin, russet braids) but was not a party member, so the writer never
   saw it and made her up from the narration: "an athletic woman with ... raven hair".
   Now every character who is in the scene and not already listed is described from what is on record for them, the
   best first: their own sheet (the words a party member gets), else the description of the form they are in (#743),
   else the few words the story has called them by (#786). One with nothing on record is left out, as before. They are
   labelled as the player knows them (npcShownName: the description until the story gives the name), since the
   writer's prompt is shown to the player. At most RENDER_OTHERS_MAX, the ones seen most lately first.
   Live: scenePresentNow, the one predicate of "in the scene now". A past frame (#206): the ones its own prose names. */
var RENDER_OTHERS_MAX=4,RENDER_OTHER_CHARS=700;
function renderNamedInProse(name,low){
  var nm=String(name||""),first=nm.split(/\s+/)[0];if(!nm)return false;
  return low.indexOf(nm.toLowerCase())>=0||(first.length>2&&new RegExp("\\b"+first.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"\\b","i").test(low));
}
function renderOtherText(n){
  if(!n||!n.name)return "";
  var cs=n.charSheet,label=(typeof npcShownName==="function")?npcShownName(n.name):n.name,p=String(n.pronouns||"").toLowerCase(),gw=/^she/.test(p)?"female":/^he/.test(p)?"male":/^they/.test(p)?"androgynous":"",out="",form,view,cut;
  if(cs&&(cs.appear||cs.mark)){
    out=label+", a "+genderWord(cs.gender)+(cs.age?" "+cs.age:"")+(cs.ancestry?" "+cs.ancestry:"")+(cs.cls?" "+cs.cls:"")+(cs.appear?", "+cs.appear:"")+(cs.mark?", "+cs.mark:"")+(typeof attireRenderText==="function"&&attireRenderText(cs)?", "+attireRenderText(cs):"");
  }else{
    form=(typeof formOf==="function")?formOf(n,n):"";view=(form&&typeof formView==="function")?formView(n,form):null;
    if(view&&view.desc)out=label+(gw?", "+gw:"")+", "+view.desc;
    else if(n.seenAs&&String(n.seenAs).trim())out=label+(gw?", "+gw:"")+", whom the story describes as: "+String(n.seenAs).trim();
  }
  out=out.replace(/\s+/g," ").trim();
  if(out.length>RENDER_OTHER_CHARS){cut=out.lastIndexOf(" ",RENDER_OTHER_CHARS);out=out.slice(0,cut>RENDER_OTHER_CHARS*0.6?cut:RENDER_OTHER_CHARS).replace(/[\s,;:]+$/,"")+"\u2026";}
  return out;
}
function renderOthersFor(ctx){
  var ns=(typeof worldState!=="undefined"&&worldState&&worldState.npcs)||[],hist=!!(ctx&&!ctx.live),low=hist?String(ctx.prose||"").toLowerCase():"",rows=[],i,n,m,t;
  for(i=0;i<ns.length;i++){n=ns[i];
    if(!n||!n.name||npcIsDead(n))continue;
    if(n.partyMember&&n.charSheet)continue;/* of the party: listed with the party, by the party's own rule */
    if(hist?!renderNamedInProse(n.name,low):!(typeof scenePresentNow==="function"&&scenePresentNow(n.name)))continue;
    t=renderOtherText(n);if(!t)continue;
    m=(typeof memory!=="undefined"&&memory&&memory.npcs)?memory.npcs[(typeof resolveNpcName==="function")?resolveNpcName(n.name):n.name]:null;
    rows.push({name:n.name,text:t,seen:(m&&typeof m.lastSeenTurn==="number")?m.lastSeenTurn:-1,at:i});
  }
  rows.sort(function(a,b){return b.seen-a.seen||a.at-b.at;});/* the ones seen most lately first; the roster's order between equals */
  return rows.slice(0,RENDER_OTHERS_MAX);
}
/* #910 (owner 2026-12-30, "Go with implied frame for now"): with 18+ on the story tells an intimate scene in full, and every
   engine the game may use refuses to paint it: fal's Acceptable Use Policy bars a sexually explicit picture and no setting of
   ours changes that. So the painter's writer composes the moment beside the act, every body covered, in a prompt with no
   sexual word in it (an engine reads the words before it paints). Said to the writer only while 18+ is on: with it off the
   request is what it was, to the byte. The clause keeps the words it bans out of itself. */
var RENDER_IMPLIED_FRAME="INTIMATE SCENES ARE PAINTED AS THE IMPLIED FRAME: when the scene is sexual, or shows a body unclothed, the picture shows the moment beside the act \u2014 an embrace, a kiss, two faces close, a hand on a shoulder, two figures under a blanket or a cloak, a silhouette against firelight, a drawn bed-curtain \u2014 and every body is covered from chest to thigh by cloth, bedding, deep shadow or the edge of the frame; say in each pose clause what covers that character. Every figure is an adult and is described as one. The prompt you write carries no sexual or anatomical word: the painter reads the words before it paints and refuses a prompt that has one, so write only what the picture shows. A scene that is not intimate is painted exactly as the rules here say. ";
function renderImpliedFrame(on){return on?RENDER_IMPLIED_FRAME:"";}
function buildSceneRenderRequest(c,party,w,opts,others,implied){/* others (#819): the words for each character in the scene who is not of the party; implied (#910): the 18+ switch */
  var gw=genderWord(c.gender);/* #11③: shared mapping (local renamed — the old `var genderWord` would shadow the helper) */
  var charDesc=c.name+", a "+gw+(c.age?" "+c.age:"")+(c.ancestry?" "+c.ancestry:"")+(c.cls?" "+c.cls:"")+(c.appear?", "+c.appear:"")/* audit 2026-11-19, C16: a hero with no age or look was described to the painter as "undefined" */+(c.mark?", "+c.mark:"")+(typeof attireRenderText==="function"&&attireRenderText(c)?", "+attireRenderText(c):"");/* #388: the sheet's attire reaches the painter (a robe, bare, in full scale) */
  var compDescs=[],pi;
  for(pi=0;pi<party.length;pi++){
    var pcs=party[pi].charSheet;
    var pg=genderWord(pcs.gender);/* #11③: shared mapping */
    var pd=party[pi].name+", a "+pg+(pcs.age?" "+pcs.age:"")+" "+(pcs.ancestry||"")+" "+(pcs.cls||"")+(pcs.appear?", "+pcs.appear:"")+(pcs.mark?", "+pcs.mark:"")+(typeof attireRenderText==="function"&&attireRenderText(pcs)?", "+attireRenderText(pcs):"");/* #388 */
    compDescs.push(pd.replace(/\s+/g," ").trim());
  }
  var hasParty=compDescs.length>0;
  return "Write a detailed image generation prompt for the current scene"
    +(hasParty?", portraying the whole adventuring party together in one composition":"")+". "
    +"Protagonist (describe exactly as written, do not invent appearance): "+charDesc+". "
    +(hasParty?"Party members also present — include every one, describe each exactly as written, do not invent appearance: "+compDescs.join("; ")+". ":"")
    +(others&&others.length?"Others in the scene, not of the party — paint each one the scene has in view, describe each exactly as written, do not invent appearance: "+others.join("; ")+". ":"")/* #819 */
    +"Spell out each character's gender, hair colour, skin tone, clothing and visible gear explicitly — never omit or change a character's stated gender; eye colour and face words belong ONLY to a character whose pose clause shows the face. "/* #390b: eye colour was demanded for everyone, which turned every rear view into a face view */
    +(opts&&opts.scene?"THE SCENE TO PAINT is a PAST moment, given here in the story's own words — paint exactly what this text describes and nothing that happened later: \u00ab"+String(opts.scene).replace(/\s+/g," ").trim()+"\u00bb ":"")/* #206 */
    +"Scene: "+w.location+(opts&&opts.sublocation?", "+opts.sublocation:"")+", "+w.region+", "+(opts&&opts.timeText?opts.timeText:worldTimeDisplay())+(w.weather?", "+w.weather:"")+". "
    +(opts&&!w.weather?(opts.weatherInProse?"Weather: only as the scene text describes it. ":"Weather: the record names none for this moment — paint no weather, only the place and its light. "):"")/* #206: omit unless the prose names it */
    +(hasParty?"All "+(compDescs.length+1)+" party members must be present and individually recognizable in the scene. ":"")
    +"Depict the current moment faithfully. Derive each character's actual activity and posture from the scene, with a concrete pose clause for that character. Stillness is valid. Movement and its intensity must be supported by the scene; each character keeps the activity the story gives them. "
    +renderImpliedFrame(implied)/* #910 */
    /* Owner follow-up: scattered gazes read as separate figures sharing a canvas — converging
       eye-lines are what bind a composition into ONE event. The writer must NAME the focal point
       and aim every gaze at it; the one sanctioned exception must still serve the same scene. */
    /* #209d (practitioner synthesis, 2026-08-21): the old "nobody looks at the camera" clause was
       the most-converged FAILURE phrasing in the research — a negation (which every model family
       ignores) that also injects the token "camera" (which invites the very thing it forbids;
       the Grok arm's protagonist glared straight into the lens). Positive candid framing is the
       working replacement, and the directive now teaches the never-negate rule to the writer. */
    +"EYE-LINES: name the scene's single FOCAL POINT — the threat, the discovery, the speaker — and aim every character's gaze, face and body orientation at it. Every figure is CANDID — absorbed in the scene, unaware of being observed. Write orientation POSITIVELY: never a negation. "
    /* #209 (the five-way field read, 2026-08-21): gaze WORDS are the weakest lever image models
       have — three of four written gazes aimed at the stairs and the renders still scattered.
       Two working levers: an ANCHORED facing phrase closing every pose clause (concrete craft
       vocabulary, the t2084 lesson again), and BODY ORIENTATION as the enforceable floor — models
       obey torso lines far more reliably than pupils. The one-exception allowance survives but
       the exception's BODY still squares to the focal point. */
    +"END every character's pose clause with an explicit facing phrase that NAMES the focal point ('eyes locked on the stair-summit', 'squared toward the breach') — never an unanchored gaze. BODY ORIENTATION IS THE FLOOR: even where a head turns away, the torso and stance still angle toward the focal point, and the clause says so. At most one character may look elsewhere, and only with a stated reason that serves the same scene (guarding a flank, spotting a second danger) — that character's body still points at the focal point. "
    /* #209f (owner art direction 2026-08-22, the Storval Stairs render): of four figures the ONE
       that read correctly was seen fully from behind — face completely hidden. A visible face is
       not a goal, and the multiSeed reference legend quietly biases the writer toward showing
       every face so the likeness "lands"; this licence releases that. Positive phrasing per the
       #209d never-negate rule — it licenses the strong choice rather than forbidding faces. */
    +"FACES ARE OPTIONAL: a character seen fully from behind — face completely hidden — is often the STRONGEST orientation read in the frame; identity still carries through hair, silhouette, build, and gear, so a referenced likeness may keep its face hidden. Choose each character's view angle for the scene's geometry and the focal point, never to guarantee a visible face. "
    /* #209b (A/B-validated on the live scene, 2026-08-21 — nano_v2_viewangle vs the control):
       the two levers that actually moved the render were STAGING GEOMETRY (focal point deeper in
       frame than every figure) and CAMERA-RELATIVE VIEW ANGLES per character — view-angle
       vocabulary ('three-quarter rear view') steers bodies where gaze words never did; the
       previously-astray cleric converged completely once 'seen from behind at the flank'
       replaced 'her gaze fixed upward'. The formation-vector arm helped torsos but not gazes. */
    +"STAGE THE GEOMETRY IN ONE OPENING SENTENCE before any character: the focal point sits DEEPER IN FRAME than every figure, with the camera low behind or beside the group ('the X rises deep in the frame beyond every figure; the camera sits low behind the party'), so that orientation follows from staging. Then give each character a CAMERA-RELATIVE VIEW ANGLE inside their pose clause — 'seen in three-quarter rear view', 'seen from behind at the flank' — view-angle words steer bodies far more reliably than gaze words. "
    /* #390 (owner art direction 2026-09-09, the High Reach gate render): torsos squared to the gate while
       the companion's LEGS carried her into the side wall — orientation (#209) never said where a MOVING
       body is going. Direction of travel is its own lever: state it relative to the focal point, give a
       moving party ONE line of advance staggered in depth, and keep the ground ahead of every runner
       clear. Positive phrasing per #209d; the scene-split exception stays with the writer. */
    +"MOVEMENT: every MOVING character's direction of travel is stated RELATIVE TO THE FOCAL POINT inside their pose clause ('running toward the gate', 'backing away from the X', 'circling the X to its left') and the ground ahead of them is open toward it. A moving party shares ONE line of advance — the same heading, staggered in depth (one ahead, one two strides behind and to a side), never fanned across the frame on separate headings. A character who moves on another heading needs a stated reason that serves the same scene, and even then their path leads somewhere the frame shows. "
    /* #667 (owner 2026-10-24, the lava-platform render): Ammut came back with THREE boots — his pose clause said a crouch
       at a rail and nothing about where his feet were, and the painter resolved two stances at once. Seedream 5 Pro has no
       negative-prompt channel and its own prompt optimizer cannot be switched off, so the lever is the one that fixed
       duplicate bodies (#208 ①): an exact, positive placement. Four contacts, each placed, in every pose clause; written
       without a negation and without the failure's own word, per #209d. */
    +"STANCE: every pose clause PLACES the body's four contacts — both feet and both hands — in words ('left boot forward on the grate, right boot planted behind, both hands gripping the chain rail'); a crouch, a kneel or a lean names which knee is down and which foot carries the weight, and a hand that holds a weapon or a rail is said to hold it. An unplaced crouch or lean is read two ways at once; placed contacts fix one. "
    /* #209c (research synthesis, 2026-08-21): text encoders concentrate a concept in one or two
       tokens and propagate poorly across mentions — a pronoun binds to nothing and a synonym
       mints a SECOND concept (the five-way's own prompt said staircase/stairs/stairway/steps/
       terraces and scattered). One name, repeated verbatim, binds every clause to one target. */
    +"NAME THE FOCAL POINT ONCE and repeat that EXACT name in every character's facing phrase — never a pronoun ('it', 'them'), never a synonym (staircase does not become steps or terraces): one repeated name is what binds all four clauses to one target. "
    /* #209e (the adversarially-verified gaze deep-research, 2026-08-21): gaze is a RELATION
       clause — the weakest measured instruction class (~1-in-5 fail at the top end) — and the
       only single-prompt mitigation is dual-channel redundancy (TextGaze: head and eyes are
       separately-describable axes). And the booru ontology's trap transfers: 'eye contact' is
       trained as MUTUAL gaze — in a group scene it turns characters toward EACH OTHER. */
    +"Write gaze in TWO CHANNELS per character — head and eyes as separate statements ('head turned toward the X, eyes fixed on the X'): stating both is the working mitigation for the least-obeyed instruction class. Never write 'eye contact' when characters should watch the focal point — it means MUTUAL gaze and turns them toward each other; reserve it for a deliberate two-character beat. "
    +"Style: dark fantasy concept art, dramatic high-contrast cinematic lighting — strong directional key light, warm rim-light, deep shadows, moody atmospheric colour grading, rich painterly texture. "
    +"End with ONE camera-and-framing sentence suited to the scene's activity and spatial relationships. Include motion cues only when the scene describes movement. "
    +(hasParty?"Give EVERY character ONE full sentence of physical description before any scene detail — never compress a character to a bare role noun — then that character's pose clause, then 1-2 sentences for the environment":"3-4 sentences including the protagonist's scene-appropriate posture")+". Output ONLY the prompt, no game tags.";
}
// #165: portrait-seed selection as DATA — a model's img2img entry declares multiSeed (Nano, Grok)
// and gets the companions' portraits; a single-reference API (none in the table since #911) gets the player
// only. Replaces the hardcoded isNano check that silently starved Grok's 3-reference capability.
// #166: returns {urls,names,omitted} — names align with urls so the reference LEGEND can tell
// the compositor which face belongs to which character (Grok received 3 anonymous refs for 4
// described characters and guessed; Daeris's likeness averaged away). maxSeeds (table data)
// caps at COLLECTION so the legend always matches what is actually sent; over-cap and
// portrait-less members land in `omitted` and are declared described-only.
function collectRenderSeeds(mdlCfg,character,party){
  var urls=[],names=[],omitted=[],pj;
  /* #208 ② → #911 (owner 2026-12-30): a PARTY scene seeds references only on an engine that
     declares img2img.partyRefs: since #911 every engine whose edit takes several images.
     Everywhere else the party renders text-only: a single-reference model's solo-portrait
     seed collapses the party to one figure. Solo scenes (no companions) keep every engine's
     own seeding. */
  if(party&&party.length&&!(mdlCfg&&mdlCfg.img2img&&mdlCfg.img2img.partyRefs))return {urls:[],names:[],omitted:[],textOnly:true};
  if(character.portrait){urls.push(character.portrait);names.push(character.name||"the protagonist");}
  var multi=!!(mdlCfg&&mdlCfg.img2img&&mdlCfg.img2img.multiSeed);
  var cap=(multi&&mdlCfg.img2img.maxSeeds)?mdlCfg.img2img.maxSeeds:Infinity;
  for(pj=0;pj<party.length;pj++){
    var cpo=multi?npcPortrait(party[pj]):null;
    if(cpo&&urls.length<cap){urls.push(cpo);names.push(party[pj].name);}
    else if(multi)omitted.push(party[pj].name);
  }
  return {urls:urls,names:names,omitted:omitted};
}
/* #667: the ONE exact-count sentence — the #208 ① rule that stopped a reference minting a body AND its description minting
   another — written once, read by the reference legend and by the TEXT-ONLY party render (every engine but Nano paints a
   party from text alone, #208 ②, and got no count at all until #667). */
function renderBodyCount(total){return "The scene contains EXACTLY "+total+" "+(total===1?"person":"people")+": one body per named character, never the same face twice";}
// #166: the numbered reference legend appended to a multiSeed image prompt — the mapping the
// compositor otherwise has to guess. Unseeded members are named described-only so the model
// neither hunts for a missing reference nor borrows a wrong one.
function buildSeedLegend(names,omitted){
  var parts=[],i;
  for(i=0;i<names.length;i++)parts.push("Reference image "+(i+1)+" is "+names[i]);
  var s=" "+parts.join("; ")+" — match each named character's face, colouring and build to their numbered reference EXACTLY.";
  /* #209c (vendor-documented: Gemini-family references carry POSE/composition signal, not just
     identity — four front-facing bust portraits are four "face the camera" votes against the
     scene's staging). Reassign the references to identity ONLY; orientation stays with the text. */
  s+=" Use the reference images for face, colouring and build ONLY — every figure's pose, body orientation and gaze follow the WRITTEN description, never the reference portrait's pose.";
  if(omitted&&omitted.length)s+=" "+omitted.join(", ")+" has no reference image — paint them strictly from their written description.";
  /* #208 ①: the exact-count clause — a reference mints a body AND its description mints a body
     unless the prompt says one-body-per-face outright (Grok painted both seeded companions twice). */
  var total=names.length+((omitted&&omitted.length)||0);
  s+=" "+renderBodyCount(total)+(omitted&&omitted.length?"; described-only names must still appear":"")+".";/* #667: the one copy */
  return s;
}
/* #440 (Astra review R3): a render belongs to its campaign and turn; its subjects are a detached snapshot.
   doRender awaits the prompt writer and the image service without setting busy, so a campaign load can land in
   between; before #440 the finished scene was written into whichever story pane was current, seeded from the live
   character, and Save/Portrait wrote the newly loaded campaign. Every asynchronous boundary now re-checks the job,
   and a stale one is dropped LOUDLY — never written into the campaign that came after. Pure, engine-tested. */
function _renderJobStart(){var c=worldState&&worldState.character;return {campId:worldState?worldState.campId:null,campName:(worldState&&worldState.campName)||"",turn:(worldState&&worldState.turn)||0,name:c?c.name:""};}
function _renderJobLive(job){if(!job||!worldState)return false;return worldState.campId===job.campId;}
function _renderJobDrop(job,what){var msg="The scene for "+(job.campName||"another campaign")+" (turn "+job.turn+") finished after you switched campaigns — "+what+" was discarded; nothing was written here.";console.warn("[render] #440 "+msg);if(typeof showToast==="function")showToast("🎨 "+msg,7000);}
async function doRender(rOpts){
  if(!worldState||_rendering)return;
  /* audit E13: the render latch is armed INSIDE the guarded block and cleared in a finally. It used to
     be armed first, with renderContextForTurn, the querySelector, addMsg and the insertBefore running
     unguarded after it — a throw in any of them left the latch raised forever, and every later render
     was a silent no-op until reload, with no toast and no console line. */
  var ctx=null,hist=false,_frame=null,th=null;
  try{
    _rendering=true;
    var _job=_renderJobStart();/* #440: the identity every await below is checked against */
    /* #206: a per-frame button passes {turn}; a past turn renders from ITS frame (own prose, place, clock, weather rule,
       party), with NO history on the writer call. The current turn and the topbar button take the live path unchanged. */
    ctx=(rOpts&&typeof rOpts.turn==="number")?renderContextForTurn(rOpts.turn):null;hist=!!(ctx&&!ctx.live);
    _frame=(hist&&typeof document!=="undefined")?document.querySelector('[data-turn="'+ctx.turn+'"]'):null;
    th=addMsg("thinking","Composing scene...",hist?{keepPlace:true}:undefined);/* #206c: the marker sits under the frame being painted, the reader stays put */
    if(_frame&&th&&_frame.parentNode===th.parentNode)_frame.parentNode.insertBefore(th,_frame.nextSibling);
    var subjects=JSON.parse(JSON.stringify({character:worldState.character,party:hist?partyForRender(ctx):livingPartyCompanions()}));
    var c=subjects.character,w=worldState.world,party=subjects.party;
    var others=renderOthersFor(hist?ctx:null).map(function(o){return o.text;});/* #819: read now, before the wait */
    var rp=hist?buildSceneRenderRequest(c,party,{location:ctx.location,region:w.region,weather:ctx.weather},{scene:ctx.prose,timeText:(ctx.ck!=null&&typeof clockStamp==="function")?clockStamp(ctx.ck):null,sublocation:ctx.sublocation,weatherInProse:ctx.weatherInProse},others,adultMode):buildSceneRenderRequest(c,party,w,undefined,others,adultMode);
    var _wsys="You are an image prompt writer for a dark fantasy RPG. Output ONLY the image generation prompt. Describe EVERY listed character's exact physical appearance with full specificity — gender, colouring, build — never invent or alter them. No narration, no tags.";
    var resp=hist?await callGM(rp,_wsys,undefined,null,{noHistory:true}):await callGM(rp,_wsys);
    if(!_renderJobLive(_job)){if(th&&th.parentNode)th.remove();_renderJobDrop(_job,"the scene prompt");return;}/* #440: the campaign changed while the writer worked */
    th.remove();
    var div=addMsg("render-out","",hist?{keepPlace:true}:undefined);
    if(_frame&&_frame.parentNode===div.parentNode)_frame.parentNode.insertBefore(div,_frame.nextSibling);/* #206: the image sits under ITS frame */
    div.style.whiteSpace="normal";div.style.fontFamily="inherit";
    var imageUrl="",promptShown=false,sceneImg=null;

    // Hidden prompt panel
    var promptDiv=document.createElement("div");
    promptDiv.style.cssText="display:none;font-size:11px;color:var(--t2);line-height:1.6;margin-bottom:8px;padding:8px 10px;background:var(--bg2);border-radius:4px;border:1px solid var(--brd);white-space:pre-wrap;font-family:var(--font-mono);word-break:break-word;";
    promptDiv.textContent=resp;
    div.appendChild(promptDiv);

    // Utility toolbar
    var toolbar=document.createElement("div");
    toolbar.style.cssText="display:flex;gap:4px;margin-bottom:8px;";
    function mkBtn(label,title){
      var b=document.createElement("button");b.title=title;b.textContent=label;
      b.style.cssText="height:26px;padding:0 9px;font-size:11px;font-family:var(--font);background:var(--bg2);border:1px solid var(--brd);border-radius:4px;color:var(--t1);cursor:pointer;";
      b.addEventListener("mouseover",function(){b.style.background="var(--bg3)";});
      b.addEventListener("mouseout",function(){b.style.background="var(--bg2)";});
      return b;
    }
    // #30: one funnel — share sheet (the only route to the phone's Photos app) → campaign folder
    // → download. The click is the user gesture a lapsed folder permission needs, so the re-grant
    // prompt can only happen from here. The turn is stamped now, since the pointer is what lets a
    // later load re-attach this image to THIS narration frame.
    var saveBtn=mkBtn("↓ Save","Save image (Photos on a phone, campaign folder on desktop)");
    saveBtn.addEventListener("click",function(){
      if(!imageUrl)return;
      if(!_renderJobLive(_job)){showToast("This scene belongs to "+(_job.campName||"another campaign")+", which is no longer loaded — nothing saved.");return;}/* #440 */
      var _rt=hist?ctx.turn:_job.turn;/* #206: the pointer stamps the FRAME's turn, so the image re-attaches to it on reload; #440: the turn the render STARTED on, not the turn Save is clicked on */
      fetch(imageUrl).then(function(r){return r.blob();}).then(function(blob){
        if(!_renderJobLive(_job)){_renderJobDrop(_job,"the save");return;}
        var fname=buildFilename("render");
        if(typeof saveRenderImage==="function")return saveRenderImage(blob,fname,_rt);
        return exportToFolder("render",blob,fname);
      }).catch(function(){if(!_renderJobLive(_job)){_renderJobDrop(_job,"the save");return;}window.open(imageUrl,"_blank");});
    });
    var portraitBtn=mkBtn("⧉ Portrait","Use this scene as character portrait");
    portraitBtn.addEventListener("click",function(){
      if(!imageUrl){showToast("Image not ready yet.");return;}
      if(!_renderJobLive(_job)){showToast("This scene belongs to "+(_job.campName||"another campaign")+", which is no longer loaded — the portrait was not changed.");return;}/* #440 */
      var portraitTarget=worldState.character;
      portraitBtn.textContent="Saving…";portraitBtn.disabled=true;
      fetch(imageUrl).then(function(r){if(r.ok===false)throw new Error("the image could not be fetched (HTTP "+r.status+")");/* audit 2026-11-19, C6 */return r.blob();}).then(function(blob){
        var fr=new FileReader();
        fr.onload=function(e2){compressPortrait(e2.target.result,function(compressed){
          portraitBtn.textContent="⧉ Portrait";portraitBtn.disabled=false;
          if(!compressed)return;/* C6: refused and said by compressPortrait */
          if(!_renderJobLive(_job)||worldState.character!==portraitTarget){var why="The campaign or selected character changed — the portrait was not changed.";console.warn("[render] "+why);showToast(why);return;}
          portraitTarget.portrait=compressed;storageAdapter.markPortraitDirty();saveAll();showToast("Portrait updated!");
        });};
        fr.readAsDataURL(blob);
      }).catch(function(){portraitBtn.textContent="⧉ Portrait";portraitBtn.disabled=false;showToast("Could not save portrait.");});
    });
    var promptBtn=mkBtn("¶ Prompt","View / hide the image prompt");
    promptBtn.addEventListener("click",function(){
      promptShown=!promptShown;
      promptDiv.style.display=promptShown?"block":"none";
      promptBtn.style.borderColor=promptShown?"var(--acc)":"var(--brd)";
      promptBtn.style.color=promptShown?"var(--acc)":"var(--t1)";
    });
    var closeBtn=mkBtn("× Close","Remove this image");
    closeBtn.addEventListener("click",function(){div.remove();});
    /* #875 (owner 2026-12-14): the engine is chosen here too. The select sets the global setting (renderEngineChoose,
       helpers.js) and paints nothing; Re-render paints THIS picture's turn again on the engine now chosen, as a new
       picture under this one, so the two can be compared. It costs an image, so it is the player's click. */
    var _reTurn=(ctx&&typeof ctx.turn==="number")?ctx.turn:worldState.turn;
    var engineSel=document.createElement("select");engineSel.className="render-engine";engineSel.title="Render engine (also sets the one in Render Options)";engineSel.setAttribute("aria-label","Render engine");
    engineSel.style.cssText="height:26px;padding:0 6px;font-size:11px;font-family:var(--font);background:var(--bg2);border:1px solid var(--brd);border-radius:4px;color:var(--t1);cursor:pointer;max-width:170px;min-width:0;";
    engineSel.innerHTML=renderEngineOptionsHtml(RENDER_MODELS,renderModel);
    engineSel.addEventListener("change",function(){var m=renderEngineChoose(engineSel.value);showToast("Render engine: "+m.label);});
    var reBtn=mkBtn("\u21BB Re-render","Paint this scene again with the engine chosen here");
    reBtn.addEventListener("click",function(){
      if(_rendering){showToast("A render is already under way.");return;}
      if(!_renderJobLive(_job)){showToast("This scene belongs to "+(_job.campName||"another campaign")+", which is no longer loaded \u2014 nothing was rendered.");return;}
      doRender({turn:_reTurn});
    });
    toolbar.style.flexWrap="wrap";
    toolbar.appendChild(saveBtn);toolbar.appendChild(portraitBtn);toolbar.appendChild(promptBtn);toolbar.appendChild(engineSel);toolbar.appendChild(reBtn);toolbar.appendChild(closeBtn);
    div.appendChild(toolbar);

    if(falAvailable()){
      var imgStatus=document.createElement("div");
      imgStatus.style.cssText="font-size:12px;color:var(--t2);font-style:italic;padding:16px 0;text-align:center;";
      var mdlCfg=RENDER_MODELS[0],mi2;for(mi2=0;mi2<RENDER_MODELS.length;mi2++){if(RENDER_MODELS[mi2].id===renderModel){mdlCfg=RENDER_MODELS[mi2];break;}}
      imgStatus.textContent=renderStatusText(mdlCfg,null,false,false);/* the model is named from the first frame (owner call 2026-09-03) */
      div.appendChild(imgStatus);
      try{
        /* #165: seed selection is table-driven (multiSeed on the img2img entry) — Nano AND Grok
           gather the party now; single-reference models get the player only. */
        var isMulti=!!(mdlCfg.img2img&&mdlCfg.img2img.multiSeed);
        var sc=collectRenderSeeds(mdlCfg,c,party);
        var seeds=sc.urls;
        var usingI2I=!!(seeds.length&&mdlCfg.img2img);
        /* #165: say the truth about what seeded — "portrait-seeded" alone read as "everyone's
           portrait" and the player reasonably expected companion likeness from a single-ref model.
           #166: an over-cap member is named as described-only right in the status. */
        imgStatus.textContent=renderStatusText(mdlCfg,sc,isMulti,usingI2I);/* one builder, every seed case names the model (helpers.js) */
        var falEndpoint=usingI2I?mdlCfg.img2img.endpoint:mdlCfg.id;
        var falPrompt=withImgStyle(resp);
        // Edit/compositor models (Nano, Grok) cling to the reference portraits' posed, front-facing
        // headshot framing (the "school-portrait" stiffness). Tell them the references are
        // likeness-only so the written scene controls posture and activity. Scene-render only; portrait paths stay posed.
        // #166: and NAME each numbered reference — three anonymous refs against four described
        // characters made Grok guess, and Daeris's likeness averaged away.
        if(isMulti&&seeds.length)falPrompt+=" IMPORTANT: the supplied reference image(s) define each character's facial likeness, colouring and costume ONLY — do NOT copy their frontal, posed headshot framing or stance. Follow each character's WRITTEN posture, activity and orientation exactly, including stillness."+buildSeedLegend(sc.names,sc.omitted);
        else if(sc.textOnly)falPrompt+=" "+renderBodyCount(party.length+1)+".";/* #667: the #208 ① count reaches the text-only party render too (an engine with no partyRefs paints a party from text alone) */
        var falBody=usingI2I?mdlCfg.img2img.body(falPrompt,seeds,img2imgStrength(mdlCfg)):mdlCfg.body(falPrompt);
        // Elapsed-seconds heartbeat (owner call 2026-08-31, the Seedream hang): a frozen status
        // line reads as broken long before it reads as slow — a ticking counter is what tells
        // the player the app is alive. Cleared EXPLICITLY before any terminal text is written
        // (the interval would otherwise overwrite the error a second later); the success path's
        // imgStatus.remove() is covered by the isConnected self-stop.
        var _rTick=elapsedTicker(imgStatus,imgStatus.textContent,{text:true});/* #356: THE elapsed ticker (the 2026-08-31 heartbeat, now shared) */
        var falData;
        if(mdlCfg.slow){
          // #293: slow engines ride the queue lane — the status callback rewrites the ticker's
          // base text with REAL state (queue position / rendering); elapsed seconds keep ticking.
          var _rBase0=_rTick.base();
          falData=await falQueueRender(falEndpoint,falBody,function(st){_rTick.set(_rBase0+" — "+st);});
        }else{
          var _ex=(typeof renderAllowanceExhausted==="function")?renderAllowanceExhausted():null;if(_ex){_rTick.stop();throw new Error("Your "+_ex.cap+" included images this week are used up"+(_ex.resetsAt?" \u2014 the next frees up "+new Date(_ex.resetsAt).toLocaleDateString():"")+". Add your own fal.ai key to keep rendering at your own cost.");}/* #381 */
          var falRes=await falFetch(falEndpoint,falBody);/* §3.7: own key direct, or the server's key via /api/render */
          if(!falRes.ok){_rTick.stop();throw new Error(falErrorMsg(falRes.status,await falRes.text().catch(function(){return "";})));}/* #163b: surface fal's own complaint */
          falData=await falRes.json();
        }
        _rTick.stop();
        if(!_renderJobLive(_job)){div.remove();_renderJobDrop(_job,"the image");return;}/* #440: the campaign changed while the image rendered */
        if(falData.images&&falData.images[0]&&falData.images[0].url){
          imageUrl=falData.images[0].url;
          imgStatus.remove();
          var img=document.createElement("img");img.src=imageUrl;
          img.style.cssText="width:100%;border-radius:4px;display:block;";
          img.alt="Scene illustration";div.appendChild(img);sceneImg=img;
        }else{imgStatus.textContent="No image returned.";}
      }catch(fe){if(typeof _rTick!=="undefined")_rTick.stop();
        if(/included images this week/.test(fe.message)){/* #381: the graceful way on — say it plainly and open the door to their own key */
          imgStatus.innerHTML=escHtml(fe.message)+" <button type='button' class='ib' id='rd-byok' style='margin-left:6px;'>Add your fal.ai key\u2026</button>";
          var _bk=document.getElementById("rd-byok");if(_bk)_bk.addEventListener("click",function(){if(typeof showRenderOptionsModal==="function")showRenderOptionsModal();});
        }else imgStatus.textContent="Image error: "+fe.message;}
    }else{
      // No fal key — show the prompt text and a hint
      promptShown=true;promptDiv.style.display="block";
      promptBtn.style.borderColor="var(--acc)";promptBtn.style.color="var(--acc)";
      var hint=document.createElement("div");
      hint.style.cssText="font-size:11px;color:var(--t2);font-style:italic;margin-top:2px;";
      hint.textContent="Sign in (File → Account…) or set a fal.ai key (File → Render Options…) to generate images.";
      div.appendChild(hint);
    }
  }catch(e){if(th&&th.parentNode)th.remove();addMsg("system","Render failed: "+e.message);}/* audit E13: th may be undefined if the throw came from addMsg itself */
  finally{_rendering=false;}/* audit E13: the ONE clear, on every exit */
}
/* audit 2026-11-19, U2: the Rest BUTTON has its own door. restSpells is also what the reply's [REST:long] calls, inside
   the turn; pressed mid-turn the button healed, rolled the clock and took a checkpoint of half a turn, and the reply's
   own rest then rolled to the next dawn — a day lost. Only the button is gated. */
function restFromButton(){
  if(typeof busy!=="undefined"&&busy){if(typeof showToast==="function")showToast("Finish the current turn first — then rest.");return;}
  restSpells();
}
function restSpells(fromTag){
  itemRegistryRest(worldState);
  if(!worldState)return 0;
  var _landed=(typeof landOwedLevels==="function")?landOwedLevels():0;/* #349: levels land FIRST, so the heal and the mana refill below fill to the NEW maximums */
  if(typeof restHealFull==="function")restHealFull();/* #300: a long rest heals the party to full — the one site, both paths */
  if(typeof restClearPartyOwnSpellConditions==="function"){var _rsFaded=restClearPartyOwnSpellConditions();if(_rsFaded.length&&typeof showToast==="function")showToast("Faded over the rest: "+_rsFaded.join(", "));}/* #644/#649: both paths, the whole living party — the [REST:long] handler sweeps first and names them in its receipt */
  // #89 note: the spell-restore is GUARDED per-list rather than gating the whole function — the
  // old early return meant a spell-less character's (a Warrior's) Rest did NOTHING at all, which
  // matters now that resting also moves the clock.
  var i;
  if(worldState.character.spells){for(i=0;i<worldState.character.spells.length;i++){if(worldState.character.spells[i].lvl>0)worldState.character.spells[i].used=false;}}
  if(typeof abilitiesRestoreParty==="function"){var _abBack=abilitiesRestoreParty("long");if(_abBack.length&&typeof showToast==="function")showToast("Ready again: "+_abBack.join(", "));}/* #751: a night's rest brings back every limited ability use, party-wide — the one site, both rest paths */
  worldState.character.mana=manaMax(worldState.character);/* #110: rest is the ONE refill — the pool tops up here and nowhere else */
  // Also restore party companions' expended spells (audit E84) — a rest is party-wide.
  var pj,ps,_rsParty=livingPartyCompanions();/* user ruling 2026-07-16 (AUDIT_FABLE_07_16 #6): dead companions get NOTHING — no rest slots, no mana */
  for(pj=0;pj<_rsParty.length;pj++){var _pn=_rsParty[pj];if(_pn.charSheet.spells){for(ps=0;ps<_pn.charSheet.spells.length;ps++){if(_pn.charSheet.spells[ps].lvl>0)_pn.charSheet.spells[ps].used=false;}}
    _pn.charSheet.mana=manaMax(_pn.charSheet);/* #110: each pool refills from its own sheet */}
  // #89 (v1.433): an overnight rest rolls the campaign clock forward to DAWN of the next day
  // (the Day boundary IS dawn — ratified 2026-07-23; see clockSleepRoll). This is the ONE roll
  // site for both rest paths: the topbar Rest button calls here directly, and the GM's
  // [REST:long] tag handler calls restSpells() — so neither path can double-roll. The same
  // response's [TIME_ADVANCE:] tags are absorbed by the tag handler (the 28h-sleep guard).
  var _sleepMode=(typeof clockSleepMode==="function")?clockSleepMode():"dawn";/* #346: read BEFORE the roll — daylight rests sleep eight hours, evening rests roll to dawn */
  var _slept=(typeof clockSleepRoll==="function")?clockSleepRoll():0;
  if(typeof updateSpPanel==="function")updateSpPanel();/* typeof: the headless engine harness has no panels */
  saveCore();
  if(typeof showToast==="function")showToast((_slept?((_sleepMode==="fixed"?"Rested eight hours — ":"Rested until dawn — ")+clockFmt()+". Healed, mana restored."):"Healed, mana restored.")+(_landed?" "+_landed+" level"+(_landed>1?"s":"")+" claimed.":""));
  if(!fromTag&&typeof takeCheckpoint==="function")takeCheckpoint("rest");/* #300: the button path takes the camp now; the tag path queued it for commit */
  return _slept;
}
// #300 — the camp. Capture (state.js), then persist to BOTH transports: IndexedDB (the offline copy) and
// the server slot (PUT /api/campaigns/:id/checkpoint). Never localStorage. Fallen multiplayer PCs rejoin here.
function takeCheckpoint(reason){
  if(!worldState||campaignEnded())return null;
  var snap=checkpointCapture(reason);if(!snap)return null;
  var id=worldState.campId||"local";
  if(typeof idbPutCheckpoint==="function")idbPutCheckpoint(id,snap).catch(function(e){console.warn("[checkpoint] IndexedDB copy failed:",e&&e.message);});
  if(typeof storageAdapter!=="undefined"&&storageAdapter.putCheckpoint)storageAdapter.putCheckpoint(id,snap);
  if(typeof showToast==="function")showToast("⛺ Camp saved — "+(snap.location||"here")+" (turn "+snap.turn+")");
  if(typeof mpRejoinFallen==="function")mpRejoinFallen();
  return snap;
}
// #300 — after a reload the in-memory camp is gone: refill it from IndexedDB, else the server.
function restoreCheckpointHolder(){
  if(!worldState||checkpointHeld())return;
  var id=worldState.campId||"local";
  /* audit D1: checkpointHold now REFUSES a foreign or newer-build camp (returns false, warns) — a refused local camp falls
     through to the server copy instead of logging a restore that did not happen. */
  var fromServer=function(){if(typeof storageAdapter!=="undefined"&&storageAdapter.getCheckpoint)storageAdapter.getCheckpoint(id,function(err,snap){if(!err&&snap&&snap.ws){if(checkpointHold(snap))console.log("[checkpoint] camp restored from the server (turn "+snap.turn+")");else console.warn("[checkpoint] the server camp was refused for this campaign — no camp on file until the next rest");}});};
  if(typeof idbGetCheckpoint==="function")idbGetCheckpoint(id).then(function(snap){if(snap&&snap.ws){if(checkpointHold(snap))console.log("[checkpoint] camp restored from IndexedDB (turn "+snap.turn+")");else fromServer();}else fromServer();}).catch(fromServer);
  else fromServer();
}
// #300 — a true death resolves here, at commit. Three respawns per campaign; the fourth ends it.
function resolvePlayerDeath(){
  var dp=worldState&&worldState.deathPending;if(!dp)return null;
  var cause=dp.cause||"slain",c=worldState.character;
  if((worldState.respawns||0)>=RESPAWNS_PER_CAMPAIGN){
    worldState.ended={turn:worldState.turn,cause:cause,at:Date.now(),deaths:(worldState.respawns||0)+1};
    delete worldState.deathPending;delete worldState.downed;worldState.combat=null;
    if(typeof fileCoreMemory==="function"&&c)fileCoreMemory("death",c.name,c.name+" died the final time — "+cause+".");
    worldState.denouementOwed=true;/* #301: no escort, no question — the GM writes the campaign's denouement */
    if(typeof saveAll==="function")saveAll();
    if(typeof document!=="undefined"&&typeof campaignDenouement==="function")whenTurnSettles("the campaign's ending",campaignDenouement);
    else if(typeof showCampaignEndedModal==="function")showCampaignEndedModal(cause);
    if(typeof carNotify==="function")carNotify("info","You have died for the last time. This story is complete.");/* audit 2026-11-19, V9: "ended" is no kind the loop knows — the driver was told nothing */
    return {action:"ended"};
  }
  var snap=checkpointHeld();
  if(!snap){console.warn("[death] no camp on file — nowhere to wake; the death stands until a camp exists (#300)");if(typeof showToast==="function")showToast("☠ No camp on file — nowhere to wake");return {action:"no-camp"};}
  /* #301: the escort walk sits between the death and the camp. Death arrives (a silent engine send),
     the player asks their one question, Death answers, the player walks back or onward. */
  deathSceneBegin(cause);
  return {action:"escort"};
}
function deathSceneBegin(cause){
  worldState.deathScene={stage:"arrive",cause:cause||"slain",walk:(worldState.respawns||0)+1,startTurn:worldState.turn,answer:null};
  delete worldState.deathPending;delete worldState.downed;worldState.combat=null;
  if(typeof saveAll==="function")saveAll();
  if(typeof carNotify==="function")carNotify("info","Death has come for you.");
  worldState.deathScene.arrivalOwed=true;/* review of a7236262 (finding 9): owed ON THE SAVE until the arrival commits — a step that gave up, or a reload before it ran, is re-armed at load (deathArrivalRearm) */
  if(typeof document!=="undefined"&&typeof sendAction==="function")whenTurnSettles("Death's arrival",deathArrivalSend);
}
function deathArrivalSend(){if(worldState&&worldState.deathScene&&worldState.deathScene.arrivalOwed)sendAction(deathArrivalDirective(),{silent:true,deathArrival:true});}
function deathArrivalRearm(){var ds=worldState&&worldState.deathScene;if(!ds||!ds.arrivalOwed)return;
  if(ds.stage!=="arrive"&&ds.stage!=="question"){delete ds.arrivalOwed;return;}/* audit 2026-11-19, C16 (its review): the walk has moved past the arrival (the question is asked or spent) — a reload must not send Death's arrival into the middle of it */
  if(typeof document!=="undefined")whenTurnSettles("Death's arrival",deathArrivalSend);}
/* audit 2026-11-19, U1 — WHAT A COMMIT SCHEDULES RUNS ONCE THE TURN HAS LET GO. Death's arrival and the campaign's final
   denouement are scheduled from INSIDE the commit, while `busy` is true, and both begin by returning when `busy` is set.
   They were scheduled with setTimeout(…,0): once the turn went on to await the map and item requests (#766, #771, #776)
   the timer fired during a network wait and was dropped without a word — the death stage had already advanced, so the
   player's next line was taken as their question to a Death who never appeared; after the last death no ending showed
   until a reload. The step now waits until nothing holds `busy`, runs once, is dropped (said) if another campaign was
   opened meanwhile, and is said — never dropped in silence — if the turn has not let go after AFTER_TURN_MAX_MS. */
/* Review of a7236262: (7) the give-up is counted in polls actually run, never wall-clock time (a phone asleep with its
   timers suspended came back "5 minutes late" and dropped the step it was about to run); (8) while a step is owed the
   player's own send waits (turnSettleOwed, asked by sendAction) — the input opens the moment `busy` clears, a poll before
   the step runs, and a line sent in that gap was taken as Death's question before Death had arrived. */
var _turnSettleOwed=0;
function turnSettleOwed(){return _turnSettleOwed>0;}
function whenTurnSettles(what,fn){
  var mark=(typeof campaignMark==="function")?campaignMark():null,ticks=0;_turnSettleOwed++;
  (function tick(){
    setTimeout(function(){
      if(typeof busy!=="undefined"&&busy){
        if(++ticks*AFTER_TURN_POLL_MS>AFTER_TURN_MAX_MS){_turnSettleOwed--;console.error("[turn] "+what+" never ran — the turn before it did not finish within "+Math.round(AFTER_TURN_MAX_MS/1000)+" s (audit U1)");if(typeof showToast==="function")showToast("⚠ "+what+" could not start — the turn before it never finished. Reload to continue.");return;}
        tick();return;}
      _turnSettleOwed--;
      if(mark&&typeof campaignStill==="function"&&!campaignStill(mark,what))return;
      fn();
    },AFTER_TURN_POLL_MS);
  })();
}
function deathArrivalDirective(){
  var ds=worldState.deathScene||{},c=worldState.character,d=worldState.deaths||[],i,prior=[];
  for(i=0;i<d.length;i++)prior.push("t"+d[i].turn+" — "+(d[i].cause||"slain"));
  var walk=ds.walk||1,last=walk>=RESPAWNS_PER_CAMPAIGN;
  var cp=worldState.checkpoint||{};
  return "[ENGINE — DEATH ARRIVES (not a player action): "+c.name+" has just died ("+(ds.cause||"slain")+"). Narrate Death's arrival in the scene as it stands — the body, the quiet, then Death, in the voice described in the DEATH SCENE block. Death states the terms plainly, in voice: it will walk "+c.name+" back to the last camp ("+(cp.location||"the last camp")+") or onward, and on the way "+c.name+" may ask ONE question — one — and Death will answer with what the world already knows. "
    +(prior.length?"Death remembers the earlier walks ("+prior.join("; ")+") and says so, briefly. ":"This is their first walk together; Death has never walked "+c.name+" before. ")
    +(last?"This is the LAST walk Death will offer — say so plainly: the next death is the end. ":"This is walk "+walk+" of "+RESPAWNS_PER_CAMPAIGN+"; do not call it the last. ")
    +"End on Death waiting for the question. No tags, no options, no clock.]";
}
// The scene's turn boundary: after the arrival commits the next player line is the question; after the
// answer commits (the DEATH_ANSWER handler moved the stage to choose) the engine offers the two buttons.
function deathSceneAdvance(afterStage){
  var ds=worldState&&worldState.deathScene;if(!ds)return;
  if(afterStage==="arrive"&&ds.stage==="arrive")ds.stage="question";
  else if(afterStage==="answer"&&ds.stage==="answer"){ds.stage="choose";if(!ds.answer)ds.answer=null;}
}
function deathSceneChoose(choice){
  var ds=worldState&&worldState.deathScene;if(!ds)return null;
  if(choice==="onward")return {action:"confirm"};
  if(choice!=="back")return null;
  var gift=ds.answer||null,cause=ds.cause||"slain";
  var snap=checkpointHeld();if(!snap)return {action:"no-camp"};
  var r=checkpointRestore(snap,{cause:cause});
  /* Audit D2: a refused restore leaves the LIVE campaign untouched (checkpointRestore no longer
     blanks the session log or long-term memory on its way out), so this path must change nothing
     either: the death scene STAYS — the player is standing with Death and can still walk onward —
     nothing is saved, nothing is synced, and the reason reaches the player, not just the console.
     The deletion of worldState.deathScene used to happen BEFORE the restore, so a refusal stranded
     the player with no scene and no respawn. */
  if(!r.ok){
    console.warn("[death] the walk back was refused: "+r.reason);
    if(typeof showToast==="function")showToast("☠ Couldn't wake you at the camp — "+r.reason+". Nothing was changed; you can still walk onward.");
    return {action:"failed",reason:r.reason};
  }
  delete worldState.deathScene;
  if(gift){/* MANDATORY CANON, filed on the RESTORED world — memory came back from camp, so this lands after */
    if(typeof fileLore==="function")fileLore("Death's answer (walk "+r.respawn+"): "+gift);
    if(typeof fileCoreMemory==="function")fileCoreMemory("death-gift",worldState.character.name,"On the walk back from death, "+worldState.character.name+" asked one question and Death answered: \""+gift+"\"");
    if(worldState.respawnNote)worldState.respawnNote.gift=gift;
  }
  if(typeof saveAll==="function")saveAll();
  /* audit E15: the respawn state is already committed at this point — a repaint failure must not take
     the walk back with it, but it must not be invisible either (the story pane or the HUD is now stale). */
  if(typeof rebuildNarrativeFromTranscript==="function"){try{rebuildNarrativeFromTranscript(20,true);}catch(e){console.warn("[death] the story pane could not be rebuilt after the respawn — it may show the pre-death tail until reload: "+((e&&e.message)||e));}}/* #206b: was (true) — a boolean count painted exactly ONE entry after a respawn */
  if(typeof syncUI==="function"){try{syncUI();}catch(e){console.warn("[death] the panels could not be repainted after the respawn — HP/place/party may read stale until the next turn: "+((e&&e.message)||e));}}
  if(typeof showRespawnModal==="function")showRespawnModal(r,cause);
  if(typeof carNotify==="function")carNotify("info","You wake again at "+r.camp+". Respawn "+r.respawn+" of "+RESPAWNS_PER_CAMPAIGN+".");/* V9 */
  return {action:"respawn",turn:r.turn,camp:r.camp};
}
function deathSceneOnwardConfirm(){
  var ds=worldState&&worldState.deathScene;var cause=(ds&&ds.cause)||"slain";
  delete worldState.deathScene;
  worldState.ended={turn:worldState.turn,cause:cause+" — and walked onward with Death",at:Date.now(),deaths:(worldState.respawns||0)+1,onward:true};
  worldState.denouementOwed=true;
  if(typeof fileCoreMemory==="function")fileCoreMemory("death",worldState.character.name,worldState.character.name+" died — "+cause+" — and walked onward with Death.");
  if(typeof saveAll==="function")saveAll();
  if(typeof document!=="undefined"&&typeof campaignDenouement==="function")whenTurnSettles("the campaign's ending",campaignDenouement);
  return {action:"ended"};
}
// #301: the denouement — asked of the GM (a plain sysOverride call, no history), filed as the campaign's last
// GM entry and its final chapter. Owed until it lands: a failed call leaves denouementOwed set and boot retries.
async function campaignDenouement(){
  if(!worldState||!worldState.denouementOwed||busy)return;
  busy=true;
  try{
    var text=await callGM(buildDenouementPrompt(),denouementSys(),1500,null,{kind:"other",noHistory:true});/* #325: the living-hero variant when the spine ended the tale */
    text=fileDenouement(String(text||"").trim());
    if(typeof addMsg==="function"){var _df=denouementFrame(text);addMsg("narrator",_df.html,_df.opts);}
    if(typeof showCampaignEndedModal==="function")showCampaignEndedModal(worldState.ended&&worldState.ended.cause);
  }catch(e){console.warn("[denouement] not written yet — will retry at next boot:",e&&e.message);if(typeof showToast==="function")showToast("The denouement could not be written yet — it will be tried again next time");}
  finally{busy=false;}
}
// #325: the player's answer to the offered ending. "write" closes the campaign exactly like the fourth
// death (ended + denouementOwed → campaignDenouement writes the epilogue from the record, the living-
// hero variant); "play" snoozes the offer for ENDING_REOFFER_TURNS. Pure over state; the DOM modal calls it.
function endingDecide(choice,closing){
  if(!worldState||!worldState.spineComplete||(typeof campaignEnded==="function"&&campaignEnded()))return null;
  if(choice==="write"){
    worldState.ended={turn:worldState.turn,cause:"the tale is told",at:Date.now(),spine:true,deaths:(worldState.respawns||0)};
    worldState.denouementOwed=true;worldState.lastActions=null;
    if(typeof saveAll==="function")saveAll();
    if(typeof document!=="undefined"&&typeof campaignDenouement==="function")whenTurnSettles("the campaign's ending",campaignDenouement);
    return {action:"ended"};
  }
  worldState.spineComplete.snoozedUntil=worldState.turn+((typeof ENDING_REOFFER_TURNS==="number")?ENDING_REOFFER_TURNS:15);
  var _cl=String(closing||"").trim().slice(0,160);if(_cl)worldState.spineComplete.closing=_cl;/* #367: the smallest fourth act — one line the two authors agreed on, held beside the stamp */
  if(typeof saveAll==="function")saveAll();
  return {action:"play"};
}
/* Field 2026-09-11 (owner: "No render button, no voice replay button on the denouement"): the closing chapter was
   added to the log with none of the options a GM turn carries, so addMsg built neither button — while the reload
   path (ui-boot.js) rebuilds the same transcript entry WITH them. One frame shape for both: the story's own
   paragraph renderer, the replay text, the turn (the live render path composes from world state, so a Render here
   paints the ending's place and party like the topbar button) and the clock stamp. Pure; the DOM call is one line. */
function denouementFrame(text){
  var t=denouementSplit(text).prose;
  return {html:"<p>"+escProse(t)+"</p>",opts:{replayText:t,turn:worldState?worldState.turn:null,ck:(typeof clockNow==="function")?clockNow():null}};
}
function fileDenouement(text){
  if(!worldState)return;
  var parts=denouementSplit(text),t=parts.prose;if(!t)throw new Error("The ending contained no prose; the denouement is still owed");
  var paras=t.split(/\n\s*\n/),complete=endingRecordComplete(parts.record),record=complete?parts.record:String(paras[paras.length-1]||"").trim();
  if(!complete)console.warn("[denouement] "+(parts.record?"RECORD has no complete sentence ending":"no RECORD line")+" — the closing paragraph is attributed to its hero");
  record=endingMomentText(worldState.character&&worldState.character.name,record,endingPeople(worldState));
  if(typeof logTranscript==="function")logTranscript("gm",t,t,undefined,{denouement:true});
  if(typeof stampCampaignFates==="function")stampCampaignFates(t,record);/* #6 G1: the fates ride the sheets into the library */
  if(memory){if(!memory.chapters)memory.chapters=[];memory.chapters.push({turn:worldState.turn,summary:"DENOUEMENT: "+t.slice(0,600)});}
  /* #367: the closing paragraph names what the tale changed in the hero — filed as a defining moment, so a legacy hero carries it into the next campaign */
  if(record&&typeof fileCoreMemory==="function")fileCoreMemory("ending",worldState.character&&worldState.character.name,record);
  delete worldState.denouementOwed;
  if(!worldState.ended)worldState.ended={turn:worldState.turn,cause:"the story closed",at:Date.now()};
  if(typeof saveAll==="function")saveAll();
  /* #394: the keepsake makes itself. The Mementos card promises "a keepsake stays with you even after its campaign is
     gone", but the story save was a menu item nobody reaches at the end (The Long Walk: finished, nothing on the home
     page). Signed in → save the story now; signed out → nothing, the menu item remains. */
  if(typeof saveNarrativeMemento==="function"&&typeof storageAdapter!=="undefined"&&storageAdapter&&typeof storageAdapter.hasToken==="function"&&storageAdapter.hasToken())saveNarrativeMemento();
  return t;
}
// #300 multiplayer — death is personal. A fallen PC companion is parked with its sheet; the party
// continues; at the next camp they rejoin whole.
function mpFallPC(name,cause){
  var n=wsNpcByName(name);if(!n||!n.charSheet)return false;
  if(!worldState.mpFallen)worldState.mpFallen=[];
  worldState.mpFallen.push({name:n.name,sheet:JSON.parse(JSON.stringify(n.charSheet)),turn:worldState.turn,cause:cause||""});
  n.dead=worldState.turn;n.status="dead";if(memory.npcs&&memory.npcs[n.name])memory.npcs[n.name].dead=worldState.turn;
  if(typeof showToast==="function")showToast("☠ "+n.name+" has fallen — they rejoin at the next camp");
  return true;
}
function mpRejoinFallen(){
  var f=worldState&&worldState.mpFallen;if(!f||!f.length)return 0;var k=0;
  while(f.length){var rec=f.shift();var n=wsNpcByName(rec.name);if(!n)continue;
    delete n.dead;n.status="alive";if(n.charSheet)voicePinsMirror(rec.sheet,n.charSheet);/* #543 */n.charSheet=rec.sheet;n.charSheet.hp=n.charSheet.maxHp;
    if(memory.npcs&&memory.npcs[n.name])delete memory.npcs[n.name].dead;
    if(typeof fileCoreMemory==="function")fileCoreMemory("death",n.name,n.name+" fell"+(rec.cause?" to "+rec.cause:"")+" and returned to the party at camp.");k++;}
  delete worldState.mpFallen;
  if(k&&typeof showToast==="function")showToast("⛺ "+k+" fallen companion"+(k>1?"s":"")+" rejoin at camp");
  return k;
}
function initAbilities(){
  if(!worldState)return;var c=worldState.character;
  if(!c.abilities||!c.abilities.length){
    var abs=[],i,anc=null;for(i=0;i<ANCS.length;i++){if(ANCS[i].nm===c.ancestry||ANCS[i].id===c.ancestry){anc=ANCS[i];break;}}
    if(anc&&anc.subraces&&c.subrace){for(i=0;i<anc.subraces.length;i++){if(anc.subraces[i].id===c.subrace){var rlbl2=c.ancestry==="Half-Blood"?"[Racial] One parent trait":"[Racial] "+anc.subraces[i].nm;var rdesc2=anc.subraces[i].desc;if(c.heritageVariant&&anc.subraces[i].lineages){var rlk2;for(rlk2=0;rlk2<anc.subraces[i].lineages.length;rlk2++){if(anc.subraces[i].lineages[rlk2].id===c.heritageVariant){rdesc2=anc.subraces[i].lineages[rlk2].desc;break;}}}abs.push({nm:rlbl2,ds:rdesc2,gained:0});break;}}}
    var st=(classDef(c.cls)||{}).abilities||[];for(i=0;i<st.length;i++)abs.push({nm:st[i].nm,ds:st[i].ds,gained:0});/* C6 ② */
    c.abilities=abs;}
  updateAbPanel(false);
}
// #101: THE spell-grant — appends what's missing from a list, deduped by capBaseName so a
// legacy parenthetical label ("Fire Bolt (d10 fire, 120ft)") and its bare twin ("Fire Bolt")
// are the same spell. Existing entries (and their used flags) are never touched.
function grantSpellsFromList(c,list,lvl){
  if(!list||!list.length)return;
  if(!c.spells)c.spells=[];
  var i,have=keyedDict(),_mxB=manaMax(c);/* #110b: the pool grows with the max */
  for(i=0;i<c.spells.length;i++)have[capBaseName(c.spells[i].nm)]=1;
  for(i=0;i<list.length;i++){
    var b=capBaseName(list[i]);
    if(!have[b]){c.spells.push({nm:list[i],lvl:lvl,used:false});have[b]=1;}
  }
  manaGrowWithMax(c,_mxB);
}
function initSpells(){
  if(!worldState)return;var c=worldState.character;
  if(!c.spells||!c.spells.length){
    var src=SPELLS[c.cls]||(c.archetype?ARCH_SPELLS[c.archetype]:null);
    if(src){var sl,maxSlot=c.level>=5?3:c.level>=3?2:1;grantSpellsFromList(c,src.cantrips,0);for(sl=1;sl<=maxSlot;sl++)grantSpellsFromList(c,src[sl],sl);}}
  updateSpPanel();
}
// #50a (v1.274, user-ratified "allow both directions, loud"): the sync audit may now emit item
// CORRECTIONS — the missed-consumption class (4 blasting charges surviving their own detonation)
// and the missed-pickup class (the P3-F4 oilcloth bundle) were permanently unrepairable under the
// old blanket prohibition. Anti-double-spend is prompt-side (correct DISCREPANCIES only — the
// sheet shown to the GM is current truth) + the loud engine-side trail: syncCharSheet diffs every
// inventory around applyMuts and toasts each correction, so a wrong one is visible and revertable
// via the Sync modal. XP/HP/GOLD stay forbidden — the audit has no discrepancy basis for those.
function buildSheetSyncPrompt(companions){
  var compLine=companions.length?"Party members to also audit: "+companions.join(", ")+". For each use COMPANION_ prefixed tags: [COMPANION_RELATIONSHIP_BOND:Name|entity|durable bond] [COMPANION_RELATIONSHIP_DYNAMIC:Name|entity|current dynamic] and their axis-specific REMOVED forms; [COMPANION_CONDITION:Name|cond|dur] [COMPANION_CONDITION_REMOVED:Name|cond] [COMPANION_ALIGNMENT:Name|law+1] [COMPANION_ITEM_GAINED:Name|item] [COMPANION_ITEM_LOST:Name|item].":"";
  return "[GM SHEET SYNC — internal, not a player action] Audit ALL character sheets against events in this session. "
    +"Emit ONLY state tags — zero prose, zero narration, zero 'You could' line. "
    +"For the player — allowed tags: [RELATIONSHIP_BOND:entity|durable bond] [RELATIONSHIP_DYNAMIC:entity|current dynamic] and their axis-specific REMOVED forms; [CONDITION:name|duration] [CONDITION_REMOVED:name] "
    +"[NPC:name|status|relation] [QUEST:title|status] [ALIGNMENT:law+1] (or law-1/good+1/good-1) [ITEM_GAINED:name] [ITEM_LOST:name]. "
    +compLine+" "
    +"ITEM tags are DISCREPANCY CORRECTIONS ONLY, and finding item discrepancies is a core duty of this audit: go item by item — emit [ITEM_LOST:] for anything the story shows spent, sold, or taken that the sheet still lists, and [ITEM_GAINED:] for anything the story clearly shows acquired that is MISSING from the sheet (a story-established item absent from the sheet is exactly the error you exist to repair — repair it). The prohibition runs ONE way only: never re-emit a gain or loss the sheet ALREADY reflects, because that double-applies it. "
    +"Close a quest ONLY if this session's events unambiguously show it finished — never on inference or partial progress; a legitimate close carries its rewards as normal. "/* P4-F1 resolution (user: keep) — sync closes pay like any close, this line guards the hallucinated-close edge */
    +"Do NOT emit XP, HP, or GOLD tags — those are tracked turn-by-turn. "
    +"Only emit tags for things that have actually changed or are genuinely missing. "
    +"If nothing needs updating, reply with a single period only.";
}
// #229 (owner request 2026-08-24): the Suggest-completion review prompt — PURE and engine-tested
// (the buildSheetSyncPrompt precedent). Enumerates ONE quest with per-objective checked state so
// the GM judges strictly against committed story; the response routes through applyMuts (the one
// parser — [QUEST_STEP:]/[QUEST:completed]/reward tags land exactly like any turn's), and the
// surviving prose is the explanation the decisions modal renders. Returns null for a title that
// is not a live ACTIVE quest.
function buildQuestSuggestPrompt(title){
  if(!worldState||!worldState.questLog)return null;
  var q=null,i;for(i=0;i<worldState.questLog.length;i++){if(worldState.questLog[i].title===title&&worldState.questLog[i].status==="active"){q=worldState.questLog[i];break;}}
  if(!q)return null;
  var objLines="";var oj;var obs=q.objectives||[];
  for(oj=0;oj<obs.length;oj++){objLines+="  ["+(obs[oj].done?"x":" ")+"] "+obs[oj].text+(obs[oj].optional?" (optional)":"")+"\n";}
  if(!objLines)objLines="  (no objectives recorded)\n";
  return "[GM QUEST COMPLETION REVIEW — internal, not a player action] Review the quest \""+q.title+"\""+(q.desc?" — "+q.desc:"")+"\n"
    +"Objectives as recorded:\n"+objLines
    +"Judge STRICTLY from events that have ALREADY happened in the story — never invent, assume, or advance anything. "
    +"For each UNCHECKED objective whose outcome the story has already achieved or made irrelevant, emit [QUEST_STEP:"+q.title+"|<objective text verbatim>|true]. "
    +"If every required objective is (or becomes) checked AND the quest's own end condition — the outcome its description promises — has genuinely occurred on-screen, emit [QUEST:"+q.title+"|completed] together with its rewards ([XP:]/[GOLD:]/[ITEM_GAINED:]); otherwise do NOT complete it. "
    +"Then, as plain prose, briefly explain each decision — one short sentence per objective, including why anything was LEFT unchecked. If nothing qualifies, emit no tags and explain why not. "
    /* #321 (owner report 2026-09-03, The Descent): the model reasoned "completed" and emitted no tags — the
       verdict is now STRUCTURED and the engine writes the tags from it (questReviewSynthesize). */
    +"FINALLY, on their own lines: one line \"DONE: <objective text verbatim>\" for each objective the story has already achieved, then exactly one line \"VERDICT: COMPLETED\" or \"VERDICT: NOT YET\". These lines are required even when you also emitted the tags.";
}
// #321: the review's verdict → tags. The model's prose said "formally completed" while the tag lane
// stayed empty (gemini, The Descent, t60s) — the decision was made and nothing applied. Pure: reads the
// DONE:/VERDICT: lines, appends the tags they imply when absent ([QUEST_STEP:|true] for a DONE line
// matching an UNCHECKED objective; [QUEST:title|completed] for VERDICT: COMPLETED), never doubles a tag
// the model already emitted, and strips the marker lines so the explanation reads as prose. Rewards are
// deterministic downstream (#302 milestone XP on completion). Returns {text, synthesized:[...]}.
function _reEsc(s){return String(s).replace(/[.*+?^${}()|[\]\\]/g,"\\$&");}
function questReviewSynthesize(resp,title){
  var text=String(resp||""),out={text:text,synthesized:[]};if(!worldState||!worldState.questLog)return out;
  var q=null,i;for(i=0;i<worldState.questLog.length;i++){if(worldState.questLog[i].title===title&&worldState.questLog[i].status==="active"){q=worldState.questLog[i];break;}}
  if(!q)return out;
  var lines=text.split(/\r?\n/),keep=[],done=[],verdict=null,m;
  for(i=0;i<lines.length;i++){var ln=lines[i].trim();
    if((m=ln.match(/^DONE:\s*(.+)$/i))){done.push(m[1].trim());continue;}
    if((m=ln.match(/^VERDICT:\s*(COMPLETED|NOT YET|NOT COMPLETED|INCOMPLETE)\b/i))){verdict=/^COMPLETED$/i.test(m[1])?"completed":"not yet";continue;}
    keep.push(lines[i]);}
  text=keep.join("\n");
  var obs=q.objectives||[],j,add=[],tEsc=_reEsc(title);
  for(i=0;i<done.length;i++){var d=done[i].toLowerCase();
    for(j=0;j<obs.length;j++){var ot=String(obs[j].text||"");if(obs[j].done||!ot)continue;var ol=ot.toLowerCase();
      if(ol===d||ol.indexOf(d)>=0||d.indexOf(ol)>=0){
        if(!new RegExp("\\[QUEST_STEP:"+tEsc+"\\|"+_reEsc(ot)+"\\|(?:true|done|1|yes|x)\\]","i").test(text)){add.push("[QUEST_STEP:"+title+"|"+ot+"|true]");out.synthesized.push("step: "+ot);}
        break;}}}
  if(verdict==="completed"&&!new RegExp("\\[QUEST:"+tEsc+"\\|(?:completed?|done|finished)","i").test(text)){add.push("[QUEST:"+title+"|completed]");out.synthesized.push("completed");}
  if(add.length){text=text.replace(/\s+$/,"")+"\n"+add.join("");if(typeof console!=="undefined")console.warn("[review] #321 verdict synthesized into tags for \""+title+"\": "+out.synthesized.join(", "));}
  out.text=text;return out;
}
// #230 (owner request 2026-08-24, the Cleaver/greed-ring class): player-initiated "Define item" —
// an item's nature narrated in old prose is exactly what the GM later misremembers (t2316:
// "Cleaver was forged to bind" when the CURVED RUNEBLADE binds). The fix is the EXISTING
// [ITEM_DEF:] → player-confirm → ITEM CANON pipeline (#81 — injected authoritatively every turn),
// entered from a sheet button instead of waiting for the GM to volunteer a def. PURE builder
// (the buildSheetSyncPrompt precedent); returns null when the ask is meaningless: item already
// canon (write-once — the handler would ignore the def), already pending (the confirm modal is
// the next step, not another call), or carried by nobody.
function buildItemDefinePrompt(rawItem){
  if(!worldState||!worldState.character)return null;
  var key=typeof itemBaseName==="function"?itemBaseName(rawItem):"";
  if(!key)return null;
  /* #285 (f18): the gate is the SHARED itemDefEligible predicate — canon-less items AND
     classification-only curated BASE entries (organize-only, never inject, nature still drifts)
     are eligible; overlay/alias/effect-bearing entries refuse as before. */
  if(typeof itemDefEligible==="function"){if(!itemDefEligible(rawItem))return null;}
  else if(typeof itemLookup==="function"&&itemLookup(rawItem))return null;/* satellite fallback: old gate */
  var pend=worldState.pendingItemDefs||[],pi;
  for(pi=0;pi<pend.length;pi++)if(pend[pi].key===key)return null;/* awaiting confirmation already */
  var carried=invHolds(worldState.character.inventory||[],rawItem);/* #599 (b4): by the one resolver — a stacked "Rope x2" holds "Rope"; the whole-string indexOf left Define dead on every stack */
  if(!carried&&typeof livingPartyCompanions==="function"){var _pc=livingPartyCompanions(),ci;
    for(ci=0;ci<_pc.length&&!carried;ci++){if(_pc[ci].charSheet&&invHolds(_pc[ci].charSheet.inventory||[],rawItem))carried=true;}}
  if(!carried)return null;/* the def is TYPE canon, but the entry point is a carried item's row */
  var _shadowBase=(typeof ITEM_BIBLE!=="undefined"&&ownValue(ITEM_BIBLE,key))||null;/* #285: eligibility already proved it classification-only when present */
  var _opening=_shadowBase
    ?"The carried item \""+rawItem+"\" has only an organize-only catalog entry (no mechanics — it never reaches ITEM CANON injection). The curated entry classifies it as \""+_shadowBase.category+"\" with value "+_shadowBase.value+"; keep those unless the story contradicts them — your definition REPLACES that entry wholesale once the player accepts. "
    :"The carried item \""+rawItem+"\" has no entry in ITEM CANON. ";
  return "[GM ITEM CANON REVIEW — internal, not a player action] "+_opening
    +"Review what the story has ALREADY ESTABLISHED about it — how it was found, what it visibly did, what identification or use revealed — and capture that as canon. "
    +"Separate appearance from mechanics. Include optional keyed description, magical (true or false), and weight (pounds per unit) only as established by the story. Emit exactly one [ITEM_DEF:"+key+"|category=...|effect=...|uses=...|value=...] (category one of "+invCategoryIds().join("/")+"; '=' per field, '|' between fields; effect free of '|' and ']'; \"N/A\" where truly inapplicable; TYPE definition only — never instance state like charges left or provenance). "
    +"Say only what "+((worldState.character&&worldState.character.name)||"the hero")+" has learned on screen, never what you know from the campaign skeleton: a thing the hero takes for genuine is not defined as false. "/* #829 */
    +"Ground every word in committed story: never invent powers, numbers, or lore the narrative has not shown. If the story has established nothing mechanical yet, emit NO tag and say so in one sentence. "
    +"After the tag, one short sentence naming which scene(s) the definition comes from.";
}
function _itemDefProposalFor(resp,key){
  var re=/\[ITEM_DEF:([^\]|]+)\|[^\]]*\]/g,m;
  while((m=re.exec(String(resp||"")))){
    var proposed=typeof itemBaseName==="function"?itemBaseName(m[1]):String(m[1]).replace(/^\s+|\s+$/g,"").toLowerCase();
    if(proposed===key)return true;
  }
  return false;
}
// #230 async caller — the #229 review-call shape: busy-gated, escalated model, response through
// the ONE parser (the ITEM_DEF handler queues the proposal; cap/dedupe/write-once all apply),
// then the EXISTING #81 confirm modal is surfaced — the player stays the gate.
async function defineItemFromStory(rawItem,ev){
  if(ev&&ev.stopPropagation)ev.stopPropagation();
  if(!worldState)return;
  if(busy){if(typeof showToast==="function")showToast("Wait for the turn to finish",3000);return;}/* audit 2026-11-19, U10: the sheet's \u270E did nothing and said nothing; the item card's Define said this */
  var key=typeof itemBaseName==="function"?itemBaseName(rawItem):"";
  // Already awaiting confirmation? Skip the call — just reopen the confirm modal (free).
  var pend=worldState.pendingItemDefs||[],pi;
  for(pi=0;pi<pend.length;pi++)if(pend[pi].key===key){if(typeof showItemDefConfirmModal==="function")showItemDefConfirmModal({returnToSheet:!!document.getElementById("cs-modal")});return;}/* #382b: the sheet stays open underneath */
  var queueWasFull=pend.length>=5;
  var auditMsg=buildItemDefinePrompt(rawItem);
  if(!auditMsg){if(typeof showToast==="function")showToast("Already canon (or not carried): "+rawItem);return;}
  busy=true;
  if(typeof showToast==="function")showToast("\u270E Consulting the story about: "+rawItem+"…");
  try{
    var resp=await callGM(auditMsg,null,500,upgradeModelFor(),{kind:"sync"});
    reviewDisclosure(resp);
    reviewCustody(resp,"","define");
    applyMuts(resp,{allow:REVIEW_CALL_TAGS});/* #264: a Define hallucination must not move the party or touch canon outside the item class */
    saveAll();
    var landed=false;pend=worldState.pendingItemDefs||[];
    for(pi=0;pi<pend.length;pi++)if(pend[pi].key===key)landed=true;
    if(landed){
      if(typeof showItemDefConfirmModal==="function")showItemDefConfirmModal({returnToSheet:!!document.getElementById("cs-modal")});/* #382b: the sheet stays open underneath; the modal stacks above it and refreshes it in place */
    }else if(queueWasFull&&_itemDefProposalFor(resp,key)){
      if(typeof showToast==="function")showToast("canon was proposed but the confirm queue is full — answer the pending item proposals first.",6000);
    }else{
      var why=cleanTxt(resp).trim();
      if(typeof showToast==="function")showToast("No canon proposed"+(why?" — "+(why.length>140?why.slice(0,140)+"…":why):" (the story has established nothing mechanical yet)"),6000);
    }
  }catch(e){
    if(typeof showToast==="function")showToast("Item review failed: "+(e.message||"unknown error"));
  }
  busy=false;
}
// The async caller (syncCharSheet pattern): busy-gated, escalated model (a sloppy review WRITES
// wrong quest state), applyMuts on the result, then the decisions modal. UI-side rendering
// (showQuestDecisionsModal) lives in ui-modals.js.
async function suggestQuestCompletion(title){
  if(busy||!worldState)return;
  var auditMsg=buildQuestSuggestPrompt(title);
  if(!auditMsg){if(typeof showToast==="function")showToast("Quest not found or not active: "+title);return;}
  busy=true;
  if(typeof showToast==="function")showToast("Reviewing quest: "+title+"…");
  try{
    var resp=await callGM(auditMsg,null,700,upgradeModelFor(),{kind:"sync"});
    var _qs=questReviewSynthesize(resp,title);resp=_qs.text;/* #321: the verdict lines become the tags the model forgot */
    reviewDisclosure(resp);
    reviewProgress(resp,"");
    reviewCustody(resp,"");
    var R=applyMuts(resp,{allow:REVIEW_CALL_TAGS});/* the one parser — reopen guards, #205b, reward parsing all apply; #264: quest/item/reward whitelist, everything else strips loudly */
    saveAll();if(typeof syncUI==="function")syncUI();
    var explanation=cleanTxt(resp);
    var changed=(R&&R.muts)?R.muts.slice():[];
    if(_qs.synthesized.length)changed.push("engine wrote the tags from the GM's verdict: "+_qs.synthesized.join(", "));/* #321: loud, attributable */
    if(typeof showQuestDecisionsModal==="function")showQuestDecisionsModal(title,changed,explanation);
    else if(typeof showToast==="function")showToast(changed.length?("Review applied: "+changed.join("; ")):"Review: no changes.");
  }catch(e){
    if(typeof showToast==="function")showToast("Quest review failed: "+(e.message||"unknown error"));
  }
  busy=false;
}
// ── #671 THE STORY SO FAR — the side call and the record (the pure half is in helpers.js) ─────────────────────────
/* applySynopsisResp: the model's JSON becomes ONE record on worldState, overwritten each time — the turn it was written
   at, the paragraph, the where-you-stand line, why it ran (spine | button) and the counts it was written from (the
   trigger's odometer, synopsisDue). An empty paragraph or junk throws by name: the previous recap stays. Pure. */
function applySynopsisResp(resp,basis,reason){
  var got=JSON.parse(repairModelJson(resp));
  var about=got?String(got.about||"").trim():"",now=got?String(got.now||"").trim():"",why=got?String(got.why||"").trim():"",open=got?String(got.open||"").trim():"";/* why/open: the 2026-10-28 ruling — the why and what is still untold */
  if(!about)throw new Error("the recap came back without its paragraph");
  reviewDisclosure([about,why,open,now].join("\n"),true);
  return {turn:(worldState&&worldState.turn)||0,at:Date.now(),about:about,why:why,open:open,now:now,reason:String(reason||""),
    basis:{spine:synopsisSpineCount(worldState),chapters:basis?basis.chapters.length:0,eras:basis?basis.eras.length:0}};
}
/* refreshSynopsis: ONE side call — the basis, the prompt, its own system line (a sysOverride: the gameplay prompt and its
   cache are untouched), noHistory, kind "synopsis" so the Usage modal and the server's per-purpose rows (#662) show it.
   Never sets busy (the player may keep playing; the era maintenance precedent), guards its own re-entry, never throws:
   a failure is said on the console and in a toast and the journal keeps the previous recap. The button's wait rides
   elapsedTicker on the status line it passes (#356); the ticker stops before any terminal text. */
var _synopsisBusy=false;
async function refreshSynopsis(reason,opts){
  if(!worldState)return false;
  opts=opts||{};
  if(_synopsisBusy){if(typeof showToast==="function")showToast("The story so far is already being written.");return false;}
  _synopsisBusy=true;
  var basis=synopsisBasis(),ok=false,tick=opts.statusEl?elapsedTicker(opts.statusEl,"Writing the story so far…"):null,_synMark=campaignMark();
  try{
    var resp=await callGM(synopsisPrompt(basis),SYNOPSIS_SYS,700,null,{noHistory:true,kind:"synopsis"});
    /* audit X2: this call never holds `busy`, so the player can load another campaign while it runs — the recap of the old
       one was written into the new one's journal and its own recap marked not due */
    if(!campaignStill(_synMark,"the story so far")){if(tick)tick.stop();_synopsisBusy=false;if(typeof opts.onDone==="function")opts.onDone(false);/* #777 review: the caller's button is re-enabled on this exit too */return false;}
    worldState.synopsis=applySynopsisResp(resp,basis,reason);
    if(typeof saveCore==="function")saveCore();
    ok=true;if(tick)tick.stop();
    if(typeof console!=="undefined")console.info("[synopsis] #671 the story so far written ("+reason+") at t"+worldState.turn+" from "+basis.eras.length+" eras + "+basis.chapters.length+" chapters");
    if(reason!=="button"&&typeof showToast==="function")showToast("✎ The story so far is up to date — see the Quest Journal");
    if(reason!=="button"&&typeof document!=="undefined"&&document.getElementById("quest-modal")&&typeof showQuestModal==="function")showQuestModal();/* the journal is open: repaint it in place */
  }catch(e){
    if(tick)tick.stop();
    var why=(e&&e.message)||String(e);
    if(typeof console!=="undefined")console.warn("[synopsis] #671 the story so far could not be written ("+reason+"): "+why+" — the journal keeps the previous recap");
    if(typeof showToast==="function")showToast("The story so far could not be written: "+why);
    if(typeof opts.onError==="function")opts.onError(why);
  }
  _synopsisBusy=false;
  if(typeof opts.onDone==="function")opts.onDone(ok);
  return ok;
}
/* The trigger — read after every committed turn (sendAction's tail): due when the spine moved past the record's count.
   Fire-and-forget: the turn never waits on the recap. */
function maybeRefreshSynopsis(){
  if(typeof synopsisDue!=="function"||!synopsisDue(worldState))return false;
  refreshSynopsis("spine");
  return true;
}
// Pure inventory diff for the loud correction trail (engine-tested): human-readable lines for
// items added/removed between two snapshots. Order-insensitive, count-aware.
function invDiffLines(before,after){
  /* #599 (b4): units per item KEY through the module's tally (the old tally counted whole strings, so "Torch x3" and "Torch"
     were two unrelated entries and a respelling read as a loss and a gain); the label is the side's own first spelling */
  var b=invTally(before),a=invTally(after),out=[],k,d;
  for(k in a){d=a[k].n-(b[k]?b[k].n:0);if(d>0)out.push("+"+a[k].label+(d>1?" x"+d:""));}
  for(k in b){d=b[k].n-(a[k]?a[k].n:0);if(d>0)out.push("−"+b[k].label+(d>1?" x"+d:""));}
  return out;
}
async function syncCharSheet(){
  if(!worldState)return;
  if(busy){if(typeof showToast==="function")showToast("Wait for the turn to finish",3000);return;}/* audit 2026-11-19, U10 */
  busy=true;
  if(typeof showToast==="function")showToast("Syncing sheet…");
  var companions=[];var pi,_syParty=livingPartyCompanions();/* user ruling 2026-07-16 (AUDIT_FABLE_07_16 #6): dead companions get NOTHING — the sheet audit no longer enumerates them */
  for(pi=0;pi<_syParty.length;pi++)companions.push(_syParty[pi].name);
  var auditMsg=buildSheetSyncPrompt(companions);
  try{
    // v1.250 (user decree: "syncSheet fights drift. Always fight drift."): the audit RESULT
    // mutates sheets through applyMuts — a sloppy audit WRITES wrong state — so this call
    // escalates to the provider's upgradeModel like the skeleton and suggestions do. The
    // Daeris test showed Haiku ignores even the targeted cleanup instructions.
    var resp=await callGM(auditMsg,null,500,upgradeModelFor(),{kind:"sync"});
    // #50a loud trail: snapshot every inventory, diff after applyMuts, toast each correction.
    var invBefore={player:invSnapshot(worldState.character.inventory)};/* #599 (c): DETACHED — applyMuts changes row counts in place, so a shared copy would read the AFTER state (gate 14) */
    var ci,_ivParty=livingPartyCompanions();/* user ruling 2026-07-16 (AUDIT_FABLE_07_16 #6): matches the living-only companions list above */
    for(ci=0;ci<_ivParty.length;ci++)invBefore[_ivParty[ci].name]=invSnapshot(_ivParty[ci].charSheet.inventory);
    reviewDisclosure(resp);
    applyMuts(resp);/* #40: deliberately NO detectCoreMoments here — a sheet-sync correction is bookkeeping, not a story moment */
    delete worldState.placeDecls;/* #702 (review 4, finding 6): a bookkeeping parse declares no map place — only the turn's commit does; left here, the pre-send follow of the same turn would act on it */
    var who;for(who in invBefore){
      var nowInv=who==="player"?worldState.character.inventory:(function(){var i2;for(i2=0;i2<worldState.npcs.length;i2++){if(worldState.npcs[i2].name===who&&worldState.npcs[i2].charSheet)return worldState.npcs[i2].charSheet.inventory;}return [];})();
      var dl=invDiffLines(invBefore[who],nowInv),di;
      for(di=0;di<dl.length;di++){if(typeof showToast==="function")showToast("Sync correction ("+(who==="player"?worldState.character.name:who)+"): "+dl[di]);}
    }
    saveAll();
    if(typeof showToast==="function")showToast("Sheet synced.");
    /* audit E7: in place when the sheet is still open (scroll + open sections kept, #382b); a plain
       open when it was closed mid-sync, which is what the old remove-then-reopen guaranteed. */
    if(typeof _csReRender==="function")_csReRender();
    else{var ex=document.getElementById("cs-modal");if(ex)ex.remove();if(typeof showCharSheet==="function")showCharSheet();}
  }catch(e){
    if(typeof showToast==="function")showToast("Sync failed: "+(e.message||"unknown error"));
  }
  busy=false;
}
function newGame(){
  if(busy){if(typeof showToast==="function")showToast("Finish the current turn first.");return;}// audit E23
  /* #710: on modalShell (focus contained, Escape cancels) and on the palette's tokens — the hand-written dark box read as a hole in the light scheme */
  var modal=modalShell("newgame-modal",'<p style="font-size:16px;color:var(--t0);margin-bottom:8px;">Start a new campaign?</p><p style="font-size:13px;color:var(--t2);margin-bottom:24px;">Your current playthrough will be saved and can be resumed from Campaigns.</p><div style="display:flex;gap:10px;"><button id="ng-cancel" style="flex:1;padding:10px;font-family:var(--font);background:none;border:1px solid var(--brd2);border-radius:var(--r);color:var(--t1);cursor:pointer;">Cancel</button><button id="ng-go" style="flex:1;padding:10px;font-family:var(--font);background:var(--dng);border:1px solid var(--dng);border-radius:var(--r);color:var(--on-dng);cursor:pointer;font-weight:bold;">New game</button></div>',
    {z:200,bg:.75,closeId:"ng-cancel",boxCss:"background:var(--modal-bg);border:1px solid var(--dng);border-radius:var(--rl);padding:28px 24px;max-width:340px;width:100%;text-align:center;"});
  document.getElementById("ng-go").addEventListener("click",function(){
    modal.remove();
    if(busy){if(typeof showToast==="function")showToast("Finish the current turn first.");return;}/* #777 review of X8: asked again at the confirm — the first check was made when the question opened */
    if(!snapshotActiveCamp())return;/* B4: storage full — don't wipe the only local copy of the current campaign */
    store.del(WSK);store.del(SLK);store.del(MEM_KEY);
    var nid=newCampaignId();setActiveCampId(nid);
    campaignEpochBump();worldState=null;sessionLog=[];memory=blankMemory();
    pendingCompanions=[];
    document.getElementById("story-narrative").innerHTML="";document.getElementById("story-tabletalk").innerHTML="";
    showChar();
    if(typeof consumeHomeQuickStart==="function"&&consumeHomeQuickStart())return;/* #307 */
    if(typeof consumeHomeBlueprint==="function")consumeHomeBlueprint();/* #290 */
  });
}
