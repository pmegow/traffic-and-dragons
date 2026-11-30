// dev/sabotage-806-module-map-sheets.js — proves the guards of step 2 of the game side of a module's map (#806,
// DOC/DESIGN_806_module_maps_in_play.md): the public map draws a declared place from the module's map with only what
// the player has been shown, the region is the module's ground with every declared spot reserved, a mine is shown room
// by room, a place only heard of is on the region, and no name of a hidden thing reaches a player surface. Each clause
// plants one regression and runs its own test.
//   node dev/sabotage-806-module-map-sheets.js
var sabotage = require("./sabotage.js");
var P = "FAIL #806 map sheets ", CMD = ["node", ["dev/tests-806-module-map-sheets.js"]];
var S1 = P + "turn 1: the region is the module's ground with the starting place alone, and its sheet is drawn as declared with nothing of the module's on it",
  S2 = P + "travel: a declared place appears on its kept spot when visited, the way travelled has the map's direction, and a place the story makes is set clear of every reserved spot",
  S3 = P + "a public record that bears a declared thing's name is that thing: drawn where the map has it, with the record's own card; the story's own thing stands beside",
  S4 = P + "a mine in play: nothing on entry, a chamber the story names is drawn in its chamber, and standing in the cells shows the mine with the party in that chamber",
  S5 = P + "a place only heard of: on the region at its spot as heard of, with a card and no sheet; the ground round it is not shown; a visit makes it a visited place on the same spot",
  S6 = P + "a campaign with no module's map draws exactly as before: the same region, the same sheets, the same asks",
  S7 = P + "the leak test: a secret thing and a secret place inside, planted in the module's map, reach no player surface";
var sheet = [
  { label: "a declared place is drawn story-led, not from the module's map", find: "    if(mm!==undefined)return mm;\n", replace: "", mustFail: S1 }
];
var pub = [
  { label: "the region's tier keeps the plain name, not the module's", find: "title:atlasRegionTitle(A)}:null;}", replace: "title:ATLAS_REGION_TITLE}:null;}", mustFail: S1 },
  { label: "the region's title is the plain one", find: "if(atlasPublicRegionIs(A,zoneId))return atlasRegionTitle(A);", replace: "if(atlasPublicRegionIs(A,zoneId))return ATLAS_REGION_TITLE;", mustFail: S1 },
  { label: "the card of a declared way speaks of travel the party may not have made", find: "word:w.ofModule?atlasPublicModuleWayWord(w):(", replace: "word:false?atlasPublicModuleWayWord(w):(", mustFail: S2 },
  { label: "a tap on a declared thing's mark finds no card", find: "var want=(sheet&&sheet.ofModule&&sheet.publicId&&sheet.publicId[target.id])||target.id;", replace: "var want=target.id;", mustFail: S3 },
  { label: "a declared thing's card stands at the sheet's middle, not at its mark", find: "var drawn=(sheet&&sheet.ofModule&&sheet.alias&&sheet.alias[f.id])||f.id;", replace: "var drawn=f.id;", mustFail: S3 },
  { label: "a declared mine is shown whole", find: "atlasRegionReveal(A):atlasPublicSheetReveal(A,zoneId);}", replace: "atlasRegionReveal(A):null;}", mustFail: S4 },
  { label: "the campaign's fog switch does not reach a mine", find: "if(!A||A.fog===false||!atlasPublicModule())return null;/* the campaign's fog switch: every sheet whole */", replace: "if(!A||!atlasPublicModule())return null;/* the campaign's fog switch: every sheet whole */", mustFail: S4 },
  { label: "a mine whose list could not be handed over is shown whole", find: "return atlasPublicSheetReveal(A,zoneId)?[]:null;", replace: "return null;", mustFail: S4 },
  { label: "in a chamber the party is drawn at the mine's middle", find: "((sh0&&sh0.ofModule&&sh0.stand)||atlasSheetStand(atlasPublicDoc(zoneId)))", replace: "(atlasSheetStand(atlasPublicDoc(zoneId)))", mustFail: S4 },
  { label: "without a module's map the public map builds a sheet to ask about its fog", find: "if(!A||A.fog===false||!atlasPublicModule())return null;", replace: "if(!A||A.fog===false)return null;", mustFail: S6 },
  { label: "without a module's map a fog that cannot be read hides a story-led sheet", find: "if(!atlasPublicModule())return null;try{return atlasPublicSheetReveal(A,zoneId)?[]:null;}", replace: "try{return atlasPublicSheetReveal(A,zoneId)?[]:null;}", mustFail: S6 },
  { label: "without a module's map the party's marker builds a sheet it does not need", find: "var sh0=(place&&atlasPublicModule())?atlasPublicSheet(A,place):null;", replace: "var sh0=place?atlasPublicSheet(A,place):null;", mustFail: S6 }
];
var region = [
  { label: "the region is drawn on the campaign's own ground, not the module's", find: "if(mm){P=JSON.parse(JSON.stringify(mm.params));P.story=story;return P;}", replace: "", mustFail: S1 },
  { label: "a place of the story's may be set on a spot the map holds", find: "  if(mm)for(i=0;i<mm.reserved.length;i++)taken.push(mm.reserved[i]);", replace: "", mustFail: S2 },
  { label: "a declared place is set down afresh, not on its kept spot", find: "||(mm?moduleMapSpot(places[i].key):null)", replace: "", mustFail: S2 },
  { label: "a declared way is drawn as unsure until the story states it", find: "sure:w?w.stated:atlasRegionSure(l,r.spots)", replace: "sure:atlasRegionSure(l,r.spots)", mustFail: S2 },
  { label: "a declared place wears a ground guessed from its name", find: "var g=mm?moduleMapGroundOf(x.key):undefined;return g!==undefined?g:atlasRegionGround(A,x).ground;", replace: "return atlasRegionGround(A,x).ground;", mustFail: S2 },
  { label: "a place heard of is left off the region", find: "if(!zoneOf[mm.heard[i].key]){heard.push(mm.heard[i]);zoneOf[mm.heard[i].key]=mm.heard[i].id;}", replace: "void 0;", mustFail: S5 },
  { label: "a way heard of is left off the region", find: 'told.push({id:"told-"+w.id,from:zoneOf[w.a],to:zoneOf[w.b],sure:w.stated,mode:"reported"});', replace: "void 0;", mustFail: S5 },
  { label: "a place heard of is drawn as a place visited", find: 'at:h.at,mode:"reported"};if(h.ground)o.ground=h.ground;return o;', replace: "at:h.at};if(h.ground)o.ground=h.ground;return o;", mustFail: S5 },
  { label: "the ground along a way only heard of is shown", find: '.filter(function(w){return w.mode!=="reported";}).map(function(w){return w.pts;})', replace: ".map(function(w){return w.pts;})", mustFail: S5 },
  { label: "a place heard of has no card", find: "for(i=0;i<(j.heard||[]).length;i++)if(j.heard[i].id===target.id)return {", replace: "for(i=0;i<0;i++)if(j.heard[i].id===target.id)return {", mustFail: S5 },
  { label: "a place heard of is said to have a sheet to open", find: 'nothing of the ground there is known yet.",opens:null,unvisited:true,', replace: 'nothing of the ground there is known yet.",opens:j.heard[i].id,unvisited:false,', mustFail: S5 }
];
var ground = [
  { label: "the story is asked what ground a declared place stands on", find: 'if(place&&typeof moduleMapDraws==="function"&&moduleMapDraws(place.container))return null;', replace: "", mustFail: S4 }
];
var store = [
  { label: "a record that bears a declared thing's name is not that thing", find: "if(k&&names[k]&&!taken[names[k]]){taken[names[k]]=true;", replace: "if(false){taken[names[k]]=true;", mustFail: S3 },
  { label: "a record that names where a declared way leads is not that way", find: "k=moduleMapFold(byId[far].name);if(k&&!names[k])names[k]=t.id;", replace: "", mustFail: S3 },
  { label: "what the player knows is kept past a new disclosure", find: "if(_moduleMapKnowMemo&&_moduleMapKnowMemo.store===store&&_moduleMapKnowMemo.sig===sig)return _moduleMapKnowMemo.value;", replace: "if(_moduleMapKnowMemo&&_moduleMapKnowMemo.store===store)return _moduleMapKnowMemo.value;", mustFail: S3 },
  { label: "a sheet is kept past a new disclosure", find: "if(_moduleMapSheetMemo&&_moduleMapSheetMemo.know===K&&_moduleMapSheetMemo.id===id)return _moduleMapSheetMemo.value;", replace: "if(_moduleMapSheetMemo&&_moduleMapSheetMemo.id===id)return _moduleMapSheetMemo.value;", mustFail: S3 },
  { label: "the places the party stood in are not read", find: "know.visited.push(id);extra.zone[id]=r.id;extra.container[id]=r.container;", replace: "extra.zone[id]=r.id;extra.container[id]=r.container;", mustFail: S3 },
  { label: "a declared way the party travelled is not on its map", find: "{know.travelled.push(w.id);break;}", replace: "{break;}", mustFail: S2 },
  { label: "a declared way the party travelled is drawn a second time as the story's own", find: "if(!declared)out.push({id:x.id,key:x.key,name:x.name,bearing:x.bearing,lean:x.lean,to:x.to});", replace: "out.push({id:x.id,key:x.key,name:x.name,bearing:x.bearing,lean:x.lean,to:x.to});", mustFail: S2 },
  { label: "a declared way's card does not open the place it leads to", find: "to:K.extra.zone[far]||null,feature:null,ofModule:true}", replace: "to:null,feature:null,ofModule:true}", mustFail: S2 },
  { label: "a place of the story's is handed a declared place's sheet", find: "id=moduleMapPlaceId(place.container);if(!id)return undefined;", replace: "id=moduleMapPlaceId(place.container);if(!id)id=store.map.places[0].id;", mustFail: S2 },
  { label: "no spot the map holds is reserved", find: "out.reserved.push([store.spots[id][0],store.spots[id][1]]);", replace: "", mustFail: S2 },
  { label: "a chamber of a mine has no sheet", find: "&&ModuleMap.SITE_KINDS.indexOf(by[by[id].inside].kind)>=0)sid=by[id].inside;", replace: "&&ModuleMap.SITE_KINDS.indexOf(by[by[id].inside].kind)>=0&&false)sid=by[id].inside;", mustFail: S4 },
  { label: "the party's chamber is not said", find: "if(sid!==id){f=(v.doc.features||[]).filter(function(x){return x.id===id;})[0];if(f)stand=[f.x,f.y];}", replace: "", mustFail: S4 },
  { label: "a chamber of a declared mine is asked its ground", find: "return !!(p&&p.inside!==undefined&&p.inside!==null&&plan.sheets[p.inside]&&!plan.sheets[p.inside].skipped);", replace: "return false;", mustFail: S4 },
  { label: "a place the story named is not heard of", find: "know.heard.push(worldName[atlasKnowledgeFold(f.label)]);", replace: "void 0;", mustFail: S5 },
  { label: "no place is heard of", find: "ModuleMapView.heard(_moduleMapMemo.bp,plan,K.know).forEach(function(h){", replace: "[].forEach(function(h){", mustFail: S5 },
  { label: "every declared place is heard of", find: "ModuleMapView.heard(_moduleMapMemo.bp,plan,K.know).forEach(function(h){", replace: "plan.region.order.forEach(function(h){", mustFail: S5 }
];
var view = [
  { label: "a hidden thing keeps its name in the player's mine", find: "if(hidden(list[q].id))list[q].name=null;else", replace: "if(false)list[q].name=null;else", mustFail: S7 },
  { label: "a hidden thing is drawn on the player's open-country sheet", find: 'if(e.op!=="add"||hidden(e.id)||!at[e.id])continue;', replace: 'if(e.op!=="add"||!at[e.id])continue;', mustFail: S7 }
];
var failed = sabotage.prove({ file: "atlas-public-sheet.js", command: CMD, only: P, cases: sheet });
failed += sabotage.prove({ file: "atlas-public.js", command: CMD, only: P, cases: pub });
failed += sabotage.prove({ file: "atlas-public-region.js", command: CMD, only: P, cases: region });
failed += sabotage.prove({ file: "atlas-ground.js", command: CMD, only: P, cases: ground });
failed += sabotage.prove({ file: "module-map-play.js", command: CMD, only: P, cases: store });
failed += sabotage.prove({ file: "module-map-view.js", command: CMD, only: P, cases: view });
process.exit(failed ? 1 : 0);
