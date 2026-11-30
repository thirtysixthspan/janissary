# Agent questions

A core ACP connection used by a shell or another plugin tab can pause its tool loop and ask the human for an answer. The request belongs to the asking tab and does not block other tabs.

### Commands

An agent issues `question ask "<question>"` by putting the command inside a final fenced block whose info string is exactly `janissary` to request free text. A bare final line naming `question ask` is prose that ends the turn rather than a command.

An agent issues `question approve "<question>" <option> [<option> …]` by putting the command inside a final fenced block whose info string is exactly `janissary` to request one choice from the supplied labels. The question must be quoted; option labels containing spaces must also be quoted. A bare final line naming `question approve` is prose that ends the turn rather than a command. Zero or more than one command in the labelled block draws the shared correction sentence for both forms instead of ending the turn.

An agent issues `question choose "<question>" [--default <label>] <option> [--description <text>] ...` inside a final fenced block whose info string is exactly `janissary` to request one selection from a list of options with optional descriptions. The question must be quoted. `--default` comes immediately after the question and names one option label exactly. A `--description` attaches to the option just before it and may be repeated for different options. `--option` introduces a label that starts with `--`, because quoting a flag does not escape it. A bare final line naming `question choose` is prose that ends the turn rather than a command. Zero or more than one command in the labelled block draws the shared correction sentence for all four forms instead of ending the turn.

An agent issues `question pick "<question>" [--max <n>] [--default <label>]... <option> [--description <text>] ...` inside a final fenced block whose info string is exactly `janissary` to request any number of selections from a list of options with optional descriptions. The question must be quoted. Both `--max` and `--default` come before the first option: `--max` takes a whole number of at least 1 and may be given once, and each `--default` names one option label exactly and may be repeated, up to the cap when one is set. A `--description` attaches to the option just before it and may be repeated for different options. `--option` introduces a label that starts with `--`, because quoting a flag does not escape it. A blank question, zero options, a blank or duplicate label, the reserved label `Type your own answer`, an unknown flag-shaped token, a `--max` or `--default` after the first option, a `--max` that is not a whole number of at least 1, a repeated `--max`, an undeclared or repeated `--default`, and more `--default` labels than `--max` each return the shared usage text verbatim and open no panel. A `--max` above the option count is accepted and imposes no effective cap. A bare final line naming `question pick` is prose that ends the turn rather than a command.

A malformed `question choose` returns the shared usage text verbatim and opens no panel. That covers a repeated `--default`, a flag with no value, an unknown flag, a `--description` with no option or a second one for the same option, and a default that is not one of the labels:

```
Usage: question ask "<question>"
       question approve "<question>" <option> [<option> …]
       question choose "<question>" [--default <label>] <option> [--description <text>] ...
       question pick "<question>" [--max <n>] [--default <label>]... <option> [--description <text>] ...
```

Through MCP, `tab` is the calling harness's own tab label, available to that harness in `JANISSARY_TAB`. The tool's advertised description and input schema both name that variable, so an agent can pass its own tab on the first call instead of guessing tab names. A caller can still name any other open tab's label or alias, as [[mcp-server]] allows. The same advertised contract enumerates `kind` as `ask`, `approve`, `choose`, or `pick`, describes every field by kind, and carries one worked call for each kind:

```json
{"tab":"opencode","kind":"ask","question":"What should the plan focus on?","options":["Performance","Simplicity"]}
{"tab":"opencode","kind":"approve","question":"Which implementation approach should we use?","options":["Incremental rollout","Full rewrite","Extend existing code","Spike first"]}
{"tab":"opencode","kind":"choose","question":"Which approach should we take?","options":[{"label":"Incremental rollout","description":"Ship in small steps"},{"label":"Full rewrite","description":"Replace in one pass"}],"defaultOption":"Incremental rollout"}
{"tab":"opencode","kind":"pick","question":"Which sections should the plan cover?","options":[{"label":"Intro"},{"label":"Conclusion"},{"label":"Tests"}],"defaultOptions":["Intro"],"max":2}
```

For `ask`, `options` is an optional list of strings and the answer is typed text. For `approve`, `options` is a list of strings and the answer is the chosen label. For `choose`, `options` is a list of `{label, description?}` objects, `defaultOption` names one of those labels exactly, and the answer is the chosen label or typed text. For `pick`, `options` uses the same objects, `defaultOptions` lists labels to preselect, `max` is a whole number of at least 1 that caps how many labels can be checked, and the answer is compact JSON such as `["Intro","Conclusion"]` for checked labels or typed plain text. **Cancel** returns `Question cancelled.` through both the panel and the MCP result.

The MCP layer validates a local call against the advertised schema before the shared validator runs. A value outside that schema, such as a non-string `tab`, a `defaultOption` that is not a string, or a `max` that is not a whole number of at least 1, is refused with the MCP layer's `Input validation error:` text and opens no panel. A call that fits the schema but fails validation keeps the exact shared-validator text, including `Invalid choice question.` for a `choose` with a blank question or an undeclared default and `Invalid pick question.` for a `pick` whose default labels exceed `max`. An invalid `kind` reaches `kind must be "ask", "approve", "choose", or "pick".` on the relay path, where the MCP layer's schema check is absent; see [[mcp-server]].

Janissary removes the command from the visible agent reply, waits for the human, and returns the answer as command output to the same agent's next turn. A malformed question command returns usage text to the agent without opening a panel. For a `pick`, checked option labels reach the agent as compact JSON array text such as `["Introduction","Conclusion"]` through both command output and the MCP text result, an empty submission reaches it as `[]`, and a typed alternative reaches it as its plain trimmed text. Checking `Type your own answer` clears every checked label, so a blank or whitespace-only typed alternative yields `[]` just as nothing checked does.

A submitted batch reaches the agent as one compact JSON object keyed by question id, such as `{"release":"stable","sections":["Intro"],"notes":"ship it"}`, through both command output and the MCP text result. Within that object a `pick` value stays a JSON array and every other kind is a string. A batch of one question uses the same id-keyed object form, never a bare value.

The human can issue the same four commands directly on any tab's command line, using the identical syntax. Typing `question ask`, `question approve`, `question choose`, or `question pick` opens the same pending question panel, on the same tab, with the same validation and cancellation behavior described below. A malformed command typed this way returns usage text to the command line without opening a panel. The terminal shows that text as four readable lines, with every `<...>` placeholder and the full `question pick` grammar line preserved. When a submitted answer settles, the issuing tab's terminal shows the typed command once and the exact answer text once beneath it, with no reply on any other tab. The text is the same value the agent receives: compact JSON array text for a `pick` list, plain text for a typed alternative or the other three kinds. Repeating a state snapshot does not write the answer again, and cancellation writes `Question cancelled.`.

### Question panel

A pending question appears in a panel on its owning tab. The panel identifies the tab, preserves the question text verbatim, and shows a text field with a submit control, one button per approval option, a choice form with one radio per option and a field for a typed answer, or a pick form with one checkbox per option and a field for a typed answer. Every form includes **Cancel**. A choice form shows a short description beneath an option that has one and starts with an option selected when the caller supplied a default. In a batch `choose` step, typing into the typed-answer field selects `Type your own answer`, so the typed text is submitted for that step instead of any previously selected label.

A batch is presented one question at a time. Each step shows its header and `Question <n> of <total>` above the question text and that kind's controls. The footer carries **Back**, **Next**, and **Cancel** in that order, with **Next** labelled **Submit** on the last step. **Back** is disabled on the first step, and **Next** and **Submit** stay disabled until the current step has a valid answer. Answers already given remain visible when the human goes **Back**. Leaving a step with **Next** or **Back** saves it; typing alone does not. **Submit** sends the whole batch once as the id-keyed object described above.

The panel normally fits the tab body at the smallest equal percentage of its width and height that shows all its content plus a small spacing allowance. When the body would scroll, the panel grows to the next fitted size until the content fits with that allowance, so a scroll bar never appears at a fitted size; the question body does not scroll while the panel is smaller than the tab body, and the title and controls stay in place throughout. In a choice panel the options, their descriptions, and the typed-answer field sit with the question text; only **Submit** and **Cancel** stay fixed below them. The question appears once, and the radio group is still named by it for screen readers without showing a second copy above the options.

When the measured content cannot fit at the largest fitted size, the panel instead fills the tab body in both directions and scrolls as a whole. That covers content taller than the tab body and cases such as a short docked sidebar or a question with many options, where the title, controls, question text, and panel spacing leave no room in any fitted size. Its width and height stay the same percentage of the tab body in this fallback as in the fitted case, and the question text remains visible and reachable alongside the controls. A scroll bar appears only in this full-body fallback.

A pick form shows one checkbox per option, with a short description beneath an option that has one, and a final `Type your own answer` row with its own checkbox and text field. Checking that row clears every checked option label, and checking a label clears it while leaving the typed text in the field. A capped panel shows the `Choose up to <n>.` hint and hides **Select all** when the cap is below the option count; **Clear all** is always shown. **Select all** checks every option label and clears the typed alternative, and **Clear all** unchecks every label and clears the typed alternative. The checkboxes, descriptions, custom row, hint, and both controls sit with the question text, while only **Submit** and **Cancel** stay pinned in the footer below them. The checkbox group is named by the question through a screen-reader-only legend, without a second visible copy of the question.

The panel is non-modal. It does not trap global keyboard or pointer input, and the human can switch tabs or use unrelated controls while it remains pending. The panel is shown when its owning tab is active and remains associated with that tab across tab switches.

Each free-text question has its own answer draft. A refresh that keeps the same question visible preserves its draft and current focus. When a new free-text question takes over the visible panel on the same tab, its answer field starts empty and takes keyboard focus.

A batch keeps its current step and the answers saved so far on the server, so switching away and back, or reloading the page while the batch is pending, returns to that step with those answers intact. A server restart clears it. Progress saved for a batch that is no longer pending, or for a step outside the batch, changes nothing and is acknowledged like any other update.

For centre tabs, only the current tab's question appears, once in the app-owned panel. For docked plugin tabs on either side, the selected active body shows its own question even before any ACP response exists, with no terminal, command bar, or plugin hook required. Switching sidebar entries hides the old body's question; selecting it again restores a still-pending question. Resolved questions disappear. Answers and Cancel always use the question's own tab and id, not the current centre tab.

### Keyboard focus and navigation

When an approval panel opens, keyboard focus starts on **Cancel**. When a free-text panel opens, keyboard focus starts on the text field. When a choice panel opens, focus starts on **Submit** when a default is selected and on the first option otherwise. Tab moves focus forward between the panel's buttons (each approval option, or Submit, plus Cancel), wrapping from the last button back to the first instead of leaving the panel; Shift+Tab moves backward the same way, wrapping from the first to the last. Shift+Tab from a free-text panel's text field moves to Cancel, the last button, rather than leaving the panel. In a free-text or approval panel, the left and right arrow keys move between the same buttons in the same directions as Shift+Tab and Tab, respectively.

Inside a choice form, Tab and Shift+Tab wrap among the radios, the typed-answer field, Submit when enabled, and Cancel. Arrow keys move and select radios while focus stays in the radio group. Space or a pointer click on **Type your own answer** moves focus to its text field, while an arrow selection leaves focus in the group. Typing in that field selects the alternative. Enter submits a valid answer and does nothing while Submit is disabled.

Inside a pick form, focus starts on **Submit** when a default is checked and on the first checkbox otherwise. Tab and Shift+Tab wrap through the checkboxes, the `Type your own answer` field, **Select all** when shown, **Clear all**, **Submit** when enabled, and **Cancel**, staying ahead of section navigation (see [[keyboard-navigation]]) as in the other forms. Arrow keys add no navigation between checkboxes: Space toggles the focused checkbox, and Space or a pointer click on `Type your own answer` moves focus to its text field. Enter submits only while **Submit** is enabled.

In a batch, focus follows the current step's kind when the form opens and after each **Next** or **Back**: an `ask` step focuses its text field, an `approve` step its first radio, and a `choose` or `pick` step its **Next** or **Submit** button when a default or saved answer is selected and its first option otherwise. Enter presses **Next**, or **Submit** on the last step, only while that button is enabled. Tab and Shift+Tab wrap through the current step's controls and the enabled footer controls, ahead of section navigation (see [[keyboard-navigation]]) as in the other forms. In a batch `choose` or `pick` step, a pointer click or Space on `Type your own answer` moves focus to that step's typed-answer field, as in the standalone forms; an arrow-key selection leaves focus in the control group.

The panel's controls keep Shift+Tab ahead of section navigation (see [[keyboard-navigation]]): `QuestionPanel` marks its option row and its free-text form `data-claims-shift-tab`, and the choice form marks itself the same way, so the app-wide listener stands down for any key landing inside them. The panel stays non-modal, so Shift+Tab pressed anywhere outside it, such as the command line, still moves to the next application section.

Switching to a tab that already has a pending free-text or approval question moves keyboard focus to that panel's Cancel button. This is separate from, and takes priority over, the kind-based focus a question gets the moment it first opens. A pending `choose` or `pick` question is the exception: the switch does not force focus to Cancel, and the form's own rule applies instead, focusing Submit when a default is selected or checked and the first option otherwise. A partial selection and typed text are not kept across the switch.

When a question on the current harness tab resolves while keyboard focus is inside the panel, focus returns to that harness tab's terminal. This applies to answers, cancellations, and withdrawals. Focus stays where the user moved it if it already left the panel, including when the page body holds focus after a control loses focus.

### Notifications

Registering a question while its owning tab is not focused records `Question from <tab>` in the notifications feed when that feed is open, naming the tab as its tab strip does — its title when it has one, otherwise its label. It also marks the tab unread, so the tab strip shows its unread badge even while the asking agent's ACP query is still open awaiting the answer. This event has no configuration toggle. Its tab name is a link that focuses the asking tab.

No notification or unread badge is added when the owning tab is already focused. As with every notification, a question raised while the notifications feed is closed opens that feed in the right sidebar rather than being dropped.

A batch counts as one pending entry: registering it records exactly one `Question from <tab>` notification and one unread badge, never one per question. Saving progress on a pending question records no notification and no unread badge.

### Ordering and lifetime

Each tab can expose one pending question at a time. A second request from the same tab remains queued until the first resolves, then becomes visible. Different tabs can have pending questions concurrently.

A batch occupies one place in that queue. It waits behind an earlier question or batch on the same tab, and a later question or batch waits behind it. A submitted batch settles as a whole: an answer that leaves a question unanswered, names an unknown id, or carries a value that fails that question's kind check is refused, and the batch stays pending with no partial answer delivered.

Questions are in-memory state. They are not persisted or restored.

### Cancellation

Cancellation, owning-tab closure, and server shutdown return `Question cancelled.` to the waiting agent. A batch settles the same way as a whole: every one of its questions is cancelled together. Harnesses can ask through the local MCP endpoint at `http://127.0.0.1:<port>/mcp`, with the same cancellation result. There is no timeout.

Escape from inside the panel cancels a free-text, approval, or choice question. An Escape that is part of an input-method composition does not cancel it: the question stays pending and any text already typed in the field remains there. This covers both keydowns marked as composing and those that report only the browser's keyCode 229 composition signal, so dismissing a half-composed character never discards the answer in progress.
