<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Tighten the banner-sweep expansion of the shared frame box so the soldier keeps its fill and the studio shadow camera does not inflate.

Existing Issue: computeFrameBox folds the banner's full-sweep bounding sphere - radius about 0.77 m about the hoist midpoint, so roughly 0.75 to 2.29 m vertically - into the box that both frameCamera and buildStudio consume, so the fitted camera pulls back about a quarter and the key light's shadow camera, sized from the same corners, grows by roughly half. Severity: 4/10

Existing Risk: 5/10 - The soldier renders visibly smaller than the documented 80% fill, worst in portrait where the widened horizontal radius constrains, and every cast shadow loses about a third of its texel density, with neither effect caught by a test.

Proposal Risk: 2/10 - A tighter bound must still guarantee no cropping at any turntable angle; the breeze tests already sample the cloth against the sphere, so the new bound needs its own containment assertion before the sphere is dropped.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "tighten the banner-sweep frame box and keep the studio shadow frustum at its former size". In demo/janus/soldier.js computeFrameBox, the banner sphere is applied to all three axes although the turntable only rotates about y: keep the horizontal square widening for rotation invariance but derive it from the banner's actual footprint (the rest geometry already in the box plus the ripple and clearance margin), and bound y by the cloth's real extent rather than by hoistHeight/2 + widestRowWidth. The swept extent is already sampled by the breeze tests in scripts/demo-janus.test.mjs, so a per-axis bound can be justified from the same evidence. Also stop handing the enlarged box to buildStudio: keep a figure-measured box for the key light target and the shadow camera's extents, or pass the shadow extents separately, so shadow resolution stays as calibrated. Add tests that pin the no-crop guarantee (the frame box contains the breezed cloth's transformed bounds at several turntable angles) and that the studio shadow camera radius does not grow when the banner sweep is added.


* Reuse the idle's period constants, modulo helper, and cosine ease in the banner breeze instead of declaring second copies.

Existing Issue: The breeze section declares TURNTABLE_PERIOD = 20, BANNER_TWO_PI, and a 10-second droop period implied by five keys spaced 2.5 s apart, beside the existing IDLE_LOOK_PERIOD = 20, IDLE_TWO_PI, and IDLE_STAFF_PERIOD = 10, and it re-implements idleModulo twice and the cosine ease that idleRamp already expresses. Severity: 2/10

Existing Risk: 2/10 - The invariant that every breeze period divides the 20-second loop lives in three unconnected places, so editing one period silently breaks the exact loop the tests assert, and the copied wrap logic can drift from the idle's on a negative-seconds fix.

Proposal Risk: 1/10 - Aliasing the constants is only unsafe if a top-level initializer reads them before the idle section assigns them, so the shared names must be read inside functions only.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "share the idle's helpers and loop constants with the banner breeze". In demo/janus/soldier.js, replace the two inline wrap expressions in bannerShape and bannerDroop with idleModulo, which already handles negative values, and express bannerDroop's eased interpolation through idleRamp(t, index * BANNER_DROOP_STEP, BANNER_DROOP_STEP, BANNER_DROOP_KEYS[index], BANNER_DROOP_KEYS[index + 1]) - or extract one shared cosine-ease helper if idleRamp's clamp semantics do not fit. Replace BANNER_TWO_PI with IDLE_TWO_PI and either alias TURNTABLE_PERIOD to IDLE_LOOK_PERIOD or extract a single loop-period constant both the turntable and the idle read, and derive BANNER_DROOP_STEP from the key count so the droop table and its period cannot disagree. Because the idle constants and helpers are declared later in the file than the breeze code, read them only inside functions, never from a top-level initializer. The existing tests "drives the fly droop on a 10-second eased table" and "repeats exactly every 20 seconds" pin the behaviour and must keep passing unchanged.
