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
  COMMITS = P + "every committed scene still commits: none is refused as a spoiler, judge or no judge, and the story ends where the saves ended";
rc |= sabotage.prove({ file: "knowledge.js", command: suite, only: P, cases: [
  { label: "a judged row may confirm a fact the story has not reached", find: "if(!knowledgeOpen(ws,f))return \"fact not yet eligible\";", replace: "", mustFail: FOUND },
  { label: "a judged row is believed whatever it quotes", find: "if(!span)return \"quote is not a whole sentence of the scene\";", replace: "span=span||row.quote;", mustFail: NEVER },
  { label: "the commit files no judged row", find: "knowledgeJudgedApply(ws,reg,text,prose,judged,turn);", replace: "", mustFail: FOUND }
] });
rc |= sabotage.prove({ file: "story-disclosure.js", command: suite, only: P, cases: [
  { label: "any label counts as a conclusion", find: "if(!verdicts)return false;", replace: "if(!verdicts)return true;", mustFail: LABELS }
] });
rc |= sabotage.prove({ file: "dev/replay-869-field.js", command: suite, only: P, cases: [
  { label: "an arc that completes hands on to no arc", find: " if (next) next.status = 'active'; }", replace: " }", mustFail: FOUND },
  { label: "an act that the record opens stays shut", find: "a.status = 'active'; if (a.arcs && a.arcs[0] && a.arcs[0].status === 'pending') a.arcs[0].status = 'active';", replace: "", mustFail: COMMITS },
  { label: "the replay files a scene the engine refused", find: "if (!refused) worldState.knowledge = knowledgePlan(worldState, held.text, [], worldState.turn, rows);", replace: "worldState.knowledge = knowledgePlan(worldState, scene.narration, [], worldState.turn, null);", mustFail: FOUND }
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
