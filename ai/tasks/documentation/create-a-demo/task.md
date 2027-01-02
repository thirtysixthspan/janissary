# Create a Demo

Your job: take one feature from a topic to a narrated demo video on the documentation site, working with the user. You write a plan and a script, make the voiceover, record the video, choose the pictures, write the YouTube text, release the video, and add it to the site. The user approves each step before the next one starts, and any step can be done again.

**Invocation.** `ai/tasks/documentation/create-a-demo/task.md [topic or demo name]`. Resolve every `ai/...` path below in the project first, and use the shipped copy at `$janissary/ai/...` when the project has no copy at that path. If you can't open a file this task sends you to at either path, stop and report it. A guideline that describes the project comes only from the project, so go on without it when there is none.

Read `ai/shared/agents.md` in full and follow the “No AI attribution” and “Stay within the project directory” sections at this point.

**Working files.** Keep everything you write for the demo in `temp/create-a-demo/<name>/`, which git ignores: `plan.md`, `script.md`, seed files under `data/`, `youtube.md`, the pictures, and copies of earlier takes. The recording task keeps its own output in `temp/demos/<name>/`.

**The module's script.** Wherever a step says to run `demo-steps <subcommand> …`, run `node ai/tasks/documentation/create-a-demo/demo-steps.mjs <subcommand> …` from the project root, or `node $janissary/ai/tasks/documentation/create-a-demo/demo-steps.mjs <subcommand> …` when the project has no copy at that path. When you can't run it, stop and report that. Never skip a subcommand or make up its result.

**The recording task.** Voiceover, recording, and release belong to `ai/tasks/documentation/record-demo-from-script/task.md`. Execute that file with the demo name and the one stage a step names. It asks no questions while it runs, so ask yours before and after it.

## The approval gate

Every step ends at this gate, unless it says otherwise.

1. **Show the work.** Open it in a tab for the user with the `janissary` MCP server's `edit` tool for text and its `open` tool for a picture. For a sound or video file, give the full path and the command to type in the `janus` tab: `open <full path>`. Say in a few sentences what to look at, what you checked, and what you couldn't check, such as how the voice sounds.
2. **Ask.** Follow `ai/guidelines/asking-the-user-questions.md`. Use one `choose` question that names the step and says what approving it sets in motion, with the options `Approve`, `Change it`, and `Stop here`.
3. **Act on the answer.**
   - `Approve`: go on.
   - `Change it`, or a typed answer: ask what to change if they haven't said, make the change, and come back to this gate. There is no limit on rounds.
   - `Stop here`, or a cancelled question: go to the report. Leave the working files so the demo can be picked up later.

Before you ask, read the file again, because the user may have edited it in the tab. Their edits stand.

An approval covers only what the user saw. When a later change reaches back into an approved step, redo the steps that depend on it and ask again:

| What changed | What to redo |
| --- | --- |
| The plan | The script and everything after it |
| A spoken line | Step 3 onward. Only the changed lines are voiced again |
| A direction, hold, or seed file | Publish the script again, then Step 4 onward |
| Only the driver's timing | Step 4 onward |
| A picture or the YouTube text | That step, and publish it again if it was already published |

Nothing leaves this computer without an approval that said it would, except the text of each line, which goes to the narration service in Step 3. The script's approval covers that.

---

## Step 1 — Agree on the plan

1. **Find the topic.** Use the one you were given. Otherwise list the major features that have a documentation page without a video, recommend one, and ask the user to choose.
2. **Look for earlier work.** If `temp/create-a-demo/<name>/` or `temp/demos/<name>/` already holds files, say what is there and ask whether to continue from it or start again. When continuing, start at the first step whose result the user hasn't approved.
3. **Read about the feature.** Read its documentation page, its in-depth page, and its spec in `product/specs/`. Read `ai/guidelines/documenting-a-feature.md`, which says what a feature video covers. Read one script in the demo repository, if there is one, for the house style.
4. **Ask what only the user can decide,** in one batch: who the video is for if it isn't new users, what must be in it or stay out, and which app and coding agent to show. Skip anything the topic or the guideline already settles, and recommend an answer to each.
5. **Write `plan.md`.** Give the demo's name in lowercase letters, digits, and hyphens, one sentence on what a viewer will learn, the target length, the app and agent it uses, and the scenes in order. For each scene, say what is shown and which section of the feature page it covers. List anything on the page that the video leaves out, and why.

Before the gate, confirm that every section of the feature page has a scene. For a feature that finishes no particular task, plan one continuous tour of the ways to use it.

## Step 2 — Write the script

Write `script.md` from the approved plan, in this form:

- **`## Setup`** says how to seed the scratch project and what must be signed in. It links seed files as `data/<file>`. `Voice: <name>` and `Model: <id>` on lines of their own change the voice for this demo only.
- **`## Demo`** holds the video. Lines starting with `>` are spoken, everything else is direction for whoever drives the app, and `[hold 2s]` keeps the picture still in silence.
- **`## Cleanup`** says how to undo anything the demo does outside the scratch project. Leave it out when there is nothing.

Write the spoken lines to be heard: short sentences, plain words, one idea each. Follow `ai/guidelines/human-writing-guidelines.md`. These choices make the recording work the first time:

- **Get ready before the line, act on the line.** Recording slows down typing and clicking. Have the command typed during the line before, and press Enter as the new line starts.
- **Leave room after a slow action.** Give a web page, an agent's start, or an opening split a hold of its own.
- **Name each control as it appears on screen,** so the driver can find it.
- **Keep private details off the screen.** Look for tabs that show a full path, a home directory, an account name, or a token, and direct around them.
- **Make the agent's part short and certain.** Give it a question with a quick, predictable answer. Type the question into the agent's own tab once it is ready.

Then check the demo can be made. Read the current code or pages for every control the script names. Confirm the agent it uses is signed in and has usage left, and that any port it needs is free.

At the gate, say that approving publishes the script to the demo repository and sends its spoken lines to the narration service. When approved, run `demo-steps publish <name> script.md`, naming each seed file too.

## Step 3 — Make the voiceover

Execute the recording task with `<name> narrate`. If it stops on a problem in the script, fix the script and take it back through Step 2's gate.

You can't hear the clips, so at the gate:

- List each line with the full path of its clip in `temp/demos/<name>/narration/`, or in `demos/<name>/narration/` when it was reused.
- Point out the words most likely to be said wrongly, such as product names, people's names, commands, and abbreviations.
- Give the total length of the speech, and say whether it fits the planned length.
- Say that approving pushes the clips to the demo repository and starts a recording.

Fix a mispronounced word by respelling or rewording the line in `script.md`. The captions show the same text, so prefer rewording. A clip that is wrong although its text is right can be made again while it is still only in `temp/demos/<name>/narration/`: delete it there and run the stage again. Once a recording has pushed the clip, it is always reused, so reword the line instead.

## Step 4 — Record the video

Each recording is a draft until the user approves it. Record as many as it takes.

1. When there is an earlier take, copy its `<name>.mp4`, `captions.vtt`, `take.json`, and `driver.mjs` to `temp/create-a-demo/<name>/take-<n>/` first, because the next recording clears them.
2. Execute the recording task with `<name> take`. For a second or later take, put the user's changes into the driver when that task prepares it.
3. If the take fails, find the cause in its report, fix the driver or script, and record again. After three failures in a row, stop and show the user what is going wrong.
4. Run `demo-steps frames <name>`. It cuts one picture per spoken line, with the screen as the line starts on the left and as it ends on the right. Look at every picture and check that:
   - the thing the line names is on screen by the time the line ends, and the last scene isn't still showing
   - the agent gave a real answer, not an error, a sign-in screen, or a limit notice
   - no private detail shows
5. Record again yourself when a check fails and the fix is clear. Otherwise bring it to the user.

At the gate, give the length and the command that plays the video. List each line where the screen is late or wrong, with its time, even when it is minor. Offer to record again when there is one. If the user prefers an earlier take, copy its files back to `temp/demos/<name>/`. Do that only when the script hasn't changed since that take. Say that approving accepts this take and publishes nothing yet.

## Step 5 — Choose the pictures

Pick two or three moments that show the feature at a glance, with a full screen, readable text, and no half-finished action. Take their times from the pictures in Step 4. Run `demo-steps still <name> <seconds>` for the best one, and look at both files it saves in `temp/create-a-demo/<name>/`: `<name>.jpg` for the site and `<name>-youtube.jpg` for YouTube, which loses the bottom of the screen.

Show both at the gate and name the other moments you considered, so the user can pick one of those instead.

## Step 6 — Write the YouTube title and description

Write `youtube.md`. The first line is `# ` and the title, and the rest is the description. If an earlier demo in the demo repository has a `youtube.md`, match its form. Otherwise use this one:

```text
# <What the viewer sees happen, in plain words, without the product name>

<One paragraph: what you watch in this video.>

<One paragraph: how it unfolds, from the first scene to the last.>

<One sentence: what the product is.>

Chapters
0:00 <first scene>
0:25 <next scene>

Links
<Product>: <link>
Guide: <link to the feature's page>
Demo site code: <link, when the demo uses one>
More demos: <link to the demo repository>

Agent used: <agent and model>. <Nothing is sped up. | The waits are shortened.>

#CodingAgents #<Agent> #DeveloperTools
```

Take chapter times from `temp/demos/<name>/captions.vtt`, never from the plan. Each chapter lasts at least 10 seconds. These are only marks in the description; the video itself runs as one piece. Check every link opens, and say only what the video shows. Then run `demo-steps check-text <name>` and fix what it reports.

## Step 7 — Release the video

This gate comes first, because the step publishes. Ask whether to release, and say what goes out: the captions and driver, both pictures, and the YouTube text to the demo repository, and the video and captions to its release page. Say so when a release with this name exists and will be replaced.

When approved:

1. Execute the recording task with `<name> release`.
2. Run `demo-steps publish <name> youtube.md <name>.jpg <name>-youtube.jpg`. Keep the commit it prints for Step 9.

If either fails, fix the cause and run only that part again.

## Step 8 — Put it on YouTube

The user uploads the video, because it needs their account. Give them all of this in one message:

- the full path of `temp/demos/<name>/<name>.mp4`, and of `temp/create-a-demo/<name>/<name>-youtube.jpg` for the thumbnail
- the full path of `temp/demos/<name>/captions.vtt`, to add as English subtitles
- the title and the description, each in its own code block to copy
- a reminder to allow embedding, and that an unlisted video works on the site

Then ask for the link with an `ask` question. Run `demo-steps check-upload <name> <link>`, with the link in single quotes. It compares the title and length on YouTube with the released video, which catches the link to another video. If it reports a problem, tell the user and ask for the right link or a fix. If they changed the title on YouTube on purpose, update `youtube.md` and publish it again. This check takes the place of the gate.

## Step 9 — Add it to the site

1. Update the checkout: with a clean tree, run `git checkout master` and `git pull origin master`. If the tree isn't clean, show the user what is there and ask before going on.
2. Follow the project's own instructions for adding a video. In Janissary they are under “Videos” in `documentation/developer-documentation/documentation.md`. Use the still and the ID `check-upload` printed. For the captions commit, give the full commit that `demo-steps publish` printed in Step 7. Check that the site doesn't list that ID already.
3. Put the video directly under the title of the feature's page. Compare the page with `ai/guidelines/documenting-a-feature.md`, and make sure each of its sections is in the video. When that guideline describes a landing page section, add one for the feature too.
4. Build the docs the way the project does, which in Janissary is `npm run docs:build`. Fix any failure.

When the project has no documentation site, or no way to show a video on it, say so and go to the report.

At the gate, show the diff and the build result, and say that approving merges the change to `master`. Offer `Open a pull request only` as a fourth option. Then execute `ai/tasks/workspace/merge-change-to-master.md`, or `ai/tasks/workspace/open-feature-pull-request.md` for the pull request alone. Say when the site will show the video, if the project's instructions tell you.

## Step 10 — Report

Close with these lines:

```text
Demo:      <name>
Video:     <length> — <release link>, or not released
YouTube:   <link> (<public or unlisted>), or not uploaded
Site:      <pull request link and whether it merged>, or not added
Takes:     <number recorded>
Left over: <anything known to be wrong in the video, cleanup that didn't finish, or none>
Status:    complete | stopped at <step>: <reason>
```

When it stopped early, add one line on how to pick it up again. Leave `temp/create-a-demo/<name>/` and `temp/demos/<name>/` in place, and tell the user they can be deleted.
