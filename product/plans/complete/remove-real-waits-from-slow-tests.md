# Remove real waits and real provider calls from four slow test files

**Complexity: 2/10** — test-only change, 0 production lines, 0 production files, 5 requirements, 6 scenarios (p=3.56)

## Goal

Four server test files spend seconds waiting on real timers, lingering connections, or real model providers. They should finish in milliseconds while checking the same behavior.

## Requirements

1. The parked-capture timeout test finishes without waiting ten seconds. From the request: "ship the four easy fixes".
2. That test fails if the code asks for a timeout other than ten seconds.
3. The web server handler tests do not wait for kept-alive client connections during teardown.
4. No test in the model catalog manager file runs a real provider, including when the test names only one.
5. The shell transcript shutdown test does not make the shared teardown wait out the real shutdown limit.

## Design decisions

- Shorten the socket's own timer in the parked-capture test and assert the requested delay. Fake timers cannot drive a socket's idle timeout.
- Close the server's connections in the handler tests' shared teardown.
- Default every provider to a skipped stub in the model manager `fixture` helper, so a test cannot reach a real provider by leaving one out (see Assumptions 1).
- Settle the stuck writer's promise once the shutdown test has made its assertions.

## Preserved behavior

1. A peer that never answers resolves to `undefined` and must never leave the request pending. Pinned by `resolves undefined once the ten-second timeout fires, for a peer that never answers`.
2. Concurrent refreshes share one run and must never call a provider twice. Pinned by `shares one in-flight refresh promise and provider run`.
3. Shutdown waits the full limit for a stuck writer and must never hang past it. Pinned by `stops waiting for a writer that never settles after the shutdown wait`.
4. `index.html` is served in preference to `index.htm`, and must never be passed over. Pinned by `serves index.html before index.htm`.

## Assumptions

1. An omitted provider falls back to the real one: `src/models/manager.ts:38`, `options.providers?.codex ?? fetchCodexModels`.
2. The parked-capture limit is ten seconds: `src/remote/serve/detach-query.ts:34`, `socket.setTimeout(10_000`.

## Existing functionality

1. The skipped-provider stubs already exist: `src/models/manager.test.ts`, `function providers(`.

## Implementation steps

Edit the four test files as described in Design decisions. Each edit stands alone. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/remote/serve/detach-query.test.ts` covers requirements 1 and 2.
- `src/serve-web/handler.test.ts` covers requirement 3 through its shared teardown.
- `src/models/manager.test.ts` covers requirement 4 through its shared fixture.
- `src/shell/transcript/manager.test.ts` covers requirement 5.

No new test is needed because application behavior does not change.

## Out of scope

Production code, the million-row database result test, and the tests that launch the real `janus` command.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then run the four files with `npx vitest run --project server <files> --reporter=verbose` and confirm that no test takes a second or more. A test at one, three, or ten seconds means a real wait is still in place.
