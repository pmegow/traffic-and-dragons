// dev/sabotage-795-coin-line.js — proves the #795 guard is guarded: the engine's stand-in for a rejected suggestion is never
// "Count your coin and think." (owner 2026-11-28). The mutation runs in a disposable clone.
//   node dev/sabotage-795-coin-line.js
var sabotage = require("./sabotage.js");
process.exit(sabotage.prove({ file: "game.js", command: ["node", ["dev/tests-752-field-fixes.js"]], cases: [
  { label: "the coin line is back among the stand-ins",
    find: "  for(i=0;i<man.npcs.length;i++)cands.push(\"Talk things over with \"+man.npcs[i]+\".\");",
    replace: "  if(c&&(c.coin||0)>0)cands.push(\"Count your coin and think.\");\n  for(i=0;i<man.npcs.length;i++)cands.push(\"Talk things over with \"+man.npcs[i]+\".\");",
    mustFail: "outside a fight, and once every foe is down, the quiet list still serves" }
] }));
