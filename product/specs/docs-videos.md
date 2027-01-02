# Documentation videos

The documentation site shows recorded demos through one video component. YouTube stores and plays the videos, so neither the repository nor the site holds a video file. See [[docs-screenshots]] for the site's still screenshots.

### The video list

One file, `documentation/.vitepress/videos.ts`, lists every video by name. An entry holds the title, the YouTube ID, the still image and the `janissary-demos` commit whose captions match that YouTube take. Any documentation page shows a listed video with `<DocVideo name="<name>" />`.

A name that isn't in the list fails the docs build with `No video named "<name>".`

### Captions

The docs build downloads each listed video's `<name>/captions.vtt` from the `janissary-demos` repository at the listed commit, so a reader's browser never fetches captions. Each download is tried up to three times, one second apart. When the last try fails, the file holds no captions, or any part of it isn't in the format the demo recorder writes, the build fails with `Captions for video "<name>" failed to load from <address>: <reason>`. The reason is the HTTP status, the network error, `no captions found`, or `unreadable caption block starting "<first line>"`.

The local documentation server (`npm run docs:dev`) keeps working instead. It prints the same message as a warning in the terminal and shows every page. The video still plays, with a blank caption line, and the other videos keep their captions. Restarting the server tries the download again.

A new take reaches the site with the next docs deploy, once its list entry changes.

While a video plays, the caption for the current time appears below it. A caption shows from its start time up to, but not including, its end time. The line is blank between captions, and keeps the current caption while the video is paused. If the visitor seeks while paused, the line changes to the caption for the new time. Its space is reserved, two lines or four on screens narrower than 640 pixels, so the page doesn't move as captions change. A longer caption grows the line. Screen readers can read the line, but changes are never announced. No transcript is shown.

### The still image

Before a video plays, its still image shows with a round play button at the center. The whole image is one button named `Play video: <title>`. Clicking it, or pressing Enter or Space on it, plays the video with sound on any page and moves keyboard focus into the player. Without JavaScript the image is a link to the video on YouTube.

A page with a video contacts YouTube only once a video starts. A page without one never does.

### The landing page

The landing page shows the `work-an-issue` video above the name, headline, tagline and buttons, at most 896 pixels wide. It starts by itself, muted, once at least half of it is visible. This happens at most once per visit to the page and never moves keyboard focus. The visitor turns the sound on with YouTube's own controls.

It stays on the still image, ready to be clicked, in these cases:

- The visitor prefers reduced motion. YouTube isn't contacted until the click.
- The visitor moves keyboard focus to the still image before the video has started. Clicking the image that early plays the video with sound instead. This includes focus that was already on the image's link while the page was loading: it stays on the image when the link becomes a button, on every page.
- Another video on the page has played while this one was waiting to start.
- The browser refuses to autoplay. The player is removed and the still image returns. When the refusal came before YouTube's player script was ready, this happens two seconds after it is ready, or two seconds after the video returns to view if it was out of view then.
- YouTube can't play the video, for example because it was removed, made private or can no longer be embedded. The player is removed and the still image returns.

The last two cases apply only until the video first plays. After that, the player stays if YouTube reports an error or the browser refuses to continue the video when it returns to view. The visitor can read YouTube's message there, or tap to continue.

Below the buttons, four sections introduce the main features in this order: tabs, the text editor, agents and databases. Each has a title, a one-sentence summary, a more detailed paragraph, a link to the feature's page and the video from that page. From 960 pixels wide, the text and video sit side by side, with the wider video on the right in the first section and on alternating sides after that. On narrower screens the text is above its video. These videos never start by themselves.

### Playback

YouTube's own captions start turned off, because they would repeat the line below the player. The visitor can turn them on with YouTube's CC button, for example in fullscreen, and they stay on for that playback. YouTube decides whether they show if its player script fails to load, or if its captions load more than two seconds after the player is ready.

The player is YouTube's own, at 16:10 and never less than 200 pixels high. Nothing is drawn on top of it, and its large view is YouTube's fullscreen.

A playing video pauses when no part of it is visible and continues when at least half of it is visible again. This holds on every page, muted or not. A video the visitor paused stays paused, even if they paused it before YouTube's player script was ready.

Only one video plays at a time. When a video starts or resumes, the one that was playing pauses, and it stays paused until the visitor plays it again. The same goes for a video that was scrolled out of view, even if it hadn't started playing yet: scrolling back doesn't start it.

When a video ends, the player is removed, the still image returns and the caption line goes blank. If keyboard focus was in the player, it returns to the play button. Leaving the page stops playback and captions.

If a browser blocks a clicked video from starting, the player stays, and a second tap on YouTube's own play button starts it.

If YouTube can't play a clicked video, the player stays and shows YouTube's own error message.

If YouTube's player script fails to load, the video still plays. It then has no captions, doesn't pause when scrolled away, doesn't return to the still image at the end or after an error, and doesn't pause when another video plays. The next video that starts tries to load the script again. YouTube delivers the script in two files, and this holds whichever one fails.
