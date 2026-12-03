// dev/sabotage-815-marker-label.js — proves the guards on THE PARTY MARKER'S LABEL (#815): the marker bears the name of the
// place the party stands in, the library takes a label of at most 40 characters and refuses the whole sheet for a
// longer one, so a longer name is cut at a word and ends in an ellipsis. Each clause plants one regression in atlas.js
// and runs ITS OWN test of dev/tests-815-marker-label.js.
//   node dev/sabotage-815-marker-label.js
var sabotage = require("./sabotage.js");
var P = "FAIL #815 ", CMD = ["node", ["dev/tests-815-marker-label.js"]];
var PLACE = P + "the owner's place: the party stands in a place whose name is longer than a marker's label may be, and its sheet is drawn",
  CUT = P + "the cut: at a word when one is near, mid-word when none is, never a dangling bracket or dash, never over the limit";
var failed = sabotage.prove({ file: "atlas.js", command: CMD, only: P, cases: [
  { label: "the marker bears the whole name again", find: "label:p.label?atlasMarkerLabel(p.label):(", replace: "label:p.label?p.label:(", mustFail: PLACE },
  { label: "the limit is the game's own guess, above the library's", find: 'var max=(typeof TnDMaps!=="undefined"&&TnDMaps.markers&&TnDMaps.markers.MAX_LABEL)||40,t,cut;', replace: "var max=46,t,cut;", mustFail: PLACE },
  { label: "a cut name does not say it was cut", find: '+"…";\n}\nfunction atlasMarkers(', replace: ';\n}\nfunction atlasMarkers(', mustFail: PLACE },
  { label: "the cut is one character over the limit", find: "t=s.slice(0,max-1);", replace: "t=s.slice(0,max);", mustFail: CUT },
  { label: "the cut falls inside a word", find: "if(cut>=max*0.6)t=t.slice(0,cut);", replace: "", mustFail: CUT },
  { label: "a word break far back throws most of the name away", find: "if(cut>=max*0.6)t=t.slice(0,cut);", replace: "if(cut>=0)t=t.slice(0,cut);", mustFail: CUT },
  { label: "the cut leaves an open bracket or a dash hanging", find: 'return t.replace(/[\\s\\-–—(\\[,:;]+$/,"")', replace: 'return t.replace(/\\s+$/,"")', mustFail: CUT }
] });
process.exit(failed ? 1 : 0);
