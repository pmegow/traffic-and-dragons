// ui-boot.js — file-menu generation (one spec, three menus), wireButtons (ONE intact function),
// settings init, transcript repaint, replay-session rebuild, boot sequence. LOADS LAST —
// ends with the window load listener as its final statement.
// Split from ui.js at v1.324 per UI_SEAM_MAP.md (TODO #54 / UA17).

// ── File-menu generator (v1.159) ────────────────────────────────────────────
// ONE spec renders all three File menus (#file-menu / #cs-file-menu / #api-file-menu)
// at boot. Replaces the hand-synced triplicate HTML — the old "three menus must stay
// in sync" convention is dead: edit this spec and all three surfaces change together.
// Emits the EXACT ids the rest of wireButtons has always bound to (fm-/cs-fm-/api-fm-
// prefixes; import inputs use their own ""/"cs-"/"api-" prefix), so no other wiring
// changes. Per-surface differences: the char/API screens grey out game-dependent items
// (no active game yet) and swap the game menu's mobile-only quick actions for
// always-visible disabled placeholders.
function buildFileMenus(){
  function hov(bg){return " onmouseover=\"this.style.background='"+(bg||"var(--bg2)")+"'\" onmouseout=\"this.style.background='none'\"";}
  function padFor(depth){return depth===2?"7px 30px":depth===1?"7px 22px":"8px 14px";}
  function baseStyle(depth,color,extra){return "width:100%;padding:"+padFor(depth)+";font-size:12px;font-family:var(--font);background:none;border:none;color:"+(color||"var(--t1)")+";text-align:left;"+(extra||"");}
  // opts: {color, extra, cls, hidden, dim, hovBg}
  function btn(id,label,depth,opts){
    opts=opts||{};
    if(opts.dim)return "<button"+(opts.cls?" class='"+opts.cls+"'":"")+" style='display:block;"+baseStyle(depth,opts.color)+"opacity:0.4;cursor:default;pointer-events:none;'>"+label+"</button>";/* #634: a placeholder keeps its tier class (the dim Sync state row hides for a non-admin too) */
    return "<button id='"+id+"'"+(opts.cls?" class='"+opts.cls+"'":"")+" style='display:"+(opts.hidden?"none":"block")+";"+baseStyle(depth,opts.color,opts.extra)+"cursor:pointer;'"+hov(opts.hovBg)+">"+label+"</button>";
  }
  function fileLbl(inpId,label,depth){return "<label style='display:block;padding:"+padFor(depth)+";font-size:12px;font-family:var(--font);color:var(--t1);cursor:pointer;'"+hov()+"><input type='file' id='"+inpId+"' accept='.tnd,.json' style='display:none;'/>"+label+"</label>";}
  function chk(cbId,label,depth,lblId){return "<label"+(lblId?" id='"+lblId+"'":"")+" style='display:flex;align-items:center;gap:8px;padding:"+padFor(depth)+";font-size:12px;font-family:var(--font);color:var(--t1);cursor:pointer;'"+hov()+"><input type='checkbox' id='"+cbId+"' style='accent-color:var(--acc);cursor:pointer;width:13px;height:13px;'/> "+label+"</label>";}
  function sep(inner){return "<div style='border-top:1px solid var(--brd"+(inner?"2":"")+");margin:4px 0;'></div>";}
  // Drawers render as SIDE FLYOUTS on desktop and inline accordions ≤768px — the
  // positioning/skin lives on the fm-subwrap/fm-sub CSS classes (index.html), only
  // the open/closed display state is inline (the JS toggle flips it).
  function drawerBtn(id,label,depth,color){return "<button id='"+id+"' style='display:flex;width:100%;padding:"+padFor(depth)+";font-size:12px;font-family:var(--font);background:none;border:none;color:"+(color||"var(--t1)")+";cursor:pointer;text-align:left;justify-content:space-between;align-items:center;box-sizing:border-box;'"+hov()+"><span>"+label+"</span><span id='"+id+"-arrow' style='font-size:10px;transition:transform .15s;'>▶</span></button>";}
  function drawer(btnId,boxId,label,depth,color,inner){return "<div class='fm-subwrap'>"+drawerBtn(btnId,label,depth,color)+"<div id='"+boxId+"' class='fm-sub' style='display:none;'>"+inner+"</div></div>";}
  [{mount:"file-menu",p:"fm-",imp:"",game:true},
   {mount:"cs-file-menu",p:"cs-fm-",imp:"cs-",game:false},
   {mount:"api-file-menu",p:"api-fm-",imp:"api-",game:false}].forEach(function(sf){
    var el=document.getElementById(sf.mount);if(!el)return;
    var p=sf.p,g=sf.game,h="";
    h+="<div id='"+p+"version' style='padding:6px 14px;font-size:10px;color:var(--t2);letter-spacing:.05em;user-select:none;border-bottom:1px solid var(--brd);'></div>";
    if(g){
      /* #739 (owner 2026-11-13): Sync state moved into Settings ▸ 🛠 Dev tools (var dev below); World state stays here for every player (owner, same day) */
      h+=btn("fm-state-mob","World state",0,{cls:"fm-mobile-only",hidden:true})
        +btn("fm-render-mob","Render prompt",0,{cls:"fm-mobile-only",hidden:true})
        +"<div class='fm-mobile-only' style='display:none;border-top:1px solid var(--brd);margin:4px 0;'></div>";
    }else{
      h+=btn(null,"World state",0,{dim:true})+btn(null,"Render prompt",0,{dim:true})+sep();
    }
    h+=btn(p+"account","&#128100; Account&hellip;",0);/* §3 gateway: subscription status, turn allowance, GM routing, sign out */
    h+=btn(p+"home","&#127968; Home",0);/* #290: bibles, designer, curated shelf, the account library */
    h+=btn(p+"guide","&#10067; Beta guide",0);/* #642: the beta guide (DOC/beta-guide.html) — sign-in to the first adventure, the UI tour, this menu row by row; it links the Player FAQ (owner 2026-10-18: the guide is the default); opens in its own tab so the campaign stays put */
    /* #673 (owner 2026-10-30): Car Mode moved into Settings ▸ 🚗 Auto Mode with the voice-input switches */
    h+=g?btn(p+"talk","&#128483; Talk to&hellip;",0):btn(null,"&#128483; Talk to&hellip;",0,{dim:true});/* #633: a spoken conversation with your character, outside the story */
    /* #634 (owner 2026-10-15): the Re-roll button and its mobile row are gone from every surface; rerollLast (game.js) stays as the engine's re-narration path, pinned by the #158/#172 contracts, reachable from no button */
    if(g)h+=btn(p+"ending","&#9997; Write the ending&hellip;",0,{hidden:true,color:"var(--warn)",extra:"font-weight:bold;"});/* #364: shown by updateMemStatus while the tale is told and the campaign is open */
    if(g)h+=btn(p+"close","&#9673; Close this campaign&hellip;",0,{hidden:true});/* #6 G4: shown by updateMemStatus for an open, closable campaign — deposits a stopped tale */
    h+=sep();
    var sl=btn(p+"campaigns","&#128193; Campaigns&hellip;",0,{color:"var(--acc)",extra:"font-weight:bold;"})/* #634: the campaign picker lives under Save / Load (owner 2026-10-15) */
      +(g?btn(p+"export","Save Game (local)",0):btn(null,"Save Game (local)",0,{dim:true}))
      +fileLbl(sf.imp+"import-inp","Load Game (local)",0)
      +(g?btn(p+"export-char","Export Character",0):btn(null,"Export Character",0,{dim:true}))
      +btn(sf.imp+"import-char-btn","Import Character",0)
      +(g?btn(p+"export-party","&#9729; Upload party members to library",0):btn(null,"&#9729; Upload party members to library",0,{dim:true}))/* #470 */
      +(g?btn(p+"export-bp","Export as Blueprint",0):btn(null,"Export as Blueprint",0,{dim:true}))
      +(g?btn(p+"export-narr","&#128220; Export Narrative",0):btn(null,"&#128220; Export Narrative",0,{dim:true}))
      +(g?btn(p+"save-memento","&#9729; Save story to account",0):btn(null,"&#9729; Save story to account",0,{dim:true}))
      /* #673 (owner 2026-10-30): the campaigns folder lives with the files it holds */
      +btn(p+"set-folder","📁 Set campaigns folder&hellip;",0,{cls:"fm-dev-only"})
      +btn(p+"clear-folder","📁 &times;",0,{hidden:true,cls:"fm-dev-only",color:"var(--acc)",extra:"overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"});
    h+=drawer(p+"saveload",p+"saveloadmenu","&#128190; Save / Load",0,null,sl);
    /* #634 (owner 2026-10-15): no Campaign Blueprints row — the wizard's Browse button, Home and the designer reach showBlueprintBrowser */
    h+=g?btn(p+"bugreport","⚠ Report bug&hellip;",0):btn(null,"⚠ Report bug&hellip;",0,{dim:true});/* #16b: game screen only — it reports on live play */
    h+=sep();
    var narr=btn(p+"rules","Narrative rules",0)
      +btn(p+"prose","✍ Prose style&hellip;",0)
      +chk(p+"adult-cb","18+ Adult content",0,p+"adult-label")
      /* #328's "Buttons ride the GM's turn" switch RETIRED here (owner 2026-10-30: proven) — ui-modals.js loadSuggestInband.
         #329's "Player rolls own dice" moved to the Settings top level beside Dice appearance (#673, owner 2026-10-30). */
      +chk(p+"stake-cb","Name the stake before a roll",0,p+"stake-label")/* #371 — off = the pre-#371 MECHANICS line (rollback) */
      /* #673 (owner 2026-10-30): the legacy-characters block is a narrative option; operator-only as before */
      +"<div class='fm-dev-only'>"
      +chk(p+"legacy-cb","&#9760; Legacy characters as NPCs",0)
      +"<div style='display:flex;align-items:center;gap:6px;padding:2px 14px 7px;'><span style='font-size:11px;color:var(--t2);'>Chance per session:</span><input type='number' id='"+p+"legacy-pct' min='1' max='100' value='5' style='width:44px;padding:3px 5px;background:var(--bg2);border:1px solid var(--brd2);border-radius:4px;color:var(--t0);font-size:12px;font-family:var(--font);'/><span style='font-size:11px;color:var(--t2);'>%</span></div>"
      +"</div>";
    // #634 (owner 2026-10-15) / #673 (owner 2026-10-30): Settings holds five drawers — 🎨 Appearance (dark
    // mode, large text, the dice look), 🔊 Audio (voice, UI sounds, ambience), 📖 Narrative options (rules,
    // prose, adult, the stake switch, the operator's legacy block), 🚗 Auto Mode (Car Mode and the voice-input
    // switches) and 🛠 Dev tools (operator-only: the language model, usage & cost, render options) — plus the
    // plain "Player rolls own dice" switch. A row moves between drawers by moving its line here. A menu must
    // FIT the screen (owner 2026-10-30: never scroll it — a menu too long for the screen is a design fault
    // to fix here); menuFit (ui-shell.js) sits an overflowing menu's bottom at the screen's bottom, and
    // dev/tests-673-menu-fit.js fails a drawer that cannot fit a 375×667 phone.
    var app=chk(p+"dark-cb","🌙 Dark mode",0)/* #634: default on; off = the light palette (ui-modals.js loadTheme/toggleDarkMode) */
      +chk(p+"font-lg","Large text",0)
      +btn(p+"dice-look","&#127922; Dice appearance&hellip;",0);/* #669 (owner 2026-10-25): the live dice's look, a preset kept per device (ui-dice.js) */
    var auto=(g?btn(p+"carmode","&#128663; Car Mode",0):btn(null,"&#128663; Car Mode",0,{dim:true}))
      +chk(p+"autosend","&#127908; Auto-send voice input",0)
      +chk(p+"autolisten","&#128663; Auto-listen after narration",0)
      +chk(p+"sttconfirm","&#128737; Confirm unclear voice input",0);/* #77 Layer-2 gate — default ON */
    var aud=btn(p+"tts-settings","🔊 Voice Settings&hellip;",0)/* #622 (owner ruling 2026-10-12, amends 2026-09-11): the ROW is for everyone — a keyless tester picks the server's Speechify here; the KEY FIELDS inside the modal carry fm-dev-only instead (ui-voice-settings.js), and a non-admin's picker lists only reachable readers */
      // TODO #7: UI sound library toggle + test. Deliberately NOT inside the Voice Settings modal
      // (that modal lives in ui-voice-settings.js since #401; the sound toggle stays a menu row) — lives here
      // as an inline menu row instead, matching this file's own established pattern for a boolean
      // pref + inline action (font-lg/autosend/autolisten/legacy-cb checkboxes above).
      +"<div style='display:flex;align-items:center;gap:8px;padding:2px 14px 7px;'>"
        +"<label style='display:flex;align-items:center;gap:8px;flex:1;font-size:12px;font-family:var(--font);color:var(--t1);cursor:pointer;'><input type='checkbox' id='"+p+"sound-cb' style='accent-color:var(--acc);cursor:pointer;width:13px;height:13px;'/> &#9834; UI sounds</label>"
        +"<button id='"+p+"sound-test' title='Audition every UI sound' style='font-size:11px;background:none;border:1px solid var(--brd2);border-radius:4px;color:var(--t2);cursor:pointer;padding:2px 8px;'>&#9834; Sounds&hellip;</button>"/* was a chime-only Test button — replaced by the audition modal (a one-sound test could not serve judging the set) */
      +"</div>"
      +"<div style='padding:4px 14px 9px;' class='ambient-settings'>"
        +"<label style='display:block;font-size:12px;'><input type='checkbox' id='"+p+"ambient-cb' style='accent-color:var(--acc);margin:0 6px 0 0;'/> Ambience</label>"
        +"<label style='display:flex;align-items:center;gap:8px;font-size:11px;'>Volume <input type='range' min='0' max='100' id='"+p+"ambient-volume' style='width:100px;accent-color:var(--acc);'/></label>"
        +"<button id='"+p+"ambient-unlock' style='font:inherit;font-size:11px;background:none;border:1px solid var(--brd2);border-radius:4px;color:var(--t1);padding:3px 7px;cursor:pointer;'>Enable audio / retry</button>"
        +"<div id='"+p+"ambient-status' role='status' style='font-size:11px;color:var(--t2);margin-top:4px;white-space:normal;'>Off</div></div>";
    // #289 (owner ruling 2026-09-01): fm-dev-only rows are the OPERATOR's — applyMenuTier
    // (ui-shell.js) hides them for a signed-in non-admin (serverAccount.isAdmin, derived
    // server-side from ADMIN_USER_IDS). Local/unsigned dev keeps everything. This is UX, not
    // security: every real gate stays on the server. Marking a row = one flag in this spec.
    // #634: the three rows live in the Dev tools drawer, whose wrapper carries the class too (a
    // non-admin never sees an empty drawer); Render Options became operator-only with the move.
    // #739 (owner 2026-11-13): Sync state and the Operator console joined the drawer. The Sync state row is
    // the PHONE's (fm-mobile-only: on a desktop it is the topbar's Sync button) and greyed on a menu without a
    // game. The Operator console row is shown by applyMenuTier for a signed-in admin, as before. World state
    // was moved here too and put back the same day (owner: "world state can stay") — it is every player's.
    var dev=btn(p+"llm","🧠 Language Model&hellip;",0,{cls:"fm-dev-only"})
      +btn(p+"usage","📊 Usage &amp; cost&hellip;",0,{cls:"fm-dev-only"})
      +btn(p+"fal-key","🖼 Render Options&hellip;",0,{cls:"fm-dev-only"});
    dev=(g?btn("fm-sync-mob","Sync state",0,{cls:"fm-mobile-only fm-dev-only",hidden:true})/* #634: Sync is the operator's (owner 2026-10-15) — the topbar #sync-btn carries the same class; the tier rule is appended after the mobile rule, so it wins */
      :btn(null,"Sync state",0,{dim:true,cls:"fm-dev-only"}))
      +btn(p+"admin-console","Operator console&hellip;",0,{cls:"fm-dev-only",hidden:true})
      +dev;
    var dm=chk(p+"dice-cb","Player rolls own dice",0,p+"dice-label")/* #329 — off = the GM rolls; ON for a new player (#641). At the Settings top level since #673 (owner 2026-10-30): under Narrative options it was out of reach on a short phone */
      +drawer(p+"appearance",p+"appearancemenu","🎨 Appearance",0,null,app)
      +drawer(p+"audio",p+"audiomenu","🔊 Audio",0,null,aud)
      +drawer(p+"narropts",p+"narroptsmenu","&#128214; Narrative options",0,null,narr)
      +drawer(p+"automode",p+"automodemenu","&#128663; Auto Mode",0,null,auto)
      +"<div class='fm-dev-only'>"+drawer(p+"devtools",p+"devtoolsmenu","🛠 Dev tools",0,null,dev)+"</div>"
      +sep(true)
      +btn(p+"server-connect","☁ Connect to server",0,{cls:"fm-dev-only"})
      +btn(p+"server-disconnect","☁ Disconnect (<span id='"+p+"server-user'></span>)",0,{hidden:true,cls:"fm-dev-only"})
      +btn(p+"clearcache","⟳ Clear cache &amp; reload",0,{color:"var(--t2)",cls:"fm-dev-only"});
    h+=drawer(p+"devmode",p+"devmenu","⚙ Settings",0,"var(--t2)",dm);
    h+=btn(p+"clearcache-top","⟳ Clear cache &amp; reload",0,{color:"var(--t2)"});
    h+=sep();
    h+=g?btn(p+"newgame","New Game",0,{color:"var(--dng)",hovBg:"var(--dng-faint)"}):btn(null,"New Game",0,{dim:true,color:"var(--dng)"});
    el.innerHTML=h;
    var dc=document.getElementById(p+"dark-cb");if(dc)dc.checked=document.documentElement.getAttribute("data-theme")!=="light";/* #634: the row mirrors the theme the head script already applied — honest before init() runs loadTheme */
  });
  if(typeof applyMenuTier==="function")applyMenuTier();/* #289: a cached serverAccount (autoConnect) may already know the tier */
}
// Close every flyout/drawer in a menu and reset its arrows — called when a File menu
// OPENS, so a flyout left open last time doesn't pop back as a floating panel.
function resetFileSubmenus(menuEl){
  if(!menuEl)return;
  Array.prototype.forEach.call(menuEl.querySelectorAll(".fm-sub"),function(s){s.style.display="none";s.style.left="";s.style.right="";});
  Array.prototype.forEach.call(menuEl.querySelectorAll("[id$='-arrow']"),function(a){a.style.transform="";});
}
function wireButtons(){if(typeof wireSummaryNpcLinks==="function")wireSummaryNpcLinks();/* #452 */
  buildFileMenus(); // all three File menus render from ONE spec before any wiring binds to them
  document.getElementById("api-btn").addEventListener("click",submitKey);
  document.getElementById("api-input").addEventListener("keydown",function(e){if(e.key==="Enter")submitKey();});
  /* #377: the two key fields sit in forms so Chrome stops warning "password field is not contained in a form"; the forms never submit */
  ["api-form","fal-form"].forEach(function(id){var f=document.getElementById(id);if(f)f.addEventListener("submit",function(e){e.preventDefault();});});
  // §3 accounts: the first-run screen leads with sign-in; BYOK folds behind a disclosure.
  var _gh=document.getElementById("api-signin-github");if(_gh)_gh.addEventListener("click",function(){signInFromApiScreen("github");});
  var _gg=document.getElementById("api-signin-google");if(_gg)_gg.addEventListener("click",function(){signInFromApiScreen("google");});
  var _bt=document.getElementById("api-byok-toggle");if(_bt)_bt.addEventListener("click",function(){var s=document.getElementById("api-byok-sec");var open=s.style.display==="none";s.style.display=open?"block":"none";_bt.innerHTML="I have my own API keys "+(open?"&#9652;":"&#9662;");});
  document.getElementById("tone-next").addEventListener("click",function(){if(wizardCommit(1))goStep(2);});/* #705: every Next runs its step's WIZARD_STEP_COMMIT entry (char-creation.js) */
  document.getElementById("id-back").addEventListener("click",function(){goStep(1);});
  document.getElementById("anc-back-detail").addEventListener("click",hideAncDetail);
  document.getElementById("anc-next").addEventListener("click",function(){if(wizardCommit(2))goStep(3);});
  document.getElementById("cls-back").addEventListener("click",function(){goStep(2);});
  document.getElementById("cls-next").addEventListener("click",function(){if(wizardCommit(3))goStep(4);});
  document.getElementById("sts-back").addEventListener("click",function(){goStep(3);});
  document.getElementById("sts-next").addEventListener("click",function(){if(wizardCommit(4))goStep(5);});
  document.getElementById("roll-btn").addEventListener("click",rollAllStats);
  document.getElementById("char-alignment").addEventListener("change",function(){if(!cs.deityEdited)buildStep6Deity();});
  document.getElementById("char-deity").addEventListener("input",function(){cs.deityEdited=this.value!==getDefaultDeity();});
  document.getElementById("ft-back").addEventListener("click",function(){goStep(4);});
  document.getElementById("ft-next").addEventListener("click",function(){if(wizardCommit(5))goStep(6);});
  document.getElementById("ft-upload").addEventListener("click",function(){document.getElementById("ft-portrait-file").click();});
  document.getElementById("ft-portrait-file").addEventListener("change",function(){var file=this.files[0];if(!file)return;var reader=new FileReader();reader.onload=function(e){compressPortrait(e.target.result,function(compressed){if(!compressed)return;cs.portrait=compressed;refreshFtPortrait();});};reader.readAsDataURL(file);this.value="";});
  document.getElementById("ft-render").addEventListener("click",function(){ftRenderPortrait();});
  document.getElementById("ft-derive").addEventListener("click",function(){ftDeriveAppearance();});
  document.getElementById("rv-back").addEventListener("click",function(){wizardReviewBack();});/* audit 2026-11-19, C5 */
  document.getElementById("rv-card").addEventListener("click",function(e){if(e.target&&e.target.closest&&e.target.closest("#rv-portrait-btn"))ftRenderPortrait(document.getElementById("rv-portrait-status"));});/* #380: delegated — the card is rebuilt on every change */
  document.getElementById("rv-go").addEventListener("click",confirmChar);
  injectSparkleButtons();
  injectPlumeButtons();/* #628: the large editor beside Trait / Flaw / Motivation */
  document.getElementById("rv-start-loc").addEventListener("change",function(){document.getElementById("rv-start-loc-custom").style.display=this.value==="custom"?"block":"none";});
  document.getElementById("rv-start-level").addEventListener("change",function(){var b=document.getElementById("rv-go");if(b)b.textContent=parseInt(this.value)>=3?"Assign level perks":"Begin your journey";buildDots();});
  // Audit 07/16 #4: rebuild the review card only when it's visible (step 6) — goStep(6) always
  // calls buildReview() on entry (char-creation.js goStep), so a name typed earlier can't go stale.
  document.getElementById("char-name").addEventListener("input",function(){cs.name=this.value.trim();if(cs.step===6)buildReview();});
  document.getElementById("state-btn").addEventListener("click",function(){document.getElementById("sidebar").classList.toggle("open");});
  /* #642 (owner 2026-10-18): the hero's name in the HUD opens the character sheet — on a phone it was reachable only through the Party panel behind the handle; the File menu stays free of gameplay */
  var _hudName=document.getElementById("hud-name");
  _hudName.addEventListener("click",function(){showCharSheet();});
  _hudName.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();showCharSheet();}});
  combatAlliesWire();/* #877: a companion's row in a fight opens their sheet */
  if(typeof atlasDoorWire==="function")atlasDoorWire();/* #684 (owner 2026-11-04): the location name opens the map — in a campaign that has one */
  document.getElementById("sb-close").addEventListener("click",function(){document.getElementById("sidebar").classList.remove("open");});
  document.getElementById("sendbtn").addEventListener("click",function(){sendAction(null);});
  // #49 phase 1: on-screen keyboards fat-finger Enter mid-thought and each accidental send is a
  // real turn — on mobile (same ≤768px breakpoint as the menu fallback) ONLY the Send button
  // submits. Desktop keeps Enter-sends. Phase 2 (true multiline = textarea swap) is TODO #49.
  // Width 0 (hidden/prerendered tab) must FAIL OPEN to desktop behavior — a swallowed desktop
  // Enter reads as "game broken"; a fat-finger send is merely annoying.
  document.getElementById("action-input").addEventListener("keydown",function(e){if(e.key==="Enter"&&!e.shiftKey){var _w=window.innerWidth||document.documentElement.clientWidth||9999;if(_w>0&&_w<=768){e.preventDefault();return;}sendAction(null);}});
  // × clear (#33) — visibility is pure CSS (:placeholder-shown), so programmatic clears (send, Car Mode mic) hide it for free
  storyJumpWire();/* owner 2026-12-14: the jump to the latest */
  document.getElementById("input-clear").addEventListener("click",function(){var inp=document.getElementById("action-input");inp.value="";inp.focus();});
  document.getElementById("sync-btn").addEventListener("click",showSyncModal);/* #634: the button is operator-only (fm-dev-only in index.html) */
  document.getElementById("render-btn").addEventListener("click",doRender);
  document.getElementById("file-btn").addEventListener("click",function(e){e.stopPropagation();var fm=document.getElementById("file-menu");var opening=fm.style.display!=="block";if(opening)resetFileSubmenus(fm);fm.style.display=opening?"block":"none";if(opening&&typeof menuFit==="function")menuFit(fm);/* #673 */});
  document.addEventListener("click",closeAllMenus);/* #15④: was the closeAllMenus body unrolled inline */
  // ── Shared menu wiring across all three File menus (fm-, cs-fm-, api-fm-) ──
  var _menus=[{pfx:"fm-",menu:"file-menu",imp:""},{pfx:"cs-fm-",menu:"cs-file-menu",imp:"cs-"},{pfx:"api-fm-",menu:"api-file-menu",imp:"api-"}];
  _menus.forEach(function(m){
    var close=function(){document.getElementById(m.menu).style.display="none";};
    var vd=document.getElementById(m.pfx+"version");if(vd)vd.textContent=APP_VERSION;
    // Toggle button
    if(m.pfx!=="fm-"){var tb=document.getElementById(m.imp+"file-btn");if(tb)tb.addEventListener("click",function(e){e.stopPropagation();var mu=document.getElementById(m.menu);var opening=mu.style.display!=="block";if(opening)resetFileSubmenus(mu);mu.style.display=opening?"block":"none";if(opening&&typeof menuFit==="function")menuFit(mu);/* #673 */});}
    // Items that close the menu then call a function
    [["campaigns",showCampaignPicker],["account",showAccountModal],["bugreport",showBugReportModal],["rules",showRulesModal],["llm",showProviderModal],["prose",showProseModal],["usage",showUsageModal],["fal-key",showRenderOptionsModal],["server-connect",connectToServer],["server-disconnect",disconnectFromServer],["set-folder",setCampaignFolder],["clear-folder",clearCampaignFolder]].forEach(function(it){
      var el=document.getElementById(m.pfx+it[0]);if(el)el.addEventListener("click",function(){close();it[1]();});
    });
    // Direct click handlers (no close needed)
    [["clearcache",clearCacheAndReload],["clearcache-top",clearCacheAndReload],["home",function(){location.href="home.html";}],["guide",function(){closeAllMenus();window.open("DOC/beta-guide.html","_blank","noopener");}],["admin-console",function(){location.href="admin_console.html";}]].forEach(function(it){
      var el=document.getElementById(m.pfx+it[0]);if(el)el.addEventListener("click",it[1]);
    });
    // Change handlers
    [["adult-cb",toggleAdultMode],["dice-cb",togglePlayerDice],["stake-cb",toggleDiceStake],["font-lg",toggleFontSize],["dark-cb",toggleDarkMode]].forEach(function(it){
      var el=document.getElementById(m.pfx+it[0]);if(el)el.addEventListener("change",it[1]);
    });
    // Cascading submenu toggles: Settings, Save/Load, and the five nested in Settings —
    // Appearance, Audio, Narrative options, Auto Mode (#673), Dev tools (#634).
    // Desktop flyouts pick their side from the PARENT ITEM's position before opening:
    // whichever side of the screen has more room gets the panel (away from the closest
    // edge). CSS default is leftward (right:100%); rightward is the inline override.
    [["devmode","devmenu"],["saveload","saveloadmenu"],["appearance","appearancemenu"],["audio","audiomenu"],["narropts","narroptsmenu"],["automode","automodemenu"],["devtools","devtoolsmenu"]].forEach(function(sm){
      var tg=document.getElementById(m.pfx+sm[0]);
      if(tg)tg.addEventListener("click",function(e){
        e.stopPropagation();
        var sub=document.getElementById(m.pfx+sm[1]),arrow=document.getElementById(m.pfx+sm[0]+"-arrow");
        var open=sub.style.display!=="none";
        if(open){sub.style.display="none";}
        else{
          sub.style.left="";sub.style.right="";
          var a=tg.getBoundingClientRect();
          if(window.innerWidth-a.right>a.left){sub.style.right="auto";sub.style.left="100%";}
          sub.style.display="block";
        }
        if(arrow)arrow.style.transform=open?"":"rotate(90deg)";
        /* #673 (owner 2026-10-30): a menu's bottom never passes the screen's bottom — a desktop flyout is sat up on its own;
           a phone accordion grows the File menu, so the File menu is sat up. Never scrolled: a menu too tall for the screen
           is a design fault for the spec above (dev/tests-673-menu-fit.js). */
        if(typeof menuFit==="function"){if(!open&&getComputedStyle(sub).position==="absolute")menuFit(sub);else{var fm=document.getElementById(m.menu);if(fm)menuFit(fm);}}
      });
    });
    // Import inputs (different prefix pattern: "", "cs-", "api-")
    var ii=document.getElementById(m.imp+"import-inp");if(ii)ii.addEventListener("change",importSave);
    var ic=document.getElementById(m.imp+"import-char-btn");if(ic)ic.addEventListener("click",showCharacterBrowser);
  });
  // Stop checkbox label clicks from bubbling to the document close-menu handler
  ["adult-cb","dice-cb","stake-cb","font-lg","dark-cb","legacy-cb","autosend","autolisten","sttconfirm","sound-cb","ambient-cb","ambient-volume","ambient-unlock"].forEach(function(sfx){/* autosend/autolisten added so toggling them doesn't close the File menu (audit E67); walks via eachMenuEl (#15⑤); sttconfirm joined at #77 */
    eachMenuEl(sfx,function(el){
      var lbl=el.closest("label")||el.parentElement;
      if(lbl)lbl.addEventListener("click",function(e){e.stopPropagation();});
    });
  });
  // Legacy characters checkbox + chance input (synced across all three menus)
  eachMenuEl("legacy-cb",function(el){
    el.addEventListener("change",function(){
      legacyCharsOn=el.checked;saveLegacySettings();
      if(el.checked&&typeof loadLegacyLibrary==="function")loadLegacyLibrary();
      eachMenuEl("legacy-cb",function(o){if(o!==el)o.checked=el.checked;});
    });
  });
  eachMenuEl("legacy-pct",function(el){
    el.addEventListener("change",function(){
      var v=parseInt(el.value,10);if(isNaN(v)||v<1)v=1;if(v>100)v=100;
      el.value=v;legacyChancePct=v;saveLegacySettings();
      eachMenuEl("legacy-pct",function(o){if(o!==el)o.value=v;});
    });
    el.addEventListener("click",function(e){e.stopPropagation();});
  });
  // ── Game-screen-only menu items ──
  document.getElementById("fm-export").addEventListener("click",exportSave);
  /* #23① sweep: the tone-step "↩ Import existing save" input was removed — redundant with File ▸ Import Character / Load Game (its importSave wiring went with it) */
  document.getElementById("open-blueprint-browser").addEventListener("click",showBlueprintBrowser);
  document.getElementById("random-hero").addEventListener("click",function(){aiRandomHero(this);});/* #354 */
  document.getElementById("stepdots").addEventListener("click",function(e){var d=e.target&&e.target.closest?e.target.closest(".dot[data-step]"):null;if(d&&typeof wizardJump==="function")wizardJump(parseInt(d.getAttribute("data-step"),10));});/* #378 back, #705 ahead — the bar's jump runs the steps' checks */
  document.getElementById("blueprint-clear").addEventListener("click",clearBlueprint);
  document.getElementById("fm-sync-mob").addEventListener("click",function(){document.getElementById("file-menu").style.display="none";showSyncModal();});
  document.getElementById("fm-state-mob").addEventListener("click",function(){document.getElementById("file-menu").style.display="none";document.getElementById("sidebar").classList.toggle("open");});
  document.getElementById("fm-render-mob").addEventListener("click",function(){document.getElementById("file-menu").style.display="none";doRender();});
  document.getElementById("fm-export-char").addEventListener("click",exportCharacter);
  document.getElementById("fm-export-party").addEventListener("click",uploadPartyToLibrary);/* #470 */
  document.getElementById("fm-export-bp").addEventListener("click",exportBlueprint);
  document.getElementById("fm-export-narr").addEventListener("click",exportNarrativeHtml);
  document.getElementById("fm-save-memento").addEventListener("click",saveNarrativeMemento);
  /* #761 (owner 2026-11-15): the wizard's Import character button, left of File — the same door as the menu row above */
  var _ict=document.getElementById("cs-import-char-top");if(_ict)_ict.addEventListener("click",showCharacterBrowser);
  // (import-char-btn is already wired in the shared _menus loop above — audit E66 removed the duplicate here)
  document.getElementById("fm-newgame").addEventListener("click",newGame);
  document.getElementById("fm-carmode").addEventListener("click",function(){closeAllMenus();showCarMode();});
  document.getElementById("fm-talk").addEventListener("click",function(){closeAllMenus();if(typeof showTalkPicker==="function")showTalkPicker();});/* #633 */
  document.getElementById("fm-ending").addEventListener("click",function(){closeAllMenus();if(typeof showEndingOfferModal==="function")showEndingOfferModal();});/* #364 */
  var _fmClose=document.getElementById("fm-close");if(_fmClose)_fmClose.addEventListener("click",function(){closeAllMenus();if(typeof showCloseCampaignModal==="function")showCloseCampaignModal();});/* #6 G4 */
  document.getElementById("car-close-btn").addEventListener("click",hideCarMode);
  document.getElementById("car-tap-btn").addEventListener("click",_carTap);
  document.getElementById("car-prev-btn").addEventListener("click",_carPrev);
  document.getElementById("car-next-btn").addEventListener("click",_carNext);
  // TTS
  document.getElementById("tts-btn").addEventListener("click",function(){if(typeof TTS!=="undefined")TTS.toggle();});
  eachMenuEl("tts-settings",function(el){el.addEventListener("click",function(){closeAllMenus();if(typeof TTS!=="undefined")TTS.showSettingsModal();});});
  eachMenuEl("dice-look",function(el){el.addEventListener("click",function(){closeAllMenus();if(typeof showDiceLookModal==="function")showDiceLookModal();});});/* #669 */
  if(typeof TTS!=="undefined")TTS.loadSettings();
  // TODO #7: UI sound library toggle + test (see the buildFileMenus comment above for why this
  // lives here instead of inside the Voice Settings modal).
  eachMenuEl("sound-cb",function(el){el.addEventListener("change",function(){if(typeof Sound!=="undefined")Sound.setEnabled(el.checked);eachMenuEl("sound-cb",function(o){if(o!==el)o.checked=el.checked;});});});
  if(typeof Sound!=="undefined"){var _sndOn=Sound.enabled();eachMenuEl("sound-cb",function(el){el.checked=_sndOn;});}
  eachMenuEl("sound-test",function(el){el.addEventListener("click",function(e){e.stopPropagation();if(typeof showSoundModal==="function")showSoundModal();});});
  // STT (speech-to-text dictation) — Car Mode foundation
  document.getElementById("mic-btn").addEventListener("click",function(){if(typeof STT!=="undefined")STT.toggle();});
  eachMenuEl("autosend",function(el){el.addEventListener("change",function(){if(typeof STT!=="undefined")STT.setAutoSend(el.checked);});});
  // rank 6 (todo_carplay) — "Auto-listen after narration" pref: default ON (today's auto-mic
  // behavior) whenever STT.isAutoListen isn't wired up yet, per the cross-lane contract in
  // ui-carmode.js's _carAutoMic. Wired/initialized exactly like autosend above.
  eachMenuEl("autolisten",function(el){el.addEventListener("change",function(){if(typeof STT!=="undefined"&&STT.setAutoListen)STT.setAutoListen(el.checked);});});
  // #77 — "Confirm unclear voice input" (the Layer-2 gate; DOC/Research/DOC_nonsense_filter.html §4).
  // Default ON when unset; wired/initialized exactly like autolisten above.
  eachMenuEl("sttconfirm",function(el){el.addEventListener("change",function(){if(typeof STT!=="undefined"&&STT.setConfirmGate)STT.setConfirmGate(el.checked);eachMenuEl("sttconfirm",function(o){if(o!==el)o.checked=el.checked;});});});
  if(typeof STT!=="undefined")STT.loadSettings();
  if(typeof STT!=="undefined"&&typeof STT.isAutoListen==="function"){var _alOn=STT.isAutoListen();eachMenuEl("autolisten",function(el){el.checked=_alOn;});}
  if(typeof STT!=="undefined"&&typeof STT.isConfirmGate==="function"){var _cgOn=STT.isConfirmGate();eachMenuEl("sttconfirm",function(el){el.checked=_cgOn;});}
  // Suggested-action buttons: plain tap = fill input (editable); long-press (~500ms) = execute the turn.
  // (Ctrl/Cmd-click is handled in sendSuggestedAction.) Delegated so it covers dynamically-added buttons.
  (function(){
    var area=document.getElementById("story-narrative");if(!area)return;
    var timer=null,sx=0,sy=0,armed=null;
    function clear(){if(timer){clearTimeout(timer);timer=null;}if(armed){armed.classList.remove("qa-hold");armed=null;}}
    area.addEventListener("pointerdown",function(e){
      var btn=e.target&&e.target.closest?e.target.closest(".qa"):null;if(!btn)return;
      _qaTapPointer=e.pointerType||"";
      sx=e.clientX;sy=e.clientY;armed=btn;btn.classList.add("qa-hold");
      timer=setTimeout(function(){
        timer=null;if(!armed)return;var b=armed;armed=null;b.classList.remove("qa-hold");
        _qaSuppressUntil=Date.now()+900;          // swallow the trailing click
        var a=b.getAttribute("data-action");if(a&&!busy)sendAction(toFirstPerson(a));
      },500);
    });
    area.addEventListener("pointermove",function(e){if(timer&&(Math.abs(e.clientX-sx)>10||Math.abs(e.clientY-sy)>10))clear();});
    area.addEventListener("pointerup",clear);
    area.addEventListener("pointercancel",clear);
    area.addEventListener("pointerleave",clear);
    area.addEventListener("contextmenu",function(e){if(e.target&&e.target.closest&&e.target.closest(".qa"))e.preventDefault();});
  })();
  // Flush the debounced server sync on exit/background so the 1.5s window can't drop the last
  // turn (best-effort — same fetch guarantees as before, minus the window). JP0-11: the flush is
  // SIZE-BOUNDED — over the 64 KiB keepalive body cap the adapter marks the campaign instead of
  // attempting a request the browser will reject, and pushes it at the next launch (CLAUDE.md §16).
  window.addEventListener("beforeunload",function(){snapshotActiveCamp({noSync:true});/* D11: the snapshot's own debounce flush is a PLAIN fetch — abandoned on unload (E34), so it only double-counted usage.syncPosts and set _syncing on the way out. The keepalive beacon below is the one POST that can land. */if(typeof storageAdapter!=="undefined"&&storageAdapter.syncNow)storageAdapter.syncNow(true);/* keepalive flush — plain fetch is abandoned on unload (E34) */});
  document.addEventListener("visibilitychange",function(){if(document.visibilityState==="hidden"&&typeof storageAdapter!=="undefined"&&storageAdapter.syncNow)storageAdapter.syncNow(true);/* page-hide can precede unload on mobile — keepalive (E34) */});
  if(typeof mobileInit==="function")mobileInit();
  document.getElementById("psh-party").addEventListener("click",function(){secCol.party=!secCol.party;document.getElementById("pss-party").classList.toggle("col",secCol.party);});
  document.getElementById("psh-quest").addEventListener("click",function(){secCol.quest=!secCol.quest;document.getElementById("pss-quest").classList.toggle("col",secCol.quest);});
  document.getElementById("psh-inv").addEventListener("click",function(){secCol.inv=!secCol.inv;document.getElementById("pss-inv").classList.toggle("col",secCol.inv);});
  document.getElementById("psh-ab").addEventListener("click",function(){secCol.ab=!secCol.ab;document.getElementById("pss-ab").classList.toggle("col",secCol.ab);});
  document.getElementById("psh-sp").addEventListener("click",function(){secCol.sp=!secCol.sp;document.getElementById("pss-sp").classList.toggle("col",secCol.sp);});
}
function submitKey(){var k=document.getElementById("api-input").value.trim();if(!k){document.getElementById("api-warn").textContent="Enter an API key.";return;}apiKey=k;providerKeys[activeProvider]=k;store.set(AKK,k);saveProviderSettings();var falEl=document.getElementById("fal-input");var fk=falEl?falEl.value.trim():"";if(fk){falKey=fk;store.set(FAL_KEY_K,fk);}document.getElementById("api-screen").style.display="none";init();}
function initSettings(){
  loadRules();loadAdultMode();loadSuggestInband();loadPlayerDice();loadDiceStake();loadProseAuthor();loadLegacySettings();
  if(typeof loadLegacyLibrary==="function")loadLegacyLibrary();
  loadTheme();loadFontSize();updateServerUI();/* #634: loadTheme re-applies what the head script set and checks the menu row */
}
// Rebuild the story pane from worldState.transcript — the canonical narrative record (audit #18).
// Replaces the old narrativeHtml DOM-snapshot round-trip: the transcript survives reloads and
// device hops complete and ordered, where the DOM copy was truncated and UI-polluted. Renders the
// last `maxEntries` entries (default 20) with an "earlier turns omitted" note when trimmed.
// Dice blocks and system messages are not in the transcript by design (story prose only).
// Returns true if it painted anything. clearFirst wipes the pane before painting (server
// reconcile, where stale content must be replaced); without it, entries append after whatever
// header lines the caller already wrote (init/campaign-load "Welcome back" messages).
function rebuildNarrativeFromTranscript(maxEntries,clearFirst){
  if(!worldState||!worldState.transcript)return false;
  // v1.240 (no-silent-failures): a NON-ARRAY transcript (the {__lz:…} compressed shape leaking
  // in-memory — the poisoned-blob class UA3 guards at the localStorage boundary) used to fall
  // through the .length check SILENTLY, leaving stale story content under fresh state (the
  // Ammut F5 incident). Shout and bail; the next loadState self-heals via parseWorldState.
  if(!(worldState.transcript instanceof Array)){console.warn("[replay] worldState.transcript is not an array ("+(worldState.transcript.__lz?"compressed {__lz} blob":"unknown shape")+") — story pane NOT rebuilt; a reload will self-heal via parseWorldState");if(typeof showToast==="function")showToast("⚠ Story pane could not rebuild — reload to fix.");return false;}
  if(!worldState.transcript.length)return false;
  var story=document.getElementById("story-narrative");if(!story)return false;
  if(clearFirst)story.innerHTML="";
  var tr=worldState.transcript.filter(function(e){return e&&!e.bk;}),n=(typeof maxEntries==="number"&&maxEntries>0)?maxEntries:20,start=Math.max(0,tr.length-n),i,lastNar=null;_storyShown=n;/* #206b: a non-number (the old checkpoint call passed true) means the default, never one entry */
  if(!tr.length)return true;/* typed bookkeeping exists, so suppress sessionLog fallback; there is simply no story row to paint */
  /* #206b (owner, 2026-09-09: "I can only scroll back to turn 137"): the omitted line is a CONTROL — earlier frames must
     exist in the page before their Render button can. Loads STORY_EARLIER_STEP more entries per press, keeps the reader's place. */
  if(typeof _storyDomAllow!=="undefined"&&n>STORY_DOM_CAP)_storyDomAllow=n;/* #206b: a deliberate deeper rebuild is not trimmed back to the base cap on its own appends */
  for(i=start;i<tr.length;i++){var e=tr[i];
    if(e.r==="player")addMsg("player",escHtml(e.x),{rebuild:true});/* #206b: a rebuilt player line is not live play */
    else lastNar=addMsg("narrator",preRollProseHtml(e.x,i===tr.length-1&&checkHoldsProse(worldState.pendingCheck)),{replayText:e.x,turn:e.t,sp:e.sp,ck:e.ck});/* #767: a reload is not a way to read the prose a waiting roll holds *//* #9: sp rides the entry, so a rebuilt old turn replays with its original voices *//* transcript is model/user text — escape on replay (audit E11) */
  }
  if(lastNar&&worldState.lastActions){var bd=document.createElement("div");bd.innerHTML=buildActionButtons(worldState.lastActions);if(bd.firstChild)lastNar.appendChild(bd.firstChild);}
  if(typeof storyEarlierNote==="function")storyEarlierNote();/* #206b */
  if(worldState.pendingCheck&&typeof showRollModal==="function")showRollModal();/* #677: a reload is not a way out — the roll waits as a modal until the die or Hold back */
  story.scrollTop=story.scrollHeight;
  return true;
}
var _storyShown=20,STORY_EARLIER_STEP=60;
function showEarlierTurns(step){
  var story=document.getElementById("story-narrative");if(!story||!worldState)return false;
  var oldH=story.scrollHeight,oldTop=story.scrollTop,n=_storyShown+((typeof step==="number"&&step>0)?step:STORY_EARLIER_STEP);
  if(typeof _storyDomAllow!=="undefined")_storyDomAllow=n;/* #206b: lift the cap to what the reader asked for BEFORE the rebuild appends */
  if(!rebuildNarrativeFromTranscript(n,true))return false;
  if(typeof restoreSavedRenders==="function"){try{restoreSavedRenders();}catch(e){}}/* saved images re-attach to their frames by turn */
  story.scrollTop=Math.max(0,story.scrollHeight-oldH+oldTop);/* the reader stays on the frame they were reading */
  return true;
}
function initReplaySession(){
  if(rebuildNarrativeFromTranscript())return; // transcript-based replay (v1.146)
  // Fallbacks for saves without a transcript (pre-v1.62): last sessionLog exchange, else recap.
  var sll=sessionLog.length;
  if(sll>=2){
    var slu=sessionLog[sll-2],sla=sessionLog[sll-1];
    if(slu&&slu.role==="user")addMsg("player",escHtml(slu.content));
    if(sla&&sla.role==="assistant"){
      var slc=cleanTxt(sla.content),sld=diceTxt(sla.content);
      var _rab=worldState.lastActions?buildActionButtons(worldState.lastActions):parseActions(slc,sla.content).btns||"";
      addMsg("narrator",(sld||"")+"<p>"+escProse(slc)+"</p>"+_rab);/* escape on replay (audit E11) */
    }
  }else{
    var wbSrc=memory&&memory.chapters&&memory.chapters.length?memory.chapters[memory.chapters.length-1].summary:null;
    if(!wbSrc&&worldState.eventHistory&&worldState.eventHistory.length){
      var wbE=worldState.eventHistory[worldState.eventHistory.length-1];
      wbSrc=typeof wbE==="string"?wbE:(wbE&&wbE.summary)||null;
    }
    if(wbSrc)addMsg("narrator","<p><em>Previously:</em> "+escHtml(publicRecapText(wbSrc))+"</p>");
  }
}
// Home navigation carries intent in the URL; only the existing New Game flow may save/switch campaigns.
function consumeHomeCampaignAction(saved){
  var url=new URL(location.href);
  if(url.searchParams.get("campaign")!=="new")return false;
  url.searchParams.delete("campaign");
  history.replaceState(history.state,"",url.pathname+url.search+url.hash);
  if(saved)newGame();
  return true;
}
function initState(saved){
  if(saved&&worldState){
    if(!getActiveCampId())migrateToCampaigns();
    dedupeActiveCampSlots();/* B4: free the active campaign's ~590K standing slot duplicate for this session (recreated at unload) */
    checkLegacyCharacter();showGame();syncUI();initAbilities();initSpells();if(typeof villageRefreshOnEntry==="function")villageRefreshOnEntry();/* #6 E13 */
    addMsg("system","Welcome back, "+worldState.character.name+".");
    addMsg("system",worldState.world.location+" | Turn "+worldState.turn+" | "+Object.keys(memory.npcs).length+" NPCs in memory");
    initReplaySession();
    // #14 (B16 residual): a page killed between a failed turn and the retry tap used to erase
    // the typed action. If a campaign-matching pending action survived, hand it back into the
    // (empty) box — restoreFailedInput's refuse-to-clobber rule applies unchanged. NOT cleared
    // here: it clears when a turn actually commits, so a second kill still restores it.
    var _pa=(typeof restorePendingAction==="function")?restorePendingAction():null;
    if(_pa){var _pi=document.getElementById("action-input");
      if(_pi&&restoreFailedInput(_pi,_pa)){addMsg("system","↩ Your last action didn't get through — it's back in the box. Press Send to retry.");if(typeof showToast==="function")showToast("↩ Unsent action recovered");}
    }
    if(typeof pendingRollOffer==="function")pendingRollOffer();/* audit 2026-11-19, U7: a roll made but never delivered is offered again — as a roll, never as text in the box */
    /* #81: unanswered item-canon proposals ride the save — resurface them on boot so closing
       the tab can never silently strand a proposal (the confirm modal is the only path to canon). */
    if(worldState.pendingItemDefs&&worldState.pendingItemDefs.length&&typeof showItemDefConfirmModal==="function")showItemDefConfirmModal();if(worldState.pendingRewardClaims&&worldState.pendingRewardClaims.length&&typeof showRewardClaimModal==="function")showRewardClaimModal();/* #215: an unanswered claim survives the tab closing */
    if(typeof restoreCheckpointHolder==="function")restoreCheckpointHolder();
    if(typeof deathArrivalRearm==="function")deathArrivalRearm();/* #777 review: an arrival still owed when the last session ended */
    if(worldState&&worldState.denouementOwed&&typeof campaignDenouement==="function")setTimeout(campaignDenouement,500);/* #301: a denouement the last session could not write *//* #300: the in-memory camp is gone after a reload — refill from IndexedDB, else the server */
    if(worldState&&!worldState.checkpoint&&!campaignEnded()&&typeof takeCheckpoint==="function")takeCheckpoint("upgrade camp");/* #300: a pre-v1.774 campaign gets its first camp where it stands */
    if(typeof resurfaceLevelUpOwed==="function")resurfaceLevelUpOwed();/* #284: owed archetype/stat/spell milestones ride the save — re-open them on boot so a reload can never strand an earned pick */
    // #30: bring back the campaign folder (a plain var until now, so every reload silently
    // dropped it), THEN re-attach any saved renders to the turns they belong to. Ordered and
    // chained — restoreSavedRenders needs the handle. Both fail soft: no folder, no permission,
    // or a deleted file just means fewer images, never an error path for the player.
    if(typeof restoreCampaignFolder==="function"){
      restoreCampaignFolder().then(function(ok){
        if(ok&&typeof restoreSavedRenders==="function")return restoreSavedRenders();
        return 0;
      }).then(function(n){
        if(n)console.info("[files] restored "+n+" saved render"+(n===1?"":"s")+" into the narrative");
      }).catch(function(e){console.warn("[files] render restore skipped:",e&&e.message);});
    }
    if(worldState.combat){document.getElementById("cpanel").classList.add("active");updateCombat();}
    if(typeof migratePendingCompanionSheets==="function")migratePendingCompanionSheets();// backfill sheet-less party members in existing saves (audit P2)
    if(typeof seatRecordPeopleFromLibrary==="function")seatRecordPeopleFromLibrary();/* #623: the hero's people from the library (idempotent) */
    // rank 13 (todo_carplay) — restore Car Mode across a reload/tab-reclaim mid-drive; flag
    // expires after 6h so a desktop session weeks later doesn't boot back into the car UI. The
    // × close button (hideCarMode) always clears the flag, so it stays the escape hatch either way.
    try{
      var _cmFlag=store.get("tnd_carmode_v1");
      if(_cmFlag){
        var _cmData=JSON.parse(_cmFlag);
        if(_cmData&&_cmData.on&&(Date.now()-_cmData.t)<6*3600*1000&&typeof showCarMode==="function")showCarMode();
        else store.del("tnd_carmode_v1");
      }
    }catch(e){store.del("tnd_carmode_v1");}
    if(consumeHomeCampaignAction(true))return;
    if(typeof offerHomeHandoff==="function")offerHomeHandoff();/* #441: a story picked on Home is offered, never silently ignored, when a campaign is already saved */
  }else{
    /* #599 (a): a saved campaign this build could not read (written by a newer build) never gets the wizard — a new game
       would save over it. The refusal screen's only way on is a reload, which fetches the newer build. */
    if(typeof versionRefusedLoad==="function"&&versionRefusedLoad()){showVersionRefusedScreen(versionRefusedLoad());return;}
    var _wizard=function(){
      showChar();
      consumeHomeCampaignAction(false);
      if(typeof consumeHomeQuickStart==="function"&&consumeHomeQuickStart())return;/* #307: a hero + story picked on the home page — the campaign is already running */
      if(typeof consumeHomeBlueprint==="function")consumeHomeBlueprint();/* #290: a blueprint picked on the home page */
    };
    /* audit 2026-11-19, S3: a saved campaign this build could not read or prepare never gets the wizard unasked — a new
       game's first save would write over the only copy. The screen names the reason and the wizard is one of its choices. */
    if(typeof unreadableLoad==="function"&&unreadableLoad()){showUnreadableSaveScreen(unreadableLoad(),_wizard);return;}
    _wizard();
  }
}
/* #810: a blueprint sent from the Home shelf may wait in the large store; it is read before start-up looks at the hand-offs.
   homeParcelStage never rejects and answers within HOME_PARCEL_WAIT_MS. */
function init(){initSettings();var go=function(){storageAdapter.load(initState);};if(typeof homeParcelStage==="function")homeParcelStage().then(go);else go();}
window.addEventListener("load",function(){wireButtons();loadFalKey();loadRenderModel();loadProviderSettings();var _ki=document.getElementById("api-input");if(_ki&&PROVIDERS[activeProvider])_ki.placeholder=PROVIDERS[activeProvider].keyHint;/* #661: the key hint follows the provider (gemini by default), never a hard-wired sk-ant */var k=providerKeys[activeProvider];if(k)apiKey=k;
  // §3 accounts: a signed-in session enters WITHOUT a key — the gateway serves GM turns, and an
  // unentitled account hits the loud 402 message in-game (never a silent dead end). storageAdapter
  // auto-connected + kicked off fetchAccount at script load, so gmViaServer resolves by first turn.
  var _srv=(typeof storageAdapter!=="undefined")&&storageAdapter.isServerMode();
  if(k||_srv){document.getElementById("api-screen").style.display="none";init();}});
