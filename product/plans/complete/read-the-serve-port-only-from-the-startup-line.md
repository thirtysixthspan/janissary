# Read the serve tab's port only from python's startup line

**Complexity: 2/10** — ~6 added lines, 2 files, 4 requirements, 4 scenarios (p=4.20)

## Goal

While a web server tab's payload has no port, the client reads the port from the server's output and stores the first match as the tab's URL. Today any finished row containing `port <digits>` matches, and python writes a malformed request's raw request line into that same output, so when the startup line is not the first row matched, a network client can choose the port the tab's row shows and its three buttons open. Anchoring the match to python's `Serving` startup line means a logged request can never set the URL. Scope: the pull request backlog entry "Read the serve tab's port only from python's startup line, so a request line that a network client controls can never set the tab's URL."

## Requirements

1. A line that starts with `Serving` and names `port <n>`, with `n` from 1 to 65535, yields that port; CPython's `Serving HTTP on 0.0.0.0 port 51234 (http://0.0.0.0:51234/) ...` yields 51234. ("Read the serve tab's port only from python's startup line")
2. A logged malformed request, `code 400, message Bad request syntax ('GET /x port 4444 HTTP/1.1')`, yields no port. ("a request line that a network client controls can never set the tab's URL")
3. A request log line, `127.0.0.1 - - [01/Jan/2026 00:00:00] "GET /port 4444 HTTP/1.1" 400 -`, yields no port. (same)
4. A `Serving` line whose port is outside 1 to 65535, such as `port 0`, yields no port. (existing range rule in `isServePort`)

## Design decisions

- Anchor the match in `reportedPort` as `/^Serving\b.*\bport (\d+)/`, keeping the rest loose as the completed plan's "matched loosely as `port (\d+)`" decision intends, so a startup line that changes its middle still reads. (backlog entry Proposal; Assumptions 1, 2)
- Leave `scanReportedPort` as it is apart from its comment, which says only the startup line is read; it already passes each whole logical line, joined across wrapped rows, so a wrapped startup line still begins with `Serving`. (Assumption 3)

## Preserved behavior

1. The startup line written in two chunks sends one `port` intent once finished; a regression would be a lost or premature port. Pinned by `sends one port intent once the startup line, written in two chunks, is finished` in `web/src/plugins/serve/useServeTerminal.test.ts`.
2. A startup line wrapped across rows reads whole only once a later row is finished; a regression would read a half-written port. Pinned by `reads the full port once a row after the wrapped line is finished` in `web/src/plugins/serve/scan-port.test.ts`.
3. A request log line yields no port. Pinned by `reportedPort and serveUrl › reads the port from CPython's startup line` in `src/plugins/serve/shared.test.ts`.

## Assumptions

1. The server is launched directly in the tab's terminal as `python3 -I -m http.server --bind 0.0.0.0 --directory <dir> <port>`, so its startup line begins a row: `src/plugins/serve/command.ts:28` `['-I', '-m', 'http.server', '--bind', '0.0.0.0', '--directory', directory, port ?? '0']`.
2. CPython's `log_message` prefixes every request and error log line with the client address (`"%s - - [%s] %s\n" % (self.address_string(), ...)`), and tracebacks begin with `Traceback` or an exception name, so no logged request starts with `Serving`.
3. `scanReportedPort` calls `reportedPort` with whole logical lines: `web/src/plugins/serve/scan-port.ts:21` `const port = reportedPort(logical);`.

## Existing functionality

1. `isServePort` bounds the port to 1–65535 and is reused unchanged: `src/plugins/serve/shared.ts:35` `export function isServePort(value: unknown): value is number`.
2. `reportedPort` is the single home of the startup-line match and is the only function that changes: `src/plugins/serve/shared.ts:76` `export function reportedPort(line: string): number | undefined`.

## Implementation steps

1. In `src/plugins/serve/shared.ts`, anchor the regular expression in `reportedPort` to a line starting with `Serving`, and rewrite its comment to name the anchoring and the reason: request and error log lines start with the client address, so a request line a network client writes can never set the port. Update the comment on `scanReportedPort` in `web/src/plugins/serve/scan-port.ts` to say only the startup line is read. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Extend the `reportedPort` test as listed under Tests. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/plugins/serve/shared.test.ts`, `reportedPort and serveUrl › reads the port from CPython's startup line`: the startup line still yields 51234 (requirement 1); `Serving HTTP on 0.0.0.0 port 0 (http://0.0.0.0:0/) ...` yields undefined (requirement 4).
- `src/plugins/serve/shared.test.ts`, new `reportedPort and serveUrl › reads no port from a line a network client writes`: the `code 400, message Bad request syntax ('GET /x port 4444 HTTP/1.1')` row yields undefined (requirement 2); the `127.0.0.1 - - [01/Jan/2026 00:00:00] "GET /port 4444 HTTP/1.1" 400 -` row yields undefined (requirement 3). Both rows yield 4444 under the old unanchored match.

## Out of scope

- A Python older than the control-character escaping in `log_message` (gh-100001) writes a request's raw carriage return, which can redraw a row to start with `Serving`. The client still takes the first match from the top, so this matters only once the real startup line has left the scrollback. Closing it needs the plan's recorded upgrade path, a server that reports its own port in a fixed form.
- Any change to server-side port acceptance in `src/plugins/serve/intents.ts`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then, in a shell tab, run `serve web .` and confirm the row shows `http://localhost:<port>` matching the `Serving HTTP on 0.0.0.0 port <port>` line; send `printf 'GET /x port 4444 HTTP/1.1\r\n\r\n' | nc localhost <port>` and confirm the logged `code 400` line does not change the URL. Failure: no URL appears, or a reload after the request shows port 4444.
