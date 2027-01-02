### question

Open an answer panel for a free-text question, a one-click approval, a single choice from described options, a multi-select choice of several described options, or a batch of several questions stepped through in one panel.

**Usage**

`question ask "<question>"`

`question approve "<question>" <option> ...`

`question choose "<question>" [--default <label>] <option> [--description <text>] ...`

`question pick "<question>" [--max <n>] [--default <label>]... <option> [--description <text>] ...`

`question batch --id <id> <kind> "<question>" ... [--id <id> ...]`

**Use cases**

- Ask someone to provide a written answer.
- Ask someone to choose from a set of options.
- Ask someone to pick one described option, with one preselected as the default.
- Ask someone to check several described options at once, with optional preselected defaults and a cap on how many they can check.
- Ask several questions in one panel, stepping through them one at a time and getting one answer object keyed by each question's id.

**Examples**

- `question ask "Should this change ship?"` opens a free-text answer panel.
- `question approve "Choose a release" stable beta` opens an option-button panel.
- `question choose "Choose a release" --default stable stable --description "Stable release" beta` opens a single-select panel with stable selected.
- `question pick "Choose chapters" --max 2 --default intro intro --description "Introduction" conclusion --description "Conclusion"` opens a multi-select checkbox panel with intro checked and a cap of two.
- `question batch --id release choose "Release?" stable beta --id notes ask "Notes?"` opens a two-step panel and returns one JSON object keyed by the two ids.
- `question batch --id release choose "Release?" stable beta --id notes ask "Notes?" --default "Draft notes"` opens a two-step panel, and the `--default` text prefills the `notes` step's text field, which is submitted unless you change it.

An agent uses these commands from a final fenced block whose info string is `janissary`: exactly one `question` command in the block opens the panel, while a bare final line is prose that ends the turn and zero or more than one command in the block draws the shared correction. Janissary removes the command from the visible reply and returns your answer to the agent as command output in its next turn. You can type the same five commands on any tab's command line. When a typed answer settles, that tab's terminal shows the typed command once and the exact answer text once beneath it.

A malformed `question pick` returns this shared usage text and opens no panel: a blank question, zero options, a blank or duplicate label, the reserved label `Type your own answer`, an unknown flag-shaped token, a blank `--description`, a `--max` or `--default` after the first option, a `--max` that is not a whole number of at least 1, a repeated `--max`, an undeclared or repeated `--default`, or more `--default` labels than `--max`. A blank `--description` is refused for `question choose` too. A `--max` above the option count is accepted and imposes no effective cap.

A malformed `question batch` returns the same usage text and opens no panel: no segments, a missing, blank, or duplicate id, or an invalid segment. Each segment begins with `--id`, then one of `ask`, `approve`, `choose`, or `pick` and that kind's arguments. An `ask` segment may carry `--default <text>` after its question to prefill its step. A label, description, or default introduced by `--option`, `--description`, or `--default` may literally spell `--id` without starting the next segment. A question's text, or an `approve` option, may itself be `--option`, `--description`, `--default`, or `--max` without ending its segment.

The panel has no title for a single question. A batch panel is titled `Question <n> of <total>` and steps through one question at a time, with **Back**, **Next**, and **Cancel** in the footer and **Next** labelled **Submit** on the last step. Leaving a step with **Next** or **Back** saves it, typing alone does not, and saving batch progress records no notification. **Cancel** and `Escape` cancel a single question or the whole batch and return `Question cancelled.` The panel's **Roll up question** button in its upper right corner shrinks the panel in place to a single bar at the same top edge and width, hiding the batch title and form without losing entered text or selections, so the tab content below the bar is visible and clickable again. The bar shows the question on one line, cut off with an ellipsis when it does not fit — for a batch, its `Question <n> of <total>` step title and then the current step's question. **Roll down question** restores the full panel at its fitted size. Double-clicking the header row or the collapsed bar outside the button also rolls the panel up and down; a single click there leaves it as it is.

**MCP tool**

A harness calls `question` through the [local MCP server](/user-documentation/advanced-agents/mcp-server) instead of typing the command. Supply `tab` as your own harness tab label from the `JANISSARY_TAB` environment variable, so the question opens on your tab on the first call. Codex can read the label with `printenv JANISSARY_TAB` when the project uses the Codex configuration installed by `janus init`.

`tools/list` advertises `kind` as `ask`, `approve`, `choose`, or `pick`, describes every field, and includes one worked call per kind:

```json
{"tab":"opencode","kind":"ask","question":"What should the plan focus on?","options":["Performance","Simplicity"]}
{"tab":"opencode","kind":"approve","question":"Which implementation approach should we use?","options":["Incremental rollout","Full rewrite","Extend existing code","Spike first"]}
{"tab":"opencode","kind":"choose","question":"Which approach should we take?","options":[{"label":"Incremental rollout","description":"Ship in small steps"},{"label":"Full rewrite","description":"Replace in one pass"}],"defaultOption":"Incremental rollout"}
{"tab":"opencode","kind":"pick","question":"Which sections should the plan cover?","options":[{"label":"Intro"},{"label":"Conclusion"},{"label":"Tests"}],"defaultOptions":["Intro"],"max":2}
```

For `ask`, `options` is an optional list of strings and the answer is typed text. For `approve`, `options` is a list of strings and the answer is the chosen label. For `choose`, `options` is a list of objects with a `label` and an optional `description`, and `defaultOption` names one label exactly; the answer is the chosen label or typed text. For `pick`, `options` uses the same objects, `defaultOptions` is a list of labels to preselect, and `max` is a whole number of at least 1 that caps how many labels can be checked; checked labels reach the agent as compact JSON array text such as `["Intro","Conclusion"]`, an empty submission reaches it as `[]`, and a typed alternative reaches it as plain trimmed text. A blank typed alternative under a checked **Type your own answer** yields `[]` too. **Cancel** returns `Question cancelled.`

Send the question and any context needed to answer it. Omit directions for using the panel in both single questions and batch steps. The `choose` and `pick` panels already show **Type your own answer**, so do not supply your own `Other` or `Type your own answer` option.

Supply `questions` instead of `kind` and `question` to ask several questions in one call. A batch call omits `kind` and `question`; one that gives either, or a top-level `options`, `defaultOption`, `defaultOptions`, or `max`, is refused with `Invalid question batch.` `questions` is a list of flat items, each carrying `id`, `kind`, `question`, and the per-kind fields above: `options`, `defaultOption`, `defaultOptions`, and `max`. An id must be non-blank and unique in the batch. Ids are exact keys in the answer object, so an id such as `__proto__` works like any other. The panel steps through the items one at a time, and the text result is one compact JSON object keyed by the caller's ids, with a `pick` value as an array of checked labels or, when a typed alternative is the answer, as plain text, and every other kind as a string:

```json
{"tab":"opencode","questions":[{"id":"release","kind":"choose","question":"Release?","options":[{"label":"stable"},{"label":"beta"}],"defaultOption":"stable"},{"id":"notes","kind":"ask","question":"Notes?"}]}
```

An `ask` item's `defaultOption` is the text prefilled in its step. An `approve` or `pick` item that carries a `defaultOption` is refused with `Invalid question batch.` A batch answers as one object such as `{"release":"stable","notes":"ship it"}`, and a batch of one question uses the same id-keyed object form. On the local MCP path, an ill-typed top-level `options`, `defaultOption`, `defaultOptions`, or `max` is refused first with the `Input validation error:` text instead of `Invalid question batch.`

A call outside the advertised shapes is refused by the MCP layer with an error beginning `Input validation error:`. A call that fits the shapes but fails validation opens no panel and returns one of these exact texts:

- `No tab named "<tab>".`
- `kind must be "ask", "approve", "choose", or "pick".`
- `question must not be empty.`
- `approve needs at least one option.`
- `options must be a list of strings.`
- `Invalid choice question.`
- `Invalid pick question.`
- `Invalid question batch.`

A missing or non-string question on `choose` or `pick` returns that kind's text, and an `ask` or `approve` call carrying `defaultOptions` or `max` returns `Invalid pick question.`

**Caller-routed questions**

A delegated child can set `audience` to `caller` so the question goes to the harness that launched it instead of opening a panel:

```json
{"tab":"opencode","kind":"ask","question":"Which port should the test server use?","options":["4100","4200"],"audience":"caller"}
```

The child's own session, not `tab`, chooses the caller, so `tab` need not name an open tab. The caller's terminal receives one structured prompt carrying the run ID, the question ID, the kind, the question text, and the option fields, typed through the same queue as its run events so a question and an event never merge. The call waits for the caller's `harness` tool `answer` action naming the pending `questionId`, and the answer passes the same validation as a panel answer. A wrong ID, a settled question, or a refused answer leaves the question pending; aborting the call releases it even during delivery, and a nested child reaches its immediate caller. Omit `audience` to open the usual panel on your own tab, including as a delegated child.

`caller` is the only accepted value. Any other value returns `audience must be "caller" when present.` With no delegated child session the tool returns `audience caller needs a delegated child session.`, a tab with no child run returns `audience caller needs a delegated child tab.`, an ended run returns `The delegated run has ended.`, and a prompt that cannot be delivered returns `The delegated caller is not reachable.` Argument, batch, and answer validation are the same as for a panel question.
