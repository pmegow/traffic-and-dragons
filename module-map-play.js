// module-map-play.js - a module's map in play (#806, the game side): THE STORE. A blueprint may carry a map its author
// approved (module-map.js). At Begin the game copies it into the campaign; from then on this file is the ONLY one that
// reads that copy. Design: DOC/DESIGN_806_module_maps_in_play.md.
//
// THE RECORD: worldState.atlas.module = {v, stamp, lib, start, title, name, map, spots}
//   map     the facts as approved (places, ways, things, the region, the seed), quotes included, so the stamp recomputes
//   start, title, name   where the module starts and the name on the region: both move the drawing, both are in the stamp
//   stamp   the approval stamp of what was copied (ModuleMap.stamp): the record's own integrity check
//   lib     the map library's version at Begin
//   spots   where the layout set each place of the world on the region, by the place's id. Kept, so a place never moves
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
//   plants secrets and reads every one of them. The GM's lines (step 4) will be the one exception, with one caller.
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
    if(st.state!=="approved")return {ok:false,reason:"its map was approved before the module's text changed"+(st.check&&st.check.problems.length?": "+st.check.problems[0].text:"")};
    plan=ModuleMapLayout.plan(bp);
    if(!plan.ok)return {ok:false,reason:"its map could not be laid out: "+plan.why};
    store={v:MODULE_MAP_STORE_V,stamp:st.key,lib:TnDMaps.VERSION,start:typeof bp.startingLocation==="string"?bp.startingLocation:"",title:(typeof bp.startingRegion==="string"&&bp.startingRegion.trim())?bp.startingRegion:"",name:typeof bp.name==="string"?bp.name:"",map:moduleMapClone(bp.moduleMap),spots:{}};
    for(i=0;i<plan.region.order.length;i++){id=plan.region.order[i];store.spots[id]=[plan.region.spots[id].at[0],plan.region.spots[id].at[1]];}
    if(moduleMapProblem(store))return {ok:false,reason:"its map could not be copied: "+moduleMapProblem(store)};
    /* a place is on the map when the place of the world it lies in is set; what is not on it is named */
    var off=[],chain;
    for(i=0;i<store.map.places.length;i++){chain=moduleMapChain(store.map,store.map.places[i].id);if(!chain.length||plan.region.unset.indexOf(chain[0].id)>=0)off.push(store.map.places[i].name);}
    return {ok:true,store:store,on:store.map.places.length-off.length,places:store.map.places.length,unset:off};
  }catch(e){return {ok:false,reason:"its map could not be read ("+((e&&e.message)||e)+")"};}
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
  if(!admitted.ok){moduleMapSay("this module's map is not used: "+admitted.reason+". The campaign plays story-led.");return false;}
  try{
    if(!A||A.knowledge!==1)throw new Error("the campaign has no public map to carry it");
    if(Object.prototype.hasOwnProperty.call(A,"module"))throw new Error("the campaign already carries a module's map");
    A.module=admitted.store;_moduleMapMemo=_moduleMapKnowMemo=_moduleMapSheetMemo=null;
    line="this campaign uses the module's map. "+(admitted.unset.length?admitted.on+" of its "+admitted.places+" places are on it. Not on it: "+admitted.unset.join(", ")+" ("+(admitted.unset.length===1?"it stays":"they stay")+" story-led).":"All "+admitted.places+" of its places are on it.");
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
  if(!why)return null;
  A.moduleJunk={reason:why,door:String(door||"load"),store:A.module};delete A.module;_moduleMapMemo=_moduleMapKnowMemo=_moduleMapSheetMemo=null;
  moduleMapSay("the module's map was set aside: "+why+". The campaign plays story-led from here.");
  return why;
}

/* ---- READS ---- */
/* THE PLAN of the live record: the layout's own, from the kept spots, once per record per session. Throws when the
   record cannot be read; callers on a draw path catch and say it once. */
function moduleMapPlan(){
  var store=moduleMapStore(),why,plan,bp;
  if(!store)return null;
  if(_moduleMapMemo&&_moduleMapMemo.store===store&&_moduleMapMemo.stamp===store.stamp)return _moduleMapMemo.plan;
  why=moduleMapProblem(store);if(why)throw new Error(why);
  bp=moduleMapAsBlueprint(store);
  plan=ModuleMapLayout.plan(bp,{checked:true,spots:store.spots});
  if(!plan.ok)throw new Error("the module's map could not be laid out: "+plan.why);
  _moduleMapMemo={store:store,stamp:store.stamp,plan:plan,bp:bp};
  return plan;
}
/* the declared place a name means, as the place timeline needs it: {world, sub} when the map puts the named place inside
   another, else null. SAFE FOR THE PLAYER: it answers only for a name the story itself wrote, with that place's own
   chain. A real place of the world of that name wins (the seed was moved, so there is none unless the story made one). */
function moduleMapPlaceCanon(name){
  var store=moduleMapStore(),nm,i,p,chain,key,at,nodes;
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
    return chain.length>1&&at>0?{world:key.slice(0,at),sub:key.slice(at+1),key:key}:null;
  }
  return null;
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
    if(far)ways.push({id:w.id,key:K.keyOf[far],name:by[far].name,bearing:w.bearing||null,sure:w.sure,lean:null,to:K.extra.zone[far]||null,feature:null,ofModule:true});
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
    return !!(p&&p.inside!==undefined&&p.inside!==null&&plan.sheets[p.inside]&&!plan.sheets[p.inside].skipped);
  }catch(e){moduleMapSayOnce("the module's map could not be read: "+((e&&e.message)||e));return false;}
}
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
  on=ModuleMapView.on(_moduleMapMemo.bp,K.know).ways;
  for(i=0;i<store.map.ways.length;i++){
    w=store.map.ways[i];if(on.indexOf(w.id)<0||!store.spots[w.from]||!store.spots[w.to])continue;
    out.ways.push({id:w.id,a:K.keyOf[w.from],b:K.keyOf[w.to],stated:!(w.bearing===undefined||w.bearing===null),travelled:K.know.travelled.indexOf(w.id)>=0});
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
    if(store.spots[placeId]&&store.spots[far]){b=TnDMaps.geom.bearing(store.spots[placeId],store.spots[far]).name;return MODULE_MAP_BEARINGS[b]?b:null;}
  }
  return null;
}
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
   - only the first event for one declared thing in a group is filed.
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
  var local=[],byD=Object.create(null),done=Object.create(null),out=[],ks,i,f,l,c,handle,own,D,rec,target,mapB,b;
  function fold(s){return String(s).replace(/\s+/g," ").toLowerCase();}/* the record store's own fold of a label */
  function byLabel(label){var k=fold(label),q;for(q=0;q<local.length;q++)if(fold(local[q].label)===k)return local[q];return null;}
  function byId(id){var q;for(q=0;q<local.length;q++)if(local[q].id===id)return local[q];return null;}
  function linkOf(x){var k=x?links[x.id]:null;return (T&&k&&T.ids[k.id])?k.id:null;}
  function nothing(id){moduleMapSay("the map handle "+id+" names nothing in this place; that disclosure was not filed");}
  ks=Object.keys(state.features).sort(function(x,y){return Number(x.slice(1))-Number(y.slice(1));});
  for(i=0;i<ks.length;i++){
    f=state.features[ks[i]];if(((typeof locResolve==="function")?locResolve(f.container):f.container)!==here)continue;
    local.push(f);l=links[f.id];if(T&&l&&T.ids[l.id]&&!byD[l.id])byD[l.id]=f;
  }
  for(i=0;i<events.length;i++){
    c=moduleMapUnclaimed(events[i]);handle=MODULE_MAP_HANDLE.test(c.id);
    if(!T){
      if(handle){nothing(c.id);continue;}
      out.push(c);continue;
    }
    own=(handle||c.id==="new")?byLabel(c.label):byId(c.id);
    if(!handle&&c.id!=="new"&&!own){out.push(c);continue;}/* a record's handle that is not of this place: the writer refuses it, as it always did */
    D=handle?(T.handle[c.id]||null):(linkOf(own)||T.byName[moduleMapFold(c.label)]||null);
    if(handle&&!D){nothing(c.id);continue;}
    if(!D){
      /* the story's own thing. One that names another declared place of the world takes the region's direction */
      b=moduleMapFarBearing(store,P,c.label);if(b)c.bearing=b;
      out.push(c);continue;
    }
    if(done[D]!==undefined){
      if(done[D]!==fold(c.label))moduleMapSay("one thing of the module's map was disclosed twice in one turn; the first name stands");
      continue;
    }
    rec=byD[D]||null;
    if((rec&&own&&own.id!==rec.id)||(!rec&&own&&linkOf(own)&&linkOf(own)!==D)){
      /* the name is another record's here */
      if(handle){moduleMapSay("\""+c.label+"\" is already another thing on the player's map here; the disclosure by the handle "+c.id+" was not filed");continue;}
      out.push(c);continue;
    }
    target=rec||own;
    if(!plan)plan=moduleMapPlan();
    mapB=moduleMapBearingOf(store,plan,P,D);
    if(target){
      if(!rec&&target.bearing!=="unknown"&&mapB&&target.bearing!==mapB){
        /* never a wrong position: the record stands somewhere the map does not have this thing */
        if(handle){moduleMapSay("\""+c.label+"\" is already on the player's map here, in another spot; the disclosure by the handle "+c.id+" was not filed");continue;}
        out.push(c);continue;
      }
      /* a record the event's own label finds is left for the writer to find by that label, as on the turn it was made:
         the same commit run again then files the very event it filed, and the writer sees a duplicate, not a change */
      c.id=(target===own&&(handle||c.id==="new"))?"new":target.id;
      if(target.bearing!=="unknown")c.bearing=target.bearing;else if(mapB)c.bearing=mapB;
      if(target.mode==="observed")c.mode="observed";
    }else{c.id="new";if(mapB)c.bearing=mapB;}
    c.proposalKind="module:"+D+(opts.mark?" mark":"");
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
    P=moduleMapPlaceId(f.container);if(!P)return false;
    l=moduleMapLinks(s)[f.id];
    if(l&&moduleMapTargets(store,P).ids[l.id])return true;
    return !!moduleMapFarBearing(store,P,f.label);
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
