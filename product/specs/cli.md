# Command-line interface

`janus [options] [<project-dir>]` — a terminal UI shell with built-in commands and shell execution.

### Arguments

| Argument | Type | Default | Description |
| -------- | ---- | ------- | ----------- |
| `<project-dir>` | string (path) | current directory | Target project directory to work against. |

### Commands

| Command | Description |
| ------- | ----------- |
| `janus stop [<project-dir>]` | Stop the running instance for a directory. See "Stopping a running instance" below. |
| `janus init [<project-dir>]` | Scaffold the `ai/` and `product/` directory tree in a directory. See "Scaffolding a new project" below. |
| `janus remote-serve [<project-dir>]` | Serve this machine to a remote janissary over an ssh session. See "Serving a remote janissary" below. |

### Flags

| Flag | Type | Default | Description |
| ---- | ---- | ------- | ----------- |
| `--port=<n>` | string (numeric) | auto | Port for the HTTP server to listen on. |
| `--no-open` | boolean | `false` | Start the server without opening the app window. |
| `--help` | boolean | `false` | Print usage text to stdout and exit 0. |
| `--version` | boolean | `false` | Print the application name and version to stdout and exit 0. |

### `--help`

Prints the usage summary to stdout and exits immediately with code 0. No side effects: the `.janissary/` directory is not created, no state is cleared, no server is started, and no browser window is opened.

### `--version`

Prints `<name> <version>` (read from `package.json` at runtime) to stdout and exits immediately with code 0. No side effects, same as `--help`.

### Usage errors

Unknown flags, malformed flags (e.g. bare `--port` with no value), invalid `--port` values (non-integer, out of range 1–65535), more than one positional argument, and a `<project-dir>` path that does not exist or is not a directory are rejected before the server starts. The error message is printed to stderr followed by a pointer to `--help`, and the process exits with code 2.

### Startup failures

When `janus` fails to start, the failed-to-start banner `<name> <version> — failed to start: <reason>` (so every report is self-identifying) followed by guidance on what to do next is written to both the run's own log and the terminal, and the launcher exits with the server's own exit code (1 for startup failures, 2 for CLI usage errors). Even a launch that fails before readiness, including one refused by the instance lock or stopped by a usage error, keeps its own per-run log under `.janissary/logs/server/`. These failures are recognized specifically:

- The requested port is already in use: the message names the port and suggests picking another with `--port=<n>` or omitting `--port` to choose one automatically.
- The web UI bundle is missing (a dev checkout where the web assets have not been built): the message points at `npm run build:web` or `npm start`.
- Another `janus` instance is already running against the same target directory: the message names the directory and the live process ID, suggests `janus <other-directory>` to run a second instance elsewhere, and names the lock file's path with instructions to delete it if the user is sure no other instance is actually running.

Any other failure falls back to the underlying error's message with the same banner. Setting the `JANUS_DEBUG=1` environment variable additionally prints the full stack trace after the message (also captured in the log).

### Startup sequence

For a normal launch (not `--help`, `--version`, or `stop`), the `janus` command detaches the server into the background and returns the shell prompt as soon as the server is ready, redirecting all of its output to a new `.janissary/logs/server/localhost-<stamp>.log` instead of the terminal. Each launch gets its own file: `<stamp>` is the UTC ISO launch time with every `:` and `.` replaced by `-`, so a launch starting at 15:04:05.123 UTC on 2026-11-23 writes `localhost-2026-11-23T15-04-05-123Z.log`. If that name is already taken, the launcher advances the timestamp by one millisecond and tries again, so a second launch in the same millisecond never truncates the first one's log. `--help`, `--version`, and `stop` run attached, printing straight to the terminal (see their own sections). So does a launch whose `<project-dir>` is missing or is not a directory: the launcher (`bin/janus.mjs`) has nowhere to put the log, so it runs the server attached instead of creating the path, and the server's own argument parsing reports the usage error above and exits 2 before anything is written. No `.janissary/` tree is created at or above a missing path.

The detached server itself boots the full application against its target directory (the current directory, or the resolved `<project-dir>` argument):

1. Acquire an instance lock on the target directory, failing fast if another live `janus` process already holds it. A recorded process ID the current user cannot signal is stale and taken over only when the owner query positively shows it belongs to another account, since a recycled process ID owned by another account cannot be the instance that recorded it. A process owned by the current user is still live even when a sandbox denies the signal probe or the process-table owner query, so its lock is held and the second launch is refused; an owner query that cannot be read is not evidence of another account. A lock file that does not record a valid process ID — empty, zero, negative, or not a number, as a crash mid-write can leave it — is likewise stale and taken over, and is never probed or signalled. The lock is created in one exclusive step, so of two instances started against the same directory at the same moment, only one runs and the other is refused.
2. Initialize `.janissary/` subdirectories (database, profiles, workspace, the harness capture, recording, server log, and harness and shell transcript directories that are kept across launches, and the per-run browser directory).
3. Start the transcript logger.
4. Load application config from `.janissary/config.json`.
5. Clear the per-run directories and the workspace directory. Then start the background sweep that deletes captures, recordings, and transcripts older than `logRetentionInDays` days, memory stores whose newest file is older than `logRetentionInDays` days (a store is removed as one unit; see [[agent-memory]] § Retention), and server logs older than the earlier of `logRetentionInDays` days and one hour before launch (see [[state-directory]] and [[application-config]]). For server logs the sweep looks only at regular `.log` files directly inside `.janissary/logs/server/`; the `latest.log` symlink, subdirectories, and files elsewhere are left alone. Startup does not wait for it.
6. Open and validate the live `janus` launch shell (see `tabs.md`), failing the start when it cannot be opened. Attempt the hidden `system` shell after `janus`; a failure posts a startup-failure notification but does not stop the server. Load project system schedules and recover missed entries after shell preparation, then start the scheduler. Reattach parked remote sessions (see `sessions-tab.md`) without waiting for them, and start the HTTP server (on the requested port, or an ephemeral port if none given).
7. Write the server URL (`__JANUS_URL__ <url>`) and a human-readable banner to the log.
8. Unless `--no-open`: open the app in a Chrome app window (or the default browser if no system Chrome is found).
9. Register signal handlers for graceful shutdown (SIGINT, SIGTERM), app window cleanup, and instance lock release on exit.

The launcher watches only the new run's own log for the `__JANUS_URL__` line written by the server it just started, reading from the start of that fresh file. Because each launch creates an empty file of its own, the only `__JANUS_URL__` line the launcher can see comes from the server it started, never from an earlier run. Once that line appears, the launcher repoints `latest.log` as described below, then exits 0 and prints nothing to the terminal, except under `--no-open`, where it prints the new server's URL alone on a line to stdout, since no window opens to carry the session visually. If the server exits before that line appears, the launcher relays the tail of what that server wrote to its own log to the terminal and exits with the server's own exit code. If neither happens within 20 seconds, the launcher kills the detached server's process group, prints exactly `failed to start: timed out waiting for the server` to stderr, and exits 1.

Each launch's `.janissary/logs/server/localhost-<stamp>.log` captures everything the server would otherwise have printed to stdout/stderr: the `__JANUS_URL__` URL banner, the human-readable banner, non-fatal warnings (invalid config/agent-names/known-models files, extension load failures), and, on a startup failure, the failed-to-start banner. These logs are kept across launches and swept by age, not truncated, under the retention rules in [[application-config]] and [[state-directory]]. They are written and swept whether `logEnabled` is true or false. An existing `.janissary/logs/server.log` left by an earlier version is never written, moved, or reaped.

`.janissary/logs/server/latest.log` is a symbolic link to the current run's log. Its target is the bare per-run filename, such as `localhost-2026-11-23T15-04-05-123Z.log`, not an absolute path, so the link still resolves if the project directory is moved. The launcher repoints it only after the new server's `__JANUS_URL__` line appears. A launch that fails or is refused before readiness leaves `latest.log` pointing where it pointed before. The link is replaced atomically, so a reader never finds the name missing between two runs.

When `latest.log` can't be updated, the launcher prints exactly one line to stderr: `warning: could not update <project-dir>/.janissary/logs/server/latest.log: <reason>`. Here `<project-dir>` is the absolute project directory and `<reason>` is the underlying error's message, or exactly `not a symbolic link` when a regular file or directory holds the name. The launch still succeeds, and whatever was at that path is left as it was.

Because the server is detached, Ctrl+C on the launcher no longer stops it (the launcher has already exited by the time a user could press it). Use `janus stop` to shut down a running instance.

### Chrome app window warnings

If Chrome reports an error while loading the bundled extension, the startup log preserves the characters in Chrome's message even when a character arrives in parts.

### Shutdown sequence

Shutdown is triggered by any of:
- SIGINT or SIGTERM
- The `quit` command from a connected client
- Closing the last browser window or tab (all WebSocket clients disconnect and none reconnect during the one-second grace period, and no replacement page is still loading from this server)
- A stop request left in the instance's own `.janissary/` by `janus stop` when the sandbox denies signals to detached processes

A window releases its own connection as it goes away rather than leaving the browser to tear the socket down incidentally, so the disconnect that triggers shutdown is prompt and does not vary with how a given browser unloads a page.

When the last client disconnects, the server waits one second before beginning shutdown so a browser history restore can reconnect without losing the running session. A new client during that grace period cancels the pending shutdown. A replacement page that is already loading from this server extends the wait instead: while the countdown is pending, each page-load request restarts it at thirty seconds, and only a full thirty seconds without a connecting client after the last such request begins shutdown. Page-load requests alone never start the countdown. Once shutdown begins, the server broadcasts a `bye` event to all connected browser windows (telling them to close), waits 100 ms for them to shut down, then closes the HTTP server and WebSocket connections, and exits. On exit, the Chrome app window is killed and the instance lock is released.

### Stopping a running instance

`janus stop [<project-dir>]` runs attached, printing straight to the terminal. It reads the instance lock (`.janissary/lock`) for the target directory (current directory by default) and, if the recorded process ID is alive, sends it SIGTERM — triggering the same graceful shutdown sequence above. When the sandbox denies that signal with `EPERM`, stop instead writes a stop request to `.janissary/stop-request` under the target directory, holding the recorded process ID. The running server checks that file every 200 ms, removes it, and takes its own graceful shutdown path only when it names that server's process ID; a request naming any other process is removed and ignored. Because the request lives under the target directory and carries the pid, one project's stop cannot end another's server. A new launch clears any leftover request before it boots, and no network route, token, or bind address is involved. A process owned by the current user counts as alive even when a sandbox denies the signal probe or the process-table owner query. If no lock file exists for that directory, the lock file does not record a valid process ID, or the recorded process is no longer alive — or is alive but is positively shown to belong to another account, and so is not the instance the lock names — it prints `no running janus instance for <dir>` and exits 0 (there being nothing to stop is not an error). A signal failure other than `EPERM` still fails with the usual failed-to-start banner.

### Scaffolding a new project

`janus init [<project-dir>]` runs attached, printing straight to the terminal, the same as `stop`. It creates the standard `ai/` and `product/` directory tree (`ai/guidelines`, `ai/personas`, `ai/tasks`, `product/backlog`, `product/plans/draft`, `product/plans/ready`, `product/plans/complete`, `product/plans/deferred`, `product/specs`) in the target directory (current directory by default), creating parent directories as needed. `product/backlog/` is seeded with the six standard backlog files (`bugs.md`, `chores.md`, `documentation.md`, `features.md`, `issues.md`, `technical-debt.md`), each containing the standard `ready`/`development`/`deferred`/`declined` section structure with empty sections. It installs the standard `.codex/` and `.claude/` configuration files; those standard files are overwritten on every run, while unrelated custom files in those directories are preserved. The standard codex configuration marks `GH_TOKEN` and `GITHUB_TOKEN` as included in codex's shell environment policy, so a GitHub token in the environment stays visible to the commands codex runs instead of being dropped by codex's default exclusions on credential-shaped variable names. The standard Claude Code configuration disables session recaps on every run of `janus init`. The standard claude configuration disables commit attribution text, so commits claude makes in the project carry no `Co-Authored-By` trailer. The standard claude configuration also pre-approves every tool of the `janissary` MCP server through the `mcp__janissary` rule, so a claude harness calling the question tool raises no permission prompt. Every directory that is still empty once the tree and backlog files exist gets a `.gitkeep` file so git tracks it. It also keeps `.janissary/` state, such as tokens, logs, and workspaces, out of commits: it creates a `.gitignore` in the target directory, or adds to the end of an existing one, with rules that ignore everything in `.janissary/` except `launcher.json`. Existing `.gitignore` content is never changed or removed, and a file that already has a line ignoring the whole `.janissary/` directory is left exactly as it is. It installs `.janissary/known-models.json` with the bundled model catalog (see [[models-tab]]) unless that file already exists, in which case it is left exactly as it is, without a question. It installs `.janissary/config.json` with the same default settings a first launch writes (see [[application-config]]). When that file already exists, it asks `.janissary/config.json already exists. Overwrite it with the default settings? [y/N]` before it writes anything, so interrupting the question leaves the project unchanged. Only `y` or `yes`, in any letter case, replaces the file; any other answer, an empty one, or the end of input keeps it exactly as it was. When standard input is not a terminal, it does not ask and keeps the existing file. Running `init` again against a directory that already has some or all of the scaffold in place is safe — existing directories and backlog files are left alone, apart from refreshing the standard configuration files. It prints the list of directories created, a line saying the standard configurations were installed, a line saying `.gitignore` keeps `.janissary/` state out of commits, and a line saying whether `config.json` was installed, overwritten, or kept.

It then offers to commit its files. When the target directory is in a git repository and any file `init` can write is uncommitted, it lists those files under `Not committed yet:` and asks `Commit these files to git? [y/N]`. Ignored files, such as `config.json`, are not listed. A tracked file that already had uncommitted changes before `init` ran is left out too, so a user's unfinished edits are never committed. On `y` or `yes`, in any letter case, it makes one commit with the message `chore: add Janissary project files` that holds only the listed files, and prints `Committed the init files.` Anything else the user has staged stays staged and out of that commit. It never pushes. On any other answer it commits and stages nothing and prints `Left the init files uncommitted.`; a later `init` offers the files again. If git refuses the commit, it prints `Could not commit the init files:` with git's message and unstages the files. It does not ask when standard input is not a terminal or has ended, when there is nothing to commit, or when the directory is not in a git repository. `init` exits 0 in all of these cases.

The standard Codex configuration retains on-request approval and full-access sandbox defaults without emitting a warning about an ignored `sandbox_permissions` setting. Initializing a new project or refreshing an existing project's standard configuration omits that unsupported setting.

### Serving a remote janissary

`janus remote-serve [<project-dir>]` runs attached, like `stop` and `init`, but for a different
reason: it *is* the session. It is started by another janissary over ssh, and its stdin and stdout
are the channel that janissary drives it over — so it is never detached and its output is never
redirected to a log file. It takes no instance lock, starts no HTTP server, opens no window, writes
no per-run server log, and is not addressable by `janus stop`; it lives and dies with its
ssh session.

With a directory argument it is rooted exactly there, with no upward walk; without one it walks up
from the ssh login directory looking for a git repository. Either way the root must be a git
repository with an `origin` remote, and a root that is not reports the problem back to the janissary
that started it and exits non-zero. Running it by hand from a terminal is not useful. See
`product/specs/remote-server.md`.

### Project directory scope

The resolved target directory (from `<project-dir>`, or the current directory) serves as the default root for all shell commands, harness tabs, file-navigator roots, and workspace-clone detection throughout the session. The `$root` path token and path-abbreviation display are anchored to this directory.
