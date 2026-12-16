# Expose the soldier canvas as an image with its accessible name

**Complexity: 1/10** — one attribute on the demo page, one extended assertion, and one spec sentence (p=3.41).

## Goal

The demo page's canvas already carries the accessible name `Rotating 3D rendering of a Janissary soldier`, but a `<canvas>` has no implicit ARIA role, so it computes to `generic`, which does not support naming. Give the canvas an explicit image role so assistive technology actually announces the name, and pin that exposure in the existing check so it cannot regress.

## Requirements

1. `#janus-canvas` in `demo/janus/index.html` carries an explicit image role beside its existing `aria-label`, so the accessible name is exposed in the accessibility tree instead of being dropped on a generic element.
2. The existing accessible-name assertion in `scripts/demo-janus.test.mjs` also requires that image role on the canvas tag, failing if the role is removed while the label stays.
3. `product/specs/three-js-soldier-demo.md` describes the canvas as an image exposed with that name.
4. Rendering, sizing, status handling, and rotation are unchanged: `demo/janus/soldier.js` is not edited and the whole existing demo suite keeps passing.

## Design decisions

- Use `role="img"` rather than another role because the canvas is a rendered figure, and `img` is the ARIA role that supports naming for a static visual. It is one attribute with no effect on rendering, sizing, or the animation loop.
- Extend the existing test named `carries the exact title, accessible name, and loading line` instead of adding a second test: read the canvas opening tag out of `INDEX_HTML` and assert it contains both `role="img"` and the exact `aria-label`, so the two attributes are pinned on the same element.
- Leave `demo/janus/soldier.js` untouched: `document.querySelector('#janus-canvas')` finds the canvas by id and never reads its role.

## Preserved behavior

1. The page shell keeps loading only relative classic scripts and a relative stylesheet, pinned by `loads only relative classic scripts and a relative stylesheet that exist on disk`.
2. Every runtime startup path and scene test keeps passing without a THREE fake change, since `soldier.js` is untouched; the representative test is `renders once, sets the first-frame flag, and hides the status on success`.
3. The status slot keeps `role="status"` and `aria-live="polite"`, pinned by the same accessible-name test's status-slot assertions.

## Assumptions

1. `<canvas>` has no implicit ARIA role; per the recorded entry it computes to `generic`, and `generic` does not support naming (`product/backlog/pull-request.md:8`).
2. `role="img"` is valid on `<canvas>` and does not change rendering, sizing, or pointer behavior; the entry rates the proposal risk 1/10 for exactly this reason (`product/backlog/pull-request.md:12`).
3. `scripts/**/*.test.mjs` runs in the server Vitest project (`vitest.config.ts:14`), so no test-config change is needed.
4. `check:diff` selects the server test project for a change under `scripts/` (`scripts/diff-checks.mjs`).

## Existing functionality

1. `scripts/demo-janus.test.mjs:8` already reads the page once into `INDEX_HTML`, and the test at `scripts/demo-janus.test.mjs:654-662` already asserts the title, the canvas accessible name, and the status-slot roles; extend it rather than adding a parallel check.
2. `product/specs/three-js-soldier-demo.md:5` already states the canvas accessible name; extend that sentence with the image exposure.

## Implementation steps

1. In `demo/janus/index.html`, add `role="img"` to the `#janus-canvas` element beside its `aria-label`. Run `$janissary/scripts/run.mjs check-diff`.
2. In `scripts/demo-janus.test.mjs`, extend the accessible-name test to match the canvas opening tag and require both `role="img"` and the exact label. Run `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/three-js-soldier-demo.md`, describe the canvas as an image named `Rotating 3D rendering of a Janissary soldier`. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. **Accessibility.** The canvas is a non-interactive image in the accessibility tree, named `Rotating 3D rendering of a Janissary soldier`. There are no focusable controls, key bindings, or visual changes; the page looks and rotates exactly as before.

## Tests

- `scripts/demo-janus.test.mjs`, test `carries the exact title, accessible name, and loading line`:
  - The canvas opening tag carries `role="img"` together with the exact `aria-label` (requirements 1 and 2).
  - The status slot keeps `role="status"` and `aria-live="polite"` (preserved behavior 3).
- The rest of the suite runs unchanged as the regression check that the demo's rendering, sizing, status handling, and rotation are untouched (requirement 4).

## Out of scope

- Any change to `demo/janus/soldier.js`, the scene, styles, or motion.
- Any role on the status slot or other elements.
- Documentation under `documentation/` (owned by `update-documentation.md`).

## Verification

- Run `$janissary/scripts/run.mjs check-diff` and confirm lint, typecheck, and the server test project pass, including `scripts/demo-janus.test.mjs`.
- Manual: open `demo/janus/index.html` from disk in a browser, inspect the canvas in the accessibility tree, and confirm it is an image named `Rotating 3D rendering of a Janissary soldier` while the soldier renders and rotates as before. Removing `role="img"` from the markup shows the failure: the canvas falls back to generic and the name is not exposed.
