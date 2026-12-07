# Block delegated delivery while a far-side harness question is pending

**Complexity: 4/10** — ~55 added production lines across 6 existing files and 2 new modules, 6 requirements, 2 test scenarios (p=4.99)

## Goal

On a far-side run host the delegated delivery gate reads `needsInput` from `remoteTerminal`, which hardcodes it to `false` for every process. While a far-side harness waits for an answer to a question in flight, the gate therefore sees no pending input and can type a queued follow-up into the question UI, where it may be taken as the answer or corrupt the composer. The local adapter reports `managers.questions.pendingFor(label)` for the same field. This change threads a pending-question mark from the far-side question call to the process table and reads it in the remote terminal adapter, so far-side delivery blocks exactly like local delivery while a question is open.

## Requirements

1. A far-side harness process with a question call in flight is reported as needing input by the remote terminal adapter.
2. Both question paths mark the asking process for the duration of the call: the ordinary relayed question and the caller-targeted question answered on the far host.
3. The mark is cleared when the call settles, is refused, fails, or is aborted.
4. The mark is cleared when the marked process finishes.
5. A queued follow-up is not written while the question is pending, and is delivered once the question result arrives and the composer is settled empty.
6. The local terminal adapter and the shared delivery gate keep their existing behavior.

## Design decisions

- Keep the registry on `RemoteProcesses`, because the process table already owns process lifetime and is where `finish` can clear an id forever. It is a small `PendingQuestions` class with `mark`, `clear`, and `has`, in its own module so `serve-processes.ts` stays under the file-size limit.
- The process-table additions push `serve-processes.ts` to its line limit, so its read-only projections (`states`, `latestCapture`, `busyStates`, `resumeDelivered`) move to `serve-processes-reads.ts` unchanged; only the delegates stay in the class.
- Expose the registry to the far-side MCP endpoint through `FarSideDelegation`, the capability bundle the endpoint already receives from the run host, rather than adding a parallel constructor argument.
- Mark in the question executor around both branches with `try`/`finally`, keyed by `identity?.sourceId`: the scoped bearer resolves to the process id on this host, and a call with no resolved identity (the shared endpoint token) marks nothing.
- Do not change `delivery.ts`: `deliveryBlocked` already treats `needsInput` as blocking.
- Read the mark for a process id, never a label: the far-side run records process ids as their child and caller identities.

## Preserved behavior

1. A question panel on a local child tab still blocks local delivery until it clears: `src/harness/delegation/delivery.test.ts` "writes nothing while an ordinary question is pending on the child tab, then delivers once cleared". The regression would be a shared delivery change that stops reading `needsInput`.
2. A caller-routed clarification still blocks a local run and clears on answer: `src/harness/delegation/delivery.test.ts` "stays blocked on a pending caller question even when the screen looks idle, then delivers once answered". The regression would be a record-status change that stops blocking.
3. The far-side caller-targeted question still resolves through `answer` and an ordinary question still relays: `src/remote/serve-mcp.test.ts` "answers a caller-targeted question here and leaves an ordinary question on the relay". The regression would be a question wrapper that swallows a branch or leaves a call unresolved.
4. Far-side caller events still drain to a live caller terminal: `src/remote/serve-mcp.test.ts` "launches a child here in a fresh run clone with this host's memory id" and the caller-question tests exercise the same `remoteTerminal`; the regression would be a mark on the wrong id that blocks the caller's own event drain.

## Assumptions

1. `src/remote/serve-delegation-terminal.ts:19` `needsInput: false,` is the only producer of that field on the far side; the local one is `src/harness/delegation/local-delivery.ts:27` `needsInput: managers.questions.pendingFor(label) !== undefined`.
2. `src/harness/delegation/delivery.ts:38` `return terminal?.needsInput === true` already folds the field into `deliveryBlocked`, so no gate change is needed.
3. `src/remote/serve-mcp-executor.ts:17` the `question` executor is the single wrapper around `callerQuestion` and `relay`, so marking there covers both paths once.
4. `src/remote/serve-processes.ts:239` `private finish(id: string, exitCode: number): void` is the one exit path that removes an entry, so clearing the id there cannot be missed by a running process.
5. `src/remote/serve-delegation.ts:107` `constructor(options: RemoteDelegationOptions)` already receives `options.processes`, so the run host can expose the table's registry without new wiring from `serve-provision.ts`.
6. `src/remote/serve-mcp.ts:68` `createFarSideExecutor(this.relay, tokens, delegation?.harness, delegation?.callerQuestion)` is where the endpoint composes the question executor, so the registry joins the same call.

## Existing functionality

1. `src/harness/delegation/delivery.ts:62` `deliveryGate` and `src/harness/delegation/delivery.ts:75` `eventGate` both consume `DeliveryTerminal.needsInput`; reuse them unchanged.
2. `src/remote/serve-processes-types.ts:39` `FarSideDelegation` already carries the run host's `harness`, `callerQuestion`, `readRun`, and `incarnationOf`; extend it with the registry.
3. `src/remote/serve-processes.ts:245` `this.delegation?.processFinished(id);` shows the finish path already reaching the delegation; the registry clear sits beside it.
4. `src/remote/serve-mcp.test.ts:1186` the far-host `fixture()` builds `RemoteProcesses` and `RemoteDelegation` over a fake `send`, and `src/remote/serve-mcp.test.ts:1295` shows how to open the delivery gate with a mocked capture and read the PTY write mock.

## Implementation steps

1. Add `src/remote/serve-pending-questions.ts` with a `PendingQuestions` class backed by a `Set<string>`: `mark(id)` adds, `clear(id)` deletes, `has(id)` reads. Run `$janissary/scripts/run.mjs check-diff`.
2. In `src/remote/serve-processes.ts`, own `readonly questions = new PendingQuestions()` and clear the id in `finish` beside the delegation hook; move the read-only projections `states`, `latestCapture`, `busyStates`, and `resumeDelivered` into `src/remote/serve-processes-reads.ts` as unchanged functions, leaving one-line delegates behind, because the additions reach the 200-line limit. Run `$janissary/scripts/run.mjs check-diff`.
3. In `src/remote/serve-processes-types.ts`, add `questions: PendingQuestions` to `FarSideDelegation`; in `src/remote/serve-delegation.ts`, assign it from `options.processes.questions` in the `RemoteDelegation` constructor. Run `$janissary/scripts/run.mjs check-diff`.
4. In `src/remote/serve-mcp.ts`, pass `delegation?.questions` to `createFarSideExecutor`; in `src/remote/serve-mcp-executor.ts`, wrap the question branch so `identity?.sourceId` is marked before dispatch and cleared in a `finally`. Run `$janissary/scripts/run.mjs check-diff`.
5. In `src/remote/serve-delegation-terminal.ts`, return `needsInput: processes.questions.has(id)`. Run `$janissary/scripts/run.mjs check-diff`.
6. Add the regression test described in Tests to `src/remote/serve-mcp.test.ts`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/remote/serve-mcp.test.ts` "blocks a queued follow-up while a relayed question is pending, then drains it", covering Requirements 1-5: in the far-host delegation fixture, mock the process table's latest capture as a settled empty composer and its busy states as idle, launch a child, let its first prompt land, start an ordinary relayed question with the child identity, queue a follow-up through the harness `send` action, advance several delivery ticks and assert the follow-up text never reaches the PTY write mock, then answer the relayed call with `mcpResult`, await the question, advance ticks, and assert the follow-up is written.
- Preserved behavior 1 and 2: the existing delivery gate tests named above.
- Preserved behavior 3 and 4: the existing far-host caller-question and launch tests named above.

## Out of scope

- Serializing human input with far-side delegated writes; that is a separate recorded entry.
- The near-side question panel and the caller-routed question lifecycle.
- User and developer documentation under `documentation/`: owned by `update-documentation.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then run the new test alone with `npx vitest run src/remote/serve-mcp.test.ts -t "blocks a queued follow-up"`. Temporarily restoring `needsInput: false` in `serve-delegation-terminal.ts` must make it fail on the follow-up write assertion while the question is pending; restoring the read makes it pass. Also run the delegation suite `npx vitest run src/remote/serve-mcp.test.ts src/harness/delegation/delivery.test.ts` to read the preserved-behavior cases pass.
