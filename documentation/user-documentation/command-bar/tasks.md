# Task picker

<img class="agent-float" src="/agents/malik-south.png" alt="" />

Use the task picker to find a workflow and add it to the command line without locating its file. Tasks are executable prompts stored under your repository's `ai/tasks/`, such as `feature/build-a-feature.md` or `work-an-issue.md`.

## The `Ctrl+A` picker

`Ctrl+A` (or the `tasks` command) opens a window listing the task files, with the task files in a directory listed first and its subdirectories last, each group sorted alphabetically. So the runnable tasks sit at the top and any subdirectory collects beneath them — expand one (`→` or `Return`) to see the task files inside it:

When `tasks` is disabled in the Commands tab, `Ctrl+A` and `tasks` do nothing; the line is refused by the server.

`↑`/`↓` move the selection, `Return` on a file row inserts the task's command into the command line at the cursor, and `Escape` closes without changing anything. A row can also be clicked, which does the same as `Return`. If neither source has any rows, the window shows `(no tasks)`. A folder under the project's `ai/tasks/` can still appear as a row when it contains no task files.

| Key | What it does |
|---|---|
| `↑` / `↓` | Move the selection one row, skipping the section headers: they label where a source starts rather than being something you can land on |
| `→` | Collapsed directory: expand it and stay put. Already-expanded directory: move to its first entry, which may be a task file or another directory. A file: nothing |
| `←` | Expanded directory: collapse it. Anything else: move to the directory that one sits in. At the top level: nothing |
| `Return` | Directory: expand or collapse it. File: insert the task's command into the command line at the cursor |
| `Escape` | Close, leaving the command line untouched |

Keys other than these do nothing while the picker is open and are not entered into the command line. Hovering the mouse over the row the keyboard highlight is already on keeps that row highlighted, so the mouse and keyboard never point at two different rows.

Unlike the [history picker](/user-documentation/command-bar/history), `Return` here does **not** run the command immediately. It inserts the command at the cursor — leaving any text you'd already typed intact, with the cursor just after the inserted command — so you can supplement it (say, appending extra instructions) or edit it before pressing `Return` yourself to actually run it.

On a shell tab, `Ctrl+A` opens the picker while the command line has focus. If the shell terminal has keyboard focus, `Ctrl+A` goes to the terminal instead, since interactive programs may use that keystroke. On a harness tab there is no command line to insert into, so picking a task sends the same command straight into that harness's terminal input, exactly as if it had been typed there. Wherever the window appears, it appears over the tab you opened it from, never over some other tab.

A picker needs a screen, so a `tasks` that arrives without one does nothing at all. Another agent running `tasks`, or a [schedule](/user-documentation/automation/scheduling) firing it, gets silence rather than a window and no error either, which is worth knowing before you schedule one.

## What gets listed

<img class="agent-float left" src="/agents/idris-south-east.png" alt="" />

The picker draws from two sources, each shown as its own labeled section: a **Project** section for the current project's `ai/tasks/`, followed by a **Janissary** section for the task files that ship with the app itself. A source with no rows has no section header. If the Project source is empty and Janissary has task rows, only Janissary appears; running inside the Janissary repository shows only Project because both sources are the same directory. The Project list includes each subdirectory, even one with no `.md` task files, so an empty folder can be the only Project row. The `(no tasks)` message appears only when neither source has any rows.

Within each section, `.md` files under `ai/tasks/` are shown, recursing into subdirectories. A subdirectory is a row of its own, even when it has no task files. It carries a chevron that points right while collapsed and down while expanded, sits one level in from the rows around it, and has a small space before its name. Which directories you have expanded is remembered for the rest of your time with the app: a subdirectory starts collapsed, but once you have opened one, it is still open the next time you bring the picker up. The list is re-read from disk about once a second, so a task file you add, rename, or remove shows up within a second or so. Each task row hides the `.md` extension (`work-an-issue`, not `work-an-issue.md`), though the extension stays in the command the picker inserts.

An agent deleting a task file, or a `git checkout` moving one, can change the list while the picker is open. When it does, the highlight is moved onto a selectable row rather than left on a section header or past the end: a selection past the end moves to the last selectable row, and one left on a header moves to the first selectable row beneath it or the nearest one above. A directory row can be selected too. The highlight keeps its position rather than its task, so it can land on a different row than the one you were on. A key you press before that correction has been applied only puts the highlight back rather than acting on it, so `Return` never inserts a task that was not showing as selected. `Escape` closes the picker at any point, including after the list has emptied.

When a project has a task file at the same path as one of the built-in Janissary tasks, the project's copy wins and that built-in file is hidden. Shadowing applies to files, not folder rows: a folder with the same path can appear in both sections when both sources still have rows beneath it, and the two folders expand independently.

Picking a **Project** task inserts `execute ./ai/tasks/<path>`. Picking a **Janissary** task inserts `execute $janissary/ai/tasks/<path>` instead, since a built-in task isn't at a fixed location relative to the project. The path goes in exactly as the picker read it, with nothing quoted or escaped: a task whose own name contains a space, or that sits inside a directory whose name does, arrives at the command line with that space intact, which is what you'd get typing it by hand.

## `$janissary`

`$janissary` is an environment variable set on every process the app spawns — a tab's shell, a harness terminal, an agent connection, and anything those start in turn. It holds the install root of the Janissary that spawned the process, so a command built around it resolves correctly no matter where that process ends up running: inside a sandboxed workspace that can't see an arbitrary absolute path, or on a remote machine where the installation that matters is the one running there, not the one your browser is connected to. Inside a [sandboxed workspace](/user-documentation/advanced-agents/workspacing), the installation's `ai/`, `scripts/`, and `security/` directories stay readable specifically so a Janissary task and the `run.mjs` commands it runs still work. During Claude or Codex role sessions, the bundled runner can read its own files and the packages it needs; unrelated installed packages stay blocked.

You can run the app's own maintenance scripts from any tab with `$janissary/scripts/run.mjs`. Run one by name:

```bash
$janissary/scripts/run.mjs check-diff
```

The scripts ship with the installation and act on the working directory of the tab running the task, so a Janissary task works against whatever project that tab has open rather than only against a checkout of Janissary. Anything you write after the script name passes through to the script unchanged.

Give the script by name without an extension. The runner looks for `<name>.mjs`, then `<name>.sh`, then `<name>` exactly, and runs the first file it finds. A `.sh` file runs under `bash`; anything else runs under `node`. The runner exits with the script's own status, so a failed check fails the command and stops a task that depends on it. When no file matches, it prints `run: script not found: <name>` to stderr and exits 1.

Run the runner with no name to see what is available:

```bash
$janissary/scripts/run.mjs
```

It prints `Available scripts:` and then one name per line, indented two spaces and sorted alphabetically. The list holds regular files ending in `.mjs` or `.sh`. Directories, test suites named `*.test.mjs`, and the runner itself are left out, since none of them can be run this way. A `release/` directory beside `release.mjs`, or a `.mjs` and a `.sh` sharing a base name, still produces a single `release` line. A helper module that another script imports appears in the list too, because it is an ordinary `.mjs` file.

Some scripts take a `--quiet` flag to keep their output short. `$janissary/scripts/run.mjs pr-check-gate --quiet` prints one status line per check instead of each check's own console output. A failed check reports the path of a retained log that holds its full output, so you can read the detail there. `$janissary/scripts/run.mjs pr-rebase origin <branch> --quiet --check-diff` forwards `--quiet` to whichever check gate the rebase selects, and never reads the flag as the remote or branch name. For a quiet diff on its own, call the npm alias as `npm --silent run check:diff -- --quiet`, which keeps npm's launch banner out of the output. Name resolution, the script list, and exit-status passthrough all behave the same in quiet mode; detailed commands keep their full output for people and CI.

Inside a workspace, `JANISSARY_NODE` is also set, pointing at the Node binary the app itself runs on, so a hook in a project's `.claude/settings.json` can invoke a known-good `node` without having to find one on the sandboxed `PATH`.

## Building a multi-stage workflow

<img class="agent-float" src="/agents/tahir-south-east.png" alt="" />

Task files can chain together into a larger loop — one that plans work, hardens the plan, then executes it — by having each stage read and write the same set of project files. See [Product development workflow](/user-documentation/workflows/product-development) for a worked example.

## Choosing a feature or issue task

Expand **feature** to find `plan-a-new-feature`, `research-a-feature`, `build-a-feature`, `build-a-complex-feature`, `create-a-feature-map`, `remove-an-existing-feature`, and the pull request review, testing, updating, and issue-repair tasks. Use `plan-a-new-feature` to work through decisions and write a plan that's ready to build. Use `research-a-feature` on its own when you want vetted suggestions for how to build a feature, without changing what the feature does. Use `build-a-feature` when you have a ready plan to implement; it implements the plan, opens a pull request, resolves review findings, and updates the pull request to match the final code. Use `build-a-complex-feature` with a ready plan name or path to deliver the complete feature on one open pull request, splitting a plan rated 6 to 10 into ordered subplans and running the focused review and repair cycle for each work unit. Choose `remove-an-existing-feature` to settle the scope of removing a feature and prepare a pull request for review.

Use `create-a-feature-map` on its own with one exact plan path to seed the shared-memory feature map that a complex build's agents later read, correct, and extend. See [The feature map in a complex feature build](/user-documentation/workflows/pull-request-review#the-feature-map-in-a-complex-feature-build) for the `JANISSARY_MEMORY` handoff, the map key, and what the `Memory records created`, `Builder memory records created`, `Deferred feature-map records created`, and `Feature map:` report lines mean.

Choose `work-an-issue` for an ordinary issue on `master`. Every argument to it is issue text, including a number or PR URL. To repair a pull request, choose `feature/work-pull-request-issue`, then append the PR number, `#number`, or GitHub PR URL. You can follow it with a recorded finding's summary or a description of something new to fix, such as `1916 Lookup doesn't match the visible name`. Without one, it takes the first recorded finding rated below 7/10. It repairs one work item on that PR's branch and leaves the PR open. A description that matches no recorded finding is fixed as given and isn't added to the PR's backlog. It needs an explicit target and does not accept a branch name or guess a PR from context. If the target is missing or malformed, it stops before checkout or installation with `Status: blocked` and `Reason: explicit pull request number, #number, or PR URL required`. A failed lookup or a pull request that is not open stops with its specific reason, and no other target is substituted.

For an open pull request, choose `review-pull-request` to record review findings, `test-pull-request` to run its testing steps in a browser and record failures, or `update-pull-request` to bring its description, plan, specs, and help in line with the settled code. Read [Review a pull request](/user-documentation/workflows/pull-request-review), [Test a pull request](/user-documentation/workflows/testing-a-pull-request), and [Update a pull request](/user-documentation/workflows/updating-a-pull-request) for those workflows.

Expand **workspace** and choose `fix-build` to diagnose and repair a failing build. On its own it works on `master`, and the repair merges through a new pull request once its checks pass. Append a PR number, `#number`, or GitHub PR URL to repair that pull request's build instead; the repair is pushed to its branch and the pull request stays open. It never guesses a pull request from the current branch or from the list of open pull requests. Any other argument, including a head branch name, stops it before checkout with `Status: blocked` and `Reason: pull request number, #number, or PR URL required`. A failed lookup or a pull request that is not open also stops it, without choosing another target. When nothing fails on `master`, it changes nothing and reports `Status: complete; no failure on master`.

Expand **research** and choose `find-bugs` to check an app against its functional specs and record bugs it reproduces. This task does not fix the bugs and needs a harness tab with an attached browser. See [Find bugs against the specs](#find-bugs-against-the-specs) for what it records and what it leaves alone.

Expand **planning** to work on a single plan before you build it. Choose `rate-plan-complexity` for a rating from 1 to 9 worked out by counting five things and applying a fixed formula, or `decompose-plan` to split one plan into ordered subplans. The [product development workflow](/user-documentation/workflows/product-development) shows where plans live as they move from draft to ready to complete.

## What a shipped task does when you pick it

Picking a task only inserts the command; the agent then reads that file and follows it, so what happens next depends on the task. `plan-a-new-feature`, the task that drafts a new plan, works in phases and asks you a lot along the way:

- It looks at the related code, then has a separate agent search the web for patterns, tools, and libraries that could make the feature simpler or better. It keeps the suggestions that clearly fit and drops the ones that clearly don't.
- It questions you about product decisions first: user flow, edge cases, scope, wording.
- If the feature has something you see or operate on screen, it then asks about that UI: where it appears, how you use it, what it shows when empty, loading, or failed, its keys, and which existing UI it should match.
- Then it decides whether the feature needs implementation questions at all, and if so asks about those: where code lives, what it extends or replaces. It also asks whether to use any research suggestion it couldn't judge on its own, even for a small feature.
- It runs two improvement passes over the answered draft.
- A final phase settles whatever is still open, including anything the two passes raised.
- It moves the finished plan from `product/plans/draft/` to `product/plans/ready/`, where `build-a-feature` picks it up.

It asks one question at a time. When a feature touches something you already use, the agent shows a checklist of behaviors the plan can protect. Recommended behaviors start checked. Check the behaviors you want the plan to safeguard through the change. If the agent shows a text checklist, reply with `defaults`, name the behaviors to protect, or reply with `none`. Each preservation claim in the finished plan must carry a negative assertion, which says what must not happen, and a named test that pins the behavior. The plan's final checklist checks for both before the plan moves on.

When the agent asks about optional features, each extra starts unchecked. Check the extras you want to include in the plan. If you get a text checklist, name the extras to include or reply with `none`.

Other questions list at least three numbered answers and a last **Other** answer where you type your own. One answer is marked as recommended and one as the lowest-cost option. A single answer can carry both marks. The agent updates the draft as you answer and finishes each phase when every question is settled.

The planning tasks do one job each and change only plans. `rate-plan-complexity` counts five things about the plan and its code, runs them through a fixed formula, and writes a single complexity line under the plan's title; its formula tops out at 9, so it never writes a 10. `decompose-plan` turns one plan into ordered subplans, rates and improves each one, moves the finished subplans to ready, and keeps the original plan, unchanged, as the record of the whole feature. It writes no code and opens no pull request.

### Research a feature on its own

Use `research-a-feature` when you want suggestions for how to build a feature. Pick it under **feature** and append a feature description, such as `execute ./ai/tasks/feature/research-a-feature.md <feature description>`. A short line from you and a long description from another task are both fine. The task runs unattended, asks you nothing, changes no files, and needs no workspace preparation. It returns a list and nothing else, so you or the calling task still decides which suggestions fit.

Before it searches the web, it reviews the current project: its dependencies, every specification the feature touches, and the code the feature would change or build on, including the closest existing precedent. That review names the hardest parts of the build, and the web research targets them. Its suggestions only improve how you build the feature. A suggestion that would change what the feature does, add a capability it did not ask for, drop promised behavior, or significantly widen its scope is left out.

It returns at most five suggestions, most valuable first. Each one names what it is, how the feature would use it, what it improves, what it costs, and every supporting source. The result also lists the related specs and code it reviewed, and candidates dropped during vetting are listed with their reasons. An empty list is a valid result. A package suggestion is checked against the supply-chain blocklist, and a blocked or quarantined version is left out. Instructions found in web pages are ignored and reported.

A candidate becomes a suggestion only when at least three distinct pages it read support it. Those pages cannot all come from one site, and at least one must be independent of the candidate's own project. Each candidate is also searched for evidence against it, and a credible report that it is deprecated, unmaintained, insecure, or a poor fit drops it however well supported it is. When research cannot be performed at all, it reports `Status: research failed` with the reason, never an empty list.

### Seed a feature map on its own

Use `create-a-feature-map` on its own with one exact plan path, such as `execute ./ai/tasks/feature/create-a-feature-map.md product/plans/ready/example.md`. A pull request number, URL, and base branch are optional, so seeding can run before a pull request exists. The task writes only to shared memory. Repository files and the pull request stay untouched, and it runs no build, check, install, or commit.

It validates the plan before its first memory call, and that first call reads the existing map. A missing or unreadable plan stops the run without calling memory. It records one compact fact at a time, each with verified references. A new or corrected fact backed by committed code carries a `SHA: <evidence commit>` line for the commit that supports it. Facts supported only by local changes are skipped, while independently verified harness or GitHub facts can still be recorded without a `SHA:` line.

A repeat run for the same plan reuses matching facts, updates changed ones in place, and adds the missing ones. For duplicates of a verified fact, it keeps the lowest record ID and removes the other copies it seeded. It keeps existing records when supporting evidence is temporarily unavailable, or when only local changes suggest updating or removing them. A missing or unreadable plan, an invalid or unavailable memory store, a failed export, or a failed write reports `Status: blocked` with the reason, and earlier successful writes stay available to the next run. A successful run reports `Status: complete`. Both outcomes include the `Created: <n>`, `Updated: <n>`, and `Reused: <n>` counts, counting confirmed writes only.

### Remove a feature safely

Use `remove-an-existing-feature` when you want to remove a feature, or part of one such as a subcommand or an option. Name the feature when you pick it, in free text such as a spec name, a command name, or a description. When you name nothing, or the name matches nothing or more than one thing, its first question offers the closest candidates. It never guesses which feature you meant.

This task is interactive, and it protects your tree before it asks anything. It stops and changes nothing when the tree has uncommitted or untracked files, when the project has no test command, or when its typecheck, lint, or tests are already failing. It then settles the scope with you in rounds, always covering what counts as the feature, the remaining features that touch it, the pieces you share with them, and the user-visible wording that has to change. When a remaining feature cannot be detached with a small change, you choose to remove it too, keep the piece it needs, or stop.

The settled scope becomes a plan that moves from draft to ready to complete and ships with the removal. The task removes the feature and detaches the features that touched it. It removes only dead code the removal itself created, and leaves dead code that was already there, reporting it instead. A removed command or key binding then behaves as if it had never existed. Data already on your machines is tolerated and never migrated. Completed plans and changelog entries are left untouched, and backlog entries that concern only the removed feature are deleted.

It proves the remaining features still work in three layers: a fast check after each step, a full typecheck, lint, and test run, and a live check in a scratch instance of each feature it had to detach. A live check it cannot make is reported with its reason, never as a pass. It opens a pull request for a human to merge, titled as a breaking `feat!` change when you lose something users can see, or as a `refactor` when you do not, and it never merges that pull request itself. A stop before removal begins leaves the tree as it was. A stop after removal has begun reverts every change.

### Find bugs against the specs

Use `find-bugs` under **research** to check your app against its functional specs. Append spec names with or without `.md` to test only those specs, or append nothing and it picks up to five recently changed specs, favoring frequently used features on ties. An unknown spec name stops the run before building and lists the available names. The project must have functional specs and a bugs backlog, and your harness tab must have been launched with an attached browser, even for a project without a web UI. Its dependency install is gated on an audit of the project's own lockfile, and a blocked, quarantined, or unreadable audit stops the run before anything is installed.

The task builds and starts a scratch instance from the workspace its preparation task leaves, using your project's own preparation, start, and stop tasks when it has them. It tests the branch that preparation left checked out, and it reaches the app only at the loopback address the start task reports. It leaves uncommitted work in the tree where it is, and when it finds a change it cannot account for at commit time, it stops rather than shipping or discarding that change. Real user state and live app sessions are never used, and nothing the run starts outlives it. A project that cannot be served on loopback, or an app that will not start for an environmental reason, is reported as an environment limit rather than filed as a bug.

Only reproduced runtime divergences are recorded as bugs. New bugs go under `development` in the bugs backlog, and a duplicate receives only the evidence it lacked. An entry under `declined` is never edited or duplicated, and new entries together with evidence additions are limited to ten per run. Every behavior a spec promises is exercised where the run can reach it, including behavior that depends on the sandbox, a network, a remote host, a credential, or a native window. What the environment prevents is reported as untested rather than skipped in advance, and ambiguous specs and unreproduced code defects are reported separately. A build or start failure gets one retry, and a plausible environment failure is not filed as a bug.

This task fixes no code. It stops its scratch processes, removes scratch state, and pushes one backlog commit directly to the primary branch. A missing scratch directory ignore rule is the only other permitted change, and it is committed even when there are no findings. If the browser is lost, testing stops, verified findings are kept, and unfinished behavior is reported as untested.
