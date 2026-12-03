// dev/sabotage-814-designer-map-open.js — proves the guards on A DOUBLE-CLICK THAT OPENS WHAT IS UNDER THE POINTER in the
// Designer's Maps tab (#814): a place of the region shows its sheet and opens its section, by its mark or its name,
// zoomed or not; a chamber opens its section and keeps the drawing; an entrance goes where it leads; a thing shows its
// row; the player's view opens only what it shows; a narrow page keeps the map; empty ground zooms as before.
// Each clause plants one regression and runs ITS OWN test of the Maps tab's browser suite in headless Chrome, the
// double-clicks sent as real mouse input.
//   node dev/sabotage-814-designer-map-open.js
// Every clause drives Chrome through dev/cdp-browser.js; a machine without it skips them out loud.
var sabotage = require("./sabotage.js"), verdict = require("./battery-verdict.js"), chrome = require("./cdp-browser.js").locateChrome();
var P = "FAIL #806 designer maps ", CMD = ["node", ["dev/tests-806-designer-maps-browser.js"]];
var REGION = P + "the desktop: a double-click on a place of the region shows its sheet and opens its section, by its mark or by its name, zoomed or not; on empty ground it zooms",
  SHEET = P + "a double-click on a place's sheet: a chamber opens its section and keeps the drawing, an entrance goes where it leads, a thing shows its row; the player's view opens only what it shows; a narrow page keeps the map";
var cases = [
  { label: "a double-click opens nothing", find: "e.preventDefault();if(lookOpen(e))return;lookZoom(", replace: "e.preventDefault();lookZoom(", mustFail: REGION },
  { label: "a double-click on a place opens it and zooms as well", find: "e.preventDefault();if(lookOpen(e))return;lookZoom(", replace: "e.preventDefault();lookOpen(e);lookZoom(", mustFail: REGION },
  { label: "the drawing's things are not kept for the double-click", find: "S.cache={key:key,html:h,hits:hits,drawable:drawable};", replace: "S.cache={key:key,html:h,hits:[],drawable:drawable};", mustFail: REGION },
  { label: "the mark has no reach", find: "var HIT_PX=26;", replace: "var HIT_PX=0;", mustFail: REGION },
  { label: "the mark reaches across the sheet, so empty ground opens a place", find: "var HIT_PX=26;", replace: "var HIT_PX=2600;", mustFail: REGION },
  { label: "a double-click on a name is not read", find: 'name=txt?ModuleMap.fold(txt.textContent):null;', replace: "name=null;", mustFail: REGION },
  { label: "the point is read as if the drawing were not zoomed (across)", find: "x=vb[0]+(e.clientX-r.left)/r.width*vb[2];", replace: "x=(e.clientX-r.left)/r.width*vb[2];", mustFail: REGION },
  { label: "the point is read as if the drawing were not zoomed (down)", find: "y=vb[1]+(e.clientY-r.top)/r.height*vb[3];", replace: "y=(e.clientY-r.top)/r.height*vb[3];", mustFail: REGION },
  { label: "the first thing in reach is taken, not the nearest", find: "(!named&&d<=HIT_PX*per&&(!best||d<bd))", replace: "(!named&&d<=HIT_PX*per&&!best)", mustFail: SHEET },
  { label: "the place's sheet is not shown", find: "      if(S.cache.drawable[p.id])S.active=p.id;", replace: "      ", mustFail: REGION },
  { label: "the place's section is not expanded", find: "      S.open[p.id]=true;H.rerender();\n", replace: "      H.rerender();\n", mustFail: REGION },
  { label: "the place's section is not brought into view", find: '    if(el&&el.offsetParent!==null&&el.scrollIntoView)el.scrollIntoView({block:"center"});\n    return true;', replace: "    return true;", mustFail: REGION },
  { label: "a chamber takes the drawing away", find: "      if(S.cache.drawable[p.id])S.active=p.id;", replace: "      S.active=p.id;", mustFail: SHEET },
  { label: "no place counts as having a sheet of its own", find: "if(plan.sheets[p.id]&&!plan.sheets[p.id].skipped)drawable[p.id]=true;", replace: "", mustFail: REGION },
  { label: "a way's own label, \"to …\", is not read as the way", find: "||ModuleMap.fold(hits[i].name)===toName);", replace: ");", mustFail: SHEET },
  { label: "a way out of a place opens nothing", find: "if(w&&here)p=byId(m.places,w.from===here?w.to:w.from);", replace: "", mustFail: SHEET },
  { label: "a way opens the place the party is already in", find: "if(w&&here)p=byId(m.places,w.from===here?w.to:w.from);", replace: "if(w&&here)p=byId(m.places,w.from);", mustFail: SHEET },
  { label: "an entrance leads nowhere", find: "if(t&&t.leads)p=byId(m.places,t.leads);", replace: "", mustFail: SHEET },
  { label: "a thing's row is not shown", find: '      el=document.querySelector("#map-pane [data-row=\'"+t.id+"\']");\n', replace: "", mustFail: SHEET },
  { label: "a thing's place is not expanded for its row", find: "      S.open[t.place]=true;delete S.shut[t.id];H.rerender();\n", replace: "      delete S.shut[t.id];H.rerender();\n", mustFail: SHEET },
  { label: "the player's view opens a place it does not show", find: "      hits=hitsOf(sdoc||rdoc);", replace: '      hits=hitsOf(sdoc||ModuleMapLayout.draw(plan,"region"));', mustFail: SHEET },
  { label: "on a narrow page a thing swallows the double-click", find: "      if(!t||narrow())return false;", replace: "      if(!t)return false;", mustFail: SHEET }
];
var failed = sabotage.prove({ file: "designer-map.js", skip: !chrome.path, command: CMD, only: P, cases: cases });
if (!chrome.path && !failed) { verdict.reportSkip("sabotage-814-designer-map-open.js", cases.length, chrome.why); process.exit(verdict.SKIP_EXIT); }
process.exit(failed ? 1 : 0);
