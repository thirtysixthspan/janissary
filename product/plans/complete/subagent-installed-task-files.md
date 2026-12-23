# Tell a subagent when it cannot open the files beside its task

**Complexity: 3/10** — 5 requirements, 7 test scenarios, ~9 added lines in 1 edited file (p=4.42)

## Goal

"A subagent that runs an installed task module is told where the module is but has no way to read any of its other files, because they lie outside its workspace." The run starts normally, is refused each part, and can report `completed` on instructions it never read. It can also follow a project file that happens to share a part's name. This fix makes the prompt state the limit and ask the subagent to name what it couldn't read, so the caller sees an incomplete result for what it is. The limit itself stays.

## Requirements

1. When the prompt names a task by its absolute path, it says that the subagent's file commands accept only workspace-relative paths, so it may be unable to open the other files that belong with the task ("an installed module's parts have no accepted spelling at all").
2. The same note says a project file that only shares a name with one of those files is not a substitute ("read a same-named file from the project instead").
3. The same note asks the subagent to name each instruction file it couldn't open in its final result, and not to report the work as complete without saying so ("Nothing at launch warns the caller").
4. An installed module still launches as a subagent task when the project has no copy.
5. The note appears, and is true, when a remote host sent no workspace-relative path, whether the task is installed there or lies in the run's clone.

## Design decisions

- **The prompt carries the note.** The subagent is the only party that learns which part it needed and was refused. A warning at launch could not say whether the task has other files at all.
- **An absent `workspaceTaskPath` triggers it.** That is the condition under which the path line falls back to an absolute path. See [Assumptions](#assumptions) 1.
- **The note says "may" about the other files.** An absent field also describes a remote host that never sent one, where the parts can be in the clone. The wording rests only on what holds in both cases: the path is absolute and the file commands refuse it. See [Assumptions](#assumptions) 2 and 3.
- **The note is its own paragraph before the path line.** The path line stays directly above the task text, and the task text and context stay verbatim.
- **Nothing copies, bundles, or opens the installed files.** An installed single-file task that sends its reader to another installed file has the same limit, and the note covers it too.

## Preserved behavior

1. The file commands must never accept an absolute path. Pinned by "refuses an absolute path as outside the workspace" in `src/file-read/policy.test.ts`.
2. The prompt for a task inside the workspace must never gain the note. Pinned by "names a task inside the workspace by its workspace-relative path" in `src/subagent/primer.test.ts`.
3. An inline assignment must never gain a path line or the note. Pinned by "places an inline assignment verbatim and only once, with no task path" in `src/subagent/primer.test.ts`.

## Assumptions

1. The resolver leaves the field out for a task outside the workspace: `src/agent/types.ts:18` "absent when it lies outside it".
2. A remote host may omit the field: `src/remote/frame/decode-agent.ts:12` `!optionalNonEmptyString(workspaceTaskPath)`.
3. The file commands refuse absolute paths: `src/file-read/policy.ts:62` `if (path.isAbsolute(requested)) return 'Outside the workspace'`.
4. The final result is all the caller receives: `src/subagent/primer.ts:29` "only the contents reach the caller".

## Existing functionality

1. The prompt builder, which already receives the field: `src/subagent/primer.ts:25` `export function subagentTaskPrompt(`.
2. The fallback to the installed tasks: `src/subagent/launch.ts:74` `installationDir: janissaryRoot()`.

## Implementation steps

1. **Add the note.** Everything lands in one commit. Build command: `$janissary/scripts/run.mjs check-diff`.
   - In `src/subagent/primer.ts`, add a constant holding the note, and have `subagentTaskPrompt` place it before the path line when a task file is named and `workspaceTaskPath` is absent.
   - State the limit and the note in the "Task prompt" section of `product/specs/subagent.md`.

   A prompt for an installed module then ends like this:

   ```text
   The task path below is absolute, and your file commands accept only paths relative to your workspace, so ...

   Task (/opt/janissary/ai/tasks/review/task.md):
   <task text>
   ```

## Tests

- `src/subagent/primer.test.ts`: the exact prompt for a task with only an absolute path includes the note before the path line (requirements 1, 2 and 3). The existing exact tests for a workspace task and an inline assignment show it is absent there.
- `src/subagent/integration.test.ts`: an installed module launches by its bare name from a project without a copy, its prompt carries the note, and a `file read` of its second file is refused (requirements 1 and 4).
- `src/subagent/remote.integration.test.ts`: the note is present when the remote host sent no relative path, and absent when it sent one (requirement 5).

## Out of scope

- Reading, copying, or bundling installed files for a subagent, and any change to the file policy or the workspace runner.
- Refusing installed tasks at launch.
- The path line shared with the ordinary agent prompt and the inline placeholder, which have their own backlog entries.
- Run titles and the stored `taskPath`, which `task-modules-2-title-module-runs.md` covers.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It must report no error.
2. In a scratch project with a `research` role and no `ai/tasks/` of its own, run `subagent --role research --task <an installed task>` and open the run's record. The prompt must show the note directly before `Task (<installation>/ai/tasks/...):`. A prompt with the absolute path and no note is a failure.
