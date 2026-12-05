// tests-829-clue-timing.js — #829 (owner 2026-12-04, The Silence Between Leaves: the GM answered "Examine the courier's
// dropped letter" in Act I, arc 3 with Act II's clue and filed the item as "Forged Fen Missive"; ruled: names and clue
// timing, for every campaign; the rule first, an engine check only if a played test shows the rule losing). The GM holds
// the whole skeleton. Two lines ride its fence: a name written in a tag says only what the thing appears to be, and a
// clue waits until its arc is current. Both in the per-turn half only; the cached half is byte-identical.
// DEV TOOL, node-only, registered in dev/run-standalone-suites.js.
//   node dev/tests-829-clue-timing.js

var assert = require("assert"), loader = require("./load-engine.js");
loader.loadEngine();

var NAMES = "WHAT THE PLAYER READS", CLUE = "A CLUE WAITS FOR ITS ARC";
function skeleton() {
  return { premise: "p", acts: [
    { title: "A", goal: "g", turningPoint: "t", parallel: false, status: "active", arcs: [
      { title: "x", objective: "o", type: "social", status: "active" }, { title: "x2", objective: "o2", type: "social", status: "pending" }] },
    { title: "B", goal: "g2", turningPoint: "t2", parallel: false, status: "pending", arcs: [{ title: "y", objective: "o", type: "social", status: "pending" }] }] };
}
function fresh(withSkeleton) {
  loader.makeTestWorld({ kind: "adventure" });
  worldState.character.name = "Ammut";
  if (withSkeleton === false) delete worldState.skeleton; else worldState.skeleton = skeleton();
}
function lineOf(block, head) { var i = block.indexOf(head); return i < 0 ? "" : block.slice(i, block.indexOf("\n", i)); }

var failed = 0;
function test(name, fn) {
  try { fn(); console.log("PASS #829 " + name); }
  catch (e) { failed++; console.error("FAIL #829 " + name + " — " + (e && e.message)); }
}

test("the names line: a name written in a tag is printed for the player, so it says what the thing appears to be", function () {
  fresh();
  var l = lineOf(buildSkeletonBlock(), NAMES);
  assert.ok(l, "the skeleton block has no line about the names the player reads");
  assert.ok(/an item, a quest and its steps, a place/.test(l), "the line does not say which names: " + l);
  assert.ok(/\[ITEM_DEF:\] effect/.test(l), "the line leaves out the item definition the player also reads: " + l);
  assert.ok(/APPEARS to be to Ammut now, never what you know it to be/.test(l), "the rule itself, in the hero's name: " + l);
  assert.ok(/\[ITEM_RENAMED:old name\|new name\]/.test(l), "the line does not say how the name changes once the truth is out: " + l);
});

test("the clue line: what an upcoming arc or a later act is there to reveal waits until it is current, and a close look is answered with true detail", function () {
  fresh();
  var l = lineOf(buildSkeletonBlock(), CLUE);
  assert.ok(l, "the skeleton block has no line about when a clue may appear");
  assert.ok(/upcoming arc or a later act is there to reveal stays out of the story until that arc or act is CURRENT/.test(l), "the timing: " + l);
  assert.ok(/however closely the player looks/.test(l), "the field case was a close look at the letter: " + l);
  assert.ok(/true detail that fits what Ammut believes now/.test(l), "what a close look earns before then: " + l);
  assert.ok(/never a lie the reveal will contradict, never the detail that solves it/.test(l), "the two limits on that answer: " + l);
  assert.ok(/The CURRENT arc's clues are given freely/.test(l), "the line must not starve the arc being played: " + l);
});

test("both lines ride right after the GM-EYES fence and before the premise they guard", function () {
  fresh();
  var b = buildSkeletonBlock(), g = b.indexOf("GM-EYES ONLY"), n = b.indexOf(NAMES), c = b.indexOf(CLUE), s = b.indexOf("THE HERO'S OWN STAKE"), p = b.indexOf("Premise: p");
  assert.ok(g >= 0 && n > g && c > n, "order: the fence, the names, the clue (" + [g, n, c].join(", ") + ")");
  assert.ok(c < s, "the hero's own stake reads \"stay fenced as above\": the new lines belong above it");
  assert.ok(c < p, "the lines come before the premise");
});

test("the per-turn half only: the cached half never carries either line, and a campaign without a skeleton gets neither", function () {
  fresh();
  var s = buildSysPrompt();
  assert.ok(s.volatile.indexOf(NAMES) >= 0 && s.volatile.indexOf(CLUE) >= 0, "the assembled prompt lost a line");
  assert.ok(s.stable.indexOf(NAMES) < 0 && s.stable.indexOf(CLUE) < 0, "a line reached the cached half");
  var stableWith = s.stable;
  fresh(false);
  var bare = buildSysPrompt();
  assert.strictEqual(buildSkeletonBlock(), "", "no skeleton, no block");
  assert.ok(bare.volatile.indexOf(NAMES) < 0 && bare.volatile.indexOf(CLUE) < 0, "a campaign with no skeleton has no secret to keep and got a line");
  assert.strictEqual(bare.stable, stableWith, "the cached half must be the same bytes with or without a skeleton");
});

test("an epilogue keeps the names line and drops the clue line: no arc is current, so nothing is left to wait for", function () {
  fresh();
  worldState.skeleton.acts.forEach(function (a) { a.status = "completed"; a.arcs.forEach(function (x) { x.status = "completed"; }); });
  worldState.spineComplete = { turn: 40 };
  assert.ok(codaState(), "the fixture is not an epilogue");
  var b = buildSkeletonBlock();
  assert.ok(b.indexOf(NAMES) >= 0, "the names line is about what the hero knows, in any state of the spine");
  assert.ok(b.indexOf(CLUE) < 0, "\"until that arc is CURRENT\" has no referent in an epilogue");
});

test("the sheet's Define item request says the same: only what the hero has learned on screen", function () {
  fresh();
  worldState.character.inventory = invRows(["Fen Missive"]).rows;
  var p = buildItemDefinePrompt("Fen Missive");
  assert.ok(p, "the request was not built (the fixture is wrong)");
  assert.ok(/Say only what Ammut has learned on screen/.test(p), "the request does not hold the definition to the hero's knowledge: " + p);
  assert.ok(/never what you know from the campaign skeleton/.test(p), "the request does not name the skeleton: " + p);
});

if (failed) { console.error("#829 clue timing: " + failed + " FAILED"); process.exit(1); }
console.log("ALL GREEN — #829 clue timing (6 groups)");
