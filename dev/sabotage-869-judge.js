// dev/sabotage-869-judge.js — proves the #869 step 1 and step 6 guards: the mechanical checks on a judged row, the
// permit before a commit, what is sent, the envelope, the two doors and their loud failures, the wiring, and the
// rule that an unverifiable private directive is set aside alone. Each clause runs its own test.
//   node dev/sabotage-869-judge.js
var sabotage = require("./sabotage.js");
var P = "FAIL #869 judge ", CMD = ["node", ["dev/tests-869-knowledge-judge.js"]];
var T1 = P + "the gap this closes: the word lists see no discovery in a pulse check, a verified quote records it, and a draft writes nothing",
  T2 = P + "each judged row is checked alone: an invented quote, an absent observer, a question, a state that is no state; a locked fact's row is carried for the door after the commit",
  TQ = P + "a quote is whole sentences of the scene: a clause lifted out of a denial, a hedge or a question establishes nothing",
  TR = P + "a fact read out of an act the story has not reached is locked everywhere: the GM's brief, the local checks, a directive and the judge",
  TA = P + "a fact read out of an arc the story has not opened is locked the same way, and what was said before the arc opened proves nothing",
  TS = P + "one verdict for the permit and the block: a sentence the judge reads as someone learning or suspecting the fact is not a spoiler, and the fact stays unconfirmed",
  TV = P + "a verdict covers the sentence it quotes where it stands: never a twin elsewhere, never a statement for a question; each stating sentence may have its own row",
  TH = P + "after the ask the labels are held with the rows in hand: one premature label no longer costs a scene the judge settled",
  T3 = P + "a companion learns apart from the hero only when the quoted sentence names that companion",
  T4 = P + "a failed roll confirms nothing, and typographic quotes or emphasis marks do not hide a true quote",
  T5 = P + "the envelope is read whole or refused: prose, a bare list, a stray field, too many rows, a cut answer, an oversized one",
  T6 = P + "the permit: a reply the local check refuses passes only with the hero's verified confirmation of that very fact",
  T7 = P + "a locked fact is never permitted, and no request is made to save a reply that states it, alone or beside an eligible one",
  T8 = P + "what is sent: the facts the hero has not confirmed, those at risk first, the eligible before the locked, within the caps; never a durable id",
  /* owner 2026-12-15: a discovery the player was shown is recorded while its fact is locked */
  TSHOWN = P + "a discovery the player was shown is recorded while its fact is locked: asked after the eligible facts, filed only after the scene is shown, and it permits nothing before",
  T890 = P + "row 890: an open fact that names someone of the cast is confirmed only by a scene that names or describes that person; else it is a suspicion",
  R890T = P + "review 890: only a death asks who is in the scene, and it asks for the one who died",
  R890P = P + "review 890: the dead are in the scene by name or alias, in the prose or a tag but not a button; by the noun or two words of the description; the mask's stranger is nobody in particular",
  R890C = P + "review 890: a scene that proves the forgery with the letter in hand is not refused before the commit, whatever the reply adds",
  T894 = P + "row 894: a shared surname names the dead when its sentence states the death and nobody else of that name is in the scene",
  T894C = P + "row 894: the judge is told how the scene may speak of a person whose name the story has not given",
  T891 = P + "row 891: the judge is told whom a secret that opens with a pronoun is about",
  TANCHOR = P + "a locked fact is confirmed only by a sentence that states it; any other confirmation is kept as a suspicion",
  TW2 = P + "review W2: a held fact the hero has confirmed is no longer ordered held; one only suspected, and every other held fact, still is",
  TSETTLE = P + "the door after the commit asks about a locked fact and files it; rows the first door carried are filed with no second request; a fact the GM was never sent stays out of its note; the switch puts the old rule back",
  T9 = P + "before the commit: asked only when the local check would refuse for a fact a confirmation could settle; a failure changes no verdict",
  T10 = P + "after the commit: what the scene established is recorded once through the plan; nothing owed, nothing asked; a failure writes nothing",
  T11 = P + "an answer that arrives in another campaign is dropped, said, and writes in neither",
  T12 = P + "wiring: both doors stand at the turn and the opening, the rows reach the review and the commit, and the file is loaded and shipped";
var rows = [
  { label: "a row confirms from a quote the scene does not hold", find: 'if(!span)return "quote is not a whole sentence of the scene";', replace: "", mustFail: T2 },
  { label: "a fact of an unreached act is open", find: 'g.arc==null?a.status==="active":', replace: "g.arc==null?true:", mustFail: TR },
  { label: "a completed act locks its facts again", find: 'return !!a&&(a.status==="completed"||(g.arc==null?', replace: "return !!a&&((g.arc==null?", mustFail: TR },
  { label: "an act the skeleton no longer holds opens its facts", find: 'return !!a&&(a.status==="completed"||(g.arc==null?', replace: 'return !a||(a.status==="completed"||(g.arc==null?', mustFail: TR },
  { label: "a fact the engine read out of the story's text has no gate", find: "return m?{act:+m[1],arc:m[2]==null?null:+m[2]}:null;", replace: "return null;", mustFail: TR },
  { label: "a fact of an unopened arc is gated by its act alone", find: "(?:arcs\\.(\\d+)\\.)?/.exec(", replace: "/.exec(", mustFail: TA },
  { label: "a completed act keeps a pending arc's fact locked", find: 'return !!a&&(a.status==="completed"||(g.arc==null?', replace: "return !!a&&((g.arc==null?", mustFail: TA },
  { label: "an arc the act no longer holds opens its facts", find: '!!r&&(r.status==="active"||r.status==="completed")));', replace: '(!r||r.status==="active"||r.status==="completed")));', mustFail: TA },
  { label: "a completed arc locks its facts again", find: '!!r&&(r.status==="active"||r.status==="completed")));', replace: '!!r&&r.status==="active"));', mustFail: TA },
  { label: "a line written before the arc opened proves a fact of that arc", find: "var g=knowledgeGate(f);\n      if(g&&g.arc!=null){", replace: "var g=f.gate;\n      if(g&&g.arc!=null){", mustFail: TA },
  { label: "the GM is told a fact of an unreached act is eligible", find: "open=knowledgeOpen(ws,f),hero=f.observers.hero;", replace: "open=!f.gate||knowledgeOpen(ws,f),hero=f.observers.hero;", mustFail: TR },
  { label: "the word lists permit a fact of an unreached act", find: "if(known||!readOnly&&!knowledgeFailedRoll(text)&&knowledgeOpen(ws,f)&&(sentences.some(", replace: "if(known||!readOnly&&!knowledgeFailedRoll(text)&&(!f.gate||knowledgeOpen(ws,f))&&(sentences.some(", mustFail: TR },
  { label: "the word lists record a fact of an unreached act", find: "if(!knowledgeFailedRoll(text)&&knowledgeOpen(ws,f)&&knowledgeProof(f,line)){", replace: "if(!knowledgeFailedRoll(text)&&(!f.gate||knowledgeOpen(ws,f))&&knowledgeProof(f,line)){", mustFail: TR },
  { label: "a guess at a locked fact the GM holds is no risk when its gate is not stored", find: ",strict=!knowledgeOpen(ws,f)&&!soft;", replace: ",strict=f.gate&&!knowledgeOpen(ws,f)&&!soft;", mustFail: TA },
  { label: "a fact of an unreached act is worth asking about", find: "var barred=readOnly||knowledgeFailedRoll(text)||!knowledgeOpen(ws,f);", replace: "var barred=readOnly||knowledgeFailedRoll(text)||f.gate&&!knowledgeOpen(ws,f);", mustFail: TR },
  { label: "a judged row files a fact of an unreached act", find: 'if(!knowledgeOpen(ws,f)&&!(shown&&KNOWLEDGE_SHOWN_LOCKED))return "fact not yet eligible";', replace: 'if(f.gate&&!knowledgeOpen(ws,f)&&!(shown&&KNOWLEDGE_SHOWN_LOCKED))return "fact not yet eligible";', mustFail: TR },
  { label: "the GM's own confirmation of a fact of an unreached act is set aside", find: 'if(op==="confirm"&&(knowledgeFailedRoll(text)||!knowledgeOpen(ws,f))){var spoil', replace: 'if(op==="confirm"&&(knowledgeFailedRoll(text)||f.gate&&!knowledgeOpen(ws,f))){var spoil', mustFail: TR },
  { label: "history confirms a fact of an unreached act", find: "return !knowledgeKnown(f)&&knowledgeOpen(ws,f);});", replace: "return !knowledgeKnown(f)&&(!f.gate||knowledgeOpen(ws,f));});", mustFail: TR },
  { label: "a clause lifted out of a sentence counts as a quote", find: "if(bare(span)===want&&(!marked||asks(span)===asks(key))){", replace: "if(span.indexOf(want)>=0){", mustFail: TQ },
  { label: "a hedged sentence confirms", find: '(knowledgeFailedRoll(text)||span.indexOf("?")>=0||KNOWLEDGE_HEDGE_RE.test(span))', replace: '(knowledgeFailedRoll(text)||span.indexOf("?")>=0)', mustFail: TQ },
  { label: "a locked fact can be judged", find: 'if(!knowledgeOpen(ws,f)&&!(shown&&KNOWLEDGE_SHOWN_LOCKED))return "fact not yet eligible";', replace: "", mustFail: T2 },
  { label: "a row for a locked fact stands before the scene is shown", find: '&&!(shown&&KNOWLEDGE_SHOWN_LOCKED))return "fact not yet eligible";', replace: '&&!KNOWLEDGE_SHOWN_LOCKED)return "fact not yet eligible";', mustFail: TSHOWN },
  { label: "a row for a locked fact permits the reply that states it", find: '&&!(shown&&KNOWLEDGE_SHOWN_LOCKED))return "fact not yet eligible";', replace: '&&!KNOWLEDGE_SHOWN_LOCKED)return "fact not yet eligible";', mustFail: T7 },
  { label: "the switch does not put the old rule back", find: '&&!(shown&&KNOWLEDGE_SHOWN_LOCKED))return "fact not yet eligible";', replace: '&&!shown)return "fact not yet eligible";', mustFail: TSETTLE },
  { label: "a locked fact is confirmed by any sentence", find: '||knowledgeNamedDead(ws,f,text,prose,span):knowledgeShownAnchor(f,span))', replace: '||knowledgeNamedDead(ws,f,text,prose,span):true)', mustFail: TANCHOR },
  { label: "an eligible fact needs the word tie too", find: '||knowledgeNamedDead(ws,f,text,prose,span):knowledgeShownAnchor(f,span))', replace: '&&knowledgeShownAnchor(f,span):knowledgeShownAnchor(f,span))', mustFail: TANCHOR },
  /* row 882, W1: the sentence must state the fact */
  { label: "a sentence that shares a word with a locked fact confirms it", find: "return knowledgeSentences(span).some(function(s){return knowledgeMatch(f,s)&&!knowledgeUncertain(s);});", replace: "return knowledgeSplitWords(f.fact).some(function(w){return knowledgeSplitWords(span).indexOf(w)>=0;});", mustFail: TANCHOR },
  { label: "a sentence that shares a word with a locked fact makes it sayable", find: "return knowledgeSentences(span).some(function(s){return knowledgeMatch(f,s)&&!knowledgeUncertain(s);});", replace: "return knowledgeSplitWords(f.fact).some(function(w){return knowledgeSplitWords(span).indexOf(w)>=0;});", mustFail: TSHOWN },
  { label: "a denial of a locked fact confirms it", find: "return knowledgeMatch(f,s)&&!knowledgeUncertain(s);});\n}", replace: "return knowledgeMatch(f,s);});\n}", mustFail: TANCHOR },
  { label: "the words of a locked fact spread over two sentences confirm it", find: "return knowledgeSentences(span).some(function(s){return knowledgeMatch(f,s)&&!knowledgeUncertain(s);});", replace: "return knowledgeMatch(f,span)&&!knowledgeUncertain(span);", mustFail: TANCHOR },
  { label: "a sentence that states a locked fact does not confirm it", find: "return knowledgeSentences(span).some(function(s){return knowledgeMatch(f,s)&&!knowledgeUncertain(s);});", replace: "return false;", mustFail: TSHOWN },
  { label: "the draft ignores that the scene was shown", find: "judged,turn==null?ws.turn:turn,shown);", replace: "judged,turn==null?ws.turn:turn);", mustFail: TSHOWN },
  { label: "an absent character learns", find: 'if(!knowledgeObserver(ws,row.who))return "observer not present";', replace: "", mustFail: T2 },
  { label: "a question confirms", find: '(knowledgeFailedRoll(text)||span.indexOf("?")>=0||KNOWLEDGE_HEDGE_RE.test(span))', replace: "(knowledgeFailedRoll(text)||KNOWLEDGE_HEDGE_RE.test(span))", mustFail: T2 },
  { label: "a failed roll confirms", find: '(knowledgeFailedRoll(text)||span.indexOf("?")>=0||KNOWLEDGE_HEDGE_RE.test(span))', replace: '(span.indexOf("?")>=0||KNOWLEDGE_HEDGE_RE.test(span))', mustFail: T4 },
  { label: "a quote of any length or with a tag in it is taken", find: 'if(knowledgeQuoteKey(row.quote).length<8||row.quote.length>360||/[\\[\\]|\\r\\n]/.test(row.quote))return "quote out of bounds";', replace: "", mustFail: T4 },
  { label: "typographic quotes hide a true quote", find: '.replace(/[\\u201c\\u201d]/g,\'"\')', replace: "", mustFail: T4 },
  { label: "a companion's row need not name the companion", find: 'if(row.who!=="hero"&&span.indexOf(row.who)<0)return "quote does not name the observer";', replace: "", mustFail: T3 },
  { label: "a suspicion permits a spoiler", find: '  if(state!=="confirmed")return state;', replace: '  if(state!=="confirmed")return "confirmed";', mustFail: T6 },
  { label: "a companion's knowledge permits a spoiler", find: 'r&&r.ref===f.ref&&r.who==="hero"&&', replace: "r&&r.ref===f.ref&&", mustFail: T6 },
  { label: "a row for another fact permits", find: "return r&&r.ref===f.ref&&", replace: "return r&&", mustFail: T6 },
  { label: "the permit ignores what the reply says", find: "&&!knowledgeJudgeRow(ws,reg,text,prose,r)&&knowledgeJudgedState(", replace: "&&knowledgeJudgedState(", mustFail: T6 },
  { label: "the judge is asked about a locked fact", find: "if(barred)locked=true;else ask.push(f.ref);", replace: "ask.push(f.ref);", mustFail: T7 },
  { label: "the plan does not file judged rows", find: "try{knowledgeLearn(found,row.who,state,span,turn);}catch(e){if(!e.disclosure)throw e;}", replace: "", mustFail: T1 },
  { label: "a judged suspicion lifts nothing", find: "if(!barred&&!named&&told.every(function(n){return knowledgeJudgedCovers(ws,reg,text,prose,judged,f,n);}))return;", replace: "", mustFail: TS },
  { label: "a suspicion lifts a label", find: "if(!barred&&!named&&told.every(", replace: "if(!barred&&told.every(", mustFail: TS },
  { label: "a failed roll or a read-only surface is lifted", find: "if(!barred&&!named&&told.every(", replace: "if(!named&&told.every(", mustFail: TS },
  { label: "one quoted sentence lifts every sentence that states the fact", find: "&&!named&&told.every(function(n)", replace: "&&!named&&told.some(function(n)", mustFail: TS },
  { label: "a lifted fact is allowed everywhere", find: "knowledgeJudgedCovers(ws,reg,text,prose,judged,f,n);}))return;", replace: "knowledgeJudgedCovers(ws,reg,text,prose,judged,f,n);})){allowed.push(f.fact);return;}", mustFail: TS },
  { label: "a clue nobody reads lifts the block", find: 'var KNOWLEDGE_LIFT_STATES=["suspected","confirmed"];', replace: 'var KNOWLEDGE_LIFT_STATES=["observed","suspected","confirmed"];', mustFail: TS },
  { label: "a lifting row is not checked again", find: "KNOWLEDGE_LIFT_STATES.indexOf(r.state)<0||knowledgeJudgeRow(ws,reg,text,prose,r))return false;", replace: "KNOWLEDGE_LIFT_STATES.indexOf(r.state)<0)return false;", mustFail: TS },
  { label: "a row for another fact lifts", find: "if(!r||r.ref!==f.ref||KNOWLEDGE_LIFT_STATES", replace: "if(!r||KNOWLEDGE_LIFT_STATES", mustFail: TS },
  { label: "the quote need not hold the sentence it lifts", find: "return !!at&&at.from<=n&&n<=at.to;", replace: "return !!at;", mustFail: TS },
  { label: "a quoted question takes the statement of the same words", find: "&&(!marked||asks(span)===asks(key))", replace: "", mustFail: TV },
  { label: "a quote written as speech takes the first place", find: "if(lines[i].spoken===spoken)return {from:lines[i].n,to:lines[j].n,span:span};", replace: "", mustFail: TV },
  { label: "a verdict covers every place that has its words", find: "var at=knowledgeQuoteAt(prose,r.quote);\n    return !!at&&at.from<=n&&n<=at.to;", replace: "var at=knowledgeQuoteAt(prose,r.quote),here=knowledgeSentenceKey(knowledgeLines(prose)[n]);\n    return !!at&&at.span.indexOf(here)>=0;", mustFail: TV },
  { label: "a fumble is no failed roll", find: "failure|fail|failed|miss|fumble", replace: "failure|fail|failed|miss", mustFail: TV },
  { label: "the plan files a row without checking it", find: "if(knowledgeJudgeRow(ws,reg,text,prose,row,shown))return;", replace: "", mustFail: T4 }
];
var judge = [
  { label: "a locked fact takes an eligible fact's place", find: "  reg.facts.forEach(function(f){take(f,false);});\n  if(KNOWLEDGE_SHOWN_LOCKED)reg.facts.forEach(function(f){take(f,true);});", replace: "  if(KNOWLEDGE_SHOWN_LOCKED)reg.facts.forEach(function(f){take(f,true);});\n  reg.facts.forEach(function(f){take(f,false);});", mustFail: T8 },
  { label: "a locked fact is not asked about", find: "  if(KNOWLEDGE_SHOWN_LOCKED)reg.facts.forEach(function(f){take(f,true);});\n", replace: "", mustFail: TSHOWN },
  { label: "the switch does not stop the asking", find: "  if(KNOWLEDGE_SHOWN_LOCKED)reg.facts.forEach(", replace: "  reg.facts.forEach(", mustFail: TSETTLE },
  { label: "the envelope drops a locked fact's row", find: "var why=knowledgeJudgeRow(ws,ws.knowledge,text,scene,row,true);", replace: "var why=knowledgeJudgeRow(ws,ws.knowledge,text,scene,row);", mustFail: T2 },
  { label: "the door after the commit does not say the scene was shown", find: "draft=knowledgeJudgedDraft(ws,text,rows,ws.turn,true);", replace: "draft=knowledgeJudgedDraft(ws,text,rows,ws.turn);", mustFail: TSETTLE },
  { label: "a confirmed fact is asked again", find: "out.indexOf(f)>=0||knowledgeKnown(f)||", replace: "out.indexOf(f)>=0||", mustFail: T8 },
  { label: "the request is uncapped", find: "if(out.length>=KNOWLEDGE_JUDGE_FACTS||out.indexOf(f)>=0", replace: "if(out.indexOf(f)>=0", mustFail: T8 },
  { label: "the scene is sent with its tags", find: 'return cleanTxt(String(text||"")).trim().slice(0,KNOWLEDGE_JUDGE_SCENE);', replace: 'return String(text||"").trim().slice(0,KNOWLEDGE_JUDGE_SCENE);', mustFail: T8 },
  { label: "the request carries a durable id", find: "var row={ref:f.ref,fact:f.fact},about", replace: "var row={ref:f.ref,fact:f.fact,uuid:f.uuid},about", mustFail: T8 },
  { label: "a row for a fact that was not sent is read", find: 'if(!why&&!sent[row.ref])why="fact was not asked";', replace: "", mustFail: T2 },
  { label: "a repeated row is read twice", find: 'if(!why&&seen[place])why="repeated row";', replace: "", mustFail: T2 },
  { label: "a cut answer is parsed", find: 'if(finish&&(finish.cut||finish.cap))return refuse("the discovery answer ended early");', replace: "", mustFail: T5 },
  { label: "a stray field is tolerated", find: 'if(keys.length!==1||keys[0]!=="found"||!Array.isArray(obj.found))', replace: "if(!Array.isArray(obj.found))", mustFail: T5 },
  { label: "any number of rows is read", find: 'if(obj.found.length>KNOWLEDGE_JUDGE_ROWS)return refuse(', replace: "if(false)return refuse(", mustFail: T5 },
  { label: "the first door asks on every reply", find: "if(!ev.risk||!ev.ask.length)return null;", replace: "", mustFail: T9 },
  { label: "a failed ask is silent", find: 'knowledgeJudgeSay("the scene could not be read for discoveries: "+((e&&e.message)||e)+". Nothing was recorded; the local checks stand.");', replace: "", mustFail: T9 },
  { label: "the request is billed as a turn", find: "kind:KNOWLEDGE_JUDGE_USAGE,noRetry:true}", replace: "noRetry:true}", mustFail: T9 },
  { label: "the second door asks again after the first answered", find: "rows=Array.isArray(judged)?judged:await knowledgeJudge(ws,text,null);", replace: "rows=await knowledgeJudge(ws,text,null);", mustFail: T10 },
  { label: "the second door asks again after the first failed", find: "if(judged===false||!ws||!ws.knowledge)return null;", replace: "if(!ws||!ws.knowledge)return null;", mustFail: T10 },
  { label: "the second door installs local proofs the commit withheld", find: "draft=knowledgeJudgedDraft(ws,text,rows,ws.turn,true);", replace: "draft=knowledgePlan(ws,text,[],ws.turn,rows);", mustFail: T10 },
  { label: "a failed first door reads as never asked", find: "return false;\n  }finally", replace: "return null;\n  }finally", mustFail: T9 },
  { label: "the first door does not see the failed roll it answers", find: 'text=(rollTag?String(rollTag)+"\\n":"")+String(text||"");', replace: 'text=String(text||"");', mustFail: T9 },
  { label: "the first door reads a private continuation reason as the scene", find: "ev=knowledgePublicEvidence(ws,disclosureText(text),false);", replace: "ev=knowledgePublicEvidence(ws,text,false);", mustFail: T9 },
  { label: "what is said quotes the answer", find: 'catch(bad){return refuse("the discovery answer could not be read as JSON");}', replace: 'catch(bad){return refuse("the discovery answer could not be read as JSON: "+bad.message);}', mustFail: T9 },
  { label: "a recorded discovery is not saved", find: '    if(typeof saveAll==="function")saveAll();\n    return rows;', replace: "    return rows;", mustFail: T10 },
  { label: "a scene of one word is sent", find: "if(scene.length<KNOWLEDGE_JUDGE_SCENE_MIN||", replace: "if(", mustFail: T10 },
  { label: "the judge is not told that a bare statement is no evidence", find: "is not evidence: never quote it. ", replace: "", mustFail: TH },
  { label: "one row a fact however many sentences state it", find: 'place=row.ref+"|"+row.who+"|"+(at?at.from:"")', replace: 'place=row.ref+"|"+row.who', mustFail: TV },
  { label: "the judge is not asked for a row for each sentence", find: " When more than one sentence of the scene states the same fact, give one row for each of them.", replace: "", mustFail: TV },
  { label: "an answer lands in another campaign", find: 'if(!campaignStill(mark,"the discovery check")||worldState!==ws){', replace: "if(false){", mustFail: T11 }
];
var game = [
  { label: "a turn never asks at risk", find: "    if(!isTT)_disc.judged=await knowledgeJudgeAtRisk(resp,opts&&opts.rollTag);", replace: "    ", mustFail: T12 },
  { label: "the roll is not handed to the first door", find: "knowledgeJudgeAtRisk(resp,opts&&opts.rollTag);", replace: "knowledgeJudgeAtRisk(resp);", mustFail: T12 },
  { label: "the rows never reach the review", find: "reviewDisclosure(resp,false,_disc&&_disc.judged);", replace: "reviewDisclosure(resp);", mustFail: T12 },
  { label: "a turn never settles", find: '      if(typeof knowledgeSettle==="function")await knowledgeSettle(resp,_disc.judged);', replace: "      ", mustFail: T12 },
  { label: "the opening never settles", find: '    if(typeof knowledgeSettle==="function")await knowledgeSettle(resp,_openDisc.judged);', replace: "    ", mustFail: T12 },
  { label: "a turn never holds labels after the ask", find: "    if(!isTT&&_disc.judged&&_disc.judged.length)resp=disclosureHoldLabels(resp,_disc.judged).text;", replace: "    ", mustFail: TH },
  { label: "the opening never holds labels after the ask", find: "    if(_openDisc.judged&&_openDisc.judged.length)resp=disclosureHoldLabels(resp,_openDisc.judged).text;", replace: "    ", mustFail: TH },
  { label: "the commit does not file the rows", find: "?0:1),o.judged);", replace: "?0:1));", mustFail: T12 },
  { label: "the commit reviews without the rows", find: "  reviewDisclosure(resp,false,opts&&opts.judged);", replace: "  reviewDisclosure(resp);", mustFail: T12 }
];
var hold = [
  { label: "a held fact the hero confirmed is still a spoiler", find: "&&!factInWords(evidence.words,rows[k].fact))return true;", replace: ")return true;", mustFail: TSHOWN },
  { label: "the label hold ignores the judged rows", find: "function risky(t){return disclosureRisk(t,false,judged);}", replace: "function risky(t){return disclosureRisk(t);}", mustFail: TH },
  { label: "the label hold strips labels beside prose nothing settled", find: "if(!risky(s)||risky(prose))return {text:s,held:0};", replace: "if(!risky(s))return {text:s,held:0};", mustFail: TH },
  { label: "preparing a reply no longer holds its labels", find: "  return disclosureHoldLabels(knowledgeNarration(proposal.text));", replace: "  return {text:knowledgeNarration(proposal.text),held:0};", mustFail: "#869 S7 fabricated trail", command: ["node", ["dev/run-tests.js", "#869 premature labels"]] }
];
var page = [{ label: "the game does not load the file", find: '<script src="knowledge-judge.js"></script>', replace: "", mustFail: T12 }];
var shell = [{ label: "the offline shell lacks the file", find: '  "/knowledge-judge.js",', replace: "", mustFail: T12 }];
/* step 6, guarded by the engine suite's section */
var ENGINE = ["node", ["dev/run-tests.js", "#869 knowledge registry"]];
var aside = [
  { label: "the GM's own confirmation of a locked fact is set aside", find: 'if(e.whole){console.warn("[knowledge] "+e.message+" ("+e.why+")");throw e;}', replace: "", mustFail: "#869 the GM's own confirmation of a locked fact" },
  { label: "a later new reaches back to an earlier fact", find: 'if(a[0]==="create")fresh=null;', replace: "", mustFail: "#869 a directive that follows a set-aside create" },
  { label: "one unverifiable directive refuses the whole reply", find: "      if(!e.disclosure)throw e;\n      if(e.whole){", replace: "      throw e;\n      if(e.whole){", mustFail: "#869 private batch failure leaves IDs" },
  { label: "a directive refused after it wrote stays written", find: "var trial=JSON.parse(JSON.stringify(reg)),mine=", replace: "var trial=reg,mine=", mustFail: "#869 a private proposal cannot use a later link" },
  { label: "a hedged quote confirms through a directive", find: "return line.indexOf(quote)>=0&&(!knowledgeUncertain(line)||op===\"suspect\")&&", replace: "return line.indexOf(quote)>=0&&", mustFail: "#869 a failed roll or hedged claim" }
];
var ride = [
  { label: "a set-aside directive still rides to the commit", find: "clean.knowledge=sorted.kept;", replace: "clean.knowledge=proposal.ops;", mustFail: "#869 beliefs are separate per observer" }
];
/* row 884: an eligible fact, carried rows, a map receipt, a roll's record, a record with no source */
var T884E = P + "review 884: a flat statement of an eligible fact is a spoiler whatever stands beside it in its sentence; a hedge in the part that holds it still frees it, and the hero's verified confirmation still permits it",
  T884C = P + "review 884: rows the first door carried are settled only in the campaign that asked",
  T884M = P + "review 884: a map receipt the reply wrote beside its own directive is taken out of the story, so it is never the evidence of a discovery",
  T884R = P + "review 884: a roll failed only when its record says so: a word in the label of the roll is no outcome; and a record with no source reads as a plain fact";
var gaps = [
  { label: "an eligible fact is excused by a word elsewhere in its sentence", find: "(strict||knowledgeStatedFlat(f,s))", replace: "(strict||!knowledgeUncertain(s))", mustFail: T884E },
  { label: "a hedge in the part that holds an eligible fact no longer frees it", find: "(strict||knowledgeStatedFlat(f,s))", replace: "(strict||true)", mustFail: T884E },
  { label: "a map receipt is evidence of a discovery", find: "  if(knowledgeMapReceipt(text,span))return \"quote is a map receipt, which the story does not show\";\n", replace: "", mustFail: T884M },
  { label: "no line is a map receipt", find: "return atlasKnowledgeOwnReceipts(text).some(function(q){return key.indexOf(knowledgeQuoteKey(q))>=0;});", replace: "return false;", mustFail: T884M },
  { label: "a word in the label of a roll is its outcome", find: "tag.split(\"|\").slice(1).join(\"|\")", replace: "tag", mustFail: T884R },
  { label: "a roll never failed", find: "/\\b(?:failure|fail|failed|miss|fumble)\\b/i.test(tag.split(\"|\").slice(1).join(\"|\"))", replace: "false", mustFail: T884R },
  { label: "a record with no source throws", find: "function knowledgeKind(f){return f&&f.source&&typeof f.source===\"object\"?f.source.kind:\"\";}", replace: "function knowledgeKind(f){return f.source.kind;}", mustFail: T884R }
];
var mapSide = [
  { label: "a campaign whose map takes nothing out has receipts", find: "  if(!atlasKnowledgeActive())return out;\n  q=atlasKnowledgeRead(text);", replace: "  q=atlasKnowledgeRead(text);", mustFail: T884M },
  { label: "the words of a receipt inside a line of prose are a receipt", find: "if(atlasKnowledgeWrittenAt(text,q.items[i].start,q.items[i].end,q.items[i].event.quote)>=0)out.push(", replace: "out.push(", mustFail: T884M },
  { label: "the reply has no receipts", find: "  for(i=0;i<q.items.length;i++)if(atlasKnowledgeWrittenAt(text,q.items[i].start", replace: "  for(i=0;i<0;i++)if(atlasKnowledgeWrittenAt(text,q.items[i].start", mustFail: T884M }
];
var carried = [
  { label: "the rows carry no mark of their campaign", find: "    Object.defineProperty(read.rows,\"mark\",{value:mark});", replace: "", mustFail: T884C },
  { label: "carried rows are settled in whatever campaign is open", find: "if(Array.isArray(judged)&&judged.mark&&!campaignStill(judged.mark,\"the discovery record\")){", replace: "if(false){", mustFail: T884C },
  { label: "the mark is counted among the rows", find: "Object.defineProperty(read.rows,\"mark\",{value:mark});", replace: "read.rows.mark=mark;", mustFail: T884C }
];
/* row 882, W2: the held-facts block reads the registry */
var heldBlock = [
  { label: "a held fact the hero knows is still ordered held", find: "        if(heldFactLearned(worldState,\"acts.\"+i+\".arcs.\"+j+\".heldFacts.\"+k))continue;\n", replace: "", mustFail: TW2 },
  { label: "a suspicion lifts the order", find: "return mine.length>0&&mine.every(knowledgeKnown);", replace: "return mine.length>0&&mine.every(function(f){return !!f.observers.hero;});", mustFail: TW2 },
  { label: "a held fact with no record counts as known", find: "return mine.length>0&&mine.every(knowledgeKnown);", replace: "return mine.every(knowledgeKnown);", mustFail: TW2 },
  { label: "one known claim of a held row lifts the whole row", find: "return mine.length>0&&mine.every(knowledgeKnown);", replace: "return mine.length>0&&mine.some(knowledgeKnown);", mustFail: TW2 },
  { label: "a record of another row counts for this one", find: "f.source.kind===\"authored\"&&f.source.path===path;}):[];", replace: "f.source.kind===\"authored\";}):[];", mustFail: TW2 }
];
var failed = sabotage.prove({ file: "knowledge.js", command: CMD, only: P, cases: rows });
if (!failed) failed = sabotage.prove({ file: "api.js", command: CMD, only: P, cases: heldBlock });
if (!failed) failed = sabotage.prove({ file: "knowledge.js", command: CMD, only: P, cases: gaps });
if (!failed) failed = sabotage.prove({ file: "atlas-knowledge.js", command: CMD, only: P, cases: mapSide });
if (!failed) failed = sabotage.prove({ file: "knowledge-judge.js", command: CMD, only: P, cases: carried });
var row890 = [
  { label: "row 890: any scene confirms a fact about a person it never mentions", find: "return (knowledgeOpen(ws,f)?knowledgeSceneHolds(ws,f,text,prose)||knowledgeNamedDead(ws,f,text,prose,span):knowledgeShownAnchor(f,span))?state:\"suspected\";", replace: "return (knowledgeOpen(ws,f)||knowledgeShownAnchor(f,span))?state:\"suspected\";", mustFail: T890 },
  { label: "row 890: the description on record does not count as the person", find: "  if(!n.seenAs)return false;\n", replace: "  return false;\n", mustFail: T890 },
  { label: "row 890: only the description counts, never the name", find: "||nameHit(prose,knowledgeOwnName(ws,n)||n.name))return true;", replace: "&&false)return true;", mustFail: T890 },
  { label: "review 890: the tags of the reply are not read", find: "  if(nameHit(String(text||\"\").replace(/\\[SUGGEST:[^\\]]*\\]/g,\" \"),knowledgeOwnName(ws,n)||n.name)||", replace: "  if(", mustFail: R890P },
  { label: "review 890: a button brings the dead into the scene", find: "String(text||\"\").replace(/\\[SUGGEST:[^\\]]*\\]/g,\" \"),knowledgeOwnName", replace: "String(text||\"\"),knowledgeOwnName", mustFail: R890P },
  { label: "review 890: an alias is not the person", find: "return [n.name].concat(Array.isArray(n.aliases)?n.aliases:[]).map(", replace: "return [n.name].map(", mustFail: R890P },
  { label: "review 890: someone nobody has met or described is in every scene", find: "  if(!n.seenAs)return false;\n", replace: "  if(!n.seenAs)return true;\n", mustFail: R890P },
  { label: "review 890: one word of the description is enough", find: "return words.indexOf(w)>=0;}).length>1;", replace: "return words.indexOf(w)>=0;}).length>0;", mustFail: R890P },
  { label: "review 890: a word anyone could wear is the person", find: "noun=KNOWLEDGE_ANYONE.test(head)?\"\":knowledgeSplitWords(head)[0]", replace: "noun=knowledgeSplitWords(head)[0]", mustFail: R890P },
  { label: "review 890: every fact about a person asks for that person", find: "KNOWLEDGE_KILLS.test(fact.slice(0,x.i).replace(/[A-Z][a-z]+\\s+$/,\"\"))", replace: "true", mustFail: R890T },
  { label: "review 890: the same, and the reply that proves the letter forged is refused", find: "if(x.own?/^'s?\\s+(?:death|corpse|murder|killing)\\b/i.test(fact.slice(x.end)):", replace: "if(x.own?true:", mustFail: R890C },
  { label: "review 890: was murdered names nobody", find: "    if(near)add(near.n);", replace: "    if(false)add(near.n);", mustFail: R890T },
  { label: "review 890: murdered names nobody", find: "\\\\b(?:\"+KNOWLEDGE_KILLED+\"|kills|murders)", replace: "\\\\b(?:kills|murders)", mustFail: R890T },
  { label: "review 890: a shared surname is the person", find: ".filter(function(w){return taken.indexOf(w)<0;}).join(\" \");", replace: ".join(\" \");", mustFail: R890T },
  { label: "review 890: a secret that opens with a pronoun is about nobody", find: "    else if(owner&&", replace: "    else if(false&&", mustFail: R890T },
  { label: "row 890: the permit does not read what the record reads", find: "&&knowledgeJudgedState(ws,f,text,prose,knowledgeQuoteSpan(prose,r.quote),r.state)===\"confirmed\";", replace: ";", mustFail: T890 },
  { label: "row 894: a shared surname never names the dead", find: "||knowledgeNamedDead(ws,f,text,prose,span):", replace: ":", mustFail: T894 },
  { label: "row 894: the hero's own surname names the dead", find: "||(ws.character&&nameWords(ws.character.name).indexOf(w)>=0))return false;", replace: ")return false;", mustFail: T894 },
  { label: "row 894: the other bearer may stand in the scene", find: "&&knowledgeSceneHas(ws,x,text,prose);}))return false;", replace: "&&false;}))return false;", mustFail: T894 },
  { label: "row 894: a denial of the death states it", find: "!knowledgeUncertain(s)&&!knowledgeSplitNot(s)&&!KNOWLEDGE_LONG_AGO", replace: "!KNOWLEDGE_LONG_AGO", mustFail: T894 },
  { label: "row 894: any sentence with the surname will do", find: "&&knowledgeBareName(s,w);", replace: "&&!!nameHit(s,w);", mustFail: T894 },
  { label: "row 894: a death of long ago is this one", find: "&&!KNOWLEDGE_LONG_AGO.test(s)", replace: "", mustFail: T894 },
  { label: "row 894: the name may end somebody else's description", find: "return [\"(?:^|[", replace: "return [\"(?:^|\\\\s|[", mustFail: T894 },
  { label: "row 894: the body of somebody's dog is theirs", find: "of\\\\s+\"+n+KNOWLEDGE_AFTER,", replace: "of\\\\s+\"+n,", mustFail: T894 }
,
  { label: "review 894: a Vale steward killed is Vale killed", find: "KNOWLEDGE_KILLED+\"\\\\s+\"+n+KNOWLEDGE_AFTER,", replace: "KNOWLEDGE_KILLED+\"\\\\s+\"+n,", mustFail: T894 },
  { label: "review 894: his murder of another is his own", find: "murder|killing|body)\"+KNOWLEDGE_AFTER]", replace: "murder|killing|body)\\\\b\"]", mustFail: T894 },
  { label: "review 894: dead ground is a dead man", find: "+KNOWLEDGE_KILLED+\")\"+KNOWLEDGE_AFTER+", replace: "+KNOWLEDGE_KILLED+\")\\\\b\"+", mustFail: T894 },
  { label: "review 894: a surname is read without its capital", find: "(?![\"+L+\"])\",\"g\")", replace: "(?![\"+L+\"])\",\"gi\")", mustFail: T894 },
  { label: "review 894: an odd letter in a surname breaks the check", find: "own=w.replace(/\\u2019/g,\"'\").replace(/[.*+?^{}$()|[\\]\\\\]/g,\"\\\\$&\")", replace: "own=w", mustFail: T894 }
], row890ask = [
  { label: "row 894: the judge is not told the description", find: "if(called.length)row.called=called;", replace: "", mustFail: T894C },
  { label: "row 894: every unnamed person is listed with every fact", find: "(n.name===about||!!nameHit(f.fact,knowledgeOwnName(ws,n)))", replace: "true", mustFail: T894C },
  { label: "row 894: the one a pronoun stands for is left out", find: "n.name===about||", replace: "", mustFail: T894C },
  { label: "row 894: a name the story has given is listed too", find: "&&!npcNameKnown(n)&&(n.name", replace: "&&(n.name", mustFail: T894C },
  { label: "row 890: the request does not say whom the evidence must be about", find: "The evidence must be about the very person or thing the fact is about: a figure of speech, a saying or a like word about someone else is none. ", replace: "", mustFail: T890 },
  { label: "row 891: the judge is not told whose secret it is", find: "if(about)row.about=about;", replace: "", mustFail: T891 },
  { label: "row 891: every secret of a character carries a name it does not need", find: "about=KNOWLEDGE_PRONOUN.test(f.fact)?knowledgeOwner(f):\"\",called;", replace: "about=knowledgeOwner(f),called;", mustFail: T891 },
  { label: "review 891: the judge is told the person a link names", find: "about=KNOWLEDGE_PRONOUN.test(f.fact)?knowledgeOwner(f):\"\",called;", replace: "about=KNOWLEDGE_PRONOUN.test(f.fact)?knowledgeSplitAbout(f):\"\",called;", mustFail: T891 }
];
if (!failed) failed = sabotage.prove({ file: "knowledge.js", command: CMD, only: P, cases: row890 });
if (!failed) failed = sabotage.prove({ file: "knowledge-judge.js", command: CMD, only: P, cases: row890ask });
if (!failed) failed = sabotage.prove({ file: "knowledge-judge.js", command: CMD, only: P, cases: judge });
if (!failed) failed = sabotage.prove({ file: "game.js", command: CMD, only: P, cases: game });
if (!failed) failed = sabotage.prove({ file: "story-disclosure.js", command: CMD, only: P, cases: hold });
if (!failed) failed = sabotage.prove({ file: "index.html", command: CMD, only: P, cases: page });
if (!failed) failed = sabotage.prove({ file: "sw.js", command: CMD, only: P, cases: shell });
if (!failed) failed = sabotage.prove({ file: "knowledge.js", command: ENGINE, cases: aside });
if (!failed) failed = sabotage.prove({ file: "story-disclosure.js", command: ENGINE, cases: ride });
process.exit(failed ? 1 : 0);
