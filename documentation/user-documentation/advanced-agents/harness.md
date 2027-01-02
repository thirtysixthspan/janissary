# Harness tabs

<img class="agent-float" src="/agents/selim-south-west.png" alt="" />

`harness <name>` runs an AI coding harness — `claude`, `opencode`, or `codex` — as a full-tab terminal:

```
harness claude
harness opencode as quality        custom tab label
harness claude --no-workspace      opt out of the default workspace
harness claude --no-browser        opt out of the default browser
harness claude in group review    join or create the review group
```

The harness takes over the whole tab: no transcript, no command bar — you're talking straight to the harness's own interface, exactly as you would in a terminal. The launch command is written to the tab you ran it from before the new tab appears, so the launch stays on the record even if the binary turns out to be missing, in which case the harness tab closes as soon as it opens.

It's looked up through your own shell, started interactively, so your startup files run first — `.zshrc` included. A harness installed by a version manager such as nvm is found here the same way it is when you type its name in your terminal. Only `bash` and `zsh` launch shells get the interactive flag `-i`. Any other shell receives the command alone with `-c`, so that shell's interactive startup file does not run.

It's started interactively but not as a login shell, and that second part matters if you have the same harness installed twice — say a fresh install in `~/.local/bin` and an older packaged one in `/opt/homebrew/bin`. A login shell rebuilds `PATH` from the system's own list of directories and tacks yours on the end, which can flip which copy wins. Skipping that keeps your `PATH` exactly as your terminal has it, so the copy you get in a harness tab is the copy you get when you type the name yourself.

Claude Code does not update itself during a Janissary session. This applies whether you launch it with `harness claude` or from a [profile](/user-documentation/in-depth/profiles).

## Typing into a harness

Everything you type goes to the harness — including `Ctrl+C`, `Ctrl+D`, and `Ctrl+R`. A few things are held back for the app: `Shift+←`/`Shift+→` and `Cmd+Shift+[`/`Cmd+Shift+]` still switch tabs, `Ctrl+A` and `Ctrl+G` still open the task picker and tab navigator, `Ctrl+Shift+V`/`Cmd+Shift+V` still open the clipboard-history popup, clicks on the tab strip still work, and the copy chords below are taken while text is selected. [Keyboard shortcuts](/user-documentation/in-depth/keyboard) has the full table. Switching to a harness tab focuses its terminal automatically, so you can type immediately. `Shift+Enter` is delivered as a line continuation rather than a submit, which is how you compose multi-line prompts in harnesses like claude.

Tab reordering (`Ctrl+←/→`) isn't available while a harness has focus — switch to another tab first.

You can also drag files in rather than type their paths: drop a selection from a
[file navigator](/user-documentation/tab-types/file-navigator) onto the terminal and its paths are
typed in for you, separated by spaces. Local paths are relative to the navigator root. Remote paths include the host and absolute path. Focus moves to the terminal so you can keep typing before you submit.

## Copying text out of a harness

To select text, hold `Shift` while you drag across it with the mouse button down, on every platform.
The drag freezes the screen: Janissary draws a still image of it over the live terminal, and the
text you pick there stays picked — highlighted and adjustable — no matter how much output the
harness keeps streaming underneath. When you dismiss the selection, the live terminal appears
again, caught up with everything that arrived while it was frozen. The modifier is
needed because a harness like claude asks for every click and drag to be reported to it, so a plain
drag talks to the harness rather than selecting anything; holding `Shift` keeps that one drag for
yourself. The still image is the screen exactly as it looked — the harness's colours, its bold and
dim text, and the cursor are all there, in the same places — so apart from the highlight you cannot
tell the frozen screen from the live one. The highlight over the picked text is the one thing on it
that follows the application theme, so it stays visible whichever theme you are on. Characters that take two terminal cells, such as CJK glyphs and emoji, are picked by cell: the highlight names grid columns, and the copied text holds exactly the glyphs it showed.

`Cmd+C` — or `Ctrl+Shift+C` on any platform — copies the selection, and copying it releases it,
unfreezing the screen the same as dismissing it does; make a new Shift+drag to copy again. Press
`Escape` while the terminal has your keyboard, or click plain, to dismiss the selection without
copying it (both a dismiss click and the Escape key are consumed, not sent to the harness).
Releasing the drag over a pick opens the app's own menu
automatically, offering **Copy**, **Paste from clipboard…**, **Search for this**, and **Chat about
this** (also `Cmd+I` on macOS, `Ctrl+I` elsewhere), but not **Paste**. Right-clicking the held
selection afterward opens the same menu again instead of the browser's. Copy releases the selection
there too; choosing Search for this or Chat about this does not. Pressing `Escape` while that menu is open closes it and releases the selection. `Cmd+I` on macOS (`Ctrl+I` elsewhere) runs Chat about this directly on the selection without opening the menu, and leaves the selection in place.
See [Right-click menus](/user-documentation/in-depth/context-menus).

The copy chords are taken only while something is selected. With nothing selected they go straight
to the harness, so `Ctrl+C` never stops being the interrupt. An `Escape` pressed anywhere else —
another tab, a dialog — never touches a held selection, except the menu the drag or a right-click
opened for it: `Escape` there closes that menu and dismisses the selection together, so one press
always leaves you fully out of the pick. A drag that never leaves its starting cell, or one that crosses only blank screen, picks nothing: the copy chords stay the harness's, the clipboard keeps what it held, and the frozen screen goes away when you release.

A selection you've made survives while you keep working in the tab, but clears once you copy it,
if you switch tabs and back, if you resize the window, or if the harness exits. A plain click in the
terminal clears the selection without sending the click to the harness, and a second Shift+drag replaces the selection, re-freezing the screen as it stands then. The frozen image covers the
visible screen at the moment the drag started — text that has scrolled off is selected by scrolling
the terminal back first and then dragging again. In an inline terminal card, scrolling its surrounding
transcript does not clear the selection; the card has no tab identity of its own.

The harness's own copy command works too. When you run a harness `on <host>`, it asks the terminal
to copy text to your clipboard. If the browser requires permission for a background copy, you can
still paste the text from [clipboard history](/user-documentation/command-bar/clipboard). The
terminal answers a request to read the clipboard with nothing.

Pasting needs nothing special: `Cmd+V` (`Ctrl+V` on Windows and Linux) types the clipboard into the
harness. When the harness has asked for bracketed paste, the text arrives as one bracketed paste
rather than as separate keystrokes.

Selecting and copying work the same in every terminal in the app, including
[shell tabs](/user-documentation/command-bar/shell) and [SSH sessions](#ssh-sessions).

## Labels

<img class="agent-float left" src="/agents/ahmed-south.png" alt="" />

The tab is labeled with the harness name by default; a second `harness claude` becomes `claude-2`, and so on. `as <label>` picks your own label instead. The label is one command-line token, so quotes do not group words into a single label. A label you typed is never handed a suffix: when it is already in use, no tab opens and the refusal goes to the [notifications](/user-documentation/tab-types/notifications) feed, attributed to the tab you typed the command in, with nothing written to that tab's transcript.

```
harness claude                → tab "claude"
harness claude                → tab "claude-2" (that default label is taken)
harness opencode as quality   → tab "quality"
harness opencode as quality   → refused: Cannot launch "quality": a tab named "quality" is already open.
```

A default label walks past everything in use to the next free `-2`, `-3`, and so on. A label is in use when an open tab has it, when the [sessions](/user-documentation/tab-types/sessions) tab holds a harness or shell row with it that is provisioning, active, reconnecting, or detached, or when something with that name is already running on the host a remote launch targets. A terminated, ssh, or file-navigator row never takes a label, and labels compare without regard to case. [Tab names](/user-documentation/in-depth/tabs#tab-names) covers the refusal lines and what happens when the name pool runs out.

Two cases change the rule for a label you typed. The reserved name `system` is always refused with `Cannot use "system": that name is reserved for the system tab.` And a `harness` line that a [system schedule](/user-documentation/command-bar/scheduling) delivers from its runscript keeps its label when it is free and takes the smallest free number when it isn't, so `as quality` can become `quality-2`. Only that scheduled delivery gets this. Typing the same line yourself, in the `system` tab or anywhere else, or running it through `execute`, `send`, `queue`, or a timer on a tab, still gets the refusal. So does a scheduled line you edit while it waits in the [system shell's queue](/user-documentation/command-bar/queue#edit-queued-commands), because an edited row is no longer a scheduled one. The reserved name `system` is refused even then.

- `harness` with no name opens the **New harness** dialog in the app (see below). The classic terminal UI instead prints `Usage: harness <claude|opencode|codex> [as <label>] [-w] [-y].`.
- An unknown name: `Unknown harness "foo". Choose from: claude, opencode, codex.`
- `as` with no label: `Usage: harness <claude|opencode|codex> as <label>.`

## New harness dialog

Typing `harness` with no arguments opens a **New harness** dialog instead of erroring: a form with a harness selector, a **Label** field, **Workspace**, **Offline**, and **E2E browser** toggles, an **MCP server** toggle, a **Memory** toggle, an **Auto-approve** toggle, an **Auto-resume** toggle, a **Model** search field, and an **Effort** dropdown. **Workspace** starts checked. **Auto-approve** starts checked for every harness. **Auto-resume** starts checked for opencode and codex and is unavailable for claude. **E2E browser** starts checked and stays available for every harness. **MCP server** also starts checked for every harness, and checking **Offline** clears and disables it. **Memory** sits right after **MCP server** and starts checked. It follows **MCP server**: unchecking **MCP server** or checking **Offline** clears and disables **Memory**, and turning **MCP server** back on, or unchecking **Offline**, checks **Memory** again. Unchecking **Memory** while **MCP server** is on adds `--no-memory` to the command **Create** launches. Opening the dialog writes no line to the transcript.

The **Effort** dropdown offers a default plus `low`, `medium`, `high`, `xhigh`, and `max`; the default adds no `--effort` flag.

In the **Model** field you type to filter the selected harness's enabled models. `Tab` completes the one match, or fills the longest common prefix when several match. Click a row in the dropdown to pick it. A blank field uses the harness's default model, and its dropdown lists the models your roles use most. Any other text must be exactly an enabled model id of the selected harness. Text that isn't disables **Create**, and Return won't launch the harness. With the dropdown open, `Escape` closes only the dropdown and `Return` accepts the highlighted row without launching; with no row highlighted, `Return` follows the normal **Create** path. The field is disabled when the harness has no enabled models, so its default model stays in place.

![The New harness dialog, with fields for harness, label, workspace, offline, E2E browser, auto-approve, auto-resume, model, and effort.](/screenshots/harness-launch-dialog.png)

Claude, opencode, and codex all accept auto-approval, so switching harnesses keeps your **Auto-approve** choice. Switching to claude clears and disables **Auto-resume**, since it is the only harness that does not accept it. **Create** launches the harness right away, the same as typing the equivalent command by hand. **Cancel** or `Escape` closes the dialog with nothing launched. Reopening the dialog in the same app window restores your last picks and puts focus on **Create** so Return relaunches immediately. Reloading the page starts the dialog from its defaults.

## Choosing a model and effort level

```
harness <name> [as <label>] [--no-workspace] [--no-auto-approve] [--no-auto-resume] [--no-browser] [--model <name>] [--effort <level>] [in group <name|id>]
```

`--model <name>` picks a model, passed to the claude or codex binary's `--model` flag verbatim. opencode has no `--model` flag, so it gets the model through its `OPENCODE_CONFIG_CONTENT` configuration instead, alongside its MCP server. The model is checked against that harness's known model catalog first — an unknown model errors with `Unknown model "<model>" for harness "<name>" — add it to known-models.json.` and no tab opens. The bundled catalog covers claude, codex, and opencode; the opencode entries carry a provider prefix (`opencode/…`, `opencode-go/…`, `google/…`) because that harness reaches three providers, and the model you name has to match the one whose key you've configured.

The [Models tab](/user-documentation/tab-types/models) refreshes the catalog from configured providers and lets you disable models you do not want to offer. The bundled catalog still lists only models you can actually hold a conversation with — embedding, speech, transcription, image, and video models are left out even where the same key would reach them, because every enabled entry is also a choice in the [conversation model picker](/user-documentation/tab-types/conversations). A model offered under both a dated id and a shorter alias is listed under both, so a profile pinning either one is accepted. The OpenCode list carries OpenCode Zen's free tier rather than its paid catalog, since those are mostly other providers' models reachable more directly through the entries already listed. If a model you want is missing, use Refresh or add it to your project's override file below.

A project can drop its own `.janissary/known-models.json` into its `.janissary/` directory to replace the bundled catalog entirely for that project — useful for pinning a project-specific set of models or covering a harness the bundled catalog doesn't populate. It is a JSON object whose harness names map to ordered records. Each record has an `id` and may also have a `name`, `disabled`, or `hidden` field. Likewise, a project can drop `.janissary/agent-names.json` (a JSON array of names) to replace the bundled agent name pool. Agent names are lowercased and duplicates dropped. The catalog loads at startup; a hand edit takes effect the next time you run `models`, confirm a Delete, start a Refresh, or open or edit the Roles tab. Agent names remain startup-loaded. If either file is missing, the bundled default is used. If it exists but isn't valid JSON, or doesn't have the expected shape, a warning is printed in the terminal you launched Janissary from and the bundled default is used instead. For the name list the two warnings are:

```
warning: .janissary/agent-names.json is invalid JSON — using the bundled name list
warning: .janissary/agent-names.json is not a non-empty list of valid agent names — using the bundled name list
```

The second one covers a list that is empty, isn't made of strings, or holds a name that can't serve as a single folder name. Each name may use only letters, digits, `_`, `.`, and `-`, so one with a `/`, a `\`, or a space in it spoils the whole file; Janissary doesn't skip just that entry.

`--effort <level>` picks an effort/thinking level. There's no catalog to check it against, so any value you give is forwarded as-is — but it's translated to whichever flag the harness actually understands so the launch never breaks: claude gets `--effort <level>`, codex gets the reasoning-effort config override `-c model_reasoning_effort=<level>`, and opencode (which has no effort flag) gets it as the model's variant in the same configuration as its model, written `<model>#<level>`. A variant belongs to a model, so an opencode `--effort` needs `--model` too; without one the command errors with `OpenCode effort is a model variant and requires --model.` and no tab opens. In the **New harness** dialog, **Effort** stays disabled for opencode until you pick a model:

```
harness codex --model gpt-5 --effort high
harness claude --effort high
harness opencode --model opencode-go/deepseek-v4-pro --effort high
```

`--model` and `--effort` can be combined with each other and with `as <label>`, `-w`, and `-y` in any order.

Whichever of `--model` and `--effort` you set show up as small chips in the harness tab's metadata row, next to the working directory — see [the tab metadata row](/user-documentation/in-depth/tabs#the-tab-metadata-row). A launch with `--role` shows the role as a chip ahead of those, beside the model and effort of the role entry serving the tab. A launch with neither flag and no role shows no chips. The model chip shows only the part of the model id after the last `/`. Hover a chip to see its name and value, `Role: <value>`, `Model: <full model id>`, or `Effort: <value>`.

## Workspaces

Harnesses start inside a disposable clone by default — the same isolation agents get. `-w`/`--workspace` explicitly confirms the default, and `--no-workspace` opts out. See [Workspaced agents](/user-documentation/advanced-agents/workspaced-agent) for how the clone, sandboxing, and GitHub authentication work.

A harness tab joins the same [group](/user-documentation/in-depth/tabs#tab-groups) as the tab you launched it from by default. Add `in group <name|id>` to join a group by its name or number; an unknown name or positive number creates a group. Names match without regard to case. Each new tab gets its own dot color and takes part in reordering like any other tab.

A codex tab always runs its session in its own process rather than handing it to the shared background server recent codex releases start, which a workspace sandbox can't run at all and which would otherwise run a workspaced session with another codex's environment and credentials. The app checks whether the installed codex offers the switch before asking for it, so a release from before the shared server launches exactly as it did. This holds for a remote codex tab too, checked against the codex on that host.

An opencode tab likewise always runs its own private server rather than attaching to the shared background service recent opencode releases start, which would otherwise run a workspaced session with another opencode's environment and credentials and keep running after the tab closes. As with codex, the app checks that the installed opencode offers the switch first, on whichever host the tab runs.

On macOS, Codex can load your administrator's managed requirements while workspace isolation stays active. This also applies to remote Codex tabs. If a remote host still reports `account/read failed` with `failed to load workspace requirements`, update Janissary on that host as well as on the machine launching the tab.

## Auto-approving permission prompts

Claude, opencode, and codex harnesses auto-approve permission prompts by default. `-y`/`--yes` explicitly confirms the default; `--no-auto-approve` opts out. When active, the app answers a harness permission prompt automatically instead of waiting for you, and records an `Auto-approved a permission prompt` notification with a link to what was approved.

When Janissary connects a Codex harness to its MCP server, Codex runs Janissary tool calls without a permission prompt by default. This also applies when you launch with `--no-auto-approve`. If Codex calls `question`, Janissary still opens the question panel and waits for your answer.

All three permission menus are selection menus rather than yes/no questions, so the app sends `Enter` to take whatever option is highlighted. That is always the one-time answer, never a choice that widens the permission for later:

- **claude** — the highlighted `❯ 1. Yes`, whatever else the gate offers. Its later "Yes, and don't ask again" and "Yes, and switch to auto mode" options are never the one taken.
- **codex** — the app recognizes the approval overlay and confirms its highlighted one-time approval choice, never a persistent allowlist option.
- **opencode** — the app recognizes the `△ Permission required` panel and confirms `Allow once`, the option it starts on. `Allow always` is never the one taken. The panel is still recognized with opencode's own sidebar open beside it, however narrow that leaves the prompt. It likewise recognizes opencode's built-in Web Search question — `Allow OpenCode to search the web…`, offering allow search via the listed providers, choose another provider, or disable web search — and submits the allow option. Other opencode questions are not answered automatically.

Sometimes a gate comes straight back and the approval keystroke doesn't clear it. After approving the same gate three times in a row, auto-approve stops answering that gate and posts `Auto-approve could not clear the permission prompt; standing down` once, with a link to the screen it couldn't get past. A different prompt, or a screen with no gate, starts the count over. A prompt for a different command counts as a different prompt, so when several subagents ask for permission at once, auto-approve works through each request in turn. Standing down never turns the auto-permitting flag green.

Auto-approval doesn't require a workspace. Launching with `--no-workspace` still works, but unless you also pass `--no-auto-approve`, the launch posts a security warning to the [notifications](/user-documentation/tab-types/notifications) feed: prompts will be approved unattended against your real files, with no sandbox confining the harness.

A harness with auto-approval active shows the auto-permitting flag icon in its metadata row. The icon turns green once auto-approval has approved its first prompt, and its tooltip changes to "Auto-approval".

## Resuming after a usage limit

An opencode or codex tab auto-resumes by default. When the harness runs out of its subscription or usage allowance, it prints a banner naming when it will take work again. The app reads that time and submits `resume the task you were working on.` one minute after it, so the tab rejoins the run without you. If that reset time has already passed when the banner is read, the resume is scheduled one minute from now. `--auto-resume` confirms the default and `--no-auto-resume` opts out; claude is the only harness that does not accept the flag, because it resumes by itself. Pass `--auto-resume` to claude and the launch is refused with `--auto-resume is only supported for the opencode and codex harnesses.`

The two harnesses name their limit differently. codex states a time of day, a calendar date, or a length of time. Current opencode releases show a notice in the conversation, such as "OpenCode Go 5 hour usage limit reached. Resets 7:48 PM today.", which names a time today or a date. Older opencode releases state a length instead — "Usage limit reached. It will reset in 1 hour 59 minutes." — naming which usage window they ran out of, and also schedule their own retry of the request, so the resume the app types in is a backstop rather than the only path. A length longer than 24 hours is never scheduled, so those older releases' weekly and monthly limits are recognized but left for you. A stated date is always scheduled, so the notice's weekly and monthly limits resume by themselves too.

The wait is an ordinary scheduled entry on that tab, named `auto-resume`, so it appears in the tab's schedule panel and in the `schedules` tab. A harness tab has no command bar of its own, so you cancel it from a shell tab with `schedule cancel auto-resume in codex` — the `in <tab>` clause is what reaches a harness tab's timers — and the wait stops if you'd rather the tab stayed parked, after which the flag goes back to plain because nothing is pending any more. Scheduling one records an "Hit a usage limit; resuming at 1:21pm" notification with a link to the screen it read, and the tab's metadata row shows its own stopwatch icon, reading "Auto-resuming" in green while the resume waits.

A pending resume keeps its original time even if later screen updates show a different reset. If the blockage clears before the timer fires, the app cancels it. Once the resume is delivered, an unchanged limit screen does not trigger another attempt. A changed limit screen can schedule a new resume.

A tab parked this way is deliberately quiet: its dot stops blinking and it is never flagged unread or escalated into a waiting notification, because nothing about it needs you. Normal flagging resumes once the resume has been typed in. A limit banner with no usable reset time is flagged as it always was. Closing the tab drops the resume, as it drops any of its timers.

## Shared agent memory

A harness launched with MCP and memory on gives its agents one shared memory store for the run, passed as `JANISSARY_MEMORY`. The harness and its subagents record what they learn there and search it before repeating the work. `--no-memory` opts out and leaves the MCP server on. Memory needs MCP, so a launch with `--no-mcp` or `--offline`, or one made while the MCP server is not running, gets no store id and no Memory flag. Every fresh launch mints a new id, so a later launch never reuses an earlier store. On a fresh launch the tab's Memory flag starts muted until a memory call creates the store, then turns green as an **Open memory store** button. See [Agent memory](/user-documentation/advanced-agents/agent-memory) for the actions, search language, refusals, remote behavior, and retention.

Nothing is written to disk at launch. The first memory action other than `export` creates the store when it is missing, so a harness that never calls memory leaves no file. The store is one SQLite file named `<store id>.sqlite` in `.janissary/memory/` under the project directory, and a harness on another host keeps its store in that host's `.janissary/memory/`. A store stays on disk after its tab closes. At launch Janissary judges each store as one unit, its `.sqlite` database together with any `-wal` and `-shm` files beside it, and removes it once the newest of those files was last modified more than `logRetentionInDays` days before launch. The default is `7`, and a `0` removes every store last modified before launch.

## Delegating to a child harness

A harness can launch a delegated child through the MCP `harness` tool. See [the `harness` tool](/user-documentation/advanced-agents/mcp-server#delegate-a-child-with-the-harness-tool) for its actions and refusal codes. The launch answers with a receipt first, naming the `runId` and the initial status. The child's provisioning starts after that receipt, so a caller can record the run before the child tab appears.

The child tab label is `<last-12-hex>`, using only the last 12 hexadecimal characters of the run ID. A run is `provisioning`, `running`, `waiting_for_input`, or `waiting_for_usage_limit` while it is live. It ends as `completed`, `failed`, `cancelled`, or `timed_out`. A caller-routed question holds the run at `waiting_for_input`. A pending usage-limit resume holds it at `waiting_for_usage_limit`.

The run deadline defaults to 24 hours. A launch can set `timeoutMs` to a shorter deadline, up to 24 hours at most. The `result` action can wait at most 30 seconds for settlement with `waitMs`. Pass `events: false` when you will read the outcome with `result` or `status` and do not want the run's event prompts in the caller's terminal. A refused call uses `invalid_request`, `run_not_found`, `request_conflict`, or `invalid_state`, with the fixed messages listed on the [MCP server page](/user-documentation/advanced-agents/mcp-server#delegate-a-child-with-the-harness-tool).

## Giving a harness a browser

A harness working inside a workspace can't launch a browser of its own — the sandbox blocks it — so it has no way to see what you'd see. Janissary gives every harness one by default, so a plain `harness claude` already has it. `-b`/`--browser` confirms the default. `--no-browser` leaves the browser out, and wins if you pass both:

```
harness claude --no-browser
```

The **E2E browser** box in the New harness dialog starts checked for the same reason; unchecking it adds `--no-browser`.

Janissary publishes an endpoint and two environment variables at launch — `JANISSARY_BROWSER_WS_ENDPOINT`, the address to connect to, and `JANISSARY_PLAYWRIGHT`, the path to Janissary's own Playwright client — so the harness doesn't need the project to depend on Playwright, and the client and browser versions always match. The headless Chromium itself starts when the harness first connects to that endpoint, which is why a tab that never drives a browser never starts one, and why it's cheap to have on by default; the first connect takes longer than an ordinary one while the browser comes up. The endpoint is a scoped bearer capability: anyone holding its unguessable path can control that tab's contained browser, so the value should be kept secret. From there the harness writes its own script, connects, and drives a real page.

What it points that browser at is its own work: it starts the workspace clone's build and navigates to that. Janissary doesn't hand the harness the address or session token of the window you're working in, and active workspace confinement blocks the normal route through project state where those values are recorded. That reduces disclosure; it doesn't by itself prove the live session unreachable when the harness is unconfined. The warning below covers those configurations. The browser should still test the code in its own workspace rather than the code you're running.

There's no test runner here and no pass/fail reporting. The two variables are the whole feature; what the harness does with them is up to it.

The browser is always headless, each tab gets its own, and it works for every harness, with or without a workspace. Combine the flags with the other options in any order.

A harness launched with its browser shows a 🌐 flag in its [metadata row](/user-documentation/in-depth/tabs#the-tab-metadata-row), next to 📦 and ⚡. Hover it for "E2E browser". The flag is lit from launch, whether or not a browser has been started yet. Once your harness connects and a browser is running, the flag turns green and its tooltip reads "E2E browser in use", so you can tell at a glance which tabs are actually driving a browser.

::: warning A browser endpoint is powerful, so this one is contained
Anything holding a browser endpoint can normally read your files through `file://` URLs. The address your harness gets belongs to a guard that refuses `file:` URLs and drops the connection outright. It also refuses a request to close the browser itself. The browser belongs to the tab, not to the script driving it, so a script can't close it out from under the tab — asking just ends that script's own connection. When macOS workspace isolation is active, the harness is also blocked from connecting to any e2e browser's private port — its own tab's and every other tab's — so it can't route around that guard, and the browser itself is sandboxed to an empty scratch directory.

If you want a third layer, you can apply Chromium's enterprise `URLBlocklist` policy with `file://*` on the host. It is the only control that lives inside the browser process, where a client cannot reach it. Janissary does not apply it: a mandatory policy needs admin-installed managed preferences on each host, and it applies to the whole browser installation rather than to one tab.

On a machine without macOS sandboxing, or with workspace isolation switched off, neither of those boundaries applies: the browser runs loose and only the guard is left. With `--no-workspace` on a machine that can sandbox, the browser is still boxed into its scratch directory — that's decided by the browser's own directory, not by whether your harness has a workspace — but the harness isn't wrapped, so nothing stops it reaching a browser's port directly. In all three cases Janissary still hands the harness the guarded address and withholds credentials from the browser, but another process running as you could find a browser on loopback and connect to it. Because the browser is on by default, pass `--no-browser` in those configurations unless you trust the host. See [Workspaced agents](/user-documentation/advanced-agents/workspaced-agent).
:::

Keep your own servers off ports `32512` through `32767`. Every browser uses a port in that range, and a workspaced harness on macOS can't connect to any of them, so a dev server it starts there is unreachable from the same harness. The block covers all 256 ports whether or not the tab asked for a browser, and it also covers browsers that start later. The usual development ports are outside that range, and so is every port the operating system picks for a server that asks for any free port, so a harness can always reach a server it starts that way.

The range is also the limit on how many browsers can run at once. At most 256 can run on the machine, counting every tab. If all 256 are taken, the next harness still launches, but without a browser and without the two browser variables. Janissary reports `e2e browser failed to start: no free e2e browser port between 32512 and 32767` in your [notifications](/user-documentation/tab-types/notifications) tab. Close a tab that has a browser, then launch the harness again.

The browser alongside `--offline` is contradictory on purpose — `--offline` cuts the harness off from the network, including the route to its own browser. Both still apply; nothing errors, and connecting just times out. Since the browser is on by default, add `--no-browser` to an `--offline` launch if you don't want the unusable endpoint.

If the browser dies, you get the news in your [notifications](/user-documentation/tab-types/notifications) tab: a line naming the tab it belonged to. Nothing shows on the tab itself. The 🌐 flag returns to its plain appearance with the tooltip `E2E browser`. A later connect starts a fresh browser behind the same endpoint, and the flag turns green again with `E2E browser in use`. The notifications line keeps the earlier death on record. The harness keeps running.

The report carries whatever the browser said on its way out, underneath the message — the launch error, a port that wouldn't bind. That's usually the part you can act on; `e2e browser exited` on its own tells you nothing. A browser that said nothing gives you just the message.

What the report shows is the last ten lines of it, which is as much as fits on a notification line. When Chromium goes down under a signal it prints a stack trace much longer than that, and the frames naming where it crashed are the first thing to be cut. So the full text is saved to its own log file under `.janissary/browser-logs/`, named after the tab and the moment the browser died, and the notification line carries a link to it — click it and the whole thing opens in an editor tab, the same as the link on an auto-approved permission prompt. A browser that said nothing writes no file, so that line has no link. These logs are saved whether or not your notifications tab is open, and clear the next time janissary starts.

It also tells you how the browser went, which is what you get when it said nothing: the message ends in the exit status, as `e2e browser exited (code 1)` or `(signal SIGKILL)` for one something killed. So `(code 0)` is a browser that shut down gracefully, and a signal is one that didn't.

Chromium reports its own status the same way, and that line is left out of the notification — it says the same thing the message just said, one process further down, and two lines saying it is one too many for a notification line. You'll find it in the log file instead, on the line under the report the file opens with. That's where to look when `(code 1)` isn't enough and you want to know what actually happened to the browser — a `signal SIGSEGV` there is a segfault. Everything else the browser said still rides on the notification as before.

A later connect starts a fresh browser behind the same endpoint, with its own state — a different browser from the one that died, so treat a crash that comes back that way as the fault to report rather than as a browser you're losing repeatedly. The dead browser's scratch directory is still kept for the post-mortem, and the new browser gets one of its own. Closing a tab whose browser is still running stops it and removes its scratch directory.

Those retries are counted, and there is a limit to them. A start that ends in a report counts against the tab: a refused spawn, a child that dies before it is listening, a launch that never starts listening in time, or a browser that dies within thirty seconds of coming up. A browser that stayed up longer than that is treated as one that ran, and the count starts again. After a hundred such starts in a row the tab is given no further browser at all. The next connect is closed with `e2e browser will not be restarted`, one last report says so, and the guard keeps listening, so the tab is still there to read and to close.

A browser that died keeps its scratch directory instead, so there's something left to look at. It's under `.janissary/workspace/browsers/` in the project directory, named after the tab it belonged to, and it holds Chromium's profile, its temp files, and any crash dump it managed to write — exactly as the browser left them. Closing the dead tab doesn't clear it, since that's the first thing you're likely to do after reading the report. Janissary clears the whole workspace directory the next time it starts, so copy anything you want to keep before then.

## Knowing when a harness needs you

A harness tab's blinking dot follows what the harness is doing, not just whether its process is alive: it blinks while the harness is generating or running tools, and settles once the harness is back at its own prompt. That works from the strip, so you can start something and go elsewhere without checking back.

A new harness tab starts busy until the app has had a look at it. Going idle takes two readings in a row before the dot settles, so a pause mid-answer doesn't make it flicker; going busy again is immediate. The app takes one more reading about a second after the harness goes quiet, so the dot settles about two seconds after the last output, even when the harness then prints nothing at all. Either way the strip updates live, whether or not you're on the tab.

When a harness that isn't on screen finishes and goes idle, its tab picks up the unread flag — that's what tells you to come back. A tab you're already looking at doesn't get flagged, since you can see it. One exception: for claude, a turn that ends with nothing but a `recap:` summary line is left unflagged. The dot still settles; a recap on its own isn't news.

A permission prompt is treated as idle, because the harness is waiting on you rather than working. If nothing is going to answer it — you launched with `--no-auto-approve`, or [auto-approval](#auto-approving-permission-prompts) hit a prompt it couldn't clear — the tab is flagged straight away instead of waiting out the usual two readings.

A tab parked on a scheduled [auto-resume](#resuming-after-a-usage-limit) is idle too, and stops blinking the same way, but it is never flagged and never escalates into a waiting notification: the app is about to bring it back itself, so there is nothing for you to do.

The flag means the harness is waiting, so it goes away on its own once the harness starts working again. Say auto-approval stood down on a prompt and the tab got flagged, and then the harness carried on anyway. The flag clears as the dot starts blinking, and you won't come back to a flag on a tab that's busy. If the harness stops again, it gets flagged again.

See [Tabs in depth](/user-documentation/in-depth/tabs#reading-the-tab-strip) for what the dot and the flag mean everywhere else. A harness type added later with no way to recognize its state gets the older, coarser rule: the dot blinks for as long as its process is alive, and nothing settles it early. All three launchable harnesses have a signal today, so that only applies to a harness added after them.

## Starting with a prompt

A trailing `with <prompt>` clause gives the new harness something to do as soon as it's ready, so the launch and its first instruction happen in one command:

```
harness claude with fix the failing tests
```

Everything after the standalone `with` keyword is the prompt, taken verbatim — so words that look like flags or `as` inside it are treated as prompt text, not parsed as options. `with` must come after every other option.

The prompt is held as a one-shot scheduled command on the new tab. It is typed and submitted as soon as the harness is running; if the harness is still starting, delivery retries on later schedule checks. If the tab never opens or the harness exits before it is ready, the prompt is not delivered.

- `harness claude with` (nothing after `with`): `Usage: harness <claude|opencode|codex> [options] with <prompt>.`

Wrapping the whole launch in a [`schedule`](/user-documentation/command-bar/scheduling) command runs it — fresh harness plus prompt — at a future time: `schedule deploy at 5pm harness claude with fix the failing tests`.

## Lifecycle

<img class="agent-float" src="/agents/aslan-south-west.png" alt="" />

The tab lives exactly as long as the harness process. When the harness exits — quitting normally, crashing, or the binary not being found — the tab closes with it, and its on-screen scrollback goes with it. The full session is preserved in a recording file and a normalized session transcript, though (see below). The × button and `close` end it the same way. Harness tabs aren't restored; each launch starts fresh. If a harness tab is the last tab standing, its exit quits the app.

Ending a harness ends everything it started. Its helpers, MCP servers, and the commands it runs all go with it, so nothing is left behind holding a port or a file. That holds whether you close the tab or the harness quits on its own. Each process is asked to stop first, and anything still running two seconds later is killed. The one thing out of reach is a process that deliberately detaches itself, like a background daemon. The same cleanup applies to every program Janissary runs in a terminal, including an [SSH session](#ssh-sessions), an inline terminal card, and a remote harness on its own host.

A [schedule](/user-documentation/command-bar/scheduling) attached to a harness tab lives no longer than the tab does. When the harness exits, its scheduled commands go with it rather than firing later — and because harness tabs are never restored, there is no tab left to carry them.

Other tabs can drive a harness: `send <tab> <text>` types a line into it, and [scheduled commands](/user-documentation/command-bar/scheduling) targeted at a harness tab are typed into it the same way. A [profile](/user-documentation/in-depth/profiles) launches a harness with the same `harness` command you would type, so it takes the same options.

## Recordings

Every harness session is recorded automatically. The full session, with its timing and colors, is written to a `.cast` file under `.janissary/recordings/` in your project, named `<label>-<timestamp>.cast`. The label is cleaned up on the way in: every character that isn't a letter, a digit, an underscore, or a dash becomes a dash, so `harness opencode as my-tab` records as `my-tab-<timestamp>.cast`. Captures, transcripts, and browser logs use the same rule. You can review a recording after its tab has closed and its scrollback is gone — `play` plays it back inside the app (see [Playing a recording back](#playing-a-recording-back)), and `asciinema play` still works on the files (requires asciinema 3.x for v3 recordings). Recordings contain terminal output, terminal resizes, and the session's exit status when the tab's process reports one, so playback can follow changes in window size. Keystrokes are not recorded as input events; text echoed by a program is part of its output.

Recording covers named harness tabs, dedicated SSH tabs, and [shell tabs](/user-documentation/command-bar/shell#open-a-shell-tab). Interactive programs launched through `!`, such as `!vim`, are not recorded and get no server-side screen reader either, so their screen is not available to monitors — a tab whose body is a terminal records, a program the `!` command took a tab over to does not. The three kinds share one directory and are told apart by the file's header: a harness recording names the bare program in `command` and the tab label in `title`, an SSH recording carries the invocation that ran, and a shell recording names the shell's own path (`/bin/zsh`). A saved-host launch records the expanded destination rather than the saved name. That is worth knowing before you type one: an invocation with a secret passed in an ssh flag value puts that secret in a plaintext file under `.janissary/recordings/`.

A recording captures terminal output, not keystrokes. Text that a program displays is still output, though: shell tabs show command lines as zsh echoes them, and an interactive program can also display text you type. Don't type secrets into a recorded session unless you are comfortable with them appearing in its recording. A password prompt that hides your typing does not display the password. Recordings stay under `.janissary/recordings/` across launches and quitting. Once per launch Janissary removes recordings older than `logRetentionInDays` days (default `7`); a value of `0` removes those from earlier launches but keeps files from the current run. The sweep runs in the background, so startup does not wait for it, and it runs whether recording is on or off. It looks only at files directly in the recordings directory: subfolders, links, and other file types are left alone, and a file it cannot read or delete is skipped. Because earlier runs are kept, playing a session by name finds its newest recording from any run.

To turn off recording for every tab and the activity log, set `"logEnabled": false` in `.janissary/config.json` and restart. Shell, harness, and ssh tabs then write no recording, and their recording flags read `not recording`. Shell and harness tabs write no transcript file, and a shell tab draws no **Open transcript** button. Captures and per-run server logs are still written and swept, and monitors keep receiving transcript entries either way. An older shell-only `recordShellTabs` setting is ignored: a project that set it to `false` while `logEnabled` was on records shell tabs again. See [app configuration](/user-documentation/in-depth/configuration#editing-and-validation) for how the old key is dropped.

Closing the harness tab or quitting the app closes the recording before the process ends.

A recording covers one stretch of time the tab is attached, so a session you detach and later reattach is spread over two files. [Detach](/user-documentation/tab-types/sessions) closes the current one, and the [Attach](/user-documentation/advanced-agents/remote-agents#coming-back-after-a-restart) that brings the tab back starts a new `<label>-<timestamp>.cast` rather than picking up the old one. The time a session spends detached is not recorded while it is away; the new file picks up from whatever the host replays when it accepts the attach, and then carries on live. A local harness tab has no detach, so it always produces exactly one file.

The file is created only once the harness produces its first output, so a harness that exits immediately (for example, a binary that isn't found) leaves no recording behind. A resize before that first output updates the recording's starting dimensions without creating a file. Each file begins with a header and then a timed stream of output, resizes, and a reported exit; [What the file contains](#what-the-file-contains) has the details. Recordings written by older versions or other tools can also use asciicast v2, which the player reads.

### What the file contains

A recording is an [asciicast v3](https://docs.asciinema.org/manual/asciicast/v3/) file. The first line is a header with the format version `3`, the terminal the session ran in, the start time as a whole number of seconds, the command it ran, and the tab label. The terminal entry carries the columns and rows the session started at, updated by a resize that arrives before any output, and the terminal name. A named harness writes the bare program name, such as `claude`. An SSH tab writes the invocation that ran, which is not always the line you typed: a leading `/` is dropped, and a saved host is expanded to its real destination. A shell tab writes the shell's own path, such as `/bin/zsh`. A secret in an SSH flag value therefore goes into the header.

The header carries the colours the session ran under when the terminal reported them: a foreground, a background, and sixteen ANSI colours as one colon-separated list in `term.theme.palette`, in ANSI order, which is the order a player's palette table uses. Janissary resolves those colours from its own theme, the same ones the live terminal renders with, so a themed session replays with the colours it really had. A terminal that reports only a foreground and background gets a header with no palette, and an older recording keeps exactly the header it was written with. There is no `env` entry and no idle-time limit, which would only tell a player to rewrite the recording's timing. A recording made by another tool may carry an `idle_time_limit`; the player ignores it and plays the timing the file states.

Each later line is one event: the gap in seconds since the previous event, what happened, and the data. Output events hold one chunk of terminal bytes exactly as it was written, with control characters escaped. Resize events hold the new dimensions as `<cols>x<rows>`. An exit event holds the process's exit status as the last line, only when the process reported one. Gaps are rounded to milliseconds with the leftover error carried into the next one, so a long session stays in step with what happened. A recording from an older version or another tool may use asciicast v2, where times run from the start of the session instead, and the player puts both on the same timeline.

### The recording flag

Every tab that records — harness, SSH and shell — carries a **recording** flag in the top row of its
tab, drawn before the other flags. It appears as soon as the tab opens and is grey until the session
produces its first output, then turns green. Clicking it opens that session's recording in the player,
without naming the file:

```
harness opencode as devbox     → click the film flag on the devbox tab
```

A live session is followed as it records; a finished one plays through. The flag stays green and
still works after the session has ended and the tab is still open, which is the way back into a
harness recording after its process has exited.

The flag is plain and inert until the session has produced output, so there is nothing to click or
focus while a harness tab's clone is still being made or a workspaced or remote tab is still being
set up. It turns green and pressable with the first output. A tab that will record but has not
produced output yet keeps that plain **recording** flag. A tab opened while recording is off never
gets a pressable flag: it shows the same film icon, plain for the whole life of the tab, with
**not recording** as its tooltip and screen-reader label. That holds even while the tab is still
being set up, before any session runs.

### Playing a recording back

```
play <file>
```

Opens an **asciicast tab** that plays the recording: the session's output as it was on screen, at the
size it was recorded at, with the timing it happened at. Nothing is scaled to fit the tab, so a
recording larger than it is cut off at the tab's edge — make the window big enough to see the whole of
it.

What plays a file is the file. `play` looks at the extension and hands it to the tab that plays that
kind of thing, so a recording is reached by the **name of the session that wrote it** rather than by
the timestamped filename the recorder built from it:

```
play devbox
```

That is the tab label — how the recording is named — and it answers
`.janissary/recordings/devbox-2026-07-10T18-30-05-123Z.cast`, so a recording whose tab has closed and
whose scrollback went with it is still one command away. When one session has more than one recording,
the most recent is the one that plays. Naming the file outright works too, and is played exactly as
written:

```
play .janissary/recordings/devbox-2026-07-10T18-30-05-123Z.cast
```

`open` reaches the same tab, so `open .janissary/recordings/devbox-2026-07-10T18-30-05-123Z.cast` or
double-clicking the row in a [file navigator](/user-documentation/tab-types/file-navigator) works too.
Playback state is not saved: reopening a recording starts it again.

The transport under the terminal is play and pause, speed from 0.5× to 4×, one recorded moment at a
time forward and back, and a seek bar. The player shows no markers. Each control is a button as well
as a key:

| Key | Does |
| --- | --- |
| `Space` or `p` | Play, or pause |
| `.` | Next recorded moment |
| `,` | Previous recorded moment |
| `]` / `[` | Faster / slower |

Text can be selected in the recording and copied with `Cmd+C` (or `Ctrl+C`), the same as a terminal.

**A live session is followed.** While the tab that is recording it is still running, the playback keeps
up with new output, the metadata line reads `live`, and reaching the end of what has been recorded
holds the last frame instead of stopping — the session is not finished, and the playback picks up where
the session is when it speaks again.

**Timing is what happened.** A recording plays at the timing the session ran at, so a pause in the
recording is a pause in the playback, at its real length. An unattended run is mostly waiting — a
build that takes ten minutes writes nothing for ten minutes — and a recording that shortened those
gaps would no longer show what the session did. Use the speed control to get through a long wait.

The line above the terminal says what is being played: the command the session ran, the label, when it
started, how long it is, and the session's exit status when the file carries one. A recording that
cannot be read, or that has no events yet, still opens in the player, with any reason shown on the
metadata line rather than in place of the player.

A recording's header declares the terminal size it was made at. Each dimension must be a positive
whole number no larger than `9007199254740991`. A header that leaves a dimension out, or gives it as
zero, a negative number, a fraction, a value that isn't finite, or a number past that limit, opens the player with
`the recording does not declare a terminal size` on the metadata line. A recorded resize with a size
outside that range is ignored, and the rest of the recording still plays.

Three answers come back in your transcript instead of a tab, and each names what was wrong:

- `Usage: play <file>.` — nothing to play was named.
- `play: <path>: no such file` — no file of that name, and no recording of that session name, is there.
- `play: <file>: not a playable file` — nothing plays this kind of file.

All three are decided before the tab opens anything. If the recording is there but cannot be read as
one — a truncated file, a header that is not a header — the tab still opens and its info line carries
the reason.

### When recording fails

If opening or writing the recording fails, recording stops for the rest of that session. The harness keeps running. The [notifications](/user-documentation/tab-types/notifications#read-diagnostic-messages) feed reports `harness recording failed` once for that tab; an SSH tab reports `ssh recording failed` on the same terms, and a shell tab reports `shell recording failed`.

Recording also stops with that message if more than 4 MiB of recording data, including the header and event text, would be waiting for disk writes. The session keeps running, but its recording may be incomplete, and no exit status is added for a recording stopped this way unless the process had already reported one. This limit applies to each session separately.

These messages bypass event toggles and focus suppression, so they can appear while you're watching the affected tab. The feed does not have to be open: the message is queued either way, so it is waiting for you the next time you look, and if nothing is on screen it toasts instead.

## Capturing a harness's screen

```
harness capture <name>
```

Writes the harness tab labeled `<name>`'s current screen to a file under `.janissary/captures/<label>-<timestamp>.txt` in your project and opens it in an editor tab — a one-off snapshot, unlike the continuous session recording above. `<name>` is the tab's label, not a harness type, matched exactly and case-sensitively. The app captures about one second after output arrives, then reads the unchanged screen once more about a second after output stops. An idle screen produces no more captures, so the command saves the latest settled screen rather than starting a live view. Captures are still written when `logEnabled` is `false`. Capture files survive a restart: the launch sweep keeps each one for `logRetentionInDays` days from its last modification, with a default of `7`. A retention of `0` removes every capture last modified before launch, but never one written during the current run.

- `harness capture` with no name: `Usage: harness capture <name>.`
- No open tab and no persisted detached session record carries that label: `No tab labeled "<name>".`
- The tab isn't a harness tab: `"<name>" is not a harness tab.`
- The tab is a harness tab but nothing has been captured yet: `No capture available for "<name>" yet.`
- More than one detached session was recorded under that label: `Multiple detached sessions are labeled "<name>". Attach the intended session before capturing.`
- A remote harness tab is reconnecting, with no live connection to ask: `No capture available for "<name>" — connection is reconnecting.`

A session detached from the [Sessions tab](/user-documentation/tab-types/sessions) can still be captured by the label it was recorded under, even though a deliberate Detach closes its tab — a capture doesn't need an open tab to work against a detached remote session. While a remote harness is detached, one capture is also kept automatically for each permission gate the app detects, the same as for a live one.

For a detached remote harness, Janissary runs a short non-interactive query instead of opening an authentication prompt. If it cannot connect, the remote protocol fails, or the query times out, the requesting tab reports `Detached capture query failed: <reason>`.

## Opening a session transcript

```
harness transcript <name>
```

This opens the named harness tab's normalized session history in a regular editor tab. `<name>` is
the existing tab label, matched exactly and case-sensitively. The transcript includes the harness's
subagent prompts, tool calls, and results, even when the terminal shows only a collapsed progress
line. Lines a subagent produced carry a prefix naming it, so its work stays readable
once it is interleaved with the parent's. In an opencode transcript the prefix is `[subagent <id>]`. In a claude transcript it is `[<agentType>: <description>]` when both are recorded, and a claude subagent line can also carry no prefix. The editor shows the file as it exists when you open it, so run the command again after more
activity to open a newer point-in-time view.

Transcript collection follows the current harness session from when the tab opens. It doesn't import earlier sessions as conversation history. The harness may create its session record only after its first turn, so a transcript isn't always available immediately. If OpenCode creates its database while Janissary is still looking for the session, Janissary picks up the new database.

The transcript file is created lazily at `.janissary/transcripts/harness/<label>-<timestamp>.txt`
when the first transcript entry arrives. A harness that produces no transcript leaves no empty file.
The file is appended to for the life of the tab and never truncated. Janissary reads the harness's own session data to produce this file; it does not write to the harness's data directory. Closing the harness tab or quitting the app stops transcript updates and closes the file cleanly.

Where Janissary reads that session depends on the harness. For claude it finds one file per session
in the harness's projects directory, named for the tab's working directory, plus one file for each
subagent the session dispatched. For codex it finds one rollout file per session, filed under the
date the session started and matched against the working directory in that file's header. For
opencode it reads rows in the harness's session database, where a subagent is a session whose parent
is the tab's own session. Janissary follows the parent chain, so a subagent spawned by a subagent
appears too, each labeled with its own session id. Both the original database layout and the table
layout opencode 2.0 introduced are read, so transcripts keep working across that upgrade. The
database follows the launch's data location, including the private temporary location a workspace
with ChatGPT OAuth uses, on local and remote tabs alike. When private storage is available it takes
precedence over other data-location settings; other launches use their configured location.

A tab follows only the session belonging to its own harness process, from the moment the tab opened.
Earlier sessions in the same directory are never read, and no history predating the tab is imported.
The harness's own directories are only ever read, never written. A harness launched into a sandboxed
workspace still records its session normally.

Transcripts stay on disk across launches and quitting. Once per launch Janissary removes transcripts
older than `logRetentionInDays` days (default `7`; `0` removes those from earlier launches). The sweep
runs in the background and looks only at `.txt` files directly in the transcripts directory:
subfolders, links, and files of another type are left alone, and a file it cannot read or delete is
skipped. SSH tabs never have a session transcript. An older version wrote transcripts under
`.janissary/harness-transcripts/`; Janissary no longer uses or clears that directory.

With `"logEnabled": false` in `.janissary/config.json`, no harness tab writes a transcript file,
whether the tab is local or remote. The tab still reads its screen, approves permission prompts, and
resumes after a usage limit. Monitors still receive the tab's transcript entries, so what they see is
unchanged. `harness transcript <name>` then reports `No transcript available for "<name>" yet.`,
and the tab's transcript button does nothing. Janissary reads the setting when a tab opens, so a
change applies to tabs opened after the next launch. The launch sweep still runs and ages out files
an earlier session wrote.

If Janissary cannot find the session record in time, the notifications feed reports `no harness transcript found` once for that tab. Janissary retries temporarily locked OpenCode databases. If a read fails permanently, the feed reports `could not read OpenCode session transcript: <reason>` as soon as collection stops. You can still monitor the screen or open the transcript collected so far. Both reports concern the session transcript, separately from a `.cast` recording failure. They are queued whether or not the feed is open and apply only to harness tabs.

If the transcript file cannot be written or more than 4 MiB would wait to reach disk, Janissary stops writing it and reports `harness transcript failed` once. The command can still open any text already saved, and live monitors keep receiving new entries.

- `harness transcript` with no name: `Usage: harness transcript <name>.`
- No tab has that label: `No tab labeled "<name>".`
- The tab is not a harness tab: `"<name>" is not a harness tab.`
- No transcript is available yet: `No transcript available for "<name>" yet.`

## Watching a harness with a monitor

You can point a monitor at a harness tab — `monitor <persona> <harness-label>` — to have a persona watch the harness's session history and current screen. The monitor receives transcript history before the latest screen, so it gets both what the harness has done and its current interactive state. SSH tabs can be watched the same way for screen output only. See [Monitoring with personas](/user-documentation/advanced-agents/monitoring) for the full picture.

## SSH sessions


If you're new to SSH tabs, start with [SSH tab](/user-documentation/tab-types/ssh-tab).

`ssh <destination>` opens the same kind of full-tab terminal running a real `ssh` session:

```
ssh devbox
ssh -p 2222 admin@host
```

Everything after `ssh` is passed to the real `ssh` binary verbatim — flags, `user@host`, jump hosts, a trailing remote command. The tab is labeled with the bare host name (`admin@10.0.0.5` → `10.0.0.5`), the session appears in the connections panel as `ssh:<destination>`, and [`connections close ssh:<name>`](/user-documentation/command-bar/connections) ends it from any tab. Input, focus, lifecycle, and `send`/schedule delivery all behave exactly as for a harness tab. There's no `as` clause here, and `-w` is not a workspace option for `ssh`. It is ssh's tunnel-device forwarding flag and takes the device value that follows it, so a remote session gets no local workspace clone from it. Anything after the destination belongs to ssh itself as a remote command.

An `ssh://` prefix is removed from the destination used in the connections panel. The tab label
also removes a leading `user@` and a trailing `:port`. If two SSH tabs would have the same label,
the later tabs use `-2`, `-3`, and so on. The connections panel stays visible while an SSH tab is
active. `connections close ssh:<id>` matches the tab's unique label before its destination, so two
tabs connected to `devbox` can be closed separately. If nothing matches, the command reports
`No open connection ssh:<id>.` See [Connections](/user-documentation/command-bar/connections) for
the global SSH rows.

- `ssh` with no destination: `Usage: ssh <destination> [ssh options].`

Before the tab opens, the `ssh <destination> […]` command itself is recorded in the transcript of the tab you ran it from. That happens first, so the launch stays visible even if the connection fails immediately — an unreachable host or a rejected login closes the new tab right away, and its error output goes with it rather than echoing back to the tab you launched from.

### Saved hosts

A bare `ssh <name>` can name a saved host instead of a literal destination. Type the command word and a single name, with nothing else:

```
ssh lab
```

The name matches a saved host without regard to case, and a leading hyphen is fine, so `ssh -v` can pick a host called `-v`. A matching name beats a literal hostname or an `~/.ssh/config` alias of the same spelling. Flags, extra words, a trailing remote command, or an address with `@` or `:` keep the verbatim path and go straight to `ssh`.

If the hosts file in effect can't be used, the name goes to `ssh` as a literal destination and the problem shows up once in the [notifications](/user-documentation/tab-types/notifications) feed, attributed to the tab you typed the command in. It isn't written into that tab's transcript. A valid personal catalog still supplies the match when a project hosts file is malformed.

A saved host can carry a user, a port and a remote working directory. The port is passed to `ssh` and a directory asks for a terminal: after login the remote side changes into that directory and then starts your login shell. An absolute path is used as it stands, a relative path starts at the SSH login directory, and `~` or a path beginning with `~/` points at the remote home with the rest held literal, so your local shell never expands it. If the directory can't be entered, the remote side reports the failure and still starts the login shell in the original directory.

When you import a host from your ssh config, only its destination, user, and port are saved. Settings on the alias name, such as `IdentityFile` and `ProxyJump`, are not carried over. At launch, ssh connects to the real destination, not the alias name. So a `Host devbox` block that sets `IdentityFile ~/.ssh/devbox_key` no longer matches that launch when the saved destination is a different address. A `Host *` block, or a block whose pattern matches the real destination, still applies, and ssh reads settings such as `IdentityFile` or `ProxyJump` from it just as it would for a typed destination.

The new tab joins the group, color and working directory of the tab you typed the command in, even when a different tab has focus as it opens. That tab's transcript keeps the line you typed exactly as entered, including a leading `/`, while the connection details come from the saved host. Opening a host from the Hosts tab writes no transcript line, since that tab has none; an immediate launch error goes back to the caller instead of a log.

The connections panel shows `ssh:<saved name>` for that tab, such as `ssh:lab` instead of the address it connects to. That name is fixed when the tab opens: editing the saved host later doesn't change what the panel shows. See [Connections](/user-documentation/command-bar/connections) for the panel rows.

### Recording an SSH session

Every SSH session is recorded automatically, exactly like a harness session, to a `.cast` file under `.janissary/recordings/` named after the tab label. It records terminal output and resizes, without input events. Text echoed by the remote program is still output. The recording's header carries the invocation that ran, so a stray file still names the host it came from. A saved-host launch records the expanded destination rather than the saved name. Two sessions to the same destination get separate files, matching their `devbox` / `devbox-2` labels. The tab's own [recording flag](#the-recording-flag) opens it without naming the file.

There's no per-tab switch for SSH recording. Only `"logEnabled": false` in `.janissary/config.json` turns it off, and a restart is needed before new tabs follow it. Those tabs write no recording, and their [recording flag](#the-recording-flag) reads `not recording`. See [Recordings](#recordings) for how long files are kept.

That error output a failed connection takes with it does reach the recording: `ssh` prints it before exiting, so it's captured before the tab closes.

Play it in the app the same way as any other recording, by the name the tab had:

```
play devbox
play .janissary/recordings/devbox-2026-07-10T18-30-05-123Z.cast
```

A connected session is followed live, exactly like a harness recording. `asciinema play` still works
on the files too (requires asciinema 3.x for v3 recordings):

```
asciinema play .janissary/recordings/devbox-2026-07-10T18-30-05-123Z.cast
```

If the recording can't be opened or written, the SSH session carries on while recording stops. The once-per-tab `ssh recording failed` message follows the [recording failure rules](#when-recording-fails).

The ssh tab closes as soon as the `ssh` process exits, whether that's a normal logout, a dropped connection, or an immediate failure. Closing the [last remaining tab](/user-documentation/in-depth/tabs#closing-tabs) quits the app, same as any other tab.

Typing `!ssh <host>` runs SSH through the current tab's captured shell; it does not open an inline terminal card. Use a bare `ssh …` command to open a dedicated tab.

SSH tabs are in-memory only. They are not restored, so each launch starts a
new session.
