// dev/sabotage-825-designer-map-text.js — proves the guards on THE NAMES ON A DRAWING ARE PART OF THE DRAWING (#825): no
// name on the Designer's region or on a place's sheet can be selected, and the page's own words beside the map still
// can. Each clause plants one regression and runs ITS OWN test in headless Chrome.
//   node dev/sabotage-825-designer-map-text.js
// Every clause drives Chrome through dev/cdp-browser.js; a machine without it skips them out loud.
var sabotage = require("./sabotage.js"), verdict = require("./battery-verdict.js"), chrome = require("./cdp-browser.js").locateChrome();
var P = "FAIL #825 map text ", CMD = ["node", ["dev/tests-825-designer-map-text-browser.js"]];
var REGION = P + "the region: its names are drawn as text, and selecting the whole drawing holds none of them",
  SHEET = P + "a place's sheet: its title and its exits' names cannot be selected either",
  FACTS = P + "the facts beside the map can still be selected: only the drawing is closed to it";
var page = [
  { label: "the names on the region can be selected", find: ".map-svg,.map-svg svg,.map-svg svg text{-webkit-user-select:none;user-select:none;}", replace: "", mustFail: REGION },
  { label: "the names on a place's sheet can be selected", find: ".map-svg,.map-svg svg,.map-svg svg text{-webkit-user-select:none;user-select:none;}", replace: ".map-svg{}", mustFail: SHEET },
  { label: "nothing of the Maps tab can be selected", find: ".map-svg,.map-svg svg,.map-svg svg text{-webkit-user-select:none;user-select:none;}", replace: "#map-pane,.map-svg,.map-svg svg,.map-svg svg text{-webkit-user-select:none;user-select:none;}", mustFail: FACTS }
];
var failed = sabotage.prove({ file: "blueprint-designer.html", skip: !chrome.path, command: CMD, only: P, cases: page });
if (!chrome.path && !failed) { verdict.reportSkip("sabotage-825-designer-map-text.js", page.length, chrome.why); process.exit(verdict.SKIP_EXIT); }
process.exit(failed ? 1 : 0);
