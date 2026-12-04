// dev/sabotage-821-form-secret.js — proves the guards on A FORM IS NOT GIVEN AWAY (#821): what the GM is told of a
// character with two forms (the look in use is "what the player sees", the other is hidden, an unstated form keeps both
// names), the rule that a form is narrated as what it simply is until the player has seen it change (the volatile FORMS
// block for a character, the bestiary line for a creature), the Designer's word list, and the Designer's warning under
// each appearance field. Each clause plants one regression and runs ITS OWN test.
//   node dev/sabotage-821-form-secret.js
// The Designer clauses drive Chrome through dev/cdp-browser.js; a machine without it skips them out loud.
var sabotage = require("./sabotage.js"), verdict = require("./battery-verdict.js"), chrome = require("./cdp-browser.js").locateChrome();
var P = "FAIL #821 ", CMD = ["node", ["dev/tests-821-form-secret.js"]];
var ALT = P + "a character in its alternate form: the GM is told that look is what the player sees, and the true one is hidden",
  TRUE = P + "a character in its true form: the alternate is the hidden one, and a change swaps them",
  NONE = P + "a look that was never written is not invented: only what the entry holds is told",
  STORY = P + "a form the story has not stated yet keeps both looks under their own names",
  RULE = P + "the rule: a form is narrated as what it simply is, never as a disguise, until the player has seen it change",
  CREATURE = P + "a creature with two forms carries the same rule on its own bestiary line, and a plain creature does not",
  WORDS = P + "the Designer's word list finds what gives a form away, in the order written",
  QUIET = P + "the word list is quiet on a plain look";
var api = [
  { label: "the look in use is handed over as the alternate appearance again", find: '(seen?" The player sees: "+formSentence(seen):"")', replace: '(seen?" Alternate appearance: "+formSentence(seen):"")', mustFail: ALT },
  { label: "the hidden look is the one in use", find: 'hidden=f?formView(n,f==="true"?"alternate":"true").desc:"";', replace: 'hidden=f?formView(n,f).desc:"";', mustFail: ALT },
  { label: "the hidden look is named for the wrong form", find: '" Hidden until they change (the "+(f==="true"?"alternate":"true")+" form): "', replace: '" Hidden until they change (the "+f+" form): "', mustFail: ALT },
  { label: "the look in use is always the alternate's", find: 'f=formOf(n,n);seen=f?formView(n,f).desc:"";', replace: 'f=formOf(n,n);seen=f?formView(n,"alternate").desc:"";', mustFail: TRUE },
  { label: "a hidden look that was never written is named anyway", find: '(hidden?" Hidden until they change (the "', replace: '(f?" Hidden until they change (the "', mustFail: NONE },
  { label: "an unstated form is told as the alternate", find: 'f=formOf(n,n);seen=', replace: 'f=formOf(n,n)||"alternate";seen=', mustFail: STORY },
  { label: "the rule is gone from the FORMS block", find: 'the player\'s sheet shows only the current one. "+FORM_SECRET+"):\\n"', replace: 'the player\'s sheet shows only the current one):\\n"', mustFail: RULE },
  { label: "the rule no longer forbids calling a form a disguise", find: "never say or hint that it is a disguise, a glamour, a mask, an illusion or a false shape, never describe or name the other form", replace: "never describe or name the other form", mustFail: RULE },
  { label: "the rule never lets go, even after the player has seen the change", find: 'var FORM_SECRET="Until the player has seen one change, narrate it', replace: 'var FORM_SECRET="Narrate it', mustFail: RULE },
  { label: "the rule lets a giveaway name through", find: ', and never call it by a word that gives the other form away";', replace: '";', mustFail: RULE },
  { label: "a creature's forms line carries no rule", find: "\n    +FORM_SECRET_CREATURE;/* #821 */", replace: ";", mustFail: CREATURE },
  { label: "the creature's rule no longer forbids calling a form a disguise", find: "narrate it as what the form it is in simply is: never say or hint that it is a disguise, a glamour or a false shape, and never describe the other form.", replace: "never describe the other form.", mustFail: CREATURE }
];
var helpers = [
  { label: "\"disguised\" is not a giveaway", find: "  /\\bdisguis\\w*/i,", replace: "  ", mustFail: WORDS },
  { label: "\"secretly\" is not a giveaway", find: "/\\bsecretly\\b/i,", replace: "", mustFail: WORDS },
  { label: "\"posing as\" is not a giveaway", find: "/\\bpos(?:es|ing) as\\b/i,", replace: "", mustFail: WORDS },
  { label: "the words are named in the table's order, not as written", find: "  hits.sort(function(a,b){return a.at-b.at;});\n", replace: "", mustFail: WORDS },
  { label: "a glamorous woman is taken for a glamoured one", find: "/\\bglamou?r(?:s|ed|ing)?\\b/i", replace: "/\\bglamou?r\\w*/i", mustFail: QUIET },
  { label: "\"really tall\" is taken for \"really a\"", find: "/\\b(?:really|actually) an? \\w+/i", replace: "/\\b(?:really|actually)\\b/i", mustFail: QUIET }
];
var BP = "FAIL #821 designer spoiler ", BCMD = ["node", ["dev/tests-821-designer-spoiler-browser.js"]];
var DRAWN = BP + "an alternate appearance that says \"Disguised\" is warned about when the card is drawn, under that field",
  TYPED = BP + "the warning follows the typing, and the text is kept as written",
  BEAST = BP + "a creature's appearance and its alternate are watched the same way",
  LARGE = BP + "the large editor writes through to the same warning";
var page = [
  { label: "the alternate appearance has no warning", find: '+formSpoilNote(sec,i,"altDesc",o.altDesc)', replace: "", mustFail: DRAWN },
  { label: "the warning does not name the word", find: 'w.map(function(x){return "“"+x+"”";}).join(", ")', replace: '"A word"', mustFail: DRAWN },
  { label: "the warning is drawn but never shown", find: "\"'\"+(t?\"\":\" hidden\")+\">\"+esc(t)+\"</p>\";}", replace: "\"' hidden>\"+esc(t)+\"</p>\";}", mustFail: DRAWN },
  { label: "the warning is drawn on a field with nothing to warn about", find: "\"'\"+(t?\"\":\" hidden\")+\">\"+esc(t)+\"</p>\";}", replace: "\"'>\"+esc(t||\"Check this text.\")+\"</p>\";}", mustFail: DRAWN },
  { label: "the warning does not follow the typing", find: '  if((sec==="npc"||sec==="creature")&&(k==="desc"||k==="altDesc"))formSpoilPaint(sec,i,k,v);/* #821 */\n', replace: "", mustFail: TYPED },
  { label: "a warning stays after the text is made plain", find: "var t=formSpoilText(text);el.textContent=t;el.hidden=!t;", replace: "var t=formSpoilText(text);if(t){el.textContent=t;el.hidden=false;}", mustFail: TYPED },
  { label: "the text that is warned about is not kept", find: '  if((sec==="npc"||sec==="creature")&&(k==="desc"||k==="altDesc"))formSpoilPaint(sec,i,k,v);/* #821 */\n', replace: '  if((sec==="npc"||sec==="creature")&&(k==="desc"||k==="altDesc")){formSpoilPaint(sec,i,k,v);if(formSpoilerWords(v).length)bpFieldSet(sec,i,j,k,"");}\n', mustFail: TYPED },
  { label: "an NPC's true appearance has no warning", find: '+formSpoilNote(sec,i,"desc",o.desc)', replace: "", mustFail: TYPED },
  { label: "only the alternate appearance is followed while typing", find: '(k==="desc"||k==="altDesc"))formSpoilPaint(', replace: '(k==="altDesc"))formSpoilPaint(', mustFail: TYPED },
  { label: "a creature's appearance has no warning", find: '+formSpoilNote("creature",i,"desc",C.desc)', replace: "", mustFail: BEAST },
  { label: "a creature's fields are not followed while typing", find: 'if((sec==="npc"||sec==="creature")&&(k==="desc"||k==="altDesc"))formSpoilPaint(', replace: 'if(sec==="npc"&&(k==="desc"||k==="altDesc"))formSpoilPaint(', mustFail: BEAST },
  { label: "the large editor's typing reaches no warning", find: 'var el=document.querySelector("[data-spoil=\'"+sec+"-"+i+"-"+k+"\']");if(!el)return;', replace: 'var el=document.activeElement&&document.activeElement.id==="bo-ta"?null:document.querySelector("[data-spoil=\'"+sec+"-"+i+"-"+k+"\']");if(!el)return;', mustFail: LARGE }
];
var failed = sabotage.prove({ file: "api.js", command: CMD, only: P, cases: api });
if (!failed) failed = sabotage.prove({ file: "helpers.js", command: CMD, only: P, cases: helpers });
if (!failed) failed = sabotage.prove({ file: "blueprint-designer.html", skip: !chrome.path, command: BCMD, only: BP, cases: page });
if (!chrome.path && !failed) { verdict.reportSkip("sabotage-821-form-secret.js", page.length, chrome.why); process.exit(verdict.SKIP_EXIT); }
process.exit(failed ? 1 : 0);
