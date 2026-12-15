// dev/sabotage-879-maps-release.js — proves dev/tests-879-maps-release.js guards the Map Maker's release copy (#879):
// each clause plants one fault in maps/RELEASE.json and the NAMED test must then fail. The anchors are a file's name and
// the manifest's own keys, never a hash, so a new publish leaves them standing.
//   node dev/sabotage-879-maps-release.js
var sabotage = require("./sabotage.js");
var SUITE = ["node", ["dev/tests-879-maps-release.js"]], P = "FAIL #879 maps release ";
var rc = sabotage.prove({ file: "maps/RELEASE.json", command: SUITE, only: P, cases: [
  { label: "the manifest names a file that is not on disk",
    find: "\"app.css\": \"",
    replace: "\"app-gone.css\": \"",
    mustFail: P + "every file the manifest names is on disk with its sha256" },
  { label: "a file's recorded sha256 is not the file's",
    find: "\"app.css\": \"",
    replace: "\"app.css\": \"0",
    mustFail: P + "every file the manifest names is on disk with its sha256" },
  { label: "a tracked file of the folder is in no manifest",
    find: "\"app.css\": \"",
    replace: "\"app-gone.css\": \"",
    mustFail: P + "nothing rides in the folder that the manifest does not name" },
  { label: "the manifest names a file git does not track there",
    find: "\"app.css\": \"",
    replace: "\"../CLAUDE.md\": \"",
    mustFail: P + "every file the manifest names is tracked by git, and so is the manifest" },
  { label: "the manifest carries no version",
    find: "\"version\": \"",
    replace: "\"version\": \"v",
    mustFail: P + "the manifest names the copy: a version, a commit, and the page itself among at least 100 files" }
] });
process.exit(rc);
