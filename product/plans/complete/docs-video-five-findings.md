# Fix five minor findings in the documentation videos

**Complexity: 3/10** — ~25 added lines, 1 file, 6 requirements and 10 test scenarios (p=4.85)

## Goal

Resolve the five findings grouped in one pull request backlog entry for the documentation videos. Two are playback faults a visitor can meet: a stopped YouTube player left on the landing page after a refused autoplay, and a waiting video that interrupts another one. The other three are two gaps in the pull request description and check-selection tests that would miss an extra check.

## Requirements

1. The description says which tests run through the test project that loads the Vue plugin. Source: "the description overstates which tests run through the project that loads the Vue plugin".
2. The description says that focus on the still image's link moves to the play button. Source: "the description omits that focus on the still image's link moves to the play button".
3. A landing page autoplay that the browser refused before the player was ready returns to the still image. Source: "an autoplay the browser refused before the player was ready can be taken for the visitor's own pause".
4. A pause the visitor made before the player was ready still holds. Source: `product/specs/docs-videos.md`, "even if they paused it before YouTube's player script was ready".
5. A video still waiting to autoplay doesn't start once another video has played. Source: "a video still waiting to autoplay can interrupt a second one".
6. A test fails when a path under `documentation/.vitepress/` selects any check beyond the ones it needs. Source: "the check-selection tests for the documentation site's code ignore extra checks".

## Design decisions

- Tell a visitor's pause from a refused autoplay by the playback time at ready. A refused autoplay never moved past 0:00. See assumption 1. A clicked video paused at 0:00 is still left alone, because a refused click keeps the player anyway.
- Check a muted video two seconds after asking it to play, and treat it as refused when it is still unstarted or paused and has never played. YouTube doesn't report this refusal, so waiting for its event isn't enough. See assumption 2.
- Ask it to play first rather than removing it at once. Only Chromium could be checked, and another browser may report a healthy start as unstarted at ready.
- Don't treat buffering as refused, so a slow connection keeps its player. See assumption 3.
- Drop the check when scrolling pauses the video, because that pause is the module's own.
- Register a video with the one-video rule as soon as it waits, not when its frame is created.

## Preserved behavior

1. A pause made before the player was ready must never be undone. Pinned by `leaves a video the visitor paused before the player became ready %s as it is` in `scripts/docs-video-player.test.mjs`.
2. A refused click must never lose YouTube's player. Pinned by `does not come when a clicked start is refused, so a second tap can play it`.
3. A muted start must never contact YouTube before half of it is visible. Pinned by `waits for half of the element before a muted start, contacting nothing until then`.
4. Leaving the page must never leave a timer running. Pinned by `stops the timer, the observer and the player without reporting the end`.

## Assumptions

1. `getCurrentTime()` inside `onReady` is above zero for a video paused by hand, even 0.002 seconds in, and exactly 0 for a refused autoplay. Observed against real YouTube in Chromium. The refusal was simulated by making the frame's `play()` fail with `NotAllowedError`. `documentation/.vitepress/video-player.ts:116`: `player!.getPlayerState() === PAUSED`.
2. In that simulation, a refusal before ready leaves the player unstarted at ready. A further `playVideo()` changes nothing and `onAutoplayBlocked` never arrives. A paused state after a refusal wasn't reproduced. `documentation/.vitepress/video-player.ts:122`: `player!.playVideo();`.
3. A healthy autoplay reports buffering at ready, even with its media held back for six seconds. Observed in the same browser.

## Existing functionality

1. The path back to the still image: `documentation/.vitepress/video-player.ts:107`, `function handleFailure()`.
2. The one-video rule: `documentation/.vitepress/video-player.ts:31`, `function takeOver`.
3. The whole-set comparison to copy: `scripts/diff-checks.test.mjs:46`, `selects lint and the server tests for a script inside a task module`.

## Implementation steps

Run `$janissary/scripts/run.mjs check-diff` as the build command for every step, and `npm run docs:build` after the last, because the first doesn't cover `documentation/.vitepress/`.

1. Add the tests below and confirm that the playback ones fail.
2. In `documentation/.vitepress/video-player.ts`, compare the playback time in `handleReady`, and share one function that asks the player to play and then checks for a refusal between `handleReady` and `handleVisibility`.
3. In the same file, register every video when `startVideo` runs, and skip the waiting start in `handleVisibility` once another video has played.
4. Update `product/specs/docs-videos.md`.
5. Correct the description after the push.

## UI design

1. **Landing page player.** After a refused autoplay the still image and play button return within about two seconds of the player becoming ready.
2. **Waiting video.** It keeps its still image after another video has played, and a click still plays it.

## Tests

- `scripts/docs-video-player.test.mjs`: an unstarted player and one paused at 0:00 are each removed two seconds after ready and not before (3). One that became ready out of view is removed after it returns (3). A buffering video, a clicked one and one paused by scrolling are kept (3). A muted video paused by the visitor just past 0:00 is never told to play (4). A waiting video doesn't start after another has played (5).
- `scripts/diff-checks.test.mjs`: the exact checks for the component, the site configuration and the theme entry (6).

Requirements 1 and 2 are checked by reading the description.

## Out of scope

- Browsers other than Chromium, which need a person with those browsers.
- A refusal when YouTube's player script never loads, which nothing on the page can see.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`, then `npm run docs:build`.
2. Open the built landing page with YouTube's script delayed and the frame's `play()` made to fail. The still image must return. Do the same with a visitor's pause instead. The player must stay, paused.
3. On a scratch page with a waiting autoplay below a second video, play the second and scroll to the first. The first must stay on its still image.
