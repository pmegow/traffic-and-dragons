// dev/sabotage-874-designer-guidance.js — proves the guards of the Designer's guidance (#874): the tips, the one rule
// on secrets and its three readers (node), and the assistant dialog's X and Tips (headless Chrome, one test a clause).
//   node dev/sabotage-874-designer-guidance.js
var sabotage = require("./sabotage.js"), rc = 0;
var unit = ["node", ["dev/tests-874-designer-guidance.js"]], browser = ["node", ["dev/tests-874-designer-tips-browser.js"]];
var T2 = "the tips say what the author must know of secrets, the premise and what a campaign keeps",
  T3 = "the panel's markup: a heading and a paragraph for each tip, nothing unescaped",
  T4 = "the rule the models are sent: the premise is the home of what the GM must know",
  T5 = "the Review, the fix writer and the assistant all carry that one rule, and the two stale sentences are gone";
var P = "FAIL #874 designer tips ";
var B1 = P + "the dialog closes by an X in its top right corner, named Close for a screen reader",
  B2 = P + "Tips sits in the bottom right corner, and a press opens what an author should know";
rc |= sabotage.prove({ file: "designer-guidance.js", command: unit, cases: [
  { label: "a tip's title is written unescaped", find: "return \"<h3>\"+esc(t.title)+\"</h3><p>\"", replace: "return \"<h3>\"+t.title+\"</h3><p>\"", mustFail: T3 },
  { label: "a tip's text is written unescaped", find: "\"</h3><p>\"+esc(t.text)+\"</p>\";", replace: "\"</h3><p>\"+t.text+\"</p>\";", mustFail: T3 },
  { label: "a quote mark is written unescaped", find: ".replace(/\"/g,\"&quot;\");}", replace: ";}", mustFail: T3 },
  { label: "the tips name another mark than GM truth", find: "Write them in the premise after the words “GM truth:”.", replace: "Write them in the premise after the words “Private:”.", mustFail: T2 },
  { label: "the order of reading is no longer the first tip", find: "{title:\"What the GM reads, and when\",", replace: "{title:\"What the GM reads and when\",", mustFail: T2 },
  { label: "the tips drop what a campaign keeps", find: "A change you save reaches new campaigns only. ", replace: "", mustFail: T2 },
  { label: "the rule lets a GM truth be flagged for standing in the premise", find: " Never raise a finding against a \\\"GM truth:\\\" statement for standing in the premise, and never propose moving it out.", replace: "", mustFail: T4 },
  { label: "the rule allows an act plan in the premise", find: " it never names a later act by number or as a heading;", replace: "", mustFail: T4 },
  { label: "the rule says a later act is visible early", find: "A later act's goal, turning point, reward and arcs are withheld until that act opens.", replace: "A later act's goal is visible early.", mustFail: T4 },
  { label: "the rule drops the home of a timed truth", find: "belongs ONLY in an NPC's singular secret field with revealAct (an integer, 1-based act number)", replace: "belongs in the notes", mustFail: T4 }
] });
rc |= sabotage.prove({ file: "blueprint-designer.html", command: unit, cases: [
  { label: "the Review is not sent the rule", find: "early-act behavior. \"+DesignerGuidance.secrets+\" For legacy files", replace: "early-act behavior. For legacy files", mustFail: T5 },
  { label: "the fix writer is not sent the rule", find: "legacy input. \"+DesignerGuidance.secrets+\" Notes hold", replace: "legacy input. Notes hold", mustFail: T5 },
  { label: "the Review's story pass does not read the premise", find: "a premise that names a later act or carries an act-by-act plan, ", replace: "", mustFail: T5 },
  { label: "the guidance is not loaded by the page", find: "<script src=\"designer-guidance.js\"></script>\n", replace: "", mustFail: T5 }
] });
rc |= sabotage.prove({ file: "designer-assistant.js", command: unit, cases: [
  { label: "the assistant drops the rule its host hands it", find: "+(guidance?' '+guidance:'');}", replace: ";}", mustFail: T5 }
] });
rc |= sabotage.prove({ file: "designer-assistant-ui.js", command: unit, cases: [
  { label: "the page hands the assistant no rule", find: ",\n    guidance:DesignerGuidance.secrets};", replace: "};", mustFail: T5 }
] });
rc |= sabotage.prove({ file: "designer-assistant-ui.js", command: browser, only: P, cases: [
  { label: "the button says Close again", find: "aria-label=\"Close\" title=\"Close\">&#215;</button>", replace: "aria-label=\"Close\" title=\"Close\">Close</button>", mustFail: B1 },
  { label: "the X has no name for a screen reader", find: " aria-label=\"Close\" title=\"Close\">&#215;", replace: " title=\"Close\">&#215;", mustFail: B1 },
  { label: "a press on Tips opens nothing", find: "tipsPanel.hidden=!tipsPanel.hidden;", replace: "", mustFail: B2 },
  { label: "the Tips button does not say whether it is open", find: "tipsButton.setAttribute('aria-expanded',tipsPanel.hidden?'false':'true');", replace: "", mustFail: B2 },
  { label: "the tips are open before any press", find: "class=\"assistant-tips\" hidden>", replace: "class=\"assistant-tips\">", mustFail: B2 },
  { label: "the panel holds no tips", find: "hidden>'+DesignerGuidance.tipsHtml()+'</div>';", replace: "hidden></div>';", mustFail: B2 }
] });
rc |= sabotage.prove({ file: "blueprint-designer.html", command: browser, only: P, cases: [
  { label: "Tips sits in the bottom left corner", find: ".assistant-foot{display:flex;justify-content:flex-end;", replace: ".assistant-foot{display:flex;justify-content:flex-start;", mustFail: B2 },
  { label: "the X is too small to press", find: ".assistant-x{min-width:36px;padding:6px 0;font-size:18px;line-height:1}", replace: ".assistant-x{padding:0;font-size:9px;line-height:1;border:0}", mustFail: B1 }
] });
process.exit(rc ? 1 : 0);
