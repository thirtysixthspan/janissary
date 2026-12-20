# Make the serve-web handler's `..` traversal test send the traversal to the server

**Complexity: 2/10** — test-only change with no production lines or files, 6 requirements across 4 traversal targets (p=3.54)

## Goal

The handler test `keeps a path with .. inside the served directory` is meant to prove that a `..` in a request target cannot reach a file outside the served directory. It fetches `/%2e%2e/outside.txt` with `fetch`, but the WHATWG URL parser behind `fetch` treats `%2e%2e` as a `..` segment and sends `/outside.txt`, so the server never sees a traversal and the asserted `404` would come back whatever the server did with one. This change makes the test put the traversal targets on the wire exactly as written and check the server's answer, so a regression in the `..` handling fails a handler-level test rather than only the word-level unit test in `src/serve-web/translate-path.test.ts`.

## Requirements

1. The traversal test sends each target to the server unnormalized, by a request that does not pass through the WHATWG URL parser. From the entry: "replace the `fetch` ... with a request that sends the target exactly as written".
2. The test covers the targets `/../outside.txt`, `/%2e%2e/outside.txt`, `/sub/..%2f..%2foutside.txt`, and `/%2E%2E%2Foutside.txt`, with `outside.txt` written in the served directory's parent. From the entry: "Loop over `/../outside.txt`, `/%2e%2e/outside.txt`, `/sub/..%2f..%2foutside.txt`, and `/%2E%2E%2Foutside.txt`".
3. For each target the answer's status is `404`. From the entry: "assert the status is `404`".
4. For each target the answer's body does not contain `outside`. From the entry: "the body does not contain `outside`".
5. For each target the last logged request line names that target exactly as sent, proving the server received the traversal. From the entry: "check that the logged request line in `output` shows the target as sent".
6. The raw-request helper is small and local to the test file. From the entry: "Keep the helper small and local to the test file."

## Design decisions

- Send the request with `request` from `node:http`, given `host`, `port` and `path`, rather than a raw `node:net` socket. Node's client writes `path` into the request line verbatim and does not normalize dot segments (see [Assumption 1](#assumptions)), and it parses the response for us, which keeps the helper short.
- Read the port from the running `server`'s address in the helper rather than changing `start()`, so the other cases' use of `start()` stays untouched.
- Match the logged line with a string built from the target, `"GET <target> HTTP/1.1" 404 -`, checked with `toContain` on `output.at(-1)`, because the handler logs `request.url` as received (see [Assumption 2](#assumptions)).
- Do not create `sub` in the served directory: the target `/sub/..%2f..%2foutside.txt` decodes to `/sub/../../outside.txt`, whose dropped `..` parts leave only `outside.txt`, and that path must still answer `404`.
- No spec change: `product/specs/serve-web.md:61` already states that `..` parts are dropped and a path that would still lead outside answers `404`, and the server's behavior does not change.

## Preserved behavior

1. A dot-name component in a request still answers `404` without the file's contents; the regression to prevent is a `.env` or `.git` file being served. Pinned by `refuses every dot-name component` in `src/serve-web/handler.test.ts`.
2. A symbolic link at any component still answers `404` and its target is never read; the regression to prevent is a link to a file outside the served directory being followed. Pinned by `refuses a symbolic link at any component, inside or outside, and never reads its target` in `src/serve-web/handler.test.ts`.
3. The word-level translation still drops `..` parts; the regression to prevent is a `..` word surviving into the resolved path. Pinned by the cases in `src/serve-web/translate-path.test.ts`.

## Assumptions

1. Node's HTTP client sends `path` unchanged in the request line and only rejects characters that are invalid in a request target, which none of the four targets contain; Node is `v24.22.2` here.
2. The handler logs the raw request target: `src/serve-web/handler.ts:34` `return \`${request.method ?? ''} ${request.url ?? ''} HTTP/${request.httpVersion}\`;`, and the request line is the last line written for an error, after the `code 404` line (`src/serve-web/handler.ts:46` `log(exchange, errorMessage(status, message));` then `sendHead`).
3. `translatePath` decodes before normalizing, so `%2e%2e` and `%2F` become `..` and `/` before the `..` parts are dropped: `src/serve-web/translate-path.ts:47` `const decoded = unquote(targetPath(target));`.
4. The test's `server` and `output` are module-level and set by `start()`: `src/serve-web/handler.test.ts:16` `server = await run([site, '0'], { write: (text) => { output.push(text); }, exit: () => {} });`.

## Existing functionality

1. The `start()` helper and the `beforeEach`/`afterEach` fixture in `src/serve-web/handler.test.ts:14` (`async function start(): Promise<string>`) provide the served directory, its parent `base`, the running server and the captured log, and the new helper reuses them.
2. The loop-over-targets shape with a per-target status message, as in `refuses every dot-name component` at `src/serve-web/handler.test.ts` (`expect(response.status, target).toBe(404);`), is the pattern the rewritten case follows.

## Implementation steps

1. In `src/serve-web/handler.test.ts`, import `request` from `node:http` and add a local helper, for example `rawGet(target)`, that sends a `GET` for `target` to `127.0.0.1` on the running server's port and resolves to the response's status and body text. Then rewrite `keeps a path with .. inside the served directory` to write `outside.txt` in `base`, start the server, and for each of the four targets assert a `404` status, a body without `outside`, and that `output.at(-1)` contains `"GET <target> HTTP/1.1" 404 -`, each assertion carrying the target as its message. Build: `$janissary/scripts/run.mjs check-diff`. Example failure if the server let `/../outside.txt` through: `/../outside.txt: expected 200 to be 404`.

## Tests

- `src/serve-web/handler.test.ts`, `keeps a path with .. inside the served directory`: for each of `/../outside.txt`, `/%2e%2e/outside.txt`, `/sub/..%2f..%2foutside.txt` and `/%2E%2E%2Foutside.txt`, the status is `404` (Requirement 3), the body has no `outside` (Requirement 4), and the logged request line names the target as sent (Requirements 1, 2 and 5).
- To show the test now reaches the server's traversal handling, temporarily switch off all three guards that keep a `..` inside the served directory: `translatePath` dropping `..` words, its dot-name rule refusing `..`, and the `insideRoot` check in `resolveTarget` (`src/serve-web/target.ts`), and confirm the rewritten case fails while the old `fetch` version would not have; revert before committing.

## Out of scope

- Changing the server's traversal handling, `translatePath`, or any other handler case.
- Covering encodings beyond the four listed targets, such as overlong UTF-8 or backslash separators.
- The other entries in `product/backlog/pull-request.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm `src/serve-web/handler.test.ts` passes. Then run `npx vitest run src/serve-web/handler.test.ts` with the server temporarily changed to switch off all three guards that keep a `..` inside the served directory: `translatePath` dropping `..` words, its dot-name rule refusing `..`, and the `insideRoot` check in `resolveTarget` (`src/serve-web/target.ts`), and confirm the traversal case fails naming a target such as `/../outside.txt`; if it still passes, the request is not reaching the server unnormalized. Revert those changes.
