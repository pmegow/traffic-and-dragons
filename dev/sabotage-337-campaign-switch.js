// dev/sabotage-337-campaign-switch.js — proves the #337 campaign-switch quota guards actually bite.
// Each case reintroduces one shape of the field failure (owner 2026-09-05: Load did nothing because
// a QuotaExceededError escaped switchToCampaign's unguarded live-key write) and expects the suite to
// go RED. A mutation that stays green means the test guards nothing (CLAUDE.md guardrail rule 2).
//
//   node dev/sabotage-337-campaign-switch.js
var sabotage = require("./sabotage.js");
var rc = sabotage.prove({
  file: "state.js",
  command: ["node", ["dev/run-tests.js", "campaign switch under quota"]],
  cases: [
    { label: "free the target slot AFTER the snapshot (the old three-blob peak)",
      find: "  removeCampaignLocalCopy(id);\n  // B4: abort BEFORE touching the live keys",
      replace: "  // B4: abort BEFORE touching the live keys" },
    { label: "unguard the live-key write (the uncaught QuotaExceededError of the field report)",
      find: "  try{return livePublish([ws,sl,mem],targetId,opts);}\n  catch(e){return liveFailure(e);}",
      replace: "  return livePublish([ws,sl,mem],targetId,opts);",
      mustFail: "live-key write cannot fit" },
    { label: "leave the target slot unrestored after a failed switch",
      find: "  if(!snapshotActiveCamp(true)){restoreTargetSlot();fullToast(",
      replace: "  if(!snapshotActiveCamp(true)){fullToast(" },
    { label: "writeCampaignSlot keeps the partial slot on a quota throw",
      find: "  catch(e){\n    removeCampaignLocalCopy(id);\n    var need=",
      replace: "  catch(e){\n    var need=" }
  ]
});
if (rc === 0) {
  // The source contract in run-tests.js is a separate guard: a raw store.set in the transport paths must fail the suite.
  rc = sabotage.prove({
    file: "ui-campaigns.js",
    command: ["node", ["dev/run-tests.js", "campaign switch under quota"]],
    cases: [
      { label: "raw slot write sneaks back into the pull landing site (_applyPulledCampaign since #424, campCloudPull before)",
        find: "      if(!writeCampaignSlot(id,wsS,slS,memS))return false;",
        replace: "      store.set(campSlotKey(id,\"ws\"),wsS);store.set(campSlotKey(id,\"sl\"),slS);store.set(campSlotKey(id,\"mem\"),memS);" }
    ]
  });
}
rc |= sabotage.prove({
  file: "save-journal.js",
  command: ["node", ["dev/run-tests.js", "#865 switch and reader protection"]],
  cases: [
    { label: "skip restoring the previous live triple after a failed write",
      find: "try{recoverLiveTurn();}catch(r)", replace: "try{}catch(r)",
      mustFail: "#865 failed live-key swap restores the triple" }
  ]
});
process.exit(rc);
