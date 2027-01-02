# <code>create-a-demo</code>

<img class="agent-float" src="/agents/bilal-south-east.png" alt="" />

Turn one feature into a narrated, captioned demo video, working with an agent step by step. It writes the script, makes the voiceover, records the app, and helps you put the video on YouTube and your documentation site. You approve each step before the next one starts.

```
execute $janissary/ai/tasks/documentation/create-a-demo/task.md [topic or demo name]
```

## What to give it

Name the feature you want to show. With no topic, the task lists the major features that have a documentation page but no video, recommends one, and asks you to choose. If you give the name of a demo you started earlier, it offers to continue from the first step you haven't approved.

It then asks what only you can decide, such as who the video is for, what must be in it, and which app and coding agent to show.

## How approval works

After each step, the agent opens its work in a tab or gives you the command to play it. Then you choose:

- **Approve** to go on. The question says what approving sets in motion.
- **Change it** to say what's wrong. There's no limit on rounds.
- **Stop here** to finish for now. Your files stay, so you can pick the demo up later.

You can edit the plan, script, and YouTube text yourself in the tab before you answer, and your edits stand. If a later change affects something you already approved, the agent redoes the steps that depend on it and asks again. Changing one spoken line makes a new voice clip for that line only.

## The steps

<img class="agent-float left" src="/agents/selim-south.png" alt="" />

You and the agent go through these in order:

1. **Plan.** The scenes, the length, and what a viewer will learn.
2. **Script.** The spoken lines, the directions, and the sample data. Approving it publishes the script to your demo repository and sends the spoken lines to the narration service.
3. **Voiceover.** One clip per line. The agent can't hear them, so listen for names, commands, and abbreviations said wrongly.
4. **Recording.** The agent drives the app and records it. It looks at a picture from the start and end of every line, and checks that the right thing is on screen and nothing private shows. Ask for as many takes as you like. You can go back to an earlier one if the script hasn't changed since.
5. **Pictures.** A still image for your site and a thumbnail for YouTube.
6. **YouTube text.** A title and a description with chapters.
7. **Release.** The video and captions go to your demo repository's release page.
8. **YouTube.** You upload the video, because it needs your account. The agent gives you the files and text, then checks that the link you send back is the right video. Allow embedding. An unlisted video works too.
9. **Your site.** The agent puts the video at the top of the feature's page and builds the docs. You choose whether to merge the change or only open a pull request.

## What it changes

<img class="agent-float" src="/agents/orhan-south-east.png" alt="" />

Nothing is published without an approval that says it will be. These are the places it writes to:

| Where | What | When |
| --- | --- | --- |
| Your computer | Working files in `temp/create-a-demo/` and `temp/demos/`, which git ignores | Throughout |
| Your demo repository | The script and sample data | After you approve the script |
| Your demo repository | The voice clips | After you approve the voiceover |
| Your demo repository | The captions, recording steps, pictures, and YouTube text | After you approve the release |
| The repository's release page | The video and its captions. A release with the same name is replaced | After you approve the release |
| Your project | The video on the feature's page | After you approve the site change, by a merge into `master` or an open pull request |

When the demo is done, you can delete its two working folders.

## What it needs

- A demo repository on GitHub. By default it's your project's name with `-demos` added, under the same owner. To use another one, add `"demos": { "repository": "owner/name" }` to `.janissary/config.json` and restart Janissary. Create the repository first, and give your project's GitHub token read and write access to it.
- An ElevenLabs key, set up as described for [`tts`](/user-documentation/command-reference/tts).
- `ffmpeg` and `ffprobe` installed.
- A [browser attached to the tab](/user-documentation/advanced-agents/harness#giving-a-harness-a-browser).
- The coding agent you want to show, signed in and with usage left.
- A YouTube account for the upload.

If your project has no documentation site, the task skips that step and finishes with its report.

## When it stops

It stops when you choose **Stop here**. After three failed recordings in a row, it stops recording and shows you what's going wrong. The report says how to pick the demo up again.

## Related tasks

- [`record-demo-from-script`](/user-documentation/task-reference/record-demo-from-script): build and release a video from a finished script, with no questions. This task uses it for the voiceover, recording, and release.
- [`update-documentation`](/user-documentation/task-reference/update-documentation): write or correct the feature's page first.
- [`merge-change-to-master`](/user-documentation/task-reference/merge-change-to-master): the merge step at the end.
