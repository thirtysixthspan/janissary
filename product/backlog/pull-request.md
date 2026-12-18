<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Reuse the idle's period constants, modulo helper, and cosine ease in the banner breeze instead of declaring second copies.

Existing Issue: The breeze section declares TURNTABLE_PERIOD = 20, BANNER_TWO_PI, and a 10-second droop period implied by five keys spaced 2.5 s apart, beside the existing IDLE_LOOK_PERIOD = 20, IDLE_TWO_PI, and IDLE_STAFF_PERIOD = 10, and it re-implements idleModulo twice and the cosine ease that idleRamp already expresses. Severity: 2/10

Existing Risk: 2/10 - The invariant that every breeze period divides the 20-second loop lives in three unconnected places, so editing one period silently breaks the exact loop the tests assert, and the copied wrap logic can drift from the idle's on a negative-seconds fix.

Proposal Risk: 1/10 - Aliasing the constants is only unsafe if a top-level initializer reads them before the idle section assigns them, so the shared names must be read inside functions only.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "share the idle's helpers and loop constants with the banner breeze". In demo/janus/soldier.js, replace the two inline wrap expressions in bannerShape and bannerDroop with idleModulo, which already handles negative values, and express bannerDroop's eased interpolation through idleRamp(t, index * BANNER_DROOP_STEP, BANNER_DROOP_STEP, BANNER_DROOP_KEYS[index], BANNER_DROOP_KEYS[index + 1]) - or extract one shared cosine-ease helper if idleRamp's clamp semantics do not fit. Replace BANNER_TWO_PI with IDLE_TWO_PI and either alias TURNTABLE_PERIOD to IDLE_LOOK_PERIOD or extract a single loop-period constant both the turntable and the idle read, and derive BANNER_DROOP_STEP from the key count so the droop table and its period cannot disagree. Because the idle constants and helpers are declared later in the file than the breeze code, read them only inside functions, never from a top-level initializer. The existing tests "drives the fly droop on a 10-second eased table" and "repeats exactly every 20 seconds" pin the behaviour and must keep passing unchanged.
