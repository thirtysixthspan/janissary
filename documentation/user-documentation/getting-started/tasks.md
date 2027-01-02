# Tasks

A task is a set of written instructions for an agent, saved in a file. When you find yourself explaining the same job again and again, you can write it down once and have any agent follow it.

Tasks are ordinary Markdown files, kept in a folder called `ai/tasks` in your project. One might say how to write the weekly summary, and another how to check a page before it's published. Janissary comes with its own set of tasks too, mostly for planning, building, and reviewing software. You can use those, write your own, or mix the two.

Alongside tasks are guidelines, kept in `ai/guidelines`. A task describes one job. A guideline describes a rule that applies to many jobs, such as your writing style.

## Pick a task from the list

<img class="agent-float" src="/agents/malik-south.png" alt="" />

Press `Ctrl+A` in an agent's tab, or in a shell tab's command bar, to open the task picker. It lists every task you can use, so you don't have to remember file names.

Move through the list with `↑` and `↓`, and press `Enter` to choose a task. Some tasks are grouped in folders. Press `→` to open one and `←` to close it.

![The task picker: a Project section with two tasks, above a Janissary section with the tasks and folders that come with the app.](/screenshots/task-picker.png)

The list keeps up with your files. If a task you've just saved isn't there yet, run any command and open the list again. Folders you open stay open the next time. You can also open the picker by typing `tasks` in the command bar.

See [The `Ctrl+A` picker](/user-documentation/command-bar/tasks#the-ctrl-a-picker) for every key, and [What gets listed](/user-documentation/command-bar/tasks#what-gets-listed) for which files appear.

## Run a task in an agent's tab

Open an agent, such as with `harness claude`, then press `Ctrl+A` and choose a task. Janissary types the instruction into the agent for you:

```
execute ./ai/tasks/weekly-summary.md
```

Nothing happens until you press `Enter`. That gives you a chance to add details to the end of the line, such as `for the marketing team`. Then the agent opens the file, reads it, and follows it, and you can watch or answer questions as it goes.

An agent usually works in its own copy of the project, made from what's on GitHub. If you've just written a task, commit and push it before you open the agent, or the agent won't find the file. You can also open the agent with `--no-workspace`, so it works in your project's folder directly.

See [Starting with a prompt](/user-documentation/advanced-agents/harness#starting-with-a-prompt) for opening an agent and giving it a task in one command.

## Run a task in the background

<img class="agent-float left" src="/agents/fariz-south-east.png" alt="" />

You don't need to open an agent's tab to run a task. In a shell tab, type `agent execute` and the task's name:

```
agent in a tab execute weekly-summary.md
```

The agent works on its own and reports back when it's done. The words `in a tab` are optional. They open a tab where you can follow along, and they have to come before `execute`. This suits tasks that don't need to ask you anything.

If you choose a task from the picker in a shell tab, the line it adds starts with `execute`. A terminal can't follow a task by itself, so type `agent` in front of it before you press `Enter`.

See [Run an autonomous task](/user-documentation/advanced-agents/agent-command) for choosing a model and for what the agent is allowed to do.

## Tell project tasks from Janissary tasks

The picker has two sections, and they show where each task comes from:

- **Project** tasks are the files in your project's `ai/tasks` folder. They belong to you. You can change them, commit them, and share them with everyone who works on the project.
- **Janissary** tasks come with the app. They're available in every project, and they're updated when you update Janissary.

You can tell them apart once they're chosen, too. A project task starts with `./ai/tasks`, and a Janissary task starts with `$janissary/ai/tasks`, which stands for the place where the app is installed. Either way, the agent works on the project you have open.

To change how a Janissary task works, don't edit the app's copy. Save your own version in your project with the same folder and file name. The picker then shows yours and hides the original, for that project only. Many Janissary tasks expect the folders that `janus init` sets up, such as `product/backlog`, so run that first if you plan to use them.

See [Choosing a Janissary task](/user-documentation/command-bar/tasks#choosing-a-janissary-task) for good ones to start with, and [Creating a new project](/user-documentation/in-depth/creating-a-new-project) for setting up the folders.

## Write your own

<img class="agent-float" src="/agents/tahir-south-west.png" alt="" />

Create a Markdown file in `ai/tasks` and describe the job as you would to a capable colleague who's new to the project. This one is `ai/tasks/weekly-summary.md`:

```
# Weekly summary

Write a one-page summary of this week's work.

1. Read the notes in `notes/` that changed in the last seven days.
2. Group what you find into finished, in progress, and blocked.
3. Save the summary in `summaries/`, named after today's date.

Don't change the notes. If something is unclear, ask me.
```

Say what to do, where things are, what to leave alone, and how to know it's finished. There's no special format to learn. If the result isn't what you wanted, improve the file, and the next run benefits.

As you add more, sort them into folders inside `ai/tasks`. If several tasks share the same instructions, put those in a file named `shared.md` and mention it in each task. The picker leaves that file out of the list.

See [Building a multi-stage workflow](/user-documentation/command-bar/tasks#building-a-multi-stage-workflow) for tasks that lead into one another.

## Set rules with guidelines

Some instructions belong in every task: how formal to be, which spelling to use, or what an agent must never touch. Put those in a guideline, and you only have to write and change them in one place. This one is `ai/guidelines/writing-style.md`:

```
# Writing style

- Write for someone who has never heard of us.
- Use British spelling.
- Never quote a customer by name.
```

A guideline is a Markdown file like a task, but you don't run it, so it isn't in the task picker. Agents don't read the folder by themselves either. You have to tell them about it, and there are two ways:

- **For one task,** add a line to the task, such as `Follow ai/guidelines/writing-style.md.`
- **For everything,** list your guidelines and when to read each one in the file your agent reads when it starts. That's `CLAUDE.md` for Claude Code, and `AGENTS.md` for Codex and OpenCode. Both go in your project's main folder.

Keep each guideline to one topic, so an agent only reads what it needs. As with tasks, commit and push your guidelines so that agents working in their own copies have them. `janus init` makes an empty `ai/guidelines` folder for you to fill.

See [What the scaffolded files are for](/user-documentation/in-depth/creating-a-new-project#what-the-scaffolded-files-are-for) for how guidelines fit with the other folders in `ai`.

## Learn more

- [Task modules](/user-documentation/in-depth/task-modules): build a task from several files, such as templates, scripts, and instructions for each step.
- [Task picker](/user-documentation/command-bar/tasks): every rule for the picker, and where to find a page on each Janissary task.
- [Product workflows](/user-documentation/getting-started/product-workflows): a complete way of working built from tasks.
