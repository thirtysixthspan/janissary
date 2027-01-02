# Shell tab

A shell tab is a terminal with a command bar underneath. You can run any program you'd run in an ordinary terminal, and Janissary's own commands work in the same place.

```
shell           open a new shell tab
shell docs      open one named docs
```

You already have one when Janissary starts. It's called `janus`, and it opens in your project's folder.

![A shell tab: the terminal shows the output of two commands, with the command bar below it.](/screenshots/shell-tab.png)

## Type in the command bar or the terminal

<img class="agent-float" src="/agents/hakim-south.png" alt="" />

The command bar is ready for typing when you open the tab. If you enter one of Janissary's commands, such as `open` or `harness`, Janissary runs it. Anything else, such as `ls` or `git status`, goes to the terminal.

To type straight into the terminal, press `Shift+Tab` or double-click it. That's what you want for programs that take over the screen, such as `vim`. Press `Shift+Tab` again to go back to the command bar.

See [Open a shell tab](/user-documentation/command-bar/shell#open-a-shell-tab) for how each line is handled, and [Application commands](/user-documentation/command-bar/commands) for what the command bar understands.

## Work in a separate copy of the project

A shell you open with `shell` gets its own copy of your project, called a workspace, when the project is on GitHub or another Git server. You can try things there without touching your own files. The copy is deleted when the last tab using it closes, so push anything you want to keep.

To work on your project's files directly, add `--no-workspace`. The `janus` tab always works on them directly. If you want a second terminal in the same place as the one you're in, press `Cmd+T` or the plus button at the top of the tab. That's also how you open a terminal beside an agent, in the copy it's working on.

See [Workspacing](/user-documentation/advanced-agents/workspacing) for what a workspace can and can't reach, and [Remote shells and harnesses](/user-documentation/advanced-agents/remote-agents) for opening a shell on another computer.

## Find a command or its output again

<img class="agent-float left" src="/agents/selim-south-east.png" alt="" />

Press `↑` in the command bar to step back through the commands you've run in this tab, or `Ctrl+R` to choose from a list. Press `Cmd+F` to search what's in the terminal.

Janissary also saves a text copy and a recording of each shell session on your computer, and deletes them after seven days. The clipboard button at the top of the tab opens the text, and the film button plays the recording. Both include anything that appeared on screen, so a password typed as part of a command is saved too.

See [Read a shell session's transcript](/user-documentation/command-bar/shell#read-a-shell-session-s-transcript) and [Play a shell recording](/user-documentation/command-bar/shell#play-a-shell-recording) for where they're kept and how to turn them off.

## Learn more

- [Shell commands](/user-documentation/command-bar/shell): every option, shortcut, and limit of shell tabs.
