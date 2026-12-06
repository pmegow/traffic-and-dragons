// dev/sabotage-834-harness-roll.js — proves the #834 guards: the playtest harness rolls a waiting check (the pure pick,
// both drivers, the roll card's own button, a refused roll said), and raw replies count as an unsaved corpus that a new run
// does not start over. Each clause runs its own test of dev/tests-834-harness-roll.js through --only.
//   node dev/sabotage-834-harness-roll.js
var sabotage = require("./sabotage.js");
var P = "FAIL #834 harness: ", CMD = ["node", ["dev/tests-834-harness-roll.js"]];
var T1 = P + "a waiting check is rolled, whatever else the state says",
  T2 = P + "the committed-turn driver rolls the check and never types over it",
  T3 = P + "the batch driver rolls the check too",
  T4 = P + "with the roll card on screen the harness clicks its Roll button, as the player does",
  T5 = P + "a roll the engine refused is an error, never a logged turn",
  T6 = P + "raw replies count as unsaved, not the turn log alone",
  T7 = P + "a run does not start over an earlier run's replies";
process.exit(sabotage.prove({ file: "dev/playtest-harness.js", command: CMD, only: P, cases: [
  { label: "a waiting check is not picked", find: 'if(st.pendingCheck)return {text:"Roll the waiting check: "', replace: 'if(false)return {text:"Roll the waiting check: "', mustFail: T1 },
  { label: "the state digest never reports the check", find: "pendingCheck:w.pendingCheck?{label:w.pendingCheck.label}:null,/* #834 */", replace: "", mustFail: T2 },
  { label: "the roll is typed as an action", find: 'if(pick.kind!=="roll"){await sendAction(pick.text);return pick;}', replace: "if(true){await sendAction(pick.text);return pick;}", mustFail: T2 },
  { label: "buttons are waited for under a roll card", find: "var acts=checkWaiting()?[]:await waitForActions(30000);", replace: "var acts=await waitForActions(30000);", mustFail: T2 },
  { label: "the committed-turn driver types on its own", find: "var _pick = await ptAct(); var actionText = _pick.text;", replace: "var _pick = ptPick(await waitForActions(30000)); var actionText = _pick.text; await sendAction(actionText);", mustFail: T2 },
  { label: "the batch driver types on its own", find: "var _pick2 = await ptAct(); var actionText = _pick2.text;", replace: "var _pick2 = ptPick(await waitForActions(30000)); var actionText = _pick2.text; await sendAction(actionText);", mustFail: T3 },
  { label: "the roll card's button is passed over", find: 'if(rb&&typeof rb.click==="function")rb.click();else rollPendingCheck();', replace: "rollPendingCheck();", mustFail: T4 },
  { label: "a refused roll is logged as a turn", find: 'if(checkWaiting()===chk)throw new Error(', replace: "if(false)throw new Error(", mustFail: T5 },
  { label: "raw replies are not counted", find: "return {log:l,raw:r,any:l+r>0};", replace: "return {log:l,raw:r,any:l>0};", mustFail: T6 },
  { label: "a run starts over an earlier run's replies", find: 'if(un.any)return "refused: the corpus holds "', replace: 'if(false)return "refused: the corpus holds "', mustFail: T7 }
] }) ? 1 : 0);
