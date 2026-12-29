# Fix eight minor findings in the documentation videos

**Complexity: 5/10** — ~45 added lines, 3 files, 9 requirements and 12 test scenarios (p=5.57)

## Goal

Resolve the eight minor findings grouped in one pull request backlog entry for the documentation videos. Four are playback faults a reader can meet, one is a silent loss of captions at build time, one is a lost keyboard position, and the rest are a description that promises too much and tests that prove too little.

## Requirements

1. The pull request description says that scroll pausing and the return to the still image need YouTube's player script. Source: "the description omits what a failed player script disables".
2. A video started after the player script failed to load tries the script again. Source: "a failed player script is never retried".
3. When a video starts playing, the one that was playing pauses. Source: "two videos can play over each other".
4. A video paused by another one stays paused when it scrolls back into view. Source: "gives readers overlapping narration".
5. Seeking while paused shows the caption for the new time. Source: "seeking while paused leaves a stale caption".
6. A captions file with a block the reader can't read fails the docs build, with an error that names the video, the address and the block. Source: "malformed caption blocks are skipped silently".
7. A reader whose keyboard focus is on the still image's link when the component mounts keeps focus on the button that replaces it, and the landing page video doesn't start by itself. Source: "the still image loses early keyboard focus when its link becomes a button".
8. A test fails if the reader accepts a file with captions but no `WEBVTT` header. Source: "the missing-header captions test never exercises the header check".
9. The landing page tests compare parsed frontmatter values. Source: "the landing page tests pin YAML layout".

## Design decisions

- Forget the script's load in `loadApi` when it fails, so the next start adds a fresh script. A script that loaded stays loaded once per page load.
- Keep one module-level reference to the video that last played. Whichever video reports that it is playing pauses the previous one, so the rule also covers a video resumed with YouTube's own controls. The latest to play wins.
- Clear the memory of a scroll pause when another video takes over, so scrolling back doesn't restart the earlier one.
- Keep reading the playback time while paused, because YouTube reports no state change for a seek then (see Assumptions 1). The time doesn't move without a seek, so the caption stays. This replaces the earlier plan's "only while the video is playing".
- Throw on an unreadable caption block rather than supporting more formats. `fetchCaptions` already adds the video and address. The development server keeps its existing warning.
- Check focus at the start of `onMounted`, then restore it after Vue has drawn the button. Treat it like focusing the button before the start: no autoplay.
- Parse the landing page's frontmatter with VitePress's own Markdown renderer, so no dependency is added.

## Preserved behavior

1. The script is loaded once per page load while it succeeds. A second video must never add a second script. Pinned by `loads the player script once for several videos` in `scripts/docs-video-player.test.mjs`.
2. A video the visitor paused stays paused after scrolling. It must never restart by itself. Pinned by `leaves a video the visitor paused as it is` in `scripts/docs-video-player.test.mjs`.
3. A video paused by scrolling continues at half visible. Pinned by `pauses out of view and continues at half visible, muted: %s` in `scripts/docs-video-player.test.mjs`.
4. Captions the demo recorder writes read back exactly. Pinned by `reads back the times and text the demo recorder writes` in `scripts/docs-video-captions.test.mjs`.

## Assumptions

1. A seek in a paused embed moves `getCurrentTime()` without a state change, and the time is constant otherwise. Observed in the attached browser with the listed video. `documentation/.vitepress/video-player.ts:177`: `setInterval(updateCaption, CAPTION_INTERVAL_MS)`.
2. The still image is a link until mount. `documentation/.vitepress/theme/DocVideo.vue:63`: `mounted ? 'button' : 'a'`.

## Existing functionality

1. The error that names the video and address: `documentation/.vitepress/captions.ts:60`, `failed to load from`.
2. The cancel-on-focus rule for a waiting autoplay: `documentation/.vitepress/theme/DocVideo.vue:70`, `@focus="stop()"`.
3. The shared fake observer: `scripts/viewport-fixture.mjs:5`, `createViewport`.

## Implementation steps

Run `$janissary/scripts/run.mjs check-diff` as the build command for every step, and `npm run docs:build` after the last.

1. **Captions.** `parseCaptions` in `documentation/.vitepress/captions.ts` throws `unreadable caption block starting "<first line>"`.
2. **Playback.** In `documentation/.vitepress/video-player.ts`, clear the stored load on failure, pause the previously playing video, and read captions while paused.
3. **Focus.** Update `onMounted` in `documentation/.vitepress/theme/DocVideo.vue`.
4. **Tests, spec and description.** Update the tests below and `product/specs/docs-videos.md`. Refile the missing note about the caption format in the contributor page to `product/backlog/documentation.md`. Correct the description after the push.

## UI design

1. **Still image.** It looks the same. Focus on the link moves to the button in the same place, without scrolling the page.
2. **Caption line.** It follows a seek while paused. Otherwise it keeps the caption while paused.

## Tests

- `scripts/docs-video-player.test.mjs`: a start after a failed script loads it again and attaches a player (2). A second video pauses the first, and the first stays paused after scrolling (3, 4). A paused video keeps its caption until a seek, then shows the new one (5).
- `scripts/docs-video-captions.test.mjs`: a cue number, a cue setting, a timestamp without hours and a timing line without text each fail beside a readable block (6). A file with two captions and no header is refused (8). The build error names the video, address and block (6).
- `scripts/docs-video-component.test.mjs`: a focused link in server-rendered markup hands focus to the button and cancels the autoplay (7).
- `scripts/docs-landing-page.test.mjs`: the parsed name, headline, tagline and buttons (9).

Requirement 1 is checked by reading the description.

## Out of scope

- Reading more of the WebVTT format.
- Pausing a video whose player script failed, which nothing on the page can control.
- Editing the contributor page.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`, then `npm run docs:build`.
2. In a browser, open the built landing page, pause the video and seek with the arrow keys. The caption must change to match the new time.
3. Put two videos on a scratch page, play one, then the other. The first must pause.
