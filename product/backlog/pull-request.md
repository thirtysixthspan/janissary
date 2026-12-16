<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Cover the demo script's throwing WebGL probe path, which the new startup fakes cannot reach.

Existing Issue: demo/janus/soldier.js guards its trial-canvas WebGL probe with a catch that reports WebGL unavailable, but the helper in scripts/demo-janus.test.mjs can only make that probe return an object or null, so no case executes the catch and removing it would leave every new assertion green. Severity: 3/10

Existing Risk: 3/10 - An edit that drops the probe's catch passes the startup cases and then throws uncaught in a browser whose context creation throws, leaving the loading line in place with no failure sentence.

Proposal Risk: 1/10 - The change is confined to a test fake and one more case in a fresh context per case, so the only residual risk is the shared helper change disturbing the existing cases, which rerunning the file's cases covers.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2645 "cover the throwing WebGL probe in demo startup tests". Extend runSoldierScript in scripts/demo-janus.test.mjs with an option that makes the trial canvas getContext throw instead of returning the configured trial context, keeping the missing-global, null-context, renderer-throws, and success cases and their fakes unchanged, and add a case asserting the WebGL-unavailable sentence, zero renderer constructions, and the first-frame flag unset. Make no change to demo/janus/soldier.js, whose catch already returns the unavailable outcome, and verify with $janissary/scripts/run.mjs check-diff that all startup and structural cases pass.
