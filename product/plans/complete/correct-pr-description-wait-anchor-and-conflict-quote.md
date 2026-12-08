# docs(pr): correct the description's fractional-wait anchor and retry-conflict quote

**Complexity: 1/10** — description-only correction, 0 production lines and files, 3 requirements (p=2.56)

## Goal

Pull request 2438's description credits the fractional `waitMs` refusal to `waitForRunResult` in `src/harness/delegation/run-wait.ts`, but `validateHarnessArgs` in `src/harness/delegation/tool.ts` refuses it before any run lookup. It also quotes the launch retry conflict as the bare default message, while the reply appends the reason `The same requestId was used with different launch arguments.` A tester comparing exact text would file a false bug, and a reader tracing the refusal would open the wrong module. Correcting the anchor and the two quotes makes the description agree with the code.

## Requirements

1. How-to-verify step 8's code anchor names `validateHarnessArgs` in `src/harness/delegation/tool.ts`, with `isResultWaitMs` from `src/harness/delegation/run-wait.ts`, per the entry: "change step 8's anchor to `validateHarnessArgs` in `src/harness/delegation/tool.ts` (with `isResultWaitMs` from `src/harness/delegation/run-wait.ts`)".
2. Behavior example 2 quotes the full conflict reply `Harness launch request conflicts with an earlier request. The same requestId was used with different launch arguments.`, per the entry: "quote the full conflict text built in `src/harness/delegation/run-retry.ts`".
3. How-to-verify step 6 quotes the same full conflict reply, per the same Proposal sentence.

## Design decisions

- Quote the full reply text rather than saying it "begins with" the default message, because the Proposal allows either and the full text lets a tester compare exactly.
- Step 8's first expectation (the 30000 ms wait returns the current status) stays credited to `waitForRunResult`; only the fractional refusal moves to `validateHarnessArgs`, since `waitForRunResult` does perform the bounded wait.
- Only the three named passages change; every other paragraph and the title stay exactly as written, as `work-pull-request-issue.md` requires.
- The correction is applied with `gh pr edit --body-file` after the branch commit is pushed, and names no commit, file, or line counts.

## Preserved behavior

1. A changed launch under the same `requestId` keeps answering the default conflict message followed by its reason; a regression would drop or alter the reason the corrected description now quotes. Pinned by `refuses changed launch arguments under the same request id as request_conflict` in `src/mcp/handler.test.ts`. No code changes here, so it keeps passing.
2. A fractional `waitMs` keeps being refused at argument validation; a regression would let it reach the run lookup. Pinned by `refuses waitMs %s` in `src/mcp/handler.test.ts`. No code changes here, so it keeps passing.

## Assumptions

1. `src/harness/delegation/tool.ts:108` `if (args.waitMs !== undefined && !isResultWaitMs(args.waitMs as number)) return invalidArgs(HARNESS_ERROR.waitMs);` runs inside `validateHarnessArgs` before any action dispatch.
2. `src/harness/delegation/run-wait.ts:7` `export function isResultWaitMs(value: number): boolean` is the whole-number range check, and `:15` `export function waitForRunResult(` only performs the wait.
3. `src/harness/delegation/run-retry.ts:16` `const RETRY_CONFLICT_REASON = 'The same requestId was used with different launch arguments.';` is passed at `:50` `refusal('request_conflict', RETRY_CONFLICT_REASON)`.
4. `src/harness/delegation/refusals.ts:21` `request_conflict: 'Harness launch request conflicts with an earlier request.'` and `refusalText` joins message and reason with one space.

## Existing functionality

1. `refusalText` in `src/harness/delegation/refusals.ts` already builds the reply as `${value.message} ${value.reason}`; the corrected quotes reproduce its output.

## Implementation steps

1. After this plan and the backlog removal are committed and pushed, read the current body with `gh pr view <reference> --json body`, edit Behavior example 2, How-to-verify step 6, and How-to-verify step 8 as Requirements 1 to 3 state, write the full body to `./temp/pr-body.md`, and apply it with `gh pr edit <reference> --body-file ./temp/pr-body.md`. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Description-only change with no code changes; no tests are added. Verify by reading the updated body against `src/harness/delegation/tool.ts`, `run-retry.ts`, and `refusals.ts`.

## Out of scope

Any change to server or web code, specs, the pull request title, other description paragraphs, and anything under `documentation/user-documentation/` or `documentation/developer-documentation/`. The other entries in `product/backlog/pull-request.md` are untouched.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the pull request body: Behavior example 2 and How-to-verify step 6 must quote `Harness launch request conflicts with an earlier request. The same requestId was used with different launch arguments.`, and step 8 must credit the fractional refusal to `validateHarnessArgs` in `src/harness/delegation/tool.ts`. A bare default conflict quote or a fractional refusal still credited to `waitForRunResult` shows the edit is incomplete.
