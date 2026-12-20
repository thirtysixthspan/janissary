# Log a serve-web server error raised after listening instead of exiting

**Complexity: 2/10** — ~12 added lines in 1 file, 5 requirements, 2 scenarios (p=4.13)

## Goal

`run` in `src/serve-web/run.ts` registers its listen-failure `error` listener with `once` and never removes it, so the first server error after `listen` succeeds, such as an `accept` failure under file-descriptor exhaustion, prints `Cannot listen on port <port>: …` and exits status 1. That closes a tab whose server was already serving and blames the port for an unrelated failure. The listen-failure handler should apply only until the server is listening; after that, a server error should be logged as one line and the server should keep serving.

## Requirements

1. A server error before listening still prints `Cannot listen on port <port>: <reason> (<code>).` and exits status 1 ("keep the listen-failure handler only until `listen` succeeds").
2. A server error after listening sets no exit status ("does not exit").
3. A server error after listening prints no `Cannot listen` line ("stop treating a post-listen server error as a listen failure").
4. A server error after listening writes one line in python's log shape, `- - - [dd/Mon/yyyy hh:mm:ss] Server error: <reason> (<code>)`, with control characters escaped ("writes one escaped line in python's error-log shape, built with `logLine`").
5. After such an error the server still answers requests ("the server still answers a request").

## Design decisions

- Name the listen-failure listener and remove it with `server.off('error', …)` in the `listen` callback before writing the startup line, then attach a persistent `server.on('error', …)` logger, as the entry's proposal says. See Assumption 1.
- Share the reason-and-code text between the listen failure and the post-listen line through one small helper in `run.ts`, so both name a system error the same way (`address already in use (EADDRINUSE)`, `too many open files (EMFILE)`).
- Build the line with `logLine('-', …, new Date())` from `src/serve-web/log.ts`, whose `escapeControl` keeps an error message from driving the terminal. The client address is `-` because the error belongs to no connection. The message is prefixed `Server error:` so the line says what it reports.

## Preserved behavior

1. A port that is already held still prints exactly `Cannot listen on port <port>: address already in use (EADDRINUSE).` and records exit status 1; a regression would be the listener being removed or replaced before `listen` fails. Pinned by `prints one line and exits 1 when the port is held` in `src/serve-web/run.test.ts`.
2. A successful start still writes exactly the startup line and no exit status. Pinned by `defaults to a system-assigned port and names it in the startup line` in `src/serve-web/run.test.ts`.

## Assumptions

1. Node's `net.Server` emits `error` on the server for an `accept` failure after listening and keeps its listening handle, so a logged error leaves the server serving.
2. `src/serve-web/` imports only `node:` built-ins and its siblings, as lint enforces (`AGENTS.md` project structure), so the change uses only `./log.js` and `node:util`.

## Existing functionality

1. `src/serve-web/run.ts:27` `listenFailure(port, error)` already turns an errno into `getSystemErrorMessage(error.errno)` text with the code; its reason text is reused.
2. `src/serve-web/log.ts:32` `logLine(address, message, date)` writes python's `<client> - - [<date>] <message>` line with control characters escaped.

## Implementation steps

1. In `src/serve-web/run.ts`, extract the reason-and-code text from `listenFailure` into a helper, name the listen-failure listener, register it with `once`, remove it with `server.off` in the `listen` callback, and attach a persistent `error` listener that writes `logLine('-', 'Server error: <reason> (<code>)', new Date())`. Example line: `- - - [20/Dec/2026 10:00:00] Server error: too many open files (EMFILE)`. Build: `$janissary/scripts/run.mjs check-diff`.
2. Add the test case below to `src/serve-web/run.test.ts`. Build: `$janissary/scripts/run.mjs check-diff`.
3. Update the failure list in `product/specs/serve-web.md` to say that an error after listening is logged and the server keeps serving.

## Tests

- `src/serve-web/run.test.ts`, new case `logs a server error raised after listening and keeps serving`: start with `run([base], io)`, emit `error` with an `EMFILE` errno error on the returned server, then assert no exit code was recorded (Requirement 2), no `Cannot listen` text (Requirement 3), a line matching `- - - [<date>] Server error: too many open files (EMFILE)` (Requirement 4), and a `GET /` answered `200` (Requirement 5).
- Requirement 1 is covered by the existing held-port case (Preserved behavior 1).

## Out of scope

- Rate-limiting a persistent error that repeats in the log.
- Other backlog entries on this PR.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Descriptor exhaustion cannot be produced reliably by hand, so the manual check is to run the new test against the unfixed `run.ts`: it fails, with `Cannot listen on port 0: too many open files (EMFILE).` in the output and exit codes `[1]`, then passes with the fix.
