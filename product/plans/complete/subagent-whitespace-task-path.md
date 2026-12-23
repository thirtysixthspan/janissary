# Tell a subagent when whitespace in its task path keeps files from opening

**Complexity: 3/10** — 6 requirements, 5 test scenarios, ~13 added lines in 1 edited file (p=4.52)

## Goal

"A subagent whose project task module sits under a directory name containing a space is given a workspace-relative path that its file read command cannot parse, and it gets no note that the module's other files may not open." The subagent gets a usage line for each part it tries to read, and can still report `completed` with those instructions unread. This fix makes the prompt state the limit and ask the subagent to name what it couldn't open. The file commands keep their grammar.

## Requirements

1. When the workspace-relative task path contains whitespace, the prompt says that the subagent's commands for reading, listing, and searching files don't accept such a path, so the task's other files may not open ("it gets no note that the module's other files may not open").
2. The same note asks the subagent to name each instruction file it couldn't open in its final result, and not to report the work as complete without saying so ("the prompt also omits the request to report files that could not be opened").
3. The path line of such a task stays relative, and the note doesn't call the path absolute.
4. Any whitespace the file commands split on triggers the note, not only a space ("splits its arguments on whitespace with no quoting or escaping").
5. Whitespace that is only in the workspace's own location, and not in the relative path, triggers no note.
6. A task outside the workspace whose absolute path contains whitespace keeps the absolute-path note alone, unchanged.

## Design decisions

- **The note names the commands it is true of.** `file write`, `file edit`, and `file patch` take a JSON argument, so they accept a path with whitespace. The commands for reading, listing, and searching don't. See [Assumptions](#assumptions) 1 and 2.
- **The note says quoting and escaping don't help.** The parsers have neither, and trying them would waste the run's tool steps.
- **The test is `/\s/` on the relative path.** That is the character class the parsers split on.
- **The reason and the request become separate constants.** Each reason says why files may not open, and one shared request asks for the report. The absolute-path note joins to the same text as before. A later change can then ask for the report without giving a reason.
- **The note sits where the absolute-path note does,** as its own paragraph before the path line.

## Preserved behavior

1. A task outside the workspace must never have a changed note or path line. Pinned by "says the files beside a task named by its absolute path may not open, then names the path directly above the text" in `src/subagent/primer.test.ts`.
2. A workspace task whose path has no whitespace must never gain a note. Pinned by "names a task inside the workspace by its workspace-relative path" in `src/subagent/primer.test.ts`.
3. An inline assignment must never gain a path line or a note. Pinned by "places an inline assignment verbatim and only once, with no task path" in `src/subagent/primer.test.ts`.
4. `file read` must never start to accept a path containing a space. Pinned by "returns the usage line for a path containing a space" in `src/file-read/command.test.ts`.

## Assumptions

1. The read and list parsers split on whitespace: `src/file-read/command.ts:36`, `src/file-head-tail/command.ts:39`, and `src/file-list/command.ts:6` `input.trim().split(/\s+/)`. The stat, exists, and glob parsers do the same, and `src/file-grep/command.ts:73` reads its `--path` value with `const tokens = /\S+/g`.
2. Writes and edits take JSON: `src/file-write/command.ts:10` `file write {"path":"<path>","content":"<text>"}`.
3. The relative path is absent when the task lies outside the workspace: `src/agent/types.ts:18` "absent when it lies outside it".

## Existing functionality

1. The prompt builder and its conditional note: `src/subagent/primer.ts:29` `export function subagentTaskPrompt(`.
2. The absolute-path note, which already holds the reporting request: `src/subagent/primer.ts:23` `const ABSOLUTE_TASK_PATH_NOTE`.

## Implementation steps

1. **Add the note.** Everything lands in one commit. Build command: `$janissary/scripts/run.mjs check-diff`.
   - In `src/subagent/primer.ts`, split the existing note into its reason and the reporting request, add a reason for whitespace, and add a function that picks the reason for a task, if there is one. `subagentTaskPrompt` joins the picked reason and the request.
   - Correct the "Task prompt" section of `product/specs/subagent.md`.

   A prompt for such a module then ends like this:

   ```text
   The task path below contains whitespace, and your commands for reading, listing, and searching files do not accept a path that contains whitespace, ...

   Task (ai/tasks/code review/task.md):
   <task text>
   ```

## Tests

- `src/subagent/primer.test.ts`: the exact prompt for a relative path with a space in a directory name (requirements 1, 2 and 3).
- `src/subagent/primer.test.ts`: a relative path with a no-break space gets the same note (requirement 4). A check for a plain space alone would miss it.
- `src/subagent/primer.test.ts`: the exact prompt for a workspace whose own location contains a space has no note (requirement 5).
- `src/subagent/primer.test.ts`: the exact prompt for a task outside the workspace whose absolute path contains a space has the absolute-path note only (requirement 6).
- `src/subagent/integration.test.ts`: a module in a directory named with a space launches by its bare name with the note and the relative path line, and a `file read` of its second file returns the usage line (requirements 1 and 3).

## Out of scope

- Quoting or escaping in the file commands, and any change to the file policy or the workspace runner.
- The reporting request for tasks with no known reason, which has its own backlog entry.
- Run titles, which `task-modules-2-title-module-runs.md` covers.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It must report no error.
2. In a scratch project with a `research` role and a pushed `ai/tasks/code review/` holding `task.md` and `part.md`, run `subagent --role research --task "code review"` and open the run's record. The prompt must show the whitespace note directly before `Task (ai/tasks/code review/task.md):`. A missing note, or one that calls the path absolute, is a failure.
