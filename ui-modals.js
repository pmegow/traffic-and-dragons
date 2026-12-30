// ui-modals.js — settings & utility modals: narrative rules, font size, adult mode, legacy
// toggles, sync (world-state editor), render options, provider, usage, RAG, prose, quests.
// Split from ui.js at v1.324 per UI_SEAM_MAP.md (TODO #54 / UA17).
// ── #15①: shared radio-row picker (Render Options / Provider / Prose) ─────────
// One markup builder + one restyle-on-click loop for the dot+amber-row triplet that was
// hand-rolled ×3. items: array of objects with .id; labelFn(item, sel) returns the caller's
// label markup (the three modals' labels genuinely differ — plain span vs name+blurb block).
// opts: {align:"flex-start", dotTop:true} — Prose's two deviations from the shared skeleton.
// Markup is byte-identical to the three original inline builders (parity-pinned in
// dev/_tests_dedupB.js).
function radioRowsHTML(cls,items,selId,labelFn,opts){
  opts=opts||{};var h="",i;
  for(i=0;i<items.length;i++){var it=items[i],sel=(it.id===selId);
    h+="<div class='"+cls+"' data-id='"+it.id+"' style='display:flex;align-items:"+(opts.align||"center")+";gap:10px;padding:9px 12px;border-radius:var(--r);cursor:pointer;border:1px solid "+(sel?"var(--acc)":"var(--brd)")+";background:"+(sel?"rgba(184,147,90,.08)":"var(--bg2)")+";margin-bottom:6px;'>"
      +"<div style='width:13px;height:13px;border-radius:50%;border:2px solid "+(sel?"var(--acc)":"var(--brd2)")+";background:"+(sel?"var(--acc)":"transparent")+";flex-shrink:0;"+(opts.dotTop?"margin-top:2px;":"")+"'></div>"
      +labelFn(it,sel)
      +"</div>";
  }
  return h;
}
// labelSel: "span" (Render/Provider) or "div>div" (Prose — NOTE this preserves the original
// verbatim: querySelector("div>div") actually first-matches the DOT (a div child of the row
// div), so Prose's name text never recolored on click. Latent pre-existing quirk, kept —
// this pass is pure behavior preservation. Reported in the #54 lane-B notes.)
function radioRowsRefresh(container,cls,selId,labelSel){
  Array.prototype.forEach.call(container.querySelectorAll("."+cls),function(r){
    var s=(r.getAttribute("data-id")===selId);
    r.style.borderColor=s?"var(--acc)":"var(--brd)";r.style.background=s?"rgba(184,147,90,.08)":"var(--bg2)";
    var dot=r.querySelector("div");if(dot){dot.style.borderColor=s?"var(--acc)":"var(--brd2)";dot.style.background=s?"var(--acc)":"transparent";}
    var lbl=r.querySelector(labelSel||"span");if(lbl)lbl.style.color=s?"var(--acc)":"var(--t1)";
  });
}

/* #407 ⑤ THE LEDGER MODAL — ONE renderer for every two-column "mark rows, complete once" surface (owner 2026-09-16: "abstract
   that UI so we can use it in a number of places"). The spec is data from an engine builder; this shell only paints and
   collects marks. Left marks glow green, right marks pink; a stacked row adds one per tap up to its maximum and the next tap puts it back to none (#497, ledgerNextMark in helpers.js), its count clears it too; the
   amount rides the marked row's right edge (no middle strip, one page on every screen); a centre rule divides the halves;
   each party is centred over their own column with the hero's gold in the gold style. */
function showLedgerModal(spec){
  var marks={left:{},right:{}};
  var modal=modalShell(spec.id,"",{maxWidth:720,align:"flex-start",overlayExtra:"overflow-y:auto;",boxExtra:"margin-top:24px;",wireClose:false});
  var box=modal.firstChild;
  function col(side,rows){var h="",i;if(!rows.length)h+="<div class='shop-empty'>"+escHtml(spec.empty[side])+"</div>";
    for(i=0;i<rows.length;i++){var r=rows[i],q=marks[side][r.key]|0,amt=q?spec.amount(side,r,q):spec.dim(side,r);
      /* owner 2026-09-16: the amount sits on the side the goods MOVE TOWARD — the shop keeps both on the right (coin);
         the chest puts "← you" at the LEFT edge of the take column so the arrow points where the item goes */
      var lead=!!(spec.amountAt&&spec.amountAt[side]==="left"),nameHtml="<span class='shop-name'><button type='button' class='shop-eye' data-eye='"+escHtml(r.label)+"' data-note='"+escHtml(r.note||"")+"' title='Inspect "+escHtml(r.label)+"' aria-label='Inspect "+escHtml(r.label)+"'>&#128065;</button>"+escHtml(r.label)+(r.max>1?" <span class='shop-qty' data-clear='1' title='Clear'>"+(q?q+"/":"")+r.max+"</span>":"")+(r.tag?" <span class='shop-tag'>"+escHtml(r.tag)+"</span>":"")+"</span>",amtHtml="<span class='shop-amt'>"+amt+"</span>";
      h+="<div class='shop-row"+(q?(side==="left"?" sel-sell":" sel-buy"):"")+(r.off?" off":"")+(lead?" lead":"")+"' data-side='"+side+"' data-key='"+escHtml(r.key)+"' title='"+escHtml(r.off?r.offReason:r.hint)+"'>"+(lead?amtHtml+nameHtml:nameHtml+amtHtml)+"</div>";}
    return h;}
  function render(){
    var plan=spec.plan(marks),h="";
    h+="<button id='ledger-x' class='ib' title='Close' style='position:absolute;top:10px;right:10px;'>\u00d7</button>";
    h+="<div class='shop-grid'><div class='shop-col'><div class='shop-party'><span class='shop-who'>"+escHtml(spec.left.name)+"</span>"+(spec.left.sub?"<div class='"+(spec.left.gold?"igold":"shop-sub")+"' style='padding:0;'>"+escHtml(spec.left.sub)+"</div>":"")+"</div><h4>"+escHtml(spec.left.head)+"</h4>"+col("left",spec.rows.left)+"</div>"
      +"<div class='shop-col'><div class='shop-party'><span class='shop-who'>"+escHtml(spec.right.name)+"</span>"+(spec.right.sub?"<div class='shop-sub'>"+escHtml(spec.right.sub)+"</div>":"")+"</div><h4>"+escHtml(spec.right.head)+"</h4>"+col("right",spec.rows.right)+"</div></div>";
    h+="<div class='shop-total'><span>"+escHtml(spec.totalLabel||"Total")+"</span><span class='shop-amt'>"+escHtml(plan.total||"\u2014")+"</span></div>";
    var status="<span style='font-size:11px;color:"+(plan.ok||!plan.marked?"var(--t2)":"var(--hp)")+";'>"+escHtml(plan.marked?(plan.ok?plan.after||"":plan.reason):spec.hintIdle)+"</span>";
    var goBtn="<button id='ledger-go' class='ib' "+(plan.ok?"":"disabled ")+"style='"+(plan.ok?"border-color:var(--acc);color:var(--acc);":"opacity:.5;")+(spec.footer==="stretch"?"flex:1;":"")+"'>"+escHtml(spec.completeLabel)+"</button>";
    if(spec.footer==="stretch"){/* owner 2026-09-16 (the chest): the modal stays open after a move; the action bar is [spacer][complete, stretched][close], the spacer as wide as the close button */
      h+="<div style='margin-top:10px;'>"+status+"</div><div style='display:flex;align-items:center;gap:10px;margin-top:6px;'><span id='ledger-spacer' style='flex:none;'></span>"+goBtn+"<button id='ledger-close' class='ib' style='flex:none;'>"+escHtml(spec.closeLabel||"Close")+"</button></div>";}
    else h+="<div style='display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:10px;'>"+status+goBtn+"</div>";
    box.style.position="relative";box.innerHTML=h;
    box.querySelector("#ledger-x").addEventListener("click",function(){modal.remove();});
    var closeBtn=box.querySelector("#ledger-close"),spacer=box.querySelector("#ledger-spacer");if(closeBtn){closeBtn.addEventListener("click",function(){modal.remove();});if(spacer)spacer.style.width=closeBtn.offsetWidth+"px";}
    /* #558 (owner 2026-10-02: "a vial of healing salve for 25 gp — could be a great price or a terrible one, no way to know"): every row's
       eye opens the item card (the bible or the campaign's own canon; nothing on record → the card says so and offers Define from
       story). The row's own click is not reached: the button stops the event. Both sides, selling and buying. */
    var eyes=box.querySelectorAll(".shop-eye"),ei;
    for(ei=0;ei<eyes.length;ei++)(function(eye){eye.addEventListener("click",function(ev){ev.stopPropagation();ev.preventDefault();var nm=eye.getAttribute("data-eye"),nt=eye.getAttribute("data-note")||"";if(typeof showItemCard!=="function"){showToast("The item card is unavailable — reload and try again.",4000);console.warn("[ledger] showItemCard missing");return;}showItemCard(nm,{note:nt});});})(eyes[ei]);
    var rows=box.querySelectorAll(".shop-row"),n;
    for(n=0;n<rows.length;n++)(function(row){row.addEventListener("click",function(ev){if(row.classList.contains("off"))return;var side=row.getAttribute("data-side"),key=row.getAttribute("data-key");
      if(ev.target&&ev.target.getAttribute&&ev.target.getAttribute("data-clear")){delete marks[side][key];render();return;}
      var max=1,ii,list=spec.rows[side];for(ii=0;ii<list.length;ii++)if(list[ii].key===key)max=list[ii].max;
      var nx=ledgerNextMark(marks[side][key]|0,max);if(nx)marks[side][key]=nx;else delete marks[side][key];render();});})(rows[n]);/* #497: the count wraps to none after the last unit */
    var go=box.querySelector("#ledger-go");if(go&&plan.ok)go.addEventListener("click",function(){var res=spec.complete(marks);if(!res.ok){showToast(spec.refusedPrefix+res.reason,6000);return;}showToast(res.line,5000,{kind:"inventory"});/* #772: a completed trade or stash move is an inventory change */
      if(spec.afterComplete&&spec.afterComplete()){marks={left:{},right:{}};render();return;}/* a spec that stays open rebuilds its rows and repaints */
      modal.remove();});
  }
  render();return modal;
}
/* #407 the counter: the shop spec over shopTradeCatalog / shopTradePlan / shopTradeApply. */
function showShopModal(){
  if(typeof busy!=="undefined"&&busy){showToast("Wait for the turn to finish before trading.");return;}/* audit E1: the panel row may have been painted before the turn began */
  var cat=(typeof shopTradeCatalog==="function")?shopTradeCatalog():{ok:false,reason:"no shop"};
  if(!cat.ok){console.warn("[shop] counter refused — "+cat.reason);showToast("Trade: "+cat.reason);return;}
  var rows=shopLedgerRows(cat);
  function toMarks(m){return {sell:m.left,buy:m.right};}
  showLedgerModal({id:"shop-modal",left:{name:worldState.character.name,sub:fmtCoin(cat.coin),gold:true,head:"Sell"},right:{name:cat.keeper,sub:cat.shop,head:"Buy"},rows:rows,
    empty:{left:"Nothing carried",right:"Nothing on the shelf"},hintIdle:"Tap items to mark them",completeLabel:"Complete transaction",refusedPrefix:"Trade refused \u2014 ",
    amount:function(side,r,q){return (side==="left"?"+":"\u2212")+ledgerRowAmount(r,q);},/* #598 */
    dim:function(side,r){return r.unit==null?"":"<span class='shop-dim'>"+escHtml(side==="left"?fmtCoin(r.unit):r.price)+"</span>";},
    plan:function(m){var p=shopTradePlan(cat,toMarks(m));return {ok:p.ok,reason:p.reason,marked:p.lines.length>0,total:p.lines.length?((p.netCp>0?"\u2212":p.netCp<0?"+":"")+fmtCoin(Math.abs(p.netCp))):"",after:"After: "+fmtCoin(p.coinAfter)};},/* #598 */
    complete:function(m){return shopTradeApply(toMarks(m));}});
}
/* #6 E11 the chest: the stash spec over stashTradeCatalog / stashTradePlan / stashTradeApply — own house only. */
function showStashModal(){
  if(typeof busy!=="undefined"&&busy){showToast("Wait for the turn to finish before moving things.");return;}/* audit E1 */
  var cat=(typeof stashTradeCatalog==="function")?stashTradeCatalog():{ok:false,reason:"no stash"};
  if(!cat.ok){showToast("Stash: "+cat.reason);return;}
  var rows=stashLedgerRows(cat);
  function toMarks(m){return {stow:m.left,take:m.right};}
  var spec={id:"stash-modal",left:{name:cat.hero,sub:"carrying",head:"Stow"},right:{name:cat.house,sub:"in the house",head:"Take"},rows:rows,
    empty:{left:"Nothing carried",right:"The chest is empty"},hintIdle:"Tap items to move them",completeLabel:"Move them",refusedPrefix:"Stash \u2014 ",totalLabel:"Moving",
    amountAt:{left:"right",right:"left"},
    amount:function(side,r,q){return side==="left"?"\u2192 house"+(q>1?" \u00d7"+q:""):"\u2190 you"+(q>1?" \u00d7"+q:"");},
    dim:function(){return "";},
    plan:function(m){var p=stashTradePlan(cat,toMarks(m));return {ok:p.ok,reason:p.reason,marked:p.lines.length>0,total:p.lines.length?((p.stowed?p.stowed+" in":"")+(p.stowed&&p.taken?", ":"")+(p.taken?p.taken+" out":"")):"",after:""};},
    complete:function(m){return stashTradeApply(toMarks(m));},
    footer:"stretch",closeLabel:"Close stash",
    afterComplete:function(){var c2=stashTradeCatalog();if(!c2.ok)return false;cat=c2;spec.rows=stashLedgerRows(cat);return true;}};
  showLedgerModal(spec);
}
function showRulesModal(){
  /* #14: re-rendering modal — × wired per render below, so wireClose:false */
  var modal=modalShell("rules-modal","",{align:"flex-start",overlayExtra:"overflow-y:auto;",maxWidth:520,boxExtra:"margin-top:40px;",wireClose:false});
  var inner=modal.firstChild;
  function renderRules(){
    var h="<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;'><span style='font-size:16px;color:var(--t0);font-weight:bold;'>Narrative Rules</span><button id='rules-x' style='background:none;border:none;color:var(--t2);font-size:20px;cursor:pointer;'>&#215;</button></div><div style='font-size:11px;color:var(--t2);margin-bottom:14px;'>Strictly enforced on every GM response.</div>";
    h+=rulesListHtml();/* audit 2026-11-19, H3: the list is the pure helpers.js renderer — every rule is escaped */
    h+="<div style='display:flex;gap:6px;margin-top:14px;'><input id='rules-new' type='text' placeholder='Add a custom rule...' class='sc-inp' style='flex:1;'/><button id='rules-add' style='padding:7px 14px;font-size:12px;font-family:var(--font);background:var(--bg3);border:1px solid var(--brd2);border-radius:var(--r);color:var(--t0);cursor:pointer;'>Add</button></div>";
    inner.innerHTML=h;
    document.getElementById("rules-x").addEventListener("click",function(){modal.remove();});
    document.getElementById("rules-add").addEventListener("click",function(){var v=document.getElementById("rules-new").value.trim();if(!v)return;customRules.push(v);saveRules();renderRules();});
  }
  renderRules();
}
function removeRule(idx){customRules.splice(idx,1);saveRules();showRulesModal();}
/* audit 2026-11-19, H3: a blueprint's rule lives on its campaign — removing it changes this campaign only */
function removeCampaignRule(idx){if(!worldState||!Array.isArray(worldState.campaignRules))return;worldState.campaignRules.splice(idx,1);if(!worldState.campaignRules.length)delete worldState.campaignRules;if(typeof saveAll==="function")saveAll();showRulesModal();}
var FONT_KEY="tnd_font_v1";
function loadFontSize(){
  var saved=store.get(FONT_KEY);
  /* #641 (owner 2026-10-16): Large text is OFF for a new player on every platform — the old iOS-on carve-out is gone; a stored choice wins */
  var large=saved!==null?(saved==="1"):false;
  if(large)document.body.classList.add("font-large");
  else document.body.classList.remove("font-large");
  eachMenuEl("font-lg",function(el){el.checked=large;});
}
function toggleFontSize(){
  var large=document.body.classList.toggle("font-large");
  store.set(FONT_KEY,large?"1":"0");
  eachMenuEl("font-lg",function(el){el.checked=large;});
}
/* #634: the color scheme — "dark" (the default) or "light" (File ▸ Settings ▸ Dark mode off). The key is
   read THREE times by design: here; by the head script in index.html that sets data-theme before first paint
   (otherwise a light-mode player sees a dark flash every load); and by website/game-theme.js, which the game's own
   satellites and public website load so they paint in the same scheme (#642). The THEME PALETTE
   CONTRACT (run-tests) keeps the three literals equal. The palette itself is index.html's :root[data-theme="light"] block. */
var THEME_KEY="tnd_theme_v1";
function applyTheme(dark){
  document.documentElement.setAttribute("data-theme",dark?"dark":"light");
  var meta=document.querySelector("meta[name='theme-color']"),acc=(getComputedStyle(document.documentElement).getPropertyValue("--acc")||"").trim();
  if(meta&&acc)meta.setAttribute("content",acc);/* the browser chrome follows the accent of the palette in force */
  eachMenuEl("dark-cb",function(el){el.checked=dark;});
  if(typeof atlasPaneRestyle==="function")atlasPaneRestyle();/* #808: an open map follows the scheme at once */
}
function loadTheme(){applyTheme(store.get(THEME_KEY)!=="light");}
if(typeof window!=="undefined"&&window.addEventListener)window.addEventListener("storage",function(e){if(!e||e.key===null||e.key===THEME_KEY)loadTheme();});
function toggleDarkMode(){var dark=document.documentElement.getAttribute("data-theme")!=="dark";store.set(THEME_KEY,dark?"dark":"light");applyTheme(dark);}
function toggleAdultMode(){adultMode=!adultMode;store.set(ADK,adultMode?"1":"");eachMenuEl("adult-cb",function(cb){cb.checked=adultMode;});showToast(adultMode?"18+ content enabled":"18+ content disabled");}
/* #328: the in-band buttons switch is RETIRED (owner 2026-10-30: "we've proven that works") — the buttons ride the GM's
   turn on every device. A "0" stored in the rollback days is cleared on load, so no device stays on the v1.288 second
   call unseen. `suggestInband` remains a global for the engine's OFF path, which is still the honest floor when a turn
   arrives without [SUGGEST:] (#344) and still the tests' subject. */
function loadSuggestInband(){suggestInband=true;if(store.get(SUGGEST_INBAND_K)!=null){store.del(SUGGEST_INBAND_K);console.info("[menu] #328 a stored in-band rollback was cleared — the switch is retired, the buttons ride the GM's turn");}}
/* #329: the player-rolls-dice switch — off = today's GM-rolled [DICE:] contract. Toggling changes the stable prompt once. */
function togglePlayerDice(){playerRollsDice=!playerRollsDice;store.set(PLAYER_DICE_K,playerRollsDice?"1":"0");eachMenuEl("dice-cb",function(cb){cb.checked=playerRollsDice;});var _wait=!playerRollsDice&&typeof worldState!=="undefined"&&worldState&&worldState.pendingCheck;if(_wait){showToast("The GM rolls again \u2014 finish or withdraw your waiting roll first");if(typeof showRollModal==="function"&&(typeof document==="undefined"||!document.getElementById("roll-modal")))showRollModal();return;}showToast(playerRollsDice?"You roll the dice \u2014 the GM stops at each check":"The GM rolls again");}
/* #371: the stake-clause switch — off = the pre-#371 MECHANICS line, byte-identical (rollback). */
function toggleDiceStake(){diceStakeClause=!diceStakeClause;store.set(DICE_STAKE_K,diceStakeClause?"1":"0");eachMenuEl("stake-cb",function(cb){cb.checked=diceStakeClause;});showToast(diceStakeClause?"The GM names the stake before a roll":"Stake clause off \u2014 rolls as before");}
function loadDiceStake(){var v=store.get(DICE_STAKE_K);diceStakeClause=(v==null||v==="")?true:v==="1";eachMenuEl("stake-cb",function(cb){cb.checked=diceStakeClause;});}
function loadPlayerDice(){var v=store.get(PLAYER_DICE_K);playerRollsDice=(v===null||v===undefined)?true:v==="1";/* #641: ON for a new player (nothing stored); a stored 0 turns it off. The engine's own default stays false (globals.js) — the goldens, replays and captures render it */eachMenuEl("dice-cb",function(cb){cb.checked=playerRollsDice;});}
function loadAdultMode(){var v=store.get(ADK);adultMode=!!(v&&v==="1");eachMenuEl("adult-cb",function(cb){cb.checked=adultMode;});}
function loadLegacySettings(){legacyCharsOn=store.get(LEGACY_ON_K)==="1";var pv=parseInt(store.get(LEGACY_PCT_K)||"5",10);legacyChancePct=(isNaN(pv)||pv<1)?5:Math.min(100,pv);eachMenuEl("legacy-cb",function(el){el.checked=legacyCharsOn;});eachMenuEl("legacy-pct",function(el){el.value=legacyChancePct;});}
function saveLegacySettings(){store.set(LEGACY_ON_K,legacyCharsOn?"1":"");store.set(LEGACY_PCT_K,String(legacyChancePct));}

/* audit E2 (2026-09-18): the Sync modal's place patch, as TAGS for the real filer instead of a raw
   `world.location=` write. PURE — returns the tag text applyMuts should run, or "" when nothing moved:
     • world node changed          → [LOCATION:name] (resolution, twin-conflict refusal, node mint, the
                                     travel edge, lastArrivalFrom and sublocation=null all follow), plus
                                     a [SUBLOCATION:] when the patch also names a sub under the new parent
     • world node same, sub named  → [SUBLOCATION:name]
     • world node same, sub blanked→ [SUBLOCATION_LEAVE]
   Names are player free text, so a stray "]" (or a pasted tag) is scrubbed before it can become a second
   tag — the modal patches a PLACE, never the tag stream. */
function syncLocationPatchTags(w,loc,sub){
  function clean(s){return String(s==null?"":s).replace(/[\[\]\r\n]+/g," ").replace(/\s+/g," ").trim();}
  var here=clean(w&&w.location),hereSub=clean(w&&w.sublocation),L=clean(loc),S=clean(sub);
  if(L&&L!==here)return "[LOCATION:"+L+"]"+(S?"\n[SUBLOCATION:"+S+"]":"");
  if(S&&S!==hereSub)return "[SUBLOCATION:"+S+"]";
  if(!S&&hereSub)return "[SUBLOCATION_LEAVE]";
  return "";
}
/* audit E2: the Sync modal's LEVEL decision, PURE so the threshold arithmetic is engine-testable.
   checkLevelUp is XP-driven, so a raise must lift XP to the target level's threshold first — an
   off-by-one there would leave the level silently unchanged, which is the exact failure class this
   fix exists to kill. A level DOWN has no un-grant path anywhere in the engine and is refused.
   Returns {action:"none"} | {action:"raise", xp:<new xp or null when it already suffices} |
   {action:"refuse", why}. */
function syncLevelPatchPlan(c,lvl){
  var max=classXpLevels().length,cur=(c&&c.level)||1;
  if(typeof lvl!=="number"||isNaN(lvl)||lvl<1||lvl>max||lvl===cur)return {action:"none"};
  if(lvl<cur)return {action:"refuse",why:"Level not lowered — granted features cannot be taken back here."};
  var need=classXpLevels()[lvl-1],have=(c&&typeof c.xp==="number")?c.xp:0;
  return {action:"raise",xp:(typeof need==="number"&&have<need)?need:null};
}
function showSyncModal(){
  var ex=document.getElementById("sync-modal");if(ex)ex.remove();if(!worldState){showToast("No active game.");return;}
  /* #14: re-rendering modal — × wired per render below, so wireClose:false */
  var dir="ui";var modalDiv=modalShell("sync-modal","",{align:"flex-start",overlayExtra:"overflow-y:auto;",maxWidth:520,boxExtra:"margin-top:40px;",wireClose:false});
  var inner=modalDiv.firstChild;
  function renderSync(){
    var c=worldState.character,w=worldState.world,isUI=(dir==="ui"),ro=isUI?"":"readonly";
    inner.innerHTML="<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;'><span style='font-size:16px;color:var(--t0);font-weight:bold;'>Sync World State</span><button id='sc-x' style='background:none;border:none;color:var(--t2);font-size:20px;cursor:pointer;'>&#215;</button></div>"
      +"<div style='font-size:11px;color:var(--t2);font-family:var(--font-mono);background:var(--bg2);padding:6px 10px;border-radius:4px;margin-bottom:14px;'>Lv "+c.level+" | XP "+c.xp+" | HP "+c.hp+"/"+c.maxHp+" | "+fmtCoin(c.coin)+" | Turn "+worldState.turn+"</div>"
      +"<div style='display:flex;gap:8px;margin-bottom:16px;'><button id='sc-ui' class='sc-dir"+(isUI?" active":"")+"'>UI -> Game</button><button id='sc-gm' class='sc-dir"+(!isUI?" active":"")+"'>Game -> UI</button></div>"
      +"<div style='display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px;'>"
      +"<div><label class='sc-lbl'>HP</label><input id='sc-hp' type='number' class='sc-inp' value='"+c.hp+"' "+ro+"/></div>"
      +"<div><label class='sc-lbl'>Max HP</label><input id='sc-maxhp' type='number' class='sc-inp' value='"+c.maxHp+"' "+ro+"/></div>"
      +"<div><label class='sc-lbl'>Coin</label><input id='sc-gold' type='text' class='sc-inp' value='"+escHtml(fmtCoin(c.coin))+"' placeholder='12 gp 5 sp' "+ro+"/></div>"
      +"<div><label class='sc-lbl'>XP</label><input id='sc-xp' type='number' class='sc-inp' value='"+c.xp+"' "+ro+"/></div>"
      +((typeof manaMax==="function"&&manaMax(c)>0)?"<div><label class='sc-lbl'>Mana (max "+manaMax(c)+")</label><input id='sc-mana' type='number' min='0' max='"+manaMax(c)+"' class='sc-inp' value='"+manaCur(c)+"' "+ro+"/></div>":"")/* #110: the manual patch path for a desynced pool */
      +"<div><label class='sc-lbl'>Level</label><input id='sc-level' type='number' min='1' max='"+classXpLevels().length+"' class='sc-inp' value='"+c.level+"' "+ro+"/></div>"/* audit E11: the spinner's cap IS the curve length the handler accepts */
      +"<div><label class='sc-lbl'>Location</label><input id='sc-loc' type='text' class='sc-inp' value='"+escHtml(w.location)+"' "+ro+"/></div>"
      +"<div><label class='sc-lbl'>Sub-location (blank = none)</label><input id='sc-sub' type='text' class='sc-inp' value='"+escHtml(w.sublocation||"")+"' "+ro+"/></div>"/* audit E2: the sub is real state; without a field here a patched location left it hanging under the old parent */
      +"<div><label class='sc-lbl'>Time flavor (clock is authoritative)</label><input id='sc-time' type='text' class='sc-inp' value='"+escHtml(w.time)+"' "+ro+"/></div>"
      +"<div><label class='sc-lbl'>Weather</label><input id='sc-weather' type='text' class='sc-inp' value='"+escHtml(w.weather)+"' "+ro+"/></div></div>"
      +"<div style='margin-bottom:12px;'><label class='sc-lbl'>Inventory (one per line)</label><textarea id='sc-inv' class='sc-inp' style='height:80px;resize:vertical;' "+ro+">"+escHtml(invTextList(c.inventory).join("\n"))+"</textarea></div>"
      +(isUI?"<button id='sc-apply' style='width:100%;padding:13px;font-size:15px;font-family:var(--font);background:var(--acc);color:var(--on-acc);border:none;border-radius:var(--r);cursor:pointer;font-weight:bold;'>APPLY</button>":"<div style='text-align:center;font-size:12px;color:var(--t2);padding:8px;'>Showing live game state. Switch to UI -> Game to edit.</div>")
      +"<p id='sc-msg' style='font-size:12px;min-height:16px;margin-top:8px;text-align:center;'></p>";
    document.getElementById("sc-x").addEventListener("click",function(){modalDiv.remove();});
    document.getElementById("sc-ui").addEventListener("click",function(){dir="ui";renderSync();});
    document.getElementById("sc-gm").addEventListener("click",function(){dir="game";syncUI();renderSync();});
    if(isUI){document.getElementById("sc-apply").addEventListener("click",function(){
      var c2=worldState.character,w2=worldState.world;
      var hp2=parseInt(document.getElementById("sc-hp").value),mhp2=parseInt(document.getElementById("sc-maxhp").value);
      var _gc=parseCoin(document.getElementById("sc-gold").value),gld2=_gc?_gc.cp:NaN,/* #598: "12 gp 5 sp" → copper */xp2=parseInt(document.getElementById("sc-xp").value),lvl2=parseInt(document.getElementById("sc-level").value);
      var loc2=document.getElementById("sc-loc").value.trim(),tm2=document.getElementById("sc-time").value.trim(),wx2=document.getElementById("sc-weather").value.trim();
      var _scSub=document.getElementById("sc-sub"),sub2=_scSub?_scSub.value.trim():((w2.sublocation)||"");
      var rawInv=document.getElementById("sc-inv").value.trim();
      /* #599 (b4): the ONE free-text parser — this modal is the only free-text inventory writer. (c) §4.3: the lines are
         mapped back onto the SOURCE rows (invApplyLines): an unchanged line keeps its exact row, an edited line keeps the
         row it still names (its flag and fields), a new line is a new row; an ambiguous edit refuses visibly and the pack
         stays as it was — never rebuilt from its text alone. */
      var _ia=invApplyLines(c2.inventory,invFromLines(rawInv)),inv2=_ia.ok?_ia.rows:null;
      var notes=[];/* audit E2: a refused or adjusted patch is reported in the modal, never silently dropped */
      if(!isNaN(mhp2)&&mhp2>0)c2.maxHp=mhp2;if(!isNaN(hp2))c2.hp=Math.min(c2.maxHp,Math.max(0,hp2));
      if(!isNaN(gld2))c2.coin=Math.max(0,gld2);if(!isNaN(xp2))c2.xp=Math.max(0,xp2);
      /* audit E2: the LEVEL goes through the same grant path a played level-up uses — the pure
         syncLevelPatchPlan decides, checkLevelUp({land:true}) lands the class/archetype features, the
         HP, the stat-bump queue and the spell-tier picks. The XP lift is visible: the field repaints
         below and the modal says so. The curve length (20) is the cap since C6. */
      var _lvPlan=syncLevelPatchPlan(c2,lvl2);
      if(_lvPlan.action==="refuse"){notes.push(_lvPlan.why);if(typeof console!=="undefined")console.warn("[sync] level "+c2.level+" → "+lvl2+" refused: no un-grant path exists (audit E2)");}
      else if(_lvPlan.action==="raise"){
        if(_lvPlan.xp!=null){c2.xp=_lvPlan.xp;notes.push("XP raised to "+_lvPlan.xp+" for level "+lvl2+".");}
        if(typeof checkLevelUp==="function")checkLevelUp({land:true});
      }
      /* audit E2: the PLACE goes through the real filer — one tag, one applyMuts, so resolution, the
         twin-conflict refusal, the node mint, the travel edge and sublocation=null all happen. The
         #264 whitelist is belt-and-braces: this text is engine-built, and nothing else may ride it. */
      var _locTags=syncLocationPatchTags(w2,loc2,sub2);
      if(_locTags){var _lr=applyMuts(_locTags,{allow:["LOCATION","SUBLOCATION","SUBLOCATION_LEAVE"]}),_lm=(_lr&&_lr.muts)||[],_li;
        for(_li=0;_li<_lm.length;_li++)if(mutLineWarns(_lm[_li]))notes.push(String(_lm[_li]));}/* #481 A7: the glyph marks a refusal */
      if(tm2)w2.time=tm2;if(wx2)w2.weather=wx2;
      var _scMana=document.getElementById("sc-mana");if(_scMana){var mn2=parseInt(_scMana.value);if(!isNaN(mn2))c2.mana=Math.max(0,Math.min(manaMax(c2),mn2));}/* #110 */
      if(inv2&&worldState.itemRegistry){
        try{itemSyncPack(worldState,inv2);}
        catch(err){if(!err.custody)throw err;notes.push(err.message);console.warn("[sync] "+err.message);}
      }else if(inv2)c2.inventory=inv2;
      else{notes.push("Inventory not changed — "+_ia.reason+".");if(typeof console!=="undefined")console.warn("[sync] inventory edit refused: "+_ia.reason);}
      invHealSheet(c2);/* audit E4/#388, cleanup 1: a leftover worn list folds into the rows' flags (the heal wornPrune was) */
      syncUI();saveAll();renderSync();
      var msg=document.getElementById("sc-msg");if(msg){msg.textContent=notes.length?("Applied. "+notes.join(" ")):"Applied.";msg.style.color=notes.length?"var(--warn)":"var(--grn)";}
    });}
  }
  renderSync();
}
function loadFalKey(){var fk=store.get(FAL_KEY_K);if(fk){falKey=fk;var fi=document.getElementById("fal-input");if(fi)fi.value=fk;}}
function loadRenderModel(){
  renderModel=resolveRenderModel(store.get(RENDER_MDL_K));/* #208a: departed ids (the dropped Flux pair) fall back to the default instead of dangling */
  try{var s=store.get(RENDER_STR_K);if(s)renderStrength=JSON.parse(s)||{};}catch(e){renderStrength={};}
}
function showRenderOptionsModal(){
  document.getElementById("file-menu").style.display="none";
  // Build model rows — shared radio-row builder (#15①)
  var mhtml=radioRowsHTML("ro-row",RENDER_MODELS,renderModel,function(m,sel){return "<span style='font-size:13px;color:"+(sel?"var(--acc)":"var(--t1)")+"'>"+m.label+"</span>";});
  var modal=modalShell("render-opts-modal",/* #14 */
    "<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;'><span style='font-size:15px;color:var(--t0);font-weight:bold;'>🖼 Render Options</span><button id='ro-x' style='background:none;border:none;color:var(--t2);font-size:20px;cursor:pointer;'>&#215;</button></div>"
    +"<div style='font-size:10px;text-transform:uppercase;letter-spacing:.07em;color:var(--t2);margin-bottom:6px;'>fal.ai API Key</div>"
    +"<input type='password' id='ro-fal-inp' placeholder='fal_key_...' autocomplete='one-time-code' style='width:100%;padding:9px 12px;font-size:13px;font-family:var(--font-mono);background:var(--bg2);border:1px solid var(--brd2);border-radius:var(--r);color:var(--t0);margin-bottom:8px;box-sizing:border-box;'/>"
    +"<div style='display:flex;gap:6px;margin-bottom:22px;'><button id='ro-fal-clear' style='padding:7px 13px;font-family:var(--font);font-size:12px;background:var(--bg3);border:1px solid var(--brd);border-radius:var(--r);color:var(--t2);cursor:pointer;'>Clear</button><button id='ro-fal-save' style='flex:1;padding:8px;font-size:13px;font-family:var(--font);background:var(--acc);color:var(--on-acc);border:none;border-radius:var(--r);cursor:pointer;font-weight:bold;'>Save Key</button></div>"
    +"<div style='font-size:10px;text-transform:uppercase;letter-spacing:.07em;color:var(--t2);margin-bottom:8px;'>Image Model</div>"
    +mhtml
    +"<div style='font-size:10px;text-transform:uppercase;letter-spacing:.07em;color:var(--t2);margin:16px 0 6px;'>Portrait influence (img2img strength)</div>"
    +"<div id='ro-str-wrap'>"
    +"<div style='display:flex;align-items:center;gap:10px;'>"
    +"<input type='range' id='ro-str' min='0.2' max='0.95' step='0.05' style='flex:1;accent-color:var(--acc);'/>"
    +"<span id='ro-str-val' style='font-size:13px;color:var(--acc);font-family:var(--font-mono);min-width:34px;text-align:right;'></span>"
    +"<button id='ro-str-reset' title='Reset to this model&#39;s default' style='padding:4px 9px;font-size:13px;background:var(--bg3);border:1px solid var(--brd);border-radius:var(--r);color:var(--t2);cursor:pointer;'>&#8634;</button>"
    +"</div>"
    +"<p style='font-size:11px;color:var(--t2);margin:6px 0 0;'>Higher follows the scene prompt more; lower stays closer to your portrait. Applies when a portrait seeds the scene render.</p>"
    +"</div>"
    +"<p id='ro-str-na' style='display:none;font-size:11px;color:var(--t2);font-style:italic;margin:0;'>This model's img2img has no strength control.</p>"
    +"<p id='ro-msg' style='font-size:12px;min-height:16px;margin-top:10px;text-align:center;'></p>",
    {maxWidth:400,closeId:"ro-x"});
  var inp=document.getElementById("ro-fal-inp");if(falKey)inp.value=falKey;
  document.getElementById("ro-fal-save").addEventListener("click",function(){var v=inp.value.trim();if(v){falKey=v;store.set(FAL_KEY_K,v);var msg=document.getElementById("ro-msg");msg.textContent="Key saved.";msg.style.color="var(--grn)";}else{document.getElementById("ro-msg").textContent="Enter a key.";}});
  document.getElementById("ro-fal-clear").addEventListener("click",function(){falKey="";store.del(FAL_KEY_K);inp.value="";var msg=document.getElementById("ro-msg");msg.textContent="Key cleared.";msg.style.color="var(--t2)";});
  // Strength slider (#42) — shows the SELECTED model's effective strength (override or default);
  // hidden for models whose img2img API has no strength knob (nano-banana edit).
  function _roStrSync(){
    var cfg=null,ci;for(ci=0;ci<RENDER_MODELS.length;ci++){if(RENDER_MODELS[ci].id===renderModel){cfg=RENDER_MODELS[ci];break;}}
    var wrap=document.getElementById("ro-str-wrap"),na=document.getElementById("ro-str-na"),s=img2imgStrength(cfg);
    if(s===null){wrap.style.display="none";na.style.display="block";return;}
    wrap.style.display="block";na.style.display="none";
    document.getElementById("ro-str").value=s;
    document.getElementById("ro-str-val").textContent=s.toFixed(2);
  }
  document.getElementById("ro-str").addEventListener("input",function(){
    var v=parseFloat(this.value);
    document.getElementById("ro-str-val").textContent=v.toFixed(2);
    renderStrength[renderModel]=v;store.set(RENDER_STR_K,JSON.stringify(renderStrength));
  });
  document.getElementById("ro-str-reset").addEventListener("click",function(){
    delete renderStrength[renderModel];store.set(RENDER_STR_K,JSON.stringify(renderStrength));_roStrSync();
    var msg=document.getElementById("ro-msg");msg.textContent="Strength reset to model default.";msg.style.color="var(--t2)";
  });
  _roStrSync();
  // Model rows — update in place on click (restyle via the shared refresh, #15①)
  Array.prototype.forEach.call(modal.querySelectorAll(".ro-row"),function(row){
    row.addEventListener("click",function(){
      renderModel=this.getAttribute("data-id");store.set(RENDER_MDL_K,renderModel);renderEngineSelectsSync();/* #875: the selects on rendered pictures follow */
      radioRowsRefresh(modal,"ro-row",renderModel,"span");
      var mdlName=renderModel.split("/").pop();var msg=document.getElementById("ro-msg");if(msg){msg.textContent="Model: "+mdlName;msg.style.color="var(--grn)";}
      _roStrSync();
    });
  });
}
// loadProviderSettings moved to state.js (v1.180) — pure data logic the Blueprint Designer
// also needs (its LLM features call callGM without loading ui.js). CLAUDE.md already
// documented it as state-side; the code now matches.
function saveProviderSettings(){
  store.set(PROV_K,activeProvider);
  store.set(PKEYS_K,JSON.stringify(providerKeys));
  store.set(PMDL_K,JSON.stringify(providerModels));
  store.set(PTHINK_K,JSON.stringify(providerThinking));/* #780 */
  store.set(UPGRADE_K,allowModelUpgrade?"true":"false");
}
/* audit B7 (2026-09-18): for a provider whose upgradeModel IS its defaultModel — anthropic, gemini and
   a default-config openai player today — the "allow model upgrade" switch changes NOTHING, while the UI
   presents it as general. The row is shown DISABLED with a title that says so rather than hidden, so a
   player who remembers the setting can see it is still there and why it is inert. upgradeModelFor()
   itself is untouched; this is honesty about it. Pure. */
function upgradeToggleIsInert(pid){
  var p=(typeof PROVIDERS!=="undefined")&&PROVIDERS[pid];
  return !!(p&&p.upgradeModel&&p.defaultModel&&p.upgradeModel===p.defaultModel);
}
function showProviderModal(){
  closeAllMenus();/* #15④: was the closeAllMenus body inlined verbatim */
  var selProv=PROVIDERS[activeProvider]?activeProvider:"anthropic";
  // Stage key edits locally and commit only on Save (audit E88) — the old row-click wrote the typed
  // key straight into the LIVE providerKeys, so editing one provider's key then switching + cancelling
  // left the change applied for the rest of the session.
  var _pvStaged={};(function(){var _k=Object.keys(providerKeys),_i;for(_i=0;_i<_k.length;_i++)_pvStaged[_k[_i]]=providerKeys[_k[_i]];})();
  function provRows(){var ids=Object.keys(PROVIDERS),items=[],i;for(i=0;i<ids.length;i++)items.push({id:ids[i],label:PROVIDERS[ids[i]].label});return radioRowsHTML("pv-row",items,selProv,function(p,sel){return "<span style='font-size:13px;color:"+(sel?"var(--acc)":"var(--t1)")+"'>"+p.label+"</span>";});}
  /* #780: the rows are providerModelChoices (globals.js) - one per model, or one per model and thinking level where the provider offers levels */
  function modelOpts(){var p=PROVIDERS[selProv],cur=providerModels[selProv]||p.defaultModel,lvl=thinkingLevelFor(p,(p.thinkingKinds||[])[0]),rows=providerModelChoices(p),o="",i;for(i=0;i<rows.length;i++){o+="<option value='"+escHtml(rows[i].value)+"'"+(rows[i].model===cur&&rows[i].level===lvl?" selected":"")+">"+escHtml(rows[i].label)+"</option>";}return o;}
  var modal=modalShell("provider-modal",/* #14 */
    "<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:18px;'><span style='font-size:15px;color:var(--t0);font-weight:bold;'>🧠 Language Model</span><button id='pv-x' style='background:none;border:none;color:var(--t2);font-size:20px;cursor:pointer;'>&#215;</button></div>"
    +"<div style='font-size:10px;text-transform:uppercase;letter-spacing:.07em;color:var(--t2);margin-bottom:8px;'>Provider</div>"
    +"<div id='pv-rows'>"+provRows()+"</div>"
    +"<div style='font-size:10px;text-transform:uppercase;letter-spacing:.07em;color:var(--t2);margin:16px 0 6px;'>API Key</div>"
    +"<input type='password' id='pv-key' autocomplete='one-time-code' style='width:100%;padding:9px 12px;font-size:13px;font-family:var(--font-mono);background:var(--bg2);border:1px solid var(--brd2);border-radius:var(--r);color:var(--t0);box-sizing:border-box;'/>"
    +"<div style='font-size:10px;text-transform:uppercase;letter-spacing:.07em;color:var(--t2);margin:16px 0 6px;'>Model</div>"
    +"<select id='pv-model' style='width:100%;padding:9px 12px;font-size:13px;font-family:var(--font);background:var(--bg2);border:1px solid var(--brd2);border-radius:var(--r);color:var(--t0);box-sizing:border-box;'>"+modelOpts()+"</select>"
    +"<label id='pv-upgrade-row' style='display:flex;align-items:center;gap:8px;margin-top:14px;cursor:pointer;'><input type='checkbox' id='pv-upgrade'"+(allowModelUpgrade?" checked":"")+"><span id='pv-upgrade-lbl' style='font-size:12px;color:var(--t2);'>Allow model upgrade for complex tasks</span></label>"/* B7: the row is disabled below when this provider's upgrade target is its own default */
    +"<p id='pv-msg' style='font-size:12px;min-height:16px;margin:12px 0;text-align:center;'></p>"
    +"<button id='pv-save' style='width:100%;padding:10px;font-size:13px;font-family:var(--font);background:var(--acc);color:var(--on-acc);border:none;border-radius:var(--r);cursor:pointer;font-weight:bold;'>Save &amp; Use</button>",
    {maxWidth:420,closeId:"pv-x"});
  var keyInp=document.getElementById("pv-key"),modelSel=document.getElementById("pv-model");
  function refreshSel(){
    keyInp.value=_pvStaged[selProv]||"";keyInp.placeholder=PROVIDERS[selProv].keyHint;modelSel.innerHTML=modelOpts();
    radioRowsRefresh(modal,"pv-row",selProv,"span");/* #15① */
    /* B7: the switch is inert when this provider's upgrade target IS its default — say so instead of
       presenting it as general. The checkbox keeps its state, so Save still persists the player's choice. */
    var _uRow=document.getElementById("pv-upgrade-row"),_uBox=document.getElementById("pv-upgrade"),_uLbl=document.getElementById("pv-upgrade-lbl"),_uInert=upgradeToggleIsInert(selProv);
    if(_uRow&&_uBox&&_uLbl){
      _uBox.disabled=_uInert;
      _uRow.style.opacity=_uInert?".5":"1";_uRow.style.cursor=_uInert?"default":"pointer";
      _uRow.title=_uInert?(PROVIDERS[selProv].label+" upgrades to the same model it already uses ("+PROVIDERS[selProv].defaultModel+") — this switch changes nothing here."):"Escalate skeleton, sheet-sync and suggestion calls to "+PROVIDERS[selProv].upgradeModel+".";
      _uLbl.textContent=_uInert?"Allow model upgrade — nothing to upgrade to on "+PROVIDERS[selProv].label:"Allow model upgrade for complex tasks";
    }
  }
  Array.prototype.forEach.call(modal.querySelectorAll(".pv-row"),function(row){row.addEventListener("click",function(){_pvStaged[selProv]=keyInp.value.trim();selProv=this.getAttribute("data-id");refreshSel();});});
  refreshSel();
  document.getElementById("pv-save").addEventListener("click",function(){
    _pvStaged[selProv]=keyInp.value.trim();
    // Commit the staged keys into the live map now (E88) — this is the only place providerKeys is mutated.
    Object.keys(_pvStaged).forEach(function(pid){if(_pvStaged[pid])providerKeys[pid]=_pvStaged[pid];else delete providerKeys[pid];});
    var _pick=providerModelChoiceRead(modelSel.value);/* #780: a row is a model, or a model and its thinking level */
    providerModels[selProv]=_pick.model;if(_pick.level)providerThinking[selProv]=_pick.level;else delete providerThinking[selProv];
    activeProvider=selProv;apiKey=providerKeys[activeProvider]||"";
    allowModelUpgrade=document.getElementById("pv-upgrade").checked;
    if(activeProvider==="anthropic"&&apiKey)store.set(AKK,apiKey);
    saveProviderSettings();
    if(worldState&&typeof updateMemStatus==="function")updateMemStatus();/* #780: the session bar names the model and level in play - repaint it now, not at the next turn */
    var msg=document.getElementById("pv-msg");
    if(!apiKey){msg.textContent="No key set for "+PROVIDERS[activeProvider].label+".";msg.style.color="var(--red)";return;}
    msg.textContent="Using "+PROVIDERS[activeProvider].label+" · "+modelSel.options[modelSel.selectedIndex].text;msg.style.color="var(--grn)";
    setTimeout(function(){var m=document.getElementById("provider-modal");if(m)m.remove();},900);
  });
}
// ── Usage & cost telemetry (TODO #21) ─────────────────────────────────────────
// Read-only view of worldState.usage (accumulated per campaign by recordUsage in
// api.js). "turn" is the bucket that prompt caching (#11) will move — compare its
// avg input/call before and after. Cost is an estimate priced from MODEL_PRICING.
function showUsageModal(){
  closeAllMenus();/* #15④ */
  var u=(worldState&&worldState.usage)||blankUsage();
  function n(v){return (v||0).toLocaleString();}
  function row(label,b,bold){
    var avg=b.calls?Math.round(b.in/b.calls):0;
    var st="padding:5px 8px;font-size:12px;font-family:var(--font-mono);text-align:right;white-space:nowrap;color:"+(bold?"var(--t0)":"var(--t1)")+";"+(bold?"border-top:1px solid var(--brd2);font-weight:bold;":"");
    return "<tr><td style='"+st+"text-align:left;font-family:var(--font);'>"+escHtml(label)+"</td>"/* audit 2026-11-19, H10: a usage kind comes from the save */
      +"<td style='"+st+"'>"+n(b.calls)+"</td><td style='"+st+"'>"+n(b.in)+"</td><td style='"+st+"'>"+n(avg)+"</td>"
      +"<td style='"+st+"'>"+n(b.cacheRead)+"</td><td style='"+st+"'>"+n(b.cacheWrite)+"</td><td style='"+st+"'>"+n(b.out)+"</td>"
      +"<td style='"+st+"'>$"+(b.costUSD||0).toFixed(4)+"</td></tr>";
  }
  var order=["turn","actions","speakers","summarize","skeleton","sync","other"],rows="",i;
  var kinds=order.filter(function(k){return u.byKind[k];}).concat(Object.keys(u.byKind).filter(function(k){return order.indexOf(k)<0;}));
  for(i=0;i<kinds.length;i++)rows+=row(kinds[i],u.byKind[kinds[i]]);
  if(!kinds.length)rows="<tr><td colspan='8' style='padding:14px;text-align:center;font-size:12px;color:var(--t2);font-style:italic;'>No API calls recorded yet — play a turn.</td></tr>";
  rows+=row("total",u,true);
  var hd="padding:5px 8px;font-size:10px;text-transform:uppercase;letter-spacing:.05em;color:var(--t2);text-align:right;white-space:nowrap;";
  var modal=modalShell("usage-modal",/* #14 */
    "<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;'><span style='font-size:15px;color:var(--t0);font-weight:bold;'>📊 Usage &amp; Cost</span><button id='us-x' style='background:none;border:none;color:var(--t2);font-size:20px;cursor:pointer;'>&#215;</button></div>"
    +"<div style='overflow-x:auto;-webkit-overflow-scrolling:touch;margin:0 -4px;'>"
    +"<table style='width:100%;min-width:500px;border-collapse:collapse;'>"
    +"<tr><th style='"+hd+"text-align:left;'>Kind</th><th style='"+hd+"'>Calls</th><th style='"+hd+"'>Input</th><th style='"+hd+"'>In/call</th><th style='"+hd+"'>Cache rd</th><th style='"+hd+"'>Cache wr</th><th style='"+hd+"'>Output</th><th style='"+hd+"'>~Cost</th></tr>"
    +rows+"</table></div>"
    +(function(){var tb=u.byKind&&u.byKind.turn,pct=cacheShare(tb);if(pct===null)return "";/* #872: the one figure (helpers.js) */var col=pct>=50?"var(--grn)":pct>0?"var(--acc)":"var(--dng)";return "<p style='font-size:11px;margin:12px 0 0;color:"+col+";'>Prompt-cache health: <b>"+pct+"%</b> of turn input served from cache"+(pct===0?" — the cache is DEAD (stable-half purity leak, see console)":pct<50?" — low; long idle gaps between turns, or a purity leak":"")+".</p>";})()
    +(function(){var np=u.unpriced||0;if(!np)return "";return "<p style='font-size:11px;margin:6px 0 0;color:var(--dng);'>Unpriced calls: <b>"+np+"</b> — tokens recorded under a model id with no MODEL_PRICING entry, so the cost column UNDERCOUNTS real spend (console names the id — #30).</p>";})()
    +(function(){/* #67: display-time only, reads worldState.usage — nothing recorded here */
      var lastB=u.lastSyncBytes,totB=u.syncBytes,posts=u.syncPosts;
      var lastS=lastB?n(Math.round(lastB/1024))+" KB":"—",totS=totB?(totB/1024/1024).toFixed(2)+" MB":"—",postS=posts?n(posts):"—";
      return "<p style='font-size:11px;color:var(--t2);margin:6px 0 0;'>Sync upload: last "+lastS+" &middot; total "+totS+" across "+postS+" posts</p>";
    })()
    +(function(){/* #65 phase 1: read-only archive size — never writes to memory, JSON.stringify is for measurement only */
      if(typeof memory==="undefined"||!memory)return "";
      var a=memory.archive||{};
      var kb=Math.round(JSON.stringify(a).length/1024);
      return "<p style='font-size:11px;color:var(--t2);margin:6px 0 0;'>Memory archive: "+kb+" KB (lore "+n((a.lore||[]).length)+" &middot; decisions "+n((a.decisions||[]).length)+" &middot; chapters "+n((a.chapters||[]).length)+" &middot; superseded "+n((a.superseded||[]).length)+" &middot; coreMemories "+n((a.coreMemories||[]).length)+")</p>";
    })()
    +"<p style='font-size:11px;color:var(--t2);margin:12px 0 0;'>Token counts are exact (API-reported). Cost is an estimate for known Anthropic models; other providers count tokens but contribute $0."+(u.since?" Collecting since "+new Date(u.since).toLocaleDateString()+".":"")+"</p>"
    +"<button id='us-reset' style='width:100%;margin-top:14px;padding:9px;font-size:12px;font-family:var(--font);background:var(--bg2);color:var(--t1);border:1px solid var(--brd2);border-radius:var(--r);cursor:pointer;'>Reset counters (start a fresh measurement window)</button>",
    {maxWidth:560,closeId:"us-x",outside:true});
  document.getElementById("us-reset").addEventListener("click",function(){
    if(worldState){worldState.usage=blankUsage();saveCore();}
    modal.remove();showUsageModal();
  });
}
// ── Connect needed (#818, owner 2026-12-03: "I was trying to load a campaign, and it simply wouldn't work... turns out I
// wasn't 'connected'. We need a warning modal for that case which will allow the user to connect and login if needed.
// Make the modal general so if there's another usecase the work is already done") ─────────────────────────────────
// Cause of the report: Load on a "Cloud only" campaign closed the picker and then said "Connect to server to load it"
// in a toast, and since #772 a toast with a game on screen goes to the Console. Nothing appeared.
// ONE dialog for every action that needs the server. An action asks with its row of CONNECT_USES:
//     if(!needConnection("campaign-load",function(){campLoad(id);}))return;
// Connected, needConnection answers true and the action goes on. Not connected, it opens the dialog and answers
// false; the dialog says what the action is and why it needs the account, offers the two doors (the one used last
// first), and after a sign-in runs the action again by itself. A sign-in that fails is said in the dialog and the
// doors stay. A new use is a row of the table and one line at its action. connectExpired opens the same dialog for a
// session the server no longer takes (a 401), where the device still believes it is connected.
var CONNECT_USES={
  "campaign-load":{what:"load this campaign",why:"This campaign is kept on the server, and this device has no copy of it."},
  "campaign-push":{what:"push this campaign to the cloud",why:"The cloud copy is kept with your account."},
  "campaign-pull":{what:"pull this campaign from the cloud",why:"The cloud copy is kept with your account."},
  "campaign-evict":{what:"remove this device's copy",why:"The cloud copy is what makes removing the local copy safe."},
  "library":{what:"use the character library",why:"The character library is kept with your account."}
};
function connectUse(use){
  if(Object.prototype.hasOwnProperty.call(CONNECT_USES,use))return CONNECT_USES[use];
  console.warn("[connect] no row in CONNECT_USES for \""+use+"\"; the dialog says it in general words");
  return {what:"do that",why:"That needs your account."};
}
function needConnection(use,then){
  if(typeof storageAdapter!=="undefined"&&storageAdapter.isServerMode())return true;
  showConnectModal(use,then,false);return false;
}
function connectExpired(use,then){showConnectModal(use,then,true);}
function connectDenied(err){return /HTTP 401/.test(String(err));}/* the server no longer takes this device's session */
function showConnectModal(use,then,expired){
  var u=connectUse(use),last=(typeof storageAdapter!=="undefined"&&storageAdapter.lastLoginProvider)?storageAdapter.lastLoginProvider():null,doors=[["github","GitHub"],["google","Google"]],h,i;
  if(last==="google")doors.reverse();/* the door used last comes first */
  h="<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;'><span id='cn-title' style='font-size:15px;color:var(--t0);font-weight:bold;'>&#9729; "+(expired?"Your sign-in has expired":"Not connected")+"</span><button id='cn-x' aria-label='Close' style='background:none;border:none;color:var(--t2);font-size:20px;cursor:pointer;'>&#215;</button></div>"
    +"<p id='cn-why' style='margin:0 0 14px;font-size:13px;line-height:1.6;color:var(--t1);'>"+escHtml(u.why)+" "+(expired?"Sign in again to ":"Sign in to ")+escHtml(u.what)+".</p>";
  for(i=0;i<doors.length;i++)h+="<button class='btn-p' id='cn-"+doors[i][0]+"' style='width:100%;margin-bottom:8px;'>Sign in with "+doors[i][1]+"</button>";
  h+="<div id='cn-status' role='status' style='min-height:18px;margin:4px 0 8px;font-size:12px;line-height:1.5;color:var(--t1);'></div>"
    +"<button id='cn-later' style='width:100%;padding:9px;font-size:12px;font-family:var(--font);background:var(--bg2);color:var(--t1);border:1px solid var(--brd2);border-radius:var(--r);cursor:pointer;'>Not now</button>";
  var modal=modalShell("connect-modal",h,{maxWidth:400,z:400,closeId:"cn-x"}),status=document.getElementById("cn-status");
  function open(){return document.getElementById("connect-modal")===modal;}
  document.getElementById("cn-later").addEventListener("click",function(){modal.remove();});
  function door(provider,label){
    document.getElementById("cn-"+provider).addEventListener("click",function(){
      status.style.color="var(--t1)";status.textContent="Finish the "+label+" sign-in in the window that opened.";
      connectToServer(provider,{
        fail:function(said){console.warn("[connect] sign-in failed: "+said);if(open()){status.style.color="var(--dng)";status.textContent=said;}else showToast("Sign-in failed: "+said);},
        then:function(){if(open())modal.remove();if(typeof then==="function")then();}/* signed in: the action that asked goes on by itself */
      });
    });
  }
  for(i=0;i<doors.length;i++)door(doors[i][0],doors[i][1]);
  document.getElementById("cn-"+doors[0][0]).focus();/* the keyboard starts on the first door, not on the close button */
  return modal;
}
// ── The age statement (#910, owner rulings 2026-12-30) ────────────────────────
// An account with no statement (a player who was here before it existed, or one who signed in through the game's own
// dialog and never saw the sign-up page) is asked ONCE per account: the same words as the sign-up page, a box to tick
// and Continue. Asked whenever the account readout says it is owed and the dialog is not already open: at sign-in, at
// start-up, and after a refusal (the turn path refreshes the account; the picture doors ask directly). "Not now" closes
// it; the server goes on refusing turns and pictures, and the next refusal asks again. A failure to record is said in
// the dialog, which stays open. Returns true when the statement is owed.
function ageStatementAsk(){
  if(typeof serverAccount==="undefined"||!ageStatementOwed(serverAccount))return false;
  if(typeof document==="undefined"||document.getElementById("age-modal"))return true;
  var later="width:100%;padding:9px;font-size:12px;font-family:var(--font);background:var(--bg2);color:var(--t1);border:1px solid var(--brd2);border-radius:var(--r);cursor:pointer;";
  var h="<div id='ag-title' style='font-size:15px;color:var(--t0);font-weight:bold;margin-bottom:12px;'>One thing before you play</div>"
    +"<p id='ag-why' style='margin:0 0 14px;font-size:13px;line-height:1.6;color:var(--t1);'>Traffic &amp; Dragons is for adults. Please confirm your age to keep playing. Your campaigns and saves are untouched.</p>"
    +"<label style='display:flex;gap:10px;align-items:center;margin:0 0 14px;font-size:14px;color:var(--t0);cursor:pointer;'><input type='checkbox' id='ag-box' style='width:18px;height:18px;flex:none;'> <span>"+escHtml(AGE_STATEMENT_LABEL)+"</span></label>"
    +"<button class='btn-p' id='ag-ok' style='width:100%;margin-bottom:8px;opacity:.45;' disabled>Continue</button>"
    +"<div id='ag-status' role='status' style='min-height:18px;margin:4px 0 8px;font-size:12px;line-height:1.5;color:var(--t1);'></div>"
    +"<button id='ag-later' style='"+later+"'>Not now</button>";
  var modal=modalShell("age-modal",h,{maxWidth:400,z:410,focusId:"ag-box"}),box=document.getElementById("ag-box"),okBtn=document.getElementById("ag-ok"),status=document.getElementById("ag-status"),sending=false;
  function open(){return document.getElementById("age-modal")===modal;}
  function setOk(off){okBtn.disabled=off;okBtn.style.opacity=off?".45":"";}/* a waiting Continue looks like one */
  box.addEventListener("change",function(){setOk(sending||!box.checked);});
  document.getElementById("ag-later").addEventListener("click",function(){modal.remove();});
  okBtn.addEventListener("click",function(){
    if(sending||!box.checked)return;
    sending=true;setOk(true);box.disabled=true;status.style.color="var(--t1)";status.textContent="Saving your answer.";
    storageAdapter.confirmAge(function(err){
      sending=false;
      if(err){
        var said="Your answer could not be saved: "+err+". Try again.";console.warn("[age] "+said);
        if(open()){box.disabled=false;setOk(!box.checked);status.style.color="var(--dng)";status.textContent=said;}else showToast(said);
        return;
      }
      if(open())modal.remove();
      showToast("Thank you. You can keep playing.");
    });
  });
  return true;
}
// ── Account modal (§3 gateway — the subscription front end, v1.753) ────────────
// Thin DOM shell over GET /api/account (serverAccount cache + a fresh fetch on open).
// Shows who you are, what your subscription allows, how many turns you've used, and the
// GM-routing preference (auto = ride the game server when entitled; byok = always your
// own keys). Sign-out lives here beside the identity it ends.
function showAccountModal(){
  closeAllMenus();
  var connected=typeof storageAdapter!=="undefined"&&storageAdapter.isServerMode();
  var modal=modalShell("account-modal",
    "<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;'><span style='font-size:15px;color:var(--t0);font-weight:bold;'>&#128100; Account</span><button id='ac-x' style='background:none;border:none;color:var(--t2);font-size:20px;cursor:pointer;'>&#215;</button></div>"
    +"<div id='ac-body' style='font-size:13px;color:var(--t1);line-height:1.7;'></div>",
    {maxWidth:420,closeId:"ac-x",outside:true});
  var body=document.getElementById("ac-body");
  function line(label,val){return "<div><span style='color:var(--t2);'>"+label+":</span> "+val+"</div>";}
  function renderRouting(){
    var byok=typeof gmRouting!=="undefined"&&gmRouting==="byok";
    return "<div style='margin-top:14px;border-top:1px solid var(--brd);padding-top:10px;'>"
      +"<label style='display:flex;align-items:center;gap:8px;font-size:12px;cursor:pointer;'><input type='checkbox' id='ac-byok' "+(byok?"checked":"")+" style='accent-color:var(--acc);width:13px;height:13px;cursor:pointer;'/> Always use my own API keys (skip the game server)</label>"
      +"</div>";
  }
  function wireRouting(){
    var cb=document.getElementById("ac-byok");
    if(cb)cb.addEventListener("change",function(){
      gmRouting=this.checked?"byok":"auto";
      store.set(GMROUTE_K,gmRouting);
      showToast(this.checked?"GM turns now use your own keys.":"GM turns ride the game server when your account allows it.");
    });
  }
  if(!connected){
    body.innerHTML="<p style='margin-bottom:12px;'>Not signed in. Sign in to sync campaigns across devices and play on the game server's subscription.</p>"
      +"<button class='btn-p' id='ac-gh' style='width:100%;margin-bottom:8px;'>Sign in with GitHub</button>"
      +"<button class='btn-p' id='ac-gg' style='width:100%;'>Sign in with Google</button>"
      +renderRouting();
    wireRouting();
    var gh=document.getElementById("ac-gh");if(gh)gh.addEventListener("click",function(){modal.remove();connectToServer("github");});
    var gg=document.getElementById("ac-gg");if(gg)gg.addEventListener("click",function(){modal.remove();connectToServer("google");});
    return;
  }
  function render(a){
    var h="";
    h+=line("Signed in as","<b>"+(a.username||"?")+"</b>");
    h+=line("Menus",a.isAdmin?"<b style='color:var(--acc)'>Operator</b> — full Dev menus":"Player — operator rows hidden (#289)");
    h+=accountDoorsHtml(a);/* #610: the sign-in doors, and the Link button while Google is not one of them */
    if(a.entitled){
      h+=line("Subscription","<b style='color:var(--grn)'>"+(a.tierLabel||a.tier)+"</b> ("+a.status+")");
      h+=line("Turns used","<b>"+a.turnsUsed+"</b> of "+a.turnsCap+" in the last 30 days");
      if(a.renders)h+=line("Images",a.renders.exempt?"<b>"+a.renders.used+"</b> this week — operator, uncapped":"<b>"+a.renders.used+"</b> of "+a.renders.cap+" this week"+(a.renders.resetsAt&&a.renders.used>0?" — the oldest frees up "+new Date(a.renders.resetsAt).toLocaleDateString():"")+(a.renders.remaining<=0?" <span style='color:var(--acc)'>— add your own fal.ai key under Render Options to keep rendering</span>":""));/* #381 */
      if(a.narration)h+=line("Narration",a.narration.exempt?"<b>"+Number(a.narration.used).toLocaleString()+"</b> characters this week — operator, uncapped":"<b>"+Number(a.narration.used).toLocaleString()+"</b> of "+Number(a.narration.cap).toLocaleString()+" characters this week"+(a.narration.resetsAt&&a.narration.used>0?" — the oldest frees up "+new Date(a.narration.resetsAt).toLocaleDateString():"")+(a.narration.remaining<=0?" <span style='color:var(--acc)'>— the on-device voice continues meanwhile</span>":""));/* #622 */
      if(a.transcription&&a.transcription.available)h+=line("Dictation",a.transcription.exempt?"<b>"+Math.round(a.transcription.used/60000)+"</b> min of audio today — operator, uncapped":"<b>"+Math.round(a.transcription.used/60000)+"</b> of "+Math.round(a.transcription.cap/60000)+" min of audio today"+(a.transcription.remaining<=0?" <span style='color:var(--acc)'>— typing continues meanwhile</span>":""));/* #625 */
      if(a.periodEnd)h+=line("Access through",new Date(a.periodEnd).toLocaleDateString());
    }else{
      var why=a.reason==="lapsed"?"subscription lapsed — your story is safe; renew to keep playing":"no subscription on this account yet";
      h+=line("Subscription","<span style='color:var(--acc)'>"+why+"</span>");
    }
    h+=renderRouting();
    h+="<button id='ac-signout' style='width:100%;margin-top:14px;padding:9px;font-size:12px;font-family:var(--font);background:var(--bg2);color:var(--t1);border:1px solid var(--brd2);border-radius:var(--r);cursor:pointer;'>Sign out</button>";
    body.innerHTML=h;
    wireRouting();
    var so=document.getElementById("ac-signout");
    if(so)so.addEventListener("click",function(){modal.remove();disconnectFromServer();});
    var lg=document.getElementById("ac-link-google");if(lg)lg.addEventListener("click",function(){lg.disabled=true;lg.textContent="Finish the Google sign-in in the popup\u2026";storageAdapter.linkGoogleToAccount(function(err){modal.remove();if(err)showToast(typeof err==="string"?err:"Linking failed.");else showToast("\u2601 Google is linked \u2014 on the phone, sign in with Google");showAccountModal();});});/* #610 */
  }
  body.innerHTML="<p style='color:var(--t2);'>Loading account&hellip;</p>";
  storageAdapter.fetchAccount(function(err,a){
    if(err){
      /* #610 (the owner's phone, 2026-10-10): a 401 is a DEAD session — expired, or the account it belonged to is gone (the merged-away test
         account) — not an outage. The dialog used to show "Could not reach the server (HTTP 401)" with no button at all, and the badge's
         reconnect led back to the same dialog: a dead end. A dead session shows the doors and a way to forget the stale token. */
      if(/HTTP 401/.test(String(err))){
        body.innerHTML="<p style='margin-bottom:12px;'>Your sign-in on this device has expired, or no longer matches an account. Sign in again — your local game is unaffected.</p>"
          +"<button class='btn-p' id='ac-gh' style='width:100%;margin-bottom:8px;'>Sign in with GitHub</button>"
          +"<button class='btn-p' id='ac-gg' style='width:100%;'>Sign in with Google</button>"
          +"<button id='ac-forget' style='width:100%;margin-top:14px;padding:9px;font-size:12px;font-family:var(--font);background:var(--bg2);color:var(--t1);border:1px solid var(--brd2);border-radius:var(--r);cursor:pointer;'>Forget this sign-in</button>";
        var gh0=document.getElementById("ac-gh");if(gh0)gh0.addEventListener("click",function(){modal.remove();connectToServer("github");});
        var gg0=document.getElementById("ac-gg");if(gg0)gg0.addEventListener("click",function(){modal.remove();connectToServer("google");});
        var fg0=document.getElementById("ac-forget");if(fg0)fg0.addEventListener("click",function(){modal.remove();disconnectFromServer();});
        return;
      }
      // Serve the cached readout if one exists; otherwise say what failed (no silent failures).
      if(typeof serverAccount!=="undefined"&&serverAccount)render(serverAccount);
      else body.innerHTML="<p style='color:var(--dng);'>Could not reach the server ("+err+"). Your local game is unaffected.</p>";
      return;
    }
    render(a);
  });
}
// ── RAG episodic memory toggle (#27 Phase 1 — RAG_MEMORY.md) ───────────────────
// Per-campaign flag on worldState.ragMemory (rides the sync blob, read live each turn —
// the proseAuthor pattern). Modal is built fresh on open so it always reads live state.
// showRagModal removed v1.349 (user call 2026-07-17, after closing #55 on field evidence): episodic
// memory is standard behavior, not a setting. ragEnabled()'s flag machinery + the engine-tested
// flag-off prompt path survive intact (console `worldState.ragMemory=false` = diagnosis-only escape
// hatch; migrateWorldState clears it on next load so it can never silently stick).
// ── Prose style (TODO #23; "Prose Style" since #104 — no author is being imitated) ───────────────────────────────────────────────
function loadProseAuthor(){var v=store.get(PROSE_K);proseAuthor=(typeof v==="string")?v:"leguin";}/* #641: a new player starts in Spare & Mythic (AUTHORS id leguin); a stored choice — the house voice "" included — wins */
// TODO #7 audition surface — the Sound Library modal. Built because the console/one-button route
// was unusable for actually JUDGING these: a 50ms blip you have to wait 45 seconds for and might
// miss entirely is not a review tool (user, 2026-07-18). Three properties make it usable:
//   ① one ▶ per sound, replayable on tap — compare by ear, back to back, in any order;
//   ② a visual PULSE on the row that fires with the audio — you can SEE which one played, so a
//      sound you missed (or that failed to emit) is never ambiguous;
//   ③ Sound.preview() plays even when UI sounds are OFF — clicking ▶ is an explicit request, and
//      it reports honestly (⚠ row) when nothing could be scheduled instead of silently doing nothing.
// DATA-DRIVEN: rows are generated from SOUND_LIB, so adding a sound adds a row for free — no
// per-sound UI code, same registry philosophy as the tag table and the capability bible.
function showSoundModal(){
  closeAllMenus();/* #15④ */
  if(typeof Sound==="undefined"){showToast("Sound library unavailable.");return;}
  var ids=Object.keys(Sound.SOUND_LIB||{});
  // Where each sound fires today — audition without this is judging a noise out of context.
  var WIRED={click_bone:"Every toast (general poke)",click_glass:"Quest · level up · defining moment · combat"};
  var rows="",i,grp=null;
  for(i=0;i<ids.length;i++){
    var id=ids[i],e=Sound.SOUND_LIB[id],w=WIRED[id]||"Not wired yet";
    var unwired=/Not wired/.test(w);
    // Section header whenever the group changes — the click palette is a different KIND of
    // thing from the event motifs and shouldn't read as one undifferentiated list.
    var g=e.group||"event";
    if(g!==grp){grp=g;
      rows+="<div style='font-size:10px;text-transform:uppercase;letter-spacing:.08em;color:var(--acc);padding:14px 0 4px;'>"+(g==="click"?"Click palette — pick by material":"Event sounds")+"</div>";}
    rows+="<div class='snd-row' data-id='"+escHtml(id)+"' style='display:flex;align-items:center;gap:10px;padding:9px 4px;border-bottom:1px solid var(--brd);'>"
      +"<button class='snd-play' data-id='"+escHtml(id)+"' title='Play "+escHtml(id)+"' style='flex-shrink:0;width:30px;height:30px;border-radius:50%;border:1px solid var(--acc);background:none;color:var(--acc);cursor:pointer;font-size:12px;line-height:1;'>&#9654;</button>"
      +"<div style='flex:1;min-width:0;'>"
        +"<div style='font-size:13px;color:var(--t0);'>"+escHtml(id)+"</div>"
        +"<div style='font-size:11px;color:var(--t2);'>"+escHtml(e&&e.label?e.label:"")+"</div>"
      +"</div>"
      +"<div style='flex-shrink:0;font-size:10px;color:"+(unwired?"var(--t2)":"var(--acc)")+";text-align:right;max-width:118px;'>"+escHtml(unwired?"":w)+"</div>"/* wired sounds name where they fire; unwired ones show nothing rather than shouting "Not wired yet" 15 times */
      +"</div>";
  }
  var on=Sound.enabled();
  var modal=modalShell("snd-modal",
    "<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;'><span style='font-size:15px;color:var(--t0);font-weight:bold;'>&#9834; Sound Library</span><button id='snd-x' style='background:none;border:none;color:var(--t2);font-size:20px;cursor:pointer;'>&#215;</button></div>"
    +"<p style='font-size:11px;color:var(--t2);margin:0 0 12px;'>Tap &#9654; to hear a sound — the row flashes as it plays, so a short blip is never ambiguous. Preview works even with UI sounds switched off.</p>"
    +"<div id='snd-rows'>"+rows+"</div>"
    +"<div style='display:flex;align-items:center;gap:10px;margin-top:14px;'>"
      +"<label style='display:flex;align-items:center;gap:8px;flex:1;font-size:12px;font-family:var(--font);color:var(--t1);cursor:pointer;'><input type='checkbox' id='snd-on' "+(on?"checked":"")+" style='accent-color:var(--acc);cursor:pointer;width:13px;height:13px;'/> UI sounds on during play</label>"
      +"<button id='snd-all' style='font-size:11px;font-family:var(--font);background:none;border:1px solid var(--brd2);border-radius:var(--r);color:var(--t2);cursor:pointer;padding:4px 10px;'>Play all</button>"
    +"</div>",
    {align:"flex-start",overlayExtra:"overflow-y:auto;",maxWidth:440,boxExtra:"margin-top:40px;",closeId:"snd-x",outside:true});
  // Pulse the row so the eye confirms what the ear may have missed (property ② above).
  function flash(id,ok){
    var row=modal.querySelector(".snd-row[data-id='"+id+"']");if(!row)return;
    row.style.transition="";row.style.background=ok?"rgba(184,147,90,.28)":"rgba(192,106,90,.28)";
    setTimeout(function(){row.style.transition="background .45s";row.style.background="";},90);
  }
  function playOne(id){
    var ok=Sound.preview(id);
    flash(id,ok);
    if(!ok)showToast("⚠ '"+id+"' could not play — check the console for the reason");
  }
  Array.prototype.forEach.call(modal.querySelectorAll(".snd-play"),function(b){
    b.addEventListener("click",function(){playOne(b.getAttribute("data-id"));});
  });
  document.getElementById("snd-on").addEventListener("change",function(){
    Sound.setEnabled(this.checked);
    eachMenuEl("sound-cb",function(el){el.checked=Sound.enabled();});/* keep the menu checkboxes in step */
  });
  // Play all: 700ms apart — long enough to separate two ~0.5s motifs, short enough to compare.
  document.getElementById("snd-all").addEventListener("click",function(){
    var k;for(k=0;k<ids.length;k++)(function(id,n){setTimeout(function(){if(document.getElementById("snd-modal"))playOne(id);},n*700);})(ids[k],k);
  });
}
/* #408 ⑥ (owner rulings 2026-09-14): the HOUSE DESIGN modal — the player's hand on their own house. The form is the
   AUTHORITY: it writes through layoutSetByPlayer (replaces any GM record, stamps by:"player") and pins stash rows through
   stashSetRoom (the room is an additive field; the item's name is never touched). Thin DOM shell over those two pure
   writers; every refusal they return is shown in the modal, never swallowed. Opened from the stash panel. */
function showHouseDesignModal(){
  closeAllMenus();/* #15④ */
  if(!worldState||!worldState.character||typeof villageHouseKey!=="function"||typeof kindDef!=="function"||!kindDef().stashQuantities){showToast("House design is a village feature.");return;}
  var hk=(typeof locResolve==="function")?locResolve(villageHouseKey(worldState.character.name)):villageHouseKey(worldState.character.name);
  var node=(typeof memory!=="undefined"&&memory&&memory.map)?memory.map.nodes[hk]:null;
  if(!node){showToast("Your house is not on the map yet — enter the village first.");return;}
  var SIZES=(typeof LAYOUT_SIZES!=="undefined")?LAYOUT_SIZES:["tiny","small","medium","large"];
  var rooms=(node.layout&&node.layout.rooms&&node.layout.rooms.length)?node.layout.rooms.map(function(r){return {name:r.name,size:r.size,features:r.features||"",to:(r.to||[]).slice()};}):[{name:"main room",size:"small",features:"",to:["outside"]}];
  var stash=(typeof villageStash==="function")?villageStash(hk):[];
  var pins={};stash.forEach(function(s){pins[s.name]=s.room||"";});
  var inp="style='width:100%;box-sizing:border-box;font-family:var(--font);font-size:12px;background:var(--bg2,rgba(255,255,255,.04));border:1px solid var(--brd);border-radius:var(--r);color:var(--t0);padding:5px 7px;'";
  function roomRows(){
    var h="",i;
    for(i=0;i<rooms.length;i++){var r=rooms[i];
      h+="<div class='hd-room' data-i='"+i+"' style='display:grid;grid-template-columns:1.2fr .8fr 1.6fr 1.4fr auto;gap:6px;align-items:center;padding:6px 0;border-bottom:1px solid var(--brd);'>"
        +"<input data-f='name' value='"+escHtml(r.name)+"' placeholder='room' "+inp+">"
        +"<select data-f='size' "+inp+">"+SIZES.map(function(s){return "<option value='"+s+"'"+(s===r.size?" selected":"")+">"+s+"</option>";}).join("")+"</select>"
        +"<input data-f='features' value='"+escHtml(r.features)+"' placeholder='fixed features (hearth, bed…)' "+inp+">"
        +"<input data-f='to' value='"+escHtml(r.to.join(", "))+"' placeholder='opens onto (rooms, outside)' "+inp+">"
        +"<button class='hd-del' data-i='"+i+"' title='Remove room' style='background:none;border:none;color:var(--t2);cursor:pointer;font-size:14px;'>&times;</button>"
        +"</div>";}
    return h;
  }
  function pinRows(){
    if(!stash.length)return "<div style='font-size:11px;color:var(--t2);font-style:italic;padding:4px 0;'>Nothing is in the house yet — things you leave here can be placed in a room.</div>";
    var names=rooms.map(function(r){return r.name;});
    return stash.map(function(s){var cur=pins[s.name]||"",room=cur.split(",")[0].trim(),spot=cur.indexOf(",")>=0?cur.slice(cur.indexOf(",")+1).trim():"";
      return "<div class='hd-pin' data-item='"+escHtml(s.name)+"' style='display:grid;grid-template-columns:1.4fr 1fr 1.4fr;gap:6px;align-items:center;padding:5px 0;border-bottom:1px solid var(--brd);'>"
        +"<div style='font-size:12px;color:var(--t0);'>"+escHtml(s.name)+(s.qty>1?" &times;"+s.qty:"")+"</div>"
        +"<select data-f='room' "+inp+"><option value=''>(not placed)</option>"+names.map(function(n){return "<option value='"+escHtml(n)+"'"+(n.toLowerCase()===room.toLowerCase()?" selected":"")+">"+escHtml(n)+"</option>";}).join("")+"</select>"
        +"<input data-f='spot' value='"+escHtml(spot)+"' placeholder='where in the room (on the mantle…)' "+inp+">"
        +"</div>";}).join("");
  }
  function readRooms(m){return Array.prototype.map.call(m.querySelectorAll(".hd-room"),function(row){return {name:row.querySelector("[data-f=name]").value,size:row.querySelector("[data-f=size]").value,features:row.querySelector("[data-f=features]").value,to:row.querySelector("[data-f=to]").value};});}
  function readPins(m){var out={};Array.prototype.forEach.call(m.querySelectorAll(".hd-pin"),function(row){var rm=row.querySelector("[data-f=room]").value,sp=row.querySelector("[data-f=spot]").value.trim();out[row.getAttribute("data-item")]=rm?(rm+(sp?", "+sp:"")):"";});return out;}
  function render(){
    var modal=modalShell("house-modal",
      "<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;'><span style='font-size:15px;color:var(--t0);font-weight:bold;'>&#9998; Design your house</span><button id='hd-x' style='background:none;border:none;color:var(--t2);cursor:pointer;font-size:18px;'>&times;</button></div>"
      +"<p style='font-size:11px;color:var(--t2);margin:0 0 10px;'>Rooms and how they connect — no measurements. The GM reads this every turn you are home and may not invent a room or a door that is not here. What you write here is the record; the GM cannot redecorate.</p>"
      +"<div id='hd-rooms'>"+roomRows()+"</div>"
      +"<button id='hd-add' style='font-size:11px;font-family:var(--font);background:none;border:1px solid var(--brd2);border-radius:var(--r);color:var(--t2);cursor:pointer;padding:4px 10px;margin:8px 0 14px;'>+ Add a room</button>"
      +"<div style='font-size:10px;text-transform:uppercase;letter-spacing:.08em;color:var(--acc);padding:6px 0 4px;'>Your things, and where they sit</div>"
      +"<div id='hd-pins'>"+pinRows()+"</div>"
      +"<div id='hd-err' style='color:var(--warn,#c06a5a);font-size:12px;min-height:16px;margin-top:10px;'></div>"
      +"<div style='display:flex;justify-content:flex-end;gap:8px;margin-top:8px;'><button id='hd-cancel' style='font-size:12px;font-family:var(--font);background:none;border:1px solid var(--brd2);border-radius:var(--r);color:var(--t2);cursor:pointer;padding:6px 12px;'>Cancel</button><button id='hd-save' style='font-size:12px;font-family:var(--font);background:var(--acc);border:1px solid var(--acc);border-radius:var(--r);color:var(--bg,#111);cursor:pointer;padding:6px 14px;font-weight:bold;'>Save the house</button></div>",
      {align:"flex-start",overlayExtra:"overflow-y:auto;",maxWidth:640,boxExtra:"margin-top:30px;",closeId:"hd-x",outside:true});
    Array.prototype.forEach.call(modal.querySelectorAll(".hd-del"),function(b){b.addEventListener("click",function(){rooms=readRooms(modal).map(function(r){return {name:r.name,size:r.size,features:r.features,to:String(r.to).split(",").map(function(s){return s.trim();}).filter(Boolean)};});var p=readPins(modal);Object.keys(p).forEach(function(k){pins[k]=p[k];});rooms.splice(+b.getAttribute("data-i"),1);if(!rooms.length)rooms=[{name:"main room",size:"small",features:"",to:["outside"]}];render();});});
    document.getElementById("hd-add").addEventListener("click",function(){rooms=readRooms(modal).map(function(r){return {name:r.name,size:r.size,features:r.features,to:String(r.to).split(",").map(function(s){return s.trim();}).filter(Boolean)};});var p=readPins(modal);Object.keys(p).forEach(function(k){pins[k]=p[k];});rooms.push({name:"",size:"small",features:"",to:[rooms[0]?rooms[0].name:"outside"]});render();});
    document.getElementById("hd-cancel").addEventListener("click",function(){modal.remove();});
    document.getElementById("hd-save").addEventListener("click",function(){
      var err=document.getElementById("hd-err");err.textContent="";
      var r=layoutSetByPlayer(hk,readRooms(modal));
      if(!r.ok){err.textContent="Not saved — "+r.reason;return;}
      var p=readPins(modal),refused=[];
      Object.keys(p).forEach(function(nm){var s=stashSetRoom(hk,nm,p[nm]||null);if(!s.ok)refused.push(nm+": "+s.reason);});
      /* the record is written; a failing persist or panel refresh must be LOUD, never leave the form stuck open */
      var persistErr=null;
      try{if(typeof saveAll==="function")saveAll();}catch(e1){persistErr=e1;if(typeof console!=="undefined")console.error("[house] saveAll failed after the design was written: "+(e1&&e1.message),e1);}
      try{if(typeof syncUI==="function")syncUI();}catch(e2){if(typeof console!=="undefined")console.error("[house] syncUI failed after the design was written: "+(e2&&e2.message),e2);}
      if(refused.length){err.textContent="Rooms saved ("+r.rooms+"); some things could not be placed — "+refused.join("; ");return;}
      showToast(persistErr?"⚠ House recorded, but saving failed — "+persistErr.message:"House saved — "+r.rooms+" room"+(r.rooms>1?"s":"")+".");modal.remove();
    });
  }
  render();
}
function showProseModal(){
  closeAllMenus();/* #15④ */
  var sel=(worldState&&worldState.proseAuthor!=null)?worldState.proseAuthor:(proseAuthor||"");
  function rows(){return radioRowsHTML("pr-row",visibleAuthors(AUTHORS,sel),sel,function(a,s){/* #104: retired voices stay off the list unless this campaign already runs in one */
    return "<div><div style='font-size:13px;color:"+(s?"var(--acc)":"var(--t1)")+";'>"+escHtml(a.nm)+(a.profane?" <span style=\"font-size:10px;color:var(--t2);\">· 18+ for full voice</span>":"")+"</div>"
      +(a.blurb?"<div style='font-size:11px;color:var(--t2);margin-top:2px;'>"+escHtml(a.blurb)+"</div>":"")+"</div>";
  },{align:"flex-start",dotTop:true});}
  var modal=modalShell("prose-modal",/* #14 */
    "<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;'><span style='font-size:15px;color:var(--t0);font-weight:bold;'>✍ Prose Style</span><button id='pr-x' style='background:none;border:none;color:var(--t2);font-size:20px;cursor:pointer;'>&#215;</button></div>"
    +"<p style='font-size:11px;color:var(--t2);margin:0 0 14px;'>The GM writes every line in this voice. Takes effect on the next turn — switch any time.</p>"
    +"<div id='pr-rows'>"+rows()+"</div>"
    +"<button id='pr-save' style='width:100%;padding:10px;font-size:13px;font-family:var(--font);background:var(--acc);color:var(--on-acc);border:none;border-radius:var(--r);cursor:pointer;font-weight:bold;margin-top:8px;'>Save</button>",
    {align:"flex-start",overlayExtra:"overflow-y:auto;",maxWidth:440,boxExtra:"margin-top:40px;",closeId:"pr-x",outside:true});
  function refresh(){radioRowsRefresh(modal,"pr-row",sel,"div>div");}/* #15① — "div>div" preserved verbatim, see radioRowsRefresh note */
  Array.prototype.forEach.call(modal.querySelectorAll(".pr-row"),function(row){row.addEventListener("click",function(){sel=this.getAttribute("data-id");refresh();});});
  document.getElementById("pr-save").addEventListener("click",function(){
    proseAuthor=sel;store.set(PROSE_K,sel);   // device default for new/unset campaigns
    if(worldState){worldState.proseAuthor=sel;if(typeof saveAll==="function")saveAll();} // pin to THIS campaign; rides the sync blob across devices
    var a=null,i;for(i=0;i<AUTHORS.length;i++){if(AUTHORS[i].id===sel){a=AUTHORS[i];break;}}
    showToast(sel?("Prose voice: "+(a?a.nm:sel)+(worldState?" · this campaign":"")):"Prose voice: house default");
    modal.remove();
  });
}
// ── #81: item-canon confirm — the ONLY path from an [ITEM_DEF:] proposal to canon ────────────
// #215: the reward-claim modal. Thin veneer over rewardClaimAccept/rewardClaimDecline
// (helpers.js — the pure, engine-tested writers). Shown when a dispute shelves owing the player
// a reward, and re-surfaced on boot/campaign load like the item-def queue, so a claim can never
// be lost by closing the tab. The DOUBT IS STATED: this reward was withheld because the GM's
// account of the scene did not hold up, so it may not have been earned. The player rules.
function showRewardClaimModal(){
  var pend=(worldState&&worldState.pendingRewardClaims)||[];
  if(!pend.length)return;
  function rowsHtml(){
    var h="",i;
    for(i=0;i<pend.length;i++){var p=pend[i];
      var sum=(typeof w2WithheldSummary==="function")?w2WithheldSummary(p.tokens):p.tokens.join(", ");
      var why=(typeof w2RefusalCopy==="function")?w2RefusalCopy(p.reason):p.reason;
      h+="<div style='border:1px solid var(--brd2);border-radius:var(--r);padding:12px;margin-bottom:10px;background:var(--bg2);'>"
        +"<div style='font-size:14px;color:var(--acc);font-weight:bold;'>"+escHtml(sum||"(nothing recorded)")+"</div>"
        +"<div style='font-size:11.5px;color:var(--t1);margin:6px 0 3px;'>Held back around <b>"+escHtml(p.subject)+"</b> on turn "+escHtml(String(p.turn))+".</div>"
        +"<div style='font-size:11px;color:var(--t2);margin:0 0 10px;'>Why it was held: "+escHtml(why)+".</div>"
        +"<div style='display:flex;gap:8px;'>"
        +"<button class='rc-acc' data-id='"+escHtml(p.id)+"' style='flex:1;padding:8px;font-size:12px;font-family:var(--font);background:var(--acc);color:var(--on-acc);border:none;border-radius:var(--r);cursor:pointer;font-weight:bold;'>Award it</button>"
        +"<button class='rc-dec' data-id='"+escHtml(p.id)+"' style='flex:1;padding:8px;font-size:12px;font-family:var(--font);background:none;color:var(--t1);border:1px solid var(--brd2);border-radius:var(--r);cursor:pointer;'>Let it go</button>"
        +"</div></div>";}
    return h;
  }
  var modal=modalShell("rewardclaim-modal",
    "<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;'><span style='font-size:15px;color:var(--t0);font-weight:bold;'>\u2726 A reward is waiting on your call</span><button id='rc-x' style='background:none;border:none;color:var(--t2);font-size:20px;cursor:pointer;'>&#215;</button></div>"
    +"<p style='font-size:11px;color:var(--t2);margin:0 0 14px;line-height:1.5;'>The engine held these back because the GM\u2019s account of the scene didn\u2019t hold up, and the GM never sorted it out. They may still be yours \u2014 or they may have been paid for something that never happened. Your call. Closing this keeps them waiting.</p>"
    +"<div id='rc-rows'>"+rowsHtml()+"</div>",
    {align:"flex-start",overlayExtra:"overflow-y:auto;",maxWidth:420,boxExtra:"margin-top:40px;",closeId:"rc-x",outside:true});
  function wire(){
    Array.prototype.forEach.call(modal.querySelectorAll(".rc-acc"),function(b){b.addEventListener("click",function(){
      rewardClaimAccept(this.getAttribute("data-id"));
      pend=(worldState&&worldState.pendingRewardClaims)||[];
      if(!pend.length){modal.remove();if(typeof syncUI==="function")syncUI();return;}
      document.getElementById("rc-rows").innerHTML=rowsHtml();wire();
    });});
    Array.prototype.forEach.call(modal.querySelectorAll(".rc-dec"),function(b){b.addEventListener("click",function(){
      if(rewardClaimDecline(this.getAttribute("data-id")))showToast("Left as it stands.");
      pend=(worldState&&worldState.pendingRewardClaims)||[];
      if(!pend.length){modal.remove();return;}
      document.getElementById("rc-rows").innerHTML=rowsHtml();wire();
    });});
  }
  wire();
}
// Thin veneer over itemDefAccept/itemDefDecline (helpers.js — the pure, engine-tested writers).
// Lists every pending proposal with its full fixed-attribute definition; Accept writes the
// write-once overlay entry, Decline drops it loudly. Re-renders in place until the queue is
// empty, then closes. Proposals ride the save (worldState.pendingItemDefs), so an unanswered
// queue re-surfaces via init()/campLoad rather than vanishing with the session.
function showItemDefConfirmModal(opts){/* #382: opts.returnToSheet — opened from the sheet's inventory, the sheet comes back when the queue empties or the modal closes */
  var pend=(worldState&&worldState.pendingItemDefs)||[],_back=!!(opts&&opts.returnToSheet);
  function done(){modal.remove();if(_back){if(!(typeof refreshCharSheetInPlace==="function"&&refreshCharSheetInPlace())&&typeof showCharSheet==="function")showCharSheet();}}/* #382b: the sheet stayed open underneath — refresh it in place (sections and scroll kept); reopen only if it was closed meanwhile */
  if(!pend.length)return;
  function rowsHtml(){
    var h="",i,ci;
    for(i=0;i<pend.length;i++){var p=pend[i];
      /* #157: inventory-category checkboxes, seeded from the proposal (its array when present,
         else the primary category). The PRIMARY category is locked on — the scalar mechanics
         contract stays authoritative; the player may only ADD applicable sections (Sol §7.4). */
      var _sel={},_seed=(p.entry.inventoryCategories instanceof Array&&p.entry.inventoryCategories.length)?p.entry.inventoryCategories:[p.entry.category];
      for(ci=0;ci<_seed.length;ci++)_sel[_seed[ci]]=1;
      var cats="";
      for(ci=0;ci<INVENTORY_CATEGORY_REGISTRY.length;ci++){var _c=INVENTORY_CATEGORY_REGISTRY[ci],_prim=_c.id===p.entry.category;
        cats+="<label style='font-size:10.5px;color:var(--t1);margin-right:9px;white-space:nowrap;'><input type='checkbox' class='idf-cat' data-key='"+escHtml(p.key)+"' value='"+_c.id+"'"+(_sel[_c.id]||_prim?" checked":"")+(_prim?" disabled":"")+" style='vertical-align:middle;margin-right:3px;'>"+escHtml(_c.label)+"</label>";}
      var _shadow=(typeof itemDefShadowNote==="function")?itemDefShadowNote(p.key):"";/* #285: replacing a curated organize-only entry is said out loud, never silent */
      h+="<div style='border:1px solid var(--brd2);border-radius:var(--r);padding:12px;margin-bottom:10px;background:var(--bg2);'>"
        +"<div style='font-size:13px;color:var(--t0);font-weight:bold;'>"+escHtml(p.name)+"</div>"
        +(p.entry.description?"<div style='font-size:12px;color:var(--t1);margin-top:6px;'>Description · "+escHtml(p.entry.description)+"</div>":"")
        +"<div style='font-size:12px;color:var(--t1);margin-top:6px;'>Effect · "+escHtml(p.entry.effect)+"</div>"
        +"<div style='font-size:11px;color:var(--t2);margin:4px 0 8px;'>"+escHtml(p.entry.category)+(p.entry.magical===true?" · &#10022; Magical":"")+(p.entry.weight!=null?" · "+escHtml(String(p.entry.weight))+" lb":"")+" · Uses "+escHtml(p.entry.uses)+" · Value "+escHtml(p.entry.value)+"</div>"
        +(_shadow?"<div style='font-size:10.5px;color:var(--acc);margin:0 0 8px;'>⚠ "+escHtml(_shadow)+"</div>":"")
        +"<div style='margin:0 0 9px;line-height:1.9;'><span style='font-size:10px;color:var(--t2);letter-spacing:.5px;text-transform:uppercase;margin-right:8px;'>Files under</span>"+cats+"</div>"
        +"<div style='display:flex;gap:8px;'>"
        +"<button class='idf-acc' data-key='"+escHtml(p.key)+"' style='flex:1;padding:8px;font-size:12px;font-family:var(--font);background:var(--acc);color:var(--on-acc);border:none;border-radius:var(--r);cursor:pointer;font-weight:bold;'>Accept as canon</button>"
        +"<button class='idf-dec' data-key='"+escHtml(p.key)+"' style='flex:1;padding:8px;font-size:12px;font-family:var(--font);background:none;color:var(--t1);border:1px solid var(--brd2);border-radius:var(--r);cursor:pointer;'>Decline</button>"
        +"</div></div>";}
    return h;
  }
  var modal=modalShell("itemdef-modal",
    "<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;'><span style='font-size:15px;color:var(--t0);font-weight:bold;'>⚗ Item canon proposed</span><button id='idf-x' style='background:none;border:none;color:var(--t2);font-size:20px;cursor:pointer;'>&#215;</button></div>"
    +"<p style='font-size:11px;color:var(--t2);margin:0 0 14px;'>The GM proposes fixed mechanics for these items. Accepted definitions become permanent campaign canon (re-injected every turn, shown in tooltips); declined ones are dropped. Closing keeps them pending.</p>"
    +"<div id='idf-rows'>"+rowsHtml()+"</div>",
    {align:"flex-start",overlayExtra:"overflow-y:auto;",maxWidth:440,boxExtra:"margin-top:40px;",closeId:"idf-x",outside:true,onClose:done,z:400});/* #382b: above the sheet (z 300) */
  function wire(){
    Array.prototype.forEach.call(modal.querySelectorAll(".idf-acc"),function(b){b.addEventListener("click",function(){
      var k=this.getAttribute("data-key");
      /* #157: collect the checked sections in REGISTRY order onto the pending entry before the
         accept writes it — the primary category always rides (its box is locked+checked). */
      var _pi,_pp=null,_pl=(worldState&&worldState.pendingItemDefs)||[];
      for(_pi=0;_pi<_pl.length;_pi++){if(_pl[_pi].key===k){_pp=_pl[_pi];break;}}
      if(_pp){
        var _checked={},_boxes=modal.querySelectorAll(".idf-cat[data-key='"+k.replace(/'/g,"\\'")+"']"),_bi;
        for(_bi=0;_bi<_boxes.length;_bi++){if(_boxes[_bi].checked||_boxes[_bi].disabled)_checked[_boxes[_bi].value]=1;}
        _checked[_pp.entry.category]=1;
        var _arr=[],_ci2;
        for(_ci2=0;_ci2<INVENTORY_CATEGORY_REGISTRY.length;_ci2++){if(_checked[INVENTORY_CATEGORY_REGISTRY[_ci2].id])_arr.push(INVENTORY_CATEGORY_REGISTRY[_ci2].id);}
        _pp.entry.inventoryCategories=_arr;
      }
      if(itemDefAccept(k)){updateInvPanel();showToast("⚗ Item canon accepted");}/* Classification changes immediately, even while more proposals keep this dialog open. */
      pend=(worldState&&worldState.pendingItemDefs)||[];
      if(!pend.length){done();return;}
      document.getElementById("idf-rows").innerHTML=rowsHtml();wire();
    });});
    Array.prototype.forEach.call(modal.querySelectorAll(".idf-dec"),function(b){b.addEventListener("click",function(){
      var k=this.getAttribute("data-key");
      if(itemDefDecline(k))showToast("Item definition declined");
      pend=(worldState&&worldState.pendingItemDefs)||[];
      if(!pend.length){done();return;}
      document.getElementById("idf-rows").innerHTML=rowsHtml();wire();
    });});
  }
  wire();
}
// ── Quest journal ─────────────────────────────────────────────────────────────
function _questJournalBusy(){if(typeof busy!=="undefined"&&busy){if(typeof showToast==="function")showToast("Wait for the GM's turn to finish.");return true;}return false;}
function showQuestModal(){
  var ql=(worldState&&worldState.questLog)||[];
  function objList(q){if(!q.objectives||!q.objectives.length)return"";var h="<div style='margin-top:6px;'>",oj;for(oj=0;oj<q.objectives.length;oj++){var o=q.objectives[oj];h+="<div style='font-size:12px;color:"+(o.done?"var(--t2)":"var(--t1)")+";margin:2px 0;'>"+(o.done?"☑":"☐")+" "+escHtml(o.text)+(o.optional?" <span style='color:var(--t2);'>(optional)</span>":"")+"</div>";}return h+"</div>";}
  var offeredHtml="",activeHtml="",i;
  for(i=0;i<ql.length;i++){var q=ql[i];
    if(q.status==="offered"){
      offeredHtml+="<div style='border:1px solid var(--brd2);border-radius:var(--r);padding:12px;margin-bottom:10px;background:var(--bg2);'>"
        +"<div style='font-size:14px;color:var(--t0);font-weight:bold;'>"+escHtml(q.title)+"</div>"
        +(q.desc?"<div style='font-size:12px;color:var(--t2);margin-top:3px;'>"+escHtml(q.desc)+"</div>":"")+objList(q)
        +"<div style='display:flex;gap:8px;margin-top:10px;'>"
        +"<button class='qa' data-qacc='"+escHtml(q.title)+"' style='background:var(--acc);color:var(--on-acc);border:none;font-weight:bold;'>Accept</button>"
        +"<button class='qa' data-qdec='"+escHtml(q.title)+"'>Decline</button></div></div>";
    }else if(q.status==="active"){
      // #229: two per-quest actions (owner request 2026-08-24). Suggest completion = a GM review
      // call (suggestQuestCompletion, game.js) that checks achieved objectives off and explains
      // itself in a decisions modal; Abandon = confirm → abandonQuestState (api.js). Active
      // quests only — offered quests keep Accept/Decline, and neither action means anything there.
      activeHtml+="<div style='border-bottom:1px solid var(--brd);padding:10px 0;'>"
        +"<div style='font-size:14px;color:var(--t0);'>"+escHtml(q.title)+"</div>"
        +(q.desc?"<div style='font-size:12px;color:var(--t2);margin-top:3px;'>"+escHtml(q.desc)+"</div>":"")+objList(q)
        +"<div style='display:flex;gap:8px;margin-top:10px;'>"
        +"<button class='qa' data-qsug='"+escHtml(q.title)+"' title='Ask the GM to review this quest against the story so far: objectives already achieved get checked off, and if the end condition has truly happened the quest completes with its rewards. Shows the reasoning afterward.'>Suggest completion</button>"
        +"<button class='qa' data-qaband='"+escHtml(q.title)+"' title='Drop this quest deliberately: it moves to History as abandoned and the GM stops steering toward it. It can only ever return as a fresh offer. Asks for confirmation.'>Abandon quest</button></div></div>";
    }
  }
  var arch=(memory&&memory.quests)?Object.keys(memory.quests).map(function(k){return memory.quests[k];}):[];
  // History entries render like Active ones — desc + the objective checklist — but collapsed
  // (user call 2026-08-07: a quest completing a few turns after its last objective reads as
  // "WTH, how?" when History shows only a title; the checklist IS the how). archiveQuest has
  // always kept desc/objectives; older or declined records may lack either — degrade to the
  // old title-only line inside the summary, never break.
  // #235: "abandoned" has three authors (player drop / arc wall / a never-accepted hook lapsing
  // with its arc) and the bare status rendered all three identically — beside an Abandon button
  // whose own tooltip teaches that abandoned means the PLAYER's deliberate drop. The label comes
  // from the one pure renderer (questArchiveWording, helpers.js); a legacy record with no `by`
  // still reads the old neutral "abandoned".
  var histHtml="";for(i=0;i<arch.length;i++){var aq=arch[i];var clr=aq.status==="completed"?"var(--grn)":aq.status==="failed"?"var(--red)":"var(--t2)";var sym=aq.status==="completed"?"✓":aq.status==="failed"?"✗":"—";
    var qLbl=aq.status==="abandoned"?questArchiveWording(aq).label:aq.status;
    histHtml+="<details style='padding:3px 0;'>"
      +"<summary style='cursor:pointer;font-size:12px;color:var(--t2);'><span style='color:"+clr+";'>"+sym+"</span> "+escHtml(aq.title)+" <span style='font-size:10px;'>("+escHtml(qLbl)+(aq.turn?" · t"+aq.turn:"")+")</span></summary>"
      +(aq.desc?"<div style='font-size:12px;color:var(--t2);margin:4px 0 0 16px;'>"+escHtml(aq.desc)+"</div>":"")
      +"<div style='margin-left:16px;'>"+objList(aq)+"</div>"
      +"</details>";}
  var body=worldState&&worldState.blueprintName?"<div style='font-size:12px;color:var(--t2);margin-bottom:12px;'>Started from "+escHtml(worldState.blueprintName)+" · "+escHtml(worldState.blueprintEdition?BlueprintEdition.label(worldState.blueprintEdition):"Version not recorded")+"</div>":"";
  if(offeredHtml)body+="<div style='font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--warn);margin:2px 0 8px;'>⚑ Opportunities</div>"+offeredHtml;
  /* #325c (owner call 2026-09-03): the journal is the deliberate place to call for the ending — shown whenever
     the spine is told and the campaign is open, snooze or not, so loose ends can be sorted first and the
     denouement asked for from here. Routes to the same decision modal as the fourth button. */
  if(typeof spineTold==="function"&&spineTold()&&!(typeof campaignEnded==="function"&&campaignEnded())){
    body+="<div style='border:1px solid var(--acc);border-radius:var(--r);padding:12px;margin-bottom:12px;background:var(--bg2);'>"
      +"<div style='font-size:14px;color:var(--t0);font-weight:bold;'>The tale is told</div>"
      +"<div style='font-size:12px;color:var(--t2);margin-top:3px;'>Every act of "+escHtml((worldState&&worldState.campName)||"this campaign")+" is complete. Tie off what you like, then call for the ending here.</div>"
      +"<div style='display:flex;gap:8px;margin-top:10px;'><button class='qa' id='qm-ending' style='background:var(--acc);color:var(--on-acc);border:none;font-weight:bold;'>Write the ending</button></div></div>";
  }
  /* #671 (owner 2026-10-27): THE STORY SO FAR — the recap a returning player needs, above everything else. The paragraph
     and the where-you-stand line are the model's (refreshSynopsis, game.js — written after an arc or act completes, or by
     the Refresh button here, never on a quest); the by-act list underneath is derived (synopsisGroups, helpers.js), the
     receipt. A save without a recap says so and offers the button — never a blank. One renderer, synopsisBlockHtml. */
  var _synB=synopsisBasis();body+=synopsisBlockHtml(worldState&&worldState.synopsis||null,synopsisGroups(_synB),synopsisNowLines(_synB),worldState&&worldState.turn);
  /* #426: the player's own stake, written at Begin — theirs, so it spoils nothing. */
  var _stk=(worldState&&worldState.stake)?String(worldState.stake).trim():"";
  if(_stk)body+="<div style='font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--t2);margin:2px 0 6px;'>Your stake</div><div style='font-size:12px;color:var(--t1);line-height:1.5;margin-bottom:8px;'>"+escHtml(_stk)+"</div>";
  body+="<div style='font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--acc);margin:14px 0 8px;'>Active</div>"+(activeHtml||"<div style='font-size:12px;color:var(--t2);font-style:italic;'>No active quests.</div>");
  if(histHtml)body+="<div style='font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--t2);margin:14px 0 8px;'>History</div>"+histHtml;
  var modal=modalShell("quest-modal",/* #14 */
    "<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;'><span style='font-size:16px;color:var(--t0);font-weight:bold;'>Quest Journal</span><button id='qm-x' style='background:none;border:none;color:var(--t2);font-size:22px;cursor:pointer;'>&#215;</button></div>"+body,
    {align:"flex-start",overlayExtra:"overflow-y:auto;",maxWidth:480,boxExtra:"margin-top:40px;",closeId:"qm-x",outside:true});
  // Wire by TITLE, not render-time index (audit E24): applyMuts can splice the questLog while the
  // modal is open (a completed quest archives), and an index baked into onclick would then hit the
  // wrong quest — declineQuest could even archive a still-active quest.
  var _qmEnd=modal.querySelector("#qm-ending");if(_qmEnd)_qmEnd.addEventListener("click",function(){modal.remove();if(typeof showEndingOfferModal==="function")showEndingOfferModal();});/* #325c */
  var _synBtn=modal.querySelector("#qm-syn-refresh");if(_synBtn)_synBtn.addEventListener("click",function(){/* #671: the wait ticks on the status line; a success repaints the journal, a failure names its reason there and keeps the old recap */
    var _st=modal.querySelector("#qm-syn-status");_synBtn.disabled=true;
    refreshSynopsis("button",{statusEl:_st,onError:function(why){if(_st)_st.innerHTML="<span style='color:var(--red);'>"+escHtml(why)+"</span>";},onDone:function(ok){if(!document.getElementById("quest-modal"))return;if(ok)showQuestModal();else _synBtn.disabled=false;}});
  });
  Array.prototype.forEach.call(modal.querySelectorAll("[data-qacc]"),function(b){b.addEventListener("click",function(){acceptQuest(b.getAttribute("data-qacc"));});});
  Array.prototype.forEach.call(modal.querySelectorAll("[data-qdec]"),function(b){b.addEventListener("click",function(){declineQuest(b.getAttribute("data-qdec"));});});
  // #229 — wired by TITLE like the pair above (audit E24: applyMuts can splice while open).
  Array.prototype.forEach.call(modal.querySelectorAll("[data-qsug]"),function(b){b.addEventListener("click",function(){
    if(_questJournalBusy())return;
    modal.remove();suggestQuestCompletion(b.getAttribute("data-qsug"));
  });});
  Array.prototype.forEach.call(modal.querySelectorAll("[data-qaband]"),function(b){b.addEventListener("click",function(){_confirmAbandonQuest(b.getAttribute("data-qaband"));});});
}
// #229: the Abandon confirmation (state op = abandonQuestState, api.js — this is only the shell).
function _confirmAbandonQuest(title){
  if(_questJournalBusy())return;
  var m=modalShell("quest-abandon-confirm",
    "<div style='font-size:15px;color:var(--t0);font-weight:bold;margin-bottom:10px;'>Abandon quest?</div>"
    +"<div style='font-size:13px;color:var(--t1);margin-bottom:6px;'>"+escHtml(title)+"</div>"
    +"<div style='font-size:12px;color:var(--t2);margin-bottom:14px;'>The quest moves to History as abandoned and the GM stops steering toward it. It can only ever come back as a fresh offer for you to accept or refuse.</div>"
    +"<div style='display:flex;gap:8px;justify-content:flex-end;'>"
    +"<button class='qa' id='qab-no'>Cancel</button>"
    +"<button class='qa' id='qab-yes' style='background:var(--red);color:#fff;border:none;font-weight:bold;'>Abandon</button></div>",
    {z:320,maxWidth:380,closeId:"qab-no",outside:true});
  var yes=document.getElementById("qab-yes");
  if(yes)yes.addEventListener("click",function(){
    if(_questJournalBusy())return;
    m.remove();
    if(abandonQuestState(title)){saveAll();if(typeof syncUI==="function")syncUI();if(typeof showToast==="function")showToast("Quest abandoned: "+title);}
    else if(typeof showToast==="function")showToast("Could not abandon — quest not found or not active.");
    showQuestModal();
  });
}
// #229: the decisions modal — what the completion review changed, and the GM's reasoning.
// Rendered from applyMuts' muts lines (ground truth of what actually happened) + cleanTxt prose.
function showQuestDecisionsModal(title,changed,explanation){
  var chHtml=changed&&changed.length
    ?changed.map(function(c){return "<div style='font-size:12px;color:var(--grn);margin:2px 0;'>• "+escHtml(c)+"</div>";}).join("")
    :"<div style='font-size:12px;color:var(--t2);font-style:italic;'>No state changes — nothing new qualified.</div>";
  modalShell("quest-decisions-modal",
    "<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;'><span style='font-size:15px;color:var(--t0);font-weight:bold;'>Completion review — "+escHtml(title)+"</span><button id='qdm-x' style='background:none;border:none;color:var(--t2);font-size:22px;cursor:pointer;'>&#215;</button></div>"
    +"<div style='font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--acc);margin-bottom:6px;'>Changes applied</div>"+chHtml
    +(explanation?"<div style='font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--acc);margin:12px 0 6px;'>The GM's reasoning</div><div style='font-size:12px;color:var(--t1);white-space:pre-wrap;'>"+escHtml(explanation)+"</div>":"")
    +"<div style='display:flex;justify-content:flex-end;margin-top:14px;'><button class='qa' id='qdm-back'>Back to journal</button></div>",
    {z:320,maxWidth:440,closeId:"qdm-x",outside:true,overlayExtra:"overflow-y:auto;",align:"flex-start",boxExtra:"margin-top:40px;"});
  var back=document.getElementById("qdm-back");
  if(back)back.addEventListener("click",function(){var ex=document.getElementById("quest-decisions-modal");if(ex)ex.remove();showQuestModal();});
}
// Resolve by title + offered status (audit E24) so a shifted index can't accept/decline the wrong quest.
function acceptQuest(title){
  if(_questJournalBusy())return;
  if(!worldState||!worldState.questLog)return;
  var i;for(i=0;i<worldState.questLog.length;i++){if(worldState.questLog[i].title===title&&worldState.questLog[i].status==="offered"){worldState.questLog[i].status="active";saveAll();syncUI();if(typeof showToast==="function")showToast("Quest accepted: "+title);break;}}
  showQuestModal();
}
/* audit E6: the archive record has ONE author — archiveQuest (api.js). This used to build the
   memory.quests entry and splice by hand, with a case-SENSITIVE title match where archiveQuest's is
   case-insensitive, so the next field added to the record would land in one copy and not the other. */
function declineQuest(title){
  if(_questJournalBusy())return;
  if(!worldState||!worldState.questLog)return;
  var i,found=null;for(i=0;i<worldState.questLog.length;i++){var q=worldState.questLog[i];if(String(q.title).toLowerCase()===String(title).toLowerCase()&&q.status==="offered"){found=q;break;}}
  if(found){archiveQuest(found.title,"declined");saveAll();syncUI();if(typeof showToast==="function")showToast("Quest declined: "+found.title);}
  showQuestModal();
}
// ── Bug report modal (#16b) — File ▸ ⚠ Report bug ────────────────────────────────────────────
// Flow: menu already closed by the caller → screenshot FIRST (so the report shows the game, not
// this modal) → modal with thumbnail + textarea + Send. Screenshot is a DOM re-render via the
// vendored html-to-image (loaded lazily below — 20KB, only fetched on first report; the real
// screen-capture API needs a permission picker and doesn't exist on iOS). Capture failure is
// non-fatal and VISIBLE: the modal says the report will go text-only.
var _h2iLoading=false;
function _loadHtml2Image(cb){
  if(typeof htmlToImage!=="undefined"){cb(htmlToImage);return;}
  if(_h2iLoading){cb(null);return;}
  _h2iLoading=true;
  var s=document.createElement("script");
  s.src="vendor/html-to-image/html-to-image.js";
  s.onload=function(){_h2iLoading=false;cb(typeof htmlToImage!=="undefined"?htmlToImage:null);};
  s.onerror=function(){_h2iLoading=false;console.warn("[bug-report] html-to-image failed to load — report will go without a screenshot");cb(null);};
  document.head.appendChild(s);
}
// Capture = html-to-image's toSvg (the DOM→SVG style-inliner, the genuinely hard part) + OUR OWN
// Image/canvas/JPEG encode. Deliberately NOT the lib's toJpeg: its internal helper awaits
// img.decode() + requestAnimationFrame, and BOTH can stall forever in embedded/backgrounded
// Chromium (live-verified 2026-07-18: toJpeg hung >8s on a 2-element div while toSvg + manual
// onload/drawImage of the same SVG succeeded instantly). Plain Image.onload + drawImage avoids
// both. Every failure path lands cb(null) exactly once — the report then goes text-only, LOUDLY.
// Known WebKit limit: iOS Safari taints a canvas that drew a foreignObject SVG, so toDataURL
// throws there → text-only report on iPhones (the catch below). skipFonts always: the UI is
// system-font, embedding is pure cost/risk.
var BUG_SHOT_TIMEOUT_MS=8000;
var BUG_SHOT_PLACEHOLDER="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"; // 1×1 transparent GIF
// Clone-time node filter — ONE bad <img> anywhere in the captured subtree used to kill the WHOLE
// capture (root-caused live 2026-07-18, the reason no field report has ever carried a screenshot):
// an <img> with a missing/empty src attribute resolves to the PAGE URL itself, html-to-image
// fetches it, embeds the returned text/html as the "image", and that img's error event rejects
// toSvg (proven breaker: the src-less #car-portrait-img). Src-less imgs paint nothing, so
// dropping them is visually free. The OTHER half of the class — non-empty but unfetchable srcs
// (CORS-blocked fal.media scene renders, 404s, dead hosts) — is absorbed by imagePlaceholder in
// the toSvg options: the lib swaps failed fetches for the placeholder instead of breaking.
function _bugShotFilter(node){
  if(!node||node.tagName!=="IMG")return true;
  var src=node.getAttribute("src");
  if(!src)return false;
  /* #314: the file's own rule — "no portrait image data" — enforced at the capture. Portraits are the
     data: URLs on the sheet/HUD/party panels (scene renders are remote fal URLs and stay). */
  if(/^data:image/i.test(src))return false;
  if(/portrait|avatar/i.test(node.id||"")||/portrait|avatar/i.test(node.className||""))return false;
  return true;
}
function _bugCapture(cb){
  _loadHtml2Image(function(lib){
    if(!lib){cb(null);return;}
    var el=document.getElementById("game-screen");
    if(!el||el.style.display==="none"||!el.offsetWidth)el=document.body;
    var W=el.offsetWidth||document.documentElement.clientWidth||800;
    var H=el.offsetHeight||document.documentElement.clientHeight||600;
    var done=false;
    function fin(d){if(done)return;done=true;cb(d);}
    setTimeout(function(){if(!done){console.warn("[bug-report] screenshot timed out ("+BUG_SHOT_TIMEOUT_MS+"ms) — sending text-only");fin(null);}},BUG_SHOT_TIMEOUT_MS);
    lib.toSvg(el,{skipFonts:true,filter:_bugShotFilter,imagePlaceholder:BUG_SHOT_PLACEHOLDER})
      .then(function(svg){
        var im=new Image();
        im.onload=function(){
          try{
            var cv=document.createElement("canvas");
            cv.width=W;cv.height=H;
            var cx=cv.getContext("2d");
            cx.fillStyle="#0d0d0d";cx.fillRect(0,0,W,H);
            cx.drawImage(im,0,0,W,H);
            fin(cv.toDataURL("image/jpeg",0.55));
          }catch(e){console.warn("[bug-report] canvas encode failed (WebKit foreignObject taint?) — sending text-only:",e&&e.message);fin(null);}
        };
        im.onerror=function(){console.warn("[bug-report] snapshot image failed to load — sending text-only");fin(null);};
        im.src=svg;
      })
      .catch(function(e){console.warn("[bug-report] DOM snapshot failed — sending text-only:",e&&e.message);fin(null);});
  });
}
function showBugReportModal(){
  if(typeof ERROR_WEBHOOK_URL==="undefined"||!ERROR_WEBHOOK_URL){
    if(typeof showToast==="function")showToast("⚠ Bug reporting isn't configured — ERROR_WEBHOOK_URL is empty (error-report.js)",6000);
    return;
  }
  _bugCapture(function(dataUrl){_bugReportModal(dataUrl);});
}
function _bugReportModal(shot){
  var inner="<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;'><h3 style='color:var(--acc);font-size:15px;font-weight:bold;'>⚠ Report a problem</h3><button id='bug-close' style='background:none;border:none;color:var(--t2);font-size:18px;cursor:pointer;line-height:1;'>&times;</button></div>"
    +(shot
      ?"<img src='"+safeImgSrc(shot)+"' alt='screenshot' style='display:block;max-width:100%;max-height:120px;border:1px solid var(--brd);border-radius:6px;margin:0 auto 10px;'/>"
      :"<div style='font-size:11px;color:var(--t2);margin-bottom:10px;'>(screenshot unavailable — the report will be text-only)</div>")
    +"<textarea id='bug-text' rows='5' placeholder='What happened? A nonsense suggestion, a hallucination, drift, a broken screen — describe what you saw and what you expected.' style='width:100%;box-sizing:border-box;padding:10px;background:var(--bg2);border:1px solid var(--brd2);border-radius:6px;color:var(--t0);font-size:13px;font-family:var(--font);resize:vertical;'></textarea>"
    +(shot?"<label style='display:flex;gap:6px;align-items:center;font-size:11px;color:var(--t1);margin:0 0 8px;cursor:pointer;'><input type='checkbox' id='bug-shot-ok' checked style='margin:0;'/> Include the screenshot</label>":"")
    +"<div style='font-size:10px;color:var(--t2);margin-top:8px;line-height:1.5;border:1px solid var(--brd);border-radius:6px;padding:6px 8px;'><b>What this sends, and to whom.</b> This report goes to the operator's inbox, by way of a Google Apps Script the operator runs. It contains what you type here, the last ten turns of your story, one raw Game Master response, your character and campaign names, the names of characters in your world, the combat tracker, your browser's user agent, this page's address, and the screenshot above (if you keep it — portraits are stripped). Nothing else: no keys, no tokens. Separately, when you play signed in, every prompt the game sends to the model passes through the operator's server, so the operator can read your prompts to run the game.</div>"/* #314: copy, not code — the disclosure lives here, where the data leaves */
    +"<div style='font-size:10px;color:var(--t2);margin-top:8px;line-height:1.5;'>Attached automatically: the screenshot above, your last 5 exchanges, the suggested actions on screen, and a game-state summary. Mentioning quests, rendering, the model, voice, combat, memory, or sync attaches those settings too. Never sent: API keys or tokens.</div>"
    +"<div id='bug-err' style='display:none;color:var(--hp);font-size:12px;margin-top:8px;'></div>"
    +"<div style='display:flex;gap:8px;justify-content:flex-end;margin-top:12px;'>"
    +"<button id='bug-cancel' style='padding:8px 14px;background:var(--bg2);border:1px solid var(--brd2);border-radius:6px;color:var(--t1);font-size:13px;font-family:var(--font);cursor:pointer;'>Cancel</button>"
    +"<button id='bug-send' style='padding:8px 16px;background:var(--acc);border:none;border-radius:6px;color:#141210;font-size:13px;font-family:var(--font);font-weight:bold;cursor:pointer;'>Send report</button>"
    +"</div>";
  var modal=modalShell("bug-modal",inner,{closeId:"bug-close",outside:true,maxWidth:520});
  document.getElementById("bug-cancel").addEventListener("click",function(){modal.remove();});
  document.getElementById("bug-send").addEventListener("click",function(){
    var ta=document.getElementById("bug-text");
    var txt=ta.value.trim();
    if(!txt){ta.focus();ta.style.borderColor="var(--acc)";return;}
    var btn=document.getElementById("bug-send");
    btn.disabled=true;btn.style.opacity="0.6";btn.textContent="Sending…";
    var _shotOk=document.getElementById("bug-shot-ok");
    sendUserReport(txt,(shot&&(!_shotOk||_shotOk.checked))?shot:null,function(ok,err,body){/* #314: the checkbox is honoured at the send */
      if(ok){
        modal.remove();
        // GAS reports per-half store failures in its response body — a report that "sent" but
        // lost its screenshot/sheet/email half must say so (the Drive-permission lesson, v1.365).
        var partial=body&&(body.screenshot?"screenshot":body.sheet?"sheet record":body.email?"email":null);
        if(typeof showToast==="function")showToast(partial?("⚠ Report sent, but the server couldn't store the "+partial+" — see console"):"✓ Report sent — thank you",partial?7000:4000);
      }
      else{
        btn.disabled=false;btn.style.opacity="1";btn.textContent="Send report";
        var ee=document.getElementById("bug-err");
        if(ee){ee.style.display="block";ee.textContent="⚠ Send failed: "+err+" — your text is preserved, try again.";}
      }
    });
  });
  setTimeout(function(){var t=document.getElementById("bug-text");if(t)t.focus();},50);
}

// ─── #17: Drift health modal — thin DOM shell over healthIndicators() (helpers.js) ─────────
// Opened by the membar health dot (updateHealthDot, ui-panels.js). The ⚠ Submit report button
// files the indicator snapshot through the #16b sendUserReport path so a bad reading becomes
// a bug report in one tap.
// #300 — the respawn and the end. Plain modals: the facts, then play on.
// #307 — the first-turn overlay: four sentences, once per device (tnd_firstturn_seen_v1), never in Car Mode.
function showFirstTurnOverlay(){
  try{if(localStorage.getItem("tnd_firstturn_seen_v1"))return;}catch(e){}
  if(typeof carMode!=="undefined"&&carMode)return;
  var old=document.getElementById("firstturn-modal");if(old)old.remove();
  var m=document.createElement("div");m.id="firstturn-modal";
  m.setAttribute("role","dialog");m.setAttribute("aria-modal","true");m.setAttribute("aria-labelledby","firstturn-title");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.72);z-index:290;display:flex;align-items:flex-end;justify-content:center;padding:16px;box-sizing:border-box;";
  m.innerHTML="<div style='background:var(--bg1);border:1px solid var(--acc);border-radius:12px;max-width:520px;width:100%;max-height:calc(100vh - 32px);overflow-y:auto;box-sizing:border-box;padding:20px;font-family:var(--font);color:var(--t0);'>"
    +"<div id='firstturn-title' style='font-size:20px;color:var(--acc);margin-bottom:16px;'>How to play</div>"
    +"<p style='font-size:14px;color:var(--t1);line-height:1.6;margin:0 0 14px;'><b style='color:var(--t0);'>Your next move</b><br>Type what you do in the box, in plain words, or tap a suggestion to edit it.</p>"
    +"<p style='font-size:14px;color:var(--t1);line-height:1.6;margin:0 0 14px;'><b style='color:var(--t0);'>Suggestions</b><br>Hold a suggestion (or Ctrl-click) to send it as it is. The dashed button is the game's own idea — rest, use a thing, take the offer.</p>"
    +"<p style='font-size:14px;color:var(--t1);line-height:1.6;margin:0;'><b style='color:var(--t0);'>Ask the Game Master</b><br>Table Talk, the other tab, is where you ask the Game Master questions without your character saying a word.</p>"
    +"<div style='margin-top:18px;text-align:right;'><button id='firstturn-ok' type='button' style='min-height:44px;padding:10px 18px;font-family:var(--font);font-size:14px;background:var(--acc);color:var(--on-acc);border:0;border-radius:6px;cursor:pointer;'>Start playing</button></div></div>";
  document.body.appendChild(m);
  var ok=document.getElementById("firstturn-ok");
  ok.onclick=function(){m.remove();try{localStorage.setItem("tnd_firstturn_seen_v1","1");}catch(e){}var input=document.getElementById("action-input");if(input)input.focus();};
  // This dialog has one control; keep Tab inside it without a document-level listener.
  m.onkeydown=function(e){if(e.key==="Escape"){e.preventDefault();ok.click();}else if(e.key==="Tab"){e.preventDefault();ok.focus();}};
  ok.focus();
}
/* audit 2026-11-19, U5: Respawn, Onward, Campaign ended and Health were built by hand with no aria-modal, so they were not
   dialogs to the focus contract (#442, #481 F3): focusStoryBox focused the story box behind them and Enter sent a turn.
   They are on modalShell now — focus moves into the dialog and stays there — with their own overlay and box styles
   passed through whole, so nothing about their look changed. */
function showRespawnModal(r,cause){
  closeAllMenus();
  var m=modalShell("respawn-modal",
    "<div style='font-size:20px;margin-bottom:8px;'>☠ You died</div>"
    +"<div style='font-size:13px;color:var(--t1);line-height:1.5;'>"+escHtml(cause||"slain")+".<br><br>You wake again at <b>"+escHtml(r.camp||"camp")+"</b>. Everything since that camp is a road not taken — it stays in the book, but the world never saw it.<br><br>Respawn "+r.respawn+" of "+RESPAWNS_PER_CAMPAIGN+"."+(r.respawn>=RESPAWNS_PER_CAMPAIGN?" <b>The next death is the last.</b>":"")+"</div>"
    +"<div style='margin-top:16px;text-align:right;'><button id='respawn-ok' style='padding:8px 16px;font-family:var(--font);background:var(--acc);color:var(--on-acc);border:0;border-radius:6px;cursor:pointer;'>Wake</button></div>",
    {overlayCss:"position:fixed;inset:0;background:rgba(0,0,0,.9);z-index:320;display:flex;align-items:center;justify-content:center;padding:16px;",boxCss:"background:var(--modal-bg);border:1px solid var(--acc);border-radius:12px;max-width:480px;width:100%;padding:22px;font-family:var(--font);color:var(--t0);"});
  document.getElementById("respawn-ok").onclick=function(){m.remove();};
}
function showOnwardConfirmModal(){
  closeAllMenus();
  var m=modalShell("onward-modal",
    "<div style='font-size:20px;margin-bottom:8px;'>Go onward?</div>"
    +"<div style='font-size:13px;color:var(--t1);line-height:1.5;'>Walking onward with Death ENDS this campaign. There is no camp past this point and no way back; the Game Master will write its final chapter. The book stays, dead branches and all.</div>"
    +"<div style='margin-top:16px;display:flex;gap:8px;justify-content:flex-end;'><button id='onward-no' style='padding:8px 16px;font-family:var(--font);background:var(--bg3);color:var(--t0);border:1px solid var(--brd);border-radius:6px;cursor:pointer;'>Walk back instead</button><button id='onward-yes' style='padding:8px 16px;font-family:var(--font);background:var(--acc);color:var(--on-acc);border:0;border-radius:6px;cursor:pointer;'>Go onward — end the campaign</button></div>",
    {wireClose:false/* a forced choice: Escape and a click outside answer nothing */,overlayCss:"position:fixed;inset:0;background:rgba(0,0,0,.92);z-index:320;display:flex;align-items:center;justify-content:center;padding:16px;",boxCss:"background:var(--modal-bg);border:1px solid var(--acc);border-radius:12px;max-width:480px;width:100%;padding:22px;font-family:var(--font);color:var(--t0);"});
  document.getElementById("onward-no").onclick=function(){m.remove();deathSceneChoose("back");};
  document.getElementById("onward-yes").onclick=function(){m.remove();deathSceneOnwardConfirm();};
}
// #325: the offered ending — a decision modal, never a model call. Write → the campaign closes and the
// epilogue is written from the record; Play on → the offer returns in ENDING_REOFFER_TURNS.
function showEndingOfferModal(){
  closeAllMenus();var old=document.getElementById("ending-modal");if(old)old.remove();
  var nm=escHtml((worldState&&worldState.campName)||"this tale");
  var m=modalShell("ending-modal",
    "<div style='font-size:20px;margin-bottom:8px;'>The tale is told</div>"
    +"<div style='font-size:13px;color:var(--t1);line-height:1.5;'>Every act of <b>"+nm+"</b> is complete. Write the ending now \u2014 the campaign closes and its epilogue is written from everything that happened \u2014 or play on and call for it later.</div>"
    +"<input id='ending-closing' type='text' maxlength='160' placeholder='Optional: how does it end? (e.g. after Sable, we go home)' style='width:100%;box-sizing:border-box;margin-top:14px;padding:8px 10px;font-family:var(--font);font-size:13px;background:var(--bg2);border:1px solid var(--brd);border-radius:var(--r);color:var(--t0);'>"/* #367 */
    +"<div style='display:flex;gap:10px;margin-top:18px;'><button id='ending-play' style='flex:1;padding:10px;font-family:var(--font);background:var(--bg2);border:1px solid var(--brd);border-radius:var(--r);color:var(--t1);cursor:pointer;'>Play on</button>"
    +"<button id='ending-write' style='flex:1;padding:10px;font-family:var(--font);background:var(--acc);border:none;border-radius:var(--r);color:var(--on-acc);font-weight:bold;cursor:pointer;'>Write the ending</button></div>",
    {maxWidth:440,outside:true});
  document.getElementById("ending-play").onclick=function(){var _cl=(document.getElementById("ending-closing")||{}).value;m.remove();endingDecide("play",_cl);if(_cl&&String(_cl).trim()&&typeof showToast==="function")showToast("Closing condition kept: "+String(_cl).trim().slice(0,80));if(typeof syncUI==="function")syncUI();};
  document.getElementById("ending-write").onclick=function(){m.remove();endingDecide("write");};
}
function showCampaignEndedModal(cause){
  closeAllMenus();
  var m=modalShell("ended-modal",
    "<div style='font-size:20px;margin-bottom:8px;'>The story is complete</div>"
    +"<div style='font-size:13px;color:var(--t1);line-height:1.5;'>"+((worldState&&worldState.ended&&worldState.ended.spine)?("The tale of "+escHtml((worldState&&worldState.campName)||"this campaign")+" is told, and "+escHtml((worldState&&worldState.character&&worldState.character.name)||"the hero")+" lives to see its ending."):(escHtml((worldState&&worldState.character&&worldState.character.name)||"The hero")+" has died for the last time — "+escHtml(cause||"slain")+"."))+"<br><br>This campaign is now read-only. File ▸ Export Narrative keeps the whole book, dead branches and all.</div>"
    +"<div style='margin-top:16px;text-align:right;'><button id='ended-ok' style='padding:8px 16px;font-family:var(--font);background:var(--acc);color:var(--on-acc);border:0;border-radius:6px;cursor:pointer;'>Close</button></div>",
    {overlayCss:"position:fixed;inset:0;background:rgba(0,0,0,.92);z-index:320;display:flex;align-items:center;justify-content:center;padding:16px;",boxCss:"background:var(--modal-bg);border:1px solid var(--acc);border-radius:12px;max-width:480px;width:100%;padding:22px;font-family:var(--font);color:var(--t0);"});
  document.getElementById("ended-ok").onclick=function(){m.remove();};
}
function showHealthModal(){
  closeAllMenus();
  var h=(typeof healthIndicators==="function"&&worldState)?healthIndicators(worldState,(typeof memory!=="undefined"?memory:null),true):{overall:"na",items:[],growth:[]};
  function col(lv){return lv==="bad"?"var(--red)":lv==="warn"?"var(--acc)":lv==="ok"?"var(--grn)":"var(--t2)";}
  function word(lv){return lv==="bad"?"PROBLEM":lv==="warn"?"WATCH":lv==="ok"?"HEALTHY":"N/A";}
  var rows="",i;
  for(i=0;i<h.items.length;i++){var it=h.items[i];
    rows+="<div style='display:flex;gap:8px;align-items:flex-start;padding:7px 2px;border-bottom:1px solid var(--brd);'>"
      +"<div class='mdot' style='margin-top:4px;background:"+col(it.level)+";"+(it.level==="na"?"opacity:.35;":"")+"'></div>"
      +"<div style='flex:1;'><div style='font-size:12px;color:var(--t0);'>"+escHtml(it.label)+" — <span style='color:"+col(it.level)+";'>"+word(it.level)+"</span></div>"
      +"<div style='font-size:11px;color:var(--t2);margin-top:1px;'>"+escHtml(it.detail)+"</div>"
      +(it.hint?"<div style='font-size:11px;color:var(--t1);margin-top:3px;'>&#8594; "+escHtml(it.hint)+"</div>":"")
      +"</div></div>";
  }
  var growthRows="",growth=h.growth||[];
  function growthSize(n){if(n==null)return "measurement unavailable";if(n<1024)return n+" B";if(n<1048576)return (n/1024).toFixed(1)+" KB";return (n/1048576).toFixed(2)+" MB";}
  for(i=0;i<growth.length;i++){var gr=growth[i],grUnit=gr.count===1?gr.unit.replace(/s$/i,""):gr.unit;
    growthRows+="<div style='display:flex;justify-content:space-between;gap:10px;padding:4px 2px;font-size:11px;color:var(--t2);'>"
      +"<span>"+escHtml(gr.label)+" — "+gr.count.toLocaleString()+" "+escHtml(grUnit)+"</span>"
      +"<span style='white-space:nowrap;color:var(--t1);'>"+growthSize(gr.bytes)+"</span></div>";
  }
  var m=modalShell("health-modal",
    "<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;'><b style='color:var(--t0);'>Drift health</b><span id='hm-close' style='cursor:pointer;color:var(--t2);font-size:18px;padding:0 4px;'>&times;</span></div>"
    +"<div style='font-size:11px;color:var(--t2);margin-bottom:8px;'>Leading indicators computed from this save's own rings — green means the anti-drift stack looks alive, not that the story is good. Overall: <span style='color:"+col(h.overall)+";font-weight:bold;'>"+word(h.overall)+"</span></div>"
      +rows
      +"<div style='font-size:12px;color:var(--t0);margin-top:12px;padding-top:9px;border-top:1px solid var(--brd);'>Growth telemetry</div>"
      +"<div style='font-size:10px;color:var(--t2);margin:2px 0 5px;'>Observation only · UTF-8 JSON bytes · logical slices overlap · nothing is trimmed or compacted.</div>"
      +growthRows
    +"<div style='display:flex;gap:8px;margin-top:12px;justify-content:flex-end;'>"
    +"<button id='hm-report' style='padding:7px 12px;font-size:12px;font-family:var(--font);background:var(--bg2);color:var(--t1);border:1px solid var(--brd2);border-radius:var(--r);cursor:pointer;'>&#9888; Submit report</button>"
    +"<button id='hm-ok' style='padding:7px 12px;font-size:12px;font-family:var(--font);background:var(--bg2);color:var(--t1);border:1px solid var(--brd2);border-radius:var(--r);cursor:pointer;'>Close</button></div>",
    {closeId:"hm-close",outside:true,overlayCss:"position:fixed;inset:0;background:rgba(0,0,0,.88);z-index:300;display:flex;align-items:center;justify-content:center;padding:16px;",boxCss:"background:var(--modal-bg);border:1px solid var(--acc);border-radius:12px;max-width:460px;width:100%;max-height:85vh;overflow-y:auto;padding:16px;"});
  document.getElementById("hm-ok").onclick=function(){m.remove();};
  document.getElementById("hm-ok").focus();/* U5: the shell focuses the first control, which here is Submit report — Enter must close, never send a report */
  document.getElementById("hm-report").onclick=function(){
    var btn=this;btn.disabled=true;btn.textContent="Sending…";
      var lines=["HEALTH REPORT (user-initiated from the drift-health modal)","Overall: "+h.overall],j;
      for(j=0;j<h.items.length;j++)lines.push(h.items[j].id+" ["+h.items[j].level+"]: "+h.items[j].detail);
      for(j=0;j<(h.growth||[]).length;j++)lines.push("growth "+h.growth[j].id+": "+h.growth[j].bytes+" UTF-8 bytes / "+h.growth[j].count+" "+h.growth[j].unit);
    if(typeof sendUserReport!=="function"){showToast("Bug reporting unavailable");btn.disabled=false;btn.innerHTML="&#9888; Submit report";return;}
    sendUserReport(lines.join("\n"),null,function(ok,err){
      if(ok){showToast("Health report sent ✓");m.remove();}
      else{showToast("Report failed: "+err);btn.disabled=false;btn.innerHTML="&#9888; Submit report";}
    });
  };
}
/* #6 G4: Close this campaign — a confirm over the pure closeCampaign (game.js). The epilogue writes itself afterwards. */
function showCloseCampaignModal(){
  if(!worldState)return;
  var modal=modalShell("close-campaign-modal",
    "<div style='font-size:15px;color:var(--t0);font-weight:bold;margin-bottom:6px;'>Close this campaign?</div>"
    +"<div style='font-size:12px;color:var(--t1);line-height:1.5;margin-bottom:18px;'>The tale stops here, unfinished threads named, and the Game Master writes its closing chapter from the record. The hero and the party keep their fates on their sheets \u2014 the Village Hall will remember them. This cannot be undone.</div>"
    +"<div style='display:flex;gap:8px;'><button class='qa' id='ccm-go' style='flex:1;background:var(--warn);color:var(--on-warn);border:none;font-weight:bold;'>Close the campaign</button><button class='qa' id='ccm-cancel' style='flex:1;'>Keep playing</button></div>",{z:400,maxWidth:420,outside:true});
  document.getElementById("ccm-cancel").addEventListener("click",function(){modal.remove();});
  document.getElementById("ccm-go").addEventListener("click",function(){modal.remove();var r=(typeof closeCampaign==="function")?closeCampaign():{action:"refused",reason:"not available"};if(r.action==="closed"){showToast("The campaign is closed \u2014 its closing chapter is being written.",5000);if(typeof syncUI==="function")syncUI();}else showToast("Not closed \u2014 "+(r.reason||"refused"),5000);});
}
/* #6 G5: one line of the player's own for a resident's memento — kept in village state (#427; the library is upstream). */
function showHallLineModal(name){
  var cur=(typeof villageHallLineOf==="function")?villageHallLineOf(name):"";
  var modal=modalShell("hall-line-modal",
    "<div style='font-size:15px;color:var(--t0);font-weight:bold;margin-bottom:4px;'>"+escHtml(name)+" \u2014 a line for the Hall</div>"
    +"<div style='font-size:12px;color:var(--t2);margin-bottom:10px;'>One sentence of your own under their memento. It stays with the village.</div>"
    +"<textarea id='hlm-text' maxlength='200' rows='3' style='width:100%;box-sizing:border-box;background:var(--bg2);color:var(--t0);border:1px solid var(--brd2);border-radius:var(--r);padding:8px;font-family:var(--font);font-size:13px;'>"+escHtml(cur)+"</textarea>"
    +"<div style='display:flex;gap:8px;margin-top:10px;'><button class='qa' id='hlm-save' style='flex:1;background:var(--acc);color:var(--on-acc);border:none;font-weight:bold;'>Save the line</button><button class='qa' id='hlm-cancel' style='flex:1;'>Cancel</button></div>",{z:420,maxWidth:420,outside:true});
  document.getElementById("hlm-cancel").addEventListener("click",function(){modal.remove();});
  document.getElementById("hlm-save").addEventListener("click",function(){var t=document.getElementById("hlm-text").value;var r=(typeof villageHallLine==="function")?villageHallLine(name,t):{ok:false,reason:"not available"};modal.remove();if(r.ok){if(typeof saveAll==="function")saveAll();showToast("Their line is on the wall.",4000);}else showToast("Not saved \u2014 "+(r.reason||"refused"),5000);});
}
/* #426 (owner rulings 2026-09-20): the stake modal at Begin \u2014 asked only when the hero has no written backstory
   (stakeAskWanted, helpers.js; the gate is startGame's skeleton branch). One or two sentences of the player's own;
   \u2726 drafts them (draftStake, game.js) under an elapsed ticker (#356) with a LOUD failure; Begin writes
   worldState.stake, Skip writes "". done() fires exactly once and an outside click cannot dismiss \u2014 the campaign must
   forge exactly once, never twice and never not at all. */
function showStakeModal(done){
  var c=(worldState&&worldState.character)||{},nm=c.name||"your hero";
  var fired=false;
  function finish(text){if(fired)return;fired=true;worldState.stake=String(text||"").trim();modal.remove();if(typeof saveCore==="function")saveCore();done();}
  var modal=modalShell("stake-modal",
    "<div style='font-size:15px;color:var(--t0);font-weight:bold;margin-bottom:4px;'>What draws "+escHtml(nm)+" into this adventure?</div>"
    +"<div style='font-size:12px;color:var(--t2);line-height:1.5;margin-bottom:10px;'>One or two sentences of your own \u2014 what they guard, what they lost, why they are here. The campaign is built on it and the Game Master will say it out loud. Leave it blank and the Game Master decides.</div>"
    +"<textarea id='stake-text' maxlength='600' rows='4' placeholder='You\u2026' style='width:100%;box-sizing:border-box;background:var(--bg2);color:var(--t0);border:1px solid var(--brd2);border-radius:var(--r);padding:8px;font-family:var(--font);font-size:13px;'></textarea>"
    +"<div id='stake-status' style='font-size:12px;min-height:16px;margin-top:6px;'></div>"
    +"<div style='display:flex;gap:8px;margin-top:10px;'><button class='qa' id='stake-draft' style='flex:1;'>\u2726 Draft one</button><button class='qa' id='stake-go' style='flex:1;background:var(--acc);color:var(--on-acc);border:none;font-weight:bold;'>Begin</button><button class='qa' id='stake-skip' style='flex:1;'>Skip</button></div>",{z:420,maxWidth:460,wireClose:false});
  var ta=document.getElementById("stake-text"),st=document.getElementById("stake-status"),bd=document.getElementById("stake-draft"),bg=document.getElementById("stake-go"),bs=document.getElementById("stake-skip");
  bd.addEventListener("click",function(){
    if(typeof draftStake!=="function"){showToast("Drafting is not available here.");return;}
    bd.disabled=true;bg.disabled=true;var tick=elapsedTicker(st,"Drafting\u2026");
    draftStake().then(function(text){tick.stop();ta.value=text;st.innerHTML="<span style='color:var(--t2);'>Drafted \u2014 edit freely, or Begin.</span>";}).catch(function(e){tick.stop();var why=(e&&e.message)||"unknown error";st.innerHTML="<span style='color:var(--warn);'>Draft failed \u2014 "+escHtml(why)+"</span>";showToast("Draft failed ("+why+") \u2014 write your own or skip.",6000);}).then(function(){bd.disabled=false;bg.disabled=false;});
  });
  bg.addEventListener("click",function(){finish(ta.value);});
  bs.addEventListener("click",function(){finish("");});
}
/* #677 (owner 2026-10-30: "It's too easy currently to miss the 'roll?' dialog. Let's make it a modal", then "block typing"):
   while a [CHECK:] waits, the roll is a MODAL and the die and Hold back are the ONLY ways out — no ×, no Escape, no outside
   click (wireClose:false, noEscape:true); modalShell moves the keyboard inside and keeps it there, so nothing is typed or sent
   behind it (the #329 lapse-by-typing path is unreachable from this screen; Car Mode keeps its spoken "roll" and the lapse —
   its own screen covers the page, so the modal is skipped there and shown again when the drive ends, ui-carmode.js). Opened
   by generateActions in place of the buttons (game.js) and by the transcript rebuild (ui-boot.js — a reload is not a way
   out). The body is the pure rollModalHtml (helpers.js); the two handlers run the story card's OWN functions,
   rollPendingCheck / reconsiderPendingCheck, so the roll, the record and the GM's note are the card's byte for byte. A take
   while the turn is still landing (busy — both functions refuse under it) keeps the modal and says so: a closed modal over a
   check they refused would leave the player no way to roll; and should a take leave the check pending, the modal comes back
   loudly. Returns true when shown. The ready die at the screen's bottom (the owner's wish) waits on a dice-sim release: the
   roller's embed cannot present a die at rest today. */
/* The larger ready die occupies the lower story; the choice box stays above its presentation strip. */
function showRollModal(){
  var chk=(typeof worldState!=="undefined"&&worldState)?worldState.pendingCheck:null;
  if(!chk||typeof document==="undefined")return false;
  if(typeof carMode!=="undefined"&&carMode)return false;
  modalShell("roll-modal",rollModalHtml(chk),{wireClose:false,noEscape:true,maxWidth:360,align:"flex-start",boxExtra:"text-align:center;"});
  if(typeof diceLivePresent==="function")diceLivePresent(rollReadyDice(chk),chk.label);/* #758: the dice the click will throw — the d20, or a damage-only roll's own dice (#754 laid none) *//* #677 (dice-sim 0.80.0): the d20 lies ready at the bottom of the story, above the backdrop; Roll throws it from where it lies */
  function take(fn){
    if(busy){showToast("One moment — the turn is still landing.");return;}
    closeRollModal(true);fn();/* the die stays for the roll: showDiceRoll throws it from where it lies */
    if(typeof diceLiveUnpresent==="function")diceLiveUnpresent();/* a die still lying ready was not rolled (Hold back, a roll that did not happen): it goes quietly */
    if(worldState&&worldState.pendingCheck===chk){console.warn("[dice] #677 the take left the check pending — the modal is shown again");showToast("The roll is still waiting.");showRollModal();}
  }
  var rb=document.getElementById("roll-modal-roll"),hb=document.getElementById("roll-modal-hold");
  if(rb)rb.addEventListener("click",function(){take(rollPendingCheck);});
  if(hb)hb.addEventListener("click",function(){take(reconsiderPendingCheck);});
  return true;
}
/* Closes the modal; the ready die goes with it unless keepDie (a Roll about to throw it). */
function closeRollModal(keepDie){var m=document.getElementById("roll-modal");if(m)m.remove();if(!keepDie&&typeof diceLiveUnpresent==="function")diceLiveUnpresent();}
/* #599 (a): the saved campaign was written by a NEWER build than the one running. The wizard is never shown over it (a new
   game would save over the newer copy); the only way on is a reload, which fetches the newer build (the SW serves it on the
   next navigation; a stuck one is File ▸ Clear cache & reload). Undismissable by design: no ×, no Escape, no outside click. */
function showVersionRefusedScreen(why){
  var m=modalShell("version-refused","<h3 style='margin:0 0 10px;color:var(--acc);'>This save needs a newer version of the game</h3>"
    +"<p style='color:var(--t1);margin:0 0 8px;'>"+escHtml(String(why||"").replace(/^./,function(c){return c.toUpperCase();}))+".</p>"
    +"<p style='color:var(--t1);margin:0 0 14px;'>Nothing was changed. Reload to update &mdash; the update can take two reloads. If this message comes back, clear the cache and reload.</p>"
    +"<div style='text-align:right;display:flex;gap:8px;justify-content:flex-end;'><button id='vr-clear' style='font-family:var(--font);padding:8px 14px;background:var(--bg2);color:var(--t1);border:1px solid var(--brd2);border-radius:var(--r);cursor:pointer;'>Clear cache &amp; reload</button><button id='vr-reload' style='font-family:var(--font);padding:8px 16px;background:var(--acc);color:var(--on-acc);border:none;border-radius:var(--r);cursor:pointer;font-weight:bold;'>Reload</button></div>",
    {wireClose:false,noEscape:true});
  var b=document.getElementById("vr-reload");if(b)b.addEventListener("click",function(){location.reload();});
  /* review R9: there is no File menu on this screen — the same routine the menu item runs is a button here */
  var c=document.getElementById("vr-clear");if(c)c.addEventListener("click",function(){if(typeof clearCacheAndReload==="function")clearCacheAndReload();else location.reload();});
  return m;
}
/* Audit 2026-11-19, S3: the campaign saved on this device could not be read — shown in place of the character wizard, so a
   new game is a choice the player makes knowing the old save is still there. A thin shell over unreadableSaveHtml
   (helpers.js); onNew runs the boot's own wizard path. The bytes offered for download are the kept backup, else the stored
   save itself. */
function showUnreadableSaveScreen(info,onNew){
  var m=modalShell("unreadable-save",unreadableSaveHtml(info),{wireClose:false,noEscape:true});
  function close(){var e=document.getElementById("unreadable-save");if(e)e.remove();}
  var d=document.getElementById("us-download");
  if(d)d.addEventListener("click",function(){
    var raw=null;
    try{raw=(info&&info.rescueKey&&store.get(info.rescueKey))||store.get(WSK);}catch(e){raw=null;}
    if(typeof raw!=="string"||!raw.length){showToast("The unreadable save could not be fetched from this device's storage.");return;}
    try{_downloadBlob(new Blob([raw],{type:"text/plain"}),"unreadable-save-"+String((info&&info.campId)||"campaign").replace(/[^A-Za-z0-9_-]/g,"_")+".txt");}
    catch(e){console.error("[save] the unreadable save could not be downloaded:",e);showToast("The download failed: "+((e&&e.message)||"unknown error"));}
  });
  var c=document.getElementById("us-campaigns");
  /* independent review 2026-11-19: the list is opened over the bare wizard screen — never through onNew, whose home-page
     handoffs (a quick start, a picked blueprint) would START a campaign under a button that only asked for the list */
  if(c)c.addEventListener("click",function(){close();if(typeof showChar==="function")showChar();if(typeof showCampaignPicker==="function")showCampaignPicker();});
  var n=document.getElementById("us-new");
  if(n)n.addEventListener("click",function(){close();if(typeof onNew==="function")onNew();});
  return m;
}
/* #772: THE CONSOLE — the game's notices, collected instead of popping up (owner 2026-11-16/18). A thin shell over the
   session ring in helpers.js (consoleEntries / consoleRowsHtml): oldest first, scrolled to the newest, Clear empties it.
   Opening it reads it (the button's dot goes grey); a line that lands while it is open is shown at once and is read. */
function consoleModalPaint(){
  var rows=document.getElementById("console-rows");if(!rows)return false;
  rows.innerHTML=consoleRowsHtml(consoleEntries(),consoleDroppedCount());rows.scrollTop=rows.scrollHeight;
  return true;
}
function consoleModalLanded(){return consoleModalPaint();}/* showToast calls this for a line that did not pop: true while the console is open */
function showConsoleModal(){
  var modal=modalShell("console-modal",
    "<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;'><span style='font-size:15px;color:var(--t0);font-weight:bold;'>Console</span><button id='console-x' aria-label='Close' style='background:none;border:none;color:var(--t2);font-size:20px;cursor:pointer;'>&#215;</button></div>"
    +"<div id='console-rows' style='max-height:60vh;overflow-y:auto;'></div>"
    +"<div style='display:flex;justify-content:flex-end;margin-top:12px;'><button class='qa' id='console-clear'>Clear</button></div>",
    {maxWidth:560,closeId:"console-x",outside:true});
  consoleModalPaint();consoleRead();consoleDotPaint();
  document.getElementById("console-clear").addEventListener("click",function(){consoleClear();consoleModalPaint();consoleDotPaint();});
  return modal;
}
