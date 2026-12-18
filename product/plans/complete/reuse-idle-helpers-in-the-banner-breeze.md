# Reuse the idle's loop constants and easing helpers in the banner breeze

**Complexity: 3/10** — a small deduplication in one production file plus two focused tests: `bannerDroop` and `bannerShape` read the idle's constants and helpers, and no top-level initializer may read them.

## Goal

The banner breeze in `demo/janus/soldier.js` declares its own copies of the 20-second loop period, of 2π, and of the 10-second droop period implicit in five keys spaced 2.5 s apart, beside the resting idle's `IDLE_LOOK_PERIOD`, `IDLE_TWO_PI`, and `IDLE_STAFF_PERIOD` declared later in the same file. It also re-implements the idle's modulo wrap twice and the cosine ease that `idleRamp` already expresses. Every period in the breeze must divide the 20-second loop for the cloth to loop exactly, so the invariant currently lives in three unconnected places and editing one silently breaks the exact loop the tests assert. This change makes the breeze read the idle's constants and helpers, keeping the duplicate wrap logic from drifting on a negative-seconds fix, while the rendered motion stays identical.

## Requirements

1. The breeze declares no second copy of the loop period, 2π, or the droop step: `bannerShape`, `bannerDroop`, and the turntable rotation read `IDLE_LOOK_PERIOD`, `IDLE_TWO_PI`, and `IDLE_STAFF_PERIOD` from the resting idle.
2. Both inline wraps in the breeze resolve their time with `idleModulo`, including negative seconds: `bannerShape(-1)` matches `bannerShape(19)` and `bannerDroop(-2.5)` matches `bannerDroop(7.5)`.
3. `bannerDroop`'s step is derived from the key count and the idle's 10-second period, `IDLE_STAFF_PERIOD / (BANNER_DROOP_KEYS.length - 1)`, so the table and its period cannot disagree, and its between-key interpolation comes from `idleRamp`.
4. No top-level initializer in the breeze reads an idle constant or helper: the idle section is declared later in the file, so `var` hoisting would hand an initializer `undefined`. Every read happens inside a function called after the script has evaluated.
5. The existing banner breeze behavior is unchanged: the droop table values, its 10-second repeat, and the cloth's exact 20-second repeat all stay as they are.

## Design decisions

- Remove `TURNTABLE_PERIOD`, `BANNER_TWO_PI`, and `BANNER_DROOP_STEP` instead of aliasing them at top level. `var IDLE_LOOK_PERIOD` is hoisted but undefined while the breeze section's initializers run, so `var TURNTABLE_PERIOD = IDLE_LOOK_PERIOD;` would capture `undefined`; only function bodies may read the idle names.
- `bannerDroop` computes `var step = IDLE_STAFF_PERIOD / (BANNER_DROOP_KEYS.length - 1);` and wraps with `idleModulo(seconds, IDLE_STAFF_PERIOD)`. Deriving the step makes a key-count edit rescale the table instead of silently changing its period, and the period is the idle's own 10-second constant.
- The gust envelope stays `0.5 - 0.5 * Math.cos((IDLE_TWO_PI * t) / IDLE_LOOK_PERIOD)`. `idleRamp` spans one half-cosine over its duration, which is exactly the droop's between-key ease, but the gust is a full raised cosine over the loop: `idleRamp(t, 0, IDLE_LOOK_PERIOD, 0, 1)` would halve its frequency.
- The turntable rotation keeps its `% IDLE_TWO_PI`; only the constant names change.
- No spec change: the rendered motion is identical, so no user-visible behavior changes.

## Preserved behavior

1. The breeze repeats exactly every 20 seconds. The regression this guards is a wrap or period change that leaves a seam at the loop point. Pinned by `repeats exactly every 20 seconds` under `describe('demo/janus banner breeze')` in `scripts/demo-janus.test.mjs`.
2. The fly droop keeps its 10-second five-key eased table: 60 at 0, 50 at 2.5, 60 at 5, 65 at 7.5, 60 at 10, staying within [50, 65] with a near-zero slope at each key. Pinned by `drives the fly droop on a 10-second eased table`.
3. The rest drape at elapsed zero stays exactly the rest cloth, pinned by `reproduces the rest drape exactly at elapsed zero`.

## Assumptions

1. `demo/janus/soldier.js:1273` `var IDLE_TWO_PI = Math.PI * 2;`, `demo/janus/soldier.js:1275` `var IDLE_LOOK_PERIOD = 20;`, and `demo/janus/soldier.js:1276` `var IDLE_STAFF_PERIOD = 10;` are the only declarations of those values, and every breeze use runs after the script's top level.
2. `demo/janus/soldier.js:1298` `function idleRamp(value, start, duration, from, to)` clamps its phase to [0, 1] and returns a half-cosine ease; inside the droop's `[index * step, (index + 1) * step)` window the clamp never engages.
3. `scripts/demo-janus.test.mjs` `breezeGlobals()` evaluates the whole source into a fresh `node:vm` context, so tests see post-initialization values.

## Existing functionality

1. `demo/janus/soldier.js:1290` `function idleModulo(value, period)` already wraps any value into [0, period) with `Math.floor`, handling negatives.
2. `demo/janus/soldier.js:1298` `function idleRamp(value, start, duration, from, to)` already implements the cosine ease the droop interpolates.
3. `demo/janus/soldier.js:1273-1276` already declares the shared 2π and the 4-, 20-, and 10-second periods.
4. `scripts/demo-janus.test.mjs:1426` `describe('demo/janus banner breeze')` already builds a bare-vm context and pins the droop table and the 20-second loop.

## Implementation steps

1. In `demo/janus/soldier.js`, delete the `TURNTABLE_PERIOD`, `BANNER_TWO_PI`, and `BANNER_DROOP_STEP` declarations. Rewrite `bannerDroop` to derive `step` from `IDLE_STAFF_PERIOD` and `BANNER_DROOP_KEYS.length`, wrap with `idleModulo(seconds, IDLE_STAFF_PERIOD)`, and interpolate with `idleRamp(t, index * step, step, BANNER_DROOP_KEYS[index], BANNER_DROOP_KEYS[index + 1])`. Rewrite `bannerShape`'s wrap as `idleModulo(seconds, IDLE_LOOK_PERIOD)`, use `IDLE_TWO_PI` in the gust and ripple sine, and update the turntable rotation to `((IDLE_TWO_PI * elapsed) / IDLE_LOOK_PERIOD) % IDLE_TWO_PI`. Run `npm --silent run check:diff -- --quiet` (`$janissary/scripts/run.mjs check-diff`).
2. In `scripts/demo-janus.test.mjs`, add the two tests below to the banner breeze group. Run `npm --silent run check:diff -- --quiet` (`$janissary/scripts/run.mjs check-diff`).

## Tests

- `wraps negative seconds into the breeze cycle`, in `scripts/demo-janus.test.mjs` under `describe('demo/janus banner breeze')`: expects `bannerDroop(-2.5)` to equal `bannerDroop(7.5)`, `bannerDroop(-10)` to be 60, and the `bannerShape` position and normal arrays at -1 to match those at 19 by maximum difference. This pins requirement 2.
- `shares the idle's loop constants and easing helpers`, same group: slices the source from `function bannerDroop` through the end of `bannerShape` and expects `idleModulo`, `idleRamp`, `IDLE_STAFF_PERIOD`, `IDLE_LOOK_PERIOD`, and `IDLE_TWO_PI` to appear, and expects the file not to declare `TURNTABLE_PERIOD`, `BANNER_TWO_PI`, or `BANNER_DROOP_STEP`. This pins requirements 1, 3, and 4.
- The existing `repeats exactly every 20 seconds`, `drives the fly droop on a 10-second eased table`, and `reproduces the rest drape exactly at elapsed zero` stay green unchanged, pinning requirement 5.

## Out of scope

- No visual or behavioral change; the animation is identical.
- No spec change and no help change, because no user-visible behavior changes.
- The gust's raised cosine stays written out; only the droop's half-cosine ease moves to `idleRamp`.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` and confirm lint passes for `demo/janus/soldier.js` and `scripts/demo-janus.test.mjs` and the demo suite is green.
- Concrete manual check: the structural test fails if any duplicated constant returns, and the negative-wrap test fails if either wrap stops using `idleModulo` or its period changes. The two existing breeze tests fail if the droop table or the 20-second loop changes.
