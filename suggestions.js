// suggestions.js — #912: PLAYER-EYES-ONLY suggestion builder (information firewall).
// Pure: reads ONLY player-visible state and player-visible story prose; writes nothing, calls no model.
// Structurally blind to every GM-only store: campaign outline, premise GM truth, acts/arcs/hints,
// held facts, unconfirmed knowledge, hidden module-map entries, blueprint node descriptions,
// unmet NPCs/secrets, ungiven NPC names, unidentified item powers, disguised foe true names,
// unaccepted quest offers, engine notes, and raw GM tags.
// Enforced by dev/tests-912-player-suggestions.js (planted-secret leak test + static boundary scan).

var PLAYER_SUGGESTION_MAX_TOKENS=300;
var PLAYER_SUGGESTION_HISTORY_PAIRS=4;
var PLAYER_SUGGESTION_HISTORY_CHARS=5500;

var PLAYER_SUGGESTION_SYS=
  "You suggest exactly 3 short next actions for the player in a tabletop RPG, based ONLY on the player-visible state and recent narration in the user message.\n"
  +"- Suggest ONLY actions involving people, creatures, objects, carried items, and exits explicitly present in the scene or listed below. NEVER invent doors, exits, objects, quests, or people the narration has not placed there.\n"
  +"- Never suggest casting a spell or using an ability the active character (or a named present companion) does not own, and never exceed a spell's listed range: a target not present in the scene is OUT OF RANGE for a short-range spell.\n"
  +"- A spell or named ability is a spice, not a default: at most ONE of the 3 suggestions may involve casting a spell or using a named ability; the other two must be mundane actions (move, talk, observe, hide, wait, search, bargain, use a carried item).\n"
  +"- Keep the 3 options meaningfully distinct (vary between social, tactical, investigative, movement, using carried gear, resting, buying when a seller is listed, or accepting an explicit offer stated in the narration).\n"
  +"- Call characters ONLY by the names or descriptions supplied below; never invent names for unnamed strangers.\n"
  +"- FIRST take stock in \"present\" of who and what is physically in the scene right now, then write 3 concise actions (each under 10 words).\n"
  +"- Output ONLY one valid JSON object, no prose, no markdown, no backticks: {\"present\":\"one line listing who and what is in the scene\",\"actions\":[\"...\",\"...\",\"...\"]}.";

function _psMask(s){
  var t=String(s==null?"":s);
  if(typeof nameMaskText==="function")t=nameMaskText(t);
  return t;
}

function _psStripEngineNotes(s){
  return String(s||"").replace(/\[ENGINE NOTE[^\]]*\]\s*/gi,"").trim();
}

function _psCapRange(nm){
  if(typeof capabilityLookup!=="function")return "";
  var e=capabilityLookup(nm);
  if(!e||!e.range)return "";
  return String(e.range).trim();
}

function _psSheetSpells(c){
  var sp=(c&&c.spells)||[],out=[],i;
  for(i=0;i<sp.length;i++){
    if(!sp[i]||!sp[i].nm||sp[i].used)continue;
    var rng=_psCapRange(sp[i].nm);
    out.push(sp[i].nm+(rng?" (range: "+rng+")":""));
  }
  return out;
}

function _psSheetAbilities(c){
  var ab=(c&&c.abilities)||[],out=[],i;
  for(i=0;i<ab.length;i++){
    if(!ab[i]||!ab[i].nm)continue;
    var nm=ab[i].nm;
    var st=(typeof abilityUsesState==="function")?abilityUsesState(c,nm):null;
    if(st&&st.left===0)continue;
    var rng=_psCapRange(nm);
    var tag=st&&st.max?(st.left+"/"+st.max+" ready"):(rng?"range: "+rng:"");
    out.push(nm+(tag?" ("+tag+")":""));
  }
  return out;
}

function _psSheetItems(c){
  if(!c||!c.inventory)return [];
  var rows=(typeof invSnapshot==="function")?invSnapshot(c.inventory):[];
  var out=[],i;
  for(i=0;i<rows.length;i++){
    var r=rows[i];
    if(!r||!r.name)continue;
    var nm=_psMask(r.name);
    var bits=[];
    if(r.qty>1)bits.push("x"+r.qty);
    if(r.equipped)bits.push("equipped");
    var known=(typeof itemKnownDetails==="function"&&typeof itemDetails==="function")?itemKnownDetails(itemDetails(r)):null;
    if(known&&known.identified&&known.effect){
      var ef=_psMask(String(known.effect).replace(/\s+/g," ").trim());
      if(ef.length>90)ef=ef.slice(0,87)+"...";
      bits.push(ef);
    }
    out.push(nm+(bits.length?" ("+bits.join("; ")+")":""));
  }
  return out;
}

function _psRecentNarration(maxPairs,maxChars){
  var pairs=[],chars=0,i;
  var tr=(typeof worldState!=="undefined"&&worldState&&worldState.transcript instanceof Array)?worldState.transcript:null;
  if(tr&&tr.length){
    for(i=tr.length-1;i>=0&&pairs.length<maxPairs;i--){
      var e=tr[i];
      if(!e||e.bk||e.rf)continue;
      if(e.r!=="gm"&&e.r!=="narrator")continue;
      var rawGm=String(e.x||"");
      var gm=_psMask(typeof cleanTxt==="function"?cleanTxt(rawGm):rawGm).trim();
      if(!gm)continue;
      var pl="";
      if(i>0&&tr[i-1]&&tr[i-1].r==="player"&&!tr[i-1].bk){
        pl=_psMask(_psStripEngineNotes(tr[i-1].x||""));
      }
      var block=(pl?"Player: "+pl+"\n":"")+"Story: "+gm;
      if(pairs.length>0&&chars+block.length>maxChars)break;
      pairs.unshift(block);
      chars+=block.length;
    }
  }
  if(!pairs.length&&typeof sessionLog!=="undefined"&&sessionLog instanceof Array&&sessionLog.length){
    for(i=sessionLog.length-1;i>=0&&pairs.length<maxPairs;i--){
      var se=sessionLog[i];
      if(!se||se.bk||se.rf||se.role!=="assistant")continue;
      var sgm=_psMask(typeof cleanTxt==="function"?cleanTxt(String(se.content||"")):String(se.content||"")).trim();
      if(!sgm)continue;
      var spl="";
      if(i>0&&sessionLog[i-1]&&sessionLog[i-1].role==="user"&&!sessionLog[i-1].bk){
        spl=_psMask(_psStripEngineNotes(sessionLog[i-1].content||""));
      }
      var sblk=(spl?"Player: "+spl+"\n":"")+"Story: "+sgm;
      if(pairs.length>0&&chars+sblk.length>maxChars)break;
      pairs.unshift(sblk);
      chars+=sblk.length;
    }
  }
  return pairs.join("\n\n");
}

function _psPublicMapFeatures(){
  if(typeof atlasKnowledgeActive!=="function"||!atlasKnowledgeActive())return [];
  if(typeof atlasKnowledgeContext!=="function"||typeof atlasKnowledgeProjection!=="function")return [];
  try{
    var ctx=atlasKnowledgeContext();
    if(!ctx)return [];
    var proj=atlasKnowledgeProjection(ctx);
    var feats=(proj&&proj.features instanceof Array)?proj.features:[];
    if(typeof atlasKnowledgeShown==="function")feats=atlasKnowledgeShown(ctx,feats);
    var out=[],i;
    for(i=0;i<feats.length&&out.length<12;i++){
      var f=feats[i];
      if(!f||!f.label)continue;
      var b=(f.bearing&&f.bearing!=="unknown")?" ("+f.bearing+")":"";
      out.push(_psMask(f.label)+b);
    }
    return out;
  }catch(e){
    if(typeof console!=="undefined")console.warn("[actions] #912 public map projection skipped: "+((e&&e.message)||e));
    return [];
  }
}

function _psHeroConfirmedFacts(){
  var reg=(typeof worldState!=="undefined"&&worldState&&worldState.knowledge)||null;
  var facts=(reg&&reg.facts instanceof Array)?reg.facts:[];
  var out=[],i;
  for(i=facts.length-1;i>=0&&out.length<8;i--){
    var f=facts[i],h=f&&f.observers&&f.observers.hero;
    if(!h||(h.state!=="confirmed"&&h.state!=="suspected"))continue;
    out.unshift((h.state==="suspected"?"[suspected] ":"")+_psMask(f.fact));
  }
  return out;
}

function buildPlayerSuggestionRequest(opts){
  opts=opts||{};
  var ws=(typeof worldState!=="undefined"&&worldState)||{};
  var mem=(typeof memory!=="undefined"&&memory)||{};
  var activePc=(typeof activePlayer==="function"?activePlayer():null)||ws.character||{};
  var isMp=typeof playerCount==="function"&&playerCount()>1;
  var effLoc=(isMp&&typeof pcEffectiveLoc==="function")?pcEffectiveLoc(activePc):(ws.world||{});
  var loc=effLoc.location||(ws.world&&ws.world.location)||"";
  var sub=effLoc.sublocation!=null?effLoc.sublocation:(ws.world&&ws.world.sublocation)||null;
  var man=(typeof buildSceneManifest==="function")?buildSceneManifest():{npcs:[],local:[],exits:[],doors:[],caps:[]};
  var sections=[],i;

  // 1. Active character sheet (player-visible only)
  var cLines=[];
  var hdr=(activePc.name||"Hero")+(activePc.cls?" ("+activePc.cls+(activePc.level?" Lv"+activePc.level:"")+")":"");
  if(typeof activePc.hp==="number"&&typeof activePc.maxHp==="number")hdr+=" | HP "+activePc.hp+"/"+activePc.maxHp;
  if(typeof activePc.mana==="number"&&typeof activePc.maxMana==="number"&&activePc.maxMana>0)hdr+=" | Mana "+activePc.mana+"/"+activePc.maxMana;
  if(typeof activePc.coin==="number"&&typeof fmtCoin==="function")hdr+=" | Coin "+fmtCoin(activePc.coin);
  cLines.push("CHARACTER: "+hdr);
  if(isMp&&activePc.name){
    cLines.push("MULTIPLAYER SUB-TURN: Suggest actions specifically for "+activePc.name+" using ONLY their own abilities, spells, and items."+(activePc.splitLoc?" "+activePc.name+" is split off from the rest of the party at "+loc+(sub?" ("+sub+")":"")+".":""));
  }
  var conds=(activePc.conditions||[]).map(function(cd){return cd&&cd.name?(cd.name+(cd.duration?" ("+cd.duration+")":"")):"";}).filter(Boolean);
  if(conds.length)cLines.push("Conditions: "+conds.join(", "));
  if(typeof suggestionTacticalLine==="function"){
    var tact=suggestionTacticalLine().trim();
    if(tact)cLines.push(tact);
  }
  var spells=_psSheetSpells(activePc);
  if(spells.length)cLines.push("Available spells: "+spells.join(", "));
  var abils=_psSheetAbilities(activePc);
  if(abils.length)cLines.push("Abilities: "+abils.join(", "));
  var items=_psSheetItems(activePc);
  if(items.length)cLines.push("Carried items: "+items.slice(0,20).join("; "));
  sections.push(cLines.join("\n"));

  // 2. Present companions (living, non-split, excluding active PC)
  var compLines=[],npcs=ws.npcs||[];
  for(i=0;i<npcs.length;i++){
    var cn=npcs[i];
    if(!cn||cn.dead||!cn.partyMember||!cn.charSheet)continue;
    if(cn.name===activePc.name)continue;
    if(cn.charSheet.splitLoc&&cn.charSheet.splitLoc.location)continue;
    if(isMp&&activePc.splitLoc)continue;
    var cs=cn.charSheet,cName=(typeof npcShownName==="function")?npcShownName(cn.name):cn.name;
    var cParts=[];
    if(cs.cls)cParts.push(cs.cls+(cs.level?" Lv"+cs.level:""));
    if(typeof cs.hp==="number"&&typeof cs.maxHp==="number")cParts.push("HP "+cs.hp+"/"+cs.maxHp);
    var csp=_psSheetSpells(cs),cab=_psSheetAbilities(cs);
    if(csp.length)cParts.push("spells: "+csp.join(", "));
    if(cab.length)cParts.push("abilities: "+cab.join(", "));
    compLines.push("- "+cName+(cParts.length?" ("+cParts.join("; ")+")":""));
  }
  if(compLines.length)sections.push("PRESENT COMPANIONS:\n"+compLines.join("\n"));

  // 3. Scene & player-visible geography
  var gLines=[];
  var whereLine=loc+(sub?" — "+sub:"");
  var phase=(typeof clockPhase==="function"&&typeof clockNow==="function")?clockPhase(clockNow()):(ws.world&&ws.world.time)||"";
  var weather=(ws.world&&ws.world.weather)||"";
  if(whereLine||phase||weather)gLines.push("WHERE & WHEN: "+(whereLine||"unknown")+(phase?" | "+phase:"")+(weather?" | "+weather:""));

  var waysObj=(typeof waysFromHere==="function")?waysFromHere(ws,mem):{ways:[]};
  var wayLabels=(waysObj.ways||[]).map(function(w){return w.label+(w.unexplored?" (unexplored)":"");});
  if(wayLabels.length)gLines.push("Visible ways / exits: "+wayLabels.join(", "));

  var pubFeats=_psPublicMapFeatures();
  if(pubFeats.length)gLines.push("Known features here: "+pubFeats.join(", "));

  var nodeKey=sub?loc+"|"+sub:loc;
  var rKey=(typeof locResolve==="function")?locResolve(nodeKey):nodeKey;
  var curNode=(mem.map&&mem.map.nodes)?mem.map.nodes[rKey]:null;
  if(curNode&&curNode.items instanceof Array){
    var lying=[],li;
    for(li=0;li<curNode.items.length;li++){
      var it=curNode.items[li];
      if(it&&!it.taken&&it.name)lying.push(_psMask(it.name)+(it.qty>1?" x"+it.qty:""));
    }
    if(lying.length)gLines.push("Items lying here: "+lying.join(", "));
  }

  // Wares offered here by a present seller (never during combat)
  if(!ws.combat&&loc&&mem.map&&mem.map.nodes&&typeof waresOfferedHere==="function"){
    var wKey=(typeof locResolve==="function")?locResolve(loc):loc;
    var wNode=mem.map.nodes[wKey];
    var liveWares=wNode?waresOfferedHere(wNode,man.local||[]):[];
    if(liveWares.length){
      var wStr=liveWares.slice(0,8).map(function(w){return _psMask(w.item)+(w.price?" ("+w.price+")":"");});
      gLines.push("For sale right here: "+wStr.join(", "));
    }
  }

  // Present non-party NPCs (shown by npcShownName only — never ungiven name, never stance/rel)
  var localMap=keyedDict();
  for(i=0;i<(man.local||[]).length;i++)localMap[String(man.local[i]).toLowerCase()]=1;
  var presNpcs=[];
  for(i=0;i<npcs.length;i++){
    var pn=npcs[i];
    if(!pn||pn.dead||pn.partyMember)continue;
    if(!localMap[String(pn.name).toLowerCase()])continue;
    presNpcs.push((typeof npcShownName==="function")?npcShownName(pn.name):_psMask(pn.name));
  }
  if(presNpcs.length)gLines.push("Others present right here: "+presNpcs.join(", "));
  if(gLines.length)sections.push(gLines.join("\n"));

  // 4. Active combat (public foe names only)
  if(ws.combat&&ws.combat.foes instanceof Array){
    var foes=[],fi;
    for(fi=0;fi<ws.combat.foes.length;fi++){
      var fo=ws.combat.foes[fi];
      if(!fo||fo.down||!(fo.hp>0))continue;
      var fnm=(typeof foePublicName==="function")?foePublicName(fo):_psMask(fo.name);
      var fhp=(typeof fo.maxHp==="number"&&fo.maxHp>0)?(" (HP "+fo.hp+"/"+fo.maxHp+")"):"";
      var fcnt=(typeof fo.count==="number"&&fo.count>1)?(" x"+fo.count):"";
      foes.push(fnm+fcnt+fhp);
    }
    if(foes.length)sections.push("ACTIVE COMBAT (Round "+(ws.combat.round||1)+"):\nFoes still standing: "+foes.join(", "));
  }

  // 5. Active quests only (never unaccepted offered quests)
  var ql=ws.questLog||[],qLines=[];
  for(i=0;i<ql.length;i++){
    var q=ql[i];
    if(!q||q.status!=="active"||!q.title)continue;
    var qd=q.desc?_psMask(String(q.desc).replace(/\s+/g," ").trim()).slice(0,160):"";
    var openObjs=(q.objectives||[]).filter(function(o){return o&&!o.done&&o.text;}).map(function(o){return _psMask(o.text);});
    qLines.push("- "+_psMask(q.title)+(qd?" — "+qd:"")+(openObjs.length?" [open: "+openObjs.slice(0,3).join("; ")+"]":""));
  }
  if(qLines.length)sections.push("ACTIVE QUESTS:\n"+qLines.join("\n"));

  // 6. Player-known recap & confirmed/suspected facts
  var bgLines=[];
  if(ws.synopsis&&(ws.synopsis.about||ws.synopsis.now)){
    var synTxt=[ws.synopsis.about||"",ws.synopsis.now||""].filter(Boolean).join(" ").trim();
    if(typeof publicRecapText==="function")synTxt=publicRecapText(synTxt);
    if(synTxt&&synTxt!=="Recap detail unavailable.")bgLines.push("Story so far: "+_psMask(synTxt.slice(0,600)));
  }
  var knownFacts=_psHeroConfirmedFacts();
  if(knownFacts.length)bgLines.push("Known facts: "+knownFacts.join(" | "));
  if(bgLines.length)sections.push(bgLines.join("\n"));

  // 7. Recent clean player-visible narration
  var hist=_psRecentNarration(PLAYER_SUGGESTION_HISTORY_PAIRS,PLAYER_SUGGESTION_HISTORY_CHARS);
  if(hist)sections.push("RECENT SCENES (oldest first — the LAST one is the current moment):\n"+hist);

  // 7b. #915: items offered in the current scene whose unconfirmed gain tag was deferred to player action
  if(ws.pendingItemOffers&&ws.pendingItemOffers.turn===ws.turn&&ws.pendingItemOffers.items instanceof Array&&ws.pendingItemOffers.items.length){
    var offerLabels=[],oi;
    for(oi=0;oi<ws.pendingItemOffers.items.length;oi++){
      var ofr=ws.pendingItemOffers.items[oi];
      if(!ofr||!ofr.item)continue;
      var oItem=_psMask(ofr.item);
      if(typeof disclosureRisk==="function"&&disclosureRisk("[SUGGEST:"+oItem+"]"))continue;
      var oWho=ofr.who?((typeof npcShownName==="function")?npcShownName(ofr.who):_psMask(ofr.who)):null;
      var oQty=ofr.qty>1?(" x"+ofr.qty):"";
      offerLabels.push(oItem+oQty+(oWho?" (for "+oWho+")":""));
    }
    if(offerLabels.length){
      sections.push("OFFERED ITEM(S) IN THIS SCENE (not yet in inventory): "+offerLabels.join(", ")+". If the scene above offered or held this out, include ONE action to accept or take it, and let the other two actions decline, ask about it, or do something else (do NOT suggest accepting it if the scene did not actually offer it).");
    }
  }

  // 8. Previous suggestions to avoid repeating (supports multi-set refresh)
  var avoid=opts.prevActs instanceof Array?opts.prevActs.filter(Boolean):[];
  if(avoid.length&&typeof suggestionVarietyLine==="function"){
    var vl=suggestionVarietyLine(avoid).trim();
    if(vl)sections.push(vl);
  }

  // 9. Ask (#141 / #283 JSON checking-space object)
  var ask=(typeof SUGGESTION_ASK==="string"&&SUGGESTION_ASK)?SUGGESTION_ASK:
    "Suggest exactly 3 short actions the player could take next. FIRST take stock of who and what is actually present, then write the actions. Output ONLY one valid JSON object: {\"present\":\"one line listing who and what is in the scene\",\"actions\":[\"...\",\"...\",\"...\"]} — exactly 3 actions, each under 10 words, no prose, no markdown, no backticks.";
  sections.push(ask);

  return {system:PLAYER_SUGGESTION_SYS,user:sections.join("\n\n")};
}
