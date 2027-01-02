<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The size-change refresh test does not isolate size from modification time, so a stamp comparison that ignores size can pass.
Severity: 4/10, Risk: 4/10
This misses *Rejects a wrong implementation*. In `src/plugins/files.test.ts`, "refreshes once with a new reference when the file changes, then not again" rewrites the file at 20 bytes with `writeFileSync` and asserts the exact updated payload and stamp size, but it never pins the modification time back to the recorded value. Its neighbor "refreshes when only the modification time changes" does pin size and both timestamps with `utimesSync`, but there is no counterpart that changes size while holding modification time fixed. `openOrRefreshFileTab` in `src/plugins/files.ts` returns early only when both size and modifiedMs match, so dropping the size term from that comparison passes this case whenever the rewrite lands in a different rounded millisecond, which the test leaves to the clock.
A later simplification of the stamp to modification time alone would ship undetected, and a file replaced with a different size while preserving its modification time, such as by `cp -p` or rsync, would leave a stale image or video tab showing the old reference.
