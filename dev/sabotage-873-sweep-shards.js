// dev/sabotage-873-sweep-shards.js — proves the #873 guards guard: the sabotage sweep is dealt across parallel CI jobs, every
// battery in exactly one shard, a malformed shard refused, and the workflow pins hold the matrix and the deal together. Each
// clause plants one regression; the NAMED test of dev/tests-873-sweep-shards.js must then fail (each clause runs its own test:
// the group's `only:`). A mutation that changes no bytes is a hard failure.
//   node dev/sabotage-873-sweep-shards.js
var sabotage = require("./sabotage.js");
var SUITE = ["node", ["dev/tests-873-sweep-shards.js"]], P = "FAIL #873 ";
var rc = 0;

rc |= sabotage.prove({ file: "dev/battery-pool.js", command: SUITE, only: P, cases: [
  { label: "the deal hands every battery to the first shard (five jobs prove nothing, one runs out of time)",
    find: "return ordered.filter(function (f, k) { return k % n === i - 1; });",
    replace: "return i === 1 ? ordered.slice() : [];",
    mustFail: P + "deal: every battery lands in exactly one shard" },
  { label: "the deal overlaps (a battery runs in several shards)",
    find: "return ordered.filter(function (f, k) { return k % n === i - 1; });",
    replace: "return ordered.filter(function (f, k) { return k % n <= i - 1; });",
    mustFail: P + "deal: every battery lands in exactly one shard" },
  { label: "a malformed --shard is passed on as a commit range or a filter word",
    find: "if (!m || Number(m[1]) > Number(m[2])) throw new Error(",
    replace: "if (!m) { rest.push(argv[k]); continue; } if (Number(m[1]) > Number(m[2])) throw new Error(",
    mustFail: P + "shard refusal: a malformed --shard throws by name" },
  { label: "a shard past the count is accepted (a job that silently runs nothing)",
    find: "if (!m || Number(m[1]) > Number(m[2])) throw new Error(",
    replace: "if (!m) throw new Error(",
    mustFail: P + "shard refusal: a malformed --shard throws by name" },
  { label: "the deal is cut from name order, so the heavy batteries can share a shard",
    find: "return shard ? deal(slowestFirst(files, cwd), shard.i, shard.n) : files;",
    replace: "return shard ? deal(files.slice().sort(), shard.i, shard.n) : files;",
    mustFail: P + "real tree: six and eight shards partition every battery" }
] });

rc |= sabotage.prove({ file: "dev/run-sabotage-diff.js", command: SUITE, only: P, cases: [
  { label: "the range sweep ignores its shard (six jobs each run the whole range)",
    find: "due=pool.shardOf(due,ROOT,part.shard);",
    replace: "",
    mustFail: P + "diff runner: two shards of one range run every due battery" },
  { label: "the range sweep never reads the flag (a malformed shard is taken for a range)",
    find: "part=pool.shardFrom(args.rest);",
    replace: "part={shard:null,rest:args.rest.filter(function(a){return a.indexOf(\"--shard\")!==0;})};",
    mustFail: P + "diff runner: a shard with nothing dealt to it is green and says so" }
] });

rc |= sabotage.prove({ file: "dev/run-sabotage-all.js", command: SUITE, only: P, cases: [
  { label: "the weekly runner ignores its shard (eight jobs each run every battery)",
    find: "files=pool.shardOf(files,ROOT,part.shard);",
    replace: "",
    mustFail: P + "weekly runner: the shards of every battery run each one once" }
] });

rc |= sabotage.prove({ file: "dev/check-enforcement.js", command: SUITE, only: P, cases: [
  { label: "the matrix and the deal may disagree (a shard no job takes is never run, and every job is green)",
    find: "if (got !== want.join(\",\")) problems.push(",
    replace: "if (false) problems.push(",
    mustFail: P + "workflow: the sweep is a job of its own" },
  { label: "fail-fast: false is no longer required (one red shard cancels the others)",
    find: "if (!/\\n\\s*fail-fast:\\s*false(?:\\s|$)/.test(block)) problems.push(",
    replace: "if (false) problems.push(",
    mustFail: P + "workflow: the sweep is a job of its own" },
  { label: "the sweep may wait for the tests (a red test step hides it again)",
    find: "if (/(?:^|\\n)    needs:/.test(sweep)) problems.push(",
    replace: "if (false) problems.push(",
    mustFail: P + "workflow: the sweep is a job of its own" },
  { label: "the test job may run the whole range again (the four-hour cut)",
    find: "if (tests !== null && /run:\\s*node dev\\/run-sabotage-diff\\.js/.test(tests)) problems.push(",
    replace: "if (false) problems.push(",
    mustFail: P + "workflow: the sweep is a job of its own" },
  { label: "the verdict job need not run when a shard is red (a skipped check reads as nothing wrong)",
    find: "if (!/(?:^|\\n)    if:\\s*\\$\\{\\{\\s*always\\(\\)\\s*\\}\\}[ \\t]*(?:\\n|$)/.test(verdict)) problems.push(",
    replace: "if (false) problems.push(",
    mustFail: P + "workflow: one last job is red unless every shard finished green" },
  { label: "the verdict job need not check the shards' result",
    find: "if (!/test \"\\$\\{\\{\\s*needs\\.sweep\\.result\\s*\\}\\}\" = \"success\"/.test(verdict)) problems.push(",
    replace: "if (false) problems.push(",
    mustFail: P + "workflow: one last job is red unless every shard finished green" },
  { label: "the sweep pins are not part of the gate run-tests calls",
    find: "workflowProblems(workflow).concat(sweepProblems(workflow)).concat(",
    replace: "workflowProblems(workflow).concat(",
    mustFail: P + "workflow: one last job is red unless every shard finished green" },
  { label: "the weekly workflow's matrix is unpinned",
    find: ".concat(shardProblems(String(source || \"\").replace(/\\r\\n/g, \"\\n\"), \"run-sabotage-all.js\", \"sabotage-weekly.yml\"));",
    replace: ";",
    mustFail: P + "workflow: the weekly run of every battery is dealt across a matrix too" }
] });

/* a step removed from the test job must not be "found" in the sweep job, which repeats the checkout, Node and range steps */
rc |= sabotage.prove({ file: "dev/check-enforcement.js", command: ["node", ["dev/tests-481-g2-ci-range.js"]], cases: [
  { label: "the test job's pins are read over the whole workflow again",
    find: "return orderedProblems(tests === null ? text : tests, [",
    replace: "return orderedProblems(text, [",
    mustFail: "the workflow feeds ONE range" }
] });

rc |= sabotage.prove({ file: ".github/workflows/engine-tests.yml", command: SUITE, only: P, cases: [
  { label: "the matrix loses its sixth shard",
    find: "shard: [1, 2, 3, 4, 5, 6]",
    replace: "shard: [1, 2, 3, 4, 5]",
    mustFail: P + "workflow: the sweep is a job of its own" },
  { label: "the sweep waits for the test job",
    find: "  sweep:\n    runs-on: ubuntu-latest\n",
    replace: "  sweep:\n    needs: test\n    runs-on: ubuntu-latest\n",
    mustFail: P + "workflow: the sweep is a job of its own" },
  { label: "the verdict job is skipped when a shard fails",
    find: "    if: ${{ always() }}\n",
    replace: "",
    mustFail: P + "workflow: one last job is red unless every shard finished green" }
] });

rc |= sabotage.prove({ file: ".github/workflows/sabotage-weekly.yml", command: SUITE, only: P, cases: [
  { label: "the weekly matrix loses its eighth shard",
    find: "shard: [1, 2, 3, 4, 5, 6, 7, 8]",
    replace: "shard: [1, 2, 3, 4, 5, 6, 7]",
    mustFail: P + "workflow: the weekly run of every battery is dealt across a matrix too" }
] });

process.exit(rc);
