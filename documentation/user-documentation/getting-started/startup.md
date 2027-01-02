# Starting the app

Janissary runs on your own computer, and you start it from a terminal with one command, `janus`. It opens in a window of its own, ready for you to work on a project.

A project is a folder with the files for one piece of work. You start Janissary in that folder, and the terminals and agents you open begin there. If you haven't installed Janissary yet, see [Installing](/user-documentation/getting-started/install).

## Start in your project

In a terminal, go to your project's folder and run `janus`:

```
cd ~/dev/my-project
janus
```

The app opens, and your terminal is free again. You can close that terminal, because Janissary keeps running without it.

You can also name the folder instead of going there first, as in `janus ~/dev/my-project`. The folder has to exist already.

See [Arguments](/user-documentation/in-depth/startup#arguments) and [Flags](/user-documentation/in-depth/startup#flags) for everything you can add to the command, and [Startup failures](/user-documentation/in-depth/startup-troubleshooting#startup-failures) if the app doesn't start.

## Set up a project with GitHub

You can start Janissary in any folder, but what agents can do there depends on how the project is set up. There are two main ways to work:

- **A plain folder** needs no setup. You can use terminals, edit files, and open documents. An agent has to work directly on your files, and there's no history to go back to if it gets something wrong.
- **A project with GitHub** keeps a history of every change. Each agent can work in its own copy of the project, called a workspace, and send its work back for you to review.

See [Setting up a GitHub project](/user-documentation/in-depth/github-project) for how to choose between them and how to set one up, step by step.

## Find your way around the window

Janissary opens in a window without the usual browser tabs or address bar. Inside is one tab, named `janus`, with a terminal that's already in your project's folder. Below the terminal is the command bar, where you type Janissary's own commands. Type `shell` there to open a second terminal.

![The Janissary window on first launch: a single janus shell tab with its zsh terminal above the command bar.](/screenshots/app-overview.png)

The window is really Chrome, or a similar browser if you don't have Chrome. It keeps its own logins, separate from your everyday browser, so a site you sign in to here stays signed in the next time you start. If Janissary can't find a browser it knows, it opens in your default one instead.

See [Where the app opens](/user-documentation/in-depth/startup#where-the-app-opens) for which browsers it uses and how to start without opening a window.

## Work on several projects at once

Each project has its own window. To open a second project, run `janus` in that project's folder while the first is still open:

```
janus ~/dev/taco-site
janus ~/dev/cookbook
```

You now have two windows, one for each project. Every window is a separate copy of Janissary with its own tabs, agents, and settings. You can keep an agent busy on the website while you write in the cookbook.

The window's title includes the project's folder, which helps you tell them apart. Stopping one project leaves the others running. Your command history is shared, so a command you ran in one project can be suggested in another. A project can only be running once, so if you run `janus` again in a folder that's already open, it tells you so instead of opening another window.

See [Running several projects](/user-documentation/in-depth/startup#running-several-projects) for how the copies are kept separate.

## Stop the app

<img class="agent-float left" src="/agents/hamza-south-east.png" alt="" />

Close the window, and Janissary shuts down. You can also type `quit` in the command bar, which asks you to confirm first.

To stop it from a terminal, run `janus stop` in the project's folder. Reloading the window is safe, because Janissary waits a moment for it to come back before shutting down. If you have the same project open in two windows, closing one leaves the app running.

See [Stopping the app](/user-documentation/in-depth/startup#stopping-the-app) for every way to stop it and how long it waits.

## Know what's kept for next time

<img class="agent-float" src="/agents/ekrem-south.png" alt="" />

Each start is a fresh one. You get a single `janus` tab again, and the tabs you had open on this computer don't come back. Your project's files aren't touched.

The workspaces that agents work in are deleted too. Have an agent push work you want to keep before you stop the app. Agents and terminals running on another computer are different: if you left them running, Janissary tries to reconnect to them when it starts.

See [Starting fresh](/user-documentation/in-depth/startup#starting-fresh) for what's cleared and what stays, and [Profiles](/user-documentation/getting-started/profiles) to reopen a set of tabs with one command.

## Learn more

- [Starting the app in depth](/user-documentation/in-depth/startup): every argument, command, and flag, and what happens when the app starts and stops.
- [Setting up a GitHub project](/user-documentation/in-depth/github-project): creating the repository, the token, and checking that agents can push.
- [Troubleshooting startup](/user-documentation/in-depth/startup-troubleshooting): the server log, and what to do about the most common startup errors.
- [App configuration](/user-documentation/in-depth/configuration): the settings you can change, and where they're kept.
