# Correct the shared file helpers' header comment

**Complexity: 2/10** — ~8 added comment lines in 1 file, 3 requirements, 2 scenarios (p=3.73)

## Goal

The header comment above the shared file helpers in `src/plugins/files.ts` still says nothing in the module reaches past `openExternally`, `note`, and `configuredViewer`. That was true of the external-opening helpers it was written for, but the module now also contains `openOrRefreshFileTab`, which reaches `openOrFocusTab` and `updateTab`, and payload builders that register files through `TabPluginResources`. A plugin adopting the refresh helper while trusting the header can omit a declaration the host requires and be disabled on its first changed-file reopen, and maintainers reading the module get a false account of what adopting a helper costs. Correcting the comment removes that trap without changing any behavior.

## Requirements

1. The header comment no longer claims the helpers reach only `openExternally`, `note`, and `configuredViewer`: it states the external helpers' three capabilities as theirs alone and states that `openOrRefreshFileTab` also reaches `openOrFocusTab` and `updateTab`, so an adopter of the refresh helper must declare both.
2. The header comment accounts for file registration through `TabPluginResources`: `fileTabPayload` registers through it directly, and `openOrRefreshFileTab` passes those resources to its payload builder, without presenting `registerFile` as a declared capability name.
3. No runtime behavior, manifest, or test changes: the helper implementations, the image and video adopters, and their capability declarations are unchanged, because they already declare what the corrected comment names.

## Design decisions

- Correct the existing header comment in place above `fileSize`, where the false claim stands, rather than adding a new comment elsewhere: one account of the module's reach, kept with the helpers it describes.
- Scope the original three-capability claim to the external helpers (`openFileExternally` and `openFileInConfiguredViewer`) instead of deleting the list, so the comment still explains the composition those helpers provide.
- Name `openOrFocusTab` and `updateTab` as capabilities an adopter must declare, following the entry's evidence that the video manifest had to gain `updateTab` for the video plugin to use the helper.
- Keep the original rationale that the helpers are deliberately plain functions taking a capability object, and that widening `TabPluginServerCapabilities` with helpers of their own would be an API change buying only composition: the refresh helper is still a plain function over existing primitives, so that reasoning survives the correction.
- Make no spec change: the correction is internal documentation of existing behavior, and no user-visible behavior changes.

## Preserved behavior

1. `openOrRefreshFileTab` keeps creating, focusing, and refreshing tabs exactly as it does now; a comment-only edit must not alter the stamp comparison or either capability call, guarded by the representative tests `refreshes once with a new reference when the file changes, then not again` and `does nothing beyond focusing when the file is unchanged` in `src/plugins/files.test.ts`.
2. The external helpers keep reaching only their three capabilities and naming the viewer as they do now, guarded by `hands the file to the OS and names the default viewer in the confirmation` and `launches the configured application and confirms it by name` in `src/plugins/files.test.ts`.

## Assumptions

1. `src/plugins/files.ts:25` settles the false claim's wording: `nothing here reaches past `openExternally`, `note`, and`.
2. `src/plugins/files.ts:85` settles that the refresh helper reaches another capability: `capabilities.openOrFocusTab(file, (resources) => {`.
3. `src/plugins/files.ts:96` settles the second added reach: `capabilities.updateTab(file, (resources) => ({ payload: buildPayload(resources) }));`.
4. `src/plugins/files.ts:45` settles that registration goes through the resources object: `url: resources.registerFile(file)`.
5. `src/plugins/video/manifest.ts:35` settles that an adopter declares the refresh reach: `'updateTab',`, beside `'openOrFocusTab',` at line 34.

## Existing functionality

1. The external helpers already compose over exactly the three named capabilities: `capabilities.openExternally(file)` and `capabilities.note(...)` in `openFileExternally` at `src/plugins/files.ts:104`, extended by `capabilities.configuredViewer()` in `openFileInConfiguredViewer` at `src/plugins/files.ts:118`.
2. The test fakes already model the split the corrected comment states: the three-capability fake at `src/plugins/files.test.ts:56` serves the external helpers, while the refresh fake at `src/plugins/files.test.ts:111` carries `openOrFocusTab` and `updateTab`.
3. Both adopters already declare the refresh reach: `src/plugins/image/manifest.ts:28` lists `'openOrFocusTab',` and line 30 lists `'updateTab',`; `src/plugins/video/manifest.ts:34` and `:35` list the same pair.

## Implementation steps

In `src/plugins/files.ts`, rewrite the header comment above `fileSize` (lines 23–27) so the three-capability claim is scoped to the external helpers, `fileTabPayload`'s registration through `TabPluginResources` and the refresh helper's pass-through of those resources to its payload builder are stated, and the refresh helper's `openOrFocusTab` and `updateTab` reach — and the adopter's need to declare both — are stated, keeping the plain-functions rationale that follows. Change no code, manifest, or test. Run `$janissary/scripts/run.mjs check-diff` after this step.

## Tests

Documentation-only change with no code changes: no new tests, and no automated test asserts comment wording. Verify the documents by reading them: read the corrected header against every capability and resources reach in `src/plugins/files.ts` and confirm each is named or scoped, and confirm the two preserved-behavior items above by the existing tests `check-diff` selects for the changed file.

## Out of scope

- The other entries in `product/backlog/pull-request.md`, including the missing unreadable-to-readable refresh case and the size-change test isolation.
- Any change to `openOrRefreshFileTab`, the stamp logic, either adopter, or any manifest declaration.
- Keeping the header true by added machinery: no test reads the comment, and none is added.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (via `npm --silent run check:diff -- --quiet` during development) after the edit. Manually, read the corrected header in `src/plugins/files.ts` beside the capability calls at lines 85 and 96, the `registerFile` call at line 45, and the external helpers at lines 104–119, and confirm the comment names the external three as the external helpers' alone, names `openOrFocusTab` and `updateTab` for the refresh helper with the declare-both consequence, and accounts for registration through `TabPluginResources`; a comment that still reads as a three-capability claim for the whole module shows the edit is incomplete. Confirm `git diff` touches only the comment in that file.
