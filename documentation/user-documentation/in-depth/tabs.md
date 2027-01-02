# Tabs in depth

This page covers every tab command, rule, and exception. If you're new to tabs, start with [Tabs](/user-documentation/getting-started/tabs).

## What a tab keeps

Shell tabs keep their own terminal, command history, working directory, and unfinished command line. Harness tabs keep their own live terminal. File and other view tabs retain their own content and view state while you switch tabs. Switching away keeps an unsubmitted command-line draft with its tab. The draft lives in the browser, so reloading the page or closing the tab discards it.

A view tab shows its own body in place of a terminal: a page, an image, a Markdown preview, an editor, a file navigator, or a reporting feed. If a tab has no content for the kind it names, it skips the body and its controls do nothing, but the tab, the strip, and the rest of the view stay up.

A session starts with a visible zsh [shell tab](/user-documentation/command-bar/shell#open-a-shell-tab) named `janus` and one hidden `system` shell. The hidden shell starts in the project directory without a workspace. Run `tab focus system` to reveal it; closing it hides it without stopping its process. If its zsh exits, Janissary hides the tab and starts a fresh shell there. Focus `system` again to return to it. New tabs are otherwise created on demand — shell tabs with the `shell` command (below), harness tabs with `harness`, and view tabs by opening files, pages, or harnesses (see [Opening files and pages](/user-documentation/command-bar/opening-files)).

## Creating shell tabs

```
shell             create a tab with a random unused name
shell bilal     create a tab named "bilal"
```

The new tab is focused immediately. See [Tab names](#tab-names) for the names you can use and the ones Janissary picks.

## Tab names

Leave the name out and Janissary picks one, or supply your own:

```
shell
shell bilal --no-workspace
harness claude as build
```

An unnamed shell draws a random unused name from a pool of 50 bundled lowercase Turkish-origin names: `ahmed`, `akbar`, `aslan`, `basir`, `bekir`, `bilal`, `cafer`, `cahit`, `cavus`, `davud`, `demir`, `dogan`, `ekrem`, `emrah`, `ersin`, `farid`, `fariz`, `fikri`, `hakim`, `hamza`, `harun`, `idris`, `ilyas`, `imran`, `jabir`, `jalal`, `jamal`, `kadir`, `kamil`, `kasim`, `latif`, `lutfi`, `mahir`, `malik`, `murad`, `omair`, `orhan`, `osman`, `rasim`, `recep`, `rifat`, `sabri`, `salih`, `selim`, `tahir`, `timur`, `turan`, `yahya`, `yavuz`, `yusuf`. When every pool name is in use, it tries `shell`, then `shell-2`, `shell-3`, and so on. This fallback does not post a refusal to Notifications.

A project can replace that pool with `.janissary/agent-names.json`, a JSON array of names. Names are lowercased, and each may hold only letters, digits, `_`, `.`, and `-`, so it works as a single workspace folder. The file is read once at startup, so restart after you change it. If the file can't be used, Janissary prints a warning in the terminal you launched it from and keeps the bundled pool. The [harness guide](/user-documentation/advanced-agents/harness#choosing-a-model-and-effort-level) shows both warnings.

Harness tabs use their tool name and a numeric suffix unless you supply a name with `as`.

Names are always lowercased and compare without regard to case. A name must be free among open tabs, [Sessions](/user-documentation/tab-types/sessions) rows for a shell or harness that can still return, and running workspaces when the launch creates one. A name you typed that clashes posts `Cannot launch "<name>": …` in Notifications and opens nothing. A name Janissary picks for you skips anything in use. The one exception is a `harness` line in a [system-scheduled runscript](/user-documentation/command-bar/scheduling), which takes the next free number instead of being refused.

The exact name `system` is reserved, ignoring case, even when no managed system tab is open. Trying `shell SyStEm` reports `Cannot use "system": that name is reserved for the system tab.` Names such as `system-2` remain available.

A leftover workspace with nothing running in it is cleared before a fresh clone starts. See [Workspaced tabs](/user-documentation/advanced-agents/workspaced-agent) for workspace lifetime and [Remote shells and harnesses](/user-documentation/advanced-agents/remote-agents) for remote launch checks.

A [display alias](#renaming-a-tab) changes what the strip shows while preserving the label used by commands such as `send`.

## Renaming a tab

<img class="agent-float left" src="/agents/orhan-south.png" alt="" />

`rename <newname>` gives the current tab a display alias, a name shown in the strip in place of its real label. Bare `rename` clears the alias. You can also double-click the label of the active tab and type a new name in place. A nested harness member shown in its hierarchy's slot is the exception: there the double-click shows the root instead (see [Nested harness tabs](#nested-harness-tabs)). The field starts as wide as the name it arrives with and grows as you type. A double-click on a tab you were not already on only selects it: the first click focuses the tab, and the second never opens the editor, so a quick double-click on an inactive tab is not half a rename. The current name arrives selected; for a file-backed tab, the field contains the full filename even when the strip shortens it. Enter or clicking away commits, and Escape cancels. Either way the new name is capped at 50 characters, which is its own limit and not the shorter one the strip uses to truncate a label it has to fit.

An [editor tab](/user-documentation/tab-types/editor#renaming-a-tab-renames-the-file) is the exception. It stands for a file on disk, so it has no alias: `rename notes.txt` renames the file itself. Bare `rename` in an editor tab changes nothing. If the new name is taken or contains a path separator, the reply starts with `Could not rename <old> to <new>.` and gives the reason.

The name `system` is reserved. Using it prints `Cannot use "system": that name is reserved for the system tab.` and changes nothing. The managed `system` tab itself can still clear its alias back to its own label.

A tab kind that renames its own tab can take the alias back. A browser tab is the one that does: follow a link inside a page and its label goes back to the new domain, discarding a name you gave it.

An alias changes what you see, not what you can type: commands that target a tab by name take either one. [`send`](/user-documentation/command-bar/send), `queue`, `close`/`exit`, `schedule … in <tab>`, and monitor targets all match the alias or the original label, ignoring case. `send` and `queue` also accept a quoted name with spaces as one target. `schedule … in <tab>` reads one whitespace-delimited target token, so use its label there. `close` reads everything after the command as the name, so it can. The rename confirmation says routing still uses the label, and internally it does — that's the name a message is delivered under, the one a transcript records, and the one `state` shows — but you don't have to remember it to address the tab.

An alias does not have to be unique, and two tabs can show the same one. They stay separate tabs with separate labels, and anything that takes a name closes or reaches whichever of them comes first in the strip. Setting an alias to nothing, or to the tab's own label, takes the alias back off rather than storing a name that says nothing new.

Pressing `Tab` to complete a target offers the label and display alias of every open tab, including hidden tabs. Names that match without regard to case appear once, keeping the first spelling in tab order. The `tab`, `send`, and `queue` commands quote a name that contains spaces, and `send` and `queue` accept that quoted name as one target. `close` suggestions stay unquoted because it reads the full target remainder. `schedule … in <tab>` still offers a spaced alias without quotes and reads one whitespace-delimited target token, so use the tab's label there. If multiple tabs share a name, entering it still targets the first match.

## Reading the tab strip

![The tab strip with three shell tabs: each has a colored dot, one dot is blinking while its shell runs a command, and an inactive tab carries a flag badge for unread output.](/screenshots/tabs-overview.png)

The strip tells you what every tab is doing without switching to it. Three signals matter:

- **The colored dot.** Every tab gets a dot from a fixed palette of 15 colors. The launch tab takes the first color, and each new tab gets whichever palette color stands furthest from the ones already on screen, so adjacent tabs are easy to tell apart. `tab color <tab> <#rrggbb>` recolors any tab's dot, including a monitor reporting tab's. The colored band along the top of a tab is its [group](#tab-groups).
- **A blinking dot means busy.** While a tab is working — a shell command, an agent turn, anything in flight — its dot blinks, 600 ms on and 600 ms off. If several operations overlap, it keeps blinking until they have all finished, then settles back to a steady fill.
- **A flag icon means unread output.** A tab gets a flag when new content arrives while it is neither active nor the visible selection in the other pane, and is not docked. A shell command marks the tab when its command entry appears and again when it finishes; partial shell output alone does not mark it. An `ask` or `tell` query still waiting for its response does not mark the tab either, however much output streams in; the flag appears when the response arrives. Harness output marks the tab when a run finishes or an unanswered permission prompt needs you. Focusing a badged tab starts a dwell: the flag clears after the tab stays active for three continuous seconds. Switching tabs restarts the timer, so a quick glance does not clear the flag. Every route to a different tab starts the same dwell: clicking a tab, `next`, `Shift+←` / `Shift+→`, `tab focus`, a reorder that leaves a different tab active, and undocking a tab back into the center strip. Closing a tab dwells whichever tab becomes active in its place. The timer follows the tab you actually end up on, so selecting a monitor tab on a split strip dwells the left-pane tab that takes the active slot. That dwell is what keeps a badge on a hidden tab through a brief look, so passing over a tab never silently erases the signal that something is waiting. The active tab never draws its flag, even while its dwell is running. A tab that remains visible in the other pane clears immediately. Docked tabs never gain a new flag, but docking a badged tab keeps its existing flag. A badge that stays unread and hidden for 30 seconds raises an `Agent '<tab>' is waiting` notification, for a shell tab as well as a harness tab; click the tab name in that notification to focus the tab. Clearing the badge cancels the notification. The badge lives only in the app's memory: a fresh `janus` brings no flags with it.

The active tab is also highlighted: full-strength text on the content background, while inactive tabs are muted. The band along the top of a group dims uniformly while the app window itself is behind something else, and comes back when you return to it.

## Tab groups

Related tabs share a group, shown as a colored band along the top of every member tab. The band is the same color and full strength on every member, active or not. Groups usually appear as a connected run in the strip. A visible docked tab moved past another group's tabs can return outside its group's run when you undock it.

![The tab strip showing two groups: the root group's tabs share one top-border color, and a second group of tabs shows a distinctly colored band.](/screenshots/tabs-groups.png)

Each group has a name and a number. The `janus` tab starts in the `launch` group, number `1`. Most tabs inherit the group of the tab that opened them, and you can also choose a group when you launch a shell or harness:

- **The root group.** The `janus` shell tab every launch opens founds the `launch` group, number `1`, colored after its own dot.
- **New tabs join their creator's group.** A tab made with `shell` (or by opening a file or page) joins the group of the tab you ran the command from. Creation is transitive: a chain of agents spawned from one another all share one group.
- **Choose a group for a shell or harness.** Add `in group <name|id>` to its launch command. Names match without regard to case. A name that isn't in use creates a new group with the next available number; a new positive number creates that numbered group. A numbered group without a supplied name is called `group-<id>`. For example, `shell in group review` and `harness claude in group review` join the same group.
- **Move an open tab.** Use `tab group <tab> <id|name>` to move a tab into a group. An unknown name creates the next available group; an unknown positive number creates that numbered group. The tab joins after the group's last member and keeps its pane or sidebar placement.

A group's band color is fixed when the group is created (the color of its first member) and never shifts afterward, even as tabs are reordered or closed. A group keeps its name and number only while one of its tabs is open. When the last tab in a group closes, the group disappears.

In the center strip, group members stay contiguous unless a visible docked tab is moved past tabs from another group on its sidebar and then undocked. A new center tab is inserted directly after the last tab of its group, and reordering with `Ctrl+←` / `Ctrl+→` or dragging a center tab stays within its group. `tab move <tab> <position>` uses a 1-based position among center tabs in the same group and pane. A visible docked tab instead moves among all tabs on its sidebar, regardless of group; a hidden tab keeps its center group-and-pane order even while docked. A position past the end puts the tab last. These commands leave your current tab focused.

## Switching and reordering

`Shift+←` / `Shift+→` cycle through visible center action tabs; the `next` command switches to the next one. `Ctrl+←` / `Ctrl+→` move the current tab one position left or right within its own group (see [Tab groups](#tab-groups)). Clicking a tab's label focuses it as soon as you press the mouse down, and a tab that has lost its command line, such as a harness or shell tab, takes the keyboard that way instead. Releasing the click in a shell tab's body rather than on the command line puts the cursor back in that tab's command bar. You can also drag a tab label to reorder it in the same strip, or drop it on the other center strip when you're working in two panes. A drag needs a few pixels of travel before it starts, and once it has, the neighbouring tabs shift out of the way to preview where the tab will land. `Escape` mid-drag puts everything back exactly as it was. If the strip changes under a drag in progress, because an agent opens a tab or a schedule fires, the drag is dropped rather than half-applied, so the order never ends up somewhere you did not choose. Releasing the mouse commits the previewed order even when the pointer has left the strip. A press that never travels far enough stays an ordinary click, so selecting a tab and double-clicking to rename it keep working. Once a drag is committed, the tab you moved stays focused. With several tabs open, the [tab navigator](/user-documentation/command-bar/tab-navigator) (`Ctrl+G`) jumps straight to any visible center action tab by typing part of its label or number.

If the strip disappears while you hold the mouse button down, Janissary cancels the drag. This applies to the main and nested strips. Releasing the button afterward leaves the tabs in place.

To focus a tab directly by its label or display alias, use `tab focus <name>`. Matching ignores case. Quote a name that contains spaces:

```
tab focus bilal
tab focus "review notes"
```

If a managed system tab is hidden, `tab focus system` or its display alias reveals it. Closing a managed system tab hides it instead of tearing it down; it stays addressable by `tab focus` and does not trigger a quit or unsaved-changes prompt. Its order, number, label and alias, runtime, queued commands, served-file references, PTY, and timers all stay, and closing it again while it is hidden does nothing. If the system shell process exits on its own, Janissary hides the same tab and replaces the shell in place; the tab's queued lines stay with it. A hidden tab is skipped by the [tab navigator](/user-documentation/command-bar/tab-navigator), `next`, `Shift+←` / `Shift+→`, and `nav`; only `tab focus` reveals it. When no center tab can be selected, the active index is -1 and the app stays open with nothing selected. A system tab is only present when a managed feature creates one.

Use `tab move <tab> <position>` to reorder a named tab. For a center tab, the 1-based position is among center tabs in its group and pane. A visible docked tab moves among every tab docked on the same sidebar, regardless of group, and hidden docked records on that side count in its positions even though they have no sidebar entry; a hidden docked tab keeps its center group-and-pane order. A position past the end puts the tab last. This command doesn't take focus away from the tab you're using.

A tab's label in the strip is not something you can select and copy. The metadata row and panel headers are; the strip deliberately is not, so dragging a label never picks up stray text.

## Working in two panes

Action tabs and a file navigator in the center strip have a **Split** button at the right edge of their metadata header. A docked file navigator has no Split button. Click it to move that tab into a second pane
beside the first one. The first Split sends the tab you clicked into the **right** pane and leaves the most recently
focused eligible tab on the left. Each pane gets its own tab strip and keeps one tab visible; click anywhere in
a pane to make it the focused one. The focused pane keeps its tab-colored left border; the other pane's border turns muted gray. New tabs opened from an action tab join that tab's pane.

You can also type `tab split <tab>` to move a named tab to the other pane, or `tab pane <tab> left|right` to place it in a specific pane. Both commands leave your focus alone when the tab you move is not active. If the active tab moves, it stays active in its new pane, and the pane it left restores its previous selection. When a tab that was not active leaves the active pane, it becomes the visible tab in the other pane. When it moves into the active pane, your focused tab stays on screen and the other pane keeps its own selection, or picks its most recently focused remaining tab if the moved tab had been visible there. A tab that becomes the visible selection in the other pane has its unread flag cleared. Whichever route moved it, the pane it vacated picks its visible tab the same way: the tab already visible there if it is still eligible, then the most recently focused eligible tab, then the pane's first eligible tab. A notification tab is never picked. You can't move a hidden, docked, notification, or reporting tab into a pane, and a strip with fewer than two eligible tabs can't open a split.

The button is only there when it would do something: with a single eligible tab there is nothing to split it from, so it renders inert, and the notifications tab has no Split at all. A reporting tab cannot be moved into a pane either.

When both panes show shell tabs, both keep their command lines and metadata buttons. Harness tabs keep their terminal and metadata actions. The command line in the unfocused pane stays visible without stealing keyboard focus. Click it to focus that pane, then type normally. Pickers and dialogs stay with the focused pane.

Drag the divider between the panes to resize them. The divider starts in the middle and stops at
15% or 85% of the center area, so neither pane can disappear accidentally. The width is yours for
the session rather than for the tab: reloading the page puts it back in the middle. Moving,
closing, or docking the last tab from one side collapses the split back to a single strip. When you close or dock the tab selected in a pane, the most recently focused eligible tab in that pane takes its place. If no replacement remains, the split collapses too.

Dragging within a tab strip and `Ctrl+←` / `Ctrl+→` reorder tabs only inside the focused pane.
To move a tab between panes, drag its label and release over the other pane's center strip. The drop
moves it into that pane through the same selection and collapse behavior as the **Split** button. The
tab keeps its place in the overall tab order; the destination label under the pointer does not set
its position. Global navigation still crosses both panes: `Shift+←` / `Shift+→`, `next`, and `Ctrl+G`
move through every central action tab. Sidebars remain outside the split and keep their widths
whether the center is split or collapsed to one pane, and the lower reporting area stays full
width. The sidebar drag limit of 180px to half the window width is independent of the divider's
15–85% limit, so resizing the panes never changes how far you can drag a sidebar.

## Docking tabs in a sidebar

A left and right sidebar flank the tab area, hidden until something is docked into them. The [file navigator](/user-documentation/tab-types/file-navigator), [notifications](/user-documentation/tab-types/notifications) feed, [schedules](/user-documentation/command-bar/scheduling) tab, [conversation list](/user-documentation/tab-types/conversations), [Models](/user-documentation/tab-types/models), and [sessions](/user-documentation/tab-types/sessions) list each have a `left`/`right` form (`files left`, `notifications right`, `schedules left`, `conversations right`, `models left`, `sessions left`) that opens or moves them straight into a sidebar. Bare `conversations`, `models`, and `sessions` return their list to the center. Use `tab dock <tab> left|right` to dock a named file navigator, notifications tab, or bundled-plugin tab, and `tab undock <tab>` to return it to the center. The hosts tab is the exception among bundled-plugin tabs. It never docks. `tab dock` refuses it, and `hosts left` and `hosts right` print `Usage: hosts [list|add|remove|import|export].` A harness tab, an editor tab, and a monitor reporting tab cannot dock either. These refusals post `Cannot dock "<name>".` as a notification and change nothing. Docking the only visible center tab is refused the same way. A sidebar holds at most one docked tab of each kind; docking a second tab of the *same* kind into an occupied side sends the first back to the center strip, but different kinds share the sidebar side by side. For a tab contributed by a bundled plugin, the kind is the plugin rather than the tab, so two image tabs displace each other while an image tab and a PDF tab sit side by side.

When a sidebar holds more than one docked tab, it shows its own small tab strip above the visible one — one entry per docked tab, each with its own **×** close button. There is no separate switcher above that strip. Each entry hugs its own content instead of stretching to fill the strip. Clicking an entry switches which docked tab is visible; double-clicking its label opens the same inline rename control as any tab in the center strip. Docking a tab into an already-occupied side brings it into view straight away. The visible entry's label gets the same longer limit as a focused tab in the center strip and the others the shorter one, so the `activeTabNameMaxLength` and `tabNameMaxLength` settings cover both — see [Configuration](/user-documentation/in-depth/configuration). Which entry is visible is only ever remembered on your screen — it resets the next time you launch or relaunch the app. The reporting strip below the command bar uses the shorter `tabNameMaxLength` for every row, selected or not, so a name reads there the same as an inactive tab in the center strip.

A docked tab is never the active tab. Docking the active tab moves focus to the nearest central tab.
Mouse-undocking makes the tab active again; `tab undock <tab>` returns it to the center without
changing focus. `tab focus <tab>` on a docked tab also undocks it: the tab moves into the focused pane and
becomes the active one. Tab-cycling commands skip docked tabs. A docked tab leaves the central strip
completely and returns at its current overall strip position when you undock it. Moving a visible
docked tab with `tab move` or dragging its sidebar label can change that position, so it may reappear
outside its group's run. Dragging a sidebar tab label only reorders docked tabs within that sidebar;
it doesn't dock, undock, or move the tab to another strip. The sidebar keeps showing the same tab,
and the active center tab stays as it was.
The sidebar entry's **×** closes a docked tab directly. From another tab, `close` cannot target a docked tab,
but `close <label>` still works. In a docked shell's own command bar, bare `close` and `Cmd+W` close that shell.

Sidebar visibility is derived from its contents. An empty sidebar cannot be shown, and a docked tab
does not keep the app alive: closing the last non-docked tab still quits. A hidden tab, such as `system`,
keeps its dock side but never gets an entry in the sidebar's strip. If it is the only tab on that side,
the sidebar stays out of view. `tab undock system` can't reach a hidden tab and reports `Cannot undock "system".`;
`tab focus system` reveals it and undocks it into the focused pane.

To resize a sidebar, drag the left-right arrow button in its tab strip. It sits at the right end of the left
sidebar's strip and at the left end of the right sidebar's strip, and hovering it shows `Resize left sidebar` or
`Resize right sidebar`. Dragging the thin border between the sidebar and the center area does the same. A sidebar
starts 300px wide, and a drag keeps it between 180px and half the width of the window.
`layout sidebar left|right <width>` sets the width in pixels directly, even while the sidebar is hidden. It skips
both limits, so it can go narrower or wider than a drag allows; see the
[`layout` help page](/user-documentation/command-reference/layout). Sidebar width and
dock placement reset when you relaunch the app normally. A [profile](/user-documentation/in-depth/profiles)
can set sidebar widths and dock tabs.

<img class="agent-float" src="/agents/malik-south-east.png" alt="" />

Which tab is docked where belongs to the app, so it stays the same in every window you have open, and the app itself keeps a docked tab from becoming the active one. The sidebar's width, and which of several docked tabs it is showing, are screen furniture instead: they belong to the window in front of you. A profile can set the widths when it launches. If several windows report widths, the last report wins for the sizes printed by `layout show`.

![A sidebar holding a file navigator and the notifications feed together, with its own small tab strip above the visible one.](/screenshots/sidebar-shared.png)

## The tab metadata row

Harness and shell tabs show a small metadata row above their body: the tab's working directory, followed by an icon for each active flag, in this order: 🎬 recording, 📦 workspaced, ⚡ auto-permitting, ⏱️ auto-resume, 🌐 E2E browser, 🖥️ MCP server, and 🧠 Memory. A tab shows only the flags that apply to it. Hover a flag and it names itself: "recording", "Workspaced", "Auto-permitting", "Auto-resume", "E2E browser", "MCP server", or "Memory". The one exception is a harness tab's 📦: hovering it reads `Workspace: <name>` (for example `Workspace: opencode`), naming that tab's clone, and the row shows no workspace text for it — at the workspace root no working directory appears in its place, and below the root only the part below the workspace does. A shell tab's 📦 still reads "Workspaced", and a harness tab whose workspace is not yet known shows its ordinary working directory with a plain "Workspaced" tooltip. The 🎬 flag leads the row, appears as soon as a harness, SSH or shell tab opens, is grey until the session produces its first output, and then turns green. It is plain and inert, with nothing to click or focus, while the tab is still being set up or has produced no output yet. A tab opened with recording off keeps the same plain icon for its whole life, labeled **not recording**. Clicking a green flag opens that session's [recording](/user-documentation/advanced-agents/harness#the-recording-flag) in the player, following it while it is still running. The 📦 flag is green, and while a workspace is still being cloned a spinning icon sits in its place until the clone lands. If the clone fails or a harness reports a workspace error, the spinning icon goes away at once and the 📦 flag takes its place, while the error is reported and the tab closes itself three seconds later. A remote shell tab whose launch fails keeps the spinning icon until the tab closes, because its channel never reports a workspace. Attaching a detached remote session clones nothing, but the tab shows the icon until the host accepts the attach, which its connection plug reports as `Provisioning`. A tab that joins a clone already in flight keeps the spinning icon until it lands, even if the tab that started the clone has closed. Tabs with no workspace to clone or attach to never show it. The ⚡ flag turns green once auto-approval has approved a prompt in that tab. The ⏱️ flag is the auto-resume flag on a harness tab with auto-resume on. It reads "Auto-resume" in its plain look while the tab is only armed for a resume. While a scheduled resume is waiting on a usage limit, it turns green and reads "Auto-resuming". Once the resume has been typed into the harness, it goes back to the plain look and the "Auto-resume" tooltip. See [Resuming after a usage limit](/user-documentation/advanced-agents/harness#resuming-after-a-usage-limit). A shell tab is the one that takes a different program over the tab, such as `htop`; its metadata row stays, so the working directory and the Split control are still there. The 🌐 flag appears on a harness started with its browser, which is every harness not launched with `--no-browser`, and turns green once a browser is actually running behind it, with the tooltip "E2E browser in use". When that browser is reported gone, the flag goes back to its plain look and "E2E browser" tooltip. If a later connect starts a fresh browser, the flag turns green again, while the notifications line keeps the earlier death on record. A remote tab that attaches while a browser already runs on the far side keeps the plain globe until the next browser start, because the attach only learns of a browser when one starts. See [Harnesses](/user-documentation/advanced-agents/harness). The 🖥️ flag is the MCP server flag on a harness tab launched with MCP config. It reads "MCP server" in its plain look from the moment the tab opens. Once the harness first asks a question, it turns green and reads "MCP server in use", and it stays green for the rest of the tab's life. Reconnecting a remote tab does not change it: the connection plug reports the reconnect, and the flag keeps reporting the launch and first use. A tab launched without MCP config shows no MCP flag. See [Launch a harness with the server](/user-documentation/advanced-agents/mcp-server#launch-a-harness-with-the-server). A remote harness shows its host in a chip before the working directory — the saved host's name when the tab was launched from a saved host, otherwise the bare host; hover over it to see the full remote destination either way. A standalone remote shell shows its host the same way, as plain text beside the path and its connection plug with the recording and workspace flags. A remote agent keeps its host chip when an interactive command such as `htop` takes over the tab. Every action button stays grouped at the right edge of that row. Harness and shell tabs carry a 📁 file-navigator button there. Its tooltip is "Open file navigator in this workspace" on a workspaced tab and "Open file navigator here" otherwise. Clicking it opens a [file navigator](/user-documentation/tab-types/file-navigator) rooted at that tab's own working directory, docked in the left sidebar by default, or retargets an already-open navigator to that directory. On a remote tab it browses the remote workspace over the connection that is already open. Both kinds carry a plus-minus button on a workspaced tab, local or remote, with the tooltip "Show diff in the workspace"; it opens a [diff tab](/user-documentation/tab-types/diff-tab) on that workspace and stays unpressable while the clone is still landing.

A harness launched with `--model` or `--effort` shows a chip for each beside its working directory, before the flags. A harness launched with `--role` shows the role chip first, ahead of its model and effort chips. The model chip shows only the part of the model id after the last `/`. Hover a chip for `Role: <value>`, `Model: <full model id>`, or `Effort: <value>`.

A harness tab launched with memory shows a Memory flag in the same row, right after its MCP flag. While no store has been created yet the flag is muted, with "Memory store has not been created yet." on hover. Once a store is ready the flag turns green as an **Open memory store** button. One click only focuses it; double-click, Enter, Space, or an assistive activation opens that store in the [SQL browser](/user-documentation/tab-types/sql-browser). A resumed harness keeps a plain lit Memory flag instead of the button. On a remote harness the flag comes from the host running it: while the connection is detached or lost it is muted with "Connect to the harness to open its memory store.", and while a live harness has no store it shows the muted not-created state. A harness launched without memory shows no Memory flag at all. See [Shared agent memory](/user-documentation/advanced-agents/harness#shared-agent-memory).

Harness tabs also carry a ➕ button. It opens a shell in that tab's directory and workspace. On a remote harness it reuses the same SSH connection; while the workspace provisions it is disabled with "Waiting for the workspace". Shell tabs have their own sibling-shell button.


Harness tabs carry the same 📋 button, but clicking it opens the harness's session transcript instead — the same file `harness transcript` opens (see [Harness](/user-documentation/advanced-agents/harness)) — since a harness tab has no command transcript of its own. It's a no-op when the harness has no session transcript available yet. Shell tabs carry the 📋 button too. On a shell tab it opens the shell's [text transcript](/user-documentation/command-bar/shell#read-a-shell-session-s-transcript), everything the shell has shown so far, in an editor tab.

Text in metadata rows and headers can be selected with the mouse and copied, including paths and other details shown by shell, harness, file, editor, image, Markdown, page, and monitor tabs.

<img class="agent-float" src="/agents/ahmed-south-west.png" alt="" />

## Nested harness tabs

A delegated harness tab nests under the harness that launched it. The launching harness, its direct children, and their descendants form one hierarchy with a single root, and the whole hierarchy occupies one slot in the main strip. That slot is labelled by its root, except once you display a nested member it stays labelled by that member, even after you switch to another tab. Selecting the slot again returns you to that member, and clicking the active slot once keeps the member it names on screen. Selecting the root itself — by double-clicking the active slot's label or choosing the parent entry in the nested strip — shows the root's own body and resets the slot label to the root. The slot's dot and colored border follow the member it is labelled by, so they match the colored left edge of the body you are looking at. The dot also blinks while any harness nested below that member is working, even when the member itself is idle. That way you can see from the main strip that a delegated child is still busy. Entries in the nested strip work the same way. The slot's close control closes the member it currently labels. While a nested member is named, it closes that member's branch. While the root itself is named, it closes the whole hierarchy.

Inside a displayed harness tab, the nested strip lists the parent first, then each direct child. Dragging a child there moves only that child, and only among its live siblings. The parent stays first and is never a drag source or a drag destination. Each child entry has a close control that closes that child's branch without opening it. The parent entry has no close control.

## Closing tabs

```
close             close the current tab
close bilal       close the tab named "bilal" (case-insensitive)
close page-2      close the second browser tab by its name
```

`exit` is an alias of `close`, and a single leading `/` is accepted for built-in commands: `/close bilal` and `/exit` follow the same rules. A close made from the window itself, such as a strip or sidebar ×, a docked tab's close control, `Cmd+W`/`Ctrl+W`, or the save-changes dialog, names the exact tab it was made on, so a truncated label or a shared alias cannot close the wrong one. A name matches a tab's label or its alias, ignoring case, and the first tab in the strip that matches is the one that closes — the same rule `send` and `queue` use. If no tab matches the name you gave, you get `No tab named "<label>".` Closing a tab tears down everything used only by that tab — its shell, agent session, and scheduled commands, and for a harness every process it started (see [Lifecycle](/user-documentation/advanced-agents/harness#lifecycle)) — and focus goes back to whichever tab you were on before the one you just closed, which is often but not always a neighbour. If that tab is gone too, focus lands on the nearest tab that still exists. If one of the tab's resources refuses to release, the tab still closes and focus still comes back to you. Janissary keeps releasing the other resources and reports the failures together after the workspace cleanup finishes. A shared workspace clone and remote connection stay alive while another joined tab still uses them, then close when their last user does.

Closing a harness tab that has descendants closes its whole subtree. Siblings outside that subtree stay open. When the close removes the descendant shown in a pane, that pane shows the nearest surviving ancestor that is eligible there, and otherwise falls back as usual. Closing the last qualifying root itself asks again through the quit confirmation. Cancelling that confirmation leaves the entire branch, and its runs, open.

Closing the **last** remaining tab quits the app, so it asks first. `close`, `exit`, `/close`, `/exit`, and either named spelling targeting that tab, the tab strip's × button, `Cmd+W`/`Ctrl+W`, and a view tab's own × all bring up the quit confirmation dialog there, exactly as if you'd typed `quit`. With unsaved work, that starts the [save walk](/user-documentation/command-bar/commands#quitting-with-unsaved-work). A docked sidebar tab doesn't count as one of your remaining tabs, and neither does the `system` tab, whether it's hidden or revealed: closing the last ordinary tab still asks even while `system` is on screen. If you cancel the plain quit dialog, the tab stays open and the cursor returns to the command line. A shell process that exits on its own closes directly without quit or unsaved-changes confirmation; when it was the last center tab, the app quits. A managed `system` shell is hidden and restarted instead. If no tab matches the name you gave, an error is reported.

If an exit arrives for a shell that has already been replaced, it changes nothing and the replacement shell stays open. A current shell's exit closes its ordinary tab, or hides and restarts a managed `system` shell. Live output follows the same rule: the newest terminal attachment receives it, and releasing an earlier attachment after it has been replaced does not interrupt output to the newer attachment.

## How paths are shown: `$root`

The app shortens project paths to `$root` in the places it shows them, listed below. Not every path is shortened. A [Markdown preview](/user-documentation/tab-types/markdown-preview) shows the file's full path in its metadata header, the window titlebar shows the full path, and a few messages about files on another host name the full path. The
root is the directory you launched Janissary from — the project the session is working in — so a
second window started somewhere else has its own root and its own `$root`:

```
$root/                  = /Users/name/dev/project
$root/src/cli.ts        = /Users/name/dev/project/src/cli.ts
$root/workspace/emrah   = a workspaced tab's clone, inside the project
```

The hidden `.janissary` state directory folds into the root, so a workspaced clone appears as
`$root/workspace/emrah` even though its full path includes `.janissary`. The most specific matching
prefix wins. The root directory itself appears as `$root/`. Paths elsewhere under your home
directory shorten to `~`.

[Git-synced files](/user-documentation/in-depth/editor-git-sync) are edited in one shared clone at
`$root/workspace/git-sync`, which gets its own shorter name: `$git-sync`. It wins over `$root`, so a
synced file's editor tab shows its location as `$git-sync/product/backlog/issues.md`, and the clone
itself appears as `$git-sync/`. Only the clone named exactly `git-sync` gets this name. A sibling
folder such as `git-sync-old` keeps the ordinary `$root/workspace/git-sync-old` form.
`$git-sync` is display-only; you can't type it as a path.

A [workspaced](/user-documentation/advanced-agents/workspaced-agent) tab's metadata row shortens
one step further: the clone reads as `$workspace/<name>` (its own directory name, e.g.
`$workspace/salih`), and anything inside it as `$workspace/<name>/<rest>` — on remote hosts too,
where the raw clone path has no meaning to the local root shortcut. A harness tab's row is the
exception: it prints no workspace symbol, naming its clone on the 📦 flag's tooltip
(`Workspace: <name>`) instead, with only the part below the workspace shown as working-directory
text. The same form is used by the
[notifications](/user-documentation/tab-types/notifications) feed, where an
[agent](/user-documentation/advanced-agents/workspaced-agent) or shell launch announces its
clone as `Agent "emrah" ready. ($workspace/emrah)`. Paths you type keep the forms above. A remote tab
whose channel still knows its workspace shows `$workspace/<name>` just like a local one. The metadata
row drops `$workspace` and uses the ordinary shortening only where the app no longer knows the
clone's directory, either because the directory is gone or because a remote channel no longer knows
its workspace. A path inside your local project reads
as `$root/...`, a path under your home directory reads as `~/...`, and any other path, which
includes most paths on another host, appears in full.

The shortcut appears in the working directory beside a command prompt, the connections panel, an
editor tab's metadata header, a file navigator's root, the application's own status messages that
name a path, and the launch lines the notifications feed posts.
A launch's refusal lines name the workspace the same way — a folder a launch's leftovers and
refusals name *is* the workspace of that name, so `$workspace/<name>` is exact rather than a
shortening. One line is the exception: a directory a remote host was asked to use as its project root
and could not — a missing path, a folder with no `origin`, an occupied home-directory target — keeps
its absolute path, since `$root` would misname it and it is the one thing on the line you can go and
fix. See [Remote agents](/user-documentation/advanced-agents/remote-agents#when-the-name-is-already-in-use).
The display abbreviations leave underlying absolute paths unchanged, and the raw output of your shell commands is never rewritten.

Shells and harnesses also receive `$root` as the project directory, `$workspace` as the directory containing its workspace clones, and `$janissary` as the running Janissary installation. In a shell command, `"$workspace/emrah"` expands to that clone's full path, including the hidden state directory. On a remote host these variables name directories on that host. The variables remain available when workspace isolation is off, and the standard Codex configuration preserves them for commands the harness runs.

Janissary sets these values on every process it starts, replacing any values inherited from another session. Before a project is initialized, your current working directory supplies the root. The dedicated test browser does not receive these variables. Setting these variables does not change which files a process can access.

You can also type `$root` or `~` at the start of a path passed to `open`, `edit`, or `files`:

```
open $root/src/cli.ts
edit ~/notes.txt
files $root
```

Only a path prefix is expanded. `$root` counts as a prefix when it is the whole path or is followed by
`/`, and `~` works the same way, so `$rootfiles` and `~name` stay literal, and so does a `$root` or `~` in
the middle of a path. In a remote tab, `files $root` means that tab's remote workspace and `~` means your
home directory on that host. If the app doesn't know that home directory yet, a `~` path is refused as
outside the remote workspace. The window titlebar reads `Janissary (<version>): <full absolute path>`.
The version and full path tell you which project window this is among several you have open, and which
version of the app it is running. That is why the titlebar names the root directory outright instead
of shortening it.

## Shell output and ACP replies

Shell commands keep their output in the terminal’s scrollback. Application replies appear there as rendered Markdown. An `ask` line is printed as soon as you send it. Its answer arrives after the prompt settles as one rendered Markdown reply, beneath the `Thinking` marker on the next line when nothing else was printed in between, or at the current bottom under a fresh copy of the line when something was. It does not stream in a panel. Paths in supported rendered replies open an editor at the referenced line. See [Query ACP from a shell](/user-documentation/advanced-agents/acp-agent).

Each running command or streaming reply writes its output only to the entry it started. When two runs overlap on the same tab, the one that finishes second leaves the first entry's output alone. An interleaved command keeps its own output and finishes on its own entry.

While you stay at the bottom, the transcript follows incoming output and keeps the latest lines in view, even through a long stream. Scrolling away pauses following. It resumes when you scroll to within 40 pixels of the bottom. Press `Escape` to jump to the bottom and resume following.

## Agent tool steps fold up

ACP thinking and tool steps appear in the session's connection tab, not in the shell. There, thought and tool entries start collapsed. Click an entry's label to open or close it. A tool step whose text is JSON reads as indented JSON. The connection tab follows new output while you stay near the bottom. Harness session transcripts remain available from the harness metadata button.
