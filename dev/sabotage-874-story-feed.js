// dev/sabotage-874-story-feed.js — proves the #874 guards: the one predicate that says what of the skeleton is in the
// GM's prompt (held to the block by a derived test), the private note that never prints a locked fact whose text was
// not sent (R1), the check that refuses only a flat statement of such a fact (R2), and a later act sent by its title
// alone behind one switch (R5). Each clause runs its own test.
//   node dev/sabotage-874-story-feed.js
var sabotage = require("./sabotage.js");
var P = "FAIL #874 ", CMD = ["node", ["dev/tests-874-story-feed.js"]];
var TP = P + "one predicate says what of the skeleton is in the prompt, and it answers exactly as the block prints, field by field",
  T1 = P + "R1: the private note never prints a locked fact whose text the GM was not sent; every other fact is printed as before",
  T2 = P + "R2: a locked fact the GM was never sent refuses a flat statement only; a question, a hedge and a denial pass, in prose and on a button",
  TS = P + "R2: a locked fact the GM does hold stays strict, and so does an authored held fact",
  T5 = P + "R5: a later act is sent by its title alone; the act in play and a finished act keep their goal; one switch puts the goals back",
  TW = P + "wiring: the suite is in the gate, and the note and the check read the one predicate";
var prompt = [
  { label: "the predicate says the premise is withheld", find: "  if(path===\"premise\")return true;\n  var m=/^acts", replace: "  if(path===\"premise\")return false;\n  var m=/^acts", mustFail: TP },
  { label: "the predicate says a turning point is sent for an act not in play", find: "||act.status===\"completed\":on;", replace: "||act.status===\"completed\":true;", mustFail: TP },
  { label: "a later act's goal is sent", find: "?LATER_ACT_GOALS||on||act.status===\"completed\":on;", replace: "?true:on;", mustFail: T5 },
  { label: "a finished act loses its goal", find: "?LATER_ACT_GOALS||on||act.status===\"completed\":on;", replace: "?LATER_ACT_GOALS||on:on;", mustFail: T5 },
  { label: "the switch does not put the goals back", find: "?LATER_ACT_GOALS||on||", replace: "?on||", mustFail: T5 },
  { label: "the block prints every act's goal whatever the predicate says", find: "lines.push(label+(skeletonTextSent(sk,\"acts.\"+i+\".goal\")?\" — Goal: \"+act.goal:\"\"));", replace: "lines.push(label+\" — Goal: \"+act.goal);", mustFail: T5 },
  { label: "the predicate says an arc of an act not in play is sent", find: "  if(!arc||!on)return false;", replace: "  if(!arc)return false;", mustFail: TP },
  { label: "the predicate says the hint of an unopened arc is sent", find: "(m[3]===\"dnaHint\"||m[3]===\"reward\")&&arc.status===\"active\";", replace: "(m[3]===\"dnaHint\"||m[3]===\"reward\");", mustFail: TP },
  { label: "the predicate says an arc's objective is withheld", find: "  return m[3]===\"objective\"||(m[3]===\"dnaHint\"", replace: "  return (m[3]===\"dnaHint\"", mustFail: TP },
  { label: "the block prints the hint of every arc of the act in play", find: "+(arc.status===\"active\"&&arc.dnaHint?\"\\n    HOW TO RUN THIS ARC: \"", replace: "+(arc.dnaHint?\"\\n    HOW TO RUN THIS ARC: \"", mustFail: TP },
  { label: "the block stops printing the turning point of the act in play", find: "      lines.push(\"  Turning point (end of act): \"+act.turningPoint);", replace: "", mustFail: TP }
];
var registry = [
  { label: "an authored held fact counts as never sent", find: "  return f.source.kind===\"extracted\"&&!knowledgeOpen(ws,f)&&!skeletonTextSent(", replace: "  return !knowledgeOpen(ws,f)&&!skeletonTextSent(", mustFail: T1 },
  { label: "an open fact counts as never sent", find: "f.source.kind===\"extracted\"&&!knowledgeOpen(ws,f)&&!skeletonTextSent(", replace: "f.source.kind===\"extracted\"&&!skeletonTextSent(", mustFail: T1 },
  { label: "a locked fact the GM holds counts as never sent", find: "&&!knowledgeOpen(ws,f)&&!skeletonTextSent(ws.skeleton,f.source.path);", replace: "&&!knowledgeOpen(ws,f);", mustFail: T1 },
  { label: "the private note prints a fact the GM was never sent", find: "if(!open&&(f.source.kind===\"npc\"||knowledgeUnsent(ws,f)))return;", replace: "if(!open&&(f.source.kind===\"npc\"))return;", mustFail: T1 },
  { label: "a hedge at a fact the GM was never sent is refused", find: "if(knowledgeMatch(f,s)&&(strict||!knowledgeUncertain(s)))told.push(n);", replace: "if(knowledgeMatch(f,s)&&(!knowledgeOpen(ws,f)||!knowledgeUncertain(s)))told.push(n);", mustFail: T2 },
  { label: "a question on a button about a fact the GM was never sent is refused", find: "return knowledgeMatch(f,tag)&&!(soft&&knowledgeUncertain(tag));", replace: "return knowledgeMatch(f,tag);", mustFail: T2 },
  { label: "a flat statement of a fact the GM was never sent passes", find: "if(knowledgeMatch(f,s)&&(strict||!knowledgeUncertain(s)))", replace: "if(knowledgeMatch(f,s)&&(strict||!soft&&!knowledgeUncertain(s)))", mustFail: T2 },
  { label: "a statement on a button about a fact the GM was never sent passes", find: "knowledgeMatch(f,tag)&&!(soft&&knowledgeUncertain(tag))", replace: "knowledgeMatch(f,tag)&&!soft", mustFail: T2 },
  { label: "a hedge at a locked fact the GM holds passes", find: ",strict=!knowledgeOpen(ws,f)&&!soft;", replace: ",strict=false;", mustFail: TS },
  { label: "a hedge at an open fact is refused", find: ",strict=!knowledgeOpen(ws,f)&&!soft;", replace: ",strict=!soft;", mustFail: TS }
];
var switches = [
  { label: "the switch ships on", find: "var LATER_ACT_GOALS=false;", replace: "var LATER_ACT_GOALS=true;", mustFail: T5 }
];
var gate = [
  { label: "the suite is not in the gate", find: '  "dev/tests-874-story-feed.js",/*', replace: "  /*", mustFail: TW }
];
var failed = sabotage.prove({ file: "api.js", command: CMD, only: P, cases: prompt });
if (!failed) failed = sabotage.prove({ file: "knowledge.js", command: CMD, only: P, cases: registry });
if (!failed) failed = sabotage.prove({ file: "globals.js", command: CMD, only: P, cases: switches });
if (!failed) failed = sabotage.prove({ file: "dev/run-standalone-suites.js", command: CMD, only: P, cases: gate });
process.exit(failed ? 1 : 0);
