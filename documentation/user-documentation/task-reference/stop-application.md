# <code>stop-application</code>

<img class="agent-float" src="/agents/ahmed-south-west.png" alt="" />

Stop an app that [`start-application`](/user-documentation/task-reference/start-application) left running, and delete its temporary data. Use it when you've finished with the app, or to clean up after a run that ended badly.

```
execute $janissary/ai/tasks/workspace/stop-application.md [folder]
```

## What to give it

The scratch folder you gave `start-application`. If you didn't give one, leave it out and the task uses the same default, `./temp/start-application/`.

To keep the temporary data, say so when you run the task.

## What it does

1. Reads `start-record.txt` in the scratch folder to learn what was started and how to stop it.
2. Stops the app with the project's own stop command. An app that has already quit counts as stopped.
3. Deletes the scratch folder.
4. Reports whether the app stopped and whether the cleanup finished.

It runs on its own and doesn't ask questions. If there's no record, it assumes there's nothing to stop and only deletes the folder.

If your project has its own `ai/tasks/workspace/stop-application.md`, the agent follows that instead.

## What it changes

<img class="agent-float left" src="/agents/dogan-south-west.png" alt="" />

It deletes the scratch folder and everything in it, including logs and screenshots. Copy out anything you want to keep first. It doesn't remove anything outside that folder, edit a tracked file, or commit.

It stops only an app it can tie to that folder, so a copy you opened yourself keeps running.

## When it can't finish

If the app won't stop, or the agent can't tell whether a process belongs to this folder, it leaves the process alone. The report then says `Teardown: incomplete` and names what is still running. Your sandbox settings can also prevent the agent from stopping a process. In that case, stop it yourself.

## Related tasks

- [`start-application`](/user-documentation/task-reference/start-application): build and start the app.
