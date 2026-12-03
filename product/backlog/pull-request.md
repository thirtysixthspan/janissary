<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the pull request description's Setup claim about where the status-line forms are defined, which the shared-formatter repair invalidated.

Existing Issue: The "How to verify" Setup paragraph says the status-line forms are defined in scripts/quiet-npm.mjs and scripts/check-diff.mjs and points at a fixed range in scripts/check-process.mjs for log reservation, but the shared-formatter repair moved the wording into scripts/check-process.mjs and left the two named files with one-line re-exports. Severity: 2/10

Existing Risk: 2/10 - A reader following those anchors lands on alias functions that show no status-line wording and on a shifted log-reservation region, so the authoritative format is harder to locate and the description can drift again without being noticed.

Proposal Risk: 1/10 - This is a description-only correction that changes no code, spec, or test and leaves every other paragraph byte-for-byte intact, so the shared formatter and its unit cases stay as they are.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2301 "correct the description's Setup anchors for the status-line formatter and log reservation". Apply a description correction only: rewrite the Setup sentence that points at scripts/quiet-npm.mjs and scripts/check-diff.mjs so it names scripts/check-process.mjs as the single definition site of the quiet status-line wording and notes that those two files re-export it, and remove the stale line-range anchors in that paragraph instead of replacing them with fresh line numbers, which would go stale on the next push. Leave every other sentence of the description, including all behavior examples and the verification steps, exactly as the author wrote them; change no source file, spec, or test. Verify by reading the body back with gh pr view and confirming the Setup paragraph directs a reader to the shared formatter while the rest of the body is unchanged.
