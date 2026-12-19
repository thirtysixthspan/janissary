<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Make the `agentNamedTabs: false` label rule hold for every plugin launch path, including an addressed remote launch, from one shared candidate function.

Existing Issue: The new `launchLabelCandidates` honours `agentNamedTabs: false` for local and joined remote launches, but the addressed remote launch still draws from a separate exported `poolThenPrefix` copy, so the flag's contract is true on two of three paths and the pool-then-prefix generator now exists twice. Severity: 3/10

Existing Risk: 3/10 - The next plugin that declares `agentNamedTabs: false` and launches with `remote: { address }` silently gets agent-pool names, contradicting the tab-plugins spec paragraph this pull request added.

Proposal Risk: 1/10 - One generator decides labels for every path, and a test on the addressed path would catch a regression.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2659 "route every unnamed plugin launch's label candidates through launchLabelCandidates". In `src/plugins/launch-tab-remote.ts`, replace `poolThenPrefix(input.declaration.tabLabelPrefix)` with `launchLabelCandidates(input.declaration)` from `src/plugins/launch-tab-label.ts`, then delete the now-unused exported `poolThenPrefix` from `src/plugins/launch-tab-remote-reuse.ts`, leaving the private one in `launch-tab-label.ts` as the only copy. Add a case beside the existing `agentNamedTabs: false` test in `src/plugins/launch-tab.test.ts` (or the remote launch tests that already cover `launch-tab-remote.ts`) asserting an addressed remote launch of such a declaration is labelled from its prefix; the shell plugin's agent-named behaviour (pool first, then `shell`, `shell-2`) must keep passing in the existing `launchTab without a clone` tests.


* Anchor the pull request description's behavior examples, screenshots, and How to verify steps to the code paths or test assertions that prove them.

Existing Issue: The description's Behavior examples transcript, both Screenshots claims, and every Do/Expect step in How to verify state outcomes without naming the code path, line, or test assertion that produces each one, so none of them can be checked against the code from the description alone. Severity: 3/10

Existing Risk: 3/10 - A reviewer cannot tell which claims are pinned by tests and which only by a manual run, so a later change can break a stated behavior (for example the exact refusal lines or the stop notice) without anyone noticing the description is now wrong.

Proposal Risk: 1/10 - Each claim points at its proof; if an anchor is wrong, following it shows that at once.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2659 "anchor each behavior example, screenshot claim, and How to verify step in the description to its proving code or test". Edit the pull request body's Behavior examples, Screenshots and How to verify sections so each claim names its anchor by path and test name: refusal lines to `SERVE_USAGE` in `src/plugins/serve/parse-argument.ts` and the `serve web refusals` tests in `src/plugins/serve/activate.test.ts`; the python command line and silent success to `serverArgs` in `src/plugins/serve/command.ts` and the `starts python3 in isolated mode` test; port capture to `web/src/plugins/serve/scan-port.ts` and the `sends one port intent` test in `web/src/plugins/serve/useServeTerminal.test.ts`; the stop notice to `reportStopped` in `src/plugins/serve/intents.ts` and its `posts the stop notice` test; the metadata row, buttons and `Copied URL` feedback to `web/src/plugins/serve/ServeTabMeta.tsx` and `web/src/plugins/serve/ServeTab.test.tsx`; labels to the `agentNamedTabs: false` test in `src/plugins/launch-tab.test.ts`; and Detach ordering to `src/sessions/actions.test.ts`. Steps only a manual run proves (curl, the OS browser, offline sandbox denial) say so explicitly. Do not change any code for this entry.
