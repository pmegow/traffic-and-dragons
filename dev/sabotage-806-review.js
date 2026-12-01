// dev/sabotage-806-review.js — proves the guards that came out of the independent review of #806 (2026-11-29,
// audits/AUDIT_2026-11-29_806_review.md): a removed map leaves no link behind, a review fix keeps a renamed location's
// place, a waiting draft is applied onto the map as it is, a map the page cannot read builds no table, rows that go are
// said, a place that never had a location is kept, the layout's words are shown, and a reference that is not text is a
// problem and never a throw. Each clause plants the fault the review found and runs the test that names it.
//   node dev/sabotage-806-review.js
var sabotage = require("./sabotage.js"), chrome = require("./cdp-browser.js").locateChrome();
var B = "FAIL #806 designer maps ", BCMD = ["node", ["dev/tests-806-designer-maps-browser.js"]];
var R1 = B + "review: a removed map leaves no link behind, and a review fix that renames a location keeps its place",
  R2 = B + "review: a waiting draft is applied onto the map as it is now; a map this page cannot read builds no table",
  R3 = B + "review: rows that go with a deleted location are said whatever ran first; a place that never had a location is kept; the layout's words are shown";
var N = "FAIL #806 module map ", NCMD = ["node", ["dev/tests-806-module-map.js"]], N1 = N + "a reference is the id of a row, as text: a list, a number or an object is a problem, never a throw and never an alias";
var D = "FAIL #806 map draft ", DCMD = ["node", ["dev/tests-806-module-map-draft.js"]], D1 = D + "a reply that would make the reader throw is refused in words, and nothing is written";
var pane = [
  { label: "finding 1: a removed map leaves its links on the locations", find: "      for(i=0;i<locs.length;i++)if(locs[i]&&locs[i]._mid)delete locs[i]._mid;\n", replace: "", mustFail: R1 },
  { label: "finding 3: a waiting draft is applied as it was first read", find: "var again=ModuleMapDraft.read(bp,S.proposal.reply,{seed:S.proposal.read.map.seed});S.proposal=null;", replace: "var again=S.proposal.read;S.proposal=null;", mustFail: R2 },
  { label: "finding 4: a map with a hostile id is built into the page", find: "    if(bp.moduleMap!==undefined&&bp.moduleMap!==null&&!shaped(bp.moduleMap))return unreadable(bp);\n", replace: "", mustFail: R2 },
  { label: "finding 4: any text is taken as a row's id", find: 'typeof r.id!=="string"||!ROW_ID.test(r.id))return false;', replace: 'typeof r.id!=="string")return false;', mustFail: R2 },
  { label: "finding 21: a row that is no object is taken as a row", find: '{r=m[lists[i]][j];if(!r||typeof r!=="object"||Array.isArray(r)||typeof r.id!=="string"', replace: '{r=m[lists[i]][j];if(r&&(typeof r!=="object"||Array.isArray(r)||typeof r.id!=="string")', mustFail: R2 },
  { label: "finding 6: a place that never had a location is deleted on loading", find: "      if(!S.linked[p.id])continue;", replace: "", mustFail: R3 },
  { label: "finding 5: rows that went at a save are not counted", find: "S.gone+=gone;return gone;", replace: "return gone;", mustFail: R3 },
  { label: "finding 9: what the layout says is not shown", find: "if(plan.notes.length){h+=\"<div class='map-note' id='map-notes'>\";", replace: "if(false){h+=\"<div class='map-note' id='map-notes'>\";", mustFail: R3 },
  { label: "finding 9: what found no room on a sheet is not shown", find: "if(lost.length)h+=\"<div class='map-note' id='map-lost'>", replace: "if(false)h+=\"<div class='map-note' id='map-lost'>", mustFail: R3 },
  { label: "finding 7: a changed starting location keeps the old picture", find: '+"|"+bp.startingLocation+"|"+bp.startingRegion+"|"+mapStyle();', replace: '+"|"+mapStyle();', mustFail: R3 }
];
var page = [
  { label: "finding 2: a review fix drops a location's link to its place", find: "&&!(_vk in p.item))p.item[_vk]=_old[_vk];", replace: "&&false)p.item[_vk]=_old[_vk];", mustFail: R1 },
  { label: "finding 5: the page does not read how many rows went", find: "  var _mapGone=DesignerMap.gone();", replace: "  var _mapGone=0;", mustFail: R3 }
];
var checker = [
  { label: "finding 22: a list is read as the id inside it (a way)", find: 'a=typeof w.from==="string"?places[w.from]:null;b=typeof w.to==="string"?places[w.to]:null;', replace: "a=places[w.from];b=places[w.to];", mustFail: N1 },
  { label: "finding 22: a list is read as the id inside it (inside)", find: 'if(typeof p.inside!=="string"||!places[p.inside]){bad(', replace: "if(!places[p.inside]){bad(", mustFail: N1 },
  { label: "finding 22: a list is read as the id inside it (a thing's place)", find: 'pl=typeof t.place==="string"?places[t.place]:null;', replace: "pl=places[t.place];", mustFail: N1 },
  { label: "finding 22: a list is read as the id inside it (near)", find: 'else if(typeof t.near!=="string"||(!(things[t.near]', replace: "else if((!(things[t.near]", mustFail: N1 },
  { label: "finding 22: a list is read as the id inside it (leads)", find: 'else if(typeof t.leads!=="string"||!places[t.leads])bad(', replace: "else if(!places[t.leads])bad(", mustFail: N1 }
];
var reader = [
  { label: "finding 22: a reply that breaks the reader throws", find: 'catch(e){return {ok:false,map:null,problems:[{id:null,text:"The draft could not be read: "', replace: 'catch(e){throw e;return {ok:false,map:null,problems:[{id:null,text:"The draft could not be read: "', mustFail: D1 }
];
var failed = sabotage.prove({ file: "module-map.js", command: NCMD, only: N, cases: checker });
if (!failed) failed = sabotage.prove({ file: "module-map-draft.js", command: DCMD, only: D, cases: reader });
if (!failed) failed = sabotage.prove({ file: "designer-map.js", skip: !chrome.path, command: BCMD, only: B, cases: pane });
if (!failed) failed = sabotage.prove({ file: "blueprint-designer.html", skip: !chrome.path, command: BCMD, only: B, cases: page });
process.exit(failed ? 1 : 0);
