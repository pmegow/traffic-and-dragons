// dev/sabotage-871-settled-payments.js — proves the #871 guards guard: what closed quests already paid is listed, bounded,
// worded so a second payment for the same work is refused and a reward for new work is not, and carried by the quest block
// in both of its shapes. Each clause plants one regression; the NAMED test of dev/tests-871-settled-payments.js must fail.
//   node dev/sabotage-871-settled-payments.js
var sabotage = require("./sabotage.js");
var SUITE = ["node", ["dev/tests-871-settled-payments.js"]], P = "FAIL #871 ";
var CLOSE = "the close records what it paid, and the quest block says so from then on",
    WORDS = "the wording: never hand over, offer or suggest collecting the same payment again",
    NONE = "nothing paid: the block is byte for byte what it was",
    EMPTY = "with every quest closed the settled fee is still said",
    LIST = "the list is the newest payments, at most",
    CUT = "a long description is cut, a record with no title uses its key, and only a COMPLETED quest is listed";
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
  { label: "the list no longer says the money is already in the purse",
    find: " \\u2014 it is already in the purse. Never hand",
    replace: ". Never hand",
    mustFail: P + WORDS },
  { label: "the rule stops at paying: a button may still offer to collect the fee",
    find: "Never hand the same payment over, offer it or suggest collecting it again.",
    replace: "Never hand the same payment over again.",
    mustFail: P + WORDS },
  { label: "a reward for new work is no longer allowed for",
    find: ", and a reward for NEW work is a separate payment \\u2014 say in the story what a payment is for):\\n\";",
    replace: "):\\n\";",
    mustFail: P + WORDS },
  { label: "what a quest promised beyond the amount gained is forbidden with the rest",
    find: " Anything a quest promised beyond the amount shown is still owed, and a reward for NEW work",
    replace: " A reward for NEW work",
    mustFail: P + WORDS },
  { label: "a quest that paid only experience is listed as a settled fee",
    find: "    if(c>0&&q.status===\"completed\")out.push({title:String(q.title||keys[i]),",
    replace: "    if(q&&q.paid&&q.status===\"completed\")out.push({title:String(q.title||keys[i]),",
    mustFail: P + NONE },
  { label: "a failed or abandoned quest's coin is listed as its payment",
    find: "    if(c>0&&q.status===\"completed\")out.push(",
    replace: "    if(c>0)out.push(",
    mustFail: P + CUT },
  { label: "the header calls the gold the quest's fee, paid in full",
    find: "SETTLED PAYMENTS (gold the party received in the reply that closed each quest",
    replace: "SETTLED PAYMENTS (the fee of each quest, paid in full",
    mustFail: P + WORDS },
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
    find: "+\" \\u2014 received \"+fmtCoin(rows[i].coin)+\" at its close\\n\";}",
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

// The Console note on a payment made again (owner 2026-12-15).
var REPEAT = "a payment that looks like one already made is applied and noted once in the Console";
rc |= sabotage.prove({ file: "api.js", command: SUITE, only: P, cases: [
  { label: "any gold is a repeat payment", find: "return r.coin===got&&text", replace: "return text", mustFail: P + REPEAT },
  { label: "gold found on the road is a payment", find: "||!PAYMENT_SAID_RE.test(String(clean||\"\"))||", replace: "||", mustFail: P + REPEAT },
  { label: "the fee of an arc that ends here is a repeat payment", find: "/\\[A(?:RC|CT)_COMPLETE:|", replace: "/", mustFail: P + REPEAT },
  { label: "a sale is a repeat payment", find: "\\[(?:COMPANION_)?ITEM_LOST:|", replace: "", mustFail: P + REPEAT },
  { label: "a sale told in the newer tag is a repeat payment", find: "|\\[ITEM_OP:\\s*(?:move|destroy)\\b/i.test(text))return null;", replace: "/i.test(text))return null;", mustFail: P + REPEAT },
  { label: "the fee of the quest that closes now is a repeat payment", find: "  if(rows.some(function(r){return r.turn>=now;}))return null;\n", replace: "", mustFail: P + REPEAT },
  { label: "a close told again is said twice", find: "&&text.toLowerCase().indexOf(\"[quest:\"+r.title.toLowerCase()+\"|\")<0", replace: "", mustFail: P + REPEAT }
] });
rc |= sabotage.prove({ file: "game.js", command: SUITE, only: P, cases: [
  { label: "the turn never looks for a repeat payment", find: "{try{repeatPaymentToast(clean,resp);}catch", replace: "{try{}catch", mustFail: P + REPEAT },
  { label: "the note reaches no one", find: "  if(typeof showToast===\"function\")showToast(line,7000);\n", replace: "", mustFail: P + REPEAT }
] });

process.exit(rc);
