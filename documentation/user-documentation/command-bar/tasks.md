# Task picker

<img class="agent-float" src="/agents/malik-south.png" alt="" />

Use the task picker to find a workflow and add it to the command line without locating its file. Tasks are executable prompts stored under your repository's `ai/tasks/`, such as `feature/build-a-feature.md` or `work-an-issue.md`.

This page covers every detail of the picker. If you're new to tasks, start with [Tasks](/user-documentation/getting-started/tasks).

## The `Ctrl+A` picker

`Ctrl+A` (or the `tasks` command) opens a window listing the task files, with the task files in a directory listed first and its subdirectories last, each group sorted alphabetically. So the runnable tasks sit at the top and any subdirectory collects beneath them. Expand one (`→` or `Return`) to see the task files inside it.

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

Unlike the [history picker](/user-documentation/command-bar/history), `Return` here does **not** run the command immediately. It inserts the command at the cursor — leaving any text you'd already typed intact, with the cursor just after the inserted command — so you can supplement it (say, appending extra instructions) or edit it before pressing `Return` yourself to actually run it. That matches the [command-queue picker](/user-documentation/command-bar/queue), which also leaves the command line as the place you edit and submit.

On a shell tab, `Ctrl+A` opens the picker while the command line has focus. If the shell terminal has keyboard focus, `Ctrl+A` goes to the terminal instead, since interactive programs may use that keystroke. On a harness tab there is no command line to insert into, so picking a task sends the same command straight into that harness's terminal input, exactly as if it had been typed there. The picker keys are the same on a harness tab as on any other: `↑`/`↓` move the selection, `←`/`→` collapse, expand, or move to a parent or child, `Return` picks a task or toggles a folder, and `Escape` closes. Only what happens to a picked task differs, because a harness has no command line to insert into. Wherever the window appears, it appears over the tab you opened it from, never over some other tab.

A picker needs a screen, so a `tasks` that arrives without one does nothing at all. Another agent running `tasks`, or a [schedule](/user-documentation/command-bar/scheduling) firing it, gets silence rather than a window and no error either, which is worth knowing before you schedule one.

## What gets listed

<img class="agent-float left" src="/agents/idris-south-east.png" alt="" />

The picker draws from two sources, each shown as its own labeled section: a **Project** section for the current project's `ai/tasks/`, followed by a **Janissary** section for the task files that ship with the app itself. A source with no rows has no section header. If the Project source is empty and Janissary has task rows, only Janissary appears; running inside the Janissary repository shows only Project because both sources are the same directory. The Project list includes each subdirectory, even one with no `.md` task files, so an empty folder can be the only Project row. The `(no tasks)` message appears only when neither source has any rows.

Within each section, `.md` files under `ai/tasks/` are shown, recursing into subdirectories. A subdirectory is a row of its own, even when it has no task files. It carries a chevron that points right while collapsed and down while expanded, sits one level in from the rows around it, and has a small space before its name. Which directories you have expanded is remembered for the rest of your time with the app: a subdirectory starts collapsed, but once you have opened one, it is still open the next time you bring the picker up. The list refreshes when something happens in the app, such as a command running, and is re-read from disk at most once a second. While the app is idle, a task file you add, rename, or remove doesn't show up until the next activity. Each task row hides the `.md` extension (`work-an-issue`, not `work-an-issue.md`), though the extension stays in the command the picker inserts.

To keep instructions that several tasks share out of the list, name the file `shared.md` or put it in a folder named `shared`. The picker skips both, in any folder and in both sections. Your tasks can still point to those files by path.

An agent deleting a task file, or a `git checkout` moving one, can change the list while the picker is open. When it does, the highlight is moved onto a selectable row rather than left on a section header or past the end: a selection past the end moves to the last selectable row, and one left on a header moves to the first selectable row beneath it or the nearest one above. A directory row can be selected too. The highlight keeps its position rather than its task, so it can land on a different row than the one you were on. A key you press before that correction has been applied only puts the highlight back rather than acting on it, so `Return` never inserts a task that was not showing as selected. `Escape` closes the picker at any point, including after the list has emptied.

When a project has a task file at the same path as one of the built-in Janissary tasks, the project's copy wins and that built-in file is hidden. Shadowing applies to files, not folder rows: a folder with the same path can appear in both sections when both sources still have rows beneath it, and the two folders expand independently. Navigation stays in the section it started in: expanding a folder, moving to its first entry, or moving back to its parent never crosses from the Project copy of a folder into the Janissary copy.

Picking a **Project** task inserts `execute ./ai/tasks/<path>`. Picking a **Janissary** task inserts `execute $janissary/ai/tasks/<path>` instead, since a built-in task isn't at a fixed location relative to the project. In a codex harness it types `execute \$janissary/ai/tasks/<path>`, with a backslash, because codex treats a bare `$` as the start of a skill mention. Apart from that backslash, nothing is quoted or escaped, and the task's own path goes in exactly as the picker read it: a task whose own name contains a space, or that sits inside a directory whose name does, arrives at the command line with that space intact, which is what you'd get typing it by hand.

## `$janissary`

`$janissary` is an environment variable set on every process the app spawns — a tab's shell, a harness terminal, an agent connection, and anything those start in turn. It holds the install root of the Janissary that spawned the process, so a command built around it resolves correctly no matter where that process ends up running: inside a sandboxed workspace that can't see an arbitrary absolute path, or on a remote machine where the installation that matters is the one running there, not the one your browser is connected to. Inside a [sandboxed workspace](/user-documentation/advanced-agents/workspacing), the installation's `ai/`, `scripts/`, and `security/` directories stay readable specifically so a Janissary task and the `run.mjs` commands it runs still work. During Claude or Codex role sessions, the bundled runner can read its own files and the packages it needs; unrelated installed packages stay blocked. The variable is spelled in lower case because it is written in a command line: what the picker inserts is what a shell expands.

You can run the app's own maintenance scripts from any tab with `$janissary/scripts/run.mjs`. Run one by name:

```bash
$janissary/scripts/run.mjs check-diff
```

The scripts ship with the installation and act on the working directory of the tab running the task, so a Janissary task works against whatever project that tab has open rather than only against a checkout of Janissary. Anything you write after the script name passes through to the script unchanged. See [Checking your changes](/user-documentation/command-bar/checking-your-changes) for what `check-diff` runs, how to read its output, and the `:quiet` aliases behind the short forms.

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

Task files can chain together into a larger loop — one that plans work, hardens the plan, then executes it — by having each stage read and write the same set of project files. See [Product workflows](/user-documentation/getting-started/product-workflows) for a worked example.

## Choosing a Janissary task

Each task that comes with Janissary has its own page in the **Tasks Reference** section of the sidebar. The page says what to add after the command, what the task changes, and whether it commits, opens a pull request, or merges. These are good places to start:

- **Plan and build a feature:** [`plan-a-new-feature`](/user-documentation/task-reference/plan-a-new-feature), then [`build-a-feature`](/user-documentation/task-reference/build-a-feature).
- **Fix something:** [`fix-a-bug`](/user-documentation/task-reference/fix-a-bug) for a bug, [`work-an-issue`](/user-documentation/task-reference/work-an-issue) for a small issue, or [`fix-build`](/user-documentation/task-reference/fix-build) for a failing build.
- **Work on a pull request:** [`review-pull-request`](/user-documentation/task-reference/review-pull-request), [`test-pull-request`](/user-documentation/task-reference/test-pull-request), [`work-pull-request-issue`](/user-documentation/task-reference/work-pull-request-issue), and [`update-pull-request`](/user-documentation/task-reference/update-pull-request).
- **Look for problems or ideas:** [`find-bugs`](/user-documentation/task-reference/find-bugs), [`find-technical-debt`](/user-documentation/task-reference/find-technical-debt), or [`find-feature-ideas`](/user-documentation/task-reference/find-feature-ideas).
- **Answer a product question:** [`research-a-product-question`](/user-documentation/task-reference/research-a-product-question).

Picking a task only inserts its command. The agent then reads the file and follows it, so what happens next depends on the task.
