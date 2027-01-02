# Starting the app in depth

This page covers every argument, command, and flag of `janus`, and what happens when the app starts and stops. If you're new to Janissary, start with [Starting the app](/user-documentation/getting-started/startup). If a launch fails, see [Troubleshooting startup](/user-documentation/in-depth/startup-troubleshooting).

```
> janus ~/dev/my-project
> janus --port=4000 --no-open
> janus --help
```

The first form works against another directory. The second picks the port yourself and skips opening a window. The third prints usage and exits.

## What a launch does

<img class="agent-float" src="/agents/ekrem-south.png" alt="" />

`janus` starts the server in the background and hands your shell prompt straight back once it's ready. The terminal you launched from doesn't need to stay open, and closing it — or pressing `Ctrl+C` in it — no longer stops the app. Use [`janus stop`](#stopping-the-app) to shut it down.

Every launch opens the visible zsh [shell tab](/user-documentation/command-bar/shell#open-a-shell-tab) named `janus`, in the project directory. It also starts one hidden `system` shell in the same directory without a workspace. Use `tab focus system` to reveal it; closing it hides it again. Type `shell` in `janus`'s command bar to open another shell tab. Each launch clears the previous session's browser logs, Git-failure output, workspace clones, and remote file cache. Remote sessions you left parked, other than ones holding only an `agent` run, are reattached (see [Starting fresh](#starting-fresh)).

## Arguments

| Argument | What it does |
|---|---|
| `<project-dir>` | Target directory to work against (default: current directory). It must already exist. |

Only one directory is accepted. A word that isn't a flag or one of the commands below is read as the directory, so a mistyped command such as `janus stpo` fails with `invalid project directory: stpo is not a directory`. A second directory fails with `unexpected argument: <second one>`. `janus stop` and `janus init` take their own optional directory under the same rules. `janus remote-serve` is the exception, covered under [Commands](#commands).

## Commands

| Command | What it does |
|---|---|
| `janus stop [<project-dir>]` | Stop the running instance for a directory. See [Stopping the app](#stopping-the-app). |
| `janus init [<project-dir>]` | Scaffold a new project's `ai/` and `product/` directories. See [Creating a new project](/user-documentation/in-depth/creating-a-new-project). |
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

Neither flag skips the argument checks. `janus --help --port=abc` and `janus --version nowhere` report a [usage error](/user-documentation/in-depth/startup-troubleshooting#usage-errors) instead of printing anything.

## Where the app opens

By default `janus` opens the app in a frameless Chrome window with no tabs or address bar. It uses the Chrome you have installed, or Chromium, Microsoft Edge, or Brave if Chrome isn't there. The window has its own profile under `.janissary/chrome`, so logins survive between launches.

If none of those browsers is installed, or the window can't be started, Janissary opens the URL in your default browser instead. It works the same way there, except that some sites that refuse to be embedded may not render in [browser tabs](/user-documentation/tab-types/browser-tab).

You do not sit on `Connecting…` while the session is up just because the first state arrived before the window was ready to show it. The window keeps the most recent state it received and shows your session as soon as it can display it.

`--no-open` opens nothing and prints the server's URL on its own line instead. The same URL is on the `__JANUS_URL__` line of `.janissary/logs/server/latest.log`, a link to the current run's log. The launcher repoints that link only after the server reports its URL, and the change is atomic, so the name always resolves to a log. Open it in any browser, and stop the server with `janus stop`.

## Running several projects

Each project directory runs its own instance of Janissary, with its own server, port, and app window. Start one per directory:

```
> janus ~/dev/taco-site
> janus ~/dev/cookbook
```

Each instance picks a free port, so they don't collide unless you give two of them the same `--port`. Settings, logs, the window's browser profile, and workspace clones live under that project's own `.janissary/` directory. The global [command history](/user-documentation/command-bar/history) is shared by every instance, in `~/.janissary/history.json`, as are any roles, hosts, launcher entries, and tokens you keep in your home directory. The window title reads `Janissary (<version>): <project-dir>`.

Only one instance can run against a directory. Each holds a lock in `.janissary/lock`, and a second launch there is refused with the running process's ID. See [Startup failures](/user-documentation/in-depth/startup-troubleshooting#startup-failures) for that message and for clearing a lock left behind.

`janus stop` stops only the instance for the directory you run it in, or the one you name. To stop them all, run it once for each project.

## Stopping the app

<img class="agent-float left" src="/agents/hamza-south-east.png" alt="" />

A normal launch runs in the background, so closing the terminal doesn't stop it. Run this from the project directory instead:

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

<img class="agent-float" src="/agents/mahir-south-west.png" alt="" />

Each launch starts fresh: browser logs, Git-failure output, workspace clones, and the remote file cache from the previous session are cleared. Harness captures, recordings, transcripts, and server logs stay on disk and are swept by age at startup instead; see [App configuration](/user-documentation/in-depth/configuration) for `logRetentionInDays`, the setting that controls how long they're kept. A remote host runs the same age-based sweeps for its own project root when `janus remote-serve` settles it, using that host's own `logRetentionInDays`, and it clears no per-run directories, since a live session may own one. See [Remote shells and harnesses](/user-documentation/advanced-agents/remote-agents#lifecycle). The local tabs you had open, along with the transcripts and command history you saw in them, are gone, as are their tab-owned scheduled commands. Project system schedules persist across launches; see [Project system schedules](/user-documentation/command-bar/scheduling#project-system-schedules). The launch opens the same single `janus` shell tab every launch does.

Detached remote sessions are the exception. Every launch tries each eligible parked remote session independently and opens its tabs as the host answers: surviving remote shell and harness tabs are restored, and remote agent tabs aren't. Remote shells return on their existing PTYs with their last working directories. A host that refuses the attach or has nothing running is marked terminated; a host that can't be reached stays listed as detached in [Sessions](/user-documentation/tab-types/sessions), with the failure on its row and **Attach** available to try again. One unreachable host never holds up the rest. See [Coming back after a restart](/user-documentation/advanced-agents/remote-agents#coming-back-after-a-restart) for the full restore behavior.
