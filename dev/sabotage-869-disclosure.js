const sabotage = require("./sabotage.js");
process.exitCode = sabotage.prove({
  file: "story-disclosure.js",
  command: ["node", ["dev/run-tests.js", "#869"]],
  cases: [
    {
      label: "QUEST and QUEST_STEP tags no longer screened for premature verdicts",
      find: "var labels=text.match(/\\[(?:CHECK|DICE|ITEM_DEF|ITEM_OP|(?:COMPANION_)?ITEM_(?:GAINED|RENAMED)|SUGGEST|ACTIONS|QUEST|QUEST_STEP):[^\\]]*\\]/gi);",
      replace: "var labels=text.match(/\\[(?:CHECK|DICE|ITEM_DEF|ITEM_OP|(?:COMPANION_)?ITEM_(?:GAINED|RENAMED)|SUGGEST|ACTIONS):[^\\]]*\\]/gi);",
      mustFail: "#869 R18 false alibi"
    },
    {
      label: "authored heldFacts no longer match sealed/hidden predicate adjectives",
      find: "cracked|mined|sealed|hidden|secret|blocked|buried",
      replace: "cracked|mined",
      mustFail: "#869 S9 sealed mine road"
    },
    {
      label: "warranted prose evidence no longer unlocks later conclusions",
      find: "if(/^(?:forged|counterfeit|fraudulent|false|fabricated|faked|bogus|planted|staged)$/.test(adj))return disclosureWordsNear(known,subj,DISCLOSURE_FALSE_EVIDENCE_RE);",
      replace: "if(false)return disclosureWordsNear(known,subj,DISCLOSURE_FALSE_EVIDENCE_RE);",
      mustFail: "#869 R12 false annex"
    },
    {
      label: "leaky check stake no longer preserves the underlying roll",
      find: "if(cparts.length>=4&&!/^\\s*\\d+d\\d+/i.test(cparts[3])){",
      replace: "if(false){",
      mustFail: "#869 S7 fabricated trail"
    },
    {
      label: "prepareStoryDisclosure strips tags even when prose itself breaches an unopened heldFact",
      find: "if(!disclosureRisk(s)||disclosureRisk(prose))return {text:s,held:0};",
      replace: "if(!disclosureRisk(s))return {text:s,held:0};",
      mustFail: "#869 prose breaching an unopened heldFact"
    }
  ]
});
