<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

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
