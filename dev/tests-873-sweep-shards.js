// dev/tests-873-sweep-shards.js — #873: CI's sabotage sweep is dealt across parallel jobs. One job at two batteries wide
// no longer finished the batteries a push draws inside its four hours (12 pushes went unproven from 2026-12-13), and the
// weekly run of every battery could not fit GitHub's six-hour cap at all. The deal is pure and the same in every job of a
// run: the batteries in the pool's slowest-first order, handed out one at a time, so the heavy ones are spread.
//   shardFrom / deal (dev/battery-pool.js), --shard=i/n in both runners, and the workflow pins (dev/check-enforcement.js).
//   node dev/tests-873-sweep-shards.js [word of a test's name]
"use strict";
var assert = require("assert/strict"), fs = require("fs"), os = require("os"), path = require("path"), cp = require("child_process");
var ROOT = path.join(__dirname, "..");
var pool = require("./battery-pool.js"), enf = require("./check-enforcement.js");
var only = process.argv.slice(2).filter(function (a) { return a !== "--only"; }).join(" "), passed = 0, ran = 0;
function test(name, fn) {
  if (only && name.indexOf(only) < 0) return;
  ran++;
  try { fn(); passed++; console.log("PASS #873 " + name); } catch (e) { process.exitCode = 1; console.error("FAIL #873 " + name + " — " + e.stack); }
}
function output(r) { return String(r.stdout || "") + String(r.stderr || ""); }
var WF = fs.readFileSync(path.join(ROOT, ".github", "workflows", "engine-tests.yml"), "utf8").replace(/\r\n/g, "\n");
var WEEKLY = fs.readFileSync(path.join(ROOT, ".github", "workflows", "sabotage-weekly.yml"), "utf8").replace(/\r\n/g, "\n");

test("shard flag: --shard=i/n is read and taken off the arguments; none means the whole set", function () {
  assert.deepEqual(pool.shardFrom(["a..b", "--shard=2/6"]), { shard: { i: 2, n: 6 }, rest: ["a..b"] });
  assert.deepEqual(pool.shardFrom(["--shard=6/6", "w2"]), { shard: { i: 6, n: 6 }, rest: ["w2"] });
  assert.deepEqual(pool.shardFrom(["a..b"]), { shard: null, rest: ["a..b"] });
  assert.deepEqual(pool.shardFrom([]), { shard: null, rest: [] });
});

test("shard refusal: a second --shard is refused, never the last one silently", function () {
  assert.throws(function () { pool.shardFrom(["a..b", "--shard=1/6", "--shard=2/6"]); }, /given twice/);
});

test("shard refusal: a malformed --shard throws by name and is never passed on as a range or a filter word", function () {
  ["--shard", "--shard=", "--shard=2", "--shard=0/6", "--shard=7/6", "--shard=a/b", "--shard=1/0", "--shard=1/6x", "--shard=-1/6", "--shards=1/6"].forEach(function (flag) {
    assert.throws(function () { pool.shardFrom(["a..b", flag]); }, /is not a shard/, flag + " was accepted");
  });
});

test("deal: every battery lands in exactly one shard, in order, the sizes within one of each other", function () {
  var list = []; for (var k = 0; k < 23; k++) list.push("b" + k);
  [1, 2, 6, 8, 23, 40].forEach(function (n) {
    var seen = {}, sizes = [];
    for (var i = 1; i <= n; i++) {
      var part = pool.deal(list, i, n);
      sizes.push(part.length);
      part.forEach(function (f, at) { assert.ok(!seen[f], f + " dealt twice at n=" + n); seen[f] = 1; if (at) assert.ok(list.indexOf(part[at - 1]) < list.indexOf(f), "order lost"); });
    }
    assert.equal(Object.keys(seen).length, list.length, "a battery was dealt to no shard at n=" + n);
    assert.ok(Math.max.apply(null, sizes) - Math.min.apply(null, sizes) <= 1, "uneven deal at n=" + n + ": " + sizes);
  });
  assert.deepEqual(pool.deal(list, 1, 6).slice(0, 2), ["b0", "b6"], "one at a time, in turn");
  assert.deepEqual(pool.deal(list, 6, 6).slice(0, 2), ["b5", "b11"]);
});

test("real tree: six and eight shards partition every battery, and the six heaviest go to six different shards", function () {
  var files = fs.readdirSync(path.join(ROOT, "dev")).filter(function (f) { return /^sabotage-.*\.js$/.test(f) && f !== "sabotage.js"; });
  assert.ok(files.length > 400, "the tree's batteries were not found: " + files.length);
  var ordered = pool.slowestFirst(files, ROOT);
  [6, 8].forEach(function (n) {
    var count = {}, home = {};
    for (var i = 1; i <= n; i++) pool.shardOf(files, ROOT, { i: i, n: n }).forEach(function (f) { count[f] = (count[f] || 0) + 1; home[f] = i; });
    files.forEach(function (f) { assert.equal(count[f], 1, f + " is in " + (count[f] || 0) + " shards of " + n); });
    var top = ordered.slice(0, n).map(function (f) { return home[f]; }).sort(function (a, b) { return a - b; });
    for (var k = 0; k < n; k++) assert.equal(top[k], k + 1, "the " + n + " heaviest batteries share a shard: " + top);
  });
  assert.deepEqual(pool.shardOf(files, ROOT, null), files, "no shard is the whole set, untouched");
});

// The two runners, for real, in a throwaway repository: five batteries that each leave a mark.
function fixture(fn) {
  var tmp = fs.mkdtempSync(path.join(os.tmpdir(), "tnd-873-")), marks = path.join(tmp, "marks"), env = {};
  Object.keys(process.env).forEach(function (k) { if (k.indexOf("GIT_") !== 0 && k !== "SABOTAGE_JOBS") env[k] = process.env[k]; });
  env.GITHUB_ACTIONS = ""; env.SHARD_FIXTURE_DIR = marks;
  function git(args) { var r = cp.spawnSync("git", ["-c", "user.email=fixture@test", "-c", "user.name=fixture", "-c", "commit.gpgsign=false"].concat(args), { cwd: tmp, env: env, encoding: "utf8" }); if (r.status !== 0) throw new Error("git " + args.join(" ") + ": " + output(r)); }
  function run(script, args) { var r = cp.spawnSync(process.execPath, ["dev/" + script].concat(args), { cwd: tmp, env: env, encoding: "utf8" }); return { status: r.status, out: output(r) }; }
  function ran() { return fs.existsSync(marks) ? fs.readdirSync(marks).sort() : []; }
  function clear() { ran().forEach(function (f) { fs.unlinkSync(path.join(marks, f)); }); }
  try {
    fs.mkdirSync(path.join(tmp, "dev")); fs.mkdirSync(marks);
    ["run-sabotage-diff.js", "run-sabotage-all.js", "battery-verdict.js", "battery-pool.js", "battery-targets.js"].forEach(function (f) { fs.copyFileSync(path.join(ROOT, "dev", f), path.join(tmp, "dev", f)); });
    /* e (5 clauses) is the slowest, then d … a: the slowest-first order is e,d,c,b,a whatever the names say */
    ["a", "b", "c", "d", "e"].forEach(function (name, k) {
      fs.writeFileSync(path.join(tmp, "dev", "sabotage-" + name + ".js"), "// {file: \"t.js\"} " + new Array(k + 2).join("find: \"x\", ") + "\nrequire(\"fs\").writeFileSync(require(\"path\").join(process.env.SHARD_FIXTURE_DIR,\"" + name + "\"),\"1\");\nconsole.log(\"" + name + " ran\");\n", "utf8");
    });
    fs.writeFileSync(path.join(tmp, "t.js"), "var a = 1;\n", "utf8");
    git(["init", "-q"]); git(["add", "-A"]); git(["commit", "-q", "-m", "base"]);
    fs.writeFileSync(path.join(tmp, "t.js"), "var a = 2;\n", "utf8"); git(["commit", "-q", "-am", "touch t"]);
    return fn(run, ran, clear);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

test("diff runner: two shards of one range run every due battery between them and none twice", function () {
  fixture(function (run, ran, clear) {
    var one = run("run-sabotage-diff.js", ["HEAD~1..HEAD", "--shard=1/2", "--jobs=1"]);
    assert.equal(one.status, 0, one.out);
    assert.deepEqual(ran(), ["a", "c", "e"], "shard 1 of 2 takes the first, third and fifth slowest: " + one.out);
    assert.match(one.out, /run-sabotage-diff: shard 1\/2 takes 3 of the 5 /);
    clear();
    var two = run("run-sabotage-diff.js", ["--shard=2/2", "HEAD~1..HEAD", "--jobs=1"]);
    assert.equal(two.status, 0, two.out);
    assert.deepEqual(ran(), ["b", "d"], "shard 2 of 2 takes the second and fourth: " + two.out);
    clear();
    var whole = run("run-sabotage-diff.js", ["HEAD~1..HEAD", "--jobs=1"]);
    assert.equal(whole.status, 0, whole.out);
    assert.deepEqual(ran(), ["a", "b", "c", "d", "e"], "no shard is the whole range");
    assert.doesNotMatch(whole.out, /shard/);
  });
});

test("diff runner: a shard with nothing dealt to it is green and says so; a malformed shard is refused, never read as a range", function () {
  fixture(function (run, ran) {
    var empty = run("run-sabotage-diff.js", ["HEAD~1..HEAD", "--shard=6/6", "--jobs=1"]);
    assert.equal(empty.status, 0, empty.out);
    assert.deepEqual(ran(), [], "a battery ran in a shard that holds none");
    assert.match(empty.out, /shard 6\/6 takes 0 of the 5 [^\n]*nothing to run here/);
    var bad = run("run-sabotage-diff.js", ["HEAD~1..HEAD", "--shard=9/2"]);
    assert.equal(bad.status, 2, bad.out);
    assert.match(bad.out, /is not a shard/);
    assert.deepEqual(ran(), [], "a refused shard ran batteries");
  });
});

test("weekly runner: the shards of every battery run each one once; an empty shard is green", function () {
  fixture(function (run, ran, clear) {
    var got = [];
    [1, 2, 3].forEach(function (i) {
      var r = run("run-sabotage-all.js", ["--shard=" + i + "/3", "--jobs=1"]);
      assert.equal(r.status, 0, r.out);
      assert.match(r.out, new RegExp("run-sabotage-all: shard " + i + "/3 takes \\d of the 5 "));
      got = got.concat(ran()); clear();
    });
    assert.deepEqual(got.slice().sort(), ["a", "b", "c", "d", "e"], "the three shards together: " + got);
    assert.equal(got.length, 5, "a battery ran in two shards: " + got);
    var empty = run("run-sabotage-all.js", ["--shard=7/7", "--jobs=1"]);
    assert.equal(empty.status, 0, empty.out);
    assert.match(empty.out, /nothing to run here/);
    var bad = run("run-sabotage-all.js", ["--shard=two"]);
    assert.equal(bad.status, 2, bad.out);
    assert.match(bad.out, /is not a shard/);
  });
});

test("workflow: the sweep is a job of its own, dealt across a matrix, beside the tests and never after them", function () {
  assert.deepEqual(enf.sweepProblems(WF), [], "the live workflow must satisfy every pin");
  assert.deepEqual(enf.realProblems(ROOT), [], "realProblems must pass on the live repository");
  var sweep = enf.jobBlock(WF, "sweep"), test_ = enf.jobBlock(WF, "test");
  assert.ok(sweep && test_, "the jobs were not found");
  assert.doesNotMatch(test_, /run:\s*node dev\/run-sabotage-diff/, "the test job still runs the whole range");
  function trips(from, to, what) {
    assert.ok(WF.indexOf(from) >= 0, "fixture: " + from);
    var problems = enf.sweepProblems(WF.replace(from, to));
    assert.ok(problems.length > 0, what + " must trip a pin");
    return problems.join(" | ");
  }
  assert.match(trips("      fail-fast: false\n", "", "dropping fail-fast: false"), /fail-fast/);
  assert.match(trips("shard: [1, 2, 3, 4, 5, 6]", "shard: [1, 2, 3, 4, 5]", "a matrix shorter than the deal"), /never run|matrix/);
  assert.match(trips("shard: [1, 2, 3, 4, 5, 6]", "shard: [1, 2, 3, 4, 5, 5]", "a shard listed twice"), /matrix/);
  assert.match(trips("--shard=${{ matrix.shard }}/6", "--shard=${{ matrix.shard }}/7", "a deal wider than the matrix"), /never run|matrix/);
  assert.match(trips(" --shard=${{ matrix.shard }}/6", "", "six jobs each sweeping the whole range"), /--shard/);
  assert.match(trips("  sweep:\n    runs-on: ubuntu-latest\n", "  sweep:\n    needs: test\n    runs-on: ubuntu-latest\n", "a sweep that waits for the tests"), /needs/);
  var back = WF.replace("      - name: Keep the browser suites' screenshots", "      - run: node dev/run-sabotage-diff.js \"$CI_RANGE\"\n      - name: Keep the browser suites' screenshots");
  assert.notEqual(back, WF, "fixture: the test job's last step");
  assert.ok(enf.sweepProblems(back).some(function (p) { return /test job/.test(p); }), "the whole range back in the test job must trip a pin");
});

test("workflow: the sweep job keeps every step a shard needs, and its time limit", function () {
  /* review of 1bc46d3f, finding 1: these pins had no test, so deleting one from the list changed nothing */
  assert.deepEqual(enf.sweepProblems(WF), [], "the live workflow must satisfy every pin");
  var at = WF.indexOf("\n  sweep:\n"), head = WF.slice(0, at), body = WF.slice(at);
  assert.ok(at > 0, "fixture: the sweep job");
  [["      - uses: actions/checkout@v4\n", "", /checkout/],
   ["          fetch-depth: 0 ", "          fetch-depth: 1 ", /fetch-depth/],
   ["      - uses: actions/setup-node@v4\n", "", /setup-node/],
   ["          node-version: 22\n", "          node-version: 20\n", /Node 22/],
   ["        run: node dev/ci-range.js --github-env\n", "        run: echo no range\n", /ci-range/],
   ["        run: node dev/cdp-browser.js --check\n", "        run: echo no chrome check\n", /cdp-browser/],
   [" \"$CI_RANGE\" --shard", " HEAD~1..HEAD --shard", /CI_RANGE/],
   ["    timeout-minutes: 150\n", "", /timeout-minutes/]
  ].forEach(function (c) {
    assert.ok(body.indexOf(c[0]) >= 0, "fixture: " + c[0]);
    var problems = enf.sweepProblems(head + body.replace(c[0], c[1])).join(" | ");
    assert.match(problems, c[2], "a sweep job without " + JSON.stringify(c[0].trim()) + " must trip its pin: " + problems);
  });
});

test("workflow: a shard that cannot go red is refused (continue-on-error, a swallowed exit, a dropped shard)", function () {
  /* review of 1bc46d3f, finding 4: each of these shapes passed every pin */
  function trips(from, to, what, want) {
    assert.ok(WF.indexOf(from) >= 0, "fixture: " + from);
    var problems = enf.sweepProblems(WF.replace(from, to)).join(" | ");
    assert.match(problems, want, what + " must trip a pin: " + problems);
  }
  trips("  sweep:\n    runs-on: ubuntu-latest\n", "  sweep:\n    continue-on-error: true\n    runs-on: ubuntu-latest\n", "a sweep job that cannot fail", /continue-on-error/);
  trips("        if: ${{ !cancelled() }}\n        run: node dev/run-sabotage-diff.js", "        if: ${{ !cancelled() }}\n        continue-on-error: true\n        run: node dev/run-sabotage-diff.js", "a sweep step that cannot fail", /continue-on-error/);
  trips("--shard=${{ matrix.shard }}/6\n", "--shard=${{ matrix.shard }}/6 || true\n", "a swallowed exit", /swallow/);
  trips("--shard=${{ matrix.shard }}/6\n", "--shard=${{ matrix.shard }}/6; true\n", "a swallowed exit", /swallow/);
  trips("        shard: [1, 2, 3, 4, 5, 6]\n", "        shard: [1, 2, 3, 4, 5, 6]\n        exclude:\n          - shard: 4\n", "a shard excluded from the matrix", /exclude/);
  trips("          test \"${{ needs.sweep.result }}\" = \"success\"", "          # test \"${{ needs.sweep.result }}\" = \"success\"", "a verdict commented out", /sweep-verdict/);
  trips("          test \"${{ needs.sweep.result }}\" = \"success\"", "          test \"${{ needs.sweep.result }}\" = \"success\" || true", "a verdict whose exit is swallowed", /sweep-verdict/);
  trips("  sweep-verdict:\n    needs: sweep\n", "  sweep-verdict:\n    continue-on-error: true\n    needs: sweep\n", "a verdict that cannot fail", /continue-on-error/);
  var oneLine = WF.replace(/        run: \|\n          echo [^\n]*\n          test "\$\{\{ needs\.sweep\.result \}\}" = "success"/, "        run: test \"${{ needs.sweep.result }}\" = \"success\"");
  assert.notEqual(oneLine, WF, "fixture: the verdict step");
  assert.deepEqual(enf.sweepProblems(oneLine), [], "the verdict written as a one-line run is the same check");
});

test("workflow: a job is found whatever follows its name, and to the last line of the file", function () {
  /* review of 1bc46d3f, findings 4 and 5: a comment after `test:` hid the job (its pins then read the whole file) */
  assert.equal(enf.jobBlock("jobs:\n  test: # the suites\n    runs-on: x\n  sweep:\n    runs-on: y\n", "test"), "    runs-on: x\n");
  assert.equal(enf.jobBlock("jobs:\n  sweep:\n    runs-on: y", "sweep"), "    runs-on: y\n", "a file with no last newline");
  assert.equal(enf.jobBlock("jobs:\n  sweep-verdict:\n    runs-on: y\n", "sweep"), null, "sweep is not sweep-verdict");
  assert.deepEqual(enf.sweepProblems(WF.replace(/\n+$/, "")), [], "the live workflow without its last newline");
  assert.deepEqual(enf.sweepProblems(WF.replace("\n  sweep:\n", "\n  sweep:   # six shards\n")), [], "a comment after the job name");
  var back = WF.replace("\n  test:\n", "\n  test: # the suites\n").replace("      - name: Keep the browser suites' screenshots", "      - run: node dev/run-sabotage-diff.js \"$CI_RANGE\"\n      - name: Keep the browser suites' screenshots");
  assert.ok(enf.sweepProblems(back).some(function (p) { return /test job/.test(p); }), "the whole range back in a test job whose name carries a comment must still trip the pin");
});

test("workflow: one last job is red unless every shard finished green, and runs whatever the shards did", function () {
  assert.deepEqual(enf.sweepProblems(WF), [], "the live workflow must satisfy every pin");
  var verdict = enf.jobBlock(WF, "sweep-verdict");
  assert.ok(verdict, "no sweep-verdict job");
  function trips(from, to, what) {
    assert.ok(WF.indexOf(from) >= 0, "fixture: " + from);
    assert.ok(enf.sweepProblems(WF.replace(from, to)).length > 0, what + " must trip a pin");
  }
  trips("    needs: sweep\n", "", "a verdict that waits for nothing");
  trips("    if: ${{ always() }}\n    runs-on", "    runs-on", "a verdict skipped when a shard is red");
  trips("test \"${{ needs.sweep.result }}\" = \"success\"", "echo done", "a verdict that checks nothing");
  var gone = WF.slice(0, WF.indexOf("  sweep-verdict:"));
  assert.ok(enf.sweepProblems(gone).some(function (p) { return /sweep-verdict/.test(p); }), "a workflow with no verdict job must trip a pin");
  /* the gate itself: run-tests calls realProblems, so the sweep pins must be folded into it */
  var fake = fs.mkdtempSync(path.join(os.tmpdir(), "tnd-873-root-"));
  try {
    fs.mkdirSync(path.join(fake, ".github", "workflows"), { recursive: true }); fs.mkdirSync(path.join(fake, "dev"));
    fs.writeFileSync(path.join(fake, ".github", "workflows", "engine-tests.yml"), gone); fs.writeFileSync(path.join(fake, ".github", "workflows", "sabotage-weekly.yml"), WEEKLY);
    fs.copyFileSync(path.join(ROOT, "dev", "pre-commit"), path.join(fake, "dev", "pre-commit"));
    assert.ok(enf.realProblems(fake).some(function (p) { return /sweep-verdict/.test(p); }), "realProblems must fold the sweep pins in: " + JSON.stringify(enf.realProblems(fake)));
  } finally { fs.rmSync(fake, { recursive: true, force: true }); }
});

test("workflow: the weekly run of every battery is dealt across a matrix too", function () {
  assert.deepEqual(enf.weeklyProblems(WEEKLY), [], "the live weekly workflow must satisfy every pin");
  [["      fail-fast: false\n", ""], ["shard: [1, 2, 3, 4, 5, 6, 7, 8]", "shard: [1, 2, 3, 4]"], [" --shard=${{ matrix.shard }}/8", ""], ["--shard=${{ matrix.shard }}/8", "--shard=1/8"]].forEach(function (pair) {
    assert.ok(WEEKLY.indexOf(pair[0]) >= 0, "fixture: " + pair[0]);
    assert.ok(enf.weeklyProblems(WEEKLY.replace(pair[0], pair[1])).length > 0, "weakening \"" + pair[0].trim() + "\" must trip a pin");
  });
});

if (only && !ran) { console.error("matched 0 tests for " + JSON.stringify(only)); process.exit(1); }
if (!process.exitCode) console.log("ALL GREEN — " + passed + " #873 sweep shard assertions");
