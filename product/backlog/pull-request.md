<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Deliver the plan's Seatbelt verification that a sandboxed server is refused files outside its carve-ins, which the sandbox test currently asserts as a startup failure that cannot happen.

Existing Issue: The second case in the opt-in Seatbelt test expects `serve-web` pointed at a directory under `$HOME` outside every carve-in to exit 1 with `Cannot serve <dir>: not a directory.`, but the profile allows `file-read-metadata` throughout `$HOME`, so the server's `stat` succeeds, it starts listening and never exits, and the test waits out its 60-second timeout without killing the server it started. Severity: 5/10

Existing Risk: 5/10 - The first macOS run of `npm run test:sandbox` fails and leaves a sandboxed server running, and the plan's requirement 29 property, that a confined server cannot read outside its carve-ins, stays unverified by any test, so a later widening of the serve-web carve-ins could expose `$HOME` content to network clients unnoticed.

Proposal Risk: 2/10 - The test then proves the refusal by fetching through the running server, leaving only the usual opt-in gap that it runs on a macOS host and not in CI.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2664 "make the serve-web Seatbelt test check that a confined server cannot read a directory outside its carve-ins". In `src/sandbox/serve-web.sandbox.test.ts`, rewrite the `is refused a directory outside its carve-ins` case: start the server with `startServer(workspaceDir, outside)`, wait for its port with `startupPort(run)`, fetch `http://127.0.0.1:<port>/` and `/index.html`, and assert each answers `404` and that the body does not contain `outside the carve-ins`, with `run.session.kill()` in a `finally` as the first case does. This works because `stat` and `lstat` are allowed in `$HOME` (`(allow file-read-metadata (subpath (param "HOME")))` in `src/sandbox/profile.ts`, and the `a non-secret $HOME read outside any carve-in reports EPERM` case in `src/sandbox/live.sandbox.test.ts` shows the same thing), so `indexFile` in `src/serve-web/target.ts` finds `index.html` and `sendFile` in `src/serve-web/handler.ts` gets `EPERM` from `open` and answers python's 404. Rename the case to say what it now checks, for example `serves no file from a directory outside its carve-ins`, and leave the first case alone. Verify with `npm run test:sandbox` on a macOS host outside an already-sandboxed workspace. Nothing else covers this behavior, so the new assertions are the only guard.


* Deliver the plan's containment check in the request handler, so the served directory no longer depends only on path translation to keep requests inside it.

Existing Issue: The plan's first design decision requires the handler's containment check to use the `root === resolved || resolved.startsWith(root + sep)` shape from `src/path-containment.ts`, but the handler has no containment check at all and stays inside the served directory only because `translatePath` removes `..` and `resolveTarget` joins one word at a time. Severity: 4/10

Existing Risk: 4/10 - No traversal exists today, but any later change to how `translatePath` splits or filters words, such as keeping a decoded separator or a `..` word, would let a network client read files outside the served directory with nothing to stop it, and the end-to-end traversal test would not notice.

Proposal Risk: 2/10 - A second, independent check backs up the word filtering, and the remaining risk is a mistake in the check itself, which a direct unit test covers.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2664 "add the plan's containment check to the serve-web request handler". In `resolveTarget` in `src/serve-web/target.ts`, after building `current` for each word, return `undefined` unless `containedAbsolute(root, current)` (or the equivalent `containedStrictly`) from `src/path-containment.ts` holds, so every candidate path is checked with the shared `root === resolved || resolved.startsWith(root + sep)` helper rather than a new copy. `src/serve-web/` otherwise imports only `node:` built-ins and its own siblings, so confirm that `src/path-containment.ts` imports nothing that `tsc` would need outside `dist/` and that the import keeps the sandbox carve-ins in `src/sandbox/serve-web-reads.ts` sufficient. If it does not, write a three-line local helper of the same shape and say why in a comment. Add a unit test in a new `src/serve-web/target.test.ts` that calls `resolveTarget` directly with a word list containing `..` and with a word containing `/`, and expects `undefined`. The existing `src/serve-web/handler.test.ts` and `src/serve-web/translate-path.test.ts` cases must keep passing unchanged.


* Make the handler's end-to-end `..` traversal test send the traversal to the server, since the client collapses it before the request is made.

Existing Issue: The `keeps a path with .. inside the served directory` case in the handler tests fetches `/%2e%2e/outside.txt`, but the WHATWG URL parser behind `fetch` treats `%2e%2e` as a `..` segment and sends `/outside.txt`, so the server never sees a traversal and the 404 it asserts would come back whatever the server did with one. Severity: 3/10

Existing Risk: 4/10 - A regression that let a `..` in the request target escape the served directory would still pass the only handler-level traversal test, leaving just the word-level unit test in `translate-path.test.ts` between a network client and files outside the directory.

Proposal Risk: 2/10 - The test then puts raw traversal targets on the wire and checks the server's answer, and the remaining gap is encodings it does not list.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2664 "make the serve-web handler traversal test send its target unnormalized". In `src/serve-web/handler.test.ts`, replace the `fetch` in `keeps a path with .. inside the served directory` with a request that sends the target exactly as written: `http.request({ host: '127.0.0.1', port, path: target })` from `node:http`, or a raw `GET <target> HTTP/1.1` written on a `node:net` socket. Loop over `/../outside.txt`, `/%2e%2e/outside.txt`, `/sub/..%2f..%2foutside.txt`, and `/%2E%2E%2Foutside.txt`, with `outside.txt` written in `base`, which is the served directory's parent. For each, assert the status is `404` and the body does not contain `outside`, and check that the logged request line in `output` shows the target as sent, which proves the server received it. Keep the helper small and local to the test file. The other handler cases are unaffected and must keep passing.


* Make the `bin/serve-web` usage test wait for the child's output to close, not just for its exit, before it compares the output.

Existing Issue: The `passes the usage line and status 2 through` case in `src/serve-web/bin.test.ts` resolves on the child's `exit` event and then asserts the collected stdout, but Node documents that stdio streams may still be open when `exit` fires, so the usage line can arrive after the assertion. Severity: 3/10

Existing Risk: 3/10 - The case fails now and then on a loaded machine or CI runner with an empty output string, which costs a rerun and teaches people to ignore real failures in this file.

Proposal Risk: 1/10 - Waiting for `close` is the documented point at which output is complete, so only a hung child, which the test timeout already catches, can still fail it.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2664 "wait for close rather than exit in the bin/serve-web usage test". In `src/serve-web/bin.test.ts`, change the usage case's `child.on('exit', resolve)` to `child.on('close', resolve)`. `close` passes the same exit code once every stdio stream has ended. Leave the first case's `exit` listeners alone: it reads the port from streamed data and only needs `exit` to reject or to know the child is gone. Run `npx vitest run src/serve-web/bin.test.ts` several times to confirm it is stable. No other test depends on this file.


* Anchor the pull request description's behavior examples, screenshot claims, and How to verify expectations to the code or tests that prove them.

Existing Issue: The description's Behavior examples transcripts, its three Screenshots captions, and every Do/Expect line under How to verify state an outcome without naming the code path or test assertion behind it, such as `run` in `src/serve-web/run.ts` for the failure lines or the refusal cases in `src/serve-web/handler.test.ts` for the 404s. Severity: 2/10

Existing Risk: 3/10 - A reviewer cannot check a stated outcome against the code without searching for it, so a later change that alters a log line or an error page can leave the description wrong with no pointer to what moved.

Proposal Risk: 1/10 - Each claim then names its proof, and the remaining risk is an anchor going stale after a later rename.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2664 "anchor the description's behavior examples, screenshots, and verification steps to code and tests". Edit the pull request description so that each Behavior examples block, each Screenshots caption, and each Expect line in How to verify names the function or test that produces or pins it. Use these: the startup line from `startupLine` in `src/serve-web/log.ts` and `defaults to a system-assigned port and names it in the startup line` in `src/serve-web/run.test.ts`; usage, not-a-directory, above-65535, and EADDRINUSE lines from `run` in `src/serve-web/run.ts` and their `run.test.ts` cases; the 301 with `Location` from `redirectToDirectory` in `src/serve-web/handler.ts` and `redirects a directory without its trailing slash, keeping the query`; the listing from `listingPage` in `src/serve-web/pages.ts` and `listingEntries` in `src/serve-web/target.ts`; the dot-name and symlink 404s from `translatePath` and `resolveTarget` and the `refusals` cases in `src/serve-web/handler.test.ts`; the 501 from `handle` in `src/serve-web/handler.ts`; and the stop notice from the preserved `src/plugins/serve/close-on-exit.test.ts` case. Do not change any behavior or test. This is a description edit only.
