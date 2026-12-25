# Build and verify the first demo, open-files-in-tabs, in the demo repository only

**Complexity: 1/10** — no Janissary production lines by design (all deliverables in the demo repository), 3 requirements and 6 live verification checks (p=3.27)

Source plan: `./product/plans/complete/demo-videos-from-prose-script.md`. This is subplan 12 of 12; it depends on `demo-videos-from-prose-script-11-build-task-spec.md` and through it on every earlier subplan. This step changes nothing in the Janissary repository: its deliverables live in the `demos/` clone of `thirtysixthspan/janissary-demos` and on that repository's `<name>` release.

## Goal

Prove the whole path end to end with one real demo, `open-files-in-tabs`, built by the unattended task of subplan 11 against the real Janissary app: a released, captioned, narrated video at a stable URL, with the rerun and refusal behaviours of the source plan's verification all observed once, live.

## Requirements

1. The first demo, `open-files-in-tabs`, runs about 45 seconds, needs no agent login, and uses the file navigator to open a text file in the editor, an image in an image tab and a PDF in the PDF viewer. ("of about 45 seconds with no agent login"; user answer: "about the file navigator including opening a file in a text editor, and image in an image tab and a pdf in the pdf viewer")
2. No demo file is stored in the Janissary repository (shared with subplan 3, which adds `demos/` to `.gitignore` and to the `ignores` list in `eslint.config.mjs`): the script and its seed files exist only under `open-files-in-tabs/` in the demo repository, and this subplan's Janissary-repository file list is empty.
3. The demo is described by `open-files-in-tabs/script.md` with every file it uses inside that directory, seed files under `open-files-in-tabs/data/` (layout shared with subplans 2–5). (user answer: "build files are only located in <name> directories in the janissary-demos repo")

## Design decisions

- In the `demos/` clone, add `open-files-in-tabs/script.md` in subplan 2's format: a `Setup` section linking the three seed files by name (`data/notes.md`, `data/sample.png`, `data/sample.pdf`) and stating the seed instruction the build task passes to the start task — copy those `data/` files into the scratch project's named work directory, which subplan 10's start task applies before the scratch commit so the seeded scratch origin and the app the driver connects to both hold them. The `Setup` section is the only place the files are named; no seed file is read from the Janissary checkout at build time.
- Direction then opens the file navigator and clicks, in order, `notes.md` (opens in the editor), `sample.png` (opens in an image tab) and `sample.pdf` (opens in the PDF viewer), with voiceover blockquotes interleaved and `[hold …]` pauses where the picture must settle. The driver written by subplan 11's task performs those clicks in the file navigator itself, reading the project's own code for the controls as that task directs; it opens no file by typing a command, and needs no agent login anywhere (source requirement 46; demos needing a live AI agent are out of scope).
- Seed files are copied byte-for-byte under their fixture names: `scripts/docs-screenshots/fixtures/sample.png` to `data/sample.png` and `sample.pdf` to `data/sample.pdf`, plus one small plain-text file written for the demo as `data/notes.md` (a few lines, since it is read on screen in the editor). Files under `data/` are content and are never run, per subplan 2's check, so the binary fixtures need no renaming or conversion.
- Commit and push the authored script and seeds by a direct commit in the `demos/` clone, after `pull` (subplan 3) has ensured the clone and its credential setup exist. Subplan 5's `push` is not the vehicle for these files: it copies only generated narration and captions waiting in `temp/` during a build. There is no choice between the two routes — authored files are committed directly, generated files go through `push`.
- Then build the demo with subplan 11's task in a harness tab launched with `-b` on the updated Janissary (assumption 2) with no `demos` setting, so the `<project repo>-demos` default path is the one exercised. The script's passage lengths aim at about 45 seconds; the observed duration in the closing report is the evidence, not a new mechanism or a tuned constant.
- This subplan's Janissary-repository demo file list is empty by design (source step 10 changes nothing here): no demo file ever becomes tracked here, so its real deliverables are the commit and push in the demo repository, the stable release URL, and the observed live-verification results its steps record. One minimal earlier-code bug fix is expanded into this subplan, reported as such: `recordTake` in `scripts/demo-video/recorder.mjs` closes the client browser connection after closing the session (`session.browser.close()` when present, failures ignored; over the attached-browser endpoint this is a local disconnect and the tab's browser survives), because closing the page and context alone — and `browser.disconnect()` alone, verified live — leaves the Playwright websocket holding the event loop and `demo-video record` never exits after writing `take.json`, observed live on the first record attempts of this step (the process hung until an external timeout killed it, after the take was written). `scripts/demo-video/recorder.test.mjs` pins the browser close after `session.close`. A second such fix: `releaseDemo` in `scripts/demo-video/release.mjs` renames assets by the numeric id parsed from each asset's `apiUrl`, not by the GraphQL node id `gh release view` reports as `id`, which the REST rename endpoint rejects with 404 — observed live on the first release attempt of this step; `scripts/demo-video/release.test.mjs` fakes view assets with node-style ids plus `apiUrl` so the numeric derivation is pinned.

## Preserved behavior

None found

## Assumptions

1. Human precondition, settled before any run (source plan `demo-videos-from-prose-script.md` assumption 12, carried as subplan 3's assumption 2): a person created `thirtysixthspan/janissary-demos` with one commit and immutable releases off, and the project's GitHub token has read and write access to its contents and releases. This subplan never creates that repository or grants that access.
2. The running installation behind the `-b` tab is updated to a build containing subplans 1–11 and restarted, with its matching Chromium installed, because Playwright's client and server must be the same version to connect: `ai/guidelines/sandbox-e2e-browser.md:26` "Playwright's client and server must be the same version to connect at all", with the client named by `JANISSARY_PLAYWRIGHT` at `:20`. An installation left behind stops at `pull` on the Playwright version, before anything is generated.
3. `demos/` is untracked and unlinted by the time this subplan runs, because subplan 3 adds it beside `temp/` in both lists those mechanisms already keep: `.gitignore:3` `temp/` and `eslint.config.mjs:218` `ignores: ['dist/', 'temp/', …]`. Until subplan 3 lands neither list names `demos/`; this subplan depends on all earlier subplans, so the ignore rules are in place before any demo file is written into the clone.
4. `scripts/docs-screenshots/fixtures/` holds `sample.png` (2,477 bytes) and `sample.pdf` (1,031 bytes), verified by listing the directory, small enough to seed the demo and already treated as capture content rather than code at `eslint.config.mjs:210` "docs-screenshots fixtures are capture *content* (files the app opens on screen)" (source Existing functionality 11).

## Existing functionality

1. `scripts/docs-screenshots/fixtures/sample.png` and `sample.pdf` are the seed image and PDF copied byte-for-byte into the demo's `data/` (assumption 4).
2. `ai/tasks/documentation/record-demo-from-script.md`, added by `demo-videos-from-prose-script-11-build-task-spec.md`, is the task used to build the demo; through subplan 7's `--log` driver contract the driver it writes receives the helpers at `scripts/e2e/inspect.mjs:59` `runCommand` and `:24` `tabs` for the Janissary app. Those helpers observe and drive tabs; opening the demo's files is still the file-navigator click the script directs, never a file opened by typing a command.
3. `ai/tasks/workspace/start-application.md` — its invocation paragraph at `:5` (today's optional scratch root, beside which subplan 10 adds the work-directory and seed inputs) and its scratch-repository step at `:99` "make the working directory a git repository … before starting the app" — as extended by `demo-videos-from-prose-script-10-start-seeding.md` is the seeded start the build task drives; its no-seed reading is re-verified in Verification 7.

## Implementation steps

1. In a harness tab launched with `-b` (assumption 2), run `pull` so the `demos/` clone and its credential setup exist, then write `open-files-in-tabs/script.md` and its `data/` seeds (`data/sample.png` and `data/sample.pdf` copied byte-for-byte from the fixtures, `data/notes.md` written for the demo) in that clone, and commit and push them directly in the clone. No Janissary file changes: the clone is ignored (assumption 3), and subplan 5's `push` plays no part in committing authored files. Build command: `$janissary/scripts/run.mjs check-diff` (passes unchanged on the empty Janissary diff).
2. Build the demo with the task in the same `-b` tab, with no `demos` setting so the default demo repository is exercised: run `execute ai/tasks/documentation/record-demo-from-script.md open-files-in-tabs`, and keep its closing report lines as evidence. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Exercise the source plan's remaining verification live, in this order, recording each observed result and undoing each disturbance before the next run so no check pollutes the next: rerun without changing the script; add an uncommitted file under `demos/open-files-in-tabs/` and rerun, then delete that test file so the clone is clean again; run the task with no name; set `demos.repository` to a repository the token can't write to, restart Janissary (the setting reaches only tabs of a fresh launch), and run the task in a new `-b` tab, then restore the setting as it was found and restart again, leaving the installation as found; finally read `ai/tasks/workspace/start-application.md` as a caller passing no seed. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. **The script file.** The author-facing surface this subplan writes, in subplan 2's format and the source plan's example shape: a title, a `Setup` section linking `data/notes.md`, `data/sample.png` and `data/sample.pdf` and stating how they seed the scratch project, then direction interleaved with voiceover passages — open the file navigator, open `notes.md` in the editor, `sample.png` in an image tab, `sample.pdf` in the PDF viewer. Its full prose is the demo repository's file, not this plan's text.
2. **The released picture.** Watch the released MP4: terminal text sharp at 2560×1600, the pointer landing on each control with click marks and no label, a menu opening where it was clicked, captions switchable on, and each action following the words that announce it. A click landing clearly early or late against its narration is a failure of the whole chain, to be reported against the subplan that owns the timing (6–8).
3. **The task's report.** The build closes with the full report block: `Demo: open-files-in-tabs`, the app version under test, `Narration:` counting clips made versus reused, `Video:` showing the observed duration (about 45 seconds) and the stable URL in `thirtysixthspan/janissary-demos`, `Files:` under `temp/demos/open-files-in-tabs/`, `Teardown: complete`, and `Status: released`.

## Tests

- No new automated tests in this repository: the demo lives in the demo repository, the Janissary diff is empty, and `ai/` task files carry no automated coverage by project rule. The script's shape (links inside the demo directory, nothing executable outside `data/`) is pinned by subplan 2's checker tests and exercised by that checker through the build. The six live checks in Verification (items 2–7) are this subplan's tests.

## Out of scope

- Further demos, YouTube delivery, embeds in documentation, and keeping earlier videos (source plan Out of scope).
- Creating the demo repository, granting the token access, or hosting demos anywhere but GitHub (human precondition, assumption 1).
- Any change tracked in the Janissary repository, including a commit carrying demo files: the file list is empty by design.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. In a harness tab launched with `-b` on the updated Janissary, with no `demos` setting, run `execute ai/tasks/documentation/record-demo-from-script.md open-files-in-tabs`: expect `Status: released` with a duration of about 45 seconds and a URL in `thirtysixthspan/janissary-demos`, and on watching the released MP4 the picture in UI design 2 — sharp terminal text, the pointer landing on each control with no label, a menu opening where it was clicked, captions switchable on, and each action following the words that announce it. A click landing clearly early or late against its narration is a failure. The change is incomplete if the `Video:` line carries no URL in that repository or the duration is plainly not about 45 seconds.
3. Run it again without changing the script: expect no clips made, no new narration commit in the demo repository, and the same video URL serving the new file.
4. Add an uncommitted file under `demos/open-files-in-tabs/` and run it again: expect a stop before generating anything, naming that file. Delete the test file afterwards, leaving the clone clean, before any later run.
5. Run the task with no name: expect a stop before generating anything, listing `open-files-in-tabs`.
6. Set `demos.repository` to a repository the token can't write to, restart Janissary, and run the task in a fresh `-b` tab: expect a stop at the start naming that repository and the access it needs, with nothing generated. Restore the setting as it was found and restart again, so the installation is left as found.
7. Read `ai/tasks/workspace/start-application.md` as a caller that passes no seed: every step reads as it did before subplan 10, with no new prompt, check or step on the unseeded path.
