# Keep delegated test-pull-request children on their own gated dependency install

**Complexity: 1/10** — no production code lines or files, 8 requirements, 0 test scenarios (p=3.13)

## Goal

The child setup in `ai/guidelines/harness-delegation.md` replaces any workspace preparation step a child's task has, executes `prepare-workspace.md` in full, and reruns its install Steps 2 and 3 on the checked-out branch. The complex-feature orchestrator launches `test-pull-request.md` as a harness child with that default setup, so the test child installs and rebuilds the tested branch's dependencies before, and outside, its own Step 2 preparation of `master` and Step 3 gated package update. `test-pull-request.md` Forbidden 6 prohibits exactly that, because its gate is what contains install-time code from a branch the tester did not write. The guideline's no-install carve-out covers only a task that forbids installing altogether, so the test task's partial rule is not recognized. Widening the carve-out to any task that forbids installing outside its own named preparation steps, keeping that task's own preparation steps intact, and telling the orchestrator to give the test child that setup closes the gap.

## Requirements

1. The guideline's no-install setup applies when the child's own task forbids installing anything outside its own named preparation steps, not only when it forbids installing altogether. From the backlog entry: "widen the no-install paragraph's condition from a task that forbids installing dependencies or running `prepare-workspace.md` to a task that forbids installing anything outside its own named preparation steps".
2. The guideline names `test-pull-request.md` Forbidden 6 beside `review-pull-request.md` Forbidden 8 as today's examples. From the backlog entry: "name `ai/tasks/feature/test-pull-request.md` Forbidden 6 beside `review-pull-request.md` Forbidden 8 as today's examples".
3. A child given the no-install setup runs only setup items 2 through 4 and then its own task's preparation steps unchanged. From the backlog entry: "State that such a child runs only items 2 through 4 and then its own task's preparation steps unchanged".
4. The setup's "in place of any workspace preparation step its task has" does not apply to a child given the no-install setup. From the backlog entry: "the sentence 'in place of any workspace preparation step its task has' must not apply to it".
5. For the test task, the guideline states that its Step 2 prepares `master` and its Step 3 installs only the audited difference. From the backlog entry: "so for the test task its Step 2 prepares `master` and its Step 3 installs only the audited difference".
6. `build-a-complex-feature.md` Step 9 "Test, repair, and update again" item 1 tells the orchestrator to give the test child the no-install setup in its `context`, linking to `../../guidelines/harness-delegation.md#tell-the-child-how-to-set-up`. From the backlog entry: "add the clause the review launches already carry, telling the orchestrator to give the test child that setup in its `context`".
7. `product/specs/pull-request-testing.md` gains at most one sentence saying a delegated test keeps its master-first, audited install. From the backlog entry: "add at most one sentence there saying a delegated test keeps it".
8. `test-pull-request.md` is unchanged. From the backlog entry: "Do not change `test-pull-request.md`."

## Design decisions

- Keep the "no-install setup" name and its `#tell-the-child-how-to-set-up` anchor, because four review launches in the feature playbooks already link to it by that name (Assumption 3). The name describes the setup, which installs nothing; any install the child then does belongs to its own task's gated steps.
- Qualify the section's opening sentence so "in place of any workspace preparation step its task has" applies only to the default setup, and state in the no-install paragraph that the setup does not stand in for the task's own preparation steps (Assumption 1).
- Keep the rule a condition on the child's own task rather than a list, naming review Forbidden 8 and test Forbidden 6 as today's examples, so the next task with such a rule is covered (Assumption 2).
- Reword the paragraph's closing security sentence so it no longer says the child never runs any step of `prepare-workspace.md`: the test task's own Step 2 runs that task's Steps 2 and 3 on `master`. The setup itself never installs, and nothing installs the child's branch outside the child task's own steps.
- Add one clause to the Step 9 test launch rather than restating the setup, matching the review launches, so the guideline stays the single owner of the setup (Assumption 3).
- Add one sentence to the end of the dependency paragraph of `product/specs/pull-request-testing.md` "Running the testing steps" (Assumption 5).

## Preserved behavior

None found

## Assumptions

1. The setup's opening sentence and install items: `ai/guidelines/harness-delegation.md:39` "in place of any workspace preparation step its task has", `ai/guidelines/harness-delegation.md:41` "Execute `ai/tasks/workspace/prepare-workspace.md` in full.", and `ai/guidelines/harness-delegation.md:45` "rerun Steps 2 and 3 of `prepare-workspace.md` on the checked-out branch".
2. The two task rules: `ai/tasks/feature/review-pull-request.md:38` "Do not run `npm install`, `npm rebuild`, or any part of `ai/tasks/workspace/prepare-workspace.md`." and `ai/tasks/feature/test-pull-request.md:34` "Installing anything outside Step 2's preparation of `master` and Step 3's gated package update, or letting a lifecycle script run."
3. The review launches already carry the clause, and the test launch does not: `ai/tasks/feature/build-a-complex-feature.md:130` "Give it the guideline's [no-install setup](../../guidelines/harness-delegation.md#tell-the-child-how-to-set-up) in its `context`" and `ai/tasks/feature/build-a-complex-feature.md:168` "Launch `ai/tasks/feature/test-pull-request.md` as a harness child on the PR branch at its current remote head SHA".
4. The test task prepares `master` itself and then checks out the branch: `ai/tasks/feature/test-pull-request.md` Step 2 items 2–4 "Run `git checkout master` and `git pull origin master`", "follow its Steps 2 and 3", "Run `gh pr checkout <number>`", and Step 3 item 4 "Run `npm install --ignore-scripts`" after the audit and `npm ci --dry-run --ignore-scripts`.
5. The spec already states the contract: `product/specs/pull-request-testing.md:7` "The workspace is first prepared on `master`, the primary branch, so its dependencies start out as `master`'s." and "What ends up installed is exactly the audited lockfile."

## Existing functionality

1. The no-install paragraph at `ai/guidelines/harness-delegation.md:47` ("**The no-install setup.**") already skips items 1 and 5 for review children; it is widened rather than duplicated.
2. The review launches' clause at `ai/tasks/feature/build-a-complex-feature.md:130` and `:157` is reused verbatim in form for the test launch.

## Implementation steps

1. In `ai/guidelines/harness-delegation.md` "Tell the child how to set up", qualify the opening sentence so the replacement of the task's preparation step applies to the default setup only, and rewrite the no-install paragraph: its condition becomes a child task that forbids installing anything outside its own named preparation steps, naming `review-pull-request.md` Forbidden 8 (no install at all) and `test-pull-request.md` Forbidden 6 (only its Step 2 preparation of `master` and Step 3 gated package update) as today's examples; such a child runs only items 2 through 4 and then follows its own task's steps unchanged, its own preparation steps included, so a test child's Step 2 prepares `master` and its Step 3 installs only the audited difference; the setup itself never runs `npm install`, `npm rebuild`, or any step of `prepare-workspace.md`, so nothing installs the branch's dependencies outside the task's own gated steps. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `ai/tasks/feature/build-a-complex-feature.md` Step 9 "Test, repair, and update again" item 1, add a clause giving the test child the guideline's no-install setup in its `context`, linking to the guideline section, so nothing installs the tested branch's dependencies before its own Step 3 gate. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/pull-request-testing.md` "Running the testing steps", add one sentence to the dependency paragraph: a test run a feature workflow delegates keeps the same order, installing nothing in its fresh workspace before its own preparation on `master` and its audited update. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes: the edits are to `ai/guidelines/harness-delegation.md`, `ai/tasks/feature/build-a-complex-feature.md`, and `product/specs/pull-request-testing.md`, and `ai/guidelines/testing-practices.md` forbids automated tests of `ai/` files. Verify by reading them.

## Out of scope

- Changing `test-pull-request.md` or `review-pull-request.md`.
- Changing the setup for repair, update, decomposition, plan-PR, conflict, or build children, whose tasks install through the default setup.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `ai/guidelines/harness-delegation.md` "Tell the child how to set up", `ai/tasks/feature/build-a-complex-feature.md` Step 9 "Test, repair, and update again" item 1 (and its repeat in item 4), and `ai/tasks/feature/test-pull-request.md` Steps 2 and 3 together. Confirm the test launch gives the no-install setup, that setup runs only items 2 through 4, and the test task's own Step 2 then prepares `master` before its Step 3 gate installs the audited difference, so no path runs `prepare-workspace.md` Steps 2 or 3 on the tested branch. The edit is incomplete if a test child can still reach `npm install` or `npm rebuild` on the branch before its own Step 3 gate, or if the guideline's opening sentence still tells a no-install child to skip its own task's preparation steps.
