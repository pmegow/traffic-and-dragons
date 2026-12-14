// dev/sabotage-869-judge.js — proves the #869 step 1 and step 6 guards: the mechanical checks on a judged row, the
// permit before a commit, what is sent, the envelope, the two doors and their loud failures, the wiring, and the
// rule that an unverifiable private directive is set aside alone. Each clause runs its own test.
//   node dev/sabotage-869-judge.js
var sabotage = require("./sabotage.js");
var P = "FAIL #869 judge ", CMD = ["node", ["dev/tests-869-knowledge-judge.js"]];
var T1 = P + "the gap this closes: the word lists see no discovery in a pulse check, a verified quote records it, and a draft writes nothing",
  T2 = P + "each judged row is checked alone: an invented quote, a locked fact, an absent observer, a question, a state that is no state",
  T3 = P + "a companion learns apart from the hero only when the quoted sentence names that companion",
  T4 = P + "a failed roll confirms nothing, and typographic quotes or emphasis marks do not hide a true quote",
  T5 = P + "the envelope is read whole or refused: prose, a bare list, a stray field, too many rows, a cut answer, an oversized one",
  T6 = P + "the permit: a reply the local check refuses passes only with the hero's verified confirmation of that very fact",
  T7 = P + "a locked fact is never permitted and never asked about, alone or beside an eligible one",
  T8 = P + "what is sent: eligible facts the hero has not confirmed, those at risk first, within the caps; a locked secret never leaves",
  T9 = P + "before the commit: asked only when the local check would refuse for a fact a confirmation could settle; a failure changes no verdict",
  T10 = P + "after the commit: what the scene established is recorded once through the plan; nothing owed, nothing asked; a failure writes nothing",
  T11 = P + "an answer that arrives in another campaign is dropped, said, and writes in neither",
  T12 = P + "wiring: both doors stand at the turn and the opening, the rows reach the review and the commit, and the file is loaded and shipped";
var rows = [
  { label: "a row confirms from a quote the scene does not hold", find: 'if(knowledgeQuoteKey(prose).indexOf(quote)<0)return "quote not in the scene";', replace: "", mustFail: T2 },
  { label: "a locked fact can be judged", find: 'if(!knowledgeOpen(ws,f))return "fact not yet eligible";', replace: "", mustFail: T2 },
  { label: "an absent character learns", find: 'if(!knowledgeObserver(ws,row.who))return "observer not present";', replace: "", mustFail: T2 },
  { label: "a question confirms", find: 'if(row.state==="confirmed"&&(knowledgeFailedRoll(text)||quote.indexOf("?")>=0))', replace: 'if(row.state==="confirmed"&&(knowledgeFailedRoll(text)))', mustFail: T2 },
  { label: "a failed roll confirms", find: 'if(row.state==="confirmed"&&(knowledgeFailedRoll(text)||quote.indexOf("?")>=0))', replace: 'if(row.state==="confirmed"&&(quote.indexOf("?")>=0))', mustFail: T4 },
  { label: "a quote of any length or with a tag in it is taken", find: 'if(quote.length<8||row.quote.length>360||/[\\[\\]|\\r\\n]/.test(row.quote))return "quote out of bounds";', replace: "", mustFail: T4 },
  { label: "typographic quotes hide a true quote", find: '.replace(/[\\u201c\\u201d]/g,\'"\')', replace: "", mustFail: T4 },
  { label: "a companion's row need not name the companion", find: 'if(row.who!=="hero"&&quote.indexOf(row.who)<0)return "quote does not name the observer";', replace: "", mustFail: T3 },
  { label: "a suspicion permits a spoiler", find: 'r.who==="hero"&&r.state==="confirmed"&&typeof r.quote', replace: 'r.who==="hero"&&typeof r.quote', mustFail: T6 },
  { label: "a companion's knowledge permits a spoiler", find: 'r&&r.ref===f.ref&&r.who==="hero"&&', replace: "r&&r.ref===f.ref&&", mustFail: T6 },
  { label: "a row for another fact permits", find: "return r&&r.ref===f.ref&&", replace: "return r&&", mustFail: T6 },
  { label: "the permit ignores what the reply says", find: "&&scene.indexOf(knowledgeQuoteKey(r.quote))>=0;", replace: ";", mustFail: T6 },
  { label: "the judge is asked about a locked fact", find: "if(readOnly||knowledgeFailedRoll(text)||!knowledgeOpen(ws,f))locked=true;else ask.push(f.ref);", replace: "ask.push(f.ref);", mustFail: T7 },
  { label: "the plan does not file judged rows", find: "try{knowledgeLearn(found,row.who,row.state,knowledgeQuoteKey(row.quote),turn);}catch(e){if(!e.disclosure)throw e;}", replace: "", mustFail: T1 },
  { label: "the plan files a row without checking it", find: "if(knowledgeJudgeRow(ws,reg,text,prose,row))return;", replace: "", mustFail: T4 }
];
var judge = [
  { label: "a locked fact is sent", find: "out.indexOf(f)>=0||knowledgeKnown(f)||!knowledgeOpen(ws,f))return;", replace: "out.indexOf(f)>=0||knowledgeKnown(f))return;", mustFail: T8 },
  { label: "a confirmed fact is asked again", find: "out.indexOf(f)>=0||knowledgeKnown(f)||!knowledgeOpen(ws,f))return;", replace: "out.indexOf(f)>=0||!knowledgeOpen(ws,f))return;", mustFail: T8 },
  { label: "the request is uncapped", find: "if(out.length>=KNOWLEDGE_JUDGE_FACTS||out.indexOf(f)>=0", replace: "if(out.indexOf(f)>=0", mustFail: T8 },
  { label: "the scene is sent with its tags", find: 'return cleanTxt(String(text||"")).trim().slice(0,KNOWLEDGE_JUDGE_SCENE);', replace: 'return String(text||"").trim().slice(0,KNOWLEDGE_JUDGE_SCENE);', mustFail: T8 },
  { label: "the request carries a durable id", find: "var row={ref:f.ref,fact:f.fact};", replace: "var row={ref:f.ref,fact:f.fact,uuid:f.uuid};", mustFail: T8 },
  { label: "a row for a fact that was not sent is read", find: 'if(!why&&!sent[row.ref])why="fact was not asked";', replace: "", mustFail: T2 },
  { label: "a repeated row is read twice", find: 'if(!why&&seen[row.ref+"|"+row.who])why="repeated row";', replace: "", mustFail: T2 },
  { label: "a cut answer is parsed", find: 'if(finish&&(finish.cut||finish.cap))return refuse("the discovery answer ended early");', replace: "", mustFail: T5 },
  { label: "a stray field is tolerated", find: 'if(keys.length!==1||keys[0]!=="found"||!Array.isArray(obj.found))', replace: "if(!Array.isArray(obj.found))", mustFail: T5 },
  { label: "any number of rows is read", find: 'if(obj.found.length>KNOWLEDGE_JUDGE_ROWS)return refuse(', replace: "if(false)return refuse(", mustFail: T5 },
  { label: "the first door asks on every reply", find: "if(!ev.risk||!ev.ask.length)return null;", replace: "", mustFail: T9 },
  { label: "a failed ask is silent", find: 'knowledgeJudgeSay("the scene could not be read for discoveries: "+((e&&e.message)||e)+". Nothing was recorded; the local checks stand.");', replace: "", mustFail: T9 },
  { label: "the request is billed as a turn", find: "kind:KNOWLEDGE_JUDGE_USAGE,noRetry:true}", replace: "noRetry:true}", mustFail: T9 },
  { label: "the second door asks again after the first", find: "if(judged||!ws||!ws.knowledge)return null;", replace: "if(!ws||!ws.knowledge)return null;", mustFail: T10 },
  { label: "a recorded discovery is not saved", find: '    if(typeof saveAll==="function")saveAll();\n    return rows;', replace: "    return rows;", mustFail: T10 },
  { label: "a scene of one word is sent", find: "if(scene.length<KNOWLEDGE_JUDGE_SCENE_MIN||", replace: "if(", mustFail: T10 },
  { label: "an answer lands in another campaign", find: 'if(!campaignStill(mark,"the discovery check")||worldState!==ws){', replace: "if(false){", mustFail: T11 }
];
var game = [
  { label: "a turn never asks at risk", find: "    if(!isTT)_disc.judged=await knowledgeJudgeAtRisk(resp);", replace: "    ", mustFail: T12 },
  { label: "the rows never reach the review", find: "reviewDisclosure(resp,false,_disc&&_disc.judged);", replace: "reviewDisclosure(resp);", mustFail: T12 },
  { label: "a turn never settles", find: '      if(typeof knowledgeSettle==="function")await knowledgeSettle(resp,_disc.judged);', replace: "      ", mustFail: T12 },
  { label: "the opening never settles", find: '    if(typeof knowledgeSettle==="function")await knowledgeSettle(resp,_openDisc.judged);', replace: "    ", mustFail: T12 },
  { label: "the commit does not file the rows", find: "?0:1),o.judged);", replace: "?0:1));", mustFail: T12 },
  { label: "the commit reviews without the rows", find: "  reviewDisclosure(resp,false,opts&&opts.judged);", replace: "  reviewDisclosure(resp);", mustFail: T12 }
];
var page = [{ label: "the game does not load the file", find: '<script src="knowledge-judge.js"></script>', replace: "", mustFail: T12 }];
var shell = [{ label: "the offline shell lacks the file", find: '  "/knowledge-judge.js",', replace: "", mustFail: T12 }];
/* step 6, guarded by the engine suite's section */
var ENGINE = ["node", ["dev/run-tests.js", "#869 knowledge registry"]];
var aside = [
  { label: "one unverifiable directive refuses the whole reply", find: "      if(!e.disclosure)throw e;\n      if(out)out.skipped.push(a[0]);", replace: "      throw e;", mustFail: "#869 private batch failure leaves IDs" },
  { label: "a directive refused after it wrote stays written", find: "var trial=JSON.parse(JSON.stringify(reg)),mine=", replace: "var trial=reg,mine=", mustFail: "#869 a private proposal cannot use a later link" },
  { label: "a hedged quote confirms through a directive", find: "return line.indexOf(quote)>=0&&(!knowledgeUncertain(line)||op===\"suspect\")&&", replace: "return line.indexOf(quote)>=0&&", mustFail: "#869 a failed roll or hedged claim" }
];
var ride = [
  { label: "a set-aside directive still rides to the commit", find: "clean.knowledge=sorted.kept;", replace: "clean.knowledge=proposal.ops;", mustFail: "#869 beliefs are separate per observer" }
];
var failed = sabotage.prove({ file: "knowledge.js", command: CMD, only: P, cases: rows });
if (!failed) failed = sabotage.prove({ file: "knowledge-judge.js", command: CMD, only: P, cases: judge });
if (!failed) failed = sabotage.prove({ file: "game.js", command: CMD, only: P, cases: game });
if (!failed) failed = sabotage.prove({ file: "index.html", command: CMD, only: P, cases: page });
if (!failed) failed = sabotage.prove({ file: "sw.js", command: CMD, only: P, cases: shell });
if (!failed) failed = sabotage.prove({ file: "knowledge.js", command: ENGINE, cases: aside });
if (!failed) failed = sabotage.prove({ file: "story-disclosure.js", command: ENGINE, cases: ride });
process.exit(failed ? 1 : 0);
