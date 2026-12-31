# Task modules

A directory beneath `ai/tasks/` that directly holds a file named exactly `task.md` is a task module, one task made of several files. The [task picker spec](../../product/specs/task-picker.md#listing) says what the picker shows for it. The pull request review, `ai/tasks/feature/review-pull-request/task.md`, is the example to follow.

## When to use a module

- **Use a module for a task with files no other task needs,** such as the instructions for one of its parts, a script, or an asset. A task that fits in one file stays one file.
- **Keep guidance that several tasks share out of a module.** It belongs in `ai/shared/`. If only one folder's tasks use it, modules included, it can sit beside them, as `shared.md` or in a `shared/` folder. The [agent guidance spec](../../product/specs/agent-guidance.md#shared-instruction-templates) owns this rule. A `shared.md` inside a module, like the review's, serves only that module's files.

## What `task.md` holds

- **`task.md` holds the whole task.** An agent given only that file can finish the task if it can open the files it's sent to. `task.md` may send the agent to other files in the module, as the review does for each dimension, and it says when to open each one.
- **`task.md` is the only entry point, and the rest of the module is private to it.** No task or guideline outside the module tells an agent to open or run another file in it.
- **A person can still run a part by its explicit path** when that part is written to allow it, as the review's dimension files are. The entry point rule is no reason to remove those direct runs.

## How the files refer to each other

- **Give the full project path in backticks wherever a file is opened,** such as `ai/tasks/<folder>/<module>/task.md`, even when the file is in the same directory. Agents work from the project root, not from the module.
- **A module that ships with Janissary carries its own fallback.** For any file it opens under `ai/`, its own or shared, it says to use [`$janissary/<path>`](shortcuts.md#janissary) if the project has no copy. A guideline describing the project comes only from the project, and the module goes on without it when there is none. The review's `shared.md` shows both. `task.md` also says to stop and report when the agent can't open a file it needs. A Janissary subagent running an installed task [gets only the text of `task.md`](../../product/specs/subagent.md#task-prompt), so keep every required step there if the module should work for one.
- **A mention that only names a sibling can stay a bare name,** as in “belongs to `security.md`”. Always give `task.md` its full path, because the bare name doesn't say which task you mean.
- **A Markdown link to a file outside the module,** such as a guideline, keeps a destination relative to the linking file.

## Running a module's script

- **Give the exact command wherever a script is run,** with its full project path, such as `node ai/tasks/<folder>/<module>/<script>.mjs`. The agent lint reports a missing script path but skips placeholder paths and bare file names, so check those yourself.
- **A module that works on a branch it doesn't trust, as the review does, never runs a script from that checkout.** It runs only the installation's copy, at `$janissary/ai/tasks/<path>`.
- **Never use `$janissary/scripts/run.mjs`,** even by passing it a path. Its trust and permissions are [only for `scripts/`](running-scripts.md). Put a script that other tasks could use there instead.
- **A module that ships with Janissary gives a script the same `$janissary/ai/tasks/<path>` fallback** as its other files. The script depends only on Node built-ins, or its shell's own tools, and files in its own module. It finds those files from its own location, such as `import.meta.url` in Node, and only the project files it works on from the working directory, which is the user's project. An installed copy in a sandboxed workspace [can't read `node_modules/` or most of the installation](shortcuts.md#janissary).
- **A script's tests sit beside it in the module,** as `<script>.test.mjs`. They run only in this repository, so they may import shared test helpers from `scripts/`. `ai/tasks/documentation/record-demo-from-script/` is the example to follow.
- **`task.md` says to stop and report when the agent can't run the script,** for example when approval is missing, and never to skip it or make up its result. A Janissary subagent [has no shell](../../product/specs/acp.md#autonomous-tool-loop), so it can't run one.

## Moving or renaming a task, module, or part

- **Update each moved file's own relative links.** A task moved into a module sits one folder deeper.
- **Update what still uses the old path or name.** A task that becomes a module goes from `<name>.md` to `<name>/task.md`, and its bare name becomes the directory name, so `agent execute <name>.md` stops finding the task once the installation has the move too. A moved or renamed module's files still use its old path, and a renamed part's siblings still use its old bare name. Search the whole repository for the old path and for the old file or directory name on its own.
- **A clean agent lint or a working old name doesn't prove the move is complete.** The lint [misses some stale references](../../agent-lint/README.md#missing-task-reference), such as bare names and files outside [its scope](../../agent-lint.config.json), so rely on the repository search to find them. Until the move merges and the installation updates, both `master` and the installation still hold the old file, so the old bare name can quietly run the installation's copy and a stale `$janissary/` path can pass the lint.
- **Until the merge, launch a task that reads itself from `master`, as the review does, through a harness child whose command and `context` both name the old path,** even where a guideline on the branch already gives the new one. The moving branch has no file at the old path, so the `context` also tells the child to [read `master`'s copy before it opens the task](harness-delegation.md#tell-the-child-how-to-set-up).
- **Leave completed plans, research reports, and the changelog as they are.** They keep the old path as a record of their time. Pages under `documentation/` do need the new one, but `ai/tasks/documentation/update-documentation.md` owns that change and works only from recorded items. Add a `ready` [Work Item](backlog.md#work-item) for those pages to `product/backlog/documentation.md`.
