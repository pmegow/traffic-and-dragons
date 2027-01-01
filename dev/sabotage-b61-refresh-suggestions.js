// dev/sabotage-b61-refresh-suggestions.js — proves every #914 / B61 guard is real: live-state eligibility,
// per-turn cap (SUGGEST_REFRESH_MAX = 3), multi-set variety memory across clicks, busy / concurrency /
// campaign-switch guards, failure restore without burning a refresh slot, and Car Mode isolation.
//   node dev/sabotage-b61-refresh-suggestions.js
var sabotage = require("./sabotage.js");
var CMD = ["node", ["dev/tests-b61-refresh-suggestions.js"]];
var code = 0;
function prove(file, cases) { if (!code) code = sabotage.prove({ file: file, command: CMD, cases: cases }); }

prove("game.js", [
  { label: "canRefreshSuggestions allows refresh during pendingCheck / deathScene / downed",
    find: "if(worldState.deathScene||worldState.pendingCheck||worldState.downed)return false;",
    replace: "",
    mustFail: "canRefreshSuggestions gates strictly on live state" },
  { label: "canRefreshSuggestions allows refresh on an unapplied refusal",
    find: "if(typeof unappliedRefusalNow===\"function\"&&unappliedRefusalNow())return false;",
    replace: "",
    mustFail: "canRefreshSuggestions gates strictly on live state" },
  { label: "buildActionButtons ignores opts.noRefresh",
    find: "if(!(opts&&opts.noRefresh)&&canRefreshSuggestions()){",
    replace: "if(canRefreshSuggestions()){",
    mustFail: "canRefreshSuggestions gates strictly on live state" },
  { label: "refresh button carries .qa class (breaks Car Mode isolation)",
    find: "h+='<button type=\"button\" class=\"qa-refresh\"",
    replace: "h+='<button type=\"button\" class=\"qa qa-refresh\"",
    mustFail: "canRefreshSuggestions gates strictly on live state" },
  { label: "per-turn refresh cap is bypassed",
    find: "if(suggestRefreshesLeft()<=0){if(typeof showToast===\"function\")showToast(\"Suggestion refresh limit reached for this turn.\");return false;}",
    replace: "",
    mustFail: "multi-refresh accumulates all shown sets" },
  { label: "refresh stops passing accumulated shown sets (cycles back to set 1)",
    find: "var prevActs=suggestTurnBucket().shown.slice();",
    replace: "var prevActs=null;",
    mustFail: "multi-refresh accumulates all shown sets" },
  { label: "turn/campaign reset on suggestTurnBucket is broken",
    find: "if(_suggestTurnState.campId!==cid||_suggestTurnState.turn!==t){",
    replace: "if(false){",
    mustFail: "multi-refresh accumulates all shown sets" },
  { label: "refresh allows running while GM turn is busy",
    find: "if(typeof busy!==\"undefined\"&&busy){if(typeof showToast===\"function\")showToast(\"Wait for the turn to finish before refreshing suggestions.\");return false;}",
    replace: "",
    mustFail: "busy, concurrent in-flight refresh" },
  { label: "concurrent double-click refresh guard is removed",
    find: "if(_suggestRefreshBusy)return false;",
    replace: "",
    mustFail: "busy, concurrent in-flight refresh" },
  { label: "failed refresh fails to restore previous buttons and lastActions",
    find: "if(err.message!==\"stale\"&&campaignStill(_rMark,null)&&worldState.turn===_rTurnAt){",
    replace: "if(false){",
    mustFail: "busy, concurrent in-flight refresh" },
  { label: "stale refresh after campaign switch still saves over new campaign",
    find: "finally{_suggestRefreshBusy=false;}",
    replace: "finally{_suggestRefreshBusy=false;saveAll();}",
    mustFail: "busy, concurrent in-flight refresh" }
]);

process.exit(code);
