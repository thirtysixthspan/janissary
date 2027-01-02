# <code>take-documentation-screenshots</code>

<img class="agent-float" src="/agents/demir-south-west.png" alt="" />

Retake the screenshots in your user documentation from the current version of the app, and merge the new images. Use it after the interface changes.

```
execute $janissary/ai/tasks/documentation/take-documentation-screenshots.md [name ...]
```

## What to give it

Nothing, to retake every screenshot. To retake only some, give their names, such as `tabs-overview shell-output`. The names are listed in `scripts/docs-screenshots/manifest.mjs`. If a name isn't there, the task stops before capturing anything and shows you the names that are.

## What it does

1. Prepares the workspace with [`prepare-workspace`](/user-documentation/task-reference/prepare-workspace) and checks for a browser.
2. Builds the web interface, so the pictures show the current code.
3. Starts a separate copy of the app with sample data, takes each screenshot, and closes the copy. Your own session and settings aren't touched.
4. Retries any failed screenshot once.
5. Ships the images that changed.

It runs on its own and doesn't ask questions.

## What it changes

<img class="agent-float left" src="/agents/hakim-south-east.png" alt="" />

Only the PNG files in `documentation/public/screenshots/`. Expect most of them to change on a full run, because small rendering differences are normal.

It commits the images, opens a pull request, and merges it into `master` without waiting for its checks. If some screenshots fail, it merges the good ones and lists the rest. If no image changed, it merges nothing.

It doesn't edit pages, add new screenshots, or change how one is framed. Use [`update-documentation`](/user-documentation/task-reference/update-documentation) for that.

## What it needs

- The screenshot list and capture setup that Janissary's own docs use.
- A [browser attached to the tab](/user-documentation/advanced-agents/harness#giving-a-harness-a-browser). Without one, the task stops and asks you to relaunch the tab with `-b`.
- A clean working tree, with no uncommitted or untracked files.
- For some screenshots, a program installed on your machine. If it's missing, that screenshot is skipped and named in the report.

## Related tasks

- [`update-documentation`](/user-documentation/task-reference/update-documentation): write or correct pages, with their screenshots.
- [`screen-shot-feature`](/user-documentation/task-reference/screen-shot-feature): take pictures of a feature for its pull request.
