var WSK="tnd_core_v10";var SLK="tnd_sess_v10";var MEM_KEY="tnd_mem_v10";var AKK="tnd_ak_v1";var RLK="tnd_rules_v9";var ADK="tnd_adult_v1";var PROSE_K="tnd_prose_v1";var FAL_KEY_K="tnd_fal_k_v1";var RENDER_MDL_K="tnd_render_mdl_v1";var RENDER_STR_K="tnd_render_str_v1";var TRANSCRIPT_RESCUE_K="tnd_transcript_rescue_v1_";/* + campId (UA3) */var STORE_RESCUE_K="tnd_store_rescue_v1_";/* + tier + "_" + campId (JP0-4) — see rescueCorruptStore */var CLOCK_RESCUE_K="tnd_clock_rescue_v1_";/* + campId (#274) — see clockRescueCorrupt (clock.js) */var CAMP_META_RESCUE_K="tnd_camps_v1_corrupt";/* audit D12: the campaign LIST's rescue slot (E72) — a third rescue key, now named beside its siblings so a hygiene pass can see it is protected, not litter */var PROV_K="tnd_provider_v1";var PKEYS_K="tnd_provider_keys_v1";var PMDL_K="tnd_provider_models_v1";var PTHINK_K="tnd_provider_thinking_v1";var GMROUTE_K="tnd_gmroute_v1";/* "auto"|"byok" — account-mode GM routing (§3 gateway) */var UPGRADE_K="tnd_model_upgrade_v1";var PENDING_ACT_K="tnd_pending_act_v1";/* #14: the failed-turn action, campaign-stamped — its OWN key so the failure path never runs saveAll */
var _m={};      // in-memory fallback for keys localStorage can't persist (privacy mode OR quota)
var _mKeys={};  // keys whose authoritative value lives in _m — get() must prefer it over a stale disk copy
var store={
  get:function(k){if(_mKeys[k])return (k in _m)?_m[k]:null;try{return localStorage.getItem(k);}catch(e){return (k in _m)?_m[k]:null;}},
  set:function(k,v){try{localStorage.setItem(k,v);if(_mKeys[k]){delete _mKeys[k];delete _m[k];}}catch(e){
    // Keep the value in memory so this session doesn't lose data, and mark the key so get() serves it
    // instead of the STALE on-disk copy (audit E6 — a failed set no longer silently returns old data).
    // A quota overflow is RETHROWN so saveCore/saveMem can surface it to the user (audit E5 — the
    // "storage full" toast was previously unreachable); a privacy-mode denial stays a silent fallback.
    _m[k]=v;_mKeys[k]=1;
    if(e&&(e.name==="QuotaExceededError"||e.name==="NS_ERROR_DOM_QUOTA_REACHED"||e.code===22||e.code===1014))throw e;
  }},
  del:function(k){try{localStorage.removeItem(k);}catch(e){/* audit E15: storage-AVAILABILITY only (privacy mode / no localStorage). The key is dropped from _m/_mKeys below either way, so nothing is lost and there is nothing to report. */}delete _m[k];delete _mKeys[k];}
};
var worldState=null;
var sessionLog=[];
// Single source of truth for the empty-memory shape (audit #22). Every reset path
// (new game, new campaign, import) must use this — the old inline literals drifted
// (most omitted map/npcGraph/nameIdx and leaned on lazy guards to self-heal).
/* attitudeSpec:2 at birth (v1.439, F7 — brief D): a memory born WITHOUT the marker re-fires the
   v1.383 one-time clear on its first loadState and wipes CORRECT new-spec dispositions. New
   campaigns are born ON the current spec — there is nothing to heal. */
/* JP0-5 (joint review 2026-08-27, Sol P0-03) — THE memory.archive category registry.
   FOUR separate hand-copied allowlists used to enumerate these categories (blankMemory and
   healMemory here, memArchive in memory.js, the .tnd import rebuild in ui-files.js), and the
   import one has now silently DESTROYED a category four times: attitudeSpec, eras, the #144A trio
   (superseded/coreMemories/expiredSchedules), and npcDeathCorrections — the death-retraction
   pre-images written at tag_table.js. Measured at the fix: it was also dropping relDowngrades,
   and healMemory/memArchive had each drifted their own way. The second-instance rule says
   enumerate the class, so: ONE list, four derived consumers.
   The list is NOT the class-closer, though — `archiveRebuild` CARRYING UNKNOWN CATEGORIES
   THROUGH VERBATIM is. A category this build has never heard of (a future engine key, or one of
   the dev repair tools' own: retconRepairs, repairBundles) survives a .tnd round-trip with zero
   edits here. Registering a category only buys the empty-array default and the array type-guard;
   forgetting to register one can no longer destroy anyone's data.
   archive contents are storage-only — never prompt-injected (P12 eviction compaction; the
   consumers are the story compiler #5 + future RAG phases, NOT the live tiers). */
var MEMORY_ARCHIVE_KEYS=["lore","decisions","chapters","superseded","coreMemories","expiredSchedules","npcKnowledge","npcEvents","retconPins","locationStates","futureEvents","npcForgotten","identityMerges","identityQuarantines","relDowngrades","npcDeathCorrections","quarantinedReceipts"];/* #262: retired quarantined canon receipts (f56) — the registry makes this one line, everywhere */
function blankArchive(){var a=keyedDict(),i;for(i=0;i<MEMORY_ARCHIVE_KEYS.length;i++)a[MEMORY_ARCHIVE_KEYS[i]]=[];return a;}
/* Rebuild memory.archive from an UNTRUSTED source blob (the .tnd import). Registered categories
   default to [] and are array-guarded (a junk value must never become canon); unregistered ones
   are carried VERBATIM — dropping a category because this build does not know it IS the defect. */
function archiveRebuild(src){
  var out=blankArchive(),known=keyedDict(),k,i;
  for(i=0;i<MEMORY_ARCHIVE_KEYS.length;i++)known[MEMORY_ARCHIVE_KEYS[i]]=1;
  if(src&&typeof src==="object"&&!(src instanceof Array)){
    for(k in src){
      if(!Object.prototype.hasOwnProperty.call(src,k))continue;
      if(known[k]){if(Array.isArray(src[k]))out[k]=src[k];}
      else out[k]=src[k];/* unknown category: carry, never guess, never drop */
    }
  }
  return out;
}
/* Fill any missing registered category IN PLACE (the heal/lazy-init path). Adds only — it never
   drops or reshapes what is already there, registered or not. */
function archiveHeal(arc){
  var i,k;
  if(!arc||typeof arc!=="object"||arc instanceof Array){
    if(arc!==undefined&&arc!==null&&typeof console!=="undefined")console.warn("[memory] archive was not an object ("+((arc instanceof Array)?"array":typeof arc)+") — replaced with an empty archive (JP0-5)");
    arc=blankArchive();
  }
  for(i=0;i<MEMORY_ARCHIVE_KEYS.length;i++){k=MEMORY_ARCHIVE_KEYS[i];if(!arc[k])arc[k]=[];}
  return arc;
}
function blankMemory(){return keyedStores({npcs:{},locations:{},quests:{},lore:[],keyDecisions:[],futureEvents:[],chapters:[],eras:[],nameIdx:0,attitudeSpec:2,map:{nodes:keyedDict(),edges:[],lastArrivalFrom:null},npcGraph:{edges:[],factions:keyedDict(),factionEdges:[],npcFactions:keyedDict()},archive:blankArchive()},"memory");}/* eras: #148 Phase 2 — compiled era summaries above chapters; legacy saves self-heal via memEras() */
var memory=blankMemory();
/* Audit 2026-11-19, S5 — THE ONE TEST OF "IS THIS A LONG-TERM MEMORY". healMemory fills the lazily added fields (map,
   npcGraph, futureEvents, nameIdx, the archive) but never the six stores every reader assumes; an object without them
   passed every door as healthy — `{}` above all (audit D5: not an empty memory but a broken one, and clients before D5
   pushed it with a real turn) — and the first reader threw. memoryShapeIssue(m) → "" when m is usable, else the reason.
   memoryAdmit(m) → {memory, issue, blank}: a value that is no memory at all, or an empty shell, becomes blankMemory()
   (blank:true); a memory missing SOME stores keeps what it has and gets the missing ones empty. The caller says the
   issue out loud; a door that must not degrade (checkpointRestore) refuses on memoryShapeIssue instead. */
/* Audit 2026-11-19, section X — A MODEL CALL THAT OUTLIVES ITS CAMPAIGN WRITES NOTHING. Side calls that are not awaited by
   the turn (the era compile, the story-so-far recap, a companion's sheet, the suggestion buttons) come back seconds later
   and used to write into whichever campaign was open by then: campaign A's era landed in campaign B's always-injected
   spine. `busy` does not protect them — they do not hold it.
     var mark = campaignMark();            // before the await
     ... await callGM(...) ...
     if (!campaignStill(mark, "the era compile")) return;   // after it, before the first write
   A mark is the campaign id plus the STATE EPOCH. The epoch is bumped at every door that replaces the live world with
   another state — a load, a switch, an import, a new game, the cloud adopt, a camp restore — because the same campaign id
   can come back as a different copy (a pull, an adopt, a respawn), and a result computed from the old copy does not belong
   in the new one. It is NOT object identity: a committed canon-claim transaction installs a clone as the live world in the
   middle of an ordinary turn (api.js applyMuts), and that is the same state. dev/class-guards.js derives both halves:
   every assignment to `worldState` sits in a function that bumps the epoch (bar the transaction swap), and every function
   that calls the model and then writes campaign state checks its mark or carries a reasoned exemption. */
var _campEpoch=0;
function campaignEpochBump(){
  _campEpoch++;
  if(typeof lastAction!=="undefined"){lastAction=null;if(typeof lastActionOpts!=="undefined")lastActionOpts=null;}/* X5: the last action belongs to the state it was taken in — Retry (and Car Mode's tap) must never send it into another */
  return _campEpoch;
}
function campaignMark(){return {id:(worldState&&worldState.campId)||null,epoch:_campEpoch,live:!!worldState};}
function campaignStill(mark,what){
  var ok=!!mark&&mark.live&&!!worldState&&mark.epoch===_campEpoch&&((worldState.campId||null)===mark.id);
  if(!ok&&what&&typeof console!=="undefined")console.warn("[campaign] "+what+" was started in "+((mark&&mark.id)||"no campaign")+", which is no longer the state that is open — nothing was written");
  return ok;
}
var MEMORY_CORE_STORES=[["npcs","object"],["locations","object"],["quests","object"],["lore","array"],["keyDecisions","array"],["chapters","array"]];
function _memoryStoreOk(v,kind){return kind==="array"?Array.isArray(v):!!v&&typeof v==="object"&&!Array.isArray(v);}
function memoryShapeIssue(m){
  if(m===undefined)return "absent";
  if(m===null)return "null";
  if(Array.isArray(m))return "an array";
  if(typeof m!=="object")return "a "+typeof m;
  var missing=[],i;
  for(i=0;i<MEMORY_CORE_STORES.length;i++)if(!_memoryStoreOk(m[MEMORY_CORE_STORES[i][0]],MEMORY_CORE_STORES[i][1]))missing.push(MEMORY_CORE_STORES[i][0]);
  if(missing.length===MEMORY_CORE_STORES.length)return "an empty shell — none of its stores are there";
  return missing.length?"missing "+missing.join(", "):"";
}
function memoryAdmit(m){
  var issue=memoryShapeIssue(m),i,blank,k;
  if(!issue)return {memory:m,issue:"",blank:false};
  if(!m||typeof m!=="object"||Array.isArray(m)||/^an empty shell/.test(issue))return {memory:blankMemory(),issue:issue,blank:true};
  blank=blankMemory();
  for(i=0;i<MEMORY_CORE_STORES.length;i++){k=MEMORY_CORE_STORES[i][0];if(!_memoryStoreOk(m[k],MEMORY_CORE_STORES[i][1]))m[k]=blank[k];}
  return {memory:m,issue:issue,blank:false};
}
// Usage/cost telemetry (TODO #21) — per-campaign accumulator on worldState.usage.
// byKind buckets: turn / actions / summarize / skeleton / sync / other. costUSD is an
// estimate priced at record time from MODEL_PRICING (unknown models contribute $0).
function blankUsage(){return {in:0,out:0,cacheRead:0,cacheWrite:0,calls:0,costUSD:0,unpriced:0,byKind:{},since:Date.now()};}/* unpriced (#30, v1.280): calls whose model id missed MODEL_PRICING — counted, $0 priced */
// Provider settings loader — moved here from ui.js (v1.180): pure data logic over store +
// globals, needed by every page that calls the API (game AND the Blueprint Designer's
// generate/review features, which load the engine chain without ui.js).
function loadProviderSettings(){
  var p=store.get(PROV_K);if(p&&PROVIDERS[p])activeProvider=p;
  try{var pk=store.get(PKEYS_K);if(pk)providerKeys=JSON.parse(pk)||{};}catch(e){providerKeys={};}
  try{var pm=store.get(PMDL_K);if(pm)providerModels=JSON.parse(pm)||{};}catch(e2){providerModels={};}
  /* audit 2026-09-18 B3: the stored PROVIDER was validated, the stored MODEL never was — a device that kept a retired id
     (the 2026-08-16 pruning) sent it on every turn, 404 is not a transient status, and the campaign was dead until the
     player opened the provider modal and pressed Save. A model no provider lists (models[], fallbackModel, upgradeModel)
     falls back to that provider's default, loudly — the render side has had this guard (resolveRenderModel) all along. */
  (function(){var p2,changed=false;for(p2 in providerModels){if(!Object.prototype.hasOwnProperty.call(providerModels,p2))continue;var prov=PROVIDERS[p2],mid=providerModels[p2];if(!prov){delete providerModels[p2];changed=true;continue;}
      var legal=(prov.models||[]).slice();if(prov.fallbackModel)legal.push(prov.fallbackModel);if(prov.upgradeModel)legal.push(prov.upgradeModel);
      if(mid&&legal.indexOf(mid)<0){if(typeof console!=="undefined")console.warn("[provider] stored model '"+mid+"' for "+p2+" is no longer offered — falling back to "+prov.defaultModel);delete providerModels[p2];changed=true;
        if(typeof showToast==="function")showToast("Model "+mid+" is retired — using "+prov.defaultModel);}}
    if(changed)try{store.set(PMDL_K,JSON.stringify(providerModels));}catch(e3){if(typeof console!=="undefined")console.warn("[provider] could not persist the model fallback: "+(e3&&e3.message));}})();
  /* #780: the thinking level per provider. The same rule as the model above: a stored level its provider does not offer
     (or a provider that is gone) is dropped loudly and the healed map written back - thinkingLevelFor would refuse to send
     it anyway, so this is what keeps the chooser and the session bar honest about the level in play. */
  providerThinking={};
  try{var pt=store.get(PTHINK_K);if(pt)providerThinking=JSON.parse(pt)||{};}catch(e4){providerThinking={};if(typeof console!=="undefined")console.warn("[provider] the stored thinking levels could not be read - using each provider's default: "+(e4&&e4.message));}
  (function(){var p3,changed=false;for(p3 in providerThinking){if(!Object.prototype.hasOwnProperty.call(providerThinking,p3))continue;var pv=PROVIDERS[p3],lv=providerThinking[p3];
      if(pv&&pv.thinkingLevels&&pv.thinkingLevels.indexOf(lv)>=0)continue;
      delete providerThinking[p3];changed=true;
      if(typeof console!=="undefined")console.warn("[provider] stored thinking level '"+lv+"' for "+p3+" is not offered - using "+(pv&&pv.defaultThinking?pv.defaultThinking:"the provider's own"));
      if(pv&&pv.defaultThinking&&typeof showToast==="function")showToast("Thinking level "+lv+" is not offered - using "+pv.defaultThinking);}
    if(changed)try{store.set(PTHINK_K,JSON.stringify(providerThinking));}catch(e5){if(typeof console!=="undefined")console.warn("[provider] could not persist the thinking-level fallback: "+(e5&&e5.message));}})();
  // Migrate the legacy single Anthropic key (AKK) into the provider map
  var legacy=store.get(AKK);if(legacy&&!providerKeys.anthropic)providerKeys.anthropic=legacy;
  if(providerKeys[activeProvider])apiKey=providerKeys[activeProvider];
  var upg=store.get(UPGRADE_K);allowModelUpgrade=(upg===null||upg===undefined)?true:upg==="true";
  var gr=store.get(GMROUTE_K);if(gr==="byok"||gr==="auto")gmRouting=gr;
}
// Transcript compression (Known issue #3, v1.227): the append-only transcript is the dominant,
// ever-growing part of a mature save (54% of a t308 blob). We store it LZ-compressed INSIDE the
// localStorage blob — worldState.transcript -> {__lz:"..."} — halving the on-disk core (626K->283K chars
// on t308). In-memory state and .tnd exports keep the plain array; localStorage and cloud-sync snapshots
// both store transcript as {__lz:"..."}. parseWorldState is TOLERANT: it inflates that form OR passes a
// plain array straight through (.tnd import / legacy pre-v1.227 saves). Degrades
// safely to plain JSON if compress.js (LZ) didn't load.
// Audit 07-16 #1: memoize the compressed-transcript blob. saveAll() runs 3+×/turn (end of
// applyMutsTable, sendAction, generateActions) and each call re-LZ'd the WHOLE append-only
// transcript (hundreds of KB on a mature save) on the UI thread. The memo sits STRICTLY above
// LZ.compressToUTF16 — a hit returns the byte-identical string a fresh compression would produce.
// Keyed by the transcript ARRAY OBJECT via WeakMap (the one sanctioned WeakMap use): ui.js also
// calls serializeWorldState with server-pulled worldState objects, and object keying means those
// can never cross-contaminate the live campaign's memo; entries GC with their arrays.
// Validity = same array ref + same .length + same last-entry OBJECT ref + same last-entry .x:
//   • append (logTranscript) → length changes → miss.
//   • [RETCON:] rc-marks the PRECEDING gm entry, but only inside the same logTranscript call
//     that appends (state.js below) → covered by the length check.
//   • rerollLast (game.js) mutates the last entry IN PLACE (.x/.e on the SAME object — it does
//     NOT swap it), so lastRef alone would serve a stale blob: the .x check catches it, and
//     rerollLast also calls serializeWorldState.invalidateTranscriptMemo() explicitly
//     (belt and suspenders — .e alone could change while .x stays equal).
//   • ragRetrieve's lazy .e backfill (memory.js) mutates OLD entries idempotently; a memoized
//     blob missing backfilled .e fields is ACCEPTED — the backfill recomputes lazily after any
//     reload, so nothing is lost (audit-row ruling).
// The LZ-absent degrade path (plain JSON) never touches the memo.
var _trLzMemo=(typeof WeakMap!=="undefined")?new WeakMap():null;
// #92: the compressed SNAPSHOT builder — ONE producer for the localStorage boundary
// (serializeWorldState below) AND the cloud-sync POST paths (storage-adapter), so the wire
// format and the disk format can never diverge. Returns a NEW top-level object with
// transcript → {__lz:…}; the live ws and its transcript array are NEVER mutated. Returns ws
// UNCHANGED (same reference) when there is nothing to compress or LZ is absent — the degrade
// is today's plain payload, and the memo (shared) means a saveCore-then-sync turn pays for
// exactly ONE compression.
function compressWorldStateSnapshot(ws){
  if(!(ws&&ws.transcript&&ws.transcript.length&&typeof LZ!=="undefined"&&LZ.compressToUTF16))return ws;
  var snap=ownAssign({},ws);
  var tr=ws.transcript,len=tr.length,last=tr[len-1],lz=null;
  var hit=_trLzMemo?_trLzMemo.get(tr):null;
  if(hit&&hit.len===len&&hit.lastRef===last&&hit.lastX===last.x){lz=hit.lz;}
  else{
    lz=LZ.compressToUTF16(JSON.stringify(tr));
    serializeWorldState._compressions++;
    if(_trLzMemo)_trLzMemo.set(tr,{len:len,lastRef:last,lastX:last.x,lz:lz});
  }
  snap.transcript={__lz:lz};
  return snap;
}
// #272 D2 Phase B (f70 lever b, ruling R1): the DISK boundary chunks a mature transcript —
// frozen segments of TRANSCRIPT_SEG entries, each compressed ONCE and cached, plus a live tail
// recompressed per save. Per-save cost becomes O(segment) instead of O(campaign) — the
// whole-transcript form doubled its cost every ~2000 turns, forever. The four transcript
// mutation classes each have an invalidation story: appends land in the tail; the .sp stamp /
// rerollLast touch the LAST entry (tail); a turn-addressed [RETCON:] routes through
// mutateTranscriptEntry, which passes the index so exactly ONE segment rebuilds; ragRetrieve's
// lazy .e backfill is ACCEPTED stale per the standing audit ruling (recomputes after any
// reload). A transcript under one segment keeps the plain {__lz} form byte-identically — and so
// does the WIRE at every size until the Phase-C flip (wireWorldStateSnapshot above the memo).
var TRANSCRIPT_SEG=256;
var _trSegMemo=(typeof WeakMap!=="undefined")?new WeakMap():null;
function compressWorldStateSnapshotChunked(ws){
  if(!(ws&&ws.transcript&&ws.transcript.length>=TRANSCRIPT_SEG&&_trSegMemo&&typeof LZ!=="undefined"&&LZ.compressToUTF16))return compressWorldStateSnapshot(ws);
  var tr=ws.transcript,len=tr.length,segCount=Math.floor(len/TRANSCRIPT_SEG),i;
  var cache=_trSegMemo.get(tr);
  if(!cache){cache={blobs:[],tail:null};_trSegMemo.set(tr,cache);}
  var segs=[];
  for(i=0;i<segCount;i++){
    if(cache.blobs[i]==null){
      cache.blobs[i]=LZ.compressToUTF16(JSON.stringify(tr.slice(i*TRANSCRIPT_SEG,(i+1)*TRANSCRIPT_SEG)));
      serializeWorldState._compressions++;
    }
    segs.push(cache.blobs[i]);
  }
  var last=tr[len-1],tailLz;
  if(cache.tail&&cache.tail.len===len&&cache.tail.lastRef===last&&cache.tail.lastX===last.x){tailLz=cache.tail.lz;}
  else{
    tailLz=LZ.compressToUTF16(JSON.stringify(tr.slice(segCount*TRANSCRIPT_SEG)));
    serializeWorldState._compressions++;
    cache.tail={len:len,lastRef:last,lastX:last.x,lz:tailLz};
  }
  var snap=ownAssign({},ws);
  snap.transcript={__lzc:{v:1,seg:TRANSCRIPT_SEG,segs:segs,tail:tailLz}};
  return snap;
}
function serializeWorldState(ws){
  ws=(ws===undefined)?worldState:ws;
  return JSON.stringify(compressWorldStateSnapshotChunked(ws));
}
serializeWorldState._compressions=0; // test/diagnostic hook: counts ACTUAL LZ passes (memo hits don't increment)
// #272 D2: the optional index makes invalidation SEGMENT-PRECISE — mutateTranscriptEntry passes
// it, so a turn-addressed RETCON rebuilds one segment, not the whole frozen past. No index =
// full clear (rerollLast's belt-and-suspenders call, the stamp fallback) — correctness first:
// a tail-only clear on an unknown-index mutation would persist a stale segment (the entry-4 ★
// class this seam exists to kill).
serializeWorldState.invalidateTranscriptMemo=function(tr,i){
  if(!tr)return;
  if(_trLzMemo)_trLzMemo["delete"](tr);
  if(_trSegMemo){
    var c=_trSegMemo.get(tr);
    if(c){
      if(typeof i==="number"&&i>=0){
        if(i<c.blobs.length*TRANSCRIPT_SEG)c.blobs[Math.floor(i/TRANSCRIPT_SEG)]=null;
        else c.tail=null;
      }else _trSegMemo["delete"](tr);
    }
  }
};
// #272 D3 / #280: THE one wire-form producer for BOTH POST /api/state paths (_syncNow and
// pushCampaignState — the B9 one-map rule). WIRE_TRANSCRIPT_FORM gates each release-gated flip
// under the inflater-first rule (every deployed client carries a form's inflater for a full
// cycle before any producer emits it — a stale device pulling a form it cannot read would
// rescue-and-empty its story view):
//   "lz"    — the original whole-transcript {__lz} (v1.742 and earlier);
//   "lzb64" — the whole stream repacked 6-bit ASCII (inflater shipped v1.742; never produced —
//             superseded by the chunked flip below, kept as a valid selectable form);
//   "lzc"   — THE SHIPPED FORM (#280, owner-confirmed fleet on v1.744): the SAME chunked
//             snapshot the disk stores, sharing the segment cache — the POST build pays ZERO
//             LZ passes, retiring the last O(campaign) compression per turn (~1.1s at t2097).
//             Young transcripts fall back to plain {__lz} inside the chunked producer.
// Remainder: v2/enc:"b64" PACKED segments (−15% wire bytes, measured 1571→1336KB at t2097) —
// its inflater ships with this flip; producing it is the next cycle's one-line flag change.
var WIRE_TRANSCRIPT_FORM="lzc";
function wireWorldStateSnapshot(ws){
  if(WIRE_TRANSCRIPT_FORM==="lzc")return compressWorldStateSnapshotChunked(ws);
  var snap=compressWorldStateSnapshot(ws);
  if(WIRE_TRANSCRIPT_FORM==="lzb64"&&snap.transcript&&typeof snap.transcript.__lz==="string"&&typeof LZ!=="undefined"&&LZ.packWire){
    var _packed=null;try{_packed=LZ.packWire(snap.transcript.__lz);}catch(e){_packed=null;}
    if(_packed){var w={},k;for(k in snap){if(Object.prototype.hasOwnProperty.call(snap,k))w[k]=snap[k];}w.transcript={__lzb64:_packed};return w;}
    if(typeof console!=="undefined")console.warn("[save] wire repack failed — shipping the {__lz} form for this POST");
  }
  return snap;
}
// #272 D3: pure inflate ATTEMPT for every transcript form ever shipped — plain array, {__lz}
// (#92), {__lzb64} (wire repack), {__lzc} (chunked segments, produced from Phase B). Returns the
// plain array or null; NO side effects, NO rescue writes — the reconcile uses it to REFUSE
// adopting a blob this build cannot read (the server copy stays where it is), and
// inflateWorldStateSnapshot routes its rescue path through the same attempt.
function _lzToArray(blob){
  if(typeof LZ==="undefined"||!LZ.decompressFromUTF16)return null;
  try{var a=JSON.parse(LZ.decompressFromUTF16(blob));return (a instanceof Array)?a:null;}catch(e){return null;}
}
function inflateTranscriptField(t){
  if(t instanceof Array)return t;
  if(!t||typeof t!=="object")return null;
  try{
    if(typeof t.__lz==="string")return _lzToArray(t.__lz);
    if(typeof t.__lzb64==="string"){
      var _u=(typeof LZ!=="undefined"&&LZ.unpackWire)?LZ.unpackWire(t.__lzb64):null;
      return _u?_lzToArray(_u):null;
    }
    if(t.__lzc&&typeof t.__lzc==="object"){
      var c=t.__lzc,parts=[],i,arr,blob;
      if(!Array.isArray(c.segs))return null;
      /* #280: v2/enc:"b64" carries each segment packWire'd (6-bit ASCII — the wire-bytes
         remainder); unpack per blob before the LZ inflate. v1 blobs are raw compressToUTF16. */
      var _packed=(c.v===2&&c.enc==="b64");
      if(_packed&&(typeof LZ==="undefined"||!LZ.unpackWire))return null;
      var _blobArr=function(b){if(_packed){b=LZ.unpackWire(b);if(b==null)return null;}return _lzToArray(b);};
      for(i=0;i<c.segs.length;i++){arr=_blobArr(c.segs[i]);if(!arr)return null;parts=parts.concat(arr);}
      if(c.tail){arr=_blobArr(c.tail);if(!arr)return null;parts=parts.concat(arr);}
      return parts;
    }
  }catch(e){/* audit E15: a malformed/foreign chunk shape answers NULL, and the ONE caller treats null as 'could not inflate' — it preserves the compressed original and shouts (see the console.error + rescue below). Reporting here too would double-report the same loss. */}
  return null;
}
// #92: the object-form inflater — the SAME tolerance parseWorldState has always applied to
// strings, exposed for consumers that receive an already-PARSED blob. The one that matters:
// the server reconcile ADOPT (storage-adapter), which consumed the pulled blob raw and would
// otherwise poison live state with a {__lz} transcript ({__lz}.push throws mid-turn). A plain
// array passes through untouched; inflate failure takes the UA3 rescue path below.
function inflateWorldStateSnapshot(o){
  /* #599 (a): THE world door — local load, .tnd import, the manual push-probe parse and the cloud reconcile all come through
     here. A world (or a sheet in it) stamped by a newer build is refused before the first write below; the error is flagged
     so each caller can say why and lock what it must. Nothing about `o` has been touched when this throws. */
  var _vi=worldVersionIssue(o);if(_vi){var _ve=new Error(_vi);_ve.incompatible=true;throw _ve;}
  keyedStores(o,"world");
  if(typeof stashJournalEnsure==="function")stashJournalEnsure(o,false);
  if(o&&o.transcript&&!(o.transcript instanceof Array)){
    /* #272 D3: one tolerant attempt for EVERY shipped form ({__lz}/{__lzb64}/{__lzc}); an
       UNRECOGNIZED object form now takes the same loud rescue path instead of passing through
       poisoned ({__lzfuture}.push would have thrown mid-turn — the exact hazard UA3 names). */
    var _lzBlob=(typeof o.transcript.__lz==="string")?o.transcript.__lz:JSON.stringify(o.transcript),_ok=false;
    var _inf=inflateTranscriptField(o.transcript);
    if(_inf){o.transcript=_inf;_ok=true;}
    if(!_ok){
      // NO-SILENT-FAILURES (UA3): the verbatim story record could not be read — compress.js absent
      // (script-order/SW-cache skew) or a corrupt blob. Two hazards: an un-inflated {__lz} object
      // poisons every transcript consumer (push throws mid-turn), and an empty [] gets PERSISTED
      // over the stored blob by the next saveCore (incl. the migrate-save right after load) —
      // permanent loss. So: preserve the compressed original under a per-campaign rescue key
      // (restoreTranscriptRescue re-inflates + prepends on a later healthy load), start empty,
      // and shout. Keep the OLDEST rescue if one already exists — it holds the longest record.
      var _rk=TRANSCRIPT_RESCUE_K+(o.campId||"default");
      var _rkKept=false;try{if(store.get(_rk))_rkKept=true;else{store.set(_rk,_lzBlob);_rkKept=store.get(_rk)===_lzBlob;}}catch(e2){_rkKept=false;}/* audit E15: the write can fail (quota) and the line below CLAIMED the backup either way — the same lie the campaign-list rescue told */
      o.transcript=[];
      console.error("[save] transcript inflate FAILED — "+(_rkKept?("compressed original preserved under "+_rk):"the compressed original could NOT be preserved (storage full?) — this session starts with an EMPTY story record"));
      if(typeof showToast==="function")showToast(_rkKept?"⚠ Story record could not be read — a backup was preserved and will auto-recover on a healthy reload.":"⚠ Story record could not be read AND could not be backed up (storage full?) — free space before playing on.");
    }
  }
  return o;
}
function parseWorldState(str){return inflateWorldStateSnapshot(JSON.parse(str));}
/* #599 (a): what the boot needs to know after a refused local load — the reason, or null. Set by loadState's catch, cleared
   at the top of every loadState; ui-boot's initState shows the refusal screen instead of the wizard while it is set. */
var _versionRefusedLoad=null;
function versionRefusedLoad(){return _versionRefusedLoad;}
/* Audit 2026-11-19, S3 — A SAVE THIS BUILD COULD NOT READ IS REFUSED OUT LOUD, NEVER DROPPED. loadState used to return false
   without a word when the stored campaign failed to parse (cut-off bytes) or to be prepared (a heal that threw on a field it
   did not expect): the boot then showed the character wizard, and a new game's first save wrote over the only copy. The
   session and memory keys have had a rescue copy since JP0-4; the campaign itself had none. Now the raw bytes are kept a
   second time under their own rescue key, the reason is said (console, toast), and the boot shows a refusal screen in place
   of the wizard (ui-boot initState, as the newer-build refusal does). {reason, stage, campId, rescueKey|null}; null = none. */
var _unreadableLoad=null;
function unreadableLoad(){return _unreadableLoad;}
function refuseUnreadableSave(raw,err,stage,screen){
  var id=(typeof getActiveCampId==="function"&&getActiveCampId())||"default",rk=STORE_RESCUE_K+"core_"+id,kept=false;
  if(typeof raw==="string"&&raw.length>0){try{store.set(rk,raw);kept=(store.get(rk)===raw);}catch(eKeep){kept=false;}}/* the bytes, verbatim — the JP0-4 rule */
  var why=(err&&err.message)||String(err||"unknown error");
  _unreadableLoad={reason:why,stage:stage,campId:id,rescueKey:kept?rk:null};
  if(typeof console!=="undefined")console.error("[save] the campaign saved on this device could not be "+stage+" — "+why+". Nothing was changed: the stored save is still under "+WSK+(kept?", and a second copy is kept under "+rk:", but a second copy could NOT be kept (storage full?)")+". No new game is started over it.",err);
  /* screen: the boot shows the refusal screen itself (ui-boot initState) — a toast beside it only repeats it, and on a phone covers its buttons */
  if(!screen&&typeof showToast==="function")showToast("⚠ The campaign saved on this device could not be read ("+why+"). Nothing was changed"+(kept?"; a backup of the unreadable save was kept.":"."),9000);
  return _unreadableLoad;
}
/* #599 (a): THE PUBLICATION LOCK. When the cloud copy of a campaign was written by a newer build than this one (the reconcile
   or a manual pull refused it), this device must never push its older state over it. ONE stored key holding the campaign id
   and the reason: it outlives a reload of the same stale build (the SW can lag a navigation); _syncNow refuses while it
   names the active campaign; a reconcile that reads a compatible cloud world for that campaign clears it. Local saves are
   not locked — the local slot is this device's own, and the danger is only the upload. */
var VERSION_LOCK_K="tnd_version_lock_v1";/* ONE key, a map {campId:{why,at}} — one entry per locked campaign (review R4: a single record let locking B unlock A) */
function _versionLocks(){var raw=null;try{raw=store.get(VERSION_LOCK_K);}catch(e){raw=null;}if(!raw)return keyedDict();var o=null;try{o=JSON.parse(raw);}catch(e){return keyedDict();}if(!o||typeof o!=="object"||Array.isArray(o))return keyedDict();if(typeof o.campId==="string"){var one=keyedDict();one[o.campId]={why:o.why,at:o.at};return one;}/* the first shipped form, one record */return keyedDict(o);}
function _versionLocksWrite(m){var any=false,k;for(k in m){any=true;break;}try{if(any)store.set(VERSION_LOCK_K,JSON.stringify(m));else store.del(VERSION_LOCK_K);}catch(e){console.error("[version] the publication lock could not be stored ("+((e&&e.message)||e)+") — it holds for this page only");}}
function versionLockSet(campId,why){if(!campId)return;var m=_versionLocks();m[campId]={why:String(why||""),at:Date.now()};_versionLocksWrite(m);}
function versionLockFor(campId){if(!campId)return null;var m=_versionLocks();return m[campId]?{campId:campId,why:m[campId].why,at:m[campId].at}:null;}
function versionLockClear(campId){if(!campId)return false;var m=_versionLocks();if(!m[campId])return false;delete m[campId];_versionLocksWrite(m);return true;}
// UA3 recovery: re-inflate a rescued transcript once LZ is healthy again and PREPEND it (rescued
// entries strictly predate the loss). Overlap-guard: if the current transcript's first entry
// appears inside the rescue (the stored blob was never overwritten — e.g. the failed session
// closed without saving), only the part BEFORE the overlap is prepended (full-duplicate → nothing).
// Runs in loadState BEFORE the migrate-save so a healthy load persists the RESTORED record.
function restoreTranscriptRescue(){
  if(!worldState)return false;
  var _rk=TRANSCRIPT_RESCUE_K+(worldState.campId||"default");
  var lz=store.get(_rk);
  if(!lz)return false;
  if(typeof LZ==="undefined"||!LZ.decompressFromUTF16)return false; // still unhealthy — keep the rescue
  try{
    /* #272 D3: a rescue may now hold a JSON object form ({__lzb64}/{__lzc}/unknown-at-rescue-time)
       beside the legacy bare {__lz} blob. Blob-first (most rescues are legacy; a blob that
       coincidentally parses as JSON is effectively impossible), then the object route. */
    var old=null;
    try{old=JSON.parse(LZ.decompressFromUTF16(lz));}catch(eB){old=null;}
    if(!(old instanceof Array)&&typeof inflateTranscriptField==="function"){
      try{var _ro=JSON.parse(lz);old=inflateTranscriptField(_ro);}catch(eJ){/* audit E15: the object route is the SECOND of two attempts; neither producing an array falls through to the throw below, which the outer catch reports with the rescue key named. */}
    }
    if(!(old instanceof Array))throw new Error("rescue is not an array");
    if(!worldState.transcript)worldState.transcript=[];
    var cur=worldState.transcript,cut=old.length,i;
    if(cur.length){for(i=0;i<old.length;i++){if(old[i].t===cur[0].t&&old[i].r===cur[0].r&&old[i].x===cur[0].x){cut=i;break;}}}
    worldState.transcript=old.slice(0,cut).concat(cur);
    store.del(_rk);
    console.log("[save] transcript rescue restored — "+cut+" entries prepended");
    if(typeof showToast==="function"&&cut>0)showToast("✓ Story record recovered ("+cut+" entries).");
    return true;
  }catch(e){console.error("[save] transcript rescue re-inflate failed — keeping the rescue blob",e);return false;}
}
function saveCore(){try{inventoryStampWorld(worldState);/* #599 (c2), review 3 */return persistCore();}catch(e){return liveFailure(e);}}
// #365: memory carries its owner's campId. Stamped on save when unset; a DIFFERENT stamp is never
// overwritten, so a half-switched pair (live worldState = B, live memory = A — the 2026-09-05 #337
// failure that ran the Runelords campaign on the Iron Meridian's memory for 28 turns) stays
// detectable by memoryOwnerMismatch on the next load instead of being silently adopted.
function memoryOwnerMismatch(ws,mem){return !!(ws&&mem&&ws.campId&&mem.campId&&ws.campId!==mem.campId);}
function memoryOwnerStamp(){if(typeof worldState!=="undefined"&&worldState&&worldState.campId&&memory&&!memory.campId)memory.campId=worldState.campId;}
function saveMem(){try{if(memoryOwnerMismatch(worldState,memory))throw new Error("memory belongs to another campaign");if(!liveBatch){if(typeof atlasKnowledgeCanSaveMemory==="function"&&!atlasKnowledgeCanSaveMemory())return false;if(liveSaveFailed&&liveSaveFailed===worldState)return saveWholeTurn();}memoryOwnerStamp();var s=JSON.stringify(memory);if(liveBatch){liveBatch[2]=s;return true;}recoverLiveTurn();store.set(MEM_KEY,s);if(liveRead(MEM_KEY)!==s)throw new Error("memory write denied");return true;}catch(e){delete _m[MEM_KEY];delete _mKeys[MEM_KEY];return liveFailure(e);}}
// #2 (quota): snapshotActiveCamp() removed from saveAll — it duplicated the ENTIRE active state (incl. portraits)
// into tnd_camp_<id>_* on every turn, redundant with tnd_core_v10. The active campaign is still snapshotted on
// switch-away, beforeunload, and campaign ops — the moments the snapshot is actually read. ~halves the per-turn write.
/* #272 D1 (R4): everything but the cloud arm. generateActions' late save lands seconds after the
   turn's debounced POST fired, and re-arming the debounce shipped a SECOND full-state POST per
   turn for three suggestion strings. It saves locally now; the suggestions reach the server on
   the next turn's POST or any page-hide flush (syncNow on beforeunload/visibilitychange — the
   device-handoff case). A second device pulling MID-session may show the previous turn's
   suggestion buttons: cosmetic, accepted by ruling. */
function saveLocal(){var ok=stageLocalTurn();if(ok)updateCampMeta();if(typeof audioScenePublish==="function")audioScenePublish(ok?"save":"save-failed",!ok);return ok;}
function saveAll(){var ok=saveLocal();if(typeof storageAdapter!=="undefined")storageAdapter.syncToServer();return ok;}
// #12 — append-only campaign transcript: the verbatim prose record for the story compiler (#11) + cross-device
// completeness. Lives in worldState (rides in the sync blob). Written from the turn sources (sendAction/beginAdventure),
// NOT addMsg — addMsg re-fires when the last turns are re-rendered on reload, which would double-count.
// GM entries also get a write-time entity index (.e) from the RAW response — #27 Phase 1
// retrieval keys on it. Indexed regardless of the rag flag so the index is ready whenever
// the flag flips on; callers pass the pre-cleanTxt response as `raw` (falls back to the
// cleaned text, which still supports the known-NPC name scan).
// [RETCON:] de-index (RAG_MEMORY §5): a prose correction leaves BOTH versions of a scene in the
// transcript. When the GM emits the tag, mark the correcting entry AND the immediately preceding
// GM entry (the likely superseded narration) so ragRetrieve never serves either as episodic
// truth. `rc` rides at the top level of the entry — additive, invisible to everything but retrieval.
function logTranscript(role,text,raw,taMin,meta){var _bk=!!(meta&&meta.bookkeeping);if(!worldState||(!text&&!_bk)){if(worldState&&meta&&meta.replaceRefusal&&typeof console!=="undefined")console.warn("[transcript] a refusal's replacement had no narration to put in the book (tags only) — the refused entry stays as turn "+worldState.turn+"'s record; its tags were applied (audit U3)");return;}if(!worldState.transcript)worldState.transcript=[];
  /* audit 2026-11-19, U3: meta.replaceRefusal — this entry takes the PLACE of the refused GM entry of the same turn (the last
     one in the book), so the record holds what the player read, once. Only that exact entry is ever replaced; anything else
     is appended as usual, and said. */
  var _rlAt=-1;if(meta&&meta.replaceRefusal&&role==="gm"){var _rlT=worldState.transcript,_rlL=_rlT[_rlT.length-1];if(_rlL&&_rlL.r==="gm"&&_rlL.rf&&_rlL.t===worldState.turn)_rlAt=_rlT.length-1;else if(typeof console!=="undefined")console.warn("[transcript] a refusal's replacement found no refused entry for turn "+worldState.turn+" to replace — appended instead (audit U3)");}
  var _e={t:worldState.turn,r:role,x:String(text||"").trim()};if(_bk)_e.bk=1;if(meta&&meta.refusal)_e.rf=1;if(meta&&meta.denouement)_e.den=1;/* #301: the campaign's last GM entry — the story compiler prints it as the final chapter *//* #197: an in-band model refusal — non-canon; ragRetrieve never serves rf entries */if(role==="gm"&&!_bk&&typeof ragEntitiesFromRaw==="function")_e.e=ragEntitiesFromRaw(raw||text);
  if(role==="gm"&&typeof _lastTurnModel!=="undefined"&&_lastTurnModel)_e.m=_lastTurnModel;/* #45: attribute the narration to the model that wrote it (additive, like .e) */
  /* #105b: minutes the campaign clock actually moved on this turn. Stamped even when ZERO — a
     no-[TIME_ADVANCE:] turn is the silent-failure class this field exists to expose, so absence
     of movement must be RECORDED, not inferred from a missing key (a missing key can't be told
     apart from a pre-feature entry). Measured as a clock delta by the caller rather than parsed
     from the tag, so a [REST:long] dawn roll is captured too. Additive, like .e/.m/.v/.sp —
     and because it lands at PUSH time, transcript.length changes and the compression memo
     misses on its own (no invalidateTranscriptMemo needed; that trap is post-stamp only). */
  if(role==="gm"&&typeof taMin==="number"&&isFinite(taMin))_e.ta=Math.max(0,Math.round(taMin));
  /* #106b: the ABSOLUTE clock when this turn was narrated, so a transcript rebuilt on reload can
     caption each past turn with the time it actually happened. Distinct from .ta on purpose:
     .ta is what the turn CHARGED (the diagnostic, and not derivable across gaps or imports),
     .ck is WHEN it was (the display anchor). Entries older than this field simply render with
     no timestamp — the caption degrades to the bare turn number rather than guessing. */
  if(role==="gm"&&typeof clockNow==="function")_e.ck=clockNow();
  /* #206 (owner ruling 2026-09-09: "stamp both going forward"): where the frame was, what the sky did, who was
     there — so a past scene can be painted from its own facts instead of today's. l/sl/w only when set; p = the
     living party's names. Entries older than these fields approximate (renderContextForTurn, game.js). */
  if(role==="gm"&&!_bk&&worldState.world){if(worldState.world.location)_e.l=worldState.world.location;if(worldState.world.sublocation)_e.sl=worldState.world.sublocation;if(worldState.world.weather)_e.w=worldState.world.weather;
    if(typeof livingPartyCompanions==="function"){var _pp=livingPartyCompanions().map(function(n){return n.name;});if(_pp.length)_e.p=_pp;}}
  if(role==="gm"&&typeof APP_VERSION!=="undefined")_e.v=APP_VERSION;/* #45b: engine version per turn — "what version was the phone on?" is now answerable from any export */
  if(role==="gm"&&/\[RETCON:/i.test(String(raw||""))){_e.rc=1;
    /* #187④a (v1.618): the tag is TURN-ADDRESSED when its payload ends in |<number> —
       [RETCON:the vault was never opened|1612] rc-marks every GM entry of turn 1612 instead of
       the immediately preceding one, so a LATE correction de-indexes the right scene (Sol's
       objection to delayed tags was an artifact of adjacency addressing — the medicine landed
       on the wrong patient). The bare one-field form keeps its exact adjacency behavior. A
       parsed turn NEVER falls back to adjacency: if the named turn has no GM entry, warn loudly
       and mark only the correcting response (eating turns the GM did not name is the exact
       class the extension exists to kill). All marks route through the #177 seam. */
    var _tr=worldState.transcript,_bi;
    var _rpM=String(raw).match(/\[RETCON:([^\]]*)\]/i),_rpWhat=_rpM&&_rpM[1]?_rpM[1].trim():"",_rpTm=_rpWhat.match(/^(.*\S)\s*\|\s*(\d{1,6})\s*$/);
    if(_rpTm){
      var _rpTurn=parseInt(_rpTm[2],10),_rpHits=0;_rpWhat=_rpTm[1].trim();
      for(_bi=_tr.length-1;_bi>=0;_bi--){
        if(_tr[_bi].t<_rpTurn)break;
        if(_tr[_bi].r==="gm"&&_tr[_bi].t===_rpTurn){(function(ix){if(typeof mutateTranscriptEntry==="function")mutateTranscriptEntry(_tr,ix,function(pe){pe.rc=1;});else _tr[ix].rc=1;})(_bi);_rpHits++;}
      }
      if(!_rpHits&&typeof console!=="undefined")console.warn("[retcon] turn-addressed [RETCON:…|"+_rpTurn+"] names a turn with no GM entry (range 1.."+worldState.turn+") — only the correcting response was de-indexed; NO adjacency fallback");
    }else{
      for(_bi=_tr.length-1-(_rlAt>=0?1:0)/* U3: the refused entry being replaced is not the scene a retcon corrects */;_bi>=0;_bi--){if(_tr[_bi].r==="gm"){if(typeof mutateTranscriptEntry==="function")mutateTranscriptEntry(_tr,_bi,function(pe){pe.rc=1;});else _tr[_bi].rc=1;break;}}/* #177: routed through the seam — the rc-mark was memo-safe only by ADJACENCY to this call's own append (length changes → miss); the accessor makes it safe by construction */
    }
    /* #147: the de-index above removes the false scene from retrieval — correct, but it leaves
       the corrected truth riding only the rolling session tail + one unverified extraction.
       Pin it: the tag's what-half injects as CORRECTION IN FORCE (buildRetconPinBlock, api.js)
       until a summarize files it or the RETCON_PIN_SHELF expires — every exit archives to
       memory.archive.retconPins. Single slot: a newer retcon rotates the prior into the archive. */
    if(_rpWhat){if(worldState.retconPin&&typeof memArchive==="function")memArchive().retconPins.push(worldState.retconPin);worldState.retconPin={what:_rpWhat,turn:worldState.turn};}}
  if(_rlAt>=0){mutateTranscriptEntry(worldState.transcript,_rlAt,function(old){var k;for(k in old)if(Object.prototype.hasOwnProperty.call(old,k))delete old[k];for(k in _e)if(Object.prototype.hasOwnProperty.call(_e,k))old[k]=_e[k];});return;}
  worldState.transcript.push(_e);}
/* #177: THE sanctioned mutator for an EXISTING transcript entry. The compression memo keys on
   (array ref, length, last-entry ref, last-entry .x), so an in-place field edit on an OLD entry
   is invisible to it — every such write routes HERE so invalidation is owned by this seam, not
   by call-site discipline (entry-4 ★: the failure class is a stale compressed blob silently
   persisting AND syncing — compressWorldStateSnapshot serves both exits). `tr` is the entry's
   OWNING array, passed by the caller who captured the entry — never assumed from the global
   (a campaign switch between capture and mutation would invalidate the wrong memo).
   ONE documented exception bypasses this seam: ragRetrieve's lazy .e backfill (memory.js) —
   idempotent, and a memoized blob missing backfilled .e is ACCEPTED by the audit ruling. */
function mutateTranscriptEntry(tr,i,fn){
  if(!tr||!tr.length||i<0||i>=tr.length||typeof fn!=="function")return false;
  fn(tr[i]);
  if(typeof serializeWorldState!=="undefined"&&serializeWorldState.invalidateTranscriptMemo)serializeWorldState.invalidateTranscriptMemo(tr,i);/* #272 D2: the index makes the invalidation segment-precise */
  return true;
}
// #9: stamp the speaker map onto a GM entry AFTER logTranscript wrote it. Additive field,
// exactly like .e/.m/.v above. The invalidate is LOAD-BEARING, not housekeeping: without it the
// next saveCore re-serves the stale compressed blob and every speaker map is silently lost at
// the localStorage boundary (engine-tested). #177: `tr` = the entry's OWNING array, captured
// with the entry — the old form invalidated whatever the GLOBAL pointed at during the stamp,
// which desyncs under any capture-to-stamp gap (the derive is synchronous today; structural
// beats latent). Falls back to the global for legacy callers, loudly when the entry isn't in it.
function stampTranscriptSpeakers(entry,sp,tr){
  tr=tr||(typeof worldState!=="undefined"&&worldState?worldState.transcript:null);
  if(!entry||!sp||!tr||!tr.length)return false;
  var i=tr.indexOf(entry);
  if(i<0){
    if(typeof console!=="undefined")console.warn("[transcript] speaker stamp: entry is not in the given array — stamping in place; memo for that array invalidated defensively");
    entry.sp=sp;
    if(typeof serializeWorldState!=="undefined"&&serializeWorldState.invalidateTranscriptMemo)serializeWorldState.invalidateTranscriptMemo(tr);
    return true;
  }
  return mutateTranscriptEntry(tr,i,function(e){e.sp=sp;});
}
// Schema migrations for worldState — fills fields added by later versions. Runs on every
// load AND on save import (importSave previously skipped these — audit #15). Operates on
// the global worldState; returns true if anything was modified.
/* #100 (v1.473): the Berserker CLASS was renamed Primal (the class spans rage/beast/weather;
   "Berserker" survives as its rage archetype). Display nms tightened: Totem Warrior→Totemborn,
   Storm Herald→Stormcaller; Trickery Domain→Subjugation Domain (#72, 2026-07-31).
   ARCHETYPE IDS RENAME WITH THEIR NMS (law changed v1.506, user decree — "I don't like the
   archetype id and name not matching. Let's fix that everywhere."): the id must be a word of
   its display nm (engine-test-pinned), so a display rename now renames the id too, and
   ARCHETYPE_ID_RENAMES below is what keeps old saves from orphaning — character.archetype
   carries the id, and every load/import funnel heals it here. This is THE rename function:
   migrateWorldState (saves / .tnd imports / server pulls) applies it to the player + every
   companion sheet; showCharImportPreview (the .char file + library import funnel) and
   checkLegacyCharacter (the legacy-pool draw) call it directly. Returns true if anything moved. */
var CLASS_RENAMES={"Berserker":"Primal"};
var ARCHETYPE_NM_RENAMES={"Totem Warrior":"Totemborn","Storm Herald":"Stormcaller","Trickery Domain":"Subjugation Domain","Shadow Weaver":"Entropist"};
var ARCHETYPE_ID_RENAMES={"totem":"totemborn","frenzy":"berserker","stormherald":"stormcaller","trickery":"subjugation","shadowweaver":"entropist"};
/* #101 (v1.479, generalizing the v1.478 Fire Bolt point-fix): spell display labels used to embed
   mechanics in a parenthetical — "Fire Bolt (d10 fire, 120ft)" — a second copy of dice/range that
   could drift from the capability_bible canon (the only thing the GM's canon block ever reads;
   capBaseName strips the parenthetical on lookup, so an un-migrated save always PLAYED right —
   it just displayed wrong). Now: any stored label whose base name RESOLVES in the bible strips to
   the bare name, and every display derives from the bible at render time. A label that does NOT
   resolve keeps its parenthetical untouched — for a GM-granted custom spell that text is the only
   mechanics anywhere, and destroying it would be silent data loss. */
function migrateSpellDisplayNames(c){
  if(!c||!c.spells)return false;var hit=false,i;
  for(i=0;i<c.spells.length;i++){
    var sp=c.spells[i];if(!sp||!sp.nm)continue;
    var idx=sp.nm.indexOf("(");if(idx<1)continue;
    if(typeof capabilityLookup==="function"&&capabilityLookup(sp.nm)){
      var bare=sp.nm.slice(0,idx).trim();
      if(bare&&bare!==sp.nm){sp.nm=bare;hit=true;}
    }
  }
  if(hit)console.info("[migrate] #101: spell labels stripped to bible bare names on "+(c.name||"character"));
  return hit;
}
/* #221: the capability RENAME walker (v1.763). dev/rename-capability.js rewrites the data files
   atomically and appends {from,to} to data.js CAPABILITY_RENAMES; a saved character still carries
   the OLD display string on spells[].nm / abilities[].nm, where no data-file edit can reach it, and
   a dangling name fails SILENTLY (capabilityLookup null → the spell stops injecting its canon and
   [SPELL_USED:] stops billing mana). Same shape as the #101 walker: base-name match via capBaseName,
   any "(…)" suffix preserved, transitional by construction (the table is purged at release). */
function migrateCapabilityRenames(c){
  if(!c||typeof CAPABILITY_RENAMES==="undefined"||!CAPABILITY_RENAMES.length||typeof capBaseName!=="function")return false;
  var hit=false,lists=[c.spells,c.abilities],li,i,r;
  for(li=0;li<lists.length;li++){var L=lists[li];if(!L)continue;
    for(i=0;i<L.length;i++){var e=L[i];if(!e||!e.nm)continue;
      for(r=0;r<CAPABILITY_RENAMES.length;r++){var rn=CAPABILITY_RENAMES[r];if(!rn||!rn.from||!rn.to)continue;
        if(capBaseName(e.nm)!==capBaseName(rn.from))continue;
        var sfx=e.nm.indexOf("(")>0?" "+e.nm.slice(e.nm.indexOf("(")).trim():"";
        var nn=rn.to+sfx;if(nn===e.nm)break;
        console.info("[migrate] #221 capability rename on "+(c.name||"character")+": \""+e.nm+"\" → \""+nn+"\"");
        e.nm=nn;hit=true;break;}}}
  return hit;
}
function migrateCharClassNames(c){
  if(!c)return false;var hit=false;
  if(CLASS_RENAMES[c.cls]){console.info("[migrate] #100 class rename: "+(c.name||"character")+" "+c.cls+" → "+CLASS_RENAMES[c.cls]);c.cls=CLASS_RENAMES[c.cls];hit=true;}
  if(c.archetypeNm&&ARCHETYPE_NM_RENAMES[c.archetypeNm]){c.archetypeNm=ARCHETYPE_NM_RENAMES[c.archetypeNm];hit=true;}
  if(c.archetype&&ARCHETYPE_ID_RENAMES[c.archetype]){console.info("[migrate] archetype id "+(c.name||"character")+" "+c.archetype+" → "+ARCHETYPE_ID_RENAMES[c.archetype]+" (id↔nm alignment, v1.506)");c.archetype=ARCHETYPE_ID_RENAMES[c.archetype];hit=true;}
  return hit;
}
/* Saved game sheets use display names; the standalone editor also writes ancestry ids.
   Exact field matches preserve custom ancestry text and historical narration. */
var ANCESTRY_RENAMES={"Tiefling":"Cambion","tiefling":"cambion"};
function migrateAncestryNames(c){
  if(!c||!Object.prototype.hasOwnProperty.call(ANCESTRY_RENAMES,c.ancestry))return false;
  var next=ANCESTRY_RENAMES[c.ancestry];
  console.info("[migrate] ancestry rename on "+(c.name||"character")+": "+c.ancestry+" → "+next);
  c.ancestry=next;return true;
}
/* #599 (c): inventoryAdmitWorld(ws, door) → {ok, reason, changed}. THE LOAD DOOR for this campaign's own sheets — the hero,
   every roster sheet, the pending legacy character, every parked fallen sheet (helpers.js worldSheetsOf) — through the ONE
   admission registry (admission.js sheetAdmit) in SAME mode, in place: the pack becomes rows, worn folds into equipped, junk
   is filed as evidence, the sheet is stamped (invHealSheet), and the world is stamped SAVE_VER once every sheet is through.
   ALL OR NOTHING (§5.3): every sheet is CHECKED first (invSheetIssue, read-only); one refusal leaves every pack and the
   world's version exactly as they were and says why — the readers tolerate strings, the writers refuse until the sheet is
   healed. Runs at the local load, the .tnd import, the cloud reconcile and pull (all through migrateWorldState), the checkpoint
   restore, map cleanup's load and the prompt capture (dev/capture-prompt.js). admission.js loads after this file and before
   any of those run; a missing registry fails loudly, never skips (§5.3). */
function inventoryAdmitWorld(ws,door){
  var sheets=worldSheetsOf(ws),i,why="",changed=false,ctx,dropped=0,_entries=0;
  /* review of 2438cfd7: the list heal runs BEFORE the pack check, on its own — the packs are all or nothing, and a world
     whose packs were refused kept its null condition, on which every turn fails (the admission "lists" entry then finds
     nothing left here; it serves the other doors). */
  for(i=0;i<sheets.length;i++)_entries+=sheetListsHeal(sheets[i].sheet);
  for(i=0;i<sheets.length;i++)if(sheetNumbersHeal(sheets[i].sheet))changed=true;/* audit 2026-11-19, H12: with the lists, before the pack check */
  if(_entries){changed=true;if(typeof showToast==="function")showToast("⚠ "+_entries+" unreadable condition entr"+(_entries===1?"y was":"ies were")+" removed from this campaign's sheets on load",9000);}
  for(i=0;i<sheets.length&&!why;i++)why=invSheetIssue(sheets[i].sheet);
  if(why){if(typeof console!=="undefined")console.error("[inventory] "+(door||"load")+": the packs were NOT converted — "+why+"; the save stays at v"+(ws&&ws.ver!==undefined?ws.ver:"?")+" with every pack as it was");
    if(typeof showToast==="function")showToast("⚠ "+why+" — this campaign's items were not converted; repair the sheet and reload",9000);return {ok:false,reason:why,changed:false};}
  for(i=0;i<sheets.length;i++){ctx={door:(door||"load")+" "+sheets[i].who,mode:"same",detach:false,rel:sheets[i].rel,portable:sheets[i].portable,toast:false};
    var a=sheetAdmit(sheets[i].sheet,ctx);
    if(!a.ok){if(typeof console!=="undefined")console.error("[inventory] "+(door||"load")+": "+sheets[i].who+" refused after its pack check passed — "+a.reason);return {ok:false,reason:a.reason,changed:changed};}
    if(ctx.healed)changed=true;dropped+=ctx.portraitsDropped||0;}
  if(ws&&(typeof ws.ver!=="number"||ws.ver<SAVE_VER)){ws.ver=SAVE_VER;changed=true;}
  if(dropped&&typeof showToast==="function")showToast("⚠ "+dropped+" portrait"+(dropped>1?"s were":" was")+" dropped from this campaign on load — not an image",9000);/* #599 (c2), review 5: the door says it ONCE, with the count — the import and the reconcile already did; a console line alone is silent on a phone */
  return {ok:true,reason:"",changed:changed};
}
/* #599 (c2), review 3: a world that holds a ROW is a v11 world wherever it is WRITTEN. After a refused load (one sheet the
   heal cannot prepare) the door leaves `ver` as it was and the writers still prepare a pack on its first write (§2.4) — the
   stored, pushed or exported copy then carried rows under ver 10, and a v10 build would admit it and garble it (§5.4).
   Every write boundary stamps: saveCore, checkpointCapture, the two .tnd exports (ui-files.js), the wire form (_syncNow).
   Returns true when it stamped. */
function inventoryStampWorld(ws){
  if(ws&&ws.itemRegistry&&typeof itemRegistryAdmit==="function")itemRegistryAdmit(ws);
  if(!ws||typeof ws!=="object"||(typeof ws.ver==="number"&&ws.ver>=SAVE_VER))return false;
  var sheets=worldSheetsOf(ws),i;for(i=0;i<sheets.length;i++)if(sheets[i].sheet&&invHoldsRow(sheets[i].sheet.inventory)){ws.ver=SAVE_VER;return true;}
  return false;
}
function migrateWorldState(){
  keyedStores(worldState,"world");keyedStores(memory,"memory");
  if(!worldState||!worldState.character)return false;
  var c=worldState.character,_mig=false;
  if(typeof identityAliasAudit==="function"&&identityAliasAudit())_mig=true;
  if(typeof atlasHeal==="function"&&atlasHeal())_mig=true;
  if(typeof moduleMapHeal==="function"&&moduleMapHeal(worldState,"load"))_mig=true;/* #806: a module's map that no longer matches its own stamp is set aside with its reason; a world with none is not touched *//* #684: the atlas store's shape at every load door — an unreadable one is set aside, loudly */
  if(typeof itemKindsHeal==="function"&&itemKindsHeal(worldState))_mig=true;/* #776: the item-section answers — a record that cannot be read is dropped (said) and the item is asked again */
  if(typeof namesHeal==="function"&&!worldState.nameGate){namesHeal(worldState,memory);_mig=true;}/* #786: a world saved before the name gate - every character play has touched counts as named, once */
  if(typeof stashJournalEnsure==="function"&&stashJournalEnsure(worldState,false))_mig=true;
  /* #100: class rename + spell-label re-sync — player and every NPC sheet (companions AND former
     companions keep working). Both are display-half heals; the injected canon was never wrong. */
  if(migrateAncestryNames(c))_mig=true;
  if(migrateCharClassNames(c))_mig=true;
  if(migrateSpellDisplayNames(c))_mig=true;
  if(migrateCapabilityRenames(c))_mig=true;/* #221 */
  if(worldState.npcs){var _cri,_crs;for(_cri=0;_cri<worldState.npcs.length;_cri++){if(migrateAncestryNames(worldState.npcs[_cri]))_mig=true;_crs=worldState.npcs[_cri]&&worldState.npcs[_cri].charSheet;if(!_crs)continue;if(migrateAncestryNames(_crs))_mig=true;if(migrateCharClassNames(_crs))_mig=true;if(migrateSpellDisplayNames(_crs))_mig=true;if(migrateCapabilityRenames(_crs))_mig=true;}}
  /* #139: alignment axes must AGREE with the displayed label. Creation used to seed 0,0 under a
     non-neutral label, and model-generated companion sheets carry labels with NO axes at all —
     either way the first [ALIGNMENT:] shift recomputed the label from coordinates that never
     produced it (the True-Neutral snap). Reseed ONLY when the axes' own label disagrees with the
     displayed one — a consistent state (Ammut's earned law −3) and an earned return to True
     Neutral both pass through untouched. */
  function _alignHeal(sheet,who){
    if(!sheet)return;
    var lbl=sheet.actualAlignment||sheet.statedAlignment;
    if(!lbl||typeof alignSeedAxes!=="function"||typeof alignLabel!=="function")return;
    var curLaw=(typeof sheet.alignLaw==="number"&&!isNaN(sheet.alignLaw))?sheet.alignLaw:0;
    var curGood=(typeof sheet.alignGood==="number"&&!isNaN(sheet.alignGood))?sheet.alignGood:0;
    if(alignLabel(curLaw,curGood)===lbl){if(sheet.alignLaw!==curLaw||sheet.alignGood!==curGood){sheet.alignLaw=curLaw;sheet.alignGood=curGood;_mig=true;}return;}
    var seed=alignSeedAxes(lbl);
    /* off-grid labels ("Neutral") can never equal alignLabel output — if the seed IS the current
       coordinates, this is as healed as it gets; bail or we reseed-and-log on every load */
    if(seed.law===curLaw&&seed.good===curGood){if(sheet.alignLaw!==curLaw||sheet.alignGood!==curGood){sheet.alignLaw=curLaw;sheet.alignGood=curGood;_mig=true;}return;}
    sheet.alignLaw=seed.law;sheet.alignGood=seed.good;_mig=true;
    console.info("[migrate] #139 alignment axes seeded from label for "+who+": '"+lbl+"' → law "+seed.law+", good "+seed.good);
  }
  _alignHeal(c,c.name||"player");
  if(worldState.npcs){for(var _ali=0;_ali<worldState.npcs.length;_ali++){var _aln=worldState.npcs[_ali];if(_aln&&_aln.charSheet)_alignHeal(_aln.charSheet,_aln.name);}}
  if(typeof c.level!=="number"||isNaN(c.level)){c.level=1;_mig=true;}if(typeof c.xp!=="number"||isNaN(c.xp)){c.xp=0;_mig=true;}
  if(typeof c.maxHp!=="number"||isNaN(c.maxHp)){c.maxHp=(typeof c.hp==="number"&&!isNaN(c.hp)&&c.hp>0)?c.hp:8;_mig=true;}// heal maxHp FIRST (audit E71) — else a NaN maxHp drives hp to NaN on the next [HP:] tag, every load
  if(typeof c.hp!=="number"||isNaN(c.hp)){c.hp=c.maxHp||8;_mig=true;}if(typeof coinHeal==="function"&&coinHeal(c))_mig=true;/* #598: the purse in copper */
  if(!c.abilities){c.abilities=[];_mig=true;}if(!c.spells){c.spells=[];_mig=true;}
  for(var si=0;si<c.spells.length;si++){if(c.spells[si].lvl===0&&c.spells[si].used){c.spells[si].used=false;_mig=true;}}// cantrips never expend
  if(!worldState.npcs){worldState.npcs=[];_mig=true;}if(!worldState.questLog){worldState.questLog=[];_mig=true;}if(!worldState.eventHistory){worldState.eventHistory=[];_mig=true;}if(worldState.world&&!('sublocation' in worldState.world)){worldState.world.sublocation=null;_mig=true;}if(!worldState.campName){worldState.campName=worldState.character.name;_mig=true;}if(!worldState.character.portraitOffset){worldState.character.portraitOffset={x:50,y:50};_mig=true;}if(!worldState.campId){var _aid=getActiveCampId();if(_aid){worldState.campId=_aid;_mig=true;}}if(!worldState.legacyCharsUsed){worldState.legacyCharsUsed=[];_mig=true;}if(!worldState.transcript){worldState.transcript=[];_mig=true;}if(!worldState.renders){worldState.renders=[];_mig=true;}/* #30: saved-render POINTERS ({f,t,k}) — never image bytes; capped at RENDER_PTR_CAP */if(worldState.actStartTurn===undefined){worldState.actStartTurn=0;_mig=true;}if(worldState.pendingLegacy===undefined){worldState.pendingLegacy=null;_mig=true;}if(worldState.questLog){var _ql;for(_ql=0;_ql<worldState.questLog.length;_ql++){if(!worldState.questLog[_ql].objectives){worldState.questLog[_ql].objectives=[];_mig=true;}if(worldState.questLog[_ql].desc===undefined){worldState.questLog[_ql].desc="";_mig=true;}}}
  if(!worldState.usage){worldState.usage=blankUsage();_mig=true;}
  if(!worldState.sceneRefs&&typeof sceneRefsEnsure==="function"){sceneRefsEnsure();_mig=true;}/* #168: loaded campaigns enter referential protection before their first GM response */
  // v1.349 (user call 2026-07-17, after closing #55): episodic memory (RAG) is standard behavior —
  // the toggle UI is gone, so a legacy explicit-OFF would be permanent and invisible. Clear it.
  // ragEnabled()'s default-ON semantics are untouched; `worldState.ragMemory=false` from the console
  // remains a diagnosis-only escape hatch (cleared again on next load by this line).
  if(worldState.lastItemMove){delete worldState.lastItemMove;_mig=true;}/* #481 D1: the retired undo pointer — the move record's tail replaces it */
  if(worldState.ragMemory===false){delete worldState.ragMemory;console.info("[migrate] legacy episodic-memory OFF flag cleared — RAG is standard behavior (v1.349)");_mig=true;}
  /* #63 (v1.304): core memories moved OFF worldState onto the character schema — witnessed-by-all
     (see fileCoreMemory, game.js). The legacy party-shared list is copied to the player and every
     party member's sheet (v1 was shared, so that's the faithful reading), stamped with this
     campaign's name (an import into a FUTURE campaign renders them attributed, not as bogus turn
     numbers), then DELETED — single source; dual-homing is the portrait-lesson drift class.
     Idempotent: the worldState field is gone after the first run. */
  if(!c.coreMemories){c.coreMemories=[];_mig=true;}
  if(worldState.coreMemories){
    var _cmLegacy=worldState.coreMemories,_cmi;
    var _cmCopy=function(owner){if(!owner)return;if(!owner.coreMemories)owner.coreMemories=[];
      var a,b;for(a=0;a<_cmLegacy.length;a++){var _cmM=_cmLegacy[a],_cmDup=false;
        for(b=0;b<owner.coreMemories.length;b++){if(owner.coreMemories[b].turn===_cmM.turn&&owner.coreMemories[b].text===_cmM.text){_cmDup=true;break;}}
        if(!_cmDup)owner.coreMemories.push({text:_cmM.text,turn:_cmM.turn,kind:_cmM.kind,who:_cmM.who,camp:_cmM.camp||worldState.campName||""});}};
    _cmCopy(c);
    var _cmParty=partyCompanionsWithSheets(true);/* dead-check divergence preserved — legacy shared moments copy to dead companions' sheets too (they witnessed them); AUDIT_FABLE_07_16 #6 */
    for(_cmi=0;_cmi<_cmParty.length;_cmi++)_cmCopy(_cmParty[_cmi].charSheet);
    delete worldState.coreMemories;_mig=true;
  }
  /* #23 (v1.296) per-arc pacing clock: backfill startTurn for arcs already active in an existing save.
     Stamp at the CURRENT turn (not a guessed origin) — the true start of a long-running arc is unknowable
     and any earlier guess would false-fire the nudge on a legitimately-young later arc. So existing saves
     start their arc clock at load: the nudge kicks in ARC_TURN_BUDGET turns on. The per-act nudge (already
     firing on any over-budget act) covers the interim. New/transitioned arcs get an accurate stamp. */
  if(worldState.skeleton&&worldState.skeleton.acts){var _sa,_sr;for(_sa=0;_sa<worldState.skeleton.acts.length;_sa++){var _arcs=worldState.skeleton.acts[_sa].arcs||[];for(_sr=0;_sr<_arcs.length;_sr++){if(_arcs[_sr].status==="active"&&_arcs[_sr].startTurn===undefined){_arcs[_sr].startTurn=worldState.turn;_mig=true;}}}}
  if(!c.aliases){c.aliases=[];_mig=true;}/* #47 epithets — schema field so titles survive PC↔NPC swaps */
  /* #73 campaign clock: the elapsed-time counter + scheduler. min=0 = campaign start. Additive —
     an old save simply starts its clock at load (min 0, labelled Day 1 since the v1.498 1-based
     relabel), and buildClockBlock renders nothing until
     time is advanced or something is scheduled, so the prompt stays byte-clean for untouched saves. */
  /* #274 (Fable f63): ABSENT is not CORRUPT. A save with no clock mints one silently as before;
     a clock that is PRESENT but whose scalar is unreadable goes through clockRescueCorrupt —
     preserved, shouted, and rebuilt carrying whatever schedule/repairs survived. Wiping the
     receipts also disarmed #146's own double-fire protection, so the silent reset was the worse
     failure of the two. typeof-guarded because clock.js loads after state.js; if it is somehow
     absent the reset still shouts rather than going quiet again. */
  if(!worldState.clock){worldState.clock={min:0,schedule:[]};_mig=true;}
  else if(typeof worldState.clock.min!=="number"||isNaN(worldState.clock.min)){
    if(typeof clockRescueCorrupt==="function")worldState.clock=clockRescueCorrupt(worldState.clock);
    else{if(typeof console!=="undefined")console.error("[clock] clockRescueCorrupt unavailable — a corrupt campaign clock was reset WITHOUT preserving its deadlines or #146 receipts (#274)");worldState.clock={min:0,schedule:[]};}
    _mig=true;
  }
  if(!worldState.clock.schedule){worldState.clock.schedule=[];_mig=true;}
  /* #146: timeline invariant diagnostics — WARN on every load while an impossible chronology
     stands (schedule born after now / due before born — the double-repair class the t1549 save
     carried). NEVER auto-heal: the scalar and the anchors are adjudication evidence; the ONE
     sanctioned fix is an idempotent clockRepair() transaction. typeof-guarded because clock.js
     loads after state.js, but migrate runs at init — long after every script is in. */
  if(typeof clockTimelineAnomalies==="function"){var _caL=clockTimelineAnomalies(worldState.clock),_caI;for(_caI=0;_caI<_caL.length;_caI++){console.warn("[clock] TIMELINE ANOMALY (#146, not auto-healed): "+_caL[_caI]+" — repair/migration defect; adjudicate from the transcript ck stamps, then apply ONE clockRepair()");}if(_caL.length&&typeof showToast==="function")showToast("⏱ Campaign-clock anomaly detected — see console (#146)");}
  /* #217: collapse near-duplicate schedule entries a pre-fold save carries (rows only, pre-images
     archived — the #146 rule protects the scalar/anchors and this touches neither). */
  if(typeof scheduleDedupSweep==="function"&&scheduleDedupSweep()>0)_mig=true;
  // UA26 multi-foe combat (v1.264): wrap a flat legacy in-flight combat object into the foes[]
  // shape. Idempotent — .foes presence short-circuits, so a re-run can never double-wrap.
  if(worldState.combat&&!worldState.combat.foes){var _oc=worldState.combat;worldState.combat={round:_oc.round||1,engaged:null,foes:[_oc]};_mig=true;}
  // Known issue #3 dedupe: companion portraits were stored 2× (npc.portrait + charSheet.portrait,
  // ~22-52KB each). charSheet.portrait is now the single home for any NPC with a sheet — move a
  // lone npc.portrait in, then drop the duplicate. Display reads go through npcPortrait() (helpers).
  var _pn;for(_pn=0;_pn<worldState.npcs.length;_pn++){var _pnp=worldState.npcs[_pn];
    if(_pnp&&_pnp.charSheet&&!_pnp.charSheet.aliases){_pnp.charSheet.aliases=[];_mig=true;}/* #47 — sheets stay sympatico across swaps */
    if(_pnp&&_pnp.charSheet&&!_pnp.charSheet.coreMemories){_pnp.charSheet.coreMemories=[];_mig=true;}/* #63 — same sympatico rule */
    if(_pnp&&_pnp.charSheet&&_pnp.portrait){
      if(!_pnp.charSheet.portrait)_pnp.charSheet.portrait=_pnp.portrait;
      _pnp.portrait=null;_mig=true;
    }}
  // XP floor invariant: xp must be ≥ the current level's threshold. Player creation enforces
  // this (char-creation floors starting XP) but companion sheets never did — an imported Lv7
  // sheet with xp below XP_LEVELS[6] rendered a negative→full XP bar (the Morwen lie) and
  // implied more progress than existed. Floor, don't relevel: the character KEEPS the level
  // they've been played at; progress toward the next one restarts from the floor.
  function _xpFloor(ch){if(!ch||typeof ch.level!=="number")return;var fl=classXpLevels()[ch.level-1]||0;if(typeof ch.xp!=="number"||ch.xp<fl){ch.xp=fl;_mig=true;}}/* C6 ② */
  _xpFloor(worldState.character);
  for(_pn=0;_pn<worldState.npcs.length;_pn++){if(worldState.npcs[_pn]&&worldState.npcs[_pn].charSheet)_xpFloor(worldState.npcs[_pn].charSheet);}
  // P6 retro-clamp: pre-v1.211 saves carry sentence-length NPC statuses that ride the roster every
  // turn until the GM next re-emits the tag. clampNpcMood lives in memory.js (loaded after state.js
  // but present by the time this runs on load); guard for the edge where it isn't.
  if(typeof clampNpcMood==="function"){for(_pn=0;_pn<worldState.npcs.length;_pn++){var _cn=worldState.npcs[_pn];if(_cn&&_cn.status){var _cs=clampNpcMood(_cn.status);if(_cs!==_cn.status){_cn.status=_cs;_mig=true;}}}}
  /* #599 (c): THE LOAD IS A DOOR — this campaign's own sheets enter the admission registry in SAME mode, in place
     (inventoryAdmitWorld): the pack becomes rows, worn folds into equipped, junk is filed as evidence, the sheet is stamped,
     and the world is stamped v11 once every sheet is through. The #50(d) duplicate fold lives in that heal now (invRows
     folds same-key entries). A refusal is said and leaves every pack and the world's version as they were. */
  var _lsa=inventoryAdmitWorld(worldState,"load");if(_lsa.changed)_mig=true;
  if(_lsa.ok&&typeof itemRegistryAdmit==="function"&&itemRegistryAdmit(worldState,memory))_mig=true;
  if(_lsa.ok&&typeof knowledgeAdmit==="function"&&knowledgeAdmit(worldState,memory))_mig=true;
  // B3 (v1.361): NPC death became a first-class flag — stamp it from legacy death statuses so old
  // saves' dead NPCs join the DECEASED canon (they were roster-hidden by a status regex before).
  // dead=true means "died before the flag existed" (turn unknown). Statuses the new detection
  // EXCLUDES ("half-dead, bleeding out", "wants you dead") deliberately REGAIN the living roster —
  // the old regex was wrongly hiding living NPCs. Memory-side mirror lives in healMemory()
  // (memory parses AFTER this runs in loadState).
  if(worldState.npcs&&typeof npcDeadStatus==="function"){var _bdi;for(_bdi=0;_bdi<worldState.npcs.length;_bdi++){var _bdn=worldState.npcs[_bdi];
    if(_bdn&&!_bdn.dead&&npcDeadStatus(_bdn.status)){_bdn.dead=true;_mig=true;if(typeof console!=="undefined")console.warn("[migrate] B3: legacy dead status on "+_bdn.name+" — DECEASED flag stamped");}}}
  // v1.379 (mood/relation separation): repair MOOD fields that accumulated RELATION vocabulary
  // while the format forced a value into every slot. Runs AFTER the B3 death scan on purpose —
  // npcDeadStatus must see the original string, since a death word could sit beside a relation
  // word ("slain, enemy") and stripping first would not change that outcome but ordering it this
  // way keeps the death detection reading exactly what the GM wrote. Repairs to EMPTY are the
  // intended result for a character whose whole "mood" was a relation word; empty is legal now
  // (render guards skip it) and the mood audit refills party members.
  if(worldState.npcs&&typeof stripRelWordsFromMood==="function"){var _mri;for(_mri=0;_mri<worldState.npcs.length;_mri++){var _mrn=worldState.npcs[_mri];
    if(!_mrn||!_mrn.status)continue;
    var _mrClean=stripRelWordsFromMood(_mrn.status);
    if(_mrClean!==_mrn.status){if(typeof console!=="undefined")console.warn("[migrate] mood/relation: "+_mrn.name+" mood \""+_mrn.status+"\" → "+(_mrClean?"\""+_mrClean+"\"":"(empty — the whole field was a relation word)"));_mrn.status=_mrClean;_mig=true;}}}
  // v1.381: backfill the mood-age stamp. Set at the CURRENT turn, not 0 — a long-standing mood's
  // true origin is unknowable, and the #23 arc-clock precedent chose the same tradeoff ("fails
  // late, not early"): a stale mood waits one audit window rather than every party member being
  // flagged at once on the upgrade turn. Characters repaired to an EMPTY mood are unaffected by
  // this choice — the audit treats empty as due immediately, so they refresh in the first window.
  if(worldState.npcs){var _msi;for(_msi=0;_msi<worldState.npcs.length;_msi++){var _msn=worldState.npcs[_msi];
    if(_msn&&_msn.statusTurn===undefined){_msn.statusTurn=_msn.status?(worldState.turn||0):0;_mig=true;}}}
  /* #194: the presence epoch — the WHOLE migration is one scalar. NOTE the contrast with the
     v1.381 backfill above: that stamp FABRICATED a per-record turn (12 of 49 NPCs collide at
     t867 on the live save); presence records nothing per-record — it records where the old
     world ended. Evidence grade is DERIVED from turn-vs-epoch at read time (identity.js), so
     zero records are rewritten, the migration is idempotent and fold-safe. Ruling ③'s tentative
     fail-open grandfathering was flipped to FAIL-CLOSED at v1.760 (2026-09-01): a pre-epoch stamp
     authorizes no death; re-witnessing is the way back in. */
  if(typeof worldState.presenceEpoch!=="number"){
    worldState.presenceEpoch=(typeof worldState.turn==="number")?worldState.turn:0;
    worldState.presenceVer=1;_mig=true;
    if(typeof console!=="undefined")console.info("[presence] #194 epoch set at t"+worldState.presenceEpoch+" — every earlier statusTurn/lastSeen/guestbook stamp is legacy-grade (refused as death evidence since v1.760 — re-witnessing restores it)");
  }else if(worldState.presenceVer===undefined&&(worldState.turn||0)>worldState.presenceEpoch){
    /* Old-client tripwire: a blob that lost its version marker while play advanced may carry
       mention-grade stamps at turns > epoch, which turn-derived grading would mis-label
       witnessed. Advancing the epoch re-labels that whole stretch legacy — the conservative
       (fail-open) direction. This re-labels; it cannot repair. Honest limit. */
    if(typeof console!=="undefined")console.warn("[presence] #194 epoch advanced t"+worldState.presenceEpoch+" → t"+worldState.turn+" — presenceVer was missing with play beyond the epoch (old-client writes presumed; the stretch is re-graded legacy)");
    worldState.presenceEpoch=worldState.turn;worldState.presenceVer=1;_mig=true;
  }
  if(typeof worldState.presenceEpoch==="number"&&(worldState.turn||0)<worldState.presenceEpoch&&typeof console!=="undefined")
    console.warn("[presence] #194 worldState.turn ("+worldState.turn+") is BEHIND the presence epoch ("+worldState.presenceEpoch+") — a rolled-back or hand-edited turn counter silently promotes legacy records to witnessed grade; verify this save");
  /* #168 W7: descriptor → {bond,dynamic} is a lossless schema migration owned by the one
     relationship adapter. identity.js loads after this file but before loadState runs. */
  if(typeof relationshipMigrateWorld==="function"){
    var _relBefore=JSON.stringify([c.relationships,worldState.pendingLegacy&&worldState.pendingLegacy.relationships,worldState.npcs.map(function(n){return n&&n.charSheet?n.charSheet.relationships:null;})]);
    relationshipMigrateWorld();
    var _relAfter=JSON.stringify([c.relationships,worldState.pendingLegacy&&worldState.pendingLegacy.relationships,worldState.npcs.map(function(n){return n&&n.charSheet?n.charSheet.relationships:null;})]);
    if(_relBefore!==_relAfter)_mig=true;
  }
  /* #436: item canon clobbered by the mixed =/: [ITEM_DEF:] read ("effect: value:250 gp" — nine
     accepted entries across three campaigns) unseals here: the price moves into value, the effect
     becomes N/A, so the entry stops injecting and Define can rebuild it from the story. The pending
     queue heals the same way. Idempotent; helpers.js loads before this file. */
  if(typeof itemBibleHeal==="function"){
    if(worldState.itemBible&&itemBibleHeal(worldState.itemBible).length)_mig=true;
    if(worldState.pendingItemDefs){var _ihP={},_ihi;for(_ihi=0;_ihi<worldState.pendingItemDefs.length;_ihi++){var _ihp=worldState.pendingItemDefs[_ihi];if(_ihp&&_ihp.entry)_ihP[_ihp.key||("pending "+_ihi)]=_ihp.entry;}
      if(itemBibleHeal(_ihP).length)_mig=true;}
  }
  if(typeof healEndingMoments==="function"&&healEndingMoments(worldState,memory))_mig=true;
  return _mig;
}
/* JP0-4 (joint review 2026-08-27, Sol P0-02) — NO SILENT FAILURES at the recall-store boundary.
   loadState parses each side key in its OWN try/catch (E73: a corrupt memory/session key must
   never discard a good worldState — that isolation is right and is untouched here), but both
   catch arms were SILENT and destroyed the evidence: sessionLog became [], memory became
   blankMemory(), the player saw a healthy-looking campaign, and the very next save persisted the
   blank over whatever was recoverable. This mirrors the UA3 transcript rescue above: stash the
   original bytes under a bounded per-campaign key, shout on BOTH channels, THEN degrade so the
   campaign still loads.
   ONE slot per tier per campaign, and a newer corruption OVERWRITES — the opposite of UA3 on
   purpose: a rescued transcript is PREPENDED to whatever survived, so there the oldest blob holds
   the longest record, whereas these two stores are replaced wholesale, so the newest corrupt bytes
   are the most complete picture of what was lost.
   Deliberately NO recovery UI in this pass (that flow is Fable's design): rescue + loud degrade is
   the whole deliverable, and nothing in the app ever deletes these keys — a later recovery flow
   is the only thing that should. */
// Queue entry 25 (JP0-4 probe 1): a rescue written into the in-memory fallback (private mode, quota) does not
// survive a reload — say so instead of folding it into "a backup was kept". Pure copy, engine-tested.
function rescueKeptText(kept,volatile){if(!kept)return " and could NOT be backed up.";return volatile?" \u2014 a backup of the unreadable data was kept for this session only (private mode or storage full; it will not survive a reload).":" \u2014 a backup of the unreadable data was kept.";}
function rescueCorruptStore(tier,raw,err){
  var label=(tier==="sess")?"session log":(tier==="mem")?"long-term memory":tier;
  var rk=STORE_RESCUE_K+tier+"_"+((typeof getActiveCampId==="function"&&getActiveCampId())||"default");
  var kept=false;
  if(typeof raw==="string"&&raw.length){try{store.set(rk,raw);kept=store.get(rk)===raw;}catch(e2){kept=false;}}
  if(typeof console!=="undefined")console.error("[save] the "+label+" store could not be parsed — "+(kept?("the unreadable original is preserved under "+rk):"the unreadable original could NOT be preserved")+"; this campaign loads with an EMPTY "+label,err);
  if(typeof showToast==="function")showToast("⚠ Your "+label+" could not be read"+rescueKeptText(kept,!!(kept&&_mKeys[rk]))+" The campaign is loading without it.");
  return kept;
}
// #300 — CHECKPOINTS (the last camp). ONE snapshot per campaign: worldState minus the transcript and
// the observational rings, plus sessionLog and memory, taken at Rest / [REST:long] / an act close / the
// campaign start. Transport is the caller's (game.js takeCheckpoint → IndexedDB + the server; NEVER
// localStorage — the quota death class); this module holds the in-memory copy and the pure capture /
// restore. Restore NEVER rewinds the turn counter (a restored save is newer by turn, so the CAS sync
// guard needs no special case) and marks every transcript entry after the camp `db` — the dead branch
// stays in the book, RAG never serves it, the story compiler prints it as the branch that ended.
var CHECKPOINT_STRIP=["transcript","tagLog","noteLog","usage","healthLog","renders","lastActions","checkpointDue","deathPending","downed","respawnNote","mpFallen"];
var _checkpointMem=null;
/* Audit D1/D9 — THE gate every snapshot passes before it can be held or restored. The holder was a
   bare module global scoped to nothing: a mid-session campaign switch left campaign A's camp in it,
   and dying in campaign B restored A's world RE-STAMPED with B's campId — saveAll then wrote A's
   state into B's keys and POSTed it at B's higher turn, so even the CAS guard waved it through. The
   snapshot has carried `campId` and `v` since #300 and NOTHING read either. Both are read here now:
   a foreign campaign is refused, and so is a snapshot written by a NEWER build than this one (a v2
   camp restoring blind into a v1 reader is silent corruption, not compatibility). Pure — the two
   consumers (checkpointHold, checkpointRestore) share one verdict. */
function checkpointAcceptable(snap){
  if(!snap||!snap.ws)return {ok:false,reason:"no snapshot"};
  var myVer=(typeof CHECKPOINT_VER==="number")?CHECKPOINT_VER:1,snapVer=(typeof snap.v==="number")?snap.v:1;
  if(snapVer>myVer)return {ok:false,reason:"that camp was written by a newer version of the game (snapshot v"+snapVer+", this build reads v"+myVer+")"};
  var live=(typeof worldState!=="undefined"&&worldState&&worldState.campId)||null;
  if(snap.campId&&live&&snap.campId!==live)return {ok:false,reason:"that camp belongs to another campaign ("+snap.campId+"; this campaign is "+live+")"};
  /* #599 (a), review R13: the nested world and its sheets are gated at the HOLD too, not only at the restore — a newer camp is
     never held through the escort scene only to refuse at its end. One parse; a camp is held once per boot. */
  if(typeof snap.ws==="string"){var _hv=null;try{_hv=JSON.parse(snap.ws);}catch(e){_hv=null;}var _hvi=_hv?worldVersionIssue(_hv):"";if(_hvi)return {ok:false,reason:_hvi};}
  return {ok:true};
}
/* checkpointHold is the ONE door a transported snapshot (IndexedDB or the server slot, via
   restoreCheckpointHolder in game.js) comes through, so the gate lives here rather than in each
   arm — a refused snapshot is never installed, and the refusal is loud. Returns true when held. */
function checkpointHold(snap){
  if(!snap){_checkpointMem=null;return true;}
  var v=checkpointAcceptable(snap);
  if(!v.ok){if(typeof console!=="undefined")console.warn("[checkpoint] camp REFUSED — "+v.reason+"; nothing is held (audit D1/D9)");return false;}
  _checkpointMem=snap;return true;
}
/* Audit D1: the holder is campaign-scoped by CLEARING it wherever the campaign changes. setActiveCampId
   is that one place (every path — switch, new campaign, import, "play as", the server adopt — goes
   through it), so the clear rides the identity change itself instead of N call sites that can be
   forgotten. The newly active campaign's own camp is re-fetched by restoreCheckpointHolder. */
function checkpointClear(){_checkpointMem=null;}
function checkpointHeld(){return _checkpointMem;}
function checkpointCapture(reason){
  if(!worldState)return null;
  inventoryStampWorld(worldState);/* #599 (c2), review 3: a camp of a world holding a row carries SAVE_VER */
  var ws=ownAssign({},worldState),k;for(k=0;k<CHECKPOINT_STRIP.length;k++)delete ws[CHECKPOINT_STRIP[k]];
  var snap={v:(typeof CHECKPOINT_VER==="number"?CHECKPOINT_VER:1),turn:worldState.turn||0,reason:String(reason||"camp"),at:Date.now(),campId:worldState.campId||null,
    location:(worldState.world&&(worldState.world.sublocation||worldState.world.location))||"",
    ws:JSON.stringify(ws),sl:JSON.stringify(sessionLog||[]),mem:JSON.stringify(memory||{})};
  worldState.checkpoint={turn:snap.turn,reason:snap.reason,at:snap.at,location:snap.location};
  _checkpointMem=snap;
  return snap;
}
/* Audit D2 — a restore is ALL-OR-NOTHING. Every one of these parses used to degrade in place:
   `catch(e){sessionLog=[]}`, `catch(e){memory=blankMemory()}`, `catch(e){}` around healMemory — and
   the caller's saveAll() one line later persisted the blank AND synced it, so an unreadable camp
   (IndexedDB or the server slot) silently destroyed the campaign's long-term memory. This is the
   JP0-4 class rescueCorruptStore closed at the loadState boundary: refuse, say which store failed,
   leave the live state EXACTLY as it was. Nothing here mutates a live object until every part of
   the snapshot has parsed; the heal (the last thing that can throw) rolls the globals back. */
function checkpointRestore(snap,opts){
  opts=opts||{};
  if(!worldState)return {ok:false,reason:"no live campaign"};
  var gate=checkpointAcceptable(snap);
  if(!gate.ok){if(typeof console!=="undefined")console.warn("[checkpoint] restore REFUSED — "+gate.reason+"; the live campaign is untouched (audit D1/D9)");return {ok:false,reason:gate.reason};}
  var live=worldState,liveTurn=live.turn||0,ws,sl,mem,i;
  try{ws=JSON.parse(snap.ws);}catch(e){if(typeof console!=="undefined")console.error("[checkpoint] restore REFUSED — the camp's WORLD could not be read; the live campaign is untouched:",e);return {ok:false,reason:"the camp's world could not be read ("+((e&&e.message)||"unknown")+")"};}
  /* #599 (a): the nested world and sheets were gated by checkpointAcceptable above (one gate for the hold and the restore). */
  try{sl=JSON.parse(snap.sl||"[]");}catch(e){if(typeof console!=="undefined")console.error("[checkpoint] restore REFUSED — the camp's SESSION LOG could not be read; the live campaign is untouched (it used to be blanked here, then saved and synced):",e);return {ok:false,reason:"the camp's session log could not be read ("+((e&&e.message)||"unknown")+")"};}
  if(!Array.isArray(sl)){if(typeof console!=="undefined")console.error("[checkpoint] restore REFUSED — the camp's SESSION LOG is not an array ("+(typeof sl)+"); the live campaign is untouched");return {ok:false,reason:"the camp's session log is not a session log"};}
  try{mem=JSON.parse(snap.mem||"{}");}catch(e){if(typeof console!=="undefined")console.error("[checkpoint] restore REFUSED — the camp's LONG-TERM MEMORY could not be read; the live campaign is untouched (it used to be blanked here, then saved and synced):",e);return {ok:false,reason:"the camp's long-term memory could not be read ("+((e&&e.message)||"unknown")+")"};}
  if(!mem||typeof mem!=="object"||Array.isArray(mem)){if(typeof console!=="undefined")console.error("[checkpoint] restore REFUSED — the camp's LONG-TERM MEMORY is not an object ("+((mem===null)?"null":(Array.isArray(mem)?"array":typeof mem))+"); the live campaign is untouched");return {ok:false,reason:"the camp's long-term memory is not a memory"};}
  var tr=live.transcript||[];
  ws.transcript=tr;ws.turn=liveTurn;
  ws.tagLog=live.tagLog;ws.noteLog=live.noteLog;ws.usage=live.usage;ws.healthLog=live.healthLog;ws.renders=live.renders;
  if(typeof stashJournalEnsure==="function")stashJournalEnsure(ws,false);
  ws.campId=live.campId||ws.campId;ws.campName=live.campName||ws.campName;
  ws.respawns=(live.respawns||0)+1;
  ws.deaths=(live.deaths||[]).concat([{turn:liveTurn,cause:opts.cause||"",camp:snap.turn}]);
  ws.checkpoint=live.checkpoint||{turn:snap.turn,reason:snap.reason,at:snap.at,location:snap.location};
  ws.lastActions=null;ws.combat=null;
  if(live.mpFallen)ws.mpFallen=live.mpFallen;
  var prevWs=worldState,prevSl=sessionLog,prevMem=memory;
  keyedStores(ws,"world");keyedStores(mem,"memory");
  campaignEpochBump();/* audit X: the camp is an older copy of this campaign — a side call started before the death does not belong in it */
  worldState=ws;sessionLog=sl;memory=mem;
  if(typeof healMemory==="function"){try{healMemory();}catch(e){
    worldState=prevWs;sessionLog=prevSl;memory=prevMem;
    if(typeof console!=="undefined")console.error("[checkpoint] restore REFUSED — the camp's LONG-TERM MEMORY could not be healed; the live campaign is rolled back untouched:",e);
    return {ok:false,reason:"the camp's long-term memory could not be prepared ("+((e&&e.message)||"unknown")+")"};
  }}
  /* #599 (c): a camp taken before the row form holds string packs — the restored world's sheets enter the registry in SAME
     mode (the load door), all or nothing; a refusal rolls the live campaign back untouched, like the memory heal above. */
  var _cia=inventoryAdmitWorld(worldState,"checkpoint restore");
  if(_cia.ok&&typeof itemRegistryAdmit==="function"){try{itemRegistryAdmit(worldState,memory);}catch(err){_cia={ok:false,reason:err.message};}}
  if(_cia.ok&&typeof knowledgeAdmit==="function"){try{knowledgeAdmit(worldState,memory);}catch(kerr){_cia={ok:false,reason:kerr.message};}}
  if(!_cia.ok){worldState=prevWs;sessionLog=prevSl;memory=prevMem;
    if(typeof console!=="undefined")console.error("[checkpoint] restore REFUSED — a sheet's pack could not be prepared ("+_cia.reason+"); the live campaign is rolled back untouched");
    return {ok:false,reason:"the camp's items could not be prepared ("+_cia.reason+")"};}
  if(typeof moduleMapHeal==="function")moduleMapHeal(worldState,"checkpoint restore");/* #806, review 2026-12-01, finding 13: a camp's copy of a module's map is checked like a loaded one; one that cannot be used is set aside and said */
  /* Committed from here: the dead branch is marked only once the restore can no longer refuse
     (the marks ride the LIVE transcript array — a refusal after this point would leave the
     surviving campaign's history stamped dead). */
  for(i=0;i<tr.length;i++){if(tr[i]&&typeof tr[i].t==="number"&&tr[i].t>snap.turn)tr[i].db=1;}
  var c=worldState.character;
  if(c){c.hp=c.maxHp;if(typeof manaMax==="function")c.mana=manaMax(c);}
  var where=snap.location||"camp";
  if(typeof fileCoreMemory==="function"&&c)fileCoreMemory("death",c.name,c.name+" died"+(opts.cause?" — "+opts.cause:"")+" — and woke again at "+where+" (turn "+liveTurn+"; respawn "+ws.respawns+" of "+RESPAWNS_PER_CAMPAIGN+").");
  worldState.respawnNote={turn:liveTurn,camp:where,campTurn:snap.turn,cause:opts.cause||"",respawn:ws.respawns};
  return {ok:true,turn:liveTurn,camp:where,respawn:ws.respawns};
}
function loadState(opts){/* opts.screen (the boot): an unreadable save is shown on the refusal screen, so it is not also toasted */
  try{recoverLiveTurn();}catch(err){worldState=null;_versionRefusedLoad=null;refuseUnreadableSave(null,err,"recovered",!!(opts&&opts.screen));return false;}
  liveSaveFailed=null;
  var ws,sl,mm,_mapHealed=false;try{ws=store.get(WSK);sl=store.get(SLK);mm=store.get(MEM_KEY);}catch(e){return false;}
  // Reset the per-campaign sync bookkeeping (audit E32) — loadState runs on init AND on every
  // campaign switch, so the ACK baseline / failure count don't carry across campaigns.
  if(typeof storageAdapter!=="undefined"&&storageAdapter.resetSyncState)storageAdapter.resetSyncState();
  // Parse each key in its OWN try/catch (audit E73): a corrupt memory/session key must NOT discard a
  // good worldState (the old single try returned false with worldState still assigned, so the wizard
  // then overwrote the intact campaign). SLK is parsed BEFORE the migrate/saveCore (audit E36) so a
  // migrate-save persists the loaded log, not the stale global.
  try{sessionLog=sl?JSON.parse(sl):[];}catch(e){rescueCorruptStore("sess",sl,e);sessionLog=[];}/* JP0-4: preserve + shout before degrading */
  campaignEpochBump();/* audit X: whatever loads (or fails to) from here on is another state than the one a side call started in */
  _versionRefusedLoad=null;_unreadableLoad=null;
  try{if(ws){worldState=parseWorldState(ws);restoreTranscriptRescue();/* UA3: BEFORE any migrate-save — preserve the rescued transcript. */if(typeof _sumFails!=="undefined")_sumFails=worldState.summaryFailure&&typeof worldState.summaryFailure.count==="number"?worldState.summaryFailure.count:0;}}catch(e){worldState=null;
    /* #599 (a): the stored save was written by a newer build. Nothing was changed (the gate threw before the first write);
       the reason is kept for the boot, which shows the refusal screen instead of the wizard (ui-boot initState). */
    if(e&&e.incompatible){_versionRefusedLoad=e.message;console.error("[version] local load REFUSED — "+e.message+"; nothing was changed, reload to update");if(typeof showToast==="function")showToast("⚠ "+e.message+VERSION_RELOAD_HINT,9000);}
    else refuseUnreadableSave(ws,e,"read",!!(opts&&opts.screen));/* S3: any other parse failure — cut-off or damaged bytes */
    return false;}
  try{if(mm){memory=JSON.parse(mm);_mapHealed=healMemory();}else memory=blankMemory();}catch(e){rescueCorruptStore("mem",mm,e);memory=blankMemory();}/* JP0-4: covers a heal throw on VALID json too — the bytes are still the only copy */
  if(memoryOwnerMismatch(worldState,memory)){/* #365: loud, attributable, never silent */var _own=(typeof campDisplayName==="function"&&campDisplayName(memory.campId))||memory.campId;console.error("[load] MEMORY OWNER MISMATCH — the live memory is stamped for "+memory.campId+" but the worldState is "+worldState.campId+" (#365). Play would run this campaign on another campaign's canon.");if(typeof showToast==="function")showToast("\u26a0 This campaign's memory belongs to \""+_own+"\" \u2014 Load a saved copy of "+(worldState.campName||"this campaign")+" before playing on (#365).");if(typeof reportError==="function")reportError("memory-owner","memory "+memory.campId+" under worldState "+worldState.campId,{turn:worldState.turn});}
  /* #168 W7: relationship entity migration needs THIS campaign's alias table. Parsing/healing
     memory first prevents the previously active campaign from re-keying the incoming save. */
  try{if(worldState&&migrateWorldState())saveCore();}catch(e){worldState=null;refuseUnreadableSave(ws,e,"prepared",!!(opts&&opts.screen));/* S3: the bytes parsed but a heal threw — the stored save is untouched (saveCore never ran) */return false;}
  /* Persist the pre-image in the world before replacing the stored geography. */
  if(_mapHealed)saveMem();
  if(typeof audioScenePublish==="function")audioScenePublish("load");
  return !!ws&&!!worldState;
}
// Fill the shape defaults an older/foreign memory blob may be missing. Extracted from loadState so
// the server-adopt path can run the same heals (audit E14) — importSave already got migrateWorldState
// (audit #15), but the server reconcile adopted un-migrated, un-healed blobs. Operates on the global.
function healMemory(){
  keyedStores(memory,"memory");
  if(!memory)memory=blankMemory();
  /* audit 2026-11-19, S5: this function fills the lazily added fields but never the six stores every reader assumes, so a
     memory without them (a stored `{}` above all — written by a pull before audit D5) came out "healed" and threw at its
     first reader. An empty shell is no memory: it THROWS here, and every caller already treats a heal throw as an unreadable
     memory (loadState rescues the bytes and says so; checkpointRestore rolls back). A memory missing SOME stores keeps what
     it has and gets the missing ones empty, with a console line. */
  var _hma=memoryAdmit(memory);
  if(_hma.blank)throw new Error("the long-term memory is "+_hma.issue);
  if(_hma.issue&&typeof console!=="undefined")console.warn("[save] the long-term memory was "+_hma.issue+" — those stores start empty; everything else is kept");
  if(!memory.futureEvents)memory.futureEvents=[];
  if(memory.usedNames!==undefined)delete memory.usedNames;/* AUDIT_FABLE_07_16 #12: dead field — nothing ever read or wrote it (name uniqueness moved to nameIdx rotation); heal converges old saves to the canonical shape by removing it */
  if(!memory.map)memory.map={nodes:keyedDict(),edges:[],lastArrivalFrom:null};
  if(!memory.map.edges)memory.map.edges=[];
  if(!memory.map.nodes)memory.map.nodes=keyedDict();
  if(!memory.npcGraph)memory.npcGraph={edges:[],factions:keyedDict(),factionEdges:[],npcFactions:keyedDict()};
  if(typeof memory.nameIdx!=="number")memory.nameIdx=0;
  if(!memory.npcGraph.factions)memory.npcGraph.factions=keyedDict();
  if(!memory.npcGraph.factionEdges)memory.npcGraph.factionEdges=[];
  if(!memory.npcGraph.npcFactions)memory.npcGraph.npcFactions=keyedDict();
  memory.archive=archiveHeal(memory.archive);/* JP0-5: was eleven hand-copied lines that had drifted five categories behind the registry (P12 pre-archive saves still heal here) */
  if(typeof healStashRows==="function")healStashRows();/* #481 D2: legacy "…xN" stash rows → base name + count (qty rows only; adventure rows untouched) */
  // #149: junk-note sweep — the live save carried a literal "none" stateNote on Sandpoint (a
  // no-op that occupies a capped slot and reads as canon). Idempotent; each drop logs.
  if(memory.map&&memory.map.nodes){var _jnk=Object.keys(memory.map.nodes),_jni;for(_jni=0;_jni<_jnk.length;_jni++){var _jnn=memory.map.nodes[_jnk[_jni]];if(_jnn&&Array.isArray(_jnn.stateNotes)&&_jnn.stateNotes.length){var _jnb=_jnn.stateNotes.length;_jnn.stateNotes=_jnn.stateNotes.filter(function(sn){return sn&&String(sn.n||"").trim()&&!/^none[.!]?$/i.test(String(sn.n).trim());});if(_jnn.stateNotes.length<_jnb)console.info("[map] #149: dropped "+(_jnb-_jnn.stateNotes.length)+" junk stateNote(s) on "+_jnk[_jni]);}}}
  // #173: guestbook shape heal + cap enforcement — imports, server blobs and old saves converge
  // to the canonical {turns:[...],resident:bool,agg?:{first,last,count}} record shape. Junk
  // records drop LOUDLY (a silent drop would be this feature failing its own defect class);
  // over-cap turn lists fold their overflow into the aggregate exactly like the write path.
  if(memory.map&&memory.map.nodes){var _gbk=Object.keys(memory.map.nodes),_gbi,_gbj;
    for(_gbi=0;_gbi<_gbk.length;_gbi++){var _gbn=memory.map.nodes[_gbk[_gbi]];
      if(!_gbn||!_gbn.guestbook||typeof _gbn.guestbook!=="object"){if(_gbn&&_gbn.guestbook!==undefined&&(typeof _gbn.guestbook!=="object"||_gbn.guestbook===null)){console.warn("[guestbook] heal: non-object guestbook on "+_gbk[_gbi]+" dropped");delete _gbn.guestbook;}continue;}
      var _gbNs=Object.keys(_gbn.guestbook);
      for(_gbj=0;_gbj<_gbNs.length;_gbj++){var _gbNm=_gbNs[_gbj],_gbR=_gbn.guestbook[_gbNm];
        if(!_gbR||typeof _gbR!=="object"){console.warn("[guestbook] heal: malformed record for '"+_gbNm+"' at "+_gbk[_gbi]+" dropped");delete _gbn.guestbook[_gbNm];continue;}
        var _gbT=[],_gbSeen={},_gbx;
        if(Array.isArray(_gbR.turns)){for(_gbx=0;_gbx<_gbR.turns.length;_gbx++){var _gbV=_gbR.turns[_gbx];if(typeof _gbV==="number"&&isFinite(_gbV)&&!_gbSeen[_gbV]){_gbSeen[_gbV]=1;_gbT.push(_gbV);}}}
        _gbT.sort(function(a,b){return a-b;});
        _gbR.turns=_gbT;_gbR.resident=!!_gbR.resident;
        /* #194: source-provenance heal — rec.by must be an object of turn→string where every
           turn is actually on record; anything else drops (a junk by-map would poison the
           gate's source checks). Bounded by GB_TURN_CAP via the same cap fold below. */
        if(_gbR.by!==undefined){
          if(!_gbR.by||typeof _gbR.by!=="object"||Array.isArray(_gbR.by)){console.warn("[guestbook] heal: junk source map for '"+_gbNm+"' at "+_gbk[_gbi]+" dropped");delete _gbR.by;}
          else{var _gbBk=Object.keys(_gbR.by),_gbbi;for(_gbbi=0;_gbbi<_gbBk.length;_gbbi++){var _gbBt=Number(_gbBk[_gbbi]);
            if(typeof _gbR.by[_gbBk[_gbbi]]!=="string"||!isFinite(_gbBt)||_gbT.indexOf(_gbBt)<0)delete _gbR.by[_gbBk[_gbbi]];}
            if(!Object.keys(_gbR.by).length)delete _gbR.by;}
        }
        if(_gbR.agg&&!(typeof _gbR.agg.first==="number"&&typeof _gbR.agg.last==="number"&&typeof _gbR.agg.count==="number"&&_gbR.agg.count>0)){console.warn("[guestbook] heal: malformed/degenerate aggregate for '"+_gbNm+"' at "+_gbk[_gbi]+" dropped (exact turns kept)");delete _gbR.agg;}
        if(typeof _gbCapFold==="function")_gbCapFold(_gbR);
        if(!_gbR.turns.length&&!_gbR.agg&&!_gbR.resident){console.warn("[guestbook] heal: empty record for '"+_gbNm+"' at "+_gbk[_gbi]+" dropped");delete _gbn.guestbook[_gbNm];}
      }
    }
  }
  // #144A: converge over-cap knowledge lists. Import/blueprint seeding could exceed the cap-12
  // (the live t1549 save carries Frizwick at 18), and the write-site shift sheds only 1/write —
  // an overfilled list stays overfilled forever, shedding one real-play fact per new fact.
  // Oldest overflow → archive (never destroyed), newest 12 stay. Idempotent: converged lists
  // are ≤12, so a second pass churns nothing.
  if(memory.npcs){var _ckk=Object.keys(memory.npcs),_cki;for(_cki=0;_cki<_ckk.length;_cki++){var _ckn=memory.npcs[_ckk[_cki]];if(_ckn&&Array.isArray(_ckn.knowledge)&&_ckn.knowledge.length>12){var _ckOver=_ckn.knowledge.length,_ckd=_ckn.knowledge.splice(0,_ckn.knowledge.length-12),_ckj;for(_ckj=0;_ckj<_ckd.length;_ckj++)memory.archive.npcKnowledge.push({npc:_ckk[_cki],fact:_ckd[_ckj],turn:(typeof worldState!=="undefined"&&worldState&&worldState.turn)||0});if(typeof console!=="undefined")console.info("[memory] #144A: "+_ckk[_cki]+" knowledge over cap ("+_ckOver+") — "+_ckd.length+" oldest archived, newest 12 kept");}}}
  // P6 retro-clamp: sentence-length attitudes from pre-v1.211 extractor runs (memoryNpcDetail injects them).
  if(typeof clampNpcMood==="function"&&memory.npcs){var _ank=Object.keys(memory.npcs),_ai2;for(_ai2=0;_ai2<_ank.length;_ai2++){var _an=memory.npcs[_ank[_ai2]];if(_an&&_an.attitude)_an.attitude=clampNpcMood(_an.attitude);}}
  // B3: mirror worldState DECEASED stamps onto memory.npcs — geography/TOC/detail/graph read the
  // memory-side flag. Runs here (not migrateWorldState) because loadState parses memory AFTER the
  // worldState migrate; idempotent, converges legacy saves in one load.
  if(memory.npcs&&typeof worldState!=="undefined"&&worldState&&worldState.npcs){var _hdi;for(_hdi=0;_hdi<worldState.npcs.length;_hdi++){var _hdn=worldState.npcs[_hdi];if(_hdn&&_hdn.dead&&memory.npcs[_hdn.name]&&!memory.npcs[_hdn.name].dead)memory.npcs[_hdn.name].dead=_hdn.dead;}}
  // v1.379: the memory-side twin of the mood repair above. `attitude` is spec'd as a mood but was
  // OVERWRITTEN with the relation by every [NPC:] tag until v1.379 (and seeded from it), so old
  // saves carry bare relation words there — "enemy" for every villain the party never re-met.
  // Same conservative typed strip; also clears the legacy "unknown" placeholder, which is not a
  // mood. Lands in healMemory because memory parses AFTER migrateWorldState in loadState.
  if(memory.npcs&&typeof stripRelWordsFromMood==="function"){var _mak=Object.keys(memory.npcs),_mai;
    for(_mai=0;_mai<_mak.length;_mai++){var _man=memory.npcs[_mak[_mai]];if(!_man||!_man.attitude)continue;
      var _maClean=(_man.attitude==="unknown")?"":stripRelWordsFromMood(_man.attitude);
      if(_maClean!==_man.attitude){if(typeof console!=="undefined")console.warn("[heal] mood/relation: "+_mak[_mai]+" attitude \""+_man.attitude+"\" → "+(_maClean?"\""+_maClean+"\"":"(empty — awaiting the next summarize)"));_man.attitude=_maClean;}}}
  // v1.383 — ONE-TIME clear on the attitude spec change. Until now the extractor was told to write
  // a "2-4 word mood" into `attitude`, but v1.382 began rendering that field as "toward you:" —
  // a DISPOSITION. Those are different measurements, so every stored value is mislabelled by the
  // new render: Morwen's "cataloguing, wary" described her nature (it echoes her sheet trait almost
  // verbatim), not her opinion of the player, and rendering it as "toward you" quietly turned a
  // character note into an accusation. The extractor spec is corrected in summarize(); these values
  // predate it. Cleared once so nothing lies while the next summarize refills them under the new
  // meaning. MUST stay marker-guarded — an unguarded clear would wipe correct values every load.
  if(memory.npcs&&memory.attitudeSpec!==2){
    var _asK=Object.keys(memory.npcs),_asI,_asN=0;
    for(_asI=0;_asI<_asK.length;_asI++){var _asE=memory.npcs[_asK[_asI]];if(_asE&&_asE.attitude){_asE.attitude="";_asN++;}}
    memory.attitudeSpec=2;
    if(_asN&&typeof console!=="undefined")console.warn("[heal] attitude spec v2 (disposition toward the player, was mood): cleared "+_asN+" value(s) written under the old spec — the next summarize refills them");
  }
  // P7 cleanup: blueprint import (pre-fix) stored each location description TWICE —
  // memory.locations[k].notes AND memory.map.nodes[k].description, byte-identical
  // (~43KB duplicated per ToA campaign, riding every sync POST). The node description
  // is the single home now; drop any note identical to it so existing saves shed the
  // dead weight on load. Runtime event notes (never equal to the canonical text) survive.
  if(memory.locations){
    var _hk=Object.keys(memory.locations),_hi;
    for(_hi=0;_hi<_hk.length;_hi++){
      var _he=memory.locations[_hk[_hi]],_hn=memory.map.nodes[_hk[_hi]];
      if(_he&&_he.notes&&_he.notes.length&&_hn&&_hn.description){
        var _hj;for(_hj=_he.notes.length-1;_hj>=0;_hj--){if(_he.notes[_hj]===_hn.description)_he.notes.splice(_hj,1);}
      }
    }
  }
  /* #618: the #481 C11 start stamp runs at game START only, so a campaign begun before it kept its start world at
     visits 0 for life — every turn's MEMORY DIRECTORY said "KNOWN OF (not yet visited): The Village" beside
     "Location: The Village" (the Village t291 at v1.1238). The load heal stamps the CURRENT world's RESOLVED node
     (#156B: a raw pointer on a repaired map may be a dead alias) and never mints — a missing node is the P9 bridge's
     case, and a mint here could re-create a tombstoned twin. Idempotent: a visited node is untouched. */
  if(worldState&&worldState.world&&worldState.world.location&&memory.map&&memory.map.nodes){
    var _swK=(typeof locResolve==="function")?locResolve(worldState.world.location):worldState.world.location,_swN=memory.map.nodes[_swK];
    if(_swN&&!(_swN.visits>0)){_swN.visits=1;if(_swN.firstVisit==null)_swN.firstVisit=0;if(typeof console!=="undefined")console.warn("[heal] #618 start world \""+_swK+"\" stamped visited — a campaign begun before #481 C11 kept it at 0 visits");}
  }
  if(typeof atlasKnowledgeMigrate==="function"){var _km=atlasKnowledgeMigrate();if(!_km.ok)atlasKnowledgeSay(_km.reason+"; existing map data was preserved");return _km.ok&&_km.changed;}
  return false;
}
// ── Campaign management ───────────────────────────────────────────────────────
var CAMP_META_K="tnd_camps_v1";var ACTIVE_CAMP_K="tnd_active_v1";var LEGACY_ON_K="tnd_legacy_on_v1";var LEGACY_PCT_K="tnd_legacy_pct_v1";
// #15②/#54 lane B: THE builder for the per-campaign slot keys ("tnd_camp_<id>_ws|_sl|_mem").
// Was hand-concatenated ~23× across state/ui-campaigns/ui-browsers — one typo forks a campaign
// silently. state.js owns storage keys, so the builder lives here. part: "ws" | "sl" | "mem".
function campSlotKey(id,part){return "tnd_camp_"+id+"_"+part;}
function getCampMeta(){var r=store.get(CAMP_META_K);if(!r)return[];try{return JSON.parse(r);}catch(e){
  // Back up the corrupt list before callers overwrite it (audit E72) — the next updateCampMeta would
  // persist a [] wipe, unlisting every other campaign; the raw copy keeps them recoverable.
  // Audit E15: the backup WRITE can fail (quota), and the old empty catch let the line below claim a
  // backup that does not exist. Report what actually happened — a lost list said to be safe is worse
  // than a lost list known to be lost.
  var _kept=false;try{store.set(CAMP_META_RESCUE_K,r);_kept=store.get(CAMP_META_RESCUE_K)===r;}catch(x){_kept=false;}
  if(typeof console!=="undefined")console.warn("[camps] campaign list corrupt — "+(_kept?("the unreadable original is preserved under "+CAMP_META_RESCUE_K):"the unreadable original could NOT be preserved (storage full?)")+"; the list degrades to empty",e);
  return[];}}
function setCampMeta(arr){store.set(CAMP_META_K,JSON.stringify(arr));}
function getActiveCampId(){return store.get(ACTIVE_CAMP_K)||null;}
/* Audit D1: THE campaign-identity change. Every path that repoints the app at another campaign goes
   through here (switchToCampaign, campNew, importSave, "play as", the wizard, the server adopt), so
   the campaign-scoped in-memory holder is dropped here rather than at each of those call sites — one
   of which will always be missed. The new campaign's own camp is fetched by restoreCheckpointHolder. */
function setActiveCampId(id){
  var prev=store.get(ACTIVE_CAMP_K)||null;
  if((id||null)!==prev){if(typeof checkpointClear==="function")checkpointClear();if(typeof TTS!=="undefined"&&TTS&&typeof TTS.stop==="function"&&((TTS.isPlaying&&TTS.isPlaying())||(TTS.isPaused&&TTS.isPaused())))TTS.stop();}/* #481 E4: the ONE campaign-activation boundary — another campaign's narration stops here (a cloud voice kept fetching and billing) */
  if(id)store.set(ACTIVE_CAMP_K,id);else store.del(ACTIVE_CAMP_K);
  /* audit 2026-11-19, S12 (review): the campaign that was on screen is now only its slot. If the cloud has not acknowledged
     the turn that slot holds, the slot is marked — a later deletion record never removes a marked copy unasked. Here, at
     the identity change itself, and not in the slot snapshot: a switch that fails and is rolled back (#337) never reaches
     this line, so it leaves no mark. The sync state is still the old campaign's (loadState resets it after). */
  if(prev&&(id||null)!==prev&&typeof storageAdapter!=="undefined"&&storageAdapter&&storageAdapter.slotUnsentNote&&store.get(campSlotKey(prev,"ws")))storageAdapter.slotUnsentNote(prev,campLocalTurn(prev));
}
function newCampaignId(){return"camp_"+Date.now()+"_"+Math.floor(Math.random()*9000+1000);}
/* E13b (owner field report 2026-09-13): is this id already a campaign? The campaign list knows it, or a slot holds state
   for it. startGame asks before adopting the active id — the wizard's normal path minted no id of its own, so a new
   campaign started while another was active (a boot-adopted one, say) wrote itself under THAT campaign's id and the
   cloud copy at turn 2477 refused a turn-3 village as a stale device. */
function campaignIdOccupied(id){
  if(!id)return false;
  var meta=getCampMeta(),i;for(i=0;i<meta.length;i++)if(meta[i]&&meta[i].id===id)return true;
  return !!store.get(campSlotKey(id,"ws"));
}
/* #423 (research doc §14 finding S1, 2026-09-18): THE import decision. A .tnd file carries its campaign's own id,
   and importSave used to adopt it unconditionally — so a friend importing an exported save posted the SENDER's id on
   the next autosave and, before the server grew its owner predicate, overwrote the sender's cloud row (no malice, no
   guessing: ids are camp_<timestamp>_<4 digits>). The file's id is reused only when THIS device already owns it —
   the campaign list knows it or a local slot holds it (my own export, re-imported, keeps the cross-device workflow);
   any other id is re-minted. A legacy file without an id keeps its old landing (the active campaign, else a fresh
   one) — unchanged behaviour, deliberately outside this fix. The sync path's 403 re-home (rehomeCampaign) is the
   backstop for a device that adopted a foreign id before this shipped. Pinned by dev/tests-423-import-ownership.js. */
function resolveImportedCampaignId(fileId){
  if(fileId){
    if(campaignIdOccupied(fileId))return{id:fileId,reminted:false,fileId:fileId};
    return{id:newCampaignId(),reminted:true,fileId:fileId};
  }
  var aid=getActiveCampId();
  return{id:aid||newCampaignId(),reminted:false,fileId:null};
}
/* #423: move the ACTIVE campaign to a fresh id, carrying everything keyed by the old one — the local slot, the
   campaign-list row (onServer dropped: the cloud never held THIS id), the JP0-11 unsynced marker and the payload-size
   latch, the #365 memory owner stamp (only when it matched the old id — a stamp that never matched stays the signal
   it is), the held checkpoint (the D1 id change would drop it; restamped instead), and the live worldState.campId.
   ONE function, so the sync path's 403 re-home and any future caller cannot each forget a key. Returns the new id. */
/* Every key that holds a preserved (rescue) copy for one campaign id — the ONE list rehomeCampaign moves (audit S10). A new
   per-campaign rescue key is added here. */
function campRescueKeys(id){return [TRANSCRIPT_RESCUE_K+id,CLOCK_RESCUE_K+id,STORE_RESCUE_K+"sess_"+id,STORE_RESCUE_K+"mem_"+id,STORE_RESCUE_K+"core_"+id];}
function rehomeCampaign(reason){
  if(typeof stashJournalEnsure==="function")stashJournalEnsure(worldState,false);
  var old=getActiveCampId(),nid=newCampaignId(),parts=["ws","sl","mem"],i,v;
  if(old){
    for(i=0;i<parts.length;i++){v=store.get(campSlotKey(old,parts[i]));if(v!=null){store.set(campSlotKey(nid,parts[i]),v);store.del(campSlotKey(old,parts[i]));}}
    /* audit 2026-11-19, S10: the preserved copies follow the campaign too. A transcript rescue left under the old id is
       looked for under the new one at the next load (restoreTranscriptRescue) and never found — the "auto-recovers on a
       healthy reload" the player was promised. A copy that cannot be moved stays where it is, and that is said. */
    var _ro=campRescueKeys(old),_rn=campRescueKeys(nid);
    for(i=0;i<_ro.length;i++){
      v=store.get(_ro[i]);if(v==null)continue;
      try{store.set(_rn[i],v);if(store.get(_rn[i])===v)store.del(_ro[i]);else throw new Error("the copy did not read back");}
      catch(eRk){if(typeof console!=="undefined")console.warn("[camps] re-home: the preserved copy "+_ro[i]+" could not be moved to "+_rn[i]+" ("+((eRk&&eRk.message)||eRk)+") — it stays under the old id");}
    }
    var meta=getCampMeta(),changed=false;
    for(i=0;i<meta.length;i++){if(meta[i]&&meta[i].id===old){meta[i]=ownAssign({},meta[i],{id:nid});delete meta[i].onServer;changed=true;}}
    if(changed)setCampMeta(meta);
    if(typeof storageAdapter!=="undefined"&&storageAdapter.flushDirtyTurn){
      var t=storageAdapter.flushDirtyTurn(old);
      if(t!=null){storageAdapter.clearFlushDirty(old);storageAdapter.markFlushDirty(nid,t);}
      if(storageAdapter.clearSyncSizeWarn)storageAdapter.clearSyncSizeWarn(old);
    }
  }
  var held=_checkpointMem;
  setActiveCampId(nid);/* D1 clears the holder on an id change — restored below under the new stamp */
  if(held){held.campId=nid;_checkpointMem=held;}
  /* audit 2026-11-19, S11: the IndexedDB camp is keyed by the OLD id — after a reload the re-homed campaign looked for its
     camp under the new id and had none, and the old copy stayed for good. Moved: written under the new id (the held copy,
     else the stored one, restamped), then the old key deleted; a failure is said and the old copy stays. */
  if(old&&typeof idbGetCheckpoint==="function"&&typeof idbPutCheckpoint==="function"&&typeof idbDelCheckpoint==="function"){
    try{(held?Promise.resolve(held):idbGetCheckpoint(old)).then(function(snap){
      if(!snap)return null;
      snap.campId=nid;
      return idbPutCheckpoint(nid,snap).then(function(){return idbDelCheckpoint(old);});
    }).catch(function(eCp){if(typeof console!=="undefined")console.warn("[checkpoint] re-home: the camp could not be moved from "+old+" to "+nid+" ("+((eCp&&eCp.message)||eCp)+")");});}
    catch(eCp2){if(typeof console!=="undefined")console.warn("[checkpoint] re-home: the camp could not be moved ("+((eCp2&&eCp2.message)||eCp2)+")");}
  }
  if(typeof worldState!=="undefined"&&worldState){worldState.campId=nid;
    /* #509: the campaign's own stamped moments follow it, or they read as "an earlier adventure" */
    var _rs=(old&&typeof campRestampId==="function")?campRestampId(worldState,old,nid):0;if(_rs)console.info("[camps] re-home: "+_rs+" stamped record(s) follow the campaign to "+nid+" (#509)");}
  if(typeof memory!=="undefined"&&memory&&old&&memory.campId===old)memory.campId=nid;
  console.warn("[camps] campaign re-homed "+(old||"(none)")+" → "+nid+(reason?" — "+reason:""));
  if(old&&typeof campaignFolderRestamp==="function")campaignFolderRestamp(old,nid);/* #481 F1: the folder's marker follows the new id (loud on failure) */
  return nid;
}
/* #423: THE engine half of importSave (ui-files.js keeps only the file read and the DOM refresh) — the body moved here
   verbatim so the honest case (account B imports account A's export, plays a turn, syncs) runs through the REAL import
   path in dev/tests-423-import-ownership.js. Throws the same Errors the shell used to surface as "Import failed: …";
   returns the id plan ({id, reminted, fileId}). */
function importSaveData(data){
  /* audit 2026-11-19, S6: every other campaign door refuses while a turn is in flight (audit E3); this one did not, so the
     old campaign's reply landed in the imported one. Refused before anything is read or written. */
  if(typeof busy!=="undefined"&&busy)throw new Error("A turn is still in flight — wait for it to finish, then import.");
  /* #481 F2: a portrait that is not an image never enters the campaign (loud, one toast) */
  if(data&&data.worldState&&typeof portraitsSanitizeWorld==="function"){var _pd=portraitsSanitizeWorld(data.worldState);if(_pd&&typeof showToast==="function")showToast("⚠ "+_pd+" portrait"+(_pd>1?"s were":" was")+" dropped from the save — not an image");}
  if(!data||!data.worldState||!data.worldState.character)throw new Error("Invalid save.");
  var ws=data.worldState,ch=ws.character;
  if(typeof ch.name!=="string")throw new Error("Invalid character data.");
  if(!Array.isArray(ch.inventory))ch.inventory=[];
  if(!Array.isArray(ch.abilities))ch.abilities=[];
  if(!Array.isArray(ch.spells))ch.spells=[];
  if(!Array.isArray(ws.npcs))ws.npcs=[];
  if(!Array.isArray(ws.questLog))ws.questLog=[];
  if(!Array.isArray(ws.eventHistory))ws.eventHistory=[];
  if(!ws.world||typeof ws.world!=="object")throw new Error("Invalid world data.");
  /* #599 (a), review R1: the .tnd import never passes through inflate — it is gated HERE, before the outgoing snapshot and
     every write below. The importer shows the reason; the live campaign, the active id and the store are untouched. */
  var _ivi=worldVersionIssue(ws);if(_ivi){console.error("[version] .tnd import REFUSED — "+_ivi+"; nothing changed");throw new Error(_ivi+VERSION_RELOAD_HINT);}
  if(typeof stashJournalEnsure==="function")stashJournalEnsure(ws,false);
  // Snapshot (and flush, via E74) the OUTGOING campaign before repointing (audit E12) — importSave
  // used to overwrite worldState + the active campaign id without preserving the current campaign,
  // silently destroying its in-session progress since the last snapshot.
  if(!snapshotActiveCamp())throw new Error("Storage full — couldn't back up the current campaign before importing.");/* B4: surfaces via importSave's own import-error path */
  /* Audit 2026-11-19, S4 — AN IMPORT LANDS WHOLE OR NOT AT ALL. Everything from here to the save installs the file into the
     live globals and the active id, and the heals that follow can throw on a field they did not expect (a null in a spell
     list). The throw used to leave the app half-switched: the screen said "Import failed" while worldState, memory and the
     active id were the half-prepared import, and the next save wrote that under the new id. The installs are undone on a
     throw — globals, active id, the outgoing campaign's camp — and the error goes on to the importer as before. Nothing
     is stored until saveAll, so the live keys still hold the outgoing campaign. */
  var _prevWs=worldState,_prevSl=sessionLog,_prevMem=memory,_prevId=getActiveCampId(),_prevCamp=_checkpointMem,plan;
  try{plan=_importInstall(data,ws);}
  catch(eImp){
    worldState=_prevWs;sessionLog=_prevSl;memory=_prevMem;
    setActiveCampId(_prevId);_checkpointMem=_prevCamp;campaignEpochBump();
    if(typeof console!=="undefined")console.error("[import] the file could not be prepared — "+((eImp&&eImp.message)||eImp)+". The import is undone: the campaign that was open is still open, and nothing was saved.",eImp);
    throw eImp;
  }
  saveAll();
  if(plan.reminted){
    console.info("[import] the file's campaign id "+plan.fileId+" is not one this device owns — imported as a NEW campaign "+plan.id+" (#423); nothing in the cloud is overwritten.");
    if(typeof showToast==="function")showToast("Imported as a new campaign — the file's campaign id isn't one of yours on this device, so no cloud save is overwritten.");
  }
  return plan;
}
/* The installing half of importSaveData (S4): repoints the globals and the active id at the file and prepares it. It writes
   nothing to storage; importSaveData undoes it when it throws. */
function _importInstall(data,ws){
  campaignEpochBump();/* audit X: an import that reuses the open campaign's id is still another state */
  worldState=ws;
  // Resolve the campaign slot (#423): the file's own id only when this device owns it; a foreign id is re-minted.
  var plan=resolveImportedCampaignId(ws.campId);
  setActiveCampId(plan.id);worldState.campId=plan.id;
  /* audit 2026-11-19, S12 (review): a file imported over an id this device already holds is the player putting that
     campaign back. Its row is this device's own until a list sync says the server lists it — a row still flagged
     onServer would let a deletion record remove the import once another campaign is on screen. */
  if(!plan.reminted&&plan.fileId){var _im=getCampMeta(),_ii,_ic=false;for(_ii=0;_ii<_im.length;_ii++)if(_im[_ii]&&_im[_ii].id===plan.id&&_im[_ii].onServer){delete _im[_ii].onServer;_ic=true;}if(_ic){try{setCampMeta(_im);}catch(_ie){console.warn("[import] the list row of "+plan.id+" could not be re-marked as this device's own ("+((_ie&&_ie.message)||_ie)+")");}}}
  /* #509: a re-minted import takes its own stamped moments with it, or they read as "an earlier adventure" */
  if(plan.reminted&&typeof campRestampId==="function"){var _rn=campRestampId(worldState,plan.fileId,plan.id);if(_rn)console.info("[import] "+_rn+" stamped record(s) follow the campaign to "+plan.id+" (#509)");}
  sessionLog=Array.isArray(data.sessionLog)?data.sessionLog:[];
  var mm=data.memory||{};
  /* attitudeSpec carried through (v1.439, F7 — brief D): this whitelist silently DROPPED the
     v1.383 heal marker, so every .tnd import re-fired the one-time clear and wiped correct
     new-spec dispositions on the next load. A pre-v1.383 file has no marker → the heal fires →
     correct (its values ARE old-spec). */
  /* Audit D7 — the carry is DERIVED from blankMemory()'s own key list, never hand-listed. The
     hand-listed object below it dropped `nameIdx` (advanced by 10 per narrative turn, read by the
     AVAILABLE NAMES window): every .tnd round-trip reset it to 0 and the GM started re-offering
     names it had already spent. That made FIVE fields lost by this one allowlist — attitudeSpec,
     eras, the #144A trio, npcDeathCorrections+relDowngrades, and now nameIdx — so the list itself
     is the defect, exactly as JP0-5 concluded one layer down for the archive. A future key of
     blankMemory() is carried with zero edits here.
     Type-guarded against the BLANK SHAPE, not against a second list: an array key takes an array
     or the empty array, an object key takes an object or the blank default, a scalar takes a value
     of the same type and is otherwise left UNDEFINED — which is load-bearing for attitudeSpec
     (present-and-2 suppresses the v1.383 one-time clear; a pre-v1.383 file has no marker, so the
     heal must fire) and for nameIdx (healMemory seeds 0).
     #423 note: campId is NOT a blankMemory key, so the file's #365 owner stamp is dropped here and
     saveAll below re-stamps it with the RESOLVED id — a re-minted import never carries the
     sender's stamp into the next load's owner check. */
  memory={};
  var _bm=blankMemory(),_bk=Object.keys(_bm),_bi,_bKey,_bDef,_bVal;
  for(_bi=0;_bi<_bk.length;_bi++){
    _bKey=_bk[_bi];_bDef=_bm[_bKey];_bVal=mm[_bKey];
    if(Array.isArray(_bDef))memory[_bKey]=Array.isArray(_bVal)?_bVal:[];
    else if(_bDef&&typeof _bDef==="object")memory[_bKey]=(_bVal&&typeof _bVal==="object"&&!Array.isArray(_bVal))?_bVal:_bDef;
    else memory[_bKey]=(typeof _bVal===typeof _bDef)?_bVal:undefined;
  }
  /* #777 M2 (review of d15eac92): the summarize marker is not a blankMemory key (a blank memory has no window applied) — it is
     carried here by name. The file brings the session log it describes; without it the import extracted an applied window
     again. */
  if(mm.summaryApplied&&typeof mm.summaryApplied==="object")memory.summaryApplied=mm.summaryApplied;
  /* The two registry-owned keys keep their explicit builders (both pinned by the #144A ARCHIVE
     CARRY CONTRACT): quests rides WHOLESALE because #235's by/wasOffered provenance lives on the
     records, and the archive rebuilds through the MEMORY_ARCHIVE_KEYS registry, which carries
     UNKNOWN categories through verbatim. */
  Object.assign(memory,{quests:mm.quests||{},archive:archiveRebuild(mm.archive)});
  migrateWorldState();/* relationship re-keying must see the imported campaign's memory aliases, not the outgoing campaign's. */
  if(typeof healMemory==="function")healMemory();
  if(typeof restoreCheckpointHolder==="function")restoreCheckpointHolder();/* D1: setActiveCampId dropped the OUTGOING campaign's camp (it would have restored the wrong world); fetch this one's own */
  return plan;
}
function updateCampMeta(){
  var id=getActiveCampId();if(!id||!worldState)return;
  var c=worldState.character,w=worldState.world;
  var entry={id:id,campName:worldState.campName||c.name,charName:c.name,charClass:c.cls,charAncestry:c.subraceNm||c.ancestry||"",level:c.level,location:w.location,savedAt:Date.now()};
  var meta=getCampMeta(),found=false,i;
  for(i=0;i<meta.length;i++){if(meta[i].id===id){meta[i]=ownAssign({},meta[i],entry);found=true;break;}}
  if(!found)meta.push(entry);
  // B4: never let a quota throw escape — updateCampMeta runs OUTSIDE saveCore's try in saveAll,
  // so an uncaught throw here killed the storageAdapter.syncToServer() call that follows, i.e.
  // the server sync stopped being scheduled at exactly the moment the server copy was the only
  // safe one. The list itself self-heals from the server merge (syncCampaignList).
  try{setCampMeta(meta);}catch(e){console.error("[camps] campaign-list update failed — storage full? (list self-heals from the server merge):",e);}
}
/* opts: true (legacy) or {quiet:true} — the caller shows ONE toast with the context (switchToCampaign);
   {noSync:true} — audit D11: skip the debounced-sync flush because the caller is about to fire the
   keepalive beacon itself (the beforeunload handler). A plain fetch is abandoned on unload (E34), so
   that first POST never landed: it only double-counted usage.syncPosts and set _syncing on the way out. */
var _snapshotCloudOnly=false;
function snapshotActiveCamp(opts){
  _snapshotCloudOnly=false;
  if(!liveReady())return false;
  if(liveSaveFailed&&liveSaveFailed===worldState&&!saveLocal())return false;
  var quiet=(opts===true)||!!(opts&&opts.quiet),noSync=!!(opts&&opts.noSync);
  var id=getActiveCampId();if(!id)return true;
  var ws=store.get(WSK),sl=store.get(SLK),mem=store.get(MEM_KEY);
  // B4: a quota throw here used to abort the CALLER unhandled — killing the beforeunload server
  // flush below (exactly when the server copy is the only safe one) and leaving switch/new-game
  // half-done with no toast. Now: fail LOUDLY, still flush, and return false so destructive
  // callers (which wipe the live keys next) can abort instead of losing the un-snapshotted turns.
  // Audit D3: the three raw store.set calls that used to live here are gone — a quota throw between
  // them left ws@N beside mem@N-k, a slot that loads as a campaign whose world and memory disagree
  // (and D5 then PUSHED that half-slot to the cloud). writeCampaignSlot is the #337 all-or-nothing
  // writer built for exactly this; quiet=true because this function owns its own toasts below.
  var ok=true;
  if(ws!=null){
    ok=writeCampaignSlot(id,ws,sl,mem,null,true);/* label resolved lazily inside, only on failure — this runs on every switch, new game, import and page unload */
  }
  if(!ok){
    /* #395 (owner, the phone, 2026-09-10): ONE mature campaign fills the device — the live keys plus a full slot copy is
       twice the campaign, and "Remove local" refuses the campaign being played, so the toast's advice was useless. The
       same rule "Remove local" applies to OTHER campaigns applies here: when the cloud provably holds the current turn
       (server mode, acked turn at or above the local turn, no conflict), the cloud copy IS the backup and the local slot
       copy is optional — proceed without it, clear any partial slot write (a half copy is worse than none), and say so.
       Anything less than proof keeps the refusal, now pointing at the sync instead of at campaigns that do not exist. */
    var _cloud=null;try{if(typeof storageAdapter!=="undefined"&&storageAdapter.isServerMode&&storageAdapter.isServerMode()&&storageAdapter.syncStatus){var _ss=storageAdapter.syncStatus();var _lt=(typeof worldState!=="undefined"&&worldState)?(worldState.turn||0):0;if(_ss&&!_ss.conflict&&typeof _ss.lastAckTurn==="number"&&_ss.lastAckTurn>=0&&_ss.lastAckTurn>=_lt)_cloud={turn:_ss.lastAckTurn};}}catch(_ce){_cloud=null;}
    if(_cloud){
      removeCampaignLocalCopy(id);/* D3: writeCampaignSlot already cleared its own partial — this keeps an OLDER complete slot from outliving the campaign it no longer matches */
      _snapshotCloudOnly=true;
      ok=true;console.warn("[camps] no room for a local copy of "+campDisplayName(id)+" — the cloud holds turn "+_cloud.turn+", proceeding without the slot copy (#395)");
      if(!quiet&&typeof showToast==="function")showToast("☁ No room for a local copy of "+campDisplayName(id)+" — it stays in your cloud library (turn "+_cloud.turn+" synced). Load re-downloads it anytime.");
    }
    else if(!quiet&&typeof showToast==="function")showToast("⚠ Storage full — couldn't back up the current campaign. Free space: Campaigns → \"Remove local\" on old campaigns, or sync this campaign to the cloud first (a synced campaign needs no local copy).");
  }
  updateCampMeta();
  // Flush the debounced server sync before leaving this campaign (audit E74): snapshotActiveCamp is
  // the "about to switch/wipe" signal, and switchToCampaign/campNew/newGame/import never flushed —
  // so the outgoing campaign's final turn(s) could sit unsent in the 1.5s debounce window.
  // D11: except on unload, where the caller's keepalive beacon is the one POST that can land.
  if(!noSync&&typeof storageAdapter!=="undefined"&&storageAdapter.syncNow)storageAdapter.syncNow();
  return ok;
}
// #337: storage-usage readout for the quota toasts — total chars across localStorage (Chrome's
// quota unit), -1 when the host storage can't be enumerated (node, privacy mode).
function storageUsedChars(){try{var n=0,i;for(i=0;i<localStorage.length;i++){var k=localStorage.key(i);n+=k.length+String(localStorage.getItem(k)||"").length;}return n;}catch(e){return -1;}}
function _kb(n){return Math.max(1,Math.round(n/1024));}
function campDisplayName(id){var m=getCampMeta(),i;for(i=0;i<m.length;i++)if(m[i].id===id)return m[i].campName||m[i].charName||id;return id;}
// #337: THE writer for a campaign's slot triple. Three raw store.set calls used to sit in campLoad
// and campCloudPull unguarded — a quota throw mid-triple left a slot with a worldState but no
// memory and the "Pulling…" toast never resolved. All-or-nothing: on a throw the partial keys are
// removed (disk AND the _m shadow) and the caller gets false after ONE toast.
// quiet (audit D3): the caller owns the toast — snapshotActiveCamp has a cloud-proof branch (#395)
// that turns a failed write into a NON-failure, so its toast must not be pre-empted by this one.
// null/undefined DELETES that part (writeLiveKeys' rule): the live triple can legitimately lack a
// session or memory key, and leaving the PREVIOUS slot's part beside a new world is the mismatched
// pair this writer exists to prevent.
function writeCampaignSlot(id,ws,sl,mem,label,quiet){
  function put(k,v){if(v!=null)store.set(k,v);else store.del(k);}
  try{put(campSlotKey(id,"ws"),ws);put(campSlotKey(id,"sl"),sl);put(campSlotKey(id,"mem"),mem);return true;}
  catch(e){
    removeCampaignLocalCopy(id);
    var need=String(ws||"").length+String(sl||"").length+String(mem||"").length,used=storageUsedChars();
    console.error("[camps] slot write failed — storage full ("+need+" chars needed, "+used+" in use); the partial slot was removed:",e);
    if(!quiet&&typeof showToast==="function")showToast("⚠ Not enough local storage to download "+(label||campDisplayName(id))+" (~"+_kb(need)+" KB)"+(used>=0?" — this device holds ~"+_kb(used)+" KB":"")+". Free space: Campaigns → \"Remove local\" on old campaigns.");
    return false;
  }
}
// A switch includes its active id. A pull keeps the current id. A failed
// recovery must leave its marker and any referenced outgoing slot intact.
function writeLiveKeys(ws,sl,mem,targetId,opts){
  try{return livePublish([ws,sl,mem],targetId,opts);}
  catch(e){return liveFailure(e);}
}
function switchToCampaign(id){
  if(!liveReady()||(liveSaveFailed&&liveSaveFailed===worldState&&!saveLocal()))return false;
  // #337 (owner field failure 2026-09-05, Runelords Lv13 ⇄ Iron Meridian t228): the switch is
  // sequenced for a MINIMAL peak footprint and every write is guarded. The old order snapshotted the
  // outgoing campaign (+a) and then wrote the target into the live keys UNGUARDED — peak footprint
  // live A + slot A + slot B, and a quota throw on the live write escaped uncaught: a half-switched
  // store (live worldState = B, live memory = A, active id = A) and NO toast — the click looked like
  // a no-op. New order: read B into memory → free B's slot → snapshot A → write live B — the peak
  // is TWO blobs, and every failure path restores the exact start layout before returning false.
  var name=campDisplayName(id);
  /* #427 (owner ruling 2026-09-21): leaving a village writes NOTHING to the library. The phase-A write-back that lived here
     could overwrite a newer export (an adventure's level 18) with the village's older copy — last writer by name. The
     library is upstream; Export Character is the only road in. Pinned by "#6A the library is UPSTREAM". */
  var tgtWs=store.get(campSlotKey(id,"ws")),tgtSl=store.get(campSlotKey(id,"sl")),tgtMem=store.get(campSlotKey(id,"mem"));
  var prevId=getActiveCampId(),prevWs=store.get(WSK),prevSl=store.get(SLK),prevMem=store.get(MEM_KEY);
  var outSize=String(prevWs||"").length+String(prevSl||"").length+String(prevMem||"").length;
  function restoreTargetSlot(){
    // The outgoing campaign's fresh snapshot copy (if any) goes first — live A is the truth again
    // (B4 de-dup) — so the target's bytes, held in tgt*, fit back where they came from.
    if(prevId)removeCampaignLocalCopy(prevId);
    try{if(tgtWs!=null)store.set(campSlotKey(id,"ws"),tgtWs);if(tgtSl!=null)store.set(campSlotKey(id,"sl"),tgtSl);if(tgtMem!=null)store.set(campSlotKey(id,"mem"),tgtMem);}
    catch(e){console.error("[camps] could not restore the target slot after a failed switch — "+name+" is cloud-only on this device now:",e);if(typeof showToast==="function")showToast("⚠ "+name+"'s local copy could not be kept — Load re-downloads it from the cloud.");}
  }
  function fullToast(step){
    var used=storageUsedChars();
    if(typeof showToast==="function")showToast("⚠ Couldn't switch to "+name+" — nothing changed. "+step+" needs ~"+_kb(outSize)+" KB of free local storage"+(used>=0?" (this device holds ~"+_kb(used)+" KB)":"")+". Free space: Campaigns → \"Remove local\" on old campaigns.");
  }
  removeCampaignLocalCopy(id);
  // B4: abort BEFORE touching the live keys if the outgoing snapshot couldn't be written (storage
  // full) — proceeding would overwrite the only local copy of the outgoing campaign's newest turns.
  _snapshotCloudOnly=false;
  if(!snapshotActiveCamp(true)){restoreTargetSlot();fullToast("Backing up the current campaign");return false;}
  var _swOpts=_snapshotCloudOnly?{cloudBacked:true}:null;_snapshotCloudOnly=false;
  if(!writeLiveKeys(tgtWs,tgtSl,tgtMem,id,_swOpts)){if(liveReady())restoreTargetSlot();if(typeof liveSaveError==="object"&&liveSaveError&&liveSaveError.kind!=="quota"){if(typeof showToast==="function")showToast("⚠ Couldn't switch to "+name+" — nothing changed ("+liveSaveError.message+").");}else fullToast("Loading it");return false;}
  var ok=loadState();
  if(!ok){
    // Roll back (audit E35): without this, when loadState() fails on a corrupt target slot, the active
    // id and live keys are already repointed while the worldState/memory globals still hold the OLD
    // campaign — the next saveAll then writes campaign A's state under campaign B's id, locally AND
    // on the server. The previous layout fits by construction (it existed at entry).
    var _vr=_versionRefusedLoad||_unreadableLoad;/* #599 (a): read before the rollback's own loadState resets it (review R11); S3: an unreadable slot has said its own reason too, and kept a copy */
    if(!writeLiveKeys(prevWs,prevSl,prevMem,prevId))return false;
    loadState(); // restore the previous campaign into the globals
    restoreTargetSlot();
    if(typeof showToast==="function"&&!_vr)showToast("Couldn't load that campaign — its save looks corrupted.");/* #599 (a): a newer-build refusal already said the real reason */
  }
  // Audit D1: setActiveCampId dropped the outgoing campaign's camp; fetch THIS campaign's own from
  // IndexedDB/the server so a death after a mid-session switch has a camp to wake at. Async and
  // best-effort — the restore holds nothing if this campaign has no camp on file, which is correct.
  if(typeof restoreCheckpointHolder==="function")restoreCheckpointHolder();
  // On success there is nothing to de-dup: the target slot was freed up front and its bytes ARE the live keys now.
  return ok;
}
// B4: drop the ACTIVE campaign's standing slot duplicate (~590K on a mature save). The live keys
// ARE the campaign while it's active; the slot copy is only ever read after a switch-away, and
// every switch path re-snapshots first (switchToCampaign/campNew/newGame/import). Runs at boot and
// after an active-campaign cloud pull. Guarded: never deletes when the live core is missing —
// then the slot IS the only copy.
function dedupeActiveCampSlots(){
  var id=getActiveCampId();if(!id||!store.get(WSK))return;
  store.del(campSlotKey(id,"ws"));store.del(campSlotKey(id,"sl"));store.del(campSlotKey(id,"mem"));
}
// B4: remove a campaign's local snapshot but KEEP its picker row (unlike deleteCampaign) — the
// row degrades to the existing cloud-only tier ("click Load to download"). The caller owns the
// safety gate (planRemoveLocalCopy + a freshly confirmed cloud copy); this is just the storage op.
// opts.teardown (audit D10) — this call is the campaign LEAVING the device (the picker's "Remove
// local"), not the transport step that frees a slot mid-switch. Only a teardown may forget the sync
// markers: switchToCampaign frees the incoming campaign's slot as part of the two-blob dance, and
// clearing its unsynced-flush marker there would drop the record of turns the server never saw for
// the campaign the player is about to play — the silent cross-device loss JP0-11 exists to prevent.
function removeCampaignLocalCopy(id,opts){
  store.del(campSlotKey(id,"ws"));store.del(campSlotKey(id,"sl"));store.del(campSlotKey(id,"mem"));
  if(opts&&opts.teardown){forgetCampaignSyncMarkers(id);forgetCampaignCheckpoint(id);/* S11: a campaign that comes back is loaded from the cloud, whose own camp slot still holds it */}
}
/* Audit D10/D13: the two per-campaign sync accumulators die WITH the campaign. JP0-11's unsynced-flush
   marker is capped at SYNC_DIRTY_CAP=8 with oldest-first eviction, so a marker for a campaign that no
   longer exists on this device pushes out a LIVE one and the boot push stops covering a real campaign
   ("campaign teardown" was named as clearFlushDirty's caller and never existed). tnd_sync_size_warned_v1
   appends a |id| segment per campaign and was never pruned — device-forever growth on exactly the
   quota-pinned phones the sentinel exists for. */
function forgetCampaignSyncMarkers(id){
  if(!id||typeof storageAdapter==="undefined"||!storageAdapter)return;
  if(storageAdapter.clearFlushDirty)storageAdapter.clearFlushDirty(id);
  if(storageAdapter.clearSyncSizeWarn)storageAdapter.clearSyncSizeWarn(id);
  if(storageAdapter.slotUnsentClear)storageAdapter.slotUnsentClear(id);/* S12: the mark dies with the copy */
  if(storageAdapter.forgetDeletedElsewhere)storageAdapter.forgetDeletedElsewhere(id);/* S12 live: so does a deleted-elsewhere question that stood for it — left behind it switched the look off for every campaign */
}
/* Audit 2026-11-19, S11: the campaign's last camp leaves the device with it. The IndexedDB copy (ui-files.js; absent in the
   headless engine) holds a whole world per campaign and nothing ever deleted one. Called where a campaign is deleted or its
   local copy torn down; a failure is said and costs nothing but the space. */
function forgetCampaignCheckpoint(id){
  if(!id||typeof idbDelCheckpoint!=="function")return;
  try{idbDelCheckpoint(id).catch(function(e){if(typeof console!=="undefined")console.warn("[checkpoint] the camp of "+id+" could not be removed from this device ("+((e&&e.message)||e)+") — it stays in IndexedDB");});}
  catch(e2){if(typeof console!=="undefined")console.warn("[checkpoint] the camp of "+id+" could not be removed from this device ("+((e2&&e2.message)||e2)+")");}
}
// B4: policy for the picker's "Remove local" flow — pure so the engine tests can pin every branch;
// ui-campaigns owns the dialogs and transport. cloudErr/cloudWs come from a FRESH server GET of
// this campaign (never the stale onServer flag — an offline-played local copy can be AHEAD of the
// cloud). localTurn = the local snapshot's turn, -1 when unreadable. Kinds:
//   "offer-add"    — no cloud copy (404, or a row whose blob the server can't read): push first,
//                    then remove; declining ABORTS (removal without a cloud copy = deletion).
//   "offer-remove" — cloud is at/ahead of this device: plain removal, cloud kept as-is.
//   "offer-update" — this device is AHEAD (or its turn is unreadable): push first, then remove;
//                    declining ABORTS — removing without the push would destroy the newest turns.
//   "no-server"    — the probe failed (offline/timeout/HTTP error): abort, keep the local copy.
function planRemoveLocalCopy(cloudErr,cloudWs,localTurn){
  if(cloudErr==="HTTP 404")return {kind:"offer-add"};
  if(cloudErr)return {kind:"no-server",err:cloudErr};
  if(!cloudWs)return {kind:"offer-add"};
  var ct=typeof cloudWs.turn==="number"?cloudWs.turn:0;
  var lt=typeof localTurn==="number"?localTurn:-1;
  if(lt>=0&&ct>=lt)return {kind:"offer-remove",cloudTurn:ct,localTurn:lt};
  return {kind:"offer-update",cloudTurn:ct,localTurn:lt};
}
// #424 (owner ask 2026-09-18): the cloud-ADOPT policy for the picker's two download paths — Load on a campaign
// that has a local copy, and ☁↓ Pull. Pure so the engine tests pin every branch; ui-campaigns owns the probe,
// the modal and the transport. The old ☁↓ overwrote a local-ahead copy SILENTLY and the old Load kept it
// silently — wrong in opposite directions; both now decide here and a rewind is always asked for.
//   mode        "pull" — the player pressed ☁↓ (asked for the cloud copy by name)
//               "load" — the player pressed Load on a campaign this device already holds
//   serverTurn  the cloud copy's turn — a number, or null when unknown (probe failed, no row, no turn field)
//   localTurn   this device's turn — a number, -1 when the local copy is unreadable (campLocalTurn)
//   hasLocal    whether this device holds a copy at all (false → nothing to lose)
// Kinds:
//   "adopt"          — take the cloud copy: no local copy; the cloud is ahead (either mode); or level on a pull
//                      (harmless, and the cloud may carry a rename — a level Load has nothing to gain, stays local)
//   "keep-local"     — load only: level (reason "level"), or the cloud turn unknown (reason "unknown" — the caller
//                      says the cloud could not be checked, then plays the local copy)
//   "confirm-rewind" — this device is AHEAD, or unreadable, or (pull) the cloud turn is unknown: the caller MUST ask,
//                      naming serverTurn / localTurn and `lost` (turns discarded by the rewind; null when unknowable)
function planCloudAdopt(mode,serverTurn,localTurn,hasLocal){
  if(mode!=="pull"&&mode!=="load")throw new Error("planCloudAdopt: unknown mode "+JSON.stringify(mode));
  if(!hasLocal)return {kind:"adopt",serverTurn:typeof serverTurn==="number"?serverTurn:null,localTurn:null};
  var st=typeof serverTurn==="number"?serverTurn:null,lt=typeof localTurn==="number"?localTurn:-1;
  if(st===null)return mode==="load"?{kind:"keep-local",reason:"unknown",serverTurn:null,localTurn:lt}:{kind:"confirm-rewind",serverTurn:null,localTurn:lt,lost:null};
  if(lt<0)return {kind:"confirm-rewind",serverTurn:st,localTurn:lt,lost:null};
  if(st>lt||(st===lt&&mode==="pull"))return {kind:"adopt",serverTurn:st,localTurn:lt};
  if(st===lt)return {kind:"keep-local",reason:"level",serverTurn:st,localTurn:lt};
  return {kind:"confirm-rewind",serverTurn:st,localTurn:lt,lost:lt-st};
}
// #424: this device's turn for the adopt decision — null when it holds no copy, -1 when the copy is unreadable or
// has no turn (conservative: possibly ahead). The ACTIVE campaign's truth is the live object, not a parse of the key.
function campLocalTurn(id){
  if(typeof getActiveCampId==="function"&&id&&id===getActiveCampId()){
    if(typeof worldState==="undefined"||!worldState)return null;
    return typeof worldState.turn==="number"?worldState.turn:-1;
  }
  var raw=store.get(campSlotKey(id,"ws"));
  if(!raw)return null;
  try{var w=JSON.parse(raw);return typeof w.turn==="number"?w.turn:-1;}
  catch(e){console.warn("[camps] the local copy of "+campDisplayName(id)+" could not be read for the turn comparison ("+(e&&e.message)+") — treating this device as possibly AHEAD");return -1;}
}
/* #481 F9: the campaign ON SCREEN leaves this device — the player chose "remove" after another device deleted it. Its live
   keys, its slots and sync markers, its picker row, and the active id go; the caller shows the wizard and the picker. */
function removeActiveCampaignLocally(id){
  if(!id||getActiveCampId()!==id)return false;
  store.del(WSK);store.del(SLK);store.del(MEM_KEY);
  removeCampaignLocalCopy(id,{teardown:true});
  setCampMeta(getCampMeta().filter(function(c){return c.id!==id;}));
  forgetCampaignSyncMarkers(id);
  setActiveCampId(null);
  worldState=null;sessionLog=[];memory=blankMemory();
  campaignEpochBump();/* audit X: no campaign is another state too */
  return true;
}
function deleteCampaign(id){
  versionLockClear(id);/* #599 (a), review R16: no orphan lock */
  store.del(campSlotKey(id,"ws"));store.del(campSlotKey(id,"sl"));store.del(campSlotKey(id,"mem"));
  setCampMeta(getCampMeta().filter(function(c){return c.id!==id;}));
  forgetCampaignSyncMarkers(id);/* D10/D13: the campaign is gone — its sync markers must not keep a capped slot */
  forgetCampaignCheckpoint(id);/* S11: and its camp */
}
/* audit 2026-11-19, S12: the player chose to KEEP a copy the server records as deleted. It is listed again as this device's
   own (no onServer), which is also what tells the next list sync to leave it alone; it uploads again when it is next played,
   and the server drops its record then. `row` is the list row the question carried, when the list still had one (an earlier
   sync's prune leaves a copy with no row: it is listed under the name the record gave). */
function keepDeletedCampaignCopy(id,row,name){
  if(!id)return false;
  var meta=getCampMeta(),k,r;
  for(k=0;k<meta.length;k++)if(meta[k]&&meta[k].id===id){delete meta[k].onServer;setCampMeta(meta);return true;}
  r=ownAssign({},(row&&typeof row==="object")?row:{});r.id=id;delete r.onServer;if(!r.campName&&!r.name)r.campName=(typeof name==="string"&&name)?name:id;
  meta.push(r);setCampMeta(meta);return true;
}
function migrateToCampaigns(){
  if(getActiveCampId())return;
  if(typeof stashJournalEnsure==="function")stashJournalEnsure(worldState,false);
  var id=newCampaignId();setActiveCampId(id);
  if(worldState)worldState.campId=id;
  snapshotActiveCamp();
}
