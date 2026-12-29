# Test the documentation video component

**Complexity: 4/10** — 12 requirements and 12 test scenarios around ~4 added production lines in 2 files (p=5.15)

## Goal

`DocVideo.vue` decides whether a documentation video starts by itself, whether it starts with sound, and where keyboard focus goes afterwards. No test runs any of that. Mount the real component in tests, so that dropping the reduced-motion check or a focus rule fails a check before it reaches the published site.

## Requirements

1. A landing page video starts by itself, muted, once half of it is visible. Source: `product/specs/docs-videos.md`, "It starts by itself, muted, once at least half of it is visible."
2. That start never moves keyboard focus. Source: the same section, "never moves keyboard focus".
3. With reduced motion, the landing page video doesn't contact YouTube until a click. Source: "The visitor prefers reduced motion. YouTube isn't contacted until the click."
4. A video on any other page doesn't contact YouTube until a click. Source: "A page with a video contacts YouTube only once a video starts."
5. A click plays the video with sound and moves keyboard focus into the player. Source: "plays the video with sound on any page and moves keyboard focus into the player".
6. Focusing the still image before the video has started cancels the autoplay. Source: "The visitor moves keyboard focus to the still image before the video has started."
7. A click on a video that is waiting to autoplay replaces the waiting start. Source: "Clicking the image that early plays the video with sound instead."
8. When a video ends, the caption line goes blank. Source: "the still image returns and the caption line goes blank".
9. When a video ends, focus returns to the play button only if it was in the player. Source: "If keyboard focus was in the player, it returns to the play button."
10. Leaving the page stops a playing video and a waiting one. Source: "Leaving the page stops playback and captions."
11. Until the component has mounted, the still image is a link to YouTube and a click on it starts nothing here. Source: "Without JavaScript the image is a link to the video on YouTube."
12. A change under `documentation/.vitepress/` makes the diff-scoped check run the related server tests. Source: "Make sure the new tests run under both `npm test` and check:diff."

## Design decisions

- Load the Vue plugin in the existing `server` project. It transforms only `.vue` files, and no other server test imports one, so other files are treated as before. A new project would need changes to every test script.
- Import `@vitejs/plugin-vue` as `vitepress` installs it, with no change to `package.json`. See assumption 1.
- Run the real `video-player.ts` under the component, and fake only the browser and YouTube: `IntersectionObserver`, `matchMedia` and the `YT` global. Replace the caption loader, which downloads from GitHub, and `withBase`, whose module needs a running site.
- Keep the fakes in the new test file. The next repair changes the ones in `scripts/docs-video-player.test.mjs`.
- Leave the component unchanged.

## Preserved behavior

1. A change to Markdown outside `help/` selects no check. It must never start a test run. Pinned by `selects no checks for files no check covers` in `scripts/diff-checks.test.mjs`.
2. Server and client tests must run an assertion. The setting must never be lost from either project. Pinned by `requires every %s test to run an assertion` in `scripts/vitest-config.test.mjs`.

## Assumptions

1. `vitepress` installs both `vue` and `@vitejs/plugin-vue`, and `package.json` lists the plugin only as a version override: `package.json:89`, `"@vitejs/plugin-vue": "^6.0.7"`.
2. The server project already runs `scripts/` tests, and one can ask for jsdom itself: `scripts/docs-video-player.test.mjs:1`, `// @vitest-environment jsdom`.

## Existing functionality

1. The component under test: `documentation/.vitepress/theme/DocVideo.vue:43`, `onMounted(() => {`.
2. The style of fake observer and player to follow: `scripts/docs-video-player.test.mjs:17`, `class FakeObserver`.
3. The check selection to extend: `scripts/diff-checks.mjs`, `const touchesScripts`.

## Implementation steps

Run `$janissary/scripts/run.mjs check-diff` as the build command for each step, through `./scripts/run.mjs` because step 2 edits a script it uses.

1. Add the Vue plugin to the `server` project in `vitest.config.ts`, and add the component tests.
2. In `selectChecks` in `scripts/diff-checks.mjs`, select the server tests for paths under `documentation/.vitepress/`, and test that selection.
3. State the new selection in the diff-scoped check section of `product/specs/testing.md`. The behavior in `product/specs/docs-videos.md` doesn't change.
4. Correct the pull request description where it says no test covers the component.

## Tests

In `scripts/docs-video-component.test.mjs`:

- An autoplaying video stays still below half visible, then starts muted without moving focus (1, 2).
- With reduced motion, and on a page without autoplay, scrolling into view contacts nothing, and a click plays with sound and takes focus (3, 4, 5).
- Focus on the still image cancels a waiting autoplay (6).
- A click replaces a waiting autoplay with one start with sound (7).
- At the end the caption goes blank, and focus returns to the button only from inside the player (8, 9).
- Unmounting removes a playing player and cancels a waiting start (10).
- The server-rendered page holds the YouTube link, and a click before mounting starts nothing (11).

In `scripts/diff-checks.test.mjs`: a changed component selects the server tests and nothing else (12).

Break each rule in the component in turn and confirm that a test fails.

## Out of scope

- The observer threshold assertions, and the other entries in `product/backlog/pull-request.md`.
- Linting or typechecking `documentation/.vitepress/`.
- The drawn page and its styles.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm test`. Both must run the new test file.
2. Remove the reduced-motion check from `DocVideo.vue` and run `./scripts/run.mjs check-diff`. It must run the server tests and fail. A pass, or no test run, is a failure. Restore the check.
