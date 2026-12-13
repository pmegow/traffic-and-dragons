const sabotage = require("./sabotage.js");
let rc = sabotage.prove({
  file: "story-progress.js", command: ["node", ["dev/run-tests.js", "#867 progress holds without losing the scene"]],
  cases: [
    { label: "let mistitled ACT_COMPLETE survive preflight",
      find: "if(act.title&&skeletonTitleKey(actTitle)!==skeletonTitleKey(act.title)){",
      replace: "if(false){",
      mustFail: "#867 wrong act title, open arc and inactive arc close" },
    { label: "let disputed ARC_COMPLETE survive preflight",
      find: "if(progressConflict(live[ak].objective,ctx)){",
      replace: "if(false){",
      mustFail: "#867 disputed quest/arc credit" },
    { label: "let dependent XP ride along with a held completion",
      find: "if(strippedCompletion){",
      replace: "if(false){",
      mustFail: "#867 disputed quest/arc credit" }
  ]
});
rc |= sabotage.prove({
  file: "tag_table.js", command: ["node", ["dev/run-tests.js", "#867 progress holds without losing the scene"]],
  cases: [
    { label: "drop same-turn born+closed quest step recording",
      find: "if(_qsArch&&qsDone&&R.questsBorn&&R.questsBorn[qsTitle.toLowerCase()]&&R.questsClosed&&R.questsClosed[qsTitle.toLowerCase()]){",
      replace: "if(false){",
      mustFail: "#867 quest created and completed in one reply" },
    { label: "leak raw QUEST tag instruction into player muts",
      find: 'R.muts.push("⚠ Quest \'"+qTitle+"\' "+_aw.phrase+" — not re-registered");',
      replace: 'R.muts.push("⚠ Quest \'"+qTitle+"\' "+_aw.phrase+" — not re-registered (re-offer with [QUEST:"+qTitle+"|offered])");',
      mustFail: "#867 player-facing quest and act refusals" }
  ]
});
process.exitCode = rc;
