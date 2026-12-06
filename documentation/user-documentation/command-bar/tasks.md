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

Expand **feature** to find `plan-a-new-feature`, `build-a-feature`, `build-a-complex-feature`, `create-a-feature-map`, `remove-an-existing-feature`, and the pull request review, testing, updating, and issue-repair tasks. Use `plan-a-new-feature` to work through decisions and write a plan that's ready to build. Use `build-a-feature` when you have a ready plan to implement; it implements the plan, opens a pull request, resolves review findings, and updates the pull request to match the final code. Use `build-a-complex-feature` with a ready plan name or path to deliver the complete feature on one open pull request, splitting a plan rated 6 to 10 into ordered subplans and running the focused review and repair cycle for each work unit. Choose `remove-an-existing-feature` to settle the scope of removing a feature and prepare a pull request for review.

Use `create-a-feature-map` on its own with one exact plan path to seed the shared-memory feature map that a complex build's agents later read, correct, and extend. See [The feature map in a complex feature build](/user-documentation/workflows/pull-request-review#the-feature-map-in-a-complex-feature-build) for the `JANISSARY_MEMORY` handoff, the map key, and what the `Memory records created`, `Builder memory records created`, `Deferred feature-map records created`, and `Feature map:` report lines mean.

Choose `work-an-issue` for an ordinary issue on `master`. Every argument to it is issue text, including a number or PR URL. To repair a pull request, choose `feature/work-pull-request-issue`, then append the PR number, `#number`, or GitHub PR URL. You can follow it with a recorded finding's summary or a description of something new to fix, such as `1916 Lookup doesn't match the visible name`. Without one, it takes the first recorded finding rated below 7/10. It repairs one work item on that PR's branch and leaves the PR open. A description that matches no recorded finding is fixed as given and isn't added to the PR's backlog. It needs an explicit target and does not accept a branch name or guess a PR from context.

For an open pull request, choose `review-pull-request` to record review findings, `test-pull-request` to run its testing steps in a browser and record failures, or `update-pull-request` to bring its description, plan, specs, and help in line with the settled code. Read [Review a pull request](/user-documentation/workflows/pull-request-review), [Test a pull request](/user-documentation/workflows/testing-a-pull-request), and [Update a pull request](/user-documentation/workflows/updating-a-pull-request) for those workflows.

Expand **workspace** and choose `fix-build` to diagnose and repair a failing build. On its own it works on `master`, and the repair merges through a new pull request once its checks pass. Append a PR number, `#number`, or GitHub PR URL to repair that pull request's build instead; the repair is pushed to its branch and the pull request stays open. Expand **research** and choose `find-bugs` to check an app against its functional specs and record bugs it reproduces. This task does not fix the bugs and needs a harness tab with an attached browser.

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

It asks one question at a time. When a feature touches something you already use, the agent shows a checklist of behaviors the plan can protect. Recommended behaviors start checked. Check the behaviors you want the plan to safeguard through the change. If the agent shows a text checklist, reply with `defaults`, name the behaviors to protect, or reply with `none`.

When the agent asks about optional features, each extra starts unchecked. Check the extras you want to include in the plan. If you get a text checklist, name the extras to include or reply with `none`.

Other questions list at least three numbered answers and a last **Other** answer where you type your own. One answer is marked as recommended and one as the lowest-cost option. A single answer can carry both marks. The agent updates the draft as you answer and finishes each phase when every question is settled.

The planning tasks do one job each and change only plans. `rate-plan-complexity` counts five things about the plan and its code, runs them through a fixed formula, and writes a single complexity line under the plan's title; its formula tops out at 9, so it never writes a 10. `decompose-plan` turns one plan into ordered subplans, rates and improves each one, moves the finished subplans to ready, and keeps the original plan, unchanged, as the record of the whole feature. It writes no code and opens no pull request.
