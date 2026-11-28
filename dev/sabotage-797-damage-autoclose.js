// dev/sabotage-797-damage-autoclose.js - proves the #797 guards (owner 2026-11-28: the landed damage dice leave by
// themselves after the same 700 ms pause the d20 has before them).
//   node dev/sabotage-797-damage-autoclose.js
var sabotage = require("./sabotage.js");
var P = "FAIL #759 ", CMD = ["node", ["dev/tests-759-dice-reveal.js"]];
var T = P + "the damage dice leave by themselves after the pause the d20 had, 700 ms (#797)";
process.exit(sabotage.prove({ file: "game.js", command: CMD, only: P, cases: [
  { label: "#797 the pause is 875 ms again", find: "var DICE_DAMAGE_AFTER_MS=700;", replace: "var DICE_DAMAGE_AFTER_MS=875;", mustFail: T },
  { label: "#797 the damage dice stay until dismissed", find: "{autoClose:DICE_DAMAGE_AFTER_MS,onSettle:end,onClose:end})))end();}", replace: "{onSettle:end,onClose:end})))end();}", mustFail: T }
] }) ? 1 : 0);
