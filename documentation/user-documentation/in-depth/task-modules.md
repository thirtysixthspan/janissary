# Task modules

Most tasks fit in one file. When a task needs more, such as a template to fill in or separate instructions for each part of a long job, you can turn it into a task module: a folder that holds everything the task needs. This page covers how to build and run one. If you're new to tasks, start with [Tasks](/user-documentation/getting-started/tasks).

## Know when to use one

<img class="agent-float" src="/agents/hamza-south-east.png" alt="" />

Use a module when a task has files that no other task needs. Those might be detailed instructions for one step, a template, an example of good work, or a small script. Keeping them in one folder means they move, change, and get shared together.

Keep a task in one file if it fits there. If several tasks need the same instructions, those don't belong inside a module either. Put them in a [guideline](/user-documentation/getting-started/tasks#set-rules-with-guidelines), or in a `shared.md` file beside the tasks that use them.

## Build a module

A module is any folder inside `ai/tasks` that holds a file named exactly `task.md`. This one writes a monthly report:

```
ai/tasks/monthly-report/
  task.md
  gather-figures.md
  template.md
```

The agent starts with `task.md`. It describes the whole job and says when to open each of the other files:

```
# Monthly report

Write a report on the month that just ended.

1. Read `ai/tasks/monthly-report/gather-figures.md` and follow it to
   collect this month's figures.
2. Copy `ai/tasks/monthly-report/template.md` to `reports/`, named after
   the month, and fill in every section.
3. Check each number in the report against the figures you collected.

If you can't open one of these files, stop and tell me which one.
```

Three habits make modules reliable:

- **Write each path in full from the project's main folder,** even for a file right beside `task.md`. Agents work from the main folder, not from the module's.
- **Say when to open each file,** so the agent reads what it needs at the right moment and isn't left to guess.
- **Tell the agent to stop if a file is missing.** Otherwise it may carry on without those instructions.

The name has to match exactly. `Task.md` doesn't make a module, and neither does a link named `task.md`. A `task.md` placed directly in `ai/tasks` is an ordinary task.

## Find it in the task picker

The task picker shows a module as one task, named after its folder. The other files inside never appear in the list. Choosing it in an agent's tab types the path to its `task.md`:

```
execute ./ai/tasks/monthly-report/task.md
```

Modules can sit inside other folders, such as `ai/tasks/reports/monthly-report`. Don't name one `shared`, because the picker hides folders with that name.

## Run it in the background

<img class="agent-float left" src="/agents/selim-south.png" alt="" />

With `agent execute`, use the folder's name by itself. An ordinary task needs its `.md` ending, but a module doesn't:

```
agent execute monthly-report
```

If you write a path instead, it must end in `task.md`, as in `./ai/tasks/monthly-report/task.md`. The folder's path alone reports that the task is unknown, and so does the name of any other file inside the module.

See [Run an autonomous task](/user-documentation/advanced-agents/agent-command) for the other options.

## Include a script

A module can hold a script for a step that should happen the same way every time. Give the exact command in `task.md`, with the full path:

```
Run `node ai/tasks/monthly-report/totals.mjs`. If you can't run it, stop
and tell me. Don't work out the totals yourself.
```

Run a module like this in an agent's tab or with `agent execute`. An agent started with [`subagent`](/user-documentation/command-reference/subagent) can't run scripts, because it can only use the Janissary commands it's been given.

## Replace a module that comes with Janissary

Some Janissary tasks are modules, such as `feature/review-pull-request`. To use your own version, create a module with the same folder path in your project. Yours replaces the whole module, not just the files you changed, so copy across every file you still need.

A module and a single-file task don't replace each other. If your project has `feature/review-pull-request.md`, the picker lists both yours and the Janissary module.

## Turn a task into a module

<img class="agent-float" src="/agents/idris-south-east.png" alt="" />

Create a folder with the task's name, move the file into it, and rename it `task.md`. So `monthly-report.md` becomes `monthly-report/task.md`. Then look for anything that still uses the old path, such as other tasks, guidelines, and saved commands, because the old path stops working.

## Learn more

- [Tasks](/user-documentation/getting-started/tasks): what tasks and guidelines are, and how to run them.
- [Task picker](/user-documentation/command-bar/tasks): every rule for the picker.
