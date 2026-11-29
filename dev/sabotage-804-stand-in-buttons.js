// dev/sabotage-804-stand-in-buttons.js - proves the #804 guards (owner 2026-11-28: "Check on Ebonfeather." on a button, the
// raven never named; "remove 'Check on X' from those buttons completely").
//   node dev/sabotage-804-stand-in-buttons.js
var sabotage = require("./sabotage.js");
var CMD = ["node", ["dev/run-tests.js", "#804 the engine's stand-in suggestions"]];
process.exit(sabotage.prove({ file: "game.js", command: CMD, cases: [
  { label: "#804 the check-on line is back", find: "  for(i=0;i<man.npcs.length;i++)cands.push(\"Talk things over with \"+man.npcs[i]+\".\");", replace: "  for(i=0;i<man.npcs.length;i++)cands.push(\"Check on \"+man.npcs[i]+\".\");\n  for(i=0;i<man.npcs.length;i++)cands.push(\"Talk things over with \"+man.npcs[i]+\".\");", mustFail: "#804 the engine never offers to check on anyone" },
  { label: "#804 the stand-in is printed with the roster's name", find: "    out.push((typeof nameMaskText===\"function\")?nameMaskText(fb):fb);", replace: "    out.push(fb);", mustFail: "#804 a stand-in the gate puts in is printed with the description" }
] }) ? 1 : 0);
