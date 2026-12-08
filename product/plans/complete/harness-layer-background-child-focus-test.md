# Make the HarnessTabLayer background-child test assert keyboard focus

**Complexity: 1/10** — test-only change: 0 production lines and files, 4 requirements, 1 scenario (p=2.97)

## Goal

The background-child case in `web/src/harness/HarnessTabLayer.test.tsx` promises, by its name and by the delegation plan's Tests item 7, that a delegated child leaves the current tab and keyboard focus alone until a normal tab switch focuses its terminal. It currently renders the child visible and asserts only the `active` prop, so nothing pins the hidden, `inert` wrapper that actually keeps a background child's terminal from taking focus. This change makes the test render the child the way `MountedViewLayers` does when it is not on screen, assert the wrapper the behavior depends on, and record handle focus calls so the test shows none happen before the switch.

## Requirements

1. A background child rendered with `visible` false while another tab is current has its `[data-tab-label="child"]` wrapper marked `inert` and hidden (`display: none`), from the entry's "assert its `[data-tab-label="child"]` wrapper carries `inert` and is hidden".
2. The background child's `HarnessTab` receives `active` false, and its handle's `focus()` is never called before the switch, from "have the `HarnessTab` mock record `focus()` calls through `useImperativeHandle` so the test asserts none happen before the switch".
3. After a normal tab switch (the child becomes visible and current), the wrapper is no longer `inert` and is displayed, `HarnessTab` receives `active` true, and focusing it through the registered handle, as `useFocusOnTabSwitch` does, records exactly one `focus()` call, from "until a normal tab switch focuses its terminal".
4. The test's name matches its final assertions, from "Rename the test if its final assertions differ from its name".

## Design decisions

- Test-only change; `web/src/harness/HarnessTabLayer.tsx` is not edited, per the entry's "The component ... is not changed".
- Render the background child with `visible` false because `MountedViewLayers` passes `visible={visibleLabels.includes(t.label)}`, which is false for a tab that is neither current nor the split secondary (see Assumptions 1).
- Simulate the tab switch's focus through the shared `harnessHandles` map, the same path `useFocusOnTabSwitch` uses (Assumption 3), so the layer's handle registration is exercised too.
- Let the `layer` helper accept `visible` and a `harnessHandles` map as optional arguments so the other cases keep their current calls.

## Preserved behavior

1. The current harness tab auto-shows its schedule window and hides it after the timeout; a regression would stop the window appearing. Pinned by "auto-shows the schedule window of the current harness tab".
2. A non-current harness tab never auto-shows its schedule window when the current tab changes. Pinned by "does not auto-show a harness tab that is not current when the current tab changes".
3. An ssh harness popup row opens its record through the client with the tab's own label. Pinned by "opens an ssh harness popup record row through the client with its own label".

## Assumptions

1. `web/src/MountedViewLayers.tsx:99` passes `visible={visibleLabels.includes(t.label)}` to each `HarnessTabLayer`.
2. `web/src/harness/HarnessTabLayer.tsx:46` sets `inert={!isVisible}` and `display: isVisible ? 'flex' : 'none'` on the `data-tab-label` wrapper.
3. `web/src/useFocusOnTabSwitch.ts:16` focuses a harness through `harnessHandles.current.get(harnessPtyId)?.focus()`.
4. `web/src/harness/HarnessTab.tsx:40` focuses the terminal on mount with `onMount: (term) => { term.focus(); }`, which is why the hidden `inert` wrapper is the real guard.

## Existing functionality

1. The `HarnessTab` mock in `web/src/harness/HarnessTabLayer.test.tsx:12` already exposes a handle through `useImperativeHandle`; it is extended to record `focus` calls in the hoisted `harnessProps`.
2. The `layer` helper at `web/src/harness/HarnessTabLayer.test.tsx:40` builds the layer; it is extended with optional `visible` and `harnessHandles` arguments.

## Implementation steps

1. In `web/src/harness/HarnessTabLayer.test.tsx`, add a `focused` counter to the hoisted `harnessProps`, have the mock handle's `focus` increment it, and extend `layer` with optional `visible` (default true) and `harnessHandles` arguments. Rewrite and rename the background-child case to render the child with `visible` false while the caller is current, assert the wrapper is `inert` and hidden with `active` false and no focus calls, then rerender it visible and current, assert the wrapper is shown and not `inert` with `active` true, focus it through the shared handle map, and assert one focus call. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `web/src/harness/HarnessTabLayer.test.tsx`: the renamed background-child case covers Requirements 1–4. The other three cases cover Preserved behavior 1–3 unchanged.

## Out of scope

- Changing `HarnessTabLayer.tsx`, `HarnessTab.tsx`, or the focus-on-switch hook.
- Testing that the real xterm focus is refused inside an `inert` subtree, which jsdom does not model.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then confirm the new assertions guard the wrapper: temporarily change `inert={!isVisible}` to `inert={false}` in `web/src/harness/HarnessTabLayer.tsx`, see the background-child case fail, and restore it.
