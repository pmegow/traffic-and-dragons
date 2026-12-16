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
rc |= sabotage.prove({
  file: "tag_table.js", command: ["node", ["dev/run-tests.js", "#867 progress holds without losing the scene"]],
  cases: [{ label: "#861 the arc wall loses a quest's other name", find: "questKeepFiledAs(_wq);", replace: "", mustFail: "#861 a filed quest keeps its other name" }]
});
var TITLE = "#861 a quest opened under the act's name", TITLE2 = "#861 the correction never costs a reply", TITLE3 = "#861 a filed quest keeps its other name";
rc |= sabotage.prove({
  file: "story-progress.js", command: ["node", ["dev/run-tests.js", "#867 progress holds without losing the scene"]],
  cases: [
    { label: "#861 the act's name is kept on the quest", find: "var _named=questActTitleFix(text);text=_named.text;", replace: "var _named={filed:\"\"};", mustFail: TITLE },
    { label: "#861 the first of two live arcs is taken", find: "to=live.length===1&&live[0].title", replace: "to=live.length&&live[0].title", mustFail: TITLE },
    { label: "#861 a quest that bears the act's name is renamed under it", find: "||known(actKey)||known(arcKey)", replace: "||known(arcKey)", mustFail: TITLE },
    { label: "#861 a finished quest is opened again", find: "||known(actKey)||known(arcKey)", replace: "||known(actKey)", mustFail: TITLE },
    { label: "#861 every quest is the arc's", find: "return key(t)===actKey?", replace: "return true?", mustFail: TITLE },
    { label: "#861 a later step keeps the act's name", find: "    if(!k||known(k))return null;", replace: "    return null;", mustFail: TITLE },
    { label: "#861 nothing is said", find: "filed:\"Quest filed under", replace: "filed:\"\"&&\"Quest filed under", mustFail: TITLE },
    { label: "#861 the new title may give a secret away", find: "  if(typeof disclosureRisk===\"function\"&&disclosureRisk(next,false))return out;\n", replace: "", mustFail: TITLE2 },
    { label: "#861 the arc's quest opened in the same reply is written over", find: "return x.key===arcKey||", replace: "return ", mustFail: TITLE2 },
    { label: "#861 a quest is filed under an arc that ends in the reply", find: "(QUEST|ARC_COMPLETE|ACT_COMPLETE):([^|\\]]+)(?:\\|([^|\\]]*))?/g", replace: "(QUEST):([^|\\]]+)(?:\\|([^|\\]]*))?/g", mustFail: TITLE2 },
    { label: "#861 a quest is filed beside a close of the act's name", find: "||(x.key===actKey&&!x.opens);", replace: ";", mustFail: TITLE2 },
    { label: "#861 a new quest beside the close is the closed one", find: "if(opened&&closes(opened))opened=null;", replace: "", mustFail: TITLE2 },
    { label: "#861 accepted is no opening", find: "(?:active|accepted|offered)\\s*$/i,tags", replace: "(?:active|offered)\\s*$/i,tags", mustFail: TITLE2 },
    { label: "#861 a quest under way is an offer again", find: "(opens&&q.status===\"active\"?\"active\":st)", replace: "st", mustFail: TITLE3 },
    { label: "#861 the next arc's quest is written over the old one", find: "cur=L.filter(inPlay)[0],old", replace: "cur=L[0],old", mustFail: TITLE3 },
    { label: "#861 a late echo of the old close ends the new quest", find: "if(kind===\"QUEST\"&&A[0]&&turn-A[0].turn<=2)return A[0];", replace: "", mustFail: TITLE3 },
    { label: "#861 every close is the old quest's", find: "turn-A[0].turn<=2", replace: "true", mustFail: TITLE3 },
    { label: "#861 a finished quest opens again under its other name", find: "var opened=cur||old;", replace: "var opened=cur;", mustFail: TITLE3 },
    { label: "#861 a settled reply is given a title that costs it", find: "disclosureRisk(next,false))return out;\n  return", replace: "disclosureRisk(next,false)&&!disclosureRisk(text,false))return out;\n  return", mustFail: TITLE3 },
    { label: "#861 a quest that was not filed is announced", find: "else progress.filed=\"\";", replace: "", mustFail: TITLE2 }
  ]
});
rc |= sabotage.prove({
  file: "game.js", command: ["node", ["dev/run-tests.js", "#867 progress holds without losing the scene"]],
  cases: [{ label: "#861 the commit does not keep what the story calls the quest", find: "if(o.progress&&typeof questFiledAs===\"function\")questFiledAs(o.progress);", replace: "", mustFail: TITLE },
    { label: "#861 the commit does not tell the Console", find: "if(o.progress.filed&&typeof showToast===\"function\")showToast(o.progress.filed);", replace: "", mustFail: TITLE }]
});
rc |= sabotage.prove({
  file: "api.js", command: ["node", ["dev/run-tests.js", "#867 progress holds without losing the scene"]],
  cases: [
    { label: "#861 an archived quest loses its other name", find: "if(q.filedAs&&memory.quests[q.title])", replace: "if(false)", mustFail: TITLE3 },
    { label: "#861 a dropped quest loses its other name", find: "by:\"player\"};questKeepFiledAs(q);", replace: "by:\"player\"};", mustFail: TITLE3 },
    { label: "#861 a slow scene may be closed", find: " A slow scene is never a reason to close an arc.", replace: "", mustFail: "#861 the pacing note asks" },
    { label: "#861 the arc closes and its quest is left open", find: "close its quest and emit [ARC_COMPLETE:title] in the same reply", replace: "emit [ARC_COMPLETE:title]", mustFail: "#861 the pacing note asks" },
    { label: "#861 a promise closes an arc", find: " — a promise, a plan or someone agreeing to do it is not yet the outcome", replace: "", mustFail: "#861 the pacing note asks" }
  ]
});
process.exitCode = rc;
