# Order the far-side SQL drain before shutdown closes its store handles

**Complexity: 5/10** — ~60 added lines across 3 production files, 12 requirements and 5 test scenarios (p=5.56); the new shutdown helper and the in-flight test carry the score.

## Goal

On the far side of a remote session, shutdown currently disposes processes and their memory-store handles before it awaits the SQL drain that is meant to protect those handles. Make the drain settle first, so a request still answering at shutdown can publish its `sql-reply` before any store is closed, and replace the microtask polling in the drain with a deferred that yields to other work. The gate that refuses SQL requests once shutdown has begun stays exactly as it is.

## Requirements

1. "`shutdown` captures `settleSqlRequests()` but calls `processes.killAll()` first" — the awaited drain must run before `processes.killAll()`.
2. "`killAll` closes every store through `disposeProcessResources`" — no store may be disposed while its request is still answering.
3. "`settleSqlRequests` in `src/remote/serve-sql.ts` also polls with `queueMicrotask`, which would spin without yielding if completion ever left the synchronous path" — the drain must be a promise settled when the in-flight counter reaches zero, with no polling loop.
4. "move the await of `settleSqlRequests()` ahead of `this.provisioned?.processes.killAll()`".
5. "restructure `shutdown` into an async prelude that closes the gate, awaits the drain, then runs the existing synchronous teardown and `finishShutdown`".
6. "keeping the fast path for when no drain is pending" — with no request in flight, teardown, `removeAll` and `exit` still happen synchronously for callers that do not await the returned promise.
7. "preserving the order that `removeAll` follows the ACP and run-clone drains as pinned by `shuts down and removes the workspace on an explicit shutdown frame`".
8. "Keep the `!this.stopping` gate on `answerSqlRequest` and its existing refusal unchanged" — a request arriving after the gate closes still gets the same `sql-reply` refusal text.
9. "Add a case in `src/remote/serve.test.ts` holding a request in flight at shutdown and asserting store release and exit happen only after its `sql-reply`".
10. "keep `settles an answering request before releasing its store` in `src/remote/serve-sql.test.ts` passing unchanged".
11. "Do NOT touch later-subplan behavior (app-host tab close, artifact transfer)".
12. "Update the spec only if user-visible behavior changes" — this repair changes internal ordering and adds no frame, flag, refusal wording, command or key binding, so no spec or help page is edited.

## Design decisions

- Keep the once-only gate and the awaited drain in `RemoteServer.shutdown`; an `async` method runs synchronously up to its first `await`, so awaiting only when `settleSqlRequests()` returned a promise preserves the existing synchronous fast path. (Requirements 1, 4–6)
- Extract the existing synchronous teardown and its ACP/run-clone awaiting into a narrow helper in `src/remote/serve-shutdown.ts`, whose existing `finishShutdown` already owns `releaseAllSqlStores`, `removeAll` and `exit`. `src/remote/serve.ts` already counts 200 lines against the 200-line limit, so the helper both keeps the teardown in one owner and leaves room for the prelude without compacting code or comments. (Requirements 5, 7)
- Pass the teardown's objects as small callbacks rather than widening types or exposing private fields; the helper then calls them in the same order as today, with `killAll` before the ACP and run-clone drains and `finishShutdown` after both. (Requirement 7)
- Hold one module-level `Promise.withResolvers<void>()` in `src/remote/serve-sql.ts`, created on the first `settleSqlRequests()` call while a request is in flight and resolved in `answerSqlRequest`'s `finally` when the counter returns to zero; clear the held promise when resolving so a later request gets a fresh drain. (Requirement 3)
- Leave the `answerSqlRequest` accepting argument and its refusal frame byte-for-byte unchanged; the new test exercises the gate through the normal dispatch path rather than changing it. (Requirement 8)
- Add the regression at the server boundary by extending the existing `./serve-sql.js` mock in `src/remote/serve.test.ts`, holding an answer open until the test emits its `sql-reply`; the real SQL engine keeps its own unchanged test. (Requirements 9–10)

## Preserved behavior

1. An explicit shutdown frame still kills processes, removes the workspace and exits synchronously when no SQL request is in flight; reject any path that defers teardown to a microtask in that case. Keep `src/remote/serve.test.ts`, "shuts down and removes the workspace on an explicit shutdown frame", passing.
2. The clone still stays in place until the ACP and run-clone drains have settled, and `finishShutdown` still calls `removeAll` only afterwards; reject moving the removal ahead of either drain. Keep `src/remote/serve.test.ts`, "removes the clone when the session ends, after disposing the ACP agent that lives in it", passing.
3. A request still publishes its `sql-reply` before its store handle is closed; reject closing the store while the answer is still settling. Keep `src/remote/serve-sql.test.ts`, "settles an answering request before releasing its store", passing.
4. A bounded ACP teardown that cannot confirm process exit still leaves the clones in place while exiting; reject treating an unresolved drain as a successful release. Keep `src/remote/serve.test.ts`, "keeps both completed clones when bounded ACP teardown cannot confirm process exit", passing.

## Assumptions

1. `src/remote/serve.ts:84` declares `shutdown(code: number): Promise<void>`; line 129 dispatches `case 'shutdown': { this.shutdown(0); return; }`, and many callers in `src/remote/serve.test.ts` call it without awaiting, so the no-drain path must remain synchronous.
2. `src/remote/serve.ts:85` holds `if (this.stopping) return Promise.resolve();`, the single once-only guard for every shutdown trigger.
3. `src/remote/serve.ts:87` holds `const settled = settleSqlRequests();`, whose `undefined` result at `src/remote/serve-sql.ts:83` is the no-drain signal.
4. `src/remote/serve.ts:93` holds `this.provisioned?.processes.killAll();`; `src/remote/serve-processes.ts:159` calls `disposeProcessResources(entry)` for each process, and `src/remote/serve-processes-dispose.ts:15` calls `releaseSqlStore(entry.frame.id)` there.
5. `src/remote/serve-shutdown.ts:10` calls `releaseAllSqlStores()`, then `workspaces?.removeAll()` at line 11 and `exit(code)` at line 12, so the handle release must precede both.
6. `src/remote/serve-sql.ts:14` declares `let inFlight = 0`, incremented at line 43 and decremented in the `finally` at line 47 around the synchronous `answer` call at line 45.
7. `src/remote/serve-sql.ts:85` currently uses `else queueMicrotask(check)` to poll for a zero counter.
8. `src/remote/serve.ts:141` passes `!this.stopping` as the accepting argument of `answerSqlRequest`, and `src/remote/serve-sql.ts:42` emits the fixed refusal when it is false.
9. `eslint.config.mjs:62` enforces `max-lines` at 200 with blank and comment lines skipped, and `src/remote/serve.ts` already counts exactly 200.
10. `src/remote/serve.test.ts:53-56` mocks `./serve-sql.js` through `sqlShutdownMock`, so the new case can hold a request open without touching the real memory-store engine.

## Existing functionality

1. `src/remote/serve-shutdown.ts:4` defines `finishShutdown`, the single exit routine that releases stores, removes the workspace and calls `exit`.
2. `src/remote/serve-sql.ts:82` defines `settleSqlRequests`, already returning `undefined` when nothing is in flight and a promise otherwise.
3. `src/remote/serve-sql.ts:35` defines `answerSqlRequest`, whose `inFlight` counter brackets `answer` and whose `accepting` argument already gates new requests.
4. `src/remote/serve-processes.ts:155` defines `killAll`, the synchronous process teardown that disposes each entry's SQL store.
5. `src/remote/serve-run-clones.ts:76` defines `stop(): void | Promise<void>`, and `src/remote/serve-acp.ts:164` defines `dispose(): boolean | Promise<boolean>`, the two drains `shutdown` already awaits before `finishShutdown`.
6. `src/remote/serve.test.ts:381` already uses `Promise.withResolvers<void>()` to hold shutdown work open, the pattern the new deferred and test follow.
7. `src/remote/serve-sql.test.ts:174` holds an answering request open from its emit callback and awaits `settleSqlRequests()` before releasing the store.

## Implementation steps

1. In `src/remote/serve-sql.ts`, replace the `queueMicrotask` polling in `settleSqlRequests` with one module-level deferred created when a drain is first requested and resolved from `answerSqlRequest`'s `finally` once `inFlight` reaches zero; clear the held deferred as it resolves so a later request starts a fresh drain. Keep the `undefined` no-drain return and `answerSqlRequest`'s gate and refusal untouched. Build and check with `npm --silent run check:diff -- --quiet`, leaving the tree green.
2. In `src/remote/serve-shutdown.ts`, add a narrow structural type for the teardown callbacks and an exported helper that cancels the offer, disposes the peer, relay, transcripts and files, calls `killAll`, then starts the run-clone stop and ACP dispose exactly as `shutdown` does today, awaits both and calls `finishShutdown`. Take the code from `src/remote/serve.ts:88-108` rather than rewriting its order. Build and check with `npm --silent run check:diff -- --quiet`, leaving the tree green.
3. In `src/remote/serve.ts`, make `shutdown` an async prelude: keep the `if (this.stopping)` guard, capture `settleSqlRequests()`, `await` it only when it is a promise, then call the new helper with callbacks reading the current fields. Remove the inlined teardown from this file so it stays within 200 counted lines, and leave the `case 'sql-request'` line passing `!this.stopping` unchanged. Build and check with `npm --silent run check:diff -- --quiet`, leaving the tree green.
4. Add the regression case in `src/remote/serve.test.ts` using the existing `./serve-sql.js` mock, and leave `src/remote/serve-sql.test.ts` untouched. Build and check with `npm --silent run check:diff -- --quiet`, leaving the tree green.

## User interface

1. None. The change is confined to the far-side server's shutdown ordering and drain primitive; no button, tab, tooltip, key binding, frame shape or refusal text changes.

## Tests

1. Requirement 9: `src/remote/serve.test.ts` sends a `sql-request` frame whose mocked answer is held open, calls `shutdown`, asserts that neither `releaseAllSqlStores` nor `exit` has run, sends a second `sql-request` to confirm the unchanged refusal after the gate closes, emits the held `sql-reply`, releases the drain, and asserts the release happens before exit once the awaited shutdown settles.
2. Requirement 10: `src/remote/serve-sql.test.ts`'s "settles an answering request before releasing its store" runs unchanged against the deferred drain.
3. Requirements 6–7: the existing "shuts down and removes the workspace on an explicit shutdown frame", "removes the clone when the session ends, after disposing the ACP agent that lives in it" and "keeps both completed clones when bounded ACP teardown cannot confirm process exit" cases in `src/remote/serve.test.ts` keep passing without edits.
4. Requirement 3: no new polling test is needed — the unchanged `serve-sql` test exercises the same settle boundary through the deferred instead of the microtask loop.

## Out of scope

- The later subplan's app-host tab close and remote SQL artifact transfer and timeouts; none of their files, frames or cleanup hooks are touched.
- Protocol-version changes, new frames, new refusal text, timeouts or cancellation of a still-answering request.
- Specs, help pages and user/developer documentation: no user-visible behavior changes here.

## Verification

Automated: `npm --silent run check:diff -- --quiet` after each implementation step, then once more after the tests.

Manual: run `npx vitest run src/remote/serve.test.ts -t 'waits for an in-flight SQL reply'`; with the old order the release and exit assertions would fire before the reply is emitted, and with the fix the case passes only after the `sql-reply` and the resolved drain. A real SSH far side is not available here, so this loopback case is the concrete check of the shutdown ordering.
