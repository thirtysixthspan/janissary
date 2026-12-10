<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request






* Close the containment gap where the shared child setup makes a delegated behavioral test install the tested branch's dependencies before, and outside, the test task's own gated install.

Existing Issue: The guideline's default child setup replaces any workspace preparation step the child's task has and reruns `prepare-workspace.md` Steps 2 and 3 on the checked-out branch, so a `test-pull-request.md` child that the complex-feature orchestrator launches installs and rebuilds the tested branch's dependencies outside that task's Step 2 and Step 3, which its Forbidden 6 prohibits, while the guideline's no-install carve-out covers only a task that forbids installing altogether. Severity: 6/10

Existing Risk: 6/10 - A branch whose manifest changes without a matching lockfile gets packages installed that the lockfile audit never read, the three native packages' install scripts run at the branch's versions, and the testing spec's promise that a delegated test installs exactly the audited lockfile with no install script is broken; an install that rewrites `package-lock.json` also stops the test at its clean-tree check and blocks the orchestrator.

Proposal Risk: 2/10 - The test child keeps its own task's master-first, gated install; the remaining hazard is a future task with a partial install rule that the guideline's wording still fails to recognize, which would show up as a child reporting that its context contradicts its task.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2464 "keep delegated test-pull-request children on their own gated dependency install". In `ai/guidelines/harness-delegation.md` section "Tell the child how to set up", widen the no-install paragraph's condition from a task that forbids installing dependencies or running `prepare-workspace.md` to a task that forbids installing anything outside its own named preparation steps, and name `ai/tasks/feature/test-pull-request.md` Forbidden 6 beside `review-pull-request.md` Forbidden 8 as today's examples. State that such a child runs only items 2 through 4 and then its own task's preparation steps unchanged, so for the test task its Step 2 prepares `master` and its Step 3 installs only the audited difference; the sentence "in place of any workspace preparation step its task has" must not apply to it. In `ai/tasks/feature/build-a-complex-feature.md` Step 9's "Test, repair, and update again" item 1, add the clause the review launches already carry, telling the orchestrator to give the test child that setup in its `context` with a link to `../../guidelines/harness-delegation.md#tell-the-child-how-to-set-up`. `product/specs/pull-request-testing.md` already states the intended contract (prepared on `master` first, only the audited difference installed, no install script run), so add at most one sentence there saying a delegated test keeps it. Do not change `test-pull-request.md`. These are `ai/` and spec files with no automated tests per `ai/guidelines/testing-practices.md`; verify by reading the guideline, the Step 9 test launch, and `test-pull-request.md` Steps 2 and 3 together and confirming no path runs `prepare-workspace.md` Steps 2 or 3 on the tested branch. The edit is incomplete if a test child can still reach `npm install` or `npm rebuild` on the branch before its own Step 3 gate.


* Let delegated conflict resolution rewrite the pull request branch the way its task requires, and resynchronize the caller's checkout afterwards, instead of forbidding every child to force-push and then only fast-forwarding.

Existing Issue: The guideline tells every harness child it never force-pushes, while `resolve-conflicts.md`, which the complex-feature orchestrator now launches as a harness child, and the conflict subagent inside a delegated `update-pull-request.md` both rebase onto `master` and push through `pr-rebase`'s `--force-with-lease`, and both feature playbooks then resynchronize the caller's checkout only with `git pull --ff-only`, which fails once the remote branch has been rewritten. Severity: 6/10

Existing Risk: 6/10 - When `master` moves under a long feature, the conflict child either refuses to rebase and blocks the run, or rebases and leaves the caller unable to fast-forward, so the complex playbook's Step 10 check that the remote head matches local `HEAD` can never pass and the feature cannot finish without a human repairing the checkout.

Proposal Risk: 3/10 - The rewrite is confined to the task that already sanctions it and the caller resets only a clean checkout whose commits are all on the remote, but a reset after a rewrite could still discard a local commit the caller forgot to push if that precondition check is skipped.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2464 "allow sanctioned rebases by delegated children and resync the caller after a rewrite". In `ai/guidelines/harness-delegation.md` "Hand the work back", qualify the no-force-push sentence: a child never force-pushes except through a rewrite its own task sanctions, today `resolve-conflicts.md`'s `$janissary/scripts/run.mjs pr-rebase` with `--force-with-lease`, which `update-pull-request.md` Step 2 also reaches through its conflict subagent, and it reports the rewritten head as `Head SHA`. In the same guideline, add a short resynchronization rule, for example under "Judge the result": after a child that pushed, fast-forward with `git pull --ff-only origin <branch>`; when that fails because the remote was rewritten, confirm `git status --porcelain` is empty and that the caller has no commit missing from the remote, then run `git fetch origin <branch>` and `git reset --hard origin/<branch>`. Point the "Delegate each work step to a harness child" paragraph and every later "fast-forward your checkout" instruction in `ai/tasks/feature/build-a-complex-feature.md`, and the Step 8 introduction and Step 9 closing paragraph of `ai/tasks/feature/build-a-feature.md`, at that rule instead of restating `--ff-only` alone. Do not change `resolve-conflicts.md`, `update-pull-request.md`, or `scripts/pr-rebase.sh`. These are `ai/` files with no automated tests; verify by reading the guideline beside `resolve-conflicts.md`'s Allowed list and Forbidden 5 and confirming a delegated conflict resolution can rebase, push with lease, and leave the caller synchronized. The edit is incomplete if any child launch context still forbids the lease-guarded push its task requires, or if a fast-forward instruction has no path for a rewritten branch.


* Bring the complex-feature orchestrator's own dependencies up to the pull request branch's before it runs the local check gate, now that subplans install their dependencies in their own clones.

Existing Issue: The orchestrator installs dependencies once, from `master`, in Step 0 and afterwards only fast-forwards its checkout as children push, so when a subplan changes `package.json` or `package-lock.json` the Step 10 `pr-check-gate` runs the branch's code against `master`'s `node_modules`, where the builder subagents that used to share its tree would already have installed the change. Severity: 5/10

Existing Risk: 5/10 - A feature that adds or upgrades a package fails the orchestrator's local gate with missing or mismatched modules, the orchestrator then launches `fix-build.md` children that find nothing wrong in their correctly installed clones, and after three recovery sequences the feature is reported blocked.

Proposal Risk: 2/10 - The orchestrator reinstalls only when the branch's manifest or lockfile differs from what it installed, through the same audited preparation it already runs, so the remaining hazard is an install that rewrites the lockfile, which its clean-tree check catches.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2464 "reinstall the orchestrator's dependencies before its local check gate when the branch changed them". In `ai/tasks/feature/build-a-complex-feature.md` Step 0 item 5, record the commit SHA the workspace was prepared at. In Step 10 "Repair conflicts and failing checks" item 3, before running `$janissary/scripts/run.mjs pr-check-gate --quiet`, run `git diff --quiet <prepared SHA> HEAD -- package.json package-lock.json`; when it reports a difference, rerun Steps 2 and 3 of `ai/tasks/workspace/prepare-workspace.md` on the checked-out PR branch, its lockfile audit included, then confirm the tree is still clean, restoring `package-lock.json` and stopping as blocked if the install rewrote it. Record the PR head as the new prepared SHA so a later recovery pass compares against it. Leave `ai/tasks/feature/build-a-feature.md` alone, since a standalone builder installs in its own workspace as it implements. This is an `ai/` file with no automated tests; verify by reading Step 0 item 5 and Step 10 item 3 together and confirming a branch that changes the lockfile is reinstalled before the gate and one that does not is left alone.


* Correct the pull request description's statement that workspace preparation is the only Janissary task the orchestrator still runs itself, when the feature-map seeder now runs inline too.

Existing Issue: The description's "What" section says each step that runs another Janissary task is a harness launch and names only `prepare-workspace.md` as the task the orchestrator still runs itself, while the branch's playbook and guideline also keep `create-a-feature-map.md` inline, under a general exception for tasks that act on the caller's own workspace that the description's list of guideline rules never mentions. Severity: 3/10

Existing Risk: 3/10 - A reviewer or later editor reading the description treats the inline seeder as an oversight and moves it into a harness child, which would record the child's throwaway clone into the feature map every later delegate trusts.

Proposal Risk: 1/10 - The description states both exceptions and their shared reason; only later wording can drift from the playbook again.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2464 "name the inline feature-map seeder in the description beside workspace preparation". Edit only the pull request body: read it with `gh pr view 2464 --json body`, write the full revised body to `./temp/pr-body.md`, and apply it with `gh pr edit 2464 --body-file ./temp/pr-body.md`. Replace the "What" sentence "The orchestrator still runs `prepare-workspace.md` itself, because that task prepares its own workspace." with one naming both `prepare-workspace.md` and `create-a-feature-map.md`, which the orchestrator runs itself because both act on its own checkout, and add the exception for a task whose purpose is the caller's own workspace to the second paragraph's list of what the guideline covers. Take the facts from `ai/guidelines/harness-delegation.md` "Choose the delegate" and `ai/tasks/feature/build-a-complex-feature.md` Step 0 items 5 and 6. Change no code, test, spec, or playbook. Verify by diffing the applied body against the original and confirming only those two sentences changed.


* Correct the pull request description's fifth verification step, whose proof names the inherited-variable stripping that the scenario it describes never exercises.

Existing Issue: How-to-verify step 5 says it shows that a delegated child does not inherit its caller's model and cites the `withoutHarnessIdentity` call in `spawnPty` as proof, but Janissary spawns the child from its own server environment rather than the caller tab's, so the child prints `no-model` because `harnessSpawnEnv` adds no model for a launch that names none, and the step passes just the same with the stripping removed. Severity: 3/10

Existing Risk: 3/10 - A tester records the stripping as verified live when no live step can fail without it, so a regression that leaks an inherited `JANISSARY_MODEL` into a harness launched by a Janissary started from inside another harness tab ships with a green verification.

Proposal Risk: 1/10 - The step and its proof agree, and the stripping stays pinned by its unit test; a live check of it still depends on the tester running the stated precondition.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2464 "re-anchor verification step 5 to the code that actually produces its result". Edit only the pull request body through `gh pr view 2464 --json body`, `./temp/pr-body.md`, and `gh pr edit 2464 --body-file ./temp/pr-body.md`. In step 5, change the Proof line to `harnessSpawnEnv` in `src/harness/scratch-dir.ts` with `src/harness/scratch-dir.test.ts` "omits the model and effort when the launch names neither", and state that the stripping in `spawnPty` in `src/pty.ts`, pinned by `src/pty.test.ts` "gives a harness launched without a model or effort neither of its parent's", is exercised only when the scratch instance itself starts from a shell that exports `JANISSARY_MODEL`; either add that precondition to the Setup so the step can fail without the stripping, or say plainly that the live step does not cover it. Leave every other paragraph byte-for-byte. Verify by reading `spawnPty` and `finishSpawn` in `src/harness/tab-spawn.ts` and confirming the child's environment is built from the server's own `process.env`, then diffing the applied body against the original.


* Update the agent-guidance spec's statement that the complex-feature workflow hands its memory store to every subagent, now that its delegates are harness children that also receive the store as their launch's memory.

Existing Issue: The complex-feature paragraph of the agent-guidance spec, which this pull request edits, still says the workflow gives the store identifier "explicitly to every subagent", while the workflow now passes it to harness children as the launch's `memoryId` and in their context, and keeps native subagents only for read-only work. Severity: 2/10

Existing Risk: 2/10 - A reader of the spec, or a later playbook edit checked against it, assumes the store travels only through subagent context and drops the `memoryId` field, leaving a child on a fresh store instead of the shared one.

Proposal Risk: 1/10 - The spec names both channels, so only a later rewording can let it drift again.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2464 "describe the complex-feature memory handoff to harness children in the agent-guidance spec". In `product/specs/agent-guidance.md`, rewrite the sentence "The complex-feature workflow reads the harness's store identifier before delegating and gives it explicitly to every subagent when available." so it says the workflow gives the identifier to every delegate when available, as a harness child's launch memory and in its context, matching `ai/tasks/feature/build-a-complex-feature.md` "Share memory with every child" and `ai/guidelines/harness-delegation.md` "Launch fields". Keep the rest of the paragraph unchanged. This is a spec-only change with no automated tests; verify by reading the spec paragraph against those two sections.


* Remove the variant-list remnants left behind when this pull request deleted `LaunchCapabilities.variantsFor`.

Existing Issue: The doc comment on the run service's `capabilities` option still says a launch naming "an effort that needs the variant list" is refused without capabilities, and the admission tests' model catalog still carries per-model variant arrays that nothing reads now that `isKnownModel` only checks the key. Severity: 2/10

Existing Risk: 2/10 - A later change to admission trusts the stale comment or the dead test data and reintroduces a variant check, or a reader concludes that OpenCode effort admission still depends on capabilities.

Proposal Risk: 1/10 - The comment and the test data match the code and nothing behavioral changes, so only a later edit can make them disagree again.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2464 "drop the stale variant-list comment and test data". In `src/harness/delegation/run-service.ts`, rewrite the doc comment on the `capabilities` option so it says a launch that names a model is refused without them, matching the `admitLaunch` comment in `src/harness/delegation/admission.ts`, with no mention of an effort or a variant list. In `src/harness/delegation/run.test.ts`, turn the `CATALOG` record that `launchCapabilities()` reads into a set of known `harness:model` keys with no variant arrays, and update its `isKnownModel` to read that set. No behavior changes; the existing "launch admission" and "delegated model and effort selection" cases must keep passing unchanged. Verify with `npm --silent run check:diff -- --quiet`.


* Share one helper for including the model and effort only when given, instead of the copies this pull request adds across the spawn path.

Existing Issue: The diff adds two identical functions, `modelAndEffort` in the local tab spawn and `decodedModelAndEffort` in the spawn-frame decoder, and writes the same pair of conditional spreads inline twice more, in the remote PTY session and in the far run host's delegated-child frame. Severity: 2/10

Existing Risk: 3/10 - The next field added beside the model and effort, or a change to how an empty value is treated, lands in one copy and not the others, so the near and far sides quietly disagree about which launches carry a model.

Proposal Risk: 1/10 - One shared helper defines the shape; the remaining hazard is a new caller that bypasses it, which a reviewer sees as a fresh inline spread.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2464 "share one optional model-and-effort helper". Export a single helper, for example `optionalModelAndEffort(model, effort)` returning `{ model?: string; effort?: string }` with each key present only when defined, from the dependency-free `src/harness/identity-env.ts`, so the PTY and frame layers can import it without the spawn environment's browser machinery. Replace `modelAndEffort` in `src/harness/tab-spawn.ts`, `decodedModelAndEffort` in `src/remote/frame/decode-lifecycle.ts`, and the inline model and effort spreads in `createRemotePtySession` in `src/remote/pty-session.ts` and in the spawn frame built by `RemoteRunLaunch` in `src/remote/serve-delegation-launch.ts` with calls to it, importing it directly per `ai/guidelines/imports-and-barrel-files.md`. Behavior is unchanged and stays covered by `src/harness/tab-spawn.test.ts` "HarnessTabSpawn harness identity", `src/remote/protocol.test.ts` "decodes a spawn frame without a model or effort with neither key", `src/remote/pty-session.test.ts` "sends no model or effort on the spawn frame when neither is given", and `src/remote/serve-processes.test.ts` "puts a delegated child's model and effort on its spawn frame". Verify with `npm --silent run check:diff -- --quiet`.


* Make the far-side OpenCode effort test wait for session selection to finish before asserting the run kept going, instead of sleeping twenty real milliseconds.

Existing Issue: The serve-processes test that admits a far-side OpenCode launch with a model and effort checks that the run's status is not `failed` after a fixed 20 ms real-time `setTimeout`, so it passes whether or not session selection has run yet, and would still pass on a fast machine if the far host refused an effort the model lists no variant for. Severity: 2/10

Existing Risk: 3/10 - A regression that brings the variant refusal back on the far host alone can pass this test before selection settles, leaving the far-side half of the plan's requirement that a started OpenCode child keeps running unpinned.

Proposal Risk: 1/10 - The assertion waits on a positive signal that selection completed and checks a non-terminal status, so it fails deterministically on a refusal; the remaining risk is the signal itself changing with the OpenCode API fake.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2464 "wait for far-side OpenCode selection before asserting the run kept running". In `src/remote/serve-processes.test.ts`, test "admits and spawns a delegated OpenCode child with a model and effort, naming the effort as its variant", record the calls the injected `OpenCodeApiRunner` fake receives and replace `await new Promise((resolve) => { setTimeout(resolve, 20); })` with a `vi.waitFor` on the `session.get` read-back having been called, then assert from the far host's `harness` `status` action that the run's `status` is a non-terminal one such as `running`, rather than only that the result does not contain `failed`. Keep the existing command assertions. Confirm the strengthened test fails when the removed `variants.includes(effort)` refusal is temporarily restored in `selectOpenCodeSession` in `src/harness/delegation/opencode-session.ts`, then restore it. Verify with `npm --silent run check:diff -- --quiet`.
