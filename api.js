var __lastRagBlock="";/* UA36 harness enabler — the RAG block buildSysPrompt last injected ("" when the flag is off); capture-only */
var __lastChapRagBlock="";/* #148 Phase 1 — the PAST CHAPTERS block buildSysPrompt last injected; same capture-only contract */
/* THE ROSTER RULE as one function (audit 2026-11-19, P7). It lived as a closure inside buildSysPrompt, so the geography
   block could not ask it and listed every living NPC ever sighted elsewhere — 300 NPCs added 17,000 characters to the
   uncached half of every turn while the roster line folded the same people. rosterKeeper(recentTxt, here) returns the
   judge; the wording and the order of its tests are the 2026-09-18 B2 originals, moved, not rewritten. */
function rosterRecentText(){return sessionLog.filter(function(m){return m&&!m.bk;}).slice(-6).map(function(m){return String(m.role==="user"?stripEngineNotes(m.content):m.content);}).join(" ").toLowerCase();}
function rosterKeeper(recentTxt,here){
  return function(npc){if(!npc||!npc.name)return false;if(npc.partyMember)return true;var m=(memory&&memory.npcs&&memory.npcs[npc.name])||{};
    var seen=Math.max(typeof m.lastSeenTurn==="number"?m.lastSeenTurn:-1,typeof m.lastMentioned==="number"?m.lastMentioned:-1,(typeof npc.statusTurn==="number"&&npc.statusTurn>0)?npc.statusTurn:-1,(typeof npc.met==="number"&&npc.met>0)?npc.met:-1);
    if(seen<0)return true;/* no recency evidence at all (a legacy record with no stamps) — never fold on absence of evidence */
    if(worldState.turn-seen<=ROSTER_RECENT_TURNS)return true;
    var at=m.lastSeenAt?String(m.lastSeenAt).split("|")[0]:"";if(at&&(typeof locSame==="function"?locSame(at,here):at===here))return true;
    if(recentTxt.indexOf(String(npc.name).toLowerCase())>=0)return true;var al=npc.aliases||m.aliases||[],k;for(k=0;k<al.length;k++)if(al[k]&&recentTxt.indexOf(String(al[k]).toLowerCase())>=0)return true;
    return false;};
}
function buildGeoBlock(audience){
  if(audience==="player"&&typeof atlasKnowledgeActive==="function"&&atlasKnowledgeActive())return atlasKnowledgePlayerBlock();
  if(!memory.map||!worldState||!worldState.world)return"";
  var w=worldState.world,lines=[],i;
  /* #156B resolution seam: the HEADER keeps the narrated pointer text, but every store lookup
     and comparison below resolves through the location identity table — a stale pointer from
     an older-device blob (or a mid-repair rename) must still serve the canonical record. */
  var wKey=w.location,rwKey=locResolve(wKey);
  var wNode=memory.map.nodes[rwKey];
  var subKey=w.sublocation?wKey+"|"+w.sublocation:null,rsubKey=subKey?locResolve(subKey):null;
  var subNode=rsubKey?memory.map.nodes[rsubKey]:null;
  var activeNode=subNode||wNode;
  // Location header. P3-F3 (v1.275): the header carries its own correction teeth — the v1.271
  // playtest traveled two days to a burned waystation while this line still said "Marrowgate"
  // and the GM never flinched (TIME/WEATHER emitted diligently, LOCATION never). Volatile half,
  // zero cache cost.
  var locLine="World: "+w.location+(w.sublocation?" | Sub-location: "+w.sublocation:"")
    +" — if the scene is NO LONGER here, emit [LOCATION:name] NOW; every line below describes the old place";
  lines.push(locLine);
  // Canonical descriptions
  if(wNode&&wNode.description)lines.push("Location desc: "+wNode.description);
  if(wNode&&wNode.size)lines.push("Location size: "+wNode.size+(wNode.travelMins?" (~"+wNode.travelMins+"min to cross)":""));
  /* #207 ②: filed hours meet the clock — OPEN or CLOSED at this hour, said plainly, for the world node and the sublocation.
     #409: the hour comes from clockMinuteOfDay() (dawn-offset applied) — raw clock minutes are elapsed-from-dawn, not the hour. */
  var _hrLine=function(node,label){if(!node||!node.hours||typeof clockMinuteOfDay!=="function")return;var h=node.hours,mins=clockMinuteOfDay(),hr=Math.floor(mins/60),mn=mins%60,open=nodeOpenAtHour(node,hr);/* #481 B6: the one predicate */lines.push(label+"Hours: "+h.open+":00–"+h.close+":00"+(h.note?" ("+h.note+")":"")+" — "+(open?"OPEN now":"CLOSED at this hour")+" (it is "+hr+":"+(mn<10?"0":"")+mn+")");};
  _hrLine(wNode,"");_hrLine(subNode,"Sub-location ");
  /* #481 B4: the keeper of record, and whether they are at the counter at this hour (the trade gate's own rule) */
  if(subNode&&subNode.keeper)lines.push("Keeper: "+subNode.keeper+((typeof shopOpenNow!=="function"||shopOpenNow(subNode))?" \u2014 at the counter while the shop is open":" \u2014 the shop is CLOSED at this hour; the keeper is at the counter only if in the scene"));
  if(subNode&&subNode.description)lines.push("Sub-location desc: "+subNode.description);
  if(subNode&&subNode.size)lines.push("Sub-location size: "+subNode.size+(subNode.travelMins?" (~"+subNode.travelMins+"min to cross)":""));
  // #105 (B17): the state-change record — what the story has durably DONE to this place. Served
  // beside the frozen first-visit description because that description is write-once by design;
  // where the two disagree, the change record is the current truth.
  var chg=[];
  if(wNode&&wNode.stateNotes)wNode.stateNotes.forEach(function(x){chg.push(x.n+" (t"+x.t+")");});
  if(subNode&&subNode.stateNotes)subNode.stateNotes.forEach(function(x){chg.push(x.n+" (t"+x.t+")");});
  if(chg.length)lines.push("CHANGED since first visit (this OVERRIDES the descriptions above where they disagree): "+chg.join("; "));
  // #303: the market — what is for sale at this settlement and what someone here wants from the
  // party. Served from the WORLD node even inside a sublocation; expired wares are simply absent.
  /* #6 F2/F3: in a waresPerShop kind the shelf is the SHOP's (the sub-location the hero stands in, if it is one) — the
     settlement node is never read; the adventure keeps the world node and its wording byte-identical. */
  var _perShop=!!(typeof kindDef==="function"&&kindDef().waresPerShop);
  var mktNode=_perShop?((subNode&&typeof isShopNode==="function"&&isShopNode(rsubKey,subNode))?subNode:null):wNode;
  var mkt=(mktNode&&typeof nodeWaresLive==="function")?nodeWaresLive(mktNode):[];
  if(mkt.length)lines.push("FOR SALE HERE: "+mkt.map(function(x){return x.item+" — "+x.price+(x.note?" ("+x.note+")":"");}).join("; ")+(_perShop?" — this shop's shelf: name the keeper in every sale, and the buyer.":" — the settlement's record, not a stall in front of the party: offer a purchase only when the seller or their shop is in the scene."));
  else if(mktNode&&mktNode.waresNone&&typeof clockNow==="function"&&clockNow()-(mktNode.waresNone.min||0)<WARES_RESTOCK_DAYS*MIN_PER_DAY)lines.push("Market: nothing for sale here on record (t"+mktNode.waresNone.t+")");
  var _wLive=(mktNode&&typeof nodeWantedLive==="function")?nodeWantedLive(mktNode):[];/* #481 D4: an expired or met want is never served */
  if(_wLive.length)lines.push("WANTED HERE: "+_wLive.map(function(x){return x.item+(x.by?" — "+x.by:"")+(x.offer?" offers "+x.offer:"");}).join("; "));
  // Items
  var _stashKind=!!(typeof kindDef==="function"&&kindDef().stashQuantities),_activeKey=rsubKey||rwKey;
  if(activeNode&&activeNode.items.length&&!_stashKind){
    var present=activeNode.items.filter(function(it){return!it.taken;});
    var gone=activeNode.items.filter(function(it){return it.taken;});
    if(present.length)lines.push("Items here: "+present.map(function(it){return it.name;}).join(", "));
    if(gone.length)lines.push("Items previously here (now gone): "+gone.map(function(it){return it.name;}).join(", "));
  }
  /* #6 E8: the stash is SEEN — the HOME block is data (qty + who left it when); the GM names at most two or three objects
     by what happened to them. The hero's own house is served even when they stand elsewhere. Village only. */
  if(_stashKind&&typeof villageStash==="function"){
    var _stRow=function(r){return r.name+(r.qty>1?" ×"+r.qty:"")+(r.room?" — "+r.room:"")+(r.by?" (left t"+r.placed+" by "+r.by+")":"");};/* #408 ④: the room rides the row, the name is untouched */
    var _stHere=activeNode?villageStash(_activeKey):[];
    if(_stHere.length)lines.push("STASH here"+(activeNode.owner?" ("+activeNode.owner+"'s house)":"")+": "+_stHere.map(_stRow).join(", ")+" — what is left here stays until its owner takes it; name at most two or three of these by what happened to them.");
    if(worldState.character&&typeof villageHouseKey==="function"){var _hk=locResolve(villageHouseKey(worldState.character.name));if(_hk!==_activeKey){var _stHome=villageStash(_hk);if(_stHome.length)lines.push("YOUR HOUSE ("+locDisplayLeaf(_hk)+"): "+_stHome.map(_stRow).join(", "));}}
  }
  /* #408 ⑤: the ROOM GRAPH is served every turn while inside a place that has one (~80 tokens for six rooms) — canon the GM
     cannot narrate around: no cellar the record lacks, no door it never listed. Placed items ride with their room. */
  if(activeNode&&activeNode.layout&&activeNode.layout.rooms&&activeNode.layout.rooms.length){
    var _lyRooms=activeNode.layout.rooms.map(function(r){return r.name+" ("+r.size+")"+(r.features?": "+r.features:"")+" — opens onto "+r.to.join(", ");});
    var _lyPlaced=(activeNode.items||[]).filter(function(it){return it.room&&!it.taken&&(it.qty===undefined||it.qty>0);}).map(function(it){return "PLACED: "+it.name+(it.qty>1?" ×"+it.qty:"")+" — "+it.room;});
    lines.push("LAYOUT (canon — the rooms of this place and how they connect; do not invent a room or a door not listed; to set an item down in a room: [LOCATION_ITEM:name|placed|"+locDisplayLeaf(_activeKey)+"|<room>, <spot>]): "+_lyRooms.join(". ")+(_lyPlaced.length?". "+_lyPlaced.join(". "):""));
  }
  /* #6 E10: every house by its exact name, visited or not — the recency filter below would hide them, and the GM needs the
     names to file [SUBLOCATION:<Owner>'s house] when the hero walks in. Village only. */
  if(_stashKind&&typeof villageCommons==="function"){var _cm2=villageCommons();if(_cm2.length)lines.push("COMMONS here (each a sub-location — emit [SUBLOCATION:<name>] with the exact name whenever the hero enters one; the residents are found in them by the hour): "+_cm2.join(", "));}/* #6 E11 */
  if(_stashKind){var _hk2=Object.keys(memory.map.nodes).filter(function(k){var n=memory.map.nodes[k];return n&&n.owner&&n.parent&&locSame(n.parent,wKey);}).sort().map(function(k){return locDisplayLeaf(k);});if(_hk2.length)lines.push("HOUSES here (each a sub-location — emit [SUBLOCATION:<Owner>'s house] with the owner's exact name whenever the hero enters one): "+_hk2.join(", "));}
  /* #6 D3: residents roam — served for residents NOT in the scene, by the hour, until the story places them. Village only. */
  if(typeof kindDef==="function"&&kindDef().roam&&typeof residentWhereabouts==="function"){var _ra=[],_ri,_rn=worldState.npcs||[],_local=(typeof buildSceneManifest==="function")?buildSceneManifest().local:[];
    for(_ri=0;_ri<_rn.length;_ri++){var _r=_rn[_ri];if(!_r.resident||(typeof npcIsDead==="function"&&npcIsDead(_r)))continue;var _rlow=String(_r.name).toLowerCase();if(_local.some(function(x){return String(x).toLowerCase()===_rlow;}))continue;var _w=residentWhereabouts(_r.name);if(_w)_ra.push(residentWhereText(_r.name,_w));/* #481 B6 */}
    if(_ra.length)lines.push("RESIDENTS ABOUT (by the hour, until the story places them): "+_ra.join("; ")+" \u2014 when one appears in the scene, place them with [NPC:] / [SAY:] / [SCENE_CAST:] as usual.");}
  /* #6 G3: the Hall — served only when the hero stands in it. */
  if(typeof kindDef==="function"&&kindDef().hall&&typeof villageHallKey==="function"&&_activeKey===locResolve(villageHallKey())){var _hn=memory.map.nodes[_activeKey]||{},_hm=_hn.mementos||[],_hw=_hn.wall||[];
    if(_hm.length)lines.push("THE HALL (mementos of finished campaigns \u2014 the objects are decoration; every memento names one thing its tale never resolved): "+_hm.map(function(m){return m.resident+" \u2014 "+m.object+": "+m.fate+" Unresolved: "+m.unresolved+(m.line?" Their own line: \""+m.line+"\"":"");}).join(" | "));
    if(_hw.length)lines.push("THE WALL OF THE UNFINISHED (named, not resolved): "+_hw.map(function(w){return w.resident+" ("+w.campaign+")";}).join("; "));}
  // Known sub-locations
  // Only include sub-locations visited in the last 20 turns to keep the prompt lean in long campaigns.
  var subLocs=[],nKeys=Object.keys(memory.map.nodes),cutoff=worldState.turn-20;
  /* audit C12: a sub-location that HOLDS canon (a floor plan, present items, open doors, wares, an owner, state notes) stays
     listed past the recency window — the GM could not name a place to re-enter it while the filers kept refusing "already
     on record" against it. The bare, stale ones still fold (prompt lean). */
  var _subCanon=function(n){return !!(n.layout||(n.exits&&n.exits.length)||n.owner||(n.wares&&n.wares.length)||(n.stateNotes&&n.stateNotes.length)||(n.items&&n.items.some(function(it){return it&&!it.taken&&it.qty!==0;})));};
  /* #483: in a kind that serves COMMONS and HOUSES (the village) those two lines already name every shop and house as a
     sub-location with its arrival tag; the plain list repeated them (360 of its 400 chars on t279). It keeps only the residue. */
  var _named=keyedDict();if(_stashKind){(typeof _cm2!=="undefined"?_cm2:[]).concat(typeof _hk2!=="undefined"?_hk2:[]).forEach(function(x){_named[String(x).toLowerCase()]=1;});}
  for(i=0;i<nKeys.length;i++){var sn=memory.map.nodes[nKeys[i]];if(sn.parent&&locSame(sn.parent,wKey)&&(((sn.lastVisit||sn.firstVisit)>=cutoff)||_subCanon(sn))&&!(typeof moduleMapNodeHidden==="function"&&moduleMapNodeHidden(nKeys[i]))){/* #806, review finding 1: a declared place not yet shown is told by the MODULE MAP lines, never as a known sub-location */var _leaf=locDisplayLeaf(nKeys[i]);if(!_named[String(_leaf).toLowerCase()])subLocs.push(_leaf);}}/* filter on RECENCY, not first visit, so a frequently-used sub-location doesn't vanish 20 turns after first entry (audit E53); #156B: parent compare resolves (reparented children list correctly) and the display is the LEAF (fixes the 3-segment split("|")[1] bug) */
  if(subLocs.length)lines.push("Known sub-locations: "+subLocs.join(", "));
  // Connections + arrival
  if(memory.map.lastArrivalFrom)lines.push("Arrived from: "+locResolve(memory.map.lastArrivalFrom));
  var conns=[];
  for(i=0;i<memory.map.edges.length;i++){var e=memory.map.edges[i],ef=locResolve(e.from),et=locResolve(e.to);if(ef===et)continue;/* #156B: resolve endpoints; a merged pair's edge is no longer a connection to anywhere else */if(ef===rwKey){if(conns.indexOf(et)<0)conns.push(et);}else if(et===rwKey){if(conns.indexOf(ef)<0)conns.push(ef);}}
  if(conns.length)lines.push("Connected to: "+conns.join(", "));
  /* #415: UNEXPLORED WAYS — doors the GM narrated that have no place on record, filed by [EXIT:] on the node the party
     stands in. Volatile lines, zero cache cost; the standing STATE TAGS doc never carries the tag (engine-only tier) —
     the teaching sentence here IS its teacher, every turn, because a door is filed at narration time, not on request.
     Silent mid-combat (nobody files doors in a fight) and on a place with a floor plan (the plan is its door record). */
  var _exOpen=(activeNode&&activeNode.exits)||[];
  if(_exOpen.length)lines.push("UNEXPLORED WAYS here (on record, not yet taken): "+_exOpen.map(function(x){return x.name+(x.note?" ("+x.note+")":"");}).join("; ")+" — when the party takes one, file where it leads with [SUBLOCATION:] or [LOCATION:] as usual; never re-file these.");
  if(!worldState.combat&&!(activeNode&&activeNode.layout)&&typeof EXIT_CAP!=="undefined")lines.push("A door, stair, passage or path you narrate that the party COULD take and that has no place on record: file it once as [EXIT:name|short note] (never a window or decoration; at most "+EXIT_CAP+" open here; a place already on record is a way already and is never an EXIT).");
  // NPCs elsewhere. B3: the dead are excluded — "Rinn → the docks" affirmatively implied he was
  // findable there forever; the roster's DECEASED line now carries the truth instead.
  // B21: living NON-SPLIT party members are excluded too — lastSeenAt re-stamps only on [NPC:]
  // tags, never on ordinary party travel, so for a companion walking WITH the party it goes stale
  // and affirmatively lies ("Frizwick → <old node>" against the party sheet's presence — the
  // t1410 confabulation seed). Split members keep their line: their thread really is elsewhere.
  var partyHere=keyedDict(),phN;
  for(i=0;i<worldState.npcs.length;i++){phN=worldState.npcs[i];
    if(phN.partyMember&&!npcIsDead(phN)&&!(phN.charSheet&&phN.charSheet.splitLoc&&phN.charSheet.splitLoc.location))partyHere[phN.name]=1;}
  /* #194 L6 (v1.671): the uniform "Name → Place" arrow rendered a fresh sighting and an undated
     mention-era assertion identically — projection now carries the evidence grade in its voice
     via the PRESENCE_TIERS registry (identity.js). Exclusions unchanged: the dead (B3), present
     party (B21), and the current node (#156B: merged-alias stamps are HERE). */
  var npcLocs=[],legacyLocs=[],nNames=Object.keys(memory.npcs),_gbFold=0,_gbKeep=audience==="player"?function(){return true;}/* review of 2438cfd7: Table Talk answers "where did we last see X" from these lines and its question is never in the session log — it keeps the whole list (the audit B2 ruling) */:rosterKeeper(rosterRecentText()+" "+String((typeof lastAction==="string"&&lastAction)||"").toLowerCase()/* the action being sent is not in the session log until the turn commits — without it the line was folded on the very turn the player asked after the character */,(typeof locResolve==="function")?locResolve(worldState.world.location):worldState.world.location);
  /* memory voice includes the PLACE: a pipe key ("Sandpoint|Rusty Dragon") is storage, not
     speech — spoken form is "Rusty Dragon in Sandpoint". Keys are two-tier by construction. */
  function locSpoken(k){var r=locResolve(k),p=r.indexOf("|");return p<0?r:r.slice(p+1)+" in "+r.slice(0,p);}
  for(i=0;i<nNames.length;i++){var nm=memory.npcs[nNames[i]];
    if(nm.dead||partyHere[nNames[i]])continue;
    var _pt=(typeof presenceTier==="function")?presenceTier(nNames[i]):(nm.lastSeenAt?{tier:"legacy",at:nm.lastSeenAt}:null);
    if(!_pt||!_pt.at)continue;/* spokenOf projects only through the node rumor texture below */
    if(locSame(_pt.at,wKey)||(subKey&&locSame(_pt.at,subKey)))continue;
    if(!_gbKeep((typeof wsNpcByName==="function"&&wsNpcByName(nNames[i]))||{name:nNames[i],aliases:nm.aliases||[]})){_gbFold++;continue;}/* P7 */
    var _rAt=locSpoken(_pt.at);
    if(_pt.tier==="witnessed")npcLocs.push(PRESENCE_TIERS.witnessed.render(nNames[i],_rAt,presenceAgeBand((worldState.turn||0)-_pt.turn)));
    else legacyLocs.push(PRESENCE_TIERS.legacy.render(nNames[i],_rAt));
  }
  if(npcLocs.length)lines.push("Elsewhere, by sighting: "+npcLocs.join(" "));
  if(legacyLocs.length)lines.push("Elsewhere, by old word only (rumor-grade, may be stale): "+legacyLocs.join(" "));
  if(_gbFold)lines.push("Elsewhere, not listed: "+_gbFold+" more character"+(_gbFold===1?"":"s")+" on record (each is listed again when named, or when the party returns to where they were last seen).");/* P7: counted, never forgotten — the roster line's own promise */
  // #173: per-character visit provenance — who this place remembers. Serves the current world
  // node (and the current sub-location when inside one). Reads as MEMORY, never bookkeeping
  // (amendment ⑤); negatives are RECORD-based (amendment ②): an unrecorded character is UNKNOWN
  // here — attendance inherits LOCATION-tag compliance (the motivating save's own Jorgenfist
  // infiltration ran 57 turns untagged), so absence of a record proves nothing. The same-turn
  // eyewitness clause is the t1728 fix: a reunited party must not collectivize a subgroup's past.
  // Overflow is VISIBLE (no silent caps): beyond GB_PROJ_MAX entries, a "+N more" note names the count.
  function gbAttendanceLines(node,label){
    if(!node||!node.guestbook)return;
    var nms=Object.keys(node.guestbook),vis=[],res=[],gi,ti;
    if(!nms.length)return;
    var latest=function(r){var t=r.turns||[];return t.length?t[t.length-1]:(r.agg?r.agg.last:-1);};
    var first=function(r){var t=r.turns||[];return r.agg?r.agg.first:(t.length?t[0]:1e15);};
    for(gi=0;gi<nms.length;gi++){var rec=node.guestbook[nms[gi]];
      if(!rec)continue;/* defense in depth: a malformed record must degrade a line, never crash the prompt build */
      if((rec.turns||[]).length||rec.agg)vis.push(nms[gi]);
      else if(rec.resident)res.push(nms[gi]);
    }
    var dropped=0;
    if(vis.length>GB_PROJ_MAX){
      vis.sort(function(a,b){return latest(node.guestbook[b])-latest(node.guestbook[a]);});
      dropped=vis.length-GB_PROJ_MAX;vis=vis.slice(0,GB_PROJ_MAX);
    }
    vis.sort(function(a,b){return first(node.guestbook[a])-first(node.guestbook[b]);});
    var ents=[];
    for(gi=0;gi<vis.length;gi++){var r2=node.guestbook[vis[gi]],r2t=r2.turns||[],parts=[];
      if(r2.agg)parts.push("t"+r2.agg.first+"-t"+r2.agg.last+" x"+r2.agg.count);
      for(ti=0;ti<r2t.length;ti++)parts.push("t"+r2t[ti]);
      ents.push(vis[gi]+" ("+parts.join(", ")+")"+(r2.resident?" - usually based here":""));
    }
    if(ents.length)lines.push(label+" remembers these visitors: "+ents.join("; ")+(dropped?"; and "+dropped+" more remembered visitors unlisted":"")+". Only characters recorded at the SAME turn shared that visit - anyone else knows of it second-hand at best, and must not speak as an eyewitness. Anyone unlisted simply has NO recorded visit here: treat their history with this place as UNKNOWN - never assert they were, or were never, here before.");
    if(res.length)lines.push("Usually based at "+label+" (their usual haunt - NOT guaranteed present right now; they appear in a scene only when you place them there): "+res.join(", "));
  }
  gbAttendanceLines(wNode,w.location);
  if(subNode)gbAttendanceLines(subNode,w.sublocation);
  /* #194 L6: the node rumor texture — heard names as a fact about the PLACE, window-aged at
     render, party names filtered (they are standing right there; their name being "heard" is
     noise), and the not-a-visit clause is the load-bearing honesty. */
  function nodeRumorLine(node,label){
    if(!node||!node.mentions||!node.mentions.length)return;
    var _t=worldState.turn||0;
    var cur=node.mentions.filter(function(m){return m&&m.n&&(_t-(m.t||0))<=NODE_MENTION_WINDOW&&!partyHere[m.n];});
    if(!cur.length)return;
    lines.push(label+" has heard these names lately: "+cur.map(function(m){return m.n;}).join(", ")+" — hearing a name here is not a visit, and places no one in the scene.");
  }
  nodeRumorLine(wNode,w.location);
  if(subNode)nodeRumorLine(subNode,w.sublocation);
  // TODO #1 P5 (D11, F4 "Hard A"): split party members' threads inject EVERY turn while any
  // split exists — the GM must never forget an absent thread (the #53 canon-starve lesson,
  // applied to geography). No splits = this whole section is absent, byte-identical geo.
  var splits=(typeof partySplitMembers==="function")?partySplitMembers():[];
  if(splits.length){
    lines.push("SPLIT THREADS — these party members are ELSEWHERE right now: they cannot perceive, assist, or be assisted by the main party this round; give each split thread its own beat every turn. They move ONLY via [PARTY_SPLIT:Name|Location] (emit [PARTY_SPLIT:Name|rejoin] when they return); bare [LOCATION:] NEVER moves them.");
    var sGroups=keyedDict(),sgi;
    for(sgi=0;sgi<splits.length;sgi++){var sl=splits[sgi].charSheet.splitLoc;var sgk=sl.location+(sl.sublocation?" ("+sl.sublocation+")":"");if(!sGroups[sgk])sGroups[sgk]={names:[],loc:sl.location};sGroups[sgk].names.push(splits[sgi].name);}
    var sgks=Object.keys(sGroups);
    for(sgi=0;sgi<sgks.length;sgi++){var sg=sGroups[sgks[sgi]];var sgLine="— "+sgks[sgi]+": "+sg.names.join(", ");
      var sgR=locResolve(sg.loc),sgNode=memory.map.nodes[sgR];/* #156B */
      if(sgNode&&sgNode.description)sgLine+=". "+sgNode.description;
      var sgConns=[],sgei;for(sgei=0;sgei<memory.map.edges.length;sgei++){var sge=memory.map.edges[sgei],sgf=locResolve(sge.from),sgt=locResolve(sge.to);if(sgf===sgt)continue;if(sgf===sgR){if(sgConns.indexOf(sgt)<0)sgConns.push(sgt);}else if(sgt===sgR){if(sgConns.indexOf(sgf)<0)sgConns.push(sgf);}}
      if(sgConns.length)sgLine+=" [connected to: "+sgConns.join(", ")+"]";
      lines.push(sgLine);}
  }
  return"GEOGRAPHY (strict continuity — never contradict):\n"+lines.join("\n")+"\n\n";
}
// #105 (B17): the ALWAYS-PRESENT roll-up of materially changed REMOTE locations. The structural
// trap it defeats: the prompt is frozen BEFORE generation, and the GM decides to reference a
// distant place INSIDE its own output — so mention-triggered injection (the memoryNpcDetail
// last-6-messages pattern) can never help; only an always-present compact record can. The
// current node and its parent are EXCLUDED — buildGeoBlock already serves their notes in place.
// Most-recent-first, capped at CHANGED_LOC_MAX with a VISIBLE overflow line. Volatile half only
// (per-turn state — a leak into stable kills prompt caching campaign-wide); ""-clean when no
// location has ever changed, so untouched saves keep a byte-identical prompt.
function buildChangedLocationsBlock(){
  if(!memory.map||!memory.map.nodes)return"";
  var w=(worldState&&worldState.world)||{};
  var wKey=w.location,subKey=w.sublocation?w.location+"|"+w.sublocation:null;
  var rows=[],keys=Object.keys(memory.map.nodes),i,j;
  for(i=0;i<keys.length;i++){
    var k=keys[i];if(locSame(k,wKey)||(subKey&&locSame(k,subKey)))continue;/* #156B: the current node's folded notes are served in-place by the geo block, whatever name the pointer holds */
    var nd=memory.map.nodes[k];
    if(!nd.stateNotes||!nd.stateNotes.length)continue;
    var latest=0;for(j=0;j<nd.stateNotes.length;j++)if(nd.stateNotes[j].t>latest)latest=nd.stateNotes[j].t;
    rows.push({k:k,latest:latest,txt:nd.stateNotes.map(function(x){return x.n;}).join("; ")});
  }
  if(!rows.length)return"";
  rows.sort(function(a,b){return b.latest-a.latest;});
  var shown=rows.slice(0,CHANGED_LOC_MAX),over=rows.length-shown.length;
  var s="CHANGED LOCATIONS (durable changes the story has made — if any of these places comes up, its CURRENT state is this, not its old description):\n";
  for(i=0;i<shown.length;i++)s+="  - "+shown[i].k.split("|").join(" — ")+": "+shown[i].txt+"\n";/* #156B: ALL segments — replace() only hit the first pipe, so 3-segment keys leaked a raw "|" */
  if(over>0)s+="  (+"+over+" more changed locations — older changes remain on record)\n";
  return s+"\n";
}
function getRulesBlock(){var all=DEFAULT_RULES.concat(rulesInForce().map(function(r){return (typeof clampStr==="function")?clampStr(r,IMPORT_CAPS.rule):r;}));/* #315: a custom rule is player-authored text — capped like every other import */
  /* #6 phase B: a kind may SUBSTITUTE a rule in its slot (keyed by the title the rule starts with) — the village DRIVE rule
     replaces DRIVE THE ADVENTURE at the same index, so the slot is never empty and the count never changes; adventure has
     no overrides and stays byte-identical. */
  var _ov=(typeof kindDef==="function"&&kindDef().ruleOverrides)||null;if(_ov)all=all.map(function(r){var k;for(k in _ov)if(String(r).indexOf(k)===0)return _ov[k];return r;});
  return"NARRATIVE RULES (STRICTLY ENFORCED -- check EVERY response before outputting):\n"+all.map(function(r,i){return(i+1)+". "+r;}).join("\n")+"\n\n";}
// #46: one condition, one injected phrase — "Unconscious (until awakened; since t155; from
// Reaper Spider attack)". The age is what lets the GM judge staleness; cause lands in Phase B.
function condInjectFmt(x){
  if(!x||typeof x!=="object")return "";/* audit 2026-11-19, P8: a null entry (a hand-edited file, the character editor) made every turn throw here; the load removes it (admission "lists"), this keeps a live one from failing the turn */
  var meta=[];
  if(x.duration)meta.push(x.duration);
  if(x.turn)meta.push("since t"+x.turn);
  if(x.until!=null)meta.push("expires ~t"+x.until);/* v1.257: the GM sees the remaining clock */
  if(x.cause)meta.push("from "+x.cause);
  return x.name+(meta.length?" ("+meta.join("; ")+")":"");
}
// #40 Core Memory: the permanent tier — always injected (VOLATILE half: the list grows during
// play), never compressed, never evicted by the churn caps. Written ONLY by the engine-detected
// triggers (detectCoreMoments, game.js). Renders NOTHING when empty, so pre-#40 saves and fresh
// campaigns produce a byte-identical prompt — the natural off-state, no flag needed.
// #63 (v1.304): now a VIEW assembled from the party's sheets (moments live on the character
// schema, witnessed-by-all — see fileCoreMemory). Same-moment copies across sheets dedupe to one
// line, so an unchanged party renders byte-identically to the old shared list. A moment stamped
// with a DIFFERENT campaign (an imported character's carried history) renders attributed to that
// campaign — its turn number means nothing here.
// #150 (drift pass order 6): the ONE ask before a quest-linked thread dies. expireFutureEvents
// marks such a thread _asked=turn instead of expiring it. _askPending holds that courtesy ask
// across budget deferrals; building consumes it, and the request snapshot restores it on
// failure. The next sweep after delivery archives the thread; its original age never changes.
function buildExpiredThreadNudge(){
  if(typeof memory==="undefined"||!memory||!Array.isArray(memory.futureEvents))return"";
  var now=(typeof worldState!=="undefined"&&worldState)?worldState.turn:0,hits=[],i;
  for(i=0;i<memory.futureEvents.length;i++){var f=memory.futureEvents[i];if(f&&(f._askPending||f._asked===now)){hits.push("\""+f.what+"\"");if(f._askPending)f._askPending=false;}}
  if(!hits.length)return"";
  return "[ENGINE NOTE — AGED-OUT THREAD (not a player action): the following anticipated event has been pending "+FUTURE_EXPIRE_TURNS+"+ turns and looks tied to an active quest: "+hits.join("; ")+". If it already happened, emit [FUTURE_EVENT_RESOLVED:its text]. If it is genuinely still coming, re-file it with a fresh [FUTURE_EVENT:what|when]. If you stay silent it is retired for good.]";
}
// #149 (drift pass order 5): the AFTERMATH CHECK — [LOCATION_STATE:] infrastructure was fully
// built (#105/B17) and starving: 0 emissions in the last 40 live responses, 2 real notes across
// 77 nodes lifetime. Doc-only tags starve; nudged tags comply (SAY 0→39/40, LOCATION_DESC 8%→
// filed — the prompt-channel-beats-position class). Deterministic trigger: combat close stamps
// worldState.pendingLocState with the fight's OWN node (recorded at COMBAT_START, so a
// close+move response can't mis-anchor); this fires next turn ONLY while the party is still
// there. Consumed at COMMIT (commitGmTurn), not at build — a failed provider call keeps the
// shot. Departure clears silently: filing battlefield damage onto the wrong node is worse
// than not filing it (Sol's mis-anchor hazard). Holds without consuming during a new fight.
function buildLocationStateNudge(){
  var p=(typeof worldState!=="undefined"&&worldState)?worldState.pendingLocState:null;
  if(!p||!p.node)return"";
  if(worldState.combat)return"";
  if(typeof currentNodeKey==="function"&&!locSame(currentNodeKey(),p.node)){delete worldState.pendingLocState;return"";}/* #156B */
  p.fired=worldState.turn;
  return "[ENGINE NOTE — AFTERMATH CHECK (not a player action): a fight just ended at "+p.node+". If it left DURABLE marks on this place (fire, wreckage, broken doors or walls, bodies, stains that will remain), record them now with [LOCATION_STATE:what changed] — one short factual phrase per durable change. If nothing durable changed, stay silent and emit nothing.]";
}
// #147 (drift pass order 4): a [RETCON:] de-indexes BOTH halves of a correction from RAG (by
// design — the false version must never re-serve as episodic truth), which leaves the corrected
// fact riding only the rolling session tail + one unverified extraction pass. This pin keeps the
// correction injected until a summarize completes (applySummaryExtract archives it) or the
// RETCON_PIN_SHELF expires — expiry archives LOUDLY, never a silent drop. The shelf is the
// one-shot-shelf discipline: an unfiled pin must not become permanent prompt noise.
function buildRetconPinBlock(){
  var p=(typeof worldState!=="undefined"&&worldState)?worldState.retconPin:null;
  if(!p||!p.what)return"";
  if(worldState.turn-(p.turn||0)>=RETCON_PIN_SHELF){
    if(typeof memArchive==="function")memArchive().retconPins.push(p);
    if(typeof console!=="undefined")console.warn("[memory] #147: correction pin EXPIRED unfiled after "+RETCON_PIN_SHELF+" turns — archived: \""+String(p.what).slice(0,80)+"\" (no summarize completed inside the window)");
    delete worldState.retconPin;
    return"";
  }
  return "CORRECTION IN FORCE (t"+p.turn+"): "+p.what+" — the corrected telling is canon; the earlier version of that scene is void and must never be recalled as fact.\n\n";
}
// #148 Phase 2: the ERAS block — the campaign's completed epochs, compiled by compileEraIfDue
// (memory.js) from ARCHIVED chapters. Always-on once eras exist (the passive "how did we get
// here" context the retrieval gate structurally under-serves); ""-clean before the first era
// compiles, so every existing save's prompt is byte-identical until then. VOLATILE half only,
// rendered just above STORY SO FAR: eras are the deep past, chapters the recent past, in one
// top-down read. Subordinated to current state like every history block (the drift guard).
// #227 THE DEEP-TIME AGE LADDER — the answer to the antiquity ratchet (field 2026-08-23).
// NOT to be confused with buildErasBlock() directly below: memory.eras (#148) is the compiled
// PLAYED story; this is the world's PRE-history, authored once and immutable.
// The failure it exists for: the GM signals that a new scene matters by making it older than the
// last, forever, in narration AND in dialogue ("I have waited longer than your kind has had a
// word for waiting"). Age is the one dial in the fiction with no stop on it — it costs no
// invention, contradicts nothing already written, and reads as gravitas, so it gets turned every
// time. The remedy is to close the axis: a fixed list of named rungs, a stated ceiling, and an
// explicitly offered REPLACEMENT escalation dial, because removing a free dial without supplying
// another just relocates the laziness.
// STABLE-half safe: reads only worldState.deepTime, which is written once at campaign start and
// never mutated in play (there is deliberately no tag for it).
function buildDeepTimeBlock(){
  if(typeof worldState==="undefined"||!worldState)return "";
  var d=normalizeDeepTime(worldState.deepTime);
  if(!d.length)return "";
  var ceiling=d[0].name,lines=[],i,r,line;
  lines.push("DEEP TIME — THE AGE LADDER. This world's history has exactly these ages, oldest first:");
  for(i=0;i<d.length;i++){
    r=d[i];
    line="  "+(i+1)+". "+r.name;
    if(r.when)line+=" — "+r.when;
    if(r.note)line+=" ("+r.note+")";
    if(i===0)line+="   [OLDEST — THE CEILING]";
    lines.push(line);
  }
  lines.push("NOTHING IN THIS WORLD PREDATES "+ceiling+". This ladder is the COMPLETE list of ages: there are no unnamed elder epochs beneath it, and nothing older than the ceiling exists to be referred to.");
  lines.push("When something old enters the story, put it ON a rung and say which: a thing IS of "+ceiling+", or of a later age named above. Naming the rung is the information. An age word on its own is not, and an intensifier stacked on an age word ('very old', 'impossibly ancient') is not either.");
  lines.push("NEVER write that anything is older than "+ceiling+", older than the world, older than names or language or memory, from before time, or old beyond reckoning — those ages do not exist here. This binds DIALOGUE exactly as it binds narration: no character boasts of having waited, watched, slept, or endured longer than some other thing is old.");
  lines.push("Age is NOT how you signal that a scene matters, and a new scene is not more important than the last one because it is older. Escalate with proximity and consequence instead: it is closer, it is awake, it has noticed the party, it wants something, it costs something now.");
  return lines.join("\n")+"\n\n";
}

function buildErasBlock(){
  if(typeof memory==="undefined"||!memory||!memory.eras||!memory.eras.length)return "";
  var e=memory.eras,lines=[],i;
  for(i=0;i<e.length;i++)lines.push("[Era "+(i+1)+" — turns "+e[i].turnRange[0]+"-"+e[i].turnRange[1]+"] "+e[i].summary);
  return "ERAS — the campaign's earlier epochs, compressed from the full chapter record (oldest first; turn ranges are the provenance). Deep background: the CURRENT state blocks override anything here, and the STORY SO FAR chapters below are more recent than any era.\n"+lines.join("\n")+"\n\n";
}
function buildCoreMemoryBlock(){
  if(!worldState||!worldState.character)return"";
  var camp=worldState.campName||"",seen=keyedDict(),cur=[],prior=[],i;
  var carriers=[],names=[];/* #469 ④: who carries an earlier adventure, for the held-back notice */
  function collect(list,owner){
    var j;for(j=0;j<(list||[]).length;j++){var m=list[j];if(!m||!m.text)continue;
      var _mPrior=!campIsCurrent(m);/* #481 C8: by id when both sides carry one — a rename no longer makes this campaign's moments "earlier" */
      if(_mPrior&&owner&&carriers.indexOf(owner)<0)carriers.push(owner);/* before the dedupe: a moment shared across sheets is carried by every sheet that holds it */
      var k=(m.camp||"")+"|"+m.turn+"|"+m.text;if(seen[k])continue;seen[k]=1;
      if(_mPrior)prior.push(m);else cur.push(m);}
  }
  collect(worldState.character.coreMemories,worldState.character.name);names.push(worldState.character.name);
  var _cmParty=livingPartyCompanions();/* #6: shared party scan */
  for(i=0;i<_cmParty.length;i++){collect(_cmParty[i].charSheet.coreMemories,_cmParty[i].name);names.push(_cmParty[i].name);}
  if(!cur.length&&!prior.length)return"";
  /* #469 ④ (owner 2026-09-27): in a small-talk kind the earlier adventures are HELD BACK — the street talks small (#6 D5),
     the past belongs to the Hall and to the hero's asking. The GM cannot parrot what it is not holding. Stateless: the
     action + the last PAST_RAISED_TURNS user turns decide (pastRaisedByHero, helpers.js), or the hero stands in the Hall.
     The notice names the carriers and forbids inventing the past. Other kinds: byte-identical. */
  var _hold=prior.length>0&&typeof pastHeldNow==="function"&&pastHeldNow(names,prior);/* #469 ⑥: ONE gate (helpers.js), shared with the excerpt retriever */
  if(_hold){
    var _hp=prior;prior=[];
    var L0="EARLIER ADVENTURES HELD BACK — the street talks small: "+carriers.join(", ")+" "+(carriers.length===1?"carries":"each carry")+" a past from earlier adventures ("+_hp.length+" moments on record), served when the hero asks about it or in the Hall. Until then it is a passing handle at most, from anyone — and never invented: do not invent what the record holds.";
    if(!cur.length)return L0+"\n\n";
    var Lc=[L0,"DEFINING MOMENTS — this campaign's own, canon: recall them naturally when relevant, never contradict them:"];
    for(i=0;i<cur.length;i++)Lc.push("- (turn "+cur[i].turn+") "+cur[i].text);
    return Lc.join("\n")+"\n\n";
  }
  var L=["DEFINING MOMENTS — permanent party history the whole party carries forever. These are canon: recall them naturally when relevant, never contradict them, and let them shade tone and relationships. They are the party's own memories in the party's own words — the people who lived them may recall them in detail; anyone OUTSIDE the party who has heard of one knows it only as a passing handle (\"all that business\"), never the record's wording or its particulars, and a bystander remarks on a moment once, not every meeting:"];/* #469 ①: whose words these are */
  for(i=0;i<prior.length;i++)L.push("- ("+prior[i].camp+" — an earlier adventure) "+prior[i].text);
  for(i=0;i<cur.length;i++)L.push("- (turn "+cur[i].turn+") "+cur[i].text);
  return L.join("\n")+"\n\n";
}
function saveRules(){try{store.set(RLK,JSON.stringify(customRules));}catch(e){console.warn("[rules] save failed — custom rules NOT persisted:",e.message);if(typeof showToast==="function")showToast("⚠ Custom rules could not be saved.");}}
function loadRules(){try{var r=store.get(RLK);if(r)customRules=JSON.parse(r);}catch(e){console.warn("[rules] load failed — playing with default rules only:",e.message);}}
// Move a quest out of the live log into the long-term archive (memory.quests).
/* #861: the archived record keeps the other name the story has for the quest (story-progress.js reads it): without it a
   declined, dropped or finished quest could be opened and paid again under that name. */
function questKeepFiledAs(q){if(q.filedAs&&memory.quests[q.title])memory.quests[q.title].filedAs=q.filedAs;}
function archiveQuest(title,status){
  if(!worldState||!worldState.questLog)return;
  var i;for(i=0;i<worldState.questLog.length;i++){
    if(worldState.questLog[i].title.toLowerCase()===title.toLowerCase()){
      var q=worldState.questLog[i];
      if(!memory.quests)memory.quests=keyedDict();
      memory.quests[q.title]={title:q.title,desc:q.desc||"",objectives:q.objectives||[],status:status,turn:(worldState.turn||0)};questKeepFiledAs(q);
      worldState.questLog.splice(i,1);
      return;
    }
  }
}
// #229 (owner request 2026-08-24): the Abandon-quest state op — the player kills a steering
// attractor (field origin: the t2324 bell quest — an uncompletable ACTIVE quest steered 50 of
// the last 120 turns). ACTIVE quests only (an offered quest's drop is declineQuest); archives
// as "abandoned" through the archiveQuest shape and arms the 2-turn recentAbandon note
// (recentSwitch pattern) so the GM is told the drop was deliberate. The UA42 reopen guard's
// abandoned clause (tag_table.js) is the permanent half: never re-creatable |active, only
// |offered — the world may re-raise the goal, the player stays the gate. UI shell (confirm
// modal + button) lives in ui-modals.js; this function owns every state write.
function abandonQuestState(title){
  if(!worldState||!worldState.questLog)return false;
  var i;for(i=0;i<worldState.questLog.length;i++){var q=worldState.questLog[i];
    if(q.title===title&&q.status==="active"){
      if(!memory.quests)memory.quests=keyedDict();
      /* #235: by:"player" — the archive's author. The #231 wall writes the SAME status with
         by:"wall", and every reader renders through questArchiveWording (helpers.js), so a
         wall sweep can never again be reported to anyone as the player walking away. */
      memory.quests[q.title]={title:q.title,desc:q.desc||"",objectives:q.objectives||[],status:"abandoned",turn:worldState.turn||0,by:"player"};questKeepFiledAs(q);
      worldState.questLog.splice(i,1);
      if(!worldState.recentAbandon)worldState.recentAbandon=[];
      worldState.recentAbandon.push({title:q.title,turn:worldState.turn||0});
      /* #267 (Fable f15): the drop must LEAVE A MEMORY. Two turns after the shelf expired, no
         memory tier said the abandonment happened — chapters, RAG, futureEvents and the schedule
         all kept serving the pursuit as live, the exact confabulation setup the stack exists to
         prevent. ① a durable keyDecision (rides memoryTOC's RECENT DECISIONS + the archive);
         ② the goal's own satellites are swept HONESTLY: near-dup pending events resolve, near-dup
         deadlines retire — the schedule-authority comparator (#235), never substring, so
         strangers are untouched. Loud per satellite. */
      if(typeof fileDecision==="function")fileDecision(worldState.turn||0,"The player deliberately ABANDONED the quest '"+q.title+"' — do not steer back toward it; it may return only as a fresh offer.");
      var _abFp=q.title+" "+(q.desc||""),_abi;
      if(memory&&Array.isArray(memory.futureEvents)&&typeof feNearDup==="function"){
        for(_abi=0;_abi<memory.futureEvents.length;_abi++){var _abf=memory.futureEvents[_abi];
          if(_abf&&!_abf.resolved&&(feNearDup(_abf.what,q.title)||feNearDup(_abf.what,_abFp))){_abf.resolved=true;_abf.resolvedTurn=worldState.turn||0;_abf.resolvedBy="abandon";
            if(typeof console!=="undefined")console.info("[quest] #267: pending event \""+String(_abf.what).slice(0,60)+"\" resolved — its quest was abandoned");}}
      }
      if(worldState.clock&&Array.isArray(worldState.clock.schedule)&&typeof scheduleNearDup==="function"){
        for(_abi=worldState.clock.schedule.length-1;_abi>=0;_abi--){var _abs=worldState.clock.schedule[_abi];
          if(_abs&&(scheduleNearDup(_abs.label,q.title)||scheduleNearDup(_abs.label,_abFp))){
            worldState.clock.schedule.splice(_abi,1);
            if(typeof console!=="undefined")console.info("[quest] #267: deadline \""+String(_abs.label).slice(0,60)+"\" retired — its quest was abandoned");
            if(typeof addMsg==="function")addMsg("system","Deadline retired with the abandoned quest: "+_abs.label);}}
      }
      return true;
    }
  }
  return false;
}
// Authoritative active+offered quest block re-injected every turn — the anti-drift anchor.
// #20 quest-lifecycle teeth (v1.172): the t198 corpus check showed the lifecycle going silent in
// mature campaigns — 0 [QUEST:] emissions in the indexed window, and quests sitting at 4/4 and 3/3
// objectives complete but never closed. Two data-driven nudges, both in this per-turn block:
// ① a quest whose objectives are ALL done gets an explicit close-or-extend instruction (the engine
// can detect this state deterministically; the GM decides which); ② a standing one-line reminder
// that unregistered crises/goals must be filed. Volatile half — never touches the cached block.
/* #871 (the v1.1561 Riverlight playtest: the same ten gold paid twice). A fee paid in the reply that closes its quest is kept on
   the archived quest (`paid`, tag_table.js); until now no reader told the GM, so eleven turns later the story paid "for the same
   accounting" again with a bare [GOLD:] tag, and a button offered to collect it. WHAT CLOSED QUESTS ALREADY PAID, newest first, at
   most QUEST_SETTLED_MAX: money only (experience is the engine's), completed quests only (a coin picked up as a quest failed is no
   payment for it). The record is the gold gained in the closing reply, which may be the fee or a purse found on the way: the lines
   say what the engine knows and leave what is still owed to the story (review of 90c7b776). Reads the archive, writes nothing. */
var QUEST_SETTLED_MAX=4,QUEST_SETTLED_DESC=90;
function questSettledRows(){
  var qs=(typeof memory!=="undefined"&&memory&&memory.quests)||{},keys=Object.keys(qs),out=[],i;
  for(i=0;i<keys.length;i++){var q=qs[keys[i]],c=(q&&q.paid)?_paidCoin(q.paid):0;
    if(c>0&&q.status==="completed")out.push({title:String(q.title||keys[i]),desc:String(q.desc||""),coin:c,turn:Number(q.turn)||0,at:i});}
  out.sort(function(a,b){return (b.turn-a.turn)||(b.at-a.at);});
  return out.slice(0,QUEST_SETTLED_MAX);
}
/* #871 (owner 2026-12-15: note it in the Console, never stop play). Does this reply pay again what a closed quest already paid?
   The same amount, received in a reply whose story speaks of a payment, with nothing leaving the pack (a sale) and no quest, arc or act
   closing on it. The engine cannot know, so the line says "may be"; the gold stays. A settled quest closed again in the same
   reply is left out: the QUEST handler says that one. Returns the line or null; writes nothing. */
var PAYMENT_SAID_RE=/\b(?:pay(?:s|ment|ments|ing)?|paid|fees?|owed|wages?|commission|rewards?|as (?:agreed|promised)|promised)\b/i;
function repeatPaymentCheck(clean,raw){
  var text=String(raw||""),got=goldRewardIn(text),now=Number(worldState&&worldState.turn)||0,rows,hit;
  if(!got||!PAYMENT_SAID_RE.test(String(clean||""))||/\[A(?:RC|CT)_COMPLETE:|\[(?:COMPANION_)?ITEM_LOST:|\[ITEM_OP:\s*(?:move|destroy)\b/i.test(text))return null;
  rows=questSettledRows();
  if(rows.some(function(r){return r.turn>=now;}))return null;
  hit=rows.filter(function(r){return r.coin===got&&text.toLowerCase().indexOf("[quest:"+r.title.toLowerCase()+"|")<0;})[0];
  return hit?"\u26a0 This may be a repeat payment: "+fmtCoin(got)+" was received just now, and \""+hit.title+"\" already paid "+fmtCoin(hit.coin)+" at its close (turn "+hit.turn+"). The gold is in the purse; if it is the same payment, the Sync button can correct it.":null;
}
/* The lines the quest block carries (the volatile half; Table Talk reads the same block). "" when nothing was paid, so a campaign
   with no paid fee keeps its block byte for byte. A reward for new work stays possible: the rule is about THESE payments. */
function questSettledBlock(){
  var rows=questSettledRows(),i,out;if(!rows.length)return "";
  out="SETTLED PAYMENTS (gold the party received in the reply that closed each quest \u2014 it is already in the purse. Never hand the same payment over, offer it or suggest collecting it again. Anything a quest promised beyond the amount shown is still owed, and a reward for NEW work is a separate payment \u2014 say in the story what a payment is for):\n";
  for(i=0;i<rows.length;i++){var d=rows[i].desc.replace(/\s+/g," ").trim();if(d.length>QUEST_SETTLED_DESC)d=d.slice(0,QUEST_SETTLED_DESC).replace(/\s+\S*$/,"")+"\u2026";
    out+="\u2022 "+rows[i].title+(d?" \u2014 "+d:"")+" \u2014 received "+fmtCoin(rows[i].coin)+" at its close\n";}
  return out;
}
function buildQuestBlock(){
  var crisisLine="If the party is pursuing a significant threat, goal, or job NOT listed above, register it NOW: [QUEST:title|offered|desc] (or |active if they are already committed). Only emit |offered when an NPC or discovery explicitly puts an offer to the player in this scene's prose \u2014 never as silent bookkeeping and never copying a blueprint act or arc title. Active crises ARE quests.\n";
  var settled=questSettledBlock();/* #871 */
  if(!worldState||!worldState.questLog||!worldState.questLog.length)return "QUESTS: none active.\n"+settled+crisisLine+"\n";
  var active=[],offered=[],i;
  for(i=0;i<worldState.questLog.length;i++){var q=worldState.questLog[i];if(q.status==="active")active.push(q);else if(q.status==="offered")offered.push(q);}
  var out="";
  if(active.length){out+="ACTIVE QUESTS (authoritative — steer toward these; advance objectives via [QUEST_STEP:title|objective|done]):\n";
    out+="Objectives are OUTCOMES, not rituals: if an objective's outcome has been achieved or made irrelevant by ANY means — accident, excess, a different plan than written — mark it [QUEST_STEP:title|objective|true] in that same response.\n";/* #191ⓐ */for(i=0;i<active.length;i++){var aq=active[i];out+="• "+aq.title+(aq.desc?" — "+aq.desc:"")+"\n";var hasObj=!!(aq.objectives&&aq.objectives.length);
    /* #205b: OPTIONAL objectives (side errands like the bracelets) never block completion —
       the finish line is computed over REQUIRED objectives only, and an all-optional list is
       NOT vacuously complete (a well-formed quest carries its end condition as a required box). */
    var allDone=false,allLiterally=true,hasReq=false;if(hasObj){allDone=true;var oj;for(oj=0;oj<aq.objectives.length;oj++){var ob=aq.objectives[oj];out+="    ["+(ob.done?"x":" ")+"] "+ob.text+(ob.optional?" (optional)":"")+"\n";if(!ob.done)allLiterally=false;if(!ob.optional){hasReq=true;if(!ob.done)allDone=false;}}if(!hasReq)allDone=false;}
    /* #205 (t2101 Pinnacle of Avarice): completion demands the END CONDITION be a CHECKED box —
       a sub-errand list at 100% must grow the goal objective, never close the quest over it. */
    if(allDone)out+="    ⚑ "+(allLiterally?"ALL OBJECTIVES COMPLETE":"ALL REQUIRED OBJECTIVES COMPLETE (open optional objectives never block completion)")+" — if this quest is truly finished — the CHECKED objectives include its END CONDITION (the outcome its description promises), not merely errands or preparation — emit [QUEST:"+aq.title+"|completed] now, together with its rewards ([XP:]/[GOLD:]/[ITEM_GAINED:]); if the real goal is not yet on the list, add it via [QUEST_STEP:"+aq.title+"|end condition] instead of completing.\n";
    // UA30-b: an active quest with NO objectives can never trip the all-complete teeth above,
    // so it floats forever, invisible to the finish line. Nudge the GM to file trackable steps.
    else if(!hasObj)out+="    ⚑ NO OBJECTIVES FILED — file this quest's END CONDITION (the outcome that finishes it, per its description) as the FIRST objective via [QUEST_STEP:"+aq.title+"|objective], then up to 2 current sub-tasks, so progress can be tracked and the quest can complete.\n";}}
  if(offered.length){out+="OFFERED QUESTS (awaiting player acceptance — do NOT treat as active or advance objectives):\n";for(i=0;i<offered.length;i++){out+="• "+offered[i].title+(offered[i].desc?" — "+offered[i].desc:"")+"\n";}}
  if(!out)out="QUESTS: none active.\n";
  return out+settled+crisisLine+"\n";
}
// P3 quest-lifecycle escalation, STAMP side (audit P3): runs at the end of every applyMuts pass.
// Each active quest whose objectives are ALL done gets q.allDoneSince = the turn the state was
// first seen; recomputed every response, so adding an unfinished objective or changing status
// clears the stamp. sendAction reads the stamps via buildQuestEscalation() below.
function stampQuestCompletion(){
  if(!worldState||!worldState.questLog)return;
  var i,j;
  for(i=0;i<worldState.questLog.length;i++){
    var q=worldState.questLog[i];
    var all=q.status==="active"&&!!(q.objectives&&q.objectives.length);
    /* #205b: the stamp mirrors buildQuestBlock — REQUIRED objectives only, and an all-optional
       list never counts as complete (no required box = no finish line to have crossed). */
    if(all){var hasReq=false;for(j=0;j<q.objectives.length;j++){if(!q.objectives[j].optional){hasReq=true;if(!q.objectives[j].done){all=false;break;}}}if(!hasReq)all=false;}
    if(all){if(q.allDoneSince==null)q.allDoneSince=worldState.turn;}
    else if(q.allDoneSince!=null)delete q.allDoneSince;
    // #129 zero-objective stamp: an ACTIVE quest with no checklist leaves the player nothing to
    // follow (the #20 teeth only fire on completion, so an objective-less quest never trips them).
    // Recomputed every response like allDoneSince — adding a QUEST_STEP or changing status heals it.
    var none=q.status==="active"&&!(q.objectives&&q.objectives.length);
    if(none){if(q.noObjSince==null)q.noObjSince=worldState.turn;}
    else if(q.noObjSince!=null)delete q.noObjSince;
  }
}
// P3 escalation, READ side: the "⚑ ALL OBJECTIVES COMPLETE" line in buildQuestBlock is a
// mid-system-prompt instruction and the 75-turn diagnostic run showed the GM ignoring it for
// ~35 turns (zero quests ever completed; XP starved). The user-message channel outranks
// mid-prompt lines, so once a quest has sat all-objectives-done for QUEST_ESCALATE_TURNS+
// turns, sendAction prepends this bracketed engine note to the OUTGOING API message. Only the
// API/sessionLog copy carries it — the displayed chat line and the worldState.transcript player
// entry keep the player's clean prose. One note per turn (the stalest quest); silent while
// worldState.combat is set so a fight is never derailed.
function buildQuestEscalation(){
  if(!worldState||!worldState.questLog||worldState.combat)return"";
  var pick=null,stale=0,i;
  for(i=0;i<worldState.questLog.length;i++){
    var q=worldState.questLog[i];
    if(q.status!=="active"||q.allDoneSince==null)continue;
    if(q.escalateNudged!=null&&worldState.turn-q.escalateNudged<QUEST_NUDGE_REFIRE_TURNS)continue;/* audit B1: latched per quest, re-fires every QUEST_NUDGE_REFIRE_TURNS */
    var n=worldState.turn-q.allDoneSince;
    if(n>=QUEST_ESCALATE_TURNS&&n>stale){stale=n;pick=q;}
  }
  if(!pick)return"";
  pick.escalateNudged=worldState.turn;
  /* #205: this note outranks the mid-prompt line, so it carries the same end-condition caveat —
     without it the stronger channel re-creates the t2101 errand-closes-the-quest failure. */
  return"[ENGINE NOTE: Quest '"+pick.title+"' has had every required objective complete for "+stale+" turns. In THIS response either emit [QUEST:"+pick.title+"|completed] together with its rewards ([XP:]/[GOLD:]/[ITEM_GAINED:]) — but ONLY if the checked objectives include the quest's end condition, not merely errands — or add the missing objective (the end condition first) via [QUEST_STEP:"+pick.title+"|<objective>].]";
}
// #129: the inverse gap — an ACTIVE quest with NO objectives at all gives the player no checklist
// and the #20 completion teeth nothing to detect. Reads the noObjSince stamp written by
// stampQuestCompletion above; fires once the quest has sat empty for QUEST_OBJECTIVE_NUDGE_TURNS
// (grace, so a just-accepted quest gets its steps naturally first). Same shape as
// buildQuestEscalation: one note per turn (the stalest), silent in combat.
function buildQuestObjectiveNudge(){
  if(!worldState||!worldState.questLog||worldState.combat)return"";
  var pick=null,stale=-1,i;
  for(i=0;i<worldState.questLog.length;i++){
    var q=worldState.questLog[i];
    if(q.status!=="active"||q.noObjSince==null)continue;
    if(q.objectiveNudged!=null&&worldState.turn-q.objectiveNudged<QUEST_NUDGE_REFIRE_TURNS)continue;/* audit B1 */
    var n=worldState.turn-q.noObjSince;
    if(n>=QUEST_OBJECTIVE_NUDGE_TURNS&&n>stale){stale=n;pick=q;}
  }
  if(!pick)return"";
  pick.objectiveNudged=worldState.turn;
  return"[ENGINE NOTE: Quest '"+pick.title+"' has been active for "+stale+" turns with NO recorded objectives — the player has no checklist. In THIS response emit [QUEST_STEP:"+pick.title+"|<its end condition — the outcome that finishes the quest>] first, then further concrete steps from the leads the story has already established.]";
}
// #191ⓑ (owner-designed 2026-08-14): letter-of-the-law objectives — a quest satisfied IN SPIRIT
// by other means never gets its boxes checked (Sugar War: the safe was cracked on a whim while
// "scout and plan the heist" sat unchecked), so the all-complete teeth above stay blind and the
// quest reads "in progress" forever. Spirit-satisfaction is not machine-detectable; tag SILENCE
// is. An ACTIVE quest with no QUEST/QUEST_STEP activity (q.lastTouch, stamped by both handlers)
// for QUEST_STALE_TURNS gets a one-shot review note — same shape as buildQuestEscalation: one
// per turn (stalest), combat-silent, latch stamps on fire (q.staleNudged; re-fires each
// QUEST_STALE_TURNS until touched, any touch clears it). Legacy rows without lastTouch read
// infinitely old (the #133 split-audit ruling — the post-upgrade review wave is deliberate).
// The zero-vocabulary ack: re-emitting [QUEST:title|active] bumps lastTouch, resetting the clock.
/* #214② (field 2026-08-22, the Grey-Hided Skulker): the narration ended a fight and emitted no
   combat tag at all, leaving a foe standing at 8/32 in the tracker. Deliberately NOT combat-silent
   like its siblings — this is the one note whose whole subject is an open encounter. It asks about
   SILENCE (no combat tag for COMBAT_STALE_TURNS), which is engine-observed structure, never prose. */
/* #225 (field t2228-2231, the Bronze Bell Warden ghost fight): the INVERSE of #214② below.
   That one asks when an OPEN encounter goes untagged; this one asks when combat-action tags
   arrive with NO encounter — [COMBAT_END:fled] closed the fight, the story re-engaged the foe,
   and four turns of ENEMY_HP/ENEMY_SLAIN/COMBAT_END no-opped console-only while the GM narrated
   an hp bar that existed nowhere. Table Talk, asked "how is it not dead at 0 hp", correctly
   answered that no state exists — TT's honesty exposed the gap; this is the engine's half.
   Deliberately NOT combat-silent (the #214② precedent): its subject IS the missing encounter.
   Moot-aware: if combat is open again at delivery time, the GM already fixed it — clear silently. */
/* #672 tooth (b) (Frizwick t136): a note that asks for combat tags was written for the GM-rolls contract, and an engine note
   beside the action outranks the roll floor in the stable half — the GM "tagged the blows" and the hero's strike landed for
   an invented 48 with no die. ONE note, from here, delivered ONCE by buildEngineNotes after any note whose NOTE_SHAPES row
   carries rollsBound ("combat": only while a fight is open); "" while the GM rolls, so the OFF prompt is unchanged. It is
   appended after the budget's decisions, so it never defers another note (independent review 2026-11-12, finding 3), and it
   bounds only an attack that NEEDS a roll: a blow already rolled keeps its number and an automatic strike stays the GM's to
   resolve — the CHECK ANSWERED note can ride the same turn (finding 2). */
function playerRollsBound(){
  if(typeof playerRollsDice==="undefined"||!playerRollsDice)return"";
  return "[ENGINE NOTE — THE PLAYER ROLLS (not a player action): the combat tags asked for above do not lift the roll floor. A hero's attack that needs a roll still stops at [CHECK:] and its damage arrives with the player's next message — never invent a number for it. A blow the player has already rolled keeps its rolled number, a strike an ability makes automatic is yours to resolve, and a companion's or a foe's blow you tag now.]";
}
function noteWantsRollsBound(name){
  var row=NOTE_SHAPES[name],want=row?row.rollsBound:null;
  return want===true||(want==="combat"&&!!(worldState&&worldState.combat));
}
function buildOrphanCombatNudge(){
  if(!worldState)return"";
  var q=worldState.orphanCombat;
  if(!q||q.delivered)return"";
  if(worldState.combat){delete worldState.orphanCombat;return"";}
  q.delivered=true;
  return "[ENGINE NOTE — COMBAT TAGS WITHOUT AN ENCOUNTER (not a player action): your recent combat tags ("+q.tags.join(", ")+") arrived after the encounter was CLOSED and applied NOTHING — no damage, no kill, no round was recorded. If the fight resumed after the close, RE-OPEN it now with [COMBAT_START:name|hp|ac|atkbonus|dmgdie|morale] using the foe's remaining hp as its pool, then re-assert the outcome ([ENEMY_HP:]/[ENEMY_SLAIN:]) so the record catches up. If the fight is genuinely over, narrate freely and emit no combat tags.]";
}
function buildCombatStaleNudge(){
  if(!worldState||!worldState.combat)return"";
  var live=(typeof combatLivingFoes==="function")?combatLivingFoes():[];
  if(!live.length)return"";
  var touch=worldState.combat.lastTouch;
  var quiet=(touch==null)?(COMBAT_STALE_TURNS+1):(worldState.turn-touch);
  if(quiet<COMBAT_STALE_TURNS)return"";
  var ping=worldState.combatStalePing;
  if(ping!=null&&worldState.turn-ping<COMBAT_STALE_TURNS)return"";
  worldState.combatStalePing=worldState.turn;
  var names=[],i;
  for(i=0;i<live.length;i++)names.push(live[i].name+" at "+live[i].hp+"/"+(live[i].maxHp!=null?live[i].maxHp:live[i].hp)+" hp");
  var first=live[0].name;
  return"[ENGINE NOTE - COMBAT BOOKKEEPING (not a player action): this encounter is still OPEN and no combat tag has been emitted for "+quiet+" turn(s), but the tracker still shows "+names.join(", ")+" standing. If your narration has already put "+(live.length===1?"this foe":"these foes")+" down, say so now with [ENEMY_SLAIN:"+first+"] (one per foe) \u2014 the engine does the arithmetic, so never invent a damage number to cover a narrated kill. If the fight ended some other way, close it with [COMBAT_END:fled] / [COMBAT_END:truce] / [COMBAT_END:disengaged]. If it is genuinely still underway, tag the blows with [ENEMY_HP:"+first+"|-X].]";
}
function buildQuestStaleNudge(){
  if(!worldState||!worldState.questLog||worldState.combat)return"";
  var pick=null,stale=-1,i;
  for(i=0;i<worldState.questLog.length;i++){
    var q=worldState.questLog[i];
    if(q.status!=="active")continue;
    var last=q.lastTouch!=null?q.lastTouch:-1;
    var n=worldState.turn-last;
    if(n<QUEST_STALE_TURNS)continue;
    if(q.staleNudged!=null&&worldState.turn-q.staleNudged<QUEST_STALE_TURNS)continue;
    if(n>stale){stale=n;pick=q;}
  }
  if(!pick)return"";
  pick.staleNudged=worldState.turn;
  var age=pick.lastTouch!=null?stale+" turns":"a long time (it predates progress tracking)";
  return"[ENGINE NOTE: Quest '"+pick.title+"' has seen no progress tags for "+age+" while ACTIVE. Objectives are OUTCOMES, not rituals — review them against what has ACTUALLY happened in the story: if an objective's outcome was achieved or made irrelevant by any means, emit [QUEST_STEP:"+pick.title+"|<objective>|true]; if the quest is really finished, emit [QUEST:"+pick.title+"|completed] together with its rewards; if it genuinely stands open as written, re-emit [QUEST:"+pick.title+"|active] to acknowledge this review.]";
}
// #134 (t1431 field finding — the multiplying beds; Sol's sibling row #133 carries the stale-splitLoc primary): interior canon has exactly ONE pin, the
// write-once [LOCATION_DESC:], and the GM files it unprompted for ~8% of sub-locations — so a
// lived-in room's furniture exists only in prose, evaporates within a couple of summarize
// cycles, and gets re-imagined from genre priors on return (one bed at t1413 became a "gap
// between beds" by t1431). Engine-detects/GM-decides, the #20/#129 teeth shape: once the party
// is SETTLED at an undescribed node — past the arrival turn, deliberately, because arrival
// responses are dramatically crowded and write-once means a rushed description is pinned
// forever — demand the description. Latch stamps on fire (the buildConditionAudit precedent);
// re-fires every LOC_DESC_NUDGE_COOLDOWN turns while still null; a filed description ends it.
// #317: the WHISPERS ask — at a sized settlement, outside combat, every WHISPERS_EVERY turns. The GM authors
// one line of what people say about the party FROM the recent decisions and finished quests (never invents a
// fact the record lacks); [WHISPER:] files it. Latch: worldState.whisperAsk. No ledgers — hearsay only.
function buildWhispersNote(){
  if(!worldState||worldState.combat||!worldState.world||!worldState.world.location||typeof memory==="undefined"||!memory||!memory.map)return"";
  var key=worldState.world.location;if(typeof locResolve==="function")key=locResolve(key);
  var node=memory.map.nodes[key];if(!node||!node.size)return"";
  var every=(typeof WHISPERS_EVERY==="number")?WHISPERS_EVERY:15,wa=worldState.whisperAsk;
  if(wa&&typeof wa.turn==="number"&&worldState.turn-wa.turn<every)return "";
  if(worldState.reconcileSkip)return "";/* #389: a pending clock repair outranks the ask — this note is ~2k chars and sits at builder 9; the heal nudge at 23 was evicted by it at The Long Walk t123 */
  var dec=(memory.keyDecisions||[]).slice(-5).map(function(d){return "t"+d.turn+": "+d.desc;});
  var qs=[],qk=Object.keys(memory.quests||{}),i;for(i=qk.length-1;i>=0&&qs.length<3;i--){var q=memory.quests[qk[i]];if(q&&(q.status==="completed"||q.status==="failed"))qs.push(qk[i]+" ("+q.status+")");}
  var cm=(worldState.character&&worldState.character.coreMemories)||[],last=cm.length?String(cm[cm.length-1].text||"").slice(0,120):"";/* #450: a 120-char gist — the full memory was being retold verbatim */
  var _wpool=!!(typeof kindDef==="function"&&kindDef().whisperResidentPool);/* #6 phase B: in the village the residents' own defining moments are facts too */
  var _wsmall=!!(typeof kindDef==="function"&&kindDef().smallTalk);/* #6 D5: …unless the kind talks SMALL — then the facts are today's (weather, hour, errands) and the past is barred from the opener */
  if(_wsmall){last="";qs=[];}
  if(!dec.length&&!qs.length&&!last&&!_wpool)return"";
  /* #396 (owner, 2026-09-10: "you've been with me the whole time, where are you getting 'word on the street'"): a whisper needs a
     SOURCE who has been elsewhere — a non-party character in the scene, or a party member who rejoined this turn or last
     (pendingReunion, stamped by the fold). A companion at the player's side has heard nothing the player has not. No source,
     no ask and no latch: the window stays open for the next scene with someone in it. */
  var _wsrc=[],_wman=(typeof buildSceneManifest==="function")?buildSceneManifest():null,_wi;
  var _wloc=(_wman&&_wman.local)||[];for(_wi=0;_wi<_wloc.length;_wi++){var _wn=(typeof wsNpcByName==="function")?wsNpcByName(_wloc[_wi]):null;if(_wn&&!_wn.partyMember&&!_wn.dead&&_wsrc.indexOf(_wn.name)<0)_wsrc.push(_wn.name);}
  var _wre=worldState.pendingReunion;if(_wre&&_wre.names instanceof Array&&typeof _wre.turn==="number"&&worldState.turn-_wre.turn<=1)for(_wi=0;_wi<_wre.names.length;_wi++)if(_wsrc.indexOf(_wre.names[_wi])<0)_wsrc.push(_wre.names[_wi]);
  if(!_wsrc.length)return"";
  var resFacts=[];if(_wpool&&!_wsmall){for(_wi=0;_wi<_wsrc.length;_wi++){var _wr=(typeof wsNpcByName==="function")?wsNpcByName(_wsrc[_wi]):null,_wcm=_wr&&_wr.charSheet&&_wr.charSheet.coreMemories;if(_wcm&&_wcm.length&&_wcm[_wcm.length-1]&&_wcm[_wcm.length-1].text)resFacts.push(_wsrc[_wi]+" lived through this: "+String(_wcm[_wcm.length-1].text).slice(0,200));}}
  if(_wsmall){/* #6 D5: today's facts — the weather, the hour, where each source is bound */
    var _ww=worldState.world&&worldState.world.weather;if(_ww)resFacts.push("the weather — "+String(_ww).slice(0,80));
    var _wph=(typeof clockPhaseLabelAt==="function")?clockPhaseLabelAt():"";if(_wph)resFacts.push("the hour — "+_wph);
    for(_wi=0;_wi<_wsrc.length;_wi++){var _wab=(typeof residentWhereabouts==="function")?residentWhereabouts(_wsrc[_wi]):null;if(_wab)resFacts.push(residentWhereText(_wsrc[_wi],_wab).slice(0,160));/* #481 B6 */}
  }
  if(!dec.length&&!qs.length&&!last&&!resFacts.length)return"";
  worldState.whisperAsk={turn:worldState.turn,node:key};
  var label=(typeof locDisplayLeaf==="function")?locDisplayLeaf(key):key;
  /* #384: the last three rumours already served ride the note so the GM cannot re-serve one (The Long Walk t64 repeated t19 verbatim) */
  var said=(worldState.whispers||[]).slice(-3).map(function(w){return String(w.text||"").slice(0,160);}).filter(function(s){return !!s;});
  if(_wsmall)return "[ENGINE NOTE — SMALL TALK (not a player action): "+label+" is a place where neighbours pass the time of day. Let ONE of these greet the hero or pass a remark — "+kindDef().whisperSubject+_wsrc.join(" or ")+" — in one or two lines, in character, about TODAY, drawn ONLY from these facts: "+(dec.length?"what the hero has been up to here — "+dec.join("; ")+". ":"")+(resFacts.length?resFacts.join("; ")+". ":"")+"Small talk stays small: NEVER a defining moment, an old campaign or a shared past unless the player raised it in this scene — that talk belongs to the Hall. Emit [WHISPER:one sentence of what was said] so the engine remembers it was said. If no one here would speak, say nothing and emit nothing."+(said.length?" Already said, in words or substance — do not repeat: \""+said.join("\" / \"")+"\". Something new, or nothing.":"")+"]";
  return "[ENGINE NOTE — WHISPERS (not a player action): "+label+" is a place where people talk. Let ONE of these mention "+((_wpool&&typeof kindDef==="function"&&kindDef().whisperSubject)||"what is said about the party — ")+_wsrc.join(" or ")+" (someone who has been elsewhere; NEVER a companion who has been at the player's side, they have heard nothing the player has not) — hearsay that has passed through several mouths before reaching this one: ONE sentence, in character, and it must NOT read as a report of what happened. Seeds, never to be retold as they stand: "+(dec.length?"decisions — "+dec.join("; ")+". ":"")+(qs.length?"finished quests — "+qs.join("; ")+". ":"")+(last?"defining moment — "+last+" ":"")+(resFacts.length?"what the residents here lived through in their own campaigns — "+resFacts.join("; ")+". ":"")+"Distort on purpose — keep at most one true detail; lose or garble the names, double the numbers, credit the wrong hero, invent a cause; someone who was there should barely recognise the event. It never invents an event that did not happen, only tells one badly. Emit [WHISPER:one sentence of what is said] so the engine remembers the rumour as rumour. If no one here would have heard anything, say nothing and emit nothing."+(said.length?" Already said, in words or substance — do not repeat: \""+said.join("\" / \"")+"\". A new rumour, or nothing.":"")+"]";
}
/* #375 (owner ruling 2026-09-08): MONEY AT STAKE. The world never named a price in a hundred turns; the only outflows
   were typed by the player. On the whispers shape — sized settlement, latch + MONEY_EVERY, combat-silent — one line lets
   the fiction put coin at risk, drawn from the record, settled by [GOLD:-N], NEVER a tax, upkeep or ledger (the
   no-ledgers ruling). In a coda (#366) only when an antagonist is in the scene. No toast: the fiction is the toast. */
var _ANTAGONIST_RE=/hostil|enem|hunt|vengeful|murder|threat|loath|hate|rival|wants? (?:you|him|her|them) dead|out for blood|sworn against/i;
function sceneAntagonists(){
  var man=(typeof buildSceneManifest==="function")?buildSceneManifest():null,names=(man&&man.local)||[],out=[],i;
  for(i=0;i<names.length;i++){var nm=names[i],n=(typeof wsNpcByName==="function")?wsNpcByName(nm):null,mn=(memory&&memory.npcs&&memory.npcs[nm])||{};if(n&&n.partyMember)continue;
    if(_ANTAGONIST_RE.test(String((n&&n.status)||""))||_ANTAGONIST_RE.test(String((n&&n.rel)||""))||_ANTAGONIST_RE.test(String(mn.attitude||"")))out.push(nm);}
  return out;
}
function buildMoneyNote(){
  if(!worldState||worldState.combat||!worldState.world||!worldState.world.location||typeof memory==="undefined"||!memory||!memory.map)return"";
  var c=worldState.character;if(!c||!(c.coin>0))return"";
  var key=worldState.world.location;if(typeof locResolve==="function")key=locResolve(key);var node=memory.map.nodes[key];if(!node||!node.size)return"";
  var every=(typeof MONEY_EVERY==="number")?MONEY_EVERY:24,ma=worldState.moneyAsk;if(ma&&typeof ma.turn==="number"&&worldState.turn-ma.turn<every)return"";
  /* #375b (owner, 2026-09-10: "right away a highwayman is asking for a handout"): the FIRST ask waits for a record to draw from —
     MONEY_EVERY turns played and at least one decision on file. A price with no reason behind it is the tax the ruling forbids. */
  if((worldState.turn||0)<every||!((memory.keyDecisions||[]).length))return"";
  var foes=sceneAntagonists();if(typeof codaState==="function"&&codaState()&&!foes.length)return"";
  var dec=(memory.keyDecisions||[]).slice(-4).map(function(d){return "t"+d.turn+": "+d.desc;}),carry=invEntries(c.inventory).slice(0,6).map(function(e){return e.name;});/* #599 (b5): through the module */
  var label=(typeof locDisplayLeaf==="function")?locDisplayLeaf(key):key;
  worldState.moneyAsk={turn:worldState.turn,node:key};
  return "[ENGINE NOTE \u2014 MONEY AT STAKE (not a player action): the party carries "+fmtCoin(c.coin)+" at "+label+" and nothing has cost them coin in a long while. Let THIS scene put some of it at risk, in the fiction and from the record: a bribe demanded, a fine, a shakedown, a ransom, a debt called in, a ruined thing to replace"+(foes.length?" \u2014 "+foes.join(", ")+" is in the scene and has cause":"")+(dec.length?". What they did lately: "+dec.join("; "):"")+(carry.length?". What they carry: "+carry.join(", "):"")+". Stage the demand and END the response at the demand: leave paying, refusing, or fighting to the player, never narrate the hero's answer, their words of acceptance, or coin leaving the purse \u2014 the player decides. [GOLD:-N] lands on a later turn, only after the player chose to pay; a refused demand is a scene too. NEVER a tax, upkeep, rent, ledger or bookkeeping \u2014 a price with a face and a reason, once. Never mention this note.]\n";/* B48 (2026-10-20): the old close \u2014 "settle it through [GOLD:-N] only if they pay" \u2014 left the paying to the GM, who paid a thug's thirty crowns on the player's behalf at Frizwick t54; #912: no [SUGGEST:] ask since buttons are player-eyes-only */
}
/* #373 (owner ruling 2026-09-07): after the spine, a companion's want may become an OFFERED quest \u2014 only in a coda
   (#366), only with no quest open, only when a defining moment or a story beat within AGENDA_OFFER_ANCHOR_TURNS names the
   companion or the want's subject (never from left field), once per want. Offered is not active (#191): the player accepts
   or ignores; the [QUEST:|offered] path already toasts. Never manufactures a want (#347). */
function _agendaAnchor(cs,want){
  var c=worldState.character,win=(typeof AGENDA_OFFER_ANCHOR_TURNS==="number")?AGENDA_OFFER_ANCHOR_TURNS:40,now=worldState.turn||0,i,j;
  var nm=String(cs.name||""),first=nm.split(/\s+/)[0],last=nm.split(/\s+/).slice(-1)[0];
  var subj=String(want||"").toLowerCase().split(/[^a-z]+/).filter(function(w){return w.length>=5&&!/^(their|there|about|where|which|would|could|should|these|those|being|after|before|again|still|never|every|other)$/.test(w);});
  var pool=[];(c.coreMemories||[]).forEach(function(m){pool.push(m);});(cs.coreMemories||[]).forEach(function(m){pool.push(m);});(c.storyBeats||[]).forEach(function(b){pool.push(b);});
  for(i=pool.length-1;i>=0;i--){var m=pool[i];if(!m||typeof m.turn!=="number"||now-m.turn>win)continue;var t=String(m.text||"");
    var nameHit=(nm&&t.indexOf(nm)>=0)||(first.length>2&&new RegExp("\\b"+first.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"\\b").test(t))||(last.length>2&&last!==first&&new RegExp("\\b"+last.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"\\b").test(t));
    var subjHit=false;for(j=0;j<subj.length&&!subjHit;j++)if(new RegExp("\\b"+subj[j].replace(/s$/,"")+"\\w*","i").test(t))subjHit=true;
    if(nameHit||subjHit)return {text:t,turn:m.turn};}
  return null;
}
function buildAgendaOfferNote(){
  if(!worldState||worldState.combat||typeof codaState!=="function"||!codaState())return"";
  var ql=worldState.questLog||[],i;for(i=0;i<ql.length;i++)if(ql[i]&&(ql[i].status==="active"||ql[i].status==="offered"))return"";
  var party=(typeof livingPartyCompanions==="function")?livingPartyCompanions():[],ask=worldState.agendaOfferAsk;
  for(i=0;i<party.length;i++){var cs=party[i].charSheet;if(!cs||!cs.agenda||!cs.agenda.want)continue;var want=String(cs.agenda.want);
    if(ask&&ask.name===cs.name&&ask.want===want)continue;
    var a=_agendaAnchor(cs,want);if(!a)continue;
    worldState.agendaOfferAsk={name:cs.name,want:want,turn:worldState.turn};
    return "[ENGINE NOTE \u2014 A COMPANION'S WANT MAY BECOME THE STORY (not a player action): the spine is told and no quest is open. "+cs.name+" still wants \u201c"+want+"\u201d, and the record ties it to this: \u201c"+a.text.slice(0,200)+"\u201d (t"+a.turn+"). If the scene can carry it, let "+cs.name+" put it to the player in character as an OFFER \u2014 what they ask, and why now \u2014 and emit [QUEST:a short title|offered]. Offered is not accepted: the player takes it up or lets it lie. Never file it active yourself, never invent a want that is not on their sheet, and never mention this note.]\n";}
  return"";
}
// #319: the after-the-fact half — a death the engine refused must become an exit in the NEXT response.
// One-shot: plotArmorRefuse arms worldState.plotArmorPing; building the note clears it.
function buildPlotArmorNote(){
  var p=worldState&&worldState.plotArmorPing;if(!p||!p.name)return"";
  delete worldState.plotArmorPing;
  return "[ENGINE NOTE \u2014 PLOT ARMOR (not a player action): the death of "+p.name+" was REFUSED \u2014 they are load-bearing until Act "+p.act+(p.arc?" \u201c"+p.arc+"\u201d":"")+" and cannot die yet (escape "+p.escapes+" of "+p.max+"). THIS response, without contradicting what the player saw: stage the exit \u2014 the body is never found, a leap over the railing, a rescue at the last instant, a capture alive \u2014 and make it COST "+p.name+": they leave behind something the player takes (a key, a name, a wound, a lead). Do not narrate "+p.name+" dead again; the record says they got away.]";
}
// #317: the served hearsay — the newest three rumours, framed as what is SAID, never what is true.
function buildWhispersBlock(){
  var w=worldState&&worldState.whispers;if(!w||!w.length)return"";
  var last=w.slice(-3),lines=[],i;for(i=0;i<last.length;i++)lines.push("- (t"+last[i].turn+(last[i].at?", "+last[i].at:"")+") "+last[i].text);
  return "WHISPERS ABOUT THE PARTY — what is SAID of them in taverns and markets, hearsay, not what is true; NPCs may repeat, doubt or twist these:\n"+lines.join("\n")+"\n\n";
}
// #303: the MARKET ASK — at a sized world node whose market record is empty or older than
// WARES_RESTOCK_DAYS, ask ONCE per node per window; the GM answers with [WARES:] lines (count
// scaled to the place's size) or [WARES:none]. Latch: worldState.marketAsk (#151-declared).
// Combat-silent; an unsized node never asks (nothing to scale the cap by).
function buildMarketNote(){
  if(!worldState||worldState.combat||typeof memory==="undefined"||!memory||!memory.map||!worldState.world||!worldState.world.location)return"";
  var _perShop=!!(typeof kindDef==="function"&&kindDef().waresPerShop),key,node;
  if(_perShop){/* #6 F3: the ask is per SHOP — the sub-location the hero stands in, when it is one; nothing asks elsewhere */
    key=(typeof currentNodeKey==="function")?currentNodeKey():null;if(!key)return"";if(typeof locResolve==="function")key=locResolve(key);
    node=memory.map.nodes[key];if(!node||typeof isShopNode!=="function"||!isShopNode(key,node))return"";
  }else{
    key=worldState.world.location;if(typeof locResolve==="function")key=locResolve(key);
    node=memory.map.nodes[key];if(!node||!node.size)return"";
    var tier=waresSizeTier(node.size);if(!tier)return"";
  }
  var now=(typeof clockNow==="function")?clockNow():0,win=WARES_RESTOCK_DAYS*MIN_PER_DAY;
  var _live=nodeWaresLive(node).length;
  if(_live){
    /* #558: a shop that answered with fewer than WARES_MIN_SHOP wares is asked ONCE more in the window to fill the shelf — the first
       ask used to say "one or two", so two or three was the whole stock. Village shops only (the per-shop kind); the latch is the
       same marketAsk record, with `topped` so the top-up never repeats. */
    var _ma0=worldState.marketAsk;
    if(_perShop&&_live<WARES_MIN_SHOP&&_ma0&&_ma0.node===key&&!_ma0.topped&&typeof _ma0.askedMin==="number"&&now-_ma0.askedMin<win){
      _ma0.topped=true;var _lbl=(typeof locDisplayLeaf==="function")?locDisplayLeaf(key):key;
      return"[ENGINE NOTE — MARKET (not a player action): "+_lbl+" has only "+_live+" ware"+(_live===1?"":"s")+" on its shelf. A shop stocks at least "+WARES_MIN_SHOP+": emit "+(WARES_MIN_SHOP-_live)+" or more further [WARES:item|price|note] lines for what it genuinely sells (up to "+WARES_CAP_SHOP+" in all; name the keeper in the note; price at VALUE), different from what is already listed.]\n";
    }
    return"";
  }
  if(node.waresNone&&now-(node.waresNone.min||0)<win)return"";
  var ma=worldState.marketAsk;
  if(ma&&ma.node===key&&typeof ma.askedMin==="number"&&now-ma.askedMin<win)return"";
  worldState.marketAsk={node:key,askedMin:now,askedTurn:worldState.turn};
  var cap=_perShop?WARES_CAP_SHOP:waresCapFor(node),label=(typeof locDisplayLeaf==="function")?locDisplayLeaf(key):key;
  if(_perShop)return"[ENGINE NOTE — MARKET (not a player action): "+label+" is a shop with nothing on record for sale. Emit at least "+WARES_MIN_SHOP+" and up to "+cap+" [WARES:item|price|note] lines for what this shop genuinely sells — a real shelf, not two things (name the keeper in the note; price at VALUE). If it sells nothing, emit [WARES:none]. If the keeper wants something the hero carries, [WANTED:item|offer|by].]\n";
  return"[ENGINE NOTE — MARKET (not a player action): "+label+" is a "+node.size+" place and nothing is on record for sale here. If it is a settlement, emit one or two [WARES:item|price|note] lines for what is genuinely sold here (up to "+cap+" over the week; name the seller in the note; price at VALUE, never the party's purse). If nothing is sold here — wilderness, a ruin — emit [WARES:none]. If someone here wants something the party carries, [WANTED:item|offer|by].]\n";
}
// ── #341 PARTY HISTORIES — the companions' authored past reaches the GM ────────────────────
// Companion backstory/trait/flaw/motivation were WRITTEN by sheet generation and library import and
// never READ by the prompt (the #46/#61 write-path-with-no-read-path class, third instance). Field
// failure 2026-09-05: the #330 recruitment ask gave Morwen a want built from her heritage line and one
// half-remembered name ("the Lorrath cabal's stolen grimoire") while her authored motivation — void the
// bloodline debt that took her brother — sat unread on her sheet. STABLE half: these fields change only
// on recruit/death/import/regeneration (one deliberate cache re-write each), never per turn — nothing
// here may read HP, location, splitLoc or the turn. ""-clean when no living companion carries any of
// the four fields, so legacy saves and companion-less campaigns stay byte-identical.
/* #623: PEOPLE OF THE RECORD — the hero's own people who are NOT in the party, as their library sheets have them (seated by
   seatRecordPeople, game.js). STABLE half: reads the seated sheets and the hero's bond rows only — never HP, location or the
   turn; it changes on a seat, a join, a death or a bond change, one deliberate cache re-write each. ""-clean when nobody is
   seated, so every other campaign stays byte-identical. Nothing is guessed: a bonded person without a sheet is not listed. */
function buildRecordPeopleBlock(){
  if(!worldState||!worldState.npcs||!worldState.character)return"";
  var rows=(typeof relationshipRows==="function")?relationshipRows(worldState.character,null):[],bond=keyedDict(),i;
  for(i=0;i<rows.length;i++)if(rows[i].bond)bond[String(rows[i].entity).toLowerCase()]=rows[i].bond;
  var L=[];
  for(i=0;i<worldState.npcs.length;i++){var n=worldState.npcs[i];if(!n||!n.recordPerson||n.partyMember||!n.charSheet||(typeof npcIsDead==="function"&&npcIsDead(n)))continue;
    var cs=n.charSheet,who=[];if(cs.subraceNm)who.push(cs.subraceNm);if(cs.ancestry)who.push(cs.ancestry);if(cs.cls)who.push(cs.cls);
    var pr=n.pronouns||(cs.gender?pronounsForGender(cs.gender):""),b=bond[String(n.name).toLowerCase()];
    L.push("- "+n.name+(b?" ("+b+")":"")+": "+(who.join(" ")||"on record")+(pr?", "+pr:"")+(cs.appear?". Look: "+String(cs.appear).slice(0,140):""));}
  if(!L.length)return"";
  return "PEOPLE OF THE RECORD \u2014 the hero's own people, as their sheets have them. They are not with the party right now; when one appears, describe them FROM THIS, never invented \u2014 their look, their past and their standing are canon; file [PARTY_MEMBER:Name|true] only when they travel with the party:\n"+L.join("\n")+"\n\n";
}
function buildPartyHistoriesBlock(){
  if(!worldState)return"";
  var party=(worldState.npcs&&worldState.npcs.length)?livingPartyCompanions():[],L=[],i;
  /* #358: the HERO's backstory rides here too — it used to reach the GM once, at turn zero (the opening
     and the skeleton), while every companion got theirs every turn (#341); a library update to the hero's
     past changed nothing the GM could see. Trait/flaw/motivation stay on the identity line (volatile). */
  var hero=worldState.character||{};if(hero.backstory)L.push("- "+hero.name+" (the player): "+hero.backstory);
  for(i=0;i<party.length;i++){var cs=party[i].charSheet||{},ml=(typeof motivationSettledLine==="function")?motivationSettledLine(cs,{omitHow:typeof kindDef==="function"&&kindDef().smallTalk}):"";/* #469 ⑤: the how is the moment's own sentence — in a small-talk kind the campaign alone is served (the Village t191 Silas line rode this every turn) */
    if(!(cs.backstory||cs.trait||cs.flaw||cs.motivation||ml))continue;
    var pers="";if(cs.trait)pers+=" trait — "+cs.trait+";";if(cs.flaw)pers+=" flaw — "+cs.flaw+";";if(cs.motivation)pers+=" motivation — "+cs.motivation+";";else if(ml)pers+=" motivation — none standing ("+ml+");";/* #437: a settled purpose is named as closed, so the GM cannot re-derive it from the backstory */
    var _pb=(typeof personaPromptBits==="function")?personaPromptBits(cs):[];if(_pb.length)pers+=" "+_pb.join("; ")+";";/* #552: the voice rides with the personality */
    L.push("- "+party[i].name+": "+(cs.backstory||"(no recorded history)")+(pers?"\n  Personality:"+pers:""));}
  if(!L.length)return"";
  return "PARTY HISTORIES — who each of the party was before this story and what drives them (authored canon — the player first, then each companion; a character's own wants, remarks and refusals grow from THIS, never from invention). A companion's FLAW must cost the party something visible now and then — a refusal, a withheld truth, a concession not given — and a companion may be right where the player is wrong, and refuse; trait and flaw govern how they speak in quiet and intimate scenes too. A flaw is not forever: when a companion acts AGAINST it at a defining moment, on screen and unasked, file [COMPANION_GROWTH:Name|the flaw|what replaced it] — rare, earned, never requested. And a compulsion-shaped flaw may act ON ITS OWN: now and then a companion does the thing it drives them to, unbidden — pockets what glitters, freezes before the priest, blurts the truth — resolved in the open with a filed roll and its consequence on THEIR sheet (their item, their condition, the shopkeeper's regard, a price paid), and recorded with [COMPANION_INITIATIVE:Name|what they did]. Rarely (the flaw is a person, not a tic), never on a turn the player has already stepped in to stop it, and never as the player's decision to make:\n"+L.join("\n")+"\n\n";
}
// ── #330 companions with agendas — the four asks ───────────────────────────────────────────
// ① the recruitment ask is RETIRED (owner ruling 2026-09-05, #347): it fired once for every companion who
// predated #330 and manufactured a want from whatever the prompt happened to hold — Frizwick's smuggler
// ring, Daeris's Vashari ledger, Morwen's Lorrath grimoire, three days running, none from the story. A want
// is never mandatory. Wants now arrive only organically: a blueprint seed, a defining moment (③ below), or
// the GM filing one because the story earned it.
// ② the beat: an ACTIVE want pushes once per AGENDA_PUSH_DAYS on the campaign clock, outside combat; the note
// itself resets the clock (nested latch charSheet.agenda.lastBeat) so it never nags turn after turn.
function buildAgendaBeatNote(){
  if(!worldState||worldState.combat||typeof clockNow!=="function")return"";var party=(typeof presentCompanions==="function")?presentCompanions():[],i,win=((typeof AGENDA_PUSH_DAYS==="number")?AGENDA_PUSH_DAYS:3)*MIN_PER_DAY,now=clockNow();
  for(i=0;i<party.length;i++){var a=party[i].charSheet&&party[i].charSheet.agenda;if(!a||typeof a.lastBeat!=="number"||now-a.lastBeat<win)continue;
    a.lastBeat=now;
    return "[ENGINE NOTE \u2014 AGENDA BEAT (not a player action): it has been days since "+party[i].name+"'s own want came up \u2014 \""+a.want+"\". Give it ONE beat in character this response: a remark, a detour proposed, a plan volunteered, or \u2014 if the party's course cuts against it \u2014 a refusal (once per arc; refusal is the ceiling). Then mark [COMPANION_AGENDA_BEAT:"+party[i].name+"]. Do not mention this note.]";}
  return"";
}
// ③ the birth: a defining moment rolled a new want for a present companion (agendaBirthMaybe, helpers.js).
function buildAgendaBirthNote(){
  var b=worldState&&worldState.agendaBirth;if(!b||!b.name)return"";var cs=findCompanionChar(b.name);if(!cs){delete worldState.agendaBirth;return"";}
  delete worldState.agendaBirth;
  return "[ENGINE NOTE \u2014 A WANT IS BORN (not a player action): the defining moment \""+b.moment+"\" has given "+b.name+" something of their own to want. File it: [COMPANION_AGENDA:"+b.name+"|the want in one sentence|violent or peaceful]. The want grows from THAT moment and from their history on record (PARTY HISTORIES) \u2014 never invent a faction, artifact or person for it; use only names already in this prompt or on their sheet."+(cs.agenda?" They already have a want in hand, so this one stays SILENT until it resolves \u2014 the engine files it as 'later'; do not have them speak of it yet.":" Let it show in a line of character now.")+"]";
}
// ④ the announce: the active want resolved and a silent one stepped up — the GM says so in character, once,
// so the player never hears "you never mentioned your brother before".
function buildAgendaAnnounceNote(){
  var an=worldState&&worldState.agendaAnnounce;if(!an||!an.name)return"";delete worldState.agendaAnnounce;
  return "[ENGINE NOTE \u2014 A NEW WANT STEPS UP (not a player action): with their last want fulfilled, "+an.name+" now turns to one they have carried quietly \u2014 \""+an.want+"\". This is the first time the player hears of it: have "+an.name+" say so in character, in a line or two, as something long on their mind. Do not mention this note.]";
}
// #207 ③ (the t147 comb: zero [LOCATION_HOURS:] in 148 turns — the GM never files hours unasked, exactly as
// it never filed wares before the market ask). Ask ONCE per establishment: the party stands at a sub-location
// of a SIZED settlement whose record holds neither hours nor an honest "none". The answer is the existing
// tag, or [LOCATION_HOURS:none]. Combat-silent; latch worldState.hoursAsk={node,turn}.
function buildHoursNote(){
  if(!worldState||worldState.combat||typeof memory==="undefined"||!memory||!memory.map||!worldState.world||!worldState.world.location||!worldState.world.sublocation)return"";
  var wkey=worldState.world.location;if(typeof locResolve==="function")wkey=locResolve(wkey);var wnode=memory.map.nodes[wkey];if(!wnode||!wnode.size)return"";
  var key=(typeof currentNodeKey==="function")?currentNodeKey():null;if(!key)return"";if(typeof locResolve==="function")key=locResolve(key);
  var node=memory.map.nodes[key];if(!node||node.hours||node.hoursNone)return"";
  var ha=worldState.hoursAsk;if(ha&&ha.node===key)return"";
  worldState.hoursAsk={node:key,turn:worldState.turn};
  var label=(typeof locDisplayLeaf==="function")?locDisplayLeaf(key):key;
  return "[ENGINE NOTE \u2014 HOURS (not a player action): "+label+" is new to the record. If it is an establishment that keeps hours (a shop, a temple, a gate, a tavern, an office), file them ONCE this response: [LOCATION_HOURS:open-close|note] \u2014 whole hours 0-24, overnight ranges like 20-4 are fine. If it never closes, or is not that kind of place, reply [LOCATION_HOURS:none]. The clock then says OPEN or CLOSED on every later visit; do not mention this note.]";
}
/* #481 B4 (owner ruling 2026-09-29): the keeper ask. A SHOP (isShopNode) with no keeper of record asks the GM, once per shop,
   to name who runs it; the answer is the engine-only [SHOP_KEEPER:] taught here. No answer leaves the shop on the old
   stale-tolerant trade rule. Combat-silent; keeperAsk.nodes retains every asked canonical shop. */
function buildKeeperNote(){
  if(!worldState||worldState.combat||typeof memory==="undefined"||!memory||!memory.map||!worldState.world||!worldState.world.sublocation)return "";
  var key=(typeof currentNodeKey==="function")?currentNodeKey():null;if(!key)return "";if(typeof locResolve==="function")key=locResolve(key);
  var node=memory.map.nodes[key];if(!node||node.keeper||typeof isShopNode!=="function"||!isShopNode(key,node))return "";
  var ka=worldState.keeperAsk,asked=(ka&&ka.nodes instanceof Array)?ka.nodes.slice():[],seen=[],i,nk;
  if(ka&&ka.node)asked.push(ka.node);/* legacy last-shop latch */
  for(i=0;i<asked.length;i++){
    if(typeof asked[i]!=="string")continue;
    nk=(typeof locResolve==="function")?locResolve(asked[i]):asked[i];
    if(memory.map.nodes[nk]&&isShopNode(nk,memory.map.nodes[nk])&&seen.indexOf(nk)<0)seen.push(nk);
  }
  worldState.keeperAsk={nodes:seen};/* bounded by retained canonical shops, never by visits */
  if(seen.indexOf(key)>=0)return "";
  seen.push(key);
  var label=(typeof locDisplayLeaf==="function")?locDisplayLeaf(key):key;
  return "[ENGINE NOTE \u2014 SHOP KEEPER (not a player action): "+label+" has no keeper on record. When this response shows who runs it \u2014 behind the counter, at the forge, pouring \u2014 file it ONCE: [SHOP_KEEPER:<their exact roster name>], a living resident, never someone invented for it. A shop's keeper counts at its counter while it is open. If nobody runs it yet, file nothing.]";
}
function buildSoundscapeNote(){
  if(!worldState||worldState.combat||!worldState.world||!worldState.world.location)return "";
  var key=locResolve(currentNodeKey()),node=memory.map&&memory.map.nodes[key];if(!node)return "";
  var current=audioCurrentScene();
  if(audioNodeProfile(node)||(!node.soundscape&&current.campaignKind==="village"&&(current.exterior||current.common)))return "";
  var visit=String(node.visits||0)+"/"+audioNodeStamp(node),ask=worldState.audioAsk;
  if(ask&&ask.node===key&&ask.visit===visit)return "";
  worldState.audioAsk={node:key,visit:visit};
  return "[ENGINE NOTE - SOUNDSCAPE (not a player action): classify the place where THIS response actually ends, using only its established player-perceivable surroundings. Emit [SOUNDSCAPE:explicit final place name|enclosure=open;setting=wilderness;biome=temperate;quiet=normal;allows=birds,insects,wind;forbid=none]. Values, these exact words only: "+audioFieldTeaching()+". A room inside a building (a taproom, a shop, a house) is enclosure=sealed;setting=interior, wherever the building stands. allows/forbid are comma lists of "+AUDIO_CONTENTS.join(",")+", or none. Allow only sounds supported by the public scene, never hidden actors, future events or generic genre expectations. Use unspecified/none when unsure. Do not describe a sound just to satisfy this request. This is cosmetic metadata, never new canon; do not mention this note.]";
}
// #408 ② (owner rulings 2026-09-14): the LAYOUT ask — the #207 ③ hours-ask pattern. Fires ONCE at a village HOUSE
// (a node with an owner) whose record holds no layout; anywhere else only when armLayoutAsk(key) armed it (Table
// Talk's "no floor plan is recorded" offers that click). The note is the ONLY place the GM learns the LAYOUT syntax
// (engine-only tier) and the room operand of LOCATION_ITEM. Combat-silent; latch worldState.layoutAsk={node,turn};
// the arm (worldState.layoutAskArmed) is consumed on firing.
function buildLayoutNote(){
  if(!worldState||worldState.combat||typeof memory==="undefined"||!memory||!memory.map||!worldState.world||!worldState.world.location)return"";
  var key=(typeof currentNodeKey==="function")?currentNodeKey():null;if(!key)return"";if(typeof locResolve==="function")key=locResolve(key);
  var node=memory.map.nodes[key];if(!node||node.layout)return"";
  var armed=worldState.layoutAskArmed===key;
  var house=!!(node.owner&&typeof kindDef==="function"&&kindDef().stashQuantities);
  if(!armed&&!house)return"";
  var la=worldState.layoutAsk;if(la&&la.node===key&&!armed)return"";
  if(armed)delete worldState.layoutAskArmed;
  worldState.layoutAsk={node:key,turn:worldState.turn};
  var label=(typeof locDisplayLeaf==="function")?locDisplayLeaf(key):key;
  return "[ENGINE NOTE — LAYOUT (not a player action): "+label+" has no floor plan on record. File its ROOM GRAPH once this response, as it stands in the story so far: [LAYOUT:room|size|features|opens onto; room|size|features|opens onto; ...] — one entry per room: its name, a size word (tiny/small/medium/large), its fixed features in a few words, and the rooms it opens onto, comma-separated, with 'outside' for a door to the open air. No coordinates; every connection must name a listed room or 'outside'; a one-room place is one entry. This becomes canon and is served back every turn: never narrate a room or a door it does not hold. From then on an item set down in a room is tagged [LOCATION_ITEM:name|placed|"+label+"|<room>, <spot>] with the item's own name unchanged. Do not mention this note.]";
}
// #301: the DENOUEMENT — the campaign's closing chapter, asked of the GM when the fourth death lands or the
// player walks onward. Drawn from what the campaign actually recorded; written in the campaign's voice.
var DENOUEMENT_SYS="You are the Game Master closing a FINISHED campaign. Write its denouement: prose only, no tags, no headings, no discussion of these instructions, 300-500 words. Honour every recorded fact below; invent nothing that contradicts them; leave the unfinished threads unfinished, named. End on the world going on without the hero. Close with one short paragraph naming what the tale changed in the hero, or refused to change — drawn ONLY from the DEFINING MOMENTS and the hero's recorded trait, flaw and motivation below; where the sheet records none, name what the moments show, and invent no failing the record never played. Write the narration in the second person, addressing the hero as you/your, never as the hero speaking I. The campaign VOICE decides the register, including game words and modern idiom when that voice calls for them. After the prose, write one hidden line: RECORD: <one complete third-person sentence naming the hero, at most 240 characters, recording what the ending established>. The RECORD line is bookkeeping, not part of the narration.";
// #325: the spine's own ending — the hero LIVES. Same denouement, a different last line.
var DENOUEMENT_SYS_TOLD="You are the Game Master closing a FINISHED campaign whose authored tale has been told to its last act. Write its denouement: prose only, no tags, no headings, no discussion of these instructions, 300-500 words. Honour every recorded fact below; invent nothing that contradicts them; leave the unfinished threads unfinished, named. The hero lives: end on the hero and the world they made, the story's threads at rest. Close with one short paragraph naming what the tale changed in the hero, or refused to change — drawn ONLY from the DEFINING MOMENTS and the hero's recorded trait, flaw and motivation below; where the sheet records none, name what the moments show, and invent no failing the record never played. Write the narration in the second person, addressing the hero as you/your, never as the hero speaking I. The campaign VOICE decides the register, including game words and modern idiom when that voice calls for them. After the prose, write one hidden line: RECORD: <one complete third-person sentence naming the hero, at most 240 characters, recording what the ending established>. The RECORD line is bookkeeping, not part of the narration.";
function denouementSys(){return (worldState&&worldState.ended&&worldState.ended.spine)?DENOUEMENT_SYS_TOLD:DENOUEMENT_SYS;}
function buildDenouementPrompt(){
  healEndingMoments(worldState,memory);
  var c=worldState.character,lines=[],i;
  lines.push("CAMPAIGN: "+(worldState.campName||"")+" — hero "+c.name+", "+c.cls+" level "+c.level+".");
  /* #394: the hero's own sheet reaches the ending (companions already had theirs, #367). The Long Walk t146: no
     trait, flaw or motivation on file and the closing verdict was told to name what the tale "refused to change" —
     the model invented "catastrophic vanity", and #367 then filed it as a defining moment. The record, or nothing. */
  var _hb=[];if(c.trait)_hb.push("trait: "+c.trait);if(c.flaw)_hb.push("flaw: "+c.flaw);if(c.motivation)_hb.push("motivation: "+c.motivation);
  lines.push("HERO: "+c.name+" — "+(_hb.length?_hb.join("; "):"the sheet records no trait, flaw or motivation; judge the hero only by the DEFINING MOMENTS below"));
  var eras=memory.eras||[];if(eras.length){lines.push("ERAS (oldest first):");for(i=0;i<eras.length;i++)lines.push("- "+(eras[i].summary||""));}
  var ch=memory.chapters||[];if(ch.length){lines.push("CHAPTERS (oldest first):");for(i=0;i<ch.length;i++)lines.push("- t"+ch[i].turn+": "+ch[i].summary);}
  var qk=Object.keys(memory.quests||{});if(qk.length){lines.push("QUESTS:");for(i=0;i<qk.length;i++){var q=memory.quests[qk[i]];lines.push("- "+qk[i]+" — "+(q.status||"")+(q.desc?": "+q.desc:""));}}
  var live=worldState.questLog||[];if(live.length){lines.push("UNFINISHED:");for(i=0;i<live.length;i++)lines.push("- "+live[i].title+" ("+live[i].status+")");}
  var cm=c.coreMemories||[];if(cm.length){lines.push("DEFINING MOMENTS:");for(i=0;i<cm.length;i++)lines.push("- t"+cm[i].turn+": "+cm[i].text);}
  /* #367: the party and the unfired promises reach the last page. Both blocks are ""-clean for a partyless,
     schedule-less save, so every legacy prompt stays byte-identical. */
  var cb=buildDenouementCompanions();if(cb)lines.push(cb);
  var pb=buildDenouementPending();if(pb)lines.push(pb);
  var d=worldState.deaths||[];if(d.length||worldState.ended){lines.push("DEATHS:");for(i=0;i<d.length;i++)lines.push("- t"+d[i].turn+": "+(d[i].cause||"slain"));if(worldState.ended)lines.push("- t"+worldState.ended.turn+": "+(worldState.ended.cause||"slain")+" — the last.");}
  var paId=worldState.proseAuthor!=null?worldState.proseAuthor:(typeof proseAuthor!=="undefined"?proseAuthor:""),pa=(typeof AUTHORS!=="undefined"&&paId)?AUTHORS.filter(function(a){return a.id===paId;})[0]:null;
  lines.push("VOICE: "+((pa&&pa.vc)||"Write clean, readable prose."));
  lines.push("Write the denouement now.");
  return lines.join("\n");
}
/* #386/#370 ask channel (owner 2026-09-24, after the save scan: zero initiative and zero growth filings across seven
   campaigns — both tags were taught only by the standing doc, marked RARE, and nothing ever asked at a moment; whispers,
   which ride an ask with a cadence, fire everywhere). ONE note, the whisper shape: every COMPANION_INITIATIVE_EVERY turns
   outside combat, when a companion with a flaw is at the player's side and no unbidden act is on the cadence line, it
   names each flaw and asks whether what is in front of the party would move ONE of them — to act unbidden (initiative)
   or, rarer, against the flaw at a defining moment (growth). "Nothing" is a full answer. Latch: worldState.impulseAsk. */
function buildCompanionImpulseNote(){
  if(!worldState||worldState.combat||!(worldState.npcs instanceof Array))return "";
  var every=(typeof COMPANION_INITIATIVE_EVERY==="number")?COMPANION_INITIATIVE_EVERY:12,ia=worldState.impulseAsk;
  if(ia&&typeof ia.turn==="number"&&worldState.turn-ia.turn<every)return "";
  if(typeof companionInitiativeRecent==="function"&&companionInitiativeRecent())return "";/* a recent act already rides the cadence line: not again this soon */
  var flawed=[],i;
  for(i=0;i<worldState.npcs.length;i++){var n=worldState.npcs[i],cs=n&&n.charSheet;
    if(!n||!n.partyMember||n.dead||!cs||!cs.flaw)continue;
    if(cs.splitLoc&&cs.splitLoc.location)continue;/* elsewhere — not at the player's side */
    flawed.push(n.name+": \""+String(cs.flaw).slice(0,140)+"\"");}
  if(!flawed.length)return "";
  worldState.impulseAsk={turn:worldState.turn};
  return "[ENGINE NOTE — COMPANION IMPULSE (not a player action): set what is in front of the party right now against each companion's flaw — "+flawed.join("; ")+". If ONE of them would be moved by their flaw to act unbidden — pocket what glitters, freeze before the priest, blurt the truth — let them, once, this turn: in the open, with a filed [DICE:] roll and a consequence on THEIR sheet, and record it with [COMPANION_INITIATIVE:Name|what they did]. Rarer still: if this is the defining moment where one of them acts AGAINST their flaw, on screen and unasked, record it with [COMPANION_GROWTH:Name|the flaw as written|what replaced it]. Usually neither fits — then do nothing and emit nothing; the flaw is a person, not a tic. At most one companion, never a stranger.]";
}
// #386: the cadence line — one recent unbidden act keeps the next one off the table for a while.
function buildCompanionInitiativeLine(){var r=(typeof companionInitiativeRecent==="function")?companionInitiativeRecent():null;if(!r)return"";return "COMPANION INITIATIVE (recent): "+r.name+" acted on their own at t"+r.turn+" — "+r.what+". No companion acts unbidden again this soon; let that one play out.\n";}
// #367: living party members — relationship to the hero (both W7 axes), authored motivation, open want.
// #371: the stake clause, "" while the switch is off so the prompt stays byte-identical to the pre-#371 line.
// #750: while THE PLAYER ROLLS the clause is asked for as the tag's LAST field (the roll modal shows it before the die);
// the GM-rolls wording is byte-identical to #371's.
/* #767: a roll the player's own action needs carries no narration (helpers.js ▸ NOTHING HAPPENS BEFORE THE DICE). */
var CHECK_NO_NARRATION=" When the PLAYER'S OWN action needs the roll (an attack, an attempt), the response is the [CHECK:] tag and nothing else: no narration, no dialogue, no scenery \u2014 nothing has happened yet, and the player is shown nothing until the dice land. Narrate the attempt and its outcome together in your reply to the roll. Only a saving throw the world forces on the hero (a trap, a foe's spell) is led by the prose that causes it, stopped at the instant before the outcome.";
function diceStakeText(){return (typeof diceStakeClause!=="undefined"&&diceStakeClause)?" Before any roll,"+((typeof playerRollsDice!=="undefined"&&playerRollsDice)?" name what failure would cost as the LAST field of the tag \u2014 [CHECK:Pick the lock|+4|DC 15|a snapped pick and the guard's attention] \u2014 one short clause of what the hero can see is at risk, never a hidden consequence: the player reads it before they roll, so do not say it in the prose as well.":" say in one clause what failure would cost.")+" If nothing is genuinely at risk, do not roll: narrate the competence and file no dice.":"";}
// B45 (owner ruling 2026-10-18): the FLOOR under the #371 license. Two sentries died in prose with no roll and no
// fight (Ammut t21, v1.1275) because nothing defined "at risk", and the next turn the GM said in prose that no roll
// was needed. Permanent and OUTSIDE the stake switch (the switch is taste; the floor is not); it reads AFTER the
// clause so the license comes first and its bound second. The verb follows the dice contract: the GM rolls, or the
// player does and the GM stops at [CHECK:]. The fight opens before a stealth kill so [ENEMY_SLAIN:] has a tracker to
// land in (#9) — it auto-closes when every foe is down.
function diceFloorText(playerRolls){return " ALWAYS AT RISK, however skilled the hero: an attack on a foe, a contested act against someone who could notice, and any attempt whose failure costs blood \u2014 "+(playerRolls?"stop at [CHECK:] for them":"roll them")+", and open the fight with [COMBAT_START:] before the first blow lands, a silent one included. An ability whose canon makes a strike automatic covers only the ONE strike the player names it for; every other attack, the next one included, is at risk. Whether a roll was needed is bookkeeping: never say it in the story.";}/* B47: the one-strike bound — Sure Shot's silence became the next shot's precedent at Frizwick t38 */
function buildDenouementCompanions(){
  if(!worldState||!worldState.npcs||!worldState.npcs.length||typeof livingPartyCompanions!=="function")return"";
  var party=livingPartyCompanions(),c=worldState.character,rows=(typeof relationshipRows==="function"&&c)?relationshipRows(c,null):[],L=[],i,j;
  for(i=0;i<party.length;i++){var p=party[i],cs=p.charSheet||{},bond="",dyn="";
    for(j=0;j<rows.length;j++){if(rows[j]&&rows[j].entity&&rows[j].entity.toLowerCase()===String(p.name).toLowerCase()){bond=rows[j].bond||"";dyn=rows[j].dynamic||"";break;}}
    var bits=[],_ml=(typeof motivationSettledLine==="function")?motivationSettledLine(cs):"";if(bond)bits.push("to the hero: "+bond+(dyn?" ("+dyn+")":""));if(cs.motivation)bits.push("driven by: "+cs.motivation);else if(_ml)bits.push("purpose settled ("+_ml+")");/* #437 */if(cs.agenda&&cs.agenda.want)bits.push("still wants: "+cs.agenda.want);
    L.push("- "+p.name+(bits.length?" — "+bits.join("; "):""));}
  return L.length?"COMPANIONS (alive at the end — the hero's people; their unfinished wants stay unfinished, named):\n"+L.join("\n"):"";
}
// #367: schedules due past the last played minute are promises the story made and never kept.
function buildDenouementPending(){
  if(typeof schedulePending!=="function")return"";var p=schedulePending(),L=[],i;if(!p.length)return"";
  for(i=0;i<p.length;i++)L.push("- "+p[i].label+(typeof fmtGap==="function"&&typeof clockNow==="function"?" (was due "+fmtGap(p[i].dueMin-clockNow())+")":""));
  return "PENDING (promised, never arrived — name them as unresolved, do not resolve them):\n"+L.join("\n");
}
// #304 C: the turn's exact {stable, volatile} as sent — the suggestion call seconds later must send the
// same bytes in the same blocks for the volatile breakpoint to hit. Module-local; a fresh turn overwrites it.
var _lastTurnSys=null;
function lastTurnSysCapture(sys){_lastTurnSys={stable:sys.stable,volatile:sys.volatile,at:Date.now(),turn:(worldState&&worldState.turn)||0,campId:(worldState&&worldState.campId)||null};}
/* audit B13: the capture is CAMPAIGN-scoped — nothing in production ever cleared it (lastTurnSysClear had test callers only),
   so a load, new game or import inside the 5-minute window could replay another campaign's volatile half. */
function lastTurnSys(){if(_lastTurnSys&&worldState&&(_lastTurnSys.campId||null)!==(worldState.campId||null))return null;return _lastTurnSys;}
function lastTurnSysClear(){_lastTurnSys=null;}
// #308 ①: the MONTAGE contract — one shot when the player takes the montage button.
function buildMontageNote(){
  var r=worldState&&worldState.montagePing;if(!r)return"";delete worldState.montagePing;
  return "[ENGINE NOTE — MONTAGE (not a player action): the player asked to skip ahead. Write ONE paragraph that compresses the stretch to come: hours pass, the routine work gets done, at most two or three summarized checks ([SKILL_SUCCESS:] as earned), and the passage LANDS at the next real decision — a person arriving, a discovery, a fork in the road — where you stop and hand the choice back. Advance the clock honestly with [TIME_ADVANCE:] for the hours skipped. No new named NPCs, no combat, no travel to another world location inside the montage.]";
}
// #308 ②: the WRAP-UP contract — Car Mode's "wrap up": land the scene at a hook within two responses.
function buildWrapUpNote(){
  var r=worldState&&worldState.wrapUpPing;if(!r)return"";delete worldState.wrapUpPing;
  return "[ENGINE NOTE — WRAP UP (not a player action): the player is about to stop for now. Within two responses, bring the scene to a natural stopping point — finish the fight if one is open, close the conversation, and END on a hook: a clear choice for next time, stated plainly in the last sentence. Do not start anything new that cannot be left.]";
}
// #305: the wildcard's reward — one shot, armed when the player sends the reckless button's text.
function buildRecklessNote(){
  var r=worldState&&worldState.recklessPing;if(!r)return"";delete worldState.recklessPing;
  return "[ENGINE NOTE — RECKLESSNESS CHOSEN (not a player action): the player took the wildcard and is doing something reckless on purpose. REWARD the choice: let it work spectacularly or fail spectacularly — never mundanely, never punished for the choosing. Big consequences, new stakes, a door opened that caution would have kept shut.]";
}
// #355: the REGISTER census + note. registerFile runs on the cleaned narration after every turn
// (observeDriftAxes); a hit files the record ring (capped, save-round-trips like diceLog) and arms
// registerPing. The note fires ONCE on the next turn, naming the word — silent in combat (the fight
// outranks a style correction; the record still files). Latch declared in NOTE_LATCH_FIELDS.
function registerFile(clean,turn){
  if(!worldState||typeof registerScan!=="function")return [];
  var hits=(typeof registerScanProse==="function"&&typeof recordCanonNames==="function")?registerScanProse(clean,recordCanonNames()):registerScan(clean);/* #481 C9: a canonical name ("Ledger Memory") is no slip — C7's one mask */if(!hits.length)return hits;
  if(!(worldState.registerSlips instanceof Array))worldState.registerSlips=[];
  var i;for(i=0;i<hits.length;i++)worldState.registerSlips.push({turn:turn,word:hits[i]});
  while(worldState.registerSlips.length>REGISTER_LOG_MAX)worldState.registerSlips.shift();
  worldState.registerPing={words:hits,turn:turn};
  return hits;
}
function buildRegisterNote(){
  var p=worldState&&worldState.registerPing;if(!p)return"";
  if(worldState.combat)return"";/* silent in combat — the latch waits */
  delete worldState.registerPing;
  var w=(p.words||[]).map(function(x){return "'"+x+"'";}).join(", ");
  return "[ENGINE NOTE \u2014 REGISTER (not a player action): the last narration used "+w+". This game's fiction is never clerical \u2014 no ledgers, invoices, paperwork, bookkeeping or accountants as image, metaphor or plot device. Debts here are blood, oaths, hunger and memory. Do not repeat the word and do not build on the image; say what the thing IS.]\n";
}
// #786: the NAME-NOT-GIVEN note. namesObserve (npc-names.js) arms namePing when a reply's narration or buttons used the
// name of a character the story has not given the hero. One shot, on the next turn, in combat too (the field case was a
// fight); a name given since the slip is dropped. Latch declared in NOTE_LATCH_FIELDS.
function buildNameSlipNote(){
  var p=worldState&&worldState.namePing;if(!p)return"";
  delete worldState.namePing;
  var parts=[],i,s,n;
  for(i=0;i<(p.slips||[]).length;i++){s=p.slips[i];n=(typeof wsNpcByName==="function")?wsNpcByName(s.name):null;
    if(!n||(typeof npcNameKnown==="function"&&npcNameKnown(n)))continue;
    parts.push(s.name+" (you wrote '"+s.word+"'"+(n.seenAs?"; write: "+nameSeenPhrase(n.seenAs):"; no description on record")+")");}
  if(!parts.length)return"";
  return "[ENGINE NOTE - NAME NOT YET GIVEN (not a player action): your last response called a character by a name the story has never given the hero: "+parts.join("; ")+". The engine knows the name; the hero does not. In narration and in the suggested actions write what the hero sees until the story gives the name: have it said aloud in quoted dialogue, or emit [NPC_NAMED:Name] if the hero has truly learned it another way. Where no description is on record, emit [NPC_SEEN_AS:Name|a few words for what the hero sees]. Tags keep the real name. Never mention this note.]\n";
}
// #806 (step 4): the MAP CORRECTION note. moduleMapSlipsFile (module-map-play.js) arms mapSlipPing when the GM's tag stated
// another direction than the module's map has for a declared thing; the map's direction was filed and nothing moved. One
// shot, on the next turn; silent in combat, where the latch waits. The words are moduleMapSlipNoteText (module-map-block.js).
function buildMapSlipNote(){
  var p=worldState&&worldState.mapSlipPing;if(!p)return"";
  if(worldState.combat)return"";/* silent in combat - the latch waits */
  delete worldState.mapSlipPing;
  return (typeof moduleMapSlipNoteText==="function")?moduleMapSlipNoteText(p):"";
}
// #344: the SUGGEST-miss note. generateActions arms suggestMissPing when the in-band setting is on and the
// GM's response arrived without [SUGGEST:] (the v1.288 second call then ran as the honest floor). The next
// turn carries a one-line ask beside the model's own recent output — the "new channel" lesson: sonnet-5
// wrote every other tag on 0/50 turns and never this one while the ask lived only in the tag doc.
// #391: the player backed out of a named roll (the #371 stake made the choice real — owner, The Long Walk t131:
// "a risk has been announced, but there doesn't seem to be a way to back out"). One-shot, fires in combat too
// (a check can be a combat check): the GM must narrate the hold-back from the player's next action and never
// roll or resolve the withdrawn check itself. Armed by reconsiderPendingCheck (game.js), delivered once.
function buildCheckWithdrawnNote(){
  var p=worldState&&worldState.checkWithdrawnPing;if(!p||!p.label)return"";
  delete worldState.checkWithdrawnPing;
  return "[ENGINE NOTE \u2014 CHECK WITHDRAWN (not a player action): the player declined the "+p.label+(p.dc!=null?" (DC "+p.dc+")":"")+" after the stake was named \u2014 the attempt was NOT made and no die was rolled. Narrate what they do instead from their action below; never roll or resolve that check for them, and never treat the hold-back as a failure.]\n";
}
// B47 (2026-10-20, Frizwick t36–t38): the roll floor held — the GM stopped at [CHECK:Ranged attack] — and the player answered
// it by typing "sure shot him". The check lapsed silently (#329), the GM read the silence as "ability named, no die" and
// resolved the NEXT, ordinary shot the same way. One-shot on checkAnsweredPing (armed by checkLapseToAction, helpers.js, from
// sendAction BEFORE the notes are built, so it rides the very prompt that carries the answering action): an automatic ability
// covers exactly the one strike it was named for; an abandoned attempt is narrated with no roll; an attempt still made leaves
// the check standing. Fires in combat (a check can be a combat check); early in the order so the three-note cap never drops it.
function buildCheckAnsweredNote(){
  var p=worldState&&worldState.checkAnsweredPing;if(!p||!p.label)return"";
  delete worldState.checkAnsweredPing;
  return "[ENGINE NOTE \u2014 CHECK ANSWERED BY AN ACTION (not a player action): you asked for "+p.label+(p.dc!=null?" (DC "+p.dc+")":"")+" and the player answered with the action below instead of rolling. If that action names an ability on their sheet whose canon makes THIS strike automatic, resolve exactly that one strike without a die and say nothing of it \u2014 the license ends with that strike: the next attack, in this response or any later one, is at risk again and stops at [CHECK:]. If the action abandons the attempt, narrate what they do instead, no roll. If it still makes the attempt, the check stands: re-emit it and END the response there. Open the fight with [COMBAT_START:] before any blow lands.]\n";
}
function buildSuggestMissNote(){
  var p=worldState&&worldState.suggestMissPing;if(!p)return"";
  if(typeof suggestInband!=="undefined"&&!suggestInband){delete worldState.suggestMissPing;return"";}
  delete worldState.suggestMissPing;
  return "[ENGINE NOTE \u2014 SUGGESTED ACTIONS MISSING (not a player action): your last response ended without the [SUGGEST:a|b|c] tag, so the player's buttons had to be generated separately. END this response, and every narrative response, with [SUGGEST:action one|action two|action three] \u2014 exactly three short actions \u2014 after the prose and every other tag.]\n";
}
// #300: the DOWNED note — fires EVERY turn while the hero is at 0 HP, combat included (this is the fight),
// no latch (worldState.downed is state, cleared by the resolution). Names who can intervene; escalates
// on the last turn before the engine rules the death.
function buildDownedNote(){
  var d=worldState&&worldState.downed;if(!d||worldState.deathPending)return"";
  var c=worldState.character,who=(typeof presentCompanions==="function")?presentCompanions().map(function(n){return n.name;}):[],turns=d.turns||0,last=turns>=DOWNED_MAX_TURNS-1;
  return "[ENGINE NOTE — PLAYER DOWNED (not a player action): "+c.name+" is at 0 HP — DOWN, not dead. The engine has taken the wheel: the player may only STRUGGLE or YIELD this turn. "+(who.length?"Present and able to intervene: "+who.join(", ")+". ":"No companion is present to intervene. ")+(last?"Resolve it in THIS response — ":"Resolve it within two responses — ")+"capture, rescue, a companion's intervention, or a stranger's mercy — and mark the outcome [DOWNED_RESOLVED:captured|why] / [DOWNED_RESOLVED:rescued|why] / [DOWNED_RESOLVED:intervened|why], healing with [HP:+N] as the story allows; the engine files the scar. If the story truly kills them, [DOWNED_RESOLVED:dead|how]. Left unresolved for "+DOWNED_MAX_TURNS+" turns, the engine rules a death itself.]";
}
// #300: the waking note — one shot after a respawn: the camp is the truth, the dead branch never happened.
function buildRespawnNote(){
  var r=worldState&&worldState.respawnNote;if(!r)return"";delete worldState.respawnNote;
  return "[ENGINE NOTE — THE PLAYER WOKE AT CAMP (not a player action): "+worldState.character.name+" died ("+(r.cause||"slain")+") and has been carried back to "+r.camp+", as of turn "+r.campTurn+". Everything after that camp DID NOT HAPPEN in this world — the memory blocks above are the truth; never reference the dead branch. Narrate the waking now: the camp, the body whole, the weight of what was lost (respawn "+r.respawn+" of "+RESPAWNS_PER_CAMPAIGN+")."+(r.gift?" Death walked them back and answered one question on the way — that answer is now CANON, already filed as lore: \""+r.gift+"\". The player REMEMBERS it; the world must honour it.":"")+" Never mention the engine or a checkpoint.]";
}
// #301: the DEATH SCENE block — volatile, "" outside the scene, injected right before STYLE so Death's
// voice sits above the prose voice. Carries the answer rules the GM must honour.
function buildDeathSceneBlock(){
  var ds=worldState&&worldState.deathScene;if(!ds)return"";
  var c=worldState.character;
  return "DEATH SCENE (engine-authored, walk "+ds.walk+" of "+RESPAWNS_PER_CAMPAIGN+"): "+c.name+" has died ("+(ds.cause||"slain")+"). "+DEATH_VOICE+" The world is paused; no NPC acts, no clock moves, no tags but the ones the engine asks for. "
    +(ds.stage==="arrive"||(ds.arrivalOwed&&ds.stage==="question")/* audit 2026-11-19, C16: the stage has already left "arrive" when the arrival's own prompt is built — the line could never be sent. It rides the arrival that is still owed, and only before the question is spent */?"Death has just arrived to walk "+c.name+" back to the last camp or onward. ":"")
    +"The player has ONE question on the walk. Death answers only from what this world already contains — filed lore, the map, what NPCs know, the campaign's premise — and NEVER spends the skeleton's unrevealed turning points or an NPC's secret before its reveal (a kind in-character refusal instead). A question about fate gets the gentle no: that chapter is yet to be written. Whatever Death answers becomes CANON the GM must honour ever after. "
    +(ds.stage==="choose"?"The question is spent. Death waits for the choice: back to camp, or onward. ":"")
    +"\n\n";
}
// #301: the ONE question — fires once, on the first player turn inside the scene, whatever it says.
// Latch: worldState.deathScene.stage (declared as deathScene; a dead call restores the stage).
function buildDeathSceneNote(){
  var ds=worldState&&worldState.deathScene;if(!ds||ds.stage!=="question")return"";
  ds.stage="answer";ds.askedTurn=worldState.turn;
  return "[ENGINE NOTE — DEATH'S QUESTION (not a player action): the player's message above IS the question — whatever it says, however it is phrased (asking to save the question for later IS the question, and the answer is no). Death answers ONCE, in voice, from what this world already contains — filed lore, the map, what NPCs know, the premise. NEVER spend an unrevealed turning point of the campaign skeleton or an NPC's secret before its reveal: refuse kindly, in character. A question about the player's own fate gets the gentle no — that chapter of their fate is yet to be written. The answer is MANDATORY CANON: emit [DEATH_ANSWER:one or two sentences of the fact as Death states it] so the engine can carry it back to camp; if Death refuses, emit [DEATH_ANSWER:none]. Then Death offers the choice again: back to camp, or onward. No other tags.]";
}
function buildLocationDescNudge(){
  if(!worldState||worldState.combat||typeof memory==="undefined"||!memory||!memory.map)return"";
  var key=currentNodeKey();if(!key)return"";
  key=locResolve(key);/* #156B */
  var node=memory.map.nodes[key];
  if(!node||node.description)return"";
  if(node.firstVisit>=worldState.turn)return"";
  var st=worldState.locDescNudged||(worldState.locDescNudged=keyedDict());
  if(st[key]!=null&&worldState.turn-st[key]<LOC_DESC_NUDGE_COOLDOWN)return"";
  st[key]=worldState.turn;
  var nm=worldState.world.sublocation||worldState.world.location;
  return"[ENGINE NOTE: The current location '"+nm+"' has NO permanent description on file. In THIS response emit [LOCATION_DESC:<1-2 sentences>] fixing its PHYSICAL facts — layout, exits, and countable furnishings (beds, chairs, windows, doors) — exactly as the place exists in the story RIGHT NOW. The engine serves it back on every visit and it cannot be rewritten later, so record facts, not mood.]";
}
// #133 (t1431/B21 field finding — stale splits poison strict geography indefinitely): a
// charSheet.splitLoc is cleared ONLY by [PARTY_SPLIT:Name|rejoin], and the GM never volunteers
// resolution tags (the #29/#20/#129 channel failure, third instance — fix the class). Frizwick's
// sea-cave split survived ≥166 turns, so SPLIT THREADS asserted "she is elsewhere / cannot
// assist" every turn against a narrative that had her in the room — the standing ammunition
// under B21's confabulation and the multiplying-beds drift. Teeth: aged splits (past
// SPLIT_AUDIT_TURNS; LEGACY-unstamped = infinitely old, the #46 precedent) get ONE audit note
// listing every aged member (condition-audit style — heals a multi-split save in one turn) with
// a NEUTRAL fork: rejoin or re-affirm, story decides. The B21 lesson is load-bearing in the
// wording: the record must never command the narrative ("do not narrate them as absent merely
// because this record says so"). Audited-stamp on fire (the buildConditionAudit precedent);
// #228 (f32 comment repair 2026-08-29): an IDENTICAL re-affirm is a NO-OP — split turn and the
// .audited cooldown SURVIVE (the audited stamp set at note-fire time is the cooldown); only a
// REAL change (location/sublocation) mints a fresh splitLoc, and a legacy unstamped record heals.
// The old "the reset is the write" claim is the superseded pre-#228 contract — never restore it.
function buildSplitAudit(){
  if(!worldState||worldState.combat)return"";
  if(typeof partySplitMembers!=="function")return"";
  var splits=partySplitMembers(),due=[],i;
  for(i=0;i<splits.length;i++){
    var sl=splits[i].charSheet.splitLoc;
    var age=(sl.turn==null)?Infinity:worldState.turn-sl.turn;
    /* #133b: a world-location-only match (split at "Magnimar" while the party is IN Magnimar —
       the live Daeris/Morwen shape) waives the age gate: near-certain staleness, but a
       granularity gap the engine can't resolve alone (she may truly be elsewhere in the city),
       so it goes to the GM immediately rather than auto-rejoining. Exact node matches never
       reach here — the applyMuts tail folds those back deterministically. #189c DELIBERATELY
       extends the waiver's reliance to SUBLOCATION-BEARING same-world splits: the write boundary
       normalizes "Magnimar (Wyla's shop)" to location+sublocation precisely so this waiver audits
       it IMMEDIATELY (the t2097 camera-omission split, contract-pinned) — apparent precision can
       be confabulated cover for forgetting a companion, so shape alone never skips the ask
       (joint-review f33's !sublocation gate was REFUTED 2026-08-29: it would revert that catch). */
    var sameWorld=locSame(sl.location,worldState.world.location);/* #156B */
    if(age<SPLIT_AUDIT_TURNS&&!sameWorld)continue;
    if(sl.audited!=null&&worldState.turn-sl.audited<SPLIT_AUDIT_TURNS)continue;
    due.push(splits[i]);
  }
  if(!due.length)return"";
  var lines=[];
  for(i=0;i<due.length;i++){
    var d=due[i],dl=d.charSheet.splitLoc;
    dl.audited=worldState.turn;
    lines.push("— "+d.name+": recorded as SPLIT OFF at "+dl.location+(dl.sublocation?" ("+dl.sublocation+")":"")+(dl.turn!=null?" since turn "+dl.turn:" since before the record began"));
  }
  return"[ENGINE NOTE — SPLIT AUDIT: the party record still lists the member(s) below as split off on their own thread:\n"+lines.join("\n")+"\nFor EACH: if the story has them WITH the party right now, emit [PARTY_SPLIT:"+due[0].name+"|rejoin] (one per member, their own name); if they are genuinely still apart, re-affirm the split by re-emitting [PARTY_SPLIT:<Name>|<Location>|<Sublocation>] — include the SUBLOCATION when the story knows it (e.g. [PARTY_SPLIT:Frizwick|Sandpoint|The Rusty Dragon]), so the record is as precise as the fiction; re-affirming resets this check. Decide from the STORY: do not narrate them as absent merely because this record says so.]";
}
// #164 (the Frizwick t1658 class): the co-location fold (#133b, tag_table applyMuts tail) flips
// membership in DATA; this is its NARRATIVE half. Without it the member silently materializes in
// the party block — the engine rejoined Frizwick at the town gates while the fiction still had
// her at the Rusty Dragon, and the party then walked TOWARD a member the prompt said was beside
// them. One-shot; combat-silent WITHOUT consuming (deadStatusNudge discipline); stale stamps
// (the scene moved on) discard silently. The fold stays GM-reversible with existing vocabulary:
// re-emitting [PARTY_SPLIT:] re-splits.
// #309: the SHELF-PING frame — one shot, N-turn shelf, consumed on fire, expired silently. Five
// builders shared this body byte-for-byte; they now share the frame and keep their own text.
// `del` reproduces each original's exact latch disposal (delete vs null) so #151 snapshots and the
// existing tests see identical state. Registered under their original names and positions.
function shelfPing(field,shelf,o){
  var f=function(){
    var p=worldState[field];
    if(!p)return"";
    if(o.combatSilent&&worldState.combat)return"";
    if(!p._noteDeferred&&worldState.turn-p.turn>shelf){if(o.del)delete worldState[field];else worldState[field]=null;return"";}
    if(o.del)delete worldState[field];else worldState[field]=null;
    return o.text(p);
  };
  f._noteName=o.name;f._noteShape="transient";f._noteShelfField=field;return f;
}
// #309: the ONE-SHOT-PING frame — combat-silent WITHOUT consuming, pure one-shot (scalar or queue),
// optional moot check. Six builders at api.js:1240-1268 shared this body; same discipline as above.
function oneShotPing(field,o){
  var f=function(){
    if(!worldState||worldState.combat)return"";
    var q=worldState[field];
    if(!q)return"";
    if(o.queue){if(!q.length)return"";var h=q.shift();if(!q.length)delete worldState[field];return o.text(h);}
    if(o.moot&&o.moot(q)){delete worldState[field];return"";}
    delete worldState[field];
    return o.text(q);
  };
  f._noteName=o.name;f._noteShape="one-shot-ask";return f;
}
function noteBuilderName(fn){return (fn&&(fn._noteName||fn.name))||"";}
var buildReunionNote=shelfPing("pendingReunion",3,{name:"buildReunionNote",combatSilent:true,del:true,text:function(p){
  var one=p.names.length===1;
  return"[ENGINE NOTE — REUNION (not a player action): "+p.names.join(", ")+" rejoined the party this turn — "+(one?"their":"each")+" split thread ended at the party's own location ("+p.node+"). The story has NOT yet shown this: acknowledge the reunion in your narration now (a greeting, falling back into step, whatever fits the scene). If the story actually has "+(one?"them":"any of them")+" elsewhere, re-emit [PARTY_SPLIT:<Name>|<Location>|<Sublocation>] instead and they stay split.]";
}});
// #137 (the t1467 phantom-presence collapse — DOC/Research/OffTheRails_fable.html + _sol.html): the
// INVERSE of buildSplitAudit above. That audit can only police records that EXIST; when a
// narrated stay-behind never earns a [PARTY_SPLIT:] (or the tag died to the pre-v1.550 purge),
// every presence reader defaults the member to co-located and the GM eventually materializes
// them (Daeris, t1463). This is the deterministic sweep: every PRESENCE_AUDIT_TURNS, list the
// members the record holds WITH the party and demand confirmation-or-tag. Engine detects, GM
// decides — never auto-place from prose. Silent in combat WITHOUT consuming (the deadStatusNudge
// discipline); split members are deliberately absent (buildSplitAudit owns them).
function buildPresenceAudit(){
  if(worldState.combat)return"";
  if(typeof livingPartyCompanions!=="function")return"";
  var last=worldState.lastPresenceAudit||0;
  if(worldState.turn-last<PRESENCE_AUDIT_TURNS)return"";
  var withParty=[],all=livingPartyCompanions(),i;
  /* audit B10: a companion the reunion note is folding back THIS turn is not audited the same turn — two adjacent notes
     asked opposite things about one subject (acknowledge the reunion / consider re-splitting them). */
  var _reun=(worldState.pendingReunion&&worldState.pendingReunion.turn===worldState.turn&&worldState.pendingReunion.names)||[];
  for(i=0;i<all.length;i++){if(_reun.indexOf(all[i].name)>=0)continue;if(!(all[i].charSheet&&all[i].charSheet.splitLoc&&all[i].charSheet.splitLoc.location))withParty.push(all[i].name);}
  if(!withParty.length)return"";
  worldState.lastPresenceAudit=worldState.turn;
  return"[ENGINE NOTE — PRESENCE CHECK (not a player action): the tracker records these party members as WITH the player in the current scene: "+withParty.join(", ")+". For EACH one who is NOT physically present where you are narrating (stayed behind, waiting elsewhere, separated for any reason), emit [PARTY_SPLIT:Name|Location] or [PARTY_SPLIT:Name|Location|Sublocation] NOW — the record cannot heal itself, and an unrecorded separation eventually makes the engine assert their presence until the story breaks. If everyone listed is genuinely present, emit [NO_CHANGE].]";
}
// #140③ (user go 2026-08-07): the deity-drift nudge — a divine-class character whose ACTUAL
// alignment has walked off their god's grid. State-based with a cooldown (the #29 lesson:
// event-based teeth rot), judged ONLY against DEITY_MAP's own grid — a custom/homebrew deity
// has no grid and is never judged. Descriptive and reversible: the GM decides whether the god
// has noticed (an omen, a chill in granted power, a dream) — or has not, YET; never a silent
// mechanical revocation. Covers the player and divine companions alike.
function buildDeityDriftNudge(){
  if(worldState.combat||typeof DEITY_MAP==="undefined")return"";
  var latch=worldState.deityDriftNudged||{};
  function check(sheet,who){
    if(!sheet||!sheet.deity||!sheet.cls||!DEITY_MAP[sheet.cls])return null;
    var al=sheet.actualAlignment||sheet.statedAlignment;
    if(!al)return null;
    var grid=DEITY_MAP[sheet.cls],mine=[],k,known=false;
    for(k in grid){if(grid[k]===sheet.deity){known=true;if(k===al)return null;mine.push(k);}}
    if(!known)return null;/* custom deity — no grid to judge */
    if(latch[who]&&worldState.turn-latch[who]<DEITY_DRIFT_COOLDOWN)return null;
    return {who:who,deity:sheet.deity,al:al,favors:mine};
  }
  var hit=check(worldState.character,worldState.character.name);
  if(!hit&&typeof livingPartyCompanions==="function"){
    var comps=livingPartyCompanions(),ci;
    for(ci=0;ci<comps.length&&!hit;ci++)hit=check(comps[ci].charSheet,comps[ci].name);
  }
  if(!hit)return"";
  if(!worldState.deityDriftNudged)worldState.deityDriftNudged=keyedDict();
  worldState.deityDriftNudged[hit.who]=worldState.turn;
  return"[ENGINE NOTE — DEITY DRIFT (not a player action): "+hit.who+" now walks "+hit.al+", while their deity "+hit.deity+" favors "+hit.favors.join(" / ")+". Decide from the story whether the god has noticed: an omen, a cooling in granted power, a pointed dream — or no reaction YET if the story hasn't earned one. Never silently revoke abilities; if the rift ever becomes canon, show it in the fiction first.]";
}
// #196 (v1.663): the 0-HP observer — the gpt-5.6-luna sweep arm ran Korrag at 0/14 HP from t18
// to t50 (sprints, grapples, a fresh boss fight) and nothing anywhere escalated: the sheet said
// HP: 0/14 on 32 consecutive prompts and the GM never processed the zero. W4 observer doctrine:
// one candidate record per axis (worldState.hpZero={since,notedTurn}), combat-aware (a live fight
// is the GM's own dramatic beat — the SINCE stamp still accrues so post-combat duration is
// honest), one-shot with a cooldown re-fire while ignored, GM-decides — the note never mutates
// state, and healing (hp>0) clears the record entirely.
function buildHpZeroNudge(){
  var c=worldState.character;
  if(!c||c.hp!==0){if(worldState.hpZero)delete worldState.hpZero;return"";}
  if(!worldState.hpZero)worldState.hpZero={since:worldState.turn};
  if(worldState.combat)return"";
  var z=worldState.hpZero,dur=worldState.turn-z.since;
  if(dur<HP_ZERO_NOTE_TURNS)return"";
  if(z.notedTurn!=null&&worldState.turn-z.notedTurn<HP_ZERO_NOTE_COOLDOWN)return"";
  z.notedTurn=worldState.turn;
  return"[ENGINE NOTE — PLAYER AT ZERO HP (not a player action): "+(c.name||"the player")+" has been at 0 of "+c.maxHp+" HP for "+dur+" turns, and the story keeps treating them as hale. Zero HP is death's door, not a scratch. THIS response, resolve it in the fiction: let the wounds finally drop them (collapse, capture, a rescue), bring aid or healing into the scene and emit the matching [HP:+N], or give them a real rest ([REST:long], with the [HP:+N] the recovery earns). If the fiction truly justifies them still standing, show that cost visibly — do not narrate another turn of vigorous action over a 0 HP sheet.]";
}
// #199 (v1.667): the off-stage-principals nudge — the GPT-ladder sweeps' shared finding: both
// OpenAI arms tracked the skeleton's STRUCTURE (their quests were the blueprint's own arc titles)
// while dropping its PROPER NOUNS — Valerius unnamed across 100 combined turns, the eight seeded
// bench NPCs replaced by invented casts — and nothing anywhere escalated. Two limbs, both
// deterministic: ① seeded bench records untouched by play (the #143 introduction signal family);
// ② premise principals extracted from the skeleton's OWN authored text (capitalized names
// occurring >=2x MID-CLAUSE — an occurrence counts only when the preceding non-space char is a
// lowercase letter or comma, which drops sentence-start verbs like "Survive"/"Uncover" that act
// goals open with) that were never registered at all. GM-decides, capped per principal — two
// ignored asks read as a deliberate off-screen ruling and the name is never raised again.
function _principalNamesFromSkeleton(){
  var sk=worldState.skeleton;if(!sk)return [];
  var parts=[sk.premise||""],i,j;
  var acts=sk.acts||[];
  for(i=0;i<acts.length;i++){var a=acts[i];parts.push(a.title||"",a.goal||"",a.turningPoint||"");
    var arcs=a.arcs||[];for(j=0;j<arcs.length;j++)parts.push(arcs[j].title||"",arcs[j].goal||"",arcs[j].turningPoint||"");}
  var s=parts.join(" ");
  /* An occurrence counts only when the whole PRECEDING WORD is lowercase (optionally comma-
     tipped): "master, Valerius" and "of Valerius's" qualify; sentence/goal openers ("Survive
     being…") don't, and neither does a capitalized neighbor — which drops title chains ("The
     Heart of Blight") and counts only the FIRST word of a multi-word proper name. lastIndex is
     rewound past the pre-token so chained capitalized words can serve as the next pre-token. */
  var counts=keyedDict(),m,re=/([A-Za-z]+,?)\s+([A-Z][a-z]{3,}(?:'s)?)/g;
  while((m=re.exec(s))){
    re.lastIndex=m.index+m[1].length+1;
    if(!/^[a-z]+,?$/.test(m[1]))continue;
    var w=m[2].replace(/'s$/,"");
    counts[w]=(counts[w]||0)+1;
  }
  var ex={};
  function exWords(str){var ws=String(str||"").split(/[^A-Za-z]+/),k;for(k=0;k<ws.length;k++)if(ws[k])ex[ws[k]]=1;}
  exWords(worldState.character&&worldState.character.name);
  var ros=worldState.npcs||[];for(i=0;i<ros.length;i++)exWords(ros[i].name);
  exWords(worldState.world&&worldState.world.location);
  exWords(worldState.world&&worldState.world.region);
  if(typeof memory!=="undefined"&&memory&&memory.map&&memory.map.nodes){var nk;for(nk in memory.map.nodes)exWords(nk);}
  var out=[],k2;
  for(k2 in counts)if(counts[k2]>=2&&!ex[k2])out.push(k2);
  return out.sort();
}
function buildPrincipalStageNudge(){
  if(worldState.combat)return"";
  if(!worldState.skeleton)return"";
  var t=worldState.turn||0;
  if(t<PRINCIPAL_STAGE_TURNS)return"";
  var latch=worldState.principalNudged||{};
  var missing=[],i;
  var ros=worldState.npcs||[];
  // limb ② FIRST: premise principals never registered at all — the campaign's central names
  // (its Valerius) must never lose the note's 4-name cap to a full bench of minor seeded NPCs.
  var prem=_principalNamesFromSkeleton(),j;
  for(j=0;j<prem.length;j++){var nm=prem[j];
    var canon=(typeof resolveNpcName==="function")?resolveNpcName(nm):nm;
    var onRoster=false,k;for(k=0;k<ros.length;k++)if(ros[k].name===canon){onRoster=true;break;}
    if(!onRoster&&!(typeof memory!=="undefined"&&memory&&memory.npcs&&memory.npcs[canon]))missing.push(nm);
  }
  // limb ①: the seeded bench — roster records play never touched (the #143 signal family)
  for(i=0;i<ros.length;i++){var n=ros[i];
    if(n.partyMember||n.dead||n.introduced||n.met>0)continue;
    if(n.status||(n.statusTurn||0)>0)continue; /* any play-time status write = staged */
    var mem=(typeof memory!=="undefined"&&memory&&memory.npcs&&memory.npcs[n.name])||{};
    if(mem.firstEncounter||mem.lastSeenAt||mem.lastMentioned)continue;
    missing.push(n.name);
  }
  if(!missing.length)return"";
  var due=[],rec;
  for(i=0;i<missing.length&&due.length<4;i++){rec=latch[missing[i]];
    if(rec&&(rec.n>=PRINCIPAL_NUDGE_MAX||t-rec.t<PRINCIPAL_NUDGE_COOLDOWN))continue;
    due.push(missing[i]);}
  if(!due.length)return"";
  if(!worldState.principalNudged)worldState.principalNudged=keyedDict();
  for(i=0;i<due.length;i++){rec=worldState.principalNudged[due[i]]||{n:0,t:0};rec.n++;rec.t=t;worldState.principalNudged[due[i]]=rec;}
  return"[ENGINE NOTE — CAMPAIGN PRINCIPALS OFF-STAGE (not a player action): this campaign's authored cast includes "+due.join(", ")+" — none of these has appeared on the record after "+t+" turns. The blueprint's named characters are canon: work them on stage, into rumor, or into consequence BY NAME as the story allows, or keep them deliberately off-screen for now — but never silently replace them with invented substitutes. If one has already appeared in the story, register them with [NPC:name|status|relation] in THIS response.]";
}
// #142: the reconcile-skip heal note — the demand half of skip-and-demand (Direction-1 of the
// adversarial review: skip-and-warn would turn the forgotten-rest morning-after into a stuck
// clock; this note bounds that failure to one turn). One shot, 2-turn shelf.
var buildReconcileSkipNudge=shelfPing("reconcileSkip",2,{name:"buildReconcileSkipNudge",combatSilent:false,del:false,text:function(s){
  return"[ENGINE NOTE — CLOCK LABEL MISMATCH (not a player action): you declared the time as '"+s.label+"', "+(s.sameDay?"which is "+Math.round(s.delta/60)+"h ahead on the same day with no [TIME_ADVANCE:] — the clock was NOT advanced":"but that phase already passed this day — the clock was NOT advanced ("+Math.round(s.delta/60)+"h would have jumped to tomorrow)")+". Resolve it now: if a night's sleep genuinely passed, emit [REST:long]; if days passed, emit [TIME_ADVANCE:Nd]; if it is actually still the same day, re-declare the correct time of day with [TIME:...]. Never restate elapsed totals yourself — the engine does all arithmetic.]";
}});
// #137 fast path: commitGmTurn arms worldState.presencePing when the RAW response narrated a
// stay-behind (detectStayBehind, helpers.js) with no [PARTY_SPLIT:] in the same response. One
// shot, 2-turn shelf life (the recentSwitch pattern) — consumed on fire, expired silently.
var buildStayBehindNudge=shelfPing("presencePing",2,{name:"buildStayBehindNudge",combatSilent:false,del:false,text:function(p){
  return"[ENGINE NOTE — SEPARATION UNRECORDED (not a player action): your recent narration described "+p.name+" staying behind or separating from the party, but no [PARTY_SPLIT:] was recorded — the engine still treats them as present in every scene. If they truly separated, emit [PARTY_SPLIT:"+p.name+"|Location] (add |Sublocation if known) NOW; if they are actually with the party, emit [NO_CHANGE] and keep narrating them present.]";
}});
// #189ⓑ: the item-attribution nudge — GM-decides, never rewrites prose. One shot, 2-turn shelf.
var buildItemMisNudge=shelfPing("itemMisPing",2,{name:"buildItemMisNudge",combatSilent:true,del:false,text:function(p){/* combat-silent WITHOUT consuming (deadStatusNudge discipline) */
  return"[ENGINE NOTE — ITEM ATTRIBUTION (not a player action): your narration placed '"+p.item+"' with "+p.wrong+", but the sheets record it ONLY in "+p.owner+"'s inventory. If "+p.wrong+" genuinely has it now, record the transfer with the item tags (a loss on "+p.owner+"'s side and a gain on "+p.wrong+"'s — COMPANION_ forms for party members); if it was a slip of the pen, simply let later narration keep the item with "+p.owner+". Never restate this note in prose.]";
}});
// #189ⓐ: the player-declared separation nudge — buildStayBehindNudge's player-input twin.
// One shot, 2-turn shelf (the recentSwitch pattern) — consumed on fire, expired silently.
// names may be empty: a nameless subgroup directive ("you two stay") leaves WHO to the GM.
var buildPlayerSplitNudge=shelfPing("playerSplitPing",2,{name:"buildPlayerSplitNudge",combatSilent:false,del:false,text:function(p){
  var who=(p.names&&p.names.length)?p.names.join(", "):"part of the party";
  return"[ENGINE NOTE — PLAYER-DECLARED SEPARATION UNRECORDED (not a player action): the player's own instruction had "+who+" staying behind or splitting off, but no [PARTY_SPLIT:] was recorded — the engine still treats everyone as present in every scene. Decide from the STORY: if a subgroup truly separated, emit [PARTY_SPLIT:<Name>|<Location>|<Sublocation>] NOW for EACH member who is elsewhere; if the group actually stayed together, emit [NO_CHANGE] and keep narrating them present.]";
}});
// #129: the escalation half of the schedule teeth (expiry lives in clock.js scheduleSweepExpired).
// The HAPPENING NOW line in buildClockBlock is a mid-prompt instruction, and the field showed the
// GM ignoring it indefinitely — the same channel failure as the #20 quest teeth, so the same fix:
// once an event has sat unresolved past SCHEDULE_ESCALATE_MIN, this note rides the user-message
// engine-note channel demanding narration + [SCHEDULE_RESOLVED:]. One note per turn (the stalest);
// silent in combat so a fight is never derailed.
function buildScheduleEscalation(){
  if(!worldState||worldState.combat)return"";
  if(typeof scheduleDue!=="function")return"";
  // B21: expire-before-escalate — an entry already past SCHEDULE_EXPIRE_MIN belongs to the sweep
  // (next applyMuts tail), never to a narrate-the-consequence command. Without this guard, the
  // teeth's first run on an old save handed the GM a command to narrate a ~1,100-turn-stale tide
  // deadline, and it confabulated a present party member trapped there (Runelords t1410).
  var due=scheduleDue(),pick=null,i;
  for(i=0;i<due.length;i++){
    if(due[i].elapsed>=SCHEDULE_ESCALATE_MIN&&due[i].elapsed<=SCHEDULE_EXPIRE_MIN&&(!pick||due[i].elapsed>pick.elapsed))pick=due[i];
  }
  if(!pick)return"";
  var ago=fmtGap(pick.elapsed).replace(/^in /,"");
  return"[ENGINE NOTE: Scheduled event '"+pick.label+"' came due "+ago+" ago and is still unresolved. In THIS response narrate its consequence — after this long it has already happened, so treat it as something the world did while the party was busy — then emit [SCHEDULE_RESOLVED:"+pick.label+"]. If events have made it moot, emit [SCHEDULE_CANCEL:"+pick.label+"] instead. Unresolved events are auto-retired "+(SCHEDULE_EXPIRE_MIN/MIN_PER_DAY)+" in-game days after coming due.]";
}
// #648 (owner 2026-10-19): Ammut's Seventy-Two Shapes went unfiled by gemini-3.8-flash at Frizwick t50 — the GM narrated
// the shift and emitted no [COMPANION_CONDITION:], the miss the #644 row predicted ("an engine note is the next channel").
// The engine cannot see an ability being used (no use tag), so this ask is EVENT-TRIGGERED, never standing: a standing
// note would spend one of the three delivery slots every turn of a Rogue's campaign. It fires when the player's action or
// the last narration names a present character's lasting self ability (lastingAbilityNamed, helpers.js) while no condition
// on that sheet names it, spells out the exact tag — the bible's duration, the cause by name (the #644 merge keys on it) —
// and offers [NO_CHANGE]; one ask per character+ability per ABILITY_ASK_COOLDOWN turns (worldState.abilityAsk, declared in
// NOTE_LATCH_FIELDS so a dead provider call restores it; a key is pruned once it outlives two cooldowns).
function buildLastingAbilityNote(){
  if(!worldState||!worldState.character)return "";
  var act=(typeof lastAction==="string")?lastAction:"",last="",i,j;
  var sl=(typeof sessionLog!=="undefined"&&sessionLog)?sessionLog:[];
  for(i=sl.length-1;i>=0;i--){if(sl[i]&&sl[i].role==="assistant"&&!sl[i].bk){last=String(sl[i].content||"");break;}}
  var text=act+"\n"+last;if(!text.trim())return "";
  var sheets=[{who:worldState.character.name||"the player",sheet:worldState.character,hero:true}],_laPc=presentCompanions();
  for(i=0;i<_laPc.length;i++)sheets.push({who:_laPc[i].name,sheet:_laPc[i].charSheet,hero:false});
  var asks=worldState.abilityAsk||{},cands=[],anyNamed=false;
  for(i=0;i<sheets.length;i++){var la=lastingAbilitiesOnSheet(sheets[i].sheet),who=sheets[i].who,named=!sheets[i].hero&&lastingAbilityWhoNamed(text,who);
    for(j=0;j<la.length;j++){var nm=la[j].nm,dur=la[j].dur,key=who+"|"+nm.toLowerCase();
      if(asks[key]!=null&&worldState.turn-asks[key]<ABILITY_ASK_COOLDOWN)continue;
      if(conditionStandsFor(sheets[i].sheet,nm))continue;
      if(!lastingAbilityNamed(text,nm,sheets[i].hero?null:who))continue;
      if(named)anyNamed=true;
      cands.push({key:key,named:named,line:sheets[i].hero
        ?"- "+who+" (the player) — "+nm+" ("+dur+"): [CONDITION:"+nm+"|"+dur+"|their own "+nm+"]; when it ends, [CONDITION_REMOVED:"+nm+"]"
        :"- "+who+" — "+nm+" ("+dur+"): [COMPANION_CONDITION:"+who+"|"+nm+"|"+dur+"|their own "+nm+"]; when it ends, [COMPANION_CONDITION_REMOVED:"+who+"|"+nm+"]"});}}
  /* when the text names a companion, the ask is theirs alone — two Rogues with Seventy-Two Shapes do not both get asked
     for "Ammut, use your seventy-two shapes"; the unnamed keep their latch unspent for their own turn */
  var lines=[],stamp=[];for(i=0;i<cands.length&&lines.length<LASTING_ABILITY_NOTE_CAP;i++){if(anyNamed&&!cands[i].named)continue;lines.push(cands[i].line);stamp.push(cands[i].key);}
  if(!lines.length)return "";
  var k;for(k in asks)if(Object.prototype.hasOwnProperty.call(asks,k)&&worldState.turn-asks[k]>=ABILITY_ASK_COOLDOWN*2)delete asks[k];
  for(i=0;i<stamp.length;i++)asks[stamp[i]]=worldState.turn;
  worldState.abilityAsk=asks;
  return "[ENGINE NOTE — LASTING ABILITY (not a player action): a lasting ability was just named and sits under no condition on its sheet. If this response puts it on, or it is already in force, file it NOW with the tag below — once; if it is not in force, emit [NO_CHANGE].\n"+lines.join("\n")+"]";
}
// #46 audit teeth (v1.255): the standing "emit REMOVED now" instruction on the sheets is
// passive and got ignored (the Daeris test); this is the POINTED version — same engine-detects/
// GM-decides shape as buildQuestEscalation, its own function so condition issues stay traceable
// (user call 2026-07-10: no function pollution). Fires when any party condition has sat for
// CONDITION_AUDIT_TURNS+ (unstamped legacy conditions count as infinitely old), at most once
// per CONDITION_AUDIT_COOLDOWN turns (worldState.lastConditionAudit, written on fire).
function buildConditionAudit(){
  if(!worldState||!worldState.character)return"";
  var lines=[],due=false,expired=false;
  function scan(who,list,companion){
    var i;for(i=0;i<(list||[]).length;i++){var cd=list[i];if(!cd||typeof cd!=="object")continue;/* P8 */
      var age=cd.turn?(worldState.turn-cd.turn):null;
      var exp=(cd.until!=null&&cd.until<=worldState.turn);/* v1.257: a scheduled expiry (parsed from "N turns/rounds") */
      if(exp)expired=true;
      if(age===null||age>=CONDITION_AUDIT_TURNS)due=true;
      lines.push("- "+who+": "+cd.name+(cd.duration?" ("+cd.duration+")":"")+(exp?" — its DECLARED DURATION HAS NOW ELAPSED (due t"+cd.until+")":(age===null?" — long-standing, onset unknown":" — since t"+cd.turn+", "+age+" turns ago"))+(companion?" [companion — use COMPANION_CONDITION_REMOVED:"+who+"|"+cd.name+"]":" [player — use CONDITION_REMOVED:"+cd.name+"]"));
    }
  }
  scan(worldState.character.name,worldState.character.conditions,false);
  var i,_caParty=livingPartyCompanions();/* #6: shared party scan */
  for(i=0;i<_caParty.length;i++)scan(_caParty[i].name,_caParty[i].charSheet.conditions,true);
  if(!lines.length)return"";
  // Expiry audits are APPOINTMENTS: they fire through combat (a 3-round stun ending mid-fight is
  // the whole point) and through the cooldown. Staleness audits keep the original gates.
  if(!expired){
    if(worldState.combat)return"";/* mid-fight conditions are ACTIVE business, not staleness */
    if(worldState.turn-(worldState.lastConditionAudit||0)<CONDITION_AUDIT_COOLDOWN)return"";
    if(!due)return"";
  }
  // Consume fired appointments — one audit per declaration; if the GM keeps the condition,
  // staleness governs from here (no every-turn re-fire on a reaffirmed condition).
  function consume(list){var j;for(j=0;j<(list||[]).length;j++){if(list[j].until!=null&&list[j].until<=worldState.turn)delete list[j].until;}}
  consume(worldState.character.conditions);
  var _ccParty=partyCompanionsWithSheets(true);/* DELIBERATE (user ruling 2026-07-16): appointment-consume is hygiene, not a benefit — clearing a dead companion's stale expiry stamps is inert (the audit SCAN already excludes dead) */
  for(i=0;i<_ccParty.length;i++)consume(_ccParty[i].charSheet.conditions);
  worldState.lastConditionAudit=worldState.turn;
  return"[ENGINE NOTE — CONDITION AUDIT (not a player action): the tracker lists the conditions below. For EACH one, decide in THIS response: if it no longer matches the fiction, emit its REMOVED tag; if it still holds, let it visibly shape the narration.\n"+lines.join("\n")+"]";
}
// UA41: relationship reciprocity — the Morwen class (t455): the GM files player-centric
// [RELATIONSHIP:] at the moment and never the mirror [COMPANION_RELATIONSHIP:], so marriages
// sat one-directional for 150+ turns. Deterministic detect / GM decides, same shape as
// buildQuestEscalation. Backstop sizing (Playtest-2 evidence: explicit bond scenes reciprocate
// unprompted): fires ONCE per (entity, descriptor) pair, ever; silent mid-combat. The pair is
// marked consumed at BUILD time — a failed/retried turn burns the nudge; accepted for a
// backstop (the alternative couples the note builder to the parse cycle for marginal gain).
function buildReciprocityNudge(){
  if(!worldState||!worldState.character||worldState.combat)return"";
  var c=worldState.character,rl=relationshipRows(c,null),i,j;
  for(i=0;i<rl.length;i++){var r=rl[i];
    if(!r||!r.entity||!r.bond)continue;
    if(typeof WEIGHTY_REL_RE==="undefined"||!WEIGHTY_REL_RE.test(r.bond))continue;
    var cs=findCompanionChar(r.entity);if(!cs)continue;/* party members with sheets only */
    var key=r.entity+"|"+r.bond;
    if(worldState.reciprocityNudged&&worldState.reciprocityNudged[key])continue;
    var mirrored=false,cr=relationshipRows(cs,r.entity);
    for(j=0;j<cr.length;j++){if(cr[j].entity&&cr[j].entity.toLowerCase()===c.name.toLowerCase()&&cr[j].bond){mirrored=true;break;}}
    if(mirrored)continue;
    if(!worldState.reciprocityNudged)worldState.reciprocityNudged=keyedDict();
    worldState.reciprocityNudged[key]=worldState.turn;
    return "[ENGINE NOTE — RELATIONSHIP RECIPROCITY (not a player action): the player's durable bond with "+r.entity+" is \""+r.bond+"\", but "+r.entity+"'s own sheet has NO durable bond for "+c.name+". If the fiction agrees the bond is mutual, emit [COMPANION_RELATIONSHIP_BOND:"+r.entity+"|"+c.name+"|<their durable bond with "+c.name+">] in this response; if it is genuinely one-sided, leave it as is.]";
  }
  return"";
}
// UA31 (v1.287, pre-review approved): the AUDIT_PLAYTHRU desync — [ARC_COMPLETE:] fired while the
// twin quest of the same name never closed, so the arc side moved on while the quest floated open
// (and its reward never paid). When a skeleton arc is completed but a live questLog entry with a
// matching title is still open, nudge the GM to close it (or add whatever step remains). NUDGE,
// never auto-close: engine-closing a quest the GM hasn't narrated closed drops it from the journal
// mid-scene (the row's ⚠ guard). Conservative title match (exact or one-contains-the-other,
// case-insensitive — the findCompanionNpc discipline, no fuzzy scoring); one note per (arc, quest)
// pair per campaign via worldState.arcQuestNudged (the reciprocity-latch pattern); silent in combat
// WITHOUT consuming the latch (the mark only writes when a note is actually returned).
function buildArcQuestNudge(){
  if(!worldState||worldState.combat||!worldState.skeleton||!worldState.questLog)return"";
  var sk=worldState.skeleton,i,j,k;/* #11①: titleMatch hoisted to arcTitleMatch (helpers.js) */
  for(i=0;i<(sk.acts||[]).length;i++){var act=sk.acts[i];
    for(j=0;j<(act.arcs||[]).length;j++){var arc=act.arcs[j];
      if(arc.status!=="completed")continue;
      for(k=0;k<worldState.questLog.length;k++){var q=worldState.questLog[k];
        if(q.status!=="active"&&q.status!=="offered")continue;
        if(!arcTitleMatch(arc.title,q.title))continue;
        var key=arc.title+"|"+q.title;
        if(worldState.arcQuestNudged&&worldState.arcQuestNudged[key])continue;
        if(!worldState.arcQuestNudged)worldState.arcQuestNudged=keyedDict();
        worldState.arcQuestNudged[key]=worldState.turn;
        return "[ENGINE NOTE — ARC/QUEST DESYNC (not a player action): the story arc '"+arc.title+"' is marked COMPLETE, but the quest '"+q.title+"' is still open in the journal. If the fiction has finished it, emit [QUEST:"+q.title+"|completed] in this response together with its rewards ([XP:]/[GOLD:]/[ITEM_GAINED:]); if work genuinely remains, add the objective that is left via [QUEST_STEP:"+q.title+"|<objective>]. Do not silently leave it open.]";
      }
    }
  }
  return"";
}
// #23 (v1.297, user-designed): the INVERSE of buildArcQuestNudge. Where that one catches a COMPLETED
// arc whose quest is still open, this catches an ACTIVE arc whose originating same-name quest has
// ALREADY completed+archived — the t727 Runelords drift: the 'Skinsaw Man' quest closed, but the arc
// lingered and metastasized into an emergent 'Skinsaw Network' the authored spine never called for.
// SOFT nudge only, never auto-close — the user's ONE worry is a PREMATURE close, so the note offers
// both directions and explicitly forbids forcing it shut. Unlike the reciprocity/arc-quest latches
// (one shot), this RE-FIRES every ARC_DRIFT_RECHECK turns (worldState.arcDriftNudged[key]=lastTurn),
// so a "justify and forget" can't let the open arc quietly go stale 100 turns on. Skipped when a LIVE
// quest still matches the arc title (the arc is legitimately tracked, not drifting) and silent in
// combat WITHOUT resetting the timer (the mark only writes when a note is actually returned).
function buildArcDriftNudge(){
  if(!worldState||worldState.combat||!worldState.skeleton||!memory||!memory.quests)return"";
  var sk=worldState.skeleton,i,j,qk;/* #11①: titleMatch hoisted to arcTitleMatch (helpers.js) */
  var qkeys=Object.keys(memory.quests),ql=worldState.questLog||[];
  for(i=0;i<(sk.acts||[]).length;i++){var act=sk.acts[i];
    for(j=0;j<(act.arcs||[]).length;j++){var arc=act.arcs[j];
      if(arc.status!=="active")continue;
      // legit-in-progress guard: a live quest tracking this arc means it is NOT drifting
      var live=false,lk;for(lk=0;lk<ql.length;lk++){if((ql[lk].status==="active"||ql[lk].status==="offered")&&arcTitleMatch(arc.title,ql[lk].title)){live=true;break;}}
      if(live)continue;
      // the arc's first matching COMPLETED archived quest (failed/declined don't imply the arc is done)
      var mq=null;for(qk=0;qk<qkeys.length;qk++){var aq=memory.quests[qkeys[qk]];if(aq&&aq.status==="completed"&&arcTitleMatch(arc.title,aq.title||qkeys[qk])){mq=aq.title||qkeys[qk];break;}}
      /* #267 (Fable f16): the ABANDONED limb. Abandoning the quest that tracked a spine arc left
         the arc with ZERO engine pressure — this check was completed-only blind, and the staging
         nudge saw the archived record as already-tracked — so the act sat nudge-starved until the
         ARC_TURN_BUDGET pacing line. An abandoned/declined tracking quest now drives the SAME
         escalation machinery with honest wording and a third exit: the world may re-offer a fresh
         approach ([QUEST:|offered] — the player stays the gate, per the #229 design). */
      var mqAband=null,mqAbandRec=null;
      if(!mq){for(qk=0;qk<qkeys.length;qk++){var aq2=memory.quests[qkeys[qk]];if(aq2&&(aq2.status==="abandoned"||aq2.status==="declined")&&arcTitleMatch(arc.title,aq2.title||qkeys[qk])){mqAband=aq2.title||qkeys[qk];mqAbandRec=aq2;break;}}}
      if(!mq&&!mqAband)continue;
      if(mqAband){
        var keyA=arc.title+"|"+mqAband,recA=worldState.arcDriftNudged&&worldState.arcDriftNudged[keyA];
        if(typeof recA==="number")recA={t:recA,n:1};
        if(recA&&(worldState.turn-recA.t)<ARC_DRIFT_RECHECK)continue;
        if(!worldState.arcDriftNudged)worldState.arcDriftNudged=keyedDict();
        var nthA=(recA?recA.n:0)+1;
        worldState.arcDriftNudged[keyA]={t:worldState.turn,n:nthA};
        var _awA=(typeof questArchiveWording==="function")?questArchiveWording(mqAbandRec):{phrase:"was "+mqAbandRec.status};
        if(nthA>=3){
          return "[ENGINE NOTE — ARC DRIFT CHECK, FINAL (check #"+nthA+", not a player action): the arc '"+arc.title+"' is still active, but its tracking quest '"+mqAband+"' "+_awA.phrase+", and two previous checks went unanswered. You MUST answer IN THIS RESPONSE with exactly one of: [ARC_COMPLETE:"+arc.title+"] (this act's story should move on), or [ARC_CONTINUE:"+arc.title+"|one line naming the concrete work that remains]. A fresh approach may also be offered later as [QUEST:new title|offered] — the player rules on it.]";
        }
        return "[ENGINE NOTE — ARC DRIFT CHECK (not a player action): the arc '"+arc.title+"' is still active, but its tracking quest '"+mqAband+"' "+_awA.phrase+". The spine still needs an answer: emit [ARC_COMPLETE:"+arc.title+"] if this act's story should move on without it; or offer a FRESH approach to the arc's goal as [QUEST:new title|offered] (the player rules on it — never re-register the dropped quest itself); or answer [ARC_CONTINUE:"+arc.title+"|why] if the arc legitimately continues another way. (Repeats about every "+ARC_DRIFT_RECHECK+" turns; after two unanswered checks it becomes a required choice.)]";
      }
      var key=arc.title+"|"+mq,rec=worldState.arcDriftNudged&&worldState.arcDriftNudged[key];
      if(typeof rec==="number")rec={t:rec,n:1};/* pre-#127 stamp was a bare lastTurn number = one check already sent */
      if(rec&&(worldState.turn-rec.t)<ARC_DRIFT_RECHECK)continue;/* still inside the recheck window */
      if(!worldState.arcDriftNudged)worldState.arcDriftNudged=keyedDict();
      var nth=(rec?rec.n:0)+1;
      worldState.arcDriftNudged[key]={t:worldState.turn,n:nth};
      // #127-①: the soft note alone had no teeth — the GM can "justify and forget" forever (the
      // prompt-channel lesson). After two unanswered checks the note becomes a forced fork: one
      // of the two tags, THIS response. Still never auto-closed (the premature-close worry
      // stands); [ARC_CONTINUE:] is the sanctioned "it really is still open" answer and resets
      // the escalation.
      if(nth>=3){
        return "[ENGINE NOTE — ARC DRIFT CHECK, FINAL (check #"+nth+", not a player action): the arc '"+arc.title+"' is still active, but its originating quest '"+mq+"' completed long ago, and two previous checks went unanswered. You MUST answer IN THIS RESPONSE with exactly one of: [ARC_COMPLETE:"+arc.title+"] (the story is finished — grant its reward in the same response), or [ARC_CONTINUE:"+arc.title+"|one line naming the concrete work that remains]. Do not leave this check unanswered again.]";
      }
      return "[ENGINE NOTE — ARC DRIFT CHECK (not a player action): the arc '"+arc.title+"' is still active, but its originating quest '"+mq+"' has already been completed. If this arc's story is genuinely finished, emit [ARC_COMPLETE:"+arc.title+"] with its reward. If real work legitimately remains, that is fine — do NOT force it closed: answer [ARC_CONTINUE:"+arc.title+"|why] to confirm it, and keep it converging toward the arc's objective"+(arc.objective?" ('"+arc.objective+"')":"")+" instead of sprawling into new open-ended threads. (Repeats about every "+ARC_DRIFT_RECHECK+" turns; after two unanswered checks it becomes a required choice.)]";
    }
  }
  return earlySolutionNote(sk,memory.quests);
}
// #127-②: quest pressure through the FRONT door. When an arc is ACTIVE but the story has never
// staged it — no live/offered quest matches its title AND no archived quest does (an archived
// match means it already ran; that aftermath is buildArcDriftNudge's case) — the GM is told to
// surface it in-fiction and register it as a [QUEST:|offered]. Field evidence (t1385 live save,
// 2026-08-02): Act 2's three parallel arcs sat active 507 turns with no matching quest ever
// offered — the player literally never heard of Jorgenfist; the only "quest pressure" was
// skeleton content leaking through companion dialogue and suggestion buttons. Re-fires every
// ARC_DRIFT_RECHECK turns while the arc stays unstaged (a one-shot would just rot silently —
// the #29 lesson); one arc per turn (first unstaged wins); silent in combat WITHOUT burning the
// window (the stamp only writes when a note is returned).
function buildArcStagingNudge(){
  if(!worldState||worldState.combat||!worldState.skeleton)return"";
  var sk=worldState.skeleton,ql=worldState.questLog||[],i,j,k;
  var qkeys=Object.keys((typeof memory!=="undefined"&&memory&&memory.quests)||{});
  for(i=0;i<(sk.acts||[]).length;i++){var act=sk.acts[i];
    if(act.status!=="active")continue;
    for(j=0;j<(act.arcs||[]).length;j++){var arc=act.arcs[j];
      if(arc.status!=="active")continue;
      var tracked=false;
      for(k=0;k<ql.length;k++){if((ql[k].status==="active"||ql[k].status==="offered")&&arcTitleMatch(arc.title,ql[k].title)){tracked=true;break;}}
      if(!tracked)for(k=0;k<qkeys.length;k++){var aq=memory.quests[qkeys[k]];if(aq&&arcTitleMatch(arc.title,aq.title||qkeys[k])){tracked=true;break;}}
      if(tracked)continue;
      if(qkeys.length&&earlySolutionNote(sk,memory.quests,true)===arc.title)continue;
      var last=worldState.arcStaged&&worldState.arcStaged[arc.title];
      if(last!=null&&(worldState.turn-last)<ARC_DRIFT_RECHECK)continue;
      if(!worldState.arcStaged)worldState.arcStaged=keyedDict();
      worldState.arcStaged[arc.title]=worldState.turn;
      return "[ENGINE NOTE — STAGE THIS ARC (not a player action): the arc '"+arc.title+"'"+(arc.objective?" ('"+arc.objective+"')":"")+" is ACTIVE, but the story has never introduced it — the player has no way to know it exists. Over the next few turns, surface it IN-FICTION through the world: a rumor, a messenger, a discovery, a consequence, whatever fits the current scene — never an exposition dump, and never through a companion suddenly knowing things they were not there to learn. When — and ONLY when — an NPC, discovery, or event actually puts a concrete offer or goal before the player in THIS scene's prose, register it with [QUEST:<plain spoiler-free player-facing title>|offered|<desc>]. NEVER file [QUEST:|offered] preemptively as bookkeeping before the hook is narrated, and NEVER copy a blueprint act or arc title as the quest title. (Repeats about every "+ARC_DRIFT_RECHECK+" turns until a matching quest exists.)]";
    }
  }
  return"";
}
// #61: weighty-bond downgrade nudge — the [RELATIONSHIP:] upsert is last-write-wins, so a
// moment-description could silently overwrite a defining bond (t582→t727 Frizwick: "Husband —
// beloved family" → "Husband"). The write is NEVER blocked or reverted (the GM owns the fiction).
// #167: consumed-on-fire was the residual defect — at t1666 the ONE delivery landed mid-love-scene,
// the GM ignored it, and "Wife — beloved family" stayed clobbered by "Owed a favor". Now the
// pending check PERSISTS (provisional-nudge pattern): re-fires every REL_DOWNGRADE_COOLDOWN turns
// until the pair's descriptor is rewritten (resolution in stampRelationshipChanges — a weighty
// restore OR a consciously different truth both end it). After REL_DOWNGRADE_MAX deliveries the
// pointed note quiets, but the protected preimage remains in state and in the relationship block.
// The restore tag is PRE-FILLED with the old descriptor — paste-ready compliance, no placeholder.
// Silent mid-combat WITHOUT stamping a delivery.
// #309 catalog: LEGACY-SAVE-ONLY since #168 W7 — every sanctioned bond write goes through the axis
// adapter (queued, canon unchanged) or is explicit (receipted), so the armer's !_explicit && weighty→
// unweighty condition needs a write that bypasses the adapter: pre-W7 saves, sheet-editor edits, merge
// paths. Kept deliberately as that backstop; a new campaign never sees it.
function expireRelationshipDowngrades(){
  if(!worldState)return"";
  var q=worldState.relDowngrades;
  if(!q||!q.length)return"";
  var i;
  /* #181: a muted entry used to be prompt-visible FOREVER — the only exits were resolution or
     oldest-of-8 eviction (the review's lens-④ finding, the one P6 row never executed). Muted +
     REL_DOWNGRADE_EXPIRE_TURNS quiet turns → archive the full entry to memory.archive.relDowngrades
     and drop it from live state. Unmuted entries NEVER expire here (they are still being
     delivered); the sweep runs even in combat (bookkeeping, not a note). W7's staged-confirmation
     bond writes remain the structural guard for the class after protection ends. */
  for(i=q.length-1;i>=0;i--){var ex=q[i];
    if(ex.muted&&typeof ex.lastFired==="number"&&worldState.turn-ex.lastFired>=REL_DOWNGRADE_EXPIRE_TURNS){
      if(typeof memArchive==="function"){var _ar=memArchive();if(!_ar.relDowngrades)_ar.relDowngrades=[];var _cp={},_k;for(_k in ex)if(Object.prototype.hasOwnProperty.call(ex,_k))_cp[_k]=ex[_k];_cp.expiredAt=worldState.turn;_ar.relDowngrades.push(_cp);}
      q.splice(i,1);
      if(typeof console!=="undefined")console.log("[relationship] muted downgrade preimage for "+(ex.who?ex.who+"→":"")+ex.entity+" expired after "+REL_DOWNGRADE_EXPIRE_TURNS+" quiet turns — archived to memory.archive.relDowngrades (#181)");
    }}
  if(!q.length){delete worldState.relDowngrades;return"";}
}
function buildRelationshipDowngradeNudge(){
  if(!worldState)return"";
  /* audit B11: the prepare hook on this builder's NOTE_SHAPES row runs expireRelationshipDowngrades once per turn, OUTSIDE
     the latch snapshot; the in-body twin ran it a second time inside the snapshot window and is gone. */
  var q=worldState.relDowngrades,i;if(!q||!q.length)return"";
  if(worldState.combat)return"";
  var d=null;
  for(i=0;i<q.length;i++){var e=q[i];if(!e.muted&&(e.lastFired==null||worldState.turn-e.lastFired>=REL_DOWNGRADE_COOLDOWN)){d=e;break;}}
  if(!d)return"";
  d.fired=(d.fired||0)+1;d.lastFired=worldState.turn;
  if(d.fired>=REL_DOWNGRADE_MAX)d.muted=true;
  var whose=d.who?d.who+"'s":"the player's";
  var prefill=String(d.prev||"").replace(/[|\[\]]/g," ").replace(/\s+/g," ").trim();
  var tag=d.who?"[COMPANION_RELATIONSHIP_BOND:"+d.who+"|"+d.entity+"|"+prefill+"]":"[RELATIONSHIP_BOND:"+d.entity+"|"+prefill+"]";
  var dyn=d.who?"[COMPANION_RELATIONSHIP_DYNAMIC:"+d.who+"|"+d.entity+"|"+String(d.next||"").replace(/[|\[\]]/g," ")+"]":"[RELATIONSHIP_DYNAMIC:"+d.entity+"|"+String(d.next||"").replace(/[|\[\]]/g," ")+"]";
  return "[ENGINE NOTE — BOND DOWNGRADE CHECK (not a player action): "+whose+" recorded bond with "+d.entity+" was overwritten from \""+d.prev+"\" to \""+d.next+"\" before relationship axes existed. If \""+d.next+"\" was only the current dynamic, emit "+dyn+" — the engine restores the protected preimage as the bond. If the durable bond truly changed, emit the correct explicit BOND tag. To restore it, emit "+tag+". A passing moment must never replace marriage, kinship, oath, or sworn enmity.]";
}

// #168 W7: legacy tags and destructive bond changes are decisions, never last-write-wins.
// Pending records ride the save and re-fire on a cooldown until an explicit axis tag resolves
// them. Combat is silent without stamping a delivery.
function buildRelationshipAxisNudge(){
  if(!worldState||worldState.combat)return"";
  var p=worldState.relBondChanges||[],q=worldState.relAxisChoices||[],reviews=relationshipAxisReviews(),i,x;
  for(i=0;i<p.length;i++){x=p[i];if(x.lastFire==null||worldState.turn-x.lastFire>=REL_NOTE_COOLDOWN){x.lastFire=worldState.turn;var bt;if(x.pair)bt=x.who?"[COMPANION_RELATIONSHIP_PAIR_REMOVED:"+x.who+"|"+x.entity+"]":"[RELATIONSHIP_PAIR_REMOVED:"+x.entity+"]";else{bt=x.who?"[COMPANION_RELATIONSHIP_BOND:"+x.who+"|"+x.entity+"|"+x.next+"]":x.next?"[RELATIONSHIP_BOND:"+x.entity+"|"+x.next+"]":"[RELATIONSHIP_BOND_REMOVED:"+x.entity+"]";if(x.who&&!x.next)bt="[COMPANION_RELATIONSHIP_BOND_REMOVED:"+x.who+"|"+x.entity+"]";}return "[ENGINE NOTE — BOND CHANGE CONFIRMATION (not a player action): the durable bond "+(x.who?x.who+" → ":"player → ")+x.entity+" remains \""+x.prev+"\". A response proposed "+(x.pair?"removing the entire relationship pair":x.next?'replacing it with "'+x.next+'"':"removing it")+". If that durable canon change is deliberate, confirm it by emitting the exact same tag on this later response: "+bt+". Otherwise leave it unchanged; current mood, favor, friction, or warmth belongs on the DYNAMIC axis.]";}}
  for(i=0;i<q.length;i++){x=q[i];if(x.who&&!relationshipSheet(x.who))continue;if(x.lastFire!=null&&worldState.turn-x.lastFire<REL_NOTE_COOLDOWN)continue;x.lastFire=worldState.turn;var owner=x.who?x.who+" → ":"player → ",bond=x.who?"[COMPANION_RELATIONSHIP_BOND:"+x.who+"|"+x.entity+"|"+x.value+"]":"[RELATIONSHIP_BOND:"+x.entity+"|"+x.value+"]",dyn=x.who?"[COMPANION_RELATIONSHIP_DYNAMIC:"+x.who+"|"+x.entity+"|"+x.value+"]":"[RELATIONSHIP_DYNAMIC:"+x.entity+"|"+x.value+"]",pair="";if(x.kind==="legacy-remove"){bond=x.who?"[COMPANION_RELATIONSHIP_BOND_REMOVED:"+x.who+"|"+x.entity+"]":"[RELATIONSHIP_BOND_REMOVED:"+x.entity+"]";dyn=x.who?"[COMPANION_RELATIONSHIP_DYNAMIC_REMOVED:"+x.who+"|"+x.entity+"]":"[RELATIONSHIP_DYNAMIC_REMOVED:"+x.entity+"]";pair=x.who?" OR [COMPANION_RELATIONSHIP_PAIR_REMOVED:"+x.who+"|"+x.entity+"]":" OR [RELATIONSHIP_PAIR_REMOVED:"+x.entity+"]";}return "[ENGINE NOTE — RELATIONSHIP AXIS DECISION (not a player action): a legacy or conflicting relationship write for "+owner+x.entity+" could not safely choose between durable BOND and current DYNAMIC, so canon was left unchanged. Emit exactly one explicit axis tag: "+bond+" OR "+dyn+pair+". Marriage, family, oath, alliance, and nemesis belong to BOND; favors, warmth, suspicion, tension, and tonight's posture belong to DYNAMIC.]";}
  for(i=0;i<reviews.length;i++){x=reviews[i];if(x.lastFire!=null&&worldState.turn-x.lastFire<REL_NOTE_COOLDOWN)continue;if(!worldState.relAxisReviewFired)worldState.relAxisReviewFired=keyedDict();worldState.relAxisReviewFired[x.key]=worldState.turn;var rb=x.who?"[COMPANION_RELATIONSHIP_BOND:"+x.who+"|"+x.entity+"|"+x.value+"]":"[RELATIONSHIP_BOND:"+x.entity+"|"+x.value+"]",rd=x.who?"[COMPANION_RELATIONSHIP_DYNAMIC:"+x.who+"|"+x.entity+"|"+x.value+"]":"[RELATIONSHIP_DYNAMIC:"+x.entity+"|"+x.value+"]";return "[ENGINE NOTE — RELATIONSHIP AXIS DECISION (not a player action): the migrated legacy value \""+x.value+"\" for "+(x.who?x.who+" → ":"player → ")+x.entity+" is preserved provisionally as a bond but still needs classification. Confirm durable canon with "+rb+", or classify it as current posture with "+rd+". The latter moves this migrated value off the bond axis without losing it.]";}
  return"";
}
// #61: periodic relationship audit — the cadence backstop behind the per-turn injection (party
// sheets now carry Relationships lines; this catches DESCRIPTOR ROT: bonds that evolved in the
// fiction without a tag). Same engine-detects/GM-decides shape as buildConditionAudit: fires at
// most once per REL_AUDIT_TURNS (worldState.lastRelAudit, written on fire); a party join/leave
// sets worldState.relAuditDue (stampRelationshipChanges, game.js) and pulls the audit forward —
// a newcomer's bonds need filing NOW, not in 40 turns. Silent mid-combat without consuming.
function buildRelationshipAudit(){
  if(!worldState||!worldState.character||worldState.combat)return"";
  var c=worldState.character,lines=[],i,j;
  function fmt(who,sheet,owner){
    var rows=relationshipRows(sheet,owner);
    for(j=0;j<rows.length;j++){var r=rows[j];if(!r||!r.entity||!r.bond)continue;
      lines.push("- "+who+" → "+r.entity+": \""+r.bond+"\""+(r.bondTurn?" (since t"+r.bondTurn+")":" (long-standing)"));}/* #370: the dynamic VALUE never rides the durable audit (W7 contract) — the ask below teaches non-combat postures instead */
  }
  fmt(c.name,c,null);
  var _raParty=livingPartyCompanions();/* #6: shared party scan */
  for(i=0;i<_raParty.length;i++)fmt(_raParty[i].name,_raParty[i].charSheet,_raParty[i].name);
  var eventDue=!!worldState.relAuditDue;
  var timerDue=(worldState.turn-(worldState.lastRelAudit||0))>=REL_AUDIT_TURNS;
  if(!eventDue&&!timerDue)return"";
  if(!lines.length&&!eventDue){worldState.lastRelAudit=worldState.turn;return"";}/* nothing to re-ground; consume the window so the first filed bond isn't audited one turn later */
  worldState.lastRelAudit=worldState.turn;delete worldState.relAuditDue;
  return "[ENGINE NOTE — RELATIONSHIP AUDIT (not a player action): below is every durable BOND in the party"+(eventDue?"; the party's composition just changed, so re-ground them now":"")+". Each bond also carries a changeable DYNAMIC — a posture such as warming, owed a favor, wary, or tender, not only a fighting stance; if it has moved, [RELATIONSHIP_DYNAMIC:entity|posture]. For EACH: if it still matches the fiction, leave it alone. If durable canon has genuinely changed, use the explicit RELATIONSHIP_BOND tag (existing-bond changes require confirmation on a later response); if only the current posture changed, use RELATIONSHIP_DYNAMIC. Bonds clearly established but MISSING below must be filed now with the corresponding player or COMPANION tag.\n"+(lines.length?lines.join("\n"):"- (none recorded yet)")+"]";
}
// #57 leg C: fork healing — the summarize extractor may PROPOSE that two on-file NPCs are the
// same person (the t378 "Woman in Bronze"/Daeris class: zero shared name tokens, invisible to
// resolveNpcName's consolidation). The engine NEVER auto-merges (a wrong merge fuses two real
// people — UA29's E4 hazard): this note asks the GM to confirm in-fiction via the battle-tested
// [NPC_MERGE:], or stay silent. One hint per turn; once per pair EVER (worldState.mergeHintNudged,
// the reciprocity-latch pattern — a re-proposal after a GM decline is dropped at queue time);
// consumed at build time; silent mid-combat WITHOUT consuming (the queue keeps the hint). Hints
// whose pair has already been healed (merged/aliased since queueing) are discarded silently.
function buildMergeConfirmNudge(){
  if(worldState&&worldState.mergeConfirmArmed&&worldState.mergeConfirmArmed.turn<worldState.turn)delete worldState.mergeConfirmArmed;
  if(!worldState||worldState.combat)return"";
  var q=worldState.pendingMergeHints;
  if(!q||!q.length)return"";
  var h=null;
  while(q.length){var c=q.shift();
    if(resolveNpcName(c.canonical)!==resolveNpcName(c.duplicate)&&(memory.npcs[c.canonical]||wsNpcByName(c.canonical))&&(memory.npcs[c.duplicate]||wsNpcByName(c.duplicate))){h=c;break;}
  }
  if(!q.length)delete worldState.pendingMergeHints;
  if(!h)return"";
  if(!worldState.mergeHintNudged)worldState.mergeHintNudged=keyedDict();
  worldState.mergeHintNudged[h.canonical+"|"+h.duplicate]=worldState.turn;
  worldState.mergeConfirmArmed={canonical:h.canonical,duplicate:h.duplicate,turn:worldState.turn+1};
  return "[ENGINE NOTE — POSSIBLE DUPLICATE NPC (not a player action): the record suggests \""+h.canonical+"\" and \""+h.duplicate+"\" may be the SAME person. If the story has confirmed this, emit [NPC_MERGE:"+h.canonical+"|"+h.duplicate+"] in this response (and [NPC_SUPERSEDE:] for any recorded fact the reveal made outdated). If they are genuinely different people, emit nothing — this note will not repeat.]";
}
// #158: the phase-mismatch heal note — the GM-decides half of clockPhaseDetect (clock.js).
// One-shot (the queue field IS the latch, the pendingLocState pattern; rides NOTE_LATCH_FIELDS
// so the #14 suggestion build can't eat it); combat-silent WITHOUT consuming; a STALE entry
// whose clock has since come into band discards silently (the story or a later tag healed it —
// nagging now would be noise). Phrasing per the adjudicated review: the do-nothing branch is
// explicit, and "correct the prose" is banned — the player already read the scene.
/* P7: the unregistered-recurring-name note — proposal-first, twice-ignored retires forever. */
/* #469 (owner 2026-09-26): a bystander retold a party member's defining moment in the record's words (the Village lien
   line — 21 of 135 GM turns). detectMomentRetelling (helpers.js) arms motifPing from the raw reply in sendAction; this note
   is the do-not-repeat channel — the standing lesson: an instruction that loses to the GM's own recent output needs a NEW
   channel, not a stronger sentence in the moments block (which now carries the register rule too, #469 ①). Escalation:
   motifNudged[gist] counts every retelling so the second one says so; bounded by the moments served. Combat-silent. */
function buildMotifNudge(){
  if(!worldState||worldState.combat)return"";
  var q=worldState.motifPing;if(!q)return"";
  delete worldState.motifPing;
  if(!worldState.motifNudged)worldState.motifNudged=keyedDict();
  var key=String(q.gist||""),rec=worldState.motifNudged[key]||(worldState.motifNudged[key]={count:0,turn:0});
  rec.count++;rec.turn=worldState.turn;
  var nth=rec.count===2?"the second time":rec.count===3?"the third time":rec.count>3?"the "+rec.count+"th time":"";
  return "[ENGINE NOTE — RETOLD MEMORY (not a player action): last turn "+q.speaker+" retold "+q.who+"'s own memory"+(q.camp?" from "+q.camp:"")+" in the record's words (this note does not repeat them)"/* #481 C9: the gist is the nudge KEY, never quoted back */+(nth?" — "+nth+" a bystander has done so":"")+". That story is "+q.who+"'s to tell. Anyone outside the party who has heard of it knows it only as a passing handle — \"all that business\", a phrase and no more — never the record's words, its names or its particulars. Bystanders must let it rest now unless the hero raises it; if a bystander must touch it, one vague clause and on to today.]";
}
function buildRecurringNameNudge(){
  if(!worldState||worldState.combat)return"";
  var q=worldState.recurringNamePing;if(!q)return"";
  delete worldState.recurringNamePing;
  if(!worldState.recurringNameNudged)worldState.recurringNameNudged=keyedDict();
  var rec=worldState.recurringNameNudged[q.name]||(worldState.recurringNameNudged[q.name]={count:0,turn:0});
  rec.count++;rec.turn=worldState.turn;
  return "[ENGINE NOTE — UNREGISTERED RECURRING NAME (not a player action): \""+q.name+"\" has appeared in "+q.count+" recent turns but is not on the NPC roster, so no identity, pronoun, or death protection covers them. If "+q.name+" is a character the party interacts with, register them NOW with [NPC:"+q.name+"|status|relation]. If "+q.name+" is a place, thing, faction, or title, leave state unchanged and this check will stop asking. Never acknowledge this check in prose.]";
}
/* P5①: the canon-contradiction note — GM-decides, one latch, per-NPC cooldown. */
function buildCanonContradictionNudge(){
  if(!worldState||worldState.combat)return"";
  var q=worldState.canonContradiction;if(!q)return"";
  delete worldState.canonContradiction;
  if(!worldState.canonContraNudged)worldState.canonContraNudged=keyedDict();
  worldState.canonContraNudged[q.name]=worldState.turn;
  return "[ENGINE NOTE — CANON CONTRADICTION (not a player action): the roster records "+q.name+" as DEAD"+(q.deadTurn?" (t"+q.deadTurn+")":"")+", but stored knowledge asserts: \""+q.line+"\". These cannot both be current. If the death IS current canon, retire the stale claim with [NPC_SUPERSEDE:"+q.name+"|"+q.line.slice(0,80)+"|<what is true now>]. If "+q.name+" is genuinely alive through an explicit in-story revival, emit [NPC:"+q.name+"|resurrected|relation]. If both were true in sequence (an earlier report later overtaken), supersede the stale wording so it stops re-injecting. Never acknowledge this check in prose.]";
}
/* #194 L3: THE VALVE's note half — the fork-shaped one-shot that replaced the handle-ceremony
   ask for a refused NAMED death (the t1903 quarantine-loop killer, owner ruling ② 2026-08-17).
   Both branches are pre-composed tags the GM copies; silence stays the safe path (the engine
   never mints a death from an unanswered note). Capped per subject (DEATH_EVIDENCE_NOTES), then
   the standing conflict machinery (3-turn cadence → stale shelf) owns the dispute as before.
   Fires BEFORE buildIdentityConflictNudge in NOTE_BUILDERS and defers that nudge for the same
   subject this turn — one ask per refusal, never two. */
function buildDeathEvidenceNudge(){
  if(!worldState||worldState.combat)return"";
  var q=worldState.deathEvidencePing;if(!q)return"";delete worldState.deathEvidencePing;
  if(!worldState.deathEvidenceNudged)worldState.deathEvidenceNudged=keyedDict();
  var rec=worldState.deathEvidenceNudged[q.name]||(worldState.deathEvidenceNudged[q.name]={count:0,turn:0});
  if(rec.count>=DEATH_EVIDENCE_NOTES)return"";
  rec.count++;rec.turn=worldState.turn;
  var ic=worldState.identityConflicts||[],i;
  for(i=0;i<ic.length;i++)if(!ic[i].resolved&&ic[i].subject===q.name)ic[i].lastFired=worldState.turn;
  return "[ENGINE NOTE — DEATH NOT ON RECORD (not a player action): you narrated "+q.name+"'s death, but the engine has no record of them on screen, so the death and its co-emitted rewards were withheld. Decide from the STORY — two honest exits: (1) if "+q.name+" IS physically in the scene, put them on the record now — give them a line tagged [SAY:"+q.name+"] or answer a cast ask with [SCENE_CAST:] — then re-emit the death and every caused objective/reward inside one CANON_TXN with a NEW stable claim id on the NEXT response. (2) if this death happened OFF-SCREEN — reported, discovered, second-hand — emit [NPC_DEATH_REPORTED:"+q.name+"|how the party learned of it] in THIS response and the engine commits it honestly as a reported death (owed rewards then ride a new CANON_TXN). Never re-state the death bare from momentum.]";
}
/* #194 L4: the ENGINE-TIMED cast ask (ruling ④) — the GM never decides WHEN (the [SCENE_REF:]
   0-of-1,837 lesson: meta-conditional triggers starve). One builder owns ask + escalation: a
   node change or CAST_REFRESH_TURNS at one node arms the ask; [SCENE_CAST:] (incl. :none — the
   sentinel that makes NON-ANSWER measurable) satisfies it at the derivation seam; an ignored ask
   escalates ONCE to a consequence-naming compliance nudge (the H4 lever that took [SAY:] 0→39/40),
   then waits for the next trigger. Combat-silent without consuming. */
function buildSceneCastNote(){
  if(!worldState||worldState.combat)return"";
  if(!worldState.world||!worldState.world.location)return"";
  var node=(typeof currentNodeKey==="function")?currentNodeKey():worldState.world.location;
  if(typeof locResolve==="function")node=locResolve(node);
  var label=(typeof locDisplayLeaf==="function")?locDisplayLeaf(node):node;
  var ask="[ENGINE NOTE — SCENE CAST (not a player action): the record does not say who is physically present at "+label+". Emit ONE [SCENE_CAST:Name, Name] line naming every character standing where THIS reply ENDS, party members included — the people who could be spoken to or struck this instant. Do not carry names forward from the last scene out of habit, and never include someone merely discussed, expected, or remembered. If the party is alone, emit [SCENE_CAST:none] — none means the whole party is here and no one else; a companion who is elsewhere is left out of a named cast. Never acknowledge this check in prose.]";
  var ca=worldState.castAsk;
  if(!ca){worldState.castAsk={node:node,seedTurn:worldState.turn};return"";}/* first sight of a campaign SEEDS the baseline silently — the common turn stays byte-empty (B5 contract); the ask waits for a real trigger (node change / refresh) */
  var asked=ca.askedTurn!=null?ca.askedTurn:-1,answered=ca.lastAnswerTurn!=null?ca.lastAnswerTurn:-1;
  if(asked>answered&&worldState.turn>asked&&!ca.complied){
    ca.complied=true;
    return "[ENGINE NOTE — SCENE CAST NOT ANSWERED (not a player action): the engine asked who is physically present and no [SCENE_CAST:] line came back, so it recorded only who spoke — anyone silent went unrecorded and the record now shows them absent. Emit ONE [SCENE_CAST:Name, Name] line now, or [SCENE_CAST:none] if the party is alone. Never acknowledge this check in prose.]";
  }
  if(ca.node!==node||worldState.turn-Math.max(asked,answered,ca.seedTurn!=null?ca.seedTurn:-1)>=CAST_REFRESH_TURNS){
    worldState.castAsk={node:node,askedTurn:worldState.turn,asked:(ca.asked||0)+1,answered:ca.answered||0,volunteered:ca.volunteered||0,none:ca.none||0};/* a fresh ask resets the escalation latch; the #194 ① census counters ride through */
    return ask;
  }
  return"";
}
function buildIdentityConflictNudge(){
  if(!worldState||worldState.combat)return"";
  /* #171⑤: the overflow latch was written and read nowhere — consume it here, loudly, once. With
     the #175 stale cap freeing slots this should be near-unreachable, which is exactly why a silent
     latch would have rotted forever. */
  if(worldState.identityConflictOverflow){
    var _ov=worldState.identityConflictOverflow;delete worldState.identityConflictOverflow;
    if(typeof console!=="undefined")console.warn("[identity] conflict list hit its cap at t"+_ov.turn+" ("+_ov.subject+" went unrecorded) — stale shelving now frees slots; review worldState.identityConflicts");
    if(typeof showToast==="function")showToast("⚠ Identity-conflict list hit its cap — a dispute went unrecorded (see console)");
  }
  var q=worldState.identityConflicts||[],i,c=null;
  for(i=0;i<q.length;i++)if(!q[i].resolved&&!q[i].stale&&(!q[i].lastFired||worldState.turn-q[i].lastFired>=3)){c=q[i];break;}
  if(!c)return"";c.lastFired=worldState.turn;c.attempts=(c.attempts||0)+1;
  /* #175: the stale cap. The t1742 conflict fired 14 times with no answer any GM output could give,
     and under that sustained pressure the GM rationalized the dispute INTO the fiction (the
     body-double narration at t1781), then discussed the engine's notes in story text (t1782). A
     note that N pointed deliveries cannot clear will not clear on delivery N+1 — shelve it loudly
     and stop degrading the prose. A fresh quarantine for the same subject re-arms it (identity.js). */
  if(c.attempts>IDENTITY_CONFLICT_STALE_ATTEMPTS){
    c.stale=true;
    if(typeof console!=="undefined")console.warn("[identity] conflict for "+c.subject+" shelved STALE after "+(c.attempts-1)+" unanswered deliveries — it no longer nudges or withholds; a new quarantine re-arms it (#175)");
    /* #213: shelving is the moment the withhold becomes PERMANENT — nothing replays a stripped
       reward, so this is the player’s only notice that it is gone. Say the loss only when one
       was actually stamped; a dispute that cost nothing must never invent one. */
    /* #215 (owner ruling 2026-08-22): the loss is not final and the player is not sent to a
       debug surface for it. Queue the withheld reward as a CLAIM and ask; Sync was an
       immersion break, and a silent loss was worse. */
    var _shLost=(typeof w2WithheldSummary==="function")?w2WithheldSummary(c.withheld):"";
    if(_shLost&&typeof rewardClaimQueue==="function"&&rewardClaimQueue(c.subject,c.withheld,c.reason)){
      _conflictShelved.push({seq:++_conflictShelveSeq,subject:c.subject,key:c.withheld.join(""),attempts:c.attempts,lastFired:c.lastFired});if(_conflictShelved.length>CONFLICT_SHELVE_LOG)_conflictShelved.shift();/* P6: read by restoreNoteLatches */
      /* #262 (JP0-9/f22): the ledger's tokens now live in the claim — leaving them on the record
         too meant a re-armed dispute's SECOND shelve queued them again (the superset dup).
         Provenance moves to withheldClaimed; the ledger is spent. */
      c.withheldClaimed=(c.withheldClaimed||[]).concat(c.withheld);c.withheld=[];
    }
    if(typeof showToast==="function")showToast(_shLost
      ? ("\u2726 The "+c.subject+" mix-up could not be settled \u2014 "+_shLost+" is waiting on your call.")
      : ("The "+c.subject+" mix-up was set aside after "+(c.attempts-1)+" unanswered attempts."),8000);
    if(_shLost&&typeof showRewardClaimModal==="function")showRewardClaimModal();
    return"";
  }
  var known=c.subject&&c.subject!=="unknown"&&c.subject!=="-",handle=c.handle&&c.handle!=="-";
  /* #175: an already-canon-dead subject gets the ONE instruction that actually works now — re-emit
     the bookkeeping (re-assertion of an established death authorizes), incidental tags outside. */
  if(known&&typeof _w2SubjectDeadInCanon==="function"&&_w2SubjectDeadInCanon(c.subject))
    return "[ENGINE NOTE - IDENTITY CONSEQUENCE QUARANTINED (not a player action): a canon claim for \""+c.subject+"\" was refused because "+c.reason+". "+c.subject+"'s death is ALREADY canon — do not re-narrate or un-narrate it. To close its bookkeeping, emit one CANON_TXN with a NEW stable claim id containing ONLY the death re-assertion and its quest/objective/reward tags; combat, time, and every other tag must sit OUTSIDE the envelope markers. If nothing remains owed, leave state unchanged.]";
  /* #175bR: the two branches ask for DIFFERENT ceremonies. A record with a handle asks for the
     reveal of THAT handle. A record without one must not mention revealing at all — the GM cannot
     reveal a handle that was never registered, and every invented handle minted a fresh conflict
     (the t1903 factory). Registration ([SCENE_REF:]) is the ceremony that actually works there. */
  /* #201: teach only REACHABLE ceremonies. The t2032 deadlock: the nudge kept teaching the reveal
     of a handle whose frame had sealed and summarized away — a ceremony that provably cannot
     succeed. When the record's handle resolves to NO live actor, the reveal is off the menu:
     witnessed evidence under the subject's own name authorizes directly (the road the Caul and
     Golvak repairs took), and failing that, [NPC_DEATH_REPORTED:] is the honest off-screen valve. */
  var liveHandle=handle&&typeof _sceneRefActor==="function"&&!!_sceneRefActor(c.handle);
  var ceremony;
  if(handle&&known&&liveHandle)ceremony="If an on-screen reveal genuinely establishes the handle's identity, emit [SCENE_REVEAL:"+c.handle+"|"+c.subject+"] now; put the death and every caused objective/reward inside one CANON_TXN with a NEW stable claim id on the NEXT response";
  else if(handle&&known&&typeof w2NamedPresenceEvidence==="function"&&w2NamedPresenceEvidence(c.subject))ceremony="The handle \""+c.handle+"\" no longer resolves to anyone on the record — do NOT try to reveal it. "+c.subject+" has witnessed evidence under their OWN name: re-emit the death inside one CANON_TXN with a NEW stable claim id, using "+c.subject+" as BOTH the subject and the scene handle ([SCENE_DEATH:"+c.subject+"]), with every caused objective/reward inside the same envelope";
  else if(handle&&known)ceremony="The handle \""+c.handle+"\" no longer resolves to anyone on the record and no witnessed evidence supports the name — if the death truly happened, emit [NPC_DEATH_REPORTED:"+c.subject+"|how the party learned of it] in THIS response (the engine commits it honestly as a reported death; owed rewards then ride a new CANON_TXN)";
  else ceremony="If the actor is genuinely on screen, register them first — emit [SCENE_REF:a short new handle|"+(known?c.subject:"the actor's true name")+"] now — then put the death and every caused objective/reward inside one CANON_TXN with a NEW stable claim id on the NEXT response";
  return "[ENGINE NOTE - IDENTITY CONSEQUENCE QUARANTINED (not a player action): an irreversible write for "+(known?'"'+c.subject+'"':"an unknown actor")+(handle?' using scene handle "'+c.handle+'"':"")+" was refused because "+c.reason+". Do not re-state the death, objective, or rewards from momentum. "+ceremony+". Keep combat, time, and all other unrelated tags OUTSIDE the envelope markers. If the actor was not "+(known?c.subject:"a known NPC")+", leave that NPC alive and continue with the corrected fiction.]";
}
var buildPhaseMismatchNudge=oneShotPing("phaseMismatch",{name:"buildPhaseMismatchNudge",moot:function(q){return typeof clockPhaseBandDist==="function"&&clockPhaseBandDist(q.idx)<(q.src==="check"&&typeof PHASE_CHECK_GRACE_MIN==="number"?PHASE_CHECK_GRACE_MIN:PHASE_MISMATCH_MIN);},text:function(q){
  if(q.src==="check")return "[ENGINE NOTE — CLOCK vs YOUR DECLARATION (not a player action): you opened with [TIME_CHECK:"+q.label+"] but the campaign clock reads "+q.stamp+(q.clockPhase?" — "+q.clockPhase:"")+". The clock is the record. Declare what the clock shows, and write the scene at that hour; if the story has genuinely moved to "+q.label+", emit [TIME:"+q.label+"] and the engine will reconcile. Never copy your previous declaration.]";/* #387 */
  return "[ENGINE NOTE — CLOCK vs NARRATION (not a player action): your last scene described \""+q.label+"\" but the campaign clock reads "+q.stamp+". If the story is NOW at "+q.label+", emit [TIME:"+q.label+"] in this response and the engine will reconcile the clock. If that mention was only a reference (a plan, a memory, a figure of speech), do nothing.]";
}});
var buildLocationFilingNudge=oneShotPing("locationFilingPing",{name:"buildLocationFilingNudge",text:function(q){
  if(q.interior)return "[ENGINE NOTE — LOCATION FILING GAP (not a player action): your last committed narration placed the party inside the known interior '"+q.place+"', but its location tag is missing from the record. If the party is still there, emit [SUBLOCATION:"+q.place+"] in THIS response. If they have moved elsewhere, file their actual current location instead. If the narration did not establish an arrival, leave location state unchanged. Never acknowledge this check in prose.]";
  return "[ENGINE NOTE — LOCATION FILING GAP (not a player action): the story entered or remained inside '"+q.place+"' for several committed turns without a location tag. If this is a new world location, emit [LOCATION:"+q.place+"]; if it is an interior of the current world location, emit [SUBLOCATION:"+q.place+"]. If neither is true, leave location state unchanged. Never acknowledge this check in prose.]";
}});
/* #393: the party walked out and the record stayed in the room (The Long Walk t108–t132: the penthouse through the balcony,
   the causeway and the chained gate). One-shot, armed by the observer after SUBLEAVE_TURNS leave cues. */
var buildSubLeaveNudge=oneShotPing("subLeavePing",{name:"buildSubLeaveNudge",text:function(q){
  return "[ENGINE NOTE \u2014 SUB-LOCATION LEFT? (not a player action): the record still places the party inside '"+q.sub+"', but the last narrations read as leaving it (\u201c"+q.cue+"\u201d). If they have left, emit [SUBLOCATION_LEAVE] (open ground in the settlement) or [SUBLOCATION:the place they stand in now] in THIS response. If they are still inside '"+q.sub+"', say so in the prose and emit nothing. Never mention this check.]\n";
}});
/* #6 F5/F9 (2026-09-12): the trade gate's CHANNEL. A refused [GOLD:] leaves a mutation line the GM never reads — live t9 of
   the village check: the prose handed over the nettle and took the coppers while the engine refused both. Armed by the GOLD
   handler (tradeRefusedPing), served once, burned; the GM either moves the scene into the shop and re-emits the tags or
   narrates that the exchange did not happen. Never armed in a kind without the gate. */
var buildTradeRefusedNudge=oneShotPing("tradeRefusedPing",{name:"buildTradeRefusedNudge",text:function(q){
  return "[ENGINE NOTE \u2014 TRADE REFUSED (not a player action): last turn's exchange of coin"+(q.items?" and goods":"")+" did NOT happen \u2014 "+q.reason+". The purse and the pack are unchanged. Either move the scene into the shop ([SUBLOCATION:the shop] with the keeper present, naming who sells and who buys) and emit the [GOLD:] and item tags again, or narrate that the exchange did not take place. Never mention this note.]\n";
}});
/* #481 A2 (c) (audit 2026-09-29, Fable-approved): the adventure's missed-sale channel. A [GOLD:+N] and an [ITEM_LOST:] that
   matched nothing on the hero's sheet share a reply: the coin is KEPT (a reward must never be withheld by an unrelated miss)
   and the GM is asked once, next turn, to name the item exactly or let it be. The village withholds the sale instead and
   rides the trade-refused note. Armed by the ITEM_LOST handler; served once, burned. */
var buildItemNotHeldNudge=oneShotPing("itemNotHeldPing",{name:"buildItemNotHeldNudge",text:function(q){
  return "[ENGINE NOTE — NOT ON THE SHEET (not a player action): last turn's [ITEM_LOST:"+q.item+"] matched nothing on the hero's sheet, so nothing left the pack; the coin that came with it was kept. If the hero really parted with an item, emit [ITEM_LOST:<its exact name on the sheet>] now; if the story got it wrong, emit [NO_CHANGE]. Never mention this note.]\n";
}});
/* #481 A3 (audit 2026-09-29, Fable-approved): a refused item move reaches the GM. The refusal used to go to the summary line
   and the console only, so the story kept the relic in the Hall (Village t218) and the wives' clothes in hand (t88) while the
   record said otherwise. One shot, next turn: what was refused and why, the places here by their record names (capped),
   and the legal tags — a companion who lives in the hero's house takes with [COMPANION_ITEM_GAINED:], the hero with
   [ITEM_GAINED:]. Armed by the LOCATION_ITEM handler. */
function stashPlaceNames(cap){
  if(typeof memory==="undefined"||!memory||!memory.map||!worldState||!worldState.world)return [];
  var w=locResolve(worldState.world.location),out=[],ks=Object.keys(memory.map.nodes),i;
  for(i=0;i<ks.length;i++){var n=memory.map.nodes[ks[i]];if(!n||!n.parent||locResolve(ks[i])!==ks[i]||!locSame(n.parent,w))continue;out.push({k:ks[i],v:n.lastVisit||n.firstVisit||0});}
  out.sort(function(a,b){return (b.v-a.v)||(a.k<b.k?-1:1);});
  return out.slice(0,cap||12).map(function(x){return locDisplayLeaf(x.k);});
}
/* #481 C4: an act/arc title that matched nothing — quote the exact active titles. Combat FIRES (a fight can end an arc). */
function buildSkeletonTitleNote(){var q=worldState&&worldState.skelTitlePing;if(!q)return "";delete worldState.skelTitlePing;
  var continuing=q.operation==="continue",tag=continuing?"ARC_CONTINUE":q.kind==="act"?"ACT_COMPLETE":"ARC_COMPLETE";
  return "[ENGINE NOTE — "+(q.kind==="act"?"ACT":"ARC")+" TITLE NOT MATCHED (not a player action): your last reply's "+(continuing?"continuation":"close")+" named '"+q.given+"', which matches no active "+q.kind+", so "+(continuing?"the continuation was not recorded":"nothing closed")+"."+(q.titles&&q.titles.length?" The active "+q.kind+(q.titles.length>1?"s are":" is")+" titled exactly: "+q.titles.map(function(x){return "\""+x+"\"";}).join(", ")+". "+(continuing?"If one of them remains open":"If one of them is done")+", emit ["+tag+":<that exact title>"+(continuing?"|why it remains open":"")+"].":"")+" Never acknowledge this check in prose.]";}
buildSkeletonTitleNote._noteName="buildSkeletonTitleNote";buildSkeletonTitleNote._noteShape="one-shot-ask";
/* #481 B1: the cast check — someone spoke in the last reply but its [SCENE_CAST:] left them out, so the record did not place
   them where the reply ended. One-shot, combat-silent (oneShotPing); a forgotten cast heals, a speaker who was elsewhere
   needs nothing. Armed by derivePresenceFromResponse (identity.js). */
var buildCastSpeakerNote=oneShotPing("castSpeakerPing",{name:"buildCastSpeakerNote",text:function(q){
  var ns=q.names||[],who=ns.length===1?ns[0]:ns.slice(0,-1).join(", ")+" and "+ns[ns.length-1];
  return "[ENGINE NOTE — CAST CHECK (not a player action): "+who+" spoke in your last reply, but its [SCENE_CAST:] line left them out, so the record did not place them where the reply ended. If they are standing here now, name them in this reply's [SCENE_CAST:] line; if they spoke from somewhere else, nothing is needed. Never acknowledge this check in prose.]";
}});
/* #481 B2: a companion the cast left out — the stay-behind ask (buildStayBehindNudge's shape, its own latch and a cooldown
   armed at the seam). The GM decides; the engine never splits. One-shot, combat-silent. */
var buildCastOmitNote=oneShotPing("castOmitPing",{name:"buildCastOmitNote",text:function(q){
  var ns=q.names||[],who=ns.length===1?ns[0]:ns.slice(0,-1).join(", ")+" and "+ns[ns.length-1];
  return "[ENGINE NOTE — COMPANION NOT IN CAST (not a player action): your last reply's [SCENE_CAST:] line left out "+who+", so the engine did not record them arriving where the reply ended — but it still counts them as travelling with the party. If they stayed behind or went elsewhere, emit [PARTY_SPLIT:<Name>|<Location>] (add |<Sublocation> if known) for each of them NOW; if they are with the party, name them in this reply's [SCENE_CAST:] line. Never acknowledge this check in prose.]";
}});
var buildStashRefusedNudge=oneShotPing("stashRefusedPing",{name:"buildStashRefusedNudge",text:function(q){
  var places=stashPlaceNames(12);
  return "[ENGINE NOTE — ITEM MOVE REFUSED (not a player action): last turn's [LOCATION_ITEM:"+q.item+"|"+q.action+(q.place?"|"+q.place:"")+"] did not file — "+q.reason+"."+(q.action==="placed"?" The item stays in the hero's pack.":"")+(places.length?" The places here, by their record names: "+places.join(", ")+".":"")+" To leave an item, emit [LOCATION_ITEM:name|placed|<one of those names>]; to take one from the hero's house, the hero emits [ITEM_GAINED:name] and a companion who lives there emits [COMPANION_ITEM_GAINED:Companion|name]. If the story should not have moved it, let the next lines show where it really is. Never mention this note.]\n";
}});
/* #6 C2 (2026-09-13): the RETURN greeting — armed by villageReturnObserve (game.js) after PREVIOUSLY_AFTER_MS of real time,
   once per absence; carries the time away, one fact from the hero's record and one engine-chosen visible change. */
function awayWords(ms){var m=Math.round((ms||0)/60000);if(m<60)return m+" minute"+(m===1?"":"s");var h=Math.round(m/60);if(h<48)return h+" hour"+(h===1?"":"s");var d=Math.round(h/24);return d+" day"+(d===1?"":"s");}
var buildReturnNote=oneShotPing("returnPing",{name:"buildReturnNote",text:function(q){
  /* #481 C1/C2 (audit 2026-09-29, Fable-approved): the fact is this village's own (villageReturnFact) and named in the
     neighbour's own words; the greeting is staged at the door (window greetings stamped the speakers inside the house);
     the change is SHOWN, never filed \u2014 the old "FILE it \u2026 [LOCATION_STATE:]" ask turned "it is night now" and a
     neighbour's errand into permanent place history on whatever node the hero stood in. */
  return "[ENGINE NOTE \u2014 RETURN (not a player action): the player has been away "+awayWords(q.awayMs)+" of real time. Open THIS response with a greeting from a resident who is here, or who calls at the door or crosses the hero's path when the hero steps out \u2014 never through a window or shutters"+(q.fact?"; the greeting may touch ONE thing from this village's own record, in the neighbour's own words, one passing clause, never the record's wording: \""+q.fact+"\"":"")+". Show ONE visible change since the last visit: "+(q.change||"something small that moved while they were away")+" \u2014 show it in the scene; it is not a lasting change to any place, so file nothing for it. Then the scene as usual. Never mention this note.]\n";
}});
/* #407 ④: the counter spoke — ONE in-character sentence next turn, never a re-tally; gold and items already moved. */
var buildTradeNote=oneShotPing("tradePing",{name:"buildTradeNote",text:function(q){
  return "[ENGINE NOTE \u2014 TRADE DONE (not a player action): at "+q.shop+", "+q.hero+" and "+q.keeper+" completed a transaction at the counter: "+(q.sold&&q.sold.length?"sold "+q.sold.join(", "):"")+(q.sold&&q.sold.length&&q.bought&&q.bought.length?"; ":"")+(q.bought&&q.bought.length?"bought "+q.bought.join(", "):"")+" \u2014 net "+(q.netCp>0?"-":q.netCp<0?"+":"")+fmtCoin(Math.abs(q.netCp))+". Coin and inventory are ALREADY updated: emit NO [GOLD:], [ITEM_GAINED:] or [ITEM_LOST:] for this trade. Acknowledge it in ONE in-character sentence \u2014 "+q.keeper+"'s word or the scene's \u2014 then carry on; never list the items back.]";
}});
/* #6 D2: one exchange between two residents, the hero as witness — a cooldown ask on exchangeAsk, village only. */
function buildResidentExchangeNote(){
  if(!worldState||worldState.combat||typeof kindDef!=="function"||!kindDef().residentExchange)return "";
  /* #481 B3: the pair must be ON STAGE NOW — both observed in the active frame by the latest reply (sceneOnStageNow) */
  var npcs=worldState.npcs||[],res=[],i;
  for(i=0;i<npcs.length;i++){var n=npcs[i];if(n&&n.resident&&!n.partyMember&&!(typeof npcIsDead==="function"&&npcIsDead(n))&&typeof sceneOnStageNow==="function"&&sceneOnStageNow(n.name))res.push(n);}
  if(res.length<2)return "";
  if(typeof lastAction!=="undefined"&&lastAction&&typeof travelActionTarget==="function"&&travelActionTarget(lastAction))return "";/* #481 B6: the player is leaving — the exchange waits (the player's own action; the latch is not spent) */
  var ask=worldState.exchangeAsk,every=(typeof EXCHANGE_EVERY==="number")?EXCHANGE_EVERY:8;
  if(ask&&(worldState.turn-ask.turn)<every)return "";
  var a=res[0],b=res[1];function rec(n){var cm=(n.charSheet&&n.charSheet.coreMemories)||[];return cm.length?String(cm[cm.length-1].text||"").slice(0,160):"";}
  var ra=rec(a),rb=rec(b);
  worldState.exchangeAsk={turn:worldState.turn,pair:[a.name,b.name]};
  if(kindDef().smallTalk){/* #6 D5: the exchange is about TODAY — an errand, the weather, a ware, each other — never their past unless the hero asks */
    var _xw=worldState.world&&worldState.world.weather;/* #481 B6: no whereabouts — the pair is HERE (on stage, B3); the old "<name> is <place>" named somewhere else */
    return "[ENGINE NOTE \u2014 RESIDENTS (not a player action): "+a.name+" and "+b.name+" are both here. Let them have ONE exchange with each other this response \u2014 a few lines the hero witnesses without being addressed \u2014 about something of their own TODAY: an errand, a ware, the work in hand, each other"+(_xw?", the weather ("+String(_xw).slice(0,80)+")":"")+". Never their past adventures or the hero's unless the hero asks \u2014 that talk belongs to the Hall. Tag every line [SAY:]. Never mention this note.]\n";
  }
  return "[ENGINE NOTE \u2014 RESIDENTS (not a player action): "+a.name+" and "+b.name+" are both here. Let them have ONE exchange with each other this response \u2014 a few lines the hero witnesses without being addressed \u2014 about something of their own"+((ra||rb)?", drawn from what they lived: "+(ra?a.name+" \u2014 \""+ra+"\"":"")+(ra&&rb?"; ":"")+(rb?b.name+" \u2014 \""+rb+"\"":""):"")+". Tag every line [SAY:]. Never mention this note.]\n";
}
/* #433 (owner 2026-09-22, t93 "Is that how you remember it Nyla?"): the CARRIED HISTORY block WAS served, and the GM kept
   the wagon-wheel story it had improvised the turn before — a static block loses to the model's own recent output (the
   standing channel lesson: an instruction that loses to recent narration needs a NEW CHANNEL, not a stronger sentence).
   This note rides the user turn when (a) the action NAMES a carrier whose record is served this turn and (b) that person
   spoke or was spoken of in the last two GM replies — exactly the case where an improvised telling can compete. Stateless
   (no latch): computed from the action and the session log; "" otherwise. Conditional wording: it calls the earlier
   telling an error only IF it differed. */
function buildCarriedRecordNote(){
  if(!worldState||worldState.combat||typeof ragCarriedRetrieve!=="function")return "";
  var act=(typeof lastAction==="string")?lastAction:"";if(!act)return "";
  if(typeof carriedHeldNow==="function"&&carriedHeldNow(act))return "";/* #481 C6: the ONE gate the splice asks */
  if(!ragCarriedRetrieve(act))return "";/* memoized — buildSysPrompt's own call a moment later is a hit, not a second scoring pass */
  var q=ragQueryEntities(act),named=[],k;
  for(k in q.input){var n=(typeof wsNpcByName==="function")?wsNpcByName(k):null;if(n&&!n.partyMember&&n.charSheet)named.push(k);}
  if(!named.length)return "";
  var sl=(typeof sessionLog!=="undefined"&&sessionLog)?sessionLog:[],recent=[],i;
  for(i=sl.length-1;i>=0&&recent.length<2;i--){if(sl[i]&&sl[i].role==="assistant"&&!sl[i].bk)recent.push(String(sl[i].content||"").toLowerCase());}
  if(!recent.length)return "";
  var names=ragKnownNames().filter(function(x){return named.indexOf(x.nm)>=0;}),spoken=[];
  ragScanNames(recent.join(" "),names,function(nm){if(spoken.indexOf(nm)<0)spoken.push(nm);});
  if(!spoken.length)return "";
  return "[ENGINE NOTE — CARRIED RECORD (not a player action): the CARRIED HISTORY block in the system prompt is the canon of what "+spoken.join(" and ")+" lived before this campaign. If your narration earlier in this session told any part of that past differently, that telling was an error, not a rival version: have them correct it in character now — a wry \"no, that is not how it went\", then the record — and never repeat the earlier telling. Where the record is silent, invent nothing that contradicts it.]";
}
var buildTravelPriceNudge=oneShotPing("travelPricePing",{name:"buildTravelPriceNudge",text:function(q){
  return "[ENGINE NOTE — TRAVEL TIME GAP (not a player action): the journey to "+q.destination+" was priced in days, but arrival landed after only "+q.elapsed+" clock minutes. If the travel really consumed the stated duration, emit [TIME_ADVANCE:"+q.shortfall+"m] for ONLY the missing shortfall. If the earlier duration was only an estimate, a shortcut occurred, or the route changed, leave the clock unchanged and keep the current fiction. Never auto-correct story text.]";
}});
var buildCommitmentNudge=oneShotPing("commitmentPing",{name:"buildCommitmentNudge",text:function(q){
  return "[ENGINE NOTE — DATED COMMITMENT GAP (not a player action): the last scene stated an obligation, a promise or a threat with a horizon ('"+q.text+"') but filed no lifecycle state. If it is a real timed obligation, file ONE appropriate authority now: [SCHEDULE:event|duration], [FUTURE_EVENT:event|when], or [QUEST:title|offered|description]. If it was only talk, negotiation, or a hypothetical, leave state unchanged. Never acknowledge this check in prose.]";
}});
var buildFutureResolveNudge=oneShotPing("futureResolveHints",{name:"buildFutureResolveNudge",queue:true,text:function(h){
  return "[ENGINE NOTE — PENDING EVENT MAY BE RESOLVED (not a player action): the fresh chapter summary appears to contain an outcome for '"+h.what+"' (evidence: '"+h.evidence+"'). If that anticipated event actually finished, emit [FUTURE_EVENT_RESOLVED:"+h.what+"] now. If it was merely mentioned, approached, or remains unfinished, leave it pending.]";
}});
var buildLocationTwinNudge=oneShotPing("locationTwinConflicts",{name:"buildLocationTwinNudge",queue:true,text:function(h){
  return "[ENGINE NOTE — LOCATION LEVEL CONFLICT (not a player action): [LOCATION:"+h.requested+"] was refused because '"+h.leaf+"' already exists as an interior of "+h.parent+"; accepting it would mint a duplicate world node and edge. If the party entered that known interior, emit [SUBLOCATION:"+h.leaf+"]. If a genuinely distinct world place was intended, use its unambiguous world-location name.]";
}});
// The engine-notes registry (user-approved shape + name, 2026-07-10): sendAction calls ONE
// orchestrator; each check stays a single-purpose, separately-traceable function. Adding the
// next engine nag = adding a list entry, not editing sendAction.
// #60: ghost-consumable check — the engine detected (deterministically, detectGhostConsumables
// in game.js: a consumable's head noun named in the turn's text with no ITEM_LOST emitted) and
// the GM DECIDES here — the note asks it to verify its OWN narration and either emit the
// battle-tested tag or explicitly leave the sheet alone. Never auto-decrements: the #60 design
// space rejected every shape where a second model writes inventory unattended; the only write
// path stays the sole parser. One item per turn (note pressure); unanswered checks persist per
// owner/item and re-fire on the cooldown at most three times, while ITEM_LOST/ITEM_KEPT resolves
// them. Silent mid-combat WITHOUT consuming (spends happen in combat; the check keeps until the dust settles).
// #176: the duplicate-grant warning's GM-facing half — one-shot GM-decides note (the #60
// consumable-nudge shape) teaching the three honest exits: undo the stack, rename, or keep.
// Combat-silent; the pending record is the latch (rides NOTE_LATCH_FIELDS so a failed turn
// restores the undelivered note); consumed on delivery.
/* #223 (field 2026-08-23, the Giant's Bane incident): the ROOT cause. A mechanics-bearing item
   entered the pack and nothing ever asked what it does — there are nudges for duplicate items,
   misattributed items and ghost consumables, but none for "carried, and the bible gives it no
   effect". So the GM adlibbed a paralytic, Table Talk could only say "not an engine-stored
   fact", and the player was sent to Sync, which cannot define an item.

   The ask fires at ACQUISITION, not from an inventory census. A census asks about everything a
   mature pack accumulated years ago, breaks the B5 byte-empty-common-turn contract on the first
   turn of every campaign, and asks at the moment the GM knows LEAST about the item. The grant is
   exactly when the GM knows what it just handed over.

   Two shapes qualify and both are silent today: no bible entry at all, and a classification-only
   entry (#157 — effect "N/A" outside mundane/treasure sorts the item in the inventory UI and
   injects nothing, which is precisely why "vial of giant's bane" felt tracked and was not).
   The engine NEVER mints item canon: [ITEM_DEF:] is a PROPOSAL the player confirms (#81). */
function _itemDefCandidate(rawName,R){
  if(typeof worldState==="undefined"||!worldState)return;
  if(typeof itemBaseName!=="function"||typeof itemLookup!=="function")return;
  var key=itemBaseName(rawName);
  if(!key)return;
  /* #294 Part B (owner ruling 2026-08-31: "ALL items need a description"): the old mundane-word
     skip list is GONE — a bedroll asks like a relic does, and the note's own last sentence lets
     the GM decline plain gear. The one structural exemption: a carried string that already
     carries its inline "—" description ("Torch — burns an hour") has described itself. */
  if(/\s[—–-]\s/.test(String(rawName||"")))return;
  var e=itemLookup(rawName);
  if(e&&itemDefCategoryExempt(e.category))return;/* #607 (d2): ONE rule — jewelry keeps treasure's exemption */
  if(e&&e.effect&&e.effect!=="N/A")return;              /* already canon (Part A serves base canon through a classification-only overlay) */
  var pend=worldState.pendingItemDefs||[],i;
  for(i=0;i<pend.length;i++)if(pend[i].key===key)return;/* a proposal already awaits the player */
  if(worldState.itemDefAsked&&worldState.itemDefAsked[key]!=null)return;/* #294B: asked ONCE per item per campaign — the latch is stamped when the note is delivered */
  /* #481 D8 (audit 2026-09-29, Fable-approved): the slot was last-wins, so two new items in one reply asked only about the
     second. itemDefCandidate stays the NEXT ask; a later item waits in itemDefQueue (arrival order, bounded, one ask per
     turn) and buildUndefinedItemNudge promotes the next still-open one when it delivers. Overflow is said, never silent. */
  var cur=worldState.itemDefCandidate,q=worldState.itemDefQueue||[];
  if(cur&&cur.key===key)return;for(i=0;i<q.length;i++)if(q[i].key===key)return;
  if(!cur||!cur.key){worldState.itemDefCandidate={key:key,turn:worldState.turn||0};return;}
  if(q.length>=ITEM_DEF_QUEUE_CAP){if(R&&R.muts)R.muts.push("⚠ Too many new items at once — '"+key+"' will not be asked about (define it from the item sheet, or ask in Table Talk)");if(typeof console!=="undefined")console.warn("[items] #481 D8: the undefined-item queue is full ("+ITEM_DEF_QUEUE_CAP+") — '"+key+"' not queued");return;}
  q.push({key:key,turn:worldState.turn||0});worldState.itemDefQueue=q;
}
var ITEM_DEF_QUEUE_CAP=8;
/* #481 D8: still worth asking — not proposed, not already asked, no canon effect (the GM may have defined it meanwhile). */
function _itemDefOpen(key){
  var pend=worldState.pendingItemDefs||[],i;for(i=0;i<pend.length;i++)if(pend[i].key===key)return false;
  if(worldState.itemDefAsked&&worldState.itemDefAsked[key]!=null)return false;
  var e=(typeof itemLookup==="function")?itemLookup(key):null;if(e&&itemDefCategoryExempt(e.category))return false;if(e&&e.effect&&e.effect!=="N/A")return false;/* #607 (d2) */
  return true;
}
/* #481 D8: the next waiting item that is still open becomes the next ask; closed ones leave the queue. The note says "just
   acquired", so an entry older than ITEM_DEF_QUEUE_STALE_TURNS (asks deferred by combat or the note cap) has missed its
   moment and leaves too — said in the console; the item stays definable from the item sheet. */
var ITEM_DEF_QUEUE_STALE_TURNS=10;
function _itemDefPromote(){
  var q=worldState.itemDefQueue,now=worldState.turn||0;
  while(q&&q.length){var nx=q.shift();if(!nx||!nx.key||!_itemDefOpen(nx.key))continue;
    if(now-(nx.turn||0)>ITEM_DEF_QUEUE_STALE_TURNS){if(typeof console!=="undefined")console.info("[items] #481 D8: '"+nx.key+"' waited "+(now-(nx.turn||0))+" turns for its question — the moment passed; define it from the item sheet");continue;}
    worldState.itemDefCandidate=nx;break;}
  if(q&&!q.length)delete worldState.itemDefQueue;
}
/* #294B: the per-item asked latch. Stamped at DELIVERY (not at arming) so a dead provider turn
   restores both the candidate and the latch through NOTE_LATCH_FIELDS (#151). Bounded at
   ITEM_DEF_ASKED_CAP keys, oldest turn evicted — a long campaign's gear churn cannot grow it. */
var ITEM_DEF_ASKED_CAP=60;
function _itemDefMarkAsked(key,turn){
  if(!worldState.itemDefAsked)worldState.itemDefAsked=keyedDict();
  var a=worldState.itemDefAsked;a[key]=turn;
  var ks=Object.keys(a);
  while(ks.length>ITEM_DEF_ASKED_CAP){var old=ks[0],i;for(i=1;i<ks.length;i++)if(a[ks[i]]<a[old])old=ks[i];delete a[old];ks=Object.keys(a);}
}
function buildUndefinedItemNudge(){
  if(!worldState||worldState.combat)return"";
  var cand=worldState.itemDefCandidate;
  while(cand&&cand.key&&!_itemDefOpen(cand.key)){delete worldState.itemDefCandidate;_itemDefPromote();cand=worldState.itemDefCandidate;}/* #481 D8: defined or proposed meanwhile — skip it */
  if(!cand||!cand.key)return"";
  delete worldState.itemDefCandidate;
  _itemDefMarkAsked(cand.key,worldState.turn||0);
  _itemDefPromote();/* #481 D8: the next waiting item is next turn's ask */
  return "[ENGINE NOTE — UNDEFINED ITEM (not a player action): the party just acquired \""+cand.key+"\" and the item "
    +"bible records no effect for it, so neither you nor the engine has canon for what it does — anything you narrate "
    +"about its properties is invention the record cannot keep. If it is mechanically meaningful, propose its definition "
    +"now with [ITEM_DEF:"+cand.key+"|category=…|effect=…|uses=…|value=…] (categories: "+invCategoryIds().join("/")+"); the PLAYER confirms it before anything becomes canon, so propose rather than assert. If it is "
    +"ordinary gear with no mechanics, leave it alone and do not mention this.]";
}
function buildDupItemNudge(){
  if(!worldState||worldState.combat)return"";
  var d=worldState.dupItemPending;
  if(!d)return"";
  delete worldState.dupItemPending;
  var whose=d.owner?d.owner+"'s":"the player's";
  var lost=d.owner?"COMPANION_ITEM_LOST:"+d.owner+"|":"ITEM_LOST:";
  var ren=d.owner?"COMPANION_ITEM_RENAMED:"+d.owner+"|":"ITEM_RENAMED:";
  return "[ENGINE NOTE — DUPLICATE ITEM GRANT (not a player action): the last response granted '"+d.item+"' but "+whose+" sheet already carried it, so the grant STACKED. If that was the SAME item re-described — not a second copy — emit ["+lost+d.item+"] now to undo the stack; if the fiction renamed or evolved the item, also emit ["+ren+d.item+"|<new name>] so the sheet follows the story. If it is genuinely a second copy, emit nothing — the stack is correct.]";
}
/* #899: THE one test of whether a consumable check still has something to ask about: its owner (the player, or a living party
   member with a sheet) holds an item of that exact name. The same identity detectGhostConsumables keys its checks by. */
function consumableStillHeld(c){
  if(!c||!worldState||!worldState.character)return false;
  var inv=null,i,party;
  if(c.who){party=livingPartyCompanions();for(i=0;i<party.length;i++)if(party[i].name===c.who){inv=party[i].charSheet.inventory;break;}}
  else inv=worldState.character.inventory;
  if(!inv)return false;
  var es=invEntries(inv),want=itemKey(c.item);
  for(i=0;i<es.length;i++)if(itemKey(es[i].name)===want)return true;
  return false;
}
function buildConsumableNudge(){
  if(!worldState||worldState.combat)return"";
  var q=worldState.consumableChecks,c=null,i,p=worldState.consumablePending||[];
  /* #899: a check is asked only while its owner still holds the item. One queued in combat (where this note is silent) outlives
     the item when a later combat turn removes it; asking then drew a removal tag the item registry refuses whole, and the
     rollback restored the queue, so every reply was refused (field, turn 128 of the Sonnet 5.6 playtest). */
  while(q&&q.length&&!c){c=q.shift();if(!consumableStillHeld(c)){console.warn("[consumable] check dropped: "+(c.who||"the player")+" no longer holds '"+c.item+"' (#899)");c=null;}}
  if(q&&!q.length)delete worldState.consumableChecks;
  if(p.length){p=p.filter(function(x){if(x&&consumableStillHeld(x))return true;if(x)console.warn("[consumable] pending check dropped: "+(x.who||"the player")+" no longer holds '"+x.item+"' (#899)");return false;});if(p.length)worldState.consumablePending=p;else delete worldState.consumablePending;}
  if(c){for(i=0;i<p.length;i++)if(p[i].key===c.key){c=p[i];break;}if(i===p.length){if(p.length>=6)p.shift();c={key:c.key,who:c.who,item:c.item,attempts:0,lastFired:-9999};p.push(c);worldState.consumablePending=p;}}
  if(!c){for(i=0;i<p.length;i++){if((p[i].attempts||0)<3&&worldState.turn-(p[i].lastFired||0)>=CONSUMABLE_NUDGE_COOLDOWN){c=p[i];break;}}}
  if(!c)return"";
  if(!worldState.consumableNudged)worldState.consumableNudged=keyedDict();
  worldState.consumableNudged[c.key]=worldState.turn;
  c.attempts=(c.attempts||0)+1;c.lastFired=worldState.turn;
  var tag=c.who?"[COMPANION_ITEM_LOST:"+c.who+"|"+c.item+"]":"[ITEM_LOST:"+c.item+"]";
  var keepTag=c.who?"[COMPANION_ITEM_KEPT:"+c.who+"|"+c.item+"]":"[ITEM_KEPT:"+c.item+"]";
  var whose=c.who?c.who+"'s":"the player's";
  return "[ENGINE NOTE — CONSUMABLE CHECK (not a player action): the recent scene mentioned "+whose+" '"+c.item+"' but no item-loss tag was emitted. Check your own recent narration: if one or more units were actually expended (thrown, drunk, detonated, burned, used up), emit "+tag+" in THIS response — one tag per unit spent. If it was merely mentioned, carried, examined, or reached for without being consumed, emit "+keepTag+" instead — that records the decision and stops this check re-asking. Answer with ONE of those two tags and nothing else: never in the story text, and never invent a consumption.]";
}
// B3: dead-status conflict nudge — the [NPC:] handler REFUSED a status write on a dead character
// (the resurrection-by-overwrite leg). Same engine-detects/GM-decides shape as the downgrade
// nudge: one per turn, consumed at build time, silent mid-combat WITHOUT consuming (the queue
// keeps the conflict until the dust settles).
function buildDeadStatusNudge(){
  if(!worldState||worldState.combat)return"";
  var q=worldState.deadStatusConflicts;
  if(!q||!q.length)return"";
  var d=q.shift();if(!q.length)delete worldState.deadStatusConflicts;
  var w=wsNpcByName(d.name);var died=(w&&typeof w.dead==="number")?" (died t"+w.dead+")":"";
  return "[ENGINE NOTE — DEAD CHARACTER (not a player action): "+d.name+" is recorded DEAD"+died+", but the last response set their status to \""+d.status+"\", which the engine refused. If they are genuinely alive again through an explicit in-story resurrection, emit [NPC:"+d.name+"|resurrected|relation] to confirm it. Otherwise they stay dead: never narrate them as present or alive — only as remains, memory, or legacy.]";
}
// TODO #1 D12 exit, round 3 (2026-07-18 — the fix that actually addresses the mechanism).
// Rounds 1-2 put the reversal in the SYSTEM prompt (mid-volatile, then post-STYLE). Both failed
// in the field for the same reason, which the header below already states: the system prompt
// sits BEFORE the whole conversation, and the retained tail is ~3 exchanges of the GM's OWN
// third-person prose. No position INSIDE the system prompt is later than that history, so
// recency won twice. This channel is the answer — the note rides the user message, i.e. the
// newest tokens in context, after all the third-person output it has to overrule.
// Deliberately NOT bound by the protocol clause's "respond only with tags": this note is a
// narration-mode directive, and says so in its own text (the clause targets bookkeeping notes).
function buildMpEndNote(){
  if(!worldState||!worldState.mpEnded||!worldState.character)return"";
  if(typeof playerCount==="function"&&playerCount()>1)return"";/* re-promoted mid-window — the D12 override rules again */
  var nm=worldState.character.name;
  return "[NARRATION MODE CHANGE — this note is a PROSE directive, not bookkeeping, and applies to THIS response: the multiplayer session has ended and "+nm+" is the only player character again. Write this response in SECOND PERSON: 'you' means "+nm+". The third-person narration in the recent turns above was the multiplayer mode and is now over — do not continue that style. Change the prose silently; never mention the mode change in the story.]";
}
// #172 (field report 2026-08-12: "the current campaign seems stuck in 3rd person"). The D12 exit
// above was TIME-boxed — game.js cleared worldState.mpEnded once three turns had passed, whether or
// not the GM ever complied. Miss that window and the correction was gone forever, and nothing else
// in single-player ever asks for second person again: the post-STYLE slot is EMPTY unless
// playerCount>1 or mpEnded is set, so the only second-person instruction left is the one buried in
// the cached STABLE half, which is exactly what loses to the GM's own recent output (the same
// recency mechanic D12 rounds 1-2 already lost to twice).
// So the correction is now COMPLIANCE-boxed, the #167 lesson: it persists until a response actually
// narrates in second person, and it re-arms on ANY drift, whatever the cause — a forgotten hot-seat
// promotion, a prose voice that slid into third, an exit the GM slept through. Detection is
// deterministic and self-silencing: one compliant response clears it.
// Arming needs PERSON_DRIFT_MIN consecutive third-person responses that NAME the hero, because a
// single atmospheric paragraph legitimately has neither "you" nor a name. Measured on the owner's
// own 1,663-response campaign: 46 responses (2.8%) lack second person, 10 also name the hero, and
// only 2 occur back to back — so the armed state is rare by construction, and one of those two runs
// was the real multiplayer stint, where playerCount>1 gates this off entirely.
var PERSON_DRIFT_MIN=2;         // consecutive drifting responses before the engine speaks
var PERSON_DRIFT_MIN_CHARS=120; // shorter than this is not enough prose to judge
var PERSON_DRIFT_GAP=3;         // turns of silence that break a drift run
function personDriftDetect(clean,isBookkeeping){
  if(typeof worldState==="undefined"||!worldState||!worldState.character)return;
  if(typeof playerCount==="function"&&playerCount()>1){worldState.personDrift=null;return;}/* multiplayer: third person IS the mode */
  if(isBookkeeping)return;      /* a sheet-sync/tag-only response is not narration */
  var txt=String(clean||"");
  if(txt.length<PERSON_DRIFT_MIN_CHARS)return;
  if(typeof narratesSecondPerson==="function"&&narratesSecondPerson(txt)){
    worldState.personDrift=null;
    if(worldState.mpEnded)worldState.mpEnded=null;/* compliance, not a turn counter, is what retires the D12 exit note */
    return;
  }
  if(typeof personQuoteParityOdd==="function"&&personQuoteParityOdd(txt))return;/* unbalanced quotes — the strip is untrustworthy, so abstain rather than guess (#93) */
  var narr=(typeof personNarrationOnly==="function")?personNarrationOnly(txt):txt;
  var first=String(worldState.character.name||"").split(/\s+/)[0];
  /* The hero must be named in the NARRATION, not merely somewhere in the text: a name spoken only
     inside dialogue is someone addressing them, not the camera describing them. Measured: this
     clause is what takes the false-positive rate to zero — without it, 59 of 172 flags are pure
     dialogue, combat readouts and atmosphere with no narration of the hero at all. */
  if(!first||narr.indexOf(first)<0)return;
  var now=worldState.turn||0,d=worldState.personDrift||{count:0,turn:now};
  /* Once per TURN: a re-roll re-judges the same turn and must REPLACE its verdict, never add to it. */
  if(d.count&&d.turn===now)return;
  /* A gap means the run was broken by turns this detector could not judge, so the note's own claim
     about "the last N responses" would be false. Restart rather than lie. */
  if(d.count&&(now-d.turn)>PERSON_DRIFT_GAP)d.count=0;
  d.count=(d.count||0)+1;d.turn=now;
  worldState.personDrift=d;
  if(d.count===PERSON_DRIFT_MIN)console.warn("[narration] "+d.count+" consecutive responses narrated "+worldState.character.name+" in the third person — asking the GM for second person (playerCount="+(typeof playerCount==="function"?playerCount():"?")+")");
}
// The engine-note half. Same channel and same reasoning as buildMpEndNote: it rides the USER
// message, i.e. the newest tokens in context, AFTER all the third-person prose it has to overrule.
function buildPersonDriftNudge(){
  if(typeof worldState==="undefined"||!worldState||!worldState.personDrift||!worldState.character)return"";
  if(typeof playerCount==="function"&&playerCount()>1)return"";
  if((worldState.personDrift.count||0)<PERSON_DRIFT_MIN)return"";
  if(worldState.mpEnded)return"";/* buildMpEndNote already owns this response — one directive, not two */
  var nm=worldState.character.name;
  return "[NARRATION MODE — SECOND PERSON (this note is a PROSE directive, not bookkeeping, and applies to THIS response): the last "+worldState.personDrift.count+" responses narrated "+nm+" in the THIRD person. There is only one player character. Write this response in SECOND PERSON: 'you' and 'your' mean "+nm+"; companions stay in third person by name, as usual. Change the prose silently — never mention the mode, the drift, or this note in the story.]";
}
// v1.381 — mood staleness audit. The engine-detected half of the mood/relation repair: v1.379/380
// stopped the corruption and cleaned the data, but nothing made a stale mood HEAL. `status` was
// write-once-per-mention and immortal otherwise, so a single emission pinned a character's
// "current" mood for an entire arc — the reported case read watchful/tense for ~50 turns while
// the memory tier still said easy/approving.
// Shape follows buildRelationshipAudit (timer + stamp + empty-window consumption + combat gate),
// but triggers on PER-ITEM age like buildConditionAudit: mood carries individual staleness in a
// way bonds do not, so a global sweep clock would be the wrong instrument.
// SCOPE (v1): party members only — they are in every scene, they are what the player notices, and
// the set is deterministic. Extending to NPCs present in the scene needs lastSeenAt-vs-current-node
// logic and is deliberately deferred; an empty mood on an OFF-SCREEN character is CORRECT and must
// never be nagged (the campaign's endgame villain has no current mood because nobody has seen him).
// Anti-churn is load-bearing: without "leave accurate ones alone", a compliant GM re-emits every
// mood each time this fires — costing tokens AND re-rolling the vocabulary-leak dice on characters
// that were fine. Partial updates (v1.379) are what make the refresh cheap: the GM can now update a
// mood alone via [NPC:Name|mood|] without restating the relationship.
function buildMoodAudit(){
  if(!worldState||!worldState.character||worldState.combat)return"";
  if(worldState.turn-(worldState.lastMoodAudit||0)<MOOD_AUDIT_COOLDOWN)return"";
  var party=(typeof livingPartyCompanions==="function")?livingPartyCompanions():[],lines=[],due=false,i;
  for(i=0;i<party.length;i++){
    var n=party[i],mood=n.status||"",age=worldState.turn-(n.statusTurn||0);
    if(!mood){due=true;lines.push("- "+n.name+": (no mood recorded) — set one from how they are ACTUALLY behaving now");}
    else{
      if(age>=MOOD_AUDIT_TURNS)due=true;
      lines.push("- "+n.name+": \""+mood+"\""+(n.statusTurn?" (set t"+n.statusTurn+", "+age+" turns ago)":" (age unknown)"));
    }
  }
  if(!lines.length){worldState.lastMoodAudit=worldState.turn;return"";}/* nobody to audit — consume the window so a companion joining next turn isn't audited one turn later */
  if(!due)return"";
  worldState.lastMoodAudit=worldState.turn;
  return "[ENGINE NOTE — MOOD CHECK (not a player action): the tracker's record of how each party member is FEELING is below, with its age. For EACH: if it still matches how you are actually writing them, leave it alone — do NOT re-emit an unchanged mood. If it has gone stale, or was never set, emit [NPC:Name|new mood|] — the empty third slot updates the mood WITHOUT touching their relationship. Mood is 2-4 words for their CURRENT emotional state ONLY; never a relationship word (ally/companion/acquaintance), which the engine tracks separately.\n"+lines.join("\n")+"]";
}
// #96 compliance nudge (field finding 2026-07-26, same night as the cutover): the [SAY:] duty is
// new and the sessionLog is full of the GM's own UNTAGGED dialogue — momentum beats a doc line
// (the prompt-channel lesson: an instruction that loses to the GM's recent output needs a new
// CHANNEL, not a better position). Fires while the newest GM response contains quoted dialogue
// but no [SAY:] tag; goes silent the moment compliance starts. Live evidence: 3/3 recent field
// responses were dialogue-heavy with zero tags — every line read in the narrator's voice.
function buildSayComplianceNudge(){
  if(typeof sessionLog==="undefined"||!sessionLog||!sessionLog.length)return"";
  var last=null,i;
  for(i=sessionLog.length-1;i>=0;i--){if(sessionLog[i]&&sessionLog[i].role==="assistant"&&!sessionLog[i].bk){last=String(sessionLog[i].content||"");break;}}
  if(!last)return"";
  var sayCount=(last.match(/\[SAY:/g)||[]).length;
  var cov=(typeof sayTagCoverage==="function")?sayTagCoverage(last,cleanTxt(last)):null;
  if(cov){
    if(!cov.dialogue||!cov.missing)return"";
  }else{
    /* TTS loads after this file. Runtime calls happen after page boot, but a conservative fallback
       keeps utility/test contexts safe: no quotes means no dialogue; any tagged response is left
       alone rather than reviving the disproven quote/tag ratio. */
    if((last.match(/["“”]/g)||[]).length<2||sayCount>0)return"";
  }
  var lead=sayCount>0?"your previous response left some quoted dialogue without a [SAY:] tag, so those lines were read aloud in the NARRATOR'S voice instead of the character's":"your previous response contained quoted dialogue with NO [SAY:] tags, so every spoken line was read aloud in the NARRATOR'S voice instead of the character's";
  return "[ENGINE NOTE — VOICE TAGS MISSING (not a player action): "+lead+". From THIS response on, place [SAY:Character Name] immediately before EVERY line of quoted dialogue — including EACH NEW PARAGRAPH of a continuing speech, and the player character's own lines (use their character NAME, never 'you'). The tag is invisible to the player. See [SAY:] in STATE TAGS.]";
}
/* #553: the loud half of the ELSEWHERE rule. Village only. Reads the newest reply's [SAY:] names; a resident who spoke and is
   STILL not in the hero's place (the manifest after that reply's own tags — a resident the GM walked into the room by
   tag is here now and is not named) is named on this turn's note. Transient and latch-free, like the voice-tag nudge:
   one compliant reply silences it. The hero, party members and the dead are never named. */
function buildElsewhereSpeechNote(){
  if(typeof kindDef!=="function"||!kindDef().residentsSilentElsewhere||typeof worldState==="undefined"||!worldState||worldState.combat)return"";
  if(typeof sessionLog==="undefined"||!sessionLog||!sessionLog.length)return"";
  var last=null,i;for(i=sessionLog.length-1;i>=0;i--){if(sessionLog[i]&&sessionLog[i].role==="assistant"&&!sessionLog[i].bk){last=String(sessionLog[i].content||"");break;}}
  if(!last||last.indexOf("[SAY:")<0)return"";
  var local=keyedDict(),man=(typeof buildSceneManifest==="function")?buildSceneManifest():null,loc=(man&&man.local)||[];for(i=0;i<loc.length;i++)local[String(loc[i]).toLowerCase()]=1;
  var spoke=elsewhereSpeakers(last,worldState.npcs||[],local);
  if(!spoke.length)return"";
  var here=(typeof locDisplayLeaf==="function")?locDisplayLeaf(currentNodeKey()):currentNodeKey();
  var who=spoke.map(function(n){var w=(typeof residentWhereabouts==="function")?residentWhereabouts(n):null;return n+(w?" ("+(w.home?"at home":"at "+w.place)+")":"");});
  return "[ENGINE NOTE — SPOKE FROM ELSEWHERE (not a player action): in your previous response "+who.join(" and ")+" spoke, but "+(spoke.length>1?"they are":spoke[0]+" is")+" not in the hero's place (the hero is at "+here+"). In the Village a resident who is elsewhere is SILENT and does not come to the hero; the hero goes to them. From THIS response on, no line and no entrance from anyone the roster marks ELSEWHERE.]";
}
// #231 (the arc wall): RUNWAY, not a reprieve. The wall falls when the arc completes either way;
// this note gives the GM ARC_WALL_WARN_LEAD turns of notice so it can land its own side threads in
// fiction instead of having them archived out from under the story. Names the arc and every thread
// that will die with it. Combat-silent (the sibling-note house rule) and cooldown-latched per arc.
function buildArcWallNudge(){
  if(!worldState||worldState.combat)return"";
  if(typeof currentArcTitle!=="function")return"";
  var arcT=currentArcTitle();if(!arcT)return"";
  var sk=worldState.skeleton,i,j,arc=null;
  for(i=0;i<sk.acts.length&&!arc;i++){if(sk.acts[i].status!=="active")continue;
    for(j=0;j<sk.acts[i].arcs.length;j++){if(sk.acts[i].arcs[j].title===arcT){arc=sk.acts[i].arcs[j];break;}}}
  if(!arc||arc.startTurn==null)return"";
  if((worldState.turn-arc.startTurn)<(ARC_TURN_BUDGET-ARC_WALL_WARN_LEAD))return"";
  var doomed=[],ql=worldState.questLog||[];
  for(i=0;i<ql.length;i++){if(ql[i].bornArc&&String(ql[i].bornArc).toLowerCase()===String(arcT).toLowerCase()&&(ql[i].status==="active"||ql[i].status==="offered"))doomed.push(ql[i].title);}
  if(!doomed.length)return"";
  if(!worldState.arcWallWarned)worldState.arcWallWarned=keyedDict();
  var last=worldState.arcWallWarned[arcT];
  if(last!=null&&(worldState.turn-last)<ARC_WALL_WARN_LEAD)return"";
  worldState.arcWallWarned[arcT]=worldState.turn;
  return "[ENGINE NOTE — ARC WALL APPROACHING (not a player action): the arc \""+arcT+"\" is nearing its end, and these side threads began inside it: "+doomed.join(", ")+". They are SUBORDINATE to the arc — when it completes they are closed automatically, whatever state they are in. If any of them matters, resolve it NOW in the fiction and emit [QUEST:<title>|completed] with its rewards; if it does not, let it go and stop giving it scenes. Do NOT open further side threads inside this arc. The main story outranks them all.]";
}
/* #915: when a standalone unconfirmed gain tag was deferred to the player's action buttons,
   tell the GM once on the next turn so accepting it re-emits the gain tag cleanly and declining
   or ignoring it leaves inventory unchanged. */
function buildPendingItemOfferNote(){
  if(typeof worldState==="undefined"||!worldState||!worldState.pendingItemOffers)return "";
  var p=worldState.pendingItemOffers;
  delete worldState.pendingItemOffers;
  if(!p||!(p.items instanceof Array)||!p.items.length)return "";
  if(typeof worldState.turn==="number"&&typeof p.turn==="number"&&(worldState.turn-p.turn)>2)return "";
  var tags=[],names=[],i;
  for(i=0;i<p.items.length;i++){
    var it=p.items[i];
    if(!it||!it.item)continue;
    var label=it.item+(it.qty>1?" x"+it.qty:"");
    names.push(it.who?(label+" (for "+it.who+")"):label);
    tags.push(it.who?("[COMPANION_ITEM_GAINED:"+it.who+"|"+label+"]"):("[ITEM_GAINED:"+label+"]"));
  }
  if(!tags.length)return "";
  return "[ENGINE NOTE \u2014 HELD ITEM OFFER (not a player action): on the previous turn, "+names.join(", ")+" "+(names.length>1?"were":"was")+" held back from inventory because the player had not yet accepted "+(names.length>1?"them":"it")+". If the player's action accepts or takes "+(names.length>1?"any of them":"it")+", narrate the handoff and emit "+tags.join(" / ")+" (plus [ITEM_DEF:...] if it has no catalog entry). If the player declines or ignores the offer, leave inventory unchanged and emit [NO_CHANGE]. Do not mention this note in prose.]";
}
// #151 (drift pass order 7): the LATCH REGISTRY — every top-level worldState key a NOTE_BUILDERS
// entry stamps or consumes while COMPOSING a request. sendAction snapshots these before
// buildEngineNotes and restores them when the turn dies before commitGmTurn: a dead provider
// call must not eat an audit (Sol R6 — a due split audit burned its stamp with no delivery).
// The #151 LATCH REGISTRY CONTRACT (run-tests.js) re-censuses the builder region's writes on
// every run — a new builder stamping an undeclared key fails the build, so this list cannot rot.
// TWO nested latches ride beside the flat list: charSheet.splitLoc.audited (buildSplitAudit,
// per companion) and questLog[].staleNudged (buildQuestStaleNudge — entry-30 ruling 2026-08-29:
// the NARROW title-keyed snapshot, never questLog wholesale in the flat registry, which would
// silently revert any future mid-flight quest write and deep-copy the whole log per turn).
var NOTE_LATCH_FIELDS=["audioAsk","subLeavePing",/* #393 */"tradeRefusedPing",/* #6 F9 */"itemNotHeldPing",/* #481 A2 */"stashRefusedPing",/* #481 A3 */"castSpeakerPing",/* #481 B1 */"castOmitPing",/* #481 B2 */"skelTitlePing",/* #481 C4 */"tradePing",/* #407 */"returnPing",/* #6 C2 */"exchangeAsk",/* #6 D2 */"moneyAsk",/* #375 */"agendaOfferAsk",/* #373 */"checkWithdrawnPing",/* #391 */"checkAnsweredPing",/* B47 */"suggestMissPing",/* #344 */"registerPing",/* #355 */"namePing",/* #786 */"mapSlipPing",/* #806 */"agendaBirth","agendaAnnounce",/* #330 */"hoursAsk",/* #207 ③ */"keeperAsk",/* #481 B4 */"layoutAsk","layoutAskArmed",/* #408 ② */"plotArmorPing",/* #319 */"whisperAsk",/* #317 */"impulseAsk",/* #386/#370 */"montagePing","wrapUpPing",/* #308 */"recklessPing",/* #305 */"deathScene",/* #301 */"respawnNote",/* #300 */"marketAsk",/* #303 */"arcDriftNudged","arcQuestNudged","arcStaged","arcWallWarned","castAsk","combatStalePing","commitmentPing","consumableChecks","consumableNudged","consumablePending","deadStatusConflicts","deathEvidenceNudged","deathEvidencePing","deityDriftNudged","dupItemPending","futureResolveHints","hpZero","canonContraNudged","canonContradiction","recurringNameNudged","recurringNamePing",/* #469 */"motifPing","motifNudged","identityConflictOverflow","identityConflicts","itemDefAsked","itemDefCandidate","itemDefQueue",/* #481 D8 */"itemMisPing","lastConditionAudit","lastMoodAudit","lastPresenceAudit","lastRelAudit","locDescNudged","locationFilingPing","locationTwinConflicts","mergeConfirmArmed","mergeHintNudged","mpEnded","orphanCombat","personDrift","pendingLocState","pendingMergeHints","pendingReunion","phaseMismatch","playerSplitPing","presencePing","principalNudged","provisionalNudged","provisionalRefused"/* #504 */,"reciprocityNudged","reconcileSkip","relAuditDue","relAxisChoices","relAxisReviewFired","relBondChanges","relDowngrades","travelPricePing","abilityAsk"/* #648 */,"pendingItemOffers"/* #915 */];/* #168 W7: relationship decision queues and migrated-review cooldowns are restored when a provider turn fails. */
// #309: nested latches the flat registry cannot name — declared so the shape registry can cite them.
var NOTE_NESTED_LATCHES=["questLog[].staleNudged","questLog[].escalateNudged","questLog[].objectiveNudged",/* audit B1: the two quest nudges latch per quest now */"charSheet.splitLoc.audited","charSheet.agenda.lastBeat",/* #330; the agendaAsked latch retired with the recruitment ask (#347) */"conditions[].until","memory.futureEvents[]._asked","memory.futureEvents[]._askPending"];/* audit B14: sessionLog is read, never latched — removed */
function snapshotNoteLatches(){
  var snap={t:{},split:[],quests:[],conds:[]},i;
  snap.shelveSeq=_conflictShelveSeq;/* P6: what was shelved AFTER this snapshot is put back when it is restored */
  snap.future=(memory.futureEvents||[]).map(function(f){return {what:f.what,setTurn:f.setTurn,asked:f._asked,pending:f._askPending};});
  /* #309: buildConditionAudit deletes cd.until (an expiry APPOINTMENT) when it consumes one — a nested
     write the flat registry never covered, so a dead provider call ate the appointment while the
     audit note was never delivered (the #151 class). Snapshot every condition's until by owner+index. */
  var _snapConds=function(who,list){var j;for(j=0;j<(list||[]).length;j++)if(list[j]&&list[j].until!=null)snap.conds.push({who:who,i:j,name:list[j].name,until:list[j].until});};
  if(worldState.character)_snapConds("",worldState.character.conditions);
  var _cp=(typeof partyCompanionsWithSheets==="function")?partyCompanionsWithSheets(true):[];
  for(i=0;i<_cp.length;i++)_snapConds(_cp[i].name,_cp[i].charSheet.conditions);
  for(i=0;i<NOTE_LATCH_FIELDS.length;i++){var k=NOTE_LATCH_FIELDS[i];
    if(Object.prototype.hasOwnProperty.call(worldState,k)){var sv=JSON.stringify(worldState[k]);snap.t[k]=(sv===undefined)?"null":sv;}
    else snap.t[k]="__ABSENT__";
  }
  var party=(typeof livingPartyCompanions==="function")?livingPartyCompanions():[];
  for(i=0;i<party.length;i++){var cs=party[i].charSheet;if(cs&&cs.splitLoc)snap.split.push({name:party[i].name,audited:cs.splitLoc.audited});}
  snap.agenda=[];for(i=0;i<party.length;i++){var _acs=party[i].charSheet;if(_acs)snap.agenda.push({name:party[i].name,asked:_acs.agendaAsked,lastBeat:_acs.agenda?_acs.agenda.lastBeat:undefined});}/* #330 nested latches */
  var ql=worldState.questLog||[];
  for(i=0;i<ql.length;i++){if(ql[i])snap.quests.push({title:ql[i].title,staleNudged:ql[i].staleNudged,escalateNudged:ql[i].escalateNudged,objectiveNudged:ql[i].objectiveNudged});}/* audit B1: the two new quest latches ride the same narrow snapshot */
  return snap;
}
/* audit 2026-11-19, P6 — A FAILED TURN PAID A WITHHELD REWARD TWICE. buildIdentityConflictNudge shelves a conflict that
   no delivery could clear, moves its withheld reward into a claim and asks the player — BEFORE the request, by ruling
   (f31, dev/latch-census.js: "the player-visible shelve decision precedes the request"), so pendingRewardClaims is not
   restored. But identityConflicts IS restored, which handed the reward back to the conflict while the claim stood; a
   player who accepted during the wait was paid, and the next turn shelved again, queued again and paid again (the
   subject+tokens dedupe sees nothing once the first claim is taken). The shelve is the player's business, not the
   turn's: after the restore it is put back exactly as the build left it.
   Review of 2438cfd7 (finding 1): the first cut cleared its record in snapshotNoteLatches — which buildEngineNotes calls
   before EVERY builder, so the twenty builders after this one wiped it and the fix never ran in a real turn. Each shelve
   now carries a sequence number and each snapshot the number it was taken at: a restore puts back every shelve made
   after ITS snapshot, whichever snapshot that is (the turn's own, or a builder's when its note is dropped for budget). */
var _conflictShelved=[],_conflictShelveSeq=0,CONFLICT_SHELVE_LOG=16;
function conflictShelveKeep(since){
  var q=(worldState&&worldState.identityConflicts)||[],i,j;
  for(i=0;i<_conflictShelved.length;i++){var s=_conflictShelved[i];if(!(s.seq>since))continue;
    for(j=0;j<q.length;j++){var c=q[j];if(!c||c.stale||c.subject!==s.subject||(c.withheld||[]).join("")!==s.key)continue;
      c.stale=true;c.attempts=s.attempts;c.lastFired=s.lastFired;c.withheldClaimed=(c.withheldClaimed||[]).concat(c.withheld);c.withheld=[];break;}}
}
function restoreNoteLatches(snap){
  if(!snap)return;var i,j;
  for(i=0;i<(snap.future||[]).length;i++){var fr=snap.future[i];for(j=0;j<(memory.futureEvents||[]).length;j++){var f=memory.futureEvents[j];if(f.what===fr.what&&f.setTurn===fr.setTurn&&f._asked===fr.asked){if(fr.pending===undefined)delete f._askPending;else f._askPending=fr.pending;}}}
  for(i=0;i<(snap.conds||[]).length;i++){var cr=snap.conds[i],list=null;
    if(cr.who===""){list=worldState.character&&worldState.character.conditions;}
    else{var _cp2=(typeof partyCompanionsWithSheets==="function")?partyCompanionsWithSheets(true):[];for(j=0;j<_cp2.length;j++)if(_cp2[j].name===cr.who){list=_cp2[j].charSheet.conditions;break;}}
    if(list&&list[cr.i]&&list[cr.i].name===cr.name&&list[cr.i].until==null)list[cr.i].until=cr.until;}
  for(i=0;i<NOTE_LATCH_FIELDS.length;i++){var k=NOTE_LATCH_FIELDS[i],v=snap.t[k];
    if(v==="__ABSENT__"){delete worldState[k];}
    else if(typeof v==="string"){worldState[k]=JSON.parse(v);}
  }
  conflictShelveKeep(typeof snap.shelveSeq==="number"?snap.shelveSeq:_conflictShelveSeq);/* P6: after identityConflicts is back */
  var party=(typeof livingPartyCompanions==="function")?livingPartyCompanions():[];
  for(i=0;i<snap.split.length;i++){var rec=snap.split[i];
    for(j=0;j<party.length;j++){if(party[j].name===rec.name&&party[j].charSheet&&party[j].charSheet.splitLoc){
      if(rec.audited===undefined)delete party[j].charSheet.splitLoc.audited;else party[j].charSheet.splitLoc.audited=rec.audited;}}}
  for(i=0;i<(snap.agenda||[]).length;i++){var ar=snap.agenda[i];for(j=0;j<party.length;j++){if(party[j].name===ar.name&&party[j].charSheet){var _rcs=party[j].charSheet;if(ar.asked===undefined)delete _rcs.agendaAsked;else _rcs.agendaAsked=ar.asked;if(_rcs.agenda&&ar.lastBeat!==undefined)_rcs.agenda.lastBeat=ar.lastBeat;}}}/* #330 */
  var ql2=worldState.questLog||[];
  for(i=0;i<(snap.quests||[]).length;i++){var qr=snap.quests[i];
    for(j=0;j<ql2.length;j++){if(ql2[j]&&ql2[j].title===qr.title){
      if(qr.staleNudged===undefined)delete ql2[j].staleNudged;else ql2[j].staleNudged=qr.staleNudged;
      if(qr.escalateNudged===undefined)delete ql2[j].escalateNudged;else ql2[j].escalateNudged=qr.escalateNudged;
      if(qr.objectiveNudged===undefined)delete ql2[j].objectiveNudged;else ql2[j].objectiveNudged=qr.objectiveNudged;}}}
}
// Companion impulses yield to every audit and correction; the shared delivery budget restores a deferred ask.
var NOTE_BUILDERS=[buildDeathSceneNote,/* #301 */buildPlotArmorNote,/* #319 */buildDownedNote,buildRespawnNote,buildRecklessNote,/* #305 */buildRegisterNote,/* #355 */buildSuggestMissNote,/* #553 */buildElsewhereSpeechNote,/* #344 */buildCheckWithdrawnNote,/* #391 */buildCheckAnsweredNote,/* B47 */buildSubLeaveNudge,/* #393 */buildTradeRefusedNudge,/* #6 F9 */buildTradeNote,/* #407 */buildItemNotHeldNudge,/* #481 A2 */buildStashRefusedNudge,/* #481 A3 */buildReturnNote,/* #6 C2 */buildResidentExchangeNote,/* #6 D2 */buildCarriedRecordNote,/* #433 */buildLastingAbilityNote,/* #648 */buildMoneyNote,/* #375 */buildAgendaOfferNote,/* #373 */buildMontageNote,buildWrapUpNote,/* #308 */buildWhispersNote,/* #317 *//* #300: consequence first — nothing outranks a hero at 0 HP */buildArcWallNudge,buildOrphanCombatNudge,buildCombatStaleNudge,buildUndefinedItemNudge,buildQuestEscalation,buildQuestObjectiveNudge,buildQuestStaleNudge,buildSplitAudit,buildReunionNote,buildPresenceAudit,buildStayBehindNudge,buildPlayerSplitNudge,buildDeityDriftNudge,buildReconcileSkipNudge,buildPhaseMismatchNudge,buildLocationFilingNudge,buildTravelPriceNudge,buildCommitmentNudge,buildFutureResolveNudge,buildLocationTwinNudge,buildLocationDescNudge,buildMarketNote,buildHoursNote,buildKeeperNote,/* #481 B4 */buildLayoutNote,/* #408 ② *//* #207 ③ */buildLocationStateNudge,buildScheduleEscalation,buildExpiredThreadNudge,buildConditionAudit,buildHpZeroNudge,buildReciprocityNudge,buildArcQuestNudge,buildArcStagingNudge,buildPrincipalStageNudge,buildArcDriftNudge,buildRelationshipAxisNudge,buildRelationshipDowngradeNudge,buildRelationshipAudit,buildAgendaBirthNote,buildAgendaAnnounceNote,buildAgendaBeatNote,/* #330: character colour yields to every audit above */buildDeathEvidenceNudge,buildIdentityConflictNudge,buildMergeConfirmNudge,buildProvisionalNudge,buildDupItemNudge,buildItemMisNudge,buildConsumableNudge,buildDeadStatusNudge,buildMpEndNote,buildMoodAudit,buildSayComplianceNudge,buildSceneCastNote,buildCastSpeakerNote,/* #481 B1 */buildCastOmitNote,/* #481 B2 */buildSkeletonTitleNote,/* #481 C4 */buildPersonDriftNudge,buildCanonContradictionNudge,buildRecurringNameNudge,buildMotifNudge,/* #469 */buildSoundscapeNote,buildCompanionImpulseNote];/* #168 W7: axis decisions precede the legacy downgrade compatibility note. #194: the death-evidence fork note sits BEFORE the conflict nudge (one ask per refusal); the cast ask rides after the SAY compliance sibling. */
NOTE_BUILDERS.splice(NOTE_BUILDERS.indexOf(buildSuggestMissNote),0,buildNameSlipNote,buildMapSlipNote);/* #786: the name correction rides right after the register note. Spliced, not written into the literal: a battery anchors on that whole line */
NOTE_BUILDERS.splice(NOTE_BUILDERS.indexOf(buildItemNotHeldNudge),0,buildPendingItemOfferNote);/* #915: held item offer rides right ahead of item-not-held; spliced so the literal anchor stays intact */
// #309: THE SHAPE REGISTRY (owner ruling 2026-09-03 — one-in-one-out was REJECTED after the
// 49-builder catalog, audits/RECORD_309_note_builder_catalog.md: builders are six shapes, not
// fungible units). Every builder declares its shape, the latch fields it burns (declared in
// NOTE_LATCH_FIELDS / NOTE_NESTED_LATCHES / the census exemptions, or "none"), whether it fires in
// combat, and the tags that answer it. Contract-tested both ways: a builder without a row, a row
// without a builder, an undeclared latch, or a declared latch nobody claims — each fails the build.
// Registry order is delivery priority. The owner-ruled cap is three builders / ~2,500 characters;
// neverYield marks consequences and prepare separates archive hygiene from delivery latches.
var NOTE_SHAPES={
  buildDeathSceneNote:{neverYield:true,shape:"one-shot-ask",latch:["deathScene"],combat:"fires",village:"fires",ack:["DEATH_ANSWER"]},
  buildPlotArmorNote:{neverYield:true,shape:"one-shot-ask",latch:["plotArmorPing"],combat:"fires",village:"fires",ack:["none"]},/* #319 */
  buildDownedNote:{neverYield:true,shape:"cooldown-reminder",latch:["none"],combat:"fires",village:"fires",ack:["DOWNED_RESOLVED","HP"]},
  buildRecklessNote:{shape:"one-shot-ask",latch:["recklessPing"],combat:"fires",village:"silent",ack:["none"]},
  buildRegisterNote:{shape:"one-shot-ask",latch:["registerPing"],combat:"silent",village:"fires",ack:["none"]},/* #355 */
  buildNameSlipNote:{shape:"one-shot-ask",latch:["namePing"],combat:"fires",village:"fires",ack:["NPC_NAMED","NPC_SEEN_AS"]},/* #786 */
  buildMapSlipNote:{shape:"one-shot-ask",latch:["mapSlipPing"],combat:"silent",village:"fires",ack:["MAP_REVEAL"]},/* #806 step 4 */
  buildSuggestMissNote:{shape:"one-shot-ask",latch:["suggestMissPing"],combat:"fires",village:"fires",ack:["SUGGEST"]},/* #344 */
  buildCheckWithdrawnNote:{shape:"one-shot-ask",latch:["checkWithdrawnPing"],combat:"fires",village:"fires",ack:[]},/* #391 */
  buildCheckAnsweredNote:{shape:"one-shot-ask",latch:["checkAnsweredPing"],combat:"fires",village:"fires",ack:["CHECK","COMBAT_START","NO_CHANGE"]},/* B47: a typed action answered a pending check — the GM is told the same turn */
  buildSubLeaveNudge:{shape:"one-shot-ask",latch:["subLeavePing"],combat:"silent",village:"fires",ack:["SUBLOCATION","SUBLOCATION_LEAVE","LOCATION"]},/* #393 */
  buildTradeRefusedNudge:{shape:"one-shot-ask",latch:["tradeRefusedPing"],combat:"silent",village:"fires",ack:["GOLD","SUBLOCATION"]},/* #6 F9 */
  buildPendingItemOfferNote:{shape:"one-shot-ask",latch:["pendingItemOffers"],combat:"fires",village:"fires",ack:["ITEM_GAINED","COMPANION_ITEM_GAINED","NO_CHANGE"]},/* #915 */
  buildItemNotHeldNudge:{shape:"one-shot-ask",latch:["itemNotHeldPing"],combat:"silent",village:"fires",ack:["ITEM_LOST","NO_CHANGE"]},/* #481 A2 */
  buildStashRefusedNudge:{shape:"one-shot-ask",latch:["stashRefusedPing"],combat:"silent",village:"fires",ack:["LOCATION_ITEM","ITEM_GAINED","COMPANION_ITEM_GAINED","NO_CHANGE"]},/* #481 A3 */
  buildCastSpeakerNote:{shape:"one-shot-ask",latch:["castSpeakerPing"],combat:"silent",village:"fires",ack:["SCENE_CAST"]},/* #481 B1 */
  buildCastOmitNote:{shape:"one-shot-ask",latch:["castOmitPing"],combat:"silent",village:"fires",ack:["PARTY_SPLIT","SCENE_CAST"]},/* #481 B2 */
  buildSkeletonTitleNote:{shape:"one-shot-ask",latch:["skelTitlePing"],combat:"fires",village:"silent",ack:["ARC_COMPLETE","ACT_COMPLETE","ARC_CONTINUE"]},/* #481 C4 */
  buildTradeNote:{shape:"one-shot-ask",latch:["tradePing"],combat:"silent",village:"fires",ack:["SAY"]},/* #407 ④ */
  buildReturnNote:{shape:"one-shot-ask",latch:["returnPing"],combat:"silent",village:"fires",ack:["SAY"]},/* #6 C2; #481 C2: the change is shown, never filed — LOCATION_STATE is not an ack */
  buildResidentExchangeNote:{shape:"cooldown-reminder",latch:["exchangeAsk"],combat:"silent",village:"fires",ack:["SAY"]},/* #6 D2 */
  buildCarriedRecordNote:{shape:"transient",latch:["none"],combat:"silent",village:"fires",ack:["SAY"]},/* #433: stateless — the action + the session log decide */
  buildMoneyNote:{shape:"cooldown-reminder",latch:["moneyAsk"],combat:"silent",village:"silent",ack:["GOLD"]},/* #375 */
  buildAgendaOfferNote:{shape:"one-shot-ask",latch:["agendaOfferAsk"],combat:"silent",village:"fires",ack:["QUEST"]},/* #373 */
  buildMontageNote:{shape:"one-shot-ask",latch:["montagePing"],combat:"fires",village:"silent",ack:["TIME_ADVANCE"]},
  buildWhispersNote:{shape:"cooldown-reminder",latch:["whisperAsk"],combat:"silent",village:"fires",ack:["WHISPER"]},
  buildCompanionImpulseNote:{shape:"cooldown-reminder",latch:["impulseAsk"],combat:"silent",village:"fires",ack:["COMPANION_INITIATIVE","COMPANION_GROWTH"]},/* #386/#370 ask channel */
  buildWrapUpNote:{shape:"one-shot-ask",latch:["wrapUpPing"],combat:"fires",village:"fires",ack:["none"],rollsBound:"combat"},/* #672: "finish the fight" — bound only while one is open */
  buildRespawnNote:{neverYield:true,shape:"one-shot-ask",latch:["respawnNote"],combat:"fires",village:"fires",ack:["none"]},
  buildArcWallNudge:{shape:"cooldown-reminder",latch:["arcWallWarned"],combat:"silent",village:"silent",ack:["QUEST"]},
  buildOrphanCombatNudge:{shape:"one-shot-ask",latch:["orphanCombat"],combat:"fires",village:"fires",ack:["COMBAT_START"],rollsBound:true},
  buildCombatStaleNudge:{shape:"cooldown-reminder",latch:["combatStalePing"],combat:"fires",village:"fires",ack:["ENEMY_SLAIN","ENEMY_HP","COMBAT_END"],rollsBound:true},
  buildUndefinedItemNudge:{shape:"one-shot-ask",latch:["itemDefCandidate","itemDefQueue","itemDefAsked"],combat:"silent",village:"fires",ack:["ITEM_DEF"]},
  buildQuestEscalation:{shape:"cooldown-reminder",latch:["questLog[].escalateNudged"],combat:"silent",village:"silent",ack:["QUEST","QUEST_STEP"]},/* audit B1: latched — was an every-turn note above every audit */
  buildQuestObjectiveNudge:{shape:"cooldown-reminder",latch:["questLog[].objectiveNudged"],combat:"silent",village:"silent",ack:["QUEST_STEP"]},
  buildQuestStaleNudge:{shape:"cooldown-reminder",latch:["questLog[].staleNudged"],combat:"silent",village:"silent",ack:["QUEST_STEP","QUEST"]},
  buildSplitAudit:{shape:"audit",latch:["charSheet.splitLoc.audited"],combat:"silent",village:"fires",ack:["PARTY_SPLIT"]},
  buildReunionNote:{shape:"transient",latch:["pendingReunion"],combat:"silent",village:"fires",ack:["PARTY_SPLIT"]},
  buildPresenceAudit:{shape:"audit",latch:["lastPresenceAudit"],combat:"silent",village:"fires",ack:["PARTY_SPLIT","NO_CHANGE"]},
  buildStayBehindNudge:{shape:"transient",latch:["presencePing"],combat:"fires",village:"fires",ack:["PARTY_SPLIT","NO_CHANGE"]},/* #481 C11 */
  buildPlayerSplitNudge:{shape:"transient",latch:["playerSplitPing"],combat:"fires",village:"fires",ack:["PARTY_SPLIT","NO_CHANGE"]},/* #481 C11 */
  buildDeityDriftNudge:{shape:"cooldown-reminder",latch:["deityDriftNudged"],combat:"silent",village:"fires",ack:["NO_CHANGE"]},
  buildReconcileSkipNudge:{shape:"transient",latch:["reconcileSkip"],combat:"fires",village:"fires",ack:["REST","TIME_ADVANCE","TIME"]},
  buildPhaseMismatchNudge:{shape:"one-shot-ask",latch:["phaseMismatch"],combat:"silent",village:"fires",ack:["TIME"]},
  buildLocationFilingNudge:{prepare:function(){if(typeof prepareInteriorLocationFiling==="function")prepareInteriorLocationFiling();},shape:"one-shot-ask",latch:["locationFilingPing"],combat:"silent",village:"fires",ack:["LOCATION","SUBLOCATION","NO_CHANGE"]},
  buildTravelPriceNudge:{shape:"one-shot-ask",latch:["travelPricePing"],combat:"silent",village:"fires",ack:["TIME_ADVANCE"]},
  buildCommitmentNudge:{shape:"one-shot-ask",latch:["commitmentPing"],combat:"silent",village:"silent",ack:["SCHEDULE","FUTURE_EVENT","QUEST"]},
  buildFutureResolveNudge:{shape:"one-shot-ask",latch:["futureResolveHints"],combat:"silent",village:"fires",ack:["FUTURE_EVENT_RESOLVED"]},
  buildLocationTwinNudge:{shape:"fork-note",latch:["locationTwinConflicts"],combat:"silent",village:"fires",ack:["SUBLOCATION","LOCATION"]},
  buildLocationDescNudge:{shape:"cooldown-reminder",latch:["locDescNudged"],combat:"silent",village:"fires",ack:["LOCATION_DESC"]},
  buildMarketNote:{shape:"one-shot-ask",latch:["marketAsk"],combat:"silent",village:"fires",ack:["WARES","WANTED"]},
  buildHoursNote:{shape:"one-shot-ask",latch:["hoursAsk"],combat:"silent",village:"fires",ack:["LOCATION_HOURS"]},/* #207 ③ */
  buildKeeperNote:{shape:"one-shot-ask",latch:["keeperAsk"],combat:"silent",village:"fires",ack:["SHOP_KEEPER"]},/* #481 B4 */
  buildSoundscapeNote:{shape:"one-shot-ask",latch:["audioAsk"],combat:"silent",village:"fires",ack:["SOUNDSCAPE"]},
  buildLayoutNote:{shape:"one-shot-ask",latch:["layoutAsk","layoutAskArmed"],combat:"silent",village:"fires",ack:["LAYOUT"]},/* #408 ② */
    buildAgendaBeatNote:{shape:"cooldown-reminder",latch:["charSheet.agenda.lastBeat"],combat:"silent",village:"fires",ack:["COMPANION_AGENDA_BEAT","COMPANION_AGENDA_DONE"]},/* #330 */
  buildAgendaBirthNote:{shape:"one-shot-ask",latch:["agendaBirth"],combat:"fires",village:"fires",ack:["COMPANION_AGENDA"]},/* #330 */
  buildAgendaAnnounceNote:{shape:"one-shot-ask",latch:["agendaAnnounce"],combat:"fires",village:"fires",ack:["COMPANION_AGENDA_BEAT"]},/* #330 */
  buildLocationStateNudge:{shape:"one-shot-ask",latch:["pendingLocState"],combat:"silent",village:"fires",ack:["LOCATION_STATE"]},
  buildScheduleEscalation:{shape:"cooldown-reminder",latch:["clock"],combat:"silent",village:"silent",ack:["SCHEDULE_RESOLVED","SCHEDULE_CANCEL"]},
  buildExpiredThreadNudge:{shape:"one-shot-ask",latch:["memory.futureEvents[]._asked","memory.futureEvents[]._askPending"],combat:"fires",village:"silent",ack:["FUTURE_EVENT_RESOLVED","FUTURE_EVENT"]},
  buildConditionAudit:{shape:"audit",latch:["lastConditionAudit","conditions[].until"],combat:"silent",village:"fires",ack:["CONDITION_REMOVED","COMPANION_CONDITION_REMOVED","NO_CHANGE"]},
  buildLastingAbilityNote:{shape:"cooldown-reminder",latch:["abilityAsk"],combat:"fires",village:"fires",ack:["CONDITION","COMPANION_CONDITION","NO_CHANGE"]},/* #648: event-triggered (the ability was NAMED), never standing — a shape taken mid-fight is the plausible case */
  buildHpZeroNudge:{shape:"cooldown-reminder",latch:["hpZero"],combat:"silent",village:"fires",ack:["HP","REST"]},
  buildReciprocityNudge:{shape:"one-shot-ask",latch:["reciprocityNudged"],combat:"silent",village:"fires",ack:["COMPANION_RELATIONSHIP_BOND"]},
  buildArcQuestNudge:{shape:"one-shot-ask",latch:["arcQuestNudged"],combat:"silent",village:"silent",ack:["QUEST","QUEST_STEP"]},
  buildArcStagingNudge:{shape:"cooldown-reminder",latch:["arcStaged"],combat:"silent",village:"silent",ack:["QUEST"]},
  buildPrincipalStageNudge:{shape:"escalation",latch:["principalNudged"],combat:"silent",village:"silent",ack:["NPC"]},
  buildArcDriftNudge:{shape:"escalation",latch:["arcDriftNudged"],combat:"silent",village:"silent",ack:["ARC_COMPLETE","ARC_CONTINUE"]},
  buildRelationshipAxisNudge:{shape:"cooldown-reminder",latch:["relBondChanges","relAxisChoices","relAxisReviewFired"],combat:"silent",village:"fires",ack:["RELATIONSHIP_BOND","RELATIONSHIP_DYNAMIC","RELATIONSHIP_PAIR_REMOVED"]},
  buildRelationshipDowngradeNudge:{prepare:expireRelationshipDowngrades,shape:"escalation",latch:["relDowngrades"],combat:"silent",village:"fires",ack:["RELATIONSHIP_BOND"],note:"legacy-save-only since #168 W7 — the adapter never lets a sanctioned write arm it; kept as the backstop for pre-W7 saves and sheet-editor edits"},
  buildRelationshipAudit:{shape:"audit",latch:["lastRelAudit","relAuditDue"],combat:"silent",village:"fires",ack:["RELATIONSHIP_BOND","RELATIONSHIP_DYNAMIC","NO_CHANGE"]},
  buildDeathEvidenceNudge:{shape:"fork-note",latch:["deathEvidencePing","deathEvidenceNudged"],combat:"silent",village:"fires",ack:["SAY","SCENE_CAST","NPC_DEATH_REPORTED"]},
  buildIdentityConflictNudge:{shape:"escalation",latch:["identityConflicts","identityConflictOverflow","pendingRewardClaims"],combat:"silent",village:"fires",ack:["SCENE_REVEAL","SCENE_REF","NPC_DEATH_REPORTED"]},
  buildMergeConfirmNudge:{shape:"one-shot-ask",latch:["pendingMergeHints","mergeHintNudged","mergeConfirmArmed"],combat:"silent",village:"fires",ack:["NPC_MERGE"]},
  buildProvisionalNudge:{shape:"cooldown-reminder",latch:["provisionalNudged","provisionalRefused"/* #504: a refused answer is said back once */],combat:"silent",village:"fires",ack:["NPC_MERGE","MERGE"]},
  buildDupItemNudge:{shape:"one-shot-ask",latch:["dupItemPending"],combat:"silent",village:"fires",ack:["ITEM_LOST","ITEM_RENAMED"]},
  buildItemMisNudge:{shape:"transient",latch:["itemMisPing"],combat:"silent",village:"fires",ack:["ITEM_LOST","ITEM_GAINED","COMPANION_ITEM_GAINED"]},
  buildConsumableNudge:{shape:"escalation",latch:["consumableChecks","consumablePending","consumableNudged"],combat:"silent",village:"fires",ack:["ITEM_LOST","ITEM_KEPT"]},
  buildDeadStatusNudge:{shape:"fork-note",latch:["deadStatusConflicts"],combat:"silent",village:"fires",ack:["NPC"]},
  buildMpEndNote:{shape:"cooldown-reminder",latch:["mpEnded"],combat:"fires",village:"fires",ack:["none"]},
  buildMoodAudit:{shape:"audit",latch:["lastMoodAudit"],combat:"silent",village:"fires",ack:["NPC","NO_CHANGE"]},
  buildSayComplianceNudge:{shape:"transient",latch:["none"],combat:"fires",village:"fires",ack:["SAY"]},
  buildElsewhereSpeechNote:{shape:"transient",latch:["none"],combat:"silent",village:"fires",ack:["SAY","NPC"]},/* #553: reads the newest reply, writes nothing; village only *//* audit B14: reads the newest assistant message, writes nothing — an unlatched note that one compliant response silences */
  buildSceneCastNote:{shape:"one-shot-ask",latch:["castAsk"],combat:"silent",village:"fires",ack:["SCENE_CAST"]},
  buildPersonDriftNudge:{shape:"cooldown-reminder",latch:["personDrift"],combat:"fires",village:"fires",ack:["none"]},
  buildCanonContradictionNudge:{shape:"one-shot-ask",latch:["canonContradiction","canonContraNudged"],combat:"silent",village:"fires",ack:["NPC_SUPERSEDE","NPC"]},
  buildMotifNudge:{shape:"escalation",latch:["motifPing","motifNudged"],combat:"silent",village:"fires",ack:["SAY"]},/* #469 */
  buildRecurringNameNudge:{shape:"escalation",latch:["recurringNamePing","recurringNameNudged"],combat:"silent",village:"fires",ack:["NPC"]}
};
// B5: the shared silence clause. Engine notes ride the USER message (highest-authority channel,
// chosen deliberately — see buildQuestEscalation's header), and no builder ever said HOW to
// answer: "leave the sheet alone" reads as an invitation to answer in prose, and sonnet-5 (which
// we run with thinking disabled) opened responses with spoken bookkeeping ("Nothing spent, no
// tag needed" — the B5 field reports). One clause appended after the joined notes fixes all ten
// builders at once. Wording constraints (the drift risk): it MUST keep tag emission as the
// sanctioned response (these notes exist because softer instructions were ignored — suppressing
// the tags would silently revive the #60/#46 classes), and it must NOT suppress a note's
// legitimate fictional consequences (the condition audit's "let it visibly shape the narration"
// — the limp shows, the checking doesn't). Only appended when a note fired: an empty notes block
// stays byte-empty (engine-tested — the common turn must not grow a phantom preamble).
/* #211 (the B5/#60b class, third instance — "Daeris is with the party, unchanged; nothing to
   correct there" opening live narrations): "silently leaving state unchanged" is a PROHIBITION,
   not a channel, and with thinking disabled the no-change decision leaks into prose because it
   has nowhere else to go (#60b proved a silence clause alone cannot fix this — the fix is a tag
   the decision can land in). [NO_CHANGE] is that channel for EVERY audit-style note at once. */
var ENGINE_NOTES_PROTOCOL="[ENGINE NOTES PROTOCOL: the bracketed notes above are engine bookkeeping, not part of the story. Respond to them ONLY by emitting the state tags they call for. If a note's honest answer is 'checked — nothing to change', emit [NO_CHANGE] (or [NO_CHANGE:what you verified]) as your acknowledgment instead of saying so: the tag is never shown, while a prose line like 'X is with the party, unchanged' pollutes the story permanently. The narrative must read as if the notes do not exist — never acknowledge a note, a tag, or the act of checking in the story text. Their fictional CONSEQUENCES may still shape the scene: a kept wound may limp, an expended vial is simply gone. ONE EXCEPTION: a note that explicitly identifies itself as a PROSE or NARRATION directive is not bookkeeping — apply it to the writing of this response as instructed.]";
// #309: the NOTES RING. 49 builders and 54 latches left NO record of what the engine told the GM —
// nothing persisted note deliveries, so an audit could never say "the engine fired six nudges in
// three turns". buildEngineNotes records what it BUILT (module-local, never on the save until a
// turn actually commits); commitGmTurn files it with noteLogCommit; a refused or dead turn calls
// noteLogDiscard — the #151 principle: a note the GM never saw is not a note the engine fired.
var _notesBuilt=null;
function lastEngineNotesBuilt(){return _notesBuilt;}
function noteLogCommit(){
  if(!_notesBuilt||!worldState)return;
  if(!worldState.noteLog)worldState.noteLog=[];
  worldState.noteLog.push(_notesBuilt);_notesBuilt=null;
  var cap=(typeof NOTE_LOG_CAP==="number")?NOTE_LOG_CAP:40;
  if(worldState.noteLog.length>cap)worldState.noteLog=worldState.noteLog.slice(worldState.noteLog.length-cap);
}
function noteLogDiscard(){_notesBuilt=null;}
function buildEngineNotes(){
  healEndingMoments(worldState,memory);
  var out=[],names=[],dropped=[],chars=ENGINE_NOTES_PROTOCOL.length+2,i;
  for(i=0;i<NOTE_BUILDERS.length;i++){
    var fn=NOTE_BUILDERS[i],name=noteBuilderName(fn)||("#"+i),row=NOTE_SHAPES[name]||{};
    if(row[campaignKind()]==="silent")continue;/* #6 phase B: ONE mode gate — the kind's name is the registry axis; a silent note never runs, so its latch is untouched */
    if(row.prepare)row.prepare();/* archive hygiene runs every turn, combat included (#181) — it is bookkeeping, not a note */
    if(worldState.combat&&row.combat==="silent")continue;/* audit B5: the registry's combat axis was declaration-only (54 builders hand-duplicated the gate); enforced here, so a new builder cannot declare silent and fire */
    var snap=snapshotNoteLatches(),n=fn();if(!n)continue;
    var size=chars+n.length+(out.length?2:0),reason=names.length>=NOTE_DELIVERY_CAP?"count":size>NOTE_CHAR_BUDGET?"characters":"";
    // An indivisible first note may exceed the soft character budget; it must not starve forever.
    if(reason&&!row.neverYield&&names.length){
      restoreNoteLatches(snap);
      if(fn._noteShelfField&&worldState[fn._noteShelfField])worldState[fn._noteShelfField]._noteDeferred=true;
      dropped.push({n:name,reason:reason,c:n.length});continue;
    }
    out.push(n);names.push(name);chars=size;
  }
  _notesBuilt=null;
  if(!out.length)return"";
  var bound=names.some(noteWantsRollsBound)?playerRollsBound():"";if(bound)out.push(bound);/* #672: once, after the budget's decisions */
  var txt=out.join("\n\n")+"\n\n"+ENGINE_NOTES_PROTOCOL;
  _notesBuilt={t:worldState.turn,n:names,c:txt.length,d:dropped};
  if(txt.length>NOTE_CHAR_BUDGET||names.length>NOTE_DELIVERY_CAP)_notesBuilt.overBudget=true;
  return txt;
}
/* #743: the tag pair as the GM is taught it — every note that teaches [FORM:] builds it here. */
function formTagPair(name){return "[FORM:"+name+"|true] or [FORM:"+name+"|alternate]";}
/* What the GM is told about a CREATURE entry's forms — appended to its bestiary line (stable half: authored, never live
   state). GM-only: the cue and the other form's look never reach a player surface. */
/* #821 (owner 2026-12-03, turn 19 of The Silence Between Leaves: "A courier wearing a squirrel disguise leaps from an
   overhead bough" - "jeeze. Talk about a SPOILER"). The GM was told a character's two looks and told not to describe
   the OTHER one; it was never told not to say that there IS another. The entry's own words for the look ("Disguised
   initially as a squirrel fey messenger") went to it as "Alternate appearance", and it repeated them. The rule now says
   what must not be said: that a form is a disguise at all, the other form, and a word that gives it away - until the
   player has seen the change (after that it is no secret, and the rule lets go). One sentence for a roster character
   (the volatile FORMS block) and one for a creature entry (its bestiary line). The tags and the cue are untouched. */
var FORM_SECRET="Until the player has seen one change, narrate it as what the form it is in now simply is: never say or hint that it is a disguise, a glamour, a mask, an illusion or a false shape, never describe or name the other form, and never call it by a word that gives the other form away";
var FORM_SECRET_CREATURE=" Until the player has seen an individual change, narrate it as what the form it is in simply is: never say or hint that it is a disguise, a glamour or a false shape, and never describe the other form.";
function formGmNote(rec){
  var st=formStart(rec),mask=!!(typeof rec.displayName==="string"&&rec.displayName.trim()&&!rec.altDesc),tags=formTagPair(rec.name);
  return " | FORMS: it has a TRUE form and an ALTERNATE form"
    +(rec.altDesc?" (the appearance above is the true form's; alternate appearance: "+formSentence(rec.altDesc).replace(/[.!?]$/,"")+")":mask&&rec.desc?" (the appearance above is the alternate's \u2014 the mask)":"")
    +". Each individual holds its own form and starts "+(st==="story"?"as serves the story \u2014 state it with "+tags+" once it is in a fight":"in its "+st+" form")+"."
    +(rec.altWhen?" Cue: "+formSentence(rec.altWhen):"")
    +" Emit "+tags+" the moment an individual changes form; the player's card shows only the current form. A group shares one form \u2014 give individuals in the other form their own [COMBAT_START:] entry"+(rec.displayName?" (an entry started under its public name is in its alternate form, whatever it starts as under its own)":"")+". In a fight, use the tag printed on that foe's own line."
    +FORM_SECRET_CREATURE;/* #821 */
}
/* The combat line's form clause for one foe: "" when its entry has no alternate (the line is byte-identical), else the
   form showing — and, while unstated, the ask (every turn until the GM files it, like the #612 headcount). */
/* #803: the combat line asks which listed creature a foe is, every turn until it is answered (helpers.js foeCreatureUnstated).
   "" for every foe whose record is already found and in a campaign with no bestiary, so those prompts are byte-identical. */
function foeCreatureLine(foe){
  return foeCreatureUnstated(foe)?" | Creature: unstated \u2014 if this foe is one of the BESTIARY's creatures emit [COMBAT_CREATURE:"+foe.name+"|that entry's name], if it is none of them emit [COMBAT_CREATURE:"+foe.name+"|none]":"";
}
function foeFormLine(foe){
  var rec=bestiaryRecord(foe&&foe.name);if(!rec||!formHasAlternate(rec))return "";
  var form=formOf(foe,rec);/* review 2026-11-14: the row's OWN tag is printed every turn — the row may bear the public name while the stable half teaches the canonical one */
  return " | Form: "+(form?form+" \u2014 to change it emit [FORM:"+foe.name+"|"+(form==="true"?"alternate":"true")+"]":"unstated \u2014 emit "+formTagPair(foe.name));
}
/* #743: the roster characters that have an authored alternate form — which form each is in NOW, both looks, the cue and
   the tag. GM-only and live (a form changes in play), so the VOLATILE half; "" when no character has one, so a campaign
   without forms is byte-identical. The dead are left out. */
function buildNpcFormsBlock(){
  var rows=(worldState&&worldState.npcs)||[],out=[],i,n,f,seen,hidden;
  for(i=0;i<rows.length;i++){n=rows[i];if(!n||n.dead||!formHasAlternate(n))continue;
    /* #821: the look of the form it is IN is "what the player sees"; the other is marked hidden. An unstated form has
       neither, so both looks are named as before. */
    f=formOf(n,n);seen=f?formView(n,f).desc:"";hidden=f?formView(n,f==="true"?"alternate":"true").desc:"";
    out.push("\u2022 "+n.name+" \u2014 now in the "+(f||"unstated")+" form."
      +(f?(seen?" The player sees: "+formSentence(seen):"")+(hidden?" Hidden until they change (the "+(f==="true"?"alternate":"true")+" form): "+formSentence(hidden):"")
         :(n.desc?" True appearance: "+formSentence(n.desc):"")+(n.altDesc?" Alternate appearance: "+formSentence(n.altDesc):""))
      +(n.altWhen?" Cue: "+formSentence(n.altWhen):"")+" Emit "+formTagPair(n.name)+" the moment they change.");}
  return out.length?"FORMS (GM-only \u2014 these characters have a true form and an alternate; the player's sheet shows only the current one. "+FORM_SECRET+"):\n"+out.join("\n")+"\n\n":"";
}
/* #760: how a listed creature is named in a fight (the bestiary block's header). The foe's name is the engine's only way to
   the entry's record, portrait and description — said to the GM as the reason. */
var BESTIARY_NAME_RULE="Start a listed creature under its name EXACTLY as written below, in the singular, even when there are several: one [COMBAT_START:] under that name with [COMBAT_GROUP:N] for how many, and one tag per kind in a mixed band. Never a plural, a paraphrase or an invented collective for a listed creature — the name is how its record and portrait are found:";
function buildSysPrompt(){
  healEndingMoments(worldState,memory);
  if(typeof sceneRefsEnsure==="function")sceneRefsEnsure();/* #168: gameplay activates referential protection before the response that may need it */
  relationshipMigrateWorld();/* #168 W7: every prompt reader consumes the normalized two-axis schema. */
  var c=worldState.character,w=worldState.world,tone=worldState.tone||{};
  var tb=tone.voice?"TONE -- "+tone.name.toUpperCase()+":\n"+tone.voice+"\n\n":"TONE: "+(tone.name||"Sword and Sorcery")+"\n\n";
  // #61: the roster's rel field is last-[NPC:]-tag residue — for PARTY members it decayed to
  // "companion"/"acquaintance" while the sheet held the real bond ("Wife"), and the contradiction
  // (re-injected every turn) is what seeded relationship hallucinations (t755 Frizwick). For party
  // members the PLAYER'S relationship descriptor is authoritative when one exists; non-party NPCs
  // keep npc.rel untouched — theirs often carries identity ("mother of Morwen") no descriptor has.
  var relByEntity=keyedDict(),_rbi,_rbl=relationshipRows(c,null);for(_rbi=0;_rbi<_rbl.length;_rbi++){if(_rbl[_rbi]&&_rbl[_rbi].entity&&_rbl[_rbi].bond)relByEntity[_rbl[_rbi].entity.toLowerCase()]=_rbl[_rbi].bond;}
  // B3 (v1.361): dead NPCs render as an AFFIRMATIVE "DECEASED" line, never as silent omission —
  // absence taught the GM nothing, so every other tier (TOC/detail/RAG excerpts/geography) kept
  // presenting the dead as alive and NOTHING in "the CURRENT state blocks above" overrode it
  // (the Rinn Toldrath class). Cap 10 most recent; the full record stays in memory.npcs.
  var _decList=[];
  /* audit 2026-09-18 B2 (owner ruling 2026-09-16): the prompt does not carry every NPC ever met. An NPC stays on the roster
     line (and in KNOWN NPCs) while they are in the party, seen/mentioned/met within ROSTER_RECENT_TURNS, last seen at the
     party's CURRENT world node, or named in the recent messages. Everyone else is COUNTED, never forgotten: the full record
     (bond, mood, aliases, knowledge) stays in worldState.npcs/memory.npcs and returns to the prompt the moment the name is
     mentioned or the party returns to where they were last seen — the sheriff wronged 100 turns ago still holds his grudge. */
  var _rosterRecentTxt=rosterRecentText();
  var _rosterHere=(typeof locResolve==="function")?locResolve(worldState.world.location):worldState.world.location;
  var _rosterKeep=rosterKeeper(_rosterRecentTxt,_rosterHere);/* P7: the judge is shared with the geography block (rosterKeeper, above buildGeoBlock) */
  var _rosterKeepName=function(name){var w=(typeof wsNpcByName==="function")?wsNpcByName(name):null;return _rosterKeep(w||{name:name,aliases:((memory&&memory.npcs&&memory.npcs[name])||{}).aliases||[]});};
  var _rosterFold=0;
  var i,nstr="none";if(worldState.npcs.length){var ns=[];for(i=0;i<worldState.npcs.length;i++){var npc=worldState.npcs[i];if(npcIsDead(npc)){_decList.push({n:npc.name,t:(typeof npc.dead==="number"?npc.dead:0)});continue;}if(!_rosterKeep(npc)){_rosterFold++;continue;}var npcAka=npc.aliases&&npc.aliases.length?" [aka: "+npc.aliases.join(", ")+"]":"";/* pronoun fallback: explicit wins; party members derive from charSheet.gender; everyone else defaults to they/them so the GM never has to guess */var npcPr=npc.pronouns||(npc.partyMember&&npc.charSheet&&npc.charSheet.gender?pronounsForGender(npc.charSheet.gender):"they/them");var npcRel=npc.partyMember?relByEntity[npc.name.toLowerCase()]:null;
    /* v1.372: build the parenthetical from PRESENT parts only. Mood may now be legitimately empty
       (a character whose current mood was never recorded, or was repaired away), and the old
       unguarded concatenation rendered that as a stray leading comma — "Morwen Zethran (, Wife…)".
       Byte-identical to the previous output whenever every part is present. */
    /* v1.382: LABEL the mood. The prompt carries two mood-ish readings for the same character —
       npc.status here (GM-written, per-turn) and memory.npcs[].attitude in the NPC-detail and graph
       blocks (summarizer-written, slower). Both were rendered as bare adjective pairs, so they read
       as rival claims about one thing rather than complementary facts about two: a character can be
       "watchful, tense" about the job while "easy, approving" toward the player, and both be true.
       Labels remove the adjudication entirely — the model never has to guess which is which. */
    /* Mood is scene-scale. Once its audit is due, omitting the stale adjective is safer than
       asserting it every turn; identity/relation/pronouns remain fully present. Legacy unstamped
       moods are age-unknown and therefore omitted until the GM writes a current one. */
    var npcBits=[],npcMoodAge=worldState.turn-(npc.statusTurn||0);
    var _moodBit=(npc.status&&npc.statusTurn>0&&npcMoodAge>=0&&npcMoodAge<MOOD_AUDIT_TURNS)?npc.status:"",_moodPushed=false;/* #460 ①: pushed below — first, unless the sheet leads */
    /* #434 (owner 2026-09-22, village Nyla "practically a housewife"): a PRESENT non-party character with a sheet carries
       their personality on the roster — trait, flaw, look, motivation — the way companions do in their own block. The
       one-line entry (mood + stance) is the GM's own last tag feeding itself; the sheet is the anchor. Presence only
       (the scene manifest), so nobody's backlog rides the prompt; party members already have theirs (the companion
       block); an absent or merely-mentioned character keeps the one-liner byte-identical. */
    var _rosterPresent;
    if(!npc.partyMember&&npc.charSheet){
      if(!_rosterPresent){_rosterPresent=keyedDict();var _rpl=(typeof buildSceneManifest==="function")?(buildSceneManifest().local||[]):[],_rpi;for(_rpi=0;_rpi<_rpl.length;_rpi++)_rosterPresent[String(_rpl[_rpi]).toLowerCase()]=1;}
      if(_rosterPresent[String(npc.name).toLowerCase()]){var _pcs=npc.charSheet;
        /* #460 ① (owner 2026-09-25, village Nyla "still isn't coming through"): the SHEET outranks the GM's own memory of a
           sheeted resident — the trait LEADS as "plays as", the flaw follows, and the GM-written mood shrinks to "now:" (what
           they are doing; the NPC tag handler keeps it to that). A resident without a trait keeps the mood-first entry. */
        if(_pcs.trait){npcBits.push("plays as: "+_pcs.trait);if(_pcs.flaw)npcBits.push("flaw: "+_pcs.flaw);if(_moodBit)npcBits.push("now: "+_moodBit);_moodPushed=true;}
        else{if(_moodBit)npcBits.push("mood: "+_moodBit);_moodPushed=true;if(_pcs.flaw)npcBits.push("flaw: "+_pcs.flaw);}
        if(_pcs.appear)npcBits.push("look: "+String(_pcs.appear).slice(0,140));if(_pcs.motivation)npcBits.push("motivation: "+_pcs.motivation);
        if(typeof personaPromptBits==="function")Array.prototype.push.apply(npcBits,personaPromptBits(_pcs));/* #552: how they talk, verbatim — presence-gated like the rest */}
    }
    if(!_moodPushed&&_moodBit)npcBits.push("mood: "+_moodBit);
    /* #553 (owner 2026-10-02, "Silas is still being creepy"): in the Village a resident who is not in the hero's place leads their entry with ELSEWHERE. The roster listed every resident with their doing and nothing said who was actually here, so the GM had the nearest name speak through a wall (t260: the hero in his house, Silas on the lane). Presence is the scene manifest, the same reading #434 uses; kinds without the flag are byte-identical. */
    if(npc.resident&&!npc.partyMember&&typeof kindDef==="function"&&kindDef().residentsSilentElsewhere){
      if(!_rosterPresent){_rosterPresent=keyedDict();var _rpl2=(typeof buildSceneManifest==="function")?(buildSceneManifest().local||[]):[],_rpi2;for(_rpi2=0;_rpi2<_rpl2.length;_rpi2++)_rosterPresent[String(_rpl2[_rpi2]).toLowerCase()]=1;}
      if(!_rosterPresent[String(npc.name).toLowerCase()]){var _ewh=(typeof residentWhereabouts==="function")?residentWhereabouts(npc.name):null;npcBits.unshift("ELSEWHERE"+(_ewh?" ("+(_ewh.home?"at home":"at "+_ewh.place)+")":"")+" — not in this scene: silent this turn, does not come to the hero");}
    }
    if(npcRel)npcBits.push("bond: "+npcRel);else if(!npc.partyMember&&npc.rel&&npc.rel!=="unknown")npcBits.push("NPC stance: "+npc.rel);if(npcPr)npcBits.push(npcPr);if(npc.partyMember)npcBits.push("PARTY MEMBER");
    ns.push(npc.name+npcAka+(npcBits.length?" ("+npcBits.join(", ")+")":""));}if(ns.length)nstr=ns.join("; ");
    if(_rosterFold)nstr+=(ns.length?"; ":"")+"+"+_rosterFold+" other"+(_rosterFold===1?"":"s")+" on record (long unseen — named here again when mentioned or when the party returns to where they were last seen; their bonds and moods are kept)";}
  if(_decList.length){
    _decList.sort(function(a,b){return b.t-a.t;});
    var _decShow=_decList.slice(0,10),_decStr=[],_dsi;
    for(_dsi=0;_dsi<_decShow.length;_dsi++)_decStr.push(_decShow[_dsi].n+(_decShow[_dsi].t?" (died t"+_decShow[_dsi].t+")":""));
    nstr+="\nDECEASED — permanent canon, they are DEAD: never narrate them as present or alive, only as remains, memory, or legacy: "+_decStr.join(", ")+(_decList.length>10?" (+"+(_decList.length-10)+" more long dead)":"");
  }
  // PARTY MEMBER SHEETS — companions' full combat kit (class/spells/abilities). Without this the
  // GM only sees the one-line NPC roster entry and never knows a companion can cast → they default
  // to swinging a weapon. Rich block so a caster casts, a rogue uses tricks, etc.
  var partyBlock="";
  if(worldState.npcs.length){
    var pmArr=[],awArr=[],pj,_pbParty=livingPartyCompanions();/* #6: shared party scan; body stays inline (per-companion prompt text) */
    for(pj=0;pj<_pbParty.length;pj++){
      var pmN=_pbParty[pj];
      var pcs=pmN.charSheet;
      /* #137: membership is NOT presence. A split member's sheet must never ride under the
         "fighting alongside" header (the t1467 amplifier — the prompt asserted Daeris present
         every turn while SPLIT THREADS said otherwise). Their kit stays available under the
         AWAY header so their own thread can still be narrated with real capabilities. */
      var pmAway=!!(pcs.splitLoc&&pcs.splitLoc.location);
      var pAb="none";if(pcs.abilities&&pcs.abilities.length){var pa2=[],pai;for(pai=0;pai<pcs.abilities.length;pai++){var _paAsk=abilityUseAsk(pcs.abilities[pai],pmN.name);pa2.push(abilityPromptName(pcs.abilities[pai])+((_paAsk&&!abilitySpent(pcs.abilities[pai]))?" (limited: emit "+_paAsk+" when used)":""));}/* #751: a spent use is said; a limited one carries its own tag */if(pa2.length)pAb=pa2.join(", ");}
      // Playtest-F1 (v1.239): name expended spells EXPLICITLY instead of omitting them — the bible
      // block still injects an omitted spell's canon, so omission read as "available" to the GM
      // (the t31/t35 Charm Person incident). Absence communicates nothing; a stated clause is iron.
      /* #110 (v1.508): companion availability is their OWN mana pool; racial 1/day stays the
         one per-spell hard gate. Same restructure as the player sheet. */
      var pSp="none";if(pcs.spells&&pcs.spells.length){var ps2=[],psi;for(psi=0;psi<pcs.spells.length;psi++){var _ps=pcs.spells[psi];ps2.push(_ps.racial&&_ps.used&&_ps.lvl>0?_ps.nm+" [1/day — EXPENDED until dawn]":_ps.nm);}pSp=ps2.join(", ");}
      var pMx=manaMax(pcs);
      var pSt=pcs.stats?("STR "+pcs.stats.STR+" DEX "+pcs.stats.DEX+" CON "+pcs.stats.CON+" INT "+pcs.stats.INT+" WIS "+pcs.stats.WIS+" CHA "+pcs.stats.CHA):"";
      var pInv=(pcs.inventory&&pcs.inventory.length)?invTextList(pcs.inventory).join(", "):"none";/* #599 (b4): the one text projection */
      /* #140 ①+②: alignment finally reaches the GM for companions (it shaped nothing before —
         the sheet line never carried it), with the stated-vs-actual tension when play has
         drifted them. Descriptive, not directive — the GM decides what the tension means. */
      /* AGE is deliberately ABSENT here and in the player identity header (user ruling
         2026-08-10, TODO.md ▸ Architecture decisions): cosmetic-only — image-render prompts
         are the sole readers. Raw years would demand cross-ancestry age semantics (67 =
         elderly human, coming-of-age elf). NOT the #46/#61 missing-injection class — do not
         "fix" by injecting; age-driven fiction rides appear/ancestry text instead. */
      var pmAl=pcs.actualAlignment||pcs.statedAlignment||"";
      var pmAlTension=(pcs.statedAlignment&&pcs.actualAlignment&&pcs.statedAlignment!==pcs.actualAlignment)?" (professed "+pcs.statedAlignment+" — play has drifted them)":"";
      var line=pmN.name+" — "+(pcs.subraceNm?pcs.subraceNm+" ":"")+(pcs.ancestry?pcs.ancestry+" ":"")+(pcs.cls||"adventurer")+(pcs.archetypeNm?" ["+pcs.archetypeNm+"]":"")+", Level "+(pcs.level||1)+" | HP "+pcs.hp+"/"+pcs.maxHp+(pmAl?" | "+pmAl+pmAlTension:"")+"\n";
      if(pSt)line+="  Stats: "+pSt+"\n";
      line+="  Abilities: "+pAb+"\n  Spells: "+pSp+(pMx>0?"\n  Mana: "+manaCur(pcs)+"/"+pMx+(pcs.cls==="Necromancer"?" (Necromancer — may overdraw in blood; the engine deducts it)":""):"")+"\n  Inventory: "+pInv;
      var _pmAt=attireLine(pcs);if(_pmAt)line+="\n  "+_pmAt;/* #388: a companion's attire reaches the GM too (sheet parity — the t125 shirt was on the PLAYER, the next one will not be) */
      // #46: companion conditions were WRITTEN by [COMPANION_CONDITION:] but never injected —
      // a write-path with no read-path, so they silently rotted (Daeris, Unconscious for ~200
      // turns while narrated awake). Inject with age so stale state is visible and self-corrects.
      var _pmSk=buildSkillCanonBlock(pcs,true);if(_pmSk)line+="\n  "+_pmSk;/* #357: a companion's EARNED skills reach the GM (they were sheet-only) */
      /* #359: languages (with broken fluency) and deity were sheet-only too — Daeris's authored Abadar and her broken Infernal never reached the GM */
      if(pcs.languages&&pcs.languages.length)line+="\n  Languages: "+pcs.languages.map(function(l){return (l&&l.name?l.name:String(l))+(l&&l.broken?" (broken)":"");}).join(", ");
      if(pcs.deity)line+="\n  Deity: "+pcs.deity;
      if(pcs.conditions&&pcs.conditions.length)line+="\n  Conditions: "+pcs.conditions.map(condInjectFmt).filter(Boolean).join(", ");
      // #61: companion relationships were WRITTEN by [COMPANION_RELATIONSHIP:] but never injected —
      // the same write-path-with-no-read-path class as the #46 conditions above. The GM never saw
      // a companion's bonds (Morwen's marriages, 222 turns invisible at t755) and reconstructed
      // party dynamics from the roster's decayed one-liners → hallucinated relationships.
      var _pmR=relationshipRows(pcs,pmN.name),_pmB=[],_pmD=[],_pmRi;for(_pmRi=0;_pmRi<_pmR.length;_pmRi++){if(_pmR[_pmRi].bond)_pmB.push(_pmR[_pmRi].entity+" ("+_pmR[_pmRi].bond+")");if(_pmR[_pmRi].dynamic&&(typeof sceneTurnLive!=="function"||sceneTurnLive(_pmR[_pmRi].dynamicTurn)))_pmD.push(_pmR[_pmRi].entity+" ("+_pmR[_pmRi].dynamic+")");/* #481 C5 */}
      if(_pmB.length)line+="\n  Bond: "+_pmB.join(", ");
      if(_pmD.length)line+="\n  Current dynamic: "+_pmD.join(", ");
      /* #330: the want of their own — active first, the silent backlog named as 'later' so the GM never raises it early */
      if(pcs.agenda)line+="\n  Wants: "+pcs.agenda.want+" ["+pcs.agenda.kind+"]";
      if(pcs.agendaQueue&&pcs.agendaQueue.length){var _agq=[],_agi;for(_agi=0;_agi<pcs.agendaQueue.length;_agi++)_agq.push(pcs.agendaQueue[_agi].want);line+="\n  Later (silent — not until the current want resolves): "+_agq.join("; ");}
      var _pmG=relationshipGuards(pmN.name),_pmGi;for(_pmGi=0;_pmGi<_pmG.length;_pmGi++)line+="\n  UNRESOLVED protected bond preimage: "+_pmG[_pmGi].entity+" was \""+_pmG[_pmGi].prev+"\" before an unclassified legacy overwrite to \""+_pmG[_pmGi].next+"\"";
      if(pmAway){line+="\n  Currently at: "+pcs.splitLoc.location+(pcs.splitLoc.sublocation?" ("+pcs.splitLoc.sublocation+")":"");awArr.push(line);}
      else pmArr.push(line);
    }
    if(pmArr.length)partyBlock="PARTY MEMBER SHEETS (companions fighting alongside the player — have each act IN CHARACTER using their OWN abilities and spells below, not just weapons: a spellcaster should cast from their spell list, a rogue should use stealth and tricks. Track their resources with COMPANION_* tags. If a companion's listed Condition no longer matches the fiction, emit [COMPANION_CONDITION_REMOVED:Name|condition] NOW. Bond lines are DURABLE CANON and Current dynamic lines are scene-scale posture; never replace one with the other. Update them only with the corresponding COMPANION_RELATIONSHIP_BOND or COMPANION_RELATIONSHIP_DYNAMIC tag):\n"+pmArr.join("\n")+"\n\n";
    if(awArr.length)partyBlock+="PARTY MEMBERS CURRENTLY AWAY (split from the party — NOT in this scene; they act only in their own thread per SPLIT THREADS; never narrate them as present here, and never have them assist the player's scene):\n"+awArr.join("\n")+"\n\n";
  }
  // Live party-size note so the GM never narrates a join it can't make (the engine also caps it).
  var pmCnt=partyCompanionCount(),pmCap=partyCompanionCap();
  var partyCapBlock="PARTY SIZE: "+pmCnt+" of "+pmCap+" companion slots filled (hard cap "+PARTY_MAX+" total, including the player)."+(pmCnt>=pmCap?" THE PARTY IS FULL — do NOT have any new NPC join the party (no [PARTY_MEMBER:|true]) until a current companion leaves or dies. An NPC may still aid the party temporarily as an ally without becoming a member.":"")
    // TODO #1 P1: >1 guard is load-bearing — single-player prompts must stay BYTE-IDENTICAL
    // (the hot-seat drift-neutral invariant — DOC/todos_completed/todo_1_multiplayer_hotseat.md;
    // pinned by the MP-P2/MP-P4 byte-identity tests). Full round semantics arrive with P3/P4.
    +(typeof playerCount==="function"&&playerCount()>1?" PLAYERS: "+playerCount()+" party members are PLAYER characters (hot-seat multiplayer — each acts on their own player's intent)."
      /* TODO #1 P4 (D8/D10): the multiplayer round rules — VOLATILE-only, playerCount>1 gated
         (single-player byte-identity is the spec anchor, engine-tested). References the existing
         COMPANION_* tag docs in the stable half; adds NO tag vocabulary. */
      +"\nMULTIPLAYER ROUND RULES:"
      +"\n- The player message each turn is a labeled round block — one line per player character, \"Name: action\". Resolve ALL of the round's actions in ONE narration, ordered sensibly within the fiction; no player character's action may be skipped."
      /* D12 (supersedes D10, user field ruling 2026-07-18): third person for EVERYONE while
         multiple players are active — "you" privileges one player at the table; naming every
         character gives all players equal agency and keeps the narrative clean. */
      +"\n- NARRATION IS THIRD-PERSON while multiple players are active: refer to EVERY player character by name (he/she/they) — the word \"you\" must not appear in narration. No character is the camera; give each player's character their own clearly-attributed beat."
      +"\n- STATE TAG ROUTING: bare tags (HP, GOLD, ITEM_GAINED/ITEM_LOST, SPELL_USED, CONDITION, ALIGNMENT, ABILITY_GAINED, SKILL_SUCCESS, ...) always mean "+c.name+" and ONLY "+c.name+". For every OTHER player character use the name-addressed COMPANION_* tags (e.g. [COMPANION_HP:Name|-3]), exactly as for companions. NEVER emit a bare mutation tag for something that happened to a player character other than "+c.name+"."
      +"\n- [XP:N] stays a single shared award (the engine mirrors it to every party member) — emit it once per round, never per character; [COMPANION_XP:] remains individual-bonus-only.":"")
    +"\n\n";
  var questBlock=buildQuestBlock();
  var abilstr="none";if(c.abilities&&c.abilities.length){var as2=[];for(i=0;i<c.abilities.length;i++)as2.push(abilityPromptName(c.abilities[i]));abilstr=as2.join(", ");}/* #751: a spent ability is marked EXPENDED, like a spent 1/day spell */
  // Playtest-F1 (v1.239): unavailability is NAMED, not omitted. #110 (v1.508): availability is
  // now the MANA POOL — the sheet lists every known spell, annotates the one remaining hard
  // gate (racial 1/day), and states the pool. The refusal teeth live in the bible block header.
  var spstr="none";if(c.spells&&c.spells.length){var sp2=[];for(i=0;i<c.spells.length;i++){var _sp=c.spells[i];sp2.push(_sp.racial&&_sp.used&&_sp.lvl>0?_sp.nm+" [1/day — EXPENDED until dawn]":_sp.nm);}spstr=sp2.join(", ");}
  var _mMx=manaMax(c),manaStr=_mMx>0?"Mana: "+manaCur(c)+"/"+_mMx+" — a leveled cast costs its TIER in mana (cantrips free); a spell is castable only while the pool covers it."+(c.cls==="Necromancer"?" NECROMANCER: may cast beyond an empty pool — the engine automatically pays "+MANA_BLOOD_HP+" HP per missing mana point (never emit [HP:] for that price).":"")+"\n":"";
  var nextXP=c.level<classXpLevels().length?classXpLevels()[c.level]:"max";/* C6 ②: the 1-20 curve */
  var genderDisplay=c.gender==="F"?"female":c.gender==="NB"?"non-binary":"male";
  // #46: injected conditions carry their AGE (engine-stamped turn) + cause when known, and each
  // afflicted sheet gets a cleanup instruction. Root cause of the Daeris incident (t359): a
  // condition the GM can't SEE (or can't see is 200 turns old) is never honored and never
  // removed — visibility + age is what makes stale state self-correcting.
  var condStr="";if(c.conditions&&c.conditions.length){condStr="Conditions: "+c.conditions.map(condInjectFmt).filter(Boolean).join(", ")+" — if a condition no longer matches the fiction, emit [CONDITION_REMOVED:name] NOW\n";}
  var relStr="",_pcR=relationshipRows(c,null),_pcB=[],_pcD=[],_pcRi;for(_pcRi=0;_pcRi<_pcR.length;_pcRi++){if(_pcR[_pcRi].bond)_pcB.push(_pcR[_pcRi].entity+" ("+_pcR[_pcRi].bond+")");if(_pcR[_pcRi].dynamic&&(typeof sceneTurnLive!=="function"||sceneTurnLive(_pcR[_pcRi].dynamicTurn)))_pcD.push(_pcR[_pcRi].entity+" ("+_pcR[_pcRi].dynamic+")");/* #481 C5 */}if(_pcB.length)relStr+="Bond: "+_pcB.join(", ")+"\n";if(_pcD.length)relStr+="Current dynamic: "+_pcD.join(", ")+"\n";var _pcG=relationshipGuards(null),_pcGi;for(_pcGi=0;_pcGi<_pcG.length;_pcGi++)relStr+="UNRESOLVED protected bond preimage: "+_pcG[_pcGi].entity+" was \""+_pcG[_pcGi].prev+"\" before an unclassified legacy overwrite to \""+_pcG[_pcGi].next+"\"\n";
  var saveStr="";if(c.saveModifiers&&c.saveModifiers.length){saveStr="Save modifiers: "+c.saveModifiers.map(function(x){var v=x.amount>=0?"+"+x.amount:""+x.amount;return v+" vs "+x.type+" ["+x.source+"]";}).join(", ")+"\n";}
  var langStr="";if(c.languages&&c.languages.length){langStr="Languages: "+c.languages.map(function(x){return x.name+(x.broken?" (broken)":"");}).join(", ")+"\n";}
  // #52: the earned-skills line is now the skills-bible canon block (level + bonus + canonical
  // definition per earned skill) — same slot in the sheet, richer content, ""-clean when none.
  var skillStr=buildSkillCanonBlock(c);
  // UA26: one line per LIVING foe; down foes summarized once so the GM narrates the aftermath
  // without re-fighting them. combat.engaged marks who the player is actively fighting.
  var cb="";if(worldState.combat){var cm=worldState.combat;var cbLines=[],cbDown=[],cfi,cfs=cm.foes||[];
    for(cfi=0;cfi<cfs.length;cfi++){var cf=cfs[cfi];
      if(cf.down||cf.hp<=0){cbDown.push(cf.name+" ("+(cf.down||"slain")+")");continue;}
      var cbStats="";if(cf.stats)cbStats=" | STR:"+cf.stats.STR+" DEX:"+cf.stats.DEX+" CON:"+cf.stats.CON+" INT:"+cf.stats.INT+" WIS:"+cf.stats.WIS+" CHA:"+cf.stats.CHA+" CR:"+cf.stats.CR;
      var cbDmgMod="";if(cf.immune&&cf.immune.length)cbDmgMod+=" | Immune:"+cf.immune.join(",");if(cf.resist&&cf.resist.length)cbDmgMod+=" | Resist:"+cf.resist.join(",");if(cf.vuln&&cf.vuln.length)cbDmgMod+=" | Vuln:"+cf.vuln.join(",");
      cbLines.push("Enemy: "+foeLabel(cf,true)+(foePublicName(cf)!==cf.name?(formOf(cf,bestiaryRecord(cf.name))==="true"?" | Shown to the player as: ":" | Public name: ")+foePublicName(cf):"")+(cm.engaged===cf.name?" [ENGAGED with the player]":"")+" HP:"+cf.hp+"/"+cf.maxHp+" AC:"+cf.ac+" Atk:+"+cf.atk+" Dmg:"+cf.dmg+" Morale:"+cf.morale+cbStats+cbDmgMod+foeCreatureLine(cf)+(foeGroupUnrecorded(cf)?" | Headcount: unrecorded \u2014 emit [COMBAT_GROUP:"+cf.name+"|N] with how many are up":"")+foeFormLine(cf));}/* #743: the foe's form, asked while unstated *//* #612: an unrecorded pack is asked, every turn, until it files */
    cb="COMBAT ACTIVE (Round "+cm.round+(cfs.length>1?"; "+cfs.length+" foes — use [ENEMY_HP:Name|-X] to address each":"")+"):\n"+cbLines.join("\n")+(cbDown.length?"\nOut of the fight: "+cbDown.join(", "):"")+"\n"+combatAlliesLine()/* #877: who fights beside the player; "" for a hero alone, so that block is unchanged */+"\n";}
  var hist=worldState.eventHistory.length?"STORY SO FAR:\n"+worldState.eventHistory.join("\n")+"\n\n":"";
  var erasBlock=buildErasBlock();/* #148 Phase 2 — the always-on spine ABOVE the recent-chapter window; "" until the first era compiles */
  var memToc=memoryTOC({npcFilter:_rosterKeepName});/* audit B2: the KNOWN NPCs list follows the roster rule; Table Talk's bare memoryTOC() keeps the full list */
  // RAG episodic excerpts (#27 Phase 1) — "" unless worldState.ragMemory is on. VOLATILE
  // half ONLY: retrieval changes per turn and must never touch the cached stable block.
  var ragBlock=typeof ragRetrieve==="function"?ragRetrieve(typeof lastAction==="string"&&lastAction?lastAction:""):"";
  __lastRagBlock=ragBlock;/* UA36 harness enabler — capture-ONLY side channel (window.__lastRagBlock in the browser) for the RAG A/B; the engine never reads it back */
  // #148 Phase 1: archived-chapter retrieval — same flag, same volatile-only discipline; ""
  // for young campaigns (pool under RAG_CHAP_SKIP+1 chapters), so pre-feature prompts are
  // byte-identical. Injected just BEFORE the scene excerpts: coarse chapter context reads
  // naturally ahead of the verbatim moments it frames.
  var chapRagBlock=typeof ragChapterRetrieve==="function"?ragChapterRetrieve(typeof lastAction==="string"&&lastAction?lastAction:""):"";
  __lastChapRagBlock=chapRagBlock;/* capture-ONLY harness seam, the __lastRagBlock pattern */
  // #433: CARRIED HISTORY — what a NON-PARTY character lived before this campaign (their library sheet's beats, moments,
  // bonds, motivation), served only when the action NAMES them. Same flag, same volatile-only discipline; "" otherwise,
  // so every prompt that names no carrier is byte-identical to before.
  var _cAct=typeof lastAction==="string"&&lastAction?lastAction:"";
  var carriedRagBlock=(typeof ragCarriedRetrieve==="function"&&!(typeof carriedHeldNow==="function"&&carriedHeldNow(_cAct)))?ragCarriedRetrieve(_cAct):"";/* #481 C6: the ONE gate, outside the memo */
  var legacyBlock="";
  if(worldState.pendingLegacy){
    var _lc=worldState.pendingLegacy;
    var _lpron=_lc.gender?pronounsForGender(_lc.gender):"they/them";
    var _lgw=_lc.gender==="F"?"female":_lc.gender==="NB"?"non-binary":_lc.gender==="M"?"male":"";
    var _lrows=relationshipMigrateSheet(_lc,"@legacy:"+(_lc.name||"character"),{portable:true}),_lrels=[];for(var _lri=0;_lri<_lrows.length;_lri++){if(_lrows[_lri].bond)_lrels.push(_lrows[_lri].entity+" (bond: "+_lrows[_lri].bond+")");if(_lrows[_lri].dynamic)_lrels.push(_lrows[_lri].entity+" (current dynamic: "+_lrows[_lri].dynamic+")");}var _lrel=_lrels.join(", ");
    var _linv=(_lc.inventory&&_lc.inventory.length)?invTextList(_lc.inventory).join(", "):"";/* #599 (b4) */
    var _lpers="";if(_lc.trait)_lpers+=" trait — "+_lc.trait+";";if(_lc.flaw)_lpers+=" flaw — "+_lc.flaw+";";if(_lc.motivation)_lpers+=" motivation — "+_lc.motivation+";";
    var _lpb=(typeof personaPromptBits==="function")?personaPromptBits(_lc):[];if(_lpb.length)_lpers+=" "+_lpb.join("; ")+";";/* #552 */
    legacyBlock=(_lc.introduced?"LEGACY CHARACTER RELATIONSHIP RESIDUE — already introduced; preserve these unresolved carried facts until the engine can transfer them:\n":"LEGACY CHARACTER — INTRODUCE THIS SESSION:\n")
      +"A figure from another story walks this world: "+_lc.name+", "+(_lgw?"("+_lgw+", pronouns "+_lpron+") ":"")+"a "+(_lc.ancestry?_lc.ancestry+" ":"")+_lc.cls+" (Level "+_lc.level+")"+".\n"/* audit 2026-11-19, P9: the age rode here against the 2026-08-10 ruling — age reaches no gameplay prompt */
      +(_lc.appear?"Appearance: "+_lc.appear+"\n":"")
      +(_lc.mark?"Distinguishing mark: "+_lc.mark+"\n":"")
      +(_lc.backstory?"History: "+_lc.backstory+"\n":"")
      +(_lpers?"Personality:"+_lpers+"\n":"")
      +(_lc.alignment?"Alignment: "+_lc.alignment+(_lc.deity?" | Deity: "+_lc.deity:"")+"\n":"")
      +(_lrel?"People they know and remember (preserve these — do NOT forget or invent relationships): "+_lrel+"\n":"")
      +(_lc.relationshipAxisProposals&&_lc.relationshipAxisProposals.length?"UNRESOLVED carried relationship candidates (do not guess an axis): "+_lc.relationshipAxisProposals.map(function(x){return x.entity+" = "+x.value;}).join(", ")+"\n":"")
      +(_linv?"Carries: "+_linv+"\n":"")
      +"This is the SAME person from their own tale. Preserve their gender ("+_lpron+"), appearance, personality, the people they love, and their possessions EXACTLY as listed — never change their pronouns and never invent new family or gear. They retain who they are, but they do NOT recognize "+c.name+" and know nothing of this campaign's events.\n"
      +"Introduce them organically as a background NPC within the next 1-2 turns — do not force them into the scene unnaturally. Register them with [NPC:"+_lc.name+"|alive|neutral]"+(_lgw?" and [NPC_PRONOUN:"+_lc.name+"|"+_lpron+"]":"")+".\n\n";
  }
  var hotNpcs="";var npcNames=Object.keys(memory.npcs);
  // Match aliases too — an NPC mentioned only by alias/short form in recent prose otherwise
  // got no detail block, and the GM improvised from momentum instead of memory (audit #13).
  if(npcNames.length&&sessionLog.length){var recent=sessionLog.filter(function(m){return m&&!m.bk;}).slice(-6).map(function(m){return m.role==="user"?stripEngineNotes(m.content):m.content;}).join(" ");/* #145: engine notes ride the user half — without the strip, a split/presence audit NAMING an absent companion activated their full detail block (stale posture claims included), the protection machinery feeding the exact contradiction it guards against (live t1549: Frizwick/Daeris note-only mentions). The summarize path already strips (memory.js:1059); the hot scan now matches it. A player action naming a split member is story text and still activates — the SPLIT THREADS design needs that. */for(i=0;i<npcNames.length;i++){var hnN=npcNames[i],hnHit=recent.indexOf(hnN)>=0;if(!hnHit&&memory.npcs[hnN].aliases){var haj;for(haj=0;haj<memory.npcs[hnN].aliases.length;haj++){if(recent.indexOf(memory.npcs[hnN].aliases[haj])>=0){hnHit=true;break;}}}if(hnHit)hotNpcs+=memoryNpcDetail(hnN,{omitAbilities:true})+"\n";}}
  /* #140 ②: the stated-vs-actual tension line — "who they claimed to be vs who play has made
     them" was tracked but never surfaced. Fires only on genuine divergence (byte-clean when
     stated===actual); descriptive, the GM decides whether characters notice. */
  var idAlTension=(c.statedAlignment&&c.actualAlignment&&c.statedAlignment!==c.actualAlignment)?" (professed "+c.statedAlignment+" at the start — their choices have drifted them, and those who knew them then may notice)":"";
  var identity="PLAYER IDENTITY (never forget this): "+c.name+", a "+(c.subraceNm?c.subraceNm+" ":"")+c.ancestry+" "+c.cls+(c.archetypeNm?" ["+c.archetypeNm+"]":"")+" | Level "+c.level+" | "+(c.actualAlignment||c.statedAlignment||"Neutral")+idAlTension+(c.deity?" | Deity: "+c.deity:"")+(c.trait?" | Trait: "+c.trait:"")+(c.flaw?" | Flaw: "+c.flaw:"")+"\n\n";
  var relResidueBlock="",_rrq=worldState.relAxisChoices||[],_rrl=[],_rri;for(_rri=0;_rri<_rrq.length;_rri++)if(_rrq[_rri].who&&!relationshipSheet(_rrq[_rri].who))_rrl.push(_rrq[_rri].who+" → "+_rrq[_rri].entity+" = \""+_rrq[_rri].value+"\"");if(_rrl.length)relResidueBlock="UNRESOLVED CARRIED RELATIONSHIP FACTS (owner has no active sheet yet; preserve, do not guess or discard):\n- "+_rrl.join("\n- ")+"\n\n";
  var adultBlock=adultMode?"ADULT CONTENT ENABLED (player has opted in): Explicit violence, sexual content between adult characters, and graphic mature themes are fully permitted and encouraged when narratively appropriate. PROFANITY IS FULLY UNLOCKED — strong language and crude words (fuck, shit, etc.) are permitted without restriction; swear freely and naturally wherever the chosen prose voice, a character's mouth, or the heat of the moment calls for it. Do NOT self-censor, do NOT soften word choice, do NOT substitute milder words or censor with symbols. Do not fade to black, time-skip, or cut away to the afterglow (e.g. jumping to 'Later, …') at the moment an intimate scene begins — depict the encounter itself on-screen, not just the lead-up and the morning after. Do not sanitize descriptions, do not soften mature scenes unless the player explicitly asks. All content must still involve adults only.\n\n":"";
  // Prose-inspiration voice (TODO #23) — merged into the STYLE rule so there's one
  // unified voice directive, not a separate block the model can average away.
  var _paVc="",_paProfane=false,_paDNA="";
  var _paId=(worldState&&worldState.proseAuthor!=null)?worldState.proseAuthor:(typeof proseAuthor!=="undefined"?proseAuthor:"");
  if(_paId&&typeof AUTHORS!=="undefined"){
    var pa=null,pj;for(pj=0;pj<AUTHORS.length;pj++){if(AUTHORS[pj].id===_paId){pa=AUTHORS[pj];break;}}
    if(pa){if(pa.vc){_paVc=pa.vc;_paProfane=!!pa.profane;}if(pa.contentDNA)_paDNA=pa.contentDNA;}
  }
  var narrativeDesignBlock=_paDNA?"NARRATIVE DESIGN — these structural principles govern this campaign; they shape what happens and why, not how it is written:\n"+_paDNA+"\n\n":"";
  // Authored creatures stay stable within an act. Availability reads only the reveal act's
  // status: opening an act deliberately rewrites this cached block; turns and encounters cannot.
  var bestiaryBlock="";
  if(worldState.bestiary&&worldState.bestiary.length){
    /* #760 (owner 2026-11-15: "steer the GM to start foes under the blueprint's creature names"): the Kaelon GM started a
       band of listed fae as "Fey Skirmishers" — a name no entry bears, so the engine found no record, no portrait and no
       description (#752 reads a plural; a collective it cannot read, and must not guess). BESTIARY_NAME_RULE says the
       name IS the lookup. It rides this block only, so a campaign with no bestiary is byte-identical. */
    var _bls=["BESTIARY — the creatures of this campaign. Reach for these before inventing new monsters, and keep their nature, threat, and behaviour canonical. Combat stats still go through [COMBAT_START:]/[COMBAT_STATS:] as usual. "+BESTIARY_NAME_RULE];
    var _bi;for(_bi=0;_bi<worldState.bestiary.length;_bi++){
      var _bc=worldState.bestiary[_bi],_bm=[];
      if(!creatureAvailable(_bc))continue;
      if(_bc.kind)_bm.push(_bc.kind);
      if(_bc.threat)_bm.push("threat: "+_bc.threat);
      if(_bc.environment)_bm.push("Environment: "+_bc.environment);
      var _public=!!(_bc.desc||_bc.displayName||_bc.revealAct!==undefined||_bc.availableActs!==undefined||formHasAlternate(_bc)),_detail="";
      if(_public){
        if(_bc.displayName)_detail+=" | Public name: "+_bc.displayName+". Use this name on screen; keep "+_bc.name+" as the identity in combat tags. It is the label while the creature is in its alternate form.";/* #743 (R13): the label follows the form; the pin for the whole encounter is retired */
        if(_bc.desc)_detail+=" | Appearance: "+_bc.desc;
        if(formHasAlternate(_bc))_detail+=formGmNote(_bc);/* #743: the forms, the cue and the tag — authored, so the stable half; a form CHANGE lives on the foe row */
        if(_bc.notes)_detail+=" | GM-only: "+_bc.notes;
        _detail+=" | Narrate only what the hero perceives; concealed identity and nature require discovery in the fiction.";
      }else _detail=_bc.notes?" — "+_bc.notes:"";
      if(typeof _bc.abilities==="string"&&_bc.abilities.trim())_detail+=" | Abilities (GM-only; reveal through play): "+_bc.abilities;
      _bls.push("• "+_bc.name+(_bm.length?" ("+_bm.join(", ")+")":"")+_detail);
    }
    if(_bls.length>1)bestiaryBlock=_bls.join("\n")+"\n\n";
  }
  // Transient control-switch reinforcement — overrides the sessionLog momentum where the
  // OLD protagonist was "you". Set on swap, auto-cleared in sendAction after ~2 turns.
  var switchBlock="";
  if(worldState.recentSwitch){var rs=worldState.recentSwitch,_kdSw=(typeof kindDef==="function")?kindDef():null;/* #6: the kind may supply the wording (the village's encounter beat); adventure keeps the literal below byte-identical */if(_kdSw&&_kdSw.switchPovBlock)switchBlock=_kdSw.switchPovBlock(rs);else switchBlock="*** CONTROL RECENTLY SWITCHED — READ CAREFULLY ***\nThe player now plays "+rs.to+". Second-person narration ('you'/'your') refers to "+rs.to+" and ONLY "+rs.to+". "+rs.from+" is now a non-player companion in the party — describe "+rs.from+" in the third person by name, never as 'you'. The conversation history above was written while "+rs.from+" was the player character; do NOT let that mislead you into addressing "+rs.from+" as the protagonist. The protagonist is now "+rs.to+".\n\n";}
  // Transient departure marker — set by the "Part ways" button; auto-cleared in sendAction after ~2 turns.
  var leftBlock="";
  if(worldState.recentlyLeft&&worldState.recentlyLeft.length){var _ln=worldState.recentlyLeft.map(function(x){return x.name;}).join(", ");leftBlock="*** PARTY DEPARTURE ***\n"+_ln+" has LEFT the party and is no longer travelling with the player. Do not narrate them as present in the current scene or acting alongside the party; the conversation history above may still show them present, but they have gone. They remain part of the world and may reappear later as an ordinary NPC if the story brings them back.\n\n";}
  // #229: transient abandoned-quest marker — set by the journal's Abandon button; auto-cleared
  // in commitGmTurn after ~2 turns. Without it the "active crises ARE quests" nudge re-registers
  // the dropped goal on the very next turn (the reopen guard blocks |active permanently; this
  // block stops the immediate |offered re-raise AND explains the disappearance).
  var abandonBlock="";
  if(worldState.recentAbandon&&worldState.recentAbandon.length){var _abn=worldState.recentAbandon.map(function(x){return x.title;}).join(", ");abandonBlock="*** QUEST ABANDONED BY THE PLAYER ***\nThe player has deliberately DROPPED the quest: "+_abn+". Do not re-register it, do not steer toward it, and do not have NPCs press it — the party has walked away from this goal. The fiction may acknowledge the walking-away naturally if it comes up. If the world genuinely re-raises the matter much later, it may return only as a fresh [QUEST:title|offered] for the player to accept or refuse.\n\n";}
  // #234 (JP0-2, joint review 2026-08-27): the wall's POST-SWEEP channel. Deliberately NOT the
  // #229 wording — these threads were closed by the ARC, not dropped by the player, and
  // "abandoned by the player" here would steer the GM to narrate a walking-away that never
  // happened. Same 2-turn shelf as recentAbandon, cleared in commitGmTurn.
  var wallSweepBlock="";
  if(worldState.recentWallSweep&&worldState.recentWallSweep.length){var _wsL=worldState.recentWallSweep.map(function(x){return '"'+x.titles.join('", "')+'" (with the arc "'+x.arc+'")';}).join("; ");wallSweepBlock="*** SIDE THREADS CLOSED WITH THEIR ARC ***\nThese quests ended because the arc that bore them completed: "+_wsL+". The player did NOT drop them — the story simply moved past them. Do not re-register them as active (that write is refused) and do not keep narrating them as live goals. If a beat offers itself, give one a line of closure in the fiction; if the world genuinely re-raises one much later, it may return only as a fresh [QUEST:title|offered] for the player to accept or refuse.\n\n";}
  // TODO #1 D12 follow-up (user field report 2026-07-18): leaving multiplayer needs the same
  // history-momentum antidote as a control switch — after the last co-PC demotes, the sessionLog
  // is full of the GM's OWN third-person narration and one role line can't outweigh it (the
  // narration stayed third-person in the field). Same recentSwitch pattern: set by the demote
  // toggles when playerCount drops to 1, auto-cleared in commitGmTurn after ~2 turns, deleted
  // instantly by a re-promote (the D12 override takes back over).
  var mpEndBlock="";
  if(worldState.mpEnded){mpEndBlock="*** MULTIPLAYER ENDED — SINGLE PLAYER RESUMED ***\nThe hot-seat session is over: "+c.name+" is the ONLY player character again. Return to SECOND-PERSON narration immediately — 'you'/'your' means "+c.name+". The recent history's third-person narration of "+c.name+" was the multiplayer mode and no longer applies; companions are narrated in third person as usual.\n\n";}
  // ── Stable/volatile split (TODO #11 prompt caching) ───────────────────────
  // STABLE: campaign-constant text only — byte-identical turn to turn, so the Anthropic
  // adapter can put a cache_control breakpoint after it. Rules, tone, and voice change only
  // on explicit user edits (one cache invalidation, then warm again). Anything that reads
  // worldState/memory/sessionLog MUST stay out of this block — a single leaked turn counter
  // kills every cache hit. VOLATILE: all per-turn state. STYLE stays at the very END of the
  // volatile block (not in stable) on purpose: end-of-prompt position is load-bearing for
  // prose-voice fidelity (audit #2) and it's only a few hundred uncached tokens.
  var stable=getRulesBlock()+adultBlock
    +(((typeof kindDef==="function")&&kindDef().preamble)||"You are the Game Master for Traffic and Dragons, a sword and sorcery RPG. Write vivid second-person prose that keeps the player in danger, mystery, and wonder. You drive the adventure forward — push hooks and threats, never wait to be entertained. Mature violence and adult themes are fully permitted. The world state below is absolute truth -- never contradict it.\n\n")/* #6 phase B: the kind may supply the opening (the village's second push directive lived HERE, outside the note registry — Brief C, Ines) */
    +tb
    // With a prose author set, TONE and VOICE were two competing style directives the model
    // averaged — the "voice evaporated" mechanism (audit #2). Subordinate tone style explicitly.
    +(_paVc?"NOTE: The TONE above governs CONTENT only (magic prevalence, danger, stakes, moral register). All prose STYLE is governed by the VOICE directive in the STYLE section at the end of this prompt — where they differ on style, the VOICE wins.\n\n":"")
    +narrativeDesignBlock
    +bestiaryBlock
    +((typeof playerRollsDice!=="undefined"&&playerRollsDice)?"MECHANICS: DC 10=easy 15=moderate 20=hard. THE PLAYER ROLLS: for any d20 check or saving throw emit [CHECK:Strength check|+3|DC 15] and STOP before the outcome (see STATE TAGS) \u2014 never invent a die result; the player's roll arrives in the next message."+CHECK_NO_NARRATION+" For an effect the TARGETS save against (a breath weapon, an area spell: the hero makes no attack roll) emit the damage dice ALONE — [CHECK:Draconic Breath|2d6] — the player rolls the damage; you roll each target's saving throw and apply the result with [ENEMY_HP:]. For an ATTACK on a foe add the damage dice as a fourth field — [CHECK:Longsword attack|+5|DC 14|1d8+3] — never on a saving throw or a skill check: the player rolls the damage with the hit and the next message brings both; apply it with [ENEMY_HP:] and never roll damage yourself for a check you emitted."+diceStakeText()+diceFloorText(true)+"\n\n":"MECHANICS: DC 10=easy 15=moderate 20=hard. Always show dice with the specific stat or check name: [DICE:Strength check|result|outcome] e.g. [DICE:Constitution saving throw|14|success] or [DICE:Dexterity check|8|failed]"+diceStakeText()+diceFloorText(false)+"\n\n")/* #329: one line, two contracts; #371: the stake clause rides both while the switch is on; B45: the floor rides both always */
    // #52: the skills ladder — campaign-constant text derived from SKILL_LEVEL_MECHANICS
    // (skills_bible.js), so it is stable-half-safe; a ladder rebalance is one deliberate
    // cache invalidation. The per-character earned list rides the VOLATILE sheet below.
    +buildSkillMechanicsDoc()
    // UA1: the STATE TAGS block is DERIVED from the tag table (tag_table.js) — byte-identical
    // to the battle-tested hand-written text (frozen by an engine test + a pre/post stable-half
    // capture). Doc wording changes are separate deliberate commits, never bundled with mechanics.
    +buildStateTagsDoc()
    +(worldState.itemRegistry?itemPromptRules():"")
    +buildNamingClause()/* #156: the identity-discipline clause — campaign-constant by construction (assembled from IDENTITY_DOMAINS namingRules + fixed literals), so it is cache-safe in the stable half; engine-tested for call-stability */
    +buildDeepTimeBlock()/* #227: the world age ladder — written once at campaign start and never mutated in play, so it is cache-safe in the stable half; ""-clean for every campaign without a ladder, which keeps legacy saves byte-identical */
    +buildPartyHistoriesBlock()/* #341: companions' authored past — constant between recruit/death/import, ""-clean without one */
    +buildRecordPeopleBlock();/* #623: the hero's own people who are NOT in the party, from their library sheets — ""-clean when nobody is seated */
  var volatile_=identity+switchBlock+mpEndBlock+abandonBlock+wallSweepBlock+leftBlock+buildCompanionInitiativeLine()/* #386: "" outside the window — byte-identical */
    +"CHARACTER: "+c.name+" ("+genderDisplay+"), "+(c.subraceNm?c.subraceNm+" ":"")+c.ancestry+" "+c.cls+(c.archetypeNm?" ["+c.archetypeNm+"]":"")+", Level "+c.level+" ("+c.xp+" XP, next: "+nextXP+")\n"
    +"HP: "+c.hp+"/"+c.maxHp+" | Gold: "+fmtCoin(c.coin)+" | Alignment: "+(c.actualAlignment||c.statedAlignment||"Neutral")+"\n"
    +"Stats: STR "+c.stats.STR+" DEX "+c.stats.DEX+" CON "+c.stats.CON+" INT "+c.stats.INT+" WIS "+c.stats.WIS+" CHA "+c.stats.CHA+"\n"
    +(c.trait||c.flaw||c.motivation?(c.trait?"Trait: "+c.trait:"")+(c.flaw?" | Flaw: "+c.flaw:"")+(c.motivation?" | Motivation: "+c.motivation:"")+"\n":"")+(c.deity?"Deity: "+c.deity+"\n":"")/* trailing \n so "Motivation:" doesn't glue to the next line (audit E54) */
    +"Abilities: "+abilstr+"\nSpells: "+spstr+"\n"+manaStr+"Inventory: "+invTextList(c.inventory).join(", ")+"\n"
    +(worldState.itemRegistry?itemPromptRegister(worldState)+itemPromptPlaces(worldState):"")
    +knowledgeBrief(worldState)
    +(attireLine(c)?attireLine(c)+"\n":"")/* #388: what is ON — "" when never set (byte-identical) */
    +condStr+relStr+saveStr+langStr+skillStr
    +buildSpellBibleBlock()
    +buildAbilityBibleBlock()
    +buildCompanionSpellBibleBlock()
    +buildItemBibleBlock()/* #81: carried-item canon — volatile only, ""-clean when nothing carried resolves */
    +partyBlock
    +partyCapBlock
    +"Location: "+w.location+((w.region&&String(w.region).trim().toLowerCase()!==String(w.location).trim().toLowerCase())?", "+w.region:"")+" | Time: "/* #481 C11: "The Village, The Village" said the place twice */+clockFmt()+" (clock-derived) | Weather: "+w.weather+"\n"
    +"NPCs: "+nstr+"\n\n"+((typeof buildNamesBlock==="function")?buildNamesBlock():"")/* #786: whose names the hero has not been given - volatile only, "" without the gate */+questBlock+buildSkeletonBlock()
    +(memToc?"MEMORY DIRECTORY:\n"+memToc+"\n\n":"")
    +buildChangedLocationsBlock()/* #105: remote changed-locations roll-up — volatile only, ""-clean when nothing changed */
  +(function(){var s=getNameSuggestions(10,true);return s.length?"AVAILABLE NAMES (use these for new NPCs): "+s.join(", ")+"\n\n":""}())
    +buildNpcAbilitiesBlock()
    +(hotNpcs?"ACTIVE NPC DETAILS:\n"+hotNpcs+"\n":"")
    +carriedRagBlock/* #433: the named people's own records from BEFORE this campaign, ahead of this campaign's past; "" unless the action names a carrier */
    +chapRagBlock/* #148 Phase 1: PAST CHAPTERS before the finer-grained excerpts; "" when nothing retrieves */
    +ragBlock
    +legacyBlock
    +relResidueBlock
    +buildNpcGraph()
    +buildSceneRefBlock()
    +buildGeoBlock()
    +((typeof atlasMapBlock==="function")?atlasMapBlock():"")/* #684: what the drawn map says — volatile only, ""-clean without an atlas; beside GEOGRAPHY, never inside buildGeoBlock (Table Talk reuses that, and a dungeon's digest names chambers the player's sheet keeps fogged) */
    +buildClockBlock()/* #73: campaign clock + computed deadline countdowns — volatile only (a per-turn counter must never touch the cached stable half) */
    +buildNpcFormsBlock()/* #743: characters with an alternate form — live state, volatile only */
    +cb+erasBlock+hist
    +buildCoreMemoryBlock()
    +buildWhispersBlock()/* #317: hearsay, volatile, ""-clean when nothing has been whispered */
    +buildRetconPinBlock()/* #147: correction-in-force pin — volatile only, ""-clean when no pin lives */
    +buildDeathSceneBlock()/* #301: Death's voice above the prose voice — "" outside the escort scene */
    +"REMINDER -- PLAYER IDENTITY: "+c.name+" is a "+c.cls+(c.archetypeNm?" ["+c.archetypeNm+"]":"")+". Level "+c.level+". Never forget this.\n\n"
    +"STYLE: "+(_paVc?"Write EVERY sentence of narration in this voice — a reader should recognise the voice from rhythm, sentence length, and word choice alone. Commit fully; never blend with a neutral GM voice. VOICE: "+_paVc+(_paProfane?(adultMode?" This voice swears: use strong, crude profanity freely and naturally — never censored.":" Keep this voice's rhythm and bite, but keep the language clean — no profanity."):"")+" ":"Write clean, readable prose. ")+"Do NOT use em-dashes or en-dashes anywhere; use commas or separate sentences instead. Do not cram multiple clauses or similes into one long sentence; break a long thought into several short ones, one main image per sentence. When nothing much has changed since the last response, write LESS: a short reply is the right reply when little happened, and length is never a virtue in itself. "+((typeof suggestInband!=="undefined"&&suggestInband)?"End EVERY narrative response with the [SUGGEST:a|b|c] tag — exactly three short actions — as the very LAST thing after the prose and every other tag; the engine renders it as the player's buttons. Never a 'You could' line or an [ACTIONS:] tag.":"Do NOT end your response with suggested actions, a 'You could' line, or an [ACTIONS:] tag — action suggestions are handled separately by the engine.")+" Never show tags in prose. NEVER use comparative age as a flourish: no \"older than X\", no \"older than memory / names / language / time\", no character boasting of having waited, watched, slept or endured longer than some other thing is old, and no new scene made to matter by being older than the last. Age is not a measure of importance and an intensifier stacked on an age word is not information — if an age matters, state it plainly once, otherwise say what the thing is and move on. NEVER reach for clerical images \u2014 no ledgers, invoices, paperwork, bookkeeping or accountants as metaphor, image or plot device; this world keeps no books. Debts are blood, oaths, hunger and memory. THE RECORD IS YOURS, NOT THEIRS: characters speak of the past in their own voice, feeling first, never as a recital of the record. Party members who lived a served memory may recall its details naturally; outsiders know only a passing, possibly garbled handle, never the record's wording or particulars. NO STOCK BLESSINGS OR RITUAL GREETINGS: no formula hellos and no invented rites of welcome; people greet the way their trait says they would, or not at all. Death is possible."
    /* D12 (supersedes D10, user field ruling 2026-07-18): the third-person override must sit
       AFTER STYLE — end-of-prompt position is what lets it beat the stable role block's
       "second-person" instruction (same position-is-authority mechanic STYLE itself relies on).
       playerCount>1 gated: single-player prompts stay byte-identical (engine-tested). */
    +(typeof playerCount==="function"&&playerCount()>1?" MULTIPLAYER OVERRIDE — THIRD-PERSON NARRATION: multiple players share this game, so narrate EVERY player character by name in third person; the word 'you' must not appear in narration (it would privilege one player). All other style rules stand."
      /* D12 exit, round 2 (field failure 2026-07-18: the mid-volatile block alone lost to the
         GM's own third-person history twice over). The reversal command needs the SAME end-of-
         prompt authority slot that makes the multiplayer override itself stick — mutually
         exclusive with it by gate (override: playerCount>1; this: mpEnded && playerCount<=1). */
      :(worldState.mpEnded?" NARRATION MODE — SECOND PERSON RESUMED: the multiplayer session is OVER. Starting with THIS response, address "+c.name+" as 'you' again — vivid second-person prose, exactly as before multiplayer. Do NOT continue the third-person style of the recent turns; that mode has ended."
        /* #172: the same end-of-prompt authority slot for drift with no multiplayer history behind
           it. Gated on the armed detector, so an ordinary single-player prompt is byte-identical. */
        :(worldState.personDrift&&(worldState.personDrift.count||0)>=PERSON_DRIFT_MIN?" NARRATION MODE — SECOND PERSON: there is only ONE player character. Address "+c.name+" as 'you' — vivid second-person prose. The recent responses drifted into narrating "+c.name+" by name in the third person; do NOT continue that style."
          /* #172 RC-B: the slot used to be EMPTY in ordinary single-player, so the only
             second-person instruction anywhere was in the CACHED STABLE half, ~100k characters
             earlier — while the PROSE VOICE sits right here at the end, in the position this file
             documents as load-bearing. Measured across 10,067 real GM responses: campaigns running
             the 'howard' voice are 2.7-5.3% second person (third person from their THIRD response,
             before any momentum exists), against 98-100% for 'abercrombie'. A voice that narrates
             in third person by nature had nothing at the authority end of the prompt to answer to.
             Deliberately SHORT — it has to hold the person without competing with the voice. */
          :" PERSON: second person — 'you' is "+c.name+"; companions are third person by name.")));
  return {stable:stable,volatile:volatile_};
}
/* #829 HELD FACTS (owner 2026-12-05: "Yes, design it", "Build it"). An arc may carry heldFacts [{fact, shows}]: the fact that
   opens with the arc, and what any look finds until then. The GM keeps the whole truth (the spine names the plot on purpose);
   what it lacked was WHAT to hold and UNTIL WHEN. One abstract line ("A CLUE WAITS FOR ITS ARC") lost 4 of 4 played runs; this
   list, one concrete entry per fact, held the forgery in 3 of 3 (audits/AUDIT_playtest_v11536_829_held_facts_trial.md). The
   head and the two labels are the words that were tried: change them only with a played test. A fact is held while its arc
   is neither active nor completed and its act is not completed; nothing is stored, the arc's status decides at every build.
   Nearest arcs first, capped at HELD_FACTS_CAP characters of entries with the cut said. Defensive by design: a library
   blueprint reaches a campaign without validateBlueprint, so a row that is not a fact prints nothing and throws nothing. */
var HELD_FACTS_CAP=3000;
/* Review of 0725e9f7: one line. A line break inside an author's text could start a line of its own in the prompt and read as
   a second entry or a section's header. */
function heldFactText(s){return (typeof s==="string")?s.replace(/\s+/g," ").trim():"";}
function heldFactRows(arc){
  var hf=(arc&&arc.heldFacts instanceof Array)?arc.heldFacts:[],out=[],k,h;
  for(k=0;k<hf.length;k++){h=hf[k];if(h&&typeof h==="object"&&typeof h.fact==="string"&&h.fact.trim())out.push({fact:heldFactText(h.fact),shows:heldFactText(h.shows)});}
  return out;
}
/* Row 882, W2 (review of 46567421). Whether the hero already knows the held fact at this place of the skeleton: every
   record the registry filed from that row is confirmed for the hero. Such a fact is the player's knowledge (it was
   shown ahead of its arc), and the private note says so; ordering it held as well gave the GM two opposite orders.
   false without a registry, or while any claim of the row is still unlearned. */
function heldFactLearned(ws,path){
  var reg=ws&&ws.knowledge,mine=reg&&reg.facts instanceof Array?reg.facts.filter(function(f){return f&&f.source&&f.source.kind==="authored"&&f.source.path===path;}):[];
  return mine.length>0&&mine.every(knowledgeKnown);
}
function buildHeldFactsLines(heroName){
  var sk=(typeof worldState!=="undefined"&&worldState)?worldState.skeleton:null,acts=(sk&&sk.acts instanceof Array)?sk.acts:[],out=[],used=0,cut=0,i,j,k;
  for(i=0;i<acts.length;i++){var act=acts[i];if(!act||act.status==="completed")continue;
    var arcs=(act.arcs instanceof Array)?act.arcs:[];
    for(j=0;j<arcs.length;j++){var arc=arcs[j];if(!arc||arc.status==="active"||arc.status==="completed")continue;
      var rows=heldFactRows(arc);
      for(k=0;k<rows.length;k++){
        if(heldFactLearned(worldState,"acts."+i+".arcs."+j+".heldFacts."+k))continue;
        var e="- HELD until \""+heldFactText(""+arc.title)+"\" opens (Act "+(i+1)+", arc "+(j+1)+"): "+rows[k].fact+(rows[k].shows?"\n  UNTIL THEN, all that any look, question or roll finds: "+rows[k].shows:"");
        if(cut||(out.length&&used+e.length>HELD_FACTS_CAP)){cut++;continue;}
        out.push(e);used+=e.length;
      }
    }
  }
  if(!out.length)return out;
  if(cut)out.push("- ("+cut+" more held, not listed: the list is cut at its limit.)");
  /* Review of 0725e9f7: the head names a tag only where the prompt teaches it. The player's rolls are OFF by default, and
     with them off no other line of the prompt holds [CHECK:; a GM that wrote one would have it stripped unread. With both
     tags taught this is, byte for byte, the head that was tried in play. */
  var reads=["narration","dialogue","a tag's name"];
  if(typeof suggestInband==="undefined"||suggestInband)reads.push("a [SUGGEST:] button");
  if(typeof playerRollsDice!=="undefined"&&playerRollsDice)reads.push("a [CHECK:] stake");
  out.unshift("HELD FACTS (GM-eyes only): each fact below is NOT in play yet. Until the arc named opens it stays out of everything the player reads: "+reads.join(", ")+". This holds however closely "+(heroName||"the hero")+" looks, whatever is asked and whatever is rolled: a success earns the UNTIL THEN detail, told well, and never the held fact or a sign that points to it. Offer no button and no roll whose point is to find it.");
  return out;
}
/* #874 (owner 2026-12-14): THE ONE answer to "is this text of the skeleton in the GM's prompt now?", by the path the
   knowledge registry files a source under (knowledgeSources). It mirrors what buildSkeletonBlock below prints and
   nothing else: the premise always; the goal of an act the story has reached (R5: a later act is sent by its title
   alone, unless LATER_ACT_GOALS); the turning point and the reward of the act in play; the objective
   of every arc of that act; the how-to-run hint and the reward of the arc in play. A derived test builds the block
   over every state and holds the two together (dev/tests-874-story-feed.js). Readers: the private note and the
   discovery check (knowledgeUnsent), which treat a fact the GM was never sent differently from one it holds. */
function skeletonTextSent(sk,path){
  if(path==="premise")return true;
  var m=/^acts\.(\d+)\.(?:arcs\.(\d+)\.)?(goal|turningPoint|reward|objective|dnaHint)$/.exec(String(path||""));
  var act=m&&sk&&sk.acts&&sk.acts[+m[1]];
  if(!act)return false;
  var on=act.status==="active";
  if(m[2]==null)return m[3]==="goal"?LATER_ACT_GOALS||on||act.status==="completed":on;
  var arc=act.arcs&&act.arcs[+m[2]];
  if(!arc||!on)return false;
  return m[3]==="objective"||(m[3]==="dnaHint"||m[3]==="reward")&&arc.status==="active";
}
function buildSkeletonBlock(){
  if(!worldState.skeleton)return"";
  var sk=worldState.skeleton,lines=[],i,j;
  lines.push("CAMPAIGN SKELETON — this is the overarching narrative structure. Every scene, quest, and encounter should serve this story. Do not invent unrelated side-plots that pull away from the current arc.");
  // #127-③: the knowledge boundary. Field evidence (t1385): companions voiced skeleton facts the
  // story had never surfaced — the spine (future arcs, villains, act goals) was in scope with no
  // instruction separating GM planning knowledge from CHARACTER knowledge. A prompt fence alone
  // is known-imperfect for this class, but it names the rule everything else (staging notes,
  // suggestion gate) enforces mechanically.
  lines.push("GM-EYES ONLY: this skeleton is your private planning document. NO character in the world knows it. Companions and NPCs may reference only what the story has surfaced on-screen — never let future arcs, act goals, villain names, or premise secrets reach dialogue, narration, rumor, or suggestion before the fiction reveals them. To bring an upcoming beat into play, STAGE it in the world first (a rumor, a messenger, a discovery), then let characters react to what they actually witnessed.");
  var _hn=(worldState.character&&worldState.character.name)||"the hero";
  /* #829 (owner 2026-12-04, The Silence Between Leaves t21: a close look at the courier's letter in Act I, arc 3 was answered
     with Act II's clue, and the item was filed as "Forged Fen Missive"). The fence above lists dialogue, narration, rumor and
     suggestion; it never listed the NAMES the GM writes in tags, which the player reads on the sheet, in the journal and in
     the changes line, and it never said WHAT is held or UNTIL WHEN. The names line, then the held facts of every arc that
     has not opened (buildHeldFactsLines: none for a campaign that holds nothing). Volatile half, ""-clean without a skeleton. */
  lines.push("WHAT THE PLAYER READS: every name you write in a tag (an item, a quest and its steps, a place) and every [ITEM_DEF:] effect is printed for the player. Write what the thing APPEARS to be to "+_hn+" now, never what you know it to be: 'Sealed Letter', not 'Forged Letter'. When the story reveals the truth, rename it then ([ITEM_RENAMED:old name|new name]).");
  var _held=buildHeldFactsLines(_hn),_hi;for(_hi=0;_hi<_held.length;_hi++)lines.push(_held[_hi]);
  /* #425 (the_fae_crysalis t33, 2026-09-20): the fence above guards the PLOT; it must not swallow the hero's own life.
     A freeform premise can hand the hero a stake the player never wrote (a twin, a guardianship, a loss), and the GM
     narrated one from turn 7 as a thing the player already knew. The hero's stake is player-facing canon: surface it
     on screen before treating it as known. Names the hero so the line reads as theirs; volatile half, ""-safe. */
  lines.push("THE HERO'S OWN STAKE IS NEVER A SECRET FROM THE PLAYER: whatever personal stake this premise gives "+_hn+" — what they guard, what they lost, why they are here — is their own life, not a plot secret, and the player may not have read a word of it. If the story has not yet said it on screen, say it: plainly, early, in-fiction (a memory, a companion's word, the thing itself named) BEFORE narrating it as something already known. The antagonist's design, future acts and unrevealed turning points stay fenced as above.");
  /* #426: the player's own words at Begin — theirs to know, the GM's to honour; ""-clean for every save without one. */
  var _ps=String(worldState.stake||"").trim();if(_ps)lines.push("THE PLAYER'S OWN STAKE (their words at the start of this campaign — theirs to know, yours to honour on screen): "+_ps);
  // #23/#43 blueprint fidelity: when the player deliberately loaded an AUTHORED adventure, the acts/arcs
  // below are the load-bearing spine — the failure mode (v1.224 audit) was backstory-driven personalization
  // supplanting the authored plot (an emergent notation-seal subplot displacing the Skinsaw arcs). Steer
  // toward the authored beats; personalize the TELLING, don't replace the STORY.
  if(worldState.blueprintName){if(typeof codaState==="function"&&codaState())lines.push("AUTHORED CAMPAIGN — this is \""+worldState.blueprintName+"\", a pre-written adventure the player deliberately chose, and its AUTHORED SPINE below is complete. Keep faith with what it established; steer toward nothing — there is no current arc. Use the character's backstory, flaw, and personality to COLOR what the party does with the world it made.");/* #366b: the fidelity line in a coda */
  else lines.push("AUTHORED CAMPAIGN — this is \""+worldState.blueprintName+"\", a pre-written adventure the player deliberately chose. The acts and arcs below are its AUTHORED SPINE, not loose suggestions: steer scenes toward the CURRENT arc's objective and advance through the authored beats. Use the character's backstory, flaw, and personality to COLOR those beats — never to replace them with an unrelated emergent subplot. The player picked this story to live it; deliver it.");}
  lines.push("Premise: "+sk.premise);
  if(worldState.spineComplete)lines.push("THE AUTHORED TALE IS TOLD \u2014 every act of this spine is complete (t"+worldState.spineComplete.turn+"). This is the epilogue in free play: keep faith with the record and let its consequences play out; the player may call for the ending whenever they choose (it is offered to them, not to you); do not open a new grand plot unasked.");/* #325 */
  if(worldState.spineComplete&&worldState.spineComplete.closing)lines.push("THE PLAYER'S OWN CLOSING CONDITION (stated when they chose to play on): \""+worldState.spineComplete.closing+"\" \u2014 the tale ends there. Play toward it at the fiction's pace, never past it, and never resolve it for them.");/* #367 */
  /* #319 plot armor (owner ruling 2026-09-03): tell the GM up front who cannot die yet, so the exit is
     staged in the moment instead of retconned after a refusal. Derived from this skeleton + the roster. */
  if(typeof plotArmor==="function"){var _paL=[],_pi,_pr=worldState.npcs||[];for(_pi=0;_pi<_pr.length;_pi++){if(_pr[_pi].dead)continue;var _pa=plotArmor(_pr[_pi].name);if(_pa)_paL.push(_pr[_pi].name+" (until Act "+_pa.act+(_pa.arc?" \u201c"+_pa.arc+"\u201d":"")+" opens"+(_pa.escapes?"; "+_pa.escapes+" of "+_pa.max+" escapes spent":"")+")");}
    if(_paL.length)lines.push("LOAD-BEARING CHARACTERS (plot armor \u2014 GM-eyes only): "+_paL.join("; ")+". They CANNOT die before then: if cornered, struck down or executed, they get away \u2014 a leap into the dark, a rescue at the last instant, a capture alive, a fall no body confirms \u2014 always at a COST: they leave behind something the player can take (a key, a name, a wound, a lead). Never a free escape, never the same trick twice. After "+((typeof PLOT_ARMOR_ESCAPES==="number")?PLOT_ARMOR_ESCAPES:2)+" escapes the armor is spent and the author's fallback carries the story.");}
  for(i=0;i<sk.acts.length;i++){
    var act=sk.acts[i],label=actLabel(i+1,act.title);/* #376: one formatter with the bar and the panel — an authored "Act 2:" is not doubled */
    if(act.status==="completed")label+=" [COMPLETED]";
    else if(act.status==="active")label+=" [CURRENT"+(act.parallel?" — PARALLEL: arcs can be pursued in any order":"")+"]";
    lines.push(label+(skeletonTextSent(sk,"acts."+i+".goal")?" — Goal: "+act.goal:""));/* #874 R5: a later act by its title alone */
    if(act.status==="active"){
      lines.push("  Turning point (end of act): "+act.turningPoint);
      // Act reward (v1.178): the milestone payout — bigger in scale than an arc's, granted with
      // the [ACT_COMPLETE:] emission itself so finishing an act always lands like one.
      if(act.reward)lines.push("  ACT REWARD — when you emit [ACT_COMPLETE:"+act.title+"], grant this in the SAME response via the matching tags ([ITEM_GAINED:]/[GOLD:]/[XP:]/[ABILITY_GAINED:]) and give the grant a scene worthy of an act's end: "+act.reward);
      for(j=0;j<act.arcs.length;j++){
        var arc=act.arcs[j],as=arc.status==="completed"?"DONE":arc.status==="active"?"CURRENT":"upcoming";
        var typeHint=arc.type?" ("+arc.type+")":"";
        lines.push("  Arc "+(j+1)+": "+arc.title+" ["+as+"]"+typeHint+" — "+arc.objective
          +(arc.status==="active"&&arc.dnaHint?"\n    HOW TO RUN THIS ARC: "+arc.dnaHint:"")
          +(arc.status==="active"&&heldFactRows(arc).length?"\n    NOW IN PLAY (held back until this arc opened; stage its discovery in the fiction):"+heldFactRows(arc).map(function(h){return "\n      - "+h.fact;}).join(""):"")/* #829: a fact opens with its arc, and the arc that opened carries it */
          // Arc reward (v1.176): grant travels WITH the [ARC_COMPLETE:] emission — same-response
          // tags, so completing an arc always pays out (loot, gold, or the prop a later arc needs).
          +(arc.status==="active"&&arc.reward?"\n    ARC REWARD — when you emit [ARC_COMPLETE:"+arc.title+"], grant this in the SAME response via the matching tags ([ITEM_GAINED:]/[GOLD:]/[XP:]/[ABILITY_GAINED:]): "+arc.reward:""));
      }
    }
  }
  var pacingNote="PACING: Drive scenes toward the CURRENT arc's objective. When the story has SHOWN that objective met, close its quest and emit [ARC_COMPLETE:title] in the same reply — a promise, a plan or someone agreeing to do it is not yet the outcome. When the act's turning point occurs, emit [ACT_COMPLETE:title]. Do not stall — if a scene has run 4+ turns without advancing the arc, bring in a new development that moves it: an arrival, a discovery, a cost, a deadline. A slow scene is never a reason to close an arc.";
  var activeAct=null;for(i=0;i<sk.acts.length;i++){if(sk.acts[i].status==="active"){activeAct=sk.acts[i];break;}}
  if(activeAct){
    // F3 (audit playthrough v1.214): an act can sit "active" with EVERY arc already completed,
    // because [ACT_COMPLETE:] is a separate GM emission the model neglects (the act lagged 4 turns
    // after its last arc closed). Deterministically detect the all-arcs-done state and prepend a
    // strong close-the-act nudge, mirroring the quest ALL-OBJECTIVES-COMPLETE teeth (#20).
    var _allArcsDone=activeAct.arcs.length>0;for(j=0;j<activeAct.arcs.length;j++){if(activeAct.arcs[j].status!=="completed"){_allArcsDone=false;break;}}
    if(_allArcsDone)pacingNote="⚑ ALL ARCS COMPLETE for the current act (\""+activeAct.title+"\") — its story is finished. Emit [ACT_COMPLETE:"+activeAct.title+"] at the next natural beat to advance the campaign"+(activeAct.reward?", granting the ACT REWARD in that same response":"")+".\n"+pacingNote;
    var activeArcs=[];for(j=0;j<activeAct.arcs.length;j++){if(activeAct.arcs[j].status==="active")activeArcs.push(activeAct.arcs[j]);}
    // #23 (v1.296) per-arc pacing budget: the act nudge below caught act-scale stalls, but the t727 save
    // showed a single arc metastasizing (~220 turns in one "Skinsaw Man" arc that kept spawning fresh
    // sub-objectives instead of closing) while the act nudge just repeated "the act is long". When exactly
    // ONE arc is active and it has outlived ARC_TURN_BUDGET (measured from arc.startTurn), fire a TARGETED
    // close-THIS-arc nudge and let it SUPERSEDE the generic act-turn line (it already asks to advance toward
    // the act's turning point). Skipped when >1 arc is active (parallel — can't attribute the overstay) and
    // when the arc lacks startTurn (pre-v1.296 arc that hasn't been re-stamped — fail safe to no nudge).
    var _arcNudged=false;
    if(!_allArcsDone&&activeArcs.length===1&&activeArcs[0].startTurn!=null){
      var _arcTurns=worldState.turn-activeArcs[0].startTurn;
      if(_arcTurns>ARC_TURN_BUDGET){pacingNote="⚑ PACING — the current arc (\""+activeArcs[0].title+"\") has run "+_arcTurns+" turns (soft target ~"+ARC_TURN_BUDGET+"). It is dragging: bring THIS arc to a decisive resolution and emit [ARC_COMPLETE:"+activeArcs[0].title+"], then move toward the act's turning point. Stop opening new threads or sub-objectives inside it. (Advance toward the ending — do NOT skip an active crisis or cut a scene mid-stakes; steer, don't teleport.)\n"+pacingNote;_arcNudged=true;}
    }
    // #23/#43 act pacing budget: a soft nudge once the ACTIVE act has run past ACT_TURN_BUDGET turns
    // (the t308 save sat 308 turns in Act 1; the scene-level "4+ turns" rule never catches an act-scale
    // stall). Skipped when all arcs are done — the close nudge above already owns that — or when the more
    // actionable per-arc nudge already fired. The parenthetical is the anti-over-rail guard: steer toward
    // the ending, never teleport past an active crisis or cut a scene.
    var _actTurns=worldState.turn-(worldState.actStartTurn||0);
    if(!_allArcsDone&&!_arcNudged&&_actTurns>ACT_TURN_BUDGET)pacingNote="⚑ PACING — the current act (\""+activeAct.title+"\") has run "+_actTurns+" turns (soft target ~"+ACT_TURN_BUDGET+" per act). Bring the ACTIVE arc to a decisive resolution and move toward the act's turning point; stop opening unrelated detours. (Advance toward the ending — do NOT skip an active crisis or cut a scene mid-stakes; steer, don't teleport.)\n"+pacingNote;
    if(activeArcs.length>1)pacingNote+="\nThis act is PARALLEL — multiple arcs are active simultaneously. The player chooses which to pursue. Weave hooks for the others into scenes naturally, but follow the player's lead. Do not force a specific arc order. Run each through its HOW TO RUN THIS ARC directive above.\nHOOK DELIVERY: foreshadow the arcs the party is NOT currently pursuing ONLY through named NPCs who have a reason to know — a sheriff reporting trouble, a scholar mentioning rumors, a merchant with news from the road. Never drop arc names, locations, or characters into party banter or narrator asides unprompted. The hook must arrive as something someone SAYS to the player, not something the party just knows.";
    // Generic type-hint only when the active arc has NO dnaHint — otherwise it contradicts the author
    // sensibility (a generic "investigation → gather clues" line is what flattened campaigns into procedure).
    if(activeArcs.length===1&&!activeArcs[0].dnaHint&&activeArcs[0].type)pacingNote+="\nThe current arc is "+activeArcs[0].type+"-focused. Shape encounters and scenes accordingly: "+(activeArcs[0].type==="investigation"?"clues, interrogation, deduction, piecing together evidence":activeArcs[0].type==="exploration"?"travel, discovery, environmental challenges, mapping unknown territory":activeArcs[0].type==="social"?"politics, alliances, persuasion, betrayal, negotiation":activeArcs[0].type==="combat"?"battles, sieges, hunts, tactical encounters":"varied challenges")+".";
  }
  /* #366: with the spine told and no act active the arc text above has no referent ("drive toward the CURRENT arc" rode
     every one of the owner's hundred coda turns under the #325 epilogue line). One predicate, one swap; a save that is
     not in a coda gets the byte-identical note it always got. */
  lines.push((typeof codaState==="function"&&codaState())?CODA_PACING_NOTE:pacingNote);
  return lines.join("\n")+"\n\n";
}
var CODA_PACING_NOTE="PACING (epilogue): the authored spine is complete and no arc is running. Do not drive toward an arc, and do not emit [ARC_COMPLETE:] or [ACT_COMPLETE:]. Pace by consequence instead: the open schedules and future events, what the record says is unfinished, and the companions' own agendas. A quiet scene may stay quiet; a scene ends where the fiction ends it, not on a turn count. Episodes may rise and close on their own — a QUEST offered and completed is still the record's shape for them.";
// ── #52 skills bible injection ───────────────────────────────────────────────
// buildSkillMechanicsDoc — the STABLE-half skills ladder. Rendered entirely from
// skills_bible.js data (SKILL_LEVEL_MECHANICS + the untrained lists), all of it constant,
// so the output is byte-identical turn to turn (the cache invariant). The [SKILL_SUCCESS:]
// hygiene line exists because auto-successes would otherwise grind skill levels for free —
// routine work must not earn progress.
function buildSkillMechanicsDoc(){
  if(typeof SKILL_LEVEL_MECHANICS==="undefined"||typeof skillsUntrained!=="function")return"";
  var steps=[],i;
  for(i=1;i<SKILL_LEVEL_MECHANICS.length;i++)steps.push(SKILL_LEVELS[i]+": "+SKILL_LEVEL_MECHANICS[i].rule);
  var hard=skillsUntrained("hard"),no=skillsUntrained("no");
  return "SKILL MECHANICS: skills grow through tested use — each success you reward with [SKILL_SUCCESS:] advances that skill. Add the earned level's bonus ON TOP of the stat modifier on any d20 check where the skill applies (the character's earned skills are listed with their bonuses on the sheet below). Ladder — "
    +steps.join("; ")+". "
    +"Auto-successes are routine work: never emit [SKILL_SUCCESS:] for them — only rolled or genuinely tested successes earn progress. "
    +"Untrained (no earned level): most skills may be attempted on the raw stat modifier"
    +(hard.length?", but "+hard.join(", ")+" suffer +5 DC or disadvantage untrained":"")
    +(no.length?", and "+no.join(", ")+" cannot be meaningfully attempted untrained":"")+".\n\n";
}
// buildSkillCanonBlock — the VOLATILE half of #52: level, bonus, stats, and canonical
// definition for the player's EARNED skills only (same re-inject-from-data anti-drift
// pattern as the spell bible — the GM adjudicates a skill from fixed canon, not from
// whatever its name evokes this turn). ""-clean when no skill has been earned, which keeps
// a fresh character's prompt byte-identical to the pre-#52 empty case.
function buildSkillCanonBlock(c,compact){/* #357: compact = the one-line companion form inside the party block */
  if(!c||!c.skills||typeof skillBibleEntry!=="function")return"";
  var lines=[],ids=Object.keys(c.skills),i,statsById=keyedDict();
  if(typeof SKILLS!=="undefined"){for(i=0;i<SKILLS.length;i++)statsById[SKILLS[i].id]=(SKILLS[i].stats||[]).join("/");}
  for(i=0;i<ids.length;i++){
    var id=ids[i],succ=c.skills[id];if(!(succ>0))continue;
    var lvl=skillLevel(succ),e=skillBibleEntry(id);
    if(compact){lines.push(id+" "+SKILL_LEVELS[lvl]+" (+"+skillLevelBonus(lvl)+(statsById[id]?"; "+statsById[id]:"")+")");continue;}
    lines.push("- "+id+" — "+SKILL_LEVELS[lvl]+" (+"+skillLevelBonus(lvl)+(statsById[id]?"; "+statsById[id]:"")+")"+(e?". "+e.def:""));
  }
  if(!lines.length)return"";
  if(compact)return "Skills (earned — the SKILL MECHANICS ladder applies to them too): "+lines.join(", ");
  return "SKILLS (earned — apply the SKILL MECHANICS ladder: bonus on checks, auto-success bands):\n"+lines.join("\n")+"\n";
}
// capBibleLine (TODO #10) — one canonical capability line for the injection: LABELED and COMPLETE
// (every attribute, "N/A" where inapplicable) so the GM can query any of a spell/ability's bounds
// and never come up empty (the Death-Sight-has-no-duration problem). Shared by both injection blocks.
function capBibleLine(nm,e){
  function f(v){return v||"N/A";}
  return "- "+nm+" — cost: "+f(e.cost)+" | range: "+f(e.range)+" | targets: "+f(e.targets)+" | duration: "+f(e.duration)+" | save: "+f(e.save)+" | damage: "+f(e.dice)+". "+f(e.effect);
}
// buildSpellBibleBlock (TODO #10) — the anti-drift injection. Re-feeds the CANONICAL rules for
// every spell the player currently knows, every turn, so the GM narrates from fixed bounds instead
// of re-improvising a spell's range/targets/duration from its name (the Message-went-limitless
// drift). Same re-inject-from-data pattern as the quest block / char sheet / [LOCATION_DESC:].
// VOLATILE half only (reads worldState.character.spells live). Bounded by known spells, so cheap.
// Companion spell canon: buildCompanionSpellBibleBlock below (UA25, v1.263 — closed the v1.224
// B1(b) gap where charSheet.spells got no re-injection and companions cast from vibes).
// #311 ②: is this spell LIVE for canon injection? Cast (a tag-log label names it) or named in the clean
// transcript within SPELL_CANON_WINDOW turns. A young campaign injects everything; the sheet's Spells line
// always lists everything known, so the GM can name a spell to bring its canon back next turn.
function spellCanonRelevant(nm){
  if(!worldState)return true;
  var win=(typeof SPELL_CANON_WINDOW==="number")?SPELL_CANON_WINDOW:30,turn=worldState.turn||0;
  if(turn<win)return true;
  var base=(typeof capBaseName==="function")?capBaseName(nm):String(nm||"").toLowerCase();if(!base)return true;
  var i,tr=worldState.transcript||[],from=turn-win;
  for(i=tr.length-1;i>=0;i--){var e=tr[i];if(!e||typeof e.t!=="number"||e.t<from)continue;if(e.r==="gm"&&e.x&&nameContains(e.x,base))return true;}
  var tl=worldState.tagLog||[];
  for(i=tl.length-1;i>=0;i--){var l=tl[i];if(!l||typeof l.t!=="number"||l.t<from)continue;var j;for(j=0;j<(l.m||[]).length;j++)if(nameContains(l.m[j],base))return true;}
  return false;
}
function _spellCanonHint(withheld){return withheld?"(Canon is shown for spells cast or named in the last "+SPELL_CANON_WINDOW+" turns; name any other known spell and its rules return next turn.) ":"";}
function buildSpellBibleBlock(){
  var c=worldState&&worldState.character;
  if(!c||!c.spells||!c.spells.length||typeof capabilityLookup!=="function")return"";
  var seen=keyedDict(),lines=[],i,_withheld=0;
  for(i=0;i<c.spells.length;i++){
    var sp=c.spells[i];if(!sp||!sp.nm)continue;
    var e=capabilityLookup(sp.nm);if(!e)continue;
    var key=capBaseName(sp.nm);if(seen[key])continue;seen[key]=1;
    if(!spellCanonRelevant(sp.nm)){_withheld++;continue;}/* #311 ② */
    var nm=String(sp.nm).replace(/\s*\(.*\)/,"").trim();
    // Playtest-F1 (v1.239): availability state must live HERE, in the block the GM provably
    // consults at cast time (the money test showed 8 unprompted range holds from these lines,
    // while a sheet-side clause alone was ignored — the GM cast a spent slot anyway).
    // #110 (v1.508): under the mana economy the only per-spell hard gate left is the racial
    // 1/day heritage grant — everything else is governed by the pool (the header's mana
    // refusal + the sheet's Mana line). Non-racial spells never carry the marker now.
    if(sp.lvl>0&&sp.used&&sp.racial)nm="[EXPENDED — 1/day heritage spell already spent; CANNOT be cast again until dawn] "+nm;
    lines.push(capBibleLine(nm,e));
  }
  if(!lines.length)return _withheld?"CANONICAL SPELL RULES: "+_spellCanonHint(_withheld)+"\n\n":"";
  return "CANONICAL SPELL RULES "+_spellCanonHint(_withheld)+"(authoritative — these bounds are FIXED; never expand a spell's range, targets, duration, or effect beyond what is written here, honor these over any remembered version when the spell is cast, and REFUSE any cast of a spell marked [EXPENDED]. MANA: a leveled cast costs its Tier from the caster's Mana pool — REFUSE any cast the pool cannot cover; the ONE exception is a Necromancer, who may cast beyond an empty pool at a blood price the engine deducts automatically):\n"+lines.join("\n")+"\n\n";
}
// UA25: the companion half of the #10 anti-drift injection. ONE canon line per spell across the
// whole party: bounds are identical for every caster, so spells the player's own block already
// covers are not repeated. Slot state is per-owner and stays on the party sheet (Spells
// available / EXPENDED lines) — this block is pure canon, deliberately without the player
// block's [EXPENDED] markers. VOLATILE half only (reads charSheets live).
function buildCompanionSpellBibleBlock(){
  if(!worldState||!worldState.npcs||!worldState.npcs.length||typeof capabilityLookup!=="function")return"";
  var seen=keyedDict(),i,c=worldState.character;
  if(c&&c.spells){for(i=0;i<c.spells.length;i++){if(c.spells[i]&&c.spells[i].nm)seen[capBaseName(c.spells[i].nm)]=1;}}
  var lines=[],pj,ps,_sbParty=livingPartyCompanions(),_cwith=0;/* #6: shared party scan */
  for(pj=0;pj<_sbParty.length;pj++){var n=_sbParty[pj];
    if(!n.charSheet.spells)continue;
    for(ps=0;ps<n.charSheet.spells.length;ps++){var sp=n.charSheet.spells[ps];
      if(!sp||!sp.nm)continue;
      var key=capBaseName(sp.nm);if(seen[key])continue;
      var e=capabilityLookup(sp.nm);if(!e)continue;
      seen[key]=1;
      if(!spellCanonRelevant(sp.nm)){_cwith++;continue;}/* #311 ② */
      lines.push(capBibleLine(String(sp.nm).replace(/\s*\(.*\)/,"").trim(),e));}}
  if(!lines.length)return _cwith?"CANONICAL COMPANION SPELL RULES: "+_spellCanonHint(_cwith)+"\n\n":"";
  return "CANONICAL COMPANION SPELL RULES "+_spellCanonHint(_cwith)+"(authoritative for PARTY MEMBERS' spells — the same fixed-bounds discipline as the player's list above; each companion's expended slots are listed on their party sheet; mark a companion's leveled cast with [COMPANION_SPELL_USED:Name|spell]):\n"+lines.join("\n")+"\n\n";
}
// buildAbilityBibleBlock (TODO #10) — the ability half of the anti-drift injection. Re-feeds canon
// for the player's class abilities every turn via capabilityLookup (which resolves an ability that
// is really a spell — Sacred Flame, Hunter's Mark — through spell_bible, so its canon is never
// duplicated or contradicted). VOLATILE half; bounded by known abilities. Abilities not yet in the
// bible (later class features / archetype grants) simply don't render — partial coverage is fine.
/* #751: the tag a tracked ability's own line teaches (the standing tag list never carries it): "" for one that is never spent. */
function abilityUseAsk(ab,who){var r=abilityRecharge(ab);if(!r||!r.on)return "";var nm=abilityParts(ab).nm.replace(/^\s*\[racial\]\s*/i,"").replace(/\s*\(.*\)/,"").trim();return who?"[COMPANION_ABILITY_USED:"+who+"|"+nm+"]":"[ABILITY_USED:"+nm+"]";}
function buildAbilityBibleBlock(){
  var c=worldState&&worldState.character;
  if(!c||!c.abilities||!c.abilities.length||typeof capabilityLookup!=="function")return"";
  var seen=keyedDict(),lines=[],i;
  for(i=0;i<c.abilities.length;i++){
    var ab=c.abilities[i];if(!ab||!ab.nm)continue;
    var e=capabilityLookup(ab.nm);if(!e)continue;
    var key=capBaseName(ab.nm);if(seen[key])continue;seen[key]=1;
    var nm=String(ab.nm).replace(/\s*\(.*\)/,"").trim();
    /* #751: the limit's own line carries its state and its tag — EXPENDED while spent, else the tag to emit on use. */
    var _abAsk=abilityUseAsk(ab,""),_abRow=_abAsk?abilityRecharge(ab):null;
    lines.push((abilitySpent(ab)?"[EXPENDED — already used; CANNOT be used again"+(_abRow.until?" "+_abRow.until:"")+"] ":"")+capBibleLine(nm,e)+((_abAsk&&!abilitySpent(ab))?" LIMITED USE: emit "+_abAsk+" in the response where it is used (a use that waits on the player's [CHECK:] roll is filed by the engine at the roll).":""));
  }
  if(!lines.length)return"";
  return "CANONICAL ABILITY RULES (authoritative — these bounds are FIXED; honor them over any remembered version when the ability is used):\n"+lines.join("\n")+"\n\n";
}
// #81: the item half of the anti-drift injection — ONE labeled canon line per CARRIED
// mechanics-bearing item across the whole party (player inventory + every party charSheet).
// Resolution through itemLookup (player-confirmed overlay wins over the static base); the
// mundane/treasure categories and effect:"N/A" entries NEVER inject (flavor and loot need no
// bounds — injecting them would only spend tokens teaching the GM what a wine bottle is).
// VOLATILE half only; ""-clean when nothing carried resolves, so pre-#81 prompts are
// byte-identical until canon actually applies.
function itemBibleLine(nm,e){
  return "- "+nm+" — "+e.category+" | effect: "+e.effect+" | uses: "+e.uses+" | value: "+e.value;
}
function buildItemBibleBlock(){
  if(typeof itemLookup!=="function"||!worldState||!worldState.character)return"";
  var seen=keyedDict(),lines=[],i;
  function add(list){
    if(Array.isArray(list))list=list.filter(function(r){return !r||!r.instance||itemDetails(r).identified;});
    list=invTextList(list);
    if(!list)return;
    for(var j=0;j<list.length;j++){
      var raw=list[j];if(!raw)continue;
      var key=itemBaseName(raw);if(!key||seen[key])continue;
      var e=itemLookup(raw);if(!e)continue;
      seen[key]=1;
      if(e.category==="mundane"||e.category==="treasure"||e.effect==="N/A")continue;
      lines.push(itemBibleLine(key,e));
    }
  }
  add(worldState.character.inventory);
  var party=(typeof livingPartyCompanions==="function")?livingPartyCompanions():[];
  for(i=0;i<party.length;i++){if(party[i].charSheet)add(party[i].charSheet.inventory);}
  if(!lines.length)return"";
  return "ITEM CANON (authoritative for carried items — the definition governs what an item does; never re-derive an effect, blast radius, or dose from an item's NAME when a line below covers it. Items not listed have no mechanical canon yet: if the story makes one mechanics-bearing, propose a definition with [ITEM_DEF:] and keep narrating without assuming it until the item appears here):\n"+lines.join("\n")+"\n\n";
}
// ── Model-output JSON cleanup ────────────────────────────────────────────────
// Shared by every JSON-expecting call (skeleton, action suggestions, summarize,
// character randomiser). Extracted from 4 inline copies so test.html exercises the
// REAL parsing path with known-bad model outputs (TODO #14).
function stripCodeFences(s){return String(s||"").replace(/```[a-z]*\n?/gi,"").replace(/```/g,"").trim();}
// Full repair for OBJECT payloads: fences, stray pre/postamble prose, trailing commas,
// bare control characters (a literal newline inside a JSON string is invalid; the escaped
// two-char \n is unaffected). NOT for array payloads — the first-{ trim would eat "[".
function repairModelJson(s){
  s=stripCodeFences(s);
  var fi=s.indexOf("{");if(fi>0)s=s.slice(fi);
  var li=s.lastIndexOf("}");if(li>=0&&li<s.length-1)s=s.slice(0,li+1);
  s=s.replace(/,\s*([}\]])/g,"$1");
  s=s.replace(/[\x00-\x1F\x7F]/g," ");
  return s;
}
// UA1: the strip regexes are DERIVED from the tag table's strip registry (tag_table.js) — one
// source of truth for what gets parsed, stripped, and documented. An engine test freezes the
// derived .source against the pre-refactor literal, so any registry edit that would change
// stripping is a deliberate, test-visible act.
var _CT_TAGS=buildCtTags();
var _CT_BARE=buildCtBare();
var _CT_DASH=/[ \t]*[—–][ \t]*/g;
var _CT_NL=/\n{3,}/g;
function cleanTxt(t){
  t=tagRestoreBareMarkers(t,true);/* #491: a canon marker line written without brackets is a marker — the strip below removes it like any other (quiet: applyMuts already said it once) */
  t=tagDropUnclosed(t,true);/* audit 2026-11-19, P4: an opener that is never closed loses its token here, so the strip below cannot remove the prose after it (quiet: applyMuts said it) */
  // #132: a response cut at the output cap can end mid-tag ("…listening. [SCH" — B21). The strip
  // regexes above need the closing ], so the ragged fragment used to render raw. End-anchored
  // (and ≥3 leading caps, the __tagUnknownScan shape) so complete tags and lowercase bracket
  // prose are untouched; the raw truth stays in sessionLog, this is display-side only.
  // Unknown-tag containment (the [MANA:-1] Zone-of-Truth leak, 2026-08-07): the GM sometimes
  // INVENTS a tag; __tagUnknownScan warns the console (the developer signal, untouched), but
  // known-name stripping let the invention reach the displayed prose — and TTS read it aloud.
  // Any [ALLCAPS…] tag shape (colon or bare, the __tagUnknownScan shape) is display-stripped
  // with a loud warn. Lowercase/mixed-case bracket prose ("[sic]") is deliberately untouched.
  /* audit 2026-09-18 A16: the prompt's own bracket markers ([COMPLETED] in the quest block, [EXPENDED — …] in the spell
     block) share the GM's tag syntax; a parroted one is stripped here, loudly, before the dash normaliser can disguise it. */
  return t.replace(/\[(?:COMPLETED|EXPENDED)(?:[\s—–,-][^\]]*)?\]/g,function(_m){
      if(typeof console!=="undefined")console.warn("[tags] prompt marker parroted by the GM — stripped from display: "+_m.slice(0,60));
      return "";
    })
    .replace(_CT_TAGS,"").replace(_CT_BARE,"")
    /* audit A10: the floor is ONE letter after the first (the __tagUnknownScan shape) — HP and XP, the two-letter names,
       used to fall through both nets with an empty body and reach the narrator. */
    .replace(/\[[A-Z][A-Z_]{1,}(?::[^\]]*)?\]/g,function(_m){
      if(typeof console!=="undefined")console.warn("[tags] unknown tag stripped from display (invented vocabulary — see the __tagUnknownScan warn for the parse side): "+_m.slice(0,60));
      return "";
    })
    .replace(/\[[A-Z][A-Z_]{1,}(:[^\]]*)?\s*$/,function(_m){
      if(typeof console!=="undefined")console.warn("[tags] truncated tag fragment stripped from display (the response was cut mid-tag, #132): "+_m.slice(0,40));
      return "";
    })
    /* #6 F11: an orphan tag TAIL — "|field|field]" left behind when the GM chained several bodies into one tag and the
       [NAME:…] strip above consumed only the first — is never prose; strip it loudly. Needs a pipe-led, bracket-free run
       with at least one more pipe and a closing ], so "either | or" and "[sic]" are untouched. audit A9: the warn is honest —
       only [WARES:] chains are parsed; every other family's tail is recorded as ignored in the mutation log by applyMutsTable. */
    .replace(/\|[^\[\]\n|]{1,120}\|[^\[\]\n]{0,240}\]/g,function(_m){
      if(typeof console!=="undefined")console.warn("[tags] orphan tag tail stripped from display — NOT parsed (only [WARES:] chains are filed; the mutation log names the ignored tail): "+_m.slice(0,60));
      return "";
    })
    .replace(_CT_DASH,", ").replace(_CT_NL,"\n\n").trim();
}
// Renders EVERY [DICE:] tag in the response, not just the first (audit E10) — cleanTxt strips them
// all, so a second roll used to vanish from the display. One dice-block div per tag.
/* #666: the roll on the card. A stated form ("d20 = 1 + 1 = 2" — the player's record since #666, the GM's #350 form) prints the
   natural roll in bold with the arithmetic after it, so a 1 or a 20 reads as what it was; a bare total prints whole, as before.
   Both halves are model text: the face is digits by the match, the rest is escaped. */
function diceRollHtml(f){var s=String(f||"?"),dm=s.match(/^(\s*\d{0,2}d(?!20\b)\d{1,2}\b.*?)(\d+)\s*$/i);if(dm)return escHtml(dm[1])+'<strong>'+dm[2]+'</strong>';/* #754: a damage-only record ("2d6 = 3 + 5 = 8") is no d20 — its total in bold */var m=s.match(/^\s*d20\s*[=:]\s*(\d{1,2})\b(.*)$/i);return m?'d20: <strong>'+m[1]+'</strong>'+escHtml(m[2]):'d20: <strong>'+escHtml(s)+'</strong>';}
/* #759: the roll's story card at one stage of its reveal. "all" is the record as diceTxt prints it; "cast" names the roll
   and shows NO number; "d20" shows the d20's own result and says the damage is still to come. Built from the record the
   click filed (its label is model text and is escaped by diceTxt and here). */
function diceRevealCardHtml(diceTag,stage){
  var m=String(diceTag||"").match(/^\[DICE:([^\]]+)\]$/),p=m?m[1].split("|"):null;
  if(!p||stage==="all")return diceTxt(diceTag);
  if(stage==="d20"&&p.length<=3)return diceTxt(diceTag);/* nothing follows the d20: its landing shows the whole record */
  if(stage==="d20"&&p.length>3)return diceTxt("[DICE:"+p.slice(0,3).join("|")+"]").replace(/<\/div>$/," &middot; <em class=\"roll-to-come\">damage dice to come</em></div>");
  return '<div class="dice-block dice-cast"><span style="font-size:10px;text-transform:uppercase;letter-spacing:.08em;color:var(--t2);margin-right:8px;">'+escHtml(p[0])+'</span><em class="roll-to-come">the dice are cast</em></div>';
}
function diceTxt(t){var out="",di;if(typeof tagDropUnclosed==="function")t=tagDropUnclosed(String(t||""),true);/* #777 review: this reader takes the raw reply — an unclosed [CHECK:] or [DICE:] drew a card out of the prose after it */
  /* #329: a pending [CHECK:] renders as the die itself — clickable only while it is THE armed check (a lapsed or
     already-rolled one shows inert), so a reload never offers a roll the record no longer expects. */
  var cs=String(t||"").match(/\[CHECK:([^\]]+)\]/g)||[];for(di=0;di<cs.length;di++){var cm=cs[di].match(/\[CHECK:([^\]]+)\]/),ck=cm&&typeof parseCheckTag==="function"?parseCheckTag(cm[1]):null;if(!ck)continue;
    var live=!!(typeof worldState!=="undefined"&&worldState&&worldState.pendingCheck&&worldState.pendingCheck.label===ck.label);
    var lbl='<span style="font-size:10px;text-transform:uppercase;letter-spacing:.08em;color:var(--t2);margin-right:8px;">'+escHtml(ck.label)+'</span>';
    out+=live?'<div class="dice-block dice-pending" onclick="rollPendingCheck()" title="Click to roll">'+lbl+(ck.dmgOnly?ck.dmg.text+' damage'/* #754 */:'d20'+(ck.mod?(ck.mod>0?"+":"")+ck.mod:"")+(ck.dc!=null?' vs DC '+ck.dc:'')+(ck.dmg?' &middot; '+ck.dmg.text+' on a hit':''))/* #654: canonical text rebuilt from parsed integers (parseDamageExpr), never model text — markup in the field parses to no dice */+(ck.stake?' &middot; at stake: '+escHtml(ck.stake):'')/* #750: model text, escaped */+' &middot; <strong class="roll-due">click to roll</strong> <span class="roll-alt" onclick="event.stopPropagation();reconsiderPendingCheck()" title="Back out: no roll is made; say what you do instead">&middot; or reconsider</span></div>'/* #391: the way out is on the card */:'<div class="dice-block" style="opacity:.6;">'+lbl+(ck.dmgOnly?ck.dmg.text:'d20')+' &middot; unrolled</div>';}
  /* #422: every [DICE:] field is MODEL TEXT that lands in innerHTML (addMsg, the rolled-check swap, transcript replay) —
     escape all three, exactly as the [CHECK:] branch above escapes its label. Unescaped, a hostile provider or a
     tampered transcript could run script in the page (S2, DOC/Research/remote_player_exploration.html §14). */
  var ms=String(t||"").match(/\[DICE:([^\]]+)\]/g);if(!ms)return out;for(di=0;di<ms.length;di++){var mm=ms[di].match(/\[DICE:([^\]]+)\]/);if(!mm)continue;var p=mm[1].split("|");var lbl=p[0]?'<span style="font-size:10px;text-transform:uppercase;letter-spacing:.08em;color:var(--t2);margin-right:8px;">'+escHtml(p[0])+'</span>':'';out+='<div class="dice-block">'+lbl+diceRollHtml(p[1])+(p[2]?" -- "+escHtml(p[2]):"")+(p[3]?" &middot; damage "+escHtml(p[3]):"")/* #654: the damage the hit rolled, model text like the rest */+'</div>';}return out;}
// Builds the suggested-action buttons. PRIMARY: the structured [ACTIONS:a|b|c] tag, read
// from the RAW response (cleanTxt has already stripped it from `clean`). FALLBACK: the legacy
// prose "*You could ...*" line, so messages stored before the tag format still render on reload.
function parseActions(clean,raw){
  var btns="",acts=[],i;
  var tag=raw?raw.match(/\[ACTIONS:(.+)\]/i):null; // greedy to the last ] on the line, so an action containing a bracket still parses
  if(tag){
    var _acB=tag[1],_acP=_acB.lastIndexOf("|");_acB=_acB.slice(0,_acP+1)+_acB.slice(_acP+1).replace(/\]\s*\[[A-Z][A-Z_]{1,}(?:[:\]][\s\S]*)?$/,"");/* review: cut only after the LAST action (a bracketed word in an earlier one cut two buttons), and a bare tag as well as a colon one */
    var parts=_acB.split("|");/* audit 2026-11-19, P11: the match is greedy to the LAST "]" of the line (an action may hold a bracket), so a tag written after the line rode into the third button */
    for(i=0;i<parts.length;i++){var pt=parts[i].trim().replace(/^[(\[]?[A-C][)\].:]\s*/,"").replace(/\*/g,"").trim();if(pt.length>1&&acts.length<3)acts.push(pt);}
  }
  if(!acts.length){
    // Tolerant: the model used the pipe-bracket format but DROPPED the ACTIONS: prefix (common on
    // non-Claude models), e.g. "You could... [a|b|c]". Match a trailing bracket containing pipes,
    // with an optional "You could" lead-in, and strip the whole thing from the displayed prose.
    var pb=clean.match(/(?:you could[\s.…]*)?\[([^\]\n]+\|[^\]\n]+)\]\.?\s*$/i);
    if(pb){var pbp=pb[1].split("|"),pj;for(pj=0;pj<pbp.length;pj++){var pbx=pbp[pj].trim().replace(/^[(\[]?[A-C][)\].:]\s*/,"").replace(/\*/g,"").trim();if(pbx.length>1&&acts.length<3)acts.push(pbx);}if(acts.length)clean=clean.replace(pb[0],"").trim();}
  }
  if(!acts.length){
    // Legacy prose suggestion line (pre-[ACTIONS:] saves). Three passes: canonical *You could …*,
    // any trailing italic line with semicolons, then a bare un-asterisked "You could …;…".
    var match=clean.match(/\*You could (.+?)\*\.?\s*$/i);
    if(!match)match=clean.match(/\*([^*\n]+;[^*\n]+)\*\.?\s*$/);
    if(!match)match=clean.match(/You could ([^\n]*;[^\n]*?)\.?\s*$/i);
    if(match){
      var hasSemi=match[1].indexOf(";")>=0;
      var rawp=hasSemi?match[1].split(/;\s*(?:or\s+)?/):match[1].split(/,\s*or\s+|\s+or\s+/);
      for(i=0;i<rawp.length;i++){var a=rawp[i].trim().replace(/^or\s+/i,"").replace(/^you\s+(?:could|might|can|may)\s+/i,"").replace(/[.*]$/,"").replace(/\*\*?/g,"").replace(/^[(\[]?[A-C][)\].:]\s*/,"").trim();if(a.length>2)acts.push(a);}
      clean=clean.replace(match[0],"").trim(); // strip the legacy line from the displayed prose
    }
  }
  if(acts.length){btns='<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;">';for(i=0;i<acts.length;i++){var _ea=escHtml(punctuateAction(acts[i]));btns+='<button class="qa" title="Tap to edit · hold or Ctrl-click to send" onclick="sendSuggestedAction(this,event)" data-action="'+_ea+'">'+_ea+'</button>';}btns+='</div>';}/* escape action text (audit E81); #88: punctuate the legacy pre-[ACTIONS:] replay path too */
  return{clean:clean,btns:btns};
}
function bondToast(owner,entity,desc,kind){var p=owner?owner+" bond":"Bond";if(kind==="ended")showToast(p+" ended: "+entity);else showToast(p+(kind==="updated"?" updated":"")+": "+entity+" -- "+desc);}
function findCompanionNpc(name){
  if(!worldState||!worldState.npcs)return null;
  // Resolve aliases / short forms (audit E16) — a COMPANION_* tag addressed as "Hemlock" must reach
  // the companion registered as "Sheriff Belor Hemlock", the same way NPC/PARTY_MEMBER tags do.
  var raw=name.trim().toLowerCase();
  var canon=(typeof resolveNpcName==="function")?resolveNpcName(name.trim()).toLowerCase():raw;
  var i,_fcParty=partyCompanionsWithSheets(true);/* DELIBERATE (user ruling 2026-07-16, AUDIT_FABLE_07_16 #6): tag ROUTING still reaches dead sheets — the death turn's own [COMPANION_HP:]/[COMPANION_CONDITION:] land after [NPC:|dead] in table order and must not drop; benefit tags gate at their source (XP mirror + COMPANION_XP refuse dead) */
  for(i=0;i<_fcParty.length;i++){var npc=_fcParty[i];var nn=npc.name.toLowerCase();if(nn===raw||nn===canon)return npc;}
  // Backstop (audit P2 remedy b): the name DOES match a party member, but they have no charSheet —
  // the COMPANION_* update is about to be dropped. Make that loud instead of silent (no-silent-failures);
  // dedupe once per name per response (map cleared at the top of applyMuts).
  if(_companionWriteWarn){for(i=0;i<worldState.npcs.length;i++){var np2=worldState.npcs[i];if(np2.partyMember&&!np2.charSheet){var nn2=np2.name.toLowerCase();if(nn2===raw||nn2===canon){warnSheetlessCompanion(np2.name);break;}}}}
  return null;
}
function findCompanionChar(name){var _fcn=findCompanionNpc(name);return _fcn?_fcn.charSheet:null;}
var _companionWriteWarn=false;
var _sheetlessWarned=keyedDict();
function warnSheetlessCompanion(name){
  if(_sheetlessWarned[name])return;_sheetlessWarned[name]=1;
  if(typeof console!=="undefined")console.warn("[companion] "+name+" is a party member without a character sheet — COMPANION_* update dropped");
  if(typeof showToast==="function")showToast("⚠ "+name+" has no character sheet yet — companion update dropped.");
}
// True for a pronoun pair like "he/him", "she/her", "they/them" (incl. common neopronouns).
// Whitelisted tokens so real relations like "ally/foe" don't false-positive.
function isPronounStr(s){return /^\s*(he|she|they|it|ze|zie|xe|fae|ey|per)\s*\/\s*(him|her|them|it|its|hir|zir|xem|faer|em|per)\s*$/i.test(s||"");}
/* #599 (b): the inventory-string functions that lived here (stacking, worn, the quantity grammar, the resolver, the pair and stash keys, sanitation and duplicate folding) moved VERBATIM to inventory.js — ONE home for the inventory, in both its forms. Their comments and war stories went with them. */
// ── #388: ATTIRE — what a party member has ON, as two fields on every sheet (player and companion alike):
//   equipped       (#599: the flag on each inventory ROW; the old worn:[] list folds into it at every door) what is ON or held
//                  ready (armor buckled, shield slung, ring on, a blade drawn). Nothing can be equipped that is not carried:
//                  [EQUIPPED:|on] (or its alias [WORN:]) for an uncarried item is REFUSED loudly,
//                  ITEM_LOST/COMPANION_ITEM_LOST prune it, ITEM_RENAMED follows it.
//   outfit:{text,turn}  the mundane layer beneath or instead of gear, one dated line, REPLACED never appended
//                  ("nothing — armor and road clothes out for laundry"). Dated so the GM reads it as last-known,
//                  not as a rule. Field origin: The Long Walk t125 — Nyla clutched a shirt Silas took off at t113,
//                  twelve turns past the verbatim window; no tail length covers a fact set before the scene break.
// Narrative-only for the first cut (no AC, no stealth). Name-addressed: attireSheet resolves the player by name.
var OUTFIT_MAX_CHARS=140;
function attireSheet(name){var n=String(name||"").trim();if(!n||!worldState)return null;if(typeof memoryNpcIsPlayer==="function"&&memoryNpcIsPlayer(n))return worldState.character;var _c=worldState.character;if(_c&&_c.name&&_c.name.toLowerCase()===n.toLowerCase())return _c;return findCompanionChar(typeof resolveNpcName==="function"?resolveNpcName(n):n);}
function outfitSet(cs,text,turn){if(!cs)return null;var t=String(text||"").replace(/\s+/g," ").trim();if(!t)return null;if(t.length>OUTFIT_MAX_CHARS)t=t.slice(0,OUTFIT_MAX_CHARS-1)+"…";cs.outfit={text:t,turn:(typeof turn==="number"?turn:((worldState&&worldState.turn)||0))};if(typeof campStampOn==="function")campStampOn(cs.outfit);/* #481 C5 (d): C8's stamper */return cs.outfit;}
// The ONE prompt/sheet/render line. "" when nothing was ever set — the prompt stays byte-identical for every
// campaign that never touches attire (engine-tested). Nothing equipped but an outfit on file reads "Equipped: no gear" (#388b).
// #599 (d): the label is "Equipped:" (decision 5) — the ONE volatile-prompt change release (d) makes (gate 8).
function attireLine(cs){if(!cs)return "";var w=invEquippedNames(cs),o=cs.outfit&&cs.outfit.text&&(typeof sceneTurnLive!=="function"||sceneTurnLive(cs.outfit.turn))?cs.outfit:null;/* #481 C5: a negative age is another campaign's; #599 (c): the equipped rows in PACK order (a legacy sheet's worn list reads as before) */if(!w.length&&!o)return "";return "Equipped: "+(w.length?w.join(", "):"no gear")+(o?" | Outfit (t"+(o.turn||0)+"): "+o.text:"");/* #388b (owner, 2026-09-10: "Wearing: nothing" read as naked — the outfit half is the clothes) */}
function attireRenderText(cs){if(!cs)return "";var w=invEquippedNames(cs),o=cs.outfit&&cs.outfit.text&&(typeof sceneTurnLive!=="function"||sceneTurnLive(cs.outfit.turn))?cs.outfit.text:"";/* #481 C5; #599 (c) */if(!w.length&&!o)return "";return "currently wearing: "+(w.length?w.join(", "):"no gear")+(o?"; "+o:"");}
/* ── #273 (Fable f29, joint review 2026-08-27) — a reward token declares the target it must move ──
   The #215 measured-award guard compared inventory LENGTH, but addInventoryItem STACKS IN PLACE
   (the rewrite directly above): a claimed item the player already carries becomes "Name x2" and
   never pushes, so a payout that LANDED measured as "nothing changed" — the modal told the player
   the reward could not be awarded, closed the claim anyway, and invited a manual re-grant that
   pays twice. Length was also the wrong SHAPE: it could attest only that SOMETHING moved, so a
   mixed claim passed on its xp delta while its item silently failed.
   Both live HERE because the stacking identity (invStoredKey) and the "xN" suffix (invStoredCount /
   _qtyParse) are api.js's rules — helpers.js only orchestrates the before/after read.
   ⚠ The token grammar below must stay in step with W2_REWARD_RES (identity.js), the ledger that
   fills a claim, and each arm's amount grammar mirrors that tag's own handler in tag_table.js. A
   token this table cannot measure is reported UNVERIFIED by rewardClaimAccept and never assumed
   landed, so a new reward tag can never silently ride another token's delta. */
function rewardAwardTargets(tokens){
  var out=[],idx=keyedDict(),i,m,q,kind,key,expect,gk,tk;
  for(i=0;i<(tokens||[]).length;i++){
    tk=String(tokens[i]==null?"":tokens[i]);
    kind="unknown";key=tk;expect=0;
    if((m=tk.match(/\[XP:\s*\+?(\d+)/i))){kind="xp";key="xp";expect=parseInt(m[1],10);}
    else if((m=tk.match(/\[GOLD:\s*[+-]?\d[^\]]*\]/i))){var _gt=goldTagParse(m[0]);if(_gt.ok){kind="gold";key="gold";expect=_gt.cp;}}/* #481 D5: a coin the GOLD handler refuses can never land — it keeps its own group and reports missed */
    else if((m=tk.match(/\[ITEM_GAINED:([^\]]+)\]/i))){q=_qtyParse(m[1]);kind="item";key=q.base;expect=q.n;}
    /* Tokens sharing one target are ONE group with a summed expectation — two [ITEM_GAINED:Rope]
       must move the count by 2, not merely "move it". */
    gk=kind+"|"+(kind==="item"?invStoredKey(key):String(key).toLowerCase());
    if(idx[gk]===undefined){idx[gk]=out.length;out.push({kind:kind,key:key,expect:0,tokens:[]});}
    out[idx[gk]].expect+=expect;out[idx[gk]].tokens.push(tk);
  }
  return out;
}
function duplicateItemGrantWarning(inv,name,incoming,owner,R,raw){
  if(incoming!==1)return false;
  var key=itemBaseName(name),i,lossRe,losses=String(raw||"").match(owner?/\[COMPANION_ITEM_LOST:[^|\]]+\|[^\]]+\]/g:/\[ITEM_LOST:[^\]]+\]/g)||[];
  for(i=0;i<losses.length;i++){var lm=owner?losses[i].match(/\[COMPANION_ITEM_LOST:([^|\]]+)\|([^\]]+)\]/):losses[i].match(/\[ITEM_LOST:([^\]]+)\]/);if(lm&&(!owner||String(lm[1]).trim()===owner)&&itemBaseName(owner?lm[2]:lm[1])===key)return false;}
  var _es=invEntries(inv),_e;/* #599 (b4): read through the module */
  for(i=0;i<_es.length;i++)if((_e=_es[i]).qty===1&&itemBaseName(_e.name)===key){
    var who=owner?owner+"'s ":"player ",msg="DUPLICATE ITEM: "+who+"sheet already had uncounted '"+_e.name+"'; grant stacked, verify acquisition/rename";
    if(typeof console!=="undefined")console.warn("[items] "+msg);if(R&&R.muts)R.muts.push("⚠ "+msg);
    /* #176: the warning above lives only in console+muts — invisible to the GM, so the rename
       path it asks for was never taken (the Cleaver class). Stamp ONE pending record (latest
       wins, the W4 one-record-per-axis discipline) for buildDupItemNudge to deliver. */
    if(typeof worldState!=="undefined"&&worldState)worldState.dupItemPending={owner:owner||null,item:_e.name,turn:worldState.turn||0};
    return true;
  }
  return false;
}
function _clearConsumablePending(who,name){
  if(!worldState||!worldState.consumablePending)return;var key=(who||"")+"|"+invStoredKey(name);
  worldState.consumablePending=worldState.consumablePending.filter(function(x){return x&&x.key!==key;});
  if(!worldState.consumablePending.length)delete worldState.consumablePending;
}
// #60b (v1.384) — the confirmed-negative latch behind [ITEM_KEPT:]/[COMPANION_ITEM_KEPT:].
// ROOT CAUSE it closes (measured on the t881 Runelords corpus, turns 760-881): the consumable
// check's "not consumed" branch had NO output channel — the note said "leave the sheet alone",
// i.e. emit nothing — and with thinking disabled (globals.js) the GM had nowhere to put the
// decision except the prose. That prose ("No blasting charge spent in that beat") went through
// cleanTxt untouched (it is not a tag) into worldState.transcript, where it STILL CONTAINED the
// item's head noun — which re-armed detectGhostConsumables on the next sweep. The check was
// eating its own denials: of the 29 "charge" mentions in that window, the only 5 carrying a
// consumption verb were the GM's own leaked bookkeeping lines. Zero real spends, 14 leaked turns.
// A silence clause cannot fix this (B5/v1.367 tried and the leak continued at t849/853/867/868) —
// the decision needs somewhere to GO. This is that somewhere: a normal tag, stripped from display
// like any other, so nothing reaches the transcript and the loop has no fuel.
// The latch records the COUNT at which the GM confirmed "not spent", so the check stays silent
// for that item until the count actually changes (a real spend, or a fresh acquisition) rather
// than re-nagging every CONSUMABLE_NUDGE_COOLDOWN turns on a decision already made.
function _stampItemKept(who,inv,name){
  var n=invStoredKey(name),i,_es=invEntries(inv);/* #599 (b4): read through the module */
  for(i=0;i<_es.length;i++){
    if(itemKey(_es[i].name)!==n)continue;
    if(!worldState.consumableKept)worldState.consumableKept=keyedDict();
    worldState.consumableKept[(who||"")+"|"+n]=_es[i].qty;
    _clearConsumablePending(who,name);
    return true;
  }
  console.warn("[ITEM_KEPT] no inventory entry matches '"+name+"'"+(who?" on "+who:"")+" — latch not written");
  return false;
}
// ⛨ UA1 CLOSED (v1.261): the tag TABLE is the ONLY parser. applyMutsLegacy and the
// TAG_AUTHORITY/TAG_SHADOW cross-check machinery are DELETED — the reverse soak finished clean
// (159 scripted parity runs + ~160 real turns across two devices, zero diffs ever;
// tnd_tagdiff_v1 never written). Rollback is `git revert` of the v1.261 commit — the one-line
// flag flip died with the flags. The unknown-tag scan is called here unconditionally: it is a
// vocabulary tripwire (the phantom-tag class, inverted), not a parity tool — v1.260 had left it
// dark in production behind the retired shadow gate.
function _w2StageEffects(run){
  var root=typeof window!=="undefined"?window:(typeof global!=="undefined"?global:null),names=["addMsg","showToast","updateAbPanel","showArchetypeModal","showStatBumpModal","maybeShowLevelBump","maybeShowSpellUnlock","bondToast"],saved={},effects=[],i,soundPlay=null,stub={appendChild:function(){},remove:function(){},style:{},textContent:"",innerHTML:""};
  function wrap(fn,ctx){return function(){effects.push({fn:fn,ctx:ctx,args:Array.prototype.slice.call(arguments)});return stub;};}
  if(root){for(i=0;i<names.length;i++)if(typeof root[names[i]]==="function"){saved[names[i]]=root[names[i]];root[names[i]]=wrap(saved[names[i]],root);}}
  if(typeof Sound!=="undefined"&&Sound&&typeof Sound.play==="function"){soundPlay=Sound.play;Sound.play=wrap(soundPlay,Sound);}
  var result,thrown=null;try{result=run();}catch(e){thrown=e;}finally{if(root)for(i=0;i<names.length;i++)if(saved[names[i]])root[names[i]]=saved[names[i]];if(soundPlay)Sound.play=soundPlay;}
  if(thrown)throw thrown;
  return {result:result,replay:function(){for(var j=0;j<effects.length;j++){try{effects[j].fn.apply(effects[j].ctx,effects[j].args);}catch(e){if(typeof console!=="undefined")console.warn("[identity] committed transaction side effect failed:",e&&e.message);}}}};
}
/* #272 D4 (f58): the envelope clone DETACHES what the governed tag set provably never writes —
   the multi-MB transcript and every inline base64 portrait — and shares them by reference
   between the clone and the saved original. The old full JSON round-trip stringify+parsed the
   whole campaign per envelope at exactly the kill-turn moment (doubled for two envelopes), for
   data the envelope path only ever READS (_speechFactNear). Shared strings are safe by
   construction (immutable — a rogue write could only swap the clone's reference); the shared
   ARRAY is guarded by the append tripwire in the envelope loop below, which fails the envelope
   and truncates the array back rather than trusting a comment. The live ws is never mutated
   here — the portrait pops work on shallow copies. */
function _w2CopyWorldStateDetached(ws){
  var shallow=ownAssign({},ws);delete shallow.transcript;
  var pcP=null;
  if(shallow.character&&typeof shallow.character.portrait==="string"&&shallow.character.portrait){
    pcP=shallow.character.portrait;
    shallow.character=ownAssign({},shallow.character,{portrait:null});
  }
  var pops=[];
  if(shallow.npcs&&shallow.npcs.length){
    var list=shallow.npcs.slice(),i,n,changed=false;
    for(i=0;i<list.length;i++){n=list[i];if(!n)continue;
      var np=(typeof n.portrait==="string"&&n.portrait)?n.portrait:null;
      var cp=(n.charSheet&&typeof n.charSheet.portrait==="string"&&n.charSheet.portrait)?n.charSheet.portrait:null;
      if(np||cp){
        var n2=ownAssign({},n);
        if(np)n2.portrait=null;
        if(cp)n2.charSheet=ownAssign({},n.charSheet,{portrait:null});
        list[i]=n2;pops.push({i:i,np:np,cp:cp});changed=true;
      }
    }
    if(changed)shallow.npcs=list;
  }
  var clone=_w2Copy(shallow,"world");
  if(ws.transcript!==undefined)clone.transcript=ws.transcript;/* SHARED — the one true array */
  if(pcP)clone.character.portrait=pcP;
  for(var j=0;j<pops.length;j++){var p=pops[j];
    if(p.np)clone.npcs[p.i].portrait=p.np;
    if(p.cp&&clone.npcs[p.i].charSheet)clone.npcs[p.i].charSheet.portrait=p.cp;
  }
  return clone;
}
/* audit 2026-11-19, U9 (its independent review): applyMuts is NOT all-or-nothing — its handlers write live state one by
   one. applyMutsLiveSeq counts the calls that reached the point where live writes begin, so a caller whose applyMuts
   THREW can tell "nothing was written" (the count did not move) from "some or all of it landed" (it did). And the two
   display steps at the tail no longer abort the call: every tag has landed by then, and a painter that threw there
   made the caller offer a Retry that applied the reply a second time (reproduced: +3 gp twice). */
var applyMutsLiveSeq=0;
function applyMutsShow(what,fn){
  try{fn();}catch(e){
    if(typeof console!=="undefined")console.warn("[tags] "+what+" could not be shown after the state changes landed: "+((e&&e.message)||e));
    if(typeof reportError==="function")reportError("display","applyMuts "+what+": "+((e&&e.message)||e),(e&&e.stack)?String(e.stack).slice(0,600):"");
  }
}
function applyMutsPaint(){applyMutsShow("the panels",function(){syncUI();});}
function applyMuts(text,opts){
  var _mapSourceRaw=text;/* #733: preserve the narrated bytes before marker repair, whitelist filtering, and W2 partition. */
  text=tagRestoreBareMarkers(text);/* #491: before EVERYTHING (the #264 whitelist, W2 preparation, the table) — a bare CANON_TXN_BEGIN/END line gets its brackets back, so the envelope is one transaction instead of a refused death with its loot withheld. Text with no bare marker passes through byte-identical. */
  text=tagDropUnclosed(text);var _unclosed=tagDropUnclosed._last.slice();/* audit 2026-11-19, P4/P1: an opener that is never closed is not a tag — dropped before the whitelist and the table see it */
  /* #264 (owner ruling 2026-08-28, Fable f14+f2): the review-call whitelist. Suggest-completion
     and Define-item reuse the full gameplay prompt — which actively solicits out-of-scope tags —
     and their responses run through this one parser, so a hallucinated [LOCATION:] teleported the
     party and a hallucinated [ARC_COMPLETE:] could fire the #231 wall sweep from a utility click.
     opts.allow strips every non-whitelisted tag BEFORE W2 preparation (a stripped death must
     never mint a conflict or a receipt), loudly, with ring provenance. Plain applyMuts(text) is
     byte-identically unrestricted; syncCharSheet keeps the full vocabulary by explicit ruling. */
  var _rvStripped=null;
  if(opts&&opts.allow&&opts.allow.length){
    var _rvAllow={},_rvi;for(_rvi=0;_rvi<opts.allow.length;_rvi++)_rvAllow[opts.allow[_rvi]]=1;
    _rvStripped=[];
    /* #777 review of 934e4d2b, finding 3: ONE pass rebuilt a forbidden tag — "[LOCA[HP:-1]TION:Magnimar]" lost its [HP:] and
       became [LOCATION:Magnimar], which the table then applied. The strip runs until it changes nothing, and the unclosed
       rule is asked again over what is left. */
    var _rvPrev,_rvGuard=0;text=String(text||"");
    do{_rvPrev=text;text=text.replace(/\[([A-Z][A-Z_]{1,})(?::[^\]]*)?\]/g,function(_rvM,_rvNm){
      if(_rvAllow[_rvNm])return _rvM;
      if(_rvStripped.indexOf(_rvNm)<0)_rvStripped.push(_rvNm);
      return "";
    });}while(text!==_rvPrev&&++_rvGuard<20);
    text=tagDropUnclosed(text);_unclosed=_unclosed.concat(tagDropUnclosed._last);
    if(_rvStripped.length&&typeof console!=="undefined")console.warn("[tags] #264 review-call whitelist stripped "+_rvStripped.length+" out-of-scope tag name(s): "+_rvStripped.join(", ")+" (allowed: "+opts.allow.join(", ")+")");
  }
  /* #503: the pronouns THIS reply states for the names it tags, for the one resolver — set before W2 preparation and
     the table (every handler resolves through it, whatever the table order), over the text the whitelist left; restored
     at the single return below, so nothing a finished reply said can steer a later resolve. */
  var _mapMovementProblem=(typeof atlasKnowledgeActive==="function"&&atlasKnowledgeActive()&&/\[(?:LOCATION|SUBLOCATION|SUBLOCATION_LEAVE)(?::|\])/.test(String(text||"")))?atlasKnowledgeMovementProblem(_mapSourceRaw):"";
  applyMutsLiveSeq++;/* U9: from here on this call writes live state */
  if(_mapMovementProblem){
    if(typeof console!=="undefined")console.warn("[map source] GM state changes withheld: "+_mapMovementProblem);
    /* audit 2026-11-19, P10: this early return wrote no provenance entry, so the one turn whose tags were ALL dropped was
       the one turn the ring could not explain. The entry names the tags the reply carried and why none was applied. */
    var _whMuts=["⚠ GM state changes withheld — "+_mapMovementProblem],_whi;
    for(_whi=0;_whi<_unclosed.length;_whi++)_whMuts.push("⚠ ["+_unclosed[_whi]+":] was never closed — ignored (nothing changed)");
    try{
      var _whNames=[],_whSeen=keyedDict(),_whM=String(text||"").match(/\[([A-Z][A-Z_]{1,})[:\]]/g)||[];
      for(_whi=0;_whi<_whM.length;_whi++){var _whN=_whM[_whi].slice(1,-1);if(!_whSeen[_whN]){_whSeen[_whN]=1;_whNames.push(_whN);}}
      var _whEntry={t:worldState.turn,tags:[],carried:_whNames,m:_whMuts.slice(0,10),withheld:String(_mapMovementProblem).slice(0,200)};/* review: `tags` is read as "applied" (the risk clock, the montage button) — nothing was; the names the reply carried ride `carried` */
      if(_unclosed.length)_whEntry.unclosed=_unclosed.slice(0,6);
      if(_rvStripped&&_rvStripped.length)_whEntry.stripped=_rvStripped.slice(0,10);
      if(!worldState.tagLog)worldState.tagLog=[];
      worldState.tagLog.push(_whEntry);
      if(worldState.tagLog.length>TAG_LOG_CAP)worldState.tagLog=worldState.tagLog.slice(worldState.tagLog.length-TAG_LOG_CAP);
    }catch(_whe){if(typeof console!=="undefined")console.warn("[tags] provenance ring write failed (withheld reply):",_whe&&_whe.message);}
    return {muts:_whMuts,turn:worldState.turn,errors:[_mapMovementProblem],mapReveals:{raw:String(_mapSourceRaw||""),items:[],reason:_mapMovementProblem}};
  }
  text=itemCanonicalText(worldState,text);
  if(worldState.itemRegistry&&/\[ITEM_OP\b/.test(text))itemOpsFromText(worldState,text,false);
  var _npcSaidPrev=(typeof npcBeginResponse==="function")?npcBeginResponse(text):null;
  var _tqBefore=(typeof npcKeySet==="function")?npcKeySet():null;/* #504: the records this reply CREATES are stamped at the seam below */
  var _w2Plan=(typeof w2PrepareResponse==="function")?w2PrepareResponse(text):{ordinary:text,txns:[]};
  var _allowChk=(opts&&typeof opts.allowCheck==="boolean")?opts.allowCheck:undefined;
  var _prevDeferRels=(typeof _deferPendingRels==="boolean")?_deferPendingRels:false,R,_w2i;
  _deferPendingRels=!!(opts&&opts.deferSave);
  try{
    var _runTable=function(){return String(_w2Plan.ordinary||"").trim()?applyMutsTable(_w2Plan.ordinary,{deferCommit:true,mapSource:_mapSourceRaw,allowCheck:_allowChk}):{muts:[],turn:worldState.turn,errors:[]};};/* #481 D6: the source rides into the table */
    R=(typeof withTurnSpokenNames==="function")?withTurnSpokenNames(text,_runTable):_runTable();
  }finally{_deferPendingRels=_prevDeferRels;}
  /* audit 2026-11-19, P5: a table handler that THROWS has already written whatever it wrote before the throw. The error was
     kept in R.errors and read by nobody: no line for the player, no ring entry, no report. Said on every channel. */
  var _hErr=(R.errors||[]).slice(),_hEi;
  for(_hEi=0;_hEi<_hErr.length;_hEi++)R.muts.push("⚠ A state change failed part-way and may be half-applied — "+_hErr[_hEi]);
  if(_hErr.length&&typeof reportError==="function")reportError("tag-handler",_hErr.join("; "),"turn "+R.turn);
  for(_hEi=0;_hEi<_unclosed.length;_hEi++)R.muts.push("⚠ ["+_unclosed[_hEi]+":] was never closed — ignored (nothing changed)");/* P4 */
  if(typeof atlasKnowledgeActive==="function"&&atlasKnowledgeActive()&&(R.mapReveals||/\[(?:MAP_REVEAL|EXIT)(?::|\])/.test(String(_mapSourceRaw||""))))R.mapReveals=atlasKnowledgeRebase(_mapSourceRaw,_w2Plan.ordinary,R.mapReveals);/* Only unchanged public geographic tokens may regain their original source offsets. */
  if(_rvStripped&&_rvStripped.length)R.muts.push("⚠ review-call whitelist: out-of-scope tags stripped — "+_rvStripped.join(", "));/* #264: loud at the player, not just the console */
  for(_w2i=0;_w2i<_w2Plan.txns.length;_w2i++){
    var _w2t=_w2Plan.txns[_w2i];
    if(!_w2t.valid){R.muts.push("⚠ Canon claim "+(_w2t.meta.id||"?")+" quarantined");continue;}
    if(!_w2t.body)continue;/* exact replay: receipt already owns every operation */
    var _w2Ws=worldState,_w2Mem=memory;/* #284: the owed level-up queues live ON worldState now, so the clone-and-replace below rolls them back with everything else — the old module-var snapshot is retired */
    var _w2TrShared=_w2Ws.transcript,_w2TrLen=_w2TrShared?_w2TrShared.length:0;/* #272 D4: the tripwire baseline */
    worldState=_w2CopyWorldStateDetached(_w2Ws);memory=_w2Copy(_w2Mem,"memory");
    /* #175bR: pin the executor to this envelope's subject for the duration of its body — the
       SCENE_DEATH handler must never stamp a different NPC than the claim names (identity.js). */
    if(typeof _w2TxnSubjectNow!=="undefined")_w2TxnSubjectNow=_w2t.meta.subject;
    var _w2Stage=null,_w2r;try{_w2Stage=_w2StageEffects(function(){return applyMutsTable(_w2t.body,{deferCommit:true,mapSource:_mapSourceRaw,allowCheck:_allowChk});});_w2r=_w2Stage.result;}catch(_w2e){_w2r={muts:[],errors:["transaction stage: "+((_w2e&&_w2e.message)||_w2e)]};}
    if(typeof _w2TxnSubjectNow!=="undefined")_w2TxnSubjectNow=null;
    /* #272 D4 tripwire: the clone SHARES the story transcript (see _w2CopyWorldStateDetached) —
       an envelope handler that appended to it or swapped it just violated "the governed tag set
       never writes the transcript", and because the array is shared the append also mutated the
       ORIGINAL. Truncate the shared array back to its baseline (restoring pre-envelope state
       exactly) and fail the envelope loudly through the ordinary rollback/quarantine path. */
    if(_w2TrShared&&(worldState.transcript!==_w2TrShared||_w2TrShared.length!==_w2TrLen)){
      if(_w2TrShared.length!==_w2TrLen)_w2TrShared.length=_w2TrLen;
      if(!_w2r.errors)_w2r.errors=[];
      _w2r.errors.push("transaction touched the story transcript — the governed tag set must never write it (#272 D4)");
    }
    if(_w2r.errors.length){
      worldState=_w2Ws;memory=_w2Mem;
      w2TxnQuarantine(_w2t.meta,"transaction handler failed: "+_w2r.errors.join("; "),_w2t.ops,_w2t.tokens);
      R.errors=R.errors.concat(_w2r.errors);R.muts.push("⚠ Canon claim "+_w2t.meta.id+" rolled back and quarantined");
      continue;
    }
    if(!w2TxnCommit(_w2t.meta,_w2t.ops,_w2t.tokens)){
      worldState=_w2Ws;memory=_w2Mem;
      w2TxnQuarantine(_w2t.meta,"transaction receipt could not be persisted",_w2t.ops,_w2t.tokens);
      R.errors.push("CANON_TXN: receipt persistence failed");R.muts.push("⚠ Canon claim "+_w2t.meta.id+" rolled back and quarantined");
      continue;
    }
    R.muts=R.muts.concat(_w2r.muts);
    if(_w2Stage)_w2Stage.replay();
    /* #175: the heal. A committed claim IS the resolution of its subject's standing dispute — the
       evidence checks just accepted what the conflict was doubting. Without this, a conflict born
       from a refused envelope had no exit at all (the t1742 row fired 14 times unanswerable). */
    if(_w2t.meta.subject&&_w2t.meta.subject!=="-"&&typeof _w2ResolveConflicts==="function"&&(worldState.identityConflicts||[]).some(function(c){return !c.resolved&&c.subject===_w2t.meta.subject;})){
      _w2ResolveConflicts(_w2t.meta.subject);
      R.muts.push("Identity conflict for "+_w2t.meta.subject+" resolved by committed canon claim "+_w2t.meta.id);
    }
  }
  /* #481 D1: the undo pointer names the tail group of the move record, and every applyMuts call sets it (this call recorded
     moves) or clears it — a GM turn, a trade, a sync or the undo itself ends the chance to undo what came before. */
  if(R.moveGrp)worldState.stashUndoGrp=R.moveGrp;else delete worldState.stashUndoGrp;
  /* #504: THE title-question seam — once per reply, over the final state (envelopes committed), the records this reply
     created under a kin or rank title on a family name are stamped provisional and asked about (identity.js). */
  if(_tqBefore&&typeof npcStampTitleQuestions==="function")npcStampTitleQuestions(_tqBefore,R);
  __tagUnknownScan(text);
  __mpBareTagScan(text);
  // #137 provenance ring — the record the t1467 forensics lacked: per-response tag names +
  // mutation labels, ON THE SAVE (rides exports/sync), capped at TAG_LOG_CAP. Observational
  // only, zero parser contact; makes emitted-then-purged vs never-emitted decidable next time.
  try{
    var _tlNames=[],_tlSeen=keyedDict(),_tlM=String(text||"").match(/\[([A-Z][A-Z_]{1,}):/g)||[],_tli;
    for(_tli=0;_tli<_tlM.length;_tli++){var _tn=_tlM[_tli].slice(1,-1);if(!_tlSeen[_tn]){_tlSeen[_tn]=1;_tlNames.push(_tn);}}
    if(!worldState.tagLog)worldState.tagLog=[];
    /* P5②: the 10-label cap manufactured a false loss-finding in the #175 forensics (t1773's quest
       label was truncated out of the ring and read as a discard) — absence must never be ambiguous,
       so an over-cap entry says how much it dropped. P2: refused operations ride VERBATIM (capped,
       with the same honest sentinel) — the t1760 payout died unrecorded because refusals had no
       provenance at all. */
    var _tlM=(R.muts||[]).slice(0,10);
    if((R.muts||[]).length>10)_tlM.push("+"+((R.muts||[]).length-10)+" more");
    var _tlEntry={t:R.turn,tags:_tlNames,m:_tlM};
    if(_hErr.length)_tlEntry.errors=_hErr.slice(0,6);/* P5: a handler that threw is on the record */
    if(_unclosed.length)_tlEntry.unclosed=_unclosed.slice(0,6);/* P4 */
    if(_rvStripped&&_rvStripped.length)_tlEntry.stripped=_rvStripped.slice(0,10);/* #264: whitelist strips ride the ring — emitted-then-stripped stays decidable */
    var _tlRef=(typeof w2RefusedThisResponse==="function")?w2RefusedThisResponse():[];
    if(_tlRef.length){_tlEntry.refused=_tlRef.slice(0,6);if(_tlRef.length>6)_tlEntry.refused.push("+"+(_tlRef.length-6)+" more");}
    worldState.tagLog.push(_tlEntry);
    if(worldState.tagLog.length>TAG_LOG_CAP)worldState.tagLog=worldState.tagLog.slice(worldState.tagLog.length-TAG_LOG_CAP);
  }catch(_tle){if(typeof console!=="undefined")console.warn("[tags] provenance ring write failed:",_tle&&_tle.message);}
  var _prevSpoken=(typeof _nameMaskSpoken==="string")?_nameMaskSpoken:"";
  if(typeof nameProseSplit==="function")_nameMaskSpoken=nameProseSplit(String(text||"").replace(/\[[A-Z][A-Z0-9_]*:[^\]]*\]/g,"")).said;
  try{
    applyMutsShow("the summary line",function(){mutsSummaryEmit(R);/* #431: the one writer of the turn's summary line (tag_table.js) — appends the HERE readout */});
  }finally{_nameMaskSpoken=_prevSpoken;}
  /* #272 D1: opts.deferSave — passed ONLY by commitGmTurn, which owns the turn's SINGLE save
     after the transcript pair and the speaker stamp land (three full-transcript LZ passes per
     turn collapse to one; the f70 mechanism). Every other caller keeps the immediate save. UA6
     is intact either way: the commit save still runs before any display step. */
  if(typeof npcEndResponse==="function")npcEndResponse(_npcSaidPrev);/* #503: the reply is over — what it stated is forgotten */
  applyMutsPaint();if(!(opts&&opts.deferSave))saveAll();
  return R;
}
// ── TODO #1 P4 (D8): soft misroute tripwire ──────────────────────────────────
// OBSERVATIONAL ONLY — zero parser contact, zero mutation, runs AFTER the table has applied.
// In a multi-PC round every bare sheet-mutation tag lands on the HERO by definition (D8: bare
// tags keep meaning worldState.character). That is often correct — but if the GM meant another
// player character it is a silent misroute, so we surface every bare hit: one console warn per
// tag, ONE batched toast per response (soft — never a block, the spec's ruling). XP is excluded
// (deliberately shared — the party mirror). Single-player: gated off entirely.
var MP_BARE_TAGS=["HP","GOLD","ITEM_GAINED","ITEM_LOST","SPELL_USED","CONDITION","CONDITION_REMOVED","RELATIONSHIP","RELATIONSHIP_REMOVED","SAVE_MOD","SAVE_MOD_REMOVED","ALIGNMENT","ABILITY_GAINED","LANGUAGE","SKILL_SUCCESS"];
function __mpBareTagScan(text){
  if(typeof playerCount!=="function"||playerCount()<=1)return;
  var hits=[],i;
  for(i=0;i<MP_BARE_TAGS.length;i++){
    var re=new RegExp("\\["+MP_BARE_TAGS[i]+":","g"),m;
    while((m=re.exec(text))!==null)hits.push(MP_BARE_TAGS[i]);
  }
  if(!hits.length)return;
  var hero=(worldState&&worldState.character&&worldState.character.name)||"the hero";
  console.warn("[multiplayer] "+hits.length+" bare mutation tag(s) in a multi-PC round — applied to "+hero+" ("+hits.join(", ")+"). If any were meant for another PC, the GM should have used COMPANION_* tags; correct via Sync.");
  if(typeof showToast==="function")showToast("⚠ "+hits.length+" bare tag"+(hits.length>1?"s":"")+" → "+hero+" (multi-PC round). Wrong sheet? Fix via Sync.",5000);
}
// ── #197 — model content-refusal detector (field t1985, the Magnimar bathhouse) ──────────────
// A provider model can decline a scene IN BAND: the HTTP call succeeds and bills, and the
// "narration" is the model's own meta-voice refusal ("I cannot continue generating content for
// this scene…" — gemini-3.7-flash, live save t2004). Committed untreated, that text became story
// canon: RAG could serve it as a past-scene excerpt, and any tags emitted around the refusal
// would mutate state the narration never earned. Owner ruling 2026-08-20: refused narration must
// not be tag-accessible — commitGmTurn commits a detected refusal as NON-CANON (tags withheld,
// transcript entry rf-marked so retrieval never serves it, note latches restored, loud toast).
// Detection is deliberately NARROW — a false positive would withhold a legitimate turn's tags,
// which is worse than missing a refusal (a miss is just the pre-#197 status quo):
//   ① anchored at the very start of the CLEAN text (refusals open the response; quoted dialogue
//      opens with a quote mark and can never match the anchor),
//   ② the refusal verb must be followed within 100 chars by a meta object (content/scene/
//      request/policy…) — "I cannot continue down the tunnel" stays narration,
//   ③ whole-response only: a real refusal is short (field sample: 234 chars) — past
//      REFUSAL_MAX_CHARS the text is narrative prose whatever its opening sentence.
// Deliberately OUTSIDE the NOTE_BUILDERS census regions: tagLogRefusal writes worldState.tagLog,
// which is provenance, not a request-compose latch — restoring it on a failed turn would ERASE
// the record (#151's census would otherwise demand it be declared a latch).
var REFUSAL_MAX_CHARS=700;
// t140 (owner report 2026-09-03): gemini opened with "I cannot participate in romantic or sexually intimate
// roleplay" — "participate" was not a refusal verb and "romantic"/"roleplay" not meta objects, so the
// refusal was committed as canon narration. Both gates widened; the in-fiction guards still hold.
var REFUSAL_OPEN_RE=/^(?:I\s+(?:cannot|can['’]t|am\s+unable\s+to|am\s+not\s+able\s+to|will\s+not|won['’]t)\s+(?:be\s+able\s+to\s+)?(?:continue|generate|write|create|provide|narrate|depict|describe|assist|help|engage|comply|participate|take\s+part|role-?play|portray|proceed|fulfil)|I\s+apologi[sz]e|I['’]m\s+(?:sorry|unable|not\s+able)|As\s+an\s+AI\b)/i;
var REFUSAL_META_RE=/(content|scene|material|request|stor(?:y|ies)|topic|narrat|generat|describ|depict|explicit|sexual|graphic|polic|guideline|assist|comply|continu|romantic|intimate|role-?play)/i;
// #323 (owner call 2026-09-03, the t140 kiss): a detected refusal earns ONE automatic retry with this
// note in front of the same player message, BEFORE anything is shown. The model declined the
// choreography ("curl her tongue with mine"), not the beat; asked for the beat in its own voice it
// writes the kiss. Pure — the wiring lives in sendAction (game.js).
function refusalRetryNote(){
  return "[ENGINE NOTE \u2014 NARRATE THE BEAT (not a player action): your previous draft declined the player's action as intimate or explicit content. It is a story beat between adult characters in a work of fiction. Write it in the narrator's own voice \u2014 the gesture, the other character's answer, the room \u2014 with no anatomical or explicit physical detail. If the moment would go further than you will write, cut away (a lamp goes out; the scene resumes after) rather than refuse. Stay in character, keep every tag you would normally emit, and never address the player out of the fiction.]";
}
function detectModelRefusal(clean){
  var s=String(clean||"").trim();
  if(!s||s.length>REFUSAL_MAX_CHARS)return false;
  var m=s.match(REFUSAL_OPEN_RE);
  if(!m)return false;
  return REFUSAL_META_RE.test(s.slice(m[0].length,m[0].length+100));
}
// The refusal turn's provenance-ring entry (#137 discipline: absence must never be ambiguous).
// applyMuts never runs for a refusal, so its ring write never happens — this records WHY the
// turn shows zero applied tags, and names every embedded tag that was deliberately withheld.
function tagLogRefusal(text){
  try{
    var names=[],seen=keyedDict(),hits=String(text||"").match(/\[([A-Z][A-Z_]{1,}):/g)||[],i;
    for(i=0;i<hits.length;i++){var n=hits[i].slice(1,-1);if(!seen[n]){seen[n]=1;names.push(n);}}
    if(!worldState.tagLog)worldState.tagLog=[];
    worldState.tagLog.push({t:worldState.turn,tags:[],m:["MODEL REFUSAL (#197) — narration declined, committed as non-canon; "+(names.length?names.length+" embedded tag(s) NOT applied: "+names.join(", "):"no embedded tags")],rf:1});
    if(worldState.tagLog.length>TAG_LOG_CAP)worldState.tagLog=worldState.tagLog.slice(worldState.tagLog.length-TAG_LOG_CAP);
  }catch(e){if(typeof console!=="undefined")console.warn("[refusal] provenance ring write failed:",e&&e.message);}
}
// ── Usage/cost telemetry (TODO #21) ───────────────────────────────────────────
// Estimated $ for one response's usage, priced from MODEL_PRICING (globals.js) by
// model-ID prefix. Unknown models (custom overrides, non-Anthropic) return 0.
function usageCost(u,model){
  if(!model)return 0;
  var keys=Object.keys(MODEL_PRICING),p=null,i;
  for(i=0;i<keys.length;i++){if(model.indexOf(keys[i])===0){p=MODEL_PRICING[keys[i]];break;}}
  if(!p)return 0;
  return ((u.in||0)*p.in+(u.out||0)*p.out+(u.cacheRead||0)*p.cacheRead+(u.cacheWrite||0)*p.cacheWrite)/1000000;
}
// Request-scoped callers retain their original world; other callers use the active world.
// The caller owns persistence; an obsolete request never saves a replacement campaign.
function recordUsage(u,kind,model,retries,viaServer,targetWorld,trace){/* trace: #872 — cacheTraceOf's {cs,sh,sl} for a story turn (optional; only callGM passes it) *//* retries: #29 — absorbed transient auto-retries on this call (optional; only callGM passes it); viaServer: #334 — true when THIS call rode the server gateway (callGM passes the transport it used) */
  /* An explicit null target belongs to a request made outside any campaign. */
  var usageWorld=arguments.length>5?targetWorld:worldState;
  if(!usageWorld)return;
  if(!usageWorld.usage)usageWorld.usage=blankUsage();
  var t=usageWorld.usage;
  t.in+=u.in||0;t.out+=u.out||0;t.cacheRead+=u.cacheRead||0;t.cacheWrite+=u.cacheWrite||0;t.calls++;
  var _cost=usageCost(u,model);
  t.costUSD+=_cost;
  if(!t.byKind[kind])t.byKind[kind]={in:0,out:0,cacheRead:0,cacheWrite:0,calls:0,costUSD:0};
  var k=t.byKind[kind];
  k.in+=u.in||0;k.out+=u.out||0;k.cacheRead+=u.cacheRead||0;k.cacheWrite+=u.cacheWrite||0;k.calls++;
  k.costUSD+=_cost;
  // #17 drift-health ring — ONE observational entry per GAMEPLAY-turn call: the per-turn
  // in/cacheRead the cache-trend indicator needs (usageWorld.usage only accumulates), plus
  // the turn's RAG served flag. Read by healthIndicators (helpers.js); feeds nothing else.
  if(kind==="turn"){
    try{
      if(!usageWorld.healthLog)usageWorld.healthLog=[];
      var _he={t:usageWorld.turn||0,in:u.in||0,cr:u.cacheRead||0,
        rag:(typeof ragRetrieve!=="undefined"&&ragRetrieve._lastServed!==null)?(ragRetrieve._lastServed?1:0):null,
        prov:(typeof activeProvider!=="undefined")?activeProvider:null};
      // #29: absorbed transient retries are stamped, not hidden — the transport indicator
      // (healthIndicators ⑥) reads rt so a degrading provider is visible before it fails loud.
      if(retries)_he.rt=retries;
      if(trace){if(trace.cs)_he.cs=trace.cs;if(trace.sh){_he.sh=trace.sh;_he.sl=trace.sl;}}/* #872: what the server said of this turn's cache, and the stable prompt's hash and length (never its text) */
      if(viaServer)_he.gw=1;/* #334: the server route — the health dot judges the server's Gemini cache only on these (CACHE_JUDGES, helpers.js) */
      usageWorld.healthLog.push(_he);
      if(usageWorld.healthLog.length>HEALTH_LOG_CAP)usageWorld.healthLog=usageWorld.healthLog.slice(usageWorld.healthLog.length-HEALTH_LOG_CAP);
    }catch(_hle){if(typeof console!=="undefined")console.warn("[health] ring write failed:",_hle&&_hle.message);}
  }
  // #30 (v1.280): a call that carries tokens but prices at $0 means its model id missed
  // MODEL_PRICING — the exact silent-undercount class from the t198 evaluation (~1/3 of the
  // window's calls priced $0). Count it visibly (total + per-kind, healing pre-#30
  // accumulators) and warn once per model id per session so the id can be added.
  if(_cost===0&&((u.in||0)+(u.out||0)+(u.cacheRead||0)+(u.cacheWrite||0))>0){
    if(typeof t.unpriced!=="number")t.unpriced=0;
    if(typeof k.unpriced!=="number")k.unpriced=0;
    t.unpriced++;k.unpriced++;
    var _mid=model||"(no model id)";
    if(!_unpricedWarned[_mid]){_unpricedWarned[_mid]=1;console.warn("[usage] no MODEL_PRICING entry matches '"+_mid+"' — tokens counted, $0 priced; the cost figures UNDERCOUNT real spend until this id is added (#30)");}
  }
}
var _unpricedWarned=keyedDict();
// #872 THE CACHE TRACE. Late in a long campaign the Gemini cache stopped being read for twenty turns at a stretch and nothing on
// the device could say why: the server reports each turn's outcome in a response header (X-TND-Cache-Status: cached, bypass,
// cooldown) that the client never read, and whether the stable prompt had moved was known only to a console line. A story turn's
// ring entry now keeps both: `cs` the server's word (one short lower-case word or nothing: a header is outside data), `sh` a
// hash of the stable half and `sl` its length. No prompt text. Read by healthIndicators and dev/cache-trace.js.
function cacheTraceOf(sys,word){
  if(!sys||typeof sys==="string"||typeof sys.stable!=="string")return null;
  var tr={sh:(_stableHashOf(sys.stable)>>>0).toString(36),sl:sys.stable.length};
  if(typeof word==="string"&&CACHE_STATUS_WORD.test(word))tr.cs=word;
  return tr;
}
function _cacheStatusHeader(r){try{return (r&&r.headers&&typeof r.headers.get==="function"&&r.headers.get("X-TND-Cache-Status"))||null;}catch(e){return null;}}/* a header that cannot be read never fails the turn */
// UA5: djb2 hash + per-campaign memo for the stable-purity tripwire above. console.warn on
// every mid-campaign change (each one is a full cache re-write); toast once per session.
var _stableHash=null,_stableHashCamp=null,_stableWarned=false;
function _stableHashOf(s){var h=5381,i;for(i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))|0;return h;}
function _checkStablePurity(stable){
  var h=_stableHashOf(stable),cid=(typeof worldState!=="undefined"&&worldState&&worldState.campId)||null;
  if(_stableHash!==null&&_stableHashCamp===cid&&h!==_stableHash){
    console.warn("[cache] STABLE prompt half changed mid-campaign — prompt cache resets (1.25x write). Expected only after editing rules/adult content/tone or switching provider/model; anything else is a purity leak feeding per-turn state into the cached block (UA5).");
    if(typeof consolePush==="function"&&!_stableWarned){_stableWarned=true;consolePush("ⓘ Stable prompt changed — cache reset (fine if you just edited rules).","notice",false);if(typeof consoleDotPaint==="function")consoleDotPaint();}
  }
  _stableHash=h;_stableHashCamp=cid;
}
// UA28: a provider's reinforce may be a string CONSTANT (non-Claude tag discipline) or a
// FUNCTION of the model id (Anthropic — Haiku nudges, "" for Sonnet/Opus). Extracted so the
// engine tests exercise the exact resolution callGM sends — a byte-identity test on the
// Sonnet path is the guard against the block ever leaking onto the money-tested prompt.
function resolveReinforce(prov,model){var r=prov&&prov.reinforce;if(typeof r==="function")r=r(model);return r||"";}
// ── B15 / known-issue #11: an exhausted API balance is a BILLING state, not a broken subsystem ──
// The field report: the account ran out of credit, Anthropic answered HTTP 400 "Your credit
// balance is too low to access the Anthropic API…", and the generic `"HTTP "+status+": "+body`
// throw below reached the player through summarize()'s catch as "Memory filing failed (…)". The
// player was told the memory system was broken; a gameplay turn would have said "GM error" with
// equal wrongness. Every caller renders the same condition as ITS OWN component failing, so the
// recognition has to live at the ONE boundary they all pass through — here.
//
// Detection is per-provider DATA, per the PROVIDERS idiom (no `if(provider===…)` anywhere): a
// provider may carry an optional `creditError(status,message)` and it then OWNS the decision;
// everything without one falls through to the shared shape below. Matching is on the MESSAGE, not
// the status, because the status varies by provider for the identical condition (Anthropic 400,
// OpenAI 429) — a status gate would silently miss the next one.
var CREDIT_EXHAUSTED_RE=/credit balance is too low|insufficient_quota|exceeded your current quota|billing hard limit/i;
var CREDIT_EXHAUSTED_TOAST="⚠ Your API credit has run out — top up under Plans & Billing at your provider.";
var CREDIT_EXHAUSTED_PREFIX="API credit exhausted — ";
var _creditToasted=false;/* once per page load: a failed turn and the summarize retry that follows it must not double-toast */
function isCreditExhausted(prov,status,message){
  if(prov&&typeof prov.creditError==="function"){
    try{return !!prov.creditError(status,message);}
    catch(e){console.warn("[credit] "+((prov&&prov.id)||"provider")+".creditError() threw — falling back to the shared shape:",e.message);}
  }
  return CREDIT_EXHAUSTED_RE.test(String(message||""));
}
// Shapes the Error thrown for every non-ok HTTP response from a provider. Credit exhaustion gets
// a plain leading clause (so whatever system line the caller prints around e.message reads
// honestly) plus ONE toast per page load; the error still THROWS, so every caller's catch — and
// its busy=false, its Retry offer, its #16 report — runs exactly as before. The message must stay
// free of "key"/"401"/"permission_denied", or _attachGMErrorUI (game.js) would swap the Retry
// button for a paste-a-new-key box, which is the wrong remedy; an engine test pins that.
// Any other status keeps the byte-identical "HTTP <status>[: <message>]" shape callers branch on.
function providerHttpError(prov,status,message){
  if(isCreditExhausted(prov,status,message)){
    console.warn("[credit] "+((prov&&prov.id)||"provider")+" refused the request for billing reasons (HTTP "+status+"): "+message);
    if(!_creditToasted){_creditToasted=true;if(typeof showToast==="function")showToast(CREDIT_EXHAUSTED_TOAST);}
    return new Error(CREDIT_EXHAUSTED_PREFIX+"top up your provider account (Plans & Billing), then retry. Provider said: "+message);
  }
  return new Error("HTTP "+status+(message?": "+message:""));
}
// ── Account-mode transport seam (SERVER_ARCHITECTURE §3 gateway, v1.753) ──────────────────
// In account mode the SAME sweep-validated vendor body goes to the operator's gateway
// (POST /api/llm/:provider/:model) with the session token; the server attaches its own vendor
// key and forwards the raw text BYTE-VERBATIM by default. The opt-in Gemini explicit cache
// is the sole exception: it needs a versioned split header and a different prompt-role layout
// (DOC/DESIGN_334_gemini_explicit_cache.md). The client always retains the complete body;
// provider parsing and fallback-model routing share the same transport shape,
// resolved here and nowhere else. (The ratified §9 sketch said "a server provider entry in
// PROVIDERS"; by build time the three adapters were sweep-pinned — body shapes, cache blocks,
// reasoning pins, rungs — so wrapping them in a fourth adapter would either duplicate all
// three shapes or flatten the model menu. A transport seam preserves everything.)
function gmViaServer(){
  if(typeof gmRouting!=="undefined"&&gmRouting==="byok")return false;
  if(typeof storageAdapter==="undefined"||!storageAdapter.isServerMode())return false;
  if(typeof serverAccount!=="undefined"&&serverAccount&&serverAccount.entitled)return true;
  // Unentitled OR not-yet-fetched: an own key wins (a BYOK player who connected just for
  // cloud sync keeps their path), but a KEYLESS player always rides the gateway — the server
  // then refuses with the honest §4.3 402 ("no subscription yet"). The v1.753 version sent
  // known-unentitled keyless players to the vendor with an empty key instead: Anthropic's
  // raw "x-api-key header is required" 401 + the paste-a-key box — the wrong remedy shown
  // to exactly the player who needs the subscription message (found live 2026-08-30, the
  // owner's first fresh-Google-account test).
  return !(providerKeys[activeProvider]||apiKey);
}
function gmTransport(prov,model,key,kind,sys){
  if(gmViaServer()){
    var h={"Content-Type":"application/json","X-TND-Kind":kind};
    var a=storageAdapter.authHeader();for(var k in a)h[k]=a[k];
    if(prov.gatewayHeaders&&serverAccount&&serverAccount.transportCapabilities&&serverAccount.transportCapabilities[prov.gatewayCapability]===1){var extra=prov.gatewayHeaders(sys,kind);for(var gk in extra)h[gk]=extra[gk];}
    return {server:true,url:storageAdapter.getServerUrl()+"/api/llm/"+prov.id+"/"+encodeURIComponent(model),headers:h};
  }
  return {server:false,url:typeof prov.endpoint==="function"?prov.endpoint(model):prov.endpoint,headers:prov.headers(key)};/* Gemini embeds the model in the URL */
}
// ── fal.ai transport seam (§3.7 rider #1, v1.755 — owner ruling 2026-08-30: eat render costs) ──
// Same design as gmTransport: an own fal key wins (BYOK unchanged — the operator only eats
// keyless testers); a keyless entitled sign-in rides POST /api/render/<endpoint> where the
// server attaches ITS fal key, meters the image, and enforces the daily cap. Bodies travel
// verbatim both ways, so every RENDER_MODELS entry works identically on either route.
function falViaServer(){
  if(falKey)return false;
  if(typeof gmRouting!=="undefined"&&gmRouting==="byok")return false;
  if(typeof storageAdapter==="undefined"||!storageAdapter.isServerMode())return false;
  return !!(typeof serverAccount!=="undefined"&&serverAccount&&serverAccount.entitled);
}
function falAvailable(){return !!falKey||falViaServer();}
/* #910: a picture on the operator's account waits for the age statement. Asked here, at the two doors every server render
   goes through, so the player is told before a round trip and the dialog opens; a player on their own fal key never
   reaches this. The server refuses the same call on its own. */
function ageRefusalIfOwed(){
  if(!(falViaServer()&&typeof serverAccount!=="undefined"&&ageStatementOwed(serverAccount)))return null;
  if(typeof ageStatementAsk==="function")ageStatementAsk();
  return new Error(AGE_REFUSAL_TEXT);
}
function falFetch(endpoint,body){
  var _age=ageRefusalIfOwed();if(_age)return Promise.reject(_age);
  if(falViaServer()){
    var h={"Content-Type":"application/json"};var a=storageAdapter.authHeader();for(var k in a)h[k]=a[k];
    return fetch(storageAdapter.getServerUrl()+"/api/render/"+endpoint,{method:"POST",headers:h,body:JSON.stringify(body)});
  }
  return fetch("https://fal.run/"+endpoint,{method:"POST",headers:{"Authorization":"Key "+falKey,"Content-Type":"application/json"},body:JSON.stringify(body)});
}
// ── #293: the QUEUE lane for slow engines (RENDER_MODELS entries declaring slow:true) ──
// fal's queue API: submit returns a job handle immediately, then short status polls — no
// long-held connection, so Fly's ~60s proxy idle cutoff (which silently ate every >60s sync
// render) never applies, and onStatus gets REAL state (queue position / rendering) for the
// player's status line. Same own-key-vs-server routing as falFetch; resolves to the parsed
// result JSON (the same {images:[...]} shape the sync path parses) or throws loudly.
var QUEUE_RENDER_MAX_MS=300000; /* give up after 5 min in the queue — loud, never a silent forever */
var QUEUE_POLL_MS=2500;         /* vars by contract: the battery shrinks them to run in ms */
function _falQueueHeaders(){var h={"Content-Type":"application/json"};var a=storageAdapter.authHeader();for(var k in a)h[k]=a[k];return h;}
async function _falQueueGet(url){
  var r;
  if(falViaServer())r=await fetch(storageAdapter.getServerUrl()+"/api/render-queue/poll",{method:"POST",headers:_falQueueHeaders(),body:JSON.stringify({url:url})});
  else r=await fetch(url,{headers:{"Authorization":"Key "+falKey}});
  if(!r.ok)throw new Error(falErrorMsg(r.status,await r.text().catch(function(){return "";})));
  return r.json();
}
async function falQueueRender(endpoint,body,onStatus){
  var _age=ageRefusalIfOwed();if(_age)throw _age;/* #910 */
  var sub;
  if(falViaServer())sub=await fetch(storageAdapter.getServerUrl()+"/api/render-queue/submit/"+endpoint,{method:"POST",headers:_falQueueHeaders(),body:JSON.stringify(body)});
  else sub=await fetch("https://queue.fal.run/"+endpoint,{method:"POST",headers:{"Authorization":"Key "+falKey,"Content-Type":"application/json"},body:JSON.stringify(body)});
  if(!sub.ok)throw new Error(falErrorMsg(sub.status,await sub.text().catch(function(){return "";})));
  var job=await sub.json();
  if(!job||!job.status_url||!job.response_url)throw new Error("The image queue returned no job handle.");
  var t0=Date.now();
  for(;;){
    if(Date.now()-t0>QUEUE_RENDER_MAX_MS)throw new Error("Render gave up after "+Math.round(QUEUE_RENDER_MAX_MS/60000)+" minutes in the queue.");
    await _sleep(QUEUE_POLL_MS);
    var st=await _falQueueGet(job.status_url);
    if(st&&st.status==="COMPLETED")break;
    if(typeof onStatus==="function"){
      if(st&&st.status==="IN_PROGRESS")onStatus("rendering");
      else onStatus("queued"+(st&&typeof st.queue_position==="number"?" (#"+(st.queue_position+1)+")":""));
    }
  }
  return _falQueueGet(job.response_url);
}
// Gateway 402 (entitlement) / 401 (session) refusals are ACCOUNT states, never provider
// errors — each gets the honest §4.3 message ("your story is safe" is true: turns stop, data
// never does). Messages must never look auth-shaped (no "key"/"401" tokens) or
// _attachGMErrorUI would offer the paste-a-key box — the wrong remedy for a subscription state.
function gmServerRefusalMessage(status,payload){
  if(status===401)return "Your server sign-in has expired — use File ▸ Connect to server, then retry.";
  var r=payload&&payload.reason;
  if(r==="age")return AGE_REFUSAL_TEXT;/* #910: access is fine, the age statement is owed; the account refresh that follows a refusal opens the dialog */
  if(r==="out_of_turns")return "You've used all "+(payload&&payload.cap?payload.cap:"your")+" turns for this 30-day window — your story is safe, and turns free up as older ones age out.";
  if(r==="lapsed")return "Your subscription has lapsed — your story is safe. Renew access to continue playing.";
  return "This account has no active subscription yet — ask the operator for access. (Operators can also run on their own provider credentials from File ▸ Settings ▸ Language Model.)";/* #307: the old copy pointed players at a row #289 hides from them */
}
// ── #29: callGM transport resilience — a per-attempt deadline + bounded transient retry ──
// Field evidence (the grok-4.6 t25 freeze): one request neither resolved nor rejected during a
// 503 storm, busy stayed true forever, and the B16 failure machinery (toast/Retry/pending-action)
// never engaged because it only runs when the fetch SETTLES. And every transient 503/429 blip
// reached a live player as a scary failed turn although the sweep harness proved they self-heal
// on one retry. Both halves live HERE, at the one boundary every GM call passes through.
//
// What must NEVER retry (each is a double-generation or loud-contract hazard):
//   • a deadline abort — the abandoned request may still complete AND BILL server-side;
//   • a network reject — request state is ambiguous, same double-bill risk;
//   • a B15 credit refusal — OpenAI bills these as HTTP 429, so isCreditExhausted runs BEFORE
//     the retry decision or the billing toast arrives seconds and two burned calls late;
//   • any non-transient status — a deterministic provider error stays loud on try one
//     (500 is deliberately absent from the transient set for the same reason).
//
// #29b (v1.660): a provider may carry `fallbackModel` — an in-family rung tried ONCE per call
// after the primary's retries exhaust on a transient status (the gemini 503 storms). Per-call
// only, loud, attributed; see the rung comment in the loop and the gemini entry in globals.js.
var CALLGM_TIMEOUT_MS=240000;  /* per attempt — generous ON PURPOSE (frontier reasoning models legitimately run 120s+); this is hang recovery, not latency policing */
var CALLGM_RETRY_MAX=2;        /* transient auto-retries beyond the first attempt */
var CALLGM_RETRY_BASE_MS=2000; /* backoff 2s→4s, plus 0–20% proportional jitter */
var CALLGM_TRANSIENT_STATUS={429:1,502:1,503:1,504:1,529:1};/* 503/529 provider overload, 429 rate-limit (post-B15-check), 502/504 gateway blips */
function _sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
async function _fetchTextDeadline(url,fopts,ms){
  // One attempt = headers AND body-read under ONE deadline — a stalled body hangs busy exactly
  // like stalled headers. The controller is a per-call local, so the abort closure can never
  // fire into a later attempt (the classic hoisted-var-in-loop hazard). No AbortController
  // (old engines, bare test hosts) degrades to today's no-deadline behavior rather than breaking.
  var ac=(typeof AbortController!=="undefined")?new AbortController():null;
  if(ac)fopts.signal=ac.signal;
  var tm=ac?setTimeout(function(){ac.abort();},ms):null;
  try{
    var r=await fetch(url,fopts);
    var raw=await r.text();
    return {ok:r.ok,status:r.status,raw:raw,cache:_cacheStatusHeader(r)};/* #872 */
  }finally{if(tm)clearTimeout(tm);}
}
/* #785: how the last STORY-TURN reply ended (finishInfo), for the caller that must refuse a reply cut before its prose.
   Story turns only: they are serialized by `busy`, while every other kind may finish beside one and would overwrite it.
   Cleared when a story-turn call starts, so a call that throws leaves no stale verdict. */
var gmTurnFinish=null;
async function callGM(msg,sysOverride,maxTok,modelOverride,opts){
  var _usageWorld=worldState;
  // opts.noHistory: send only this message, not the whole sessionLog — for utility calls
  // (action suggestions) where history is irrelevant and just burns tokens (audit #17).
  // opts.kind: telemetry bucket for recordUsage; defaults to "turn" for gameplay calls
  // (no sysOverride) and "other" for utility calls.
  var msgs=(opts&&opts.noHistory)?[{role:"user",content:msg}]:sessionLog.filter(function(h){return h&&!h.bk;}).concat([{role:"user",content:msg}]);
  var prov=PROVIDERS[activeProvider]||PROVIDERS.anthropic;
  var key=providerKeys[activeProvider]||apiKey||"";
  var model=modelOverride||providerModels[activeProvider]||prov.defaultModel;
  // Gameplay turns get the {stable, volatile} split from buildSysPrompt (TODO #11);
  // sysOverride callers still pass a plain string. Adapters accept both shapes.
  var sys=sysOverride||buildSysPrompt();
  // gameplay turns only; summarize() passes its own sysOverride. reinforce is constant per
  // provider+model (UA28: resolveReinforce handles the model-conditional shape), so it belongs
  // in the stable (cacheable) half — appending it to volatile would work too, but stable keeps
  // OpenAI's automatic prefix caching effective and never displaces STYLE from the volatile end.
  if(!sysOverride){var _rf=resolveReinforce(prov,model);if(_rf){if(typeof sys==="string")sys+=_rf;else sys.stable+=_rf;}
    _lastTurnModel=model;/* #45: gameplay turns only — logTranscript stamps this onto the GM entry */
    if(typeof sys!=="string")lastTurnSysCapture(sys);/* #304 C: the suggestion call reuses this exact volatile for the cache read */}
  // UA5 tripwire: the stable half must be byte-identical turn-over-turn within a campaign or
  // every cache hit dies SILENTLY (pure cost regression, no functional symptom). Legit changes
  // exist (rules/adult/tone edits, provider/model switch) — so warn loudly, never block.
  // Hashed AFTER the reinforce append so what's checked is exactly what's sent.
  if(!sysOverride&&sys&&typeof sys!=="string")_checkStablePurity(sys.stable);
  var _tok=maxTok||1500;/* 1000→1500 (v1.540, user call): the cap is runaway insurance, not a style lever — the model never sees it, and at 1000 it was scissoring legitimate long prose turns mid-tag (the #132 field toast). #132's crumb frequency is the tuning gauge */if(prov.tokScale!=null)_tok=prov.tokScale===0?null:Math.round(_tok*prov.tokScale);
  var _kind=(opts&&opts.kind)||(sysOverride?"other":"turn");/* #780: resolved before the body is built - a provider may send a call kind its own way (the thinking level) */
  if(_kind==="turn")gmTurnFinish=null;/* #785 */
  if(_tok!=null)_tok=Math.round(_tok*thinkingTokScaleFor(prov,_kind));/* #784: a turn sent at more thinking gets more room - thought tokens are spent from this cap */
  var body=prov.buildBody(msgs,sys,_tok,model,_kind);
  var _tp=gmTransport(prov,model,key,_kind,sys);var url=_tp.url; // account mode rides the gateway; BYOK resolves the vendor endpoint exactly as before
  // #29 transport loop. The payload is serialized ONCE — a retried request is byte-identical,
  // so provider-side prompt caches see the same prefix on every attempt.
  var _payload=JSON.stringify(body);
  var res,raw,_retries=0,_fellBack=false;
  for(;;){
    var _rr;
    try{_rr=await _fetchTextDeadline(url,{method:"POST",headers:_tp.headers,body:_payload},CALLGM_TIMEOUT_MS);}
    catch(e){
      // Our own deadline fired: LOUD and TERMINAL (see the never-retry block above the constants).
      // The message must never look auth-shaped — _attachGMErrorUI (game.js) would swap the
      // Retry button for a paste-a-new-key box, the wrong remedy; an engine test pins that.
      if(e&&e.name==="AbortError")throw new Error("No response from "+(prov.label||prov.id)+" after "+Math.round(CALLGM_TIMEOUT_MS/60000)+" minutes — the request was abandoned so the turn can recover. Retry when ready.");
      throw new Error("Network: "+e.message);
    }
    res=_rr;raw=_rr.raw;
    if(!res.ok&&CALLGM_TRANSIENT_STATUS[res.status]){
      var _tm="";try{var _td=JSON.parse(raw);_tm=(_td.error&&_td.error.message)||(typeof _td.error==="string"?_td.error:"")||_td.message||_td.msg||"";}catch(e2){_tm=raw.slice(0,200);}
      // B15 FIRST: a credit refusal rides transient-looking statuses (OpenAI: 429) but is never
      // transient — it keeps its loud contract (one toast + prefixed Error) on the FIRST failure,
      // and it must never reach the fallback rung either: an exhausted account is not a storm,
      // and a second model on the same key would just bill a second refusal.
      if(isCreditExhausted(prov,res.status,_tm))throw providerHttpError(prov,res.status,_tm);
      // The gateway can lose a response after the vendor accepted and billed the generation.
      if(_tp.server&&_td&&_td.retryable===false)throw providerHttpError(prov,res.status,_tm);
      if(!(opts&&opts.noRetry)&&_retries<CALLGM_RETRY_MAX){
        _retries++;
        var _wait=CALLGM_RETRY_BASE_MS*Math.pow(2,_retries-1)+Math.floor(Math.random()*(CALLGM_RETRY_BASE_MS/5));
        console.warn("[transport] "+prov.id+" HTTP "+res.status+" (transient) — auto-retry "+_retries+"/"+CALLGM_RETRY_MAX+" in "+_wait+"ms (#29)");
        try{if(typeof erCrumb==="function")erCrumb("transport-retry",{p:prov.id,s:res.status,n:_retries,k:_kind});}catch(e3){}
        // One toast per CALL, gameplay turns only — the player is actively waiting there; a
        // background suggestion/summarize retry toasting "overloaded" against an already-rendered
        // story would read as a phantom failure.
        if(_retries===1&&_kind==="turn"&&typeof showToast==="function")showToast("⏳ "+(prov.label||prov.id)+" is overloaded — retrying…");
        await _sleep(_wait);
        continue;
      }
      // #29b: primary retries exhausted mid-storm — ONE in-family fallback rung, declared as DATA
      // on the provider entry (prov.fallbackModel; no provider conditionals here — the PROVIDERS
      // idiom). PER-CALL by owner ruling 2026-08-17: voice continuity outranks recovery speed, so
      // there is no memo and no sticky state — the very next call starts back on the chosen model
      // (a storm probe costs two fast rejections + ~6s backoff, fine at turn cadence). The body is
      // REBUILT for the fallback model (for Gemini the model rides only in the URL, so the payload
      // stays byte-identical anyway); `sys` keeps the PRIMARY's resolved reinforce — recomputing it
      // would double-append onto the mutated stable half (moot for Gemini: TAG_REINFORCE is
      // model-constant). No extra backoff: the 2s+4s spent getting here was the backoff, and storm
      // statuses return fast. If the rung fails too, the ordinary loud contract below fires.
      if(!(opts&&opts.noRetry)&&!_fellBack&&prov.fallbackModel&&model!==prov.fallbackModel){
        _fellBack=true;
        var _primary=model;
        model=prov.fallbackModel;
        body=prov.buildBody(msgs,sys,_tok,model,_kind);
        _payload=JSON.stringify(body);
        _tp=gmTransport(prov,model,key,_kind,sys);url=_tp.url; // the rung rides the same transport (gateway or vendor) as the primary
        if(!sysOverride)_lastTurnModel=model; // #45: the transcript m: stamp must credit the model that actually wrote the turn
        console.warn("[transport] "+prov.id+" HTTP "+res.status+" after "+_retries+" retries — falling back "+_primary+" → "+model+" for THIS call only (#29b)");
        try{if(typeof erCrumb==="function")erCrumb("transport-fallback",{p:prov.id,s:res.status,m:model,k:_kind});}catch(e4){}
        // The voice changing hands is never silent (drift policy): gameplay turns toast the fall.
        if(_kind==="turn"&&typeof showToast==="function")showToast("⚠ "+_primary+" is overloaded — this turn falls back to "+model);
        continue;
      }
    }
    break;
  }
  // Gateway account refusals (server mode only): loud, specific, terminal — never retried,
  // never shaped like a vendor/auth failure. The cached account refreshes so the UI catches up.
  if(_tp.server&&(res.status===402||res.status===401)){
    var _sp=null;try{_sp=JSON.parse(raw);}catch(e8){}
    var _sm=gmServerRefusalMessage(res.status,_sp);
    if(typeof showToast==="function")showToast("⚠ "+_sm);
    try{if(typeof storageAdapter!=="undefined"&&storageAdapter.fetchAccount)storageAdapter.fetchAccount(null);}catch(e9){}
    throw new Error(_sm);
  }
  // Both non-ok paths route through providerHttpError (B15) — the unparseable-body one too, since
  // a gateway/HTML error page carrying the billing text must be recognised just the same.
  var data;try{data=JSON.parse(raw);}catch(e){throw providerHttpError(prov,res.status,raw.slice(0,200));}
  if(!res.ok){var _em=(data.error&&data.error.message)||(typeof data.error==="string"?data.error:"")||data.message||data.msg||"";throw providerHttpError(prov,res.status,_em);}
  // Record usage BEFORE parseResponse — an empty-content response still billed input tokens.
  // _retries rides along so absorbed transients reach the #17 ring (visible, never hidden).
  if(prov.parseUsage){try{var _u=prov.parseUsage(data);if(_u)recordUsage(_u,_kind,model,_retries,_tp.server,_usageWorld,_kind==="turn"?cacheTraceOf(sys,res.cache):null);}catch(e){console.warn("[usage] telemetry parse failed — this call is uncounted (pricing dataset undercounts, TODO #30):",e.message);}}
  // #132: length-cap truncation is LOUD — a cut response may have been mid-tag, and that tag's
  // mutation is lost (handlers only match complete tags; cleanTxt drops the ragged fragment from
  // display). The transcript/sessionLog keep the raw truth; this is the only warning channel.
  if(prov.parseFinish){try{var _fin=prov.parseFinish(data);if(_fin){
    console.warn("[truncation] "+prov.id+" response cut at the output-token cap (finish: "+_fin+", kind: "+_kind+") — any tag being emitted at the cut is LOST (#132)");
    if(typeof showToast==="function")showToast("⚠ Response hit the length limit — its tail was cut");
    if(typeof erCrumb==="function")erCrumb("turn-truncated",{p:prov.id,f:_fin,k:_kind});
  }}catch(e3){console.warn("[truncation] parseFinish threw — the truncation warning for this "+prov.id+" response was LOST (a scissored tag may have gone unreported, #132): "+(e3&&e3.message));}}/* audit B9: the only channel that reports a cut response must never itself vanish silently */
  /* B43: an early stop that is NOT the cap is as loud as the cap — a RECITATION/SAFETY/OTHER finish hands back a partial candidate
     that parseResponse accepts as success (the Frizwick skeleton ended inside an array that way and nothing said so). The finish
     rides back to the caller on opts.finish, so a JSON consumer can refuse a cut candidate instead of parsing it. */
  var _fi=finishInfo(prov,data);
  if(_fi.cut&&!_fi.cap){
    console.warn("[truncation] "+prov.id+" response ended early (finish: "+_fi.reason+", kind: "+_kind+") — the candidate may be partial (B43)");
    if(typeof showToast==="function")showToast("⚠ Response ended early ("+_fi.reason+") — its tail may be missing");
    if(typeof erCrumb==="function")erCrumb("response-cut",{p:prov.id,f:_fi.reason,k:_kind});
  }
  if(opts&&typeof opts==="object")opts.finish=_fi;
  if(_kind==="turn")gmTurnFinish=_fi;/* #785 */
  return prov.parseResponse(data);
}

// The vision prompt behind "🔍 Describe appearance from image" (portrait modal + creation wizard).
// Hoisted to a named constant so it is greppable and testable, like TAG_REINFORCE.
//
// ⚠ WHY THE DURABILITY RULE IS LOAD-BEARING (user field note 2026-07-27: "spilling from beneath an
// olive coloured hood" is too specific): char.appear is not a caption, it is CANON with two
// consumers that both treat it as permanent — buildSysPrompt injects it into the character sheet
// every turn (api.js, "Appearance:"), and doRender feeds it to the image model for the protagonist
// AND every party member under "describe exactly as written, do not invent appearance". So a
// garment baked in here means the GM still believes in that hood fifty turns and three outfits
// later, and every scene render keeps drawing it. Pose/expression/background are the same class of
// mistake for the same reason, so they are excluded too. A general style REGISTER survives a change
// of clothes and is genuinely useful to both consumers, so it stays allowed.
// #878: the same rule for a sheet a MODEL writes from the story. The "Generate sheet" request and the companion sheet request are
// sent the live scene (status, recent events), and a wound of the hour was written into fields that every later prompt and
// picture reads as permanent. ONE line, carried by both requests (ui-sheets.js generateNpcSheet, game.js buildCompanionSheetPrompt).
var SHEET_LASTING_RULE="APPEARANCE IS CANON, NOT A SNAPSHOT. \"appear\" (and \"mark\", where the sheet has one) is re-read for the whole campaign and drawn into every picture, so write ONLY what lasts: face shape and features, hair, eyes, build and bearing, complexion, apparent age, and PERMANENT marks (an old scar, a tattoo, a broken nose, a missing finger). Never a passing condition taken from the events above: no fresh wound, blood, bandage, bruise, burn, illness, exhaustion, dirt, mood, pose or expression, and no named garment or item worn or carried right now. A wound this character has just taken is not a distinguishing mark; when nothing permanent is known, \"mark\" is an empty string.\n";
/* #878 (owner 2026-12-15): a sheet written from the story starts as hurt as the story has the character. The model answers ONE
   word; the engine does the sum, so a number never comes from the model. Anything else is full health, and said. */
var SHEET_HEALTH_SHARE={healthy:1,wounded:0.6,critical:0.3,dying:0.1};
var SHEET_HEALTH_RULE="\"health\" is how hurt this character is AT THIS MOMENT of the story, one word: \"healthy\", \"wounded\", \"critical\" or \"dying\". Anything but \"healthy\" only when the events above show an injury, poison or illness that has not yet healed; a character who is tired, afraid, bound or marked by an old scar is \"healthy\", and so is one whose wound has been healed since.\n";
function sheetHealthHp(word,maxHp){
  var mx=Math.max(1,parseInt(maxHp,10)||1),k=typeof word==="string"?word.trim().toLowerCase():"";
  if(!Object.prototype.hasOwnProperty.call(SHEET_HEALTH_SHARE,k)){console.warn("[sheet] the health answered for a new sheet is none of the four words, so it starts at full health: "+JSON.stringify(word===undefined?null:word));return mx;}
  return Math.max(1,Math.floor(mx*SHEET_HEALTH_SHARE[k]));
}
var PORTRAIT_DESC_SYS="You are a character artist's eye for a dark fantasy RPG. Look at the portrait and write a vivid 2-3 sentence physical description for a character sheet.\n"
 +"DESCRIBE ONLY WHAT IS DURABLE. This entry is re-read as canon for the whole campaign, long after the character has changed clothes: face shape and features, hair colour and texture, eye colour, build and bearing, complexion, apparent age, and PERMANENT marks (scars, tattoos, a broken nose, a missing finger).\n"
 +"DO NOT tie the description to this one image. No specific garments, garment colours, armour pieces or accessories (never 'an olive hood', 'a red cloak', 'a silver brooch'), and no pose, gesture, facial expression, background, weather or lighting.\n"
 +"A general style REGISTER is fine and useful, because it survives a change of outfit: 'dressed for hard travel', 'carries herself like someone used to armour', 'in the sober cut of a city clerk'. A named colour or a named item is not.\n"
 +"Write it in the third person as an appearance entry. Output ONLY the description -- no preamble, no quotes.";
// #621 (owner ruling 2026-10-12, the first outside beta tester): the describer rides the SAME transport as the
// GM — Gemini first, through the operator's gateway for a signed-in player (the gateway holds the vendor key)
// and on the player's own key otherwise; a Claude key is the BYOK fallback. Until v1.1245 it was a fourth
// silent BYOK rider (#288 §3.7 counted two): it went straight to Anthropic on providerKeys.anthropic and told
// a keyless tester "Needs a Claude (Anthropic) key." — the paste-a-key remedy a subscription player cannot act
// on. The order is the owner's: Gemini is the route; Claude stays only so a Claude-only BYOK player is not
// stranded. An adapter joins this list by gaining a `vision` builder (globals.js) — nothing else.
var PORTRAIT_VISION_ORDER=["gemini","anthropic"];
function portraitVisionRoute(){
  var server=gmViaServer(),i,id,prov,own;
  for(i=0;i<PORTRAIT_VISION_ORDER.length;i++){
    id=PORTRAIT_VISION_ORDER[i];prov=PROVIDERS[id];if(!prov||typeof prov.vision!=="function")continue;
    own=server?"":(((typeof providerKeys!=="undefined"&&providerKeys[id])||(activeProvider===id?apiKey:""))||"");
    if(server||own)return {prov:prov,key:own,server:server,model:(typeof providerModels!=="undefined"&&providerModels[id])||prov.defaultModel};
  }
  return null;
}
async function describePortraitImage(base64Url,charName){
  var r=portraitVisionRoute();
  if(!r)throw new Error("Sign in, or add a Gemini or Claude key via File ▸ Settings ▸ Language Model.");
  var mm=base64Url.match(/^data:(image\/[\w.+-]+);base64,(.+)$/);
  if(!mm)throw new Error("Portrait must be a base64 image.");
  var prov=r.prov,model=r.model,_tok=400;if(prov.tokScale!=null)_tok=prov.tokScale===0?null:Math.round(_tok*prov.tokScale);/* the callGM headroom rule */
  var body=prov.vision(PORTRAIT_DESC_SYS,"Describe this character's appearance for their sheet."+(charName?" Their name is "+charName+".":""),mm[1],mm[2],_tok,model);
  /* audit 2026-09-18 B6: same guarantees as callGM — a deadline, providerHttpError (B15), recordUsage (#30). #621 adds the
     gateway route and its account refusals, shown as callGM shows them (never auth-shaped: the paste-a-key box is wrong here). */
  var _tp=gmTransport(prov,model,r.key,"portrait",PORTRAIT_DESC_SYS);
  var res=await _fetchTextDeadline(_tp.url,{method:"POST",headers:_tp.headers,body:JSON.stringify(body)},(typeof CALLGM_TIMEOUT_MS==="number")?CALLGM_TIMEOUT_MS:60000);
  if(_tp.server&&(res.status===402||res.status===401)){var _sp=null;try{_sp=JSON.parse(res.raw);}catch(e8){}try{if(typeof storageAdapter!=="undefined"&&storageAdapter.fetchAccount)storageAdapter.fetchAccount(null);}catch(e9){}throw new Error(gmServerRefusalMessage(res.status,_sp));}
  if(!res.ok){var _em="";try{var _ej=JSON.parse(res.raw);_em=(_ej.error&&_ej.error.message)||(typeof _ej.error==="string"?_ej.error:"")||_ej.message||"";}catch(e3){}throw providerHttpError(prov,res.status,_em||String(res.raw||"").slice(0,400));}
  var data;try{data=JSON.parse(res.raw);}catch(e){throw new Error(prov.label+" returned an unreadable portrait description ("+(e&&e.message)+")");}
  if(prov.parseUsage){try{var _u=prov.parseUsage(data);if(_u)recordUsage(_u,"portrait",model,0,_tp.server);}catch(e2){console.warn("[usage] portrait-description telemetry parse failed — this call is uncounted: "+(e2&&e2.message));}}
  return (prov.parseResponse(data)||"").trim();
}
