// dev/sabotage-829-designer-held-facts.js — proves the guards on THE DESIGNER'S HELD FACTS (#829): under each arc, the
// rows of a fact held until that arc opens and what a look finds until then; the two texts are written onto the arc's own
// list through the page's one field boundary; an empty row is refused at Save; removing takes that row alone and the last
// one leaves no field.
// Each clause plants one regression and runs ITS OWN test of the browser suite in headless Chrome.
//   node dev/sabotage-829-designer-held-facts.js
// Every clause drives Chrome through dev/cdp-browser.js; a machine without it skips them out loud.
var sabotage = require("./sabotage.js"), verdict = require("./battery-verdict.js"), chrome = require("./cdp-browser.js").locateChrome();
var P = "FAIL #829 designer held facts ", CMD = ["node", ["dev/tests-829-designer-held-facts-browser.js"]];
var NONE = P + "an arc that holds nothing shows the heading and the button to hold a fact, and its file has no held-facts field",
  SHOWN = P + "a blueprint that holds a fact shows it in its two fields, with the note that the player reads the second",
  HOLD = P + "holding a fact: the button adds a row, typing writes the two texts onto the arc, and the blueprint still saves",
  REMOVE = P + "removing a held fact takes that row alone, and the last one leaves no field",
  FIX = P + "a review fix that rewrites an arc keeps the held facts the author wrote, whatever the model returned",
  TOLD = P + "the review and its fixer are told the field is the author's, and the author is told the GM knows a held fact from the first turn";
var cases = [
  { label: "an arc shows no held facts", find: "          +heldFactsHtml(i,j,r);\n", replace: "          ;\n", mustFail: NONE },
  { label: "the page does not say that the player reads the second text", find: "      +\"<small data-held-note='1'>\"+esc(HELD_SHOWS_NOTE)+\"</small>\"\n", replace: "", mustFail: SHOWN },
  { label: "a loaded held fact is not shown in its field", find: "ta(\"arc\",i,j,\"heldFacts.\"+k+\".fact\",typeof row.fact===\"string\"?row.fact:\"\",", replace: "ta(\"arc\",i,j,\"heldFacts.\"+k+\".fact\",\"\",", mustFail: SHOWN },
  { label: "the button holds nothing", find: "ha.heldFacts.push({fact:\"\",shows:\"\"});}/* #829 */", replace: "}/* #829 */", mustFail: HOLD },
  { label: "typing writes a stray key on the arc, not the row's text", find: "if(hrow&&typeof hrow===\"object\")hrow[hm[2]]=v;return;}/* #829: a held fact's two texts", replace: "if(hrow&&typeof hrow===\"object\")o[k]=v;return;}/* #829: a held fact's two texts", mustFail: HOLD },
  { label: "the page cannot read a held fact back through its field boundary", find: "return hrow&&typeof hrow[hm[2]]===\"string\"?hrow[hm[2]]:\"\";}/* #829 */", replace: "return \"\";}/* #829 */", mustFail: HOLD },
  { label: "removing takes the last row, whichever was asked", find: "hd.heldFacts.splice(hr,1);", replace: "hd.heldFacts.splice(hd.heldFacts.length-1,1);", mustFail: REMOVE },
  { label: "an emptied list stays in the file", find: "hd.heldFacts.splice(hr,1);if(!hd.heldFacts.length)delete hd.heldFacts;}", replace: "hd.heldFacts.splice(hr,1);}", mustFail: REMOVE },
  { label: "a fix that rewrites an arc takes its held facts with the old one (review of 0725e9f7)", find: "bp.acts[ax].arcs[rx]=_arcKeepHeld(bp.acts[ax].arcs[rx],p.item);", replace: "bp.acts[ax].arcs[rx]=p.item;", mustFail: FIX },
  { label: "a new arc arrives holding a fact the model wrote", find: "bp.acts[ax].arcs.push(_arcKeepHeld(null,p.item));", replace: "bp.acts[ax].arcs.push(p.item);", mustFail: FIX },
  { label: "a fix may reword a held fact: the model's list wins when it sent one", find: "function _arcKeepHeld(old,item){if(old&&Array.isArray(old.heldFacts))item.heldFacts=old.heldFacts;else delete item.heldFacts;return item;}", replace: "function _arcKeepHeld(old,item){if(old&&Array.isArray(old.heldFacts)){if(!item.heldFacts)item.heldFacts=old.heldFacts;}else delete item.heldFacts;return item;}", mustFail: FIX },
  { label: "the review is told never to invent fields and is not told of this one", find: " An arc may carry heldFacts (a list of {fact, shows}): a supported field, the author's own.", replace: "", mustFail: TOLD },
  { label: "the author is not told that the GM knows a held fact from the first turn", find: " The GM knows a held fact from the first turn; a truth the GM itself must not learn before an act opens belongs in an NPC's secret.</small>", replace: "</small>", mustFail: TOLD }
];
var failed = sabotage.prove({ file: "blueprint-designer.html", skip: !chrome.path, command: CMD, only: P, cases: cases });
if (!chrome.path && !failed) { verdict.reportSkip("sabotage-829-designer-held-facts.js", cases.length, chrome.why); process.exit(verdict.SKIP_EXIT); }
process.exit(failed ? 1 : 0);
