# Pin the web server's guard against python's `//` open redirect with an end-to-end handler test

**Complexity: 1/10** — no production lines or files, 5 requirements, 1 test scenario (p=3.10)

## Goal

The `serve-web` request handler reduces a request target that starts with `//` to a single `/` before the directory redirect copies the target into `Location`. That keeps a crafted link such as `http://<host>:<port>//evil.example/%2f..` from being answered with `Location: //evil.example/%2f../`, which a browser would follow to another host (CPython's CVE-2021-28861). Today only the helper `normalizedTarget` is unit-tested, so a refactor that hands `request.url` straight to the handler keeps every test green and reopens the redirect. This change adds one end-to-end handler test that sends the raw target to a running server and pins the redirect's `Location`, and states the guarantee in the spec.

## Requirements

1. A raw `GET //evil.example/%2f..` against a served directory answers `301` (entry: "Assert the status is `301`").
2. That response's `Location` header is exactly `/evil.example/%2f../`, starting with a single `/` (entry: "the `Location` header is exactly `/evil.example/%2f../` and so starts with a single `/`").
3. The request's log line names the target as sent, `"GET //evil.example/%2f.. HTTP/1.1" 301 -` (entry: "`output.at(-1)` contains the request line as sent").
4. The new test fails when `requestHandler` passes `request.url ?? '/'` in place of `normalizedTarget(request.url ?? '/')` (entry: "Confirm the new case fails when `requestHandler` … passes `request.url ?? '/'`").
5. The serve-web spec states that a target starting with `//` is redirected to a path on the same server, never to another host.

## Design decisions

- No production code changes; the guard already exists and only its use is unpinned (entry: "No production code changes").
- Send the target through `rawGet`, which uses `request` from `node:http`, because `fetch` would normalize `//evil.example` into a different URL before it reaches the server (entry; see [Assumption 3](#assumptions)).
- Extend `rawGet` to resolve with the `location` header as well, rather than add a sibling helper, so the existing `..` refusal test keeps calling it unchanged.
- Place the case under `describe('refusals')`, beside `keeps a path with .. inside the served directory`, as the entry proposes.

## Preserved behavior

1. A leading run of slashes is reduced to one by the helper; a regression would let `normalizedTarget('//evil.example/x')` return the target unchanged. Pinned by `reduces leading slashes to one` in `src/serve-web/translate-path.test.ts`.
2. A directory requested without its trailing slash is redirected with the slash added and the query kept; a regression would drop the query or the slash. Pinned by `redirects a directory without its trailing slash, keeping the query` in `src/serve-web/handler.test.ts`.
3. A raw `..` target never leaves the served directory and is logged as sent; a regression would serve `outside.txt`. Pinned by `keeps a path with .. inside the served directory` in `src/serve-web/handler.test.ts`, which also calls `rawGet`.

## Assumptions

1. `src/serve-web/handler.ts:131` builds the exchange with `target: normalizedTarget(request.url ?? '/')`, and `redirectToDirectory` at `src/serve-web/handler.ts:86` copies `exchange.target` into `Location`.
2. `src/serve-web/translate-path.ts:43` `normalizedTarget` returns `/${target.replace(/^\/+/, '')}` for a target starting with `//`, giving `/evil.example/%2f..`; `translatePath` then decodes it to `/evil.example//..`, which `path.posix.normalize` reduces to the served root, a directory, and `endsWithSlash` sees `..` at the end, so the handler redirects.
3. `src/serve-web/handler.test.ts:35` `rawGet` calls `request({ host: '127.0.0.1', port, path: target }, …)`, which sends `path` on the request line unchanged.
4. `requestLine` at `src/serve-web/handler.ts:32` logs `request.url`, the raw target, not the normalized one.

## Existing functionality

1. `rawGet` in `src/serve-web/handler.test.ts:35` sends a raw target and resolves with status and body; it is extended here.
2. `start` in `src/serve-web/handler.test.ts:14` runs the server over the fixture `site` and collects log lines in `output`; it is reused as is.

## Implementation steps

1. In `src/serve-web/handler.test.ts`, extend `rawGet`'s resolved value with `location: response.headers.location`, then add `never redirects a // target to another host` under `refusals`, asserting the three observable results above. Build with `$janissary/scripts/run.mjs check-diff`.
2. Temporarily change `src/serve-web/handler.ts:131` to pass `request.url ?? '/'`, run the new test and confirm it fails with `Location` `//evil.example/%2f../`, then restore the line exactly.
3. In `product/specs/serve-web.md`, extend the trailing-slash redirect bullet under **What the server serves** to say a path starting with `//` is redirected to a path on the same server, never to another host.

## Tests

- `src/serve-web/handler.test.ts`, `never redirects a // target to another host`: covers Requirements 1, 2 and 3, and Requirement 4 by the temporary mutation in step 2.

## Out of scope

- Other open-redirect shapes, such as a backslash-prefixed target or a target that some future client normalizes differently.
- The `CONNECT` and unknown-method entry in the pull request backlog.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (`npm --silent run check:diff -- --quiet`). Then, with step 2's mutation applied, run `npx vitest run src/serve-web/handler.test.ts -t "another host"` and see it fail on the `Location` assertion with `//evil.example/%2f../`; restore the line and see it pass. Manually, `serve-web <dir>` then `curl -si --path-as-is 'http://127.0.0.1:<port>//evil.example/%2f..'` shows `HTTP/1.1 301` and `Location: /evil.example/%2f../`; a `Location` starting with `//` would show the guard is gone.
