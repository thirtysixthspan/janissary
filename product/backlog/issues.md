# issues

## ready

When building a complex feature with multiple plans, scope may be expanded when necessary to unblock development. 

* The Janissary `question` tool requires a `tab` argument but never says where an agent should get it. The current tab is exposed only through the `JANISSARY_TAB` environment variable: the local MCP server's `tools/list` description covers the kinds and option shapes but does not mention that variable, and `resources/list` and `prompts/list` are unimplemented, so nothing in the tool contract makes the tab discoverable. An agent has to guess tab names before the first question call resolves — in this session more than twenty candidates were tried before `opencode` worked. Document the tab source in the tool description, the question command primer, and `product/specs/agent-questions.md`, and make the current tab available through the tool schema or a discoverable MCP resource so the first call succeeds. Estimated complexity is low.

* The `question` tool's exposed contract is not sufficient to use it without trial and error. `tools/list` gives no enum for `kind`, declares `options`, `defaultOption`, `defaultOptions`, and `max` with empty schemas, and offers no example call, so an agent has to infer each kind's payload and probe failures before a question resolves. Expand the tool description, the question command primer (`help/question.md`), and `product/specs/agent-questions.md` into one complete contract that states that `tab` comes from `JANISSARY_TAB` and that Cancel returns `Question cancelled`, and that teaches each kind with a worked example:

  - `ask` — `{"tab":"opencode","kind":"ask","question":"What should the plan focus on?","options":["Performance","Simplicity"]}` returns the typed answer, with `options` as an optional list of strings.
  - `approve` — `{"tab":"opencode","kind":"approve","question":"Which implementation approach should we use?","options":["Incremental rollout","Full rewrite","Extend existing code","Spike first"]}` returns the chosen label (`Incremental rollout` in this session), with `options` as a list of strings.
  - `choose` — `{"tab":"opencode","kind":"choose","question":"Which approach should we take?","options":[{"label":"Incremental rollout","description":"Ship in small steps"},{"label":"Full rewrite","description":"Replace in one pass"}],"defaultOption":"Incremental rollout"}` returns the chosen label or a typed answer, with `options` as `{label, description?}` objects and `defaultOption` naming one label exactly.
  - `pick` — `{"tab":"opencode","kind":"pick","question":"Which sections should the plan cover?","options":[{"label":"Intro"},{"label":"Conclusion"},{"label":"Tests"}],"defaultOptions":["Intro"],"max":2}` returns compact JSON such as `["Intro","Conclusion"]`, or a typed plain-text alternative, with `defaultOptions` preselecting labels and `max` capping how many can be checked.

  Verify every example against the implementation: in this session the documented `choose` and `pick` shapes returned `Invalid choice question` / `Invalid pick question` while `approve` with string options worked, so those failures must be fixed or the contract corrected to match the code. Estimated complexity is low-medium.

## deferred

## declined
