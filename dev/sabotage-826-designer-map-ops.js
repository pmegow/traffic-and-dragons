// dev/sabotage-826-designer-map-ops.js — proves the guards on THE DESIGNER'S AI ASSISTANT MAY CHANGE THE MAP (#826): the
// operations work on a copy, a changed row is the author's, a direction is read from the place named first, a mark
// changes no fact, one bad operation or one checker problem refuses everything, the assistant is told the operations and
// applies them with its patches, and the page counts them, says the map must be approved again and offers none to a
// blueprint with no map. Each clause plants one regression and runs ITS OWN test.
//   node dev/sabotage-826-designer-map-ops.js
// The page's clauses drive Chrome through dev/cdp-browser.js; a machine without it skips them out loud.
var sabotage = require("./sabotage.js"), verdict = require("./battery-verdict.js"), chrome = require("./cdp-browser.js").locateChrome();
var P = "FAIL #826 map ops ", CMD = ["node", ["dev/tests-826-designer-map-ops.js"]];
var OWNER = P + "the owner's request: the road is given its direction to the mine and a way into the mine opens onto the marsh, on a copy",
  ENDS = P + "a direction is the way's direction from the place named first, whichever end the row was written from; \"\" clears it",
  THING = P + "a thing is added, renamed, set beside another, and removed with every mention of it",
  MARK = P + "what the player knows is the author's mark: it changes no fact and leaves a drafted row's words",
  PLACE = P + "a place changed to open country loses its ways in and joins; a place cannot be added",
  BAD = P + "one bad operation refuses every operation, and says which and why",
  CHECK = P + "the checker has the last word: operations that are each well formed but leave a map with a problem are refused whole, in its words",
  STALE = P + "words a proposal's own text change took away do not refuse the map, and the rows that quoted them are left for the Maps tab to take over",
  ASK = P + "the assistant: a reply with map operations is a proposal that changes nothing, lists them for review, and applies them with its patches",
  ALONE = P + "the assistant: map operations alone are a proposal; a refused one fails the whole reply; a Designer with no map door says so",
  NONE = P + "the assistant: a blueprint with no map is told it cannot make one, and the operations are not offered",
  TOLD = P + "what the assistant is told: every operation and field the reader takes, and that a description changes no map";
var PB = "FAIL #826 assistant map ", CMDB = ["node", ["dev/tests-826-designer-assistant-map-browser.js"]];
var REVIEW = PB + "asked to make the road lead to the mine: the review lists the map's changes in words, and nothing has changed",
  APPLY = PB + "Apply changes the map, says it must be approved again, and the Maps tab shows it drafted and not approved",
  NOMAP = PB + "text changes alone still say nothing of the map, and a blueprint with no map is not offered the operations";
var ops = [
  { label: "the operations write on the blueprint's own map", find: "var m=copy(src),changes=[];", replace: "var m=src,changes=[];", mustFail: OWNER },
  { label: "a way given a direction keeps its drafted quote", find: 'put(w,"bearing",v===""?"":(w.from===a.id?v:OPP[v]));mine(w);}', replace: 'put(w,"bearing",v===""?"":(w.from===a.id?v:OPP[v]));}', mustFail: OWNER },
  { label: "a direction is stored as written, whichever end was named", find: '(w.from===a.id?v:OPP[v])', replace: 'v', mustFail: ENDS },
  { label: "a removed thing is still joined and stood beside", find: "          m.things.forEach(function(x){if(x.near===t.id)delete x.near;if(Array.isArray(x.joins)){x.joins=x.joins.filter(function(j){return j!==t.id;});if(!x.joins.length)delete x.joins;}});\n", replace: "", mustFail: THING },
  { label: "a mark of what the player knows makes the row the author's", find: 'if(own(op,"known"))put(t,"known",known(op.known,at+", known"));', replace: 'if(own(op,"known")){put(t,"known",known(op.known,at+", known"));mine(t);}', mustFail: MARK },
  { label: "a place made open country keeps its ways in", find: "if(!isSite(p))m.things.forEach(", replace: "if(false)m.things.forEach(", mustFail: PLACE },
  { label: "a field the reader does not know is let through", find: 'Object.keys(op).forEach(function(k){if(FIELDS[op.op].split(" ").indexOf(k)<0)throw new Error(at+" ("+op.op+"): unsupported field "+k+".");});', replace: "", mustFail: BAD },
  { label: "any number of operations is taken", find: "if(ops.length>OPS_MAX)throw", replace: "if(false)throw", mustFail: BAD },
  { label: "a thing that is no way in may open onto a place", find: 'if(t.entrance!==true)throw new Error(at+": only a way in', replace: 'if(false)throw new Error(at+": only a way in', mustFail: BAD },
  { label: "the checker is not asked", find: "if(!check.ok)throw new Error(", replace: "if(false)throw new Error(", mustFail: CHECK },
  { label: "words the proposal's own text took away refuse the map", find: 'q=M.norm(s.quote);if(q&&text.indexOf(q)<0)row.src={by:"author"};', replace: "q=M.norm(s.quote);", mustFail: STALE },
  { label: "the map that passed is never put on the proposal", find: "var r=prepare(bp,ops);bp.moduleMap=r.map;return r;", replace: "var r=prepare(bp,ops);return r;", mustFail: ASK },
  { label: "a blueprint with no map is offered the operations", find: "function saysFor(bp){return has(bp)?says:none;}", replace: "function saysFor(bp){return says;}", mustFail: NONE },
  { label: "the assistant is not told a description changes no map", find: "never by a patch, and a changed description changes no map). Return", replace: "never by a patch). Return", mustFail: TOLD }
];
var assistant = [
  { label: "the assistant is not sent the map's operations", find: "+(mapSays?' '+mapSays:'')+(guidance", replace: "+(guidance", mustFail: ASK },
  { label: "Apply leaves the map's operations out", find: "return prepare(bp,proposal.patches,host,ops).candidate;", replace: "return prepare(bp,proposal.patches,host,[]).candidate;", mustFail: ASK },
  { label: "a Designer with no map door drops the operations without a word", find: "if(typeof host.mapOps!=='function')throw new Error('This Designer cannot change the map. Edit it in the Maps tab.');", replace: "if(typeof host.mapOps!=='function')return {candidate:candidate,changes:changes,warnings:[]};", mustFail: ALONE },
  { label: "operations alone are read as advice", find: "(parsed.patches.length||ops.length)?prepare(bp,parsed.patches,host,ops)", replace: "(parsed.patches.length)?prepare(bp,parsed.patches,host,ops)", mustFail: ALONE }
];
var ui = [
  { label: "the review does not count the map's changes", find: "var count=proposal.patches.length+proposal.map.length;", replace: "var count=proposal.patches.length;", mustFail: REVIEW },
  { label: "Apply does not say the map must be approved again", find: "(mapped?' The map changed: open the Maps tab, read it, and approve it again.':'')", replace: "''", mustFail: APPLY },
  { label: "the page asks for the operations of a blueprint that has a map, whatever it is sent", find: "mapSays:function(source){return DesignerMapOps.saysFor(source);},", replace: "mapSays:function(source){return DesignerMapOps.says;},", mustFail: NOMAP }
];
var pageCases = [
  { label: "the page does not load the map's operations", find: '<script src="designer-map-ops.js"></script>\n', replace: "", mustFail: REVIEW }
];
var failed = sabotage.prove({ file: "designer-map-ops.js", command: CMD, only: P, cases: ops });
if (!failed) failed = sabotage.prove({ file: "designer-assistant.js", command: CMD, only: P, cases: assistant });
if (!failed) failed = sabotage.prove({ file: "designer-assistant-ui.js", skip: !chrome.path, command: CMDB, only: PB, cases: ui });
if (!failed) failed = sabotage.prove({ file: "blueprint-designer.html", skip: !chrome.path, command: CMDB, only: PB, cases: pageCases });
if (!chrome.path && !failed) { verdict.reportSkip("sabotage-826-designer-map-ops.js", ui.length + pageCases.length, chrome.why); process.exit(verdict.SKIP_EXIT); }
process.exit(failed ? 1 : 0);
