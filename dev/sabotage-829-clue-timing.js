// dev/sabotage-829-clue-timing.js — proves the #829 guards: the two lines that ride the skeleton's GM-EYES fence (a name
// written in a tag says only what the thing appears to be; a clue waits until its arc is current) and the same sentence
// in the sheet's Define item request. Each clause plants one regression; the named test must fail.
//   node dev/sabotage-829-clue-timing.js
var sabotage = require("./sabotage.js");
var SUITE = ["node", ["dev/tests-829-clue-timing.js"]];
var CLUE_GATE = "if(!(typeof codaState===\"function\"&&codaState()))lines.push(\"A CLUE WAITS FOR ITS ARC:";
var block = [
  { label: "the names line is gone (a coined name may say what the GM knows)",
    find: "  lines.push(\"WHAT THE PLAYER READS:", replace: "  if(0)lines.push(\"WHAT THE PLAYER READS:",
    mustFail: "#829 the names line" },
  { label: "the names line leaves out the item definition the player also reads",
    find: " and every [ITEM_DEF:] effect is printed for the player.", replace: " is printed for the player.",
    mustFail: "#829 the names line" },
  { label: "the names line no longer says how a name changes once the truth is out",
    find: " When the story reveals the truth, rename it then ([ITEM_RENAMED:old name|new name]).", replace: "",
    mustFail: "#829 the names line" },
  { label: "the clue line is gone (a close look is answered with a later arc's clue)",
    find: CLUE_GATE, replace: "if(0)lines.push(\"A CLUE WAITS FOR ITS ARC:",
    mustFail: "#829 the clue line" },
  { label: "the clue line starves the arc being played (its own clues are no longer given freely)",
    find: " The CURRENT arc's clues are given freely.", replace: "",
    mustFail: "#829 the clue line" },
  { label: "the clue line allows a lie where a close look comes too early",
    find: " never a lie the reveal will contradict, never the detail that solves it.", replace: " never the detail that solves it.",
    mustFail: "#829 the clue line" },
  { label: "the clue line rides an epilogue, where no arc is current",
    find: CLUE_GATE, replace: "lines.push(\"A CLUE WAITS FOR ITS ARC:",
    mustFail: "#829 an epilogue keeps the names line and drops the clue line" },
  { label: "the names line is dropped in an epilogue with the clue line",
    find: "  lines.push(\"WHAT THE PLAYER READS:", replace: "  if(!(typeof codaState===\"function\"&&codaState()))lines.push(\"WHAT THE PLAYER READS:",
    mustFail: "#829 an epilogue keeps the names line and drops the clue line" },
  { label: "the lines ride below the hero's own stake, which reads \"stay fenced as above\"",
    find: "  lines.push(\"WHAT THE PLAYER READS:", replace: "  lines.push(\"THE HERO'S OWN STAKE (moved)\");lines.push(\"WHAT THE PLAYER READS:",
    mustFail: "#829 both lines ride right after the GM-EYES fence" }
];
var define = [
  { label: "the Define item request no longer holds the definition to what the hero has learned",
    find: "    +\"Say only what \"+((worldState.character&&worldState.character.name)||\"the hero\")+\" has learned on screen, never what you know from the campaign skeleton: a thing the hero takes for genuine is not defined as false. \"/* #829 */\n",
    replace: "", mustFail: "#829 the sheet's Define item request says the same" }
];
var failed = sabotage.prove({ file: "api.js", command: SUITE, cases: block });
if (!failed) failed = sabotage.prove({ file: "game.js", command: SUITE, cases: define });
process.exit(failed ? 1 : 0);
