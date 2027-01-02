<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The shared file helpers' header comment still claims they reach only three capabilities, which the new refresh helper contradicts.
Severity: 2/10, Risk: 2/10
The comment above `fileSize` in `src/plugins/files.ts` says "nothing here reaches past `openExternally`, `note`, and `configuredViewer`", written to explain why widening `TabPluginServerCapabilities` bought only composition. The diff's `openOrRefreshFileTab` in the same file also calls `capabilities.openOrFocusTab` and `capabilities.updateTab`, and its builders register files through `TabPluginResources`; the diff itself proves a new adopter must declare more than the three listed, since `src/plugins/video/manifest.ts` had to gain `updateTab` for the video plugin to use the helper. `src/plugins/files.test.ts` covers the helper's behaviour and `src/plugins/video/activate.test.ts` covers the new declaration, but nothing keeps the header comment true as the helper grew.
The next plugin that adopts `openOrRefreshFileTab` trusting that header can omit the `updateTab` or `openOrFocusTab` declaration and be disabled by the host capability check on its first changed-file reopen, and maintainers reading the module get a false account of what adopting a helper costs.


* No in-scope test refreshes a tab opened while its file was unreadable once the file becomes readable.
Severity: 5/10, Risk: 4/10
This misses *Covers error and empty cases* and *Rejects a wrong implementation*. In `src/plugins/files.test.ts`, "records no stamp for a file that cannot be read when its tab is created" asserts no stamp is recorded and no update happens over two calls while `/no/such/clip.mp4` is still missing, and "never refreshes for a file that can no longer be read" covers the opposite readable-to-missing direction; no case creates the file afterwards and calls `openOrRefreshFileTab` again. The helper in `src/plugins/files.ts` states that an existing tab whose stamp differs, or that has none recorded, is updated once, so a version that silently records the current stamp and returns when no stamp is recorded would pass every in-scope case.
A tab opened for a path before the file exists would keep its unknown-size payload after the file is downloaded or created externally and reopened, until the user closes and reopens the tab, with the suite staying green.


* The size-change refresh test does not isolate size from modification time, so a stamp comparison that ignores size can pass.
Severity: 4/10, Risk: 4/10
This misses *Rejects a wrong implementation*. In `src/plugins/files.test.ts`, "refreshes once with a new reference when the file changes, then not again" rewrites the file at 20 bytes with `writeFileSync` and asserts the exact updated payload and stamp size, but it never pins the modification time back to the recorded value. Its neighbor "refreshes when only the modification time changes" does pin size and both timestamps with `utimesSync`, but there is no counterpart that changes size while holding modification time fixed. `openOrRefreshFileTab` in `src/plugins/files.ts` returns early only when both size and modifiedMs match, so dropping the size term from that comparison passes this case whenever the rewrite lands in a different rounded millisecond, which the test leaves to the clock.
A later simplification of the stamp to modification time alone would ship undetected, and a file replaced with a different size while preserving its modification time, such as by `cp -p` or rsync, would leave a stale image or video tab showing the old reference.
