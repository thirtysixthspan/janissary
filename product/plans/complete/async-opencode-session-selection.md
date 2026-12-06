# Make OpenCode session selection asynchronous

**Complexity: 4/10** — ~30 added production lines plus one extracted module, 2 edited files, 7 requirements, 7 test scenarios (p≈5.04).

## Goal

A delegated OpenCode launch currently probes the child's private OpenCode server with synchronous child-process calls on the server's event loop, so one selection can block every tab, terminal, and client message for as long as those CLI calls take. Make the OpenCode API runner asynchronous, thread the run's abort signal through every call, and make session selection awaitable and cancellation-safe so the server stays responsive and a cancelled run stops its in-flight CLI call.

## Requirements

1. `OpenCodeApiRunner` returns a promise, and `runOpenCodeApi` runs the CLI through asynchronous `execFile`, keeping the argv-only invocation with no shell, the child cwd, and the ten-second per-call timeout.
2. Every runner call receives the run's `AbortSignal`, and aborting it kills the CLI process.
3. `OpenCodeSession`'s `variantsFor`, `apply`, and `measured` are asynchronous, and `selectOpenCodeSession` awaits them in the same order and returns the same refusals as before.
4. `openCodeSessionFor` passes the wait's signal to the discovery probe and to every session method it builds.
5. `LocalLaunch.selectSession` awaits selection and ignores an outcome that arrives after the run settled, so a late result cannot change a cancelled or failed run or close its tab again.
6. Discovery behavior is unchanged: the newest top-level session in the child's workspace created since the run started, a short bounded wait, abort-aware sleep, and the child-terminal liveness check.
7. Other message-bus events keep flowing while a session call is pending.

## Design decisions

- Keep the runner shape `(args, cwd, signal?) => Promise<OpenCodeApiResult>` rather than introducing an options object. It is the smallest change at the one call boundary and mirrors `runProviderCommand` in `src/models/providers/result.ts`, which already wraps `execFile` with `signal` and `timeout` in a promise.
- Thread the signal into the `OpenCodeSession` methods by closure rather than adding a signal parameter to each method: every call made through one session belongs to one run, so the signal is bound once where the session is created.
- Resolve an aborted or timed-out CLI call to `{ ok: false }`, exactly as the synchronous runner's catch did, so discovery treats it as a failed probe and the existing abort and deadline checks decide what happens next.
- Guard after the awaited selection with the same `terminal || record.terminalStatus !== undefined` check the code already uses after session discovery, so a late result is ignored by the run's own terminal latch rather than by a new mechanism.

## Preserved behavior

1. The wait accepts only the newest top-level session in the child's workspace created since the run started, never a subagent or pre-existing session. `run.test.ts` "ignores an older session and a subagent session when selecting" pins it.
2. The wait ends at once on cancellation and stops probing. `run.test.ts` "stops waiting when the run is cancelled during the wait" pins it.
3. The wait is bounded when no session ever appears. `run.test.ts` "stops at the bounded deadline when no session ever appears" pins it.
4. A measured effort that disagrees with the request settles the child failed and closes its tab. `run.test.ts` "settles the child as failed when the measured effort disagrees with the request" pins it.

## Assumptions

1. `src/harness/delegation/opencode-session.ts:58` declares `OpenCodeApiRunner = (args: readonly string[], cwd: string) => OpenCodeApiResult`, and its only production consumer is `src/harness/delegation/local-launch.ts:153`, which passes `runOpenCodeApi`.
2. `src/harness/delegation/run-record.ts:51` exposes `abortController: AbortController`, and `src/harness/delegation/run-lifecycle.ts:131` aborts it before `stopChild` runs on cancellation.
3. `src/models/providers/result.ts:23` already calls `execFile` with `signal` and `timeout`, so the asynchronous child-process pattern is established in this codebase.
4. Node's `execFile` kills the child process when its `signal` aborts or its `timeout` expires.

## Existing functionality

1. `src/harness/delegation/opencode-session.ts:109` `abortableSleep` already ends a wait early on abort; the asynchronous runner keeps using it, and the abort now reaches in-flight CLI calls too.
2. `src/models/providers/result.ts:17` `runProviderCommand` is the existing promise wrapper over `execFile` with `signal` and `timeout`; mirror its shape.
3. `src/harness/delegation/local-launch.ts:159` already ignores discovery results after settlement; the same guard is reused for the awaited selection.

## Implementation steps

1. In `src/harness/delegation/opencode-api.ts` (extracted because `opencode-session.ts` is already near the 200-line limit), declare `OpenCodeApiResult` and `OpenCodeApiRunner` returning `Promise<OpenCodeApiResult>` with an optional third `signal` parameter, and write `runOpenCodeApi` as a promise over `execFile('opencode', ['api', '--standalone', ...args], { cwd, encoding: 'utf8', timeout: OPEN_CODE_API_TIMEOUT_MS, signal })`, resolving `{ ok: false }` on error and parsing JSON on success exactly as before. Import the runner in `opencode-session.ts` and `local-launch.ts`. Run `$janissary/scripts/run.mjs check-diff`.
2. Make `OpenCodeSession`'s three methods and `selectOpenCodeSession` asynchronous, awaiting each session call in the same order (variants, apply, measured) and returning the same refusals.
3. Make `discoverSessionIdOnce`, `variantsFor`, `applyModel`, and `measuredModel` asynchronous, accept the signal, and await the runner; await `discoverSessionIdOnce` in the discovery loop and pass `wait.signal` to every call made from `openCodeSessionFor`. Run `$janissary/scripts/run.mjs check-diff`.
4. In `src/harness/delegation/local-launch.ts`, await `selectOpenCodeSession` and return before failing when the run is already terminal. Run `$janissary/scripts/run.mjs check-diff`.
5. Convert the test fakes to promises and add the new cases in `src/harness/delegation/run.test.ts`, then run `$janissary/scripts/run.mjs check-diff`.

## Tests

`src/harness/delegation/run.test.ts`:

- Convert `fakeSession` and every injected `run` fake to async fakes, and await the now-asynchronous `selectOpenCodeSession` and session method calls.
- "does not delay another message-bus event while a session call is pending" (new): `apply` returns a pending promise; while it is pending, a `pty:exit` event for another terminal is emitted and its listener runs; resolving the promise completes selection and leaves the child running.
- "ignores a selection result that arrives after the run settled" (new): `measured` is pending; cancel the run; resolve `measured` with a value that would otherwise fail selection; the run keeps its cancelled status and reason and the tab is not closed a second time.
- "stops waiting when the run is cancelled during the wait" (extended): every probe receives the run's signal.
- Existing selection and discovery cases keep their assertions, adapted to awaited calls.

## Out of scope

- Changing the OpenCode CLI argv, the ten-second timeout value, or the session-discovery bounds.
- Prompt delivery or other delegated-launch stages.
- Editing user or developer documentation under `documentation/`.

## Verification

`$janissary/scripts/run.mjs check-diff`, plus a manual read of `src/harness/delegation/opencode-session.ts` confirming `execFileSync` is gone and every runner call passes a signal; a regression would appear as a synchronous import or a call missing the signal. In the running app, a delegated OpenCode child (`harness opencode --model <id>` from a caller tab) must keep every other tab responsive while its session is discovered, and cancelling the run must end the wait instead of blocking until the CLI returns.
