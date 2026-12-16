<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Announce the demo's loading and failure status changes accessibly, restoring the live-region half of the declined entry that no later subplan owns.

Existing Issue: The status slot in demo/janus/index.html is a plain div with no live-region semantics, so assistive technology is not told when the inline load-failure helper or demo/janus/soldier.js replaces the loading line with a failure sentence, and the change deleting that entry as owned by later subplans left the gap untracked because the rotating-figure subplan changes only the demo script and its test. Severity: 3/10

Existing Risk: 3/10 - A screen-reader user in a browser without WebGL or with blocked scripts never hears why the viewer failed, so the demo appears stuck on its loading line instead of explaining the failure.

Proposal Risk: 1/10 - A polite live region on a slot that is hidden on success changes only announcement behavior, leaving the risk that a screen reader also announces the initial loading text, which the manual accessibility-tree check in the proposal covers.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2645 "announce demo status changes accessibly". In demo/janus/index.html add role="status" and aria-live="polite" to the element carrying id janus-status, keeping its text-replacement behavior in the inline janusScriptLoadFailed helper and in demo/janus/soldier.js and its display none hiding on the first successful frame unchanged, and do not change the canvas accessible name, whose rotating figure arrives in the later animation subplan. Extend the page-shell assertions in scripts/demo-janus.test.mjs to require the live-region attributes on the status slot while keeping the existing title, canvas-name, loading-line, and failure-sentence assertions passing. Verify with $janissary/scripts/run.mjs check-diff and a manual browser accessibility-tree check of the loading and WebGL-failure states, noting that the success path hides the slot so no announcement is expected there.


* Cover the demo script's throwing WebGL probe path, which the new startup fakes cannot reach.

Existing Issue: demo/janus/soldier.js guards its trial-canvas WebGL probe with a catch that reports WebGL unavailable, but the helper in scripts/demo-janus.test.mjs can only make that probe return an object or null, so no case executes the catch and removing it would leave every new assertion green. Severity: 3/10

Existing Risk: 3/10 - An edit that drops the probe's catch passes the startup cases and then throws uncaught in a browser whose context creation throws, leaving the loading line in place with no failure sentence.

Proposal Risk: 1/10 - The change is confined to a test fake and one more case in a fresh context per case, so the only residual risk is the shared helper change disturbing the existing cases, which rerunning the file's cases covers.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2645 "cover the throwing WebGL probe in demo startup tests". Extend runSoldierScript in scripts/demo-janus.test.mjs with an option that makes the trial canvas getContext throw instead of returning the configured trial context, keeping the missing-global, null-context, renderer-throws, and success cases and their fakes unchanged, and add a case asserting the WebGL-unavailable sentence, zero renderer constructions, and the first-frame flag unset. Make no change to demo/janus/soldier.js, whose catch already returns the unavailable outcome, and verify with $janissary/scripts/run.mjs check-diff that all startup and structural cases pass.
