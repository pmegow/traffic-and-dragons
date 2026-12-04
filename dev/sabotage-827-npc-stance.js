// dev/sabotage-827-npc-stance.js — proves the #827 guards: a character's stance toward the player (the roster's `rel`)
// is shown to the player nowhere. Each clause plants one regression; the named test must fail. Groups: the pure rows
// (helpers.js), the NPC sheet (ui-sheets.js), the GM's roster keeping the stance (api.js: the fix is display only), and
// the panel's own line (ui-panels.js) through Chrome (skipped, said, without it).
//   node dev/sabotage-827-npc-stance.js      (browser driver: dev/cdp-browser.js)
var sabotage = require("./sabotage.js"), verdict = require("./battery-verdict.js"), chrome = require("./cdp-browser.js").locateChrome();
var SUITE = ["node", ["dev/tests-827-npc-stance.js"]];
var rows = [
  { label: "a row prints the stance again (the courier is labelled antagonist on arrival)",
    find: "    if(n.status)bits.push(n.status);\n",
    replace: "    if(n.status)bits.push(n.status);\n    if(n.rel&&n.rel!==\"unknown\")bits.push(n.rel);\n",
    mustFail: "#827 a World State row never prints the stance: the courier" },
  { label: "a row hides the stance only for a character with two forms (every other ally and enemy is labelled)",
    find: "    if(n.status)bits.push(n.status);\n",
    replace: "    if(n.status)bits.push(n.status);\n    if(n.rel&&n.rel!==\"unknown\"&&!formHasAlternate(n))bits.push(n.rel);\n",
    mustFail: "#827 a World State row never prints the stance, whatever it is and whoever filed it" }
];
var sheet = [
  { label: "the NPC sheet prints the stance row again",
    find: "  /* #827: the stance (wsNpc.rel) is never printed here; the hero's own bond and dynamic above are the player's record. */\n",
    replace: "  if(wsNpc&&wsNpc.rel&&wsNpc.rel!==\"unknown\")statusBlock+=csKv(\"NPC stance toward player\",escHtml(wsNpc.rel));\n",
    mustFail: "#827 the NPC sheet never prints the stance" }
];
var prompt = [
  { label: "the stance is taken from the GM's roster too (the fix must stay display only)",
    find: "else if(!npc.partyMember&&npc.rel&&npc.rel!==\"unknown\")npcBits.push(\"NPC stance: \"+npc.rel);",
    replace: "", mustFail: "#827 nothing but the display changed" }
];
var panel = [
  { label: "the panel reads the stance off the roster itself",
    find: "var _sbText=[_sbRows[i].text,_sbRows[i].faction].filter(",
    replace: "var _sbText=[_sbRows[i].text,(worldState.npcs.filter(function(n){return n.name===_sbRows[i].name;})[0]||{}).rel,_sbRows[i].faction].filter(",
    mustFail: "#740 a discovered character is listed with its faction and never its stance" }
];
var failed = sabotage.prove({ file: "helpers.js", command: SUITE, cases: rows });
if (!failed) failed = sabotage.prove({ file: "ui-sheets.js", command: SUITE, cases: sheet });
if (!failed) failed = sabotage.prove({ file: "api.js", command: SUITE, cases: prompt });
if (!failed) failed = sabotage.prove({ file: "ui-panels.js", skip: !chrome.path, command: ["node", ["dev/tests-611-mobile-browser.js"]], cases: panel });
if (!chrome.path && !failed) { verdict.reportSkip("sabotage-827-npc-stance.js", panel.length, chrome.why); process.exit(verdict.SKIP_EXIT); }
process.exit(failed ? 1 : 0);
