# Teach start-application.md to seed the scratch project before its scratch commit

**Complexity: 1/10** — documentation-only task edit, 0 production lines or files, 2 requirements and 2 reading checks (p=2.76)

Source plan: `./product/plans/complete/demo-videos-from-prose-script.md`. This is subplan 10 of 12; it depends on no earlier subplan (its only consumer, the build task in subplan 11, is sequenced after it). It changes one task document and no code.

## Goal

Let a caller of `ai/tasks/workspace/start-application.md` hand the started app a prepared project — seed instructions that populate the scratch working directory (which the caller may name) — before the first scratch commit is made and pushed, so workspaced tabs cloned from that scratch origin see the seed. Callers that pass neither new input must observe no change at all.

## Requirements

1. `ai/tasks/workspace/start-application.md` accepts an optional work directory name and seed instructions, applied after the scratch directories are created and before the first scratch commit is made and pushed to the bare origin, so workspaced tabs cloned from that origin see them. (source plan requirement 43)
2. `ai/tasks/workspace/start-application.md` does nothing new when neither is given. ("must do nothing when no seed is given")

## Design decisions

- The invocation paragraph keeps the scratch root as its existing named input and gains the work directory name and seed instructions as separate optional named inputs beside it — not as bare positional arguments after the scratch root — so a caller naming only a scratch root supplies neither new input. The work directory name is a single directory name under the scratch root for the working directory Step 2 already creates; it names no subdirectory inside that working directory and no path outside the scratch root.
- In Step 2 (`## Step 2 — Create the scratch state`), seeding joins after the home and working directories are created and before any scratch repository is initialized, committed or pushed: when seed instructions are given the agent applies them into the working directory (the named one, or the one today's step creates when no name is given), and when the caller will open workspaced tabs the seeded files are part of the first commit that is then pushed to the bare origin, because a clone holds only what the origin already has. Seeding is not gated on that workspaced-tabs condition — it still populates the working directory the app starts in when no repository is made — and committing there keeps the existing throwaway identity.
- Each new input works alone, and neither together changes nothing: a name without seed instructions only names the working directory, seed instructions without a name seed the default working directory (the shape subplan 11's build task passes), and with neither given every sentence of the task reads exactly as it does today, with no new step, prompt or check on the unseeded path (requirement 2, which subplan 12's verification reads back).
- Seed instructions are executed by the agent running the start task with the scratch working directory as its working directory and destination, writing only inside the scratch root; source files may be read from the paths the instructions name (for example the demo's files in the caller's workspace), but nothing is executed with the caller's checkout as its working directory and nothing is written there, and the agent's own shell `HOME` is not repurposed — so the caller decides what is copied and the isolation the task already establishes is untouched. Because the seeded working directory and the bare origin are both inside the scratch root, the stop task already clears them with the rest of the root and needs no change.
- A project whose own copy of the start task cannot take seed instructions is the caller's problem to detect: that sentence belongs to the build task (subplan 11), not here; this subplan changes the built-in task only.

## Preserved behavior

None found.

## Assumptions

1. The scratch repository and its bare origin live inside the scratch root: `ai/tasks/workspace/start-application.md:99` "The repository and its bare `origin` both belong to the scratch root, not to the project", and `:46` "`git init` the working directory, commit at least one file, `git init --bare` a sibling such as `<scratch root>/origin.git`, add that as `origin` … and push the commit to it".
2. A workspace clone sees only what the origin already has, so a seed that must reach workspaced tabs has to be in the commit before the push: `ai/tasks/workspace/start-application.md:46` "Commit before pushing, because the clone holds only what `origin` already has", and the same paragraph's "A caller that never opens a workspaced tab can skip this" makes that repository conditional while Step 2's directory creation at `:95` is not.
3. The stop task clears the whole scratch root, seeded working directory and origin included, so seeding inside the root needs no stop-task change: `ai/tasks/workspace/stop-application.md:3` "clear the scratch state it used", read with `ai/tasks/workspace/start-application.md:99` "the stop task clears both with the rest of the root".
4. A project's own copy of the start task wins over the built-in one, which is why detecting a copy that cannot take seed instructions belongs to the caller: `ai/tasks/workspace/start-application.md:7` "**Use the project's own copy of this task when it has one.**"
5. Task files under `ai/` are verified by reading them, with no automated tests over them: `ai/guidelines/testing-practices.md:7` "**Do not add automated test coverage of files in the repository's `ai/` tree.**"

## Existing functionality

1. `ai/tasks/workspace/start-application.md:5` "**Invocation.** An optional scratch root, a project-relative directory the caller names and owns" is the invocation paragraph that gains the two optional named inputs, keeping the scratch root named first exactly as existing callers supply it.
2. `ai/tasks/workspace/start-application.md:95` "Create a home directory and a working directory inside the scratch root, both project-relative and both created new" is where Step 2 creates the directory the seed populates, immediately before the repository paragraph.
3. `ai/tasks/workspace/start-application.md:99` "**If the caller will open workspaced tabs, make the working directory a git repository with a scratch `origin` before starting the app**" — read with the sequence at `:46` — is the step whose order the seeding joins: after directory creation, before the first commit is made, and before that commit is pushed to the bare origin.
4. Existing callers in `ai/tasks/**` name only the scratch root, each in prose as "with … as the scratch root", and none passes a further positional argument the new inputs could capture: `ai/tasks/feature/test-pull-request.md:143` "`./temp/test-pull-request/`", `ai/tasks/fix-a-bug.md:123` "`./temp/fix-a-bug/`", `ai/tasks/research/find-bugs.md:67` "`./temp/find-bugs/`", `ai/tasks/feature/remove-an-existing-feature.md:191` "`./temp/remove-an-existing-feature/`", `ai/tasks/feature/screen-shot-feature.md:64` "`./temp/pr-screenshots/`" (the task `ai/tasks/feature/update-pull-request.md:137` delegates screenshots to), and `ai/tasks/workspace/open-feature-pull-request.md:172` "`./temp/pr-screenshots/`". Every one of these needs the unchanged-with-neither guarantee, and naming the new inputs separately from the scratch root is what preserves it for all of them.
5. `ai/tasks/workspace/stop-application.md:69` "## Step 2 — Remove the scratch root" already removes the root the seed and the bare origin live in, so no stop-task text changes.

## Implementation steps

1. Edit only `ai/tasks/workspace/start-application.md`, in two places: the invocation paragraph gains the optional work directory name (a single directory name under the scratch root for the working directory Step 2 creates) and the optional seed instructions as named inputs beside the scratch root, and the Step 2 scratch-state step applies given seed instructions with the scratch working directory as working directory and destination — after the home and working directories are created, before the scratch repository is initialized and before the first commit is made and pushed to the bare origin, so seeded files ride in that first commit when workspaced tabs will be opened and still land in the working directory when none will — stating in the same breath that each input works alone and that with neither given the invocation and the step are unchanged. No other section of the file changes, and `ai/tasks/workspace/stop-application.md` does not change. Build command: `$janissary/scripts/run.mjs check-diff`.

This is a single documentation step and is green alone: no code or test references the new inputs, and every existing caller named in Existing functionality 4 supplies neither, so its invocation reads unchanged; only subplan 11 later passes seed instructions.

## UI design

1. **Task invocation surface.** The surface a caller operates is the invocation paragraph: the optional scratch root named first (existing), plus the optional work directory name and seed instructions this subplan adds as separately named inputs. A caller giving only a scratch root — every existing caller in Existing functionality 4 — gets exactly the task it gets today; a name alone renames the working directory Step 2 creates, and seed instructions alone seed the default working directory.

## Tests

- No automated tests: this is a documentation-only change to a task file, and `ai/guidelines/testing-practices.md:7` forbids automated coverage of the `ai/` tree ("**Do not add automated test coverage of files in the repository's `ai/` tree.**") while `:28` directs documentation-only plans to verify by reading. Verification is therefore by reading (below), as the source plan's Tests section states for task files.

## Out of scope

- The build task that passes seed instructions (subplan 11) and the first demo that first needs them (subplan 12).
- Changing any project's own copy of the start task, or detecting that such a copy cannot take seed instructions; the built-in task here is the one other projects inherit through `$janissary`. Detecting it and stopping the build is subplan 11's work.
- Changing `ai/tasks/workspace/stop-application.md`: the seeded working directory and bare origin are inside the scratch root it already clears (Assumption 3).

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Read `ai/tasks/workspace/start-application.md` twice. As a caller that passes no seed — including each scratch-root-only caller in Existing functionality 4 — every step should read as it did before this change (source Verification 7), and a name alone and seed instructions alone should each read as doing only what Design decisions state. As a seeding caller, the order must read unambiguously as: home and working directories created, seed applied in the scratch working directory, first commit (seeded files included) made with the throwaway identity, then pushed to the bare origin inside the scratch root which the stop task clears. The change is incomplete if an unseeded caller gains a new prompt, check or step, if seeding is written to run with the caller's checkout as its working directory or to write outside the scratch root, or if the seed can be read as landing after the commit or after the push.
