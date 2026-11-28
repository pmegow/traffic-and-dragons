// tests-794-selected-card.js — #794: a chosen card's look is ONE stylesheet rule, never an inline colour.
// Owner report 2026-11-28 (screenshot, light mode): the chosen archetype was a near-black block (#1e1800, written
// inline by selectCreationArch and toggleSpellPick — a dark-scheme colour no theme token could reach).
//   node dev/tests-794-selected-card.js
var fs = require("fs");
var path = require("path");
var vm = require("vm");

var ROOT = path.join(__dirname, "..");
var pass = 0, fails = [];
function t(name, fn) {
  var why;
  try { why = fn(); } catch (e) { why = "threw: " + (e && e.stack || e); }
  if (!why) { pass++; console.log("PASS " + name); }
  else { fails.push(name); console.error("FAIL " + name + " — " + why); }
}
function src(f) { return fs.readFileSync(path.join(ROOT, f), "utf8"); }
function fnBody(s, name) {
  var a = s.indexOf("function " + name + "("), b = s.indexOf("\nfunction ", a + 1);
  if (a < 0) throw new Error("no function " + name);
  return s.slice(a, b < 0 ? s.length : b);
}
function fakeCard() {
  var on = {};
  return { style: {}, _on: on, classList: { toggle: function(c, v) { on[c] = !!v; } }, querySelector: function() { return null; } };
}
function run(body, els, extra) {
  var ctx = { window: {}, document: { getElementById: function(id) { return els[id] || null; } } };
  Object.keys(extra || {}).forEach(function(k) { ctx[k] = extra[k]; });
  vm.createContext(ctx);
  vm.runInContext(body, ctx);
  return ctx;
}
var CC = src("char-creation.js"), CSS = src("index.html");

t("#794 selectCreationArch marks exactly the chosen card with the sel class and writes no inline colour on any card", function() {
  var els = { "arch-card-0": fakeCard(), "arch-card-1": fakeCard(), "arch-card-2": fakeCard() };
  var ctx = run(fnBody(CC, "selectCreationArch"), els, { pendingChar: { cls: "Primal" }, classDef: function() { return { archetypes: [{ nm: "A" }, { nm: "B" }, { nm: "C" }] }; } });
  ctx.selectCreationArch(2); ctx.selectCreationArch(1);
  var i, c;
  for (i = 0; i < 3; i++) {
    c = els["arch-card-" + i];
    if (c._on.sel !== (i === 1)) return "card " + i + " sel=" + c._on.sel + " after choosing 2 then 1";
    if (Object.keys(c.style).length) return "card " + i + " was given inline style: " + JSON.stringify(c.style);
  }
  return "";
});

t("#794 toggleSpellPick marks and unmarks its card with the sel class and writes no inline colour", function() {
  var card = fakeCard(), els = { "spc-t1-0": card, "sp-warn": { textContent: "" } };
  var ctx = run(fnBody(CC, "toggleSpellPick"), els, { pendingSpellPool: { t1: [{ nm: "x", sel: false }] }, SPELL_PICK_LIMITS: { t1: 2 }, pendingRacialBonus: {} });
  ctx.toggleSpellPick("t1", 0);
  if (card._on.sel !== true) return "a picked spell's card is not marked";
  ctx.toggleSpellPick("t1", 0);
  if (card._on.sel !== false) return "an unpicked spell's card stays marked";
  if (Object.keys(card.style).length) return "the card was given inline style: " + JSON.stringify(card.style);
  return "";
});

t("#794 the chosen card's rule: the accent rim, a check on the row cards, and the lightest panel tone in light", function() {
  if (CSS.indexOf(".sc.sel{border-color:var(--acc);background:var(--acc-bg);box-shadow:0 0 0 1px var(--acc)}") < 0) return "the chosen card has no accent rim";
  if (CSS.indexOf(".sc.sr-c.sel::after{content:\"✓\";position:absolute;right:14px;top:50%;") < 0) return "the chosen row card carries no check at its right";
  if (CSS.indexOf(".sc{position:relative}") < 0) return "the check has no card to sit in";
  if (CSS.indexOf(".sc.sr-c.sel{padding-right:44px!important}") < 0) return "a long description can run under the check";
  if (CSS.indexOf(":root[data-theme=\"light\"] .sc.sel{background:var(--bg2)}") < 0) return "light mode does not fill the chosen card with the light panel tone";
  return "";
});

t("#794 the archetype card is a row card (it wears the check), and no card colour is written as a literal in the wizard", function() {
  if (CC.indexOf("<div class='sc sr-c' id='arch-card-") < 0) return "the archetype card is not a row card";
  if (/#1e1800/i.test(CC)) return "the dark selection colour is back as a literal";
  return "";
});

if (fails.length) { console.error("#794 SELECTED CARD TESTS FAILED — " + fails.length + " failure(s)"); process.exit(1); }
console.log("ALL GREEN — " + pass + " assertions passed (#794 selected card)");
