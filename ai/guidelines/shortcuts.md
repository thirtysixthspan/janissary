# Shortcuts

## `$janissary`

`$janissary` is an environment variable that holds the install root of the Janissary that started your process. Janissary sets it on every process it spawns: a tab's shell, a harness terminal, an agent connection, and anything those start. Use it to reach the tasks and scripts that ship with Janissary. They aren't at a fixed path relative to the project you're working in. On a remote tab, `$janissary` points at the installation on the machine you're running on.

It's a plain path, so the shell expands it. Check it with `echo "$janissary"`. When a path reaches you unexpanded, for example in an `execute $janissary/ai/tasks/<path>` line from the task picker, replace the `$janissary` prefix with that value before reading the file.

Inside a sandboxed workspace, only `$janissary/ai/` and `$janissary/scripts/` are readable. The rest of the installation, including `node_modules/`, is off limits, so don't go looking there.

**Finding a task.** Look for `./ai/tasks/<path>` in the project first. If the project doesn't have that file, use `$janissary/ai/tasks/<path>`. A project copy at the same path overrides the shipped one, which matches what the task picker does. Tasks often tell you to read another task, such as `ai/tasks/workspace/start-application.md`. Resolve that path the same way. To see which shipped tasks exist, list `$janissary/ai/tasks/`.

**Running a script.** See [Running scripts](running-scripts.md#running-scripts).

## `$root` and `$workspace`

Janissary sets two more path variables beside `$janissary` on every process it spawns. `$root` is the project directory Janissary was launched for. That's the main checkout, not a workspace clone. `$workspace` is the directory that holds the project's workspace clones, `$root/.janissary/workspace`, so `$workspace/<name>` is the clone named `<name>`.

In a workspaced tab your working directory is your own clone under `$workspace`. Edit there, not under `$root`. The app writes paths in the same `$root/...` and `$workspace/<name>` forms in notifications and tab headers, and expanding the variable gives the real path.

Both are set with or without workspace isolation, and they replace any stale value inherited from another session. On a remote tab they're paths on the machine you're running on. Before a project is initialized, `$root` falls back to the current working directory.

They carry paths, not permissions. A sandboxed workspace can still write only inside its own clone, so don't use `$root` to reach around the sandbox.
