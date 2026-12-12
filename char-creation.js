function buildDots(){
  var el=document.getElementById("stepdots");if(!el)return;
  var lvlEl=document.getElementById("rv-start-level");
  var needPerks=lvlEl&&parseInt(lvlEl.value)>=3;
  var total=needPerks?7:6;
  var reached=cs.reached||cs.step;
  var h="",i,link;for(i=1;i<=total;i++){link=i!==cs.step&&i<=reached;h+='<div class="dot '+(i<cs.step?"done":i===cs.step?"active":i<=reached?"ahead":"")+'"'+(link?' data-step="'+i+'" title="'+(i<cs.step?"Back to ":"Ahead to ")+wizardStepName(i)+'"':"")+'></div>';}/* #378: a finished step is a link back to it (roll another character from step 1); #705: a step the player has reached is a link ahead to it too — back to Attributes to rethink an alignment, then ahead to Finishing Touches by the same bar (wizardJump runs the checks between) */
  el.innerHTML=h;
}
/* #705: a step's name for the bar's tooltip, read from its heading — "Back to Campaign DNA", "Ahead to Finishing Touches" */
function wizardStepName(i){var h=document.querySelector?document.querySelector("#step"+i+" h2"):null;return h&&h.textContent?h.textContent:"step "+i;}
function buildDnaStep(){
  var ts=document.getElementById("tone-sel"),as=document.getElementById("author-sel");
  if(!ts||!as)return;
  if(!ts.options.length){
    var i;for(i=0;i<TONES.length;i++){var ot=document.createElement("option");ot.value=TONES[i].id;ot.textContent=TONES[i].nm;ts.appendChild(ot);}
    ts.addEventListener("change",function(){cs.tone=ts.value;var cw=document.getElementById("tone-cw");if(cw)cw.style.display=cs.tone==="custom"?"block":"none";_syncDnaBlurb();});
  }
  if(cs.author==null)cs.author=(typeof proseAuthor==="string")?proseAuthor:"";/* #641: unset until the first render, then the device default (Spare & Mythic for a new player) — the picker's own choice stands afterwards */
  if(!as.options.length){
    var vList=(typeof visibleAuthors==="function")?visibleAuthors(AUTHORS,cs.author):AUTHORS,j;
    for(j=0;j<vList.length;j++){var oa=document.createElement("option");oa.value=vList[j].id;oa.textContent=vList[j].nm;as.appendChild(oa);}
    as.addEventListener("change",function(){cs.author=as.value;_syncDnaBlurb();});
  }
  if(!cs.tone)cs.tone="swords";
  ts.value=cs.tone;
  as.value=cs.author||"";
  var cw=document.getElementById("tone-cw");
  if(cw)cw.style.display=cs.tone==="custom"?"block":"none";
  _syncDnaBlurb();
}
function _syncDnaBlurb(){
  var pv=document.getElementById("tone-prev");if(!pv)return;
  var parts=[],ti,ai;
  if(cs.tone&&cs.tone!=="custom"){for(ti=0;ti<TONES.length;ti++){if(TONES[ti].id===cs.tone){parts.push("Magic: "+TONES[ti].mg+" · Violence: "+TONES[ti].vi);break;}}}
  if(cs.author){for(ai=0;ai<AUTHORS.length;ai++){if(AUTHORS[ai].id===cs.author&&AUTHORS[ai].blurb){parts.push(AUTHORS[ai].nm+": "+AUTHORS[ai].blurb);break;}}}
  pv.textContent=parts.join(" | ");
}
function buildAncGrid(){var el=document.getElementById("anc-grid");if(!el)return;var h="",i;for(i=0;i<ANCS.length;i++){var a=ANCS[i];h+='<div class="sc'+(cs.ancestry===a.id?" sel":"")+'" onclick="pickAnc('+i+')"><div class="nm">'+a.nm+'</div><div class="sb">'+a.bonus+'</div></div>';}el.innerHTML=h;}
function pickAnc(idx){cs.ancestry=ANCS[idx].id;cs.fp=[];cs.subrace=null;cs.heritageVariant=null;showAncDetail(cs.ancestry);}
function showAncDetail(ancId){
  var i,a=null;for(i=0;i<ANCS.length;i++){if(ANCS[i].id===ancId){a=ANCS[i];break;}}if(!a)return;
  var gw=document.getElementById("anc-grid-wrap"),det=document.getElementById("anc-detail");if(gw)gw.style.display="none";if(det)det.style.display="block";
  var body=document.getElementById("anc-detail-body");if(!body)return;
  var isFlexRace=(a.fc>0),tHtml="",ti;
  if(a.traits){for(ti=0;ti<a.traits.length;ti++){var tr=a.traits[ti],di=tr.indexOf(" -- ");var bold=di>=0?tr.slice(0,di):tr,rest=di>=0?tr.slice(di+4):"";tHtml+='<div class="trbox"><span class="trb">'+bold+'</span>'+(rest?'<span class="trr"> -- '+rest+'</span>':"")+'</div>';}}
  var srHtml='<div class="slab">'+(ancId==="halfblood"?"Heritage":"Subrace")+'</div>',si2;
  if(a.subraces){for(si2=0;si2<a.subraces.length;si2++){var sr=a.subraces[si2];var isSel=cs.subrace===sr.id;var lgBadge="";if(isSel&&cs.heritageVariant&&sr.lineages){var lgi;for(lgi=0;lgi<sr.lineages.length;lgi++){if(sr.lineages[lgi].id===cs.heritageVariant){lgBadge='<div style="font-size:10px;color:var(--acc);margin-top:4px;text-transform:uppercase;letter-spacing:.07em;">'+sr.lineages[lgi].nm+' lineage ✓</div>';break;}}}var chevron=sr.lineages&&sr.lineages.length?'<span style="font-size:10px;color:var(--t2);margin-left:6px;">▾</span>':"";var srGrants=racialCapsHtml(sr.racial_caps);/* #628: the grants the data carries, derived — never a hand-written list; #706: each grant opens its card */srHtml+='<div class="sc sr-c'+(isSel?" sel":"")+'" onclick="pickSub('+si2+')"><div class="nm" style="margin-bottom:2px;">'+sr.nm+chevron+'</div><div style="font-size:12px;color:var(--t1);line-height:1.5;">'+sr.desc+'</div>'+(srGrants?'<div class="sr-grants" style="font-size:11px;color:var(--acc);margin-top:4px;line-height:1.4;">'+srGrants+'</div>':"")+lgBadge+'</div>';}}
  body.innerHTML='<div style="font-size:18px;color:var(--acc);margin-bottom:4px;">'+a.nm+'</div><div style="font-size:12px;color:var(--t2);margin-bottom:10px;">'+a.bonus+'</div><div style="font-size:13px;color:var(--t1);line-height:1.7;margin-bottom:16px;">'+a.desc+'</div><div class="slab">Racial Traits</div>'+tHtml+srHtml;
  var fw=document.getElementById("flex-wrap");if(isFlexRace){if(fw)fw.style.display="block";buildFlexPick();}else{if(fw)fw.style.display="none";}
}
function pickSub(idx){var i,a=null;for(i=0;i<ANCS.length;i++){if(ANCS[i].id===cs.ancestry){a=ANCS[i];break;}}if(!a||!a.subraces||idx>=a.subraces.length)return;var sr=a.subraces[idx];if(sr.lineages&&sr.lineages.length){cs.subrace=sr.id;cs.heritageVariant=null;showLineagePopup(sr);return;}cs.subrace=sr.id;cs.heritageVariant=null;showAncDetail(cs.ancestry);buildStatGrid();}
function pickHeritageVariant(varId){cs.heritageVariant=varId;closeLineagePopup();showAncDetail(cs.ancestry);buildStatGrid();}
function showLineagePopup(sr){
  var pop=document.getElementById("lineage-popup");if(!pop)return;
  document.getElementById("lp-title").textContent=sr.nm;
  var cards="",i;for(i=0;i<sr.lineages.length;i++){var lg=sr.lineages[i],lgGrants=racialCapsHtml(lg.racial_caps);/* #628; #706: each grant opens its card */cards+='<div class="sc sr-c" onclick="pickHeritageVariant(\''+lg.id+'\')" style="text-align:left;padding:12px 14px;margin-bottom:8px;cursor:pointer;"><div class="nm" style="margin-bottom:3px;">'+lg.nm+' lineage</div><div style="font-size:12px;color:var(--t1);line-height:1.5;">'+lg.desc+'</div>'+(lgGrants?'<div class="sr-grants" style="font-size:11px;color:var(--acc);margin-top:4px;line-height:1.4;">'+lgGrants+'</div>':"")+'</div>';}
  document.getElementById("lp-cards").innerHTML=cards;
  pop.style.display="flex";
}
function closeLineagePopup(){var pop=document.getElementById("lineage-popup");if(pop)pop.style.display="none";}
function hideAncDetail(){var gw=document.getElementById("anc-grid-wrap"),det=document.getElementById("anc-detail"),fw=document.getElementById("flex-wrap");if(gw)gw.style.display="block";if(det)det.style.display="none";if(fw)fw.style.display="none";buildAncGrid();}
function buildFlexPick(){var i,a=null;for(i=0;i<ANCS.length;i++){if(ANCS[i].id===cs.ancestry){a=ANCS[i];break;}}if(!a||a.fc===0)return;var lim=a.fc,lbl=document.getElementById("flex-lbl");if(lbl)lbl.textContent="Choose "+lim+" stat"+(lim>1?"s":"")+" for +1 ("+cs.fp.length+"/"+lim+"):";var fg=document.getElementById("flex-grid");if(!fg)return;var h="",si;for(si=0;si<STATS.length;si++){var s=STATS[si],isSel=cs.fp.indexOf(s)>=0,isFull=!isSel&&cs.fp.length>=lim;h+='<div class="fp'+(isSel?" sel":"")+(isFull?" dis":"")+'" onclick="pickFlex(\''+s+'\')">'+s+'</div>';}fg.innerHTML=h;}
function pickFlex(s){var i,a=null;for(i=0;i<ANCS.length;i++){if(ANCS[i].id===cs.ancestry){a=ANCS[i];break;}}if(!a)return;var idx=cs.fp.indexOf(s);if(idx>=0)cs.fp.splice(idx,1);else if(cs.fp.length<a.fc)cs.fp.push(s);buildFlexPick();buildStatGrid();}
function buildClsGrid(){var el=document.getElementById("cls-grid");if(!el)return;var h="",i,defs=classDefs();/* #72 C6 ① */var esc=typeof escHtml==="function"?escHtml:function(s){return s;};/* #192: custom class text is FILE-AUTHORED data — never raw into innerHTML (#22) */for(i=0;i<defs.length;i++){var c=defs[i];if(typeof classAvailable==="function"&&!classAvailable(c.id))continue;/* #192: the curated roster hides unlisted classes; onclick keeps the ORIGINAL classDefs index */h+='<div class="sc'+(cs.cls===c.id?" sel":"")+'" onclick="pickCls('+i+')"><div class="nm">'+esc(c.id)+'</div><div class="sb">'+esc(c.desc)+'</div><div class="sb">d'+c.hd+' HP &middot; '+esc(c.prime)+'</div></div>';}el.innerHTML=h;}
function pickCls(idx){var def=classDefs()[idx];/* #72 C6 ① */cs.cls=def.id;
  // Re-map already-rolled stats onto the new class's STAT_PRIORITY (audit E57) — keeps the rolled
  // numbers (no re-roll fishing) but re-prioritizes them, so switching class after rolling can't
  // leave a Sorcerer with INT as a dump stat. Point-buy mode (cs.rolled false) is untouched.
  if(cs.rolled){var _vals=STATS.map(function(s){return cs.bs[s];}).sort(function(a,b){return b-a;});var _prio=(classDef(cs.cls)||{}).statPriority||STATS,_vi;for(_vi=0;_vi<_prio.length;_vi++)cs.bs[_prio[_vi]]=_vals[_vi];}/* C6 ② */
  buildClsGrid();var gp=document.getElementById("gear-prev");if(!gp)return;var archs=(classDef(def.id)||{}).archetypes||[];/* C6 ② */var archNames=[],ai;for(ai=0;ai<archs.length;ai++)archNames.push(archs[ai].nm);gp.innerHTML='<span style="color:var(--t2);font-size:11px;">STARTING GEAR</span><br>'+def.gear+'<br><span style="font-size:11px;color:var(--t2);">Prime: '+def.prime+'</span>'+(archNames.length?'<br><span style="font-size:11px;color:var(--t2);">Specializations: '+archNames.join(", ")+'</span>':"");}
function buildStatGrid(){var fs=getFin();var i,a=null;for(i=0;i<ANCS.length;i++){if(ANCS[i].id===cs.ancestry){a=ANCS[i];break;}}var bst=[];if(a){if(a.fc>0)bst=cs.fp.slice();else{var keys=Object.keys(a.stats);for(i=0;i<keys.length;i++)bst.push(keys[i]);}}var has=cs.rolled||cs.statMode==="pb";var el=document.getElementById("stat-grid");if(!el)return;var h="",si;for(si=0;si<STATS.length;si++){var s=STATS[si],base=cs.bs[s],fin=fs[s],bon=fin-base,ib=bst.indexOf(s)>=0;h+='<div class="sbox'+(ib?" bst":"")+'"><div class="sn">'+s+'</div><div class="sv">'+(has?base:"--")+'</div><div class="sf">'+(has&&bon>0?fin+" (+"+bon+")":"&nbsp;")+'</div><div class="sm">'+(has?smod(fin):"")+'</div></div>';}el.innerHTML=h;}
function rollAllStats(){var rolls=[],i;for(i=0;i<6;i++)rolls.push(r4d6());rolls.sort(function(a,b){return b-a;});var prio=(classDef(cs.cls)||{}).statPriority||STATS;/* C6 ② */for(i=0;i<prio.length;i++)cs.bs[prio[i]]=rolls[i];cs.rolled=true;buildStatGrid();}
function setStatMode(m){cs.statMode=m;cs.rolled=false;if(m==="pb"){var i;for(i=0;i<STATS.length;i++)cs.bs[STATS[i]]=8;}document.getElementById("mode-roll").className=m==="roll"?"active":"";document.getElementById("mode-pb").className=m==="pb"?"active":"";document.getElementById("roll-sec").style.display=m==="roll"?"block":"none";document.getElementById("pb-sec").style.display=m==="pb"?"block":"none";if(m==="pb")buildPBCtrls();buildStatGrid();}
function buildPBCtrls(){var fs=getFin(),el=document.getElementById("pb-ctrls");if(!el)return;var h="",i;for(i=0;i<STATS.length;i++){var s=STATS[i],v=cs.bs[s],fv=fs[s],bon=fv-v;h+='<div class="pb-row"><span class="pn">'+s+'</span><input type="range" min="8" max="15" value="'+v+'" onchange="pbChange(this,\''+s+'\')"/><span class="pv">'+v+'</span><span class="pf">'+(bon>0?"->"+fv:"")+'</span></div>';}el.innerHTML=h;var rem=PBM-pbSp(),el2=document.getElementById("pb-rem");if(el2){el2.textContent=rem;el2.style.color=rem<5?"#c04040":"inherit";}}
function pbChange(sl,s){var val=parseInt(sl.value),prev=PBC[cs.bs[s]]||0,next=PBC[val]||0;if(pbSp()-prev+next>PBM){sl.value=cs.bs[s];return;}cs.bs[s]=val;buildPBCtrls();buildStatGrid();}
function syncStartLevelLabels(){
  var lvlEl=document.getElementById("rv-start-level");if(!lvlEl||!lvlEl.options)return;
  var curve=classXpLevels(),i,o,lv,xp,note;
  for(i=0;i<lvlEl.options.length;i++){
    o=lvlEl.options[i];lv=parseInt(o.value,10);if(!lv||lv<2||lv>curve.length)continue;
    xp=curve[lv-1];note=lv===3?", archetype":(STAT_BUMP_LEVELS.indexOf(lv)>=0?", stat bump":"");
    o.textContent="Level "+lv+" ("+xp+" XP"+note+")";
  }
}
function rvSyncXp(){
  syncStartLevelLabels();
  var lvlEl=document.getElementById("rv-start-level");
  var xpEl=document.getElementById("rv-start-xp");
  var hintEl=document.getElementById("rv-xp-hint");
  if(!lvlEl||!xpEl)return;
  var lvl=parseInt(lvlEl.value)||1;
  var floor=classXpLevels()[lvl-1]||0;
  // Preserve an in-band typed value instead of always resetting to the floor (audit E56) — this
  // fires on every name keystroke via buildReview, which used to wipe a tester's XP override.
  var cap=lvl<classXpLevels().length?classXpLevels()[lvl]-1:Infinity,cur=parseInt(xpEl.value);/* C6 ②: band caps follow the 1-20 curve */
  xpEl.value=(!isNaN(cur)&&cur>=floor&&cur<=cap)?cur:floor;
  xpEl.min=floor;
  if(hintEl)hintEl.textContent="Floor for level "+lvl+": "+floor+" XP"+(lvl<classXpLevels().length?" | Next level at: "+classXpLevels()[lvl]+" XP":"");
  var goBtn=document.getElementById("rv-go");
  if(goBtn)goBtn.textContent=lvl>=3?"Assign level perks":"Begin your journey";
  buildDots();
}
function buildFinishingTouches(){
  var ap=document.getElementById("char-appear"),bs=document.getElementById("char-backstory");
  if(ap&&cs.appear&&!ap.value)ap.value=cs.appear;
  if(bs&&cs.backstory&&!bs.value)bs.value=cs.backstory;
  /* #353: trait / flaw / motivation ride the wizard again — the GM reads all three (identity line,
     skeleton rules, Party Histories) and companions get theirs generated, so the hero gets parity.
     Optional: blank stays null, exactly what confirmChar used to hard-code. */
  ["trait","flaw","motivation"].forEach(function(k){var el=document.getElementById("char-"+k);if(el&&cs[k]&&!el.value)el.value=cs[k];});
  var prev=document.getElementById("ft-portrait-preview");
  if(prev)refreshFtPortrait();
  buildWizardVoice();/* #629: the character's voices, the sheet's own control */
}
function refreshFtPortrait(){
  var prev=document.getElementById("ft-portrait-preview");if(!prev)return;
  var derive=document.getElementById("ft-derive");
  if(cs.portrait){
    prev.innerHTML="<img id='ft-portrait-img' src='"+safeImgSrc(cs.portrait)+"' style='width:100%;height:100%;object-fit:cover;display:block;cursor:grab;'/>";
    if(derive)derive.style.display="block";
    var img=document.getElementById("ft-portrait-img");
    if(img){
      wirePortraitDrag(img,
        function(){return cs.portraitOffset||{x:0.5,y:0.5,zoom:1};},
        function(x,y,zoom){cs.portraitOffset={x:x,y:y,zoom:zoom};}
      );
    }
  }else{
    prev.innerHTML="<span style='font-size:11px;color:var(--t2);'>No portrait</span>";
    if(derive)derive.style.display="none";
  }
}
async function ftRenderPortrait(statusEl){/* #380: the review page's quill calls this with its own status line; step 5 passes nothing */
  var status=statusEl||document.getElementById("ft-portrait-status");
  if(!falAvailable()){status.innerHTML="<span style='color:var(--red);'>Sign in, or add a fal.ai key via File &#9656; Render Options…</span>";return;}
  if(busy){status.innerHTML="<span style='color:var(--t2);'>Game is busy — try again in a moment.</span>";return;}
  // #160: prompt construction lives in the ONE shared builder beside generatePortraitImage
  // (ui-portrait.js — loads AFTER this file, but this runs on user action long after all
  // scripts have loaded; call-time resolution, the same UA21 ② argument as the fetch below).
  // cs rides through with the live appearance field folded in; cs.ancestry stays the ANCS
  // id — the builder resolves it to the display name in its one lookup.
  var ap=document.getElementById("char-appear");
  var req=buildPortraitPromptRequest(Object.assign({},cs,{appear:ap&&ap.value.trim()?ap.value.trim():""}),{});
  var _pt=elapsedTicker(status,"Writing portrait prompt…");/* #353/#356: THE elapsed ticker */
  busy=true;
  try{
    var prompt=await callGM(req.promptReq,req.sys,600);
    _pt.set("Generating portrait…");
    // UA21 ②: shared fal.ai fetch lives in ui-portrait.js — which loads AFTER this file in
    // index.html, but ftRenderPortrait only runs on user action (wizard step 5) long after
    // all scripts have loaded, so the call-time reference is safe.
    var imgUrl=await generatePortraitImage(prompt,null);
    var resp=await fetch(imgUrl);if(resp.ok===false)throw new Error("the image could not be fetched (HTTP "+resp.status+")");/* audit 2026-11-19, C6 */var blob=await resp.blob();
    var reader=new FileReader();
    reader.onload=function(e){
      compressPortrait(e.target.result,function(compressed){
        if(!compressed){status.innerHTML="<span style='color:var(--red);'>The generated picture could not be read as an image.</span>";return;}
        cs.portrait=compressed;refreshFtPortrait();
        if(cs.step===6&&typeof buildReview==="function"){buildReview();status=document.getElementById(status.id)||status;}/* #380: the review card re-renders with the new portrait; its status line is re-found after the rebuild */
        status.innerHTML="<span style='color:var(--grn);'>Portrait generated in "+_pt.seconds()+"s.</span>";
      });
    };
    reader.readAsDataURL(blob);
  }catch(err){
    status.innerHTML="<span style='color:var(--red);'>"+escHtml(err.message)+"</span>";/* provider/network error text is untrusted — escape (review 2026-08-01) */
  }
  _pt.stop();
  busy=false;
}
async function ftDeriveAppearance(){
  var status=document.getElementById("ft-portrait-status");
  if(!cs.portrait){status.innerHTML="<span style='color:var(--red);'>No portrait to read.</span>";return;}
  if(busy){status.innerHTML="<span style='color:var(--t2);'>Game is busy — try again in a moment.</span>";return;}
  var _dt=elapsedTicker(status,"Reading the portrait…");/* #356 */
  busy=true;
  try{
    var desc=await describePortraitImage(cs.portrait,cs.name);_dt.stop();
    if(desc){
      var ap=document.getElementById("char-appear");
      if(ap)ap.value=desc;
      cs.appear=desc;
      status.innerHTML="<span style='color:var(--grn);'>Appearance derived from portrait.</span>";
    }else{
      status.innerHTML="<span style='color:var(--red);'>Empty description returned.</span>";
    }
  }catch(err){_dt.stop();
    status.innerHTML="<span style='color:var(--red);'>"+escHtml(err.message||"Failed")+"</span>";
  }
  busy=false;
}
function buildReview(){
  var el=document.getElementById("rv-card");if(!el)return;
  var _sl=document.getElementById("rv-start-loc");if(_sl&&!_sl.options.length){var _si;for(_si=0;_si<START_LOCATIONS.length;_si++){var _o=document.createElement("option");_o.value=START_LOCATIONS[_si].loc;_o.textContent=START_LOCATIONS[_si].label;_sl.appendChild(_o);}}/* #354: the picker is GENERATED from the table */
  // Imported character path — show as-is summary, no re-roll
  if(pendingImportChar){
    var ch=pendingImportChar,nameEl=document.getElementById("char-name");
    var dispName=nameEl&&nameEl.value.trim()?nameEl.value.trim():ch.name;
    var init2=csInitials(dispName);/* #15③: canonical (helpers.js) */
    var avHtml2=ch.portrait?'<div class="rv-av" style="overflow:hidden;"><img src="'+safeImgSrc(ch.portrait)+'" style="width:100%;height:100%;object-fit:cover;display:block;"/></div>':'<div class="rv-av">'+init2+'</div>';
    var fs2=ch.stats||{};
    el.innerHTML='<div class="rv-head">'+avHtml2+'<div><div class="rv-nm">'+(dispName?escHtml(dispName):'<span style="color:var(--t2)">Enter a name below</span>')+'</div>'/* imported-file name (#22/UA18) */
      +'<div class="rv-sub">'+escHtml((ch.subraceNm||ch.subrace||ch.ancestry||"")+" "+(ch.cls||""))+" &middot; Lv"+escHtml(String(ch.level||1))+" &middot; "/* audit 2026-11-19, H2: an imported file's fields */+genderLabel(ch.gender)+'</div></div></div>'
      +'<div class="rsgd">'+STATS.map(function(s){return'<div class="rsb"><div class="rn">'+s+'</div><div class="rv2">'+escHtml(String(fs2[s]||"—"))+'</div><div class="rm">'+(fs2[s]?smod(fs2[s]):"")+'</div></div>';}).join("")+'</div>'
      +'<div class="rv-2c"><div class="rv-row"><span class="rk">Max HP</span><span class="rv">'+escHtml(String(ch.maxHp||ch.hp||0))+'</span></div><div class="rv-row"><span class="rk">Gold</span><span class="rv">'+fmtCoin(ch.coin||0)+'</span></div><div class="rv-row"><span class="rk">Level</span><span class="rv">'+escHtml(String(ch.level||1))+'</span></div><div class="rv-row"><span class="rk">XP</span><span class="rv">'+escHtml(String(ch.xp||0))+'</span></div></div>'
      +(ch.appear?'<div class="desc-pre">"'+escHtml(ch.appear)+'"</div>':"")
      +'<div style="font-size:11px;color:var(--t2);margin-top:8px;text-align:center;">Importing at level '+(ch.level||1)+" — no re-roll.</div>";
    var cnInp2=document.getElementById("rv-camp-name");if(cnInp2){if(pendingBlueprint&&pendingBlueprint.name){var _ibpNms=[dispName];var _ibpci;for(_ibpci=0;_ibpci<pendingCompanions.length;_ibpci++)_ibpNms.push(pendingCompanions[_ibpci].name);cnInp2.value=pendingBlueprint.name+" ("+_ibpNms.join(", ")+")"}else if(!cnInp2.value)cnInp2.value=dispName;}
    _rvSyncBlueprintLocation();/* the blueprint dictates the start for an imported hero too */
    if(typeof _renderCompanionSlots==="function")_renderCompanionSlots();
    return;
  }
  var i,cls=classDef(cs.cls),anc=null;/* #72 C6 ① */for(i=0;i<ANCS.length;i++){if(ANCS[i].id===cs.ancestry){anc=ANCS[i];break;}}
  var fs=getFin(),hp=getMHP();if(!rvGoldRolled){rvGold=15+droll(10);rvGoldRolled=true;}
  var _nmEl=document.getElementById("char-name"),dispNm=(_nmEl&&_nmEl.value.trim())||cs.name||"";/* #353: the live field wins — it sits BELOW the card and fills it as you type */
  var init=csInitials(dispNm);/* #15③: canonical (helpers.js) */
  var subnm=getSubNm();
  var alignEl=document.getElementById("char-alignment"),statedAlign=alignEl?alignEl.value:"Chaotic Neutral";
  var genderLbl=genderLabel(cs.gender);/* #11③: shared mapping */
  var avHtml='<div class="rv-avwrap">'+(cs.portrait?'<div class="rv-av" style="overflow:hidden;"><img src="'+safeImgSrc(cs.portrait)+'" style="width:100%;height:100%;object-fit:cover;display:block;"/></div>':'<div class="rv-av">'+init+'</div>')+'<button type="button" class="rv-quill" id="rv-portrait-btn" title="'+(cs.portrait?"Render a new portrait":"Render a portrait")+'">\u270E</button></div>';/* #380: the quill renders in place — no trip back to step 5 */
  el.innerHTML='<div class="rv-head">'+avHtml+'<div><div class="rv-nm">'+(dispNm?escHtml(dispNm):'<span style="color:var(--t2)">Enter a name below</span>')+'</div><div class="rv-sub">'+(subnm||(anc?anc.nm:"?"))+" "+(cs.cls||"?")+" &middot; "+cs.age+" &middot; "+genderLbl+'</div><div class="rv-portrait-status" id="rv-portrait-status"></div></div></div>'/* user-typed name (#22/UA18) */
    +'<div class="rsgd">'+STATS.map(function(s){return'<div class="rsb"><div class="rn">'+s+'</div><div class="rv2">'+fs[s]+'</div><div class="rm">'+smod(fs[s])+'</div></div>';}).join("")+'</div>'
    +'<div class="rv-2c"><div class="rv-row"><span class="rk">Max HP</span><span class="rv">'+hp+'</span></div><div class="rv-row"><span class="rk">Gold</span><span class="rv">'+rvGold+' gp</span></div><div class="rv-row"><span class="rk">Prime</span><span class="rv">'+(cls?cls.prime:"?")+'</span></div><div class="rv-row"><span class="rk">Hit die</span><span class="rv">'+(cls?"d"+cls.hd:"?")+'</span></div></div>'
    +(cs.appear?'<div class="desc-pre">"'+escHtml(cs.appear)+'"</div>':"")
    +(["trait","flaw","motivation"].filter(function(k){return cs[k];}).map(function(k){return '<div class="rv-row"><span class="rk">'+k.charAt(0).toUpperCase()+k.slice(1)+'</span><span class="rv" style="font-weight:normal;">'+escHtml(cs[k])+'</span></div>';}).join(""))/* #353 */
    +'<div class="rv-row"><span class="rk">Alignment</span><span class="rv" style="font-weight:normal;">'+statedAlign+'</span></div>'
    +(DEITY_CENTRIC.indexOf(cs.cls)>=0&&document.getElementById("char-deity")&&document.getElementById("char-deity").value.trim()?'<div class="rv-row"><span class="rk">Deity</span><span class="rv" style="font-weight:normal;">'+document.getElementById("char-deity").value.trim()+'</span></div>':"")
    +'<div><div class="rk" style="margin-bottom:6px;">Starting gear</div><div class="tags">'+(cls?cls.gear:"").split(", ").map(function(g){return'<span class="tag">'+g+'</span>';}).join("")+'</div></div>';
  var lvlSel=document.getElementById("rv-start-level"),goBtn=document.getElementById("rv-go");
  if(lvlSel&&goBtn)goBtn.textContent=parseInt(lvlSel.value)>=3?"Assign level perks":"Begin your journey";
  // Pre-fill campaign name with character name if not yet set
  var cnInp=document.getElementById("rv-camp-name");if(cnInp&&!cnInp.value)cnInp.value=dispNm;
  // Blueprint overrides: campaign name and starting location (the location half is _rvSyncBlueprintLocation, shared with the import branch above)
  if(pendingBlueprint){
    if(cnInp&&pendingBlueprint.name){var _bpNms=[dispNm||cs.name];var _bpci;for(_bpci=0;_bpci<pendingCompanions.length;_bpci++)_bpNms.push(pendingCompanions[_bpci].name);cnInp.value=pendingBlueprint.name+(_bpNms[0]?" ("+_bpNms.join(", ")+")":"");}
    _rvSyncBlueprintLocation();
  }else{
    _rvSyncBlueprintLocation();
  }
  rvSyncXp();
  if(typeof _renderCompanionSlots==="function")_renderCompanionSlots();
}
function getDefaultDeity(){
  var cls=cs.cls;if(!cls||DEITY_CENTRIC.indexOf(cls)<0)return"";
  var alignEl=document.getElementById("char-alignment");
  var align=alignEl?alignEl.value:"True Neutral";
  var anc=cs.ancestry||"",sub=cs.subrace||"",evil=align.indexOf("Evil")>=0;
  /* #362: ancestry defaults from cultural pantheons only (owner ruling 2026-09-07) */
  if(anc==="elf"&&cls!=="Paladin")return"Artemis, Lady of the Moonlit Hunt";
  if(anc==="dwarf")return"Hephaestus, Lord of the Forge";
  if(anc==="gnome"&&cls!=="Paladin")return"Thoth, God of Knowledge and the Written Word";
  if(anc==="halfblood"){
    if(sub==="half_elven"&&!evil)return"Selene, Goddess of the Moon";
    if(sub==="half_orcish"&&evil)return"Ares, God of Slaughter and War";
    if(sub==="half_infernal"&&evil)return"Set, God of Tyranny and the Desert Storm";
    if(sub==="half_fey")return"Danu, Mother of the Fair Folk";
    if(sub==="half_hollow")return"The Morrígan, Mistress of Fate and Crows";
    if(sub==="half_draconic")return evil?"Tiamat, the Primordial Sea-Dragon":"Quetzalcoatl, the Feathered Serpent";
  }
  return(DEITY_MAP[cls]&&DEITY_MAP[cls][align])||"Unknown";
}
function buildStep6Deity(){
  var wrap=document.getElementById("deity-wrap");if(!wrap)return;
  var isDeity=DEITY_CENTRIC.indexOf(cs.cls)>=0;
  wrap.style.display=isDeity?"block":"none";
  var inp=document.getElementById("char-deity");
  if(!isDeity){
    // Clear a deity auto-filled during an earlier Cleric/Paladin/Druid visit (audit E39) — otherwise
    // the hidden value survives a class switch and confirmChar stores it on a non-deity character.
    if(inp)inp.value="";cs.deityEdited=false;return;
  }
  if(inp&&!cs.deityEdited){inp.value=getDefaultDeity();}
}
/* #705: THE ONE table of what each wizard step requires before the next. An entry reads the step's fields into cs, writes
   the step's warning line and answers whether the step is complete. The Next buttons (ui-boot.js) and the progress bar's
   jump ahead (wizardJump) both go through it, so a jump can never skip a check a button would make. A step = an entry;
   Review (6) has no next. */
function wizardRefuse(n,msg){var w=document.getElementById("s"+n+"-warn");if(w)w.textContent=msg;return false;}
function wizardAccept(n){var w=document.getElementById("s"+n+"-warn");if(w)w.textContent="";return true;}
var WIZARD_STEP_COMMIT={
  1:function(){if(cs.tone==="custom"){var t=document.getElementById("tone-ct");if(!t||!t.value.trim())return wizardRefuse(1,"Describe your custom tone.");}return wizardAccept(1);},
  2:function(){cs.gender=document.getElementById("char-gender").value;cs.age=document.getElementById("char-age").value;if(!cs.ancestry)return wizardRefuse(2,"Choose an ancestry.");if(!cs.subrace)return wizardRefuse(2,"Choose a subrace.");var i,a=null;for(i=0;i<ANCS.length;i++){if(ANCS[i].id===cs.ancestry){a=ANCS[i];break;}}if(cs.ancestry==="halfblood"&&cs.subrace&&a&&a.subraces){var selH=null,hk2;for(hk2=0;hk2<a.subraces.length;hk2++){if(a.subraces[hk2].id===cs.subrace){selH=a.subraces[hk2];break;}}if(selH&&selH.lineages&&selH.lineages.length&&!cs.heritageVariant)return wizardRefuse(2,"Choose a "+selH.nm+" lineage.");}if(a&&a.fc>0&&cs.fp.length<a.fc)return wizardRefuse(2,"Choose "+a.fc+" stat bonuses.");return wizardAccept(2);},
  3:function(){if(!cs.cls)return wizardRefuse(3,"Choose a class.");return wizardAccept(3);},
  4:function(){if(!cs.rolled&&cs.statMode==="roll")return wizardRefuse(4,"Roll your stats first.");return wizardAccept(4);},
  5:function(){cs.appear=document.getElementById("char-appear").value.trim();cs.backstory=document.getElementById("char-backstory").value.trim();["trait","flaw","motivation"].forEach(function(k){var el=document.getElementById("char-"+k);cs[k]=el?el.value.trim():"";});/* #353 */return wizardAccept(5);}
};
function wizardCommit(n){var f=WIZARD_STEP_COMMIT[n];return f?f():true;}
/* #705: the progress bar's jump. Back is free, as the Back buttons are. Ahead runs every step from the current one up to
   the target through the table in order — exactly what pressing Next through them would check — and stops at the first
   step that is not complete, landing there with its warning shown. */
function wizardJump(n){
  var s;if(!(n>=1)||n===cs.step)return;
  if(n<cs.step){goStep(n);return;}
  for(s=cs.step;s<n;s++){if(!wizardCommit(s)){if(s!==cs.step)goStep(s);return;}}
  goStep(n);
}
function goStep(n){
  document.getElementById("step"+cs.step).classList.remove("active");cs.step=n;if(n>(cs.reached||0))cs.reached=n;/* #705 */document.getElementById("step"+n).classList.add("active");buildDots();
  if(n===1)buildDnaStep();
  if(n===2){if(cs.ancestry){showAncDetail(cs.ancestry);}else{var gw=document.getElementById("anc-grid-wrap"),det=document.getElementById("anc-detail");if(gw)gw.style.display="block";if(det)det.style.display="none";buildAncGrid();}}
  if(n===3)buildClsGrid();if(n===4){buildStatGrid();if(cs.statMode==="pb")buildPBCtrls();buildStep6Deity();}if(n===5)buildFinishingTouches();if(n===6)buildReview();window.scrollTo(0,0);
}
/* THE ONE reader of the campaign's start (owner ruling 2026-09-14: a blueprint ALWAYS dictates the starting location).
   With a blueprint that names one: its location, no preset hour (the kind's own opening sets the sky and the clock).
   Otherwise the picker: a preset (with its #354 opening hour) or the custom text. Both the fresh path and the
   library-import path of confirmChar read here — the v1.114 import branch used to read the picker regardless. */
function wizardStartLocation(){
  if(typeof pendingBlueprint!=="undefined"&&pendingBlueprint&&pendingBlueprint.startingLocation)return {loc:pendingBlueprint.startingLocation,hour:null,fixed:true};
  var locEl=document.getElementById("rv-start-loc"),loc=locEl?locEl.value:"The Crossroads of Ashenveil";
  if(loc==="custom"){var custEl=document.getElementById("rv-start-loc-text");loc=custEl&&custEl.value.trim()?custEl.value.trim():"A place of your choosing";}
  var se=(typeof startLocationEntry==="function")?startLocationEntry(loc):null;
  return {loc:loc,hour:(se&&typeof se.hour==="number")?se.hour:null,fixed:false};
}
/* The review step's location field, for BOTH the fresh and the import branches: a blueprint that fixes the start hides
   the picker and shows the fixed place; otherwise the picker shows. The import branch returned early without this until
   2026-09-14 (the owner saw the Crossroads offered to a village hero). */
function _rvSyncBlueprintLocation(){
  var locField=document.getElementById("rv-loc-field"),locFixed=document.getElementById("rv-loc-fixed");
  var bpLoc=(typeof pendingBlueprint!=="undefined"&&pendingBlueprint)?pendingBlueprint.startingLocation:null;
  if(bpLoc){
    if(locField)locField.style.display="none";
    if(locFixed){locFixed.style.display="block";var sp=locFixed.querySelector("span");if(sp)sp.textContent=bpLoc;}
  }else{
    if(locField)locField.style.display="block";
    if(locFixed)locFixed.style.display="none";
  }
}
function confirmChar(){
  /* audit 2026-11-19, X8: Begin while the review page's portrait is still being drawn. The render holds `busy` and clears
     it when it ends — in the middle of the skeleton generation Begin had started (so a second request could run beside it),
     and the portrait, landing on a character already built, was lost. Begin waits for the render. */
  if(typeof busy!=="undefined"&&busy){if(typeof showToast==="function")showToast("Something is still being generated — wait for it to finish, then begin.");return;}
  var nameEl=document.getElementById("char-name"),enteredName=nameEl?nameEl.value.trim():"";
  // Imported character path: skip normal build, just apply review-step fields and start game
  if(pendingImportChar){
    var ic=pendingImportChar;pendingImportChar=null;
    ic.name=enteredName||ic.name;
    var cn2El=document.getElementById("rv-camp-name"),campNm2=cn2El&&cn2El.value.trim()?cn2El.value.trim():ic.name;
    var _ws2=wizardStartLocation();/* owner ruling 2026-09-14: the blueprint ALWAYS dictates the start; the picker is for freeform campaigns only (the v1.114 import branch read the picker and took its opening hour) */
    ic._campName=campNm2;ic._startLoc=_ws2.loc;ic._startHour=_ws2.hour;
    if(!snapshotActiveCamp())return;/* B4: storage full — don't wipe the only local copy of the current campaign */
    store.del(WSK);store.del(SLK);store.del(MEM_KEY);
    var nid=newCampaignId();setActiveCampId(nid);
    campaignEpochBump();worldState=null;sessionLog=[];memory=blankMemory();
    document.getElementById("story-narrative").innerHTML="";document.getElementById("story-tabletalk").innerHTML="";
    /* #788: the Review level set above the character's own. The sheet is raised and the perk flow runs for what the
       new levels owe - the archetype when it has none, the stat bumps past the level it arrived at - and ends in
       startGame as a fresh high-level start does. A level left alone (or set lower) starts as before. */
    var _slI=document.getElementById("rv-start-level"),_wantL=_slI?parseInt(_slI.value,10)||0:0,_fromL=Math.max(1,parseInt(ic.level,10)||1);
    if(_wantL>_fromL){
      sheetRaiseLevel(ic,_wantL);
      var _xpI=document.getElementById("rv-start-xp"),_xl=classXpLevels(),_xf=_xl[_wantL-1]||0,_xc=_wantL<_xl.length?_xl[_wantL]-1:Infinity,_xv=_xpI?parseInt(_xpI.value,10):NaN;
      if(_xv>0)ic.xp=Math.min(Math.max(_xv,_xf),_xc);
      pendingChar=ic;pendingTone=getToneNm();pendingVoice=getToneVc();pendingAuthor=cs.author||"";pendingLoc=_ws2.loc;
      pendingBumpFloor=_fromL;pendingArchKept=!!ic.archetype;
      pendingPerkBase={stats:Object.assign({},ic.stats),abilLen:ic.abilities.length,maxHp:ic.maxHp,hp:ic.hp,conMod:Math.floor(((ic.stats.CON||10)-10)/2)};_cbApplied=[];
      showCreationArchetype();
      return;
    }
    startGame(ic,getToneNm(),getToneVc(),cs.author||"");
    return;
  }
  if(!enteredName){showToast("Enter a character name first.");return;}
  cs.name=enteredName;
  var i,cls=classDef(cs.cls),anc=null;/* #72 C6 ① */for(i=0;i<ANCS.length;i++){if(ANCS[i].id===cs.ancestry){anc=ANCS[i];break;}}
  var fs=getFin(),hp=getMHP(),subnm=getSubNm();
  var alignEl=document.getElementById("char-alignment"),statedAlign=alignEl?alignEl.value:"Chaotic Neutral";
  var slEl=document.getElementById("rv-start-level"),startLvl=slEl?parseInt(slEl.value)||1:1;
  // Clamp the starting-XP override into the level's band [floor, next-1] (audit E56) — an unclamped
  // value at/above the next threshold made the first in-play [XP:] jump multiple levels (now safe
  // via E1's loop, but the character should still start inside its own band).
  var xpEl=document.getElementById("rv-start-xp"),_xpFloor=classXpLevels()[startLvl-1]||0,_xpCap=startLvl<classXpLevels().length?classXpLevels()[startLvl]-1:Infinity;/* C6 ② */
  var startXp=xpEl?Math.min(Math.max(parseInt(xpEl.value)||0,_xpFloor),_xpCap):_xpFloor;
  var _wsF=wizardStartLocation(),startLoc=_wsF.loc;/* ONE reader for both the fresh and the import paths */
  var cnEl=document.getElementById("rv-camp-name"),campNameVal=cnEl&&cnEl.value.trim()?cnEl.value.trim():null;
  var deityEl=document.getElementById("char-deity");var charDeity=(DEITY_CENTRIC.indexOf(cs.cls)>=0&&deityEl&&deityEl.value.trim())?deityEl.value.trim():null;/* gate: only deity classes carry a deity (audit E39) */
  // Derive starting languages from ancestry and subrace
  var startLangs=["Common"];
  var ancLangMap={elf:"Elvish",dwarf:"Dwarvish",gnome:"Gnomish",cambion:"Infernal",hollow:"Umbral"};
  if(ancLangMap[cs.ancestry])startLangs.push(ancLangMap[cs.ancestry]);
  if(cs.ancestry==="halfblood"&&cs.subrace){var subLangMap={half_elven:"Elvish",half_orcish:"Orcish",half_draconic:"Draconic",half_infernal:"Infernal",half_fey:"Sylvan",half_gnomish:"Gnomish"};if(subLangMap[cs.subrace]&&startLangs.indexOf(subLangMap[cs.subrace])<0)startLangs.push(subLangMap[cs.subrace]);}
  var char={name:cs.name,gender:cs.gender||"M",age:cs.age,appear:cs.appear,mark:"",backstory:cs.backstory||"",ancestry:anc?anc.nm:"Unknown",subrace:cs.subrace,subraceNm:subnm,heritageVariant:cs.heritageVariant||null,cls:cs.cls,stats:fs,hp:hp,maxHp:hp,coin:rvGold*100,/* #598: rolled in gold, held in copper */inventory:startingGearList(cls?cls.gear:""),level:1,xp:0,abilities:[],spells:[],archetype:null,archetypeNm:null,statedAlignment:statedAlign,actualAlignment:statedAlign,alignLaw:alignSeedAxes(statedAlign).law,alignGood:alignSeedAxes(statedAlign).good,/* #139: axes seed FROM the label — 0,0 under a non-neutral label made the first shift snap the display toward True Neutral */deity:charDeity,trait:cs.trait||null,flaw:cs.flaw||null,motivation:cs.motivation||null,languages:startLangs.map(function(l){return{name:l,broken:false};}),skills:null,conditions:[],relationships:[],saveModifiers:[],portrait:cs.portrait||null,portraitOffset:cs.portraitOffset||null,storyBeats:[],coreMemories:[],partyMember:true};
  wizardVoiceCarry(cs,char);/* #629: the Finishing Touches voices ride onto the sheet; startGame's auto-cast fills only what stayed Automatic */
  char.xp=startXp; // apply the (clamped) starting XP at level 1 too — was silently dropped (audit E56)
  if(startLvl>1){char.level=startLvl;var hpB=0,si;for(si=2;si<=startLvl;si++){var hg=cls?(Math.ceil(cls.hd/2)+1+Math.floor((char.stats.CON-10)/2)):3;hpB+=Math.max(1,hg);}char.hp+=hpB;char.maxHp+=hpB;}
  // Racial capabilities — single-sourced in the capability bible (TODO #10). Resolve racial_caps from
  // ancestry, then the chosen subrace, then its lineage, against capabilityLookup: bible spells land in
  // char.spells (racial:true), bible abilities in char.abilities (ds pulled from the bible effect). A bare
  // string is a passive/at-will grant; {cap,use} adds a recharge to the display name. The subrace/lineage
  // still contributes ONE flavor "[Racial] X" identity ability. Mechanics live ONLY in the bible now.
  if(anc){
    var rsab=null,_lineage=null,rsj,rlk,_ci;
    if(anc.subraces&&cs.subrace){for(rsj=0;rsj<anc.subraces.length;rsj++){if(anc.subraces[rsj].id===cs.subrace){rsab=anc.subraces[rsj];break;}}}
    if(rsab&&cs.heritageVariant&&rsab.lineages){for(rlk=0;rlk<rsab.lineages.length;rlk++){if(rsab.lineages[rlk].id===cs.heritageVariant){_lineage=rsab.lineages[rlk];break;}}}
    if(rsab){var rlbl=cs.ancestry==="halfblood"?"[Racial] One parent trait":"[Racial] "+rsab.nm;char.abilities.push({nm:rlbl,ds:(_lineage?_lineage.desc:rsab.desc)||"",gained:0});}
    var _caps=[].concat(anc.racial_caps||[],(rsab&&rsab.racial_caps)||[],(_lineage&&_lineage.racial_caps)||[]),_seenCap={};
    // A broader innate sense supersedes the narrower one on the same character (Superior Darkvision > Darkvision).
    var _hasSuperior=false;for(_ci=0;_ci<_caps.length;_ci++){if(capBaseName(typeof _caps[_ci]==="string"?_caps[_ci]:_caps[_ci].cap)==="superior darkvision")_hasSuperior=true;}
    for(_ci=0;_ci<_caps.length;_ci++){
      var _it=typeof _caps[_ci]==="string"?{cap:_caps[_ci]}:_caps[_ci],_key=capBaseName(_it.cap);
      if(_seenCap[_key]||(_hasSuperior&&_key==="darkvision"))continue;_seenCap[_key]=1;
      var _e=(typeof capabilityLookup==="function")?capabilityLookup(_it.cap):null;if(!_e)continue;// unknown cap — the coverage-guard test blocks this shipping
      var _nm=racialCapName(_it);/* #628: the one naming rule — the cards list grants with it too */
      if(_e.kind==="spell")char.spells.push({nm:_nm,lvl:_e.tier||0,used:false,racial:true});
      else char.abilities.push({nm:_nm,ds:_e.effect||"",gained:0,racial:true});
    }
  }
  var clsAbs=(classDef(cs.cls)||{}).abilities||[],clsi;for(clsi=0;clsi<clsAbs.length;clsi++){char.abilities.push({nm:clsAbs[clsi].nm,ds:clsAbs[clsi].ds,gained:0});}/* C6 ② */
  // Level-band class features for a high-level start (audit E38). Previously these were added
  // ONLY in pickCreationArch (the level>=3 archetype path), so a level-2 start never received its
  // level-2 feature (Action Surge, Cunning Action, …) — and checkLevelUp only backfills features
  // for levels crossed AFTER creation, so the slot stayed permanently empty. Grant them here for
  // every startLvl>1 (level 1 has no features); pickCreationArch no longer adds them, so no double.
  if(startLvl>1){var _cfi,_cfF,_cfRows;for(_cfi=2;_cfi<=startLvl;_cfi++){_cfRows=classFeaturesAt(cs.cls,_cfi);for(_cfF=0;_cfF<_cfRows.length;_cfF++)char.abilities.push({nm:_cfRows[_cfF].nm,ds:_cfRows[_cfF].ds,gained:0});}}/* C6 ②: bible class rows, NAMED (archetype rows land at the archetype pick) */
  char._campName=campNameVal;
  pendingBumpFloor=0;pendingArchKept=false;/* #788: a character built here owes every bump and its archetype */
  if(startLvl>=3){pendingChar=char;pendingTone=getToneNm();pendingVoice=getToneVc();pendingAuthor=cs.author||"";pendingLoc=startLoc;
    // Snapshot for perk-flow Back (E2) + revert-safe CON→HP (E55): stats, abilities length, and the
    // pre-bump HP/CON-mod, so HP can be recomputed from base on every apply/revert.
    pendingPerkBase={stats:Object.assign({},char.stats),abilLen:char.abilities.length,maxHp:char.maxHp,hp:char.hp,conMod:Math.floor((char.stats.CON-10)/2)};_cbApplied=[];
    showCreationArchetype();}
  else{char._startLoc=startLoc;char._startHour=_wsF.hour;/* #354: the preset carries the opening hour — only when the picker chose the start */if(buildPendingSpellPool(char)){pendingChar=char;pendingTone=getToneNm();pendingVoice=getToneVc();pendingAuthor=cs.author||"";pendingLoc=startLoc;showCreationSpellPick();}else{startGame(char,getToneNm(),getToneVc(),cs.author||"");}}
}
function showCreationArchetype(){
  var c=pendingChar;if(!c)return;var ex=document.getElementById("creation-arch");if(ex)ex.remove();/* audit E14: remove a prior overlay by id, like the spell-pick and stat-bump siblings — two stacked #creation-arch nodes is the class showGame's sweep already had to clean up */
  var archs=(classDef(c.cls)||{}).archetypes||[];/* C6 ② */
  /* #192: an archetype-less custom class has no L3 milestone — skip straight to the bump/spell/
     start continuation (the same chain pickCreationArch runs) instead of rendering an
     un-closeable empty chooser. */
  if(!archs.length||pendingArchKept||c.level<3){/* #788: an import that arrived with its archetype, or was raised to level 2, has no pick to make */
    var _naB=statBumpsOwed(c.level,pendingBumpFloor);
    if(_naB>0){document.getElementById("char-screen").style.display="none";pendingBumps=_naB;currentBump=1;showCreationStatBump();}
    else if(buildPendingSpellPool(c)){showCreationSpellPick();}
    else{c._startLoc=pendingLoc;startGame(c,pendingTone,pendingVoice,pendingAuthor);}
    return;
  }
  document.getElementById("char-screen").style.display="none";
  var wrap=document.createElement("div");wrap.id="creation-arch";wrap.style.cssText="max-width:700px;margin:0 auto;padding:24px 20px;";
  var ch="",i;for(i=0;i<archs.length;i++){ch+="<div class='sc sr-c' id='arch-card-"+i+"' onclick='selectCreationArch("+i+")' style='text-align:left;padding:16px 18px;margin-bottom:10px;'><div class='nm' style='margin-bottom:6px;'>"+archs[i].nm+"</div><div style='font-size:12px;color:var(--t1);line-height:1.6;'>"+archs[i].desc+"</div></div>";}
  var featHtml="";/* C6 ②: preview reads the bible's named class rows */
  for(i=2;i<=c.level;i++){var _pf=classFeaturesAt(c.cls,i);if(!_pf.length)continue;var col=i===3?"var(--acc)":"var(--t0)";var bc=i===3?"var(--acc)":"var(--brd)";var _pfj,_pfTxt="";for(_pfj=0;_pfj<_pf.length;_pfj++)_pfTxt+=(_pfj?"<br>":"")+"<b>"+_pf[_pfj].nm+"</b> — "+_pf[_pfj].ds;featHtml+="<div style='padding:6px 10px;background:var(--bg2);border:1px solid "+bc+";border-radius:6px;margin-bottom:6px;'><span style='font-size:11px;font-weight:bold;color:"+col+";'>Lv"+i+"</span><span style='font-size:10px;color:var(--t2);display:block;margin-top:2px;'>"+_pfTxt+"</span></div>";}
  for(i=0;i<STAT_BUMP_LEVELS.length;i++){if(STAT_BUMP_LEVELS[i]<=c.level&&STAT_BUMP_LEVELS[i]>pendingBumpFloor)featHtml+="<div style='padding:6px 10px;background:var(--bg2);border:1px solid var(--brd);border-radius:6px;margin-bottom:6px;'><span style='font-size:11px;font-weight:bold;color:var(--t0);'>Lv"+STAT_BUMP_LEVELS[i]+": Stat bump</span><span style='font-size:10px;color:var(--t2);display:block;margin-top:2px;'>+2 to one or +1 to two. Max 20.</span></div>";}
  wrap.innerHTML="<div style='font-size:11px;text-transform:uppercase;letter-spacing:.12em;color:var(--acc);margin-bottom:6px;'>Starting level "+c.level+" -- required</div><h2 style='font-size:20px;color:var(--acc);margin-bottom:4px;'>Choose your archetype</h2><p style='font-size:13px;color:var(--t1);margin-bottom:20px;'>You are a <strong style='color:var(--t0);'>"+c.cls+"</strong>. At level 3, every "+c.cls.toLowerCase()+" commits to a path.</p>"+ch+(featHtml?"<div style='border:1px solid var(--brd);border-radius:10px;background:var(--bg1);padding:16px 18px;margin-top:20px;'><div style='font-size:11px;text-transform:uppercase;letter-spacing:.1em;color:var(--t2);margin-bottom:10px;'>Abilities at level "+c.level+"</div>"+featHtml+"</div>":"")+"<p id='arch-warn' style='font-size:12px;color:var(--dng);min-height:16px;margin-top:12px;'></p><button id='arch-confirm-btn' onclick='confirmCreationArch()' style='width:100%;margin-top:6px;padding:13px;font-size:15px;font-family:var(--font);background:var(--bg3);color:var(--t2);border:1px solid var(--brd);border-radius:var(--r);cursor:default;font-weight:bold;' disabled>Choose an archetype above</button>";
  document.body.appendChild(wrap);
  window._selectedArchIdx=-1;
}
function selectCreationArch(idx){
  var archs=(classDef(pendingChar.cls)||{}).archetypes||[],i;/* C6 ② */
  for(i=0;i<archs.length;i++){var el=document.getElementById("arch-card-"+i);if(el)el.classList.toggle("sel",i===idx);/* #794: the selected look is the .sc.sel rule (index.html), never an inline colour */}
  window._selectedArchIdx=idx;
  var btn=document.getElementById("arch-confirm-btn");
  if(btn){btn.disabled=false;btn.style.background="var(--acc)";btn.style.color="var(--on-acc)";btn.style.cursor="pointer";btn.textContent="Confirm: "+archs[idx].nm;}
  var w=document.getElementById("arch-warn");if(w)w.textContent="";
}
function confirmCreationArch(){
  if(window._selectedArchIdx<0){var w=document.getElementById("arch-warn");if(w)w.textContent="Choose an archetype first.";return;}
  pickCreationArch(window._selectedArchIdx);
}
// Restore the character to its pre-perk-flow snapshot (audit E2) — used by every Back path so
// re-picking an archetype or re-confirming a bump can't stack duplicate abilities or double stats.
function restorePerkBase(){
  if(!pendingPerkBase||!pendingChar)return;
  pendingChar.stats=Object.assign({},pendingPerkBase.stats);
  pendingChar.abilities=pendingChar.abilities.slice(0,pendingPerkBase.abilLen);
  syncPerkHp();
}
// Recompute max/current HP from the pre-bump snapshot + the CURRENT CON modifier (audit E55).
// A creation stat bump that raises CON's modifier retroactively adds HP for every level the
// character starts with (CON mod is in level 1's HP and each per-level roll); the old flow rolled
// HP with pre-bump CON and never revisited it, so a +2 CON bump on a high-level start added no HP.
// Computed from base, so it is idempotent and correct under any sequence of applies and Back-reverts.
function syncPerkHp(){
  if(!pendingPerkBase||!pendingChar)return;
  var c=pendingChar,cm=Math.floor(((c.stats.CON||10)-10)/2);
  var d=(cm-pendingPerkBase.conMod)*(c.level||1);
  c.maxHp=pendingPerkBase.maxHp+d;c.hp=pendingPerkBase.hp+d;
}
function pickCreationArch(idx){
  var c=pendingChar;if(!c)return;var archs=(classDef(c.cls)||{}).archetypes||[];if(idx>=archs.length)return;/* C6 ② */
  // Idempotent (E2): reset to the snapshot first, so re-entering the archetype screen (via Back)
  // and picking again — the same OR a different archetype — never leaves a stale archetype ability
  // or previously-applied stat bumps behind. Features were granted once in confirmChar (E38).
  restorePerkBase();_cbApplied=[];
  c.archetype=archs[idx].id;c.archetypeNm=archs[idx].nm;
  if(!c.abilities)c.abilities=[];c.abilities.push({nm:archs[idx].nm,ds:archs[idx].desc,gained:0});
  // C6 ②: a high-level start owes the archetype's rows up to its level (3/6/10…) — granted at the
  // pick, mirroring in-game pickArchetype. Idempotent under E2's restorePerkBase reset above.
  var _caLv,_caF;for(_caLv=3;_caLv<=c.level;_caLv++){var _caRows=archFeaturesAt(c.cls,c.archetype,_caLv);for(_caF=0;_caF<_caRows.length;_caF++)c.abilities.push({nm:_caRows[_caF].nm,ds:_caRows[_caF].ds,gained:0});}
  var wrap=document.getElementById("creation-arch"),i;if(wrap)wrap.remove();
  var bumpsNeeded=statBumpsOwed(c.level,pendingBumpFloor);/* #788: an import owes only the bumps past the level it arrived at */
  if(bumpsNeeded>0){pendingBumps=bumpsNeeded;currentBump=1;showCreationStatBump();}
  else if(buildPendingSpellPool(c)){showCreationSpellPick();}
  else{c._startLoc=pendingLoc;startGame(c,pendingTone,pendingVoice,pendingAuthor);}
}
function buildPendingSpellPool(c){
  var src=SPELLS[c.cls]||(c.archetype?ARCH_SPELLS[c.archetype]:null);
  if(!src)return false;
  if(pendingBumpFloor>0&&(c.spells||[]).some(function(s){return s&&!s.racial;}))return false;/* #788: an imported caster keeps the spells it arrived with - the starting pick is for a sheet that has none */
  var maxSlot=c.level>=5?3:c.level>=3?2:1,sl;
  pendingSpellPool={};
  // Count racial spells already on the character — each grants +1 pick in that tier
  pendingRacialBonus={};
  var rs=c.spells||[];for(var ri=0;ri<rs.length;ri++){if(rs[ri].racial){var rk=rs[ri].lvl===0?"cantrips":String(rs[ri].lvl);pendingRacialBonus[rk]=(pendingRacialBonus[rk]||0)+1;}}
  if(src.cantrips&&src.cantrips.length)pendingSpellPool.cantrips=src.cantrips.map(function(nm){return{nm:nm,sel:false};});
  for(sl=1;sl<=maxSlot;sl++){if(src[sl]&&src[sl].length)pendingSpellPool[sl]=src[sl].map(function(nm){return{nm:nm,sel:false};});}
  return Object.keys(pendingSpellPool).length>0;
}
function showCreationSpellPick(){
  var c=pendingChar;if(!c)return;var ex=document.getElementById("creation-spells");if(ex)ex.remove();
  document.getElementById("char-screen").style.display="none";
  var tiers=["cantrips","1","2","3"].filter(function(t){return pendingSpellPool[t]&&pendingSpellPool[t].length;});
  if(!tiers.length){c._startLoc=pendingLoc;startGame(c,pendingTone,pendingVoice,pendingAuthor);return;}
  var wrap=document.createElement("div");wrap.id="creation-spells";wrap.style.cssText="max-width:600px;margin:0 auto;padding:24px 20px;";
  var html="<div style='font-size:11px;text-transform:uppercase;letter-spacing:.12em;color:var(--acc);margin-bottom:6px;'>Character creation</div><h2 style='font-size:20px;color:var(--acc);margin-bottom:4px;'>Choose your spells</h2><p style='font-size:13px;color:var(--t1);margin-bottom:20px;'>Select the spells "+c.name+" begins with.</p>";
  tiers.forEach(function(tier){
    var spells=pendingSpellPool[tier],base=SPELL_PICK_LIMITS[tier]||2,bonus=pendingRacialBonus[tier]||0,lim=base+bonus;
    var lbl=tier==="cantrips"?"Cantrips":"Level "+tier+" Spells";
    var hint=spells.length<=lim?"take all":"pick "+base+(bonus?"+"+bonus+" racial bonus":"");
    html+="<div style='margin-bottom:20px;'><div class='slab'>"+lbl+" <span style='font-size:9px;color:var(--t2);font-weight:normal;'>("+hint+")</span></div>";
    spells.forEach(function(sp,idx){
      var nm=sp.nm.indexOf("(")>=0?sp.nm.slice(0,sp.nm.indexOf("(")).trim():sp.nm;
      var ds=spellPickDesc(sp.nm)||(sp.nm.indexOf("(")>=0?sp.nm.slice(sp.nm.indexOf("(")+1).replace(")",""):"");/* #101: description from the bible; parenthetical only as fallback for pool entries with no canon */
      html+="<div id='spc-"+tier+"-"+idx+"' class='sc sr-c' onclick='toggleSpellPick(\""+tier+"\","+idx+")' style='text-align:left;padding:10px 14px;margin-bottom:6px;cursor:pointer;'><div class='nm' style='margin-bottom:2px;'>"+nm+"</div>"+(ds?"<div style='font-size:11px;color:var(--t1);'>"+ds+"</div>":"")+"</div>";
    });
    html+="</div>";
  });
  html+="<p id='sp-warn' style='font-size:12px;color:var(--dng);min-height:16px;margin-top:4px;'></p><button onclick='confirmCreationSpells()' style='width:100%;padding:13px;font-size:15px;font-family:var(--font);background:var(--acc);color:var(--on-acc);border:none;border-radius:var(--r);cursor:pointer;font-weight:bold;margin-top:4px;'>Confirm spells &rarr; Begin</button>";
  wrap.innerHTML=html;document.body.appendChild(wrap);
}
function toggleSpellPick(tier,idx){
  var sp=pendingSpellPool[tier];if(!sp)return;
  var lim=(SPELL_PICK_LIMITS[tier]||2)+(pendingRacialBonus[tier]||0);
  var cur=sp.filter(function(s){return s.sel;}).length;
  if(sp[idx].sel){sp[idx].sel=false;}
  else{if(cur>=lim){document.getElementById("sp-warn").textContent="Max "+lim+" for this tier.";return;}sp[idx].sel=true;}
  document.getElementById("sp-warn").textContent="";
  var card=document.getElementById("spc-"+tier+"-"+idx);
  if(card)card.classList.toggle("sel",!!sp[idx].sel);/* #794 */
}
function confirmCreationSpells(){
  var c=pendingChar;if(!c)return;
  var tiers=["cantrips","1","2","3"].filter(function(t){return pendingSpellPool[t]&&pendingSpellPool[t].length;}),ok=true;
  tiers.forEach(function(tier){
    var sp=pendingSpellPool[tier],lim=(SPELL_PICK_LIMITS[tier]||2)+(pendingRacialBonus[tier]||0),need=Math.min(lim,sp.length);
    if(sp.length<=lim){sp.forEach(function(s){s.sel=true;});}
    else if(sp.filter(function(s){return s.sel;}).length<need){if(ok){document.getElementById("sp-warn").textContent="Choose "+need+" "+(tier==="cantrips"?"cantrips":"level "+tier+" spells")+".";ok=false;}}
  });
  if(!ok)return;
  if(!c.spells)c.spells=[];
  tiers.forEach(function(tier){
    var lvl=tier==="cantrips"?0:parseInt(tier);
    pendingSpellPool[tier].forEach(function(s){if(s.sel)c.spells.push({nm:s.nm,lvl:lvl,used:false});});
  });
  var wrap=document.getElementById("creation-spells");if(wrap)wrap.remove();
  // 4th arg matters: a 3-arg call drops the Step-1 prose author and the campaign silently
  // inherits the device default — audit #1. Same fix in the stat-bump and no-tiers paths.
  c._startLoc=pendingLoc;startGame(c,pendingTone,pendingVoice,pendingAuthor);
}
function showCreationStatBump(){
  var c=pendingChar;if(!c)return;var ex=document.getElementById("creation-bump");if(ex)ex.remove();
  var wrap=document.createElement("div");wrap.id="creation-bump";wrap.style.cssText="max-width:500px;margin:40px auto;padding:24px 20px;";
  var rh="",i;for(i=0;i<STATS.length;i++){var s=STATS[i];rh+="<div style='display:flex;align-items:center;gap:10px;margin-bottom:10px;'><span style='width:36px;font-weight:bold;color:var(--t1);'>"+s+"</span><span style='width:32px;font-size:16px;font-weight:bold;' id='cb-cur-"+s+"'>"+c.stats[s]+"</span><button onclick=\"cbPick('"+s+"',1,this)\" style='padding:5px 14px;border:1px solid var(--brd);border-radius:4px;background:var(--bg2);color:var(--t0);cursor:pointer;font-family:var(--font);'>+1</button><button onclick=\"cbPick('"+s+"',2,this)\" style='padding:5px 14px;border:1px solid var(--brd);border-radius:4px;background:var(--bg2);color:var(--t0);cursor:pointer;font-family:var(--font);'>+2</button></div>";}
  wrap.innerHTML="<div style='font-size:11px;text-transform:uppercase;letter-spacing:.12em;color:var(--acc);margin-bottom:6px;'>Stat improvement "+currentBump+" of "+pendingBumps+"</div><h2 style='font-size:20px;color:var(--acc);margin-bottom:4px;'>Improve your stats</h2><p style='font-size:13px;color:var(--t2);margin-bottom:18px;'>+2 to one stat or +1 to two. Max 20.</p>"+rh+"<p id='cb-warn' style='font-size:12px;color:var(--dng);min-height:16px;'></p><div style='display:flex;gap:10px;'><button onclick='cbBack()' style='padding:10px 18px;font-family:var(--font);border:1px solid var(--brd);border-radius:var(--r);background:var(--bg1);color:var(--t0);cursor:pointer;'>Back</button><button onclick='cbConfirm()' style='flex:1;padding:12px;font-size:14px;font-family:var(--font);background:var(--acc);color:var(--on-acc);border:none;border-radius:var(--r);cursor:pointer;font-weight:bold;'>Confirm</button></div>";
  document.body.appendChild(wrap);window._cbPicks=[];
}
function cbPick(s,v,btn){
  var c=pendingChar,picks=window._cbPicks||[],pi;
  for(pi=0;pi<picks.length;pi++){if(picks[pi].s===s&&picks[pi].v===v){picks.splice(pi,1);window._cbPicks=picks;btn.style.borderColor="var(--brd)";btn.style.color="var(--t0)";document.getElementById("cb-cur-"+s).textContent=c.stats[s];document.getElementById("cb-cur-"+s).style.color="var(--t0)";document.getElementById("cb-warn").textContent="";return;}}
  if(c.stats[s]+v>20){document.getElementById("cb-warn").textContent=s+" at max.";return;}
  var total=0;for(pi=0;pi<picks.length;pi++)total+=picks[pi].v;if(total+v>2){document.getElementById("cb-warn").textContent="Max +2 total.";return;}
  if(v===2&&picks.length>0){document.getElementById("cb-warn").textContent="+2 = one stat only.";return;}
  if(v===1){for(pi=0;pi<picks.length;pi++){if(picks[pi].v===2){document.getElementById("cb-warn").textContent="Can't mix +2 and +1.";return;}}}
  for(pi=0;pi<picks.length;pi++){if(picks[pi].s===s){document.getElementById("cb-warn").textContent=s+" already picked.";return;}}
  picks.push({s:s,v:v});window._cbPicks=picks;document.getElementById("cb-warn").textContent="";btn.style.borderColor="var(--acc)";btn.style.color="var(--acc)";document.getElementById("cb-cur-"+s).textContent=c.stats[s]+v;document.getElementById("cb-cur-"+s).style.color="var(--acc)";
}
// ── AI character assist ───────────────────────────────────────────────────
function _csContext(opts){/* #378: opts.fresh — a FULL re-roll omits the current name/trait/flaw/motivation, or the model echoes them (three rolls, one name). #628: opts.omit names ONE field to leave out — the name ✦ omits the name, or the model keeps the given name and varies the surname */
  var fresh=!!(opts&&opts.fresh),omit=(opts&&opts.omit)||"",ctx="";
  var tone=cs.tone?TONES.filter(function(t){return t.id===cs.tone;})[0]:null;
  if(tone)ctx+="World tone: "+tone.nm+(tone.vc?" — "+tone.vc:"")+"\n";
  var anc=cs.ancestry?ANCS.filter(function(a){return a.id===cs.ancestry;})[0]:null;
  if(anc)ctx+="Ancestry: "+(getSubNm()||anc.nm)+"\n";/* cs.subraceNm is never set — use getSubNm() so subrace/lineage reaches the AI-assist context (audit E58) */
  var cls=classDef(cs.cls);/* #72 C6 ①: null input → null, same as the old guard */
  if(cls)ctx+="Class: "+cls.id+"\n";
  if(!fresh&&cs.name&&omit!=="name")ctx+="Name: "+cs.name+"\n";
  if(!fresh)["trait","flaw","motivation"].forEach(function(k){var el=document.getElementById("char-"+k),v=(el&&el.value.trim())||cs[k];if(v)ctx+=k.charAt(0).toUpperCase()+k.slice(1)+": "+v+"\n";});/* #353; #378 skipped on a fresh roll */
  if(cs.gender)ctx+="Gender: "+genderLabel(cs.gender)+"\n";
  if(cs.age)ctx+="Age: "+cs.age+"\n";
  return ctx;
}
async function aiSuggestField(fieldId,fieldLabel,btn,opts){
  if(btn){btn.classList.add("spinning");btn.disabled=true;}
  /* #628 (owner 2026-10-13, "clicked it eight times, only the surname changed"): a FRESH field asks for a new value with the
     current one EXCLUDED from the context and named as forbidden. The old prompt handed the model the name twice — "Name: X"
     in the context and "Current value (improve or replace): X" — so it improved the surname and kept the given name. */
  var fresh=!!(opts&&opts.fresh);
  var ctx=_csContext(fresh&&fieldId==="char-name"?{omit:"name"}:undefined);
  var el=document.getElementById(fieldId);
  var current=el?el.value.trim():"";
  var prompt="Generate a "+(fresh?"NEW ":"")+(fieldLabel)+" for a dark fantasy sword & sorcery RPG character."
    +(ctx?"\n\nCharacter so far:\n"+ctx:"")
    +(current?(fresh?"\n\nThe current "+fieldLabel+" is \""+current+"\" — do NOT reuse it, any part of it, or its given name; propose a different one.":"\n\nCurrent value (improve or replace): "+current):"")
    +"\n\nOutput ONLY the "+fieldLabel+" itself — no labels, no explanation, no quotes. 1-2 sentences max.";
  try{
    var result=await callGM(prompt,"You are a dark fantasy character creation assistant. Output ONLY the requested content, nothing else.",300);
    if(el)el.value=result.trim();
  }catch(e){if(typeof showToast==="function")showToast("Suggest failed: "+(e&&e.message?e.message:"unknown error"));}/* was a silent empty catch (audit E37) */
  if(btn){btn.classList.remove("spinning");btn.disabled=false;}
}
/* #354 (v1.837): ✦ Roll a random character — step 1's alternate start (owner ruling 2026-09-06: the
   old Review-step Randomise only wrote identity text; the front-of-wizard button rolls EVERYTHING and
   lands on Review, where every field is still editable and Back walks the steps). */
async function aiRandomHero(btn){
  if(btn)btn.disabled=true;
  var ts=document.getElementById("tone-sel");if(ts&&ts.value)cs.tone=ts.value;
  if(cs.tone==="custom"){var _ct=document.getElementById("tone-ct");if(!_ct||!_ct.value.trim()){cs.tone="swords";if(ts)ts.value="swords";}}
  var r=rollRandomHero();
  cs.ancestry=r.ancestry;cs.subrace=r.subrace;cs.heritageVariant=r.heritageVariant;cs.fp=r.fp;cs.cls=r.cls;
  cs.statMode="roll";cs.bs=r.bs;cs.rolled=true;cs.gender=r.gender;cs.age=r.age;cs.deityEdited=false;
  var g=document.getElementById("char-gender"),a=document.getElementById("char-age"),al=document.getElementById("char-alignment");
  if(g)g.value=r.gender;if(a)a.value=r.age;if(al)al.value=r.alignment;
  buildStep6Deity();/* divine classes get their default deity, others clear it (audit E39) */
  goStep(6);
  /* #481 G5: the model writes the hero's name and story on the Review step, where step 1's button is out of sight — so the
     wait is the loading modal, which counts seconds (#356) and holds the fields the reply is about to overwrite */
  var _done=(typeof showLoadingModal==="function")?showLoadingModal("Writing your hero…"):null;
  try{await aiRandomiseAll();}finally{if(_done)_done();if(btn)btn.disabled=false;}
}
async function aiRandomiseAll(){/* its one caller is aiRandomHero; the Review-step button it once spun is gone (#354) */
  var ctx=_csContext({fresh:true});/* #378 */
  var prompt="Generate a complete dark fantasy RPG character identity. Return ONLY valid JSON, no markdown:\n"
    +'{"name":"string","appear":"1-2 sentence physical description","backstory":"1-2 sentences of history","trait":"one line","flaw":"one line","motivation":"one line"}'
    +"\n\nContext:\n"+ctx;
  try{
    var raw=await callGM(prompt,"You are a dark fantasy character creation assistant. Output ONLY a single valid JSON object, no markdown, no commentary.",600);
    var c=JSON.parse(repairModelJson(raw));
    if(c.name&&document.getElementById("char-name"))document.getElementById("char-name").value=c.name;
    if(c.appear&&document.getElementById("char-appear"))document.getElementById("char-appear").value=c.appear;
    if(c.backstory&&document.getElementById("char-backstory"))document.getElementById("char-backstory").value=c.backstory;
    cs.name=c.name||cs.name;cs.appear=c.appear||cs.appear;cs.backstory=c.backstory||cs.backstory;
    ["trait","flaw","motivation"].forEach(function(k){if(c[k]){cs[k]=String(c[k]);var el=document.getElementById("char-"+k);if(el)el.value=cs[k];}});/* #353 */
    buildReview();
    showToast("Character generated — review and adjust below.");
  }catch(e){showToast("Generate failed: "+e.message);}
}
// Inject sparkle buttons next to field labels in step 2
function injectSparkleButtons(){
  var fields=[
    {id:"char-name",      label:"character name", fresh:true},/* #628: a name is rolled anew, never "improved" */
    {id:"char-appear",    label:"physical appearance"},
    {id:"char-backstory", label:"backstory"},
    {id:"char-trait",      label:"personality trait (one line)"},
    {id:"char-flaw",       label:"character flaw (one line)"},
    {id:"char-motivation", label:"driving motivation (one line)"}
  ];
  fields.forEach(function(f){
    var el=document.getElementById(f.id);if(!el)return;
    var lbl=el.parentNode.querySelector("label");if(!lbl||lbl.querySelector(".ai-spark"))return;
    var btn=document.createElement("button");
    btn.type="button";btn.className="ai-spark";btn.textContent="✦";btn.title="AI suggest";
    btn.addEventListener("click",function(){aiSuggestField(f.id,f.label,btn,{fresh:!!f.fresh});});
    lbl.appendChild(btn);
  });
}
/* #628 (owner 2026-10-13): a single-line Trait / Flaw / Motivation box is too small to read. A 🪶 plume beside each opens a
   large editor — the blueprint designer's ⤢ breakout, on the game's modalShell (focus contained, the opener restored on
   close). Save writes the text back to the box AND to cs through ONE function; Cancel, Esc or a click outside keeps both. */
var PLUME_FIELDS=[{id:"char-trait",key:"trait",label:"Trait"},{id:"char-flaw",key:"flaw",label:"Flaw"},{id:"char-motivation",key:"motivation",label:"Motivation"}];
function fieldEditorApply(f,text){var v=String(text||"").replace(/\s+/g," ").trim(),el=document.getElementById(f.id);if(el)el.value=v;cs[f.key]=v;return v;}
function showFieldEditorModal(f){
  var el=document.getElementById(f.id),cur=el?el.value:"";
  var btnStyle="padding:9px 14px;font-family:var(--font);font-size:12px;border-radius:var(--r);cursor:pointer;";
  var html="<div style='display:flex;align-items:center;gap:8px;margin-bottom:8px;'><span style='font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--acc);flex:1;'>"+escHtml(f.label)+"</span></div>"
    +"<textarea id='fe-ta' aria-label='"+escHtml(f.label)+"' style='width:100%;box-sizing:border-box;height:40vh;min-height:160px;resize:vertical;font-size:15px;line-height:1.6;font-family:var(--font);background:var(--bg2);color:var(--t0);border:1px solid var(--brd);border-radius:var(--r);padding:10px;'></textarea>"
    +"<div style='font-size:11px;color:var(--t2);margin:8px 0;'>One line on the sheet — the GM reads it every turn. Esc or Cancel keeps the old text.</div>"
    +"<div style='display:flex;gap:8px;justify-content:flex-end;'><button type='button' id='fe-cancel' style='"+btnStyle+"background:var(--bg3);border:1px solid var(--brd2);color:var(--t1);'>Cancel</button><button type='button' id='fe-save' style='"+btnStyle+"background:var(--acc);border:none;color:var(--on-acc);font-weight:bold;'>Save</button></div>";
  var modal=modalShell("field-editor-modal",html,{maxWidth:720,closeId:"fe-cancel",outside:true});
  var ta=modal.querySelector("#fe-ta");ta.value=cur;ta.focus();
  modal.querySelector("#fe-save").addEventListener("click",function(){fieldEditorApply(f,ta.value);modal.remove();});
  modal.addEventListener("keydown",function(ev){if(ev.key==="Escape"){ev.preventDefault();modal.remove();}});
  return modal;
}
function injectPlumeButtons(){
  PLUME_FIELDS.forEach(function(f){
    var el=document.getElementById(f.id);if(!el||(el.parentNode&&el.parentNode.querySelector(".plume-btn")))return;
    var row=document.createElement("div");row.style.cssText="display:flex;align-items:center;gap:6px;";
    el.parentNode.insertBefore(row,el);row.appendChild(el);el.style.flex="1";el.style.minWidth="0";
    var btn=document.createElement("button");btn.type="button";btn.className="plume-btn";btn.textContent="🪶";btn.title="Open a larger editor";btn.setAttribute("aria-label","Open a larger editor for "+f.label);
    btn.addEventListener("click",function(){showFieldEditorModal(f);});
    row.appendChild(btn);
  });
}
/* #629 (owner 2026-10-13): the Finishing Touches page offers the character's voices — the SAME control the character sheet
   shows (ui-character-voice.js), under the wizard's own id prefix, writing to the draft. confirmChar carries every field the
   control owns onto the new sheet (CharacterVoice.fields — never a hand list), and startGame's auto-cast fills only the slots
   that stayed Automatic. Rendered on every entry to the page, so a catalog loaded in Voice Settings meanwhile is offered, and
   a gender changed on the Identity page re-filters the lists. No control (no TTS on the page) hides the box. */
function buildWizardVoice(){
  var box=document.getElementById("ft-voice"),wrap=document.getElementById("ft-voice-box");if(!box)return;
  var h=(typeof CharacterVoice!=="undefined")?CharacterVoice.html(cs,{prefix:"ft-"}):"";
  box.innerHTML=h;if(wrap)wrap.style.display=h?"":"none";
  if(h)CharacterVoice.wire(cs,{prefix:"ft-"});
}
function wizardVoiceCarry(draft,char){
  var fields=(typeof CharacterVoice!=="undefined")?CharacterVoice.fields():[],i,v;
  for(i=0;i<fields.length;i++){v=draft[fields[i]];if(v!=null&&v!=="")char[fields[i]]=v;}
  return char;
}
function cbBack(){
  var wrap=document.getElementById("creation-bump");if(wrap)wrap.remove();
  if(currentBump>1){
    // Revert the previously-confirmed bump so re-confirming it applies cleanly (E2 — was a silent double).
    var last=_cbApplied.pop(),c=pendingChar,pi;if(last&&c)for(pi=0;pi<last.length;pi++)c.stats[last[pi].s]-=last[pi].v;
    syncPerkHp();currentBump--;showCreationStatBump();
  }else{
    restorePerkBase();_cbApplied=[];showCreationArchetype(); // back past bump 1 → clean archetype re-pick
  }
}
function cbConfirm(){var picks=window._cbPicks||[];var total=0,pi;for(pi=0;pi<picks.length;pi++)total+=picks[pi].v;if(total!==2){document.getElementById("cb-warn").textContent="Must spend exactly +2.";return;}var c=pendingChar;for(pi=0;pi<picks.length;pi++)c.stats[picks[pi].s]+=picks[pi].v;_cbApplied.push(picks.slice());syncPerkHp();/* record for Back-revert (E2) + retroactive CON HP (E55) */var wrap=document.getElementById("creation-bump");if(wrap)wrap.remove();currentBump++;if(currentBump<=pendingBumps){showCreationStatBump();}else if(buildPendingSpellPool(c)){showCreationSpellPick();}else{c._startLoc=pendingLoc;startGame(c,pendingTone,pendingVoice,pendingAuthor);}}
