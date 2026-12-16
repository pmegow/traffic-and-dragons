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
var TITLE = "#861 a quest opened under the act's name";
rc |= sabotage.prove({
  file: "story-progress.js", command: ["node", ["dev/run-tests.js", "#867 progress holds without losing the scene"]],
  cases: [
    { label: "#861 the act's name is kept on the quest", find: "var _named=questActTitleFix(text);text=_named.text;", replace: "var _named={filed:\"\"};", mustFail: TITLE },
    { label: "#861 the first of two live arcs is taken", find: "to=live.length===1&&live[0].title", replace: "to=live.length&&live[0].title", mustFail: TITLE },
    { label: "#861 a quest that bears the act's name is renamed under it", find: "if(named(log.concat(past),from)||(", replace: "if((", mustFail: TITLE },
    { label: "#861 a finished quest is opened again", find: "||(named(past,arcKey)&&!named(log,arcKey))", replace: "", mustFail: TITLE },
    { label: "#861 every quest is the arc's", find: "return skeletonTitleKey(t)===from?\"[\"+key", replace: "return true?\"[\"+key", mustFail: TITLE },
    { label: "#861 a later step keeps the act's name", find: "  if(!open&&!named(log,arcKey))return out;", replace: "  if(!open)return out;", mustFail: TITLE },
    { label: "#861 nothing is said", find: "  if(open)out.filed=", replace: "  if(false)out.filed=", mustFail: TITLE }
  ]
});
rc |= sabotage.prove({
  file: "game.js", command: ["node", ["dev/run-tests.js", "#867 progress holds without losing the scene"]],
  cases: [{ label: "#861 the commit does not tell the Console", find: "if(o.progress.filed&&typeof showToast===\"function\")showToast(o.progress.filed);", replace: "", mustFail: TITLE }]
});
rc |= sabotage.prove({
  file: "api.js", command: ["node", ["dev/run-tests.js", "#867 progress holds without losing the scene"]],
  cases: [
    { label: "#861 a slow scene may be closed", find: " A slow scene is never a reason to close an arc.", replace: "", mustFail: "#861 the pacing note asks" },
    { label: "#861 a promise closes an arc", find: " — a promise, a plan or someone agreeing to do it is not yet the outcome", replace: "", mustFail: "#861 the pacing note asks" }
  ]
});
process.exitCode = rc;
