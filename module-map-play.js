// module-map-play.js - a module's map in play (#806, the game side): THE STORE. A blueprint may carry a map its author
// approved (module-map.js). At Begin the game copies it into the campaign; from then on this file is the ONLY one that
// reads that copy. Design: DOC/DESIGN_806_module_maps_in_play.md.
//
// THE RECORD: worldState.atlas.module = {v, stamp, lib, start, title, name, map, spots, slips?}
//   map     the facts as approved (places, ways, things, the region, the seed), quotes included, so the stamp recomputes
//   start, title, name   where the module starts and the name on the region: both move the drawing, both are in the stamp
//   stamp   the approval stamp of what was copied (ModuleMap.stamp): the record's own integrity check
//   lib     the map library's version at Begin
//   spots   where the layout set each place of the world on the region, by the place's id. Kept, so a place never moves
//   slips   (step 4, absent until the first) how often the GM stated another direction than the map's, by declared id
// Nothing else is stored: no drawing, no recipe, no position inside a sheet. They are derived at every read.
// The facts never change after Begin.
//
// THE RULES
// - Begin never waits and never fails on the map. No model is called. A map that is not used is said in the Console
//   with the reason, and the campaign plays story-led, as today. A blueprint with no map says nothing.
// - MODULE_MAP_IN_PLAY (globals.js) switches ADMISSION only: with it off no new campaign takes a module's map. A campaign
//   that has one keeps it.
// - What the module puts inside what is FILED at Begin: the seeded place of the world becomes a place inside its parent,
//   under the key the public map reads ("The Down Below|The Iron Cells"). A place inside another that the story names as
//   a place of the world, or from the wrong place, arrives where the map has it (moduleMapPlaceCanon, read by the place
//   timeline in identity.js).
// - THE FILE'S OWN and WHAT OTHERS MAY CALL. The record itself, its plan and what the player knows in full
//   (moduleMapStore, moduleMapPlan, moduleMapKnow and their helpers) hold every name: they are this file's own, and a
//   test derived from the code fails when another file calls one. What other files may call is listed in that test
//   (MODULE_MAP_SAFE in dev/tests-806-module-map-sheets.js); each of those is SAFE FOR THE PLAYER: it answers for a name
//   the caller already has and never returns the name of a thing or a place the player has not seen. The leak test
//   plants secrets and reads every one of them. THE ONE EXCEPTION is moduleMapGmView (step 4): every name of the place
//   the party stands in, for the GM's lines alone. Its one caller is module-map-block.js, held by the same test.
var MODULE_MAP_STORE_V=1;
var _moduleMapMemo=null,_moduleMapSaid=null,_moduleMapKnowMemo=null,_moduleMapSheetMemo=null;

function moduleMapOn(){return typeof MODULE_MAP_IN_PLAY!=="undefined"&&MODULE_MAP_IN_PLAY===true;}
function moduleMapSay(text){
  if(typeof console!=="undefined")console.warn("[module map] "+text);
  if(typeof showToast==="function")showToast("Map: "+text,7000);
}
/* said once a session for one reason: a read that fails on every draw must not repeat itself */
function moduleMapSayOnce(text){if(_moduleMapSaid===text)return;_moduleMapSaid=text;moduleMapSay(text);}
function moduleMapClone(o){return JSON.parse(JSON.stringify(o));}
function moduleMapIsRecord(o){return !!o&&typeof o==="object"&&!Array.isArray(o);}

/* ---- THE RECORD ---- */
/* the campaign's module map, or null: read through the public map it belongs to */
function moduleMapStore(){
  var A=(typeof worldState!=="undefined"&&worldState)?worldState.atlas:null;
  return (A&&A.knowledge===1&&moduleMapIsRecord(A.module))?A.module:null;
}
/* the record as the layout and the checker read a blueprint */
function moduleMapAsBlueprint(store){return {name:store.name,startingLocation:store.start,startingRegion:store.title,moduleMap:store.map};}
/* why a record cannot be used, or "": its shape, its format, and its stamp against its own facts */
function moduleMapProblem(store){
  var ids,i,s,map,places=Object.create(null);
  if(!moduleMapIsRecord(store))return "the module's map record is not a record";
  if(store.v!==MODULE_MAP_STORE_V)return "the module's map record is of a format this build does not know ("+String(store.v)+")";
  if(typeof ModuleMap==="undefined"||typeof ModuleMap.stamp!=="function")return "the map's own files are not loaded";
  map=store.map;
  if(!moduleMapIsRecord(map)||map.v!==ModuleMap.V||!Array.isArray(map.places)||!Array.isArray(map.ways)||!Array.isArray(map.things)||typeof map.seed!=="string")return "the module's map is not of the format's shape";
  if(typeof store.start!=="string"||typeof store.title!=="string"||typeof store.name!=="string"||typeof store.stamp!=="string"||!store.stamp||typeof store.lib!=="string")return "the module's map record lacks a field";
  for(i=0;i<map.places.length;i++){if(!moduleMapIsRecord(map.places[i])||typeof map.places[i].id!=="string"||typeof map.places[i].name!=="string")return "a place of the module's map is not a place";places[map.places[i].id]=map.places[i];}
  for(i=0;i<map.ways.length;i++)if(!moduleMapIsRecord(map.ways[i])||typeof map.ways[i].id!=="string"||!places[map.ways[i].from]||!places[map.ways[i].to])return "a way of the module's map does not join two of its places";
  for(i=0;i<map.things.length;i++)if(!moduleMapIsRecord(map.things[i])||typeof map.things[i].id!=="string"||typeof map.things[i].name!=="string"||!places[map.things[i].place])return "a thing of the module's map stands in none of its places";
  if(ModuleMap.stamp(moduleMapAsBlueprint(store))!==store.stamp)return "the module's map no longer matches its own stamp (it was changed after the campaign began)";
  if(!moduleMapIsRecord(store.spots))return "the module's map record has no spots";
  ids=Object.keys(store.spots);
  for(i=0;i<ids.length;i++){s=store.spots[ids[i]];if(!places[ids[i]]||!Array.isArray(s)||s.length!==2||typeof s[0]!=="number"||typeof s[1]!=="number"||!isFinite(s[0])||!isFinite(s[1])||s[0]<0||s[1]<0)return "a kept spot of the module's map cannot be read";}
  return "";
}

/* ---- BEGIN ---- */
/* ADMISSION, pure: {ok: true, store, set, unset} or {ok: false, reason, quiet}. quiet = nothing is said (no map at all,
   or admission is switched off). Never throws. */
function moduleMapAdmit(bp){
  var st,plan,store,i,id;
  if(!moduleMapOn())return {ok:false,quiet:true,reason:"module maps are not switched on"};
  if(!moduleMapIsRecord(bp)||bp.moduleMap===undefined||bp.moduleMap===null)return {ok:false,quiet:true,reason:"the blueprint has no map"};
  try{
    if(typeof ModuleMap==="undefined"||typeof ModuleMapLayout==="undefined"||typeof TnDMaps==="undefined")return {ok:false,reason:"the map's own files are not loaded"};
    if(!moduleMapIsRecord(bp.moduleMap)||bp.moduleMap.v!==ModuleMap.V)return {ok:false,reason:"its map is of a format this build does not know"};
    st=ModuleMap.state(bp);
    if(st.state==="unapproved")return {ok:false,reason:"its map is not approved by its author"};
    if(st.state!=="approved")return {ok:false,reason:"its map was approved before the module's text changed",detail:(st.check&&st.check.problems.length)?st.check.problems[0].text:""};
    plan=ModuleMapLayout.plan(bp);
    if(!plan.ok)return {ok:false,reason:"its map could not be laid out",detail:String(plan.why||"")};
    store={v:MODULE_MAP_STORE_V,stamp:st.key,lib:TnDMaps.VERSION,start:typeof bp.startingLocation==="string"?bp.startingLocation:"",title:(typeof bp.startingRegion==="string"&&bp.startingRegion.trim())?bp.startingRegion:"",name:typeof bp.name==="string"?bp.name:"",map:moduleMapClone(bp.moduleMap),spots:{}};
    for(i=0;i<plan.region.order.length;i++){id=plan.region.order[i];store.spots[id]=[plan.region.spots[id].at[0],plan.region.spots[id].at[1]];}
    if(moduleMapProblem(store))return {ok:false,reason:"its map could not be copied: "+moduleMapProblem(store)};
    /* a place is on the map when the place of the world it lies in is set; what is not on it is named */
    var off=[],chain;
    for(i=0;i<store.map.places.length;i++){chain=moduleMapChain(store.map,store.map.places[i].id);if(!chain.length||plan.region.unset.indexOf(chain[0].id)>=0)off.push(store.map.places[i].name);}
    return {ok:true,store:store,on:store.map.places.length-off.length,places:store.map.places.length,unset:off};
  }catch(e){return {ok:false,reason:"its map could not be read",detail:String((e&&e.message)||e)};}
}
/* a place's chain, outermost first: [the place of the world, ..., the place itself] */
function moduleMapChain(map,id){
  var by=Object.create(null),out=[],i,c=id,g=0;
  for(i=0;i<map.places.length;i++)by[map.places[i].id]=map.places[i];
  while(by[c]&&g<=map.places.length){out.unshift(by[c]);c=(by[c].inside===undefined||by[c].inside===null)?null:by[c].inside;g++;}
  return out;
}
/* the key the location graph files a declared place under: the world place, then the path beneath it */
function moduleMapPlaceKey(map,id){
  var chain=moduleMapChain(map,id),steps=chain.slice(1).map(function(p){return p.name;});
  if(!chain.length)return null;
  return steps.length?chain[0].name+"|"+((typeof atlasPathJoin==="function")?atlasPathJoin(steps):steps.join(" — ")):chain[0].name;
}
/* FILING WHAT IS INSIDE WHAT, at Begin, after the blueprint's locations were seeded as places of the world: each place
   the map puts inside another is moved under its parent's key (a key is made of names, so the order of the rows does
   not matter). Only an untouched seed is moved. The
   party's pointer follows when the module starts inside another place. Returns how many were filed. */
function moduleMapFileInside(store){
  var map=store.map,nodes=(typeof memory!=="undefined"&&memory&&memory.map)?memory.map.nodes:null,rows=[],i,r,node,moved=0,w;
  if(!nodes)return 0;
  for(i=0;i<map.places.length;i++){r=moduleMapChain(map,map.places[i].id);if(r.length>1)rows.push({place:map.places[i],key:moduleMapPlaceKey(map,map.places[i].id),parent:moduleMapPlaceKey(map,map.places[i].inside)});}
  for(i=0;i<rows.length;i++){
    r=rows[i];node=nodes[r.place.name];
    if(!node||node.parent||node.visits>0||nodes[r.key])continue;/* only the blueprint's own untouched seed, and never onto a place that is already there */
    delete nodes[r.place.name];node.parent=r.parent;nodes[r.key]=node;moved++;
    if(memory.locations&&memory.locations[r.place.name]&&!(memory.locations[r.place.name].notes||[]).length&&!(memory.locations[r.place.name].visited||[]).length)delete memory.locations[r.place.name];
  }
  w=(typeof worldState!=="undefined"&&worldState)?worldState.world:null;
  if(w&&typeof w.location==="string"&&!w.sublocation){
    for(i=0;i<rows.length;i++)if(rows[i].place.name===w.location&&nodes[rows[i].key]){w.sublocation=rows[i].key.slice(rows[i].key.indexOf("|")+1);w.location=rows[i].key.slice(0,rows[i].key.indexOf("|"));break;}
  }
  if(moved&&typeof _locResGen!=="undefined")_locResGen++;/* the identity layer's memo must not serve the keys that moved */
  return moved;
}
/* INSTALL, after the public map exists: attach the record and say one line. Never throws; a failure is said and the
   campaign plays story-led. */
function moduleMapInstall(admitted){
  var A=(typeof worldState!=="undefined"&&worldState)?worldState.atlas:null,line;
  if(!admitted||admitted.quiet)return false;
  if(!admitted.ok){
    /* review 2026-12-01, finding 8: the screen gets the reason; the detail (a checker's line, which names rows and may quote the module's text) goes to the developer's console alone */
    if(admitted.detail&&typeof console!=="undefined")console.warn("[module map] not used, in detail: "+admitted.detail);
    moduleMapSay("this module's map is not used: "+admitted.reason+". The campaign plays story-led.");return false;
  }
  try{
    if(!A||A.knowledge!==1)throw new Error("the campaign has no public map to carry it");
    if(Object.prototype.hasOwnProperty.call(A,"module"))throw new Error("the campaign already carries a module's map");
    A.module=admitted.store;_moduleMapMemo=_moduleMapKnowMemo=_moduleMapSheetMemo=null;
    line="this campaign uses the module's map. "+(admitted.unset.length?admitted.on+" of its "+admitted.places+" places are on it; "+admitted.unset.length+(admitted.unset.length===1?" stays":" stay")+" story-led.":"All "+admitted.places+" of its places are on it.");
    if(admitted.unset.length&&typeof console!=="undefined")console.warn("[module map] not on the map: "+admitted.unset.join(", "));/* finding 8: a place the party has not seen is never named on screen */
    moduleMapSay(line);
    return true;
  }catch(e){moduleMapSay("this module's map is not used: "+((e&&e.message)||e)+". The campaign plays story-led.");return false;}
}

/* ---- THE LOAD DOOR (migrateWorldState): a record that cannot be used is set aside with its reason, once, and the
   campaign plays story-led from there. A world with no record is left exactly as it is. ---- */
function moduleMapHeal(ws,door){
  var A=ws&&ws.atlas,why;
  if(!moduleMapIsRecord(A)||!Object.prototype.hasOwnProperty.call(A,"module"))return null;
  why=A.knowledge!==1?"the campaign's map is not the public one":moduleMapProblem(A.module);
  if(!why){
    if(Object.prototype.hasOwnProperty.call(A.module,"slips")&&!moduleMapSlipsReadable(A.module)){delete A.module.slips;moduleMapSay("the module's map kept a count of corrections that could not be read; the count starts again");}
    return null;
  }
  A.moduleJunk={reason:why,door:String(door||"load"),store:A.module};delete A.module;_moduleMapMemo=_moduleMapKnowMemo=_moduleMapSheetMemo=null;
  moduleMapSay("the module's map was set aside: "+why+". The campaign plays story-led from here.");
  return why;
}

/* ---- READS ---- */
/* THE PLAN of the live record: the layout's own, from the kept spots, once per record per session. Throws when the
   record cannot be read; callers on a draw path catch and say it once. */
function moduleMapPlan(){
  var store=moduleMapStore(),why,plan,bp,key;
  if(!store)return null;
  key=moduleMapPlanKey(store);
  if(_moduleMapMemo&&_moduleMapMemo.key===key)return _moduleMapMemo.plan;/* review 2026-12-01, finding 9: by what the plan is made of. The live world is replaced by a copy after a canon transaction, a load and a restore; kept by the object, the map was laid out again each time (0.4 s, more for a large map) */
  why=moduleMapProblem(store);if(why)throw new Error(why);
  bp=moduleMapAsBlueprint(store);
  plan=ModuleMapLayout.plan(bp,{checked:true,spots:store.spots});
  if(!plan.ok)throw new Error("the module's map could not be laid out: "+plan.why);
  _moduleMapMemo={key:key,store:store,stamp:store.stamp,plan:plan,bp:bp};
  return plan;
}
/* what a plan is made of: the stamp of the facts, the library that draws them and the kept spots */
function moduleMapPlanKey(store){return String(store.stamp)+"\n"+String(store.lib)+"\n"+JSON.stringify(store.spots||null);}
/* the declared place a name means, as the place timeline needs it: {world, sub} when the map puts the named place inside
   another, else null. SAFE FOR THE PLAYER: it answers only for a name the story itself wrote, with that place's own
   chain. A real place of the world of that name wins (the seed was moved, so there is none unless the story made one). */
function moduleMapPlaceCanon(name,fromWorld){
  var store=moduleMapStore(),nm,i,p,chain,key,at,nodes,w,q;
  if(!store||typeof name!=="string")return null;
  nm=(typeof placeNameNorm==="function")?placeNameNorm(name):name.trim().toLowerCase();
  if(!nm)return null;
  nodes=(typeof memory!=="undefined"&&memory&&memory.map)?memory.map.nodes:null;
  for(i=0;i<store.map.places.length;i++){
    p=store.map.places[i];
    if(p.inside===undefined||p.inside===null)continue;
    if(((typeof placeNameNorm==="function")?placeNameNorm(p.name):p.name.trim().toLowerCase())!==nm)continue;
    if(nodes&&nodes[p.name]&&!nodes[p.name].parent)return null;
    chain=moduleMapChain(store.map,p.id);key=moduleMapPlaceKey(store.map,p.id);at=key.indexOf("|");
    if(chain.length>1&&at>0&&typeof fromWorld==="string"&&fromWorld){
      /* review 2026-12-01, finding 5: a SUB-LOCATION tag reaches a declared place from the place of the world it lies in, or from one declared way away, and from nowhere else (a bare "cellar" three places off is a room of the house the party is in) */
      w=null;for(q=0;q<store.map.places.length;q++)if((store.map.places[q].inside===undefined||store.map.places[q].inside===null)&&moduleMapSameKey(store.map.places[q].name,fromWorld))w=store.map.places[q].id;
      if(!w||(w!==chain[0].id&&!moduleMapJoined(store.map,w,chain[0].id)))return null;
    }
    return chain.length>1&&at>0?{world:key.slice(0,at),sub:key.slice(at+1),key:key}:null;
  }
  return null;
}

function moduleMapSameKey(a,b){return ((typeof locResolve==="function")?locResolve(a):a)===((typeof locResolve==="function")?locResolve(b):b);}
/* A PLACE OF THE WORLD WRITTEN LOOSELY (review 2026-12-01, finding 6): "Ironwood Heart" for "The Ironwood Heart". The
   declared name, when the written one is no place on record and folds to the name of a declared place of the world; else
   null. Without this the declared place was never visited: the story made a second one beside it. SAFE FOR THE PLAYER:
   it answers for a name the story wrote, with that place's own name. */
function moduleMapWorldName(name){
  var store=moduleMapStore(),nodes,nm,i,p;
  if(!store||typeof name!=="string"||typeof placeNameNorm!=="function")return null;
  nodes=(typeof memory!=="undefined"&&memory&&memory.map)?memory.map.nodes:null;
  if(nodes&&nodes[name])return null;/* a place on record under this very name is that place */
  nm=placeNameNorm(name);if(!nm)return null;
  for(i=0;i<store.map.places.length;i++){
    p=store.map.places[i];if(!(p.inside===undefined||p.inside===null)||placeNameNorm(p.name)!==nm)continue;
    return p.name!==name?p.name:null;
  }
  return null;
}
/* IS THIS PLACE ON RECORD ONE THE PLAYER HAS NOT BEEN SHOWN (review 2026-12-01, finding 1)? Begin files every place the
   map puts inside another under its parent, so the location graph holds it from turn 1; every list of "the places within
   this one" (the ways row, the GM's known sub-locations, the exits' siblings) asks here first. Hidden: a declared place
   inside another that the party has not stood in and that no record of the player's map shows under its own name. */
function moduleMapNodeHidden(key){
  var store=moduleMapStore(),id,i,p=null,K,A;
  if(!store)return false;
  try{
    id=moduleMapPlaceId(key);if(!id)return false;
    for(i=0;i<store.map.places.length;i++)if(store.map.places[i].id===id)p=store.map.places[i];
    if(!p||p.inside===undefined||p.inside===null)return false;
    A=worldState.atlas;K=moduleMapKnow(A);
    if(K.know.visited.indexOf(id)>=0)return false;
    for(i=0;i<K.know.shown.length;i++)if(K.know.shown[i].id===id&&moduleMapFold(K.know.shown[i].name)===moduleMapFold(p.name))return false;
    return true;
  }catch(e){moduleMapSayOnce("the module's map could not be read: "+((e&&e.message)||e));return true;}
}
/* ---- THE PLAYER'S MAP (step 2). Every function below is SAFE FOR THE PLAYER. ---- */
/* the declared place a filing key is, as its id, or null */
function moduleMapPlaceId(container){
  var store=moduleMapStore(),want,i,key;
  if(!store||typeof container!=="string"||!container)return null;
  want=(typeof locResolve==="function")?locResolve(container):container;
  for(i=0;i<store.map.places.length;i++){
    key=moduleMapPlaceKey(store.map,store.map.places[i].id);
    if(key&&((typeof locResolve==="function")?locResolve(key):key)===want)return store.map.places[i].id;
  }
  return null;
}
/* the kept spot of the declared place of the world a filing key is, or null; and its declared ground (null = none
   declared, undefined = not a declared place of the world that is set) */
function moduleMapSpot(key){var store=moduleMapStore(),id=store?moduleMapPlaceId(key):null,s=id?store.spots[id]:null;return s?[s[0],s[1]]:null;}
function moduleMapGroundOf(key){var store=moduleMapStore(),id=store?moduleMapPlaceId(key):null,i;if(!id||!store.spots[id])return undefined;for(i=0;i<store.map.places.length;i++)if(store.map.places[i].id===id)return store.map.places[i].ground||null;return undefined;}
/* does this campaign carry a module's map? The public map asks before it does any work that only such a campaign needs */
function moduleMapActive(){return !!moduleMapStore();}
/* the name on the region, or null */
function moduleMapRegionTitle(){var s=moduleMapStore();return s?(s.title||s.name||null):null;}
/* A NAME, FOLDED as the map's names are: case, a leading article and punctuation. An exact name, in its own place and
   nothing looser, is how a disclosure with no handle names a declared thing (owner ruling 7). Since step 3 the name is
   read at the WRITE (moduleMapStep links the record); every read follows the link. */
function moduleMapFold(s){return atlasKnowledgeFold(String(s==null?"":s).replace(/^\s*(?:a|an)\s+/i,""));}
/* WHAT A PLACE HOLDS THAT A RECORD CAN BE: its things, the places directly inside it, and its ways (a way is the
   record that names the place it leads to; a way to a place inside this one is that place's own mark).
   {ids: {<declared id>: 1}, byName: {<folded name>: id}, handle: {<any handle the map has for it>: id}, name: {id: the
   map's name for it}}. The first of two things with one name has the name. Once per record and place a session. */
var _moduleMapTargetMemo=null;
function moduleMapTargets(store,placeId){
  var T,byId=Object.create(null),i,t,far,k;
  if(_moduleMapTargetMemo&&_moduleMapTargetMemo.stamp===store.stamp&&_moduleMapTargetMemo.by[placeId])return _moduleMapTargetMemo.by[placeId];
  T={ids:Object.create(null),byName:Object.create(null),handle:Object.create(null),name:Object.create(null)};
  function add(id,name){T.ids[id]=1;T.handle[id]=id;T.name[id]=name;k=moduleMapFold(name);if(k&&!T.byName[k])T.byName[k]=id;}
  for(i=0;i<store.map.things.length;i++){t=store.map.things[i];if(t.place===placeId)add(t.id,t.name);}
  for(i=0;i<store.map.places.length;i++){t=store.map.places[i];byId[t.id]=t;if(t.inside===placeId)add(t.id,t.name);}
  for(i=0;i<store.map.ways.length;i++){
    t=store.map.ways[i];far=t.from===placeId?t.to:(t.to===placeId?t.from:null);
    if(!far||!byId[far])continue;
    if(byId[far].inside===placeId)T.handle[t.id]=far;/* the way in is the mark of the place inside */
    else add(t.id,byId[far].name);
  }
  if(!_moduleMapTargetMemo||_moduleMapTargetMemo.stamp!==store.stamp)_moduleMapTargetMemo={stamp:store.stamp,by:Object.create(null)};
  _moduleMapTargetMemo.by[placeId]=T;
  return T;
}
/* THE LINK (step 3). A record of the player's map that is a declared thing says so in ITS OWN private provenance: the
   source event's proposalKind is "module:<declared id>", or "module:<declared id> mark" when the engine filed it for an
   author's mark. There is no second table: a checkpoint, a failed save or a rewind cannot part the record from its
   link. The player never sees that field. {<record id>: {id, mark}} for one record store, once per revision. */
var MODULE_MAP_LINK=/^module:(m[1-9][0-9]*)( mark)?$/;
var MODULE_MAP_HANDLE=/^m[1-9][0-9]*$/;
var MODULE_MAP_BEARINGS={N:1,NE:1,E:1,SE:1,S:1,SW:1,W:1,NW:1};
var MODULE_MAP_OPP={N:"S",NE:"SW",E:"W",SE:"NW",S:"N",SW:"NE",W:"E",NW:"SE"};
var _moduleMapLinkMemo=null;
function moduleMapLinks(s){
  var out=Object.create(null),ks,i,f,r,e,m;
  if(!s||!moduleMapIsRecord(s.features)||!moduleMapIsRecord(s.receipts))return out;
  if(_moduleMapLinkMemo&&_moduleMapLinkMemo.s===s&&_moduleMapLinkMemo.revision===s.revision)return _moduleMapLinkMemo.links;
  ks=Object.keys(s.features);
  for(i=0;i<ks.length;i++){
    f=s.features[ks[i]];r=f?s.receipts[f.receipt]:null;e=(r&&Array.isArray(r.events))?r.events[f.event]:null;
    m=(e&&typeof e.proposalKind==="string")?MODULE_MAP_LINK.exec(e.proposalKind):null;
    if(m)out[f.id]={id:m[1],mark:!!m[2]};
  }
  _moduleMapLinkMemo={s:s,revision:s.revision,links:out};
  return out;
}
/* WHICH PUBLIC RECORDS OF A PLACE ARE DECLARED THINGS: those whose link names a thing of THIS place (a link to anything
   else counts for nothing), the first record for each. The rest are the story's own, as the sheet shows them.
   {shown: [{id, name, as, turn}], story: [the rest]} */
function moduleMapRecordsOf(store,placeId,all,keep,links){
  var T=moduleMapTargets(store,placeId),kept=Object.create(null),taken=Object.create(null),out={shown:[],story:[]},i,f,l;
  for(i=0;i<keep.length;i++)kept[keep[i].id]=1;
  for(i=0;i<all.length;i++){
    f=all[i];l=links[f.id];
    if(l&&T.ids[l.id]&&!taken[l.id]){taken[l.id]=true;out.shown.push({id:l.id,name:f.label,as:f.id,turn:(f.source&&typeof f.source.turn==="number")?f.source.turn:undefined});}
    else if(kept[f.id])out.story.push(f);
  }
  return out;
}
/* WHAT THE PLAYER KNOWS, read off the campaign at every draw (nothing is stored): the declared places the party has
   stood in (the public places registry), the declared ways it has travelled (the location graph), the public records
   that are declared things (by their link, step 3), the places of the world a public record names, and the story's own things and ways on each
   declared sheet. {know, extra: {zone: {<place id>: sheet id}, container, alias: {<place id>: {<public id>: declared
   id}}}, keyOf: {<place id>: filing key}}, or null without a record. */
function moduleMapKnowSignature(A,store){
  var geo=(typeof memory!=="undefined"&&memory&&memory.map)?memory.map.geography:null,edges=(typeof memory!=="undefined"&&memory&&memory.map&&memory.map.edges)?memory.map.edges.length:0;
  return JSON.stringify([store.stamp,geo?geo.revision:null,A.publicPlaces?Object.keys(A.publicPlaces.places||{}).length:0,edges,typeof _locResGen!=="undefined"?_locResGen:0,A.at||null]);
}
function moduleMapKnow(A){
  var store=moduleMapStore(),know={visited:[],shown:[],travelled:[],heard:[],story:{}},extra={zone:Object.create(null),container:Object.create(null),alias:Object.create(null)},sig;
  if(!store||!A)return null;
  sig=moduleMapKnowSignature(A,store);if(_moduleMapKnowMemo&&_moduleMapKnowMemo.store===store&&_moduleMapKnowMemo.sig===sig)return _moduleMapKnowMemo.value;
  var rows=atlasPublicPlacesList(A),map=store.map,byId=Object.create(null),keyOf=Object.create(null),i,j,id,r,w,a,b,feats,all,claims,ways,legs,places,geo,fk,f,worldName=Object.create(null),links=moduleMapLinks((typeof memory!=="undefined"&&memory&&memory.map)?memory.map.geography:null);
  function res(k){return (typeof locResolve==="function")?locResolve(k):k;}
  function none(v){return v===undefined||v===null;}
  for(i=0;i<map.places.length;i++){byId[map.places[i].id]=map.places[i];keyOf[map.places[i].id]=res(moduleMapPlaceKey(map,map.places[i].id));}
  for(i=0;i<rows.length;i++){
    r=rows[i];id=null;for(j=0;j<map.places.length&&!id;j++)if(keyOf[map.places[j].id]===r.container)id=map.places[j].id;
    if(!id||extra.zone[id])continue;
    know.visited.push(id);extra.zone[id]=r.id;extra.container[id]=r.container;
  }
  /* the ways travelled: a way of the world by the journey's own legs; the way into a place inside another once that place is visited */
  places=atlasJourneyPlaces(A);legs=atlasJourneyLegs(places);
  for(i=0;i<map.ways.length;i++){
    w=map.ways[i];a=byId[w.from];b=byId[w.to];if(!a||!b)continue;
    if(none(a.inside)&&none(b.inside)){
      for(j=0;j<legs.length;j++)if((legs[j].a===keyOf[w.from]&&legs[j].b===keyOf[w.to])||(legs[j].b===keyOf[w.from]&&legs[j].a===keyOf[w.to])){know.travelled.push(w.id);break;}
    }else if((a.inside===w.to&&extra.zone[w.from])||(b.inside===w.from&&extra.zone[w.to])||(a.inside===b.inside&&extra.zone[w.from]&&extra.zone[w.to]))know.travelled.push(w.id);
  }
  /* each visited declared place: which of its public records are declared things, and what is the story's own */
  for(i=0;i<know.visited.length;i++){
    id=know.visited[i];
    try{all=atlasKnowledgeProjection(extra.container[id]).features;feats=atlasKnowledgeShown(extra.container[id],all);}
    catch(e){all=[];feats=[];moduleMapSayOnce("the map's record of "+byId[id].name+" could not be read: "+((e&&e.message)||e));}
    claims=moduleMapRecordsOf(store,id,all,feats,links);extra.alias[id]=Object.create(null);
    for(j=0;j<claims.shown.length;j++){know.shown.push({id:claims.shown[j].id,name:claims.shown[j].name,turn:claims.shown[j].turn});extra.alias[id][claims.shown[j].as]=claims.shown[j].id;}
    know.story[id]={things:claims.story.map(function(x){return {id:x.id,label:x.label,bearing:x.bearing,mode:x.mode};}),ways:moduleMapStoryWays(A,store,id,byId,keyOf,extra)};
  }
  /* places of the world a public record names, wherever it was said */
  geo=(typeof memory!=="undefined"&&memory&&memory.map)?memory.map.geography:null;
  if(geo&&moduleMapIsRecord(geo.features)){
    for(i=0;i<map.places.length;i++)if(none(map.places[i].inside))worldName[atlasKnowledgeFold(map.places[i].name)]=map.places[i].id;
    fk=Object.keys(geo.features);
    for(i=0;i<fk.length;i++){f=geo.features[fk[i]];if(f&&typeof f.label==="string"&&worldName[atlasKnowledgeFold(f.label)]&&know.heard.indexOf(worldName[atlasKnowledgeFold(f.label)])<0)know.heard.push(worldName[atlasKnowledgeFold(f.label)]);}
  }
  _moduleMapKnowMemo={store:store,sig:sig,value:{know:know,extra:extra,keyOf:keyOf}};
  return _moduleMapKnowMemo.value;
}
/* the ways the party travelled from a declared place that the map does not declare: the story's own, as the story-led sheet has them */
function moduleMapStoryWays(A,store,id,byId,keyOf,extra){
  var out=[],map=store.map;
  function res(k){return (typeof locResolve==="function")?locResolve(k):k;}
  try{
    atlasSheetWays(A,{id:extra.zone[id],container:extra.container[id],name:byId[id].name}).forEach(function(x){
      var far=res(x.key),k,o,declared=false;
      if(byId[id].inside!==undefined&&byId[id].inside!==null&&far===keyOf[byId[id].inside])declared=true;/* the way back out is the map's */
      for(k=0;k<map.ways.length&&!declared;k++){o=map.ways[k].from===id?map.ways[k].to:(map.ways[k].to===id?map.ways[k].from:null);if(o&&keyOf[o]===far)declared=true;}
      if(!declared)out.push({id:x.id,key:x.key,name:x.name,bearing:x.bearing,lean:x.lean,to:x.to});
    });
  }catch(e){moduleMapSayOnce("the ways of "+byId[id].name+" could not be read: "+((e&&e.message)||e));}
  return out;
}
/* A CHAMBER'S VIEW of the mine it lies in: what the player knows, with the chamber's own public records added to the
   mine's list of what has no position. A chamber has no sheet of its own, and what the party finds while it stands
   in one is filed under it; without this it would be shown nowhere. */
function moduleMapChamberKnow(K,sid,id){
  var know={visited:K.know.visited,shown:K.know.shown,travelled:K.know.travelled,heard:K.know.heard,story:{}},k,mine=K.know.story[sid]||{things:[],ways:[]},own=[],feats,i;
  for(k in K.know.story)know.story[k]=K.know.story[k];
  try{feats=atlasKnowledgeShown(K.extra.container[id],atlasKnowledgeProjection(K.extra.container[id]).features);}catch(e){feats=[];}
  for(i=0;i<feats.length;i++)own.push({id:feats[i].id,label:feats[i].label,bearing:"unknown",mode:feats[i].mode});
  know.story[sid]={things:(mine.things||[]).concat(own),ways:mine.ways||[]};
  return know;
}
/* THE PLAYER'S SHEET of a declared place, in the shape atlasSheetOf returns (plus the drawn document), or undefined when
   the place is not one the map draws (not declared, not set, a form not built): the caller then draws it story-led.
   A place that is a chamber of a cave or a room of a building is shown on the sheet of the place it lies in. */
function moduleMapSheetOf(A,place){
  var store=moduleMapStore(),id,plan,K,sid,v,by=Object.create(null),i,ways=[],alias,publicId=Object.create(null),stand=null,f;
  if(!store||!A||!place||typeof ModuleMapView==="undefined")return undefined;
  id=moduleMapPlaceId(place.container);if(!id)return undefined;
  plan=moduleMapPlan();if(!plan||!plan.sheets[id])return undefined;
  for(i=0;i<store.map.places.length;i++)by[store.map.places[i].id]=store.map.places[i];
  sid=id;
  if(plan.sheets[id].skipped){
    /* a chamber of its parent: the parent's sheet, with the party in that chamber */
    if(by[id].inside!==undefined&&by[id].inside!==null&&plan.sheets[by[id].inside]&&!plan.sheets[by[id].inside].skipped&&ModuleMap.SITE_KINDS.indexOf(by[by[id].inside].kind)>=0)sid=by[id].inside;
    else return undefined;
  }
  K=moduleMapKnow(A);
  if(_moduleMapSheetMemo&&_moduleMapSheetMemo.know===K&&_moduleMapSheetMemo.id===id)return _moduleMapSheetMemo.value;/* one drawing for one state of the record: the pane reads a sheet several times a show */
  v=ModuleMapView.sheet(_moduleMapMemo.bp,plan,sid,sid===id?K.know:moduleMapChamberKnow(K,sid,id));
  if(!v||v.skipped)return undefined;
  alias=K.extra.alias[sid]||Object.create(null);for(i in alias)publicId[alias[i]]=i;
  (v.ways||[]).forEach(function(w){
    var far=null,k;
    if(String(w.id).indexOf("back-")===0)far=by[sid].inside;
    else for(k=0;k<store.map.ways.length;k++)if(store.map.ways[k].id===w.id)far=store.map.ways[k].from===sid?store.map.ways[k].to:store.map.ways[k].from;
    if(far&&w.unnamed)ways.push({id:w.id,key:"way:"+w.id,name:w.name,bearing:w.bearing||null,sure:w.sure,lean:null,to:null,feature:null,ofModule:true,unnamed:true});/* review 2026-12-01, finding 2: the party knows this way under its own name for it, not where it leads */
    else if(far)ways.push({id:w.id,key:K.keyOf[far],name:by[far].name,bearing:w.bearing||null,sure:w.sure,lean:null,to:K.extra.zone[far]||null,feature:null,ofModule:true});
    else ways.push(w);/* the story's own way: as the story-led sheet has it */
  });
  if(sid!==id){f=(v.doc.features||[]).filter(function(x){return x.id===id;})[0];if(f)stand=[f.x,f.y];}
  _moduleMapSheetMemo={know:K,id:id,value:{ofModule:true,place:sid,draws:v.draws,generator:v.generator,terrain:null,params:v.params,doc:v.doc,reveal:v.reveal,ways:ways,inside:[],alias:alias,publicId:publicId,stand:stand}};
  return _moduleMapSheetMemo.value;
}
/* does the module's map draw this place (its own sheet, or a chamber on the sheet of the place it lies in)? Then the
   story is not asked what ground it stands on. */
function moduleMapDraws(container){
  var store=moduleMapStore(),id,plan,i,p=null;
  if(!store)return false;
  try{
    id=moduleMapPlaceId(container);if(!id)return false;
    plan=moduleMapPlan();if(!plan||!plan.sheets[id])return false;
    if(!plan.sheets[id].skipped)return true;
    for(i=0;i<store.map.places.length;i++)if(store.map.places[i].id===id)p=store.map.places[i];
    return !!(p&&p.inside!==undefined&&p.inside!==null&&plan.sheets[p.inside]&&!plan.sheets[p.inside].skipped&&moduleMapIsSite(store,p.inside));/* review 2026-12-01, finding 12: only a chamber of a cave or a room of a building is drawn on its parent's sheet */
  }catch(e){moduleMapSayOnce("the module's map could not be read: "+((e&&e.message)||e));return false;}
}
function moduleMapIsSite(store,id){var i;for(i=0;i<store.map.places.length;i++)if(store.map.places[i].id===id)return ModuleMap.SITE_KINDS.indexOf(store.map.places[i].kind)>=0;return false;}
/* THE REGION's module part for the game's region reader: the module's ground and name, the points the map holds
   (every declared place of the world is reserved, visited or not: points only, no names), the places heard of, and the
   declared ways on the player's map. null without a record. A place's own spot and ground are asked for by that place's
   key (moduleMapSpot, moduleMapGroundOf): a safe reader answers for a name the caller already has and never lists names
   (found by the leak test: a table of every declared place's key was handed out here). */
function moduleMapRegion(A){
  var store=moduleMapStore(),plan,K,out,i,id,by=Object.create(null),P,on,w;
  if(!store||!A||typeof ModuleMapView==="undefined")return null;
  plan=moduleMapPlan();if(!plan)return null;
  K=moduleMapKnow(A);P=moduleMapClone(plan.region.params);delete P.story;
  out={params:P,reserved:[],heard:[],ways:[]};
  for(i=0;i<store.map.places.length;i++)by[store.map.places[i].id]=store.map.places[i];
  for(i=0;i<plan.region.order.length;i++){id=plan.region.order[i];out.reserved.push([store.spots[id][0],store.spots[id][1]]);}
  ModuleMapView.heard(_moduleMapMemo.bp,plan,K.know).forEach(function(h){var o={id:"heard:"+h,place:h,key:K.keyOf[h],name:by[h].name,at:[store.spots[h][0],store.spots[h][1]]};if(by[h].ground)o.ground=by[h].ground;out.heard.push(o);});
  on=ModuleMapView.named(_moduleMapMemo.bp,K.know);/* review 2026-12-01, finding 2: only a way whose far end the player knows joins two places on the region; a way known under another name is on its sheet alone */
  for(i=0;i<store.map.ways.length;i++){
    w=store.map.ways[i];if(on.indexOf(w.id)<0||!store.spots[w.from]||!store.spots[w.to])continue;
    out.ways.push({id:w.id,a:K.keyOf[w.from],b:K.keyOf[w.to],stated:true/* #824: both ends are set, so the way has a direction, the text's or the map's: drawn as a way */,travelled:K.know.travelled.indexOf(w.id)>=0});
  }
  return out;
}

/* ---- HOW A DECLARED THING IS REVEALED (step 3). THE STEP BEFORE THE ONE DOOR: every caller of the player's map
   record's writer (MapKnowledge.prepare) hands its events to moduleMapStep first; a test derived from the code fails on
   a call that goes round it. The writer itself is unchanged. Design: section 18. ---- */
/* is this the shape of a module handle, in a campaign that has a module's map? The directive's reader asks before it
   tells the GM that the handle is not one. */
function moduleMapHandleShape(id){return !!moduleMapStore()&&typeof id==="string"&&MODULE_MAP_HANDLE.test(id);}
/* THE MAP'S DIRECTION of a declared thing, a place inside or a way, from the place it is in; null where the map has
   none (a chamber of a joined cave: its chamber is its position). A way the text gives no direction has the direction
   the region drew, as on the sheets (module-map-layout.js, waysOf). */
function moduleMapBearingOf(store,plan,placeId,id){
  var S=(plan&&plan.sheets)?plan.sheets[placeId]:null,i,w,far,b;
  if(S&&Array.isArray(S.features))for(i=0;i<S.features.length;i++)if(S.features[i].id===id&&MODULE_MAP_BEARINGS[S.features[i].bearing])return S.features[i].bearing;
  for(i=0;i<store.map.ways.length;i++){
    w=store.map.ways[i];if(w.id!==id)continue;
    far=w.from===placeId?w.to:w.from;
    if(MODULE_MAP_BEARINGS[w.bearing])return w.from===placeId?w.bearing:MODULE_MAP_OPP[w.bearing];
    if(moduleMapParentId(store,placeId)===far)return moduleMapBackBearing(plan,placeId);/* the way back out, unstated: where this place's own sheet drew it */
    if(store.spots[placeId]&&store.spots[far]){b=TnDMaps.geom.bearing(store.spots[placeId],store.spots[far]).name;return MODULE_MAP_BEARINGS[b]?b:null;}
  }
  return null;
}
/* the place a declared place lies inside, as its id, or null; and the direction its sheet drew the way back out, or null */
function moduleMapParentId(store,id){var i,p;for(i=0;i<store.map.places.length;i++){p=store.map.places[i];if(p.id===id)return (p.inside===undefined||p.inside===null)?null:p.inside;}return null;}
function moduleMapBackBearing(plan,placeId){
  var S=(plan&&plan.sheets)?plan.sheets[placeId]:null,i;
  if(S&&Array.isArray(S.exits))for(i=0;i<S.exits.length;i++)if(S.exits[i].id==="back-"+placeId&&MODULE_MAP_BEARINGS[S.exits[i].bearing])return S.exits[i].bearing;
  return null;
}
/* the declared place of the world a label names, as its id, or null */
function moduleMapWorldId(store,label){var k=atlasKnowledgeFold(label),i,p;if(!k)return null;for(i=0;i<store.map.places.length;i++){p=store.map.places[i];if((p.inside===undefined||p.inside===null)&&atlasKnowledgeFold(p.name)===k)return p.id;}return null;}
/* a label that names ANOTHER declared place of the world, from a declared place: the direction the region has from
   the place of the world the party stands in. So what an innkeeper says and what the region shows agree. null when the
   label names no such place or either end is not set. */
function moduleMapFarBearing(store,placeId,label){
  var chain=moduleMapChain(store.map,placeId),from=chain.length?chain[0].id:null,k=atlasKnowledgeFold(label),i,p,b;
  if(!k||!from||!store.spots[from])return null;
  for(i=0;i<store.map.places.length;i++){
    p=store.map.places[i];
    if(!(p.inside===undefined||p.inside===null)||p.id===from||!store.spots[p.id]||atlasKnowledgeFold(p.name)!==k)continue;
    b=TnDMaps.geom.bearing(store.spots[from],store.spots[p.id]).name;return MODULE_MAP_BEARINGS[b]?b:null;
  }
  return null;
}
/* the declared place a filing key is, or the nearest declared place around it (a place the story made inside one); null where there is none */
function moduleMapNearest(container){
  var c=container,g,id;
  for(g=0;typeof c==="string"&&c&&g<12;g++){id=moduleMapPlaceId(c);if(id)return id;c=(typeof atlasSheetParent==="function")?atlasSheetParent(c):null;}
  return null;
}
/* an author's mark the step leaves out is said once a session, not on every turn the party stands there (review 2026-12-01, finding 15) */
var _moduleMapMarkSaid=Object.create(null);
function moduleMapSayMark(text){if(_moduleMapMarkSaid[text])return;_moduleMapMarkSaid[text]=1;moduleMapSay(text);}
/* a detached copy of an event, with any "module:" claim it came with cleared: the link is written by the step alone */
function moduleMapUnclaimed(e){
  var c={},k;for(k in e)if(Object.prototype.hasOwnProperty.call(e,k))c[k]=e[k];
  if(typeof c.proposalKind==="string"&&/^\s*module:/i.test(c.proposalKind))c.proposalKind="";
  return c;
}
/* THE STEP. `state` is the record store the events are about to be filed into, `container` the place they belong to.
   Returns the events to file: the SAME ARRAY when the campaign has no module's map, else detached copies (the caller's
   events are never written on). opts: {mark: the engine files an author's mark}. The rules, for one event (design,
   section 18):
   - a module handle, the link of the record the event points at, or the event's exact name in THIS place says which
     declared thing it is; a handle that names nothing here is dropped and said, and the rest stand;
   - it is filed on the record already linked to that thing, else on the record the event points at;
   - the direction is the record's, else the map's, else what the event states; the name is the story's;
   - NEVER A WRONG POSITION: an unlinked record that already has another direction is not taken up (a handle reveal is
     dropped and said; a reveal by name stays the story's own thing);
   - a record seen is never turned into hearsay;
   - the link is written on every change; a "module:" field the step did not write itself is cleared;
   - only the first event for one declared thing in a group is filed;
   - opts.gm (the turn's own commit, its token): a direction the GM stated that is not the map's is a SLIP. It waits
     under that token and is counted by moduleMapSlipsFile once the record is installed.
   A failure inside is said, and the disclosures are filed as the story's own (a module handle cannot be: it is left out). */
function moduleMapStep(state,container,events,opts){
  var store=moduleMapStore();
  if(!store||!Array.isArray(events)||!events.length)return events;
  try{return moduleMapStepRun(store,state,container,events,opts||{});}
  catch(e){
    moduleMapSay("these disclosures could not be read against the module's map ("+((e&&e.message)||e)+"); they are filed as the story's own");
    return events.filter(function(x){return !(x&&MODULE_MAP_HANDLE.test(String(x.id)));}).map(moduleMapUnclaimed);
  }
}
function moduleMapStepRun(store,state,container,events,opts){
  var here=(typeof locResolve==="function")?locResolve(container):container,P=moduleMapPlaceId(container),T=P?moduleMapTargets(store,P):null,links=moduleMapLinks(state),plan=null;
  var local=[],byD=Object.create(null),done=Object.create(null),out=[],ks,i,f,l,c,handle,own,D,rec,target,mapB,b,stated,F=P||moduleMapNearest(container),say=opts.mark?moduleMapSayMark:moduleMapSay;
  function fold(s){return String(s).replace(/\s+/g," ").toLowerCase();}/* the record store's own fold of a label */
  function byLabel(label){var k=fold(label),q;for(q=0;q<local.length;q++)if(fold(local[q].label)===k)return local[q];return null;}
  function byId(id){var q;for(q=0;q<local.length;q++)if(local[q].id===id)return local[q];return null;}
  function linkOf(x){var k=x?links[x.id]:null;return (T&&k&&T.ids[k.id])?k.id:null;}
  function nothing(id){moduleMapSay("the map handle "+id+" names nothing in this place; that disclosure was not filed");}
  /* a thing of the story's that names ANOTHER declared place of the world takes the region's direction, from the declared
     place the party is in or, in a place the story made, the nearest declared place around it (review 2026-12-01,
     finding 7: most hearsay is spoken in an inn the story made). A record that already has a direction keeps it: the
     writer refuses a change of direction, and with it every disclosure of the turn (finding 3). */
  function far(c,own){
    b=F?moduleMapFarBearing(store,F,c.label):null;
    if(!b||(own&&own.bearing!=="unknown"&&own.bearing!==b))return;
    c.bearing=b;
    if(MODULE_MAP_BEARINGS[stated]&&stated!==b)moduleMapSlipNoted(opts.gm,{id:moduleMapWorldId(store,c.label),label:c.label,wrote:stated,map:b});/* step 4: hearsay that puts a declared place elsewhere */
  }
  ks=Object.keys(state.features).sort(function(x,y){return Number(x.slice(1))-Number(y.slice(1));});
  for(i=0;i<ks.length;i++){
    f=state.features[ks[i]];if(((typeof locResolve==="function")?locResolve(f.container):f.container)!==here)continue;
    local.push(f);l=links[f.id];if(T&&l&&T.ids[l.id]&&!byD[l.id])byD[l.id]=f;
  }
  for(i=0;i<events.length;i++){
    c=moduleMapUnclaimed(events[i]);handle=MODULE_MAP_HANDLE.test(c.id);stated=c.bearing;
    if(!T){
      if(handle){nothing(c.id);continue;}
      far(c,c.id==="new"?byLabel(c.label):byId(c.id));out.push(c);continue;
    }
    own=(handle||c.id==="new")?byLabel(c.label):byId(c.id);
    if(!handle&&c.id!=="new"&&!own){out.push(c);continue;}/* a record's handle that is not of this place: the writer refuses it, as it always did */
    D=handle?(T.handle[c.id]||null):(linkOf(own)||T.byName[moduleMapFold(c.label)]||null);
    if(handle&&!D){nothing(c.id);continue;}
    if(!D){
      /* the story's own thing. One that names another declared place of the world takes the region's direction */
      far(c,own);out.push(c);continue;
    }
    if(done[D]!==undefined){
      if(done[D]!==fold(c.label))say("one thing of the module's map was disclosed twice in one turn; the first name stands");
      continue;
    }
    rec=byD[D]||null;
    if((rec&&own&&own.id!==rec.id)||(!rec&&own&&linkOf(own)&&linkOf(own)!==D)){
      /* the name is another record's here */
      if(handle){say("\""+c.label+"\" is already another thing on the player's map here; the disclosure by the handle "+c.id+" was not filed");continue;}
      out.push(c);continue;
    }
    target=rec||own;
    if(!plan)plan=moduleMapPlan();
    mapB=moduleMapBearingOf(store,plan,P,D);
    if(target){
      if(!rec&&target.bearing!=="unknown"&&mapB&&target.bearing!==mapB){
        /* never a wrong position: the record stands somewhere the map does not have this thing */
        if(handle){say("\""+c.label+"\" is already on the player's map here, in another spot; the disclosure by the handle "+c.id+" was not filed");continue;}
        out.push(c);continue;
      }
      /* a record the event's own label finds is left for the writer to find by that label, as on the turn it was made:
         the same commit run again then files the very event it filed, and the writer sees a duplicate, not a change */
      c.id=(target===own&&(handle||c.id==="new"))?"new":target.id;
      if(target.bearing!=="unknown")c.bearing=target.bearing;else if(mapB)c.bearing=mapB;
      if(target.mode==="observed")c.mode="observed";
    }else{c.id="new";if(mapB)c.bearing=mapB;}
    c.proposalKind="module:"+D+(opts.mark?" mark":"");
    if(mapB&&MODULE_MAP_BEARINGS[stated]&&stated!==mapB)moduleMapSlipNoted(opts.gm,{id:D,label:c.label,wrote:stated,map:mapB});/* step 4: the GM stated another direction than the map's; the map's is filed */
    done[D]=fold(c.label);out.push(c);
  }
  return out;
}
/* does the module's map settle where this record lies? Then its direction is never owed: not on the GM's line, not by
   the paid ask, and prose that puts it elsewhere refuses nothing. A linked record, and a record of a declared place
   that names another declared place of the world. */
function moduleMapSettled(recordId){
  var store=moduleMapStore(),s,f,P,l;
  if(!store)return false;
  try{
    s=(typeof memory!=="undefined"&&memory&&memory.map)?memory.map.geography:null;
    f=(s&&moduleMapIsRecord(s.features)&&Object.prototype.hasOwnProperty.call(s.features,recordId))?s.features[recordId]:null;
    if(!f||typeof f.container!=="string")return false;
    P=moduleMapPlaceId(f.container);
    l=moduleMapLinks(s)[f.id];
    if(P&&l&&moduleMapTargets(store,P).ids[l.id])return true;
    P=P||moduleMapNearest(f.container);/* finding 7: in a place the story made inside a declared one, the region still says where another declared place lies */
    return !!(P&&moduleMapFarBearing(store,P,f.label));
  }catch(e){moduleMapSayOnce("the module's map could not be read: "+((e&&e.message)||e));return false;}
}
/* THE AUTHOR'S MARKS, filed as records: after a turn commits and after the opening, for the place the party stands in.
   A thing or a way marked "seen on arrival" is filed as seen, one marked "commonly known" as hearsay the party now
   stands beside; each under the map's own name (the author said it is known), with the map's direction, marked as the
   engine's in private provenance. Filed once: a thing that has a record is left alone. No model is called and nothing
   is written into the story; the Console says what the map gained. Never throws. Returns what was filed. */
var MODULE_MAP_MARK_MODE={arrival:"observed",common:"reported"};
function moduleMapMarksSettle(){
  var store=moduleMapStore(),placed=[],container,P,T,s,links,have=Object.create(null),want=Object.create(null),events=[],byId=Object.create(null),ks,i,f,l,t,far,stepped,r,here;
  function mark(handle,name,known){
    var D=T.handle[handle],label=String(name==null?"":name).replace(/\s+/g," ").trim().slice(0,120).trim();
    if(!D||!label||have[D]||want[D]||!MODULE_MAP_MARK_MODE[known])return;
    want[D]=1;events.push({op:"disclose",id:handle,label:label,proposalKind:"",bearing:"unknown",mode:MODULE_MAP_MARK_MODE[known],quote:""});
  }
  if(!store)return placed;
  try{
    container=atlasKnowledgeContext();P=container?moduleMapPlaceId(container):null;if(!P)return placed;
    T=moduleMapTargets(store,P);s=memory.map.geography;
    links=moduleMapLinks(s);here=(typeof locResolve==="function")?locResolve(container):container;ks=Object.keys(s.features);
    for(i=0;i<ks.length;i++){f=s.features[ks[i]];l=links[f.id];if(l&&T.ids[l.id]&&((typeof locResolve==="function")?locResolve(f.container):f.container)===here)have[l.id]=1;}
    for(i=0;i<store.map.places.length;i++)byId[store.map.places[i].id]=store.map.places[i];
    for(i=0;i<store.map.things.length;i++){t=store.map.things[i];mark(t.id,t.name,t.known);}/* a thing of another place has no handle here */
    for(i=0;i<store.map.ways.length;i++){t=store.map.ways[i];far=t.from===P?t.to:(t.to===P?t.from:null);if(far&&byId[far])mark(t.id,byId[far].name,t.known);}
    if(!events.length)return placed;
    stepped=moduleMapStep(s,container,events,{mark:true});
    for(i=0;i<stepped.length;i++)stepped[i].quote=atlasKnowledgeReceipt(stepped[i]);
    r=MapKnowledge.prepare(s,stepped,{channel:"gm",commit:"module-marks:"+worldState.turn+":"+Date.now().toString(36)+":"+Math.random().toString(36).slice(2),turn:worldState.turn,container:container,text:stepped.map(function(x){return x.quote;}).join("\n")});
    if(!r.ok)throw new Error(r.reason);
    memory.map.geography=r.state;
    for(i=0;i<stepped.length;i++)placed.push({label:stepped[i].label,bearing:stepped[i].bearing,mode:stepped[i].mode});
    atlasKnowledgeNews(s,r.state);
    if(typeof saveAll==="function")saveAll();
    return placed;
  }catch(e){moduleMapSayOnce("the author's marks could not be filed: "+((e&&e.message)||e)+". They are tried again next turn.");return [];}
}

/* ---- WHAT THE GM IS TOLD (step 4). THE ONE EXCEPTION to "safe for the player": moduleMapGmView returns every name of
   the place the party stands in, hidden or not. Its ONE caller is moduleMapGmLines (module-map-block.js), which has one
   caller itself, the GM's prompt; a test derived from the code holds both. Design: section 20. ---- */
/* {place: null} where the party stands in a place the map does not declare; else
   {place: {name, kind, ground, inside, chamber, drawn}, ways: [entry], things: [entry], joined: [names],
    elsewhere: [{name, bearing}] nearest first}
   entry = {handle, name, bearing, on, as, known, enter, entrance, from, joins}: `handle` is one the step takes in this
   place (null: there is none), `bearing` the direction the step files for it (null: the map has none), `on` whether it
   is on the player's map, `as` the public record that is this thing, `known` the name the player has for it, `enter` a
   place of its own inside this one. Throws when the record cannot be read: the caller says it. */
function moduleMapGmView(){
  var store=moduleMapStore(),A,container,P,plan,K,map,byId=Object.create(null),on=Object.create(null),name=Object.create(null),adj=Object.create(null),V,pl,parent,S,alias,site,i,j,k,w,far,t,x,W,back=false;
  if(!store)return null;
  A=worldState.atlas;container=atlasKnowledgeContext();P=container?moduleMapPlaceId(container):null;
  if(!P){x=moduleMapNearest(container);if(!x)return {place:null};for(i=0;i<store.map.places.length;i++)if(store.map.places[i].id===x)w=store.map.places[i];return {place:null,near:w.name,elsewhere:moduleMapElsewhere(store,moduleMapChain(store.map,x)[0].id,null)};}/* review 2026-12-01, finding 7 */
  plan=moduleMapPlan();K=moduleMapKnow(A);map=store.map;
  for(i=0;i<map.places.length;i++)byId[map.places[i].id]=map.places[i];
  pl=byId[P];parent=(pl.inside===undefined||pl.inside===null)?null:byId[pl.inside];S=plan.sheets[P]||{skipped:"not laid out"};
  site=ModuleMap.SITE_KINDS.indexOf(pl.kind)>=0;
  for(i=0;i<K.know.shown.length;i++)name[K.know.shown[i].id]=K.know.shown[i].name;
  alias=K.extra.alias[P]||{};for(k in alias)on[alias[k]]=k;
  function entry(id,nm,more){
    var e={handle:id,name:nm,bearing:moduleMapBearingOf(store,plan,P,id),on:on[id]!==undefined,as:on[id]||null,known:(on[id]!==undefined&&name[id]!==undefined)?name[id]:null,enter:false,entrance:false,from:null,joins:[]},q;
    for(q in more)e[q]=more[q];
    return e;
  }
  function join(a,b){if(!adj[a])adj[a]=[];if(adj[a].indexOf(b)<0)adj[a].push(b);}
  V={place:{name:pl.name,kind:pl.kind,ground:pl.ground||null,inside:parent?parent.name:null,chamber:!!(S.skipped&&parent&&ModuleMap.SITE_KINDS.indexOf(parent.kind)>=0&&plan.sheets[parent.id]&&!plan.sheets[parent.id].skipped),drawn:!S.skipped},ways:[],things:[],joined:[],elsewhere:[]};
  /* the ways: to a place on this place's own level, and the way back out */
  for(i=0;i<map.ways.length;i++){
    w=map.ways[i];far=w.from===P?w.to:(w.to===P?w.from:null);
    if(!far||!byId[far]||byId[far].inside===P)continue;/* a way to a place inside this one is that place's own mark, below */
    x=entry(w.id,byId[far].name,{});if(K.know.travelled.indexOf(w.id)>=0)x.on=true;
    if(parent&&far===parent.id)back=true;
    V.ways.push(x);
  }
  if(parent&&!back&&!V.place.chamber)V.ways.push({handle:null,name:parent.name,bearing:moduleMapBackBearing(plan,P),on:true,as:null,known:null,enter:false,entrance:false,from:null,joins:[]});/* the way back out with no row of its own: no handle */
  /* what joins what, both ways round, in a cave or a building */
  if(site)for(i=0;i<map.things.length;i++){t=map.things[i];if(t.place!==P||!Array.isArray(t.joins))continue;for(j=0;j<t.joins.length;j++){join(t.id,t.joins[j]);join(t.joins[j],t.id);}}
  for(i=0;i<map.things.length;i++){
    t=map.things[i];if(t.place!==P)continue;
    V.things.push(entry(t.id,t.name,{entrance:!!t.entrance,from:(t.leads&&byId[t.leads])?byId[t.leads].name:null,joins:adj[t.id]||[]}));
  }
  for(i=0;i<map.places.length;i++){
    t=map.places[i];if(t.inside!==P)continue;
    x=entry(t.id,t.name,{enter:true,joins:adj[t.id]||[]});if(K.know.visited.indexOf(t.id)>=0)x.on=true;
    V.things.push(x);
  }
  /* a chamber: what the place it lies in joins it to, by name (those are things of that place: no handle means them here) */
  if(V.place.chamber)for(i=0;i<map.things.length;i++){t=map.things[i];if(t.place===parent.id&&Array.isArray(t.joins)&&t.joins.indexOf(P)>=0)V.joined.push(t.name);}
  /* the other declared places of the world, nearest first: names and directions only */
  W=moduleMapChain(map,P)[0].id;
  V.elsewhere=moduleMapElsewhere(store,W,P===W?W:null);
  return V;
}
/* the other declared places of the world from the place of the world W, nearest first: [{name, bearing}]. `skip`: the
   place whose own ways are left out (they are listed among its ways out). */
function moduleMapElsewhere(store,W,skip){
  var map=store.map,list=[],out=[],i,t,x;
  if(!store.spots[W])return out;
  for(i=0;i<map.places.length;i++){
    t=map.places[i];if(t.id===W||!store.spots[t.id])continue;/* only a place of the world that is set has a spot */
    if(skip&&moduleMapJoined(map,skip,t.id))continue;/* a way out of this very place: listed among the ways */
    x=TnDMaps.geom.bearing(store.spots[W],store.spots[t.id]).name;
    if(MODULE_MAP_BEARINGS[x])list.push({name:t.name,bearing:x,d:Math.pow(store.spots[t.id][0]-store.spots[W][0],2)+Math.pow(store.spots[t.id][1]-store.spots[W][1],2),i:i});
  }
  list.sort(function(a,b){return a.d-b.d||a.i-b.i;});
  for(i=0;i<list.length;i++)out.push({name:list[i].name,bearing:list[i].bearing});
  return out;
}
function moduleMapJoined(map,a,b){var i;for(i=0;i<map.ways.length;i++)if((map.ways[i].from===a&&map.ways[i].to===b)||(map.ways[i].to===a&&map.ways[i].from===b))return true;return false;}

/* ---- WHEN THE GM CONTRADICTS THE MAP (step 4, design section 6). The step notices a slip: a direction the GM stated,
   in the turn's own commit, for a declared thing, way or place, other than the map's. Nothing moves: the map's
   direction is what was filed. The slip WAITS under the commit's token and is counted only once that commit's record is
   installed (moduleMapSlipsFile, called by the turn's commit and by nothing else), so a refused turn counts nothing and
   one turn counts once. The count is the record's `slips`, by declared id: bounded by what the map declares. The first
   MODULE_MAP_SLIP_NOTES slips of one thing arm the correction note (worldState.mapSlipPing, read by buildMapSlipNote in
   api.js); the next is said once in the Console; after that it is only counted. The note carries the label the GM
   itself wrote, never the map's name. ---- */
var MODULE_MAP_SLIP_NOTES=2,MODULE_MAP_SLIP_PING_MAX=4;
var _moduleMapSlipQueue={token:null,list:[]};
function moduleMapSlipNoted(token,slip){
  if(typeof token!=="string"||!token)return;/* only the turn's own commit has a token: the reader of the narration, the direction ask and the marks are never policed */
  if(_moduleMapSlipQueue.token!==token)_moduleMapSlipQueue={token:token,list:[]};/* another commit's slips were never filed: dropped */
  if(typeof slip.id==="string")_moduleMapSlipQueue.list.push(slip);
}
/* is the record's count of slips one this build can read: by a declared id, a whole number of one or more */
function moduleMapSlipsReadable(store){
  var ok=Object.create(null),m=store.map,ks,i,v;
  if(!moduleMapIsRecord(store.slips))return false;
  for(i=0;i<m.places.length;i++)ok[m.places[i].id]=1;
  for(i=0;i<m.ways.length;i++)ok[m.ways[i].id]=1;
  for(i=0;i<m.things.length;i++)ok[m.things[i].id]=1;
  ks=Object.keys(store.slips);
  for(i=0;i<ks.length;i++){v=store.slips[ks[i]];if(!ok[ks[i]]||v<1||Math.floor(v)!==v)return false;}/* a text, a fraction and NaN are not their own floor */
  return true;
}
/* Never throws. Returns the slips the next turn's note will carry. */
function moduleMapSlipsFile(token){
  var store=moduleMapStore(),q=_moduleMapSlipQueue,seen=Object.create(null),carry=[],old,i,s,n;
  _moduleMapSlipQueue={token:null,list:[]};
  if(!store||q.token!==token||!q.list.length)return carry;
  try{
    if(!moduleMapIsRecord(store.slips))store.slips={};
    for(i=0;i<q.list.length;i++){
      s=q.list[i];if(seen[s.id])continue;seen[s.id]=1;
      n=(typeof store.slips[s.id]==="number"?store.slips[s.id]:0)+1;store.slips[s.id]=n;
      if(n<=MODULE_MAP_SLIP_NOTES)carry.push({label:s.label,wrote:s.wrote,map:s.map});
      else if(n===MODULE_MAP_SLIP_NOTES+1)moduleMapSay("the GM keeps placing \""+s.label+"\" elsewhere than the module's map has it. It stays where the map has it, and no more corrections are sent for it");
    }
    if(carry.length){
      old=(worldState.mapSlipPing&&Array.isArray(worldState.mapSlipPing.slips))?worldState.mapSlipPing.slips.filter(function(o){return !carry.some(function(c){return c.label===o.label;});}):[];
      worldState.mapSlipPing={turn:worldState.turn||0,slips:old.concat(carry).slice(-MODULE_MAP_SLIP_PING_MAX)};
    }
    return carry;
  }catch(e){moduleMapSay("a map correction could not be recorded: "+((e&&e.message)||e));return [];}
}
