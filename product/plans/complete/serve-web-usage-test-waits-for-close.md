# Make the serve-web usage test wait for the child's output to close

**Complexity: 1/10** — test-only change, 0 production lines or files, 1 requirement and 1 scenario (p=2.32)

## Goal

The `passes the usage line and status 2 through` case in `src/serve-web/bin.test.ts` resolves on the child's `exit` event and then compares the collected stdout. Node documents that a child's stdio streams may still be open when `exit` fires, so on a loaded machine the usage line can arrive after the assertion and the case fails with an empty string. Waiting for `close` makes the case stable without changing any behavior.

## Requirements

1. The usage case compares the child's stdout only after every stdio stream of the child has closed. From the backlog entry: "wait for the child's output to close, not just for its exit, before it compares the output."
2. The usage case still asserts the exact usage line `Usage: serve-web <directory> [<port>]` and exit status 2.

## Design decisions

- Resolve the usage case's promise on `close` instead of `exit`. `close` fires after the stdio streams end and passes the same exit code as its first argument, so the existing `code` assertion keeps working unchanged.
- Leave the first case's two `exit` listeners alone. It reads the port from streamed data as it arrives, and uses `exit` only to reject when the child dies early and to know the child is gone after `SIGTERM`. Neither needs the output to be complete.

## Preserved behavior

1. `bin/serve-web` with no arguments prints the usage line and exits with status 2. The regression to prevent is the assertion being loosened or the status check dropped. Pinned by `passes the usage line and status 2 through` in `src/serve-web/bin.test.ts`.
2. `bin/serve-web` starts a server that serves files on the port its startup line names. Pinned by `starts the server, which serves a file on the port its startup line names` in `src/serve-web/bin.test.ts`.

## Assumptions

1. The usage case waits on `exit`: `src/serve-web/bin.test.ts:47` `const code = await new Promise((resolve) => child.on('exit', resolve));`.
2. The usage case asserts the line and status after that wait: `src/serve-web/bin.test.ts:48` `expect(output).toBe('Usage: serve-web <directory> [<port>]\n');` and `src/serve-web/bin.test.ts:49` `expect(code).toBe(2);`.
3. The spec promises the usage line and status: `product/specs/serve-web.md:70` "Any other command line: `Usage: serve-web <directory> [<port>]`, exit status 2."

## Existing functionality

1. Node's `ChildProcess` `close` event, emitted with `(code, signal)` after the child has ended and its stdio streams have closed, used in place of `exit` at `src/serve-web/bin.test.ts:47` `child.on('exit', resolve)`.

## Implementation steps

1. In `src/serve-web/bin.test.ts`, in the usage case only, change the listener the exit-code promise resolves on from `exit` to `close`. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/serve-web/bin.test.ts`, `passes the usage line and status 2 through`: covers requirements 1 and 2 by asserting the exact usage line and status 2 after the child's streams close.
- No new test is added. The change fixes a race in an existing test, and the old behavior violated requirement 1 by resolving before stdout was guaranteed to have ended.

## Out of scope

- The first case's `exit` listeners.
- Any change to `bin/serve-web`, `src/serve-web/`, or the spec, since behavior does not change.

## Verification

- Run `$janissary/scripts/run.mjs check-diff`.
- Run `npx vitest run src/serve-web/bin.test.ts` several times in a row. Expect both cases to pass every run. A failure reading `expected '' to be 'Usage: serve-web <directory> [<port>]\n'` shows the race is still there.
