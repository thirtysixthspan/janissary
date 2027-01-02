# <code>record-demo-from-script</code>

<img class="agent-float" src="/agents/tahir-south.png" alt="" />

Build a narrated, captioned demo video from a finished script and release it, without answering any questions. Use it to remake a video after the app changes. To write a new script, or to approve each step, use [`create-a-demo`](/user-documentation/task-reference/create-a-demo) instead.

```
execute $janissary/ai/tasks/documentation/record-demo-from-script/task.md <name> [stage]
```

## What to give it

Give the demo's name, which is its folder in your demo repository. That folder must hold a `script.md`. If the name is missing or unknown, the task stops and lists the demos you have.

Without a stage, it does the whole build and publishes the video. Add a stage to do only part of it:

| Stage | What you get | What it publishes |
| --- | --- | --- |
| `narrate` | The missing voice clips | Nothing |
| `take` | A finished video to watch on your computer | The voice clips |
| `release` | The video you already recorded, released | The captions, recording steps, and video |

## What it does

1. Prepares the workspace and gets the latest version of your demo repository.
2. Checks the script, then makes a voice clip for each line that doesn't have one. Clips for unchanged lines are reused.
3. Works out how to drive the app. It starts from the steps saved with the last released video, if there are any, and updates them to match the script and the current app.
4. Starts a separate copy of your app with the script's sample data, records it once, and stops it.
5. Puts the video together with its narration and captions, and releases it.
6. Follows the script's cleanup instructions, such as closing a pull request the demo opened. It only touches things this recording created.

## The script

<img class="agent-float left" src="/agents/mahir-south-west.png" alt="" />

A script is a Markdown file with up to three sections. `Setup` says how to prepare the sample project, `Demo` holds the video itself, and `Cleanup` says what to undo afterward. In `Demo`, this is how each kind of line is read:

```md
> This line is spoken.

Type the command, then press Enter.

[hold 2s]
```

Lines starting with `>` are narration. Plain text tells the agent what to do in the app. `[hold 2s]` keeps the picture still in silence. To change the voice for one demo, put `Voice: <name>` or `Model: <id>` on a line of its own in `Setup`.

## What it changes

<img class="agent-float" src="/agents/aslan-south-west.png" alt="" />

In your project, it writes only to `temp/` and to `demos/`, a copy of your demo repository. Git ignores `demos/`. If that copy has changes you haven't committed or pushed, the task stops before building. The finished video is in `temp/demos/`, in a folder with the demo's name. Each new build clears that folder except for the voice clips, so copy a video you want to keep.

A whole build commits and pushes to your demo repository without asking: the voice clips before recording, then the captions and the steps that drove the app. The video goes to that repository's release page. The task doesn't open a pull request or add the video to your site.

## When it stops

Any failed step stops the build before the release, and the report names the step. The app copy is stopped first, and whatever was made stays in `temp/demos/`. Voice clips pushed before the failure stay in your demo repository.

It records only once per run. If a recording fails, fix the cause and run the task again. If only the cleanup fails, the video is still released and the report lists what's left.

## What it needs

- A demo repository on GitHub that your project's token can read and write. By default it's your project's name with `-demos` added, under the same owner. To use another one, add `"demos": { "repository": "owner/name" }` to `.janissary/config.json` and restart Janissary.
- An ElevenLabs key, set up as described for [`tts`](/user-documentation/command-reference/tts). Only a whole build and the `narrate` stage use it.
- `ffmpeg` and `ffprobe` installed.
- A [browser attached to the tab](/user-documentation/advanced-agents/harness#giving-a-harness-a-browser).
- Janissary itself or another local web app to record.

## Related tasks

- [`create-a-demo`](/user-documentation/task-reference/create-a-demo): plan, write, record, and publish a demo with your approval at each step.
- [`start-application`](/user-documentation/task-reference/start-application): how the app copy is started.
- [`stop-application`](/user-documentation/task-reference/stop-application): how it's stopped.
