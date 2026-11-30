// dev/sabotage-807-module-map.js — proves the guards of row #807: the sixteen findings the independent review of #806
// left open (audits/AUDIT_2026-11-29_806_review.md). The approval stamp, the checker's limits, the layout that says what
// it cannot do, the draft that never edits an author's row and counts what will be saved, and the Maps tab's typed name,
// vanished controls and arrival view. Each clause plants one fault and runs the test that names it.
//   node dev/sabotage-807-module-map.js
var sabotage = require("./sabotage.js"), chrome = require("./cdp-browser.js").locateChrome();
var N = "FAIL #806 module map ", NCMD = ["node", ["dev/tests-806-module-map.js"]];
var NA = N + "the approval covers where the module starts and the name on the region: change either and it must be given again",
  NB = N + "the map library's limits are the checker's: a place's name, a chamber's name, the chambers of one cave";
var L = "FAIL #806 map layout ", LCMD = ["node", ["dev/tests-806-module-map-layout.js"]];
var L1 = L + "the region: the start in the middle, each stated direction where the text has it, a way with none set beside",
  LA = L + "review: a building's things each get a room, or it is said; a stated room is never moved",
  LB = L + "review: a direction the region could not keep, a way across sheets, and beside whatever order the rows come in",
  LC = L + "review: the keyed cave says every stated join it does not draw, and why an entrance is left out";
var D = "FAIL #806 map draft ", DCMD = ["node", ["dev/tests-806-module-map-draft.js"]];
var DA = D + "review: the request asks for nothing the reader refuses, and a place may be named as a person would write it",
  DB = D + "review: a draft never edits an author's row, and what the author's map cannot take is left out and said",
  DC = D + "review: the proposal counts what will be saved; a new order is said; a draft with no region removes a drafted one";
var B = "FAIL #806 designer maps ", BCMD = ["node", ["dev/tests-806-designer-maps-browser.js"]];
var BA = B + "review (row 807): a click after typing a name lands; an edit takes what no longer applies; on arrival a place inside shows only by a known way";
var STAMP = "return hash(key(bp.moduleMap)+NUL+start+NUL+title);";
var checker = [
  { label: "7: the approval ignores where the module starts", find: STAMP, replace: "return hash(key(bp.moduleMap)+NUL+title);", mustFail: NA },
  { label: "7: the approval ignores the name on the region", find: STAMP, replace: "return hash(key(bp.moduleMap)+NUL+start);", mustFail: NA },
  { label: "7: the bare key approves", find: "var c=check(bp),k=stamp(bp),", replace: "var c=check(bp),k=key(bp.moduleMap),", mustFail: NA },
  { label: "7: with no region named the module's name does not count", find: ':(typeof bp.name==="string"?norm(bp.name):"");', replace: ':"";', mustFail: NA },
  { label: "23: a place's name may be any length", find: "if(p.name.length>PLACE_MAX)bad(", replace: "if(false)bad(", mustFail: NB },
  { label: "23: a chamber's name may be any length", find: "if(has(SITE_KINDS,places[p.inside].kind)&&p.name.length>NAME_MAX)bad(", replace: "if(false)bad(", mustFail: NB },
  { label: "23: every place inside another is held to a chamber's name", find: "if(has(SITE_KINDS,places[p.inside].kind)&&p.name.length>NAME_MAX)bad(", replace: "if(p.name.length>NAME_MAX)bad(", mustFail: NB },
  { label: "25: a cave holds any number of chambers", find: "if(chambers>CHAMBERS_MAX)bad(", replace: "if(false)bad(", mustFail: NB },
  { label: "25: the places inside a cave are not counted as chambers", find: "var chambers=(perPlace[id]||0)+placeOrder.filter(function(x){return places[x].inside===id;}).length;", replace: "var chambers=(perPlace[id]||0);", mustFail: NB }
];
var layout = [
  { label: "8: a thing the layout placed is not turned to find a room", find: "bearingOf[things[z3].id]=FREE[(FREE.indexOf(bearingOf[things[z3].id])+1)%FREE.length];moved3=true;", replace: "moved3=true;", mustFail: LA },
  { label: "8: a room the map states is turned too", find: "if(lost.indexOf(things[z3].name)>=0&&chose[things[z3].id]){", replace: "if(lost.indexOf(things[z3].name)>=0){", mustFail: LA },
  { label: "8: what found no room is not said", find: 'if(lost&&lost.length)notes.push("On the sheet of', replace: 'if(false)notes.push("On the sheet of', mustFail: LA },
  { label: "8: the plan lists where a thing was first put, not where it ended", find: "for(k=0;k<S.byLayout.length;k++)S.byLayout[k].bearing=bearingOf[S.byLayout[k].id];", replace: "", mustFail: LA },
  { label: "10: the things of a chamber vanish without a word", find: 'if(map.things[k].place===id)notes.push("\\""+map.things[k].name+"\\" is in', replace: 'if(false)notes.push("\\""+map.things[k].name+"\\" is in', mustFail: L1 },
  { label: "12: a direction the region could not keep is not said", find: "if(from&&dir&&!hit.along)notes.push(", replace: "if(false)notes.push(", mustFail: LB },
  { label: "13: a thing beside a later row is placed before it", find: 'if(t.near&&nameOf[t.near]!==undefined&&t.near!==t.id)pend.push(t);else give(t,FREE,"the layout");', replace: 'give(t,FREE,"the layout");', mustFail: LB },
  { label: "13: things beside each other in a ring are left without a place", find: 'if(rest.length===pend.length){give(rest.shift(),FREE,"the layout");}', replace: "", mustFail: LB },
  { label: "14: a way across sheets is drawn", find: "if(inner(places[far])!==parent)continue;", replace: "", mustFail: LB },
  { label: "11: a second cave's entrance is called one that joins nothing", find: "notes.push(adj[nodes[q].id].length?", replace: "notes.push(false?", mustFail: LC },
  { label: "11: the joins that are not drawn are not named", find: "if(undrawn.length)notes.push(", replace: "if(false)notes.push(", mustFail: LC },
  { label: "11: a join the first entrance does not reach is not counted as undrawn", find: 'if(!(reach[pairs[q][0]]&&reach[pairs[q][1]]))undrawn.push(by[pairs[q][0]].name+" to "+by[pairs[q][1]].name);', replace: "", mustFail: LC },
  { label: "11: joined chambers with no way in are flattened without a word", find: 'if(pairs.length)notes.push("\\""+places[id].name+"\\" has joined chambers and no entrance that joins one.', replace: 'if(false)notes.push("\\""+places[id].name+"\\" has joined chambers and no entrance that joins one.', mustFail: LC },
  { label: "11: two entrances joined to each other are handed to the library", find: "if(by[a].entrance&&by[b2].entrance){seen[key]=1;undrawn.push(", replace: "if(false){seen[key]=1;undrawn.push(", mustFail: LC }
];
var draft = [
  { label: "18: the request does not say a label is never quoted", find: "Each line that begins with ## is a label saying whose paragraph follows. A label is never quoted, and neither is anything above this heading.", replace: "The text follows.", mustFail: DA },
  { label: "18: an empty place must still be stated", find: " A declared place whose paragraph is empty, or holds nothing you can quote, is left out.", replace: "", mustFail: DA },
  { label: "18: what cannot be quoted sits under the text's heading", find: '    L.push("THE MODULE\'S TEXT");\n    L.push("Each line', replace: '    L.unshift("THE MODULE\'S TEXT");\n    L.push("Each line', mustFail: DA },
  { label: "18: a place must be named to the letter", find: "(locSet[name]?name:(locFold[M.fold(name)]||null));}", replace: "(locSet[name]?name:null);}", mustFail: DA },
  { label: "18: a thing's place is not read as a person would write it", find: "      dt.place=canonLoc(dt.place)||dt.place;\n", replace: "", mustFail: DA },
  { label: "18: a way's ends are not read as a person would write them", find: "      dw.from=canonLoc(dw.from)||dw.from;dw.to=canonLoc(dw.to)||dw.to;\n", replace: "", mustFail: DA },
  { label: "16: the author's join is not the one that stands", find: "    map.things.forEach(function(t){if(authored(t)&&Array.isArray(t.joins))t.joins.forEach(function(jid){joined[pairKey(t.id,jid)]=1;});});", replace: "", mustFail: DB },
  { label: "16: the draft's dedupe edits the author's row", find: "if(authored(t)||!Array.isArray(t.joins))return;", replace: "if(!Array.isArray(t.joins))return;", mustFail: DB },
  { label: "17: a thing past what a sheet holds refuses the draft", find: "if(per[th.place]>M.THINGS_MAX&&fresh.indexOf(th.id)>=0){", replace: "if(false){", mustFail: DB },
  { label: "17: a thing left out is not said", find: 'notes.push("Left out: \\""+th.name+"\\". Its place already holds "+M.THINGS_MAX+" things.");', replace: "", mustFail: DB },
  { label: "17: a way in drafted onto open country refuses the draft", find: "if(authored(t)||M.SITE_KINDS.indexOf(kindOf[t.place])>=0)return;", replace: "return;", mustFail: DB },
  { label: "15: a new order is not said", find: "if(orderWas!==orderNow)notes.push(", replace: "if(false)notes.push(", mustFail: DC },
  { label: "15: a new row is counted as the same", find: "if(!oldBy[r.id])counts.added++;else if(same(oldBy[r.id],r))counts.same++;else counts.changed++;", replace: "counts.same++;", mustFail: DC },
  { label: "25: a draft with no region leaves the drafted one", find: "if(any){R.src=src(DR.quote);map.region=R;}else if(map.region)delete map.region;", replace: "if(any){R.src=src(DR.quote);map.region=R;}", mustFail: DC },
  { label: "25: a removed region is not counted", find: "else if(!map.region&&isObj(was.region))counts.removed++;", replace: "else if(false)counts.removed++;", mustFail: DC }
];
var pane = [
  { label: "19: a name is not committed as it is typed", find: 'if(!a)return;x=a.split("|");edit(x[0],x[1],x.slice(2).join("|"),e.target,true);', replace: "return;", mustFail: BA },
  { label: "19: the head does not follow a typed name", find: "H.dirty();refreshHead();", replace: "H.dirty();", mustFail: BA },
  { label: "19: with no click on its way the pane is never redrawn", find: "if(!live){S.pending=true;window.setTimeout(function(){if(S.pending){S.pending=false;H.rerender();}},250);}", replace: "if(!live){S.pending=true;}", mustFail: BA },
  { label: "20: a place turned to open country keeps its ways in", find: 'if(kind==="place"&&field==="kind"&&!isSite(row))m.things.forEach(function(t){', replace: "if(false)m.things.forEach(function(t){", mustFail: BA },
  { label: "20: a place moved out stays joined to the chambers it left", find: 'if(kind==="place"&&field==="inside")m.things.forEach(function(t){', replace: "if(false)m.things.forEach(function(t){", mustFail: BA },
  { label: "20: what went with an edit is not said", find: 'if(off){H.changed();H.status(off+" thing"', replace: 'if(off){H.changed();String(off+" thing"', mustFail: BA },
  { label: "24: the arrival sheet is never the place the story starts in", find: "know=ModuleMapView.arrival(bp);first=know.visited[0]||plan.start;", replace: "know=ModuleMapView.arrival(bp);first=plan.start;", mustFail: BA }
];
var failed = sabotage.prove({ file: "module-map.js", command: NCMD, only: N, cases: checker });
if (!failed) failed = sabotage.prove({ file: "module-map-layout.js", command: LCMD, only: L, cases: layout });
if (!failed) failed = sabotage.prove({ file: "module-map-draft.js", command: DCMD, only: D, cases: draft });
if (!failed) failed = sabotage.prove({ file: "designer-map.js", skip: !chrome.path, command: BCMD, only: B, cases: pane });
/* finding 24 is the game's own rule now (module-map-view.js), which the Designer's arrival view calls */
if (!failed) failed = sabotage.prove({ file: "module-map-view.js", skip: !chrome.path, command: BCMD, only: B, cases: [
  { label: "24: on arrival an unmarked place inside is shown", find: "if(K.label[id]||K.around[id])return true;", replace: "if(K.label[id]||K.around[id]||K.visited[p.inside])return true;", mustFail: BA },
  { label: "24: a known way does not show the place it leads to", find: "&&wayOn(K,w))return true;}/* a place inside shows by a way the player knows", replace: "&&false)return true;}/* a place inside shows by a way the player knows", mustFail: BA }
] });
process.exit(failed ? 1 : 0);
