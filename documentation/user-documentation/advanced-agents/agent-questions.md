# Agent questions

<img class="agent-float" src="/agents/hamza-south-west.png" alt="" />

An agent can pause what it's doing and ask you something, then wait for your answer before it goes on. You can ask the same kind of question yourself, from any tab's command line:

```
question ask "Deploy to staging first?"
question approve "Keep the existing config?" yes no
question choose "Choose a release" --default stable stable --description "Stable release" beta
question pick "Which sections should the plan cover?" --max 2 --default Intro Intro Conclusion Tests
question batch --id release choose "Release?" stable beta --id notes ask "Notes?" --default "Draft notes"
```

`question ask "<question>"` opens a panel with a text field, for a free-text answer. `question approve "<question>" <option> [<option> …]` opens a panel with one button per option, for a single choice. `question choose "<question>" [--default <label>] <option> [--description <text>] ...` opens a panel with one radio per option, a short description under any option that has one, and a field for your own answer. `question pick "<question>" [--max <n>] [--default <label>]... <option> [--description <text>] ...` opens a panel with one checkbox per option, descriptions like `choose`, and a `Type your own answer` row. `question batch --id <id> <kind> "<question>" ... [--id <id> ...]` asks several questions in one panel, one step at a time. Quote the question. Quote any option or description that contains spaces too.

## How an agent asks

When an agent puts one of these commands inside a final fenced block whose info string is exactly `janissary`, Janissary removes the command from the visible reply, opens the panel, and holds the agent's turn until you answer. Your answer comes back to the agent as command output in its next turn.

A bare `question ask`, `question approve`, `question choose`, `question pick`, or `question batch` line at the end of a reply is prose, not a command. It ends the turn without opening a panel.

The labelled block must hold exactly one `question` command. Zero or more than one command in the block draws the shared correction instead of ending the turn.

A malformed command returns usage text instead of opening a panel:

```
Usage: question ask "<question>"
       question approve "<question>" <option> [<option> …]
       question choose "<question>" [--default <label>] <option> [--description <text>] ...
       question pick "<question>" [--max <n>] [--default <label>]... <option> [--description <text>] ...
       question batch --id <id> <kind> "<question>" ... [--id <id> ...]
```

You can type the same five commands on any tab's command line, with the same syntax, validation, and cancellation. A malformed command typed that way returns the usage text to the command line and opens no panel. When your answer settles, the terminal on the tab you typed it on shows the typed command once and the exact answer text once beneath it, with no reply on any other tab. Cancellation writes `Question cancelled.` there.

## Choose one option

`question choose` asks for one selection from a list. Put `--default` right after the question to preselect an option by its exact label:

```
question choose "Choose a release" --default stable stable --description "Stable release" beta
```

`--description` attaches to the option just before it. Repeat it to describe different options, but don't use two for the same option. If a label starts with `--`, introduce it with `--option` because quoting a flag doesn't escape it:

```
question choose "Pick a mode" --option --verbose fast
```

A malformed `question choose` returns the usage text above and opens no panel. That covers a repeated `--default`, a flag with no value, an unknown flag, a `--description` with no option before it, a blank `--description`, a second `--description` for the same option, a default that isn't one of the labels, and two options with the same label. The same `--description` and `--option` rules apply to `question pick`.

## Pick several options

`question pick` asks for any number of selections from a list. Put `--max` and each `--default` before the first option:

```
question pick "Which sections should the plan cover?" --max 2 --default Intro Intro --description "Introduction" Conclusion Tests
```

`--max <n>` takes a whole number of at least 1 and may be given once. It caps how many labels you can submit. Each `--default <label>` names one option label exactly and may be repeated, up to the cap when one is set. A `--max` above the option count is accepted and imposes no effective cap.

The pick panel shows one checkbox per option, with a short description beneath an option that has one. It ends with a `Type your own answer` row with its own checkbox and text field. The question names the checkbox group for screen readers, without a second visible copy above the options. When a cap is set, the panel shows `Choose up to <n>.` and hides **Select all** if the cap is below the option count. **Clear all** is always shown.

The footer below the options is pinned. It carries **Select all** and **Clear all** at its left, on the same row as **Submit** and **Cancel**, which stay at its right. **Select all** checks every option label and clears the typed alternative. **Clear all** unchecks every label and clears the typed alternative. Checking `Type your own answer` clears every checked label. Checking a label clears the typed alternative's checked state and leaves its text in the field. If you check more labels than the cap, **Submit** stays disabled until you are back within the cap.

Checked labels reach the agent as compact JSON array text such as `["Intro","Conclusion"]`. Submitting nothing checked reaches it as `[]`. A typed alternative reaches it as its plain trimmed text. If `Type your own answer` is checked and the typed text is blank or whitespace only, the answer is `[]` just as nothing checked does.

A malformed `question pick` returns the usage text above and opens no panel. That covers a blank question, zero options, a blank or duplicate label, the reserved label `Type your own answer`, an unknown flag-shaped token, a blank `--description`, a `--max` or `--default` after the first option, a `--max` that is not a whole number of at least 1, a repeated `--max`, an undeclared or repeated `--default`, and more `--default` labels than `--max`.

## Ask several questions in one batch

`question batch` asks several questions in one panel. Each segment begins with `--id`, then one of `ask`, `approve`, `choose`, or `pick` and that kind's arguments:

```
question batch --id release choose "Release?" stable beta --id notes ask "Notes?" --default "Draft notes"
```

An `ask` segment may also carry `--default <text>` after its question. That text prefills the step's text field and is submitted unless you change it. An id must be non-blank and unique within the batch. A label, description, or default introduced by `--option`, `--description`, or `--default` may literally spell `--id` without starting the next segment. A question's text, or an `approve` option, may itself be `--option`, `--description`, `--default`, or `--max` without ending its segment. An unescaped `--id` still starts the next segment.

A malformed batch returns the usage text above and opens no panel. That covers no segments, a missing, blank, or duplicate id, and an invalid segment.

The batch panel is titled `Question <n> of <total>` for the step shown. The footer carries **Back**, **Next**, and **Cancel** in that order, with **Next** labelled **Submit** on the last step. A `pick` step also places **Select all** and **Clear all** at the left of that footer row, before **Back**. **Back** is disabled on the first step, and **Next** and **Submit** stay disabled until the current step can be submitted. Going **Back** shows answers already given.

Leaving a step with **Next** or **Back** saves it. Typing alone does not. **Submit** sends the whole batch once. The answer is one compact JSON object keyed by question id, such as `{"release":"stable","sections":["Intro"],"notes":"ship it"}`. Ids are exact keys, so an id such as `__proto__` settles like any other name. Within that object, a `pick` value is an array of checked labels, or plain trimmed text when a typed alternative is the answer, and every other kind is a string. A batch of one question uses the same id-keyed object form, never a bare value.

## The choice panel

A choice panel shows one radio per option, with a short description under any option that has one, plus a **Type your own answer** field. The question names the radio group for screen readers, without a second visible copy above the options. An option is selected at the start only when the caller supplied a default. With no default, no option is selected, and **Submit** stays disabled until you select an option or type an answer. The answer you type is trimmed before it goes back to the agent. Only **Submit** and **Cancel** sit in the pinned footer below the form. The options, their descriptions, and the typed-answer field stay with the question.

In a batch `choose` step, typing into the typed-answer field selects `Type your own answer`, so the typed text is submitted for that step instead of any previously selected label.

If you switch to another tab and back, a half-made choice, a half-made pick, and typed text in those panels are cleared. Each free-text question has its own answer draft, though. A refresh that keeps the same question visible preserves its draft and current focus. When a new free-text question takes over the visible panel on the same tab, its answer field starts empty and takes keyboard focus.

## Where the panel appears

The panel opens on the tab that asked the question and stays tied to that tab as you switch away and back. A single question's panel has no title. A batch's panel is titled `Question <n> of <total>`, as above. The question text appears word for word. It doesn't block the rest of the app: it's non-modal, so you can keep typing in other tabs, switch away, or use any other control while it's still waiting for you.

In the centre strip, only the current tab's question or batch appears, and it appears just once. A docked plugin tab behaves differently: its selected body shows its own question or batch, even before the agent has replied. That body needs no terminal and no command bar to show the panel.

<img class="agent-float left" src="/agents/mahir-south-east.png" alt="" />

The panel normally fits the tab body at the smallest equal percentage of its width and height that shows all its content plus a small spacing allowance. The question body does not scroll at that size, and the title and controls stay in place. A batch refits to each step as soon as **Next** or **Back** shows it, so a step with different controls is sized for its own content. When the content cannot fit at the largest fitted size, such as a short docked sidebar or a question with many options, the panel fills the tab body instead and scrolls as a whole. A scroll bar appears only in that full-body case.

Switch to a different entry in the sidebar and the old body's question or batch disappears. Select the original entry again and one that is still pending comes back. Answer or cancel a question and it goes away for good.

Your answer and **Cancel** always go to the tab and question that asked, not to whichever tab is in the centre.

Every form includes **Cancel**.

## Batch drafts

A batch keeps its current step and the answers saved so far on the server. Switching away and back, or reloading the page while the batch is pending, returns to that step with those answers intact. A later server snapshot does not overwrite text you are still entering on the current step. Showing a different batch starts a fresh panel for that batch. Text typed on a step that was never left with **Next** or **Back** is discarded when the panel mounts again. A step left with **Next** or **Back** while it has no answer is removed from the saved answers rather than keeping an earlier value. Progress saved for a batch that is no longer pending, or for a step outside it, changes nothing and reports no error. A server restart clears the saved progress.

## Keyboard focus

When a panel opens, focus starts by kind. A free-text panel focuses its text field. An approval panel focuses **Cancel**. A choice panel focuses **Submit** when a default is selected and the first option otherwise. A pick panel focuses **Submit** when a default is checked and the first checkbox otherwise.

In a batch, focus follows the current step's kind after each **Next** or **Back**. An `ask` step focuses its text field. An `approve` step focuses its first radio. A `choose` or `pick` step focuses its **Next** or **Submit** button when a default or saved answer is selected and that button is enabled, and its first option otherwise.

In a free-text or approval panel, `Tab` and the right arrow move focus forward through the buttons (each option, or **Submit**, then **Cancel**), wrapping back to the first button at the end. `Shift+Tab` and the left arrow move backward the same way. In the text field, `Shift+Tab` jumps to **Cancel**.

In a choice panel, `Tab` and `Shift+Tab` wrap among the radios, the typed-answer field, **Submit** when it's enabled, and **Cancel**. Arrow keys move and select radios while focus stays in the radio group. `Space` or a click on **Type your own answer** moves focus to its text field, and typing there selects that choice. `Enter` submits a valid answer and does nothing while **Submit** is disabled.

In a pick panel, `Tab` and `Shift+Tab` wrap through the checkboxes, the `Type your own answer` field, **Select all** when shown, **Clear all**, **Submit** when it's enabled, and **Cancel**. Arrow keys add no navigation between checkboxes. `Space` toggles the focused checkbox, and `Space` or a click on `Type your own answer` moves focus to its text field. `Enter` submits only while **Submit** is enabled.

In a batch, `Tab` and `Shift+Tab` wrap through the current step's controls and the enabled footer controls. `Enter` presses **Next**, or **Submit** on the last step, only while that button is enabled. Holding the key down and letting it repeat advances the batch at most once. An `Enter` that commits an input method candidate presses neither. In a batch `choose` or `pick` step, a click or `Space` on `Type your own answer` moves focus to that step's typed-answer field, and an arrow-key selection leaves focus in the control group.

Inside a panel, `Tab` and `Shift+Tab` cycle the panel's controls instead of moving to the next application section. Pressed outside the panel, `Shift+Tab` still moves through application sections as usual.

If you switch to a tab that already has a pending free-text or approval question, focus jumps straight to that panel's **Cancel** button. That takes priority over the opening focus above. A pending `choose` or `pick` question is the exception: the form's own rule applies instead. A pending batch is the same exception: neither **Cancel** nor the harness terminal or command line takes focus, and the batch step rule applies instead. One case overrides that exception. When a focused close control in the nested strip closes its child and is removed, focus returns to the pending panel's **Cancel** button for the current displayed tab, whatever kind the question is. When the displayed tab is the secondary split-pane tab, focus instead returns to that tab's terminal.

When a question or batch on the current harness tab resolves while focus is inside the panel, focus returns to that harness tab's terminal. This applies to answers, cancellations, and withdrawals. If focus had already left the panel, it stays where you moved it.

`Escape` cancels a free-text, approval, choice, or pick question, or the whole batch. An `Escape` that dismisses an input method candidate does not cancel it, and text already typed stays in the field.

## One question at a time per tab

A tab can only have one pending question or batch visible. If the same tab asks a second question before the first is answered, the second one waits and only appears once you resolve the first. A batch occupies one place in that queue. It waits behind an earlier question or batch on the same tab, and a later question or batch waits behind it. Different tabs can each have their own pending question at the same time, independent of one another.

A submitted batch settles as a whole. An answer that leaves a question unanswered, names an unknown id, or carries a value that fails that question's kind check is refused, and the batch stays pending with no partial answer delivered.

Questions live only in memory for the running session. They're not saved, and a new launch doesn't bring back anything that was still pending.

## Notifications

If a question opens while you're working in a different tab, Janissary records `Question from <tab>` in the [notifications](/user-documentation/tab-types/notifications) queue. The name is the one the asking tab shows in the tab strip, and clicking it in the feed takes you to that tab. Nothing is recorded if you're already looking at the tab that asked. A question that waited behind another is checked the same way when it comes up.

A batch counts as one pending entry. Registering it records exactly one `Question from <tab>` notification and one unread badge, never one per question. Saving batch progress records no notification and no unread badge.

When no feed is on screen, the line appears as a short toast instead. Three notifications inside ten seconds dock the feed on the right.

You can't switch this line off. The background events have their own toggles under `events` in `notifications.json`, but a question doesn't. The desktop banner and the sound are separate, and you can change them. By default a question raises a banner and plays the warning sound. To quiet both, set the `question` entry in `.janissary/notifications.json`:

```json
{
  "alerts": {
    "question": { "desktop": false, "sound": "none" }
  }
}
```

The `osNotifications` and `terminalBell` master switches still apply. [Desktop banners and bell sounds](/user-documentation/tab-types/notifications#desktop-banners-and-bell-sounds) covers the choices.

## Cancelling a question

<img class="agent-float" src="/agents/ahmed-south.png" alt="" />

Clicking **Cancel**, pressing `Escape` in the panel, closing the tab that asked, or shutting down the server all resolve a pending question the same way: the agent gets back `Question cancelled.` as the command's result. A batch settles the same way as a whole: every one of its questions is cancelled together.

Resetting the tab's [ACP connection](/user-documentation/advanced-agents/acp-agent) with `ask reset` cancels questions the same way. It cancels the questions the interrupted request asked, including one waiting behind another, and leaves questions from other requests pending. There's no other way to resolve a question: no separate cancel command, no timeout, and no default answer supplied on your behalf.
