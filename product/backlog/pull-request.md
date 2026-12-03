<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Forward Vitest's minimal reporter to the direct quiet diff checks instead of letting npm consume the flag.

Existing Issue: In quiet mode without a base ref, scripts/diff-checks.mjs appends `--reporter=minimal` directly after the npm script name, where npm parses a dash-prefixed option as its own configuration instead of passing it to Vitest, so the direct server and web checks keep the default reporter while the spec says they use minimal output. Severity: 6/10

Existing Risk: 5/10 - Quiet runs still capture output to a retained log, but the logs carry full verbose test output, so agents keep paying the output cost the quiet mode was added to remove and the documented behavior stays untrue.

Proposal Risk: 2/10 - Adding the standard npm argument separator changes flag forwarding only for the direct quiet test checks; detailed mode, the displayed rerun commands, and the base-scoped branches keep their current arguments.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2301 "forward the minimal reporter to direct quiet test checks in check-diff". In scripts/diff-checks.mjs, change `testCheck` so that when `quiet` is true and `base` is undefined the arguments become `['run', diffScript, '--', '--reporter=minimal']`, matching the descriptor convention already used in scripts/quiet-npm.mjs and the existing base-scoped branch, and leave `display` exactly as it is so rerun commands stay detailed. Update the quiet-mode argument assertion in scripts/diff-checks.test.mjs for `test:server` and `test:web` to expect the separator before `--reporter=minimal`, and add an integration check in scripts/check-diff.test.mjs that a direct quiet run forwards the reporter to the child, for example by asserting the arguments recorded by the existing npm shim, so npm cannot silently consume the flag again. The detailed-reporting tests in scripts/check-diff.test.mjs and the base-ref tests in scripts/diff-checks.test.mjs cover the behavior that must not move; product/specs/testing.md already claims the minimal reporter is used, so keep that claim and do not weaken it.


* Add a colocated test for the quiet diff runner's Ctrl+C exit code, which is new logic with no coverage.

Existing Issue: The new quiet exit-code branch in scripts/check-diff.mjs maps a cancelled check to exit 130, but the commit's only signal test interrupts a child process and asserts exit 1, so the promised Ctrl+C behavior is never exercised. Severity: 4/10

Existing Risk: 3/10 - If the cancellation flag is not propagated or the branch is regressed, Ctrl+C would report an ordinary failure code for quiet runs and no test would catch it, leaving an interrupted agent check looking like a normal failed check.

Proposal Risk: 1/10 - A focused spawner test adds coverage without changing production behavior, and the existing child-interruption test still pins the distinct exit-1 path.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2301 "test the quiet diff runner's Ctrl+C exit code". Add a test in scripts/check-diff.test.mjs that spawns scripts/check-diff.mjs with `--quiet` using the existing controlled-repository helpers, waits until at least one check has started, sends SIGINT to the check-diff child process itself, and asserts that it exits 130 while still printing the start line, one status line per check, and the `total:` line, with any check that never started reported as skipped. Leave the existing child-interruption test in the same file untouched because it verifies the separate `exit SIGINT` cause and the exit-1 path. No production change is intended; if the test shows the cancellation flag is not set on the checks that were running, fix that in scripts/check-diff.mjs so the 130 exit promised in product/specs/testing.md is real.
