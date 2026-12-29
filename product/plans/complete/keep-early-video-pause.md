# Keep a documentation video paused when the visitor pauses it before the player is ready

**Complexity: 1/10** — ~5 added lines in 1 file, 2 requirements (p=3.44)

## Goal

A documentation video starts playing in its frame before YouTube's player script is ready. A visitor who pauses it in that gap has the pause undone when the script becomes ready, or when they scroll away and back. The visitor's pause must hold, as `product/specs/docs-videos.md` promises: "A video the visitor paused stays paused."

## Requirements

1. A video that is already paused when the player becomes ready in view stays paused. Source: "A video the visitor pauses before YouTube's player script is ready starts playing again when the script becomes ready."
2. A video that is already paused when the player becomes ready out of view stays paused when it returns to view. Source: "the visitor's pause is recorded as the module's own and playback continues on scrolling back."

## Design decisions

- Read the player's state at the start of `handleReady`, and neither play nor pause a video that is already paused. The module sends no command before ready, so a pause seen there isn't its own. See assumptions 1 and 2.
- Change nothing for every other state. An unstarted or cued player must still be told to play, because desktop Safari can ignore `autoplay=1` on a frame created by a click.

## Preserved behavior

1. A player that becomes ready without having started is told to play. It must never be left waiting. Pinned by `asks the player to play once it is ready` in `scripts/docs-video-player.test.mjs`.
2. A video that becomes ready out of view, and that the visitor didn't pause, is held and then plays on return. It must never play unseen or stay paused on return. Pinned by `holds a video that becomes ready out of view until it returns`.
3. Captions start for a video that was already playing at ready. They must never stay blank until the next state change. Pinned by `start for a video that was already playing when the player became ready`.

## Assumptions

1. YouTube reports the paused state (2) from `getPlayerState()` inside `onReady` itself, with no later state change. Checked against real YouTube in Chromium with the muted `work-an-issue` video, paused about 2.5 and 6 seconds in, before the script loaded. A playing frame reported 1, and a frame created without autoplay reported 5.
2. The module sends no command to the player before it is ready. `documentation/.vitepress/video-player.ts:203`: `if (!player || !ready) return;`.

## Existing functionality

1. The ready handler to change: `documentation/.vitepress/video-player.ts:131`, `function handleReady()`.
2. The fake player whose `state` a test can set before ready: `scripts/docs-video-player.test.mjs:27`, `class FakePlayer`.

## Implementation steps

Run `$janissary/scripts/run.mjs check-diff` as the build command. It doesn't cover `documentation/.vitepress/`, so also run `npm run docs:build`.

1. Add the two regression tests, and confirm that they fail.
2. Add a paused constant beside the other player states in `video-player.ts`, and make `handleReady` leave a paused video alone.
3. State in `product/specs/docs-videos.md` that the visitor's pause holds even when it comes before the player script is ready.

## Tests

In `scripts/docs-video-player.test.mjs`, under `scrolling`:

- A player that becomes ready in view while paused is never told to play (1).
- A player that becomes ready out of view while paused is never told to play when it returns (2).

## Out of scope

- The other entries in `product/backlog/pull-request.md`.
- Showing the current caption for a video that was paused before the player became ready.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run docs:build`.
2. Open the built landing page with YouTube's player script delayed, pause the playing video, and let the script load. The video must stay paused, in view and after scrolling away and back. Playback resuming is a failure. Without the pause, the video must keep playing.
