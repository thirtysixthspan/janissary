# Report and stop on an invalid start-application work directory name

**Complexity: 1/10** — documentation-only task edit, 0 production lines or files, 2 requirements and 2 reading checks (p=2.76)

## Goal

Give the optional work directory name in `ai/tasks/workspace/start-application.md` the same defined handling every other invalid start condition in that playbook already gets — report it and stop, leaving the scratch root as it was found — so an agent is never left to improvise a nested, escaping, or default directory when the caller names something that is not a single directory name.

## Requirements

1. When the caller names a work directory that is not a single directory name — empty, `.` or `..`, absolute, or containing `/` such as `a/b` — the start task reports the name and that a single directory name under the scratch root is required, and stops before creating, seeding, or starting anything, leaving the scratch root as it was found, exactly as Step 0 stops for its other invalid start conditions. (Backlog entry: "A work directory name that is not a single directory name has no defined handling, although every other invalid start condition in the playbook reports and stops.")
2. A valid single directory name, and no name at all, behave exactly as they do today: a name alone only names the working directory Step 2 creates, seed instructions alone seed the default working directory, both together seed the named one, and with neither given the invocation and steps gain no new prompt, step, or check for the caller.

## Design decisions

- State the handling in the invocation paragraph, where the name is defined as a single directory name under the scratch root: a name that is empty, `.` or `..`, absolute, or containing `/` is not a single directory name, is reported, and stops the run.
- Add the validation to Step 0 as its last numbered check, beside the existing report-and-stop conditions there and before anything is created: Step 0 already runs before Step 1 decides how the app is served and before Step 2 creates the scratch state, so gating there means Step 2's creation and seeding paragraphs only ever receive a validated name or the default, and need no change of their own.
- A stop on this check creates nothing, seeds nothing — seed instructions given alongside an invalid name are not applied to the default working directory or anywhere else — and starts nothing, which is the leave-the-scratch-root-as-it-was-found outcome the run-autonomously paragraph already promises for every stop.
- Never normalize or repair an invalid name (taking a basename, stripping a slash, or resolving `.` and `..`): report-and-stop is the behavior every other invalid start condition gets, and inventing a directory the caller did not validly name is the improvisation this fix removes.
- Change no other section of the playbook and nothing in `stop-application.md`: this stop happens before the scratch root is created, so there is nothing for the stop task to clear, and the valid-name and no-name paths read exactly as they do today.

## Preserved behavior

None found

## Assumptions

1. A stop leaves the scratch root untouched: `ai/tasks/workspace/start-application.md:13` "A stop leaves the scratch root as it found it — nothing was started, so there is nothing to stop — and says so".
2. Step 0 is where invalid start conditions already report and stop before anything is built or created: `ai/tasks/workspace/start-application.md:76` "Report that and stop", `:77` "report that and stop", and `:78` "report the path and that the stop task has to clear it first".
3. An unrepairable condition met later in the playbook also stops without improvising a fix: `ai/tasks/workspace/start-application.md:93` "stop and report it; do not rewrite ignore rules".
4. The name to validate is the invocation's optional work directory name, already defined as one directory name: `ai/tasks/workspace/start-application.md:5` "an optional work directory name, a single directory name under the scratch root for the working directory Step 2 creates (it names no subdirectory inside that working directory and no path outside the scratch root)".
5. Files under `ai/` are verified by reading them, with no automated tests over them: `ai/guidelines/testing-practices.md:7` "**Do not add automated test coverage of files in the repository's `ai/` tree.**"

## Existing functionality

1. `ai/tasks/workspace/start-application.md:5` "**Invocation.** An optional scratch root" is the paragraph that defines the work directory name and gains the invalid-name sentence, keeping the scratch root named first exactly as existing callers supply it.
2. `ai/tasks/workspace/start-application.md:75` "## Step 0 — Check this app can be started, and stopped" heads the numbered pre-start checks at `:76`–`:78` that the new validation joins as the last item, in the same report-and-stop form.
3. `ai/tasks/workspace/start-application.md:95` "Create a home directory and a working directory inside the scratch root, both project-relative and both created new" and the seeding paragraph at `:97` are the creation and seeding Step 0 gates: after this fix they can only be reached with a validated single name or the default.
4. `ai/tasks/workspace/start-application.md:13` "A stop leaves the scratch root as it found it" is the existing sentence the new stop relies on for its leave-everything-as-found outcome, so the new check states only the report and the stop.

## Implementation steps

1. Edit only `ai/tasks/workspace/start-application.md`, in two places: the invocation paragraph states that a work directory name that is empty, `.` or `..`, absolute, or containing `/` is not a single directory name and is reported with the run stopping, and Step 0 gains a final numbered check confirming any given name is a single directory name — not empty, not `.` or `..`, not absolute, and containing no `/` — reporting the name and that a single directory name under the scratch root is required and stopping, creating, seeding, and starting nothing, when it is not. No other section of the file changes, `ai/tasks/workspace/stop-application.md` does not change, and no spec, help page, or documentation tree changes: no functional spec covers this invocation, the fix changes no command, flag, or key binding, and user and developer documentation is owned by `update-documentation.md`, not by a feature PR or plan. Build command: `$janissary/scripts/run.mjs check-diff`.

This is a single documentation step and is green alone: no code or test references the playbook's invocation validation, and every caller that names no work directory reads the new check as applying only to a given name.

## UI design

1. **Task invocation surface.** The surface a caller operates is the invocation paragraph: the optional scratch root named first (existing), plus the optional work directory name. A caller giving only a scratch root gets exactly the task it gets today; a caller giving a valid single name gets the renamed working directory as today; a caller giving an invalid name gets a report naming the name and the single-directory-name requirement, with the run stopped and nothing created, seeded, or started.

## Tests

- No automated tests: this is a documentation-only change to a task file, and `ai/guidelines/testing-practices.md:7` forbids automated coverage of the `ai/` tree ("**Do not add automated test coverage of files in the repository's `ai/` tree.**") while `:28` directs documentation-only plans to verify by reading. Verification is therefore by reading (below).
- Reading check for requirement 1: for each invalid form — empty, `.`, `..`, `a/b`, and an absolute name such as `/tmp/work` — the invocation paragraph and the new Step 0 check together must read as report-and-stop before creation, with nothing created, seeded (including no fallback seeding of the default directory when seed instructions accompany the invalid name), or started, and the scratch root left as found.
- Reading check for requirement 2: a valid single name such as `work` passes the new check and Step 2 still creates that directory and seeds it when seed instructions are given; with no name given the default working directory is used and the check asks the caller for nothing new; with neither given every step reads as it did before.

## Out of scope

- Normalizing, repairing, or accepting an invalid name in any form: a nested, absolute, `.` or `..` name is reported and stopped on, never turned into a directory under or outside the scratch root.
- Changing the scratch root's own validation, the existing Step 0 conditions, Step 2's creation or seeding order, or `ai/tasks/workspace/stop-application.md`.
- Any project's own copy of the start task: this change is to the built-in task other projects inherit, as subplan 10 settled.
- Specs, help pages, and the user and developer documentation trees: no spec covers the start invocation, no command, flag, or key binding changes, and neither documentation tree is edited by this fix.
- Every other pull-request backlog entry: this entry is the sole one recorded, and no other entry is touched.

## Verification

1. Run `npm --silent run check:diff -- --quiet`.
2. Read `ai/tasks/workspace/start-application.md` twice. As a caller giving an invalid name in any form listed in requirement 1, the invocation paragraph and Step 0 must read unambiguously as report-and-stop with nothing created, seeded, or started and the scratch root left as found. As a caller giving a valid single name, seed instructions alone, or neither input, every step must read as it did before this change apart from the given-name validation. The change is incomplete if an invalid name can still be read as creating a subdirectory, escaping the scratch root, or seeding a directory the caller did not validly name, or if a caller naming no work directory gains a new prompt, step, or check.
