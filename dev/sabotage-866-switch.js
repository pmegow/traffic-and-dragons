const sabotage = require("./sabotage.js");
let rc = sabotage.prove({
  file: "save-journal.js", command: ["node", ["dev/run-tests.js", "#866 large campaign switch recovery"]],
  cases: [
    { label: "refuse cloud-backed switches over 512KB",
      find: "if(targetId!==undefined&&opts&&opts.cloudBacked){", replace: "if(false){",
      mustFail: "#866 cloud-backed large switch" },
    { label: "boot into a torn cloud-backed switch instead of refusing",
      find: 'if(liveDigest(liveRead(keys[i]))!==record.target[i])throw new Error("an interrupted cloud-backed campaign switch left mixed local data — reload your campaign from the cloud");',
      replace: "if(false)throw new Error(\"torn\");",
      mustFail: "#866 cloud-backed switch rolls back" },
    { label: "drop in-process rollback for a failed cloud-backed switch",
      find: "if(cloudSwitch){", replace: "if(false){",
      mustFail: "#866 cloud-backed switch rolls back" },
    { label: "classify UNDO_LIMIT as a generic error instead of limit",
      find: 'if(e&&e.code==="UNDO_LIMIT")return "limit";', replace: 'if(false)return "limit";',
      mustFail: "#866 limit refusal reports the real reason" }
  ]
});
rc |= sabotage.prove({
  file: "state.js", command: ["node", ["dev/run-tests.js", "#866 large campaign switch recovery"]],
  cases: [
    { label: "print misleading quota advice on a non-quota switch refusal",
      find: 'if(typeof liveSaveError==="object"&&liveSaveError&&liveSaveError.kind!=="quota"){', replace: "if(false){",
      mustFail: "#866 limit refusal reports the real reason" }
  ]
});
process.exitCode = rc;
