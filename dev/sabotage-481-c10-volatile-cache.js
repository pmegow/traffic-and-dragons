// dev/sabotage-481-c10-volatile-cache.js — proves the Anthropic cache-breakpoint guard (#481 C10, superseded by #912):
// Player-Eyes-Only suggestions never read the GM's volatile half, so ONLY the stable block carries a cache breakpoint
// regardless of suggestInband. Each mutation runs in a disposable clone.
//   node dev/sabotage-481-c10-volatile-cache.js
var sabotage = require("./sabotage.js");
process.exit(sabotage.prove({ file: "globals.js", command: ["node", ["dev/run-tests.js", "prompt caching split"]], cases: [
  { label: "every turn writes a volatile cache breakpoint again (with suggestInband ON)",
    find: "body.system=[{type:\"text\",text:sys.stable,cache_control:{type:\"ephemeral\"}},{type:\"text\",text:sys.volatile}];",
    replace: "body.system=[{type:\"text\",text:sys.stable,cache_control:{type:\"ephemeral\"}},{type:\"text\",text:sys.volatile,cache_control:{type:\"ephemeral\"}}];",
    mustFail: "#481 C10 anthropic buildBody with in-band buttons ON" },
  { label: "a volatile cache breakpoint returns when suggestInband is OFF (the #912 default)",
    find: "body.system=[{type:\"text\",text:sys.stable,cache_control:{type:\"ephemeral\"}},{type:\"text\",text:sys.volatile}];",
    replace: "body.system=[{type:\"text\",text:sys.stable,cache_control:{type:\"ephemeral\"}},{type:\"text\",text:sys.volatile,cache_control:{type:\"ephemeral\"}}];",
    mustFail: "superseded by #912" }
]}));
