// dev/sabotage-874-designer-premise.js — proves the #874 R3 guards: the rule that finds a later act in a premise
// (designer-acts.js), the words the author is told, the bundled original that had to change, and the note under the
// Designer's premise field (blueprint-designer.html, in headless Chrome; each of those clauses runs its own test).
//   node dev/sabotage-874-designer-premise.js
var sabotage = require("./sabotage.js"), rc = 0;
var unit = ["node", ["dev/tests-723-designer-acts.js"]], browser = ["node", ["dev/tests-874-designer-premise-browser.js"]];
var T1 = "#874 a premise that names a later act is found, by its number or by its own title; the first act is never reported",
  T2 = "#874 what the author is told: the acts by number and title, and why it matters; nothing when the premise names none",
  T3 = "#874 no bundled original keeps a later act in its premise",
  T4 = "#884 a title inside a longer word names no act";
var P = "FAIL #874 designer premise ";
var B1 = P + "a premise that holds an act-by-act synopsis is warned about when the page is drawn, under that field",
  B2 = P + "the warning follows the typing, and the text is kept as written";
rc |= sabotage.prove({ file: "designer-acts.js", command: unit, cases: [
  { label: "the first act is reported", find: "function note(n,words){if(n>=2&&!found[n])found[n]=words;}", replace: "function note(n,words){if(n>=1&&!found[n])found[n]=words;}", mustFail: T1 },
  { label: "an act named by a digit is missed", find: "    while((m=digits.exec(text)))note(Number(m[1]),m[0]);\n", replace: "", mustFail: T1 },
  { label: "an act named by a roman numeral is missed", find: "    while((m=roman.exec(text)))note(romanNumber(m[1]),m[0]);\n", replace: "", mustFail: T1 },
  { label: "a roman numeral is read in small letters", find: "roman=/\\b(?:act|Act|ACT)\\s+([IVX]{1,4})\\b/g;", replace: "roman=/\\b(?:act|Act|ACT)\\s+([IVX]{1,4})\\b/gi;", mustFail: T1 },
  { label: "a roman four is read as six", find: "n+=a<b?-a:a;}", replace: "n+=a;}", mustFail: T1 },
  { label: "an act named by a number word is missed", find: "    while((m=words.exec(text)))note(ACT_NUMBER_WORDS.indexOf(m[1].toLowerCase()),m[0]);\n", replace: "", mustFail: T1 },
  { label: "an act named by an ordinal is missed", find: "    while((m=ordinals.exec(text)))note(ACT_ORDINAL_WORDS.indexOf(m[1].toLowerCase()),m[0]);\n", replace: "", mustFail: T1 },
  { label: "a title inside a sentence is reported", find: "        if(!/^[ \\t]*:/.test(after)&&!(opens&&/^[ \\t]*([.\\u2014\\u2013-]|\\r?\\n|$)/.test(after)))continue;\n", replace: "", mustFail: T1 },
  { label: "a title followed by a colon is missed", find: "if(!/^[ \\t]*:/.test(after)&&!(opens&&", replace: "if(!(opens&&", mustFail: T1 },
  { label: "a title that opens a line as a heading is missed", find: "if(!/^[ \\t]*:/.test(after)&&!(opens&&", replace: "if(!/^[ \\t]*:/.test(after)&&!(false&&", mustFail: T1 },
  { label: "a line that merely begins with a title is reported", find: "!(opens&&/^[ \\t]*([.\\u2014\\u2013-]|\\r?\\n|$)/.test(after)))continue;", replace: "!opens)continue;", mustFail: T1 },
  { label: "a title inside a longer word names its act", find: "        if(/[a-z0-9]$/.test(low.slice(0,at)))continue;", replace: "", mustFail: T4 },
  { label: "a title after a space is taken for part of a word", find: "        if(/[a-z0-9]$/.test(low.slice(0,at)))continue;", replace: "        if(/[a-z0-9 ]$/.test(low.slice(0,at)))continue;", mustFail: T4 },
  { label: "a title in the middle of a line is read as opening it", find: "opens=/(^|\\n)[ \\t]*$/.test(low.slice(0,at));", replace: "opens=true;", mustFail: T1 },
  { label: "a premise that is no text throws", find: "var text=typeof premise===\"string\"?premise:\"\",low=", replace: "var text=premise,low=", mustFail: T1 },
  { label: "a blueprint without a list of acts throws", find: "list=Array.isArray(acts)?acts:[],found={}", replace: "list=acts,found={}", mustFail: T1 },
  { label: "an act the blueprint does not have throws", find: "function actTitle(act){return act&&typeof act.title===\"string\"?", replace: "function actTitle(act){return typeof act.title===\"string\"?", mustFail: T1 },
  { label: "the acts are joined by commas alone", find: "(names.length?names.join(\", \")+\" and \":\"\")+last", replace: "(names.length?names.join(\", \")+\", \":\"\")+last", mustFail: T2 },
  { label: "the act's title is left out", find: "return \"Act \"+r.act+(r.title?\" (“\"+r.title+\"”)\":\"\");", replace: "return \"Act \"+r.act;", mustFail: T2 },
  { label: "a premise that names no later act is warned about", find: "    if(!names.length)return \"\";\n", replace: "", mustFail: T2 }
] });
rc |= sabotage.prove({ file: "samples/the_silence_between_leaves.blueprint", command: unit, cases: [
  { label: "the bundled original names a later act again", find: "GM truth: Grist is the kidnapper;", replace: "Act II: A Tale of Two Crowns. GM truth: Grist is the kidnapper;", mustFail: T3 },
  { label: "the bundled original loses what the GM must know from the start", find: "GM truth: Grist is the kidnapper; neither father ordered an abduction.", replace: "GM truth: neither father ordered an abduction.", mustFail: T3 }
] });
rc |= sabotage.prove({ file: "blueprint-designer.html", command: browser, only: P, cases: [
  { label: "no note is drawn under the premise", find: "\"One paragraph: the world, the threat, why it matters.\"))+premiseActsNote();", replace: "\"One paragraph: the world, the threat, why it matters.\"));", mustFail: B1 },
  { label: "the note is drawn hidden whatever the premise says", find: "data-premise-acts='1'\"+(t?\"\":\" hidden\")+\">\"", replace: "data-premise-acts='1' hidden>\"", mustFail: B1 },
  { label: "the note is drawn without the blueprint's acts", find: "function premiseActsNote(){var t=DesignerActs.premiseActsText(bp.premise,bp.acts);", replace: "function premiseActsNote(){var t=DesignerActs.premiseActsText(bp.premise,[]);", mustFail: B1 },
  { label: "the note is not announced", find: "role='status' data-premise-acts='1'", replace: "data-premise-acts='1'", mustFail: B1 },
  { label: "the note is not in the warning colour", find: "<p class='form-spoil' role='status' data-premise-acts='1'", replace: "<p role='status' data-premise-acts='1'", mustFail: B1 },
  { label: "the note is not painted while the author types", find: "  if(sec===\"meta\"&&k===\"premise\")premiseActsPaint();/* #874 R3 */\n", replace: "", mustFail: B2 },
  { label: "a painted note stays hidden", find: "var t=DesignerActs.premiseActsText(bp.premise,bp.acts);el.textContent=t;el.hidden=!t;", replace: "var t=DesignerActs.premiseActsText(bp.premise,bp.acts);el.textContent=t;el.hidden=true;", mustFail: B2 },
  { label: "a painted note keeps its old words", find: "var t=DesignerActs.premiseActsText(bp.premise,bp.acts);el.textContent=t;el.hidden=!t;", replace: "var t=DesignerActs.premiseActsText(bp.premise,bp.acts);el.hidden=!t;", mustFail: B2 }
] });
process.exit(rc ? 1 : 0);
