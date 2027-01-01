# Hold each editor tab's watch state on its TabRuntime instead of label-keyed maps

**Complexity: 3/10** — ~115 added production lines, 3 production files, 5 requirements, 0 new test scenarios, 6 new units (2 moved types, 4 slot helpers) (p=4.52)

### Goal

`EditorWatchManager` and `RemoteEditorWatch` each hold live watcher handles and debounce timers for a tab in a manager-side `Map<label, …>`, duplicating the same label-to-state, unwatch, and dispose boilerplate, and leaving a label-keyed leftover able to resurrect a previous tree's state when a label is reused. The architecture principles put per-agent state on the `Tab` record and forbid new label-keyed registries, and `scheduleEntries` and `filesState` already live on `TabRuntime` for exactly this reason. Move both watch states onto `TabRuntime` as in-memory-only slots owned by the tab, so teardown is defined once at the resource owner and a closed tab's callbacks can never act on a reused label's file.

### Requirements

1. `WatchState` and `RemoteWatchState` become the types of new in-memory-only `editorWatch` and `remoteEditorWatch` slots on `TabRuntime` in `src/tab/types.ts`, beside `filesState` and `scheduleEntries`, with the same precedent comment (held on the tab so closing it can never resurrect stale state; never sent to any client, exactly as `filesState` is not). Neither manager keeps a `Map<string, …>` of states.
2. Both managers' public signatures stay exactly as they are (`watch`, `markSaved`, `refresh`, `closeTab`, `dispose` on `EditorWatchManager`; `watch`, `markSaved`, `unwatch`, `dispose` on `RemoteEditorWatch`), so the callers in `src/editor/save.ts`, `src/editor/refresh-synced.ts`, `src/editor/stale-save.ts`, `src/open/file-manager.ts`, `src/tab/manager.ts`, `src/tab/opening-state.ts`, and `src/tab/operations.ts` do not change, and `closeTab` keeps its place in the `MANAGER_TAB_RELEASE` walk in `src/tab/cleanup.ts`. Internally each method resolves the tab through `managers.tab.byLabel` and `tabRuntime` in `src/tab/runtime.ts`; `RemoteEditorWatch` receives the managers from `EditorWatchManager` (its only construction site) so it resolves tabs the same way.
3. Teardown clears the slot before stopping anything: `closeTab`/`unwatch` empties the runtime slot first, then clears the debounce timer and closes watchers or stops the remote handle, and `dispose` iterates the runtimes of `managers.tab.tabs` in each manager instead of map keys, so no callback can fire into a state the slot no longer holds.
4. Watcher, debounce, watcher-error, and remote-acquire callbacks keep identity-checking the state object they captured against the tab's current slot (as `RemoteEditorWatch.acquire` already does against its map), so a callback from a closed or replaced watch is dropped rather than acting on a reused label's file; the editor's directory watcher event is identity-checked the same way, capturing its state instead of resolving only by label.
5. No observable behavior changes: external edits still push a new `mtimeMs` onto the tab, atomic saves still re-arm with the saved baseline, remote changes still reload the cached copy, and the slots are never projected to the client. `src/editor/watch-manager.test.ts`, `src/editor/remote-watch.test.ts`, `src/editor/save.test.ts`, `src/editor/save-synced-stale.test.ts`, and `src/tab/cleanup.test.ts` keep passing without modification.

### Design decisions

- Define `WatchState` and `RemoteWatchState` in `src/tab/types.ts` beside the slots they type, importing only types (`FSWatcher` from `node:fs`; `FileSystemPort` and `WatchHandle` from the filesystem port module), preserving that file's leaf rule that it imports types only and never runtime code (linked from Assumption 3). The managers import the types back from `types.ts`.
- Give `RemoteEditorWatch` the `Managers` at construction (passed by `EditorWatchManager`, its sole creator) rather than a new lookup callback, so both managers resolve state through the one `byLabel` + `tabRuntime` path the backlog names, with no change to `EditorWatchManager`'s own constructor or public surface.
- Resolve slots through small private helpers per manager (`byLabel` to a tab, then `tabRuntime(tab)` for writes and `tab.runtime` reads for lookups that must not create a runtime), and guard `dispose`'s iteration with `managers.tab.tabs ?? []` because one existing test fake supplies `byLabel` without a `tabs` array (see Assumption 1); real managers always carry `tabs`.
- Clear-before-close ordering in both unwatch paths, identity checks in every callback (directory event, debounce timer, watcher error, remote acquire and its `isCurrent` recheck), and no changes to `src/tab/cleanup.ts` or any caller, since the release walk already calls `closeTab(label)` generically.

### Preserved behavior

1. An external edit to the watched file still pushes the new `mtimeMs` onto the tab after the debounce; the regression that must never occur is a live edit going unreported because the slot lookup missed the tab. Representative existing test: `watches the file and pushes a new mtimeMs onto the tab after an external change` in `src/editor/watch-manager.test.ts` must keep passing.
2. An atomic save still replaces the watch and moves the baseline forward so the app's own write is not reported as external, and later external edits are still detected; the regression is the replacement watch landing in a slot the identity checks then refuse. Representative existing test: `replaces the watch after atomic save and detects the next external edit` in `src/editor/watch-manager.test.ts` must keep passing.
3. Closing a tab cancels its pending debounced check and closes its watcher, and a watcher error removes the failed state so `refresh` does nothing until re-armed; the regression is a callback firing after close and marking a reused label's tab dirty. Representative existing test: `closeTab cancels a pending check and watcher errors remove the failed state` in `src/editor/watch-manager.test.ts` must keep passing.
4. A remote change still rewrites the cached copy (which the local watch then reports), a watch granted after the editor closed is stopped immediately, and dispose closes every watcher; the regressions are a granted-after-close handle leaking or a dispose that misses a tab whose state moved to its runtime. Representative existing tests: `releases a remote watch that is granted after the editor closed` in `src/editor/remote-watch.test.ts` and `dispose closes every watcher` in `src/editor/watch-manager.test.ts` must keep passing.

### Assumptions

1. `src/editor/remote-watch.test.ts:68` constructs the manager with `{ tab: { byLabel: () => tab } }`, quoted as `byLabel: () => tab`, a fake with no `tabs` array, so `dispose` iterating `managers.tab.tabs` must tolerate its absence (Requirement 3's guard) for that suite to pass unmodified.
2. `src/tab/runtime.ts:5` is `tab.runtime ??= { busy: false, context: [], queue: [] };`, quoted as `tab.runtime ??=`, the `tabRuntime(tab)` accessor both managers will resolve slots through; it creates the runtime on first use, as `filesState` writes already rely on.
3. `src/tab/types.ts:1` states the leaf rule as `it imports only types other modules define`, quoted as `imports only types`, so the new slot types' `FSWatcher`, `FileSystemPort`, and `WatchHandle` references must be type-only imports.
4. `src/editor/watch-manager.ts:31` is `private remote = new RemoteEditorWatch();`, quoted as `new RemoteEditorWatch()`, the only construction site of `RemoteEditorWatch` in `src/`, so changing its constructor to take the managers touches no caller.
5. `src/tab/cleanup.ts:55` is `attempt(() => managers[name].closeTab(label));`, quoted as `managers[name].closeTab(label)`, so `editorWatch.closeTab` keeps its release-walk place with no edit to cleanup.

### Existing functionality

1. `tabRuntime(tab)` in `src/tab/runtime.ts:4` and `TabManager.byLabel` in `src/tab/manager.ts:119` are the resolution path to reuse; `runtimeFor(tabs, label)` beside them shows the same lookup over a tab list.
2. The identity check in `RemoteEditorWatch.acquire` (`src/editor/remote-watch.ts:62`, `if (this.tabs.get(label) !== state) { handle.stop(); return; }`, quoted fragment `this.tabs.get(label) !== state`) is the pattern the editor watcher's error and event paths extend to the slot.
3. The slot precedents in `src/tab/types.ts:213` (`filesState?: FilesTabState;`) and `scheduleEntries` above it, with their held-on-the-tab comments, are the shape the two new slots follow; `clearEditorCommit` in `src/tab/runtime.ts:9` is the precedent for clearing timer state off a runtime at close.

### Implementation steps

Add the `WatchState` and `RemoteWatchState` types and the `editorWatch`/`remoteEditorWatch` slots (with precedent comments) to `TabRuntime` in `src/tab/types.ts`, importing only the three types they reference (build command: `$janissary/scripts/run.mjs check-diff`). Then convert `src/editor/watch-manager.ts`: delete its map and local type, resolve state through `byLabel` + `tabRuntime` helpers, identity-check the captured state in the directory-event, debounce, and watcher-error callbacks, clear the slot before closing watchers, pass the managers to `RemoteEditorWatch`, and make `dispose` iterate `managers.tab.tabs` runtimes (build command: `$janissary/scripts/run.mjs check-diff`). Then convert `src/editor/remote-watch.ts` the same way: take the managers in its constructor, delete its map and local type, resolve slots by label, keep the acquire/`isCurrent` identity checks against the slot, clear the slot before stopping the handle, and iterate tab runtimes in `dispose` (build command: `$janissary/scripts/run.mjs check-diff`). No caller, cleanup, or test file changes are planned; if check-diff names a fake that cannot resolve a tab, the plan is updated before any test edit.

### Tests

No new tests and no new test scenarios: this is a storage move with behavior preserved, verified by the existing suites named in Requirement 5 passing unchanged through `$janissary/scripts/run.mjs check-diff` — `src/editor/watch-manager.test.ts`, `src/editor/remote-watch.test.ts`, `src/editor/save.test.ts`, `src/editor/save-synced-stale.test.ts`, and `src/tab/cleanup.test.ts` — together with the full server project check-diff runs for the changed paths. The dispose and granted-after-close cases in those suites are the ones that would catch a slot the iteration misses or a callback acting after close.

### Out of scope

- Any change to callers (`save.ts`, `refresh-synced.ts`, `stale-save.ts`, `file-manager.ts`, tab manager/opening/operations), to `src/tab/cleanup.ts`, or to either manager's public signature.
- Other label-keyed maps elsewhere in the codebase; the watch pair is this increment.
- Any spec, help, or documentation change: what a user observes from editor watching does not change, and no spec describes where watch state is stored.
- Projecting either slot to the client; they stay in-memory only, exactly as `filesState` is.

### Verification

Run `$janissary/scripts/run.mjs check-diff` (via `npm --silent run check:diff -- --quiet`) and confirm it is clean, which lints, typechecks, and runs the server tests for the changed paths including the five suites named in Requirement 5. By reading the diff, confirm neither manager retains a `Map<string, …>` of watch states, both unwatch paths clear the slot before closing/stopping, every callback that captured a state identity-checks it against the current slot, `dispose` in both managers iterates `managers.tab.tabs` runtimes, and no caller or cleanup line changed; the edit is incomplete if check-diff fails in any named suite, if a grep for the old map fields still finds them, or if a slot appears in any projection to the client.
