// dev/sabotage-b64-foe-damage-line.js — proves the B64 guards guard: every [ENEMY_HP:] that changes a foe says so in the
// line under the reply (foeHpSay, tag_table.js), under the foe's public name, in words the risk reader never takes for the
// party's own loss. Each clause plants one regression; the named test of the engine suite's section "B64" must then fail.
// A mutation that changes no bytes is a hard failure.
//   node dev/sabotage-b64-foe-damage-line.js
var sabotage = require("./sabotage.js");
var CMD = ["node", ["dev/run-tests.js", "B64 damage dealt to a foe is said"]];
var FIELD = "B64 a blow a foe survives is said with the number and what is left";
var TWO = "B64 two blows in one reply are two lines";
var KILL = "B64 a killing blow says its number before the foe is said to fall";
var NAME = "B64 the line says the foe's public name";
var RISK = "B64 the new line is never read as the hero's or a companion's loss";
var rc = 0;

rc |= sabotage.prove({ file: "tag_table.js", command: CMD, cases: [
  { label: "the handler is silent again (the field report: a companion's blow shows no number)",
    find: "    foeHpSay(foe,dv,hpWas,R);\n", replace: "", mustFail: FIELD },
  { label: "the line says the hit points before the blow, not what is left",
    find: "var left=\" (\"+foe.hp+(typeof foe.maxHp", replace: "var left=\" (\"+hpWas+(typeof foe.maxHp", mustFail: TWO },
  { label: "the line names the foe by its hidden name",
    find: ",who=foePublicName(foe);", replace: ",who=String(foe.name);", mustFail: NAME },
  { label: "a heal says what the tag asked for, not what was regained",
    find: "R.muts.push(who+\" regained \"+(foe.hp-hpWas)+\" HP\"+left);", replace: "R.muts.push(who+\" regained \"+dv+\" HP\"+left);", mustFail: KILL },
  { label: "a heal that changed nothing is said",
    find: "  else if(foe.hp>hpWas)R.muts.push(who+\" regained \"", replace: "  else R.muts.push(who+\" regained \"", mustFail: KILL },
  { label: "the damage line is worded as a companion's loss (the risk reader counts a foe's wound as the party's)",
    find: "  if(dv<0)R.muts.push(who+\" took \"+Math.abs(dv)+\" damage\"+left);", replace: "  if(dv<0)R.muts.push(who+\" took \"+Math.abs(dv)+\" HP\");", mustFail: RISK }
] });

process.exit(rc ? 1 : 0);
