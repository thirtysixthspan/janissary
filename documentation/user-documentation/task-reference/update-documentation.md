# <code>update-documentation</code>

<img class="agent-float" src="/agents/yusuf-south-west.png" alt="" />

Take the first ready item from your documentation backlog, write or correct the pages it calls for, and merge the result. Each run handles one item.

```
execute $janissary/ai/tasks/documentation/update-documentation.md
```

## What to give it

Put the item you want first under `ready` in `product/backlog/documentation.md`. A single sentence is enough, such as "the reconnect flow isn't documented". The task finds the missing details itself. It also takes items recorded by [`find-user-documentation-gaps`](/user-documentation/task-reference/find-user-documentation-gaps), once you move them to `ready`.

## What it does

1. Prepares the workspace with [`prepare-workspace`](/user-documentation/task-reference/prepare-workspace) and checks that the docs build.
2. Checks the item against the specs and the code. Where they disagree, it documents what the app really does.
3. Edits the page that covers the topic, or adds a new page and puts it in the sidebar. It updates the in-app help pages when they need it.
4. Adds pictures, including a screenshot when the page shows something on screen and one can be captured.
5. Builds the docs again and moves the item to `resolved`.

It runs on its own and doesn't ask questions. A fact it can't confirm in the app stays out of the docs and goes in the report.

## What it changes

<img class="agent-float left" src="/agents/dogan-south.png" alt="" />

It edits documentation pages, help pages, the docs sidebar, screenshots and their list, and the backlog. The one thing it may touch in your app's code is a single `data-doc-shot` attribute, which marks the part of the screen to capture.

The task commits the change, opens a pull request, and merges it into `master` without waiting for its checks. If it can't clear a conflict, it leaves the pull request open for you.

## When it stops

It stops if you have uncommitted or untracked files, if the docs already fail to build, or if nothing is under `ready`. It skips an item that can't be done without changing the app, leaves it in the backlog, and tries the next one. An item that's already done moves to `resolved`, and the task carries on.

## What it needs

- A docs site with an `npm run docs:build` script, set up with the same folders as Janissary's.
- For screenshots, a [browser attached to the tab](/user-documentation/advanced-agents/harness#giving-a-harness-a-browser). Without one, the page ships without the screenshot and the report says so.
- GitHub access that can push and merge.

## Related tasks

- [`find-user-documentation-gaps`](/user-documentation/task-reference/find-user-documentation-gaps): fill the backlog.
- [`take-documentation-screenshots`](/user-documentation/task-reference/take-documentation-screenshots): retake existing screenshots without changing any text.
- [`merge-change-to-master`](/user-documentation/task-reference/merge-change-to-master): the merge step this task ends with.
