// dev/sabotage-806-module-map-play.js — proves the guards of step 1 of the game side of a module's map (#806,
// DOC/DESIGN_806_module_maps_in_play.md): the switch, admission at Begin and what is said, the store, filing what lies
// inside what, the place timeline's rule for a place the map puts inside another, the load door, the kept spots, and
// the order Begin runs in. Each clause plants one regression and runs its own test.
//   node dev/sabotage-806-module-map-play.js
var sabotage = require("./sabotage.js");
var P = "FAIL #806 map play ", CMD = ["node", ["dev/tests-806-module-map-play.js"]];
var P1 = P + "the switch is off: a blueprint that carries an approved map begins exactly as one that carries none",
  P2 = P + "an approved map is copied into the campaign: the facts, the stamp, the kept spots; one line is said; no model is called",
  P3 = P + "a map that is not used is said with its reason, and the campaign begins story-led: unapproved, stale, an unknown format, unreadable",
  P4 = P + "what the module puts inside what is filed at Begin: the seed moves under its parent with its description, and a start inside a place is entered as one",
  P5 = P + "a place the map puts inside another arrives where the map has it, whichever tag names it and wherever the party stands",
  P6 = P + "the load door: a record that no longer matches its stamp is set aside with its reason; a sound one and a world with none are not touched",
  P7 = P + "the switch gates admission only: a campaign that has a module's map keeps it, and its plan stands on the kept spots",
  P8 = P + "one file reads the campaign's record, and Begin runs the steps in order: admit, apply, file, stamp the start, install";
var store = [
  { label: "admission ignores the switch", find: 'if(!moduleMapOn())return {ok:false,quiet:true,reason:"module maps are not switched on"};', replace: "", mustFail: P1 },
  { label: "a refusal that should be quiet is said", find: "if(!admitted||admitted.quiet)return false;", replace: "if(!admitted)return false;", mustFail: P1 },
  { label: "the record shares the blueprint's own object", find: "map:moduleMapClone(bp.moduleMap),spots:{}};", replace: "map:bp.moduleMap,spots:{}};", mustFail: P2 },
  { label: "no spot is kept", find: "store.spots[id]=[plan.region.spots[id].at[0],plan.region.spots[id].at[1]];", replace: "", mustFail: P2 },
  { label: "the record is copied without its stamp", find: "stamp:st.key,lib:TnDMaps.VERSION,", replace: 'stamp:"",lib:TnDMaps.VERSION,', mustFail: P2 },
  { label: "the line that the campaign uses the module's map is not said", find: "    moduleMapSay(line);\n    return true;", replace: "    return true;", mustFail: P2 },
  { label: "the line counts every place, not the places set", find: "on:store.map.places.length-off.length,places:store.map.places.length,", replace: "on:store.map.places.length,places:store.map.places.length,", mustFail: P2 },
  { label: "what is not on the map is not named", find: '" places are on it. Not on it: "+admitted.unset.join(", ")+', replace: '" places are on it."+', mustFail: P2 },
  { label: "a place inside a place that is not set is counted as on the map", find: "if(!chain.length||plan.region.unset.indexOf(chain[0].id)>=0)off.push(", replace: "if(!chain.length||plan.region.unset.indexOf(store.map.places[i].id)>=0)off.push(", mustFail: P2 },
  { label: "the plan is laid out afresh at every read", find: "if(_moduleMapMemo&&_moduleMapMemo.store===store&&_moduleMapMemo.stamp===store.stamp)return _moduleMapMemo.plan;", replace: "", mustFail: P2 },
  { label: "the campaign's plan runs the checker, which has no module text to read", find: "plan=ModuleMapLayout.plan(bp,{checked:true,spots:store.spots});", replace: "plan=ModuleMapLayout.plan(bp,{spots:store.spots});", mustFail: P2 },
  { label: "an unapproved map is called stale", find: 'if(st.state==="unapproved")return {ok:false,reason:"its map is not approved by its author"};', replace: "", mustFail: P3 },
  { label: "a stale map is taken", find: 'if(st.state!=="approved")return {ok:false,reason:"its map was approved before the module\'s text changed"', replace: 'if(false)return {ok:false,reason:"its map was approved before the module\'s text changed"', mustFail: P3 },
  { label: "a map of an unknown format is read as one the build knows", find: 'if(!moduleMapIsRecord(bp.moduleMap)||bp.moduleMap.v!==ModuleMap.V)return {ok:false,reason:"its map is of a format this build does not know"};', replace: "", mustFail: P3 },
  { label: "an error inside admission is thrown out of Begin", find: '}catch(e){return {ok:false,reason:"its map could not be read ("+((e&&e.message)||e)+")"};}', replace: "}catch(e){throw e;}", mustFail: P3 },
  { label: "a refusal is not said", find: 'if(!admitted.ok){moduleMapSay("this module\'s map is not used: "+admitted.reason+". The campaign plays story-led.");return false;}', replace: "if(!admitted.ok){return false;}", mustFail: P3 },
  { label: "a refused map is installed all the same", find: 'if(!admitted.ok){moduleMapSay("this module\'s map is not used: "+admitted.reason+". The campaign plays story-led.");return false;}', replace: 'if(!admitted.ok){moduleMapSay("this module\'s map is not used: "+admitted.reason+". The campaign plays story-led.");worldState.atlas.module={};return false;}', mustFail: P3 },
  { label: "the seed stays a place of the world beside its copy", find: "delete nodes[r.place.name];node.parent=r.parent;nodes[r.key]=node;moved++;", replace: "node.parent=r.parent;nodes[r.key]=node;moved++;", mustFail: P4 },
  { label: "a place filed inside another does not say what it lies in", find: "delete nodes[r.place.name];node.parent=r.parent;nodes[r.key]=node;moved++;", replace: "delete nodes[r.place.name];nodes[r.key]=node;moved++;", mustFail: P4 },
  { label: "a place the party has stood in is moved", find: "if(!node||node.parent||node.visits>0||nodes[r.key])continue;", replace: "if(!node||node.parent||nodes[r.key])continue;", mustFail: P4 },
  { label: "a place the story already put inside another is moved", find: "if(!node||node.parent||node.visits>0||nodes[r.key])continue;", replace: "if(!node||node.visits>0||nodes[r.key])continue;", mustFail: P4 },
  { label: "the old entry of the place stays among the places of the world", find: "if(memory.locations&&memory.locations[r.place.name]&&!(memory.locations[r.place.name].notes||[]).length&&!(memory.locations[r.place.name].visited||[]).length)delete memory.locations[r.place.name];", replace: "", mustFail: P4 },
  { label: "a start inside a place is left as a place of the world", find: 'if(w&&typeof w.location==="string"&&!w.sublocation){', replace: "if(false){", mustFail: P4 },
  { label: "a name close to a declared one is taken for it", find: "p.name.trim().toLowerCase())!==nm)continue;", replace: "p.name.trim().toLowerCase()).indexOf(nm)<0)continue;", mustFail: P5 },
  { label: "a real place of the world of that name loses to the map", find: "if(nodes&&nodes[p.name]&&!nodes[p.name].parent)return null;", replace: "", mustFail: P5 },
  { label: "the rule answers without a module's map", find: 'if(!store||typeof name!=="string")return null;\n  nm=', replace: 'if(typeof name!=="string")return null;\n  nm=', mustFail: P5 },
  { label: "a record with a wrong stamp passes the load door", find: 'if(ModuleMap.stamp(moduleMapAsBlueprint(store))!==store.stamp)return "the module\'s map no longer matches its own stamp (it was changed after the campaign began)";', replace: "", mustFail: P6 },
  { label: "a record that is set aside is not kept as evidence", find: 'A.moduleJunk={reason:why,door:String(door||"load"),store:A.module};delete A.module;', replace: "delete A.module;", mustFail: P6 },
  { label: "a record that is set aside stays in use", find: 'A.moduleJunk={reason:why,door:String(door||"load"),store:A.module};delete A.module;', replace: 'A.moduleJunk={reason:why,door:String(door||"load"),store:A.module};', mustFail: P6 },
  { label: "setting a record aside is not said", find: 'moduleMapSay("the module\'s map was set aside: "+why+". The campaign plays story-led from here.");', replace: "", mustFail: P6 },
  { label: "a world with no record is given a junk one", find: 'if(!moduleMapIsRecord(A)||!Object.prototype.hasOwnProperty.call(A,"module"))return null;', replace: "if(!moduleMapIsRecord(A))return null;", mustFail: P6 },
  { label: "a record of another format passes", find: "if(store.v!==MODULE_MAP_STORE_V)return", replace: "if(false)return", mustFail: P6 },
  { label: "a kept spot that cannot be read passes", find: 'if(!places[ids[i]]||!Array.isArray(s)||s.length!==2||typeof s[0]!=="number"', replace: 'if(false&&!Array.isArray(s)||false&&s.length!==2||false&&typeof s[0]!=="number"', mustFail: P6 },
  { label: "a way that joins nothing passes", find: "||!places[map.ways[i].from]||!places[map.ways[i].to])return", replace: ")return", mustFail: P6 },
  { label: "a record is read without the public map it belongs to", find: "return (A&&A.knowledge===1&&moduleMapIsRecord(A.module))?A.module:null;", replace: "return (A&&moduleMapIsRecord(A.module))?A.module:null;", mustFail: P7 },
  { label: "the campaign's plan forgets the kept spots", find: "plan=ModuleMapLayout.plan(bp,{checked:true,spots:store.spots});", replace: "plan=ModuleMapLayout.plan(bp,{checked:true});", mustFail: P7 }
];
var layout = [
  { label: "the layout ignores a kept spot", find: "var hit=k0?{at:[k0[0],k0[1]],matched:true,along:true}:T.region.place(", replace: "var hit=false?{at:[k0[0],k0[1]],matched:true,along:true}:T.region.place(", mustFail: P7 },
  { label: "the layout runs the checker on a campaign's copy", find: "var checked=!!(opts&&opts.checked===true),", replace: "var checked=false,", mustFail: P2 }
];
var timeline = [
  { label: "a place inside another named as a place of the world is read as today", find: 'if(m[1]==="LOCATION"&&typeof moduleMapPlaceCanon==="function"&&(mmc=', replace: 'if(false&&m[1]==="LOCATION"&&typeof moduleMapPlaceCanon==="function"&&(mmc=', mustFail: P5 },
  { label: "a place inside another named as a sub-location is read as today", find: 'else if(m[1]==="SUBLOCATION"&&typeof moduleMapPlaceCanon==="function"&&(mmc=', replace: 'else if(false&&m[1]==="SUBLOCATION"&&typeof moduleMapPlaceCanon==="function"&&(mmc=', mustFail: P5 },
  { label: "the party is not taken to the place of the world first", find: "if(c.world!==world){events.push(", replace: "if(false){events.push(", mustFail: P5 },
  { label: "the place is filed under the words of the tag, not the map's name", find: "ev.name=c.sub;sub=c.sub;subSeen=true;", replace: "ev.name=raw;sub=raw;subSeen=true;", mustFail: P5 }
];
var game = [
  { label: "the map is read after the blueprint is consumed", find: 'if(typeof moduleMapAdmit==="function")_moduleMap=moduleMapAdmit(pendingBlueprint);\n    applyBlueprint(pendingBlueprint);', replace: 'applyBlueprint(pendingBlueprint);\n    if(typeof moduleMapAdmit==="function")_moduleMap=moduleMapAdmit(pendingBlueprint);', mustFail: P8 },
  { label: "what lies inside what is not filed at Begin", find: "try{moduleMapFileInside(_moduleMap.store);}", replace: "try{void 0;}", mustFail: P8 },
  { label: "the record is never attached", find: 'if(typeof moduleMapInstall==="function")moduleMapInstall(_moduleMap);', replace: "", mustFail: P8 }
];
var failed = sabotage.prove({ file: "module-map-play.js", command: CMD, only: P, cases: store });
failed += sabotage.prove({ file: "module-map-layout.js", command: CMD, only: P, cases: layout });
failed += sabotage.prove({ file: "identity.js", command: CMD, only: P, cases: timeline });
failed += sabotage.prove({ file: "game.js", command: CMD, only: P, cases: game });
failed += sabotage.prove({ file: "globals.js", command: CMD, only: P, cases: [{ label: "the build ships with admission on", find: "var MODULE_MAP_IN_PLAY=false;", replace: "var MODULE_MAP_IN_PLAY=true;", mustFail: P1 }] });
failed += sabotage.prove({ file: "state.js", command: CMD, only: P, cases: [{ label: "the load door does not check the record", find: 'if(typeof moduleMapHeal==="function"&&moduleMapHeal(worldState,"load"))_mig=true;', replace: "", mustFail: P6 }] });
failed += sabotage.prove({ file: "index.html", command: CMD, only: P, cases: [{ label: "the game does not load the store's file", find: '<script src="module-map-play.js"></script>\n', replace: "", mustFail: P8 }] });
process.exit(failed ? 1 : 0);
