// tests-827-npc-stance.js — #827 (owner 2026-12-04, after two #821 playtests: the World State panel labelled the disguised
// courier "antagonist" the moment they appeared; "It's probably just as damaging to the narrative to know going in if an
// NPC is a ally as it is an antagonist" — ruled: never show it). A character's STANCE toward the player (the roster's
// `rel`: a blueprint's role, or the third field of the GM's [NPC:] tag) is the GM's working note. The player reads it
// nowhere: not on a World State row, not on the NPC sheet. The record and the GM's prompt keep it.
// The real showNpcSheet runs against a recording DOM stub (the tests-453 pattern). DEV TOOL, node-only, registered in
// dev/run-standalone-suites.js.
//   node dev/tests-827-npc-stance.js

var fs = require("fs"), path = require("path"), assert = require("assert"), loader = require("./load-engine.js");
var ROOT = path.join(__dirname, "..");

loader.loadEngine();
loader.makeTestWorld({ kind: "adventure" });

var __els = {}, __modals = [];
function el(id) {
  if (__els[id]) return __els[id];
  var e = { id: id, style: {}, innerHTML: "", textContent: "", className: "", value: "", _h: {},
    classList: { add: function () {}, remove: function () {}, toggle: function () {}, contains: function () { return false; } },
    appendChild: function () {}, remove: function () {}, setAttribute: function () {}, getAttribute: function () { return null; },
    querySelector: function () { return null; }, querySelectorAll: function () { return []; }, focus: function () {},
    addEventListener: function (ev, fn) { (e._h[ev] = e._h[ev] || []).push(fn); } };
  __els[id] = e; return e;
}
global.window = global;
global.navigator = { userAgent: "node" };
global.document = { getElementById: function (id) { return el(id); }, querySelector: function () { return null; },
  querySelectorAll: function () { return []; }, addEventListener: function () {}, createElement: function () { return el("_anon" + Math.random()); },
  body: { appendChild: function () {}, classList: { add: function () {}, remove: function () {}, toggle: function () {} } }, activeElement: null };

var geval = eval;
["ui-shell.js", "ui-panels.js", "ui-sheets.js", "ui-character-voice.js"].forEach(function (f) { geval(fs.readFileSync(path.join(ROOT, f), "utf8")); });
showToast = function () {}; saveAll = function () {}; saveCore = function () {}; saveMem = function () {};
modalShell = function (id, html) { __modals.push({ id: id, html: html }); return el(id); };
showPortraitModal = function () {}; wirePortraitDrag = function () {};

function fresh() { __els = {}; __modals.length = 0; loader.makeTestWorld({ kind: "adventure" }); }
function lastNpcHtml() { var m = __modals.filter(function (x) { return x.id === "npc-modal"; }).pop(); return m ? m.html : ""; }
function add(name, extra) {
  var n = { name: name, status: "", statusTurn: 0, rel: "unknown", met: 1, partyMember: false, pronouns: "they/them" };
  Object.keys(extra || {}).forEach(function (k) { n[k] = extra[k]; });
  worldState.npcs.push(n); memory.npcs[name] = { attitude: "", knowledge: [], events: [] };
  return n;
}
function rowOf(name) {
  return worldStateNpcRows(worldState.npcs, memory.npcs, memory.npcGraph && memory.npcGraph.npcFactions).filter(function (r) { return r.name === name; })[0];
}
/* The stance words of this suite appear nowhere else in a sheet or a row, so finding one is finding the leak. */
var STANCES = ["antagonist", "villain", "ally", "rival"];

var failed = 0;
function test(name, fn) {
  try { fn(); console.log("PASS #827 " + name); }
  catch (e) { failed++; console.error("FAIL #827 " + name + " — " + (e && e.message)); }
}

test("a World State row never prints the stance: the courier of the #821 runs (a blueprint's role, in the alternate form) shows no text on arrival and the mood alone afterwards", function () {
  fresh();
  var c = add("The Courier", { rel: "antagonist", altDesc: "An adorable squirrel fey messenger.", startsAs: "alternate" });
  var row = rowOf("The Courier");
  assert.ok(row, "the met courier is not listed");
  assert.strictEqual(row.text, "", "turn 7 of the second run printed \"antagonist\" here: " + JSON.stringify(row.text));
  c.status = "hasty, departing"; c.statusTurn = 8;
  assert.strictEqual(rowOf("The Courier").text, "hasty, departing", "the mood alone, as the GM filed it on turn 8");
});

test("a World State row never prints the stance, whatever it is and whoever filed it: an ally is hidden like an enemy, and a stance the GM's [NPC:] tag files in play is hidden like a seeded one", function () {
  fresh();
  STANCES.forEach(function (s, i) { add("Person " + i, { rel: s, status: "calm", statusTurn: 2 }); });
  applyMuts("[NPC:Sela Marsh|wary|rival]");
  var filed = wsNpcByName("Sela Marsh");
  assert.ok(filed && filed.rel === "rival", "the tag did not file its stance (the fixture is wrong): " + JSON.stringify(filed));
  STANCES.forEach(function (s, i) { assert.strictEqual(rowOf("Person " + i).text, "calm", "the row of a character whose stance is \"" + s + "\""); });
  assert.strictEqual(rowOf("Sela Marsh").text, "wary", "the row of a character whose stance the GM filed in play");
});

test("a row still carries the mood and the faction (the stance alone is gone)", function () {
  fresh();
  add("Mara", { rel: "ally", status: "wounded", statusTurn: 5 });
  memory.npcGraph = memory.npcGraph || {}; memory.npcGraph.npcFactions = memory.npcGraph.npcFactions || {};
  memory.npcGraph.npcFactions.Mara = [{ faction: "Ash Wardens", role: "scout" }];
  var row = rowOf("Mara");
  assert.strictEqual(row.text, "wounded");
  assert.strictEqual(row.faction, "Ash Wardens [scout]");
});

test("the NPC sheet never prints the stance: no stance row, and the word itself is nowhere in the sheet", function () {
  STANCES.forEach(function (s) {
    fresh(); add("Mother Vane", { rel: s, status: "steady", statusTurn: 1 });
    showNpcSheet("Mother Vane"); var h = lastNpcHtml();
    assert.ok(h.indexOf("Mother Vane") >= 0, "the sheet did not render (the fixture is wrong)");
    assert.ok(h.indexOf("steady") >= 0, "the sheet lost the mood");
    assert.ok(!/stance/i.test(h), "the sheet still has a stance row for \"" + s + "\"");
    assert.ok(h.toLowerCase().indexOf(s) < 0, "the sheet prints the stance \"" + s + "\"");
  });
});

test("nothing but the display changed: the record keeps the stance, and the GM is still told it", function () {
  fresh();
  var c = add("The Courier", { rel: "antagonist", status: "hasty", statusTurn: 3 });
  rowOf("The Courier"); showNpcSheet("The Courier");
  assert.strictEqual(c.rel, "antagonist", "a display read changed the record");
  var p = buildSysPrompt(), all = typeof p === "string" ? p : JSON.stringify(p);
  assert.ok(all.indexOf("NPC stance: antagonist") >= 0, "the GM's roster lost the stance");
});

if (failed) { console.error("#827 npc stance: " + failed + " FAILED"); process.exit(1); }
console.log("ALL GREEN — #827 npc stance (5 groups)");
