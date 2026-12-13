const sabotage = require("./sabotage.js");
process.exitCode = sabotage.prove({
  file: "story-progress.js", command: ["node", ["dev/run-tests.js", "#861"]],
  cases: [
    { label: "credit disengagements",
      find: "if(done)check(obj);", replace: "if(false)check(obj);",
      mustFail: "#861 both #836 disengagements" },
    { label: "drop required step validation",
      find: "if(!step.optional&&!(tick===undefined?step.done:tick))", replace: "if(false)",
      mustFail: "#861 completion cannot pay" },
    { label: "let an act skip a live arc",
      find: "if(arcs[i].status!==\"completed\"&&!closing[skeletonTitleKey(arcs[i].title)])", replace: "if(false)",
      mustFail: "#861 wrong and chained titles" },
    { label: "allow a delegated want",
      find: "if(task)check(task.want);", replace: "if(false)check(task.want);",
      mustFail: "#861 delegated companion want" }
  ]
});
