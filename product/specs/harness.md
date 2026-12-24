# Harness Tab

A **harness tab** opens an AI coding harness (claude, opencode, or codex) as the entire tab body —
a live PTY terminal that takes over the tab in place of the usual transcript and command bar. An
**ssh tab** (opened via `ssh <destination>`) is a harness-view tab of the same shape, running a
real `ssh` session instead of an AI harness — see SSH Tab for its own command grammar, connections
row, and the one place its behavior differs (the connections panel is shown, not suppressed).

## Command

```
harness
harness <claude|opencode|codex> [as <label>] [on <address>] [in group <name|id>] [-w|--workspace|--no-workspace] [--offline] [-y|--yes] [--no-auto-approve] [-b|--browser|--no-browser] [--no-mcp] [--no-memory] [--auto-resume|--no-auto-resume] [--model <name>] [--effort <level>] [--keep-alive <minutes>] [--keep-alive-limit <minutes>] [with <prompt>]
harness --role <name> [as <label>] [on <address>] [in group <name|id>] [-w|--workspace|--no-workspace] [--offline] [-y|--yes] [--no-auto-approve] [-b|--browser|--no-browser] [--no-mcp] [--no-memory] [--auto-resume|--no-auto-resume] [--keep-alive <minutes>] [--keep-alive-limit <minutes>] [with <prompt>]
harness capture <name>
harness transcript <name>
```

A launch names a harness, or, in the role form, `harness --role <name>` in place of the harness
name. Launch clauses can appear in any order before the trailing
`with <prompt>` clause. Bare `harness` opens the New harness launch dialog from a tab with a command
line. Valid names: `claude`, `opencode`, `codex`. The binary must be on `PATH`; if it is not found,
the PTY exits immediately and the tab closes (see [Lifecycle](#lifecycle)). See
[Launching with a model and effort level](#launching-with-a-model-and-effort-level) for `--model`
and `--effort`.

Claude harnesses launch with `DISABLE_AUTOUPDATER=1`, so Claude Code does not attempt to update
itself during a Janissary session. This applies to direct launches and harnesses opened from a
profile; other harness types are unchanged.

- `harness` with no name — opens the **New harness** launch dialog (see [New harness launch dialog](#new-harness-launch-dialog) below), not an error.
- `harness foo` — error: `Unknown harness "foo". Choose from: claude, opencode, codex.`
- `harness --role` (no role name) — error: `Usage: harness --role <name> [options].`
- a harness name beside `--role`, as in `harness claude --role <name>` — error: `Usage: harness --role <name> [options].`
- `--model` or `--effort` beside `--role`, as in `harness --role <name> --model <model>` — error: `Usage: harness --role <name> [options].`
- `--keep-alive <minutes>` in either form gives the keep-alive interval in whole minutes, 1 or more, read digits-only; `--keep-alive-limit <minutes>` gives its limit the same way, and with no limit keep-alive is unlimited. A bad interval — zero, a negative number, a fraction, or text such as `5m` — is refused with `--keep-alive must be a whole number of minutes, 1 or more.`, and a bad limit likewise with `--keep-alive-limit must be a whole number of minutes, 1 or more.`, before any harness opens. `--keep-alive` or `--keep-alive-limit` with nothing after it gets `Usage: harness <claude|opencode|codex> --keep-alive <value>.` or the same line naming `--keep-alive-limit`, in the `--role` form too. A limit with no interval is refused with `--keep-alive-limit requires --keep-alive.`, and a limit shorter than the interval with `--keep-alive-limit must be at least the --keep-alive interval.`; a limit equal to the interval is accepted.

### Launching by role

`harness --role <name>` combines with the existing launch clauses — `as <label>`,
`-w`/`--no-workspace`, `on <address>`, `-y`, `-b`, `--no-mcp`, `--no-memory`, `--auto-resume`,
`--keep-alive`, `--keep-alive-limit`, `in group`, and `with <prompt>` — in any order before `with`. The role's catalog-enabled entries
are snapshotted in file order and tried in that order, each entry built as an ordinary launch for
its harness with the clauses above and its harness, model, and effort taken from the entry. The
name resolves against only the role names in the file in effect, matched trimmed and
case-insensitively with the stored spelling reported (see [[roles]]). An unknown role or a role
with no enabled entries opens no tab: the reason without the MCP prefix, `Unknown role "<name>".`
with the trimmed supplied text or `Role "<name>" lists no models.` with the stored spelling, is
shown in the creator tab's transcript. A requested `-y`/`--yes` or `--auto-resume` is a walk-wide
preference: it applies to the entries whose harness supports it and is dropped for the others, and
when no enabled entry supports an explicitly requested flag the existing support error is shown in
the creator transcript and no tab opens; the opt-out forms never error that way.

Only a recognised authentication failure, a recognised subscription/usage-limit notice, or a
startup refusal before any prompt advances the walk to the next entry, and only before the attempt
commits. Typing the task alone is not a commit, so a limit notice that appears after the task is
typed but before any commit signal still advances, since it proves no work ran. Any other failure
settles the run (delegated) or the walk (interactive) with no fallback. An attempt commits when it
does real work, shown for a delegated child by a progress report, a pending caller clarification,
or a working child after its first prompt, and for an interactive tab by working again after it is
ready or by a pending question on the attempt tab. When an attempt advances, Janissary closes that
attempt and opens or starts the next entry under the same launch. A pre-commit limit notice
advances immediately and withdraws that attempt's usage-limit continuation instead of parking it
as `waiting_for_usage_limit`; a post-commit limit notice does not advance and does not withdraw the
continuation, and for an interactive launch the committed tab is left alone to its ordinary
auto-resume or native handling. A person closing an interactive attempt's tab stops the walk with
no next entry. Exhaustion occurs only on advance-eligible final endings, when every entry has
ended advance-eligibly: the delegated run settles `failed`, and the interactive walk reports in the
creator tab's transcript and in a notification, each with `every model in the <role> role failed.`
followed by one `- <harness> <model>: <error>` line per attempt. An ending that does not advance
settles or stops the walk there, with no next entry and no exhaustion account.

### Launch shell

The harness binary is launched through the user's shell (`$SHELL`, falling back to `bash`), started
as an interactive shell and deliberately not as a login one. Interactive is what makes the launch
read `.zshrc` (or `.bashrc`), the startup file a version manager's `PATH` setup (nvm, rbenv, pyenv,
mise, asdf) lives in, so a harness installed by one is found instead of the tab opening and closing
again on a binary that is not on `PATH`.

Not a login shell is what makes the launch resolve the *same copy* of that binary the user's own
terminal resolves. A login shell re-runs the system's own `PATH` setup, which rebuilds the variable
from the machine's list of directories and appends the inherited entries after it — so a harness
installed in two places at once, as a newer install alongside an older packaged one, would launch as
whichever copy the machine's list happens to promote rather than the one the user's `PATH` puts
first. Janissary is started from the user's terminal and already inherits that `PATH` in full, so
there is nothing for login startup to add.

The same launch applies to every program janissary opens in a terminal: an ssh tab, an inline
terminal card, and a shell tab. Anything a startup file prints appears in the terminal, as
it does in the user's own.

Only `bash` and `zsh` are started interactively. A shell that is neither is given the command alone,
for the same reason it is given no startup flags elsewhere: a shell that rejects an option it does
not recognize exits instead of launching, which costs the whole tab.

A workspaced harness reads its startup file too: the shell's own startup files are carved into the
sandbox's read allow-list, so the user's `PATH` additions apply inside a workspace as well (see
Sandbox).

### New harness launch dialog

Typing `harness` with no arguments — from a tab that has a command line — opens a modal **New harness**
dialog over the command bar instead of returning a usage error. The dialog is a small form for
choosing the harness and its launch flags with controls rather than typing the command by hand. It
offers: a **Role** selector as its first row, a harness selector (claude, opencode, codex), a **Label** field (the `as <label>` name), a
**Workspace** toggle (`-w`), an **Offline** toggle (`--offline`), an **E2E browser** toggle (`-b`),
an **MCP server** toggle (`--no-mcp` to opt out), a **Memory** toggle (`--no-memory` to opt out), an **Auto-approve** toggle (`-y`), an **Auto-resume**
toggle (`--auto-resume`), a **Keep-alive (minutes)** field, a **Keep-alive limit (minutes)** field, a **Model** search field, and an **Effort** dropdown.

The **Role** row is the dialog's first row. It defaults to `(none)`, so the dialog as it exists
today is unchanged, and it offers only roles with at least one catalog-enabled entry, in file
order and stored spelling; when no role qualifies the control is disabled showing only `(none)`.
Choosing a role disables Harness, Model, and Effort, clearing Model and Effort and leaving the
harness out of the built command, while **Auto-approve** and **Auto-resume** stay enabled as
walk-wide preferences and **Create** submits `harness --role <name>` with the remaining toggles.
Choosing `(none)` re-enables Harness, Model, and Effort with the retained harness name and
reapplies their per-harness rules. A role whose stored name contains whitespace is not offered,
because the command the dialog builds carries the role name as one token after `--role`.

The form enforces the flag constraints so it can only ever build a valid command: **Auto-approve** is
enabled only for a harness that accepts `-y` — today claude, opencode, and codex all do, so switching
between them keeps its checked state — and a harness without auto-approve support would clear and
disable it. The dialog offers Auto-approve for exactly the harnesses the `harness` command accepts
`-y` for, so the two can never disagree about which harnesses support it. **Auto-resume** follows the
same rule against the harnesses the command accepts `--auto-resume` for — today opencode and codex,
so switching to claude clears and disables it. **E2E browser** stays
enabled for every harness, since none rejects it. It starts checked, matching the command's default,
and unchecking it adds `--no-browser` to the built command. **MCP server** likewise starts checked and
unchecking it adds `--no-mcp`; it is available for every harness. Checking **Offline** clears and
disables **MCP server**, since an offline launch carries no MCP config, and unchecking **Offline**
re-enables it. **Memory** sits directly after **MCP server** and starts checked; unchecking it adds
`--no-memory`. It follows **MCP server**: unchecking **MCP server** or checking **Offline** clears and
disables **Memory**, the built command then carries no `--no-memory`, and turning MCP back on
(checking **MCP server** or unchecking **Offline**) checks **Memory** again. Like every other
selection, an unchecked **Memory** is remembered when the dialog is reopened during the same app run.
The **Keep-alive (minutes)** and **Keep-alive limit (minutes)** fields sit after **Auto-resume** and
before **Model**, as text fields with a numeric keypad hint. Blank fields add no keep-alive flag.
The limit field is disabled until the interval field has nonblank text, and clearing the interval
to blank clears the limit. Both fields stay enabled and keep their values when a role is chosen
or left, and both values are remembered when the dialog is reopened during the same app run.
While either field holds a value the `harness` command would refuse — zero, a negative, a
fraction, text such as `5m`, a bad limit, or a limit shorter than the interval — **Create** is
disabled with no message beside the fields and Return does not submit; a limit equal to the
interval leaves **Create** enabled.
The **Model** field is a search input:
you type to filter the selected harness's enabled models, `Tab` completes a single match, or fills
the longest common prefix when several match, and the matching models appear in a dropdown whose
rows you can click to pick one and whose highlighted row `Return` accepts. A blank field means the harness's default model, adding no
`--model` flag; its dropdown lists the models the roles in effect use most, read when the dialog
opens. Non-blank text is accepted only when it is exactly an enabled model id of the chosen
harness — any other text disables **Create**, and Return does not submit. With the dropdown open,
`Escape` closes only the dropdown and `Return` accepts the highlighted row without launching;
with no row highlighted, `Return` follows the dialog's normal Create path. The field is disabled
when the chosen harness has no enabled models, leaving the default model in place. The
**Effort** dropdown offers a default (no `--effort` flag) plus the fixed levels `low`, `medium`,
`high`, `xhigh`, and `max`. While opencode is chosen with a blank **Model**, **Effort** is disabled and
reset to the default, because an opencode effort is a variant of a named model; choosing a model
enables it again, and claude and codex keep it enabled whatever the model. Opening the dialog records
no line in the transcript.

Pressing **Create** launches the harness tab immediately — it synthesizes the equivalent
`harness <name> …` command and submits it through the normal command path, so all the usual parsing,
validation, workspace/sandbox setup, and creator-transcript recording happen exactly as if the
command had been typed. **Cancel** or **Escape** closes the dialog with nothing launched. The
dialog's selections are remembered while the app window stays open. Reloading or opening a fresh window starts the dialog from its defaults. When the dialog reopens with
remembered settings, keyboard focus is on **Create** from the moment it appears, so hitting Return relaunches immediately
and a field the user moves to right away keeps focus;
a fresh dialog (no prior settings yet this run) keeps focus on the dialog itself. Only the bare `harness` command
opens the dialog — every other form (`harness claude`, `harness claude -w`, `harness capture <name>`,
…) still acts directly, and harness tabs, which have no command line, have no way to open it.

Before the harness tab opens, the `harness <name> [as <label>] [-w]` command itself is recorded
in the **creator's** transcript — the tab `harness` was run from, not the new harness tab (which
has no transcript of its own). This happens synchronously ahead of the PTY spawn, so the launch
is always visible even if the harness exits — and its tab closes — immediately after.

### Custom tab label (`as <label>`)

By default a harness tab's label is the harness name (`claude`, `opencode`, `codex`), disambiguated
with `-2`, `-3`, … if that label is already in use. `as <label>` overrides this with an arbitrary
label instead. A label typed with `as` is never disambiguated: if it is in use the launch is refused
(see [Name clashes](#name-clashes)):

```
harness claude                → tab "claude"
harness claude                → tab "claude-2" (default label already taken)
harness opencode as quality   → tab "quality" running opencode
harness opencode as quality   → refused: Cannot launch "quality": a tab named "quality" is already open.
```

The harness identity (`name`, the binary launched) is unaffected by `as` — only the tab's label
and title change. `as` and `-w`/`--workspace` may be combined in either order:

```
harness opencode as quality -w
```

- `harness claude as` (no label after `as`) — error: `Usage: harness <claude|opencode|codex> as <label>.`
- `harness --role <name> as` (no label after `as`) — error: `Usage: harness --role <name> [options].`, returned before the role is resolved or any entry is walked.

Every `harness` usage error is shown wherever the reply is rendered — a shell tab's terminal, an agent
tab's transcript — with its `<placeholder>` tokens intact, exactly as the line above is worded.

### Name clashes

A label is in use when an open tab has it, when the sessions tab has a harness or shell row with it
that is provisioning, active, reconnecting, or detached (on any host), when — for a remote launch —
something with it is running on the target host, or when — for a local `-w` launch — a live janissary
owner (an open tab or a running janus instance) still holds the workspace folder of that name. A
terminated, ssh, or file-navigator row never makes a label in use. Labels compare case-insensitively.

- **Default label** (bare `harness <name>`): moves on to the next free `-2`, `-3`, … past every label in use, as above.
- **`as <label>`**: refused. The refusal is posted to the notifications feed, attributed to the tab the command was typed in, with nothing written to that tab's transcript, and no tab opens. The lines read `Cannot launch "<label>": a tab named "<label>" is already open.`, `Cannot launch "<label>": "<label>" is already in the sessions tab (<state> on <host>).`, or `Cannot launch "<label>": "<label>" is already running ($workspace/<label>).`.

A harness launch dispatched from a durable system schedule keeps its requested base label when free; on a clash it takes the smallest free numeric postfix, including when the base came from `as <label>`. This exception is granted only to the server-dispatched invocation carrying the schedule's receipt-backed origin. Typing in the `system` tab, `execute`, `send`, ordinary `queue`, and tab-owned timers (including one targeting `system`) do not grant it, and keep the refusal behavior above. Remote attachment or restoration also keeps its existing name behavior.

A remote launch's host answers only after the placeholder tab has opened. When it reports the label
running, the placeholder closes at once, without showing an error. For an `as` label,
`Cannot launch "<label>": "<label>" is already running on <host>.` is posted. For a default label the
launch is repeated silently over a fresh ssh connection under the next free label (`claude-2`,
`claude-3`, …), up to 5 attempts in all; after the fifth,
`Cannot launch "claude": "claude" through "claude-5" are already running on <host>.` is posted.

A remote role walk whose attempt tab vanishes before the walk has seen it ready re-acquires a
replacement tab only when exactly one tab opened since the attempt opened uniquely matches that
attempt's harness, model, and remote address. When no tab or more than one tab matches, the walk
ends silently as it does for a vanished attempt with no replacement, and no other tab is watched,
prompted, or closed for it.

If the ssh connection ends before the host answers (unreachable host, failed auth, or any other
reason), the placeholder shows the connection's error and closes shortly after as before, and
`Cannot launch "<label>": could not check <host> for an existing "<label>" — <reason>.` is posted.

A leftover workspace folder under the chosen label with nothing running in it is removed before the
clone, locally for `-w` and on the host for `on <address>`, even with uncommitted or unpushed work in
it. The folder's name is freed at once, so the launch and its clone never wait on the old files
being deleted; its contents are deleted in the background without stalling the app. The removal is announced as `Removed leftover workspace "<label>" ($workspace/<label>) before launching.` (with
` on <host>` after the label for a remote one). A removal that fails refuses the launch with
`Cannot launch "<label>": could not remove leftover workspace "<label>" ($workspace/<label>) — <reason>.`, closing
a remote placeholder at once. The folder is named by its workspace rather than by its absolute path,
on a local launch and a remote one alike (see [[root-path]]).

A workspace launch's label must be a single folder name: not empty, not `.` or `..`, and without `/`
or `\`. A local `-w` launch (typed `as <label>`) with any other label is
refused before any leftover check, removal, or clone, with
`Cannot launch "<label>": a workspace name must be a single folder name — not empty, "." or "..", and without "/" or "\".`
posted to the notifications feed. For `on <address>` the host refuses it the same way, and the
placeholder shows that line as its workspace error. A launch without a workspace keeps any label.

Sessions-tab Attach and the launch restore bring back an existing session rather than launching a
new one, so they keep disambiguating with `-2`, `-3`, ….

### Workspace default and opt-out

Harnesses clone the root repository (detected from the current directory) into
a disposable workspace named after the harness tab's unique label, the same way `shell --workspace`
does. The one difference is depth: a harness clone, local or remote, keeps the newest ten commits of
each branch where a shell's keeps one (see [[workspaced-agent]]):

```
harness claude -w    → tab "claude"   with workspace at .janissary/workspace/claude/
harness claude -w    → tab "claude-2" with workspace at .janissary/workspace/claude-2/
```

`-w`/`--workspace` explicitly confirms this default. `--no-workspace` starts in the current project
checkout instead and wins if both forms are present. The harness PTY starts in the workspace directory. The workspace is removed when the tab is closed —
the tab closes immediately and the clone is deleted in the background, so closing a harness tab with
a large workspace never freezes the UI. If no git repository is found from the current directory, an
error is shown and no tab is created.

**The tab appears immediately; the clone runs in the background.** Cloning a large repository can
take a while, but the app never blocks on it: the harness tab opens right away with no terminal
content (`status: 'provisioning'`), the rest of the app stays fully responsive — other tabs keep
working, more commands can be run — and the terminal takes over once the clone finishes and the
harness process starts. Closing the tab before the clone finishes cancels it and closes the tab
immediately, the same as closing any other harness tab. If the clone fails (network error, no
`origin` remote, etc.), the failure is shown in place of the empty terminal and the tab closes on
its own shortly after — see [Harness tab data](#harness-tab-data).

On macOS, the harness process is additionally confined to the workspace by a Seatbelt sandbox — see
[[sandbox]] and [[workspaced-agent]].

Codex trusts its Janissary-managed clone for the current harness session, including on a remote host or in an MCP-delegated child. It can load the clone's project settings and skips the directory trust question. The trust setting applies only to that launch and leaves the user's saved configuration intact. With `--no-workspace`, Codex follows its ordinary trust rules for the existing checkout.

### Remote host (`on <address>`)

Adding `on <address>` runs the harness on another host over one ssh session, in a workspace that
host provisions from its own project root:

```
harness claude on devbox                  → tab "claude" running on devbox
harness claude as build on admin@devbox:/srv/proj
```

The clause implies `-w`, so `harness claude on devbox` and `harness claude -w on devbox` are the same
command, and no local clone is made. The tab opens immediately showing the live ssh session, so
authentication prompts are answered by typing into it; once the remote workspace is ready the harness
takes the terminal over and the tab behaves exactly like a local one, apart from a host chip at the
left of its metadata row. A remote tab's clone lives on the remote and is removed there, and if the
ssh session ends the tab closes. See [[remote-server]] for the address grammar, the bootstrap
requirement, the failure set, and the connections rows.

For a delegated role launch whose child runs on another host, only the role name crosses to the
far host. The far host resolves and snapshots its entries at admission, before any record exists,
through the roles relay from the local host's file in effect — never the far host's own
`roles.json` — walks them on the host running the child, and admits each attempt against that
host's model-catalog copy. A relay failure, including after its 60-second grace during a lost
link, refuses the launch before any run exists as `invalid_state` carrying `Janissary is not
connected.`, with no retry entry recorded, and the walk never resolves from a last-known listing.

### Auto-approve permissions (`-y` / `--yes`)

Claude, opencode, and codex harnesses auto-approve permission prompts by default. `-y`/`--yes` explicitly
confirms that default, while `--no-auto-approve` opts out and wins if both forms are present. When auto-approval is active and the harness raises a
blocking permission prompt, the app recognizes the prompt and answers it automatically instead of
waiting for the user. Because the harness is confined to a disposable workspace clone (and, on
macOS, a sandbox), auto-approving its prompts stays low-risk — see [[workspaced-agent]].

The flag is supported for **claude, opencode, and codex** — every harness whose permission prompt
the app recognizes. A harness without a recognized permission prompt would refuse it with
`-y/--yes is only supported for the <supported harnesses> harnesses.`

Auto-approval does **not** require a workspace. Launching `harness claude --no-workspace` without also opting out of auto-approval
succeeds, but since there is then no disposable clone (and, on macOS, no sandbox) confining the
harness, the launch reports a security warning as a notification: `auto-approve is on without a
workspace: prompts are approved unattended against your real files, with no sandbox confining the
harness`. It is attributed to the new tab, reaches the notifications feed (with a toast and a bell
when no feed is on screen), and is written to the notification record — a harness tab renders its
own PTY rather than a transcript, so nothing is written into the tab's terminal or its recording
(see [[notifications]]).

`-y` combines with `as <label>` and `-w` in any order.

For codex, the app recognizes codex's approval overlay by its structure rather than by broad
approval words: a request-specific title (the command-execution, network-access, file-changes,
permission-grant, or MCP-elicitation prompt), the highlighted first ordinary-approval option (its
one-time "Yes, proceed" / "Yes, just this once" / per-turn grant / first MCP approve choice —
never a persistent prefix, session, host, or file allowlist choice), and the confirm/cancel footer.
When that overlay is live, the app injects a single Enter to accept the highlighted option — the same
selected-row Enter contract as claude, not a literal `y` — and records the same `Auto-approved a
permission prompt` notification with a capture link. A gate-shaped menu that has scrolled above
codex's live input composer is treated as stale and not answered.

For opencode, the app recognizes its permission panel by structure as well: the
`△ Permission required` title, then an option row led by `Allow once` that also offers `Reject`,
then the `enter confirm` hint on that row or below it. The request line, path, and patterns between
them vary and are not part of the match, and the prompt is recognized whether or not it offers
`Allow always`. opencode's menu defaults to `Allow once`, so the app injects a single Enter to take
that one-time choice — never `Allow always` — and records the same `Auto-approved a permission
prompt` notification with a capture link. opencode's follow-up stages (the `Always allow`
confirmation after choosing `Allow always` by hand, and the feedback input after `Reject`) carry a
different title and are never answered. opencode draws the prompt full-screen in place of its input
box and removes it once answered, so a resolved prompt cannot linger on screen to be answered again.

The panel is still recognized while opencode's own sidebar is on screen beside it, at any width.
opencode paints the two into the same screen rows, so a sidebar's text shares the title's row and
the title is read from the start of that row; and a sidebar leaves the panel too narrow for the
hint, which opencode then shortens rather than wrapping, so a clipped `enter conf` — or the
`⇆ select` that leads the hint and outlives the clipping — identifies the prompt as well as the
whole hint does.

For opencode's built-in Web Search question, the app recognizes that panel by structure as well:
a `Web Search` title, the `Allow OpenCode to search the web …` question, then three options in
order — `Allow search via …`, `Choose another provider`, and `Disable web search` — then the
`↑↓ select  enter submit  esc dismiss` footer. The provider names inside the first option vary
with configuration and are not part of the match. Enter submits the first, allow, option — never
choosing another provider or disabling web search — and records the same `Auto-approved a
permission prompt` notification with a capture link. No other opencode question is answered this
way: a different question panel still waits for the user. The Web Search panel is read the same
way while opencode's own sidebar is on screen beside it, including a submit hint clipped at the
panel's edge down to `enter subm…` or to the leading `↑↓ select`.

### End-to-end browser (`-b` / `--no-browser`)

A sandboxed harness cannot launch a browser of its own — the sandbox denies reads of the directory
Playwright keeps its Chromium in — so an AI working in a workspace has no way to see what a user
would see. Every harness tab closes that gap by default: Janissary starts a headless Chromium for the
tab, on whichever host the harness runs on, and gives the harness two environment variables.
`-b`/`--browser` explicitly confirms this default, and `--no-browser` opts out and wins if both forms
are present, the same shape as `--no-workspace` and `--no-auto-approve`. The rest of this spec calls a tab launched with the browser a
`-b` tab, whether or not the flag was typed. The two variables are:

- `JANISSARY_BROWSER_WS_ENDPOINT` — the endpoint to connect a Playwright client to.
- `JANISSARY_PLAYWRIGHT` — the path to Janissary's own Playwright client, so the client and server
  versions match by construction and a project that does not itself depend on Playwright can still
  drive the browser.

The AI writes its own script, connects to the endpoint, and drives a real browser against a real
page. What it points that browser at is its own work: it starts the workspace clone's build inside
the sandbox and navigates to that server. Janissary does not inject the live application's URL or
session token, and active workspace confinement blocks the normal route through the project's state
directory where those values are recorded. This reduces disclosure; it does not prove the live
session unreachable when Seatbelt is unavailable, `sandboxWorkspaces` is off, or the harness uses
`--no-workspace`. In those configurations the harness is not confined from discovering same-user
process, file, or listener state by other means. See Sandbox, especially "Where confinement does not
apply." The intended target remains the server built from the harness's own workspace. There is no
test runner and no pass/fail reporting — the two variables are the whole surface.

The browser is always headless, since the AI never needs to look at a window. Each `-b` tab gets its
own browser; browsers are never shared or pooled between tabs. The browser applies to every
harness, with or without a workspace, and the flags combine with the other options in any order.

Launching the tab does not launch a browser. The endpoint is published at launch and a guard is
already listening behind it, but the Chromium itself starts the first time the AI connects to that
endpoint — that connect is the request, and the guard holds it while the browser comes up rather
than refusing it, so the connect takes noticeably longer than an ordinary handshake and then succeeds
(or is closed with a reason saying the browser did not start, with the account of which failure it was
left to the user's notifications rather than to a client inside the sandbox). A `-b` tab
whose AI never drives a browser therefore never starts
one, which is what makes the browser cheap enough to be on by default. A tab launched with
`--no-browser` has no endpoint at all, so the request has nowhere to arrive.

The held connect is answered only once the browser behind it is actually accepting connections, so a
launch is never called finished on the strength of having been started. A browser that has not come
up by the time the launch's patience runs out ends that connect with a reason saying it did not
start, rather than leaving the client waiting; a later connect tries again.

Because the endpoint is minted at launch and never changes, the next connect after a browser's death
starts a fresh one behind the very same endpoint: a new process, a new scratch directory, and nothing
for the AI to re-read. The private address behind the guard belongs to the tab for as long as the tab
is open, so the replacement is a different process behind the same one rather than a new address to
learn. The death itself is reported
exactly as before, and the restart is a later connect's doing rather than anything automatic.

That restart is bounded, because a browser that will not start is a loop otherwise. A start that ends
in a failure — a spawn that is refused, a child that dies before it is listening, a launch that never
starts listening in time — counts against the tab, as does a browser that dies within thirty seconds
of coming up; a browser that was up for longer than that is treated as one that ran, and the count
starts again. After a hundred such starts the tab is
given no further browser: the next connect is closed with a reason saying the browser will not be
restarted, one last report says so on the notifications line, and the guard keeps
listening, so the tab keeps running and keeps its endpoint. The bound sits well above what a bad run of
launches on a busy host produces, so ordinary flakiness costs a tab nothing: a tab that has failed a
hundred times in a row is not one that would have been given a browser at the hundred-and-first
either. One failure is never the end of it.

Handing an agent a browser endpoint would be a way out of the sandbox unless something stopped it,
so the browser is contained twice. The endpoint the agent receives belongs to a guard that inspects
the browser-control protocol and refuses `file:` URLs, ending the session rather than failing one
call. It refuses one more thing: a request to close or kill the browser itself. The browser is the
tab's, not the guest's, and a browser a script could close is one the tab would have to restart and
count against its restart budget, so no script can end it — asking ends that script's own session and
leaves the browser running for the next connection. Closing
a page or a context is ordinary work and is untouched. Behind that guard the browser itself runs in a
fresh, empty scratch directory of its own — never
a copy of the project — and on macOS it is sandboxed to that directory, so a `file:` read that got
past the guard finds nothing worth having. On a host without macOS sandboxing, or with workspace
isolation switched off, the guard is the only layer that applies. See Sandbox for what each layer
allows.

The browser with `--offline` is left contradictory on purpose: both apply, so the variables are set
and the offline profile then denies the harness any network route to reach its own browser. Neither
is rejected, and `--offline` does not turn the browser off. Because the browser is on by default, a
bare `--offline` launch gets this combination; `--offline --no-browser` leaves the browser out.

When the browser is gone — a launch that failed, a browser that exited, or a guard that died — the
report is a line in the notifications tab naming the tab it belonged to. Nothing is shown on the
`-b` tab itself. The tab keeps running — only its browser is gone. Closing a `-b` tab whose browser is still
running stops it and removes its scratch directory — only that browser's own directory, which no tab
and no other browser shares.

The report carries whatever the browser said on its own output before it went, on the lines below the
message: Playwright's launch error, a sandbox profile that would not compile, a port that would not
bind. Without it every one of those failures reads as the same `e2e browser exited` and there is
nothing to act on. A browser that said nothing produces the message alone. What is kept is bounded to
the last 2000 characters and the last 10 lines of them, and it is read out before the browser is torn
down, so the report describes what the browser actually said rather than what survived the teardown.

That tail is what fits on a notification line, and it is not the whole of what a dying browser says.
A browser killed by a signal — a segfault being the case this was built for — writes a stack trace
far longer than ten lines, and the frames naming where it faulted are the first thing the tail drops.
So the complete output is also written to its own log file under `.janissary/browser-logs/`, named
for the tab and the moment the browser ended, and led by the same report the message opens with. The
notification line carries a link to it: one click opens the whole account in an editor tab, the same
way the line for an auto-approved permission prompt opens the screen behind it. A browser that said
nothing writes no file and its line carries no link.

The log is written whether or not the notifications tab is open — as is the screen capture behind an
auto-approved prompt, now that a recorded notification always has a feed to land in. Both are
evidence for a line the user will see. These files live under the project's `.janissary/` directory and are cleared
when janissary next starts, along with every other artifact directory there.

The report also names how a browser ended, since a browser can die without saying anything at all.
The message carries the exit status of the process janissary launched — `e2e browser exited (code
1)`, or `(signal SIGKILL)` for one the operating system killed. A graceful shutdown is therefore
positively identifiable as one rather than being indistinguishable from a crash, and a process that
ended with no status the platform could report says nothing extra: the message is then exactly `e2e
browser exited`.

That process in turn reports Chromium's own status in the same form, and that line is kept out of
the message. It restates a death the message has already announced, one process further down, so on
a notification line it reads as the same news twice. It is kept
in the log file instead, on the line below the report the log opens with — Chromium's status is the
half of the account janissary cannot observe for itself, which is exactly what the file is read for.
Everything else the browser said stays on the message as before; only the browser's restatement of
its own ending comes off it.

A browser that ends on its own releases what that browser held at the moment it ends, rather than
holding it until its tab closes: the browser process is gone and the private address behind the guard
goes with it. What the tab keeps is the endpoint itself and the guard serving it, so the next connect
has something to ask; those, and the ports they occupy, are released when the tab closes. That holds
for a launch that never got that far too — whatever part of it had started is undone. The
notification arrives once, after the release, and never for a browser the user closed themselves.

The one thing an ending the user did not ask for keeps is the browser's scratch directory. Everything
the browser wrote is inside it, and a browser that died is the case where that is worth reading, so
the directory and its temp sibling stay exactly as the browser left them. Closing the tab afterwards
does not remove them either — that is the first thing a user does after being told the browser is
gone, and the evidence would go with it. They live until janissary next starts, which clears the
whole workspace directory. A close the user asked for, of a browser that was still running, removes
them as it always did.

A `-b` tab says so in its metadata row: a globe icon among the row's flag icons, to the right of the
workspaced and auto-permitting ones, with "E2E browser" as its tooltip (see Metadata row in
`tabs.md`). It is lit from launch, before any browser has been started. When the agent's first connect
brings a browser up and it is listening, the globe turns green and its tooltip reads "E2E browser in
use"; a remote harness's browser does the same, reported from the far side. The icon returns to the
plain globe and its "E2E browser" tooltip on the same update that reports the browser gone. A later
connect's fresh browser turns it green again, since a browser is in use again, while the notification
line keeps the earlier death on record. Starting a browser notifies nothing: it is what the agent asked for.

The flag is available from both launch surfaces: the `harness` command and the **E2E browser**
checkbox in the New harness dialog.

### MCP server config

A harness launched with MCP config gets the local server's connection details on the host where it runs. `JANISSARY_TAB` holds the tab's label, `JANISSARY_MCP_URL` holds the server URL, and `JANISSARY_MCP_TOKEN` holds the bearer token. The token goes in the environment, never in argv, so it does not show up in the process list or a transcript. The launch fragment names those variables rather than carrying their values, and the same fragment works on either host (see [[mcp-server]]).

Claude needs two more overrides alongside them. `CLAUDE_CODE_MCP_AUTO_BACKGROUND_MS=0` keeps a waiting call in the foreground, and `CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT=0` stops its five-minute idle abort. They are launch settings only, so the server sends no heartbeat traffic just to keep a question open.

Codex launches with MCP pre-approve Janissary's tools by default on the host where the harness runs, including with `--no-auto-approve`. A Codex approval setting for an individual tool takes precedence over this server default. The `question` tool still waits for the user's answer in Janissary.

The Codex configuration installed or refreshed by `janus init` passes `JANISSARY_TAB`, `JANISSARY_HARNESS`, `JANISSARY_MODEL`, and `JANISSARY_EFFORT` to commands Codex runs. With MCP enabled, a shell command in the harness can read that tab's label for the question tool, and with or without MCP it can read the harness identity variables described below.

MCP is off when the launch carries `--no-mcp` or `--offline`, or when the local server is not running. Then the launch has neither the fragment nor any MCP environment variable. Each local or remote harness launch drops inherited values for `JANISSARY_TAB`, `JANISSARY_MCP_URL`, `JANISSARY_MCP_TOKEN` and `JANISSARY_MEMORY`. The far host also drops forwarded values for those four variables. When MCP is enabled, the host running the harness supplies its own endpoint, token, and tab name. One decision at launch drives both the fragment and the environment, so they cannot disagree. The opt-out is available from both launch surfaces: the `harness` command and the **MCP server** checkbox in the New harness dialog.

### Harness identity variables

Every harness tab's process can read which harness it is and how it was launched. `JANISSARY_HARNESS` holds the harness name, `claude`, `codex`, or `opencode`, on every harness launch. `JANISSARY_MODEL` holds the model id when the launch named a model, and `JANISSARY_EFFORT` holds the effort level when the launch named one; a launch on the harness's default model or effort leaves the matching variable unset. A delegated child gets the same three variables from its own launch's `harness`, `model`, and `effort`.

The variables are set on local and remote harness tabs alike, and with or without MCP, so a `--no-mcp` or `--offline` launch still has them. A remote harness gets them from the far host, which builds them from its own launch. A far host running an older Janissary sets none of the three, so a playbook that adopts the harness delegation guideline stops as blocked when delegating from a harness on that host until the host's Janissary is updated. A harness never inherits these variables: each local or remote launch drops any inherited `JANISSARY_HARNESS`, `JANISSARY_MODEL`, or `JANISSARY_EFFORT`, and the far host drops forwarded values too, before adding the launch's own. A harness launched without a model therefore has no `JANISSARY_MODEL` even when the process that started Janissary, or the caller of a delegated child, had one.

### Memory store id

A harness launched on this machine with MCP config also gets `JANISSARY_MEMORY`, a new random lowercase UUID naming the memory store that every agent in its run shares, unless the caller supplies one. It is written together with the three MCP variables and never without them, so a launch with `--no-mcp` or `--offline`, or one made while the local server is not running, gets no memory variable. `--no-memory` (in any letter case) drops it from a launch that would otherwise have it and leaves MCP on. The opt-out is available from both launch surfaces: the `harness` command and the **Memory** checkbox in the New harness dialog, which follows the **MCP server** checkbox. Every fresh launch without a supplied store id mints a new one, so such a launch never reuses an earlier id. Each local harness launch drops an inherited `JANISSARY_MEMORY`, as it does the three MCP variables. A remote launch drops it too, and the far host drops a forwarded one. The tab keeps the exact id on the server, but never sends it to the client: the metadata row carries only availability, never an id. Nothing is written to disk at launch; a store file appears on the first memory call that names the id. A fresh local harness therefore starts with its Memory store absent, and the row shows no lit Memory flag until a valid memory action has created the file. Once that action's store handle has closed, the row reports the Memory store as ready and the flag becomes available. Readiness belongs to the store id, not one tab: every tab sharing it reports the store ready, and a tab that starts on an already-ready store starts ready too. A store whose file is gone returns to the absent state on every tab sharing it when an open attempt for it is refused; a resumed harness, which has no retained local store id, keeps the plain Memory flag. A remote harness reports its own store id and readiness from the host running it: its Metadata row shows the muted, inert `Connect to the harness to open its memory store.` state while detached or while the transport is lost, `Memory store has not been created yet.` while a live harness has no store, and the green Open memory store button once the far host reports a store. A memory action on the far host publishes that readiness while the harness is attached. Reattaching restores it from the far host's live process list. Opening the store from the metadata row uses the requesting harness's own store and is refused with that command's own refusal when `sql` is disabled (see [[agent-memory]]). The SQL tab a remote harness opened from that button closes when the harness detaches, its transport is lost, its process ends, or either tab closes; reattaching opens a fresh tab against the same live store. On a local harness with a ready store, the Memory flag is a native button named and tooltipped "Open memory store", drawn with the green brain treatment directly after the MCP flag. A single pointer click only focuses it; a pointer double-click, Enter, Space, or an assistive activation each sends one request carrying only the harness label. The request opens or focuses the SQL tab through the existing path, with no local modal or error surface; a failed open reaches Notifications with the server's existing error text. While the store is absent the row shows a muted, inert icon named and tooltipped "Memory store has not been created yet.", and while it is disconnected the row shows one named and tooltipped "Connect to the harness to open its memory store."; neither takes a tab stop. Launching on another host with `on <address>` mints no id on this machine. The launch records the same memory decision for the tab, so the tab shows the Memory flag, and sends that decision to the far host with the spawn request. The far host uses the supplied id or mints one for its harness, only when the request carries both MCP and memory, and keeps the store in the remote project's `.janissary/memory/`. `--no-memory`, `--no-mcp`, `--offline`, and a launch made while the local server is not running send no memory and show no flag. The far harness's `memory` calls are answered on the far host, even while the link is down (see [[agent-memory]]).

### Delegated run records

A delegated run gets one record when it is published, and that record's identity is fixed for its lifetime: its run ID never changes, and the caller incarnation that launched it stays its owner. Every status, result, list entry, and `harness://runs/<runId>` link for the run therefore names the same run and is visible only to that owner. Settlement changes the run's status, reason, timestamps, progress, clarification, answer, and child identity, never its run ID or owner. Closing the child tab retires the child identity but keeps the record readable; ending or replacing the owner's session discards it, and a later tab that reuses the owner's label never sees it. Every run status is either non-terminal or terminal: `provisioning`, `running`, `waiting_for_input`, and `waiting_for_usage_limit` are non-terminal, while `completed`, `failed`, `cancelled`, and `timed_out` are terminal. A run whose provisioning fails settles `failed` with the error as its reason: a workspace request that throws, a clone whose readiness rejects, or a child spawn that rejects. The pending workspace request is cleared, and a child registered before the failure is stopped.

### Delegated caller identity

Every `harness` action requires a live caller session. The scoped bearer a harness receives at launch resolves to the tab incarnation that presented it, and that incarnation is the identity every delegation action uses; the shared server token carries no identity, and a run ID or a label alone grants nothing. A tab's label is only display data: renaming a tab keeps its incarnation, so a run stays reachable from the renamed tab, while a new tab that reuses an old label gets a new incarnation and starts with no runs and no retry entries.

A call with no resolved caller identity is refused before any run is read or created. A launch or list is an `invalid_state`, and an action that names a run is the shared `run_not_found`, so the refusal never reveals whether a run exists. A revoked scoped bearer is refused before dispatch, and the other harnesses' bearers keep working. Closing a caller's tab ends that session: its outstanding runs are cancelled, and its run records and retry entries are discarded. The child tabs those cancellations close are removed in the same close, so none is left behind as an unclosable tab.

### Delegated run ownership

Possessing a run ID is not authorization. The caller incarnation that owns a run can read it with `status` and `result`, send it follow-ups, answer its questions, and cancel it; the child tab incarnation recorded on the run is the only identity that can report its progress or complete it with the final answer. Each action has exactly one owner, so the child cannot read or cancel its own run as the caller, and the caller cannot complete it. An unknown run ID and one owned by another incarnation return the same `run_not_found` refusal, with no reason that tells them apart, and a refused action changes nothing.

Ownership follows the incarnation, never the label: renaming either tab keeps the run reachable, and a later tab that reuses a label does not acquire it. The child incarnation is recorded when the child starts and retired when its tab closes. With none recorded, no identity can report progress or complete the run; while it is recorded, a progress or completion report from it after the run settled is an `invalid_state`, while the same report from any other incarnation, including a tab that reuses the child's label, is the shared `run_not_found`. A result wait rechecks ownership after it returns, so a run discarded while the wait was pending is not exposed; aborting the request releases the wait without cancelling the run.

### Delegated caller questions

A delegated child can ask the harness that launched it instead of the human panel by passing `audience: "caller"` to the `question` tool. The question is not registered on the child's tab: it is written into the immediate caller's terminal as one structured prompt carrying the run ID, question ID, kind, question text, and option fields, and the child's call waits for the answer the caller submits through the `answer` action. The question joins the same queue as the caller’s run events. Each gets its own paste and Enter when the caller’s terminal is live, ready, and free of a pending question panel. A nested child reaches its own direct caller, never the root caller. Omitting `audience` keeps the ordinary human panel, including for a delegated child, and only `caller` is accepted when the field is present. The pending question is held on the run record, so a second caller-routed question waits behind the first. Holding or clearing the pending question advances the run's update time, so the run's status snapshot never keeps a stale timestamp while a question is pending.

The `answer` action names the run, the pending question ID, and the answer. Only the question that is still pending settles: a wrong ID, a question that was already answered, and an answer the panel's own per-kind or batch validation refuses all return `invalid_state` and leave the pending question unchanged. A batch answer is the JSON text of the id-keyed object the panel submits, so it must answer every batch item validly. A matching answer clears the pending question before the child's waiting call resolves with the formatted answer, so the child continues exactly as a panel answer lets it. Aborting the child's call, the child exiting, and the run reaching a terminal status all release the pending question, and a later answer is refused.

If the caller's terminal fails to accept the question's paste or Enter, the child's question call returns `The delegated caller is not reachable.` The failed question clears, and the live run returns to `running`. A later answer to that question ID is refused.

### Delegated launch admission and retries

A delegated launch is checked before any run exists. The harness must be one the application knows, the command must contain something other than whitespace, a supplied memory ID must be a lowercase UUID, and a supplied timeout must be a whole number of milliseconds from 0 to 24 hours. Context is optional and may be blank; when present it is kept exactly as given, including internal spacing and line breaks. An invalid launch is refused with `invalid_request`, and it creates no run, starts no child, and requests no workspace. It also records no retry entry, so a later launch under the same request ID is checked afresh and is never refused as a `request_conflict` against the refused one. A delegated role launch names the role in place of harness, model, and effort; admission resolves it against only the role names in the file in effect and snapshots the catalog-enabled entries in file order before any run exists, so an unknown role is likewise refused before any run exists, with no run, child, workspace request, or retry entry (the exact texts are in [[mcp-server]]). A role launch whose resolved snapshot has no entries is refused as `invalid_request` with the reason `Role "<name>" lists no models.`, using the snapshot's stored name, before any run exists, so it creates no run, starts no child, requests no workspace, and records no retry entry. A supplied `events` must be a boolean: a present `events` of any other type, such as `"false"`, `0`, or `null`, is refused with `invalid_request` and the text `Invalid harness request. launch requires a harness name, a nonblank command, and typed optional fields.` before a run exists, with no retry entry recorded. A supplied `keepAlive` interval and `keepAliveLimit` limit are likewise checked before any run exists, for a harness launch and a role launch alike: each must be a whole number of minutes, 1 or more, a limit requires an interval and must be at least the interval (an equal limit is accepted), and each refusal carries its exact MCP sentence — `Invalid harness request. keepAlive must be a whole number of minutes, 1 or more.`, `Invalid harness request. keepAliveLimit must be a whole number of minutes, 1 or more.`, `Invalid harness request. keepAliveLimit requires keepAlive.`, or `Invalid harness request. keepAliveLimit must be at least the keepAlive interval.` — with no run, child, workspace request, or retry entry.

A launch without a request ID always starts a new run. When a request ID is supplied, the retry key is the caller's live session plus that ID. A retry with the same arguments returns the original receipt (the run ID and its initial status) and starts nothing new, while a retry with different arguments under the same key is refused with `request_conflict`. An omitted `events` and an explicit `events: true` count as the same argument, so a retry that switches between them returns the original receipt, while changing `events` between that default and `events: false` is a `request_conflict`. Each retry returns its own copy of the receipt, so changing a returned receipt never changes what a later retry returns. A tab that reuses a caller's label in a new session starts with no retry entries, and ending the caller session discards its runs and retry entries together.

### Delegated run refusals

Every refusal from the `harness` tool carries one of four stable codes: `invalid_request`, `run_not_found`, `request_conflict`, or `invalid_state`. Each code has one fixed default message, in that order: `Invalid harness request.`, `Harness run not found.`, `Harness launch request conflicts with an earlier request.`, and `Harness action is unavailable in the current state.` A short single-line reason follows the message when it is safe to show: a reason containing a line break, a control character, or a Unicode line or paragraph separator is dropped, and a refusal never carries a path, a token, a label, or internal detail. A malformed call is an `invalid_request`, including an unknown action or a field of the wrong type, because the MCP layer passes every harness field to these checks whatever its type. The one exception is a call with no `action` at all, which the MCP layer refuses with its own input-validation error. An unknown run and a run the caller may not reach are both `run_not_found`, with no reason that would tell them apart. A retry whose arguments changed under the same request key is a `request_conflict`, and an action that cannot apply in the run's current state is an `invalid_state`. Repeated cancellation is not `invalid_state`: it returns the run's existing terminal status. One documented exception is a launch refused because the remote caller is disconnected, which is an `invalid_state` carrying the reason `Remote caller is disconnected.` A far-host role launch refused before admission because the roles relay fails is the other such exception: `invalid_state` carrying `Janissary is not connected.`, before any run exists and with no retry entry. Every harness reply uses the same envelope whichever action produced it: a refusal carries the refusal text with the error flag and no structured content, and a successful reply carries its value as both the JSON text and the structured content.

### Delegated run cancellation

A caller can cancel a run it owns, and cancellation settles the run `cancelled` with a reason. A run still provisioning is cancelled too: its pending workspace clone stops, and a clone that finishes afterwards is released instead of opening a child tab. A child whose spawn finishes after the run settled is stopped as soon as it appears, so a cancel that lands mid-spawn cannot orphan it. A run paused on a usage limit or waiting for input is cancelled the same way, and its pending resume or clarification is cleared. Cancelling stops the child through the same tab-close and remote-process disposal paths an ordinary close uses, so no child process outlives its run. A workspace clone whose cancel fails is treated as best effort: the failure cannot keep the run from settling or stop the remaining runs from being cancelled. A child stop that fails is best effort the same way: the failure is contained and the run keeps its settled outcome.

Closing the caller's tab, ending the caller's session, or shutting down the server cancels every outstanding child of that caller, including ones that are provisioning or paused. Ending the caller's session then discards its run records and retry entries. Shutting down the server cancels every outstanding run through its record with the reason `Server shutdown.`, then discards all run records and retry entries. Closing a parent run cascades to its descendants through each child's direct caller link, so a grandchild is cancelled through its own parent and the same ownership and lifetime rules hold at every depth. A run launched from a delegated child's tab records that child's run as its direct caller, resolved from the launching tab's live incarnation rather than its label, so the cascade reaches a nested launch without waiting for the child tab to close.

Cancellation is idempotent: cancelling an already settled run returns its existing terminal status and leaves its result unchanged. It is driven by the run's own cancellation, so aborting an unrelated prompt in the caller's harness leaves a delegated run live. Cancellation is scoped to the run it names and that run's descendants: every other run keeps its status and stays live, even when it shares a caller with the cancelled one.

### Delegated run deadlines and result waits

Every delegated run has its own deadline. It starts when the launch receipt is issued, defaults to 24 hours, and a launch may ask for a shorter one, up to the same 24 hours. The deadline keeps running while the run provisions, waits for input, or pauses on a usage limit: resuming a paused run never extends it. Reaching the deadline settles the run `timed_out` with a reason and stops the child, including one still provisioning or paused, through the same teardown a cancellation uses. Like a cancellation, it also cancels the run's nested runs through their direct caller links, without waiting for the child's tab to close. A run that already settled keeps its outcome.

A result call may wait briefly for the run to settle. The wait is optional, defaults to none, and is at most 30 seconds; a negative, fractional, or longer value is refused. The wait belongs to the request, not to the run: when it expires the call returns the run's current status and the run keeps going, and ending the request releases the wait without cancelling the run. A wait that ends, whether by expiry, request abort, or settlement, releases its hold on the run instead of staying attached until the run settles. A settled run's result, with its answer and run link, is readable whether or not a terminal event was delivered.

### Delegated run resource

A terminal result carries a `harness://runs/<runId>` MCP resource link. The resource address is that run link itself, so the link a result carries always names the run's resource and the two can never use different formats. The caller that owns the run can read that link and gets the same snapshot the `result` action returns, as JSON and with no wait: the run's status, reason, update time, optional resume time, latest progress, pending clarification ID and question, answer, and run link; on a role run that snapshot also carries its `attempts` from the first attempt and, once an attempt commits, its `servedBy` serving entry, and neither field is present on a launch that named no role. The link stays readable for as long as the caller's session lives, including after the child tab has closed. Reading a link for an unknown run, a run owned by another session, or a run discarded with its ended session returns the same `run_not_found` refusal as the tool, with no detail that would tell them apart. A read with no resolved caller identity returns that same refusal, whether or not the run exists. The snapshot is served as JSON, and a refusal is served as plain text, because its text is the tool's plain-text refusal rather than a JSON document. The resource is read-only: it never provisions, waits for, resumes, sends to, or cancels a run. It is served by the same MCP endpoint and obeys the same bearer and origin rules as the tools, so a missing or invalid bearer is refused before the read.

### Delegated child launch

A launch answers with a receipt naming the run and its initial status before any workspace request or child start runs, so the caller holds the run ID while the child is still provisioning.

A local or remote delegated child gets a tab label with only the last 12 hexadecimal characters of the run ID. The run ID `3f104f01-327c-4a5b-82dd-0123456789ab` gives the child the label `0123456789ab`. If that label is taken, the new tab appends the first available numeric suffix starting with `-2`. The tab strip applies its configured label length limits. The full run ID from the receipt remains the identifier for tool calls.

A delegated child nests under the harness that launched it when that harness is its verified live caller on a background delegated launch, and opens in the background in that harness's group and, when that harness is a center-action tab, in its pane (see [[tabs]] for hierarchy membership, sibling order, selection, and close rules): the caller keeps its active tab, its displayed body, and keyboard focus, even when the user is viewing a tab in a later group that the child's arrival shifts along the strip. The child is reached through the nested strip inside the caller's body or through the tab navigator, which focus its terminal once it is ready. A delegated child can launch a child of its own the same way, nesting under itself. The child gets a fresh networked workspace and starts with the E2E browser, MCP, memory, Auto-approve, and Auto-resume enabled. That workspace is named by the last 12 characters of the run id on either host — the child's tab label locally, and the far host's run-clone folder for a remote child — and a remote projected child's workspaced flag names that workspace in its tooltip (`Workspace: <id>`) instead of showing it in the metadata row, including after a reconnect restores it from the Attach inventory. A child projected from a remote host shows the same launch flag icons in its metadata row as the far-side launch carried — Auto-resume only where the harness supports it — including after a reconnect restores it from the Attach inventory. Its memory store id is the one the caller passed, or a fresh random lowercase UUID minted on the caller's host; it reaches the child only together with the three MCP variables, and the tab keeps it server-side like any other harness launch. While its workspace clone is still provisioning it shows the ordinary provisioning placeholder, and no harness process starts before the clone is ready.

The child's tab and process identities are recorded on the run as soon as they exist. A provisioning failure settles the run failed with the original error, and the placeholder shows the ordinary failure treatment. A launch the harness refuses before creating a tab settles the run failed with the refusal as its reason, and no child tab opens. A launch that throws after opening the child tab settles the run failed with that error and tears the child tab down; a launch that throws before any tab exists leaves every other tab untouched. A person closing the child tab before the run settles settles it cancelled with the reason `Child tab closed.`, whether the child was still provisioning or already running; a harness process that exits on its own settles it failed, and the tab close that exit causes is not a person close. The first terminal outcome stays: a close or exit after settlement changes nothing. A successful completion ends the child too: once the answer and run link are recorded, its tab closes and its workspace is released, and the completed run stays readable through `result` and its run link.

Inside a displayed harness body, above its metadata bar, a harness with a parent, siblings, or children shows a nested strip. The strip lists the immediate parent first when an eligible parent exists, then the displayed tab's eligible siblings in sibling order, then the displayed tab's eligible direct children in sibling order. Siblings are shown whenever the displayed tab has a parent identity, even when the parent entry itself is absent because the parent is hidden or docked. Each entry shows its relationship prefix (`parent:`, `sibling:`, or `child:`) joined directly to the tab's display alias when it has one and otherwise its ordinary label, and the prefixed label as a whole is shortened to the configured label limit, prefix included. The alias and prefix change only what is shown: routing still uses the ordinary label. The strip is omitted only when none of the parent, sibling, and child runs is present. A child entry is there as soon as the child's tab exists, including while the child is still provisioning or reconnecting, and opening it shows the child's ordinary body. What selecting an entry and closing a child do is stated in [[tabs]] and is not repeated here.

A local or remote Codex child launched through the harness MCP tool skips the startup update check and any prompt for a previously detected update. Interactive Codex tabs follow the host's usual update settings.

When a local or remote delegated Codex child shows its sign-in menu before receiving the task, the run settles `failed` with the reason `Codex requires sign-in on the host running this harness.`. The child tab closes, its workspace is released, and the task and any queued follow-ups are discarded. The caller can read the failure through `status` or `result`. A Codex tab opened interactively keeps its sign-in menu.

A delegated launch may name a model and an effort level for the child. The combination is checked before the run exists: the model must be one the chosen harness knows, and an effort the harness cannot express is refused. A launch that names a model is refused with an invalid request when the surface launching it cannot check the harness's model catalog; it is never admitted unchecked. The host that launches the child checks its effective catalog: on the local host that is its own catalog, and on a far host it is the copy of the local host's catalog sent to that host, never a catalog read on the far host itself, so a delegation on a remote host validates against the local copy that host holds. Effort is Janissary's own setting, and Janissary translates it into whatever the child's harness understands when it launches the child. Claude and Codex receive the model and effort as their ordinary launch settings, translated into their own flags, and the child's metadata shows whichever of the model and effort were named, whether the child runs on the local host or is projected from a remote host. OpenCode has no model or effort flag, so it receives the model through its inline launch configuration, Janissary converts a requested effort into that model's variant, written `<model>#<effort>`, exactly as an interactive `harness opencode --model <model> --effort <level>` does, and its metadata likewise shows whichever were named. A local or remote OpenCode launch that names both a model and an effort is admitted without checking the effort against the model's variants; OpenCode decides what to do with a variant the model does not offer. An OpenCode effort without a model is refused with `Invalid harness request. OpenCode effort is a model variant and requires a model.`, because the variant needs a model to attach to. A delegated launch that names a role shows that role as a chip ahead of the model and effort chips on the child's tab, whether the child runs on the local host or is projected from a remote host, beside the serving entry's model and effort.

A delegated launch may name a keep-alive setting for the child. A local child opens with that setting, so its host keeps its cache warm; a remote child carries the same setting on its spawn and announcement frames, so the far host keeps it warm there instead. Every attempt of a role run carries the caller's setting, first and later attempts alike, and a launch with no setting carries none on any attempt.

The same effective catalog is exposed through two read-only MCP resources, `models://catalog` for the whole catalog and `models://catalog/{harness}` for one harness (see [[mcp-server]] and [[models-tab]]). Both serve the JSON shape of the override file: ordered records with `id`, an optional `name`, and `disabled` and `hidden` flags only when true, keeping duplicates and hidden records. Either the shared server token or a harness's scoped bearer can read them without a caller identity, under the same bearer and origin rules as the other MCP resources; an unknown harness gets the JSON-RPC resource-not-found error. On the local host a new read sees the manager's current catalog, so a reload, a Delete, or a completed Refresh takes effect without a restart. On the far host the endpoint serves a copy of the local host's effective catalog — sent when the session starts, refreshed every time the session becomes ready and again whenever the local catalog's content changes while the session is ready, and held at its last received value while the link is down — and delegated-launch admission checks that same copy, so the resources and admission agree and editing the remote override changes neither. A hidden enabled record is admitted, while an id whose records for that harness are all disabled is refused before a run exists with `Invalid harness request. Unknown model for harness "<harness>".`

A client choosing a model for a delegated child can watch the local catalog resources instead of holding a cached copy: a modern subscription reports a content change through the full and changed harness URIs and reports a harness key change through the resource list, so the next launch choice can re-read what admitted it. No notification is sent for an unchanged catalog. The far endpoint sends the same notifications when its copy changes — the full URI first, then only the changed harness URIs, and a resource-list change when the set of harness keys changes, with an equal copy sending nothing — so a launch there follows the latest copy sent to that host (see [[mcp-server]]).

For an OpenCode child, a session is created for the launch before the child process starts and the process attaches to that session, so selection of a known session begins once the child is running and before any launch prompt is scheduled; when no session was created for the launch, the started edge begins the search for the child's own private session instead. A first prompt is delivered only after that selection succeeds: a prompt that comes due first waits, and it is dropped when the selection is refused or the run settles first. The search keeps looking for a short bounded time while the child terminal is alive and the run is unsettled, ends the wait at once when the run is cancelled, and accepts only the newest top-level session in the child's workspace created since the run started, never a subagent or pre-existing session. Selecting the session never blocks the rest of the app: other tabs, terminals, and client messages keep working while the session is discovered and its model and variant are applied, and cancelling the run stops any request still in progress. Once the session is running, the app applies the model, and the variant converted from any requested effort, to it and reads the effective model back from the session itself; Janissary's launch record is not taken as evidence that the provider accepted it. The variant is neither checked against the model's variant list nor read back, so a model that lists no matching variant, or a session that reports a different variant, still runs and receives its first prompt. If no session appears before the wait ends while the run is still live, OpenCode refuses the model, or the session reports a different model, the run settles failed with a reason and the child is stopped. When OpenCode refuses the model switch, that reason names the requested model and, when one was requested, the effort, since OpenCode does not say which of the two it refused. When the session reports a different model, or none, that reason names the requested model and says nothing about the effort, since the variant is not read back. A selection that rejects for any other reason, such as a failed session request, settles the run failed with the error's text and stops the child the same way; a rejection that arrives after the run already settled changes nothing. The same selection runs on whichever host launches the child, local or far: a far-side child's session is found through that host's process table and run clone directory, and its first prompt is withheld until the model has been applied and measured there. The OpenCode server behind that session belongs to the child's own workspaced launch and is released with its tab resources; it is never shared with the caller's own OpenCode process.

### Delegated prompt delivery

A delegated child receives its task and any context the caller supplied as one first prompt, task first and context after it. The first prompt ends with a run note naming the run's ID, the same ID the caller's receipt carries, and telling the child to report progress with the `progress` action and hand in its final answer with the `complete` action using that ID, so the child can settle its own run without a follow-up. A blank or omitted context contributes nothing, and follow-ups are delivered exactly as the caller wrote them, without the note. The first prompt is queued when the run is published, so a follow-up sent while the child is still provisioning always waits behind it.

The caller can send follow-ups while the child is provisioning, working, asking a question, or paused on a usage limit. The task and follow-ups are submitted in order on both local and remote hosts. Each prompt waits until the registered child terminal is still running, the harness is ready, and any pending question or usage-limit pause clears. A question panel on the child tab also holds delivery. Once a prompt’s paste and Enter finish, the next prompt can proceed. Delegation assumes no external typing and never waits for the input box to look empty. Closing the child tab or settling the run discards queued prompts. If a paste or Enter fails, that prompt is dropped, the next prompt can proceed, and the run keeps its status.

A child that has received its prompt stays `running` until it reports a terminal outcome, even while its screen looks idle. `waiting_for_input` is reported while a caller-routed question is held on the run, and `waiting_for_usage_limit` while the run is paused at a usage limit. The run returns to `running` when either wait clears. A question open on the child's own tab through the ordinary question panel blocks prompt delivery without changing the run's status.

### Delegated usage-limit continuation

A delegated child that stops on a subscription or usage limit is continued by the run host rather than left parked. While a limit is pending the run reports `waiting_for_usage_limit`, and delivery stays blocked even when the child's screen looks idle. A pause may carry the instant the limit is expected to reset, or none at all when the screen states no reset the app trusts.

For Claude, which resumes itself by default, the app first observes whether Claude is holding the session for the reset. A native wait owns the resumption: the run stays blocked until Claude continues on its own, and Janissary schedules no resume beside it. A limit is recognized only from Claude's own notice wording, a limit reached or hit followed by when it resets, so ordinary output that mentions a limit and a reset, or Claude's approaching-limit warning, never pauses the run. The reset is read from the notice's own row, up to a full stop or the end of that row and before any parenthesised suffix such as a time zone, so a notice with no trailing full stop, or one followed by Claude's status and composer rows, still yields its reset. A recognizable stop qualifies for a Janissary fallback when the reset parses successfully and Claude has no native wait active. At most one fallback is scheduled per blockage, as an `auto-resume` entry on the child's own schedule carrying the same resume prompt an ordinary auto-resume uses; an unchanged limit screen never re-arms it, even after its stated reset has passed and the entry has fired, and a native wait withdraws one already scheduled. When the reset cannot be parsed, the run stays blocked and badged until the limit clears on its own.

For OpenCode and Codex, the run mirrors a scheduled resume when the child has one. A recognized live notice without a trusted reset also pauses the run, with no resume time or scheduled entry. The hidden child can then raise its ordinary idle badge and escalation when it becomes ready. The paused run still counts as outstanding work for its caller. When the notice clears or a scheduled resume leaves the schedule, the run returns to `running` and queues one resumed lifecycle event for the caller if events are enabled.

A delegated child whose run executes on a remote host is continued by that host, not by the caller's side: the same limit handling runs beside the child, so its record is badged and its blocked and resumed events are queued exactly as for a local child. The caller's side never schedules a resume for a delegated child, so one limit always has one resumer. An ordinary remote harness tab that is not a delegated child keeps the existing split, where the far side reports the limit and the caller's side schedules the resume.

Settling the run withdraws any pending continuation: an entry Janissary scheduled is cancelled, the record's continuation state is cleared, and no resumed event is queued by the withdrawal, so no resume fires after the run is over.

For a role launch, a usage-limit notice latched on an attempt before any commit does not by itself end the attempt. If a sign-in or startup-refusal signal then arrives for that attempt, the walk advances to the next entry and the advanced attempt records the later signal's error rather than the latched limit's error; on the last entry the same later signal exhausts the walk, with the attempt recorded failed with the later signal's error and no further entry. An exit or failure ending through the same latch instead records the latched limit's error on that attempt. A child reported busy after its first prompt was typed commits the attempt even when it has sent no progress report, so a usage limit first observed after that busy report parks the same child instead of advancing the walk. When an attempt advances, follow-ups sent while it was running stay queued behind a fresh first prompt on the next attempt: the next child receives that prompt exactly once ahead of those follow-ups, and the original prompt is not delivered a second time.

In those terms, a pre-commit limit notice — one observed before the attempt commits — advances the
walk immediately and withdraws that attempt's usage-limit continuation instead of parking the run
as `waiting_for_usage_limit`. A post-commit limit notice — one first observed after the attempt
commits — does not advance and does not withdraw the continuation: for a delegated launch the same
child parks and resumes through today's continuation, locally and, for a far-host child, through
the remote mirror on the host running it, and for an interactive launch the committed tab is left
alone to its ordinary auto-resume or native handling.

### Delegated run events

The original caller learns what its child is doing without polling. A run reports a started event when the child begins running, a blocked event when it starts waiting for a caller-routed answer or a usage-limit resume, a resumed event when it runs again, a progress event for each progress report, and one terminal event when it settles. Each event carries the run ID, the event kind, and the status snapshot taken when it happened, the same snapshot a `status` call returns, including the latest progress and any pending clarification's ID and question, and is written into the caller's own terminal as one structured prompt. For a role run, the first progress report commits the running attempt, so the progress event that report queues already shows that attempt as served and names the serving entry.

A launch may pass `events: false` to opt that run out: no started, blocked, resumed, progress, or terminal event is recorded for it, and none of those prompts is written into the caller's terminal. Omitting `events`, or passing `events: true`, keeps every event above, so the default is `true` and an existing caller sees the same stream; every other run of the same caller keeps its events. Caller-routed questions are unaffected and still write into the caller's terminal through the same queue. `status`, `list`, `result` — including its answer and run link — and the `harness://runs/<runId>` resource keep their shapes and content, and no snapshot exposes the setting. A nested launch reads only its own `events` field, defaulting to `true`, whatever its parent run chose.

The caller receives events one at a time in order while its original session is live, its harness is ready, and its tab has no pending question panel. A progress report replaces the previous undelivered progress event, so a burst of progress leaves only the latest, while started, blocked, resumed, and terminal events keep their order. A progress event stays replaceable until the shared write queue can start its write, so a caller terminal that is busy or already has another write in flight never turns one progress slot into several prompts. While the caller's link is down the queue is paused and the progress event stays replaceable too, so reconnecting delivers only the latest report instead of a stale duplicate. Delivering an earlier event does not turn a later progress report into a second entry, and once the progress event itself has been delivered a later report appears as a new event behind anything already queued.

A caller terminal that can never accept a write again is distinguished from one that is merely not ready. It is gone for good when its tab has closed, its remote session has ended, its label now belongs to a different session, or its harness has exited; a terminal that is provisioning, busy, or waiting on a question, is not gone. Once it is gone, the drain stops retrying instead of running for the life of the tab, and the events still queued for it and any pending write are dropped.

Every run of one caller writes through one shared queue for that caller's terminal, and a caller-routed question joins the same queue. Each question or event waits for the preceding paste and Enter to finish before it can submit. The queue ends with the caller session, dropping anything still waiting.

The terminal event is the last event and is delivered exactly once, carrying the run's final answer and run link when available. The answer and link are recorded before the child is closed, so a terminal event delivered after the child tab has gone still names the run and its result. Ending or replacing the caller's session discards the queued events with the run record; they are never delivered into a later tab that reuses the caller's label.

### Outstanding delegated work

A caller's new run counts as outstanding as soon as the launch is accepted, before the workspace or child starts. This applies even when the launch uses `events: false`.

A caller has outstanding delegated work while any direct run is active and has no pending caller-routed question, or while it has any queued event or pending terminal write from its runs. Queued events can keep work outstanding after a run settles. When a child asks the caller a question, the caller stays outstanding as the question joins its delivery queue, including when the launch used `events: false`. If the caller is unreachable at registration or the question's terminal write fails, the live run returns to running and the caller stays outstanding throughout. Once the caller's delivery queues drain, a delivered question that still awaits an answer contributes no outstanding work. A terminal write counts until its Enter succeeds or the write is dropped. A paste or Enter that the caller's terminal fails to accept drops the write, so it never counts as delivered.

If the child reports progress while its question still awaits an answer, a newly queued progress event counts as outstanding caller work as soon as it enters the queue, even while the caller's terminal cannot accept the write. A report that replaces an already queued progress event keeps that work outstanding. With `events: false`, progress reports add no outstanding caller work.

A delegated child has outstanding work while its run is active. During a usage-limit wait, it counts only while the harness is expected to resume on its own or Janissary has scheduled a resume. The child starts or stops counting as soon as that expectation changes, even if the run stays paused and its reset time stays the same. For runs with events enabled, one blocked event is queued when the wait begins. Events still awaiting delivery to its caller do not extend the child's own run. A nested harness can have outstanding work in either of its direct roles. Work belongs to the current session that owns it, so a replacement tab with the same label starts with no outstanding work from the prior session.

Checking a tab for outstanding work reads only the runs it called and the run it serves as a child, if any. Settled runs retained for other sessions add no cost to that check, so the check stays as cheap late in a long delegation session as it was at the start. A child whose tab closed, or whose role attempt was replaced by a new child tab, stops counting in that run as soon as the replacement takes over.

### Launch prompt (`with <prompt>`)

A trailing `with <prompt>` clause gives the new harness an initial prompt that is typed and
submitted into it once it is ready, so a launch and its first instruction happen in one command:

```
harness claude with fix the failing tests
```

The clause comes **after** every option — everything from the standalone `with` keyword to the end
of the line is the prompt, taken verbatim with its internal spacing preserved. Because the clause is
split off before options are read, words inside the prompt that look like flags or keywords
(`-w`, `as`, `--model`, …) are treated as prompt text, not parsed as options.

- `harness claude with` (no text after `with`) — error: `Usage: harness <claude|opencode|codex> [options] with <prompt>.` No tab is created.
- `harness claude` with no `with` clause launches an empty harness exactly as before.

The prompt is delivered by a single one-shot
schedule entry is attached to the new harness tab and fires as soon as the harness is running,
typing the prompt and submitting it. If the harness is not yet ready the delivery retries on later
ticks; if the tab never opens or exits first, the prompt is simply never delivered. Because
launching is an ordinary command, wrapping it in a `schedule` command runs the whole launch — fresh
harness plus injected prompt — at a future time (see [[scheduling]]).

How it works: the app watches the harness's rendered-screen text (not an image), captured about a
second after output settles. When that text shows claude's permission menu — the highlighted
`❯ 1. Yes` default followed by a final `No` option numbered anywhere from `2.` to `9.` (`2. No` on a
two-option gate, `3. No` on a three-option gate, `4. No` on the four-option gates that add a
"Yes, and don't ask again" or "Yes, allow reading from … from this project" option plus "Yes, and
switch to auto mode") — the app
injects the Enter keystroke
to accept the highlighted "Yes" (it is a numbered menu, so a literal `y` would not work) and records
an `auto-approve` notification, rendered as `<label>: Auto-approved a permission prompt` (see
[[notifications]]). Detection keys on the menu structure and on the absence of claude's live input
caret (its own `❯` prompt) below the options — an active gate replaces the input box, so the caret
is gone. This lets a gate be detected regardless of the passive chrome claude pins beneath it (the
footer hint, a task panel that pushes the options well above the bottom of the screen, status
lines), while gate-shaped text that has scrolled up and been superseded by claude's prompt — where
the input caret is back on screen — does not trigger an approval. The lowest highlighted menu on
the screen is the one checked, so gate-shaped text higher in the transcript, followed by a past
prompt line, does not mask a live gate below it. That covers a subagent's gate that carries
claude's "auto mode handles these prompts for you" tip, a boxed command, and a "switch to auto mode"
option wrapped onto a second line. It also covers the same gate clipped at the right edge of the
screen, where the "switch to auto mode" option, the `No` option, and the footer's background-agent
hint are cut off mid-word. And it covers the gate when the wrapped "switch to auto mode" option is
shown whole but the footer's background-agent hint is truncated with an ellipsis.

At the moment of a successful auto-approval, the app also saves the harness's on-screen text to a
file and attaches a clickable, outline-style clipboard-icon link before that same notification line's
text; clicking the link opens the captured text in an ordinary editor tab, so the user can review
exactly what was auto-approved after the fact. The capture file is written whenever the notification
is recorded, which is every successful auto-approval — the line is held in the notification queue
whether or not a feed is open, so there is no approval whose capture nobody could read. A prompt
still awaiting the user with auto-approve off gets no capture and no link.

An approved prompt that comes straight back is approved again, because an identical prompt re-asked
at once (a subagent re-running the same command, or retrying one) looks the same as a prompt that never
cleared. Each repeat is reported as its own approval. The guard compares the gate itself, not the whole
screen: a spinner frame, clock, or task panel redrawing around a gate the keystroke cannot clear does
not count as a different gate and does not restart the count. What a gate asks to do is part of the
gate, so two gates with the same question and options but different commands are different gates. When
several subagents ask for permission at once and their prompts appear one behind another, each different
request is approved with its own count, however many are waiting. Only when the same gate is still there
after three approvals in a row, with no other gate in between, does the app stop re-sending the
keystroke. It records `<label>: Auto-approve could not clear the permission prompt;
standing down` once and leaves that gate alone until a different gate appears. Any different prompt,
or a screen with no gate, restores the full three approvals. That stand-down line carries
its own capture link the same way an approval does: the screen that redrew unchanged is saved to a
capture file when the line is recorded, and clicking the link opens it in an editor tab, so the user
can see which prompt auto-approve could not get past without switching to the harness tab. A
stand-down never turns the metadata row's auto-approve flag green. Auto-approval is in-memory
per launch — like the harness tab itself, it is never persisted or restored. As with
every notification, the `auto-approve` line is held in the notification queue and shown as a toast
when no feed is on screen — except when it is replayed from a detached session, which never toasts.

A harness tab opened with `-y` shows the auto-permitting flag icon in its metadata row, which turns
green once auto-approval clears its first permission prompt — see Metadata row in `tabs.md`.

For a remote harness tab, all of this — gate detection, the injected keystroke, the notification,
the capture link, and the stand-down behavior — works identically whether the tab is attached, mid
reconnect, or fully detached with no local client watching at all, since detection runs on the far
side rather than against locally streamed bytes for a remote tab (see [[remote-server]], "What is
computed where"). A notification raised while detached queues and appears in the notifications feed
on the next attach, timestamped at when it actually happened rather than at reattach time, and is
otherwise indistinguishable from a live one.

An ACP agent can separately ask the human a free-text question, a multiple-choice question, a single
choice from described options with an optional preselected default, or a multi-select of described
options with optional defaults and a cap by issuing a `question ask`, `question approve`,
`question choose`, `question pick`, or `question batch` command. This human-answer channel is independent of harness
auto-approve and does not change how harness permission prompts are recognized or answered. See
[[agent-questions]].

### Auto-resume after a usage limit (`--auto-resume` / `--no-auto-resume`)

A harness tab can also stop for a reason no permission prompt covers: the subscription or usage limit
it is running out of. The harness prints a limit banner naming the moment it will accept work again
and then waits. This feature reads that moment out of the banner and has the harness pick the task
back up on its own.

Auto-resume is **on by default** for every harness whose limit screen the app recognizes, which
today means **opencode and codex**. `--auto-resume` confirms the default; `--no-auto-resume` opts out
and wins if both are present. A harness with no recognized limit screen refuses the flag:
`--auto-resume is only supported for the opencode and codex harnesses.` The flag is deliberately
long-form only — it has no short letter, unlike `-y`. Auto-resume is per launch and in-memory: like
auto-approve, it is never persisted or restored.

claude is absent because it resumes itself — it waits for the limit and carries on by default.

**Recognition.** The app reads the same rendered-screen captures taken for
[screen capture](#screen-capture), about a second after output settles, and needs two things in the
trailing non-blank rows of that screen: the limit wording, and the reset it states. How many trailing
rows is read is **eight** for codex's banner and opencode's footer banner (opencode's transcript
notice, below, is read from sixteen), which covers a recognized banner and the composer block the harness keeps
painted beneath it: codex's banner wraps across three rows at the eighty columns a harness tab gets by
default, above its input box and send hint, and opencode's sits in the footer above the input, hint
and model rows. Three reset forms are read, in the shapes codex prints them:

- a clock time — `try again at 1:20 PM`, `1:20pm` or `13:20`, all the same time;
- a date and a clock time — `try again at Jul 8th, 2026 10:59 AM`, the weekly-window form, whose
  year is read and ignored;
- a duration — `try again in 4 hours 23 minutes`, whose tokens are added together.

Codex may put upgrade and account-usage links between the limit wording and the reset clause, for
example `You’ve hit your usage limit. Upgrade to Pro (https://chatgpt.com/explore/pro), visit
https://chatgpt.com/settings/usage to purchase more credits or try again at 12:33 PM.` The links do
not affect recognition; the time after `try again` is the reset used for scheduling. codex wraps that
banner across three rows at the eighty columns a harness tab gets by default, so it is recognized
however the tab is sized and with its composer painted beneath it.

opencode names its limit in one of two places. Older releases paint a footer banner that states its
reset as a duration — `Usage limit reached. It will reset in 1 hour 59 minutes.`, with the window
named ahead of it (`5 hour`, `weekly`, `monthly`) when the response names one — so it uses the
duration arm alone. That banner is cut to 80 characters on screen, and the limit wording plus the
reset always fit inside that.

Current releases paint a usage-limit notice in the transcript instead: a title ending in
`usage limit reached` (`OpenCode Go 5 hour usage limit reached`, `<model> usage limit reached`, or
`Usage limit reached`), then `Resets <reset>.` ahead of the advice to switch models. Its reset is a
clock time today (`Resets 7:48 PM today.`), a date and clock time (`Resets Dec 1, 7:48 PM.`), or a
bare date for a reset at midnight (`Resets Dec 1.`). The notice sits higher above the bottom of the
screen than the footer banner. Beneath its title are the reset line and its wrap, the Extra Usage
link and its wrapped address, the agent footer row, and the composer's input, model, rule and status
rows, fifteen non-blank rows in all. So the notice alone is read from the trailing **sixteen** rows.
The resume prompt's own message, once painted beneath it, pushes the notice out of those sixteen, so
a notice the app has already acted on stays history.

A dated reset carries no year the app keeps, so a date more than half a year before today is read as
next year's. A late-December screen naming a January reset waits for January rather than resuming a
minute later.

A stated duration longer than **24 hours** is not trusted, and no resume is scheduled for it — the
tab is still recognized and still badged, exactly as it is today. That covers the footer banner's
**weekly** and **monthly** windows, which state `2 days 3 hours` and `10 days 19 hours`. Of the
footer banner's windows, only the five-hour window schedules a resume. A stated date is trusted
however far ahead it is, so the notice's weekly and monthly windows, which name a date, do schedule
one, as codex's weekly window does. A limit that states no reset at
all (`Try again later.`, or opencode's `less than a minute`, which names no length) is likewise
recognized and badged, and nothing is scheduled: inventing a
delay would be indistinguishable from guessing wrong. Restricting recognition to the trailing rows is
what keeps it to a *live* blockage — a limit banner the harness later quotes in its scrollback sits
far from the bottom of the screen and must not schedule anything. Eight rows still leaves that
guard: a banner codex is still sitting on is within them, and one it has since printed several rows
of conversation beneath is not. The apostrophe in the banner is accepted in either form, since codex
prints a typographic one.

**What happens next.** The resume is scheduled as an ordinary one-shot entry on the tab's own
schedule, named `auto-resume`, for one minute after the stated reset — the reset is the earliest
moment the harness will take work, so the wait is for it and the minute is a margin. The schedule
window and the `schedules` tab therefore show it like any other timer, and if the harness is not
running yet when it comes due the
delivery retries on a later tick. A user cancels it from another tab with
`schedule cancel auto-resume in <label>` — the `in <tab>` clause is required, because a harness tab
has no command line of its own (see [[scheduling]]). When it fires, the text
`resume the task you were working on.` is
typed into the harness and submitted — the harness has no way to know it was interrupted, so it is
told plainly. The delivery is recorded in the feed like any other scheduled command.

A reset that has *already* passed by the time the screen is recognized — codex prints its reset time
without seconds, so a limit hit at 7:36:15 against a reset at 7:36:40 states a time that is already
gone — resumes a minute from now rather than being pushed to the next occurrence of that clock time.
The same rule covers a banner read long after the fact, including one replayed on reattach.

**One resume per blockage.** The same screen redrawn unchanged schedules nothing further. While a
resume is pending, later captures that still show a limit do not replace or move the scheduled
entry, even if the rendered screen changes. If the blockage goes away before the resume is due —
the user bought credits, or the limit was advisory — the pending entry is cancelled. Once the
resume is delivered, a changed limit screen can be recognized as a new blockage; the same unchanged
screen does not trigger another attempt, so a wall the user has to clear — `upgrade your plan`,
`Quota exceeded` — is never repeatedly typed at. A tab closed or exited in the meantime loses the
entry silently, like any other harness timer: harness schedules live in memory and end with the
tab. A user who cancels the entry themselves with `schedule cancel auto-resume in <label>` puts the
flag straight back to plain **Auto-resume**, exactly as a blockage clearing on its own does. Nothing
is written to the tab's transcript.

**The parked tab is quiet.** While a resume is pending the tab's dot stops blinking immediately — the
harness is waiting, not working, the same rule a recognized permission prompt follows — and the tab is
**not** badged unread, and is never escalated into a `harness-idle` notification thirty seconds later.
Nothing is waiting on the user, so a badge would be noise. Normal busy/idle tracking resumes once the
resume is delivered, so a tab that goes idle again while hidden badges then as it always would.

**What the user sees.** Scheduling a resume records an `auto-resume` notification,
`<label>: Hit a usage limit; resuming at 1:21pm`, carrying the same clickable capture link an
auto-approval gets (see [[notifications]]). The tab's metadata row shows an **Auto-resume** flag
while the setting is armed and again once the resume has been typed in, and a green **Auto-resuming**
flag while one is pending — see Metadata row in `tabs.md`.

For a remote harness tab, detection runs on the far side, exactly as gate detection does, but the
resume is scheduled and delivered by the client: the far side reports the limit and the reset it
parsed, and the client — which owns the clock the reset is stated in and the schedule the entry
belongs to — schedules the entry and acknowledges when it leaves the schedule. Only a fired entry
types the prompt; cancelling it clears the pending state without sending anything to the harness.
A limit detected while the tab is detached queues and replays on the next attach like any other
report, and its reset has usually passed by then, so the tab rejoins on reattach. See [[remote-server]].

### Keep-alive (`--keep-alive` / `--keep-alive-limit`)

A local harness tab launched with a keep-alive setting (see [Command](#command) for the flags) keeps
its provider's prompt cache warm by Janissary's own hand: at the set interval it types the fixed prompt
`Keep-alive ping. Do no work and use no tools. Reply with exactly: OK` into the harness, counting from
the moment the harness last stopped working — whether that turn was real or a keep-alive reply. Nothing
is sent before the harness has answered its first real prompt, and none is typed while the harness is
working.

A prompt that comes due is held rather than typed while the user has unsent text in the harness, at a
permission prompt or pending question, at a usage limit, while parked on a scheduled resume, or while
another writer holds or waits for the terminal, so
the user's words and any answer in progress are never changed or submitted by it. If it is still unsent
one minute after it came due — or a sent prompt is never followed by the harness working within a
minute, including after the machine sleeps past its due time — it is dropped and never sent late as a
catch-up. Keep-alive then stays paused until the harness's next real turn ends — even when that turn
finishes too quickly for any capture to show the harness working — which restarts the countdown.

The optional limit ends keep-alive for good once it passes, counted from when the harness process
starts; time spent preparing the tab's workspace before the process starts does not count. A keep-alive
turn that simply finishes is quiet, as described under [Busy/ready status](#busyready-status), and a
permission prompt or question a keep-alive prompt leads to is treated exactly as one a real prompt
leads to.

A tab launched with keep-alive shows the `waiting` state from launch, then `active` while counting down
or being answered, `paused` after a dropped prompt, and `ended` once the limit passes. `waiting` ends
when the first real turn ends with a counted submission behind it, or earlier when a permission prompt
or a usage limit stops the harness after a counted submission while it is not working; while that
screen remains, a due prompt is held as above and drops to `paused` past its window. Closing the tab,
its process exiting, or Janissary shutting down ends keep-alive with the tab: no timer, subscription, or
later write survives it.

## Harness tab data

A harness tab is distinguished by `view: 'harness'` and carries a **harness payload**:

- **name** — the harness identifier (`claude`, `opencode`, or `codex`).
- **program** — the binary that was launched.
- **ptyId** — the live PTY stream id used by xterm.js to attach; empty while `provisioning`.
- **status** — `running` while the process is alive. A `-w`/`--workspace` launch starts at
  `provisioning` instead, for as long as its workspace clone is still being created (see
  [Workspace flag](#workspace-flag--w----workspace) below) — the tab appears immediately with no
  terminal content, and moves to `running` once the clone finishes and the harness process starts.
  The tab is closed as soon as the process exits, so `exited` is not observed in normal operation.
- **exitCode** — would be set alongside an `exited` status; unused in practice since the tab
  closes before it could be read.
- **provisionError** — set only when a `-w` launch's workspace clone fails; shown in place of the
  empty terminal, and the tab closes automatically shortly after.
- **autoResumeState** — where an auto-resume tab is in its own lifecycle: absent while merely armed,
  `scheduled` while a resume is waiting on a usage limit, and `resumed` once it has been typed in.
  This is what the metadata row's auto-resume flag reads (see Metadata row in `tabs.md`).
- **keepAlive** — present only on a tab launched with keep-alive, holding that launch's setting and
  its current state. It starts at `waiting`; the setting never changes after launch, and the state
  is `waiting`, `active`, `paused`, or `ended` as keep-alive runs. This is what the metadata row's
  keep-alive flag reads (see Metadata row in `tabs.md`).

## Layout

A harness tab has **no command bar and no transcript**. When the active tab is a harness view, the
app renders the tab strip above a full-body terminal. Every other tab renders unchanged. Tab
switching continues to work via the tab strip or the Shift+←/→ chord.

## Focus

The xterm terminal is focused automatically in two cases:

- **On mount** — when the harness tab is first created, `term.focus()` is called so the terminal
  is ready for input immediately.
- **On tab switch** — when switching to a harness tab (via Shift+←/→, a tab-strip click, or
  `next`), the app focuses the harness terminal instead of the command-line input. Typing starts
  reaching the harness without any click.

Switching away from a harness tab restores the normal focus model (command-line input for agent
tabs; no special focus for image/page tabs).

## Terminal resynchronization

A harness terminal is a stateful screen fed an incremental stream, and the harness draws only what
changed since its last frame. A terminal that attaches to a harness that was already running
therefore cannot be brought up by the stream alone: a page reload (including the reload a browser
performs after discarding an idle tab), a second window, or a reconnect after the connection was
lost would otherwise show a blank or garbled screen, and the modes the harness enabled at startup
would never be enabled at all.

So whenever a harness terminal mounts, and again whenever its connection comes back after being
lost, it asks the server for the harness's current screen and adopts it: the visible rows with their
colors and attributes, the alternate or normal screen, the cursor's position and visibility, and the
modes the harness has set — mouse tracking and its encoding among them, along with bracketed paste,
application cursor keys and keypad, insert, origin, reverse wraparound, focus reporting, and
wraparound. The adopted state travels in the same stream as the harness's own output, so it lands in
order with it: output before it is already applied, and output after it applies on top.

What it does not restore is scrollback history, scroll margins, the saved cursor, or the cursor
style; after a resynchronization the terminal scrolls back no further than the screen it adopted.
A terminal with no server-side mirror behind it — a shell tab, an inline terminal card, or a
harness running on another host — is unaffected and keeps the ordinary replay of recent output
described in [[sleep-and-resume]].

## Input model

All keys, clicks, and mouse events are delivered to the harness **except**:

- **Shift+←/→** and **Cmd+Shift+[/]** — the tab-switch chord, which bubbles to the window handler.
- **Ctrl+A** and **Ctrl+G** (with no other modifier) — the task picker and tab navigator chords,
  which bubble to the window handler so those pickers open over the harness.
- **Ctrl+Shift+V** and **Cmd+Shift+V** — the clipboard-history popup's chords, which bubble to the window handler for the
  same reason, so the popup opens over the harness rather than the terminal's own paste handling
  (see [[clipboard-history]]).
- Every key while the task picker or tab navigator is open over the tab, so the picker is driven
  instead of the PTY.
- Clicks on the tab strip — handled by the tab strip as usual.

The tab-switch and picker chords are defined once, in `web/src/shared/terminal/window-chords.ts`:
the window handler switches tabs on that same tab-switch definition, and the harness and shell
terminals ask it which keys to let bubble, so a changed chord cannot keep working in one place and
stop in another.

Other Ctrl-combinations (`Ctrl+C`, `Ctrl+D`, `Ctrl+R`, `Ctrl+E`, `Ctrl+Z`, etc.) are sent to the harness.
Reorder chords (`Ctrl+←/→`) are **not** available while a harness is focused; switch to another tab
first.

A file navigator drag released over the terminal types the dragged paths into the harness, as if
they had been typed there — space-separated, anchored with `$workspace/<clone-name>/…` or
`$root/…`, and nothing submitted. Focus moves to the terminal on the drop; see `file-navigator-tab.md` for the
full behavior.

**Shift+Enter** is translated before it reaches the PTY: instead of a bare carriage return
(which would submit), the terminal sends `ESC` + `CR` — the same sequence Alt/Option+Enter
produces in native terminals — which harnesses like claude read as a line continuation. This lets
multi-line prompts be composed in the harness without any harness-side terminal setup. This
applies to every xterm.js terminal in the app (harness tabs, terminal
cards).

### Serialized prompt writes

Janissary also writes into a harness on its own behalf: a scheduled command, a `send <label>
<text>` command, and a delegated run's prompts and events each arrive as a paste followed by a
delayed submit. Only one such automated write reaches a harness at a time; a second waits until
the first has submitted instead of interleaving with it. While one is in flight, typing into that
same harness is held rather than spliced into the paste, and is replayed in the order it was typed
immediately after the submit. If the harness terminal closes or is replaced before the held
typing replays, that text is discarded instead of being delivered to whatever replaced it, and an
automated write that was already waiting when the terminal closed or was replaced is discarded the
same way: only a write started after the replacement reaches the new terminal. A discarded write
releases its turn so the next prompt can start. Typing that arrives when no automated write is in
flight goes straight through unchanged, and so does typing into a replacement terminal while the
replaced terminal's write is still finishing: it reaches the new terminal at once rather than being
held and then discarded with the old terminal's held typing.

A failed automated write does not keep the harness locked: when the paste or the submit cannot be
written, the turn is released so the next automated write can start, and typing held during the
failed write is replayed in order (or discarded if the terminal is gone) instead of being held
forever. A failure while replaying held typing likewise does not block the next automated write.
A waiting write whose paste fails as it starts, including a `send` or scheduled command that has no
one to report the loss to, is dropped and the next write proceeds; neither that failure nor a
failed replay of held typing after a submit can stop the app.

The same serialization covers a harness running on another host: its terminal receives the
automated write over the remote connection, and typing arriving there is held and replayed after
the submit exactly as it is locally.

### Selecting and copying terminal text

A harness normally takes the mouse for itself — claude and the other TUI harnesses ask the terminal
to report every click, drag, and movement to them, and then repaint the screen continuously — so an
ordinary drag across the terminal drives the harness and leaves nothing selected afterwards.
**Holding Shift while dragging with the button down** (on every platform) selects text instead, with a
selection Janissary owns rather than the harness's and not the terminal emulator's. The drag freezes
the screen into an overlay drawn over the live terminal: the harness keeps running and its output
keeps arriving underneath, but the frozen image and the highlight on it never move, change, or clear
until the user dismisses the selection. The frozen image is the visible screen at the moment the
drag started, one screenful — text that has scrolled off is selected by scrolling the terminal back
first and then dragging again. The frozen image is the screen as it was drawn, not a re-drawing of
its text: the harness's colours, its bold and dim runs, and its inverse video are all carried
across as they were painted, on the terminal's own character grid and in its own position on
screen. The cursor is carried across too, standing where it was rather than blinking, since the
image is a still one. Apart from the highlight the overlay is indistinguishable from the screen it
covers, and no other on-screen indicator is drawn. The gesture is
taken outright: the harness never receives the Shift+drag's mouse events, and the surface takes
keyboard focus as the gesture starts, so the copy chords and Chat about this act on the pick even
when focus sat in another field when the drag began. Characters that occupy two terminal cells —
CJK glyphs and emoji — are picked the way they are drawn on that grid: the highlight's columns name
cells, not character positions, and the copied text contains exactly the glyphs the highlight
showed.

While a selection is held the tab stays interactive: typing still reaches the harness. The layer
claims Escape while a selection is held: **Escape** pressed in that terminal is consumed by the
layer, clearing the selection without additionally reaching the harness as a cancel keystroke, and
an Escape pressed anywhere else — another tab, a dialog — never touches the selection at all. The
one exception is the default menu, whenever it
answers for this terminal's own held selection — whether the drag's own release opened it or a
later right-click did (see [[context-menu]]): Escape there closes that menu and clears the
selection together, so a single Escape always leaves copy mode rather than needing a second press
once the menu is gone. Escape on a menu answering for a DOM or editor selection only closes the
menu. A selection clears on **Escape** (in its own terminal, or through a menu answering for it, as
above), on
a plain unmodified click anywhere in the terminal (a click that clears is consumed, not reported to
the harness), on being copied (see below), on a tab switch away from the surface, on a resize, and
on the PTY exiting. A Shift+drag
shifts nothing, and the highlight follows the pointer exactly — including over the last column and
the bottom row of the screen, where the drag is still resolved against the visible grid. A Shift+drag
that never leaves its starting cell picks nothing and unfreezes the screen as soon as the button
releases. A second
Shift+drag replaces it, re-freezing from the screen as it stands then.

**Cmd+C** (macOS) and **Ctrl+Shift+C** (every platform) copy the terminal's current selection to the
system clipboard. Both are held back from the harness only while something is selected. A Shift+drag
that crosses only blank screen — the region below a prompt's last output — picks nothing, though the
screen still freezes while the drag runs: the copy chord reaches the harness unchanged (so `Ctrl+C`
remains the harness's interrupt and is never read as a copy), and the clipboard keeps whatever was on
it before the drag. A picker overlay open over the tab still claims the chord
first. Copying a
held selection releases it — the copy chord and the menu's **Copy** entry both clear it right
after the clipboard write, so a second Shift+drag is needed to pick text again. Releasing a
Shift+drag that picks text opens the default menu itself, at the point the drag ended, offering
**Copy** and **Paste from clipboard…** alongside **Search for this** and **Chat about this** (see [[context-menu]]);
right-clicking the held selection afterward opens the same menu again. `Cmd+I`/`Ctrl+I` runs Chat
about this directly without clearing the selection.

A harness's own copy command reaches the system clipboard too. A harness copying something first
tries the clipboard of the machine it is running on; when it cannot reach it — which is the case
whenever the harness runs on the far side of `on <host>`, where that machine is the remote one — it
asks the terminal to do the copying instead, and the terminal honors the request. The text lands on
the clipboard of the machine the app is being watched from, so copying out of a remote harness tab
works exactly as it does out of a local one. The reverse is refused: a harness asking the terminal
to hand back what is *on* the clipboard is answered with nothing.

Pasting needs no chord of its own: **Cmd+V** (macOS) and **Ctrl+V** (elsewhere) arrive as the
browser's native paste and are delivered to the harness as typed input, bracketed when the harness
has asked for bracketed paste.

Selection and copy behave this way in every xterm.js terminal in the app — harness tabs (including
ssh tabs), and terminal cards — so the gesture means one thing everywhere;
a plain shell that never took the mouse behaves consistently with the surfaces that did. The
clearing triggers above are wired to the signal each surface carries: a harness or ssh tab, and a
shell's clear on a tab switch away from the surface and on the PTY
exiting; a terminal card inside a transcript clears on the PTY's exiting and on a resize, but has no
tab identity of its own, so scrolling the transcript past it never clears it.

## Tab strip

The tab's name in the strip is the tab's unique label — the harness name by default (`claude`,
`claude-2`, `claude-3`, …) or the custom `as <label>` if one was given — with no type marker
appended (per [[tab-label-no-markers]]). A **× close button** is shown in the strip (identical to
image/page view tabs). The tab's dot shows as **busy** while the harness is actively working and
stops blinking while it sits idle at its own prompt — see
[Busy/ready status](#busyready-status).

## Busy/ready status

The tab's blinking dot tracks what the harness is actually doing, not merely whether its process
is alive: it blinks while the harness is generating a response or running tools, and stops once
the harness returns to its own idle prompt. Recognition reads the same rendered-screen captures
taken for [screen capture](#screen-capture), plus the terminal title the harness sets, and each
harness has its own signal:

- **claude and codex** set an animated spinner glyph at the start of the terminal title while
  working; any other title means idle. A spinner glyph is a Braille pattern (codex, and claude
  through 2.1.210) or one of the half-circles `◐◑◒◓` (claude 2.1.282 alternates `◐` and `◑`);
  claude's idle title leads with `✳`. When claude has set no title yet, its rendered screen is
  read instead: an `esc to interrupt` footer means working, a live input prompt means idle.
- **opencode** never signals through its title, so only its rendered screen is read: a progress
  bar, an interrupt hint (`esc interrupt`), or a footer count of running subagents
  (`↓ N subagent`) means working; the absence of all three means idle. Once the parent has
  finished its message, the subagent count is the only one of these still on screen, and the dot
  keeps blinking until the subagent settles.

A harness type with no recognition signal of its own stays busy for its whole process
lifetime instead — the coarse spawn-to-exit behavior every harness had before this section's
tracking existed — and this holds identically whether the tab is local or a remote harness's
far-side detection.

A newly launched harness tab starts busy, exactly as before, until its first capture is
classified. A working→idle transition is committed only after the idle reading holds across two
consecutive captures, so a brief mid-generation pause never flickers the dot off; a return to
working takes effect immediately. A harness can go silent the moment it returns to its prompt
(claude 2.1.282 writes one burst and then nothing), so the screen is re-read once more about a
second after output stops. That settle capture supplies the confirming idle reading. The dot
therefore stops about two seconds after the harness's last output, never waiting for its next.
The settle capture reaches busy tracking only; neither auto-approve nor auto-resume ever sees it, so
it can neither make an answered permission prompt look stuck nor re-schedule a resume for a limit
already acted on.

Status changes show in the tab strip the moment they are recognized, whether or not the harness
tab is the active one — a backgrounded harness's dot starts and stops blinking live, without
switching to the tab first.

Once a hidden (backgrounded, undocked) harness tab's working→idle transition commits, the tab is
marked with the unread badge to call attention to it — the harness has either finished its current
run or is otherwise waiting, and the badge is what surfaces that without switching to the tab
first. Only a hidden tab gets a new badge at this point. A Claude `recap:` summary just above its
prompt stops the dot and leaves the badge clear. A keep-alive turn plainly finishing at its prompt
likewise raises no badge. Outstanding delegated work can also suppress
the badge at an idle commit, as described below.

If an ordinary idle prompt has already been reported as unread, seeing the same prompt during
delegation produces no duplicate report while the previous unread report is still the baseline.
While that baseline holds, finishing delegation without delivering a terminal write leaves the
badge and any idle escalation countdown as they were.

When a remote harness reattaches at an ordinary idle prompt, its status snapshot reports idle
with no unread signal. That becomes the new baseline for duplicate reports. An existing badge
stays in place when the idle snapshot arrives. The same prompt can report unread again once
delegation ends and the prompt is eligible.

The badge means the harness is waiting, so it clears as soon as busy tracking sees the harness
working again (`applyBusyTransition` in `src/harness/busy-status.ts`, shared by the local handler
and a remote harness's reported transitions) — unless the busy stretch is a keep-alive turn, whose
marked busy transition leaves the badge in place. A permission prompt that badged a hidden tab and was
then answered, for example by auto-approve landing after it had stood down, leaves no badge on a
harness that has gone back to work. If it stops again, the next committed idle transition or
unanswered prompt badges it afresh.

The badge is a glance-level signal, and a glance is not a read. Focusing a badged harness tab does
not clear its badge at once — it starts the tab's unread dwell (`tabs.md` § Unread badge), so a
harness that finished while the user was flicking through the strip to find something else keeps the
fact that it finished, and a harness they actually stop on loses it three seconds later. The badge
also survives an unanswered permission prompt in the same way: going to look at a harness blocked on
a prompt and moving straight on leaves the badge up.

When claude, opencode, or codex shows a recognized permission prompt, the dot stops blinking
immediately — the harness is waiting on the user, not working — and if nothing is going to answer the
prompt (the tab was launched with `--no-auto-approve`, or auto-approve has stood down on a prompt it
could not clear), the tab is marked unread right away rather than waiting on the usual working→idle
debounce. Busy tracking uses the same permission-prompt reading as auto-approval when both inspect
a capture. If auto-approval stands down, that capture also marks the tab as needing user input.

A harness tab parked on a scheduled auto-resume follows the same rule for the dot — it stops blinking
at once, since the harness is waiting rather than working — but never badges: the app is about to bring
the tab back by itself, so nothing is waiting on the user and the thirty-second `harness-idle`
escalation below is never armed for it either. A limit screen the app cannot schedule a resume for
gets no such exemption: it badges and escalates exactly as any other stop (see
[Auto-resume after a usage limit](#auto-resume-after-a-usage-limit---auto-resume----no-auto-resume)).

A hidden harness with [outstanding delegated work](#outstanding-delegated-work) goes idle
with a steady dot and no new unread badge or idle escalation. Its caller and child roles count
independently. A child paused on a usage limit without a native wait or scheduled resume can
still badge and escalate while its caller stays quiet. An unanswered permission prompt still
raises the badge and arms escalation immediately. A pending human question still raises the
badge as soon as it is registered. Remote harnesses apply the same delegation rule on the host
running them.

A run can keep its caller quiet for its entire lifetime, up to its 24-hour deadline. Queued
events and terminal writes can keep the caller quiet even after the run settles. With events off
and no writes pending, the last settlement lets a hidden caller badge at its committed idle prompt
without new output. With writes outstanding, the caller becomes eligible once the final write
leaves the queue. A dropped write can let the existing idle prompt badge. After a successful
delivery, an ordinary idle prompt requires two fresh consecutive ready captures, even if the
caller stays at its prompt. A busy capture interrupts that debounce. For local and remote callers,
if the user reads the previous badge before delivery or during the fresh debounce, the next eligible
idle commit raises a new badge and starts a new escalation. For a remote caller, the app showing the
tab uses the badge state when it applies the fresh idle report. Reattaching gives the current
busy state, and transitions that occurred while detached are discarded.
Delivery alone leaves an existing badge and its deadline in place. If the caller stays unread at
its idle prompt through delivery and the next eligible idle commit, with no intervening suppressed
idle commit, it keeps the same deadline. If another run is still outstanding at the fresh idle
commit, that commit also leaves the existing badge and deadline in place. The final run can then
settle without another delivery and mark the caller unread again at that prompt, replacing any
escalation still pending. If that remaining work instead finishes with another successful delivery,
a caller still unread at the next eligible idle commit keeps its original deadline, and a caller
whose badge was read in between is badged again with a new escalation. The same delivery rule
applies to a caller-routed question.
Once its prompt has been delivered, the unanswered question lets the caller badge at its next
idle commit if no other work is outstanding. A settlement or delivery for a closed tab cannot
badge a new tab that reuses its label.

On the remote host, a queued delegation update for an exited harness leaves a replacement's busy status and unread badge alone, even if the host reuses the process ID.

For a local or remote caller whose previous badge was cleared, a new unanswered permission prompt after delivery raises a new badge immediately and starts a fresh escalation when the tab is hidden. A prompt with different visible request details, such as a different command with the same choices, counts as new even when it immediately replaces the previous one. This holds when a tall Claude request pushes its heading out of view: the request rows still visible above the question decide, so a different command beneath a clipped heading is new, while the same request whose heading scrolls away is not. A Codex request's details run from its approval overlay's own title, so a body row that merely resembles another approval title never hides a changed detail above it. An OpenCode request's details exclude only the sidebar beside its panel, so a request detail after a long run of spaces still counts while a sidebar redraw beside an unchanged request does not. Transcript rows above a prompt never count as request details. A local or remote caller keeps its deadline if its badge is still unread when that fresh decision is applied. When the same prompt remains visible across delivery, unrelated redraws leave a read badge clear and preserve an unread badge's existing deadline. A capture without an unanswered prompt lets a subsequent unanswered prompt badge as a new gate.

A harness without its own recognition signals keeps the previous coarse behavior — the dot blinks
for as long as the process is alive. All three launchable harnesses have signals today, so this
applies only to harnesses added later.

### The idle escalation

A badge is still only a flag in the strip, on a tab the user may not be looking at. So a badged
hidden harness tab that is **still badged thirty seconds later** is escalated into a `harness-idle`
notification (see `notifications.md`): `Agent '<tab>' is waiting`, carrying the tab's own name and a
link that focuses it. Thirty seconds is long enough that a user reading a transcript elsewhere,
answering something, or simply mid-thought is not interrupted, and short enough that a tab which
finished an overnight run is not still silent the next morning.

Local and remote harness tabs use the same escalation clock. It starts when an eligible tab is
marked unread at a debounced idle commit, an unanswered permission gate, or after outstanding
delegated work clears. A harness tab on screen or docked into a sidebar starts no clock on
these paths.

There is at most one escalation pending per tab, and a new commit **replaces** a pending one rather
than queuing behind it — the interval runs from the most recent idle, so a harness running short
repeated turns stays quiet and says something once, thirty seconds after it finally settles.

The badge is the escalation's whole lifetime, so **clearing the badge cancels it**: the user dwells
on the tab and reads it, the harness goes back to work, the tab becomes the visible selection in the
other pane, or the tab is closed. A keep-alive busy stretch is the working-again exception here too:
because it does not clear the badge, it neither cancels a pending escalation nor re-arms one, so a
countdown already running keeps its original deadline. Reordering tabs, or undocking another tab so that it becomes
active, leaves a hidden harness tab's badge — and its escalation — where they are. When the interval does run out, the harness's tab is
re-checked before anything is said. A tab that has since been docked into a sidebar is **not**
announced — it is on screen for good and no dwell is coming. A tab that is on screen at that moment
— the active tab, or the visible selection in the other pane — is not announced *yet*: a
notification never lands on a tab you are looking at, but a glance is not a read either, so the
escalation looks again three seconds later. If you stayed on the tab, its dwell has taken the badge
off by then and nothing is said; if you moved on with the badge still up, the notification arrives
then. A one-second look at the tab twenty-nine seconds in does not stop the notification at thirty,
because by then you are not looking at it, which is the "a glance is not a read" rule applied
honestly.

A machine that sleeps through the interval notifies when it wakes rather than staying silent: the
harness really did stop and really was unattended, and the user has just come back. The line is
timestamped when it is delivered, not when the transition committed.

A remote harness's tab behaves identically. The far side runs the same busy tracking and reports the
committed transition, and that report lands in the same place a local capture does, so there is no
separate rule for a harness on another host.

## Lifecycle

- **Created** by `harness <name>` — the command is first recorded in the creator's transcript,
  then a new tab is opened, focused, and the PTY starts.
- **Running** — the harness receives all input; the connections panel lists `terminal:<name>`.
- **Closed** — the tab closes as soon as the harness process exits, whether from the harness
  quitting normally, crashing, or the binary not being found on `PATH`. The tab's × button or
  `close` command closes it the same way while the process is still running (killing the PTY
  first). If the harness tab is the last remaining tab, closing it — including the harness
  process exiting on its own — quits the app (see `tabs.md`). There is no frozen "exited" state
  to inspect — the harness's own scrollback is gone once its tab closes, but the full timed session
  is preserved in its recording file, and its normalized history (including any subagent activity)
  in its transcript file (see [[harness-recording]]). Screen capture, recording, and transcript
  observers stop when the tab closes or the PTY exits, whichever comes first, and are not retained
  after the tab closes. Detaching a remote harness closes its tab this way, so its observers stop
  even though its process keeps running on the host.
- **Ended with everything it started** — a harness forks helpers, MCP servers, and the commands it
  runs, and all of them share the harness's process group. Whether the tab is closed or the harness
  exits on its own, that whole group is sent SIGTERM, and whatever is still there two seconds later
  is sent SIGKILL. A child that ignores the hangup a closing terminal sends, or one still running
  when the harness quits, would otherwise outlive the tab and hold its ports and files. A process
  that deliberately leaves the group, such as a daemon that starts its own session, is beyond this
  reach; that is what codex's shared background server and opencode's background service were, and
  it is why codex launches with `--no-daemon` and opencode with `--standalone` (see
  [Launching with a model and effort level](#launching-with-a-model-and-effort-level)).
  The same applies to every program janissary runs in a terminal, including an ssh tab and an
  inline terminal card, and to a remote harness on its own host.

## Screen capture

```
harness capture <name>
```

Writes a point-in-time text capture of a harness tab's screen to a file and opens it in a normal
editor tab. `<name>` targets an **existing harness tab by its label** (matched exactly and
case-sensitively) — not a harness type — so `harness capture claude` captures the tab labeled
`claude` rather than launching anything.

- `harness capture` with no name — error: `Usage: harness capture <name>.`
- No tab has the label — error: `No tab labeled "<name>".`
- The tab exists but is not a harness tab — error: `"<name>" is not a harness tab.`
- The tab is a harness tab with nothing captured yet (no output has settled, or it is an ssh
  tab, which is never captured) — error: `No capture available for "<name>" yet.`

Captures are taken automatically while a harness produces output: about one second after output
resumes, the current screen contents (the visible rows only, at the terminal's real dimensions,
with trailing blank rows dropped) are recorded in memory, replacing the previous capture. When a
harness goes quiet, its unchanged screen is re-read exactly once more about a second later (the
settle capture that [busy/ready status](#busyready-status) relies on). After that, an idle screen
produces no new captures, so the latest capture reflects the screen as of roughly two seconds
after its last burst of output.

Running the command writes that latest capture to `.janissary/captures/<label>-<timestamp>.txt`
in the project directory and opens it as a regular editor tab. Each invocation writes a file and
opens a new tab; the capture is a snapshot, not a live view. Capture files survive a restart: the
launch sweep keeps each one for `logRetentionInDays` days from its last modification, so a capture
from an earlier run stays linked from the notifications record until it ages out. A retention of
`0` removes every capture last modified before launch, but never one written during the current
run. The sweep runs once at launch in the background, whether or not log writing is enabled, and
does not delay startup. It considers only regular `.txt` files directly inside the captures
directory, so subdirectories, symbolic links, and files with other extensions are left alone.

For a remote harness tab, the capture comes from the far side's own detection rather than locally
streamed bytes (see [[remote-server]]), and how it is reached depends on the tab's connection state.
Attached, the request round-trips the live connection. Fully detached — the tab
closed by a deliberate Detach, so `<name>` cannot resolve to an open tab at all — it resolves against
the session's persisted process record instead (the same one the Sessions tab's detached rows read)
and reaches the parked peer without attaching it. A reconnecting tab has no live connection to ask at
all, so the request fails immediately rather than waiting behind the retry: `No capture available for
"<name>" — connection is reconnecting.` A tab whose connection has not completed its initial attach
yet reports the same error rather than leaving the request unanswered. A detached query does not prompt for SSH authentication and
has a bounded wait; authentication, protocol, and timeout failures appear as `Detached capture query
failed: <reason>` rather than remaining hidden. One capture is also retained automatically per detected
permission gate while a remote harness is detached, on the same terms as a live one.

If more than one detached session retained `<name>`, capture refuses to choose one and reports
`Multiple detached sessions are labeled "<name>". Attach the intended session before capturing.` An
open tab with that label still takes precedence and is captured normally.

A detached harness restored by Attach keeps its recorded auto-approve setting. Older session records
without that setting restore with auto-approve disabled.

## Session transcript

```
harness transcript <name>
```

Opens a harness tab's **session transcript** — the linear session history extracted from the record
the harness binary keeps in its own configuration directory, normalized to plain text — in a normal
editor tab. `<name>` targets an **existing harness tab by its label** (matched exactly and
case-sensitively), exactly as `harness capture` does.

- `harness transcript` with no name — error: `Usage: harness transcript <name>.`
- No tab has the label — error: `No tab labeled "<name>".`
- The tab exists but is not a harness tab — error: `"<name>" is not a harness tab.`
- The tab is a harness tab whose transcript is not available — nothing has been extracted yet, the
  session record could not be found, `logEnabled` is false in `.janissary/config.json`, or it is an
  ssh tab, which never has one — error: `No transcript available for "<name>" yet.`

Unlike a capture, the transcript is written continuously and automatically for the tab's whole life
unless `logEnabled` is false; the command only opens the file. It is a point-in-time open of the
file as it stands, not a live view, so re-running it after more activity opens a newer version of
the same growing file.

After a `harness transcript failed` notification, the file contains only the entries saved before the failure, if any. The monitor still receives new entries.

What the transcript carries that a capture cannot is **subagent** activity. When a harness dispatches
a subagent, the terminal shows only a collapsed progress line, so the subagent's own prompts, tool
calls, and results appear nowhere on screen; in the transcript they appear as ordinary entries,
labeled with the subagent that produced them. See [[harness-recording]] for the per-harness sources,
file naming, and the fallback when no session record can be found.

## Session recording

Separately from on-demand screen capture, every named-harness session is **automatically** recorded
to a playable asciicast file under `.janissary/recordings/` for its whole lifetime — a *recording*
is the full timed output stream, where a *capture* is a single point-in-time screen snapshot. See
[[harness-recording]] for the file format, scope (ssh and shell tabs included, `!vim`-style PTYs
excluded), lazy creation, and playback.

A recording is played back with `play <file>`, which opens an **asciicast tab** with the transport,
the live following, and the text selection and copy described in [[harness-recording]] § Retrieval.
`open <file>.cast` opens the same tab. Both refusals and both successes are decided before any tab
exists: `play` with no target, a target that is not there, and a target that is not playable each say
so in the transcript the command was typed into.

A harness tab's **recording** flag opens its own recording without naming it, and is drawn plain until
the session has produced output — so a `-w` tab shows it while its workspace is still cloning — and
green and pressable from then on, including after the session has exited and the tab is still open.
With `"logEnabled": false` the tab never records, and its flag reads **not recording** from the moment
the tab is created, plain and never pressable. See [[harness-recording]] § The recording flag.

## Monitoring

A harness tab can be a monitor target (`monitor <persona> <harness-label>`): since a harness has no
`LogEntry` transcript, the monitor is instead fed the tab's latest **rendered screen** on each flush.
SSH harness tabs have no screen reader, so they remain unwatchable. See [[monitoring]].

## Placement and grouping

A harness tab is created adjacent to the active tab's group (same group name, number, and bar color), like
an image or page view tab. It participates in tab reordering and grouping as any ordinary tab would.
A launch may include `in group <name|id>` to select an existing group by case-insensitive name or positive
numeric ID. An unknown name creates a group with the next available ID; an unknown ID creates that group
with the generated name `group-<id>`. The new group's bar color is the first launched tab's dot color.
A launch without the clause inherits the issuing tab's group. See [[tabs]].

## Persistence

Harness tabs are **live and in-memory** — like every tab, they are not saved and are not restored. Each launch starts fresh. A schedule attached to a harness tab is memory-only for the same reason: it
ends when the harness's PTY exits and its tab closes (see Lifecycle above and Scheduling § Firing).

## Connections panel

While running, the harness PTY appears in the connections panel as `terminal:<name>`.

## Launching with a model and effort level

A harness tab can be opened with a model and/or an effort level selected, from the
interactive command (`harness <name> --model <name> --effort <level>`).

`--model <name>` is passed to the claude and codex binaries' `--model` flag verbatim, but is validated
first against that harness's known model catalog; an unknown model is rejected with `Unknown model
"<model>" for harness "<name>" — add it to known-models.json.` and no tab is opened. opencode has no
`--model` flag, so an opencode tab receives the model through its inline configuration instead, the
same configuration layer that carries its MCP server, and its command line names no model.
Disabled models are unavailable to launches and launch choices, and a `--model` naming one receives
the same unknown-model refusal. Catalog changes take effect without a restart when the model
manager next reloads the file through the Models command, Delete, or Refresh. Consumers then use
the updated catalog for subsequent launches and model choices.

A project can supply its own `.janissary/known-models.json` to replace the bundled catalog entirely
for that project. It is a JSON object mapping each harness name to an ordered list of model records.
Each record has a required nonempty string `id` and may have a string `name` and boolean `disabled`
and `hidden` flags. The `disabled` flag excludes a model from launch choices. The `hidden` flag only
controls whether the models list shows it; a hidden model remains available for launch and selection. When a flag
is false, it is omitted when the catalog is written.

If the file is missing, the bundled catalog is used. If it exists but isn't valid JSON, a warning is
printed and the bundled catalog is used. A file that parses but isn't an object of model-record
lists is treated the same way, with the warning `.janissary/known-models.json is not an object of
model-record lists — using the bundled catalog`. A record with an empty or missing `id`, a `name`
that isn't a string, or a flag that isn't a boolean invalidates the whole override. The change from
id lists to records is breaking for hand-written project overrides; those files now use the bundled
catalog until they are converted to records.

### What the bundled catalog holds

The bundled catalog, `known-models.json`, names models for the `claude`, `codex`, and `opencode`
harnesses: Anthropic's Claude models, OpenAI's GPT models, and the opencode providers' models. Its
records initially contain only the model `id`; display names and flags are added by a project refresh
or by hand. It
holds every model a default role names, so a fresh roles file never offers a model a launch would
refuse. A project override left under the catalog's former name, `.janissary/harness-models.json`,
is not read. The `opencode`
list spans the three providers that harness reaches — OpenCode Zen, OpenCode Go, and Google AI
directly — with each model carrying its provider prefix, and is the list the conversation tab's model
picker is built from alongside the `claude` list. See [[conversations]].

The catalog is maintained by hand against each provider's own published list, and two rules decide
what goes in it. A model is only removed on evidence that it is gone — a stale entry costs a
launch that fails with the provider's own message, while a missing entry costs a launch janissary
refuses outright for a model that would have worked. And a model is only added if it can hold a
conversation: embedding, speech, transcription, image, and video models are left out even where the
provider offers them through the same key, because every entry in the `claude` and `opencode` lists
is a row in the conversation picker and a row that cannot answer a query is a defect rather than an
option. Where a model has both a dated id and a shorter alias, both are listed — they name the same
model, and dropping either would reject a profile that pins it.

The `opencode` list carries OpenCode Zen's free tier rather than its full catalog. Zen's paid models
are mostly other providers' models re-exposed, and reachable more directly through the entries
already listed. A model a provider offers only for a limited time is listed like any other while the
provider lists it, and removed under the same rule once it is gone; the same model offered by both
OpenCode Zen and OpenCode Go appears once under each prefix.

On the Models tab, OpenCode rows group by the id prefix before the first `/` and retain the order
in which each prefix first appears. The `opencode`, `opencode-go`, `google`, and `openai` prefixes
use the headings `OpenCode Zen`, `OpenCode Go`, `Google`, and `OpenAI`. Any other prefix appears
unchanged as its heading; a bare id uses the fallback `opencode` prefix and therefore the
`OpenCode Zen` heading.

Refreshing the catalog reports provider outcomes to the notifications feed. If the OpenCode listing or
`codex debug models` reaches its 30-second deadline, the provider is reported as failed with the
reason `timed out after 30 s`. A refresh canceled by its owner is discarded without reporting.

`--effort <level>` selects an effort level with no validation against any fixed set of levels — the
level is forwarded verbatim, translated to whichever flag the target harness actually understands so
the launch never breaks on a flag the binary would reject:

- **claude** — `--effort <level>`.
- **codex** — the reasoning-effort config override `-c model_reasoning_effort=<level>` (codex has no
  `--effort` flag and would exit on one).
- **opencode** — has no effort flag of its own, so the level becomes the model's variant in the same
  inline configuration that carries the model, written `<model>#<level>`. A variant belongs to a
  model, so `harness opencode --effort <level>` without `--model` is refused with `OpenCode effort is
  a model variant and requires --model.` and no tab is opened. The unknown-model check runs first.

A codex harness tab always runs its session in its own process rather than through codex's shared
background server, which recent codex releases start by default and hand every later session to.
Inside a workspace that server cannot start at all — recording it needs `ps`, which the sandbox
cannot run (see [[sandbox]]) — and a workspaced session handed to a server some other, unconfined
codex already started would run outside the workspace with that process's environment and
credentials instead of its own tab's. The same holds for a tab without a workspace, which owns its
process and closes it with the tab. The launch asks the installed codex whether it offers the switch
first, so a codex release from before the shared server launches exactly as it did, rather than
exiting on an option it does not know. This applies to a remote codex tab the same way, checked
against the codex installed on that host.

An opencode harness tab likewise always runs with its own private server rather than attaching to
the shared background service recent opencode releases start by default. A workspaced session
attached to a service some other, unconfined opencode started would run outside the workspace with
that process's environment and credentials, and the service outlives the tab that first started it.
As with codex, the launch first asks the installed opencode whether it offers the switch, so an
older release launches exactly as it did, and a remote opencode tab is checked against the opencode
on that host. opencode's ACP connections are launched without the switch, since its ACP server
does not accept it.

`--model` and `--effort` may be given independently or together, in any order relative to each other
and to `as <label>`, `-w`/`--workspace`, `--offline`, and `-y`/`--yes`.

Whichever of the model and effort were set at launch appear as small chips in the harness tab's
metadata row, positioned between the working directory and the flag icons (so the row reads
working directory, then model, then effort, then flags). A harness launched with a role shows
that role as a chip ahead of the model chip, so its row reads working directory, then role,
then model, then effort, then flags, with the model and effort of the role entry serving that
tab. Each chip is shown only when its value was set — a harness launched with neither flag and
no role shows no chips and its row is unchanged. The role and effort chips display their values
verbatim, while the model chip displays only the last `/`-separated segment of the model id; long
values are visually truncated, and hovering a chip shows a tooltip carrying its label and full
value (`Role: <value>`, `Model: <full model id>`, or `Effort: <value>`). These chips appear on harness
tabs only — shell tabs' metadata rows are unaffected.
