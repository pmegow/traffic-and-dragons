// sabotage-798-dice-lens.js - prove the #798 guard is not decorative.
// #798 (owner 2026-11-28): the dice camera stands back behind a narrower lens, so a die at the frame's edge is drawn flatter.
//   node dev/sabotage-798-dice-lens.js
var sabotage=require("./sabotage.js");
var T="#798 the game asks the dice for a narrow lens";
process.exit(sabotage.prove({file:"ui-dice.js",command:["node",["dev/run-tests.js","#798 the dice camera's lens in the game"]],cases:[
  {label:"#798 the lens is the wide one again",find:"var DICE_LIVE_FOV=15;",replace:"var DICE_LIVE_FOV=30;",mustFail:T},
  {label:"#798 the overlay is made without the game's lens",find:"container:diceLiveLayer(),fov:DICE_LIVE_FOV,look:",replace:"container:diceLiveLayer(),look:",mustFail:T}
]}));
