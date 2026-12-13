const sabotage = require("./sabotage.js");
process.exitCode = sabotage.prove({
  file: "inventory.js", command: ["node", ["dev/run-tests.js", "#868 custody at the story boundary"]],
  cases: [
    { label: "leave a definition after suppressing the grant",
      find: 'return itemPairKey(name)===itemPairKey(gain[1])?"":tag;', replace: "return tag;",
      mustFail: "#868 inspection keeps the answer" },
    { label: "split an inspection from a dependent payment",
      find: "DICE|TIME_ADVANCE|TIME_CHECK|SAY|SUGGEST|ACTIONS", replace: "GOLD|DICE|TIME_ADVANCE|TIME_CHECK|SAY|SUGGEST|ACTIONS",
      mustFail: "#868 linked transactions cannot be split" },
    { label: "reissue the held loan",
      find: "var keep=held&&", replace: "var keep=false&&",
      mustFail: "#868 already carried loan" },
    { label: "let a silent roll overwrite a refusal",
      find: "if(roll&&intent&&custodyAssessment", replace: "if(false&&intent&&custodyAssessment",
      mustFail: "#868 a rolled refusal" }
  ]
});
