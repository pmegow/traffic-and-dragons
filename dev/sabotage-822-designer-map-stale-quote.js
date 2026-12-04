// dev/sabotage-822-designer-map-stale-quote.js — proves the guards on A MAP SURVIVES ITS MODULE BEING REWRITTEN (#822):
// a drafted row whose quoted words are no longer in the module becomes the author's and carries no quote; only a quote
// that is MISSING is taken over; the Maps tab names the rows and the page's line counts them, on an edit and on a load;
// Approve answers the note; another blueprint does not inherit it; and a model's draft that quotes words the module does
// not hold is still refused whole (the rule that makes the takeover safe). Each clause plants one regression and runs
// ITS OWN test in headless Chrome.
//   node dev/sabotage-822-designer-map-stale-quote.js
// Every clause drives Chrome through dev/cdp-browser.js; a machine without it skips them out loud.
var sabotage = require("./sabotage.js"), verdict = require("./battery-verdict.js"), chrome = require("./cdp-browser.js").locateChrome();
var P = "FAIL #822 stale quote ", CMD = ["node", ["dev/tests-822-designer-map-stale-quote-browser.js"]];
var EDIT = P + "a description rewritten after the draft: the map still draws, the rows read from it are the author's, and the tab says which",
  OTHERS = P + "every other row keeps its words, and nothing is taken over twice",
  APPROVE = P + "Approve answers the note, and the saved file carries the rows as the author's",
  LOAD = P + "a blueprint opened with words that are already gone is told the same way, and is never taken as approved",
  ONE = P + "one row says \"it\", and a region read from the premise is taken over with its own name",
  MISSING = P + "only words that are MISSING are taken over: an empty quote and one that is too long stay the checker's to name",
  MODEL = P + "a model's draft that quotes words the module does not hold is still refused whole",
  WHOLE = P + "a module rewritten from end to end: every drafted row is taken over, and the note names twelve and counts the rest";
var pane = [
  { label: "nothing is taken over: the map stops drawing again", find: "    if(shaped(m))quotes(bp,m);", replace: "    ", mustFail: EDIT },
  { label: "a row taken over keeps its dead quote", find: 'row.src={by:"author"};S.kept.push(label);S.keptNew++;}', replace: 'row.src={by:"author",quote:row.src.quote};S.kept.push(label);S.keptNew++;}', mustFail: EDIT },
  { label: "the ways are not looked at", find: '    m.ways.forEach(function(w){keep(w,"the way from "+pn(w.from)+" to "+pn(w.to));});\n', replace: "", mustFail: EDIT },
  { label: "the Maps tab shows no note", find: "+head(st)+proposal()+keptNote(),i;", replace: "+head(st)+proposal(),i;", mustFail: EDIT },
  { label: "the note does not name the rows", find: '" yours now: "+esc(names)+". Read "', replace: '" yours now. Read "', mustFail: EDIT },
  { label: "a way is named by its ids", find: '"the way from "+pn(w.from)+" to "+pn(w.to)', replace: '"the way from "+w.from+" to "+w.to', mustFail: EDIT },
  { label: "every drafted row is taken over, its words gone or not", find: "q=ModuleMap.norm(s.quote);return !!q&&text.indexOf(q)<0;", replace: "q=ModuleMap.norm(s.quote);return !!q;", mustFail: OTHERS },
  { label: "the note survives Approve", find: "S.kept=[];S.keptNew=0;/* read and approved: the note has been answered (#822) */", replace: "", mustFail: APPROVE },
  { label: "the note follows the author into another blueprint", find: "S.sdoc=H.doc();S.linked={};S.kept=[];S.keptNew=0;}", replace: "S.sdoc=H.doc();S.linked={};}", mustFail: LOAD },
  { label: "one row is told as several", find: '(n===1?"One row of the map was":n+" rows of the map were")', replace: '(n+" rows of the map were")', mustFail: ONE },
  { label: "the region is not looked at", find: 'keep(m.region,"the region");', replace: "", mustFail: ONE },
  { label: "an empty quote is taken over", find: "return !!q&&text.indexOf(q)<0;", replace: "return !q||text.indexOf(q)<0;", mustFail: MISSING },
  { label: "a quote that is not words is taken over", find: 's.by!=="draft"||typeof s.quote!=="string")return false;', replace: 's.by!=="draft")return false;', mustFail: MISSING },
  { label: "the note names every row, however many", find: 'names=S.kept.slice(0,KEPT_SHOWN).join("; ")', replace: 'names=S.kept.join("; ")', mustFail: WHOLE },
  { label: "the rows past twelve are not counted", find: '(n>KEPT_SHOWN?"; and "+(n-KEPT_SHOWN)+" more":"")', replace: '""', mustFail: WHOLE }
];
var page = [
  { label: "the page's line does not say it", find: "  if(_mapKept)setStatus(", replace: "  if(false)setStatus(", mustFail: EDIT },
  { label: "one row is counted as several on the page's line", find: '" of the map "+(n===1?"is":"are")+" yours now.', replace: '" of the map are yours now.', mustFail: ONE },
  { label: "a load's own line replaces it", find: '+(_kept?". "+mapKeptText(_kept):""),err?"err":_kept?"warn":"ok");', replace: ',err?"err":"ok");', mustFail: LOAD },
  { label: "a file whose rows were taken over opens as unchanged", find: "  if(_kept)markDirty();\n", replace: "", mustFail: LOAD }
];
var checker = [
  { label: "the checker lets a quote through that is not in the module", find: "if(q.indexOf(NUL)>=0||text.indexOf(q)<0){bad(id,what+\": its quote is not in the module's text: ", replace: "if(q.indexOf(NUL)>=0){bad(id,what+\": its quote is not in the module's text: ", mustFail: MODEL }
];
var failed = sabotage.prove({ file: "designer-map.js", skip: !chrome.path, command: CMD, only: P, cases: pane });
if (!failed) failed = sabotage.prove({ file: "blueprint-designer.html", skip: !chrome.path, command: CMD, only: P, cases: page });
if (!failed) failed = sabotage.prove({ file: "module-map.js", skip: !chrome.path, command: CMD, only: P, cases: checker });
if (!chrome.path && !failed) { verdict.reportSkip("sabotage-822-designer-map-stale-quote.js", pane.length + page.length + checker.length, chrome.why); process.exit(verdict.SKIP_EXIT); }
process.exit(failed ? 1 : 0);
