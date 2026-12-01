// dev/sabotage-806-module-map-reveal.js — proves the guards of step 3 of the game side of a module's map (#806,
// DOC/DESIGN_806_module_maps_in_play.md, section 18): the step before the player's map record's writer (a module handle
// or an exact name in this place only, the link in private provenance, the map's direction, never a wrong position),
// the author's marks filed as records, the records the map settles, and each caller of the writer going through the
// step. Each clause plants one regression and runs its own test.
//   node dev/sabotage-806-module-map-reveal.js
var sabotage = require("./sabotage.js");
var P = "FAIL #806 map reveal ", CMD = ["node", ["dev/tests-806-module-map-reveal.js"]];
var R1 = P + "by handle: the record is filed under the story's name with the map's direction, linked in its private provenance; a second reveal and a rename are the same record",
  R2 = P + "by its exact name, in its own place: a new disclosure, the reader of the narration and a way's far end are linked at the write; a looser name is the story's own thing",
  R3 = P + "a handle that names nothing in this place is dropped and said, and the rest of the turn's disclosures stand; with no module's map a module handle is refused as it always was",
  R4 = P + "the private field cannot be forged: a directive that claims to be a declared thing is cleared, and a link to a thing of another place counts for nothing at the read",
  R5 = P + "the link survives every writer: the turn's commit, the reader of the narration and the direction ask each change a linked record and leave it linked",
  R6 = P + "the author's marks are filed as records by the engine: on arrival, once, with the declared name and the map's direction; nothing is written into the story and no model is called",
  R7 = P + "never a wrong position: a handle reveal under a name the story already placed elsewhere is dropped and said, the thing stays hidden; a record with no direction is taken up",
  R8 = P + "a record that names a declared place of the world takes the direction the region has from where the party stands, so the sheet and the region agree",
  R9 = P + "a thing the module's map places is never owed a direction: the GM's line and the paid ask leave it out, and the story's own things are owed as before",
  R10 = P + "a second name for a linked thing renames its record: revealed as a hut, then read by its declared name out of the narration",
  R13 = P + "one record for one thing: two disclosures of it in one turn file the first; a name another record bears is not taken; a story's record given a declared name elsewhere stays the story's",
  R14 = P + "a place inside another is a thing of its parent, by its name or by the handle of the way in; the same commit run twice files once; a map that cannot be read files the story's own",
  R12 = P + "one step before the one door: every call of the record's writer has the step before it, and with no module's map the step hands back the very array it was given";
var store = [
  // which declared thing: this place only
  { label: "a handle of another place is taken for a thing of this one", find: "D=handle?(T.handle[c.id]||null):", replace: "D=handle?(T.handle[c.id]||c.id):", mustFail: R3 },
  { label: "a module handle is handed to the writer in a place the map does not declare", find: "if(!T){\n      if(handle){nothing(c.id);continue;}", replace: "if(!T){\n      if(false){nothing(c.id);continue;}", mustFail: R3 },
  { label: "a handle that names nothing is dropped without a word", find: "function nothing(id){moduleMapSay(\"the map handle \"+id+\" names nothing in this place; that disclosure was not filed\");}", replace: "function nothing(id){}", mustFail: R3 },
  { label: "a record's handle of another place is filed as a declared thing", find: "if(!handle&&c.id!==\"new\"&&!own){out.push(c);continue;}", replace: "void 0;", mustFail: R3 },
  { label: "the handle test answers yes with no module's map", find: "return !!moduleMapStore()&&typeof id===\"string\"&&MODULE_MAP_HANDLE.test(id);", replace: "return typeof id===\"string\"&&MODULE_MAP_HANDLE.test(id);", mustFail: R3 },
  { label: "a place inside is not a thing of its parent", find: "if(t.inside===placeId)add(t.id,t.name);", replace: "void 0;", mustFail: R14 },
  { label: "the handle of the way in is not the place inside", find: "if(byId[far].inside===placeId)T.handle[t.id]=far;", replace: "if(byId[far].inside===placeId)T.handle[t.id]=t.id;", mustFail: R14 },
  // the link
  { label: "the link is not written", find: "c.proposalKind=\"module:\"+D+(opts.mark?\" mark\":\"\");", replace: "void 0;", mustFail: R1 },
  { label: "an engine-made reveal is not marked as the engine's", find: "(opts.mark?\" mark\":\"\")", replace: "\"\"", mustFail: R6 },
  { label: "an engine-made link is not a link", find: "var MODULE_MAP_LINK=/^module:(m[1-9][0-9]*)( mark)?$/;", replace: "var MODULE_MAP_LINK=/^module:(m[1-9][0-9]*)$/;", mustFail: R6 },
  { label: "a claim to be a declared thing is left on the event", find: ".test(c.proposalKind))c.proposalKind=\"\";", replace: ".test(c.proposalKind))void 0;", mustFail: R4 },
  { label: "a link to a thing of another place counts at the read", find: "if(l&&T.ids[l.id]&&!taken[l.id]){taken[l.id]=true;", replace: "if(l&&!taken[l.id]){taken[l.id]=true;", mustFail: R4 },
  { label: "the links are read once and kept past a change", find: "&&_moduleMapLinkMemo.revision===s.revision)return", replace: ")return", mustFail: R4 },
  { label: "a linked record under a scenery word is not shown", find: "if(l&&T.ids[l.id]&&!taken[l.id]){taken[l.id]=true;", replace: "if(kept[f.id]&&l&&T.ids[l.id]&&!taken[l.id]){taken[l.id]=true;", mustFail: R13 },
  // which record
  { label: "a second name makes a second record", find: "target=rec||own;", replace: "target=own;", mustFail: R10 },
  { label: "a name another record bears is taken by the handle", find: "if((rec&&own&&own.id!==rec.id)||(!rec&&own&&linkOf(own)&&linkOf(own)!==D)){", replace: "if((!rec&&own&&linkOf(own)&&linkOf(own)!==D)){", mustFail: R13 },
  { label: "the record of one declared thing is handed to another", find: "if((rec&&own&&own.id!==rec.id)||(!rec&&own&&linkOf(own)&&linkOf(own)!==D)){", replace: "if((rec&&own&&own.id!==rec.id)){", mustFail: R13 },
  { label: "a second disclosure of one thing in a turn is filed too", find: "if(done[D]!==undefined){", replace: "if(false){", mustFail: R13 },
  { label: "a plain repeat is said", find: "if(done[D]!==fold(c.label))say(", replace: "say(", mustFail: R13 },
  { label: "the same commit run again is taken for a change", find: "c.id=(target===own&&(handle||c.id===\"new\"))?\"new\":target.id;", replace: "c.id=target.id;", mustFail: R14 },
  // the direction, and never a wrong position
  { label: "a new record does not take the map's direction", find: "}else{c.id=\"new\";if(mapB)c.bearing=mapB;}", replace: "}else{c.id=\"new\";}", mustFail: R1 },
  { label: "a record with no direction does not take the map's", find: "if(target.bearing!==\"unknown\")c.bearing=target.bearing;else if(mapB)c.bearing=mapB;", replace: "if(target.bearing!==\"unknown\")c.bearing=target.bearing;", mustFail: R7 },
  { label: "a linked record's direction gives way to what the event states", find: "if(target.bearing!==\"unknown\")c.bearing=target.bearing;else if(mapB)c.bearing=mapB;", replace: "if(target.bearing===\"unknown\"&&mapB)c.bearing=mapB;", mustFail: R1 },
  { label: "a record placed elsewhere is taken up", find: "if(!rec&&target.bearing!==\"unknown\"&&mapB&&target.bearing!==mapB){", replace: "if(false){", mustFail: R7 },
  { label: "a record seen is turned into hearsay", find: "if(target.mode===\"observed\")c.mode=\"observed\";", replace: "void 0;", mustFail: R5 },
  { label: "a thing's direction is not read off its sheet", find: "if(S.features[i].id===id&&MODULE_MAP_BEARINGS[S.features[i].bearing])return S.features[i].bearing;", replace: "void 0;", mustFail: R1 },
  { label: "a chamber joined in a cave is given a direction that is none", find: "&&MODULE_MAP_BEARINGS[S.features[i].bearing])return", replace: ")return", mustFail: R5 },
  { label: "a way's direction is not turned round from its far end", find: "return w.from===placeId?w.bearing:MODULE_MAP_OPP[w.bearing];", replace: "return w.bearing;", mustFail: R2 },
  { label: "a way the text gives no direction has none", find: "if(store.spots[placeId]&&store.spots[far]){b=TnDMaps.geom.bearing(store.spots[placeId],store.spots[far]).name;return MODULE_MAP_BEARINGS[b]?b:null;}", replace: "void 0;", mustFail: R8 },
  // a declared place of the world, named from elsewhere
  { label: "a far place's direction is not the region's", find: "b=TnDMaps.geom.bearing(store.spots[from],store.spots[p.id]).name;return MODULE_MAP_BEARINGS[b]?b:null;", replace: "return null;", mustFail: R8 },
  { label: "from a place inside, the direction is not from the place of the world it lies in", find: "from=chain.length?chain[0].id:null", replace: "from=placeId", mustFail: R8 },
  { label: "the region's direction is not put on the record", find: "    c.bearing=b;\n    if(MODULE_MAP_BEARINGS[stated]&&stated!==b)moduleMapSlipNoted(", replace: "    if(MODULE_MAP_BEARINGS[stated]&&stated!==b)moduleMapSlipNoted(", mustFail: R8 },
  { label: "prose that puts a far declared place elsewhere refuses the narration's discoveries", find: "return !!(P&&moduleMapFarBearing(store,P,f.label));", replace: "return false;", mustFail: R8 },
  { label: "a linked record is owed a direction", find: "if(P&&l&&moduleMapTargets(store,P).ids[l.id])return true;", replace: "void 0;", mustFail: R9 },
  // no module's map, and a map that cannot be read
  { label: "without a module's map the step copies the events", find: "if(!store||!Array.isArray(events)||!events.length)return events;", replace: "if(!Array.isArray(events)||!events.length)return events;", mustFail: R12 },
  { label: "a map that cannot be read hands the handle to the writer", find: "return events.filter(function(x){return !(x&&MODULE_MAP_HANDLE.test(String(x.id)));}).map(moduleMapUnclaimed);", replace: "return events;", mustFail: R14 },
  { label: "a map that cannot be read is not said", find: "moduleMapSay(\"these disclosures could not be read against the module's map (\"+((e&&e.message)||e)+\"); they are filed as the story's own\");", replace: "void 0;", mustFail: R14 },
  // the author's marks
  { label: "the marks are filed every turn", find: "if(!D||!label||have[D]||want[D]||!MODULE_MAP_MARK_MODE[known])return;", replace: "if(!D||!label||want[D]||!MODULE_MAP_MARK_MODE[known])return;", mustFail: R6 },
  { label: "a thing seen on arrival is filed as hearsay", find: "var MODULE_MAP_MARK_MODE={arrival:\"observed\",common:\"reported\"};", replace: "var MODULE_MAP_MARK_MODE={arrival:\"reported\",common:\"reported\"};", mustFail: R6 },
  { label: "a commonly known thing is filed as seen", find: "var MODULE_MAP_MARK_MODE={arrival:\"observed\",common:\"reported\"};", replace: "var MODULE_MAP_MARK_MODE={arrival:\"observed\",common:\"observed\"};", mustFail: R6 },
  { label: "a marked thing is not filed", find: "mark(t.id,t.name,t.known);}/* a thing of another place", replace: "void 0;}/* a thing of another place", mustFail: R6 },
  { label: "a marked way is not filed", find: "if(far&&byId[far])mark(t.id,byId[far].name,t.known);", replace: "void 0;", mustFail: R6 },
  { label: "the Console is not told what the marks gained", find: "atlasKnowledgeNews(s,r.state);\n    if(typeof saveAll", replace: "void 0;\n    if(typeof saveAll", mustFail: R6 },
  { label: "the marks are not saved", find: "atlasKnowledgeNews(s,r.state);\n    if(typeof saveAll===\"function\")saveAll();", replace: "atlasKnowledgeNews(s,r.state);", mustFail: R6 },
  { label: "a run with nothing to file writes and saves", find: "if(!events.length)return placed;", replace: "void 0;", mustFail: R6 },
  { label: "a failure to file the marks is silent", find: "moduleMapSayOnce(\"the author's marks could not be filed: \"", replace: "void (\"the author's marks could not be filed: \"", mustFail: R6 }
];
var knowledge = [
  { label: "the turn's commit goes round the step", find: "(typeof moduleMapStep===\"function\")?moduleMapStep(s,group.container,group.events,{gm:token}):group.events", replace: "group.events", mustFail: R1 },
  { label: "a module handle is refused before the step sees it", find: "atlasKnowledgeModuleHandle(e.id)?{op:e.op,id:\"new\",", replace: "false?{op:e.op,id:\"new\",", mustFail: R1 },
  { label: "the GM is asked to place a thing the module's map places", find: "&&!atlasKnowledgeSettledByModule(shown[i].id))out.push(shown[i]);", replace: ")out.push(shown[i]);", mustFail: R9 },
  { label: "a handle reveal under a scenery word is dropped", find: "||atlasKnowledgeModuleHandle(x.event.id))return true;", replace: ")return true;", mustFail: R13 }
];
var extract = [
  { label: "the reader of the narration goes round the step", find: "(typeof moduleMapStep===\"function\")?moduleMapStep(next,group.container,group.events):group.events", replace: "group.events", mustFail: R2 },
  { label: "prose that contradicts the map refuses the narration's discoveries", find: "&&!atlasKnowledgeSettledByModule(f.id))return refuse(", replace: ")return refuse(", mustFail: R5 }
];
var directions = [
  { label: "the direction ask goes round the step", find: "(typeof moduleMapStep===\"function\")?moduleMapStep(s,g.container,g.events):g.events", replace: "g.events", mustFail: R5 },
  { label: "the paid ask asks about a thing the module's map places", find: "!atlasKnowledgeSettledByModule(f.id)&&!(skip", replace: "!(skip", mustFail: R9 }
];
var game = [
  { label: "a story turn does not file the author's marks", find: "      if(typeof moduleMapMarksSettle===\"function\")moduleMapMarksSettle();", replace: "      void 0;", mustFail: R12 },
  { label: "the opening does not file the author's marks", find: "/* #776: the starting gear too */\n    if(typeof moduleMapMarksSettle===\"function\")moduleMapMarksSettle();", replace: "/* #776: the starting gear too */\n    void 0;", mustFail: R12 }
];
var failed = sabotage.prove({ file: "module-map-play.js", command: CMD, only: P, cases: store });
failed += sabotage.prove({ file: "atlas-knowledge.js", command: CMD, only: P, cases: knowledge });
failed += sabotage.prove({ file: "atlas-knowledge-extract.js", command: CMD, only: P, cases: extract });
failed += sabotage.prove({ file: "atlas-directions.js", command: CMD, only: P, cases: directions });
failed += sabotage.prove({ file: "game.js", command: CMD, only: P, cases: game });
process.exit(failed ? 1 : 0);
