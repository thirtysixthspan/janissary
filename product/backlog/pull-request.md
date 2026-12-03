<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Share the quiet status-line formatter instead of duplicating it between the standalone alias and the diff runner.

Existing Issue: The pass and failure status-line formats, including the retained-log suffix, are implemented twice, once in scripts/quiet-npm.mjs and once in scripts/check-diff.mjs, so a change to the documented quiet output contract must be made in two places. Severity: 3/10

Existing Risk: 4/10 - The two formatters can drift apart while product/specs/testing.md and the PR description promise one status-line contract across standalone checks, diff checks, and the gate, so a divergence makes one surface contradict the spec.

Proposal Risk: 1/10 - A shared formatter leaves both outputs and their tests unchanged, with only the small skipped-check branch remaining in the diff runner.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2301 "share the quiet check status-line formatter". Export one status-line helper from scripts/check-process.mjs that renders the pass line without a log path, the failure line with its cause and optional retained-log suffix, and the skipped line, then call it from scripts/quiet-npm.mjs and scripts/check-diff.mjs in place of their local formatters, keeping the names, timing, and wording that product/specs/testing.md states. Leave the detailed summary line in scripts/check-diff.mjs alone because verbose reporting is out of scope. The existing string assertions in scripts/quiet-npm.test.mjs, scripts/check-diff.test.mjs, and scripts/pr-check-gate.test.mjs already pin those lines and must keep passing unchanged.
