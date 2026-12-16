# Share the plugin render error boundary

**Complexity: 1/10** — About 24 added production lines, two existing host files, and four test scenarios (p=3.37).

## Goal

Replace the two identical plugin render error boundaries with one component so both hosts use the same fallback and reporting behavior.

## Requirements

1. The tab and overlay hosts use “one shared boundary defined beside the other shared host primitives.”

## Design decisions

- Put the boundary under `web/src/shared` and preserve its existing children and failure callback interface.
- Keep the overlay's event guards and each host's reporting callback at the existing call sites.

## Preserved behavior

1. A tab plugin exception reports once and leaves a sibling plugin running. “contains a render exception, reports it once, and keeps a sibling plugin rendering” pins this behavior.
2. Exceptions in the overlay render function and in descendants are both reported. “contains a render function that throws, and reports it” and “contains a component the overlay rendered that throws, and reports it” cover both sources.
3. Overlay key and open exceptions stay contained, as pinned by “keeps a throwing key handler from escaping, and reports it” and “keeps a throwing open hook from escaping, and reports it”.

## Assumptions

1. `web/src/overlay-plugins/guarded-overlay.tsx:31` calls `overlay.render(anchor)` inside a descendant so the boundary can catch it.

## Existing functionality

1. `web/src/plugins/PluginBody.tsx:26` calls `onFailure(error)` from React's commit phase and renders a null fallback.

## Implementation steps

1. Create `web/src/shared/ErrorBoundary.tsx`, replace both host-local classes with it, and run `$janissary/scripts/run.mjs check-diff`.
2. Record the general overlay render failure behavior in `product/specs/keyboard-navigation.md` beside the overlay keyboard behavior. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

Use the existing `web/src/plugins/PluginBody.test.tsx` and `web/src/overlay-plugins/guarded-overlay.test.tsx` cases for normal rendering, render failures, sibling isolation, and event-handler failures.

## Out of scope

Plugin contracts, loading and activation, and reporting text.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Exercise the throwing tab and overlay fixtures and confirm only the affected plugin disappears while the expected failure reaches the host.
