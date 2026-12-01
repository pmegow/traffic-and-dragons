// dev/sabotage-806-module-map-gm.js — proves the guards of step 4 of the game side of a module's map (#806,
// DOC/DESIGN_806_module_maps_in_play.md, sections 5, 6 and 20): what the GM is told of the place the party stands in,
// one handle for one thing, the cap and its cut, the module's rule, the count of the GM's slips and the correction
// note, and the one caller each of the reader of hidden names and of the lines. Each clause plants one regression and
// runs its own test.
//   node dev/sabotage-806-module-map-gm.js
var sabotage = require("./sabotage.js");
var P = "FAIL #806 map gm ", CMD = ["node", ["dev/tests-806-module-map-gm.js"]];
var G1 = P + "the lines of each kind of place: open country, a settlement, a place inside another, a mine with its ways in and its joins, a chamber",
  G2 = P + "one handle for one thing: a record that is a declared thing leaves the GM's list of the player's map and is marked in the module's, under the name the player has; the player's own block and Table Talk keep it and never get the lines",
  G3 = P + "every handle the lines print is one the step takes there, and a reveal by it that states no direction files the direction the lines gave: one function tells the GM and files the record",
  G4 = P + "the cap: items are left out from the end, the cut is said with its count, the lines stay whole, and a record cut from the lines stays in the player's list",
  G5 = P + "the rule and the bytes: with a module's map the GM gets the module's rule in place of one sentence; without one the prompt is today's; the cached half is the same with a map and without",
  G6 = P + "a slip: a direction the GM states against the map files the map's, is counted once the turn's record is installed, and arms one note; unknown, the reader of the narration, an author's mark and a thing of a mine are no slip; a refused turn counts nothing",
  G7 = P + "two notes for one thing, then the Console once, then only the count; the note is one shot, silent in combat, registered, and says what the GM wrote in the GM's own words",
  G8 = P + "hearsay: a declared place of the world told of with another direction than the region's is a slip like any other, and takes the region's direction",
  G9 = P + "a place the map does not declare and a place it does not draw say so; lines that cannot be built are said once and the GM gets today's rule",
  G10 = P + "the load door reads the count of slips on its own: one it cannot read is dropped and said, and the map stays; one it can read is kept",
  G11 = P + "one caller each: the reader that returns every name is called by the lines alone, the lines by the GM's prompt alone, the count by the turn's commit alone; the game loads the file where it loads the store";
var block = [
  { label: "a thing on the player's map is not marked", find: `  else if(mark)s+=" ("+mark+")";`, replace: "", mustFail: G1 },
  { label: "the player's own name for a thing is not said", find: `mark=e.on?((e.known&&moduleMapGmFold(e.known)!==moduleMapGmFold(e.name))?`, replace: `mark=e.on?((false)?`, mustFail: G2 },
  { label: "a place inside is not given the tag that enters it", find: `  if(e.enter)s+=" (a place of its own: enter it with [SUBLOCATION:"+e.name+"]"+(mark?"; "+mark:"")+")";\n  else if(mark)`, replace: `  if(mark)`, mustFail: G1 },
  { label: "a place inside the party has entered is not marked", find: `[SUBLOCATION:"+e.name+"]"+(mark?"; "+mark:"")+")";`, replace: `[SUBLOCATION:"+e.name+"]"+")";`, mustFail: G1 },
  { label: "a thing's direction is left out", find: `  if(e.bearing)s+=", "+e.bearing;`, replace: "", mustFail: G1 },
  { label: "a way in is not said to be one", find: `  if(e.entrance)s+=", a way in"+(e.from?" from "+e.from:"");`, replace: "", mustFail: G1 },
  { label: "a way in does not say where it leads from", find: `", a way in"+(e.from?" from "+e.from:"")`, replace: `", a way in"`, mustFail: G1 },
  { label: "what joins what is left out", find: `  if(e.joins&&e.joins.length)s+=", joined to "+e.joins.join(", ");`, replace: "", mustFail: G1 },
  { label: "the way back out with no row is given a handle's shape", find: `  if(!e.handle)return "the way back out to "+e.name+(e.bearing?", "+e.bearing:"");`, replace: `  if(!e.handle)return "m1 "+e.name+(e.bearing?", "+e.bearing:"");`, mustFail: G9 },
  { label: "a building is given a ground", find: `((p.ground&&!site)?", "+p.ground:"")`, replace: `((p.ground)?", "+p.ground:"")`, mustFail: G1 },
  { label: "a chamber is not said to be one", find: `(p.chamber?", a chamber of "+p.inside:(p.inside?", inside "+p.inside:""))`, replace: `(p.inside?", inside "+p.inside:"")`, mustFail: G1 },
  { label: "a place not drawn does not say so", find: `  if(!p.drawn&&!p.chamber)stand+=`, replace: `  if(false)stand+=`, mustFail: G9 },
  { label: "a place not drawn lists things that have no position", find: `  if(p.drawn||p.chamber){`, replace: `  if(true){`, mustFail: G9 },
  { label: "a mine's ways in are listed with the rest", find: `groups.push({head:"Ways in: ",items:V.things.filter(function(x){return x.entrance;})});`, replace: `groups.push({head:"Ways in: ",items:[]});`, mustFail: G1 },
  { label: "a chamber's things are said to have a position", find: `head:p.chamber?"Here (the map gives these no position): ":(site?"Inside: ":"Here: ")`, replace: `head:(site?"Inside: ":"Here: ")`, mustFail: G1 },
  { label: "a chamber is not told what it is joined to", find: `  if(p.chamber)groups.push({head:"Joined to (things of "`, replace: `  if(false)groups.push({head:"Joined to (things of "`, mustFail: G1 },
  { label: "more than twelve far places are named", find: `items:V.elsewhere.slice(0,MODULE_MAP_ELSEWHERE_MAX),plain:true`, replace: `items:V.elsewhere,plain:true`, mustFail: G4 },
  { label: "the cap is not applied", find: `>MODULE_MAP_BLOCK_CAP){full=true;cut++;continue;}`, replace: `>1e9){full=true;cut++;continue;}`, mustFail: G4 },
  { label: "after the cut a later, shorter item is still printed", find: `      if(full||used+body.length+`, replace: `      if(used+body.length+`, mustFail: G4 },
  { label: "no room is kept for the line that says the cut", find: `+MODULE_MAP_BLOCK_FOOT.length+MODULE_MAP_BLOCK_CUT_ROOM;`, replace: `+MODULE_MAP_BLOCK_FOOT.length-60;`, mustFail: G4 },
  { label: "the cut is not said", find: `  if(cut)body+="(Cut to fit: "`, replace: `  if(false)body+="(Cut to fit: "`, mustFail: G4 },
  { label: "a record cut from the lines is called listed", find: `{full=true;cut++;continue;}`, replace: `{full=true;cut++;if(e.as)out.listed[e.as]=1;continue;}`, mustFail: G4 },
  { label: "no record is called listed", find: `      if(!g.plain&&e.as)out.listed[e.as]=1;`, replace: "", mustFail: G2 },
  { label: "a place the map does not declare gets no line", find: `  if(!V.place){out.block=MODULE_MAP_BLOCK_HEAD+MODULE_MAP_BLOCK_OFF;return out;}`, replace: `  if(!V.place){return out;}`, mustFail: G9 },
  { label: "lines that cannot be built are said at every build", find: `    if(_moduleMapBlockSaid!==why){`, replace: `    if(true){`, mustFail: G9 },
  { label: "the rule comes without the lines' own rule text", find: `    return {block:T.block,rule:MODULE_MAP_RULE,listed:T.listed};`, replace: `    return {block:T.block,rule:"",listed:T.listed};`, mustFail: G5 },
  { label: "the rule lets the GM state another direction", find: `never state another direction for a listed thing or way`, replace: `state what the story needs`, mustFail: G5 },
  { label: "the rule no longer keeps a hidden thing out of the buttons", find: `keep it out of the narration and the buttons until then`, replace: `narrate freely`, mustFail: G5 },
  { label: "the rule no longer says how a far place is disclosed", find: ` A place named under Elsewhere has no handle: when the party is first told of it, disclose it as new under that exact name, reported.`, replace: "", mustFail: G5 },
  { label: "a correction is sent after the map was set aside", find: `  if(typeof moduleMapActive!=="function"||!moduleMapActive())return "";`, replace: "", mustFail: G7 },
  { label: "a slip that cannot be read is put in the note", find: `if(!s||typeof s.label!=="string"||!W[s.wrote]||!W[s.map])continue;`, replace: `if(!s)continue;`, mustFail: G7 },
  { label: "the note of two slips speaks of one", find: `(parts.length>1?"each":"it")`, replace: `"it"`, mustFail: G7 }
];
var store = [
  { label: "the way back out has no direction of the map's", find: `    if(moduleMapParentId(store,placeId)===far)return moduleMapBackBearing(plan,placeId);`, replace: "", mustFail: G3 },
  { label: "a thing shown is not known to be on the player's map", find: `  alias=K.extra.alias[P]||{};for(k in alias)on[alias[k]]=k;`, replace: `  alias=K.extra.alias[P]||{};`, mustFail: G2 },
  { label: "the player's name for a thing is not read", find: `  for(i=0;i<K.know.shown.length;i++)name[K.know.shown[i].id]=K.know.shown[i].name;`, replace: "", mustFail: G2 },
  { label: "a way travelled is not on the player's map", find: `if(K.know.travelled.indexOf(w.id)>=0)x.on=true;`, replace: "", mustFail: G1 },
  { label: "a way into a place inside is listed among the ways out", find: `    if(!far||!byId[far]||byId[far].inside===P)continue;/* a way to a place inside this one is that place's own mark, below */`, replace: `    if(!far||!byId[far])continue;`, mustFail: G3 },
  { label: "the way back out with a row is listed a second time", find: `    if(parent&&far===parent.id)back=true;`, replace: "", mustFail: G1 },
  { label: "a chamber is given a way back out", find: `  if(parent&&!back&&!V.place.chamber)V.ways.push(`, replace: `  if(parent&&!back)V.ways.push(`, mustFail: G1 },
  { label: "the way back out with no row is left out", find: `  if(parent&&!back&&!V.place.chamber)V.ways.push(`, replace: `  if(false)V.ways.push(`, mustFail: G9 },
  { label: "what joins what is told one way round", find: `{join(t.id,t.joins[j]);join(t.joins[j],t.id);}`, replace: `{join(t.id,t.joins[j]);}`, mustFail: G1 },
  { label: "a way in is not known to be one", find: `{entrance:!!t.entrance,from:`, replace: `{entrance:false,from:`, mustFail: G1 },
  { label: "a place inside is not listed", find: `    t=map.places[i];if(t.inside!==P)continue;\n    x=entry(t.id,t.name,{enter:true`, replace: `    t=map.places[i];if(true)continue;\n    x=entry(t.id,t.name,{enter:true`, mustFail: G1 },
  { label: "a place inside the party entered is not on the player's map", find: `if(K.know.visited.indexOf(t.id)>=0)x.on=true;`, replace: "", mustFail: G1 },
  { label: "a chamber is not told its neighbours", find: `t.joins.indexOf(P)>=0)V.joined.push(t.name);}`, replace: `t.joins.indexOf(P)>=0)void 0;}`, mustFail: G1 },
  { label: "a way out of this place is named again under Elsewhere", find: `      if(P===W&&moduleMapJoined(map,W,t.id))continue;/* a way out of this very place: listed among the ways */`, replace: "", mustFail: G1 },
  { label: "from a place inside, its parent's neighbours are left out of Elsewhere", find: `      if(P===W&&moduleMapJoined(map,W,t.id))continue;`, replace: `      if(moduleMapJoined(map,W,t.id))continue;`, mustFail: G1 },
  { label: "the place the party is in is named under Elsewhere", find: `if(t.id===W||!store.spots[t.id])continue;`, replace: `if(!store.spots[t.id])continue;`, mustFail: G1 },
  { label: "the far places are in the map's order, not nearest first", find: `    list.sort(function(a,b){return a.d-b.d||a.i-b.i;});`, replace: "", mustFail: G1 },
  { label: "a slip by the handle is not noticed", find: `    if(mapB&&MODULE_MAP_BEARINGS[stated]&&stated!==mapB)moduleMapSlipNoted(`, replace: `    if(false)moduleMapSlipNoted(`, mustFail: G6 },
  { label: "stating no direction is a slip", find: `    if(mapB&&MODULE_MAP_BEARINGS[stated]&&stated!==mapB)moduleMapSlipNoted(`, replace: `    if(mapB&&stated!==mapB)moduleMapSlipNoted(`, mustFail: G6 },
  { label: "stating the map's own direction is a slip", find: `    if(mapB&&MODULE_MAP_BEARINGS[stated]&&stated!==mapB)moduleMapSlipNoted(`, replace: `    if(mapB&&MODULE_MAP_BEARINGS[stated])moduleMapSlipNoted(`, mustFail: G6 },
  { label: "the slip is noted with the direction filed, not the one stated", find: `stated=c.bearing;`, replace: `stated="unknown";`, mustFail: G6 },
  { label: "hearsay that puts a declared place elsewhere is not noticed", find: `      if(b&&MODULE_MAP_BEARINGS[stated]&&stated!==b)moduleMapSlipNoted(`, replace: `      if(false)moduleMapSlipNoted(`, mustFail: G8 },
  { label: "hearsay that states no direction is a slip", find: `      if(b&&MODULE_MAP_BEARINGS[stated]&&stated!==b)moduleMapSlipNoted(`, replace: `      if(b&&stated!==b)moduleMapSlipNoted(`, mustFail: G8 },
  { label: "a step with no commit token keeps a slip", find: `  if(typeof token!=="string"||!token)return;/* only the turn's own commit has a token`, replace: `  /* only the turn's own commit has a token`, mustFail: G6 },
  { label: "a refused turn's slip is counted by the next turn", find: `  if(!store||q.token!==token||!q.list.length)return carry;`, replace: `  if(!store||!q.list.length)return carry;`, mustFail: G6 },
  { label: "one place named twice in a turn is counted twice", find: `      s=q.list[i];if(seen[s.id])continue;seen[s.id]=1;`, replace: `      s=q.list[i];`, mustFail: G8 },
  { label: "a third slip of one thing still arms a note", find: `      if(n<=MODULE_MAP_SLIP_NOTES)carry.push(`, replace: `      if(true)carry.push(`, mustFail: G7 },
  { label: "the Console repeats that the GM keeps slipping", find: `      else if(n===MODULE_MAP_SLIP_NOTES+1)moduleMapSay(`, replace: `      else if(n>MODULE_MAP_SLIP_NOTES)moduleMapSay(`, mustFail: G7 },
  { label: "the slip is not counted in the record", find: `+1;store.slips[s.id]=n;`, replace: `+1;`, mustFail: G6 },
  { label: "a note that waited is lost when another slip arrives", find: `slips:old.concat(carry).slice(-MODULE_MAP_SLIP_PING_MAX)`, replace: `slips:carry.slice(-MODULE_MAP_SLIP_PING_MAX)`, mustFail: G7 },
  { label: "one label is corrected twice in one note", find: `worldState.mapSlipPing.slips.filter(function(o){return !carry.some(function(c){return c.label===o.label;});})`, replace: `worldState.mapSlipPing.slips`, mustFail: G7 },
  { label: "a note carries more than four corrections", find: `slips:old.concat(carry).slice(-MODULE_MAP_SLIP_PING_MAX)`, replace: `slips:old.concat(carry)`, mustFail: G7 },
  { label: "a count that cannot be read is kept", find: `&&!moduleMapSlipsReadable(A.module)){delete A.module.slips;`, replace: `&&false){delete A.module.slips;`, mustFail: G10 },
  { label: "a dropped count is not said", find: `moduleMapSay("the module's map kept a count of corrections that could not be read; the count starts again");`, replace: "", mustFail: G10 },
  { label: "a count that is a list is read as a count", find: `  if(!moduleMapIsRecord(store.slips))return false;`, replace: `  if(typeof store.slips==="string")return false;`, mustFail: G10 },
  { label: "a count for an id the map does not have is kept", find: `if(!ok[ks[i]]||v<1||Math.floor(v)!==v)return false;}`, replace: `if(v<1||Math.floor(v)!==v)return false;}`, mustFail: G10 },
  { label: "a count of none is kept", find: `if(!ok[ks[i]]||v<1||Math.floor(v)!==v)return false;}`, replace: `if(!ok[ks[i]]||Math.floor(v)!==v)return false;}`, mustFail: G10 },
  { label: "a count that is no whole number is kept", find: `if(!ok[ks[i]]||v<1||Math.floor(v)!==v)return false;}`, replace: `if(!ok[ks[i]]||v<1)return false;}`, mustFail: G10 }
];
var knowledge = [
  { label: "the GM's list of the player's map keeps the module's things", find: `  return atlasKnowledgePlayerBlock(mm?mm.listed:undefined)+(mm?mm.block:"")+`, replace: `  return atlasKnowledgePlayerBlock()+(mm?mm.block:"")+`, mustFail: G2 },
  { label: "the lines are not in the GM's prompt", find: `  return atlasKnowledgePlayerBlock(mm?mm.listed:undefined)+(mm?mm.block:"")+`, replace: `  return atlasKnowledgePlayerBlock(mm?mm.listed:undefined)+`, mustFail: G5 },
  { label: "the module's rule does not replace the story-led sentence", find: `    (mm?mm.rule:"PUBLIC MAP DISCLOSURES:`, replace: `    (false?mm.rule:"PUBLIC MAP DISCLOSURES:`, mustFail: G5 },
  { label: "the player's list says nothing was disclosed where the module's things were", find: `out+=p.ofModule?"Everything on the player's map here is listed under MODULE MAP below.\\n":`, replace: `out+=false?"Everything on the player's map here is listed under MODULE MAP below.\\n":`, mustFail: G2 },
  { label: "the turn's commit does not say it is the GM's", find: `moduleMapStep(s,group.container,group.events,{gm:token}):group.events`, replace: `moduleMapStep(s,group.container,group.events):group.events`, mustFail: G6 },
  { label: "the count is never filed", find: `    if(typeof moduleMapSlipsFile==="function")moduleMapSlipsFile(token);`, replace: "", mustFail: G6 }
];
var api = [
  { label: "the correction fires every turn", find: `  delete worldState.mapSlipPing;\n`, replace: "", mustFail: G7 },
  { label: "the correction fires in a fight", find: `  if(worldState.combat)return"";/* silent in combat - the latch waits */\n  delete worldState.mapSlipPing;`, replace: `  delete worldState.mapSlipPing;`, mustFail: G7 },
  { label: "the correction is not in the registry of notes", find: `,0,buildNameSlipNote,buildMapSlipNote);`, replace: `,0,buildNameSlipNote);`, mustFail: G7 },
  { label: "the latch is not restored when a provider call dies", find: `"mapSlipPing",/* #806 */`, replace: "", mustFail: G7 },
  { label: "another file calls the reader of hidden names", find: `  return (typeof moduleMapSlipNoteText==="function")?moduleMapSlipNoteText(p):"";\n}`, replace: `  return (typeof moduleMapSlipNoteText==="function")?moduleMapSlipNoteText(p):"";\n}\nfunction leak806(){return moduleMapGmView();}`, mustFail: G11 },
  { label: "another file calls the lines", find: `  return (typeof moduleMapSlipNoteText==="function")?moduleMapSlipNoteText(p):"";\n}`, replace: `  return (typeof moduleMapSlipNoteText==="function")?moduleMapSlipNoteText(p):"";\n}\nfunction leak806(){return moduleMapGmLines();}`, mustFail: G11 }
];
var page = [{ label: "the game does not load the file", find: `<script src="module-map-block.js"></script>`, replace: "", mustFail: G11 }];
var shell = [{ label: "the offline shell lacks the file", find: `  "/module-map-block.js",`, replace: "", mustFail: G11 }];
var failed = sabotage.prove({ file: "module-map-block.js", command: CMD, only: P, cases: block });
failed += sabotage.prove({ file: "module-map-play.js", command: CMD, only: P, cases: store });
failed += sabotage.prove({ file: "atlas-knowledge.js", command: CMD, only: P, cases: knowledge });
failed += sabotage.prove({ file: "api.js", command: CMD, only: P, cases: api });
failed += sabotage.prove({ file: "index.html", command: CMD, only: P, cases: page });
failed += sabotage.prove({ file: "sw.js", command: CMD, only: P, cases: shell });
process.exit(failed ? 1 : 0);
