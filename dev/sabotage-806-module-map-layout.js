// dev/sabotage-806-module-map-layout.js — proves the guards on the layout of a module's map (#806 steps 2 and 3): where
// each place is set on the region, what is left story-led and said, what each sheet holds, how a thing with no stated
// direction is placed, the keyed cave and what the joins do not reach, and the plan as a pure function of facts and seed.
// Each clause plants one regression in module-map-layout.js and runs its own test.
//   node dev/sabotage-806-module-map-layout.js
var sabotage = require("./sabotage.js");
var P = "FAIL #806 map layout ", CMD = ["node", ["dev/tests-806-module-map-layout.js"]];
var L1 = P + "the region: the start in the middle, each stated direction where the text has it, a way with none set beside",
  L2 = P + "a place of the world with no way back to the start is not set: no spot, no sheet, and it is said",
  L3 = P + "a sheet: its ground, a way at the edge for each way, each thing toward a direction, the places inside it as marks",
  L4 = P + "a direction: stated is kept; unstated takes the least crowded one, beside its near thing; every thing has a place",
  L5 = P + "the same facts and seed give the same plan; the seed is the drawing; laying out writes nothing",
  L6 = P + "a map with a problem, no map, and a place the library refuses are each said; nothing is guessed",
  L7 = P + "the drawings: the region carries each place at its spot under its id; each sheet draws, in the library's own format",
  L8 = P + "the file names the map library, the game's sheet recipe and ModuleMap, and nothing of a campaign; plain ASCII, ES5",
  L9 = P + "a mine whose things are joined is the keyed cave: its entrances, its chambers, each join as one passage, the hub in the middle",
  L10 = P + "what the joins do not reach is routed, never dropped: a spare chamber by direction, an entrance listed and said, the one-mouth cave, a plain building";
var COST = "function cost(d){return (load[d]||0)*2+(exitAt[d]?1:0);}";
var cases = [
  { label: "on the region a way is read from the wrong end", find: "dir=blank(w.bearing)?null:(w.from===other?w.bearing:OPP[w.bearing]);", replace: "dir=blank(w.bearing)?null:w.bearing;", mustFail: L1 },
  { label: "the region takes no landmass from the map", find: "if(!blank(R.landmass))out.landmass=R.landmass;", replace: "", mustFail: L1 },
  { label: "relief is passed as a word, not a level", find: "if(LEVEL[R.relief])out.relief=LEVEL[R.relief];", replace: "if(LEVEL[R.relief])out.relief=R.relief;", mustFail: L1 },
  { label: "a way with no stated direction is drawn as sure", find: "sure:!blank(w.bearing)});", replace: "sure:true});", mustFail: L1 },
  { label: "a place's ground is not asked for on the region", find: "var o={id:id,name:places[id].name,at:spots[id].at};if(places[id].ground)o.ground=places[id].ground;return o;", replace: "var o={id:id,name:places[id].name,at:spots[id].at};return o;", mustFail: L1 },
  { label: "the region is titled with the module's name, not its region's", find: '(typeof bp.startingRegion==="string"&&bp.startingRegion.trim())?bp.startingRegion:(bp.name||"")', replace: '(bp.name||"")', mustFail: L1 },
  { label: "a way with no direction is called a stated one", find: 'best.dir?"a stated direction":"a way with no stated direction: set beside"', replace: '"a stated direction"', mustFail: L1 },
  { label: "a place with no way is set beside the start", find: "    var unset=world.filter(function(id){return !spots[id];});", replace: '    world.forEach(function(id){if(!spots[id])setDown(id,start,null,"beside the start");});\n    var unset=world.filter(function(id){return !spots[id];});', mustFail: L2 },
  { label: "a place that is not set is not said", find: "unset.forEach(function(id){notes.push(", replace: "unset.forEach(function(id){String(", mustFail: L2 },
  { label: "what lies inside a place that is not set gets a sheet", find: 'if(!spots[outermost(id)])return {skipped:"it has no way back to the starting place: story-led"};', replace: "", mustFail: L2 },
  { label: "a way is drawn to a place that is not set", find: "if(inner(places[other])===null&&!spots[other])continue;", replace: "", mustFail: L2 },
  { label: "a start inside another place is not walked out", find: "while(start&&inner(places[start])!==null&&n<=order.length){start=inner(places[start]);n++;}", replace: "", mustFail: L2 },
  { label: "on a sheet a way is read from the wrong end", find: "dir=blank(w.bearing)?null:(w.from===id?w.bearing:OPP[w.bearing]);", replace: "dir=blank(w.bearing)?null:w.bearing;", mustFail: L3 },
  { label: "a place inside is led to as well as drawn", find: "if(inner(places[other])===id)continue;", replace: "", mustFail: L3 },
  { label: "a place inside open country has no way back out", find: 'if(parent!==null)ways.unshift({id:"back-"+id,', replace: 'if(false)ways.unshift({id:"back-"+id,', mustFail: L3 },
  { label: "a chamber of a cave gets a sheet of its own", find: 'if(parent!==null&&isSite(places[parent]))return {skipped:"a chamber of \\""+places[parent].name+"\\": drawn on that sheet"};', replace: "", mustFail: L3 },
  { label: "a settlement with streets is drawn scattered", find: 'if(pl.kind==="settlement"&&pl.form==="streets")return {skipped:', replace: "if(false)return {skipped:", mustFail: L3 },
  { label: "the places inside are not marks on the sheet", find: "if(inner(places[order[k]])!==id)continue;", replace: "continue;", mustFail: L3 },
  { label: "a thing loses its id on the sheet", find: 'feats.push({id:t.id,label:t.name,bearing:b,mode:"observed",source:{turn:k+1}});', replace: 'feats.push({id:"f"+k,label:t.name,bearing:b,mode:"observed",source:{turn:k+1}});', mustFail: L3 },
  { label: "a name that says its ground is not believed", find: 'else if(nk&&nk.draws==="wild"){ground=nk.terrain;S.groundFrom="its name";}', replace: "", mustFail: L3 },
  { label: "the map's own ground is ignored", find: 'if(pl.ground){ground=pl.ground;S.groundFrom="the map";}', replace: "if(false){}", mustFail: L3 },
  { label: "a sheet is not titled with its place", find: "      recipe.params.title=pl.name;\n", replace: "", mustFail: L3 },
  { label: "a way's direction costs a thing nothing", find: COST, replace: "function cost(d){return (load[d]||0)*2;}", mustFail: L4 },
  { label: "a thing joins another on a direction while others are free", find: COST, replace: "function cost(d){return (exitAt[d]?1:0);}", mustFail: L4 },
  { label: "beside is ignored", find: 'if(a){var at=M.BEARINGS.indexOf(a.bearing);b=pick([M.BEARINGS[(at+1)%8],M.BEARINGS[(at+7)%8]]);how="the layout, beside "+a.label;}', replace: "if(false){}", mustFail: L4 },
  { label: "a stated direction is overridden by the layout", find: "t=things[k];b=t.bearing;\n        if(!b){", replace: "t=things[k];b=null;\n        if(!b){", mustFail: L4 },
  { label: "where an inner place lies is not read from its way", find: "if(w.from===id&&w.to===order[k]&&w.bearing)b=w.bearing;", replace: "if(false)b=w.bearing;", mustFail: L4 },
  { label: "the way back out leads the same way as the way in", find: "if(other===parent){back=dir===null?null:dir;continue;}", replace: "if(other===parent){back=dir===null?null:OPP[dir];continue;}", mustFail: L4 },
  { label: "the layout's own choices are not listed", find: "S.byLayout.push({id:t.id,name:t.name,bearing:b,how:how});", replace: "", mustFail: L4 },
  { label: "two runs give different plans", find: "    return {ok:true,start:start,region:region,sheets:sheets,notes:notes};", replace: "    return {ok:true,start:start,region:region,sheets:sheets,notes:notes,at:Math.random()};", mustFail: L5 },
  { label: "laying out writes on the map", find: "    for(i=0;i<order.length;i++)sheets[order[i]]=sheet(order[i]);", replace: "    for(i=0;i<order.length;i++)sheets[order[i]]=sheet(order[i]);map.laid=1;", mustFail: L5 },
  { label: "a sheet's drawing follows the place's name", find: 'arg={id:map.seed+"/"+id,container:null,name:""}', replace: 'arg={id:map.seed+"/"+pl.name,container:null,name:""}', mustFail: L5 },
  { label: "every seed draws the same region", find: 'seed:map.seed+"/region"', replace: 'seed:"fixed/region"', mustFail: L5 },
  { label: "a map with a problem is laid out", find: 'if(!st.check.ok)return {ok:false,why:"The map has problems. Fix them before it is laid out.",problems:st.check.problems};', replace: "", mustFail: L6 },
  { label: "only an approved map is laid out", find: 'if(st.state==="none")return {ok:false,why:"This blueprint has no map.",problems:[]};', replace: 'if(st.state!=="approved")return {ok:false,why:"This blueprint has no map.",problems:[]};', mustFail: L6 },
  { label: "a place that is not drawn is drawn as nothing, without a word", find: 'if(S.skipped)throw new Error("This place is not drawn before play: "+S.skipped+".");', replace: "", mustFail: L6 },
  { label: "a place loses its id on the region", find: "var o={id:id,name:places[id].name,at:spots[id].at};", replace: 'var o={id:"p"+id,name:places[id].name,at:spots[id].at};', mustFail: L7 },
  { label: "the file names the campaign's state", find: "function blank(v){return v===undefined||v===null;}", replace: "function blank(v){return v===undefined||v===null;}var noted=typeof worldState;", mustFail: L8 },
  { label: "a join stated from both ends is two joins", find: "if(!by[b2]||seen[key]||(by[a].entrance&&by[b2].entrance))continue;", replace: "if(!by[b2]||(by[a].entrance&&by[b2].entrance))continue;", mustFail: L9 },
  { label: "the places inside a mine are not its chambers", find: "for(q=0;q<order.length;q++)if(inner(places[order[q]])===id)node(order[q],places[order[q]].name,null,false,null);", replace: "", mustFail: L9 },
  { label: "beside is not passed to the library", find: "K.beside.push([a.id,a.near]);", replace: "", mustFail: L9 },
  { label: "a mine has no headroom", find: "beside:[],spare:2},story=[]", replace: "beside:[],spare:0},story=[]", mustFail: L9 },
  { label: "the one-mouth cave's heading rides along", find: 'var site={kind:"cave",town:{name:null,size:"town"},where:null,keyed:kc.keyed}', replace: 'var site={kind:"cave",town:{name:null,size:"town"},where:null,heading:"N",keyed:kc.keyed}', mustFail: L9 },
  { label: "an entrance's stated direction is dropped", find: "o={id:nodes[q].id,name:nodes[q].name};if(nodes[q].bearing)o.bearing=nodes[q].bearing;", replace: "o={id:nodes[q].id,name:nodes[q].name};", mustFail: L9 },
  { label: "where an entrance leads is lost from the plan", find: "return {id:x.id,to:th&&th.leads&&places[th.leads]?places[th.leads].name:null,bearing:x.bearing};", replace: "return {id:x.id,to:null,bearing:x.bearing};", mustFail: L9 },
  { label: "the sheet's seed follows the mine's name", find: 'S.params={seed:map.seed+"/"+id+"/sheet",width:size,height:size,title:pl.name,site:site};', replace: 'S.params={seed:map.seed+"/"+pl.name+"/sheet",width:size,height:size,title:pl.name,site:site};', mustFail: L9 },
  { label: "a thing no join reaches is dropped", find: 'load[d]=(load[d]||0)+1;story.push({id:nodes[q].id,name:nodes[q].name,bearing:d,mode:"observed"});', replace: "load[d]=(load[d]||0)+1;", mustFail: L10 },
  { label: "an entrance that joins nothing is not said", find: "if(nodes[q].entrance){listed.push(nodes[q].name);notes.push(", replace: "if(nodes[q].entrance){listed.push(nodes[q].name);String(", mustFail: L10 },
  { label: "an entrance that joins nothing is handed to the library", find: "if(reach[nodes[q].id]){(nodes[q].entrance?K.entrances:K.chambers).push(o);continue;}", replace: "if(reach[nodes[q].id]||nodes[q].entrance){(nodes[q].entrance?K.entrances:K.chambers).push(o);continue;}", mustFail: L10 },
  { label: "a cave with no joined entrance is keyed anyway", find: "      if(!first)return null;\n", replace: "      if(!first)first=nodes.length?nodes[0].id:null;if(!first)return null;\n", mustFail: L10 },
  { label: "a loose thing that found no chamber is left without one", find: "kc.story[z2].bearing=FREE[(FREE.indexOf(kc.story[z2].bearing)+1)%FREE.length];", replace: "", mustFail: L10 },
  { label: "a joined building is flattened without a word", find: 'notes.push("\\""+pl.name+"\\" is a building whose rooms are joined.', replace: 'String("\\""+pl.name+"\\" is a building whose rooms are joined.', mustFail: L10 }
];
var failed = sabotage.prove({ file: "module-map-layout.js", command: CMD, only: P, cases: cases });
process.exit(failed ? 1 : 0);
