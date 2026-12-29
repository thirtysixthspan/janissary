# Embed YouTube videos with synced captions in the documentation site

**Complexity: 7/10** — ~380 added lines across a new component and playback module, 30 requirements and 24 test scenarios (p=7.01)

## Goal

Give the documentation site a reusable video component and use it to replace the landing page screenshot with the `work-an-issue` demo. The landing page shows a still screenshot today, which can't convey what working in Janissary is like, while the project already records narrated, captioned demos that nothing on the site shows. YouTube handles storage and bandwidth, so no video file is kept in this repository or on the docs site. This is primarily a documentation feature: the scope is the site, its theme, one contributor page, and the shared test tooling that runs the site's tests.

## Requirements

1. Any documentation page can show a listed video by naming it. Source: "Add a reusable video component to the VitePress site".
2. The landing page shows the `work-an-issue` video in place of the `demo.png` screenshot. Source: "replace the landing page screenshot with the `work-an-issue` demo video".
3. The landing page video starts by itself, muted. Source: "the landing page video starts by itself and muted".
4. A video on any other page contacts YouTube only after the reader clicks it. Source: "videos on other pages load only when clicked".
5. The current caption appears below the video in time with playback. Source: "the current caption appears below the video in time with playback".
6. No transcript is shown. Source: "there is no transcript".
7. The large view is YouTube's own fullscreen. Source: "the large view is YouTube's own fullscreen with no modal".
8. One file lists every video. Source: "one file lists all the videos".
9. A new take reaches the site with the next docs deploy. Source: "new takes reach the site with the next docs deploy".
10. When a video ends, the player is removed and the still image with its play button returns. Source: settled answer, "Return to the still image".
11. A visitor turns the sound on with YouTube's own player controls; the site adds no sound button. Source: settled answer, "YouTube's own controls".
12. The landing page shows the still image, without contacting YouTube, to a visitor who prefers reduced motion. Source: "fall back to the still image for visitors who prefer reduced motion".
13. The landing page returns to the still image when the browser refuses to autoplay, even when the refusal comes before YouTube's player script is ready. Source: settled answer, "Still image, click plays with sound".
14. Clicking the still image plays the video with sound on every page, the landing page included. Source: settled answer, "Still image, click plays with sound".
15. Without JavaScript, the still image links to the video on YouTube. Source: "Without JavaScript, the still image links to the video on YouTube".
16. The caption line is blank between captions. Source: "stay blank between captions".
17. The caption line's space is reserved, so the page doesn't move as captions change. Source: "reserve the space so the page doesn't move".
18. The video still plays when YouTube's player script fails to load. Source: "If the captions or the player script fail to load, the video must still play".
19. Playback and caption updates stop when the reader leaves the page. Source: "Stop everything when the reader leaves the page".
20. Nothing is drawn on top of the player. Source: "Put nothing on top of the player".
21. An unknown video name fails the docs build. Source: "An unknown name must fail the docs build".
22. A playing video on any page, muted or not, pauses while it is scrolled out of view and continues when at least half of it is visible again. Source: settled scope extra "Pause when scrolled out of view", and settled answer "Always, on every page".
23. A test pins the landing page's name, headline, tagline, and both buttons with their links. Source: settled answer, "Landing page text and buttons".
24. A test pins that a page without a video never contacts YouTube. Source: settled answer, "Pages without a video never contact YouTube".
25. A video the visitor paused themselves stays paused, including when it returns to view and when they paused it before YouTube's player script was ready. Source: stated with the settled answer "Always, on every page".
26. Captions that can't be fetched, that contain no captions, or that hold a block in any format but the demo recorder's fail the docs build. The error names the video, the address and the reason. Source: settled answer, "Fetch during the docs build".
27. Starting a video from the play button moves keyboard focus into the player. Source: settled answer, "Into the player, and back at the end".
28. When a video ends while focus is in its player, focus returns to the play button. Source: settled answer, "Into the player, and back at the end".
29. Autoplay never moves keyboard focus. Source: stated with the settled answer "Into the player, and back at the end".
30. Caption changes are readable by a screen reader but never announced. Source: settled answer, "Readable but never announced".
31. YouTube's own captions start turned off in the player, because they would repeat the line below it, and its CC button turns them back on. Source: the user's request during review of the pull request.
32. When YouTube can't play a video that started by itself, the player is removed and the still image returns. Source: review of the pull request.
33. When YouTube can't play a clicked video, or the browser refuses to start it, the player stays, so the visitor can read YouTube's message or tap again. Source: review of the pull request.
34. A video that started by itself keeps its player once it has played, even if YouTube then reports an error or the browser refuses to resume it. Source: review of the pull request.
35. Only one video plays at a time. Starting or resuming one pauses the other, which stays paused until the visitor plays it, and a video still waiting to start by itself stays on its still image. Source: review of the pull request.
36. Seeking while paused shows the caption for the new time. Source: review of the pull request.
37. After YouTube's player script fails to load, the next video that starts tries it again, whichever of the script's two files failed. Source: review of the pull request.
38. Keyboard focus that is on the still image cancels a waiting autoplay. Focus that was on the image's link while the page loaded moves to the button that replaces it, without scrolling. Source: review of the pull request.
39. The local documentation server shows every page when a video's captions can't be used. It prints the build's message as a warning and leaves only that video without captions. Source: review of the pull request.
40. The diff-scoped check runs the site's tests for any change under `documentation/.vitepress/`. Source: review of the pull request.

## Design decisions

- Start click-to-load playback from the player API's ready event as well as with the `autoplay=1` URL parameter, because desktop Safari can ignore the parameter on a frame created by the click. Sources: [lite-youtube-embed autoplay tests](https://raw.githubusercontent.com/paulirish/lite-youtube-embed/master/autoplay.md), [YouTube player API](https://developers.google.com/youtube/iframe_api_reference), [Iframely click to play](https://iframely.com/docs/click-to-play).
- Use the player API's `onAutoplayBlocked` event, and its `onError` event with the same handler, to return the landing page to the still image when the browser refuses to autoplay or YouTube can't play the video. The handler acts only on a muted start that has never played. Every error code is treated alike. Sources: [API revision history](https://developers.google.com/youtube/iframe_api_revision_history), [YouTube player API](https://developers.google.com/youtube/iframe_api_reference), [MDN autoplay guide](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay), [OpenReplay on autoplay](https://blog.openreplay.com/autoplay-video-browser/).
- Look the video up synchronously in the component's setup and throw on an unknown name, so server rendering fails the docs build. VitePress 2.0.0-alpha.20 turns such an error into a failed build. Sources: [VitePress changelog](https://raw.githubusercontent.com/vuejs/vitepress/main/CHANGELOG.md), [Vue application API](https://vuejs.org/api/application.html), [Vue issue 7876](https://github.com/vuejs/core/issues/7876).
- Ask a muted video to play when the player is ready, then check it two seconds later, because YouTube doesn't report a refusal that came before ready. An unstarted or paused video that has never played counts as refused. A buffering one is left alone, so a slow connection keeps its player. Scrolling the video away drops the check. See assumption 9.
- At ready, leave a paused video alone, because the module hasn't sent it a command yet and the pause is the visitor's. A muted video paused at exactly 0:00 is treated as a refused autoplay instead. See assumptions 9 and 10.
- Set the frame's referrer policy to `strict-origin-when-cross-origin` and pass the page's origin to the player, because YouTube refuses to play (error 153) in a frame that doesn't identify its host page. Sources: [YouTube embed rules](https://developers.google.com/youtube/terms/required-minimum-functionality), [API revision history](https://developers.google.com/youtube/iframe_api_revision_history), [Simon Willison on error 153](https://til.simonwillison.net/youtube/fixing-153-embed).
- Keep the video list in `documentation/.vitepress/videos.ts`. Each entry maps a name to its title, YouTube ID, still image path and `janissary-demos` commit. The lookup beside it throws `No video named "<name>".`, in the wording of `renderCommandPage`.
- Fetch captions during the docs build with a VitePress data loader, `documentation/.vitepress/captions.data.ts`, from `raw.githubusercontent.com/thirtysixthspan/janissary-demos/<commit>/<name>/captions.vtt`. The caption file's directory is the video's name. A reader's browser never fetches captions. Sources: [VitePress data loading](https://vitepress.dev/guide/data-loading), [a build-time GitHub loader](https://soubiran.dev/series/create-a-blog-with-vitepress-and-vue-js-from-scratch/showcase-your-github-projects-on-your-vitepress-blog), [GitHub's unauthenticated rate limits](https://github.blog/changelog/2025-05-08-updated-rate-limits-for-unauthenticated-requests/).
- Try each captions fetch up to three times, one second apart, because a release's docs deploy depends on it. After the last failure, throw an error naming the video, the address and the HTTP status or network error.
- Read only the caption format `buildCaptions` writes: a `WEBVTT` header, then blocks of one timing line and one or more text lines. Throw `unreadable caption block starting "<first line>"` on any other block, such as one with a cue number, a cue setting or a time without hours. If the demos start using them, replace the reader with a WebVTT library.
- Let `captions.data.ts` turn a failure into a warning and an empty caption list only when `NODE_ENV` is `development`, which `vitepress dev` sets by default. The theme imports the captions, so a rejected load would break every page of the local server. The build always sets `production`, and any other value fails too. See assumption 11.
- Keep playback in one plain module, `documentation/.vitepress/video-player.ts`, which owns the frame, YouTube's player, the timer, the scroll observer and their teardown. The Vue component draws the state and calls it. Source: settled answer, "A plain module the component calls".
- Create the `youtube-nocookie.com` frame ourselves, then attach YouTube's player API to it, so the video plays even when the API script doesn't load.
- Load `https://www.youtube.com/iframe_api` once per page load, on the first start of any video, because the script announces itself through one global callback. Keep this, with the player's types, in `documentation/.vitepress/youtube-api.ts`, which shares no state with playback and keeps `video-player.ts` within the module size limit.
- Forget a failed script load, so the next start tries again. The script adds a second file, the element `www-widgetapi-script`, so listen for that file's failure as well, and clear `window.YT`, because the script does nothing while `YT.loading` is set.
- Read the playback time every 250 milliseconds with a plain interval, while the video is playing or paused. YouTube's API has no documented event for it and reports no state change for a seek while paused.
- Clear YouTube's caption track once, when its captions module announces itself through `onApiChange` within two seconds of the player becoming ready. A later announcement means the visitor turned captions on, so leave it alone.
- Keep a module-level set of the videos on the page and a reference to the one that played last. When a video plays in view, it pauses the last one and marks every other one as superseded. That mark stops a video from starting or resuming by itself until it plays in view again. A video joins the set as soon as it waits to start.
- Don't create the autoplaying frame until at least half of the still image is visible, because YouTube's rules require it and the frame starts as soon as it exists. A click before then starts the video with sound instead, and autoplay happens at most once per visit to the page. Pause when no part is visible, and continue when at least half is visible again. The module remembers whether it made the pause itself, and continues only then.
- Render a link to YouTube on the server and swap it for a real button once the component mounts, so the still image works without JavaScript and both Enter and Space work with it.
- On mount, before the button replaces the link, note whether the link has focus. If it does, focus the button once Vue has drawn it, with `preventScroll`, and skip the autoplay.
- Fill the `home-hero-image` slot from `documentation/.vitepress/theme/index.ts`, with the video's name in `documentation/index.md` as `hero.video`.
- Test the real component by loading `@vitejs/plugin-vue` in the existing `server` Vitest project, which transforms only `.vue` files. Declare it and `vue` in `package.json` at the versions VitePress already installs. The plugin's range must equal its override, or npm refuses it.
- Select the server tests in `scripts/diff-checks.mjs` for any path under `documentation/.vitepress/`, and run `scripts/docs-landing-page.test.mjs` by name, because it reads its files as text and `--changed` can't find it.
- Fake YouTube's player in one shared fixture, and make the fake scroll observer report only when a requested threshold is crossed, as browsers do, so a wrong `threshold` option fails the tests.
- Add no docs build to pull request CI. A mistake in the list surfaces when a contributor runs `npm run docs:build`, or at the release. Source: settled answer, "Leave it to the release".

## Preserved behavior

1. The screenshot capture run keeps capturing the shots its manifest declares. Removing `demo.png` must never remove or rename a manifest shot or change how a shot is captured. Pinned by `clips to the visible match when a hidden tab carries the same target first` in `scripts/docs-screenshots/capture.test.mjs`.
2. A change to Markdown outside `help/` selects no check. It must never start a test run. Pinned by `selects no checks for files no check covers` in `scripts/diff-checks.test.mjs`.
3. Server and client tests must run an assertion. The setting must never be lost from either project. Pinned by `requires every %s test to run an assertion` in `scripts/vitest-config.test.mjs`.

## Assumptions

1. The `work-an-issue` video has the YouTube ID `aIdVwNr4Yaw` and allows embedding, as YouTube's oEmbed response for it shows. Settled in the feature text: "ID `aIdVwNr4Yaw`".
2. Its captions exist at the recorded commit, checked by fetching them. Feature text: "`work-an-issue/captions.vtt` at `janissary-demos` commit `cadb47d5d50acbc1dd01a116241dcc892112b4e6`".
3. An error thrown in a component's setup, or in a data loader, fails the build with exit code 1 in the pinned VitePress, checked in a scratch site for a Markdown page, the hero slot and a loader. `package.json:173`: `"vitepress": "2.0.0-alpha.20"`.
4. The home layout treats a filled slot as an image, so the hero keeps its `has-image` styling without `hero.image`. `node_modules/vitepress/dist/client/theme-default/Layout.vue:21`: `heroImageSlotExists`.
5. The site is served under a base path, so the still image's address must go through VitePress's `withBase`. `documentation/.vitepress/config.mts:43`: `base: "/janissary/"`.
6. The docs deploy runs when a release is published. `.github/workflows/deploy-docs.yml:5`: `types: [published]`.
7. Nothing lints the site's theme and config files. `eslint.config.mjs:219`: `'documentation/.vitepress/'`.
8. `demo.png` was used only by the landing page, as `hero.image`, which `hero.video` replaces. `documentation/index.md:7`: `video: work-an-issue`.
9. A refusal before ready leaves the player unstarted at 0:00, a further `playVideo()` changes nothing, and `onAutoplayBlocked` never arrives. A healthy start reports buffering at ready. Observed against YouTube in Chromium, with the refusal simulated by making the frame's `play()` fail. A paused state after a refusal wasn't reproduced. `documentation/.vitepress/video-player.ts:86`: `[UNSTARTED, PAUSED].includes(player!.getPlayerState())`.
10. YouTube reports a visitor's pause from `getPlayerState()` inside `onReady`, with a playback time above zero. Observed in the same browser. `documentation/.vitepress/video-player.ts:132`: `player!.getPlayerState() === PAUSED`.
11. The build sets `NODE_ENV` before it loads anything. `node_modules/vitepress/dist/node/chunk-BYTgXTwz.js:24547`: `process.env.NODE_ENV = "production"`. The dev server defaults it to `development`. `node_modules/vite/dist/node/chunks/node.js:37571`: `if (!isNodeEnvSet) process.env.NODE_ENV = defaultNodeEnv`.
12. YouTube reports an unplayable video through `onError` even when the script attaches later. Observed with an unknown video ID, with the script loaded at once and six seconds late.
13. A muted start is always one the visitor didn't ask for. `documentation/.vitepress/theme/DocVideo.vue:52`: `start(true)`.

## Existing functionality

1. The theme entry, where the component is registered and the slot filled: `documentation/.vitepress/theme/index.ts:14`, `extends: DefaultTheme`.
2. The hero's stacked layout and size overrides, which this plan adapts: `documentation/.vitepress/theme/custom.css:71`, `.VPHome .VPHero .image-container`.
3. A docs-site module that throws on an unknown name: `documentation/.vitepress/command-reference.ts:51`, `No help page named`.
4. A docs-site module tested from `scripts/`: `scripts/command-reference.test.mjs:10`, `from '../documentation/.vitepress/command-reference.ts'`.
5. The writer whose caption format the reader accepts: `ai/tasks/documentation/record-demo-from-script/demo-video/captions.mjs:35`, `export function buildCaptions(clips)`. Its output is the reader's test input.
6. The command that makes the still image: `product/specs/video-tab.md:113`, `video snapshot <video path> at <time> <destination path>`.
7. VitePress's brand button colors: `node_modules/vitepress/dist/client/theme-default/styles/vars.css:406`, `--vp-button-brand-bg`, with `--vp-button-brand-hover-bg` for hover.
8. The check that runs a named test for help pages, whose pattern the site's named test follows: `scripts/diff-checks.mjs:72`, `test:help`.

## Implementation steps

Run `$janissary/scripts/run.mjs check-diff` as the build command and green check for every step. It doesn't lint or typecheck files under `documentation/.vitepress/`, so from step 3 on also run `npm run docs:build`.

1. **Video list and captions.** Add `videos.ts` with the `work-an-issue` entry and its lookup. Add `documentation/.vitepress/captions.ts` with three functions: one reads caption text into cues with start, end and text, and throws when there are none or a block is unreadable; one finds the cue covering a time, start included and end excluded, or nothing; one fetches a video's captions with the retries above. Add `captions.data.ts`, which loads the cues of every listed video, keyed by name, and warns instead of failing in the local server. Add `scripts/docs-video-captions.test.mjs`.
2. **Playback module.** Add `youtube-api.ts` with the player's types and `loadApi`, and `video-player.ts`. Its one entry point takes the element to fill, the video's ID, title and cues, whether to start muted, whether to move focus into the player, and two callbacks: the current caption text changed, and playback is over. It returns a function that tears everything down. "Over" covers the video's end and an autoplay that was refused or can't be played, and tells the caller whether focus was in the player. The frame carries the video's title, permission for autoplay and fullscreen, the referrer policy, and address parameters for autoplay, inline playback, the API and the page's origin, plus mute when muted. A failed API script leaves the frame playing, with no captions, scroll pausing, return to the still image or pausing for another video. Teardown before the script or player is ready must also leave nothing running. Add `scripts/docs-video-player.test.mjs`, with the shared `scripts/video-page-fixture.mjs` and `scripts/viewport-fixture.mjs`.
3. **Component.** Add `documentation/.vitepress/theme/DocVideo.vue`, with the properties `name` and `autoplay`, and register it for every page in `theme/index.ts`, keeping the default theme extended and `custom.css` imported after it. It looks the video up at the top of its setup, on the server too, so it must not be wrapped in `ClientOnly`. The player goes into an element Vue renders empty and never updates. On mount, start the autoplay path only when `autoplay` is set, the reader doesn't prefer reduced motion and the link didn't have focus. Tear down when the component unmounts. Load the Vue plugin in `vitest.config.ts`, declare both packages in `package.json` and the lockfile, and add `scripts/docs-video-component.test.mjs`. In `selectChecks`, select the server tests and the landing page test for the site's code.
4. **Landing page.** Capture the still with `video snapshot <work-an-issue.mp4> at 3:08 documentation/public/videos/work-an-issue.jpg`, from the released video in `janissary-demos`. Outside Janissary, `ffmpeg` writes the same frame. In `documentation/index.md`, replace `hero.image` with `hero.video: work-an-issue`. Fill the slot in `theme/index.ts` itself, with a render function around the default layout rather than a separate layout file, showing an autoplaying `DocVideo` when the page names a video. In `custom.css`, delete the `.image-src` rules and the two media queries that set image heights, and let the image area and its container take the full available width up to 896 pixels with automatic height, so the caption line fits inside. Both need the width set, because VitePress fixes the container at 20 and 24.5rem below 960 pixels and the auto margins there stop the area from stretching. Keep the stacked layout rules. Delete `demo.png`, which only the landing page uses. Add `scripts/docs-landing-page.test.mjs`.
5. **Specs and contributor page.** Add `product/specs/docs-videos.md` covering the behavior in Requirements. State the new selection in the diff-scoped check section of `product/specs/testing.md`. In `product/specs/docs-screenshots.md:5`, remove "The homepage hero, `demo.png`, is not a manifest shot and is never regenerated." Add a "Videos" section to `documentation/developer-documentation/documentation.md` after "Screenshots": how to embed a listed video, how to add one, how to publish a new take (new YouTube ID, matching commit and still image together), and that the docs build needs GitHub and must be run before merging a list change.

## UI design

1. **Landing page hero.** The video takes the hero image's place in the stacked hero, above the name, headline, tagline and buttons. It is at most 896 pixels wide, which makes it 560 high at 16:10, and takes the available width on narrower screens.
2. **Video on a documentation page.** The same component fills the text column's width at 16:10, with the caption line below. A page embeds it as `<DocVideo name="work-an-issue" />`.
3. **Minimum size.** The player is never less than 200 pixels high, YouTube's minimum. On a 360-pixel phone the available width gives 195, so the player is slightly taller than 16:10 there.
4. **Still image.** The `work-an-issue` still is the frame at 3:08, the finished taco page with the daily special. A round play button sits at its center with a white triangle, in the brand colors of the "Why Janissary?" button, and changes to that button's hover color on hover. The whole still image is clickable. Nothing sits on top once the player is in place.
5. **Caption line.** Plain centered text below the video in the site's secondary text color at body size, with no box. Space is reserved for two lines, or four below 640 pixels, the width where `custom.css` already changes the hero. A longer caption grows the line rather than being cut off. The line is an ordinary paragraph with no live region.
6. **States.** Before a click, after the end, after an autoplay that was refused or can't be played, and with reduced motion, the still image shows and the caption line is blank. While the player loads, YouTube's own frame shows. A clicked video that is refused or can't be played keeps YouTube's player and message. While paused, the current caption stays until the visitor seeks. A refusal from before the player was ready brings the still image back two seconds after it is ready, or after the video returns to view. If YouTube itself is blocked, the browser's own frame error shows.
7. **Keyboard and names.** Tab reaches the play button, and Enter or Space starts the video. Focus on the no-JavaScript link moves to the button in the same place, without scrolling. The site adds no other keys, and Escape keeps its browser meaning of leaving fullscreen. The button and the no-JavaScript link are both named `Play video: <title>`, and the frame is named with the title. The still image itself has empty alternative text, because the button already names it.
8. **Client code.** The component lives in the docs theme, not in `web/src/`, and the application's server owns none of its state.

## Tests

Tests live in `scripts/` as `.test.mjs`, following `scripts/command-reference.test.mjs`. None of them contacts the network.

- `scripts/docs-video-captions.test.mjs`: a listed name returns its entry, and an unknown one throws `No video named "<name>".` (8, 21). `buildCaptions` output reads back to the same times and text (5). A time in a caption finds it, a time between captions finds none, and a time exactly on a shared boundary finds the later caption (5, 16). A fetch that fails twice and then succeeds returns the captions, and three failures throw an error naming the video and address (26). A file without captions or without its header, and one with a cue number, a cue setting, a time without hours or a block without text, are refused (26). The real loader fails for a failed download, an empty file and an unreadable block in production, and for a failed download with `NODE_ENV` unset or set to `test`. In development it warns once and leaves only that video without captions (26, 39).
- `scripts/docs-video-player.test.mjs`, in Vitest's jsdom environment with a fake YouTube player, observer and clock:
  - Starting: a muted start waits until half the element is visible and asks for mute, and a clicked start does neither. Nothing contacts YouTube before a start (3, 4, 14). Focus moves into the player only when asked (27, 29).
  - Captions follow the playback time, and a seek while paused (5, 16, 36). YouTube's own are turned off once within two seconds of ready, and left alone later (31).
  - The end, a refused autoplay and an unplayable autoplay report playback over and remove the frame, and the end reports whether focus was there (10, 13, 28, 32). A refusal from before ready does so two seconds later, but not for a buffering video, a clicked one or one that scrolling paused (13). A clicked video, and an autoplayed one that has played or that the visitor paused before ready, keep their frame (33, 34).
  - Leaving view pauses and returning to half visible continues, but a video the visitor paused stays paused, before ready too (22, 25).
  - Two videos never play together. The earlier one stays paused after scrolling, in every order of events, and a waiting one never starts (35).
  - A failed script leaves the frame in place, and the next video loads it again after either file fails (18, 37).
  - Teardown stops the timer and observer, including before the player is ready (19).
- `scripts/docs-video-component.test.mjs`, which mounts the real component over the real playback module, with only the browser, YouTube, the caption loader and `withBase` replaced: a landing page video starts muted at half visible without moving focus (3, 29). With reduced motion, and on any other page, nothing contacts YouTube until a click, which plays with sound and takes focus (4, 12, 14, 27). Focus on the still image cancels a waiting start, and a click replaces it with one start (14, 38). The end blanks the caption and returns focus only from inside the player (10, 28). Leaving the page stops a playing or waiting video (19). The server-rendered image links to YouTube, and focus on that link moves to the button and cancels the autoplay (15, 38).
- `scripts/docs-landing-page.test.mjs`: the parsed frontmatter of `documentation/index.md` keeps the name, headline, tagline and both buttons with their links, and its `hero.video` is a listed video whose still image exists (2, 23). The site config and theme entry contain no YouTube address, so only a page that uses the component can contact YouTube (24).
- `scripts/diff-checks.test.mjs`: the exact checks for the component, the site configuration, the theme entry and a page (40).

No test covers the drawn page, a full docs build, or that focus moves to the button without scrolling and on every page. The last rests on `onMounted` in `DocVideo.vue`. The rest is checked by hand below.

## Out of scope

- Uploading videos, changing the demo recording task, a demo gallery, adding videos to other pages, Janissary's own Markdown tabs and other video hosts.
- A sound button, a visible title, the running time and a "Watch on YouTube" link.
- Building the docs in pull request CI, and linting or typechecking `documentation/.vitepress/` in the diff-scoped check.
- Reading more of the WebVTT format. Telling contributors about the format is a separate entry in `product/backlog/documentation.md`.
- Controlling a video whose player script failed, or retrying a script that never finishes loading and never reports an error.
- Downloading captions again while the local server runs. Restarting it does that.
- Removing the second tap iPad Safari needs. The only known way around it loads YouTube before the tap, which requirement 4 rules out.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`, then `npm run docs:build`. Change `hero.video` to an unlisted name and build again: it must fail with `No video named`. Restore the name.
2. Run `npm run docs:preview` and open the landing page in Chrome, Safari and Firefox, in both themes. The video starts muted, captions change below it in time without moving the page, and at the end the taco still returns. An overlay on the player, a jumping title or a leftover YouTube end screen is a failure.
3. Scroll the playing video away and back: it pauses and continues. Pause it by hand and repeat: it stays paused.
4. Turn on reduced motion and reload with the network panel open: the still shows, and nothing contacts YouTube until the click. Turn off JavaScript and reload: the still links to YouTube.
5. Temporarily embed the component on a documentation page. Nothing contacts YouTube before the click, a click plays with sound, focus is in the player, and moving to another page stops the sound. Remove the embed.
6. At 360 pixels wide, the player is at least 200 pixels high and the page doesn't scroll sideways. On an iPhone in Low Power Mode, the landing page shows either the still or YouTube's own play button, and either one plays.
7. In fullscreen, turn on YouTube's captions. The video offers an uploaded English track beside the auto-generated one, and the uploaded one matches the caption line. Without the CC button, YouTube's captions stay off.
8. Block `www-widgetapi.js`, start a video on a built page, unblock it and start another: the second shows captions. With two videos on a page, playing one pauses the other.
9. Pause a playing video and seek with the arrow keys: the caption changes to match the new time.
10. Point the address in `captions.ts` at an unreachable host. `npm run docs:dev` shows its pages and prints the warning, and `npm run docs:build` fails with the same message. Restore the address.

Hand checks were made only in the attached Chromium. It has no audio output, so sound was never confirmed, and neither were Safari, Firefox, an iPhone or a refusal by a real browser policy. YouTube streamed only about 53 seconds there, so the end of a video was checked by sending YouTube's own "ended" message.
