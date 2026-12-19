# Leave a startup line that wraps onto the cursor row unread in the serve tab's port scan

**Complexity: 2/10** — ~3 added lines in 1 file, 4 requirements, 4 test scenarios (p=3.90)

## Goal

The serve tab reads python's port from the client terminal's finished rows and joins a wrapped row to the one before it. The row the cursor sits on is skipped as unfinished, but the logical line above it is treated as finished even when it continues onto that cursor row. In a narrow tab where a write ends partway through python's port digits, the first row's partial text, such as `port 5` of `port 51234`, matches and is sent as the port. The server keeps the first report and refuses every later one, so the row and its three buttons show a wrong URL for the life of the tab. Treating a logical line that continues onto the cursor row as unfinished stops a half-written line from passing for a finished one.

## Requirements

1. A startup line wrapped across two finished rows reads as one line and yields its whole port, from the scan's existing promise that "a startup line wider than the terminal still reads whole".
2. A startup line whose continuation sits on the row the cursor is on yields no port, from the backlog entry's "a half-written wrapped line can no longer pass for a finished one".
3. The same wrapped line yields its full port once a following row is finished, from the backlog entry's "the same line reads its full port once a following row is finished".
4. An unwrapped finished startup line yields its port as today, from the backlog entry's "an unwrapped finished startup line reads as today".

## Design decisions

- After the loop over finished rows, check the cursor row; when it is a wrapped continuation, return no port for the trailing logical line instead of matching it (Assumption 1, Assumption 2). A later scan, run after each write, reads it once the line ends.
- A logical line the loop already closed with a later non-wrapped row is matched as today, so earlier finished lines are unaffected.
- Leave which line the port is read from unchanged; anchoring the match on python's `Serving` line is the next backlog entry's repair.
- Test the scan directly with a small fake buffer, the narrowest layer that shows the behavior, since the hook test's fake terminal never wraps (Assumption 4).

## Preserved behavior

1. The hook sends exactly one port intent once a startup line written in two chunks is finished, and none before. Pinned by `useServeTerminal` › `sends one port intent once the startup line, written in two chunks, is finished` in `web/src/plugins/serve/useServeTerminal.test.ts`.
2. The hook sends no port intent when the payload already has a port. Pinned by `useServeTerminal` › `sends no port intent when the payload already has one` in `web/src/plugins/serve/useServeTerminal.test.ts`.

## Assumptions

1. The scan skips only the cursor row and matches the trailing logical line unconditionally: `web/src/plugins/serve/scan-port.ts:10` `const finished = buffer.baseY + buffer.cursorY;` and `:24` `return reportedPort(logical);`.
2. A row xterm wrapped from the one above carries `isWrapped`: `web/src/plugins/serve/scan-port.ts:16` `if (line.isWrapped) {`.
3. The server accepts the first port report only: `src/plugins/serve/intents.ts:51` `if (payload.port !== undefined) return { stored: false };`.
4. The hook's fake terminal never marks a row wrapped: `web/src/plugins/serve/useServeTerminal.test.ts:29` `isWrapped: false`.
5. The hook rescans after every write and stops after its first send: `web/src/plugins/serve/useServeTerminal.ts:62` `terminal.write(data, scan)` and `:59` `portSent = true;`.

## Existing functionality

1. `scanReportedPort` in `web/src/plugins/serve/scan-port.ts:8`; the fix extends its tail.
2. `reportedPort` in `src/plugins/serve/shared.ts:76` matches a logical line; reused unchanged.

## Implementation steps

1. In `scanReportedPort` in `web/src/plugins/serve/scan-port.ts`, after the loop, read the cursor row with `buffer.getLine(buffer.baseY + buffer.cursorY)`; when it has `isWrapped` set, return undefined rather than matching the trailing logical line. Update the function's comment to say a line that wraps onto the cursor row is left for a later scan. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Add `web/src/plugins/serve/scan-port.test.ts` with the cases below. Build command: `$janissary/scripts/run.mjs check-diff`.

Observable example: in a docked serve tab narrow enough that `Serving HTTP on :: port 51234 (http://[::]:51234/) ...` wraps after `port 5`, a write ending on the wrapped row no longer stores port 5; the URL appears as `http://localhost:51234` once the line is finished.

## Tests

`web/src/plugins/serve/scan-port.test.ts`, `scanReportedPort`, with a fake buffer of `baseY`, `cursorY`, and `getLine` rows carrying `isWrapped` and `translateToString`:

- A startup line wrapped across two finished rows, cursor on a later empty row, yields 51234 (Requirement 1).
- The same line whose continuation row is the cursor row yields undefined (Requirement 2).
- The same line, with the continuation finished and a further row under the cursor, yields 51234 (Requirement 3).
- An unwrapped finished startup line yields 51234 (Requirement 4).

## Out of scope

- Reading the port only from python's `Serving` line; that is the next backlog entry.
- The other entries of the pull request backlog.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Manually, in a scratch instance, dock a serve tab narrow enough that python's startup line wraps inside its port digits, run `serve web` from a shell, and confirm the row shows the URL with the full port that python's startup line prints. A failure shows as a URL with a truncated port, such as `http://localhost:5`.
