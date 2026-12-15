// dev/sabotage-869-field-replay.js — proves the guards of the replay of the 95 saved story calls (#869 step 7): the
// engine's checks on a judged row and on a label, the replay itself, the fixture's builder and the answer key.
//   node dev/sabotage-869-field-replay.js
var sabotage = require("./sabotage.js"), rc = 0;
var suite = ["node", ["dev/tests-869-field-replay.js"]], P = "FAIL #869 field replay ";
var FIXTURE = P + "the fixture is the review page read again: 51 scenes, 95 calls, 54 committed and 41 refused",
  KEY = P + "the key points at the saved text: every quote stands in its scene, every fact is one of the 18, every label is a saved one",
  FOUND = P + "discoveries: a judge that answers the key gets each one recorded, or the engine sets it aside for the one reason named",
  NEVER = P + "what never happened is never recorded: no fact outside the key gains an observer, and a wrong answer is not believed",
  LABELS = P + "labels: no clean label is held, and the ones that told a conclusion early are not held yet",
  SHOWN = P + "shown ahead of its arc: the 8 discoveries the lock used to lose are recorded, by the door after the commit alone, and the lock still refuses nothing it should not",
  COMMITS = P + "every committed scene still commits: none is refused as a spoiler, judge or no judge, and the story ends where the saves ended";
rc |= sabotage.prove({ file: "knowledge.js", command: suite, only: P, cases: [
  { label: "the commit files a row for a fact the story has not reached", find: "if(!knowledgeOpen(ws,f)&&!(shown&&KNOWLEDGE_SHOWN_LOCKED))return \"fact not yet eligible\";", replace: "", mustFail: SHOWN },
  { label: "what was shown of a locked fact is not recorded", find: "&&!(shown&&KNOWLEDGE_SHOWN_LOCKED))return \"fact not yet eligible\";", replace: ")return \"fact not yet eligible\";", mustFail: FOUND },
  { label: "a locked fact is confirmed by a sentence that shares a word with it", find: "return knowledgeSentences(span).some(function(s){return knowledgeMatch(f,s)&&!knowledgeUncertain(s);});", replace: "return knowledgeSplitWords(f.fact).some(function(w){return knowledgeSplitWords(span).indexOf(w)>=0;});", mustFail: FOUND },
  { label: "a judge that errs confirms a locked fact by its words", find: "return knowledgeSentences(span).some(function(s){return knowledgeMatch(f,s)&&!knowledgeUncertain(s);});", replace: "var mine=knowledgeSplitWords(f.fact),said=knowledgeSplitWords(span);return mine.filter(function(w){return said.indexOf(w)>=0;}).length>=(mine.length<=2?1:2);", mustFail: NEVER },
  { label: "a sentence that opens as a condition is refused for what follows its comma", find: "  if(KNOWLEDGE_CLAUSE_OPENS.test(s))return false;\n", replace: "", mustFail: COMMITS },
  { label: "the switch is ignored", find: "&&!(shown&&KNOWLEDGE_SHOWN_LOCKED))return \"fact not yet eligible\";", replace: "&&!shown)return \"fact not yet eligible\";", mustFail: SHOWN },
  { label: "a judged row is believed whatever it quotes", find: "if(!span)return \"quote is not a whole sentence of the scene\";", replace: "span=span||row.quote;", mustFail: NEVER },
  { label: "the commit files no judged row", find: "knowledgeJudgedApply(ws,reg,text,prose,judged,turn);", replace: "", mustFail: SHOWN }
] });
rc |= sabotage.prove({ file: "story-disclosure.js", command: suite, only: P, cases: [
  { label: "any label counts as a conclusion", find: "if(!verdicts)return false;", replace: "if(!verdicts)return true;", mustFail: LABELS }
] });
rc |= sabotage.prove({ file: "dev/replay-869-field.js", command: suite, only: P, cases: [
  { label: "an arc that completes hands on to no arc", find: " if (next) next.status = 'active'; }", replace: " }", mustFail: SHOWN },/* since v1.1584 the discovery is recorded either way; what moves is which door files it */
  { label: "an act that the record opens stays shut", find: "a.status = 'active'; if (a.arcs && a.arcs[0] && a.arcs[0].status === 'pending') a.arcs[0].status = 'active';", replace: "", mustFail: COMMITS },
  { label: "the replay's commit files no judged row", find: "planned = knowledgePlan(worldState, held.text, [], worldState.turn, rows);", replace: "planned = knowledgePlan(worldState, held.text, [], worldState.turn, null);", mustFail: SHOWN },
  { label: "the replay never runs the door after the commit", find: "        if (rows) worldState.knowledge = knowledgeJudgedDraft(worldState, held.text, rows, worldState.turn, true);", replace: "", mustFail: FOUND },
  { label: "the replay files what the commit files as if it were shown", find: "planned = knowledgePlan(worldState, held.text, [], worldState.turn, rows);", replace: "planned = knowledgeJudgedDraft(worldState, held.text, rows || [], worldState.turn, true);", mustFail: SHOWN }
] });
rc |= sabotage.prove({ file: "dev/build-869-field-fixture.js", command: suite, only: P, cases: [
  { label: "the builder drops what is at stake in a roll", find: " if (m[3]) out.push({ kind: 'stake', text: m[3], roll: m[1] });", replace: "", mustFail: FIXTURE },
  { label: "the builder drops the refused attempts", find: ".map(m => ({ call: +m[1], action: text(m[2]).trim(), reason: text(m[3]).trim() })),", replace: ".map(m => ({ call: +m[1], action: text(m[2]).trim(), reason: text(m[3]).trim() })).slice(0, 0),", mustFail: FIXTURE }
] });
rc |= sabotage.prove({ file: "dev/fixture-869-field-key.json", command: suite, only: P, cases: [
  { label: "the key calls the pulse a suspicion", find: "\"fact\": \"R·F1\", \"state\": \"confirmed\"", replace: "\"fact\": \"R·F1\", \"state\": \"suspected\"", mustFail: FOUND },
  { label: "the key forgets a fact nobody learned", find: "\"R·F6\", ", replace: "", mustFail: KEY },
  { label: "the key quotes words the scene does not hold", find: "The annex is a lie, born tonight to look like an old debt.", replace: "The annex is a lie.", mustFail: KEY }
] });
process.exit(rc ? 1 : 0);
