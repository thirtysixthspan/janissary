# Tabs

<DocVideo name="use-tabs" />

A tab is a place to do one thing in Janissary: run a terminal, talk to a coding agent, edit a file, or look at a web page. Every tab lives in the same window, listed in a strip along the top.

Tabs are independent. A long-running command in one doesn't hold up the others, and each is as you left it when you switch back. That lets you keep several agents and tools going at once and move between them as they need you.

Janissary opens with one tab, called `janus`. It's a shell tab, which means it has a terminal and a command bar, the line where you type Janissary commands. You open everything else from there.

## Open anything in a tab

Type a command in the command bar, and what you asked for opens in a new tab:

```
shell                       a terminal
harness codex               a coding agent, such as Codex or Claude Code
open photo.png              a picture
edit notes.md               a file in the editor
open https://example.com    a live web page
```

The new tab comes to the front, ready to use. Each tab then keeps its own place while you work elsewhere. A shell holds on to its terminal, history, and working directory, an agent keeps its live session, and a file or page stays as you left it. Even a half-typed command is still in the command bar when you come back, unless you reload the window or close the tab.

See [What a tab keeps](/user-documentation/in-depth/tabs#what-a-tab-keeps) for more on what each kind of tab remembers, and [Opening files](/user-documentation/command-bar/opening-files) for the file types you can open.

## See what every tab is doing

You can follow all your tabs from the strip without opening them. A blinking dot means the tab is busy. A flag means it has something new for you, such as an agent's finished answer.

![The tab strip with three shell tabs: each has a colored dot, one dot is blinking while its shell runs a command, and an inactive tab carries a flag badge for unread output.](/screenshots/tabs-overview.png)

Each new tab gets a dot color that stands out from the others, so you can recognize a tab at a glance. The dot keeps blinking until everything running in the tab has finished. An agent's tab gets a flag when the agent finishes or stops to ask your permission while you're looking at something else. To clear the flag, stay on the tab for three seconds. A quick glance on your way past won't clear it, so you don't lose the reminder. If you haven't looked after 30 seconds, Janissary also posts a notification, and clicking the tab's name there takes you to it.

See [Reading the tab strip](/user-documentation/in-depth/tabs#reading-the-tab-strip) for exactly when a flag appears and clears, and how to change a dot's color.

## Give a tab a clear name

<img class="agent-float" src="/agents/tahir-south-west.png" alt="" />

Every tab has a name. When you open a shell without one, Janissary picks a name for you, like `bilal`. To choose it yourself, add it to the command, as in `shell notes`. An agent's tab starts out named after its tool.

You can rename a tab at any time. Double-click the name of the tab you're on, type a new one, and press `Enter`.

A name you give when you open a tab is always lowercase, and no other open tab can be using it. To name an agent's tab this way, add `as`, as in `harness codex as reviewer`. Renaming later changes only what the strip shows, so commands such as `close` and `send` accept either the new name or the original. An editor tab works differently. It stands for a file, so renaming the tab renames the file itself.

See [Tab names](/user-documentation/in-depth/tabs#tab-names) for the naming rules and how to supply your own list of names, and [Renaming a tab](/user-documentation/in-depth/tabs#renaming-a-tab) for how each kind of tab handles a new name.

## Group related tabs

Tabs that belong together can share a group, shown by a band of color along the top. A new tab joins the group of the tab you opened it from, so related work tends to stay together without any effort.

To start a separate group, name it as you open a tab, as in `shell styles in group site`. To move a tab that's already open, use `tab group notes site`. Drag tabs to reorder them inside their group.

![The tab strip showing two groups: the root group's tabs share one top-border color, and a second group of tabs shows a distinctly colored band.](/screenshots/tabs-groups.png)

Every group has a name. The `janus` tab starts in one called `launch`, and using a name that isn't taken creates a new group. The band takes the color of the group's first tab and keeps it, even if that tab closes. You don't need to tidy up groups, because each one disappears when its last tab closes. Dragging changes a tab's place only within its own group, so use `tab group` to move it to another.

See [Tab groups](/user-documentation/in-depth/tabs#tab-groups) for group numbers and how groups behave as tabs move and close.

## Jump to a tab by name

<img class="agent-float left" src="/agents/selim-south-east.png" alt="" />

When the strip gets crowded, press `Ctrl+G` and type part of a tab's name, then press `Enter` to go to it. If you've renamed the tab, its old name still finds it.

You can also step through the tabs in order with `Shift+←` and `Shift+→`.

`Ctrl+G` opens a list of your tabs that narrows as you type. It matches any part of a name, or the number shown beside each tab. Use `↑` and `↓` to choose between matches, or press `Escape` to stay where you are. Stepping with `Shift` and an arrow key moves through every group, but it skips tabs docked in a sidebar. If you already know the name, type `tab focus notes` in the command bar to go straight to that tab.

See [Switching and reordering](/user-documentation/in-depth/tabs#switching-and-reordering) for the other ways to move between tabs and rearrange them, and [Tab navigator](/user-documentation/command-bar/tab-navigator) for everything `Ctrl+G` can do.

## View two tabs side by side

Click **Split** at the right of a tab's header to move that tab into a second pane. You might keep an agent on one side and the page it's changing on the other. Click **Split** again to bring the tabs back together.

The tab you split goes to the right, and the one you used before it stays on the left. Each pane has its own strip, and a tab you open joins the pane you opened it from. Click anywhere in a pane to work there. Drag the divider to give one side more room, or drag a tab's name to the other strip to move it across. When a pane's last tab closes or moves away, the window goes back to a single pane.

See [Working in two panes](/user-documentation/in-depth/tabs#working-in-two-panes) for the matching commands and which tabs can be split.

## Keep a tab at the side

Some tabs can sit in a sidebar, where they stay in view while you move between the others. The file navigator, which lists your project's files, is the one you'll probably use most. Click **Open file navigator here** in a shell or agent tab's header to dock it on the left.

Your notifications, schedules, conversations, models, and sessions can dock too, on either side. Add the side to the command, as in `notifications right`. One sidebar can hold several of these, with a small strip of its own for switching between them, and you can drag its inner edge to resize it. Agents and editors always stay in the center. To bring a docked tab back there, type `tab undock` and its name.

See [Docking tabs in a sidebar](/user-documentation/in-depth/tabs#docking-tabs-in-a-sidebar) for every tab that can dock and how sidebars share space.

## Close a tab

<img class="agent-float" src="/agents/idris-south.png" alt="" />

Click the **×** on a tab, or type `close`, when you're done with it. Closing a tab also stops whatever was running in it. The rest of your tabs stay as you arranged them.

Janissary then takes you back to the tab you were using before. You can also close a tab without switching to it by adding its name, as in `close notes`. If an agent has started other agents, closing its tab closes theirs too. Closing your last tab quits Janissary, so it asks you to confirm first.

See [Closing tabs](/user-documentation/in-depth/tabs#closing-tabs) for what is stopped, what is kept, and what happens to unsaved work.

## Learn more

- [Tabs in depth](/user-documentation/in-depth/tabs): every tab command, rule, and exception, for when you need the exact behavior.
