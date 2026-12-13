/* Each mutation must be detected by the named custody invariant. */
const sabotage = require("./sabotage.js");
process.exitCode = sabotage.prove({
  file: "item-registry.js",
  command: ["node", ["dev/run-tests.js", "#868 object registry"]],
  cases: [
    { label: "a partial transfer duplicates the source identity",
      find: "if(!moving.instance.uuid&&commit)itemAssign(reg,moving.instance);",
      replace: "moving.instance.uuid=a.uuid;moving.instance.ref=a.ref;",
      mustFail: "#868 a split has two UUIDs" },
    { label: "the caller can silently spend another holder's item",
      find: 'if(holder(f[2])!==e.source)itemIssue("the item is not with "+f[2]);',
      replace: 'holder(f[2]);',
      mustFail: "#868 invalid transfers, overdrafts and free refills" },
    { label: "the live register leaks UUIDs to the storyteller",
      find: 'lines.push(a.ref+" "+h.name',
      replace: 'lines.push(a.uuid+" "+a.ref+" "+h.name',
      mustFail: "#868 object references are live only" },
    { label: "the chest returns a freshly charged replacement",
      find: 'if(sh)itemAttachTransfer(sh.inventory,mv.pack.name,[r]);',
      replace: 'if(sh)void sh;',
      mustFail: "#868 the ledger stores and returns" }
  ]
});
