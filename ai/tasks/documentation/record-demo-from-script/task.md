# Record a Demo from Its Script

Your job: build one demo — `<name>/script.md` in the project's demo repository — into a narrated, captioned video and release it, without asking a question on any path. You run the `demo-video` pipeline in order, write or update the driver from the script, start the app seeded, record exactly one take, stop the app, assemble and release the video, run the script's cleanup, and close with the fixed report. A failed step stops the build before the release, and the output stays in `temp/demos/<name>/`.

**Invocation.** `ai/tasks/documentation/record-demo-from-script/task.md <name> [stage]`, with `<name>` optional only so the missing-name stop below is reachable. Without a stage, do the whole build. With one, do only the part under [Stages](#stages). Resolve every `ai/...` path below in the project first, and use the shipped copy at `$janissary/ai/...` when the project has no copy at that path. If you can't open a file this task sends you to at either path, stop and report it, under the failure handling below.

Read `ai/shared/agents.md` in full and follow the “Run autonomously” and “No AI attribution” sections at this point. This task runs unattended: ask no question, stop only for the conditions it names, and name no documentation page as a requirement.

**Project directory.** Every path below refers to the current working directory — the project being worked on — never to the Janissary codebase's own tree, even when this task file was launched from an absolute path inside the Janissary installation.

**The pipeline script.** This module holds the `demo-video` script. Wherever a step says to run `demo-video <subcommand> …`, run `node ai/tasks/documentation/record-demo-from-script/demo-video.mjs <subcommand> …` from the project root, or `node $janissary/ai/tasks/documentation/record-demo-from-script/demo-video.mjs <subcommand> …` when the project has no copy at that path. Use the same copy for the whole build. When you can't run the script, for example because approval is missing, stop and report it as a failure of that step. Never skip a subcommand or make up its result.

## Stages

A caller that needs approval between the parts of a build, such as `ai/tasks/documentation/create-a-demo/task.md`, runs one stage at a time. Each stage is its own run, with its own report. It asks no question, and every rule below still applies except where this section says otherwise. A stage that isn't in this list stops the run before Step 1.

- **`narrate`** makes the missing clips and pushes nothing. In Step 1, confirm the `tts` tool and run `pull`, but skip preparing the workspace. In Step 2, clear nothing. Do Step 3 without its `push`, then report.
- **`take`** makes the finished video and doesn't release it.
  - In Step 1, skip the `tts` check.
  - In Step 2, keep `driver.mjs` as well as `narration/` when you clear the output.
  - In Step 3, make no clips. Run `narration` once and stop if a clip is missing, then run `push`.
  - In Step 4, when `temp/demos/<name>/driver.mjs` is already there, start from it instead of running `demo-video driver`. Work in any changes the caller gives you.
  - Do Steps 5 to 7. In Step 8, only `assemble`. Do Step 9 after it, then report.
- **`release`** publishes the video that is already assembled. In Step 1, only run `pull`. In Step 2, clear nothing. Stop unless `temp/demos/<name>/` holds `<name>.mp4`, `captions.vtt`, `driver.mjs`, and a `take.json` without an `error`. Go to Step 8, skip `assemble`, run `push` and `release`, then report.

## What you may and may not do

### Allowed — do it automatically, never ask

Read any file in the project and in `demos/`. Execute `ai/tasks/workspace/prepare-workspace.md`, `ai/tasks/workspace/start-application.md`, and `ai/tasks/workspace/stop-application.md` as the steps below direct. Run the `demo-video` subcommands, make one `tts` call per missing narration clip to the waiting path that subcommand prints, write the driver under `temp/demos/<name>/`, clear `temp/demos/<name>/` except its `narration/` as Step 2 directs, and carry out the script's Cleanup section within the limits of Step 9.

### Forbidden — no exceptions

1. **Asking a question**, on the success path or on any stop.
2. **Editing a tracked file in the project.** The only writes are the driver and the build output under `temp/demos/<name>/`, the waiting narration clips the `tts` calls write there, and whatever the prepare, start, and stop tasks themselves are allowed to write. Files in `demos/` change only through the `push` subcommand.
3. **Retrying `record`.** One take, exactly once in a run. A failed take is stopped, reported, and left in `temp/demos/<name>/` — never recorded again in this run. A caller may start a new `take` run.
4. **Inventing a selector.** The driver uses only controls found by reading the whole script first and then the project's own code or pages for the controls the script names.
5. **Continuing past a failed step.** No later pipeline step runs, and no release is attempted, after a failure. The stop task and the Step 9 cleanup still run as the failure handling below directs.
6. **Printing a token.** No report line, driver, or command you copy into the report shows an app token or the GitHub token.

## Failure handling

Apply these rules at every step; the steps below name the step each stop belongs to in the report.

- **Once the start task has been invoked**, every failure — the start itself failing, the driver, the recording, or any step after the stop — goes through `ai/tasks/workspace/stop-application.md` for `./temp/demo-app/` before the report, with no later pipeline step and no release. The stop task treats an app that already quit on its own as a successful stop, so a take that ended the app is neither retried nor reported as a teardown failure on that ground alone.
- **Before the start task is invoked** — the absent-`tts`, missing-name, seed-capability, `check`, and narration stops — go straight to the report. No app of this run exists to stop, and the Teardown line reads `complete — not started`.
- **Once `record` has been invoked**, every failure also goes through Step 9 before the report, after the stop task when that is still due. A failure before `record` skips Step 9, because the demo hasn't done anything yet. A pull request or branch that made the build stop early belongs to someone else.
- **On the success path**, if the stop task reports an incomplete teardown, that is a failed step: stop before assembling, and report it as the stop step's failure.

---

## Step 1 — Prepare the workspace and pull the demo repository

Execute `ai/tasks/workspace/prepare-workspace.md` in full. Then confirm the `tts` tool is available to you. If it is absent, stop before `pull` and before generating anything, and report the build as stopped at prepare.

Run `demo-video pull` with no argument. It clones `demos/` if missing and updates it to the latest commit if present, refusing an uncommitted file, an unpushed commit, or a `demos/` that is not a clone of the demo repository, and it proves the token's read and write access before cloning or updating. Retain the demo listing it prints (`Demos: <names>`, sorted, or `Demos: none`): the missing-name stop in Step 2 reports it, and no later step needs to re-derive it. A failed `pull` stops the build here.

## Step 2 — Stop on a missing name, clear the output, and check the script

Stop before generating or clearing anything when there is no name, when the name is malformed — anything but lowercase letters, digits, and hyphens, including a path — or when the name is not one of the demos `pull` listed, meaning it has no `script.md` under `demos/<name>/`. The report's Status reason carries the retained listing.

Otherwise clear `temp/demos/<name>/` except its `narration/`, which stays exactly as it is so clips already made are reused, then run `demo-video check <name>`. A failed `check` stops the build here; the output directory now exists, so the report's Files line names it.

## Step 3 — Make the missing narration and push it

Run `demo-video narration <name>`. Retain its closing totals line — `<n> clips to make, <m> reused` — as the report's Narration counts; only this first run's totals count, and before it runs the counts are `0 clips made, 0 reused`. Problem lines or an error from this run stop the build. An exit that merely lists clips to make is the normal path out of it.

For each missing clip the run prints — its reason, the waiting path under `temp/demos/<name>/narration/`, its voice field and value, its model, and then the passage text on the next line — make one `tts` call: action `text`, the printed text exactly, format `mp3`, output at the printed waiting path, the model printed, and the voice as printed (`voiceName` when the field is `voiceName`, `voiceId` when it is `voiceId`).

Run `demo-video narration <name>` again to confirm every clip is now present and measurable, then run `demo-video push <name>` so the new clips are committed and pushed to the demo repository before recording. A clip still missing, or a failed push, stops the build here.

## Step 4 — Prepare the driver

Read the whole script at `demos/<name>/script.md` first, then read the project's own code or pages for the controls it names.

Then run `demo-video driver <name>`. When the demo repository holds the driver of the last released take, this copies it to `temp/demos/<name>/driver.mjs` and says whether the script has changed since. Read all of it before using it. The script decides what happens, so compare every passage and direction with the driver, even when the script is unchanged, and check each control against the current code or pages. Fix what no longer matches, and keep the timings and waits that still fit, because a take showed that they work. When it prints `no saved driver`, write the driver from the script. A failure here stops the build.

The driver is `temp/demos/<name>/driver.mjs`: a module whose default export is one function receiving a single object with `page`, `say`, `hold`, and `timelapse` — and, for a Janissary app recorded with the `--log` form in Step 6, the helpers from the project's own `scripts/e2e/inspect.mjs`, which that form spreads into the same object.

`say(<passage>)` takes the passage number counted from 1, waits for the previous passage's narration to end, and the actions that follow it in the driver run under the new passage's narration. `hold(<seconds>)` waits for the narration and actions before it to finish, then holds the picture in silence. `timelapse(<seconds>, <async function>)` runs the function, normally a wait for something slow to finish, and the video plays that stretch in the given number of seconds. Use it only where the script asks for a time-lapse, and never call `say`, `hold`, or `timelapse` inside it. Speak every passage exactly once, in order, and perform the script's direction between and around them. Use no selector the code or pages you read did not show you.

A successful take's driver is saved in the demo repository, so keep it in this one file, importing only Node built-ins, and write no token, app address, home directory path, or personal detail in it.

## Step 5 — Start the app, seeded

The script's Setup section says how to seed the project and links the seed files. If the script has seed instructions, read the invocation paragraph of the start task that will run — the project's own copy of `ai/tasks/workspace/start-application.md` when it has one, otherwise the shipped copy — before invoking it. When that copy cannot take seed instructions, stop before starting anything and report the build as stopped at start. When the script has no seed instructions, this check does not stop the build.

Execute `ai/tasks/workspace/start-application.md` with the scratch root `./temp/demo-app/` and the script's seed instructions as a separately named input, beside the scratch root and never as a bare positional argument after it. Retain from its report the Tested line, the scratch working directory, and the address it reports: Step 6 and the report's App version line read them back. From this invocation on, the failure-handling rules above apply — a failed start goes through the stop task for `./temp/demo-app/` before the report.

## Step 6 — Record one take

Run `record` exactly once, and never retry it:

- **Janissary app:** `demo-video record <name> --log <server log>`, where the log is `<scratch working directory>/.janissary/logs/server/latest.log` — the working directory from the start record, with its log at that path as the start task's Janissary section gives drivers.
- **Any other local web app:** `demo-video record <name> --url <address>`, with the loopback address the start task reports.

A failed recording — including a driver that throws, with its partial take left on disk — stops the build: stop the app, then report. Nothing is assembled or released.

## Step 7 — Stop the app

Execute `ai/tasks/workspace/stop-application.md` for `./temp/demo-app/`, on the success path and, per the failure-handling rules, before the report on every failure path once the start task has been invoked. Retain its Teardown line for the report. The scratch root is outside `temp/demos/<name>/`, so stopping the app cannot take the build's output with it.

## Step 8 — Assemble, push the captions, and release

Run `demo-video assemble <name>`, retaining the duration it prints. Run `demo-video push <name>` again, this time for the captions `assemble` wrote to `temp/demos/<name>/captions.vtt` and the driver that made the take, which it saves as `demos/<name>/driver.mjs`. Then run `demo-video release <name>`, retaining the stable release URL it prints. A failure at any of these stops the build at that step; the app is already stopped, so the report carries the Teardown line Step 7 retained.

## Step 9 — Clean up

A script may have a `Cleanup` section, saying how to undo what the demo did outside the scratch project, such as closing a pull request it opened and deleting the branches it pushed. Carry it out once, after the release on the success path, or before the report when a build failed after `record` was invoked. Run it with your own tools, not in the driver, because the app has stopped and nothing here belongs in the video. When the script has no such section, do nothing.

Do only what the section says, and only to things this take created. Look at each one first, and confirm from its name, target, and creation time that it is this take's. Leave anything you can't confirm, or that someone else has since added to, and report it. After a failed take, some of it may not exist, which is not a problem. Check afterwards that each item is gone or closed.

A cleanup that can't finish does not undo or hold back the release. Report it on the Cleanup line, naming what is left.

## Step 10 — Report

Close with exactly these lines, in this shape:

```text
Demo:         <name as given, or none when no name was given>
App version:  <branch@short-sha from the start task's Tested line, or none when the build stopped before an app was started>
Narration:    <n> clips made, <m> reused
Video:        <duration> — <stable release URL printed by release>, or none on a stopped build
Files:        temp/demos/<name>/, or none until the clearing step of order step 2 has run
Teardown:     complete | incomplete — <reason> (from the stop task), or complete — not started when the build stopped before the start task was invoked
Cleanup:      complete | incomplete — <what is left and why> | none in the script | not needed — nothing was recorded
Status:       released | narrated | recorded | stopped at <step>: <reason>
```

`narrated` and `recorded` are the success values of the `narrate` and `take` stages. In a stage, the Video line gives the duration and `not released` after `take`, and a line for a part the stage skips says `not in this stage`. The Narration counts are the first `narration` run's missing and reused totals; the confirming second run changes neither count. A missing or unknown name adds the retained `pull` listing of the demos that exist to the Status reason. Keep it brief. Done.
