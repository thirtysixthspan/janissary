# Convert the record-demo task into a task module that holds its demo-video scripts

**Complexity: 6/10** — ~130 added lines outside the moves, 8 files edited, 10 test scenarios (p=5.97)

## Goal

Make `record-demo-from-script` a task module and move the `demo-video` pipeline into it, so the task carries the support it needs. The issue asks to "bundle as much of the required support for the task in the module". Nothing else in the repository uses the pipeline, which today sits in `scripts/` among scripts that many tasks share.

## Requirements

1. The task is `ai/tasks/documentation/record-demo-from-script/task.md`, and no file remains at the old path ("convert record-demo-from-script.md to a task module").
2. The pipeline's entry script and all its parts live in the module, and none remain in `scripts/` ("move demo-video scripts into the module").
3. `task.md` gives the exact command for the pipeline, with the installed copy as the fallback, and says to stop and report when the script can't run ("updating the task as necessary").
4. The module's scripts import only Node built-ins and files in the module, as the task module guideline requires.
5. Every subcommand keeps its output, exit status, and files when run by its new command from any project directory.
6. `record --log` gives the driver the inspect helpers of the Janissary checkout being recorded. When the checkout has no `scripts/e2e/inspect.mjs`, it fails with one line naming that file, before opening a session and without writing a take.
7. The pipeline's tests run in `npm test`, and the diff check runs the server tests when a script under `ai/` changes.

## Design decisions

- **Keep the names.** The module holds `task.md`, `demo-video.mjs`, and `demo-video/`, so the internal imports and usage lines don't change.
- **The module owns its browser session.** `demo-video/session.mjs` holds the environment check, address reader, and session opener the pipeline needs. The `ready` and `contextOptions` options in `scripts/e2e/session.mjs` have no other caller, so they move rather than being copied. The small connection code that both need is repeated, because a module's script can't import from `scripts/`.
- **The inspect helpers come from the project.** They read the DOM of the Janissary UI, so the right copy is the one in the checkout being recorded. Copying them would let the two drift. See assumption 2.
- **Tests sit beside the module's scripts.** The scripts are code, and the ban on testing `ai/` is about instructions. The guideline is updated to say so.

## Preserved behavior

1. Subcommand output and exit codes must not change: `reports the record usage line for a missing name, a missing flag value, an extra argument and an unknown option`.
2. `record --url` must never hand the driver inspect helpers: `records the --url take with load readiness, an added viewport meta and only page, say and hold for the driver`.
3. The shared e2e session must keep its default viewport and tab strip wait: `opens with exactly the 1280x800 default viewport, the tabstrip wait and the domcontentloaded navigation`.
4. The diff check must still select nothing for files no check covers: `selects no checks for files no check covers`.

## Assumptions

1. Only the demo recorder passes the session options: `scripts/demo-video/recorder.mjs:104`, `contextOptions: { isMobile: true }`.
2. `--log` is the Janissary app form: `product/specs/demo-videos.md:77`, "records a Janissary app take".
3. The task picker lists a module as one row and doesn't descend into it: `src/tasks.ts`, "recursed into any subdirectory that isn't a task module".
4. An installed copy of `ai/` is readable in a sandboxed workspace: `ai/guidelines/shortcuts.md`, "only `$janissary/ai/` and `$janissary/scripts/` are readable".

## Existing functionality

1. The module rules: `ai/guidelines/task-modules.md`, "Running a module's script".
2. An existing module to follow: `ai/tasks/feature/review-pull-request/task.md`.
3. Diff check selection: `scripts/diff-checks.mjs`, `touchesScripts`.
4. The server test project's file list: `vitest.config.ts`, `'scripts/**/*.test.mjs'`.

## Implementation steps

1. Extend the `server` project in `vitest.config.ts` and the `scripts/` line-limit exemption in `eslint.config.mjs` to `.mjs` files under `ai/tasks/`. Make `selectChecks` pick the server tests for `.mjs` files under `ai/`. Run `$janissary/scripts/run.mjs check-diff`.
2. Move the task and the scripts with `git mv`. Add `demo-video/session.mjs`, point `recorder.mjs` and `repository.mjs` at it, load the inspect helpers from the project, and remove the two unused options from `scripts/e2e/session.mjs`. Update the tests to run the entry script directly. Run `$janissary/scripts/run.mjs check-diff`.
3. Update `task.md` for its new command, fallback, and stop rule. Update the demo video and testing specs, the testing and task module guidelines, and `AGENTS.md`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/diff-checks.test.mjs`: a module script selects the server tests, and a Markdown file under `ai/` selects none (requirement 7).
- `demo-video/session.test.mjs` in the module: the moved option tests, plus the environment and address cases for the module's copy (requirements 4 and 5).
- `demo-video/recorder.test.mjs`: a `--log` take gets the project's helpers, and a project without them fails before a session opens (requirement 6).
- `demo-video.test.mjs` and `demo-video/narration.test.mjs`: the existing command tests, run through the new command (requirements 2 and 5).
- Requirements 1 and 3 are checked by reading and by the agent lint.

## Out of scope

- Changing what any subcommand does beyond where the inspect helpers come from.
- Moving `scripts/e2e/`, which `e2e-driver` and several tasks share.
- Editing completed plans, which keep the old paths as a record.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then `npm run lint:agents`. From a scratch directory outside the checkout, run the entry script by absolute path with `check example`: it prints `demos/example/script.md: no such file` and exits 1. A module resolution error would mean an import still reaches outside the module. Search the repository for `record-demo-from-script.md` and `scripts/demo-video`: only completed plans may match.
