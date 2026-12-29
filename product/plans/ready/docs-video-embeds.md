# Embed YouTube videos with synced captions in the documentation site

**Complexity: 7/10** — ~380 added lines across a new component and playback module, 30 requirements and 24 test scenarios (p=7.01)

## Goal

Give the documentation site a reusable video component and use it to replace the landing page screenshot with the `work-an-issue` demo. The landing page shows a still screenshot today, which can't convey what working in Janissary is like, while the project already records narrated, captioned demos that nothing on the site shows. YouTube handles storage and bandwidth, so no video file is kept in this repository or on the docs site. This is primarily a documentation feature: the site, its theme and one contributor page are the scope.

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
13. The landing page returns to the still image when the browser refuses to autoplay. Source: settled answer, "Still image, click plays with sound".
14. Clicking the still image plays the video with sound on every page, the landing page included. Source: settled answer, "Still image, click plays with sound".
15. Without JavaScript, the still image links to the video on YouTube. Source: "Without JavaScript, the still image links to the video on YouTube".
16. The caption line is blank between captions. Source: "stay blank between captions".
17. The caption line's space is reserved, so the page doesn't move as captions change. Source: "reserve the space so the page doesn't move".
18. The video still plays when YouTube's player script fails to load. Source: "If the captions or the player script fail to load, the video must still play".
19. Playback and caption updates stop when the reader leaves the page. Source: "Stop everything when the reader leaves the page".
20. Nothing is drawn on top of the player. Source: "Put nothing on top of the player".
21. An unknown video name fails the docs build. Source: "An unknown name must fail the docs build".
22. A playing video on any page, muted or not, pauses while it is scrolled out of view and continues when it returns. Source: settled scope extra "Pause when scrolled out of view", and settled answer "Always, on every page".
23. A test pins the landing page's name, headline, tagline, and both buttons with their links. Source: settled answer, "Landing page text and buttons".
24. A test pins that a page without a video never contacts YouTube. Source: settled answer, "Pages without a video never contact YouTube".
25. A video the visitor paused themselves stays paused when it returns to view. Source: stated with the settled answer "Always, on every page".
26. Captions that can't be fetched, or that contain no captions, fail the docs build. Source: settled answer, "Fetch during the docs build".
27. Starting a video from the play button moves keyboard focus into the player. Source: settled answer, "Into the player, and back at the end".
28. When a video ends while focus is in its player, focus returns to the play button. Source: settled answer, "Into the player, and back at the end".
29. Autoplay never moves keyboard focus. Source: stated with the settled answer "Into the player, and back at the end".
30. Caption changes are readable by a screen reader but never announced. Source: settled answer, "Readable but never announced".

## Design decisions

- Start click-to-load playback from the player API's ready event as well as with the `autoplay=1` URL parameter, because desktop Safari can ignore the parameter on a frame created by the click. Sources: [lite-youtube-embed autoplay tests](https://raw.githubusercontent.com/paulirish/lite-youtube-embed/master/autoplay.md), [YouTube player API](https://developers.google.com/youtube/iframe_api_reference), [Iframely click to play](https://iframely.com/docs/click-to-play).
- Use the player API's `onAutoplayBlocked` event to return the landing page to the still image when the browser refuses to autoplay. Sources: [API revision history](https://developers.google.com/youtube/iframe_api_revision_history), [YouTube player API](https://developers.google.com/youtube/iframe_api_reference), [MDN autoplay guide](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay), [OpenReplay on autoplay](https://blog.openreplay.com/autoplay-video-browser/).
- Look the video up synchronously in the component's setup and throw on an unknown name, so server rendering fails the docs build. VitePress 2.0.0-alpha.20 turns such an error into a failed build. Sources: [VitePress changelog](https://raw.githubusercontent.com/vuejs/vitepress/main/CHANGELOG.md), [Vue application API](https://vuejs.org/api/application.html), [Vue issue 7876](https://github.com/vuejs/core/issues/7876).
- Set the frame's referrer policy to `strict-origin-when-cross-origin` and pass the page's origin to the player, because YouTube refuses to play (error 153) in a frame that doesn't identify its host page. Sources: [YouTube embed rules](https://developers.google.com/youtube/terms/required-minimum-functionality), [API revision history](https://developers.google.com/youtube/iframe_api_revision_history), [Simon Willison on error 153](https://til.simonwillison.net/youtube/fixing-153-embed).
- Keep the video list in `documentation/.vitepress/videos.ts`. Each entry maps a name to its title, YouTube ID, still image path and `janissary-demos` commit. The lookup beside it throws `No video named "<name>".`, in the wording of `renderCommandPage`.
- Fetch captions during the docs build with a VitePress data loader, `documentation/.vitepress/captions.data.ts`, from `raw.githubusercontent.com/thirtysixthspan/janissary-demos/<commit>/<name>/captions.vtt`. The caption file's directory is the video's name. A reader's browser never fetches captions. Sources: [VitePress data loading](https://vitepress.dev/guide/data-loading), [a build-time GitHub loader](https://soubiran.dev/series/create-a-blog-with-vitepress-and-vue-js-from-scratch/showcase-your-github-projects-on-your-vitepress-blog), [GitHub's unauthenticated rate limits](https://github.blog/changelog/2025-05-08-updated-rate-limits-for-unauthenticated-requests/).
- Try each captions fetch up to three times, one second apart, because a release's docs deploy depends on it. After the last failure, throw an error naming the video, the address and the HTTP status or network error.
- Read only the caption format `buildCaptions` writes: a `WEBVTT` header, then blocks of one timing line and one or more text lines. Don't handle cue settings, styling or markup. If the demos start using them, replace the reader with a WebVTT library.
- Keep playback in one plain module, `documentation/.vitepress/video-player.ts`, which owns the frame, YouTube's player, the timer, the scroll observer and their teardown. The Vue component draws the state and calls it. Source: settled answer, "A plain module the component calls".
- Create the `youtube-nocookie.com` frame ourselves, then attach YouTube's player API to it, so the video plays even when the API script doesn't load.
- Load `https://www.youtube.com/iframe_api` once per page load, on the first start of any video, because the script announces itself through one global callback.
- Read the playback time every 250 milliseconds with a plain interval, only while the video is playing. YouTube's API has no documented event for it.
- Don't create the autoplaying frame until at least half of the still image is visible, because YouTube's rules require it and the frame starts as soon as it exists. A click before then starts the video with sound instead, and autoplay happens at most once per visit to the page. Pause when no part is visible, and continue when at least half is visible again. The module remembers whether it made the pause itself, and continues only then.
- Render a link to YouTube on the server and swap it for a real button once the component mounts, so the still image works without JavaScript and both Enter and Space work with it.
- Fill the `home-hero-image` slot from `documentation/.vitepress/theme/index.ts`, with the video's name in `documentation/index.md` as `hero.video`.
- Add no docs build to pull request CI. A mistake in the list surfaces when a contributor runs `npm run docs:build`, or at the release. Source: settled answer, "Leave it to the release".

## Preserved behavior

1. The screenshot capture run keeps capturing the shots its manifest declares. Removing `demo.png` must never remove or rename a manifest shot or change how a shot is captured. Pinned by `clips to the visible match when a hidden tab carries the same target first` in `scripts/docs-screenshots/capture.test.mjs`.

## Assumptions

1. The `work-an-issue` video has the YouTube ID `aIdVwNr4Yaw` and allows embedding, as YouTube's oEmbed response for it shows. Settled in the feature text: "ID `aIdVwNr4Yaw`".
2. Its captions exist at the recorded commit, checked by fetching them. Feature text: "`work-an-issue/captions.vtt` at `janissary-demos` commit `cadb47d5d50acbc1dd01a116241dcc892112b4e6`".
3. An error thrown in a component's setup, or in a data loader, fails the build with exit code 1 in the pinned VitePress, checked in a scratch site for a Markdown page, the hero slot and a loader. `package.json:172`: `"vitepress": "2.0.0-alpha.20"`.
4. The home layout treats a filled slot as an image, so the hero keeps its `has-image` styling without `hero.image`. `node_modules/vitepress/dist/client/theme-default/Layout.vue:21`: `heroImageSlotExists`.
5. The site is served under a base path, so the still image's address must go through VitePress's `withBase`. `documentation/.vitepress/config.mts:43`: `base: "/janissary/"`.
6. The docs deploy runs when a release is published. `.github/workflows/deploy-docs.yml:5`: `types: [published]`.
7. Nothing lints the site's theme and config files. `eslint.config.mjs:219`: `'documentation/.vitepress/'`.
8. `demo.png` is used only by the landing page. `documentation/index.md:8`: `src: /screenshots/demo.png`.

## Existing functionality

1. The theme entry, where the component is registered and the slot filled: `documentation/.vitepress/theme/index.ts:2`, `export { default } from "vitepress/theme"`.
2. The hero's stacked layout and size overrides, which this plan adapts: `documentation/.vitepress/theme/custom.css:69`, `.VPHome .VPHero .image-container`.
3. A docs-site module that throws on an unknown name: `documentation/.vitepress/command-reference.ts:51`, `No help page named`.
4. A docs-site module tested from `scripts/`: `scripts/command-reference.test.mjs:10`, `from '../documentation/.vitepress/command-reference.ts'`.
5. The writer whose caption format the reader accepts: `ai/tasks/documentation/record-demo-from-script/demo-video/captions.mjs:35`, `export function buildCaptions(clips)`. Its output is the reader's test input.
6. The command that makes the still image: `product/specs/video-tab.md:113`, `video snapshot <video path> at <time> <destination path>`.
7. VitePress's brand button colors: `node_modules/vitepress/dist/client/theme-default/styles/vars.css:406`, `--vp-button-brand-bg`, with `--vp-button-brand-hover-bg` for hover.

## Implementation steps

Run `$janissary/scripts/run.mjs check-diff` as the build command and green check for every step. It doesn't cover files under `documentation/`, so from step 3 on also run `npm run docs:build`.

1. **Video list and captions.** Add `videos.ts` with the `work-an-issue` entry and its lookup. Add `documentation/.vitepress/captions.ts` with three functions: one reads caption text into cues with start, end and text, and throws when there are none; one finds the cue covering a time, start included and end excluded, or nothing; one fetches a video's captions with the retries above. Add `captions.data.ts`, which loads the cues of every listed video, keyed by name. Add `scripts/docs-video-captions.test.mjs`.
2. **Playback module.** Add `video-player.ts`. Its one entry point takes the element to fill, the video's ID, title and cues, whether to start muted, whether to move focus into the player, and two callbacks: the current caption text changed, and playback is over. It returns a function that tears everything down. "Over" covers the video's end and a refused autoplay, and tells the caller whether focus was in the player. The frame carries the video's title, permission for autoplay and fullscreen, the referrer policy, and address parameters for autoplay, inline playback, the API and the page's origin, plus mute when muted. A failed API script leaves the frame playing, with no captions, scroll pausing or return to the still image. Teardown before the script or player is ready must also leave nothing running. Add `scripts/docs-video-player.test.mjs`.
3. **Component.** Add `documentation/.vitepress/theme/DocVideo.vue`, with the properties `name` and `autoplay`, and register it for every page in `theme/index.ts`, keeping the default theme extended and `custom.css` imported after it. It looks the video up at the top of its setup, on the server too, so it must not be wrapped in `ClientOnly`. The player goes into an element Vue renders empty and never updates. On mount, start the autoplay path only when `autoplay` is set and the reader doesn't prefer reduced motion. Tear down when the component unmounts.
4. **Landing page.** Capture the still with `video snapshot <work-an-issue.mp4> at 3:08 documentation/public/videos/work-an-issue.jpg`, from the released video in `janissary-demos`. Outside Janissary, `ffmpeg` writes the same frame. In `documentation/index.md`, replace `hero.image` with `hero.video: work-an-issue`. Fill the slot in `theme/index.ts` itself, with a render function around the default layout rather than a separate layout file, showing an autoplaying `DocVideo` when the page names a video. In `custom.css`, delete the `.image-src` rules and the two media queries that set image heights, and let the image area and its container take the full available width up to 896 pixels with automatic height, so the caption line fits inside. Both need the width set, because VitePress fixes the container at 20 and 24.5rem below 960 pixels and the auto margins there stop the area from stretching. Keep the stacked layout rules. Delete `demo.png`, which only the landing page uses. Add `scripts/docs-landing-page.test.mjs`.
5. **Specs and contributor page.** Add `product/specs/docs-videos.md` covering the behavior in Requirements. In `product/specs/docs-screenshots.md:5`, remove "The homepage hero, `demo.png`, is not a manifest shot and is never regenerated." Add a "Videos" section to `documentation/developer-documentation/documentation.md` after "Screenshots": how to embed a listed video, how to add one, how to publish a new take (new YouTube ID, matching commit and still image together), and that the docs build needs GitHub and must be run before merging a list change.

## UI design

1. **Landing page hero.** The video takes the hero image's place in the stacked hero, above the name, headline, tagline and buttons. It is at most 896 pixels wide, which makes it 560 high at 16:10, and takes the available width on narrower screens.
2. **Video on a documentation page.** The same component fills the text column's width at 16:10, with the caption line below. A page embeds it as `<DocVideo name="work-an-issue" />`.
3. **Minimum size.** The player is never less than 200 pixels high, YouTube's minimum. On a 360-pixel phone the available width gives 195, so the player is slightly taller than 16:10 there.
4. **Still image.** The `work-an-issue` still is the frame at 3:08, the finished taco page with the daily special. A round play button sits at its center with a white triangle, in the brand colors of the "Why Janissary?" button, and changes to that button's hover color on hover. The whole still image is clickable. Nothing sits on top once the player is in place.
5. **Caption line.** Plain centered text below the video in the site's secondary text color at body size, with no box. Space is reserved for two lines, or four below 640 pixels, the width where `custom.css` already changes the hero. A longer caption grows the line rather than being cut off. The line is an ordinary paragraph with no live region.
6. **States.** Before a click, after the end, after a refused autoplay and with reduced motion, the still image shows and the caption line is blank. While the player loads, YouTube's own frame shows. While paused, the current caption stays. If YouTube itself is blocked, the browser's own frame error shows.
7. **Keyboard and names.** Tab reaches the play button, and Enter or Space starts the video. The site adds no other keys, and Escape keeps its browser meaning of leaving fullscreen. The button and the no-JavaScript link are both named `Play video: <title>`, and the frame is named with the title. The still image itself has empty alternative text, because the button already names it.
8. **Client code.** The component lives in the docs theme, not in `web/src/`, and the application's server owns none of its state.

## Tests

Tests live in `scripts/` as `.test.mjs`, following `scripts/command-reference.test.mjs`. None of them contacts the network.

- `scripts/docs-video-captions.test.mjs`: a listed name returns its entry, and an unknown one throws `No video named "<name>".` (8, 21). `buildCaptions` output reads back to the same times and text (5). A time in a caption finds it, a time between captions finds none, and a time exactly on a shared boundary finds the later caption (5, 16). A fetch that fails twice and then succeeds returns the captions; three failures, or a file without captions, throw an error naming the video and address (26).
- `scripts/docs-video-player.test.mjs`, in Vitest's jsdom environment with a fake YouTube player, observer and clock: a muted start waits until half the element is visible and asks for mute, and a clicked start does neither (3, 14). Nothing contacts YouTube before a start (4). Captions follow the playback time (5). The end and a refused autoplay both report playback over and remove the frame (10, 13). Leaving view pauses and returning continues, but a video the visitor paused stays paused (22, 25). Focus moves into the player only when asked, and the end reports whether it was there (27, 28, 29). A failed script leaves the frame in place (18). Teardown stops the timer and observer, including before the player is ready (19).
- `scripts/docs-landing-page.test.mjs`: `documentation/index.md` keeps the name, headline, tagline and both buttons with their links, and its `hero.video` is a listed video whose still image exists (2, 23). The site config and theme entry contain no YouTube address, so only a page that uses the component can contact YouTube (24).

The remaining requirements are about the drawn page and are checked by hand below.

## Out of scope

- Uploading videos, changing the demo recording task, a demo gallery, adding videos to other pages, Janissary's own Markdown tabs and other video hosts.
- A sound button, a visible title, the running time and a "Watch on YouTube" link.
- Building the docs in pull request CI.
- Removing the second tap iPad Safari needs. The only known way around it loads YouTube before the tap, which requirement 4 rules out.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`, then `npm run docs:build`. Change `hero.video` to an unlisted name and build again: it must fail with `No video named`. Restore the name.
2. Run `npm run docs:preview` and open the landing page in Chrome, Safari and Firefox, in both themes. The video starts muted, captions change below it in time without moving the page, and at the end the taco still returns. An overlay on the player, a jumping title or a leftover YouTube end screen is a failure.
3. Scroll the playing video away and back: it pauses and continues. Pause it by hand and repeat: it stays paused.
4. Turn on reduced motion and reload with the network panel open: the still shows, and nothing contacts YouTube until the click. Turn off JavaScript and reload: the still links to YouTube.
5. Temporarily embed the component on a documentation page. Nothing contacts YouTube before the click, a click plays with sound, focus is in the player, and moving to another page stops the sound. Remove the embed.
6. At 360 pixels wide, the player is at least 200 pixels high and the page doesn't scroll sideways. On an iPhone in Low Power Mode, the landing page shows either the still or YouTube's own play button, and either one plays.
7. In fullscreen, turn on YouTube's captions. The video offers an uploaded English track beside the auto-generated one, and the uploaded one matches the caption line.
