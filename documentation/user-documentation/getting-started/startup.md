# Starting the app

See [Installing](/user-documentation/getting-started/install) if you haven't installed Janissary yet. 


Run 
```
> janus
```
from the project directory.

<img class="agent-float" src="/agents/ekrem-south.png" alt="" />

`janus` starts the server in the background and hands your shell prompt straight back once it's ready. The terminal you launched from doesn't need to stay open, and closing it — or pressing `Ctrl+C` in it — no longer stops the app. Use [`janus stop`](#stopping-the-app) to shut it down.

Every launch opens the visible zsh [shell tab](/user-documentation/command-bar/shell#open-a-shell-tab) named `janus`, in the project directory. It also starts one hidden `system` shell in the same directory without a workspace. Use `tab focus system` to reveal it; closing it hides it again. Type `shell` in `janus`'s command bar to open another shell tab. Each launch clears the previous session's browser logs, Git-failure output, workspace clones, and remote file cache. Remote sessions you left parked, other than ones holding only an `agent` run, are reattached (see [Starting fresh](#starting-fresh) below).

If the required `janus` shell can't be started, the app doesn't start: the launch fails with `could not open the launch shell` and the reason. If only the hidden `system` shell fails, Janissary continues starting and posts `System shell could not start: <reason>.` in Notifications.

```
> janus ~/dev/my-project
> janus --port=4000 --no-open
> janus --help
```

The first form works against another directory. The second picks the port yourself and skips opening a window. The third prints usage and exits.

## Arguments

| Argument | What it does |
|---|---|
| `<project-dir>` | Target directory to work against (default: current directory). It must already exist. |

Only one directory is accepted. A word that isn't a flag or one of the commands below is read as the directory, so a mistyped command such as `janus stpo` fails with `invalid project directory: stpo is not a directory`. A second directory fails with `unexpected argument: <second one>`. `janus stop` and `janus init` take their own optional directory under the same rules. `janus remote-serve` is the exception, covered under [Commands](#commands).

## Commands

| Command | What it does |
|---|---|
| `janus stop [<project-dir>]` | Stop the running instance for a directory. See [Stopping the app](#stopping-the-app) below. |
| `janus init [<project-dir>]` | Scaffold a new project's `ai/` and `product/` directories. See [Creating a new project](/user-documentation/workflows/creating-a-new-project). |
| `janus remote-serve [<project-dir>]` | Serve this machine to a remote janissary over an ssh session. See [Remote agents](/user-documentation/advanced-agents/remote-agents). |

You never run `remote-serve` yourself. Another Janissary starts it over SSH and talks to it through that session. It runs attached, takes no instance lock, starts no server or window, writes no log, and `janus stop` can't reach it. It ends when the SSH session does. Its directory is a path on the remote machine. If you give one, that exact directory is the root. If you don't, it walks up from the SSH login directory to the first git repository. Either way the root needs an `origin` remote, and a root that doesn't have one is reported back to the Janissary that started it.

## Flags

| Flag | What it does |
|---|---|
| `--port=<n>` | Listen on port `n` (1–65535). `--port <n>` with a space works too. Without it, a free port is picked automatically. |
| `--no-open` | Start the server without opening the app window; prints the server URL to the terminal instead. |
| `--help` | Print usage and exit. |
| `--version` | Print the name and version and exit. |

`--help` and `--version` run attached and print straight to the terminal. They create nothing, start nothing, and open nothing, and both exit with code 0.

```
> janus --version
janissary 0.22.0
```

`--help` prints this:

```
Usage: janus [options] [<project-dir>]
       janus stop [<project-dir>]
       janus init [<project-dir>]
       janus remote-serve [<project-dir>]

A terminal UI shell with built-in commands and shell execution.

Arguments:
  <project-dir>  Target directory (default: current directory)

Commands:
  stop           Stop the running instance for a directory
  init           Scaffold the ai/ and product/ directory tree in a directory
  remote-serve   Serve this machine to a remote janissary over an ssh session

Options:
  --port=<n>     Port to listen on (default: auto)
  --no-open      Start the server without opening the app window
  --help         Show this help
  --version      Show version

Environment:
  JANUS_DEBUG=1  print stack traces on failure
```

Neither flag skips the argument checks. `janus --help --port=abc` and `janus --version nowhere` report the usage error below instead of printing anything.

## Usage errors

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

Usage errors don't carry the `failed to start` banner described under [Troubleshooting](#troubleshooting), because nothing was started. A bad flag in a real directory still leaves a new `localhost-<stamp>.log` under `.janissary/logs/server/`, since the launcher opens that file before it runs the server. A missing or invalid directory can't, so the launcher prints that message directly.

## Where the app opens

By default `janus` opens the app in a frameless Chrome window with no tabs or address bar. It uses the Chrome you have installed, or Chromium, Microsoft Edge, or Brave if Chrome isn't there. The window has its own profile under `.janissary/chrome`, so logins survive between launches.

If none of those browsers is installed, or the window can't be started, Janissary opens the URL in your default browser instead. It works the same way there, except that some sites that refuse to be embedded may not render in [page tabs](/user-documentation/tab-types/web-pages).

You do not sit on `Connecting…` while the session is up just because the first state arrived before the window was ready to show it. The window keeps the most recent state it received and shows your session as soon as it can display it.

`--no-open` opens nothing and prints the server's URL on its own line instead. The same URL is on the `__JANUS_URL__` line of `.janissary/logs/server/latest.log`, a link to the current run's log. The launcher repoints that link only after the server reports its URL, and the change is atomic, so the name always resolves to a log. Open it in any browser, and stop the server with `janus stop`.

## Stopping the app

<img class="agent-float left" src="/agents/hamza-south-east.png" alt="" />

Since a normal launch detaches into the background, closing the terminal doesn't stop it. Run this from the project directory instead:

```
> janus stop
```

It shuts down the instance running against the current directory. Pass a directory to stop an instance running elsewhere:

```
> janus stop <project-dir>
```

`janus stop` runs attached and prints straight to the terminal. It signals the running server to shut down gracefully, closing every open browser window before it exits. When it finds an instance it prints nothing. If nothing is running there, it prints `no running janus instance for <dir>` and exits without error. There being nothing to stop isn't a failure.

If the sandbox won't let `janus stop` signal the server, it leaves the server's process ID in `.janissary/stop-request` instead. The server checks that file every 200 ms and shuts down when it finds its own process ID there. A request naming a different process is removed and ignored, so stopping one project can't stop another. A new launch clears any leftover request before it boots.

Three other things shut the server down the same way:

- A `SIGINT` or `SIGTERM` sent to the server process. `janus stop` sends a `SIGTERM`, and the process ID is in `.janissary/lock`. Pressing `Ctrl+C` in the terminal you launched from sends nothing to it, because the server is detached.
- The `quit` command, which asks for confirmation first. See [`quit` and the confirmation dialog](/user-documentation/command-bar/commands#quit-and-the-confirmation-dialog).
- Closing the last app window, covered next.

On the way out the server closes the app window and releases the directory's lock only while it still holds this process's ID. If another launch has taken the lock over in the meantime, the server leaves it in place for that launch.

When the last window or browser tab showing the app goes away, the server waits one second and then shuts down, the same as `janus stop`. The pause is there so a page reload or a browser back-and-forward can reconnect without losing your session; if a window comes back within that second, the shutdown is cancelled. A reload that is still loading gets longer: while the replacement page is loading from the server, the wait restarts at thirty seconds, so a slow load on a busy machine finishes instead of losing the session to a blank page. Page-load requests never start that countdown on their own; only a disconnect does. If no window reconnects within that window, the server shuts down as usual. If you have the app open in two windows, closing one changes nothing.

## Starting fresh

Each launch starts fresh: browser logs, Git-failure output, workspace clones, and the remote file cache from the previous session are cleared. Harness captures, recordings, transcripts, and server logs stay on disk and are swept by age at startup instead; see [App configuration](/user-documentation/getting-started/configuration) for `logRetentionInDays`, the setting that controls how long they're kept. A remote host runs the same age-based sweeps for its own project root when `janus remote-serve` settles it, using that host's own `logRetentionInDays`, and it clears no per-run directories, since a live session may own one. See [Remote shells and harnesses](/user-documentation/advanced-agents/remote-agents#lifecycle). The local tabs you had open, along with the transcripts and command history you saw in them, are gone, as are their tab-owned scheduled commands. Project system schedules persist across launches; see [Project system schedules](/user-documentation/automation/scheduling#project-system-schedules). The launch opens the same single `janus` shell tab every launch does.

Detached remote sessions are the exception. Every launch tries each eligible parked remote session independently and opens its tabs as the host answers: surviving remote shell and harness tabs are restored, and remote agent tabs aren't. Remote shells return on their existing PTYs with their last working directories. A host that refuses the attach or has nothing running is marked terminated; a host that can't be reached stays listed as detached in [Sessions](/user-documentation/tab-types/sessions), with the failure on its row and **Attach** available to try again. One unreachable host never holds up the rest. See [Coming back after a restart](/user-documentation/advanced-agents/remote-agents#coming-back-after-a-restart) for the full restore behavior.

<img class="agent-float" src="/agents/mahir-south-west.png" alt="" />

## Troubleshooting

Since a normal launch doesn't print to the terminal, read `.janissary/logs/server/latest.log` for anything the server would otherwise have shown. That path is a link to the current run's log, and its target is the bare per-run filename, not an absolute path, so the link still resolves if you move the project directory. Each launch writes its own file, named `localhost-<stamp>.log`. The stamp is the UTC launch time in ISO form with every `:` and `.` replaced by `-`. A launch at 15:04:05.123 UTC on 2026-11-23 writes `localhost-2026-11-23T15-04-05-123Z.log`. If that name is already taken, the launcher advances the timestamp by one millisecond and tries again, so a second launch in the same millisecond never truncates the first launch's log. At each launch Janissary deletes regular `.log` files directly inside this directory that are older than `logRetentionInDays` days. It keeps at least the last hour before launch, even when the setting is `0`. The `latest.log` link is skipped because it is a symbolic link, and the sweep leaves subdirectories in place. Each directory Janissary sweeps at launch runs on its own, so a failure in one directory does not stop the others. Server logs are still written and swept when `logEnabled` is `false`. Janissary never writes to, moves, or sweeps away an existing `.janissary/logs/server.log` left by an earlier version. A launch that fails or is refused before the server is ready never repoints the link, so its own `localhost-<stamp>.log` holds the failure. When the server exits before reporting ready, the tail of that file, up to the last couple of hundred lines, is printed to your terminal before `janus` exits with the server's own code, so the reason is usually already on screen and you don't have to go looking for it.

If the link can't be updated, `janus` prints `warning: could not update <project-dir>/.janissary/logs/server/latest.log: <reason>` once and still starts the app. Here `<project-dir>` is the absolute path to your project. `<reason>` is the error, or `not a symbolic link` when a regular file or directory is using that name. Whatever was at the path is left as it was.

If startup fails, the message opens with the app name and version, as in `janissary 0.22.0 — failed to start: <reason>`, so any report you share says which build it came from. Four failures also say what to do next. Any other failure shows the underlying error's own message after the banner and nothing more. The four you're most likely to see:

- **The port is already in use** — something else is listening on the port you asked for. Pick another with `--port=<n>`, or drop `--port` entirely and let the app choose a free one.
- **Another instance is already running here** — a second `janus` launched against the same directory as a still-running instance is rejected with the live process's ID. Run `janus <dir>` to start a second instance against a different directory. The message also tells you how to clear a lock left behind by an instance that is no longer running: delete `.janissary/lock` in that directory. Check the ID it names first. An instance that was killed hard usually hands its lock to the next launch on its own, so this only comes up when that ID is genuinely alive. A lock that records no usable process ID at all counts as stale too, whether the file is empty, holds `0`, holds a negative number, or holds something that isn't a number: the next launch takes it over instead of refusing, and `janus stop` reports that there is nothing to stop rather than signalling anything. Two launches against one directory at the same moment are settled by taking the lock in a single step, so one of them starts and the other is refused with the process ID of the one that won. A recorded process ID you cannot signal is taken over only when the owner check positively shows it belongs to another account, so two instances under different accounts sharing one project directory can both run in that case and will fight over that directory's saved state. If the owner check cannot be read, Janissary treats the lock as held and refuses the second launch, even when a sandbox is what denied the signal probe for a process your own account owns.
- **Permission denied binding to the port** — ports below 1024 need elevated privileges. Pick one above 1024 with `--port=<n>`.
- **The web UI bundle is missing** — you're running from a source checkout whose web assets were never built. Run `npm run build:web`, or `npm start`, which builds first.

If the server never reports itself ready within 20 seconds, the launcher stops waiting, kills it, prints `failed to start: timed out waiting for the server`, and exits with code 1.

For a failure you can't place from the message alone, set `JANUS_DEBUG=1` and launch again. The full stack trace is printed after the message, in the terminal and in the log:

```
JANUS_DEBUG=1 janus
```

## Configuration

Settings live in `.janissary/config.json` inside the directory you launch from; `janus init` or your first launch creates a default file. See [App configuration](/user-documentation/getting-started/configuration) for every setting, its default, and what happens when a value is invalid. You can change `theme` and `syntaxTheme` while the app is running; edit the other settings in the file.
