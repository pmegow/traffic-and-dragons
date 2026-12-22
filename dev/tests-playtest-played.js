#!/usr/bin/env node
// tests-playtest-played.js — the PLAYED driver of a playtest (dev/playtest-played.js; owner 2026-12-21: "adjust the
// harness to actually play, it's a better test"). The point of the driver is that a PLAYER decides every move: the
// driver sends what it is handed and never picks an action. These tests run it against stubs of the page (no browser,
// no network, no model) and hold that, with the refusals that keep a player from talking over a turn in flight.
//   node dev/tests-playtest-played.js
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert/strict");
var SRC = fs.readFileSync(path.join(__dirname, "playtest-played.js"), "utf8");
var passed = 0, failed = 0, pending = [];
function test(name, fn) {
  pending.push(Promise.resolve().then(fn).then(function () { passed++; console.log("PASS playtest played: " + name); },
    function (e) { failed++; console.error("FAIL playtest played: " + name + " — " + ((e && e.message) || e)); }));
}

// A page with a campaign open at turn 7, nothing on screen, and every door the driver calls recorded.
function page(over) {
  var sent = [], rolled = 0, held = 0, saved = 0;
  var doc = {
    querySelectorAll: function () { return []; },
    getElementById: function () { return null; }
  };
  var w = {
    document: doc, getComputedStyle: function () { return { display: "block", visibility: "visible" }; },
    busy: false,
    worldState: { turn: 7, pendingCheck: null, ended: null, spineComplete: false, combat: null, questLog: [], npcs: [],
      character: { hp: 10, maxHp: 12, gold: 3, xp: 0, level: 2, conditions: [] }, world: { location: "Mill", time: "dusk" } },
    recordUsage: function () { return "recorded"; },
    callGM: function () { return Promise.resolve("reply"); },
    sendAction: function (t) { sent.push(t); },
    rollPendingCheck: function () { rolled++; }, reconsiderPendingCheck: function () { held++; },
    campaignEnded: function () { return !!w.worldState.ended; },
    sessionTokens: function () { return 0; },
    __pt: { log: [], errors: [], raw: [], run: { campName: "modelTestCampaign_x" } },
    __ptSave: function () { saved++; }, __ptClear: function () { return "cleared"; },
    __ptLiveActions: function () { return ["Search the mill", "Leave"]; },
    Date: Date, JSON: JSON, Array: Array, String: String, Promise: Promise
  };
  w.window = w;
  Object.keys(over || {}).forEach(function (k) { w[k] = over[k]; });
  vm.createContext(w);
  vm.runInContext(SRC, w, { filename: "playtest-played.js" });
  return { w: w, sent: sent, rolled: function () { return rolled; }, held: function () { return held; } };
}

test("the driver sends exactly what the player said, once, and nothing of its own", function () {
  var p = page();
  assert.equal(p.w.__swAct({ say: "  I ask the miller who paid for the new wheel.  ", why: "the wheel is the lead" }), "sent");
  assert.deepEqual(p.sent, ["I ask the miller who paid for the new wheel."]);
});
test("with nothing said the driver refuses: it never falls back to a suggested action", function () {
  var p = page();
  assert.match(p.w.__swAct({}), /^refused: say what you do/);
  assert.match(p.w.__swAct({ say: "ok" }), /^refused: say what you do/);
  assert.match(p.w.__swAct(), /^refused: say what you do/);
  assert.equal(p.sent.length, 0, "no suggestion was sent in the player's place");
});
test("no action goes out while a turn is in flight", function () {
  var p = page({ busy: true });
  assert.match(p.w.__swAct({ say: "I open the door." }), /^refused: a turn is in flight/);
  assert.equal(p.sent.length, 0);
});
test("a waiting check takes a roll or a hold from the player, and no typed action", function () {
  var p = page();
  p.w.worldState.pendingCheck = { label: "Stealth", mod: 3, dc: 14 };
  assert.match(p.w.__swAct({ say: "I sneak past instead." }), /^refused: a check is waiting \(Stealth\)/);
  assert.equal(p.sent.length, 0);
  assert.equal(p.w.__swAct({ roll: true, why: "worth the risk" }), "rolled Stealth");
  assert.equal(p.rolled(), 1);
  assert.equal(p.w.__swAct({ hold: true }), "held back");
  assert.equal(p.held(), 1);
});
test("an ended campaign takes no action", function () {
  var p = page();
  p.w.worldState.ended = { cause: "the tale is told" };
  assert.match(p.w.__swAct({ say: "I walk on." }), /^refused: the campaign has ended/);
  assert.equal(p.sent.length, 0);
});
test("the read hands the player the table and files the played turn in the corpus with the player's own words", function () {
  var p = page();
  p.w.__swAct({ say: "I ask the miller who paid for the new wheel.", why: "the wheel is the lead" });
  p.w.worldState.turn = 8;
  var r = p.w.__swRead();
  assert.equal(r.turn, 8); assert.equal(r.busy, false);
  assert.deepEqual(Array.from(r.suggestions), ["Search the mill", "Leave"]);
  assert.equal(p.w.__pt.log.length, 1);
  assert.equal(p.w.__pt.log[0].action, "I ask the miller who paid for the new wheel.");
  assert.equal(p.w.__pt.log[0].kind, "played");
  assert.equal(p.w.__pt.log[0].why, "the wheel is the lead");
  p.w.__swRead();
  assert.equal(p.w.__pt.log.length, 1, "a second read files nothing twice");
});
test("a start names its label, model, hero and blueprint, or is refused before anything is touched", async function () {
  var p = page();
  assert.match(await p.w.__swStart({}), /^refused: give a label/);
  assert.match(await p.w.__swStart({ label: "bad label" }), /^refused: give a label/);
  assert.match(await p.w.__swStart({ label: "a1" }), /^refused: name the model/);
  assert.match(await p.w.__swStart({ label: "a1", model: "m" }), /^refused: name the hero/);
  assert.match(await p.w.__swStart({ label: "a1", model: "m", hero: "Ammut" }), /^refused: name the blueprint/);
});
test("every model call is timed and every usage row kept, under the run's label", async function () {
  var p = page();
  p.w.__sw.label = "a1";
  await p.w.callGM("x", "sys", 100, null, { kind: "atlas" });
  p.w.recordUsage({ in: 10, out: 4, cacheRead: 6 }, "turn", "some-model", 0, true);
  assert.equal(p.w.__sw.calls.length, 1); assert.equal(p.w.__sw.calls[0].kind, "atlas"); assert.equal(p.w.__sw.calls[0].ok, true);
  assert.equal(p.w.__sw.usage.length, 1);
  assert.equal(p.w.__sw.usage[0].in, 10); assert.equal(p.w.__sw.usage[0].cacheRead, 6); assert.equal(p.w.__sw.usage[0].label, "a1");
});

Promise.all(pending).then(function () {
  console.log("playtest played: " + passed + " passed, " + failed + " failed");
  process.exit(failed ? 1 : 0);
});
