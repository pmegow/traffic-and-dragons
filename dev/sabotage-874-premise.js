// dev/sabotage-874-premise.js — proves the #874 R4 guards: when the premise's secrets are owed, the mechanical checks
// on every clause, what a filed clause is, the envelope, the one request and its failures, and the wiring. Each clause
// runs its own test.
//   node dev/sabotage-874-premise.js
var sabotage = require("./sabotage.js");
var P = "FAIL #874 ", CMD = ["node", ["dev/tests-874-story-feed.js"]];
var TO = P + "R4: what is owed: a new registry of a campaign that has not begun, whose premise is long enough, with authored held facts or without; never a campaign in play or with the switch off",
  TD2 = P + "review D2: only a whole sentence of the premise is filed, never a cut; a name, an instruction to the storyteller and a belief or a denial are set aside",
  TW3 = P + "review W3: a campaign with authored held facts is asked for its premise's secrets and is not put to the private review",
  TC = P + "R4: every clause is checked mechanically; one that fails is set aside alone and the rest are filed as open records of the premise",
  TE = P + "R4: the envelope is read whole or refused, and a refusal changes nothing",
  TA = P + "R4: the ask is sent once with the premise alone; a failure is said, changes nothing and is tried again, three times in all",
  TW = P + "R4 wiring: the premise is asked about before the private review, long clauses then go to step 3, and a retry is owed at the next turn";
var registry = [
  { label: "a campaign in play is asked", find: "if(KNOWLEDGE_PREMISE&&!(ws.transcript||[]).length&&", replace: "if(KNOWLEDGE_PREMISE&&", mustFail: TO },
  { label: "a short premise is asked about", find: "&&knowledgePremiseText(ws).length>=KNOWLEDGE_PREMISE_MIN)reg.premiseOwed=true;", replace: ")reg.premiseOwed=true;", mustFail: TO },
  { label: "the shortest premise worth asking about is ten characters", find: "KNOWLEDGE_PREMISE_MIN=160,", replace: "KNOWLEDGE_PREMISE_MIN=10,", mustFail: TO },
  { label: "a campaign whose author holds facts by hand is not asked (row 882, W3)", find: "if(KNOWLEDGE_PREMISE&&!(ws.transcript||[]).length&&", replace: "if(reg.pending&&KNOWLEDGE_PREMISE&&!(ws.transcript||[]).length&&", mustFail: TO },
  { label: "beside held facts the premise is never put to the story", find: "if(KNOWLEDGE_PREMISE&&!(ws.transcript||[]).length&&", replace: "if(reg.pending&&KNOWLEDGE_PREMISE&&!(ws.transcript||[]).length&&", mustFail: TW3 },
  { label: "the switch does not stop a new registry being marked", find: "if(KNOWLEDGE_PREMISE&&!(ws.transcript||[]).length&&", replace: "if(!(ws.transcript||[]).length&&", mustFail: TO },
  { label: "the switch does not stop a marked registry being asked", find: "return !!(KNOWLEDGE_PREMISE&&reg&&reg.premiseOwed);", replace: "return !!(reg&&reg.premiseOwed);", mustFail: TO },
  { label: "a registry made by an older build is asked", find: "return !!(KNOWLEDGE_PREMISE&&reg&&reg.premiseOwed);", replace: "return !!(KNOWLEDGE_PREMISE&&reg);", mustFail: TO },
  { label: "a clause that opens with a pronoun is filed", find: "  if(KNOWLEDGE_PREMISE_PRONOUN.test(q))return \"does not name its subject\";", replace: "", mustFail: TC },
  { label: "a clause the premise does not hold is not told apart", find: "  if(text.indexOf(q)<0)return \"not the premise's own words\";", replace: "", mustFail: TC },
  { label: "a clause of the public part is filed", find: "  if(at<0)return \"stands before the premise's private part\";", replace: "", mustFail: TC },
  { label: "the author's mark is ignored", find: "from=mark?mark.index+mark[0].length:0,at=", replace: "from=0,at=", mustFail: TC },
  { label: "a clause that starts inside a word is filed", find: "if(/[A-Za-z0-9]/.test(text.charAt(at-1))||/[A-Za-z0-9]/", replace: "if(/[A-Za-z0-9]/", mustFail: TC },
  { label: "a clause that ends inside a word is filed", find: "||/[A-Za-z0-9]/.test(text.charAt(at+q.length)))return \"cuts a word in two\";", replace: ")return \"cuts a word in two\";", mustFail: TC },
  { label: "a clause of two words is filed", find: "  if(q.length<9||q.length>300||", replace: "  if(q.length>300||", mustFail: TC },
  { label: "a clause with a bracket is judged by its words alone", find: "q.length>300||/[\\[\\]|\\r\\n]/.test(q))return \"clause out of bounds\";", replace: "q.length>300)return \"clause out of bounds\";", mustFail: TC },
  { label: "a denial is filed", find: "  if(knowledgeUncertain(q)||KNOWLEDGE_PREMISE_DENIES.test(q))return \"not one flat statement\";", replace: "  if(KNOWLEDGE_PREMISE_DENIES.test(q))return \"not one flat statement\";", mustFail: TC },
  { label: "one part of a sentence that a semicolon parts is no longer a whole part", find: "s.split(\";\").forEach(function(p){parts.push(p);});", replace: "parts.push(s);", mustFail: TC },
  { label: "two statements joined by a semicolon are called a cut", find: "  if(q.indexOf(\";\")>=0)return \"not one flat statement\";\n", replace: "", mustFail: TC },
  { label: "a sentence without its last stop is not that sentence", find: "function knowledgePremiseKey(s){return String(s).trim().replace(/[.?!\\s]+$/,\"\");}", replace: "function knowledgePremiseKey(s){return String(s).trim();}", mustFail: TC },
  /* row 882, D2: a whole sentence, never a cut */
  { label: "a clause cut out of a sentence is filed", find: "  if(!parts.some(function(p){return knowledgePremiseKey(p)===want;}))return \"not a whole sentence of the premise\";\n", replace: "", mustFail: TD2 },
  { label: "a clause that a sentence merely holds is filed", find: "return knowledgePremiseKey(p)===want;}))return \"not a whole sentence of the premise\";", replace: "return knowledgePremiseKey(p).indexOf(want)>=0;}))return \"not a whole sentence of the premise\";", mustFail: TD2 },
  { label: "what someone is sure of is filed as a truth", find: "  if(knowledgeUncertain(q)||KNOWLEDGE_PREMISE_DENIES.test(q))return \"not one flat statement\";", replace: "  if(knowledgeUncertain(q))return \"not one flat statement\";", mustFail: TD2 },
  { label: "a statement called untrue is filed", find: "(?:a lie|untrue|falsehood|", replace: "(?:a lie|falsehood|", mustFail: TD2 },
  { label: "a statement called a lie is filed", find: "(?:a lie|untrue|falsehood|", replace: "(?:untrue|falsehood|", mustFail: TD2 },
  { label: "an instruction to the storyteller is filed", find: "  if(KNOWLEDGE_PREMISE_ORDER.test(q))return \"an instruction to the storyteller\";\n", replace: "", mustFail: TD2 },
  { label: "a bare name is filed", find: "  if(!q.split(/\\s+/).some(function(w){return /^[a-z]/.test(w);}))return \"states nothing\";", replace: "", mustFail: TD2 },
  { label: "the story is asked for any clause", find: "Give each secret as one whole sentence of the premise, copied letter for letter", replace: "Give each secret as an exact clause of the premise, copied letter for letter", mustFail: TD2 },
  { label: "a clause that is no text is read", find: "  if(typeof quote!==\"string\")return \"malformed clause\";", replace: "", mustFail: TC },
  { label: "a clause already on record is filed again", find: "if(draft.facts.some(function(x){return knowledgeMatch(x,q);}))why=\"already on record\";", replace: "if(false)why=\"already on record\";", mustFail: TC },
  { label: "a full registry is not said", find: "          if(!f)why=\"the registry is full\";", replace: "", mustFail: TC },
  { label: "reading an answer writes the registry in play", find: "var draft=JSON.parse(JSON.stringify(ws.knowledge)),text=knowledgePremiseText(ws),filed=[],aside=[];", replace: "var draft=ws.knowledge,text=knowledgePremiseText(ws),filed=[],aside=[];", mustFail: TC },
  { label: "a read answer leaves the premise owed", find: "    delete draft.premiseOwed;delete draft.premiseTries;", replace: "", mustFail: TC },
  { label: "a filed clause does not say the premise pass filed it", find: "{kind:\"extracted\",path:\"premise\",quote:q,by:\"premise\"}", replace: "{kind:\"extracted\",path:\"premise\",quote:q}", mustFail: TC },
  { label: "a filed clause is gated as a later act's", find: "{kind:\"extracted\",path:\"premise\",quote:q,by:\"premise\"}", replace: "{kind:\"extracted\",path:\"acts.1.goal\",quote:q,by:\"premise\"}", mustFail: TC },
  { label: "a list that ended early is read", find: "    if(finish&&(finish.cap||finish.cut))return refuse(\"the list ended early\");", replace: "", mustFail: TE },
  { label: "an envelope with a stray field is read", find: "if(keys.length!==1||keys[0]!==\"secrets\"||!Array.isArray(obj.secrets))return refuse(\"the envelope is malformed\");", replace: "if(!Array.isArray(obj.secrets))return refuse(\"the envelope is malformed\");", mustFail: TE },
  { label: "an envelope whose list is no list is read", find: "keys[0]!==\"secrets\"||!Array.isArray(obj.secrets))return refuse(", replace: "keys[0]!==\"secrets\")return refuse(", mustFail: TE },
  { label: "any number of secrets is read", find: "    if(obj.secrets.length>KNOWLEDGE_PREMISE_MAX)return refuse(\"the answer lists more secrets than were asked for\");", replace: "", mustFail: TE },
  { label: "the cap on secrets is ten times as high", find: "KNOWLEDGE_PREMISE_MAX=16,", replace: "KNOWLEDGE_PREMISE_MAX=160,", mustFail: TE },
  { label: "an oversized answer is parsed", find: "||reply.length>KNOWLEDGE_PREMISE_REPLY_MAX)return refuse(", replace: ")return refuse(", mustFail: TE },
  { label: "the acts are sent beside the premise", find: "callGM(JSON.stringify({premise:knowledgePremiseText(ws)}),KNOWLEDGE_PREMISE_PROMPT", replace: "callGM(JSON.stringify({premise:knowledgePremiseText(ws),acts:ws.skeleton.acts}),KNOWLEDGE_PREMISE_PROMPT", mustFail: TA },
  { label: "the request is filed as a turn", find: "options={kind:\"knowledge\",noHistory:true,noRetry:true}", replace: "options={kind:\"turn\",noHistory:true,noRetry:true}", mustFail: TA },
  { label: "the request carries the story so far", find: "options={kind:\"knowledge\",noHistory:true,noRetry:true}", replace: "options={kind:\"knowledge\",noRetry:true}", mustFail: TA },
  { label: "an answer that arrives in another campaign is installed", find: "  if(mem!==memory||ws!==worldState||ws.knowledge!==reg||ws.turn!==turn)knowledgeRefuse();\n", replace: "", mustFail: TA },
  { label: "a failed request is not counted", find: "    reg.premiseTries=(reg.premiseTries||0)+1;", replace: "", mustFail: TA },
  { label: "the asking never stops", find: "if(reg.premiseTries>=KNOWLEDGE_PREMISE_TRIES){done();", replace: "if(false){done();", mustFail: TA },
  { label: "the asking goes on for five tries", find: "KNOWLEDGE_PREMISE_TRIES=3,", replace: "KNOWLEDGE_PREMISE_TRIES=5,", mustFail: TA },
  { label: "a failed request is not said", find: "    else knowledgeSplitSay(\"the story could not be reached to list the premise's secrets. It is asked again next turn.\");", replace: "", mustFail: TA },
  { label: "an answer that cannot be read is asked for again", find: "  if(!read.ok){done();knowledgeSplitSay(\"the list of the premise's secrets", replace: "  if(!read.ok){knowledgeSplitSay(\"the list of the premise's secrets", mustFail: TA },
  { label: "the verified clauses are not installed", find: "  ws.knowledge=read.draft;return true;", replace: "  return true;", mustFail: TA },
  { label: "preparing the registry does not ask about the premise", find: "  await knowledgePremiseSettle(ws,mem);\n  if(ws.knowledge.pending)await knowledgeReview(ws,mem);", replace: "  if(ws.knowledge.pending)await knowledgeReview(ws,mem);", mustFail: TW },
  { label: "the premise is asked about after the private review", find: "  await knowledgePremiseSettle(ws,mem);\n  if(ws.knowledge.pending)await knowledgeReview(ws,mem);", replace: "  if(ws.knowledge.pending)await knowledgeReview(ws,mem);\n  await knowledgePremiseSettle(ws,mem);", mustFail: TW }
];
var game = [
  { label: "a campaign whose premise is still owed is not prepared at its next turn", find: "(worldState.knowledge.pending||knowledgePremiseOwed(worldState)||", replace: "(worldState.knowledge.pending||", mustFail: TW }
];
var failed = sabotage.prove({ file: "knowledge.js", command: CMD, only: P, cases: registry });
if (!failed) failed = sabotage.prove({ file: "game.js", command: CMD, only: P, cases: game });
process.exit(failed ? 1 : 0);
