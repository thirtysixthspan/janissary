# Provide plugin tab state and unsaved work through context
**Complexity: 6/10** — ~58 added lines, 8 existing files and 7 requirements (p=5.98)

## Goal

Give each plugin body access to its own unsaved work and view state in either layout. A missing host should fail at the body so a wiring error cannot silently hide unsaved edits.

## Requirements

1. Supply both functions to every body through “a `PluginTabHostProvider` and a `usePluginTabHost` hook in `web/src/plugins/`”.
2. Fail with a specific error when the hook “throws when no provider is above it”.
3. Keep the context value stable across ordinary renders because “Both functions are stable callbacks today and must stay that way”.
4. Route registration and removal to the owning tab because “The dirty handle is registered by the tab's label”.
5. Scope state to the same label in both placements. The item asks to “read them in `PluginBody.tsx`”.
6. Make “`dirtyPluginTabs` as a prop” required in the shell and sidebar so the strips receive the current labels.
7. Exercise the sidebar through App as requested by “add one”. Register a docked plugin's unsaved work, then clear it with the tab still open.

## Design decisions

- Memoize the provider value from App's two callbacks. Keep the changing set of dirty labels on the rendering path to the strips.
- Bind both operations to the body label before creating the client capabilities. Use the existing stable registration callback and the store's cached accessors.
- Give test mounts a shared wrapper with a fresh store and an injectable registration callback. Observe the host calls directly in the layer tests.

## Preserved behavior

1. Selecting another sidebar entry must leave the image in the quit walk. Keep “keeps an edited image in the quit walk after Notifications is selected” passing.
2. Docking an edited image must retain its undo history and marker. Keep “preserves a center image edit when it docks beside Notifications” passing.
3. A successful save that finishes after docking must clear the marker and skip the save dialog. Keep “clears an in-flight image save after docking and quits without a save dialog” passing.
4. Dropping a centre registration must remove its marker and save prompt. Keep “drops an explicitly unregistered dirty handle while its tab remains open” passing.
5. Closing a tab must invalidate its state. Keep “keeps a tab state accessor stable and clears its values when the tab closes” passing.
6. A split action must target the correct index. Keep “splits the second tab at index one” passing.
7. A plugin without a handle must leave the host untouched. Keep “tells the host nothing for a plugin that registers no handle” passing.
8. Switching tabs must retain the video element. Keep “keeps the very same video element in the document when its tab loses focus” passing.

## Assumptions

1. `web/src/App.tsx:141` owns `registerPluginDirtyHandle` for both layouts.
2. `web/src/plugins/image/useImageEditSnapshot.ts:49` uses `tabState?.subscribe?.(syncSnapshot)` to receive saves from a previous placement.
3. `web/src/TabItem.tsx:101` uses `dirtyTabs?.has(tab.label)` for the marker.

## Existing functionality

1. Model the required context on `web/src/plugins/PluginChords.tsx:49` and its `PluginChordContext`.
2. Reuse `web/src/plugins/tab-state-store.ts:15` and `forTab(label: string)` for label-specific access.
3. Reuse the stable `registerDirty` callback in `web/src/plugins/usePluginCapabilities.tsx:65`.
4. Use the `DirtyHandleFixture` in `web/src/App.test.tsx:42` to trigger both registration and explicit removal.

## Implementation steps

1. Add `PluginTabHostProvider` and `usePluginTabHost` in `web/src/plugins/PluginTabHost.tsx` with required callbacks and a memoized context value. Run `$janissary/scripts/run.mjs check-diff` through `npm --silent run check:diff -- --quiet`.
2. Wrap AppMain in App and connect PluginBody to the new host. Remove the forwarded functions from AppMain, AppShell, Sidebar, DockedPluginBody, MountedViewLayers and PluginTabLayer. Delete the fallback and require the dirty set in AppShell and Sidebar. Migrate existing mounts in the same step with `web/src/plugins/PluginTabHost.fixture.tsx` and explicit empty sets for clean strips. Run `$janissary/scripts/run.mjs check-diff` through `npm --silent run check:diff -- --quiet`.
3. Add the regression cases below. Run `$janissary/scripts/run.mjs check-diff` through `npm --silent run check:diff -- --quiet`.
4. Clarify the marker's placement and clearing in `product/specs/tab-plugins.md`. Run `$janissary/scripts/run.mjs check-diff` through `npm --silent run check:diff -- --quiet`.

## Tests

- In `web/src/plugins/PluginBody.test.tsx`, mount with only the registry provider and check the missing tab host error. Exercise two bodies with the same plugin ID and different labels to verify independent state across rerenders (1, 2, 5).
- In `web/src/plugins/PluginTabLayer.test.tsx` and `web/src/MountedViewLayers.split-dirty.test.tsx`, check the labelled handle and removal for dirty and clean tabs, and silence for a plugin without a handle (1, 4).
- Use the wrapper in `web/src/MountedViewLayers.test.tsx`, `web/src/MountedViewLayers.video-playback.test.tsx`, `web/src/Sidebar.test.tsx` and the `DockedPluginBody`, `ConnectionsDockedHeader` and `SessionsDockedHeader` tests under `web/src/plugins/`. Supply clean sets in `web/src/Sidebar.alert-selection.test.tsx`, `web/src/file-navigator/FileNavigatorTab.test.tsx` and `web/src/App.test.tsx` (6).
- In `web/src/App.test.tsx`, register and drop a docked fixture's work. Check its sidebar marker before, during and after registration and verify the centre strip stays clean (4, 6, 7).
- Rerender the provider with the same callbacks and verify context identity in `web/src/plugins/PluginBody.test.tsx` (3). Run the existing image editor, image edit hook, tab state store and App suites for remounts, late saves and close cleanup.

## Out of scope

Plugin API changes, image editing logic, close policy, layout controls and server behavior.

## Verification

Run `$janissary/scripts/run.mjs check-diff` using `npm --silent run check:diff -- --quiet` and repeat the focused client baseline. Inspect the rendered App fixture after each action. Register dirty work in the left sidebar and check for one unsaved marker beside the draft. Drop the work and check that the tab stays open with no marker. A missing, misplaced or lingering marker fails the check.
