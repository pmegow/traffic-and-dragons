// dev/sabotage-646-ci-status.js — proves the #646 guards guard: the CI verdict counts the whole streak,
// names the FIRST red run, turns an unreadable gh into UNKNOWN (never green), and session-check relays
// the line. Each clause plants the exact regression; dev/tests-646-ci-status.js must then FAIL. A mutation
// that changes no bytes is a hard failure.
//   node dev/sabotage-646-ci-status.js
var sabotage = require("./sabotage.js");
var SUITE = ["node", ["dev/tests-646-ci-status.js"]];
var rc = 0;

rc |= sabotage.prove({ file: "dev/ci-status.js", command: SUITE, cases: [
  { label: "the streak stops at one (six days of red read as a single failed run)",
    find: "  while (i < done.length && isRed(done[i])) i++;",
    replace: "  i = 1;",
    mustFail: "the real six-day red: a streak of 69" },
  { label: "the first red is the newest red (the warning names the wrong commit)",
    find: "firstRed: brief(done[i - 1]),",
    replace: "firstRed: brief(done[0]),",
    mustFail: "the real six-day red: a streak of 69" },
  { label: "a gh failure reads as green (the blind signal looks like a passing one)",
    find: "  } catch (e) { return { status: \"unknown\", reason: e.message, workflow: WORKFLOW, branch: BRANCH }; }",
    replace: "  } catch (e) { runs = [{ conclusion: \"success\", headSha: \"00000000\" }]; }",
    mustFail: "gh failure is UNKNOWN, never green" },
  { label: "the failing steps are never read (the red line says where, but not what)",
    find: "steps = failingSteps(view); s.cutSteps = cutSteps(view); }",
    replace: "steps = []; s.cutSteps = cutSteps(view); }",
    mustFail: "a red verdict reads the newest red run's jobs" },
  /* #873: a run cut before a verdict is INCOMPLETE */
  { label: "a run cut before a verdict is passed over again (twelve unproven pushes read as the last green)",
    find: "  var cut = newer.length ? { count: newer.length, first: brief(newer[newer.length - 1]), latest: brief(newer[0]) } : null;",
    replace: "  var cut = null;",
    mustFail: "#873 INCOMPLETE: a run cut before a verdict, newer than the newest verdict" },
  { label: "the first cut named is the newest one (the line points at the wrong commit)",
    find: "first: brief(newer[newer.length - 1])",
    replace: "first: brief(newer[0])",
    mustFail: "#873 INCOMPLETE: a run cut before a verdict, newer than the newest verdict" },
  { label: "a cut run behind the newest verdict is counted (a green master reads INCOMPLETE for ever)",
    find: "(done.length ? runs.slice(0, runs.indexOf(done[0])) : runs).filter(isCut)",
    replace: "runs.filter(isCut)",
    mustFail: "#873 INCOMPLETE: a cut run older than the newest verdict is history" },
  { label: "with no verdict listed, a cut run reads as unknown",
    find: "    if (cut) return { status: \"incomplete\", cut: cut, latest: cut.latest, lastGreen: null, listed: runs.length };\n",
    replace: "",
    mustFail: "#873 INCOMPLETE: with no verdict at all" },
  { label: "a red line no longer counts the newer runs that were cut",
    find: "  if (s.cut) line += ",
    replace: "  if (false) line += ",
    mustFail: "#873 INCOMPLETE: a red verdict stays RED" },
  { label: "the step that was cut is never read",
    find: "    try { steps = cutSteps(run([\"run\", \"view\", String(s.cut.latest.id), \"--json\", \"jobs\"])); }",
    replace: "    try { steps = []; }",
    mustFail: "#873 INCOMPLETE: the newest cut run's jobs are read" },
  { label: "a red run no longer says which shard was cut",
    find: "  if (s.cutSteps && s.cutSteps.length) line += ",
    replace: "  if (false) line += ",
    mustFail: "#873 a red run whose shard was cut names the cut step" },
  { label: "a step loses its job (six sweep jobs share one step name)",
    find: "    var tag = job.name && job.name !== \"test\" ? \" [\" + job.name + \"]\" : \"\";",
    replace: "    var tag = \"\";",
    mustFail: "#873 a failing step names its job" },
  { label: "INCOMPLETE exits 0 (a script reading the exit code sees green)",
    find: "s.status === \"red\" || s.status === \"incomplete\" ? 1 : 2",
    replace: "s.status === \"red\" ? 1 : s.status === \"incomplete\" ? 0 : 2",
    mustFail: "#873 INCOMPLETE exits 1 from the command line" }
] });

rc |= sabotage.prove({ file: "dev/session-check.js", command: SUITE, cases: [
  { label: "session-check drops the CI line from the advisory (#646 — the signal that cannot be missed, missed)",
    find: "  if (ci.status === \"red\" || ci.status === \"incomplete\" || ci.status === \"unknown\") console.warn(\"  \" + ciStatus.describe(ci));",
    replace: "",
    mustFail: "session-check relays a red CI as a finding" },
  { label: "session-check relays a red CI but says nothing of a cut one (#873)",
    find: "  if (ci.status === \"red\" || ci.status === \"incomplete\" || ci.status === \"unknown\") console.warn(",
    replace: "  if (ci.status === \"red\" || ci.status === \"unknown\") console.warn(",
    mustFail: "#873 INCOMPLETE exits 1 from the command line, and session-check relays it" }
] });

// ── the review of 1bc46d3f ──
rc |= sabotage.prove({ file: "dev/ci-status.js", command: SUITE, cases: [
  { label: "a green after cut runs says nothing of them",
    find: "    + (s.unswept ? \"; the \"",
    replace: "    + (false ? \"; the \"",
    mustFail: "#873 a green that follows cut runs says so" },
  { label: "cut runs behind an older verdict are counted as unswept",
    find: "until = done.length > 1 ? runs.indexOf(done[1]) : runs.length,",
    replace: "until = runs.length,",
    mustFail: "#873 a green that follows cut runs says so" },
  { label: "a cut job lists every step it never reached",
    find: "function some(names) { return names.length > 4 ?",
    replace: "function some(names) { return false ?",
    mustFail: "#873 a cut job with many unfinished steps" }
] });

process.exit(rc);
