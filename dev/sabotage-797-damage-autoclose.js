// dev/sabotage-797-damage-autoclose.js - proves the #797 guards (owner 2026-11-28: the pause between the d20 and the
// damage dice is a quarter longer, and the landed damage dice leave by themselves after that same pause).
//   node dev/sabotage-797-damage-autoclose.js
var sabotage = require("./sabotage.js");
var P = "FAIL #759 ", CMD = ["node", ["dev/tests-759-dice-reveal.js"]];
var T = P + "the damage dice leave by themselves after the pause the d20 had, a quarter longer than it was (#797)";
process.exit(sabotage.prove({ file: "game.js", command: CMD, only: P, cases: [
  { label: "#797 the pause is back at 700 ms", find: "var DICE_DAMAGE_AFTER_MS=875;", replace: "var DICE_DAMAGE_AFTER_MS=700;", mustFail: T },
  { label: "#797 the damage dice stay until dismissed", find: "{autoClose:DICE_DAMAGE_AFTER_MS,onSettle:end,onClose:end})))end();}", replace: "{onSettle:end,onClose:end})))end();}", mustFail: T }
] }) ? 1 : 0);
