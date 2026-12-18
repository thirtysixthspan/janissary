# Harden the compare script's static file server

**Complexity: 2/10** — ~6 production lines in one file, 4 requirements, 4 test scenarios (p=4.03)

## Goal

`scripts/demo-janus-compare.mjs` serves `demo/janus/` from an ephemeral loopback HTTP server while it drives an attached browser. Its request handler decodes the URL pathname and checks it lexically against the served directory before handing it to `fs.readFile`. A percent-encoded null byte survives the check, and `fs.readFile` rejects it synchronously inside the handler, so one malformed request kills the compare run after all its rendered rows are computed. Guard the decoded pathname and pin the server's served-file boundary with a direct test.

## Requirements

1. A request whose decoded pathname contains a null byte is answered with 400 before any filesystem call.
2. A request whose path resolves outside the served root is still answered with 403.
3. A request for an existing file under the root is answered 200 with that file's bytes and content type.
4. A malformed request never throws out of the handler: the server keeps answering requests afterwards.

## Design decisions

1. Guard the decoded pathname with `pathname.includes('\0')` immediately after `decodeURIComponent`, before `path.resolve` and `fs.readFile`; the existing 400 for an undecodable path returns at the same point.
2. Keep the lexical containment check unchanged — `path.resolve` plus the `` `${directory}${path.sep}` `` prefix — because that is the boundary requirement 2 pins.
3. Test through a real ephemeral server and `fetch` instead of stubbing `http` or `fs`, so the handler, the containment check, and the status codes are exercised together; close the server in `finally`.
4. The escaping request must survive WHATWG URL normalization to reach the handler, so it encodes the separator (`/..%2fscripts/demo-janus-compare.mjs`), not the dots (`/%2e%2e/…`, which the URL parser itself resolves before sending).
5. Symlinks inside the served tree are still followed by `fs.readFile`; that is documented in the test, not changed here.

## Preserved behavior

1. Files under the served root keep being served with their MIME type, and `startStaticServer` still resolves the root once and listens on an ephemeral `127.0.0.1` port. The existing `demo/janus reference comparison` group in `scripts/demo-janus.test.mjs` pins the script's exports and contract.
2. An undecodable pathname keeps its 400 response.

## Assumptions

1. `scripts/demo-janus-compare.mjs:278` `export async function startStaticServer(root)` is the only static server in the repository.
2. Node's `fs.readFile` throws `ERR_INVALID_ARG_VALUE` synchronously for a path containing a null byte; the new test fails on the current code for exactly that reason.
3. The Vitest `server` project includes `scripts/**/*.test.mjs` (`vitest.config.ts:14`), so the test runs under `check-diff`.

## Existing functionality

1. `startStaticServer` already answers 400 for an undecodable pathname and 403 for an escaped one (`scripts/demo-janus-compare.mjs:282-294`); the fix extends the same response pattern rather than adding a new mechanism.

## Implementation steps

1. In `startStaticServer` (`scripts/demo-janus-compare.mjs`), after decoding, return 400 when the pathname contains a null byte. Run `$janissary/scripts/run.mjs check-diff`.
2. In the `demo/janus reference comparison` group (`scripts/demo-janus.test.mjs`), import `startStaticServer` and add one async test that serves `demo/janus`, asserts 200 for `index.html`, 403 for `/..%2fscripts/demo-janus-compare.mjs`, 400 for `index.html%00`, and 200 again afterwards, closing the server in `finally`. Run `$janissary/scripts/run.mjs check-diff`.
3. Add the served-file boundary paragraph to `product/specs/janus-demo.md`.

## Tests

- `scripts/demo-janus.test.mjs`, `demo/janus reference comparison` group: one test covering requirements 1–4. On the current code the null-byte request throws out of the handler instead of answering 400, which fails the test.

## Out of scope

- Following or refusing symlinks inside the served tree.
- Changing the 403 containment rule, the MIME table, or the server's lifecycle.
- Wiring the compare script into CI.

## Verification

- `$janissary/scripts/run.mjs check-diff` passes.
- Manual: run the new test alone before the guard and confirm it fails on the null-byte request; after the guard it passes and the follow-up request still gets 200.
