# Correct the harness delegation pull request description and pin the refused-launch retry rule

**Complexity: 1/10** — no production code, 8 requirements (mostly description text), 1 test scenario (p=3.38)

## Goal

The description of pull request 2438 leaves out three user-visible changes, cites a bare commit SHA as if it were a test case, lists five additional test cases (G1 to G5) with nothing a reviewer can check them against, and says cancelling the first run cancels "both descendants" when that run has one. A reviewer approving from it would not learn that the merge forces both ends of a remote attach to upgrade together. This fix rewrites the body only where those paragraphs are wrong and adds the one missing test the G4 anchor needs, so every claim in the description points at code or a test that proves it.

## Requirements

1. The description says `REMOTE_PROTOCOL_VERSION` in `src/remote/protocol.ts` moves from 52 to 53, so both hosts must run this release to attach. From the entry: "The description never mentions that the remote protocol moves from version 52 to 53".
2. The description says memory readiness is now marked and cleared on every tab sharing a store id. From the entry: "that memory readiness now follows a store across every tab sharing it".
3. The description says `npm run typecheck` also compiles `tsconfig.type-tests.json` for `src/harness/delegation/run.test-d.ts`. From the entry: "that typecheck now also compiles the delegation type tests".
4. The bare `a03ce857` line under Additional test cases is removed and not replaced with another SHA. From the entry: "Remove the bare `a03ce857` line under Additional test cases rather than replacing it with another SHA."
5. Each of G1 to G5 names the code and the test that proves it. From the entry: "its Additional test cases G1 to G5 name no code or test that proves them".
6. How to verify step 5's Expect says cancelling the first run cancels it and its grandchild. From the entry: "Change step 5's Expect to say cancelling the first run cancels it and its grandchild."
7. A test in `src/harness/delegation/run.test.ts` relaunches a refused OpenCode-effort launch with the same `requestId` and a changed command and expects `invalid_request`, not `request_conflict`. From the entry: "add one in `src/harness/delegation/run.test.ts` that relaunches with the same `requestId` and a changed command and expects `invalid_request`, not `request_conflict`".
8. Every other paragraph of the description and the title stay exactly as written.

## Design decisions

- Put the three omitted changes in one new paragraph at the end of What, after the paragraph about where the server-side pieces live, because they are consequences a reviewer needs before reading Design decisions (Requirements 1 to 3).
- Anchor G1 to G5 by appending a parenthesized code and test reference to each item, the same style Behavior examples already uses, so no item's wording changes (Requirement 5).
- Name symbols and test titles instead of line numbers, so the anchors survive later edits.
- Build the refused-launch test on a capabilities fake whose `variantsFor` returns `undefined`, the same state the real hosts are in today, so the test reproduces the G4 scenario rather than an unsupported-variant case that already has its own test (Requirement 7, [Assumption 3](#assumptions)).
- Add one sentence to the admission section of `product/specs/harness.md` saying a refused launch records no retry entry, because the new test pins that promise and the spec does not state it yet.
- Apply the description after the push, as the playbook requires, by writing the full body to `./temp/pr-body.md` and running `gh pr edit --body-file`.

## Preserved behavior

1. A changed launch under an already-recorded `requestId` keeps answering `request_conflict`; the new test must not change that path. Pinned by "refuses a retry whose arguments changed for the same session and request key" in `src/harness/delegation/run.test.ts`.
2. An OpenCode effort with no capabilities keeps being refused before any record or workspace request. Pinned by "refuses a model or OpenCode effort when the service has no capabilities" in `src/harness/delegation/run.test.ts`.

## Assumptions

1. `src/remote/protocol.ts:301` reads `export const REMOTE_PROTOCOL_VERSION = 53;`, and `origin/master` has `52`.
2. `package.json:47` runs `tsc --noEmit -p tsconfig.type-tests.json` inside `"typecheck"`, and that config includes `src/**/*.test-d.ts`.
3. `src/harness/delegation/admission.ts:133` reads `if (variants === undefined) return invalidLaunch(...cannot enumerate variants.)`, so a fake with no variant list reaches the same refusal as the real hosts.
4. `src/harness/delegation/run-service.ts:95` calls `admitLaunch` and returns its refusal before `this.retries.lookup` and `this.retries.record`, so a refused launch leaves no retry entry.
5. `src/controller/events.ts` and `src/controller/memory.ts` loop over every tab whose `memoryStoreId` matches, and `src/harness/tab-spawn.ts` seeds `memoryReady` from any existing tab on the same store.

## Existing functionality

1. `launchService` and `launchCapabilities` in `src/harness/delegation/run.test.ts:386` and `:1599` build a `RunService` with a capabilities fake; the new test reuses `launchService` with an override.
2. `admitLaunch` and `checkEffort` in `src/harness/delegation/admission.ts:119` hold the effort refusal the G4 anchor names.
3. `identityRefusal` and `HARNESS_ERROR` in `src/harness/delegation/tool.ts:145` and `:41`, `validateHarnessArgs` at `:104`, `TOOLS` in `src/mcp/tools.ts:106`, `RunLifecycle.cancelRun` in `src/harness/delegation/run-lifecycle.ts:55`, and `enqueuePrompt` in `src/harness/delegation/delivery.ts:105` are the G1 to G5 anchors.

## Implementation steps

First add the test to the "delegated model and effort selection" block in `src/harness/delegation/run.test.ts`. It launches `opencode` with a known model, an `effort`, and a `requestId` against capabilities that cannot enumerate variants, expects `invalid_request`, then relaunches with the same `requestId` and a different command and expects `invalid_request` again with no run listed. Build with `$janissary/scripts/run.mjs check-diff`.

Then add the retry-entry sentence to "Delegated launch admission and retries" in `product/specs/harness.md`. Build with `$janissary/scripts/run.mjs check-diff`.

Then remove the backlog entry, move this plan to `complete/`, commit, and push. After the push, rewrite the description: add the What paragraph for Requirements 1 to 3, delete the `a03ce857` line, append anchors to G1 to G5, and change step 5's Expect from "cancelling the first run cancels both descendants" to "cancelling the first run cancels it and its grandchild".

## Tests

1. `src/harness/delegation/run.test.ts`, "refuses a relaunch of a refused OpenCode effort as invalid_request, not a request conflict" (Requirement 7).
2. Requirements 1 to 6 and 8 are description text with no code; verify them by reading the published body and opening each anchor.

## Out of scope

- The second backlog entry, reconciling `product/plans/complete/harness-delegation.md` with the code.
- Any change to the PR title or to paragraphs the entry does not name.
- Code changes to admission or retry behavior; the test pins what the code already does.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then run `gh pr view 2438 --json body` and confirm the protocol, memory-readiness, and typecheck sentences are present, no bare SHA remains under Additional test cases, each G item names code and a test that exist under those names, and step 5 says "it and its grandchild". A G anchor that names a symbol or test title missing from the tree shows the edit is incomplete.
