// dev/sabotage-828-map-dropdown.js — proves the #828 guards: the full map opens with the focus on the map (never on the
// Mapped places select, whose list a phone drops when it is focused inside a tap), and the list says which sheet the
// party is on. Each clause plants one regression; the named check of the #744 browser suite must fail. Chrome-driven
// (skipped, said, without it).
//   node dev/sabotage-828-map-dropdown.js      (browser driver: dev/cdp-browser.js)
var sabotage = require("./sabotage.js"), verdict = require("./battery-verdict.js"), chrome = require("./cdp-browser.js").locateChrome();
var SUITE = ["node", ["dev/tests-744-map-browser.js"]];
var pane = [
  { label: "the full map names no element for the focus (the select takes it; a phone drops its list)",
    find: "focusId:\"atlas-canvas\",",
    replace: "", mustFail: "#828 the full map opens with the focus on the map" },
  { label: "every sheet in the list is marked as the party's",
    find: "(z.id===A.at?ATLAS_HERE_MARK:\"\")",
    replace: "ATLAS_HERE_MARK", mustFail: "#828 the Mapped places list says which sheet the party is on" },
  { label: "the mark follows the sheet shown, not the sheet the party is on",
    find: "(z.id===A.at?ATLAS_HERE_MARK:\"\")",
    replace: "(z.id===zoneId?ATLAS_HERE_MARK:\"\")", mustFail: "#828 the mark stays on the sheet the party is on while another is shown" },
  { label: "no sheet is marked",
    find: "(z.id===A.at?ATLAS_HERE_MARK:\"\")",
    replace: "\"\"", mustFail: "#828 the Mapped places list says which sheet the party is on" }
];
var shell = [
  { label: "a dialog ignores the element it was told to focus",
    find: "var first=(named&&modal.contains&&modal.contains(named)&&named.focus)?named:modalFocusables(modal)[0];",
    replace: "var first=modalFocusables(modal)[0];", mustFail: "#828 the full map opens with the focus on the map" }
];
var failed = sabotage.prove({ file: "ui-atlas.js", skip: !chrome.path, command: SUITE, cases: pane });
if (!failed) failed = sabotage.prove({ file: "ui-shell.js", skip: !chrome.path, command: SUITE, cases: shell });
if (!chrome.path && !failed) { verdict.reportSkip("sabotage-828-map-dropdown.js", pane.length + shell.length, chrome.why); process.exit(verdict.SKIP_EXIT); }
process.exit(failed ? 1 : 0);
