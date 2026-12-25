# Write the unattended record-demo task, the demo-videos spec, and the AGENTS.md demos entry

**Complexity: 2/10** — documentation-only task and spec, 7 requirements and 4 reading checks, no production lines (p=3.64)

Source plan: `./product/plans/complete/demo-videos-from-prose-script.md`. This is subplan 11 of 12; it depends on `demo-videos-from-prose-script-2-script-check.md` (check), `demo-videos-from-prose-script-3-repository-pull.md` (pull and listing), `demo-videos-from-prose-script-4-narration-plan.md` (narration), `demo-videos-from-prose-script-5-repository-push.md` (push), `demo-videos-from-prose-script-7-record-take.md` (record once), `demo-videos-from-prose-script-8-assemble-video.md` (assemble), `demo-videos-from-prose-script-9-release-video.md` (release), and `demo-videos-from-prose-script-10-start-seeding.md` (seeded start). Subplans 1 and 6 are reached through those. It adds the task and spec that orchestrate everything before it; it changes no code.

## Goal

Give any project's agent one unattended task — `ai/tasks/documentation/record-demo-from-script.md <name>` — that runs the whole pipeline in the source plan's order, stops the app even after a failure, and closes with the fixed report; and record the whole feature in `product/specs/demo-videos.md` as the authority later readers implement against.

## Requirements

1. `ai/tasks/documentation/record-demo-from-script.md <name>` builds the demo without asking a question. ("The task asks no questions"; also its `<name>` argument is optional so the no-name stop below is reachable)
2. A run with no demo name, a malformed name (anything but lowercase letters, digits and hyphens, including a path — subplan 2's name rule), or a name with no `script.md` under `demos/<name>/`, stops before generating anything or clearing any output, and the report lists the demos that exist. (user answer: "Stop and list the demos"; shared with subplans 2 and 3, which supply the name rule and the listing)
3. The app is stopped even after a failure, through `ai/tasks/workspace/stop-application.md`. ("stops the app through `ai/tasks/workspace/stop-application.md` even after a failure")
4. A failed step stops the build before the release, and the output stays in `temp/demos/<name>/`. ("Any failed step stops the build before the release and is reported, with the output kept in `temp/demos/<name>/`"; shared with subplans 7–8, which preserve their outputs on failure)
5. The closing report has the lines Demo, App version, Narration, Video, Files, Teardown and Status. (user answer: "Those lines")
6. A build can record any project whose app is a local web app: `record <name> --url <address>` records another project's app and `record <name> --log <server log>` records Janissary, each form from subplan 7; the build records one take and never retries (shared with subplan 7).
7. A build starts the app through `ai/tasks/workspace/start-application.md` as extended by subplan 10, with the scratch root `./temp/demo-app/` and the script's seed instructions; a project whose own copy of that task can't take seed instructions stops the build, before starting anything, when the script has any. (source plan step 5 of "The task runs in this order")

## Design decisions

- The task runs unattended and asks nothing, in exactly the source plan's order: execute `ai/tasks/workspace/prepare-workspace.md`, confirm the `tts` tool is available (stopping before `pull` if it is absent), and run `pull` with no argument, retaining the demo listing it prints; stop-and-list on a missing, malformed or unknown name, then clear `temp/demos/<name>/` except its `narration/` and run `check <name>`; run `narration <name>`, make one `tts` call per missing clip naming the voice, model and output path that run prints, run `narration <name>` again to confirm, and run `push <name>` so the clips are committed before recording; read the whole script, then the project's own code or pages for the controls it names, and write the throwaway driver at `temp/demos/<name>/driver.mjs`; start the app through the start task with scratch root `./temp/demo-app/` and the script's seed instructions; run `record` exactly once — `record <name> --log <server log>` when the started app is Janissary (the scratch working directory from the start record, its log at `.janissary/logs/server/latest.log` as the start task's Janissary section gives drivers), otherwise `record <name> --url <address>` with the loopback address the start task reports; stop the app through the stop task; run `assemble <name>`, `push <name>` again for the captions, and `release <name>`; report. Every subcommand is invoked through the project's own runner — `./scripts/run.mjs demo-video …` when the project ships one, otherwise `$janissary/scripts/run.mjs demo-video …` — following the runner's name resolution (Existing functionality 3).
- The scratch root is `./temp/demo-app/`, outside `temp/demos/<name>/`, because the stop task clears the scratch root it is given and the build's output must survive it (Assumption 1). On every failure path once the start task has been invoked, the task goes through `ai/tasks/workspace/stop-application.md` for `./temp/demo-app/` before reporting — the stop task treats an app that already quit on its own as a successful stop, so a take that ended the app is not retried or reported as a teardown failure on that ground alone — with no later pipeline step and no release attempted. A failure before the start task is invoked (including the absent-`tts`, missing-name, seed-capability, `check` and narration stops) goes straight to the report, because no app of this run exists to stop; the report's Teardown line then reads as UI design 1 states.
- The driver the task writes is a throwaway module whose default export receives the page, `say`, `hold`, and — for a Janissary app, via subplan 7's `--log` form — the helpers from `scripts/e2e/inspect.mjs`; `say` takes the passage number counted from 1 (subplan 6). The task reads the whole script first, then the project's own code or pages for the controls the script names; it invents no selectors.
- The spec `product/specs/demo-videos.md` owns the script format, the setting and its default, the token's access, the build order, the picture, the release and every refusal message, so it is the document a reader who never opens the source plan can implement from. `AGENTS.md`'s project structure gains an entry for `demos/`.
- The task itself reads `ai/shared/agents.md` in full and runs autonomously, asking no question and stopping only for the conditions it names, like the unattended task at `ai/tasks/take-documentation-screenshots.md:9-11` ("Read `ai/shared/agents.md` in full"; "**Run autonomously.**"), whose closing-report shape its report matches; it names no user or developer documentation page as a requirement (documentation follow-ups belong to `update-documentation.md`, outside this feature).

## Preserved behavior

None found.

## Assumptions

1. The stop task removes the scratch root it is given, so the build's output must live outside it: `ai/tasks/workspace/stop-application.md:3` "clear the scratch state it used". (source assumption 10)
2. The `tts` tool is available to the agent running the task and writes where the caller names: `src/mcp/tts-tool.ts:55` "A workspace-relative file path ending in the format's extension" (source assumption 7; subplan 4, assumption 1). The task confirms its availability during preparation and stops before `pull` if it is absent.
3. Task files under `ai/` are verified by reading them, with no automated tests over them: `ai/guidelines/testing-practices.md:7` "Do not add automated test coverage of files in the repository's `ai/` tree", and `:28` says a documentation-only plan is verified by reading the documents.

## Existing functionality

1. `ai/tasks/take-documentation-screenshots.md:11` "**Run autonomously.** This task runs unattended" is the pattern for an unattended task that drives the attached browser, and its Step 8 closing report (`:145`) is the shape this task's report matches.
2. `ai/tasks/workspace/start-application.md:5` "An optional scratch root" is the invocation paragraph subplan 10 extends with the seed inputs this task passes; `ai/tasks/workspace/stop-application.md:3` "clear the scratch state it used" is the teardown this task invokes on the success path and on every failure path once the start task has been invoked.
3. `scripts/run.mjs:23` `candidates` resolves a script name (there, `` `${name}.mjs` ``) to `scripts/<name>.mjs`, so `$janissary/scripts/run.mjs demo-video …` reaches the entry point subplans 2–9 build, with no runner change.
4. `scripts/e2e/inspect.mjs:59` `runCommand` and its sibling helpers are what a Janissary driver written by this task calls, through subplan 7's driver contract.

## Implementation steps

1. Add `ai/tasks/documentation/record-demo-from-script.md` enacting the source order step for step: it reads `ai/shared/agents.md` in full and asks no question on any path, stopping only for the conditions it names; (1) execute `ai/tasks/workspace/prepare-workspace.md`, confirm the `tts` tool is available (stop before generating anything if it is absent), and run `pull` with no argument through the project's runner (Design decisions, bullet 1), retaining the demo listing it prints; (2) stop-and-list the demos on a missing, malformed or unknown name before anything is generated or cleared, otherwise clear `temp/demos/<name>/` except its `narration/` and run `check <name>`; (3) run `narration <name>`, make one `tts` call per missing clip naming the voice, model and output path it prints, run `narration <name>` again, and `push <name>` (the waiting clips, before recording); (4) read the whole script, then the project's own code or pages for the controls it names, and write `temp/demos/<name>/driver.mjs` (default export receiving page, `say`, `hold` and, for Janissary, the `inspect.mjs` helpers; no invented selectors); (5) start through `ai/tasks/workspace/start-application.md` with scratch root `./temp/demo-app/` and the script's seed instructions, stopping before anything is started if the project's own copy of that task cannot take seed instructions while the script has any; (6) run `record` exactly once — `record <name> --log <server log>` for Janissary, `record <name> --url <address>` for any other local web app; (7) stop through `ai/tasks/workspace/stop-application.md` for `./temp/demo-app/`; (8) run `assemble <name>`, `push <name>` again (the captions), and `release <name>`; (9) close with the report of UI design 1. Every failure path once the start task has been invoked in step 5 goes through the stop task before the report with no later step and no release; a failure before that invocation (including the seed-capability stop) goes straight to the report. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Add `product/specs/demo-videos.md` owning exactly what source step 9 assigns it: the script format, the `demos.repository` setting and its `-demos` default, the token's read/write access precondition, the build order (the nine steps above), the picture (2560×1600 at twice size, pointer and click marks, no labels), the release (the upload-check-rename swap at a stable URL whose notes name the demo commit), and every refusal message the subcommands print, consistent with the subplans that implemented them. Add the `demos/` entry to the project structure in `AGENTS.md` beside `temp/`, naming it the git-ignored local shallow clone of the demo repository and that no demo file is stored in this repository. Build command: `$janissary/scripts/run.mjs check-diff`.

Both steps are documentation-only and green alone; step 1's task cannot be exercised end to end until subplan 12 builds the first demo with it.

## UI design

1. **The task's report.** It matches the closing block of `ai/tasks/take-documentation-screenshots.md` in shape, with exactly these lines and values:

   ```text
   Demo:         <name as given, or none when no name was given>
   App version:  <branch@short-sha from the start task's Tested line, or none when the build stopped before an app was started>
   Narration:    <n> clips made, <m> reused
   Video:        <duration> — <stable release URL printed by release>, or none on a stopped build
   Files:        temp/demos/<name>/, or none until the clearing step of order step 2 has run
   Teardown:     complete | incomplete — <reason> (from the stop task), or complete — not started when the build stopped before the start task was invoked
   Status:       released | stopped at <step>: <reason>
   ```

   The Narration counts are the first `narration` run's missing and reused totals (`0 clips made, 0 reused` before that run; the confirming second run changes neither count). A missing or unknown name adds the list of existing demos to the Status reason.
2. **Invocation.** `record-demo-from-script.md <name>` with `<name>` optional only so the missing-name stop is reachable; the task reads `ai/shared/agents.md` in full (`ai/shared/agents.md:11` "**Run autonomously.**") and asks no clarifying question on any path.

## Tests

- No automated tests: the task and spec are documents under `ai/` and `product/specs/`, verified by reading against the subplans they describe (`ai/guidelines/testing-practices.md:7` "Do not add automated test coverage of files in the repository's `ai/` tree"). The behaviour they orchestrate is pinned by the earlier subplans' tests; this subplan adds none and changes none.

## Out of scope

- Writing or building any demo script: subplan 12.
- YouTube delivery, documentation-page embeds, review before release, CI builds (source plan Out of scope).

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Read the new task against each earlier subplan's actual subcommand and message text, step for step in the source order: `pull` with no argument; the missing/malformed/unknown-name stop listing the demos `pull` printed, before any clearing; `check <name>` after clearing `temp/demos/<name>/` except `narration/`; `narration <name>` twice with one `tts` call per missing clip between them and `push <name>` before recording; the driver written from the whole script and then the project's own code or pages; the seeded start at `./temp/demo-app/` with the "own copy can't take seeds ⇒ stop" rule; exactly one `record` — `--log <server log>` for Janissary or `--url <address>` otherwise; the stop task on the success path and on every failure path once the start task has been invoked, with no later step and no release after a failure; `assemble <name>`, the second `push <name>` for the captions, and `release <name>`; and the report block matching UI design 1 line for line, including its stopped-before-start values. Read the spec as a stranger would: it must be implementable without opening the completed source plan, and the `AGENTS.md` entry must name `demos/` as the git-ignored demo-repository clone. The change is incomplete if the task names a step no subcommand accepts, asks a question on any path, or names a documentation page as a requirement.

