/* Each broken boundary must fail its own test, even if others fail too. */
const sabotage = require("./sabotage.js");
process.exitCode = sabotage.prove({
  file: "knowledge.js",
  command: ["node", ["dev/run-tests.js", "#869 knowledge registry"]],
  cases: [
    { label: "an open gate automatically teaches the player",
      find: "if(known||!readOnly&&!knowledgeFailedRoll(text)&&knowledgeOpen(ws,f)",
      replace: "if(known||knowledgeOpen(ws,f)||!readOnly&&!knowledgeFailedRoll(text)&&knowledgeOpen(ws,f)",
      mustFail: "#869 open is permission only" },
    { label: "the model can invent a quotation during migration",
      find: "input[i].text.indexOf(quote)<0||", replace: "false||",
      mustFail: "#869 migration accepts only private source spans" },
    { label: "a false rumour is promoted by clipping the denial",
      find: "s.toLowerCase().indexOf(low)>=0&&!knowledgeUncertain(s)", replace: "s.toLowerCase().indexOf(low)>=0",
      mustFail: "#869 a claim cut from a denial" },
    { label: "an NPC secret reaches the GM before its act",
      find: 'if(!open&&(knowledgeKind(f)==="npc"||knowledgeUnsent(ws,f)))return;', replace: "if(!open&&knowledgeUnsent(ws,f))return;",
      mustFail: "#869 a private NPC secret stays out" },
    { label: "a preview learns a submitted fact permanently",
      find: "var reg=JSON.parse(JSON.stringify(ws.knowledge)),prose=cleanTxt(text)", replace: "var reg=ws.knowledge,prose=cleanTxt(text)",
      mustFail: "#869 private batch failure leaves IDs" },
    { label: "a companion's belief becomes the player's belief",
      find: "knowledgeLearn(f,who,state,quote,turn);", replace: 'knowledgeLearn(f,"hero",state,quote,turn);',
      mustFail: "#869 beliefs are separate per observer" },
    { label: "a failed roll can publish a conclusion",
      find: "known||!readOnly&&!knowledgeFailedRoll(text)&&", replace: "known||!readOnly&&",
      mustFail: "#869 a failed roll or hedged claim" },
    { label: "a recap can teach itself a secret",
      find: "known||!readOnly&&!knowledgeFailedRoll(text)&&knowledgeOpen(ws,f)", replace: "known||!knowledgeFailedRoll(text)&&knowledgeOpen(ws,f)",
      mustFail: "#869 a recap, suggestion or check" }
  ]
});
