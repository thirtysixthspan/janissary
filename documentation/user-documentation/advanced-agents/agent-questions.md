# Agent questions

<img class="agent-float" src="/agents/hamza-south-west.png" alt="" />

An agent can pause what it's doing and ask you something, then wait for your answer before it goes on. You can ask the same kind of question yourself, from any tab's command line:

```
question ask "Deploy to staging first?"
question approve "Keep the existing config?" yes no
question choose "Choose a release" --default stable stable --description "Stable release" beta
```

`question ask "<question>"` opens a panel with a text field, for a free-text answer. `question approve "<question>" <option> [<option> …]` opens a panel with one button per option, for a single choice. `question choose "<question>" [--default <label>] <option> [--description <text>] ...` opens a panel with one radio per option, a short description under any option that has one, and a field for your own answer. Quote the question; quote any option or description that contains spaces too.

When an agent puts one of these commands inside a final fenced block whose info string is exactly `janissary`, Janissary opens the panel and holds the agent's turn until you answer. The fenced block stays in the visible reply with the rest of the agent's words. Your answer comes back to the agent as the result of that command. A malformed command, such as missing quotes or no options for `approve`, returns usage text instead of opening a panel:

```
Usage: question ask "<question>"
       question approve "<question>" <option> [<option> …]
       question choose "<question>" [--default <label>] <option> [--description <text>] ...
```

A bare `question ask`, `question approve`, or `question choose` line at the end of a reply is prose, not a command. It ends the turn without opening a panel.

The labelled block must hold exactly one `question` command. Zero or more than one command in the block draws the shared correction instead of ending the turn.

## Choose from described options

`question choose` asks for one selection from a list. Put `--default` right after the question to preselect an option by its exact label:

```
question choose "Choose a release" --default stable stable --description "Stable release" beta
```

`--description` attaches to the option just before it. Repeat it to describe different options, but don't use two for the same option. If a label starts with `--`, introduce it with `--option` because quoting a flag doesn't escape it:

```
question choose "Pick a mode" --option --verbose fast
```

A malformed `question choose` returns the usage text above and opens no panel. That covers a repeated `--default`, a flag with no value, an unknown flag, a `--description` with no option before it or a second one for the same option, a default that isn't one of the labels, and two options with the same label.

## The choice panel

A choice panel shows one radio per option, with a short description under any option that has one, plus a **Type your own answer** field. The default option is preselected when the caller set one, and the first option is selected otherwise. **Submit** stays disabled until an option is selected or you type an answer. The answer you type is trimmed before it goes back to the agent.

If you switch to another tab and back, a half-made choice and any typed text are cleared.

## Where the panel appears

The panel opens on the tab that asked the question and stays tied to that tab as you switch away and back. Its title names the asking tab, such as `Question from bilal`, and the question appears under it word for word. It doesn't block the rest of the app: it's non-modal, so you can keep typing in other tabs, switch away, or use any other control while it's still waiting for you.

In the centre strip, only the current tab's question appears, and it appears just once. A docked plugin tab behaves differently: its selected body shows its own question, even before the agent has replied. That body needs no terminal and no command bar to show the panel.

<img class="agent-float left" src="/agents/mahir-south-east.png" alt="" />

Switch to a different entry in the sidebar and the old body's question disappears. Select the original entry again and a question that is still pending comes back. Answer or cancel a question and it goes away for good.

Your answer and **Cancel** always go to the tab and question that asked, not to whichever tab is in the centre.

All three panel kinds include a **Cancel** button.

## Keyboard focus

A new free-text question starts with an empty, focused text field, even when it takes over the visible panel from another question on the same tab. An approval panel starts with focus on **Cancel**. A choice panel starts with focus on **Submit** when an option is preselected, and on the first option otherwise.

In a free-text or approval panel, `Tab` and the right arrow move focus forward through the buttons (each option, or **Submit**, then **Cancel**), wrapping back to the first button at the end. `Shift+Tab` and the left arrow move backward the same way. In the text field, `Shift+Tab` jumps to **Cancel**. If you switch to a tab that already has a pending free-text or approval question, focus jumps straight to that panel's **Cancel** button. A pending `choose` question is the exception: the choice form's own rule applies instead.

In a choice panel, `Tab` and `Shift+Tab` wrap among the radios, the typed-answer field, **Submit** when it's enabled, and **Cancel**. Arrow keys move and select radios while focus stays in the radio group. `Space` or a click on **Type your own answer** moves focus to its text field, and typing there selects that choice. `Enter` submits a valid answer and does nothing while **Submit** is disabled. `Escape` cancels a question from any of the three panels.

## One question at a time per tab

A tab can only have one pending question visible. If the same tab asks a second question before the first is answered, the second one waits and only appears once you resolve the first. Different tabs can each have their own pending question at the same time, independent of one another.

Questions live only in memory for the running session. They're not saved, and a new launch doesn't bring back anything that was still pending.

## Notifications

If a question opens while you're working in a different tab, Janissary records `Question from <tab>` in the [notifications](/user-documentation/tab-types/notifications) queue. The name is the one the asking tab shows in the tab strip, and clicking it in the feed takes you to that tab. Nothing is recorded if you're already looking at the tab that asked. A question that waited behind another is checked the same way when it comes up.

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

Clicking **Cancel**, closing the tab that asked, or shutting down the server all resolve a pending question the same way: the agent gets back `Question cancelled.` as the command's result.

Resetting the tab's [ACP connection](/user-documentation/advanced-agents/acp-agent) with `ask reset` cancels questions the same way. It cancels the questions the interrupted request asked, including one waiting behind another, and leaves questions from other requests pending. There's no other way to resolve a question: no separate cancel command, no timeout, and no default answer supplied on your behalf.
