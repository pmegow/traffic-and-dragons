// dev/sabotage-794-selected-card.js — proves the #794 guards are guarded: a chosen card's look is the .sc.sel rule
// (a check, the accent rim, the light panel tone in light), never an inline colour. Each mutation runs in a disposable clone.
//   node dev/sabotage-794-selected-card.js
var sabotage = require("./sabotage.js"), code = 0;
var CMD = ["node", ["dev/tests-794-selected-card.js"]];
function prove(file, cases) { if (!code) code = sabotage.prove({ file: file, command: CMD, cases: cases }); }
prove("char-creation.js", [
  { label: "the archetype card is painted with the dark literal again",
    find: "if(el)el.classList.toggle(\"sel\",i===idx);", replace: "if(el)el.style.background=i===idx?\"#1e1800\":\"var(--bg1)\";",
    mustFail: "#794 selectCreationArch marks exactly the chosen card" },
  { label: "every archetype card is marked chosen",
    find: "if(el)el.classList.toggle(\"sel\",i===idx);", replace: "if(el)el.classList.toggle(\"sel\",true);",
    mustFail: "#794 selectCreationArch marks exactly the chosen card" },
  { label: "an unpicked spell keeps its mark",
    find: "if(card)card.classList.toggle(\"sel\",!!sp[idx].sel);", replace: "if(card)card.classList.toggle(\"sel\",true);",
    mustFail: "#794 toggleSpellPick marks and unmarks its card" },
  { label: "the archetype card is no row card, so it wears no check",
    find: "<div class='sc sr-c' id='arch-card-", replace: "<div class='sc' id='arch-card-",
    mustFail: "#794 the archetype card is a row card" }
]);
prove("index.html", [
  { label: "the check is gone from the chosen row card",
    find: ".sc.sr-c.sel::after{content:\"✓\";", replace: ".sc.sr-c.sel::after{content:\"\";",
    mustFail: "#794 the chosen card's rule" },
  { label: "light mode falls back to the darker accent fill",
    find: ":root[data-theme=\"light\"] .sc.sel{background:var(--bg2)}", replace: "",
    mustFail: "#794 the chosen card's rule" },
  { label: "the accent rim is gone",
    find: ";box-shadow:0 0 0 1px var(--acc)}.sc{position:relative}", replace: "}.sc{position:relative}",
    mustFail: "#794 the chosen card's rule" }
]);
process.exit(code);
