// dev/sabotage-869-intake.js — proves the #869 step 3 guards: which records are owed a split, what a claim made from
// a record keeps, the mechanical checks on every claim, the envelope, the one request and its failures, the gate a
// clause takes from the earliest text that holds it, and the wiring. Each clause runs its own test.
//   node dev/sabotage-869-intake.js
var sabotage = require("./sabotage.js");
var P = "FAIL #869 intake ", CMD = ["node", ["dev/tests-869-knowledge-intake.js"]];
var TO = P + "what is owed: a record that holds several claims, once; never a short one, a confirmed one, a part or one already asked about",
  TS = P + "a split replaces one record by its claims, each with the record's gate, links, source and what its observers knew",
  TL = P + "one claim learned releases one claim: the GM is told that claim is known, never the rest of the record",
  TC = P + "every claim is checked mechanically; a record whose claims fail is kept whole, said privately, and not asked about again",
  TE = P + "the envelope is read whole or refused: nothing is marked and nothing changes",
  TA = P + "the ask: sent once with the character each secret belongs to; a failure is said, changes nothing and is tried again, three times in all",
  TN = P + "row 891: a clause of the private review that opens with a pronoun is asked about once, with the note it stands in, and takes the name that note gives",
  TK = P + "row 891: the name must come from the note, and nothing else may be added or left out; a clause that cannot be named is kept as it is",
  T894 = P + "row 894: short words count, a denial may stand after its deed, and a deed that failed or was refused was not done",
  TD = P + "row 891: a claim never turns a secret round: no denial is added, and what the record denies is not stated; a denial only left out is no fault",
  TG = P + "gate at intake: a clause that stands in two of the campaign's own texts takes the earliest, whatever source the answer names",
  TW = P + "wiring: the registry is prepared before play, the split follows the private review, and an existing campaign is asked at its next turn";
var registry = [
  { label: "a record asked about once is asked about again", find: "if(f.intake||knowledgeKnown(f)||!(knowledgeCompound(f)||note)", replace: "if(knowledgeKnown(f)||!(knowledgeCompound(f)||note)", mustFail: TO },
  { label: "a record the hero has confirmed whole is split", find: "if(f.intake||knowledgeKnown(f)||", replace: "if(f.intake||", mustFail: TO },
  { label: "a record with one short claim is sent", find: "||!(knowledgeCompound(f)||note)||out.length>=KNOWLEDGE_SPLIT_BATCH", replace: "||out.length>=KNOWLEDGE_SPLIT_BATCH", mustFail: TO },
  { label: "two clauses joined by a semicolon are one claim", find: "text.indexOf(\";\")>=0||knowledgeSentences(text).length>1", replace: "knowledgeSentences(text).length>1", mustFail: TO },
  { label: "two sentences are one claim", find: "||knowledgeSentences(text).length>1;", replace: ";", mustFail: TO },
  { label: "one long sentence is one claim", find: "return text.length>KNOWLEDGE_COMPOUND_LEN||", replace: "return ", mustFail: TO },
  { label: "a claim loses the record's gate", find: "gate:f.gate?copy(f.gate):null,claim:claim,", replace: "gate:null,claim:claim,", mustFail: TS },
  { label: "a claim loses the record's links", find: "links:copy(f.links),observers:", replace: "links:[],observers:", mustFail: TS },
  { label: "a claim forgets what was known of the record", find: "observers:copy(f.observers),intake", replace: "observers:{},intake", mustFail: TS },
  { label: "the claims share one observer record", find: "links:copy(f.links),observers:copy(f.observers)", replace: "links:copy(f.links),observers:f.observers", mustFail: TS },
  { label: "the record's own words are not kept", find: "src.whole=whole;", replace: "", mustFail: TS },
  { label: "a claim does not say which record it is part of", find: "src.part=k;src.of=f.uuid;", replace: "", mustFail: TS },
  { label: "a claim is not marked as a part", find: "observers:copy(f.observers),intake:\"part\"});", replace: "observers:copy(f.observers)});", mustFail: TS },
  { label: "reading an answer writes the registry in play", find: "var draft=JSON.parse(JSON.stringify(ws.knowledge)),sent=keyedDict()", replace: "var draft=ws.knowledge,sent=keyedDict()", mustFail: TS },
  { label: "the character's name counts as an added word", find: "may=own.concat(about,", replace: "may=own.concat(", mustFail: TS },
  { label: "the first claim keeps the whole paragraph as its text", find: "src.whole=whole;f.fact=c;f.claim=claim;", replace: "src.whole=whole;f.claim=claim;", mustFail: TL },
  { label: "a claim may open with a pronoun", find: "if(/^(?:he|she|they|it|his|her|hers|their|its|him|them|this|that|these|those)\\b/i.test(c))", replace: "if(false)", mustFail: TC },
  { label: "a claim may add what the record does not say", find: "if(words.some(function(w){return may.indexOf(w)<0;})||(", replace: "if((", mustFail: TC },
  { label: "a claim may hold two sentences", find: "if(c.indexOf(\";\")>=0||knowledgeSentences(c).length!==1)", replace: "if(c.indexOf(\";\")>=0)", mustFail: TC },
  { label: "a claim may join two clauses with a semicolon", find: "c.indexOf(\";\")>=0||knowledgeSentences(c).length!==1", replace: "knowledgeSentences(c).length!==1", mustFail: TC },
  { label: "a claim of any length or with tag marks is taken", find: "if(c.length<9||c.length>KNOWLEDGE_CLAIM_MAX||/[\\[\\]|]/.test(c))", replace: "if(false)", mustFail: TC },
  { label: "the same claim twice is taken", find: "if(keys.indexOf(knowledgeKey(c))>=0)return \"repeated claim\";", replace: "", mustFail: TC },
  { label: "claims that leave out most of the record are taken", find: "if(own.length&&used.length/own.length<(note?KNOWLEDGE_NAMED_COVER:KNOWLEDGE_SPLIT_COVER))", replace: "if(false)", mustFail: TC },
  { label: "any number of claims is taken", find: "if(claims.length>KNOWLEDGE_SPLIT_MAX)return \"too many claims\";", replace: "", mustFail: TC },
  { label: "one claim rewrites the record", find: "  if(claims.length===1&&!note)return \"one claim\";\n", replace: "", mustFail: TC },
  { label: "a record that was not sent is rewritten", find: "else if(!sent[ref])why=\"record was not sent\";", replace: "", mustFail: TC },
  { label: "a record answered twice is split twice", find: "else if(done[ref])why=\"repeated row\";", replace: "", mustFail: TC },
  { label: "a record with no answer is asked about again", find: "record(f.ref).intake=\"whole\";kept.push(", replace: "kept.push(", mustFail: TC },
  { label: "a record whose claims fail is asked about again", find: "if(why){f.intake=\"whole\";kept.push({ref:ref,why:why});return;}", replace: "if(why){kept.push({ref:ref,why:why});return;}", mustFail: TC },
  { label: "a split is started in a full registry", find: "if(!why&&draft.facts.length+row.claims.length-1>KNOWLEDGE_CAP)why=\"the registry is full\";", replace: "", mustFail: TC },
  { label: "an answer that ended early is read", find: "if(finish&&(finish.cut||finish.cap))return refuse(\"the answer ended early\");", replace: "", mustFail: TE },
  { label: "an envelope with a second key is read", find: "if(keys.length!==1||keys[0]!==\"split\"", replace: "if(keys[0]!==\"split\"", mustFail: TE },
  { label: "any number of rows is read", find: "if(obj.split.length>KNOWLEDGE_SPLIT_BATCH*2)return refuse(", replace: "if(false)return refuse(", mustFail: TE },
  { label: "an answer of any size is read", find: "reply.length>KNOWLEDGE_SPLIT_REPLY_MAX", replace: "false", mustFail: TE },
  { label: "the story is not told whom a secret is about", find: "if(about)row.about=about;", replace: "", mustFail: TA },
  { label: "the request is filed as a turn", find: "options={noHistory:true,kind:\"knowledge\",noRetry:true},reply,read,failed=null;", replace: "options={noHistory:true,kind:\"turn\",noRetry:true},reply,read,failed=null;", mustFail: TA },
  { label: "one failed request ends the asking", find: "if(reg.splitTries>=KNOWLEDGE_SPLIT_TRIES){whole();", replace: "if(true){whole();", mustFail: TA },
  { label: "a request that keeps failing is asked for ever", find: "reg.splitTries=(reg.splitTries||0)+1;", replace: "reg.splitTries=1;", mustFail: TA },
  { label: "an answer that cannot be read is asked for again", find: "if(!read.ok){whole();", replace: "if(!read.ok){", mustFail: TA },
  { label: "an answer that arrives in another campaign is installed", find: "if(ws!==worldState||ws.knowledge!==reg||ws.turn!==turn||mem!==memory)knowledgeRefuse();\n  if(failed){", replace: "if(failed){", mustFail: TA },
  { label: "a failed request is not said", find: "else knowledgeSplitSay(\"the story could not be reached to separate the long secrets into claims. It is asked again next turn.\");", replace: "", mustFail: TA },
  { label: "the verified claims are not installed", find: "  ws.knowledge=read.draft;\n  return true;", replace: "  return true;", mustFail: TA },
  { label: "the answer's own source chooses the gate", find: "var from=input.filter(states)[0];", replace: "var from=input[i];", mustFail: TG },
  { label: "preparing the registry does not ask for the split", find: "  await knowledgeSplitSettle(ws,mem);\n}", replace: "}", mustFail: TW }
];
var game = [
  { label: "a campaign whose long secrets are owed a split is not prepared at its next turn", find: "(worldState.knowledge.pending||knowledgePremiseOwed(worldState)||knowledgeSplitOwed(worldState.knowledge).length)", replace: "(worldState.knowledge.pending||knowledgePremiseOwed(worldState))", mustFail: TW }
];
var gate = [
  { label: "the suite is not in the gate", find: '  "dev/tests-869-knowledge-intake.js",/*', replace: "  /*", mustFail: TW }
];
/* row 884: what the private review files */
var T884 = P + "review 884: the private review files a clause only where its own sentence states it: never out of a sentence that calls it false or a belief, and never a cut word, a bare name, a fragment or an instruction";
var review = [
  { label: "a clause cut out of a sentence that calls it false is filed", find: "&&!knowledgeUncertain(s)&&!KNOWLEDGE_PREMISE_DENIES.test(s);});}", replace: "&&!knowledgeUncertain(s);});}", mustFail: T884 },
  { label: "what a clause is goes unchecked", find: "if(knowledgeUncertain(quote)||knowledgeExtractUnfit(input[i].text,quote)||", replace: "if(knowledgeUncertain(quote)||", mustFail: T884 },
  { label: "a cut word is filed", find: "  if(!whole)return \"cuts a word in two\";\n", replace: "", mustFail: T884 },
  { label: "a word cut at its start is filed", find: "if(!/[A-Za-z0-9]/.test(text.charAt(at-1))&&!/[A-Za-z0-9]/.test(text.charAt(at+c.length))){whole=true;break;}", replace: "if(!/[A-Za-z0-9]/.test(text.charAt(at+c.length))){whole=true;break;}", mustFail: T884 },
  { label: "a word cut at its end is filed", find: "if(!/[A-Za-z0-9]/.test(text.charAt(at-1))&&!/[A-Za-z0-9]/.test(text.charAt(at+c.length))){whole=true;break;}", replace: "if(!/[A-Za-z0-9]/.test(text.charAt(at-1))){whole=true;break;}", mustFail: T884 },
  { label: "a fragment with no subject is filed", find: "  if(KNOWLEDGE_EXTRACT_OPENS.test(c))return \"a fragment with no subject\";\n", replace: "", mustFail: T884 },
  { label: "a sentence that opens with By is called a fragment", find: "as|than)\\b/;/* in small letters", replace: "as|than)\\b/i;/* in small letters", mustFail: T884 },
  { label: "an instruction to the storyteller is filed by the review", find: "  if(KNOWLEDGE_PREMISE_ORDER.test(c))return \"an instruction to the storyteller\";\n", replace: "", mustFail: T884 },
  { label: "a bare name is filed by the review", find: "  if(!c.split(/\\s+/).some(function(w){return /^[a-z]/.test(w);}))return \"states nothing\";\n", replace: "", mustFail: T884 },
  { label: "the request does not say so", find: "Never quote a piece of a sentence that the rest of the sentence calls false, doubts or reports as a belief. ", replace: "", mustFail: T884 }
];
var failed = sabotage.prove({ file: "knowledge.js", command: CMD, only: P, cases: registry });
if (!failed) failed = sabotage.prove({ file: "knowledge.js", command: CMD, only: P, cases: review });
var row891 = [
  { label: "row 891: a clause with a pronoun for a subject is not asked about", find: "!(knowledgeCompound(f)||note)", replace: "!knowledgeCompound(f)", mustFail: TN },
  { label: "row 891: a clause that names its subject is asked about for a name", find: "knowledgeKind(f)===\"extracted\"&&KNOWLEDGE_PRONOUN.test(String(f.fact||\"\"))", replace: "knowledgeKind(f)===\"extracted\"", mustFail: TN },
  { label: "row 891: the note is not sent", find: "      if(note)row.context=note;\n", replace: "", mustFail: TN },
  { label: "row 891: the one claim that names the subject is refused", find: "if(claims.length===1&&!note)return \"one claim\";", replace: "if(claims.length===1)return \"one claim\";", mustFail: TN },
  { label: "row 891: the name may come from nowhere", find: "    if(!has(run))continue;\n", replace: "", mustFail: TK },
  { label: "review 891: a thing may stand for a he or a she", find: "if(article&&!/^[\"'\\s]*(?:he|she|his|her|hers)\\b/i.test(f.fact)&&", replace: "if(article&&", mustFail: TK },
  { label: "review 891: a name of the note may stand anywhere in the claim", find: "(note&&(knowledgeSplitWords(rest).some(function(w){return own.indexOf(w)<0;})||(", replace: "(note&&((", mustFail: TK },
  { label: "review 891: a short name may be added", find: "(rest.match(/\\b[A-Z][a-z]*/g)||[]).some(function(w){return f.fact.indexOf(w)<0;})", replace: "false", mustFail: TK },
  { label: "review 891: the note is sent whole", find: "src.text.slice(Math.max(0,at-KNOWLEDGE_CONTEXT_BEFORE),at+f.fact.length+KNOWLEDGE_CONTEXT_AFTER).trim()", replace: "src.text", mustFail: TK },
  { label: "review 891: the notes do not count toward the size of a request", find: "size=f.fact.length+note.length;", replace: "size=f.fact.length;", mustFail: TK },
  { label: "row 891: a claim that names nobody is taken", find: "    if(note&&!name)return \"claim does not name its subject\";\n", replace: "", mustFail: TK },
  { label: "review 891: capitals hide the note", find: "src.text.toLowerCase().indexOf(String(f.source.quote||f.fact).toLowerCase())", replace: "src.text.indexOf(String(f.source.quote||f.fact))", mustFail: TK },
  { label: "review 891: a this with its noun is a pronoun", find: "|(?:this|these|those)\\s+(?:is|are|was|were|has|have|had|will|can|must)\\b)/i;", replace: "|(?:this|these|those)\\b)/i;", mustFail: TK },
  { label: "row 891: half of the clause may be left out", find: "(note?KNOWLEDGE_NAMED_COVER:KNOWLEDGE_SPLIT_COVER)", replace: "KNOWLEDGE_SPLIT_COVER", mustFail: TK },
  { label: "row 891: a note that is gone is still asked about", find: "return at<0?\"\":src.text.slice(", replace: "return at<0?f.fact:src.text.slice(", mustFail: TK },
  { label: "row 891: a claim may deny what the record states", find: "  if(denies)return !parts.length||(", replace: "  if(denies)return (parts.length>0)&&(", mustFail: TD },
  { label: "review 891: a not may be put on another part's deed", find: "!parts.some(function(p){return share(said,words(p))>=0.5;})", replace: "false", mustFail: TD },
  { label: "row 891: a claim may state what the record denies", find: "share(words(what),said)>=0.5", replace: "false", mustFail: TD },
  { label: "review 891: nearly all of a denial must be stated to count", find: "share(words(what),said)>=0.5", replace: "share(words(what),said)>=1.01", mustFail: TD },
  { label: "review 891: only a plain not denies", find: ".filter(function(p){return KNOWLEDGE_SPLIT_NOT.test(p);});", replace: ".filter(function(p){return /\\bnot\\b/i.test(p);});", mustFail: TD },
  { label: "review 891: neither A nor B is one denial", find: ".split(/\\b(?:or|nor)\\b/i).some(", replace: ".split(/@/).some(", mustFail: TD },
  { label: "review 891: an aside parts the not from its deed", find: ".replace(/((?:\\b(?:not|never|cannot)\\b|n't))\\s*,[^,;.]*,/gi,\"$1\")", replace: "", mustFail: TD },
  { label: "review 891: what someone has no idea of is not so", find: "    p=p.replace(/\\bno idea\\b/gi,\" \");\n", replace: "", mustFail: TD },
  { label: "review 891: a not only counts as a denial", find: "\\b(?:not (?:only|just|merely|simply)|none other than", replace: "\\b(?:none other than", mustFail: TD },
  { label: "review 891: none other than is a denial", find: "|none other than|", replace: "|", mustFail: TD },
  { label: "row 894: words of three letters are not compared", find: "return knowledgeSplitTurned(fact,claim,true)||", replace: "return ", mustFail: T894 },
  { label: "row 894: short words thin what a part denies", find: "knowledgeSplitTurned(fact,claim,true)||knowledgeSplitTurned(fact,claim,false)", replace: "knowledgeSplitTurned(fact,claim,true)", mustFail: T894 },
  { label: "row 894: a denial after its deed is missed", find: "KNOWLEDGE_SPLIT_AFTER.test(p)?0:", replace: "", mustFail: T894 },
  { label: "row 894: a deed that failed counts as done", find: "|(?:fail(?:s|ed|ing)?|unable|refus(?:e|es|ed|ing))\\s+to)\\b", replace: ")\\b", mustFail: T894 }
];
if (!failed) failed = sabotage.prove({ file: "knowledge.js", command: CMD, only: P, cases: row891 });
if (!failed) failed = sabotage.prove({ file: "game.js", command: CMD, only: P, cases: game });
if (!failed) failed = sabotage.prove({ file: "dev/run-standalone-suites.js", command: CMD, only: P, cases: gate });
process.exit(failed ? 1 : 0);
