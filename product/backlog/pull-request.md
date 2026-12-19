<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Close the functionality gap where a close-up capture stops tracking its named region after a visitor drag or arrow key turns the figure.

Existing Issue: The close-up camera computes its look-at target only when the area is selected or the viewport resizes, so turning the model during a close-up leaves the camera aimed at the old world-space point while the named hand or banner region drifts off-center and can leave the frame on narrow viewports. Severity: 5/10

Existing Risk: 5/10 - A visitor or reviewer using a close-up capture URL to inspect the banner or hands loses the selected region as soon as they turn the figure, and narrow page panels clip it entirely, making capture mode's close-up framing unreliable.

Proposal Risk: 2/10 - Making the camera target follow the rotating model and making the close-up bound rotation-safe is confined to camera framing and can be verified in Node and the existing inspection URLs without touching input or the full-figure view.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "keep close-up capture framing on the rotated named region". In `demo/yusuf/camera.js`, refresh the active frame's target from `targetFor(frame, model)` from `demo/yusuf/framing.js` whenever the model turns and before each render (call it from `scene.frame` in `demo/yusuf/scene.js` and from `reframe`), so box frames whose center is offset from the vertical axis track the rotated hand or banner while the full sphere and face frame remain centered on the axis. Make the close-up bound rotation-safe for narrow viewports, for example by fitting a sphere around the region's center with its maximum rest-pose radial extent instead of the axis-aligned box depth plus half extent, so the named region stays inside the frame with margin through a full turn at 1280x740 and 360x760. Extend the camera-rig tests in `scripts/demo-yusuf.test.mjs` with an offset close-up region on a real vendored Three.js group, select a capture area, rotate the model, and assert the camera target tracks the rotated region center and every region vertex stays inside both frame axes at both aspects; keep the full-figure framing, tilt, resize, and head-override behavior unchanged. Recheck `product/specs/yusuf-demo-camera-framing.md` and `product/specs/yusuf-demo-capture-urls.md` against the result.


* Align the plan's camera-framing promise with the knee-height clamp so resizing no longer claims an unconditional preserved tilt.

Existing Issue: Reframing computes the minimum tilt from the new fit distance, so a tilt chosen at the lower limit in a 1280x740 landscape viewport (about -8.1 degrees) becomes about -4.0 degrees at 360x760 and about -0.3 degrees at 32x900, contradicting the plan, spec, and description statements that the selected tilt stays where the visitor leaves it across resizes. Severity: 4/10

Existing Risk: 4/10 - A visitor who picks a low tilt and narrows the page panel sees the camera angle jump, and a reviewer trusting the framing promise or verification step expects behavior the page does not deliver.

Proposal Risk: 1/10 - Updating the camera-framing wording and adding a deterministic tilt-clamp test requires no rendering change and leaves the full-figure framing untouched.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "correct the camera-framing tilt promise on resize". Update `product/specs/yusuf-demo-camera-framing.md`, the resize expectations in the pull request description, and the matching camera requirement and design wording in `product/plans/complete/three-js-janissary-soldier-demo.md` to state the implemented rule: resize preserves the starting eye height before any tilt and preserves a selected tilt only while it stays at or above the recomputed knee-height floor, after which it clamps up to the new minimum; remove the unconditional promise that the tilt stays where left across resizes. Add a camera-rig test in `scripts/demo-yusuf.test.mjs` using the real vendored Three.js modules and a stubbed canvas that sets the lower bound at 1280x740, resizes to 360x760, and asserts the resulting tilt matches the new floor and the camera eye height remains at least 0.5; keep the tilt setter, bounds computation, and full framing behavior otherwise unchanged.


* Deliver the plan's vignette promise so the figure renders at full brightness instead of being dimmed at its extremities.

Existing Issue: The page vignette begins darkening at 48% of the farthest-corner radial ellipse, while the figure's staff tip and boots extend beyond that radius in the default viewport, so the overlay darkens parts of the figure instead of leaving it at full brightness as the plan, spec, and description state. Severity: 3/10

Existing Risk: 3/10 - The figure's staff tip and boots lose contrast under the overlay on every viewport, contradicting the stated corner-only vignette contract and the verification expectation that only the corners darken.

Proposal Risk: 1/10 - Moving two gradient color stops in the existing stylesheet leaves layout, layer order, pointer behavior, and all other styling unchanged.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "keep the vignette off the figure". In `demo/yusuf/styles.css`, move the clear stop of the `body::after` radial gradient outward past the figure's maximum rendered extent at 1280x740 and 1280x800 (for example keep it transparent through about 65% of the farthest-corner ellipse, then place the intermediate 0.24 stop around 82% and the final 0.68 stop at 100%) so the vignette remains corner-only while still sitting above the canvas and below the status slot. Keep the radial backdrop, layer order, and `pointer-events: none` rule unchanged. Verify in the served page at 1280x740, 360x760, and 32x900 that the staff tip, börk, banner, and boots stay at the same brightness as with the vignette disabled while the corners still darken; confirm the production screenshots show no dimmed figure extremities. No spec change is needed once the implementation matches `product/specs/yusuf-demo-studio-lighting.md`.


* Correct the pull request description's claim that the offline test verifies Three.js archive integrity.

Existing Issue: The description says the offline test checks archive integrity, but the test only asserts recorded integrity and shasum strings against duplicate literals in the same file and validates the vendored file set, license, revision, and per-file SHA-256 digests, with no archive to verify. Severity: 2/10

Existing Risk: 2/10 - A reviewer trusts a supply-chain archive-integrity check that is not actually performed, so the wording overstates what the offline test guarantees even though the per-file digests pin the vendored files.

Proposal Risk: 1/10 - Rewording the description and test title requires no behavior change and makes the verification scope accurate.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "describe the Three.js pin verification accurately". Rewrite the sentence in the pull request description's What section to say the offline test checks the exact vendored file set, upstream license, `REVISION` 187, and per-file SHA-256 digests, while the registry integrity and shasum values are recorded pin metadata for refresh-time verification; rename the test in `scripts/demo-yusuf.test.mjs` and adjust its comments to drop the claim that archive integrity is verified offline. Do not change the vendored files or digests; if actual archive verification is wanted, it belongs to the pin-refresh authoring step where an archive exists, not this offline test.
