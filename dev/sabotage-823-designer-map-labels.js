// dev/sabotage-823-designer-map-labels.js — proves the guards on EVERY FIELD OF THE MAP'S FACTS WEARS ITS NAME (#823): a
// field shows its name, above it, in the words its own label carries; the name is drawn and is not read twice; the field
// stays one line tall; and nothing runs out of its row on a narrow page. Each clause plants one regression and runs ITS
// OWN test in headless Chrome.
//   node dev/sabotage-823-designer-map-labels.js
// Every clause drives Chrome through dev/cdp-browser.js; a machine without it skips them out loud.
var sabotage = require("./sabotage.js"), verdict = require("./battery-verdict.js"), chrome = require("./cdp-browser.js").locateChrome();
var P = "FAIL #823 map labels ", CMD = ["node", ["dev/tests-823-designer-map-labels-browser.js"]];
var WEARS = P + "every field of the facts wears its name above it",
  WORDS = P + "a thing of a mine, a way and a place each name what the owner could not tell apart",
  READER = P + "a name is not read twice by a screen reader, and a labelled field still writes the map",
  NARROW = P + "on a narrow page no field or name runs out of its row";
var pane = [
  { label: "a dropdown shows no name", find: 'return labelled(title||field,"<select data-mset=\'"+kind+"|"+id+"|"+field+"\' title=\'"+esc(title||field)+"\' aria-label=\'"+esc(title||field)+"\'>"+options(list,value,none,says)+"</select>");}', replace: 'return "<select data-mset=\'"+kind+"|"+id+"|"+field+"\' title=\'"+esc(title||field)+"\' aria-label=\'"+esc(title||field)+"\'>"+options(list,value,none,says)+"</select>";}', mustFail: WEARS },
  { label: "the name drawn is empty", find: "aria-hidden='true'>\"+esc(says)+\"</span>\"+field", replace: "aria-hidden='true'></span>\"+field", mustFail: WEARS },
  { label: "the way's direction is named as any direction", find: '"no direction: the layout chooses",null,"direction from here")', replace: '"no direction: the layout chooses",null,"direction")', mustFail: WORDS },
  { label: "the entrance's place is not named", find: '"opens onto: not stated",null,"opens onto")', replace: '"opens onto: not stated",null,"leads")', mustFail: WORDS },
  { label: "a screen reader reads the name twice", find: "<span class='map-fl' aria-hidden='true'>", replace: "<span class='map-fl'>", mustFail: READER }
];
var page = [
  { label: "the name sits beside its field", find: ".map-f{display:flex;flex-direction:column;gap:2px;", replace: ".map-f{display:flex;gap:2px;", mustFail: WEARS },
  { label: "the name is not drawn", find: ".map-fl{font-size:11px;", replace: ".map-fl{display:none;font-size:11px;", mustFail: WEARS },
  { label: "a thing's name box is a tall empty box", find: ".map-f>select,.map-f>input.map-name{width:100%;min-width:0;flex:0 0 auto;}", replace: ".map-f>select,.map-f>input.map-name{width:100%;min-width:0;}", mustFail: WEARS },
  { label: "a field runs out of its row on a narrow page", find: "flex:0 1 auto;min-width:0;max-width:100%;}.map-f.wide", replace: "flex:0 0 auto;min-width:460px;}.map-f.wide", mustFail: NARROW }
];
var failed = sabotage.prove({ file: "designer-map.js", skip: !chrome.path, command: CMD, only: P, cases: pane });
if (!failed) failed = sabotage.prove({ file: "blueprint-designer.html", skip: !chrome.path, command: CMD, only: P, cases: page });
if (!chrome.path && !failed) { verdict.reportSkip("sabotage-823-designer-map-labels.js", pane.length + page.length, chrome.why); process.exit(verdict.SKIP_EXIT); }
process.exit(failed ? 1 : 0);
