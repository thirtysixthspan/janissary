# Design principles

<img class="agent-float" src="/agents/aslan-south-west.png" alt="" />

Eight principles shape Janissary. They explain why it looks and behaves the way it does, and why it leaves some things out. Each one is a choice, so each comes with the reason we made it.

## Workflow support

Janissary supports the work you already do instead of prescribing a workflow of its own. Terminals, editors, agents, documents, and web pages are separate pieces, and you combine them however the job needs.

People work in very different ways, and the same person works differently from one day to the next. Writing a chapter doesn't look like fixing a bug. A tool that insists on one process fits a few people well and gets in everyone else's way. Habits you've built over years are worth keeping, so AI should fit around them.

## This is an application, not a platform

Janissary is a program you run on your own computer. There's no service to deploy and no Janissary account to create, though the AI tools you use with it may need accounts of their own.

A platform asks you to move your work into it, and then you depend on it staying around. With an application, your files stay where they are, in formats other programs can read. You can try Janissary on one project this afternoon and stop using it tomorrow without having to move anything back out.

## Keyboard first, mouse augmented

You can do most things by typing a command or pressing a shortcut. The mouse is there for what it does well, such as pointing at something, dragging a tab, or exploring a feature you haven't used before.

Reaching for the mouse is a small interruption, but small interruptions add up when you switch between tasks all day. Typed commands have another advantage: you can recall them, repeat them, and schedule them. A click is gone once you've made it. Still, nobody remembers every command, and that's why the mouse remains a real option.

## Identical control of local and remote resources

<img class="agent-float left" src="/agents/fariz-south-east.png" alt="" />

A terminal or an agent on another computer opens in a tab and works much like one on your own. You shouldn't have to learn a second way of working because the machine is somewhere else.

Where work runs is often a practical matter. One computer has more power, another holds the data, and a third can stay on overnight. If remote work felt different, you'd avoid it even when it was the better choice. Keeping the controls the same lets you pick the machine that suits the job.

## Integrated agents

Agents work in the same place you do. They sit beside your terminals and files, and you can look at what an agent made without leaving the app.

When AI lives in a separate window, you become the messenger. You copy text in, copy answers out, and explain the same background again and again. An agent that can reach the project's files doesn't need that. It's also easier to check, because its results are right there next to everything else you have open.

## Agent orchestration

You can run several agents at once, each on its own task and by default in its own copy of the project. Janissary shows you which ones are busy and which ones need you, and it can start work on a schedule.

Agents can take minutes or hours to finish a task. If you wait for each one, you've mostly traded typing for watching. Running them side by side gives you that time back, but only if they stay out of each other's way and you can tell at a glance where to look next. Your attention is the scarce resource, so the app tries to spend it carefully.

## Revision control of assets

<img class="agent-float" src="/agents/bilal-south-west.png" alt="" />

Janissary relies on git to track changes and GitHub to share them. It doesn't invent its own way of saving versions.

Handing work to an agent is easier when you can see exactly what it changed and undo what you don't like. Git has done this reliably for years, and it works for a manuscript as well as for code. Using it also means your history belongs to you. It's readable by many other tools, and it's still there if you stop using Janissary.

## Traceability of work

Janissary keeps a record of what happened. By default, terminal and agent sessions are saved, so you can go back and see what was run and what came of it.

Agents make mistakes, and they often make them while you're looking at something else. A confident summary at the end doesn't tell you how the agent got there. A record does. It lets you find where things went wrong, learn what to ask for next time, and decide how much to trust the result.
