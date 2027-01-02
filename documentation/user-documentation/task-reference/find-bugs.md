# <code>find-bugs</code>

<img class="agent-float" src="/agents/orhan-south-east.png" alt="" />

Run your app, compare what it does with what its functional specs promise, and record every bug the agent can reproduce. Use it to check features you changed recently, or to test a few specs by name. It records bugs and never fixes them.

```
execute $janissary/ai/tasks/research/find-bugs.md [spec-name ...]
```

## What to give it

Add one or more spec names from `product/specs/`, with or without `.md`, to test only those:

```
execute $janissary/ai/tasks/research/find-bugs.md editor-tab file-navigator-tab
```

With no names, the task picks up to five specs, starting with the most recently changed. It breaks ties in favor of the features people use most. If any name you give is unknown, the task stops before building and lists the names you can use.

## What it does

1. Prepares the workspace, then records which branch and commit it's testing.
2. Builds and starts a separate copy of the app with scratch data, reachable only from your own machine.
3. Works through each selected spec: normal use, edge cases, and errors. It uses the attached browser for a web app and runs the commands directly for a terminal tool.
4. Reproduces each problem again, then looks for the cause in the code.
5. Checks the bugs backlog for duplicates and records what's new.
6. Stops the app and deletes the scratch data.

It runs on its own and doesn't ask questions. It never uses your real data or an app session you have open. If your project has its own tasks for preparing the workspace or for starting and stopping the app, it uses those instead of the ones that come with Janissary.

## What counts as a bug

<img class="agent-float left" src="/agents/fariz-south.png" alt="" />

A bug is recorded only when the agent saw it happen in the running app and could make it happen again. A suspicious piece of code it never saw fail goes in the report as a note, and so does a spec that contradicts itself.

A failure the environment could have caused isn't recorded as a bug either. Examples are a port already in use, a missing credential, or something the [sandbox](/user-documentation/advanced-agents/workspacing) blocks. If the app won't start, the task retries once. It records a bug only when the environment can't explain the failure and a spec clearly promises the behavior.

Some promised behavior may be out of reach, such as a feature that needs a remote host. The report lists it as not tested, with the reason.

## What it records

New bugs go at the end of `development` in `product/backlog/bugs.md`. Each one has:

- a one-sentence description
- `Severity` and `Risk` scores out of 10
- the evidence: the spec's promise, steps to reproduce, expected and actual results, and the cause if it was found
- what happens if nobody fixes it

If a bug is already listed, the task adds only the evidence that entry lacks. It never edits an entry under `declined` or lists that bug again. A run makes at most 10 changes to the backlog, counting both new bugs and added evidence. Anything beyond that appears in the report.

Look through the new entries and move the ones you want fixed to `ready`. That's where [`fix-a-bug`](/user-documentation/task-reference/fix-a-bug) looks.

## What it changes

Only `product/backlog/bugs.md`, plus one line in `.gitignore` if your project doesn't already ignore its `temp/` folder. The task makes one commit and pushes it straight to the branch the workspace was prepared on, normally `master`. There's no pull request. The `.gitignore` line is committed even when no bugs turn up. With nothing to record, there's no commit.

If it finds a change in the working tree that it didn't make, it leaves that change alone, doesn't commit, and tells you.

## When it stops

<img class="agent-float" src="/agents/cavus-south-west.png" alt="" />

The task stops before building if the specs folder, the bugs backlog, or the attached browser is missing. It also stops if the dependency check finds a known malicious package or can't finish.

If the browser is lost partway through, the agent tries to reconnect once, unless the browser won't be coming back. When that fails, testing ends. The task still records the bugs it confirmed, shuts the app down, and lists the rest as not tested.

## What it needs

- Specs in `product/specs/` and a `product/backlog/bugs.md` file.
- A harness tab with an [attached browser](/user-documentation/advanced-agents/harness#giving-a-harness-a-browser). Every harness gets one unless you started it with `--no-browser` or cleared **E2E browser** in the New harness dialog. This applies even if your project has no web interface.
- A project the agent can build and run locally.

## Related tasks

- [`fix-a-bug`](/user-documentation/task-reference/fix-a-bug): fix a bug once it's under `ready`.
- [`test-pull-request`](/user-documentation/task-reference/test-pull-request): test one pull request in the browser instead of the whole app.
- [`start-application`](/user-documentation/task-reference/start-application) and [`stop-application`](/user-documentation/task-reference/stop-application): the tasks it uses to run the app.
