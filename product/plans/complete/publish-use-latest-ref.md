# Publish the latest-value ref for tab plugins
**Complexity: 5/10** — about 75 added lines across 28 existing production files and one API requirement (p=5.61).

## Goal

Give tab plugins and host hooks one way to keep a stable ref pointed at the latest render value. This supports long-lived listeners and terminal callbacks that need current props and state.

## Requirements

1. “Publish `useLatestRef` from `web/src/plugins/api.ts`” so a plugin can access the shared hook through the published client entry point. Add an API export assertion alongside the existing shared-helper assertions.

## Design decisions

- Replace unconditional render assignments with the shared hook at the same point in the hook sequence. Concrete tab plugins import it from their client API. Host code imports it from shared.
- List the returned stable refs as dependencies where React's exhaustive-dependencies rule requires them.
- Keep the v3 API version for this additive export.

## Preserved behavior

1. `updates the ref to the latest value on rerender without changing ref identity` guards against stale values and listener reinstallation.
2. `survives a tab switch, which hands it a fresh capability object` guards against replacing the shell terminal on rerender.
3. `does not re-scroll the caret into view on reactivation when the cursor has not moved` guards against losing a remembered editor scroll position after an unrelated rerender.

## Assumptions

1. `web/src/shared/useLatestRef.ts:5` returns `React.RefObject<T>` and refreshes the value synchronously during render.
2. `web/src/plugins/usePluginCapabilities.tsx:73` uses `chordsRef` to compare old and new chord declarations before deciding when to replace its value.

## Existing functionality

1. Reuse `useLatestRef` in `web/src/shared/useLatestRef.ts:5` for each matching pair.
2. Follow the additive `useTransientValue` export at `web/src/plugins/api.ts:173` for the public entry point.

## Implementation steps

1. Publish `useLatestRef` from the client API and run `$janissary/scripts/run.mjs check-diff`.
2. Replace the reviewed render-time pairs in the plugin, editor, shell, drag, selection, and dialog hooks and adjust dependency arrays to include the stable returned refs. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

Add one export identity assertion in `web/src/plugins/api.test.ts`. Run the shared-hook rerender checks, related client tests for the converted hooks, and the frozen tab plugin compatibility suites.

## Out of scope

Conditional ref assignments, manually managed resources and DOM handles, and tab-plugin API version changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Submit `help version` in a shell plugin's application command bar, switch tabs and back, and submit `help tabs`. The active shell tab should show the second command's response and its existing terminal should remain attached.
