# Share the caller-question wait between the local and far-side adapters

**Complexity: 4/10** — ~45 added production lines across 2 files with 6 requirements and 8 test scenarios (p=5.09)

## Goal

The local caller-question adapter in `src/harness/delegation/caller-question.ts` and the far-side one in `src/remote/serve-delegation.ts` each carry their own copy of the same wait: hold the child's question on the run, create the answer promise, deliver the prompt, guard an abort that lands during delivery, install and remove the abort listener, and clear the pending question on abort. The copies have already drifted, and any change to the question lifecycle has to be made twice. Extract the common wait into one exported helper in `caller-question.ts` and leave each adapter responsible only for how it delivers the prompt and formats the result. Behavior must stay identical.

## Requirements

1. `src/harness/delegation/caller-question.ts` exports one wait helper that owns the caller-question lifecycle: it resolves the asking child's run from the run service (an absent asker is the same no-run case), checks for an already-aborted signal, creates the answer promise with `Promise.withResolvers`, holds the question with `beginClarification`, maps a question that could not be held to cancelled, ended, or unreachable, builds the structured prompt, delivers it through an adapter callback, guards an abort that arrives after delivery, installs the abort listener, and removes it in a finally.
2. The helper releases the pending question before its wait resolves on every path: a matching answer, an abort before or during delivery, failed delivery, child exit, or terminal settlement. A late answer stays refused.
3. The local `askCaller` delegates to the helper and keeps returning `CallerQuestionOutcome` (`{ answer }` or `{ error }`), delivering through `managers` and the caller's shared write queue exactly as today.
4. The far-side `askCaller` in `src/remote/serve-delegation.ts` delegates to the helper and keeps returning the same `ToolResult` text and error flag for each outcome, delivering through the remote process table and announcing `child-state` blocked then resumed exactly as today.
5. The copied `unicorn/prefer-promise-with-resolvers` disable and its stale comment are removed from the far-side adapter. The one remaining disable in `caller-question.ts` stays, with a comment naming the web project's ES2023 library that excludes `Promise.withResolvers`.
6. Two new cases pin the shared wait's no-run and ended outcomes at the `askCaller` boundary, and the existing caller-question, delivery, and far-side serve-mcp suites keep passing.

## Design decisions

- The helper takes the run service and the asker instead of an already-resolved record, so the target lookup and the far side's undefined-asker case are shared too. Its deliver callback receives the resolved record for adapter-specific routing.
- Delivery stays a callback. The local adapter checks the caller tab, incarnation, and PTY and enqueues through `RunService.callerWrites`; the far-side adapter announces blocked, checks the remote terminal, and enqueues through `callerTerminalDeps`.
- Each adapter keeps its own result formatting (`CallerQuestionOutcome` locally, `ToolResult` remotely). Only the lifecycle is shared.
- The far-side adapter records that it announced a held question, so it announces resumed exactly once and never for a question that was not held.
- `Promise.withResolvers` cannot be used in `caller-question.ts`: `web/tsconfig.json` compiles it through shared imports with `lib: ["ES2023", ...]`, so the single disable stays there while the far-side copy is deleted.

## Preserved behavior

1. A held question is released by a matching answer, an abort, child exit, or terminal settlement, and a late answer is refused. Representative test: `src/mcp/executor.test.ts` → "clears the pending entry when the waiting call aborts and refuses a later answer".
2. The question prompt shares the caller's serialized write queue with run events and is never merged into one submitted prompt. Representative test: `src/harness/delegation/delivery.test.ts` → "never shares a write between a caller question and an event".
3. An abort that lands while the far-side prompt is being delivered still clears the pending question, returns the run to running, and resolves the call as cancelled. Representative test: `src/remote/serve-mcp.test.ts` → "releases a caller-targeted question aborted before its listener is registered".
4. A caller terminal that is gone fails delivery with `The delegated caller is not reachable.` and leaves no pending question. Representative test: `src/mcp/executor.test.ts` → "refuses to deliver when the recorded caller tab is gone".
5. A nested child reaches its own direct caller, never the root. Representative test: `src/mcp/executor.test.ts` → "reaches a nested child its own direct caller instead of the root".
6. The caller's answer reaches the waiting child and clears the pending entry. Representative test: `src/mcp/executor.test.ts` → "returns the answer to the waiting child and clears the pending entry".

## Assumptions

1. `src/harness/delegation/caller-question.ts:178` declares `export async function askCaller(`; its wait runs from the promise at line 191 through the finally at line 211.
2. `src/remote/serve-delegation.ts:55` declares `async function askCaller(` with a near-verbatim copy; lines 67-97 repeat the promise, the hold, the abort guard, the listener, and the finally.
3. The web project reaches `caller-question.ts` through `@shared` imports and compiles it with `lib: ["ES2023", "ES2024.String", "DOM", "DOM.Iterable"]` (`web/tsconfig.json:10`), which excludes `Promise.withResolvers`; `npx tsc -p web/tsconfig.json` reports `TS2550` for it.
4. `beginClarification` returns `undefined` when the run is terminal, the signal is aborted, or another question still holds the run (`src/harness/delegation/caller-question.ts:37`), which is what the helper maps to cancelled, ended, or unreachable.
5. `src/remote/serve-mcp.ts:68` wires the far-side caller-question executor into `createFarSideExecutor`, so the serve-mcp suite exercises the far-side adapter.

## Existing functionality

1. `beginClarification` and `endClarification` already own holding and releasing a caller question (`src/harness/delegation/caller-question.ts:30`, `:76`); the helper composes them rather than reimplementing them.
2. `CallerWrites.for(caller, deps)` already serializes every prompt into one caller terminal (`src/harness/delegation/caller-writes.ts:103`); both adapters keep using it.
3. `announceState` already sends the projected child lifecycle edge (`src/remote/serve-delegation.ts:46`); the far-side adapter keeps calling it.

## Implementation steps

1. In `src/harness/delegation/caller-question.ts`, add the exported `CallerDeliver` callback type and the `waitForCallerAnswer(service, asker, request, signal, deliverPrompt)` helper that owns the target lookup, the cancel-before-start check, the answer promise, `beginClarification`, the undefined-question mapping, prompt construction, delivery, the post-delivery abort guard, the abort listener, and its removal. Keep the promise construction and its single disable with an accurate web-library comment. Build with `$janissary/scripts/run.mjs check-diff`.
2. Replace the local `askCaller` body with a delegation to the helper whose deliver callback calls the existing `deliver(managers, service, record.caller, prompt)`. Build with `$janissary/scripts/run.mjs check-diff`.
3. In `src/remote/serve-delegation.ts`, replace the copied wait in `askCaller` with the helper: the deliver callback announces blocked, records that it did, checks `remoteTerminal`, and enqueues through `callerTerminalDeps`; after the wait, announce resumed when it was announced and format the outcome as the same `ToolResult`. Drop the now-unused imports and the copied disable comment. Build with `$janissary/scripts/run.mjs check-diff`.
4. In the caller-question describe of `src/mcp/executor.test.ts`, add one case where the asking child has no matching run, expecting `{ error: 'audience caller needs a delegated child tab.' }`, and one where the child's run already settled, expecting `{ error: 'The delegated run has ended.' }`. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/mcp/executor.test.ts`: the existing caller-question cases keep covering hold, delivery, answer, abort, invalid answer, second answer, child exit, nested caller, gone terminal, and unreachable; the two new cases cover the no-run and ended outcomes now owned by the shared helper.
- `src/harness/delegation/delivery.test.ts`: keeps covering the shared write queue between caller questions and events, and abort while a question is queued behind a write.
- `src/remote/serve-mcp.test.ts`: keeps covering the far-side hold, answer, blocked/resumed frames, abort during delivery, and the ordinary-question relay.
- No client tests change; the refactor touches only server code.

## Out of scope

- Changing question validation, answer formatting, or the caller write queue.
- Changing the blocked/resumed frame protocol or the near-side projection.
- Editing user or developer documentation.

## Verification

- `$janissary/scripts/run.mjs check-diff` passes.
- Read `src/harness/delegation/caller-question.ts` and `src/remote/serve-delegation.ts`: the copied `new Promise` and its disable are gone from the far-side adapter, the one remaining disable carries the web-library comment, and both adapters call the same exported helper.
- `npx tsc --noEmit -p web/tsconfig.json` passes, proving the shared module still compiles under the web project's ES2023 library.
- Manual check: `npx vitest run --project server src/mcp/executor.test.ts src/harness/delegation/delivery.test.ts src/remote/serve-mcp.test.ts` passes; the far-side case "releases a caller-targeted question aborted before its listener is registered" fails if the shared post-delivery abort guard is dropped.
