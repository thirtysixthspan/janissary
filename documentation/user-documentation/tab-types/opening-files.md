# Opening files and pages

<img class="agent-float" src="/agents/selim-south-west.png" alt="" />

This page covers everything `open` and `edit` can do. If you're new to working with files here, start with [Text Editor](/user-documentation/getting-started/text-editor).

The `open` command views a file or web page in a new tab:

```
open diagram.png              image, in an image tab
open clip.mp4                 video, played in a video tab
open track.mp3                audio, queued in the audio tab
open notes.md                 Markdown, rendered in a markdown tab
open paper.pdf                PDF, rendered in a PDF tab
open shop.sqlite              SQLite database, opened in a SQL tab
open https://example.com      web page, embedded in a page tab
open page example.com         same, for a bare address
```

Full form: `open [external] [page] <target>`. The `external` and `page` keywords can come in either order, so `open page external example.com` does the same as `open external page example.com`. Relative paths resolve against the tab's working directory. What kind of tab you get depends on the file type — see [Image viewer](/user-documentation/tab-types/image-viewer), [Video player](/user-documentation/tab-types/video-player), [Audio player](/user-documentation/tab-types/audio-player), [Markdown preview](/user-documentation/tab-types/markdown-preview), [PDF viewer](/user-documentation/tab-types/pdf-viewer), and [Embedded web pages](/user-documentation/tab-types/web-pages). Every tab it opens joins the current tab's [group](/user-documentation/in-depth/tabs#tab-groups) and can be closed from the strip with its × button.

Files opened from a remote [file navigator](/user-documentation/tab-types/file-navigator) use the same viewer or editor as local files when the viewer supports remote files. Janissary reads the remote content into its session cache first. Saving an editor tab writes the change back to the remote host. If that write fails, the editor remains marked as changed and the notifications feed reports the failure. To open a remote SQLite database file in a SQL tab, first make a local copy. Janissary refuses it with `Open a local copy to browse a remote SQLite database.` That is for a file in a remote tree. A remote harness's memory store opens in place from its **Open memory store** button, with no local copy. See [SQL database browser](/user-documentation/tab-types/sql-browser#open-a-remote-memory-store).

The target stays together, including spaces. For example, `open meeting notes.md` opens one file named `meeting notes.md`; you don't need to split it into arguments or add quotes.

Targets with an `http://` or `https://` scheme are treated as web addresses; the `page` keyword forces web interpretation and assumes `https://` for a bare address like `example.com`. So are other targets written as a URL, like `file:///etc/passwd`, `ftp://example.com`, `data:…`, or `javascript:…`, but only `http` and `https` pages can be opened, so those are rejected as invalid. Anything else is a file path, including a file whose name happens to contain a colon, like `notes:v2.md`.

When the target after `page` names a file that exists, such as `open page reports/coverage.html`, the file is shown rendered in a page tab instead of being read as an address. An absolute path after `page` that names no file reports `open: <path>: no such file`. See [Embedded web pages](/user-documentation/tab-types/web-pages#local-html-files).

## Supported file formats

These bundled viewers match extensions without regard to letter case:

| Kind | Extensions | What opens |
|---|---|---|
| Images | `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.bmp`, `.svg`, `.avif`, `.ico` | Image tab |
| Video | `.mp4`, `.m4v`, `.webm`, `.ogv`, `.mov` | Video tab |
| Video, external only | `.mkv`, `.avi`, `.wmv`, `.flv`, `.mpg`, `.mpeg` | Configured video player |
| Audio | `.mp3`, `.m4a`, `.aac`, `.wav`, `.flac`, `.ogg`, `.oga`, `.opus`, `.aiff` | Audio tab |
| Audio, external only | `.wma` | Configured audio player |
| Terminal recording | `.cast` | Recording player tab |
| Markdown | `.md`, `.markdown` | Markdown tab |
| PDF | `.pdf` | PDF tab |
| SQLite | `.sqlite`, `.sqlite3`, `.db` | SQL tab |
| Plain text | `.txt`, `.text`, `.log`, `.json`, `.yaml`, `.yml`, `.toml`, `.ini`, `.conf`, `.cfg`, `.env`, `.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.cjs`, `.py`, `.rb`, `.go`, `.rs`, `.c`, `.h`, `.cpp`, `.hpp`, `.java`, `.sh`, `.bash`, `.zsh`, `.css`, `.html`, `.xml`, `.sql`, `.csv` | Editor tab |

This table lists every file type `open` recognizes. A file with no extension, such as `Makefile` or `.gitignore`, is not one of them, so `open Makefile` reports `No opener for "(none)" files.` Use `edit Makefile` to open any file as text (see [Opening a file to change it](#opening-a-file-to-change-it-edit)). You can also hand an unrecognized type to your operating system with `open external <file>`.

## Opening outside the app: `open external`

`open external <target>` hands the target to the operating system instead of opening a tab:

```
open external photo.jpg           the OS image viewer (Preview on macOS)
open external clip.mp4            your configured video player (QuickTime Player by default)
open external paper.pdf           your configured PDF application (the OS default otherwise)
open external papers.zip          whichever application your OS opens archives with
open external https://example.com the OS default browser
open external page example.com    the same, for a bare address
```

This works for any file, including types Janissary has no viewer of its own for. Your operating system already knows what opens a `.zip`, so `open external` hands the file over and confirms with `Opening papers.zip in your default viewer…`. A video, an audio file, and a PDF each name their own reader: `Opening clip.mp4 in your default video player…`, `Opening track.mp3 in your default audio player…`, `Opening paper.pdf in your default PDF viewer…`. When you've named an application in `externalViewers`, the confirmation names that one instead: `Opening clip.mp4 in QuickTime Player…`. Set viewer names in [app configuration](/user-documentation/getting-started/configuration). Janissary launches a named application only on macOS. On Windows and Linux the name is ignored, and the file goes to the system default and the confirmation says `default`. If nothing can be launched at all, you get the path rather than an application: `No video player available. The file is at <file>`. A PDF names its reader the same way: `No PDF viewer available. The file is at <file>`.

A terminal recording has no external viewer, so `open external recording.cast` reports `A terminal recording has no external viewer.`

The viewer starts in the background, so Janissary stays responsive while it opens and you can keep typing. Janissary reports a problem only when the platform has no known launcher. If the viewer fails after it starts, you won't see a message.

The `externalViewers` map uses opener names as keys: `video`, `audio`, and `pdf`. For example, set `externalViewers.video` to the application name you want for video files. The video default is QuickTime Player; an empty or missing entry uses the operating system's handler. Image and Markdown files use the operating system's handler, and web addresses use its default browser.

A few formats can only be opened this way — `open clip.mkv` and `open track.wma` go straight to an external player with no tab. Which application gets a video or an audio file is yours to set; see [Video player](/user-documentation/tab-types/video-player) and [Audio player](/user-documentation/tab-types/audio-player).

A web address has no tab to be the confirmation, so the line names the site instead: `Opening example.com in your browser…`, and `No browser available. The address is https://example.com/` when nothing can launch one. If the page viewer is unavailable, `open` itself reports `open: no viewer for web addresses` instead of opening a tab.

`open external` is refused for a remote file, because an external application could change only the local cached copy with no way to write that change back to the remote host. That refusal goes to the [notifications](/user-documentation/tab-types/notifications) feed rather than the tab you typed it in, since a file navigator has no transcript of its own: `Remote files cannot be opened externally. Edit or open the file in a tab instead.`

## Opening a file to change it: `edit`

`edit <target>` opens a file for editing rather than viewing, and picks the editor by file type:

```
edit src/index.ts                 the plain-text editor
edit Makefile                     the plain-text editor, extension or not
edit diagram.png                  the image editor
edit paper.pdf                    the PDF viewer
edit shop.sqlite                  the SQL tab
edit notes.md:42                  the plain-text editor, cursor on line 42
```

Images, PDFs, and SQLite files have their own edit actions. For any of those files, use the file navigator's **Open with** → **Edit as text** when you want the text editor. Other types, including Markdown, open as text with `edit`. A `:<line>` suffix applies to the plain-text editor; the image, PDF, and SQL tabs ignore it. `open` rejects the suffix, as [Errors](#errors) below describes. A missing `.sqlite`, `.sqlite3`, or `.db` file passed to `edit` reports `No database file at "<path>".`

The editor holds the whole file in memory, so `edit` refuses anything over 16 MB and opens no tab at all:

```
edit: data.json is 20 MB — too large to edit in-app (limit 16 MB).
```

The line names the file, its actual size, and the limit, so you can tell which of the two it is. A file that big wants a real editor, or a viewer if you only meant to look at it.

The editor accepts text only. A file whose bytes are not valid UTF-8, or that contains NUL bytes, is refused instead of opened as text. That check runs again each time the editor loads a file, so a file that has become invalid since its tab opened is refused too. It applies to every file the editor loads, including JSON and Markdown, and however you opened the editor, with `edit` or through Quick Open.

Asking for a file you already have open in an editor tab doesn't open a second one: `edit` focuses the tab you already have, the same way the [image](/user-documentation/tab-types/image-viewer), [PDF](/user-documentation/tab-types/pdf-viewer), [video](/user-documentation/tab-types/video-player) and [markdown](/user-documentation/tab-types/markdown-preview) views do. With a `:<line>` suffix on a file that is already open, that tab's cursor moves to the line instead of a new tab opening.

## Create a file or directory

Relative paths use the issuing tab's working directory. The remaining text is one path, including spaces, so type the name without quotes. Leading and trailing spaces are trimmed. These commands don't expand wildcards; `*` is a literal part of the requested name.

If the name already exists, a numeric suffix selects the next free name, such as `meeting notes-2.md`. For the navigator buttons, naming, and first-save collision handling, see [Creating files and directories](/user-documentation/tab-types/file-navigator#creating-files-and-directories).

## Wildcards

<img class="agent-float left" src="/agents/ahmed-south-east.png" alt="" />

A path with wildcard characters opens every matching file, up to 10 at a time:

```
open shots/*.png
```

Janissary expands the pattern itself rather than handing it to a shell, so it matches the same files whatever shell you use. You get `*`, `?`, character classes like `[abc]`, and brace expansion like `*.{png,jpg}`. The pattern is only ever matched against filenames, never run — one containing shell punctuation matches nothing.

Past 10 matches, the first 10 open and a note reports how many matched in total. A pattern matching nothing reports that too, as does one that matches only directories. A match with an unsupported type is reported in the [notifications feed](/user-documentation/tab-types/notifications) and skipped, and the rest still open. With `open external`, those files go to your operating system instead. Wildcards only apply to file paths, never web addresses.

Matches are deduplicated and sorted by path before opening. If a plugin handles them, Janissary waits for each file to finish opening before it starts the next, so the order stays predictable.

The `image`, `video`, `audio`, and `pdf` commands use the same wildcard rules and ten-file limit as `open`, but each accepts only its own file type. Each also takes `external`, which hands the file to the same outside viewer as `open external`: `pdf external paper.pdf`, `video external clip.mp4`, `audio external track.mp3`, and `image external photo.png`. `audio` adds matching tracks to the playlist in order. `play` accepts one file or recording name and never expands wildcards.

In a [file navigator](/user-documentation/tab-types/file-navigator#mouse), double-click opens a file and `Shift`+double-click edits it. `Shift+Enter` does the same as `Shift`+double-click. Some file types change what the edit gesture does: Markdown opens its preview, while video and audio files go to their external player. The [file navigator guide](/user-documentation/tab-types/file-navigator#keyboard) lists the complete keyboard behavior.

## Errors

<img class="agent-float" src="/agents/mahir-south-east.png" alt="" />

Mistakes are reported in the current tab before anything opens:

- A malformed invocation prints the usage line: `Usage: open [external] [page] <target>`.
- A file that doesn't exist is named as missing, by the full path it resolved to: `open: /Users/name/dev/project/notes.md: no such file`.
- A pattern that matches nothing is named too: `open: docs/*.rst: no matching files`.
- A wildcard matching more than ten files opens the first ten and says so: `Opening the first 10 of 24 matching files.`
- A malformed address, or one whose scheme is neither `http` nor `https`, is reported as invalid: `open: invalid URL "htp:/example.com"`, and `open: invalid URL "javascript:alert(1)"` for the scheme.
- A bare address with no `page` keyword is a file path, not a web address, so it is looked for on disk and named as missing: `open: /Users/name/dev/project/slashdot.org: no such file`. Spell it `open page slashdot.org` to embed a site.
- A `:<line>` suffix is treated as part of the file name, so `open notes.md:42` reports `open: /Users/name/dev/project/notes.md:42: no such file` in the current tab. Janissary checks that the file exists before it looks for an opener, so nothing opens. Drop the suffix to open the file, or use `edit notes.md:42` to land on line 42.

The `image`, `video`, `audio`, and `pdf` commands have their own two. Given no argument, each prints its usage: `Usage: image <path>`, `Usage: video <path>`, `Usage: audio <path>`, `Usage: pdf <path>`. Given a file that isn't its kind, each refuses it by name: `video: notes.txt: not a video file`, `image: notes.txt: not an image file`, and the same shape for `audio` and `pdf`, including `pdf external notes.txt`. A web address is refused the same way rather than opening a page tab: `video https://example.com` reports `video: https://example.com: not a video file`, and `video page notes.txt` reports `video: notes.txt: not a video file`.

A file type with no viewer is the one exception. Opening it in the app reports `No opener for ".xyz" files.` in the [notifications feed](/user-documentation/tab-types/notifications) rather than in the current tab, because the same message comes from double-clicking a row in the [file navigator](/user-documentation/tab-types/file-navigator), which has no transcript to print it in. It lands in the queue and toasts if the feed isn't on screen, the same as any other notification. To open the file anyway, use `open external <file>` and let your operating system handle it.
