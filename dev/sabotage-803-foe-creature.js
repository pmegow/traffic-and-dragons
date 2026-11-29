// dev/sabotage-803-foe-creature.js - proves the #803 guards: the combat line asks which listed creature a named foe is,
// [COMBAT_CREATURE:] files the answer on the foe, the enemy card reads it, and every bad answer is refused.
//   node dev/sabotage-803-foe-creature.js
var sabotage = require("./sabotage.js"), rc = 0;
var CMD = ["node", ["dev/run-tests.js", "#803 a named foe's creature"]], CARD = ["node", ["dev/tests-718-enemy-card.js"]];
var ASK = "#803 the ask: only a foe still up", TAG = "#803 [COMBAT_CREATURE:] files the entry on the foe";
rc |= sabotage.prove({ file: "helpers.js", command: CMD, cases: [
  { label: "#803 a campaign with no bestiary is asked", find: "  return !!list.length&&!foeCardRecord(foe);", replace: "  return !foeCardRecord(foe);", mustFail: ASK },
  { label: "#803 an answered foe is asked again", find: "  if(!foe||foe.down||foe.hp<=0||foe.creature!==undefined)return false;", replace: "  if(!foe||foe.down||foe.hp<=0)return false;", mustFail: ASK },
  { label: "#803 a foe that is down is asked", find: "  if(!foe||foe.down||foe.hp<=0||foe.creature!==undefined)return false;", replace: "  if(!foe||foe.creature!==undefined)return false;", mustFail: ASK },
  { label: "#803 the card ignores the stated creature", find: "  if(foe&&typeof foe.creature===\"string\"&&foe.creature){rec=bestiaryRecord(foe.creature);if(rec)return rec;}", replace: "  ", mustFail: TAG },
  { label: "#803 an answered none falls through to the description", find: "  if(foe&&foe.creature===false)return null;", replace: "  ", mustFail: TAG }
] });
rc |= sabotage.prove({ file: "api.js", command: CMD, cases: [
  { label: "#803 the combat line asks nothing", find: "+cbStats+cbDmgMod+foeCreatureLine(cf)+(foeGroupUnrecorded(cf)?", replace: "+cbStats+cbDmgMod+(foeGroupUnrecorded(cf)?", mustFail: ASK },
  { label: "#803 the ask does not offer none", find: ", if it is none of them emit [COMBAT_CREATURE:\"+foe.name+\"|none]\":\"\";", replace: "\":\"\";", mustFail: ASK }
] });
rc |= sabotage.prove({ file: "tag_table.js", command: CMD, cases: [
  { label: "#803 an unknown entry is filed", find: "    if(!rec){R.muts.push(\"\\u26a0 COMBAT_CREATURE refused \\u2014 the bestiary lists no creature named", replace: "    if(0){R.muts.push(\"\\u26a0 COMBAT_CREATURE refused \\u2014 the bestiary lists no creature named", mustFail: TAG },
  { label: "#803 a listed creature's own record is overridden", find: "    if(bestiaryRecord(foe.name)){R.muts.push(", replace: "    if(0){R.muts.push(", mustFail: TAG },
  { label: "#803 what the GM typed is filed, not the entry's name", find: "    foe.creature=String(rec.name);R.muts.push(", replace: "    foe.creature=raw;R.muts.push(", mustFail: TAG },
  { label: "#803 none is read as an entry's name", find: "    if(/^none$/i.test(raw)){foe.creature=false;continue;}", replace: "    ", mustFail: TAG },
  { label: "#803 a disguised creature's true name is printed under the reply", find: "+\" \\u2014 \"+foePublicName({name:rec.name}));}}},", replace: "+\" \\u2014 \"+rec.name);}}},", mustFail: TAG },
  { label: "#803 the tag is taught in the standing doc", find: "var TAG_DOC_ENGINE_ONLY=[\"COMBAT_CREATURE\",", replace: "var TAG_DOC_ENGINE_ONLY=[", mustFail: TAG }
] });
rc |= sabotage.prove({ file: "helpers.js", command: CARD, cases: [
  { label: "#803 the card draws nothing for a stated creature", find: "  if(foe&&typeof foe.creature===\"string\"&&foe.creature){rec=bestiaryRecord(foe.creature);if(rec)return rec;}", replace: "  ", mustFail: "#803 a named foe shows the portrait and description of the creature the GM stated" }
] });
process.exit(rc ? 1 : 0);
