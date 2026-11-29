// dev/sabotage-801-d20-autoclose.js - proves the #801 guard (owner 2026-11-28: a d20 with no damage roll after it
// leaves by itself after the same pause as one that has).
//   node dev/sabotage-801-d20-autoclose.js
var sabotage = require("./sabotage.js");
var P = "FAIL #759 ", CMD = ["node", ["dev/tests-759-dice-reveal.js"]];
var T = P + "a d20 with no damage after it leaves by itself after the same pause: a plain check and a miss (#801)";
process.exit(sabotage.prove({ file: "game.js", command: CMD, only: P, cases: [
  { label: "#801 the lone d20 stays until dismissed", find: "showDiceRoll(r.roll,{autoClose:DICE_DAMAGE_AFTER_MS,onSettle:end,onClose:end})))end();return;}", replace: "showDiceRoll(r.roll,{onSettle:end,onClose:end})))end();return;}", mustFail: T }
] }) ? 1 : 0);
