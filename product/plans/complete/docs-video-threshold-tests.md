# Make the documentation video tests depend on the scroll observer's threshold

**Complexity: 1/10** — no production changes, 4 requirements, 4 scenarios (p=3.31)

## Goal

The video player starts a landing page video, and continues a scrolled-away one, once half of it is visible. In a browser that only works because the player asks its `IntersectionObserver` to report at half visible. The tests must fail when that request is wrong or missing. Today they pass, because their fake observer reports every scroll position.

## Requirements

1. The player tests fail when the observer isn't asked to report at half visible. Source: the backlog entry, "Someone could remove the `threshold` option, or change it to 0 alone, and every test would still pass."
2. A muted start still waits until half of the video is visible. Source: `product/specs/docs-videos.md`, "once at least half of it is visible".
3. A video paused by scrolling still continues at half visible. Source: the same spec, "continues when at least half of it is visible again".
4. The component's half-visible test fails for the same wrong options. Source: the delegated request to decide whether the component's fake "needs the same care".

## Design decisions

- Fake the browser's reporting rule rather than assert the option's value, so the tests check behavior and a refactor that reports at the same points still passes. Source: *Asserts observable behavior* in the test standards.
- Report a target on the first look, then only when the number of thresholds reached changes or the target enters or leaves view. Treat a missing threshold as 0, as browsers do.
- Share one fake between the two test files. The component test makes the same half-visible claim, and a faithful fake is too large to copy.
- Keep the test names and each file's `scrollTo` helper, so the pull request description's citations stay correct.

## Preserved behavior

1. A video the visitor paused must never resume because of scrolling. Pinned by `leaves a video the visitor paused as it is` in `scripts/docs-video-player.test.mjs`.
2. A video that becomes ready out of view must never play before it returns. Pinned by `holds a video that becomes ready out of view until it returns` in the same file.
3. Teardown must never leave the observer watching. Pinned by `stops the timer, the observer and the player without reporting the end` in the same file.

## Assumptions

1. The player asks for both reports it needs: `documentation/.vitepress/video-player.ts:216`, `threshold: [0, VISIBLE_RATIO]`.
2. The player reads only the newest report: `documentation/.vitepress/video-player.ts:215`, `entries.at(-1)!`.

## Existing functionality

1. A shared test helper beside the tests in `scripts/`: `scripts/git-fixture.mjs:1`, "Scratch git repositories for script tests."

## Implementation steps

1. Add `scripts/viewport-fixture.mjs`. It creates a fresh viewport with an observer class to stub in, a function that scrolls everything observed to a visible share, and a check for whether anything is still observed. Replace the `FakeObserver` in `scripts/docs-video-player.test.mjs` and `scripts/docs-video-component.test.mjs` with it. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/docs-video-player.test.mjs`: `waits for half of the element before a muted start, contacting nothing until then` (1, 2) and both cases of `pauses out of view and continues at half visible, muted: %s` (1, 3) keep their steps and now depend on the option.
- `scripts/docs-video-component.test.mjs`: `starts muted at half visible, without moving focus` (4) does too.

## Out of scope

- The player itself, whose behavior is correct, and so the spec.
- The other entry in the pull request backlog.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then change the `threshold` option in `documentation/.vitepress/video-player.ts` in turn to nothing, `0`, `[0, 0.4]` and `[0, 0.6]`, and run the two test files each time. The four tests named above must fail and the others pass. Restore the option afterwards. A run where all tests pass would show that the fake still ignores the option.
