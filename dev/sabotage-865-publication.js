const sabotage = require("./sabotage.js");
process.exitCode = sabotage.prove({
  file: "save-journal.js", command: ["node", ["dev/run-tests.js", "#865"]],
  cases: [
    { label: "publish by dropping the undo record before the component writes",
      find: "livePut(LIVE_UNDO_K,journal);", replace: "livePut(LIVE_UNDO_K,null);",
      mustFail: "#865 boot at every durable boundary" },
    { label: "skip installed value verification",
      find: "if(liveRead(k)!==v)throw", replace: "if(false)throw",
      mustFail: "#865 large unchanged middle" },
    { label: "permit recovery over an unknown generation",
      find: "if(sig!==row[1])throw", replace: "if(false)throw",
      mustFail: "#865 a damaged new value" },
    { label: "omit the previous session patch",
      find: "var cur=liveRead(keys[i]),old=liveUndoValue(record.rows[i],cur,i);", replace: "var cur=liveRead(keys[i]),old=i===1?cur:liveUndoValue(record.rows[i],cur,i);",
      mustFail: "#865 each failed write" }
  ]
});
