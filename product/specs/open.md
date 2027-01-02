# Open

The `open` command is a **dispatcher** for handling targets — local files and web addresses: it inspects the target, picks the opener that handles it, and hands the target to it. Every type is handled by its own **opener**; the dispatcher itself knows only enough to tell a **web address** from a **file** and route each to its opener. Core openers handle text files and embedded web pages; bundled tab plugins contribute the rest, currently Markdown, images, and video.

### Open for extension, closed for modification

Opener selection is a lookup. The dispatcher first classifies the target: a **web address** goes to the web opener; otherwise the target is a **file**, and the dispatcher walks an ordered list of registered file openers and picks the first one whose declared extensions include the file's extension. Core openers precede adapters derived from static tab-plugin declarations, and duplicate claims are rejected instead of being decided silently by array position. Resolving a plugin claim activates that plugin lazily. Supporting a new file type is purely additive: register one new opener or plugin declaration that says which extensions it handles. Nothing in the dispatcher or in an existing opener changes — the dispatcher is closed for modification, the registry open for extension.

### Opener

Each opener declares:

- what it **claims** — a set of file **extensions**, or **web addresses** — and
- two ways to present a target: an **external** presentation that hands the target to a program outside the app, and an **inline** presentation that performs an in-app UI action (such as opening a tab).

Both presentations receive the resolved target and whatever application context they need to launch a program or create a tab. An opener can do only these two things, so the effect of opening any target is predictable: it either launches an external program or mounts an in-app view.

Every file opener's external presentation confirms the same way. When the file goes to an application the user configured, the confirmation names that application. When it goes to the operating system's handler instead — because none is configured, or the named one could not be launched — the confirmation says the file was opened in the **default** viewer or player for its kind. When nothing can be launched at all, the file's path is reported in place of a confirmation. An opener with no configurable application skips the first case and starts at the second.

### Dispatch

The command takes optional `external` and `page` keywords and a target:

- `open <target>` selects the **inline** presentation.
- `open external <target>` selects the **external** presentation.

Before dispatch the target is classified as a web address or a file:

- **Web address** — a target with an explicit `http://` or `https://` scheme, or any target preceded by the **`page`** keyword, is handed to the web opener. So is any other target written as a URL (`carriesUrlScheme` in `src/commands/open.ts`): a scheme followed by `//` (`file:///etc/passwd`, `ftp://example.com`), or one of the schemes a browser acts on without one (`file`, `javascript`, `data`, `vbscript`, `about`, `blob`, `mailto`, `tel`, `sms`). The web opener rejects all of those as invalid, so `open javascript:alert(1)` answers `open: invalid URL "javascript:alert(1)"` rather than a missing-file message. The rule is deliberately narrower than the URI grammar: a local file name such as `notes:v2.md` is syntactically a URI too, and stays a file. The `page` keyword also supplies a default `https://` scheme, so a bare address (`open page slashdot.org`) is viewable; only `http`/`https` schemes are accepted.
- **Local page** — a target after the `page` keyword that is not written as a URL and names an existing regular file is a local page: its path resolves like any file path (against the active tab's working directory, with `~/` and `$root/` expanded), and the file is handed to the web opener to be shown as a rendered page (see Web opener). An absolute path after `page` that names no file reports `open: <path>: no such file`. Any other `page` target, including a bare name that matches a directory or no file, stays a web address.
- **File** — any other target. Relative paths resolve against the active tab's working directory, and the file's extension (case insensitive) is matched against the registered file openers.

The chosen presentation of the selected opener is then invoked.

### `edit` dispatches by file type

`edit <file>` selects an editor by extension. `edit photo.png` opens the image editor, `edit paper.pdf` opens the PDF viewer, and `edit shop.sqlite` opens the SQL browser. Markdown, extensionless files such as `Makefile`, and other types without an edit action open in the plain-text editor.

The navigator's **Open with** → **Edit as text** choice opens the plain-text editor explicitly. A `:line` suffix on `edit` applies to the plain-text editor. The image, PDF, and SQL tabs ignore it.

Every existing sender of `edit <path>` reaches the same place without changing: the command line, the quick-open picker, a transcript file link, and the transcript line's own open control. A file navigator's shift-activated row is the one sender that asks the registry instead: it sends the same edit gesture double-clicking with Shift sends, so an ordinary file and an image reach the same two places, while a Markdown row reaches its rendered preview and a video or audio row reaches the external presentation. See [[file-navigator-tab]].

Error handling, surfaced before any opener runs — in the active tab, except where noted:

- **No opener for the extension** — only the inline presentation needs one. `open <file>` reports
  that the file type is unsupported, because there is no in-app view to route it to, while `open
  external <file>` hands the file to the operating system's handler and confirms the same way every
  other external open does — the operating system already knows which application claims the type,
  so a `.zip` archive reaches the system's archive utility without any opener claiming it. When opened from the file
  navigator, a chooser offers editing the file as text or opening it externally, and both choices
  now do something. A **plugin's own command** is the exception: it is a second route into one
  opener, so `video external <file>` reports the unsupported type rather than handing a file that
  opener does not claim to the operating system.

  This one report does not go to the active tab's transcript. It is raised as an
  `open-unsupported` notification (see [[notifications]]), because a file navigator activation
  produces it too and that tab renders rows rather than a transcript. Like every notification, it
  is held in the notification queue and shown as a toast when no feed is on screen (see
  [[notifications]]), so the report is visible whether or not the user had the feed up.
- **Missing target or malformed invocation** — a usage message: `open [external] [page] <target>`.
- **Unviewable or malformed web address** — a message reporting the address is invalid (for example, a non-`http`/`https` scheme).
- **File does not exist** — a not-found message. Existence is checked before dispatch, so every file opener may assume the file is present.

The dispatcher resolves the opener and surfaces these errors; the opener owns everything past that point. Each message is written to the issuing tab's transcript and returned as that command's reply, so a shell tab shows it beneath the echoed line while a transcript-style tab still has the appended entry.

An inline view or editor fetches a file through its authenticated registered reference. If that file
is deleted or becomes unreadable after the tab opens, the reference answers with an HTTP error
rather than a successful empty document, so the consuming view can report a load failure without
mistaking missing bytes for real content. Every reference belonging to the plain-text editor is
checked against the editor's text policy again when it is served, whatever content type it is served
as — JSON, XML and Markdown included — and whichever route opened that editor, not just the extensions
the editor declares for `open`. A target that has since become invalid text or outgrown the editor's
size limit is refused with an HTTP error instead of being streamed as a document, while a target
that has disappeared answers not found. The size decision is made before the body is read, so an
oversized reference is refused without stalling the server or the other tabs it serves. The editor's ceiling is 16 MiB, quoted in refusals as `limit 16 MB`; its text rule accepts bytes that decode as strict UTF-8 with no NUL bytes, so an empty file and an extensionless file both qualify while binary content does not. References
to binary types such as video and images keep their byte-range serving.

A request the server cannot make sense of — a path that is not a valid URL, or a reference with a
broken percent escape — is answered `400 bad request`, and any other failure while answering one is
answered `500 internal error`. If the failure comes after the response has started, that response is
cut off instead. Either way the failure is contained to that one request: the server, and every tab
it serves, keeps running and answers the next request normally.

This governs views that fetch. An editor opened on a path that does not exist yet does not fetch at
all — it has been told the file is not there, and starts on the empty buffer its first save will
write (see [[editor-tab]]) rather than asking for content and reporting the expected refusal as a
failure. Only a file that was there when the tab opened can report one.

### Serving the web UI's own assets

The built web UI's assets are served only from inside the app's bundle directory, under the same
containment rule the rest of the app uses to keep file-serving paths inside their roots. A request
that would resolve outside that directory — whether by reaching a sibling whose name shares the
directory's prefix or by climbing with `..` segments — is answered with the app's shell page rather
than the requested file, so a crafted URL cannot read a file the app did not intend to serve. The
`/open/<id>` route is a separate path with its own session-token check and registered-file
allow-list, and that guard stays intact.

### Wildcards

When the path contains wildcard characters, it is treated as a pattern rather than a single file. The pattern is expanded **by the application itself**, not by a shell, into the list of files it matches, resolved against the active tab's working directory. `open` then acts on each matched file in turn, applying the same presentation (inline or external) to every one.

Expanding it in-process means the same pattern matches the same files on every machine, whatever login shell the user runs. Supported are `*`, `?`, character classes (`[abc]`), and brace expansion (`{png,jpg}`). A pattern is only ever matched, never run: one containing shell punctuation — a `;`, a `&&`, a command substitution — matches nothing and executes nothing.

- A wildcard `open` acts on **at most 10 files**. Matches are deduplicated and sorted by path; when a pattern matches more than 10, only the first 10 are opened and the rest are skipped, with a note reporting how many were matched. Async plugin openers are awaited one at a time so this order is preserved.
- A pattern that matches nothing reports that there were no matching files. Directories are not matches, so a pattern that names only directories reports the same thing.
- Each matched file is still dispatched individually, so the per-file rules above apply to each — an unsupported type among the matches is reported and skipped without stopping the others.

A path with no wildcard characters is always a single literal target (so a name containing spaces is opened as-is, not split). Wildcards apply to file paths only; a web address is never treated as a pattern.

### `open` command

`open [external] [page] <target>` — view a file or web page with the opener for its type.

- `open <path>` — open a file **in the app** (the inline presentation; for images, a new image tab).
- `open <url>` / `open page <address>` — open a web page **in the app** (an embedded page tab; see [[embedded-web-page]]).
- `open page <path>` — show a local file, such as an HTML report, rendered in a page tab.
- `open external <path>` — hand a file to an **external program** (for images, the OS image viewer).
- `open external <url>` / `open external page <address>` — open a web address in the **OS default browser**.
- `open external page <path>` — hand a local file to the OS default viewer for it, normally the browser for an HTML file.

Malformed invocations return a usage message; an unrecognized file type reports that no opener is registered — in the notifications feed — when opened in the app, and goes to the operating system's handler when opened externally.

### `play` command

`play <file>` — play a file in the tab that plays its kind of thing.

The same registry decides, and the same opener runs: `play` resolves the target the way `open` does, reads its extension, and hands the file to the inline presentation of the plugin that claims it. What differs is the question being asked of the registry. `open` wants the opener that can show the file; `play` wants one whose plugin has declared its claimed types playable, so a file whose type is claimed for viewing but not for playing — an image, say — is not a `play` target.

- `play <path>` — play a file **in the app**. One file per command; there is no wildcard expansion.
- `play` with no target — `Usage: play <file>.`
- `play: <path>: no such file.`
- `play: <file>: not a playable file.` — nothing plays this kind of file. A target that **carries an
  extension** is answered this way before any file is looked for, so it is the same answer whether or
  not a file of that name exists. A target that carries none is a **recording name** instead, and is
  resolved by the search below.

Playable types are whatever the owning plugin declares playable: terminal recordings (`.cast`), the video
plugin's containers, and the audio plugin's tracks. A container the video plugin can only hand to an
external player is playable too, and `play` hands it over exactly as `open` does. See [[tab-plugins]].

A path that is already there is played as written, except that a video or audio file is handed over at its canonical location, so `play` under another spelling reaches the existing tab or playlist entry; a recording keeps the spelling it resolves to. Only a file that is not there falls through to the
**search**, which looks in the project's recordings directory — where every session's file is written,
so `play` learns the path from the recorder that owns it rather than re-deriving it. The name searched
is the target's **stem**: its filename with any `.cast` suffix removed, so `play devbox`,
`play devbox.cast`, and `play /somewhere/else/devbox-2026-07-10T18-30-05-123Z.cast` all ask about one
session. Only a target that names no extension or names a `.cast` is searched for at all, so a missing
video is missing rather than answered by a session of the same name.

Two things in that directory answer a stem, in this order: the **recordings of that session**, named
`<stem>-<timestamp>.cast`, of which the **most recent** is chosen — which is what "the devbox
recording" means when a detach and reattach wrote two; and then a file of exactly the name asked for,
`<stem>.cast`, which is how a recording some other tool wrote is still reached. A stem that is only a
prefix of another recording's name is not a stem, so `play devbox` never opens `devbox-2`'s session. A
search that matches nothing is `no such file`, naming the file that was missing.

Every one of these is decided before any tab exists, and each is a line in the transcript the command
was typed into rather than an entry in the notifications feed. A file that is there but cannot be read
as one is a different moment: the tab opens, and its own view says why on it.

See [[harness-recording]] § Retrieval for what playing a terminal recording offers.

---

## Image plugin opener

The bundled `image` tab plugin contributes an opener for all common image types — including PNG, JPEG, GIF, WebP, BMP, SVG, AVIF, and ICO (case-insensitive) — and implements all three presentations. Its static declaration is available at startup; its behavior activates only on the first matching `open`, `edit`, or `image` command.

### `open external <image>`

Hands the image to the operating system's default image viewer (on macOS, Preview), launched detached so it never blocks the app. The image opener has no configurable application of its own, so the confirmation shown in the active tab always names the default viewer. A failure to launch (e.g. no viewer available) is swallowed rather than crashing the app; on platforms without a known viewer, the file path is reported instead.

### `open <image>` — image tab

Opens the image in an **image tab**: a non-agent view tab that displays the image with its metadata and no command bar. The new tab is created and focused like a shell tab (placed within the active tab's group, distinct dot color); it is a live, in-memory view and is not persisted or restored. If the image is already open in an image tab, that existing tab is focused instead of opening a duplicate — however the same file is spelled, through a symbolic link, a symlinked directory, or the MCP `open` tool rather than a typed `open` or the file navigator — at the file's canonical location; if the file has changed since the tab last loaded it, the existing tab shows the new image, and if it has not changed, reopening only focuses the tab. The image tab — its layout, sizing and zoom, the tab-strip name and close button, how it is closed, and how its bytes are served — is described in [[image-tab]].

### `edit <image>` — image editor

Opens the same image tab, already flipped to its **editor**: a canvas and a geometry toolbar in place of the zoom-and-pan stage. The tab is keyed on the file path exactly as the viewer is, at the file's canonical location, so `edit` on an image that is already open — however it was spelled when it was opened — focuses that tab and flips it rather than opening a second one. Saving replaces the original file with the edited PNG. See [[image-tab]].

### `image <path>`

The plugin also contributes `image <path>`. It is a second route into the same opener and has the same relative-path resolution, wildcard expansion, sorted processing, ten-file limit, missing-file errors, transcript attribution, and focus-existing behavior as `open <path>`, and `image external <path>` reaches the OS viewer as `open external` does. Bare `image` prints `Usage: image <path>`.

Because it is a route into one opener rather than into the registry, `image` only opens images: a file that exists but belongs to another opener is reported as not an image file rather than opened, and a web address is refused the same way rather than embedded. See [[tab-plugins]] for plugin activation and failure behavior.

---

## Video plugin opener

The bundled `video` tab plugin contributes an opener for common video containers (case-insensitive). Its static declaration is available at startup, but its behavior activates only on the first matching `open` or `video` command. It splits containers into two groups:

- **Playable** — MP4, M4V, WebM, OGV, and MOV. These are the containers the app can play in a video tab.
- **External only** — MKV, AVI, WMV, FLV, MPG, and MPEG. These are claimed so that opening one is never reported as an unsupported file type, but they cannot be played in-app; both of their presentations hand the file to an external player.

### The configured player

Which application receives a video is set by the **external viewers** setting (see [[application-config]]), a map keyed by opener name whose `video` entry defaults to QuickTime Player. Clearing the entry means "use the operating system's default handler for the file type". The setting is edited by hand; there is no command to change it.

### `open external <video>`

Hands the video to the configured player, launched detached so it never blocks the app, and confirms in the active tab which player was used. When no player is configured — or the app cannot launch one by name on this platform — the file goes to the operating system's default handler instead, with a correspondingly generic confirmation. If neither can be launched, the file's path is reported instead.

### `open <video>` — video tab

For a **playable** container, opens the video in a **video tab**: a non-agent view tab that plays the file with its metadata and no command bar. The new tab is created and focused like a shell tab (placed within the active tab's group, distinct dot color); it is a live, in-memory view and is not persisted or restored. If the video is already open in a video tab, that existing tab is focused instead of opening a duplicate — however the same file is spelled, through a symbolic link, a symlinked directory, or the MCP `open` tool rather than a typed `open`, the file navigator, or `play` — at the file's canonical location; if the file has changed since the tab last loaded it, the existing tab loads the new file, and if it has not changed, reopening only focuses the tab. The video tab is described in [[video-tab]].

For an **external-only** container, no tab opens: the file is handed to the configured player exactly as `open external` does. Opening a video therefore always does something useful, whatever the container.

### `video <path>`

The plugin also contributes `video <path>`. It is a second route into the same opener and has the same relative-path resolution, wildcard expansion, sorted processing, ten-file limit, missing-file errors, transcript attribution, external-only routing, and focus-existing behavior as `open <path>`. Bare `video` prints `Usage: video <path>`. An argument whose first word is `snapshot` is not a path: it is the snapshot subcommand, which writes one frame to an image file and opens nothing (see [[video-tab]]).

Because it is a route into one opener rather than into the registry, `video` only opens videos: a file that exists but belongs to another opener is reported as not a video file rather than opened. `video notes.txt` therefore says so instead of opening the plain-text editor, which is what plain `open notes.txt` does. See [[tab-plugins]] for plugin activation and failure behavior.

### File navigator gesture

In a file navigator, the gesture that normally forces the plain-text editor is inverted for a video row: because a binary video has nothing to edit as text, that gesture runs the external presentation and hands the file to the configured player. Plain activation opens the video in the app as usual. The gesture is the same one whichever way the row is activated, so Shift+double-click and Shift+Enter both reach the player. See [[file-navigator-tab]].

---

## Audio plugin opener

The bundled `audio` tab plugin contributes an opener for common audio file types (case-insensitive). Its static declaration is available at startup, but its behavior activates only on the first matching `open` or `audio` command. It splits them into two groups:

- **Playable** — MP3, M4A, AAC, WAV, FLAC, OGG, OGA, Opus, and AIFF. These are the file types the app can play in an audio tab.
- **External only** — WMA. Claimed so that opening one is never reported as an unsupported file type, but it cannot be played in-app; both of its presentations hand the file to an external player.

### The configured player

Which application receives an audio file is set by the **external viewers** setting (see [[application-config]]), a map keyed by opener name whose `audio` entry names the application to launch. Clearing the entry means "use the operating system's default handler for the file type". The setting is edited by hand; there is no command to change it.

### `open external <audio>`

Hands the file to the configured player, launched detached so it never blocks the app, and confirms in the active tab which player was used. When no player is configured — or the app cannot launch one by name on this platform — the file goes to the operating system's default handler instead, with a correspondingly generic confirmation. If neither can be launched, the file's path is reported instead.

### `open <audio>` — audio tab

For a **playable** file type, opens the file in the **audio tab**: a non-agent view tab holding a playlist, a player, and the playing track's metadata, with no command bar. Unlike every other view tab there is only ever one of them. If no audio tab is open, one is created and focused like a shell tab (placed within the active tab's group, distinct dot color). If one is already open, the file is appended to the end of its playlist and becomes the playing track — a second `open` never produces a second player. Opening a file the playlist already holds jumps to it rather than queueing it twice — however the same file is spelled, through a symbolic link, a symlinked directory, or the MCP `open` tool rather than a typed `open` or the file navigator, at the file's canonical location; if that file has changed since it was queued, the entry is replaced at the same playlist position under a new reference and plays the new bytes from the beginning, and if it has not changed, the entry keeps its reference and opening it only makes it current. The audio tab is a live, in-memory view and is not persisted or restored. It is described in [[audio-tab]].

For an **external-only** file type, no tab opens and nothing is queued: the file is handed to the configured player exactly as `open external` does. Opening an audio file therefore always does something useful, whatever the file type.

### `audio <path>`

The plugin also contributes `audio <path>`. It is a second route into the same opener and has the same relative-path resolution, wildcard expansion, sorted processing, ten-file limit, missing-file errors, transcript attribution, and external-only routing as `open <path>`. Bare `audio` prints `Usage: audio <path>`. Several tracks are queued from the command line with a wildcard rather than with several space-separated paths — a path with no wildcard character is a single literal target.

Because it is a route into one opener rather than into the registry, `audio` only opens audio files: a file that exists but belongs to another opener is reported as not an audio file rather than opened. See [[tab-plugins]] for plugin activation and failure behavior.

### File navigator gestures

In a file navigator, the gesture that normally forces the plain-text editor is inverted for an audio row: because a binary audio file has nothing to edit as text, that gesture runs the external presentation and hands the file to the configured player. Plain activation queues the file in the app as usual. Shift+double-click and Shift+Enter reach the player alike.

The plugin also contributes an **Add to playlist** entry to the row context menu for a multi-row selection of audio files, which queues every selected file in order through this same opener. See [[file-navigator-tab]].

---

## PDF plugin opener

The bundled `pdf` tab plugin contributes an opener for the `.pdf` extension (case-insensitive). Its static declaration is available at startup, but its behavior activates only on the first matching `open`, `edit`, or `pdf` command.

### The configured viewer

Which application receives a PDF handed to the operating system is set by the **external viewers** setting (see [[application-config]]), a map keyed by opener name whose `pdf` entry names the application to launch. Clearing the entry means "use the operating system's default handler for the file type". The setting is edited by hand; there is no command to change it.

### `open external <file>.pdf`

Hands the file to the configured viewer, launched detached so it never blocks the app, and confirms in the active tab which application was used. When no viewer is configured — or the app cannot launch one by name on this platform — the file goes to the operating system's default handler instead, with a correspondingly generic confirmation. If neither can be launched, the file's path is reported instead.

### `open <file>.pdf` — PDF tab

Opens the document in a **PDF tab**: a non-agent view tab that renders the pages in the app, with no command bar. The new tab is created and focused like a shell tab (placed within the active tab's group, distinct dot color); it is a live, in-memory view and is not persisted or restored. Opening a file that already has a PDF tab focuses that tab rather than opening a second one. The PDF tab — its two layouts, the page strip, zoom, keys, text selection, and what happens when a document cannot be rendered — is described in [[pdf-tab]].

### `edit <file>.pdf` — the same tab

The PDF opener claims the `edit` verb for its own file type, so `edit <file>.pdf` reaches the viewer rather than the plain-text editor. A PDF has one presentation: the edit route opens the tab under the same identity the plain route uses, the file's path, so a document already open is focused rather than opened a second time. Nothing in this tab writes to the file.

### `pdf <path>`

The plugin also contributes `pdf <path>`. It is a second route into the same opener and has the same relative-path resolution, wildcard expansion, sorted processing, ten-file limit, missing-file errors, transcript attribution, and focus-existing behavior as `open <path>`. Bare `pdf` prints `Usage: pdf <path>`.

Because it is a route into one opener rather than into the registry, `pdf` only opens PDFs: a file that exists but belongs to another opener is reported as not a PDF file rather than opened, and `pdf external <file>` on a non-PDF reports the unsupported type rather than handing the file to the operating system.

### File navigator gestures

The PDF opener declares no inverted edit gesture, so both activations of a PDF row show the document: plain activation runs `open` and the gesture that normally forces the plain-text editor runs `edit`, which the opener claims. Handing a PDF to an external application from the navigator is reached through the row's **Open with** chooser. See [[file-navigator-tab]].

---

## Markdown opener

The Markdown opener is contributed by the bundled markdown tab plugin (see [[tab-plugins]]). It claims the `.md` and `.markdown` extensions (case-insensitive) and implements both presentations.

### `open external <file>.md`

Hands the file to the operating system's default viewer, launched detached so it never blocks the app. A failure to launch is swallowed rather than crashing the app, and a short confirmation is shown in the active tab. On platforms without a known viewer, the file path is reported instead.

### `open <file>.md` — markdown tab

Opens the file in a **markdown tab**: a non-agent view tab that renders the file's text as formatted Markdown (headings, lists, tables, fenced code, blockquotes, links) colored by the active application theme, with no command bar. The new tab is created and focused like a shell tab (placed within the active tab's group, distinct dot color); it is a live, in-memory view and is not persisted or restored. Opening a file that already has a markdown tab focuses that tab rather than opening a second one. The markdown tab — its layout, scrolling controls, the tab-strip name and close button, how it is closed, and how its text is served — is described in [[markdown-tab]].

---

## Web opener

Web addresses (`http`/`https`) resolve by their own claim rather than by a file extension, and reach whichever bundled plugin claims them — the page plugin (see [[tab-plugins]]). Both presentations are implemented there, as is normalization: an explicit `http`/`https` scheme is kept; a bare address (only possible via the `page` keyword) is given a default `https://`; any other scheme is rejected as invalid. If nothing claims web addresses, `open` reports that there is no viewer for them.

### `open external <url>` — OS browser

Hands the address to the operating system's default browser, launched detached so it never blocks the app, with a short confirmation in the active tab. The `page` keyword and default-scheme rule apply here too (`open external page slashdot.org`). This reuses the same OS-open mechanism as the image opener's external presentation.

### `open <url>` / `open page <address>` — page tab

Opens the address in an embedded **page tab**: a non-agent view tab showing the live web page, with no command bar. The new tab is created and focused exactly like an image tab (placed within the active tab's group, distinct dot color); it is a live, in-memory view and is not persisted or restored. Opening an address that a page tab is already showing focuses that tab instead of embedding the same site twice, the same de-duplication every plugin view gets. The page tab — its domain name, what renders, and how it is closed — is described in [[embedded-web-page]].

### `open page <path>` — local page

Opens an existing local file in a page tab, rendered as an HTML document and titled with the file's name. Opening a file that a page tab is already showing focuses that tab. `open external page <path>` hands the file to the operating system instead, confirming with `Opening <name> in your default browser…`, or `No browser available. The file is at <path>` when nothing can open it. What a local page renders, and what it does not, is described in [[embedded-web-page]].
