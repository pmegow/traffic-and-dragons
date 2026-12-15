// dev/ci-status.js — THE CI verdict for a session's start (#646, 2026-10-19). Reads the "Engine tests"
// workflow's recent runs on master through the GitHub CLI and says, in one line, whether the gate is
// green, how long it has been red and where the red began. Deploys never wait on CI here (Cloudflare
// Pages is deliberately independent), so a red gate is invisible unless something says it out loud:
// 69 consecutive red runs went unseen between 2026-10-13 and 2026-10-19 — the origin of this file.
//
//   node dev/ci-status.js                 one line and an exit code: 0 green, 1 red or incomplete, 2 unknown
//   node dev/ci-status.js --json          the summary object
//   node dev/ci-status.js --fixture F     read {runs, steps} from a JSON file instead of gh (tests)
//
// session-check.js relays inspect() at every session start (warn-only; a red or an unreadable CI is a
// finding there). TND_CI_STATUS=off skips the probe entirely (the hygiene fixtures run session-check
// many times and must not hit the network); TND_CI_STATUS_FIXTURE=<file> is the env form of --fixture.
// summarize(runs) is pure and is what the tests and the sabotage battery exercise.
var fs = require("fs");
var cp = require("child_process");

var WORKFLOW = "Engine tests";
var BRANCH = "master";
var LIMIT = 100;
var FIELDS = "conclusion,headSha,createdAt,databaseId,displayTitle";
var TIMEOUT_MS = 20000;

function brief(r) {
  return { sha: String(r.headSha || "").slice(0, 8), date: r.createdAt || "", title: String(r.displayTitle || ""), id: r.databaseId };
}

// summarize — runs newest first, as `gh run list` prints them. Only a run that reached a verdict counts: success, or
// one of the RED conclusions; in-progress, skipped and neutral runs are not a verdict either way.
// #873: a CANCELLED run is not a verdict either, but it is not nothing. A job's time limit ends its run `cancelled` (measured
// 2026-12-14; not `timed_out`), and the workflow has no concurrency group, so a cancel is the limit or a hand: the push was not
// proven. Every cancelled run NEWER than the newest verdict is counted (`cut`); over a green, or over no verdict at all, the
// state is INCOMPLETE: not red, because no check failed, and never green. Behind a verdict a cut run is history.
// Audit 2026-11-19, G8: RED was `failure` alone, so a newest run that timed out or never started was passed over and an
// older green read as the verdict. A run that did not finish its checks has not passed them.
var RED = { failure: 1, timed_out: 1, startup_failure: 1, action_required: 1 };
function isRed(r) { return !!(r && RED.hasOwnProperty(r.conclusion)); }
function isCut(r) { return !!(r && r.conclusion === "cancelled"); }
function summarize(runs) {
  if (!(runs instanceof Array)) return { status: "unknown", reason: "the run list is not an array" };
  var done = runs.filter(function (r) { return r && (r.conclusion === "success" || isRed(r)); });
  var newer = (done.length ? runs.slice(0, runs.indexOf(done[0])) : runs).filter(isCut);
  var cut = newer.length ? { count: newer.length, first: brief(newer[newer.length - 1]), latest: brief(newer[0]) } : null;
  if (!done.length) {
    if (cut) return { status: "incomplete", cut: cut, latest: cut.latest, lastGreen: null, listed: runs.length };
    return { status: "unknown", reason: runs.length ? "none of the " + runs.length + " listed runs has a verdict yet" : "no runs listed" };
  }
  var latest = brief(done[0]);
  if (done[0].conclusion === "success") {
    if (cut) return { status: "incomplete", cut: cut, latest: cut.latest, lastGreen: latest, listed: runs.length };
    /* A green proves its own push. Each push sweeps only its own range, so the runs cut between this green and the verdict
       before it were never swept (review of 1bc46d3f, finding 3): green still, and said. */
    var at = runs.indexOf(done[0]), until = done.length > 1 ? runs.indexOf(done[1]) : runs.length, behind = runs.slice(at + 1, until).filter(isCut);
    var unswept = behind.length ? { count: behind.length, first: brief(behind[behind.length - 1]), latest: brief(behind[0]) } : null;
    return { status: "green", latest: latest, streak: 0, firstRed: null, lastGreen: latest, exhausted: false, window: done.length, cut: null, unswept: unswept };
  }
  var i = 0;
  while (i < done.length && isRed(done[i])) i++;
  return { status: "red", latest: latest, streak: i, firstRed: brief(done[i - 1]), lastGreen: i < done.length ? brief(done[i]) : null, exhausted: i >= done.length, window: done.length, cut: cut };
}

// A step is named with its job when the job is not the test job (#873: six sweep jobs share one step name).
function stepsThat(view, conclusion) {
  var out = [];
  (((view || {}).jobs) || []).forEach(function (job) {
    var tag = job.name && job.name !== "test" ? " [" + job.name + "]" : "";
    (job.steps || []).forEach(function (step) { if (step.conclusion === conclusion && out.indexOf(step.name + tag) < 0) out.push(step.name + tag); });
  });
  return out;
}
function failingSteps(view) { return stepsThat(view, "failure"); }
function cutSteps(view) { return stepsThat(view, "cancelled"); }

function gh(args) {
  var r = cp.spawnSync("gh", args, { encoding: "utf8", timeout: TIMEOUT_MS, windowsHide: true });
  if (r.error) throw new Error("gh could not run (" + (r.error.code || r.error.message) + ") — install the GitHub CLI and run `gh auth login`");
  if (r.status !== 0) throw new Error("gh " + args.slice(0, 2).join(" ") + " failed: " + (String(r.stderr || r.stdout || "").trim().split(/\r?\n/)[0] || "exit " + r.status));
  try { return JSON.parse(r.stdout); } catch (e) { throw new Error("gh " + args.slice(0, 2).join(" ") + " returned no JSON"); }
}

// inspect — never throws: every failure to read CI is an "unknown" with its reason, because a blind
// signal that looks green is the exact failure this file exists to end.
function inspect(opts) {
  opts = opts || {};
  if (process.env.TND_CI_STATUS === "off" && !opts.force) return { status: "off" };
  var fixture = opts.fixture || process.env.TND_CI_STATUS_FIXTURE || null;
  var run = opts.run || gh;
  var runs, steps = [], s;
  try {
    if (fixture) {
      var fx = JSON.parse(fs.readFileSync(fixture, "utf8"));
      runs = fx.runs; steps = fx.steps || [];
    } else {
      runs = run(["run", "list", "--workflow", WORKFLOW, "--branch", BRANCH, "--limit", String(opts.limit || LIMIT), "--json", FIELDS]);
    }
  } catch (e) { return { status: "unknown", reason: e.message, workflow: WORKFLOW, branch: BRANCH }; }
  s = summarize(runs);
  if (s.status === "red" && !fixture && s.latest.id != null) {
    try { var view = run(["run", "view", String(s.latest.id), "--json", "jobs"]); steps = failingSteps(view); s.cutSteps = cutSteps(view); }   /* #873: a shard cut by its limit fails the verdict job: red, and the cut is said */
    catch (e2) { s.stepsError = e2.message; }
  }
  if (s.status === "incomplete" && !fixture && s.cut.latest.id != null) {
    try { steps = cutSteps(run(["run", "view", String(s.cut.latest.id), "--json", "jobs"])); }
    catch (e3) { s.stepsError = e3.message; }
  }
  s.steps = steps; s.workflow = WORKFLOW; s.branch = BRANCH;
  return s;
}

function when(iso) {
  var m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(iso || "");
  return m ? m[1] + " " + m[2] + " UTC" : "(no date)";
}

// A cut job may report every step it never reached: the first three by name, the rest counted.
function some(names) { return names.length > 4 ? names.slice(0, 3).join(", ") + " and " + (names.length - 3) + " more" : names.join(", "); }

function describe(s) {
  if (!s || s.status === "off") return null;
  if (s.status === "unknown") return "CI UNKNOWN — " + WORKFLOW + " on " + BRANCH + " could not be read: " + s.reason;
  if (s.status === "green") return "CI GREEN — " + WORKFLOW + " passed on " + BRANCH + " at " + s.latest.sha + " (" + when(s.latest.date) + ")"
    + (s.unswept ? "; the " + s.unswept.count + (s.unswept.count === 1 ? " push before it was" : " pushes before it were") + " cut before a verdict (" + s.unswept.first.sha + (s.unswept.count === 1 ? "" : " to " + s.unswept.latest.sha) + ") and this run did not sweep them: only the weekly run of every battery covers them" : "");
  if (s.status === "incomplete") {
    var many = s.cut.count !== 1;
    var cutLine = "CI INCOMPLETE — " + WORKFLOW + " on " + BRANCH + ": " + s.cut.count + (many ? " runs were" : " run was") + " cut before a verdict, " + (many ? "the first at " : "at ") + s.cut.first.sha + " " + s.cut.first.title + " (" + when(s.cut.first.date) + ")";
    if (s.steps && s.steps.length) cutLine += "; " + (many ? "the newest, " + s.cut.latest.sha + ", was" : "it was") + " cut at: " + some(s.steps);
    else if (s.stepsError) cutLine += "; the step that was cut could not be read (" + s.stepsError + ")";
    cutLine += s.lastGreen ? "; last verdict: green at " + s.lastGreen.sha : "; no verdict among the " + s.listed + " listed runs";
    return cutLine + ". No check failed, but " + (many ? "these pushes are" : "this push is") + " unproven: a job hit its time limit or was cancelled by hand.";
  }
  var line = "CI RED — " + WORKFLOW + " on " + BRANCH + " has failed " + s.streak + " run" + (s.streak === 1 ? "" : "s") + " in a row since " + when(s.firstRed.date) + " (" + s.firstRed.sha + " " + s.firstRed.title + ")";
  line += s.lastGreen ? "; last green " + s.lastGreen.sha : "; no green run among the " + s.window + " listed";
  if (s.steps && s.steps.length) line += "; newest red " + s.latest.sha + " failed at: " + s.steps.join(", ");
  else if (s.stepsError) line += "; the failing step could not be read (" + s.stepsError + ")";
  if (s.cutSteps && s.cutSteps.length) line += "; cut before it finished: " + some(s.cutSteps);
  if (s.cut) line += "; " + s.cut.count + " newer run" + (s.cut.count === 1 ? " was" : "s were") + " cut before a verdict (the first at " + s.cut.first.sha + ")";
  return line + ". Deploys do not wait on CI — the gate is blind until this is fixed.";
}

function main(argv) {
  var opts = {}, json = false;
  for (var i = 0; i < argv.length; i++) {
    if (argv[i] === "--json") json = true;
    else if (argv[i] === "--fixture" && argv[i + 1]) opts.fixture = argv[++i];
    else if (argv[i] === "--limit" && argv[i + 1]) opts.limit = Number(argv[++i]);
    else { console.error("unknown argument: " + argv[i]); process.exit(2); }
  }
  opts.force = true;
  var s = inspect(opts);
  if (json) console.log(JSON.stringify(s, null, 2)); else console.log(describe(s));
  process.exit(s.status === "green" ? 0 : s.status === "red" || s.status === "incomplete" ? 1 : 2);
}

if (require.main === module) main(process.argv.slice(2));
module.exports = { summarize: summarize, failingSteps: failingSteps, cutSteps: cutSteps, inspect: inspect, describe: describe, when: when, WORKFLOW: WORKFLOW, BRANCH: BRANCH };
