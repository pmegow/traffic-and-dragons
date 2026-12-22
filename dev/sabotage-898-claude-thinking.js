// sabotage-898-claude-thinking.js — prove the #898 guards are not decorative.
// #898 (owner 2026-12-21): Sonnet 5.6 replaces Sonnet 5 as the game's Claude model. It always thinks: Anthropic answers
// thinking:"disabled" with HTTP 400, so every Claude call would fail if the old rule reached it. One table
// (CLAUDE_THINKING, globals.js) decides how a family is told to think, and the price table is read by the first key an id
// begins with. Each mutation removes one load-bearing clause; the named test must turn red, and sabotage.js restores
// byte-identical source after every case.
var sabotage=require("./sabotage.js"),rc=0;
var ENGINE=["node",["dev/run-tests.js","prompt caching split"]];

rc|=sabotage.prove({file:"globals.js",command:ENGINE,cases:[
  {label:"the 5.6 row is gone, so the Claude 5 row turns thinking off for Sonnet 5.6 (HTTP 400 on every call)",
   mustFail:"#898 Sonnet 5.6 always thinks",
   find:'  {re:/^claude-(sonnet|opus)-5-6/,effort:"low",room:CLAUDE_THINK_ROOM},\n',
   replace:''},
  {label:"the rows are in the wrong order: the family row matches first",
   mustFail:"#898 Sonnet 5.6 always thinks",
   find:'  {re:/^claude-(sonnet|opus)-5-6/,effort:"low",room:CLAUDE_THINK_ROOM},\n  {re:/^claude-(sonnet|opus)-5/,off:true}\n',
   replace:'  {re:/^claude-(sonnet|opus)-5/,off:true},\n  {re:/^claude-(sonnet|opus)-5-6/,effort:"low",room:CLAUDE_THINK_ROOM}\n'},
  {label:"a model that always thinks gets no room for the thought (a reply can stop before any text)",
   mustFail:"#898 Sonnet 5.6 always thinks",
   find:'body.max_tokens=(body.max_tokens||0)+r.room;',
   replace:''},
  {label:"effort is left at the model's default (medium): more thought, more cost, slower turns",
   mustFail:"#898 Sonnet 5.6 always thinks",
   find:'else{body.output_config={effort:r.effort};',
   replace:'else{'},
  {label:"the vision builder skips the thinking rule",
   mustFail:"#898 Sonnet 5.6 always thinks",
   find:'claudeThinkingApply(body,model);/* the same thinking rule as buildBody (#898) */',
   replace:'/* no thinking rule */'},
  {label:"the 5.6 price row sits below the Sonnet 5 row, which its id begins with (cache reads billed at twice the rate)",
   mustFail:"#898 Sonnet 5.6 is the Claude model",
   find:'  "claude-sonnet-5-6":{in:2.00, out:10.00, cacheWrite:2.50, cacheRead:0.10},\n  "claude-sonnet-5":  {in:2.00, out:10.00, cacheWrite:2.50, cacheRead:0.20},',
   replace:'  "claude-sonnet-5":  {in:2.00, out:10.00, cacheWrite:2.50, cacheRead:0.20},\n  "claude-sonnet-5-6":{in:2.00, out:10.00, cacheWrite:2.50, cacheRead:0.10},'},
  {label:"the escalation model stays on Sonnet 5 while the default moved",
   mustFail:"#898 Sonnet 5.6 is the Claude model",
   find:'upgradeModel:"claude-sonnet-5-6",',
   replace:'upgradeModel:"claude-sonnet-5",'}
]});

process.exit(rc);
