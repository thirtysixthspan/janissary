# Release a far-side caller question when its request aborts before the listener is registered

**Complexity: 2/10** — ~6 added lines in 1 production file, 5 requirements, 2 scenarios (p=3.97)

## Goal

A caller-targeted question on a delegated run is held on the run record and released by an answer, an abort, or the run ending. On the far host, `askCaller` enqueues the question prompt and only then registers its abort listener, so an abort that lands between `beginClarification` resolving and that registration is never observed: the pending clarification stays held, the answer promise never settles, the run stays `waiting_for_input`, and the MCP call hangs until the run settles or is cancelled. The local `askCaller` already rechecks `signal.aborted` after delivery and releases the question. This change gives the far-side adapter the same guard so the clarification is released and the call resolves as cancelled no matter when the abort lands.

## Requirements

1. An abort that arrives after the question is held on the run and before the abort listener is registered releases the pending clarification, rather than leaving it pending.
2. Releasing it returns the run from `waiting_for_input` to `running`, so its status snapshot no longer reports a pending question.
3. The waiting question call resolves with the cancelled answer text, `Question cancelled.`, and no error, matching an abort that lands after the listener exists.
4. The resumed child-state edge is announced to the near side when the abort releases the question during delivery, matching the unreachable branch.
5. A later answer naming the released question is refused as `invalid_state`.

## Design decisions

- Put the guard immediately after the caller write queue enqueues the prompt and before `signal.addEventListener`, mirroring the local `askCaller` guard after delivery.
- Reuse `endClarification` for the release and `announceState(send, record, 'resumed')` for the edge, as the unreachable branch already does, so no settlement logic is duplicated.
- Return `formatQuestionAnswer(QUESTION_CANCELLED)` with `isError: false`, exactly as the already-aborted and post-listener abort paths return cancellation.
- Leave `beginClarification`, the local adapter, and the write queue untouched.

## Preserved behavior

1. A caller-targeted question answered normally still resolves with the answer and clears the pending entry. Pinned by `src/remote/serve-mcp.test.ts` "answers a caller-targeted question here and leaves an ordinary question on the relay"; the regression would be an answer path that returns cancelled or leaves the entry held.
2. An ordinary question with no `audience` still relays to the near side. Pinned by the same test; the regression would be a caller guard that swallows the relay.
3. The local `askCaller` abort path still clears the pending entry and refuses a later answer. Pinned by `src/mcp/executor.test.ts` "clears the pending entry when the waiting call aborts and refuses a later answer"; the regression would be a shared helper change that alters the local path.

## Assumptions

1. `src/remote/serve-delegation.ts:78` the prompt is enqueued with `service.callerWrites.for(record.caller, callerTerminalDeps(processes, record.caller)).enqueue(callerQuestionPrompt(record, questionId, request));` and the listener is registered at `src/remote/serve-delegation.ts:81` with `signal.addEventListener('abort', onAbort, { once: true });`, so the unguarded window is between them.
2. `src/harness/delegation/caller-question.ts:201` the local counterpart guards `if (signal.aborted)` after delivery and returns `{ answer: QUESTION_CANCELLED }`.
3. `src/harness/delegation/caller-question.ts:84` `endClarification` releases the pending entry and `resumeAfterClarification` returns a `waiting_for_input` run to `running`.
4. `src/remote/serve-delegation.ts:75` the unreachable branch calls `announceState(send, record, 'resumed')` before returning, so the resumed edge is expected on every early release.

## Existing functionality

1. `src/remote/serve-delegation.ts:41` `announceState` sends the `child-state` frame and already skips it for a settled run.
2. `src/shared/question-choice.ts:85` `formatQuestionAnswer` turns `QUESTION_CANCELLED` into the exact cancellation text both sides already return.
3. `src/remote/serve-mcp.test.ts:1186` the far-host `fixture()` builds `RemoteProcesses` and `RemoteDelegation` over a fake `send`, and `src/remote/serve-mcp.test.ts:1295` shows how to open the delivery gate and read the caller terminal write mock.

## Implementation steps

1. In `askCaller` in `src/remote/serve-delegation.ts`, after the `callerQuestionPrompt` enqueue and before `signal.addEventListener('abort', onAbort, { once: true })`, add an `if (signal.aborted)` guard that calls `endClarification(record, questionId)`, calls `announceState(send, record, 'resumed')`, and returns `{ text: formatQuestionAnswer(QUESTION_CANCELLED), isError: false }`. Run `$janissary/scripts/run.mjs check-diff`.
2. In `src/remote/serve-mcp.test.ts`, inside `describe('delegation on the far host')`, add the regression test described in Tests, aborting the question signal from the `send` callback on the blocked `child-state` frame so the window is hit deterministically. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/remote/serve-mcp.test.ts` "releases a caller-targeted question aborted before its listener is registered", covering Requirements 1-5: launch a child, open the delivery gate as the existing caller-question test does, install a `send` implementation that aborts the question controller when it sees the blocked `child-state` frame, start a caller-targeted question, advance timers, then assert the run status is `running`, the call resolves to `{ text: 'Question cancelled.', isError: false }`, and an `answer` action naming the question from the caller terminal prompt is refused.
- Preserved behavior 1 and 2: `src/remote/serve-mcp.test.ts` "answers a caller-targeted question here and leaves an ordinary question on the relay".
- Preserved behavior 3: `src/mcp/executor.test.ts` "clears the pending entry when the waiting call aborts and refuses a later answer".

## Out of scope

- Removing or rewriting the prompt already enqueued before the abort; the local adapter has the same behavior, and the queue is the caller's own serialized writer.
- Extracting the shared caller-question wait from the local and far-side adapters; that is a separate recorded entry.
- Any change to `beginClarification`, the question panel, or the relay path.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then the targeted regression test with `npx vitest run src/remote/serve-mcp.test.ts -t "aborted before its listener is registered"`. The test exercises the exact interleaving deterministically: the abort fires from the blocked frame's send callback, which runs after the question is held and before the listener is registered. Without the guard the status assertion shows `waiting_for_input` and the call never resolves. A live check against a real far-side harness is not practical here because it would require racing a real abort into that window; the deterministic test stands in for it.
