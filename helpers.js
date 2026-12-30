/* Names are data, including Object.prototype's own names. Only registered dictionaries lose
   their prototype; records, arrays and unknown save fields retain their existing shape. */
function ownValue(table,key){return table!=null&&Object.prototype.hasOwnProperty.call(table,key)?table[key]:undefined;}
function keyedDict(source){var out=Object.create(null),keys=source&&typeof source==="object"?Object.keys(source):[],i;for(i=0;i<keys.length;i++)out[keys[i]]=source[keys[i]];return out;}
function ownAssign(target){var i,j,keys,src;for(i=1;i<arguments.length;i++){src=arguments[i];if(src==null)continue;keys=Object.keys(Object(src));for(j=0;j<keys.length;j++)Object.defineProperty(target,keys[j],{value:src[keys[j]],writable:true,enumerable:true,configurable:true});}return target;}
var KEYED_STORE_PATHS={
  memory:["npcs","locations","quests","map.nodes","map.identity.entries","map.nodes.*.guestbook","map.nodes.*.guestbook.*.by","npcGraph.factions","npcGraph.npcFactions","archive"],
  world:["capabilityBible","itemBible","atlas.zones","atlas.names","atlas.adds","atlas.kinds","atlas.seen","atlas.grounds","atlas.spots","arcDriftNudged","arcQuestNudged","arcStaged","arcWallWarned","canonContraNudged","consumableKept","consumableNudged","deathEvidenceNudged","deityDriftNudged","hallLines","itemDefAsked","itemKinds","levelUpOwed","locDescNudged","mergeHintNudged","motifNudged","plotArmor","principalNudged","provisionalNudged","provisionalRefused","reciprocityNudged","recurringNameNudged","registerCensus","relAxisReviewFired","relBondReceipts","stashLegacyCounted"],
  sheet:["itemDefs","stashMarks","skills","skillSeeds"]
};
function keyedStores(root,kind){
  var paths=ownValue(KEYED_STORE_PATHS,kind)||[],i;
  function visit(o,parts,at){var key=parts[at],keys,j,value;if(!o||typeof o!=="object")return;if(key==="*"){keys=Object.keys(o);for(j=0;j<keys.length;j++)visit(o[keys[j]],parts,at+1);return;}if(!Object.prototype.hasOwnProperty.call(o,key))return;value=o[key];if(at+1<parts.length){visit(value,parts,at+1);return;}if(value&&typeof value==="object"&&!Array.isArray(value)&&Object.getPrototypeOf(value)!==null)o[key]=keyedDict(value);}
  for(i=0;i<paths.length;i++)visit(root,paths[i].split("."),0);
  if(kind==="world"&&root){keyedStores(ownValue(root,"character"),"sheet");var ns=ownValue(root,"npcs");if(Array.isArray(ns))for(i=0;i<ns.length;i++)keyedStores(ownValue(ns[i],"charSheet"),"sheet");}
  return root;
}

/* #481 F2 (audit 2026-09-29, Fable-approved): the ONE image-source gate. A portrait string was pasted into src='…' unescaped,
   so a crafted save could close the attribute and add an event handler (the stored API key and session token are one read
   away). Admits an image data URL (png/jpeg/jpg/gif/webp, base64), https: and blob: — anything else is "" with one console
   line — and returns it HTML-escaped, safe inside a quoted src. Every portrait src= goes through safeImgSrc (the IMAGE SRC
   CONTRACT in run-tests.js forbids a raw one); every import boundary drops a failing portrait through portraitAdmit. */
var SAFE_IMG_DATA_RE=/^data:image\/(?:png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+\/=]+$/,SAFE_IMG_URL_RE=/^(?:https:\/\/|blob:)[^\s"'<>`]+$/i;
function safeImgSrcOk(url){var s=String(url==null?"":url);return !!s&&(SAFE_IMG_DATA_RE.test(s)||SAFE_IMG_URL_RE.test(s));}
function safeImgSrc(url){if(url==null||url==="")return "";var s=String(url);if(!safeImgSrcOk(s)){if(typeof console!=="undefined")console.warn("[portrait] refused an image source that is not an image data URL, https: or blob: — "+s.slice(0,60));return "";}return escHtml(s);}
/* the import boundary: a sheet whose portrait fails the gate loses it (loud); returns 1 when one was dropped */
function portraitAdmit(sheet,where){if(!sheet||typeof sheet!=="object"||!sheet.portrait)return 0;if(safeImgSrcOk(sheet.portrait))return 0;
  if(typeof console!=="undefined")console.warn("[portrait] dropped a portrait that is not an image ("+(where||"import")+"): "+(sheet.name||"?")+" — "+String(sheet.portrait).slice(0,60));delete sheet.portrait;return 1;}
/* a whole worldState at an import boundary: the hero, every npc wrapper and every npc sheet; returns the count dropped */
function portraitsSanitizeWorld(ws){var n=0,i;if(!ws)return 0;n+=portraitAdmit(ws.character,"save");var np=ws.npcs||[];for(i=0;i<np.length;i++){n+=portraitAdmit(np[i],"save");n+=portraitAdmit(np[i]&&np[i].charSheet,"save");}return n;}
function escHtml(s){return String(s||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");}
// Render model/user prose as SAFE story-DOM HTML (audit E11): escape FIRST, then apply the intentional
// *emphasis* and blank-line-to-paragraph transforms — so markup in GM output or player input can't
// inject a <script>/<img onerror> into the narrative (the API key lives in localStorage). The `*` and
// `\n` survive escHtml, so the two formatting passes still work. Callers wrap in <p> where needed.
function escProse(t){return escHtml(String(t||"")).replace(/\*(.*?)\*/g,"<em>$1</em>").replace(/\n\n/g,"</p><p>");}
function smod(v){var m=Math.floor((v-10)/2);return(m>=0?"+":"")+m;}
// Canonical pronouns from a character's gender (M/F/NB). Used to seed companion/NPC pronouns so the
// GM never has to guess and gender-swap them (defaults to he/him for M or anything unspecified).
function pronounsForGender(g){return g==="F"?"she/her":g==="NB"?"they/them":"he/him";}
// AUDIT_FABLE_07_16 #11③: gender → image-prompt word (fal.ai render/portrait paths). An UNSET
// gender defaults to "male" (the wizard/doRender behavior) UNLESS the caller passes an explicit
// unsetDefault — the ui.js portrait modal deliberately defaults unset to "androgynous" (divergence
// preserved, not unified; see that call site).
function genderWord(g,unsetDefault){if(g==="F")return"female";if(g==="NB")return"androgynous";if(!g&&unsetDefault)return unsetDefault;return"male";}
// #11③ display-label variant (char sheet / wizard review). NOTE: api.js keeps two PROSE mappings
// inline ("non-binary" lowercase; the legacy block's 4-way with an empty-string default) — third
// and fourth mappings, deliberately not unified here.
function genderLabel(g){return g==="F"?"Female":g==="NB"?"Non-binary":"Male";}
// AUDIT_FABLE_07_16 #11②: per-level HP gain — ceil(hd/2)+1+CON mod, floor 1. ONE formula for the
// player level-up loop, the companion auto-level loop, and generated-companion baseline HP
// (the game.js "keeps companions on the engine's curve" promise, now enforced by shared code).
function hpGainPerLevel(hd,conMod){return Math.max(1,Math.ceil(hd/2)+1+conMod);}
// AUDIT_FABLE_07_16 #7: THE exact-name worldState.npcs lookup — === match, first hit, object or
// null. Lives in helpers.js (loads before state/memory/tag_table/api/game/ui) so every consumer
// can share it; formerly inlined ~14× (and game.js's _compNpcByName couldn't serve earlier files).
// Sites needing the INDEX (splice/write-back) or a compound predicate (name+charSheet,
// name+partyMember) keep their own loops — this helper is name-only on purpose.
function wsNpcByName(name){
  if(typeof worldState==="undefined"||!worldState||!worldState.npcs)return null;
  var i;for(i=0;i<worldState.npcs.length;i++){if(worldState.npcs[i].name===name)return worldState.npcs[i];}
  return null;
}
/* #543: the fields that pin how a character sounds: every slot of the ONE table (TTS.characterVoiceSlots, tts.js: the Piper
   backup and each cloud voice), the delivery direction and the speed. A host that loads no voice module finds the slot
   fields by their names on the objects it is given: voiceId, and any field that ends in VoiceId. The bodies of this and the
   next two helpers match the parked #532 branch (claude/532-538-voice-hero), where they were written first; its rebase
   keeps one copy. */
function voicePinFields(objs){
  var f=["voiceDirection","voiceRate"],s,i,k;
  if(typeof TTS!=="undefined"&&TTS&&TTS.characterVoiceSlots){s=TTS.characterVoiceSlots();for(i=0;i<s.length;i++)f.push(s[i].field);return f;}
  f.push("voiceId");
  for(i=0;i<(objs||[]).length;i++)for(k in (objs[i]||{}))if(k.length>7&&k.slice(-7)==="VoiceId"&&f.indexOf(k)<0)f.push(k);
  return f;
}
/* #543: fills each voice field the OWNER lacks from the first source that holds a value that fits, and returns how many it
   filled. The owner's own pin always wins, and a field no source holds is not written at all. fits(field,value) is optional. */
function voicePinsFill(owner,sources,fits){
  var f=voicePinFields([owner].concat(sources)),n=0,i,j,src;
  for(i=0;i<f.length;i++){
    if(owner[f[i]])continue;
    for(j=0;j<sources.length;j++){src=sources[j];if(src&&src[f[i]]&&(!fits||fits(f[i],src[f[i]]))){owner[f[i]]=src[f[i]];n++;break;}}
  }
  return n;
}
/* #543: a kept voice follows a person only when it fits them. M and F match exactly, as in casting (castGenderMatches,
   tts.js). Only a KNOWN mismatch refuses: a voice the catalog does not list, a person of unknown sex, the direction and the
   speed all pass. A refused slot stays empty and is cast again, matched. */
function voicePinFitsGender(gender){
  return function(field,value){
    var vg;
    if((gender!=="M"&&gender!=="F")||typeof TTS==="undefined"||!TTS||!TTS.pinnedVoiceGender)return true;
    vg=TTS.pinnedVoiceGender(field,value);
    return !vg||vg===gender;
  };
}
/* #543: the fallen companion's rejoin. The parked copy predates anything set on the card while he was down, so the live card
   is the authority for every voice field: its value is copied, and a field it lacks (a speed or direction cleared) is removed. */
function voicePinsMirror(target,source){
  var f=voicePinFields([target,source]),i;
  for(i=0;i<f.length;i++){if(source[f[i]])target[f[i]]=source[f[i]];else delete target[f[i]];}
  return target;
}
function releaseRowVoicePins(row){
  if(row)voicePinFields([row]).forEach(function(f){delete row[f];});
  return row;
}
/* The voice subject of one roster row: its pin owner (the sheet when it has one, else the row) and the character the caster
   reads (name, sex from the sheet or from the pronouns on record, every pin). The merge fold and casting share this rule. */
function speakerSubjectOfRow(row,nm){
  var owner,p,g;
  owner=row.charSheet||row;
  p=String(owner.pronouns||row.pronouns||((typeof memory!=="undefined"&&memory&&memory.npcs&&memory.npcs[nm])?memory.npcs[nm].pronouns:"")||"").toLowerCase().replace(/\s+/g,"");
  g=owner.gender;
  if(g!=="M"&&g!=="F"&&g!=="NB")g=/^she\//.test(p)?"F":(/^he\//.test(p)?"M":(/^they\//.test(p)?"NB":"ANY"));
  var _sc={name:owner.name||nm,gender:g,pronouns:p,voiceId:owner.voiceId||"",speechifyVoiceId:owner.speechifyVoiceId||"",voiceDirection:owner.voiceDirection||"",voiceRate:Number(owner.voiceRate)||0};
  var _scs=(typeof TTS!=="undefined"&&TTS.characterVoiceSlots)?TTS.characterVoiceSlots():[],_sci;for(_sci=0;_sci<_scs.length;_sci++)if(!(_scs[_sci].field in _sc))_sc[_scs[_sci].field]=owner[_scs[_sci].field]||"";/* #456: every slot field, never a hand list */
  return {char:_sc,owner:owner,row:row};
}
// AUDIT_FABLE_07_16 #11①: conservative arc↔quest title match — exact or one-contains-the-other,
// case-insensitive (the findCompanionNpc discipline, no fuzzy scoring). Shared by
// buildArcQuestNudge and buildArcDriftNudge (api.js), which defined it twice char-identically.
function arcTitleMatch(a,b){a=(a||"").toLowerCase();b=(b||"").toLowerCase();if(!a||!b)return false;return a===b||a.indexOf(b)>=0||b.indexOf(a)>=0;}
// Known issue #3 dedupe: an NPC's portrait has ONE canonical home — charSheet.portrait when a
// sheet exists (rides inline in the sync blob, atomic with state), npc.portrait otherwise
// (sheet-less NPCs; travels via the separate /portrait store). ALL display reads go through
// this helper; the npc.portrait fallback also covers pre-dedupe saves before migration runs.
function npcPortrait(n){if(!n)return null;return (n.charSheet&&n.charSheet.portrait)||n.portrait||null;}
/* Portrait ownership follows the sheet, including after an accepted identity merge. The separate
   portrait transport needs a dirty mark when an image moves to a new NPC key. */
function npcPortraitWrite(n,portrait,where){
  var candidate={portrait:portrait||null};
  if(portraitAdmit(candidate,where||("NPC "+n.name))){if(typeof showToast==="function")showToast("⚠ "+n.name+"'s portrait was dropped — not an image");return false;}
  (n.charSheet||n).portrait=candidate.portrait;
  if(n.charSheet)n.portrait=null;
  if(typeof storageAdapter!=="undefined"&&storageAdapter.markPortraitDirty)storageAdapter.markPortraitDirty();
  return true;
}
// Effective img2img strength for a render model (#42): the user's per-model override from Render
// Options when set, else the model's declared default. null when the model's img2img has no
// strength knob (edit-style APIs like nano-banana) — callers hide the control / omit the param.
function img2imgStrength(cfg){
  if(!cfg||!cfg.img2img||typeof cfg.img2img.strength!=="number")return null;
  var o=renderStrength[cfg.id];
  return typeof o==="number"?o:cfg.img2img.strength;
}
// Fixed style boilerplate appended to EVERY fal.ai image-generation prompt (scene render + all
// portrait paths). withImgStyle() applies it at the fal.run boundary rather than baking it into the
// GM prompt-writer instruction, so the string lands verbatim regardless of what the model writes.
// Dedup-safe: the "Edit Prompt → Regenerate" path passes a prompt that already carries the suffix.
/* #208a (owner call 2026-08-21, the Flux drop): a stored render-model id that no longer exists in
   RENDER_MODELS must fall back to the shipped default LOUDLY — a dangling id would break doRender
   on the next click (the loadProviderSettings pruning precedent). */
// The quest panel's COMPASS (owner call 2026-09-03: "it's difficult to know what the current arc should
// be"). Titles ONLY — an arc's objective and an act's goal are the author's spine and routinely state
// outcomes the player has not discovered. Pure over worldState.skeleton; null when there is nothing
// to point at (no skeleton, no active act). Between arcs the act still shows.
// #376 (owner call 2026-09-08): ONE act-label formatter for the status bar, the quest panel and the GM's skeleton
// block. An authored title that already opens with "Act …" ("Act 2: The Severing of Bloodlines") is kept as written;
// any other title gets "Act N: " in front. Three surfaces used to format this three ways and two of them doubled it.
function actLabel(n,title){var at=String(title||"");return /^act\s/i.test(at)?at:"Act "+n+": "+at;}
/* #425 (the_fae_crysalis t33, 2026-09-20): the hero's lived history as ONE digest for the campaign-skeleton generator and
   its reviewer (game.js skeletonCharBlock). Pure over the character: bonds first (who this character's people are), then
   the other defining moments, then the newest story beats in the order they happened, each labelled by the adventure it
   came from (a raw campaign id reads as "an earlier adventure"). "" when the character has no record at all — a fresh
   hero prints no block. Capped so a 2,400-turn record stays a briefing: newest beats kept, oldest dropped. Age is
   deliberately not here (the 2026-08-10 "age is cosmetic-only" ruling). */
var CHAR_RECORD_CAP=3000;
function charRecordDigest(c){
  if(!c)return "";
  var cm=Array.isArray(c.coreMemories)?c.coreMemories:[],sb=Array.isArray(c.storyBeats)?c.storyBeats:[],seen=keyedDict(),bonds=[],rest=[],beats=[],i;
  function label(m){var k=String((m&&m.camp)||"");return !k||/^camp_\d/.test(k)?"an earlier adventure":k;}
  function line(m){var t=String((m&&m.text)||"").replace(/\s+/g," ").trim();if(!t||seen[t])return null;seen[t]=1;return "- ("+label(m)+") "+t;}
  for(i=0;i<cm.length;i++){var l=line(cm[i]);if(!l)continue;if(cm[i].kind==="bond")bonds.push(l);else rest.push(l);}
  var out=bonds.concat(rest),used=out.join("\n").length;
  for(i=sb.length-1;i>=0;i--){var b=line(sb[i]);if(!b)continue;if(used+b.length+1>CHAR_RECORD_CAP)break;beats.unshift(b);used+=b.length+1;}
  return out.concat(beats).join("\n");
}
/* #426 (owner ruling 2026-09-20): the stake modal is asked at Begin only when the hero has no written backstory —
   every legacy import (their record IS their backstory) and a fresh hero who left the field blank. Pure. */
function stakeAskWanted(c){return !!c&&!String(c.backstory||"").trim();}
/* B39 (2026-09-21): ONE observed AudioContext.resume() for every context in the app. B10 root-caused the "Failed to
   start the audio device" report to a resume() whose promise nobody handled, and the v1.437 fix observed only tts.js's
   context; sound.js's earcon context (a second context, reached from every toast, gesture or not) and stt.js's mic
   context kept the bare `try{ctx.resume();}catch(e){}` — a synchronous catch cannot see an async rejection, so the
   B10 fingerprint came back as B39 from the contexts B10 never instrumented. The promise is returned UNCHANGED (callers
   may chain); a reporter rides alongside — never a bare .catch(){}, which would silence the only signal this class
   has ever produced. The crumb + console line keep the record; onRefused lets the owner mark the context doomed. */
function resumeObserved(ctx,tag,onRefused){
  if(!ctx||typeof ctx.resume!=="function")return null;
  var pr;try{pr=ctx.resume();}catch(e){return null;}
  if(pr&&typeof pr.then==="function")pr.then(null,function(e){
    var why=(e&&(e.name+": "+e.message))||String(e);
    if(typeof console!=="undefined")console.warn("[audio] AudioContext.resume() REFUSED ("+(tag||"?")+", state "+ctx.state+"): "+why+" — context marked unrecoverable; the next user gesture rebuilds it");
    if(typeof erCrumb==="function")erCrumb("ctx-refused",(tag||"?")+" "+ctx.state+" "+why.slice(0,40));
    if(typeof onRefused==="function"){try{onRefused(e,why);}catch(_e){}}
  });
  return pr;
}
function questBearing(){
  var sk=(typeof worldState!=="undefined"&&worldState&&worldState.skeleton)||null;if(!sk||!sk.acts)return null;
  var i,j;for(i=0;i<sk.acts.length;i++){var a=sk.acts[i];if(!a||a.status!=="active")continue;
    var arcs=a.arcs||[],out={actN:i+1,actTitle:String(a.title||""),arcN:null,arcOf:arcs.length,arcTitle:null};
    for(j=0;j<arcs.length;j++)if(arcs[j]&&arcs[j].status==="active"){out.arcN=j+1;out.arcTitle=String(arcs[j].title||"");break;}
    return out;}
  return null;
}
function questBearingText(b){
  if(!b)return "";var s=actLabel(b.actN,b.actTitle);/* #376 */
  if(b.arcN)s+="\nArc "+b.arcN+"/"+b.arcOf+" \u201c"+b.arcTitle+"\u201d";
  return s;
}
// #329 roll your own dice — the pure half. parseCheckTag reads "[CHECK:label|+mod|DC n]"; resolveCheck
// turns the player's d20 into the total, the outcome, the [DICE:] record the transcript keeps (the
// same shape the GM writes when it rolls), and the engine note the continuation carries.
/* #654 \u2014 THE DAMAGE ROLL ON A HIT (owner ruling 2026-10-21: the player rolls damage like the check). The grammar the
   [CHECK:] fourth field speaks: NdS, NdS+M, NdS-M over the rendered damage dice (d4 d6 d8 d10 d12 \u2014 a d20 is never
   damage, a d7 has no clip), one to DAMAGE_DICE_MAX dice; a bare dS is one die. Anything else is null and the check
   carries no damage. The faces are rolled by the caller (rollPendingCheck) so resolveCheck stays pure; the record
   text ("2d6+1 = 3 + 5 + 1 = 9", one die and no modifier "1d8 = 4") is written ONCE here and read by the note, the
   [DICE:] record's fourth field and the card. */
var DAMAGE_DICE_SIDES=[4,6,8,10,12],DAMAGE_DICE_MAX=10;
function parseDamageExpr(s){var m=String(s||"").match(/^\s*(\d{0,2})\s*d\s*(\d{1,2})\s*(?:([+-])\s*(\d{1,3}))?\s*$/i);if(!m)return null;var n=m[1]===""?1:parseInt(m[1],10),sides=parseInt(m[2],10),mod=m[3]?(m[3]==="-"?-1:1)*parseInt(m[4],10):0;if(!(n>=1&&n<=DAMAGE_DICE_MAX)||DAMAGE_DICE_SIDES.indexOf(sides)<0)return null;return {n:n,sides:sides,mod:mod,text:n+"d"+sides+(mod?(mod>0?"+":"-")+Math.abs(mod):"")};}
function rollDamageFaces(d){var out=[],i;for(i=0;i<d.n;i++)out.push(1+Math.floor(Math.random()*d.sides));return out;}
function damageTotal(d,faces){var s=0,i;for(i=0;i<faces.length;i++)s+=faces[i];return Math.max(0,s+(d.mod||0));}
function damageRollText(d,faces){var parts=faces.join(" + ");if(d.mod)parts+=(d.mod>0?" + ":" \u2212 ")+Math.abs(d.mod);return d.text+" = "+parts+((faces.length>1||d.mod)?" = "+damageTotal(d,faces):"");}
/* The modifier seat is read as dice first (#654): "1d4+2" stripped to its digits used to parse as +14. */
/* #750 (owner 2026-11-14: "the stakes should be here in the dice modal"): the STAKE rides the tag too \u2014 a prose field after
   the modifier's seat (two words or more, never a DC and never dice), read BEFORE the DC so a stake that mentions one is
   never taken for it. Model text: capped at CHECK_STAKE_MAX, escaped wherever it is painted. null without one. */
var CHECK_STAKE_MAX=200;
function checkStakeField(f,i){var s=String(f||"").trim();if(i<2||!s||parseDamageExpr(s)||/^DC\s*\d+/i.test(s)||!/[A-Za-z]{2,}\s+\S*[A-Za-z]{2,}/.test(s))return null;s=s.replace(/^(?:at\s+)?stake\s*[:\u2014-]\s*/i,"").trim();return s?s.slice(0,CHECK_STAKE_MAX):null;}
/* audit 2026-11-19, C3: the modifier is the field's LEADING signed whole number. The old read stripped every non-digit
   and glued what was left: "+5 vs DC 15" rolled d20+515, and "DC 14" in the modifier's place was a modifier of 14 (a
   natural 1 succeeded). A field that opens with DC, or with words, is no modifier; the number is kept within
   ±CHECK_MOD_MAX. */
/* Review of a7236262 (finding 5): the first cut read only a LEADING number, so one-number fields that used to work rolled
   +0 ("STR +3", "(+3)", "modifier: +3"), and the engine's own minus sign (U+2212, which resolveCheck writes) was not a
   sign. Now: a field that opens with DC is no modifier; with dice in it, the number after the dice ("d20+5"); with ONE
   number, that number; with several, the leading one ("+5 vs DC 15"). Every dash is a minus. */
function checkModField(field){
  var s=String(field==null?"":field).replace(/[\u2212\u2013\u2014]/g,"-").trim(),m;
  function val(sign,digits){var v=parseInt(digits,10)*(sign==="-"?-1:1);return isFinite(v)?Math.max(-CHECK_MOD_MAX,Math.min(CHECK_MOD_MAX,v)):0;}
  if(!s||/^dc\b/i.test(s))return 0;
  m=s.match(/\d*d\d+\s*(?:([+-])\s*(\d+))?/i);if(m)return m[2]?val(m[1],m[2]):0;
  var nums=s.match(/\d+/g)||[];if(!nums.length)return 0;
  if(nums.length===1){m=s.match(/([+-])?\s*(\d+)/);return val(m[1],m[2]);}
  m=s.match(/^([+-])?\s*(\d+)/);return m?val(m[1],m[2]):0;
}
function parseCheckTag(body){var p=String(body||"").split("|"),label=(p[0]||"").trim(),dc=null,dmg=null,stake=null,i;if(!label)return null;var mod=parseDamageExpr(p[1])?0:checkModField(p[1]);for(i=1;i<p.length;i++){var sk=checkStakeField(p[i],i);if(sk){if(!stake)stake=sk;continue;}var m=String(p[i]).match(/DC\s*(\d+)/i);if(m)dc=parseInt(m[1],10);else if(!dmg)dmg=parseDamageExpr(p[i]);}return {label:label,mod:mod,dc:dc,dmg:dmg,stake:stake,dmgOnly:!!(dmg&&dc===null&&parseDamageExpr(p[1]))};}/* #754: dice where the modifier sits and no DC = no d20 at all, the player rolls the damage alone */
/* #750: what the narration read aloud adds while a roll with a stake waits \u2014 the tag is stripped from the prose, so a
   listener (Car Mode, the read-aloud) would otherwise never hear what the modal shows. "" without a stake. Pure. */
function rollStakeSpeech(chk){return (chk&&chk.label&&chk.stake)?" Roll for "+chk.label+". At stake: "+chk.stake+(/[.!?]$/.test(chk.stake)?"":"."):"";}
/* #754 (owner ruling 2026-11-14, "yes, damage only"): an effect the TARGETS save against (a breath weapon, a save-for-half
   spell) has no d20 of the hero's, and the damage had no check to ride — so the GM rolled all of it itself, or invented a
   d20 (Kaelon: [CHECK:Draconic Breath|+3|DC 14]). [CHECK:Draconic Breath|2d6] is the damage alone: the player rolls it,
   the GM rolls each target's save and applies the result. The record's outcome is "damage" (no face: the #371 ratio and
   the #374 risk counter do not count it). */
/* #767 NOTHING HAPPENS BEFORE THE DICE (owner 2026-11-15, Kaelon's greataxe: "The narrative happens before the die roll.
   Once the player sends the attack command, nothing else should happen until those dice are rolled, then narrate the
   outcome"). Mechanism: the player-rolls contract said "emit [CHECK:] and STOP before the outcome", so the GM narrated
   the whole swing and stopped at the blade's edge — the story had already happened when the die was offered.
   Two parts. (1) The rule (api.js CHECK_NO_NARRATION): a roll the player's OWN action needs is the tag and nothing else;
   the reply to the roll narrates the attempt and its outcome together. (2) The hold (here): prose that arrives beside such
   a roll anyway is kept off the page until the dice have come to rest, then shown above the result — it is in the
   transcript and the GM's context either way, so it is delayed, never dropped. A SAVE is the exception both times: the
   world forces it on the hero, and the prose that causes it (the floor gives way) is what the player is rolling against. */
var CHECK_SAVE_RE=/\bsav(?:e|es|ing)\b/i;
function checkHoldsProse(chk){return !!(chk&&typeof chk.label==="string"&&!CHECK_SAVE_RE.test(chk.label));}
/* A narration's prose, held (hidden until preRollReveal) or shown. One renderer for the live turn and the replay. */
function preRollProseHtml(clean,held){var p="<p>"+escProse(clean)+"</p>";return held?'<div class="pre-roll pre-roll-held">'+p+"</div>":p;}
function resolveDamageOnly(chk,faces){var f=(faces&&faces.length)?faces:rollDamageFaces(chk.dmg),dt=damageTotal(chk.dmg,f),dx=damageRollText(chk.dmg,f);
  return {roll:null,total:dt,outcome:"damage",dmgOnly:true,damage:{text:dx,faces:f.slice(),total:dt,sides:chk.dmg.sides},diceTag:"[DICE:"+chk.label+"|"+dx+"|damage]",
    note:"[ENGINE NOTE \u2014 THE PLAYER ROLLED (not a player action): "+chk.label+": "+dt+" damage ("+dx+"). No attack roll was called for. This is the damage BEFORE any saving throw: roll each target's save yourself, halve or cancel it as the ability's own rules say, and apply the result with [ENEMY_HP:]. The damage is final \u2014 never roll it again and do not emit another [DICE:] for it.]"};}
/* #791 (owner 2026-11-27, screenshot: the GREAT AXE ATTACK card printed twice). The reply to a player's roll carries the
   roll's [DICE:] record in front (sendAction, #329), and that record is what the model sees as the opening of its own past
   replies - so it writes the record again itself, against the note's "do not emit another [DICE:] for it" (2 of the 3 rolled
   turns in the field save). An instruction that loses to the model's own output is not repeated louder: the engine takes
   the echo out. Every [DICE:] in the reply that bears the roll's own label is the echo, whatever numbers it states - the
   engine's record is the roll. A [DICE:] under another label (a foe's save, a second check) stays. */
/* #793 (owner 2026-11-28, screenshot: the same result card under TURN 5 and again under TURN 6). The card that asked for
   the roll becomes the result when the die is thrown (rollPendingCheck, #759), and the reply then drew the roll's [DICE:]
   record as a second card right under it. The dice cards a reply to a roll is PAINTED with: every card, or - when the
   roll's own card is still on the page above (`above`) - every card but the roll's own. Display only: the reply, the
   transcript and a rebuilt page keep the record (there the asking card is inert and the record is the one result). */
function rollReplyDiceHtml(resp,rollTag,above){
  if(!above||!rollTag)return diceTxt(resp);
  return diceTxt(rollEchoDrop(resp,rollTag).text);
}
function rollEchoDrop(resp,rollTag){
  var text=String(resp==null?"":resp),m=String(rollTag||"").match(/\[DICE:([^|\]]+)/),out={text:text,dropped:0};
  if(!m||!text)return out;
  var label=m[1].trim().toLowerCase();if(!label)return out;
  out.text=text.replace(/\[DICE:([^|\]]*)(?:\|[^\]]*)?\][ \t]*(?:\r?\n)?/g,function(tag,lab){if(lab.trim().toLowerCase()!==label)return tag;out.dropped++;return "";});
  return out;
}
/* #792 (owner 2026-11-28, save t5: three rolls in a row with "Name the stake before a roll" on and no stake). The GM's
   first [CHECK:] of the fight named none and every later one copied it - its own output outweighs the standing rule. The
   roll's result note is the engine's next word to the GM, so the reminder rides there, with the example, only while the
   setting is on and the check named no stake. A damage-only roll never comes here (resolveDamageOnly answers it). */
function checkStakeOwedText(chk){
  if(!(typeof diceStakeClause!=="undefined"&&diceStakeClause)||!chk||chk.stake)return "";
  return " Your [CHECK:] for this roll named no stake, so the player rolled without knowing what failure would cost. On every later roll put it as the LAST field of the tag, one short clause the hero can see - [CHECK:Pick the lock|+4|DC 15|a snapped pick and the guard's attention] - an attack's dice field comes before it.";
}
function resolveCheck(chk,roll,faces){if(chk&&chk.dmgOnly&&chk.dmg)return resolveDamageOnly(chk,faces);var total=roll+(chk.mod||0),outcome=(chk.dc!=null)?(total>=chk.dc?"success":"failed"):(roll===20?"critical":(roll===1?"fumble":"rolled"));
  /* #654: a hit keeps the damage the click rolled (success, or no DC to judge by \u2014 the GM decides whether it lands); a miss
     or a fumble drops the faces and says so. No faces (a caller that rolled none) leaves the damage to the GM, silently. */
  var hit=outcome!=="failed"&&outcome!=="fumble",damage=null,dmgLine="";
  if(chk.dmg&&hit&&faces&&faces.length){var dt=damageTotal(chk.dmg,faces),dx=damageRollText(chk.dmg,faces);damage={text:dx,faces:faces.slice(),total:dt,sides:chk.dmg.sides};
    dmgLine=(chk.dc!=null?" The blow lands for "+dt+" damage ("+dx+")":" If the blow lands it deals "+dt+" damage ("+dx+")")+" \u2014 apply it with [ENEMY_HP:]; the damage is rolled too, never roll it again.";}
  else if(chk.dmg&&!hit)dmgLine=" A miss deals no damage; roll none.";
  var note="[ENGINE NOTE \u2014 THE PLAYER ROLLED (not a player action): "+chk.label+": d20 = "+roll+(chk.mod?(chk.mod>0?" + ":" \u2212 ")+Math.abs(chk.mod):"")+" = "+total+(chk.dc!=null?" against DC "+chk.dc:"")+" \u2192 "+outcome.toUpperCase()+"."+((chk.stake&&!hit)?" The player was told before rolling that failure would cost: "+chk.stake+" \u2014 it is owed now.":"")/* #750 */+dmgLine+" Narrate the attempt and its outcome now, as one moment — nothing of it has been told yet (#767); the roll is final \u2014 do not roll again and do not emit another [DICE:] for it."+checkStakeOwedText(chk)+"]";
  /* #666 (owner 2026-10-24): the record STATES its face — "d20 = 1 + 1 = 2", "d20 = 7" when nothing is added — the GM's own
     #350 stated form, so the card prints the natural roll and the handler reads the total after the last "=" (#660). */
  var stated="d20 = "+roll+(chk.mod?(chk.mod>0?" + ":" \u2212 ")+Math.abs(chk.mod)+" = "+total:"");
  return {roll:roll,total:total,outcome:outcome,damage:damage,diceTag:"[DICE:"+chk.label+"|"+stated+"|"+outcome+(damage?"|"+damage.text:"")+"]",note:note};}
function rollD20(){return 1+Math.floor(Math.random()*20);}
// #350 (owner 2026-09-05: "more often than not the player gets 14+ — I wanted a record to verify"): THE dice
// record. Nothing kept a roll before — [DICE:] was strip-only and the player's own roll rode a silent send
// that left no transcript line. Every roll the engine sees is filed here: the player's click (face, mod,
// DC, outcome — authoritative) and any [DICE:] the GM writes (label, total, outcome; the face only when
// the GM states it). Bounded ring (monotonic-resources rule); rides the save and the sync blob.
var DICE_LOG_MAX=500;
function diceLogFile(e){
  if(!worldState||!e)return null;if(!worldState.diceLog)worldState.diceLog=[];
  var rec={t:(typeof e.t==="number")?e.t:(worldState.turn||0),by:e.by==="gm"?"gm":"player",label:String(e.label||"").slice(0,80),
    face:(typeof e.face==="number"&&e.face>=1&&e.face<=20)?e.face:null,mod:(typeof e.mod==="number")?e.mod:null,dc:(typeof e.dc==="number")?e.dc:null,
    total:(typeof e.total==="number")?e.total:null,outcome:String(e.outcome||"").slice(0,20)};
  if(e.dmg&&typeof e.dmg.total==="number")rec.dmg={text:String(e.dmg.text||"").slice(0,80),faces:(Array.isArray(e.dmg.faces)?e.dmg.faces:[]).slice(0,DAMAGE_DICE_MAX),total:e.dmg.total};/* #654: the damage the hit rolled — only on a record that has one */
  worldState.diceLog.push(rec);while(worldState.diceLog.length>DICE_LOG_MAX)worldState.diceLog.shift();
  return rec;
}
/* #660: the total a [DICE:] second field states. A stated form ("d20 = 19 + 2 = 21 vs DC 12", the GM's #350 form and the
   player's record since #666) names it after its LAST "=" — the digits mashed together read 201922112 before; a bare
   field keeps its first number ("17 vs DC 12" is 17); NaN when it states none. Pure; the DICE handler's one read. */
function diceTotalOf(f){var s=String(f||""),eq=s.lastIndexOf("="),m=(eq>=0?s.slice(eq+1):s).match(/-?\d+/);return m?parseInt(m[0],10):NaN;}
// The readout — pure, engine-tested, shared by Table Talk and whoever else asks. Faces are counted only
// where a face was recorded (the player's own rolls, or a GM tag that stated one).
function diceStats(log){
  log=log||(worldState&&worldState.diceLog)||[];var n=log.length,faces=[],hist={},hi=0,sum=0,byP=0,byG=0,succ=0,judged=0,dcs=[],i;
  for(i=1;i<=20;i++)hist[i]=0;
  for(i=0;i<n;i++){var r=log[i];if(r.by==="gm")byG++;else byP++;
    if(typeof r.face==="number"){faces.push(r.face);hist[r.face]++;sum+=r.face;if(r.face>=14)hi++;}
    if(typeof r.dc==="number")dcs.push(r.dc);
    if(r.outcome==="success"||r.outcome==="failed"){judged++;if(r.outcome==="success")succ++;}}
  var dcMean=dcs.length?Math.round(dcs.reduce(function(a,b){return a+b;},0)/dcs.length*10)/10:null;
  return {rolls:n,byPlayer:byP,byGm:byG,faces:faces.length,hist:hist,meanFace:faces.length?Math.round(sum/faces.length*100)/100:null,
    share14plus:faces.length?Math.round(hi/faces.length*1000)/10:null,expected14plus:35,judged:judged,successRate:judged?Math.round(succ/judged*1000)/10:null,dcMean:dcMean};
}
function diceStatsLine(){
  var s=diceStats();if(!s.rolls)return "";
  return "Dice record: "+s.rolls+" roll"+(s.rolls>1?"s":"")+" ("+s.byPlayer+" by the player, "+s.byGm+" by the GM)"
    +(s.faces?"; d20 faces recorded "+s.faces+", mean "+s.meanFace+", 14+ on "+s.share14plus+"% (a fair die: 35%)":"; no d20 faces recorded yet")
    +(s.judged?"; checks against a DC: "+s.judged+", success "+s.successRate+"%"+(s.dcMean!=null?", mean DC "+s.dcMean:""):"")+".";
}
// ── #355 the REGISTER guard (owner ruling 2026-09-06: ledgers are banned as a STORY DEVICE, never as data) ──
// The GM used "the ledger rots" as its big line six hours after the ruling. The data.js rule bans
// building plots on paperwork; this is the model's own metaphor vocabulary, which no plot rule
// touches — the #227 antiquity-ratchet class (house style beating the voice directive). Three parts:
// a STYLE clause at the end of the prompt, this census on the CLEANED narration (player text and
// Table Talk never scanned), and an engine note the next turn naming the word — the "new channel"
// lesson: an instruction that loses to the model's own recent output must arrive beside it.
// The list is deliberately tight — unambiguous clerical nouns only. "account", "contract", "bill",
// "record", "register" and "the books" are all legitimate English in a fantasy mouth and stay out.
var REGISTER_WORDS=["ledger","ledgers","invoice","invoices","invoiced","paperwork","bookkeeping","bookkeeper","clerical","spreadsheet","spreadsheets","accountant","accountants","tally sheet","balance sheet",
  /* #459 ② (owner 2026-09-25, the Necrotic Dungeon's "soul-tax lien" recited at a village hearth): the debt-and-tithe half of the
     register — every consumer inherits it (the #355 note, the #372 chapter guard, the labels, the sheet report, the #459 skeleton gate
     and record guard). "collateral" is the owner's call and catches "collateral damage" too — a known, accepted false positive. */
  "lien","liens","tithe","tithes","collateral","creditor","creditors","escrow","foreclosures","foreclosure","foreclosed","foreclose","repayments","repayment","soul-tax"];
var REGISTER_RE=new RegExp("\\b(?:"+REGISTER_WORDS.map(function(w){return w.replace(/ /g,"\\s+");}).join("|")+")\\b","gi");
var REGISTER_LOG_MAX=50;
/* #372: the guard's reach. ONE scanner over a word list (registerScan is the #355 instance, signature kept).
   PAPERWORK_WORDS extend the tight list for LABELS and SHEETS only — plot nouns a prose list cannot see ("Recover
   the manifest" is the ledger plot by another door) — never for the narration note, whose false-positive
   discipline (#355) stands. IDIOM_WORDS is a second census, modern idiom, numbers only: no note, no latch. */
function wordListRe(words){return new RegExp("\\b(?:"+words.map(function(w){return w.replace(/ /g,"\\s+");}).join("|")+")\\b","gi");}
function wordListScan(text,re){var out=[],seen=keyedDict(),m,r=new RegExp(re.source,"gi");while((m=r.exec(String(text||"")))){var w=m[0].toLowerCase().replace(/\s+/g," ");if(!seen[w]){seen[w]=1;out.push(w);}}return out;}
function registerScan(text){return wordListScan(text,REGISTER_RE);}
/* #481 C7 (audit 2026-09-29, owner ruling + Fable): a campaign may NAME its plot objects with register words ("tithe-engines",
   "soul-tax lien" — a legacy skeleton written before the #459 gate, an item called "Ledger fragment", an ability "Ledger
   Memory"). The scan stays on FREE PROSE: registerMaskNames blanks every exact canonical name (whole phrase, any case, a
   typographic apostrophe allowed) before registerScan reads the text. ONE helper, used by the record guard, the #372
   chapter guard and the narration scan. Pure. */
function registerMaskNames(text,names){
  var s=String(text==null?"":text),list=(names||[]).map(function(n){return String(n==null?"":n).trim();}).filter(function(n){return n.length>=3;}).sort(function(a,b){return b.length-a.length;}),i;
  for(i=0;i<list.length;i++){var esc=list[i].replace(/[.*+?^${}()|[\]\\]/g,"\\$&").replace(/['\u2019]/g,"['\u2019]").replace(/\s+/g,"\\s+");
    s=s.replace(new RegExp("(^|[^A-Za-z0-9])("+esc+")(?![A-Za-z0-9])","gi"),function(m0,pre,nm){return pre+nm.replace(/\S/g,"\u25a1");});}
  return s;
}
function registerScanProse(text,names){return registerScan(registerMaskNames(text,names));}
/* #481 C7: the canonical names a record line may carry as written — the identifiers the record keys things by (the hero and
   every NPC and alias, places, quest, act and arc titles, carried items, abilities and spells, item canon, factions) and
   the skeleton's OWN register terms as written (a legacy premise built on a "soul-tax" keeps its word; a post-#459
   skeleton has none). Lore — the text being guarded — is never a source. Pure over the live state. */
function recordCanonNames(){
  var out=[],seen=keyedDict();
  function add(n){n=String(n==null?"":(typeof n==="object"&&n.name!=null?n.name:n)).trim();if(n.length<3)return;var k=n.toLowerCase();if(seen[k])return;seen[k]=1;out.push(n);}
  function item(e){var b=String(e.name).split(/\s+[\u2014\u2013]\s+|\s+-\s+/)[0].replace(/\s*\([^)]*\)\s*$/,"");add(b);}
  function sheet(cs){if(!cs)return;invEntries(cs.inventory||[]).forEach(item);/* #599 (b5): the pack through the module */(cs.abilities||[]).forEach(add);(cs.spells||[]).forEach(add);}
  if(typeof worldState==="undefined"||!worldState)return out;
  var ws=worldState,mem=(typeof memory!=="undefined"&&memory)||{};
  if(ws.character){add(ws.character.name);sheet(ws.character);}
  (ws.npcs||[]).forEach(function(n){if(!n)return;add(n.name);(n.aliases||[]).forEach(add);sheet(n.charSheet);});
  Object.keys(mem.npcs||{}).forEach(function(k){add(k);((mem.npcs[k]&&mem.npcs[k].aliases)||[]).forEach(add);});
  Object.keys((mem.map&&mem.map.nodes)||{}).forEach(function(k){add(k.split("|").pop());});
  (ws.questLog||[]).forEach(function(q){if(q)add(q.title);});Object.keys(mem.quests||{}).forEach(add);
  Object.keys(ws.itemBible||{}).forEach(add);(ws.factions||[]).forEach(add);
  var sk=ws.skeleton;
  if(sk){var parts=[sk.premise];
    (sk.acts||[]).forEach(function(a){if(!a)return;add(a.title);add(String(a.title||"").replace(/^\s*act\s*\d+\s*[:.\-\u2013\u2014]\s*/i,""));parts.push(a.title,a.goal,a.turningPoint);(a.arcs||[]).forEach(function(r){if(!r)return;add(r.title);parts.push(r.title,r.objective);});});
    var skText=parts.filter(function(x){return x;}).join(" \n "),re=new RegExp(REGISTER_RE.source,"gi"),m;
    while((m=re.exec(skText))){var st=m.index,en=m.index+m[0].length;while(st>0&&/[A-Za-z0-9\-]/.test(skText.charAt(st-1)))st--;while(en<skText.length&&/[A-Za-z0-9\-]/.test(skText.charAt(en)))en++;add(skText.slice(st,en).replace(/^-+|-+$/g,""));}}
  return out;
}
var PAPERWORK_WORDS=["voucher","vouchers","manifest","manifests","requisition","requisitions","bearer note","bearer notes"];
var LABEL_RE=wordListRe(REGISTER_WORDS.concat(PAPERWORK_WORDS));
var IDIOM_WORDS=["christmas","refrigerator","refrigerators","napalm","fiscal quarter","fiscal quarters","low orbit","television","televisions","telephone","telephones","microwave","microwaves","laser","lasers","radar","robot","robots","computer","computers","adrenaline"];
var IDIOM_RE=wordListRe(IDIOM_WORDS);
function idiomScan(text){return wordListScan(text,IDIOM_RE);}
/* ③ the plot channel: the operands of the three lifecycle tags, pipes to spaces, in order of appearance — never the prose */
function registerLabelScan(raw){var ops=[],m,re=/\[(?:QUEST|QUEST_STEP|SCHEDULE):([^\]]*)\]/g;while((m=re.exec(String(raw||""))))ops.push(m[1].replace(/\|/g," "));return wordListScan(ops.join(" \n "),LABEL_RE);}
/* the census ring — one field, three channels (chapter / label / idiom), each capped like #355's ring; extra fields
   ride the entry (the chapter channel records reasked/cleaned). Never arms registerPing: these are counts. */
function registerCensusFile(channel,hits,turn,extra){
  if(typeof worldState==="undefined"||!worldState||!hits||!hits.length)return hits||[];
  if(!worldState.registerCensus||typeof worldState.registerCensus!=="object")worldState.registerCensus=keyedDict();
  var c=worldState.registerCensus;if(!(c[channel] instanceof Array))c[channel]=[];
  var i,k;for(i=0;i<hits.length;i++){var e={turn:turn,word:hits[i]};if(extra)for(k in extra)e[k]=extra[k];c[channel].push(e);}
  while(c[channel].length>REGISTER_LOG_MAX)c[channel].shift();
  return hits;
}
function registerCensusStats(ws){ws=ws||(typeof worldState!=="undefined"?worldState:null);var c=(ws&&ws.registerCensus)||{},out={chapter:0,chapterDirty:0,label:0,idiom:0,record:0,recordDropped:0,recordDeferred:0,recordEvicted:0},i;
  var ch=c.chapter||[];for(i=0;i<ch.length;i++){out.chapter++;if(ch[i].reasked&&ch[i].cleaned===false)out.chapterDirty++;}
  var rc=c.record||[];for(i=0;i<rc.length;i++){out.record++;if(rc[i].dropped)out.recordDropped++;if(rc[i].deferred)out.recordDeferred++;if(rc[i].evicted)out.recordEvicted++;}/* #481 C7: deferred to the next window, and evicted from a full queue *//* #459 ③: knowledge/lore lines re-asked, and how many were dropped */
  out.label=(c.label||[]).length;out.idiom=(c.idiom||[]).length;return out;}
function registerCensusLine(){var s=registerCensusStats();if(!s.chapter&&!s.label&&!s.idiom&&!s.record)return "";return "Register census (counts only, no correction): chapter summaries "+s.chapter+(s.chapterDirty?" ("+s.chapterDirty+" still dirty after a re-ask)":"")+", quest/schedule labels "+s.label+", modern idiom "+s.idiom+(s.record?", record lines "+s.record+" ("+s.recordDropped+" dropped"+(s.recordDeferred?", "+s.recordDeferred+" deferred":"")+(s.recordEvicted?", "+s.recordEvicted+" evicted":"")+")":"")+".";}
/* ② the authoring seams, read at the SHEET rather than hooked at four call sites (wizard, blueprint import,
   generateNpcSheet, the #330 want birth): the live sheet is what every seam wrote, so one census over it covers
   them all, and a hand edit in the character editor too. REPORT only — personality is the player's, never the
   engine's to retro-edit. The wider label list applies: a sheet is authored text, and the reader is a human. */
var SHEET_REGISTER_FIELDS=[["backstory","backstory"],["trait","trait"],["flaw","flaw"],["motivation","motivation"],["appear","look"]];
function sheetRegisterReport(ws){
  ws=ws||(typeof worldState!=="undefined"?worldState:null);var out=[];if(!ws)return out;
  function scanSheet(name,s){if(!s)return;var i;for(i=0;i<SHEET_REGISTER_FIELDS.length;i++){var f=SHEET_REGISTER_FIELDS[i],v=s[f[0]];if(typeof v==="string"&&v){var h=wordListScan(v,LABEL_RE);if(h.length)out.push({name:name,field:f[1],words:h});}}
    var w=s.agenda&&s.agenda.want;if(typeof w==="string"&&w){var hw=wordListScan(w,LABEL_RE);if(hw.length)out.push({name:name,field:"want",words:hw});}
    /* #481 C9: the names a sheet carries — an ability ("Ledger Memory") or an item ("Ledger fragment") — are reported too */
    (s.abilities||[]).forEach(function(a){var an=String((a&&a.name!=null)?a.name:(a||"")).trim();if(!an)return;var ha=wordListScan(an,LABEL_RE);if(ha.length)out.push({name:name,field:"ability",words:ha,text:an});});
    invEntries(s.inventory||[]).forEach(function(it){var inm=String(it.name).split(/\s+[\u2014\u2013]\s+/)[0].trim();if(!inm)return;/* #599 (b5): through the module */var hi=wordListScan(inm,LABEL_RE);if(hi.length)out.push({name:name,field:"item",words:hi,text:inm});});}
  if(ws.character)scanSheet(ws.character.name||"the player",ws.character);
  var n=ws.npcs||[],i;for(i=0;i<n.length;i++)if(n[i]&&n[i].charSheet)scanSheet(n[i].name,n[i].charSheet);
  return out;
}
function registerStats(log){log=log||(worldState&&worldState.registerSlips)||[];var by=keyedDict(),i;for(i=0;i<log.length;i++){var w=log[i].word;by[w]=(by[w]||0)+1;}return {slips:log.length,byWord:by,lastTurn:log.length?log[log.length-1].turn:null};}
function registerStatsLine(){var s=registerStats();if(!s.slips)return "";var parts=Object.keys(s.byWord).sort().map(function(w){return w+" \u00d7"+s.byWord[w];});return "Register slips (clerical words the narration used and was corrected on): "+s.slips+" ("+parts.join(", ")+"), last at turn "+s.lastTurn+".";}
// ── #356 THE elapsed ticker (owner rule 2026-09-06: "we should always have the counter while we're
// rendering — keeps the UI alive and lets the user know we're working on something") ──
// One heartbeat for every in-flight status line: scene renders, portrait renders, portrait reads,
// the loading modal. A frozen status reads as broken long before it reads as slow (the 2026-08-31
// Seedream hang). set() swaps the base text while the seconds keep counting (the queue lane's real
// state); stop() must run BEFORE any terminal text is written or the next tick overwrites it — the
// isConnected self-stop covers hosts that simply vanish. Node-safe (the interval is unref'd).
function elapsedTicker(el,base,opts){
  var t0=Date.now(),cur=String(base||""),text=!!(opts&&opts.text),style=(opts&&opts.style)||"color:var(--t2);font-style:italic;",id=null;
  function secs(){return Math.round((Date.now()-t0)/1000);}
  function paint(){if(!el)return;var s=(cur?cur+" ":"")+secs()+"s";if(text)el.textContent=s;else el.innerHTML="<span style='"+style+"'>"+escHtml(s)+"</span>";/* audit 2026-11-19, H13: the base text is text */}
  function stop(){if(id!==null){clearInterval(id);id=null;}}
  paint();
  if(typeof setInterval==="function"){id=setInterval(function(){if(el&&el.isConnected===false){stop();return;}paint();},1000);if(id&&typeof id.unref==="function")id.unref();}
  return {set:function(b){cur=String(b||"");paint();},stop:stop,seconds:secs,base:function(){return cur;}};
}
// #328: the [SUGGEST:a|b|c] payload → up to three clean actions. Leading "A)" / "1." markers and
// asterisks are dropped (the v1.90 parseActions lesson); blanks vanish. Pure.
function parseSuggestTag(body){var out=[],parts=String(body||"").split("|"),i;for(i=0;i<parts.length&&out.length<3;i++){var t=parts[i].replace(/\*/g,"").trim().replace(/^[(\[]?(?:[A-Ca-c]|[1-3])[)\].:]\s*/,"").trim();if(t.length>1)out.push(t);}return out;}
// ── #330 companions with agendas (owner sketch 2026-09-04) ─────────────────────────────────────
// A companion carries ONE active want on their sheet plus a SILENT backlog; readable, never editable
// (personality is not the player's to tailor). Sources: the blueprint's dossier line (adopted at the
// next commit), the GM at recruitment (the ask note), or a defining moment (the birth roll). Refusal
// is the ceiling — a companion never leaves over a want. The pure half lives here.
// kind is "peaceful" or "violent" (owner 2026-09-04: no shared stem, so no substring can ever misfile one as the other).
function agendaKindOf(k){k=String(k||"").toLowerCase();if(/peace|non/.test(k))return "peaceful";return /viol|blood|kill|avenge|slay/.test(k)?"violent":"peaceful";}
/* Growth needs evidence from THIS reply, not its own tag or a stored presence record. SAY is the
   same attribution read by derivePresenceFromResponse; an end-node cast omission cannot erase speech.
   Prose short names must be whole words and unique on the roster, never an article or a shared prefix. */
function companionGrowthOnScreen(text,cs){
  var re=/\[SAY:([^\]|]+)(?:\|[^\]]*)?\]/g,m;
  while((m=re.exec(String(text||""))))if(findCompanionChar(m[1].trim())===cs)return true;
  var name=String(cs.name||""),prose=String(text||"").replace(/\[[^\]]*\]/g,""),first=name.split(" ")[0];
  function named(n){return !!n&&new RegExp("(^|[^a-z0-9])"+n.replace(/[.*+?^{}()|[\]\\$]/g,"\\$&")+"(?=$|[^a-z0-9])","i").test(prose);}
  if(named(name))return true;
  if(!first||/^(the|a|an)$/i.test(first)||!named(first))return false;
  var candidates=keyedDict(),npcs=worldState.npcs||[],i,k;
  function take(n){if(String(n||"").split(" ")[0].toLowerCase()===first.toLowerCase())candidates[String(n).toLowerCase()]=1;}
  take(worldState.character&&worldState.character.name);
  for(i=0;i<npcs.length;i++)take(npcs[i].name);
  for(k in (memory.npcs||{}))take(k);
  return Object.keys(candidates).length===1;
}
// #370 (owner ruling 2026-09-07): a flaw is malleable. companionGrow rewrites the sheet's flaw when the GM files
// [COMPANION_GROWTH:Name|the flaw|what replaced it]; the old flaw must be the one on the sheet (a shared content
// word), the old text is kept in growth[], and the caller files the defining moment and toasts. Null = refused.
function companionGrow(cs,oldFlaw,newFlaw,turn){
  if(!cs||!cs.flaw||!newFlaw)return null;var was=String(cs.flaw),o=String(oldFlaw||"").toLowerCase(),w=was.toLowerCase();
  var ok=!!o&&(w.indexOf(o)>=0||o.indexOf(w)>=0);if(!ok){var ot=o.split(/[^a-z]+/).filter(function(x){return x.length>=4;}),i;for(i=0;i<ot.length&&!ok;i++)if(w.indexOf(ot[i])>=0)ok=true;}
  if(!ok)return null;var now=String(newFlaw).trim().slice(0,160);if(!now||now.toLowerCase()===w)return null;
  if(!cs.growth)cs.growth=[];cs.growth.push({was:was,now:now,turn:turn});cs.flaw=now;return {old:was,now:now};
}
/* #437 (owner rulings 2026-09-24): a companion's MOTIVATION has a lifecycle — fulfilled → none standing → born by the
   story. The Necrotic Dungeon's ledger plot grew from Daeris's purpose ("find the original creditor… close the
   account"), settled two campaigns earlier (Runelords t1264, "her debts were paid") and never retired: the freeform
   generator read the closed debt as an open thread. Retirement: the GM tag at a defining moment, the summarizer's
   belt, the character editor. Birth: the story only (#347 — never manufactured), every filing toasts, and the write
   path REFUSES a paperwork purpose (the #372 label list). Retired lines archive on the sheet (P12 — nothing vanishes)
   and travel with it. The hero's purpose is the player's and never passes through here. */
var MOTIVATION_SETTLED_RE=/^\s*(settled|fulfilled|done|closed|abandoned|outgrown)\b\s*(?:[:—\-]\s*|$)/i;/* #515: the keyword needs its separator or the end of the text — "Done running: she will…" is a new purpose */
/* #481 C8 (audit 2026-09-29, Fable-approved): a campaign stamp is the display name (camp) AND the id (campId). Every
   reader used to compare display names, so renaming a campaign turned its own moments into "an earlier adventure"
   (fae t89). ONE stamper and ONE comparator. campStampOn(obj[, name]) stamps the current campaign; an explicit name
   keeps that name and carries the id only when it IS the current campaign's name. campIsCurrent(rec) compares by id
   when both sides carry one, else by name. An unstamped record counts as this campaign's (the long-standing convention).
   campRestamp is the rename's re-stamp for name-only legacy entries; an already-renamed legacy save is not repaired. */
function campStampOn(obj,name){
  var ws=(typeof worldState!=="undefined"&&worldState)?worldState:null,cur=String((ws&&ws.campName)||"");
  obj.camp=(name!=null)?String(name):cur;
  if(ws&&ws.campId&&obj.camp===cur)obj.campId=ws.campId;
  return obj;
}
/* #481 C5 (audit 2026-09-29, Fable-approved): a SCENE stays in its campaign. The scene registry is a sheet's OUTFIT and its
   relationship DYNAMICS (worn gear and bonds are the character's own and cross untouched). sceneFieldsCross is the ONE
   boundary every adoption/import site runs (startGame, importVillageResidents, adoptLibraryHero, adoptLibraryCompanion,
   _addImportedCompanion): an incoming outfit crosses only when it carries THIS campaign's stamp (outfitSet stamps with
   campStampOn); every dynamic is left at the door. sceneTurnLive is the render's negative-age test — a turn stamped after
   the current turn is another campaign's clock (Princess t18 served an outfit from t169 and a mood from t2106). There is no
   same-campaign age gate: this campaign's scene renders exactly as before. */
function sceneFieldsCross(sheet){
  if(!sheet||typeof sheet!=="object")return sheet;
  var o=sheet.outfit;if(o&&!((o.camp!==undefined||o.campId)&&campIsCurrent(o)))delete sheet.outfit;
  (sheet.relationships||[]).forEach(function(r){if(r&&r.dynamic){r.dynamic="";r.dynamicTurn=null;}});
  return sheet;
}
function sceneTurnLive(turn){var now=(typeof worldState!=="undefined"&&worldState&&typeof worldState.turn==="number")?worldState.turn:0;return !(typeof turn==="number"&&turn>now);}
function campIsCurrent(rec){
  if(!rec)return true;
  var ws=(typeof worldState!=="undefined"&&worldState)?worldState:null;
  if(rec.campId&&ws&&ws.campId)return rec.campId===ws.campId;
  if(!rec.camp)return true;
  if(!rec.campId&&/^camp_\d/.test(rec.camp))return !!(ws&&rec.camp===ws.campId);/* a legacy stamp that holds the id itself */
  return rec.camp===String((ws&&ws.campName)||"");
}
/* #509: every record campStampOn stamps — the three moment lists on every sheet (the hero and every charSheet), and each
   sheet's outfit. ONE walk, read by both re-stamps below. */
var CAMP_STAMPED_LISTS=["coreMemories","storyBeats","motivationHistory","voiceLines"/* #552 */];
function campStampedEach(ws,fn){
  if(!ws)return;
  var sheets=[ws.character],i;
  for(i=0;i<(ws.npcs||[]).length;i++)if(ws.npcs[i]&&ws.npcs[i].charSheet)sheets.push(ws.npcs[i].charSheet);
  sheets.forEach(function(cs){if(!cs)return;
    CAMP_STAMPED_LISTS.forEach(function(f){(cs[f]||[]).forEach(function(r){if(r)fn(r);});});
    if(cs.outfit&&typeof cs.outfit==="object")fn(cs.outfit);
  });
}
function campRestamp(ws,oldName,newName,id){
  var n=0;
  campStampedEach(ws,function(r){
    if(r.campId&&id&&r.campId===id){if(r.camp!==newName){r.camp=newName;n++;}}
    else if(!r.campId&&oldName&&r.camp===oldName){r.camp=newName;if(id)r.campId=id;n++;}
  });
  return n;
}
/* #509: the campaign's ID changed under it — a re-minted import (#423: the file's id is not one this device owns) or the
   re-home after a cloud save was refused for another account. campIsCurrent compares by id first (C8), so without this the
   campaign's own moments read as "an earlier adventure" and the Village held them back. Every record stamped with the old
   id follows; another campaign's records keep their own ids. Returns the count. */
function campRestampId(ws,oldId,newId){
  var n=0;
  if(!oldId||!newId||oldId===newId)return 0;
  campStampedEach(ws,function(r){if(r.campId===oldId){r.campId=newId;n++;}});
  return n;
}
function motivationSettle(cs,how,turn,camp){
  if(!cs||typeof cs.motivation!=="string"||!cs.motivation.trim())return null;
  var was=cs.motivation.trim(),h=String(how||"").trim().slice(0,200)||"settled";
  /* #459 (owner 2026-09-25): the settled filing lands in plain speech — a how written in the banned register (the label list)
     falls to a bare "settled", loudly; the purpose still settles (that fact is real), only its wording is refused, so the
     growth core memory the filing writes never recites it either. */
  var _hh=(typeof wordListScan==="function"&&typeof LABEL_RE!=="undefined")?wordListScan(h,LABEL_RE):[];
  if(_hh.length){if(typeof console!=="undefined")console.warn("[motivation] #459 "+(cs.name||"?")+": the settled reason was written in accountant's language ("+_hh.join(", ")+") — filed as a bare 'settled': \""+h.slice(0,80)+"\"");h="settled";}
  if(!cs.motivationHistory)cs.motivationHistory=[];
  var rec=campStampOn({text:was,how:h,turn:turn},camp);/* #481 C8 */
  cs.motivationHistory.push(rec);cs.motivation="";return rec;
}
function motivationBirthText(text){return String(text||"").trim().slice(0,200);}
function motivationBirth(cs,text,turn,camp){
  if(!cs)return null;var t=motivationBirthText(text);if(!t)return null;
  var hits=(typeof wordListScan==="function"&&typeof LABEL_RE!=="undefined")?wordListScan(t,LABEL_RE):[];
  if(hits.length)return {refused:hits};
  var was=(typeof cs.motivation==="string")?cs.motivation.trim():"";if(was&&was.toLowerCase()===t.toLowerCase())return null;
  if(was)motivationSettle(cs,"replaced by a new purpose",turn,camp);
  cs.motivation=t;return {now:t,replaced:was||null};
}
/* "" while a purpose stands or when none was ever recorded; otherwise how and where the last one ended — never its
   old words, so a closed paperwork purpose stays closed in the prompt. */
function motivationSettledLine(cs,opts){
  if(!cs||(typeof cs.motivation==="string"&&cs.motivation.trim()))return "";
  var h=cs.motivationHistory;if(!h||!h.length)return "";var last=h[h.length-1];
  return "settled"+(last.camp?" in "+last.camp:"")+(opts&&opts.omitHow?"":": "+(last.how||"settled"));
}
// #386: a companion acted on their flaw unbidden — file it (ring of 20, the sheet's stamp). Null when refused.
function companionInitiativeFile(cs,what,turn){
  if(!cs||!cs.name||!what)return null;var w=String(what).trim().slice(0,200);if(!w)return null;
  if(!worldState.companionInitiatives)worldState.companionInitiatives=[];var rec={name:cs.name,what:w,turn:turn};
  worldState.companionInitiatives.push(rec);while(worldState.companionInitiatives.length>20)worldState.companionInitiatives.shift();cs.initiativeTurn=turn;return rec;
}
// The freshest act inside the window, or null.
function companionInitiativeRecent(){var ws=(typeof worldState!=="undefined")?worldState:null;if(!ws||!ws.companionInitiatives||!ws.companionInitiatives.length)return null;var r=ws.companionInitiatives[ws.companionInitiatives.length-1],every=(typeof COMPANION_INITIATIVE_EVERY==="number")?COMPANION_INITIATIVE_EVERY:12;return (ws.turn-(r.turn||0)<every)?r:null;}
function agendaFile(cs,want,kind,source,turn){
  if(!cs||!want)return null;var rec={want:String(want).trim().slice(0,160),kind:agendaKindOf(kind),source:source||"gm",born:turn};
  if(!rec.want)return null;
  /* audit 2026-11-19, M7: a want re-stated was queued again every time, the queue had no bound, and all of it rides the
     prompt and the portable sheet. "known" = it is the active want or already waiting; "full" = AGENDA_QUEUE_MAX wait. */
  var _wk=rec.want.toLowerCase(),_wi;
  if(cs.agenda&&String(cs.agenda.want||"").trim().toLowerCase()===_wk)return "known";
  for(_wi=0;_wi<(cs.agendaQueue||[]).length;_wi++)if(String(cs.agendaQueue[_wi].want||"").trim().toLowerCase()===_wk)return "known";
  if(!cs.agenda){rec.since=turn;rec.lastBeat=(typeof clockNow==="function")?clockNow():0;cs.agenda=rec;return "active";}
  if(!cs.agendaQueue)cs.agendaQueue=[];
  if(cs.agendaQueue.length>=AGENDA_QUEUE_MAX)return "full";
  cs.agendaQueue.push(rec);return "silent";
}
// Complete the ACTIVE want (no fragment) — the oldest silent one is promoted and the announce note armed —
// or resolve a SILENT want early by fragment (the Spike case): filed to history, nothing promoted.
function agendaComplete(cs,fragment,turn,how){
  if(!cs)return null;if(!cs.agendaHistory)cs.agendaHistory=[];var f=String(fragment||"").trim().toLowerCase(),i;
  if(f&&cs.agendaQueue&&cs.agendaQueue.length){for(i=0;i<cs.agendaQueue.length;i++){if(String(cs.agendaQueue[i].want).toLowerCase().indexOf(f)>=0){var q=cs.agendaQueue.splice(i,1)[0];q.done=turn;q.how=how||"resolved before its turn";cs.agendaHistory.push(q);cs.agendaQueue=cs.agendaQueue.filter(function(x){return String((x&&x.want)||"").trim().toLowerCase()!==String(q.want||"").trim().toLowerCase();});/* #777 review: an old save's duplicate of the want just resolved */return {done:q.want,promoted:null,early:true};}}}
  if(!cs.agenda)return null;var a=cs.agenda;a.done=turn;a.how=how||"fulfilled";cs.agendaHistory.push(a);cs.agenda=null;var next=null;
  /* M7: an old save may hold the completed want again in its queue — it is done, not next */
  if(cs.agendaQueue)cs.agendaQueue=cs.agendaQueue.filter(function(q){return String((q&&q.want)||"").trim().toLowerCase()!==String(a.want||"").trim().toLowerCase();});
  if(cs.agendaQueue&&cs.agendaQueue.length){next=cs.agendaQueue.shift();next.since=turn;next.lastBeat=(typeof clockNow==="function")?clockNow():0;cs.agenda=next;}
  return {done:a.want,promoted:next?next.want:null,early:false};
}
// The blueprint's seed rides the roster (game.js seed) and is adopted onto a sheet that has no want yet —
// called once per committed turn, idempotent. Returns how many were adopted.
function agendaAdoptSeeds(){
  var party=(typeof livingPartyCompanions==="function")?livingPartyCompanions():[],i,n=0;
  for(i=0;i<party.length;i++){var np=party[i],cs=np.charSheet;if(!cs||cs.agenda||(cs.agendaQueue&&cs.agendaQueue.length)||(cs.agendaHistory&&cs.agendaHistory.length))continue;
    if(np.agenda){agendaFile(cs,np.agenda,np.agendaKind,"blueprint",worldState.turn);delete np.agenda;delete np.agendaKind;n++;}}
  return n;
}
// The birth roll: at a defining moment, 1 in 4 (AGENDA_BIRTH_CHANCE) that ONE present companion — the moment's
// subject when they are a companion, else one at random — gains a new want born of it. One birth per moment.
function agendaBirthMaybe(kind,who,text){
  if(!worldState||worldState.agendaBirth)return null;
  var party=(typeof presentCompanions==="function")?presentCompanions():[],i,pick=null;if(!party.length)return null;
  for(i=0;i<party.length;i++)if(party[i].name===who){pick=party[i];break;}
  if(!pick)pick=party[Math.floor(_agendaRoll()*party.length)%party.length];
  if(_agendaRoll()>=((typeof AGENDA_BIRTH_CHANCE==="number")?AGENDA_BIRTH_CHANCE:0.25))return null;
  worldState.agendaBirth={name:pick.name,moment:String(text||kind).slice(0,200),kind:kind,turn:worldState.turn};return worldState.agendaBirth;
}
// The sheet's Wants section — readable only (no inputs by contract).
function agendaSheetHtml(cs){
  if(!cs||(!cs.agenda&&!(cs.agendaQueue&&cs.agendaQueue.length)&&!(cs.agendaHistory&&cs.agendaHistory.length)))return "";
  var h="<div class='cs-list'>",i;
  if(cs.agenda)h+="<div class='cs-list-row'><b>"+escHtml(cs.agenda.want)+"</b> <span style='color:var(--t2);font-size:11px;'>"+escHtml(cs.agenda.kind)+" · since t"+escHtml(String(cs.agenda.since))+"</span></div>";/* audit 2026-11-19, H8 */
  for(i=0;i<(cs.agendaQueue||[]).length;i++)h+="<div class='cs-list-row' style='opacity:.7;'>"+escHtml(cs.agendaQueue[i].want)+" <span style='color:var(--t2);font-size:11px;'>later · "+escHtml(cs.agendaQueue[i].kind)+"</span></div>";
  for(i=0;i<(cs.agendaHistory||[]).length;i++)h+="<div class='cs-list-row' style='color:var(--t2);text-decoration:line-through;'>"+escHtml(cs.agendaHistory[i].want)+" <span style='font-size:11px;text-decoration:none;'>t"+escHtml(String(cs.agendaHistory[i].done))+"</span></div>";
  return h+"</div>";
}
// #319 plot armor (owner ruling 2026-09-03: derived with override). The blueprint's per-NPC `armor`
// field, normalized: "none" strips derived armor; an act number grants it until that act opens;
// anything else (blank, "auto") leaves derivation to the skeleton (plotArmor, identity.js). Pure.
function seedArmor(n){var v=n&&n.armor;if(v==null)return undefined;v=String(v).trim().toLowerCase();if(v==="none"||v==="off"||v==="no")return "none";if(/^\d+$/.test(v)&&Number(v)>0)return Number(v);return undefined;}
// Where a local save is about to land (owner call 2026-09-03, the missing Iron Meridian save): the
// modal must say the FOLDER, not just the file. Browsers expose a picked folder's NAME only (never its
// path) and nothing at all about Downloads, so this is the most a page can truthfully say. Pure.
//   folderName  — the live campaign folder handle's name, or null
//   pendingName — a folder restored from IndexedDB but not yet re-permissioned this session, or null
//   hasPicker   — window.showDirectoryPicker exists (desktop Chromium); false on mobile/Firefox
// #336 (owner ruling 2026-09-04): the owner picks the CAMPAIGNS folder once; each campaign lives in its own
// slugged subfolder beneath it, derived from the campaign name at write time. This is the label every host
// shows ("Campaigns/The_Iron_Meridian__Gazz_Quickfuse_"); slugging matches ui-files' _slugFolderName.
function campaignFolderLabel(rootName,campName){
  if(!rootName)return "";
  return rootName+"/"+String(campName||"Campaign").replace(/[^a-zA-Z0-9_\-]/g,"_");
}
function saveDestination(folderName,pendingName,hasPicker,sub){
  sub=sub||"saves";
  if(folderName)return {kind:"folder",text:folderName+"/"+sub+"/"};
  if(pendingName)return {kind:"pending",text:pendingName+"/"+sub+"/ (reconnects on Save)"};
  return {kind:"downloads",text:"your browser's Downloads folder"+(hasPicker?" — File ▸ Set campaigns folder to keep saves with the campaign":"")};
}
// Side-panel quick action (owner call 2026-09-03): the phrase a click on a spell or ability drops
// into the input, or null when the thing is passive and there is nothing to DO. Spells → "Cast X.";
// active abilities → "Use X.". Passive = the bible says cost:"passive", or (GM-authored, uncanonized)
// the description calls itself passive / always on. Pure; both panels render through it.
/* #751 (owner 2026-11-14: "we need status for abilities \u2014 something that lets the user know that the 1/day ability has
   already been used"). An ability had no use record at all: the sheet stored {nm, ds} and nothing else, so neither the player
   nor the GM could tell a spent Draconic Breath from a fresh one (a racial SPELL has had sp.used since #110).
   ABILITY_RECHARGE is the ONE table: a row per recharge, matched in order against the ability's COST \u2014 the "(1/day)" its
   name carries (racialCapName) or, failing that, its capability-bible cost. `on` lists the events that bring a use back
   (long = a night's rest, short = a short rest, fight = a new fight opening); a row without `on` is never spent. A new
   recharge is a row. The use is stored on the ability as `used` (the turn it was spent), like a spell's. */
var ABILITY_RECHARGE=[
  {key:"passive",test:/^passive/i},
  {key:"open",test:/^pool|^at-will|\bslot\b|\bmana\b/i},
  {key:"day",test:/per-day|\/\s*day\b|long rest|each night/i,back:"at dawn",until:"until dawn",on:["long"]},
  {key:"rest",test:/per-rest|\/\s*rest\b/i,back:"after a rest",until:"until a rest",on:["long","short"]},
  {key:"fight",test:/\bcombat\b|\bfight\b/i,back:"in the next fight",until:"until the next fight",on:["long","short","fight"]},
  {key:"campaign",test:/campaign|irreversible/i,back:"",until:"",on:[]}
];
var ABILITY_RECHARGE_OPEN={key:"open"};
function abilityKey(nm){return String(nm||"").replace(/^\s*\[racial\]\s*/i,"").replace(/\s*\(.*\)/,"").toLowerCase().trim();}
function abilityCost(ab){var nm=abilityParts(ab).nm,m=nm.match(/\(([^)]*\d\s*\/\s*[a-z]+[^)]*)\)/i);if(m)return m[1];var e=(typeof capabilityLookup==="function")?capabilityLookup(nm):null;return (e&&e.cost)?String(e.cost):"";}
/* The row for an ability, ABILITY_RECHARGE_OPEN for a cost no row tracks (per-scene, once per round), null when nothing is
   known of its cost (a story ability with no bible entry) \u2014 an unknown ability shows no status at all. */
function abilityRecharge(ab){var cost=abilityCost(ab),i;if(!cost)return null;for(i=0;i<ABILITY_RECHARGE.length;i++)if(ABILITY_RECHARGE[i].test.test(cost))return ABILITY_RECHARGE[i];return ABILITY_RECHARGE_OPEN;}
/* Spent: a tracked ability whose use is on record. A once-per-fight use counts only while a fight is open (it is back the
   moment the fight is over; the record itself is cleared when the next one opens). */
function abilitySpent(ab){var r=abilityRecharge(ab);if(!r||!r.on||!ab||!ab.used)return false;if(r.key==="fight"&&!(typeof worldState!=="undefined"&&worldState&&worldState.combat))return false;return true;}
/* What the panel and the sheet say beside the name: Passive, Ready or Not Ready (the owner's words), with a tip that says
   when a spent one returns. null = say nothing. */
function abilityStatus(ab){var r=abilityRecharge(ab);if(!r)return null;if(r.key==="passive")return {key:"passive",label:"Passive",tip:"Always in effect"};
  if(abilitySpent(ab))return {key:"spent",label:"Not Ready",tip:r.back?"Used \u2014 ready again "+r.back:"Used \u2014 it does not come back"};
  return {key:"ready",label:"Ready",tip:r.on?(r.on.length?"Ready \u2014 once used, it returns "+r.back:"Ready \u2014 once used, it is gone for good"):"Ready"};}
function abilityFind(sheet,name){var l=(sheet&&sheet.abilities)||[],k=abilityKey(name),i;if(!k)return null;for(i=0;i<l.length;i++)if(l[i]&&abilityKey(abilityParts(l[i]).nm)===k)return l[i];return null;}
/* The ONE writer of a use. status: "unknown" (not on the sheet), "free" (never spent: passive, at-will, untracked),
   "already" (it was spent before this), "used" (spent now). */
function abilityMarkUsed(sheet,name,turn){var ab=abilityFind(sheet,name);if(!ab)return {status:"unknown"};var r=abilityRecharge(ab);if(!r||!r.on)return {status:"free",ab:ab};
  if(abilitySpent(ab))return {status:"already",ab:ab,row:r};ab.used=(typeof turn==="number")?turn:true;return {status:"used",ab:ab,row:r};}
/* The ONE restorer: every use the event brings back on one sheet; returns the names. */
function abilitiesRestore(sheet,event){var l=(sheet&&sheet.abilities)||[],out=[],i;for(i=0;i<l.length;i++){var ab=l[i];if(!ab||!ab.used)continue;var r=abilityRecharge(ab);if(r&&r.on&&r.on.indexOf(event)>=0){delete ab.used;out.push(abilityParts(ab).nm.replace(/^\s*\[racial\]\s*/i,""));}}return out;}
/* Party-wide, like every rest sweep: the hero's names bare, each living companion's suffixed "(Name)". */
function abilitiesRestoreParty(event){if(typeof worldState==="undefined"||!worldState||!worldState.character)return [];var out=abilitiesRestore(worldState.character,event),p=(typeof livingPartyCompanions==="function")?livingPartyCompanions():[],i,j;
  for(i=0;i<p.length;i++){var f=abilitiesRestore(p[i].charSheet,event);for(j=0;j<f.length;j++)out.push(f[j]+" ("+p[i].name+")");}return out;}
/* The ability a [CHECK:] is rolled FOR: the ONE tracked ability on the sheet whose whole name stands in the check's label
   ("Draconic Breath" in "Draconic Breath save"; "Rage" never in "Courage check"). Two that fit is none. */
function abilityNamedByCheck(sheet,label){var l=(sheet&&sheet.abilities)||[],hit=null,i;for(i=0;i<l.length;i++){var ab=l[i],r=ab&&abilityRecharge(ab);if(!r||!r.on)continue;var k=abilityKey(abilityParts(ab).nm);if(k&&nameContains(label,k)){if(hit)return null;hit=ab;}}return hit;}
/* What the GM is told of one ability in a name list: the name, and while it is spent that it cannot be used. */
function abilityPromptName(ab){var nm=String((ab&&ab.nm)||"");if(!abilitySpent(ab))return nm;var r=abilityRecharge(ab);return nm+" [EXPENDED \u2014 already used; CANNOT be used again"+(r.until?" "+r.until:"")+"]";}
function capabilityQuickText(nm,ds){
  nm=String(nm||"").trim();if(!nm)return null;
  var e=(typeof capabilityLookup==="function")?capabilityLookup(nm):null;
  if(e){if(/^passive/i.test(String(e.cost||"")))return null;return (e.kind==="spell"?"Cast ":"Use ")+nm+".";}
  if(/\b(passive|always[- ]on)\b/i.test(String(ds||"")))return null;
  return "Use "+nm+".";
}
// Render status line (owner call 2026-09-03): ALWAYS names the image model, in every seed case.
// One builder for doRender's three states; the elapsed ticker appends seconds to whatever it returns.
function renderStatusText(mdlCfg,sc,isMulti,usingI2I){
  var label=(mdlCfg&&mdlCfg.label)||"the image model",urls=(sc&&sc.urls)||[],om=(sc&&sc.omitted)||[];
  if(usingI2I)return (isMulti&&urls.length>1)?("Generating party scene on "+label+" ("+urls.length+" portraits seeded"+(om.length?" — "+om.join(", ")+" by description":"")+")…"):("Generating scene on "+label+" (player portrait seeded)…");
  if(sc&&sc.textOnly)return "Generating party scene on "+label+" (text-only — "+label+" takes no party portraits)…";/* #208 ② → #911: say why no portrait seeded, of THIS engine */
  return "Generating image on "+label+"…";
}
function resolveRenderModel(storedId){
  if(storedId){
    var i;for(i=0;i<RENDER_MODELS.length;i++){if(RENDER_MODELS[i].id===storedId)return storedId;}
    if(typeof console!=="undefined")console.warn("[render] stored model '"+storedId+"' is no longer offered — falling back to "+renderModel);
  }
  return renderModel;
}
var IMG_STYLE_SUFFIX="Dark fantasy concept art, painterly realism, cinematic composition, dramatic volumetric lighting, warm firelight and cool shadow contrast, rich atmospheric depth, high-end RPG key art, fantasy illustration, moody color grading, sharp focus, intricate craftsmanship, epic yet grounded realism, 8k detail.";
function withImgStyle(p){p=p||"";if(p.indexOf(IMG_STYLE_SUFFIX)>=0)return p;return p.replace(/\s+$/,"")+" "+IMG_STYLE_SUFFIX;}
// AUDIT_FABLE_07_16 #15③: THE initials derivation for every avatar/monogram — moved verbatim
// from ui-sheets.js so all surfaces (sheets, browsers, wizard review, companion slots) share
// one copy. The per-word `w[0]||""` guard matters: without it a double-space name renders the
// string "undefined" into the avatar (the former ui-browsers import-preview copy's bug).
function csInitials(name){return(name||"?").split(" ").map(function(w){return w[0]||"";}).join("").toUpperCase().slice(0,2)||"?";}
// #163b: fal.ai failures carry the REAL complaint in the response body ({detail:[{loc,msg}]}
// validation arrays, or a detail string) — the old bare "fal.ai HTTP 422" cost a live round
// trip to learn WHICH field failed (the bare loras[].path id). Pure string builder so it's
// engine-testable; the three fal fetch sites await res.text() and route through here.
// Clamped + whitespace-collapsed: this lands in one-line status displays, not logs.
// #381: the server's weekly image allowance refusal — {error:"render-allowance", used, cap, resetsAt, message}.
// Pure: null unless the body is that payload. The friendly text is the server's own message.
function falAllowanceInfo(status,bodyText){
  if(status!==429||!bodyText)return null;try{var j=JSON.parse(String(bodyText));if(j&&j.error==="render-allowance")return {used:j.used,cap:j.cap,resetsAt:j.resetsAt||null,message:String(j.message||"Your included images this week are used up.")};}catch(e){}return null;
}
// #381: before the call — the account readout already knows; a player at the cap is told without a round trip.
function renderAllowanceExhausted(){var a=(typeof serverAccount!=="undefined"&&serverAccount&&serverAccount.renders)||null;if(!a||a.exempt)return null;if(typeof falKey!=="undefined"&&falKey)return null;if(!(typeof falViaServer==="function"&&falViaServer()))return null;return a.remaining<=0?a:null;}
function falErrorMsg(status,bodyText){
  var al=falAllowanceInfo(status,bodyText);if(al)return al.message;/* #381: never "fal.ai HTTP 429" for a player who simply used their week */
  var msg="fal.ai HTTP "+status;
  if(bodyText){
    var d=String(bodyText);
    try{var j=JSON.parse(d);if(j&&j.detail!=null)d=typeof j.detail==="string"?j.detail:JSON.stringify(j.detail);}catch(e){}
    d=d.replace(/\s+/g," ").trim();
    if(d)msg+=" — "+(d.length>220?d.slice(0,220)+"…":d);
  }
  return msg;
}
// ── #161: "⟳ Update from library" — the identity-field pull ───────────────────
// THE whitelist of fields the library pull may touch, as a REGISTRY (an editor-era
// field lands as one entry). Everything else is deliberately excluded: the library
// copy is a SNAPSHOT (often at export-time level — Daeris can sit there at Lv3 while
// she is Lv9 in play), so progression and play-earned state (level/xp/stats/class/
// archetype/hp/gold/inventory/spells/abilities/skills/conditions/relationships/
// languages/coreMemories/voiceId) must never flow; and `name` is the identity KEY
// everywhere (library slug, worldState keys, relationship entities) — renames are
// #156 identity-layer territory, never a field copy.
// Skip rules (schema-age tolerance): a lib field that is undefined skips — an old
// export missing a field must never delete live data; an explicit "" applies (a
// deliberate editor clear); `skipEmpty` fields (portrait) also skip null/"" — a
// portrait-less library copy never strips a live portrait (removal belongs to the
// portrait modal); per-field `valid` gates schema-constrained values.
var LIB_UPDATE_FIELDS=[
  {k:"gender",label:"Gender",valid:function(v){return v==="M"||v==="F"||v==="NB";}},
  {k:"age",label:"Age"},
  {k:"appear",label:"Appearance"},
  {k:"mark",label:"Distinguishing mark"},
  {k:"backstory",label:"Backstory"},
  {k:"trait",label:"Trait"},
  {k:"flaw",label:"Flaw"},
  {k:"motivation",label:"Motivation"},
  {k:"deity",label:"Deity"},
  {k:"portrait",label:"Portrait",kind:"image",skipEmpty:true},
  {k:"portraitOffset",label:"Portrait framing",kind:"json"}
];
function _libFieldEq(kind,a,b){
  if(kind==="json")return JSON.stringify(a||null)===JSON.stringify(b||null);
  return (a==null?"":a)===(b==null?"":b);
}
// Pure: rows of {k,label,kind,from,to} for every whitelisted field the library copy
// would change. Empty array = the sheet already matches (callers surface that LOUDLY).
function libUpdateDiff(cur,lib){
  var out=[],i,f,lv;
  if(!cur||!lib)return out;
  for(i=0;i<LIB_UPDATE_FIELDS.length;i++){
    f=LIB_UPDATE_FIELDS[i];lv=lib[f.k];
    if(lv===undefined)continue;
    if(f.skipEmpty&&(lv===null||lv===""))continue;
    if(f.valid&&!f.valid(lv))continue;
    if(_libFieldEq(f.kind,cur[f.k],lv))continue;
    out.push({k:f.k,label:f.label,kind:f.kind||"text",from:cur[f.k],to:lv});
  }
  return out;
}
// Applies exactly what libUpdateDiff reports (recomputed here so a preview and its
// apply can never drift) and returns the applied rows. Object values land as fresh
// copies — the live sheet must never share a reference with the library object.
function libUpdateApply(cur,lib){
  /* #599 (b5), review (b) 7: the library copy is ADMITTED before any field lands — the version gate (a), the portrait gate, the
     clamp and the name heals on a detached copy; the fields come from the healed copy (a dropped portrait is null and skipEmpty
     keeps the live one; over-long prose arrives cut, never raw) */
  var _ad=sheetAdmit(lib,{door:"library update",mode:"cross",stage:"preview",rel:"@import:"+((lib&&lib.name)||"character"),portable:true});
  if(!_ad.ok)return [];
  /* only the fields the library copy CARRIED, read from the healed copy — the heals fill a missing field with a default, and a
     default is not a deliberate clear (#161: an old export missing a field never deletes live data) */
  var _src={},_k;for(_k in lib)if(Object.prototype.hasOwnProperty.call(lib,_k)&&lib[_k]!==undefined)_src[_k]=_ad.sheet[_k];
  var d=libUpdateDiff(cur,_src),i,row;
  for(i=0;i<d.length;i++){
    row=d[i];
    cur[row.k]=(row.kind==="json"&&row.to!=null)?JSON.parse(JSON.stringify(row.to)):row.to;
  }
  return d;
}
// B3 (v1.361): NPC death is FIRST-CLASS canon — worldState.npcs[].dead / memory.npcs[].dead =
// death turn (number), or true when the death predates the flag (legacy migration). Detection is
// deliberately conservative: word-boundary death words MINUS living idioms ("half-dead, bleeding
// out" is a LIVING NPC; "wants you dead" is a mood about someone else; "playing dead" is a ruse).
// "killed" alone is NOT a death word — "killed the mayor" describes a killer, not a corpse.
// The ONE detection — the [NPC:] handler, migration, and the summarize backstop all route here.
var NPC_DEAD_RE=/\b(dead|slain|deceased|perished)\b/i;
var NPC_DEAD_EXCLUDE_RE=/(?:half|near|nearly|almost|mostly)[- ]dead|left for dead|presumed dead|playing dead|feign|not dead|dead\s+(?:tired|drunk|set|serious|inside|calm|man|men)\b|wants?\s+\S+\s+dead|dead\s+to\s+/i;
var NPC_RESURRECT_RE=/\b(resurrect(?:ed|ion)?|raised from the dead|alive again|returned? to life|restored to life|back from the dead|revived)\b/i;
function npcDeadStatus(status){var s=String(status||"");if(!s)return false;if(NPC_RESURRECT_RE.test(s))return false;/* "raised from the dead" contains a death word — resurrection phrasing is never a death */if(NPC_DEAD_EXCLUDE_RE.test(s))return false;return NPC_DEAD_RE.test(s);}
// The flag is authoritative; the status fallback covers writes that bypass the stamp — chiefly a
// server blob written by an OLDER app version mid-session (cross-device skew), where a companion
// died with status-only. Same detection either way — never a second regex.
function npcIsDead(n){return !!(n&&(n.dead||npcDeadStatus(n.status)));}
// #156 Phase A: is this npc key a PROVISIONAL identity (the create-distinct collision outcome —
// a suspect write parked in "Name °tN" so it never fuses into the established record)? The
// record's .provisional stamp is the authority; the ° key pattern is the belt-and-braces
// fallback for a record the stamp got stripped from (e.g. a hand-edited save). Never a second
// detection elsewhere — the #128 scan, the merge alias-suppression, and the nudge all call this.
function npcIsProvisional(name){
  if(typeof memory!=="undefined"&&memory&&memory.npcs&&memory.npcs[name]&&memory.npcs[name].provisional)return true;
  return / °t\d+$/.test(String(name||""));
}
// #156 Phase A: canonicalize a route name's endpoint pair to ONE fixed order (the #153 class:
// "Varisia - North Road" carried two different roads because direction/endpoints lived only in
// prose; an endpoint-ORDERED name re-fragments the moment the party travels it backwards —
// Sol §7). Gated on route nouns so ordinary parentheticals are never rewritten; splits ONLY on
// en/em dash or a SPACED hyphen, so hyphenated names ("Xin-Shalast", "Half-Sunk") stay whole.
// Output always uses the en-dash form the NAMING clause teaches. Pure; callers are the
// [LOCATION:] and [PARTY_SPLIT:] write boundaries (tag_table.js).
var ROUTE_NOUN_RE=/\b(road|pass|trail|way|route|track|crossing|bridge|highway|causeway)\b/i;
function normalizeEndpointPair(name){
  var s=String(name==null?"":name);
  var m=s.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
  if(!m||!ROUTE_NOUN_RE.test(m[1]))return s;
  var inner=m[2],parts=inner.split(/\s*[–—]\s*/);
  if(parts.length!==2)parts=inner.split(/\s+-\s+/);
  if(parts.length!==2)return s;
  var a=parts[0].trim(),b=parts[1].trim();
  if(!a||!b)return s;
  var flip=a.toLowerCase()>b.toLowerCase();
  return m[1].trim()+" ("+(flip?b:a)+"–"+(flip?a:b)+")";
}
// AUDIT_FABLE_07_16 #6: THE party-companion scan — partyMember NPCs that carry a charSheet, in
// worldState.npcs order. includeDead=true skips the dead filter: a handful of call sites
// (restSpells, the [XP:] mirror, syncCharSheet, and the snapshot/consume passes) historically
// had NO dead check — each routes through includeDead=true with a marker comment, preserving
// today's behavior until the user rules on whether dead companions earn XP/rest/audit.
// B3: the dead filter reads the durable flag, not the status regex — a "half-dead, bleeding out"
// companion is ALIVE and no longer silently excluded.
// #137 stay-behind watcher — the PURE half (game.js commitGmTurn calls it on the raw response).
// Detects a party member narrated as staying behind / separating only when the name is the
// clause-local subject (or owns an explicit first-person commitment), plus named departures and
// a pronoun departure whose preceding clause names exactly one party member. Possessives,
// plans/commands, and "with us/the party" remain silent. KNOWN MISS, by design:
// separations narrated without any stay-verb (Morwen sealing the door from outside, t1457)
// are invisible here — that class belongs to buildPresenceAudit, the deterministic sibling.
// Returns the first matching name or null. Never fires when the response already carries a
// [PARTY_SPLIT:] (the caller checks — a tagged separation needs no nudge).
function _partyNameForms(name){var a=[String(name)],f=String(name).split(/\s+/)[0];if(f&&f!==name)a.push(f);return a;}
function _partyNameHits(text,partyNames){
  var out=[],seen=keyedDict(),i,j,m,forms,esc,re;
  for(i=0;i<partyNames.length;i++){
    forms=_partyNameForms(partyNames[i]);
    for(j=0;j<forms.length;j++){
      esc=forms[j].replace(/[.*+?^$\{\}()|[\]\\]/g,"\\$&");re=new RegExp("\\b"+esc+"\\b","gi");
      while((m=re.exec(text))){
        if(j>0&&seen[i+"|"+m.index])continue;
        seen[i+"|"+m.index]=1;out.push({name:partyNames[i],form:forms[j],at:m.index,end:m.index+m[0].length});
      }
    }
  }
  out.sort(function(a,b){return a.at-b.at;});return out;
}
function _partyClauseSeparation(clause,partyNames){
  if(/^\s*(?:["“”]\s*)?(?:if|unless|should|would|could)\b/i.test(clause))return null;
  var hits=_partyNameHits(clause,partyNames),i,j,h,tail,vm,gap,after,esc,attr,firstPerson,otherSubject;
  for(i=0;i<hits.length;i++){
    h=hits[i];
    if(/^['’]s\b/i.test(clause.slice(h.end)))continue;
    tail=clause.slice(h.end);
    vm=tail.match(/^([^.!?;]{0,45}?)(?:(?:stay(?:s|ing)|remain(?:s|ing)|wait(?:s|ing))[\s,]+(?:behind|here|there|put|at\b|outside|below|above|by\b)|hang(?:s|ing)?\s+back|keep(?:s|ing)?\s+watch|left\s+behind|isn['’]?t\s+coming|is\s+not\s+coming|not\s+coming\s+(?:along|down|inside)|leaves|left\b(?!-)(?!\s+(?:side|hand|her|his|their|a|an|my|your)\b)|(?:has|had)\s+left\b|depart(?:s|ed)|is\s+gone|(?:rides|rode)\s+ahead|heads\s+back|goes\s+ahead)/i);
    /* #481 B5 (audit 2026-09-29): a bare "left" is a SIDE, not a departure — "settles in along your left", "at your left",
       "the residue left along the plinth" were six of six field alarms. "left" counts only when nothing but an auxiliary
       or an adverb stands between the name and it (a noun before "left" is that noun's verb — "the mule left the yard").
       #521: the complement rule ("left the", "left for") lost the plainest shapes — "Daeris left.", "left without a word",
       "left at dawn"; "left" now counts unless it is a side ("left side", "left hand", "left-handed") or an object follows
       ("left her…", "left a coin", "left my cloak") — the gap guard below carries the six field lines. */
    if(vm&&/\bleft\b/i.test(vm[0].slice(vm[1].length))&&!/^\s*(?:(?:has|had|just|already|quietly|finally|then|now|silently|abruptly|simply|soon|,)\s*)*$/i.test(vm[1]))vm=null;
    if(vm){
      gap=vm[1];after=tail.slice(vm.index+vm[0].length);
      otherSubject=false;for(j=0;j<hits.length;j++){if(hits[j].at>h.at&&hits[j].at<h.end+gap.length){otherSubject=true;break;}}
      if(!otherSubject&&!/\b(?:to|may|might|will|would|could|should|if|unless|she|he|they)\b/i.test(gap)&&
         !/\bwith\s+(?:us|the\s+party)\b/i.test(vm[0]+after.slice(0,35)))return h.name;
    }
    esc=String(h.form||h.name).replace(/[.*+?^$\{\}()|[\]\\]/g,"\\$&");
    attr=new RegExp("(?:\\b"+esc+"\\b\\s+(?:says?|said|answers?|answered|murmurs?|murmured)|(?:says?|said|answers?|answered|murmurs?|murmured)\\s+\\b"+esc+"\\b)","i");
    firstPerson=/["“]\s*I(?:['’]ll|\s+will|\s+am\s+going\s+to)?\s+(?:stay|remain|wait)\b/i;
    if(attr.test(clause)&&firstPerson.test(clause))return h.name;
  }
  return null;
}
function detectStayBehind(text,partyNames){
  var t=String(text||"");if(!t||!partyNames||!partyNames.length)return null;
  var clauses=t.match(/[^.!?;\n]+[.!?;]*/g)||[],i,hit;
  for(i=0;i<clauses.length;i++){hit=_partyClauseSeparation(clauses[i],partyNames);if(hit)return hit;}
  for(i=1;i<clauses.length;i++){
    if(!/^\s*(?:then\s+)?(?:she|he|they)\s*(?:is|['’]s|are|['’]re)\s+gone\b/i.test(clauses[i]))continue;
    var ph=_partyNameHits(clauses[i-1],partyNames),uniq=keyedDict(),names=[],j;
    for(j=0;j<ph.length;j++){if(!uniq[ph[j].name]){uniq[ph[j].name]=1;names.push(ph[j].name);}}
    if(names.length===1)return names[0];
  }
  return null;
}
/* #189ⓐ (t1827: "You two get some sleep, Friz and I can deliver it"): the split machinery is
   edge-triggered by GM tags, so a re-departure declared in the PLAYER'S OWN INPUT had no engine
   path — the roster read everyone present and the GM later confabulated from it (Morwen's hand
   on a sword she doesn't carry). The player-input twin of detectStayBehind: narrow, rejection-
   first (the #158 precision discipline), name-or-subgroup anchored. Returns {names:[...]} —
   names may be EMPTY for a nameless subgroup directive ("you two"), the GM resolves who — or
   null. Quotes are NOT a rejection here: player input IS first-person intent, and dialogue
   aimed at companions is exactly the signal. */
function detectPlayerStayBehind(text,partyNames){
  var t=String(text||"");if(!t)return null;
  var clauses=t.match(/[^.!?;\n]+[.!?;]*/g)||[],i;
  var STAY=/\b(?:stay(?:s)?(?:\s+behind|\s+here|\s+put)?|wait(?:s)?(?:\s+here|\s+behind)?|remain(?:s)?|rest(?:s)?(?:\s+up)?|sleep(?:s)?|get\s+some\s+(?:sleep|rest)|hang\s+back|turn\s+in)\b/i;
  for(i=0;i<clauses.length;i++){
    var c=clauses[i];
    if(/\?\s*$/.test(c))continue;                                                        /* questions propose, not direct */
    if(/\b(?:don['’]?t|do\s+not|no\s+one|nobody|won['’]?t|can['’]?t|never)\b/i.test(c))continue;  /* negation */
    var sm=c.match(STAY);
    if(sm){
      var pre=c.slice(0,sm.index),post=c.slice(sm.index+sm[0].length,sm.index+sm[0].length+24);
      if(/^\s*(?:close|beside|with\s+(?:me|us))/i.test(post))continue;                   /* "stay close / with me" = accompany */
      if(/\b(?:I(?:['’]ll)?|we(?:['’]ll|['’]re)?(?:\s+all)?|let['’]s(?:\s+all)?|us)\s*$/i.test(pre))continue; /* player-self or whole-party rest — no split */
      if(/\b(?:you\s+two|you\s+both|you\s+three|the\s+rest\s+of\s+you|everyone\s+else)\b[^,]*$/i.test(pre))return {names:[]};
      if(partyNames&&partyNames.length&&typeof _partyNameHits==="function"){
        var hits=_partyNameHits(pre,partyNames),uniq=keyedDict(),names=[],j;
        for(j=0;j<hits.length;j++){if(!uniq[hits[j].name]){uniq[hits[j].name]=1;names.push(hits[j].name);}}
        if(names.length)return {names:names};
      }
      continue;
    }
    /* exclusive continuation: "<Name> and I can/will <motion>" — the complement stays, nameless
       from the engine's seat. Party >1 required (someone must exist to stay). */
    if(partyNames&&partyNames.length>1&&typeof _partyNameHits==="function"){
      var em=c.match(/\b(?:just\s+|only\s+)?(\S[^,]{0,30}?)\s+and\s+I\b\s*(?:can|will|['’]ll|shall|should|am\s+going\s+to|are\s+going\s+to)?\s*(?:go|head|take|deliver|bring|carry|walk|ride|run|slip|sneak|scout|visit|return|handle|make|set\s+out|do)\b/i);
      if(em&&_partyNameHits(em[1],partyNames).length===1)return {names:[]};
    }
  }
  return null;
}
/* #189ⓑ (t1833: "Morwen's hand rests near Cleaver's hilt out of old habit" — Cleaver lives ONLY
   on Ammut's sheet and Morwen carries no sword): prose item-owner binding had no guard anywhere.
   Narrow committed-prose scan: a DISTINCTIVE item (capitalized-as-stored base name owned by
   exactly ONE party sheet) attributed to a DIFFERENT party member, by direct genitive
   ("Morwen's Cleaver") or possession-by-handling ("Morwen's hand ... Cleaver"). Rejection-first:
   quoted sentences skip (characters may misspeak), a sentence that also names the true owner's
   genitive skips (attribution is present — a hand brushing Ammut's Cleaver is fine), lowercase
   gear and shared items never index. Case-SENSITIVE item match ("cleaver" the noun never fires).
   Returns {wrong, item, owner} or null. Never rewrites — the nudge is GM-decides. */
function detectItemMisattribution(text){
  var t=String(text||"");if(!t||typeof worldState==="undefined"||!worldState||!worldState.character)return null;
  var reEsc=function(s){return String(s).replace(/[.*+?^$\{\}()|[\]\\]/g,"\\$&");};
  var sheets=[{name:worldState.character.name||"",inv:worldState.character.inventory||[]}],i,j,k;
  var comps=(typeof partyCompanionsWithSheets==="function")?partyCompanionsWithSheets():[];
  for(i=0;i<comps.length;i++)sheets.push({name:comps[i].name,inv:(comps[i].charSheet&&comps[i].charSheet.inventory)||[]});
  if(sheets.length<2)return null;
  for(i=0;i<sheets.length;i++){var fn=String(sheets[i].name).split(/\s+/)[0];sheets[i].forms=fn&&fn!==sheets[i].name?[sheets[i].name,fn]:[sheets[i].name];}
  var owners=keyedDict();
  for(i=0;i<sheets.length;i++){var _me=invEntries(sheets[i].inv);/* #599 (b4) */for(j=0;j<_me.length;j++){
    var base=_me[j].name;
    if(!/^[A-Z]/.test(base))continue;
    if(!owners[base])owners[base]=[];
    if(owners[base].indexOf(sheets[i].name)<0)owners[base].push(sheets[i].name);
  }}
  var sents=t.match(/[^.!?\n]+[.!?]*/g)||[];
  for(i=0;i<sents.length;i++){
    var s=sents[i];
    if(/["“”]/.test(s))continue;
    for(var item in owners){
      if(owners[item].length!==1||s.indexOf(item)<0)continue;
      var owner=owners[item][0],ownerSheet=null;
      for(j=0;j<sheets.length;j++)if(sheets[j].name===owner)ownerSheet=sheets[j];
      var ownerNamed=false;
      for(k=0;k<ownerSheet.forms.length;k++)if(new RegExp("\\b"+reEsc(ownerSheet.forms[k])+"['’]s\\b").test(s)){ownerNamed=true;break;}
      if(ownerNamed)continue;
      var itemEsc=reEsc(item);
      for(j=0;j<sheets.length;j++){
        if(sheets[j].name===owner)continue;
        for(k=0;k<sheets[j].forms.length;k++){
          var wEsc=reEsc(sheets[j].forms[k]);
          if(new RegExp("\\b"+wEsc+"['’]s\\s+(?:\\w+\\s+){0,2}?"+itemEsc).test(s)||
             new RegExp("\\b"+wEsc+"['’]s\\s+(?:hands?|fingers?|grip|palm|fist)\\b[^.!?]{0,40}?"+itemEsc).test(s))
            return {wrong:sheets[j].name,item:item,owner:owner};
        }
      }
    }
  }
  return null;
}
// #368: a story-box action that opens GM:/OOC: is an out-of-character ask — answered in the fiction, never charged on the clock.
function oocActionPrefix(t){return /^\s*(?:GM|OOC)\s*:/i.test(String(t||""));}
function detectPartyAbsenceCorrection(text,partyNames){
  var t=String(text||"");if(!/^\s*(?:GM|OOC)\s*:/i.test(t)||!partyNames||!partyNames.length)return null;
  var hits=_partyNameHits(t,partyNames),i,h,tail;
  for(i=0;i<hits.length;i++){
    h=hits[i];if(/^['’]s\b/i.test(t.slice(h.end)))continue;tail=t.slice(h.end,h.end+80);
    if(/^\s+(?:(?:(?:is|was)\s+(?:(?:currently\s+)?not|not\s+currently|no\s+longer)|isn['’]?t|wasn['’]?t)\s+(?:with\s+(?:us|the\s+party)|here\b|present\b|in\s+this\s+scene\b)|(?:is|was)\s+absent\b)/i.test(tail))return h.name;
  }
  return null;
}
// #231 (the arc wall): the two pure predicates the wall rests on. A quest is EMERGENT when its
// title matches no arc in the skeleton — any act, any status: a spine-titled quest belongs to the
// authored story and must never be swept by its own arc completing. skeletonArcTitles() is the
// single source both the stamp and the sweep read, so they can never disagree about what "spine"
// means (the two-surfaces-drift class).
function skeletonArcTitles(){
  var out=keyedDict(),sk=(typeof worldState!=="undefined"&&worldState&&worldState.skeleton)||null,i,j;
  if(!sk||!sk.acts)return out;
  for(i=0;i<sk.acts.length;i++){var arcs=sk.acts[i].arcs||[];for(j=0;j<arcs.length;j++){if(arcs[j].title)out[String(arcs[j].title).toLowerCase()]=1;}}
  return out;
}
function questIsEmergent(title){
  if(!title)return false;
  return !skeletonArcTitles()[String(title).toLowerCase()];
}
// The arc a quest born RIGHT NOW belongs to: the single active arc of the single active act.
// Returns null under ambiguity (no skeleton, no active act, or a PARALLEL act with several arcs
// live) — an unstamped quest is immune to the wall, and guessing a parent would sweep innocents.
function currentArcTitle(){
  var sk=(typeof worldState!=="undefined"&&worldState&&worldState.skeleton)||null,i,j;
  if(!sk||!sk.acts)return null;
  var act=null;
  for(i=0;i<sk.acts.length;i++){if(sk.acts[i].status==="active"){act=sk.acts[i];break;}}
  if(!act||!act.arcs)return null;
  var live=[];
  for(j=0;j<act.arcs.length;j++){if(act.arcs[j].status==="active")live.push(act.arcs[j]);}
  return live.length===1?live[0].title:null;
}
// #235 (JP0-3 part A; Fable f3 + f12; owner rulings 2026-08-28) — WHO abandoned it.
// "abandoned" has three authors and one status: the player's own Abandon button (#229 →
// abandonQuestState stamps by:"player"), the #231 arc wall closing a live thread with its parent
// arc (by:"wall"), and that same sweep archiving an OFFERED hook the player never accepted
// (by:"wall" + wasOffered:true — a third semantic that used to hide under the same label).
// This is THE renderer for every reader: the reopen guard's warn + muts line (which is what the
// #229 decisions modal shows), and the Quest Journal's History line. A record with NO `by` is
// LEGACY — pre-#235 saves cannot know their own author, so they render neutrally and must never
// be read as a player drop. Pure: no state, no DOM.
function questArchiveWording(rec){
  var by=(rec&&rec.by)||"";
  if(by==="wall"){
    return (rec&&rec.wasOffered)
      ? {origin:"lapsed",label:"opportunity lapsed",phrase:"lapsed with the arc that raised it"}
      : {origin:"wall",label:"closed with the arc",phrase:"closed with the arc that began it"};
  }
  if(by==="player")return {origin:"player",label:"abandoned by you",phrase:"was abandoned by you"};
  return {origin:"unknown",label:"abandoned",phrase:"was abandoned"};
}
function partyCompanionsWithSheets(includeDead){
  var out=[],ns=(typeof worldState!=="undefined"&&worldState&&worldState.npcs)||[],i;
  for(i=0;i<ns.length;i++){var n=ns[i];if(n&&n.partyMember&&n.charSheet&&(includeDead||!npcIsDead(n)))out.push(n);}
  return out;
}
// Living party companions — partyMember NPCs that carry a charSheet and are not dead. The party-aware
// scene render iterates this to describe (all models) and seed portraits (Nano Banana 2 only). Returns
// the worldState.npcs entries; charSheet holds the v10 sheet, npcPortrait() the image.
function livingPartyCompanions(){return partyCompanionsWithSheets(false);}
/* #470 (owner 2026-09-27): ONE click uploads the whole party to the character library. The plan is pure — the hero
   first, then every living companion with a sheet, each marked with the library entry it would overwrite (matched by
   the same slug the single-character export uses) — and the run is a callback chain over an injected save function
   so the engine can test it with a mock adapter. Every row goes through portableSheet (the #81b item canon travels);
   a failure is recorded and the chain continues — the report lists saved, updated and failed by name. */
function partyUploadSlug(name){return LibrarySlug.library(name);}/* #481 F5: the ONE slug the server vendors (library-slug.js) */
/* #481 F7 (audit 2026-09-29): the plan also says which library copies are AHEAD of the live sheet (partyUploadAhead — the #427
   hazard: the confirm listed names only), and REFUSES party members whose names map to one library slot (they used to
   overwrite each other). heroAt = worldState.heroLibraryAt; a companion's stamp is its libraryAt. */
function partyUploadPlan(hero,companions,libraryList,heroAt){
  var rows=[],overwrites=[],ahead=[],refused=[],bySlug=keyedDict(),cand=[],group=keyedDict(),i;
  for(i=0;i<(libraryList||[]).length;i++){var e=libraryList[i];if(e&&e.slug)bySlug[e.slug]=e;}
  if(hero&&hero.name)cand.push({name:hero.name,sheet:hero,at:heroAt});
  for(i=0;i<(companions||[]).length;i++){var c=companions[i];if(c&&c.name&&c.charSheet)cand.push({name:c.name,sheet:c.charSheet,at:c.libraryAt});}
  for(i=0;i<cand.length;i++){var s=partyUploadSlug(cand[i].name);(group[s]=group[s]||[]).push(cand[i]);}
  for(i=0;i<cand.length;i++){
    var x=cand[i],slug=partyUploadSlug(x.name),grp=group[slug];
    if(grp.length>1){if(grp[0]===x)refused.push({slug:slug,names:grp.map(function(g){return g.name;})});continue;}
    var ex=bySlug[slug]||null,row={name:x.name,sheet:x.sheet,existing:ex,ahead:partyUploadAhead(ex,x.sheet,x.at)};
    rows.push(row);if(ex)overwrites.push(x.name);if(row.ahead)ahead.push(x.name);
  }
  return {rows:rows,overwrites:overwrites,ahead:ahead,refused:refused};
}
/* #481 F7: is the library copy ahead of the live sheet — a higher level, or saved after the copy this sheet came from (its
   library stamp)? No stamp means the date cannot say, so only the level does. Null when not ahead. Pure. */
function partyUploadAhead(ex,sheet,at){
  if(!ex)return null;var higher=(ex.level|0)>((sheet&&sheet.level)|0),newer=typeof ex.updatedAt==="number"&&typeof at==="number"&&ex.updatedAt>at;
  return higher||newer?{higher:higher,newer:newer}:null;
}
var PARTY_UPLOAD_MONTHS=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
/* #481 F7: the confirm's line for an ahead row — "Ammut: library Lv18, saved Sep 27 → live Lv17". Pure. */
function partyUploadAheadText(row){
  var ex=(row&&row.existing)||{},d=typeof ex.updatedAt==="number"?new Date(ex.updatedAt):null;
  return row.name+": library Lv"+(ex.level|0)+(d?", saved "+PARTY_UPLOAD_MONTHS[d.getMonth()]+" "+d.getDate():"")+" → live Lv"+((row.sheet&&row.sheet.level)|0);
}
function partyUploadRun(plan,saveFn,done){
  var rows=(plan&&plan.rows)||[],report={saved:[],updated:[],failed:[]},i=0;
  function next(){
    if(i>=rows.length){done(report);return;}
    var row=rows[i++];
    saveFn(portableSheet(row.sheet),function(err){
      if(err)report.failed.push({name:row.name,err:String(err)});else if(row.existing)report.updated.push(row.name);else report.saved.push(row.name);
      next();
    });
  }
  next();
}
/* #469 (owner 2026-09-26, the Village lien line): a resident retold a party member's defining moment in the record's own
   words — 21 of 135 GM turns carried "Daeris is free of her lien". buildCoreMemoryBlock serves the record verbatim for the
   party's OWN recall; this scan catches an OUTSIDER voicing it and arms buildMotifNudge (api.js), the do-not-repeat channel
   (the standing lesson: an instruction that loses to the GM's own recent output needs a NEW channel). Pure: (raw reply, the
   served moments, the exempt names = hero + living party) → {speaker,who,gist,words} or null. Only an ATTRIBUTED line
   counts — a [SAY:Name] segment; a SAY-less segment is the narrator's own voice, not a bystander. Names never count as
   content (the exempt list, the speaker and the moment's owner are stripped); a word must be MOTIF_WORD_MIN letters and
   off the stoplist; MOTIF_MIN_WORDS distinct shared words is the bar — the owner's flagged Silas line shares exactly three
   (necrotic, tether, engines), a fresh remark about mint shares none. */
var MOTIF_MIN_WORDS=3,MOTIF_WORD_MIN=4,MOTIF_STRONG_MIN=8,MOTIF_GIST_CHARS=60;/* #469 ⑤: the field retellings kept the SHORT distinctive words (soul, lien, tomb) — a four-letter floor, and at least one shared word of MOTIF_STRONG_MIN letters so everyday domestic words (home, cottage, waiting) never add up to a retelling */
var MOTIF_STOP={before:1,after:1,around:1,through:1,toward:1,towards:1,without:1,between:1,against:1,little:1,people:1,things:1,something:1,morning:1,evening:1,together:1,another:1,because:1,should:1,really:1,always:1,though:1,across:1,beside:1,inside:1,behind:1,having:1,himself:1,herself:1,themselves:1,nothing:1,anything:1,everything:1,someone:1,anyone:1,everyone:1,already:1,almost:1,enough:1,rather:1,whether:1,during:1,within:1,beyond:1,family:1,moment:1,turned:1,looked:1,seemed:1,called:1,wanted:1,needed:1,thought:1,became:1,finally:1,better:1,longer:1,others:1,itself:1,either:1,neither:1,indeed:1,simply:1,quietly:1,gently:1,slowly:1,softly:1,nearly:1,mostly:1,waiting:1,coming:1,making:1,taking:1,giving:1,saying:1,telling:1,asking:1,knowing:1,seeing:1,walking:1,sitting:1,standing:1,holding:1,looking:1,feeling:1,thinking:1,talking:1,leaving:1,with:1,that:1,this:1,from:1,have:1,been:1,were:1,they:1,them:1,than:1,then:1,when:1,what:1,your:1,into:1,over:1,just:1,like:1,some:1,more:1,most:1,very:1,also:1,only:1,even:1,back:1,well:1,good:1,fine:1,know:1,come:1,came:1,take:1,took:1,make:1,made:1,said:1,says:1,went:1,gone:1,here:1,there:1,where:1,which:1,while:1,still:1,about:1,again:1,along:1,away:1,down:1,upon:1,each:1,much:1,many:1,such:1,same:1,both:1,last:1,next:1,first:1,never:1,ever:1,once:1,under:1,until:1,those:1,these:1,their:1,ours:1,yours:1,mine:1,onto:1,near:1,left:1,right:1,kept:1,keep:1,gave:1,give:1,held:1,hold:1,sure:1,true:1,real:1,long:1,high:1,open:1,full:1,half:1,hard:1,soft:1,late:1,early:1,later:1,tonight:1,today:1,yesterday:1,tomorrow:1,night:1,dawn:1,dusk:1,noon:1,hour:1,hours:1,week:1,month:1,year:1,years:1,time:1,times:1,home:1,house:1,door:1,room:1,fire:1,bed:1,table:1,water:1,bread:1,food:1,drink:1,cup:1,hand:1,hands:1,head:1,eyes:1,face:1,voice:1,word:1,words:1,thing:1,life:1,lives:1,world:1,place:1,road:1,lane:1,path:1,way:1,ways:1,glad:1,happy:1,peace:1,rest:1,resting:1,easy:1,light:1,warm:1,cold:1,clear:1,quiet:1,free:1,safe:1,done:1,past:1,old:1,new:1,own:1};
function motifWords(text,exempt){
  var out=keyedDict(),ex=keyedDict(),i;for(i=0;i<(exempt||[]).length;i++){String(exempt[i]||"").toLowerCase().split(/[^a-z]+/).forEach(function(p){if(p)ex[p]=1;});}
  String(text||"").toLowerCase().replace(/[\u2019']s\b/g,"").split(/[^a-z]+/).forEach(function(w){if(w.length>=MOTIF_WORD_MIN&&!ownValue(MOTIF_STOP,w)&&!ex[w])out[w]=1;});
  return out;
}
/* #469 ④ (owner 2026-09-27, the neighbourly chat still circled the same past): in a small-talk kind the earlier-adventure
   moments are HELD BACK from the moments block — the street talks small (#6 D5), the past belongs to the Hall and to the
   hero's asking — and this is the asking. Pure: (the action, the last PAST_RAISED_TURNS user turns, the party's names, the
   held moments) → true when the hero raises the past: a member's name beside a past cue or beside a word from their record
   ("Ask Daeris about the Reach"), two record words with no name ("what did the tether do to the engines?"), or the hero's
   own past by cue ("my old days"). Her name alone ("Ask Daeris about the weather") raises nothing. The raise carries
   across the window so a conversation about the past keeps its record mid-story. Names never count as record words. */
var PAST_RAISED_TURNS=2,PAST_WORD_MIN=5;
var PAST_CUE_RE=/\b(remember|recall|back then|back when|before (we|you|this|all this)|(your|her|his|their|my|our) (past|old life|old days|story|tale|earlier|last) ?(adventure|life|days|campaign)?|the old days|what happened (to|with|back|before|in)|tell (me|us) (about|of)|how did you|when you were|used to|earlier adventure|first met|how (did |do )?(you|they|he|she|we)( two| both| all)? (first )?(meet|met))\b/i;/* #481 C6: how people met is the past (t92) */
function pastWords(text,ex){var out=keyedDict();String(text||"").toLowerCase().replace(/[\u2019']s\b/g,"").split(/[^a-z]+/).forEach(function(w){if(w.length>=PAST_WORD_MIN&&!ownValue(MOTIF_STOP,w)&&!ex[w])out[w]=1;});return out;}
// Full names always identify their owner; an article or title alone never does. The readers retain their own short-name floor.
function momentNameForms(name,minFirst){
  var full=String(name||"").trim().toLowerCase().replace(/\s+/g," "),first=full.split(" ")[0],forms=[];
  if(!full||!npcCoreTokens(full).length)return forms;
  if(full!==first||full.length>=(minFirst||1))forms.push(full);
  if(first&&first!==full&&first.length>=(minFirst||1)&&npcCoreTokens(first).length)forms.push(first);
  return forms;
}
function pastRaisedByHero(action,userTurns,memberNames,priorMoments){
  var texts=[String(action||"")].concat((PAST_RAISED_TURNS>0?(userTurns||[]).slice(-PAST_RAISED_TURNS):[]).map(function(t){return String(t||"");})),i,j,k;/* slice(-0) is slice(0): a zero window must mean none */
  var ex=keyedDict(),nameForms=[];(memberNames||[]).forEach(function(n){Array.prototype.push.apply(nameForms,momentNameForms(n,3));String(n||"").toLowerCase().split(/[^a-z]+/).forEach(function(p){if(p)ex[p]=1;});});
  var recordWords=keyedDict();
  for(i=0;i<(priorMoments||[]).length;i++){var mo=priorMoments[i];if(!mo||!mo.text)continue;var ex2=keyedDict(),w2;for(w2 in ex)ex2[w2]=1;String(mo.who||"").toLowerCase().split(/[^a-z]+/).forEach(function(p){if(p)ex2[p]=1;});var mw=pastWords(endingMomentBody(mo),ex2);for(k in mw)recordWords[k]=1;}
  for(i=0;i<texts.length;i++){
    var t=texts[i];if(!t)continue;var low=t.toLowerCase(),lw=low.replace(/[\u2019']s\b/g,"").split(/[^a-z]+/);
    var named=false;for(j=0;j<nameForms.length&&!named;j++)if(new RegExp("(^|[^a-z0-9])"+nameForms[j].replace(/[.*+?^{}$()|[\]\\]/g,"\\$&")+"([^a-z0-9]|$)","i").test(low))named=true;
    var cued=PAST_CUE_RE.test(low),hits=0,seenW=keyedDict();
    for(j=0;j<lw.length;j++)if(lw[j].length>=PAST_WORD_MIN&&recordWords[lw[j]]&&!seenW[lw[j]]){seenW[lw[j]]=1;hits++;}
    if((named&&(cued||hits>=1))||hits>=2||(cued&&/\b(my|our)\b/.test(low)))return true;
  }
  return false;
}
function detectMomentRetelling(raw,moments,exempt){
  raw=String(raw||"");if(!raw||!moments||!moments.length)return null;
  var ex=(exempt||[]).map(function(n){return String(n||"");}),exl=ex.map(function(n){return momentNameForms(n);}),i,j,best=null;
  var re=/\[SAY:([^\]|]+)(?:\|[^\]]*)?\]([^\[]*)/g,m,segs=[];
  while((m=re.exec(raw))){var sp=m[1].trim();if(sp)segs.push({speaker:sp,text:m[2]});}
  if(!segs.length)return null;
  for(i=0;i<segs.length;i++){
    var s=segs[i],spl=momentNameForms(s.speaker),own=false;
    for(j=0;j<exl.length&&!own;j++)for(var ni=0;ni<exl[j].length&&!own;ni++)if(spl.indexOf(exl[j][ni])>=0)own=true;
    if(own)continue;/* the party's own telling is theirs to give */
    var hit=momentEchoWords(s.text,moments,ex.concat([s.speaker]));
    if(hit&&(!best||hit.words>best.words))best={speaker:s.speaker,who:hit.who,gist:hit.gist,words:hit.words,camp:hit.camp||null};
  }
  return best;
}
/* #469 ⑥: the detector's core over PLAIN text — a transcript excerpt carries no SAY tags. (text, moments, exempt names) →
   the best echoed moment {who,gist,words} or null; the same bar as the detector (MOTIF_MIN_WORDS shared, one strong). */
function momentEchoWords(text,moments,exempt){
  var ex=(exempt||[]).map(function(n){return String(n||"");}),best=null,j,k;
  var lineWords=motifWords(text,ex);
  for(j=0;j<(moments||[]).length;j++){
    var mo=moments[j];if(!mo||!mo.text)continue;
    var mw=motifWords(endingMomentBody(mo),ex.concat([mo.who||""])),shared=0;
      var strong=false;for(k in mw)if(lineWords[k]){shared++;if(k.length>=MOTIF_STRONG_MIN)strong=true;}
      if(shared>=MOTIF_MIN_WORDS&&strong&&(!best||shared>best.words))best={who:mo.who||"",gist:String(mo.text).slice(0,MOTIF_GIST_CHARS),words:shared,camp:mo.camp||null};/* #481 C9: the note names the campaign */
  }
  return best;
}
/* #469 ④/⑥ (owner 2026-09-29, Village t212: the lien line came back through the scene-excerpt retriever after every other
   channel was closed): ONE gate says whether the earlier adventures are HELD right now — a small-talk kind, not standing in
   the Hall, and the hero has not raised the past (pastRaisedByHero over the action and the last user turns). The moments
   block and the excerpt retriever both ask it, so the two can never disagree. heldPastParty gathers what it needs. */
function heldPastParty(){
  if(typeof worldState==="undefined"||!worldState||!worldState.character)return null;
  var camp=worldState.campName||"",names=[worldState.character.name],prior=[],seen=keyedDict();
  function take(list){var i;for(i=0;i<(list||[]).length;i++){var m=list[i];if(!m||!m.text||campIsCurrent(m))continue;/* #481 C8: by id, not display name */var k=m.camp+"|"+m.turn+"|"+m.text;if(seen[k])continue;seen[k]=1;prior.push(m);}}
  take(worldState.character.coreMemories);
  var party=(typeof livingPartyCompanions==="function")?livingPartyCompanions():[],i;
  for(i=0;i<party.length;i++){names.push(party[i].name);take(party[i].charSheet&&party[i].charSheet.coreMemories);}
  return prior.length?{names:names,prior:prior}:null;
}
function _standingInHall(){
  var w=(typeof worldState!=="undefined"&&worldState&&worldState.world)||{},res=(typeof locResolve==="function")?locResolve:function(x){return x;};
  var hk=(typeof kindDef==="function"&&kindDef().hall&&typeof villageHallKey==="function")?res(villageHallKey()):null;
  var ak=w.sublocation?res(w.location+"|"+w.sublocation):res(w.location||"");
  return !!(hk&&ak===hk);
}
function _heroUserTurns(){var ut=[],i,sl=(typeof sessionLog!=="undefined"&&sessionLog)||[];for(i=0;i<sl.length;i++){var m=sl[i];if(m&&m.role==="user"&&!m.bk)ut.push(typeof stripEngineNotes==="function"?stripEngineNotes(m.content):m.content);}return ut;}
function pastHeldNow(names,prior){
  if(!prior||!prior.length||typeof kindDef!=="function"||!kindDef().smallTalk)return false;
  if(_standingInHall())return false;/* the Hall serves everything */
  return !pastRaisedByHero(typeof lastAction==="string"?lastAction:"",_heroUserTurns(),names,prior);
}
/* #481 C6 (audit 2026-09-29, Fable-approved): the ONE gate for the CARRIED record — the CARRIED HISTORY splice and the
   CARRIED RECORD note both ask it, outside the memoized retriever, so they can never disagree (the #479 lesson). HELD (true)
   in a small-talk kind, outside the Hall, unless the hero raises the past: pastRaisedByHero over the action and the recent
   user turns, with the party's names AND the residents the action names, and the party's prior moments AND those
   residents' carried records. Buying cakes from Nyla holds her record; "How did you and Silas meet?" serves it. An
   adventure kind is never held (byte-identical). */
function carriedHeldNow(action){
  if(typeof kindDef!=="function"||!kindDef().smallTalk||typeof worldState==="undefined"||!worldState||!worldState.character)return false;
  if(_standingInHall())return false;
  var act=String(action==null?"":action),q=(typeof ragQueryEntities==="function")?ragQueryEntities(act):{input:{}},named=[],k,i;
  for(k in q.input){var n=(typeof wsNpcByName==="function")?wsNpcByName(k):null;if(n&&!n.partyMember&&n.charSheet&&named.indexOf(n.name)<0)named.push(n.name);}
  if(!named.length)return false;/* nobody carried is named — the retriever serves nothing anyway */
  var hp=heldPastParty(),names=hp?hp.names.slice():[worldState.character.name],prior=hp?hp.prior.slice():[];
  if(!hp){var pc=(typeof livingPartyCompanions==="function")?livingPartyCompanions():[];for(i=0;i<pc.length;i++)names.push(pc[i].name);}
  names=names.concat(named);
  var pool=(typeof _ragCarriedPool==="function")?_ragCarriedPool():[];for(i=0;i<pool.length;i++)if(named.indexOf(pool[i].who)>=0)prior.push({who:pool[i].who,text:pool[i].text});
  return !pastRaisedByHero(act,_heroUserTurns(),names,prior);
}
function ragEchoGate(){var p=heldPastParty();return (p&&pastHeldNow(p.names,p.prior))?p:null;}
function droll(s){return Math.floor(Math.random()*s)+1;}
/* #354 (v1.837): opening-hour helpers. The clock's zero is DAWN (#89: clock%1440==0 ≡ ~6am), so a
   preset's clock hour becomes minutes-since-dawn. clockHourLabel is the one phase vocabulary for a
   fresh campaign's world.time (the GM's [TIME:] tag takes over from turn one). */
var DAWN_HOUR=6;
function startClockMin(hour){if(typeof hour!=="number"||!isFinite(hour))return 0;var h=((Math.floor(hour)%24)+24)%24;return ((h-DAWN_HOUR+24)%24)*MIN_PER_HOUR;}
function clockHourLabel(hour){var h=((Math.floor(hour)%24)+24)%24;
  return h<4?"midnight":h<6?"before dawn":h<8?"dawn":h<12?"morning":h<14?"midday":h<17?"afternoon":h<19?"dusk":h<21?"evening":"night";}
function startTimeToHour(hhmm){var m=/^\s*(\d{1,2})(?::(\d{2}))?\s*$/.exec(String(hhmm||""));if(!m)return null;var h=parseInt(m[1],10);return (h>=0&&h<24)?h:null;}
function startLocationEntry(loc){var i;for(i=0;i<START_LOCATIONS.length;i++){if(START_LOCATIONS[i].loc===loc)return START_LOCATIONS[i];}return null;}
/* #354: THE random hero — one pure roll of everything the wizard's first four steps decide (ancestry →
   subrace → lineage, class from the available roster, 4d6-drop-lowest stats laid onto the class's
   statPriority, floating ancestry points onto the class's top stats, gender, age, alignment). The wizard
   paints the result into cs and jumps to Review; the AI text helper fills the words afterwards. `rand`
   is injectable so the roll is testable; defaults to Math.random. */
function rollRandomHero(rand){
  rand=(typeof rand==="function")?rand:Math.random;
  function pick(arr){return arr[Math.floor(rand()*arr.length)];}
  function d6(){return Math.floor(rand()*6)+1;}
  var anc=pick(ANCS),sub=null,lin=null;
  if(anc.subraces&&anc.subraces.length){var sr=pick(anc.subraces);sub=sr.id;if(sr.lineages&&sr.lineages.length)lin=pick(sr.lineages).id;}
  var defs=classDefs().filter(function(d){return typeof classAvailable!=="function"||classAvailable(d.id);});
  var cls=pick(defs.length?defs:classDefs());
  var rolls=[],i;for(i=0;i<6;i++){var d=[d6(),d6(),d6(),d6()].sort(function(a,b){return a-b;});rolls.push(d[1]+d[2]+d[3]);}
  rolls.sort(function(a,b){return b-a;});
  var prio=cls.statPriority||STATS,bs={};for(i=0;i<prio.length;i++)bs[prio[i]]=rolls[i];
  var fp=[];if(anc.fc>0){for(i=0;i<anc.fc&&i<prio.length;i++)fp.push(prio[i]);}
  return {ancestry:anc.id,subrace:sub,heritageVariant:lin,cls:cls.id,bs:bs,fp:fp,gender:pick(["M","F","NB"]),age:pick(WIZARD_AGES),alignment:pick(WIZARD_ALIGNMENTS)};
}
function r4d6(){var d=[droll(6),droll(6),droll(6),droll(6)];d.sort(function(a,b){return a-b;});return d[1]+d[2]+d[3];}
function getFin(){
  var b={STR:cs.bs.STR,DEX:cs.bs.DEX,CON:cs.bs.CON,INT:cs.bs.INT,WIS:cs.bs.WIS,CHA:cs.bs.CHA};
  var i,a=null;for(i=0;i<ANCS.length;i++){if(ANCS[i].id===cs.ancestry){a=ANCS[i];break;}}
  if(!a)return b;
  if(a.fc>0){for(i=0;i<cs.fp.length;i++){b[cs.fp[i]]=(b[cs.fp[i]]||8)+1;}}
  else{var keys=Object.keys(a.stats);for(i=0;i<keys.length;i++){b[keys[i]]=(b[keys[i]]||8)+a.stats[keys[i]];}}
  return b;
}
// ── classDef (#72 C6 ①→②, v1.472/v1.533): THE class lookup ───────────────────
// C6 ② LANDED (2026-08-03): the backing store is now CLASS_BIBLE — the ① refactor
// made every former hand-rolled `for(i…) if(CLSS[i].id===…)` loop route through
// these two functions, so the swap happened HERE and nowhere else, exactly as the
// DOC_class_bible landing sequence ruled 2026-07-18. classDefs() serves a memoized
// ARRAY view (insertion order = the creation grid order — byte-identical to the
// old CLSS ordering, invariant-tested), each element the live CLASS_BIBLE entry
// object. classDef matches the canonical id exactly first, then falls back to a
// trimmed case-insensitive scan (normalizeCompanionSheet feeds it raw model
// output). Returns null when nothing matches — callers keep their own fallbacks
// (getMHP's 8, companionBaselineHp's hd 10).
// C6 INVARIANT (the spec's): an existing character's derived values must not move
// — hd/prime/castStat/statPriority and XP 1-10 are pinned to the legacy values as
// FROZEN LITERALS in the invariant test; new content applies only at the NEXT
// level-up (Ammut at L10 sees the new world at L11 — no retroactive grants).
var _classDefsArr=null,_classDefsCustomSrc=null;
/* #192: adapt a blueprint custom class (designer-validated shape) into the BIBLE class shape,
   so every downstream reader — wizard grid, confirmChar chassis, checkLevelUp rows — consumes it
   through the same accessors with zero per-shape branching. Ability-chassis only by design:
   no archetypes, no spellTiers (the spell machinery's absence paths already handle non-casters). */
function _customClassToDef(cc){
  var levels={},i,f;
  for(i=0;i<(cc.features||[]).length;i++){f=cc.features[i];
    if(!levels[f.lvl])levels[f.lvl]={features:[]};
    levels[f.lvl].features.push({nm:f.nm,ds:f.ds});}
  return {id:cc.name,nm:cc.name,desc:cc.desc||"",hd:cc.hd,prime:cc.prime,
    statPriority:(cc.statPriority||[]).slice(),gear:cc.gear||"",
    abilities:(cc.abilities||[]).slice(),skillSeeds:(cc.skillSeeds||[]).slice(),
    levels:levels,archetypes:[],custom:true};
}
/* The custom source: the ACTIVE campaign's persisted list first, the wizard-time pending
   blueprint second (creation runs before applyBlueprint persists — the handoff is seamless
   because startGame nulls pendingBlueprint only after persisting). */
function _activeCustomClasses(){
  if(typeof worldState!=="undefined"&&worldState&&worldState.customClasses&&worldState.customClasses.length)return worldState.customClasses;
  if(typeof pendingBlueprint!=="undefined"&&pendingBlueprint&&pendingBlueprint.customClasses&&pendingBlueprint.customClasses.length)return pendingBlueprint.customClasses;
  return null;
}
function classDefs(){
  /* #192: the memo keys on the custom SOURCE REFERENCE — a campaign switch, blueprint load, or
     removal changes it and rebuilds; the common no-customs path stays one identity check. */
  var src=_activeCustomClasses();
  if(_classDefsArr&&_classDefsCustomSrc===src)return _classDefsArr;
  _classDefsArr=[];var k;for(k in CLASS_BIBLE)if(Object.prototype.hasOwnProperty.call(CLASS_BIBLE,k))_classDefsArr.push(CLASS_BIBLE[k]);
  if(src){var ci;for(ci=0;ci<src.length;ci++)_classDefsArr.push(_customClassToDef(src[ci]));}
  _classDefsCustomSrc=src;
  return _classDefsArr;
}
/* #192: the curated-availability gate — absent restriction = no restriction (the schema's own
   rule: never expand to a full list). Matches id or display name, case-insensitive. */
function classAvailable(idOrNm){
  var av=(typeof worldState!=="undefined"&&worldState&&worldState.availableClasses)||
         (typeof pendingBlueprint!=="undefined"&&pendingBlueprint&&pendingBlueprint.availableClasses)||null;
  if(!av||!av.length)return true;
  var n=String(idOrNm||"").toLowerCase(),i;
  for(i=0;i<av.length;i++){if(String(av[i]).toLowerCase()===n)return true;}
  var d=classDef(idOrNm);
  if(d){for(i=0;i<av.length;i++){var a=String(av[i]).toLowerCase();if(a===String(d.id).toLowerCase()||a===String(d.nm).toLowerCase())return true;}}
  return false;
}
function classDef(id){
  var L=classDefs(),i;
  for(i=0;i<L.length;i++){if(L[i].id===id)return L[i];}
  if(typeof id==="string"&&id){
    var n=id.trim().toLowerCase();
    for(i=0;i<L.length;i++){if(L[i].id.toLowerCase()===n)return L[i];}
  }
  return null;
}
// The 1–20 XP curve (#72 C4/C4b — L1–10 verbatim the shipped XP_LEVELS, so existing
// levels cannot move; 11–20 opens the post-C6 world). THE accessor: nothing reads
// CLASS_XP_LEVELS or the dead XP_LEVELS directly.
function classXpLevels(){return CLASS_XP_LEVELS;}
// Level-row features (#72 C3/C4): class rows at 2/5/7/9/11/13/15/17, archetype rows
// at 3/6/10/14/18 + capstone 20. Both return [] when nothing lands at that level —
// callers grant with no per-shape branching.
/* #788 (owner 2026-11-27): an imported character whose Review level was set ABOVE its own. The import branch of confirmChar
   read neither the level nor the XP field, so "Assign level perks" started the campaign at the old level. This raises the
   sheet the way a fresh high-level start is built (confirmChar): hit points per level, the class's named rows for each
   level crossed, the archetype's rows when it already has one, and XP at least the level's floor. Stat bumps, the
   archetype pick and spells belong to the perk flow. Never lowers; a row the sheet already holds is not added twice. */
function sheetRaiseLevel(c,to){
  var from=Math.max(1,parseInt(c&&c.level,10)||1),out={from:from,to:from,hp:0,gained:[]},cls,lv,i,rows;
  to=parseInt(to,10)||0;if(!c||to<=from)return out;
  cls=classDef(c.cls);if(!(c.abilities instanceof Array))c.abilities=[];
  var has=function(nm){var j;for(j=0;j<c.abilities.length;j++)if(c.abilities[j]&&c.abilities[j].nm===nm)return true;return false;};
  for(lv=from+1;lv<=to;lv++){
    out.hp+=Math.max(1,cls?(Math.ceil(cls.hd/2)+1+Math.floor((((c.stats&&c.stats.CON)||10)-10)/2)):3);
    rows=classFeaturesAt(c.cls,lv);if(c.archetype&&lv>=3)rows=rows.concat(archFeaturesAt(c.cls,c.archetype,lv));
    for(i=0;i<rows.length;i++)if(!has(rows[i].nm)){c.abilities.push({nm:rows[i].nm,ds:rows[i].ds,gained:0});out.gained.push(rows[i].nm);}
  }
  c.maxHp=(Number(c.maxHp)||0)+out.hp;c.hp=(Number(c.hp)||0)+out.hp;c.level=to;out.to=to;
  var floor=classXpLevels()[to-1]||0;if(!(Number(c.xp)>=floor))c.xp=floor;
  return out;
}
/* The stat bumps a start at `level` still owes when the levels up to `floor` are already on the sheet. */
function statBumpsOwed(level,floor){var n=0,i;for(i=0;i<STAT_BUMP_LEVELS.length;i++)if(STAT_BUMP_LEVELS[i]<=level&&STAT_BUMP_LEVELS[i]>(floor||0))n++;return n;}
function classFeaturesAt(clsId,lvl){
  var d=classDef(clsId);
  return (d&&d.levels&&d.levels[lvl]&&d.levels[lvl].features)||[];
}
function archFeaturesAt(clsId,archId,lvl){
  if(!archId)return[];
  var d=classDef(clsId);if(!d||!d.archetypes)return[];
  var i;for(i=0;i<d.archetypes.length;i++){
    if(d.archetypes[i].id===archId)
      return (d.archetypes[i].levels&&d.archetypes[i].levels[lvl]&&d.archetypes[i].levels[lvl].features)||[];
  }
  return[];
}
// #72 C2 (ruled 2026-07-27): the spell-tier unlocks CROSSED by a level change — the class's
// spellTiers schedule plus, when an archetype is committed, the archetype's own (C7: third
// casters like Arcane Trickster/Eldritch Knight key their tiers to the archetype rows).
// PURE: returns [{tier, level, pool, source}] sorted by level; callers decide what a pick is
// worth (SPELL_UNLOCK_PICKS) and whether an empty fill-phase pool skips. Half-open interval
// (fromLvl, toLvl] means no retroactive grants ever — the C6 invariant's rhythm.
function spellUnlocksCrossed(clsId,archId,fromLvl,toLvl){
  var out=[],d=classDef(clsId);
  function scan(tiers,pools,src){
    if(!tiers)return;
    var t;for(t in tiers){var lv=tiers[t];if(typeof lv==="number"&&lv>fromLvl&&lv<=toLvl)out.push({tier:parseInt(t,10),level:lv,pool:(pools&&pools[t])||[],source:src});}
  }
  if(d)scan(d.spellTiers,d.spells,"class");
  if(archId&&d&&d.archetypes){
    var i;for(i=0;i<d.archetypes.length;i++){
      if(d.archetypes[i].id===archId){scan(d.archetypes[i].spellTiers,d.archetypes[i].spells,"arch");break;}
    }
  }
  out.sort(function(a,b){return a.level-b.level||a.tier-b.tier;});
  return out;
}
// ── #487 / #489 / #490: THE ability-name layer ────────────────────────────────────────
// An ability record is {nm,ds,gained} — no source field. Everything that needs to know WHAT an
// entry is (the sheet's sections, the duplicate check at a grant, the heal on load, the hero-tag
// guard) reads it through these pure functions, so the rule lives once.
// abilityParts: the pre-C6 engine wrote level features as {nm:"Lv5",ds:"Uncanny Dodge -- halve…"}
// (the level label in the name, the real name in the description). Unwrapped here, so a reader
// never has to know the old form existed.
function abilityParts(ab){
  var nm=String((ab&&ab.nm)||""),ds=String((ab&&ab.ds)||"");
  if(/^Lv\d+$/.test(nm)){var m=ds.match(/^(.+?)\s+--\s+([\s\S]*)$/);if(m)return {nm:m[1].trim(),ds:m[2].trim(),old:true};}
  return {nm:nm,ds:ds,old:false};
}
// The class bible's row for an ability name on THIS sheet: the row with that EXACT name (case and
// outer spaces aside) among the starting abilities, the class level rows, and the committed
// archetype's rows and the archetype itself. #507: never a base-name match — "Sneak Attack (venomed
// blade)" is a GM's own ability, not the bible's Sneak Attack (the heal deleted it as a duplicate),
// and "Wild Shape (CR 1)" is the level-7 row, not the level-2 one (a level-9 Druid was healed down
// to CR 1/4). Of several rows with one exact name (Rogue's Evasion at 1 and 7) the highest at or
// below the sheet's level wins. Returns {nm,ds,group,lv}; null = the bible has no such ability
// for this class/archetype (a GM-granted or model-written one).
function abilityBibleRow(c,nm){
  var d=classDef(c&&c.cls),k=abilityNameKey(nm),lvl=(c&&c.level)||1,best=null,lv,i,j,rows;
  if(!d||!k)return null;
  function take(rn,ds,group,at){
    if(abilityNameKey(rn)!==k)return;
    var cand={nm:rn,ds:ds,group:group,lv:at};
    if(!best||abilityRowFor(lvl,cand,best)===cand)best=cand;
  }
  rows=d.abilities||[];for(i=0;i<rows.length;i++)take(rows[i].nm,rows[i].ds,"class",1);
  if(d.levels){for(lv=1;lv<=20;lv++){rows=(d.levels[lv]&&d.levels[lv].features)||[];for(i=0;i<rows.length;i++)take(rows[i].nm,rows[i].ds,"class",lv);}}
  var archs=d.archetypes||[];
  for(j=0;j<archs.length;j++){
    if(archs[j].id!==c.archetype)continue;
    take(archs[j].nm,archs[j].desc,"archetype",3);
    for(lv=1;lv<=20;lv++){rows=(archs[j].levels&&archs[j].levels[lv]&&archs[j].levels[lv].features)||[];for(i=0;i<rows.length;i++)take(rows[i].nm,rows[i].ds,"archetype",lv);}
  }
  return best;
}
// #507: the ONE name key the ability layer compares by (abilityHeldAs, #490, uses the same).
function abilityNameKey(nm){return String(nm||"").trim().toLowerCase();}
// #507: of two bible rows, the one a sheet at level lvl should hold — the highest at or below its
// level; when neither is reached yet, the lower.
function abilityRowFor(lvl,a,b){
  var ao=a.lv<=lvl,bo=b.lv<=lvl;
  if(ao!==bo)return ao?a:b;
  return ao?(a.lv>=b.lv?a:b):(a.lv<=b.lv?a:b);
}
// #507: are two ability names ONE ability on this sheet? The same name (case and outer spaces
// aside), or two rows of one class-bible family that share a base name (Wild Shape, Wild Shape
// (CR 1/4) and Wild Shape (CR 1)). A name the bible does not hold is only ever itself.
function abilitySame(c,a,b){
  if(abilityNameKey(a)===abilityNameKey(b))return true;
  if(capBaseName(a)!==capBaseName(b))return false;
  return !!(abilityBibleRow(c,a)&&abilityBibleRow(c,b));
}
function abilityHas(c,nm){
  var L=(c&&c.abilities)||[],i;
  for(i=0;i<L.length;i++){if(abilitySame(c,abilityParts(L[i]).nm,nm))return true;}
  return false;
}
/* #527 (23) (owner ruling 2026-10-10): a companion's spell that the sheet ALSO holds as an ability (the Cleric's Healing Word is a
   class ability row AND a tier-1 bench spell) gives its slot to the next bench spell of its tier the sheet does not hold — the
   class bench first, then the archetype's; the ability stays, and the bible keeps the spell for the classes that cast it. Racial
   spells are never touched. Returns [{from,to}] (to:null when the bench had nothing left — the spell stays). Pure; idempotent.
   The same tier keeps the mana pool where it was (manaMax sums per-spell costs by tier). */
function spellAbilityOverlapHeal(cs){
  var out=[];if(!cs||!cs.spells||!cs.spells.length)return out;
  var held=keyedDict(),i,j;for(i=0;i<(cs.abilities||[]).length;i++)held[capBaseName(abilityParts(cs.abilities[i]).nm)]=1;
  var d=classDef(cs.cls),arch=null;if(d&&d.archetypes&&cs.archetype)for(i=0;i<d.archetypes.length;i++)if(d.archetypes[i].id===cs.archetype)arch=d.archetypes[i];
  for(i=0;i<cs.spells.length;i++){var sp=cs.spells[i];if(!sp||sp.racial)continue;var base=capBaseName(sp.nm);if(!held[base])continue;
    var tier=String(sp.lvl||1),pool=((d&&d.spells&&d.spells[tier])||[]).concat((arch&&arch.spells&&arch.spells[tier])||[]),known=keyedDict(),to=null;
    for(j=0;j<cs.spells.length;j++)known[capBaseName(cs.spells[j].nm)]=1;
    for(j=0;j<pool.length;j++){var cand=capBaseName(pool[j]);if(known[cand]||held[cand])continue;to=pool[j];break;}
    if(to)cs.spells[i]={nm:to,lvl:sp.lvl,used:false};
    out.push({from:sp.nm,to:to});}
  return out;
}
// #490: does the sheet hold this name under ANY spelling a GM tag could collide with — another
// case, stray spaces, or an old "LvN" entry carrying it in the description. Deliberately NOT
// capBaseName: "Mudwalk (greater)" is a different ability from "Mudwalk" and always was.
function abilityHeldAs(c,nm){
  var k=String(nm||"").trim().toLowerCase(),L=(c&&c.abilities)||[],i;
  for(i=0;i<L.length;i++){if(String(abilityParts(L[i]).nm).trim().toLowerCase()===k)return true;}
  return false;
}
// #490 (Rise of the Runelords t2045): WHOSE ability does a hero-form [ABILITY_GAINED:name|desc]
// describe? The GM narrated a companion using Blindsense and filed "Frizwick locates nearby
// creatures without relying on sight" with the hero's tag; it landed on the hero. Returns the
// party member's name when the description OPENS with it as the subject of the sentence
// ("Frizwick locates…"), else null (the hero's). Conservative on purpose — every doubtful shape
// stays the hero's, as before: a possessive ("Frizwick's lesson: …"), a description that
// addresses the hero ("Frizwick taught you…") or names the hero ("Frizwick and Ammut…").
// names = the party members with sheets; a first name alone counts (the GM writes "Morwen" for
// "Morwen Zethran"), a leading title or article never does ("The Entity" is not "the").
// #520 (Thursday review 2026-10-01): the name must be the SUBJECT of a third-person verb — "Frizwick locates…",
// "Sable Vey melts…" — not merely the first word: "Daeris showed how to bank a fire" is a lesson the HERO learned
// (a teaching verb keeps it the hero's), "Sable cloak of woven dusk grants…" is an item, "Will saves against fear" is a
// save; a first name that is also an English word (Will, Sable, Grace, Hope…) only counts as the full name.
var ABILITY_TEACH_VERB_RE=/^(?:show(?:s|ed)?|teach(?:es)?|taught|giv(?:es|e)|gave|lend(?:s)?|lent|hand(?:s|ed)?|offer(?:s|ed)?|explain(?:s|ed)?|demonstrat(?:es|ed)|train(?:s|ed)?|coach(?:es|ed)?|tell(?:s)?|told|pass(?:es|ed)?|impart(?:s|ed)?|instruct(?:s|ed)?)\b/;
var FIRST_NAME_WORD_RE=/^(?:will|sable|grace|hope|faith|rose|dawn|may|june|art|mark|bill|rob|pat|sue|ray|jack|chase|hunter|jade|ash|sage|reed|lance|pierce|wade|flint|ember|frost|storm|hazel|ivy|olive|ruby|pearl|amber|coral|brook|dale|glen|cliff|rock|stone|iron|steel|silver)$/;
function abilityTagSubject(ds,heroName,names){
  var low=String(ds||"").trim().toLowerCase(),i,j;
  if(!low||/(^|[^a-z])(you|your|yours|yourself)([^a-z]|$)/.test(low))return null;
  var hero=String(heroName||"").trim().toLowerCase();
  if(hero&&new RegExp("(^|[^a-z0-9])"+hero.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"([^a-z0-9]|$)").test(low))return null;
  for(i=0;i<(names||[]).length;i++){
    var full=String(names[i]||"").trim().toLowerCase(),forms=[full],first=full.split(/\s+/)[0];
    if(!full)continue;
    if(first!==full&&first.length>=3&&!/^(the|old|young|sir|lady|lord|captain|sheriff|brother|sister|father|mother|master|mistress)$/.test(first)&&!FIRST_NAME_WORD_RE.test(first))forms.push(first);
    for(j=0;j<forms.length;j++){
      if(low.indexOf(forms[j])!==0)continue;
      var vm=low.slice(forms[j].length).match(/^\s+([a-z][a-z'-]*)/);if(!vm)continue;
      var verb=vm[1];if(ABILITY_TEACH_VERB_RE.test(verb))continue;/* a lesson the hero learned */
      if(!/(?:[^s]s|es)$/.test(verb)||/^(?:this|his|has|was|is|as|its|us|plus|minus|yes|thus|lens|bus|gas|dusk|cloak)$/.test(verb))continue;/* a third-person present verb ends in -s; a noun or a past tense does not */
      return names[i];
    }
  }
  return null;
}
// THE level-row grant (#487): a row the sheet already holds under the same name is not pushed a
// second time — the held entry takes the row's wording instead (Rogue's level-7 Evasion replaces
// the starting one; a model-written "Uncanny Dodge" becomes the bible's). Returns whether the
// sheet changed, so the caller announces only what is new.
function abilityGrant(c,row,turn){
  if(!c.abilities)c.abilities=[];
  var i,held,hr,rr;
  for(i=0;i<c.abilities.length;i++){
    held=abilityParts(c.abilities[i]).nm;
    if(!abilitySame(c,held,row.nm))continue;/* #507: a GM's variant is never this row */
    if(c.abilities[i].nm===row.nm&&c.abilities[i].ds===row.ds)return false;
    /* #507: a family is never stepped DOWN — a late level-2 Wild Shape on a sheet holding the level-7 row changes nothing */
    if(abilityNameKey(held)!==abilityNameKey(row.nm)){hr=abilityBibleRow(c,held);rr=abilityBibleRow(c,row.nm);if(hr&&rr&&hr.lv>rr.lv)return false;}
    c.abilities[i].nm=row.nm;c.abilities[i].ds=row.ds;return true;
  }
  c.abilities.push({nm:row.nm,ds:row.ds,gained:turn||0});return true;
}
// #489: which section of the sheet an ability belongs under. Derived at render — no schema field.
function abilityGroup(c,ab){
  var p=abilityParts(ab);
  if(ab&&ab.racial===true)return "racial";
  if(/^\s*\[racial\]/i.test(p.nm))return "racial";
  var row=abilityBibleRow(c,p.nm);
  return row?row.group:"story";
}
// The sheet's sections in reading order, empty ones left out: [{key,label,items:[index…]}].
// items are indexes into c.abilities, in stored order within a section.
function abilityGroups(c){
  var L=(c&&c.abilities)||[],by={racial:[],"class":[],archetype:[],story:[]},i,d=classDef(c&&c.cls),archNm="",j;
  for(i=0;i<L.length;i++)by[abilityGroup(c,L[i])].push(i);
  if(d&&c.archetype){for(j=0;j<(d.archetypes||[]).length;j++){if(d.archetypes[j].id===c.archetype)archNm=d.archetypes[j].nm;}}
  var order=[["racial","Racial"],["class","Class"+(d?" — "+d.nm:"")],["archetype","Archetype"+(archNm?" — "+archNm:"")],["story","Story"]],out=[];
  for(i=0;i<order.length;i++){if(by[order[i][0]].length)out.push({key:order[i][0],label:order[i][1],items:by[order[i][0]]});}
  return out;
}
// #487 (owner ruling 2026-09-30, option a): a companion's archetype is picked by the ENGINE — the
// class's archetype that best matches what the sheet already says about them. A companion sheet
// carries a model-written archetype NAME ("Infiltrator") and never a bible id, so every archetype
// level granted nothing. Deterministic: the sheet's own words (the archetype name counts triple,
// then abilities, spells, trait, flaw, motivation) scored against each archetype's bible text by
// shared word stems; a spell on the archetype's own bench counts double. Ties and a sheet that
// matches nothing fall to bible order — so the answer never depends on the turn or the device.
// Returns the archetype id, or null for a class with no archetypes (#192 customs).
var ARCH_MATCH_STOP={the:1,and:1,with:1,that:1,this:1,from:1,your:1,their:1,they:1,them:1,when:1,once:1,have:1,into:1,than:1,then:1,will:1,can:1,cannot:1,each:1,every:1,until:1,while:1,which:1,what:1,where:1,whose:1,been:1,being:1,does:1,make:1,makes:1,made:1,take:1,takes:1,within:1,without:1,after:1,before:1,against:1,other:1,also:1,only:1,more:1,most:1,must:1,next:1,first:1,time:1,turn:1,rest:1,level:1,check:1,save:1,bonus:1,action:1,reaction:1,damage:1,target:1,creature:1,ability:1,spell:1,spells:1,feet:1,round:1,rounds:1,minute:1,minutes:1,hour:1,hours:1,long:1,short:1,about:1,knows:1,know:1};
function archMatchStems(text){
  var w=String(text||"").toLowerCase().split(/[^a-z]+/),out=keyedDict(),i;
  for(i=0;i<w.length;i++){if(w[i].length<4||ownValue(ARCH_MATCH_STOP,w[i]))continue;out[w[i].slice(0,5)]=1;}
  return out;
}
function archetypeBestMatch(c){
  var d=classDef(c&&c.cls),archs=(d&&d.archetypes)||[];
  if(!archs.length)return null;
  var i,j,lv,k,nm=String(c.archetypeNm||"").toLowerCase().trim();
  for(i=0;i<archs.length;i++){if(nm&&(nm===String(archs[i].nm).toLowerCase()||nm===String(archs[i].id).toLowerCase()))return archs[i].id;}
  var nameStems=archMatchStems(c.archetypeNm),bodyTxt=[c.trait,c.flaw,c.motivation],spellKeys=keyedDict(),ownSpells=0;
  /* Only what the sheet says in its OWN words is evidence: an ability the class bible granted says
     the same thing about every member of the class, and it arrives level by level — counting it
     made one companion's answer differ between two campaigns a level apart. */
  for(i=0;i<(c.abilities||[]).length;i++){var p=abilityParts(c.abilities[i]);if(p.old||abilityBibleRow(c,p.nm))continue;bodyTxt.push(p.nm,p.ds);}
  for(i=0;i<(c.spells||[]).length;i++){spellKeys[capBaseName(c.spells[i].nm)]=1;if(!c.spells[i].racial)ownSpells++;}
  var bodyStems=archMatchStems(bodyTxt.join(" ")),best=archs[0].id,bestScore=0,casterClass=!!(d.spellTiers);
  for(i=0;i<archs.length;i++){
    var a=archs[i],txt=[a.nm,a.desc],bench=[],score=0;
    for(lv=1;lv<=20;lv++){var rows=(a.levels&&a.levels[lv]&&a.levels[lv].features)||[];for(j=0;j<rows.length;j++)txt.push(rows[j].nm,rows[j].ds);}
    for(k in (a.spells||{}))bench=bench.concat(a.spells[k]||[]);
    var legacy=(typeof ARCH_SPELLS!=="undefined"&&ARCH_SPELLS[a.id])||{};for(k in legacy)bench=bench.concat(legacy[k]||[]);
    var aStems=archMatchStems(txt.join(" ")),aNameStems=archMatchStems(a.nm+" "+a.desc);
    for(k in nameStems){if(aNameStems[k])score+=20;else if(aStems[k])score+=6;}
    for(k in bodyStems){if(aStems[k])score+=1;}
    var seen=keyedDict();for(j=0;j<bench.length;j++){var bk=capBaseName(bench[j]);if(spellKeys[bk]&&!seen[bk]){seen[bk]=1;score+=2;}}
    /* A spell-less class's member who casts anyway is its casting archetype (the Rogue with a
       spell list is the Arcane Trickster, the Warrior with one the Eldritch Knight). */
    if(!casterClass&&ownSpells&&a.spellTiers)score+=20;
    if(score>bestScore){bestScore=score;best=a.id;}
  }
  return best;
}
// #487: heal ONE sheet, in place, and say what changed. Idempotent — a healed sheet returns an
// empty report. opts.pickArchetype (companions): a level-3+ sheet with no archetype id gets one
// from archetypeBestMatch (the hero's missing archetype stays the forced modal's job, #284).
//   ① old "LvN" entries become the ability they always were (bible wording when the bible has it)
//   ② an ability the class bible knows, held twice, is held once — first position, bible wording.
//      An ability the bible does NOT know is never touched, however it is worded.
//   ③ every level row from 2 to the current level that the sheet lacks is granted, in level
//      order — the committed archetype's rows (owner ruling 2026-09-30: the hero too; Ammut held
//      his 14 and 18 rows and none of 3, 6 or 10) AND the class's own rows (owner ruling
//      2026-10-01: a companion who joined at 9 held nothing from 2, 5 or 7), and before them the
//      class's STARTING abilities (same day: a level-18 Rogue companion had no Sneak Attack). This
//      retires the C6 "no retroactive grants" rule for abilities; a held name is never doubled.
// Returns {archetype:null|{id,nm}, renamed:[names], removed:[names], granted:[names], empty:[1-based slots]}.
function abilitySheetHeal(c,opts){
  var rep={archetype:null,renamed:[],removed:[],granted:[],empty:[]},i,j,lv;
  if(!c)return rep;
  var d=classDef(c.cls),turn=(opts&&opts.turn)||0;
  if(!c.abilities)c.abilities=[];
  var valid=[];for(i=0;i<c.abilities.length;i++){if(c.abilities[i]==null)rep.empty.push(i+1);else valid.push(c.abilities[i]);}
  if(rep.empty.length)c.abilities=valid;
  if(opts&&opts.pickArchetype&&!c.archetype&&(c.level||1)>=3&&d&&(d.archetypes||[]).length){
    var id=archetypeBestMatch(c);
    for(i=0;i<d.archetypes.length;i++){if(d.archetypes[i].id===id){c.archetype=id;if(!c.archetypeNm)c.archetypeNm=d.archetypes[i].nm;rep.archetype={id:id,nm:d.archetypes[i].nm};}}
  }
  for(i=0;i<c.abilities.length;i++){
    var p=abilityParts(c.abilities[i]);
    if(!p.old)continue;
    var row=abilityBibleRow(c,p.nm);
    c.abilities[i].nm=row?row.nm:p.nm;c.abilities[i].ds=row?row.ds:p.ds;rep.renamed.push(c.abilities[i].nm);
  }
  /* #507: "held twice" is abilitySame — one exact name, or two rows of one bible family — never a base-name match, so a
     GM's "Sneak Attack (venomed blade)" survives beside the bible's Sneak Attack. The kept entry holds the first position
     and takes the wording of the row the sheet's level reaches (a level-9 Druid ends on Wild Shape (CR 1)). */
  var keep=[],lvl=c.level||1;
  for(i=0;i<c.abilities.length;i++){
    var a=c.abilities[i],ra=abilityBibleRow(c,a.nm),dup=-1;
    if(ra){for(j=0;j<keep.length;j++){if(abilitySame(c,keep[j].nm,a.nm)){dup=j;break;}}}
    if(dup<0){keep.push(a);continue;}
    var rk=abilityBibleRow(c,keep[dup].nm),w=abilityRowFor(lvl,rk,ra),gone=(w===rk)?a.nm:keep[dup].nm;
    keep[dup].nm=w.nm;keep[dup].ds=w.ds;rep.removed.push(gone);
  }
  if(keep.length!==c.abilities.length)c.abilities=keep;
  /* The class's STARTING abilities count as its level-1 rows. One of them can share a name with a
     later level row (Rogue's Evasion is restated, fuller, at 7): a sheet at or past that level is
     given the level row's wording, so the grant below never leaves the weaker text in its place. */
  var start=[],sa=(d&&d.abilities)||[],w,lr;
  for(i=0;i<sa.length;i++){
    w=sa[i];
    for(lv=2;lv<=(c.level||1);lv++){lr=classFeaturesAt(c.cls,lv);for(j=0;j<lr.length;j++){if(capBaseName(lr[j].nm)===capBaseName(w.nm))w=lr[j];}}
    start.push(w);
  }
  for(lv=1;lv<=(c.level||1);lv++){
    var rows=classFeaturesAt(c.cls,lv).concat(archFeaturesAt(c.cls,c.archetype,lv));
    if(lv===1)rows=start.concat(rows);
    for(j=0;j<rows.length;j++){if(abilityHas(c,rows[j].nm))continue;c.abilities.push({nm:rows[j].nm,ds:rows[j].ds,gained:turn});rep.granted.push(rows[j].nm);}
  }
  return rep;
}
function getMHP(){var c=classDef(cs.cls);if(!c)return 8;return c.hd+Math.floor((getFin().CON-10)/2);}
/* ── mana pool (#110) ──────────────────────────────────────────────────────────────────
   The spend-by-tier casting economy, design ruled 2026-07-31 (full spec in the TODO row).
   All three are PURE reads over a character/companion sheet — no state writes here.
   manaSpellCost: what one cast spends — the capability-bible tier (the [SPELL_DEF:]
     overlay wins inside capabilityLookup), sp.lvl fallback for customs the bible can't
     resolve. Cantrips and racial 1/day grants cost 0 — racial heritage is a separate
     economy (its own used gate, recharged at dawn), NEVER pooled.
   manaMax: base = sum of manaSpellCost over the known bench (so the pool scales with
     picks automatically — a player CAN still cast each spell exactly once), then +10%
     per point of the class's castStat over 16, floored. castStat is class-bible data (#110, C6-② ported it:
     keyed per class, not per tradition); a class without one gets base only.
   manaCur: the stored c.mana clamped into [0, max] — and an ABSENT c.mana reads as
     FULL, which IS the migration ruling ("full pool for everyone"): old saves need no
     migration pass, they simply wake up topped up the first time anything reads. */
/* audit 2026-11-19, section H — WHAT A FILE, A SAVE OR THE MODEL WROTE IS PAINTED AS TEXT.
   systemMsgHtml: a system line in the story is text unless its caller says it is HTML (addMsg, ui-shell.js). The hero's
   name and the place — from a .tnd, the place also from [LOCATION:] — were concatenated into such lines and assigned to
   innerHTML (H1). One caller hands HTML on purpose (the turn summary, with its links) and passes {html:true}. */
/* #838 (owner ruling 2026-12-11): info popups stay up for at most TOAST_LIFE_MAX_MS (5s), in or out of Car Mode; a shorter explicit ms is honored. */
function toastLifeMs(ms,car){var cap=(typeof TOAST_LIFE_MAX_MS==="number"&&TOAST_LIFE_MAX_MS>0)?TOAST_LIFE_MAX_MS:5000;var n=(typeof ms==="number"&&ms>0)?ms:(car?CAR_TOAST_MS:cap);return n>cap?cap:n;}
/* #841: avoid repeating the ancestry word when subraceNm already contains it ("Mountain Dwarf" + "Dwarf" -> "Mountain Dwarf"). */
function ancestryLabel(c){
  if(!c)return "";
  var sub=String(c.subraceNm||"").trim(),anc=String(c.ancestry||"").trim();
  if(!sub)return anc;
  if(!anc)return sub;
  if(sub.toLowerCase().indexOf(anc.toLowerCase())>=0)return sub;
  return sub+" "+anc;
}
/* #841: parse class starting gear and grant one First aid kit only when the class list does not already carry one. */
function startingGearList(gear){
  var list=gear?String(gear).split(", ").map(function(s){return s.trim();}).filter(Boolean):[];
  var hasKit=false,i;
  for(i=0;i<list.length;i++){if(/first aid/i.test(list[i])){hasKit=true;break;}}
  if(!hasKit)list.push("First aid kit");
  return list;
}
function systemMsgHtml(html,opts){return (opts&&opts.html)?String(html==null?"":html):escHtml(html);}
/* jsArg: a value as an argument of an INLINE handler (onclick='f(...)'): a JavaScript string literal, then HTML-escaped.
   The HTML parser decodes an attribute before the handler is compiled, so escaping alone left `");` live (H7). */
function jsArg(v){return escHtml(JSON.stringify(String(v==null?"":v)));}
/* sheetNumbersHeal (H12): the numeric fields of a sheet are numbers. They are concatenated into pages all over the
   interface, and nothing coerced them at an import door — a string there was markup. A numeric string is read as its
   number; anything else becomes the field's floor. Loud; returns the count; run at every admission door and at the load
   before the pack check (state.js inventoryAdmitWorld). One row per field. */
var SHEET_NUMBER_FIELDS=[["level",1,1],["maxHp",8,1],["hp",null,0],["xp",0,0],["coin",0,0],["alignLaw",0,null],["alignGood",0,null]];/* [key, value when unreadable (hp: maxHp), lowest allowed] */
function sheetNumbersHeal(sheet){
  if(!sheet||typeof sheet!=="object")return 0;
  var n=0,i,k;
  function fix(obj,key,dflt,min){
    if(!obj||obj[key]===undefined||obj[key]===null)return;
    var v=obj[key];if(typeof v==="number"&&isFinite(v)&&(min===null||v>=min))return;
    var num=(typeof v==="string"&&/^\s*-?\d+(?:\.\d+)?\s*$/.test(v))?Number(v):NaN;
    if(!isFinite(num)||(min!==null&&num<min))num=dflt;
    obj[key]=num;n++;
    if(typeof console!=="undefined")console.warn("[sheet] "+(sheet.name||"a sheet")+": "+key+" was not a usable number ("+String(JSON.stringify(v)).slice(0,40)+") — set to "+num+" (audit H12)");
  }
  for(i=0;i<SHEET_NUMBER_FIELDS.length;i++){var f=SHEET_NUMBER_FIELDS[i];fix(sheet,f[0],f[1]===null?((typeof sheet.maxHp==="number"&&isFinite(sheet.maxHp))?sheet.maxHp:1):f[1],f[2]);}
  if(sheet.stats&&typeof sheet.stats==="object")for(k in sheet.stats)if(Object.prototype.hasOwnProperty.call(sheet.stats,k))fix(sheet.stats,k,10,1);
  if(sheet.skills&&typeof sheet.skills==="object")for(k in sheet.skills)if(Object.prototype.hasOwnProperty.call(sheet.skills,k))fix(sheet.skills,k,0,0);
  if(Array.isArray(sheet.spells))for(i=0;i<sheet.spells.length;i++)if(sheet.spells[i]&&typeof sheet.spells[i]==="object")fix(sheet.spells[i],"lvl",1,0);
  if(sheet.agenda&&typeof sheet.agenda==="object"){fix(sheet.agenda,"since",0,0);fix(sheet.agenda,"born",0,0);}
  var lists=["agendaQueue","agendaHistory"],li;for(li=0;li<lists.length;li++)if(Array.isArray(sheet[lists[li]]))for(i=0;i<sheet[lists[li]].length;i++){var q=sheet[lists[li]][i];if(q&&typeof q==="object"){fix(q,"born",0,0);fix(q,"since",0,0);fix(q,"done",0,0);}}
  return n;
}
/* audit 2026-11-19, P8: the lists of a sheet whose entries a reader takes apart without asking. One row per list: its key,
   the word for an entry, and what an entry must be. sheetListsHeal removes what is not one — loudly — and returns the
   count; the admission registry runs it at every door, the load included (admission.js "lists"). */
var SHEET_LIST_RULES=[
  {key:"conditions",what:"condition",ok:function(x){return !!x&&typeof x==="object"&&typeof x.name==="string"&&!!x.name.trim();}}
];
function sheetListsHeal(sheet){
  if(!sheet||typeof sheet!=="object")return 0;
  var n=0,i,j;
  for(i=0;i<SHEET_LIST_RULES.length;i++){var rule=SHEET_LIST_RULES[i],list=sheet[rule.key];if(!Array.isArray(list))continue;
    var kept=[];for(j=0;j<list.length;j++){if(rule.ok(list[j]))kept.push(list[j]);else{n++;if(typeof console!=="undefined")console.warn("[sheet] an unreadable "+rule.what+" entry was removed from "+(sheet.name||"a sheet")+": "+String(JSON.stringify(list[j])).slice(0,80)+" (audit P8)");}}
    if(kept.length!==list.length)sheet[rule.key]=kept;}
  return n;
}
/* audit 2026-11-19, H3: the rules in force are the device's own and the open campaign's (a blueprint's rules live on its
   campaign, worldState.campaignRules). One list, in that order, a rule that is in both stated once. */
function campaignRulesList(){return (typeof worldState!=="undefined"&&worldState&&Array.isArray(worldState.campaignRules))?worldState.campaignRules:[];}
function rulesInForce(){var out=(customRules||[]).slice(),c=campaignRulesList(),i;for(i=0;i<c.length;i++)if(typeof c[i]==="string"&&out.indexOf(c[i])<0)out.push(c[i]);return out;}
/* The Narrative Rules list, pure (the modal is its shell). A rule is TEXT: it was painted raw, so a blueprint's rule ran as
   markup every time the modal opened (audit H3). */
function rulesListHtml(){
  var h="",i,c=campaignRulesList();
  for(i=0;i<DEFAULT_RULES.length;i++){h+="<div style='padding:8px 10px;background:var(--bg2);border:1px solid var(--brd);border-radius:var(--r);margin-bottom:6px;font-size:12px;display:flex;gap:8px;'><span style='color:var(--t2);font-size:10px;flex-shrink:0;margin-top:1px;'>DEFAULT</span><span style='color:var(--t1);'>"+escHtml(DEFAULT_RULES[i])+"</span></div>";}
  for(i=0;i<customRules.length;i++){h+="<div style='padding:8px 10px;background:var(--bg2);border:1px solid var(--acc);border-radius:var(--r);margin-bottom:6px;font-size:12px;color:var(--t0);display:flex;justify-content:space-between;align-items:flex-start;gap:8px;'><span>"+escHtml(customRules[i])+"</span><button onclick='removeRule("+i+")' aria-label='Remove this rule' style='background:none;border:none;color:var(--dng);cursor:pointer;font-size:16px;flex-shrink:0;line-height:1;'>&#215;</button></div>";}
  for(i=0;i<c.length;i++){h+="<div style='padding:8px 10px;background:var(--bg2);border:1px solid var(--acc);border-radius:var(--r);margin-bottom:6px;font-size:12px;color:var(--t0);display:flex;justify-content:space-between;align-items:flex-start;gap:8px;'><span style='color:var(--t2);font-size:10px;flex-shrink:0;margin-top:1px;'>THIS CAMPAIGN</span><span style='flex:1;'>"+escHtml(c[i])+"</span><button onclick='removeCampaignRule("+i+")' aria-label='Remove this rule from this campaign' style='background:none;border:none;color:var(--dng);cursor:pointer;font-size:16px;flex-shrink:0;line-height:1;'>&#215;</button></div>";}
  return h;
}
/* audit 2026-11-19, T3: the highest tier the capability bible itself uses — the range a model-written spell definition must
   fall in (tag_table.js SPELL_DEF), and the ceiling a tier already on file is read through. Derived once. */
var _capTierMax=null;
function capTierMax(){
  if(_capTierMax===null){var k,m=0,t;
    if(typeof CAPABILITY_BIBLE!=="undefined")for(k in CAPABILITY_BIBLE){if(Object.prototype.hasOwnProperty.call(CAPABILITY_BIBLE,k)){t=CAPABILITY_BIBLE[k]&&CAPABILITY_BIBLE[k].tier;if(typeof t==="number"&&isFinite(t)&&t>m)m=t;}}
    _capTierMax=m||9;}
  return _capTierMax;
}
function manaSpellCost(sp){
  if(!sp||sp.racial||sp.lvl===0)return 0;
  var e=(typeof capabilityLookup==="function")?capabilityLookup(sp.nm):null;
  /* T3: a definition filed before the range was enforced is write-once and stays on the save; its tier is read inside the range */
  if(e&&typeof e.tier==="number"&&isFinite(e.tier))return Math.max(0,Math.min(capTierMax(),e.tier));
  return (typeof sp.lvl==="number"&&isFinite(sp.lvl)&&sp.lvl>0)?Math.min(capTierMax(),sp.lvl):0;/* #777 review: a refused definition left the sheet's own level as the cost — unbounded, straight into the mana pool */
}
/* #361: THE one used-spell gate. Since #110 `used` means "cast since rest" for every spell, but only a
   RACIAL 1/day spell is actually unavailable while used — everything else pays mana and stays castable.
   Every surface that asks "can this spell be cast right now?" reads this, never `used` alone (the character
   preview and Table Talk were still reading the slot-era meaning). */
function spellUnavailable(sp){return !!(sp&&sp.racial&&sp.used);}
function manaMax(c){
  if(!c||!c.spells||!c.spells.length)return 0;
  var base=0,i;
  for(i=0;i<c.spells.length;i++)base+=manaSpellCost(c.spells[i]);
  if(!base)return 0;
  var d=classDef(c.cls),v=d&&d.castStat&&c.stats?c.stats[d.castStat]:0;
  if(typeof v==="number"&&v>16)return Math.floor(base*(1+0.10*(v-16)));
  return base;
}
function manaCur(c){
  var max=manaMax(c);
  if(!c||typeof c.mana!=="number"||!isFinite(c.mana))return max;
  return Math.max(0,Math.min(max,c.mana));
}
/* #110b (field 2026-09-11, Silas Morne t121 — "just had a long rest, but only 2/7 mana regenerated"): THE POOL GROWS
   WITH THE MAX. The rest landed level 5 (#349) and filled the pool to the max of the level-4 bench (2); the level-5
   picks came AFTER through the modal and lifted the max to 7 while the pool stayed at 2. Every path that can raise
   manaMax — a learned spell (player pick, companion auto-learn, batch grant) or a casting-stat bump — captures the
   max BEFORE the change and calls this AFTER: the pool gains exactly the growth (a new spell arrives with its own
   mana; spent mana stays spent), clamped to the new max. A shrink never drains (manaCur clamps on read), and an
   absent pool (reads as full, the #110 ruling) is left absent. Returns the growth applied. */
function manaGrowWithMax(c,maxBefore){
  if(!c)return 0;var after=manaMax(c),grow=after-(typeof maxBefore==="number"&&isFinite(maxBefore)?maxBefore:0);
  if(grow<=0)return 0;
  if(typeof c.mana!=="number"||!isFinite(c.mana))return grow;
  c.mana=Math.max(0,Math.min(after,c.mana+grow));return grow;
}
/* #352 (v1.833/v1.834): THE vital readouts — one pure shape for every HP or MP number the HUD paints
   (the topbar hero readout and each companion card), so the hosts can never drift. The number
   carries the signal itself (no bars): its hue IS the percentage, walked along a per-vital ramp
   and muted to the palette (S 60%, L 58%). VITAL_RAMPS is the registry — adding a vital is one entry:
     hp  120° green → 0° red (hue = pct×1.2); zero = dead → still and dim, never crit.
     mp  217° blue → 330° hot pink (STOPS short of red so an empty pool never impersonates dying HP);
         zero = spent, not dead → keeps the ramp's end colour and STILL pulses (owner ruling 2026-09-06:
         a sorcerer without mana is useless, and knowing it before combat is critical).
   `crit` (under 10%) makes the host add the .hp-crit breath. Car Mode keeps its own glance palette (UA21③). */
var VITAL_RAMPS={
  hp:{from:120,to:0,zeroStill:true},
  mp:{from:217,to:330,zeroStill:false}
};
function vitalReadout(kind,cur,max){
  var ramp=VITAL_RAMPS[kind]||VITAL_RAMPS.hp;
  var mx=(typeof max==="number"&&max>0)?max:0,c=(typeof cur==="number"&&isFinite(cur))?cur:0;
  var pct=mx?Math.max(0,Math.min(100,Math.round(c/mx*100))):0;
  var alive=c>0&&mx>0,still=!mx||(!alive&&ramp.zeroStill);
  var hue=Math.round(ramp.from+(ramp.to-ramp.from)*(1-pct/100));
  /* #634 light mode (owner 2026-10-16): the HUE is the readout's; its saturation and lightness ride the THEME through CSS
     variables with the dark palette's values as the inline defaults (index.html :root and website/themes.css carry the same
     tokens — the THEME PALETTE CONTRACT derives the copy), so the dark palette renders byte-for-byte as before and the light
     block halves the value (HSV): hsl(h,60%,58%) → hsl(h,43%,29%), the still colour hsl(h,25%,45%) → hsl(h,25%,22%). A host
     without the tokens (a satellite, a headless renderer) falls back to the defaults. */
  return {pct:pct,alive:alive,crit:!still&&pct<10,
    color:still?"hsl("+ramp.to+",var(--vital-still-s,25%),var(--vital-still-l,45%))":"hsl("+hue+",var(--vital-s,60%),var(--vital-l,58%))"};
}
function hpReadout(hp,maxHp){return vitalReadout("hp",hp,maxHp);}
/* #352c (owner 2026-09-13): ONE span renderer for a vital on the character sheet — hero, NPC and read-only hosts all
   call it for HP and, for a caster, MP; the hue is the readout's, the crit breath rides the class the HUD uses. Unknown
   values render as a dash rather than "undefined". Pure: returns HTML, touches no DOM. */
function vitalSpanHtml(kind,cur,max,label){
  var r=vitalReadout(kind,cur,max),show=function(v){return (typeof v==="number"&&isFinite(v))?String(v):"\u2014";};
  return "<span class='cs-vital"+(r.crit?" hp-crit":"")+"' style='color:"+r.color+"'>"+show(cur)+"/"+show(max)+" "+label+"</span>";
}
function mpReadout(mp,maxMp){return vitalReadout("mp",mp,maxMp);}
/* #101 (v1.479): the ONE picker-description line, derived from the capability bible at render
   time — replaces the mechanics-bearing parentheticals that used to ride inside spell display
   names (a second copy of dice/range that could, and did, drift from the canon). Empty string
   for unknown names — callers keep their own fallback. */
function spellPickDesc(nm){
  var e=(typeof capabilityLookup==="function")?capabilityLookup(nm):null;
  if(!e||!e.effect)return"";
  var s=e.effect;
  if(s.length>140)s=s.slice(0,140).replace(/\s+\S*$/,"")+"…";
  return s;
}
function pbSp(){var t=0,i;for(i=0;i<STATS.length;i++){t+=(PBC[cs.bs[STATS[i]]]||0);}return t;}
function getToneNm(){if(!cs.tone)return"Unspecified";if(cs.tone==="custom")return"Custom";var i;for(i=0;i<TONES.length;i++){if(TONES[i].id===cs.tone)return TONES[i].nm;}return"Unspecified";}
function getToneVc(){if(!cs.tone)return"";if(cs.tone==="custom"){var el=document.getElementById("tone-ct");return el?el.value.trim():"";}var i;for(i=0;i<TONES.length;i++){if(TONES[i].id===cs.tone)return TONES[i].vc;}return"";}
function getSubNm(){var i,a=null;for(i=0;i<ANCS.length;i++){if(ANCS[i].id===cs.ancestry){a=ANCS[i];break;}}if(!a||!a.subraces)return"";var j,k;for(j=0;j<a.subraces.length;j++){if(a.subraces[j].id===cs.subrace){if(cs.heritageVariant&&a.subraces[j].lineages){for(k=0;k<a.subraces[j].lineages.length;k++){if(a.subraces[j].lineages[k].id===cs.heritageVariant)return a.subraces[j].lineages[k].nm;}}return a.subraces[j].nm;}}return"";}
function getLvl(xp){var _X=classXpLevels();var i,l=1;for(i=1;i<_X.length;i++){if(xp>=_X[i])l=i+1;else break;}return l;}/* C6 ②: the curve length IS the cap (20) — the old Math.min(l,10) was the pre-bible world's ceiling */
// #139: seed the alignment AXES from a label — the inverse of alignLabel below, at the label's
// minimal consistent coordinate (±2, the alignLabel threshold): one point of deepening room
// remains, and a first OPPOSING shift moves the label directionally instead of teleporting it.
// Creation/companion sheets used to seed 0,0 under a non-neutral label, so the first
// [ALIGNMENT:] shift recomputed the label from coordinates that never matched it (the
// Chaotic-Neutral-snaps-to-True-Neutral defect, t1467 read 2026-08-07). Word-based parse —
// model-authored labels ("Neutral", odd casing) degrade to 0 per axis, never throw.
function alignSeedAxes(label){
  var s=String(label||"");
  var law=/lawful/i.test(s)?2:/chaotic/i.test(s)?-2:0;
  var good=/\bgood\b/i.test(s)?2:/\bevil\b/i.test(s)?-2:0;
  return {law:law,good:good};
}
function alignLabel(law,good){var l=law>=2?"Lawful":law<=-2?"Chaotic":"Neutral";var g=good>=2?"Good":good<=-2?"Evil":"Neutral";if(l==="Neutral"&&g==="Neutral")return"True Neutral";if(l==="Neutral")return"Neutral "+g;if(g==="Neutral")return l+" Neutral";return l+" "+g;}
function skillLevel(successes){var i;for(i=SKILL_THRESHOLDS.length-1;i>=0;i--){if(successes>=SKILL_THRESHOLDS[i])return i+1;}return 0;}
function initSkills(){var s=keyedDict(),i;for(i=0;i<SKILLS.length;i++)s[SKILLS[i].id]=0;return s;}
// UA9: THE map-node key for the current position — the geography canon's keying scheme
// ([LOCATION_DESC:] write-once storage, GEOGRAPHY block reads). World locations key by name,
// sub-locations by "Location|SubLocation". Was hand-computed at ~8 call sites; every copy was
// a divergence risk on the canon's own keys. Null when no world is loaded.
function currentNodeKey(){
  var w=(typeof worldState!=="undefined"&&worldState)?worldState.world:null;
  if(!w)return null;
  /* audit 2026-09-18 C10: compose under the CANONICAL world — fileSubLocation already did this (#156B: a stale world pointer
     from an older-device blob must not mint children under a tombstoned key); every other sub-grain writer composed raw and
     resolved the composite, which does nothing for a tombstoned parent. identity.js loads later; the guard keeps dev tools
     that load helpers alone working. */
  var loc=(typeof locResolve==="function")?locResolve(w.location):w.location;
  return w.sublocation?loc+"|"+w.sublocation:loc;
}
// Party cap helpers (PARTY_MAX total = players + companions). playerCount is 1 today; multiplayer (#1) will make it dynamic.
function partyCompanionCap(){return PARTY_MAX-1;}
/* v1.439 (F1, evidence brief C): npcIsDead, not a raw /\bdead\b/ test — the regex never matched
   "slain"/"deceased"/"perished" (exactly what the combat kill path writes) and never read the
   B3 dead FLAG, so a slain companion occupied a party slot forever. Same swap at every former
   raw-regex site in this file and game.js. */
function partyCompanionCount(){if(!worldState||!worldState.npcs)return 0;var n=0,i;for(i=0;i<worldState.npcs.length;i++){if(worldState.npcs[i].partyMember&&!npcIsDead(worldState.npcs[i]))n++;}return n;}
// TODO #1 P1 (multiplayer, D8): players = the hero (unless explicitly demoted via isPC===false —
// no UI for that until P3's all-NPC rounds exist) + every living party member flagged isPC. Absent
// flags = exactly 1: the single-player invariant every existing save relies on (build record:
// DOC/todos_completed/todo_1_multiplayer_hotseat.md; pinned by the MP-P2/MP-P4 byte-identity
// tests). Same dead-filter as partyCompanionCount above.
// #172: does this narration still address the player in SECOND person? Quoted dialogue is stripped
// FIRST and that is the whole trick — characters say "you" to each other constantly, so a whole-text
// test calls every dialogue-bearing third-person response compliant. Measured over 10,055 real GM
// responses: 97.2% carry a second-person pronoun outside quotes, and the 2.8% that do not are
// exactly the third-person and pure-atmosphere ones.
// Emphasis spans (*like this*) are deliberately NOT stripped: they are narration, so a second person
// inside one is real compliance. Only DIALOGUE delimiters come out.
var SECOND_PERSON_RE=/\b(you|your|yours|yourself|yourselves)\b/i;
function personNarrationOnly(clean){
  return String(clean||"").replace(/“[^”]*”/g,"  ").replace(/«[^»]*»/g,"  ").replace(/"[^"]*"/g,"  ");
}
function narratesSecondPerson(clean){
  if(!clean)return false;
  return SECOND_PERSON_RE.test(personNarrationOnly(clean));
}
// ABSTAIN on unbalanced straight quotes — the #93 lesson, same engine, same week: with odd parity the
// quote spans cannot be trusted, so stripping them may delete narration or keep dialogue. An
// abstaining response is neither evidence of drift nor evidence of compliance.
function personQuoteParityOdd(clean){
  return ((String(clean||"").match(/"/g)||[]).length%2)===1;
}
function playerCount(){
  var n=(worldState&&worldState.character&&worldState.character.isPC===false)?0:1;
  if(worldState&&worldState.npcs){var i;for(i=0;i<worldState.npcs.length;i++){var p=worldState.npcs[i];if(p&&p.partyMember&&p.isPC&&!npcIsDead(p))n++;}}
  return n;
}
// TODO #1 P2 (multiplayer, D6/D7): the LIGHT active-player pointer. worldState.activePC names the
// party-member PC currently holding the display spotlight (HUD, panels, Car Mode); UNSET = the hero
// — the single-player invariant (every existing save resolves to worldState.character, byte-identical
// behavior). This is DISPLAY routing only: state writes (tag application, level-up, save/load) stay
// on their true owner, and the pointer must never leak into buildSysPrompt before P4 (engine-tested).
// A pointer that no longer names a living isPC party member with a sheet heals LOUDLY to the hero
// (warn + cleared), so demote/death/part-ways can never strand the HUD on a stale character.
function activePlayer(){
  if(typeof worldState==="undefined"||!worldState)return null;
  var nm=worldState.activePC,hero=worldState.character;
  if(nm&&hero&&nm!==hero.name){
    if(worldState.npcs){var i;for(i=0;i<worldState.npcs.length;i++){var p=worldState.npcs[i];
      if(p&&p.name===nm){
        if(p.partyMember&&p.isPC&&p.charSheet&&!npcIsDead(p))return p.charSheet;
        break;
      }}}
    console.warn("[multiplayer] activePC '"+nm+"' is not a living PC party member with a sheet — spotlight returns to "+(hero.name||"the hero"));
    delete worldState.activePC;
  }
  return hero;
}
// Pointer setter — validates, mutates ONLY worldState.activePC, returns success. Callers own
// saveAll()/syncUI(). null or the hero's name clears the pointer (undefined = hero, the ragMemory
// convention — legacy saves stay byte-clean). Rejection is loud, never silent.
function setActivePC(nm){
  if(typeof worldState==="undefined"||!worldState||!worldState.character)return false;
  if(nm==null||nm===worldState.character.name){delete worldState.activePC;return true;}
  if(worldState.npcs){var i;for(i=0;i<worldState.npcs.length;i++){var p=worldState.npcs[i];
    if(p&&p.name===nm&&p.partyMember&&p.isPC&&p.charSheet&&!npcIsDead(p))
      {worldState.activePC=nm;return true;}}}
  console.warn("[multiplayer] setActivePC('"+nm+"') rejected — not a living PC party member with a sheet");
  return false;
}
// ── TODO #1 P3 (D3/D4/D5): the sub-turn round queue — PURE state helpers, no DOM ─────────────
// A round = every active PC queues one action (worldState.mpQueue, rides the sync blob so a
// mid-round reload resumes), then the whole queue resolves as ONE labeled block in ONE GM call
// (D5 — the situation never changes under a player still waiting). Engaged ONLY when
// playerCount()>1; single-player never touches any of this (the spec anchor).
// Round order (D3): the hero first (when a PC), then living isPC party members in roster order.
function mpPcOrder(){
  var order=[];
  if(typeof worldState==="undefined"||!worldState||!worldState.character)return order;
  if(worldState.character.isPC!==false)order.push(worldState.character.name);
  if(worldState.npcs){var i;for(i=0;i<worldState.npcs.length;i++){var p=worldState.npcs[i];
    if(p&&p.partyMember&&p.isPC&&p.charSheet&&!npcIsDead(p))order.push(p.name);}}
  return order;
}
// Drop queue entries whose PC is no longer in the round (demoted/died/parted mid-round) — loud.
function mpPruneQueue(){
  if(!worldState.mpQueue||!worldState.mpQueue.length)return;
  var order=mpPcOrder();
  worldState.mpQueue=worldState.mpQueue.filter(function(q){
    var ok=order.indexOf(q.name)>=0;
    if(!ok)console.warn("[multiplayer] dropped queued action from '"+q.name+"' — no longer an active PC this round");
    return ok;
  });
}
// Queue (or replace — a re-submit overwrites) the given PC's action for this round.
function mpQueuePush(name,action){
  if(!worldState.mpQueue)worldState.mpQueue=[];
  mpPruneQueue();
  var i;for(i=0;i<worldState.mpQueue.length;i++){if(worldState.mpQueue[i].name===name){worldState.mpQueue[i].action=action;return;}}
  worldState.mpQueue.push({name:name,action:action});
}
// First PC in round order with no queued action, or null when the round is complete.
function mpNextUnqueued(){
  var order=mpPcOrder(),q=worldState.mpQueue||[],i,j;
  for(i=0;i<order.length;i++){
    var queued=false;
    for(j=0;j<q.length;j++){if(q[j].name===order[i]){queued=true;break;}}
    if(!queued)return order[i];
  }
  return null;
}
// The D5 labeled block — round order, one "Name: action" line per PC. Caller clears the queue.
function mpAssembleRound(){
  mpPruneQueue();
  var order=mpPcOrder(),q=worldState.mpQueue||[],lines=[],i,j;
  for(i=0;i<order.length;i++){for(j=0;j<q.length;j++){if(q[j].name===order[i]){lines.push(q[j].name+": "+q[j].action);break;}}}
  return lines.join("\n");
}
// ── TODO #1 P5 (D11, forks F1–F4 ratified 2026-07-18): hard splits — pure read helpers ───────
// A party member with charSheet.splitLoc={location,sublocation} is on their OWN thread; null/
// absent = with the party (every legacy save, byte-identical). The HERO can never split — the
// hero IS the primary thread (worldState.world.location).
// THE one effective-location derivation — HUD, party chips, geo block, and suggestions all read
// through here (no scattered splitLoc conditionals).
function pcEffectiveLoc(ch){
  if(ch&&ch.splitLoc&&ch.splitLoc.location)return {location:ch.splitLoc.location,sublocation:ch.splitLoc.sublocation||null};
  var w=(typeof worldState!=="undefined"&&worldState)?worldState.world:null;
  return {location:(w&&w.location)||"",sublocation:(w&&w.sublocation)||null};
}
// Living split party members (the dead drop out passively — a corpse is not a thread; their
// last location survives in memory.npcs[name].lastSeenAt).
function partySplitMembers(){
  var out=[];
  if(typeof worldState==="undefined"||!worldState||!worldState.npcs)return out;
  var i;for(i=0;i<worldState.npcs.length;i++){var p=worldState.npcs[i];
    if(p&&p.partyMember&&p.charSheet&&p.charSheet.splitLoc&&p.charSheet.splitLoc.location&&!npcIsDead(p))out.push(p);}
  return out;
}
// Convert a suggested action from 2nd person ("Gather your belongings") to 1st person
// ("Gather my belongings") when it transfers into the input / is sent. Possessives,
// reflexives and contractions convert cleanly; bare "you" is best-effort: object "you"
// (end of clause, or after a preposition/transitive verb) -> "me", otherwise subject -> "I".
function toFirstPerson(s){
  if(!s)return s;
  var out=s
    .replace(/\byou're\b/gi,"I'm").replace(/\byou've\b/gi,"I've")
    .replace(/\byou'll\b/gi,"I'll").replace(/\byou'd\b/gi,"I'd")
    .replace(/\byourselves\b/gi,"ourselves").replace(/\byourself\b/gi,"myself")
    .replace(/\byours\b/gi,"mine").replace(/\byour\b/gi,"my")
    .replace(/\byou\b(?=\s*[.,;:!?]|\s*$)/gi,"me") // object "you" at end of a clause
    .replace(/\b(to|with|at|for|from|of|on|in|into|onto|behind|near|beside|against|toward|towards|upon|before|after|around|let|lets|trust|trusts|see|sees|catch|catches|follow|follows|join|joins|tell|tells|give|gives|show|shows|warn|warns|grab|grabs|face|faces|help|helps|attack|attacks|reach|reaches|bind|binds|drag|drags|pull|pulls|push|pushes|hold|holds|free|frees|save|saves|lead|leads)\s+you\b/gi,function(m){return m.replace(/you$/i,"me");})
    .replace(/\byou\b/gi,"I"); // remaining "you" = subject
  return out.replace(/^([a-z])/,function(m){return m.toUpperCase();});
}
// #88: append terminal punctuation to a suggested action so it reads as a real sentence — and,
// since v1.409, so splitSentences (which keys pause/voice boundaries off terminal punctuation)
// treats a tapped-then-sent suggestion the same as any other player line. Deterministic (applied
// at render, not requested from the model — the model version risks over-punctuating mid-phrase).
// Idempotent: already-punctuated text — including a trailing "…" or a quote/paren closing right
// after the mark — passes through untouched, so re-running it on stored data is always safe.
function punctuateAction(s){
  s=String(s||"").replace(/\s+$/,"");
  if(!s)return s;
  return /[.!?…]["'”’)\]]?$/.test(s)?s:s+".";
}
// ── #30: saved-render POINTERS — the pure list op (engine-tested) ───────────────────────────
// A pointer is {f:filename, t:turn, k:kind} where kind is "renders" (written into the campaign
// folder → RESTORABLE on a later load), "share" (handed to the OS share sheet → the file is in
// Photos, which a web page can never read back) or "download" (browser downloads folder → path
// unknown to us). Only "renders" can ever be restored; the others are an honest record of what
// was saved where. Re-saving the same filename REPLACES its pointer (a re-render of the same
// turn overwrites the same file on disk, so two pointers would be a lie).
function renderPointerAdd(list, ptr, cap) {
  var out = [], i, e;
  if (!ptr || !ptr.f) return (list || []).slice();
  for (i = 0; i < (list || []).length; i++) {
    e = list[i];
    if (!e || !e.f || e.f === ptr.f) continue;      // drop the superseded pointer for this file
    out.push(e);
  }
  out.push({ f: String(ptr.f), t: (typeof ptr.t === "number" ? ptr.t : 0), k: String(ptr.k || "download") });
  cap = cap || 60;
  if (out.length > cap) out = out.slice(out.length - cap);   // oldest fall off the front
  return out;
}
// ── #78 Car Mode: numbered options — the two PURE pieces (engine-tested) ────────────────────
// buildOptionsSpeech renders the spoken menu; parseCarCommand (car-commands.js since #631) recognizes what the driver
// said back over the game's CAR_COMMANDS table (game.js). Both are DOM-free so the headless harness can exercise them.
//
// "Option 1: …" rather than a bare list — the number is the handle the driver speaks back, so it
// has to lead. Each action is punctuated first (#88) so splitSentences gives clean pause
// boundaries between options instead of running them together.
function buildOptionsSpeech(acts) {
  if (!acts || !acts.length) return "";
  var out = [], i, a;
  for (i = 0; i < acts.length; i++) {
    a = String(acts[i] || "").replace(/^\s+|\s+$/g, "");
    if (!a) continue;
    out.push("Option " + (out.length + 1) + ": " + punctuateAction(a));
  }
  return out.join(" ");
}
// #631 (2026-10-14): the spoken Car Mode grammar — CAR_CMD_FILLER, CAR_ORDINALS, parseCarCommand(text, optionCount, table)
// and carHoldDispatch — lives in car-commands.js (portable, loads before this file); the GAME's vocabulary table, CAR_COMMANDS,
// lives in game.js, and the #77 confirm vocabulary (parseConfirmCommand) in car-commands.js too — this file is loaded by
// the satellites, which carry no car grammar, so nothing in it names the grammar.
// #77 Layer-2 confirm vocabulary (parseConfirmCommand) — in car-commands.js since #631, beside the grammar it shares its discipline with.
// bibleCardHTML (TODO #10) — the shared capability-card renderer. Pure: name + bible entry in,
// ── #81 item bible accessors — the classDef()-in-helpers pattern (item_bible.js is pure data) ──
// itemBaseName: the ONE key normalizer for inventory strings. Real saves carry three provenance
// forms, all of which must strip to the TYPE key (TYPE vs INSTANCE is the ruled schema line):
//   "Alchemist's fire x5"                          → "alchemist's fire"   (count)
//   "Skinsaw knife (wrapped, ritual implement)"    → "skinsaw knife"      (parenthetical)
//   "Iron ring — unmarked x6"                      → "iron ring"          (dash clause + count)
//   "Collector's ledger - closed-eye cipher, ..."  → "collector's ledger" (spaced hyphen clause)
// Intra-word hyphens survive ("Trip-wire cord" — the dash cut requires surrounding spaces).
// ── #227 the deep-time age ladder ───────────────────────────────────────────────
// The world's history as a CLOSED, ORDERED ENUM of named rungs, oldest first. Written ONCE at
// campaign start (blueprint field or generated skeleton) and NEVER mutated in play — there is
// deliberately no tag for it, because a ceiling the GM can raise is not a ceiling, and because
// this text rides the CACHED stable half where a mid-campaign write would silently kill every
// prompt-cache hit for the rest of the campaign.
// Pure and total: any junk shape normalizes to [], which is the natural off-state ("" block).
function normalizeDeepTime(raw){
  if(!raw||Object.prototype.toString.call(raw)!=="[object Array]")return [];
  var out=[],i,r,nm;
  for(i=0;i<raw.length&&out.length<DEEP_TIME_RUNGS_CAP;i++){
    r=raw[i];
    if(!r||typeof r!=="object")continue;
    nm=String(r.name==null?"":r.name).trim();
    if(!nm)continue; // a nameless rung cannot be pointed at, so it cannot be a rung
    out.push({name:nm.slice(0,DEEP_TIME_NAME_MAX),
              when:String(r.when==null?"":r.when).trim().slice(0,DEEP_TIME_WHEN_MAX),
              note:String(r.note==null?"":r.note).trim().slice(0,DEEP_TIME_NOTE_MAX)});
  }
  return out;
}

function itemBaseName(nm){
  var s=invStoredParse(String(nm||"")).name;   // trailing count: "… x6" — #599 (b4): the ONE stored grammar (" xN", N ≥ 1, no leading zero), no private strip
  var cut=s.search(/\s+[—–-]\s+/);        // first spaced dash begins the provenance clause
  if(cut>=0)s=s.slice(0,cut);
  s=s.replace(/\s*\(.*\)/,"");           // parenthetical provenance (the capBaseName pattern)
  s=invStoredParse(s).name;               // count that sat before a stripped clause
  return s.toLowerCase().replace(/\s+/g," ").trim();
}
// #492 (playtest v1.1078, 2 of 2 runs): the fourth button's buy rung named the first ware on the list without looking in the
// pack, so it offered the dagger the hero had just bought. ONE picker for both branches (village and adventure): the first
// ware whose base name the hero does not hold (itemBaseName: a count, a provenance note and letter case do not hide an item),
// or null when every ware is held — the rung then steps aside.
function firstWareNotHeld(wares,inventory){
  var held=keyedDict(),i,_he=invEntries(inventory||[]);/* #599 (b4): read through the module */for(i=0;i<_he.length;i++)held[itemBaseName(_he[i].name)]=true;
  for(i=0;i<(wares||[]).length;i++)if(wares[i]&&!held[itemBaseName(wares[i].item)])return wares[i];
  return null;
}
// ── #157: the inventory category registry — ONE ordered list (Sol's spec §3.1) ─────────────
// Array position IS the display priority; the classifier, editor, renderers, validation, and
// tests all consume this registry. Never store separate numeric ranks that could disagree.
var INVENTORY_CATEGORY_REGISTRY=[
  {id:"weapon",     label:"Weapons"},
  {id:"armor",      label:"Armor"},
  {id:"jewelry",    label:"Jewelry"},/* #607 (owner ask 2026-10-09): rings, amulets, bracelets, signets — their own section, after Armor */
  {id:"quest",      label:"Quest"},
  {id:"consumable", label:"Consumables"},
  {id:"tool",       label:"Tools"},
  {id:"treasure",   label:"Treasure"},
  {id:"mundane",    label:"Mundane"}
];
function _invCatValid(id){var i;for(i=0;i<INVENTORY_CATEGORY_REGISTRY.length;i++){if(INVENTORY_CATEGORY_REGISTRY[i].id===id)return true;}return false;}
/* #607: the ids in registry order — the ONE derivation the ITEM_DEF doc line and parse (tag_table.js), the define prompt (api.js),
   the bible editor's dropdown, sort order and file header, and the run-tests bible contract all read. A new category is one
   registry entry; a hand copy of this list anywhere is the rot class #607 closed (five copies had drifted apart). */
function invCategoryIds(){return INVENTORY_CATEGORY_REGISTRY.map(function(c){return c.id;});}
// The display-membership set for an entry: a VALID inventoryCategories array wins; a legacy
// entry (no array) derives [category]; invalid metadata (empty array, unknown id, category
// missing from the array's implied membership) returns null — the caller files the row under
// Unclassified and the defect stays VISIBLE, never silently repaired (Sol §3.4, spec step 3).
var _invCatWarned=keyedDict();
function itemInvCategories(entry){
  if(!entry)return null;
  var arr=entry.inventoryCategories;
  if(arr===undefined)return _invCatValid(entry.category)?[entry.category]:null;
  if(!(arr instanceof Array)||!arr.length)return null;
  var seen=keyedDict(),i;
  for(i=0;i<arr.length;i++){if(!_invCatValid(arr[i])||seen[arr[i]])return null;seen[arr[i]]=1;}
  return arr;
}
/* #599 (d) §3.5 — THE EQUIPPED MARK, one renderer for the panel and the sheet: a small ◆ in the accent colour before the
   name (index.html .inv-eqp), the name itself lifted to the brighter tone through the row's .eqp class while unequipped rows
   keep --t1; the word lives only in the tooltip and the screen-reader text (no pill, no border, no new colour). Pure. */
var INV_EQUIPPED_GLYPH="◆",INV_EQUIPPED_WORD="Equipped";
function invEquippedMarkHtml(){return '<span class="inv-eqp" role="img" aria-label="'+INV_EQUIPPED_WORD.toLowerCase()+'" title="'+INV_EQUIPPED_WORD+'">'+INV_EQUIPPED_GLYPH+'</span> ';}
/* owner's call 2026-10-10 (seen on the sheet): the small word stays AFTER the name too — "◆ Chainmail (equipped)" in the dim small
   text the old "· worn" used — so the mark reads at a glance without the tooltip. The same ONE renderer serves both shells. */
function invEquippedTailHtml(){return ' <span class="inv-eqp-word" aria-hidden="true">('+INV_EQUIPPED_WORD.toLowerCase()+')</span>';}
// ── #157: exact alias index (Sol §3.6 — never substring, never stemming, never inference) ──
// One collision-checked map alias→canonical over the static bible + campaign overlay. Cached;
// the memo key is the two stores' entry counts (overlay entries are write-once, the static
// bible changes only on deploy, so counts identify the state). A collision — an alias shadowing
// a LIVE key, or two entries claiming one alias — warns loudly ONCE and EXCLUDES that alias, so
// runtime resolution is never decided by object order: the ambiguous name simply stays
// unresolved and surfaces as Unclassified.
var _itemAliasMemo=null,_itemAliasMemoKey="";
function _itemAliasIndex(){
  var stat=(typeof ITEM_BIBLE!=="undefined")?ITEM_BIBLE:{};
  var ov=(typeof worldState!=="undefined"&&worldState&&worldState.itemBible)||{};
  var mk=Object.keys(stat).length+"|"+Object.keys(ov).length;
  if(_itemAliasMemo&&_itemAliasMemoKey===mk)return _itemAliasMemo;
  var idx=keyedDict(),dead=keyedDict(),k,i;
  function claim(alias,canon){
    var a=itemBaseName(alias);
    if(!a)return;
    if(ownValue(stat,a)||ownValue(ov,a)){if(!_invCatWarned["ak:"+a]){_invCatWarned["ak:"+a]=1;if(typeof console!=="undefined")console.warn("[items] alias '"+a+"' (on '"+canon+"') shadows a LIVE item key — alias ignored; an exact key always wins (#157)");}dead[a]=1;return;}
    if(idx[a]&&idx[a]!==canon){if(!_invCatWarned["ad:"+a]){_invCatWarned["ad:"+a]=1;if(typeof console!=="undefined")console.warn("[items] alias '"+a+"' claimed by BOTH '"+idx[a]+"' and '"+canon+"' — ambiguous, resolves to neither (#157)");}dead[a]=1;return;}
    idx[a]=canon;
  }
  for(k in stat){var sa=stat[k].aliases||[];for(i=0;i<sa.length;i++)claim(sa[i],k);}
  for(k in ov){var oa=ov[k].aliases||[];for(i=0;i<oa.length;i++)claim(oa[i],k);}
  for(k in dead)delete idx[k];
  _itemAliasMemo=idx;_itemAliasMemoKey=mk;
  return idx;
}
// The ONE item lookup — tooltip, viewer, grouping, and GM injection all read through here. The
// emergent per-campaign overlay (worldState.itemBible — player-CONFIRMED [ITEM_DEF:] proposals,
// never raw model output) wins over the static base, so an accepted correction is
// authoritative. #157: an exact-alias hop runs only after BOTH exact-key probes miss — canonical
// resolution, never a UI-only second classifier (Sol §4).
// #294 (field 2026-08-31, the t2412 Karzoug's-ring defect): decide what one key SERVES when
// both stores hold it. An effect-bearing overlay wins WHOLESALE (#157 precedence, unchanged).
// But a CLASSIFICATION-ONLY overlay stub (effect "N/A") must not shadow real base canon —
// that shape left the ring permanently descriptionless (no tooltip, no injection, and #285
// rightly refuses Define on overlay entries, so there was no player exit either). Canon
// fields fall through to the base; the overlay keeps its display classification.
function _itemServe(ov,base){
  if(ov&&base&&ov.effect==="N/A"&&base.effect&&base.effect!=="N/A"){
    var m=ownAssign({},base);
    if(ov.category)m.category=ov.category;
    if(ov.inventoryCategories)m.inventoryCategories=ov.inventoryCategories;
    return m;
  }
  return ov||base||null;
}
// #303: a bible `value` ("50 gp", "1,200 gp") → number; null for N/A or anything unparseable.
// #309 (the #297 rule generalised for every name router): does `hay` mention `needle` as a NAME?
// Word-boundaried, case-insensitive, and a possessive right after the name is a DIFFERENT thing —
// "Nolan Grimtide's raider" is not Nolan Grimtide. Epithets still match ("Kresh the Tall" ⊃ Kresh).
// #300: the companions who can actually intervene — living, in the party, and NOT split away.
/* #877 (owner 2026-12-14: "companions were not listed in the combat panel, and the GM gave them no actions"). WHO FIGHTS BESIDE THE
   PLAYER. Two readers, two lists over one source (`presentCompanions`: living, with a sheet, not split away). A member at 0 HP who
   is not dead is `down`.
   combatAllies(): what the PANEL shows, from the seat of the character on screen: every such companion less the one being played;
   with the spotlight on a companion, the hero is one of them. It reads the spotlight through activePlayer(), as every panel does.
   combatCompanions(): what the GM is TOLD (review of 7511a00b): the spotlight is a display pointer and never reaches the prompt
   (MP-P2), so this list never reads it; the hero is never on it; a character another player plays (isPC) is left out, because
   that player says what it does. */
/* The names of a sheet's conditions, for the panel alone (owner 2026-12-15): the GM reads them on the party sheets. */
function combatAllyConditions(s){return ((s&&Array.isArray(s.conditions)&&s.conditions)||[]).map(function(c){return String((c&&typeof c==="object"?c.name:c)||"").trim();}).filter(Boolean);}
function combatAllyRow(name,s){var hp=Number(s&&s.hp)||0,mx=Number(s&&s.maxHp)||0;return {name:String(name||""),hp:hp,maxHp:mx,down:hp<=0};}
function combatCompanions(){
  var out=[],list=presentCompanions(),i;
  for(i=0;i<list.length;i++)if(!list[i].isPC)out.push(combatAllyRow(list[i].name,list[i].charSheet));
  return out;
}
function combatAllies(){
  var out=[],pc=activePlayer(),hero=(typeof worldState!=="undefined"&&worldState)?worldState.character:null,list=presentCompanions(),i;
  if(hero&&pc&&pc!==hero)out.push(combatAllyRow(hero.name,hero));
  for(i=0;i<list.length;i++)if(list[i].charSheet!==pc)out.push(combatAllyRow(list[i].name,list[i].charSheet));
  for(i=0;i<out.length;i++){var cs=combatAllyConditions(out[i].name===(hero&&hero.name)?hero:(wsNpcByName(out[i].name)||{}).charSheet);if(cs.length)out[i].conditions=cs;}
  return out;
}
/* The line the COMBAT ACTIVE block carries under its enemies (api.js; the volatile half). "" with no companion the GM acts for, so a
   hero alone keeps the block byte for byte. The GM is told companions act in the PARTY MEMBER SHEETS header, a long way above the block it
   reads during a fight; this puts their names and health where the enemies' are. */
function combatAlliesLine(){
  var a=combatCompanions(),i,parts=[];if(!a.length)return "";
  for(i=0;i<a.length;i++)parts.push(a[i].name+" ("+(a[i].down?"down, ":"")+"HP "+a[i].hp+"/"+a[i].maxHp+")");
  return "Fighting beside the player: "+parts.join(", ")+" \u2014 each one still standing ACTS every round, in character, from their own sheet under PARTY MEMBER SHEETS: in the reply that narrates a round, say what each does and file what it changes ([ENEMY_HP:], the COMPANION_* tags). You decide what each does, but an order wins: when the player's message tells one of them what to do, that one does exactly that this round, and the others act on their own."
    +((typeof playerRollsDice!=="undefined"&&playerRollsDice)?" A reply that is only a [CHECK:] request narrates no one: they act in your reply to the roll.":"")+"\n";
}
/* The combat panel's rows for them (ui-panels.js updateCombat paints this under the player row): the foes' own row markup, the
   name as text, a member at 0 HP dimmed with no bar. PARTY_MAX bounds the list at three. Conditions stand beside the
   health, and a row opens its companion's sheet (combatAlliesWire, ui-panels.js): owner 2026-12-15. */
function combatAllyRowsHtml(allies){
  var h="",i;
  for(i=0;i<(allies||[]).length;i++){var a=allies[i],who=" data-ally='"+escHtml(a.name)+"'",btn=" role='button' tabindex='0'",cl=(a.conditions||[]).join(", "),cond=cl?"<span class='ccond' title='"+escHtml(cl)+"'>"+escHtml(cl)+"</span>":"";
    if(a.down)h+="<div class='crow' style='opacity:.45'"+who+"><span class='cname al'"+btn+">"+escHtml(a.name)+"</span><span class='hpt' style='width:auto'>down</span>"+cond+"</div>";
    else h+="<div class='crow'"+who+"><span class='cname al'"+btn+" title='"+escHtml(a.name)+" \u2014 fighting beside you'>"+escHtml(a.name)+"</span><div class='hbw'><div class='hb ab' style='width:"+Math.max(0,Math.min(100,Math.round((a.hp/(a.maxHp||a.hp||1))*100)))+"%'></div></div><span class='hpt'>"+a.hp+"/"+(a.maxHp||a.hp)+"</span>"+cond+"</div>";}
  return h;
}
function presentCompanions(){var a=(typeof livingPartyCompanions==="function")?livingPartyCompanions():[];return a.filter(function(n){return !(n.charSheet&&n.charSheet.splitLoc&&n.charSheet.splitLoc.location);});}

/* Ending prose belongs to the addressed hero; its portable record must name that same person on every witness's sheet. */
function endingWordChar(c){return !!c&&!/[\s\u0000-\u002f\u003a-\u0040\u005b-\u0060\u007b-\u00bf\u0609-\u060d\u061b\u061d-\u061f\u066a-\u066d\u0964-\u0965\u2000-\u200b\u200e-\u206f\u2e00-\u2e7f\u3000-\u303f\uff00-\uff65]/.test(c);}
function endingHasToken(text,word){var t=String(text||""),w=String(word||""),i=-1;if(!w)return false;while((i=t.indexOf(w,i+1))>=0)if(!endingWordChar(t.charAt(i-1))&&!endingWordChar(t.charAt(i+w.length)))return true;return false;}
var ENDING_NAME_TITLES={the:1,a:1,an:1,mr:1,mrs:1,ms:1,miss:1,dr:1,st:1,sir:1,ser:1,lady:1,lord:1,dame:1,master:1,mistress:1,captain:1,father:1,mother:1,brother:1,sister:1,king:1,queen:1,prince:1,princess:1};
function endingNameToken(who){var name=String(who||"").trim(),i=0,start,w;while(i<name.length){while(i<name.length&&!endingWordChar(name.charAt(i)))i++;start=i;while(i<name.length&&endingWordChar(name.charAt(i)))i++;w=name.slice(start,i);if(w&&ENDING_NAME_TITLES[w.toLowerCase()]!==1)return w;}return name;}
function textNamesPerson(text,who,people){var w=String(who||"").trim(),first=endingNameToken(w),i,other;if(!w)return false;if(w!==first&&endingHasToken(text,w))return true;if(!first||!endingHasToken(text,first))return false;for(i=0;i<(people||[]).length;i++){other=String(people[i]||"").trim();if(other!==w&&endingNameToken(other)===first&&endingHasToken(text,other))return false;}return true;}
function endingPeople(ws){var out=[],i;if(ws&&ws.character&&ws.character.name)out.push(ws.character.name);for(i=0;i<((ws&&ws.npcs)||[]).length;i++)if(ws.npcs[i]&&ws.npcs[i].name)out.push(ws.npcs[i].name);return out;}
function endingMomentText(who,text,people){var t=String(text==null?"":text).trim(),w=String(who||"").trim(),prefix=w+"'s ending: ";if(!w||!t||t.indexOf(prefix)===0)return t;return textNamesPerson(t,w,people)?t:prefix+t;}
function endingMomentBody(m){var t=String((m&&m.text)||""),prefix=String((m&&m.who)||"").trim()+"'s ending: ";return m&&m.kind==="ending"&&t.indexOf(prefix)===0?t.slice(prefix.length):t;}
function healEndingMoments(ws,mem){if(!ws)return 0;var sheets=[ws.character],people=endingPeople(ws),count=0,i;for(i=0;i<(ws.npcs||[]).length;i++)if(ws.npcs[i]&&ws.npcs[i].charSheet)sheets.push(ws.npcs[i].charSheet);function heal(list){if(!Array.isArray(list))return;for(var j=0;j<list.length;j++){var m=list[j];if(!m||m.kind!=="ending"||!m.who||typeof m.text!=="string")continue;var t=endingMomentText(m.who,m.text,people);if(t!==m.text){m.text=t;count++;}}}for(i=0;i<sheets.length;i++)if(sheets[i])heal(sheets[i].coreMemories);if(mem&&mem.archive)heal(mem.archive.coreMemories);return count;}
var ENDING_WRAPPERS=[["**","**"],["__","__"],["*","*"],["_","_"],["\x60","\x60"],["[","]"],["(",")"],["<",">"],["\"","\""],["'","'"],["\u201c","\u201d"],["\u2018","\u2019"]];
function endingStripWrappers(text){var s=String(text||"").trim(),pairs=ENDING_WRAPPERS,i,changed=true;while(changed){changed=false;for(i=0;i<pairs.length;i++){var a=pairs[i][0],b=pairs[i][1];if(s.length>=a.length+b.length&&s.slice(0,a.length)===a&&s.slice(-b.length)===b){s=s.slice(a.length,-b.length).trim();changed=true;break;}}}return s;}
function endingRecordComplete(text){return /[.!?\u037e\u061f\u0964\u0965\u104a\u104b\u1362\u3002\uff01\uff1f]["'\u201d\u2019)\]]*$/.test(String(text||"").trim());}
function endingRuleLine(text){return /^[\s\-\u2014\u2013*_=#\x60]*$/.test(String(text||""));}
function endingRecordLine(line){
  var s=endingStripWrappers(line),stack=[],i,p,found;
  s=endingStripWrappers(s.replace(/^(?:(?:#{1,6}|>)\s*|[-+*]\s+|\d+[.)]\s*)/,""));
  while(s.slice(0,6)!=="RECORD"){
    found=false;
    for(i=0;i<ENDING_WRAPPERS.length;i++){p=ENDING_WRAPPERS[i];if(s.slice(0,p[0].length)===p[0]){stack.push(p[1]);s=s.slice(p[0].length).trim();found=true;break;}}
    if(!found)return null;
  }
  if(endingWordChar(s.charAt(6)))return null;
  s=s.slice(6).trim();
  while(stack.length){p=stack.pop();if(s.slice(0,p.length)!==p)s=s.replace(/^[:\uff1a=\-\u2014\u2013.,;!?\/|]\s*/,"");if(s.slice(0,p.length)!==p)return null;s=s.slice(p.length).trim();}
  s=s.replace(/^\([^)]*\)(?=\s*[:\uff1a=\-\u2014\u2013])\s*/,"").replace(/^(?:LINE\s*)?[:\uff1a=\-\u2014\u2013.,;!?\/|]?\s*/,"");
  return endingStripWrappers(s);
}
function denouementSplit(text){var lines=String(text==null?"":text).replace(/\r\n?/g,"\n").split("\n"),prose=[],record="",i,j,r;for(i=0;i<lines.length;i++){r=endingRecordLine(lines[i]);if(r===null){prose.push(lines[i]);continue;}if(!r){j=i+1;while(j<lines.length&&endingRuleLine(lines[j]))j++;if(j<lines.length&&endingRecordLine(lines[j])===null&&!/^\s*(?:THE END|\*The End\.\*)\s*$/.test(lines[j])){r=lines[j].trim();i=j;while(i+1<lines.length&&lines[i+1].trim()&&!endingRecordComplete(r)&&endingRecordLine(lines[i+1])===null&&!/^\s*THE END\s*$/.test(lines[i+1]))r+=" "+lines[++i].trim();}}if(r)record=endingStripWrappers(r);}while(prose.length&&endingRuleLine(prose[prose.length-1]))prose.pop();while(prose.length&&endingRuleLine(prose[0]))prose.shift();return {prose:prose.join("\n").replace(/\n(?:[ \t]*\n){2,}/g,"\n\n").trim(),record:record};}

// #325 (owner ruling 2026-09-03): when the authored spine's LAST act closes, the ending is OFFERED,
// never forced — a modal decides, "play on" snoozes it. Pure. (#364 moved the offer to the File menu
// and the quest journal; audit E16 deleted the orphaned endingOfferText copy of its wording.)
function endingChoiceFromText(t){return /\bwrite the ending\b/i.test(String(t||""));}
function spineTold(){var sk=(typeof worldState!=="undefined"&&worldState)?worldState.skeleton:null,acts=sk&&sk.acts;if(!acts||!acts.length)return false;var i;for(i=0;i<acts.length;i++)if(!acts[i]||acts[i].status!=="completed")return false;return true;}
function endingOffered(){
  if(typeof worldState==="undefined"||!worldState||campaignEnded())return false;var sc=worldState.spineComplete;
  /* #325b: a save whose last act closed before v1.800 carries no stamp — derive it from the skeleton and backfill (the lazy-stamp precedent) */
  if(!sc&&spineTold()){var _acts=worldState.skeleton.acts,_last=_acts[_acts.length-1];sc=worldState.spineComplete={turn:_last.completedTurn||worldState.turn,act:_last.title||"",backfilled:true};}
  if(!sc)return false;if(typeof sc.snoozedUntil==="number"&&worldState.turn<sc.snoozedUntil)return false;return true;}
// #364 (owner call 2026-09-07): the ending offer leaves the fourth button for the File menu, and the
// session bar carries the signal the button used to — "Campaign Complete" in place of the act.
// Pure over state. membarActLabel → {text,done}; endingMenuVisible ignores the snooze (a menu is
// not a nag) and hides once the campaign has ended.
function membarActLabel(){var ws=(typeof worldState!=="undefined")?worldState:null;if(!ws)return null;
  if(campaignEnded()||ws.spineComplete||spineTold())return {text:"Campaign Complete",done:true};
  var sk=ws.skeleton,i;if(sk&&sk.acts){for(i=0;i<sk.acts.length;i++){if(sk.acts[i].status==="active"){return {text:actLabel(i+1,sk.acts[i].title),done:false};/* #376 */}}}
  return null;}
// #366: THE coda predicate — the authored spine is told (or stamped), no act is active, the campaign
// is open. One derived truth with several consumers (the post-spine PACING line, the XP meter, and
// any future consequence detector that must stay quiet during an earned rest). Pure over state.
function codaState(){var ws=(typeof worldState!=="undefined")?worldState:null;if(!ws||campaignEnded())return false;
  if(!(ws.spineComplete||spineTold()))return false;var sk=ws.skeleton,i;if(sk&&sk.acts)for(i=0;i<sk.acts.length;i++)if(sk.acts[i]&&sk.acts[i].status==="active")return false;return true;}
function endingMenuVisible(){return !!(typeof worldState!=="undefined"&&worldState&&!campaignEnded()&&(worldState.spineComplete||spineTold()));}
function campaignEnded(){return !!(typeof worldState!=="undefined"&&worldState&&worldState.ended);}
// #300: the only two moves a downed hero has — the engine authors these buttons, no model call.
// #301: the two moves after Death has answered — engine buttons, no model call; typed text routes to one.
function deathChoiceButtons(){return ["Walk back to camp with Death","Go onward"];}
function deathChoiceFromText(t){var s=String(t||"").toLowerCase();if(/\bback\b|\bcamp\b|\breturn\b|\bwake\b/.test(s))return "back";if(/\bonward\b|\bgo on\b|\bforward\b|\bbeyond\b|\bfollow\b/.test(s))return "onward";return null;}
function downedChoices(){return ["Struggle — fight for consciousness, crawl, cling to life","Yield — let go and trust whoever finds you"];}
// #300: Rest heals. A long rest restores the hero and every living companion to full (the one heal
// site for both paths — button and [REST:long]); a short rest rolls ONE hit die + CON, never past max.
// csXpMeter — ONE XP-meter computation for every sheet host. C6 ran the curve to 20 but the
// displays kept the pre-bible lvl>=10 ceiling, so a Level 10 sheet claimed "Max level" with a
// full bar while the engine would happily ding 11 at the next gate (the Ammut t1431 report).
// "Max level" now means the END of the curve; the bar is progress within the current band.
function csXpMeter(xp,lvl,coda){
  var X=classXpLevels(),next=lvl<X.length?X[lvl]:null,prev=X[lvl-1]||0;
  if(coda&&!(next!==null&&xp>=next))return {lbl:xp+" XP",tail:"The story is what advances now",pct:next===null?100:Math.max(0,Math.min(100,Math.round(((xp-prev)/Math.max(1,next-prev))*100))),coda:true};/* #366: post-spine, the act and boss paymasters cannot fire — say so instead of "0.3% to Lv 18" (an earned level still lands at camp, #349) */
  var pct=next===null?100:Math.max(0,Math.min(100,Math.round(((xp-prev)/Math.max(1,next-prev))*100)));// low clamp: xp below the level floor rendered width:-N% — invalid CSS, dropped, div defaulted to FULL (the Morwen full-bar lie)
  if(next!==null&&xp>=next)return {lbl:xp+" / "+next+" XP",tail:"Lv "+(lvl+1)+" ready \u2014 rest to claim",pct:100};/* #349: the level is earned, the camp lands it */
  return {lbl:next===null?xp+" XP":xp+" / "+next+" XP",tail:next===null?"Max level":"Next: Lv "+(lvl+1),pct:pct};
}
function restHealFull(){var c=worldState&&worldState.character;if(!c)return 0;var n=0;if(typeof c.maxHp==="number"&&c.hp<c.maxHp){c.hp=c.maxHp;n++;}var party=(typeof livingPartyCompanions==="function")?livingPartyCompanions():[],i;for(i=0;i<party.length;i++){var cs=party[i].charSheet;if(cs&&typeof cs.maxHp==="number"&&cs.hp<cs.maxHp){cs.hp=cs.maxHp;n++;}}return n;}
function restShortHeal(){var c=worldState&&worldState.character;if(!c||typeof c.maxHp!=="number")return 0;if(c.hp>=c.maxHp)return 0;var d=(typeof classDef==="function"&&classDef(c.cls)&&classDef(c.cls).hd)||8;var mod=c.stats?Math.floor(((c.stats.CON||10)-10)/2):0;/* #349 fix: smod() returns a STRING ("+2") — "1"+"+2" concatenated and Math.max turned it NaN, so every [REST:short] since #300 set hp to NaN */var n=Math.max(1,Math.floor(Math.random()*d)+1+mod);n=Math.min(n,c.maxHp-c.hp);c.hp+=n;return n;}
function nameContains(hay,needle){
  var h=String(hay==null?"":hay).toLowerCase(),n=String(needle==null?"":needle).toLowerCase().trim();
  if(!h||!n)return false;
  var from=0,i;
  while((i=h.indexOf(n,from))>=0){
    var before=i>0?h.charAt(i-1):" ",after=h.charAt(i+n.length);
    var bOk=!/[a-z0-9]/.test(before),aOk=!after||!/[a-z0-9]/.test(after);
    var poss=(after==="'"||after==="\u2019")&&/^s?\b/.test(h.slice(i+n.length+1));
    if(bOk&&aOk&&!poss)return true;
    from=i+1;
  }
  return false;
}
/* #598 (owner ruling 2026-10-03, "under the hood, everything should be expressed as copper"): ONE unit — COPPER. Every price
   is parsed ONCE where it is filed (a ware, a want, the bible value through its cache) into whole copper per unit; the purse
   (character.coin) holds copper; arithmetic is integer subtraction; gold and silver are DISPLAY (fmtCoin). 1 gp = 10 sp =
   100 cp; 1 pp = 10 gp. parseCoin(str) → {cp: the whole price in copper, unit: the first unit word's key or null, per,
   unitCp: copper for ONE unit}, or null when there is no number at all ("N/A", "beyond price"). A price is the SUM of its
   unit terms ("1 gp 5 sp" = 150); a bare number is gold; a BUNDLE prices one of N — "1 gp per 20", "for 20", "20 for 1 gp",
   "per dozen", "a dozen" — and "each" prices one. `lead` reads a [GOLD:] body by its LEADING signed number and only the
   unit written right after it ("-2 (2 sp change)" is -200). Pure. (#481 D5 wrote the one parser; #598 made it copper.) */
var COIN_UNIT_CP={gp:100,gold:100,sp:10,silver:10,cp:1,copper:1,pp:1000,platinum:1000};
var COIN_UNIT_KEY={gp:"gp",gold:"gp",sp:"sp",silver:"sp",cp:"cp",copper:"cp",pp:"pp",platinum:"pp"};
function parseCoin(str,lead){
  var s=String(str==null?"":str).toLowerCase().replace(/(\d),(?=\d{3}(?!\d))/g,"$1");
  var re=/([+-]?\d+(?:\.\d+)?)(?:\s*(gp|sp|cp|pp|gold|silver|copper|platinum)s?(?![a-z])(?:\s+(?:pieces?|coins?)(?![a-z]))?)?/g,m,terms=[],first=null;
  if(lead){if(!/^\s*[+-]?\d/.test(s))return null;var lm=re.exec(s),lv=parseFloat(lm[1]),lcp=Math.round(lv*(lm[2]?COIN_UNIT_CP[lm[2]]:100));return {cp:lcp,unit:lm[2]?COIN_UNIT_KEY[lm[2]]:null,per:1,unitCp:lcp};}
  while((m=re.exec(s))){if(!first)first=m;if(m[2])terms.push(m);}
  if(!first)return null;
  var cp=0,unit=null,end,i;
  if(terms.length){for(i=0;i<terms.length;i++)cp+=Math.abs(parseFloat(terms[i][1]))*COIN_UNIT_CP[terms[i][2]];unit=COIN_UNIT_KEY[terms[0][2]];end=terms[terms.length-1].index+terms[terms.length-1][0].length;}
  else{cp=Math.abs(parseFloat(first[1]))*100;end=first.index+first[0].length;}
  cp=Math.round(cp);
  var per=1,pm=s.slice(end).match(/^\s*(?:per|for|\/|a)\s*(\d+|dozen)(?![\d.])/);
  if(pm)per=pm[1]==="dozen"?12:Math.max(1,parseInt(pm[1],10));
  else if(terms.length){var bm=s.slice(0,terms[0].index).match(/(\d+)\s+for\s*$/);if(bm)per=Math.max(1,parseInt(bm[1],10));}/* "20 for 1 gp" */
  return {cp:cp,unit:unit,per:per,unitCp:Math.round(cp/per)};
}
/* #598: copper → the player's words. Whole gold reads exactly as before ("12 gp"); below that the smaller coins follow
   ("12 gp 5 sp", "25 cp"); zero is "0 gp"; a negative keeps its sign. The ONE formatter: HUD, sheets, prompt, counter, receipts. */
function fmtCoin(cp){
  cp=Math.round(Number(cp)||0);var neg=cp<0,a=Math.abs(cp),g=Math.floor(a/100),s=Math.floor((a%100)/10),c=a%10,p=[];
  if(g)p.push(g+" gp");if(s)p.push(s+" sp");if(c)p.push(c+" cp");if(!p.length)p.push("0 gp");
  return (neg?"-":"")+p.join(" ");
}
/* #598: a [GOLD:] tag as the purse reads it — the leading signed number in the unit written after it (none = gold), in
   copper. The GM writes the coin it narrated ([GOLD:-5 sp], [GOLD:-3 coppers], [GOLD:+2]); nothing is refused for its unit. */
function goldTagParse(tag){
  var raw=String(tag==null?"":tag),body=raw.replace(/^\s*\[GOLD:/i,"").replace(/\]\s*$/,""),c=parseCoin(body,true);
  return c?{ok:true,raw:raw,unit:c.unit,cp:c.cp}:{ok:false,raw:raw,unit:null,cp:0};
}
/* ── #638 (Thursday review 2026-10-15): the coin the GM NARRATES against the coin it TAGGED — a READ-ONLY post-turn detector.
   Twice in 31 turns the prose and the [GOLD:] tags disagreed ("twenty silver pieces, six worn gold coins" landed +6 gp and
   +1 gp 4 sp; "twelve stamped coins of city silver and copper" landed +12 gp) and the player saw only the landed line.
   coinNarrationCheck(clean, raw) reads the CLEAN prose (tags stripped, so a tag body never counts as prose) for the amounts it
   names under a deliberately narrow grammar — a number (digits, or the number words below; compounds like "forty-five", "two
   hundred and fifty", "a hundred"), then at most four plain words (never a preposition or a conjunction: "twelve men in silver
   cloaks" is no amount), then a coin unit (gold / silver / copper, gp / sp / cp, crowns), the unit followed by nothing
   word-like or by a function word (so "three gold rings" and "the gold light" are no amounts), never inside a quoted span (a
   spoken price is an offer, not a transfer) — and compares them, in copper, with the reply's [GOLD:] tags: every prose amount
   must equal a tag or a tag sum (the gains, the losses, or all), or the prose total must. When the reply carries NO [GOLD:]
   tag, only a sentence with a TRANSFER verb counts ("you scoop forty-five gold" fires; "the ring costs forty gold" is silent).
   Returns null, or {prose:[cp], tags:[signed cp], line} — the toast's one line. Pure; it moves nothing and writes nothing;
   false negatives are accepted on purpose (it measures the class first — #638 (a); a note to the GM is the row's option (b)). */
var COIN_WORD_NUM={a:1,an:1,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90,hundred:100,thousand:1000};
var COIN_UNIT_WORD={gp:100,gold:100,crown:100,crowns:100,sp:10,silver:10,silvers:10,cp:1,copper:1,coppers:1};
var _COIN_WORDS="one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand";
var COIN_NARRATION_RE=new RegExp("(?:^|[^a-z0-9,.])((?:\\d{1,3}(?:,\\d{3})+|\\d+|(?:a|an|"+_COIN_WORDS+")(?:(?:[-\\s]+|\\s+and\\s+)(?:"+_COIN_WORDS+"))*))"
  +"((?:\\s+(?!(?:gold|silver|silvers|copper|coppers|crowns?|gp|sp|cp|with|in|for|to|at|by|from|into|on|under|over|and|or|but|that|who|which|as|than|the|a|an)\\b)[a-z'’-]+){0,4})"
  +"\\s+(gp|sp|cp|gold|silver|silvers|copper|coppers|crowns?)(?:\\s+(?:pieces?|coins?|crowns?|bits?))?"
  +"(?=\\s*(?:$|[^a-z\\s])|\\s+(?:and|or|to|for|into|from|in|at|on|onto|over|with|each|apiece|more|back|out|down|up|away|total|altogether|worth|of|per|a|an|the|his|her|their|your|my|its|that|which|as|when|while|before|after|than|is|are|was|were|went|go|goes|had|has|have|he|she|they|you|it|we|i)\\b)","g");
var COIN_TRANSFER_RE=/\b(?:pay|pays|paid|paying|hand|hands|handed|handing|give|gives|gave|giving|toss|tosses|tossed|flick|flicks|flicked|count|counts|counted|counting|pocket|pockets|pocketed|scoop|scoops|scooped|loot|loots|looted|collect|collects|collected|find|finds|found|take|takes|took|taking|receive|receives|received|earn|earns|earned|spend|spends|spent|buy|buys|bought|sell|sells|sold|drop|drops|dropped|slide|slides|slid|press|presses|pressed|yield|yields|yielded|gain|gains|gained|win|wins|won|steal|steals|stole|stolen|lift|lifts|lifted|share|shares|shared|split|splits|divide|divides|divided|pour|pours|poured|tip|tips|tipped)\b/;
function coinWordsValue(s){
  var t=String(s||"").toLowerCase().replace(/,/g,"");if(/^\d+$/.test(t))return parseInt(t,10);
  var ws=t.split(/[-\s]+/),total=0,cur=0,i,w;
  for(i=0;i<ws.length;i++){w=ws[i];if(!w||w==="and")continue;if(w==="hundred"){cur=(cur||1)*100;continue;}if(w==="thousand"){total+=(cur||1)*1000;cur=0;continue;}if(COIN_WORD_NUM[w]===undefined)return 0;cur+=COIN_WORD_NUM[w];}
  return total+cur;
}
/* the amounts a prose passage names: [{cp, text, at}] — text as written in its own unit ("20 sp"), for the toast */
/* audit 2026-11-19, C12: the scan is bounded. The amount pattern backtracks on a long run of number words (3.7 s on 64 KB of
   "twenty twenty …"), and it runs on every reply. No narration is this long; a reply that is, is not scanned at all, and
   that is said — scanning only its head would set amounts from part of the prose against tags from all of it (the
   review of the first build got a false "narrated 3 gp, tagged +5 gp" that way). */
var COIN_NARRATION_SCAN_MAX=16000;
function coinNarrationAmounts(clean){
  clean=String(clean==null?"":clean);
  if(clean.length>COIN_NARRATION_SCAN_MAX){if(typeof console!=="undefined")console.info("[coin] the reply is "+clean.length+" characters; replies past "+COIN_NARRATION_SCAN_MAX+" are not scanned for coin amounts (audit C12)");return {amounts:[],text:"",cut:true};}
  var s=String(clean==null?"":clean).toLowerCase().replace(/"[^"\n]*"/g,function(m){return new Array(m.length+1).join(" ");}).replace(/\u201c[^\u201d\n]*\u201d/g,function(m){return new Array(m.length+1).join(" ");});
  var out=[],m,re=new RegExp(COIN_NARRATION_RE.source,"g");
  while((m=re.exec(s))){var n=coinWordsValue(m[1]),u=COIN_UNIT_WORD[m[3]];if(!n||!u)continue;var key=u===100?"gp":u===10?"sp":"cp";out.push({cp:n*u,text:n+" "+key,at:m.index+m[0].length-m[0].replace(/^[^a-z0-9]/,"").length});}
  return {amounts:out,text:s};
}
function coinNarrationCheck(clean,raw){
  var P=coinNarrationAmounts(clean),amts=P.amounts;if(!amts.length)return null;
  var tags=[],tm=String(raw==null?"":raw).match(/\[GOLD:[^\]]*\]/g)||[],i,g;
  for(i=0;i<tm.length;i++){g=goldTagParse(tm[i]);if(g.ok)tags.push(g.cp);}
  var absT=[],gains=0,losses=0,net=0;for(i=0;i<tags.length;i++){absT.push(Math.abs(tags[i]));if(tags[i]>0)gains+=tags[i];else losses-=tags[i];net+=tags[i];}
  var sums=[gains,losses,Math.abs(net)],total=0,ok=true,p;
  for(i=0;i<amts.length;i++){p=amts[i].cp;total+=p;if(absT.indexOf(p)<0&&sums.indexOf(p)<0)ok=false;}
  if(tags.length&&(ok||sums.indexOf(total)>=0))return null;
  if(!tags.length){/* no tag at all: a transfer sentence is the only evidence the coin should have moved */
    var moved=false;for(i=0;i<amts.length&&!moved;i++){var a=amts[i].at,s0=Math.max(P.text.lastIndexOf(".",a),P.text.lastIndexOf("!",a),P.text.lastIndexOf("?",a),P.text.lastIndexOf("\n",a)),e0=P.text.slice(a).search(/[.!?\n]/),sent=P.text.slice(s0+1,e0<0?P.text.length:a+e0);if(COIN_TRANSFER_RE.test(sent))moved=true;}
    if(!moved)return null;}
  var said=amts.map(function(x){return x.text;}).join(" + "),tagged=tags.length?tags.map(function(t){return (t<0?"-":"+")+fmtCoin(Math.abs(t));}).join(" "):"";
  return {prose:amts.map(function(x){return x.cp;}),tags:tags,line:"\u26a0 Coin narrated "+said+(tags.length?", tagged "+tagged+" \u2014 the sheet has what was tagged":", no [GOLD:] tag landed \u2014 the purse is unchanged")};
}
/* The reward a reply pays, in copper — the first [GOLD:+N…] (a deduction is no reward). One reader for the completion
   toast, the archive's paid record and the re-completion double-pay check. */
function goldRewardIn(text){
  var tags=String(text==null?"":text).match(/\[GOLD:\s*\+?\d[^\]]*\]/gi)||[],i;
  for(i=0;i<tags.length;i++){var g=goldTagParse(tags[i]);if(g.ok&&g.cp>0)return g.cp;}
  return 0;
}
/* #598: the purse heal — one-way, idempotent: a sheet with the old whole-gold `gold` gets `coin` (copper) and loses `gold`;
   a sheet with neither gets 0. Runs on the hero and every companion at load and before every turn (healAbilitySheets), on
   every imported sheet, and on the quest archive's paid record. Returns true when it changed anything. */
/* #598: a quest record's paid coin — `coin` (copper) on a record written since v1.1125, `gold` ×100 on an older one. */
function _paidCoin(p){if(!p)return 0;if(typeof p.coin==="number")return p.coin;return typeof p.gold==="number"?Math.round(p.gold*100):0;}
function coinHeal(sheet){
  if(!sheet||typeof sheet!=="object")return false;var ch=false;
  if(typeof sheet.gold==="number"&&!isNaN(sheet.gold)){if(typeof sheet.coin!=="number"||isNaN(sheet.coin))sheet.coin=Math.round(sheet.gold*100);delete sheet.gold;ch=true;}
  else if("gold" in sheet){delete sheet.gold;ch=true;}
  if(typeof sheet.coin!=="number"||isNaN(sheet.coin)){sheet.coin=0;ch=true;}
  return ch;
}
/* #481 C11: a narration snippet as a SENTENCE, never a cut word (the Necrotic t35 "First met: … to the rightmo"). Text
   that already ends a sentence stands; otherwise it ends at the last sentence end — a closing quote rides with its period,
   and a paragraph break counts (the old cutter knew only ". " and sliced mid-sentence at 280) — when that end is past 20
   characters (a real sentence, not a bare "Hi."), else at a word boundary with an ellipsis. Used where a first encounter
   is filed (R.feGet) and where one is shown (memoryNpcDetail, the companion-sheet prompt). Pure. */
function snippetAtSentence(text,max){
  var s=String(text==null?"":text).trim();if(max&&s.length>max)s=s.slice(0,max);
  if(!s||/[.!?]["'\u201d\u2019)\]]*$/.test(s))return s;
  var re=/[.!?]["'\u201d\u2019)\]]*(?=\s)/g,m,end=-1;while((m=re.exec(s)))end=m.index+m[0].length;
  if(end>20)return s.slice(0,end);/* a real sentence, not a bare "Hi." */
  var sp=s.lastIndexOf(" ");return (sp>0?s.slice(0,sp):s).replace(/[\s,;:\u2014\u2013-]+$/,"")+"\u2026";
}
/* #598: a bible value in copper per unit — parsed once per distinct value string (the cache IS the boundary; nothing is
   written on the entry, so an overlay export never carries a parse). A value with no unit word is no price. */
var _coinValueCache=keyedDict();
function itemValueCp(entry){if(!entry||!entry.value)return null;var v=String(entry.value);if(!(v in _coinValueCache)){var c=parseCoin(v);_coinValueCache[v]=(c&&c.unit)?c.unitCp:null;}return _coinValueCache[v];}
// #303: LOCATION_SIZE text → the wares-cap tier. The GM's vocabulary is physical scale (small /
// medium / large / vast — measured on the t2097 map); settlement words are folded in as a courtesy.
// null when the node carries no size at all — an unsized place never gets a market ask.
function waresSizeTier(size){var s=String(size||"").toLowerCase().trim();if(!s)return null;if(/vast|huge|sprawling|metropol/.test(s))return "vast";if(/large|big|major|city/.test(s))return "large";if(/medium|mid|moderate|town/.test(s))return "medium";if(/small|tiny|little|hamlet|village|outpost/.test(s))return "small";return "unknown";}
/* #81b (owner field report 2026-09-13): item canon TRAVELS with the sheet. A campaign's [ITEM_DEF:] overlays live on
   worldState.itemBible; a character sheet is only a list of item names, so an exported hero arrived in the next campaign
   with his runeforged Cleaver filed Unclassified. portableSheet attaches the origin campaign's definitions for the items
   the sheet carries; adoptSheetItemDefs merges them into the destination's canon, missing keys only (canon is write-once,
   #81). Every export (the .char file, the library saves, the party upload) and every import (startGame, a resident
   moving in, an imported companion) goes through these two. Pure over worldState.itemBible; never throws. */
function sheetItemDefs(sheet){
  var out=keyedDict(),n=0,ovs=(typeof worldState!=="undefined"&&worldState&&worldState.itemBible)||null;if(!sheet||!ovs)return out;
  var _ie=invEntries(sheet.inventory||[]),i;/* #599 (b4): read through the module */for(i=0;i<_ie.length;i++){var key=itemBaseName(_ie[i].name);if(!key)continue;var hit=key;if(!ovs[hit]){var canon=ownValue(_itemAliasIndex(),key);if(canon&&ovs[canon])hit=canon;else continue;}if(!out[hit]){out[hit]=ovs[hit];n++;}}
  return out;
}
/* ── #599 (a): THE VERSION GATE (owner's go 2026-10-08; DOC/DESIGN_599_inventory_rows.md §5.4, §12 row a) ─────────────────
   This build reads and writes the world shape SAVE_VER and the sheet shape SHEET_VER (globals.js). A world or a sheet whose
   stamp is a FINITE NUMBER ABOVE what this build knows was written by a newer build; every door refuses it before any write
   and says so. An absent or malformed stamp is legacy data and passes — the gate protects against the future, never against
   the past (a save hand-edited to `ver:"11"` or `ver:null` is not a newer build). Pure: no globals, no I/O. The doors:
   inflateWorldStateSnapshot (local load, .tnd import, the cloud reconcile), checkpointRestore, the manual pull, the three
   library adopters, the .char import and its preview, quick start, the character editor, map cleanup. */
function versionNewer(v,mine){return typeof v==="number"&&v>mine;}/* NaN is never above; Infinity is (review R14) */
function sheetVersionIssue(sheet){if(!sheet||typeof sheet!=="object"||!versionNewer(sheet.sheetVer,SHEET_VER))return "";return (sheet.name||"this character")+"'s sheet was written by a newer version of the game (sheet v"+sheet.sheetVer+"; this build reads v"+SHEET_VER+")";}
/* worldSheetsOf(ws): EVERY character sheet a world carries — the hero, each roster sheet, the pending legacy character, each
   fallen PC's parked sheet (it rejoins later, review R14) — as {who, sheet, rel, portable}: the one walker the version gate
   reads and the load admission heals (#599 (c), state.js inventoryAdmitWorld). Merge archives in memory are preimages and
   stay verbatim (§5.3). */
function worldSheetsOf(ws){
  var out=[],i,ns,fallen;if(!ws||typeof ws!=="object")return out;
  if(ws.character&&typeof ws.character==="object")out.push({who:"hero",sheet:ws.character,rel:null,portable:false});
  ns=Array.isArray(ws.npcs)?ws.npcs:[];for(i=0;i<ns.length;i++)if(ns[i]&&ns[i].charSheet&&typeof ns[i].charSheet==="object")out.push({who:"roster "+ns[i].name,sheet:ns[i].charSheet,rel:ns[i].name,portable:false});
  if(ws.pendingLegacy&&typeof ws.pendingLegacy==="object")out.push({who:"pending legacy "+ws.pendingLegacy.name,sheet:ws.pendingLegacy,rel:"@legacy:"+(ws.pendingLegacy.name||"character"),portable:true});
  fallen=Array.isArray(ws.mpFallen)?ws.mpFallen:[];for(i=0;i<fallen.length;i++)if(fallen[i]&&fallen[i].sheet&&typeof fallen[i].sheet==="object")out.push({who:"fallen "+fallen[i].name,sheet:fallen[i].sheet,rel:fallen[i].name,portable:false});
  return out;
}
function worldVersionIssue(ws){
  if(!ws||typeof ws!=="object")return "";
  if(versionNewer(ws.ver,SAVE_VER))return "this save was written by a newer version of the game (save v"+ws.ver+"; this build reads v"+SAVE_VER+")";
  var ss=worldSheetsOf(ws),i,s;for(i=0;i<ss.length;i++){s=sheetVersionIssue(ss[i].sheet);if(s)return s;}/* the hero, the roster, the pending legacy, the parked fallen (review R14) — one walker */
  return "";
}
function charFileVersionIssue(data){if(!data||typeof data!=="object")return "";if(versionNewer(data.ver,SAVE_VER))return "this character file was written by a newer version of the game (file v"+data.ver+"; this build reads v"+SAVE_VER+")";return sheetVersionIssue(data.character);}
var VERSION_RELOAD_HINT=" — reload to update (File ▸ Clear cache & reload if it persists)";
/* the one refusal line for a sheet door: the console says where, the toast says what, true = refused */
function sheetVersionRefused(sheet,where){var why=sheetVersionIssue(sheet);if(!why)return false;if(typeof console!=="undefined")console.error("[version] "+where+" refused — "+why);if(typeof showToast==="function")showToast("⚠ "+why+VERSION_RELOAD_HINT,9000);return true;}
function portableSheet(sheet){
  if(!sheet||typeof sheet!=="object")return sheet;
  var copy=JSON.parse(JSON.stringify(sheet)),defs=sheetItemDefs(sheet),k,any=false;for(k in defs){any=true;break;}
  if(any)copy.itemDefs=JSON.parse(JSON.stringify(defs));else delete copy.itemDefs;
  personaCapture(copy,(typeof worldState!=="undefined"&&worldState)?worldState:null);/* #552: the voice travels with the sheet */
  if(Array.isArray(copy.abilities)){for(k=0;k<copy.abilities.length;k++)if(copy.abilities[k])delete copy.abilities[k].used;}/* #751: a use belongs to the campaign's day, never to the portable sheet */
  copy.sheetVer=SHEET_VER;/* #599 (a): every portable copy says which build wrote it, so an older build can refuse it */
  return copy;
}

/* ── #552: the portable persona (owner 2026-10-02: "a system to keep a personality between campaigns") ───────────────
   The library carries DESCRIPTIONS (trait, flaw, motivation, look) and those travel; the REGISTER — how a character
   actually talks — lived only in the source campaign's memory record and never left it, so the next campaign met a
   stranger (village Nyla, #434/#461). #104 showed the mechanism: a description is averaged, a sample is a pointer. So a
   sheet now carries `voiceLines` — verbatim lines the character spoke, picked from the transcript's own speaker map
   (the #96 [SAY:] attribution, stamped per entry as sp.s: unit index → speaker) — and `manner`, one owner-written line
   on how they speak (the editor; never invented here). Rulings: lines + manner; captured automatically at Save to
   library (portableSheet, the one road); residents and companions only — the hero speaks through the player. */
var PERSONA_LINES_MAX=5,PERSONA_LINES_MIN=3,PERSONA_LINE_CHARS=200,PERSONA_SERVE_LINES=3,PERSONA_SERVE_CHARS=120;
/* Pure. Every line `name` (or an alias) spoke in `transcript`, oldest first: consecutive units of one quoted span
   joined back into the sentence the GM wrote. Reads the SAME splitter the speaker map was stamped against (TTS's);
   without it there is nothing to read, and the caller is told so. */
function personaLines(transcript,name,aliases){
  var tp=(typeof TTS!=="undefined"&&TTS&&TTS._textPrep&&typeof TTS._textPrep.splitSentences==="function")?TTS._textPrep:null;
  if(!tp)return {lines:[],reason:"the sentence splitter is not loaded"};
  var want=keyedDict(),i;[name].concat(aliases||[]).forEach(function(n){n=String(n||"").replace(/^\s+|\s+$/g,"").toLowerCase();if(n)want[n]=1;});
  var out=[];
  for(i=0;i<(transcript||[]).length;i++){
    var e=transcript[i];if(!e||e.r!=="gm"||!e.sp||!e.sp.s||!e.x)continue;
    var text=String(e.x),units=tp.splitSentences(text,null,true),cur=null,j;
    /* The splitter's units are TTS-normalised (a hyphen becomes a space, a dash a comma), so the WORDS come from the
       entry's own quoted runs: the k-th dialogue span the splitter numbers is the k-th quoted run in the text, both
       walking the same double quotes in order. When the counts disagree (a quote left open across paragraphs), the
       unit text stands in. */
    var runs=[],rm,RUN=/["\u201C]([^"\u201C\u201D\n]*)["\u201D]/g;while((rm=RUN.exec(text)))runs.push(rm[1]);
    var spans=[],seenSpan=keyedDict();for(j=0;j<units.length;j++){var sj=units[j]&&units[j].spk;if(sj!==null&&sj!==undefined&&!seenSpan[sj]){seenSpan[sj]=1;spans.push(sj);}}
    var verbatim=(spans.length===runs.length);
    for(j=0;j<units.length;j++){
      var u=units[j],who=Object.prototype.hasOwnProperty.call(e.sp.s,j)?String(e.sp.s[j]).toLowerCase():null;
      var mine=!!(u&&who&&want[who]);
      if(mine&&cur&&cur.spk===u.spk&&cur.last===j-1){if(!cur.verbatim)cur.text+=" "+u.text;cur.last=j;continue;}
      if(mine){var k=spans.indexOf(u.spk);cur={text:(verbatim&&k>=0)?runs[k]:String(u.text||""),verbatim:verbatim&&k>=0,spk:u.spk,last:j,turn:e.t|0};out.push(cur);}
      else cur=null;
    }
  }
  /* a fallback unit keeps the GM's quote marks; the sheet stores the words, the renderer adds one pair */
  return {lines:out.map(function(l){return {text:l.text.replace(/\s+/g," ").replace(/^[\s"“”]+|[\s"“”]+$/g,""),turn:l.turn};}),reason:""};
}
/* Pure. The lines worth carrying: real speech (three words or more, under PERSONA_LINE_CHARS), no repeats, at most one
   per turn, the most characteristic first by a fixed score — recency, length up to a cap, a question or an outburst —
   then returned oldest first so the sheet reads as a history. Deterministic: the same transcript picks the same lines. */
function personaPick(lines,max){
  max=max||PERSONA_LINES_MAX;
  var seen=keyedDict(),byTurn={},cands=[],i,maxTurn=0;
  for(i=0;i<(lines||[]).length;i++){var t=lines[i].turn|0;if(t>maxTurn)maxTurn=t;}
  for(i=0;i<(lines||[]).length;i++){
    var l=lines[i],text=String(l.text||""),words=text.split(/\s+/).filter(function(w){return /[A-Za-z]/.test(w);}).length;
    if(words<3||text.length>PERSONA_LINE_CHARS)continue;
    var key=text.toLowerCase().replace(/[^a-z0-9 ]/g,"").replace(/\s+/g," ");if(seen[key])continue;seen[key]=1;
    var score=(maxTurn?(l.turn|0)/maxTurn:0)+Math.min(text.length,120)/120*0.6+(/[!?…]/.test(text)?0.3:0);
    var t2=l.turn|0;if(byTurn[t2]!=null){if(cands[byTurn[t2]].score>=score)continue;cands[byTurn[t2]]=null;}
    byTurn[t2]=cands.length;cands.push({text:text,turn:t2,score:score});
  }
  cands=cands.filter(function(c){return !!c;}).sort(function(a,b){return b.score-a.score||b.turn-a.turn;}).slice(0,max);
  return cands.sort(function(a,b){return a.turn-b.turn;}).map(function(c){return {text:c.text,turn:c.turn};});
}
/* The capture at export: a NON-HERO sheet with PERSONA_LINES_MIN or more usable lines in this campaign gets a fresh
   `voiceLines` (camp-stamped — the list rides CAMP_STAMPED_LISTS); with fewer, the lines it arrived with stay, so a
   quiet cameo never erases a character's carried voice. The hero is skipped. Mutates `sheet` (the caller's copy). */
function personaCapture(sheet,ws){
  if(!sheet||!ws||!sheet.name)return sheet;
  var hero=ws.character;if(hero&&(sheet===hero||(hero.name&&String(hero.name).toLowerCase()===String(sheet.name).toLowerCase())))return sheet;
  var aliases=sheet.aliases||[],row=null,i;for(i=0;i<(ws.npcs||[]).length;i++){if(ws.npcs[i]&&ws.npcs[i].name===sheet.name){row=ws.npcs[i];break;}}
  if(row&&row.aliases)aliases=aliases.concat(row.aliases);
  var got=personaLines(ws.transcript||[],sheet.name,aliases);
  if(got.reason){if(typeof console!=="undefined")console.warn("[persona] "+sheet.name+": voice lines not captured — "+got.reason);return sheet;}
  var picked=personaPick(got.lines);
  if(picked.length<PERSONA_LINES_MIN){if(typeof console!=="undefined")console.info("[persona] "+sheet.name+": "+picked.length+" usable line(s) in this campaign — the carried voice lines stay");return sheet;}
  var camp=String(ws.campName||"");
  sheet.voiceLines=picked.map(function(l){return {text:l.text,turn:l.turn,camp:camp};});
  if(typeof console!=="undefined")console.info("[persona] "+sheet.name+": "+picked.length+" voice lines captured from "+(camp||"this campaign"));
  return sheet;
}
/* #553. Pure: the residents (not party, not dead) who hold a [SAY:] line in `reply` and are not in `localSet` (lower-cased
   names of who is in the hero's place). Names resolve through the roster's own spelling and aliases; the hero's own
   name and anyone not on the roster are ignored — the rule is about residents, and a stranger is the GM's to name. */
function elsewhereSpeakers(reply,npcs,localSet){
  var out=[],seen=keyedDict(),re=/\[SAY:([^\]|]+)(?:\|[^\]]*)?\]/g,m;
  var byLow=keyedDict(),i;for(i=0;i<(npcs||[]).length;i++){var n=npcs[i];if(!n||!n.name)continue;byLow[String(n.name).toLowerCase()]=n;(n.aliases||[]).forEach(function(a){if(a)byLow[String(a).toLowerCase()]=n;});}
  while((m=re.exec(String(reply||"")))){
    var nm=String(m[1]).replace(/^\s+|\s+$/g,"").toLowerCase(),n=byLow[nm];
    if(!n||!n.resident||n.partyMember||(typeof npcIsDead==="function"&&npcIsDead(n)))continue;
    if(localSet&&localSet[String(n.name).toLowerCase()])continue;
    if(!seen[n.name]){seen[n.name]=1;out.push(n.name);}
  }
  return out;
}
/* ONE renderer for the prompt: the bits a sheet's persona adds wherever the sheet already reaches the GM — the
   present-resident roster line, the companion block, the legacy block. Up to PERSONA_SERVE_LINES lines, each cut to
   PERSONA_SERVE_CHARS, plus the manner line when the owner wrote one. Empty when the sheet carries neither. */
function personaPromptBits(cs){
  var bits=[];if(!cs)return bits;
  var ls=Array.isArray(cs.voiceLines)?cs.voiceLines.filter(function(l){return l&&l.text;}).slice(-PERSONA_SERVE_LINES):[];
  if(ls.length)bits.push("says: "+ls.map(function(l){var t=String(l.text).replace(/\s+/g," ");return "“"+(t.length>PERSONA_SERVE_CHARS?t.slice(0,PERSONA_SERVE_CHARS-1)+"…":t)+"”";}).join(" / "));
  if(typeof cs.manner==="string"&&cs.manner.replace(/\s+/g,""))bits.push("manner: "+cs.manner.replace(/\s+/g," ").replace(/^\s+|\s+$/g,""));
  return bits;
}
function adoptSheetItemDefs(sheet){
  if(!sheet||typeof sheet!=="object"||!sheet.itemDefs||typeof sheet.itemDefs!=="object"||typeof worldState==="undefined"||!worldState)return 0;
  if(!worldState.itemBible)worldState.itemBible=keyedDict();
  var k,n=0,adopted=keyedDict();for(k in sheet.itemDefs){if(!sheet.itemDefs[k]||typeof sheet.itemDefs[k]!=="object")continue;if(worldState.itemBible[k])continue;/* the destination's canon wins — write-once */worldState.itemBible[k]=adopted[k]=JSON.parse(JSON.stringify(sheet.itemDefs[k]));n++;}
  if(n&&typeof itemBibleHeal==="function")itemBibleHeal(adopted);/* #436: a sheet exported before the fix carries the clobber with it — healed on the way in, the copies only */
  if(n&&typeof console!=="undefined")console.info("[items] "+n+" item definition(s) travelled in with "+(sheet.name||"a sheet")+" (#81b)");
  return n;
}
function itemLookup(nm){
  var key=itemBaseName(nm);
  if(!key)return null;
  var ovs=(typeof worldState!=="undefined"&&worldState&&worldState.itemBible)||null;
  var bib=(typeof ITEM_BIBLE!=="undefined"&&ITEM_BIBLE)||null;
  var hit=_itemServe(ownValue(ovs,key),ownValue(bib,key));
  if(hit)return hit;
  var canon=_itemAliasIndex()[key];
  if(!canon)return null;
  return _itemServe(ownValue(ovs,canon),ownValue(bib,canon));
}
// #285 (joint review f18): THE Define-eligibility gate — the ONE predicate the sheet button and
// buildItemDefinePrompt both call, so the surfaces can never disagree. Eligible when the item has
// no canon at all (the original #230 case), OR when it resolves BY ITS OWN KEY to a curated BASE
// entry that is classification-only (effect "N/A" outside mundane/treasure — such an entry
// organizes and tooltips but NEVER injects via buildItemBibleBlock, so the GM still re-derives the
// item's nature from its name every turn: the Cleaver drift class). The ITEM_DEF handler's
// write-once check tests only the worldState.itemBible OVERLAY, so a player-confirmed def lands
// and correctly shadows the base (#157 precedence). An existing OVERLAY entry — even a
// classification-only one — stays ineligible: there write-once is REAL and a paid review call
// could never land. Alias-resolved entries stay ineligible: the proposal would land under the
// alias's own key and split resolution from the curated canon key.
/* #289: does this account payload hide the operator's Dev-only menu rows? Pure — the DOM shell is
   applyMenuTier (ui-shell.js). null = not signed in (local dev keeps everything); a signed-in
   payload hides unless the server says isAdmin:true (a server predating the field reads as a
   non-admin, which is the safe direction for a beta tester's screen). */
/* #610 (owner 2026-10-10): the Account dialog's sign-in doors — the server's list of doors bound to this account
   (`providers`, /api/account since server v1.7.5) and, while Google is not among them, the button that links it. A server
   that sends no list is read as GitHub only, so the button still shows against an older server (the adapter says why if the
   server then refuses). Pure HTML string; showAccountModal wires the button to storageAdapter.linkGoogleToAccount. */
function accountDoorsHtml(a){
  var p=(a&&Array.isArray(a.providers))?a.providers:["github"],has=function(x){return p.indexOf(x)>=0;};
  var doors=p.map(function(x){return x==="github"?"GitHub":x==="google"?"Google":escHtml(String(x));/* audit 2026-11-19, H13: a provider name the server sent */}).join(", ")||"none";
  var h="<div style='display:flex;justify-content:space-between;gap:10px;font-size:12px;padding:4px 0;'><span style='color:var(--t2)'>Sign-in doors</span><span><b>"+doors+"</b></span></div>";
  if(!has("google"))h+="<button class='btn-p' id='ac-link-google' style='width:100%;margin-top:8px;'>Link a Google sign-in (for the phone)</button><div style='font-size:10px;color:var(--t2);margin-top:4px;line-height:1.4;'>Links Google to THIS account \u2014 your campaigns, your tier. On the phone, sign in with Google and leave GitHub to the desktop.</div>";
  return h;
}
// #628 (owner 2026-10-13): ONE rule names a racial grant — the bible capability plus its recharge when it is not passive or
// at-will ("Misty Step (1/day)"). confirmChar names the granted spell/ability with it, and the wizard's subrace and
// lineage cards LIST their grants with it, so a grant the data carries is never invisible on the card again (the
// Cambion cards named none; the owner read that as "no abilities"). A bare string is a passive/at-will grant.
function racialCapName(it){var o=typeof it==="string"?{cap:it}:(it||{});var use=o.use;return String(o.cap||"")+((use&&use!=="passive"&&use!=="at-will")?" ("+use+")":"");}
function racialCapsLabel(caps){var out=[],i;for(i=0;i<(caps||[]).length;i++){var n=racialCapName(caps[i]);if(n)out.push(n);}return out.join(", ");}
/* #706 (owner 2026-11-07): the wizard's grant line is CLICKABLE — each grant opens its capability card as a modal through
   showCapabilityCard (ui-sheets.js), the sheet's own click-card, so the wizard and the sheet read ONE card. One span per
   grant: data-cap is the bible key (the base name, never the recharge), the text is racialCapName's label; the click
   stays in the span so the subrace or lineage card beneath is not picked by it. Same text as racialCapsLabel. */
function racialCapsHtml(caps){var out=[],i;for(i=0;i<(caps||[]).length;i++){var it=caps[i],base=typeof it==="string"?it:String((it||{}).cap||""),n=racialCapName(it);if(n)out.push('<span class="cap-link" data-cap="'+escHtml(base)+'" title="Open the card" onclick="event.stopPropagation();showCapabilityCard(this.dataset.cap)" style="cursor:pointer;text-decoration:underline dotted;">'+escHtml(n)+'</span>');}return out.join(", ");}
/* #656 (owner 2026-10-22): the Table Talk pane's welcome line while it is empty — on the phone a blank Table Talk read
   as a blank STORY. Pure; syncUI paints it into data-welcome and index.html's #story-tabletalk:empty::before shows it
   until the first exchange lands (the first .msg ends :empty — no bookkeeping). Markup is stripped: one text, one renderer. */
function tableTalkWelcome(cs){var n=String(cs&&cs.name||"").replace(/<[^>]*>/g,"").trim();return n?n+" has joined table talk":"You have joined table talk";}
/* #910 (owner rulings 2026-12-30): THE AGE STATEMENT. The image provider's terms make the operator answerable for every
   player being 18 or older, so the account carries a statement, "I am 18 or older", made at sign-up; an account with
   none is asked once by the game (ageStatementAsk, ui-modals.js) and the server serves it no turns or pictures until
   it answers (402, reason "age"). Owed ONLY on an explicit false: a server that predates the statement sends no field,
   and nothing is asked of its players. The refusal text must never look auth-shaped (no "key", no "401"): see
   gmServerRefusalMessage. The device's 18+ content switch is a different thing and stays where it is. */
var AGE_STATEMENT_LABEL="I am 18 or older";
var AGE_REFUSAL_TEXT="Please confirm that you are 18 or older to go on \u2014 your story is safe.";
function ageStatementOwed(acct){return !!(acct&&acct.ageConfirmed===false);}
function menuTierHidesDev(acct){
  if(!acct)return false;
  return acct.isAdmin!==true;
}
/* #607 (review of (d), finding 1): ONE rule for the categories the Define nudge leaves alone — mundane and treasure as before,
   and jewelry since #607 (a plain ring moved out of treasure for FINDABILITY, not for mechanics; without this, four bible rings
   and 77 carried rows in the owner's saves started asking to be defined). The owner flips it here, in one place. The injection
   rule (buildItemBibleBlock) is a different question — jewelry WITH an effect injects, as it did under its old category. */
function itemDefCategoryExempt(cat){return cat==="mundane"||cat==="treasure"||cat==="jewelry";}
function itemDefEligible(rawItem){
  if(typeof itemBaseName!=="function"||typeof itemLookup!=="function")return false;
  var key=itemBaseName(rawItem);
  if(!key)return false;
  var hit=itemLookup(rawItem);
  if(!hit)return true;
  var ov=(typeof worldState!=="undefined"&&worldState&&worldState.itemBible)?worldState.itemBible[key]:null;
  var base=(typeof ITEM_BIBLE!=="undefined")?ownValue(ITEM_BIBLE,key):null;
  if(ov){
    /* #294 Part B ②: write-once is write-once-per-REAL-canon. An effect-bearing overlay is real
       canon and stays sealed; a classification-only overlay over a BASE is served through to the
       base by _itemServe (Part A) so there is nothing to define; a classification-only overlay
       with NO base (Karzoug's cracked crown at t2412) was a dead end — Define-eligible now, and
       itemDefAccept / the ITEM_DEF handler let an accepted proposal replace it. */
    if(ov.effect&&ov.effect!=="N/A")return false;
    if(base)return false;
    return !itemDefCategoryExempt(ov.category);/* #607 d2: the one rule */
  }
  if(!base||base!==hit)return false;/* alias-resolved */
  return hit.effect==="N/A"&&!itemDefCategoryExempt(hit.category);/* #607 d2: the one rule */
}
/* #294B: may an accepted [ITEM_DEF:] proposal land on this key? Shared by itemDefAccept and the
   ITEM_DEF tag handler so the two boundaries cannot disagree: only an EFFECT-BEARING overlay is
   sealed (write-once per real canon); a classification-only overlay is replaceable. */
function itemDefOverlayReplaceable(key){
  var ov=(typeof worldState!=="undefined"&&worldState&&worldState.itemBible)?worldState.itemBible[key]:null;
  if(!ov)return true;
  return !(ov.effect&&ov.effect!=="N/A");
}
/* #436 (field finding, The Necrotic Dungeon t11, 2026-09-23): ONE field reader for the definition
   tags ([ITEM_DEF:] and [SPELL_DEF:]). A part is KEYED when it carries '=' (the taught form) OR
   opens with a known key and a colon — the form the GM drifts into because the injected ITEM
   CANON line reads "effect: … | uses: … | value: …". The #298 positional reader took
   "uses:at-will|value:800 gp" by POSITION, so the price landed in the EFFECT slot and the drain
   mechanic the GM had written for the daggers was gone before the player ever saw the proposal.
   Returns {key,val,keyed:true,known} for a keyed part (an unknown '=' key stays keyed so the
   caller can warn on it, as before) or {val,keyed:false} for a bare part. Pure. */
function defFieldRead(part,known){
  var s=String(part==null?"":part),m=s.match(/^\s*([A-Za-z_]+)\s*([:=])\s*([\s\S]*)$/);
  if(m){var k=m[1].toLowerCase();
    if(m[2]==="="||ownValue(known,k))return{key:k,val:m[3].replace(/\s+$/,""),keyed:true,known:!!ownValue(known,k)};}
  var eq=s.indexOf("=");
  if(eq>=0)return{key:s.slice(0,eq).trim().toLowerCase(),val:s.slice(eq+1).trim(),keyed:true,known:false};/* "charges left=3" — keyed, unknown, warned by the caller */
  return{val:s.trim(),keyed:false,known:false};
}
var ITEM_DEF_KEYS={category:1,effect:1,uses:1,value:1,description:1,magical:1,weight:1};
/* #436: the clobber fingerprint — an effect that is nothing but a field label and its payload
   ("value:250 gp"). Nine accepted overlays across three campaigns carried it, each SEALED as real
   canon (write-once tests the effect) and injected every turn as "effect: value:250 gp". The
   payload MOVES into the field it named — only into an empty one, a filled field is never
   overwritten — and the effect becomes "N/A", which every reader already treats as
   classification-only: unsealed for Define, never injected. Returns the label moved, "" when
   nothing changed (idempotent), and null when the entry carries the fingerprint but could not be
   healed (the target field holds something else — left as written for the caller to shout). Only
   value/uses labels heal: category has a real default, so an explicit "tool" is indistinguishable
   from an unset one, and the category form has never been observed. */
function itemDefHeal(e){
  if(!e||typeof e.effect!=="string")return "";
  var m=e.effect.match(/^\s*(value|uses)\s*:\s*([\s\S]*?)\s*$/i);
  if(!m)return "";
  var k=m[1].toLowerCase(),v=m[2];
  if(e[k]&&e[k]!=="N/A"&&e[k]!==v)return null;
  e[k]=v||"N/A";e.effect="N/A";
  return k;
}
/* #436: heal every entry of an overlay map (worldState.itemBible, or a sheet's travelling itemDefs)
   in place; returns the healed keys. Shouts per entry, never throws. */
function itemBibleHeal(map){
  var out=[],k;if(!map||typeof map!=="object")return out;
  for(k in map){var e=map[k];if(!e||typeof e!=="object")continue;
    var r=itemDefHeal(e);
    if(r){out.push(k);if(typeof console!=="undefined")console.warn("[items] #436 healed '"+k+"' — its effect was only a "+r+" label (the mixed =/: clobber); "+r+" is now \""+e[r]+"\", the effect is N/A, and the item is Define-eligible again");}
    else if(r===null&&typeof console!=="undefined")console.warn("[items] #436 could NOT heal '"+k+"' — its effect is a field label (\""+e.effect+"\") but that field already holds \""+e[e.effect.match(/^\s*(\w+)/)[1].toLowerCase()]+"\"; left as written, fix it by hand");}
  return out;
}
// #285: the confirm modal's shadow notice — non-empty when accepting the keyed proposal would
// REPLACE a curated base entry wholesale (multi-category listings and curated value/uses are
// superseded unless the proposal repeats them — the no-silent-failures line the player sees).
function itemDefShadowNote(key){
  if(typeof ITEM_BIBLE==="undefined"||!key||!ownValue(ITEM_BIBLE,key))return"";
  return "Accepting replaces the existing organize-only catalog entry for this item ("+ownValue(ITEM_BIBLE,key).category+") — the new definition becomes the whole entry.";
}
// Player verdicts on [ITEM_DEF:] proposals — the ONLY writers of worldState.itemBible (#81).
// Pure state ops (no DOM) so the confirm modal stays a thin veneer and the flow is engine-
// testable. Accept = write-once overlay entry (an existing key refuses — the SPELL_DEF rule);
// decline = dropped LOUDLY. Both remove the pending record; both return true only on action.
/* \u2500\u2500 #215: the withheld reward becomes a player decision \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
   Owner ruling 2026-08-22: telling the player to open Sync is an immersion break. When a dispute
   shelves, #213 already knows exactly what the withhold cost; this turns that receipt into a
   question. The doubt is stated honestly in the modal \u2014 the reward was held because the GM's
   account did not add up, so it may not have been earned \u2014 and the player rules.

   The payout deliberately runs the ORIGINAL reward tags back through applyMuts rather than
   re-implementing xp/gold/inventory writes: one path, so level-ups and clamping behave exactly as
   they would have. Because that path could in principle strip them again, the award is MEASURED
   \u2014 a claim that moves nothing fails loudly instead of reporting a payout that never happened. */
function rewardClaimQueue(subject,tokens,reason){
  if(typeof worldState==="undefined"||!worldState)return null;
  if(!tokens||!tokens.length)return null;
  if(!worldState.pendingRewardClaims)worldState.pendingRewardClaims=[];
  var q=worldState.pendingRewardClaims,i;
  for(i=0;i<q.length;i++)if(q[i].subject===subject&&q[i].tokens.join("")===tokens.join(""))return q[i];
  /* #262 (JP0-9/f22 path 2): the exact-match dedupe above let a SUPERSET claim queue BESIDE its
     subset — a re-armed dispute's second shelve carried T1∪T2 next to the standing T1, and
     accepting both paid T1 twice. A same-subject claim whose tokens are contained in the new
     set is REPLACED (the superset supersedes it); a disjoint same-subject claim still queues —
     genuinely separate incidents stay separately payable. */
  for(i=q.length-1;i>=0;i--){
    if(q[i].subject!==subject)continue;
    var _sub=true,_sj;for(_sj=0;_sj<q[i].tokens.length;_sj++){if(tokens.indexOf(q[i].tokens[_sj])<0){_sub=false;break;}}
    if(_sub){var _old=q.splice(i,1)[0];if(typeof console!=="undefined")console.warn("[reward] claim for "+subject+" REPLACED by a superset ("+_old.tokens.join(" ")+" ⊆ "+tokens.join(" ")+") — one payable claim, never two (#262)");}
  }
  if(q.length>=REWARD_CLAIM_CAP){
    if(typeof console!=="undefined")console.warn("[reward] claim queue full ("+REWARD_CLAIM_CAP+") \u2014 the claim for "+subject+" was dropped; answer the pending ones to make room (#215)");
    return null;
  }
  var rec={id:"rc"+worldState.turn+"-"+q.length+"-"+String(subject).replace(/[^A-Za-z0-9]/g,"").slice(0,12),
           subject:String(subject||"?"),tokens:tokens.slice(),reason:String(reason||""),turn:worldState.turn};
  q.push(rec);
  if(typeof console!=="undefined")console.warn("[reward] claim QUEUED for "+rec.subject+": "+rec.tokens.join(" ")+" ("+rec.reason+")");
  if(typeof saveAll==="function")saveAll();
  return rec;
}
function _rewardClaimTake(id){
  if(typeof worldState==="undefined"||!worldState||!worldState.pendingRewardClaims)return null;
  var q=worldState.pendingRewardClaims,i;
  for(i=0;i<q.length;i++)if(q[i].id===id){var rec=q[i];q.splice(i,1);if(!q.length)delete worldState.pendingRewardClaims;return rec;}
  return null;
}
/* #273: read the ONE value a reward group must move. null = this engine cannot measure the group
   (an unknown token, or api.js absent) \u2014 reported as unverified, NEVER assumed landed. */
function _rewardTargetRead(g,c){
  if(!g||!c)return null;
  if(g.kind==="xp")return Number(c.xp)||0;
  if(g.kind==="gold")return Number(c.coin)||0;/* #598: in copper */
  if(g.kind==="item")return (typeof inventoryCountOf==="function")?inventoryCountOf(c.inventory,g.key):null;
  return null;
}
function rewardClaimAccept(id){
  var rec=_rewardClaimTake(id);
  if(!rec)return false;
  var c=worldState.character||{},i,j,g;
  /* #273 (Fable f29): measure PER TOKEN, not by sheet shape. The old before/after compared
     {xp, gold, inventory.LENGTH} \u2014 but a claimed item already carried stacks the existing line
     ("Name" \u2192 "Name x2") without changing the length, so a payout that landed was reported as
     "nothing changed"; and any single moving field vouched for every token, so a mixed claim
     passed on its xp delta while its item silently failed. Every token now names the target it
     must move and by how much (rewardAwardTargets, api.js), and only an EXACT match on every
     group is an award. Close-on-fail semantics are unchanged: the record was taken above, and a
     partial is reported as a partial rather than re-queued. */
  var groups=(typeof rewardAwardTargets==="function")?rewardAwardTargets(rec.tokens):[];
  if(!groups.length&&typeof console!=="undefined"&&typeof rewardAwardTargets!=="function")
    console.error("[reward] rewardAwardTargets is unavailable \u2014 this payout cannot be verified and will be reported as unawarded (#273)");
  for(i=0;i<groups.length;i++)groups[i].before=_rewardTargetRead(groups[i],c);
  if(typeof applyMuts==="function")applyMuts(rec.tokens.join(""));
  var cAfter=(worldState&&worldState.character)||c,landed=[],missed=[];
  for(i=0;i<groups.length;i++){
    g=groups[i];
    var after=_rewardTargetRead(g,cAfter);
    var moved=(g.before!==null&&after!==null&&g.expect!==0&&(after-g.before)===g.expect);
    for(j=0;j<g.tokens.length;j++)(moved?landed:missed).push(g.tokens[j]);
  }
  if(!groups.length)missed=rec.tokens.slice();
  if(missed.length){
    var nothing=!landed.length;
    var phrase=(typeof w2WithheldSummary==="function"&&w2WithheldSummary(missed))||missed.join(" ");
    if(typeof console!=="undefined")console.warn("[reward] claim for "+rec.subject+(nothing?" AWARDED NOTHING":" only PARTLY awarded")+" \u2014 these tokens did not move their target: "+missed.join(" ")+(landed.length?(" (landed: "+landed.join(" ")+")"):"")+"; the claim is closed and the player was "+(nothing?"not paid":"paid only in part")+" (#215/#273)");
    if(typeof showToast==="function")showToast("\u26a0 "+(nothing?"That reward could not be awarded \u2014 nothing changed.":"Only part of that reward landed.")+" Missing: "+phrase+". See the console.",8000);
    if(typeof saveAll==="function")saveAll();
    return false;
  }
  if(typeof console!=="undefined")console.info("[reward] claim for "+rec.subject+" AWARDED: "+rec.tokens.join(" "));
  if(typeof showToast==="function")showToast("\u2726 Awarded"+((typeof w2WithheldSummary==="function"&&w2WithheldSummary(rec.tokens))?": "+w2WithheldSummary(rec.tokens):""));
  if(typeof saveAll==="function")saveAll();
  return true;
}
function rewardClaimDecline(id){
  var rec=_rewardClaimTake(id);
  if(!rec)return false;
  if(typeof console!=="undefined")console.info("[reward] claim for "+rec.subject+" DECLINED by the player: "+rec.tokens.join(" "));
  if(typeof saveAll==="function")saveAll();
  return true;
}
function itemDefAccept(key){
  if(typeof worldState==="undefined"||!worldState||!worldState.pendingItemDefs)return false;
  var i,p=null;
  for(i=0;i<worldState.pendingItemDefs.length;i++){if(worldState.pendingItemDefs[i].key===key){p=worldState.pendingItemDefs[i];break;}}
  if(!p)return false;
  worldState.pendingItemDefs.splice(i,1);
  if(!worldState.itemBible)worldState.itemBible=keyedDict();
  if(!itemDefOverlayReplaceable(key)){if(typeof console!=="undefined")console.warn("[items] accept refused — '"+key+"' already canon (write-once, #81)");return false;}
  var prior=worldState.itemBible[key];
  if(prior){/* #294B ②: replacing a classification-only overlay — its DISPLAY fields (#157) survive unless the proposal carries its own */
    if(prior.inventoryCategories&&!p.entry.inventoryCategories)p.entry.inventoryCategories=prior.inventoryCategories;
    if(prior.aliases&&!p.entry.aliases)p.entry.aliases=prior.aliases;
    ["magical","description","weight"].forEach(function(k){
      if(ownValue(prior,k)!=null&&p.entry[k]==null)p.entry[k]=prior[k];
    });
    if(typeof console!=="undefined")console.info("[items] classification-only overlay for '"+key+"' replaced by the accepted proposal (#294B)");
  }
  worldState.itemBible[key]=p.entry;
  if(typeof console!=="undefined")console.info("[items] item canon ACCEPTED: "+p.name+" ("+p.entry.category+")");
  if(typeof saveAll==="function")saveAll();
  return true;
}
function itemDefDecline(key){
  if(typeof worldState==="undefined"||!worldState||!worldState.pendingItemDefs)return false;
  var i;
  for(i=0;i<worldState.pendingItemDefs.length;i++){
    if(worldState.pendingItemDefs[i].key===key){
      var p=worldState.pendingItemDefs.splice(i,1)[0];
      if(typeof console!=="undefined")console.warn("[items] item canon DECLINED by the player: "+p.name+" — proposal dropped, nothing written (#81)");
      if(typeof saveAll==="function")saveAll();
      return true;
    }
  }
  return false;
}
// HTML string out, no DOM and no globals beyond escHtml. So BOTH the in-game click-card
// (showCapabilityCard, ui.js) and the standalone bible_study.html viewer render from THIS one
// function — one render, two hosts. CSS vars carry app-theme fallbacks so it looks right in either.
// #644 (owner 2026-10-18: "all spells that affect a player get listed under conditions"): the duration of a lasting effect a
// capability leaves ON ITS CASTER — the bible's duration string when the entry targets the self (alone or "self and allies",
// never "self OR someone") and lasts beyond the moment; null for an instant, a single round (gone before the next turn), a
// passive that is always on (a trait, not a condition), or a target that may be someone else. Pure over the bible entry; the
// SPELL_USED writer (tag_table.js) files the player's own casts with it, the CONDITION doc line carries everything else.
var OWN_SPELL_CAUSE="own spell: ";/* the cause the engine writes on a condition it filed itself — the marker the merge, the re-cast guard and the long-rest sweep key on */
function capabilityLastingSelf(entry){
  if(!entry)return null;
  var t=String(entry.targets||"").trim(),d=String(entry.duration||"").trim().replace(/[.\s]+$/,""),cost=String(entry.cost||"");/* review 2026-10-19: an overlay's GM prose arrives with trailing periods */
  if(!/^(self|you)\b/i.test(t)||/\bor\b/i.test(t))return null;/* "you + up to 10 willing creatures" is on the player too; "you or an ally" is not provably */
  if(/passive/i.test(cost))return null;
  if(entry.kind==="spell"&&Number(entry.tier)===0)return null;/* a cantrip's moment never reaches the sheet (Thaumaturgy's "self / nearby" was the one base false positive) */
  if(!d||/^(instant|instantaneous|n\/a|none|-|always on|permanent|as the spell)\b/i.test(d))return null;
  if(/^(1|one|a|single)\s+(round|turn)\b/i.test(d)||/^until (the (start|end) of )?your next turn\b/i.test(d))return null;/* gone before the next turn, whatever the wording */
  return d;
}
// The words a GM reuses when naming a spell's EFFECT rather than the spell: the whole name, and each word of five letters or more
// cut to its first five ("Disguise Self" → "disguise self", "disgu"; "Blur" → "blur"), so a same-response "Disguised as a guard"
// or "Blurred outline" is recognised as this cast while "herself" never matches Self. Same-response only — across turns the
// merge wants the full name ("blood" in a wound's cause must never fold into Blood Armor).
function ownSpellStems(name){var nm=String(name||"").toLowerCase().trim(),w=nm.split(/\s+/),out=[nm],i;if(w.length>1)for(i=0;i<w.length;i++)if(w[i].length>=5)out.push(w[i].slice(0,5));return out;}
function conditionMentionsSpell(text,name){var s=String(text||"").toLowerCase(),st=ownSpellStems(name),i;for(i=0;i<st.length;i++)if(st[i]&&s.indexOf(st[i])>=0)return true;return false;}
// A long rest outlasts every effect the engine files for itself (minutes and hours — the bible's self-spell durations): drop
// them and name what faded. GM-filed conditions are untouched — their durations are the GM's to judge (the audit asks).
function restClearOwnSpellConditions(c){var kept=[],faded=[],i;if(!c||!c.conditions)return faded;for(i=0;i<c.conditions.length;i++){var cd=c.conditions[i];if(cd&&String(cd.cause||"").indexOf(OWN_SPELL_CAUSE)===0)faded.push(cd.name);else kept.push(cd);}if(faded.length)c.conditions=kept;return faded;}
// #649: the party-wide sweep both rest paths call — the hero's names bare, each living companion's suffixed "(Name)"; a dead
// companion gets nothing from a rest (owner ruling 2026-07-16), so their sheet is left as it fell.
// B47 (2026-10-20, Frizwick t36–t38): a typed action while a roll is pending used to let the check lapse SILENTLY (#329 —
// delete, a console line, nothing told the GM). The GM read the silence as "ability named, no die" and carried it to the next,
// ordinary shot. The lapse now ARMS checkAnsweredPing — the one-shot CHECK ANSWERED note (api.js) rides the SAME prompt as
// the answering action, since sendAction lapses before it builds the notes. Pure over worldState; sendAction's one call.
function checkLapseToAction(text){
  var chk=(typeof worldState!=="undefined"&&worldState)?worldState.pendingCheck:null;if(!chk)return false;
  delete worldState.pendingCheck;
  worldState.checkAnsweredPing={turn:worldState.turn,label:chk.label,mod:chk.mod||0,dc:(chk.dc!=null?chk.dc:null)};
  if(typeof console!=="undefined")console.info("[dice] #329 pending "+worldState.turn+" check lapsed — the player acted instead of rolling ("+String(text||"").slice(0,60)+"); B47: the GM is told this turn");
  return true;
}
// #677 (owner 2026-10-30: "it's too easy to miss the 'roll?' dialog — make it a modal"; the ruling "block typing"): the roll
// modal's body, the pure half of showRollModal (ui-modals.js). The label is MODEL TEXT and is escaped; the formula is rebuilt
// from the parsed integers exactly as the story card's is (diceTxt, api.js), never model text; the damage line only when the
// check carries dice (#654). EXACTLY two ways out and no third: the die (roll-modal-roll → rollPendingCheck) and Hold back
// (roll-modal-hold → reconsiderPendingCheck) — the composer, the tabs and the menus wait behind the backdrop.
/* #758 (owner 2026-11-14, the first damage-only roll: "the die modal opened, but no die was available to roll"): the dice
   that lie ready under the roll modal are the dice the click will throw — the d20 for a check, the DAMAGE dice for a
   damage-only roll (#754 laid none, so the modal stood over an empty floor). Pure; showRollModal's one read. */
/* #759 THE DICE REVEAL THE ROLL (owner 2026-11-14: "I haven't rolled for damage yet, but I know it's going to be a 2 as the
   values are already printed... drawing the values first removes all sense of agency from the player"; rulings by chips:
   the damage dice throw right after the d20 lands, and the GM's reply is held until the dice rest). Mechanism: the click
   rolled every number at once (as it must — the turn is sent at once) and PAINTED them at once, on the story card, before a
   die had moved; the damage waited on a second click while the card and then the GM's prose already said it.
   The numbers are still rolled at the click and the turn is still sent at once. What changes is what is SHOWN: a reveal
   has a stage — "cast" (the dice are in the air: no number), "d20" (the d20 has landed: its result, the damage still to
   come), "all" — that only a die coming to rest advances. sendAction waits on it before it shows the reply
   (diceRevealWait), so the prose never outruns the dice. A page with no dice (Car Mode, reduced motion, a failed start)
   begins at "all": nothing is held. One reveal at a time; a new one finishes the old. Session state, never saved. */
var _diceReveal=null;
function diceRevealBegin(result,live){diceRevealFinish();var rev={r:result,stage:live?"cast":"all",waiters:[]};if(live)_diceReveal=rev;return rev;}
function diceRevealStage(){return _diceReveal?_diceReveal.stage:"all";}
/* Advances THE reveal in force (a stale one is refused); reaching "all" finishes it and lets the reply through. */
function diceRevealAdvance(rev,stage){if(!rev||rev!==_diceReveal)return false;rev.stage=stage;if(stage==="all")diceRevealFinish();return true;}
function diceRevealFinish(){var rev=_diceReveal,i;if(!rev)return;_diceReveal=null;rev.stage="all";var w=rev.waiters;rev.waiters=[];for(i=0;i<w.length;i++){try{w[i]();}catch(e){if(typeof console!=="undefined")console.warn("[dice] #759 a reveal waiter threw: "+(e&&e.message||e));}}}
/* Resolves when no reveal is in force: at once without one. */
function diceRevealWait(){return new Promise(function(done){if(!_diceReveal)done();else _diceReveal.waiters.push(done);});}
function rollReadyDice(chk){var out=[],i;if(chk&&chk.dmgOnly&&chk.dmg){for(i=0;i<chk.dmg.n;i++)out.push({type:"d"+chk.dmg.sides});return out;}return [{type:"d20"}];}
function rollModalHtml(chk){
  if(!chk||!chk.label)return "";
  var only=!!(chk.dmgOnly&&chk.dmg),formula=only?chk.dmg.text+" damage":"d20"+(chk.mod?(chk.mod>0?"+":"")+chk.mod:"")+(chk.dc!=null?" vs DC "+chk.dc:"");/* #754: a damage-only roll shows its dice, never a d20 */
  return "<div style='font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--t2);margin-bottom:6px;'>"+escHtml(chk.label)+"</div>"
    +"<div style='font-size:20px;color:var(--acc);font-weight:bold;margin-bottom:6px;'>"+escHtml(formula)+"</div>"
    +(chk.dmg&&chk.dmg.text&&!only?"<div style='font-size:14px;color:var(--t1);margin-bottom:6px;'>"+escHtml(chk.dmg.text)+" on a hit</div>":"")
    +(chk.stake?"<div id='roll-modal-stake' style='font-size:13px;color:var(--t0);line-height:1.5;margin-bottom:14px;'><span style='font-size:10px;text-transform:uppercase;letter-spacing:.08em;color:var(--t2);display:block;margin-bottom:2px;'>At stake</span>"+escHtml(chk.stake)+"</div>"/* #750: the stake the GM named in the tag, before the roll \u2014 model text, escaped */
      :"<div style='font-size:12px;color:var(--t2);line-height:1.5;margin-bottom:14px;'>The Game Master waits on your die.</div>")
    +"<div style='display:flex;gap:8px;'><button class='qa' id='roll-modal-roll' style='flex:2;min-height:48px;font-size:16px;font-weight:bold;background:var(--acc);color:var(--on-acc);border:none;'>&#127922; Roll</button>"
    +"<button class='qa' id='roll-modal-hold' style='flex:1;min-height:48px;' title='No roll is made; say what you do instead'>Hold back</button></div>";
}
function restClearPartyOwnSpellConditions(){var out=[],i,j,h=restClearOwnSpellConditions(worldState.character);for(i=0;i<h.length;i++)out.push(h[i]);var p=(typeof livingPartyCompanions==="function")?livingPartyCompanions():[];for(i=0;i<p.length;i++){var f=restClearOwnSpellConditions(p[i].charSheet);for(j=0;j<f.length;j++)out.push(f[j]+" ("+p[i].name+")");}return out;}
// #648 (owner 2026-10-19): the pure halves of the LASTING ABILITY ask (buildLastingAbilityNote, api.js). An ability has no
// use tag, so the engine cannot file it the way #644 files a cast; it can only notice the ability being NAMED and ask.
// lastingAbilitiesOnSheet: the sheet's ABILITIES list (never its spells — a cast is #644's, filed off [SPELL_USED:]) whose
// bible entry lasts on the self — name without any "(…)" suffix, the bible's duration (the bible's `kind` is cosmetic; the
// sheet's list is the axis). conditionStandsFor: a condition on the sheet already
// names it (name or cause, the #644 stems — the safe direction is silence). lastingAbilityNamed: the trigger — the whole
// name; a word of it that is hyphenated or LASTING_ABILITY_TOKEN_MIN+ letters ("seventy-two", "camouflage" — never
// "shield" or "spirit", said in every fight); or, for a companion, any word of their name beside a #644 stem ("Ammut,
// change your shape"). A shift nobody names is not caught — the row says so.
function lastingAbilitiesOnSheet(sheet){var out=[],ab=(sheet&&sheet.abilities)||[],i;for(i=0;i<ab.length;i++){var nm=ab[i]&&ab[i].nm;if(!nm)continue;var e=(typeof capabilityLookup==="function")?capabilityLookup(nm):null;if(!e)continue;var d=capabilityLastingSelf(e);if(d)out.push({nm:String(nm).replace(/\s*\(.*\)/,"").trim(),dur:d});}return out;}
function conditionStandsFor(sheet,name){var l=(sheet&&sheet.conditions)||[],i;for(i=0;i<l.length;i++){var cd=l[i];if(cd&&(conditionMentionsSpell(cd.name,name)||conditionMentionsSpell(cd.cause,name)))return true;}return false;}
function lastingAbilityWordRe(tok){return new RegExp("\\b"+String(tok).replace(/[.*+?^${}()|[\]\\]/g,"\\$&").replace(/-/g,"[-\\s]").replace(/\s+/g,"\\s+")+"\\b","i");}
function lastingAbilityWhoNamed(text,who){var s=String(text||""),wn=String(who||"").split(/\s+/),i;for(i=0;i<wn.length;i++){var wt=wn[i].replace(/^[^a-z0-9]+|[^a-z0-9]+$/gi,"");if(wt.length>=3&&lastingAbilityWordRe(wt).test(s))return true;}return false;}/* any word of the name, three letters up — "Morwen" for Morwen Zethran */
function lastingAbilityNamed(text,name,who){
  var s=String(text||""),nm=String(name||"").trim(),i,j;if(!s||!nm)return false;
  if(lastingAbilityWordRe(nm).test(s))return true;
  var w=nm.split(/\s+/);for(i=0;i<w.length;i++){var tok=w[i].replace(/^[^a-z0-9]+|[^a-z0-9]+$/gi,"");if(!tok)continue;
    if(tok.indexOf("-")>0||tok.length>=LASTING_ABILITY_TOKEN_MIN){if(lastingAbilityWordRe(tok).test(s))return true;}}
  if(who&&lastingAbilityWhoNamed(s,who)){var st=ownSpellStems(nm),low=s.toLowerCase();for(j=1;j<st.length;j++)if(st[j]&&low.indexOf(st[j])>=0)return true;}
  return false;
}
function bibleCardHTML(name,e){
  if(!e)return '<div style="padding:20px 24px;color:var(--t2,#999);font-size:13px;">No canonical entry yet for <b>'+escHtml(name)+'</b>.</div>';
  var base=String(name||"").replace(/\s*\(.*\)/,"").trim();
  var kindLabel=e.kind==="ability"?"Ability":"Spell";
  var tierLabel=(e.tier===0||e.tier==null)?(e.kind==="ability"?"":"Cantrip"):("Tier "+escHtml(String(e.tier)));/* H13 */
  var chip="display:inline-block;font-size:10px;text-transform:uppercase;letter-spacing:.06em;padding:2px 7px;border-radius:10px;margin-right:6px;";
  var badges='<span style="'+chip+'background:var(--bg3,#2a2a2a);color:var(--t1,#ccc);">'+kindLabel+(tierLabel?" &middot; "+tierLabel:"")+'</span>';
  badges+= e.isMagical
    ? '<span style="'+chip+'background:rgba(150,90,180,.25);color:var(--magic-ink,#c99be0);">&#10022; magical</span>'
    : '<span style="'+chip+'background:var(--bg3,#2a2a2a);color:var(--t2,#999);">mundane</span>';
  if(e.category&&e.category.length){for(var ci=0;ci<e.category.length;ci++)badges+='<span style="'+chip+'background:rgba(184,147,90,.22);color:var(--acc,#b8935a);">'+escHtml(e.category[ci])+'</span>';}
  // Fixed attribute set — every card shows all 6, "N/A" where inapplicable (no row-count variance,
  // and the GM can never query an attribute that isn't there). Order is canonical.
  function row(k,v){return '<tr><td style="padding:3px 10px 3px 0;color:var(--t2,#999);white-space:nowrap;vertical-align:top;">'+k+'</td><td style="padding:3px 0;color:var(--t1,#ddd);">'+escHtml(v||"N/A")+'</td></tr>';}
  var rows=row("Cost",e.cost)+row("Range",e.range)+row("Targets",e.targets)+row("Duration",e.duration)+row("Save",e.save)+row("Damage",e.dice);
  return '<div style="padding:22px 24px;">'
    +'<div style="font-size:18px;font-weight:bold;color:var(--t0,#f0f0f0);margin-bottom:8px;">'+escHtml(base)+'</div>'
    +'<div style="margin-bottom:14px;">'+badges+'</div>'
    +(rows?'<table style="border-collapse:collapse;font-size:12px;margin-bottom:14px;">'+rows+'</table>':'')
    +'<div style="font-size:13px;color:var(--t1,#ccc);line-height:1.55;">'+escHtml(e.effect||"")+'</div>'
    +'</div>';
}
// itemCardHTML (#295) — bibleCardHTML's ITEM sibling: the ONE pure renderer for the inventory
// click-card. The raw carried string is the title (instance truth — counts and provenance stay
// visible); the itemLookup entry supplies TYPE canon. Canon-less items render HONESTLY — no
// guessed fields; the carried string's own inline "—" description, when present, is shown as
// what the sheet already says, and the card points at the 📖 Define path instead of inventing.
function itemMagicMark(info){
  if(!info.identified)return '<span title="Unidentified" aria-label="Unidentified" style="color:var(--t2)">? </span>';
  return info.magical?'<span title="Magical" aria-label="Magical" style="color:var(--acc);margin-right:4px;">&#10022;</span>':"";
}
function itemCardHTML(raw,e,info){
  var chip="display:inline-block;font-size:10px;text-transform:uppercase;letter-spacing:.06em;padding:2px 7px;border-radius:10px;margin-right:6px;";
  var title='<div style="font-size:17px;font-weight:bold;color:var(--t0,#f0f0f0);margin-bottom:8px;">'+escHtml(String(raw||""))+'</div>';
  var desc=info?info.description:e&&e.description,magic=info?info.magical:e&&e.magical===true;
  function section(label,body){
    return '<div style="margin:10px 0 4px;color:var(--t2);font-size:11px;text-transform:uppercase;letter-spacing:.07em;">'+label+'</div><div style="font-size:13px;color:var(--t1);line-height:1.5;">'+escHtml(body)+'</div>';
  }
  var appearance=desc?section("Description",desc):"";
  if(info&&!info.identified)return '<div style="padding:22px 24px;">'+title+'<div style="color:var(--t2);">Unidentified</div>'+appearance+'</div>';
  if(!e){
    var m=String(raw||"").match(/[—–]\s*(.+)$/);
    return '<div style="padding:22px 24px;">'+title
      +'<div style="font-size:13px;color:var(--t2,#999);line-height:1.55;">No canon recorded for this item yet.'+(m?'':' Its story has not been pinned down yet.')+'</div>'
      +(m?'<div style="font-size:13px;color:var(--t1,#ccc);line-height:1.55;margin-top:10px;">'+escHtml(m[1])+'</div>':'')
      +'</div>';
  }
  var badges='<span style="'+chip+'background:rgba(184,147,90,.22);color:var(--acc,#b8935a);">'+escHtml(e.category||"")+'</span>';
  if(e.inventoryCategories&&e.inventoryCategories.length&&e.inventoryCategories[0]!==e.category)badges+='<span style="'+chip+'background:var(--bg3,#2a2a2a);color:var(--t2,#999);">'+escHtml(e.inventoryCategories[0])+'</span>';
  function row(k,v){return '<tr><td style="padding:3px 10px 3px 0;color:var(--t2,#999);white-space:nowrap;vertical-align:top;">'+k+'</td><td style="padding:3px 0;color:var(--t1,#ddd);">'+escHtml(v||"N/A")+'</td></tr>';}
  var rows=row("Uses",e.uses)+row("Value",e.value);
  if(info&&info.totalValueCp!==null&&info.kind==="stack")rows+=row("Stack value",fmtCoin(info.totalValueCp));
  if(info&&info.totalWeight!=null)rows+=row("Weight",String(+info.totalWeight.toFixed(4))+" lb"+(info.kind==="stack"?" ("+info.weight+" lb each)":""));
  return '<div style="padding:22px 24px;">'+title
    +'<div style="margin-bottom:14px;">'+badges+(magic?'<strong style="color:var(--acc);font-size:12px;">&#10022; Magical</strong>':'')+'</div>'
    +'<table style="border-collapse:collapse;font-size:12px;margin-bottom:14px;">'+rows+'</table>'
    +appearance+section("Effect",e.effect&&e.effect!=="N/A"?e.effect:"Classification only — no effect canon recorded yet.")
    +'</div>';
}
// skillCardHTML (#52) — the shared skill-card renderer, bibleCardHTML's sibling. Pure:
// SKILLS row (data.js — stats/category live there) + SKILLS_BIBLE entry in, HTML out.
// Used by bible_study.html's Skills section; available to any future in-game click-card.
function skillCardHTML(skill,e){
  if(!skill)return"";
  var chip="display:inline-block;font-size:10px;text-transform:uppercase;letter-spacing:.06em;padding:2px 7px;border-radius:10px;margin-right:6px;";
  var badges='<span style="'+chip+'background:var(--bg3,#2a2a2a);color:var(--t1,#ccc);">'+escHtml(skill.cat||"")+'</span>';
  var st=(skill.stats||[]).join(" / ");
  if(st)badges+='<span style="'+chip+'background:rgba(184,147,90,.22);color:var(--acc,#b8935a);">'+escHtml(st)+'</span>';
  var ut=e&&e.untrained;
  if(ut==="no")badges+='<span style="'+chip+'background:rgba(180,80,80,.22);color:var(--trained-ink,#d09090);">trained only</span>';
  else if(ut==="hard")badges+='<span style="'+chip+'background:rgba(180,140,60,.22);color:var(--untrained-ink,#d0b070);">hard untrained</span>';
  return '<div style="padding:22px 24px;">'
    +'<div style="font-size:18px;font-weight:bold;color:var(--t0,#f0f0f0);margin-bottom:8px;">'+escHtml(skill.label||skill.id)+'</div>'
    +'<div style="margin-bottom:14px;">'+badges+'</div>'
    +'<div style="font-size:13px;color:var(--t1,#ccc);line-height:1.55;">'+escHtml(e?e.def:"No canonical entry yet.")+'</div>'
    +'</div>';
}

// ── STT name correction (#9 follow-up, v1.330) — "Frizwick becomes Physics" ─────────────────
// Speech recognizers map audio to THEIR vocabulary; fantasy names always lose ("Frizwick" →
// "physics", "Morwen" → "more when", "Ammut" → "a mutt"). Web Speech has no vocabulary hook, but
// we hold what the recognizer doesn't: the campaign's canonical name roster. These PURE functions
// (headless-testable — the thresholds are pinned by a mangle-pair battery in engine-tests) fix a
// transcript by phonetic match against that roster. Containment: only roster names are ever
// substituted; ambiguous double-matches are SKIPPED; the corrected text lands in the input box
// where the player reviews it before sending.
//
// Two-layer match, tuned on the battery:
//   layer 1 (recall):    consonant-skeleton keys (sttPhoneticKey) within edit distance 2
//   layer 2 (precision): the vowel-preserving FOLDED forms within distance ceil(maxLen/2)
// plus a first-sound gate (keys share their leading consonant) and a length window.
function sttFold(w){
  w=String(w||"").toLowerCase().replace(/[^a-z]/g,"");
  if(!w)return"";
  return w.replace(/ph/g,"f").replace(/wh/g,"w").replace(/wr/g,"r").replace(/kn/g,"n").replace(/gn/g,"n")
          .replace(/qu/g,"kw").replace(/x/g,"ks").replace(/ck/g,"k").replace(/tch/g,"ch").replace(/dg/g,"j")
          .replace(/c(?=[eiy])/g,"s").replace(/c/g,"k").replace(/z/g,"s").replace(/v/g,"f")
          .replace(/b/g,"p").replace(/d/g,"t").replace(/g/g,"k").replace(/j/g,"ch");
}
function sttPhoneticKey(word){
  var w=sttFold(word);
  if(!w)return"";
  var key=w.charAt(0)+w.slice(1).replace(/[aeiouyhw]/g,""),out="",i;
  for(i=0;i<key.length;i++){if(key.charAt(i)!==out.charAt(out.length-1))out+=key.charAt(i);}
  return out;
}
function sttLev(a,b){
  var m=a.length,n=b.length,i,j;
  if(!m)return n;if(!n)return m;
  var prev=[],cur=[];
  for(j=0;j<=n;j++)prev[j]=j;
  for(i=1;i<=m;i++){
    cur[0]=i;
    for(j=1;j<=n;j++){
      var cost=a.charAt(i-1)===b.charAt(j-1)?0:1;
      cur[j]=Math.min(prev[j]+1,cur[j-1]+1,prev[j-1]+cost);
    }
    var t=prev;prev=cur;cur=t;
  }
  return prev[n];
}
// Common-word protection: a single spoken token that IS a common English word is almost never a
// mangled name (the recognizer's whole failure mode is snapping TO these words — but when the
// player actually says one, rewriting it is worse than any missed correction). Tuned by the
// engine-test battery: every false positive it produced ("about"→Ammut, "and"→Ammut,
// "attack"→Aldus, "search"→Zethran, "market"→Morwen) is a common word; no true mangle-pair is
// ("physics", "dairies", "fizzwick" are all rare in spoken commands). Bigram HALVES stay
// exempt — "more when"/"a mutt"/"sand point" are made of common words by nature; bigram safety
// comes from the perfect-skeleton requirement instead.
var STT_COMMON={about:1,after:1,again:1,against:1,ahead:1,all:1,along:1,also:1,always:1,and:1,any:1,anyone:1,anything:1,are:1,around:1,ask:1,attack:1,away:1,back:1,bag:1,be:1,before:1,begin:1,behind:1,below:1,beside:1,best:1,better:1,between:1,blade:1,block:1,body:1,both:1,bow:1,bread:1,break:1,bring:1,but:1,buy:1,call:1,camp:1,can:1,care:1,carefully:1,carry:1,cast:1,catch:1,cave:1,chase:1,check:1,city:1,climb:1,close:1,come:1,could:1,count:1,cover:1,cut:1,dagger:1,dark:1,day:1,deal:1,defend:1,did:1,dig:1,do:1,dodge:1,does:1,done:1,door:1,down:1,drag:1,draw:1,drink:1,drop:1,each:1,east:1,eat:1,edge:1,end:1,enter:1,even:1,ever:1,every:1,eyes:1,face:1,far:1,fast:1,fight:1,find:1,fire:1,first:1,fix:1,flee:1,floor:1,follow:1,food:1,foot:1,forest:1,forward:1,from:1,front:1,gate:1,get:1,give:1,go:1,goes:1,going:1,gold:1,good:1,grab:1,great:1,ground:1,guard:1,hand:1,has:1,have:1,head:1,hear:1,heal:1,held:1,help:1,her:1,here:1,hide:1,high:1,hill:1,him:1,his:1,hit:1,hold:1,home:1,horse:1,house:1,how:1,hurry:1,if:1,inn:1,inside:1,into:1,is:1,it:1,its:1,jump:1,just:1,keep:1,key:1,kill:1,knife:1,know:1,last:1,lead:1,leave:1,left:1,let:1,light:1,like:1,listen:1,little:1,lock:1,long:1,look:1,loot:1,low:1,make:1,man:1,many:1,map:1,mark:1,market:1,may:1,me:1,men:1,might:1,mine:1,more:1,most:1,mount:1,move:1,much:1,must:1,my:1,near:1,need:1,never:1,new:1,next:1,night:1,no:1,north:1,not:1,nothing:1,now:1,off:1,old:1,on:1,once:1,one:1,only:1,open:1,other:1,our:1,out:1,outside:1,over:1,own:1,pass:1,path:1,pay:1,pick:1,place:1,plan:1,point:1,potion:1,pull:1,push:1,put:1,quick:1,quiet:1,quietly:1,read:1,ready:1,rest:1,return:1,ride:1,ridge:1,right:1,river:1,road:1,rock:1,roll:1,room:1,rope:1,run:1,said:1,same:1,save:1,say:1,scout:1,search:1,see:1,sell:1,send:1,set:1,shield:1,ship:1,shoot:1,shop:1,short:1,should:1,show:1,side:1,signal:1,sit:1,sleep:1,slow:1,slowly:1,small:1,sneak:1,so:1,some:1,someone:1,something:1,soon:1,south:1,speak:1,spell:1,stab:1,stand:1,start:1,stay:1,steal:1,step:1,still:1,stone:1,stop:1,street:1,strike:1,such:1,swim:1,sword:1,take:1,talk:1,tavern:1,tell:1,than:1,that:1,the:1,their:1,them:1,then:1,there:1,these:1,they:1,think:1,this:1,those:1,three:1,through:1,throw:1,time:1,to:1,together:1,told:1,too:1,torch:1,toward:1,town:1,track:1,trade:1,trail:1,tree:1,try:1,turn:1,two:1,under:1,until:1,up:1,upon:1,us:1,use:1,very:1,view:1,village:1,wait:1,wake:1,walk:1,wall:1,want:1,warn:1,watch:1,water:1,way:1,we:1,weapon:1,wear:1,well:1,went:1,were:1,west:1,what:1,when:1,where:1,which:1,while:1,who:1,why:1,will:1,window:1,with:1,within:1,without:1,woman:1,wood:1,woods:1,word:1,work:1,would:1,yes:1,yet:1,you:1,your:1};
// Function words that may not LEAD a bigram (joining "the"+noun makes phantom names); "a" is
// deliberately allowed — "a mutt" → Ammut is a real recognizer split.
// #78 (2026-07-27): the menu/ordinal vocabulary joins STT_COMMON. The list already protected
// one/two/three/first/last/again but NOT second/third/option/repeat — so a roster holding
// "Theros" silently rewrote a spoken "third" into a name, eating the driver's pick (and, before
// Car Mode existed, mangling any ordinary "take the third door"). These are plain English words;
// by this table's own rule they are (almost) never a mangled fantasy name.
"second third fourth option options number choice choices repeat everything scene story".split(" ").forEach(function(w){ STT_COMMON[w]=1; });
var STT_BIGRAM_NOLEAD={the:1,to:1,of:1,in:1,on:1,at:1,is:1,it:1,and:1,or:1,for:1,with:1,my:1,we:1,he:1,she:1,they:1,i:1};
// One roster word ↔ one transcript candidate. Returns a match quality (lower = better) or -1.
function sttWordScore(candRaw,nameWord){
  var kC=sttPhoneticKey(candRaw),kN=sttPhoneticKey(nameWord);
  if(!kC||!kN)return -1;
  if(kC.charAt(0)!==kN.charAt(0))return -1;                       // first-sound gate
  var dK=sttLev(kC,kN),mK=Math.max(kC.length,kN.length);
  if(!(dK===0||(dK===1&&mK>=3)||(dK===2&&mK>=4)))return -1;       // layer 1: skeleton distance
  var fC=sttFold(candRaw),fN=sttFold(nameWord);
  if(Math.abs(fC.length-fN.length)>4)return -1;                    // length window
  var dF=sttLev(fC,fN),mF=Math.max(fC.length,fN.length);
  if(dF>Math.ceil(mF/2))return -1;                                 // layer 2: folded-form precision
  return dK*10+dF;                                                 // rank: skeleton first, folded tiebreak
}
// Canonical roster from live state: PC, NPCs (+aliases), memory keys (+aliases), locations.
// Returns [{word, full}] — `word` is the substitutable canonical token, `full` the source name.
function sttNameRoster(ws,mem){
  var seen=keyedDict(),out=[];
  function addName(full){
    if(!full)return;
    var parts=String(full).split(/\s+/),i;
    for(i=0;i<parts.length;i++){
      var w=parts[i].replace(/[^A-Za-z']/g,"");
      if(w.replace(/[^A-Za-z]/g,"").length<4)continue;             // short/honorific-ish tokens skipped
      var k=w.toLowerCase();
      if(!seen[k]){seen[k]=1;out.push({word:w,full:String(full)});}
    }
  }
  if(ws&&ws.character)addName(ws.character.name);
  var i,j;
  for(i=0;i<((ws&&ws.npcs)||[]).length;i++){var n=ws.npcs[i];addName(n.name);for(j=0;j<((n.aliases)||[]).length;j++)addName(n.aliases[j]);}
  if(mem&&mem.npcs){for(var k2 in mem.npcs){addName(k2);var als=mem.npcs[k2].aliases||[];for(j=0;j<als.length;j++)addName(als[j]);}}
  if(ws&&ws.world)addName(ws.world.location);
  if(mem&&mem.locations){for(var k3 in mem.locations)addName(k3);}
  return out;
}
// Correct a transcript against the roster. Bigrams first ("more when" → Morwen), then single
// tokens; exact roster words pass through untouched; an ambiguous tie between two DIFFERENT
// canonical words is skipped (never guess between people). Punctuation/casing of the
// surrounding text is preserved; substitutions use the roster's canonical casing.
// ── #113 §4a (DOC/Research/DOC_whisper_stt.html, user go 2026-08-03): the Whisper prompt bias ────────
// The cloud STT request never told Whisper the campaign's vocabulary, so fantasy nouns decoded
// to their nearest English homophones (Frizwick→Physics, Morwen→"more when") and the repair
// fell entirely on sttCorrectNames after the fact. This builds the words the campaign actually
// uses — party, roster, current place, live quest titles — deduped, budget-capped well under
// Whisper's ~224-token prompt window. PURE read; "" when no campaign is loaded (creation
// screen dictation gets no bias, correctly). Caution from the findings doc: a bias can also
// PULL — it may hallucinate a roster name into unrelated speech; that residual class is #77's
// confidence-gate territory, not a reason to stay silent about our own vocabulary.
function sttBiasPrompt(){
  if(typeof worldState==="undefined"||!worldState)return"";
  var parts=[],seen=keyedDict(),i;
  function add(nm){
    if(!nm)return;
    var k=String(nm).trim();
    if(!k||seen[k.toLowerCase()])return;
    seen[k.toLowerCase()]=1;parts.push(k);
  }
  try{
    if(worldState.character)add(worldState.character.name);
    var ns=worldState.npcs||[];for(i=0;i<ns.length;i++)add(ns[i]&&ns[i].name);
    if(worldState.world){add(worldState.world.location);add(worldState.world.sublocation);}
    var qs=worldState.questLog||[];for(i=0;i<qs.length;i++)add(qs[i]&&qs[i].title);
  }catch(e){return"";}
  var s=parts.join(", ");
  if(s.length>800){s=s.slice(0,800);var cut=s.lastIndexOf(", ");if(cut>0)s=s.slice(0,cut);}/* cap at a clean name boundary */
  return s;
}
// ── #77 confirm gate — the pure half (v1.548; design record DOC/Research/DOC_nonsense_filter.html §4) ──
// Layer 0: sttConfidence turns the OpenAI logprobs array (or nothing) into one 0..1 number.
// Layer 1-gate: sttSuspicion decides whether an utterance auto-sends or earns the Layer-2
// read-back. The thresholds are DELIBERATELY data — tune from the sttLogEvent record, never
// from vibes (the review's "measure, then tune" ruling).
var STT_CONF_MIN=0.66;    // transcript-level confidence below this = suspect
var STT_FAR_EDIT_SC=10;   // sttWordScore >= 10 means skeleton distance >=1 — a BOLD substitution
var STT_LOG_K="tnd_stt_log_v1",STT_LOG_CAP=100;
function sttConfidence(logprobs){
  if(!logprobs||!logprobs.length)return null;
  var s=0,n=0,i,lp;
  for(i=0;i<logprobs.length;i++){lp=logprobs[i]&&logprobs[i].logprob;if(typeof lp==="number"&&isFinite(lp)){s+=lp;n++;}}
  return n?Math.exp(s/n):null;
}
// The suspicion verdict. Reasons (each independently sufficient):
//   low-confidence        — the transcriber itself was unsure (conf===null NEVER flags: the
//                           native path often has no signal, and flagging everything is the
//                           confirmation-fatigue failure the literature warns about)
//   far-correction        — a unigram substitution at skeleton distance >=1 (physics→Frizwick):
//                           right or wrong, it rewrote a real word boldly — worth one "send it?"
//   common-bigram         — a bigram merge whose halves are ordinary words ("there is"→Daeris,
//                           the review's measured false-positive class; "more when"→Morwen pays
//                           the same toll, an accepted trade)
//   multiple-corrections  — two+ substitutions in one utterance
//   unknown-name          — a mid-utterance capitalized noun matching no roster word (cloud
//                           transcripts capitalize proper nouns; the bias-prompt PULL class)
function sttSuspicion(text,corrections,conf,roster){
  var reasons=[],i;
  if(typeof conf==="number"&&conf<STT_CONF_MIN)reasons.push("low-confidence");
  var corr=corrections||[];
  if(corr.length>=2)reasons.push("multiple-corrections");
  for(i=0;i<corr.length;i++){
    if(!corr[i].bigram&&corr[i].sc>=STT_FAR_EDIT_SC&&reasons.indexOf("far-correction")<0)reasons.push("far-correction");
    if(corr[i].bigram&&reasons.indexOf("common-bigram")<0){
      var h=String(corr[i].from||"").toLowerCase().split(/\s+/);
      if((h[0]&&STT_COMMON[h[0]])||(h[1]&&STT_COMMON[h[1]]))reasons.push("common-bigram");
    }
  }
  var toks=String(text||"").split(/\s+/);
  for(i=1;i<toks.length;i++){
    if(/^i['’]/i.test(toks[i])||toks[i]==="I")continue;            // I'll / I'm / bare I are never names
    var a=toks[i].replace(/[^A-Za-z]/g,"");
    if(a.length<3||!/^[A-Z][a-z]/.test(a)||STT_COMMON[a.toLowerCase()])continue;
    var known=false,ri;
    if(roster){for(ri=0;ri<roster.length;ri++){if(roster[ri].word.toLowerCase()===a.toLowerCase()){known=true;break;}}}
    if(!known){reasons.push("unknown-name");break;}
  }
  return {suspicious:reasons.length>0,reasons:reasons};
}
// Layer-0 measurement channel — the ring the review found missing ("measure, then tune" had
// nothing to read). Compact entries only (counts + reasons + outcome, never the transcript);
// read it back in the console via sttLogAll().
function sttLogEvent(e){
  try{
    var raw=(typeof store!=="undefined")?store.get(STT_LOG_K):null;
    var arr=raw?JSON.parse(raw):[];
    arr.push(e);
    if(arr.length>STT_LOG_CAP)arr=arr.slice(arr.length-STT_LOG_CAP);
    store.set(STT_LOG_K,JSON.stringify(arr));
  }catch(err){if(typeof console!=="undefined")console.warn("[stt] log write failed:",err&&err.message);}
}
function sttLogAll(){
  try{var raw=(typeof store!=="undefined")?store.get(STT_LOG_K):null;return raw?JSON.parse(raw):[];}catch(e){return [];}
}
function sttCorrectNames(text,roster,collector){
  if(!text||!roster||!roster.length)return text;
  var toks=String(text).split(/(\s+)/),i,r;   // words + separator tokens interleaved
  function alpha(s){return String(s||"").replace(/[^A-Za-z]/g,"");}
  function best(cand){
    var b=null,tie=false;
    for(var ri=0;ri<roster.length;ri++){
      var sc=sttWordScore(cand,roster[ri].word);
      if(sc<0)continue;
      if(b===null||sc<b.sc){b={sc:sc,word:roster[ri].word};tie=false;}
      else if(sc===b.sc&&roster[ri].word.toLowerCase()!==b.word.toLowerCase())tie=true;
    }
    return (b&&!tie)?b:null;
  }
  function isRosterWord(cand){
    var c=cand.toLowerCase();
    for(var ri=0;ri<roster.length;ri++){if(roster[ri].word.toLowerCase()===c)return true;}
    return false;
  }
  function subst(tok,canon){
    // keep leading/trailing punctuation around the alpha core
    return tok.replace(/[A-Za-z][A-Za-z']*/,canon);
  }
  for(i=0;i<toks.length;i++){
    var w1=alpha(toks[i]);
    if(!w1)continue;
    if(isRosterWord(w1))continue;                                  // already canonical
    // bigram first: this word + the next word joined (recognizers split names into real words).
    // Bigrams demand a PERFECT phonetic-skeleton match (sc<10 ⇒ key distance 0) — every real
    // split-name pair is exact at the skeleton level ("more when"→Morwen, "a mutt"→Ammut,
    // "sand point"→Sandpoint), and every battery false positive ("the wards"→Daeris) was not.
    var ni=i+2;                                                    // toks[i+1] is the separator
    var w2=ni<toks.length?alpha(toks[ni]):"";
    if(w2&&!isRosterWord(w2)&&(w1.length+w2.length)>=4&&!STT_BIGRAM_NOLEAD[w1.toLowerCase()]){
      var bg=best(w1+w2);
      if(bg&&bg.sc<10){                                            // perfect skeleton only
        toks[i]=subst(toks[i],bg.word);toks[i+1]="";toks[ni]=toks[ni].replace(/[A-Za-z][A-Za-z']*/,"");
        if(collector)collector.push({from:w1+" "+w2,to:bg.word,sc:bg.sc,bigram:true});/* #77 Layer-0 record */
        if(typeof console!=="undefined")console.info("[stt] name-corrected: \""+w1+" "+w2+"\" → "+bg.word);
        continue;
      }
    }
    if(w1.length<3)continue;                                       // too short to judge alone
    if(STT_COMMON[w1.toLowerCase()])continue;                      // a common word the player said is (almost) never a mangled name
    var sg=best(w1);
    if(sg){
      toks[i]=subst(toks[i],sg.word);
      if(collector)collector.push({from:w1,to:sg.word,sc:sg.sc,bigram:false});/* #77 Layer-0 record */
      if(typeof console!=="undefined")console.info("[stt] name-corrected: \""+w1+"\" → "+sg.word);
    }
  }
  return toks.join("").replace(/\s{2,}/g," ");
}

// ── #130: prior-campaign story-beat boundary ────────────────────────────────────────────────
// storyBeats ride the character schema across campaign imports BY DESIGN (carried history is a
// user-ruled feature, never pruned) — but until v1.527 they carried no campaign stamp, so an
// imported character's beats displayed foreign turn numbers as if they were this campaign's
// timeline (the field case: Ammut's sheet showed a "turn 1391" beat in a campaign at turn 1385;
// an external reviewer read it as branch contamination). New beats stamp camp:campName at write
// (the fileCoreMemory pattern). For legacy unstamped beats, this helper finds the provable
// import boundary from the append-only order rule: beats written IN this campaign are exactly
// the maximal trailing run whose turns never decrease and never exceed the campaign's current
// turn (in-campaign writes append in turn order; a violation can only come from an imported
// prefix). Conservative by construction — an all-monotonic history (never imported, or an
// import whose numbering happens to blend in) returns 0, i.e. everything renders as native;
// beats are only ever labeled foreign when the order proves it.
function priorBeatBoundary(beats,currentTurn){
  if(!beats||!beats.length)return 0;
  var cur=Number(currentTurn);if(!isFinite(cur))cur=Infinity;
  var b=beats.length,next=Infinity,i;
  for(i=beats.length-1;i>=0;i--){
    var t=Number(beats[i]&&beats[i].turn)||0;
    if(t>cur||t>next)break;                 // order violation or future turn → everything before is pre-import
    next=t;b=i;
  }
  return b;
}

// ─── #17: drift health readout ──────────────────────────────────────────────────────────────
// LEADING indicators over the anti-drift stack, computed from data the save already carries
// (healthLog ring, tagLog ring, questLog, W2 state). Pure read — no writes, no prompt contact.
// ONE renderer: the membar dot (updateHealthDot, ui-panels.js) and the detail modal
// (showHealthModal, ui-modals.js) are thin DOM shells over this function (the csSheetSections
// one-renderer rule). Levels: "ok" | "warn" | "bad" | "na" (not enough data / not applicable).
// Every threshold below targets a MEASURED failure class, named inline.
// P2-03: expensive byte measurement is opt-in so the tiny membar dot never JSON-stringifies a
// mature save on every syncUI. The modal passes `withGrowth=true`; logical slices deliberately
// overlap (this is diagnosis, not accounting) and nothing here trims, compacts, or writes.
function healthGrowthTelemetry(ws,mem){
  var stores=[];
  function bytes(v){
    var s;try{s=JSON.stringify(v);}catch(e){return null;}
    if(s===undefined)return 0;
    var n=0,i,c;
    for(i=0;i<s.length;i++){
      c=s.charCodeAt(i);
      if(c<=127)n++;
      else if(c<=2047)n+=2;
      else if(c>=55296&&c<=56319&&i+1<s.length&&s.charCodeAt(i+1)>=56320&&s.charCodeAt(i+1)<=57343){n+=4;i++;}
      else n+=3;
    }
    return n;
  }
  function add(id,label,value,count,unit){stores.push({id:id,label:label,bytes:bytes(value),count:count,unit:unit});}
  ws=ws||{};
  var tr=Array.isArray(ws.transcript)?ws.transcript:[],ql=Array.isArray(ws.questLog)?ws.questLog:[],roster=Array.isArray(ws.npcs)?ws.npcs:[];
  add("transcript","Sacred transcript",tr,tr.length,"entries");
  add("quest-log","Live quest journal",ql,ql.length,"quests");
  add("roster","World NPC roster",roster,roster.length,"NPCs");
  if(mem){
    var mn=mem.npcs&&typeof mem.npcs==="object"?mem.npcs:{};
    var mq=mem.quests&&typeof mem.quests==="object"?mem.quests:{};
    var map=mem.map&&typeof mem.map==="object"?mem.map:{};
    var nodes=map.nodes&&typeof map.nodes==="object"?map.nodes:{};
    var arch=mem.archive&&typeof mem.archive==="object"?mem.archive:{};
    var archCount=0,ak=Object.keys(arch),i,v;
    for(i=0;i<ak.length;i++){v=arch[ak[i]];if(Array.isArray(v))archCount+=v.length;else if(v&&typeof v==="object")archCount+=Object.keys(v).length;else if(v!=null)archCount++;}
    add("npc-memory","Remembered NPCs",mn,Object.keys(mn).length,"NPCs");
    add("quest-history","Quest history",mq,Object.keys(mq).length,"quests");
    add("map","Location map",map,Object.keys(nodes).length,"nodes");
    add("archive","Memory archive",arch,archCount,"records");
  }
  return stores;
}
// #371: successes / filed rolls over the last window of the dice record (#350). Pure.
function diceOutcomeRatio(ws,window){var log=(ws&&ws.diceLog)||[],n=(typeof window==="number")?window:40,i,filed=0,s=0,f=0;
  for(i=Math.max(0,log.length-n);i<log.length;i++){var o=String(log[i].outcome||"").toLowerCase();if(!o)continue;if(/succ|pass|hit|crit/.test(o)){filed++;s++;}else if(/fail|miss/.test(o)){filed++;f++;}}
  return {filed:filed,successes:s,failures:f};}
// The tag ring bounds what the display can know; an older dice failure cannot certify
// that no intervening HP loss or expense was evicted. No state is written by this measurement.
function turnsSinceRisk(ws){
  ws=ws||{};var now=ws.turn||0,cap=typeof TAG_LOG_CAP==="number"?TAG_LOG_CAP:40;
  var tl=ws.tagLog||[],dl=ws.diceLog||[],seen=keyedDict(),last=-1,kind=null,i,j,e,age;
  var rules=[
    {tag:"HP",pattern:/^Took [1-9][0-9]* damage$/,kind:"HP loss"},
    {tag:"GOLD",pattern:/^-[1-9][0-9]* gp$/,kind:"gold spent"},
    {tag:"COMPANION_HP",pattern:/^.+ took [1-9][0-9]* HP$/,kind:"companion HP loss"},
    {tag:"CONDITION",pattern:null,kind:"condition"},
    {tag:"COMPANION_CONDITION",pattern:null,kind:"companion condition"}
  ];
  function risk(t,k){if(typeof t==="number"&&t<=now&&t>last&&now-t<cap){last=t;kind=k;}}
  for(i=tl.length-1;i>=Math.max(0,tl.length-cap);i--){
    e=tl[i];if(!e||typeof e.t!=="number"||e.t>now)continue;seen[e.t]=true;
    for(j=0;j<rules.length;j++){var rule=rules[j];if((e.tags||[]).indexOf(rule.tag)<0)continue;
      if(!rule.pattern){var rejected=(e.refused||[]).concat(e.stripped||[]).some(function(x){return String(x).indexOf("["+rule.tag+":")>=0;});if(!rejected)risk(e.t,rule.kind);continue;}
      var muts=e.m||[];for(var k=0;k<muts.length;k++)if(rule.pattern.test(String(muts[k]))){risk(e.t,rule.kind);break;}
    }
  }
  for(i=dl.length-1;i>=0;i--){e=dl[i];if(e&&/\b(fail|failed|failure|miss|missed|fumble)\b/i.test(String(e.outcome||"")))risk(e.t,"failed roll");}
  // scheduleDue's dueMin <= min projection, without its clockEnsure migration/repair side effects.
  var c=ws.clock,schedule=c&&c.schedule||[];
  if(c&&typeof c.min==="number"&&isFinite(c.min))for(i=0;i<schedule.length;i++){
    e=schedule[i];if(e&&typeof e.dueMin==="number"&&isFinite(e.dueMin)&&c.min>=e.dueMin)return {turns:0,kind:"schedule due",capped:false};
  }
  if(last>=0)return {turns:now-last,kind:kind,capped:false};
  age=0;while(age<cap&&seen[now-age])age++;
  return {turns:age,kind:null,capped:true};
}
function stakesFiledTurns(ws){
  var logs=[ws.tagLog||[],ws.diceLog||[]],seen=keyedDict(),n=0,i,j,e;
  for(i=0;i<logs.length;i++)for(j=logs[i].length-1;j>=0;j--){e=logs[i][j];if(e&&typeof e.t==="number"&&e.t<=ws.turn&&!seen[e.t]){seen[e.t]=true;n++;if(n>=3)return n;}}
  return n;
}
// The caches the health dot can judge — ONE row each; a ring entry with no row is not judged (cacheJudgeKey). Adding a cache
// means adding a row, not another branch in healthIndicators.
//   anthropic      by RATIO: its input count EXCLUDES cached tokens, so cr/(cr+in) is a real hit ratio (under 20% warns).
//   gemini-server  by PRESENCE (#334): the server's explicit cache serves the same cached tokens on every turn, so three recent
//                  turns reading ZERO mean its switch is off or it is failing. That was the 2026-09-10 → 09-30 outage, and the
//                  dot said "not enough Anthropic gameplay calls to judge". A mature campaign caches about 30% of its input, so
//                  the share is no signal. The entry's gw stamp (recordUsage) marks the server route.
// Not judged: own-key Gemini (no explicit cache) and the OpenAI shape.
// A turn counts by its WHOLE prompt, in + cr (#872: `in` is uncached input for every provider, so a turn that is nearly all cache
// read has a small `in`).
// cacheShare — the share of a usage bucket's input that was read from cache, as a whole percent; null when nothing is recorded.
// The ONE figure the Usage modal prints: `in` is uncached input for every provider, so in + cacheRead is the whole input.
function cacheShare(b){var all=b?(b.in||0)+(b.cacheRead||0):0;return all?Math.round(100*(b.cacheRead||0)/all):null;}
var CACHE_JUDGES={
  "anthropic":{label:"Anthropic",byRatio:true,counts:function(he){return ((he.in||0)+(he.cr||0))>1000;},
    dead:"turns read ZERO cached tokens — the stable half is not caching"},
  "gemini-server":{label:"Gemini",byRatio:false,counts:function(he){return ((he.in||0)+(he.cr||0))>1000;},
    dead:"Gemini turns through the server read ZERO cached tokens — the server's explicit cache is off or failing"}
};
var CACHE_STATUS_WORD=/^[a-z][a-z0-9_-]{0,23}$/;/* #872: the one shape of a cache outcome word that is stored or printed */
// cacheTraceNote — what the judged turns' trace says (#872), for the dead-cache line: the server's words counted, most first, and
// whether the stable prompt's hash moved between those turns. "" when the entries carry no trace (an older ring, an own-key call).
function cacheTraceNote(entries){
  var words=keyedDict(),order=[],hashes=[],i,moved=0,parts=[];
  for(i=0;i<(entries||[]).length;i++){var he=entries[i]||{};
    if(typeof he.cs==="string"&&CACHE_STATUS_WORD.test(he.cs)){if(!words[he.cs]){words[he.cs]=0;order.push(he.cs);}words[he.cs]++;}
    if(typeof he.sh==="string"&&he.sh)hashes.push(he.sh);}
  if(order.length){order.sort(function(a,b){return words[b]-words[a];});parts.push("the server answered: "+order.map(function(w){return w+" "+words[w];}).join(", "));}
  if(hashes.length>=2){for(i=1;i<hashes.length;i++)if(hashes[i]!==hashes[i-1])moved++;
    parts.push(moved?"the stable prompt changed "+moved+" time"+(moved===1?"":"s")+" between them":"the stable prompt did not change");}
  return parts.join("; ");
}
function cacheJudgeKey(he){return !he?null:he.prov==="anthropic"?"anthropic":(he.prov==="gemini"&&he.gw)?"gemini-server":null;}
function healthIndicators(ws,mem,withGrowth){
  var items=[],i,j;
  function push(id,label,level,detail){items.push({id:id,label:label,level:level,detail:detail});}
  if(!ws)return {overall:"na",items:items,growth:withGrowth?[]:undefined};
  var hl=ws.healthLog||[],tl=ws.tagLog||[];
  // ① RAG serve rate — a mature campaign whose retrieval serves NOTHING for a full window is
  // the wine-cellar-confabulation precondition (#188): the GM answers memory asks from vibes.
  var tr=ws.transcript||[],ragSamples=[];
  for(i=hl.length-1;i>=0&&ragSamples.length<12;i--)if(hl[i].rag===0||hl[i].rag===1)ragSamples.push(hl[i].rag);
  if(ws.ragMemory===false)push("rag","Episodic recall (RAG)","na","disabled by the diagnosis flag");
  else if(tr.length<30||ragSamples.length<4)push("rag","Episodic recall (RAG)","na","young campaign — not enough history to judge ("+ragSamples.length+" samples)");
  else{
    var served=0;for(i=0;i<ragSamples.length;i++)served+=ragSamples[i];
    push("rag","Episodic recall (RAG)",served>0?"ok":(ragSamples.length>=12?"bad":"warn"),
      served+" of last "+ragSamples.length+" turns served past-scene excerpts"+(served===0?" — a mature campaign serving nothing may mean retrieval is broken":""));
  }
  // ② prompt cache — the #11 killer: a perturbed stable half silently pays full price every turn. The cache NOW in play is
  // the one judged: the newest ring entry picks its CACHE_JUDGES row (below), and that row's last six entries are read.
  var _cjKey=cacheJudgeKey(hl.length?hl[hl.length-1]:null),_cj=_cjKey?CACHE_JUDGES[_cjKey]:null,cs=[];
  for(i=hl.length-1;_cj&&i>=0&&cs.length<6;i--){var he=hl[i];if(cacheJudgeKey(he)===_cjKey&&_cj.counts(he))cs.push(he);}
  if(!_cj)push("cache","Prompt cache","na",!hl.length?"no gameplay calls recorded yet":hl[hl.length-1].prov==="gemini"?"not judged: own-key Gemini has no explicit cache":"not judged for this provider");
  else if(cs.length<2)push("cache","Prompt cache","na","not enough "+_cj.label+" gameplay calls to judge");
  else{
    var dead=0,low=0;
    for(i=0;i<cs.length;i++){var ratio=(cs[i].cr||0)/((cs[i].cr||0)+(cs[i].in||0));if((cs[i].cr||0)===0)dead++;if(_cj.byRatio&&ratio<0.2)low++;}
    push("cache","Prompt cache",dead>=3?"bad":(low>cs.length/2?"warn":"ok"),
      dead>=3?dead+" recent "+_cj.dead+"; every turn pays full input price"+(function(){var n=cacheTraceNote(cs);return n?" ("+n+")":"";})():"cache reads healthy on recent turns");/* #872: the trace says which it is */
  }
  // ③ tag discipline — consecutive tagless responses are the gpt-4o desync class: narration
  // moves the story while the sheet stands still.
  var zt=0;
  for(i=tl.length-1;i>=0&&i>=tl.length-8;i--){if((tl[i].tags||[]).length===0)zt++;else break;}
  if(tl.length<3)push("tags","State-tag emission","na","not enough responses recorded");
  else push("tags","State-tag emission",zt>=5?"bad":(zt>=3?"warn":"ok"),
    zt===0?"recent responses all carry state tags":zt+" consecutive responses with ZERO state tags"+(zt>=3?" — narration may be desyncing from the sheet":""));
  // ④ quest credit — two blind-spot classes: an active quest with every objective done that
  // never completes (#20 silence — rewards at risk), and #191's letter-of-the-law class: a
  // quest overtaken by events whose boxes never check. Spirit-satisfaction isn't detectable;
  // tag SILENCE is (lastTouch vs QUEST_STALE_TURNS; legacy rows without the stamp read old).
  var ql=ws.questLog||[],stuck=[],stalled=[];
  var qStale=(typeof QUEST_STALE_TURNS!=="undefined")?QUEST_STALE_TURNS:30;
  for(i=0;i<ql.length;i++){var q=ql[i];
    if(q.status!=="active")continue;
    if(q.objectives&&q.objectives.length){
      var d=0;for(j=0;j<q.objectives.length;j++)if(q.objectives[j].done)d++;
      if(d===q.objectives.length)stuck.push(q.title);
    }
    var qlt=q.lastTouch!=null?q.lastTouch:-1;
    if(((ws.turn||0)-qlt)>qStale)stalled.push(q.title);
  }
  var qBits=[];
  if(stuck.length)qBits.push("all objectives complete but quest still open: "+stuck.join(", "));
  if(stalled.length)qBits.push("possibly stalled or overtaken (no progress tags in "+qStale+"+ turns): "+stalled.join(", "));
  push("quest","Quest credit",qBits.length?"warn":"ok",
    qBits.length?qBits.join("; "):"no quest sitting complete-but-uncredited or stalled");
  // ⑤ standing anomalies — the engine is already telling itself something is wrong; this
  // surfaces it to the player BEFORE broken fiction does (the t1781 'survived as a proxy' class).
  // NAMED, never counted (owner ruling 2026-08-14 — "you have the information"): subject, quest,
  // turn, and refusal reason reach the detail line. And ACTIVE vs HISTORICAL matters: quarantined
  // receipts never retire by W2 contract (poisoning is a memory), so a long-healed refusal must
  // read as a scar, not a forever-red dot — a quarantine is ACTIVE only while recent
  // (within CANON_TXN_RETIRE_TURNS) or while its subject still has an open conflict.
  var anom=[],unresolved=0,activeQ=0,histQ=0,turnNow=ws.turn||0;
  var openSubjects=keyedDict(),ic=ws.identityConflicts||[];
  for(i=0;i<ic.length;i++){var cf=ic[i];
    if(cf.resolved||cf.stale)continue;
    unresolved++;openSubjects[cf.subject]=1;
    if(anom.length<3)anom.push("open identity conflict: "+(cf.subject||"?")+" — "+String(cf.reason||"no reason recorded").slice(0,90)+" (since t"+cf.turn+(cf.attempts?", "+cf.attempts+" nudges":"")+")");
  }
  var ct=ws.canonTxns||[];
  for(i=0;i<ct.length;i++){var r=ct[i];
    if(r.status!=="quarantined")continue;
    var lastAct=r.lastAttemptTurn!=null?r.lastAttemptTurn:(r.quarantinedTurn!=null?r.quarantinedTurn:r.turn||0);
    var active=(turnNow-lastAct)<=CANON_TXN_RETIRE_TURNS||openSubjects[r.subject];
    // 2026-08-17 (the Xanesha field question "should I just ignore this?"): a recent refusal whose
    // own recovery already RAN — dispute resolved AND a later claim for the same subject committed —
    // must not keep shouting PROBLEM/"withholding"/"submit a report". The refusal stays visible
    // (recent news, and the receipt is poisoned forever by contract) but reads as what it is: a
    // refusal the machinery already answered. Detection is receipts-only, same as everything here.
    var healedLater=false,hj;
    if(active&&!openSubjects[r.subject]&&r.subject&&r.subject!=="-"){
      for(hj=0;hj<ct.length;hj++){var hr=ct[hj];
        if(hr.status==="committed"&&hr.subject===r.subject&&(hr.committedTurn!=null?hr.committedTurn:hr.turn||0)>=(r.quarantinedTurn!=null?r.quarantinedTurn:r.turn||0)){healedLater=true;break;}}
    }
    if(active&&!healedLater){activeQ++;
      if(anom.length<3)anom.push("refused canon claim \""+(r.id||"?")+"\": "+(r.subject&&r.subject!=="-"?r.subject:"(no subject)")+(r.quest?", withholding quest \""+r.quest+"\"":"")+" — t"+(r.quarantinedTurn!=null?r.quarantinedTurn:r.turn)+": "+String(r.reason||"no reason recorded").slice(0,90));
    }else if(active){
      if(anom.length<3)anom.push("refused canon claim \""+(r.id||"?")+"\" ("+r.subject+", t"+(r.quarantinedTurn!=null?r.quarantinedTurn:r.turn)+") — RESOLVED: a later claim for "+r.subject+" committed"+(r.quest?"; verify \""+r.quest+"\" paid out in the journal":""));
    }else histQ++;
  }
  // #194/ruling ③ (observation only, by design): legacy-grade authorizations are the fail-open
  // window — pre-epoch mention-fed evidence that still authorized a death. Monotonically
  // shrinking (re-witnessed or mood-restamped NPCs leave the grandfathered set) and self-
  // clearing (committed receipts retire after structured summaries), but while present it is
  // exactly the evidence a later fail-closed flip would want to see.
  var legacyN=0;
  for(i=0;i<ct.length;i++)if(ct[i].status==="committed"&&ct[i].evidenceGrade==="legacy")legacyN++;
  if(legacyN)anom.push(legacyN+" death authorization"+(legacyN>1?"s":"")+" rode legacy-grade (pre-epoch) evidence — receipted under the #194 fail-open window, closed at v1.760 (historical)");
  if(ws.summaryFailure&&(ws.summaryFailure.count||0)>=1)anom.push("memory filing failing ("+ws.summaryFailure.count+" strike"+(ws.summaryFailure.count>1?"s":"")+", "+(ws.summaryFailure.kind||"extraction")+": "+String(ws.summaryFailure.reason||"").slice(0,60)+")");
  if(ws.eraFailure&&(ws.eraFailure.count||0)>=1)anom.push("era compile failing ("+ws.eraFailure.count+" in a row, last at t"+(ws.eraFailure.lastTurn||"?")+": "+String(ws.eraFailure.reason||"").slice(0,60)+")"+(ws.eraFailure.count>=ERA_FAIL_PAUSE?" — paused "+ERA_FAIL_COOLDOWN_TURNS+" turns":""));/* audit 2026-11-19, M5 */
  if(ws.phaseMismatch)anom.push("clock/narration phase mismatch armed (t"+(ws.phaseMismatch.turn||"?")+")");
  var extra=histQ?((anom.length?"; ":"")+histQ+" historical refusal"+(histQ>1?"s":"")+" on record (healed — receipts never retire by contract)"):"";
  push("anomaly","Standing anomalies",(activeQ||unresolved)?"bad":(anom.length?"warn":"ok"),
    anom.length||extra?(anom.join("; ")+extra):"none");
  // ⑥ transport (#29) — absorbed transient auto-retries, stamped rt into the ring by recordUsage.
  // Retries the player never saw are exactly the class this readout exists for: a provider
  // degrading QUIETLY (each call still succeeds, just late) before it starts failing loud.
  // Surfacing them here is the deal that made absorbing transients honest (no-silent-failures).
  var rtCalls=0,rtTotal=0;
  for(i=0;i<hl.length;i++)if(hl[i].rt){rtCalls++;rtTotal+=hl[i].rt;}
  if(hl.length<3)push("transport","Provider transport","na","not enough calls recorded");
  else push("transport","Provider transport",rtCalls>=8?"bad":(rtCalls>=3?"warn":"ok"),
    rtCalls?rtCalls+" of the last "+hl.length+" recorded turns needed transient retries ("+rtTotal+" absorbed) — the provider is load-shedding":"no absorbed transient retries in the recent window");
  // Plain-language action hints (owner ruling 2026-08-14: every WATCH/PROBLEM carries a
  // <25-word "what this means / what to do" line — the raw detail is accurate but useless
  // to a player). The word cap is CONTRACT, enforced by an engine test, not by discipline.
  // #371: rolled-outcome ratio — "10/10" is a number a human can judge (a high-level ladder working, or a
  // narrator declining to roll); measurement only, never a note.
  var dr=diceOutcomeRatio(ws);
  if(dr.filed<3)push("dice","Rolled outcomes","na","too few filed rolls to judge ("+dr.filed+")");
  else push("dice","Rolled outcomes",(dr.failures===0&&dr.filed>=8)?"warn":"ok",dr.successes+" of the last "+dr.filed+" filed rolls succeeded"+(dr.failures===0?" — not one failure on record":""));
  var riskRead=turnsSinceRisk(ws),inCoda=codaState(),ended=!!(ws&&ws.ended);
  /* #374b (owner, the finished Long Walk read "38 turns since recorded risk; coda: no — WATCH"): a finished campaign is
     not a coda by the predicate (the campaign is closed), so the ending read as a suspicious quiet stretch. A story that
     is over has nothing to watch — it is its own reading, never a warning. */
  push("stakes","At risk",ended?"na":(stakesFiledTurns(ws)<3?"na":(inCoda||riskRead.turns<20?"ok":"warn")),
    riskRead.turns+(riskRead.capped?"+":"")+" turns since recorded risk"+(riskRead.kind?" ("+riskRead.kind+")":" — retained record only")+"; "+(ended?"campaign ended (t"+(ws.ended.turn||ws.turn||0)+")":"coda: "+(inCoda?"yes":"no")));
  // #372: the register census — #355's narration slips plus the three channels it could not reach, counted. A
  // standing SOURCE (a sheet field the GM reads every turn, a chapter that stayed dirty after its one re-ask) is
  // the actionable WATCH; counts alone are a reading. Sits after the stakes item (#374 pins stakes beside dice).
  var rgN=(ws.registerSlips||[]).length,rgC=registerCensusStats(ws),rgSheet=sheetRegisterReport(ws),rgBits=[],rgSrc=[];
  if(rgN||rgC.chapter||rgC.label||rgC.idiom)rgBits.push("narration "+rgN+", chapters "+rgC.chapter+(rgC.chapterDirty?" ("+rgC.chapterDirty+" still carried it after the re-ask)":"")+", labels "+rgC.label+", modern idiom "+rgC.idiom);
  for(i=0;i<rgSheet.length&&rgSrc.length<3;i++)rgSrc.push(rgSheet[i].name+" — "+rgSheet[i].field+": "+rgSheet[i].words.join(", "));
  if(rgSrc.length)rgBits.push("sheet text carries register words ("+rgSrc.join("; ")+(rgSheet.length>3?"; +"+(rgSheet.length-3)+" more":"")+")");
  if(!rgBits.length)push("register","Register (clerical images, modern idiom)","na","nothing recorded");
  else push("register","Register (clerical images, modern idiom)",(rgSheet.length||rgC.chapterDirty)?"warn":"ok",rgBits.join("; "));
  var HINTS={
    rag:{bad:"Past scenes aren't reaching the GM — memory questions get invented answers. Submit a report if this stays red.",
         warn:"Past scenes aren't reaching the GM lately. Watch it — submit a report if it goes red."},
    cache:{bad:"Every turn is paying full price instead of reading the prompt cache. Submit a report if this stays red across a session.",
           warn:"Cache reads are running low — worth a report if it persists."},
    tags:{bad:"The story may be moving without the sheet updating. Open the Sheet and tap ⟳ Sync to re-audit.",
          warn:"The story may be moving without the sheet updating. Open the Sheet and tap ⟳ Sync to re-audit."},
    quest:{warn:"The engine is nudging the GM to review or close it — if it lingers a few turns, ask about it in-story."},
    anomaly:{bad:"A canon claim (often a death or its rewards) was refused and withheld. If the story owes you something, submit a report.",
             warn:"Self-correcting state (memory retries or a clock check) — no action needed unless it persists; then submit a report."},
    stakes:{warn:"No recent recorded risk outside a coda. Judge the quiet stretch by the scenes; this measurement does not change play."},
    dice:{warn:"Every filed roll succeeded. Either a high-level skills ladder is doing its job or the GM is not rolling when something is at risk — judge by the scenes, and check File ▸ Settings ▸ Name the stake before a roll."},
    transport:{bad:"Heavy provider load-shedding — most turns need retries. Consider switching model for this session; report if it continues.",
               warn:"The AI provider is shedding load — turns retry and feel slower. Usually clears on its own; report if it lasts all session."},
    register:{warn:"A character's own text or a chapter keeps clerical words the GM argues with every turn. Edit the text in the character editor."}
  };
  for(i=0;i<items.length;i++){var hh=HINTS[items[i].id];if(hh&&hh[items[i].level])items[i].hint=hh[items[i].level];}
  var rank={ok:0,warn:1,bad:2},worst="ok",any=false;
  for(i=0;i<items.length;i++){var lv=items[i].level;if(lv==="na")continue;any=true;if(rank[lv]>rank[worst])worst=lv;}
  var out={overall:any?worst:"na",items:items};
  if(withGrowth)out.growth=healthGrowthTelemetry(ws,mem);
  return out;
}

// #307: the quick-start payload gate — pure, engine-tested; consumeHomeQuickStart (ui-browsers.js) is its one caller.
function quickStartPayloadValid(rec){
  if(!rec||typeof rec!=="object")return "payload unreadable";
  if(rec.at&&Date.now()-rec.at>3600*1000)return "stale (>1h)";
  var c=rec.char;if(!c||typeof c!=="object"||!c.name||!c.cls)return "hero sheet missing a name or class";
  if(typeof classDef==="function"&&!classDef(c.cls))return "hero class '"+c.cls+"' is unknown";
  if(!rec.bp||typeof rec.bp!=="object")return "blueprint missing";
  var err=(typeof validateBlueprint==="function")?validateBlueprint(rec.bp):null;
  return err?("blueprint refused: "+err):null;
}

// #308: the spoken "previously on" — the last chapter summary and where the party stands. Pure.
function carRecapText(){
  if(typeof kindDef==="function"&&kindDef().recap==="state"&&typeof villageRecapText==="function")return villageRecapText();/* #6 C3: the village speaks state */
  var ch=(typeof memory!=="undefined"&&memory&&memory.chapters)||[];
  var where=(typeof worldState!=="undefined"&&worldState&&worldState.world)?(worldState.world.sublocation||worldState.world.location||""):"";
  if(!ch.length)return "No chapters yet — this is the beginning."+(where?" You are at "+where+".":"");
  var last=ch[ch.length-1];
  return "Previously: "+publicRecapText(String(last.summary||"").trim())+(where?" You are at "+where+".":"");
}

/* #19 fourth pass (owner ruling 2026-09-23): Car Mode's ENTRY read. "When car-mode starts, just read the current scene, and
   jump to options." The full recap (carRecapText — in the Village every stash item and three residents, elsewhere the last
   chapter) stays on the spoken "previously" command; the entry reads WHERE you are and the TAIL of the last narration — the
   last CAR_BRIEF_SENTENCES sentences, capped at CAR_BRIEF_MAX_CHARS on a word boundary — and the options step follows. Pure:
   the transcript's last GM entry (clean text; bookkeeping and refusal entries skipped). "" when there is nothing to say. */
var CAR_BRIEF_SENTENCES=2,CAR_BRIEF_MAX_CHARS=320;
function carSceneBrief(ws){
  ws=ws||((typeof worldState!=="undefined")?worldState:null);if(!ws)return "";
  var tr=ws.transcript||[],i,last=null,e;
  for(i=tr.length-1;i>=0;i--){e=tr[i];if(e&&e.r==="gm"&&!e.bk&&!e.rf&&e.x){last=e;break;}}
  var where=(ws.world&&(ws.world.sublocation||ws.world.location))||"";
  var lead=where?"You are at "+where+".":"";
  if(!last)return lead;
  var text=String(last.x).replace(/\s+/g," ").trim();
  var sents=text.match(/[^.!?]+[.!?]+["'\u201d\u2019)]*|[^.!?]+$/g)||[text];
  var tail=sents.slice(-CAR_BRIEF_SENTENCES).join(" ").replace(/\s+/g," ").trim();
  if(tail.length>CAR_BRIEF_MAX_CHARS){tail=tail.slice(tail.length-CAR_BRIEF_MAX_CHARS);var sp=tail.indexOf(" ");if(sp>=0)tail=tail.slice(sp+1);}
  return (lead?lead+" ":"")+tail;
}

/* Owner 2026-12-14 (the starred note): a tap on an action button puts its words in the story box and must not raise
   the on-screen keyboard; the player reads the line and taps Send, or taps the box to change it. Focus is what
   raises the keyboard, so a finger or a pen leaves the box unfocused. A mouse, and a button worked from the
   keyboard (no pointer pressed it), focus the box as before. Pure: the pointer type of the press, and the
   click's own where the browser gives one. */
function suggestTapFocusesBox(pressPointer,clickPointer){var p=pressPointer||clickPointer||"";return !(p==="touch"||p==="pen");}
/* Owner 2026-12-14: the Appearance on a live sheet is the player's to write. What is kept is one paragraph: line
   breaks and runs of spaces become one space, the ends are trimmed, and the text is cut at the sheet field cap
   every door already applies to it (IMPORT_CAPS.field). Pure. */
function appearanceEditText(text){var cap=(typeof IMPORT_CAPS!=="undefined"&&IMPORT_CAPS.field)||800;return clampStr(String(text==null?"":text).replace(/\s+/g," ").trim(),cap);}
/* #875 (owner 2026-12-14): the render engine can be chosen from a rendered picture's own toolbar. ONE list of options
   from the table (a row per RENDER_MODELS entry, the current one selected); a stored id that left the table selects
   what resolveRenderModel falls back to. renderEngineChoose is the ONE writer behind that toolbar: it sets the global
   setting Render Options writes (the same key), brings every toolbar's select into step, and returns the entry chosen. */
function renderEngineOptionsHtml(models,current){var cur=resolveRenderModel(current),h="",i;for(i=0;i<(models||[]).length;i++)h+="<option value='"+escHtml(models[i].id)+"'"+(models[i].id===cur?" selected":"")+">"+escHtml(models[i].label)+"</option>";return h;}
function renderEngineEntry(id){var i;for(i=0;i<RENDER_MODELS.length;i++)if(RENDER_MODELS[i].id===id)return RENDER_MODELS[i];return RENDER_MODELS[0];}
function renderEngineSelectsSync(){if(typeof document==="undefined"||!document.querySelectorAll)return 0;var els=document.querySelectorAll("select.render-engine"),i;for(i=0;i<els.length;i++)els[i].value=renderModel;return els.length;}
function renderEngineChoose(id){renderModel=resolveRenderModel(id);if(typeof store!=="undefined"&&store&&typeof RENDER_MDL_K!=="undefined")store.set(RENDER_MDL_K,renderModel);renderEngineSelectsSync();return renderEngineEntry(renderModel);}
// #315 (review C5): clamp helpers for imported text. Pure; the caps live in IMPORT_CAPS (globals.js).
function clampStr(v,max){if(typeof v!=="string")return v;var lim=(typeof max==="number"&&max>0)?max:800;return v.length>lim?v.slice(0,lim):v;}
// Clamp a portable character sheet's prose in place. Returns {clamped:N} so the import surface can say so.
function clampImportedCharacter(c){
  if(!c||typeof c!=="object")return {clamped:0};
  var caps=(typeof IMPORT_CAPS!=="undefined")?IMPORT_CAPS:{backstory:2500,field:800},n=0,i;
  function one(obj,k,lim){if(typeof obj[k]==="string"&&obj[k].length>lim){obj[k]=obj[k].slice(0,lim);n++;}}
  one(c,"backstory",caps.backstory);["appear","mark","trait","flaw","motivation","name","deity"].forEach(function(k){one(c,k,caps.field);});
  ["inventory","languages"].forEach(function(k){if(Array.isArray(c[k]))for(i=0;i<c[k].length;i++){if(typeof c[k][i]==="string"&&c[k][i].length>caps.field){c[k][i]=c[k][i].slice(0,caps.field);n++;}else if(c[k][i]&&typeof c[k][i]==="object")one(c[k][i],"name",caps.field);}});
  ["abilities","spells","storyBeats","coreMemories","conditions","relationships","saveModifiers"].forEach(function(k){if(Array.isArray(c[k]))for(i=0;i<c[k].length;i++){var it=c[k][i];if(!it||typeof it!=="object")continue;["nm","ds","text","name","bond","dynamic","duration","cause","source"].forEach(function(f){one(it,f,caps.field);});}});
  if(n&&typeof console!=="undefined")console.warn("[import] "+n+" over-long field(s) on "+(c.name||"the sheet")+" clamped at import (#315)");
  return {clamped:n};
}
/* #6 THE VILLAGE (phase A): the kind readers. campaignKind() never throws and never returns an unknown kind — a legacy save
   with no `kind`, or a junk value, reads as adventure. kindDef() is the ONE dispatch point every kind-aware site uses. */
function campaignKind(){var k=(typeof worldState!=="undefined"&&worldState)?worldState.kind:null;return (k&&typeof CAMPAIGN_KINDS!=="undefined"&&ownValue(CAMPAIGN_KINDS,k))?k:"adventure";}
function kindDef(){return CAMPAIGN_KINDS[campaignKind()];}
/* A resident's house is a sub-location of the village node: "<village>|<Name>'s house". The map graph already keys
   sub-locations as parent|leaf, so the house rides every existing reader (items, presence, hours) unchanged. */
/* #6 F1 (2026-09-12): is this node a SHOP? Decided by the kind's data (shopWords / hallWords) and the node (owner, shop
   flag) — never a name test at a call site. A house (owner) and the Hall are never shops; the settlement itself is not;
   a kind without waresPerShop (the adventure) has no shop nodes at all. */
function isShopNode(key,node){
  var def=(typeof kindDef==="function")?kindDef():null;if(!def||!def.waresPerShop||!node)return false;
  if(node.owner)return false;var k=String(key||"");if(k.indexOf("|")<0)return false;
  var leaf=(typeof locDisplayLeaf==="function")?locDisplayLeaf(k):k.split("|").pop();
  if(def.hallWords&&def.hallWords.test(leaf))return false;
  if(node.shop===true)return true;
  return !!(def.shopWords&&def.shopWords.test(leaf));
}
/* #6 F5: THE trade gate — where and with whom coin may change hands. {ok:true} outside a tradeOnlyInShops kind; in the
   village ok only when the hero stands in a shop sub-location with a present, living, non-party NPC (the keeper —
   residents roam, so a resident behind the counter counts). Every refusal carries a reason the mutation log can print. */
function villageTradeContext(text,R){
  var def=(typeof kindDef==="function")?kindDef():null;if(!def||!def.tradeOnlyInShops)return {ok:true};
  var key=(typeof currentNodeKey==="function")?currentNodeKey():null;if(!key||typeof memory==="undefined"||!memory||!memory.map)return {ok:false,reason:"no place on record"};
  /* #6 F10 → #481 A4: the coin moves where the reply's FIRST [GOLD:] happens — the ONE place timeline (R.places, or the same
     pure placeTimeline over the text) says where that is, so pay-then-leave pays in the shop and leave-then-pay outside. The F10
     keeper rule stays: an arrival in the reply before the coin moved resets the room, and only the reply's own speakers are
     known to be inside. State-only callers pass nothing. */
  var _t=String(text||""),_spk=[],_arrived=false;
  if(_t){var _tl=(R&&R.places)?R.places:placeTimeline(_t),_go=_t.search(/\[GOLD:/),_st=placeStateAt(_tl,_go>=0?tagBlockEnd(_t,_go):null),_ei;/* #511 ②: the coin is judged at its block's arrival */
    if(_st&&_st.key)key=_st.key;
    for(_ei=0;_ei<_tl.events.length;_ei++){var _e=_tl.events[_ei],_eFrom=_tl.states[_ei]?_tl.states[_ei].key:null,_eTo=_tl.states[_ei+1]?_tl.states[_ei+1].key:null;if((_go<0||_e.off<tagBlockEnd(_t,_go))&&(_e.kind==="sub"||(_e.kind==="world"&&!_e.twin))&&_eTo!==_eFrom)_arrived=true;}/* #527 (8): a tag naming the place the party already stands in is no arrival — the room is not reset */
    var _sm=_t.match(/\[SAY:[^\]]+\]/g)||[],_si;for(_si=0;_si<_sm.length;_si++)_spk.push(_sm[_si].slice(5,-1).split("|")[0].trim());/* #458: the |mood is not part of the name — "Name|bright" is nobody on the roster */}
  var rk=(typeof locResolve==="function")?locResolve(key):key,node=memory.map.nodes[rk],leaf=(typeof locDisplayLeaf==="function")?locDisplayLeaf(rk):rk;
  if(!isShopNode(rk,node))return {ok:false,reason:"not in a shop ("+leaf+")"};
  var man=(typeof buildSceneManifest==="function")?buildSceneManifest():{local:[]},local,i,keeper=null;
  /* #481 B4 (owner ruling 2026-09-29, "a shop's owner counts as present while the shop is open"): a shop with a KEEPER OF
     RECORD ([SHOP_KEEPER:]) counts that keeper at the counter while it is open (shopOpenNow: its hours, or none on record);
     anyone else — and the keeper out of hours — only in the scene now (man.local) or speaking in this reply. A shop with no
     keeper on record keeps the stale-tolerant exact-spot rule (man.seenHere) until the GM files one. */
  var _kName=(node&&node.keeper)?node.keeper:null,_kMin=(_t&&typeof clockAtOffset==="function")?clockAtOffset(_t,_go>=0?_go:null):null,_kOpen=_kName?shopOpenNow(node,_kMin):true;/* #527 (8): judged at the clock the reply's own [TIME_ADVANCE:] tags before the coin imply — the TIME handlers run after this gate */
  if(_kName){local=_arrived?_spk.slice():(man.local||[]).concat(_spk);if(_kOpen)local.unshift((typeof resolveNpcName==="function")?resolveNpcName(_kName):_kName);}
  else local=_arrived?_spk:(man.seenHere||man.local||[]).concat(_spk);/* an arrival in the text resets the room: only this response's speakers are known to be inside */
  for(i=0;i<local.length&&!keeper;i++){var n=(typeof wsNpcByName==="function")?wsNpcByName(local[i]):null;if(n&&!n.partyMember&&!(typeof npcIsDead==="function"&&npcIsDead(n)))keeper=n.name;}
  if(!keeper)return {ok:false,reason:(_kName&&!_kOpen)?leaf+" is closed at this hour ("+_kName+" keeps it) and nobody in the scene can trade":"no counterparty present in "+leaf};
  return {ok:true,keeper:keeper,shop:leaf,node:node,key:rk};
}
// Counter actions wait for combat; narrated gold and the house chest have their own gates.
function shopCounterContext(){
  if(typeof worldState!=="undefined"&&worldState&&worldState.combat)return {ok:false,reason:"finish combat before trading"};
  return (typeof villageTradeContext==="function")?villageTradeContext():{ok:false,reason:"no trade context"};
}
/* #501 (owner 2026-10-01): is there a counter to open RIGHT NOW? The ONE rule both doors to the counter read — the
   narration's Shop button (syncShopButton, ui-shell.js) and the inventory panel's Trade row (ui-panels.js): the trade gate
   is open AND names a shop (villageTradeContext: a shop node, someone to trade with). Only a kind with a counter has shop
   nodes (isShopNode), and the adventure's always-open gate names none, so no kind test is needed here. Returns
   {shop,keeper}, or null. Pure over the live state, so nothing about it is stored with a turn. */
function shopOpportunity(){
  var t=shopCounterContext();
  return (t&&t.ok&&t.shop)?{shop:t.shop,keeper:t.keeper}:null;
}
/* #623 (owner field report 2026-10-12: Daeris, a dark-skinned Vashari cleric on her library sheet, narrated "pale" before she
   joined): the hero's OWN PEOPLE — every entity the hero's sheet carries a bond to — who are not yet on the roster. The seat
   (seatRecordPeople, game.js) gives each one with a library sheet a known-not-present roster entry; the stable-half block
   (buildRecordPeopleBlock, api.js) describes the seated ones from their sheets. Pure; names compare without case. */
function recordPeopleCandidates(hero,roster){
  var rows=[],seen=keyedDict(),out=[],i;
  try{rows=(hero&&typeof relationshipRows==="function")?(relationshipRows(hero,null)||[]):[];}catch(e){if(typeof console!=="undefined")console.warn("[record] #623 the hero's relationship rows could not be read ("+((e&&e.message)||e)+") — nobody to seat");rows=[];}
  for(i=0;i<(roster||[]).length;i++){if(roster[i]&&roster[i].name)seen[String(roster[i].name).toLowerCase()]=1;}
  if(hero&&hero.name)seen[String(hero.name).toLowerCase()]=1;
  for(i=0;i<rows.length;i++){var r=rows[i];if(!r||!r.bond||!r.entity)continue;var k=String(r.entity).toLowerCase();if(seen[k])continue;seen[k]=1;out.push({name:r.entity,bond:r.bond});}
  return out;
}
/* #623: the library list's entry for a name ({character, updatedAt} rows, as listCharacterLibrary returns them), or null. Pure. */
function libraryEntryFor(list,name){var k=String(name||"").toLowerCase().trim(),i;for(i=0;i<(list||[]).length;i++){var e=list[i],c=e&&e.character;if(c&&c.name&&String(c.name).toLowerCase().trim()===k)return e;}return null;}
/* #637 (Thursday review 2026-10-15): is `name` one of the hero's OWN PEOPLE — an entity the hero's sheet carries a bond to
   (names compare without case)? The join adopts a library sheet ONLY for them (processPendingCompanionSheets, game.js): a
   GM-invented joiner who happens to share a name with an unrelated library character is a stranger and gets a generated sheet,
   never that character's level, gear and past — the #623 build read ANY library namesake as the joiner and fused the two in
   silence. Returns the bond, or "". Pure. */
function recordPersonBond(hero,name){
  var k=String(name||"").toLowerCase().trim(),rows=[],i;if(!k)return "";
  try{rows=(hero&&typeof relationshipRows==="function")?(relationshipRows(hero,null)||[]):[];}catch(e){rows=[];}
  for(i=0;i<rows.length;i++){var r=rows[i];if(r&&r.bond&&r.entity&&String(r.entity).toLowerCase().trim()===k)return String(r.bond);}
  return "";
}
/* #637: the roster relation a seated person carries — the bond's HEAD before its gloss ("Wife — beloved family" → "wife",
   "Nemesis — the man who burned the farm" → "nemesis", "Sworn ally, since the siege" → "sworn ally"), lower-case like every
   roster rel, as the #623 row's fix shape said (`rel: the bond`); the build had filed every seated person as "ally", a nemesis
   included. Blank → "unknown" (the roster's not-established category). Pure. */
function bondRelWord(bond){var s=String(bond||"").split(/\s+[—–-]\s+|[,:;(]/)[0].replace(/\s+/g," ").trim().toLowerCase();return s?s.slice(0,24):"unknown";}
/* #612: a foe's label — the name, and the recorded group headcount in parentheses ("Blight Husk Pack (8)", owner 2026-10-12).
   ONE renderer for the tracker row (ui-panels.js), the prompt's combat line (api.js) and the enemy card (ui-mobile.js); a foe
   with no recorded count (every pre-#612 save) is its bare name. Pure. */
// Canonical identity wins; an ambiguous public alias never borrows another creature's facts.
function bestiaryRecord(name){
  var key=String(name||"").toLowerCase(),list=(worldState&&worldState.bestiary)||[],match=null,i;
  if(!key)return null;
  for(i=0;i<list.length;i++)if(list[i]&&String(list[i].name||"").toLowerCase()===key)return list[i];
  for(i=0;i<list.length;i++)if(list[i]&&typeof list[i].displayName==="string"&&list[i].displayName.trim().toLowerCase()===key){
    if(match){console.warn("[bestiary] ambiguous public name: "+name);return null;}match=list[i];
  }
  if(match)return match;
  /* #752 (owner 2026-11-14, Kaelon: "no portrait for the Dragonfly-Winged Fen Lancers"): the GM starts a GROUP under the
     plural of the entry's name ("…Fen Lancers" for the entry "…Fen Lancer"), and an exact match found no entry — so the
     card had no portrait and no description, and the entry was never counted as met. The plural is tried LAST, after
     both exact passes, against an entry's own name and then its public name; two entries that fit is none. */
  var sing=bestiarySingulars(key),s,hits=[];
  for(s=0;s<sing.length&&!hits.length;s++)for(i=0;i<list.length;i++){var e=list[i];if(!e)continue;
    if(String(e.name||"").toLowerCase()===sing[s]||(typeof e.displayName==="string"&&e.displayName.trim().toLowerCase()===sing[s])){if(hits.indexOf(e)<0)hits.push(e);}}
  if(hits.length>1){console.warn("[bestiary] ambiguous plural name: "+name);return null;}
  return hits.length?hits[0]:null;
}
/* The singular forms a plural name may stand for, most specific first: "wolves" → wolf, wolfe; "harpies" → harpy;
   "witches" → witch; "lancers" → lancer; "spearmen" → spearman. Only the LAST word is turned. [] for a name with none. */
function bestiarySingulars(key){var k=String(key||"").toLowerCase().trim(),out=[];
  function add(v){if(v&&v!==k&&out.indexOf(v)<0)out.push(v);}
  if(/men$/.test(k))add(k.replace(/men$/,"man"));
  if(/ves$/.test(k)){add(k.replace(/ves$/,"f"));add(k.replace(/ves$/,"fe"));}
  if(/ies$/.test(k))add(k.replace(/ies$/,"y"));
  if(/(?:ch|sh|s|x|z)es$/.test(k))add(k.replace(/es$/,""));
  if(/s$/.test(k)&&!/ss$/.test(k))add(k.replace(/s$/,""));
  return out;}
/* #743 (R13): the name the engine may SAY for a foe follows that foe's form — the live row of the current fight when one
   bears the name, else the entry's starting form (a disguise: its public name; a true-starting entry: its own). */
function creaturePublicName(name){
  var f=(typeof worldState!=="undefined"&&worldState&&worldState.combat&&worldState.combat.foes)||[],t=String(name||"").toLowerCase(),i;
  for(i=0;i<f.length;i++)if(f[i]&&String(f[i].name).toLowerCase()===t&&!(f[i].down||f[i].hp<=0))return foePublicName(f[i]);/* the LIVING row first: a second foe started under a slain one's name is the one being spoken of (review 2026-11-14) */
  for(i=0;i<f.length;i++)if(f[i]&&String(f[i].name).toLowerCase()===t)return foePublicName(f[i]);
  return foePublicName({name:name});
}
// The public label is not a reveal state. Opening an act permits encounters, never unmasks them.
function foeLabel(foe,canonical){return (canonical?String(foe&&foe.name||""):foePublicName(foe))+(foe&&typeof foe.count==="number"?" ("+foe.count+")":"");}
/* #743 TWO FORMS (design: DOC/DESIGN_743_forms.md). A creature or NPC has a TRUE form (`portrait`, `desc`) and may have an
   ALTERNATE (`altPortrait`, `altDesc`) — a disguise, or any second state the story calls for. The form belongs to the
   INDIVIDUAL in play (a foe row, a roster row: its `form`), never to the bestiary entry. All pure.
   formStart(rec): the author's starting form — "true", "alternate" or "story" (as serves the story); with no choice, a
     creature with a public name starts alternate (the pre-#743 disguise) and anything else starts true.
   formOf(individual, rec): the form showing now — "true", "alternate", or "" while an as-serves-the-story individual has
     not had its form stated (R11: such a one shows nothing).
   formView(rec, form): what the player may see — {form, portrait, desc, standIn, undeclared}. A called-for alternate with
     no image is the TRUE image flagged standIn (R3: drawn marked ALTERNATE; the first slot is never altered); a
     description never crosses forms, except that a legacy disguised creature's one `desc` (a public name, no `altDesc`)
     was written as the mask's look and is read as the alternate's (R8). */
function formStart(rec){
  var s=rec&&rec.startsAs;
  if(s==="true"||s==="alternate"||s==="story")return s;
  return rec&&typeof rec.displayName==="string"&&rec.displayName.trim()?"alternate":"true";
}
function formOf(individual,rec){
  var f=individual&&individual.form;
  if(f==="true"||f==="alternate")return f;
  f=formStart(rec);return f==="story"?"":f;
}
function formView(rec,form){
  var out={form:form||"",portrait:"",desc:"",standIn:false,undeclared:!form};
  if(!rec||!form)return out;
  var maskDesc=!!(typeof rec.displayName==="string"&&rec.displayName.trim()&&!rec.altDesc);/* R8 */
  if(form==="alternate"){
    if(rec.altPortrait)out.portrait=rec.altPortrait;else if(rec.portrait){out.portrait=rec.portrait;out.standIn=true;}
    out.desc=rec.altDesc||(maskDesc?rec.desc||"":"");
  }else{out.portrait=rec.portrait||"";out.desc=maskDesc?"":rec.desc||"";}
  return out;
}
/* R13: a foe's on-screen name follows its form — the entry's public name while alternate (and while undeclared: never the
   true name by default), the entry's canonical name while true. A foe with no entry, or an entry with no public name, is
   its own name. The row's tag identity (foe.name) never changes. */
function foePublicName(foe){
  var own=String(foe&&foe.name||""),rec=bestiaryRecord(own),pub=rec&&typeof rec.displayName==="string"?rec.displayName.trim():"";
  if(!pub)return (typeof npcShownName==="function")?npcShownName(own):own;/* #786: a registered character whose name the story has not given shows as its description */
  return formOf(foe,rec)==="true"?String(rec.name):pub;
}
/* #802 (owner 2026-11-28, "missing the image here": the card for Edric Moorcroft, shown as "the stag-crowned spearguard",
   drew no portrait): the bestiary entry the enemy CARD draws from. A foe is found by its own name first (bestiaryRecord:
   the name, a public name, a plural). A NAMED individual has no entry under its name - the GM starts the fight with the
   person ([COMBAT_START:Edric Moorcroft|...]) - so the description the story gave of them is tried next, its article
   dropped ("the stag-crowned spearguard" is the entry "Stag-Crowned Spearguard"). Display only: no prompt, no parser and
   no stored field reads this; a description that is no entry's name finds nothing (never a guess). */
function foeCardRecord(foe){
  var own=String(foe&&foe.name||""),rec=bestiaryRecord(own);if(rec)return rec;
  if(foe&&foe.creature===false)return null;/* #803: the GM said this foe is none of the listed creatures */
  if(foe&&typeof foe.creature==="string"&&foe.creature){rec=bestiaryRecord(foe.creature);if(rec)return rec;}/* #803: the GM stated its creature */
  var n=(typeof wsNpcByName==="function")?wsNpcByName(own):null,said=n?String(n.seenAs||"").trim().replace(/^(?:the|an|a)\s+/i,""):"";
  return said?bestiaryRecord(said):null;
}
/* #803 (owner 2026-11-28: "Yes, build it"): is this foe's CREATURE still to be stated? True for a foe still up, in a campaign
   that lists creatures, whose own name finds no entry, whose description finds none either, and for whom the GM has
   answered nothing (foe.creature: an entry's name, or false for "none of them"). The ONE predicate the combat line's ask
   reads (api.js foeCreatureLine); the tag that answers is [COMBAT_CREATURE:Name|Entry] (tag_table.js). */
function foeCreatureUnstated(foe){
  if(!foe||foe.down||foe.hp<=0||foe.creature!==undefined)return false;
  var list=(typeof worldState!=="undefined"&&worldState&&worldState.bestiary)||[];
  return !!list.length&&!foeCardRecord(foe);
}
/* Does this entry (a bestiary record or a roster row) have an authored alternate? A public name is one (the pre-#743
   disguise); a starting form of true alone is not. */
function formHasAlternate(rec){return !!(rec&&(rec.altDesc||rec.altPortrait||(typeof rec.displayName==="string"&&rec.displayName.trim())||rec.startsAs==="alternate"||rec.startsAs==="story"));}
function formSentence(text){var s=String(text||"").trim();return s?s+(/[.!?]$/.test(s)?"":"."):"";}
/* #821: an APPEARANCE is read by the player (the sheet, the card) and handed to the GM as what the hero sees, so a word
   in it that says there is another form gives the secret away ("Disguised initially as a squirrel fey messenger" was
   narrated as "a courier wearing a squirrel disguise"). formSpoilerWords(text) names the words found, in the order
   written, a row's first find only; ONE table, a new giveaway is a row. Strong signals only: a look may say "appears
   to be in her fifties" or "wears a wooden mask" without a warning. The Designer warns with it and never refuses the text. */
var FORM_SPOILER_WORDS=[
  /\bdisguis\w*/i,/\bglamou?r(?:s|ed|ing)?\b/i,/\billusion\w*/i,/\billusory\b/i,/\bsecretly\b/i,/\bin truth\b/i,/\bin reality\b/i,
  /\btrue (?:form|shape|self|nature|face|identity)\b/i,/\b(?:really|actually) an? \w+/i,/\bpos(?:es|ing) as\b/i,
  /\bpretend\w*/i,/\bmasquerad\w*/i,/\bshape[- ]?(?:shift|chang)\w*/i,/\bfalse (?:face|shape|form)\b/i,/\bunder the (?:guise|mask) of\b/i,/\bin the guise of\b/i
];
function formSpoilerWords(text){
  var s=String(text||""),hits=[],i,m;
  for(i=0;i<FORM_SPOILER_WORDS.length;i++){m=FORM_SPOILER_WORDS[i].exec(s);if(m)hits.push({at:m.index,word:m[0]});}
  hits.sort(function(a,b){return a.at-b.at;});
  return hits.map(function(h){return h.word;});
}
/* The NPC sheet's portrait editor edits the TRUE portrait (slot 1). It is held while a character with an authored alternate
   is not in its true form: the editor would show the true face and overwrite it under an alternate one. */
function npcPortraitEditorHeld(n){return !!(n&&formHasAlternate(n)&&npcFormView(n).form!=="true");}
/* An NPC's forms ride its roster row: `desc`, `altPortrait`, `altDesc`, `startsAs`, `form`; the true image is the sheet's
   or the row's (npcPortrait). */
function npcFormView(n){
  if(!n)return formView(null,"");
  var rec={portrait:npcPortrait(n)||"",desc:n.desc,altPortrait:n.altPortrait,altDesc:n.altDesc,startsAs:n.startsAs};
  return formView(rec,formOf(n,rec));
}
/* #612: is this foe a pooled group whose headcount nobody has recorded? A pack word in the name, no count authored in the name
   ("Raider Gang (5)"), no foe.count. ONE predicate: the prompt's combat line ASKS the GM for the number while this holds (a fight
   declared before the tag existed, or a GM that skipped it), and the enemy card says "Not recorded". Pure. */
function foeGroupUnrecorded(foe){var n=String(foe&&foe.name||"");return /\b(pack|gang|swarm|mob|horde)\b/i.test(n)&&!/[\(\[]\s*\d+\s*[\)\]]/.test(n)&&!(foe&&typeof foe.count==="number");}
/* #620 (owner 2026-10-12: "a storage chest button at the player's cottage, like the shop button"): is there a chest to open
   RIGHT NOW? The ONE rule both doors read — the narration's Chest button (FRAME_BUTTONS, ui-shell.js) and the inventory
   panel's Stow-and-take row (ui-panels.js): the stash gate is open (stashTradeCatalog: a kind with a stash, the hero in
   their OWN house). Returns {house}, or null. Pure over the live state, so nothing about it is stored with a turn. */
function chestOpportunity(){
  var c=(typeof stashTradeCatalog==="function")?stashTradeCatalog():null;
  return (c&&c.ok)?{house:c.house}:null;
}

/* #511 ②: a tag's BLOCK — the run of tags with nothing but whitespace between them that starts at `off` — and the offset just
   past its LAST movement tag ([LOCATION:], [SUBLOCATION:], [SUBLOCATION_LEAVE]); `off` itself when the block moves nowhere.
   Pure. The trade tags read their place at that offset (rPlaceAtBlock, tag_table.js). */
/* #518 (owner ruling 2026-10-10: a move stays two tags; the pair notes are the protocol): a reply's tag BLOCKS — the runs of tags
   with nothing but whitespace between them, as [start,end] spans in text order — and the index of the block a tag at `off`
   belongs to (-1 outside every block). The item pairs (#481 A2: give, take, stow) are scoped to ONE block: "You loot a dagger.
   [ITEM_GAINED:Dagger] Bram throws his dagger. [COMPANION_ITEM_LOST:Bram|Dagger]" is two events, and the hero keeps the loot;
   the reply-wide pairing used to read it as a take from a companion who held nothing and roll the loot back. The census of
   the owner's saves (dev/census-tag-layout.js, 2026-10-10): every real give pair sat in one block. Pure. */
function tagBlockSpans(text){var t=String(text==null?"":text),re=/\[[^\]]*\]/g,m,out=[],cur=null;while((m=re.exec(t))){if(cur&&!/\S/.test(t.slice(cur[1],m.index)))cur[1]=m.index+m[0].length;else{cur=[m.index,m.index+m[0].length];out.push(cur);}}return out;}
function tagBlockIndex(spans,off){var i;for(i=0;i<(spans||[]).length;i++){if(off>=spans[i][0]&&off<spans[i][1])return i;}return -1;}
function tagBlockEnd(text,off){
  var t=String(text==null?"":text),p=off|0,last=-1;
  while(p<t.length){var m=t.slice(p).match(/^\s*(\[[^\]]*\])/);if(!m)break;var q=p+m[0].length;if(/^\[(?:LOCATION|SUBLOCATION|SUBLOCATION_LEAVE)[:\]]/.test(m[1]))last=q;p=q;}
  return last>=0?last:(off|0);
}
/* #407 THE SHOP INTERFACE (owner drawing 2026-09-16; four rulings in the TODO row). A pure view model and plan over the
   village's own teeth: villageTradeContext (a shop with its keeper present), the shop node's LIVE wares and WANTED list,
   and bible canon. Sell price = HALF canon, the keeper's stated OFFER when the keeper WANTS it (an offer in words is no
   counter price); with neither, the item is not sellable at the counter (ask the keeper in prose). Buy price = the ware's
   pinned price, per unit of its bundle. #598: every figure is COPPER (a ware row's `cp`/`per`, a want's `cp`, the bible
   through itemValueCp) and the net is integer subtraction — no rounding, no floor, no "never free" bump. Nothing here
   writes state — shopTradeApply (game.js) lands the plan through ledgerApply (#597). */
var SHOP_SELL_FRACTION=0.5;
/* #481 D4 (ruled 2026-09-29): a keeper's want buys this many units at its stated offer, then retires. #577: it is ONE
   allowance per want for the whole trade, shared by every row that meets the want — decorated copies of the item ("— taken
   from the crypt", "(cracked)") are separate rows, and each used to get its own allowance (one 40 gp want paid 120 gp). */
var WANT_BUYS=1;
function shopTradeCatalog(){
  var vtc=shopCounterContext();
  if(!vtc.ok||!vtc.node)return {ok:false,reason:vtc.reason||"not in a shop"};
  var c=(typeof worldState!=="undefined"&&worldState&&worldState.character)||{},inv=c.inventory||[],hero=keyedDict(),order=[],i;
  /* #599 (b3) ONE KEY: a counter row is the pack's item key (provenance kept — "Rope (spare)" and "Rope" stay two rows; "Wolf
     pelt" and "Wolf pelts" are ONE row, the first spelling its label, the units summed); the want match is provenance-free
     (itemBaseKey — §2.2), so a carried "Signet ring (from Hemlock)" meets a want for "Signet ring" */
  var _ce=invEntries(inv);/* #599 (b4): read through the module */
  for(i=0;i<_ce.length;i++){var base=_ce[i].name,n=_ce[i].qty,k=itemKey(base);
    if(!hero[k]){hero[k]={name:base,qty:0,equipped:false,canonCp:null,wanted:false,sellCp:null};order.push(k);}
    hero[k].qty+=n;if(typeof isWorn==="function"&&isWorn(c,_ce[i].text))hero[k].equipped=true;}
  var wl=(typeof nodeWantedLive==="function")?nodeWantedLive(vtc.node):(vtc.node.wanted||[]);/* #481 D4: live wants only */
  var sell=[];for(i=0;i<order.length;i++){var r=hero[order[i]],canon=(typeof itemLookup==="function")?itemLookup(r.name):null,cp=(typeof itemValueCp==="function")?itemValueCp(canon):null;
    var w=wantedFor(wl,r.name);/* #577: THE want match (memory.js) — the want for exactly this item first, so "Warded ring (silver)" is paid the silver offer, not the first same-base one (#599 b3 keyed every want by its base, and two offers of one base shared a price and an allowance) */
    r.canonCp=cp;r.wanted=!!w;r.want=w?{key:wantedKey(w),item:String(w.item||""),by:w.by||"",per:Math.max(1,w.per|0),offer:String(w.offer||""),cp:w.cp}:null;/* #577: the IDENTITY of the want this row meets — it rides the sale line to the retirement (review (b) 4's first-want rule now holds by construction); #517 (c): and its bundle; #577 acceptance 2026-10-12 (probe 6): and its offer, so the plan and the row amount price it through wantedPayCp, the GM settle's own rule */
    /* #481 D4 (ruled 2026-09-29; amends #407 ruling ①): a WANTED item sells at the keeper's STATED offer, parsed once when
       the want was filed (its `cp`), for ONE unit (the want retires when met); an offer in words is no counter price. */
    if(w){r.offer=String(w.offer||"");if(w.cp!=null)r.sellCp=w.cp;else r.offerWords=true;}
    else if(cp!=null)r.sellCp=Math.floor(cp*SHOP_SELL_FRACTION);
    sell.push(r);}
  var live=(typeof nodeWaresLive==="function")?nodeWaresLive(vtc.node):(vtc.node.wares||[]),buy=[];
  for(i=0;i<live.length;i++){var ware=live[i];buy.push({name:ware.item,price:ware.price,cp:(ware.cp!=null?ware.cp:null),per:ware.per||1,note:ware.note||""});}/* #481 D5: "1 gp per 20" sells by the one, up to twenty */
  return {ok:true,keeper:vtc.keeper,shop:vtc.shop,key:vtc.key,node:vtc.node,coin:Number(c.coin)||0,sell:sell,buy:buy};
}
/* marks = {sell:{<lowercase name>:qty}, buy:{<lowercase name>:qty}} — what the player has clicked. */
function shopTradePlan(cat,marks){
  marks=marks||{};var ms=marks.sell||{},mb=marks.buy||{},lines=[],sellCp=0,buyCp=0,i,k,wantLeft=keyedDict(),overWant=null;
  for(i=0;i<cat.sell.length;i++){var r=cat.sell[i];k=r.name.toLowerCase();var q=ms[k]|0;if(q<=0||r.equipped||r.sellCp==null)continue;q=Math.min(q,r.qty);
    if(r.want){var wl=(r.want.key in wantLeft)?wantLeft[r.want.key]:WANT_BUYS*r.want.per;if(q>wl&&!overWant)overWant=r.want;wantLeft[r.want.key]=wl-q;}/* #577: one allowance per want — #517 (c): the bundle ("1 gp per 5" buys five) */
    var sl={kind:"sell",name:r.name,qty:q,unitCp:r.sellCp,cp:r.want?wantedPayCp(r.want,q):r.sellCp*q};/* #577 acceptance 2026-10-12 (probe 6): a wanted line is the offer's share for q units, rounded once (wantedPayCp — the GM settle's rule) — three of "1 gp per 3" pay 1 gp, never 3 × the stored unit 33 cp */if(r.want)sl.wantKey=r.want.key;/* #577: the line carries the want it was priced at, so ledgerApply retires THAT want and no other */lines.push(sl);sellCp+=sl.cp;}
  for(i=0;i<cat.buy.length;i++){var b=cat.buy[i];k=b.name.toLowerCase();var bq=Math.min(mb[k]|0,b.per||1);if(bq<=0||b.cp==null)continue;var lc=Math.round(b.cp*bq/(b.per||1));lines.push({kind:"buy",name:b.name,qty:bq,unitCp:Math.round(b.cp/(b.per||1)),cp:lc,price:b.price});buyCp+=lc;}/* a bundle line is the bundle price times its share */
  var netCp=buyCp-sellCp,coinAfter=cat.coin-netCp,ok=lines.length>0&&coinAfter>=0;
  var why=!lines.length?"nothing marked":(coinAfter<0?"short "+fmtCoin(netCp-cat.coin):"");
  /* #577: past a want's allowance the trade is refused, never trimmed — a silently dropped line would sell less than was marked */
  if(overWant){var _wb=WANT_BUYS*(overWant.per||1),nw=_wb===1?"one":String(_wb);ok=false;why=(overWant.by||cat.keeper)+" wants "+nw+" "+overWant.item+" — the offer pays once; mark just "+nw;}
  return {lines:lines,sellCp:sellCp,buyCp:buyCp,netCp:netCp,coinAfter:coinAfter,ok:ok,reason:why};
}
/* #407 ⑤ (owner 2026-09-16): ONE two-column LEDGER shape, used by the shop and the stash (and whatever comes next).
   A spec is data: two titled columns of rows {key,label,max,equipped,off,offReason,tag,sub}, an amount rule, a plan and a
   complete function. showLedgerModal (ui-modals) renders any spec; the builders below stay pure and engine-tested.
   Rows without a price sort to the bottom of their column (owner ask); equipped rows keep their place, greyed. */
/* #497 (owner 2026-09-30): how a tap steps a ledger row's count — the shop's counter and the chest share it. Up by one to the
   row's maximum, then back to none: "14/14" used to be a dead end, cleared only by a tap on the small count badge. A single
   item toggles. A count above the maximum (the stock shrank under an open modal) resets to none. Pure. */
function ledgerNextMark(cur,max){cur=cur|0;max=Math.max(1,max|0);return cur>=max?0:cur+1;}
// #104 — the prose voices a picker may OFFER: every entry not marked hidden, plus the one already
// chosen even when it is hidden (a retired voice stays on the campaign or blueprint that carries
// it, so the picker must show what the player has rather than silently moving them). Pure; every
// voice picker (the game's prose modal, the blueprint export, the designer) reads the list through here.
function visibleAuthors(list,selectedId){
  return (list||[]).filter(function(a){return a&&(!a.hidden||(selectedId!=null&&a.id===selectedId));});
}
function shopLedgerRows(cat){
  var sell=cat.sell.map(function(r){return {key:r.name.toLowerCase(),label:r.name,max:r.wanted?Math.min(WANT_BUYS*((r.want&&r.want.per)||1),r.qty):r.qty,/* #481 D4: a want buys one — #517 (c): one BUNDLE */equipped:r.equipped,off:r.equipped||r.sellCp==null,unit:r.sellCp,cp:r.want?wantedPayCp(r.want,r.want.per):r.sellCp,per:r.want?r.want.per:1,/* #577 acceptance 2026-10-12 (probe 6): a wanted row carries the WHOLE bundle's price, so its amount (ledgerRowAmount) is the plan's line */
    offReason:r.equipped?"Equipped \u2014 unequip it first":(r.sellCp==null?(r.offerWords?"Wanted, but the offer is in words (\u201c"+r.offer+"\u201d) \u2014 ask "+cat.keeper:"No price on record here \u2014 ask "+cat.keeper):""),tag:r.wanted?"wanted":"",hint:r.wanted?"Wanted here: the keeper's offer ("+r.offer+"), for "+((r.want&&r.want.per>1)?"up to "+(WANT_BUYS*r.want.per):"one"):"Half its listed value"};});
  sell.sort(function(a,b){var ap=a.unit==null?1:0,bp=b.unit==null?1:0;return ap-bp;});/* stable in ES2019+; a priced row never sinks below an unpriced one */
  var buy=cat.buy.map(function(b){return {key:b.name.toLowerCase(),label:b.name,max:b.per||1,/* #481 D5 */equipped:false,off:b.cp==null,unit:b.cp==null?null:Math.round(b.cp/(b.per||1)),cp:b.cp,per:b.per||1,offReason:b.cp==null?"Priced in words \u2014 ask "+cat.keeper:"",tag:"",note:b.note||"",/* #558: the keeper's own line rides to the card */hint:b.price+(b.note?" \u00b7 "+b.note:""),price:b.price};});
  buy.sort(function(a,b){var ap=a.unit==null?1:0,bp=b.unit==null?1:0;return ap-bp;});
  return {left:sell,right:buy};
}
/* #598: a ledger row's amount for q units — the bundle price times its share, in copper, formatted once. */
function ledgerRowAmount(r,q){return fmtCoin(Math.round((r.cp||0)*q/(r.per||1)));}
/* THE STASH LEDGER (#6 E11) — carried on the left (stow: green), in the house on the right (take: pink). Only in the hero's
   OWN house (node.owner = the hero). The plan lands through ledgerApply (game.js, #597). */
function stashTradeCatalog(){
  var def=(typeof kindDef==="function")?kindDef():null;if(!def||!def.stashQuantities)return {ok:false,reason:"no stash in this campaign"};
  var c=(typeof worldState!=="undefined"&&worldState&&worldState.character)||null;if(!c||!worldState.world)return {ok:false,reason:"no hero"};
  var key=(typeof currentNodeKey==="function")?currentNodeKey():null;if(!key||typeof memory==="undefined"||!memory||!memory.map)return {ok:false,reason:"no place on record"};
  var rk=(typeof locResolve==="function")?locResolve(key):key,node=memory.map.nodes[rk],leaf=(typeof locDisplayLeaf==="function")?locDisplayLeaf(rk):rk;
  if(!node||!node.owner)return {ok:false,reason:"not in a house ("+leaf+")"};
  if(node.owner!==c.name)return {ok:false,reason:"this is "+node.owner+"'s house \u2014 only its owner opens the chest"};
  var inv=c.inventory||[],carried=keyedDict(),order=[],i;
  var _se=invEntries(inv);/* #599 (b4): read through the module */
  for(i=0;i<_se.length;i++){var base=_se[i].name,n=_se[i].qty,k=stashKey(base);/* #481 D2 */
    if(!carried[k]){carried[k]={name:base,qty:0,equipped:false};order.push(k);}carried[k].qty+=n;if(typeof isWorn==="function"&&isWorn(c,_se[i].text))carried[k].equipped=true;}
  var stored=(typeof villageStash==="function")?villageStash(rk):[];
  return {ok:true,house:leaf,key:rk,node:node,hero:c.name,carried:order.map(function(k){return carried[k];}),stored:stored.map(function(r){return {name:r.name,qty:r.qty,room:r.room||null};})};
}
function stashLedgerRows(cat){
  return {left:cat.carried.map(function(r){return {key:(typeof stashKey==="function")?stashKey(r.name):r.name.toLowerCase(),/* #481 D2: the one stash identity */label:r.name,max:r.qty,equipped:r.equipped,off:r.equipped,unit:null,offReason:r.equipped?"Equipped \u2014 unequip it first":"",tag:"",hint:"Stow it in the house"};}),
    right:cat.stored.map(function(r){return {key:(typeof stashKey==="function")?stashKey(r.name):r.name.toLowerCase(),label:r.name,max:r.qty,equipped:false,off:false,unit:null,offReason:"",tag:r.room||"",hint:"Take it with you"};})};
}
/* marks = {stow:{<lowercase name>:qty}, take:{<lowercase name>:qty}} */
function stashTradePlan(cat,marks){
  marks=marks||{};var ms=marks.stow||{},mt=marks.take||{},lines=[],i,k,stow=0,take=0;
  function _mk(m,name){var a=(typeof stashKey==="function")?stashKey(name):name.toLowerCase();return (m[a]|0)||(m[name.toLowerCase()]|0);}/* #481 D2: marks keyed by the stash identity (a lowercase name still reads) */
  for(i=0;i<cat.carried.length;i++){var r=cat.carried[i];var q=_mk(ms,r.name);if(q<=0||r.equipped)continue;q=Math.min(q,r.qty);lines.push({kind:"stow",name:r.name,qty:q});stow+=q;}
  for(i=0;i<cat.stored.length;i++){var s=cat.stored[i];var tq=_mk(mt,s.name);if(tq<=0)continue;tq=Math.min(tq,s.qty);lines.push({kind:"take",name:s.name,qty:tq});take+=tq;}
  return {lines:lines,stowed:stow,taken:take,ok:lines.length>0,reason:lines.length?"":"nothing marked"};
}
/* #6 E8: the stash as data — the untaken rows of a node with qty and provenance. Pure; the geo block, the inventory panel
   and Car Mode all read this one function. */
function villageStash(key){
  if(typeof memory==="undefined"||!memory||!memory.map||!key)return [];
  var rk=(typeof locResolve==="function")?locResolve(key):key,node=memory.map.nodes[rk];if(!node||!node.items)return [];
  return node.items.filter(function(it){return !it.taken&&(it.qty===undefined||it.qty>0);}).map(function(it){return {name:it.name,qty:it.qty||1,placed:it.placed,by:it.by||null,room:it.room||null};});/* #408 ④: room rides the row */
}
/* #408 ②: arm the layout ask for a place anywhere (Table Talk's "no floor plan is recorded" offers it as one click; the
   village house fires it unasked). buildLayoutNote consumes the arm on its next run. Pure over worldState. */
function armLayoutAsk(key){
  if(typeof worldState==="undefined"||!worldState||!key)return false;
  worldState.layoutAskArmed=(typeof locResolve==="function")?locResolve(key):key;return true;
}
/* #408 ② the Table Talk offer: after an answer, offer "ask the GM to record this place's layout" as one click — decided
   from the PLAYER's own question (a spatial word), never by sniffing the model's answer (ruling ③'s principle: the
   player's words are the authoritative side). Pure: {key,label} when the place exists and holds no record, else null. */
var LAYOUT_SPATIAL_RE=/\b(room|rooms|floor ?plan|layout|kitchen|cellar|attic|loft|stair|stairs|upstairs|downstairs|door|doors|window|windows|hall|hallway|corridor|pantry|how (?:big|large|many rooms)|where (?:is|are) the)\b/i;
function layoutAskOfferFor(question,key){
  var q=String(question==null?"":question);if(!q.trim()||!key)return null;
  if(typeof memory==="undefined"||!memory||!memory.map)return null;
  var rk=(typeof locResolve==="function")?locResolve(key):key,node=memory.map.nodes[rk];
  if(!node||node.layout)return null;
  if(!LAYOUT_SPATIAL_RE.test(q))return null;
  return {key:rk,label:(typeof locDisplayLeaf==="function")?locDisplayLeaf(rk):rk};
}
/* #431 (owner 2026-09-21): what lies at the CURRENT node, as ONE readout for the turn's summary line —
   "Here: Folding camp stove, Rope ×2 (main room)". Every kind: placed items live on every map node (fileLocationItem
   keys by the current node), so the line works in an adventure's tavern as in the village house. Rows the party took
   (adventure toggle) or emptied (village qty 0) are excluded; "" when nothing lies here. This REPLACES the side panel's
   "Your house" group (#6 E8, villageHouseGroup — deleted): the readout rides the info chunk beside "Present:", the
   panel keeps only the counter/chest/design rows. It is a UI line only — never the transcript, never the prompt. */
/* #452 (owner 2026-09-24): the turn's summary line links each PRESENT name to its sheet. Pure: takes the summary
   lines, returns the HTML addMsg renders. Only a "Present:" line changes, and only a name the roster or memory
   knows becomes a link — an unknown name stays text; every other line is escaped exactly as before (the #431 byte
   pins hold). The link is a data-npc span (audit E69: never a name inside an inline onclick); ui-shell.js binds ONE
   delegated click on the story pane (wireSummaryNpcLinks). */
/* #481 A7 (audit 2026-09-29, Fable-approved): a mutation line that did NOT land as written — refused, ignored, withheld or
   kept — starts with "⚠ " where it is WRITTEN (tag_table.js, identity.js, api.js; the "#481 A7 source" test lints every
   push). Everything that sorts refusals from receipts keys on that leading glyph through this one predicate, never on
   the words: the summary renderer, the chest, the counter, the undo and the sheet sync. A ⚠ inside a receipt
   ("+Rope (⚠ count clamped …)") is not a refusal. */
var MUT_WARN_GLYPH="⚠ ";
function mutLineWarns(line){return line!=null&&String(line).indexOf(MUT_WARN_GLYPH)===0;}
function summaryLineHTML(lines){
  var out=[],i;
  for(i=0;i<lines.length;i++){
    var line=String(lines[i]);
    if(mutLineWarns(line)){out.push("<span class=\"sum-warn\">"+escHtml(line)+"</span>");continue;}/* #481 A7: only a glyph line changes */
    if(line.indexOf("Present: ")!==0){out.push(escHtml(line));continue;}
    var labels=line.slice(9).split(", "),parts=[],j;
    for(j=0;j<labels.length;j++){
      var lab=labels[j],m=lab.match(/^(.*?)( \([^()]*\))?$/),nm=m?m[1]:lab,suf=(m&&m[2])||"";
      var known=!!((typeof wsNpcByName==="function"&&wsNpcByName(nm))||(typeof memory!=="undefined"&&memory&&memory.npcs&&memory.npcs[nm]));
      var linkKey=known?nm:"";
      if(!linkKey&&typeof worldState!=="undefined"&&worldState&&worldState.nameGate&&Array.isArray(worldState.npcs)&&typeof npcShownName==="function"){
        var _mh=[],_mi;
        for(_mi=0;_mi<worldState.npcs.length;_mi++){var _mn=worldState.npcs[_mi];if(_mn&&!npcNameKnown(_mn)&&npcShownName(_mn.name)===nm)_mh.push(_mn.name);}
        if(_mh.length===1)linkKey=_mh[0];
      }
      parts.push(linkKey?"<span class=\"sum-npc\" data-npc=\""+escHtml(linkKey)+"\">"+escHtml(nm)+"</span>"+escHtml(suf):escHtml(lab));
    }
    out.push("Present: "+parts.join(", "));
  }
  return out.join(" | ");
}
/* #740 (owner 2026-11-13): the World State panel lists a character only once the player has DISCOVERED it — a
   blueprint's seeded cast, the residents and the backstory bonds sit on the roster from Begin (met:0, no status) and
   were listed before the story had named anyone: a spoiler. Discovered = play has touched the record: a play-time
   creation (met), an introduction, any status write, a death, or a memory record with a first encounter, a sighting or
   a mention. The same signal family as the GM's seeded-bench reminder (api.js, #143), read here for DISPLAY only —
   nothing the prompt or the parser sees. `mem` is the character's memory.npcs record, or nothing. */
function npcDiscovered(n,mem){
  if(!n)return false;
  mem=mem||{};
  return !!(n.dead||n.introduced||n.met>0||n.status||(n.statusTurn||0)>0||mem.firstEncounter||mem.lastSeenAt||mem.lastMentioned);
}
/* The panel's character rows, pure: the non-party characters the player has discovered, each with its mood (the status)
   and its factions as play filed them ([NPC_FACTION:] → memory.npcGraph.npcFactions).
   Only a LIST is read as a character's factions (a character named "toString" finds an inherited function, not a list).
   #827 (owner 2026-12-04: "just as damaging to the narrative to know going in if an NPC is a ally as it is an
   antagonist"; ruled: never show it): a row NEVER carries the stance (`rel`: a blueprint's role, or what the GM's
   [NPC:] tag files). It is the GM's working note; the two #821 playtests printed "antagonist" beside a disguised
   courier the moment they appeared. The record and the GM's roster keep it; the player judges from the story. */
/* #870 S50: living NPC mood is scene-scale (matching api.js MOOD_AUDIT_TURNS). Hide stale
   living moods on screen once expired; fresh moods and deceased statuses stay visible. */
function npcFreshStatus(n,curTurn){
  if(!n||!n.status)return "";
  if(n.dead||(typeof npcDeadStatus==="function"&&npcDeadStatus(n.status)))return n.status;
  if(typeof curTurn==="number"&&(n.statusTurn||0)>0){
    var limit=(typeof MOOD_AUDIT_TURNS==="number")?MOOD_AUDIT_TURNS:10;
    if(curTurn-n.statusTurn>=limit)return "";
  }
  return n.status;
}
function worldStateNpcRows(npcs,memNpcs,npcFactions,curTurn){
  var out=[],i,n,bits,facs,turnNow=(typeof curTurn==="number")?curTurn:(typeof worldState!=="undefined"&&worldState&&npcs===worldState.npcs&&typeof worldState.turn==="number"?worldState.turn:undefined);
  for(i=0;i<(npcs||[]).length;i++){
    n=npcs[i];
    if(!n||n.partyMember)continue;
    if(!npcDiscovered(n,memNpcs?memNpcs[n.name]:null))continue;
    bits=[];
    if(n.status)bits.push(n.status);
    if(n.status&&!npcFreshStatus(n,turnNow))bits.shift();
    facs=(npcFactions&&Array.isArray(npcFactions[n.name]))?npcFactions[n.name].filter(function(e){return !!e&&typeof e==="object"&&!!e.faction;}):[];/* audit 2026-11-19, U13: a null entry threw and blanked the panel */
    out.push({name:n.name,shown:(typeof npcShownName==="function")?npcShownName(n.name):n.name,/* #786: the label; `name` stays the key */text:bits.join(" / "),faction:facs.map(function(e){return e.faction+(e.role?" ["+e.role+"]":"");}).join(", ")});
  }
  return out;
}
function hereItemsLine(){
  if(typeof worldState==="undefined"||!worldState||!worldState.world||typeof memory==="undefined"||!memory||!memory.map||!memory.map.nodes)return "";
  var key=(typeof currentNodeKey==="function")?currentNodeKey():null;if(!key)return "";
  var rk=(typeof locResolve==="function")?locResolve(key):key,node=memory.map.nodes[rk];
  if(!node||!node.items||!node.items.length)return "";
  var parts=[],units=0,i;
  for(i=0;i<node.items.length;i++){var it=node.items[i];if(!it||!it.name||it.taken||it.qty===0)continue;units+=(it.qty>1?it.qty:1);parts.push(it.name+(it.qty>1?" ×"+it.qty:"")+(it.room?" ("+it.room+")":""));}
  if(!parts.length)return "";
  /* #432 (owner 2026-09-21): the chest holds a LOT — ONE entry with the count, never the contents (the chest modal lists
     them). #481 A6 (ruled 2026-09-29): decided by the NODE, not the kind — only the hero's OWN house has a chest the
     hero opens (stashTradeCatalog's gate), so only there does a container show by name with its count; the Hall, a shop
     and another resident's house name what lies there, as an adventure always has. No container model yet. */
  var hero=worldState.character&&worldState.character.name;
  if(node.owner&&hero&&node.owner===hero)return "Here: chest ("+units+" item"+(units===1?"":"s")+")";
  return "Here: "+parts.join(", ");
}
/* #6 G: the Hall's node key — one place, one key. */
function villageHallKey(base){var v=base||(typeof worldState!=="undefined"&&worldState&&worldState.world&&worldState.world.location)||"The Village";return v+"|the Village Hall";}
/* #6 D3: the commons a resident may be found in — the map's filed shops first (the GM's own geography), then the kind's
   fallback list; leaf names, deduped, in a stable order. */
function villageCommons(){
  var def=(typeof kindDef==="function")?kindDef():null,out=[],seen=keyedDict(),k;if(!def)return out;
  var v=(typeof worldState!=="undefined"&&worldState&&worldState.world&&worldState.world.location)||"The Village";
  function add(x){var s=String(x||"").trim();if(!s)return;var low=s.toLowerCase();if(seen[low])return;seen[low]=1;out.push(s);}
  if(typeof memory!=="undefined"&&memory&&memory.map){var keys=Object.keys(memory.map.nodes).sort();for(k=0;k<keys.length;k++){var n=memory.map.nodes[keys[k]];if(n&&n.parent&&(typeof locSame==="function"?locSame(n.parent,v):n.parent===v)&&isShopNode(keys[k],n))add(typeof locDisplayLeaf==="function"?locDisplayLeaf(keys[k]):keys[k].split("|").pop());}}
  (def.commons||[]).forEach(add);
  return out;
}
/* #6 D3: residents ROAM (owner, 2026-09-12). Pure and deterministic over the name and the campaign clock: at home through the
   night, otherwise a commons chosen by a name hash and the three-hour block, so the same resident is in the same place for a
   while and somewhere else later. A whereabouts line, not a presence stamp — the story places them with tags. */
/* #481 B6 (audit 2026-09-29, Fable-approved): the ONE open-at-the-hour predicate — the geo block's OPEN/CLOSED line and the
   residents' whereabouts both read it. null = no hours on record (read as open). Overnight ranges (20-4) wrap. Pure. */
function nodeOpenAtHour(node,hr){if(!node||!node.hours)return null;var h=node.hours;if(h.open===h.close)return true;/* #527 (8): "6-6" opens at six and closes at six the next day — round the clock, never always closed */return (h.open<h.close)?(hr>=h.open&&hr<h.close):(hr>=h.open||hr<h.close);}
/* #481 B4: is this shop open NOW? Its hours at the clock's hour (nodeOpenAtHour, the one predicate); a place with no hours on
   record — none filed yet, or [LOCATION_HOURS:none] — counts as open, so a keeper of record is never lost to a missing record. */
function shopOpenNow(node,min){/* #527 (8): `min` = the clock minute to judge at (the trade gate passes the coin's own moment); absent = now */
  if(!node||!node.hours||typeof clockMinuteOfDay!=="function")return true;
  return nodeOpenAtHour(node,Math.floor(clockMinuteOfDay(min==null?undefined:min)/60))!==false;
}
/* #481 B6: ONE renderer for a resident's whereabouts — "<name> is at home" / "<name> is at <place>". The RESIDENTS note used to
   join a name and a place with a bare "is" ("Thessa Saltborn is the animal handler's yard"). Serves RESIDENTS ABOUT, the
   RETURN change, the whispers facts and the Car Mode recap. */
/* #593 (owner ruling 2026-10-11, "confirm to commit"; precedent: the W7 staged bond write, identity.js): a Village RESIDENT's
   standing with the hero moves only through play that earns it. The NPC handler asks residentRelWrite before it lands a relation:
   when the kind says so (residentRelConfirm) and the NPC is a resident, a word OUTSIDE the good-standing vocabulary (RESIDENT_REL_GOOD_RE:
   the warm words and the baseline — the 2026-10-12 acceptance showed a closed COLDER list lets any unlisted synonym through) written over
   a standing INSIDE it is STAGED on worldState.residentRelChanges with a receipt and a toast, canon
   unchanged; the SAME relation written again on a LATER response commits it (a same-response duplicate cannot confirm; a staged
   preimage that moved is dropped and said; a different colder proposal while one waits is refused and said); a proposal nobody
   repeats for RESIDENT_REL_EXPIRE_TURNS turns is dropped, said once, at the next relation write. A warmer word, a restatement, a
   visitor and the adventure land at once. No prompt note asks for the confirmation on purpose: sustained friction IS the earning.
   The one case this does not see is a relation written by something other than the NPC tag (none today). */
var RESIDENT_REL_GOOD_RE=/\b(?:resident|residents|acquaintance|acquaintances|neutral|unknown|stranger|ally|allies|allied|friend|friends|friendly|friendship|befriended|trusted|trusting|trusts|trust|fond|fondness|love|loves|loved|loving|lover|lovers|beloved|sweetheart|betrothed|spouse|wife|husband|partner|partners|kin|kinsman|kinswoman|family|sister|brother|mother|father|daughter|son|cousin|aunt|uncle|grandmother|grandfather|niece|nephew|mentor|mentors|teacher|student|apprentice|protege|prot\u00e9g\u00e9|neighbou?r|neighbou?rs|neighbou?rly|welcome|welcoming|warm|warming|warmly|warmed|cordial|kind|kindly|respect|respects|respected|respectful|admires?|admired|admiring|adores?|adored|dear|close|comrade|comrades|companion|companions|owes? you|indebted|grateful|gratitude|thankful|loyal|loyalty|devoted|devotion|protective|protector|patron|benefactor|supporter|supportive|amused|cheerful|pleased|glad|happy|at ease|easy|relaxed|open|frank|honest|fair|regular|customer|client|employer|employee|colleague|business partner|guest|host|hostess)\b/i;
var RESIDENT_REL_EXPIRE_TURNS=12,RESIDENT_REL_CAP=8;
function residentRelGood(rel){return RESIDENT_REL_GOOD_RE.test(String(rel||""));}/* a standing in good order: a warm word, or the baseline; anything outside the vocabulary counts as colder, so no unlisted synonym can land unasked (the 2026-10-12 acceptance's fourteen) */
function residentRelPending(name){var q=(typeof worldState!=="undefined"&&worldState)?worldState.residentRelChanges:null,i;if(!q)return null;for(i=0;i<q.length;i++)if(q[i].name===name)return q[i];return null;}
/* #614 (owner ruling 2026-10-12): a proposal is keyed by the resident's NAME and an NPC merge retires the duplicate's name — the proposal used to
   wait under the dead key until it expired. The NPC_MERGE handler (both merge vocabularies) hands it to the survivor: the name changes; the
   preimage and the staging turn stay, so a repeat on the staging turn is still a same-response duplicate, and a survivor whose standing is not
   the preimage drops it at the repeat (the moved-preimage rule) — never a commit onto a standing nobody reviewed. When the survivor has a
   proposal of its own, the survivor's waits on and the duplicate's is dropped. Both branches are said in R.muts. */
function residentRelRekey(canonical,duplicate,R){
  var p=residentRelPending(duplicate);if(!p||canonical===duplicate)return;
  var what=" (\""+p.prev+"\" → \""+p.next+"\", staged t"+p.turn+")";
  if(residentRelPending(canonical)){var q=worldState.residentRelChanges;q.splice(q.indexOf(p),1);/* the survivor's own proposal remains, so the queue is never empty here */
    if(R&&R.muts)R.muts.push("⚠ Resident relation proposal DROPPED (merged into "+canonical+", whose own proposal waits): "+duplicate+what);
    if(typeof console!=="undefined")console.warn("[npc] #614 the merge of "+duplicate+" into "+canonical+" dropped "+duplicate+"'s waiting relation proposal — "+canonical+"'s own waits on");return;}
  p.name=canonical;
  if(R&&R.muts)R.muts.push("Resident relation proposal re-keyed: "+duplicate+" -> "+canonical+what);
}
function residentRelExpire(R,turn){
  var q=(typeof worldState!=="undefined"&&worldState)?worldState.residentRelChanges:null,i;if(!q||!q.length)return;
  for(i=q.length-1;i>=0;i--){if(turn-q[i].turn>=RESIDENT_REL_EXPIRE_TURNS){if(R&&R.muts)R.muts.push("Resident relation proposal expired unconfirmed: "+q[i].name+" (\""+q[i].prev+"\" \u2192 \""+q[i].next+"\", staged t"+q[i].turn+", "+(turn-q[i].turn)+" quiet turns) \u2014 the standing stays \""+q[i].prev+"\"");if(typeof console!=="undefined")console.log("[npc] #593 resident relation proposal for "+q[i].name+" expired unconfirmed after "+(turn-q[i].turn)+" turns");q.splice(i,1);}}
  if(!q.length)delete worldState.residentRelChanges;
}
/* true = the caller may land `next` as the relation now; false = staged, confirmed-elsewhere or refused — every branch is said in R.muts. */
function residentRelWrite(npc,next,R){
  var turn=(R&&typeof R.turn==="number")?R.turn:((typeof worldState!=="undefined"&&worldState&&worldState.turn)||0);
  residentRelExpire(R,turn);
  var def=(typeof kindDef==="function")?kindDef():null;
  if(!def||!def.residentRelConfirm||!npc||!npc.resident)return true;/* the kind lets relations move freely, or this is no resident */
  var prev=String(npc.rel||"");next=String(next||"");
  if(next===prev)return true;/* a restatement */
  if(residentRelGood(next)||!residentRelGood(prev)){
    /* a word in good standing, or any word over a standing that is already outside it: lands; a waiting proposal for this resident is moot */
    var old=residentRelPending(npc.name);if(old){var q0=worldState.residentRelChanges;q0.splice(q0.indexOf(old),1);if(!q0.length)delete worldState.residentRelChanges;if(R&&R.muts)R.muts.push("Resident relation proposal withdrawn (the standing was written anew): "+npc.name+" (\""+old.next+"\" dropped)");}
    return true;}
  var p=residentRelPending(npc.name),q;
  if(p){
    q=worldState.residentRelChanges;
    if(p.turn>=turn){if(R&&R.muts)R.muts.push("⚠ Resident relation change NOT confirmed (same-response duplicate): "+npc.name+" \u2014 write it again on a later turn");return false;}
    if(p.prev!==prev){q.splice(q.indexOf(p),1);if(!q.length)delete worldState.residentRelChanges;if(R&&R.muts)R.muts.push("⚠ Resident relation proposal DROPPED (the standing moved since staging: \""+p.prev+"\" is now \""+prev+"\") \u2014 "+npc.name+" stays \""+prev+"\"; write it again to restage");return false;}
    if(p.next.toLowerCase()!==next.toLowerCase()){if(R&&R.muts)R.muts.push("⚠ Resident relation change refused \u2014 a different change is already awaiting confirmation: "+npc.name+" (\""+p.next+"\" staged t"+p.turn+", \""+next+"\" written)");return false;}
    q.splice(q.indexOf(p),1);if(!q.length)delete worldState.residentRelChanges;
    if(R&&R.muts)R.muts.push(npc.name+": relation "+next+" (confirmed \u2014 written again at t"+turn+", staged t"+p.turn+"; was \""+prev+"\")");
    if(typeof showToast==="function")showToast(npc.name+"'s standing is now \""+next+"\" \u2014 written twice, so it stands (#593)");
    return true;}
  q=worldState.residentRelChanges||(worldState.residentRelChanges=[]);
  if(q.length>=RESIDENT_REL_CAP){if(R&&R.muts)R.muts.push("⚠ Resident relation change REFUSED ("+RESIDENT_REL_CAP+" proposals already waiting): "+npc.name+" stays \""+prev+"\"");if(typeof console!=="undefined")console.warn("[npc] #593 resident relation queue full \u2014 "+npc.name+" stayed '"+prev+"'");return false;}
  q.push({name:npc.name,prev:prev,next:next,turn:turn});
  if(R&&R.muts)R.muts.push("Resident relation change staged: "+npc.name+" (\""+prev+"\" \u2192 \""+next+"\"; canon unchanged \u2014 the same relation on a later response commits it)");
  if(typeof showToast==="function")showToast("⚠ "+npc.name+"'s standing was written \""+next+"\" \u2014 a resident's relation moves only through sustained play; it stands if the GM writes it again (#593)");
  return false;
}
function residentWhereText(name,wh){if(!wh)return "";return name+" is "+(wh.home?"at home":"at "+wh.place);}
/* #481 B6: the ONE leading-travel parse — validateSuggestion's rule ⑦ and the RESIDENTS note's travel wait both read it.
   Returns the named destination, or null. Pure. */
function travelActionTarget(t){var m=String(t==null?"":t).match(/^\s*(?:press on (?:toward|to)|head (?:back )?(?:to|for|toward|towards)|travel (?:back )?to|return to|go (?:back )?to|head(?=\s+home\b)|set out (?:for|toward|towards)|ride (?:back )?(?:to|toward|towards)|march (?:to|toward|towards)|journey (?:to|toward|towards)|make for)\s+(.+)$/i);return m?m[1]:null;}
function residentWhereabouts(name,min){
  var def=(typeof kindDef==="function")?kindDef():null;if(!def||!def.roam)return null;
  var m=(typeof min==="number")?min:((typeof clockNow==="function")?clockNow():0),day=(typeof MIN_PER_DAY==="number")?MIN_PER_DAY:1440;
  /* the campaign clock counts ELAPSED minutes and clock%day==0 is dawn (clock.js #89/#106b): the hour of day comes from
     clockMinuteOfDay (#409, the ONE reader); the inline form survives only for a load order where clock.js is absent */
  var dawn=(typeof DAWN_OFFSET_MIN==="number")?DAWN_OFFSET_MIN:360,hour=Math.floor(((typeof clockMinuteOfDay==="function")?clockMinuteOfDay(m):((((m%day)+day)%day+dawn)%day))/60);
  if(hour>=22||hour<6)return {place:null,home:true};
  /* #481 B6: a commons CLOSED at the hour is nobody's whereabouts (Nyla "in the tavern" at 7:40, its hours 10-24) */
  var v=(typeof worldState!=="undefined"&&worldState&&worldState.world&&worldState.world.location)||"The Village";
  var list=villageCommons();
  if(!list.length)return {place:null,home:true};
  var h=0,s=String(name||""),i;for(i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))>>>0;
  /* Opening hours cannot renumber the name-and-time schedule. Closed preferred venues use the next open commons. */
  var start=(h+Math.floor(hour/3))%list.length;
  for(i=0;i<list.length;i++){
    var place=list[(start+i)%list.length],key=v+"|"+place,nd=(typeof memory!=="undefined"&&memory&&memory.map)?memory.map.nodes[(typeof locResolve==="function")?locResolve(key):key]:null;
    if(nodeOpenAtHour(nd,hour)!==false)return {place:place,home:false};
  }
  return {place:null,home:true};
}
/* #6 G4: the File-menu row shows for an open, closable campaign with at least one turn behind it. */
function closeMenuVisible(){var def=(typeof kindDef==="function")?kindDef():null;return !!(typeof worldState!=="undefined"&&worldState&&def&&def.closable&&!campaignEnded()&&(worldState.turn||0)>=1);}
/* #6 C3: Car Mode speaks STATE in the village — who you are, where, the day and hour, the purse, the house, who is about. */
function villageRecapText(){
  var ws=worldState,c=ws.character||{},v=(ws.world&&ws.world.location)||"The Village",sub=ws.world&&ws.world.sublocation;
  var dn=(typeof clockDayNumber==="function")?clockDayNumber():1,tod=(typeof clockTimeOfDay==="function")?clockTimeOfDay():"";/* the ONE player-facing stamp, same as the caption */
  var s="You are "+(c.name||"the hero")+", in "+v+(sub?", at "+sub:"")+". Day "+dn+(tod?", "+tod:"")+". "+fmtCoin(c.coin||0)+".";
  var st=(typeof villageStash==="function")?villageStash(villageHouseKey(c.name)):[];
  s+=st.length?" Your house holds "+st.map(function(r){return r.name+(r.qty>1?", "+r.qty+" of them":"");}).join("; ")+".":" Your house holds nothing.";
  var about=[],i,npcs=ws.npcs||[];for(i=0;i<npcs.length&&about.length<3;i++){var n=npcs[i];if(!n.resident||(typeof npcIsDead==="function"&&npcIsDead(n)))continue;var w=residentWhereabouts(n.name);if(w&&!(typeof scenePresentNow==="function"&&scenePresentNow(n.name)))about.push(residentWhereText(n.name,w));/* #481 B6: one renderer; nobody in the scene gets whereabouts */}
  if(about.length)s+=" About the village: "+about.join("; ")+".";
  return s;
}
/* #6 E10 (owner, 2026-09-13): a house is a SUB-LOCATION with ONE key. The GM writes "Ammut's home", "the cottage of Frizwick",
   "my house"; the engine keys the house as <Owner>'s house. Returns the owner's exact name when a sub-location name is a
   house of the hero or a living resident, else null. Village only; the adventure never rewrites a name. */
function villageHouseOwnerFor(subName){
  var def=(typeof kindDef==="function")?kindDef():null;if(!def||!def.stashQuantities||typeof worldState==="undefined"||!worldState)return null;
  var s=String(subName||"").toLowerCase().replace(/[’]/g,"'").trim();if(!/\b(house|home|cottage|hut|manor|quarters|lodgings|place)\b/.test(s))return null;
  var names=[],i;if(worldState.character&&worldState.character.name)names.push(worldState.character.name);
  var npcs=worldState.npcs||[];for(i=0;i<npcs.length;i++)if(npcs[i].resident&&!(typeof npcIsDead==="function"&&npcIsDead(npcs[i])))names.push(npcs[i].name);
  if(/^(my|your|own|the hero's)\b/.test(s)||/\b(my|your)\s+(own\s+)?(house|home|cottage|hut|manor|quarters|lodgings|place)\b/.test(s))return names[0]||null;
  /* #482 (found building #481 A7): a name owns a house as the WHOLE name (word-bounded, a leading article optional) or as
     one of its distinctive words in a NAME position — a possessive ("Maud's cottage", "Daeris' house") or after "of" ("the cottage
     of Frizwick"). A bare word is never enough: the first-word rule let "The Entity" own every "the … house" (the well
     house, the market place — and "the cottage of Frizwick", the longest match winning), and "Old Maud" "the old house".
     A whole-name match outranks a word match; within a class the longer name wins. */
  function esc(x){return x.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");}
  var best=null,bestScore=-1,j;
  for(i=0;i<names.length;i++){var full=String(names[i]).toLowerCase().replace(/[’]/g,"'").trim(),bare=full.replace(/^(the|a|an)\s+/,""),hit=0;
    if(new RegExp("(^|[^a-z0-9])(?:"+esc(full)+"|"+esc(bare)+")(?![a-z0-9])").test(s))hit=2;
    else{var toks=bare.split(/\s+/);for(j=0;j<toks.length&&!hit;j++){if(toks[j].length<2||_NPC_STOP[toks[j]])continue;var e=esc(toks[j]);
      if(new RegExp("(^|[^a-z0-9])"+e+"'(?:s(?![a-z0-9])|\\s|$)").test(s)||new RegExp("(^|[^a-z0-9])of\\s+(?:the\\s+)?"+e+"(?![a-z0-9])").test(s))hit=1;}}
    if(hit&&hit*1000+full.length>bestScore){bestScore=hit*1000+full.length;best=names[i];}}
  return best;
}
/* #6 E11 (owner, 2026-09-13): the commons are pre-minted, and a GM naming that carries a commons word folds into the
   pre-minted node — "tavern common room" is the tavern, "the alchemist's shop with the green door" is the alchemist's —
   so wares, hours and presence keep ONE node per shop. Returns the commons leaf or null. Village only. */
function villageCommonFor(subName){
  var def=(typeof kindDef==="function")?kindDef():null;if(!def||!def.commons||typeof worldState==="undefined"||!worldState||!memory||!memory.map)return null;
  var s=String(subName||"").toLowerCase().replace(/[’]/g,"'"),v=(worldState.world&&worldState.world.location)||"The Village",i;
  for(i=0;i<def.commons.length;i++){var leaf=def.commons[i];if(!memory.map.nodes[v+"|"+leaf])continue;if(s===leaf.toLowerCase())return leaf;
    var stem=leaf.toLowerCase().replace(/^the\s+/,"").replace(/'s$/,"").replace(/'s\s+\w+$/,"");/* the tavern → tavern; the alchemist's → alchemist; the animal handler's yard → animal handler */
    if(stem&&new RegExp("\\b"+stem.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).test(s))return leaf;}
  return null;
}
function villageHouseKey(name,base){var v=base||(typeof worldState!=="undefined"&&worldState&&worldState.world&&worldState.world.location)||"The Village";return v+"|"+String(name||"").trim()+"'s house";}

// #458 (owner ask 2026-09-25): the ONE shape gate for a SAY mood — the optional |mood field of [SAY:Name|mood], HOW a
// line is spoken. A short phrase only: letters, spaces, commas and hyphens, at most SAY_MOOD_MAX characters after
// whitespace is collapsed. Anything else (a sentence, digits, quotes, brackets, a colon, a pipe) returns "" — the caller
// drops the mood and says so in the console; the speaker binding is never at stake. Pure; shared by the deriver
// (deriveSpeakerMapFromTags, game.js) and the request builder (_markupGroup, tts.js — re-checked at send time so nothing
// hand-edited into a save reaches a provider). Hyphens admitted at build ("matter-of-fact", "sing-song").
var SAY_MOOD_MAX=40;
/* #477 (owner 2026-09-28, Village t198): Thessa's [SAY:…|speaking carefully] reached Inworld as "[speak speaking carefully]"
   and the model paced her like a dirge; her next line ("sound amused") was fine. A mood that names a MANNER OF SPEAKING is
   a stage direction, not a feeling: the speech verb is dropped, a bare pacing phrase is dropped (the model over-renders
   pace), a feeling passes, and volume (whisper, shout, softly) stays because the model renders it well. Pure; the Inworld
   prefix (tts.js _markupPrefix) routes every non-sound part through it. The doc may still teach "slow and measured" —
   other readers render pace sanely; this is the one boundary where it does harm. #555 made the pass an allow-list (below). */
var SAY_SPEECH_VERB_RE=/^(speak|speaking|speaks|say|saying|says|sound|sounding|sounds|talk|talking|talks|tell|telling|tells|voice|voiced|tone|toned|reply|replying|replies|answer|answering|answers|add|adding|adds|note|noting|notes|remark|remarking|remarks|observe|observing|observes)\b\s*/i;
/* #555 (owner 2026-10-02, Village t264: Nyla's |low, practical| reached Inworld as "[speak low, practical]" and she dragged like a
   dirge again — the second failure of the #477 class). A deny-list of pacing words cannot enumerate the ways an adjective slows
   the model ("low" is volume AND energy; "practical" reads as flat and deliberate), so the gate is now an ALLOW-list: a part
   steers only when every word of it is a FEELING that renders as a feeling, or a VOLUME word (whisper, shout, softly); anything
   else — pace, energy, pitch, manner, gravity ("solemn" and "grave" push tempo, so they are out; "sad" and "mournful" stay,
   a sad line should sound sad) — is dropped and logged by the prefix. Adding a word that proves to render well is one entry. */
var SAY_STEER_WORDS=(function(){var o=Object.create(null);/* audit 2026-11-19, C11: a plain object answered for "constructor" — an inherited name passed the allow-list */("amused fond warm warmly cheerful cheery happy glad delighted pleased excited eager enthusiastic playful teasing wry sly smug proud "
  +"curious interested intrigued surprised startled astonished alarmed afraid scared frightened terrified nervous anxious worried uneasy tense "
  +"angry furious annoyed irritated exasperated bitter cold stern firm sharp impatient urgent desperate pleading hopeful relieved grateful "
  +"tender gentle kind affectionate sad sorrowful mournful grieving hurt weary tired bored scornful mocking sarcastic sardonic dry deadpan "
  +"giddy giggling laughing breathless confident calm serious earnest sincere apologetic embarrassed sheepish shy coy flirtatious suspicious wary "
  +"bright brightly light lightly merry jovial jolly gleeful upbeat brisk crisp lively animated spirited fierce heated indignant outraged aghast dismayed "
  +"wistful nostalgic rueful regretful remorseful guilty ashamed humble modest gracious polite courteous friendly welcoming reassuring soothing patient "
  +"doubtful skeptical sceptical dubious puzzled baffled bewildered confused thoughtful pensive distracted dreamy awed reverent fervent passionate "
  +"longing yearning lovesick jealous envious possessive protective fatherly motherly brotherly sisterly "
  +"disgusted horrified shocked thrilled triumphant defiant stubborn sulky grumpy cheeky mischievous "
  +"whisper whispering whispered whispers softly soft quietly quiet hushed murmuring murmured muttering muttered loud loudly louder shouting shouted shouts yelling yelled yells bellowing bellowed hissing hissed growling growled snapping snapped "
  /* the non-verbal sounds: a reader with a sound table routes them to their own bracket before the steer; a reader without one keeps them as steering (#462) */
  +"laugh laughs laughing giggle giggles giggling chuckle chuckles chuckling sigh sighs sighing breathe breathing gasp gasps gasping clear throat cough coughs coughing yawn yawns yawning sob sobs sobbing groan groans groaning").split(" ").forEach(function(w){if(w)o[w]=1;});return o;})();
function sayMoodSteer(part){
  var p=String(part||"").replace(/\s+/g," ").replace(/^\s+|\s+$/g,"");
  p=p.replace(SAY_SPEECH_VERB_RE,"");
  if(!p)return "";
  var words=p.toLowerCase().split(/[\s-]+/).filter(function(w){return !!w;}),i;
  for(i=0;i<words.length;i++)if(!SAY_STEER_WORDS[words[i].replace(/[^a-z]/g,"")])return "";/* one word outside the list and the part is a stage direction, not a feeling */
  return p;
}
/* #481 C4 (audit 2026-09-29, Fable-approved): the ONE skeleton title key — the prompt SHOWS acts and arcs as "Act 1: title" /
   "Arc 3: title", and the GM's close tag may drop the numbering (the Necrotic act closed 8 turns late) or copy it (a fae arc
   was ignored). A leading "Act|Arc <n>" with its separator, and case, are not part of the identity. Pure. */
function skeletonTitleKey(t){return String(t==null?"":t).trim().replace(/^(?:act|arc)\s*\d+\s*[:.\-–—]\s*/i,"").trim().toLowerCase();}
function sayMoodShape(raw){
  var s=String(raw==null?"":raw).replace(/\s+/g," ").replace(/^\s+|\s+$/g,"");
  /* #481 E1 (audit 2026-09-29, Fable-approved): since t202 the GM writes a LABEL in front of the mood — "mood:bright, giggle" —
     and the colon failed the shape, so every mood (and every laugh, giggle and sigh) was dropped. The label is stripped
     BEFORE the cap and the shape test; everything else the #458 gate refuses stays refused. */
  s=s.replace(/^(?:mood|emotion|tone)\s*[:=]\s*/i,"");
  if(!s||s.length>SAY_MOOD_MAX)return "";
  return /^[A-Za-z][A-Za-z ,-]*$/.test(s)?s:"";
}

// #460 ① (owner 2026-09-25, village Nyla "still isn't coming through"): a sheeted resident's GM-written mood is kept to
// what they are DOING — the sheet plays their disposition. Comma-separated parts survive when they read as an activity
// (a present participle: "sorting dried goods", "watching the door") or a place ("at the market with her basket");
// bare disposition words ("pleasant", "cheerful, warm") are dropped by the tag handler, loudly. A proxy, not a judge:
// an adjective ending in -ing ("charming") passes as a doing — accepted, recorded on the row.
var MOOD_PLACE_RE=/^(?:at|in|on|by|with|behind|before|beside|near|under|over|inside|outside|out|up|down|to|from|among|beneath|atop|toward|towards|about|around|through|across|against|along|between|into|onto|upon|off|back|away|home|abroad|alone)\b/i;
/* #506 (owner ruling 2026-10-01): a CONDITION is not a disposition. Where the kind says so (moodConditions: the adventure, never
   the Village) a part that names one of these survives beside the doing words — "terrified, captured by the slavers" keeps
   "captured by the slavers" — so the roster tells the GM a sheeted character is unconscious or held, and it cannot play them
   free the next turn. ONE list; each entry is a regex source ("sick of your excuses" is a disposition, so "sick" refuses "of"). */
var MOOD_CONDITION_WORDS=["unconscious","comatose","asleep","captured","captive","hostage","prisoner","imprisoned","bound","restrained","chained","wounded","injured","poisoned","sick(?!\\s+of\\b)","missing","fled","petrified","paralyzed","paralysed"];
var MOOD_CONDITION_RE=new RegExp("\\b(?:"+MOOD_CONDITION_WORDS.join("|")+")\\b","i");
function moodDoingOnly(mood,keepConditions){
  var parts=String(mood||"").split(/[,;]/),out=[],i,p;
  for(i=0;i<parts.length;i++){p=parts[i].replace(/^\s+|\s+$/g,"");if(!p)continue;
    if(/\b[a-z]{2,}ing\b/i.test(p)||MOOD_PLACE_RE.test(p)||(keepConditions&&MOOD_CONDITION_RE.test(p)))out.push(p);}
  return out.join(", ");
}
// #460: only a present non-party character has a sheet trait served on the roster (#434). The
// roster leads with "plays as", and the memory attitude line (the summariser's slower, GM-fed reading) is omitted in the
// NPC detail and the graph node, so one clause from the sheet no longer loses to a hundred remembered lines.
function sheetTraitLeads(name){
  var n=(typeof wsNpcByName==="function")?wsNpcByName(name):null;
  return !!(n&&!n.partyMember&&n.charSheet&&typeof n.charSheet.trait==="string"&&n.charSheet.trait.trim()&&typeof scenePresentNow==="function"&&scenePresentNow(n.name));
}

/* Owner 2026-10-14 — the voice picker reads name · gender · ACCENT. No vendor sends an accent field: the Inworld catalog carries a
   langCode per actor (EN_NG, EN_GB, ES_MX…; census 2026-10-14: 23 codes over 275 voices) and the Inworld site derives its Accent
   filter from that region, so this table derives the same word from the actor's stored language — Inworld's "EN_NG", Speechify's
   "en-NG", either case, either separator. ONE table: adding a region is adding an entry; an unlisted region shows its code
   rather than nothing (loud, never silent); no code shows no accent. */
var VOICE_ACCENTS={US:"American",GB:"British",AU:"Australian",NZ:"New Zealand",IE:"Irish",CA:"Canadian",IN:"Indian",NG:"Nigerian",ZA:"South African",
  PH:"Filipino",SG:"Singaporean",KE:"Kenyan",GH:"Ghanaian",JM:"Jamaican",HK:"Hong Kong",FR:"French",ES:"Spanish",MX:"Mexican",AR:"Argentine",CO:"Colombian",
  CL:"Chilean",RU:"Russian",DE:"German",AT:"Austrian",CH:"Swiss",JP:"Japanese",BR:"Brazilian",PT:"Portuguese",NL:"Dutch",BE:"Belgian",IT:"Italian",
  KR:"Korean",CN:"Chinese",TW:"Taiwanese",SA:"Saudi",AE:"Emirati",EG:"Egyptian",IL:"Israeli",PL:"Polish",SE:"Swedish",NO:"Norwegian",DK:"Danish",
  FI:"Finnish",TR:"Turkish",UA:"Ukrainian",CZ:"Czech",GR:"Greek",HU:"Hungarian",RO:"Romanian",VN:"Vietnamese",TH:"Thai",ID:"Indonesian",MY:"Malaysian"};
function voiceAccentOf(code){
  var s=String(code||"").trim();if(!s)return "";
  var parts=s.split(/[-_]/);if(parts.length<2)return "";/* a bare language ("en") names no region, so no accent */
  var region=parts[parts.length-1].toUpperCase();if(!/^[A-Z]{2}$/.test(region))return "";
  return VOICE_ACCENTS[region]||region;
}
/* Owner 2026-10-14: the actor line reads name · gender · accent · AGE. Inworld sends an age group per voice (ageGroup: young |
   middle_aged | elderly | ""; census 2026-10-14: 70 / 193 / 10 / 2 of 275); the cached row keeps it as `age` and the label reads
   it through this one mapping. An unlisted word shows itself with a capital (loud, never silent); nothing shows nothing. */
var VOICE_AGES={young:"Young",middle_aged:"Middle-aged",elderly:"Elderly"};
function voiceAgeLabel(code){
  var s=String(code||"").trim().toLowerCase();if(!s)return "";
  return (Object.prototype.hasOwnProperty.call(VOICE_AGES,s)?VOICE_AGES[s]:"")||(s.charAt(0).toUpperCase()+s.slice(1).replace(/_/g," "));/* C11: its own rows only */
}
/* Owner 2026-10-14: the actor line drops the vendor's USAGE pitch ("…, ideal for customer service, narration, and support") —
   the voice's use is the player's call, and the list was crowded with it. Census 2026-10-14: 200 of 275 Inworld descriptions
   end in such a clause, 198 introduced by ideal / perfect / great / suited / well-suited / suitable and 2 by a bare "voice for…";
   no description carries a "for" before its usage clause. The cut: the first whole-word "for" (with its marker word and the
   comma before it), then trailing punctuation; "comfortable" has no whole-word "for" and stays. Applied at LABEL time, so a
   catalog cached before this change reads short without a reload. */
function voiceNoteTrim(note){
  var s=String(note||"");
  s=s.replace(/(^|[^A-Za-z]),?[ ]*(?:(?:ideal|perfect|great|well[- ]suited|suited|suitable)[ ]+)?for(?![A-Za-z]).*$/i,"$1");
  return s.replace(/[ ,;:.]+$/,"");
}
/* #779 (owner 2026-11-23, screenshot of the sheet's voice picker reading "Tessa · Female"): THE actor line — name · gender · accent ·
   age (· the trimmed description unless compact). Voice Settings built this in its own closure and the character voice control
   (ui-character-voice.js, split out 37 minutes before the accent landed) built a second label of name and gender alone, so the accent
   never reached the sheet or the wizard. ONE function now, called by both; a new segment is added here once. Pure. */
function voiceActorLabel(v,compact){
  var accent=voiceAccentOf(v.language),age=voiceAgeLabel(v.age),note=(!compact&&v.note)?voiceNoteTrim(v.note):"";
  return v.label+" · "+(v.g==="M"?"Male":v.g==="F"?"Female":v.g==="NB"?"Non-binary":"Unspecified")+(accent?" · "+accent:"")+(age?" · "+age:"")+(note?" · "+note:"");
}


// ── #671 THE STORY SO FAR (owner 2026-10-27) ──────────────────────────────────────────────────
/* Back after a day away, the player cannot recall what the campaign is about, what the current objectives are or how
   they fit the whole: the quest tab is empty between quests and the journal reads as a to-done list with no through
   line. The engine already writes the synopsis the player needs — the turn-stamped chapters and the eras compressed
   from them, spoiler-safe by construction since they compress what was narrated — and shows it only to the GM; the
   premise is GM-eyes (a freeform premise can state the villain's design) and the compass shows titles only for the
   same reason. Rulings (two chips): ① the model writes from PLAYER-KNOWN material only — the stake, the chapters and
   eras, the quests the player has seen, the COMPLETED and CURRENT act and arc titles — never skeleton.premise, the
   CURRENT act's goal or turning point, the CURRENT arc's objective or dnaHint, a pending title; ② it is refreshed after
   an [ARC_COMPLETE:] or [ACT_COMPLETE:] lands (synopsisDue, read after the commit, never awaited by the turn) and by the
   journal's Refresh button, never on a quest completion. Everything here is pure over worldState and memory; the call
   and the record live in game.js (refreshSynopsis, applySynopsisResp), the block's wiring in ui-modals.js. The record
   (worldState.synopsis) is player-facing only — nothing in the prompt reads it, which keeps it off the drift surface.
   THE WHY (owner 2026-10-28, after the first live recap: "a good history … what I STILL don't know is why"): chapters
   are EVENTS — the summarizer writes what happened, never why — so the recap read as a run-down with no purpose. The
   why lives elsewhere in the save, all of it player-known by construction: the lore on file (filed from narration),
   the facts and events on file for the people the chapters name (never an NPC's withheld `secrets`), the key
   decisions, the hero's backstory and record, the opening scene (the GM must state the hero's stake in-fiction, #425),
   and — ruled 2026-10-28, completed only — the goal of a COMPLETED act and the objective of a COMPLETED arc: purpose
   the player has already lived through. The model is asked for the why and the aim as the story has told them, and
   for what it has NOT yet told (so a forgotten answer can be told from an unrevealed one). */
var SYNOPSIS_CAPS={backstory:1200,record:1500,opening:1200,lore:2500,people:2500,person:450,decisions:1500};
/* Keep a line list under a character cap by keeping its head and its tail (the oldest facts shape the why, the newest
   are where things stand) — never the middle alone. Pure. */
function synopsisCapLines(lines,cap){
  var total=0,i;for(i=0;i<lines.length;i++)total+=lines[i].length+1;
  if(total<=cap)return lines.slice();
  var head=[],tail=[],used=0,h=0,t=lines.length-1;
  while(h<=t){if(used+lines[h].length+1>cap/2)break;head.push(lines[h]);used+=lines[h].length+1;h++;}
  while(t>=h){if(used+lines[t].length+1>cap)break;tail.unshift(lines[t]);used+=lines[t].length+1;t--;}
  return head.concat(tail);
}
/* The opening scene — the first GM entry of the transcript (never a bookkeeping or refusal entry), cut at a sentence
   near the cap. The player read it; the hero's stake is stated there in-fiction (#425). Pure. */
function synopsisOpening(ws){
  var tr=(ws&&ws.transcript)||[],i;
  for(i=0;i<tr.length;i++){var e=tr[i];if(!e||e.r!=="gm"||e.bk||e.rf)continue;
    var x=String(e.x||"");if(typeof cleanTxt==="function")x=cleanTxt(x);x=x.replace(/\s+/g," ").trim();if(!x)continue;
    if(x.length>SYNOPSIS_CAPS.opening){var cut=x.lastIndexOf(". ",SYNOPSIS_CAPS.opening);x=x.slice(0,cut>SYNOPSIS_CAPS.opening/2?cut+1:SYNOPSIS_CAPS.opening);}
    return x;}
  return "";
}
function synopsisBasis(){
  var ws=(typeof worldState!=="undefined"&&worldState)||null,mem=(typeof memory!=="undefined"&&memory)||null;
  var out={stake:"",hero:"",backstory:"",record:"",opening:"",where:"",eras:[],chapters:[],lore:[],people:[],decisions:[],quests:[],active:[],spine:[],bearing:null},i,j;
  if(!ws)return out;
  out.stake=String(ws.stake||"").trim();
  out.hero=(ws.character&&ws.character.name)?String(ws.character.name):"";
  out.backstory=ws.character?String(ws.character.backstory||"").replace(/\s+/g," ").trim().slice(0,SYNOPSIS_CAPS.backstory):"";
  out.record=(ws.character&&typeof charRecordDigest==="function")?String(charRecordDigest(ws.character)||"").slice(0,SYNOPSIS_CAPS.record):"";
  out.opening=synopsisOpening(ws);
  out.where=ws.world?String(ws.world.sublocation||ws.world.location||""):"";
  if(mem){
    var eras=mem.eras||[];
    for(i=0;i<eras.length;i++){if(!eras[i])continue;var tr=eras[i].turnRange||[0,0];out.eras.push({from:tr[0]||0,to:tr[1]||0,text:String(eras[i].summary||"").trim()});}
    var covered=out.eras.length?out.eras[out.eras.length-1].to:0;
    var all=((mem.archive&&mem.archive.chapters)||[]).concat(mem.chapters||[]);
    for(i=0;i<all.length;i++){if(!all[i])continue;if(out.eras.length&&(all[i].turn||0)<=covered)continue;/* an era replaced the chapters it covers */out.chapters.push({turn:all[i].turn||0,text:String(all[i].summary||"").trim()});}
    var qk=mem.quests?Object.keys(mem.quests):[];
    for(i=0;i<qk.length;i++){var aq=mem.quests[qk[i]];if(!aq)continue;out.quests.push({title:String(aq.title||qk[i]),status:String(aq.status||""),desc:String(aq.desc||""),turn:aq.turn||0});}
    out.quests.sort(function(a,b){return a.turn-b.turn;});
    /* the why: lore on file (oldest first, head and tail under the cap), the key decisions, and the facts and events on
       file for the people the chapters, eras and quests NAME — an NPC's withheld secrets never */
    var loreAll=((mem.archive&&mem.archive.lore)||[]).concat(mem.lore||[]).map(function(l){return String(l==null?"":(l.text||l)).replace(/\s+/g," ").trim();}).filter(function(l){return !!l;});
    out.lore=synopsisCapLines(loreAll,SYNOPSIS_CAPS.lore);
    var decAll=((mem.archive&&mem.archive.decisions)||[]).concat(mem.keyDecisions||[]).map(function(d){return d&&d.desc?"[turn "+(d.turn||0)+"] "+String(d.desc).replace(/\s+/g," ").trim():"";}).filter(function(l){return !!l;});
    out.decisions=synopsisCapLines(decAll,SYNOPSIS_CAPS.decisions);
    var told=out.eras.map(function(e){return e.text;}).concat(out.chapters.map(function(c){return c.text;}),out.quests.map(function(q){return q.title+" "+q.desc;})).join("\n");
    var names=mem.npcs?Object.keys(mem.npcs):[],used=0;
    for(i=0;i<names.length&&used<SYNOPSIS_CAPS.people;i++){var n=mem.npcs[names[i]];if(!n)continue;
      var first=String(names[i]).split(/\s+/)[0];if(first.length<3)first=String(names[i]);
      var re=new RegExp("(^|[^A-Za-z])"+first.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"($|[^A-Za-z])","i");
      if(!re.test(told))continue;
      var kn=(n.knowledge||[]).concat((n.events||[]).map(function(e){return e&&e.note?String(e.note):"";})).map(function(s){return String(s||"").replace(/\s+/g," ").trim();}).filter(function(s){return !!s;});
      if(!kn.length)continue;
      var lines=synopsisCapLines(kn,SYNOPSIS_CAPS.person),text=lines.join(" ");
      if(used+text.length>SYNOPSIS_CAPS.people)break;
      out.people.push({name:String(names[i]),facts:lines});used+=text.length;}
  }
  var ql=ws.questLog||[];
  for(i=0;i<ql.length;i++){if(!ql[i]||ql[i].status!=="active")continue;var obs=[],os=ql[i].objectives||[];for(j=0;j<os.length;j++)obs.push({text:String(os[j].text||""),done:!!os[j].done});out.active.push({title:String(ql[i].title||""),desc:String(ql[i].desc||""),objectives:obs});}
  var sk=ws.skeleton;
  if(sk&&sk.acts){for(i=0;i<sk.acts.length;i++){var a=sk.acts[i];if(!a||(a.status!=="completed"&&a.status!=="active"))continue;/* a pending act is the author's, not the player's */
    var arcs=[],aa=a.arcs||[];for(j=0;j<aa.length;j++){if(!aa[j]||(aa[j].status!=="completed"&&aa[j].status!=="active"))continue;arcs.push({title:String(aa[j].title||""),status:String(aa[j].status),startTurn:aa[j].startTurn,completedTurn:aa[j].completedTurn,objective:aa[j].status==="completed"?String(aa[j].objective||""):""/* ruled 2026-10-28: a COMPLETED arc's purpose was lived; the current one stays the author's */});}
    out.spine.push({label:actLabel(i+1,a.title),status:String(a.status),completedTurn:a.completedTurn,parallel:!!a.parallel,goal:a.status==="completed"?String(a.goal||""):""/* a COMPLETED act's goal, never the current one's */,arcs:arcs});}}
  out.bearing=(typeof questBearing==="function")?questBearing():null;
  return out;
}
/* The spine's count of completions (acts and arcs) — the trigger's odometer. Pure. */
function synopsisSpineCount(ws){
  ws=ws||((typeof worldState!=="undefined")?worldState:null);
  var sk=ws&&ws.skeleton,n=0,i,j;if(!sk||!sk.acts)return 0;
  for(i=0;i<sk.acts.length;i++){var a=sk.acts[i];if(!a)continue;if(a.status==="completed")n++;var arcs=a.arcs||[];for(j=0;j<arcs.length;j++)if(arcs[j]&&arcs[j].status==="completed")n++;}
  return n;
}
/* Due when the spine has moved past the count the record was written at; never before the first completion (there is
   nothing to recap), never for a save with no skeleton (the button still works there). Pure. */
function synopsisDue(ws){
  ws=ws||((typeof worldState!=="undefined")?worldState:null);if(!ws)return false;
  var n=synopsisSpineCount(ws);if(!n)return false;
  var s=ws.synopsis;if(!s||!s.basis)return true;
  return (s.basis.spine||0)<n;
}
/* "What has happened" — the receipt under the paragraph, derived with no call: each completed or current act, then
   the eras and chapters whose turns fell inside it (an act's range ends at its completedTurn, #148's stamp; an act
   completed before the stamp existed borrows the next act's first arc start; the arcs inside an act open at their
   startTurn — in a PARALLEL act the arcs open together, so its items stay at the act level), oldest first. An era sits at the END of its range. A chapter filed at turn T summarizes the turns before
   it, so a boundary chapter may straddle — the receipt is a reading aid, not a ledger. Nothing is dropped: an item past
   the last boundary stays with the last group; with no spine the items list flat under one unlabelled group. */
function synopsisGroups(basis){
  var b=basis||synopsisBasis(),items=[],i,j;
  for(i=0;i<b.eras.length;i++)items.push({turn:b.eras[i].to,from:b.eras[i].from,text:b.eras[i].text,era:true});
  for(i=0;i<b.chapters.length;i++)items.push({turn:b.chapters[i].turn,text:b.chapters[i].text,era:false});
  items.sort(function(x,y){return x.turn-y.turn;});
  var groups=[],spine=b.spine||[];
  if(!spine.length){if(items.length)groups.push({label:"",status:"",items:items,arcs:[]});return groups;}
  var k=0;
  for(i=0;i<spine.length;i++){
    var a=spine[i],last=(i===spine.length-1),end=null,owns=true;
    if(a.status==="completed"){if(a.completedTurn!=null)end=a.completedTurn;else if(!last&&spine[i+1].arcs.length&&spine[i+1].arcs[0].startTurn!=null)end=spine[i+1].arcs[0].startTurn-1;else if(!last)owns=false;/* no boundary at all: its chapters fall to the next act, listed there, never lost */}
    var g={label:a.label,status:a.status,items:[],arcs:[]};
    for(j=0;j<a.arcs.length;j++)g.arcs.push({title:a.arcs[j].title,status:a.arcs[j].status,startTurn:a.arcs[j].startTurn,items:[]});
    while(owns&&k<items.length&&(end==null||last||items[k].turn<=end)){
      var it=items[k++],home=null;
      if(!a.parallel)for(j=g.arcs.length-1;j>=0;j--){if(g.arcs[j].startTurn!=null&&it.turn>=g.arcs[j].startTurn){home=g.arcs[j];break;}}/* a PARALLEL act's arcs open together (the Frizwick t95 save filed all sixteen chapters under the arc that sorted last): its chapters stay at the act level */
      (home?home.items:g.items).push(it);
    }
    groups.push(g);
  }
  return groups;
}
/* "Where you stand" — the compass, each open quest with its next undone objective, the place. Pure. */
function synopsisNowLines(basis){
  var b=basis||synopsisBasis(),out=[],i,j;
  if(b.bearing){var s=actLabel(b.bearing.actN,b.bearing.actTitle);if(b.bearing.arcN)s+=" — arc "+b.bearing.arcN+" of "+b.bearing.arcOf+", “"+b.bearing.arcTitle+"”";out.push(s);}
  for(i=0;i<b.active.length;i++){var q=b.active[i],next="";for(j=0;j<q.objectives.length;j++){if(!q.objectives[j].done){next=q.objectives[j].text;break;}}out.push(q.title+(next?": "+next:(q.desc?": "+q.desc:"")));}
  if(b.where)out.push("You are at "+b.where+".");
  return out;
}
var SYNOPSIS_SYS="You write a short, spoiler-free recap for a player returning to their own role-playing campaign. Output ONLY valid JSON. No prose outside it, no markdown, no backticks.";
/* The side call's prompt — the basis and nothing else; the author's live spine never enters. Pure. */
function synopsisPrompt(basis){
  var b=basis||synopsisBasis(),L=[],i,j;
  L.push("THE PLAYER IS COMING BACK after days away and cannot remember what this campaign is about, WHY their hero is in this fight, what has happened, or why the current objective matters. Write them a recap from the material below and NOTHING else: it is everything the player has seen. Never invent a fact, a name or a motive the material does not contain; never guess at what is coming. Where the material does not say why, say that the story has not told it yet.");
  if(b.hero)L.push("THE HERO: "+b.hero+".");
  if(b.backstory)L.push("THE HERO'S OWN BACKSTORY (the player wrote this): "+b.backstory);
  if(b.record)L.push("THE HERO'S RECORD (their lived history, earlier adventures included):\n"+b.record);
  if(b.stake)L.push("THE PLAYER'S OWN STAKE (their words at the start): "+b.stake);
  if(b.opening)L.push("HOW THE TALE OPENED (the first scene, as told to the player): "+b.opening);
  if(b.spine.length){var sp=[];for(i=0;i<b.spine.length;i++){var a=b.spine[i],arcs=[];for(j=0;j<a.arcs.length;j++)arcs.push(a.arcs[j].title+(a.arcs[j].status==="completed"?" (done"+(a.arcs[j].objective?" — its purpose: "+a.arcs[j].objective:"")+")":" (current)"));sp.push(a.label+(a.status==="completed"?" (complete"+(a.goal?" — its goal: "+a.goal:"")+")":" (current)")+(arcs.length?"\n  arcs: "+arcs.join("; "):""));}L.push("THE STORY'S SHAPE (titles only, as far as it has gone; a completed act's goal and a completed arc's purpose are what the hero has already lived through):\n"+sp.join("\n"));}
  if(b.eras.length){var er=[];for(i=0;i<b.eras.length;i++)er.push("[turns "+b.eras[i].from+"-"+b.eras[i].to+"] "+b.eras[i].text);L.push("THE EARLIER CHAPTERS, compressed (oldest first):\n"+er.join("\n"));}
  if(b.chapters.length){var ch=[];for(i=0;i<b.chapters.length;i++)ch.push("[turn "+b.chapters[i].turn+"] "+b.chapters[i].text);L.push("THE CHAPTERS (oldest first):\n"+ch.join("\n"));}
  if(b.lore.length)L.push("WHAT THE WORLD HAS TOLD YOU (lore on file, oldest first):\n- "+b.lore.join("\n- "));
  if(b.people.length){var pp=[];for(i=0;i<b.people.length;i++)pp.push(b.people[i].name+": "+b.people[i].facts.join(" "));L.push("WHAT YOU KNOW OF THE PEOPLE the chapters name (facts and events on file):\n- "+pp.join("\n- "));}
  if(b.decisions.length)L.push("WHAT YOU DECIDED (key decisions on file):\n- "+b.decisions.join("\n- "));
  if(b.quests.length){var qs=[];for(i=0;i<b.quests.length;i++)qs.push(b.quests[i].title+" ("+b.quests[i].status+")"+(b.quests[i].desc?": "+b.quests[i].desc:""));L.push("QUESTS SEEN THROUGH (oldest first):\n"+qs.join("\n"));}
  if(b.active.length){var ac=[];for(i=0;i<b.active.length;i++){var q=b.active[i],os=[];for(j=0;j<q.objectives.length;j++)os.push((q.objectives[j].done?"[done] ":"[ ] ")+q.objectives[j].text);ac.push(q.title+(q.desc?": "+q.desc:"")+(os.length?"\n  "+os.join("\n  "):""));}L.push("THE OPEN QUESTS NOW:\n"+ac.join("\n"));}
  if(b.where)L.push("WHERE THE PARTY IS: "+b.where+".");
  L.push("Write in the second person, to the player, in plain present-tense prose a friend would use to catch them up. No clerical images — this world keeps no books.\nOutput ONLY this JSON:\n{\"about\":\"ONE paragraph of four to seven sentences: what this campaign is about as far as the hero knows it, then the through line — what the hero set out to do, the people who mattered and what became of them, the arcs in the order they happened and how each changed the situation. Name the names.\",\"why\":\"Two to four sentences: WHY the hero is in this fight, who the enemy is and what they want, and the ultimate aim as the hero understands it today — only as far as the material states it.\",\"open\":\"One or two sentences naming what the story has NOT yet told the player that they might expect to know by now (a motive, a name, an aim); the single word nothing if the material answers it all.\",\"now\":\"One or two sentences: where things stand this moment and why the current objective matters to the whole.\"}");
  return L.join("\n\n");
}
/* The journal's block — a string, so the engine suite can read it. A save without a recap says so and offers the
   button, never a blank; the receipt is collapsed with its count; every text is escaped. */
function synopsisBlockHtml(syn,groups,nowLines,turn){
  function recapHtml(s){return escHtml(publicRecapText(s));}
  if(syn)syn={turn:syn.turn,about:publicRecapText(syn.about),why:publicRecapText(syn.why),open:publicRecapText(syn.open),now:publicRecapText(syn.now)};
  var h="<div id='qm-syn' style='margin:2px 0 12px;'>",i,j,k;
  var ago=(syn&&turn!=null&&turn>syn.turn)?turn-syn.turn:0;
  var stamp=syn?("as of t"+syn.turn+(ago?" · "+ago+" turn"+(ago===1?"":"s")+" ago":"")):"not written yet";
  var lbl="<div style='font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--t2);margin:6px 0 4px;'>";
  h+="<div style='display:flex;justify-content:space-between;align-items:baseline;gap:8px;'><span style='font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--acc);'>Story so far</span><span style='font-size:10px;color:var(--t2);'>"+escHtml(stamp)+"</span></div>";
  h+=syn?"<div style='font-size:13px;color:var(--t1);line-height:1.55;margin:6px 0 8px;'>"+escHtml(syn.about)+"</div>"
       :"<div style='font-size:12px;color:var(--t2);font-style:italic;margin:6px 0 8px;'>No recap yet — one is written when an arc or act completes, or now with Refresh.</div>";
  if(syn&&syn.why)h+=lbl+"Why you fight</div><div style='font-size:13px;color:var(--t1);line-height:1.55;margin:0 0 8px;'>"+escHtml(syn.why)+"</div>";
  var n=0;for(i=0;i<groups.length;i++){n+=groups[i].items.length;for(j=0;j<groups[i].arcs.length;j++)n+=groups[i].arcs[j].items.length;}
  function items(list,indent){var s="";for(k=0;k<list.length;k++){var it=list[k];s+="<div style='font-size:12px;color:var(--t2);margin:3px 0 3px "+indent+"px;line-height:1.45;'><span style='font-size:10px;opacity:.7;'>"+escHtml(it.era?"t"+it.from+"–"+it.turn:"t"+it.turn)+"</span> "/* H13 */+recapHtml(it.text)+"</div>";}return s;}
  if(n){h+="<details style='margin:4px 0 8px;'><summary style='cursor:pointer;font-size:12px;color:var(--t2);'>What has happened · "+n+" chapter"+(n===1?"":"s")+"</summary>";
    for(i=0;i<groups.length;i++){var g=groups[i];
      if(g.label)h+="<div style='font-size:12px;color:var(--t1);margin:8px 0 2px;'>"+recapHtml(g.label)+(g.status==="completed"?" <span style='color:var(--grn);'>✓</span>":"")+"</div>";
      h+=items(g.items,16);
      for(j=0;j<g.arcs.length;j++){var a=g.arcs[j];h+="<div style='font-size:12px;color:var(--t2);margin:5px 0 2px 16px;'>“"+recapHtml(a.title)+"”"+(a.status==="completed"?" <span style='color:var(--grn);'>✓</span>":a.status==="active"?" (current)":"")+"</div>"+items(a.items,28);}
    }
    h+="</details>";}
  if(nowLines.length||(syn&&syn.now)){h+=lbl+"Where you stand</div>";
    for(i=0;i<nowLines.length;i++)h+="<div style='font-size:12px;color:var(--t1);margin:2px 0;'>"+recapHtml(nowLines[i])+"</div>";
    if(syn&&syn.now)h+="<div style='font-size:12px;color:var(--t1);line-height:1.5;margin:4px 0 0;font-style:italic;'>"+escHtml(syn.now)+"</div>";}
  var open=syn?String(syn.open||"").trim():"";
  if(open&&!/^nothing\.?$/i.test(open))h+=lbl+"Still unknown</div><div style='font-size:12px;color:var(--t1);line-height:1.5;margin:0 0 4px;'>"+escHtml(open)+"</div>";
  h+="<div style='display:flex;gap:8px;align-items:center;margin-top:8px;'><button class='qa' id='qm-syn-refresh' title='Ask the GM to write the story so far again from what you have seen: the chapters, the lore, the people, the quests, the shape of the story. Never from the author’s notes.'>Refresh</button><span id='qm-syn-status' style='font-size:11px;color:var(--t2);'></span></div>";
  return h+"</div><div style='border-top:1px solid var(--brd);margin-bottom:12px;'></div>";
}
/* ═══ #772 THE CONSOLE (owner 2026-11-16 "We need a console modal to send all these popups to"; rulings 2026-11-18: a
   Console button right of Table Talk, ONLY inventory changes still pop up, a dot that is grey, green when something was
   written and grey again once the console is opened). Every popup already goes through showToast (ui-shell.js), so the
   console is a bounded ring fed there. A toast's KIND decides the route, never its words: TOAST_KINDS is the one table
   (a kind that still pops is an entry); a call names its kind in showToast's third argument, and a call that names none
   is a "notice". A toast also pops when the console's door cannot be reached (no game on screen, Car Mode): a line
   nobody can open is a silent failure. The log is the SESSION's (never saved), capped at CONSOLE_CAP (oldest dropped,
   counted). Pure; the DOM shell is showToast / showConsoleModal. ═══ */
var TOAST_KINDS={inventory:{pops:true}};
var TOAST_KIND_DEFAULT="notice";
function toastKind(opts){var k=opts&&typeof opts==="object"?opts.kind:null;return typeof k==="string"&&k?k:TOAST_KIND_DEFAULT;}
function toastPops(kind,doorOpen){var row=ownValue(TOAST_KINDS,kind);return !!(row&&row.pops)||!doorOpen;}
var CONSOLE_CAP=300,_consoleLog=[],_consoleNew=0,_consoleDropped=0;
/* Files one line. `popped` lines are on record too, but only a line that did NOT pop counts as new (the dot). */
function consolePush(msg,kind,popped,unread){/* unread (#777 U11 review): it popped where nobody may have read it — still new */
  var e={at:Date.now(),turn:(typeof worldState!=="undefined"&&worldState&&typeof worldState.turn==="number")?worldState.turn:null,msg:String(msg==null?"":msg),kind:String(kind||TOAST_KIND_DEFAULT),popped:!!popped};
  _consoleLog.push(e);
  if(_consoleLog.length>CONSOLE_CAP){_consoleDropped+=_consoleLog.length-CONSOLE_CAP;_consoleLog.splice(0,_consoleLog.length-CONSOLE_CAP);}
  if(!e.popped||unread)_consoleNew++;
  return e;
}
function consoleEntries(){return _consoleLog.slice();}
function consoleNewCount(){return _consoleNew;}
function consoleDroppedCount(){return _consoleDropped;}
function consoleRead(){_consoleNew=0;}
function consoleClear(){_consoleLog=[];_consoleNew=0;_consoleDropped=0;}
function consoleClock(at){var d=new Date(at),h=d.getHours(),m=d.getMinutes();return (h<10?"0":"")+h+":"+(m<10?"0":"")+m;}
/* The console's body, one renderer: oldest first, each line its time, its turn and its words; plain rows, no pills. */
function consoleRowsHtml(entries,dropped){
  var h="",i,e;
  if(dropped>0)h+="<div class='console-row console-note'>"+dropped+" older line"+(dropped===1?" was":"s were")+" dropped (the console keeps the last "+CONSOLE_CAP+").</div>";
  if(!entries||!entries.length)return h+"<div class='console-row console-note'>Nothing yet. Notices from the game are collected here instead of popping up.</div>";
  for(i=0;i<entries.length;i++){e=entries[i];
    h+="<div class='console-row'><span class='console-when'>"+escHtml(consoleClock(e.at))+(e.turn===null?"":" · turn "+e.turn)+"</span> "+escHtml(e.msg)+"</div>";}
  return h;
}
/* Audit 2026-11-19, S3: the screen shown in place of the character wizard when the campaign saved on this device could not be
   read or prepared (state.js refuseUnreadableSave). Pure; every value is escaped. info = {reason, stage, campId, rescueKey}. */
function unreadableSaveHtml(info){
  info=info||{};
  var kept=!!info.rescueKey,btn="font-family:var(--font);padding:8px 14px;background:var(--bg2);color:var(--t1);border:1px solid var(--brd2);border-radius:var(--r);cursor:pointer;";
  return "<h3 style='margin:0 0 10px;color:var(--acc);'>The campaign saved on this device could not be read</h3>"
    +"<p style='color:var(--t1);margin:0 0 8px;'>It could not be "+(info.stage==="prepared"?"prepared for play":"read")+": "+escHtml(String(info.reason||"unknown error"))+".</p>"
    +"<p style='color:var(--t1);margin:0 0 14px;'>Nothing was changed. "+(kept?"A backup of the unreadable save was kept on this device.":"A backup could NOT be kept (storage is full) &mdash; download the save before doing anything else.")
    +" You can download it, load another campaign or this one's cloud copy from the campaign list, or start a new game.</p>"
    +"<div style='display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;'><button id='us-download' style='"+btn+"'>Download the unreadable save</button>"
    +"<button id='us-campaigns' style='"+btn+"'>Campaign list</button>"
    +"<button id='us-new' style='font-family:var(--font);padding:8px 16px;background:var(--acc);color:var(--on-acc);border:none;border-radius:var(--r);cursor:pointer;font-weight:bold;'>Start a new game</button></div>";
}
