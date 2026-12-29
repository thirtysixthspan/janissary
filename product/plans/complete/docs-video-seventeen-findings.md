# Fix seventeen minor findings in the documentation videos

**Complexity: 6/10** — ~60 added lines, 10 requirements, 12 scenarios (p=5.74)

## Goal

Resolve the seventeen minor findings grouped in one pull request backlog entry for the documentation videos. Nine are gaps in the pull request description, three are playback faults a reader can meet, and five are weaknesses in the module's size, its tests and the tooling around them.

## Requirements

1. A video paused by scrolling stays paused when it returns to view after another video has played, even if it never played in view itself. Source: "a video scrolled away before it registers as playing can later interrupt a second one".
2. A muted video that has already played keeps its player when YouTube reports an error or the browser refuses to resume it. Source: "a mid-video error or refused resume removes an autoplayed player".
3. The next video tries YouTube's player script again after only its second file failed. Source: "a failed second half of YouTube's script is never retried".
4. A change to the site configuration or theme entry alone runs the test that reads them. Source: "the diff-scoped check misses the test that reads the site configuration and theme entry".
5. The playback module is at or under 200 lines of code. Source: "the playback module is over the size limit".
6. The two video test files share one stand-in for YouTube's player. Source: "the two video test files duplicate the fake player".
7. `package.json` declares the Vue packages the tests import, with no installed version changed. Source: "Vue packages are imported undeclared".
8. A failed caption download fails the load without a warning when `NODE_ENV` is unset or has another value. Source: "the captions loader tests skip other environments".
9. The pull request description states the eight missing behaviors and limits. Source: "the description omits the outcome of a video YouTube can't play, the one-video-at-a-time rule, the limits on turning off YouTube's captions, the build failure on an unreadable caption block, the dev server's caption fallback, the caption update on a paused seek, the player script retry and the contributor instructions".
10. Each result the description calls untested names a code path and line. Source: "cites untested results without a line".

## Design decisions

- Give each started video a `superseded` flag. Another video playing in view sets it, and the video's own playing in view clears it. A flag covers every order of events, including a video that becomes ready out of view after the second one plays, which clearing `pausedByScroll` alone would miss.
- Still pause only the video that played last. A clicked video that is buffering in view then plays when it can, so the latest to play wins as before.
- Record whether the video has played. A failed start removes the player only before that. A player YouTube reports as paused on arrival has played, because only the visitor could have paused it.
- Retry the second file by listening for its `error` event. YouTube's loader adds it as `www-widgetapi-script` while it runs, so the element exists when the loader's `load` event fires. Clear `window.YT` as well, because the loader does nothing while `YT.loading` is set. If YouTube renames the element, the load stays pending as it does today.
- Move the player types and `loadApi` to `documentation/.vitepress/youtube-api.ts`. They share no state with `startVideo`.
- Run `scripts/docs-landing-page.test.mjs` by name for any changed path under `documentation/.vitepress/`, as `src/commands.test.ts` is run for help pages. The test reads its files as text, so `--changed` can't find it.
- Declare `@vitejs/plugin-vue` with the same range as its override, because npm refuses a direct dependency whose range differs from its override. `minimatch` already follows this pattern.

## Preserved behavior

1. A refused landing page autoplay returns to the still image. It must never leave a stopped player there. Pinned by `comes at once when the browser refuses to autoplay` in `scripts/docs-video-player.test.mjs`.
2. A clicked start keeps its player after a refusal. It must never be removed. Pinned by `does not come when a clicked start is refused, so a second tap can play it` in `scripts/docs-video-player.test.mjs`.
3. A video the visitor paused stays paused after scrolling. It must never restart by itself. Pinned by `leaves a video the visitor paused as it is` in `scripts/docs-video-player.test.mjs`.
4. The player script is loaded once per page load while it succeeds. A second video must never add a second script. Pinned by `loads the player script once for several videos` in `scripts/docs-video-player.test.mjs`.

## Assumptions

1. YouTube's loader sets `YT.loading` and inserts `a.id="www-widgetapi-script"` synchronously. Read from `https://www.youtube.com/iframe_api` on 2026-12-28. `documentation/.vitepress/video-player.ts:63`: `https://www.youtube.com/iframe_api`.
2. The lockfile already resolves `vue` 3.5.43 and `@vitejs/plugin-vue` 6.0.8 through `vitepress`. `package.json`: `"vitepress": "2.0.0-alpha.20"`.

## Existing functionality

1. The rule that one video plays at a time: `documentation/.vitepress/video-player.ts:55`, `pauseLastPlayed`.
2. The named test for help pages: `scripts/diff-checks.mjs`, `test:help`.
3. The shared fake observer: `scripts/viewport-fixture.mjs:5`, `createViewport`.

## Implementation steps

Run `$janissary/scripts/run.mjs check-diff` as the build command for every step, and `npm run docs:build` after the last.

1. **Module.** Add `documentation/.vitepress/youtube-api.ts` with the player types and `loadApi`, and import them in `video-player.ts`.
2. **Playback.** Add the `superseded` and played state to `startVideo`, and the second file's retry to `loadApi`.
3. **Tests.** Add `scripts/video-page-fixture.mjs` with the fake player, the script load and the shared setup and cleanup. Use it in both video test files and add the cases below.
4. **Tooling.** Add the `test:docs` check to `selectChecks`, and declare the two packages in `package.json` and the lockfile's root entry.
5. **Specs and description.** Update `product/specs/docs-videos.md` and `product/specs/testing.md`. Correct the description after the push.

## UI design

1. **Player.** An autoplayed video that fails partway keeps YouTube's player and its message. A refused resume leaves the player paused, so a tap continues it.

## Tests

- `scripts/docs-video-player.test.mjs`: a first video ready out of view, playing out of view, leaving view while buffering, or ready out of view after the second plays, each stays paused on return (1). A muted video that has played, or that the visitor paused before the player was ready, keeps its player after an error or a refusal (2). A failed second file is loaded again and attaches a player (3).
- `scripts/diff-checks.test.mjs`: a site configuration or theme entry change selects the landing page test, with and without quiet mode, and a page change doesn't (4).
- `scripts/docs-video-captions.test.mjs`: a failed download rejects and prints no warning with `NODE_ENV` unset and set to `test` (8).

Requirements 5 and 7 are checked by a line count and the lockfile diff. Requirements 9 and 10 are checked by reading the description.

## Out of scope

- Linting or typechecking `documentation/.vitepress/` in the diff-scoped check.
- Retrying a script that never finishes loading and never reports an error.
- Editing the contributor page.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`, then `npm run docs:build`.
2. In a browser, block `www-widgetapi.js`, start a video on a built page, unblock it and start another. The second must show captions.
3. On a page with two videos, start the first, scroll it away before it plays, play the second and scroll back. The second must keep playing.
