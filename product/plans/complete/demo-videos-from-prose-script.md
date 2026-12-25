# Build narrated, captioned demo videos from a prose script and release them in a demo repository

**Complexity: 8/10** — ~1,050 added lines, 46 requirements and ~75 test scenarios across a new recording, narration and release pipeline (p=8.33)

## Goal

One unattended task turns a prose script into a narrated, captioned video of a running web app and releases it at a URL that never changes. The documentation has generated screenshots but no way to show a feature in motion, and hand-recorded videos go stale and are slow to redo. A script anyone can edit makes a video repeatable after the UI changes, and reusing narration keeps re-renders cheap. Everything that belongs to a demo lives in a separate demo repository: the script, its seed files, narration, captions and the released video. Any project can have one, and Janissary's is `thirtysixthspan/janissary-demos`. This repository gains the setting that names the demo repository, the task, the shared script code and the spec. The release is the staging point where people review a video before it goes to YouTube. A first demo, `open-files-in-tabs`, is written in the demo repository to prove the whole path.

## Requirements

### The demo repository

1. The setting is `"demos": { "repository": "owner/name" }` in `.janissary/config.json`, a GitHub owner and name. (user answer choosing that wording)
2. With no valid setting, the demo repository is the project's own GitHub repository name followed by `-demos`, so Janissary's is `thirtysixthspan/janissary-demos`. (user message: "the default demo repo for janissary is janissary-demos"; user answer: "Default to <project repo>-demos")
3. A demo is described by `<name>/script.md` in the demo repository, and every file it uses is in that `<name>/` directory. (user answer: "build files are only located in <name> directories in the janissary-demos repo")
4. No demo file is stored in the Janissary repository. (user answer: "no demo files in the janissary repo")
5. The local copy is a shallow clone at `demos/` in the workspace root, cloned if missing and updated to the latest commit if present. (user answer: "the shallow clone in demos/ Cloned if missing, updated to the latest commit if present")
6. `demos/` is ignored by git in the Janissary repository. (user answer: "demos/ git ignored in the janissary repo")
7. A build uses only committed files, and an uncommitted file in `demos/` stops the run. (user answer: "the video builds only from committed assets so uncommitted assets locally would block the run")
8. An unpushed commit in `demos/` stops the run. (follows from requirement 7 and the release notes naming a commit others can open)
9. The project's GitHub token has read and write access to the demo repository. (user message: "the github-token must also have read write access to the demo repo")
10. A build whose token lacks that access, or whose demo repository doesn't exist, stops at the start, and the report names the repository and the access it needs. (user answer: "Stop at the start")

### The script

11. The script is plain prose with voiceover and actions interleaved in order and no timestamps. Blockquotes are the voiceover and everything else is direction for the agent. ("blockquotes are the voiceover, everything else is direction for the agent")
12. A `Setup` section links the seed files and says how to seed them. ("a `Setup` section links the seed files and says how to seed them")
13. A link to a file that is missing or outside the demo's directory stops the build. ("any other link that is missing or leaves the demo directory stops the build")
14. An executable script in the demo directory stops the build. Source files under `data/` are allowed as content and are never run. ("never an executable script; source files under `data/` are allowed as content and are never run")
15. `[hold 2s]` written inline holds the picture in silence for that long, anywhere in the script, including the beginning, the end and the middle of a passage. (user answers: "support hold markup with timing in script" and "\"[hold 2s]\" inside the prose")
16. A hold inside a passage splits its narration into two clips with the pause between them. (text of the chosen option)
17. With no holds, the video starts on the first word and ends when the last clip and the last action have both finished. (question text the user answered)

### Narration

18. Every demo uses one shared voice and model unless its script names another. (user answer: "One voice, with a per-script override")
19. The override is a line of its own in `Setup`, `Voice: <ElevenLabs display name>` or `Model: <model id>`, and either can be left out. (user answer: "Labelled lines")
20. Clips are MP3 files named by a hash of text, voice and model. ("Clips are MP3s named by a hash of text, voice and model")
21. An unchanged passage is never sent to ElevenLabs again. ("so unchanged passages are never sent to ElevenLabs again")
22. New clips are committed and pushed to the demo repository before recording. (user answer: "Before recording")
23. `say(<passage>)` waits for the previous passage's narration to end, and the actions that follow it run under the new one. ("`say(<passage>)`, which waits for the previous clip to end, and the actions that follow run under the new one")

### The build

24. `ai/tasks/documentation/record-demo-from-script.md <name>` builds the demo without asking a question. ("The task asks no questions")
25. A run with no demo name, or a name with no script, stops before generating anything, and the report lists the demos that exist. (user answer: "Stop and list the demos")
26. A build can record any project whose app is a local web app. (user answer: "Any local web app")
27. The build records one take and never retries. ("records one take and never retries")
28. The app is stopped even after a failure. ("stops the app through `ai/tasks/workspace/stop-application.md` even after a failure")
29. A failed step stops the build before the release, and the output stays in `temp/demos/<name>/`. ("Any failed step stops the build before the release and is reported, with the output kept in `temp/demos/<name>/`")
30. The closing report has the lines Demo, App version, Narration, Video, Files, Teardown and Status. (user answer: "Those lines")

### The video

31. The video is an H.264 and AAC MP4 with each clip placed at its recorded start time. ("places each clip at its recorded start time and writes an H.264 and AAC MP4")
32. Audio lines up with the picture to within 100 ms. ("audio lines up with the picture to within 100 ms")
33. The picture is 2560×1600 with the app shown at twice its normal size. ("Record at a 2560×1600 viewport with 2× page zoom")
34. The pointer and click marks are drawn in the picture, and the pointer stays on screen between actions. ("draw the pointer and click marks with `screencast.showActions`"; user answer: "Upgrade Playwright first, hide the labels")
35. No action label is drawn. (user answer: "Upgrade Playwright first, hide the labels")
36. WebVTT captions are made from the voiceover text, one caption per sentence, with the clip's time shared out among its sentences by length. ("WebVTT captions made from the same voiceover text"; user answer: "One caption per sentence")
37. The MP4 carries the captions as a track a player can switch on. (user answer: "In the MP4 as a track, plus the file")

### Release

38. Captions and narration are commits under `<name>/` in the demo repository. ("captions, narration and images are commits under `<name>/`")
39. One release tagged `<name>` holds the video as `<name>.mp4`, replaced in place so its URL never changes. ("the single file `<name>.mp4` on one release tagged `<name>`, replaced in place … so its URL never changes")
40. The same release holds the captions as `<name>.vtt`. (user answer: "the file is part of the release")
41. A failed upload leaves the previously released files in place. (user answer: "Upload first, then swap names")
42. The release notes name the matching demo repository commit. ("The release notes name the matching commit")

### Shared surfaces and the first demo

43. `ai/tasks/workspace/start-application.md` accepts an optional work directory name and seed instructions, applied before the scratch commit so workspaced tabs see them. (feature text, same words)
44. `ai/tasks/workspace/start-application.md` does nothing new when neither is given. ("must do nothing when no seed is given")
45. A test pins the unchanged 1280×800 default window for `e2e-driver` runs. ("the unchanged 1280×800 default for `e2e-driver` runs")
46. The first demo, `open-files-in-tabs`, runs about 45 seconds, needs no agent login, and uses the file navigator to open a text file in the editor, an image in an image tab and a PDF in the PDF viewer. ("of about 45 seconds with no agent login"; user answer: "about the file navigator including opening a file in a text editor, and image in an image tab and a pdf in the pdf viewer")

### Review-pinned script edges

47. Every named subcommand (`check`, `narration`, `push`, `record`, `assemble`, `release`) loads the demo through one shared preamble: an invalid name prints `<name>: unknown demo`, an unreadable script prints its one problem line, and parser problems print as `script.md:<line>: <problem>` with `script.md:1: no spoken passage` appended when there is no spoken passage — identically for each subcommand, listing no clips and opening no session on any of those stops.
48. A script that cannot be read as a regular file is one problem line to stdout and nothing to stderr: missing is `demos/<name>/script.md: no such file`, a directory, FIFO or link to either is `not a regular file` returned promptly without reading it, and any other failure is `cannot be read`; a symbolic link to a regular file is read through the link, and the failed read creates and modifies nothing.
49. A readable script with no spoken passage — empty, holds or direction only, or quote runs flattening to nothing — prints `script.md:1: no spoken passage` after any parser problems and before any link or executable problems, and exits non-zero; it never prints `<name>: ok`.
50. A script beginning with one UTF-8 byte-order mark parses as the same script without it (a first-line passage, Setup heading or fence opening is recognized, including in a CRLF script); only that single leading mark is stripped.
51. A fenced block closes only at a same-character fence line with at least as many markers as its own opening fence and nothing after the markers but trailing spaces or tabs; a shorter fence line or one carrying info text stays inside, and each fence's length is taken from its own opening fence, so a second longer fence is not closed by a shorter line inside it.
52. A code span closes only at a backtick run of the same length as its opening run; a shorter inner run stays literal inside the span (holds and links inside are not read), and an unclosed backtick stays literal while holds and links later on the line are still read. Inside link text, emphasis markers, code-span backticks and backslash escapes flatten to their plain contents, and a nested, escaped or code-spanned closing bracket does not end the link early, so its destination is still collected.
53. A bare link destination may contain balanced parentheses and is collected whole; backslash escapes in a destination (bare or angle-bracketed) resolve to the literal punctuation they escape in one left-to-right pass, while a backslash before a non-punctuation character stays, so an escaped-parentheses spelling is checked against the file whose name holds the parentheses themselves.
54. A quote line is spoken whether or not a space follows the quote mark, after up to three leading spaces; four leading spaces do not begin a passage.
55. A `Setup` heading opens the span in which `Voice:`/`Model:` are read as overrides (either or both may be set; both together plan and print under both given values and the joint hash, with neither falling back to the shared default); a later heading at the same level as Setup or above it closes the span while a deeper heading does not, and a labelled line after the closing heading is reported outside Setup and is not read as an override.
56. An executable script is a problem unless it is under the demo's top-level `data` directory at any depth below it; an executable under a `data` directory nested below another directory is still reported at its demo-relative path.
57. A demo name is one or more lowercase letters, digits or hyphens and nothing else — a digit, a hyphen or a single character is valid, while an empty name, an underscore, a dot, uppercase or a path is unknown — and `narration` with no name or an extra argument prints `usage: demo-video narration <name>` to stderr, nothing to stdout, and exits non-zero listing no clips.

### Review-pinned repository edges

58. An owner made only of dots is not accepted from any source: a setting with such an owner counts as absent so the repository derives from origin, and a GitHub origin with such an owner gives no default; an owner containing dots among other characters is accepted. An origin without a `.git` suffix derives from the intact repository name with `-demos` appended, and an owner or name holding a character outside letters, digits, `.`, `_` or `-` gives no default in either URL or scp-like form.
59. The setting's character and length boundaries are read as written: a dot or underscore in the owner, a hyphen or uppercase letter in the name, and a one-character owner or name (`own.er/name`, `own_er/name`, `owner/my-repo`, `owner/Name`, `a/name`, `owner/b`) each load as `demos.repository`.
60. Before cloning or updating, the attached Playwright version is read from the nearest `package.json` walking up from the client entry, so an entry below its manifest uses that manifest's version; when no manifest is found, or the nearest cannot be parsed or its `version` is missing, empty, not a string or not a version, the pull stops with `Can't read the attached Playwright version. Update Janissary, install the matching Chromium and restart.`, even when a manifest further up is valid.
61. The write-access check is a dry-run push to the canonical repository, so a successful pull — cloned or updated — creates no new branch and leaves every ref on the demo repository unchanged.
62. Updating an existing clone whose origin is an SSH URL (scp-like or `ssh://`) succeeds when the token has write access: the dry-run write check is made against the canonical HTTPS repository and the clone's origin is rewritten to the canonical HTTPS URL only after access passes, so a token without write access leaves the SSH origin untouched and fetches nothing.
63. Clone identity is verified the same way by `pull`, `push` and `release` before anything is copied, fetched, published or used as provenance: `demos/` must be a work tree's own root, shallow, with a resolvable `HEAD` and an origin for the resolved repository, read through the expanded `remote get-url` origin first (so a `url.insteadOf` alias expanding to the resolved repository is accepted and one expanding to a different GitHub repository is refused as foreign) and falling back to the configured origin when the expansion does not parse as a GitHub repository; a plain directory, a wrong-origin clone or a full clone is refused naming the resolved repository and left untouched.
64. An existing clone is fetched using the branch its upstream names, so a demos repository whose default branch is `main` updates to the `main` remote head or reports current there just as a `master` repository does.
65. When the workspace root lies in a subdirectory of the containing worktree, the containing repository ignores the clone through the anchored line for its path relative to the worktree root (`/<relative>/demos/`), written only to the containing repository's exclude file; existing exclude text that does not end with a newline keeps that line on its own new line, and a `demos/` already tracked by the containing repository stops the pull.
66. A `push` failure at staging, at checking the staged diff, or at committing likewise restores the clone to the commit it started from, clean, with nothing pushed and the waiting files left in `temp/`, naming that step; and when a waiting clip overwrites a committed clip and the push then fails, the committed clip is still present with its committed content and the clone is clean.
67. When narration planning throws, or no demo repository can be resolved at `push`, the entry point prints the thrown message to stdout, prints nothing to stderr, lists no clips and copies and pushes nothing, and exits non-zero; a successful pull prints exactly one of `Cloned <owner>/<name> into demos/`, `Updated demos/ to the latest commit` or `demos/ is already current`, followed by `Demos: <names>` in sorted order or `Demos: none`.

### Review-pinned recording edges

68. Speaking a passage number past the last passage fails with a named out-of-range error before any waiting and before the clock is read, including the expected number once every passage has been spoken on a multi-passage take (bound by passage count, not clip count), leaving the snapshot unchanged so the completed take can still finish.
69. A passage with a negative, non-finite or non-number preceding or trailing hold fails at timeline construction with an error naming that hold, instead of being scheduled at a wrong offset.
70. An empty or non-string ready selector fails before connecting, naming the selector as needing to be a non-empty string, instead of opening a session that fails only inside the browser wait.
71. A demo name starting with a hyphen is taken as the demo name by `record` as by `check`, `narration` and `push`, and a `--` before the name forces the next token to be the demo name even when it is spelled `--log` or `--url`, with option parsing resuming after it; the other record usage and exactly-one-address-form refusals are unchanged.
72. A successful entry-level `record` prints exactly `Recorded take with --log` or `Recorded take with --url`, `Frames written: <count>` and `Take length: <end minus start> ms`; a post-screencast failure through the entry point prints exactly one problem line `<error> (take: temp/demos/<name>/take.json)`, with the take files remaining in `temp/demos/<name>/`.
73. A frame JPEG that cannot be written is captured as the first frame failure: no later frame is written or listed, the frame chain never rejects unobserved, and — absent an earlier driver or stop failure, which keep their own error — that failure becomes the take's one-line `error` through the diagnostic post-screencast path.
74. When stopping the screencast fails on its own, its error is the take's `error` in a snapshot take; when it fails after the driver or finalizing the timeline already failed, the earlier error is kept instead. A failure to close the browser connection during cleanup is ignored — the close is attempted after the session closes — so it never replaces a successful take or the recording failure already being reported.
75. An error message containing line breaks or runs of spaces is collapsed to a single trimmed line with single spaces, both for `take.json`'s `error` and for the one problem line `record` prints.
76. The timeline's `snapshot()` returns the time-zero start (or null) and the partial clip offsets recorded so far for a failed take without reviving the timeline or turning it into a success, and a driver that overruns the schedule is never rewound: its next clip starts at the actual reading.

### Review-pinned assembly and release edges

77. A take whose `take.json` carries an `error` field is a failed recording: `assemble` refuses it before clip resolution, captions, encoding or the probe self-check — even when its clip count matches the script, its error field is empty, or its start is null — naming `temp/demos/<name>/take.json: recording failed` and the recorded error collapsed to one line when it has one, writing nothing and deleting no frame.
78. A missing or unparseable `take.json` fails naming `cannot be read`, a parsed take that is not an object fails naming `invalid take`, a start and end that are not both finite or with the end at or before the start fails naming `no usable start and end`, a take with no frames fails naming `no frames`, a frame whose file is not a plain file name fails naming that frame and deletes nothing including anything outside the take directory, a frame with no finite timestamp fails naming that frame, and a clip offset that is not a finite number fails naming that offset — each before anything is encoded, written or deleted.
79. When the same clip is measurable at both its committed and waiting files, assembly encodes the committed file, its measured duration drives the captions, and the waiting file is not probed; a waiting clip is used only when the committed clip is absent or unmeasurable.
80. Assembly resolves a script's clips only through the narration module's resolution (`clipTexts`/`resolveVoiceModel`), so the clips it encodes are by construction the clips narration planned for that script, repeated texts taking one clip file at each recorded offset.
81. The assembly self-check failures are pinned for stream shape: more than one video or audio stream, a non-AAC audio stream, an audio duration more than 100 ms from the take, a video or audio stream with no usable duration, and `ffprobe` output that cannot be probed or is not JSON each fail naming that check, with frames kept.
82. Caption sentence boundaries: punctuation followed by a non-space character does not end a sentence, including the internal periods of an abbreviation such as `e.g.` (while the period after such an abbreviation followed by a space does), a `.` between two digits does not end one, fractional cue times round to the nearest millisecond, and cue timestamps carry minute and hour fields once a take runs past the first minute or hour.
83. A single-clip assembly mixes that clip alone at its recorded offset (`amix=inputs=1` with its one delayed label) and maps the captions track as input `2:0` exactly once, after the picture and that clip, as a multi-clip assembly does with its own count.
84. Renaming a release asset uses the numeric id parsed from the trailing `/assets/<digits>` of its listed `apiUrl` when it has one, and otherwise the id the listing reports for that asset, so a listing omitting `apiUrl` or giving it a non-numeric ending still completes both swaps.
85. Release `gh` failures are each named with their stage and `gh` detail and change no notes: failing to create a missing release, to delete a leftover asset while clearing, to delete an aside old asset after its file has swapped, or to set the notes after both files have swapped; a post-upload listing that cannot be read, cannot be parsed, or is missing the uploaded asset, leaving that file's old asset serving under its real name and the uploaded `.tmp` asset on the release; and a rollback rename that itself fails, reporting both failures with the old asset left under its `.old` name.
86. A work directory name given to `ai/tasks/workspace/start-application.md` that is empty, `.` or `..`, absolute, or contains `/` is not a single directory name: the start task reports the name and that a single directory name under the scratch root is required and stops, creating, seeding and starting nothing and leaving the scratch root as it was found; it never normalizes the name into a directory.
87. Codex commands receive `JANISSARY_DEMOS_REPOSITORY` through the standard configuration's include filter when a valid setting is loaded (and create none when it is not), and the dedicated test browser receives neither the variable nor `root`/`workspace` on a confined or an unconfined host.

## Design decisions

### Setup and configuration

- **Playwright is at 1.66.1 or later already, from the separate upgrade that landed at this work's base.** Version 1.64 added styling for `showActions`, and keeps the pointer visible between actions. The recorder hides the label by styling the title `display: none`, and it must give the click point a style, because 1.66.1 draws no click mark without one. This branch changes no dependency version; `pull` still stops below 1.64 at run time, because the attached browser comes from the running installation, so the user must also update that, install the matching Chromium and restart. Sources: https://playwright.dev/docs/release-notes, https://unpkg.com/playwright-core@1.64.1/lib/tools/skills/playwright-cli/references/video-recording.md, https://github.com/testdino-hq/playwright-skill/blob/main/playwright-cli/screenshots-and-media.md, https://github.com/zoonk/zoonk/issues/3815, https://qapick.com/news/playwright-1-66-release.
- **The setting reaches a tab as `JANISSARY_DEMOS_REPOSITORY`.** A sandboxed workspace can't read `config.json` in the main checkout (assumption 1). `withJanissaryHome` already gives every spawned process its path variables, so it adds this one when the setting is valid. When it isn't, the variable is removed, so a value inherited from another session never applies. A changed setting takes effect for tabs opened after the next launch, as `mcpPort` does. The standard Codex configuration includes the variable in its shell-environment filters, so it survives Codex's filtering to the commands a Codex harness runs; the dedicated test browser is the one spawn that never receives it, confined or unconfined.
- **The script works out the default from `origin`.** With the variable unset, `pull` takes the owner and name from the workspace clone's `origin` and adds `-demos` to the intact name (stripping a `.git` suffix only when present), accepting HTTPS, `ssh://` and scp-like GitHub spellings. An `origin` that isn't on GitHub, that has extra segments, or whose owner or name holds a character outside letters, digits, `.`, `_` or `-` gives no default and stops the run. An owner made only of dots is rejected from either source: a dot-only setting counts as absent and derives from origin, and a dot-only origin gives no default.
- **The setting is absent until a user adds it.** It is left out of a fresh config and out of the backfill, like `mcpPort`. A value that isn't one owner and one name separated by a slash, each made of letters, digits, `.`, `_` or `-`, counts as absent.
- **A remote tab uses the remote host's own setting.** The remote server loads the config of its own project root and spawns with it, so no protocol change is needed.
- **`demos/` is kept out of git and lint.** It joins `temp/` in `.gitignore` and in the `ignores` list of `eslint.config.mjs`, because `eslint .` scans the root and would lint seeded source files. In a project that doesn't ignore `demos/`, `pull` adds the anchored line for the clone's path relative to the containing worktree root to that repository's own exclude file (never the demo clone's, and never a tracked file), inserting a newline first when the existing exclude text does not end with one; a containing repository that already tracks anything under `demos/` stops the pull instead. A `demos/` that exists but isn't a shallow clone of the demo repository stops the run and is left alone.

### The script code

- **One entry point, `scripts/demo-video.mjs`, with helpers in `scripts/demo-video/`.** Its subcommands are `pull`, `check`, `narration`, `push`, `record`, `assemble` and `release`. The feature text's `assets pull` and `assets push` become `pull` and `push`, because the whole demo now lives in that repository, and `release` is a subcommand so its swap order can be tested.
- **The shipped scripts use only Node built-ins.** Other projects run them as `$janissary/scripts/run.mjs demo-video`, and a sandboxed workspace can't read the installation's `node_modules`. The parser is therefore a small line-based one and not `marked`.
- **One shared demo-loading preamble serves every named subcommand.** `loadParsedDemo` in the entry point owns the demo-name check, the script read (one open/`O_NONBLOCK` stat/read so a FIFO cannot hang it) and the parser-problem lines including the passageless line; `check`, `narration`, `push`, `record`, `assemble` and `release` all reuse it, so the same broken demo gets the same lines from each. Usage guards stay per subcommand (their text names the subcommand, on stderr), and thrown narration/push failures print their message to stdout and exit non-zero with nothing listed, copied or pushed.
- **The agent speaks and the script plans.** `tts` is an MCP tool a Node script can't call. `narration` prints each missing clip's text, voice, model and output path, the agent makes one `tts` call per clip, and a second `narration` run confirms every clip is there and has a measurable length. A script setting both `Voice:` and `Model:` plans under both together — the joint hash of voice, model and text — with neither component falling back to the shared default.
- **Generated files wait in `temp/` until `push` commits them.** `tts` writes clips to `temp/demos/<name>/narration/`, and `assemble` writes captions to `temp/demos/<name>/captions.vtt`. `push` copies them into `demos/` and commits in one go, so a run that dies in between never leaves `demos/` with uncommitted files that would block the next run. Starting a new build clears `temp/demos/<name>/` but keeps its `narration/`, so clips already paid for are pushed and reused. A failure to stage, to check the staged diff, or to commit restores the clone to its starting commit clean with the waiting files still in `temp/`, exactly as a failed push does, and a failed push that overwrote a committed clip restores that clip's committed content.

### Reading the script

- **A demo name is one or more lowercase letters, digits and hyphens.** It becomes a directory, a release tag and a file name. Anything else — including a path, an empty name, an underscore or a dot — is treated as an unknown demo.
- **A passage is a run of consecutive lines starting with `>` after up to three leading spaces, with or without a following space.** Quote marks inside a fenced code block are direction. Emphasis, code marks and links are flattened to their plain text before hashing, speaking and captioning: a code span closes only at a backtick run of equal length (an unclosed run stays literal and later markup is still read), and inside link text those same flattenings apply while nested, escaped or code-spanned brackets do not end the link early. One leading UTF-8 byte-order mark is stripped before line classification, so a marked first line parses as its unmarked self.
- **A fence closes only at a same-character line with at least its own opening run length and nothing after the run but trailing spaces or tabs.** A shorter or info-tagged fence line stays inside the block, each fence takes its length from its own opening line, and an unclosed fence is a problem at its opening line.
- **An unmarked line directly under a passage fails the check.** Markdown reads such a line as part of the quote, so a direction typed there would look like voiceover to a reader and like direction to the parser. Sources: https://spec.commonmark.org/0.31.2/, https://docs.rs/crate/markdown/latest/source/src/construct/block_quote.rs.
- **`[hold <number>s]` takes a whole or decimal number of seconds above zero.** Any other text starting with `[hold` fails the check. A hold always begins once the current narration and the actions before it have finished.
- **Links to web addresses are ignored by the check.** Every other link is resolved through symbolic links and must name an existing file inside the demo's directory. A bare destination may contain balanced parentheses collected whole, and backslash escapes of punctuation in a destination resolve to the literal punctuation in one pass, in both bare and angle-bracketed forms.
- **The `Setup` span closes at a heading of its own level or above.** A deeper heading does not close it; labelled lines after the closing heading are problems outside Setup, and duplicate or empty labelled lines in Setup are problems too.
- **An executable script is a file outside the top-level `data/` directory with its executable bit set or starting with `#!`.** Files at any depth below that one `data/` are content and are never run; a `data` directory nested below another directory is not exempt.

### Recording

- **`record` keeps frames, not Playwright's own video file.** It uses `page.screencast.start` with `onFrame` at quality 90, writes each JPEG and its timestamp under `temp/demos/<name>/`, and leaves encoding until after the take. Playwright fixes its own recorder at 1 Mbit/s VP8, which blurs terminal text for good. Frame timestamps and `Date.now()` are both epoch milliseconds on one host, which gives a known time zero. Measured on the real app at 2560×1600, frames arrived about 48 times a second and at most 60 ms late. Sources: https://playwright.dev/docs/api/class-screencast, https://dev.to/mutsuntsai/replacing-playwrights-hardcoded-vp8-encoder-a-deep-dive-into-pagescreencast-43ee, https://cdn.jsdelivr.net/npm/puppeteer-core@25.1.0/src/node/ScreenRecorder.ts, https://github.com/panyam/agni/issues/1558.
- **Double size comes from a mobile viewport, not page zoom.** The recording context is 2560×1600 with `isMobile` set, and the page's viewport meta tag is set to `width=1280`, or added if the page has none. The driver starts only after the page reports a width of 1280. The picture is the 2× view the feature text asks for. Measured on the real app, CSS zoom on the root element drew Playwright's pointer and the app's right-click menus at twice their true position, and `deviceScaleFactor` gave only 1280×800 frames. With the mobile viewport, text was sharp and the pointer, menus and clicks were all in place, so the feature text's 1920×1200 fallback isn't needed.
- **Time zero is the first `say` or `hold`.** Direction before it runs before the video starts, so an author can set the scene off camera. The picture at time zero is the last frame at or before it, because Chromium sends no frames while the page is still.
- **`say(<passage>)` takes the passage's number, counted from 1.** It returns once the previous narration has ended and records the start of each of the passage's clips, with any inner hold as the gap between them. Nothing is played during the take. `hold(<seconds>)` does the same wait and then holds. Speaking the expected number one past the last passage fails named and out of range (bound by passage count) before any waiting, leaving the completed take able to finish; an invalid preceding or trailing hold fails at timeline construction naming that hold. `snapshot()` reports the start so far (null before the first `say`/`hold`) and the partial clip offsets for a failed take's diagnostic `take.json`, without reviving the timeline. A driver that overruns the schedule is never rewound.
- **A take must speak every passage once, in order.** A driver that skips, repeats or reorders one fails `record`.
- **The driver is a throwaway module at `temp/demos/<name>/driver.mjs`.** Its default export is one function called once with a single object holding `page`, `say` and `hold` and, for a Janissary app, every helper from `scripts/e2e/inspect.mjs` spread into that same object. A name starting with a hyphen is the demo name, as for the other subcommands, and `--` forces the next token to be the name.
- **The app's address comes from one of two options.** `record --log <server log>` is the Janissary case: it reads the address as `e2e-driver` does, waits for the tab strip and adds the Janissary helpers. `record --url <address>` is for any other app and waits for the page's load event. The address must be on `127.0.0.1` or `localhost`. An empty or non-string ready selector in the extended session fails before connecting rather than inside the browser wait.
- **Post-screencast failures leave a diagnostic take, in a fixed precedence.** The screencast stop is attempted before the page closes on success and on failure; a stop failure alone becomes the take's error, a driver or finish failure keeps its own, and the first frame-write failure (captured without rejecting the frame chain, so no later frame is written) fills in only when neither happened. Multi-line error text collapses to one trimmed line in both `take.json` and the printed problem line, whose post-screencast form carries `(take: temp/demos/<name>/take.json)`. Cleanup closes the session and then attempts the browser close, ignoring its failure, so a gone connection never replaces the recording's outcome.

### Assembly and release

- **The encoder runs once at 30 frames a second.** Each frame is repeated until the next one's time, and the last is held to the end of the take. The video is `libx264` at constant quality 18 with `yuv420p` and `+faststart`, and the audio is AAC.
- **Clips are placed with `adelay` and mixed with `amix` at `normalize=0`.** The mix is padded to the length of the picture. With scaling on, a clip's volume depends on how many others are still pending: in a two-clip test on the local ffmpeg, the first came out 6 dB quieter. Sources: https://ayosec.github.io/ffmpeg-filters-docs/7.1/Filters/Audio/amix.html, https://ayosec.github.io/ffmpeg-filters-docs/7.1/Filters/Audio/adelay.html, https://www.ffmpeg-micro.com/blog/your-ai-dubbing-workflow-isn-t-broken-the-dub-just-runs-long, https://ffmpeg.org/pipermail/ffmpeg-trac/2021-April/058275.html.
- **`assemble` checks its own output.** It fails unless `ffprobe` finds one H.264 stream of 2560×1600, one AAC stream and one caption track, with the picture and sound lengths within 100 ms of each other and of the take. Frame files are deleted only after that passes. The check also rejects a second video or audio stream, a non-AAC audio stream, a stream with no usable duration, and `ffprobe` output it cannot probe or parse as JSON — each naming its check, frames kept. Before any of that, a take carrying a recorded `error`, or one whose shape is unusable (unreadable, not an object, no usable start/end, no frames, a non-basename frame file, a timestamp-less frame, a non-numeric clip offset), is refused naming the take and the broken part, encoding nothing and deleting nothing. Clip texts, voice and model come only through the narration module's resolution, and a clip measurable at both its committed and waiting files is encoded from the committed file at the committed duration, the waiting file not even probed. A sentence does not end at punctuation followed by a non-space character (an abbreviation's internal periods included), fractional cue times round to the nearest millisecond, long takes print minute and hour fields, and a single-clip take maps its captions once as `2:0` with `amix=inputs=1`.
- **A released file is replaced by upload, check and rename.** Each file is uploaded under a temporary asset name and its digest, which GitHub reports, is checked. The old asset is then renamed aside, the new one takes its name, and the old one is deleted. If the second rename fails, the old asset gets its name back. Leftover temporary assets are cleared at the start of the step. GitHub has no single-step replace and refuses to rename an asset onto a taken name, so the URL fails for about one call. The whole order was tried on a temporary release in the demo repository: the URL stayed the same and served the new bytes. Sources: https://cli.github.com/manual/gh_release_upload, https://docs.github.com/en/rest/releases/assets, https://github.com/jamesc/beamtalk/pull/6992, https://github.com/r-observatory/bioc-code-metrics/pull/23, https://github.com/Calegix-net/mumble-video/pull/31, https://github.com/maxkomen-macro/macro-regime-radar/pull/90.
- **The clone signs in the way workspace clones do.** `pull` clears inherited credential helpers for `demos/` and sets `!gh auth git-credential`, as `src/workspace/index.ts` does for a workspace. Without it, a push from a sandboxed tab fails with "could not read Username".
- **Write access is tested with a dry-run push.** It makes GitHub check the token's write permission without changing anything: the push carries `--dry-run` to the canonical HTTPS repository (so an SSH-origin clone is proved against canonical HTTPS and only then has its origin rewritten), and a successful pull leaves every remote ref unchanged. No failure path in `release` — create, leftover or aside delete, notes edit, post-upload listing, or rollback rename — silently succeeds or sets the notes; each is named with its `gh` detail and the per-file outcome it leaves.
- **Clone identity is one shared verification for `pull`, `push` and `release`.** It proves `demos/` is its work tree's own root, shallow, with a resolvable `HEAD` and an origin for the resolved repository — reading the expanded `remote get-url` origin first (an `insteadOf` alias to the resolved repository counts, one to a different repository does not) and falling back to the configured origin when the expansion is not a GitHub repository. `pull` additionally refuses uncommitted files and unpushed commits and fetches the branch its upstream names rather than a hard-coded `master`.
- **Renaming a release asset prefers the numeric id in its `apiUrl`.** The id is parsed from the trailing `/assets/<digits>` of the listed `apiUrl`; a listing with no usable `apiUrl` suffix falls back to the id the listing reports.
- **Playwright's version is checked before anything is generated.** `pull` reads the version of the client named by `JANISSARY_PLAYWRIGHT` from the nearest `package.json` walking up from the client entry and stops below 1.64, telling the user to update Janissary and restart; a nearest manifest that cannot be parsed or holds no usable version stops with the can't-read remedy even if a manifest further up is valid.

## Preserved behavior

None selected. The user was offered the existing behaviors near this change and chose to add no safeguards.

## Assumptions

1. A sandboxed workspace can't read the main checkout's `.janissary/config.json`: reading `$root/.janissary/config.json` from a workspaced tab answers "Operation not permitted", and `ai/guidelines/shortcuts.md` says "only `$janissary/ai/` and `$janissary/scripts/` are readable".
2. Every spawned process gets its path variables from one function: `src/sandbox/environment.ts:146` `withJanissaryHome`.
3. The remote server loads the config of its own root: `src/remote/serve-root-settle.ts:79` `const config = loadConfig(root)`.
4. An optional hand-edited key already exists to copy: `src/config-decode.ts:126` `const mcpPort = portValue(record.mcpPort)`.
5. A second browser connection is a different browser, so one driver holds one connection for the whole take: `scripts/e2e/session.mjs:4` "`chromium.connect()` is its own session with its own browser".
6. The app exits about a second after its last client disconnects: `ai/guidelines/sandbox-e2e-browser.md:60` "exits normally with `exit(0)` about one second after losing its last client".
7. The `tts` tool writes to a workspace path the caller names: `src/mcp/tts-tool.ts:55` "A workspace-relative file path ending in the format's extension".
8. The default model is one constant: `src/tts/providers/elevenlabs.ts:7` `ELEVENLABS_DEFAULT_MODEL`.
9. The default voice is one constant: `src/tts/providers/elevenlabs.ts:9` `ELEVENLABS_DEFAULT_VOICE_ID`.
10. The stop task removes the scratch root it is given, so the build's output must live outside it: `ai/tasks/workspace/stop-application.md:3` "clear the scratch state it used".
11. A workspace clone's `origin` is the project's GitHub repository: `scripts/pr-resolve-remote.sh:5` `GH_URL=$(git remote get-url origin)`.
12. Before the first run, a person creates `thirtysixthspan/janissary-demos` with one commit and immutable releases off, and gives the project's GitHub token read and write access to its contents. The user has done this for Janissary, and a clone, a dry-run push, and creating, replacing and deleting a release all succeeded with this workspace's token when the plan was written.

## Existing functionality

1. `scripts/e2e/session.mjs:91` `openSession` connects to the attached browser with one retry, opens the page and waits for the app.
2. `scripts/e2e/session.mjs:44` `readAppUrl` reads the app's address from its log without exposing the token.
3. `scripts/e2e/session.mjs:29` `attachedBrowserFromEnv` refuses clearly when no browser is attached.
4. `scripts/e2e/inspect.mjs:59` `runCommand` types a command into the command bar.
5. `scripts/e2e-driver.mjs:74` shows how a driver module is loaded and run inside one session.
6. `scripts/pr-resolve-remote.sh:6` `OWNER_REPO` is the pattern for reading an owner and name from `origin`.
7. `src/plugins/video/snapshot-ffmpeg.ts:10` `extractFrame` is the pattern for calling ffmpeg with an argument array.
8. `ai/tasks/take-documentation-screenshots.md` is the pattern for an unattended task that drives the attached browser, and for its closing report.
9. `scripts/git-fixture.mjs:39` `createRepo` makes scratch git repositories for script tests.
10. `src/workspace/index.ts:200` `credential.helper` shows how a clone's inherited helpers are cleared and `gh` is set.
11. `scripts/docs-screenshots/fixtures/` has a small `sample.png` and `sample.pdf` that can be copied into the first demo's `data/`.

## Implementation steps

Playwright 1.66.1 already landed in a separate upgrade at this work's base, so no step here changes a dependency version; its runtime floor is enforced by `pull` instead. Every step ends with `$janissary/scripts/run.mjs check-diff` as its build command and leaves it green. While a step edits files under `scripts/`, run the edited copies through `./scripts/run.mjs`.

1. **Add the setting.** In `src/config.ts`, `Config` gains an optional `demos` value holding `repository`. `src/config-decode.ts` decodes it beside `portValue`, and it stays out of `DEFAULT_CONFIG` and `BACKFILLED_KEYS`. `withJanissaryHome` in `src/sandbox/environment.ts` sets or removes `JANISSARY_DEMOS_REPOSITORY` from `getConfig()`. Add the setting to `product/specs/application-config.md` and the variable to `product/specs/sandbox.md` beside the paragraph on `root` and `workspace`.
2. **Read and check a script.** Add `scripts/demo-video/script.mjs`, a pure parser that returns the ordered passages, their clips and inner holds, the voice and model, the links, and a list of problems with line numbers. Add `scripts/demo-video/files.mjs` for the link and executable-file checks. Add the entry point `scripts/demo-video.mjs` with `check <name>`.
3. **Fetch and push the demo repository.** Add `scripts/demo-video/repository.mjs` and the subcommands `pull` and `push <name>`. `pull` works out the demo repository, checks `ffmpeg`, `ffprobe`, the attached browser, the Playwright version and read and write access, then clones or updates `demos/`, refusing uncommitted files and unpushed commits. The refusal compares `HEAD` with the clone's own remote-tracking branch before fetching, and only a clean clone is moved to the latest commit. `push` copies the waiting captions and the waiting clips the current script uses into `demos/<name>/`, commits only those with a Conventional Commits message, pushes, and does nothing when nothing changed. If a push fails, it returns `demos/` to the commit it started from. The files are still in `temp/`. Add `demos/` to `.gitignore` and to the ignores in `eslint.config.mjs`.
4. **Plan narration.** Add `scripts/demo-video/narration.mjs` and `narration <name>`. A clip's file name is the first 16 hex digits of a SHA-256 over its text, voice and model, committed as `demos/<name>/narration/<hash>.mp3`. A clip counts as present in either that directory or `temp/demos/<name>/narration/`. The output lists the missing clips and counts the reused ones.
5. **Record.** Extend `openSession` in `scripts/e2e/session.mjs` with optional context options and an optional readiness wait, leaving the defaults as they are. Add `scripts/demo-video/timeline.mjs`, which owns `say`, `hold`, the order check and the clip start times against an injected clock, and `scripts/demo-video/recorder.mjs`, which sets the mobile viewport, starts `showActions` with its label hidden, and writes frames. `record <name>` writes `temp/demos/<name>/take.json` with the start, the end, the clip offsets and the frame times. It stops the screencast before closing the page, and it writes what it has when the driver throws.
6. **Assemble.** Add `scripts/demo-video/captions.mjs` for the sentence split and WebVTT text, and `scripts/demo-video/assemble.mjs` for the frame repeat, the audio filter, the ffmpeg call and the output check. `assemble <name>` writes `<name>.mp4` and `captions.vtt` in `temp/demos/<name>/`.
7. **Release.** Add `scripts/demo-video/release.mjs` and `release <name>`. It creates the release if it's missing, replaces both files by the swap above through `gh`, then sets the notes to the demo repository commit and prints the release URL.
8. **Teach the start task to seed.** In `ai/tasks/workspace/start-application.md`, the invocation paragraph gains the optional work directory name and seed instructions as separately named inputs beside the scratch root, and Step 2 applies them after creating the directories and before the scratch commit. The text says that with neither given, the step is unchanged, each input works alone, and a name that is not a single directory name (empty, `.`, `..`, absolute, or containing `/`) is reported in Step 0 and stops the run before anything is created, seeded or started.
9. **Write the task and the spec.** Add `ai/tasks/documentation/record-demo-from-script.md` and `product/specs/demo-videos.md`. The spec owns the script format, the setting and its default, the token's access, the build order, the picture, the release and every refusal message. In `AGENTS.md`, the project structure gains an entry for `demos/`.
10. **Write the first demo.** In `demos/`, add `open-files-in-tabs/script.md` with its seed files under `open-files-in-tabs/data/`, commit and push it to the demo repository, and build it with the task. This step changes nothing in the Janissary repository except two minimal fixes the live build exposed, expanded into it: `record` closes the client browser connection after the session (its failure ignored), because closing the page and context alone left the websocket holding the event loop and `record` never exited; and `release` renames assets by the numeric id parsed from each asset's `apiUrl`, because the REST rename endpoint rejects the listing's GraphQL node id.

The task runs in this order, and a failure at any point goes straight to stopping the app, if it was started, and the report:

1. Prepare the workspace, confirm the `tts` tool is available, and run `pull`.
2. Stop and list the demos if the name is missing or unknown, then clear `temp/demos/<name>/` except its `narration/` and run `check`.
3. Run `narration`, make one `tts` call per missing clip, run `narration` again, and `push`.
4. Read the whole script, then the project's own code or pages for the controls it names, and write the driver.
5. Start the app through `ai/tasks/workspace/start-application.md` with the scratch root `./temp/demo-app/` and the script's seed instructions. A project whose own copy of that task can't take seed instructions stops the build when the script has any.
6. Run `record` once.
7. Stop the app through `ai/tasks/workspace/stop-application.md`.
8. Run `assemble`, `push` the captions, and `release`.
9. Report.

## UI design

1. **The script file.** This is what an author writes. The spec shows this example:

   ```markdown
   # Open files in tabs

   ## Setup

   Seed the project with [notes.md](data/notes.md) and [map.png](data/map.png).

   Voice: George

   ## Demo

   Open the file navigator.

   [hold 1s]

   > The file navigator shows every file in your project. [hold 1s] Click one to open it.

   Click `notes.md`.
   ```

2. **The picture.** The app fills the frame at twice its normal size, with no browser window around it. Playwright's pointer moves between actions and stays visible, each click leaves its mark, and no label is drawn. Captions are off until the viewer turns them on.
3. **Command output.** Each subcommand prints short plain lines and exits non-zero with one line naming the problem. Script problems are listed one per line as `script.md:<line>: <problem>`, the passageless line included; usage lines naming a subcommand go to stderr with nothing on stdout. A successful `pull` prints its cloned/updated/current line followed by the `Demos:` line, and a successful `record` prints its address-form, frame-count and take-length lines. No output shows the app's token or the GitHub token. The access and default messages are:

   ```text
   Can't read and write thirtysixthspan/janissary-demos. Create it if it doesn't exist, and give the project's GitHub token read and write access to its contents.
   No demo repository is set, and this project's origin isn't on GitHub. Add "demos": { "repository": "owner/name" } to .janissary/config.json and restart Janissary.
   ```

4. **The task's report.** It matches the block in `ai/tasks/take-documentation-screenshots.md`:

   ```text
   Demo:         <name as given, or none when no name was given>
   App version:  <branch@short-sha from the start task's Tested line, or none when the build stopped before an app was started>
   Narration:    <n> clips made, <m> reused
   Video:        <duration> — <stable release URL printed by release>, or none on a stopped build
   Files:        temp/demos/<name>/, or none until the clearing step of order step 2 has run
   Teardown:     complete | incomplete — <reason> (from the stop task), or complete — not started when the build stopped before the start task was invoked
   Status:       released | stopped at <step>: <reason>
   ```

   The Narration counts are the first `narration` run's missing and reused totals (zero before it runs; the confirming second run changes neither). A stopped build's `Video` reads `none`, and a missing or unknown name adds the retained `pull` listing of demos to the Status reason.

## Tests

Script tests are `*.test.mjs` files beside their code and run in the vitest `server` project. Tests that need git use `scripts/git-fixture.mjs` with a local bare repository, and tests of `gh` and `ffmpeg` calls replace only the process call.

- `src/config.test.ts`: a valid setting is read; a missing, malformed or non-string one is absent; a fresh config and the backfill don't write it (1, 2); the valid character and length boundaries each read through `loadConfig` — a dot in the owner, an underscore in the owner, a hyphen or uppercase letter in the name, and each one-character side (59).
- `src/sandbox/environment.test.ts`: the variable is set from a valid setting, and an inherited value is removed without one (1, 2).
- `src/sandbox/browser/spawn.test.ts`: the dedicated browser receives no variable with a valid setting and an ambient value loaded, pinned on a confined host (`sandbox-exec` asserted) as well as the unconfined host case (87). `src/project/init.test.ts`: `scaffoldProject` carries `JANISSARY_DEMOS_REPOSITORY = "include"` into a new project's and a refreshed project's Codex configuration (87).
- `scripts/demo-video/script.test.mjs`: passages and direction in order, quote marks inside a code fence, flattened markup, `Voice` and `Model` lines, holds at the start, end and middle, a zero or malformed hold, and an unmarked line under a passage (11, 12, 15, 16, 18, 19); one leading byte-order mark stripped and a second or later mark left as content (50); fence closing at a shorter or info-tagged line staying open, a longer or trailing-whitespace run closing, and a second fence keeping its own longer length (51); equal-run code-span closing with an inner backtick literal and an unclosed backtick literal while later holds and links are still read (52); emphasis, code, escapes and nested or code-spanned brackets inside link text flattened with the destination still collected (52); balanced-parenthesis destinations collected whole and escaped punctuation resolved in bare and angle destinations (53); a quote marker with no following space, and the three-leading-space boundary it keeps (54); and the Setup span closed by a heading above its level, a labelled line after it reported outside Setup (55).
- `scripts/demo-video/files.test.mjs`: a missing link, one that leaves the directory by `..` or by a symbolic link, a web link, and an executable file inside and outside `data/` (13, 14); and an executable under a nested `data` directory reported at its demo-relative path while the top-level `data` exemption holds at any depth below it (56).
- `scripts/demo-video/repository.test.mjs`: the set repository wins over the default, the default from an HTTPS and an SSH origin, an origin off GitHub, first clone, update, an uncommitted file, an unpushed commit, a foreign `demos/` left untouched, no read access, no write access, an old Playwright, a missing tool, listing demos, a demo name holding a path, a push that commits only the demo's own output, and a failed push that leaves `demos/` clean and the clips in `temp/` (2, 5, 7–10, 22, 25, 38); a dot-only owner rejected from setting and origin while a dotted owner resolves, an unsuffixed origin deriving from the intact name, and invalid owner/name characters giving no default (58); the Playwright version read by walking up to the nearest manifest and the can't-read remedy for an unparsable, version-less or non-version nearest manifest (60); the dry-run write push recorded with `--dry-run` against the canonical URL on both clone paths, executing against a bare remote whose refs are unchanged (61); an SSH-origin clone updating past the canonical write check with its origin rewritten only after access passes, and left untouched with its SSH origin when it fails (62); clone identity for push and release as for pull, including an `insteadOf` alias expanding to the resolved repository accepted and one expanding elsewhere refused (63); a `main`-default remote fetched and reported current on its upstream branch (64); the containing ignore for a root below the worktree root and an exclude file without a trailing newline (65); and push staging, staged-check and commit failures each restoring the clone clean with nothing pushed, and a failed push preserving an overwritten committed clip (66).
- `scripts/demo-video/narration.test.mjs`: an unchanged passage is reused, and changing the text, voice or model each makes one new clip, and a clip waiting in `temp/` counts as present (20, 21); both `Voice:` and `Model:` set together planning and printing under the joint hash (55); an extra argument rejected with the usage line on stderr and nothing listed (57); and the entry catches for a throwing planner and a throwing push printing the thrown message to stdout with exit 1 (67).
- `scripts/demo-video/timeline.test.mjs`: `say` waits for the previous narration, inner holds space the clips, time zero is the first call, the end is the later of the last clip and the last action, and a skipped, repeated or reordered passage fails (15–17, 23); speaking the expected number past the last passage on a multi-passage take fails named and out of range with the snapshot unchanged and `finish` still succeeding (68); invalid preceding and trailing holds failing at construction naming the hold (69); and `snapshot()` before, during and after a failed finish (76).
- `scripts/demo-video/recorder.test.mjs`: with a fake Playwright client, the context is 2560×1600 and mobile, the label is hidden, frames and times are written, the screencast stops before the page closes, a driver error still leaves the take on disk, and an address off this machine is refused (26, 27, 29, 33–35); a leading-hyphen name and `--` reaching shared loading, and the one-line entry success lines with the take-path suffix after the screencast (71, 72); a frame-write failure captured with no later frame written and the driver error keeping precedence (73); a screencast-stop failure alone and after a driver failure, and a rejecting browser close ignored on both outcomes (74); and multi-line, multi-space error text collapsed in `take.json` and in the printed line (75).
- `scripts/demo-video/captions.test.mjs`: one caption per sentence, times shared by length, a passage split by a hold, and a passage with no end punctuation (36); punctuation followed by a non-space not splitting, an abbreviation's internal periods not splitting while the period after it does, fractional boundaries rounding to the nearest millisecond, and minute and hour fields printing past a minute and an hour (82).
- `scripts/demo-video/assemble.test.mjs`: frames repeat until the next one, the first and last frames are held, clip offsets reach the audio filter unscaled, and a missing stream or a length off by more than 100 ms fails while the frames are kept (29, 31, 32, 37); a failed take refused on its `error` field even when count-matching, empty, or start-less (77); the invalid-take shapes — missing, corrupt, non-object, no usable start/end, no frames, a non-basename frame (nothing outside deleted), a timestamp-less frame, a non-numeric clip offset (78); the committed clip and its duration chosen when both files are measurable, the waiting file unprobed, with the waiting fallback kept (79); clip resolution through the narration module's reading, string, object, empty and non-string clips included (80); the self-check stream, codec, audio-tolerance, stream-duration and unprobeable-output failures (81); and the single-clip `2:0` captions map with `amix=inputs=1` (83).
- `scripts/demo-video/release.test.mjs`: a first release, a replacement in the right order, a failed upload that leaves the old files alone, a failed rename that restores the old name, cleared leftovers, and notes naming the commit (39–42); assets renamed by the listed id when `apiUrl` is omitted or ends non-numerically (84); the `gh` failures for create, leftover and aside deletes, notes edit, post-upload listing and rollback rename, each naming its stage with notes unchanged (85); and release refusing a plain, wrong-origin or full `demos/` before any `gh` call (63).
- `scripts/demo-video.test.mjs`: through the runner, the shared preamble's identical lines for `check`, `narration` and `push`; unreadable-script lines for a missing, non-regular (directory, FIFO, link to either) and unreadable script, with a link to a regular file read through (48); the passageless line after parser problems and before file problems (49); the demo-name boundaries — digit, hyphen and one-character names accepted, underscore, dot and empty names unknown (57); successful pull lines for cloned, updated and current with their `Demos:` line (67); and record's hyphen-led name, `--` separator, success lines and take suffix through the runner (71, 72).
- `scripts/e2e/session.test.mjs`: with a fake client, a session opened with no options uses a 1280×800 window (45); merged context options winning over the viewport parameter, selector and load readiness waits, and invalid `ready` forms — both or neither target, an unknown load state, a non-positive timeout, and an empty or non-string selector — failing before connecting (70).

The task files under `ai/` are checked by reading them, as [Testing practices](../../../ai/guidelines/testing-practices.md) requires.

## Out of scope

- YouTube delivery and showing videos in documentation pages, which start from the release later.
- Review before release.
- Keeping earlier videos. A poor video can replace a good one before anyone sees it.
- Building in CI.
- Demos that need a live AI agent.
- Recording command-line or terminal projects, or any app that isn't served on the local machine.
- More than one recording at a time in a tab, because its connections share one browser.
- Hosting the demo repository anywhere but GitHub, and creating it automatically.
- Extras the user was offered and left out: the Janissary version or the voiceover in the release notes, a rehearsal mode, and removing narration no script uses.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. In a harness tab launched with `-b` on the updated Janissary, with no `demos` setting, run `execute ai/tasks/documentation/record-demo-from-script.md open-files-in-tabs`. Expect `Status: released` with a URL in `thirtysixthspan/janissary-demos`. Watch the released MP4: terminal text is sharp, the pointer lands on each control, no label appears, a menu opens where it was clicked, captions can be switched on, and each action follows the words that announce it. A click that lands clearly early or late against its narration is a failure.
3. Run it again without changing the script. Expect no clips made, no new narration commit, and the same video URL serving the new file.
4. Add an uncommitted file under `demos/open-files-in-tabs/` and run it again. Expect it to stop before generating anything and to name the file.
5. Run the task with no name. Expect it to stop and list `open-files-in-tabs`.
6. Set `demos.repository` to a repository the token can't write to, restart, and run it. Expect it to stop at the start and name that repository.
7. Read `ai/tasks/workspace/start-application.md` as a caller that passes no seed. Every step should read as it did before.
