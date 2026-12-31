# Remote shells and harnesses

<img class="agent-float" src="/agents/orhan-south-east.png" alt="" />

Add `on <address>` to a `shell` or `harness` command and the tab runs on another machine instead of yours:

```
harness claude on devbox
shell bekir on admin@devbox
harness claude as build on devbox with fix the tests
```

Janissary opens one SSH session to that host, clones a workspace there from the host's own copy of the repository, and runs the shell or harness inside it. The tab behaves like a local one in every other way: same label, same busy dot, same `send`, capture, recording, and monitoring. The one visible difference is a chip with the host name at the left of the tab's metadata row, ahead of the working directory. A shell tab's row shows the clone as `$workspace/<name>` (with anything inside it as `$workspace/<name>/<rest>`) — the same symbol a local workspaced tab uses — while a harness tab names its clone on its 📦 flag's tooltip (`Workspace: <name>`) and shows no workspace text in its row. Until the host reports the workspace ready, the row also shows the same spinning "Provisioning workspace" icon a local clone does.

The clause can appear anywhere among the other options, and it isn't case sensitive. An `on` that falls inside a `with <prompt>` clause is part of the prompt, not a clause, because the prompt is separated out before any option is read.

## Address forms

The address is a single token, `[user@]host[:path]`.

| You type | Where it runs |
| --- | --- |
| `on devbox` | `devbox`, in the first git repository found by walking up from your SSH login directory |
| `on admin@devbox` | `devbox`, signed in as `admin` |
| `on devbox:/srv/proj` | `devbox`, in `/srv/proj` |
| `on admin@devbox:~/dev/proj` | both |

Everything after the first colon is a path, never a port. A trailing `:2222` names a directory called `2222`.

A bare name that matches a saved host resolves to that host's saved user, host, port, and path before the launch starts. A host saved as `Lab` pointing at `ops@lab.local:2222` with path `~/work` means `on Lab` runs there, with no `Host` alias needed just to carry the port. The match ignores case. A saved name is read as the address even when it looks like a keyword or option, so a host named `with`, `as`, `in`, or `--offline`, or one containing `with` such as `build-with-ssh`, still lands after `on` instead of becoming a prompt delimiter, a tab label, a group clause, or a flag. A real `with <prompt>` after the address still works. The name reaches SSH as an operand rather than an option, so a saved name starting with a hyphen is a destination too. When the saved host has no path, the remote finds its project root by walking up from the SSH login directory, the same as a typed host without a path. The [`hosts` command reference](/user-documentation/command-reference/hosts) covers saving hosts.

The saved endpoint stays fixed for the life of the launch. Your first connection, every automatic retry after a dropped transport, and a retry under a different tab label all use the same user, host, port, and path, even if you edit the saved host in between. A capture query for a parked session reconnects with what was recorded at launch. Janissary also records the port and saved name when you launch through a saved host, so Attach, Terminate, and a parked capture keep using them even if you later change or delete the host entry.

An address you type with `@` or `:` is always used as written, so the saved hosts are never consulted. `on devbox:/srv/proj` keeps that path, and a trailing `:2222` is still a directory name. An unmatched name or an unusable hosts catalog falls back to a plain host name, which SSH resolves the way it always does. After `on`, completion offers saved host names for `shell`, `harness`, and `agent` commands.

The typed address takes no SSH options at all. No ports, no identity files, no jump hosts. A saved host can carry a port; otherwise give a host that needs those options a `Host` alias in your `~/.ssh/config` and name the alias instead:

```
harness claude on my-devbox
```

Addresses accept letters, digits, and `. - _ / ~`, plus `@` in the host part and the one `:` separator. Anything else is refused by name rather than escaped, since an address can come from a [profile](/user-documentation/automation/profiles) on disk as well as from something you just typed:

```
Invalid remote address "dev box". Use [user@]host[:path] with letters, digits, and . - _ / ~ only.
```

An `on` with nothing after it gives you `Usage: on <[user@]host[:path]>.`

## What the remote needs

Two things, both set up ahead of time:

- `janus` on the remote account's `PATH`. Nothing is shipped over the connection, so the remote is a normal janissary install, not something Janissary uploads. Janissary runs `janus remote-serve` there through your own login shell, so a `janus` installed by a version manager such as nvm is found the same way it is when you SSH in and type the command yourself.
- A git repository with an `origin` remote at the path you named, or above your SSH login directory when you named no path.

A path you name is used exactly as given, with no walk upward from it. `on devbox:/tmp` fails with `Cannot launch "<name>": /tmp on devbox is not a git repository.` rather than searching above `/tmp` for one. Your remote home directory is the one exception. If `on devbox:~` names a home directory that isn't a git repository, it's treated like naming no path, so a missing clone can be offered there (see [When the host has no clone of the project](#when-the-host-has-no-clone-of-the-project)).

## Sign in through the tab

<img class="agent-float left" src="/agents/malik-south-west.png" alt="" />

Janissary first checks the name against your open tabs and the [Sessions](/user-documentation/tab-types/sessions) list. A name you typed that's already taken is refused, and no tab opens. Otherwise the tab opens right away, before the host has checked anything, and shows the live SSH session as its body. Whatever SSH asks for appears there: a password, a key passphrase, host key verification, a 2FA code. Answer by typing into the tab. There's no dialog and nothing is asked in the tab you launched from.

Each independent remote launch opens its own session, so a [profile](/user-documentation/automation/profiles) that opens several remote tabs asks you several times. Shells created with a remote tab's ➕ button share that tab's existing workspace and session, so they do not ask you to sign in again.

Once the far side answers, the tab stops showing raw terminal output and starts running the shell or harness. A shell tab queues input while provisioning and starts delivery at zsh’s first prompt. A harness schedule stays due until the harness is running. Use the terminal to answer SSH password and host-key prompts.

## Workspaces are always on

`on` implies a workspace. The remote side does nothing but provision a clone and run processes in it, so `harness claude -w on devbox` and `harness claude on devbox` are the same command. A remote launch turns the workspace on even if you passed `--no-workspace`.

Isolation belongs to the remote too. It needs macOS, so a Linux host runs without it, and the notice you see in the tab is that machine's rather than yours. `--offline` only means something where the remote's isolation is active.

## Browsers on a remote host

A remote harness tab's browser, on by default like a local one's, starts on the remote host instead of on yours, since that host is where the workspace it navigates lives. See [Giving a harness a browser](/user-documentation/advanced-agents/harness#giving-a-harness-a-browser) for what the browser does, what it hands the harness, and how `--no-browser` turns it off. If that browser dies, you get the same notification a local browser's death gives you, but since only the remote saw what happened, a death with nothing else to report reads `e2e browser stopped on the remote host` instead of `e2e browser exited`.

## Push from a remote workspace

<img class="agent-float" src="/agents/fariz-south.png" alt="" />

Janissary forwards your project's GitHub token through the encrypted connection and uses it only for that remote workspace's processes, so you don't need to copy the token file to the other machine. [Tokens for agents](/user-documentation/advanced-agents/tokens) covers how to create the token and where to put it.

The tab tells you when the token in use isn't the one you forwarded. You'll see `github token: none forwarded from the initiating project, using this machine's own` when the remote fell back to its own token, and `github token: none configured on either machine, so none was injected for git push or gh` when neither had one. No line about the token means yours is what the workspace is running on.

Your Claude, OpenCode, and Gemini tokens are forwarded the same way, which is what keeps a harness signed in on a machine that can't sign itself in. The Kilo token is forwarded too and reaches workspaced processes as `KILO_API_KEY`; [Tokens for agents](/user-documentation/advanced-agents/tokens) explains how to handle a provider that expects a different variable name. A Linux host has no keychain for `claude`, and a host nobody has run `opencode auth login` on has nothing for `opencode` or for its Google provider, so without the forwarded tokens those tabs start up logged out. None of the Claude, OpenCode, or Gemini tokens reports a status line when it works or when it doesn't, because the harness itself says whether it's signed in.

Commits made in the remote workspace use the name and email of the person who opened Janissary. If no identity was forwarded, Git uses the remote project's own identity instead. This keeps an agent's commits from being attributed to the SSH account by accident.

## Find the connections

A remote tab lists two connections: `ssh:<address>` for the transport, and `terminal:<program>` for the process on the far side, so a remote claude harness shows `terminal:claude` exactly as a local one does. Both are closable on their own. `connections close ssh:<id>` matches the tab's label first, then the address it was launched with. Closing a shared SSH connection closes every shell, harness, and file navigator using it. See [Connections](/user-documentation/command-bar/connections).

## Browse and edit remote files

Click the 📁 button in a remote shell or harness tab to open a [file navigator](/user-documentation/tab-types/file-navigator) rooted in that tab's remote workspace. It uses the SSH connection that is already open, shows the host as plain text before its path, and has the same search, git status, create, rename, delete, move, copy, paste, undo, and redo tools as a local tree. The workspace root reads as `$workspace/<name>`, with paths below it shown as `$workspace/<name>/<rest>`. Hover over the host for the full destination. `files in <label>` does the same when `<label>` names a remote tab.

Open and edit remote files normally from that tree. Janissary keeps the working copy it needs locally and writes editor saves back to the remote host. Changing the tree's root keeps each open editor pointed at its original remote file, even when another directory contains a file with the same name. If a save fails, the editor stays marked as changed and the notifications feed explains the failure. A remote file saves back only while the file navigator you opened it from is still open; after you close that navigator, saving is refused with a notification, so reopen the file from a remote tree to save it. **Open externally** is unavailable for remote files because an outside application could not send its changes back.

Remote file requests fail if the host doesn't answer within a minute. Pulls, commits, searches, batch moves, deletes or pastes, undo or redo replay, whole-file reads or writes, and text edits can take up to ten minutes. The failure reason is `The remote machine did not answer in time.` A request keeps waiting while the connection reconnects; a reply that arrives after the request has failed is ignored. A lost reply is not retried, because the remote may already have completed the operation. For changes such as a move, delete, paste, or save, the navigator reports the failure on the affected path as it does for local files. Operations that return data, such as a listing, search, or read, fail without a result instead. A timed-out operation may still have completed on the host even though its reply did not arrive.

File moves and clipboard pastes stay on one machine. Dropping between hosts is not offered; pasting onto a different host is refused without clearing your clipboard. Dragging a remote row into a command bar or editor inserts a path such as `devbox:/srv/project/src/index.ts`, so the host is never ambiguous.

## Open a remote memory store

A harness on another host keeps its memory store there. Click **Open memory store** on its metadata row to open the live database in a [SQL browser](/user-documentation/tab-types/sql-browser) tab titled with the store id. No local copy is made. See [Agent memory](/user-documentation/advanced-agents/agent-memory#remote-harnesses) for the flag states and when the tab closes.

Exports and console results are formatted on the remote host and sent back in chunks. A finished artifact is capped at 64 MiB: a transfer over that limit is refused, its staged bytes are deleted, and only that request fails while other SQL requests keep working. Each request has fifteen seconds of inactivity to get its first reply or next chunk. A stalled request reports `Remote SQL request timed out.` once, with no download link, and a timed-out write is not replayed. Submit it again on the same attached channel.

## When a launch fails

The message appears in the placeholder tab, which closes a few seconds later. A launch refused because its name is already in use on the host is the exception: nothing is shown, and the placeholder closes at once. A failed remote launch otherwise looks the same as a failed local clone.

SSH's own text shows up verbatim when it can't connect or authentication fails, since it was already rendering in that terminal. Janissary adds these:

- `Remote janissary speaks protocol version <n>; this one speaks <m>. Update janissary so both hosts match.`
- `Remote Node.js is <version>. Update it to 24.10.0 or later.` when the host runs an older Node.js. The launch is refused before a workspace is cloned or a process starts, and the same line goes to the notifications feed. Node.js 24.10.0 and newer releases launch as before.
- A `Cannot launch "<name>": …` line when the host has no usable clone of this project, for example `Cannot launch "fariz": /srv/proj on devbox is a clone of git@github.com:you/other.git, not git@github.com:you/project.git.` It also goes to the notifications feed.

The version check is stricter than it looks, and deliberately so. It covers what the two sides put in each message, not just the shape of the messages, so an older install that would quietly drop a forwarded token is refused at the handshake rather than opening a tab that runs perfectly and can't push or can't sign in.

You'll also see a failure if `janus` isn't on the remote's `PATH`, or if the session ends before the workspace is ready.

### When the host has no clone of the project

The remote path has to be a clone of this project: a git repository whose `origin` is the same repository as yours, over any transport. When the clone is missing, the placeholder asks whether to create one:

```
/srv/proj is not a clone of this project. Clone https://github.com/you/project.git into /srv/proj? [y/N]
```

Press `y` to clone. `n`, Enter, Escape, or Ctrl-C declines. Any other key is ignored and the question stays up. The question comes up when the address names a path that doesn't exist, or when it names no path (or `~`) and no clone of this project is found above your login directory. That includes finding a repository that belongs to a different project. In the second case the clone goes into a folder named after the repository in the remote home directory, such as `~/project`, and later `on <host>` launches use that folder without asking. That question reads `<home> has no clone of this project. Clone <url> into <home>/<repo-name>? [y/N]`.

The clone is silent. While it runs, the placeholder shows `Cloning <url> into <path>…`, and git's own output isn't shown. Once the workspace is ready, `Cloned <url> into $root on <host>.` appears in the notifications feed. The clone landed in that host's own copy of the project, which `on <host>` identifies.

Two clones happen, and they use the token differently. The project clone uses only the GitHub token you forward, and only when the `origin` is on `github.com`, in which case it fetches the HTTPS form of the `origin`. The workspace clone that follows uses the forwarded token too, but falls back to the remote's own `github-token` when you forward none. Neither clone writes the token to the remote host, puts it in a URL, or keeps it in git's config. With no token, or an `origin` on another host, a clone uses the git access the host already has. Your machine's other git credentials, such as a credential helper or SSH keys, are never used. An `origin` that git would read as an option (it starts with `-`) or as a command (`ext::` or `fd::`) is refused at once, and nothing is created.

A workspace clone is shallow, the same as a local one. A shell takes the newest commit of the primary branch, and a harness takes its newest ten. To work on another branch, run `git fetch origin <branch>` and then `git checkout <branch>` inside the workspace. `git fetch --unshallow origin <primary branch>` fetches the rest of the history.

#### When two launches want the same clone

If two launches reach the same missing folder on the same host at once, such as two tabs from one profile, only the first asks. The other waits silently, then uses the clone without asking. If the first is declined, cancelled, or fails, the waiting launch asks for itself. A host that can't check for the other launch fails the offer instead of hanging, and a later launch can try again.

#### Cancel a clone

Closing the placeholder tab or losing the SSH session while the question is up counts as declining. Doing either while the clone runs stops it. A cancelled or failed clone removes the folders it created, including any parent folders it had to make. If `~/<repo-name>` already existed and was empty, the folder stays and only what the clone put in it goes. Nothing that existed before the clone is touched.

#### When the host can't give you a root

Every failure to settle a root shows in the placeholder before it closes. It is also posted to the notifications feed, attributed to the tab you typed the launch in. These lines keep the absolute path, since it's the folder you'd go and fix. Credentials in the other repository's `origin` or in git's error line are removed before anything is shown.

- `Cannot launch "<name>": <path> on <host> is not a clone of this project — clone declined.`
- `Cannot launch "<name>": cloning <url> into <path> on <host> failed — <reason>.`, where `<reason>` is git's first error line.
- `Cannot launch "<name>": <path> on <host> is a clone of <other-url>, not <this-url>.`
- `Cannot launch "<name>": <path> on <host> is not a git repository.`
- `Cannot launch "<name>": <path> on <host> exists and is not a clone of this project.`, when `~/<repo-name>` holds something else.
- `Cannot launch "<name>": <path> on <host> has no "origin" remote.`
- `Cannot launch "<name>": cannot name a folder for <url> under <home> on <host>.`

If your own project has no `origin`, nothing is offered. A missing path then fails with `Cannot launch "<name>": <path> on <host> does not exist.` No repository above the login directory fails with `Cannot launch "<name>": no git repository found at or above <dir> on <host>.` Attaching a parked session never offers a clone either.

### When a process won't start on the host

A terminal that can't start, or a shell program that's missing or not executable, ends only that one process, with exit code 1. The tab sees the process exit. The reason isn't forwarded to it. Every other tab on the same connection keeps running, and later requests are still answered. A remote shell whose zsh exits before its first prompt posts `Failed to start "<name>" on <host>: zsh exited before its first prompt.` to the notifications feed only if a browser is attached before that first prompt.

### When the name is already in use

The host checks the name before it clones anything, since only the host knows what is running there. A workspace of that name counts as running when a Janissary connection on that host, attached or parked, is holding it and its process is alive, or when a janissary instance running inside it holds its lock. A plain shell sitting in the folder does not count, and a name differing only by case is the same name.

- **Running:** nothing is provisioned, and the placeholder tab closes at once without showing an error. A name you typed gets one line in the notifications feed: `Cannot launch "build": "build" is already running on devbox.` A default name, a bare `harness claude` or an unnamed `shell on devbox`, is tried again over a fresh SSH connection under the next free name, silently, up to five attempts in all. Only after the fifth does anything appear, as `Cannot launch "claude": "claude" through "claude-5" are already running on devbox.` for a harness; an unnamed shell reports the pool names it tried, and an unnamed agent reports `Cannot launch agent on devbox: 5 names tried (<n1>, <n2>, …) are already running on devbox.`
- **Leftover:** a workspace folder of that name with nothing running in it is removed, uncommitted or unpushed work included, and the launch goes ahead. Once the workspace is ready, `Removed leftover workspace "build" on devbox ($workspace/build) before launching.` appears in the notifications feed.
- **Leftover that can't be removed:** the placeholder closes at once and `Cannot launch "build": could not remove leftover workspace "build" on devbox ($workspace/build) — <reason>.` is posted. The folder is left in place for the next attempt.
- **A host that can't answer:** when the connection ends before the host replies, the placeholder shows that connection's error as it always would, and `Cannot launch "claude": could not check devbox for an existing "claude" — <reason>.` is posted alongside it.

Every one of those lines goes to the notifications feed, attributed to the tab you typed the launch in, and nothing is written to that tab's transcript. Attaching a parked session is not a new launch, so it is never checked.

## Lifecycle

A remote workspace and its SSH session can be shared by the launching tab, shells joined with ➕, and its file navigator. Closing the launching tab leaves joined shells running; a navigator opened from that tab's 📁 button closes with it. Closing the final tab or explicitly closing `ssh:<address>` stops the remaining remote processes, removes the remote workspace, and then closes SSH. A lost connection retries automatically. See [Sleep and resume](/user-documentation/getting-started/sleep-and-resume#remote-sessions) for what that reconnect covers and what it doesn't.

When `janus remote-serve` settles the host's project root, it runs the same age-based sweep the local app runs at launch. Old captures, recordings, transcripts, activity logs, server logs, and memory stores on that host are removed using that host's `logRetentionInDays`. It clears no per-run folders, since a live session may own one. See [App configuration](/user-documentation/getting-started/configuration) for the setting.

See [Sessions](/user-documentation/tab-types/sessions) for the full list of remote sessions this project holds, and how to detach, attach, terminate, or forget one.

Attaching a harness redraws its retained terminal output and restores its recent transcript history without waiting for new output. Surviving shell tabs reattach to their existing terminals and replay retained output. If another tab has taken the original name, the restored tab gets a unique name. Older history may be trimmed; a notice appears when terminal history was trimmed, and the oldest surviving output may appear without the command that produced it. Sessions started before display-history retention was available cannot recover output they did not retain.

Remote harnesses can detect permission prompts and usage limits while detached. A limit report is queued until you attach again; if its reset time has passed, the harness resumes one minute after reattachment. The resume is scheduled on the local tab, so cancel it there with `schedule cancel auto-resume in <label>` before it fires if needed.

The remote deletes its workspace clone when the session is terminated. A detached session can wait up to seven days for an attach before expiring. When it expires, the host stops the session's processes and removes its workspace clone. A session that Janissary confirms has ended leaves its tab open with a notification such as `Remote harness 'build' on devbox terminated.` or `Remote shell on devbox terminated.`; [Sleep and resume](/user-documentation/getting-started/sleep-and-resume#remote-sessions) lists the variants. Attaching a shell returns to its existing terminal and workspace, including after repeated detaches. Remote files opened for viewing or editing are cached locally and cleared at startup, on detach, or when the session is terminated. Profiles do not restore remote navigators.

## Coming back after a restart

Every launch reconnects the parked sessions that still hold a shell or a harness, without asking. It tries each one on its own and opens its tabs as that host answers, so a slow machine holds up only its own row. A parked session that holds nothing but a remote `agent` run is not reconnected and has no row in [Sessions](/user-documentation/tab-types/sessions) to attach from. What a restart cannot get back is a remote file navigator: it's a view onto a workspace that is already coming back, so it stays closed and you open it again yourself.

Each parked session settles one of three ways. If the host still has it, the tabs reopen and the row goes back to active. If the host says the session is gone, or comes back with nothing running in it, the row is marked terminated and dropped, the way it would be if you pressed **Terminate** yourself. If the host never answers, the row stays parked with **Attach** still on it and the reason shown beside it, so you can try again when the machine is awake. The restore finishes either way, and a host that is down never stops the others from coming back.

Every launch runs this restore, so a parked session with a shell or harness in it comes back without you doing anything. See [Sessions](/user-documentation/tab-types/sessions) for the row and its buttons.

## What stays local

Permission-gate detection, auto-approve keystrokes, busy/ready status, subscription-limit detection, and screen captures are worked out by `janus remote-serve` on the host, not from terminal output streaming back to your machine. That is why they keep working while the tab is detached. Session recordings stay local: they are written from the streamed output the way a local harness's are, so a detached remote harness produces no recording for the gap. `harness capture <name>` asks the host for a fresh capture while the harness is detached or reconnecting, and one capture is retained for each permission prompt detected during that window. Captures land under `.janissary/captures/`; there is no separate screen for browsing them. A detached capture uses a separate SSH query and returns authentication, protocol, or timeout failures to the requesting transcript. `harness transcript` also reads the harness's own session record on the remote and sends the rendered result across.

Remote harnesses continue to handle permission prompts while detached or reconnecting when auto-accept is enabled. If Janissary cannot clear a prompt, its notification is queued and appears in the notifications feed after you attach again, in the order it happened. Captures and queued notifications do not survive the remote session expiring or being terminated.

A remote shell can't launch another remote shell, though `agent on <host>` does work from a remote tab. There is no `files on <address>` form without an existing tab on that host, and files cannot be copied between machines or handed to `open external` from a remote tree.

## Open a standalone remote shell

From a local tab, type `shell docs on devbox` to open a shell with its own remote workspace. The shell tab appears while SSH connects, so you can answer password, passphrase, and host-key prompts there. Once the workspace is ready, the same tab switches to zsh at the remote workspace root. Lines you submit while it provisions wait for the first prompt.

The command implies a remote workspace even if you include `--no-workspace`. It has no local fallback if the remote launch fails. In a remote shell or harness, typing `shell` without `on` opens a sibling shell in the tab's existing remote workspace and channel. It keeps a supplied name, inherits offline mode, and ignores workspace flags. It starts at the source tab's working directory when that directory is inside the workspace, otherwise at the workspace root. While the workspace provisions it reports `The remote workspace is not ready yet.`; while reconnecting or after the session is gone it reports `The remote workspace is no longer available.` The plus button on a remote harness also opens this sibling shell; on a local harness it opens a shell in the same local workspace. `shell … on <address>` remains unavailable from a remote tab and answers `Cannot launch a remote shell from a remote tab.` See [Open a shell tab](/user-documentation/command-bar/shell#open-a-shell-tab) for the full command options and lifecycle.

## Querying remote ACP

Use `ask <prompt>` in a remote shell tab to query a core ACP connection running against that host's workspace — see [ACP agents](/user-documentation/advanced-agents/acp-agent). The tool loop runs on the remote host too, so its reads, writes, and edits all happen in that host's workspace clone. The `db`, `browser`, and `question` commands it runs on its own still act on your machine, not the remote, and their results come back to it.

If the connection is lost during a prompt, the pending prompt settles on your machine and the tracked ACP connection and its record close there. Late updates from the old session are ignored. The next prompt after the channel is ready again starts a new connection and record on the remote host.

Closing a remote ACP session waits for the remote process to exit before it reports the session released. If that exit is not observed within five seconds, the release is reported as uncertain, and an agent run that owns the session records a cleanup warning. Repeated closes of the same session at the same time share one wait.

For this to work, `opencode` has to be installed and authenticated on the remote — or an OpenCode or Gemini API key configured in your local project, which is forwarded across the connection the same way the other credentials are.

## Run an autonomous agent on a remote host

Add `on <host>` to an `agent` command to run its agent process on that host:

```
agent on devbox execute fix the tests
```

The host resolves the task and requested skills from its workspace and Janissary installation. It must already have `janus` available and accept non-interactive SSH authentication, since an autonomous run has no tab in which to answer a password prompt. A missing host, failed authentication, unsupported protocol, or task-resolution error fails the run. Janissary does not fall back to running it locally.

If the host matches an established remote workspace and you leave off a path, the run shares that workspace. Otherwise, Janissary opens a run-only SSH connection and provisions the project there. The selected agent and model run remotely, and the autonomous tool loop runs beside them on the remote host. `file read` reads the run's remote workspace. Its `db`, `browser`, and `question` commands use your local app and files, and other granted commands still run and are authorized locally. Closing the caller, detaching its remote session, or losing the connection stops the run. The remote agent's close is acknowledged before cleanup; if that acknowledgment is missing, the result includes `Cleanup warning: Remote agent close was not acknowledged.`

Each remote subagent run gets its own shallow clone beside the main workspace. The clone appears only after its setup finishes, and it is released when its execution finishes cleanly. It stays on the host until the remote process shuts down only when cleanup reports a warning or the close is not acknowledged. A name already taken reports `Remote run clone "<label>" already exists.`; a cancelled clone reports `git clone cancelled.`; and a request after the clone service stops reports `Remote run clone service is stopping.` Naming a clone that isn't ready reports `Unknown remote run clone "<label>".`, and a release the host doesn't answer in time reports `Remote run clone release timed out.`

## Delegate a child from a remote tab

Use the `harness` tool's `launch` action from a remote tab and the child runs on that host in its own leased run clone. The lease is released only after the child stops, so the clone is never removed under a live child. See [Ask the harness that launched you](/user-documentation/advanced-agents/mcp-server#ask-the-harness-that-launched-you) for how the child puts a question back to its caller.

The child appears as a harness tab in your caller tab's group without taking the active tab or keyboard focus. Its terminal is the child's own process on the caller's existing connection, so output, input, resizing, and exit work like any other remote harness tab. If the link drops or you detach, the run keeps going on the host through the same 60-second reconnect window; when that window ends, outstanding runs are cancelled and their clones released.

Closing the child's tab ends its terminal stream and settles the run as `cancelled` with `Child tab closed.`

A delegated launch on the far host is checked against a copy of your local effective model catalog, not against a catalog of its own. The copy arrives when the session starts, is refreshed every time the session becomes ready, and is sent again when your local catalog's content changes while the session is ready and attached. That changed-catalog send posts `Model catalog sent to <host>.` once for the host. While the link is down, the far host keeps serving and admitting delegated launches against the last copy it received. A launch naming an unknown or disabled model in that copy is refused before a run record or a run clone exists.
