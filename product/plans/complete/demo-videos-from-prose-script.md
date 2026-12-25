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

## Design decisions

### Setup and configuration

- **Playwright is upgraded to 1.66.1 or later first, as a separate change through `ai/tasks/hygiene/update-package.md`.** Version 1.64 added styling for `showActions`, and keeps the pointer visible between actions. The recorder hides the label by styling the title `display: none`, and it must give the click point a style, because 1.66.1 draws no click mark without one. The installed 1.61.1 always draws the label. Version 1.65 can drop screencast frames. The attached browser comes from the running installation, so the user must also update that, install the matching Chromium and restart. Sources: https://playwright.dev/docs/release-notes, https://unpkg.com/playwright-core@1.64.1/lib/tools/skills/playwright-cli/references/video-recording.md, https://github.com/testdino-hq/playwright-skill/blob/main/playwright-cli/screenshots-and-media.md, https://github.com/zoonk/zoonk/issues/3815, https://qapick.com/news/playwright-1-66-release.
- **The setting reaches a tab as `JANISSARY_DEMOS_REPOSITORY`.** A sandboxed workspace can't read `config.json` in the main checkout (assumption 1). `withJanissaryHome` already gives every spawned process its path variables, so it adds this one when the setting is valid. When it isn't, the variable is removed, so a value inherited from another session never applies. A changed setting takes effect for tabs opened after the next launch, as `mcpPort` does.
- **The script works out the default from `origin`.** With the variable unset, `pull` takes the owner and name from the workspace clone's `origin` and adds `-demos`. An `origin` that isn't on GitHub gives no default and stops the run.
- **The setting is absent until a user adds it.** It is left out of a fresh config and out of the backfill, like `mcpPort`. A value that isn't one owner and one name separated by a slash, each made of letters, digits, `.`, `_` or `-`, counts as absent.
- **A remote tab uses the remote host's own setting.** The remote server loads the config of its own project root and spawns with it, so no protocol change is needed.
- **`demos/` is kept out of git and lint.** It joins `temp/` in `.gitignore` and in the `ignores` list of `eslint.config.mjs`, because `eslint .` scans the root and would lint seeded source files. In a project that doesn't ignore `demos/`, `pull` adds the line to that clone's `.git/info/exclude`, which changes no tracked file. A `demos/` that exists but isn't a clone of the demo repository stops the run and is left alone.

### The script code

- **One entry point, `scripts/demo-video.mjs`, with helpers in `scripts/demo-video/`.** Its subcommands are `pull`, `check`, `narration`, `push`, `record`, `assemble` and `release`. The feature text's `assets pull` and `assets push` become `pull` and `push`, because the whole demo now lives in that repository, and `release` is a subcommand so its swap order can be tested.
- **The shipped scripts use only Node built-ins.** Other projects run them as `$janissary/scripts/run.mjs demo-video`, and a sandboxed workspace can't read the installation's `node_modules`. The parser is therefore a small line-based one and not `marked`.
- **The agent speaks and the script plans.** `tts` is an MCP tool a Node script can't call. `narration` prints each missing clip's text, voice, model and output path, the agent makes one `tts` call per clip, and a second `narration` run confirms every clip is there and has a measurable length.
- **Generated files wait in `temp/` until `push` commits them.** `tts` writes clips to `temp/demos/<name>/narration/`, and `assemble` writes captions to `temp/demos/<name>/captions.vtt`. `push` copies them into `demos/` and commits in one go, so a run that dies in between never leaves `demos/` with uncommitted files that would block the next run. Starting a new build clears `temp/demos/<name>/` but keeps its `narration/`, so clips already paid for are pushed and reused.
- **Every `tts` call names its voice and model.** The shared default is a constant in the script code holding today's Janissary default voice ID and model, so a later change to the application's defaults can't mix voices or make a file name wrong.

### Reading the script

- **A demo name is lowercase letters, digits and hyphens.** It becomes a directory, a release tag and a file name. Anything else, including a path, is treated as an unknown demo.
- **A passage is a run of consecutive lines starting with `>`.** Quote marks inside a fenced code block are direction. Emphasis, code marks and links are flattened to their plain text before hashing, speaking and captioning.
- **An unmarked line directly under a passage fails the check.** Markdown reads such a line as part of the quote, so a direction typed there would look like voiceover to a reader and like direction to the parser. Sources: https://spec.commonmark.org/0.31.2/, https://docs.rs/crate/markdown/latest/source/src/construct/block_quote.rs.
- **`[hold <number>s]` takes a whole or decimal number of seconds above zero.** Any other text starting with `[hold` fails the check. A hold always begins once the current narration and the actions before it have finished.
- **Links to web addresses are ignored by the check.** Every other link is resolved through symbolic links and must name an existing file inside the demo's directory.
- **An executable script is a file outside `data/` with its executable bit set or starting with `#!`.**

### Recording

- **`record` keeps frames, not Playwright's own video file.** It uses `page.screencast.start` with `onFrame` at quality 90, writes each JPEG and its timestamp under `temp/demos/<name>/`, and leaves encoding until after the take. Playwright fixes its own recorder at 1 Mbit/s VP8, which blurs terminal text for good. Frame timestamps and `Date.now()` are both epoch milliseconds on one host, which gives a known time zero. Measured on the real app at 2560×1600, frames arrived about 48 times a second and at most 60 ms late. Sources: https://playwright.dev/docs/api/class-screencast, https://dev.to/mutsuntsai/replacing-playwrights-hardcoded-vp8-encoder-a-deep-dive-into-pagescreencast-43ee, https://cdn.jsdelivr.net/npm/puppeteer-core@25.1.0/src/node/ScreenRecorder.ts, https://github.com/panyam/agni/issues/1558.
- **Double size comes from a mobile viewport, not page zoom.** The recording context is 2560×1600 with `isMobile` set, and the page's viewport meta tag is set to `width=1280`, or added if the page has none. The driver starts only after the page reports a width of 1280. The picture is the 2× view the feature text asks for. Measured on the real app, CSS zoom on the root element drew Playwright's pointer and the app's right-click menus at twice their true position, and `deviceScaleFactor` gave only 1280×800 frames. With the mobile viewport, text was sharp and the pointer, menus and clicks were all in place, so the feature text's 1920×1200 fallback isn't needed.
- **Time zero is the first `say` or `hold`.** Direction before it runs before the video starts, so an author can set the scene off camera. The picture at time zero is the last frame at or before it, because Chromium sends no frames while the page is still.
- **`say(<passage>)` takes the passage's number, counted from 1.** It returns once the previous narration has ended and records the start of each of the passage's clips, with any inner hold as the gap between them. Nothing is played during the take. `hold(<seconds>)` does the same wait and then holds.
- **A take must speak every passage once, in order.** A driver that skips, repeats or reorders one fails `record`.
- **The driver is a throwaway module at `temp/demos/<name>/driver.mjs`.** Its default export receives the page, `say`, `hold` and, for a Janissary app, the helpers from `scripts/e2e/inspect.mjs`.
- **The app's address comes from one of two options.** `record --log <server log>` is the Janissary case: it reads the address as `e2e-driver` does, waits for the tab strip and adds the Janissary helpers. `record --url <address>` is for any other app and waits for the page's load event. The address must be on `127.0.0.1` or `localhost`.

### Assembly and release

- **The encoder runs once at 30 frames a second.** Each frame is repeated until the next one's time, and the last is held to the end of the take. The video is `libx264` at constant quality 18 with `yuv420p` and `+faststart`, and the audio is AAC.
- **Clips are placed with `adelay` and mixed with `amix` at `normalize=0`.** The mix is padded to the length of the picture. With scaling on, a clip's volume depends on how many others are still pending: in a two-clip test on the local ffmpeg, the first came out 6 dB quieter. Sources: https://ayosec.github.io/ffmpeg-filters-docs/7.1/Filters/Audio/amix.html, https://ayosec.github.io/ffmpeg-filters-docs/7.1/Filters/Audio/adelay.html, https://www.ffmpeg-micro.com/blog/your-ai-dubbing-workflow-isn-t-broken-the-dub-just-runs-long, https://ffmpeg.org/pipermail/ffmpeg-trac/2021-April/058275.html.
- **`assemble` checks its own output.** It fails unless `ffprobe` finds one H.264 stream of 2560×1600, one AAC stream and one caption track, with the picture and sound lengths within 100 ms of each other and of the take. Frame files are deleted only after that passes.
- **A released file is replaced by upload, check and rename.** Each file is uploaded under a temporary asset name and its digest, which GitHub reports, is checked. The old asset is then renamed aside, the new one takes its name, and the old one is deleted. If the second rename fails, the old asset gets its name back. Leftover temporary assets are cleared at the start of the step. GitHub has no single-step replace and refuses to rename an asset onto a taken name, so the URL fails for about one call. The whole order was tried on a temporary release in the demo repository: the URL stayed the same and served the new bytes. Sources: https://cli.github.com/manual/gh_release_upload, https://docs.github.com/en/rest/releases/assets, https://github.com/jamesc/beamtalk/pull/6992, https://github.com/r-observatory/bioc-code-metrics/pull/23, https://github.com/Calegix-net/mumble-video/pull/31, https://github.com/maxkomen-macro/macro-regime-radar/pull/90.
- **The clone signs in the way workspace clones do.** `pull` clears inherited credential helpers for `demos/` and sets `!gh auth git-credential`, as `src/workspace/index.ts` does for a workspace. Without it, a push from a sandboxed tab fails with "could not read Username".
- **Write access is tested with a dry-run push.** It makes GitHub check the token's write permission without changing anything.
- **Playwright's version is checked before anything is generated.** `pull` reads the version of the client named by `JANISSARY_PLAYWRIGHT` and stops below 1.64, telling the user to update Janissary and restart.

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

The Playwright upgrade is a prerequisite and lands before step 1. The declared range, `^1.50.0` in `package.json`, already allows it. Every step ends with `$janissary/scripts/run.mjs check-diff` as its build command and leaves it green. While a step edits files under `scripts/`, run the edited copies through `./scripts/run.mjs`.

1. **Add the setting.** In `src/config.ts`, `Config` gains an optional `demos` value holding `repository`. `src/config-decode.ts` decodes it beside `portValue`, and it stays out of `DEFAULT_CONFIG` and `BACKFILLED_KEYS`. `withJanissaryHome` in `src/sandbox/environment.ts` sets or removes `JANISSARY_DEMOS_REPOSITORY` from `getConfig()`. Add the setting to `product/specs/application-config.md` and the variable to `product/specs/sandbox.md` beside the paragraph on `root` and `workspace`.
2. **Read and check a script.** Add `scripts/demo-video/script.mjs`, a pure parser that returns the ordered passages, their clips and inner holds, the voice and model, the links, and a list of problems with line numbers. Add `scripts/demo-video/files.mjs` for the link and executable-file checks. Add the entry point `scripts/demo-video.mjs` with `check <name>`.
3. **Fetch and push the demo repository.** Add `scripts/demo-video/repository.mjs` and the subcommands `pull` and `push <name>`. `pull` works out the demo repository, checks `ffmpeg`, `ffprobe`, the attached browser, the Playwright version and read and write access, then clones or updates `demos/`, refusing uncommitted files and unpushed commits. The refusal compares `HEAD` with the clone's own remote-tracking branch before fetching, and only a clean clone is moved to the latest commit. `push` copies the waiting captions and the waiting clips the current script uses into `demos/<name>/`, commits only those with a Conventional Commits message, pushes, and does nothing when nothing changed. If a push fails, it returns `demos/` to the commit it started from. The files are still in `temp/`. Add `demos/` to `.gitignore` and to the ignores in `eslint.config.mjs`.
4. **Plan narration.** Add `scripts/demo-video/narration.mjs` and `narration <name>`. A clip's file name is the first 16 hex digits of a SHA-256 over its text, voice and model, committed as `demos/<name>/narration/<hash>.mp3`. A clip counts as present in either that directory or `temp/demos/<name>/narration/`. The output lists the missing clips and counts the reused ones.
5. **Record.** Extend `openSession` in `scripts/e2e/session.mjs` with optional context options and an optional readiness wait, leaving the defaults as they are. Add `scripts/demo-video/timeline.mjs`, which owns `say`, `hold`, the order check and the clip start times against an injected clock, and `scripts/demo-video/recorder.mjs`, which sets the mobile viewport, starts `showActions` with its label hidden, and writes frames. `record <name>` writes `temp/demos/<name>/take.json` with the start, the end, the clip offsets and the frame times. It stops the screencast before closing the page, and it writes what it has when the driver throws.
6. **Assemble.** Add `scripts/demo-video/captions.mjs` for the sentence split and WebVTT text, and `scripts/demo-video/assemble.mjs` for the frame repeat, the audio filter, the ffmpeg call and the output check. `assemble <name>` writes `<name>.mp4` and `captions.vtt` in `temp/demos/<name>/`.
7. **Release.** Add `scripts/demo-video/release.mjs` and `release <name>`. It creates the release if it's missing, replaces both files by the swap above through `gh`, then sets the notes to the demo repository commit and prints the release URL.
8. **Teach the start task to seed.** In `ai/tasks/workspace/start-application.md`, the invocation paragraph gains the optional work directory name and seed instructions, and Step 2 applies them after creating the directories and before the scratch commit. The text says that with neither given, the step is unchanged.
9. **Write the task and the spec.** Add `ai/tasks/documentation/record-demo-from-script.md` and `product/specs/demo-videos.md`. The spec owns the script format, the setting and its default, the token's access, the build order, the picture, the release and every refusal message. In `AGENTS.md`, the project structure gains an entry for `demos/`.
10. **Write the first demo.** In `demos/`, add `open-files-in-tabs/script.md` with its seed files under `open-files-in-tabs/data/`, commit and push it to the demo repository, and build it with the task. This step changes nothing in the Janissary repository.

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
3. **Command output.** Each subcommand prints short plain lines and exits non-zero with one line naming the problem. Script problems are listed one per line as `script.md:<line>: <problem>`. No output shows the app's token or the GitHub token. The access and default messages are:

   ```text
   Can't read and write thirtysixthspan/janissary-demos. Create it if it doesn't exist, and give the project's GitHub token read and write access to its contents.
   No demo repository is set, and this project's origin isn't on GitHub. Add "demos": { "repository": "owner/name" } to .janissary/config.json and restart Janissary.
   ```

4. **The task's report.** It matches the block in `ai/tasks/take-documentation-screenshots.md`:

   ```text
   Demo:         open-files-in-tabs
   App version:  master@47dc642e
   Narration:    2 clips made, 5 reused
   Video:        0:46 — https://github.com/thirtysixthspan/janissary-demos/releases/tag/open-files-in-tabs
   Files:        temp/demos/open-files-in-tabs/
   Teardown:     complete
   Status:       released
   ```

   A stopped build reads `Status: stopped at <step>: <reason>`, and `Video` reads `none`. An unknown name adds the list of demos to the reason.

## Tests

Script tests are `*.test.mjs` files beside their code and run in the vitest `server` project. Tests that need git use `scripts/git-fixture.mjs` with a local bare repository, and tests of `gh` and `ffmpeg` calls replace only the process call.

- `src/config.test.ts`: a valid setting is read; a missing, malformed or non-string one is absent; a fresh config and the backfill don't write it (1, 2).
- `src/sandbox/environment.test.ts`: the variable is set from a valid setting, and an inherited value is removed without one (1, 2).
- `scripts/demo-video/script.test.mjs`: passages and direction in order, quote marks inside a code fence, flattened markup, `Voice` and `Model` lines, holds at the start, end and middle, a zero or malformed hold, and an unmarked line under a passage (11, 12, 15, 16, 18, 19).
- `scripts/demo-video/files.test.mjs`: a missing link, one that leaves the directory by `..` or by a symbolic link, a web link, and an executable file inside and outside `data/` (13, 14).
- `scripts/demo-video/repository.test.mjs`: the set repository wins over the default, the default from an HTTPS and an SSH origin, an origin off GitHub, first clone, update, an uncommitted file, an unpushed commit, a foreign `demos/` left untouched, no read access, no write access, an old Playwright, a missing tool, listing demos, a demo name holding a path, a push that commits only the demo's own output, and a failed push that leaves `demos/` clean and the clips in `temp/` (2, 5, 7–10, 22, 25, 38).
- `scripts/demo-video/narration.test.mjs`: an unchanged passage is reused, and changing the text, voice or model each makes one new clip, and a clip waiting in `temp/` counts as present (20, 21).
- `scripts/demo-video/timeline.test.mjs`: `say` waits for the previous narration, inner holds space the clips, time zero is the first call, the end is the later of the last clip and the last action, and a skipped, repeated or reordered passage fails (15–17, 23).
- `scripts/demo-video/recorder.test.mjs`: with a fake Playwright client, the context is 2560×1600 and mobile, the label is hidden, frames and times are written, the screencast stops before the page closes, a driver error still leaves the take on disk, and an address off this machine is refused (26, 27, 29, 33–35).
- `scripts/demo-video/captions.test.mjs`: one caption per sentence, times shared by length, a passage split by a hold, and a passage with no end punctuation (36).
- `scripts/demo-video/assemble.test.mjs`: frames repeat until the next one, the first and last frames are held, clip offsets reach the audio filter unscaled, and a missing stream or a length off by more than 100 ms fails while the frames are kept (29, 31, 32, 37).
- `scripts/demo-video/release.test.mjs`: a first release, a replacement in the right order, a failed upload that leaves the old files alone, a failed rename that restores the old name, cleared leftovers, and notes naming the commit (39–42).
- `scripts/e2e/session.test.mjs`: with a fake client, a session opened with no options uses a 1280×800 window (45).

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
