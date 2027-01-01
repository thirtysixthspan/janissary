# Tabs

Multiple workspace tabs, each with independent state. A zsh shell tab named `janus` is open at startup; shell and harness tabs are created on demand.

### Default tab

Every launch opens a zsh shell tab (see [[shell-tab]]) labelled `janus`, with dot color `#5b9cff`, in the project directory, then attempts one hidden system shell. The `janus` shell is opened and validated before any window can connect, so the strip is never empty. When the live `janus` shell cannot be opened — including a missing or invalid shell payload or dead/mismatched PTY — the launch stops with the failed-to-start banner `<name> <version> — failed to start: could not open the launch shell: <reason>` (see [[cli]]). A system-shell failure is nonfatal and posts a startup-failure notification. Parked remote shells are still restored around their existing remote PTYs, with their last reported cwd and without reopening a navigator.

Startup notifications do not change tab focus: `janus` remains visible and active while the managed `system` shell remains hidden.
Commands submitted in `janus` keep their output there even when a startup notification adds another tab ahead of it.

### Shell tab creation

`shell [name] [in group <name|id>]` opens a shell through the bundled shell plugin. An unnamed shell draws a free name from the shared pool; a named shell applies the common launch-name checks. Without a group clause it joins the issuing tab's group. A group clause selects an existing group by case-insensitive name or numeric ID; an unknown name creates a group with the next available ID, and an unknown positive ID creates that ID with the generated name `group-<id>`. A typed launch takes focus. Typed launches normally create a fresh workspace, while metadata-row shell buttons join the source workspace. See [[shell-tab]] and [[agents]].

### Tab dot colors

Each tab has a colored dot drawn from a 15-color palette, cycling as tabs are added. The launch shell uses the first palette color. A new tab's dot color is chosen to be perceptually distinct from the colors already on screen (`distinctColor` in `src/tab.ts`), rather than strictly cycling, so adjacent tabs stay easy to tell apart.

`tab color <tab> <#rrggbb>` sets a named tab's dot to the exact six-digit hexadecimal value as typed, including letter casing. It changes no other tab's dot and never changes the fixed group-band color. A monitor reporting tab's dot can be changed too.

### Tab grouping

An all-digit group selector denotes a positive safe integer ID. Leading zeros are allowed, so `004` selects group 4. Zero and values above 9007199254740991 are invalid. Other nonempty selectors match group names without regard to case. When several tabs match, the first in tab order supplies the group name, ID and color. The `agent` command requires an existing group. See [[agent-command]].

Every tab belongs to a **group**, identified by a name, a positive numeric ID, and a fixed bar color. The default group is named `launch` and has ID 1. Existing groups keep their names and IDs while any member tab remains open; groups named only by a numeric ID use the generated name `group-<id>`. A group renders as a colored top border spanning each member tab's full width, drawn at full strength on every tab in the group — active or inactive, never faded — so related tabs read as a connected band in the strip.

- **Root group.** The launch shell is the `launch` group (ID 1), and its group color is its own dot color.
- **Inheritance.** A shell created with `shell` / `shell <name>` joins the group of the tab it was created from (the active tab), inheriting that group's number and bar color. Because creation is transitive, a chain of shells spawned from one another all share a single group.
- **Explicit placement.** `shell` and `harness` launches accept `in group <name|id>`. Names compare without regard to case. An unknown name creates a group with the next available ID; an unknown positive ID creates that ID and gives it the generated name `group-<id>`. Its bar color is the first launched tab's dot color.
- **Command placement.** `tab group <tab> <id|name>` moves a named tab to an existing or newly-created group. A multiword group name is one quoted selector token. New names receive the next free ID; an unknown positive ID gets the generated `group-<id>` name. The tab is inserted after the destination group's last member, keeps its pane and dock placement, and retains its dot; a group that loses its last member disappears. Monitor reporting tabs cannot be grouped. `tab move <tab> <position>` reorders a tab among the center tabs in its group and pane, using a 1-based place; positions past the end place it last. For a nested child, `tab move <child> <position>` uses that same 1-based syntax within the child's direct sibling list: a position beyond the list moves the child last, and the root's main-strip position does not change. A hidden tab uses those same center mates even while docked. A visible docked tab moves among all same-side docked records regardless of group, including hidden records that have no visible sidebar entry. Reporting tabs move among other reporting tabs. A docked move changes the tab's full-array position, which it keeps when undocked.
- **Fixed color.** A group's bar color is set when the group is first created (the color of its first member) and stored per tab, so it never shifts when tabs are reordered or a member is closed.
- **Contiguity.** A new tab is inserted directly after the last tab of its group (`insertTabInGroup` in `src/tab/utils.ts`) so a center group stays a single connected run in the strip. Reordering with `Ctrl+←` / `Ctrl+→` or by dragging a center label may only move a tab **within the same group** (`canMoveTab`). A visible docked tab's `tab move` order is independent of group; because undocking preserves its full-array position, it can return outside its group's center run. A tab can be temporarily absent from the strip while docked into a sidebar; see `sidebars.md`.

A delegated harness tab nests under its immediate launching harness when that harness is its verified live caller on a background delegated launch. The harness, its direct children, and their descendants form one hierarchy with a single root. A new child appends to its parent's direct sibling list, and moving or closing a branch preserves the relative order of the surviving siblings. Each hierarchy occupies one main-strip slot labelled by its root, except once a nested member has been displayed in that slot the slot stays labelled by that member, including while another tab is active, until the root itself is selected. While it labels the slot, the member also supplies the slot's dot color, busy blink (its own or a nested descendant's, see [Busy indicator](#busy-indicator)), and group-colored border, so the slot matches the member's dot-colored left body border; selecting the root again restores the root's own colors. Displaying a nested member changes the body shown in that slot's pane to that member, and selecting another descendant replaces the remembered member. Selecting the hierarchy's main-strip slot while another tab is active displays the member it remembers, and selecting the active slot keeps the member it currently labels displayed. The root itself opens by double-clicking that slot's label, through the nested strip's parent entry, through the tab navigator, or by a command or cycling, which opens the root's own body and resets the slot to the root. A remembered descendant that is closed or no longer belongs to the hierarchy or pane falls back to the root. The slot's close control closes the member it currently labels: the remembered or displayed nested member's branch while one is named, and the whole hierarchy while the root itself is labelled. See [[harness]] for delegated-launch parentage and [[remote-server]] for projected remote children.

Double-clicking an inactive slot that remembers a child selects that child without opening the rename field. Double-clicking the active child's label opens the root. Dragging the slot reorders the root or moves the whole branch to the other pane.

### Window focus dimming

While the janus window itself lacks OS-level focus — the user has switched to another application, or (in a browser) another browser tab — every tab's colored group-color border dims slightly, uniformly across the whole strip. It returns to full strength as soon as the window regains focus. This is independent of, and does not affect, which in-app tab is active or the group-color border's full-strength/never-faded rule described under Tab grouping.

### Active tab highlight

The active tab shows full-intensity foreground text on the content background color; inactive tabs show muted text on the bar background. These foreground/background colors — like all other state indicator colors in the strip and transcript — come from the active application theme (see `application-themes.md`); tab dot colors and group bar colors do not, staying per-tab in every theme.

### Split tab strips

The central action area may show two tab strips and bodies side by side. Eligible action tabs have a
**Split** button grouped with the other action buttons at the right edge of their metadata header. Pressing it moves that tab to the other pane; the first split moves
the current tab right and leaves the most recently focused eligible tab on the left. Each pane keeps
one selected tab, while exactly one of those two selected tabs has keyboard focus. Pressing anywhere
in the other pane focuses its selected tab before the interaction continues. The focused pane's selected tab keeps its tab-colored left body border; the visible tab in the other pane uses the application theme's muted neutral border, making keyboard focus clear without dimming the pane's content.

Either visible editor can offer Split, including the editor in the pane without keyboard focus. Editor, harness, and plugin tabs that are out of view keep their text, terminal, or playback state but cannot receive focus or act on their Split controls.

Each visible shell tab keeps its command line, including the shell tab in the pane without keyboard focus. The unfocused command line does not take focus when it mounts; interacting with it first focuses its pane through the normal pane-focus handoff, after which command submission targets that tab. A shell tab's metadata row shows the same working directory, flags, status buttons, file navigator, new-shell and Split actions in either pane regardless of which pane has keyboard focus. Focused-only overlays such as pickers and dialogs remain attached only to the pane with keyboard focus.

Tab selection, creation, and reordering are pane-aware. A tab created from an action tab inherits
that tab's pane. Dragging within a strip and `Ctrl+←` / `Ctrl+→` reorder only among tabs in the
focused pane. Releasing a dragged tab over the other center strip moves it into that pane through
the same selection and collapse transition as the tab's Split button. The moved tab keeps its
global order, so the exact destination tab under the pointer does not choose a new position.
Shift+Left, Shift+Right, `next`, and `Cmd+Shift+[` / `Cmd+Shift+]` cycling visit each main-strip root slot once and show that root's body. The tab navigator is not bound to the strip slots: it can select a nested descendant directly (see [[tab-navigator]]).
Moving the last tab out of either pane collapses the split and clears pane placement from the
remaining tabs. Closing or docking a pane's selected tab chooses the most recently focused eligible
replacement in that pane, and also collapses when no replacement remains.

The divider starts at an even split, can be dragged horizontally, and is limited to 15–85% of the
central width. `layout split <percent>` can set an existing split from 1–99%, but does not create
one. Its current percentage is reported to the server alongside the sidebar and reporting-area
sizes, but resets on reload. Reporting tabs remain in their
full-width lower section and cannot be moved into a split pane. Notifications likewise have no
Split control.

`tab pane <tab> left|right` moves a named eligible tab to that pane, opening a split when needed;
`tab split <tab>` moves it to the other pane. Neither changes focus when the target is not active.
When the target is active, it stays active in the destination pane and the pane it leaves restores
its previous selection. When a non-active tab leaves the active pane, it becomes visible in the
other pane. When it moves into the active pane, the focused tab remains shown and the other pane
keeps its selection, or selects its most recently focused remaining tab if the moved tab was visible
there. Moving the last tab out of a pane collapses the split. A tab that becomes the visible
secondary selection has its unread badge cleared. Hidden, docked, notification, and reporting tabs
cannot be moved into panes; an unsplit strip whose eligible tabs belong to only one hierarchy cannot open a split.

Every route that moves a tab to the other pane — the Split button, a drag across the divider, and
`tab pane` / `tab split` — chooses the tab left visible in the vacated pane by the same rule: that
pane's visible selection when it is still eligible there, otherwise the most recently focused
eligible tab in the pane, otherwise its first eligible tab. A notification tab is never chosen as
the visible selection. The same starting layout therefore leaves the same tab selected whichever
route performed the move.

When any member of a hierarchy is the target of a group, pane, Split-button, or cross-pane drag placement, the root and its descendants move together as one branch, subject to placement eligibility for that route. The branch member that was displayed is still shown in the destination pane. A named `tab pane` or `tab split` consolidation into the focused pane that already displays another tab leaves that focused tab displayed instead. A Split-button or cross-pane drag move instead makes a displayed branch member the active tab of the destination pane, even when that member was the secondary pane's tab. The vacated pane follows the selection and split-collapse rules above.

### Busy indicator

While a tab is busy — running a shell command, an ACP turn, or any other in-flight work (the `busy` flag on the tab) — its colored dot **blinks**, toggling fully on and off (600ms each), so an at-a-glance scan of the strip shows which tabs are working even when they are not focused. The blink applies to every tab regardless of focus; when operations overlap, the dot stays busy until they have all finished, then returns to a steady fill in the tab's dot color.

A nested harness's work also shows on its ancestors. In the main strip and the nested harness strip, a tab's dot blinks while any nested descendant of it is busy, even when the tab itself is idle, and returns to a steady fill once neither it nor any descendant is busy. A busy grandchild lights both its parent and its grandparent. A busy tab never lights its siblings, unrelated tabs, or a slot labelled by one of its descendants. Only descendants shown in the center strip count: a hidden or docked descendant lights no ancestor. The roll-up applies only to the dot; the unread badge, the tab navigator, and the sidebar still show each tab's own state.

### Unread badge

When an **inactive** tab receives new content — ACP output, a shell command finishing, or a browser/connection command completing — an **unread badge** (a flag icon) appears on that tab in the tab strip, rendered as a sibling of the tab name so it does not inherit the busy-dot blink. The badge stays until the tab is focused *and dwelt on* (see **Clearing**), then clears. The active tab never shows the badge.

**Marking.** Content delivery marks a tab unread only when the target tab is neither the focused tab nor the visible selection in the other split pane, and is not docked into a sidebar. In-progress shell output does not mark — the busy dot already conveys that state; the badge signals completed new output. A tab still waiting on an ACP query that has not resolved with a response does not mark either, no matter how much ACP output or tool-step content streams into it: the busy dot says it is working, and the badge is reserved for a response that has actually arrived. Once the query settles, its response marks the tab as usual. A pending question is the exception to that suppression: when an agent asks the human a question, its tab is badged as soon as the question is registered, while the ACP query is still open waiting for the answer, so the tab that needs attention can be found while the agent is stalled. The ordinary visibility rules still apply — the active tab, the other pane's visible selection, and docked tabs are never badged, and the dwell clears the badge once the tab is visited. A command's new entry is content, though: a command that starts in an inactive tab — a scheduled command, or one delivered by another tab’s `send` — marks it when its entry appears, the same for a shell command as for a browser or connection command, and marks it again when it finishes.

**Docked tabs never badge.** A tab docked into a sidebar (see `sidebars.md`) is permanently visible chrome and can never become the active tab, so it is never eligible for the unread badge either — new content delivered to a docked tab (for example the notifications tab) never sets `hasUnread`. Docking does not clear a badge either: a tab that was badged and then docked keeps it, since a docked tab is on screen but was never selected, so no dwell is coming to take the badge off.

**Clearing.** Focusing a tab does not clear its badge outright; it starts a **dwell**, and the badge comes off once that tab has been the active one for three continuous seconds. The five activation paths all dwell rather than clear: clicking a tab, `next`, Shift+←/→, any other route through `setActiveTab`, a reorder that leaves a different tab active, and a tab undocked back to the center strip. A close dwells the tab that becomes active in its place. `open` and the other activation paths dwell the tab they select too, in a strip with or without a split — the two routes to the same state behave alike, so a badge cannot depend on how the user navigated to reach it. Whatever the route, the dwell runs on the tab the user actually ends up on: selecting a monitor tab on a split strip hands the active slot to a left-pane tab, and that tab dwells; dragging a docked or monitor tab to a new position leaves the active tab active, so the active tab keeps its dwell and the dragged tab keeps its badge. Switching tabs restarts the clock rather than leaving the earlier tab's dwell to finish, so a glance at one tab and a move on to another is never mistaken for having read either. What the dwell buys is the distinction between a tab you went to and a tab you went *past*: a badge raised on a hidden tab survives a one-second look, which is exactly the case an immediate clear threw away.

Two clears are **not** dwelled, because neither is the user visiting the tab. A tab left showing in the other split pane clears immediately — it is on screen, which is the same judgement that stops it being badged in the first place, and it could never complete a dwell of its own since it is not the active tab. And a harness tab's badge clears the moment its harness goes back to work, since for a harness the badge means it is waiting (see [[harness]]).

**The active tab never shows the badge.** This is a rule about what is drawn, not about what is stored: a tab that is active and still badged renders no flag, so selecting a tab does not make a flag appear on it for the three seconds before the dwell finishes. The badge on the active tab is real state, and the strip simply does not show it.

**Persistence.** `hasUnread` is in-memory only (same policy as `scrollOffset`).

### Tab switching with arrow keys

Shift+Left, Shift+Right, and `Cmd+Shift+[` / `Cmd+Shift+]` cycle through the main-strip root slots. Each hierarchy occupies one slot, so cycling steps from the displayed tab's root to the neighbouring root, shows that root's body, and wraps at either end. From a nested descendant, the neighbouring slot is the one next to its root. (Unmodified Left/Right move the input cursor; Ctrl+Left/Right reorder the current tab within its group, except for the scoped nested-strip keys in [[keyboard-navigation]].)

### `next` command

The `next` command programmatically switches to the next main-strip root slot and shows that root's body, stepping from the displayed tab's root.

### Keyboard focus on tab press

Pressing a tab's label immediately moves keyboard input focus to that tab's command bar, on mouse-down (before the click is released), so it fires reliably even when the app window itself was unfocused and is being brought forward by the same press. If the pressed tab is a harness or shell PTY tab, focus subsequently moves to that tab's terminal instead, once the tab becomes active.

Releasing the mouse (mouse-up) anywhere in the body of a shell tab also moves focus to that tab's command bar — unless the mouse gesture produced a text selection in the transcript (a click-and-drag), in which case focus is left alone so the selection survives; the selected text is instead copied to the clipboard (see History → Click to execute).

### Dragging tabs to reorder

If a tab strip disappears while the mouse button is down, the drag ends immediately. This applies to the main and nested strips, both before and after the movement threshold. Later movement and release send no reorder or pane move.

Dragging a tab label reorders it within its strip. In a split center area, releasing it over the other pane's strip moves the tab to that pane instead. Sidebar and reporting strips do not accept center tabs. Once the pointer moves past a small threshold, the dragged tab follows the pointer and neighboring tabs shift live to preview the resulting order. The within-strip destination is clamped to the dragged tab's own group, so dragging beyond a group edge leaves the preview pinned at that edge.

Releasing the mouse elsewhere commits the previewed order even when the pointer is outside the source strip. Pressing Escape cancels instead, restores the original order, and sends no reorder or pane move. A press that stays below the movement threshold remains an ordinary click, so selecting and double-clicking to rename keep their existing behavior. After a committed drag, the dragged tab remains focused.

A drag ends the same way, without reordering, if the strip changes while it is in flight — a tab arriving or being closed by something other than the drag, such as a `shell` or `harness` launch, a schedule firing, or a monitor's reporting tab appearing. The preview unwinds, the tabs sit where they were, and the release sends neither a reorder nor a pane move. The gesture is not resumed against the new strip; the user starts it again.

In the nested harness strip on a harness tab, dragging a sibling moves that sibling only among its live siblings within the sibling run, and dragging a child moves that direct child only among its live siblings within the child run. A sibling entry has no close control. Each child entry has a close control that closes that child's branch without opening it; the parent entry has no close control. The parent stays first and is never a drag source or a drag destination. Once a drag has started in either run, Escape cancels it and sends no change, and a drop against a stale sibling list leaves the order as it was. Releasing the mouse outside the strip commits the previewed slot in the drag's own run, as releasing elsewhere does in the main strip. A press that stays below the drag threshold is not a reorder: it opens the destination sibling or child once. The mouse click that ends such a drag is still suppressed so the drag does not also open the entry, but a later keyboard or assistive activation of a sibling or child open button opens that entry on that activation, even when the drag was released outside the strip.

### Metadata row

Shell and harness tabs each show a small metadata row above their
body: the tab's current working directory (abbreviated the same way as other tab header locations),
followed by an icon for each of the tab's currently-active flags. A flag with no active state
contributes no icon — there is no "disabled" indicator — and the row always renders, even when a
tab has zero active flags, showing at least the working directory. The one case with no
working-directory text is a workspaced harness tab at its workspace root, whose workspace is
named on its workspaced flag instead (below), so its row shows no working-directory text.

A shell tab's working directory is shown with the workspace symbol instead of the clone's
physical location: the workspace dir itself reads as `$workspace/<name>` (its clone name after the
symbol, e.g. `$workspace/salih`), and anything the tab `cd`s into inside it as
`$workspace/<name>/<rest>`. This applies to a remote shell tab's clone exactly as to a local one —
the remote clone's own path is unusable shorthand for the local `$root` abbreviation, and naming
the clone keeps a strip of parallel workspaced tabs distinguishable. The symbol changes only
what the metadata row shows; the working
directory value itself keeps its ordinary abbreviated form everywhere else (transcript prompt lines,
search command defaults, file drag-and-drop resolution).

A harness tab does not print its workspace in the bar. Hovering its workspaced (box) flag reads
`Workspace: <name>` — for example `Workspace: opencode` — naming the clone the same way, and at
the workspace root no working-directory text appears in its place; below the root, only the part
below the workspace is shown. This applies to a remote harness tab's clone exactly as to a local
one, including a projected delegated child, whose own workspace is named on its flag rather than
the caller's. A harness tab whose working directory is not inside its workspace, or whose
workspace is not yet known, shows its ordinary working directory as before, and its workspaced
flag reads "Workspaced".

A remote harness (see `remote-server.md`) shows one extra element: a host chip at the
**left** of the row, ahead of the working directory, so the row reads "where, then what path there".
The chip shows the saved name the host was launched under when it was launched from a saved host,
in place of the bare host, and carries the full destination in its tooltip
("Remote: admin@devbox:/srv/proj") either way; the name belongs to the launch, so editing or
removing the saved host later does not rename the row, and a tab launched with a literal
destination keeps the bare host even when a saved host points at the same place. The working
directory beside it is the remote workspace path. It
uses the same chip styling as the model and effort chips. On a remote harness tab, the connection
plug appears in the flag group after the working directory; on a remote shell tab, it leads the row
ahead of the host chip. A standalone remote shell shows its host the same way, as ordinary text
styled like the working directory, with the connection plug in the flag group. A tab with no remote host renders the
row exactly as before. Remote shell metadata follows its working directory.

Text content in metadata rows and headers throughout the application is selectable with the mouse,
including paths, names, sizes, branches, addresses, and monitor details. Native
selection is preserved so the selected text can be copied.

The tab strip's own labels are not selectable with the mouse — clicking and dragging across a
tab's name behaves like clicking any other UI control rather than highlighting text.

Today there are eight possible flags: **workspaced** (a box icon), shown when the tab has its own isolated
git clone (including a remote tab, whose clone lives on the other host), **auto-permitting** (a bolt icon), shown when harness auto-approval is enabled (harness tabs
only — see Auto-approve permissions in `harness.md`), **auto-resuming** (a stopwatch icon of its own), shown when
auto-resume is enabled on a harness tab (see Auto-resume after a usage limit in `harness.md`), **keep-alive** (a
heart-with-a-pulse icon), shown for a harness tab launched with keep-alive (see Keep-alive in `harness.md`),
**E2E browser** (a globe icon), shown for a tab
launched with the e2e browser, which is every harness tab not launched with `--no-browser` (harness
tabs only — see End-to-end browser in `harness.md`), **MCP server** (a server icon), shown for a harness
tab launched with MCP config (harness tabs only), **Memory** (a brain icon), shown for a harness tab
launched with memory and lit for a ready local store or a harness with no retained local id, and
**recording** (a film icon), shown on every tab kind whose session is recorded — harness, ssh, and
shell tabs, and no others (see `harness-recording.md` § The recording flag). A fresh local store
shows no lit Memory flag until its readiness is published.
They appear in that order, with the recording icon **first**, so the keep-alive icon sits to the right of the
auto-resume icon, the browser icon to the right of the keep-alive icon, the MCP icon to the right of the browser, and the memory icon to the right of the MCP icon. Hovering a flag's
icon shows a tooltip naming it ("Workspaced", "Auto-permitting", "Auto-resume" or "Auto-resuming",
"Keep-alive: every <minutes> min" with its plain-state reasons and limit as below, "E2E browser", "MCP server" or "MCP server in use", "Memory", "recording" or "not recording"). Two
tooltips carry a value: the harness workspaced flag's — when the harness tab's
workspace is named, it reads `Workspace: <name>`; a shell tab's workspaced flag, and a harness
tab whose workspace is not named, read "Workspaced" — and the keep-alive flag's, whose interval and
limit are described below. More flags of the
same kind are expected in the future. The workspaced flag is drawn in the same green as the
browser-in-use flag. While a tab's workspace is still being provisioned, a transient provisioning
indicator takes the workspaced flag's place, and the workspaced flag replaces it once provisioning
ends (see Provisioning indicator below).

The recording flag is the only flag in the row that is also a control, and the only one drawn before
the others. It is plain and inert until the tab's session has produced output — which for a `-w` tab
means while its workspace is still cloning — and green and pressable from that moment on, opening the
tab's recording in an asciicast player tab. It stays green and pressable after the session has ended,
because the file is on disk and only the recorder stopped. A tab opened while `"logEnabled": false`
is set never records, so its flag is the same plain, inert film icon with the tooltip "not recording"
for the tab's whole life and never turns green (see `harness-recording.md` § The recording flag).

The auto-permitting flag has two looks too. Until auto-approval has cleared a permission prompt in
the tab, it is the plain bolt with the "Auto-permitting" tooltip. Once it approves its first prompt,
the bolt turns the same green and its tooltip reads "Auto-approval". It stays green for the rest of
the tab's life, for a local tab and a remote one alike. A stand-down on a prompt auto-approval could
not clear does not light it.

The auto-resume flag draws a glyph of its own rather than the bolt, because auto-approve and
auto-resume can both be shown on one tab and two identical icons with different tooltips read as one
flag seen twice. It has three looks. A tab merely armed for it reads
"Auto-resume" in plain ink; while a scheduled resume is waiting on a usage limit it turns green and
reads "Auto-resuming"; once the resume has been typed into the harness it goes back to plain
"Auto-resume".

The keep-alive flag draws its heart-with-a-pulse glyph right after the auto-resume flag, and has
three looks: plain while `waiting` — before the countdown starts at the first real turn's end, or
earlier at a permission prompt or usage limit after a counted submission while the harness is not
working — green while `active` — counting down or being answered — and plain again while `paused` or
once `ended` when the limit passes. Its tooltip carries the launch's own interval and, when the launch
has one, its limit, in whole minutes:
`Keep-alive: every 50 min, limit 240 min` while active, and while plain `Keep-alive (waiting for
first turn): every 50 min, limit 240 min`, `Keep-alive (paused): every 50 min, limit 240 min`, or
`Keep-alive (limit reached): every 50 min, limit 240 min`, each without the limit clause on a launch
with no limit. A keep-alive flag handed no field to compose that tooltip from reads plain
"Keep-alive".

The browser flag has two looks. Before any browser has been started behind a `-b` tab's endpoint, it
is the plain globe with the "E2E browser" tooltip: it reports the tab's launch, and it is lit from the
moment the tab opens. Once a browser comes up and is listening, the globe turns green and its tooltip
reads "E2E browser in use". It stays green while that browser runs, for a local tab and for a remote
one alike. When a browser is reported gone, the flag returns to the plain globe with the "E2E
browser" tooltip on the same update that reports it gone: the tab is still a `-b` tab, and the
notification, not the flag, records the death. A later connect that starts a fresh browser behind
the same endpoint turns it green again, because a browser is in use again; the notification line
keeps the earlier death on record.

A remote tab rebuilt by attaching from a new local session learns of a browser only when one starts,
so a browser already running on the far side before that attach leaves the flag plain until the next
start.

The MCP flag has two looks. A harness tab launched with MCP config shows the plain server with the
"MCP server" tooltip from the moment it opens. Once the harness first asks a question, the icon
turns green and its tooltip reads "MCP server in use"; it stays green for the rest of the tab's life,
for a local tab and a remote one alike. A remote reconnect does not change either state — the
connection plug reports the reconnect, and the flag keeps reporting the launch and first use. A tab
not launched with MCP config shows no MCP flag at all.

A harness tab launched with memory shows the Memory flag right after the MCP flag. The server
projects `memory` when the local store is ready, and also from the moment a harness with no retained
local id opens; it projects `memoryAbsent` while a local store's file has not been created or has gone
away. The store id is never on the wire, and no memory action changes the MCP flag. A tab not launched
with memory shows no memory flag at all.

For a local harness whose flag is `memory` and whose store is still retained, the icon is a native
button named and tooltipped "Open memory store", drawn with the green brain treatment. A harness
resumed without a retained store keeps the lit picture with no button and no tab stop. Like the recording flag, it sits flat in the
metadata row with no border or background of its own and shows a pointer cursor; it has no hover
color change, so the green keeps reporting a ready store. A single pointer click only focuses it. A pointer
double-click, Enter, Space, or an assistive activation each opens that harness's own store once. The
request carries only the harness label and opens or focuses the SQL tab through the existing path,
with no local modal or error surface; a failed open reaches Notifications with the server's existing
error text. When the flag is `memoryAbsent` the row shows a muted, inert Memory icon named and
tooltipped "Memory store has not been created yet." with no tab stop. When the flag is
`memoryDisconnected` the row shows a muted, inert icon named and tooltipped "Connect to the harness to
open its memory store." with no tab stop; the server projects it for a remote harness whose channel
is detached or lost.

A remote harness launch shows the flag from the moment the tab opens under the same conditions as a local launch, so it is absent after `--no-memory`, `--no-mcp`, `--offline`, or a launch made while the local server is not running. On a remote tab the flag reports the far host's own state: `memoryDisconnected` while the channel is detached or lost, `memoryAbsent` while a live harness has no store, and the same green native `Open memory store` button once a store exists. A far-side memory action publishes readiness while the harness is attached, and reattaching restores it from the far host's live process list; the SQL tab opened from the button closes on detach and a fresh one opens after reattach. A resumed harness, which carries no retained local store id, keeps the plain lit Memory picture.

A remote harness tab rebuilt by attaching from the Sessions tab reports the far harness's own
launch: it shows the MCP flag when that harness was launched with MCP config and no flag when it was
launched with `--no-mcp`, with `--offline`, or while the local server was down, whatever the local
MCP server's state at attach time. The
flag starts plain after the attach, even if the harness had already called the server, and turns
green on its next question. The rebuilt tab shows the Memory flag when the far harness was launched
with memory and no Memory flag otherwise.

Harness and shell tabs also show a file-navigator button (a folder icon) in an action group at
the right edge of the metadata row. Its tooltip is "Open file navigator in this workspace" when the
tab is workspaced and "Open file navigator here" otherwise. Every other metadata button joins that
same right-aligned group regardless of which optional buttons are present. Clicking the file-navigator button opens a file navigator rooted at that
tab's own working directory. See "Opening from a
tab's metadata row" in `file-navigator-tab.md` for how it opens or retargets the navigator.

Beside the file-navigator button, harness tabs show a new-shell button. Its tooltip is "New shell in this workspace" for a workspace and "New shell here" otherwise. It opens an auto-named shell in the source directory, group, and workspace through the shell plugin's guarded sibling hook. A remote source reuses its SSH channel; while its workspace is provisioning the button is disabled with "Waiting for the workspace". Conversation tabs have the same shell action rooted at their private workspace. Shell tabs retain their sibling-shell button.

The new-shell button is drawn like the rest of that action group: a flat icon in the row's muted colour, brightening on hover. While it is disabled it is dimmed, so an unavailable button is not mistaken for a live one. The same holds for the button an ssh tab shows, since an ssh tab is a harness tab.

Beside the new-shell button, harness and shell tabs with a workspace show a diff button, tooltip "Show
diff in the workspace". It is a flat, muted icon that brightens on hover and dims when disabled. It
opens the diff tab on that tab's own workspace, through the same guarded sibling hook the new-shell
button uses, and is disabled while the workspace is still provisioning. A remote tab shows none: its
workspace lives on the far side, where this application has no git to read.
See [[diff-tab]] for what the tab shows and does. When the shown tab is a nested delegated child projected from a remote host, the file-navigator, new-shell, and diff buttons act on the child's own workspace clone rather than its caller's — the navigator opens at the child's clone, the new shell starts there in the child's workspace, and the diff tab reads the child's changes — falling back to the caller's workspace until the child's clone directory is known.

Harness tabs show a clipboard-icon button, tooltip "Open transcript", but clicking it opens
the harness's **session transcript** file instead (the same file `harness transcript` opens — see
[[harness]] § Session transcript), since a harness tab has no command-bar transcript of its own. The
button is a no-op when the harness has no session transcript available yet. When the shown tab is a
nested delegated child projected from a remote host, the button opens the child's own session
transcript, fed by the child's session record on the far host — never the caller's. Shell tabs show the same
button once the shell's text transcript file has opened, and it opens that file in an editor tab (see
[[shell-tab]] § Text transcript).

### Provisioning indicator

While a tab's workspace is still being provisioned, its metadata row shows a **provisioning**
indicator: a spinning arrows icon placed first among the flags, right after the working directory,
with the tooltip "Provisioning workspace". It stands in for the workspaced flag, which is hidden
while provisioning lasts and takes the spinner's place once it ends. It covers harness tabs, local and remote alike —
a local `shell --workspace` or `harness -w` tab while its clone is in flight, and a remote shell or
harness tab until the far host reports its workspace ready. The icon keeps spinning for as long as
provisioning lasts, then stops and disappears on the same update that makes the tab ready. A tab that
joined a local workspace while it was still being cloned shows the indicator too, and it stops when
the clone lands even if the tab that started the clone has since closed. A local
clone that fails, or a harness tab that shows a provisioning error, drops the indicator at once and
shows the workspaced flag in its place, while the error stays on screen until the tab closes. A remote shell tab whose launch fails keeps
the indicator until the tab closes, since the channel never reports a workspace. Attaching a detached
remote session clones nothing, but the tab shows the same indicator until the host accepts the
attach — the state the row's connection plug reports as "Provisioning". Tabs with no workspace to
provision or attach to never show it.

### Per-tab state isolation

Each tab carries its own transcript log, command history (including navigation index), and scroll offset. Switching tabs preserves each tab's state.

A command typed into a tab's command bar but not yet executed belongs to that tab in the same way. Focusing another tab — a shell tab, a view tab, or a tab in the other split pane — and later returning shows that text again, ready to edit or execute; the tab focused in between shows its own unexecuted text, or an empty bar when it has none. Executing the command clears it, so the tab is left with an empty bar. Unexecuted text is held in the browser only: it does not survive a page reload, and is discarded when its tab closes.

### Tab label length

A tab name longer than its display limit is shortened with a trailing `…`. Inactive tabs use `tabNameMaxLength`, which defaults to 16 characters. The active tab uses `activeTabNameMaxLength`, which defaults to 50 characters, so focusing a tab reveals more of a long name. Each limit counts the ellipsis as one of its displayed characters.

Every tab strip takes these limits from the configuration the server publishes in the state snapshot — the centre strip, the docked sidebar strips, and the reporting strip. The reporting strip applies `tabNameMaxLength` to all of its rows, selected or not, so a tab name reads the same way there as it does while inactive in another strip. No strip substitutes a fixed length of its own.

File-backed tabs keep the complete filename in their tab state and apply these limits only while rendering the strip. Focusing a file-backed tab can therefore expand a name that was shortened while inactive without losing any part of the underlying filename.

### Tab display alias

Any tab can be given a **display alias**: a name shown in the tab strip in place of its internal label, without changing the label itself. The label remains the identifier used everywhere else — `send` routing, the monitor feed, and every other tab-targeting feature keep working against the original name; only the strip's appearance changes. The plain-text editor tab is the one exception: it has no alias concept, since it represents a file on disk — renaming its label always renames the underlying file (see `editor-tab.md`).

An alias can be set two ways:

- **`rename <newname>`**, typed into a tab, sets that tab's alias and prints a confirmation reminding you that routing still uses the original name. Bare `rename` (no argument) clears the alias, reverting the strip to the label.
- **Double-clicking the label of the already-active tab** turns it into an editable text field. For a tab backed by a file (the editor, or a plugin view such as markdown or an image), the field is pre-filled with the file's full name even when the strip's displayed name is shorter because it was cut down to fit; for any other tab, it is pre-filled with the current display name. The one exception is a main-strip hierarchy slot labelled by a displayed nested member: double-clicking its label opens the root instead (see Tab grouping), so a nested member is renamed with `rename`. Pressing Enter or clicking elsewhere commits the new value; pressing Escape cancels and leaves the alias unchanged. Single-clicking the label of an inactive tab still just selects it; single-clicking the label of the active tab also only selects it and does not begin editing. The click that focuses a previously-inactive tab is never treated as half of a double-click, so quickly clicking an inactive tab's label twice selects it without starting the rename editor — only a double-click on a tab that was already active begins editing.

Setting the alias to an empty value, or to the same text as the label, clears it rather than storing a redundant alias. Aliases are display-only — they need not be unique, and two tabs may show the same alias while remaining distinct by label.

While editing via double-click, the field accepts up to 50 characters — independent of the strip's display truncation length — so a full file name can always be typed in, including for an editor tab whose rename renames the file on disk. The field starts sized to its pre-filled content and widens only as further characters are typed, rather than reserving space for the maximum length up front.

The exact name `system` is reserved, ignoring case, for a managed system tab. A launch label or user alias normalized to that name is refused with `Cannot use "system": that name is reserved for the system tab.` A managed system tab may clear an alias to return to its own canonical label. Names such as `system-2` and `system.md` remain available.

### `tab` command

Each `tab` form that names a target resolves the first full-array tab whose label or display alias
matches, ignoring case, including hidden tabs. A target or multiword group name must be quoted with
single or double quotes; a backslash escapes the matching quote inside a quoted name. An empty
quoted name is malformed. A miss prints `No tab named "<name>".`

`tab focus <name>` explicitly selects its target; a hidden system tab becomes visible and is
undocked into the center while retaining its identity and array position. `tab move`, `tab pane`,
`tab split`, `tab color`, `tab group`, `tab dock`, and `tab undock` perform the placements described
in Tab grouping, Tab dot colors, Split tab strips, and `sidebars.md`. Successful changes are silent
and keep the active tab unchanged except that docking the active tab moves focus to a center tab to
preserve the active-tab invariant. If `tab undock` runs while no center tab is active, selection
repair activates the undocked tab. The already-completed form is also silent and emits no state
update. Refusals are notification-only; malformed forms and missing targets print to the command
transcript. Exact usage and refusal lines are specified in [[application-commands]].

The `tab` command claims the entire `tab` token, including malformed forms. A hidden tab stays
hidden when moved, recolored, regrouped, or docked; `tab pane`, `tab split`, and `tab undock` refuse
to place a hidden tab in a pane. Hidden tabs remain in the complete tab list but do not appear in the
central strip, tab navigator, or navigation cycling until explicitly focused.

### Hidden system tab lifecycle

A tab marked as a system shell is retained when a user closes it. `close`, `exit`, the strip or sidebar close button, Cmd+W/Ctrl+W, and a plugin close request all hide it instead of releasing its resources. Hiding preserves its order, number, label and alias, runtime, queued commands, served-file references, PTY, and tab-owned timers; it neither asks for quit or save confirmation nor requests application exit. Repeating close while it is hidden changes nothing. This behavior applies only to a managed tab marked as a system shell; ordinary tabs keep destructive close behavior.

A process exit is distinct from a user close. Shell terminal callbacks carry the PTY id captured when
that terminal attached; the server accepts the report only for the current shell payload with that id,
after the PTY is no longer live and while the tab is not closing. Valid ordinary-shell exits destructively
close the tab without quit or unsaved-work confirmation. A valid managed system-shell report calls the
same idempotent handler used by the server's `pty:exit` event. Stale, live, duplicate, and already-closing
reports do nothing.

Hidden tabs are not center action or reporting entries and are skipped by `next`, Shift+arrow navigation, and `nav`. Passive selection repair, reorder, notifications, and background work never reveal a hidden tab. Explicit focus does. A hidden docked plugin stays in its sidebar placement and remains mounted but inactive; the sidebar frame disappears if no visible docked entry remains. If no center tab can be selected, the active index is `-1`, the secondary selection is empty, and the app remains open. A later destructive owner action or application shutdown still releases the hidden tab's resources.

When the server observes the managed system shell's PTY exit, it broadcasts that exit before recovery begins, hides the same tab, and removes only its tab-owned schedules and hooks. It replaces the PTY through the shell plugin while preserving the tab's identity, placement, focus, and queue. The exited PTY's recording and text transcript finish normally. A failed replacement leaves the tab hidden and permits a later explicit ensure retry; it does not retry automatically. This server-observed process exit does not use the user-close path, which only hides the managed tab.


### `close` command

The managed hidden `system` shell does not count as a remaining user tab for the last-tab quit check. Closing the last visible, non-docked user tab therefore quits even when the managed system shell is still present; a user close of the system shell itself only hides it (see "Hidden system tab lifecycle" above).

Closing a harness tab that has descendants closes the whole subtree. Siblings outside the subtree stay open. When the close removes the displayed descendant, that pane shows the nearest surviving ancestor that is eligible in that pane, and otherwise uses the existing in-pane fallback. Closing the root has no surviving ancestor in the branch, so the pane uses the existing fallback outside the subtree. Closing the last qualifying root itself on a user action uses the existing quit confirmation; cancelling it leaves the entire branch and its runs open. Closing a descendant of that root does not take the quit path, even when the root is the only qualifying tab.

Closes the current tab and all of its associated connections — its shell, ACP session, browser, harness terminal, and scheduled timers — removes any workspace clone and its in-memory tab state, and restores focus to whichever tab was focused immediately before the closed one became active. If that tab no longer exists (it was closed too, or is now docked into a sidebar) or was never recorded, focus falls back to the nearest adjacent tab. While more than one tab is open, `close` (or its alias `exit`) only closes tabs — exiting the app is `quit`, which asks for confirmation first (see `quit-confirmation.md`). **Closing the last remaining non-docked tab quits the app**: it behaves exactly like `quit`, whether the close came from the command, the tab strip's × button, the Cmd+W / Ctrl+W keyboard shortcut, or the tab's process exiting. Sidebar-docked tabs do not count toward this check — the app quits when the central tab strip has no tabs left, regardless of what is docked. Closing a docked tab never quits the app and never opens the quit confirmation, even when only one non-docked tab remains. When a typed `close`/`exit` would quit — bare on the last tab, or `close <name>` naming it — the quit confirmation dialog is shown first, same as typing `quit`; a process exit quits directly. `close <name>` (or `exit <name>`) closes the tab whose label or display alias (see "Tab display alias" above) matches the given name instead of the active one; the match is case-insensitive, and the first tab in the strip that matches is closed, the same rule `send` and `queue` use. This is how a view tab that authors no label of its own — an embedded page, an image — is closed from elsewhere, since each carries a name like `page`, `page-2`, or `image`. If no tab with that name exists, an error is reported. Typing `close <partial>` (or `exit <partial>`) tab-completes the name against every open tab's label. A close made in the window — a tab strip or sidebar ×, a docked plugin tab's close control, Cmd+W / Ctrl+W, or the save-changes dialog — names the tab it was made on by its exact label, and the server looks that label up when the request arrives. A tab opening, closing, or moving elsewhere in the meantime never redirects the close onto a neighbour, and a close for a tab that is already gone does nothing. (Open SQLite connections are global, not tab-scoped, so they are left open — close them with `connections close sqlite:<name>` — except when the last non-docked tab closes, which closes all of them as part of app shutdown.)

`close`/`exit` completion offers each open tab's label and display title. The command reads its
entire remaining line as the target, so a spaced display title completes and resolves as one name.

### Tab resource release failures

If an individual resource fails to release while a tab is closing, the tab is still removed and focus is restored. Janissary continues releasing the tab's other resources and reports the collected failures through the close operation after deferred workspace removal finishes.

### View tabs

Besides shell and harness tabs, several **view tabs** render a non-transcript body in place of the command line: embedded web page (`open <url>`), the plain-text editor, bundled plugin views such as rendered markdown (`open <file>.md`), the image viewer (`open <image>`), and video, the file navigator (see `file-navigator-tab.md`), the monitor reporting feed (see `monitoring.md`), and the notifications feed (see `notifications.md`). View tabs are **live, in-memory** — none are saved or restored.

One bundled plugin view keeps the command line and replaces the transcript instead: the **shell tab** (`shell`) is a live zsh terminal under the shell tab's metadata row and command bar, laid out like a shell tab with a terminal where the transcript would be. It is a plugin tab in every other respect — live, in-memory, dockable, splittable — and is described in [[shell-tab]].

Every v1 plugin view remains mounted while inactive, just like editor, page, and harness views, so local UI state and media playback survive tab switches. The server owns its generic plugin envelope, group, color, pane, focus, and served-file references. If a plugin becomes disabled, all of that plugin's open tabs close and their references are released; unrelated view tabs remain open. See [[tab-plugins]].

Each view kind carries its own body content, and a tab that names a view kind without carrying that content is treated as having nothing to show: its body is skipped and the controls that would act on it do nothing. It never takes the tab body, the tab strip, or the surrounding view down with it. The case is rare — a harness tab caught between creation and provisioning, or a plugin tab whose activation failed after the tab was made — and is a degradation, not a state a user is expected to see or act on.
