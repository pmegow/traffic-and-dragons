// dev/sabotage-802-named-foe-portrait.js - proves the #802 guards: the enemy card finds a NAMED individual's bestiary
// entry by the description the story gave of them, after the foe's own name, and never by a guess.
//   node dev/sabotage-802-named-foe-portrait.js
var sabotage = require("./sabotage.js"), CMD = ["node", ["dev/tests-718-enemy-card.js"]];
var A = "#802 a named individual shows the portrait of the kind the story described them as";
var failed = sabotage.prove({ file: "ui-mobile.js", command: CMD, cases: [
  { label: "#802 the card looks only under the foe's own name", find: "  var record=foeCardRecord(foe),view=", replace: "  var record=bestiaryRecord(foe.name),view=", mustFail: A }
] });
if (!failed) failed = sabotage.prove({ file: "helpers.js", command: CMD, cases: [
  { label: "#802 the description is not tried", find: "  return said?bestiaryRecord(said):null;", replace: "  return null;", mustFail: A },
  { label: "#802 the article is kept, so no entry is found", find: ".replace(/^(?:the|an|a)\\s+/i,\"\"):\"\";", replace: ":\"\";", mustFail: A },
  { label: "#802 the foe's own name is no longer tried (an older guard: every card of a creature under its own name)", find: "rec=bestiaryRecord(own);if(rec)return rec;", replace: "rec=null;", mustFail: "#718 public description retained" }
] });
process.exit(failed ? 1 : 0);
