// dev/sabotage-796-enemy-card-x.js — proves the #796 guards are guarded: the enemy card closes by ONE x pinned in the card's
// own scroll box; the Close button under the facts is gone. Each mutation runs in a disposable clone.
//   node dev/sabotage-796-enemy-card-x.js
var sabotage = require("./sabotage.js"), code = 0;
var CMD = ["node", ["dev/tests-718-enemy-card.js"]];
function prove(file, cases) { if (!code) code = sabotage.prove({ file: file, command: CMD, cases: cases }); }
prove("ui-mobile.js", [
  { label: "the card opens without its x",
    find: "<div class='enemy-x'><button type='button' id='enemy-close' aria-label='Close' title='Close'>&times;</button></div>", replace: "",
    mustFail: "#796 the card opens with its x" },
  { label: "the Close button under the facts is back",
    find: "  h+=\"</dl>\";modalShell(", replace: "  h+=\"</dl><button class='ib'>Close</button>\";modalShell(",
    mustFail: "#796 the Close button under the facts is gone" }
]);
prove("mobile.css", [
  { label: "the x scrolls away with the card",
    find: ".enemy-x{position:sticky;top:-14px;", replace: ".enemy-x{position:relative;top:-14px;",
    mustFail: "#796 the x keeps its corner while the card scrolls" },
  { label: "the x is drawn off the centre of its circle",
    find: "left:50%;top:50%;width:14px;height:2px;margin:-1px 0 0 -7px;", replace: "left:50%;top:50%;width:14px;height:2px;margin:1px 0 0 -9px;",
    mustFail: "#796 the x is drawn about the centre of its circle" },
  { label: "the font's own x is back beside the drawn one",
    find: "font-size:0;position:relative;", replace: "font-size:24px;position:relative;",
    mustFail: "#796 the font draws no x of its own" }
]);
process.exit(code);
