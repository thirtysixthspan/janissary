# Read each task folder once when listing tasks

**Complexity: 2/10** — 3 requirements, 3 test scenarios, ~10 added lines in 1 file (p=3.88)

## Goal

"The task listing's directory walk now reads every ordinary task folder from disk twice, because classifying a folder as a module discards the entries that the recursive walk then reads again." The walk is synchronous and runs on the event loop that serves every tab. The two reads are also separate snapshots, so a `task.md` created between them lists the directory as a folder with its parts as separate tasks. Each folder must be read once, and classified from the same entries its rows are built from.

## Requirements

1. A folder that gains a `task.md` just after the walk reads it is listed as the folder it was when it was read, without the new file ("a folder is classified from one listing and its rows are built from another").
2. The strict search throws the filesystem's own error when a folder beneath `ai/tasks/` can't be read ("a directory that can't be read still throws, so the strict search reports it").
3. The tolerant listing shows no tasks from a source that has an unreadable folder, and still lists the other source ("the tolerant one lists nothing for that source").

## Design decisions

- **The walk reads each subdirectory once, when it classifies it, and passes those entries down.** The recursive call builds its rows from the entries it is given and never reads its own directory. See [Assumptions](#assumptions) 1 and 2.
- **`isTaskModule` takes entries, not a path,** so classifying a folder can't cause a read.
- **The caller reads the `ai/tasks/` root,** which stays unclassified because only subdirectories pass through the module check.
- **The regression test checks the rows and doesn't count reads.** It writes a `task.md` into a folder straight after that folder's first read. A second read would pick the file up and add a row, so the listed rows alone show whether the folder was read again.

## Preserved behavior

1. A module is one task row and nothing inside it is listed, and the walk must never descend into it. Pinned by "lists a directory holding task.md as one task named after the directory" in `src/tasks.test.ts`.
2. A `task.md` in the root is an ordinary task, and must never turn the whole tree into a module. Pinned by "keeps a task.md in the root as an ordinary task beside the others" in `src/tasks.test.ts`.
3. Only a regular file named exactly `task.md` makes a module, and a symlink must never make one. Pinned by "keeps a directory as a folder when its task.md is a symlink" in `src/tasks.test.ts`.
4. A nested folder's tasks come before its subfolders at the right depth, and must never lose that order. Pinned by "lists files before subdirectories inside a nested directory too" in `src/tasks.test.ts`.

## Assumptions

1. Classifying a folder reads it and keeps only a boolean: `src/tasks.ts:12` `return readdirSync(dir, { withFileTypes: true })`.
2. The recursive walk reads the same folder again: `src/tasks.ts:24` `const entries = readdirSync(dir, { withFileTypes: true })`.
3. The tolerant listing turns any error from the walk into an empty list for that source: `src/tasks.ts:66` `} catch {`.

## Existing functionality

1. The walk and the module check to change: `src/tasks.ts:23` `function walk(` and `src/tasks.ts:11` `function isTaskModule(`.
2. The strict and tolerant callers: `src/tasks.ts:52` `function listOne(`.
3. The way a test wraps one `node:fs` function and leaves the rest real: `src/memory/store.test.ts:35` `vi.mock('node:fs'`.

## Implementation steps

1. **Read each folder once.** Build command: `$janissary/scripts/run.mjs check-diff`.
   - In `src/tasks.ts`, change `isTaskModule` to take a directory's entries, and `walk` to take the entries of the directory it lists. `walk` reads each subdirectory while it classifies it and hands the entries to the recursive call. Both calls in `listOne` read the root.
   - Correct the comments above `isTaskModule` and `walk`, which say where a read happens.
   - In the “Listing” section of `product/specs/task-picker.md`, say that each refresh shows a directory as it was at one moment.

## Tests

In `src/tasks.test.ts`:

- A folder that gains a `task.md` straight after its first read is listed as a folder with only its original task (requirement 1). This fails on the old walk, which lists the new file as a row.
- With an unreadable folder in the project tree, the strict search throws `EACCES` (requirement 2), and the tolerant listing returns only the Janissary rows (requirement 3). It is skipped for root, which can read any folder.

## Out of scope

- The test of the module sort order, which is a separate backlog entry.
- How runs are titled, which `task-modules-2-title-module-runs.md` owns.
- The one-second listing cache in `src/state/listings.ts`.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It must report no error.
2. List this repository's own tasks through `listTasks` before and after the change. The two outputs must be identical. Any difference in rows, order, or depth is a failure.
