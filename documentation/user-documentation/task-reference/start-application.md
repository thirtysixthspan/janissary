# <code>start-application</code>

<img class="agent-float" src="/agents/demir-south-east.png" alt="" />

Build the code you have checked out, start the app, and leave it running with its own temporary data. Use it to try a change without touching your real settings or a copy of the app you already have open.

```
execute $janissary/ai/tasks/workspace/start-application.md [folder]
```

## What to give it

Nothing is required. You can add any of these:

- **A scratch folder** inside the project, such as `./temp/try-it/`, to hold the app's temporary data. The default is `./temp/start-application/`.
- **A work directory name**, for the folder inside the scratch folder where the app runs. Use one plain name with no slashes.
- **Seed instructions**, which say what files to put in that folder before the app starts.

Say which is which when you give a work directory name or seed instructions. For example:

```
execute $janissary/ai/tasks/workspace/start-application.md ./temp/try-it/ with the work directory name "demo" and these seed instructions: copy README.md into it
```

## What it does

1. Reads the project's instructions to learn how to build, start, and stop the app.
2. Creates a temporary home folder and work directory in the scratch folder.
3. Builds the current code, if it needs building.
4. Starts the app and waits for it to respond. If that fails, it tries once more.
5. Reports the address, or the command for a tool with no web page, and how to stop it.

It runs on its own and doesn't ask questions. It doesn't open a browser, try out the app, or run tests.

If your project has its own `ai/tasks/workspace/start-application.md`, the agent follows that instead.

## What it changes

<img class="agent-float left" src="/agents/fariz-south-east.png" alt="" />

It creates the scratch folder, with a `start-record.txt` file that [`stop-application`](/user-documentation/task-reference/stop-application) reads later. If Git doesn't already ignore the folder, the task adds a `temp/` line to your `.gitignore`. It changes no other tracked file, and doesn't commit anything or switch branches.

The app keeps running after the task ends. A web app is reachable only from your own machine, at `127.0.0.1`.

Some apps quit by themselves. Janissary does so about a second after its last browser window disconnects, so a refused connection later usually means it closed normally. The `Lifetime` line of the report tells you what to expect.

## When it stops

<img class="agent-float" src="/agents/malik-south-west.png" alt="" />

It starts nothing if the scratch folder already exists, because an earlier copy of the app may still be using it. Run `stop-application` on that folder first. It also stops if the project doesn't say how to start and stop the app, if the app can't be kept away from your real data, or if a web app can't be limited to your own machine.

If the app fails to start twice, the task reports what it printed and removes the scratch folder.

## Related tasks

- [`stop-application`](/user-documentation/task-reference/stop-application): stop the app and delete its temporary data.
- [`test-pull-request`](/user-documentation/task-reference/test-pull-request): start the app from a pull request and run its testing steps.
- [`find-bugs`](/user-documentation/task-reference/find-bugs): use the app to look for bugs.
