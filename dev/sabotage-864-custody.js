const sabotage = require("./sabotage.js");
process.exitCode = sabotage.prove({
  file: "inventory.js", command: ["node", ["dev/run-tests.js", "#864"]],
  cases: [
    { label: "trust every grant",
      find: "if(evidence===null)ask.push", replace: "if(false)ask.push",
      mustFail: "#864 the cypress tally" },
    { label: "let a receipt change text",
      find: "receipt.text===text&&", replace: "",
      mustFail: "#864 an uncertain delivery needs" },
    { label: "ignore the loss block",
      find: "if(kind===\"define\"||!custodyPaired(text,spans,m))", replace: "if(true)",
      mustFail: "#864 permit a voluntary pickup" }
  ]
});
