# Fix the ten minor findings in the task module change

**Complexity: 3/10** — 10 small requirements across 2 production files, with ~6 added lines of code (p=4.82)

## Goal

Clear the last backlog entry of pull request #2717. The entry lists ten small faults in the task module change: a silent spot and a half-proved citation in the pull request description, a title rule that promises too much, a stale help note, two places that don't say how to name a task, a type that allows a contradiction, and four faults in the prompt tests. None of them breaks a run. Each one can mislead a reader, an agent, or a later change.

## Requirements

Numbers match the findings in the backlog entry.

1. The description says that the `subagent` usage text now shows `--task <task>`. From the entry: “only the description is silent”.
2. The test that step 14 of How to verify cites proves all of the step's expected result: the project module hides the built-in one, and the built-in folder keeps its other tasks. From the entry: “No test has a project module hide a built-in one in a folder that also holds other built-in tasks.”
3. The canonical plan and the ACP records spec say that a saved record is titled from the selector typed at launch, so an ordinary `task.md` selected by an absolute path beneath another `ai/tasks` directory can be titled after its folder. From the entry: “The saved record doesn't” keep the file name.
4. The last note of the subagent help page describes the recorded prompt the way the “Single-entry execution” section of the subagent spec does. From the entry: “the spec and the help page now disagree”.
5. The primer for ask and tell agents says that `"task"` takes a task file's name or a task module's directory name. From the entry: “Nothing in it says that a module goes by its directory name”.
6. The help pages of `subagent` and `agent` say that an ordinary task needs its `.md` ending and that a module goes by its directory name alone. From the entry: “no help text says so”.
7. A snapshot with `inlineTask: true` and a `workspaceTaskPath` doesn't compile. From the entry: “No type or test rejects a contradictory snapshot.”
8. Each long sentence of the subagent prompt is typed once in `src/subagent/primer.test.ts`, except the whitespace reason, which only one test uses. From the entry: “three tests type the reporting sentence out again”.
9. The remote test for a host that sends no relative path fails if the prompt gives the whitespace reason, and the one for a host that does send it fails if the prompt gives any reason. From the entry: “no test checks which reason a remote run gets”.
10. The two tests in `src/subagent/primer.test.ts` that repeat exact tests are gone. From the entry: they “miss *Each case adds something*”.

## Design decisions

- **The saved record's title doesn't change.** The case needs an absolute selector into a borrowed workspace beneath another `ai/tasks` directory, and a title is captured before the run has a workspace path. The documents are corrected instead.
- **`AgentSnapshot` becomes a union of a run with a task file and a run without one.** Each side forbids the other's field with an optional `never`, so no cast and no change to any code that builds or reads a snapshot is needed. The mark on the placeholders stays.
- **A type test pins the union,** in the same form as `src/harness/delegation/run.test-d.ts`.
- **The cited test in `src/tasks.test.ts` gains a second built-in task beside the shadowed module,** so step 14's one citation proves the whole step and the step's text stays as it is. A built-in folder that empties completely stays covered by “omits built-in directories when every task beneath them is shadowed”.
- **The prompt tests keep their own copies of the prompt text.** They must fail when the source text changes by accident, so they don't import it.
- **The primer names only the two bare forms.** It stays short, and an explicit path keeps working as before.

## Preserved behavior

1. A bare name must never find a file inside a module. Pinned by “does not find %s inside a module by its bare name” in `src/agent/task-resolution.test.ts`.
2. The snapshot a run is created with must keep `inlineTask` for a launch without a task, and never carry it for one with a task. Pinned by “marks the snapshot a %s run is created with as inline only when no task file is named” in `src/subagent/launch.test.ts`.
3. A saved record must keep the title captured at launch. Pinned by “copies caller name and original task selector before later renames and snapshot resolution” in `src/agent/manager.test.ts`.
4. A built-in folder must disappear when every task in it is hidden. Pinned by “omits built-in directories when every task beneath them is shadowed” in `src/tasks.test.ts`.

## Assumptions

1. A saved record's title comes from the selector: `src/acp-records/model.ts:11` `taskDisplayName(source.taskPath)`.
2. The live view uses the path in the workspace when it is known: `src/agent/run.ts:101` `this.snapshot.workspaceTaskPath ?? this.snapshot.taskPath`.
3. A bare name is compared with the whole row name, which keeps `.md` for an ordinary task: `src/agent/task-resolution.ts:71` `row.name === filename`.
4. “says the files beside a task named by its absolute path may not open, then names the path directly above the text” compares the whole prompt for the input that “teaches the final result delimiter contract” uses, and “orders the lead-in, reporting request, task text and context verbatim” compares a whole prompt with a context.
5. The reason in the prompt depends only on the path, and the context is appended unchanged, so the two whole-prompt comparisons cover the input of “does not repeat the command primer” too: `src/subagent/primer.ts:37` `subagentTaskPrompt(`.

## Existing functionality

1. `src/subagent/primer.test.ts` has `LEAD_IN` and `REPORT_REQUEST`, which the three tests can use.
2. `tsconfig.type-tests.json` typechecks every `src/**/*.test-d.ts` file as part of `npm run typecheck`.

## Implementation steps

1. **Make the snapshot a union** in `src/agent/types.ts` and pin it in the new `src/agent/types.test-d.ts`. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Say what the task value is** in `SUBAGENT_PRIMER` in `src/subagent/primer.ts`, in its test, and in the “Command primer” section of `product/specs/subagent.md`. Build command: `$janissary/scripts/run.mjs check-diff`.
3. **Work on the tests** listed below. Build command: `$janissary/scripts/run.mjs check-diff`.
4. **Correct the documents.** Update `help/subagent.md`, `help/agent.md`, requirement 15 of `product/plans/complete/task-modules.md`, and the “Titles and statuses” section of `product/specs/acp-records.md`. Build command: `$janissary/scripts/run.mjs check-diff`.
5. **Add the sentence to the description after the push.** Read the live body, add it to the paragraph about the two commands, and apply it with `gh pr edit --body-file`.

## Tests

- `src/agent/types.test-d.ts`: a snapshot with both the inline mark and a workspace path is a type error, while one with either alone compiles (requirement 7).
- `src/subagent/primer.test.ts`: the primer says what the task value is (requirement 5). The three tests use the shared constants (requirement 8), and the two repeated tests are removed (requirement 10).
- `src/subagent/remote.integration.test.ts`: the text directly before the reporting request is the end of the lead-in when the host sends a relative path, and the absolute-path reason when it sends none (requirement 9).
- `src/tasks.test.ts`: a project module hides the built-in module at the same path, and the built-in folder keeps its other task (requirement 2).

The description, the help pages, the spec, and the canonical plan are checked by reading.

## Out of scope

- Any change to how a name is looked up or how a run is titled.
- A mention of modules in `help/tasks.md`.
- Any change to the file policy, a path check, the script runner, the sandbox, or an agent permission file.
- Any edit under `documentation/`.
- The rest of the pull request description, its title, and its screenshots.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and expect no error.
2. Swap the two reasons in `src/subagent/primer.ts` for a moment. The remote test for a host that sends no relative path must fail.
3. Change `workspaceTaskPath?: never` to `workspaceTaskPath?: string` in `src/agent/types.ts` for a moment. `npm run typecheck` must report an unused `@ts-expect-error`.
4. Compare the live description with a copy taken before the edit. Only the one added sentence may differ.
