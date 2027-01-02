# Troubleshooting startup

Find out why Janissary didn't start and what to do about it. This page covers the server log, the most common startup failures, and the errors for a mistyped command. To learn how a normal launch works, see [Starting the app](/user-documentation/getting-started/startup).

## Read the server log

<img class="agent-float" src="/agents/tahir-south-west.png" alt="" />

Since a normal launch doesn't print to the terminal, read `.janissary/logs/server/latest.log` for anything the server would otherwise have shown. That path is a link to the current run's log, and its target is the bare per-run filename, not an absolute path, so the link still resolves if you move the project directory.

Each launch writes its own file, named `localhost-<stamp>.log`. The stamp is the UTC launch time in ISO form with every `:` and `.` replaced by `-`. A launch at 15:04:05.123 UTC on 2026-11-23 writes `localhost-2026-11-23T15-04-05-123Z.log`. If that name is already taken, the launcher advances the timestamp by one millisecond and tries again, so a second launch in the same millisecond never truncates the first launch's log.

At each launch Janissary deletes regular `.log` files directly inside this directory that are older than `logRetentionInDays` days. It keeps at least the last hour before launch, even when the setting is `0`. The `latest.log` link is skipped because it is a symbolic link, and the sweep leaves subdirectories in place. Each directory Janissary sweeps at launch runs on its own, so a failure in one directory does not stop the others. Server logs are still written and swept when `logEnabled` is `false`. Janissary never writes to, moves, or sweeps away an existing `.janissary/logs/server.log` left by an earlier version.

A launch that fails or is refused before the server is ready never repoints the link, so its own `localhost-<stamp>.log` holds the failure. When the server exits before reporting ready, the tail of that file, up to the last couple of hundred lines, is printed to your terminal before `janus` exits with the server's own code, so the reason is usually already on screen and you don't have to go looking for it.

If the link can't be updated, `janus` prints `warning: could not update <project-dir>/.janissary/logs/server/latest.log: <reason>` once and still starts the app. Here `<project-dir>` is the absolute path to your project. `<reason>` is the error, or `not a symbolic link` when a regular file or directory is using that name. Whatever was at the path is left as it was.

## Startup failures

<img class="agent-float left" src="/agents/dogan-south-east.png" alt="" />

If startup fails, the message opens with the app name and version, as in `janissary 0.22.0 — failed to start: <reason>`, so any report you share says which build it came from. Four failures also say what to do next. Any other failure shows the underlying error's own message after the banner and nothing more. The four you're most likely to see:

- **The port is already in use** — something else is listening on the port you asked for. Pick another with `--port=<n>`, or drop `--port` entirely and let the app choose a free one.
- **Another instance is already running here** — a second `janus` launched against the same directory as a still-running instance is rejected with the live process's ID. Run `janus <dir>` to start a second instance against a different directory. The message also tells you how to clear a lock left behind by an instance that is no longer running: delete `.janissary/lock` in that directory. Check the ID it names first. An instance that was killed hard usually hands its lock to the next launch on its own, so this only comes up when that ID is genuinely alive. A lock that records no usable process ID at all counts as stale too, whether the file is empty, holds `0`, holds a negative number, or holds something that isn't a number: the next launch takes it over instead of refusing, and `janus stop` reports that there is nothing to stop rather than signalling anything. Two launches against one directory at the same moment are settled by taking the lock in a single step, so one of them starts and the other is refused with the process ID of the one that won. A recorded process ID you cannot signal is taken over only when the owner check positively shows it belongs to another account, so two instances under different accounts sharing one project directory can both run in that case and will fight over that directory's saved state. If the owner check cannot be read, Janissary treats the lock as held and refuses the second launch, even when a sandbox is what denied the signal probe for a process your own account owns.
- **Permission denied binding to the port** — ports below 1024 need elevated privileges. Pick one above 1024 with `--port=<n>`.
- **The web UI bundle is missing** — you're running from a source checkout whose web assets were never built. Run `npm run build:web`, or `npm start`, which builds first.

## Shells that can't start

If the required `janus` shell can't be started, the app doesn't start: the launch fails with `could not open the launch shell` and the reason. If only the hidden `system` shell fails, Janissary continues starting and posts `System shell could not start: <reason>.` in Notifications.

## Startup timeout

If the server never reports itself ready within 20 seconds, the launcher stops waiting, kills it, prints `failed to start: timed out waiting for the server`, and exits with code 1.

## Print a stack trace

For a failure you can't place from the message alone, set `JANUS_DEBUG=1` and launch again. The full stack trace is printed after the message, in the terminal and in the log:

```
JANUS_DEBUG=1 janus
```

## Usage errors

<img class="agent-float" src="/agents/cavus-south.png" alt="" />

A mistyped flag, a bare `--port` with no value, a port that isn't a whole number from 1 to 65535, a second directory, or a `<project-dir>` that doesn't exist or isn't a directory stops the launch before any server starts. The message goes to your terminal, followed by a pointer to `--help`, and the exit code is 2:

```
> janus --port=99999
invalid --port value: 99999
Try 'janus --help' for more information.
```

The other messages you can see:

- `Unknown option '--bogus'. …` for a flag Janissary doesn't have. The rest of that sentence is Node's own advice about arguments that start with a dash.
- `Option '--port <value>' argument missing` for `--port` with nothing after it.
- `Option '--no-open' does not take an argument` for `--no-open=1`. The same goes for `--help` and `--version`.
- `invalid project directory: <dir> is not a directory` for a path that doesn't exist or is a file. `janus` doesn't create it for you.
- `unexpected argument: <dir>` for a second directory.

Usage errors don't carry the `failed to start` banner described under [Startup failures](#startup-failures), because nothing was started. A bad flag in a real directory still leaves a new `localhost-<stamp>.log` under `.janissary/logs/server/`, since the launcher opens that file before it runs the server. A missing or invalid directory can't, so the launcher prints that message directly.
