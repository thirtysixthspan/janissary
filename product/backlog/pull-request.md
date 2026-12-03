<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Handle interruption of the quiet diff runner when the interrupted check still passes, so cancellation always yields exit 130 and stops pending work.

Existing Issue: The cancellation flag set when the check-diff process receives SIGINT is consulted only after the all-pass shortcut and only to choose between exit 130 and exit 1, so a runner interrupted during a check that exits successfully returns 0 and the sequential loop still schedules the remaining checks. Severity: 5/10

Existing Risk: 4/10 - A supervisor that signals the runner to stop sees a successful exit while checks keep running, so it proceeds on work that was explicitly cancelled and may report a green gate over an unfinished run.

Proposal Risk: 2/10 - After exit-code precedence and the scheduling guard are fixed, the terminal Ctrl+C path and its CLI test stay covered, leaving only the programmatic runner-only SIGINT case to pin with a new test.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2301 "make runner interruption return exit 130 even when the interrupted check passes". In scripts/check-diff.mjs give the cancellation result precedence over the all-pass shortcut in main and skip scheduling further checks in the sequential loop as soon as a completed result carries the cancellation flag; keep ordinary failures distinct so a failed check without runner cancellation still exits 1 with the fail-fast skip lines. In scripts/check-process.mjs leave the per-check cancellation flag and partial-log flush behavior unchanged. Add a CLI case in scripts/check-diff.test.mjs that signals only the check-diff process during a quiet sequential run whose blocking shim exits 0 after release, and assert exit 130, the start and total lines, the interrupted check's retained log, and skipped lines for checks that never started. Keep the existing runner-interruption case where the shim exits 1 and the child-signal case at exit 1 passing unchanged.


* Share the quiet status-line formatter instead of duplicating it between the standalone alias and the diff runner.

Existing Issue: The pass and failure status-line formats, including the retained-log suffix, are implemented twice, once in scripts/quiet-npm.mjs and once in scripts/check-diff.mjs, so a change to the documented quiet output contract must be made in two places. Severity: 3/10

Existing Risk: 4/10 - The two formatters can drift apart while product/specs/testing.md and the PR description promise one status-line contract across standalone checks, diff checks, and the gate, so a divergence makes one surface contradict the spec.

Proposal Risk: 1/10 - A shared formatter leaves both outputs and their tests unchanged, with only the small skipped-check branch remaining in the diff runner.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2301 "share the quiet check status-line formatter". Export one status-line helper from scripts/check-process.mjs that renders the pass line without a log path, the failure line with its cause and optional retained-log suffix, and the skipped line, then call it from scripts/quiet-npm.mjs and scripts/check-diff.mjs in place of their local formatters, keeping the names, timing, and wording that product/specs/testing.md states. Leave the detailed summary line in scripts/check-diff.mjs alone because verbose reporting is out of scope. The existing string assertions in scripts/quiet-npm.test.mjs, scripts/check-diff.test.mjs, and scripts/pr-check-gate.test.mjs already pin those lines and must keep passing unchanged.
