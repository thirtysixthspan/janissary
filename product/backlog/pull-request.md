<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Secure the vendored Three.js bundle by pinning its hash and committing a reproducible generation path.

Existing Issue: The minified bundle under demo/janus/vendor/three-0.187.0/ is excluded from ESLint, absent from package.json and therefore from the lockfile audit, and is checked in scripts/demo-janus.test.mjs only for THREE.REVISION and THREE.RoomEnvironment, so altered content that preserves those exports would pass every automated check added in this commit. Severity: 5/10

Existing Risk: 4/10 - A corrupted or tampered bundle would execute unchecked in the viewer's browser and in the test runner's vm evaluation, where the host console is passed into the sandbox, before any check notices.

Proposal Risk: 2/10 - A pinned hash and committed generation entry make silent alteration detectable, leaving only the residual risk that the pinned upstream release itself is compromised, which the package gate checks before regeneration.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2645 "pin and reproduce the vendored Three.js bundle". Before any regeneration, run the malicious-package gate for three@0.187.0 through $janissary/scripts/run.mjs and stop on a blocked or quarantined result. Add a committed generation script and entry (for example scripts/vendor-three-global.mjs with its entry module kept beside it or under demo/janus/vendor/three-0.187.0/) that obtains the three@0.187.0 module sources and RoomEnvironment outside the committed tree, bundles them with the repository esbuild as a minified classic-script IIFE exposing the global THREE, copies the upstream LICENSE beside the bundle, and prints the bundle SHA-256. Regenerate demo/janus/vendor/three-0.187.0/three.global.js through that script, then assert the final bundle's SHA-256 in scripts/demo-janus.test.mjs before any vm evaluation and replace the host console in the sandbox with a minimal stub console so the evaluated code receives no host object. Keep the existing REVISION and RoomEnvironment assertions and the vendor ESLint ignore, and verify with $janissary/scripts/run.mjs check-diff plus a manual file:// load reaching the first frame.


* Add behavioral tests for the demo script's startup paths, which are currently checked only by substring.

Existing Issue: scripts/demo-janus.test.mjs compiles demo/janus/soldier.js in vm.Script and searches its text but never executes it, so the missing-THREE, WebGL-unavailable, renderer-failure, and successful first-frame paths can regress while every assertion still passes. Severity: 5/10

Existing Risk: 5/10 - A later edit to the same single script could break a failure message or the first-frame flag order unnoticed, leaving viewers with a blank page or a stuck loading line instead of the correct failure sentence.

Proposal Risk: 2/10 - Executing the script against fake DOM and THREE objects pins each startup path, leaving only the risk that the fakes drift from real browser WebGL behavior, which the manual file:// check still covers.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2645 "execute the demo startup paths in tests". Extend scripts/demo-janus.test.mjs to run the contents of demo/janus/soldier.js in a fresh vm context per case with a fake document (querySelector returning status and canvas fakes, createElement returning a trial canvas whose getContext outcome each case controls), a fake window carrying innerWidth and innerHeight, and a fake THREE whose WebGLRenderer records construction, sizing, and render calls and can be made to throw. Cover the vendored-global-missing case asserting the load-failure sentence and no renderer creation, the trial-context-null and renderer-throws cases asserting the WebGL sentence, and the success case asserting one render, window.janusFirstFrameRendered set true, and the status fake hidden. Keep the existing structural assertions, and verify with $janissary/scripts/run.mjs check-diff, noting beside the new cases that real WebGL context creation still needs the manual browser check because the fakes cannot prove it.
