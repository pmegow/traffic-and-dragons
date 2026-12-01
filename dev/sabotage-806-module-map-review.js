// dev/sabotage-806-module-map-review.js — proves the fixes of the independent review of the game side of a module's
// map (#806, 2026-12-01; DOC/DESIGN_806_module_maps_in_play.md section 23). Each clause takes one fix back out and runs
// the test of its finding, which is the reviewer's own scenario.
//   node dev/sabotage-806-module-map-review.js
var sabotage = require("./sabotage.js");
var P = "FAIL #806 map review ", CMD = ["node", ["dev/tests-806-module-map-review.js"]];
var R1 = P + "finding 1, the places within a place: a declared place the party has not been shown is on no ways row, in no list of known sub-locations and among no exit's siblings; shown under its own name, or entered, it is",
  R2 = P + "finding 2, a way known under another name: the exit and its card bear the name the party learned, the place it leads to is on no sheet and not heard of; named by its own name or travelled, it is as before",
  R3 = P + "finding 3, a rename: a thing of the story's that already has a direction, renamed to a far declared place, keeps its direction and refuses nothing",
  R4 = P + "finding 4, the region: one failed read of the module's part keeps no spot, and a declared place stands on the module's spot whatever was kept",
  R5 = P + "finding 5, the reach of a sub-location tag: it enters a declared place from the place of the world that holds it or from one declared way away, and from nowhere else; a location tag reaches it from anywhere",
  R6 = P + "finding 6, a place of the world written loosely: without its article or in another case it is the declared place; a place on record under that very name is that place",
  R7 = P + "finding 7, hearsay in a place the story made inside a declared one: the record takes the region's direction from the declared place around it, a direction against it is a slip, it is never owed, and the GM is told where the other places lie",
  R8 = P + "finding 8, what Begin says on screen: the count of places not on the map and never their names; the reason a map is not used and never the checker's line; both are on the developer's console",
  R9 = P + "finding 9, the plan: laid out once for one map, kept when the live world is replaced by a copy of itself, and laid out again when the record changes",
  R10 = P + "finding 10, the cap's order: what the player has not been shown is listed first, so what the cap leaves out is what the player already has",
  R12 = P + "finding 12, a place the map skips inside open country is not said to be drawn: the story is asked its ground like any place of its own",
  R13 = P + "finding 13, the checkpoint door: a camp whose copy of the module's map no longer matches its stamp is restored with that copy set aside, and said; a sound one is restored whole",
  R15 = P + "finding 15, an author's mark the map cannot file is said once a session, not on every turn";
var game = [{ label: "the ways row lists every place the map holds inside", find: `    if(typeof moduleMapNodeHidden==="function"&&moduleMapNodeHidden(k))continue;/* #806, review 2026-12-01, finding 1:`, replace: `    /* #806, review 2026-12-01, finding 1:`, mustFail: R1 }];
var api = [{ label: "the GM's geography calls a hidden place a known sub-location", find: `&&!(typeof moduleMapNodeHidden==="function"&&moduleMapNodeHidden(nKeys[i]))){`, replace: `){`, mustFail: R1 }];
var memoryFile = [{ label: "an exit's siblings include a hidden place", find: `if(typeof moduleMapNodeHidden==="function"&&moduleMapNodeHidden(k))continue;/* #806, review finding 1 */`, replace: ``, mustFail: R1 }];
var store = [
  { label: "a place shown under another name is listed by the map's name", find: `if(K.know.shown[i].id===id&&moduleMapFold(K.know.shown[i].name)===moduleMapFold(p.name))return false;`, replace: `if(K.know.shown[i].id===id)return false;`, mustFail: R1 },
  { label: "a place shown under its own name stays off the row", find: `if(K.know.shown[i].id===id&&moduleMapFold(K.know.shown[i].name)===moduleMapFold(p.name))return false;`, replace: `if(false)return false;`, mustFail: R1 },
  { label: "a place the party entered stays off the row", find: `    if(K.know.visited.indexOf(id)>=0)return false;\n`, replace: ``, mustFail: R1 },
  { label: "a place of the world the party has not visited is hidden", find: `    if(!p||p.inside===undefined||p.inside===null)return false;\n    A=worldState.atlas;K=moduleMapKnow(A);`, replace: `    if(!p)return false;\n    A=worldState.atlas;K=moduleMapKnow(A);`, mustFail: R1 },
  { label: "a way known under another name is handed on with the far place's name", find: `    if(far&&w.unnamed)ways.push(`, replace: `    if(false)ways.push(`, mustFail: R2 },
  { label: "the region part joins places by a way known under another name", find: `on=ModuleMapView.named(_moduleMapMemo.bp,K.know);`, replace: `on=ModuleMapView.on(_moduleMapMemo.bp,K.know).ways;`, mustFail: R2 },
  { label: "a record that has a direction is given the region's, and the turn is refused", find: `    if(!b||(own&&own.bearing!=="unknown"&&own.bearing!==b))return;`, replace: `    if(!b)return;`, mustFail: R3 },
  { label: "a sub-location tag reaches a declared place from anywhere", find: `      if(!w||(w!==chain[0].id&&!moduleMapJoined(store.map,w,chain[0].id)))return null;`, replace: `      if(false)return null;`, mustFail: R5 },
  { label: "a sub-location tag does not reach one declared way away", find: `      if(!w||(w!==chain[0].id&&!moduleMapJoined(store.map,w,chain[0].id)))return null;`, replace: `      if(!w||w!==chain[0].id)return null;`, mustFail: R5 },
  { label: "a loose name takes over a place on record under that name", find: `  if(nodes&&nodes[name])return null;/* a place on record under this very name is that place */`, replace: ``, mustFail: R6 },
  { label: "a loose name of a place inside another is taken for a place of the world", find: `    p=store.map.places[i];if(!(p.inside===undefined||p.inside===null)||placeNameNorm(p.name)!==nm)continue;\n    return p.name!==name?p.name:null;`, replace: `    p=store.map.places[i];if(placeNameNorm(p.name)!==nm)continue;\n    return p.name!==name?p.name:null;`, mustFail: R6 },
  { label: "hearsay in a place the story made has nowhere to measure from", find: `F=P||moduleMapNearest(container),say=`, replace: `F=P,say=`, mustFail: R7 },
  { label: "a record of a far place, filed in a place the story made, is owed a direction", find: `    P=P||moduleMapNearest(f.container);/* finding 7:`, replace: `    /* finding 7:`, mustFail: R7 },
  { label: "the GM is told nothing in a place the story made inside a declared one", find: `  if(!P){x=moduleMapNearest(container);if(!x)return {place:null};`, replace: `  if(!P){x=null;if(!x)return {place:null};`, mustFail: R7 },
  { label: "the places not on the map are named on screen", find: `(admitted.unset.length===1?" stays":" stay")+" story-led."`, replace: `(admitted.unset.length===1?" stays":" stay")+" story-led: "+admitted.unset.join(", ")+"."`, mustFail: R8 },
  { label: "one place is said to stay in the plural", find: `(admitted.unset.length===1?" stays":" stay")+" story-led."`, replace: `" stay"+" story-led."`, mustFail: R8 },
  { label: "the names of the places not on the map are on no console", find: `    if(admitted.unset.length&&typeof console!=="undefined")console.warn("[module map] not on the map: "`, replace: `    if(false)console.warn("[module map] not on the map: "`, mustFail: R8 },
  { label: "the checker's line is put on screen", find: `    moduleMapSay("this module's map is not used: "+admitted.reason+". The campaign plays story-led.");return false;\n  }`, replace: `    moduleMapSay("this module's map is not used: "+admitted.reason+(admitted.detail?": "+admitted.detail:"")+". The campaign plays story-led.");return false;\n  }`, mustFail: R8 },
  { label: "the plan is kept by the object that holds the record", find: `  if(_moduleMapMemo&&_moduleMapMemo.key===key)return _moduleMapMemo.plan;`, replace: `  if(_moduleMapMemo&&_moduleMapMemo.key===key&&_moduleMapMemo.store===store)return _moduleMapMemo.plan;`, mustFail: R9 },
  { label: "the plan is kept past a change of the kept spots", find: `+"\\n"+JSON.stringify(store.spots||null);}`, replace: `;}`, mustFail: R9 },
  { label: "the plan is kept past a change of the library", find: `+"\\n"+String(store.lib)+`, replace: `+`, mustFail: R9 },
  { label: "the plan is kept past a change of the stamp", find: `function moduleMapPlanKey(store){return String(store.stamp)+`, replace: `function moduleMapPlanKey(store){return ""+`, mustFail: R9 },
  { label: "a skipped place inside open country is said to be drawn", find: `&&moduleMapIsSite(store,p.inside));`, replace: `);`, mustFail: R12 },
  { label: "a mark the map cannot file is said every turn", find: `say=opts.mark?moduleMapSayMark:moduleMapSay;`, replace: `say=moduleMapSay;`, mustFail: R15 }
];
var view = [
  { label: "a way known under another name makes its far end heard of", find: `if(wayOn(K,w)&&wayNames(X,K,w)){hear(w.from);hear(w.to);}`, replace: `if(wayOn(K,w)){hear(w.from);hear(w.to);}`, mustFail: R2 },
  { label: "the exit of a way known under another name bears the far place's name", find: `      o=clone(e);if(unnamed(e.id))o.name=cut(K.label[e.id],NAME_MAX);o.at=at[e.id];`, replace: `      o=clone(e);o.at=at[e.id];`, mustFail: R2 },
  { label: "the way handed to the card bears the far place's name", find: `.map(function(w){if(!unnamed(w.id))return w;`, replace: `.map(function(w){if(true)return w;`, mustFail: R2 },
  { label: "a way named by its own far end is still unnamed", find: `    return typeof l==="string"&&(fold(l)===fold(X.place[w.from].name)||fold(l)===fold(X.place[w.to].name));`, replace: `    return false;`, mustFail: R2 },
  { label: "a way travelled is still unnamed", find: `    if(K.travelled[w.id]||w.known==="common"||`, replace: `    if(w.known==="common"||`, mustFail: R2 },
  { label: "a way its author marked commonly known is unnamed", find: `    if(K.travelled[w.id]||w.known==="common"||`, replace: `    if(K.travelled[w.id]||`, mustFail: R2 },
  { label: "a way its author marked seen on arrival is unnamed", find: `(w.known==="arrival"&&(K.visited[w.from]||K.visited[w.to]))||l===true)return true;`, replace: `l===true)return true;`, mustFail: R2 },
  { label: "a door names the place behind it before the party knows the way", find: `      if(P.site.exit&&X.way[P.site.exit.id]&&!wayOn(K,X.way[P.site.exit.id]))P.site.exit.name=DOOR_UNKNOWN;\n      else if(P.site.exit&&unnamed(`, replace: `      if(P.site.exit&&unnamed(`, mustFail: R2 },
  { label: "a door known under another name names the place behind it", find: `      else if(P.site.exit&&unnamed(P.site.exit.id))P.site.exit.name=cut(K.label[P.site.exit.id],NAME_MAX);`, replace: ``, mustFail: R2 }
];
var pub = [{ label: "the card of a way known under another name is titled for the far place", find: `title:w.unnamed?w.name:"The way to "+w.name`, replace: `title:"The way to "+w.name`, mustFail: R2 }];
var region = [
  { label: "a spot kept by a fault wins over the module's", find: `kept[i]=((typeof moduleMapSpot==="function")?moduleMapSpot(places[i].key):null)||atlasRegionStored(A,places[i].key);`, replace: `kept[i]=atlasRegionStored(A,places[i].key)||((typeof moduleMapSpot==="function")?moduleMapSpot(places[i].key):null);`, mustFail: R4 },
  { label: "a spot is kept on a turn the module's part could not be read", find: `    if(!r.mm&&typeof moduleMapActive==="function"&&moduleMapActive())return null;`, replace: ``, mustFail: R4 }
];
var identity = [
  { label: "a sub-location tag is not told where the party is", find: `(mmc=moduleMapPlaceCanon(m[2].trim(),world))`, replace: `(mmc=moduleMapPlaceCanon(m[2].trim()))`, mustFail: R5 },
  { label: "a place of the world written loosely is another place", find: `if(typeof moduleMapWorldName==="function")nm=moduleMapWorldName(nm)||nm;`, replace: ``, mustFail: R6 }
];
var block = [
  { label: "a place the story made inside a declared one gets the bare line", find: `    if(!V.near){out.block=MODULE_MAP_BLOCK_HEAD+MODULE_MAP_BLOCK_OFF;return out;}`, replace: `    if(true){out.block=MODULE_MAP_BLOCK_HEAD+MODULE_MAP_BLOCK_OFF;return out;}`, mustFail: R7 },
  { label: "the lines keep the map's order, shown or not", find: `function first(list){return list.filter(function(x){return !x.on;}).concat(list.filter(function(x){return x.on;}));}`, replace: `function first(list){return list;}`, mustFail: R10 }
];
var state = [{ label: "a camp's copy of the map is not checked at the restore", find: `  if(typeof moduleMapHeal==="function")moduleMapHeal(worldState,"checkpoint restore");`, replace: ``, mustFail: R13 }];
var failed = sabotage.prove({ file: "game.js", command: CMD, only: P, cases: game });
failed += sabotage.prove({ file: "api.js", command: CMD, only: P, cases: api });
failed += sabotage.prove({ file: "memory.js", command: CMD, only: P, cases: memoryFile });
failed += sabotage.prove({ file: "module-map-play.js", command: CMD, only: P, cases: store });
failed += sabotage.prove({ file: "module-map-view.js", command: CMD, only: P, cases: view });
failed += sabotage.prove({ file: "atlas-public.js", command: CMD, only: P, cases: pub });
failed += sabotage.prove({ file: "atlas-public-region.js", command: CMD, only: P, cases: region });
failed += sabotage.prove({ file: "identity.js", command: CMD, only: P, cases: identity });
failed += sabotage.prove({ file: "module-map-block.js", command: CMD, only: P, cases: block });
failed += sabotage.prove({ file: "state.js", command: CMD, only: P, cases: state });
process.exit(failed ? 1 : 0);
