// ui-sheets.js — character/NPC sheet rendering (csSheetSections: one renderer, three hosts),
// sheet actions (drop item, reject epithet, part ways, play-as swap), capability card,
// NPC sheet generation, read-only library sheet viewer.
// Split from ui.js at v1.324 per UI_SEAM_MAP.md (TODO #54 / UA17).

// E60/UA22 (v1.326): ONE offset-resolution rule for both sheet avatars. The copy-pasta pair
// meant the E60 fallback (sheet-carried framing survives a PC↔companion swap) existed only on
// the NPC side — fixes kept landing on one side. char is the sheet object (worldState.character
// for the PC, wsNpc.charSheet for a companion); ownerNpc is the worldState.npcs entry when one
// exists (companions), null for the PC. No behavior delta for today's PC saves
// (character.portraitOffset is the PC's only home) — the divergence CLASS is what dies here.
function sheetOffsetGet(ownerNpc,char){
  return (ownerNpc&&ownerNpc.portraitOffset)||(char&&char.portraitOffset)||{x:0.5,y:0.5,zoom:1};
}
// ── Shared character-sheet helpers ────────────────────────────────────────────
function csSec(title,body){return'<div class="cs-sec"><div class="cs-sec-hd cs-sec-tog" style="cursor:pointer;display:flex;justify-content:space-between;align-items:center;">'+title+'<span class="cs-tog-arr" style="font-size:10px;color:var(--t2);flex-shrink:0;margin-left:8px;">&#9654;</span></div><div class="cs-sec-body" style="display:none;">'+body+'</div></div>';}
function csKv(k,v){return'<div class="cs-kv"><span class="cs-k">'+k+'</span><span class="cs-v">'+v+'</span></div>';}
// csInitials moved to helpers.js (#15③) — canonical home, loads before every consumer.
// csXpMeter lives in helpers.js since #349 (pure; the engine tests read it; the HUD and every sheet host still call it here).
function csHeroHeader(c){
  var genderLbl=genderLabel(c.gender);/* #11③: shared mapping */
  var clsLine=escHtml((ancestryLabel(c)+" "+(c.cls||"")+(c.archetypeNm?" ["+c.archetypeNm+"]":"")).trim());/* companion sheets are model-generated (#22/UA18) */
  var lvl=c.level||1,xpm=csXpMeter(c.xp||0,lvl,typeof codaState==="function"&&codaState());/* #366 */
  return {genderLbl:genderLbl,clsLine:clsLine,lvl:lvl,xpm:xpm};
}
// #429 BATCH DROP (owner 2026-09-21; supersedes the #50 per-item drop and its native confirm): the × on a
// live sheet MARKS a row for deletion — the name goes red, the × becomes the un-mark — and ONE "Delete N items"
// button at the foot of the list commits every mark at once: one splice pass, one worn-prune, one save, one
// toast, in-place re-render. The copy says DELETE, never "drop" (owner 2026-09-21): nothing is placed in the
// world — no LOCATION_ITEM, no chest — the item simply ceases to exist. (The identifiers keep the #50 "drop" verb.) No per-item confirm and no batch confirm (owner ruling: the red rows are the
// review, and the commit lives away from the ×, which guards a misclick better than a reflex OK). Marks are
// SESSION state, per owner ("" = hero, else the companion's name), stamped with the campaign so a switch never
// carries them over, and resolved against the LIVE inventory (invDropPlan, helpers.js) at render AND at
// commit. Closing the sheet discards pending marks and says so — a toast, never silence.
var _invDropMarks={camp:null,by:{}};
function _invDropMarksFor(owner){
  var camp=(typeof worldState!=="undefined"&&worldState)?(worldState.campId||null):null;
  if(_invDropMarks.camp!==camp){_invDropMarks.camp=camp;_invDropMarks.by={};}
  return _invDropMarks.by[owner]||{};
}
/* #481 D10: a replaced sheet's marks index a pack that no longer exists — the adopter forgets them (owner "" = the hero). */
function invDropMarksForget(owner){if(_invDropMarks&&_invDropMarks.by)delete _invDropMarks.by[owner];}
/* The sheet the × and the button act on: owner "" = the hero, else the companion by name. */
function _invOwnerSheet(owner){
  if(typeof worldState==="undefined"||!worldState)return null;
  var cs=null,i;
  if(owner==="")cs=worldState.character;
  else{for(i=0;i<(worldState.npcs||[]).length;i++){var n=worldState.npcs[i];if(n&&n.name===owner&&n.charSheet){cs=n.charSheet;break;}}}
  if(!cs)return null;if(!cs.inventory)cs.inventory=[];
  return cs;
}
function _invSheetRepaint(owner){
  if(owner===""){_csReRender();if(typeof updateInvPanel==="function")updateInvPanel();}
  else{var ex2=document.getElementById("npc-modal");if(ex2){ex2.remove();showNpcSheet(owner);}}
}
function markInvItem(owner,idx,ev,name){
  if(ev&&ev.stopPropagation)ev.stopPropagation();
  idx=parseInt(idx,10);var cs=_invOwnerSheet(owner);if(!cs||isNaN(idx))return;
  var at=invMarkResolve(cs.inventory,idx,name);/* #481 F8: the × means ITS row — by name when a turn moved the pack under it */
  if(at<0){if(name&&typeof showToast==="function")showToast(name+" is no longer carried — nothing marked",4000);_invSheetRepaint(owner);return;}
  _invDropMarks.by[owner]=invDropToggle(_invDropMarksFor(owner),at,invEntryName(cs.inventory,at),cs.inventory);
  _invSheetRepaint(owner);
}
function dropMarkedItems(owner,ev){
  if(ev&&ev.stopPropagation)ev.stopPropagation();
  var cs=_invOwnerSheet(owner);if(!cs)return;
  invHealSheet(cs);/* cleanup 1: heal BEFORE the plan — a legacy worn name folds onto its row, so the dropped row takes its flag with it (audit E4) and no junk is filed; the marks re-resolve by name if a fold moved an index */
  var plan=invDropPlan(cs.inventory,_invDropMarksFor(owner)),stale=plan.stale.length?" — no longer carried: "+plan.stale.join(", "):"";
  delete _invDropMarks.by[owner];
  if(!plan.ok){if(typeof showToast==="function")showToast("Nothing to delete"+stale,5000);_invSheetRepaint(owner);return;}
  var names;
  try{names=invDropApply(cs.inventory,plan,worldState,owner);}
  catch(err){if(!err.custody)throw err;console.warn("[sheet] "+err.message);showToast(err.message,5000);_invSheetRepaint(owner);return;}
  saveAll();
  if(typeof showToast==="function")showToast("Deleted "+names.length+" item"+(names.length===1?"":"s")+": "+invDropNamesText(names)+stale,6000,{kind:"inventory"});/* #772 */
  _invSheetRepaint(owner);
}
/* Closing a sheet with marks pending: cleared, and said (the modalShell onClose on both hosts). */
function _invDropDiscard(owner){
  var n=invDropCount(_invDropMarksFor(owner));if(!n)return 0;
  delete _invDropMarks.by[owner];
  if(typeof showToast==="function")showToast(n+" mark"+(n===1?"":"s")+" cleared — nothing deleted",4000);
  return n;
}
// #47 policy (user ruling 2026-07-12): epithets are GM-granted only, but the PLAYER may reject
// one — the × beside each "Also known as" entry on live sheets. Same owner-routing as markInvItem.
function rejectEpithet(owner,idx,ev){
  if(ev&&ev.stopPropagation)ev.stopPropagation();
  idx=parseInt(idx,10);if(isNaN(idx)||!worldState)return;
  var al=null,i;
  if(owner===""){al=worldState.character&&worldState.character.aliases;}
  else{for(i=0;i<(worldState.npcs||[]).length;i++){var n=worldState.npcs[i];if(n&&n.name===owner&&n.charSheet){al=n.charSheet.aliases;break;}}}
  if(!al||idx<0||idx>=al.length)return;
  var nm=al[idx];
  if(!window.confirm('Reject the epithet "'+nm+'"? The GM will stop using it.'))return;
  al.splice(idx,1);saveAll();
  if(typeof showToast==="function")showToast("Epithet rejected: "+nm);
  if(owner===""){refreshCharSheetInPlace();}/* #382b / audit E7: keep the reader's scroll and open sections */
  else{var ex2=document.getElementById("npc-modal");if(ex2){ex2.remove();showNpcSheet(owner);}}
}
// invOwner (#50 QOL): ""=live player sheet, "<npc name>"=live companion sheet — inventory rows
// get a drop ×. undefined = read-only viewer (library/import preview): no drop buttons.
// Character voice pins travel with the sheet. Roster NPCs carry them until a sheet inherits them.
/* #629 (owner 2026-10-13): the voice control is ONE module — ui-character-voice.js (CharacterVoice.html / .wire), shared with
   the wizard's Finishing Touches page. The sheet keeps its historical ids (prefix "cs-") and saves every write at once. */
function csVoiceControlHtml(char){return CharacterVoice.html(char,{prefix:"cs-"});}
/* The text fields a live sheet edits in place (owner 2026-12-14: the Appearance; #878: the Distinguishing Mark, which a
   generated sheet could get wrong with no way to correct it). ONE table, a row per field (the sheet's key, its label, the
   class its markup hangs on); two small pieces of markup and one wiring function the hero's sheet and a companion's sheet
   both call. The text kept is appearanceEditText's (helpers.js): one trimmed paragraph under the field cap. */
var CS_TEXT_EDITS={
  appear:{label:"Appearance",cls:"cs-appear",noun:"appearance",rows:4},
  mark:{label:"Distinguishing Mark",cls:"cs-mark",noun:"distinguishing mark",rows:2}
};
function csTextViewHtml(c,field){var e=CS_TEXT_EDITS[field];return (c&&c[field]?escHtml(c[field]):"<span style='color:var(--t2);'>Nothing written yet.</span>")+" <button type='button' class='"+e.cls+"-edit' title='Edit the "+e.noun+"' style='background:none;border:none;color:var(--acc);cursor:pointer;font-size:12px;padding:0 4px;font-family:inherit;'>Edit</button>";}
function csTextEditHtml(c,field){var e=CS_TEXT_EDITS[field],cap=(typeof IMPORT_CAPS!=="undefined"&&IMPORT_CAPS.field)||800;return "<textarea class='"+e.cls+"-box' rows='"+e.rows+"' maxlength='"+cap+"' aria-label='"+e.label+"' style='display:block;width:100%;box-sizing:border-box;font:inherit;color:var(--t0);background:var(--bg2);border:1px solid var(--brd);border-radius:var(--r);padding:6px 8px;resize:vertical;'>"+escHtml((c&&c[field])||"")+"</textarea><span style='display:flex;gap:8px;margin-top:6px;'><button type='button' class='qa "+e.cls+"-save'>Save</button><button type='button' class='qa "+e.cls+"-cancel'>Cancel</button></span>";}
function csWireTextEdits(root,c){Object.keys(CS_TEXT_EDITS).forEach(function(field){csWireTextEdit(root,c,field);});}
function csWireTextEdit(root,c,field){
  var e=CS_TEXT_EDITS[field],box=(root&&root.querySelector)?root.querySelector("."+e.cls):null;if(!box||!c)return;
  function view(){box.innerHTML=csTextViewHtml(c,field);var b=box.querySelector("."+e.cls+"-edit");if(b)b.addEventListener("click",edit);return b;}
  function edit(){
    box.innerHTML=csTextEditHtml(c,field);var ta=box.querySelector("."+e.cls+"-box");
    box.querySelector("."+e.cls+"-cancel").addEventListener("click",function(){var b=view();if(b)b.focus();});
    box.querySelector("."+e.cls+"-save").addEventListener("click",function(){
      var next=appearanceEditText(ta.value);
      if(next!==(c[field]||"")){c[field]=next;if(typeof saveAll==="function")saveAll();showToast(e.label+" saved.");}
      var b=view();if(b)b.focus();
    });
    ta.focus();try{ta.setSelectionRange(ta.value.length,ta.value.length);}catch(e2){}
  }
  view();
}
function csWireVoice(char){CharacterVoice.wire(char,{prefix:"cs-",onChange:function(){if(typeof saveAll==="function")saveAll();}});}
function csSheetSections(c,invOwner,portable){
  var i;
  var statHtml="<div class='cs-stat-grid'>";
  for(i=0;i<STATS.length;i++){var s=STATS[i],v=(c.stats&&c.stats[s])||"—";statHtml+="<div class='cs-stat'><div class='cs-sn'>"+s+"</div><div class='cs-sv'>"+escHtml(String(v))+"</div><div class='cs-sm'>"+(c.stats&&c.stats[s]?smod(c.stats[s]):"")+"</div></div>";}
  statHtml+="</div>";
  var earnedSkills=[],si2;
  if(c.skills){for(si2=0;si2<SKILLS.length;si2++){var skl=SKILLS[si2],succ=(typeof c.skills[skl.id]==="number")?c.skills[skl.id]:0;if(succ>0){var sklv=skillLevel(succ);earnedSkills.push('<div class="cs-skill-row" style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:6px 0;border-bottom:1px solid var(--brd);"><span>'+escHtml(skl.label)+'</span><span style="color:var(--t1);">'+escHtml(SKILL_LEVELS[sklv])+(typeof skillLevelBonus==="function"?' · +'+skillLevelBonus(sklv):'')+'</span></div>');}}  }
  var skillHtml=earnedSkills.length?'<div class="cs-v">'+earnedSkills.join("")+"</div>":'<span class="cs-none">Skills appear here as you earn successes in play.</span>';
  var condHtml;
  // #46: conditions carry effect · turn it landed · why (turn engine-stamped since v1.247;
  // cause arrives with the Phase-B tag extension). Older conditions lack both — render plain.
  if(c.conditions&&c.conditions.length){condHtml="<div class='cs-list'>";for(i=0;i<c.conditions.length;i++){var _cd=c.conditions[i],_cdm=[];if(_cd.turn)_cdm.push("t"+_cd.turn);if(_cd.cause)_cdm.push(escHtml(_cd.cause));if(_cd.duration)_cdm.push(escHtml(_cd.duration));if(_cd.until!=null)_cdm.push("expires ~t"+_cd.until);condHtml+='<div class="cs-list-row"><span style="color:var(--hp)">'+escHtml(_cd.name)+'</span><span class="cs-dim">'+(_cdm.length?" — "+_cdm.join(" · "):"")+'</span></div>';}condHtml+="</div>";}else condHtml='<span class="cs-none">None</span>';/* GM-tag text (#22/UA18) */
  var relHtml;
  var _uiLive=typeof worldState!=="undefined"&&worldState&&c===worldState.character;
  var _uiR=relationshipRows(c,_uiLive?null:(c.name||null),portable?{portable:true}:null);
  if(_uiR.length){relHtml="<div class='cs-list'>";for(i=0;i<_uiR.length;i++){if(_uiR[i].bond)relHtml+='<div class="cs-list-row"><span style="color:var(--acc)">'+escHtml(_uiR[i].entity)+'</span><span class="cs-dim"> — Bond: '+escHtml(_uiR[i].bond)+'</span></div>';if(_uiR[i].dynamic)relHtml+='<div class="cs-list-row"><span style="color:var(--acc)">'+escHtml(_uiR[i].entity)+'</span><span class="cs-dim"> — Current dynamic: '+escHtml(_uiR[i].dynamic)+'</span></div>';}relHtml+="</div>";}else relHtml='<span class="cs-none">None</span>';/* #168 W7: label axes so scene posture cannot masquerade as durable canon. */
  var langHtml,langParts=[];
  if(c.languages&&c.languages.length){for(i=0;i<c.languages.length;i++){var lang=c.languages[i];langParts.push(lang.broken?'<span style="color:var(--warn)">'+escHtml(lang.name)+' (broken)</span>':escHtml(lang.name));}langHtml='<div class="cs-v">'+langParts.join(", ")+"</div>";}else langHtml='<span class="cs-none">Common</span>';
  var saveHtml="";
  if(c.saveModifiers&&c.saveModifiers.length){saveHtml="<div class='cs-list'>";for(i=0;i<c.saveModifiers.length;i++){var sm=c.saveModifiers[i],sv=sm.amount>=0?"+"+sm.amount:""+sm.amount;saveHtml+='<div class="cs-list-row"><span>'+sv+' vs '+escHtml(sm.type)+'</span><span class="cs-dim"> ['+escHtml(sm.source)+']</span></div>';}saveHtml+="</div>";}
  var beatsHtml="";
  // #130: an imported character's beats from earlier campaigns must not display foreign turn
  // numbers as this campaign's timeline. Stamped beats (v1.527+) are labeled by their campaign
  // name when it differs (the coreMemories pattern below); legacy unstamped beats fall back to
  // the provable order-violation boundary (priorBeatBoundary, helpers.js). Carried history is
  // never pruned — this is a label, not a filter.
  if(c.storyBeats&&c.storyBeats.length){
    var _sbBound=(typeof priorBeatBoundary==="function")?priorBeatBoundary(c.storyBeats,worldState&&worldState.turn):0;
    for(i=c.storyBeats.length-1;i>=0;i--){var _sb=c.storyBeats[i],_sbLbl;
      if(_sb.camp&&worldState&&!campIsCurrent(_sb))_sbLbl=escHtml(_sb.camp);/* #481 C8: by id, not display name */
      else if(!_sb.camp&&i<_sbBound)_sbLbl="Earlier adventure";
      else _sbLbl="Turn "+_sb.turn;
      beatsHtml+='<div class="cs-beat"><span class="cs-beat-turn">'+_sbLbl+'</span>'+escHtml(_sb.text)+'</div>';}}/* GM-tag text (#22/UA18) */
  // #63 Core Memory — lives on the character schema (witnessed-by-all), so EVERY sheet shows its
  // own carried history: companions display theirs too, and an imported character keeps moments
  // from earlier adventures — labeled with the campaign name instead of a meaningless turn number.
  var cmHtml="",_cmList=c.coreMemories||[];
  if(_cmList.length){for(i=_cmList.length-1;i>=0;i--){var _cmLbl=(_cmList[i].camp&&worldState&&!campIsCurrent(_cmList[i]))?escHtml(_cmList[i].camp):"Turn "+_cmList[i].turn;cmHtml+='<div class="cs-beat"><span class="cs-beat-turn">'+_cmLbl+'</span>'+escHtml(_cmList[i].text)+'</div>';}}
  var abilHtml="";
  /* #489 (owner 2026-09-30: "Is sneak attack a racial ability, no… but you might think so from the sheet"): the list is
     grouped under headings — Racial / Class / Archetype / Story — by abilityGroups (helpers.js, derived from the name;
     the record has no source field). A heading is plain text (no pill: it is not a control); an empty group has none.
     Under "Racial" the name's own "[Racial]" prefix is dropped — the heading says it. */
  if(c.abilities&&c.abilities.length){var _abGs=abilityGroups(c),_abG,_abK;for(_abG=0;_abG<_abGs.length;_abG++){
    abilHtml+='<div class="cs-abil-grp" data-grp="'+_abGs[_abG].key+'" style="font-size:10px;text-transform:uppercase;color:var(--t1);letter-spacing:.12em;margin:'+(_abG?'16px':'0')+' 0 8px;">'+escHtml(_abGs[_abG].label)+'</div>';
    for(_abK=0;_abK<_abGs[_abG].items.length;_abK++){var _abRec=c.abilities[_abGs[_abG].items[_abK]],_abP=abilityParts(_abRec),_abN=_abRec.nm,_abShow=_abGs[_abG].key==="racial"?_abP.nm.replace(/^\s*\[racial\]\s*/i,""):_abP.nm,_abCanon=(typeof capabilityLookup==="function")&&capabilityLookup(_abN);var _abNm=_abCanon?'<button type="button" class="cs-abil-nm cs-cap" data-cap="'+escHtml(_abN)+'" onclick="showCapabilityCard(this.dataset.cap)" title="Read ability details" style="font-family:inherit;text-align:left;background:none;border:0;border-bottom:1px dotted var(--acc);padding:6px 0;min-height:36px;max-width:100%;overflow-wrap:anywhere;cursor:pointer;">'+escHtml(_abShow)+'</button>':'<span class="cs-abil-nm" style="overflow-wrap:anywhere;">'+escHtml(_abShow)+'</span>';abilHtml+='<div class="cs-abil">'+_abNm+(typeof abilityStatusHtml==="function"?abilityStatusHtml(abilityStatus(_abRec)):"")/* #751 */+'<span class="cs-abil-ds" style="font-size:12px;color:var(--t1);overflow-wrap:anywhere;">'+escHtml(_abP.ds||"")+'</span></div>';}
  }}else abilHtml='<span class="cs-none">None yet</span>';
  var spellHtml="";
  /* #110: the strikethrough now marks only the RACIAL 1/day hard gate; pooled spells stay plain
     (their availability is the mana line above the list, not a per-spell state). */
  if(c.spells&&c.spells.length){var spParts=[];for(i=0;i<c.spells.length;i++){var sp2=c.spells[i],stag=sp2.lvl===0?"C":escHtml(String(sp2.lvl));/* audit 2026-11-19, H6: a model-written spell level */var nm2=sp2.nm.indexOf("(")>=0?sp2.nm.slice(0,sp2.nm.indexOf("(")).trim():sp2.nm;var spTxt="["+stag+"] "+escHtml(nm2);var _spInner=(sp2.racial&&sp2.used&&sp2.lvl>0)?'<span style="color:var(--t2);text-decoration:line-through" title="1/day — expended until dawn">'+spTxt+'</span>':spTxt;var _spCanon=(typeof capabilityLookup==="function")&&capabilityLookup(sp2.nm);spParts.push(_spCanon?'<span class="cs-cap" data-cap="'+escHtml(sp2.nm)+'" onclick="showCapabilityCard(this.dataset.cap)" style="cursor:pointer;border-bottom:1px dotted var(--acc);">'+_spInner+'</span>':_spInner);}
    var _shMx=(typeof manaMax==="function")?manaMax(c):0;
    spellHtml=(_shMx>0?'<div class="cs-v" style="color:var(--mana);margin-bottom:2px;">Mana '+manaCur(c)+' / '+_shMx+' <span style="color:var(--t2);font-size:.85em;">(a cast costs its tier; refills on rest)</span></div>':"")+'<div class="cs-v" style="line-height:1.9">'+spParts.join(", ")+"</div>";}
  var invHtml;
  if(c.inventory&&c.inventory.length){/* #50(b): one line per item (was a comma run); live sheets get a mark × (#429).
     #157: rendered through the ONE shared grouping view model (same classifier as the side
     panel — Sol §5). Each row carries its ORIGINAL array index, so a visually regrouped Drop
     still removes the right stored row; the stored array itself is never reordered. No nested
     collapse here — the sheet already has a parent collapse (Sol §6.3). */
    var invRows="",_canDrop=(invOwner!=null),/* audit 2026-11-19, U4: the read-only preview passes null — `!== undefined` gave it the live hero's × and ✎ */_gi,_ri,_grps=groupInventory(c.inventory,c);/* #599 (d2) */
    /* #429: which rows read as marked is decided by the RESOLVED plan (index first, then name) — the same
       call the button commits — so the render and the commit cannot disagree after a GM turn shifted the array. */
    var _mkPlan=_canDrop?invDropPlan(c.inventory,_invDropMarksFor(invOwner)):{drop:[],count:0},_mkAt={},_mi;for(_mi=0;_mi<_mkPlan.drop.length;_mi++)_mkAt[_mkPlan.drop[_mi].idx]=true;
    for(_gi=0;_gi<_grps.length;_gi++){
      var _grp=_grps[_gi];
      invRows+='<div class="cs-inv-cat'+(_grp.id==="unclassified"?' unc':'')+'">'+escHtml(_grp.label)+'</div>';
      for(_ri=0;_ri<_grp.rows.length;_ri++){
        var _row=_grp.rows[_ri],_marked=!!_mkAt[_row.sourceIndex],_xc=_marked?'var(--dng)':'var(--t2)';
        var _dropBtn=_canDrop?'<button class="inv-x" data-own="'+escHtml(invOwner)+'" data-idx="'+_row.sourceIndex+'" data-name="'+escHtml(invEntryName(c.inventory,_row.sourceIndex))+'" data-c="'+_xc+'" onclick="markInvItem(this.dataset.own,this.dataset.idx,event,this.dataset.name)" title="'+(_marked?'Keep this item (un-mark)':'Mark this item to delete')+'" style="background:none;border:none;color:'+_xc+';cursor:pointer;font-size:13px;padding:0 4px;line-height:1;flex-shrink:0;" onmouseover="this.style.color=\'var(--dng)\'" onmouseout="this.style.color=this.dataset.c">&#10005;</button>':"";/* #429: the × marks, never drops */
        // #230: 📖 Define — live sheets only; #285 (f18) widened the gate from bare itemLookup
        // misses to the shared itemDefEligible predicate (helpers.js): canon-less items AND
        // classification-only curated BASE entries qualify — both leave the GM re-deriving the
        // item's nature from its name each turn (the Cleaver class). Sends the RAW provenance
        // line; defineItemFromStory (game.js) runs the story-grounded review and the existing
        // #81 confirm modal keeps the player as the gate.
        var _known=itemKnownDetails(itemDetails(_row.raw));
        var _defBtn=(_known.identified&&_canDrop&&typeof itemDefEligible==="function"&&itemDefEligible(_row.text))?'<button class="inv-def" data-raw="'+escHtml(_row.text)+'" onclick="defineItemFromStory(this.dataset.raw,event)" title="Define this item: the GM reviews the story for what is already established about it and proposes canon — you confirm before it binds. Canonized items are re-injected every turn, so their nature can no longer drift." style="background:none;border:none;color:var(--t2);cursor:pointer;font-size:12px;padding:0 2px;line-height:1;flex-shrink:0;" onmouseover="this.style.color=\'var(--acc)\'" onmouseout="this.style.color=\'var(--t2)\'">&#9998;</button>':"";/* #382: the quill, like every other edit control */
        /* #295: the item text opens the click-card; the Define/Drop buttons sit in their own
           flex span, so their clicks never bubble into the card. */
        var _eqp=!!_row.equipped;/* #599 (d) §3.5: the ◆ mark, the .eqp lift, the word in the glyph's tooltip; (d2) review 5 */
        invRows+='<div class="cs-list-row" style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;"><span class="inv-name'+(_marked?' inv-marked':'')+(_eqp?' eqp':'')+'" data-item="'+escHtml(_row.text)+'" data-ref="'+escHtml(_canDrop&&_row.raw.instance&&_row.raw.instance.ref||"")+'" onclick="showItemCard(this.dataset.item,{ref:this.dataset.ref,hidden:this.dataset.hidden})" data-hidden="'+(_known.identified?'no':'yes')+'"  style="cursor:pointer;'+(_marked?'color:var(--dng);':'')+'">'+itemMagicMark(_known)+(_eqp?invEquippedMarkHtml():'')+invItemHtml(_row.name,_row.qty)+escHtml(itemDisplayCharge(_row.raw))+(_eqp?invEquippedTailHtml():'')+'</span><span style="display:flex;gap:2px;flex-shrink:0;">'+_defBtn+_dropBtn+'</span></div>';/* #388; #429: a marked row reads red */
      }
    }
    if(_mkPlan.count)invRows+='<div class="cs-list-row inv-drop-bar" style="display:flex;justify-content:flex-end;padding-top:8px;"><button id="inv-drop-btn" data-own="'+escHtml(invOwner)+'" onclick="dropMarkedItems(this.dataset.own,event)" title="Delete every marked item now — nothing is left behind in the world, and there is no further prompt" style="font-size:12px;font-family:var(--font);padding:5px 12px;border:1px solid var(--dng);border-radius:var(--r);background:var(--bg2);color:var(--dng);cursor:pointer;">'+escHtml(invDropButtonText(_mkPlan.count))+'</button></div>';/* #429: the one commit, at the foot of the list, only while something is marked */
    invHtml=(c.outfit&&c.outfit.text?'<div class="cs-list-row" style="font-style:italic;color:var(--t2);">Outfit (t'+escHtml(String(c.outfit.turn||0))+'): '+escHtml(c.outfit.text)+'</div>':"")+'<div class="cs-list">'+invRows+"</div>";/* #388 */}
  else invHtml='<span class="cs-none">Empty</span>';
  // #47: earned epithets/titles ride the character schema (c.aliases) so they survive PC↔NPC
  // swaps — "Player today is NPC tomorrow is Player again; the sheets stay sympatico" (user).
  var akaHtml="";
  if(c.aliases&&c.aliases.length){var _akaParts=[],aki,_canRej=(invOwner!=null);/* U4 */
    for(aki=0;aki<c.aliases.length;aki++){
      var _rejBtn=_canRej?'<button class="epi-x" data-own="'+escHtml(invOwner)+'" data-idx="'+aki+'" onclick="rejectEpithet(this.dataset.own,this.dataset.idx,event)" title="Reject this epithet" style="background:none;border:none;color:var(--t2);cursor:pointer;font-size:11px;padding:0 2px;line-height:1;" onmouseover="this.style.color=\'var(--dng)\'" onmouseout="this.style.color=\'var(--t2)\'">&#10005;</button>':"";
      _akaParts.push('<span style="white-space:nowrap">'+escHtml(c.aliases[aki])+_rejBtn+'</span>');}
    akaHtml=csKv("Also known as",_akaParts.join(", "));}
  var charKv=akaHtml+((invOwner!=null)?csKv(CS_TEXT_EDITS.appear.label,"<span class='cs-appear'>"+csTextViewHtml(c,"appear")+"</span>"):(c.appear?csKv("Appearance",escHtml(c.appear)):""))/* owner 2026-12-14: on a live sheet the row is always there and can be edited (csWireTextEdits); a library sheet shows it as before */+((invOwner!=null)?csKv(CS_TEXT_EDITS.mark.label,"<span class='cs-mark'>"+csTextViewHtml(c,"mark")+"</span>"):(c.mark?csKv("Distinguishing Mark",escHtml(c.mark)):""))/* #878: the mark too */+(c.trait?csKv("Trait",escHtml(c.trait)):"")+(c.flaw?csKv("Flaw",escHtml(c.flaw)):"")+(c.motivation?csKv("Motivation",escHtml(c.motivation)):((typeof motivationSettledLine==="function"&&motivationSettledLine(c))?csKv("Motivation",escHtml("None standing — "+motivationSettledLine(c))):""))+(c.backstory?csKv("Backstory",escHtml(c.backstory)):"")+((typeof c.manner==="string"&&c.manner.trim())?csKv("Manner",escHtml(c.manner)):"")+((Array.isArray(c.voiceLines)&&c.voiceLines.length)?csKv("Says",c.voiceLines.filter(function(l){return l&&l.text;}).map(function(l){return "“"+escHtml(l.text)+"”"+(l.camp?" <span style=\"color:var(--t2);\">("+escHtml(l.camp)+(l.turn?" t"+l.turn:"")+")</span>":"");}).join("<br>")):"");/* user/model-authored prose (#22/UA18); #437 a settled purpose reads as closed; #552 the carried voice: manner + verbatim lines */
  var _agHtml=(typeof agendaSheetHtml==="function")?agendaSheetHtml(c):"";/* #330: readable, never editable */
  return csSec("Attributes",statHtml)+csSec("Character",charKv)+csSec("Conditions",condHtml)+csSec("Relationships",relHtml)+(_agHtml?csSec("Wants",_agHtml):"")+csSec("Languages",langHtml)+(c.saveModifiers&&c.saveModifiers.length?csSec("Save Modifiers",saveHtml):"")+csSec("Skills",skillHtml)+(cmHtml?csSec("Defining Moments",cmHtml):"")+(c.storyBeats&&c.storyBeats.length?csSec("Story Beats",beatsHtml):"")+csSec("Abilities",abilHtml)+(c.spells&&c.spells.length?csSec("Spells",spellHtml):"")+csSec("Inventory",invHtml);
}
// showCapabilityCard (TODO #10) — the player-facing click-card. Renders a spell/ability's canon via
// the SHARED bibleCardHTML (same render as the bible_study.html viewer). Wired onto clickable spell
// and ability names in the character sheet (data-cap).
function showCapabilityCard(name){
  var e=(typeof capabilityLookup==="function")?capabilityLookup(name):null;
  /* #14: bg .9 + padless position:relative box — the card carries its own chrome */
  modalShell("cap-card-modal",
    bibleCardHTML(name,e)+"<button id='cap-card-x' style='position:absolute;top:6px;right:10px;background:none;border:none;color:var(--t2);font-size:24px;line-height:1;cursor:pointer;'>&times;</button>",
    {z:400,bg:".9",boxCss:"background:var(--modal-bg,#181818);border:1px solid var(--acc);border-radius:12px;max-width:420px;width:100%;position:relative;",closeId:"cap-card-x",outside:true});
}
/* Player annotations stay on a single UUID. A card from an earlier turn
   must never write to a replacement using the same short reference. */
function itemCopyHTML(info){
  var owner=info.owner==="hero"?worldState.character.name:info.owner;
  function line(name,val){
    return val?'<div style="margin:4px 0;"><span style="color:var(--t2);">'+name+' </span>'+escHtml(val)+'</div>':"";
  }
  function field(key,label){
    var style="display:block;box-sizing:border-box;width:100%;padding:6px;margin:3px 0 8px;background:var(--bg);color:var(--t0);border:1px solid var(--brd);border-radius:var(--r);font:inherit;";
    var attr=' id="copy-'+key+'" style="'+style+'" maxlength="'+ITEM_DETAIL_LIMITS[key]+'"';
    return '<label>'+label+(key==="customNotes"?'<textarea rows="3"'+attr+'>'+escHtml(info[key])+'</textarea>':'<input'+attr+' value="'+escHtml(info[key])+'">')+'</label>';
  }
  return '<div style="margin:0 24px 18px;padding-top:12px;border-top:1px solid var(--brd);font-size:12px;color:var(--t1);line-height:1.5;">'
    +line("Owner",owner)+line("Held by",info.holder==="hero"?worldState.character.name:info.holder)
    +line("Condition",info.condition==="unknown"?"":info.condition)+line("Origin",info.provenance)+line("Quest",info.questRef)+line("Notes",info.customNotes)
    +'<details style="margin-top:9px;"><summary style="cursor:pointer;color:var(--acc);">Edit this copy</summary><div style="margin-top:10px;">'
    +field("owner","Owner (hero for the player)")+field("provenance","Origin")+field("questRef","Quest reference")
    +'<label>Condition <select id="copy-condition">'+ITEM_CONDITIONS.map(function(c){return '<option'+(c===info.condition?' selected':'')+'>'+c+'</option>';}).join("")+'</select></label>'
    +'<label style="margin-left:12px;"><input type="checkbox" id="copy-identified"'+(info.identified?' checked':'')+'> Identified</label>'
    +'<div style="margin-top:10px;">'+field("customNotes","Private notes")+'</div><button id="copy-save" type="button" style="cursor:pointer;background:var(--acc);color:var(--on-acc);font:inherit;border:none;border-radius:var(--r);padding:7px 14px;">Save details</button></div></details></div>';
}
function itemWireDetails(modal,info,raw){
  var ws=worldState,turn=ws.turn;
  document.getElementById("copy-save").addEventListener("click",function(){
    if(busy||worldState!==ws||turn!==ws.turn){showToast("Wait for the turn to finish and reopen this item.",3500);return;}
    var changes={};
    Object.keys(ITEM_DETAIL_LIMITS).concat(["condition","identified"]).forEach(function(k){
      var field=document.getElementById("copy-"+k),v=k==="identified"?field.checked:field.value;
      if(v!==info[k])changes[k]=v;
    });
    try{
      itemSetDetails(ws,info.ref,info.uuid,changes);
      saveAll();updateInvPanel();refreshCharSheetInPlace();
      modal.remove();showItemCard(raw,{ref:info.ref});
    }catch(e){
      console.warn("[items] "+e.message);showToast(e.message,4500);
    }
  });
}
// #295: the inventory click-card — showCapabilityCard's item twin, rendering via the shared
// pure itemCardHTML (helpers.js) from the SAME itemLookup canon the tooltip and the GM's
// per-turn injection read (one data source, three surfaces).
function showItemCard(raw,opts){
  var info=null;
  if(opts&&opts.ref&&worldState&&worldState.itemRegistry){
    info=ownValue(itemRegistryIndex(worldState),opts.ref);
    if(!info||itemKey(info.name)!==itemKey(_qtyParse(raw).base)){
      showToast("That item changed. Reopen the inventory.",3000);return;
    }
  }
  var hidden=!!(info&&!info.identified||opts&&opts.hidden==="yes");
  var e=(typeof itemLookup==="function")?itemLookup(raw):null;
  /* #558: the keeper's own line about a ware (the [WARES:] note) rides onto the card, labelled as theirs */
  var counter=(opts&&opts.note)?"<div style=\"padding:0 24px 14px;font-size:12.5px;color:var(--t1);\"><span style=\"color:var(--t2);font-size:11px;text-transform:uppercase;letter-spacing:.06em;\">At the counter</span><br>"+escHtml(String(opts.note))+"</div>":"";
  var canDefine=!!(!hidden&&worldState&&worldState.character&&typeof itemDefEligible==="function"&&itemDefEligible(raw));
  var action=canDefine?'<div style="padding:0 24px 22px;"><button id="item-card-define" type="button" style="width:100%;padding:12px 16px;font-family:var(--font);font-size:13px;background:var(--acc);color:var(--on-acc);border:none;border-radius:var(--r);cursor:pointer;font-weight:bold;">Consult story &amp; define</button><div style="margin-top:8px;font-size:12px;line-height:1.5;color:var(--t2);">Review what the story has established, then confirm the proposed definition.</div></div>':"";
  var modal=modalShell("item-card-modal",
    itemCardHTML(raw,e,info?itemKnownDetails(info):hidden?{identified:false}:null)+(info?itemCopyHTML(info):"")+counter+action+"<button id='item-card-x' style='position:absolute;top:6px;right:10px;background:none;border:none;color:var(--t2);font-size:24px;line-height:1;cursor:pointer;'>&times;</button>",
    {z:400,bg:".9",boxCss:"background:var(--modal-bg,#181818);border:1px solid var(--acc);border-radius:12px;max-width:420px;width:100%;max-height:88vh;overflow:auto;overflow-wrap:anywhere;position:relative;",closeId:"item-card-x",outside:true});
  if(info)itemWireDetails(modal,info,raw);
  if(canDefine)document.getElementById("item-card-define").addEventListener("click",function(ev){
    // Check at click time: a card opened during a turn must work when the turn ends.
    if(busy){showToast("Wait for the turn to finish",3000);return;}
    if(typeof defineItemFromStory!=="function"){console.warn("[item-card] Story review is unavailable");showToast("Story review is unavailable. Reload and try again.",4000);return;}
    modal.remove();
    defineItemFromStory(raw,ev);
  });
}
function csWireToggles(modal){var hdrs=modal.querySelectorAll(".cs-sec-tog"),hi;for(hi=0;hi<hdrs.length;hi++){hdrs[hi].addEventListener("click",function(){var body=this.parentNode.querySelector(".cs-sec-body"),arr=this.querySelector(".cs-tog-arr"),open=body.style.display!=="none";body.style.display=open?"none":"block";arr.style.transform=open?"":"rotate(90deg)";});}}

// TODO #1 P1: shared PC/NPC toggle button style — one renderer for the hero sheet and every
// companion sheet (radio-style pair, highlighted side = current status, per D1).
function _pcTogBtnCss(on){return "padding:3px 14px;font-size:11px;font-family:var(--font);border-radius:var(--r);cursor:pointer;border:1px solid "+(on?"var(--acc)":"var(--brd)")+";background:"+(on?"var(--acc)":"none")+";color:"+(on?"var(--on-acc)":"var(--t2)")+";font-weight:"+(on?"bold":"normal")+";";}
// D2 confirm — demoting the LAST player character is allowed (AI-plays-everyone mode) but never
// silent. cb runs only on explicit confirm.
function _confirmLastPcDemote(cb){
  var m=modalShell("lastpc-confirm",
    "<div style='font-size:16px;color:var(--t0);margin-bottom:8px;font-weight:bold;'>No active player specified — pure NPC turn?</div>"
    +"<div style='font-size:13px;color:var(--t2);margin-bottom:24px;'>With no player characters, the GM plays the whole party. You can flip anyone back to PC at any time.</div>"
    +"<div style='display:flex;gap:10px;justify-content:center;'>"
    +"<button id='lp-ok' style='padding:10px 24px;font-size:13px;font-family:var(--font);background:var(--acc);color:var(--on-acc);border:none;border-radius:var(--r);cursor:pointer;font-weight:bold;'>Yes — GM plays everyone</button>"
    +"<button id='lp-cancel' style='padding:10px 20px;font-size:13px;font-family:var(--font);background:none;border:1px solid var(--brd2);color:var(--t2);border-radius:var(--r);cursor:pointer;'>Cancel</button>"
    +"</div>",
    {z:500,maxWidth:380,boxPad:"28px 24px",boxExtra:"text-align:center;",wireClose:false});
  document.getElementById("lp-ok").addEventListener("click",function(){m.remove();cb();});
  document.getElementById("lp-cancel").addEventListener("click",function(){m.remove();});
}

// #382b: re-render the open sheet without losing the reader's place — which sections are open and how far
// they scrolled. The item-canon modal stacks ABOVE the sheet (z 400), answers there change the inventory,
// and the sheet underneath refreshes through this. False when no sheet is open.
function refreshCharSheetInPlace(){
  var ex=document.getElementById("cs-modal");if(!ex||typeof showCharSheet!=="function")return false;
  var top=ex.scrollTop,open=[],secs=ex.querySelectorAll(".cs-sec"),i;for(i=0;i<secs.length;i++){var b=secs[i].querySelector(".cs-sec-body");open.push(!!(b&&b.style.display!=="none"));}
  showCharSheet();var nx=document.getElementById("cs-modal");if(!nx)return false;
  var ns=nx.querySelectorAll(".cs-sec");for(i=0;i<ns.length&&i<open.length;i++){if(!open[i])continue;var nb=ns[i].querySelector(".cs-sec-body"),na=ns[i].querySelector(".cs-tog-arr");if(nb)nb.style.display="block";if(na)na.style.transform="rotate(90deg)";}
  nx.scrollTop=top;return true;
}
/* audit E7 (2026-09-18): THE re-render call for every sheet action. #382b's helper existed at one of
   nine sites; the other eight closed the modal and reopened it, so a drop/toggle/refresh threw the
   reader back to the top with every section collapsed. In place when a sheet is open; a plain open
   otherwise (the syncCharSheet path must still show the sheet when it was closed mid-sync). */
function _csReRender(){
  if(typeof refreshCharSheetInPlace==="function"&&refreshCharSheetInPlace())return true;
  if(typeof showCharSheet==="function")showCharSheet();
  return false;
}
function showCharSheet(){
  if(!worldState)return;
  var c=worldState.character;

  var initials=csInitials(c.name);
  var hdr=csHeroHeader(c);
  var _libConn=storageAdapter.isServerMode();/* #161: grey the library pull when disconnected (the Save-to-library precedent) */

  // ── compose ───────────────────────────────────────────────────────────────
  var modal=modalShell("cs-modal",/* #14 */
    "<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;'><div style='display:flex;gap:6px;flex-wrap:wrap;align-items:center;'><button id='cs-export-btn' style='font-size:11px;font-family:var(--font);padding:4px 10px;border:1px solid var(--brd);border-radius:var(--r);background:var(--bg2);color:var(--t1);cursor:pointer;'>Export Character</button><button id='cs-libupd-btn' title='Pull this character&#39;s identity fields (appearance, backstory, portrait…) from their character-library copy — progression is never touched' style='font-size:11px;font-family:var(--font);padding:4px 10px;border:1px solid var(--brd);border-radius:var(--r);background:"+(_libConn?"var(--bg2)":"var(--bg3)")+";color:"+(_libConn?"var(--t1)":"var(--t2)")+";cursor:pointer;'>&#8635; Update from library</button><button id='cs-librep-btn' title='Replace this character&#39;s WHOLE sheet — level, gear, spells, memories, everything earned in this campaign — with their character-library copy (asks first)' style='font-size:11px;font-family:var(--font);padding:4px 10px;border:1px solid var(--brd);border-radius:var(--r);background:"+(_libConn?"var(--bg2)":"var(--bg3)")+";color:"+(_libConn?"var(--t1)":"var(--t2)")+";cursor:pointer;'>&#10515; Replace from library</button></div><div style='display:flex;gap:6px;align-items:center;'><button id='cs-sync-btn' title='Ask GM to update relationships, conditions and quests' style='font-size:11px;font-family:var(--font);padding:4px 10px;border:1px solid var(--brd);border-radius:var(--r);background:var(--bg2);color:var(--t1);cursor:pointer;'>&#8635; Sync</button><button id='cs-x' style='background:none;border:none;color:var(--t2);font-size:24px;cursor:pointer;padding:0 4px;line-height:1;'>&#215;</button></div></div>"

    +"<div class='cs-hero'>"
    +"<div style='position:relative;flex-shrink:0;'>"
    +"<div class='cs-avatar' id='cs-avatar-btn' title='Drag to reframe · Click to edit'>"+(c.portrait?"<img id='cs-portrait-img' src='"+safeImgSrc(c.portrait)+"' alt='"+escHtml(c.name)+"' style='width:100%;height:100%;object-fit:cover;display:block;'>":initials)+"<div class='cs-avatar-overlay'>&#129718;</div></div>"
    +"</div>"
    +"<div class='cs-hero-info'>"
    +"<div class='cs-hero-name'>"+escHtml(c.name)+"</div>"
    +"<div class='cs-hero-cls'>"+hdr.clsLine+"</div>"
    +"<div class='cs-hero-sub'>"+hdr.genderLbl+" · "+escHtml(c.age)+(c.deity?" · "+escHtml(c.deity):"")+"</div>"
    /* TODO #1 P1 (user call 2026-07-17): the hero gets the SAME PC/NPC toggle as companions.
       isPC===false is the only demoted state (undefined = PC — every legacy save). Demoting the
       LAST PC triggers the D2 confirm ("pure NPC turn?") — allowed, it's the AI-plays-everyone mode. */
    +"<div style='display:flex;gap:6px;margin-top:6px;align-items:center;'>"
    +"<button id='cs-tog-pc' style='"+_pcTogBtnCss(c.isPC!==false)+"'>PC</button>"
    +"<button id='cs-tog-npc' style='"+_pcTogBtnCss(c.isPC===false)+"'>NPC</button>"
    +"<span style='font-size:10px;color:var(--t2);'>"+(c.isPC!==false?"player character":"GM-played — no active player")+"</span>"
    +"</div>"
    /* TODO #1 P2 (D6/D7): manual spotlight pick — shown only while a companion PC holds the
       display pointer, to hand the hero slot back. P3's turn loop drives the same pointer. */
    +(activePlayer()!==c?"<div style='margin-top:6px;'><button id='cs-spot-btn' style='font-size:10px;font-family:var(--font);padding:3px 10px;border:1px solid var(--acc);border-radius:var(--r);background:none;color:var(--acc);cursor:pointer;'>&#9728; Take the spotlight</button></div>":"")
    +"<div style='margin-top:8px;font-size:13px;'>"
    +"<span style='color:var(--acc)'>Lv "+hdr.lvl+"</span>"
    +" &nbsp;·&nbsp; "+vitalSpanHtml("hp",c.hp,c.maxHp,"HP")/* #352c: the sheet paints vitals with the HUD's readout */
    +(manaMax(c)>0?" &nbsp;·&nbsp; "+vitalSpanHtml("mp",manaCur(c),manaMax(c),"MP"):"")
    +" &nbsp;·&nbsp; <span style='color:var(--gold)'>"+fmtCoin(c.coin)+"</span>"
    +" &nbsp;·&nbsp; <span style='color:var(--t2)'>"+escHtml(c.actualAlignment||c.statedAlignment||"Neutral")+"</span>"/* H6: the hero's sheet */
    +"</div>"
    +"<div class='cs-xp-wrap'>"
    +"<div class='cs-xp-lbl'><span>"+hdr.xpm.lbl+"</span><span>"+hdr.xpm.tail+"</span></div>"
    +"<div class='cs-xp-bar'><div class='cs-xp-fill' style='width:"+hdr.xpm.pct+"%;'></div></div>"
    +"</div>"
    +csVoiceControlHtml(c)/* #9: per-character voice, next to the portrait */
    +"</div></div>"

    +csSheetSections(c,"")/* ""=live player sheet — inventory rows get the mark × (#50 → #429) */,
    {align:"flex-start",overlayExtra:"overflow-y:auto;-webkit-overflow-scrolling:touch;",maxWidth:560,boxExtra:"margin:20px 0 40px;",closeId:"cs-x",outside:true,onClose:function(){var m=document.getElementById("cs-modal");if(m)m.remove();_invDropDiscard("");}});/* #429: a close discards pending marks, loudly */

  document.getElementById("cs-export-btn").addEventListener("click",function(){_showCharExportOptions(c);});
  /* #161: showLibraryUpdateModal lives in ui-browsers.js (loads AFTER this file) — safe by
     call-time resolution, the same load-order argument as ftRenderPortrait/UA21 ②. */
  document.getElementById("cs-libupd-btn").addEventListener("click",function(){showLibraryUpdateModal(c,function(){_csReRender();});});/* audit E7 */
  document.getElementById("cs-librep-btn").addEventListener("click",function(){showLibraryReplaceModal(c,function(){_csReRender();});});/* #428: the whole-sheet pull, confirmed */
  document.getElementById("cs-sync-btn").addEventListener("click",function(){if(typeof syncCharSheet==="function")syncCharSheet();});
  csWireToggles(modal);
  csWireVoice(c);/* #9 */
  csWireTextEdits(modal,c);/* owner 2026-12-14; #878 */

  // ── PC/NPC toggle on the hero (TODO #1 P1, D1/D2) ─────────────────────────
  document.getElementById("cs-tog-pc").addEventListener("click",function(){
    if(c.isPC!==false)return;
    delete c.isPC;/* undefined = PC — keeps legacy saves byte-clean, same convention as ragMemory */
    if(worldState.mpEnded&&playerCount()>1)worldState.mpEnded=null;/* D12: back into multiplayer — cancel the exit reinforcement */
    saveAll();showToast("★ "+c.name+" is a PLAYER character — "+playerCount()+" player"+(playerCount()===1?"":"s"),4000);
    _csReRender();/* audit E7 */
  });
  document.getElementById("cs-tog-npc").addEventListener("click",function(){
    if(c.isPC===false)return;
    var demote=function(){c.isPC=false;saveAll();showToast(c.name+" is GM-played — "+(playerCount()===0?"no active player (pure NPC turns)":playerCount()+" player"+(playerCount()===1?"":"s")+" remain"),5000);_csReRender();/* audit E7 */};
    if(playerCount()<=1)_confirmLastPcDemote(demote);else demote();
  });
  // ── Spotlight return (TODO #1 P2, D6/D7) ──────────────────────────────────
  if(document.getElementById("cs-spot-btn")){
    document.getElementById("cs-spot-btn").addEventListener("click",function(){
      setActivePC(null);saveAll();if(typeof syncUI==="function")syncUI();
      showToast("☀ "+c.name+" has the spotlight",3500);
      _csReRender();/* audit E7 */
    });
  }

  // ── portrait handlers ─────────────────────────────────────────────────────
  function refreshAvatar(){
    var av=document.getElementById("cs-avatar-btn");if(!av)return;
    var c2=worldState.character;
    av.innerHTML=(c2.portrait?"<img id='cs-portrait-img' src='"+safeImgSrc(c2.portrait)+"' alt='"+escHtml(c2.name)+"' style='width:100%;height:100%;object-fit:cover;display:block;'>":initials)+"<div class='cs-avatar-overlay'>&#129718;</div>";
    wireAvatarDrag();
  }
  function wireAvatarDrag(){
    var img=document.getElementById("cs-portrait-img");if(!img)return;
    wirePortraitDrag(img,
      function(){return sheetOffsetGet(null,worldState.character);},
      function(x,y,zoom){worldState.character.portraitOffset={x:x,y:y,zoom:zoom};saveAll();});
  }
  wireAvatarDrag();
  document.getElementById("cs-avatar-btn").addEventListener("click",function(){
    var img=document.getElementById("cs-portrait-img");
    if(img&&img._wasDragged&&img._wasDragged())return;
    showPortraitModal(refreshAvatar);
  });
}
async function generateNpcSheet(name,doneCb){
  if(!worldState)return;
  if(busy){showToast("Game is busy — try again in a moment.");return;}
  var wsNpc=wsNpcByName(name),i;/* #7: shared lookup */
  var memNpc=memory&&memory.npcs?memory.npcs[name]:null;
  if(!wsNpc){showToast("NPC not found.");return;}
  // Build context from all known data
  var ctx="NPC name: "+name+"\nStatus: "+(wsNpc.status||"unknown")+"\nRelation to player: "+(wsNpc.rel||"unknown")+"\n";
  if(wsNpc.pronouns)ctx+="Pronouns: "+wsNpc.pronouns+"\n";
  if(memNpc){
    if(memNpc.attitude)ctx+="Attitude/personality: "+memNpc.attitude+"\n";
    if(npcKnowledgeContext(memNpc))ctx+="Known facts: "+npcKnowledgeContext(memNpc)+"\n";
    if(memNpc.events&&memNpc.events.length){ctx+="Event log:\n";for(i=0;i<memNpc.events.length;i++)ctx+="  Turn "+memNpc.events[i].turn+": "+memNpc.events[i].note+"\n";}
  }
  var prompt="Generate a full D&D-style character sheet for an NPC of this world (they may be a townsperson, an official, a merchant — not necessarily an adventurer; choose class and stats that fit who they actually are). Use the game world, tone, and lore you already know. "
    +"Be creative but strictly consistent with all known facts listed below.\n\nKnown information:\n"+ctx+"\n"
    +SHEET_LASTING_RULE+"\n"/* #878: the events above are the hour's; the two appearance fields are for good */
    +SHEET_HEALTH_RULE+"\n"
    +"Output ONLY a single valid JSON object — no markdown, no code fences, no commentary:\n"
    +'{"gender":"M/F/NB","age":"age as string","appear":"lasting physical description, 2-3 sentences","mark":"a PERMANENT distinguishing mark or empty string","backstory":"2-3 sentence backstory consistent with known events",'
    +'"ancestry":"Human/Elf/Dwarf/Gnome/Cambion/Hollow-Born/Half-Blood","subraceNm":"specific subrace name",'
    +'"cls":"Warrior/Rogue/Sorcerer/Ranger/Primal/Paladin/Cleric/Druid","archetypeNm":"archetype or empty string",'
    +'"stats":{"STR":10,"DEX":10,"CON":10,"INT":10,"WIS":10,"CHA":10},'
    +'"maxHp":20,"health":"healthy or wounded or critical or dying","gold":10,"level":1,"xp":0,'
    +'"trait":"personality trait","flaw":"character flaw","motivation":"core motivation",'
    +'"statedAlignment":"alignment string","actualAlignment":"alignment string","deity":"deity name or empty string",'
    +'"abilities":[{"nm":"ability name","ds":"description"}],'
    +'"spells":[{"nm":"spell name","lvl":1,"used":false}],'
    +'"inventory":["item1","item2"],'
    +'"languages":[{"name":"Common","broken":false}]}';
  busy=true;
  var removeLoader=showLoadingModal("Generating character sheet…");
  try{
    var resp=await callGM(prompt,"You are a D&D character sheet generator for a fantasy RPG. Output ONLY a single valid JSON object. No markdown fences, no extra text.",2000);
    var json=resp.trim().replace(/^```[a-z]*\n?/,"").replace(/\n?```$/,"").trim();
    var sheet=JSON.parse(json);
    sheet.name=name;
    if(!sheet.stats||typeof sheet.stats!=="object")sheet.stats={STR:10,DEX:10,CON:10,INT:10,WIS:10,CHA:10};
    ["STR","DEX","CON","INT","WIS","CHA"].forEach(function(s){sheet.stats[s]=parseInt(sheet.stats[s])||10;});
    sheet.maxHp=Math.max(1,parseInt(sheet.maxHp)||8);sheet.hp=sheetHealthHp(sheet.health,sheet.maxHp);delete sheet.health;/* #878 */
    sheet.level=parseInt(sheet.level)||1;if(typeof coinHeal==="function")coinHeal(sheet);sheet.xp=parseInt(sheet.xp)||0;/* #598 */
    if(!sheet.abilities)sheet.abilities=[];
    if(!sheet.spells)sheet.spells=[];
    sheet.inventory=sanitizeModelInventory(sheet.inventory);/* #50d: this regeneration path copied the model's inventory array VERBATIM (no type check, no dedupe) — the byte-identical-pairs faucet */
    if(!sheet.languages)sheet.languages=[{name:"Common",broken:false}];
    if(!sheet.conditions)sheet.conditions=[];
    if(!sheet.relationships)sheet.relationships=[];
    if(!sheet.saveModifiers)sheet.saveModifiers=[];
    if(!sheet.storyBeats)sheet.storyBeats=[];
    if(!sheet.skills){sheet.skills={};var sk2;for(sk2=0;sk2<SKILLS.length;sk2++)sheet.skills[SKILLS[sk2].id]=0;}
    sheet.portrait=null;/* Model output cannot replace the player's or blueprint's image. */
    sheet.partyMember=!!wsNpc.partyMember;/* v1.453: was a hardcoded `true` — correct while only party members could generate, wrong since v1.452 opened generation to roster NPCs */
    // Preserve earned progression on a REGENERATE (audit E59): the generation prompt uses a
    // level-1/xp-0/hp-20 template, so regenerating an advanced companion would silently reset them.
    // Carry the existing sheet's level/xp/hp/maxHp over the freshly-generated (default) values.
    var _prior=wsNpc.charSheet;
    if(_prior){if(typeof _prior.level==="number")sheet.level=_prior.level;if(typeof _prior.xp==="number")sheet.xp=_prior.xp;if(typeof _prior.hp==="number")sheet.hp=_prior.hp;if(typeof _prior.maxHp==="number")sheet.maxHp=_prior.maxHp;
    }
    // Voice settings belong to the player, never the generated model response.
    inheritVoicePins(sheet,wsNpc,_prior);
    if(typeof TTS!=="undefined"&&TTS.assignCharacterVoices)TTS.assignCharacterVoices(sheet);
    // NPC stance and a directed character bond are different authorities. Model-authored rows
    // migrate through the adapter; wsNpc.rel never seeds or overwrites a bond.
    var _ad=sheetAdmit(sheet,{door:"generated sheet "+wsNpc.name,mode:"same",detach:false,rel:wsNpc.name,portraitFallback:npcPortrait(wsNpc)});/* #599 (b): the model faucet runs the registry too — same-campaign data, healed in place, no cross-campaign entries */
    if(!_ad.ok){removeLoader();showToast("Sheet refused: "+_ad.reason);return;}
    wsNpc.charSheet=sheet;releaseRowVoicePins(wsNpc);wsNpc.portrait=null;
    saveAll();removeLoader();showToast("Character sheet ready!");
    if(doneCb)doneCb();
  }catch(err){removeLoader();console.warn("[NPC sheet] generation failed",err);showToast("Sheet generation failed: "+err.message);}
  finally{busy=false;}
}
// Remove a companion from the party (manual "part ways"). Flips partyMember off and sets a
// transient worldState.recentlyLeft marker so buildSysPrompt tells the GM they've left — without
// it the GM keeps narrating them as present. Auto-cleared in sendAction after ~2 turns.
function partWaysWithCompanion(name){
  if(typeof busy!=="undefined"&&busy){showToast("Finish the current turn first.");return;}// audit E23
  if(!worldState||!worldState.npcs)return;
  var n=(typeof resolveNpcName==="function")?resolveNpcName(name):name;
  var pwNpc=wsNpcByName(n);/* #7: shared lookup */
  if(!pwNpc||!pwNpc.partyMember)return;
  pwNpc.partyMember=false;
  if(worldState.activePC===n)delete worldState.activePC;/* TODO #1 P2: a departed companion can't keep the display spotlight */
  if(pwNpc.charSheet&&pwNpc.charSheet.splitLoc)delete pwNpc.charSheet.splitLoc;/* P5: leaving the party ends their thread — lastSeenAt keeps where they went */
  if(memory.npcs[n])memory.npcs[n].partyMember=false;
  if(!worldState.recentlyLeft)worldState.recentlyLeft=[];
  worldState.recentlyLeft.push({name:n,turn:worldState.turn||0});
  saveAll();syncUI();
  if(typeof showToast==="function")showToast(n+" has left the party.");
}
/* #743: a called-for alternate with no image of its own is the true image marked ALTERNATE (R3). */
function npcFormStandInHtml(view){return view&&view.standIn?"<span class='form-standin'>ALTERNATE</span>":"";}
function showNpcSheet(name){
  if(!worldState)return;
  var wsNpc=wsNpcByName(name),i;/* #7: shared lookup */
  var memNpc=memory&&memory.npcs?memory.npcs[name]:null;
  if(!wsNpc&&!memNpc)return;
  var isParty=!!(wsNpc&&wsNpc.partyMember);
  /* #96 follow-up (2026-07-26): the sheet renders for ANY NPC that has one — it was party-gated,
     which hid the voice control (and the sheet itself) from every non-party NPC, so a townsfolk
     speaker could never be cast ("Ameiko has a voice, why not Hemlock?"). Party-only features
     (portrait editing, Part ways, Play-as, Export) keep their own isParty gates below. */
  var sheet=wsNpc&&wsNpc.charSheet?wsNpc.charSheet:null;

  var initials=csInitials(name);
  var _formView=npcFormView(wsNpc),portrait=_formView.portrait;/* #743: the portrait of the form showing now (an undeclared form shows none) */ // charSheet-first (#3 dedupe) — also fixes companions whose portrait arrived in the blob but not the separate store (known issue #6)

  // ── Avatar ────────────────────────────────────────────────────────────────
  /* #453 (owner 2026-09-24): EVERY NPC gets the editable avatar. The party gate drew an initials circle over an
     existing portrait (every Village resident carries one) and left townsfolk with no way to get a face; the
     portrait modal already handled a sheet-less subject (setPortrait → npc.portrait, setAppearance refused with a
     toast). A render is spent only when Generate is clicked, against the weekly allowance (#381). */
  var avatarHtml="<div class='cs-avatar' id='npc-avatar-btn' title='Drag to reframe · Click to edit'>"+(portrait?"<img id='npc-portrait-img' src='"+safeImgSrc(portrait)+"' alt='"+escHtml(name)+"' style='width:100%;height:100%;object-fit:cover;display:block;'>":initials)+npcFormStandInHtml(_formView)+"<div class='cs-avatar-overlay'>&#129718;</div></div>";

  // ── Hero info block ───────────────────────────────────────────────────────
  var heroInfo;
  if(sheet){
    var gLbl=genderLabel(sheet.gender);/* #11③: shared mapping */
    var clsLine=escHtml((ancestryLabel(sheet)+" "+(sheet.cls||"")+(sheet.archetypeNm?" ["+sheet.archetypeNm+"]":"")).trim());/* model-generated sheet fields (#22/UA18) */
    var lvl=sheet.level||1,xpm=csXpMeter(sheet.xp||0,lvl,typeof codaState==="function"&&codaState());/* #366 *//* (sheet.xp||0) guard so a missing xp doesn't render NaN → full bar (audit E62) */
    var playBtn=isParty?"<button id='npc-play-btn' title='Switch to playing as "+escHtml(name)+"' style='background:none;border:none;color:var(--acc);cursor:pointer;font-size:16px;padding:0 4px;margin-left:6px;vertical-align:middle;line-height:1;opacity:0.8;' onmouseover='this.style.opacity=1' onmouseout='this.style.opacity=0.8'>▶</button>":"";
    // TODO #1 P1 (multiplayer D1/D8): the PC/NPC toggle — radio-style pair, highlighted side =
    // current status. Flips wsNpc.isPC (roster-level; rides the sync blob). The ▶ play button
    // (anchor swap) deliberately SURVIVES until P3 gives the toggle real turn semantics — D1's
    // full replacement lands there, else P1 would regress a working feature for a no-op flag.
    var _isPC=!!(wsNpc&&wsNpc.isPC);
    var pcToggle=isParty?"<div style='display:flex;gap:6px;margin-top:6px;align-items:center;'>"
      +"<button id='npc-tog-pc' style='"+_pcTogBtnCss(_isPC)+"'>PC</button>"
      +"<button id='npc-tog-npc' style='"+_pcTogBtnCss(!_isPC)+"'>NPC</button>"
      +"<span style='font-size:10px;color:var(--t2);'>"+(_isPC?"player character (hot-seat)":"companion — the GM plays them")+"</span>"
      +"</div>"
      /* TODO #1 P2 (D6/D7): manual spotlight pick — HUD/panels/Car Mode display this PC. Only a
         living isPC party member qualifies (setActivePC validates); hidden when already spotlit. */
      +(_isPC&&worldState&&worldState.activePC!==name?"<div style='margin-top:6px;'><button id='npc-spot-btn' style='font-size:10px;font-family:var(--font);padding:3px 10px;border:1px solid var(--acc);border-radius:var(--r);background:none;color:var(--acc);cursor:pointer;'>&#9728; Take the spotlight</button></div>":""):"";
    var hallBtn=(wsNpc&&wsNpc.resident&&typeof kindDef==="function"&&kindDef().hall)?"<button id='npc-hall-btn' title='One line of your own for "+escHtml(name)+"&#39;s memento in the Village Hall' style='background:none;border:1px solid var(--brd2);color:var(--t1);cursor:pointer;font-size:11px;padding:2px 8px;margin-left:6px;border-radius:var(--r);font-family:var(--font);'>&#9998; Hall line</button>":"";/* #6 G5 */
    heroInfo="<div style='display:flex;align-items:center;flex-wrap:wrap;gap:4px;'><span class='cs-hero-name'>"+escHtml(name)+"</span>"+playBtn+hallBtn+"</div>"
      +"<div class='cs-hero-cls'>"+clsLine+"</div>"
      +"<div class='cs-hero-sub'>"+gLbl+" · "+escHtml(sheet.age||"?")+(sheet.deity?" · "+escHtml(sheet.deity):"")+"</div>"
      +pcToggle
      +"<div style='margin-top:8px;font-size:13px;'>"
      +"<span style='color:var(--acc)'>Lv "+lvl+"</span>"
      +" &nbsp;·&nbsp; "+vitalSpanHtml("hp",sheet.hp||0,sheet.maxHp||0,"HP")/* #352c */
      +(manaMax(sheet)>0?" &nbsp;·&nbsp; "+vitalSpanHtml("mp",manaCur(sheet),manaMax(sheet),"MP"):"")
      +" &nbsp;·&nbsp; <span style='color:var(--gold)'>"+fmtCoin(sheet.coin||0)+"</span>"
      +" &nbsp;·&nbsp; <span style='color:var(--t2)'>"+escHtml(sheet.actualAlignment||sheet.statedAlignment||"Neutral")+"</span></div>"
      +"<div class='cs-xp-wrap'><div class='cs-xp-lbl'><span>"+xpm.lbl+"</span>"
      +"<span>"+xpm.tail+"</span></div>"
      +"<div class='cs-xp-bar'><div class='cs-xp-fill' style='width:"+xpm.pct+"%;'></div></div></div>";
  }else{
    var _dispNpc=(typeof npcShownName==="function")?npcShownName(name):name;
    heroInfo="<div class='cs-hero-name'>"+escHtml(_dispNpc)+"</div>"/* model-invented NPC name (#22/UA18) */
      +(isParty?"<div class='cs-hero-cls'>Party Member</div>":"<div class='cs-hero-cls'>NPC</div>")
      +(wsNpc&&wsNpc.met?"<div class='cs-hero-sub'>First met: turn "+wsNpc.met+"</div>":"");
  }

  // ── Full character sheet sections (when charSheet exists) ─────────────────
  var sheetSections="";
  if(sheet){
    sheetSections=csSheetSections(sheet,name);/* live companion sheet — drop × routes to this NPC (#50) */
  }

  // ── NPC sections (always shown) ───────────────────────────────────────────
  var statusBlock="";
  if(_formView.desc)statusBlock+=csKv("Appearance",escHtml(_formView.desc));/* #743: the current form's look */
  var _shownStatus=(wsNpc&&typeof npcFreshStatus==="function")?npcFreshStatus(wsNpc,worldState&&worldState.turn):(wsNpc&&wsNpc.status);
  if(wsNpc){statusBlock+=csKv("Status",escHtml(_shownStatus||"—"));if(wsNpc.pronouns)statusBlock+=csKv("Pronouns",escHtml(wsNpc.pronouns));}/* model-authored (#22/UA18) */
  // #47: identity aliases (memory — the resolution spine, e.g. a merged "Woman in Bronze")
  // + schema epithets (charSheet.aliases), deduped. The merge machinery's work, made visible.
  var _aka=[],_ak;
  if(memNpc&&memNpc.aliases){for(_ak=0;_ak<memNpc.aliases.length;_ak++)_aka.push(memNpc.aliases[_ak]);}
  if(sheet&&sheet.aliases){for(_ak=0;_ak<sheet.aliases.length;_ak++){if(_aka.indexOf(sheet.aliases[_ak])<0)_aka.push(sheet.aliases[_ak]);}}
  if(_aka.length)statusBlock+=csKv("Also known as",_aka.map(escHtml).join(", "));
  var pcRel=worldState&&worldState.character?relationshipFind(worldState.character,name,null):null;
  if(pcRel&&pcRel.bond)statusBlock+=csKv("Bond from "+escHtml(worldState.character.name),escHtml(pcRel.bond));/* H9 */
  if(pcRel&&pcRel.dynamic)statusBlock+=csKv("Current dynamic from "+escHtml(worldState.character.name),escHtml(pcRel.dynamic));
  /* #827: the stance (wsNpc.rel) is never printed here; the hero's own bond and dynamic above are the player's record. */
  var nfEntries=memory&&memory.npcGraph&&memory.npcGraph.npcFactions?memory.npcGraph.npcFactions[name]||[]:[];
  if(nfEntries.length)statusBlock+=csKv("Factions",escHtml(nfEntries.map(function(e){return e.faction+(e.role?" ["+e.role+"]":"");}).join(", ")));
  var npcLinks2="";if(memory&&memory.npcGraph&&memory.npcGraph.edges){var nlEdges=memory.npcGraph.edges;for(var nle=0;nle<nlEdges.length;nle++){var e2=nlEdges[nle];if(e2.a===name)npcLinks2+=(npcLinks2?", ":"")+e2.b+" ("+e2.rel+")";else if(e2.b===name)npcLinks2+=(npcLinks2?", ":"")+e2.a+" ("+e2.rel+")";}}
  if(npcLinks2)statusBlock+=csKv("Links",escHtml(npcLinks2));
  var memBlock="";
  if(memNpc){if(memNpc.attitude)memBlock+=csKv("Attitude",escHtml(memNpc.attitude));if(memNpc.knowledge&&memNpc.knowledge.length)memBlock+=csKv("Knows",escHtml(memNpc.knowledge.join("; ")));}/* model-authored memory (#22/UA18) */
  var evHtml="";
  if(memNpc&&memNpc.events&&memNpc.events.length){for(i=memNpc.events.length-1;i>=0;i--)evHtml+='<div class="cs-beat"><span class="cs-beat-turn">Turn '+memNpc.events[i].turn+'</span>'+escHtml(memNpc.events[i].note)+'</div>';}
  var npcSections=csSec("Status",statusBlock||'<span class="cs-none">No data</span>')+(memBlock?csSec("Profile",memBlock):"")+(evHtml?csSec("History",evHtml):"");

  // ── Generate button (first-time only) ─────────────────────────────────────
  // Regenerate was DROPPED (user call 2026-07-21): a footgun that re-rolled a good sheet with no
  // real use-case. Generate stays — it's the ONLY in-game way a [PARTY_MEMBER:] joiner gets a sheet.
  var genBtnHtml=(wsNpc&&!sheet)?"<div style='margin-top:16px;'><button id='npc-gen-sheet' style='display:block;width:100%;padding:11px 14px;font-size:13px;font-family:var(--font);border-radius:var(--r);cursor:pointer;text-align:center;background:var(--acc);border:none;color:var(--on-acc);font-weight:bold;'>&#10022; Generate Character Sheet</button></div>":"";/* #96: any roster NPC can get a sheet — a sheet (with gender) is what voice casting resolves against */
  var partWaysHtml=isParty?"<div style='margin-top:10px;'><button id='npc-part-btn' style='display:block;width:100%;padding:9px 14px;font-size:12px;font-family:var(--font);border-radius:var(--r);cursor:pointer;text-align:center;background:none;border:1px solid var(--brd2);color:var(--t2);' onmouseover=\"this.style.borderColor='#c04040';this.style.color='#c04040'\" onmouseout=\"this.style.borderColor='var(--brd2)';this.style.color='var(--t2)'\">Part ways with "+escHtml(name)+"</button></div>":"";

  var modal=modalShell("npc-modal",/* #14 */
    "<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;'>"+(isParty&&sheet?"<div style='display:flex;gap:6px;flex-wrap:wrap;align-items:center;'><button id='npc-export-btn' style='font-size:11px;font-family:var(--font);padding:4px 10px;border:1px solid var(--brd);border-radius:var(--r);background:var(--bg2);color:var(--t1);cursor:pointer;'>Export Character</button><button id='npc-libupd-btn' title='Pull this companion&#39;s identity fields (appearance, backstory, portrait…) from their character-library copy — progression is never touched' style='font-size:11px;font-family:var(--font);padding:4px 10px;border:1px solid var(--brd);border-radius:var(--r);background:"+(storageAdapter.isServerMode()?"var(--bg2)":"var(--bg3)")+";color:"+(storageAdapter.isServerMode()?"var(--t1)":"var(--t2)")+";cursor:pointer;'>&#8635; Update from library</button><button id='npc-librep-btn' title='Replace this companion&#39;s WHOLE sheet — level, gear, spells, memories, everything earned in this campaign — with their character-library copy (asks first)' style='font-size:11px;font-family:var(--font);padding:4px 10px;border:1px solid var(--brd);border-radius:var(--r);background:"+(storageAdapter.isServerMode()?"var(--bg2)":"var(--bg3)")+";color:"+(storageAdapter.isServerMode()?"var(--t1)":"var(--t2)")+";cursor:pointer;'>&#10515; Replace from library</button></div>":"<span></span>")+"<button id='npc-x' style='background:none;border:none;color:var(--t2);font-size:24px;cursor:pointer;padding:0 4px;line-height:1;'>&#215;</button></div>"
    +"<div class='cs-hero'><div style='position:relative;flex-shrink:0;'>"+avatarHtml+"</div>"
    +"<div class='cs-hero-info'>"+heroInfo+(wsNpc?csVoiceControlHtml(sheet||wsNpc):"")+"</div></div>"
    +sheetSections
    +(sheetSections?"<div style='height:1px;background:var(--brd);margin:18px 0;'></div>":"")
    +npcSections
    +genBtnHtml
    +partWaysHtml,
    {align:"flex-start",overlayExtra:"overflow-y:auto;-webkit-overflow-scrolling:touch;",maxWidth:560,boxExtra:"margin:20px 0 40px;",closeId:"npc-x",outside:true,onClose:function(){var m=document.getElementById("npc-modal");if(m)m.remove();_invDropDiscard(name);}});/* #429: a close discards pending marks, loudly */

  if(document.getElementById("npc-export-btn")){document.getElementById("npc-export-btn").addEventListener("click",function(){_showCharExportOptions(sheet);});}
  /* #161: companion pull writes the charSheet; portraitOffset is then mirrored onto wsNpc —
     its canonical home (§19) — or the stale wsNpc copy would win on every display read. */
  if(document.getElementById("npc-libupd-btn")){document.getElementById("npc-libupd-btn").addEventListener("click",function(){showLibraryUpdateModal(sheet,function(){
    if(wsNpc&&sheet.portraitOffset)wsNpc.portraitOffset=JSON.parse(JSON.stringify(sheet.portraitOffset));
    saveAll();showNpcSheet(name);
  });});}
  /* #428: the whole-sheet pull — the adopter swaps wsNpc.charSheet, so the sheet is re-read by name, never from the stale closure */
  if(document.getElementById("npc-librep-btn")){document.getElementById("npc-librep-btn").addEventListener("click",function(){showLibraryReplaceModal(sheet,function(){showNpcSheet(name);});});}
  csWireToggles(modal);
  if(wsNpc)csWireVoice(sheet||wsNpc);
  if(sheet)csWireTextEdits(modal,sheet);/* owner 2026-12-14: a companion with a sheet; #878 */

  // ── PC/NPC toggle (TODO #1 P1, D1/D8) ─────────────────────────────────────
  if(document.getElementById("npc-tog-pc")){
    document.getElementById("npc-tog-pc").addEventListener("click",function(){
      if(wsNpc.isPC)return;
      wsNpc.isPC=true;if(worldState.mpEnded)worldState.mpEnded=null;/* D12: re-entering multiplayer cancels the exit reinforcement — the third-person override takes back over */saveAll();
      showToast("★ "+name+" is now a PLAYER character — "+playerCount()+" players in the party",4000);
      modal.remove();showNpcSheet(name);
    });
    document.getElementById("npc-tog-npc").addEventListener("click",function(){
      if(!wsNpc.isPC)return;
      var demote=function(){var _wasMulti=playerCount()>1;wsNpc.isPC=false;if(worldState.activePC===name)delete worldState.activePC;/* P2: a demoted PC can't keep the spotlight — deliberate clear (the accessor's loud heal is the backstop) */if(_wasMulti&&playerCount()<=1&&worldState.character.isPC!==false)worldState.mpEnded={turn:worldState.turn||0};/* D12 exit: the sessionLog is full of third-person narration — arm the 2-turn second-person reinforcement (the recentSwitch pattern). Hero-is-PC guard: in the all-NPC/D2 corner "you = hero" would be wrong */saveAll();if(typeof syncUI==="function")syncUI();/* P2: repaint — the HUD may have been showing this PC */showToast(name+" is a companion again — the GM plays them",4000);modal.remove();showNpcSheet(name);};
      // D2 guard here too: if the hero is demoted, this companion can be the LAST PC
      if(playerCount()<=1)_confirmLastPcDemote(demote);else demote();
    });
  }
  // ── Spotlight pick (TODO #1 P2, D6/D7) ────────────────────────────────────
  if(document.getElementById("npc-spot-btn")){
    document.getElementById("npc-spot-btn").addEventListener("click",function(){
      if(!setActivePC(name)){showToast("⚠ "+name+" can't take the spotlight (not a living PC party member)");return;}
      saveAll();if(typeof syncUI==="function")syncUI();
      showToast("☀ "+name+" has the spotlight — HUD and panels now show them",4000);
      modal.remove();showNpcSheet(name);
    });
  }

  // ── Play as this character ────────────────────────────────────────────────
  if(document.getElementById("npc-hall-btn"))document.getElementById("npc-hall-btn").addEventListener("click",function(){if(typeof showHallLineModal==="function")showHallLineModal(name);});/* #6 G5 */
  if(document.getElementById("npc-play-btn")){
    document.getElementById("npc-play-btn").addEventListener("click",function(){
      /* #14: converted to the shell — id "switch-confirm" is NEW (the legacy div was
         anonymous; it sat under a full-screen overlay so a duplicate could never stack) */
      var confirm=modalShell("switch-confirm",
        "<div style='font-size:16px;color:var(--t0);margin-bottom:8px;font-weight:bold;'>Switch character?</div>"
        +"<div style='font-size:13px;color:var(--t2);margin-bottom:24px;'>"+escHtml(name)+" will take the lead. "+escHtml(worldState.character.name)+" becomes a companion.</div>"
        +"<div style='display:flex;gap:10px;justify-content:center;'>"
        +"<button id='sw-ok' style='padding:10px 28px;font-size:13px;font-family:var(--font);background:var(--acc);color:var(--on-acc);border:none;border-radius:var(--r);cursor:pointer;font-weight:bold;'>Switch</button>"
        +"<button id='sw-cancel' style='padding:10px 20px;font-size:13px;font-family:var(--font);background:none;border:1px solid var(--brd2);color:var(--t2);border-radius:var(--r);cursor:pointer;'>Cancel</button>"
        +"</div>",
        {z:500,maxWidth:360,boxPad:"28px 24px",boxExtra:"text-align:center;",wireClose:false});
      document.getElementById("sw-ok").addEventListener("click",function(){confirm.remove();modal.remove();_switchPlayerCharacter(name);});
      document.getElementById("sw-cancel").addEventListener("click",function(){confirm.remove();});
    });
  }
  // ── Generate (first-time only; Regenerate dropped 2026-07-21) ─────────────
  if(document.getElementById("npc-gen-sheet")){
    document.getElementById("npc-gen-sheet").addEventListener("click",function(){
      /* the button only renders when there is NO sheet — nothing to lose, no confirm */
      modal.remove();generateNpcSheet(name,function(){showNpcSheet(name);});
    });
  }
  // ── Part ways (remove from party) ─────────────────────────────────────────
  if(document.getElementById("npc-part-btn")){
    document.getElementById("npc-part-btn").addEventListener("click",function(){
      /* #14: converted to the shell — id "partways-confirm" is NEW (legacy div was anonymous) */
      var pc=modalShell("partways-confirm",
        "<div style='font-size:16px;color:var(--t0);margin-bottom:8px;font-weight:bold;'>Part ways with "+escHtml(name)+"?</div>"
        +"<div style='font-size:13px;color:var(--t2);margin-bottom:24px;'>They leave the party and become an ordinary NPC. You can recruit them again later, and a party slot frees up.</div>"
        +"<div style='display:flex;gap:10px;justify-content:center;'>"
        +"<button id='pw-ok' style='padding:10px 24px;font-size:13px;font-family:var(--font);background:var(--dng);color:var(--on-dng);border:none;border-radius:var(--r);cursor:pointer;font-weight:bold;'>Part ways</button>"
        +"<button id='pw-cancel' style='padding:10px 20px;font-size:13px;font-family:var(--font);background:none;border:1px solid var(--brd2);color:var(--t2);border-radius:var(--r);cursor:pointer;'>Cancel</button>"
        +"</div>",
        {z:500,maxWidth:360,boxPad:"28px 24px",boxExtra:"text-align:center;",wireClose:false});
      document.getElementById("pw-ok").addEventListener("click",function(){pc.remove();modal.remove();partWaysWithCompanion(name);});
      document.getElementById("pw-cancel").addEventListener("click",function(){pc.remove();});
    });
  }

  // ── Portrait (every NPC — #453) ─────────────────────────────────────────
  if(document.getElementById("npc-avatar-btn")){/* #453: every NPC, not only the party */
    // Offset is stored per-companion (mirrored onto charSheet so it survives a swap-to-PC).
    // Without dedicated get/setOffset the portrait modal would fall back to the PLAYER's
    // offset — editing a companion's framing would silently rewrite the player's.
    function npcGetOff(){return sheetOffsetGet(wsNpc,wsNpc.charSheet);}/* E60 fallback now lives in the shared accessor (UA22) */
    function npcSetOff(x,y,zoom){wsNpc.portraitOffset={x:x,y:y,zoom:zoom};if(wsNpc.charSheet)wsNpc.charSheet.portraitOffset=wsNpc.portraitOffset;saveAll();}
    function wireNpcAvatarDrag(){var img=document.getElementById("npc-portrait-img");if(img)wirePortraitDrag(img,npcGetOff,npcSetOff);}
    function refreshNpcAvatar(){
      var av=document.getElementById("npc-avatar-btn");if(!av)return;
      var _fv=npcFormView(wsNpc),port=_fv.portrait;
      av.innerHTML=(port?"<img id='npc-portrait-img' src='"+safeImgSrc(port)+"' alt='"+escHtml(name)+"' style='width:100%;height:100%;object-fit:cover;display:block;'>":initials)+npcFormStandInHtml(_fv)+"<div class='cs-avatar-overlay'>&#129718;</div>";
      wireNpcAvatarDrag();
    }
    wireNpcAvatarDrag(); // apply saved offset on initial render
    // Use charSheet as portrait subject if available — richer prompt
    var npcSubject=sheet||{name:name,gender:"NB",age:"",ancestry:"",cls:"",archetypeNm:null,appear:"",mark:"",inventory:[]};
    var npcPortOpts={
      getPortrait:function(){return npcPortrait(wsNpc);},
      setPortrait:function(url){if(npcPortraitWrite(wsNpc,url,"NPC portrait editor"))saveAll();},/* mark dirty on removal too (E28) */
      getOffset:npcGetOff,
      setOffset:npcSetOff,
      subject:npcSubject,
      // npcSubject is a THROWAWAY literal when this NPC has no charSheet (see its declaration),
      // so the old `c.appear=desc` wrote the description into an object that was discarded the
      // moment the modal closed — a silent total loss. Route the write to the real home, and when
      // there is no home say so instead of pretending: without a charSheet nothing would ever
      // READ an appearance anyway (the sheet renders it from charSheet, and doRender pulls party
      // descriptions from charSheet too), so a "successful" write would be a second silent lie.
      setAppearance:function(text){
        if(!wsNpc.charSheet){
          showToast("No character sheet for "+name+" yet — use ✦ Generate Character Sheet first, then the appearance has somewhere to live.",6000);
          return false;
        }
        wsNpc.charSheet.appear=text;saveAll();
        return true;
      },
      // Repaint on CLOSE, not per write (v1.461): the portrait modal covers this sheet at a
      // higher z-index, so a mid-flow rebuild is invisible AND would tear down the modal's own
      // parent while the user is still working in it. One rebuild on the way out shows every
      // edit — appearance, portrait, framing.
      refreshSheet:function(){
        var _m=document.getElementById("npc-modal");if(_m){_m.remove();showNpcSheet(name);}
      }
    };
    document.getElementById("npc-avatar-btn").addEventListener("click",function(){var img=document.getElementById("npc-portrait-img");if(img&&img._wasDragged&&img._wasDragged())return;
      if(npcPortraitEditorHeld(wsNpc)){showToast(name+"\u2019s portrait can be edited while they are in their true form.");return;}/* #743 (review 2026-11-14): the editor reads and writes slot 1, the TRUE portrait — opening it on an alternate or unstated form showed the true face */
      showPortraitModal(refreshNpcAvatar,npcPortOpts);});
  }
}
function _switchPlayerCharacter(name){
  if(typeof busy!=="undefined"&&busy){showToast("Finish the current turn first.");return;}// audit E23 — a mid-flight swap mis-targets the response's tags and drops the handoff message
  /* #6 (phase A): the swap itself is the pure swapPlayerCharacter (game.js) — this is the DOM shell. The kind decides
     where the old hero goes and whether a GM handoff turn follows; a village demotion writes the sheet back to the library. */
  var r=swapPlayerCharacter(name);
  if(!r||!r.ok){showToast((r&&r.reason)||"Switch failed.");return;}
  // The swap re-homes portraits (PC<->companion) WITHOUT calling a portrait setter, so the dirty flag stays false and
  // the separate /portrait upload would be skipped mid-session (_portraitSyncedOnce). Mark dirty so the next sync
  // re-uploads {portrait: new PC, npcPortraits: {old PC: ...}}.
  if(typeof storageAdapter!=="undefined"&&storageAdapter.markPortraitDirty)storageAdapter.markPortraitDirty();
  saveAll();syncUI();initAbilities();initSpells();
  showToast("Now playing as "+name+".");
  /* #427 (owner ruling 2026-09-21): a demoted hero is NOT written back to the library — the library is upstream; the player's manual saves are the only roads in (sync.md §24). */
  if(!r.handoff)return;/* the village swap is free — the encounter rides the kind's switch-POV block on the next player turn */
  var newChar=worldState.character;
  // Forceful, explicit control-reassignment directive — sent silently (it's out-of-character, not a player action).
  // The old handoff ("steps into the lead") read as narrative flavor and never told the GM that the second-person
  // referent had changed.
  var handoff="[CONTROL SWITCH — out-of-character instruction, NOT a player action] The player now controls "+r.to+". From this moment on, the player character IS "+r.to+": every second-person reference ('you', 'your') means "+r.to+", a "+(newChar.subraceNm?newChar.subraceNm+" ":"")+(newChar.ancestry||"")+" "+(newChar.cls||"")+". "+r.from+" is now a non-player companion travelling with the party — refer to "+r.from+" in the THIRD person by name, never as 'you'. The earlier story was told with "+r.from+" as the player; that has changed. Give ONE brief in-world beat acknowledging "+r.to+" taking the lead, then continue the scene from "+r.to+"'s eyes.";
  sendAction(handoff,{silent:true});
}
// Read-only character-sheet viewer — renders any character object (e.g. a library snapshot)
// using the same cs-* styling as showCharSheet, with none of the live-game editing wiring.
// opts.onImport, if supplied, adds an Import button to the header.
function showReadOnlyCharSheet(c,opts){
  if(!c)return;
  opts=opts||{};
  var initials=csInitials(c.name||"?");
  var hdr=csHeroHeader(c);
  var importBtn=opts.onImport?"<button id='ro-cs-import' style='font-size:11px;font-family:var(--font);padding:4px 12px;border:none;border-radius:var(--r);background:var(--acc);color:var(--on-acc);font-weight:bold;cursor:pointer;'>Import</button>":"";
  var modal=modalShell("ro-cs-modal",/* #14 */
    "<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;'><span style='font-size:11px;color:var(--t2);font-style:italic;'>Character library snapshot &middot; read-only</span><div style='display:flex;gap:8px;align-items:center;'>"+importBtn+"<button id='ro-cs-x' style='background:none;border:none;color:var(--t2);font-size:24px;cursor:pointer;padding:0 4px;line-height:1;'>&#215;</button></div></div>"
    +"<div class='cs-hero'>"
    +"<div style='position:relative;flex-shrink:0;'>"
    +"<div class='cs-avatar'>"+(c.portrait?"<img src='"+safeImgSrc(c.portrait)+"' alt='"+escHtml(c.name||"")+"' style='width:100%;height:100%;object-fit:cover;display:block;'>":initials)+"</div>"
    +"</div>"
    +"<div class='cs-hero-info'>"
    +"<div class='cs-hero-name'>"+escHtml(c.name||"—")+"</div>"
    +"<div class='cs-hero-cls'>"+hdr.clsLine+"</div>"
    +"<div class='cs-hero-sub'>"+hdr.genderLbl+(c.age?" · "+escHtml(c.age):"")+(c.deity?" · "+escHtml(c.deity):"")+"</div>"/* H5: the live sheet escaped these, the preview did not */
    +"<div style='margin-top:8px;font-size:13px;'>"
    +"<span style='color:var(--acc)'>Lv "+hdr.lvl+"</span>"
    +" &nbsp;·&nbsp; "+vitalSpanHtml("hp",c.hp,c.maxHp,"HP")/* #352c: a dash for an unknown value, the readout's hue otherwise */
    +(manaMax(c)>0?" &nbsp;·&nbsp; "+vitalSpanHtml("mp",manaCur(c),manaMax(c),"MP"):"")
    +" &nbsp;·&nbsp; <span style='color:var(--gold)'>"+fmtCoin(c.coin||0)+"</span>"
    +" &nbsp;·&nbsp; <span style='color:var(--t2)'>"+escHtml(c.actualAlignment||c.statedAlignment||"Neutral")+"</span>"/* H5: the read-only sheet */
    +"</div>"
    +"<div class='cs-xp-wrap'>"
    +"<div class='cs-xp-lbl'><span>"+hdr.xpm.lbl+"</span><span>"+hdr.xpm.tail+"</span></div>"
    +"<div class='cs-xp-bar'><div class='cs-xp-fill' style='width:"+hdr.xpm.pct+"%;'></div></div>"
    +"</div>"
    +"</div></div>"
    +csSheetSections(c,null,true),
    {z:420,align:"flex-start",overlayExtra:"overflow-y:auto;-webkit-overflow-scrolling:touch;",maxWidth:560,boxExtra:"margin:20px 0 40px;",closeId:"ro-cs-x",outside:true});
  if(opts.onImport){document.getElementById("ro-cs-import").addEventListener("click",function(){modal.remove();opts.onImport();});}
  csWireToggles(modal);
}
