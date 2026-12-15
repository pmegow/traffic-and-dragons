// dev/sabotage-869-nested-quote.js — proves the guard on the sentence splitter (#869, the R14 scene of the field review): a
// single closing quotation mark left after a full stop closes the sentence before it, so the sentence after a quotation
// inside a quotation is whole and a judge's exact quote of it is accepted; an opening mark and an apostrophe stay put,
// double marks are read as before, and a clause lifted out of a longer sentence is still refused.
//   node dev/sabotage-869-nested-quote.js
var sabotage = require("./sabotage.js");
var P = "FAIL #869 judge ", CMD = ["node", ["dev/tests-869-knowledge-judge.js"]];
var R = "FAIL #869 field replay ", REPLAY = ["node", ["dev/tests-869-field-replay.js"]];
var T = P + "a sentence that follows a quotation inside a quotation is whole: the closing mark belongs to the sentence it closes (the R14 scene of the field review)";
var rc = 0;

rc |= sabotage.prove({ file: "knowledge.js", command: CMD, only: P, cases: [
  { label: "the stray closing mark opens the next sentence again",
    find: "    if(m){out[out.length-1]+=m[0];raw[i]=raw[i].slice(m[0].length);if(!raw[i])continue;}\n",
    replace: "",
    mustFail: T },
  { label: "the mark is taken off the next sentence and lost",
    find: "    if(m){out[out.length-1]+=m[0];raw[i]=raw[i].slice(m[0].length);",
    replace: "    if(m){raw[i]=raw[i].slice(m[0].length);",
    mustFail: T },
  { label: "a typographic closing mark is not read",
    find: "/^[\"\\u201d]*['\\u2019][\"'\\u2019\\u201d]*(?=\\s|$)/.exec(raw[i]):null;",
    replace: "/^[\"]*['][\"']*(?=\\s|$)/.exec(raw[i]):null;",
    mustFail: T },
  { label: "an opening mark or an apostrophe at the start of a sentence is moved too",
    find: "['\\u2019][\"'\\u2019\\u201d]*(?=\\s|$)/.exec(raw[i]):null;",
    replace: "['\\u2019][\"'\\u2019\\u201d]*/.exec(raw[i]):null;",
    mustFail: T },
  { label: "double marks are moved as well, which changes what reads as speech",
    find: "/^[\"\\u201d]*['\\u2019][\"'\\u2019\\u201d]*(?=\\s|$)/.exec(raw[i]):null;",
    replace: "/^[\"'\\u2019\\u201d]+(?=\\s|$)/.exec(raw[i]):null;",
    mustFail: T }
] });

rc |= sabotage.prove({ file: "knowledge.js", command: CMD, only: P, cases: [
  { label: "a quote of a sentence that ends in a closing mark must carry the mark and the stop exactly",
    find: "  function bare(s){return s.replace(/[.?!\\s'\\u2019]+$/,\"\");}",
    replace: "  function bare(s){return s.replace(/[.?!\\s]+$/,\"\");}",
    mustFail: T },
  { label: "a question followed by a closing mark is matched to the statement that shares its words",
    find: "  function asks(s){return /\\?['\\u2019\\s]*$/.test(s);}",
    replace: "  function asks(s){return /\\?\\s*$/.test(s);}",
    mustFail: T }
] });

// The saved field calls: the R14 discovery is on record only while the splitter reads the scene.
rc |= sabotage.prove({ file: "knowledge.js", command: REPLAY, only: R, cases: [
  { label: "on the saved scene, the signed order read aloud is cut again and its discovery lost",
    find: "    m=(out.length&&/[.?!]$/.test(out[out.length-1]))?",
    replace: "    m=(false&&out.length&&/[.?!]$/.test(out[out.length-1]))?",
    mustFail: R + "discoveries: a judge that answers the key gets each one recorded, or the engine sets it aside for the one reason named" }
] });

process.exit(rc);
