# Re-anchor PR 2464's fifth verification step to the code that produces its result

**Complexity: 1/10** — no production code lines or files, 3 requirements, 0 test scenarios (p=2.56)

## Goal

Step 5 of pull request #2464's "How to verify" section has a tester delegate a child from a Claude tab launched with a model and expects the child to print `no-model`. Its Proof line cites the `withoutHarnessIdentity` call in `spawnPty` as what makes that happen. It doesn't. Janissary spawns every local harness, delegated children included, from the server's own `process.env` rather than the caller tab's environment, and `harnessSpawnEnv` adds no `JANISSARY_MODEL` for a launch that names no model. So the child prints `no-model` whether or not the stripping exists. A tester who follows the step would record the stripping as verified live, when no live step can fail without it. This fix edits only the pull request body: step 5's Proof names the code that actually produces its result, and the step says plainly that the live scenario doesn't exercise the stripping, which only its unit test pins.

## Requirements

1. Step 5's Proof line names `harnessSpawnEnv` in `src/harness/scratch-dir.ts` and `src/harness/scratch-dir.test.ts` "omits the model and effort when the launch names neither" as what produces the child's `no-model`. From the backlog entry: "In step 5, change the Proof line to `harnessSpawnEnv` in `src/harness/scratch-dir.ts` with `src/harness/scratch-dir.test.ts` 'omits the model and effort when the launch names neither'".
2. Step 5 says plainly that the live step does not cover the stripping of inherited copies in `spawnPty` in `src/pty.ts`, that the stripping comes into play only when the scratch instance itself starts from a shell that exports `JANISSARY_MODEL`, and that `src/pty.test.ts` "gives a harness launched without a model or effort neither of its parent's" pins it. From the backlog entry: "state that the stripping in `spawnPty` … is exercised only when the scratch instance itself starts from a shell that exports `JANISSARY_MODEL`; either add that precondition to the Setup so the step can fail without the stripping, or say plainly that the live step does not cover it."
3. Every other paragraph of the body, and the title, stay exactly as written. From the backlog entry: "Leave every other paragraph byte-for-byte."

## Design decisions

- Edit the pull request body only and change no code, test, spec, or playbook, as the backlog entry's proposal says ("Edit only the pull request body").
- Take the proposal's second option and say the live step doesn't cover the stripping, rather than adding an exported `JANISSARY_MODEL` to the Setup. A Setup precondition would also change what steps 1 through 3 depend on, and the proposal requires every paragraph other than step 5 to stay byte-for-byte (Requirement 3).
- Keep step 5's title, Do, and Expect lines unchanged. The scenario is still correct: the child doesn't see its caller's model, because the launch names none and the server builds the child's environment (Assumption 1, Assumption 2, Assumption 3).
- Leave the "Behavior examples" Proof paragraph's sentence citing `src/pty.test.ts` alone. That sentence attributes the stripping to its unit test, not to a live step, so it is accurate.

## Preserved behavior

None found

## Assumptions

1. Every local harness PTY's inherited environment is the server's own. `src/pty.ts:63` "const inheritedEnv = launch?.harness ? withoutHarnessIdentity(withoutMcpEnvironment(process.env)) : undefined;"
2. A local harness tab, delegated or not, gets its Janissary variables from `harnessSpawnEnv` as extra environment on top of that. `src/harness/tab-spawn.ts:151` "harnessSpawnEnv({" and `src/harness/tab-spawn.ts:168` "this.managers.pty.spawn(label, program, command, cwd, workspaceDir, offline, spawnEnv.env, { harness: true })".
3. `harnessSpawnEnv` sets `JANISSARY_MODEL` only when the launch names a model. `src/harness/scratch-dir.ts:27` "...(model !== undefined && { [HARNESS_ENV.model]: model })", pinned by `src/harness/scratch-dir.test.ts:222` "omits the model and effort when the launch names neither".
4. The stripping is pinned by its unit test, which sets the parent's identity on `process.env` directly. `src/pty.test.ts:351` "gives a harness launched without a model or effort neither of its parent's".
5. The current step 5 Proof line is "Proof: the `withoutHarnessIdentity` call in `spawnPty` in `src/pty.ts`; `src/pty.test.ts` \"gives a harness launched without a model or effort neither of its parent's\"."

## Existing functionality

1. `gh pr edit --body-file` with a body written to `./temp/pr-body.md`, as `ai/tasks/feature/work-pull-request-issue.md` Step 8 item 5 prescribes, replaces the body wholesale, so the revised body is built from the current one read with `gh pr view --json body`.

## Implementation steps

No repository file other than this plan and the branch backlog changes; build command: `$janissary/scripts/run.mjs check-diff`.

1. After the fix commit is pushed, read the current body with `gh pr view 2464 --json body`.
2. Replace step 5's Proof line with one naming `harnessSpawnEnv` in `src/harness/scratch-dir.ts` and `src/harness/scratch-dir.test.ts` "omits the model and effort when the launch names neither", followed by a sentence saying this live step doesn't exercise the stripping of inherited copies in `spawnPty` in `src/pty.ts`: Janissary builds the child's environment from its own, not the caller tab's, so the stripping matters only when the scratch instance itself starts from a shell that exports `JANISSARY_MODEL`, and `src/pty.test.ts` "gives a harness launched without a model or effort neither of its parent's" pins it.
3. Write the full body to `./temp/pr-body.md`, apply it with `gh pr edit 2464 --body-file ./temp/pr-body.md`, and diff the applied body against the original to confirm only step 5's Proof line changed.

## Tests

Description-only plan with no code changes: no automated tests apply. Verify by reading `spawnPty` in `src/pty.ts` and `finishSpawn` in `src/harness/tab-spawn.ts` against the applied step 5.

## Out of scope

- The other branch-backlog entries.
- Any code, test, spec, playbook, help, or documentation change.
- Adding a precondition to the "How to verify" Setup, or a new live step that exercises the stripping.
- Every other section of the description, including the "Behavior examples" Proof paragraph.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the PR body with `gh pr view 2464 --json body` and confirm that step 5's Proof names `harnessSpawnEnv` and its "omits the model and effort when the launch names neither" test, that it says the live step doesn't exercise the stripping in `spawnPty` and names `src/pty.test.ts` as what pins it, and that a diff against the original body shows no other changed line. A Proof that still credits `withoutHarnessIdentity` for the live result, or a diff touching any other line, shows the edit is incomplete.
