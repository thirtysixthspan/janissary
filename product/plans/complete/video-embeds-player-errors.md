# Return the landing page to its still image when YouTube can't play the video

**Complexity: 2/10** — ~8 added lines, 1 file, 2 requirements, 2 scenarios (p=3.55)

## Goal

A video that is removed, private or no longer embeddable makes YouTube show an error screen in its player. The playback module doesn't listen for that error, so every landing page visitor who allows motion gets the error screen in place of the still image, without having asked for a video. Bring the still image back in that case, and keep YouTube's reason in view for a visitor who clicked.

## Requirements

1. When YouTube reports an error for a video that started by itself, the player is removed and the still image returns. From the entry: "`finish()`, the only path that removes the frame and calls `onOver`, runs only on `ENDED` or a refused muted autoplay, so neither happens after an error."
2. When YouTube reports an error for a video the visitor clicked, the player stays, so the visitor can read YouTube's reason. From the task's instructions: "after a click, returning silently to the still image would hide the reason".

## Design decisions

- Listen to the player API's `onError` event and give it the same handler as `onAutoplayBlocked`: a muted start is over, and a clicked start keeps its frame. Both events mean that a start didn't lead to playback, and `muted` already tells who asked for it.
- Treat every error code alike. The codes differ in cause, and no cause makes an error screen useful to a visitor who didn't ask for the video. See assumption 2.
- Add no timeout or polling for an error that happens before the player script arrives, because YouTube reports it once the script attaches. See assumption 3.

## Preserved behavior

1. A refused muted autoplay still returns to the still image. It must never leave a stopped player on the landing page. Test: "comes at once when the browser refuses to autoplay" in `scripts/docs-video-player.test.mjs`.
2. A refused clicked start still keeps the frame. It must never remove the player a visitor needs for a second tap. Test: "does not come when a clicked start is refused, so a second tap can play it" in `scripts/docs-video-player.test.mjs`.
3. A failed player script still leaves the frame in place. It must never remove a video that can play without the script. Test: "leaves the frame playing" in `scripts/docs-video-player.test.mjs`.

## Assumptions

1. A muted start is always one the visitor didn't ask for: `documentation/.vitepress/theme/DocVideo.vue:45` calls `start(true)` only for `props.autoplay`, and `play` calls `start(false)`.
2. YouTube reports an unplayable video through `onError`, with codes 2, 5, 100, 101, 150 and 153, as its [player API reference](https://developers.google.com/youtube/iframe_api_reference) lists.
3. YouTube reports an error that came before the script. A real player for an unknown video ID reported `onReady` and then `onError` with code 150, both when the script loaded with the frame and when it loaded six seconds later.
4. `finish` at `documentation/.vitepress/video-player.ts:122` is safe before and after the player is ready: `if (stopped) return;`.

## Existing functionality

1. `documentation/.vitepress/video-player.ts:122` removes the frame and reports whether it held focus: `function finish()`.
2. `documentation/.vitepress/video-player.ts:180` already separates a muted start from a clicked one: `if (muted) finish();`.
3. `documentation/.vitepress/theme/DocVideo.vue:34` clears the caption when playback is over: `onOver: (hadFocus) =>`. The still image returns by itself once the player element is empty.

## Implementation steps

1. In `video-player.ts`, add `onError` to `PlayerEvents`, move the muted check out of the `onAutoplayBlocked` option into a named handler inside `startVideo`, and register it for both events. Extend the comment on `onOver`. Add the two cases to `scripts/docs-video-player.test.mjs`. Run `$janissary/scripts/run.mjs check-diff`.
2. Add both outcomes to `product/specs/docs-videos.md`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

In `scripts/docs-video-player.test.mjs`, under "the end of playback":

- A muted start whose player reports an error loses its frame and reports playback over once (1).
- A clicked start whose player reports an error keeps its frame and reports nothing (2).

## Out of scope

- The other entries in `product/backlog/pull-request.md`.
- An error when YouTube's player script fails to load. Without the script nothing reports the error, which the spec already lists as a limit of that state.
- Telling the maintainers that a listed video can no longer be played.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and `npm run docs:build`, because the diff check doesn't cover `documentation/.vitepress/`. Then serve the built site with the YouTube ID in its scripts replaced by an unknown one, and open the landing page. The still image must return within a few seconds, and clicking it must show YouTube's error screen and keep it there. An error screen that stays before any click, or a click that falls back to the still image, shows the fix is wrong.
