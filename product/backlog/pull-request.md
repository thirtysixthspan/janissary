<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Handle a `--port` value too large to be a safe integer, which today produces a payload the plugin's own guard rejects and disables the whole serve plugin.

Existing Issue: The command parser accepts any all-digits `--port`, and the payload factory stores `Number(value)` whenever it is above zero, so `serve web --port 99999999999999999999` stores a port that fails `isServePayload`'s `Number.isSafeInteger` check, the host's launch validation throws a plain error, and the plugin is disabled with every open server tab closed and its server killed, instead of python exiting with its own error as requirement 25 promises. Severity: 5/10

Existing Risk: 5/10 - One mistyped port disables the serve plugin for the session and stops every other web server tab the user has open, posting a plugin-failure notice rather than the documented stop.

Proposal Risk: 1/10 - The oversized value reaches python unchanged and is reported by its exit like any other refused port; if the guard and the factory ever drifted apart again, the new test would fail first.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2659 "store only a valid port in the serve payload so an oversized --port cannot disable the plugin". In `src/plugins/serve/command.ts` `startServer`, store `port` in the payload only when `isServePort(port)` from `src/plugins/serve/shared.ts` holds, so any other digits value is still passed to python by `serverArgs` unchanged but the payload carries no port (the row then shows no URL until the tab closes on python's exit, which is also the better outcome for an out-of-range value like `70000` that today briefly shows `http://localhost:70000` with working buttons). Optionally tighten `isServePayload` in the same file to use `isServePort` for `port`, which keeps the guard and the stored values on one rule. Add to `src/plugins/serve/activate.test.ts` a launch with `web --port 99999999999999999999` that spawns python with that exact final argument and whose payload has no `port`, and a launch with `--port 70000` whose payload has no `port`; the existing `--port 8080` launch test pins the valid path and must keep passing.


* Refuse to expose the project's `.janissary` state directory on the network when a shell with no workspace serves the project root or a directory under that state directory.

Existing Issue: From the launch shell or a `shell --no-workspace` tab the serve area is the whole project root, so a bare `serve web` (whose cwd is the root) or `serve web .janissary` serves `.janissary/` — every shell and harness transcript and recording, other agents' workspace clones, and local state — on all network interfaces, and neither the spec nor the help names this exposure. Severity: 6/10

Existing Risk: 6/10 - Anyone on the same network can fetch terminal transcripts that routinely contain tokens, hostnames, and pasted secrets for as long as a root-level server tab is open, through the one-word command the spec presents as the default.

Proposal Risk: 3/10 - The state directory is no longer reachable, but a root-level server still exposes other root contents such as `.git` and any `.env`, which the spec then states plainly so the user can choose a subdirectory.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2659 "refuse serving the project root or the .janissary state directory from a shell with no workspace". In `src/plugins/serve/check-path.ts` `resolveServedDirectory`, when the area is the project root (no workspace clone, as `serveArea` decides), additionally refuse a resolved directory that equals the root or lies inside `<root>/.janissary`, comparing real paths as the local check already does with `realpathSync` and `isInsideRoot`, and answer it with the same single path refusal the command already sends from `src/plugins/serve/command.ts`, so no new message shape is added. Update `product/specs/serve-web.md` § Where a server may serve from and `help/serve.md` Notes to state that a shell with no workspace may serve any directory below the project root except the root itself and the state directory, and that a served directory's `.git` or `.env` files are readable like any other file. Add cases to the refusals block of `src/plugins/serve/activate.test.ts` for `web` and `web .janissary` from an origin with no workspace, and keep the existing `starts unconfined inside the project root` launch test (which serves `$root/docs`) passing unchanged.


* Deliver the plan's rule that Detach closes early the tabs of any plugin declaring no `reattach`, rather than a second hard-coded `shell` id.

Existing Issue: The plan's design decision closes before parking every held terminal tab "whose plugin declares no `reattach`", while `closeUnrestorable` in session Detach compares the tab's plugin id against a new `REATTACHED_PLUGIN = 'shell'` constant, duplicating the same literal `restoreSessionTabs` already hard-codes, so the two must be found and changed together whenever restoration widens. Severity: 3/10

Existing Risk: 3/10 - A future plugin given `reattach` and restored on Attach would have its far-side processes killed on every Detach until someone finds the second literal, a regression no test would flag.

Proposal Risk: 1/10 - Detach and Attach read the restorable plugin from one place; if the shared source were wrong, the existing detach test ordering would fail first.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2659 "share the restorable-plugin rule between Detach's early close and Attach's restore". Export one constant or predicate from `src/sessions/restore-tabs.ts` naming the plugin(s) `restoreSessionTabs` reattaches (today `'shell'`, used in its `managers.plugins.reattach('shell', …)` call) and use it both there and in `closeUnrestorable` in `src/sessions/actions.ts`, removing `REATTACHED_PLUGIN`; alternatively, if the plugin host exposes whether a plugin's activation declares `reattach` (see `src/plugins/reattach.ts` and `src/plugins/host.ts`), use that, which is what the plan's design decision describes. Update the comment above `closeUnrestorable` to point at the shared source. `src/sessions/actions.test.ts` `runSessionAction detach` must keep its `['close serve', 'park', 'close claude']` ordering unchanged.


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
