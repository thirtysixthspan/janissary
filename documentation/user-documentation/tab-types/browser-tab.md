# Browser tab

`open <url>` shows a live web page inside a tab:

```
open https://slashdot.org
open page slashdot.org        bare address; https:// is assumed
open http://localhost:5173    a site running on your own computer
```

The page fills the tab body, and the tab is labeled with its root domain — `slashdot.org`. It's a real, live page — click, scroll, type, follow links, log in; the site behaves as it would in a browser, sessions included. Clicking an `http(s)` link in an agent's rendered output opens a browser tab the same way. So does a link in a rendered reply shown in a shell tab's terminal: the click never navigates the app itself, it just runs `open <url>` for you. An ACP transcript snapshot is different. It opens as plain text in the editor tab, so its web links are not clickable. Connection tabs are plain text too: their preamble and activity entries are not rendered as Markdown, so a link in them does not open a browser tab.

The new tab lands in the same [group](/user-documentation/in-depth/tabs#tab-groups) as the tab you ran the command from, with its own dot color, and takes focus. Nothing is written to the transcript: the tab that opens is the whole confirmation. A [profile](/user-documentation/in-depth/profiles) can open a browser tab by its address on launch, the same way you would.

![A browser tab showing the home page of JT's Taco Truck, with the address and navigation buttons above it.](/screenshots/page-tab.png)

Only `http` and `https` addresses can be embedded; anything else (`javascript:`, `file:`, …) is rejected as invalid. A bare address without the `page` keyword is treated as a file path — the keyword is what makes `slashdot.org` a web address.

## Local HTML files

When the target after `page` names a file that exists, the browser tab shows that file rendered instead:

```
open page reports/coverage.html
```

The tab is labeled with the file name, and the header shows the file's full path. Opening the same file again focuses its tab. The file is shown in an isolated frame that can't reach the app, so its scripts don't run and its forms don't submit. Inline styles render, but files beside it, such as a separate stylesheet or image, aren't loaded. Reload reads the file from disk again. If the file can't be read, the tab shows `Failed to load <name>`. `open external page reports/coverage.html` hands the file to your system's default viewer instead.

## Viewing, not driving

<img class="agent-float" src="/agents/dogan-south-west.png" alt="" />

A browser tab only displays the site. The app doesn't drive it: whatever you can do inside the page, you do by hand. (Programmatic browsing is a different feature: the `browser` command.) A browser tab has no command bar and no transcript, so there is nowhere to type a command or read output. Switch to another tab to run commands, such as `close page-2`. The metadata header shows the address first and groups back, forward, reload, Split, and close at the right edge. Reload re-fetches the page where it stands, and so does `Cmd+R`, even while your focus is inside the page. Back and forward move the embedded page through its own history, the way a browser's own buttons would. Double-clicking the address lets you edit it in place: press `Enter` to load the new address into the same tab, or `Escape` to cancel. Clicking away from the field loads it too, so clicking outside is not a way to back out of an edit. An address Janissary can't turn into a web address at all, one carrying a `javascript:` or `file:` scheme or a malformed one, is discarded and the tab stays where it was; a well-formed address that turns out to be unreachable is loaded anyway, so a site that is down or a page that isn't there shows you the site's own error. Loading a new address this way leaves the tab's name, its place in the strip, and its group alone. The address, the root-domain label, and the tab's displayed title update to the new address. The header shows the address, not the site's own page title.

Switch to another tab and back and the page is exactly as you left it — same scroll position, same in-page state, never reloaded.

Many sites refuse to be embedded. They do it with framing controls in their responses: an `X-Frame-Options` header, or a CSP `frame-ancestors` directive. When the app runs in its own managed browser window, it removes those framing restrictions from embedded page responses, so such sites render anyway. If the app fell back to your system browser at startup, a site that refuses framing may show a blocked or blank area instead.

## What the app reads from a page

<img class="agent-float" src="/agents/idris-south.png" alt="" />

The app doesn't read a page's contents, with one exception. While the app's bundled browser extension is running, it picks up the page title and the text currently in view, skipping hidden elements, anything scrolled out of sight, and scripts and styles. About half a second after the page changes or scrolls, it sends that text to the app. The same message carries the address the page is on, which is how the tab follows you from link to link.

The text stays on the server. The app keeps only the latest snapshot in memory, and never sends it back to the app window or saves it. The only reader is a [monitor](/user-documentation/advanced-agents/monitoring#what-a-monitor-sees) you attached to the tab. It gets the visible text first, then a size-capped diff when that text changes. For entries over 20,000 bytes, the monitor gets the complete characters that fit within the limit, followed by a note with the original byte count. Without the extension, such as after a fallback to your system browser, nothing is captured, so a monitor watching a browser tab has nothing to read.

## Names and labels

<img class="agent-float left" src="/agents/ekrem-south-east.png" alt="" />

Each browser tab carries a name — `page`, then `page-2`, `page-3`, … — always the shortest free one, so a closed page's name is reused by the next one you open. The name isn't shown in the strip; it's how `close` identifies a browser tab from elsewhere. The strip label itself is just the root domain, with any `www.` dropped (`docs.example.com` labels as `example.com`). The × after the label closes that tab without selecting it first. A browser tab is an ordinary member of its group: you can move it within the band, and the rest of the strip reads it like any other tab. The label and the address shown in the metadata header follow you as you navigate inside the embedded page — click through to another page on the same site, or a different one, and both update to match. A name you gave the tab yourself does not survive that: a tab that renames itself to the new domain takes back the display alias, so an alias on a browser tab lasts only until the page goes somewhere else. The page itself isn't reloaded when that happens, so back and forward still have its history to step through. Following the page like this and the back and forward buttons both need the app's bundled browser extension to be running. When the app has fallen back to your system browser, the address and label stay as they were when you opened the tab, and back and forward do nothing. `Cmd+R` pressed inside the page then reloads the whole app window, so use the header's reload button instead.

Opening an address a browser tab is already showing focuses that tab rather than embedding the site twice, and the address it matches is the one the page is on now, not the one it opened on. Browser tabs are live views: not restored. To open an address in your OS browser instead, use `open external <url>` (see [Opening files and pages](/user-documentation/command-bar/opening-files)).

## Closing

Five routes, same result:

- the tab's **× button** in the strip,
- the **×** beside the address in the metadata header, which you can reach without going to the strip at all,
- `close` with the browser tab active. Bare `close` closes whichever tab is active, so it only reaches a browser tab that is the one you're looking at,
- `close <name>` from any tab — `close page-2` closes that page wherever it sits; if there's no tab with that name, that's reported,
- `Cmd+W` / `Ctrl+W`, which works even while your focus is inside the embedded page.

Closing drops the tab from the strip and hands focus to whichever tab had it before this one, or to a neighbouring tab if that one is gone. A browser tab owns no shell, session, or served file, so there is nothing else to tear down.
