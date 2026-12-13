---
name: todo_update
description: Goes through the open TODO rows that are ready to test or partly done, tests what a machine can test, closes the rows whose tests pass, splits a partly finished row so its finished part is closed under a new number, and reports what it closed and what remains. Use when the user runs /todo_update, or asks to sweep, close out, tidy or update the todo list against the tests. "/todo_update" covers every eligible row; "/todo_update 710 712" covers the named rows; "--dry" reports and changes nothing.
---

# /todo_update: test the open rows, close what passes

**Why it exists.** Rows sit at ◉ (ready to test) for weeks because nobody runs their checks, and a
row with one small thing owed keeps all its finished work open. This skill runs the checks, closes
what they prove, and leaves each remaining row saying only what is still owed (owner, 2026-12-12).

**Owner rulings (2026-12-12, by chips):**

1. It closes rows by itself. It does not show a list and wait.
2. Evidence it may count: the repo's automated tests and batteries, the real page driven in a
   headless browser, and a paid run on a real model inside the $25 a week allowance.
3. It goes through rows marked ◉ or ◐ in `TODO.md` and `TODO_Atlas.md`. A row marked ○ is skipped.
4. A finished part stripped out of a row gets a new row number of its own and names its parent.

## What it never does

- Close something only the owner can check: the owner's look, ear, play, real phone or car, or a
  ruling. That part stays open and is listed under "needs you".
- Fix a failing test, or change a test or a frozen baseline so it passes. A failure is reported
  with its output and the row stays open. A finding becomes a note on the row, never a build.
- Change game code. Every commit this skill makes is trackers and audits only.
- Close a row on the strength of a check that cannot fail. Read the test: it must exercise the
  thing the row claims. Where the row names a battery, the battery is the proof the test bites.
- Load an owner save into a signed-in browser, or write to an owner save.
- Spend past the weekly allowance. A row whose live run would exceed it stays open and says so.
- Guess a verdict. Two readings of what a row claims means the row stays open with the question.

## Step 0: before any row

1. `git fetch origin` and `git status --short`. Another session's uncommitted work in a tracker
   file means stop and say so: the trackers are shared.
2. Collect the rows: every table row in `TODO.md` and `TODO_Atlas.md` whose status cell begins
   with ◉ or ◐ (or only the numbers given as arguments).
3. Find the next free row number: one more than the largest number in `TODO.md`,
   `TODO_Atlas.md` and `DOC/TODO_ARCHIVE.md` together, read after the fetch.
4. Run `node dev/run-tests.js` once. A red engine suite ends the run: report it and close nothing.

## Step 1: read one row into parts

For each row, write down (in the working notes, not in the repo):

- **Claims:** each separate thing the row says was built or fixed.
- **Evidence named:** the suites, batteries, scripts and audits the row cites.
- **Owed:** each thing the row says is not done, not tested, not verified, or waiting.

Then sort every claim and every owed item into one of four kinds:

| Kind | What it is | Can this skill settle it? |
|---|---|---|
| machine | a suite, a battery, a replay baseline, a doc check | yes |
| browser | something visible on the real page | yes, headless, on a throwaway fixture |
| live | the row asks for a run on a real model | yes, inside the allowance |
| owner | a look, a listen, play, a real device, a ruling | no |

## Step 2: test what can be tested

- **Machine.** Run what the row names. Where it names nothing, look for `dev/tests-<n>*.js` and
  `dev/sabotage-<n>*.js` by the row's number. Run a battery only when the row leans on it and it
  was not proven since the files it guards last changed (`git log` on those files).
- **Browser.** Prefer the row's own browser suite (`node dev/run-browser-suites.js --only <n>`).
  Where none exists, drive the page through `dev/cdp-browser.js` from a script in the scratchpad,
  on a fixture built by `dev/load-engine.js`, and keep a screenshot. For layout the screenshot is
  the evidence, not a measured number.
- **Live.** Only where a row plainly owes a real-model check and a script for it exists
  (`dev/live-*.js`, the `/playtest` harness). Default model `gemini-3.7-flash`. Every live run
  ends in a file under `audits/` that holds what was run, what came back and the verdict, and the
  row cites it. State the cost in the report.
- **No test exists** for a claim that a machine could check: the claim stays open with the reason
  "no test exists". Do not write the missing test as part of this run; name it in the report.

Record for each item: passed, failed (with the last lines of output), or not testable here.

## Step 3: decide the row

- **Everything claimed is proven and nothing is owed** → close the whole row (step 4).
- **Some claims are proven, and something is still owed or unproven** → split (step 5).
- **Nothing could be proven, or a test failed** → leave the row as it is. For a failure, add one
  dated sentence to the row naming the failing test.

## Step 4: close a whole row

Two commits, in this order, because the lint requires a row to reach the archive byte-identical:

1. **The verdict commit.** In the tracker, change the row's glyph to ✅ and append one verdict
   sentence: the date, the version (`APP_VERSION`), and the commands that passed. Nothing else
   in the row changes. Commit.
2. **The archive commit.** Move the row, unchanged, from the tracker to the matching section of
   `DOC/TODO_ARCHIVE.md`. Commit on its own.

Several rows may share each of the two commits in one run.

## Step 5: split a partly finished row

1. Give the finished part the next free number. Write it STRAIGHT INTO `DOC/TODO_ARCHIVE.md`, at
   the end of the table that matches its parent's section. It never sits in a tracker: a tracker
   row is capped at 6,144 bytes and the archive is not, and a row written straight into the
   archive is not a move, so the byte-identical rule does not apply to it (first run, 2026-12-12).
   The new row is the parent AS IT STOOD, whole: its title with "(split from #<parent>)" added,
   and a status that opens "✅ The finished part of #<parent>, closed <date>. What is still owed
   stays on #<parent>", then the parent's old status text unchanged, then the verdict sentence
   from step 4. Copying the parent whole is what guarantees nothing is lost.
2. Rewrite the parent in place so it holds only what remains: the first bold sentence of its
   title, a one-sentence TLDR, "Still owed: …", and "Finished part: #<new>". Keep the parent's
   glyph: ◉ when only testing or the owner's look is owed, ◐ when work is owed.
3. Both changes go in the verdict commit. There is no archive commit for a split.
4. A row is split at most once: a parent that already says "Finished part: #" is left alone
   until what it owes is done. Do not split a part that is one sentence long: note it in the
   report as "small finished part left in place".

Run `node dev/lint-todo.js --cap` and `node dev/lint-todo.js --cap --tracker TODO_Atlas.md`
before committing.

## Step 6: commit and push

- Stage named files only: `git add <file>` for a new file, then
  `git commit --only -F <message file> -- <paths>`. Never `git add -A`.
- These are documentation-only commits, so the pre-commit skips the engine suite. A commit that
  touches anything outside the trackers, `DOC/` and `audits/` is a mistake: stop.
- Push when the run is done. Leave the working tree alone while the push runs.
- With `--dry`, do steps 0 to 3 and the report, and change nothing.

## Step 7: the report

In the reply, in this order, one line per row:

1. **Closed:** number, title, and the check that proved it.
2. **Split:** parent number, the new number closed, and what the parent still owes.
3. **Remaining, needs you:** number and the one thing only the owner can do.
4. **Remaining, test failed:** number, the test, the last line of its output.
5. **Remaining, no test exists:** number and the test that would settle it.
6. **Remaining, over budget or not run:** number and why.
7. Counts: rows read, closed, split, left; money spent on live runs.

End with the "Action required" list and the version line, as every update does.
