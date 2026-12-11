# Share the mounted tab frame across editor, harness, and plugin views

**Complexity: 4/10** — ~68 added lines across the shared frame and three existing views, with five verification scenarios (p=4.93).

## Goal

Use one persistent center-pane frame for editors, harnesses, and plugins. Keep frame visibility, keyboard focus, and child actions in sync while retaining each view's mounted state and overlay placement.

## Requirements

1. The three mounted views render one common frame with their tab label, pane index, focus border, pane placement, and inert state. The backlog asks for “one frame component with identical DOM attributes.”
2. A frame is shown only for a selected center tab that is neither hidden nor docked. The focused frame uses the tab color and the other visible frame uses the muted border, per the backlog's visible and active conditions.
3. The editor offers its split action only while its body is visible, including as the selected tab in the unfocused pane. The backlog asks for “gating `EditorTab`'s `onSplit` on `isVisible` to match the other two layers.”
4. The frame keeps its existing body children mounted when hidden and keeps visible overlays attached to their owning pane, per the backlog's description of a persistent frame.

## Design decisions

- Keep frame markup and visibility derivation together in `web/src/shared/tab/MountedTabBody.tsx`. Each layer passes the derived state into the frame and its child so the harness can use the same active value in its status-windows hook.
- Leave overlay ownership in each layer. The harness and plugin overlays are focused-only, while the editor can render over the explicitly recorded picker source when that editor is visible in the other pane.
- Retain relative positioning for all three frames, matching the existing shared class and the editor and harness inline styles.

## Preserved behavior

1. An editor in the unfocused pane still receives visible state, guarding against hidden scroll restoration. `web/src/MountedViewLayers.test.tsx` covers this in “tells the editor tab its body is on screen even when another pane holds the focus.”
2. Switching away from a plugin leaves its video element mounted, guarding against reset playback. `web/src/MountedViewLayers.video-playback.test.tsx` covers this in “keeps the very same video element in the document when its tab loses focus.”
3. A docked plugin mounts in the sidebar only, guarding against duplicate instances. `web/src/MountedViewLayers.test.tsx` covers this in “leaves a docked plugin tab to the sidebar.”
4. An active harness keeps its task picker inside its own frame, guarding against overlays floating in the other pane. `web/src/MountedViewLayers.test.tsx` covers this in “renders the task picker inside the current harness tab when taskPickerOpen is true.”
5. A plugin supplies its original tab index on split and keeps the dirty handle registered. `web/src/MountedViewLayers.split-dirty.test.tsx` covers these in “splits the second tab at index one” and “puts the handle in the map and tells the strip the tab is dirty.”

## Assumptions

1. `web/src/shared/tab/visible-tabs.ts:16` derives `visibleLabels` from server selection and eligible center placements.
2. `web/src/theme.css:379` sets relative positioning on the `.tab-body` class shared by these frames.
3. `web/src/MountedViewLayers.tsx:124` checks `pickerSourceTab` before falling back to the current editor for the overlay placement.

## Existing functionality

1. `web/src/shared/tab/body-border.ts:1` supplies `tabBodyBorder` for the focused and muted borders.
2. `web/src/harness/HarnessTabLayer.tsx:40` uses `useStatusWindows` with the frame's active state.
3. `web/src/plugins/PluginTabLayer.tsx:35` already uses the visible and active distinction for its child and overlay.

## Implementation steps

1. Create `MountedTabBody` and colocate its visibility derivation. Use it from `MountedViewLayers`, `HarnessTabLayer`, and `PluginTabLayer`. Preserve frame keys, child refs, and picker placement. Run `$janissary/scripts/run.mjs check-diff`.
2. Update the split-tab behavior in `product/specs/tabs.md` to describe the visible editor's split action and the interaction boundary for hidden mounted views. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The frame occupies the same left or right center grid cell. Its focused border follows keyboard focus, while the visible secondary frame can still receive pointer interaction. Hidden bodies keep their content state while off screen and inert.
2. The editor's Split button stays in the metadata header of either visible pane when the action is available. It is absent in off-screen editor bodies. A visible editor that opened a picker keeps the overlay inside its own frame.

## Tests

- In `web/src/MountedViewLayers.split-dirty.test.tsx`, verify that a mounted off-screen editor's split callback is absent and a visible secondary editor can still split using its actual index.
- In `web/src/MountedViewLayers.test.tsx`, verify the right grid column and muted border of an unfocused visible editor with the picker explicitly sourced there. Verify a hidden editor is inert and retains its mounted child.
- Keep the existing playback, harness status, and plugin layer suites green.

## Out of scope

Changes to docked views, panes on the server, editor state persistence, and public commands or keys.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and the focused mounted view, split/dirty, playback, harness layer, and plugin layer suites. Open two editors in split panes and verify each visible editor can split when the action is available. Focus the other pane and check the unfocused border and picker placement. A hidden body that receives a split callback, takes focus, or loses its mounted content fails verification.

In a scratch app, Chromium verified that an off-screen editor stayed mounted without a Split button, both visible editors offered Split, the unfocused frame used the muted border, and the picker stayed inside the focused editor. Clicking Split in the unfocused editor moved it to the other pane.
