# fix(serve-web): answer CONNECT with python's 501 and scope the 501 claim to methods Node parses

**Complexity: 3/10** — ~25 added lines across 2 files, 6 requirements, 2 test scenarios (p=4.55)

## Goal

The serve-web spec, the pull request description, and requirement 11 of the completed serve-web plan all promise that every method other than `GET` and `HEAD` gets python's `501` page and a logged line. Two cases break that promise. `node:http` hands a `CONNECT` request to the server's `connect` event, which `run` never listens for, so the connection closes with no answer and no log line. A method name Node's parser does not know, such as `FOO`, gets Node's bare `400`. This fix answers `CONNECT` with the same `501` page and log lines as `POST`, and corrects the spec and description so they say that a method name the parser rejects falls under the existing malformed-request exception.

## Requirements

1. A `CONNECT` request answers `HTTP/1.1 501 Not Implemented` with python's error page carrying `Message: Unsupported method ('CONNECT').` (backlog entry: "Deliver the plan's `501` for a `CONNECT` request").
2. The `CONNECT` response carries `Connection: close`, `Content-Type: text/html;charset=utf-8`, and a `Content-Length` matching the body, as `sendError` sends for the `POST` 501, and the server then closes the connection (backlog entry Proposal).
3. A `CONNECT` request logs `code 501, message Unsupported method ('CONNECT')` and then `"CONNECT <target> HTTP/<version>" 501 -`, in that order (backlog entry: "no log line" named as the defect).
4. A request whose method name Node's parser does not know, such as `FOO`, gets a bare `400` and leaves no log line, and the spec says so (backlog entry: "a method name Node's parser does not know, such as `FOO`, gets Node's bare `400`").
5. The spec's `501` bullet says it covers every other method Node's HTTP parser recognizes, `CONNECT` included (backlog entry: "correct the serve-web spec").
6. The pull request description's "any other method gets a `501`" sentence is narrowed the same way (backlog entry: "and the pull request description").

## Design decisions

- The `CONNECT` answer is built by a function exported from `src/serve-web/handler.ts`, so the error page and log line code stays beside `sendError` (backlog entry Proposal). `run` in `src/serve-web/run.ts` registers it as the server's `connect` listener.
- The response is written by hand on the raw socket, because Node gives a `connect` listener no `ServerResponse`. It reuses `errorPage`, `errorMessage`, `requestMessage`, and `logLine`, and adds a `Date` header as Node does for every ordinary response, so it matches the `POST` 501's headers.
- An unknown method name keeps Node's bare `400`: it is rejected by the parser before any handler runs, the same path the spec already documents for a request too malformed to parse ([Assumption 2](#assumptions)).
- `src/serve-web/` keeps importing only `node:` built-ins and its own siblings, as `eslint.config.mjs` requires.

## Preserved behavior

1. `POST` still answers `501` with the unsupported-method page and logs the error line; pinned by `answers POST with 501 and the unsupported-method message, logged` in `src/serve-web/handler.test.ts`.
2. A missing path still logs its `code 404` line before the request line; pinned by `answers a missing path with python's 404 page and logs the error line first` in `src/serve-web/handler.test.ts`.
3. A server error after listening is still logged and the server keeps serving; pinned by `logs a server error raised after listening and keeps serving` in `src/serve-web/run.test.ts`.

## Assumptions

1. Without a `connect` listener Node closes a `CONNECT` connection unanswered: `src/serve-web/run.ts:56` `createServer(requestHandler(path.resolve(directory), io.write))` registers only a `request` listener.
2. Node's parser rejects an unknown method name with a bare `400` before the `request` event, and the spec already covers such requests: `product/specs/serve-web.md:66` "A request too malformed for the server to parse gets a bare `400 Bad Request` and leaves no line."
3. The `501` page text and status phrase already exist: `src/serve-web/pages.ts:8` `501: { phrase: 'Not Implemented', explain: 'Server does not support this operation' }`.

## Existing functionality

1. `sendError` in `src/serve-web/handler.ts:46` writes the error line, then the request line, then the page with `Connection: close`, `Content-Type: text/html;charset=utf-8`, and `Content-Length`; the `CONNECT` answer follows the same order and headers.
2. `logLine`, `errorMessage`, and `requestMessage` in `src/serve-web/log.ts:32-42` format both log lines.
3. `errorPage` and `statusPhrase` in `src/serve-web/pages.ts:24-28` give the body and the status phrase.

## Implementation steps

1. In `src/serve-web/handler.ts`, export a `connectHandler(write)` that returns a `(request, socket)` listener. It logs `code 501, message Unsupported method ('CONNECT')` and `"CONNECT <request.url> HTTP/<httpVersion>" 501 -` with the socket's remote address, writes `HTTP/1.1 501 Not Implemented` with `Date`, `Connection: close`, `Content-Type`, and `Content-Length` headers and `errorPage(501, …)` as the body, then ends the socket. In `src/serve-web/run.ts`, register it with `server.on('connect', connectHandler(io.write))`. Build: `$janissary/scripts/run.mjs check-diff`.
2. Add the two tests below to `src/serve-web/handler.test.ts`. Build: `$janissary/scripts/run.mjs check-diff`.
3. Update `product/specs/serve-web.md` under **What the server serves** and the log paragraph, then correct the pull request description's sentence after the push.

## Tests

In `src/serve-web/handler.test.ts`, under `errors`, using a raw `node:net` socket:

- `answers CONNECT with 501 and the unsupported-method message, logged`: sends `CONNECT example.com:443 HTTP/1.1` with `Host: example.com:443`, asserts a `HTTP/1.1 501 Not Implemented` status line, `Unsupported method ('CONNECT')` in the body, and the error line followed by `"CONNECT example.com:443 HTTP/1.1" 501 -` as the last two log lines.
- `answers a method name the parser does not know with a bare 400 and no log line`: sends `FOO / HTTP/1.1`, asserts a `HTTP/1.1 400` status line and that no line was logged after the startup line.

## Out of scope

- Answering an unknown method name with `501`: Node's parser rejects it before any handler runs, and the spec already treats unparseable requests as a bare `400`.
- User and developer documentation under `documentation/`.

## Verification

- `npm --silent run check:diff -- --quiet` passes.
- Manually: `curl -si -X CONNECT --request-target example.com:443 <url>` against a running `serve-web` answers `501` and the terminal shows both log lines.
