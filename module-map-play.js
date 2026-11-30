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
/* WHICH PUBLIC RECORDS OF A PLACE ARE DECLARED THINGS. ONE seam: every reader asks here. A record is a declared thing
   of this place when it bears that thing's name exactly (case, a leading article and punctuation folded, as the map's
   names are): this place only, nothing looser (owner ruling 7). A record that bears the name of the place a declared
   way leads to is that way, as on every public sheet. {shown: [{id, name, as, turn}], story: [the rest]} */
function moduleMapFold(s){return atlasKnowledgeFold(String(s==null?"":s).replace(/^\s*(?:a|an)\s+/i,""));}
function moduleMapClaims(store,placeId,features){
  var names=Object.create(null),taken=Object.create(null),byId=Object.create(null),out={shown:[],story:[]},i,k,f,t,far;
  for(i=0;i<store.map.things.length;i++){t=store.map.things[i];if(t.place===placeId){k=moduleMapFold(t.name);if(k&&!names[k])names[k]=t.id;}}
  for(i=0;i<store.map.places.length;i++){t=store.map.places[i];byId[t.id]=t;if(t.inside===placeId){k=moduleMapFold(t.name);if(k&&!names[k])names[k]=t.id;}}
  for(i=0;i<store.map.ways.length;i++){
    t=store.map.ways[i];far=t.from===placeId?t.to:(t.to===placeId?t.from:null);
    if(!far||!byId[far]||byId[far].inside===placeId)continue;/* a place inside this one is its mark, above */
    k=moduleMapFold(byId[far].name);if(k&&!names[k])names[k]=t.id;
  }
  for(i=0;i<features.length;i++){
    f=features[i];k=moduleMapFold(f.label);
    if(k&&names[k]&&!taken[names[k]]){taken[names[k]]=true;out.shown.push({id:names[k],name:f.label,as:f.id,turn:(f.source&&typeof f.source.turn==="number")?f.source.turn:undefined});}
    else out.story.push(f);
  }
  return out;
}
/* WHAT THE PLAYER KNOWS, read off the campaign at every draw (nothing is stored): the declared places the party has
   stood in (the public places registry), the declared ways it has travelled (the location graph), the public records
   that are declared things, the places of the world a public record names, and the story's own things and ways on each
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
  var rows=atlasPublicPlacesList(A),map=store.map,byId=Object.create(null),keyOf=Object.create(null),i,j,id,r,w,a,b,feats,claims,ways,legs,places,geo,fk,f,worldName=Object.create(null);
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
    try{feats=atlasKnowledgeShown(extra.container[id],atlasKnowledgeProjection(extra.container[id]).features);}
    catch(e){feats=[];moduleMapSayOnce("the map's record of "+byId[id].name+" could not be read: "+((e&&e.message)||e));}
    claims=moduleMapClaims(store,id,feats);extra.alias[id]=Object.create(null);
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
