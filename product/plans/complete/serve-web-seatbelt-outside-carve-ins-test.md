# Verify that a sandboxed serve-web serves no file from outside its carve-ins

**Complexity: 1/10** — no production code, 5 requirements, 3 test scenarios in one opt-in test file (p=3.35)

## Goal

PR #2664's plan requires the opt-in Seatbelt test to show that a sandboxed `serve-web` "is refused reading a file outside its carve-ins" (requirement 29's test scenario). The second case in `src/sandbox/serve-web.sandbox.test.ts` instead expects the server to exit at startup with `Cannot serve <dir>: not a directory.`, which cannot happen: the profile allows metadata reads throughout `$HOME`, so the server's `stat` succeeds and it starts listening. The case then waits out its 60-second timeout and leaves the sandboxed server running. This change rewrites the case so it starts the server on a directory outside the carve-ins, fetches through it, and asserts that no file content comes back, so the confinement promise has a test and the test no longer hangs.

## Requirements

1. A workspaced `serve-web` started on a directory under `$HOME` outside every carve-in starts and prints its startup line (backlog entry: "the profile allows `file-read-metadata` throughout `$HOME`, so the server's `stat` succeeds, it starts listening").
2. A request for `/` to that server answers `404` and its body does not contain the directory's `index.html` content (backlog entry: "fetch `http://127.0.0.1:<port>/` and `/index.html`, and assert each answers `404` and that the body does not contain `outside the carve-ins`").
3. A request for `/index.html` to that server answers `404` and its body does not contain the file's content (same source).
4. The test kills the server it started whether its assertions pass or fail (backlog entry: "with `run.session.kill()` in a `finally` as the first case does").
5. The case's name says what it checks (backlog entry: "Rename the case to say what it now checks, for example `serves no file from a directory outside its carve-ins`").

## Design decisions

- The case reuses the file's `startServer` and `startupPort` helpers rather than adding new ones, since the first case already starts and reaches a sandboxed server the same way (Existing functionality 1).
- Both `/` and `/index.html` are fetched: `/` goes through `indexFile`, which finds `index.html` by `lstat` and then fails to open it, and `/index.html` goes through `resolveTarget` and `sendFile` directly, so each read path the handler has for a file is covered (Assumptions 2 and 3).
- The assertion is on status `404` and on the absence of the file's text, not on the error page's exact wording, because the property under test is that no content leaks; the error page wording is pinned by the handler's own tests.
- The first case stays unchanged.

## Preserved behavior

1. A sandboxed server started on a directory inside the clone starts, prints its startup line, and serves its file. The regression that must never occur: the carve-ins narrowed so a workspaced web server tab cannot serve the clone. Pinned by `starts, prints its startup line, and serves a file from the clone` in `src/sandbox/serve-web.sandbox.test.ts`.

## Assumptions

1. Metadata reads are allowed throughout `$HOME` while content reads there are denied with `EPERM`: `src/sandbox/profile.ts` `(allow file-read-metadata (subpath (param "HOME")))` and `(deny file-read-data file-read-xattr (subpath (param "HOME")))`, shown by `a non-secret $HOME read outside any carve-in reports EPERM, not ENOENT` in `src/sandbox/live.sandbox.test.ts:160`.
2. The startup check uses `stat` only, so it passes for the outside directory: `src/serve-web/run.ts:20` `const stats = await stat(directory);`.
3. `indexFile` and `resolveTarget` use `lstat`, and `sendFile` answers `404` when `open` fails: `src/serve-web/target.ts:13` `const stats = await lstat(entryPath);` and `src/serve-web/handler.ts:69` `handle = await open(filePath, constants.O_RDONLY | NO_FOLLOW);` followed by `sendError(exchange, 404, NOT_FOUND);`.

## Existing functionality

1. `startServer` and `startupPort` in `src/sandbox/serve-web.sandbox.test.ts:14` and `:24` start a workspaced `serve-web` through `spawnPty` and read its port from the startup line; the new case reuses both.
2. The `outside` directory with its `index.html` reading `outside the carve-ins` is already created under `$HOME` in the file's `beforeEach` (`src/sandbox/serve-web.sandbox.test.ts:44`) and removed in `afterEach`.

## Implementation steps

1. In `src/sandbox/serve-web.sandbox.test.ts`, replace the `is refused a directory outside its carve-ins` case with `serves no file from a directory outside its carve-ins`. It starts the server with `startServer(workspaceDir, outside)`, waits for `startupPort(run)`, fetches `/` and `/index.html` from `http://127.0.0.1:<port>`, and expects each to answer `404` with a body that does not contain `outside the carve-ins`, killing the session in a `finally`. Update the file's leading comment to mention that the server cannot read outside its carve-ins. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `product/specs/serve-web.md`, extend the sandbox paragraph to say that a confined server answers not found for a file its shell could not read. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/sandbox/serve-web.sandbox.test.ts` (opt-in `npm run test:sandbox`, macOS host outside an already-sandboxed workspace): the rewritten case covers requirements 1 to 5 — the startup line is awaited (1), `/` answers `404` without the content (2), `/index.html` answers `404` without the content (3), the session is killed in `finally` (4), and the case carries its new name (5).

## Out of scope

- The handler containment check, the traversal test, the `bin/serve-web` usage test, and the description anchors, which are separate backlog entries.
- Running the Seatbelt project in CI.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. On a macOS host, outside any sandboxed workspace, run `npm run test:sandbox -- src/sandbox/serve-web.sandbox.test.ts`: both cases pass within seconds, and no `serve-web` process is left running afterwards (`pgrep -fl serve-web` shows none). A failure shows as a `200` or a body containing `outside the carve-ins`, which would mean the confined server read a file outside its carve-ins.
