const sabotage = require("./sabotage.js");
process.exitCode = sabotage.prove({
  file: "story-disclosure.js", command: ["node", ["dev/run-tests.js", "#862"]],
  cases: [
    { label: "held phrase no longer stops publication",
      find: "else if(factInWords(words,rows[k].fact)&&!factInWords(evidence.words,rows[k].fact))return true;", replace: "else if(false)return true;",
      mustFail: "#862 forged parcel held before story" },
    { label: "unmarked verdicts escape",
      find: "if(!verdicts)return false;", replace: "if(true)return false;",
      mustFail: "#862 unmarked mysteries" },
    { label: "private reasoning blocks the whole turn",
      find: "replace(/\\[ARC_CONTINUE:([^\\]|]+)\\|[^\\]]*\\]/g,\" $1 \")", replace: "replace(/UNUSED/g,\" \")",
      mustFail: "#862 release follows the arc" }
  ]
});
