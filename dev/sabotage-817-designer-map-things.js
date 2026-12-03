// dev/sabotage-817-designer-map-things.js — proves the guards on THE THING PANES of the Designer's Maps tab (#817): each
// thing of a place stands in its own framed pane under the place, with a bar that names it and says what it is; the bar
// folds the pane and opens it, by a click and by the keyboard; folding is view state; a folded pane still carries its
// finding's count, and a finding or a double-click on the drawing opens it at its row.
// Each clause plants one regression and runs ITS OWN test of the Maps tab's browser suite in headless Chrome.
//   node dev/sabotage-817-designer-map-things.js
// Every clause drives Chrome through dev/cdp-browser.js; a machine without it skips them out loud.
var sabotage = require("./sabotage.js"), verdict = require("./battery-verdict.js"), chrome = require("./cdp-browser.js").locateChrome();
var P = "FAIL #806 designer maps ", CMD = ["node", ["dev/tests-806-designer-maps-browser.js"]];
var PANE = P + "each thing of a place stands in its own pane under the place: a bar with its name and what it is, a frame, and its own rows",
  FOLD = P + "a thing's bar folds its pane and opens it again, by a click and by the keyboard; folding changes no fact and reaches no file; a typed name shows on the bar",
  FIND = P + "a folded pane still says what is wrong with its thing; a finding of the checker, and a double-click on the drawing, open it at its row";
var code = [
  { label: "the bar does not name its thing", find: "<span class='map-thtri'>\"+(shut?\"&#9656;\":\"&#9662;\")+\"</span> <b>\"+esc(t.name)+\"</b>", replace: "<span class='map-thtri'>\"+(shut?\"&#9656;\":\"&#9662;\")+\"</span> <b></b>", mustFail: PANE },
  { label: "the bar says nothing of its thing", find: "<span class='map-sum'>\"+esc(sum.join(\", \"))+\"</span>\"\n", replace: "<span class='map-sum'></span>\"\n", mustFail: PANE },
  { label: "a way in is not said", find: '    if(t.entrance===true)sum.push("a way in"+(to?" from "+to.name:""));\n', replace: "", mustFail: PANE },
  { label: "where a way in comes from is not said", find: 'sum.push("a way in"+(to?" from "+to.name:""));', replace: 'sum.push("a way in");', mustFail: PANE },
  { label: "a thing's direction is not said", find: "    if(!blank(t.bearing))sum.push(t.bearing);\n", replace: "", mustFail: PANE },
  { label: "a thing's joins are not counted", find: '    if(Array.isArray(t.joins)&&t.joins.length)sum.push("joins "+t.joins.length);\n', replace: "", mustFail: PANE },
  { label: "what the player knows of a thing is not said", find: "    if(!blank(t.known))sum.push(KNOWN_SAYS[t.known]||t.known);\n", replace: "", mustFail: PANE },
  { label: "every pane starts folded", find: "var shut=S.shut[t.id]===true,", replace: "var shut=S.shut[t.id]!==false,", mustFail: PANE },
  { label: "the keyboard cannot reach a thing's bar", find: "data-mop='foldthing' data-id='\"+t.id+\"' role='button' tabindex='0'", replace: "data-mop='foldthing' data-id='\"+t.id+\"' role='button'", mustFail: PANE },
  { label: "a folded pane still shows its rows", find: '    if(shut)return head+"</div>";\n', replace: "", mustFail: FOLD },
  { label: "a thing's bar folds nothing", find: '    if(op==="foldthing"){if(S.shut[id])delete S.shut[id];else if(byId(m.things,id))S.shut[id]=true;H.rerender();return;}', replace: '    if(op==="foldthing"){return;}', mustFail: FOLD },
  { label: "a folded pane cannot be opened again", find: "if(S.shut[id])delete S.shut[id];else if(byId(m.things,id))S.shut[id]=true;", replace: "if(byId(m.things,id))S.shut[id]=true;", mustFail: FOLD },
  { label: "a bar that names no thing folds one", find: "else if(byId(m.things,id))S.shut[id]=true;", replace: "else S.shut[id]=true;", mustFail: FIND },
  { label: "Enter and Space do not press a thing's bar", find: '||e.target.classList.contains("map-th"))?e.target:null;', replace: ")?e.target:null;", mustFail: FOLD },
  { label: "the bar lags behind a typed name", find: "if(bar)bar.textContent=e.target.value;", replace: "", mustFail: FOLD },
  { label: "another blueprint keeps the last one's folded panes", find: 'S.look=null;S.shut={};}', replace: "S.look=null;}", mustFail: FOLD },
  { label: "a folded pane hides its finding", find: "bad=check?findings(check.problems,t.id).length:0,warn=check?findings(check.warnings,t.id).length:0,", replace: "bad=0,warn=0,", mustFail: FIND },
  { label: "a finding leaves its thing's pane folded", find: "if(t)delete S.shut[t.id];/* #817: a finding", replace: "/* #817: a finding", mustFail: FIND },
  { label: "a double-click leaves the thing's pane folded", find: "S.open[t.place]=true;delete S.shut[t.id];H.rerender();", replace: "S.open[t.place]=true;H.rerender();", mustFail: FIND }
];
var style = [
  { label: "a pane has no frame", find: ".map-thing{margin-top:10px;border:1px solid var(--brd2);border-radius:var(--r);}", replace: ".map-thing{margin-top:10px;}", mustFail: PANE },
  { label: "the panes stand against one another", find: ".map-thing{margin-top:10px;border:1px solid var(--brd2);border-radius:var(--r);}", replace: ".map-thing{border:1px solid var(--brd2);border-radius:var(--r);}", mustFail: PANE }
];
var failed = sabotage.prove({ file: "designer-map.js", skip: !chrome.path, command: CMD, only: P, cases: code });
if (!failed) failed = sabotage.prove({ file: "blueprint-designer.html", skip: !chrome.path, command: CMD, only: P, cases: style });
if (!chrome.path && !failed) { verdict.reportSkip("sabotage-817-designer-map-things.js", code.length + style.length, chrome.why); process.exit(verdict.SKIP_EXIT); }
process.exit(failed ? 1 : 0);
