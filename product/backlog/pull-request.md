<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the pull request description's claim that the offline test verifies Three.js archive integrity.

Existing Issue: The description says the offline test checks archive integrity, but the test only asserts recorded integrity and shasum strings against duplicate literals in the same file and validates the vendored file set, license, revision, and per-file SHA-256 digests, with no archive to verify. Severity: 2/10

Existing Risk: 2/10 - A reviewer trusts a supply-chain archive-integrity check that is not actually performed, so the wording overstates what the offline test guarantees even though the per-file digests pin the vendored files.

Proposal Risk: 1/10 - Rewording the description and test title requires no behavior change and makes the verification scope accurate.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "describe the Three.js pin verification accurately". Rewrite the sentence in the pull request description's What section to say the offline test checks the exact vendored file set, upstream license, `REVISION` 187, and per-file SHA-256 digests, while the registry integrity and shasum values are recorded pin metadata for refresh-time verification; rename the test in `scripts/demo-yusuf.test.mjs` and adjust its comments to drop the claim that archive integrity is verified offline. Do not change the vendored files or digests; if actual archive verification is wanted, it belongs to the pin-refresh authoring step where an archive exists, not this offline test.
