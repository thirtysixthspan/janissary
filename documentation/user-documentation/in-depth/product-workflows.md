# Product workflows in depth

<img class="agent-float" src="/agents/hamza-south-east.png" alt="" />

This page describes the full convention for backlogs, plans, and specs, and the tasks that move work between them. If you're new to it, start with [Product workflows](/user-documentation/getting-started/product-workflows).

The convention needs nothing from Janissary beyond files and folders. [`janus init`](/user-documentation/in-depth/creating-a-new-project) creates them under `product/`, and the tasks that come with Janissary expect them there.

## The backlog

Keep one Markdown list for each category of work. `janus init` starts you with `bugs.md`, `chores.md`, `documentation.md`, `features.md`, `issues.md`, and `technical-debt.md` in `product/backlog/`. Each has the same four headings:

| Heading | What goes there |
|---|---|
| `ready` | The queue. Most tasks take the first entry unless you name another |
| `development` | Work that's being shaped or is under way |
| `deferred` | Things you're intentionally not doing yet |
| `declined` | Ideas you considered and decided not to pursue |

An entry is a bullet with enough text to recognize the idea later. Its first line is the title. The lines after it, including indented sub-bullets, are its description. Moving an entry between headings is the status update, so there's nothing else to keep in step.

## Plans

A plan is one file that describes a single unit of work before it's built: what it does, the decisions already made, what's out of scope, and how you'll know it's done. Keep one folder for each status, and move the file as it progresses:

```
product/plans/
  draft/       being thought through, not yet reliable enough to build from
  ready/       reviewed, decided, safe to hand to an agent
  complete/    already built
  deferred/    intentionally on hold
```

An agent picking up work should only pull from `ready/`. A draft is a conversation still in progress, not an instruction.

## Specs

A spec records what the finished thing does. Keep one file for each feature or part of the product in `product/specs/`. An agent creates or updates it as part of carrying out a plan. You don't write it ahead of time, and it isn't a place for decisions, reasons, or history.

A plan answers "what are we building, and why?" A spec answers "how does this behave right now?" The next plan, or the next agent, then has an accurate description of the current system to build on.

## The stages as tasks

<img class="agent-float left" src="/agents/mahir-south-east.png" alt="" />

Each stage is a [task](/user-documentation/getting-started/tasks) that you run from the [task picker](/user-documentation/command-bar/tasks). One stage hands off to the next by moving a file between folders. These are the tasks that come with Janissary:

1. **Plan the next item** with [`feature/plan-a-new-feature`](/user-documentation/task-reference/plan-a-new-feature). It takes the first bullet under `ready` in `features.md`, or the feature you name.
   - A name can match a ready bullet by title, paraphrase, or position. If nothing matches, the text you gave is planned on its own and never added to the backlog. Expect more questions in that case, because no backlog text answers any of them.
   - An empty `ready` list stops the task only when you named nothing.
   - The task writes a draft, has a separate agent research how to build it, asks you about scope and behavior, and improves the draft. If the research fails, the task says so and continues without suggestions.
   - When the finished plan is in `plans/ready/`, the task removes the bullet and its description from the backlog and leaves everything else as it was.
2. **Improve a plan you drafted yourself** with [`planning/improve-plan`](/user-documentation/task-reference/improve-plan). It checks the plan's claims against your project, corrects it, and rates its complexity. It leaves the plan in `draft/`, so moving it to `ready/` is your decision.
3. **Build it** with [`feature/build-a-feature`](/user-documentation/task-reference/build-a-feature). It takes the plan you name, or the one with the lowest complexity rating in `plans/ready/`. It carries out the steps, updates the specs, moves the plan to `plans/complete/`, and opens a pull request. It reviews the pull request and resolves what it finds, but merging is up to you.
4. **Fix something small** with [`fix-a-bug`](/user-documentation/task-reference/fix-a-bug) or [`work-an-issue`](/user-documentation/task-reference/work-an-issue). You don't plan these first.
   - `fix-a-bug` takes the first ready entry in `bugs.md`, or the bug you name, and opens a pull request for you to merge.
   - `work-an-issue` takes the first entry in `issues.md` that doesn't need major new design work, or the issue you name. It writes its own plan, makes the fix, and merges it into the primary branch without waiting for you.

Each task has its own page in the **Tasks Reference** section, which says what you can add to the command and what stops it.

Every stage reads and writes plain Markdown, so the same structure works for chapters, episodes, research questions, or design assets. What changes is the last step of building: running tests, proofreading a draft, or exporting a video. For those projects, write your own version of each task.

## Keep the files on GitHub

A new project's `syncPaths` setting covers `product/backlog/` and `product/plans/`. Saving a file in either folder from an [editor tab](/user-documentation/tab-types/editor) commits it and pushes it to GitHub, as long as the project is on its primary branch. Anyone looking at the repository sees the current status without you running `git add`, `commit`, and `push`.

See [Git-synced files](/user-documentation/in-depth/editor-git-sync) for the exact conditions and how to add more paths, and [App configuration](/user-documentation/in-depth/configuration) for the `syncPaths` setting itself.

## Why keep three separate records

<img class="agent-float" src="/agents/orhan-south-west.png" alt="" />

Three places to write things down can feel like overhead at first. The backlog answers "what's next?", a plan answers "what did we decide about this?", and a spec answers "what's true right now?" One file or one long conversation can cover all three for a single session. It stops working once the project outlives your memory of it, and that's when the separate records start to help.
