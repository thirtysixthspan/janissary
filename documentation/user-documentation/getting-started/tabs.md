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

## See what every tab is doing

You can follow all your tabs from the strip without opening them. A blinking dot means the tab is busy. A flag means it has something new for you, such as an agent's finished answer.

![The tab strip with three shell tabs: each has a colored dot, one dot is blinking while its shell runs a command, and an inactive tab carries a flag badge for unread output.](/screenshots/tabs-overview.png)

## Give a tab a clear name

<img class="agent-float" src="/agents/tahir-south-west.png" alt="" />

Every tab has a name. When you open a shell without one, Janissary picks a name for you, like `bilal`. To choose it yourself, add it to the command, as in `shell notes`. An agent's tab starts out named after its tool.

You can rename a tab at any time. Double-click the name of the tab you're on, type a new one, and press `Enter`.

## Group related tabs

Tabs that belong together can share a group, shown by a band of color along the top. A new tab joins the group of the tab you opened it from, so related work tends to stay together without any effort.

To start a separate group, name it as you open a tab, as in `shell styles in group site`. To move a tab that's already open, use `tab group notes site`. Drag tabs to reorder them inside their group.

![The tab strip showing two groups: the root group's tabs share one top-border color, and a second group of tabs shows a distinctly colored band.](/screenshots/tabs-groups.png)

## Jump to a tab by name

<img class="agent-float left" src="/agents/selim-south-east.png" alt="" />

When the strip gets crowded, press `Ctrl+G` and type part of a tab's name, then press `Enter` to go to it. If you've renamed the tab, its old name still finds it.

You can also step through the tabs in order with `Shift+←` and `Shift+→`.

## View two tabs side by side

Click **Split** at the right of a tab's header to move that tab into a second pane. You might keep an agent on one side and the page it's changing on the other. Click **Split** again to bring the tabs back together.

## Keep a tab at the side

Some tabs can sit in a sidebar, where they stay in view while you move between the others. The file navigator, which lists your project's files, is the one you'll probably use most. Click **Open file navigator here** in a shell or agent tab's header to dock it on the left.

## Close a tab

<img class="agent-float" src="/agents/idris-south.png" alt="" />

Click the **×** on a tab, or type `close`, when you're done with it. Closing a tab also stops whatever was running in it. The rest of your tabs stay as you arranged them.

## Learn more

- [Tabs in depth](/user-documentation/in-depth/tabs): every tab command, rule, and exception, for when you need the exact behavior.
