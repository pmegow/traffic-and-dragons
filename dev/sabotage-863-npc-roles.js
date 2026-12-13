const sabotage = require("./sabotage.js");
process.exitCode = sabotage.prove({
  file: "memory.js", command: ["node", ["dev/run-tests.js", "#863"]],
  cases: [
    { label: "allow descriptive roles to claim a speaker",
      find: "return npcRoleConflict(name,k);", replace: "return \"\";",
      mustFail: "#863 shared description never transfers" },
    { label: "ignore the role on the arriving name",
      find: "(_NPC_STOP[a]!==\"role\"&&_NPC_STOP[b]!==\"role\")", replace: "_NPC_STOP[b]!==\"role\"",
      mustFail: "#863 a cast or speech observation alone" }
  ]
});
