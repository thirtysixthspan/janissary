# Cover the throwing WebGL probe in demo startup tests

**Complexity: 2/10** — 5 requirements and 5 startup scenarios with no production lines added (p=3.50).

## Goal

Pin the demo script's throwing WebGL probe path with an automated startup case, so removing or breaking the probe's catch cannot leave every startup assertion green while a browser whose context creation throws is left on the loading line with no failure sentence.

## Requirements

1. A case whose trial canvas context creation throws shows the WebGL sentence `This demo requires WebGL, which is unavailable in this browser.`.
2. That throwing-probe case creates no renderer.
3. That throwing-probe case does not set the first-frame rendered flag.
4. The existing startup cases and their fakes — missing vendored global, null trial context, renderer construction throws, and successful first frame — remain unchanged and keep passing.
5. No change is made to `demo/janus/soldier.js`, whose catch already returns the unavailable outcome, and the demo behavior spec reflects that a throwing probe lands on the same WebGL-unavailable sentence.

## Design decisions

- Extend `runSoldierScript` in `scripts/demo-janus.test.mjs` only, with an option that makes the trial canvas `getContext` throw instead of returning the configured trial context, because the entry asks for test coverage of an existing guard.
- Keep the option boolean and default-off, so the missing-global, null-context, renderer-throws, and success cases keep their existing fakes and outcomes unchanged.
- Add one case in the existing startup describe block, asserting the WebGL sentence, zero renderer constructions, and the first-frame flag unset, mirroring the neighbouring null-context case.
- Make no production change to `demo/janus/soldier.js`, because its probe already catches a throw and returns false.
- Update `product/specs/three-js-soldier-demo.md` startup prose only to name the throwing-probe outcome as the same WebGL-unavailable sentence, with no other behavior change.

## Preserved behavior

1. The missing vendored-global load-failure outcome must keep showing its sentence with no renderer and no first-frame flag. Representative existing test: `shows the load-failure sentence and creates no renderer when the vendored global is missing` in `scripts/demo-janus.test.mjs`.
2. The null trial-context outcome must keep showing the WebGL sentence with no renderer and no first-frame flag. Representative existing test: `shows the WebGL sentence and creates no renderer when the trial context is unavailable` in `scripts/demo-janus.test.mjs`.
3. The renderer-throws outcome must keep showing the WebGL sentence after one attempted construction with no first frame. Representative existing test: `shows the WebGL sentence when renderer creation throws` in `scripts/demo-janus.test.mjs`.
4. The successful outcome must keep rendering once, setting the first-frame flag, and hiding the status slot. Representative existing test: `renders once, sets the first-frame flag, and hides the status on success` in `scripts/demo-janus.test.mjs`.

## Assumptions

1. The probe guards context creation with a catch returning false: `return Boolean(trialCanvas.getContext('webgl2')` at `demo/janus/soldier.js:9` and `catch` at `demo/janus/soldier.js:10`.
2. A false probe result shows the WebGL sentence and returns before renderer creation: `showStatus(webglUnavailableMessage)` at `demo/janus/soldier.js:28`.
3. The test helper's trial canvas currently only returns the configured context: `return trialContext` at `scripts/demo-janus.test.mjs:33`, so no existing case can reach the catch.
4. The helper already records renderer constructions for assertions: `rendererCalls.push(options)` at `scripts/demo-janus.test.mjs:56`.
5. Each startup case runs in a fresh context: `vm.createContext(sandbox)` at `scripts/demo-janus.test.mjs:89`.

## Existing functionality

1. The helper accepts case options including `trialContext` and `rendererThrows` at `scripts/demo-janus.test.mjs:28`; the new throwing option follows the same option pattern.
2. The null-context case already asserts the WebGL sentence, zero renderers, and unset first-frame flag at `scripts/demo-janus.test.mjs:185`; the new case mirrors it with a throwing fake.
3. The Vitest server project already includes script tests under `scripts/**/*.test.mjs`, so no test configuration change is needed.

## Implementation steps

1. In `scripts/demo-janus.test.mjs`, extend `runSoldierScript` with an option that makes the trial canvas `getContext` throw instead of returning the configured trial context, keeping all existing defaults and fakes unchanged, and add a throwing-probe case asserting the WebGL sentence, zero renderer constructions, and the first-frame flag unset. Run `npm --silent run check:diff -- --quiet` after this step.
2. Update `product/specs/three-js-soldier-demo.md` so its startup section states that a browser whose WebGL probe throws also shows the WebGL-unavailable sentence. Run `npm --silent run check:diff -- --quiet` after this step.

## Tests

- `scripts/demo-janus.test.mjs`: new throwing-probe case (requirements 1–3) in a fresh context per case, alongside the unchanged missing-global, null-context, renderer-throws, and success cases (requirement 4).
- Preserved behavior entries above name the existing tests that must keep passing.

## Out of scope

- Any change to `demo/janus/soldier.js`, `demo/janus/index.html`, or the vendored bundle.
- Proving real WebGL context creation in an automated test; that remains covered by the manual browser check noted beside the startup cases.
- Changes under `documentation/user-documentation/` or `documentation/developer-documentation/`, and any help page change, since no command, flag, or key binding changes and the resolved entry asks for none.

## Verification

- Run `npm --silent run check:diff -- --quiet` after each implementation step and confirm all demo startup and structural cases pass.
- Manual check: temporarily reasoning through the new case — without the probe catch in `demo/janus/soldier.js`, the throwing fake would propagate out of the script instead of showing the WebGL sentence, so the new assertion would fail; with the catch kept, the case passes. Confirm no diff touches `demo/janus/soldier.js`.
