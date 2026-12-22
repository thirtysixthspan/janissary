# Repoint the drifted test anchors in the tts pull request description

**Complexity: 1/10** — no production lines or files, 4 requirements, 0 test scenarios (p=2.71)

## Goal

The How to verify section of pull request #2674 cites test lines that later test-tightening commits moved. Two anchors in step 4 now open on a closing brace and a blank line, and one anchor in step 6 opens inside a test body instead of on the test it names. Repointing them lets a reviewer confirm the remote-tab and local-executor claims from the description by opening the anchor, and leaves every other part of the description as its author wrote it.

## Requirements

1. How to verify step 4 cites the line of the test "runs runTts once against the root and tokens and answers an ok outcome" in `src/remote/filesystem/tts-operation.test.ts` for "runs `runTts` at the remote root", from the proposal "replace the `src/remote/filesystem/tts-operation.test.ts` anchor with the line of the test".
2. How to verify step 4 cites the line of the `it.each` titled "prints the remote text unchanged when speak resolves with ok %j" in `src/tts/tab-tts.test.ts` for "the tab prints the remote text unchanged", from the proposal "the `src/tts/tab-tts.test.ts` anchor with the line of the `it.each`".
3. Every other drifted `path:line` anchor in the body is repointed to the symbol or test it names at the pushed head, from the proposal "open every other `path:line` anchor in the body at that head and confirm it lands on the symbol or test it names, repointing any other that has drifted". The check finds one: How to verify step 6 cites `src/mcp/tts-executor.test.ts:86`, one line inside the test "runs locally against the caller tab workspace with tokens, fetch, and the request signal".
4. No claim, caption, or other text in the description changes, and the title is unchanged, from the proposal "changing no claim, caption, or other text".

## Design decisions

- Change only the line numbers of the three drifted anchors, because each anchor still names the right file and the claims around them stay true (see Assumptions 1–3).
- Leave anchors that land on the symbol, test, or `it.each` they name, even where the file changed after the anchors were written, because only drift is in scope.
- Build the revised body from the exact string `gh pr view --json body` returns, so the bytes outside the three anchors, including the trailing newlines, stay as stored (see Assumption 4).
- Apply the description edit after the plan commit is pushed, as the task's publication step requires.

## Preserved behavior

None found

## Assumptions

1. `src/remote/filesystem/tts-operation.test.ts:95` is `it('runs runTts once against the root and tokens and answers an ok outcome'`, and line 93 is the closing `});` of the "names no paths" test.
2. `src/tts/tab-tts.test.ts:137` is `it.each([true, false])('prints the remote text unchanged when speak resolves with ok %j'`, and line 136 is blank.
3. `src/mcp/tts-executor.test.ts:85` is `it('runs locally against the caller tab workspace with tokens, fetch, and the request signal'`; before commit `eda7f01ec` ("test(tts): tighten three tts tests whose assertions could not fail") that `it` was on line 86.
4. `ai/tasks/feature/work-pull-request-issue.md:25` limits description edits: "use `gh pr edit --body-file` only for description corrections named by the entry or the named work item".

## Existing functionality

1. `ai/tasks/feature/work-pull-request-issue.md:148` gives the description-correction procedure: read the body, write the full revised body to `./temp/pr-body.md`, and apply it with "gh pr edit <reference> --body-file ./temp/pr-body.md".
2. `product/plans/complete/remove-tts-pr-description-attribution.md` is the precedent description-only fix plan on this branch.

## Implementation steps

1. Read the live body with `gh pr view <PR URL> --json body` and write it to `./temp/pr-body.md` with `src/remote/filesystem/tts-operation.test.ts:93` changed to `:95`, `src/tts/tab-tts.test.ts:136` changed to `:137`, and `src/mcp/tts-executor.test.ts:86` changed to `:85`. Compare the two bodies to confirm those three numbers are the only difference. The build command is `$janissary/scripts/run.mjs check-diff`; no source file changes.
2. After the push, apply it with `gh pr edit <PR URL> --body-file ./temp/pr-body.md`.

## Tests

This is a documentation-only change to pull request text with no code changes, so it adds no tests. Verify it by reading the description back and opening each anchor.

## Out of scope

- The other entry in `product/backlog/pull-request.md`, which pins the ElevenLabs 300-second request deadline.
- The pull request title and every description claim, caption, and anchor that already lands on what it names.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then run `gh pr view <PR URL> --json body`, confirm it differs from the original only in the three line numbers, and open `src/remote/filesystem/tts-operation.test.ts:95`, `src/tts/tab-tts.test.ts:137`, and `src/mcp/tts-executor.test.ts:85` to confirm each lands on the test it names. A closing brace, blank line, or test-body line at any of them, or any other changed text, shows the edit is incomplete.
