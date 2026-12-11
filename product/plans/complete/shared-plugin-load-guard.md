# Share the guarded lazy-load and disable-once skeleton between the editor and overlay plugin hosts

**Complexity: 5/10** — ~110 added production lines across 3 files, 6 requirements and 8 test scenarios (p=5.42); two shared factories in one existing module with host-local activation kept.

## Goal

The editor plugin host in `web/src/editor/plugins/host.ts` loads a plugin chunk with a bare `await loader()`, so a hung or very slow chunk fetch hangs `run()` forever and the plugin is never disabled. Its own header claims load and call are individually guarded. The overlay host in `web/src/overlay-plugins/host.ts` already guards its load with the `guardPluginCall` budget both hosts import from `@shared/plugins/guard`. Guard the editor load with the same budget, and replace the two hosts' duplicated lazy-load caches and disable-once maps with one shared substrate in `src/plugins/guard.ts`, keeping each family's validation, claimed-by-core refusal loop, and activation local.

## Requirements

1. A never-settling editor plugin loader is bounded by the host's existing `timeoutMs`: `run()` settles as failed, the plugin is disabled exactly once with a timed-out reason, and its bindings stop resolving.
2. The overlay plugin load stays bounded by the same budget through the shared substrate, with the same timed-out disable reporting it has today.
3. Both hosts load through one cache: concurrent first loads invoke the loader once, later loads reuse the cached module or handler without invoking the loader again, and a forgotten (disabled) plugin is no longer served from the cache.
4. Both hosts share one disable-once bookkeeping: the first disable records the reason and runs the host's cleanup and reporting exactly once, a later disable of the same plugin is a no-op, and the recorded reason and disabled list remain queryable (the editor host's `disabled()` and the stored per-plugin reason keep working).
5. Load failure reasons are unchanged: a missing loader, a rejected chunk, and a module exporting no usable default disable with the same reason strings each host produces today (`has no loader`, the chunk error's first line, `exports no handler`, `exports no overlay`).
6. Host-local behavior is unchanged: declaration validation, the claimed-by-core refusal loop, overlay claim publication and withdrawal, overlay startup activation, the overlay generation guard across dispose, and the editor handler budget all behave as they do today.

## Design decisions

- Add the substrate to `src/plugins/guard.ts`, beside `guardPluginCall`, because both hosts already import that module as `@shared/plugins/guard` and it is the one module that defines the shared timeout and its wording.
- Expose two factories rather than one combined object, because the load cache and the disabled set change at different times in each host: `createLazyPluginLoader(loaders, validateModule, timeoutMs)` returns a guarded `load(plugin)` that caches on success and shares one in-flight promise per plugin, plus `cached`, `forget`, and `loadedPlugins` accessors for the overlay host's disposal path.
- Expose `createDisabledPlugins(onDisabled)` returning `disable`/`has`/`reason`/`disabled`/`clear`; the callback is where each host runs its local cleanup (editor: forget the cached handler; overlay: withdraw claims, dispose the cached module, drop the in-flight activation) and then reports through its existing `onDisabled` hook, in the order each host uses today.
- Each host supplies its own `validateModule` that throws its existing message (`exports no handler` / `exports no overlay`) and returns the usable default export, so activation shapes stay local and no API version moves.
- The guarded load wraps the loader call in `guardPluginCall(() => loader(), timeoutMs)` inside the substrate, so both families get the budget from the one place and the editor's bare load disappears.
- A load that finishes after its plugin was forgotten does not repopulate the cache: the cache write happens only while that load is still the current in-flight entry for the plugin. The load's caller still receives the module, exactly as today, and the hosts' existing disabled and generation checks still decide whether it is used.

## Preserved behavior

1. An editor plugin loads exactly once across repeated and racing presses; the regression that must never occur is the loader being invoked again for a cached or in-flight load. Pinned by `loads a plugin exactly once across two presses` and `loads only once when two presses race before the first resolves` in `web/src/editor/plugins/host.test.ts`.
2. A failed editor chunk fetch disables the plugin once with the chunk's reason; the regression that must never occur is a second report or a silently swallowed failure. Pinned by `disables a plugin whose chunk fails to fetch` in `web/src/editor/plugins/host.test.ts`.
3. An editor handler that exceeds its budget still disables the plugin with a timed-out reason; the regression that must never occur is the handler budget being charged to, or replaced by, the load. Pinned by `disables a plugin whose handler exceeds its budget` in `web/src/editor/plugins/host.test.ts`.
4. Two overlay activations arriving before the chunk resolves run `start` once and report one failed attempt to both callers when the chunk fails; the regression that must never occur is a double `start` or a duplicate disable report. Pinned by `runs start once when two activations arrive before the chunk resolves` and `reports one attempt to both callers when the chunk fails` in `web/src/overlay-plugins/host.test.ts`.
5. A plugin whose load finishes after the overlay host was disposed is not started and nothing is reported; the regression that must never occur is a disposed host starting a plugin nothing will dispose. Pinned by `does not start a plugin whose load finishes after the host was disposed` in `web/src/overlay-plugins/host.test.ts`.

## Assumptions

1. `guardPluginCall` in `src/plugins/guard.ts:15` is the budget both hosts already use, and its timeout error wording (`handler timed out after <ms> ms`) is the reason a timed-out load reports.
2. The editor load is the unguarded copy: `web/src/editor/plugins/host.ts:74` awaits `loader()` bare, while the overlay load at `web/src/overlay-plugins/host.ts:138` wraps it in `guardPluginCall(() => loader(), timeoutMs)`.
3. The overlay host's disable path needs the cached module at disable time to dispose it (`disposePlugin` in `web/src/overlay-plugins/host.ts:92`), so the substrate must expose the cached module or return it when forgotten.
4. No declaration, loader type, or API version in `web/src/editor/plugins/api.ts` or `web/src/overlay-plugins/api.ts` changes; the substrate is internal to the two hosts.

## Existing functionality

1. `guardPluginCall` in `src/plugins/guard.ts:15` bounds a plugin call and is imported by both hosts as `@shared/plugins/guard` (`web/src/editor/plugins/host.ts:12`, `web/src/overlay-plugins/host.ts:14`); the substrate reuses it rather than adding a second timer.
2. The editor host's `load` closure in `web/src/editor/plugins/host.ts:68` (cache hit, shared in-flight promise, `has no loader`, `exports no handler`) is the shape the shared loader takes.
3. The overlay host's `load` closure in `web/src/overlay-plugins/host.ts:132` is the guarded variant the shared loader adopts for both.
4. The disable-once map pattern in both hosts (`disabledPlugins.has` guard, reason map, single `onDisabled` report) is the bookkeeping `createDisabledPlugins` takes over.

## Implementation steps

1. In `src/plugins/guard.ts`, add `createLazyPluginLoader` and `createDisabledPlugins` with their result types beside `guardPluginCall`, keeping the file under the 200-line limit. Build command for this step: `$janissary/scripts/run.mjs check-diff`.
2. In `web/src/editor/plugins/host.ts`, replace the `disabledPlugins`, `handlers`, and `loading` maps and the local `load` closure with the shared loader (editor validator) and disabled set wired to forget the cached handler and report through the existing `onDisabled`; keep the declaration validation, the claimed-by-core loop, and the handler-side `guardPluginCall` unchanged. Build command for this step: `$janissary/scripts/run.mjs check-diff`.
3. In `web/src/overlay-plugins/host.ts`, replace the `disabledPlugins`, `modules`, and `loading` maps and the local `load` closure with the shared loader (overlay validator) and disabled set whose callback withdraws claims, disposes the cached module via the loader's forget/accessors, drops the in-flight activation, and reports; keep claim publication, startup activation, the generation guard, and `dispose` (including clearing the disabled set) unchanged. Build command for this step: `$janissary/scripts/run.mjs check-diff`.
4. Add the tests named in the Tests section. Build command for this step: `$janissary/scripts/run.mjs check-diff`.
5. Update the Failure section of `product/specs/editor-plugins.md` to state that a load exceeding its budget counts as a failure to load. Build command for this step: `$janissary/scripts/run.mjs check-diff`.

## Tests

1. `web/src/editor/plugins/host.test.ts`: add a hung-loader case mirroring the handler-timeout case, with a loader that never settles and a short `timeoutMs`, asserting `run()` settles failed, `onDisabled` fires once with a reason containing `timed out`, and the plugin's bindings are gone (requirement 1). The test must fail against the current bare load by hanging, which is the regression it pins.
2. `web/src/overlay-plugins/host.test.ts`: add the analogous hung-loader case asserting `activate` returns false and the plugin is disabled and reported once with a timed-out reason (requirement 2).
3. `src/plugins/guard.test.ts`: add direct substrate cases covering load-once and the concurrent race, a missing loader, a validator failure, forget evicting the cache so the next load reloads, and disable-once (`disable` twice reports once, `reason` and `disabled` reflect only the first) (requirements 3, 4, and 5).
4. The existing editor and overlay host suites must keep passing unchanged, pinning the preserved behaviors listed above (requirement 6).

## Out of scope

- The server tab-plugin host (`src/plugins/invoke.ts` and its siblings) keeps its own guarded invocation; it is not migrated onto this substrate in this change.
- Activation and registration for either family (editor handler invocation, overlay `start` and registration) stays in its host.
- No editor-plugin or overlay-plugin API version change, and no new plugin family adopts the substrate.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (the `npm --silent run check:diff -- --quiet` gate) after each implementation step, and confirm the new hung-loader cases fail against the old bare editor load (by timeout of the test itself) and pass with the guarded load. No manual UI check is planned: the changed behavior is a bounded failure path inside the hosts, and the module-level hung-loader reproduction is the concrete check that shows the before behavior (a `run()` that never settles) and the after behavior (a failed outcome with a timed-out disable).
