# Product workflows

A product workflow is a way to take a large piece of work from an idea to something finished, with agents helping at each stage. It suits work that takes many sessions, such as building an app, writing a book, or producing a series of videos.

One conversation with an agent can't hold a project that size. So you keep three kinds of notes in your project: a list of ideas, a plan for each piece of work, and a description of what's finished. They're ordinary text files that both you and your agents can read.

You decide what's worth doing and approve the plans. Agents do much of the work in between, by following [tasks](/user-documentation/getting-started/tasks).

## Keep a list of what to do next

<img class="agent-float" src="/agents/hamza-south.png" alt="" />

Ideas go in a backlog, which is a list with one or two lines for each. Run `janus init` in a terminal, in your project's folder, and Janissary creates backlog files for you, such as `product/backlog/features.md`. Each one has four headings:

```markdown
# features

## ready

* Let readers search the recipes by ingredient

## development

## deferred

## declined
```

Put an idea under `ready` when you'd be happy for someone to start on it, with the most important at the top. Use `development` for work that's under way, `deferred` for later, and `declined` for ideas you've decided against. To change an idea's status, move its line. Keeping the declined ones saves you from having the same discussion twice.

See [The backlog](/user-documentation/in-depth/product-workflows#the-backlog) for how to split ideas across files.

## Turn an idea into a plan

A plan says what you're going to make, before anyone makes it. It records the decisions you've taken, what's left out, and how you'll know it's done. Settling this first is much cheaper than changing your mind halfway through.

An agent can write the plan with you. Open one, press `Ctrl+A`, and choose `plan-a-new-feature` in the **feature** folder. It takes the first idea under `ready`, studies your project, writes a draft, and asks you about anything that isn't clear.

Plans move between folders as they progress. A plan in `product/plans/draft` is still being discussed, and one in `product/plans/ready` is safe to build. Agents only build from `ready`, so nothing half-decided gets made by accident.

See [Plans](/user-documentation/in-depth/product-workflows#plans) for what each folder means.

## Hand the plan to an agent

<img class="agent-float left" src="/agents/mahir-south-east.png" alt="" />

Once a plan is ready, give it to an agent with the `build-a-feature` task. The agent follows the plan and checks its work. It then opens a pull request, which is a proposed change on GitHub for you to look over. Nothing becomes part of your project until you accept it.

Because the decisions are already written down, the agent can work without you. You can plan the next idea while it builds this one, or have several agents build different plans at once.

The tasks that come with Janissary are written for software. For other kinds of work, keep the same stages and [write your own tasks](/user-documentation/getting-started/tasks#write-your-own). Building a chapter might end with a proofread, and building a video might end with an export.

See [The stages as tasks](/user-documentation/in-depth/product-workflows#the-stages-as-tasks) for what each task reads, writes, and leaves for the next one.

## Keep a record of what's finished

A spec describes how one part of your product works today. The agent writes or updates it as the last step of building, and keeps it in `product/specs`.

A plan and a spec answer different questions. The plan says what you decided to make, and the spec says what's there now. The next agent reads the spec to learn how things work, so you don't have to explain your project from the beginning each time.

See [Specs](/user-documentation/in-depth/product-workflows#specs) for what belongs in one.

## Share your progress as you go

<img class="agent-float" src="/agents/orhan-south-west.png" alt="" />

If your project is on GitHub, the backlog and plans stay up to date there without extra effort. When you save one of these files in Janissary's editor, it's sent to GitHub for you. The people you work with, and agents working in their own copies of the project, can then get the latest list.

This happens when your project is on its main branch, and only for the backlog and plans unless you add other folders.

See [Keep the files on GitHub](/user-documentation/in-depth/product-workflows#keep-the-files-on-github) for how to change which files are sent.

## Learn more

- [Product workflows in depth](/user-documentation/in-depth/product-workflows): the full convention for backlogs, plans, and specs, and the tasks that connect them.
- [Creating a new project](/user-documentation/in-depth/creating-a-new-project): set up the folders and files this workflow uses.
