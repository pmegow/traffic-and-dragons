// dev/sabotage-832-map-bad-bearing.js — proves the #832 guards: a word for the middle is read as no direction, a
// declaration the map cannot read is dropped alone and said, the middle never costs a direction the map holds, a dropped
// declaration never silences an exit of its name, and the prompt names the middle. Each clause runs its own test of
// dev/tests-832-map-bad-bearing.js through --only.
//   node dev/sabotage-832-map-bad-bearing.js
var sabotage = require("./sabotage.js");
var P = "FAIL #832 ", CMD = ["node", ["dev/tests-832-map-bad-bearing.js"]];
var T2 = P + "the field reply in the gatehouse: a new thing in the middle is filed without a direction beside its neighbours",
  T3 = P + "every word for the middle is read as no direction, whatever its case",
  T4 = P + "a bearing the map does not know drops that declaration alone, and it is said by name",
  T5 = P + "a declaration with another unreadable field is dropped alone too",
  T6 = P + "a reply whose only declaration is unreadable files nothing, says so, and is not a refusal",
  T7 = P + "the middle stated for a thing whose direction the map holds is dropped alone; the direction stays",
  T8 = P + "a dropped declaration does not silence the exit of the same name",
  T9 = P + "the middle after a direction in the same reply is dropped alone",
  T10 = P + "a handle of another place with the middle is the core's refusal, as any handle of another place is",
  T11 = P + "what was dropped is said even when the rest is then refused",
  T13 = P + "no direction stated for a thing the map has placed is dropped alone: the live reply",
  T12 = P + "the GM is told what to write for a thing in the middle, and the map's own ask leaves it out";
var knowledge = [
  { label: "the middle is not read", find: 'bearing:atlasKnowledgeMiddle(fields[old?3:2])?"unknown":fields[old?3:2]', replace: "bearing:fields[old?3:2]", mustFail: T2 },
  { label: "the middle is read in lower case only", find: 'String(word==null?"":word).trim().toLowerCase());}', replace: 'String(word==null?"":word).trim());}', mustFail: T3 },
  { label: "a word for the middle is missing", find: "central:1,", replace: "", mustFail: T3 },
  { label: "an unreadable declaration refuses the reply again", find: "/* #832: a declaration whose fields the map cannot read is queued all the same; the commit drops it alone (atlasKnowledgeSkipReason) */", replace: "out.reason=atlasKnowledgeEventProblem(e);if(out.reason)break;", mustFail: T4 },
  { label: "the commit drops nothing", find: "var why=atlasKnowledgeSkipReason(x,s,stated);if(!why){", replace: "var why=\"\";if(!why){", mustFail: T4 },
  { label: "a direction stated earlier in the reply is not counted", find: "atlasKnowledgeStatedKeys(x).forEach(function(k){stated[k]=1;});", replace: "", mustFail: T9 },
  { label: "a handle of another place is dropped with the middle's reason", find: "&&s.features[e.id].container===item.container?s.features[e.id]:null;", replace: "?s.features[e.id]:null;", mustFail: T10 },
  { label: "what was dropped is not said beside a refusal", find: 'atlasKnowledgeSay(reason+(suffix||""));saySkipped(false);return result;}', replace: 'atlasKnowledgeSay(reason+(suffix||""));return result;}', mustFail: T11 },
  { label: "a dropped declaration is not said", find: "if(result.skipped.length)atlasKnowledgeSay(", replace: "if(false)atlasKnowledgeSay(", mustFail: T4 },
  { label: "the word the reply wrote is not named", find: 'return fields.length===4?fields[2].trim():fields.length===5?fields[3].trim():"";', replace: 'return "";', mustFail: T4 },
  { label: "only a bearing is dropped alone", find: 'if(p)return p==="unknown bearing"?', replace: 'if(p&&p==="unknown bearing")return p==="unknown bearing"?', mustFail: T5 },
  { label: "a reply of one unreadable declaration is silent", find: "if(!items.length){saySkipped(false);return result;}", replace: "if(!items.length)return result;", mustFail: T6 },
  { label: "others are said to stand when none did", find: "if(!items.length){saySkipped(false);", replace: "if(!items.length){saySkipped(true);", mustFail: T6 },
  { label: "only the middle, never a plain unknown, is kept from a direction the map holds", find: 'if(e.bearing!=="unknown")return "";', replace: 'if(!atlasKnowledgeMiddle(word))return "";', mustFail: T13 },
  { label: "the middle is put against a direction the map holds", find: 'return target&&target.bearing!=="unknown"?"the map already holds its direction":"";', replace: 'return "";', mustFail: T7 },
  { label: "the thing is not found by its name", find: "else{ids=Object.keys(s.features);for(i=0;i<ids.length&&!target;i++)", replace: "else{ids=[];for(i=0;i<ids.length&&!target;i++)", mustFail: T7 },
  { label: "a dropped declaration silences the exit of its name", find: "atlasKnowledgeExitSelect(items,s,token):items;", replace: "atlasKnowledgeExitSelect(q.items,s,token).filter(function(x){return !atlasKnowledgeSkipReason(x,s);}):items;", mustFail: T8 },
  { label: "the bearings rule does not name the middle", find: " The one exception: there is no bearing for the middle, so a feature that stands at the centre of this place itself takes unknown and the map lists it; never write center or middle, or any word outside this list.", replace: "", mustFail: T12 },
  { label: "the owed line does not let the middle be", find: ", or a thing that stands in the middle of this place", replace: "", mustFail: T12 }
];
var directions = [
  { label: "the map's own ask places the middle", find: " A feature that stands in the middle of the place itself has no bearing: leave it out.", replace: "", mustFail: T12 }
];
var failed = sabotage.prove({ file: "atlas-knowledge.js", command: CMD, only: P, cases: knowledge });
if (!failed) failed = sabotage.prove({ file: "atlas-directions.js", command: CMD, only: P, cases: directions });
process.exit(failed ? 1 : 0);
