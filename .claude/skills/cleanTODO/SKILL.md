---
name: cleanTODO
description: Cleans the TODO trackers. Moves every row already marked complete to the archive, then tests each row marked ready to test that a machine can test, and closes and archives the ones whose tests pass. Use when the user runs /cleanTODO, or asks to clean, tidy or archive the todo list. "/cleanTODO" covers both trackers; "/cleanTODO 905 907" covers the named rows; "--dry" reports and changes nothing. For partly done rows and splitting, use /todo_update instead.
---

# /cleanTODO: archive what is complete, test what is ready, archive what passes

**Why it exists (owner, 2026-12-26).** "Go through the todo file, archive any tasks marked
complete, and test any 'ready to test' issues you can, if they test successfully, archive them."

**How it differs from `/todo_update`.** This is the quick pass. It also archives rows that are
ALREADY ✅ and still sit in a tracker, which `/todo_update` does not look at. It does not touch a
◐ row and never splits a row: that is `/todo_update`'s job.

**The rules of `/todo_update` hold here unchanged.** Read
`.claude/skills/todo_update/SKILL.md` ▸ "What it never does" before the first row: never close
what only the owner can check, never fix or change a test, never change game code, never count a
check that cannot fail, never load an owner save into a signed-in browser, never spend past the
weekly allowance, never guess a verdict.

## Step 0: before any row

1. `git fetch origin` and `git status --short`. Another session's uncommitted work in `TODO.md`,
   `TODO_Atlas.md` or `DOC/TODO_ARCHIVE.md` means stop and say so.
2. Read the rows of `TODO.md` and `TODO_Atlas.md` (or only the numbers given). The STATUS is the
   row's LAST cell; the glyph is its first character. A ✅ anywhere else in a row (a title, a
   quoted heading) is not a status.
3. Run `node dev/run-tests.js` once. A red engine suite ends the run: report it, test nothing,
   close nothing. Rows already ✅ may still be archived.

## Step 1: archive the rows already marked complete

For every row whose status begins with ✅:

- **Check it is whole.** Read the status. If it still names something owed, not tested or
  waiting ("still owed", "remaining", "owner's look owed", "not verified"), it is not complete
  (owner rule 2026-09-02: a row with any unfinished work is never ✅). Leave it in place and list
  it in the report under "marked complete but owes something". Do not change its glyph.
- **Otherwise move it, byte-identical,** from the tracker to the end of the table in
  `DOC/TODO_ARCHIVE.md` that matches its section ("Feature backlog — completed rows", "Known
  issues — completed rows"; a `TODO_Atlas.md` row goes where the archive already keeps atlas
  rows, found by grepping a closed atlas row number). Not one character of the row changes.

One commit for all of them: the archive commit. Nothing else rides in it.

## Step 2: test the rows marked ready to test

For every row whose status begins with ◉, follow `/todo_update` steps 1 and 2: read the row into
claims, evidence named and what is owed; sort each into machine, browser, live or owner; run what
a machine can run.

- Machine: the suites and batteries the row names, else `dev/tests-<n>*.js` and
  `dev/sabotage-<n>*.js` by its number.
- Browser: `node dev/run-browser-suites.js --only <n>`, else a scratchpad script over
  `dev/cdp-browser.js` on a throwaway fixture, with a screenshot.
- Live: only where the row plainly owes a real-model run, a script for it exists, and the cost
  fits the weekly allowance. A run that would exceed it is not run: the row stays and says so.

Then decide:

- **Everything claimed is proven and nothing is owed to the owner** → close it (step 3).
- **Anything is still owed, unproven, failed or untestable here** → the row stays ◉, unchanged.
  A failed test adds one dated sentence naming the test. No split, no new row.

## Step 3: close and archive what passed

Two commits, in this order (the lint requires a row to reach the archive byte-identical):

1. **The verdict commit.** Change the glyph to ✅ and append one sentence: the date, the version
   (`APP_VERSION`), and the commands that passed. Nothing else in the row changes.
2. **The archive commit.** Move the row, unchanged, to the matching archive table.

Step 1's moves and step 3's moves may share ONE archive commit when the verdict commit comes
first.

Before each commit: `node dev/lint-todo.js --cap` and
`node dev/lint-todo.js --cap --tracker TODO_Atlas.md`.

## Step 4: commit and push

- Stage named files only: `git commit --only -F <message file> -- <paths>`. Never `git add -A`.
- Every commit is trackers, `DOC/` and `audits/` only. Anything else in the commit is a mistake:
  stop.
- Push when the run is done. Leave the working tree alone while the push runs.
- With `--dry`, do steps 0 to 2 and the report, and change nothing.

## Step 5: the report

One line per row, in this order:

1. **Archived, already complete:** number and title.
2. **Tested, passed, archived:** number, title, the check that proved it.
3. **Marked complete but owes something:** number and what it owes.
4. **Still ready to test, needs you:** number and the one thing only the owner can do.
5. **Still ready to test, test failed:** number, the test, the last line of its output.
6. **Still ready to test, no test or not run:** number and why (no test exists, over budget).
7. Counts: rows archived, rows left at ◉, money spent on live runs.

End with the "Action required" list and the version line, as every update does.
