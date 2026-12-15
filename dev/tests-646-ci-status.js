// dev/tests-646-ci-status.js — #646: a red master reaches the owner. The verdict reader (dev/ci-status.js)
// over the REAL run history of the six-day red (dev/fixtures/ci-runs-646.json: 69 consecutive failures from
// 4ee2aab5, 2026-10-13 21:16 UTC, after the last green d48e605b), its unknown-never-green rule, and
// session-check.js relaying the line at session start.
//   node dev/tests-646-ci-status.js
var assert = require("assert/strict"), fs = require("fs"), path = require("path"), cp = require("child_process");
var ROOT = path.join(__dirname, "..");
var ci = require("./ci-status.js");
var FIXTURE = path.join(__dirname, "fixtures", "ci-runs-646.json");
var fx = JSON.parse(fs.readFileSync(FIXTURE, "utf8"));
var passed = 0;
function test(name, fn) { try { fn(); passed++; console.log("PASS #646 " + name); } catch (e) { process.exitCode = 1; console.error("FAIL #646 " + name + " — " + e.stack); } }

test("the real six-day red: a streak of 69, the first red is 4ee2aab5 at 2026-10-13 21:16 UTC, the last green d48e605b", function () {
  var s = ci.summarize(fx.runs);
  assert.equal(s.status, "red");
  assert.equal(s.streak, 69);
  assert.equal(s.firstRed.sha, "4ee2aab5");
  assert.equal(ci.when(s.firstRed.date), "2026-10-13 21:16 UTC");
  assert.match(s.firstRed.title, /Riverlight/);
  assert.equal(s.lastGreen.sha, "d48e605b");
  assert.equal(s.latest.sha, "be620e1a");
  assert.equal(s.exhausted, false);
});

test("a green newest run is GREEN with no streak, whatever lies behind it", function () {
  var s = ci.summarize([{ conclusion: "success", headSha: "47b8d5bdxxxx", createdAt: "2026-10-19T17:27:09Z", displayTitle: "fix", databaseId: 1 }].concat(fx.runs));
  assert.equal(s.status, "green");
  assert.equal(s.streak, 0);
  assert.equal(s.latest.sha, "47b8d5bd");
  assert.equal(s.firstRed, null);
});

test("a run without a verdict (in progress, skipped) is not a verdict either way", function () {
  var noise = [{ status: "in_progress", conclusion: "", headSha: "ffffffff", createdAt: "2026-10-19T18:00:00Z" }, { conclusion: "skipped", headSha: "dddddddd" }];
  var s = ci.summarize(noise.concat(fx.runs));
  assert.equal(s.status, "red");
  assert.equal(s.streak, 69);
  assert.equal(s.latest.sha, "be620e1a");
  assert.equal(ci.summarize(noise).status, "unknown");
});

test("a window with no green at all says so (the streak is at least the window), never a made-up last green", function () {
  var s = ci.summarize(fx.runs.slice(0, 20));
  assert.equal(s.status, "red");
  assert.equal(s.streak, 20);
  assert.equal(s.exhausted, true);
  assert.equal(s.lastGreen, null);
  assert.match(ci.describe(s), /no green run among the 20 listed/);
});

test("nothing to read is UNKNOWN with a reason, and a non-array is refused the same way", function () {
  assert.equal(ci.summarize([]).status, "unknown");
  assert.match(ci.summarize([]).reason, /no runs/);
  assert.equal(ci.summarize(null).status, "unknown");
});

test("gh failure is UNKNOWN, never green — a blind signal must not look like a passing one", function () {
  var s = ci.inspect({ force: true, run: function () { var e = new Error("spawn gh ENOENT"); e.code = "ENOENT"; throw e; } });
  assert.equal(s.status, "unknown");
  assert.match(s.reason, /ENOENT/);
  assert.match(ci.describe(s), /^CI UNKNOWN — Engine tests on master could not be read: /);
  var bad = ci.inspect({ force: true, run: function () { return "not a list"; } });
  assert.equal(bad.status, "unknown");
});

test("a red verdict reads the newest red run's jobs and names the failing steps", function () {
  var calls = [];
  var s = ci.inspect({ force: true, run: function (args) {
    calls.push(args.slice(0, 2).join(" "));
    if (args[1] === "list") return fx.runs;
    assert.equal(args[2], String(fx.runs[0].databaseId), "the newest red run is the one viewed");
    return { jobs: [{ name: "test", steps: [{ name: "Chrome check", conclusion: "success" }, { name: "Blueprint editions in a real browser", conclusion: "failure" }] }] };
  } });
  assert.deepEqual(calls, ["run list", "run view"]);
  assert.deepEqual(s.steps, ["Blueprint editions in a real browser"]);
  var line = ci.describe(s);
  assert.match(line, /^CI RED — Engine tests on master has failed 69 runs in a row since 2026-10-13 21:16 UTC \(4ee2aab5 /);
  assert.match(line, /last green d48e605b/);
  assert.match(line, /newest red be620e1a failed at: Blueprint editions in a real browser/);
  assert.match(line, /Deploys do not wait on CI/);
});

test("a green verdict asks nothing more of gh and says where it is green", function () {
  var calls = 0;
  var s = ci.inspect({ force: true, run: function () { calls++; return [{ conclusion: "success", headSha: "d2d341b4abcd", createdAt: "2026-10-19T17:29:35Z", displayTitle: "docs", databaseId: 9 }]; } });
  assert.equal(calls, 1);
  assert.equal(ci.describe(s), "CI GREEN — Engine tests passed on master at d2d341b4 (2026-10-19 17:29 UTC)");
});

test("TND_CI_STATUS=off skips the probe and prints nothing; the CLI's --fixture ignores it", function () {
  var env = Object.assign({}, process.env, { TND_CI_STATUS: "off" });
  var r = cp.spawnSync(process.execPath, [path.join(__dirname, "ci-status.js"), "--fixture", FIXTURE], { cwd: ROOT, encoding: "utf8", env: env });
  assert.equal(r.status, 1, "red exits 1: " + r.stdout + r.stderr);
  assert.match(r.stdout, /^CI RED — Engine tests on master has failed 69 runs/);
  delete process.env.TND_CI_STATUS_FIXTURE;
  process.env.TND_CI_STATUS = "off";
  try { assert.equal(ci.inspect({}).status, "off"); assert.equal(ci.describe(ci.inspect({})), null); }
  finally { delete process.env.TND_CI_STATUS; }
});

test("session-check relays a red CI as a finding at session start, and says nothing about CI when the probe is off", function () {
  var session = path.join(__dirname, "session-check.js");
  var red = cp.spawnSync(process.execPath, [session, "--root", ROOT], { cwd: ROOT, encoding: "utf8", env: Object.assign({}, process.env, { TND_CI_STATUS_FIXTURE: FIXTURE, TND_CI_STATUS: "" }) });
  assert.equal(red.status, 0, "warn-only: exit 0");
  assert.match(red.stderr, /SESSION CHECK ADVISORY/);
  assert.match(red.stderr, /CI RED — Engine tests on master has failed 69 runs in a row since 2026-10-13 21:16 UTC \(4ee2aab5 /);
  assert.match(red.stderr, /failed at: Blueprint editions in a real browser/, "the fixture's steps ride the line");
  var off = cp.spawnSync(process.execPath, [session, "--root", ROOT], { cwd: ROOT, encoding: "utf8", env: Object.assign({}, process.env, { TND_CI_STATUS: "off", TND_CI_STATUS_FIXTURE: "" }) });
  assert.equal(off.status, 0);
  assert.doesNotMatch(off.stdout + off.stderr, /CI (RED|GREEN|UNKNOWN)/);
});

// Audit 2026-11-19, G8: only `success` and `failure` counted, so a newest run that timed out or never started was skipped
// and an older green became "the" verdict — the blind gate this file was written to end. The job set no timeout either.
test("G8: a newest run that timed out, failed to start or needs action is RED — an older green behind it is not the verdict", function () {
  var green = { conclusion: "success", headSha: "aaaaaaaa0000", createdAt: "2026-11-18T10:00:00Z", displayTitle: "the last green", databaseId: 1 };
  ["timed_out", "startup_failure", "action_required"].forEach(function (c) {
    var s = ci.summarize([{ conclusion: c, headSha: "bbbbbbbb0000", createdAt: "2026-11-19T10:00:00Z", displayTitle: "hung", databaseId: 2 }, green]);
    assert.equal(s.status, "red", c + " read as " + s.status);
    assert.equal(s.streak, 1);
    assert.equal(s.latest.sha, "bbbbbbbb");
    assert.equal(s.lastGreen.sha, "aaaaaaaa");
    assert.match(ci.describe(Object.assign({ steps: [] }, s)), /CI RED/);
  });
  var mixed = ci.summarize([{ conclusion: "timed_out", headSha: "c1", createdAt: "2026-11-19T12:00:00Z" }, { conclusion: "failure", headSha: "c2", createdAt: "2026-11-19T11:00:00Z" }, { conclusion: "startup_failure", headSha: "c3", createdAt: "2026-11-19T10:00:00Z" }, green]);
  assert.equal(mixed.streak, 3, "a streak counts every kind of red");
  // still not a verdict either way: a run skipped or neutral. (A cancelled run is its own state since #873: INCOMPLETE, below.)
  ["skipped", "neutral", null].forEach(function (c) {
    assert.equal(ci.summarize([{ conclusion: c, headSha: "dddddddd", createdAt: "2026-11-19T10:00:00Z" }, green]).status, "green", String(c) + " must not be a verdict");
  });
});
test("G8: the Engine tests job has a timeout, so a hung step ends as a red run and not six hours later", function () {
  var wf = fs.readFileSync(path.join(ROOT, ".github", "workflows", "engine-tests.yml"), "utf8");
  var m = /\n  test:\n    runs-on: ubuntu-latest\n    timeout-minutes: (\d+)\n/.exec(wf.replace(/\r\n/g, "\n"));
  assert.ok(m, "the test job sets no timeout-minutes");
  assert.ok(Number(m[1]) >= 150 && Number(m[1]) <= 300, "the timeout must clear the longest honest run (137 minutes seen) and stay well under GitHub's six hours; it is " + m[1]);
});

// #873 (owner's go 2026-12-15): the job's time limit ends a run `cancelled`, not `timed_out` as G8 assumed, and a cancelled run was
// passed over: twelve pushes whose sweep was cut read as whatever finished last. The workflow has no concurrency group, so a
// cancel is the limit or a hand: either way the push is unproven. Not red (no check failed), not green, and never silent.
var GREEN = { conclusion: "success", headSha: "aaaaaaaa0000", createdAt: "2026-12-12T10:00:00Z", displayTitle: "the last green", databaseId: 1 };
var CUT1 = { conclusion: "cancelled", headSha: "0383f7ef0000", createdAt: "2026-12-13T10:00:00Z", displayTitle: "first cut", databaseId: 2 };
var CUT2 = { conclusion: "cancelled", headSha: "2562a69e0000", createdAt: "2026-12-14T10:00:00Z", displayTitle: "newest cut", databaseId: 3 };
var RUNNING = { status: "in_progress", conclusion: "", headSha: "ffffffff0000", createdAt: "2026-12-14T11:00:00Z", displayTitle: "running", databaseId: 4 };
test("#873 INCOMPLETE: a run cut before a verdict, newer than the newest verdict, is counted with its first commit", function () {
  var s = ci.summarize([RUNNING, CUT2, CUT1, GREEN]);
  assert.equal(s.status, "incomplete");
  assert.equal(s.cut.count, 2);
  assert.equal(s.cut.first.sha, "0383f7ef", "the first cut is the oldest of them");
  assert.equal(s.cut.latest.sha, "2562a69e");
  assert.equal(s.lastGreen.sha, "aaaaaaaa");
  var line = ci.describe(Object.assign({ steps: [] }, s));
  assert.match(line, /^CI INCOMPLETE — Engine tests on master: 2 runs were cut before a verdict, the first at 0383f7ef first cut \(2026-12-13 10:00 UTC\)/);
  assert.match(line, /last verdict: green at aaaaaaaa/);
  assert.match(line, /No check failed/);
  var one = ci.summarize([CUT1, GREEN]);
  assert.equal(one.status, "incomplete");
  assert.match(ci.describe(Object.assign({ steps: [] }, one)), /: 1 run was cut before a verdict, at 0383f7ef /);
});
test("#873 INCOMPLETE: a cut run older than the newest verdict is history, and a green after it is GREEN", function () {
  var s = ci.summarize([GREEN, CUT2, CUT1]);
  assert.equal(s.status, "green");
  assert.equal(s.cut, null);
  /* green, and it says the cut pushes behind it were not swept (review of 1bc46d3f, finding 3) */
  assert.equal(ci.describe(s).indexOf("CI GREEN — Engine tests passed on master at aaaaaaaa (2026-12-12 10:00 UTC); the 2 pushes before it were cut"), 0);
  assert.equal(ci.describe(ci.summarize([GREEN])), "CI GREEN — Engine tests passed on master at aaaaaaaa (2026-12-12 10:00 UTC)");
});
test("#873 INCOMPLETE: with no verdict at all a cut run is still INCOMPLETE, never unknown and never green", function () {
  var s = ci.summarize([CUT2, CUT1]);
  assert.equal(s.status, "incomplete");
  assert.equal(s.lastGreen, null);
  assert.match(ci.describe(Object.assign({ steps: [] }, s)), /no verdict among the 2 listed runs/);
});
test("#873 INCOMPLETE: a red verdict stays RED, and the line counts the newer runs that were cut", function () {
  var red = { conclusion: "failure", headSha: "bbbbbbbb0000", createdAt: "2026-12-12T12:00:00Z", displayTitle: "a real failure", databaseId: 5 };
  var s = ci.summarize([CUT2, CUT1, red, GREEN]);
  assert.equal(s.status, "red");
  assert.equal(s.streak, 1);
  assert.equal(s.cut.count, 2);
  assert.match(ci.describe(Object.assign({ steps: [] }, s)), /CI RED — [^\n]*; 2 newer runs were cut before a verdict \(the first at 0383f7ef\)/);
  assert.equal(ci.summarize([red, CUT1, GREEN]).cut, null, "a cut run behind the red is history");
});
test("#873 INCOMPLETE: the newest cut run's jobs are read and the step that was cut is named, with its job", function () {
  var calls = [];
  var s = ci.inspect({ force: true, run: function (args) {
    calls.push(args.slice(0, 2).join(" "));
    if (args[1] === "list") return [CUT2, CUT1, GREEN];
    assert.equal(args[2], "3", "the newest cut run is the one viewed");
    return { jobs: [{ name: "test", steps: [{ name: "Run engine suite + source contracts", conclusion: "success" }] },
      { name: "sweep (3)", steps: [{ name: "Chrome launches", conclusion: "success" }, { name: "Run the sabotage batteries whose targets this change touched", conclusion: "cancelled" }, { name: "Post", conclusion: "skipped" }] }] };
  } });
  assert.deepEqual(calls, ["run list", "run view"]);
  assert.equal(s.status, "incomplete");
  assert.deepEqual(s.steps, ["Run the sabotage batteries whose targets this change touched [sweep (3)]"]);
  assert.match(ci.describe(s), /the newest, 2562a69e, was cut at: Run the sabotage batteries whose targets this change touched \[sweep \(3\)\]/);
  var blind = ci.inspect({ force: true, run: function (args) { if (args[1] === "list") return [CUT1, GREEN]; throw new Error("gh run view failed: HTTP 502"); } });
  assert.equal(blind.status, "incomplete");
  assert.match(ci.describe(blind), /the step that was cut could not be read \(gh run view failed: HTTP 502\)/);
});
test("#873 a green that follows cut runs says so: those pushes were never swept", function () {
  /* review of 1bc46d3f, finding 3: each push sweeps its own range, so a green after cut runs proves nothing of them */
  var NEWGREEN = { conclusion: "success", headSha: "dddddddd0000", createdAt: "2026-12-15T18:00:00Z", displayTitle: "green again", databaseId: 9 };
  var s = ci.summarize([NEWGREEN, CUT2, CUT1, GREEN]);
  assert.equal(s.status, "green"); assert.equal(s.cut, null);
  assert.deepEqual({ count: s.unswept.count, first: s.unswept.first.sha, latest: s.unswept.latest.sha }, { count: 2, first: "0383f7ef", latest: "2562a69e" });
  assert.match(ci.describe(s), /^CI GREEN — .*; the 2 pushes before it were cut before a verdict \(0383f7ef to 2562a69e\) and this run did not sweep them: only the weekly run of every battery covers them/);
  assert.equal(ci.summarize([NEWGREEN, GREEN, CUT1]).unswept, null, "a cut run behind an older verdict is history");
  assert.equal(ci.summarize([NEWGREEN, RUNNING, GREEN]).unswept, null);
  assert.doesNotMatch(ci.describe(ci.summarize([NEWGREEN, GREEN])), /cut before a verdict/);
  assert.match(ci.describe(ci.summarize([NEWGREEN, CUT1, GREEN])), /the 1 push before it was cut before a verdict \(0383f7ef\)/);
});
test("#873 a cut job with many unfinished steps names the first three and counts the rest", function () {
  var steps = ["a", "b", "c", "d", "e"].map(function (n) { return { name: "step " + n, conclusion: "cancelled" }; });
  var s = ci.inspect({ force: true, run: function (args) { if (args[1] === "list") return [CUT1, GREEN]; return { jobs: [{ name: "sweep (2)", steps: steps }] }; } });
  assert.match(ci.describe(s), /was cut at: step a \[sweep \(2\)\], step b \[sweep \(2\)\], step c \[sweep \(2\)\] and 2 more;/);
});
test("#873 a red run whose shard was cut names the cut step beside the failing one", function () {
  /* a sweep shard that hits its time limit ends cancelled, and the verdict job then FAILS: the run is red, and the line must say what was cut */
  var red = { conclusion: "failure", headSha: "cccccccc0000", createdAt: "2026-12-15T12:00:00Z", displayTitle: "a cut shard", databaseId: 7 };
  var s = ci.inspect({ force: true, run: function (args) {
    if (args[1] === "list") return [red, GREEN];
    return { jobs: [{ name: "sweep (4)", steps: [{ name: "Run the batteries", conclusion: "cancelled" }] }, { name: "sweep-verdict", steps: [{ name: "Every shard green", conclusion: "failure" }] }] };
  } });
  assert.equal(s.status, "red");
  assert.deepEqual(s.steps, ["Every shard green [sweep-verdict]"]);
  assert.match(ci.describe(s), /failed at: Every shard green \[sweep-verdict\]; cut before it finished: Run the batteries \[sweep \(4\)\]/);
});
test("#873 a failing step names its job when the job is not the test job, once per job", function () {
  var view = { jobs: [{ name: "test", steps: [{ name: "ES5 check", conclusion: "failure" }] }, { name: "sweep (2)", steps: [{ name: "Run the batteries", conclusion: "failure" }] }, { name: "sweep (5)", steps: [{ name: "Run the batteries", conclusion: "failure" }] }, { name: "sweep-verdict", steps: [{ name: "Every shard green", conclusion: "failure" }] }] };
  assert.deepEqual(ci.failingSteps(view), ["ES5 check", "Run the batteries [sweep (2)]", "Run the batteries [sweep (5)]", "Every shard green [sweep-verdict]"]);
});
test("#873 INCOMPLETE exits 1 from the command line, and session-check relays it as a finding", function () {
  var dir = fs.mkdtempSync(path.join(require("os").tmpdir(), "tnd-873-ci-")), file = path.join(dir, "runs.json");
  try {
    fs.writeFileSync(file, JSON.stringify({ runs: [CUT2, CUT1, GREEN], steps: ["Run the sabotage batteries whose targets this change touched [sweep (3)]"] }), "utf8");
    var r = cp.spawnSync(process.execPath, [path.join(__dirname, "ci-status.js"), "--fixture", file], { cwd: ROOT, encoding: "utf8" });
    assert.equal(r.status, 1, "incomplete exits 1: " + r.stdout + r.stderr);
    assert.match(r.stdout, /^CI INCOMPLETE — Engine tests on master: 2 runs were cut before a verdict/);
    var session = cp.spawnSync(process.execPath, [path.join(__dirname, "session-check.js"), "--root", ROOT], { cwd: ROOT, encoding: "utf8", env: Object.assign({}, process.env, { TND_CI_STATUS_FIXTURE: file, TND_CI_STATUS: "" }) });
    assert.equal(session.status, 0, "warn-only: exit 0");
    assert.match(session.stderr, /SESSION CHECK ADVISORY/);
    assert.match(session.stderr, /CI INCOMPLETE — Engine tests on master: 2 runs were cut before a verdict/);
    assert.match(session.stderr, /was cut at: Run the sabotage batteries/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("the fixture is the real history: 80 runs, newest first, the dates descend", function () {
  assert.equal(fx.runs.length, 80);
  for (var i = 1; i < fx.runs.length; i++) assert.ok(fx.runs[i - 1].createdAt > fx.runs[i].createdAt, "run " + i + " is older than the one before it");
  assert.deepEqual(fx.steps, ["Blueprint editions in a real browser"]);
});

if (!process.exitCode) console.log("ALL GREEN — " + passed + " #646 CI status assertions");
