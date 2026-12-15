// dev/sabotage-872-usage-units.js — proves the #872 guards guard: recorded usage has ONE unit (`in` is uncached input for every
// provider), the Usage modal prints the shared share, no cache read is priced at $0, and the operator console prices a server
// row for Gemini once. Each clause plants one regression; the NAMED test of dev/tests-872-usage-units.js must then fail (each
// clause runs its own test: the group's `only:`). A mutation that changes no bytes is a hard failure.
//   node dev/sabotage-872-usage-units.js
var sabotage = require("./sabotage.js");
var SUITE = ["node", ["dev/tests-872-usage-units.js"]], P = "FAIL #872 ";
var rc = 0;

rc |= sabotage.prove({ file: "globals.js", command: SUITE, only: P, cases: [
  { label: "Gemini's input holds the cached tokens again (the meter counts cache reads twice)",
    find: "in:Math.max(0,(u.promptTokenCount||0)-_cached)",
    replace: "in:u.promptTokenCount||0",
    mustFail: P + "gemini: `in` is the uncached input" },
  { label: "a cached count above the prompt gives a negative input",
    find: "in:Math.max(0,(u.promptTokenCount||0)-_cached)",
    replace: "in:(u.promptTokenCount||0)-_cached",
    mustFail: P + "gemini: `in` is the uncached input" },
  { label: "a Gemini cache read is free (the cost drops by the cached share)",
    find: "\"gemini-3.8-flash\": {in:0.75, out:3.75, cacheWrite:0, cacheRead:0.75},",
    replace: "\"gemini-3.8-flash\": {in:0.75, out:3.75, cacheWrite:0, cacheRead:0},",
    mustFail: P + "cost: a Gemini turn costs what it cost before" },
  { label: "a cached GPT prompt is priced at $0 again",
    find: "\"gpt-5.6-sol\":  {in:5.00, out:30.00, cacheWrite:0, cacheRead:5.00},",
    replace: "\"gpt-5.6-sol\":  {in:5.00, out:30.00, cacheWrite:0, cacheRead:0},",
    mustFail: P + "cost: a cached OpenAI prompt is not priced at $0" },
  { label: "one pricing row keeps a free cache read (a history row prices old records)",
    find: "\"gemini-3.6-flash\": {in:0.75, out:3.75, cacheWrite:0, cacheRead:0.75},",
    replace: "\"gemini-3.6-flash\": {in:0.75, out:3.75, cacheWrite:0, cacheRead:0},",
    mustFail: P + "the class: no pricing row prices a cache read at $0" }
] });

rc |= sabotage.prove({ file: "helpers.js", command: SUITE, only: P, cases: [
  { label: "the share counts cache reads twice in its total (36.7% reads as 27%)",
    find: "function cacheShare(b){var all=b?(b.in||0)+(b.cacheRead||0):0;",
    replace: "function cacheShare(b){var all=b?(b.in||0)+2*(b.cacheRead||0):0;",
    mustFail: P + "the meter: the Silence playtest reads 37%" },
  { label: "nothing recorded reads as 0% (a dead-cache warning on a campaign with no turn yet)",
    find: "return all?Math.round(100*(b.cacheRead||0)/all):null;}",
    replace: "return all?Math.round(100*(b.cacheRead||0)/all):0;}",
    mustFail: P + "the meter: the Silence playtest reads 37%" },
  { label: "the health dot judges a Gemini turn by its uncached input alone",
    find: "\"gemini-server\":{label:\"Gemini\",byRatio:false,counts:function(he){return ((he.in||0)+(he.cr||0))>1000;},",
    replace: "\"gemini-server\":{label:\"Gemini\",byRatio:false,counts:function(he){return (he.in||0)>1000;},",
    mustFail: P + "the health dot: a Gemini turn through the server" }
] });

rc |= sabotage.prove({ file: "ui-modals.js", command: SUITE, only: P, cases: [
  { label: "the Usage modal computes a share of its own",
    find: "pct=cacheShare(tb);if(pct===null)return \"\";",
    replace: "pct=tb&&(tb.in+tb.cacheRead)?Math.round(100*tb.cacheRead/(tb.in+tb.cacheRead+tb.cacheRead)):null;if(pct===null)return \"\";",
    mustFail: P + "the meter: the Silence playtest reads 37%" }
] });

rc |= sabotage.prove({ file: "admin_console.html", command: SUITE, only: P, cases: [
  { label: "the operator console prices a Gemini row's cached tokens twice",
    find: "var uncached=inclusiveInput[u.provider]?Math.max(0,Number(u.tokIn||0)-Number(u.cacheRead||0)):Number(u.tokIn||0);",
    replace: "var uncached=Number(u.tokIn||0);",
    mustFail: P + "the operator console: a server row for Gemini" }
] });

// ── the trace ──
rc |= sabotage.prove({ file: "api.js", command: SUITE, only: P, cases: [
  { label: "the trace hashes the whole prompt (the scene moves it every turn: every turn reads as a changed stable half)",
    find: "var tr={sh:(_stableHashOf(sys.stable)>>>0).toString(36),sl:sys.stable.length};",
    replace: "var tr={sh:(_stableHashOf(sys.stable+sys.volatile)>>>0).toString(36),sl:sys.stable.length};",
    mustFail: P + "the trace: the cache outcome of a turn" },
  { label: "a header is stored as it came (outside data in the save and on the health line)",
    find: "if(typeof word===\"string\"&&CACHE_STATUS_WORD.test(word))tr.cs=word;",
    replace: "if(word)tr.cs=word;",
    mustFail: P + "the trace: the cache outcome of a turn" },
  { label: "the ring drops the server's word",
    find: "if(trace){if(trace.cs)_he.cs=trace.cs;",
    replace: "if(trace){",
    mustFail: P + "the trace: the health ring keeps it" },
  { label: "the transport stops reading the header",
    find: "return {ok:r.ok,status:r.status,raw:raw,cache:_cacheStatusHeader(r)};",
    replace: "return {ok:r.ok,status:r.status,raw:raw};",
    mustFail: P + "the trace: the transport hands the word" },
  { label: "callGM stops handing the trace to the ring",
    find: "_usageWorld,_kind===\"turn\"?cacheTraceOf(sys,res.cache):null);",
    replace: "_usageWorld);",
    mustFail: P + "the trace: the transport hands the word" },
  { label: "a header that cannot be read fails the turn",
    find: "r.headers.get(\"X-TND-Cache-Status\"))||null;}catch(e){return null;}}",
    replace: "r.headers.get(\"X-TND-Cache-Status\"))||null;}catch(e){throw e;}}",
    mustFail: P + "the trace: the transport hands the word" }
] });

rc |= sabotage.prove({ file: "helpers.js", command: SUITE, only: P, cases: [
  { label: "the dead-cache line stops saying what the server answered",
    find: "(function(){var n=cacheTraceNote(cs);return n?\" (\"+n+\")\":\"\";})()",
    replace: "\"\"",
    mustFail: P + "the trace: a dead cache says what the server answered" },
  { label: "a moved stable prompt is not counted",
    find: "for(i=1;i<hashes.length;i++)if(hashes[i]!==hashes[i-1])moved++;",
    replace: "for(i=1;i<hashes.length;i++)if(false)moved++;",
    mustFail: P + "the trace: a dead cache says what the server answered" },
  { label: "the health line prints a word that is not a plain one",
    find: "if(typeof he.cs===\"string\"&&CACHE_STATUS_WORD.test(he.cs)){",
    replace: "if(typeof he.cs===\"string\"){",
    mustFail: P + "the trace: a dead cache says what the server answered" }
] });

rc |= sabotage.prove({ file: "dev/cache-trace.js", command: SUITE, only: P, cases: [
  { label: "the tool marks every traced turn as a changed stable prompt",
    find: "var changed = hash !== \"-\" && prev !== null && hash !== prev;",
    replace: "var changed = hash !== \"-\";",
    mustFail: P + "the trace: dev/cache-trace.js prints the ring" },
  { label: "an empty ring prints an empty table and exits green",
    find: "if (!ring.length) { console.error(\"cache-trace: no story turn on the health ring of this save\"); process.exit(1); }",
    replace: "if (!ring.length) { console.error(\"cache-trace: nothing\"); }",
    mustFail: P + "the trace: dev/cache-trace.js prints the ring" }
] });

process.exit(rc);
