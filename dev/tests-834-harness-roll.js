#!/usr/bin/env node
// tests-834-harness-roll.js — the playtest harness rolls a waiting check, and counts raw replies as unsaved (#834).
// The 2026-12-05 run never rolled a die: with the roll card up there are no buttons, the harness typed its filler action,
// the GM read it as a withdrawal, and 6 of 10 turns went to three attack-and-withdraw loops. The same run's corpus arrived
// with 8 raw replies from two campaigns driven by hand earlier that day: the start check read the turn log only.
// The decisions are pure; the drivers run here against stubs of the app (no browser, no network).
//   node dev/tests-834-harness-roll.js [--only <test name>]
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert/strict");
var ROOT = path.join(__dirname, "..");
var H = require("./playtest-harness.js");
var ONLY = process.argv.indexOf("--only") >= 0 ? process.argv[process.argv.indexOf("--only") + 1] : null;
var passed = 0, failed = 0, pending = [], P = "#834 harness: ";
function test(name, fn) {
  if (ONLY && (P + name).indexOf(ONLY) < 0 && ("FAIL " + P + name).indexOf(ONLY) < 0) return;
  pending.push(Promise.resolve().then(fn).then(function () { passed++; console.log("PASS " + P + name); },
    function (e) { failed++; console.error("FAIL " + P + name + " — " + (e && e.message || e)); }));
}

function page(opts) {
  opts = opts || {};
  var calls = [], store = {};
  var ctx = {
    console: console, setTimeout: setTimeout, Promise: Promise, JSON: JSON, Date: Date, Math: Math,
    localStorage: { getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; }, setItem: function (k, v) { store[k] = String(v); }, removeItem: function (k) { delete store[k]; } },
    document: { querySelectorAll: function () { return []; }, getElementById: function (id) { return (opts.modal && id === "roll-modal-roll") ? { click: function () { calls.push("click"); ctx.rollPendingCheck(); } } : null; } },
    logTranscript: function () {}, busy: false, APP_VERSION: "v-test",
    activeProvider: "gemini", providerModels: {}, providerKeys: {}, apiKey: "", PROVIDERS: { gemini: { defaultModel: "g" } },
    TONES: [{ id: "gritty", nm: "Gritty", vc: "grim" }], gmViaServer: function () { return true; },
    getActiveCampId: function () { return "c9"; },
    startGame: function (ch) { calls.push("startGame"); ctx.worldState = { campId: "c9", campName: ch._campName, turn: 0, character: ch }; delete ch._campName; },
    worldState: { campId: "c9", campName: "PlaytestHarness x", turn: 3, character: { hp: 14, maxHp: 14, gold: 40, xp: 0, inventory: [] }, pendingCheck: opts.check === false ? undefined : { label: "Longsword attack", mod: 5, dc: 13 } },
    rollPendingCheck: function () { calls.push("roll"); if (opts.rollRefuses) return; delete ctx.worldState.pendingCheck; ctx.worldState.turn++; },
    sendAction: function (t) { calls.push("send:" + t); delete ctx.worldState.pendingCheck; ctx.worldState.turn++; return Promise.resolve(); }
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "dev", "playtest-harness.js"), "utf8"), ctx, { filename: "playtest-harness.js" });
  return { ctx: ctx, calls: calls };
}

test("a waiting check is rolled, whatever else the state says", function () {
  var c = H.choose(["Charge", "Flee"], { pendingCheck: { label: "Longsword attack" }, hp: 1, maxHp: 14, downed: true, offered: ["Q"], turn: 8 }, {});
  assert.equal(c.kind, "roll"); assert.match(c.text, /Longsword attack/);
  assert.equal(H.choose([], { pendingCheck: { label: "Pick the lock" } }, { kind: "roll", text: c.text }).kind, "roll", "a second waiting check is rolled too");
  assert.notEqual(H.choose(["Charge", "Flee"], { hp: 14, maxHp: 14 }, {}).kind, "roll", "no check, no roll");
});
test("the committed-turn driver rolls the check and never types over it", async function () {
  var p = page(), t0 = Date.now();
  var r = await p.ctx.__ptRunToTurn(4, 0);
  assert.deepEqual(p.calls, ["roll"], "the engine's own roll, and no typed action: " + p.calls.join(","));
  assert.ok(Date.now() - t0 < 10000, "it does not wait for buttons a roll card never shows");
  assert.equal(r.errors, 0); assert.equal(p.ctx.__pt.log.length, 1);
  assert.equal(p.ctx.__pt.log[0].kind, "roll"); assert.match(p.ctx.__pt.log[0].action, /Longsword attack/);
});
test("the batch driver rolls the check too", async function () {
  var p = page();
  await p.ctx.__ptRunBatch(1);
  assert.deepEqual(p.calls, ["roll"]); assert.equal(p.ctx.__pt.log.length, 1);
});
test("with the roll card on screen the harness clicks its Roll button, as the player does", async function () {
  var p = page({ modal: true });
  await p.ctx.__ptRunBatch(1);
  assert.deepEqual(p.calls, ["click", "roll"]);
});
test("a roll the engine refused is an error, never a logged turn", async function () {
  var p = page({ rollRefuses: true });
  p.ctx.setTimeout = function (f) { return setTimeout(f, 1); };
  await p.ctx.__ptRunBatch(1);
  assert.equal(p.ctx.__pt.log.length, 0); assert.equal(p.ctx.__pt.errors.length, 1);
  assert.match(p.ctx.__pt.errors[0].message, /Longsword attack.*not rolled/);
  assert.ok(p.calls.every(function (c) { return c.indexOf("send:") !== 0; }), "and nothing is typed in its place");
});
test("raw replies count as unsaved, not the turn log alone", function () {
  assert.deepEqual(H.unsaved({ log: [], raw: [] }), { log: 0, raw: 0, any: false });
  assert.deepEqual(H.unsaved({ log: [], raw: [{}, {}] }), { log: 0, raw: 2, any: true });
  assert.deepEqual(H.unsaved({ log: [{}], raw: [] }), { log: 1, raw: 0, any: true });
  assert.deepEqual(H.unsaved(null), { log: 0, raw: 0, any: false });
});
test("a run does not start over an earlier run's replies", function () {
  var p = page({ check: false });
  p.ctx.__pt.raw.push({ turn: 2, raw: "[TIME_CHECK:dusk] played by hand" });
  assert.deepEqual(JSON.parse(JSON.stringify(p.ctx.__ptUnsaved())), { log: 0, raw: 1, any: true });/* through JSON: the object is the page realm's */
  var r = p.ctx.__ptStart({ _campName: "PlaytestHarness y" }, "gritty", "");
  assert.equal(typeof r, "string"); assert.match(r, /^refused: .*1 raw/); assert.match(r, /__ptClear/);
  assert.equal(p.calls.indexOf("startGame"), -1, "nothing was started");
  p.ctx.__ptClear();
  r = p.ctx.__ptStart({ _campName: "PlaytestHarness y" }, "gritty", "");
  assert.equal(r.campId, "c9", "after a clear the run starts");
});

Promise.all(pending).then(function () {
  if (!passed && !failed) { console.log("matched 0 tests"); process.exit(1); }
  console.log((failed ? "FAIL" : "PASS") + " #834 harness: " + passed + " passed, " + failed + " failed");
  process.exit(failed ? 1 : 0);
});
