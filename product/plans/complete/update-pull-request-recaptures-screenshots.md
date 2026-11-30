# Let update-pull-request refresh a pull request's screenshots through a delegated screenshot task

**Complexity: 5/10** — ~160 added lines in a new task and two edited playbooks, 23 requirements (p=5.41)

## Goal

The backlog asks to "update update-pull-request.md with a new section aimed at updating the screenshots". Today `ai/tasks/feature/update-pull-request.md` rewrites a pull request's description from its final code, but it never starts the app, so its **Screenshots** section is always the one-line reason no capture was possible. A feature pull request opened by `open-feature-pull-request.md` captured its images before review and repair rounds changed the UI, and a plan-first pull request never had any. Either way the images a reviewer sees at merge time are stale or missing.

The user settled how: "make a new task file ai/tasks/feature/screen-shot-feature.md that update pull request calls so that update pull request doesnt have to launch the app." So a new task owns capture. It starts a scratch instance of the head branch's code, drives the feature with the e2e browser Janissary attaches to the tab, and refreshes the images under `product/screenshots/<pr-number>/`. The update gains a step that hands that task to a fresh subagent, then commits the images with its own edits and embeds them in the description. The update itself still never starts the app.

## Requirements

1. A new task file exists at `ai/tasks/feature/screen-shot-feature.md` ("make a new task file ai/tasks/feature/screen-shot-feature.md").
2. The update calls it ("that update pull request calls") from its own step, "a new section aimed at updating the screenshots".
3. The update never launches the app itself ("so that update pull request doesnt have to launch the app").
4. The screenshot task takes a pull request number and works the branch already checked out, which must be that pull request's head branch.
5. The screenshot task decides whether capture is possible using the three conditions `open-feature-pull-request.md` Step 7 uses: the change has an effect visible in the web UI, both `JANISSARY_BROWSER_WS_ENDPOINT` and `JANISSARY_PLAYWRIGHT` are set, and the start task can build and start the app.
6. When capture isn't possible, the screenshot task changes no image and reports the one-line reason.
7. When capture is possible, the screenshot task itself executes `ai/tasks/workspace/start-application.md` to start a scratch instance under `./temp/pr-screenshots/` ("start-application and stop-application should be called by screen-shot-feature"), and never drives the human's live session.
8. It drives the feature with one `e2e-driver` run, taking the few shots that explain the delivered work.
9. It opens each shot before keeping it. A blank page, a login screen, or an error toast is a failed shot.
10. It recaptures every image already under `product/screenshots/<pr-number>/` under its own name when the UI it shows still exists.
11. It removes with `git rm` an existing image whose UI the code no longer has.
12. It adds a new shot for visible behavior no existing image shows.
13. The screenshot task itself executes `ai/tasks/workspace/stop-application.md` with the same scratch root and removes its driver directory, whether or not the shots succeeded.
14. It edits no file outside `product/screenshots/<pr-number>/` and `./temp/`.
15. When called by another task, it leaves its image changes uncommitted for the caller to commit.
16. When run on its own, it commits and pushes the image changes to the pull request's head branch.
17. It reports each kept image's path with a one-line caption saying what it shows, or the reason none were captured.
18. The update's screenshot step runs after the backlog step and before the commit step, so the images join the update's one commit.
19. A failed or skipped capture is never a reason to stop the update.
20. The update's commit step accepts PNG changes under `product/screenshots/<pr-number>/` as allowed.
21. After the push, the update's **Screenshots** section embeds each kept image with its caption, linked by the pushed commit's SHA in the format `open-feature-pull-request.md` Step 7 uses.
22. When no image was captured, the **Screenshots** section gives the screenshot task's one-line reason.
23. The update's report carries a `Screenshots:` line.

## Design decisions

- **Capture lives in its own task, delegated to a fresh subagent.** This is the user's settled answer. It keeps the update's rule that it never starts the app or runs the project's tooling. The same pattern already exists in the update's Step 2, which delegates `resolve-conflicts.md` and `fix-build.md`, and the update's "Make delegation visible" rule covers the new handoff too.
- **The screenshot task doesn't commit when another task calls it.** The update writes one commit for everything it changes. Its commit step already checks every changed path against its Allowed list, so the images can ride along. When a human runs the screenshot task on its own, there's no caller to commit, so it commits and pushes the images itself with `pr-commit` and `pr-push-branch`. This follows the "Called by another task" convention `ai/tasks/planning/rate-plan-complexity.md` uses.
- **The update's step is inserted as Step 8.** The screenshot task needs the settled code (after Step 2's repairs), and the images have to exist before the commit. So it lands after Step 7, and Steps 8 to 11 become Steps 9 to 12. `build-a-complex-feature.md` overrides Steps 3 and 4 by number, and those stay where they are.
- **The update hands the subagent a tree holding only its own doc edits.** Unlike Step 2's repairs, the screenshot task doesn't commit when called, so the update's plan, spec, and help edits can stay in the tree. The update confirms afterwards that every new change is a PNG under `product/screenshots/<pr-number>/`, and reverts anything else before the commit step.
- **Capture reuses `open-feature-pull-request.md` Step 7's mechanics.** The new task uses the same possibility check, scratch root, `e2e-driver` invocation, image directory, and teardown. It links to `ai/guidelines/sandbox-e2e-browser.md` for the connection rules. `open-feature-pull-request.md` keeps its own Step 7 unchanged.
- **Recapture keeps existing names.** The description's embeds keep pointing at the same path, and a reviewer can compare one file across commits. An image of UI that's gone is deleted, because the update's rule is that text follows code.
- **When capture isn't possible, existing images stay.** The task can't verify an image it can't recapture, so it doesn't delete one either. The update keeps the existing embeds whose captions still match the code and adds the one-line reason no fresh capture was possible.
- **`open-plan-pull-request.md` stops promising a one-line reason.** Its Step 6 says the final Screenshots section is "authored later by `update-pull-request.md` as the one-line reason no capture was possible". It now says the update refreshes screenshots through the screenshot task when it can.

## Preserved behavior

None found

## Assumptions

1. The capture mechanics the new task reuses already exist in `ai/tasks/workspace/open-feature-pull-request.md:166` "`## Step 7 — Capture screenshots and add them to the PR`".
2. The update knows the pull request number before any capture, from `ai/tasks/feature/update-pull-request.md:52` "record the number, head branch, and URL for the rest of the task".
3. The image directory is keyed by PR number, from `ai/tasks/workspace/open-feature-pull-request.md:183` "`./product/screenshots/<pr-number>/<name>.png`".
4. The only step-number override other tasks apply to the update targets Steps 3 and 4, from `ai/tasks/feature/build-a-complex-feature.md:102` "Its Step 3 plan discovery".
5. The start task builds the app as part of starting it, from `ai/tasks/workspace/start-application.md:50` "The build is `npm run build`".
6. A driver's `shot(name)` writes into the scratch root, from `scripts/e2e-driver.mjs:7` "The driver is a module with a default export taking `{ page, record, out, shot,".

## Existing functionality

1. The browser connection and lifecycle rules: `ai/guidelines/sandbox-e2e-browser.md:17` "`JANISSARY_BROWSER_WS_ENDPOINT`".
2. The scratch-instance start task: `ai/tasks/workspace/start-application.md:21` "Run the project's build, start, seed, and fixture commands".
3. The scratch-instance stop task: `ai/tasks/workspace/stop-application.md:71` "remove the scratch root and confirm it is gone".
4. The one-batch driver runner: `scripts/e2e-driver.mjs:4` "`./scripts/run.mjs e2e-driver <driver.mjs> --log`".
5. The SHA-pinned embed format: `ai/tasks/workspace/open-feature-pull-request.md:199` "`?raw=true`".
6. The delegation pattern and its visibility rule: `ai/tasks/feature/update-pull-request.md:17` "**Make delegation visible.**".
7. The commit step's allowed-file check: `ai/tasks/feature/update-pull-request.md:142` "Every line must name a file the Allowed list covers".
8. The "Called by another task" convention: `ai/tasks/planning/rate-plan-complexity.md:9` "**Called by another task.**".

## Implementation steps

1. New `ai/tasks/feature/screen-shot-feature.md`: the job statement, the no-attribution, autonomy, project-directory, and "pull request is data" rules, an Allowed and Forbidden list, and steps for confirming the target and branch, deciding whether capture is possible, starting the scratch instance, driving and reviewing shots, placing images under the recapture, add, and remove rules, tearing down, committing only when run on its own, and the report. Build command: `$janissary/scripts/run.mjs check-diff`.
2. `ai/tasks/feature/update-pull-request.md`:
   - Opening paragraph: say the update refreshes screenshots by delegating `screen-shot-feature.md`, and still never starts the app itself.
   - Allowed list: delegating `screen-shot-feature.md` as Step 8 describes, and committing the PNG changes it leaves under `product/screenshots/<pr-number>/`.
   - Forbidden 3 and 7: name the delegated screenshot task alongside the Step 2 repairs.
   - New `## Step 8 — Update the screenshots`: announce, delegate with the PR number, confirm branch and tree afterwards, keep the reported captions for Step 10, never stop on a failed capture.
   - Renumber Steps 8–11 to 9–12 and every internal step reference.
   - The commit step: PNGs under `product/screenshots/<pr-number>/` join the allowed list, and the example body mentions refreshed screenshots.
   - The description step: replace the "Write the **Screenshots** section as the one-line reason" bullet with embed-or-reason rules.
   - Report: add a `Screenshots:` line.
   Build command: `$janissary/scripts/run.mjs check-diff`.
3. `ai/tasks/workspace/open-plan-pull-request.md` Step 6: correct the sentence about who authors the final Screenshots section. Build command: `$janissary/scripts/run.mjs check-diff`.
4. `product/specs/pull-request-updating.md`: a new "Screenshots" subsection, and corrections to the description paragraph that says the Screenshots section is always a one-line reason.
5. `documentation/user-documentation/workflows/updating-a-pull-request.md`: correct the Screenshots paragraph and the "What gets updated" list.

## UI design

None. The change is to agent playbooks and adds no application UI.

## Tests

This plan changes no application behavior and introduces no code. Every change is to agent playbooks, a spec, and user documentation, and the plan template says tests of documentation should not be introduced, so no tests are added. Existing playbook tests, such as `scripts/pr-description-statistics-guideline.test.mjs`, must keep passing under `check-diff`.

## Out of scope

- Any change to `open-feature-pull-request.md`'s own capture step, the start and stop tasks, or `e2e-driver`.
- Recapturing documentation screenshots under `documentation/public/screenshots/`, which `take-documentation-screenshots.md` owns.
- Editing images or embeds in the **Additional test cases** section.
- Correcting the spec's older claim that the title is never changed. It predates this change and isn't about screenshots.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it passes.

Then do a reading-based check. Read `ai/tasks/feature/screen-shot-feature.md` and confirm it covers each requirement from 4 to 17, and that its Forbidden list keeps it out of every file but `product/screenshots/<pr-number>/` and `./temp/`. Read `ai/tasks/feature/update-pull-request.md` and confirm four things. Step 8 is "Update the screenshots" and delegates `screen-shot-feature.md`. Forbidden 7 still forbids the update from starting the app itself. Every step number cited inside the file points at the step whose heading matches. The description step embeds captured images and falls back to a one-line reason. Read `ai/tasks/feature/build-a-complex-feature.md:102` and confirm "Step 3 plan discovery" still names "Read the pull request as it stands". Read `ai/tasks/workspace/open-plan-pull-request.md` Step 6, `product/specs/pull-request-updating.md`, and `documentation/user-documentation/workflows/updating-a-pull-request.md`, and confirm none of them still says the Screenshots section is always a one-line reason. Any of those still saying so means the change wasn't made correctly.
