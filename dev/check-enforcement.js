// check-enforcement.js — pure contracts for the local/CI gate topology. The CI workflow runs
// run-tests.js, and run-tests.js calls this checker, so deleting that step, the focused sabotage
// step, or a local pre-commit layer makes the surviving gate fail loudly.
//
// #G1 (audit 2026-09-18): the two lists above are hand-written per surface, and that is exactly
// how CI came to run ONE of the five gates dev/pre-commit runs. The workflow header says it
// exists because --no-verify or another machine bypasses the hook — so any gate the hook enforces
// and the workflow does not is enforced by NOBODY in precisely the case the workflow was written
// for. coverageProblems() derives the requirement from the hook itself instead of restating it:
// every dev/<tool>.js the pre-commit invokes must also be invoked by the workflow. Add a gate to
// the hook, forget CI, and the build fails.
var fs = require("fs");
var path = require("path");

// The ONE documented exemption. check-hook-parity.js compares the INSTALLED .git/hooks/pre-commit
// against the tracked dev/pre-commit; a CI checkout has no installed hook, so there is nothing
// there for CI to verify, and installing it first in order to compare it would be a tautology.
// A new entry here needs a reason of the same kind: "CI structurally cannot observe this".
var HOOK_ONLY = {
  "check-hook-parity.js": "local-only: it compares the INSTALLED .git hook, which a CI checkout does not have",
  /* 2026-11-18, owner ruling: it reads the STAGED set to let a documentation-only commit skip the engine suite at the desk. A CI
     checkout has no staged set, and by the same ruling CI skips nothing — it runs the whole suite on every push. */
  "docs-only.js": "local-only: it judges the staged set, which a CI checkout does not have; CI runs the whole suite on every push"
};

function orderedProblems(source, clauses, surface) {
  var problems = [], previous = -1;
  for (var i = 0; i < clauses.length; i++) {
    var at = source.search(clauses[i].pattern);
    if (at < 0) problems.push(surface + " missing " + clauses[i].label);
    else if (at < previous) problems.push(surface + " has " + clauses[i].label + " out of order");
    else previous = at;
  }
  return problems;
}
function workflowProblems(source) {
  /* #873: the workflow has more than one job now, and the sweep jobs repeat the checkout, Node and range steps. Each list is read in ITS job
     (a flat fixture with no job headers is read whole, as before), or a step removed from the test job would be "found" in the sweep job. */
  var text = String(source || ""), tests = jobBlock(text, "test"), sweep = jobBlock(text, "sweep");
  return orderedProblems(tests === null ? text : tests, [
    { label: "actions/checkout@v4", pattern: /actions\/checkout@v4/ },
    { label: "actions/setup-node@v4", pattern: /actions\/setup-node@v4/ },
    { label: "Node 22", pattern: /node-version:\s*["']?22["']?/ },
    /* #481 G2: ONE range per run, before every range gate — they used to diff HEAD~1..HEAD and missed every commit but a
       push's last. The two per-commit gates and the sabotage diff read it as "$CI_RANGE". */
    { label: "node dev/ci-range.js --github-env (#481 G2: one range per run)", pattern: /run:\s*node dev\/ci-range\.js\s+--github-env(?:\s|$)/ },
    /* #481 G6: the identity tripwire over every pushed commit's author (cloud sessions commit with no hook at all) */
    { label: "node dev/check-identity.js --ci \"$CI_RANGE\" (#481 G6)", pattern: /run:\s*node dev\/check-identity\.js\s+--ci\s+"\$CI_RANGE"(?:\s|$)/ },
    /* #G1: the three hook gates that had never crossed to CI. They run BEFORE the suite here,
       in the hook's own order, so a red one blocks the expensive steps the way it does locally. */
    { label: "node dev/lint-todo.js --git-aware per commit of $CI_RANGE (#G1 hook parity; #481 G2)", pattern: /node dev\/ci-per-commit\.js "\$CI_RANGE" -- node dev\/lint-todo\.js[^\n]*--git-aware/ },
    { label: "node dev/tests-todo-hygiene.js (#G1 hook parity)", pattern: /run:\s*node dev\/tests-todo-hygiene\.js(?:\s|$)/ },
    { label: "node dev/check-shell-markers.js --ci per commit of $CI_RANGE (#G1 hook parity; #481 G2)", pattern: /node dev\/ci-per-commit\.js "\$CI_RANGE" -- node dev\/check-shell-markers\.js\s+--ci\s+--range \{parent\}\.\.\{commit\}/ },
    { label: "node dev/run-tests.js", pattern: /run:\s*node dev\/run-tests\.js(?:\s|$)/ },
    { label: "node dev/check-sabotage-applicability.js", pattern: /run:\s*node dev\/check-sabotage-applicability\.js(?:\s|$)/ },
    { label: "v1238 diff-replay baseline check", pattern: /run:\s*node dev\/diff-replay\.js dev\/corpus_playtest_v1238\.json --check(?:\s|$)/ },
    { label: "v1258 diff-replay baseline check", pattern: /run:\s*node dev\/diff-replay\.js dev\/corpus_playtest_v1258\.json --check(?:\s|$)/ },
    { label: "v1271 diff-replay baseline check", pattern: /run:\s*node dev\/diff-replay\.js dev\/corpus_playtest_v1271\.json --check(?:\s|$)/ },
    { label: "v1276 diff-replay baseline check", pattern: /run:\s*node dev\/diff-replay\.js dev\/corpus_playtest_v1276\.json --check(?:\s|$)/ },
    { label: "node dev/sabotage-w2.js --focused", pattern: /run:\s*node dev\/sabotage-w2\.js\s+--focused(?:\s|$)/ },
    /* #481 G6: the Chrome check, then the three blueprint browser suites as gates in their own right (they used to run only
       when a sabotage battery happened to call them) */
    { label: "node dev/cdp-browser.js --check (#481 G6)", pattern: /run:\s*node dev\/cdp-browser\.js\s+--check(?:\s|$)/ },
    { label: "node dev/tests-blueprint-catalog-browser.js (#481 G6)", pattern: /run:\s*node dev\/tests-blueprint-catalog-browser\.js(?:\s|$)/ },
    { label: "node dev/tests-blueprint-editions-browser.js (#481 G6)", pattern: /run:\s*node dev\/tests-blueprint-editions-browser\.js(?:\s|$)/ },
    { label: "node dev/tests-blueprint-publish-browser.js (#481 G6)", pattern: /run:\s*node dev\/tests-blueprint-publish-browser\.js(?:\s|$)/ }
  ], "engine-tests.yml").concat(orderedProblems(sweep === null ? text : sweep, [
    /* 2026-11-18: the range sweep runs ONLY in CI since the owner's "push first, prove in CI" ruling, so an earlier red step must not hide it.
       #873: it is a job of its own now (sweepProblems below pins that shape); the step keeps its guard against the job's own earlier steps. */
    { label: "the sabotage sweep runs even when an earlier step is red (if: ${{ !cancelled() }} on its step)", pattern: /if:\s*\$\{\{\s*!cancelled\(\)\s*\}\}[ \t]*\r?\n\s*(?=run:\s*node dev\/run-sabotage-diff\.js)/ },
    { label: "node dev/run-sabotage-diff.js \"$CI_RANGE\" (#481 G2: the whole push, once)", pattern: /run:\s*node dev\/run-sabotage-diff\.js\s+"\$CI_RANGE"(?:\s|$)/ }
  ], "engine-tests.yml"));
}
// #873: the sweep is dealt across a matrix of jobs. The matrix and the deal are two hand-written numbers on two lines: a matrix
// shorter than the deal leaves a shard nobody runs (its batteries proven by no job, and every job green), and a job that waits
// for the tests is hidden by a red test step again. jobBlock reads one job's own lines (indented four or more, or blank).
function jobBlock(source, name) {
  /* the name may carry a comment, and the job may run to a last line with no newline (review of 1bc46d3f: either hid the job) */
  var m = new RegExp("(?:^|\\n)  " + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ":[ \\t]*(?:#[^\\n]*)?\\n((?:(?:    [^\\n]*|[ \\t]*)\\n)*)").exec(String(source || "").replace(/\r\n/g, "\n").replace(/\n*$/, "\n"));
  return m ? m[1] : null;
}
function shardProblems(block, runner, surface) {
  var problems = [], list = /\n\s*shard:\s*\[([^\]]*)\]/.exec(block), flag = new RegExp("run:\\s*node dev\\/" + runner.replace(/\./g, "\\.") + "[^\\n|]*\\s--shard=\\$\\{\\{\\s*matrix\\.shard\\s*\\}\\}\\/(\\d+)(?!\\d)([^\\n]*)").exec(block);
  if (!/\n\s*fail-fast:\s*false(?:\s|$)/.test(block)) problems.push(surface + " missing fail-fast: false (one red shard would cancel the others, and their batteries would go unproven)");
  if (!flag) problems.push(surface + " does not run dev/" + runner + " with --shard=${{ matrix.shard }}/N (every job would run the whole set)");
  if (!list) problems.push(surface + " has no matrix of shards");
  /* review of 1bc46d3f, finding 4: shapes that kept every pin and could not go red */
  if (flag && /\|\||;|&&/.test(flag[2])) problems.push(surface + " swallows the exit of dev/" + runner + " (" + flag[2].trim() + "): a red battery would end green");
  if (/(?:^|\n)\s*continue-on-error:/.test(block)) problems.push(surface + " sets continue-on-error: a red shard would read as success");
  if (/(?:^|\n)\s*(?:exclude|include):/.test(block)) problems.push(surface + " edits its matrix with exclude: or include: — a shard no job takes is never run (list the shards 1 to N and nothing else)");
  if (flag && list) {
    var n = Number(flag[1]), got = list[1].split(",").map(function (s) { return s.trim(); }).join(","), want = [];
    for (var i = 1; i <= n; i++) want.push(i);
    if (got !== want.join(",")) problems.push(surface + " deals " + n + " shards but its matrix is [" + got + "]: a shard no job takes is never run, and one listed twice runs twice (the matrix must be 1 to " + n + ", each once)");
  }
  return problems;
}
function sweepProblems(source) {
  var sweep = jobBlock(source, "sweep"), tests = jobBlock(source, "test"), verdict = jobBlock(source, "sweep-verdict"), surface = "engine-tests.yml sweep job";
  if (sweep === null) return ["engine-tests.yml has no sweep job (#873: the range sweep is dealt across parallel jobs)"];
  var problems = orderedProblems(sweep, [
    { label: "actions/checkout@v4 (each shard checks out for itself)", pattern: /actions\/checkout@v4/ },
    { label: "fetch-depth: 0 (the range reaches back past HEAD~1)", pattern: /fetch-depth:\s*0(?:\s|$)/ },
    { label: "actions/setup-node@v4 (each shard sets up Node for itself)", pattern: /actions\/setup-node@v4/ },
    { label: "Node 22 (the shards run the version the tests run)", pattern: /node-version:\s*["']?22["']?/ },
    { label: "node dev/ci-range.js --github-env (the shard sweeps the push's own range)", pattern: /run:\s*node dev\/ci-range\.js\s+--github-env(?:\s|$)/ },
    { label: "node dev/cdp-browser.js --check (a missing Chrome fails by name)", pattern: /run:\s*node dev\/cdp-browser\.js\s+--check(?:\s|$)/ },
    { label: "node dev/run-sabotage-diff.js \"$CI_RANGE\"", pattern: /run:\s*node dev\/run-sabotage-diff\.js\s+"\$CI_RANGE"(?:\s|$)/ }
  ], surface).concat(shardProblems(sweep, "run-sabotage-diff.js", surface));
  if (!/\n\s*timeout-minutes:\s*\d+/.test("\n" + sweep)) problems.push(surface + " sets no timeout-minutes (a hung battery would run to GitHub's six-hour cap)");
  if (/(?:^|\n)    needs:/.test(sweep)) problems.push(surface + " has a needs: line — it must start beside the tests, or a red test step hides the sweep again");
  if (tests !== null && /run:\s*node dev\/run-sabotage-diff\.js/.test(tests)) problems.push("engine-tests.yml test job runs dev/run-sabotage-diff.js — the whole range in one job is the four-hour cut #873 removed");
  if (verdict === null) problems.push("engine-tests.yml has no sweep-verdict job (#873: one check that is red unless every shard finished green)");
  else {
    if (!/(?:^|\n)    needs:\s*\[?\s*sweep\s*\]?[ \t]*(?:\n|$)/.test(verdict)) problems.push("engine-tests.yml sweep-verdict does not need the sweep job");
    if (!/(?:^|\n)    if:\s*\$\{\{\s*always\(\)\s*\}\}[ \t]*(?:\n|$)/.test(verdict)) problems.push("engine-tests.yml sweep-verdict is missing if: ${{ always() }} (a job whose needs failed is skipped, and a skipped check reads as nothing wrong)");
    if (!/(?:^|\n)[ \t]*(?:-[ \t]+)?(?:run:[ \t]*)?test "\$\{\{\s*needs\.sweep\.result\s*\}\}" = "success"[ \t]*(?:\n|$)/.test(verdict)) problems.push("engine-tests.yml sweep-verdict does not fail unless needs.sweep.result is success (the test must be a command of its own: not commented out, nothing after it)");
    if (/(?:^|\n)\s*continue-on-error:/.test(verdict)) problems.push("engine-tests.yml sweep-verdict sets continue-on-error: it could not go red");
  }
  return problems;
}
// #481 G6: the weekly job was unpinned — full history (the TODO hygiene fixture reads 93c182f^), Node 22, the Chrome check the
// browser batteries need, and every battery under bash so tee cannot hide a red one.
function weeklyProblems(source) {
  return orderedProblems(String(source || ""), [
    { label: "actions/checkout@v4", pattern: /actions\/checkout@v4/ },
    { label: "fetch-depth: 0 (full history)", pattern: /fetch-depth:\s*0(?:\s|$)/ },
    { label: "actions/setup-node@v4", pattern: /actions\/setup-node@v4/ },
    { label: "Node 22", pattern: /node-version:\s*["']?22["']?/ },
    { label: "node dev/cdp-browser.js --check", pattern: /run:\s*node dev\/cdp-browser\.js\s+--check(?:\s|$)/ },
    { label: "shell: bash (pipefail: tee must not hide a red battery)", pattern: /shell:\s*bash(?:\s|$)/ },
    { label: "node dev/run-sabotage-all.js", pattern: /run:\s*node dev\/run-sabotage-all\.js/ }
  ], "sabotage-weekly.yml").concat(shardProblems(String(source || "").replace(/\r\n/g, "\n"), "run-sabotage-all.js", "sabotage-weekly.yml"));   /* #873: every battery no longer fits one job */
}
// hookGateNames — every dev/<tool>.js the pre-commit invokes, in the order it invokes them.
function hookGateNames(source) {
  var seen = {}, names = [], re = /dev\/([A-Za-z0-9_.-]+\.js)/g, m;
  while ((m = re.exec(String(source || "")))) { if (!seen[m[1]]) { seen[m[1]] = true; names.push(m[1]); } }
  return names;
}
// coverageProblems — the #G1 rule: no gate may be hook-only except by a listed, reasoned exemption.
function coverageProblems(workflow, hook) {
  var text = String(workflow || ""), problems = [];
  hookGateNames(hook).forEach(function (name) {
    if (HOOK_ONLY[name]) return;
    if (text.indexOf("dev/" + name) < 0)
      problems.push("engine-tests.yml never runs dev/" + name + ", which dev/pre-commit does — a gate the hook enforces and CI does not is enforced by nobody the moment the hook is bypassed (#G1). Add it to the workflow, or add a reasoned entry to HOOK_ONLY in check-enforcement.js.");
  });
  return problems;
}
// #481 G6 class (second instance): a real-browser suite that only a sabotage battery calls gates nothing — G6 pinned the three
// blueprint suites by hand, then the F4, F10 and G3 browser halves landed with the same gap. The list is DERIVED now: every
// dev/tests-*.js with a real require of the CDP driver must be a CI step, after the Chrome check. A mention is not a require.
var DRIVER_REQUIRE_RE = /require\(\s*["']\.\/cdp-browser\.js["']\s*\)/;
function browserSuiteNames(root) {
  var dir = path.join(root, "dev");
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(function (n) {
    return /^tests-.*\.js$/.test(n) && DRIVER_REQUIRE_RE.test(fs.readFileSync(path.join(dir, n), "utf8"));
  }).sort();
}
function browserSuiteProblems(workflow, names) {
  var text = String(workflow || ""), check = text.search(/run:\s*node dev\/cdp-browser\.js\s+--check(?:\s|$)/), problems = [];
  (names || []).forEach(function (n) {
    var at = text.search(new RegExp("run:\\s*node dev\\/" + n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?:\\s|$)"));
    if (at < 0) problems.push("engine-tests.yml never runs dev/" + n + ", a real-browser suite — one that only a sabotage battery calls gates nothing (#481 G6). Add it as a step after the Chrome check.");
    else if (check < 0 || at < check) problems.push("engine-tests.yml runs dev/" + n + " before the Chrome check — a missing Chrome must fail by name first (#481 G6).");
  });
  return problems;
}
function preCommitProblems(source) {
  return orderedProblems(String(source || ""), [
    { label: "check-hook-parity.js", pattern: /dev\/check-hook-parity\.js/ },
    /* the INVOCATION, not the name — the hook's own comment names the file, and a name-only pin passed with the call removed */
    { label: "check-identity.js (#481 G6: the identity tripwire, shared with CI)", pattern: /^node [^\n]*dev\/check-identity\.js"?\s*\|\|/m },
    { label: "lint-todo.js --git-aware --staged", pattern: /dev\/lint-todo\.js[^\n]*--git-aware\s+--staged/ },
    { label: "tests-todo-hygiene.js", pattern: /dev\/tests-todo-hygiene\.js/ },
    { label: "check-shell-markers.js", pattern: /dev\/check-shell-markers\.js/ },
    { label: "run-tests.js", pattern: /dev\/run-tests\.js/ }
  ], "dev/pre-commit");
}
function realProblems(root) {
  var workflow = fs.readFileSync(path.join(root, ".github", "workflows", "engine-tests.yml"), "utf8");
  var hook = fs.readFileSync(path.join(root, "dev", "pre-commit"), "utf8");
  var weeklyFile = path.join(root, ".github", "workflows", "sabotage-weekly.yml");   /* #481 G6 */
  var weekly = fs.existsSync(weeklyFile) ? weeklyProblems(fs.readFileSync(weeklyFile, "utf8")) : ["sabotage-weekly.yml is missing (#481 G6: the weekly mutation proof)"];
  var problems = workflowProblems(workflow).concat(sweepProblems(workflow)).concat(preCommitProblems(hook)).concat(coverageProblems(workflow, hook)).concat(weekly);
  return problems.concat(browserSuiteProblems(workflow, browserSuiteNames(root)));   /* #481 G6 class: derived from dev/ */
}

module.exports = { workflowProblems: workflowProblems, sweepProblems: sweepProblems, jobBlock: jobBlock, shardProblems: shardProblems, weeklyProblems: weeklyProblems, preCommitProblems: preCommitProblems, coverageProblems: coverageProblems, hookGateNames: hookGateNames, HOOK_ONLY: HOOK_ONLY, browserSuiteNames: browserSuiteNames, browserSuiteProblems: browserSuiteProblems, realProblems: realProblems };
