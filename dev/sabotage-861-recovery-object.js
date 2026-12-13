const sabotage = require("./sabotage.js");
process.exitCode = sabotage.prove({
  file: "story-progress.js", command: ["node", ["dev/run-tests.js", "#861"]],
  cases: [
    { label: "drop the arc objective check",
      find: "    check(live[k].objective);", replace: "",
      mustFail: "#861 a correct arc title cannot sweep" },
    { label: "forget the missing object in a tick",
      find: "if(missingRecoveryObject(goal,p))return true;", replace: "if(false)return true;",
      mustFail: "#861 losing the required object" }
  ]
});
