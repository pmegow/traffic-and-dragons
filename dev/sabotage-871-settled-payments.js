// dev/sabotage-871-settled-payments.js — proves the #871 guards guard: what closed quests already paid is listed, bounded,
// worded so a second payment for the same work is refused and a reward for new work is not, and carried by the quest block
// in both of its shapes. Each clause plants one regression; the NAMED test of dev/tests-871-settled-payments.js must fail.
//   node dev/sabotage-871-settled-payments.js
var sabotage = require("./sabotage.js");
var SUITE = ["node", ["dev/tests-871-settled-payments.js"]], P = "FAIL #871 ";
var CLOSE = "the close records what it paid, and the quest block says so from then on",
    WORDS = "the wording: never pay, offer or suggest collecting it again",
    NONE = "nothing paid: the block is byte for byte what it was",
    EMPTY = "with every quest closed the settled fee is still said",
    LIST = "the list is the newest payments, at most",
    CUT = "a long description is cut, a failed quest that paid is listed";
var rc = 0;

rc |= sabotage.prove({ file: "api.js", command: SUITE, only: P, cases: [
  { label: "the quest block with live quests drops the settled list",
    find: "  if(!out)out=\"QUESTS: none active.\\n\";\n  return out+settled+crisisLine+\"\\n\";",
    replace: "  if(!out)out=\"QUESTS: none active.\\n\";\n  return out+crisisLine+\"\\n\";",
    mustFail: P + "beside a live quest the settled list is still said" },
  { label: "with no quest left the settled list is not said (the R18 state)",
    find: "return \"QUESTS: none active.\\n\"+settled+crisisLine+\"\\n\";",
    replace: "return \"QUESTS: none active.\\n\"+crisisLine+\"\\n\";",
    mustFail: P + EMPTY },
  { label: "the list no longer says the party already holds the money",
    find: "the party already holds this money. Never pay,",
    replace: "Never pay,",
    mustFail: P + WORDS },
  { label: "the rule stops at paying: a button may still offer to collect the fee",
    find: "Never pay, offer or suggest collecting any of these again.",
    replace: "Never pay any of these again.",
    mustFail: P + WORDS },
  { label: "a reward for new work is no longer allowed for",
    find: " A reward for NEW work is a separate payment, and so is a balance the story still owes \\u2014 say in the story what it is for):\\n\";",
    replace: "):\\n\";",
    mustFail: P + WORDS },
  { label: "a balance the story still owes is forbidden with the rest",
    find: "A reward for NEW work is a separate payment, and so is a balance the story still owes \\u2014 say",
    replace: "A reward for NEW work is a separate payment \\u2014 say",
    mustFail: P + WORDS },
  { label: "a quest that paid only experience is listed as a settled fee",
    find: "    if(c>0)out.push({title:String(q.title||keys[i]),",
    replace: "    if(q&&q.paid)out.push({title:String(q.title||keys[i]),",
    mustFail: P + NONE },
  { label: "the list is unbounded",
    find: "  return out.slice(0,QUEST_SETTLED_MAX);\n",
    replace: "  return out;\n",
    mustFail: P + LIST },
  { label: "the list keeps the oldest payments, not the newest",
    find: "  out.sort(function(a,b){return (b.turn-a.turn)||(b.at-a.at);});\n",
    replace: "  out.sort(function(a,b){return (a.turn-b.turn)||(a.at-b.at);});\n",
    mustFail: P + LIST },
  { label: "an old save's payment in gold is read as nothing",
    find: "var q=qs[keys[i]],c=(q&&q.paid)?_paidCoin(q.paid):0;",
    replace: "var q=qs[keys[i]],c=(q&&q.paid)?(Number(q.paid.coin)||0):0;",
    mustFail: P + LIST },
  { label: "a long description is printed whole",
    find: "if(d.length>QUEST_SETTLED_DESC)d=d.slice(0,QUEST_SETTLED_DESC).replace(/\\s+\\S*$/,\"\")+\"\\u2026\";",
    replace: "",
    mustFail: P + CUT },
  { label: "a record with no title prints 'undefined'",
    find: "out.push({title:String(q.title||keys[i]),desc:",
    replace: "out.push({title:String(q.title),desc:",
    mustFail: P + CUT },
  { label: "the line drops what was paid",
    find: "+\" \\u2014 paid \"+fmtCoin(rows[i].coin)+\"\\n\";}",
    replace: "+\"\\n\";}",
    mustFail: P + CLOSE }
] });

// The record the list reads: the close must keep what it paid.
rc |= sabotage.prove({ file: "tag_table.js", command: SUITE, only: P, cases: [
  { label: "a close no longer keeps the money it paid",
    find: "memory.quests[_pk[_pi]].paid={xp:_rx?parseInt(_rx[1]):0,coin:_rg||0};",
    replace: "memory.quests[_pk[_pi]].paid={xp:_rx?parseInt(_rx[1]):0,coin:0};",
    mustFail: P + CLOSE }
] });

process.exit(rc);
